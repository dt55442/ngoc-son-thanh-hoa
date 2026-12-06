# 2026-12-06 — Giản lược tỷ lệ nan thô
- [x] Giữ một Doughnut “Loại nan”, bỏ Doughnut/markup Độ dày và title panel.
- [x] Chuyển tháng, Tổng/Độ dày, cls A/A1/B vào `.nan-inv-toolbar`.
- [x] Độ dày hỗ trợ multi-select cls, mặc định all, gom độ dày 7/8/9/10/11.
- [x] Giữ layout 60/25/15 desktop, panel tỷ lệ trong suốt và synchronized 300px.
- [x] Tooltip/legend/summary hiển thị phần trăm và cập nhật state plain array.
- [x] Chạy node --check, focused test 34/34 và git diff --check.

## Handoff giản lược tỷ lệ nan
## Tác vụ
Giảm tỷ lệ nan từ hai Doughnut xuống một Doughnut Loại nan, chuyển controls vào toolbar và thêm lọc cls đa chọn theo độ dày.
## Kết quả
Chỉ còn canvas tỷ lệ Loại nan; panel/heading không còn card surface; tháng dùng chung; cls A/A1/B lưu dạng plain array và mặc định all; degree 7-11 được gom theo cls chọn.
## File đã thay đổi
`js/dashboard.js`, `js/state.js`, `index.html`, `styles.css`, `tests/dashboard-nan-ratio.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke Chart.js/toolbar trên trình duyệt thực.
## Bước tiếp theo đề xuất
Mở dashboard và kiểm tra chọn nhiều cls, deselect all, đổi tháng, empty state và responsive toolbar.

# 2026-12-06 — Tỷ lệ nan thô Dashboard (phiên bản trước khi giản lược)
- [x] Thêm layout `.nan-ratio-layout` trong `#nan-inventory-card` với 2 Doughnut Chart.js.
- [x] Thêm tháng dùng chung, mode Tổng/Độ dày, selector A/A1/B và nhóm độ dày 7-11.
- [x] Thêm test static tập trung và chạy node --check/focused test.
- [x] Thêm empty state visible “Không có dữ liệu tháng này” và ẩn canvas khi thiếu dữ liệu/Chart.js.

## Handoff empty state tỷ lệ nan
## Tác vụ
Hiển thị rõ trạng thái không có dữ liệu cho cả hai Doughnut tỷ lệ nan theo tháng.
## Kết quả
Canvas được ẩn khi tháng không có bản ghi hợp lệ hoặc Chart.js chưa tải; hai panel đều hiện “Không có dữ liệu tháng này”. Giữ tháng/chế độ/loại nan và responsive 44px.
## File đã thay đổi
`js/dashboard.js`, `index.html`, `styles.css`, `tests/dashboard-nan-ratio.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
`node --test` không args bị discovery scan trúng `js/capacity_test.js` có placeholder `NEW_FUNCTION_HERE`; không liên quan empty state nan-ratio.
## Bước tiếp theo đề xuất
Chạy bộ test có mục tiêu hoặc sửa fixture/file placeholder capacity riêng trước khi dùng `node --test` làm cổng repo-wide.

# 2026-12-06 — Lọc Thanh: nguồn mở, đầu ra và chốt từng lô
- [x] Nguồn đang mở hiển thị độc lập với kg tồn; bỏ ô kg phân bổ từng lô.
- [x] Ghi allocation `qtyIn=0`, session `qtyIn` theo tổng đầu ra; bỏ kiểm tra allocation kg/potential khi submit.
- [x] Đóng/mở theo checkbox riêng từng lô; global checkbox ẩn, không ép trạng thái nhóm.
- [x] Cập nhật hồi quy focused, syntax checks và `git diff --check`.

## Handoff Lọc Thanh theo lô
## Tác vụ
Tách trạng thái mở/đóng lô và đầu ra khỏi phân bổ kg nguồn ở Lọc Thanh/Bó Xô.
## Kết quả
Hoàn tất; 96 assertion focused pass, không đổi PWA. SQL todo session database không khả dụng trong toolset.
## File đã thay đổi
`index.html`, `js/xuong2.js`, `js/events.js`, `styles.css`, `tests/xuong1-bo-lengths.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Không có lỗi implementation đã biết; chưa chạy browser smoke.
## Bước tiếp theo đề xuất
Browser smoke nguồn 0 kg đang mở, submit đầu ra, và đóng/mở từng lô độc lập.

# 2026-12-06 — X1 batch entry / Excel preview / paper form
- [x] Add the X1 toolbar, hidden Excel input, paste preview panel, template download, and printable ticket.
- [x] Parse Vietnamese TSV/Excel headers, match source lot codes, and fill date/mode/source/done plus existing matrix inputs without auto-allocation.
- [x] Require explicit confirmation before applying preview; add static regressions and pass focused X1 validation (93/93 assertions).

