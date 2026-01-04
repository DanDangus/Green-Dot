const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, powerSaveBlocker } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

let mainWindow;
let tray;
let config = null;
let activeTimer = null;
let jiggleTimer = null;
let psbId = null;
const jiggleAvailable = process.platform === 'darwin' || process.platform === 'win32';
const JIGGLE_INTERVAL_SEC = 60;

const CONFIG_FILE = () => path.join(app.getPath('userData'), 'config.json');
const LOG_FILE = () => path.join(app.getPath('userData'), 'active-window.log');

const defaultConfig = {
  enabled: true,
  days: [1, 2, 3, 4, 5],
  start: '08:30',
  end: '17:00',
  openAtLogin: true
};

function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE(), 'utf8');
    return { ...defaultConfig, ...JSON.parse(raw) };
  } catch (err) {
    return { ...defaultConfig };
  }
}

function logLine(message) {
  try {
    const stamp = new Date().toISOString();
    fs.appendFileSync(LOG_FILE(), `${stamp} ${message}\n`);
  } catch (err) {
    // Ignore logging errors.
  }
}

function saveConfig(next) {
  config = { ...config, ...next };
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify(config, null, 2));
  updateLoginItem();
  updateTray();
  notifyState();
}

function updateLoginItem() {
  app.setLoginItemSettings({
    openAtLogin: !!config.openAtLogin
  });
}

function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function isWithinSchedule(now, cfg) {
  const day = now.getDay(); // 0=Sun
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = timeToMinutes(cfg.start);
  const end = timeToMinutes(cfg.end);

  if (start === end) return false;

  if (start < end) {
    return cfg.days.includes(day) && minutes >= start && minutes < end;
  }

  // Overnight schedule, e.g. 22:00-06:00
  if (minutes >= start) {
    return cfg.days.includes(day);
  }
  const prevDay = (day + 6) % 7;
  return cfg.days.includes(prevDay) && minutes < end;
}

function safeRobotMove() {
  if (!jiggleAvailable) return;
  if (process.platform === 'darwin') {
    execFile('/usr/bin/osascript', ['-e', 'tell application "System Events" to key code 56']);
  } else if (process.platform === 'win32') {
    const psCommand = `
$code = @'
using System;
using System.Runtime.InteropServices;
public class KeySend {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, int dwFlags, int dwExtraInfo);
}
'@
Add-Type -TypeDefinition $code -PassThru | Out-Null
[KeySend]::keybd_event(0x10,0,0,0)
[KeySend]::keybd_event(0x10,0,2,0)
`;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCommand],
      { windowsHide: true }
    );
  }
}

function startJiggleLoop() {
  if (jiggleTimer) return;
  jiggleTimer = setInterval(() => {
    safeRobotMove();
  }, JIGGLE_INTERVAL_SEC * 1000);
}

function stopJiggleLoop() {
  if (!jiggleTimer) return;
  clearInterval(jiggleTimer);
  jiggleTimer = null;
}

function setPowerSaveBlocker(on) {
  if (on && psbId == null) {
    psbId = powerSaveBlocker.start('prevent-app-suspension');
  } else if (!on && psbId != null) {
    powerSaveBlocker.stop(psbId);
    psbId = null;
  }
}

function evaluateActiveState() {
  const now = new Date();
  const within = config.enabled && isWithinSchedule(now, config);

  if (within) {
    startJiggleLoop();
    setPowerSaveBlocker(true);
  } else {
    stopJiggleLoop();
    setPowerSaveBlocker(false);
  }

  notifyState();
}

function notifyState() {
  if (!mainWindow) return;
  const now = new Date();
  const within = config.enabled && isWithinSchedule(now, config);
  mainWindow.webContents.send('state', {
    config,
    within,
    jiggleAvailable,
    platform: process.platform
  });
}

function updateTray() {
  if (!tray) return;
  const now = new Date();
  const within = config.enabled && isWithinSchedule(now, config);
  tray.setToolTip(`Green Dot: ${within ? 'ON' : 'OFF'}`);
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Settings', click: () => showWindow() },
    {
      label: config.enabled ? 'Pause' : 'Resume',
      click: () => saveConfig({ enabled: !config.enabled })
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);
  tray.setContextMenu(contextMenu);
}

function createTray() {
  const iconPath = path.join(__dirname, 'trayTemplate.png');
  let fileIcon = nativeImage.createFromPath(iconPath);
  if (fileIcon.isEmpty()) {
    try {
      const buf = fs.readFileSync(iconPath);
      fileIcon = nativeImage.createFromBuffer(buf);
    } catch (err) {
      // Ignore read errors; fall back to title.
    }
  }
  if (!fileIcon.isEmpty()) {
    fileIcon.setTemplateImage(true);
  }
  tray = new Tray(fileIcon.isEmpty() ? nativeImage.createEmpty() : fileIcon);
  updateTray();
  if (fileIcon.isEmpty()) {
    tray.setTitle('AW');
    logLine(`Tray created without image, showing title. iconPath=${iconPath}`);
  } else {
    logLine('Tray created with icon.');
  }
}

function showWindow() {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 360,
    height: 520,
    resizable: false,
    show: false,
    title: 'Green Dot',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('close', (e) => {
    if (!app.isQuiting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function startScheduler() {
  evaluateActiveState();
  activeTimer = setInterval(evaluateActiveState, 30 * 1000);
}

app.on('before-quit', () => {
  app.isQuiting = true;
});

app.whenReady().then(() => {
  logLine('App ready');
  config = loadConfig();
  updateLoginItem();
  createWindow();
  createTray();
  startScheduler();
  if (app.dock) {
    app.dock.hide();
  }
});

app.on('window-all-closed', (e) => {
  e.preventDefault();
});

ipcMain.handle('get-state', () => {
  const within = config.enabled && isWithinSchedule(new Date(), config);
  return { config, within, jiggleAvailable, platform: process.platform };
});

ipcMain.on('save-config', (_evt, next) => {
  saveConfig(next);
  evaluateActiveState();
});
