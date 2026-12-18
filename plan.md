# 2026-12-18 — Giảm thời gian loading overlay
- [x] `js/loading.js`: `TRE_TIMING` load 1200→500, progressFinish 360→200, fall 700→500; `treDur` mặc định 500.
- [x] `styles.css`: `treFall` 700ms→500ms, fade `.is-gone` .45s→.3s (reduced-motion giữ 350ms).
- [x] `js/events.js`: sửa comment Esc preview (openExportPreview ẩn modal nguồn).
- [x] `tests/loading.test.mjs`: A6 cập nhật 500ms; build + loading (58 pass) + smoke OK.

# 2026-12-18 ? T?ch layout + l?ch th?ng d?ng chung, ?p cho C?t Ch?n
- [x] T?o `js/xuong2/stage-calendar.js`: t?nh l?ch th?ng, render l??i l?ch, modal chi ti?t ng?y d?ng chung.
- [x] Refactor B?c Lu?ng d?ng helper/CSS chung; gi? nguy?n id/class/h?nh vi (test 92 pass).
- [x] C?t Ch?n: layout 2 c?t, l?ch th?ng thay b?ng th? ng?y, modal `modal-x2-cut-day`, b? v?ng Th?ng K?; gi? nguy?n logic l?u/s?a/x?a/??nh m?c/s? c?/ca.
- [x] C?p nh?t events/barrel/test; build l?i index.html + assets.

# 2026-12-18 — Layout thẻ Bốc Luồng: 3 thẻ tự tính xuống hàng cuối form
- [x] `styles.css`: `#x2-blg-pool-group` → 1 cột (`grid-template-columns: 1fr`); `.x2-blg-quantity-row` (Số Xe + KL/Xe) nằm trên; `#x2-blg-pool-group .x2-pool-calc` → `repeat(3, minmax(0,1fr))` (desktop); ≤640px `1fr` (1 cột, không tràn ngang).
- [x] Build lại `styles-6eb7b3c5fc.css` + `index.html` + `sw.build.js`; test boc-luong (92), ui-mobile (24), modal-scroll (43), x2-pool (96) đều pass.
- [x] Playwright đo: 1440 → 3 thẻ cùng `top=105`, rộng 231px, dưới hàng Số Xe; 432 → 1 cột, `scrollWidth == innerWidth`.

# 2026-12-17 — Dock Home neo đáy + Lịch tháng nghỉ phép + Lịch tháng tăng ca (v595)
- [x] `.hr-dock` đổi `top:50%; translateY(-50%)` → `bottom:18px` (mobile `calc(72px + safe-area)`), Home nằm đáy cột dock.
- [x] `js/hr.js`: thay danh sách gom ngày bằng lịch tháng (tuần ISO, âm lịch ≥900px, KPI tháng, popup ngày duyệt/từ chối/xóa).
- [x] `js/hr-overtime.js` + `index.html`: toggle Danh sách/Lịch tháng tăng ca (mặc định Danh sách), popup ngày.
- [x] Bump `v595`, build lại assets, test 7 suite + ui-mobile pass.

# 2026-12-17 — Nguồn đầu vào Cắt/Xẻ/Bào/Chà (Xưởng 2) gom về x2InputPool
- [x] `js/press.js`: thêm `pressFinishedStockPool(dateISO)` (tồn thành phẩm LIVE theo kỳ Dashboard, ĐVT Tấm, bỏ Bullig).
- [x] `js/xuong2.js`: `x2InputPool('catxe'|'baocha', dateISO, excludeId)`; Ván thô chỉ từ `vanTho` (ngày ép <= ngày chọn), Thành phẩm từ Dashboard, Loại/Lỗi QC cho Xẻ thanh, `xe_thanh` cho Bào/Chà; bỏ chặn lưu vượt tồn (chỉ cảnh báo).
- [x] Cập nhật UI: optgroup/đơn vị thanh, nhãn "Thanh vào", stock bar, groupLabel; giữ export cũ `catVanXePool/PressPool/RejectPool`.
- [x] Cập nhật `tests/xuong2-cat-van.test.mjs` (72 pass) và `tests/xuong2-bao-van.test.mjs` (46 pass).

## Handoff — nguồn đầu vào Xử lý lỗi Xưởng 2
- Tác vụ: Sửa nguồn đầu vào 4 công đoạn nhỏ (Cắt ván, Xẻ thanh, Bào, Chà thùng) về 1 pool dùng chung.
- Kết quả: 2 suite đích pass (72 + 46), các suite liên quan (dashboard-pv-merge 62, xuong2-bullig 83, press-form 54, qc 99) pass.
- File đã thay đổi: `js/press.js`, `js/xuong2.js`, `tests/xuong2-cat-van.test.mjs`, `tests/xuong2-bao-van.test.mjs`.
- Lỗi còn lại: Không có lỗi test; chưa smoke trình duyệt.
- Bước tiếp theo: Smoke nhanh UI thẻ Xử lý lỗi trên trình duyệt.

