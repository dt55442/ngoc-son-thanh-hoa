# Kế hoạch tăng ca gọn

- [x] Scope CSS Segoe UI cho kho/toast/login; không ghi đè global.
- [x] Bump PWA cache và APP_VERSION lên v487.
- [x] Thay literal v486 sang v487 trong test và mã JS.
- [x] Chạy bộ test focused kho/mobile; ui-mobile 24/24 pass, kho còn 108 pass/29 fail với các thiếu khớp nghiệp vụ sẵn có.

- [x] Nắm cấu trúc bảng/modal tăng ca và luồng submit/filter hiện tại.
- [x] Bổ sung toolbar lọc và modal compact/chips.
- [x] Cập nhật hr.js xử lý chips, duration, filter/sort, audit/action menu.
- [x] Thêm CSS scoped responsive.
- [x] Thêm test focused và chạy node --test tests/hr-overtime.test.mjs.
- [x] Thêm chọn nhanh theo bộ phận/xưởng và mặc định giờ tăng ca theo ca thực tế/ngày.
- [x] Chốt mặc định tăng ca theo cấu hình ca; hành chính ưu tiên 17:00, làm ca ưu tiên shiftIdx.
- [x] Mở rộng modal desktop 760px, cuộn chip nhân viên và giữ max-width mobile.
- [x] Thêm thẻ nhóm ngày/bộ phận, mở chi tiết và bulk approve/reject với lọc người tạo trùng người duyệt.
- [x] Khóa bulk card theo danh sách id đang lọc; bổ sung legacy actor matching UID/email/tên chuẩn hóa.
- [x] Tính giờ tăng ca dự kiến hiệu lực theo ngày nghỉ/lễ, giữ plannedMin tương thích và áp dụng động cho text/card/CI/submission/amendment.
- [x] Thêm test ngày nghỉ 2024-06-09 với ca và giờ nghỉ; node --test tests/hr-overtime.test.mjs đạt 77 pass.

- [x] Chuẩn hóa runtime đồng bộ chưa lên mây trong cloud.js/events.js sang tiếng Việt; bump PWA v487→v488 và test exact.
- [x] Thêm H9 kiểm tra mojibake runtime trong sync-conflict.test.mjs; sync-conflict 57/57 pass.
- [x] [CORRECTED] Whitelist trạng thái overtime pending/approved/rejected; cancelled/unknown khóa render/action/direct submit/cancel.
