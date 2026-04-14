import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export interface ZaloSelectors {
  searchInput: string;
  searchResultItem: string;
  searchResultPhoneAttr: string;
  composerInput: string;
  attachButton: string;
  fileInput: string;
  sendButton: string;
  messageContainer: string;
  lastMessageAttachment: string;
}

let cached: ZaloSelectors | null = null;

export function loadSelectors(): ZaloSelectors {
  if (cached) return cached;

  const candidates = [
    path.join(app.getAppPath(), 'config', 'zalo-selectors.json'),
    path.join(process.cwd(), 'config', 'zalo-selectors.json'),
    path.join(__dirname, '../../../config/zalo-selectors.json'),
  ];

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
      cached = raw as ZaloSelectors;
      return cached;
    }
  }
  throw new Error('zalo-selectors.json not found');
}

export function clearSelectorCache(): void {
  cached = null;
}