# 2026-12-16 — Trung Tâm Xuất Excel hr-evaluation + fallback giờ bố trí
- [x] Thêm spec `hr-evaluation` vào nhóm hr, ẩn Văn Phòng ở bộ lọc bộ phận của báo cáo này.
- [x] `payLockScan`: fallback giờ bố trí khi chưa có giờ máy, thêm `hoursSource`/`missingDays`; báo cáo Tổng Hợp Công hiển thị Nguồn Giờ và "—" khi thiếu giờ.
- [x] Làm gọn thẻ Đánh Giá Công Nhân: nhãn kỳ, nút Xóa lọc, wrapper badge/coverage; không thêm nút xuất.
- [x] Bump PWA v584; cập nhật test report count 48, cache/version và test fallback.

# 2026-12-10 — Sửa phiếu Kho Nan Xưởng 1
- [x] Bổ sung sửa batch/legacy, prefill form và thay thế an toàn.
- [x] Bỏ nút khôi phục hiển thị, giữ hàm restore nội bộ.
- [x] Bỏ qua dòng 0/âm khi còn dòng dương.
- [x] Loại trừ phiếu cũ khỏi tồn trong quá trình sửa.
- [x] Giữ tombstone rollback và bump PWA v582.

# 2026-12-10 — Kho Nan: rollback tombstone khi commit thất bại
- [x] Xóa đơn, batch và undo batch gỡ tombstone nếu commit trả false.
- [x] Giữ toast success và backup-next behavior.
- [x] Thêm assertion rollback và bump PWA/cache v581.
- [x] Syntax check và hai suite test focused pass.

# 2026-12-10 — Storage interceptor và verify Kho Nan X1
- [x] Core interceptor ghi native localStorage đồng bộ trước, giữ quota exception, mirror IndexedDB KV bất đồng bộ.
- [x] Commit Kho Nan X1 đọc main 2 readbacks mỗi attempt, chấp nhận nếu một trong hai khớp mainRaw, chỉ throw sau 2 attempt; metadata actualLength/actualEqualsOld.
- [x] Thêm static assertions storage/X1 retry và bump PWA/cache v579.
- [x] Cập nhật pattern lỗi storage interceptor.
- [x] Chạy lại bộ ba suite sau khi sửa assertion PWA storage.

# 2026-12-09 — Handoff: batch Kho Nan Xưởng 1
- Task: Thêm form phiếu xuất/tiêu hủy nhiều dòng cho Kho Nan Xưởng 1.
- Result: Form hỗ trợ thêm/xóa dòng, fallback dữ liệu form một dòng; lưu các dòng hợp lệ thành một batch dùng chung `batchId`, gộp kiểm tra trùng mặt hàng/kích thước và chặn vượt tồn trước khi ghi.
- Files: `js/xuong2.js`, `js/events.js`, `js/state.js`, `tests/xuong1.test.mjs`; test Kho cập nhật kỳ vọng PWA v564.
- Data: Thêm lưu/khôi phục backup last-good và rollback khi commit localStorage thất bại; không sửa tests ngoài hai suite liên quan.
- Validation: Chạy `git diff --check` và `node --test tests/xuong1.test.mjs tests/kho.test.mjs` trong lượt này.
- Remaining: Chưa có kết quả validation lượt này.

# 2026-12-09 — Còn lại tại bãi thẻ Sấy Sinh X1
- Task: Đổi cột xem trước/Excel cũ từ `srcRest` sang `remaining`.
- Result: Nhãn cột là `Còn lại tại bãi (kg)`.
- Files: `js/export-xlsx.js`, `tests/xuong1.test.mjs`.
- Tests: 200 pass; Tester PASS.
- Remaining: Không đổi PWA/data.
- Approval: Viewer APPROVED.

# 2026-12-09 — Sửa giờ HC/TC Xưởng 1 và PWA v563
- [x] Thay engine gần đúng trong `sumPosHoursSplitX1` bằng `hrSplitHoursHCDate('Xưởng 1', ...)`, dedupe tuple employee/start/end/shift và export hàm.
- [x] Thêm assertion dedupe + khoảng giờ khác nhau và ngày nghỉ/lễ trong `tests/xuong1.test.mjs`.
- [x] Bump `APP_VERSION`/`CACHE_NAME` lên v563 và cập nhật assertion PWA kho/Bào Tinh/Xưởng 1.
- [x] Chạy syntax check và bộ test 3 suite yêu cầu.

