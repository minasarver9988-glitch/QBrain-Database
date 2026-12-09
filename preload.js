const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('smsDb', {
  // Window
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  copyText: (text) => ipcRenderer.invoke('clipboard:copy', text),

  // Dashboard & Queries
  getDashboard: (filters) => ipcRenderer.invoke('db:get-dashboard', filters),
  clearRecords: () => ipcRenderer.invoke('db:clear-records'),

  // Panels
  listPanels: () => ipcRenderer.invoke('panels:list'),
  addPanel: (panel) => ipcRenderer.invoke('panels:add', panel),
  updatePanel: (id, updates) => ipcRenderer.invoke('panels:update', { id, updates }),
  deletePanel: (id) => ipcRenderer.invoke('panels:delete', id),
  pollPanelNow: (id) => ipcRenderer.invoke('panels:poll-now', id),
  importFromFbAutomation: () => ipcRenderer.invoke('panels:import-fb'),

  // Poller
  getPollerStatus: () => ipcRenderer.invoke('poller:status'),
  startPoller: () => ipcRenderer.invoke('poller:start'),
  stopPoller: () => ipcRenderer.invoke('poller:stop'),

  // Multi-Panel World Live Traffic Feeds
  getLiveFeedsStatus: () => ipcRenderer.invoke('live-feeds:status'),
  startLiveFeed: (key) => ipcRenderer.invoke('live-feeds:start', key),
  openLiveFeedWindow: (key) => ipcRenderer.invoke('live-feeds:open', key),
  stopLiveFeed: (key) => ipcRenderer.invoke('live-feeds:stop', key),

  // Events
  onNewOtps: (cb) => ipcRenderer.on('poller:new-otps', (_e, data) => cb(data)),
  onPanelUpdated: (cb) => ipcRenderer.on('poller:panel-updated', (_e, id) => cb(id)),
  onPollerStatus: (cb) => ipcRenderer.on('poller:status', (_e, st) => cb(st)),
  onLiveFeedsStatus: (cb) => ipcRenderer.on('live-feeds:status', (_e, st) => cb(st))
});
