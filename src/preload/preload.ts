import { contextBridge, ipcRenderer } from 'electron';
import type {
  ProgressEvent,
  Recipient,
  ScanResult,
  SendOnePayload,
  SendOneResult,
  SendSummary,
} from '../shared/types';

const api = {
  ping: (): Promise<string> => ipcRenderer.invoke('app:ping'),
  getDataDir: (): Promise<string> => ipcRenderer.invoke('app:data-dir'),
  openZaloDevTools: (): Promise<boolean> => ipcRenderer.invoke('app:open-zalo-devtools'),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('folder:pick'),
  scanFolder: (folderPath: string): Promise<ScanResult> =>
    ipcRenderer.invoke('folder:scan', folderPath),
  sendOne: (payload: SendOnePayload): Promise<SendOneResult> =>
    ipcRenderer.invoke('zalo:send-one', payload),
  sendBatch: (payload: { recipients: Recipient[]; caption: string }): Promise<SendSummary> =>
    ipcRenderer.invoke('zalo:send-batch', payload),
  stop: (): Promise<void> => ipcRenderer.invoke('zalo:stop'),
  onProgress: (cb: (evt: ProgressEvent) => void): (() => void) => {
    const handler = (_: Electron.IpcRendererEvent, evt: ProgressEvent) => cb(evt);
    ipcRenderer.on('zalo:progress', handler);
    return () => ipcRenderer.removeListener('zalo:progress', handler);
  },
  reloadSelectors: (): Promise<boolean> => ipcRenderer.invoke('zalo:reload-selectors'),
};

contextBridge.exposeInMainWorld('api', api);

export type RendererApi = typeof api;
