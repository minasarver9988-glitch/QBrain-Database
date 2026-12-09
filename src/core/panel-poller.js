/**
 * Multi-Panel Real-Time API Poller
 * Polls enabled SMS panels (Nexor, SharkSMS, BarqSMS, GTS-SMS, Zenex, etc.)
 * Parses incoming SMS with exact Platform Signatures & 5/6+ Digit Account Rules,
 * and stores deduplicated real records into SQLite.
 */

const EventEmitter = require('events');
const axios = require('axios');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { parseSmsRecord } = require('./sms-parser');

class PanelPoller extends EventEmitter {
  constructor(db) {
    super();
    this.db = db;
    this.running = false;
    this.timers = new Map(); // panelId -> timeout/interval
    this.inFlight = new Set(); // panelId currently polling
    this.cooldownUntil = new Map(); // panelId -> epoch ms until retry after 429
    this.httpsAgent = new https.Agent({ rejectUnauthorized: false });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.syncPanelTimers();
    this.emit('status', { running: true });
  }

  stop() {
    this.running = false;
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
    this.emit('status', { running: false });
  }

  syncPanelTimers() {
    // Clear existing timers
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();

    if (!this.running) return;
    const enabled = this.db.getEnabledPanels();
    for (const panel of enabled) {
      const intervalMs = Math.max(Number(panel.poll_interval_ms) || 3000, 1500);
      // Poll immediately once, then on interval
      this.pollPanelNow(panel.id);
      const timer = setInterval(() => this.pollPanelNow(panel.id), intervalMs);
      this.timers.set(panel.id, timer);
    }
  }

  async pollPanelNow(panelId) {
    if (this.inFlight.has(panelId)) return { ok: false, reason: 'already_polling' };
    const coolUntil = this.cooldownUntil.get(panelId) || 0;
    if (Date.now() < coolUntil) {
      return { ok: false, reason: 'cooldown' };
    }

    const panels = this.db.getPanels();
    const panel = panels.find(p => p.id === panelId);
    if (!panel) return { ok: false, reason: 'not_found' };
    if (!panel.api_key && !panel.session_token && panel.provider_type !== 'custom') {
      this.db.updatePanelPollState(panel.id, 'no_key', 'API Key missing');
      this.emit('panel-updated', panel.id);
      return { ok: false, reason: 'no_key' };
    }

    this.inFlight.add(panelId);
    try {
      const rawItems = await this._fetchFromPanel(panel);
      const parsed = rawItems.map(item => parseSmsRecord(item, panel));
      const inserted = this.db.insertOtpRecords(parsed);

      this.db.updatePanelPollState(panel.id, 'online', '', inserted.length);
      this.emit('panel-updated', panel.id);

      if (inserted.length > 0) {
        this.emit('new-otps', inserted);
      }
      return { ok: true, fetched: rawItems.length, inserted: inserted.length };
    } catch (err) {
      if (err.retryAfterSec) {
        this.cooldownUntil.set(panel.id, Date.now() + err.retryAfterSec * 1000);
        this.db.updatePanelPollState(panel.id, 'cooldown', `Rate limited — waiting ${err.retryAfterSec}s`, 0);
      } else {
        this.db.updatePanelPollState(panel.id, 'error', err.message || 'Fetch error', 0);
      }
      this.emit('panel-updated', panel.id);
      return { ok: false, error: err.message };
    } finally {
      this.inFlight.delete(panelId);
    }
  }

