import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import type { AndroidDevice, AppSettings, RememberedDevice } from '../../shared/types';

const CURRENT_INPUT_DEFAULTS_VERSION = 2;

type PersistedSettings = Partial<AppSettings> & {
  inputDefaultsVersion?: number;
};

const DEFAULT_SETTINGS: AppSettings = {
  adbPath: '',
  scrcpyPath: '',
  rememberedDevices: [],
  defaultScrcpyOptions: {
    maxSize: 1080,
    bitRateMbps: 8,
    maxFps: 60,
    videoBufferMs: 50,
    rotation: undefined,
    keyboardMode: 'uhid',
    mouseMode: 'sdk',
    fullscreen: false,
    stayAwake: true
  }
};

export class SettingsStore {
  private settings: AppSettings;
  private inputDefaultsVersion = CURRENT_INPUT_DEFAULTS_VERSION;

  constructor(private readonly filePath: string) {
    const loaded = this.load();
    this.settings = loaded.settings;
    this.inputDefaultsVersion = loaded.inputDefaultsVersion;

    if (loaded.shouldSave) {
      this.save();
    }
  }

  get(): AppSettings {
    return structuredClone(this.settings);
  }

  update(update: Partial<Pick<AppSettings, 'adbPath' | 'scrcpyPath' | 'defaultScrcpyOptions'>>): AppSettings {
    this.settings = {
      ...this.settings,
      ...update,
      defaultScrcpyOptions: {
        ...this.settings.defaultScrcpyOptions,
        ...update.defaultScrcpyOptions
      }
    };
    this.save();
    return this.get();
  }

  rememberDevice(device: AndroidDevice): AppSettings {
    if (device.connectionType !== 'usb') {
      return this.get();
    }

    const remembered: RememberedDevice = {
      serial: device.serial,
      name: device.name,
      connectionType: device.connectionType,
      endpoint: device.endpoint,
      lastSeenAt: new Date().toISOString()
    };

    const next = [
      remembered,
      ...this.settings.rememberedDevices.filter((entry) => entry.serial !== remembered.serial)
    ].slice(0, 25);

    this.settings = {
      ...this.settings,
      rememberedDevices: next
    };
    this.save();
    return this.get();
  }

  private load(): { settings: AppSettings; inputDefaultsVersion: number; shouldSave: boolean } {
    if (!existsSync(this.filePath)) {
      return {
        settings: structuredClone(DEFAULT_SETTINGS),
        inputDefaultsVersion: CURRENT_INPUT_DEFAULTS_VERSION,
        shouldSave: false
      };
    }

    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as PersistedSettings;
      const { inputDefaultsVersion: persistedInputDefaultsVersion, ...persistedSettings } = parsed;
      const inputDefaultsVersion =
        typeof persistedInputDefaultsVersion === 'number' ? persistedInputDefaultsVersion : 1;
      const defaultScrcpyOptions = {
        ...DEFAULT_SETTINGS.defaultScrcpyOptions,
        ...parsed.defaultScrcpyOptions
      };

      if (inputDefaultsVersion < CURRENT_INPUT_DEFAULTS_VERSION && parsed.defaultScrcpyOptions?.mouseMode === 'uhid') {
        defaultScrcpyOptions.mouseMode = 'sdk';
      }

      return {
        settings: {
          ...structuredClone(DEFAULT_SETTINGS),
          ...persistedSettings,
          defaultScrcpyOptions,
          rememberedDevices: Array.isArray(parsed.rememberedDevices)
            ? parsed.rememberedDevices.slice(0, 25)
            : []
        },
        inputDefaultsVersion: CURRENT_INPUT_DEFAULTS_VERSION,
        shouldSave: inputDefaultsVersion < CURRENT_INPUT_DEFAULTS_VERSION
      };
    } catch {
      return {
        settings: structuredClone(DEFAULT_SETTINGS),
        inputDefaultsVersion: CURRENT_INPUT_DEFAULTS_VERSION,
        shouldSave: false
      };
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(
      this.filePath,
      JSON.stringify({ ...this.settings, inputDefaultsVersion: this.inputDefaultsVersion }, null, 2),
      'utf8'
    );
  }
}
