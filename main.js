const { app, BrowserWindow, ipcMain, screen, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let currentEdge = 'left';

const tasksFilePath = path.join(app.getPath('userData'), 'tasks.json');

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 60,
        height: 60,
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        resizable: false,
        skipTaskbar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    mainWindow.loadFile('index.html');
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
            mainWindow.webContents.send('external-expand');
        }
    });

    app.whenReady().then(() => {
        app.setAppUserModelId("com.shiva.taskbubble");
        createWindow();
        
        globalShortcut.register('CommandOrControl+Shift+T', () => {
            if (mainWindow) {
                if (mainWindow.isMinimized()) mainWindow.restore();
                mainWindow.focus();
                mainWindow.webContents.send('external-expand');
            }
        });

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                createWindow();
            }
        });
    });
}

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// Window Movement Logic
ipcMain.on('window-move', (event, x, y) => {
    if (mainWindow) {
        mainWindow.setPosition(x, y);
    }
});

// Edge Snapping Logic
ipcMain.handle('snap-to-edge', () => {
    if (!mainWindow) return 'none';
    const bounds = mainWindow.getBounds();
    const display = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y });
    
    const distanceLeft = bounds.x - display.workArea.x;
    const distanceRight = (display.workArea.x + display.workArea.width) - (bounds.x + bounds.width);
    
    // Snap if within 150px of the edge
    const SNAP_THRESHOLD = 150;
    
    if (distanceLeft < SNAP_THRESHOLD) {
        mainWindow.setPosition(display.workArea.x, bounds.y);
        currentEdge = 'left';
        return 'left';
    } else if (distanceRight < SNAP_THRESHOLD) {
        mainWindow.setPosition(display.workArea.x + display.workArea.width - bounds.width, bounds.y);
        currentEdge = 'right';
        return 'right';
    } else {
        currentEdge = 'none';
        return 'none';
    }
});

// Window Expansion/Shrinking Logic
ipcMain.on('window-resize', (event, expanded) => {
    if (!mainWindow) return;
    const bounds = mainWindow.getBounds();
    const display = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y });
    
    let newWidth = expanded ? 350 : 60;
    let newHeight = expanded ? 500 : 60;
    let newX = bounds.x;
    let newY = bounds.y;

    if (expanded) {
        // Shoving inwards if needed (clamping so panel doesn't go off-screen)
        if (newX + newWidth > display.workArea.x + display.workArea.width) {
            newX = display.workArea.x + display.workArea.width - newWidth;
        }
        if (newY + newHeight > display.workArea.y + display.workArea.height) {
            newY = display.workArea.y + display.workArea.height - newHeight;
        }
    } else {
        // Collapsing to mini mode: stick to snapped edge
        if (currentEdge === 'right') {
            newX = display.workArea.x + display.workArea.width - newWidth;
        } else if (currentEdge === 'left') {
            newX = display.workArea.x;
        }
    }

    mainWindow.setBounds({ x: newX, y: newY, width: newWidth, height: newHeight });
});

// Quit handler
ipcMain.on('quit-app', () => {
    app.quit();
});

// Local JSON Storage logic
ipcMain.handle('get-tasks', () => {
    try {
        if (fs.existsSync(tasksFilePath)) {
            const data = fs.readFileSync(tasksFilePath, 'utf8');
            return JSON.parse(data);
        }
    } catch (e) {
        console.error('Error reading tasks', e);
    }
    return {};
});

ipcMain.handle('save-tasks', (event, tasks) => {
    try {
        fs.writeFileSync(tasksFilePath, JSON.stringify(tasks, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error('Error saving tasks', e);
        return false;
    }
});
