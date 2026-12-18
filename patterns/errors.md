# Sửa file tiếng Việt bằng PowerShell Get-Content/Set-Content làm hỏng UTF-8
- **Mô tả lỗi:** Chạy `Get-Content ... -Raw` rồi `Set-Content` (Windows PowerShell 5.1) làm toàn bộ ký tự tiếng Việt trong file test thành `?`/mojibake.
- **Vị trí:** `tests/xuong2-cat-van.test.mjs` (đã khôi phục bằng `git checkout` và sửa lại bằng edit tool).
- **Nguyên nhân:** PowerShell 5.1 đọc/ghi mặc định theo ANSI/UTF-8 không khớp, không giữ BOM.
- **Cách sửa:** Chỉ sửa file UTF-8 bằng công cụ edit; nếu cần script Node thì dùng `fs.readFileSync(..., 'utf8')` / `writeFileSync(..., 'utf8')`.
- **Retrospective:** Không dùng `Get-Content/Set-Content` để sửa nội dung file có tiếng Việt; kiểm tra lại encoding sau mỗi lần ghi.

# Kho Nan Xưởng 1 — sửa phiếu thay thế và dòng số 0
- **Mô tả lỗi:** Batch/legacy không có luồng sửa; lưu đè sai có thể cộng trùng tồn, còn dòng 0/âm bị coi là lỗi dù phiếu ma trận có ô trống.
- **Vị trí:** `js/xuong2.js` `x1KhoSaveExport`, `x1KhoEditExportBatch`, `x1KhoEditExport`, `x1WarehouseStockSummary`; `js/events.js` delegation.
- **Nguyên nhân:** Chưa có edit identifiers trong form, chưa loại phiếu cũ khỏi preview, và validate từng dòng dương bằng lỗi cứng thay vì bỏ qua ô 0/âm.
- **Cách sửa:** Prefill form với editBatchId/editId; tính tồn loại trừ phiếu cũ; thay thế bằng danh sách mới, giữ ID/batchId khớp, đánh tombstone chỉ record bị xóa và gỡ tombstone sau commit thành công/rollback; xóa nút restore hiển thị.
- **Retrospective:** Mọi replacement phải track old-IDs bị remove và untrack replacement IDs; zero-row chỉ được bỏ khi đã có ít nhất một dòng dương.

# Kho Nan Xưởng 1 — readback main không retry hoặc che dữ liệu

## Kho Nan Xưởng 1 — rollback tombstone sau commit xóa thất bại
- **Mô tả lỗi:** Tombstone được đánh dấu trước commit xóa/hoàn tác, nhưng commit thất bại vẫn để tombstone tồn tại dù record vẫn còn.
- **Vị trí:** `js/xuong2.js` các hàm `x1KhoDeleteExport`, `x1KhoDeleteExportBatch`, `x1KhoUndoExportBatch`.
- **Nguyên nhân:** Luồng chỉ kiểm tra kết quả commit để hiện toast, không gỡ tombstone khi commit trả về false.
- **Cách sửa:** Sau khi track ids, nếu `x1KhoCommitExportState(next)` false thì `untrackDeleted('x1KhoExports', ids)` ngay lập tức; commit thành công vẫn giữ toast và backup-main behavior.
- **Retrospective:** Mọi trackDeleted được đặt trước write phải có rollback rõ ràng trên nhánh commit false; guard bằng static assertion trong `tests/xuong1.test.mjs`.
- **Mô tả lỗi:** Verify main chỉ đọc một lần bằng `localStorage.getItem`; mismatch không tự ghi lại và lỗi trước đây chỉ báo chuỗi chung.
- **Vị trí:** `js/xuong2.js` `x1KhoCommitExportState`; assertion `tests/xuong1.test.mjs` K24D.
- **Nguyên nhân:** Thiếu helper verify bắt lỗi đọc và thiếu vòng retry có giới hạn sau mismatch; catch rollback không cung cấp metadata mismatch an toàn.
- **Cách sửa:** Giữ raw main cũ, viết bằng `safeSetItemWithRecovery`, đọc/verify 2 lần liên tiếp, retry write tối đa 1 lần khi mismatch; báo độ dài actual và so sánh với raw cũ thay vì nội dung snapshot.
- **Retrospective:** Helper write giữ responsibility retry riêng; mismatch readback có vòng retry ngoài helper và luôn rollback/restore raw cũ nếu hai lần verify vẫn khác.

# Kho Nan Xưởng 1 — backup không được chặn commit chính
- **Mô tả lỗi:** Commit Kho Nan từng viết backup trước rồi coi lỗi backup là lỗi toàn bộ giao dịch.
- **Vị trí:** `js/xuong2.js` `x1KhoCommitExportState`; assertion `tests/xuong1.test.mjs` K24D.
- **Nguyên nhân:** Luồng cũ gom ghi backup và ghi main trong cùng `try/catch`, nên `throw` backup làm rollback cả commit main.
- **Cách sửa:** Ghi/verify main bắt buộc trước; chỉ ghi/verify backup trong `try/catch` best-effort sau main, warning có message/name và không đổi kết quả commit. Giữ rollback state và cả hai raw key trong catch main.
- **Retrospective:** Khi một khóa là redundancy và khóa chính là source-of-truth, tách rõ mandatory vs best-effort trước khi viết; test static guard thứ tự catch và rollback main.

# Kho Nan Xưởng 1 — phiếu batch nhiều dòng
- **Mô tả lỗi:** Phiếu xuất/tiêu hủy Kho Nan Xưởng 1 chỉ xử lý một dòng, nên nhiều mặt hàng phải lưu riêng và kiểm tra tồn riêng; lưu lỗi có thể làm state và localStorage lệch nhau.
- **Vị trí:** `js/xuong2.js` form/lưu phiếu và tồn kho X1; `js/events.js` đồng bộ dòng; `js/state.js` khóa lưu; `tests/xuong1.test.mjs`.
- **Nguyên nhân:** Luồng giao dịch cũ chỉ đọc các trường đơn; chưa chuẩn hóa danh sách dòng, kiểm tra tổng theo vật tư/kích thước trước khi ghi batch, hoặc bảo vệ commit trước lỗi ghi cục bộ.
- **Cách sửa:** Chuẩn hóa form legacy thành một dòng; thêm/xóa dòng và tính tổng; kiểm tra tồn gộp theo vật tư/kích thước trước khi lưu cùng `batchId`; lưu backup last-good và khôi phục/rollback khi dữ liệu hỏng hoặc commit thất bại.
- **Retrospective:** Kiểm tra nhiều dòng trùng khóa để bảo đảm cộng tồn và chặn vượt tổng, đồng thời test backup/restore/rollback; chỉ bump và cập nhật literal PWA cùng đợt thay đổi có liên quan.

- **Mô tả lỗi:** Firestore đọc thừa khi listener nhận snapshot cache và nhánh mismatch đọc toàn bộ cloud object cho mọi delta snapshot.
- **Vị trí:** `js/cloud.js` setupFirestoreSync, handleRemoteSnapshot, pullDeltaSnapshot và `pullReadOnlySnapshot`; assertion trong `tests/sync-conflict.test.mjs`.
- **Nguyên nhân:** `onSnapshot` gọi xử lý cả snapshot cache/lúc offline, còn read-only mismatch dùng `readFullCloudObject` thay vì đọc các miền thay đổi theo `__dh`.
- **Cách sửa:** Bỏ return cache trước khi gọi handle; với mismatch delta-v1 tính `remoteH/localH/changed`, đọc `readDomainDoc(k)` chỉ cho changed, merge partial+tombstone và cache pull theo hash 30 giây; legacy vẫn fallback readFull/assemble.
- **Retrospective:** Giữ thử lại chỉ trong matched normal delta; read-only mismatch không markSynced/clearPending/write và không vòng retry 2s/5s/15s.

- **Mô tả lỗi:** Fixture leadership/storage thiếu phần tử DOM top-level mà module dashboard truy cập; layout dashboard test còn giữ tỷ lệ 76/24 trong khi source dùng 60/25/15.
- **Vị trí:** `tests/leadership-dashboard.test.mjs`, `tests/storage-audit.test.mjs`, `tests/dashboard-pv-merge.test.mjs`; `js/dashboard.js` top-level dùng `document.documentElement.dataset` và `window.addEventListener`.
- **Nguyên nhân:** Harness test chỉ stub addEventListener/document tối thiểu, không tạo `documentElement.dataset` hoặc window resize/scroll listener; assertion layout phản ánh thiết kế cũ.
- **Cách sửa:** Thêm `document.documentElement = { dataset:{} }`, window add/remove listener vào fixture leadership/storage theo phạm vi cần thiết; đổi assertion PWA/layout sang v560 và 60/25/15; không sửa production.
- **Retrospective:** Với module import top-level, bổ sung toàn bộ DOM APIs được module truy cập ngay khi nạp, sau đó chạy focused suite; giữ assertion nav X1 60/25/15 và G2 không đổi nếu source không khớp.

# Xẻ thanh: fixture runtime chỉ có productName hoặc bỏ sizeKey

- **Mô tả lỗi:** QC Loại/Lỗi có thể có kích thước chỉ trong `productName` hoặc chỉ trong định mức; pool Xẻ chỉ đọc `sizeDims/sizeKey/outSizeKey/fpDim`, nên record hợp lệ bị bỏ hoặc kích thước 304/270 được suy sai.
- **Vị trí:** `js/xuong2.js` helper/pool Cắt-Xẻ và fixture `tests/xuong2-cat-van.test.mjs`.
- **Nguyên nhân:** Không có resolver kích thước thống nhất theo object và `materialRates`; mỗi pool tự parse một tập field riêng, helper unit cũng không dùng cùng nguồn dims.
- **Cách sửa:** Thêm `catVanDimensionsOfRef` đọc `sizeDims/dims/sizeKey/outSizeKey/fpDim/productName/name` và khớp `materialRates` theo `productId/rateId/size`; dùng helper cho resolver ĐVT, pool QC và pool Ép Ván; rerender source/stock/calc khi đổi Cắt/Xẻ.
- **Retrospective:** Với dữ liệu Xẻ thanh, guard ĐVT và kích thước phải đi qua cùng resolver; test runtime gồm record QC không có `sizeKey` nhưng có `productName`, đồng thời xác nhận 304/270 Thanh không đi vào pool.

# Xẻ thanh nhận sai nguồn khi chỉ lọc kích thước

