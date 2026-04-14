import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFilename, describeReason } from '../shared/parse-filename';
import type { Recipient, ScanInvalid, ScanResult } from '../shared/types';

const MAX_FILES = 100;

export async function scanFolder(folderPath: string): Promise<ScanResult> {
  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  const xlsxFiles = entries
    .filter((e) => e.isFile() && /\.xlsx$/i.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'vi'));

  const valid: Recipient[] = [];
  const invalid: ScanInvalid[] = [];

  for (const fileName of xlsxFiles) {
    const parsed = parseFilename(fileName);
    if (!parsed) {
      invalid.push({ fileName, reason: describeReason(fileName) });
      continue;
    }
    if (valid.length >= MAX_FILES) {
      invalid.push({ fileName, reason: `Vượt quá giới hạn ${MAX_FILES} file/lần` });
      continue;
    }
    valid.push({
      index: valid.length,
      phone: parsed.phone,
      name: parsed.name,
      filePath: path.join(folderPath, fileName),
      fileName,
      status: 'pending',
    });
  }

  return { valid, invalid, folderPath };
}