## Handoff — giờ HC/TC Xưởng 1
- Tác vụ: Đồng nhất giờ thẻ Bổ và Lọc Thanh/Bó Xô Xưởng 1 với engine nhân sự theo ngày.
- Kết quả: Thay công thức gần đúng, loại trùng theo employee/start/end/shift, giữ data/schema không đổi; 3 suite pass (kho 136, xuong1 199, x2-bao-tinh 145).
- File đã thay đổi: `js/xuong2.js`, `js/state.js`, `sw.js`, `tests/xuong1.test.mjs`, `tests/kho.test.mjs`, `tests/xuong2-bao-tinh.test.mjs`, `plan.md`, `patterns/errors.md`.
- Lỗi còn lại: Không có lỗi validation trong bộ 3 suite yêu cầu.
- Bước tiếp theo: Không bắt buộc; có thể smoke PWA/cache trên trình duyệt.

# 2026-12-08 — GitHub Pages static vendor fix
- [x] Bỏ exclude `vendor/` khỏi `_config.yml`, thêm `.nojekyll`, và bump PWA v560→v561.
- [x] Cập nhật các test assertion PWA/cache hiện hành sang v561; giữ fixture release/build mismatch v560 riêng.

## Handoff — GitHub Pages static vendor fix
- Tác vụ: Cho GitHub Pages phục vụ static assets trong `vendor/` mà không lọc Jekyll và đồng bộ PWA cache.
- Kết quả: `_config.yml` không còn exclude vendor; `.nojekyll` ở root; `sw.js/js/state.js` và test PWA hiện hành dùng v561.
- File đã thay đổi: `_config.yml`, `.nojekyll`, `sw.js`, `js/state.js`, test PWA liên quan, `plan.md`, `patterns/errors.md`.
- Lỗi còn lại: Chưa chạy browser smoke trên GitHub Pages; `bamboo_data.json` không được chỉnh sửa bởi patch này.
- Bước tiếp theo: Chạy bộ test yêu cầu và xác nhận vendor assets tải đúng trên deploy.

# 2026-12-08 — Sửa 5 fixture/PWA failure còn lại
- [x] Cập nhật release metadata C1-C4 trong cloud-delta; thêm document.documentElement trong hai harness dashboard/storage.
- [x] Bump fixture PWA dashboard-pv-merge sang v560; add window listener harness for leadership and update layout 60/25/15 after rerun; leave X1 G2 unchanged without source evidence.

# 2026-12-08 — Giảm reads Firestore và giữ mismatch read-only
- [x] Test-only PWA literal cleanup v559→v560: cache names, PWA/APP_VERSION assertions, numeric cache checks.

## Handoff — test-only PWA literal cleanup
- Tác vụ: Cập nhật literal cache/PWA trong `tests/**/*.mjs`, không đổi production, data hoặc fixture mismatch.
- Kết quả: 37 test files đã cleanup; rg không còn cache/PWA literal cũ; 3/4 focused suites pass.
- File đã thay đổi: test assertions/labels và `plan.md`, `patterns/errors.md`.
- Lỗi còn lại: `storage-audit.test.mjs` fail do harness tải `dashboard.js` mà `document` chưa có, không liên quan literal cache.
- Bước tiếp: Không cần sửa production; có thể chạy suite storage audit trong môi trường DOM đầy đủ.
- [x] Bỏ callback snapshot cache khỏi xử lý; chỉ snapshot server gọi handleRemoteSnapshot.
- [x] Read-only delta-v1 đọc chỉ miền changed qua readDomainDoc, merge partial và tombstone, không readFullCloudObject.
- [x] Deduplicate read-only pull theo delta hash 30 giây; không retry read-only 2s/5s/15s.
- [x] Legacy mismatch giữ fallback readFull/assemble; thêm static assertions cache/delta/read-only.
- [x] Chạy node --check và node --test sync-conflict: 99 pass, 0 fail.

## Handoff — giảm reads Firestore read-only
- Tác vụ: Chặn snapshot cache; read-only delta chỉ tải miền changed; deduplicate read-only pull 30 giây.
- Kết quả: Syntax pass; sync-conflict 99/99 pass; normal matched sync giữ đường delta hiện hữu.
- File đã thay đổi: `js/cloud.js`, `tests/sync-conflict.test.mjs`, `plan.md`, `patterns/errors.md`.
- Lỗi còn lại: Chưa smoke Firebase/cache thực; không thay PWA/release gate/data model.

# 2026-12-08 — Safe release gate
- [x] Loại ensure tự động khỏi init/auth resolver; chỉ retry Admin có confirm duyệt release.
- [x] Thiếu settings/release read-only; build/schema/status mismatch có lý do rõ ràng.
- [x] Cập nhật focused sync assertions và chạy node check/test pass.

## Handoff safe release gate
- Tác vụ: Chuyển release approval sang hành động Admin rõ ràng, giữ read-only cho mọi mismatch.
- Kết quả: Normal init/login không viết release; confirm false không ghi; build mismatch chặn write.
- File đã thay đổi: `js/cloud.js`, `tests/sync-conflict.test.mjs`, `plan.md`, `patterns/errors.md`.
- Lỗi còn lại: Chưa browser smoke Firebase thực.
- Bước tiếp theo: Kiểm tra deploy GitHub, settings/release và retry Admin bằng tài khoản thật.