- **Mô tả lỗi:** Dropdown Xẻ thanh có thể nhận kích thước/record đang thuộc đơn vị Thanh, và copy còn gọi nguồn đầu vào bằng ván.
- **Vị trí:** `js/xuong2.js` pool `catVanXeRejectPool`/`catVanInputPool`; `index.html` form Đầu vào; `tests/xuong2-cat-van.test.mjs`.
- **Nguyên nhân:** Luồng Xẻ trước đây chủ yếu dựa vào `qtyReject` và kích thước QC, chưa kiểm tra unit Tấm của sản phẩm/biến thể; pool Ép Ván chưa được hợp nhất cho nguồn Xẻ.
- **Cách sửa:** Thêm resolver đơn vị theo record/định mức, tạo pool Ép Ván Tấm và pool Loại/Lỗi Tấm, gộp hai pool cho dropdown Xẻ, loại rõ record/định mức unit Thanh; cập nhật copy index và static fixture.
- **Retrospective:** Khi nguồn đầu vào phụ thuộc ĐVT, guard theo unit từ record/định mức trước khi dùng kích thước; giữ data model/cache không đổi và test riêng fixture 1200×18×15 unit Thanh.

﻿- **Mô tả lỗi:** 12 bounded HR suites còn báo cloud snapshot false, cảnh báo board sai người đi làm có đơn, và nhiều static assertion do fixture mojibake.
- **Vị trí:** `js/hr.js` attStatusOf; các test HR timesheet/attendance/posneeds/board/overtime/payroll/CI/checkin/dock/map và shift suites.
- **Nguyên nhân:** Test cloud gọi `applyFireSnapshot` khi release metadata chưa được xác thực; `attStatusOf` ưu tiên đơn nghỉ trước attendance work, nên nhân viên đi làm dù có đơn bị xem là nghỉ phép; một nhóm fixture/test giữ chuỗi UTF-8 sai mã hóa và fixture checkin tăng ca dùng giờ kết thúc cố định không theo plannedMin.
- **Cách sửa:** Thêm release metadata approved trong fixture cloud; đổi attStatusOf để attendance work/absent thắng đơn nghỉ approved khi bản ghi chấm tay có trạng thái rõ; sửa stale fixture checkin để end theo plannedMin; repair UTF-8 chỉ trong các test fixture liên quan và giữ implementation business logic.
- **Retrospective:** Với suite static hoặc cloud, xác nhận trước release gate, cache slice, và encoding fixture trước khi thay engine; ưu tiên sửa fixture khi source/DOM đã đúng. 12 suite được rerun individually, toàn bộ pass.

# HR overtime rest-day effective minutes

- **Mô tả lỗi:** Các suite boot/login/modal/storage/mobile còn báo fail dù implementation và markup/CSS đã đúng.
- **Vị trí:** `js/auth.js`; các fixture assertion trong `tests/boot-lazy-load.test.mjs`, `tests/storage-audit.test.mjs`, `tests/modal-scroll.test.mjs`, `tests/ui-mobile.test.mjs`.
- **Nguyên nhân:** Một số assertion giữ chuỗi mô tả/ký hiệu cũ dạng mojibake, trong khi mã nguồn/DOM dùng UTF-8 sạch; login gate còn gán cờ bằng ternary thay chuỗi test cố định.
- **Cách sửa:** Cập nhật trực tiếp `loginGateWasOn = gate` trong auth; chuẩn hóa chỉ các assertion Unicode/PWA liên quan; không sửa markup/CSS/storage/data đã khớp nguồn.
- **Retrospective:** Khi static assertion fail trong vùng source đúng, so exact fixture với UTF-8/DOM thực tế trước khi thay implementation; quét chỉ các failure đã xác nhận.

- **Mô tả lỗi:** Đổi giờ QC sang bố trí nhân sự nhưng giữ source giờ từ QC final, khiến giờ cột QC không khớp nhân sự/ca thực tế.
- **Vị trí:** `js/capacity.js` hàm `capQcHoursValues`.
- **Nguyên nhân:** Bản cũ lặp record QC final và cộng `qcFinalDayHoursOf`, không phải giờ nhân sự theo effective range.
- **Cách sửa:** Lặp effective range, lọc `hrAssignmentsOf(date)` theo QC, dedupe employee/start/end/shift, nối end bằng `hrAssignmentScheduleOf`, cộng phút HC/TC qua `hrSplitHoursHCDate` rồi đổi sang giờ. Giữ `qcFinalDayHoursOf` chỉ trong `capQcKindRowsForPeriod`.
- **Retrospective:** Tách riêng nguồn giờ nhân lực khỏi nguồn hiệu suất QC; kiểm tra bằng source assertion và fixture dedupe.

﻿- **Mô tả lỗi:** Giờ HC/TC của thẻ Bổ và Lọc Thanh/Bó Xô Xưởng 1 dùng công thức gần đúng theo giờ ăn trưa thay vì engine `hrSplitHoursHCDate`, và bản ghi bố trí trùng có thể cộng đôi.
- **Vị trí:** `js/xuong2.js` hàm `sumPosHoursSplitX1`; export block; assertion focused trong `tests/xuong1.test.mjs`.
- **Nguyên nhân:** Hàm tự trừ trùng khoảng 11:30–13:00 và phân HC/TC theo `start >= 13:00`/`shiftIdx`, không xét cấu hình ca theo ngày, mốc chuyển ca hoặc lịch nghỉ/lễ; không dedupe tuple assignment.
- **Cách sửa:** Với mọi assignment hợp lệ, gọi `hrSplitHoursHCDate('Xưởng 1', dateVal, a.start, a.end, a.shiftIdx||0)`, dedupe theo `employeeId/start/end/shift`, export hàm để test, thêm fixture trùng và nghỉ/lễ; bump PWA/cache v563 và cập nhật assertion PWA liên quan.
- **Retrospective:** Giờ nhân sự của thẻ X1 phải đi qua cùng engine HC/TC như các thẻ nhân sự khác; test dedupe và lịch nghỉ/lễ đi kèm export public.

- **Mô tả lỗi:** Chế độ đóng băng đồng bộ có thể vô tình khởi tạo listener/ghi cũ hoặc merge ghi đè HR local.
- **Vị trí:** `firebase-config.js`, `js/cloud.js`, `js/hr.js`.
- **Nguyên nhân:** Freeze chỉ chặn một số hàm ghi/đồng bộ, trong khi init Firebase và merge snapshot vẫn có thể đi vào nhánh listener hoặc repo destructive.
- **Cách sửa:** Firebase SDK được khởi tạo đọc-only dù freeze; `initFirebase` dưới freeze chỉ tạo `fbDb` và không listener/auth/init network; thêm snapshot đọc HR, merge preserve-local-first, và persistence recovery chỉ chạy khi freeze đã được xóa rõ ràng với `dropMissing:false`.
- **Retrospective:** Với recovery staged, tách cứng read-only snapshot/merge khỏi persistence/push; test static guard export, freeze, same-ID, no persist/mark synced/dropMissing và PWA v519.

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

- **Mô tả lỗi:** Trạng thái đồng bộ hiển thị chuỗi sai mã hóa, khiến banner, toast và nội dung đồng bộ hiển thị sai ký tự trong Playwright 1440×900.
- **Vị trí:** DOM `#sync-status-text` và chuỗi runtime trong `js/cloud.js`; xác nhận qua Playwright reload với phiên quản trị hiện có.
- **Nguyên nhân:** Chuỗi runtime hoặc dữ liệu nguồn vẫn chứa byte không hợp lệ hoặc bị giải mã bằng encoding sai, tạo marker mojibake tại nhánh trạng thái chờ đẩy lên mây.
- **Cách sửa:** Chuẩn hóa mã nguồn và dữ liệu runtime sang Unicode UTF-8 sạch cho chuỗi đồng bộ đang chờ, kiểm tra lại `#sync-status-text` và banner sau reload/sync, và không viết chuỗi bằng encoding legacy.
- **Retrospective:** Khi kiểm tra mojibake, so riêng từng phần tử DOM runtime thay vì quét toàn body, vì marker kế thừa ở nhiều vùng có thể che marker thực tế trên banner/trạng thái.

- **Mô tả lỗi:** Trạng thái overtime ngoài whitelist trước đây vẫn được xem là đơn có thể sửa/yêu cầu/hủy hoặc rơi vào nhánh direct edit.
- **Vị trí:** `js/hr.js` helpers/render/request/open/submit/cancel overtime.
- **Nguyên nhân:** Các nhánh kiểm tra chỉ loại `cancelled` hoặc dùng fallback `pending`, chưa có whitelist trạng thái normalized tập trung.
- **Cách sửa:** Thêm `overtimeNormalizedStatus`, `overtimeIsEditableStatus` và khóa `overtimeCanRequestAmendment` theo whitelist pending/approved/rejected; cancelled/canceled và unknown đều không có action sửa/yêu cầu/hủy.
- **Retrospective:** Mọi action overtime thay đổi dữ liệu hoặc mở direct edit phải kiểm tra helper whitelist trước khi render hoặc mutate.

- **Mô tả lỗi:** Patch di chuyển nhầm `js/xuong2.js` sang tệp `none` khi một hunk có `Move to`.
- **Vị trí:** `js/xuong2.js`; tệp gây lỗi tạm thời `none`.
- **Nguyên nhân:** Hunk cập nhật có cú pháp chuyển tệp sai, làm tool ghi nguyên nội dung module sang tên `none`.
- **Cách sửa:** Khôi phục `none` bằng `Move-Item` về `js/xuong2.js`, kiểm tra lại cú pháp và diff.
- **Retrospective:** Không dùng hunk `Move to` khi không đổi tên; kiểm tra đường dẫn file ngay sau patch module lớn.

- **Mô tả lỗi:** Capacity Sấy Sinh cộng trùng lượng cho nhiều chu kỳ cùng `(ngày, loại)` và test capacity gọi hai helper labor KPI/chart đã gỡ export.
- **Vị trí:** `js/capacity.js` nhánh `rows` của `x1saysinh`; `tests/capacity.test.mjs` block lao động.
- **Nguyên nhân:** Chu kỳ cũ được lặp trực tiếp và cộng `d.qty` cho từng chu kỳ thay vì gom theo record, ngày và loại; test giữ cú pháp gọi hàm cũ.
- **Cách sửa:** Gom mỗi record vào `Map(`${date}|${sayType}`)`, mỗi key chỉ đóng góp qty một lần; ưu tiên `c.workHours/snapshot`, fallback `d.workHours`. Test chuyển guard/assertion sang helper hiện hành và quy đổi xe/h ≤100 nhân 600.
- **Retrospective:** Khi sửa chu kỳ, fixture phải có repeat trùng ngày và repeat khác ngày; test không gọi export đã gỡ mà guard API trước.

