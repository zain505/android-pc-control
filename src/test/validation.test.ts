import { describe, expect, it } from 'vitest';
import { DeviceSerialSchema, ScrcpyOptionsSchema } from '../shared/validation';

describe('input validation', () => {
  it('validates USB serials and rejects Wi-Fi serials', () => {
    expect(DeviceSerialSchema.safeParse('R5CR123456D').success).toBe(true);
    expect(DeviceSerialSchema.safeParse('192.168.0.4:5555').success).toBe(false);
    expect(DeviceSerialSchema.safeParse('R5CR123456D && whoami').success).toBe(false);
  });

  it('validates scrcpy options', () => {
    const defaultInputModes = ScrcpyOptionsSchema.safeParse({
      serial: 'R5CR123456D',
      maxSize: 1080,
      bitRateMbps: 8,
      maxFps: 60,
      videoBufferMs: 50,
      rotation: 2,
      fullscreen: false,
      stayAwake: true
    });
    expect(defaultInputModes.success).toBe(true);
    expect(defaultInputModes.success ? defaultInputModes.data.keyboardMode : undefined).toBe('uhid');
    expect(defaultInputModes.success ? defaultInputModes.data.mouseMode : undefined).toBe('sdk');

    for (const videoBufferMs of [0, 50, 1000]) {
      expect(
        ScrcpyOptionsSchema.safeParse({
          serial: 'R5CR123456D',
          videoBufferMs,
          fullscreen: false,
          stayAwake: true
        }).success
      ).toBe(true);
    }

    for (const videoBufferMs of [-1, 50.5, 1001]) {
      expect(
        ScrcpyOptionsSchema.safeParse({
          serial: 'R5CR123456D',
          videoBufferMs,
          fullscreen: false,
          stayAwake: true
        }).success
      ).toBe(false);
    }

    expect(
      ScrcpyOptionsSchema.safeParse({
        serial: 'R5CR123456D',
        keyboardMode: 'uhid',
        mouseMode: 'uhid',
        fullscreen: false,
        stayAwake: true
      }).success
    ).toBe(true);

    expect(
      ScrcpyOptionsSchema.safeParse({
        serial: '192.168.0.4:5555',
        fullscreen: false,
        stayAwake: true
      }).success
    ).toBe(false);
  });
});