# 2026-12-08 — Triệt để nguồn Xẻ thanh theo unit/volume
- [x] Runtime: thêm `catVanDimensionsOfRef`, dùng chung cho unit/pool Ép Ván/QC và rerender đổi công đoạn.
- [x] Regression: record QC chỉ có `productName`, giữ 1250×340×18 Tấm và loại 304/270 Thanh.
- [x] Cache v558 + test cat/capacity + `git diff --check`.
- [x] Resolver ưu tiên unit trực tiếp/rate, fallback thể tích 1 thế <0.0015 m³ = Thanh / >=0.0015 m³ = Tấm.
- [x] Reject Pool bắt buộc QC `kind='van' + qtyReject>0`, chỉ nhận biến thể Tấm theo unit/rate hoặc thể tích.
- [x] Ép Ván Pool giữ guard `catVanIsTamVariant(ref)` cho cả Ván thô/Thành phẩm.
- [x] Dropdown chỉ còn remaining và giữ 3 optgroup Xẻ; stock bar 3 zone Xẻ, Cắt giữ 2 zone.
- [x] Chạy node --check, test cat van 56+, và git diff --check.

# 2026-12-08 — Hoàn tất 3 vùng nguồn Xẻ thanh
- [x] `catVanVariantUnitOf` không mặc định Tấm; chỉ xác nhận Tấm qua unit trực tiếp hoặc dòng định mức.
- [x] Pool Loại/Lỗi và Ép Ván loại ĐVT Thanh 304×14×7, 304×10×7, 270×10×7 theo unit/rate, không dùng kích thước heuristic.
- [x] Dropdown Xẻ thanh giữ 3 optgroup Ván thô / Thành phẩm / Loại/Lỗi và chỉ hiện “còn X tấm”.
- [x] Stock bar Xẻ thanh có 3 `.x2-stock-title` riêng cho từng vùng, không cộng tồn Thanh.
- [x] Cắt ván giữ 2 pool vùng Ép Ván; thêm fixture 304/270 Thanh và test copy 3 vùng.
- [x] Chạy `node --check`, focused test và `git diff --check`.

## Handoff hoàn tất nguồn Xẻ thanh
## Tác vụ
Hoàn chỉnh resolver/unit, pool, dropdown và stock bar cho 3 vùng nguồn Xẻ thanh Xưởng 2.
## Kết quả
Variant chưa xác nhận không còn được mặc định Tấm; 304/270 Thanh bị loại theo unit/rate trong cả pool Ép Ván và QC. Dropdown 3 optgroup chỉ hiển thị tồn hiện tại, stock bar tách 3 vùng và Cắt ván giữ 2 nhóm.
## File đã thay đổi
`js/xuong2.js`, `index.html`, `styles.css`, `tests/xuong2-cat-van.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke dữ liệu thật.
## Bước tiếp theo đề xuất
Kiểm tra trực quan ba dòng stock và dropdown với dữ liệu 304/270 có/không định mức Tấm.

# 2026-12-08 — Xẻ thanh: nguồn ĐVT Tấm
- [x] Xẻ thanh lấy nguồn từ thành phẩm/ván lũy kế Ép Ván và Loại/Lỗi QC, chỉ khi sản phẩm/biến thể có unit Tấm.
- [x] Loại record/biến thể unit Thanh khỏi dropdown Xẻ thanh, kể cả kích thước 1200×18×15.
- [x] Cập nhật copy index/xuong2 theo cụm 'sản phẩm đơn vị Tấm'.
- [x] Chạy node --check và test static xuong2-cat-van.

## Handoff Xẻ thanh ĐVT Tấm
## Tác vụ
Giới hạn nguồn đầu vào Xẻ thanh Xưởng 2 theo đơn vị Tấm.
## Kết quả
Dropdown Xẻ nhận thành phẩm/ván lũy kế Ép Ván và Loại/Lỗi QC chỉ khi unit Tấm; record/biến thể unit Thanh bị loại. Copy đã đổi sang 'sản phẩm đơn vị Tấm'; không đổi data model/cache.
## File đã thay đổi
`js/xuong2.js`, `index.html`, `tests/xuong2-cat-van.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke.
## Bước tiếp theo đề xuất
Kiểm tra trực quan dropdown Xẻ thanh với dữ liệu thật có record unit Thanh/Tấm.

# 2026-12-07 — X1 ticket editor / aggregate preview
- [x] Thay ma trận dài bằng editor ticket bên trái (45%) và preview gộp bên phải (55%); giữ nguồn/ngày compact.
- [x] Thêm nhiều ticket, chọn chiều dài/bản rộng, class order gọn và ẩn Cắt đầu/Bánh tẻ bằng nút mắt.
- [x] Lưu `entryTickets` tùy chọn; đọc fallback `matrixRows`/`lengthRows`; tổ hợp lặp cộng dồn.
- [x] Thêm delegated event và regression focused; không bump cache/PWA.

