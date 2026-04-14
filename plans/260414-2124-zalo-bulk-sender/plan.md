# Zalo Bulk Sender — Implementation Plan

**Created:** 2026-04-14
**Owner:** phantienphuoc
**Status:** 🟡 Planning

## Mục tiêu
Portable desktop app (Electron) giúp giáo viên gửi hàng loạt file phiếu thu `.xlsx` cho phụ huynh qua Zalo. Input là folder chứa file đặt tên theo pattern `{sdt}_{ten}.xlsx`. Gửi tuần tự, delay random 3-5s/người, tối đa 100 file/lần.

## Yêu cầu đã chốt
| Hạng mục | Quyết định |
|---|---|
| Platform | Electron portable — Windows (chính) + macOS |
| Automation | Electron `BrowserView` load `chat.zalo.me` + inject script |
| Input | Folder chứa `{sdt}_{ten}.xlsx` |
| Caption | Cố định: `"chào phụ huynh mình gửi phiếu thu kỳ này."` |
| Batch | 100 file/lần, tuần tự, delay random 3-5s |
| Nhiều batch | Cho phép, nút Gửi disabled khi đang chạy |
| Log | Progress UI + export CSV |
| Session | Persist tại `userData/` cạnh file .exe |

## Phases

| # | Phase | File | Status |
|---|---|---|---|
| 1 | Setup Electron project | [phase-01-setup-electron-project.md](phase-01-setup-electron-project.md) | ✅ Done |
| 2 | File parser + UI | [phase-02-file-parser-and-ui.md](phase-02-file-parser-and-ui.md) | ✅ Done |
| 3 | Zalo automation core | [phase-03-zalo-automation-core.md](phase-03-zalo-automation-core.md) | ✅ Done (cần verify selector trên Zalo Web thật) |
| 4 | Bulk send loop + progress | [phase-04-bulk-send-loop.md](phase-04-bulk-send-loop.md) | ⏸ Pending |
| 5 | Build portable Win+Mac | [phase-05-build-portable.md](phase-05-build-portable.md) | ⏸ Pending |

## Dependencies
- Node.js 20+
- Electron 30+
- electron-builder
- React (renderer UI) — optional, có thể dùng vanilla HTML
- Tài khoản Zalo thường (đã kết bạn + chat trước với phụ huynh)

## Risk chính
- **Khoá nick Zalo**: mitigation = delay random 3-5s, giới hạn 100/batch, chạy giờ hành chính
- **Zalo Web thay đổi UI**: selector có thể vỡ → tách selectors ra config file để sửa nhanh
- **SmartScreen Windows**: chưa có cert → user bấm "Run anyway" lần đầu

## Success Criteria
- ✅ Giải nén folder là chạy được trên Win10+ và macOS 12+
- ✅ Gửi 100 file < 15 phút không lỗi
- ✅ Log đủ: thành công/thất bại/lý do
- ✅ Có nút Dừng giữa chừng
- ✅ Session Zalo persist qua các lần mở app
