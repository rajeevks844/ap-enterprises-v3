const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('APTool', {
  getInfo: () => ipcRenderer.invoke('tool:info'),
  getBrands: () => ipcRenderer.invoke('tool:brands'),
  scan: (opts) => ipcRenderer.invoke('tool:scan', opts),
  getDevices: () => ipcRenderer.invoke('tool:get-devices'),
  saveDevice: (dev) => ipcRenderer.invoke('tool:save-device', dev),
  deleteDevice: (id) => ipcRenderer.invoke('tool:delete-device', id),
  exportCsv: () => ipcRenderer.invoke('tool:export-csv'),
  testRtsp: (opts) => ipcRenderer.invoke('tool:test-rtsp', opts),
  testOnvif: (opts) => ipcRenderer.invoke('tool:test-onvif', opts),
  detectChannels: (opts) => ipcRenderer.invoke('tool:detect-channels', opts),
  fetchSnapshot: (opts) => ipcRenderer.invoke('tool:snapshot', opts),
  getStreamEngines: () => ipcRenderer.invoke('tool:stream-engines'),
  startStream: (opts) => ipcRenderer.invoke('tool:stream-start', opts),
  stopStream: (streamId) => ipcRenderer.invoke('tool:stream-stop', streamId),
  launchPlayer: (opts) => ipcRenderer.invoke('tool:launch-player', opts),
  checkUpdate: () => ipcRenderer.invoke('tool:check-update'),
  openExternal: (url) => ipcRenderer.invoke('tool:open-external', url)
});
