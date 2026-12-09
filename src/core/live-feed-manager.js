/**
 * Universal Live Feed Manager
 * Manages Global Live Traffic / Live Test Streams for all 4 panels:
 *  - ivasms:  https://www.ivasms.com/portal/live/test_sms (CDP Socket.IO)
 *  - barqsms: https://panel.barqsms.org/agent/livetraffic (DOM Live Traffic)
 *  - mbcs:    https://mbcs-ms.com/testlive/ (DOM Live Test Stream)
 *  - fluxsms: https://fluxsms.org/live-otp-feed (DOM Live Traffic)
 */

const EventEmitter = require('events');
const { BrowserWindow } = require('electron');
const { parseSmsRecord } = require('./sms-parser');

const FEEDS_CONFIG = {
  ivasms: {
    key: 'ivasms',
    label: 'IVA Live Feed',
    url: 'https://www.ivasms.com/portal/live/test_sms',
    partition: 'persist:ivasms-live',
    mode: 'cdp_ws'
  },
  barqsms: {
    key: 'barqsms',
    label: 'BARQ Live Traffic',
    url: 'https://panel.barqsms.org/agent/livetraffic',
    partition: 'persist:barqsms-live',
    mode: 'dom_poll'
  },
  mbcs: {
    key: 'mbcs',
    label: 'MBCS Live Stream',
    url: 'https://mbcs-ms.com/testlive/',
    partition: 'persist:mbcs-live',
    mode: 'dom_poll'
  },
  fluxsms: {
    key: 'fluxsms',
    label: 'FLUX Live Traffic',
    url: 'https://fluxsms.org/live-otp-feed',
    partition: 'persist:fluxsms-live',
    mode: 'dom_poll'
  },
  tempnumbers: {
    key: 'tempnumbers',
    label: 'TempNumbers Live',
    url: 'https://tempnumbers.net/dashboard',
    partition: 'persist:tempnumbers-live',
    mode: 'dom_poll'
  }
};

class LiveFeedManager extends EventEmitter {
  constructor(db) {
    super();
    this.db = db;
    this.feeds = {};
    for (const key of Object.keys(FEEDS_CONFIG)) {
      this.feeds[key] = {
        ...FEEDS_CONFIG[key],
        win: null,
        timer: null,
        running: false,
        connected: false,
        totalReceived: 0,
        lastDataAt: 0,
        lastStatus: 'stopped',
        seenBatch: new Set()
      };
    }

    // Watchdog: auto-reconnect any running feed that goes stale/disconnected (>45s without data)
    this._watchdog = setInterval(() => {
      const now = Date.now();
      for (const f of Object.values(this.feeds)) {
        if (!f.running || !f.win || f.win.isDestroyed()) continue;
        if (f.lastStatus === 'login_required') continue;
        const stale = f.lastDataAt > 0 && (now - f.lastDataAt > 45000);
        if (!f.connected || stale) {
          f.lastDataAt = now;
          f.lastStatus = 'reconnecting';
          this._emitStatus();
          try {
            f.win.loadURL(f.url);
          } catch (_e) {}
        }
      }
    }, 15000);
  }

