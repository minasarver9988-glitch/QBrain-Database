const { app, BrowserWindow, ipcMain, clipboard } = require('electron');
const path = require('path');
const SmsDatabase = require('./src/core/database');
const PanelPoller = require('./src/core/panel-poller');
const LiveFeedManager = require('./src/core/live-feed-manager');

// Suppress noisy Chromium WebRTC STUN DNS logs in console
app.commandLine.appendSwitch('log-level', '3');
app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');

let mainWindow = null;
let db = null;
let poller = null;
let liveFeeds = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1120,
    minHeight: 720,
    frame: false,
    backgroundColor: '#070b14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function broadcast(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

app.whenReady().then(async () => {
  db = new SmsDatabase(path.join(__dirname, 'data'));
  await db.init();

  poller = new PanelPoller(db);
  poller.on('new-otps', (otps) => broadcast('poller:new-otps', otps));
  poller.on('panel-updated', (panelId) => broadcast('poller:panel-updated', panelId));
  poller.on('status', (st) => broadcast('poller:status', st));
  poller.start();

  liveFeeds = new LiveFeedManager(db);
  liveFeeds.on('new-otps', (otps) => broadcast('poller:new-otps', otps));
  liveFeeds.on('status', (st) => broadcast('live-feeds:status', st));

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (liveFeeds) liveFeeds.stopAll();
  if (poller) poller.stop();
  if (db) db.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ── Window Controls ─────────────────────────────────────────────────────────
ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('window:close', () => mainWindow?.close());

// ── Database & Analytics ────────────────────────────────────────────────────
ipcMain.handle('db:get-dashboard', (_evt, filters) => {
  return db.getDashboardData(filters || {});
});

ipcMain.handle('db:clear-records', () => {
  return db.clearRecords();
});

ipcMain.handle('clipboard:copy', (_evt, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

// ── Panel Management ────────────────────────────────────────────────────────
ipcMain.handle('panels:list', () => db.getPanels());

ipcMain.handle('panels:add', (_evt, panel) => {
  const created = db.addPanel(panel);
  poller.syncPanelTimers();
  return created;
});

ipcMain.handle('panels:update', (_evt, { id, updates }) => {
  const updated = db.updatePanel(id, updates);
  poller.syncPanelTimers();
  return updated;
});

ipcMain.handle('panels:delete', (_evt, id) => {
  const ok = db.deletePanel(id);
  poller.syncPanelTimers();
  return ok;
});

ipcMain.handle('panels:poll-now', (_evt, id) => {
  return poller.pollPanelNow(id);
});

ipcMain.handle('panels:import-fb', () => {
  return poller.importFromFacebookAutomation();
});

// ── Poller Controls ─────────────────────────────────────────────────────────
ipcMain.handle('poller:status', () => ({ running: Boolean(poller?.running) }));
ipcMain.handle('poller:start', () => {
  poller.start();
  return { running: true };
});
ipcMain.handle('poller:stop', () => {
  poller.stop();
  return { running: false };
});

// ── Multi-Panel World Live Traffic Feeds ────────────────────────────────────
ipcMain.handle('live-feeds:status', () => liveFeeds.getAllStatuses());
ipcMain.handle('live-feeds:start', (_evt, key) => liveFeeds.start(key, false));
ipcMain.handle('live-feeds:open', (_evt, key) => liveFeeds.openWindow(key));
ipcMain.handle('live-feeds:stop', (_evt, key) => liveFeeds.stop(key));
