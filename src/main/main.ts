import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { createMainWindow, getMainWindow } from './window-manager';
import { registerIpcHandlers } from './ipc-handlers';

configurePortablePaths();

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (!getMainWindow()) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function configurePortablePaths(): void {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  if (!portableDir) return;
  const dataDir = path.join(portableDir, 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  app.setPath('userData', dataDir);
  app.setPath('sessionData', path.join(dataDir, 'session'));
  app.setPath('logs', path.join(dataDir, 'logs'));
}
