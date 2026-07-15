import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsStore } from '../main/services/settings-store';

const tempDirs: string[] = [];

function createSettingsPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'phone-control-settings-'));
  tempDirs.push(dir);
  return join(dir, 'settings.json');
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('SettingsStore', () => {
  it('adds current default input modes when loading older settings files', () => {
    const filePath = createSettingsPath();
    writeFileSync(
      filePath,
      JSON.stringify({
        adbPath: 'C:\\Tools\\adb.exe',
        scrcpyPath: 'C:\\Tools\\scrcpy.exe',
        defaultScrcpyOptions: {
          maxSize: 720,
          fullscreen: true,
          stayAwake: false
        }
      }),
      'utf8'
    );

    const settings = new SettingsStore(filePath).get();

    expect(settings.defaultScrcpyOptions).toMatchObject({
      maxSize: 720,
      videoBufferMs: 50,
      keyboardMode: 'uhid',
      mouseMode: 'sdk',
      fullscreen: true,
      stayAwake: false
    });
  });

  it('migrates the old UHID mouse default to SDK once', () => {
    const filePath = createSettingsPath();
    writeFileSync(
      filePath,
      JSON.stringify({
        adbPath: 'C:\\Tools\\adb.exe',
        scrcpyPath: 'C:\\Tools\\scrcpy.exe',
        defaultScrcpyOptions: {
          maxSize: 1080,
          bitRateMbps: 8,
          maxFps: 60,
          keyboardMode: 'uhid',
          mouseMode: 'uhid',
          fullscreen: false,
          stayAwake: true
        }
      }),
      'utf8'
    );

    const settings = new SettingsStore(filePath).get();

    expect(settings.defaultScrcpyOptions.mouseMode).toBe('sdk');
  });

  it('preserves an explicit UHID mouse choice after the migration version is recorded', () => {
    const filePath = createSettingsPath();
    writeFileSync(
      filePath,
      JSON.stringify({
        adbPath: 'C:\\Tools\\adb.exe',
        scrcpyPath: 'C:\\Tools\\scrcpy.exe',
        inputDefaultsVersion: 2,
        defaultScrcpyOptions: {
          videoBufferMs: 0,
          keyboardMode: 'uhid',
          mouseMode: 'uhid',
          fullscreen: false,
          stayAwake: true
        }
      }),
      'utf8'
    );

    const settings = new SettingsStore(filePath).get();

    expect(settings.defaultScrcpyOptions.mouseMode).toBe('uhid');
    expect(settings.defaultScrcpyOptions.videoBufferMs).toBe(0);
  });

  it('does not remember Wi-Fi devices', () => {
    const filePath = createSettingsPath();
    const store = new SettingsStore(filePath);

    store.rememberDevice({
      serial: '192.168.1.42:37111',
      state: 'device',
      connectionType: 'wifi',
      name: 'Pixel 6',
      endpoint: '192.168.1.42:37111',
      lastSeenAt: new Date().toISOString()
    });

    expect(store.get().rememberedDevices).toEqual([]);
  });
});
