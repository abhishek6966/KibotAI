'use strict';

const { app, BrowserWindow, Menu, Notification, Tray, dialog, globalShortcut, nativeImage, shell, ipcMain, session } = require('electron');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const HOST = '127.0.0.1';
const PORT = 47231;
const OFFLINE_FILE = path.resolve(__dirname, 'offline.html');

let mainWindow = null;
let tray = null;
let serverChild = null;
let hostHandle = null;
let quitting = false;
let failing = false;
let appUrl = `http://${HOST}:${PORT}`;
let launchAtStartup = false;
let dataRoot = '';
let logic = null;

function crashLogPath() {
  const dir = dataRoot ? path.join(dataRoot, 'logs') : path.join(require('node:os').tmpdir(), 'kibotai-logs');
  return path.join(dir, 'crash.log');
}

function stopChildren() {
  try {
    if (serverChild && !serverChild.killed) serverChild.kill();
  } catch (_err) { /* already gone */ }
  serverChild = null;
  try {
    if (hostHandle) hostHandle.close();
  } catch (_err) { /* already gone */ }
  hostHandle = null;
  try {
    if (tray) tray.destroy();
  } catch (_err) { /* already gone */ }
  tray = null;
}

function failLaunch(error) {
  if (failing) return;
  failing = true;
  quitting = true;
  logCrash(error);
  const logPath = crashLogPath();
  const message = error instanceof Error ? error.message : String(error);
  try {
    dialog.showErrorBox('KibotAI could not start', `${message}\n\nDetails were written to:\n${logPath}`);
  } catch (_err) { /* dialog is best-effort before exit */ }
  stopChildren();
  app.exit(1);
}

function logCrash(error) {
  try {
    const dir = dataRoot ? path.join(dataRoot, 'logs') : path.join(require('node:os').tmpdir(), 'kibotai-logs');
    mkdirSync(dir, { recursive: true });
    const text = error instanceof Error ? error.stack || error.message : String(error);
    appendFileSync(path.join(dir, 'crash.log'), `${new Date().toISOString()}\t${text.replace(/\r?\n/g, '\n\t')}\n`);
  } catch (_err) {
    // A logging failure must not take the process down.
  }
}

function isAppUrl(url) {
  try {
    const parsed = new URL(url);
    const expected = new URL(appUrl);
    return parsed.protocol === 'http:' && parsed.hostname === expected.hostname && parsed.port === expected.port;
  } catch (_err) {
    return false;
  }
}

function isOfflineDocument(url) {
  if (!url.startsWith('file:')) return false;
  try {
    return path.resolve(fileURLToPath(url)) === OFFLINE_FILE;
  } catch (_err) {
    return false;
  }
}

function portIsOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: HOST, port });
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(800);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function webPreferences() {
  return {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    webviewTag: false,
    devTools: !app.isPackaged,
    backgroundThrottling: false,
  };
}

function openExternalHttp(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_err) {
    return;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
  shell.openExternal(parsed.href).catch(() => {});
}

function attachGuards(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: 'allow' };
    openExternalHttp(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url) || isOfflineDocument(url)) return;
    event.preventDefault();
    openExternalHttp(url);
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (isAppUrl(url) || isOfflineDocument(url)) return;
    event.preventDefault();
  });
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
  win.webContents.on('render-process-gone', (_event, details) => {
    logCrash(new Error(`Renderer gone: ${details.reason}`));
  });
}

function iconPath() {
  const png = path.join(__dirname, 'build', 'icon.png');
  return existsSync(png) ? png : undefined;
}

async function showWindow(protocolUrl) {
  if (!mainWindow || mainWindow.isDestroyed()) await createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  const route = protocolUrl && logic ? logic.routeFromProtocol(protocolUrl) : null;
  if (route && (await portIsOpen(Number(new URL(appUrl).port)))) {
    mainWindow.loadURL(`${appUrl}${route}`).catch(() => {});
  }
}

function notify(title, body) {
  if (!Notification.isSupported()) return;
  const image = iconPath();
  new Notification({ title, body, icon: image }).show();
}

function settingsFile() {
  return path.join(dataRoot, 'desktop-settings.json');
}

function saveLaunch(enabled) {
  launchAtStartup = enabled;
  writeFileSync(settingsFile(), JSON.stringify({ launchAtStartup: enabled }, null, 2));
  try {
    app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: true });
  } catch (error) {
    logCrash(error);
  }
  rebuildTray('Agents keep running in the tray.');
}

function rebuildTray(status) {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: status, enabled: false },
    { type: 'separator' },
    { label: 'Open KibotAI', click: () => { showWindow().catch(logCrash); } },
    { label: 'New chat', click: () => { showWindow('kibotai://chat').catch(logCrash); } },
    { label: 'Test notification', click: () => notify('KibotAI', 'Agents keep running while this tray icon is here.') },
    { label: 'Launch at startup', type: 'checkbox', checked: launchAtStartup, click: (item) => saveLaunch(item.checked) },
    { label: 'Open logs', click: () => shell.openPath(path.join(dataRoot, 'logs')) },
    { type: 'separator' },
    { label: 'Quit KibotAI', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`KibotAI — ${status}`);
}