  _extractList(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.records)) return data.records;
    if (Array.isArray(data.messages)) return data.messages;
    if (Array.isArray(data.sms)) return data.sms;
    if (Array.isArray(data.results)) return data.results;
    if (Array.isArray(data.list)) return data.list;
    if (data.data && Array.isArray(data.data.records)) return data.data.records;
    if (data.data && Array.isArray(data.data.messages)) return data.data.messages;
    if (typeof data === 'object' && (data.message || data.msg || data.sms || data.text)) {
      return [data];
    }
    return [];
  }

  _normalizeRow(row) {
    const number = row.number || row.phone || row.msisdn || row.to || row.recipient || row.num || row.test_number || '';
    const message = row.message || row.msg || row.sms || row.text || row.body || row.content || '';
    const sender = row.cli || row.source || row.sender || row.sender_id || row.from || row.service || row.app || '';
    const country = row.country || row.country_code || row.country_iso || row.iso || '';
    const range = row.range || row.range_name || row.termination_name || row.operator || '';
    const otp = row.otp || row.code || '';

    let receivedAt = Date.now();
    const rawTime = row.created_at || row.timestamp || row.time || row.date || row.dt || row.received_at;
    if (rawTime) {
      if (typeof rawTime === 'number') {
        receivedAt = rawTime < 1e12 ? rawTime * 1000 : rawTime;
      } else {
        const parsedTime = Date.parse(String(rawTime));
        if (!Number.isNaN(parsedTime)) receivedAt = parsedTime;
      }
    }

    return { number, message, sender, country, range, otp, receivedAt };
  }

  async _tryGet(url, headers = {}) {
    const res = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json, text/plain, */*',
        ...headers
      },
      httpsAgent: this.httpsAgent,
      timeout: 9000,
      validateStatus: () => true
    });
    if (res.status >= 200 && res.status < 300 && res.data) {
      return res.data;
    }
    if (res.status === 429) {
      const hdr = Number(res.headers?.['retry-after']);
      const bodySec = Number(res.data?.retryAfterSeconds || res.data?.retry_after || 0);
      const retryAfterSec = Math.max(hdr || bodySec || 35, 10);
      const err = new Error(`HTTP 429 (retry in ${retryAfterSec}s)`);
      err.retryAfterSec = retryAfterSec;
      throw err;
    }
    throw new Error(`HTTP ${res.status}`);
  }

  async _fetchFromPanel(panel) {
    const base = (panel.base_url || '').replace(/\/+$/, '');
    const key = (panel.api_key || '').trim();
    const token = (panel.session_token || '').trim();
    const type = (panel.provider_type || 'custom').toLowerCase();

    const authHeaders = {};
    if (key) authHeaders['Authorization'] = `Bearer ${key}`;
    if (token) {
      authHeaders['Cookie'] = token.includes('=') ? token : `nexoriprn-session=${token}`;
    }

    // Build candidate URLs per provider
    let urls = [];
    if (panel.custom_endpoint) {
      const ep = panel.custom_endpoint.startsWith('http')
        ? panel.custom_endpoint
        : `${base}${panel.custom_endpoint.startsWith('/') ? '' : '/'}${panel.custom_endpoint}`;
      urls.push(ep.replace('{API_KEY}', encodeURIComponent(key)));
    } else if (type === 'nexor') {
      urls = [
        `${base}/api/sms/statistics?client_key=${encodeURIComponent(key)}&limit=50`,
        `${base}/api/statistics?client_key=${encodeURIComponent(key)}`,
        `${base}/agent/sms-statistics`
      ];
    } else if (type === 'sharksms') {
      urls = [
        `${base}/api/v1/messages?limit=50`,
        `${base}/api/v1/cdrs?limit=50`
      ];
    } else if (type === 'gtssms') {
      urls = [
        `${base}/crapi/viewstats?token=${encodeURIComponent(key)}`
      ];
    } else if (type === 'ivasms') {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const apiBase = base.endsWith('/api/v1') ? base : `${base}/api/v1`;
      urls = [
        `${apiBase}/messages?per_page=200&start_date=${yesterday}`
      ];
    } else if (type === 'mbcs') {
      const apiBase = base.includes('/crapi/mbc/viewstats') ? base.split('/crapi')[0] : base;
      urls = [
        `${apiBase}/crapi/mbc/viewstats?token=${encodeURIComponent(key)}&records=50`
      ];
    } else if (type === 'barqsms') {
      const apiBase = base.endsWith('/agent-api/v1') ? base : `${base}/agent-api/v1`;
      urls = [
        `${apiBase}/sms?limit=500`
      ];
    } else if (type === 'fluxsms') {
      const apiBase = base.endsWith('/api/sms') ? base : `${base}/api/sms`;
      urls = [
        `${apiBase}?page=1&limit=100`
      ];
    } else if (type === 'tempnumbers') {
      const apiBase = base.endsWith('/api/v1') ? base : `${base}/api/v1`;
      urls = [
        `${apiBase}/messages?limit=50`
      ];
    } else if (type === 'zenexnetwork') {
      urls = [
        `${base}/v1/numsuccess/info?api_key=${encodeURIComponent(key)}`,
        `${base}/api/v1/global-broadcast`
      ];
    } else if (type === 'yesms') {
      urls = [
        `${base}/api/live_access_data?api_key=${encodeURIComponent(key)}`,
        `${base}/api/console_data?api_key=${encodeURIComponent(key)}`
      ];
    } else if (type === 'voltxsms') {
      urls = [
        `${base}/@public/api/liveaccess?api_key=${encodeURIComponent(key)}`
      ];
    } else {
      // barqsms or custom generic panel
      urls = [
        `${base}/api/v1/messages?limit=50`,
        `${base}/api/sms/statistics?api_key=${encodeURIComponent(key)}`,
        `${base}/crapi/viewstats?token=${encodeURIComponent(key)}`,
        `${base}/api/messages?token=${encodeURIComponent(key)}`
      ];
    }

    let lastErr = null;
    for (const url of urls) {
      try {
        const data = await this._tryGet(url, authHeaders);
        const list = this._extractList(data);
        if (list.length > 0) {
          return list.map(row => this._normalizeRow(row)).filter(r => r.number && r.message);
        }
        // Valid 200 JSON response with 0 items means panel is online & empty
        if (typeof data === 'object') {
          return [];
        }
      } catch (err) {
        lastErr = err;
      }
    }

    if (lastErr) throw lastErr;
    return [];
  }

  /**
   * Optional read-only helper: import saved API keys from sibling Facebook Automation folder
   */
  importFromFacebookAutomation() {
    const fbKeysDir = 'C:\\Users\\saifu\\Downloads\\Telegram Desktop\\Facebook Automation\\src\\data\\api_keys';
    if (!fs.existsSync(fbKeysDir)) {
      return { imported: 0, message: 'Facebook Automation api_keys folder not found' };
    }

    const mapping = [
      { file: 'nexor_api.txt', name: 'Nexor', type: 'nexor', base: 'https://nexor-iprn.com' },
      { file: 'sharksms_api.txt', name: 'SharkSMS', type: 'sharksms', base: 'https://sharksms.org' },
      { file: 'gtssms_api.txt', name: 'GTS-SMS', type: 'gtssms', base: 'https://gts-sms.org' },
      { file: 'zenexnetwork_api.txt', name: 'ZenexNetwork', type: 'zenexnetwork', base: 'https://api.zenexnetwork.com' },
      { file: 'yesms_api.txt', name: 'YeSMS', type: 'yesms', base: 'https://yesms.online' },
      { file: 'voltxsms_api.txt', name: 'VoltxSMS', type: 'voltxsms', base: 'https://api.2oo9.cloud/MXS47FLFX0U/tnevs' }
    ];

    let imported = 0;
    const existingPanels = this.db.getPanels();

    for (const m of mapping) {
      const fullPath = path.join(fbKeysDir, m.file);
      if (!fs.existsSync(fullPath)) continue;
      const key = fs.readFileSync(fullPath, 'utf8').trim();
      if (!key) continue;

      const existing = existingPanels.find(p => p.provider_type === m.type);
      if (existing) {
        this.db.updatePanel(existing.id, { api_key: key, enabled: 1 });
      } else {
        this.db.addPanel({
          name: m.name,
          provider_type: m.type,
          base_url: m.base,
          api_key: key,
          enabled: 1
        });
      }
      imported++;
    }

    this.syncPanelTimers();
    return { imported };
  }
}

module.exports = PanelPoller;
