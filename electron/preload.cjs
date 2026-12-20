const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('trpgDesktop', {
  loadStore: () => ipcRenderer.invoke('trpg:load-store'),
  saveStore: (store) => ipcRenderer.invoke('trpg:save-store', store),
  validatePaths: (paths) => ipcRenderer.invoke('trpg:validate-paths', paths),
  pickImageFile: (initialDir) =>
    ipcRenderer.invoke('trpg:pick-image', initialDir || ''),
  getImageUrl: (imagePath) =>
    `trpg-img://local/?path=${encodeURIComponent(imagePath)}&t=${Date.now()}`,
});
