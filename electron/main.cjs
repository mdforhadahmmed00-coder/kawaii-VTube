const path = require('node:path');
const { app, BrowserWindow, dialog, session, shell } = require('electron');

let mainWindow;
let server;
let appPort;

app.setName('Kawaii VTube');
app.setAppUserModelId('com.niamn.kawaiivtube');

function isAppOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && url.hostname === 'localhost' && Number(url.port) === appPort;
  } catch {
    return false;
  }
}

function configureMediaPermissions() {
  const appSession = session.defaultSession;
  appSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(isAppOrigin(webContents.getURL()) && ['media', 'camera', 'microphone'].includes(permission));
  });
  appSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => (
    isAppOrigin(requestingOrigin) && ['media', 'camera', 'microphone'].includes(permission)
  ));
}

function showStartupError(error) {
  const message = error.message || String(error);
  dialog.showErrorBox('Kawaii VTube could not start', message);
  app.quit();
}

function createWindow() {
  configureMediaPermissions();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 720,
    minHeight: 560,
    title: 'Kawaii VTube',
    autoHideMenuBar: true,
    backgroundColor: '#171b27',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppOrigin(url)) event.preventDefault();
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.on('page-title-updated', (event) => event.preventDefault());
  mainWindow.loadURL(`http://localhost:${appPort}`).catch(showStartupError);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    process.env.MCVT_DATA_DIR = path.join(app.getPath('userData'), 'data');
    if (app.isPackaged) {
      process.env.MCVT_THREE_ORBIT_CONTROLS_PATH = path.join(process.resourcesPath, 'three-addons', 'controls', 'OrbitControls.js');
    }
    process.env.PORT = '0';
    try {
      server = require('../server.js');
      server.once('listening', () => {
        const address = server.address();
        if (!address || typeof address === 'string') return showStartupError(new Error('The local app server did not start correctly.'));
        appPort = address.port;
        createWindow();
      });
      server.once('error', showStartupError);
    } catch (error) {
      showStartupError(error);
    }
  }).catch(showStartupError);

  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => {
    if (!mainWindow && server?.listening) createWindow();
  });
} else {
  app.quit();
}
