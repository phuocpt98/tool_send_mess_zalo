# Phase 05 — Build Portable Win + Mac

## Context
- Root plan: [plan.md](plan.md)
- Prev: [phase-04](phase-04-bulk-send-loop.md)

## Overview
- **Priority:** P1
- **Status:** Pending
- Đóng gói thành bản portable cho Windows (`.exe` không cần cài) và Mac (`.dmg` hoặc folder `.app` zipped), kèm README.

## Requirements
### Functional
- Windows: 1 file `.exe` tự extract + chạy, hoặc folder zip giải nén là chạy
- macOS: folder `.app` zipped — kéo vào Applications hoặc chạy trực tiếp
- Session + log ghi vào folder `data/` cạnh executable (portable mode)
- README.txt tiếng Việt hướng dẫn

### Non-functional
- Windows build size < 150MB zipped
- Không yêu cầu cài Node.js/runtime bên ngoài
- Build trên macOS cross-compile ra Windows được

## Architecture — Build Pipeline
```
Dev machine (macOS)
├── npm run build:mac    → release/mac-arm64/ZaloBulkSender.app + .dmg
└── npm run build:win    → release/ZaloBulkSender-1.0.0-portable.exe
                           (electron-builder dùng wine để pack .exe)
```

## Files to Create
- `electron-builder.yml` — config hoàn chỉnh
- `build/icon.icns` — icon Mac
- `build/icon.ico` — icon Windows
- `build/entitlements.mac.plist` — mac hardened runtime (optional)
- `README.txt` — hướng dẫn user
- `.github/workflows/build.yml` — optional CI build cả 2 OS

## Files to Modify
- `package.json` — scripts build
- `src/main/paths.ts` — detect portable mode và resolve data path đúng

## electron-builder.yml (mẫu)
```yaml
appId: com.phuoc.zalobulksender
productName: ZaloBulkSender
directories:
  output: release
  buildResources: build

files:
  - dist/**/*
  - package.json
  - config/**/*

asar: true
asarUnpack:
  - config/**/*         # cho phép sửa selectors không cần rebuild

win:
  target:
    - target: portable
      arch: [x64]
  icon: build/icon.ico
  artifactName: ${productName}-${version}-portable.exe

portable:
  artifactName: ${productName}-${version}-portable.exe
  unpackDirName: ZaloBulkSender

mac:
  target:
    - target: dmg
      arch: [arm64, x64]
    - target: zip
      arch: [arm64, x64]
  icon: build/icon.icns
  category: public.app-category.productivity
  hardenedRuntime: false

dmg:
  contents:
    - x: 130
      y: 220
    - x: 410
      y: 220
      type: link
      path: /Applications
```

## package.json scripts
```json
{
  "scripts": {
    "dev": "tsx src/main/main.ts",
    "build:tsc": "tsc",
    "build:mac": "npm run build:tsc && electron-builder --mac",
    "build:win": "npm run build:tsc && electron-builder --win",
    "build:all": "npm run build:tsc && electron-builder -mw"
  }
}
```

## Implementation Steps
1. Tạo icon:
   - Vẽ/tải PNG 1024x1024
   - Convert: `iconutil` cho .icns trên Mac, `png-to-ico` cho .ico
2. Cập nhật `src/main/paths.ts`:
   ```ts
   export function getDataDir(): string {
     const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
     if (portableDir) return path.join(portableDir, 'data');
     return app.getPath('userData');
   }
   ```
3. Verify `asarUnpack: config/**/*` → user có thể sửa `config/zalo-selectors.json` sau khi cài
4. Cài wine trên Mac để build .exe: `brew install --cask wine-stable`
5. Chạy `npm run build:mac` → verify `.dmg` mở được, drag to Applications, chạy OK
6. Chạy `npm run build:win` → copy `.exe` qua máy Windows (VM/test machine), verify:
   - Double-click chạy
   - Session persist sau khi tắt mở lại
   - Data folder được tạo cạnh .exe
7. Viết `README.txt`:
   ```
   ZALO BULK SENDER — HƯỚNG DẪN NHANH

   1. Double-click ZaloBulkSender.exe để chạy
      (Lần đầu Windows cảnh báo: bấm "More info" → "Run anyway")
   2. Quét QR bằng Zalo trên điện thoại để đăng nhập
   3. Bấm "Chọn folder" → chọn folder chứa các file .xlsx
      Tên file phải theo mẫu: 0912345678_Tenphuhuynh.xlsx
   4. Kiểm tra bảng, sửa caption nếu cần
   5. Bấm "Gửi" → chờ app tự gửi từng file (3-5s/file)
   6. Xong: bấm "Xuất CSV" để lưu log

   Lưu ý:
   - Tối đa 100 file/lần. Muốn gửi thêm, chờ lượt trước xong rồi bấm Gửi lại.
   - Không tắt app giữa chừng (sẽ mất tiến độ chưa gửi).
   - Session đăng nhập Zalo lưu trong folder "data/" cạnh file .exe.
   ```
8. (Optional) Setup GitHub Actions build tự động matrix [win, mac]

## Todo
- [ ] Icon .icns + .ico
- [ ] electron-builder.yml hoàn chỉnh
- [ ] `paths.ts` detect portable
- [ ] Test build Mac .dmg
- [ ] Cài wine + build Windows .exe
- [ ] Test .exe trên VM/máy thật Windows
- [ ] README.txt
- [ ] (Optional) GitHub Actions CI

## Success Criteria
- Mac: `.dmg` ≤ 120MB, chạy được trên macOS 12+
- Windows: `.exe` portable ≤ 130MB, chạy được trên Win10/11
- Portable data folder tạo đúng cạnh exe (không đụng AppData)
- Config `zalo-selectors.json` sửa được sau khi deploy (nhờ asarUnpack)

## Risks
- **Code signing**: chưa mua cert → user thấy cảnh báo. Document trong README. Long-term: mua Apple Developer ($99/năm) + Windows EV cert (~$300/năm)
- **Mac Gatekeeper**: app chưa notarize → chạy lần đầu phải right-click → Open. Document trong README.
- **Wine trên Mac không build được**: fallback dùng GitHub Actions runner Windows

## Deliverables
- `release/ZaloBulkSender-1.0.0-portable.exe` (Win)
- `release/ZaloBulkSender-1.0.0-arm64.dmg` (Mac Apple Silicon)
- `release/ZaloBulkSender-1.0.0-x64.dmg` (Mac Intel)
- `README.txt` kèm theo

## Next
→ Ship bản v1.0 cho user test → thu feedback → fix bug selector nếu Zalo đổi UI
