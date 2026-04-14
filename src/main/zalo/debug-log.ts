// Debug logger — disabled in production builds. Call sites are kept so the
// logger can be re-enabled for troubleshooting by flipping DEBUG below.
const DEBUG = false;

import fs from 'node:fs';
import path from 'node:path';
import { getLogsDir } from '../paths';

let logPath: string | null = null;

function ensureLogPath(): string {
  if (!logPath) {
    logPath = path.join(getLogsDir(), 'debug-send.log');
    if (DEBUG) {
      try { fs.appendFileSync(logPath, `\n===== ${new Date().toISOString()} session start =====\n`); } catch { /* noop */ }
    }
  }
  return logPath;
}

export function dlog(tag: string, data?: unknown): void {
  if (!DEBUG) return;
  try {
    const p = ensureLogPath();
    const ts = new Date().toISOString();
    const body =
      data === undefined ? '' :
      typeof data === 'string' ? ` ${data}` :
      ` ${safeStringify(data)}`;
    fs.appendFileSync(p, `[${ts}] ${tag}${body}\n`);
  } catch { /* noop */ }
}

export function getDebugLogPath(): string {
  return ensureLogPath();
}

function safeStringify(v: unknown): string {
  try { return JSON.stringify(v); } catch { return String(v); }
}
