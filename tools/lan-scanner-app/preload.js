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
  openExternal: (url) => ipcRenderer.invoke('tool:open-external', url)
});
