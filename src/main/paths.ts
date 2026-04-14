import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

export function getDataDir(): string {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  const base = portableDir ? path.join(portableDir, 'data') : app.getPath('userData');
  ensureDir(base);
  return base;
}

export function getSessionDir(): string {
  const dir = path.join(getDataDir(), 'session');
  ensureDir(dir);
  return dir;
}

export function getLogsDir(): string {
  const dir = path.join(getDataDir(), 'logs');
  ensureDir(dir);
  return dir;
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