- **Mô tả lỗi:** Suite `node --test tests/capacity.test.mjs` dừng khi test `TUẦN: tìm được tuần vắt 2 tháng` không tìm được `straddle`, rồi truy cập `straddle.d1` gây TypeError.
- **Vị trí:** `tests/capacity.test.mjs` block C, hàm/label tuần vắt 2 tháng; không nằm trong patch capacity v490.
- **Nguyên nhân:** Bộ test cũ không tạo được cặp ngày thuộc 2 tháng quanh 2026-09 từ dữ liệu/range hiện tại, nên fixture `straddle` giữ `null` và crash thay vì dừng assertion an toàn.
- **Cách sửa:** Chưa sửa ngoài scope; có thể thêm guard/assert chạy sớm trước truy cập fixture trong lần sửa test capacity kế tiếp.
- **Retrospective:** Khi suite cũ có fixture phụ thuộc ngày/range, guard fixture trước khi truy cập và tách riêng lỗi data fixture khỏi assertion nghiệp vụ.

- **Mô tả lỗi:** QC workforce chart
- **Vị trí:** Dashboard QC v491; biểu đồ nhân lực/chấm công (chưa xác định test suite cụ thể).
- **Nguyên nhân:** Chưa ghi nhận dữ liệu nguyên nhân cụ thể trong handoff tối thiểu; không áp dụng mẫu dữ liệu/suite mới vào code.
- **Cách sửa:** Khôi phục/kiểm tra mục chart từ fixture/dashboard thực tế và đóng guard dữ liệu trước lần sửa kế tiếp; không thay đổi app trong handoff này.
- **Retrospective:** Ghi nhận nguyên nhân và vị trí test cụ thể ngay khi phát hiện chart lỗi để tránh handoff mang tính giả định.

- **Mô tả lỗi:** Khi bump PWA v491→v492 còn sót assertion cache dạng số thuần `'491'` trong `boot-lazy-load.test.mjs`, `storage-adapter.test.mjs`, `storage-audit.test.mjs`.
- **Vị trí:** Hai test PWA/cache và đoạn assertion kiểm tra version.
- **Nguyên nhân:** Một số test dùng số cache riêng `'491'` thay vì literal `v491`/`nha-may-ngoc-son-v491`, nên thay chuỗi trực tiếp không bắt được.
- **Cách sửa:** Đồng bộ các literal PWA/cache sang v492 và cập nhật assertion `'491'` thành `'492'`; chạy `node --check` cho `js/state.js`/`sw.js` và `node --test tests/storage-adapter.test.mjs` đạt 9/9 pass.
- **Retrospective:** Khi bump PWA, quét cả exact literal `v\d+`, tên cache, và assertion số thuần ngoài prefix `v`; giữ test PWA/cache trong nhóm kiểm tra riêng.

- **Mô tả lỗi:** Giờ QC có thể bị thiếu nhân viên quit trong effective range hoặc cộng nhầm nhân viên join sau ngày/kỳ.
- **Vị trí:** `js/capacity.js` hàm `capQcHoursValues`.
- **Nguyên nhân:** Hàm chỉ lấy id từ `capDepartmentEmployeeIds` (active-only), rồi suy ra danh sách nhân sự cố định thay vì lọc trực tiếp theo status và effective dates.
- **Cách sửa:** Lọc trực tiếp employee QC: active hoặc quit có quitDate trong effective range; loại employee theo joinDate/quitDate cả ở phạm vi kỳ và từng ngày; giữ assignment + `hrSplitHoursHCDate`, fallback `ciTimesheetHours`.
- **Retrospective:** Với giờ theo nhân sự, test cả active/join/quit/future và kiểm tra cả runtime lẫn source static; không đổi export hoặc công thức QC final.

- **Mô tả lỗi:** Bump PWA v494→v495 còn sót assertion static ở nhiều test.
- **Vị trí:** `sw.js`, `js/state.js`, các test PWA/cache.
- **Nguyên nhân:** Literal cache `nha-may-ngoc-son-v494`, APP_VERSION `v494` và số assertion `494` nằm rải rác trong nhiều suite.
- **Cách sửa:** Đồng bộ cache/API version sang v495 và thay toàn bộ exact `v494` trong test static; cập nhật storage-adapter, boot-lazy-load, storage-audit và test liên quan.
- **Retrospective:** Khi bump PWA, quét đồng thời cache name, APP_VERSION, regex số thuần và tất cả test static trước khi chạy suite.

- **Mô tả lỗi:** Soft-cancel không khôi phục/chuẩn hóa endSource khi assignment sở hữu overtimeId thiếu metadata gốc.**
- **Vị trí:** js/hr.js overtimeRestoreAssignment dòng 1328-1343.**
- **Nguyên nhân:** Hàm chỉ đặt lại end/endSource nếu các trường overtimeEndOriginal/overtimeEndSourceOriginal tồn tại; nếu thiếu metadata thì xóa overtimeId nhưng để end và endSource='overtime'.**
- **Cách sửa:** Với record legacy, fallback source='manual' khi không còn metadata nguồn tin cậy và migration/guard chặn chu kỳ hủy lặp; không bao giờ để endSource='overtime' sau khi bỏ owner.**
- **Retrospective:** Thêm fixture không có metadata gốc và assert endSource, overtimeId cùng audit; test soft-cancel không chỉ phủ bản ghi có đủ metadata.**
- **Mô tả lỗi:** Proposal có thể chiếm ownership của đơn tăng ca khác khi giờ kết thúc mới bằng giờ kết thúc hiện tại.**
- **Vị trí:** js/hr.js overtimeAssignmentProposal dòng 1310-1317.**
- **Nguyên nhân:** equalsOtEnd được xem là quyền ghi đè ngay cả khi assignment đã thuộc overtimeId khác; chỉ end khác/trùng start mới không ghi đè.**
- **Cách sửa:** Nếu last.overtimeId tồn tại và khác ot.id thì trả conflict trước các nhánh ghi đè, trừ khi đang cập nhật chủ đơn hiện tại qua rule owner-chung.**
- **Retrospective:** Thêm fixture hai OT cùng end và assert OT mới không thay overtimeId của OT cũ; bulk approve cũng cần chạy fixture này.**

- **Mô tả lỗi:** Triển khai GitHub Pages/Jekyll có thể hiển thị văn bản sai hoặc làm thất bại xử lý trang Markdown khi một tệp chứa byte không hợp lệ.
- **Vị trí:** `patterns/errors.md` và các tệp Markdown trong repository được GitHub Pages/Jekyll xử lý.
- **Nguyên nhân:** Tệp được lưu hoặc truyền với encoding không đúng hoặc là byte không hợp lệ UTF-8; Jekyll cố xử lý nội dung theo UTF-8 nên chuỗi/luồng giải mã có thể bị hỏng hoặc báo lỗi.
- **Cách sửa:** Lưu lại tệp bằng UTF-8 sạch, quét nghiêm ngặt toàn bộ `.md` bằng Python phát hiện lỗi giải mã UTF-8 và marker mojibake, thay chỉ các block sai có xác nhận, rồi xem lại `git diff` trước khi commit.
- **Retrospective:** Với tài liệu và trang Jekyll, quy ước UTF-8 phải được kiểm tra ở mọi lần thay đổi Markdown; giữ một bước quét strict độc lập để phát hiện byte hỏng trước khi deploy.

- **Mô tả lỗi:** Sau khi recovery HR staged, bộ test freeze cũ vẫn kỳ vọng freeze=true và guard merge chỉ chạy khi freeze=true.
- **Vị trí:** `firebase-config.js`, `js/cloud.js`, `tests/sync-conflict.test.mjs`.
- **Nguyên nhân:** Re-enable cloud sync yêu cầu đảo cờ freeze sang false, đồng thời bỏ guard freeze khỏi merge snapshot HR để merge HR-only hoạt động bình thường.
- **Cách sửa:** Đặt freeze=false, giữ ready=false trước init; giữ các guard ghi/đồng bộ hiện hữu; cho `mergeCloudHrOnlySnapshot` merge `hrShifts` bằng `mergeHrShifts` và merge các miền HR còn lại theo local same-ID/cloud-only; thêm mọi HR array vào hasCloudData/localHasAnyData và bump PWA v521.
- **Retrospective:** Khi thay cơ chế freeze, cập nhật cả source, static assertion J1/J5/J6 và exact PWA; không xóa dữ liệu hoặc backup.

- **Mô tả lỗi:** Các suite cũ có thể crash ở fixture/helper không còn export do suite theo code cũ.
- **Vị trí:** `tests/capacity.test.mjs` gọi `capLaborKpiCard`; `tests/xuong1-say-sinh-lot.test.mjs` còn nhiều assertion legacy.
- **Nguyên nhân:** Bộ test lớn có nhiều fixture/câu static không đồng bộ với implementation hiện tại; một số block gọi API/runtime đã đổi.
- **Cách sửa:** Với thay đổi capacity, thêm assertion nghiệp vụ trực tiếp và chạy `node --check`; khi suite crash ở helper cũ, không sửa ngoài scope code mới nếu không liên quan ba thay đổi.
- **Retrospective:** Tách static regression cũ khỏi fixture focused, guard export/helper trước khi gọi và không chạy broad suite để thay đổi kiến trúc ngoài scope.

- **Mô tả lỗi:** Line Giờ Ép có thể vẽ trùng hoặc bị che bởi dataset khác, và preview Viewer có thể quay lại phiên thật hoặc mở login.
- **Vị trí:** `js/press.js` biểu đồ Ép Ván; `js/auth.js` loadSession/checkAuthAndRender; `js/events.js` nút đăng xuất.
- **Nguyên nhân:** Dataset line dùng `borderWidth`/pointRadius mặc định nên vẽ hai lớp; preview chỉ đổi hồ sơ hiện tại nhưng chưa khóa toàn luồng auth/logout.
- **Cách sửa:** Giữ dataset Giờ Ép chỉ để legend/tooltip/hit, đặt borderWidth=0, pointRadius=0, pointHitRadius=8, clip=false, và vẽ line foreground bằng plugin `pressHourLine` afterDatasetsDraw; preview chỉ bật khi query `viewerPreview=1` + localhost, ghi đè currentUser read-only, khóa login/logout và không lưu session.
- **Retrospective:** Khi thêm line foreground hoặc chế độ preview, thêm guard static cho plugin/trục/hit và cho localhost/query/read-only để không tạo owner/admin/password path.