  _ensureWindow(key, show = false) {
    const f = this.feeds[key];
    if (!f) return null;

    if (f.win && !f.win.isDestroyed()) {
      if (show) {
        f.win.show();
        f.win.focus();
      }
      return f.win;
    }

    f.win = new BrowserWindow({
      width: 960,
      height: 760,
      show,
      title: `QBrain Database - ${f.label}`,
      backgroundColor: '#060b12',
      webPreferences: {
        partition: f.partition,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    });

    f.win.on('close', (e) => {
      if (f.running && f.win && !f.win.isDestroyed()) {
        e.preventDefault();
        f.win.hide();
      }
    });

    f.win.on('closed', () => {
      f.win = null;
      f.connected = false;
      if (f.timer) {
        clearInterval(f.timer);
        f.timer = null;
      }
      this._emitStatus();
    });

    if (f.mode === 'cdp_ws') {
      this._attachIvaCdp(f);
    } else {
      this._attachDomPoller(f);
    }

    f.win.loadURL(f.url);
    return f.win;
  }

  _attachIvaCdp(f) {
    const wc = f.win.webContents;
    try {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
      wc.debugger.sendCommand('Network.enable');

      wc.debugger.on('message', (_event, method, params) => {
        if (method === 'Network.webSocketCreated' && (params?.url || '').includes('ivasms.com/live/socket.io')) {
          f.connected = true;
          f.lastStatus = 'listening';
          this._emitStatus();
        } else if (method === 'Network.webSocketClosed') {
          f.connected = false;
          if (f.running) {
            f.lastStatus = 'reconnecting';
            this._emitStatus();
          }
        } else if (method === 'Network.webSocketFrameReceived') {
          const payload = params?.response?.payloadData;
          if (payload) this._handleIvaWsPayload(f, payload);
        }
      });

      wc.on('did-finish-load', () => {
        if (wc.getURL().includes('/login')) {
          f.lastStatus = 'login_required';
          f.connected = false;
          this._emitStatus();
        }
      });
    } catch (err) {
      f.lastStatus = `error: ${err.message}`;
      this._emitStatus();
    }
  }

  _handleIvaWsPayload(f, rawPayload) {
    if (typeof rawPayload !== 'string' || !rawPayload.includes('send_message_test')) return;
    const jsonStart = rawPayload.indexOf('[');
    if (jsonStart === -1) return;

    try {
      const arr = JSON.parse(rawPayload.slice(jsonStart));
      if (!Array.isArray(arr) || arr[0] !== 'send_message_test' || !arr[1]) return;

      const data = arr[1];
      const now = Date.now();
      const parsed = parseSmsRecord(
        {
          number: data.test_number || '',
          message: data.message || '',
          sender: data.cli || '',
          country: data.country_iso || '',
          range: data.termination_name || '',
          receivedAt: now
        },
        { id: null, name: f.label }
      );
      parsed.dedupKey = `${f.label}|${data.termination_id || ''}|${parsed.number}|${parsed.rawMessage}|${Math.floor(now / 5000)}`;

      const inserted = this.db.insertOtpRecords([parsed]);
      f.lastDataAt = now;
      if (inserted.length > 0) {
        f.totalReceived += inserted.length;
        f.lastStatus = 'listening';
        f.connected = true;
        this.emit('new-otps', inserted);
        this._emitStatus();
      }
    } catch (_e) {}
  }

  _attachDomPoller(f) {
    const wc = f.win.webContents;
    wc.on('did-finish-load', () => {
      const u = wc.getURL().toLowerCase();
      if (u.includes('/login') || u.includes('/signin')) {
        f.lastStatus = 'login_required';
        f.connected = false;
        this._emitStatus();
      } else {
        f.lastStatus = 'listening';
        f.connected = true;
        this._emitStatus();
      }
    });

    if (f.timer) clearInterval(f.timer);
    f.timer = setInterval(async () => {
      if (!f.running || !f.win || f.win.isDestroyed()) return;
      try {
        const u = wc.getURL().toLowerCase();
        if (u.includes('/login') || u.includes('/signin')) {
          if (f.lastStatus !== 'login_required') {
            f.lastStatus = 'login_required';
            f.connected = false;
            this._emitStatus();
          }
          return;
        }

        const rows = await wc.executeJavaScript(this._getScraperScript(f.key), true);
        if (!Array.isArray(rows) || rows.length === 0) return;

        const now = Date.now();
        const toInsert = [];
        for (const r of rows) {
          const msg = String(r.message || '').trim();
          const range = String(r.range || '').trim();
          if (!msg && !r.otp) continue;

          const sig = `${f.key}|${r.number || ''}|${range}|${r.sender || ''}|${msg}`;
          if (f.seenBatch.has(sig)) continue;
          f.seenBatch.add(sig);
          if (f.seenBatch.size > 4000) {
            const first = f.seenBatch.values().next().value;
            f.seenBatch.delete(first);
          }

          const parsed = parseSmsRecord(
            {
              number: r.number || 'Live Traffic',
              message: msg,
              sender: r.sender || '',
              country: r.country || range,
              range,
              otp: r.otp || '',
              receivedAt: now
            },
            { id: null, name: f.label }
          );
          parsed.dedupKey = `${f.label}|${parsed.number}|${range}|${parsed.senderId}|${parsed.rawMessage}|${Math.floor(now / 60000)}`;
          toInsert.push(parsed);
        }

        if (toInsert.length > 0) {
          const inserted = this.db.insertOtpRecords(toInsert);
          f.lastDataAt = now;
          if (inserted.length > 0) {
            f.totalReceived += inserted.length;
            f.lastStatus = 'listening';
            f.connected = true;
            this.emit('new-otps', inserted);
            this._emitStatus();
          }
        }
      } catch (_err) {}
    }, 2200);
  }

  _getScraperScript(key) {
    if (key === 'barqsms') {
      return `(() => {
        const out = [];
        document.querySelectorAll('table tbody tr').forEach(tr => {
          const tds = tr.querySelectorAll('td');
          if (tds.length >= 3) {
            const lines0 = (tds[0].innerText || '').split('\\n').map(s => s.trim()).filter(Boolean);
            const range = lines0[0] || '';
            const country = lines0[1] || range;
            const sender = (tds[1].innerText || '').trim();
            const message = (tds[2].innerText || '').trim();
            if (message) out.push({ range, country, sender, message });
          }
        });
        return out.slice(0, 30);
      })()`;
    }

    if (key === 'mbcs') {
      return `(() => {
        const out = [];
        const rows = document.querySelectorAll('table tbody tr, .stream-row, .live-row, [class*="test"] [class*="row"]');
        rows.forEach(el => {
          const txt = (el.innerText || '').trim();
          if (!txt || txt.length < 10) return;
          const lines = txt.split('\\n').map(s => s.trim()).filter(Boolean);
          if (lines.length >= 3) {
            const range = lines[0] || '';
            const numMatch = txt.match(/\\b(\\d{8,15})\\b/);
            const number = numMatch ? numMatch[1] : '';
            const message = lines.find(l => l.length > 15 && !/^\\d+$/.test(l) && l !== range) || lines[lines.length - 1];
            const sender = lines.find(l => l.length >= 2 && l.length <= 24 && l !== range && l !== number && l !== message) || '';
            out.push({ range, country: range.split('-')[0]?.trim() || range, number, sender, message });
          }
        });
        return out.slice(0, 30);
      })()`;
    }

    if (key === 'tempnumbers') {
      return `(() => {
        const out = [];
        document.querySelectorAll('table tbody tr, [class*="message"], [class*="sms"], [class*="feed"] > div').forEach(el => {
          const txt = (el.innerText || '').trim();
          if (!txt || txt.length < 12) return;
          const tds = el.querySelectorAll ? el.querySelectorAll('td') : [];
          if (tds.length >= 3) {
            const cols = Array.from(tds).map(td => (td.innerText || '').trim());
            const numCol = cols.find(c => /\\b\\d{8,15}\\b/.test(c)) || '';
            const numMatch = numCol.match(/\\b(\\d{8,15})\\b/);
            const number = numMatch ? numMatch[1] : 'Live Traffic';
            const message = cols.reduce((a, b) => (b.length > a.length ? b : a), '');
            const sender = cols.find(c => c !== numCol && c !== message && c.length >= 2 && c.length <= 24) || '';
            const range = cols.find(c => c !== numCol && c !== message && c !== sender && c.length > 2) || '';
            if (message) out.push({ number, sender, range, country: range, message });
          }
        });
        return out.slice(0, 30);
      })()`;
    }

    // fluxsms
    return `(() => {
      const out = [];
      const rows = document.querySelectorAll('table tbody tr, [class*="feed"] > div, [class*="traffic"] > div');
      rows.forEach(el => {
        const txt = (el.innerText || '').trim();
        if (!txt || !txt.includes('+')) return;
        const numMatch = txt.match(/\\+(\\d{8,15})/);
        if (!numMatch) return;
        const lines = txt.split('\\n').map(s => s.trim()).filter(Boolean);
        const number = numMatch[1];
        const sender = lines[0] || '';
        const range = lines.find(l => l.includes('FSP-') || (l !== sender && !l.includes('+') && l.length > 3)) || '';
        const otpMatch = txt.match(/\\b(\\d{5,8})\\b/);
        const message = lines.find(l => l.length > 18) || (otpMatch ? ('Code: ' + otpMatch[1]) : txt.slice(0, 80));
        out.push({ number, sender, range, country: range, otp: otpMatch ? otpMatch[1] : '', message });
      });
      return out.slice(0, 30);
    })()`;
  }

  _emitStatus() {
    this.emit('status', this.getAllStatuses());
  }

  getAllStatuses() {
    const res = {};
    for (const [k, f] of Object.entries(this.feeds)) {
      res[k] = {
        key: f.key,
        label: f.label,
        running: f.running,
        connected: f.connected,
        totalReceived: f.totalReceived,
        lastStatus: f.lastStatus
      };
    }
    return res;
  }

  start(key, showWindow = false) {
    const f = this.feeds[key];
    if (!f) return null;
    f.running = true;
    f.lastDataAt = Date.now();
    f.lastStatus = 'connecting';
    this._ensureWindow(key, showWindow);
    this._emitStatus();
    return this.getAllStatuses();
  }

  openWindow(key) {
    const f = this.feeds[key];
    if (!f) return null;
    f.running = true;
    f.lastDataAt = Date.now();
    this._ensureWindow(key, true);
    this._emitStatus();
    return this.getAllStatuses();
  }

  stop(key) {
    const f = this.feeds[key];
    if (!f) return null;
    f.running = false;
    f.connected = false;
    f.lastStatus = 'stopped';
    if (f.timer) {
      clearInterval(f.timer);
      f.timer = null;
    }
    if (f.win && !f.win.isDestroyed()) {
      f.win.destroy();
      f.win = null;
    }
    this._emitStatus();
    return this.getAllStatuses();
  }

  stopAll() {
    if (this._watchdog) {
      clearInterval(this._watchdog);
      this._watchdog = null;
    }
    for (const key of Object.keys(this.feeds)) {
      this.stop(key);
    }
  }
}

module.exports = LiveFeedManager;