## Handoff X1 ticket editor
## Tác vụ
Đổi UI Lọc Thanh/Bó Xô sang nhập theo ticket và ma trận preview tổng hợp.
## Kết quả
Editor/preview chia 45:55; ticket giữ dữ liệu theo chiều dài+bản rộng+class, các tổ hợp trùng cộng dồn; vẫn đọc legacy và giữ submit hiện tại.
## File đã thay đổi
`index.html`, `js/xuong2.js`, `js/events.js`, `styles.css`, `tests/xuong1-bo-lengths.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke.
## Bước tiếp theo đề xuất
Kiểm tra trực quan desktop/mobile, chỉnh ticket, chuyển phiếu và lưu/sửa dữ liệu legacy.
## Ghi chú
`_shared-rules.md` và `handoff-template.md` không tồn tại; SQL todo session database không có interface trong toolset.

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

# 2026-12-07 — Xưởng 2 Xử lý lỗi / nguồn / lịch sử
- [x] Gom Công đoạn chung duy nhất vào vùng 1 Nhập Liệu, giữ hidden compatibility cho Cắt/Xẻ/Bào/Chà.
- [x] Bỏ bộ lọc cặp tuần ở Cắt ván/Bào/Chà; Xẻ thanh dùng nguồn qtyReject của lượt QC Kiểm Ván.
- [x] Đổi lịch sử Bó Thanh Tóp sang bảng chuyên nghiệp, responsive desktop/mobile.
- [x] Cập nhật regression Cắt/Xẻ/Bào/Chà và static top-history.
- [ ] Smoke trình duyệt trực quan desktop/mobile.

## Handoff Xưởng 2
## Tác vụ
Hoàn thiện UI thẻ Xử lý lỗi, nguồn dữ liệu Xẻ thanh và lịch sử Bó Thanh Tóp.
## Kết quả
Trường Công đoạn chỉ hiển thị một lần trong vùng 1 Nhập liệu chung; Cắt/Bào/Chà dùng nguồn tồn lũy kế không cặp tuần; Xẻ thanh dùng ván Loại/Lỗi từ QC Kiểm Ván; lịch sử Bó Tóp hiện bảng chuyên nghiệp có cột rõ ràng và chuyển dạng responsive trên mobile.
## File đã thay đổi
`index.html`, `styles.css`, `js/xuong2.js`, `tests/xuong2-cat-van.test.mjs`, `tests/xuong2-bao-van.test.mjs`, `tests/kho.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke trực quan.
## Bước tiếp theo đề xuất
Mở thẻ Xử lý lỗi trên desktop/mobile, kiểm tra chuyển Công đoạn, nguồn Xẻ thanh QC Loại/Lỗi và cuộn/bố cục bảng lịch sử Bó Thanh Tóp.
# 2026-12-07 — Xưởng 2: khối Công đoạn trong từng form
- [x] Chuyển đúng cùng một `#x2-xl-kind` vào hàng Ngày > Công đoạn của Cắt/Xẻ, Bào/Chà, Bó Thanh Tóp.
- [x] Bỏ nút Thêm Cắt/Bào; giữ nút Thêm Lô Bó.
- [x] Render lịch sử Bó Thanh Tóp bằng `.x2-day-card/.x2-day-head/.x2-day-table`.
- [x] Cập nhật static tests, chạy syntax/focused/gdiff và ghi handoff.

## Handoff Xưởng 2 — Công đoạn trong form
### Tác vụ
Đưa field Công đoạn vào đúng từng form Cắt/Xẻ, Bào/Chà, Bó Thanh Tóp và đổi lịch sử Bó Tóp sang thẻ ngày chuẩn.
### Kết quả
Một element `#x2-xl-kind` duy nhất được di chuyển DOM theo công đoạn; bỏ nút Thêm Cắt/Bào; giữ nút Thêm Lô Bó; lịch sử Bó Tóp gom theo ngày, hiển thị người làm, giờ HC/TC, công suất thực thanh/h, tổng lô/thanh và bảng lô.
### File đã thay đổi
`index.html`, `js/xuong2.js`, `styles.css`, `tests/xuong2-cat-van.test.mjs`, `tests/xuong2-bao-van.test.mjs`, `tests/kho.test.mjs`, `patterns/errors.md`, `plan.md`.
### Lỗi còn lại
Suite `kho.test.mjs` còn 2 assertion PWA cache v533/v551 chỉ do không bump cache theo yêu cầu — 138/140 pass. Không có scope approval về cache.
### Bước tiếp theo đề xuất
Browser smoke chuyển Cắt → Xẻ → Bào → Chà → Bó Tóp và kiểm tra field Công đoạn không trùng/không rơi khỏi form trên desktop/mobile.

