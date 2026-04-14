# Phase 04 — Bulk Send Loop + Progress

## Context
- Root plan: [plan.md](plan.md)
- Prev: [phase-03](phase-03-zalo-automation-core.md)

## Overview
- **Priority:** P0
- **Status:** Pending
- Loop qua danh sách recipients, gọi `sendFileToZaloContact` tuần tự, cập nhật progress UI, cho phép dừng, xuất log CSV.

## Requirements
### Functional
- Bấm **Gửi** → main process bắt đầu xử lý queue
- Mỗi recipient: `pending → sending → success/failed`
- Delay random 3000-5000ms giữa 2 lần gửi (`Math.floor(3000 + Math.random()*2000)`)
- Sau mỗi 15 recipients nghỉ thêm 20s (bonus chống flag)
- Progress gửi real-time lên UI qua IPC event `send:progress`
- Bấm **Dừng** → set flag `cancelled`, loop kiểm tra trước mỗi recipient kế tiếp
- Khi hết queue hoặc bị dừng: emit `send:done` với summary
- Nút Xuất CSV log → sheet gồm `stt, sdt, ten, file, status, error, timestamp`

### Non-functional
- Queue < 100: chạy OK, UI không lag
- Error 1 recipient không crash toàn bộ batch
- Log lưu kể cả khi app crash (append từng dòng)

## Architecture
```
Renderer                Main
────────                ────
[Gửi] ──invoke('send:start', {recipients, caption})──▶ SendQueue.run()
                                                          │
                                                          │ for each recipient:
                                                          │   zaloController.sendFile(...)
                                                          │   emit('send:progress', {index, status})
                                                          │   sleep(random delay)
                                                          │
                                                          └─ emit('send:done', summary)
[Dừng] ──invoke('send:cancel')──────────────────────▶ SendQueue.cancel()
[Export CSV] ──invoke('log:export')─────────────────▶ writeCsv
```

## Data Model
```ts
interface SendJob {
  recipients: Recipient[];
  caption: string;
  startedAt: number;
}

interface ProgressEvent {
  index: number;            // 0-based
  total: number;
  recipient: Recipient;
  status: 'sending' | 'success' | 'failed';
  error?: string;
}

interface SendSummary {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  durationMs: number;
  logCsvPath: string;
}
```

## Files to Create
- `src/main/send/send-queue.ts` — class quản lý queue + cancel flag
- `src/main/send/random-delay.ts` — pure function delay
- `src/main/send/csv-logger.ts` — append từng dòng log
- `src/renderer/components/progress-view.ts` — progress bar + live table
- `src/renderer/components/send-summary.ts` — dialog kết quả cuối
- `src/renderer/components/log-export-button.ts`

## Files to Modify
- `src/main/ipc-handlers.ts` — thêm `send:start`, `send:cancel`, `log:export`
- `src/preload/preload.ts` — expose + subscribe progress event
- `src/renderer/app-state.ts` — state machine idle/running/done
- `src/renderer/renderer.ts` — wire components

## Implementation Steps
1. Viết `random-delay.ts`:
   ```ts
   export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
   export const randomDelay = () => 3000 + Math.floor(Math.random() * 2000);
   ```
2. Viết `csv-logger.ts`:
   - `startLog(folderPath): string` → tạo `log-{YYYYMMDD-HHmmss}.csv` cạnh exe
   - `appendRow(row)` → `fs.appendFileSync` CSV escape
   - Header: `stt,sdt,ten,file,status,error,timestamp`
3. Viết `send-queue.ts`:
   ```ts
   class SendQueue {
     private cancelled = false;
     async run(job, zalo, onProgress) {
       for (let i = 0; i < job.recipients.length; i++) {
         if (this.cancelled) break;
         const r = job.recipients[i];
         onProgress({ ...r, status: 'sending', index: i });
         try {
           await zalo.sendFile(r.phone, r.filePath, job.caption);
           onProgress({ ...r, status: 'success', index: i });
           csvLogger.appendRow(...);
         } catch (e) {
           onProgress({ ...r, status: 'failed', error: e.message, index: i });
           csvLogger.appendRow(...);
         }
         if (i < job.recipients.length - 1) {
           await sleep(randomDelay());
           if ((i + 1) % 15 === 0) await sleep(20000);
         }
       }
     }
     cancel() { this.cancelled = true; }
   }
   ```
4. IPC:
   - `send:start` → tạo SendQueue instance, `run()` với callback emit `webContents.send('send:progress', ...)`
   - `send:cancel` → gọi `queue.cancel()`
   - `log:export` → trả về path file CSV (đã ghi sẵn runtime)
5. Preload:
   ```ts
   api.sendStart(job), api.sendCancel(), api.onProgress(cb)
   ```
   Dùng `ipcRenderer.on('send:progress', ...)` với cleanup
6. UI progress:
   - Progress bar %= `(i+1)/total`
   - Text: `Đang gửi 23/100 — 0912345678 (Nguyễn Văn A)`
   - Cập nhật status icon mỗi hàng bảng ✅ ❌ ⏳
7. Dialog summary cuối: thành công X, fail Y, thời gian, nút "Mở CSV log"

## Todo
- [ ] `random-delay.ts`
- [ ] `csv-logger.ts` (test append concurrent-safe OK vì main process single thread)
- [ ] `send-queue.ts` class
- [ ] IPC `send:start` + `send:cancel` + `log:export`
- [ ] Preload event subscription
- [ ] Progress bar component
- [ ] Live table row status update
- [ ] Summary dialog
- [ ] Export CSV button
- [ ] E2E test: folder `t2/` với 2 file → gửi thành công cả 2, CSV có 2 dòng

## Success Criteria
- Gửi 2 file trong `t2/` thành công, CSV log đầy đủ
- Bấm Dừng giữa chừng: dừng ngay sau recipient hiện tại, summary báo "Đã dừng"
- Fail 1 người không làm đứt queue, người kế tiếp vẫn được xử lý
- Progress real-time, không delay > 500ms

## Risks
- **Race condition** nếu user bấm Gửi 2 lần nhanh → disable nút ngay khi click, flag `running` trong state
- **CSV escape**: tên tiếng Việt có dấu phẩy → wrap `"..."`, escape `""`

## Security
- Path CSV log = `userData/logs/` (không cho ghi ngoài)

## Next
→ Phase 05: Build portable executable cho Win + Mac
