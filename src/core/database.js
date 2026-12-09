/**
 * SQLite Database Layer (via sql.js WASM)
 * - Fast indexed SQL queries for real-time OTP analytics
 * - Zero duplicate counting via SHA-256 deduplication hash
 * - Atomic persistence to data/sms_database.sqlite
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const initSqlJs = require('sql.js');

class SmsDatabase {
  constructor(dataDir) {
    this.dataDir = dataDir || path.resolve(__dirname, '../../data');
    this.dbPath = path.join(this.dataDir, 'sms_database.sqlite');
    this.db = null;
    this._saveTimer = null;
    this._dirty = false;
  }

  async init() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    const SQL = await initSqlJs();
    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }

    this._createSchema();
    this._seedDefaultPanelsIfEmpty();
    this._ensureConfiguredPanels();
    this.saveSync();
  }

  _createSchema() {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS panels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        provider_type TEXT NOT NULL,
        base_url TEXT NOT NULL,
        api_key TEXT DEFAULT '',
        session_token TEXT DEFAULT '',
        custom_endpoint TEXT DEFAULT '',
        enabled INTEGER DEFAULT 1,
        poll_interval_ms INTEGER DEFAULT 3000,
        last_poll_at INTEGER DEFAULT 0,
        last_status TEXT DEFAULT 'idle',
        last_error TEXT DEFAULT '',
        total_fetched INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS otp_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dedup_hash TEXT NOT NULL UNIQUE,
        panel_id INTEGER,
        panel_name TEXT NOT NULL,
        number TEXT NOT NULL,
        country_iso TEXT NOT NULL,
        country_name TEXT NOT NULL,
        country_flag TEXT NOT NULL,
        language TEXT NOT NULL,
        service TEXT NOT NULL,
        platform TEXT NOT NULL,
        otp_code TEXT NOT NULL,
        otp_digits INTEGER DEFAULT 0,
        account_type TEXT NOT NULL,
        raw_message TEXT DEFAULT '',
        sender_id TEXT DEFAULT '',
        range_name TEXT DEFAULT '',
        received_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_otp_received ON otp_records(received_at DESC);
      CREATE INDEX IF NOT EXISTS idx_otp_panel ON otp_records(panel_name);
      CREATE INDEX IF NOT EXISTS idx_otp_country ON otp_records(country_iso);
      CREATE INDEX IF NOT EXISTS idx_otp_service ON otp_records(service);
      CREATE INDEX IF NOT EXISTS idx_otp_platform ON otp_records(platform);
      CREATE INDEX IF NOT EXISTS idx_otp_language ON otp_records(language);
      CREATE INDEX IF NOT EXISTS idx_otp_account_type ON otp_records(account_type);
      CREATE INDEX IF NOT EXISTS idx_otp_number ON otp_records(number);
    `);
  }

  _seedDefaultPanelsIfEmpty() {
    const res = this.db.exec('SELECT COUNT(*) AS cnt FROM panels');
    const count = res[0]?.values?.[0]?.[0] || 0;
    if (count > 0) return;

    const now = Date.now();
    const defaults = [
      { name: 'IVA SMS', provider_type: 'ivasms', base_url: 'https://www.ivasms.com/api/v1', enabled: 0 },
      { name: 'MBCS', provider_type: 'mbcs', base_url: 'https://mbcs-ms.com', enabled: 0 },
      { name: 'BARQ SMS', provider_type: 'barqsms', base_url: 'https://api.barqsms.org/agent-api/v1', enabled: 0 },
      { name: 'FLUX SMS', provider_type: 'fluxsms', base_url: 'https://fluxsms.org/api/sms', enabled: 0 },
      { name: 'TempNumbers', provider_type: 'tempnumbers', base_url: 'https://tempnumbers.net/api/v1', enabled: 0 }
    ];

    const stmt = this.db.prepare(`
      INSERT INTO panels (name, provider_type, base_url, api_key, session_token, custom_endpoint, enabled, poll_interval_ms, created_at)
      VALUES (?, ?, ?, '', '', '', ?, 4500, ?)
    `);
    for (const p of defaults) {
      stmt.run([p.name, p.provider_type, p.base_url, p.enabled, now]);
    }
    stmt.free();
  }

  _ensureConfiguredPanels() {
    const now = Date.now();
    let localKeys = {};
    const localKeysPath = path.join(this.dataDir, 'panel_keys.local.json');
    try {
      if (fs.existsSync(localKeysPath)) {
        localKeys = JSON.parse(fs.readFileSync(localKeysPath, 'utf8')) || {};
      }
    } catch (_e) {}

    // Remove legacy unused panels (nexor, sharksms, gtssms, etc.)
    this.db.run(
      `DELETE FROM panels WHERE provider_type NOT IN ('ivasms', 'mbcs', 'barqsms', 'fluxsms', 'tempnumbers', 'custom')`
    );

    const configured = [
      {
        name: 'IVA SMS',
        provider_type: 'ivasms',
        base_url: 'https://www.ivasms.com/api/v1',
        api_key: localKeys.ivasms || '',
        poll_interval_ms: 10000,
        enabled: localKeys.ivasms ? 1 : 0
      },
      {
        name: 'MBCS',
        provider_type: 'mbcs',
        base_url: 'https://mbcs-ms.com',
        api_key: localKeys.mbcs || '',
        poll_interval_ms: 4500,
        enabled: localKeys.mbcs ? 1 : 0
      },
      {
        name: 'BARQ SMS',
        provider_type: 'barqsms',
        base_url: 'https://api.barqsms.org/agent-api/v1',
        api_key: localKeys.barqsms || '',
        poll_interval_ms: 6000,
        enabled: localKeys.barqsms ? 1 : 0
      },
      {
        name: 'FLUX SMS',
        provider_type: 'fluxsms',
        base_url: 'https://fluxsms.org/api/sms',
        api_key: localKeys.fluxsms || '',
        poll_interval_ms: 4500,
        enabled: localKeys.fluxsms ? 1 : 0
      },
      {
        name: 'TempNumbers',
        provider_type: 'tempnumbers',
        base_url: 'https://tempnumbers.net/api/v1',
        api_key: localKeys.tempnumbers || '',
        poll_interval_ms: 4500,
        enabled: localKeys.tempnumbers ? 1 : 0
      }
    ];

    const existing = this.getPanels();
    for (const c of configured) {
      const matches = existing.filter(p => p.provider_type === c.provider_type || p.name.toLowerCase() === c.name.toLowerCase());
      if (matches.length === 0) {
        this.db.run(
          `INSERT INTO panels (name, provider_type, base_url, api_key, session_token, custom_endpoint, enabled, poll_interval_ms, created_at)
           VALUES (?, ?, ?, ?, '', '', ?, ?, ?)`,
          [c.name, c.provider_type, c.base_url, c.api_key, c.enabled, c.poll_interval_ms, now]
        );
      } else {
        // Keep the first match, remove any duplicate row for same provider_type
        const primary = matches[0];
        for (let i = 1; i < matches.length; i++) {
          this.db.run('DELETE FROM panels WHERE id = ?', [matches[i].id]);
        }
        if ((!primary.api_key && c.api_key) || primary.provider_type === 'barqsms') {
          this.db.run(
            `UPDATE panels SET name = ?, base_url = ?, api_key = ?, poll_interval_ms = ?, enabled = ? WHERE id = ?`,
            [c.name, c.base_url, primary.api_key || c.api_key, c.poll_interval_ms, primary.api_key || c.api_key ? 1 : 0, primary.id]
          );
        }
      }
    }
  }

  scheduleSave() {
    this._dirty = true;
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.saveSync();
    }, 1500);
  }

  saveSync() {
    if (!this.db || this._isSaving) return;
    this._isSaving = true;
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      const buffer = Buffer.from(this.db.export());
      const tmpPath = `${this.dbPath}.tmp`;
      try {
        fs.writeFileSync(tmpPath, buffer);
        if (fs.existsSync(tmpPath)) {
          fs.renameSync(tmpPath, this.dbPath);
        } else {
          fs.writeFileSync(this.dbPath, buffer);
        }
      } catch (_renameErr) {
        // Fallback if Windows file lock/antivirus blocks atomic rename
        fs.writeFileSync(this.dbPath, buffer);
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch (_e) {}
      }
      this._dirty = false;
    } finally {
      this._isSaving = false;
    }
  }

  close() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this.saveSync();
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  _queryAll(sql, params = []) {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  _queryOne(sql, params = []) {
    const rows = this._queryAll(sql, params);
    return rows[0] || null;
  }

  // ── Panel Management ──────────────────────────────────────────────────────

  getPanels() {
    return this._queryAll('SELECT * FROM panels ORDER BY id ASC');
  }

  getEnabledPanels() {
    return this._queryAll('SELECT * FROM panels WHERE enabled = 1 ORDER BY id ASC');
  }

  addPanel(panel) {
    const now = Date.now();
    this.db.run(
      `INSERT INTO panels (name, provider_type, base_url, api_key, session_token, custom_endpoint, enabled, poll_interval_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        panel.name.trim(),
        panel.provider_type || 'custom',
        (panel.base_url || '').trim().replace(/\/+$/, ''),
        (panel.api_key || '').trim(),
        (panel.session_token || '').trim(),
        (panel.custom_endpoint || '').trim(),
        panel.enabled ? 1 : 0,
        Number(panel.poll_interval_ms) || 3000,
        now
      ]
    );
    this.scheduleSave();
    return this._queryOne('SELECT * FROM panels ORDER BY id DESC LIMIT 1');
  }

  updatePanel(id, updates) {
    const existing = this._queryOne('SELECT * FROM panels WHERE id = ?', [id]);
    if (!existing) return null;

    this.db.run(
      `UPDATE panels SET
        name = ?,
        provider_type = ?,
        base_url = ?,
        api_key = ?,
        session_token = ?,
        custom_endpoint = ?,
        enabled = ?,
        poll_interval_ms = ?
      WHERE id = ?`,
      [
        updates.name !== undefined ? updates.name.trim() : existing.name,
        updates.provider_type !== undefined ? updates.provider_type : existing.provider_type,
        updates.base_url !== undefined ? updates.base_url.trim().replace(/\/+$/, '') : existing.base_url,
        updates.api_key !== undefined ? updates.api_key.trim() : existing.api_key,
        updates.session_token !== undefined ? updates.session_token.trim() : existing.session_token,
        updates.custom_endpoint !== undefined ? updates.custom_endpoint.trim() : existing.custom_endpoint,
        updates.enabled !== undefined ? (updates.enabled ? 1 : 0) : existing.enabled,
        updates.poll_interval_ms !== undefined ? Number(updates.poll_interval_ms) : existing.poll_interval_ms,
        id
      ]
    );
    this.scheduleSave();
    return this._queryOne('SELECT * FROM panels WHERE id = ?', [id]);
  }

  deletePanel(id) {
    this.db.run('DELETE FROM panels WHERE id = ?', [id]);
    this.scheduleSave();
    return true;
  }

  updatePanelPollState(id, status, error = '', newlyAddedCount = 0) {
    this.db.run(
      `UPDATE panels SET
        last_poll_at = ?,
        last_status = ?,
        last_error = ?,
        total_fetched = total_fetched + ?
      WHERE id = ?`,
      [Date.now(), status, String(error || '').slice(0, 300), newlyAddedCount, id]
    );
    this.scheduleSave();
  }

  // ── OTP Records ───────────────────────────────────────────────────────────

  insertOtpRecords(records) {
    if (!Array.isArray(records) || records.length === 0) return [];
    const inserted = [];
    const now = Date.now();

    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO otp_records (
        dedup_hash, panel_id, panel_name, number, country_iso, country_name, country_flag,
        language, service, platform, otp_code, otp_digits, account_type,
        raw_message, sender_id, range_name, received_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of records) {
      if (!r.otpCode && !r.rawMessage) continue;
      const safeNumber = r.number || 'Live Traffic';
      // Deduplicate by explicit dedupKey (if provided) or panel + number + otp + rawMessage
      const dedupKey = r.dedupKey || `${r.panelName}|${safeNumber}|${r.otpCode}|${r.rawMessage}`;
      const dedupHash = crypto.createHash('sha256').update(dedupKey).digest('hex');

      stmt.run([
        dedupHash,
        r.panelId || null,
        r.panelName,
        safeNumber,
        r.countryIso,
        r.countryName,
        r.countryFlag,
        r.language,
        r.service,
        r.platform,
        r.otpCode,
        r.otpDigits,
        r.accountType,
        r.rawMessage,
        r.senderId || '',
        r.rangeName || '',
        r.receivedAt || now,
        now
      ]);

      if (this.db.getRowsModified() > 0) {
        inserted.push({ ...r, dedupHash });
      }
    }
    stmt.free();

    if (inserted.length > 0) {
      this.scheduleSave();
    }
    return inserted;
  }

  /**
   * Build WHERE clause for dashboard & OTP stream queries
   */
  _buildFilterWhere(filters = {}) {
    const clauses = [];
    const params = [];

    if (filters.timeWindowSeconds && Number(filters.timeWindowSeconds) > 0) {
      const cutoff = Date.now() - Number(filters.timeWindowSeconds) * 1000;
      clauses.push('received_at >= ?');
      params.push(cutoff);
    }
    if (filters.panel && filters.panel !== 'ALL') {
      clauses.push('panel_name = ?');
      params.push(filters.panel);
    }
    if (filters.service && filters.service !== 'ALL') {
      clauses.push('service = ?');
      params.push(filters.service);
    }
    if (filters.platform && filters.platform !== 'ALL') {
      clauses.push('platform = ?');
      params.push(filters.platform);
    }
    if (filters.country && filters.country !== 'ALL') {
      clauses.push('country_iso = ?');
      params.push(filters.country);
    }
    if (filters.language && filters.language !== 'ALL') {
      clauses.push('language = ?');
      params.push(filters.language);
    }
    if (filters.accountType && filters.accountType !== 'ALL') {
      clauses.push('account_type = ?');
      params.push(filters.accountType);
    }
    if (filters.search && String(filters.search).trim()) {
      const q = `%${String(filters.search).trim()}%`;
      clauses.push('(number LIKE ? OR otp_code LIKE ? OR raw_message LIKE ?)');
      params.push(q, q, q);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return { whereSql, params };
  }

  getDashboardData(filters = {}) {
    const { whereSql, params } = this._buildFilterWhere(filters);
    const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), 500);

    const totalRow = this._queryOne(`SELECT COUNT(*) AS cnt FROM otp_records ${whereSql}`, params);
    const totalHits = totalRow ? totalRow.cnt : 0;

    const allTimeRow = this._queryOne('SELECT COUNT(*) AS cnt FROM otp_records');
    const allTimeTotal = allTimeRow ? allTimeRow.cnt : 0;

    // Hits per minute based on timeWindowSeconds (or last 60s if All Time)
    let hitsPerMinute = 0;
    if (filters.timeWindowSeconds && Number(filters.timeWindowSeconds) > 0) {
      const mins = Math.max(Number(filters.timeWindowSeconds) / 60, 1 / 60);
      hitsPerMinute = Number((totalHits / mins).toFixed(1));
    } else {
      const lastMin = this._queryOne('SELECT COUNT(*) AS cnt FROM otp_records WHERE received_at >= ?', [Date.now() - 60000]);
      hitsPerMinute = lastMin ? lastMin.cnt : 0;
    }

    // Top 10 Countries
    const topCountries = this._queryAll(
      `SELECT
        country_iso,
        country_name,
        country_flag,
        COUNT(*) AS hits,
        SUM(CASE WHEN account_type = 'New Account' THEN 1 ELSE 0 END) AS new_count,
        SUM(CASE WHEN account_type = 'Forget Account' THEN 1 ELSE 0 END) AS forget_count,
        MAX(received_at) AS last_hit
      FROM otp_records
      ${whereSql}
      GROUP BY country_iso, country_name, country_flag
      ORDER BY hits DESC, last_hit DESC
      LIMIT 10`,
      params
    );

    // Combination Matrix: Country + Range + Language + Platform + AccountType + Panel
    const combinations = this._queryAll(
      `SELECT
        country_iso,
        country_name,
        country_flag,
        range_name,
        language,
        service,
        platform,
        account_type,
        panel_name,
        COUNT(*) AS hits,
        MAX(received_at) AS last_hit
      FROM otp_records
      ${whereSql}
      GROUP BY country_iso, range_name, language, service, platform, account_type, panel_name
      ORDER BY hits DESC, last_hit DESC
      LIMIT 35`,
      params
    );

    // Panel Breakdown
    const panelBreakdown = this._queryAll(
      `SELECT panel_name, COUNT(*) AS hits
       FROM otp_records
       ${whereSql}
       GROUP BY panel_name
       ORDER BY hits DESC`,
      params
    );

    // Top Hit Range
    const rangeWhere = whereSql ? `${whereSql} AND range_name != ''` : `WHERE range_name != ''`;
    const topRange = this._queryOne(
      `SELECT
        range_name,
        country_iso,
        country_name,
        panel_name,
        COUNT(*) AS hits,
        MAX(received_at) AS last_hit
      FROM otp_records
      ${rangeWhere}
      GROUP BY range_name
      ORDER BY hits DESC, last_hit DESC
      LIMIT 1`,
      params
    );

    // Live OTP Stream (Top 10 or requested limit)
    const recentOtps = this._queryAll(
      `SELECT *
       FROM otp_records
       ${whereSql}
       ORDER BY received_at DESC, id DESC
       LIMIT ?`,
      [...params, limit]
    );

    // Distinct filter options from DB
    const filterOptions = {
      panels: this._queryAll('SELECT DISTINCT panel_name AS val FROM otp_records ORDER BY val ASC').map(r => r.val),
      services: this._queryAll('SELECT DISTINCT service AS val FROM otp_records ORDER BY val ASC').map(r => r.val),
      platforms: this._queryAll('SELECT DISTINCT platform AS val FROM otp_records ORDER BY val ASC').map(r => r.val),
      countries: this._queryAll('SELECT DISTINCT country_iso AS iso, country_name AS name, country_flag AS flag FROM otp_records ORDER BY country_name ASC'),
      languages: this._queryAll('SELECT DISTINCT language AS val FROM otp_records ORDER BY val ASC').map(r => r.val)
    };

    return {
      totalHits,
      allTimeTotal,
      hitsPerMinute,
      topCountries,
      topRange,
      combinations,
      panelBreakdown,
      recentOtps,
      filterOptions
    };
  }

  clearRecords() {
    this.db.run('DELETE FROM otp_records');
    this.db.run('UPDATE panels SET total_fetched = 0');
    this.saveSync();
    return true;
  }
}

module.exports = SmsDatabase;