- **Mô tả lỗi:** Suite `xuong1.test.mjs` còn 50 failure sau khi nhiều chuỗi/fixture giữ mojibake và một số runtime X1 chưa gom nguồn/chuẩn hóa vị trí đúng.
- **Vị trí:** `js/xuong2.js` nhân sự Xưởng 1, nguồn Sấy/Bổ/Kho/Kế hoạch X1; `tests/xuong1.test.mjs` các assertion UTF-8 lỗi.
- **Nguyên nhân:** Bộ phận HR chưa chấp nhận dữ liệu Xưởng 1 mojibake; Bổ ống/khối Kho/Kế hoạch có chuỗi mã lô, tên vật tư và phân loại mojibake; một số assertion static chờ văn bản cũ hoặc double-encoded thay vì hành vi runtime.
- **Cách sửa:** Chuẩn hóa `đ`/tên vị trí và bộ phận X1, gom nguồn thật ở Cắt/Sấy/Bổ/Kho và ma trận kế hoạch; sửa từng assertion stale sang UTF-8 đúng; giữ PWA/data/schema; chạy suite X1 đạt 196/196.
- **Retrospective:** Không bulk rewrite fixture hoặc data; sửa bằng evidence từng failure, giữ merge/storage/cloud/tombstone; `test:quiet` xác nhận X1 đạt 196/196, còn một failure capacity cũ về chỉ mục bố trí công đoạn cần review riêng.

- **Mô tả lỗi:** Chạy `npm run viewer:epvan-check` qua PowerShell bị chặn bởi execution policy của `npm.ps1`, dù package script và Node script hợp lệ.
- **Vị trí:** Môi trường Windows PowerShell; lệnh kiểm thử viewer, không nằm trong implementation script.
- **Nguyên nhân:** PowerShell chọn shim `npm.ps1` thay cho `npm.cmd`, và hệ thống đang chặn script `.ps1` không ký.
- **Cách sửa:** Dùng `npm.cmd run viewer:epvan-check` để chạy package script trên Windows; giữ package script `viewer:epvan-check` không đổi và xác nhận kết quả bằng JSON Playwright.
- **Retrospective:** Khi Viewer fallback chạy trên Windows, ưu tiên `npm.cmd`; chỉ dùng `npm run` khi `npm.cmd` không khả dụng.

- **Mô tả lỗi:** Assertion capacity proxy nhận 15.000 phân công nhưng một số snapshot vẫn quét/filter trực tiếp mảng đầy đủ.
- **Vị trí:** `js/hr.js` `hrAssignmentsOf`; `js/xuong2.js` snapshot Cắt/Bốc; `js/press.js` snapshot Ép.
- **Nguyên nhân:** Chỉ mục ngày đã tồn tại nhưng chưa lập chỉ mục vị trí; một số helper Xưởng 1/Xưởng 2 và tháng vẫn dùng `(state.hrAssignments || []).filter(...)`, kích hoạt proxy fallback trên toàn mảng.
- **Cách sửa:** Giữ `list.forEach` duy nhất để xây Map theo ngày và theo vị trí trong cùng lần duyệt; thay các fallback full-array bằng `hrAssignmentsOf(date)`/vòng lặp ngày, và dùng vòng lặp cho snapshot Ép/X2.
- **Retrospective:** Sau khi thay state proxy mutation, kiểm tra đúng ba snapshot Bốc/Cắt/Ép và đếm `forEach === 1`, `filter === 0`; giữ cache src/list/len/gen để proxy mutation rebuild đúng.
- **Mô tả lỗi:** Marker mojibake UTF-8 xuất hiện ở vùng nhãn/chuỗi đồng bộ kế hoạch và có thể làm đứt kiểm tra C1/E5.
- **Vị trí:** `js/cloud.js` hàm `syncNow`; `tests/planning-sync-stamp.test.mjs` block C1/E5.
- **Nguyên nhân:** Văn bản đã qua giải mã encoding sai hoặc pattern log giữ chuỗi double-encoded; marker đã chứng minh gồm `MÃ´ táº£`, `lá»—i`, `Vá»‹ trÃ­`, `NguyÃªn nhÃ¢n`, `CÃ¡ch sá»­a`, `Æ°á»ng`, `Ä‘Æ°á»£c` và `trÆ°á»›c`.
- **Cách sửa:** Chỉ ghi lại/chuẩn hóa đúng UTF-8 các literal, comment, assertion C1/E5 và chuỗi trong `syncNow`; giữ logic đồng bộ, cache/PWA và `bamboo_data.json` nguyên vẹn.
- **Retrospective:** Dùng kiểm tra UTF-8 strict và so `git diff` từng block; không bulk replacement/toàn bộ file. Xác nhận planning 18/18 pass và sync suite 80 pass/1 fail.

- **Mô tả lỗi:** Ba fixture test hai ngữ cảnh dashboard/loading/x2 chứa chuỗi UTF-8 bị double-encode hoặc tên/assertion boot cũ, còn cloud delta chưa đặt `fbDidLoadRemote` ở snapshot thường và fixture listener chạy trước listener được gắn.
- **Vị trí:** `tests/loading.test.mjs`, `tests/dashboard-pv-merge.test.mjs`, `tests/x2-phu-pham.test.mjs`, `tests/cloud-delta.test.mjs`, `js/cloud.js`.
- **Nguyên nhân:** Nhiều chữ/nhãn trong fixture vẫn là mojibake nên assertion không khớp implementation; loading B2 giữ regex API boot cũ; cloud normal snapshot không ghi `fbDidLoadRemote=true`, khiến lượt sau vẫn coi là lần nạp đầu và bỏ fast-exit `__dh`; fake Firebase listener cần một microtask để setup listener trước gọi callback.
- **Cách sửa:** Chuẩn hóa UTF-8 trên đúng ba fixture bằng `ftfy`, sửa B2 theo mẫu IIFE `void async`/`await initFirebase`, thêm cờ first-load và fast-exit `__dh` trước nhánh read-only, cho fixture cloud đợi microtask và đặt release metadata fake trước ghi snapshot.
- **Retrospective:** Với suite static/encoding, so fixture bằng UTF-8 sạch trước khi đổi implementation; với listener async, chờ microtask/setup thay vì gọi callback khi chưa gắn; giữ fast-exit guard trước mọi nhánh merge/read-only nhưng tôn trọng guard lần nạp đầu.

- **Mô tả lỗi:** Hai assertion Bullig FAIL dù runtime đã render đúng `Thô dùng=750` và `lỗi=50`, và lúc sửa vẫn khôi phục đủ hai giá trị.
- **Vị trí:** `tests/xuong2-bullig.test.mjs` các check "THÔ DÙNG" và "SỬA: khôi phục...".
- **Nguyên nhân:** Fixture yêu cầu chuỗi HTML quá cứng: `data-bl-used="1250×80×12" min="0" step="1" placeholder="Tự tính"` trong khi implementation chèn `data-row-key` và `data-key` giữa thuộc tính `data-bl-used` và `min`; thứ tự thuộc tính không làm thay đổi DOM/các thuộc tính.
- **Cách sửa:** Bỏ chuỗi kề nhau phụ thuộc thứ tự thuộc tính, thay bằng kiểm tra độc lập `data-bl-used`, `min`, `step`, `placeholder`, `value="750"`, `data-bl-err` và `value="50"`.
- **Retrospective:** Với HTML sinh động, assert thuộc tính riêng/lọc DOM thay vì chuỗi con quá chi tiết; giữ evidence runtime từ innerHTML và chỉ sửa fixture khi implementation đã đúng.

- **Mô tả lỗi:** PWA/cache còn dừng ở v531 khi mã release mới đã được thêm, khiến máy cũ có thể giữ bundle/service worker cũ và các fixture release/static vẫn báo v531.
- **Vị trí:** `js/state.js`, `sw.js`, `tests/*.test.mjs`, đặc biệt `tests/sync-conflict.test.mjs`.
- **Nguyên nhân:** APP_VERSION/CACHE_NAME và exact fixture/metadata có thể bị bump không đồng bộ; script bump cache cập nhật cache + APP_VERSION nhưng không cập nhật mọi metadata/asserion `buildId`/literal.
- **Cách sửa:** Chạy `node scripts/bump-cache.cjs v531 v532`, cập nhật toàn bộ exact literal PWA/release còn lại sang v532, thêm guard J15A kiểm tra export và thứ tự `ensureCloudReleaseApproved(role)` sau `state.currentUser` trước `setupFirestoreSync`.
- **Retrospective:** Khi bump PWA/release, grep cả `v531`, `'531'`, cache name, APP_VERSION, `buildId`, label static và đếm export/call order; chạy focused sync rồi toàn bộ suite.

- **Mô tả lỗi:** Banner retry release mới làm nhiều test fake DOM vỡ do gọi `replaceChildren`/`addEventListener` trên DOM giả thiếu API đầy đủ.
- **Vị trí:** `js/cloud.js` hàm `applyReleaseReadOnlyUI`.
- **Nguyên nhân:** Các suite VM cung cấp DOM tối thiểu, có thể thiếu `replaceChildren`, `appendChild`, `createElement('button')` hoặc wrapper `addEventListener` không gắn phần tử thật.
- **Cách sửa:** Dùng fallback xóa child thủ công, guard `createElement`/`appendChild`, và gắn retry bằng thuộc tính `onclick` thay vì `addEventListener`.
- **Retrospective:** Khi thêm phần tử động dùng trong nhiều suite, guard API DOM tối thiểu; ưu tiên thuộc tính DOM trực tiếp cho nút đơn giản và chạy cả suite fake DOM lẫn sync browser.

- **Mô tả lỗi:** PWA/cache và release metadata vẫn có thể lẫn lộn khi bump từ v532 sang v533 nếu chỉ đổi CACHE_NAME/APP_VERSION mà để literal fixture/buildId/static test cũ.
- **Vị trí:** `sw.js`, `js/state.js`, `tests/*.test.mjs`, đặc biệt `tests/sync-conflict.test.mjs`.
- **Nguyên nhân:** Script bump cache chỉ thay CACHE_NAME và APP_VERSION, không thay mọi exact `buildId` hoặc assertion release ngoài cache name.
- **Cách sửa:** Chạy `node scripts/bump-cache.cjs v532 v533`, rồi thay toàn bộ literal test `v532` còn lại sang `v533`, đồng thời giữ các diagnostics ensure/retry trong `js/cloud.js`.
- **Retrospective:** Sau mỗi bump, grep mọi phiên bản cũ ở code/test; xác nhận state, service worker, metadata fixture và static assertion đều cùng build.

