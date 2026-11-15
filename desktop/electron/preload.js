'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kibotai', {
  openChat() {
    return ipcRenderer.invoke('desktop:open-chat');
  },
  notify(body) {
    return ipcRenderer.invoke('desktop:notify', String(body || '').slice(0, 180));
  },
});
