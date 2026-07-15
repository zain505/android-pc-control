import { dialog, ipcMain } from 'electron';
import { z } from 'zod';
import type { AppSettings, Result } from '../shared/types';
import {
  DeviceSerialSchema,
  ScrcpyOptionsSchema,
  SettingsUpdateSchema,
  validationErrorMessage
} from '../shared/validation';
import type { AdbService } from './services/adb-service';
import type { LogService } from './services/log-service';
import type { ScrcpyService } from './services/scrcpy-service';
import type { SettingsStore } from './services/settings-store';

interface IpcDependencies {
  settingsStore: SettingsStore;
  adbService: AdbService;
  scrcpyService: ScrcpyService;
  logs: LogService;
}

const NavigationRequestSchema = z.object({
  serial: DeviceSerialSchema,
  action: z.enum(['back', 'home', 'recents', 'power', 'wake', 'volumeUp', 'volumeDown'])
});

export function registerIpcHandlers({
  settingsStore,
  adbService,
  scrcpyService,
  logs
}: IpcDependencies): void {
  removeExistingHandlers();

  ipcMain.handle('settings:get', () => settingsStore.get());

  ipcMain.handle('settings:update', (_event, payload: unknown) => {
    const parsed = SettingsUpdateSchema.safeParse(payload);
    if (!parsed.success) {
      return failure(validationErrorMessage(parsed.error));
    }

    return success(settingsStore.update(parsed.data));
  });

  ipcMain.handle('settings:select-adb', async () => {
    return selectExecutable('Select adb.exe', (path) => settingsStore.update({ adbPath: path }));
  });

  ipcMain.handle('settings:select-scrcpy', async () => {
    return selectExecutable('Select scrcpy.exe', (path) => settingsStore.update({ scrcpyPath: path }));
  });

  ipcMain.handle('tools:status', async () => ({
    adb: await adbService.getAvailability(),
    scrcpy: await scrcpyService.getAvailability()
  }));

  ipcMain.handle('devices:list', async () => adbService.listDevices());

  ipcMain.handle('devices:remembered', () => settingsStore.get().rememberedDevices);

  ipcMain.handle('control:start-scrcpy', (_event, payload: unknown) => {
    const parsed = ScrcpyOptionsSchema.safeParse(payload);
    if (!parsed.success) {
      return failure(validationErrorMessage(parsed.error));
    }

    return scrcpyService.start(parsed.data);
  });

  ipcMain.handle('control:stop-scrcpy', () => scrcpyService.stop());

  ipcMain.handle('control:scrcpy-status', () => scrcpyService.getStatus());

  ipcMain.handle('control:navigation', async (_event, payload: unknown) => {
    const parsed = NavigationRequestSchema.safeParse(payload);
    if (!parsed.success) {
      return failure(validationErrorMessage(parsed.error));
    }

    return adbService.sendNavigation(parsed.data.serial, parsed.data.action);
  });

  ipcMain.handle('logs:list', () => logs.list());

  ipcMain.handle('logs:clear', () => {
    logs.clear();
  });
}

async function selectExecutable(
  title: string,
  update: (path: string) => AppSettings
): Promise<Result<AppSettings>> {
  const result = await dialog.showOpenDialog({
    title,
    properties: ['openFile'],
    filters: [
      {
        name: 'Windows executable',
        extensions: ['exe', 'cmd', 'bat']
      },
      {
        name: 'All files',
        extensions: ['*']
      }
    ]
  });

  if (result.canceled || result.filePaths.length === 0) {
    return failure('No executable selected.');
  }

  return success(update(result.filePaths[0]));
}

function success<T>(data: T): Result<T> {
  return { ok: true, data };
}

function failure(error: string): Result<never> {
  return { ok: false, error };
}

function removeExistingHandlers(): void {
  [
    'settings:get',
    'settings:update',
    'settings:select-adb',
    'settings:select-scrcpy',
    'tools:status',
    'devices:list',
    'devices:remembered',
    'control:start-scrcpy',
    'control:stop-scrcpy',
    'control:scrcpy-status',
    'control:navigation',
    'logs:list',
    'logs:clear'
  ].forEach((channel) => ipcMain.removeHandler(channel));
}
