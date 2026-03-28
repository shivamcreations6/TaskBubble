const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    moveWindow: (x, y) => ipcRenderer.send('window-move', x, y),
    resizeWindow: (expanded) => ipcRenderer.send('window-resize', expanded),
    snapToEdge: () => ipcRenderer.invoke('snap-to-edge'),
    quitApp: () => ipcRenderer.send('quit-app'),
    getTasks: () => ipcRenderer.invoke('get-tasks'),
    saveTasks: (tasks) => ipcRenderer.invoke('save-tasks', tasks),
    onExternalExpand: (callback) => ipcRenderer.on('external-expand', callback)
});