- **Mô tả lỗi:** Khi bump PWA v559→v560, nhiều literal test PWA/cache vẫn giữ cache name, APP_VERSION và label assertion cũ.
- **Vị trí:** `tests/**/*.test.mjs`.
- **Nguyên nhân:** Script/fixture bump chỉ chạm service worker/state hoặc để sót assertion static, trong khi buildId và dữ liệu nghiệp vụ có thể cố ý giữ phiên bản khác.
- **Cách sửa:** Dọn riêng literal cache name, APP_VERSION PWA, label PWA/cache và numeric cache exact; không thay `buildId` hoặc fixture mismatch nghiệp vụ.
- **Retrospective:** Tách chắc assertion PWA khỏi fixture release/logic; grep cache literal và APP_VERSION riêng, rồi chạy `git diff --check`.

- **Mô tả lỗi:** Focused run `storage-audit.test.mjs` dừng với `Cannot read properties of undefined (reading 'dataset')` tại `js/dashboard.js:306`.
- **Vị trí:** Test bootstrap `storage-audit.test.mjs` import runtime sau các stub, `js/dashboard.js` đọc `document.documentElement`.
- **Nguyên nhân:** Trong môi trường chạy Node test này, `document.documentElement` chưa tồn tại trước khi dashboard module nạp; không phải sai literal cache PWA đã sửa.
- **Cách sửa:** Chạy suite trong môi trường DOM/boot đầy đủ hoặc thêm guard DOM chỉ nếu test mở rộng yêu cầu; không sửa production cho mục đích literal cleanup.
- **Retrospective:** Tách validation PWA từ runtime DOM; nếu suite storage audit cần DOM, xác nhận bootstrap trước khi import dashboard/module phụ.

- **Mô tả lỗi:** Luồng sửa/xóa QC cập nhật state và lưu thành công, nhưng bảng lịch sử chưa được gọi render rõ ràng ở đúng nhánh thành công; ngày dd/mm/yyyy hoặc ISO có phần ngày không tồn tại vẫn có thể bị coi là ISO hợp lệ nếu chỉ kiểm 1–31.
- **Vị trí:** `js/qc-final.js` `handleQcFinalSubmit`, `deleteQcFinalRecord`, `qcFinalDateISOOf`; `tests/qc-final.test.mjs`.
- **Nguyên nhân:** Helper chỉ kiểm tra tháng 1–12 và ngày 1–31, thiếu kiểm tra số ngày thực theo tháng/năm nhuận; nhánh sửa/xóa phụ thuộc render gián tiếp qua `renderQcFinalCard` và không có test kiểm chứng DOM lịch sử sau thao tác thành công.
- **Cách sửa:** Thêm kiểm tra lịch (năm nhuận, số ngày tháng), export helper để test trực tiếp, chuẩn hoá/khóa ngày trước khi lưu; gọi `renderQcFinalTable()` ngay sau lưu sửa và xóa thành công, thêm fixture hồi quy 1319−19=1300 và assertion DOM/xóa.
- **Retrospective:** Với thao tác state theo async/lưu storage, render sau nhánh success thay vì mutation trước save; với date input, trả về ISO chỉ sau kiểm tra lịch đầy đủ và giữ cache PWA ngoài scope.

- **Mô tả lỗi:** Khai báo một hàm vừa bằng `export function`, vừa lặp lại tên trong export block làm module dừng với `SyntaxError: Duplicate export`.
- **Vị trí:** `js/xuong2.js`, nhóm hàm nhập Excel hàng loạt X1.
- **Nguyên nhân:** Module đang dùng export block tập trung ở cuối tệp; thêm direct export cho hàm mới nhưng vẫn thêm cùng tên vào block.
- **Cách sửa:** Giữ khai báo hàm thường và export tên đúng một lần trong block tập trung; chạy `node --check` và suite X1 focused.
- **Retrospective:** Trước khi thêm API module, xác nhận export convention của tệp và tránh trộn direct exports với export block.

- **Mô tả lỗi:** Nguồn Lọc Thanh đang mở nhưng bị ẩn khi lượng kg tính còn lại bằng 0; nhập kg phân bổ từng lô và checkbox toàn cục cũng khiến trạng thái hoàn tất bị gộp với đầu vào sản xuất.
- **Vị trí:** `js/xuong2.js` lọc nguồn, form từng lô và `handleX1ChainSubmit`; `js/events.js` listeners; `index.html`, `styles.css`; `tests/xuong1-bo-lengths.test.mjs`.
- **Nguyên nhân:** Dùng cân bằng kg để quyết định khả năng hiển thị nguồn và dùng cùng `qtyIn` cho allocation, session, đồng thời checkbox nhóm áp dụng lên toàn bộ lô đang chọn.
- **Cách sửa:** Dùng `sourceRemainingForLocThanh` trả `1` cho lô mở/`0` cho lô đóng; allocation lưu `qtyIn=0`, session lấy tổng đầu ra; bỏ validate kg/potential nguồn; checkbox đóng/mở độc lập theo từng lô, vô hiệu hóa global checkbox ẩn.
- **Retrospective:** Tách trạng thái nghiệp vụ khỏi cân bằng khối lượng; test riêng nguồn mở 0 kg, đầu ra khi nguồn không có potential, multi-lot, đóng/mở một phần và compatibility dữ liệu cũ; không bump PWA ngoài scope.

- **Mô tả lỗi:** Ma trận ticket có thể hiểu tổ hợp chiều dài/bản rộng/class lặp là trùng cần chặn hoặc thay thế, làm mất sản lượng từ phiếu khác.
- **Vị trí:** `js/xuong2.js` tổng hợp `entryTickets`; `tests/xuong1-bo-lengths.test.mjs`.
- **Nguyên nhân:** Khóa row chỉ duy nhất trong một phiếu nhưng ma trận preview là tổng nhiều phiếu; kiểm tra trùng ở cấp tổng sẽ nhầm nghiệp vụ.
- **Cách sửa:** Gộp số liệu theo chiều dài+bản rộng+class bằng phép cộng; không cảnh báo trùng ở preview/submit; test riêng tổ hợp lặp hai phiếu.
- **Retrospective:** Tách uniqueness nội bộ ticket khỏi aggregation across tickets; giữ fallback đọc `matrixRows`/`lengthRows` và không đổi schema/PWA ngoài `entryTickets` tùy chọn.
- **Mô tả lỗi:** `node --test` không chỉ chạy thư mục `tests/` mà Node discovery quét cả `js/capacity_test.js` chứa placeholder.
- **Vị trí:** `js/capacity_test.js:1257`, placeholder `NEW_FUNCTION_HEREfunction capAttendanceRateOf`.
- **Nguyên nhân:** File test trong `js/` không phải module ứng dụng hợp lệ và không args dẫn Node 24 discovery quét nó.
- **Cách sửa:** Với validation bounded, chạy đúng `node --test tests/dashboard-nan-ratio.test.mjs` hoặc các suite được liệt kê; không sửa placeholder trong lõi ứng dụng khi nhiệm vụ khác phạm vi.
- **Retrospective:** Khi chạy `node --test`, kiểm tra discovery path trước nếu repo có file `_test.js` ngoài `tests/`; báo riêng lỗi discovery thay vì coi là regression implementation.

- **Mô tả lỗi:** Thiết kế tỷ lệ nan ban đầu tạo hai Doughnut, title/card panel và cls đơn nên không đáp ứng yêu cầu UI gọn; legend phần trăm dễ phụ thuộc API generateLabels nội bộ.
- **Vị trí:** `js/dashboard.js`, `js/state.js`, `index.html`, `styles.css`, `tests/dashboard-nan-ratio.test.mjs`.
- **Nguyên nhân:** Panel tỷ lệ được render độc lập với panel thứ hai, state giữ `nanRatioCls` đơn, và toolbar chưa chứa tháng/chế độ/cls.
- **Cách sửa:** Bỏ second canvas/instance/markup, giữ một canvas Loại nan trong suốt; chuyển month/mode/cls controls vào `.nan-inv-filters`; đổi state sang `nanRatioClasses` plain array mặc định all; gom độ dày theo selected cls; dựng legend label thủ công kèm phần trăm.
- **Retrospective:** Với dashboard nhiều chart, kiểm soát một chart instance và state multi-select tường minh; không dùng card surface cho ratio panel; giữ 60/25/15 và test static bounded; không bump PWA hay đổi bar/KPI inventory.
- **Mô tả lỗi:** Thẻ Xử lý lỗi Xưởng 2 có Công đoạn rải ở ngoài vùng 1 và lặp qua các form con; Cắt/Xẻ/Bào/Chà còn dùng bộ lọc cặp tuần, còn lịch sử Bó Thanh Tóp render bằng thẻ dòng thô.
- **Vị trí:** `index.html`, `js/xuong2.js`, `styles.css`, `tests/xuong2-cat-van.test.mjs`, `tests/xuong2-bao-van.test.mjs`, `tests/kho.test.mjs`.
- **Nguyên nhân:** Markup giữ cả selector gộp và selector công đoạn con; pool Ép Ván bị khóa theo periodKey/span; Xẻ thanh chưa lấy riêng `qtyReject` từ QC Kiểm Ván; lịch sử dùng kho-day-card thay bảng.
- **Cách sửa:** Thêm một selector Công đoạn duy nhất trong vùng 1 chung, đồng bộ hidden compatibility; đổi Cắt/Bào/Chà sang pool lũy kế không kỳ; Xẻ thanh dùng pool QC `kind='van' + qtyReject + sizeKey`; render lịch sử Bó Tóp thành bảng cột rõ và responsive.

