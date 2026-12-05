# Viewer Agent

## Thao tác Playwright độc lập

Ưu tiên Playwright independent:

1. Khi page shared không visible hoặc không tồn tại, không phụ thuộc tab shared và không coi thiếu tab này là block.
2. Chạy kiểm tra Ép Ván bằng:
   - `npm.cmd run viewer:epvan-check -- URL`
   - fallback: `npm run viewer:epvan-check -- URL`
3. Nếu không truyền URL, script dùng local preview `http://127.0.0.1:8080/?viewerPreview=1`.
4. Chạy preview trên desktop `1440x810` và mobile `432x768`; script tự reload cùng route preview.
5. Không phụ thuộc login hoặc dữ liệu nhập. Preview local không submit, không nhập và không thay đổi dữ liệu.

## Fallback

Fallback mới cho task Ép Ván là `viewer:epvan-check`, script tương tác Playwright để mở Công đoạn → Xưởng 2 → thẻ Ép Ván → tab Biểu Đồ và chụp canvas/thẻ desktop/mobile.

Không dùng `viewer:shot` làm fallback chính cho kiểm tra Ép Ván vì `viewer:shot` chỉ chụp trang, không tương tác và không xác minh canvas.
