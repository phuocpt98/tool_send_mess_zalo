import type { WebContents } from 'electron';
import { loadSelectors } from './zalo-selectors';
import {
  focusSearchAndType,
  clickSearchResult,
  typeCaption,
  attachFile,
  clickSend,
} from './zalo-actions';
import { dlog, getDebugLogPath } from './debug-log';
import type { ProgressEvent, Recipient, SendSummary } from '../../shared/types';

export interface SendResult {
  success: boolean;
  phone: string;
  filePath: string;
  error?: string;
  durationMs: number;
}

export class ZaloController {
  private cancelled = false;

  constructor(private readonly getWc: () => WebContents | null) {}

  stop(): void {
    this.cancelled = true;
  }

  async sendBatch(
    recipients: Recipient[],
    caption: string,
    onProgress: (evt: ProgressEvent) => void,
  ): Promise<SendSummary> {
    this.cancelled = false;
    const started = Date.now();
    let success = 0;
    let failed = 0;
    const total = recipients.length;

    for (let i = 0; i < total; i++) {
      if (this.cancelled) break;
      const r = recipients[i];
      onProgress({
        index: i, total, phone: r.phone, name: r.name, fileName: r.fileName, status: 'sending',
      });
      const res = await this.sendFile(r.phone, r.filePath, caption);
      if (res.success) {
        success++;
        onProgress({
          index: i, total, phone: r.phone, name: r.name, fileName: r.fileName, status: 'success',
        });
      } else {
        failed++;
        onProgress({
          index: i, total, phone: r.phone, name: r.name, fileName: r.fileName,
          status: 'failed', error: res.error,
        });
      }
      // Small pace between sends — Zalo rate-limits aggressive senders.
      if (i + 1 < total && !this.cancelled) await sleep(1500);
    }

    return {
      total,
      success,
      failed,
      durationMs: Date.now() - started,
      logCsvPath: '',
      cancelled: this.cancelled,
    };
  }

  async sendFile(phone: string, filePath: string, caption: string): Promise<SendResult> {
    const wc = this.getWc();
    const started = Date.now();

    if (!wc) {
      return { success: false, phone, filePath, error: 'BrowserView chưa sẵn sàng', durationMs: 0 };
    }

    const url = wc.getURL();
    if (!url.includes('chat.zalo.me')) {
      return { success: false, phone, filePath, error: 'Chưa đăng nhập Zalo Web', durationMs: Date.now() - started };
    }

    const selectors = loadSelectors();

    dlog('sendFile:start', { phone, filePath, url, logPath: getDebugLogPath() });

    try {
      dlog('sendFile:step', 'focusSearchAndType');
      await focusSearchAndType(wc, selectors, phone);
      dlog('sendFile:step', 'clickSearchResult');
      await clickSearchResult(wc, selectors, phone);
      dlog('sendFile:step', 'typeCaption');
      await typeCaption(wc, selectors, caption);
      dlog('sendFile:step', 'attachFile');
      await attachFile(wc, selectors, filePath);
      dlog('sendFile:step', 'clickSend');
      await clickSend(wc, selectors);
      dlog('sendFile:ok', { phone, ms: Date.now() - started });
      return { success: true, phone, filePath, durationMs: Date.now() - started };
    } catch (err) {
      dlog('sendFile:ERROR', { phone, error: (err as Error).message });
      return {
        success: false,
        phone,
        filePath,
        error: (err as Error).message,
        durationMs: Date.now() - started,
      };
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
