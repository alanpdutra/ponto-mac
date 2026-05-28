const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.send('window-action', 'minimize'),
  closeWindow: () => ipcRenderer.send('window-action', 'close'),
  setAlwaysOnTop: (value) => ipcRenderer.send('set-always-on-top', Boolean(value)),
  triggerAlarm: () => ipcRenderer.send('trigger-alarm'),
  openExternal: (url) => {
    if (typeof url === 'string') ipcRenderer.send('open-external', url);
  },
  updateConfig: (config) => {
    if (config && typeof config === 'object') ipcRenderer.send('update-config', config);
  },
  getConfig: () => ipcRenderer.invoke('get-config'),
  setAlarmMode: (active) => ipcRenderer.send('set-alarm-mode', Boolean(active)),
  onOpenSettings: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('open-settings', (_event) => callback());
  }
});