# Handoff kiểm tra Lọc Ống — 2026-12-07
## Tác vụ
Kiểm tra thay đổi theo 4 điều kiện; không sửa production/test code.
## Kết quả
DOM đã có Sót Mắt trước Ống Đạt; logic nhập/tính/clamp hiện đúng. xuong1.test.mjs: 191 pass/5 fail; fail PWA/nav/legacy không liên quan. x2-form-keep-selection.test.mjs: 48 pass/1 fail; fail PWA cache. Bug src change làm Ống Đạt không đồng bộ.
## File đã thay đổi
Không đổi code. Cập nhật patterns/errors.md, plan.md.
## Lỗi còn lại
js/events.js src change không gọi updateLocOongOk; mức trung bình.
## Bước tiếp theo đề xuất
Sau src sync gọi cập nhật Ống Đạt; rerun hai suite focused.

# 2026-12-07 — Bố trí form Lọc Ống Xưởng 1
- [x] Đưa Ngày Lọc lên hàng 1 trước Lượt Bốc (nguồn).
- [x] Đưa ba ô KL và Ghi Chú về hàng 2 theo thứ tự KL Đem Lọc, Sót Mắt, Ống Đạt, Ghi Chú.
- [x] Thêm CSS scoped `#x1-loc-ong-card`, desktop và mobile; không sửa công đoạn khác hoặc JS lưu/xuất.
- [x] Cập nhật C10 static để kiểm tra thứ tự DOM và grid scoped.
- [x] Chạy `node --check js/events.js`, `node --check tests/xuong1.test.mjs`, `git diff --check`.

## Handoff bố trí Lọc Ống
### Tác vụ
Sắp lại markup form Lọc Ống thành 2 hàng và CSS responsive scoped.
### Kết quả
Hàng 1 Ngày Lọc cố định 155px và nguồn chiếm phần còn lại; hàng 2 ba ô KL cố định 160px và Ghi Chú chiếm phần còn lại. Mobile chia hai cột, Ghi Chú full-width và hàng Ngày/Nguồn stack dưới 420px.
### File đã thay đổi
`index.html`, `styles.css`, `tests/xuong1.test.mjs`, `plan.md`, `patterns/errors.md`.
### Lỗi còn lại
Suite Xưởng 1 đạt C10 PASS; còn 5 assertion PWA/nav/legacy đã tồn tại không thuộc thay đổi layout.
### Bước tiếp theo đề xuất
Browser smoke form tại desktop và mobile; không cần đổi JS/lưu/xuất.

# 2026-12-08 — Đồng bộ công đoạn Cắt/Xẻ và ngưỡng unit 304/270
- [x] `catVanVariantUnitOf` tính dims/volume trước direct/rate; volume <0.0015 m³ luôn trả Thanh.
- [x] Thêm `catVanActiveKindOf`, ưu tiên `#x2-xl-kind` xe/cat và fallback `#x2-cv-kind`, dùng trong pool/render/sync.
- [x] `switchX2XuLyLoiTab` luôn set hidden kind và rerender source/stock.
- [x] Cập nhật test direct Tấm+304 thành Thanh, thêm static helper/switch và bump cache v559.
- [x] Chạy node check, cat test, capacity test, git diff check.