- **Mô tả lỗi:** Yêu cầu mới buộc cùng một field `#x2-xl-kind` nằm trong hàng Ngày > Công đoạn của từng form Cắt/Xẻ, Bào/Chà và Bó Thanh Tóp; lịch sử Bó Thanh Tóp phải dùng thẻ ngày chuẩn thay bảng dòng.
- **Vị trí:** `index.html`, `js/xuong2.js`, `styles.css`, `tests/xuong2-cat-van.test.mjs`, `tests/xuong2-bao-van.test.mjs`, `tests/kho.test.mjs`.
- **Nguyên nhân:** Phiên bản trước chỉ có một khối Công đoạn chung ngoài form và lịch sử Bó Tóp vẫn render dưới dạng bảng độc lập.
- **Cách sửa:** Thêm ba slot form, di chuyển cùng một element `#x2-xl-kind` theo công đoạn đang chọn; bỏ nút Thêm Cắt/Bào, giữ `Thêm Lô`; gom lô Bó Tóp theo ngày trong `.x2-day-card/.x2-day-head/.x2-day-table`, lấy người/giờ từ dữ liệu HR hoặc snapshot existing và tính công suất thực thanh/h.
- **Retrospective:** Không tạo selector hoặc state/data model mới; giữ các slot HTML, chuyển DOM bằng `appendChild`, tái dùng `.x2-day-*` chuẩn và CSS tối thiểu cho tổng Top.

- **Mô tả lỗi:** Follow-up Xử lý lỗi yêu cầu field Công đoạn nằm trong hàng Ngày/Công đoạn của từng form thay vì rải ngoài form; nút Thêm Cắt/Bào không tạo lượt mới nên vô dụng; lịch sử Bó Thanh Tóp cần thẻ ngày có KPI người làm, giờ, công suất và tổng.
- **Vị trí:** `index.html` slot `#x2-xl-kind-slot-cat/#x2-xl-kind-slot-bao/#x2-xl-kind-slot-top`; `js/xuong2.js` `moveX2XuLyLoiKind`, `switchX2XuLyLoiTab`, `renderX2TopBundleHistory`; `styles.css` `.x2-day-card/.x2-day-head/.x2-day-table`.
- **Nguyên nhân:** Phiên bản follow-up giữ field chung ở layout ngoài form hoặc không đặt đúng slot, còn các nút Thêm legacy không chạy luồng lưu; lịch sử Tóp chưa cùng cấu trúc thẻ ngày/KPI với các công đoạn Xử lý lỗi.
- **Cách sửa:** Đưa cùng một `#x2-xl-kind` vào form Cắt/Xẻ/Bào/Chà/Tóp bằng `appendChild`, bỏ nút Thêm Cắt/Bào vô dụng và chỉ giữ nút thao tác theo form/`Thêm Lô`; render lịch sử Tóp theo `.x2-day-card/.x2-day-head/.x2-day-table` với nhân sự/giờ HC-TC/công suất/tổng ngày.

## 2026-12-07 � L?c ?ng: d?ng b? � ?ng �?t khi d?i lu?t ngu?n
- **M� t? l?i:** Ch?n lu?t ngu?n t? di?n KL dem l?c nhung kh�ng g?i b? t�nh sinh � KL ?ng �?t t? KL dem l?c - KL s�t m?t.
- **V? tr�:** js/events.js src change; js/xuong2.js x1ChainSyncLinked.
- **Nguy�n nh�n:** updateLocOngOk(part) ch? g?n cho input/change/blur/keydown; src change kh�ng g?i h�m n�y.
- **C�ch s?a:** Sau sync ngu?n, n?u sp.key === 'locOng' g?i c?p nh?t � �?t tru?c x1ChainCalc.
- **Retrospective:** Test C10/H3 chua ph? gi� tr? � �?t sau src change; c?n fixture s�t m?t tru?c khi ch?n ngu?n v� test d?i in/loai/nhi?u source.

# 2026-12-07 — Kiểm tra cuối Lọc ống Xưởng 1
- Vị trí: `js/events.js:2578`, hàm `updateLocOngOk`.
- Mô tả: công thức chỉ dùng `Math.max(0, qtyIn - qtyLoai)` nên `qtyLoai < 0` có thể khiến `qtyOk > qtyIn`; chưa clamp hai chiều qua `[0, qtyIn]`.
- Nguyên nhân: chưa chuẩn hóa input số âm và chưa giới hạn kết quả trần bằng `qtyIn`.
- Cách sửa: `qtyIn = Math.max(0, đọc qtyIn); qtyLoai = Math.max(0, đọc qtyLoai); qtyOk = Math.min(qtyIn, Math.max(0, qtyIn - qtyLoai))`.
- Retrospective: giữ C10/markup và không đổi submit/lưu/xuất; bổ sung fixture âm và vượt đầu vào khi rerun C10/Xưởng 1.
- Node check: `node --check js/events.js` PASS.
- Focused: `node --test tests/xuong1.test.mjs` 191 PASS / 5 FAIL; C10 PASS, 5 fail đều PWA/nav/legacy khúc Bổ.

# 2026-12-07 — Layout form Lọc Ống
- Vị trí: `index.html` form `#x1-loc-ong-form`; `styles.css` block scoped `#x1-loc-ong-card`.
- Mô tả: khi đổi thứ tự field hoặc dùng `.x2-form-row` global dễ làm layout công đoạn khác hoặc ngày/nguồn bị kéo rộng không đều.
- Nguyên nhân: global rule `.x2-form-row` không phân biệt thẻ và markup cũ đặt Ngày riêng thành hàng.
- Cách sửa: giữ nguyên id/label/required/hint/placeholder/nút và chỉ reorder DOM; dùng grid scoped cho hai hàng, fixed date/KL và flex source/note; mobile chia đôi trong `@media (max-width: 640px)`.
- Retrospective: C10 mở rộng kiểm tra thứ tự Ngày trước nguồn, ba ô KL trước Ghi Chú và rule grid scoped; không động JS hoặc dữ liệu.
﻿# Xẻ thanh mặc định Tấm và stock gộp sai vùng

- **Mô tả lỗi:** Resolver có thể coi mọi variant chưa xác nhận là Tấm; dropdown/stock bar Xẻ thanh còn hiển thị tổng cũ và chưa tách đủ 3 vùng.
- **Vị trí:** `js/xuong2.js` `catVanVariantUnitOf`, `catVanXeRejectPool`, `catVanXePressPool`, `renderX2CatVanSource`, `renderX2CatVanStockBar`; `index.html`; `styles.css`; `tests/xuong2-cat-van.test.mjs`.
- **Nguyên nhân:** Fallback `return 'Tấm'` không phân biệt bản ghi chưa xác nhận với đơn vị Tấm thực; render stock gộp Ép Ván thành một vùng và option hiển thị còn/tổng.
- **Cách sửa:** Fallback resolver trả unit rỗng, chỉ cho Tấm khi direct/rate xác nhận Tấm. Pools gọi resolver theo record/rate để loại Thanh (304×14×7, 304×10×7, 270×10×7) mà không dùng kích thước heuristic. Dropdown giữ optgroup Ván thô/Thành phẩm/Loại/Lỗi và chỉ hiện tồn còn; stock bar tách 3 `.x2-stock-title`, mỗi vùng hiện lượng hiện tại. Cắt ván giữ pool 2 vùng.
- **Retrospective:** Khi nguồn phụ thuộc ĐVT, không suy ra unit từ size. Static fixture phải có cả Thanh 304/270 và Unknown; validate pool/dropdown/stock cùng unit/rate thực.

# Xẻ thanh phân lớp nguồn theo đơn vị và thể tích

- **Mô tả lỗi:** Resolver có thể chưa phân biệt được biến thể không ghi unit khi kích thước thuộc Thanh hoặc Tấm, và pool QC có thể nhận nhầm record không thuộc loại Ván hoặc các cỡ 304/270.
- **Vị trí:** `js/xuong2.js` `catVanVariantUnitOf`, `catVanXeRejectPool`, `catVanXePressPool`; `tests/xuong2-cat-van.test.mjs`.
- **Nguyên nhân:** Fallback cũ thiếu quy tắc thể tích 1 thế và pool Loại/Lỗi đã dựa vào biến thể Tấm nhưng chưa chốt rõ `kind='van'`.
- **Cách sửa:** `catVanVariantUnitOf` ưu tiên direct/rate unit, chỉ dùng thể tích kích thước khi chưa rõ unit; dưới `0.0015 m³` là Thanh, từ `0.0015 m³` là Tấm; thiếu cả unit và dims thì rỗng. Pool reject chỉ nhận `kind='van'`, `qtyReject>0` và resolver/dims thể tích Tấm; 304×14×7, 304×10×7, 270×10×7 bị loại theo unit/rate hoặc thể tích.
- **Retrospective:** Luôn kiểm tra unit trực tiếp/rate trước kích thước; giữ Luồng QC `kind='van'` làm guard bắt buộc; fixture và assertion phải thêm record QC không phải Ván để phòng nhận nhầm nguồn.
﻿# Công đoạn Cắt/Xẻ dùng chung hai hidden/common kind nhưng unit 304 bị Tấm

- **Mô tả lỗi:** Khi đổi công đoạn bằng tab chung `#x2-xl-kind`, các hàm Cắt/Xẻ vẫn đọc riêng `#x2-cv-kind`; fixture/record ghi unit Tấm nhưng kích thước 304/270 có thể vượt guard trực tiếp và kết quả sai.
- **Vị trí:** `js/xuong2.js` resolver `catVanVariantUnitOf`, pool/render/sync Cắt-Xẻ và `switchX2XuLyLoiTab`; test `tests/xuong2-cat-van.test.mjs`.
- **Nguyên nhân:** Resolver kiểm tra unit/rate trước kích thước, nên unit trực tiếp sai có thể thắng thể tích nhỏ; các hàm UI còn tự đọc hai hidden kind không nhất quán.
- **Cách sửa:** Tính dims/volume trước khi trả unit, volume `<0.0015` trả `Thanh` trước direct/rate; thêm `catVanActiveKindOf` ưu tiên `#x2-xl-kind` rồi fallback `#x2-cv-kind` và dùng chung trong pool/render/sync; switch luôn đồng bộ hidden kind và rerender source/stock; bump PWA v559.
- **Retrospective:** Với biến thể kích thước nhỏ và công đoạn tab chung, unit phân loại thể tích là guard cấp cao, mọi hàm pool/render/sync phải dùng cùng helper kind và test static/runtime kiểm tra trực tiếp.
# Ca Xưởng 2 / Ép Ván — empty option và record cũ
- **Mô tả lỗi:** Các form ca cũ có thể tạo option rỗng/Cả ngày/chưa rõ ca, còn record thiếu `shiftIdx` bị gom sang nhóm chưa rõ thay vì Ca ngày.
- **Vị trí:** `js/utils.js` `shiftOptionsHtml`, `js/xuong2.js` `syncX2ShiftField/x2DayShiftGroups`, `js/press.js` form Ép Ván.
- **Nguyên nhân:** Helper dùng empty option và sync/xử lý record cũ giữ `null`/`''`; một số snapshot không nhận `shiftIdx` theo công đoạn.
- **Cách sửa:** Giữ đúng 2 option index 0/1, sync mới mặc định 0, edit nạp 0 khi record thiếu ca, truyền `shiftIdx`/lọc snapshot cho thẻ có record sản lượng. Không đổi chart tổng ngày Ép Ván.
- **Retrospective:** Mọi ô ca mới phải đi qua `shiftOptionsHtml`/`syncX2ShiftField`, kiểm tra save/edit và legacy default; không thêm ca cho thẻ kho/launcher/phụ trợ.

