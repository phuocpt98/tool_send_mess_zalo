# Phase 01 — Setup Electron Project

## Context
- Root plan: [plan.md](plan.md)
- Sample data: `/Users/phantienphuoc/Documents/project/web/tool_zalo/t2/`

## Overview
- **Priority:** P0 (blocker)
- **Status:** Pending
- Khởi tạo cấu trúc Electron project tối thiểu: main process, preload, renderer UI, build config portable.

## Requirements
### Functional
- Mở được cửa sổ app hiển thị UI trống
- Nạp `chat.zalo.me` vào `BrowserView` ẩn (chưa dùng ở phase này, chỉ verify load được)
- Đọc/ghi config JSON cạnh file .exe (để lưu session path)

### Non-functional
- File < 200 LOC mỗi file
- Kebab-case cho mọi file `.ts/.js`
- Strict TypeScript

## Architecture
```
tool_zalo/
├── package.json
├── tsconfig.json
├── electron-builder.yml
├── src/
│   ├── main/
│   │   ├── main.ts              # entry point, createWindow, BrowserView
│   │   ├── window-manager.ts    # tạo/quản lý BrowserWindow + BrowserView
│   │   ├── ipc-handlers.ts      # đăng ký IPC channels
│   │   └── paths.ts             # resolve userData path cạnh exe
│   ├── preload/
│   │   └── preload.ts           # expose safe API qua contextBridge
│   ├── renderer/
│   │   ├── index.html
│   │   ├── renderer.ts          # entry UI
│   │   └── styles.css
│   └── shared/
│       └── types.ts             # IPC payload types
└── t2/                          # sample data (có sẵn)
```

## Files to Create
- `package.json` — dependencies + scripts
- `tsconfig.json` — ES2022, strict
- `electron-builder.yml` — portable target cho win + dmg cho mac
- `src/main/main.ts` — app lifecycle
- `src/main/window-manager.ts` — window + BrowserView factory
- `src/main/paths.ts` — `getUserDataPath()` trỏ về folder cạnh exe khi portable
- `src/preload/preload.ts` — contextBridge stub
- `src/renderer/index.html` — layout tối thiểu
- `src/renderer/renderer.ts` — placeholder
- `src/renderer/styles.css` — reset + base
- `src/shared/types.ts` — type chung
- `.gitignore`

## Implementation Steps
1. `npm init -y` → sửa package.json với scripts: `dev`, `build`, `build:win`, `build:mac`
2. Cài deps:
   ```
   npm i -D electron electron-builder typescript @types/node tsx concurrently
   ```
3. Cấu hình `tsconfig.json` (target ES2022, outDir `dist`, strict, module NodeNext)
4. Viết `src/main/paths.ts`:
   - Khi `process.env.PORTABLE_EXECUTABLE_DIR` có → userData = `{PORTABLE_EXECUTABLE_DIR}/data`
   - Fallback: `app.getPath('userData')`
5. Viết `src/main/window-manager.ts`:
   - Tạo `BrowserWindow` 1280x800
   - Tạo `BrowserView` load `https://chat.zalo.me`, setBounds chiếm ~60% phải
   - Partition `persist:zalo` để cookies lưu được
6. Viết `src/main/main.ts`:
   - `app.whenReady()` → `createMainWindow()`
   - Handle `window-all-closed`, `activate`
7. Viết preload + renderer stub (chỉ hiển thị "Zalo Bulk Sender")
8. Viết `electron-builder.yml`:
   - `appId: com.phuoc.zalobulksender`
   - `win.target: portable`
   - `mac.target: dmg`
   - `directories.output: release`
9. Chạy `npm run dev` → verify cửa sổ mở + BrowserView load Zalo Web (thấy QR login)
10. Chạy `npm run build:mac` để test đóng gói trên máy dev

## Todo
- [ ] Init npm + install deps
- [ ] Viết tsconfig
- [ ] Viết `paths.ts`
- [ ] Viết `window-manager.ts`
- [ ] Viết `main.ts`
- [ ] Viết preload + renderer stub
- [ ] Viết electron-builder.yml
- [ ] Verify dev mode load Zalo Web thành công
- [ ] Verify build .dmg thành công

## Success Criteria
- `npm run dev` → hiện cửa sổ + BrowserView load được `chat.zalo.me` (thấy QR)
- Session persist: tắt → mở lại vẫn đăng nhập
- Build ra file portable không lỗi

## Risks
- BrowserView bị Zalo detect (User-Agent bất thường) → set `webPreferences.userAgent` giống Chrome desktop
- CORS/CSP chặn load → dùng `partition` + cho phép `webSecurity`

## Next
→ Phase 02: File parser + UI chính
