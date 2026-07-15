import { describe, expect, it } from 'vitest';
import { buildScrcpyArgs } from '../main/services/scrcpy-service';

describe('scrcpy command construction', () => {
  it('constructs a safe argument array for configured controls', () => {
    expect(
      buildScrcpyArgs({
        serial: '192.168.1.50:41234',
        maxSize: 1080,
        bitRateMbps: 12,
        maxFps: 60,
        videoBufferMs: 50,
        rotation: 1,
        fullscreen: true,
        stayAwake: true
      })
    ).toEqual([
      '--serial',
      '192.168.1.50:41234',
      '--keyboard=uhid',
      '--mouse=sdk',
      '--max-size',
      '1080',
      '--video-bit-rate',
      '12M',
      '--max-fps',
      '60',
      '--video-buffer',
      '50',
      '--capture-orientation',
      '@90',
      '--fullscreen',
      '--stay-awake'
    ]);
  });

  it('omits optional flags when values are not set', () => {
    expect(
      buildScrcpyArgs({
        serial: 'R5CR123456D',
        fullscreen: false,
        stayAwake: false
      })
    ).toEqual(['--serial', 'R5CR123456D', '--keyboard=uhid', '--mouse=sdk']);
  });

  it('omits the video buffer flag when disabled', () => {
    expect(
      buildScrcpyArgs({
        serial: 'R5CR123456D',
        videoBufferMs: 0,
        fullscreen: false,
        stayAwake: false
      })
    ).toEqual(['--serial', 'R5CR123456D', '--keyboard=uhid', '--mouse=sdk']);
  });

  it('uses SDK input modes when explicitly configured', () => {
    expect(
      buildScrcpyArgs({
        serial: 'R5CR123456D',
        keyboardMode: 'sdk',
        mouseMode: 'sdk',
        fullscreen: false,
        stayAwake: false
      })
    ).toEqual(['--serial', 'R5CR123456D', '--keyboard=sdk', '--mouse=sdk']);
  });
});