# HR/Cloud — merge read-only không được chạm danh sách tài khoản
- **Mô tả lỗi:** Merge snapshot read-only có thể vô tình ghi đè hoặc xóa `users` local khi áp dụng dữ liệu HR.
- **Vị trí:** `js/cloud.js` hàm `mergeRemoteReadOnly`.
- **Nguyên nhân:** Merge xử lý snapshot dạng chung nên nhánh dữ liệu tài khoản không được chặn như các vùng HR khác.
- **Cách sửa:** Tách/skip key `users` trong `mergeRemoteReadOnly`; giữ nguyên users local và không xóa/sửa account records trong nhánh read-only.
- **Retrospective:** Tài khoản là dữ liệu auth/user riêng, không thuộc payload HR merge; test J7A/J7I guard cùng suite và không dùng PWA/cache mismatch để kết luận user bị xóa.
# Safe release gate — 2026-12-08
- **Mô tả lỗi:** Release/lock cũ có thể tự approve trong auth/init hoặc coi tài liệu thiếu là legacy-approved.
- **Nguyên nhân:** `ensureCloudReleaseApproved(role)` được gọi trong resolver và missing release fallback set `approved: true`.
- **Cách sửa:** Chỉ retry Admin dùng `confirm(...)` sau xác nhận GitHub deploy; init/resolver chỉ đọc metadata; missing/build/schema/status đều read-only.
- **Retrospective:** Giữ export schema/build hiện có, không bump PWA/cache; xác nhận static và runtime focused sau sửa.
- **Mô tả lỗi:** Email bị rơi vào login cục bộ hoặc bị chặn bởi `isFirebaseOnline()`/`fbEnabled`, trong khi Firebase Auth SDK đã sẵn sàng; lỗi quota/permission khi xác minh quyền còn hiển thị raw `e.message`.
- **Vị trí:** `js/events.js` submit login; `js/auth-ui.js` `AUTH_ERROR_MAP`; `js/cloud.js` catch `resolveFirebaseRole`; assertions `tests/auth-ui.test.mjs`, `tests/sync-conflict.test.mjs`.
- **Nguyên nhân:** Nhánh đăng nhập gom điều kiện mạng và email; handler thiếu guard SDK/ready riêng; bảng lỗi thiếu mã Firestore resource/quota; catch role chưa chuẩn hóa code trước khi tạo toast.
- **Cách sửa:** Email có `@` luôn đi Firebase Auth khi SDK/ready sẵn sàng, trả toast SDK cụ thể khi thiếu SDK/ready và không rơi users cục bộ; chỉ username không có `@` dùng users cục bộ. Thêm mã auth/quota-exceeded, auth/resource-exhausted, resource-exhausted, permission-denied với tiếng Việt về quota/quyền. Catch role map theo code và chỉ permission-denied mới thêm owner hint.
- **Retrospective:** Với Auth, readiness và mạng là hai lớp khác nhau: SDK/ready quyết định có thể gọi Auth, còn fbEnabled chỉ quyết định đồng bộ/online. Giữ static assertion cho nhánh email và catch role; không bump PWA hay đổi release/data merge.
- **Mô tả lỗi:** GitHub Pages/Jekyll có thể loại asset trong `vendor/`, và PWA cache cũ v560 có thể còn được test hoặc service worker trỏ tới.
- **Vị trí:** `_config.yml`, `.nojekyll`, `sw.js`, `js/state.js`, assertion PWA trong `tests/*.mjs`.
- **Nguyên nhân:** `_config.yml` exclude `vendor/`; site thiếu `.nojekyll`; literal PWA/cache còn ở v560 sau thay đổi deploy.
- **Cách sửa:** Bỏ exclude vendor, thêm `.nojekyll` rỗng, bump cache/APP_VERSION bằng script v560→v561 và cập nhật chỉ assertion PWA/cache hiện hành; giữ fixture release/build v560.
- **Retrospective:** Luôn tách fixture release/mismatch khỏi assertion PWA hiện hành; xác minh `.nojekyll`, `_config.yml`, cache name, APP_VERSION và stale PWA literal sau bump.

# Bullig — phân bổ derived quantity đa lot
- **Mô tả lỗi:** `r.qtyIn` của bản ghi Bullig hiện đại bị gán sai lot do chỉ phân bổ theo `r.batchId`, làm derived allocation thiếu hoặc sai khi một record có nhiều nguồn lot.
- **Vị trí:** `js/utils.js`, `js/xuong2.js` và `tests/kho.test.mjs`.
- **Nguyên nhân:** `r.qtyIn` được quy vào duy nhất `r.batchId` thay vì tách theo `r.sources[]` cho record hiện đại; record cũ không có sources[] dễ bị mất quantity.
- **Cách sửa:** Phân bổ quantity theo `sources[]` cho record hiện đại và giữ legacy fallback cho record cũ không có sources.
- **Retrospective:** Test khu vực kho đạt `142/142`; khi sửa allocation đa lot cần giữ cả nhánh sources[] và legacy, đồng thời assertion fixture đủ record hiện đại/cũ.

# 2026-12-08 — Tóp/Loại hẳn & Kho xử lý lỗi X2
- **Mô tả lỗi:** Fallback Tóp tính kích thước từ batch/out dims thay vì `inDims/inSizeKey`, làm suy sai Tóp/Loại hẳn và có thể đẩy record vào nhánh Kho sai.
- **Vị trí:** `index.html`, `js/xuong2.js`, `js/utils.js`, `js/state.js`, `sw.js`, `tests` liên quan Kho và xử lý lỗi X2.
- **Nguyên nhân:** Luồng cũ ưu tiên/đọc kích thước batch hoặc output thay vì kích thước thô đầu vào; Kho cũng chưa gom đúng `qtyOther` và vẫn dùng `top_other`/reason/approver không phù hợp cho `xu_ly`.
- **Cách sửa:** Chỉ dùng kích thước thô đầu vào làm nguồn resolve Tóp/Loại hẳn; gom `qtyOther` vào `nan_loai_han`, bỏ `top_other` khỏi Kho, ẩn reason/approver cho luồng `xu_ly`, và giữ hit m3 theo chiều nghiệp vụ hiện hành.
- **Retrospective:** Thêm guard test không cho batch/out dims ảnh hưởng fallback, đồng thời đồng bộ PWA cache/APP_VERSION v562; không thay runtime/tests ngoài scope tài liệu này.

# 2026-12-09 � R� H9b/Xu?ng 1 B? date suggestion
- **M� t? l?i:** H9b pass; ph�t hi?n hai edge case ? date suggestion B? v� hai assertion PWA stale.
- **V? tr�:** `js/xuong2.js` x1BoSourceGroups/x1ChainSyncLinked; `tests/xuong1.test.mjs` G1/L13.
- **Nguy�n nh�n:** Chu?i ng�y kh�ng du?c validate n�n malformed date c� th? du?c so lexicographic tru?c loc fallback; khi ngu?n d?i sang thi?u ng�y th� sync kh�ng x�a ng�y cu; test G1/L13 k? v?ng cache v561 trong khi APP/cache l� v562.
- **C�ch s?a:** Chu?n h�a/validate ISO date tru?c sort/fallback; x�a ng�y g?i � khi ngu?n h?p l? kh�ng c� ng�y n?u dang ? add mode; d?ng b? literal test PWA sang v562 ch? trong batch test ri�ng, tr�nh s?a khi task H9b kh�ng y�u c?u PWA.
- **Retrospective:** H9b d?t nhung suite t?ng c�n 2 fail test cache v561, kh�ng ph?i regression H9b; kh�ng s?a PWA/cache theo y�u c?u r� r�ng.

- **M� t? l?i:** Two targeted Ep Van PWA cache assertions stayed at v561 while implementation bumped APP_VERSION/CACHE_NAME to v563.
- **V? tr�:** 	ests/x2-ep-van.test.mjs checks C?U TR�C sw.js and R15; sw.js/js/state.js are v563.
- **Nguy�n nh�n:** Test-only PWA literals were not synchronized during the later cache bump, so static checks compared to stale v561.
- **C�ch s?a:** Update both x2 test literals and their check labels to v563, then rerun the two targeted test files.
- **Retrospective:** When bumping PWA, search exact cache/version literals across focused suites and static assertions as well as sw.js/js/state.js.

# Ép Ván — per-shift data, compact history, PWA and ARIA
- **2026-12-09 — Mô tả lỗi:** Compact per-shift UI change must keep legacy shiftIdx 0, actual volume by shift, tab ARIA state synchronized, PWA APP_VERSION/CACHE_NAME bump together and exact test literals updated.

# Ép Ván — thu gọn đúng vùng + khôi phục chi tiết lượt ép
- **2026-12-09 — Mô tả lỗi:** Lỗi là ẩn toàn bộ chi tiết bản ghi thay vì chỉ khối tổng hợp ca; cách sửa đã khôi phục đầy đủ chi tiết lượt ép, thêm chip ca cho từng dòng, đưa Thành phẩm cạnh sự cố, bỏ min-width ngang 760px của Ep Van, bỏ tên công nhân chỉ trong implementation compact cũ, và đồng bộ bump PWA v565.

- **Mô tả lỗi:** Dropdown Kho Nan Xưởng 1 có thể append kích thước/nguyên liệu từ state dù không có trong summary.groups, tạo option ghost.
- **Vị trí:** js/xuong2.js x1KhoExportFormHtml, nhánh lineMaterialOptions và lineSizes.push(currentSize).
- **Nguyên nhân:** Option được dựng từ state fallback thay vì whitelist duy nhất từ unit kg + material + width + len.
- **Cách sửa:** Không append state-only material/size; normalize về rong/0 khi không còn trong summary; test stale state exact.
- **Retrospective:** Guard mọi option bằng exact key và bỏ option ghost.

