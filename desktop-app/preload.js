const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  notify: (payload) => {
    if (payload && typeof payload === 'object') {
      ipcRenderer.send('desktop-notify', {
        title: String(payload.title || 'Mahesh IES Academy'),
        body: String(payload.body || ''),
        url: payload.url ? String(payload.url) : '',
      });
    }
  },
});
