import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { EventEmitter } from 'events';
import type { Result, ScrcpyOptions, ScrcpyStatus, ToolAvailability } from '../../shared/types';
import { commandOutput, runCommand } from './process';
import { SettingsStore } from './settings-store';
import { LogService } from './log-service';

const ROTATION_DEGREES: Record<0 | 1 | 2 | 3, string> = {
  0: '0',
  1: '90',
  2: '180',
  3: '270'
};

export class ScrcpyService extends EventEmitter {
  private activeProcess: ChildProcessWithoutNullStreams | null = null;
  private activeStatus: ScrcpyStatus = { running: false };

  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly logs: LogService
  ) {
    super();
  }

  async getAvailability(): Promise<ToolAvailability> {
    const scrcpyPath = this.settingsStore.get().scrcpyPath.trim();
    if (!scrcpyPath) {
      return {
        configured: false,
        available: false,
        error: 'Select scrcpy.exe in Settings.'
      };
    }

    const result = await runCommand(scrcpyPath, ['--version'], { timeoutMs: 10_000 });
    if (result.exitCode !== 0) {
      return {
        configured: true,
        available: false,
        path: scrcpyPath,
        error: commandOutput(result) || 'Unable to run scrcpy.'
      };
    }

    return {
      configured: true,
      available: true,
      path: scrcpyPath,
      version: result.stdout.split(/\r?\n/).find(Boolean)?.trim()
    };
  }

  start(options: ScrcpyOptions): Result<ScrcpyStatus> {
    const scrcpyPath = this.settingsStore.get().scrcpyPath.trim();
    if (!scrcpyPath) {
      return { ok: false, error: 'scrcpy path is not configured.' };
    }

    if (this.activeProcess) {
      return {
        ok: false,
        error: 'A scrcpy session is already running.',
        details: 'Stop the current session before starting another one.'
      };
    }

    const args = buildScrcpyArgs(options);
    try {
      const child = spawn(scrcpyPath, args, {
        shell: false,
        windowsHide: false
      });

      this.activeProcess = child;
      this.activeStatus = {
        running: true,
        serial: options.serial,
        pid: child.pid,
        startedAt: new Date().toISOString(),
        options
      };

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          this.logs.info('scrcpy', text.slice(0, 300), { serial: options.serial });
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          this.logs.warn('scrcpy', text.slice(0, 300), { serial: options.serial });
        }
      });

      child.on('error', (error: NodeJS.ErrnoException) => {
        this.logs.error('scrcpy', error.message, { serial: options.serial });
        this.clearActive(child);
      });

      child.on('close', (exitCode) => {
        const normal = exitCode === 0 || exitCode === null;
        this.logs[normal ? 'info' : 'error']('scrcpy', `scrcpy exited with code ${exitCode ?? 'unknown'}.`, {
          serial: options.serial
        });
        this.clearActive(child);
      });

      this.logs.info('scrcpy', 'scrcpy session started', { serial: options.serial });
      this.emitStatus();
      return { ok: true, data: this.getStatus(), message: 'Control window started.' };
    } catch (error) {
      return {
        ok: false,
        error: 'Unable to start scrcpy.',
        details: error instanceof Error ? error.message : 'Unknown process error.'
      };
    }
  }

  stop(): Result<ScrcpyStatus> {
    if (!this.activeProcess) {
      return { ok: true, data: this.getStatus(), message: 'No active scrcpy session.' };
    }

    const serial = this.activeStatus.serial;
    const process = this.activeProcess;
    process.kill();
    this.logs.info('scrcpy', 'Stop requested for scrcpy session', { serial: serial ?? null });
    this.clearActive(process);
    return { ok: true, data: this.getStatus(), message: 'Control window stopped.' };
  }

  cleanup(): void {
    if (this.activeProcess) {
      const process = this.activeProcess;
      process.kill();
      this.clearActive(process);
    }
  }

  getStatus(): ScrcpyStatus {
    return { ...this.activeStatus };
  }

  private clearActive(process?: ChildProcessWithoutNullStreams): void {
    if (process && this.activeProcess !== process) {
      return;
    }

    this.activeProcess = null;
    this.activeStatus = { running: false };
    this.emitStatus();
  }

  private emitStatus(): void {
    this.emit('status', this.getStatus());
  }
}

export function buildScrcpyArgs(options: ScrcpyOptions): string[] {
  const args = [
    '--serial',
    options.serial,
    `--keyboard=${options.keyboardMode ?? 'uhid'}`,
    `--mouse=${options.mouseMode ?? 'sdk'}`
  ];

  if (options.maxSize) {
    args.push('--max-size', String(options.maxSize));
  }

  if (options.bitRateMbps) {
    args.push('--video-bit-rate', `${options.bitRateMbps}M`);
  }

  if (options.maxFps) {
    args.push('--max-fps', String(options.maxFps));
  }

  if (options.videoBufferMs && options.videoBufferMs > 0) {
    args.push('--video-buffer', String(options.videoBufferMs));
  }

  if (options.rotation !== undefined) {
    args.push('--capture-orientation', `@${ROTATION_DEGREES[options.rotation]}`);
  }

  if (options.fullscreen) {
    args.push('--fullscreen');
  }

  if (options.stayAwake) {
    args.push('--stay-awake');
  }

  return args;
}
