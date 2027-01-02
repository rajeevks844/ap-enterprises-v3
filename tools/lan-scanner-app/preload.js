const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('APTool', {
  getInfo: () => ipcRenderer.invoke('tool:info'),
  getBrands: () => ipcRenderer.invoke('tool:brands'),
  scan: (opts) => ipcRenderer.invoke('tool:scan', opts),
  onScanProgress: (cb) => {
    const fn = (_ev, data) => cb(data);
    ipcRenderer.on('tool:scan-progress', fn);
    return () => ipcRenderer.removeListener('tool:scan-progress', fn);
  },
  getDevices: () => ipcRenderer.invoke('tool:get-devices'),
  saveDevice: (dev) => ipcRenderer.invoke('tool:save-device', dev),
  deleteDevice: (id) => ipcRenderer.invoke('tool:delete-device', id),
  exportCsv: () => ipcRenderer.invoke('tool:export-csv'),
  testRtsp: (opts) => ipcRenderer.invoke('tool:test-rtsp', opts),
  testOnvif: (opts) => ipcRenderer.invoke('tool:test-onvif', opts),
  detectChannels: (opts) => ipcRenderer.invoke('tool:detect-channels', opts),
  fetchSnapshot: (opts) => ipcRenderer.invoke('tool:snapshot', opts),
  saveSnapshot: (opts) => ipcRenderer.invoke('tool:save-snapshot', opts),
  getStreamEngines: () => ipcRenderer.invoke('tool:stream-engines'),
  startStream: (opts) => ipcRenderer.invoke('tool:stream-start', opts),
  stopStream: (streamId) => ipcRenderer.invoke('tool:stream-stop', streamId),
  probeStream: (rtspUrl) => ipcRenderer.invoke('tool:probe', rtspUrl),
  pingHost: (host) => ipcRenderer.invoke('tool:ping', host),
  bulkTest: (rows) => ipcRenderer.invoke('tool:bulk-test', rows),
  importExcel: () => ipcRenderer.invoke('tool:import-excel'),
  exportBulkCsv: (rows) => ipcRenderer.invoke('tool:export-bulk-csv', rows),
  recStart: (opts) => ipcRenderer.invoke('tool:rec-start', opts),
  recStop: (id) => ipcRenderer.invoke('tool:rec-stop', id),
  recList: (dir) => ipcRenderer.invoke('tool:rec-list', dir),
  recDelete: (opts) => ipcRenderer.invoke('tool:rec-delete', opts),
  recChooseDir: () => ipcRenderer.invoke('tool:rec-choose-dir'),
  recOpenDir: (dir) => ipcRenderer.invoke('tool:rec-open-dir', dir),
  recOpenFile: (fp) => ipcRenderer.invoke('tool:rec-open-file', fp),
  launchPlayer: (opts) => ipcRenderer.invoke('tool:launch-player', opts),
  checkUpdate: () => ipcRenderer.invoke('tool:check-update'),
  downloadUpdate: (opts) => ipcRenderer.invoke('tool:download-update', opts),
  onUpdateProgress: (cb) => {
    const fn = (_ev, data) => cb(data);
    ipcRenderer.on('tool:update-progress', fn);
    return () => ipcRenderer.removeListener('tool:update-progress', fn);
  },
  scanWifi: () => ipcRenderer.invoke('tool:scan-wifi'),
  ptzCmd: (opts) => ipcRenderer.invoke('tool:ptz-cmd', opts),
  applyCamSettings: (opts) => ipcRenderer.invoke('tool:apply-cam-settings', opts),
  addSubnetAlias: (opts) => ipcRenderer.invoke('tool:add-subnet-alias', opts),
  openExternal: (url) => ipcRenderer.invoke('tool:open-external', url)
});
