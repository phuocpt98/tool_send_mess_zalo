# Phase 03 — Zalo Automation Core

## Context
- Root plan: [plan.md](plan.md)
- Prev: [phase-02](phase-02-file-parser-and-ui.md)

## Overview
- **Priority:** P0 (core logic)
- **Status:** Pending
- Viết logic tự động gửi **1 file** tới **1 số điện thoại** qua BrowserView loading `chat.zalo.me`. Đây là unit cơ bản, Phase 04 sẽ loop gọi hàm này.

## Key Insights
- Zalo Web dùng Single Page App, các selector có thể thay đổi → **tách selectors vào file config JSON** để sửa không cần rebuild.
- Không có API public → phải tương tác qua DOM bằng `webContents.executeJavaScript()`.
- Attach file dùng `webContents.sendInputEvent()` **không hoạt động** cho `<input type="file">`. Phải dùng `setFileSelectionHandler` hoặc inject `DataTransfer` giả lập drop event.
- Cách chắc ăn nhất: **bắt sự kiện file chooser** của Zalo bằng `webContents.session.on('select-client-certificate')` — KHÔNG, nên dùng cách sau:
  - Lắng nghe `webContents.on('did-attach-webview')` không phù hợp
  - ✅ **Dùng `webContents.executeJavaScript` để set file qua `DataTransfer` + dispatch drop event lên vùng composer** — cách này stable nhất cho Electron

## Requirements
### Functional
- Hàm `sendFileToZaloContact(phone, filePath, caption): Promise<SendResult>`
- Các bước bên trong:
  1. Click ô search, clear, nhập `phone`
  2. Đợi suggestion xuất hiện → click suggestion khớp `phone`
  3. Đợi chat window load xong (input composer visible)
  4. Nhập `caption` vào composer
  5. Attach file: inject `DataTransfer` với File object chứa buffer .xlsx
  6. Đợi file preview xuất hiện
  7. Press Enter hoặc click nút Send
  8. Đợi tin nhắn xuất hiện trong conversation (verify sent)
  9. Return `{ success: true, timestamp }`
- Timeout mỗi bước: 15s, fail → return `{ success: false, error: 'step name' }`

### Non-functional
- Không block main process (dùng async)
- Retry 1 lần nếu fail bước search

## Architecture
```
src/main/zalo/
├── zalo-controller.ts      # facade, public API
├── zalo-selectors.ts       # import từ JSON
├── zalo-actions.ts         # search-contact, open-chat, attach-file, send
├── file-to-datatransfer.ts # inject script helper
└── wait-for-selector.ts    # poll DOM until timeout

config/
└── zalo-selectors.json     # có thể sửa sau khi ship
```

## zalo-selectors.json (tham khảo, verify thực tế)
```json
{
  "searchInput": "input[placeholder*='Tìm'], input[placeholder*='Search']",
  "searchResultItem": "[data-id='{phone}'], .search-result-item",
  "composerInput": "div[contenteditable='true'][role='textbox']",
  "attachButton": "button[title*='Đính kèm'], button[aria-label*='Attach']",
  "fileInput": "input[type='file']",
  "sendButton": "button[title*='Gửi'], button[aria-label*='Send']",
  "messageAttachment": ".msg-attachment, [class*='FileMessage']"
}
```

## Files to Create
- `src/main/zalo/zalo-controller.ts` — public class
- `src/main/zalo/zalo-actions.ts` — từng step
- `src/main/zalo/wait-for-selector.ts` — helper poll
- `src/main/zalo/file-to-datatransfer.ts` — script chuỗi inject
- `src/main/zalo/zalo-selectors.ts` — loader + types
- `config/zalo-selectors.json`

## Files to Modify
- `src/main/window-manager.ts` — expose BrowserView `webContents` cho controller
- `src/main/ipc-handlers.ts` — thêm `zalo:send-one` (để test manual)

## Implementation Steps
1. Tạo `config/zalo-selectors.json` với placeholder, load qua `fs.readFileSync` tại runtime
2. Viết `wait-for-selector.ts`:
   ```ts
   export async function waitForSelector(wc, selector, timeoutMs = 15000) {
     const start = Date.now();
     while (Date.now() - start < timeoutMs) {
       const found = await wc.executeJavaScript(`!!document.querySelector(${JSON.stringify(selector)})`);
       if (found) return true;
       await new Promise(r => setTimeout(r, 300));
     }
     throw new Error(`Timeout waiting for ${selector}`);
   }
   ```
3. Viết `file-to-datatransfer.ts` — script chuỗi:
   ```js
   // đọc file Buffer trong main, base64 hoặc Uint8Array truyền qua executeJavaScript
   // script: tạo File object → DataTransfer → dispatchEvent drop trên composer
   ```
   Alternative: inject `<input type="file">` ẩn, set `.files`, fire change event → tuỳ cách Zalo bind handler.
4. Viết `zalo-actions.ts` với các function:
   - `searchContact(wc, phone)` — focus ô search, clear, type phone char-by-char
   - `openChatFromSearch(wc, phone)` — click kết quả khớp
   - `typeCaption(wc, caption)` — focus composer, insertText
   - `attachFile(wc, filePath)` — readFileSync + inject DataTransfer
   - `clickSend(wc)` — bấm Enter hoặc click nút
   - `verifySent(wc, fileName)` — check tin vừa xuất hiện trong DOM
5. Viết `zalo-controller.ts` orchestrate các step, catch error → return SendResult
6. IPC handler `zalo:send-one` → gọi controller với `{phone, filePath, caption}` nhận từ renderer
7. UI thêm nút "Test gửi 1 file" (dev-only) để verify phase này

## Todo
- [ ] selectors.json placeholder
- [ ] wait-for-selector helper
- [ ] searchContact
- [ ] openChatFromSearch
- [ ] typeCaption
- [ ] attachFile (thử DataTransfer, fallback input.files)
- [ ] clickSend
- [ ] verifySent
- [ ] zalo-controller facade
- [ ] IPC test handler
- [ ] Test gửi thủ công 1 file `t2/0987924134_phuoc.xlsx` tới số đã kết bạn
- [ ] Verify selectors chính xác, update JSON

## Success Criteria
- Gửi 1 file .xlsx thành công, xuất hiện trong chat window Zalo
- Caption gửi kèm đúng
- Fail gracefully khi sđt không có trong danh bạ (return `{success: false, error}`)

## Risks
- **Selector thay đổi**: tách config, document cách inspect bằng DevTools (`Ctrl+Shift+I` trên BrowserView)
- **DataTransfer không trigger Zalo upload**: fallback set `input[type=file].files` trực tiếp + fire `change` event
- **Rate limit giữa các step**: thêm delay nhỏ 200-500ms giữa các action

## Security
- File path validate (chỉ cho `.xlsx`, không cho traversal)
- Caption sanitize (strip script tag, tuy nhiên Zalo escape rồi)

## Next
→ Phase 04: Loop qua danh sách recipients, progress UI, log
