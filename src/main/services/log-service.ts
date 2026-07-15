import { EventEmitter } from 'events';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'fs';
import { dirname } from 'path';
import { randomUUID } from 'crypto';
import type { DiagnosticLogEntry, LogLevel } from '../../shared/types';

export class LogService extends EventEmitter {
  private readonly entries: DiagnosticLogEntry[] = [];

  constructor(private readonly logFilePath: string) {
    super();
    this.loadExistingEntries();
  }

  list(): DiagnosticLogEntry[] {
    return [...this.entries].reverse();
  }

  clear(): void {
    this.entries.splice(0, this.entries.length);
    mkdirSync(dirname(this.logFilePath), { recursive: true });
    writeFileSync(this.logFilePath, '', 'utf8');
  }

  info(scope: string, message: string, details?: DiagnosticLogEntry['details']): DiagnosticLogEntry {
    return this.add('info', scope, message, details);
  }

  warn(scope: string, message: string, details?: DiagnosticLogEntry['details']): DiagnosticLogEntry {
    return this.add('warn', scope, message, details);
  }

  error(scope: string, message: string, details?: DiagnosticLogEntry['details']): DiagnosticLogEntry {
    return this.add('error', scope, message, details);
  }

  private add(
    level: LogLevel,
    scope: string,
    message: string,
    details?: DiagnosticLogEntry['details']
  ): DiagnosticLogEntry {
    const entry: DiagnosticLogEntry = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      level,
      scope,
      message,
      details
    };

    this.entries.push(entry);
    if (this.entries.length > 500) {
      this.entries.shift();
    }

    mkdirSync(dirname(this.logFilePath), { recursive: true });
    appendFileSync(this.logFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
    this.emit('entry', entry);
    return entry;
  }

  private loadExistingEntries(): void {
    if (!existsSync(this.logFilePath)) {
      return;
    }

    const lines = readFileSync(this.logFilePath, 'utf8').split(/\r?\n/).filter(Boolean).slice(-500);
    for (const line of lines) {
      try {
        this.entries.push(JSON.parse(line) as DiagnosticLogEntry);
      } catch {
        // Ignore malformed historical log rows.
      }
    }
  }
}
