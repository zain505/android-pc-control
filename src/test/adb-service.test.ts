import { describe, expect, it } from 'vitest';
import { buildNavigationArgs, parseAdbDevices } from '../main/services/adb-service';

describe('ADB service helpers', () => {
  it('parses adb devices -l output for USB and Wi-Fi devices', () => {
    const output = `
List of devices attached
R5CR123456D            device product:dm2qxxx model:Galaxy_S23 device:dm2q transport_id:1
192.168.1.42:37111     device product:oriole model:Pixel_6 device:oriole transport_id:2
ABC123                 unauthorized transport_id:3
OFFLINE1               offline transport_id:4
`;

    const devices = parseAdbDevices(output);

    expect(devices).toHaveLength(4);
    expect(devices[0]).toMatchObject({
      serial: 'R5CR123456D',
      state: 'device',
      connectionType: 'usb',
      name: 'Galaxy S23'
    });
    expect(devices[1]).toMatchObject({
      serial: '192.168.1.42:37111',
      state: 'device',
      connectionType: 'wifi',
      name: 'Pixel 6',
      endpoint: '192.168.1.42:37111'
    });
    expect(devices[2]).toMatchObject({ state: 'unauthorized', connectionType: 'usb' });
    expect(devices[3]).toMatchObject({ state: 'offline', connectionType: 'usb' });
  });

  it('returns an empty list for no connected devices', () => {
    expect(parseAdbDevices('List of devices attached\n\n')).toEqual([]);
  });

  it('constructs navigation command arguments without shell strings', () => {
    expect(buildNavigationArgs('R5CR123456D', 'back')).toEqual([
      '-s',
      'R5CR123456D',
      'shell',
      'input',
      'keyevent',
      'KEYCODE_BACK'
    ]);

    expect(buildNavigationArgs('R5CR123456D', 'wake')).toEqual([
      '-s',
      'R5CR123456D',
      'shell',
      'input',
      'keyevent',
      'KEYCODE_WAKEUP'
    ]);
  });
});