async function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(['media', 'microphone', 'audioCapture', 'notifications', 'clipboard-sanitized-write'].includes(permission));
  });
  const image = iconPath();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'KibotAI',
    backgroundColor: '#F9FAFB',
    autoHideMenuBar: true,
    icon: image,
    webPreferences: webPreferences(),
  });
  attachGuards(mainWindow);
  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });
  await mainWindow.loadFile(OFFLINE_FILE);
}

function buildMenu() {
  const submenu = [
    { label: 'Show', click: () => { showWindow().catch(logCrash); } },
    { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.webContents.reload() },
  ];
  if (!app.isPackaged) {
    submenu.push({
      label: 'Toggle DevTools',
      accelerator: 'CmdOrCtrl+Shift+I',
      click: () => mainWindow && mainWindow.webContents.toggleDevTools(),
    });
  }
  submenu.push({ type: 'separator' }, { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => { quitting = true; app.quit(); } });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'KibotAI', submenu }]));
}

async function waitForServer(port) {
  for (let i = 0; i < 80; i += 1) {
    if (await portIsOpen(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function startServer(env, port, standaloneDir) {
  if (app.isPackaged) {
    const serverJs = path.join(standaloneDir, 'server.js');
    serverChild = spawn(process.execPath, [serverJs], {
      cwd: standaloneDir,
      env: { ...env, ELECTRON_RUN_AS_NODE: '1', PORT: String(port), HOSTNAME: HOST },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    watchServer(serverChild);
    return;
  }
  const root = path.resolve(__dirname, '../..');
  const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  serverChild = spawn(process.execPath, [nextBin, 'dev', '--turbopack', '-H', HOST, '-p', String(port)], {
    cwd: root,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  watchServer(serverChild);
}

function watchServer(child) {
  child.on('error', (error) => logCrash(error));
  child.on('exit', (code, signal) => {
    if (quitting || failing) return;
    logCrash(new Error(`The Next.js server stopped (${signal || code}).`));
  });
  if (child.stderr) {
    child.stderr.on('data', (chunk) => {
      const text = String(chunk).trim();
      if (text) logCrash(new Error(text.slice(0, 4000)));
    });
  }
}

async function bootServer(token) {
  const already = await portIsOpen(PORT);
  const chosen = already && app.isPackaged ? 47331 : PORT;
  appUrl = `http://${HOST}:${chosen}`;
  const secretsPath = path.join(dataRoot, 'secrets.json');
  let secrets = {};
  try { secrets = JSON.parse(readFileSync(secretsPath, 'utf8')); } catch (_err) { secrets = {}; }
  secrets = logic.ensureSecrets(secrets, randomBytes);
  writeFileSync(secretsPath, JSON.stringify(secrets, null, 2));
  const bundledSchema = path.join(__dirname, 'schema.sql');
  const schemaFile = existsSync(bundledSchema) ? bundledSchema : path.join(process.resourcesPath, 'schema.sql');
  const prepare = await import('./prepare-data.mjs');
  if (prepare.schemaReady(schemaFile)) {
    splash('Updating database…', 0.42);
    prepare.ensureDatabase(prepare.databasePath(dataRoot), readFileSync(schemaFile, 'utf8'));
  }
  let standaloneDir = '';
  if (app.isPackaged) {
    const archive = path.join(process.resourcesPath, 'standalone.tgz');
    if (!existsSync(archive)) throw new Error('standalone.tgz is missing from the install.');
    standaloneDir = path.join(dataRoot, 'runtime', 'standalone');
    const unpack = await import('./standalone-archive.mjs');
    let total = 1;
    try {
      total = Math.max(1, Number(JSON.parse(readFileSync(path.join(process.resourcesPath, 'standalone.meta.json'), 'utf8')).files) || 1);
    } catch (_err) {
      total = 1;
    }
    splash('Unpacking KibotAI…', 0.22);
    await unpack.ensureStandalone({
      archive,
      dest: standaloneDir,
      stamp: unpack.runtimeStamp(app.getVersion(), archive),
      onProgress: (files) => splash('Unpacking KibotAI…', 0.22 + 0.36 * Math.min(1, files / total)),
    });
  }
  splash('Starting KibotAI…', 0.68);
  const env = {
    ...process.env,
    KIBOTAI_DESKTOP: '1',
    KIBOTAI_DATA_DIR: dataRoot,
    KIBOTAI_HELPER_HOME: path.join(dataRoot, 'helper'),
    KIBOTAI_HOST_URL: hostHandle.url,
    KIBOTAI_HOST_TOKEN: token,
    DATABASE_URL: logic.sqliteUrl(dataRoot),
    AUTH_SECRET: secrets.authSecret,
    ENCRYPTION_SECRET: secrets.encryptionSecret,
    PORT: String(chosen),
    HOSTNAME: HOST,
  };
  if (!already || app.isPackaged) {
    if (await portIsOpen(chosen)) {
      // Another packaged launch should not start a second server.
    } else {
      startServer(env, chosen, standaloneDir);
    }
  }
  const up = await waitForServer(chosen);
  if (!up) logCrash(new Error(`Server did not listen on ${chosen}`));
  return up;
}

function registerProtocol() {
  if (process.defaultApp) {
    if (process.argv.length >= 2) app.setAsDefaultProtocolClient('kibotai', process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient('kibotai');
  }
}

function splash(step, progress, error) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const payload = JSON.stringify({ step, progress, error: error || '' });
  mainWindow.webContents.executeJavaScript(`window.kibotaiSplash && window.kibotaiSplash(${payload})`).catch(() => {});
}

async function checkUpdates() {
  const feed = process.env.KIBOTAI_UPDATE_URL || '';
  if (!app.isPackaged || !/^https?:\/\//.test(feed)) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.setFeedURL({ provider: 'generic', url: feed });
    autoUpdater.on('error', (error) => logCrash(error));
    await autoUpdater.checkForUpdates();
  } catch (error) {
    logCrash(error);
  }
}

if (process.platform === 'win32') app.setAppUserModelId('app.kibotai.desktop');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  process.on('uncaughtException', (error) => failLaunch(error));
  process.on('unhandledRejection', (error) => logCrash(error));

  app.on('second-instance', (_event, argv) => {
    const link = argv.find((arg) => String(arg).startsWith('kibotai:'));
    showWindow(link).catch(logCrash);
  });
  app.on('open-url', (event, url) => {
    event.preventDefault();
    showWindow(url).catch(logCrash);
  });

  app.whenReady().then(async () => {
    logic = await import('./logic.mjs');
    dataRoot = logic.dataDir();
    mkdirSync(path.join(dataRoot, 'logs'), { recursive: true });
    try {
      launchAtStartup = logic.readDesktopSettings(readFileSync(settingsFile(), 'utf8')).launchAtStartup;
    } catch (_err) {
      launchAtStartup = false;
    }
    const token = randomBytes(24).toString('hex');
    const host = await import('./host-server.mjs');
    hostHandle = await host.startHost({
      token,
      hooks: {
        status: async () => ({ launchAtStartup, dataDir: dataRoot, shortcut: logic.CHAT_SHORTCUT, server: appUrl }),
        startup: async (enabled) => saveLaunch(enabled),
        notify,
        open: async (route) => {
          const safe = route.startsWith('/') && !route.startsWith('//') ? route : '/home';
          await showWindow();
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(`${appUrl}${safe}`).catch(logCrash);
        },
      },
    });
    buildMenu();
    const image = iconPath();
    tray = new Tray(image ? nativeImage.createFromPath(image) : nativeImage.createEmpty());
    rebuildTray('Starting');
    tray.on('click', () => { showWindow().catch(logCrash); });
    await createWindow();
    splash('Preparing your workspace…', 0.12);
    const launch = async () => {
      try {
        splash('Preparing your workspace…', 0.18);
        const up = await bootServer(token);
        if (!up) {
          splash('KibotAI did not start.', 0.68, `The local server did not open. Details are in ${crashLogPath()}`);
          return;
        }
        splash('Opening KibotAI…', 0.92);
        rebuildTray('Agents running');
        if (mainWindow && !mainWindow.isDestroyed()) {
          await mainWindow.loadURL(`${appUrl}/home`).catch(async () => {
            await mainWindow.loadFile(OFFLINE_FILE);
            splash('KibotAI did not open.', 0.92, 'The window could not reach the local server.');
          });
        }
      } catch (error) {
        logCrash(error);
        const message = error instanceof Error ? error.message : String(error);
        if (mainWindow && !String(mainWindow.webContents.getURL()).startsWith('file:')) await mainWindow.loadFile(OFFLINE_FILE).catch(() => {});
        splash('KibotAI could not finish starting.', 0.4, message);
      }
    };
    ipcMain.handle('desktop:retry-boot', () => launch());
    ipcMain.handle('desktop:open-logs', () => shell.openPath(path.join(dataRoot, 'logs')));
    await launch();
    globalShortcut.register(logic.CHAT_SHORTCUT, () => { showWindow('kibotai://chat').catch(logCrash); });
    registerProtocol();
    ipcMain.handle('desktop:open-chat', () => showWindow('kibotai://chat'));
    ipcMain.handle('desktop:notify', (_event, body) => notify('KibotAI', String(body || '')));
    checkUpdates().catch(logCrash);
  }).catch((error) => {
    failLaunch(error);
  });

  app.on('activate', () => { showWindow().catch(logCrash); });
  app.on('window-all-closed', () => {
    // The tray process keeps the Next.js server, agents, and routines alive.
  });
  app.on('before-quit', () => {
    quitting = true;
    globalShortcut.unregisterAll();
    stopChildren();
  });
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}