## Handoff X1 batch entry
## Tác vụ
Hoàn thiện nhập hàng loạt, Excel preview, mẫu Excel và in phiếu cho Lọc Thanh/Bó Xô.
## Kết quả
Hoàn tất; không tự lưu phiếu hoặc phân bổ khối lượng ma trận theo lô. Xác nhận trước khi nạp preview.
## File đã thay đổi
`index.html`, `js/xuong2.js`, `js/events.js`, `tests/xuong1-bo-lengths.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Không có lỗi implementation đã biết; chưa chạy browser smoke để xác nhận tải tệp và popup in trên trình duyệt thực.
## Bước tiếp theo đề xuất
Browser smoke: tải mẫu, import/paste, kiểm tra nguồn-ngày-mode-đóng lô-ma trận và in phiếu.
## Ghi chú
Không thay đổi PWA. SQL todo session database không khả dụng trong toolset hiện tại (không có sqlite3/session DB interface).

# 2026-12-05 — HR bounded cluster
- [x] Timesheet/attendance/posneeds/board cloud and stale fixtures

# 2026-12-05 — PWA/release bump v532→v533
- [x] Chạy scripts/bump-cache.cjs v532 v533
- [x] Cập nhật exact release/test literals cần thiết; giữ js/cloud.js ensure và retry UI diagnostics
- [x] Chạy node --check, sync-conflict focused, git diff --check, npm.cmd run test:quiet

# 2026-12-05 — PWA v532 + release admin guard
- [x] Bump exact PWA/cache literals v531→v532 with bump-cache script
- [x] Update sync-conflict release metadata and static v532/J15 admin ensure guards
- [x] Verify cloud ensure role order and run focused/full validation

# 2026-12-05 — release mismatch diagnostics/retry
- [x] Ghi code/operation/reason chính xác khi Admin duyệt release bị từ chối ghi
- [x] Thêm nút thử duyệt lại cho Admin, reread metadata và refresh banner/sync
- [x] Thêm static assertions J19/J20 và chạy focused/full validation

# 2026-12-05 — materials/QC/kiln/press/tombstone/autobackup cluster
- [ ] Baseline 8 suites, inspect only failing assertions and listed implementation files
- [ ] Fix real implementation gaps with exact evidence
- [ ] Replace stale fixtures/API assertions only where runtime/API has intentionally changed
- [ ] Validate each of 8 suites independently
- [x] Shift break/schedule validation and effective labels
- [x] Overtime combobox/picked state and cloud
- [x] Payroll lock, CI chips, dock, posneeds map
- [x] Validate 12 bounded suites individually

# Kế hoạch tăng ca gọn

## 2026-12-05 — 4 crash suites
- [x] Cloud delta: sửa cờ first-load + thoát nhanh __dh, đồng bộ fixture async/release.
- [x] Loading: chuẩn hóa fixture UTF-8 và cập nhật đúng wiring boot IIFE hiện hành.
- [x] Dashboard PV merge: chuẩn hóa fixture UTF-8; 49/49 pass.
- [x] X2 phụ phẩm: chuẩn hóa fixture UTF-8; 54/54 pass.
- [x] Chạy đúng 4 suite: 216 pass, 0 fail.


## Focused UI/storage remaining failures — 2026-12-05
- [x] Patch login gate static shape while preserving preview behavior.
- [x] Correct stale Unicode/PWA assertions in the focused boot/modal/storage/mobile suites.
- [x] Run exactly the six requested suite files and inspect only remaining failures.

## Runtime merge fix — 2026-12-04
- [x] Loại JSON.stringify(state)/before/after khỏi mergeRemoteReadOnly; trả về changed.
- [x] Giữ JSON.stringify an toàn cho các bản ghi no-id; thêm guard J7H.
- [x] Chạy node check và ba suite focused.

## Read-only cloud merge — v530
- [x] Gộp read-only theo recCompare, same-ID; no-id theo JSON; dict fill-missing.
- [x] Mismatch handle/delta và initFirebase giữ luồng chỉ đọc, cập nhật trạng thái sync.
- [x] Firebase init sạch warning text, ready/error state.
- [x] Bump PWA exact v530 và cập nhật assertion.

## Read-only cloud merge — v527
- [x] Gộp snapshot read-only: HR same-ID/cloud-only; production arrays mergeById; dict missing keys.
- [x] Mismatch branches chỉ merge read-only; không markSynced/clearPending/cloud write.
- [x] Bump PWA exact v527 và thêm static guards focused.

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

## Capacity v490
- [x] Đổi delegated workshop 3 nút sang setCapacityWorkshop, bỏ duplicate handler.
- [x] Loại Chủ nhật/ngày nghỉ khỏi mẫu số và đi làm; export capLaborPeriodMetrics.
- [x] Đổi chart lao động thành combo bar + line hai trục.
- [x] Bump v490 và cập nhật assertion cache/version exact.
- [x] Chạy git diff và node --test tests/capacity.test.mjs.

## Handoff capacity v490
- Đã sửa: delegated workshop, mẫu số chuyên cần theo effective workday, combo chart, version.
- Validation: node --check capacity/events pass; capacity suite dừng ở straddle test cũ (straddle null).
- File chính: js/events.js, js/capacity.js, js/state.js, sw.js, tests/capacity.test.mjs.

- [x] QC dashboard v491
- [x] Weighted QC efficiency theo loại/ngày và giờ QC đếm duy nhất theo effective range.
- [x] QC hours v493 dùng bố trí nhân sự QC, dedupe employee/start/end/shift và hrSplitHoursHCDate.
- [x] Bump PWA v492→v493 và đồng bộ literal test.

- [x] Đối soát giờ QC theo đúng hrTimesheetDayHours (bố trí theo employeeId; fallback CI; 3 QC; 108h).
- [x] Bump PWA v493→v494 và đồng bộ exact literals test.

## QC workforce & PWA v495
- [x] Sửa capQcHoursValues dùng trực tiếp danh sách nhân viên QC active và quit có quitDate trong effective range.
- [x] Giữ công thức assignment + hrSplitHoursHCDate + ciTimesheetHours; tôn trọng joinDate/quitDate theo từng ngày.
- [x] Bổ sung fixture active/join/quit và assert source/static trong capacity-qc.
- [x] Bump PWA v494→v495 và đồng bộ literal cache/APP_VERSION/test.

## 2026-12-03 — Bốc/Cắt kg/h + bỏ m³/lần + Sấy Sinh 2 định mức
- [x] Đổi UI/hiệu suất Bốc Luồng và Cắt Chọn sang kg/h; quy đổi dữ liệu xe/h cũ nhân 600.
- [x] Bỏ UI và listener/lưu m³/lần (lô cũ), giữ dữ liệu m3 đọc tương thích.
- [x] Thêm saySinhNew/saySinhRepeat, fallback saySinh cũ; tách newQty/repeatQty theo chu kỳ.

## Cắt Chọn hai luồng — 2026-12-03
- [x] Tách UI thành “Luồng cây — Cắt” và “Luồng ống — Chọn”.
- [x] Thêm 2 định mức kg/h theo tháng và giữ dữ liệu số thuần cũ tương thích.
- [x] Tính hiệu suất gộp bằng tổng giờ quy đổi Cắt/Chọn chia giờ làm thực tế chung sau trừ sự cố.
- [x] Cập nhật bảng ngày hiển thị tách kg Cắt/Chọn và giờ quy đổi.
- [ ] Cập nhật fixture toàn bộ suite Cắt Chọn/định mức và capacity nếu test legacy còn KPI xe/h.

## Cloud sync recovery re-enable — 2026-12-04
- [x] Đặt `__BAMBU_CLOUD_SYNC_FROZEN__ = false` và giữ ready=false trước init.
- [x] Giữ frozen guards cũ cho write/sync/pull/upload; merge HR preserve local same-ID/add cloud-only.
- [x] Bump PWA v521 và đồng bộ H8/J10 cùng E21/E22 auth test.
- [x] Syntax checks pass; sync-conflict 68/68 pass và hr-repo 31/31 pass.
- [ ] Browser smoke counts 5240/5142/2038 cần profile có dữ liệu HR thực; profile headless hiện không có repository counts.

## Handoff biểu đồ Giờ Ép & PWA v522 — 2026-12-04
- Đã thêm line dataset "Giờ Ép" trục phải yHours trong renderPressChart, tooltip giờ và trục tick 40.
- Đã giữ nguyên markup/export thẻ Xử lý lỗi và thêm assertion static.
- Đã bump APP_VERSION/CACHE_NAME lên v522, đồng bộ exact assertion trong hai suite focused.
- Syntax 5 module pass.
- Focused tests: assertions mới pass; suite hiện có các failure legacy (x2: 48 fail; kho cũng có các failure nội dung sẵn có).

Handoff: đã sửa index.html, js/xuong2.js, js/capacity.js, js/rate-center.js và test Cắt Chọn. Syntax 3 module pass. Chưa thay dữ liệu ống đạt/Bổ Ống.

## Handoff kiểm thử tăng ca — 2026-12-02
- Tác vụ: kiểm tra soft-cancel, endSource/overtimeId, proposal positionId/positionName, bulk approve owner, layout department 1 cột mà không sửa code/test.**
- Kết quả: 
ode --test tests/hr-overtime.test.mjs đạt 100 pass, 0 fail.**
- File đã kiểm tra: js/hr.js, styles.css, 	ests/hr-overtime.test.mjs. Không có file production/test nào được sửa.**
- Lỗ hổng còn lại: 2 edge-case về record legacy thiếu metadata gốc và owner takeover khi end trùng; đã ghi vào patterns/errors.md.**
- Bước tiếp theo: thêm fixture guard cho hai edge-case trước khi sửa implementation.**

# 2026-12-05 — Final bounded correction
- [x] Batch 1: normalize X2 stale mojibake and fix implementation/API mismatches
- [ ] Batch 2: capacity/Than Hóa/Kho/planning/rates exact failures
- [ ] Batch 3: report/leadership/trace/shift exact failures
- [ ] Run three validation batches and inspect changed diff
- [x] Fix remaining capacity proxy assertion: one indexed forEach, zero full-array filter

