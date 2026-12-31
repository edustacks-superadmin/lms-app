const { app, BrowserWindow, Menu, shell, dialog, nativeTheme, Notification, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');

const APP_URL = process.env.LMS_APP_URL || 'https://maheshiesacademy.edustacks.co.in';
const POST_POLL_INTERVAL_MS = 5 * 60 * 1000;

if (process.platform === 'win32') {
  app.setAppUserModelId('in.co.edustacks.maheshiesacademy.desktop');
}

const INTERNAL_HOST_PATTERNS = [
  'maheshiesacademy.edustacks.co.in',
  'edustacks.co.in',
  'localhost',
  '127.0.0.1',
  'accounts.google.com',
  'supabase.co',
  'razorpay.com',
];

function isInternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') return true;
    const host = parsed.hostname.toLowerCase();
    return INTERNAL_HOST_PATTERNS.some((pattern) => host === pattern || host.endsWith(`.${pattern}`));
  } catch {
    return false;
  }
}

let mainWindow = null;
let postPollTimer = null;

function getNotificationStatePath() {
  return path.join(app.getPath('userData'), 'notification-state.json');
}

function readNotificationState() {
  try {
    const raw = fs.readFileSync(getNotificationStatePath(), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeNotificationState(state) {
  try {
    fs.writeFileSync(getNotificationStatePath(), JSON.stringify(state, null, 2));
  } catch {
    // Ignore disk write errors
  }
}

function showDesktopToast({ title, body, url }) {
  if (!Notification.isSupported()) return;
  const iconPath = path.join(__dirname, 'build', 'icon.png');
  const notification = new Notification({
    title: title || 'Mahesh IES Academy',
    body: body || '',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    silent: false,
  });

  notification.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();

    if (url) {
      const targetUrl = url.startsWith('/') ? `${APP_URL}${url}` : url;
      if (isInternalUrl(targetUrl)) {
        mainWindow.loadURL(targetUrl);
      }
    }
  });

  notification.show();
}

async function checkLatestPostNotification(forceShow = false) {
  try {
    const res = await fetch(`${APP_URL}/api/public/latest-post`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return;
    const data = await res.json();
    const post = data?.post;
    if (!post?.id) return;

    const state = readNotificationState();
    const prevId = Number(state.lastNotifiedPostId || 0);
    const currentId = Number(post.id);

    const isFreshFirstRun = !prevId && post.created_at && (Date.now() - new Date(post.created_at).getTime() < 12 * 60 * 60 * 1000);
    const shouldNotify = forceShow || (prevId > 0 && currentId > prevId) || isFreshFirstRun;

    if (currentId > prevId) {
      writeNotificationState({ ...state, lastNotifiedPostId: currentId });
    }

    if (shouldNotify) {
      showDesktopToast({
        title: '📰 New Post — Mahesh IES Academy',
        body: post.title,
        url: `/posts/${post.slug || post.id}`,
      });
    }
  } catch {
    // Fail silently when offline
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'Mahesh IES Academy',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#020617' : '#f8fafc',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  // Prevent casual screen capture / screenshots of paid courses and test series
  if (process.env.DISABLE_CONTENT_PROTECTION !== '1') {
    mainWindow.setContentProtection(true);
  }

  const baseUa = mainWindow.webContents.getUserAgent();
  mainWindow.webContents.setUserAgent(`${baseUa} MaheshIESDesktopApp/1.0`);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalUrl(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isInternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (!validatedURL.startsWith('file://')) {
      mainWindow.loadFile(path.join(__dirname, 'offline.html'));
    }
  });

  mainWindow.loadURL(APP_URL);
}

function buildAppMenu() {
  const template = [
    {
      label: 'App',
      submenu: [
        {
          label: 'Home',
          accelerator: 'Alt+Home',
          click: () => mainWindow?.loadURL(APP_URL),
        },
        {
          label: 'Custom Test Builder',
          accelerator: 'Alt+T',
          click: () => mainWindow?.loadURL(`${APP_URL}/student/custom-test`),
        },
        {
          label: 'Back',
          accelerator: 'Alt+Left',
          click: () => {
            if (mainWindow?.webContents.canGoBack()) {
              mainWindow.webContents.goBack();
            }
          },
        },
        {
          label: 'Forward',
          accelerator: 'Alt+Right',
          click: () => {
            if (mainWindow?.webContents.canGoForward()) {
              mainWindow.webContents.goForward();
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Check for New Posts',
          click: () => checkLatestPostNotification(true),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildAppMenu();
    createWindow();
    setupAutoUpdater();

    ipcMain.on('desktop-notify', (_event, payload) => {
      if (payload && (payload.title || payload.body)) {
        showDesktopToast(payload);
      }
    });

    setTimeout(() => checkLatestPostNotification(false), 6000);
    postPollTimer = setInterval(() => checkLatestPostNotification(false), POST_POLL_INTERVAL_MS);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  function setupAutoUpdater() {
    if (!app.isPackaged) return;

    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('error', (err) => {
      // Fail silently in production if offline or update manifest is unavailable
      console.error('Auto-updater error:', err?.message || err);
    });

    autoUpdater.on('update-downloaded', (info) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      dialog
        .showMessageBox(mainWindow, {
          type: 'info',
          buttons: ['Restart Now', 'Later'],
          defaultId: 0,
          cancelId: 1,
          title: 'Update Ready',
          message: `Mahesh IES Academy v${info.version} has been downloaded.`,
          detail: 'Restart the app now to apply the update, or it will install automatically when you quit.',
        })
        .then(({ response }) => {
          if (response === 0) {
            autoUpdater.quitAndInstall();
          }
        })
        .catch(() => {});
    });

    // Delay initial check slightly so the window renders first
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 5000);
  }

  app.on('window-all-closed', () => {
    if (postPollTimer) {
      clearInterval(postPollTimer);
      postPollTimer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