## Handoff
## Tác vụ
Đồng bộ helper công đoạn Cắt/Xẻ, sửa phân loại kích thước nhỏ và bump PWA.
## Kết quả
`catVanVariantUnitOf` kiểm tra volume trước unit/rate; 304/270 nhỏ luôn Thanh. Mọi pool/render/sync dùng common kind helper; switch đồng bộ hidden kind và rerender source/stock. Cache v559.
## File đã thay đổi
`js/xuong2.js`, `js/state.js`, `sw.js`, `tests/xuong2-cat-van.test.mjs`, `tests/capacity.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke dữ liệu thật.
## Bước tiếp theo đề xuất
Kiểm tra trực quan tab chung Cắt/Xẻ và dropdown/stock bar trên dữ liệu 304/270.

# 2026-12-08 — Ca làm việc Xưởng 2 / Ép Ván
- [x] `shiftOptionsHtml` chỉ còn 2 option chuẩn: index 0 Ca ngày, index 1 Ca đêm; không tạo empty option.
- [x] `syncX2ShiftField` mặc định 0 cho form mới và nạp `shiftIdx` khi sửa; record cũ thiếu ca mặc định Ca ngày.
- [x] Thêm ô ca cho Ép Ván, Cắt Chọn, Bốc Luồng, Bào Tinh, Bào Ván, Cắt Ván, Bullig và Bó Thanh Tóp; giữ kho/launcher không có record.
- [ ] Kiểm tra suite shift-split sau khi cập nhật fixture legacy; lần chạy gần nhất còn 1 assertion J6 số công suất do fixture cũ.

# 2026-12-08 — Selector ca trên bảng bố trí HR
- [x] Thêm state/view `hrBoardShiftMode` và helper resolve/filter/render selector cho ca làm việc.
- [x] Delegate control trong hàng tab, CSS scoped responsive, export/hook hnmOpenBoard theo shiftIdx.
- [x] Cập nhật focused HR board test không đổi dữ liệu assignment/PWA/cache.
- [x] Chạy node --check, node --test tests/hr-board.test.mjs, git diff --check.

## Handoff selector ca bảng bố trí HR
one shared button, toggles Ca ngày -> Ca đêm -> Cả hai, no per-card or 4-button segmented control, and default auto.
## File đã thay đổi
`js/state.js`, `js/hr.js`, `js/events.js`, `styles.css`, `tests/hr-board.test.mjs`, `plan.md`, `patterns/errors.md`.
## Lỗi còn lại
Chưa chạy browser smoke selector trên viewport thật.
## Bước tiếp theo đề xuất
Kiểm tra responsive hàng tab/control và chuyển ca trong giờ thực tế/ngoài giờ.

# 2026-12-08 — Guard tài khoản trong release mismatch
- [x] `mergeRemoteReadOnly` bỏ qua users: snapshot HR có thể đọc nhưng không xóa/sửa danh sách tài khoản local.
- [x] Tài khoản local giữ nguyên trong nhánh merge read-only; không chạm user records trong `js/cloud.js`.
- [x] J7A/J7I pass; các failure còn lại trong sync suite là PWA/cache cũ v533/v551, không phải xóa tài khoản.

# 2026-12-08 — Sửa login/quota Firebase
- [x] Email @ luôn dùng Firebase Auth SDK độc lập với isFirebaseOnline/fbEnabled.
- [x] SDK/ready thiếu báo toast cụ thể và không rơi local fallback cho email.
- [x] Thêm map quota/resource/permission tiếng Việt.
- [x] Catch resolveFirebaseRole ánh xạ quota/resource/permission; permission giữ owner hint.
- [x] Thêm static assertions và chạy syntax/focused tests.

# 2026-12-08 — X1 fixture/logic remaining fixes
- [x] Đổi remaining Bổ cho Lọc Thanh theo lot done/potential/link edit
- [x] Cập nhật C10/G2 fixture và giữ H12/H13 expectations

## Handoff — X1 remaining fixture/logic fixes
- Tác vụ: Sửa remaining nguồn Lọc Thanh theo lot done/potential và fixture C10/G2.
- Kết quả: `node --check` pass; `node tests/xuong1.test.mjs` đạt 196 PASS / 0 FAIL. H13 locThanh chip vẫn `Tồn 5 kg`, không cần block.
- File đã thay đổi: `js/xuong2.js`, `tests/xuong1.test.mjs`, `plan.md`.
- Lỗi còn lại: Không có.
- Bước tiếp theo đề xuất: Browser smoke chỉnh/sửa/đóng lô thực tế cho Lọc Thanh nếu cần.

# 2026-12-08 — Handoff Tóp/Loại hẳn & Kho xử lý lỗi X2
- Yêu cầu đã làm: Cập nhật documentation cho fallback Tóp/Loại hẳn theo kích thước thô đầu vào, gom `qtyOther` vào `nan_loai_han`, loại `top_other` khỏi Kho, ẩn reason/approver cho `xu_ly` và hit m3.
- File chính: `index.html`, `js/xuong2.js`, `js/utils.js`, `sw.js`, `js/state.js`, `tests`.
- Kết quả: Tests 145/145; `git diff --check` pass.
- PWA: Cache/APP_VERSION v562.
- Dữ liệu: `bamboo_data.json` remains preexisting modified and untouched.
- Lỗi còn lại: Chưa chạy browser smoke.

# 2026-12-09 � Adversarial handoff: Xu?ng 1 B? date suggestion
## Handoff
- T�c v?: R� x1BoSourceGroups/x1ChainSyncLinked v� tests/xuong1.test.mjs H9b.
- K?t qu?: H9b PASS; suite 195 PASS / 2 FAIL. Hai failure c�n l?i l� assertion PWA/cache stale v561 trong khi source v562, kh�ng thu?c patch H9b.
- File d� thay d?i: Kh�ng s?a production/test code; ch? ghi pattern/plan theo quy tr�nh handoff.
- L?i c�n l?i: Ng�y Cat M?t malformed c� th? �p d?ng thay loc fallback; d?i sang ngu?n thi?u ng�y kh�ng x�a ng�y cu trong add mode.
- Bu?c ti?p theo d? xu?t: Validate/sort ISO date, x? l� clear date cho add mode; ch?y l?i H9b v� suite sau khi batch PWA du?c quy?t d?nh ri�ng.
# 2026-12-09 — Excel Sấy Sinh dùng tồn lô chờ Bốc
- [x] Đổi cột Sấy Sinh `'Còn Lại Nguồn (kg)'` thành `'Còn lại tại bãi (kg)'` và lấy giá trị `d.remaining`.
- [x] Thêm assertion focused runtime/static trong `tests/xuong1.test.mjs`; giữ `srcRest` cho các công đoạn khác.

# 2026-12-09 � Ep Van per-shift targeted validation
- [x]
ode --check js/press.js: pass, no syntax output.
- [x]
ode --test tests/press-form.test.mjs: 54 pass, 0 fail.
- [ ]
ode --test tests/x2-ep-van.test.mjs: 143 pass, 2 fail, both stale PWA v561 assertions against v563.
- [x] Verified legacy shiftIdx, per-shift qty/capacity/efficiency assertions, compact CSS/markup guards, and worker-name secondary rendering by diff/source/test review.

## Handoff � Ep Van targeted validation
- T�c v?: Adversarial targeted validation after Ep Van per-shift and compact-history changes.
- K?t qu?: Press syntax and form suite pass; Ep Van logic assertions pass, but 2 stale PWA cache literals make x2 suite fail.
- File d� thay d?i: patterns/errors.md, plan.md; no production or test code changed.
- L?i c�n l?i: 	ests/x2-ep-van.test.mjs v561 expectations must be bumped to v563.
- Bu?c ti?p theo d? xu?t: Update only the two test literals, rerun the targeted suite, and leave production code unchanged.

# 2026-12-09 — UI smoke/record PASS sai trạng thái PWA v569
- [x] Ghi nhận UI PASS sớm khi width/length chips chưa xuất hiện.
- [x] Khắc phục hướng broad category; root state/init và stale matrix rendering được đưa vào kiểm tra cùng logic chip.
- [x] Khởi tạo chip mặc định trong init và dùng smoke Playwright strict desktop/mobile, có đối chiếu screenshot/DOM.
- [x] PWA v569; Xuong1 210/210; Kho 136/136; strict desktop/mobile pass.
- [x] Không thay source/test; quy tắc: lỗi UI rõ ràng từ screenshot được implement trực tiếp, không hỏi; chỉ hỏi khi scope/business/data model unclear hoặc approval required.

# 2026-12-17 — Đợt 2 giao diện tab Nhân sự (dock dọc phải 6 nhóm + bỏ khung tre)
- [x] Dock dọc bên phải: 6 nhóm (Tổng quan · Hồ sơ & Vị trí · Bố trí · Chấm công · Nghỉ & Tăng ca · Lương), panel trượt ra bên trái dock, badge chờ duyệt/chốt công.
- [x] Bỏ khung tre trang trí (border-image --khung-tre-svg, pseudo thân/lá tre); nền trung tính sạch + biến --hr-bg-image (none) để chèn ảnh ván tre sau.
- [x] Bump APP_VERSION/CACHE_NAME v591 → v592; build lại assets/styles/sw.build.js.
- Files: index.html, styles.css, js/hr.js, tests/hr-dock.test.mjs, js/state.js, sw.js (+ build outputs).
- Validation: 6 suite HR pass, ui-mobile 24 PASS, build OK.
- Remaining: chưa smoke trình duyệt thật; panel mobile icon-only ở ≤640px.

# 2026-12-18 ? Pha 4 code s?ch/t?i ?u tab C?ng ?o?n SX
- [x] Build l?i artifacts; x?c nh?n index.html tr? t?i styles-f4848bbef8.css c? .stage-u-header-bar (flex/space-between/padding 14px 18px).
- [x] X?a h?m ch?t groupKindQty; b? 423 export kh?ng ai import/kh?ng trong barrel (gi? export d?ng b?i tests/barrel).
- [x] Helper d?ng chung trong js/xuong2/core.js: x2LiveWorkerInfo, x2GroupByDate, x2SortByDateDesc, x2DayWorkerBlock, x2HoursHcTcHtml, x2DayWorkersMainMore, x2BuildKhoBatch; ?p d?ng cho 6 module b?o c?o, batch kho/batch-modals, th? ng?y b?o v?n/c?t v?n/b?o th?/b? ?ng.
- [x] B? qua: gom localStorage get/set (m?u kh?c nhau), logic form xuong1-loc-thanh-form/xuong1 (kh?c nghi?p v?), day-card bao-van/cat-van (kh?c markup/c?t).
- Validation: node --check 21 file OK; 38 suite ??t (3 fail s?n: than-hoa DROPDOWN/R11, x2-zone3 C4, sync-hardening F12); smoke.mjs OK; build exit 0.
- Handoff: Pha 4 ho?n t?t; kh?ng c? l?i m?i; r?i ro c?n l?i: export b? b? c? th? d?ng b?i code ngo?i repo (kh?ng c? trong repo).
