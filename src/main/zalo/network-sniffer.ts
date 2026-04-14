import type { WebContents } from 'electron';
import { dlog } from './debug-log';

// TEMP network sniffer — remove once the Zalo upload API is replicated.
// Enables CDP Network domain on the Zalo view and writes every request /
// response (with body for POSTs) to the debug log so we can reverse-engineer
// the upload call the user makes manually.

const ZALO_HOST_HINTS = ['zalo.me', 'zadn.vn', 'zdn.vn', 'zmp.vn'];

interface RequestRecord {
  url: string;
  method: string;
  type?: string;
  postData?: string;
  postDataEntries?: unknown;
  hasPostData?: boolean;
}

export function startNetworkSniffer(wc: WebContents): void {
  const dbg = wc.debugger;
  try {
    if (!dbg.isAttached()) {
      dbg.attach('1.3');
      dlog('netSniff:attached');
    }
  } catch (err) {
    dlog('netSniff:attach-error', (err as Error).message);
    return;
  }

  const pending = new Map<string, RequestRecord>();

  dbg.on('message', (_evt, method, params: unknown) => {
    try {
      if (method === 'Network.requestWillBeSent') {
        const p = params as {
          requestId: string;
          request: {
            url: string;
            method: string;
            headers: Record<string, string>;
            postData?: string;
            hasPostData?: boolean;
            postDataEntries?: unknown;
          };
          type?: string;
        };
        if (!isZaloUrl(p.request.url)) return;
        pending.set(p.requestId, {
          url: p.request.url,
          method: p.request.method,
          type: p.type,
          postData: p.request.postData,
          hasPostData: p.request.hasPostData,
          postDataEntries: p.request.postDataEntries,
        });
        dlog('NET→', {
          id: p.requestId,
          method: p.request.method,
          url: trim(p.request.url, 200),
          type: p.type,
          hasBody: !!p.request.postData || !!p.request.hasPostData,
          bodyPreview: p.request.postData ? trim(p.request.postData, 500) : undefined,
          contentType: p.request.headers['content-type'] || p.request.headers['Content-Type'],
        });
      } else if (method === 'Network.responseReceived') {
        const p = params as {
          requestId: string;
          response: { url: string; status: number; mimeType: string; headers: Record<string, string> };
        };
        if (!isZaloUrl(p.response.url)) return;
        const rec = pending.get(p.requestId);
        dlog('NET←', {
          id: p.requestId,
          status: p.response.status,
          mime: p.response.mimeType,
          url: trim(p.response.url, 200),
          method: rec?.method,
        });
      } else if (method === 'Network.loadingFailed') {
        const p = params as { requestId: string; errorText: string };
        const rec = pending.get(p.requestId);
        if (rec) {
          dlog('NET!', { id: p.requestId, err: p.errorText, url: trim(rec.url, 200) });
          pending.delete(p.requestId);
        }
      }
    } catch (err) {
      dlog('netSniff:handler-error', (err as Error).message);
    }
  });

  (async () => {
    try {
      await dbg.sendCommand('Network.enable', {
        maxTotalBufferSize: 20_000_000,
        maxResourceBufferSize: 5_000_000,
      });
      dlog('netSniff:enabled');
    } catch (err) {
      dlog('netSniff:enable-error', (err as Error).message);
    }
  })();
}

function isZaloUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return ZALO_HOST_HINTS.some((h) => lower.includes(h));
}

function trim(s: string, n: number): string {
  if (!s) return s;
  return s.length > n ? s.slice(0, n) + '…(' + s.length + ')' : s;
}
