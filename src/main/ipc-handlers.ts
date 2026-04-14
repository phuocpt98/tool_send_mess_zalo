import { ipcMain, dialog } from 'electron';
import { getDataDir } from './paths';
import { scanFolder } from './folder-scanner';
import { getFormWebContents, getZaloWebContents, openZaloDevTools } from './window-manager';
import { ZaloController } from './zalo/zalo-controller';
import { clearSelectorCache } from './zalo/zalo-selectors';
import type { ProgressEvent, Recipient } from '../shared/types';

export function registerIpcHandlers(): void {
  const zalo = new ZaloController(() => getZaloWebContents());

  ipcMain.handle('app:ping', () => 'pong');
  ipcMain.handle('app:data-dir', () => getDataDir());
  ipcMain.handle('app:open-zalo-devtools', () => {
    openZaloDevTools();
    return true;
  });

  ipcMain.handle('folder:pick', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Chọn folder chứa file .xlsx',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('folder:scan', async (_e, folderPath: string) => scanFolder(folderPath));

  ipcMain.handle(
    'zalo:send-one',
    async (_e, payload: { phone: string; filePath: string; caption: string }) => {
      return zalo.sendFile(payload.phone, payload.filePath, payload.caption);
    },
  );

  ipcMain.handle(
    'zalo:send-batch',
    async (_e, payload: { recipients: Recipient[]; caption: string }) => {
      return zalo.sendBatch(payload.recipients, payload.caption, (evt: ProgressEvent) => {
        getFormWebContents()?.send('zalo:progress', evt);
      });
    },
  );

  ipcMain.handle('zalo:stop', () => {
    zalo.stop();
  });

  ipcMain.handle('zalo:reload-selectors', () => {
    clearSelectorCache();
    return true;
  });
}
