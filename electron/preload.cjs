const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronWindow', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  captureRect: (rect) => ipcRenderer.invoke('window:capture-rect', rect),
  readFile: (filePath) => ipcRenderer.invoke('file:read', filePath),
  askAgy: (payload) => ipcRenderer.invoke('ai:ask', payload),
  cancelAgy: (requestId) => ipcRenderer.send('ai:cancel', requestId),
  onAgyStream: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('ai:stream', listener);
    return () => ipcRenderer.removeListener('ai:stream', listener);
  },
});
