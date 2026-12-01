# HR overtime rest-day effective minutes

- **Mô tả lỗi:** Test gọi `hr.overtimePlannedText(restOtLegacy)` nhưng hàm trong ES module không được export.
- **Vị trí:** `js/hr.js` export block; test `tests/hr-overtime.test.mjs`.
- **Nguyên nhân:** Thêm hàm hiệu lực nhưng quên export hàm nhãn giờ tăng ca đã tồn tại để test và app có thể truy cập trực tiếp.
- **Cách sửa:** Export `overtimePlannedText` cùng `overtimeEffectivePlannedMin` trong export block của `js/hr.js`.
- **Retrospective:** Khi thêm engine/export mới, kiểm tra hàm public được test trực tiếp và export đồng bộ; rerun focused test.

- **Mô tả lỗi:** Chạy `node --test tests/ui-mobile.test.mjs tests/kho.test.mjs` cho CSS scoped typography.
- **Vị trí:** `tests/kho.test.mjs`; kết quả có 108 pass/29 fail, trong khi `tests/ui-mobile.test.mjs` đạt 24 pass/0 fail.
- **Nguyên nhân:** Kho test đang kỳ vọng nhiều chức năng nội dung/logic chưa khớp repo; kết quả không do thay đổi CSS scoped. Trong lần chạy này không thêm assertion CSS mới theo yêu cầu.
- **Cách sửa:** Giữ patch CSS riêng scope; kiểm tra bằng diff và rg rule, không đổi auth/data/global body. Chạy lại test focused riêng hoặc test sau khi Kho được hoàn thiện.
- **Retrospective:** Khi test có nhiều failure cũ, tách kết quả từng suite và không triển khai sửa chữa ngoài scope CSS được chỉ định.

- **Mô tả lỗi:** H9 kiểm tra mojibake trong `js/cloud.js` lần đầu chưa tách chính xác các hàm runtime; lần 2 dùng đoạn mở rộng dính dấu comment mojibake ngoài phạm vi runtime.
- **Vị trí:** `tests/sync-conflict.test.mjs` block H9.
- **Nguyên nhân:** Đối tượng kiểm tra quá rộng hoặc cắt đoạn sai, làm assertion bắt cả comment mojibake cũ không thuộc chuỗi runtime đang sửa.
- **Cách sửa:** Dùng `sectionOf(name, end)` để lấy phần thân chỉ bốn hàm runtime `pendingMarkHtml`, `updateSyncPendingBanner`, `renderPendingList`, `warnSyncBlocked`, đồng thời loại comment khi cần. Kết quả H9 pass và sync-conflict đạt 57/57.
- **Retrospective:** Khi kiểm tra nội dung runtime, đặt biên hàm rõ ràng thay vì quét toàn file, và không bulk-repair comment ngoài scope.

- **Mojibake trong badge đồng bộ:** `updateSyncBadge` còn nhãn/comment mojibake và test H9 quét thân hàm bắt được `ð`/`Ã`.
- **Vị trí:** `js/cloud.js` updateSyncBadge/title/comment; `tests/sync-conflict.test.mjs` H9.
- **Nguyên nhân:** Chỉ sửa nhánh label mà để comment/title mojibake trong cùng thân hàm, và H9 mở rộng kiểm tra đúng toàn bộ thân updateSyncBadge.
- **Cách sửa:** Chuẩn hóa nhãn cùng comment/title trong updateSyncBadge sang UTF-8 tiếng Việt, giữ nguyên luồng auth/quyền, và chạy lại sync-conflict đạt 57/57.
- **Retrospective:** Với test quét cả hàm runtime, dọn sạch marker mojibake trong chính hàm thay vì chỉ sửa literal nhánh.

- **Mojibake tr?ng th�i d?ng b?:** Banner/toast ho?c tr?ng th�i sync hi?n th? chu?i sai m� h�a nhu Đang chờ đẩy lên mây… trong Playwright 1440x900.
- **V? tr�:** DOM #sync-status-text v� chu?i runtime trong js/cloud.js; x�c nh?n qua Playwright reload v?i session admin hi?n c�.
- **Nguy�n nh�n:** Chu?i runtime ho?c d? li?u ngu?n v?n ch?a UTF-8 du?c gi?i m� sai (mojibake) ? nh�nh tr?ng th�i ch? d?y l�n m�y; marker �, � xu?t hi?n trong van b?n, c�n toast dang nh?p s?ch.
- **C�ch s?a:** Chu?n h�a m� ngu?n/runtime sang Unicode UTF-8 s?ch cho chu?i sync pending, ki?m tra l?i #sync-status-text v� banner sau reload/sync; tr�nh vi?t chu?i b?ng encoding legacy.
- **Retrospective:** Khi ki?m tra mojibake, so ri�ng t?ng DOM runtime thay v� qu�t to�n body, v� body c� th? ch?a marker k? th?a t? nhi?u v�ng v� che marker th?c tr�n banner/status.

- **Mô tả lỗi:** Trạng thái overtime ngoài whitelist trước đây vẫn được xem là đơn có thể sửa/yêu cầu/hủy hoặc rơi vào nhánh direct edit.
- **Vị trí:** `js/hr.js` helpers/render/request/open/submit/cancel overtime.
- **Nguyên nhân:** Các nhánh kiểm tra chỉ loại `cancelled` hoặc dùng fallback `pending`, chưa có whitelist trạng thái normalized tập trung.
- **Cách sửa:** Thêm `overtimeNormalizedStatus`, `overtimeIsEditableStatus` và khóa `overtimeCanRequestAmendment` theo whitelist pending/approved/rejected; cancelled/canceled và unknown đều không có action sửa/yêu cầu/hủy.
- **Retrospective:** Mọi action overtime thay đổi dữ liệu hoặc mở direct edit phải kiểm tra helper whitelist trước khi render hoặc mutate.
