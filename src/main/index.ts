import { app, BrowserWindow } from 'electron';
import { join } from 'path';
import { registerIpcHandlers } from './ipc';
import { AdbService } from './services/adb-service';
import { LogService } from './services/log-service';
import { ScrcpyService } from './services/scrcpy-service';
import { SettingsStore } from './services/settings-store';
import type { DiagnosticLogEntry, ScrcpyStatus } from '../shared/types';

let mainWindow: BrowserWindow | null = null;
let scrcpyService: ScrcpyService | null = null;

async function createWindow(): Promise<void> {
  const userDataPath = app.getPath('userData');
  const settingsStore = new SettingsStore(join(userDataPath, 'settings.json'));
  const logs = new LogService(join(userDataPath, 'diagnostic-logs.jsonl'));
  const adbService = new AdbService(settingsStore, logs);
  scrcpyService = new ScrcpyService(settingsStore, logs);

  registerIpcHandlers({ settingsStore, adbService, scrcpyService, logs });

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 980,
    minHeight: 640,
    title: 'Phone Control',
    backgroundColor: '#f6f8fb',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devServerUrl = process.env.VITE_DEV_SERVER_URL;
    const allowed = devServerUrl ? url.startsWith(devServerUrl) : url.startsWith('file://');
    if (!allowed) {
      event.preventDefault();
    }
  });

  logs.on('entry', (entry: DiagnosticLogEntry) => {
    mainWindow?.webContents.send('logs:entry', entry);
  });

  scrcpyService.on('status', (status: ScrcpyStatus) => {
    mainWindow?.webContents.send('control:scrcpy-status', status);
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    await mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  await createWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  scrcpyService?.cleanup();
});
