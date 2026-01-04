const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('get-state'),
  saveConfig: (next) => ipcRenderer.send('save-config', next),
  testJiggle: () => ipcRenderer.send('test-jiggle'),
  onState: (cb) => ipcRenderer.on('state', (_evt, state) => cb(state))
});
