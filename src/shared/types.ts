export type DeviceState = 'device' | 'offline' | 'unauthorized' | 'unknown';

export type DeviceConnectionType = 'usb' | 'wifi' | 'unknown';

export type LogLevel = 'info' | 'warn' | 'error';

export type AndroidNavAction = 'back' | 'home' | 'recents' | 'power' | 'wake' | 'volumeUp' | 'volumeDown';

export type ScrcpyInputMode = 'sdk' | 'uhid';

export interface AndroidDevice {
  serial: string;
  state: DeviceState;
  connectionType: DeviceConnectionType;
  name: string;
  model?: string;
  product?: string;
  device?: string;
  transportId?: string;
  endpoint?: string;
  lastSeenAt: string;
}

export interface RememberedDevice {
  serial: string;
  name: string;
  connectionType: DeviceConnectionType;
  endpoint?: string;
  lastSeenAt: string;
}

export interface ScrcpyOptions {
  serial: string;
  maxSize?: number;
  bitRateMbps?: number;
  maxFps?: number;
  videoBufferMs?: number;
  rotation?: 0 | 1 | 2 | 3;
  keyboardMode?: ScrcpyInputMode;
  mouseMode?: ScrcpyInputMode;
  fullscreen: boolean;
  stayAwake: boolean;
}

export interface ScrcpyStatus {
  running: boolean;
  serial?: string;
  pid?: number;
  startedAt?: string;
  options?: ScrcpyOptions;
}

export interface ToolStatus {
  adb: ToolAvailability;
  scrcpy: ToolAvailability;
}

export interface ToolAvailability {
  configured: boolean;
  available: boolean;
  path?: string;
  version?: string;
  error?: string;
}

export interface AppSettings {
  adbPath: string;
  scrcpyPath: string;
  rememberedDevices: RememberedDevice[];
  defaultScrcpyOptions: Omit<ScrcpyOptions, 'serial'>;
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  details?: Record<string, string | number | boolean | null>;
}

export interface CommandResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  signal?: string | null;
}

export type Result<T> =
  | {
      ok: true;
      data: T;
      message?: string;
    }
  | {
      ok: false;
      error: string;
      details?: string;
    };

export interface PhoneControlApi {
  settings: {
    get: () => Promise<AppSettings>;
    update: (settings: Partial<Pick<AppSettings, 'adbPath' | 'scrcpyPath' | 'defaultScrcpyOptions'>>) => Promise<Result<AppSettings>>;
    selectAdbPath: () => Promise<Result<AppSettings>>;
    selectScrcpyPath: () => Promise<Result<AppSettings>>;
  };
  tools: {
    status: () => Promise<ToolStatus>;
  };
  devices: {
    list: () => Promise<Result<AndroidDevice[]>>;
    remembered: () => Promise<RememberedDevice[]>;
  };
  control: {
    startScrcpy: (options: ScrcpyOptions) => Promise<Result<ScrcpyStatus>>;
    stopScrcpy: () => Promise<Result<ScrcpyStatus>>;
    getScrcpyStatus: () => Promise<ScrcpyStatus>;
    sendNavigation: (serial: string, action: AndroidNavAction) => Promise<Result<string>>;
  };
  logs: {
    list: () => Promise<DiagnosticLogEntry[]>;
    clear: () => Promise<void>;
    onEntry: (callback: (entry: DiagnosticLogEntry) => void) => () => void;
    onScrcpyStatus: (callback: (status: ScrcpyStatus) => void) => () => void;
  };
}
