export interface ParsedFilename {
  phone: string;
  name: string;
}

const FILENAME_PATTERN = /^(\d{9,11})_(.+)\.xlsx$/i;

export function parseFilename(fileName: string): ParsedFilename | null {
  const match = fileName.match(FILENAME_PATTERN);
  if (!match) return null;
  const phone = match[1];
  const name = match[2].replace(/_/g, ' ').trim();
  if (!name) return null;
  return { phone, name };
}

export function describeReason(fileName: string): string {
  if (!/\.xlsx$/i.test(fileName)) return 'Không phải file .xlsx';
  if (!/^\d/.test(fileName)) return 'Không bắt đầu bằng số điện thoại';
  if (!/_/.test(fileName)) return 'Thiếu dấu gạch dưới ngăn SĐT và tên';
  return 'Sai định dạng tên file';
}
