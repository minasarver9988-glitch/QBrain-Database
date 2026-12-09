/**
 * IVA World Live Test Feed Bridge
 * Connects to https://www.ivasms.com/portal/live/test_sms inside a persistent
 * Electron Chromium session, intercepts Socket.IO `send_message_test` frames
 * via Chrome DevTools Protocol (Network.webSocketFrameReceived), and streams
 * worldwide OTPs into SmsDatabase in real time.
 */

const EventEmitter = require('events');
const { BrowserWindow } = require('electron');
const { parseSmsRecord } = require('./sms-parser');

const LIVE_URL = 'https://www.ivasms.com/portal/live/test_sms';

class IvaLiveFeed extends EventEmitter {
  constructor(db) {
    super();
    this.db = db;
    this.win = null;
    this.running = false;
    this.connected = false;
    this.totalReceived = 0;
    this.lastStatus = 'stopped';
  }

  _ensureWindow(show = false) {
    if (this.win && !this.win.isDestroyed()) {
      if (show) {
        this.win.show();
        this.win.focus();
      }
      return this.win;
    }

    this.win = new BrowserWindow({
      width: 520,
      height: 760,
      show,
      title: 'QBrain Database - IVA World Live Test Feed',
      backgroundColor: '#0b0f19',
      webPreferences: {
        partition: 'persist:ivasms-live',
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    this.win.on('close', (e) => {
      if (this.running && this.win && !this.win.isDestroyed()) {
        e.preventDefault();
        this.win.hide();
      }
    });

    this.win.on('closed', () => {
      this.win = null;
      this.connected = false;
      this._emitStatus();
    });

    this._attachDebugger(this.win);
    this.win.loadURL(LIVE_URL);
    return this.win;
  }

  _attachDebugger(win) {
    const wc = win.webContents;
    try {
      if (!wc.debugger.isAttached()) {
        wc.debugger.attach('1.3');
      }
      wc.debugger.sendCommand('Network.enable');

      wc.debugger.on('message', (_event, method, params) => {
        if (method === 'Network.webSocketCreated') {
          const url = params?.url || '';
          if (url.includes('ivasms.com/live/socket.io')) {
            this.connected = true;
            this.lastStatus = 'listening';
            this._emitStatus();
          }
        } else if (method === 'Network.webSocketClosed') {
          this.connected = false;
          if (this.running) {
            this.lastStatus = 'reconnecting';
            this._emitStatus();
          }
        } else if (method === 'Network.webSocketFrameReceived') {
          const payload = params?.response?.payloadData;
          if (payload) {
            this._handleWsPayload(payload);
          }
        }
      });

      wc.on('did-finish-load', () => {
        const currentUrl = wc.getURL();
        if (currentUrl.includes('/login')) {
          this.lastStatus = 'login_required';
          this.connected = false;
          this._emitStatus();
        }
      });
    } catch (err) {
      this.lastStatus = `debugger_error: ${err.message}`;
      this._emitStatus();
    }
  }

  _handleWsPayload(rawPayload) {
    // Expected Socket.IO frame: 42/livesms,["send_message_test",{...}]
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
        { id: null, name: 'IVA Live Feed' }
      );

      // Unique per arrival (5s bucket + termination_id + number + message)
      parsed.dedupKey = `IVA Live Feed|${data.termination_id || ''}|${parsed.number}|${parsed.rawMessage}|${Math.floor(now / 5000)}`;

      const inserted = this.db.insertOtpRecords([parsed]);
      if (inserted.length > 0) {
        this.totalReceived += inserted.length;
        this.lastStatus = 'listening';
        this.connected = true;
        this.emit('new-otps', inserted);
        this._emitStatus();
      }
    } catch (_e) {
      // Ignore malformed/non-JSON frames
    }
  }

  _emitStatus() {
    this.emit('status', this.getStatus());
  }

  getStatus() {
    return {
      running: this.running,
      connected: this.connected,
      totalReceived: this.totalReceived,
      lastStatus: this.lastStatus
    };
  }

  start(showWindow = false) {
    this.running = true;
    this.lastStatus = 'connecting';
    this._ensureWindow(showWindow);
    this._emitStatus();
    return this.getStatus();
  }

  openWindow() {
    this.running = true;
    this._ensureWindow(true);
    this._emitStatus();
    return this.getStatus();
  }

  stop() {
    this.running = false;
    this.connected = false;
    this.lastStatus = 'stopped';
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy();
      this.win = null;
    }
    this._emitStatus();
    return this.getStatus();
  }
}

module.exports = IvaLiveFeed;
