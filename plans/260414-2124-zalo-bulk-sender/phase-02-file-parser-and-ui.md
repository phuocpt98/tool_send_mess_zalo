# Phase 02 — File Parser + UI

## Context
- Root plan: [plan.md](plan.md)
- Prev: [phase-01](phase-01-setup-electron-project.md)
- Sample: `t2/0334884895_linh.xlsx`, `t2/0987924134_phuoc.xlsx`

## Overview
- **Priority:** P0
- **Status:** Pending
- UI chọn folder, scan file `.xlsx`, parse tên thành `{sdt, ten, filePath}`, hiển thị bảng preview, input caption, nút Gửi.

## Requirements
### Functional
- User bấm "Chọn folder" → native dialog mở
- Scan toàn bộ `.xlsx` trong folder (không đệ quy sub-folder)
- Parse pattern `{sdt}_{ten}.xlsx`:
  - sdt = chuỗi chỉ số, 9-11 ký tự (VN phone)
  - ten = phần còn lại trước `.xlsx`, bỏ dấu gạch dưới → space
- Hiển thị bảng: STT | SĐT | Tên | File | Trạng thái
- Caption textarea mặc định: `"chào phụ huynh mình gửi phiếu thu kỳ này."` (editable)
- Nút **Gửi** và **Dừng** (disabled theo trạng thái)
- Validate: nếu file sai pattern → đưa vào danh sách "Skip" riêng

### Non-functional
- UI tiếng Việt
- Responsive tối thiểu 1280x800

## Architecture
```
Renderer (UI)                 Main Process
────────────                  ────────────
[Chọn folder] ──IPC──▶ folder:pick ──▶ dialog.showOpenDialog
                 ◀──── {path}
[Quét file]   ──IPC──▶ folder:scan ──▶ fs.readdir + parse
                 ◀──── Recipient[]
[Render bảng]
[Nhập caption]
[Bấm Gửi]     ──IPC──▶ send:start (Phase 04)
```

## Data Model
```ts
// src/shared/types.ts
interface Recipient {
  index: number;
  phone: string;      // "0987924134"
  name: string;       // "phuoc" → hiển thị có thể title-case
  filePath: string;   // absolute path
  fileName: string;   // "0987924134_phuoc.xlsx"
  status: 'pending' | 'sending' | 'success' | 'failed' | 'skipped';
  error?: string;
}

interface ScanResult {
  valid: Recipient[];
  invalid: { fileName: string; reason: string }[];
  folderPath: string;
}
```

## Files to Create
- `src/main/folder-scanner.ts` — scan + parse logic
- `src/main/ipc-handlers.ts` — bổ sung `folder:pick`, `folder:scan`
- `src/renderer/components/folder-picker.ts` — UI chọn folder
- `src/renderer/components/recipient-table.ts` — bảng preview
- `src/renderer/components/caption-input.ts` — textarea
- `src/renderer/components/action-buttons.ts` — Gửi/Dừng
- `src/renderer/app-state.ts` — state store (vanilla, dùng EventTarget hoặc nanostores)
- `src/shared/parse-filename.ts` — pure function, dễ test

## Files to Modify
- `src/preload/preload.ts` — expose `api.pickFolder()`, `api.scanFolder(path)`
- `src/renderer/index.html` — layout 2 pane (form trái, BrowserView Zalo phải)
- `src/renderer/renderer.ts` — wire components

## Implementation Steps
1. Viết `src/shared/parse-filename.ts`:
   ```ts
   export function parseFilename(fileName: string): { phone: string; name: string } | null {
     const m = fileName.match(/^(\d{9,11})_(.+)\.xlsx$/i);
     if (!m) return null;
     return { phone: m[1], name: m[2].replace(/_/g, ' ').trim() };
   }
   ```
2. Viết `src/main/folder-scanner.ts`:
   - `async scanFolder(folderPath): Promise<ScanResult>`
   - Dùng `fs.promises.readdir` → filter `.xlsx` → parseFilename → split valid/invalid
3. Thêm IPC handlers:
   - `folder:pick` → `dialog.showOpenDialog({ properties: ['openDirectory'] })`
   - `folder:scan` → gọi `scanFolder`
4. Preload expose:
   ```ts
   contextBridge.exposeInMainWorld('api', {
     pickFolder: () => ipcRenderer.invoke('folder:pick'),
     scanFolder: (p: string) => ipcRenderer.invoke('folder:scan', p),
   });
   ```
5. Viết components renderer (vanilla TS + template literals, không dùng framework để giữ bundle nhỏ)
6. Layout HTML:
   ```
   ┌─────────────────────────────────────┐
   │ Header: Zalo Bulk Sender            │
   ├──────────────┬──────────────────────┤
   │ Form panel   │ BrowserView Zalo Web │
   │ ├ Folder     │ (persistent)         │
   │ ├ Table      │                      │
   │ ├ Caption    │                      │
   │ └ [Gửi][Dừng]│                      │
   └──────────────┴──────────────────────┘
   ```
7. Wire events: pick → scan → render table → enable nút Gửi khi có ≥1 recipient valid

## Todo
- [ ] `parse-filename.ts` + unit test inline
- [ ] `folder-scanner.ts`
- [ ] IPC handlers `folder:pick`, `folder:scan`
- [ ] Preload API
- [ ] Layout HTML 2 pane
- [ ] Component folder-picker
- [ ] Component recipient-table
- [ ] Component caption-input (default value)
- [ ] Component action-buttons (disabled logic)
- [ ] App state wiring
- [ ] Test với folder `t2/` thực tế

## Success Criteria
- Bấm "Chọn folder" → chọn `t2/` → bảng hiện 2 dòng (linh, phuoc) với sđt đúng
- File sai format hiển thị trong "Skip" section
- Caption có giá trị mặc định, sửa được
- Nút Gửi disabled khi chưa scan, enabled sau khi scan có valid

## Risks
- Tên file có dấu tiếng Việt (Unicode) → test với "Phan tiến phước" đảm bảo regex Unicode-safe
- Folder > 100 file → limit UI chỉ hiển thị 100 đầu + warning

## Next
→ Phase 03: Zalo automation core (login session + gửi 1 file test)
