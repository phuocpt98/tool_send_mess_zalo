import { BaseWindow, WebContentsView, session } from 'electron';
import path from 'node:path';

const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const FORM_PANE_WIDTH = 520;

let mainWindow: BaseWindow | null = null;
let formView: WebContentsView | null = null;
let zaloView: WebContentsView | null = null;

export function createMainWindow(): BaseWindow {
  const zaloSession = session.fromPartition('persist:zalo', { cache: true });

  mainWindow = new BaseWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    title: 'Zalo Bulk Sender',
  });

  formView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  formView.webContents.loadFile(path.join(__dirname, '../renderer/index.html'));

  zaloView = new WebContentsView({
    webPreferences: {
      session: zaloSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  zaloView.webContents.setUserAgent(DESKTOP_UA);
  zaloView.webContents.loadURL('https://chat.zalo.me');

  mainWindow.contentView.addChildView(formView);
  mainWindow.contentView.addChildView(zaloView);

  updateBounds();
  mainWindow.on('resize', updateBounds);

  mainWindow.on('closed', () => {
    mainWindow = null;
    formView = null;
    zaloView = null;
  });

  return mainWindow;
}

function updateBounds(): void {
  if (!mainWindow || !formView || !zaloView) return;
  const { width, height } = mainWindow.getContentBounds();
  formView.setBounds({ x: 0, y: 0, width: FORM_PANE_WIDTH, height });
  zaloView.setBounds({
    x: FORM_PANE_WIDTH,
    y: 0,
    width: Math.max(0, width - FORM_PANE_WIDTH),
    height,
  });
}

export function getMainWindow(): BaseWindow | null {
  return mainWindow;
}

export function getZaloWebContents() {
  return zaloView?.webContents ?? null;
}

export function getFormWebContents() {
  return formView?.webContents ?? null;
}

export function openZaloDevTools(): void {
  zaloView?.webContents.openDevTools({ mode: 'detach' });
}