# 2026-12-09 — UI smoke/record PASS sai trạng thái PWA v569
- **Mô tả lỗi:** UI từng báo PASS sớm khi width/length chips chưa xuất hiện; root state/init và stale matrix rendering làm chip/matrix không đồng bộ dữ liệu mới.
- **Vị trí:** Luồng khởi tạo/root state, khởi tạo chip mặc định và render ma trận trong UI width/length; Playwright smoke hiện tại.
- **Nguyên nhân:** PASS dựa test thiếu kiểm tra screenshot/DOM thực, chưa chặn state init/matrix stale hoặc yêu cầu chip width/length bắt buộc.
- **Cách sửa:** Mở rộng phạm vi theo broad category thay vì patch hẹp; khởi tạo chip mặc định ngay init; ép smoke Playwright desktop/mobile kiểm tra screenshot và DOM; không đổi source/test ngoài bản ghi handoff.
- **Kết quả:** PWA v569 pass nghiêm ngặt; Xuong1 210/210, Kho 136/136; desktop/mobile đều PASS; không thay source/test.
- **Quy tắc:** Lỗi UI rõ ràng từ screenshot được thực hiện trực tiếp, không hỏi lại; chỉ hỏi khi scope/business/data model không rõ hoặc cần phê duyệt.
﻿# Interceptor core — IndexedDB không được che lỗi ghi localStorage
- **Mô tả lỗi:** Interceptor core trả `undefined` hoặc viết IndexedDB trước localStorage, nên lỗi quota native bị che, luồng gọi tưởng đã lưu thành công nhưng native không ghi.
- **Vị trí:** `js/storage-adapter.js` `installCoreSetInterceptor` cho khóa trong `CORE_BY_KEY`.
- **Nguyên nhân:** Cũ `void repo.putKv(...)` và `return undefined`; không gọi native trước, hoặc fallback promise còn gọi native lại sau khi IndexedDB fail thay vì giữ exception native.
- **Cách sửa:** Với khóa core, gọi `nativeSetItem.call(this, key, json)` trước và giữ nguyên kết quả/exception quota; chỉ sau đó async `repo.putKv` để mirror IndexedDB, không ghi lại native trong promise callback.
- **Retrospective:** localStorage là phép ghi đồng bộ bắt buộc; IndexedDB là mirror bất đồng bộ best-effort. Không bắt hoặc đảo thứ tự lỗi native.


# Tổng Hợp Công hiển thị 0 giờ khi chưa có giờ máy
- **Mô tả lỗi:** Nhân viên có ngày công nhưng chưa có giờ máy → báo cáo hiển thị Giờ HC/TC = 0.
- **Vị trí:** `js/hr.js` `payLockScan`; `js/report-center.js` `buildPaySummaryReport`.
- **Nguyên nhân:** Chỉ lấy `actual.hc/tc` từ máy, không fallback giờ bố trí và không phân biệt thiếu giờ với 0 thật.
- **Cách sửa:** Fallback `plan.hc/plan.tc` khi máy không có giờ hợp lệ; thêm `hoursSource`/`missingDays`; báo cáo thêm cột Nguồn Giờ và hiển thị "—" khi hcMin=tcMin=0 và missingDays>0.
- **Retrospective:** Phân biệt "không có dữ liệu" với số 0 thật ở mọi báo cáo tổng hợp; kiểm tra nguồn dữ liệu theo từng dòng trước khi cộng tổng.


# 2026-12-16 — Core storage vẫn dual-write localStorage → QuotaExceeded
- **Mô tả lỗi:** Core domain vẫn ghi native localStorage trước khi putKv, nên localStorage đầy lại và mọi write lỗi QuotaExceeded.
- **Vị trí:** js/storage-adapter.js interceptor Storage.prototype; js/storage-audit.js runStorageAuditAction.
- **Nguyên nhân:** Dual-write native+IndexedDB; confirm(def.warn) bị chặn trong viewer/iframe.
- **Cách sửa:** kvCache + coreWriteChain; IndexedDB là nguồn chính, gỡ native core key sau migrate/restore; fallback native chỉ khi IndexedDB unavailable hoặc putKv persisted:false; bỏ confirm, chạy trực tiếp + toast + render lại.
- **Retrospective:** Test runtime với fake Storage.prototype + fake IndexedDB để khóa hồi quy quota; localCoreUsage phải đọc native method gốc.

# 2026-12-16 — Nút "Bộ Nhớ Máy" không phản hồi + banner Viewer đè tiêu đề modal
- **Mô tả lỗi:** Bấm nút dọn trong modal "Bộ Nhớ Máy" không có toast/render; banner "Chế độ Viewer" (z-index 99999) đè tiêu đề modal (10000).
- **Vị trí:** js/events.js (setup listener Bộ Nhớ Máy); js/auth.js (tạo #viewer-preview-banner).
- **Nguyên nhân:** `safeOn('sa-actions'/'btn-sa-persistent')` gắn lúc setup nhưng 2 phần tử này do `renderStorageAudit()` tạo động sau khi mở modal → listener chưa từng gắn. Banner z-index cao hơn modal.
- **Cách sửa:** Bỏ 2 safeOn động; event delegation `click` trên overlay tĩnh `#modal-storage-audit` xử lý `[data-sa-act]` (gọi runStorageAuditAction + renderStorageAudit) và `#btn-sa-persistent`. Hạ z-index banner xuống 9000.
- **Retrospective:** Phần tử do JS render động phải dùng delegation trên container tĩnh; overlay/banner phụ phải có z-index thấp hơn modal (10000). Test tĩnh cần kiểm delegation thay vì chỉ kiểm chuỗi safeOn.


# 2026-12-18 ? T?ch js/xuong2.js th?nh module con (Pha 2) ? l?i barrel/test
- **M? t? l?i:** (1) Barrel sinh export sai module khi d?ng modmap c? (syncX1LocThanhMode) ? SyntaxError import. (2) D?ng export nhi?u t?n (renderX2BoluongCalc, renderX2CutCalc?) b? g?n c? d?ng v?o 1 module. (3) Test ??c source c?n import path g?c ('./cloud.js', './permissions.js') v? export block cu?i file.
- **V? tr?:** js/xuong2.js, tests/helpers/xuong2-source.mjs, tests/rate-perm.test.mjs.
- **Nguy?n nh?n:** Mapping module kh?ng ??ng b? override; parse export block theo d?ng thay v? t?ch t?ng t?n; helper n?i barrel tr??c module n?n lastIndexOf('export {') tr? sai.
- **C?ch s?a:** Barrel gi? nguy?n import block g?c + 1 export block g?c ? cu?i, import t?n t? module con; helper n?i c?c module con r?i barrel cu?i; rate-perm d?ng readXuong2Source cho xuong2.
- **Retrospective:** Khi t?ch module, gi? barrel ch?a import/export g?c ?? test c?u tr?c chu?i c? v?n th?a; ki?m tra lastIndexOf/slice trong test tr??c khi ch?n th? t? n?i source.


# 2026-12-18 ? Pha 3 d?n HTML/CSS tab C?ng ?o?n SX
- **M? t? l?i:** Script x?a rule CSS theo offset l?m h?ng c? ph?p (m?t ngo?c/?? l?i m?nh selector) do parser t?nh selStart sai khi selector c? comment ph?a tr??c (c?ng k l?n 2) v? kh?ng x?t media context khi dedupe.
- **V? tr?:** styles.css (cleanup t?m), kh?ng ?nh h??ng code cu?i.
- **C?ch s?a:** Parse selector t?ch comment, offset ??ng (lastComment+2:0), dedupe theo mediaKey, ki?m tra brace depth=0 tr??c khi ghi; chuy?n 136 inline style l?p th?nh class .stage-u-* c? !important, gi? inline c?c style test-kh?a (x2-phu-pham J5, xuong2-boc-luong 140px) v? display:none do JS toggle.
- **Retrospective:** Khi s?a CSS b?ng offset ph?i ki?m tra brace balance v? diff; class thay inline ph?i d?ng !important ?? gi? nguy?n computed style.


# 2026-12-18 — Pha 6B: minify index.html trong build
- **Mô tả lỗi:** Minify HTML xóa comment làm test `tests/than-hoa.test.mjs` (P1–P5, P19) fail vì test cắt slice bằng `idxHtml.indexOf('MODAL 3: LOGIN')` nằm trong HTML comment; ngoài ra textarea nhiều dòng bị mất indent do xử lý theo dòng.
- **Vị trí:** `scripts/build.cjs` (`minifyHtml`), `tests/than-hoa.test.mjs` dòng ~1422.
- **Nguyên nhân:** Test dùng comment làm mốc cấu trúc; minify theo dòng không nhận ra raw block mở ở dòng trước.
- **Cách sửa:** Thay raw block bằng token trước khi trim/strip rồi khôi phục nguyên văn; đổi mốc slice trong test sang `id="modal-login"`.
- **Retrospective:** Khi minify HTML phải token hóa raw block (<script>/<style>/<textarea>/<pre>) trước; kiểm tra test có dùng HTML comment làm mốc không.


# 2026-12-18 — v606: lịch tăng ca đồng bộ lịch nghỉ + nút tạo đơn trên header modal
- **Mô tả lỗi:** (1) Sau khi duyệt đơn tăng ca, ô ngày không hiện trạng thái đã duyệt vì lịch render từ danh sách `filtered` (mặc định tab "Chờ duyệt") nên đơn vừa duyệt bị loại khỏi ô ngày/KPI. (2) Sửa `index.html` trực tiếp bị build ghi đè từ `index.src.html`.
- **Vị trí:** `js/hr-overtime.js` (`renderHrOvertimesTable`, `renderHrOvertimeCalendar`), `index.src.html` (toolbar tăng ca, header modal `#hr-detail-card`), `js/hr.js` (`hrOpenCard`/`hrCloseOpenCard`), `js/events.js`.
- **Cách sửa:** Lịch tháng là chế độ duy nhất, luôn render từ toàn bộ `state.hrOvertimes` (bỏ chip lọc/toggle/tìm kiếm); bố cục `hr-lcal-main`/`hr-lcal-side` 60/40, KPI + thanh tỷ lệ duyệt + thẻ tháng; thêm nút "+ Tạo đơn" ở header modal, toggle theo thẻ đang mở; luôn sửa `index.src.html` rồi chạy `node scripts/build.cjs`.
- **Retrospective:** Không sửa trực tiếp `index.html` (file build sinh ra); lịch/KPI phải tính từ toàn bộ dữ liệu, không dùng danh sách đã lọc theo tab trạng thái.
