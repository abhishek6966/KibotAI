'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kibotai', {
  openChat() {
    return ipcRenderer.invoke('desktop:open-chat');
  },
  notify(body) {
    return ipcRenderer.invoke('desktop:notify', String(body || '').slice(0, 180));
  },
  retryBoot() {
    return ipcRenderer.invoke('desktop:retry-boot');
  },
  openLogs() {
    return ipcRenderer.invoke('desktop:open-logs');
  },
});
