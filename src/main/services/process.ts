import { spawn } from 'child_process';
import type { CommandResult } from '../../shared/types';

export interface RunCommandOptions {
  timeoutMs?: number;
}

export function runCommand(
  executable: string,
  args: string[],
  options: RunCommandOptions = {}
): Promise<CommandResult> {
  return new Promise((resolve) => {
    const timeoutMs = options.timeoutMs ?? 30_000;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;

    const finish = (result: CommandResult): void => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(result);
    };

    try {
      const child = spawn(executable, args, {
        shell: false,
        windowsHide: true
      });

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', (error: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        finish({
          exitCode: null,
          stdout,
          stderr: formatSpawnError(executable, error)
        });
      });

      child.on('close', (exitCode, signal) => {
        clearTimeout(timer);
        finish({
          exitCode,
          stdout,
          stderr: timedOut ? `${stderr}\nCommand timed out after ${timeoutMs}ms.`.trim() : stderr,
          signal: signal ?? null
        });
      });
    } catch (error) {
      finish({
        exitCode: null,
        stdout,
        stderr: error instanceof Error ? error.message : 'Unable to start command.'
      });
    }
  });
}

export function commandOutput(result: CommandResult): string {
  return [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n');
}

function formatSpawnError(executable: string, error: NodeJS.ErrnoException): string {
  if (error.code === 'ENOENT') {
    return `Executable not found: ${executable}`;
  }

  if (error.code === 'EACCES') {
    return `Executable is not accessible: ${executable}`;
  }

  return error.message || `Unable to start executable: ${executable}`;
}
