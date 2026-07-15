import type {
  AndroidDevice,
  AndroidNavAction,
  DeviceConnectionType,
  DeviceState,
  Result,
  ToolAvailability
} from '../../shared/types';
import { commandOutput, runCommand } from './process';
import { SettingsStore } from './settings-store';
import { LogService } from './log-service';

const NAV_KEYEVENTS: Record<AndroidNavAction, string> = {
  back: 'KEYCODE_BACK',
  home: 'KEYCODE_HOME',
  recents: 'KEYCODE_APP_SWITCH',
  power: 'KEYCODE_POWER',
  wake: 'KEYCODE_WAKEUP',
  volumeUp: 'KEYCODE_VOLUME_UP',
  volumeDown: 'KEYCODE_VOLUME_DOWN'
};

export class AdbService {
  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly logs: LogService
  ) {}

  async getAvailability(): Promise<ToolAvailability> {
    const adbPath = this.settingsStore.get().adbPath.trim();
    if (!adbPath) {
      return {
        configured: false,
        available: false,
        error: 'Select adb.exe in Settings.'
      };
    }

    const result = await runCommand(adbPath, ['version'], { timeoutMs: 10_000 });
    if (result.exitCode !== 0) {
      return {
        configured: true,
        available: false,
        path: adbPath,
        error: commandOutput(result) || 'Unable to run adb.'
      };
    }

    return {
      configured: true,
      available: true,
      path: adbPath,
      version: firstLine(result.stdout)
    };
  }

  async listDevices(): Promise<Result<AndroidDevice[]>> {
    const adbPath = this.settingsStore.get().adbPath.trim();
    if (!adbPath) {
      return { ok: false, error: 'ADB path is not configured.' };
    }

    const result = await runCommand(adbPath, ['devices', '-l'], { timeoutMs: 15_000 });
    if (result.exitCode !== 0) {
      const message = commandOutput(result) || 'Unable to list Android devices.';
      this.logs.error('adb', 'Device list failed', { message });
      return { ok: false, error: 'Unable to list Android devices.', details: message };
    }

    const devices = parseAdbDevices(result.stdout);
    for (const device of devices.filter((item) => item.state === 'device' && item.connectionType === 'usb')) {
      this.settingsStore.rememberDevice(device);
    }
    this.logs.info('adb', `Detected ${devices.length} Android device(s).`);
    return { ok: true, data: devices };
  }

  async sendNavigation(serial: string, action: AndroidNavAction): Promise<Result<string>> {
    const adbPath = this.settingsStore.get().adbPath.trim();
    if (!adbPath) {
      return { ok: false, error: 'ADB path is not configured.' };
    }

    const result = await runCommand(adbPath, buildNavigationArgs(serial, action), { timeoutMs: 10_000 });
    const output = commandOutput(result);

    if (result.exitCode !== 0 || containsAdbFailure(output)) {
      this.logs.error('adb', 'Navigation command failed', { serial, action });
      return {
        ok: false,
        error: 'Navigation command failed.',
        details: output || 'The device may be offline or unauthorized.'
      };
    }

    this.logs.info('adb', 'Navigation command sent', { serial, action });
    return { ok: true, data: `Sent ${action}.` };
  }
}

export function parseAdbDevices(output: string): AndroidDevice[] {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.toLowerCase().startsWith('list of devices attached'));

  return lines.map(parseAdbDeviceLine).filter((device): device is AndroidDevice => Boolean(device));
}

export function parseAdbDeviceLine(line: string): AndroidDevice | null {
  const parts = line.split(/\s+/);
  if (parts.length < 2) {
    return null;
  }

  const [serial, rawState, ...detailParts] = parts;
  const details = parseDeviceDetails(detailParts);
  const state = parseDeviceState(rawState);
  const connectionType = getConnectionType(serial);
  const model = normalizeName(details.model);
  const device = normalizeName(details.device);
  const product = normalizeName(details.product);
  const name = model || device || product || serial;

  return {
    serial,
    state,
    connectionType,
    name,
    model,
    product,
    device,
    transportId: details.transport_id,
    endpoint: connectionType === 'wifi' ? serial : undefined,
    lastSeenAt: new Date().toISOString()
  };
}

export function buildNavigationArgs(serial: string, action: AndroidNavAction): string[] {
  return ['-s', serial, 'shell', 'input', 'keyevent', NAV_KEYEVENTS[action]];
}

function parseDeviceDetails(parts: string[]): Record<string, string> {
  return parts.reduce<Record<string, string>>((acc, part) => {
    const separator = part.indexOf(':');
    if (separator > 0) {
      acc[part.slice(0, separator)] = part.slice(separator + 1);
    }
    return acc;
  }, {});
}

function parseDeviceState(value: string): DeviceState {
  if (value === 'device' || value === 'offline' || value === 'unauthorized') {
    return value;
  }

  return 'unknown';
}

function getConnectionType(serial: string): DeviceConnectionType {
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(serial)) {
    return 'wifi';
  }

  if (serial) {
    return 'usb';
  }

  return 'unknown';
}

function normalizeName(value?: string): string | undefined {
  return value?.replace(/_/g, ' ').trim() || undefined;
}

function firstLine(value: string): string | undefined {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
}

function containsAdbFailure(output: string): boolean {
  return /(failed|cannot|unable|refused|timed out|no route|unknown host|incorrect|unauthorized|offline)/i.test(
    output
  );
}
