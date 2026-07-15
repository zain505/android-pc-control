import { contextBridge, ipcRenderer } from 'electron';
import type {
  AndroidDevice,
  AndroidNavAction,
  AppSettings,
  DiagnosticLogEntry,
  PhoneControlApi,
  RememberedDevice,
  Result,
  ScrcpyOptions,
  ScrcpyStatus,
  ToolStatus
} from '../shared/types';

const api: PhoneControlApi = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
    update: (settings) => ipcRenderer.invoke('settings:update', settings) as Promise<Result<AppSettings>>,
    selectAdbPath: () => ipcRenderer.invoke('settings:select-adb') as Promise<Result<AppSettings>>,
    selectScrcpyPath: () => ipcRenderer.invoke('settings:select-scrcpy') as Promise<Result<AppSettings>>
  },
  tools: {
    status: () => ipcRenderer.invoke('tools:status') as Promise<ToolStatus>
  },
  devices: {
    list: () => ipcRenderer.invoke('devices:list') as Promise<Result<AndroidDevice[]>>,
    remembered: () => ipcRenderer.invoke('devices:remembered') as Promise<RememberedDevice[]>
  },
  control: {
    startScrcpy: (options: ScrcpyOptions) =>
      ipcRenderer.invoke('control:start-scrcpy', options) as Promise<Result<ScrcpyStatus>>,
    stopScrcpy: () => ipcRenderer.invoke('control:stop-scrcpy') as Promise<Result<ScrcpyStatus>>,
    getScrcpyStatus: () => ipcRenderer.invoke('control:scrcpy-status') as Promise<ScrcpyStatus>,
    sendNavigation: (serial: string, action: AndroidNavAction) =>
      ipcRenderer.invoke('control:navigation', { serial, action }) as Promise<Result<string>>
  },
  logs: {
    list: () => ipcRenderer.invoke('logs:list') as Promise<DiagnosticLogEntry[]>,
    clear: () => ipcRenderer.invoke('logs:clear') as Promise<void>,
    onEntry: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, entry: DiagnosticLogEntry) => callback(entry);
      ipcRenderer.on('logs:entry', listener);
      return () => ipcRenderer.removeListener('logs:entry', listener);
    },
    onScrcpyStatus: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, status: ScrcpyStatus) => callback(status);
      ipcRenderer.on('control:scrcpy-status', listener);
      return () => ipcRenderer.removeListener('control:scrcpy-status', listener);
    }
  }
};

contextBridge.exposeInMainWorld('phoneControl', api);
