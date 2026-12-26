const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tabs', {
  onState: (cb) => ipcRenderer.on('tabs-state', (_e, state) => cb(state)),
  select: (id) => ipcRenderer.send('tab-select', id),
  close: (id) => ipcRenderer.send('tab-close', id),
  newTab: () => ipcRenderer.send('tab-new'),
  ready: () => ipcRenderer.send('tabbar-ready'),
});
