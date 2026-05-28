const { app, BrowserWindow, ipcMain, Tray, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let tray;
let isQuitting = false;

const configPath = path.join(app.getPath('userData'), 'config.json');

function sanitizeMainConfig(config = {}) {
  return {
    showTray: typeof config.showTray === 'boolean' ? config.showTray : true,
    openAtLogin: typeof config.openAtLogin === 'boolean' ? config.openAtLogin : false
  };
}

function isAllowedExternalUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (e) {
    return false;
  }
}

function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return sanitizeMainConfig(JSON.parse(fs.readFileSync(configPath, 'utf8')));
    }
  } catch (e) {
    console.error('Error loading config:', e);
  }
  // Default values
  return { showTray: true, openAtLogin: false };
}

function saveConfig(config) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(sanitizeMainConfig(config), null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving config:', e);
  }
}

function updateTrayAndDockVisibility(showTray) {
  if (showTray) {
    if (!tray) {
      createTray();
    }
    if (app.dock) {
      app.dock.hide();
    }
  } else {
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (app.dock) {
      app.dock.show();
    }
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 720,
    minWidth: 360,
    minHeight: 600,
    show: false,
    frame: false,
    titleBarStyle: 'hiddenInset',
    resizable: true,
    backgroundColor: '#0f172a', // Tailwind slate-900 to avoid flash of white
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function getTrayIconImage() {
  const { nativeImage } = require('electron');
  const base64Png = 'iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADCtfgjAAAACXBIWXMAAAsTAAALEwEAmpwYAAABH0lEQVQ4y83UsUtVURgA8N97T4eGoNAoRJAUBEPg0qKGBDdrEERD4NDg0t7SUtDS3tDS3tDS0tIQ/QEtDkLgEkRD4CCi3nOPw6H3vNej817wOz0f95zf931wzvlhjDGWx3asYxObOMQe9vBvLMYyFvAe6zjDq2KMCXgT6/iAh7jFCb5j/Wewi0N8xkt8wQ/cln8Vz/H2Z7CLbZzhJ9bwnmCewZfYwtv/wS6O8AFf8G7qC07xVvj+P1jXn/AVX1LpS6zG10/wOzzCT7zB6yR/Fmvx9zP4D9Z1inW9Fp+N9P+eZ/AL2MUnvMXrcN7D5yS4n/U9vMRLvC1oPZzgDT5jR5c4wM6fcRdrWMMF3gW0HjZwGmvZ/Bts4qGgeIcfj3hV9O9/H2v/AMkAVi+q3i0zAAAAAElFTkSuQmCC';
  return nativeImage.createFromBuffer(Buffer.from(base64Png, 'base64'));
}

function createTray() {
  tray = new Tray(getTrayIconImage());
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Abrir Ponto Inteligente', click: () => { mainWindow.show(); mainWindow.focus(); } },
    { label: '⚙️ Configurações', click: () => {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('open-settings');
      }
    },
    { type: 'separator' },
    { label: 'Sair', click: () => { isQuitting = true; app.quit(); } }
  ]);
  
  tray.setToolTip('Ponto Inteligente');
  tray.setContextMenu(contextMenu);
  
  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  const assetsDir = path.join(__dirname, 'assets');
  if (!fs.existsSync(assetsDir)){
    fs.mkdirSync(assetsDir);
  }

  const config = loadConfig();

  createWindow();
  
  updateTrayAndDockVisibility(config.showTray);

  app.setLoginItemSettings({
    openAtLogin: config.openAtLogin,
    openAsHidden: false
  });

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// IPC handlers
ipcMain.on('window-action', (event, action) => {
  if (!mainWindow) return;
  if (action === 'minimize') {
    mainWindow.minimize();
  } else if (action === 'close') {
    mainWindow.hide();
  }
});

ipcMain.on('set-always-on-top', (event, value) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(Boolean(value));
  }
});

ipcMain.on('open-external', (event, url) => {
  if (!isAllowedExternalUrl(url)) {
    console.warn('Blocked external URL:', url);
    return;
  }
  shell.openExternal(url);
});

ipcMain.on('update-config', (event, newConfig) => {
  newConfig = sanitizeMainConfig(newConfig);
  const currentConfig = loadConfig();
  
  if (newConfig.showTray !== currentConfig.showTray) {
    updateTrayAndDockVisibility(newConfig.showTray);
  }
  
  if (newConfig.openAtLogin !== currentConfig.openAtLogin) {
    app.setLoginItemSettings({
      openAtLogin: newConfig.openAtLogin,
      openAsHidden: false
    });
  }
  
  saveConfig(newConfig);
});

ipcMain.handle('get-config', () => {
  return loadConfig();
});

ipcMain.on('trigger-alarm', () => {
  if (mainWindow) {
    // Show window and force focus (pop on screen)
    mainWindow.show();
    mainWindow.focus();
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    
    // Temporarily float on top of everything to grab attention
    const wasAlwaysOnTop = mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    
    // Restore work space behavior and standard always on top state after 3 seconds
    setTimeout(() => {
      mainWindow.setVisibleOnAllWorkspaces(false);
      mainWindow.setAlwaysOnTop(wasAlwaysOnTop);
    }, 3000);
  }
});

ipcMain.on('set-alarm-mode', (event, active) => {
  if (!mainWindow) return;
  
  if (Boolean(active)) {
    // Make window resizable temporarily to resize it to full screen
    mainWindow.setResizable(true);
    
    // Get primary display screen size
    const { screen } = require('electron');
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.bounds;
    
    // Cover the screen
    mainWindow.setPosition(0, 0);
    mainWindow.setSize(width, height);
    
    // Force always on top of EVERYTHING (including Dock and Menu bar)
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    mainWindow.show();
    mainWindow.focus();
  } else {
    // Restore normal window
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setResizable(true);
    mainWindow.setSize(420, 720);
    mainWindow.center();
    mainWindow.setAlwaysOnTop(false);
  }
});
