// ═══════════════════════════════════════════════════════════
// js/hr.js — TAB NHÂN SỰ (Quản lý nhân sự)
// ───────────────────────────────────────────────────────────
// Gồm:
//   1. DANH SÁCH NHÂN VIÊN (thông tin cơ sở, thêm/sửa/xóa, lọc theo bộ phận,
//      kỹ năng — các vị trí có thể làm)
//   2. XIN NGHỈ PHÉP (gửi đơn; ban lãnh đạo (Admin/Ban Quản Lý) duyệt
//      Đồng ý / Không đồng ý)
//   3. THỐNG KÊ NGHỈ PHÉP + TOP NHÂN VIÊN THEO SỐ NGÀY NGHỈ
//   4. NHÂN SỰ CẦN — TUYỂN DỤNG (dữ liệu cho biểu đồ kiểm soát nhân sự)
//   5. CHẤM CÔNG & PHÂN VỊ THEO NGÀY (đi làm / vắng; "nghỉ có phép" suy ra
//      từ đơn nghỉ ĐÃ DUYỆT; phân vị trí theo kỹ năng từng người)
//   6. VỊ TRÍ LÀM VIỆC & KỸ NĂNG (danh mục vị trí; mỗi NV 1-nhiều vị trí)
//   7. THỐNG KÊ ĐI LÀM THEO THÁNG (ngày công, nghỉ phép, vắng, tỷ lệ đi làm)
// Lưu localStorage + đồng bộ mây (firePushSync) như các tab khác.
// ═══════════════════════════════════════════════════════════
import { firePushSync, initLucide, isReleaseMatched, mergeHrShifts, requireEditPermission, requirePayApply, requirePayLock } from './cloud.js';
import { trackDeleted } from './tombstone.js';
import { logDataChange } from './history.js';
import { STORAGE_KEY_HR_EMPLOYEES, STORAGE_KEY_HR_LEAVES, STORAGE_KEY_HR_RECRUITMENT, STORAGE_KEY_HR_POSNEEDS, STORAGE_KEY_HR_SHIFTS, STORAGE_KEY_HR_ASSIGN, STORAGE_KEY_HR_POSITIONS, STORAGE_KEY_HR_ATTENDANCE, STORAGE_KEY_HR_CHECKINS, STORAGE_KEY_HR_CI_ACKS, STORAGE_KEY_HR_PAY_ROWS, STORAGE_KEY_HR_PAY_LOCKS, STORAGE_KEY_HR_OVERTIMES, STORAGE_KEY_HR_CALENDAR, APP_VERSION, state } from './state.js';
import { STORAGE_KEY_HR_WORKER_EVALUATIONS } from './state.js';
import { canArea, canEditAnything, canPayLock } from './permissions.js';
import { escapeHTML, showToast } from './utils.js';
import { hideTreLoading, showTreLoading } from './loading.js'; // LOADING nông dân chặt tre — che lúc đọc file Excel
import * as repo from './repo.js'; // KHO DỮ LIỆU LỚN THEO THÁNG (IndexedDB)
import { ensureXlsx } from './xlsx-lazy.js'; // NẠP TRỄ SheetJS — đọc file Excel chờ nạp xong
import { initHrEmployees } from './hr-employees.js';
import { initHrLeaves } from './hr-leaves.js';
import { initHrAttendance } from './hr-attendance.js';
import { initHrBoard } from './hr-board.js';
import { initHrCi } from './hr-ci.js';
import { initHrPayroll } from './hr-payroll.js';
import { initHrShell } from './hr-shell.js';
import { initHrOvertime } from './hr-overtime.js';
import { convertSolar2Lunar, isoWeekOf } from './lunar.js';

  // ─── HẰNG SỐ NHÂN SỰ ────────────────────────────────────────────
  // Bộ phận cố định theo mô hình nhà máy — thứ tự này cũng dùng để SẮP XẾP
  // nhóm bộ phận trên bảng chấm công.
  // 21/10/2026 (yêu cầu người dùng): "Lò Hơi" GỘP VÀO "Cơ Điện" ⇒ còn 5 bộ
  // phận. Dữ liệu cũ được DI TRÚ một lần bằng migrateHrDeptMerge() (gọi trong
  // loadHrData + sau khi nạp bù IndexedDB + khi phục hồi backup). Dữ liệu vừa
  // về từ mây/file cũ vẫn được gom đúng nhờ hrDeptAliasOf().
  // ⚠ ĐỪNG NHẦM: "Lò hơi" ở tab NGUYÊN LIỆU (materialActiveLoc 'lo-hoi', cột
  // "Lò Hơi (TB/ngày)") là VỊ TRÍ NHẬP NGUYÊN LIỆU — KHÔNG gộp, KHÔNG đổi.
  const HR_DEPARTMENTS = ['Văn Phòng', 'Cơ Điện', 'QC', 'Xưởng 1', 'Xưởng 2'];
  const HR_DEPT_ALIAS = { 'Lò Hơi': 'Cơ Điện', 'Lò hơi': 'Cơ Điện', 'Lo Hoi': 'Cơ Điện', 'lo hoi': 'Cơ Điện' };
  // Bộ phận hiển thị sau khi gộp — nhận cả dữ liệu cũ chưa kịp di trú
  function hrDeptAliasOf(dept) {
    const raw = String(dept || '').trim();
    if (!raw) return raw;
    if (HR_DEPT_ALIAS[raw]) return HR_DEPT_ALIAS[raw];
    if (hrStripDiacritics(raw).toLowerCase() === 'lo hoi') return 'Cơ Điện';
    return raw;
  }
  // Đã kiểm tra di trú bộ phận trong phiên này chưa (tránh quét lại mảng lớn mỗi render)
  let hrDeptMergeChecked = false;
  const EMP_STATUS  = { active: 'Đang làm việc', pause: 'Tạm nghỉ', quit: 'Đã nghỉ việc' };
  const RECRUIT_STATUS = { open: 'Đang tuyển', done: 'Đã đủ người' };
  // Chấm công thủ công: đi làm / vắng. Riêng "Nghỉ có phép" KHÔNG lưu trùng —
  // suy ra trực tiếp từ đơn nghỉ đã duyệt (xem approvedLeaveOn).
  const ATT_STATUS = { work: 'Đi làm', absent: 'Vắng (không phép)' };

  // Duyệt/xóa đơn nghỉ: CHỈ Admin & Ban Quản Lý — xét theo VAI TRÒ (trước đây
  // dựa trên quyền "xem vùng nâng cao" nên editor được cấp riêng vẫn duyệt được).
  // Editor dù được cấp tab Nhân Sự cũng chỉ được TẠO đơn mới, không được duyệt/xóa.
  // ─── VẼ ICON LUCIDE THEO NHỊP (20/10/2026) ─────────────────────
  // TRƯỚC ĐÂY renderHrView gọi initLucide() 8 lần liên tiếp (mỗi hàm con 1
  // lần) ⇒ lucide quét lại DOM và tạo SVG nhiều lượt (1.559 icon/lần vẽ, đo
  // thật) — riêng phần này đã làm tab Nhân Sự giật trên điện thoại.
  // NAY: mọi chỗ chỉ GỌI HẸN 1 lần cho khung hình kế tiếp (gộp cả loạt vẽ).
  let hrIconRaf = 0;
  function hrScheduleIcons() {
    if (hrIconRaf) return;
    const raf = (typeof requestAnimationFrame === 'function')
      ? requestAnimationFrame
      : (cb => setTimeout(cb, 0));
    hrIconRaf = raf(() => {
      hrIconRaf = 0;
      try { initLucide(); } catch (e) { /* lỗi icon không chặn render */ }
    });
  }

  // ─── LƯU TRỮ LỚN THEO THÁNG (IndexedDB) — 20/10/2026 ────────────
  // 3 mảng lớn (bố trí / chấm công / giờ máy) tăng theo (số người × số ngày):
  // 120 người ≈ 2,6 MB/tháng. localStorage chỉ 5–10 MB nên KHÔNG thể lưu cả
  // nhiều năm (đầy sau 1–3 tháng ⇒ mất dữ liệu lần lưu kế tiếp). Nay:
  //   · IndexedDB lưu TỪNG THÁNG (js/repo.js) — chỉ ghi lại tháng ĐỔI
  //   · localStorage chỉ giữ CACHE 1 THÁNG gần nhất (17/11/2026 — cache 2 tháng
  //     ~5 MB từng ĐẦY HẠN MỨC localStorage một mình; dữ liệu đầy vẫn nằm
  //     IndexedDB + mây, mở app tự nạp bù nền)
  //   · Phần cũ tự nạp sau (không chặn boot) rồi vẽ lại nếu đang ở tab HR
  const HR_BIG_DOMAINS = ['hrAssignments', 'hrAttendance', 'hrCheckins'];
  const HR_CACHE_MONTHS = 1; // đồng bộ với repo.CACHE_MONTHS (js/repo.js)
  let hrHydrated = false;
  let hrHydrationPromise = null;
  let hrRepoWarned = false;
  function hrMonthKeyOf(rec) {
    return String((rec && (rec.date || rec.from || (rec.createdAt || '').slice(0, 10))) || '').slice(0, 7);
  }
  function hrMonthListBack(n) {
    const d = new Date(); const out = [];
    for (let i = 0; i < n; i++) {
      const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'));
    }
    return out;
  }
  function hrCacheSlice(arr) {
    const months = new Set(hrMonthListBack(HR_CACHE_MONTHS));
    return (arr || []).filter(r => {
      if (!r) return false;
      // ĐƠN NGHỈ / TĂNG CA: giữ theo KHOẢNG NGÀY (from..to), không theo tháng tạo đơn —
      // đơn gửi từ tháng trước cho ngày nghỉ tháng này vẫn phải còn trong cache.
      if (r.from || r.to) {
        const from = String(r.from || r.to || '').slice(0, 7);
        const to = String(r.to || r.from || '').slice(0, 7);
        if (!from || !to) return months.has(hrMonthKeyOf(r));
        for (const m of months) { if (m >= from && m <= to) return true; }
        return false;
      }
      return months.has(hrMonthKeyOf(r));
    });
  }
  // Gộp 2 nguồn theo id — bản có mốc updatedAt/createdAt MỚI HƠN thắng
  function hrRecStampOf(r) { return String((r && (r.updatedAt || r.createdAt)) || ''); }
  function hrMergeRecords(a, b) {
    const map = new Map();
    (a || []).forEach(r => { if (r && r.id) map.set(r.id, r); });
    (b || []).forEach(r => {
      if (!r || !r.id) return;
      const old = map.get(r.id);
      if (!old || hrRecStampOf(r) >= hrRecStampOf(old)) map.set(r.id, r);
    });
    return [...map.values()];
  }
  // SO SÁNH RẺ 2 MẢNG BẢN GHI (11/2026 — boot nhanh): trước đây dùng
  // JSON.stringify(merged) !== JSON.stringify(arr) — STRINGIFY KÉP cả miền lớn
  // (12 tháng Nhân sự ≈ chục MB) ⇒ máy yếu "treo" mỗi lần mở app. Nay: khác số
  // lượng / khác mốc thời gian → khác ngay; chỉ stringify TỪNG BẢN GHI khi 2 bản
  // nghi ngờ trùng mốc (rẻ hơn hàng chục lần, vẫn không bỏ sót thay đổi thật).
  function hrArrDiffers(a, b) {
    if (!a || !b) return a !== b;
    if (a.length !== b.length) return true;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue; // cùng tham chiếu — chắc chắn giống
      if (hrRecStampOf(a[i]) !== hrRecStampOf(b[i])) return true;
      try { if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) return true; }
      catch (e) { return true; } // không so được → coi như khác (an toàn: sẽ ghi)
    }
    return false;
  }
  function hrWriteLocalCache(dom) {
    const io = HR_DOMAIN_IO.find(x => x.dom === dom);
    if (!io) return;
    try { localStorage.setItem(io.key, JSON.stringify(hrCacheSlice(state[dom] || []))); } catch (e) {}
  }
  // Nạp phần dữ liệu cũ từ IndexedDB trước khi bật đồng bộ mây.
  function hrHydrateFromRepo() {
    if (!repo.available() || hrHydrated) return Promise.resolve(true);
    if (hrHydrationPromise) return hrHydrationPromise;
    hrHydrationPromise = repo.prime(HR_BIG_DOMAINS)
      .then(() => Promise.all(HR_BIG_DOMAINS.map(d => repo.loadDomain(d).then(arr => [d, arr]))))
      .then(pairs => {
        const writes = [];
        pairs.forEach(([dom, arr]) => {
          const local = state[dom] || [];
          const merged = arr.length ? hrMergeRecords(arr, local) : local;
          state[dom] = merged;
          if (hrArrDiffers(merged, arr) && merged.length) {
            writes.push(repo.putDomain(dom, merged, { dropMissing: true }));
          }
        });
        return Promise.all(writes).then(results => {
          const failed = results.find(r => !r || !r.persisted);
          if (failed) throw (failed.error || new Error('Không ghi được dữ liệu Nhân sự đã hợp nhất vào IndexedDB.'));
          hrHydrated = true;
          hrBumpIndex();
          // Dữ liệu bố trí nạp bù từ IndexedDB có thể còn nhãn cũ "Lò Hơi" ⇒ di trú
          try { migrateHrDeptMerge(); } catch (e) { console.error('[NHÂN SỰ] Không di trú được bộ phận cũ:', e); }
          HR_BIG_DOMAINS.forEach(d => { if (repo.healthy(d)) hrWriteLocalCache(d); });
          if (state.activeView === 'hr-view') { try { renderHrVisible(); } catch (e) { console.error('[NHÂN SỰ] Không vẽ lại được dữ liệu đã nạp:', e); } }
          return true;
        });
      })
      .catch(e => {
        console.error('[NHÂN SỰ] Không nạp/ghi bền được kho IndexedDB:', e);
        if (!hrRepoWarned) {
          hrRepoWarned = true;
          showToast('Không nạp hoặc lưu bền được toàn bộ dữ liệu Nhân Sự trên thiết bị. Dữ liệu chưa được xác nhận vẫn cần sao lưu/đồng bộ lại.', 'error');
        }
        return false;
      })
      .then(ok => {
        hrHydrationPromise = null;
        return ok;
      });
    return hrHydrationPromise;
  }

  // ─── GIỚI HẠN SỐ DÒNG BẢNG (20/10/2026) ────────────────────────
  // Bảng dài (nhân viên · chấm công · đối chiếu máy) trước đây render HẾT
  // mọi dòng ⇒ 1.559+ icon và layout nặng trên điện thoại. Nay mặc định
  // 200 dòng, bấm "Xem thêm" tăng 500 dòng (thuần phiên, không lưu máy).
  const HR_ROWS_PAGE = 200;
  const HR_ROWS_MORE = 500;
  const hrRowsLimit = { employees: HR_ROWS_PAGE, attendance: HR_ROWS_PAGE, ci: HR_ROWS_PAGE };
  function hrMoreRowHtml(kind, shown, total, colspan) {
    if (total <= shown) return '';
    const step = Math.min(HR_ROWS_MORE, total - shown);
    return `<tr class="hr-more-row"><td colspan="${colspan}" class="text-center" style="padding:10px;">` +
      `<button type="button" class="btn btn-outline btn-sm" onclick="app.hrShowMoreRows('${kind}')">` +
      `Xem thêm ${step} dòng (đang hiện ${shown}/${total})</button></td></tr>`;
  }
  function hrShowMoreRows(kind) {
    const k = hrRowsLimit[kind] ? kind : 'employees';
    hrRowsLimit[k] = (hrRowsLimit[k] || HR_ROWS_PAGE) + HR_ROWS_MORE;
    if (k === 'employees') renderHrEmployeesTable();
    else if (k === 'attendance') renderHrAttendanceCard();
    else if (k === 'ci') renderHrCheckinTable();
  }

  // ─── LƯU / NẠP DỮ LIỆU ──────────────────────────────────────────
  function hrGetReadOnlyRecoverySnapshot() {
    const keys = ['hrShifts', 'hrAssignments', 'hrAttendance', 'hrCheckins', 'hrEmployees', 'hrPositions'];
    const out = {};
    keys.forEach(k => {
      out[k] = Array.isArray(state[k]) ? state[k].map(r => r && typeof r === 'object' ? { ...r } : r) : [];
    });
    return out;
  }

  async function hrSaveRecoveryUnionToRepo(union) {
    if (!isReleaseMatched()) return false;
    if (!union || typeof union !== 'object') return false;
    const addCloudOnly = (key) => {
      const local = Array.isArray(state[key]) ? state[key] : [];
      const remote = Array.isArray(union[key]) ? union[key] : [];
      const ids = new Set(local.filter(r => r && r.id).map(r => r.id));
      state[key] = [...local, ...remote.filter(r => r && r.id && !ids.has(r.id))];
    };
    ['hrEmployees', 'hrPositions', 'hrAssignments', 'hrAttendance', 'hrCheckins', 'hrCiAcks', 'hrPayRows', 'hrPayLocks', 'hrOvertimes'].forEach(addCloudOnly);
    state.hrShifts = mergeHrShifts(
      Array.isArray(state.hrShifts) ? state.hrShifts : [],
      Array.isArray(union.hrShifts) ? union.hrShifts : []
    );
    hrBumpIndex();

    const localStores = [
      [STORAGE_KEY_HR_SHIFTS, state.hrShifts],
      [STORAGE_KEY_HR_ASSIGN, state.hrAssignments || []],
      [STORAGE_KEY_HR_EMPLOYEES, state.hrEmployees || []],
      [STORAGE_KEY_HR_POSITIONS, state.hrPositions || []],
      [STORAGE_KEY_HR_ATTENDANCE, state.hrAttendance || []],
      [STORAGE_KEY_HR_CHECKINS, state.hrCheckins || []],
      [STORAGE_KEY_HR_CI_ACKS, state.hrCiAcks || []],
      [STORAGE_KEY_HR_PAY_ROWS, state.hrPayRows || []],
      [STORAGE_KEY_HR_PAY_LOCKS, state.hrPayLocks || []],
      [STORAGE_KEY_HR_OVERTIMES, state.hrOvertimes || []],
    ];
    localStores.forEach(([key, value]) => {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
    });

    const writes = [];
    ['hrAssignments', 'hrAttendance', 'hrCheckins', 'hrCiAcks', 'hrPayRows', 'hrPayLocks', 'hrOvertimes'].forEach(dom => {
      try {
        writes.push(Promise.resolve(repo.putDomain(dom, state[dom] || [], { dropMissing: false })));
      } catch (e) {}
    });
    await Promise.all(writes);
    return true;
  }

  function loadHrData() {
    try { state.hrEmployees  = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_EMPLOYEES))  || []; } catch (e) { state.hrEmployees  = []; }
    try { state.hrLeaves     = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_LEAVES))     || []; } catch (e) { state.hrLeaves     = []; }
    try { state.hrRecruitment = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_RECRUITMENT)) || []; } catch (e) { state.hrRecruitment = []; }
    try { state.hrPositionNeeds = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_POSNEEDS)) || []; } catch (e) { state.hrPositionNeeds = []; }
    try { state.hrShifts = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_SHIFTS)) || []; } catch (e) { state.hrShifts = []; }
    try { state.hrAssignments = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_ASSIGN)) || []; } catch (e) { state.hrAssignments = []; }
    try { state.hrPositions  = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_POSITIONS))  || []; } catch (e) { state.hrPositions  = []; }
    try { state.hrAttendance = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_ATTENDANCE)) || []; } catch (e) { state.hrAttendance = []; }
    try { state.hrCheckins   = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_CHECKINS))   || []; } catch (e) { state.hrCheckins   = []; }
    try { state.hrCiAcks     = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_CI_ACKS))    || []; } catch (e) { state.hrCiAcks     = []; }
    if (!Array.isArray(state.hrCiAcks)) state.hrCiAcks = [];
    // DÒNG CÔNG ĐÃ XỬ LÝ + BẢN CHỐT CÔNG (20/10/2026)
    try { state.hrPayRows = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_PAY_ROWS)) || []; } catch (e) { state.hrPayRows = []; }
    if (!Array.isArray(state.hrPayRows)) state.hrPayRows = [];
    try { state.hrPayLocks = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_PAY_LOCKS)) || []; } catch (e) { state.hrPayLocks = []; }
    if (!Array.isArray(state.hrPayLocks)) state.hrPayLocks = [];
    try { state.hrOvertimes  = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_OVERTIMES))  || []; } catch (e) { state.hrOvertimes  = []; }
    // Lịch làm việc theo tháng (ngày nghỉ/lễ) — object theo khóa 'YYYY-MM'
    try { state.hrWorkCalendar = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_CALENDAR)) || {}; } catch (e) { state.hrWorkCalendar = {}; }
    if (!state.hrWorkCalendar || typeof state.hrWorkCalendar !== 'object') state.hrWorkCalendar = {};
    try { state.hrWorkerEvaluations = JSON.parse(localStorage.getItem(STORAGE_KEY_HR_WORKER_EVALUATIONS)) || []; } catch (e) { state.hrWorkerEvaluations = []; }
    if (!Array.isArray(state.hrWorkerEvaluations)) state.hrWorkerEvaluations = [];
    // Hoàn tất nạp từ IndexedDB trước khi khởi tạo đồng bộ; sau đó áp dụng
    // migration cho cả chế độ fallback khi IndexedDB không khả dụng.
    return hrHydrateFromRepo().then(() => {
      try { migrateHrDeptMerge(); }
      catch (e) { console.error('[NHÂN SỰ] Không di trú được bộ phận cũ:', e); }
      // Di trú cấu hình CA THEO MỐC HIỆU LỰC (11/2026): dán effectiveFrom +
      // versions cho dữ liệu cũ, dọn giá trị nghỉ rác — KHÔNG đổi giờ đang dùng.
      try { migrateShiftEffectiveDates(); }
      catch (e) { console.error('[NHÂN SỰ] Không di trú được cấu hình ca:', e); }
      if (hrReconcileAllAssignmentEnds()) saveHrData(['hrAssignments']);
      try { backfillOvertimeAssignments(); }
      catch (e) { console.error('[NHÂN SỰ] Không bù được vị trí tăng ca tháng 12:', e); }
      return true;
    });
  }

  // ─── BÙ VỊ TRÍ TĂNG CA THÁNG 12/2026 ────────────────────────────
  // Trước bản sửa này, duyệt đơn TC có chọn "Vị trí tăng ca" nhưng nhân viên
  // chưa được bố trí vị trí đó trong ngày → không tạo dòng phân công, không
  // điền giờ kết thúc. Quét các đơn đã duyệt trong tháng 12/2026 và áp dụng
  // đúng logic mới (tạo mới / cập nhật). Idempotent: đơn đã có dòng phân công
  // mang overtimeId của nó thì bỏ qua; đơn không chọn vị trí thì giữ nguyên.
  function overtimeBackfillCandidates() {
    const monthPrefix = '2026-12';
    return (state.hrOvertimes || []).filter(ot => {
      if (!ot || !ot.id || !ot.employeeId || !ot.date || !ot.end) return false;
      if (String(ot.date).slice(0, 7) !== monthPrefix) return false;
      if (overtimeNormalizedStatus(ot) !== 'approved') return false;
      const positionId = String(ot.overtimePositionId || '').trim();
      const positionName = String(ot.overtimePositionName || '').trim();
      if (!positionId && !positionName) return false;
      return !(state.hrAssignments || []).some(a =>
        a && a.employeeId === ot.employeeId && a.date === ot.date && a.overtimeId === ot.id);
    });
  }

  function backfillOvertimeAssignments() {
    hrOvertimeBackfillChecked = true;
    let applied = 0;
    overtimeBackfillCandidates().forEach(ot => {
      const proposal = overtimeAssignmentProposal(ot);
      if (!proposal || (proposal.type !== 'update' && proposal.type !== 'create')) return;
      const result = applyOvertimeAssignmentSync(ot);
      if (result.ok) applied++;
    });
    if (applied > 0) {
      saveHrData(['hrAssignments', 'hrAttendance']);
      try { showToast(`Đã bù vị trí tăng ca cho ${applied} đơn tháng 12/2026.`, 'info'); } catch (e) {}
    }
    return applied;
  }

  // Dữ liệu về muộn từ mây/backup sau lúc boot → thử bù 1 lần khi vẽ thẻ TC.
  let hrOvertimeBackfillChecked = false;
  function ensureOvertimeBackfill() {
    if (hrOvertimeBackfillChecked) return 0;
    if (!overtimeBackfillCandidates().length) return 0;
    hrOvertimeBackfillChecked = true;
    return backfillOvertimeAssignments();
  }

  // ─── DI TRÚ BỘ PHẬN: "Lò Hơi" → "Cơ Điện" (21/10/2026) ──────────
  // Đổi nhãn bộ phận ở 5 miền dữ liệu + cấu hình ca. KHÔNG xóa bản ghi nào
  // (chỉ đổi `department`), KHÔNG đụng 'lo-hoi' của tab Nguyên Liệu.
  // Idempotent: lần chạy sau không còn bản ghi nào đổi ⇒ không ghi localStorage.
  function migrateHrDeptMerge() {
    const NEW = 'Cơ Điện';
    const touched = [];
    const fixList = (list, dom) => {
      let n = 0;
      (list || []).forEach(r => {
        if (!r) return;
        const cur = String(r.department || '').trim();
        if (!cur || cur === NEW) return;
        if (hrDeptAliasOf(cur) !== NEW) return;
        r.department = NEW;
        r.updatedAt = new Date().toISOString();   // để máy khác nhận đúng bản mới (quy tắc 65)
        n++;
      });
      if (n) touched.push(dom);
      return n;
    };
    const nEmp  = fixList(state.hrEmployees, 'hrEmployees');
    const nPos  = fixList(state.hrPositions, 'hrPositions');
    const nNeed = fixList(state.hrPositionNeeds, 'hrPositionNeeds');
    const nRec  = fixList(state.hrRecruitment, 'hrRecruitment');
    const nAsg  = fixList(state.hrAssignments, 'hrAssignments');
    // CẤU HÌNH CA (khoá theo bộ phận): chỉ có Lò Hơi → đổi id; có cả 2 → giữ
    // Cơ Điện, bỏ Lò Hơi (giờ công lịch sử sẽ tính theo cấu hình Cơ Điện).
    let shiftMerged = false;
    const shifts = state.hrShifts || [];
    const oldCfg = shifts.find(s => s && hrDeptAliasOf(s.id) === NEW && s.id !== NEW);
    const newCfg = shifts.find(s => s && s.id === NEW);
    if (oldCfg) {
      shiftMerged = true;
      if (!newCfg) oldCfg.id = NEW;
      else state.hrShifts = shifts.filter(s => s !== oldCfg);
      touched.push('hrShifts');
    }
    if (state.hrBoardDept && hrDeptAliasOf(state.hrBoardDept) !== state.hrBoardDept) {
      state.hrBoardDept = hrDeptAliasOf(state.hrBoardDept);
    }
    if (!touched.length) return 0;
    saveHrData([...new Set(touched)]);
    const parts = [];
    if (nEmp)  parts.push(`${nEmp} nhân viên`);
    if (nPos)  parts.push(`${nPos} vị trí`);
    if (nNeed) parts.push(`${nNeed} dòng nhu cầu`);
    if (nRec)  parts.push(`${nRec} nhu cầu tuyển`);
    if (nAsg)  parts.push(`${nAsg} lượt bố trí`);
    try {
      showToast(`Đã gộp bộ phận "Lò Hơi" vào "Cơ Điện"${parts.length ? ': ' + parts.join(' · ') : ''}.`, 'info');
      if (shiftMerged) showToast('Cấu hình ca của "Lò Hơi" đã gộp vào "Cơ Điện" — kiểm tra lại giờ ca ở Cài Đặt Ca.', 'info');
    } catch (e) { /* toast không chặn */ }
    return nEmp + nPos + nNeed + nRec + nAsg;
  }

  // ─── LƯU DỮ LIỆU NHÂN SỰ — CHỈ GHI KEY ĐÃ ĐỔI (20/10/2026) ──────
  // TRƯỚC ĐÂY mỗi thao tác nhỏ (thêm 1 người vào ô bố trí, thêm 1 vị trí…)
  // đều GHI LẠI CẢ 12 key localStorage (mảng bố trí/chấm công/chấm máy có
  // thể vài MB) + ghi lịch sử 12 miền ⇒ 1 cú bấm mất ~1 giây (đo thật:
  // 963 ms cho thêm bố trí, 826 ms cho thêm vị trí).
  // NAY: chỉ ghi + ghi lịch sử ĐÚNG key thay đổi. Không truyền tham số =
  // giữ nguyên hành vi cũ (ghi tất cả) nên mọi chỗ gọi cũ vẫn đúng.
  const HR_DOMAIN_IO = [
    { dom: 'hrEmployees',     key: STORAGE_KEY_HR_EMPLOYEES,  get: () => state.hrEmployees,     def: [] },
    { dom: 'hrLeaves',        key: STORAGE_KEY_HR_LEAVES,     get: () => state.hrLeaves,        def: [] },
    { dom: 'hrRecruitment',   key: STORAGE_KEY_HR_RECRUITMENT, get: () => state.hrRecruitment,  def: [] },
    { dom: 'hrPositionNeeds', key: STORAGE_KEY_HR_POSNEEDS,   get: () => state.hrPositionNeeds, def: [] },
    { dom: 'hrShifts',        key: STORAGE_KEY_HR_SHIFTS,     get: () => state.hrShifts,        def: [] },
    { dom: 'hrAssignments',   key: STORAGE_KEY_HR_ASSIGN,     get: () => state.hrAssignments,   def: [] },
    { dom: 'hrPositions',     key: STORAGE_KEY_HR_POSITIONS,  get: () => state.hrPositions,     def: [] },
    { dom: 'hrAttendance',    key: STORAGE_KEY_HR_ATTENDANCE, get: () => state.hrAttendance,    def: [] },
    { dom: 'hrCheckins',      key: STORAGE_KEY_HR_CHECKINS,   get: () => state.hrCheckins,      def: [] },
    { dom: 'hrCiAcks',        key: STORAGE_KEY_HR_CI_ACKS,    get: () => state.hrCiAcks,        def: [] },
    { dom: 'hrPayRows',       key: STORAGE_KEY_HR_PAY_ROWS,   get: () => state.hrPayRows,       def: [] },
    { dom: 'hrPayLocks',      key: STORAGE_KEY_HR_PAY_LOCKS,  get: () => state.hrPayLocks,      def: [] },
    { dom: 'hrOvertimes',     key: STORAGE_KEY_HR_OVERTIMES,  get: () => state.hrOvertimes,     def: [] },
    { dom: 'hrWorkCalendar',  key: STORAGE_KEY_HR_CALENDAR,    get: () => state.hrWorkCalendar, def: {} },
    { dom: 'hrWorkerEvaluations', key: STORAGE_KEY_HR_WORKER_EVALUATIONS, get: () => state.hrWorkerEvaluations, def: [] }
  ];
  let hrQuotaWarned = false;
  function reportHrRepoFailure(io, value, error) {
    console.error('[NHÂN SỰ] Không ghi bền được ' + io.dom + ' vào IndexedDB:', error);
    try {
      localStorage.setItem(io.key, JSON.stringify(value == null ? io.def : value));
    } catch (fallbackError) {
      console.error('[NHÂN SỰ] Không thể giữ bản dự phòng localStorage cho ' + io.dom + ':', fallbackError);
      showToast('Không ghi được dữ liệu Nhân Sự vào IndexedDB hoặc bộ nhớ dự phòng. Hãy xuất dữ liệu ngay và kiểm tra dung lượng thiết bị.', 'error');
      return;
    }
    if (!hrRepoWarned) {
      hrRepoWarned = true;
      showToast('Kho Nhân Sự IndexedDB đang lỗi; dữ liệu được giữ tạm trong localStorage trên thiết bị này. Chưa thể bảo đảm đồng bộ đầy đủ.', 'error');
    }
  }
  function saveHrData(keys) {
    const want = Array.isArray(keys) && keys.length ? keys : HR_DOMAIN_IO.map(x => x.dom);
    const changed = [];
    const persistenceWrites = [];
    want.forEach(dom => {
      const io = HR_DOMAIN_IO.find(x => x.dom === dom);
      if (!io) return;
      const val = io.get();
      const isBig = HR_BIG_DOMAINS.indexOf(dom) !== -1;
      const repoWasHealthy = isBig && repo.healthy(dom);
      if (isBig) {
        try {
          const write = repo.putDomain(dom, val || [], { dropMissing: hrHydrated });
          persistenceWrites.push(Promise.resolve(write).then(result => {
            if (!repo.available() || (result && result.persisted)) {
              if (result && result.persisted && hrHydrated) hrWriteLocalCache(dom);
              return;
            }
            reportHrRepoFailure(io, val, (result && result.error) || repo.lastWriteErrorRef());
          }).catch(error => reportHrRepoFailure(io, val, error)));
        } catch (error) {
          persistenceWrites.push(Promise.resolve().then(() => reportHrRepoFailure(io, val, error)));
        }
      }
      // Miền LỚN: localStorage chỉ giữ cache 1 tháng gần nhất (mở app nhanh),
      // toàn bộ dữ liệu nằm ở IndexedDB theo tháng (xem hrHydrateFromRepo).
      const payload = (isBig && repoWasHealthy) ? hrCacheSlice(val) : (val == null ? io.def : val);
      try {
        localStorage.setItem(io.key, JSON.stringify(payload));
      } catch (e) {
        // Hết dung lượng localStorage (dữ liệu nhiều năm): KHÔNG chặn thao tác —
        // dữ liệu vẫn nằm trong state + mây; cảnh báo 1 lần để Admin biết.
        if (!hrQuotaWarned) {
          hrQuotaWarned = true;
          console.warn('[NHÂN SỰ] localStorage đã đầy — không ghi được key ' + io.key, e);
          try { showToast('Bộ nhớ trình duyệt đã đầy — dữ liệu Nhân Sự vẫn được giữ trên máy và đồng bộ mây, nhưng nên xuất file sao lưu.', 'error'); } catch (e2) {}
        }
      }
      changed.push(dom);
    });
    if (changed.length) logDataChange(changed);
    hrBumpIndex();   // dữ liệu đổi → chỉ mục tra cứu dựng lại ở lần đọc kế tiếp
    firePushSync();  // đồng bộ lên mây nếu online
    return Promise.all(persistenceWrites);
  }

  // ─── CHỈ MỤC TRA CỨU O(1) (20/10/2026) ──────────────────────────
  // TRƯỚC ĐÂY: hrEmpById / hrPosById / attRecordOf / checkinRecordOf /
  // approvedLeaveOn đều là .find() TUYẾN TÍNH và bị gọi BÊN TRONG vòng lặp
  // (computeAttendanceStats: 150 NV × 31 ngày × 13.500 bản ghi ≈ 62 TRIỆU
  // phép so sánh ⇒ 227 ms mỗi lần vẽ tab Nhân Sự; renderHrAttendanceCard
  // 110 ms; hrAssignmentsOf gọi lại theo từng dòng).
  // NAY: Map chỉ mục, CHỈ dựng lại khi tham chiếu mảng / độ dài đổi hoặc
  // sau khi lưu (hrBumpIndex). Map giữ THAM CHIẾU bản ghi nên sửa tại chỗ
  // (a.status = 'work') vẫn thấy ngay; thay cả phần tử thì hrBumpIndex lo.
  let hrIdxGen = 0;
  const hrIdx = { emp: null, pos: null, att: null, ci: null, leave: null, asgDate: null };
  function hrBumpIndex() { hrIdxGen++; }
  // Phiên bản dữ liệu Nhân sự — module khác (vd js/xuong2/core.js) dùng để
  // tự xóa cache tra cứu khi dữ liệu Nhân sự thay đổi.
  function hrDataVersion() { return hrIdxGen; }
  function hrIdxValid(cache, list) {
    return !!cache && cache.src === list && cache.len === list.length && cache.gen === hrIdxGen;
  }

  // Danh sách bố trí của MỘT NGÀY (gọi rất nhiều lần khi vẽ bảng chấm công)
  function hrAssignmentsOf(date, positionId) {
    const list = state.hrAssignments || [];
    if (!hrIdxValid(hrIdx.asgDate, list)) {
      const map = new Map();
      const posMap = new Map();
      list.forEach(a => {
        if (!a || !a.date) return;
        if (!map.has(a.date)) map.set(a.date, []);
        map.get(a.date).push(a);
        if (a.positionId != null) {
          const posKey = `${String(a.date)}\u001f${String(a.positionId)}`;
          if (!posMap.has(posKey)) posMap.set(posKey, []);
          posMap.get(posKey).push(a);
        }
      });
      hrIdx.asgDate = { src: list, len: list.length, gen: hrIdxGen, map, posMap };
    }
    if (positionId != null) {
      const posKey = `${String(date)}\u001f${String(positionId)}`;
      return hrIdx.asgDate.posMap.get(posKey) || [];
    }
    const day = hrIdx.asgDate.map.get(date) || [];
    return day;
  }

  // Chấm công 1 người 1 ngày
  function attRecordOfMap() {
    const list = state.hrAttendance || [];
    if (!hrIdxValid(hrIdx.att, list)) {
      const map = new Map();
      list.forEach(a => { if (a && a.employeeId) map.set(`${a.employeeId}|${a.date}`, a); });
      hrIdx.att = { src: list, len: list.length, gen: hrIdxGen, map };
    }
    return hrIdx.att.map;
  }
  // Giờ máy chấm công 1 người 1 ngày
  function checkinRecordOfMap() {
    const list = state.hrCheckins || [];
    if (!hrIdxValid(hrIdx.ci, list)) {
      const map = new Map();
      list.forEach(c => { if (c && c.employeeId) map.set(`${c.employeeId}|${c.date}`, c); });
      hrIdx.ci = { src: list, len: list.length, gen: hrIdxGen, map };
    }
    return hrIdx.ci.map;
  }
  // Đơn nghỉ theo nhân viên (mỗi người vài đơn — duyệt tuần tự)
  function fmtDateDMY(iso) {
    if (!iso) return '—';
    const [y, m, d] = String(iso).split('-');
    return d && m ? `${d}/${m}/${y}` : iso;
  }
  // Số ngày nghỉ = số ngày từ "từ ngày" → "đến ngày" (gộp cả 2 đầu)
  // ─── THỜI GIAN NGHỈ: cả ngày / nửa ngày (0.5) / theo giờ ─────────
  // 1 ngày làm việc chuẩn = 8 giờ. Chế độ "theo giờ" quy đổi ra ngày lẻ
  // (VD: 4 giờ = 0.5 ngày) để thống kê ngày nghỉ vẫn cộng đúng.
  // Nhãn dạng chữ (toast/thống kê): "3 ngày" | "0.5 ngày" | "4 giờ (≈ 0.5 ngày)"
  // Nhãn dạng HTML cho bảng đơn nghỉ (bản ghi cũ không có durationMode → như trước)
  // Đồng bộ UI form theo chế độ thời gian đã chọn:
  //  - "Cả ngày": chọn khoảng từ ngày → đến ngày (như cũ)
  //  - "Nửa ngày" / "Theo giờ": nghỉ TRONG MỘT ngày → khóa "Đến ngày" = "Từ ngày";
  //    riêng "Theo giờ" hiện thêm ô nhập số giờ.
  // Hôm nay theo GIỜ MÁY (yyyy-mm-dd) — không dùng toISOString (UTC) để tránh lệch ngày buổi tối
  function hrTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  // Cộng/trừ n ngày trên chuỗi yyyy-mm-dd (đi qua Date địa phương, an toàn timezone)
  function hrShiftDateISO(iso, days) {
    const [y, m, d] = String(iso).split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  // ─── RENDER TOÀN TAB ────────────────────────────────────────────
  // ─── VẼ TAB NHÂN SỰ THEO TỪNG PHẦN (20/10/2026) ─────────────────
  // renderHrView() KHÔNG tham số = vẽ ĐỦ 12 bảng (giữ nguyên hành vi cũ cho
  // test + các luồng nhập liệu lớn). Truyền mảng phần (vd ['employees']) thì
  // CHỈ vẽ phần đó → dùng cho renderAll()/switchView() để không phải dựng lại
  // 12 bảng + 1.559 icon mỗi lần đồng bộ mây (trước đây 671 ms/lần).
  const HR_RENDER_PARTS = ['employees', 'attendance', 'checkin', 'positions', 'leaves', 'overtime', 'stats', 'evaluation', 'recruitment', 'posneeds', 'pay'];
  // Giữ modal đồng bộ tăng ca nếu đơn đang chờ vẫn còn trong danh sách và còn editable;
  // nếu đơn đã bị xóa/hủy thì đóng modal thay vì bật lại.
  function hrPreserveOvertimeSyncModal() {
    const pending = window.__pendingOtSync;
    if (!pending) return;
    const otId = pending.ot && pending.ot.id;
    const stillEditable = !!otId && (state.hrOvertimes || []).some(o =>
      o && o.id === otId && overtimeIsEditableStatus(o));
    if (!stillEditable) {
      closeOvertimeSyncModal();
      return;
    }
    const syncModal = document.getElementById('modal-overtime-sync');
    if (syncModal) syncModal.classList.add('show');
  }
  function renderHrView(parts) {
    const all = !Array.isArray(parts);
    const has = p => all || parts.indexOf(p) !== -1;
    populateHrSelects();
    if (has('employees')) renderHrEmployeesTable();
    if (has('attendance')) renderHrAttendanceCard();
    if (has('checkin')) renderHrCheckinTable();
    if (has('positions')) renderHrPositionsTable();
    if (has('leaves')) { renderHrLeavesTable(); renderHrLeaveStats(); }
    if (has('overtime')) renderHrOvertimesTable();
    if (has('stats')) renderHrAttendanceStats();
    if (has('evaluation') && (Array.isArray(parts) || (openDetailCard && openDetailCard.id === 'hr-worker-eval-card'))) {
      renderWorkerEvaluation();
    }
    if (has('recruitment')) renderHrRecruitmentTable();
    if (has('posneeds')) renderPositionNeedsTable();
    // THẺ CHỐT CÔNG: chỉ quét tháng khi ĐƯỢC YÊU CẦU (mở thẻ) hoặc thẻ đang mở —
    // tránh quét toàn bộ tháng 2 lần cho mỗi lần render toàn tab (quy tắc 86).
    if (has('pay') && (Array.isArray(parts) || hrPayCardIsOpen())) renderHrPayCard();
    // Bảng bố trí + đếm trên thẻ + dock: luôn cập nhật (đều nhẹ)
    renderHrBoard();
    updateHrCardGrid();
    hrDockRender();     // đồng bộ trạng thái dock 3 cấp (Home → nhóm → thẻ)
    syncHrMiniActive();
    hrScheduleIcons();
    // Bảo toàn modal đồng bộ tăng ca đang chờ người dùng xác nhận qua lần vẽ lại
    try { hrPreserveOvertimeSyncModal(); } catch (e) {}
  }

  // Vẽ ĐÚNG phần đang mở (thẻ chi tiết nào đang pop-up) — dùng cho renderAll
  // và switchView. Không có thẻ nào mở → chỉ vẽ bảng bố trí + đếm + dock.
  function hrCardRenderParts(cardId) {
    // 21/10/2026 — SỬA LỖI "MỞ THẺ TRỐNG": map cũ dùng id KHÔNG khớp id thật
    // trong index.html (vd 'hr-posneeds-card' vs 'hr-posneed-card') ⇒
    // hrOpenCard gọi renderHrView([]) → không vẽ phần nào. Nay map theo ĐÚNG id
    // của thẻ, giữ alias id cũ, và id lạ thì vẽ ĐỦ (không bao giờ trả rỗng).
    const map = {
      // id THẬT trong index.html
      'hr-emp-card': ['employees'],
      'hr-att-card': ['attendance'],
      'hr-ci-card': ['checkin'],
      'hr-pos-card': ['positions'],
      'hr-leave-card': ['leaves'],
      'hr-ot-card': ['overtime'],
      'hr-stats-card': ['leaves'],          // Thống kê nghỉ phép (bảng + top)
      'hr-att-stats-card': ['stats'],       // Thống kê đi làm theo tháng
      'hr-worker-eval-card': ['evaluation'],
      'hr-recruit-card': ['recruitment'],
      'hr-posneed-card': ['posneeds'],      // Sơ đồ bong bóng 3 cấp
      'hr-pay-card': ['pay'],
      // alias id CŨ (giữ để tương thích)
      'hr-employees-card': ['employees'],
      'hr-attendance-card': ['attendance'],
      'hr-checkin-card': ['checkin'],
      'hr-positions-card': ['positions'],
      'hr-leaves-card': ['leaves'],
      'hr-overtime-card': ['overtime'],
      'hr-recruitment-card': ['recruitment'],
      'hr-posneeds-card': ['posneeds']
    };
    // Không có thẻ nào đang mở ⇒ chỉ vẽ bảng bố trí + đếm + dock (như cũ,
    // tránh vẽ lại 12 bảng mỗi lần đồng bộ mây — quy tắc 86).
    if (!cardId) return [];
    // Thẻ LẠ (không có trong map) → vẽ ĐỦ phần (trước đây trả [] làm thẻ trống trơn)
    return map[cardId] || HR_RENDER_PARTS.slice();
  }
  function renderHrVisible() {
    const cardId = openDetailCard ? openDetailCard.id : '';
    renderHrView(hrCardRenderParts(cardId));
  }

  // Sau thao tác BỐ TRÍ / VỊ TRÍ: chỉ vẽ lại bảng bố trí + đếm + dock.
  // TRƯỚC ĐÂY gọi renderHrView() (12 bảng) ⇒ thêm 1 người vào 1 ô mất 963 ms
  // và thêm 1 vị trí mất 826 ms (đo thật) — dù chỉ 1 ô đổi.
  function renderHrAfterBoardChange() {
    // Bảng "Nhân sự cần tại vị trí" tự nạp vị trí mới / cập nhật tên — rất nhẹ
    renderPositionNeedsTable();
    renderHrBoard();
    updateHrCardGrid();
    syncHrMiniActive();
    hrScheduleIcons();
  }

  // Điền danh sách nhân viên vào select đơn nghỉ + select lọc bộ phận.
  // QUAN TRỌNG: giữ nguyên lựa chọn đang có (cur) qua các lần render lại —
  // nếu không, mỗi lần đổi bộ lọc (gọi renderHrView) select "Bộ phận" bị xây
  // lại và snap về "Tất Cả" khiến bộ lọc tưởng như không hoạt động.
  function populateHrSelects() {
    ['hr-emp-filter-dept', 'hr-recruit-filter-dept', 'hr-att-filter-dept', 'hr-ci-filter-dept', 'hr-attstats-filter-dept'].forEach(selId => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = '<option value="all">Tất Cả Bộ Phận</option>' +
        HR_DEPARTMENTS.map(d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join('');
      if (cur) sel.value = cur;
    });
    const evalDept = document.getElementById('hr-eval-filter-dept');
    if (evalDept) {
      const cur = evalDept.value;
      const depts = HR_DEPARTMENTS.filter(d => d !== 'Văn Phòng');
      evalDept.innerHTML = '<option value="all">Tất Cả Bộ Phận (trừ Văn Phòng)</option>' +
        depts.map(d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join('');
      if (cur && depts.includes(cur)) evalDept.value = cur;
      else evalDept.value = 'all';
    }
  }

  // ─── 1) DANH SÁCH NHÂN VIÊN ──────────────────────────────────────
  // Ẩn/hiện ô "Ngày Nghỉ Việc" theo Trạng Thái (chỉ hiện khi "Đã nghỉ việc")
  // ─── KỸ NĂNG NHÂN VIÊN (vị trí có thể làm) TRONG MODAL NHÂN VIÊN ──
  // Nhóm chip tick: bấm chọn nhiều vị trí; chip "on" = đã chọn.
  // Vị trí hiển thị THEO BỘ PHẬN đang chọn của nhân viên (+ vị trí chưa phân
  // bộ phận + những kỹ năng đã chọn trước đó để vẫn bỏ tick được).
  // ─── Ô GỢI Ý NHÂN VIÊN (COMBOBOX) TRONG FORM XIN NGHỈ PHÉP ──────
  // Gõ tên / mã NV / SĐT → lọc không phân biệt dấu → bấm chọn (hoặc ↑↓ Enter)
  // Chọn 1 nhân viên từ danh sách gợi ý
  // Điều hướng bằng bàn phím: ↑↓ di chuyển, Enter chọn, Esc đóng
  // ─── 2) XIN NGHỈ PHÉP ────────────────────────────────────────────
  // ═══ 2b) ĐĂNG KÝ TĂNG CA (mini card tương đồng "Xin Nghỉ Phép") ═══
  // Người đăng ký nhập GIỜ DỰ KIẾN (từ → đến). Giờ tăng ca THỰC TẾ KHÔNG
  // lưu cứng — tự tính từ Bảng bố trí vị trí theo ngày (hrAssignments):
  // khi giờ làm được cập nhật lại (sự cố, kéo dài ca) thì số giờ TC hiển
  // thị tự thay đổi theo (overtimeActualMin + hrSplitHoursHC).
  // Giờ TC THỰC TẾ (phút) của 1 đăng ký: tổng phần NGOÀI ca chuẩn của các
  // lượt gán người đó trong ngày trên Bảng bố trí. Chưa có dữ liệu → 0.
  // Giờ tăng ca DỰ KIẾN hiệu lực:
  // - ngày thường: khoảng từ start đến end, kể qua nửa đêm
  // - ngày nghỉ/lễ: tính theo ca thực tế và loại cửa sổ nghỉ (TC+HC sau split).
  // plannedMin cũ chỉ được giữ để tương thích dữ liệu; không dùng làm nguồn hiển thị.
  // Nhãn giờ DỰ KIẾN: "17:30 → 19:30 · 2h"
  // ═══ HELPERS: OVERTIME ASSIGNMENT SYNC ═══
  // Tạo đề xuất gán giờ kết thúc từ đơn tăng ca (KHÔNG ghi ngay — chỉ trả về proposal)
  // Đề xuất TẠO MỚI phân công tại "Vị trí tăng ca" khi nhân viên chưa được bố
  // trí vị trí đó trong ngày (vị trí phải còn trong danh mục hrPositions).
  // Giờ bắt đầu = giờ bắt đầu TC, nhưng không sớm hơn giờ kết thúc của lượt bố
  // trí cuối cùng trong ngày (tránh cắt mất giờ ca chuẩn của nhân viên).
  // Khôi phục các trường do overtimeId sở hữu (hủy/điều chỉnh trước khi áp dụng proposal mới)
  // Hard-delete chỉ gỡ quyền sở hữu của đúng đơn tăng ca.
  // Legacy/đơn không còn overtimeId không được hồi giờ theo record khác.
  // Áp dụng proposal: cập nhật assignment cuối cùng khi proposal cho phép.
  // Lưu endSource='overtime', overtimeId, overtimeEndOriginal/endSourceOriginal.
  // proposal.type === 'create' → tạo dòng phân công mới tại vị trí tăng ca.
  // Modal đồng bộ giờ kết thúc tăng ca
  // ─── Ô gợi ý nhân viên (combobox) trong form Đăng Ký Tăng Ca ─────
  // Tái dùng bộ lọc leaveEmployeeSuggestions; riêng phần DOM dùng id "ot-"
  // pending link: đơn TC đang được tạo từ nút "Xử lý" của 1 dòng công
  // Ban lãnh đạo duyệt: Đồng ý / Không đồng ý (chỉ đơn đang chờ)
  // Duyệt / không duyệt / hủy đăng ký tăng ca — chỉ Admin & Ban Quản Lý.
  // ─── 3) THỐNG KÊ NGHỈ PHÉP + TOP NGHỈ ────────────────────────────
  // Chỉ tính đơn ĐÃ ĐƯỢC DUYỆT (Đồng ý) — thống kê theo từng nhân viên,
  // sắp xếp giảm dần theo số ngày nghỉ = bảng xếp hạng (TOP).
  // ─── 5) CHẤM CÔNG & PHÂN VỊ THEO NGÀY ────────────────────────────
  // Mỗi nhân viên/ngày tối đa 1 bản ghi (sparse: chỉ lưu người ĐÃ chấm).
  // "Nghỉ có phép" KHÔNG lưu trùng — suy ra trực tiếp từ đơn nghỉ ĐÃ DUYỆT
  // (hrLeaves) phủ ngày đang xem, nên luôn khớp phê duyệt của ban lãnh đạo.
  // Đơn nghỉ ĐÃ DUYỆT phủ đúng ngày của nhân viên (nếu có)
  // Đơn nghỉ CHỜ DUYỆT phủ ngày (chỉ để gợi ý trên bảng chấm công)
  // Trạng thái chấm công hiển thị: 'work' | 'absent' | 'leave' (phép đã duyệt) | '' (chưa chấm)
  // Bật/tắt 1 vị trí trong ngày. Nếu ngày chưa chấm → tự chấm "Đi làm".
  // Điều hướng ngày trên bảng chấm công
  // Vị trí hiển thị theo BỘ PHẬN của nhân viên: chọn bộ phận nào thì chỉ hiện
  // vị trí của bộ phận đó + vị trí chưa phân bộ phận (dùng chung) + những vị trí
  // người đó đã có kỹ năng (★) để vẫn phân được khi kỹ năng chéo bộ phận.
  // Sắp xếp: kỹ năng có sẵn (★) lên đầu, còn lại theo thứ tự danh mục.
  // ─── LIÊN KẾT NHÂN SỰ ↔ SẢN LƯỢNG ÉP VÁN ────────────────────────
  // Tra nhân viên theo TÊN (bỏ dấu, không phân biệt hoa/thường, gộp khoảng
  // trắng thừa — tên nhập tay hay bị "Nguyễn Văn  A" 2 dấu cách).
  // Tên các vị trí được phân trong ngày của 1 nhân viên (từ bảng chấm công)
  // Danh sách công nhân được phân VỊ ÉP (tên vị trí chứa "ép") trong ngày date —
  // nguồn dữ liệu: bảng Chấm Công & Phân Vị Theo Ngày (tab Nhân Sự). Chỉ nhận
  // người đang ĐI LÀM (status work — người nghỉ có phép/vắng không tính).
  // Dùng cho: cột "Công nhân ép" tự động của lượt ép ván + bảng đối chiếu.
  // Vị trí ÉP VÁN thực sự — dùng cho giờ/công nhân của công đoạn ÉP VÁN:
  //   • Tên vị trí PHẢI chứa "ép" (giữ dấu — nên "Xếp nan" KHÔNG bị nhận nhầm)
  //   • KHÔNG được là vị trí của các công đoạn Xưởng 2 đã có thẻ + giờ riêng
  //     (Bullig / Chọn thanh / Gia công) — Ép Ván KHÔNG cộng giờ của chúng.
  // Vị trí phân theo LOẠI THÀNH PHẨM của lượt ép:
  //  - Thành phẩm "Bullig..." → vị trí "Chọn thanh Bullig" (CHỈ khớp tên vị trí
  //    đầy đủ "Chọn thanh Bullig" — KHÔNG khớp các vị trí "Bullig" khác)
  //  - Thành phẩm thường (Ván...) → vị trí Ép (tên vị trí chứa "ép")
  // Matcher so khớp BỎ DẤU + không phân biệt hoa/thường (ổ/ó/ỏ... đều nhận)
  // Vị trí ÉP VÁN thật (dùng chung isPressEpPos: loại vị trí công đoạn Xưởng 2 —
  // Bullig / Chọn thanh / Gia công để Ép Ván KHÔNG cộng giờ của các công đoạn đó)
  // Danh sách công nhân theo THÀNH PHẨM của lượt ép (tên TP quyết định vị trí;
  // isBullig = true khi định mức có "Sử Dụng Nan = Bullig" — tên nay chỉ kích thước)
  // Chỉ danh sách TÊN công nhân ép trong ngày (dùng cho Dashboard/Xuất Excel)
  // ─── 8) NẠP GIỜ TỪ MÁY CHẤM CÔNG (EXCEL) + ĐỐI CHIẾU ─────────────
  // Máy xuất file mỗi hãng một kiểu — TỰ NHẬN CỘT (Mã NV/Tên, Ngày, Giờ vào,
  // Giờ ra). Máy xuất từng LẦN QUÉT (cột "Thời gian"): gộp theo NV+ngày,
  // lần quét ĐẦU = giờ vào, lần CUỐI = giờ ra. Giờ máy chỉ dùng ĐỐI CHIẾU +
  // ÁP DỤNG (tự chấm Đi làm cho ngày thiếu/lech), không ghi đè đơn nghỉ đã duyệt.
  // Số Excel (phân số ngày 0..1 HOẶC serial datetime) -> 'HH:mm'
  // Serial ngày của Excel (1899-12-30 = 0) -> { date, time } — KHÔNG lệch múi giờ
  // Giải mã 1 ô Ngày / Ngày-giờ -> { date 'yyyy-mm-dd', time 'HH:mm' | '' }
  // Tìm dòng tiêu đề: quét ~20 dòng đầu (file máy chấm công có các dòng đầu trang
  // "Công ty TNHH..." / "BÁO CÁO DỮ LIỆU CHẤM CÔNG" / "Từ ngày... Đến ngày...")
  // Tự nhận cột theo tiêu đề (bỏ dấu, không phân biệt hoa/thường)

  // Đọc lại ánh xạ + nhập sheet vào state.hrCheckins.
  // Hỗ trợ 3 kiểu file máy chấm công:
  //   (a) từng dòng 1 NGÀY có cột Giờ vào / Giờ ra riêng;
  //   (b) từng dòng 1 LẦN QUÉT (cột "Thời gian" datetime) -> gộp theo NV+ngày;
  //   (c) lưới cột "Lần 1".."Lần N" (mỗi dòng 1 ngày, các lần quét nằm ngang,
  //       giờ HH:MM:SS) -> lần đầu = vào, lần cuối = ra.
  // Upsert 1 bản ghi giờ máy. Trả về true nếu thêm mới, false nếu cập nhật.
  // punchTimes = ĐỦ danh sách lần quét trong ngày (phục vụ đối chiếu/audit)
  // Áp dụng 1 ngày theo máy chấm công: tự chấm "Đi làm" (không đụng đơn nghỉ đã duyệt)
  // QUYỀN (20/10/2026): phải được Admin cấp quyền "Áp dụng chấm công theo máy"
  // (quyền tab Nhân sự KHÔNG đủ) — tránh người nhập liệu tự sửa công để tính lương.
  // KỲ ĐÃ CHỐT CÔNG chưa? (thao tác ghi dữ liệu giờ công của tháng đó bị khóa)
  // Kỳ đang xem có thể VẮT 2 tháng (tuần cuối/đầu tháng) → kiểm MỌI tháng trong khoảng
  // Áp dụng TẤT CẢ ngày máy xác nhận mà chấm tay còn thiếu / lệch — CHỈ TRONG KỲ
  // (20/10/2026: trước đây áp cho MỌI tháng đã nạp ⇒ dễ sửa oan dữ liệu tháng cũ).
  // (21/10/2026: kỳ = NGÀY / TUẦN / THÁNG theo thanh lọc đang xem)
  // Xóa giờ máy THEO KỲ đang xem (trước đây xóa toàn bộ mọi tháng)
  // ── MODAL "ÁP DỤNG / XÓA THEO KỲ" (bắt buộc nhập lý do) ─────────
  // Bảng đối chiếu Bố trí ↔ Máy chấm công — engine + giao diện ở khối 8b bên dưới.
  // Giữ tên cũ để renderHrView / test cũ gọi được.
  // ═══════════════════════════════════════════════════════════════
  // 8b) ĐỐI CHIẾU BẢNG BỐ TRÍ ↔ MÁY CHẤM CÔNG
  // ───────────────────────────────────────────────────────────────
  // Quy tắc (chốt 19/10/2026):
  //  • Chấm sớm tối đa < 30 phút: máy cho phép quẹt trước — giờ làm tính TỪ
  //    GIỜ BẮT ĐẦU CA, KHÔNG sinh TC cho phần sớm.
  //  • Tăng ca sau hết ca: mỗi 30 phút mới tính → LÀM TRÒN XUỐNG
  //    (17:59 → 0'; 18:10 → 30'; 18:35 → 60'; 19:30 → 120').
  //  • Ngày nghỉ/lễ (Lịch làm việc tháng): toàn bộ giờ đi làm = TC, KHÔNG tròn.
  //  • Đi muộn / về sớm: hiện số phút THẬT, chỉ gắn cờ khi vượt CI_LATE_TOL_MIN.
  //  • Nghỉ phép cả ngày + có quẹt máy → cờ đỏ; nghỉ theo GIỜ → so phần còn
  //    phải làm (giờ bố trí − số giờ nghỉ).
  //  • Tăng ca: TC máy (đã tròn) ⟷ Σ đơn TC ĐÃ DUYỆT (thiếu / vượt / chưa ĐK).
  //  • Bố trí mà KHÔNG quẹt: chỉ báo khi NGÀY ĐÓ máy có dữ liệu (tránh báo oan
  //    ngày chưa nạp file) và không phải ngày nghỉ theo lịch.
  //  • Ca đêm (khung ca VẮT QUA nửa đêm): mỗi người thường có 2 lần quẹt nằm ở
  //    2 NGÀY khác nhau (vào ~19:4x hôm nay, ra ~06:0x HÔM SAU) nên KHÔNG được
  //    lấy "sớm nhất = vào, muộn nhất = ra" của từng ngày dương lịch (sẽ hiểu
  //    thành 06:00→19:46 = 13h45 nghỉ ở nhà). Engine GHÉP CẶP:
  //      · GIỜ VÀO = lần quẹt buổi CHIỀU/TỐI gần giờ bắt đầu ca
  //      · GIỜ RA  = lần quẹt BUỔI SÁNG ngày kế tiếp (quanh giờ hết ca)
  //    Lần quẹt sáng đã bị ca đêm HÔM TRƯỚC lấy làm giờ ra thì KHÔNG tính là
  //    ngày làm riêng (kết luận "Giờ ra ca đêm hôm trước", không cần xác nhận).
  //  • Engine CHỈ ĐỌC dữ liệu; chỉ 3 hàm ghi: ciApplyEndFills (điền giờ kết
  //    thúc vào Bảng bố trí), ciAckDay / ciUnackDay (đánh dấu đã xác nhận).
  // ═══════════════════════════════════════════════════════════════
  // Cửa sổ nhận lần quẹt của CA ĐÊM (phút, tính quanh mốc giờ của ca)
  // ── CHỈ MỤC TẠM theo (NV|ngày) cho 1 lượt vẽ bảng ────────────────
  // Với ~6.000 dòng/tháng, quét tuyến tính từng dòng sẽ là O(n²). Khi
  // ciRowsForRange / ciSuggestEndFills chạy, dựng Map 1 lần rồi tra O(1);
  // gọi lẻ (test, export) thì tự quay về quét tuyến tính như cũ.
  // Chỉ mục (NV|ngày) cho lần gọi LẺ (không có ciCtx) — tránh quét tuyến tính
  // hàng nghìn bản ghi mỗi lần (Bảng chấm công tháng gọi theo từng ngày).
  // Chỉ mục giữ THAM CHIẾU bản ghi nên sửa `in/out` tại chỗ vẫn thấy ngay;
  // danh sách đổi (nạp/xóa/khôi phục = mảng mới hoặc đổi độ dài) → dựng lại.
  // ─── CA ĐÊM: GHÉP CẶP QUA NGÀY ───────────────────────────────────
  // Danh sách phút quẹt THẬT của 1 ngày (punchTimes ∪ in/out) — đã bỏ trùng.
  // 1 lượt BỐ TRÍ có phải CA ĐÊM không: khung ca vắt qua nửa đêm + mọi lượt
  // bố trí của ngày đều bắt đầu từ 12:00 trở đi (tránh trộn ca ngày + ca đêm).
  // Ghép (vào, ra) của CA ĐÊM ngày `date`:
  //  · VÀO = lần quẹt CHIỀU/TỐI sớm nhất trong [bắt đầu − 3h, bắt đầu + 4h]
  //  · RA  = lần quẹt SÁNG muộn nhất NGÀY KẾ trong [hết ca − 3h, hết ca + 4h]
  //  · Dự phòng: file kiểu "Giờ vào | Giờ ra" ghi CÙNG dòng (ra < vào).
  // Các lần quẹt SÁNG của ngày `date` đã bị CA ĐÊM HÔM TRƯỚC lấy làm giờ ra
  // Danh sách quẹt CÒN dùng được cho ngày này (bỏ phần đã bị ca đêm hôm trước lấy)
  // Ngày này CHỈ còn lần quẹt sáng của ca đêm HÔM TRƯỚC (không phải ngày làm riêng)

  // Tách HC/TC theo PHÚT + xét ngày nghỉ/lễ (ngày nghỉ → toàn bộ giờ = TC)
  // Tập NGÀY máy có dữ liệu (để biết ngày nào đã nạp file) — cache theo số bản ghi
  // Giờ BỐ TRÍ của 1 NV trong ngày: khung sớm nhất → muộn nhất + HC/TC + ca
  // ⚠ GỘP KHOẢNG THỜI GIAN TRÙNG (union) — 20/10/2026: trước đây CỘNG dồn mọi
  // lượt bố trí nên 2 vị trí chồng giờ (07:00–hết ca + 07:00–11:30) bị tính
  // 13h30 cho một người chỉ làm 10h30/ngày. Nay hợp các khoảng giờ trong CÙNG
  // (bộ phận + cột ca) rồi mới chia HC/TC ⇒ 07:00–09:30 + 09:30–17:30 = 9h.
  // Đoán CA khi ngày đó KHÔNG có bố trí (bảng chấm công tháng dùng): chọn ca có
  // giờ bắt đầu gần giờ quẹt nhất (Hành chính luôn ca 0)
  // Giờ THỰC TẾ của 1 NV trong ngày (từ máy): HC/TC đã áp quy tắc 30' + ca đêm
  // GHÉP CA ĐÊM QUA NGÀY (xem ciNightPairOf): với ca đêm, "vào" là lần quẹt
  // buổi tối hôm nay và "ra" là lần quẹt buổi sáng NGÀY KẾ — KHÔNG lấy
  // sớm nhất/muộn nhất của riêng ngày dương lịch (sẽ thành 06:00→19:46 sai).
  // Đơn nghỉ ĐÃ DUYỆT phủ ngày — tách cả ngày / theo giờ
  // ĐỐI CHIẾU 1 NGÀY: bố trí ⟷ máy ⟷ chấm tay ⟷ nghỉ phép ⟷ tăng ca
  // Chuỗi giờ máy hiển thị trên bảng: ưu tiên cặp ĐÃ GHÉP của ca đêm
  // ── RÀ SOÁT BẤT THƯỜNG (20/10/2026) ──────────────────────────────
  // Liệt kê các dòng số VÔ LÝ để người dùng tìm nhanh phần còn sai
  // (thay vì soi tay cả tháng). CHỈ ĐỌC — không đổi số liệu.
  // ── DANH SÁCH DÒNG ĐỐI CHIẾU (hợp của Bố trí ∪ Giờ máy ∪ Đơn tăng ca) ──
  // ── TRẠNG THÁI BỘ LỌC (nhớ theo MÁY — thuần UI, không mây/backup) ──
  // Tháng mặc định = tháng có dữ liệu (máy hoặc bố trí) MỚI NHẤT — mở thẻ là thấy ngay
  // ─── KỲ ĐỐI CHIẾU: NGÀY / TUẦN / THÁNG (21/10/2026) ─────────────
  // Mặc định 'month' để KHÔNG đổi hành vi cũ. Tuần theo ISO 8601
  // (Thứ 2 → Chủ nhật, tuần chứa Thứ 5). Tự tính tại đây — KHÔNG import
  // planning/report-center (tránh vòng import).
  // Khoảng ngày đang xem — nguồn CHÂN LÝ cho bảng + thao tác hàng loạt
  // Ngày "neo" khi đổi chế độ: tuần → Thứ 2 của tuần; tháng → hôm nay nếu cùng tháng
  // Đổi chế độ kỳ (Ngày/Tuần/Tháng) — giữ ngày đang xem làm mốc
  // ‹ › nhảy theo ĐÚNG chế độ đang xem
  // Giữ tên cũ (test/legacy) — nay mode-aware
  // Đổi ô NGÀY: chế độ Ngày → đúng ngày đó; chế độ Tuần → tuần chứa ngày đó
  // Điều hướng ngược: bấm Ô NGÀY → xem riêng ngày đó (bỏ lọc chip)
  // Điều hướng ngược: bấm TÊN NV → lọc nhanh theo người đó
  // ── Ô HIỂN THỊ ─────────────────────────────────────────────────
  // ── RENDER BẢNG ĐỐI CHIẾU ──────────────────────────────────────
  // ── CHÍP LỌC NHANH (21/10/2026) ─────────────────────────────────
  // Bấm chíp = LỌC theo nhóm + tự bỏ tick "Chỉ dòng cần xác nhận/bất thường"
  // + nhảy tới dòng đầu tiên (tô sáng). Bấm lại / chíp Tổng = bỏ lọc.
  // ── TỰ ĐIỀN GIỜ KẾT THÚC THỰC TẾ VÀO BẢNG BỐ TRÍ ───────────────
  // Chỉ: ngày TRƯỚC hôm nay · lô đang để trống `end` · là LƯỢT BỐ TRÍ CUỐI
  // của ngày · có giờ ra từ máy · thời lượng hợp lý. KHÔNG ghi đè ô đã nhập.
  // Ghi giờ kết thúc vào Bảng bố trí — KHÔNG đụng ô đã có `end`
  // Modal xem trước "Điền Giờ Kết Thúc" (bắt buộc xem trước — đổi giờ công đoạn)
  // ── ĐÁNH DẤU "ĐÃ XÁC NHẬN" DÒNG ĐỐI CHIẾU (Admin / Ban Quản Lý) ──
  // ═══════════════════════════════════════════════════════════════
  // 8c) XỬ LÝ DÒNG CÔNG — CƠ SỞ CHỐT CÔNG ĐỂ TÍNH LƯƠNG (20/10/2026)
  // ───────────────────────────────────────────────────────────────
  // Mỗi dòng (NV, ngày) có lệch/TC chưa có đơn PHẢI được "Xử lý" trước khi
  // chốt công tháng. 5 hình thức (chốt với người dùng 20/10/2026):
  //   accept    : Chấp nhận giờ làm (ghi nhận HC/TC để tính lương) — hiệu lực ngay
  //   add_ot    : Bổ sung đơn TC (mở form đơn, KHÔNG giới hạn ngày) — chờ duyệt đơn
  //   edit      : Sửa giờ máy (đề xuất in/out) — chờ Admin/BQL duyệt
  //   reject_ot : Hủy phần TC vượt đơn — chờ Admin/BQL duyệt
  //   waive     : Miễn trừ (chỉ Admin) — vẫn ghi số hiện tại + lý do
  // TẤT CẢ đều lưu before/after + người/lúc/lý do ⇒ hồ sơ đối chiếu khi tính lương.
  // Ảnh chụp "trước khi xử lý" — lấy từ engine đối chiếu (1 dòng, không quét bảng)
  // Số giờ ĐƯỢC GHI NHẬN của 1 dòng (dùng cho bản chốt công + xuất Excel)
  // ① CHẤP NHẬN GIỜ LÀM
  // ④ HỦY PHẦN TC VƯỢT ĐƠN — cần Admin/BQL duyệt
  // ⑤ MIỄN TRỪ — chỉ Admin
  // ③ SỬA GIỜ MÁY — đề xuất giá trị mới, chờ Admin/BQL duyệt rồi mới ghi
  // ② BỔ SUNG ĐƠN TC: ghi nhận "đang chờ duyệt đơn" + mã đơn
  // DUYỆT / TỪ CHỐI dòng công (Admin + Ban Quản Lý)
  // Đơn TC được DUYỆT → tự chốt dòng "add_ot" nếu TC thực tế đã được phủ đủ
  // Nhãn/chip trạng thái dòng công cho bảng đối chiếu
  // ── MODAL "XỬ LÝ DÒNG CÔNG" ─────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════
  // 8d) CHỐT CÔNG THEO THÁNG (20/10/2026)
  // ───────────────────────────────────────────────────────────────
  // 1 bản chốt / THÁNG (phạm vi chốt với người dùng). Quy trình:
  //   Trình chốt (payLock) → DUYỆT (Admin/Ban Quản Lý) → ĐÃ CHỐT (bất biến)
  //   → Mở khóa (chỉ Admin, có lý do, version + 1) → phải trình lại.
  // Bản chốt lưu ẢNH CHỤP từng dòng + LUẬT TÍNH + CẤU HÌNH CA lúc chốt + băm
  // ⇒ in lại/đối chiếu sau nhiều tháng vẫn ra đúng số cũ.
  // Quét 1 lượt: dòng công + chặn + cảnh báo
  // ── TRÌNH CHỐT → DUYỆT → MỞ KHÓA ────────────────────────────────
  // ── GIAO DIỆN THẺ "CHỐT CÔNG LƯƠNG" ────────────────────────────
  // ── MODAL TRÌNH / DUYỆT / MỞ KHÓA CHỐT CÔNG ─────────────────────
  // ── IN PHIẾU CÔNG CÁ NHÂN (ký giấy) — 20/10/2026 ────────────────
  // Đánh dấu ĐÃ THU phiếu giấy (ký xong) — lưu vào bản chốt để đối chiếu
  // Giờ chấm công máy dùng cho BẢNG CHẤM CÔNG THÁNG (khi ngày đó KHÔNG có bố trí)











  // Modal nạp file Excel máy chấm công

  // ─── 6) THỐNG KÊ ĐI LÀM THEO THÁNG ───────────────────────────────
  // Tính theo ngày dương lịch trong tháng: đi làm / nghỉ có phép (đơn duyệt) /
  // vắng / chưa chấm. Tỷ lệ đi làm = đi làm / (đi làm + nghỉ phép + vắng).
  // Tháng hiện tại chỉ tính tới hôm nay; bỏ ngày trước ngày vào làm. Người ĐÃ
  // NGHỈ VIỆC vẫn tính đến hết tháng nghỉ (ngày sau ngày nghỉ không tính gì).
  // Tỷ lệ đi làm GỘP THEO BỘ PHẬN (không phụ thuộc bộ lọc): gộp ngày công /
  // nghỉ phép / vắng của tất cả NV cùng bộ phận rồi tính % — mỗi NV trong
  // bảng hiển thị tỷ lệ của bộ phận mình đang thuộc.
  // ─── 7) VỊ TRÍ LÀM VIỆC & KỸ NĂNG ────────────────────────────────
  // Danh mục vị trí của xưởng (Ép ván, Bào tinh, Sấy, Lò hơi...). Nhân viên
  // đánh dấu kỹ năng theo vị trí này (1-nhiều) và được phân vị theo ngày.
  // Đồng bộ kỹ năng từ lịch sử phân vị: quét toàn bộ bản ghi chấm công
  // (hrAttendance.positions), gộp cặp (NV, vị trí) đã từng phân vào
  // hrEmployees.skills. Tường minh (bấm nút) — không tự ghi khi bấm chip
  // để tránh kỹ năng "ảo" từ phân ca tạm thời 1 ngày.
  // ─── 4) NHÂN SỰ CẦN — TUYỂN DỤNG ────────────────────────────────
  // Dữ liệu cho biểu đồ kiểm soát mảng nhân sự (tích hợp sau).
  // ─── 4b) NHÂN SỰ CẦN TẠI CÁC VỊ TRÍ — SƠ ĐỒ BONG BÓNG 3 CẤP ──────
  // Bảng cũ (Cần / Hiện có / Còn thiếu) đã được thay bằng sơ đồ 3 cấp:
  //   cấp 1 bong bóng bộ phận → cấp 2 thẻ vị trí (sửa "Cần" tại chỗ) →
  //   cấp 3 người (đang bố trí · dự bị · dùng chung · trùng giờ).
  // Số liệu LIVE 100% từ Bảng bố trí của NGÀY đang xem — xem khối 4c.
  // ════════════════════════════════════════════════════════════════
  // 4c) NHU CẦU NHÂN SỰ THEO CA + SƠ ĐỒ BONG BÓNG 3 CẤP (21/10/2026)
  // ────────────────────────────────────────────────────────────────
  // Người dùng phản ánh 3 điểm sai của bảng cũ:
  //   (1) "Số người hiện có" thực chất là ĐẾM NGƯỜI CÓ KỸ NĂNG ⇒ 1 người
  //       3 kỹ năng bị đếm 3 lần, không phải số người đang làm thật;
  //   (2) bộ phận để "Làm ca" thì Bảng bố trí dùng nguyên needQty cho TỪNG ca
  //       ("cần 1" × 2 ca = 2 suất) nhưng bảng vẫn ghi "cần 1" ⇒ lệch sổ;
  //   (3) không thấy ai làm nhiều vị trí / ai bị xếp trùng giờ / ai bố trí
  //       ngoài kỹ năng.
  // CHUẨN MỚI:
  //   • needQty = NHU CẦU CẢ NGÀY; chia ca bằng hrNeedSplitOf():
  //       'even' (mặc định): 4 → 2+2 · 3 → 2+1 · 1 → 1+1 · 0 → 0+0
  //       (need > 0 thì MỖI CA tối thiểu 1 suất — đúng yêu cầu người dùng)
  //       'each': mỗi ca đủ N (vị trí trực 24/24)
  //   • TÁCH 3 CON SỐ: Có kỹ năng (hồ sơ, distinct) · Đang bố trí (Bảng bố trí
  //     của NGÀY đang xem, theo ca) · Dùng chung (≥2 vị trí/ngày)
  //   • Còn thiếu = Σ theo ca max(0, cần_ca − có_ca) — KHÔNG dùng số unique
  //   • Ngày chưa có lượt bố trí nào → trạng thái 'no-data' (xám), KHÔNG báo thiếu
  //   • haveQty GIỮ trong dữ liệu (mây/file/Excel tương thích) nhưng KHÔNG dùng
  //     để kết luận thiếu/đủ nữa.
  // ════════════════════════════════════════════════════════════════
  // CHIA NHU CẦU NGÀY → TỪNG CA (nguồn chân lý duy nhất cho sơ đồ + Bảng bố trí)
  // Nhân viên có kỹ năng / đang giữ vị trí này?
  // Bối cảnh 1 NGÀY: bố trí theo vị trí / theo người / người dùng chung / trùng giờ
  // Số liệu 1 dòng (vị trí) — LIVE, không lưu vào state
  // Tổng hợp (1 bộ phận hoặc toàn bộ) — cộng theo CA, không cộng unique
  // Tổng hợp theo TỪNG bộ phận (cho bong bóng cấp 1)
  // Nhãn + màu trạng thái dùng chung
  // ── RENDER: SƠ ĐỒ 3 CẤP ─────────────────────────────────────────
  // Cấp 1 = bong bóng bộ phận (nước dâng = % độ phủ) → bấm 1 bộ phận thì
  // thu 4 bộ phận còn lại về chùm chấm nhỏ, bong bóng đang chọn co lại bên
  // trái và xòe cấp 2 (thẻ vị trí) + cấp 3 (người + đường nối SVG).
  // Bong bóng bộ phận — nước dâng = tỷ lệ phủ (đã bố trí / cần), màu theo trạng thái
  // Bong bóng đang chọn (thu nhỏ) + chùm chấm 4 bộ phận còn lại để đổi nhanh
  // Cấp 2 — 1 THẺ VỊ TRÍ (pill) + cấp 3 (chip người) nằm ngay bên phải
  // Chip 1 NGƯỜI trong thẻ vị trí (cấp 3) — dùng chung/ngoài kỹ năng/trùng giờ có dấu riêng
  // Cột phải: NGƯỜI LÀM NHIỀU VỊ TRÍ (+ DỰ BỊ khi bật "Đường kỹ năng")
  // Danh sách thẻ vị trí (cấp 2) của bộ phận đang chọn
  // BẢNG CHI TIẾT (thu gọn) — vẫn cho sửa "Cần", xem ghi chú, sửa/xóa dòng
  // ĐIỂM RENDER DUY NHẤT của thẻ (gọi trong renderPositionNeedsTable)
  // ── TƯƠNG TÁC SƠ ĐỒ 3 CẤP ──────────────────────────────────────
  // Mở Bảng bố trí đúng NGÀY + BỘ PHẬN của vị trí (bấm từ pill)
  // Bấm 1 người → tô sáng MỌI chip/node của người đó (thấy ngay ai làm nhiều vị trí)
  // NỐI ĐƯỜNG (SVG): pill ↔ node "người làm nhiều vị trí" + nét đứt tới "dự bị"
  // Điền select Vị Trí trong modal (lọc theo bộ phận đang chọn; vị trí
  // "chung" không gán bộ phận luôn hiển thị). Giữ lại tên vị trí cũ nếu
  // không còn trong danh mục (dòng dữ liệu cũ vẫn sửa được).
  // ── TỰ ĐỘNG NẠP VỊ TRÍ VÀO BẢNG TRUNG GIAN ──────────────────────
  // Mỗi vị trí trong danh mục (hrPositions) được bảo đảm có 1 dòng trong
  // bảng "Nhân sự cần tại các vị trí": gọi khi mở tab (nạp lần đầu / vị trí
  // mới) và khi thêm vị trí mới trong thẻ "Vị Trí & Kỹ Năng". Dòng dùng id
  // ổn định `posneed-pos-<vị trí id>` — nếu người dùng XÓA dòng đó, dấu vết
  // xóa (tombstone) giữ cho vị trí không được nạp lại. Số người hiện có
  // mặc định được đếm tự động từ hồ sơ; số người cần = 1 (chỉnh sửa tay).
  // CHỈNH SỬA TAY từng ô "Số người cần" / "Số người hiện có" ngay trên bảng
  // LẤY DỮ LIỆU TỪ BẢNG KHÁC: cập nhật "Số người hiện có" của mọi dòng
  // bằng cách đếm từ danh sách nhân viên (trạng thái "Đang làm việc").
  // Đếm số nhân viên ĐANG LÀM VIỆC tại 1 vị trí của 1 bộ phận:
  //   - ưu tiên khớp kỹ năng (skills chứa positionId), nếu không có
  //     positionId thì khớp theo tên vị trí trong hồ sơ nhân viên.


  // ─── 9) BỐ TRÍ VỊ TRÍ THEO NGÀY — BẢNG ĐIỀU KHIỂN TRỰC QUAN ──────
  // Cột Y = số người (ô xếp chồng theo "Số Người Cần" của bảng trung gian),
  // cột X = các vị trí, mỗi bộ phận hiển thị riêng (mặc định Xưởng 2).
  // Ô trống = "?" màu xám; ô đã gán người = xanh + tên rút gọn (Hà Văn Chiến
  // → H.V.Chiến) + giờ làm. Bộ phận "Hành chính" hiển thị 1 cột/vị trí,
  // "Làm ca" hiển thị 2 cột (Ca ngày / Ca đêm — chỉnh trong Cài Đặt Ca).
  // Dữ liệu giờ (hrAssignments) là nguồn cho bảng chấm công: công thường + tăng ca.
  // ─── CẤU HÌNH CA THEO MỐC HIỆU LỰC (11/2026 — xử lý "lãnh đạo đổi giờ
  //    giữa kỳ"): mỗi bản cấu hình gắn `effectiveFrom`; bản HIỆN TẠI nằm ở
  //    cấp trên (`type/shifts/effectiveFrom`), các bản CŨ nằm trong `versions`.
  //    hrShiftCfg(dept, date) chọn bản có hiệu lực tại `date`: quá khứ → bản
  //    cũ (giờ công/HC-TC/chấm công KHÔNG bị tính lại), hôm nay & tương lai
  //    → bản hiện hành. Không truyền date = bản hiện hành.
  // Cấu hình ca của 1 bộ phận (mặc định Hành chính cho mọi bộ phận)
  // Các bản cấu hình đã có của 1 bộ phận (lịch sử + bản hiện tại), xếp tăng theo mốc
  // Mốc hiệu lực của bản cấu hình (mặc định = "từ đầu" cho dữ liệu cũ)
  // Số GIỜ NGHỈ của 1 ca (chỉ chế độ Làm ca; Hành chính = 0 vì nghỉ trưa nằm
  // giữa 2 buổi, đã tự loại). MẶC ĐỊNH "GIỮA CA": chưa khai → ca 1 = 1h30
  // (bằng nghỉ trưa hành chính 11:30–13:00), ca sau = 1h. Nếu khai giờ nghỉ
  // CỤ THỂ (brkStart–brkEnd) → suy ra số giờ từ cửa sổ đó. Giá trị rác của
  // form CŨ (VD chuỗi "05:03") KHÔNG đọc nhầm thành 5 giờ — rơi về mặc định.
  // Cửa sổ nghỉ CỤ THỂ của 1 ca nếu khai brkStart + brkEnd (số phút;
  // null = không khai/khai thiếu/lệch mốc/không hợp lệ).
  // Cửa sổ GIỜ NGHỈ của ca theo mốc phút TUYỆT ĐỐI trong [rStart, rEnd):
  //  • khai giờ cụ thể → đặt ĐÚNG mốc đó vào khung ca (ca đêm vắt nửa đêm vẫn
  //    đúng — VD nghỉ 00:30–01:30 → 1470–1530); mốc ngoài khung ca → bỏ qua.
  //  • chưa khai → MẶC ĐỊNH GIỮA CA: [bắt đầu + (dài ca − nghỉ)/2 , + nghỉ].
  // Trả { gs0, ge0, minutes, exact } | null (không có giờ nghỉ).
  // Tên rút gọn "Hà Văn Chiến" → "H.V.Chiến" (chữ cuối nguyên vẹn, các chữ đầu lấy nguyên âm đầu)
  // '07:00' → '7h00' (hiển thị trên board & chấm công)
  // Danh sách mốc giờ 30 phút (05:00 → 23:30) cho select giờ bắt đầu/kết thúc
  // Khoảng giờ làm của 1 cột (shift) trong ngày: hành chính gộp Sáng+Chiều.
  //  • Ca đêm (giờ ra <= giờ vào) tự hiểu là VẮT QUA NỬA ĐÊM → endMin = end + 1440
  //  • startMin/endMin = mốc phút ĐÃ CHUẨN HOÁ (nguồn duy nhất để tính giờ —
  //    xem hrSplitHoursHC + handleBoardAssignSubmit)
  //  • brkH = số giờ NGHỈ của ca (0 với Hành chính) — trừ GIỮA CA
  // Các bản ghi gán người của 1 ngày (tùy chọn lọc vị trí)
  // → đã chuyển sang CHỈ MỤC Map ở đầu file (hrAssignmentsOf — tránh quét
  //   toàn bộ state.hrAssignments mỗi lần vẽ bảng chấm công).
  // Giờ làm của 1 nhân viên trong ngày (từ board) — nguồn cho chấm công/tăng ca:
  // [{ position, positionId, start, end, shiftLabel }] đã sắp theo giờ bắt đầu
  // '540' phút -> '9h' / '390' -> '6h30'
  // Tách giờ làm việc thành HC (hành chính) và TC (tăng ca) theo quy tắc:
  //  • HC  = phần làm việc NẰM TRONG giờ ca chuẩn của bộ phận (theo Cài Đặt
  //    Ca). Hành chính 07:00–17:30 có 1h30 nghỉ trưa 11:30–13:00 — nghỉ trưa
  //    KHÔNG tính vào HC lẫn TC → làm đủ ngày = 9h HC.
  //  • TC  = chỉ tính phần NGOÀI giờ ca chuẩn (trước giờ vào / sau giờ ra,
  //    VD làm đến 18h00 → 9h HC + 0h30 TC). Làm ca: ngoài khung ca đã chọn.
  //  • CA ĐÊM (giờ ra <= giờ vào) tự động tính sang ngày hôm sau.
  //  • GIỜ RA TRỐNG = làm đến HẾT CA (kể cả ca đêm) — KHÔNG còn đoán 8h.
  //  • NGHỈ (chế độ Làm ca — ô "Nghỉ (giờ)" ở Cài Đặt Ca) TRỪ VÀO GIỮA CA:
  //    cửa sổ nghỉ = [bắt đầu + (dài ca − nghỉ)/2 , + nghỉ]; phần nghỉ KHÔNG
  //    vào HC lẫn TC ⇒ người làm nửa ngày KHÔNG bị trừ oan giờ nghỉ.
  //    VD Ca ngày 07:00–17:30 nghỉ 1h30 → nghỉ 11:30–13:00; đủ ca = 9h HC;
  //       nửa ngày 13:00–17:30 = 4h30 HC; Ca đêm 20:00–06:00 nghỉ 1h = 9h HC.
  // Trả về phút: { hc, tc } (giờ nghỉ không nằm trong cả hai).
  // Bản dùng PHÚT trực tiếp — engine đối chiếu chấm công cần mốc > 1440 (ca đêm)
  // ─── LỊCH LÀM VIỆC THEO THÁNG (ngày nghỉ / lễ) ──────────────────
  // Cấu hình theo từng tháng { 'YYYY-MM': { weekdaysOff, restDays, workDays } }:
  //  • weekdaysOff: nghỉ ĐỊNH KỲ theo thứ (mặc định [0] = nghỉ Chủ nhật;
  //    mảng RỖNG = tắt hẳn nghỉ định kỳ — mọi ngày đều là ngày làm việc)
  //  • restDays   : nghỉ/LỄ RIÊNG của tháng (1/9, 2/9, nghỉ toàn nhà máy...)
  //  • workDays   : LÀM BÙ theo TỪNG ngày — đi làm bình thường dù rơi vào thứ
  //    nghỉ (VD Chủ nhật làm bù; các Chủ nhật khác vẫn nghỉ theo thứ)
  // Quy tắc tính giờ: đi làm vào ngày nghỉ/lễ → TOÀN BỘ giờ làm trong ngày
  // (theo cửa sổ ca chuẩn của bộ phận, đã trừ nghỉ trưa) được tính vào TC.
  // Cấu hình lịch của 1 tháng (null nếu chưa cài — mặc định nghỉ Chủ nhật)
  // Loại ngày: 'work' (ngày làm việc — gồm cả LÀM BÙ) | 'off' (nghỉ định kỳ
  // theo thứ) | 'holiday' (nghỉ/lễ riêng). Ưu tiên: restDays > workDays > weekdaysOff.
  // Ngày nghỉ (định kỳ hoặc lễ) — đi làm ngày này thì giờ làm tính vào TC
  // Tách giờ HC/TC CÓ XÉT LỊCH THÁNG: ngày nghỉ/lễ thì phần giờ nằm trong
  // cửa sổ ca chuẩn KHÔNG tính HC nữa mà chuyển hết sang TC (hc=0, tc=hc+tc).
  // ── MODAL CÀI ĐẶT LỊCH LÀM VIỆC THEO THÁNG ──
  // Bản nháp đang chỉnh (Lưu mới ghi vào state + localStorage + mây)
  // Đổi tháng trong modal — nạp cấu hình hiện có vào bản nháp rồi vẽ lại
  // Bật/tắt trạng thái của 1 ngày (click ô lịch) — chu kỳ:
  //   ngày làm việc  → nghỉ/lễ riêng → (bấm nữa) ngày làm việc
  //   nghỉ theo thứ  → LÀM BÙ (đi làm bình thường) → (bấm nữa) nghỉ theo thứ
  // Bật/tắt nghỉ định kỳ theo thứ (CN..T7)
  // Vẽ nội dung modal lịch (grid tháng + các nút nghỉ theo thứ)
  // Lưu lịch tháng đang chỉnh vào state + localStorage (+ đồng bộ mây qua saveHrData)
  // Đồng bộ cột "Vị Trí Trong Ngày" của chấm công theo dữ liệu Board:
  // rec.positions = các vị trí ĐANG được gán trong ngày (nguồn cho liên kết
  // công nhân ép ván + thống kê phân vị)
  // ── RENDER BOARD — BẢNG ĐIỀU KHIỂN TRỰC QUAN (kiểu Kanban) ──────
  // Mỗi VỊ TRÍ = 1 thẻ cột; bên trong là các Ô NGƯỜI xếp chồng (số ô =
  // "Số Người Cần" của bảng trung gian). Ô trống "?" xám; ô đã gán = chip
  // xanh avatar + tên rút gọn + giờ. Bộ phận "Làm ca" tách 2 cột ca/thẻ.
  // ── MODAL GÁN NGƯỜI VÀO Ô (3 bước: nhân viên → giờ bắt đầu → giờ kết thúc) ──
  // mode: '' = thêm mới (bấm ô trống) | id bản ghi = sửa | 'move:<id>' = kéo ô
  // sang vị trí khác (điền giờ bắt đầu mới tại vị trí mới, bản ghi cũ được dời)
  // ── KÉO Ô NGƯỜI SANG VỊ TRÍ KHÁC ────────────────────────────────
  // ── CÀI ĐẶT CA LÀM VIỆC THEO BỘ PHẬN (mốc hiệu lực) ──
  // Mở modal: nạp cấu hình HIỆN TẠI của bộ phận đang xem; ô "Áp dụng từ
  // ngày" mặc định = hôm nay; kèm lịch sử các bản cấu hình đã lưu.
  // Vẽ các dòng thời gian ca: hành chính = Sáng/Chiều; làm ca = Ca ngày/Ca đêm.
  // Mỗi dòng: Tên ca · Bắt đầu · Kết thúc · chế độ NGHỈ (Giữa ca tự tính —
  // mặc định | Giờ cụ thể) · ô tương ứng · XEM TRƯỚC giờ HC/TC của dòng đó.
  // Chế độ/giờ nghỉ lưu theo bản ghi (brkMode + brkStart/brkEnd) nên đổi quy
  // tắc nghỉ sau này KHỎI phải sửa code — chỉ cần cài trong giao diện.
  // Đổi loại ca trong modal → nạp lại giờ mặc định của loại đó (chưa lưu)
  // ─── CA LÀM VIỆC THEO MỐC HIỆU LỰC — HÀM DÙNG CHUNG (11/2026) ───
  // dd/mm/yyyy cho nhãn/cảnh báo
  // Đọc bảng ca trên form → { shifts, error } (thuần: chỉ cần DOM ô nhập).
  // Giờ nghỉ: brkMode 'auto' = số giờ (mặc định ca 1 = 1h30, ca sau = 1h) ·
  // 'exact' = giờ bắt đầu–kết thúc (chặn thiếu mốc/lệch/dài quá 3 giờ).
  // Ghi cấu hình mới THEO MỐC HIỆU LỰC: bản CŨ (giữ nguyên mốc cũ) được lưu
  // vào `versions`; bản mới thành hiện hành với `effectiveFrom` = ngày chọn.
  // Giới hạn SHIFT_VERSIONS_MAX bản lịch sử (giữ bản mới nhất).
  // XOÁ 1 bản lịch sử (khi lưu nhầm mốc hiệu lực — VD để 01/11 thay vì 12/11):
  // sau khi xoá, các ngày trước mốc kế tiếp quay về dùng bản CŨ HƠN.
  // Vẽ LỊCH SỬ các bản cấu hình (mới nhất trước) trong modal Cài Đặt Ca
  // Bật/tắt ô nhập theo chế độ nghỉ của TỪNG dòng (Giữa ca ⇄ Giờ cụ thể)
  // Đổi sang chế độ GIỜ CỤ THỂ mà 2 ô đang trống → điền sẵn cửa sổ GIỮA CA
  // (người dùng chỉ cần chỉnh khác đi nếu muốn — khỏi gõ từ đầu).
  // Xem trước giờ HC/TC của mỗi dòng (làm đến hết ca) — cập nhật khi gõ form
  // Ngày dạng chữ đầy đủ: '2026-11-01' → 'ngày 1 tháng 11 năm 2026' (tránh nhầm dd/mm với mm/dd)
  // Ghi chú tác động của mốc hiệu lực (dưới ô "Áp dụng từ ngày") — ghi rõ ngày BẰNG CHỮ
  // DI TRÚ cấu hình ca theo mốc hiệu lực (11/2026): dữ liệu cũ chưa có
  // `effectiveFrom`/`versions` → mốc = "từ đầu", versions rỗng; dọn giá trị
  // nghỉ rác (form cũ từng lưu chuỗi "HH:MM"). Idempotent — chỉ ghi khi đổi thật.
  // Đọc file .xlsx/.xls/.csv → tự nhận cột theo tiêu đề → xem trước &
  // đổi ánh xạ cột → nhập: thêm mới tất cả HOẶC cập nhật theo Mã NV.
  // Bỏ dấu tiếng Việt + lowercase để so khớp tiêu đề cột
  // Chuẩn hóa tên để SO KHỚP (gộp khoảng trắng thừa — nhập tay hay bị
  // "Nguyễn Văn  A" 2 dấu cách). Dùng chung cho HR + Xuất Excel + Biểu đồ.
  // Tự ánh xạ 1 tiêu đề cột → trường nhân viên (tránh trùng trường đã dùng)
  // Chuẩn hóa ngày về yyyy-MM-dd: nhận Date, số serial Excel, dd/MM/yyyy, yyyy-MM-dd...
  // Chuẩn hóa bộ phận về 1 trong 6 bộ phận chuẩn; không khớp thì giữ nguyên tên gốc
  // Danh sách tùy chọn Bộ Phận: 5 bộ phận chuẩn + các bộ phận KHÁC có sẵn trong
  // dữ liệu (đã gom nhãn cũ "Lò Hơi" về "Cơ Điện" để không sinh lựa chọn trùng).
  // ── Luồng nhập: chọn file → đọc sheet → tự ánh xạ cột → xem trước → nhập
  // CHỐNG TREO (19/10/2026): `sheet_to_json` đọc theo `ws['!ref']` (vùng Excel tự
  // khai báo), KHÔNG theo ô có dữ liệu. File có kẻ khung/format ở cột xa hoặc
  // hàng trống rất nhiều ⇒ `!ref` phình (VD A1:ZZ20000 dù chỉ có 200 dòng thật)
  // ⇒ materialize hàng trăm nghìn ô, đo thật 10,3 giây / 283 MB → "Page
  // Unresponsive". Vì vậy: (1) tự tính VÙNG DÙNG THẬT rồi truyền `range`;
  // (2) cắt cột/dòng trống cuối + chặn trần; (3) hiện overlay chờ.
  // Đổi địa chỉ ô ("AB12") → { r, c } (0-based) — parse tay để không phụ thuộc XLSX
  // VÙNG DÙNG THẬT của sheet (chỉ tính ô có giá trị) + cờ vượt trần cột/dòng.
  // Tuyệt đối không tin `!ref`: file thật hay khai báo tới cột XFD hàng chục
  // nghìn dòng trống ⇒ đọc hết sẽ treo trình duyệt.
  // ─── CHUẨN HÓA KHÓA SO KHỚP (chống tạo dòng trùng khi nạp) ────────
  // Mã NV: bỏ khoảng trắng/ký tự lạ, IN HOA, bỏ số 0 vô nghĩa:
  // "NV 001" · "nv001" · số 1 (Excel lưu dạng số) → cùng khóa "NV1".
  // Tên để so khớp: bỏ dấu + bỏ ký tự lạ + gộp khoảng trắng + lowercase
  // ("Nguyễn  Văn A." ≡ "nguyen van a").
  // Chỉ giữ chữ số, lấy 9 số cuối (SĐT/CCCD hay ghi +84 / 0… lệch đầu số)
  // Giới tính / Trạng thái dạng CHẶT: không nhận ra thì trả '' (KHÔNG mặc định)
  // — dùng khi CẬP NHẬT để ô ghi chữ lạ không tự đổi dữ liệu đang đúng.
  // Mã NV kế tiếp chưa dùng (NV001, NV002…) — cùng quy ước với form Thêm nhân viên.
  // `usedSet` (tùy chọn) để nạp hàng loạt không phải quét lại nhiều lần.
  // Lập chỉ mục nhân viên đã có (Mã NV · Họ tên · SĐT) — O(N) một lần cho cả file
  // Tìm nhân viên đã có ứng với 1 dòng file.
  // Trả { emp, how:'code'|'name'|'phone' } · { emp:null, ambiguous:[...] } ·
  //      { emp:null, conflict:'trùng tên nhưng khác Mã NV' } · { emp:null }
  // mapping UI dạng { colIndex: fieldKey } → { fieldKey: colIndex }
  // Đọc 1 dòng file → giá trị ĐÃ CHUẨN HÓA; ô trống trả '' (để luật "ô trống
  // KHÔNG ghi đè dữ liệu đang có" hoạt động đúng).
  // Đếm số dòng trong file TRÙNG nhân viên đã có (cảnh báo trước khi chọn
  // "Thêm mới tất cả" — tránh nhân đôi danh sách khi nạp lại cùng 1 file).
  // Nhập toàn bộ sheet vào state theo ánh xạ + chế độ.
  //   mode 'upsert' : khớp Mã NV → Họ tên (→ SĐT) thì CẬP NHẬT, chưa có thì thêm mới.
  //   mode 'add'    : thêm mới tất cả (vẫn đếm dòng "nghi trùng" để báo).
  // LUẬT GỘP "chỉ điền, không xóa": ô TRỐNG trong file KHÔNG ghi đè dữ liệu đang
  // có; ô CÓ dữ liệu thì cập nhật ⇒ nạp file thiếu cột = BỔ SUNG thông tin còn thiếu.
  // Trả về { added, updated, filled, unchanged, skipped, duplicates, ambiguous,
  //          nameConflicts, addedNames, updatedNames, duplicateNames,
  //          ambiguousNames, conflictNames }.
  // Bấm "Nhập Dữ Liệu": đọc lại ánh xạ + chế độ rồi nhập vào state
  // Khối KẾT QUẢ NẠP — giữ modal mở để người dùng đối chiếu (không tự đóng),
  // nhờ vậy thấy ngay có bị tạo thêm dòng mới hay không.
// ─── 8) THẺ NÔI — LAUNCHER BẂG NHÂN SỰ ─────────────────────────
  // Każda bảng Nhân Sự ma skróconą, pływającą kartę (hr-mini-card) w siatce
  // 5 thẻ na wiersz (desktop) / 3 (tablet) / 2 (telefon w pionie).
  // Bấm thẻ → otwórz szczegółowy bảng (xem / edycja), ponowne bấm → schowaj.
  // ─── 8) THẺ NÔI — LAUNCHER BẰNG DOCK 3 CẤP (19/10/2026) ────────
  // Cấp 1: nút HOME nổi giữa dưới → Cấp 2: 4 icon nhóm → Cấp 3: dải thẻ của
  // nhóm (các .hr-mini-card cũ, giữ nguyên id + listener). Trạng thái THUẦN UI
  // theo phiên (không lưu mây/backup); rời tab Nhân Sự thì tự đóng (main.js).
  // Badge trên bong bóng nhóm — chỉ hiện khi có số đáng chú ý
  // Odśwież liczniki na thẻ — wywoływane z renderHrView po wlożeniu danych.
  // Zsynchronizuj podświetlenie thẻ ze stanem bảng — otwarta = widoczna
  // (bez hr-card-hidden) i rozwinięta (bez rate-table-collapsed).
  // Bang chi tiet Nhan Su bat dang POP-UP (noi len tren overlay) thay vi
  // truot xuong duoi. Bam the → bang (DOM node, giu nguyen bang Live + su kien)
  // duoc di chuyen vao modal overlay; bam lai cung the / nut Dong / bam
  // nen mo → dong va tra bang ve stack goc (accordion: chi 1 bang mo).
    let openDetailCard = null;
  // Đặt đỉnh pop-up ngay dưới header — header không bị che / không bị làm mờ
  function hrPositionDetailOverlay() {
    const overlay = document.getElementById("hr-detail-overlay");
    if (!overlay) return;
    const header = document.querySelector('.app-header');
    if (header && typeof header.getBoundingClientRect === 'function') {
      const bottom = header.getBoundingClientRect().bottom;
      if (bottom > 0) overlay.style.top = Math.round(bottom) + 'px';
    }
  }
  function hrOpenCard(cardId) {
    const card = document.getElementById(cardId);
    if (!card) return false;
    // Bam lai the dang mo → dong popup (dong = tra ve condensed view)
    if (openDetailCard === card) { hrCloseOpenCard(); return false; }
    // Dong bang dang mo (neu co) truoc khi mo bang moi (accordion)
    if (openDetailCard) hrCloseOpenCard();
    // THẺ ĐANG ĐÓNG thì bảng bên trong không được vẽ lại mỗi lần renderAll
    // (xem renderHrView(parts)) ⇒ trước khi hiện phải vẽ ĐÚNG phần của thẻ này
    // để không bao giờ hiện số liệu cũ.
    try { renderHrView(hrCardRenderParts(cardId)); }
    catch (e) { console.error('[NHÂN SỰ] lỗi vẽ nội dung thẻ', cardId, e); }
    // Mo bang: bo an + di chuyen DOM node vao trong modal overlay
    card.classList.remove('hr-card-hidden');
    card.classList.remove('rate-table-collapsed');
    const content = document.getElementById("hr-detail-content");
    if (content) content.appendChild(card);
    openDetailCard = card;
    const h4 = card.querySelector && card.querySelector('.planning-card-header h4');
    const titleText = (h4 && typeof h4.textContent === 'string') ? h4.textContent.trim() : '';
    const titleEl = document.getElementById("hr-detail-title");
    if (titleEl) titleEl.textContent = titleText || 'Chi Tiết Nhân Sự';
    // Nút tạo đơn trên thanh tiêu đề modal: chỉ hiện đúng thẻ đang mở
    const detailLeaveBtn = document.getElementById('btn-detail-add-leave');
    const detailOtBtn = document.getElementById('btn-detail-add-overtime');
    if (detailLeaveBtn) detailLeaveBtn.style.display = cardId === 'hr-leave-card' ? '' : 'none';
    if (detailOtBtn) detailOtBtn.style.display = cardId === 'hr-ot-card' ? '' : 'none';
    const overlay = document.getElementById("hr-detail-overlay");
        if (overlay) {
      overlay.classList.add('show');
      overlay.setAttribute('aria-hidden', 'false');
      hrPositionDetailOverlay();
      if (typeof overlay.focus === 'function') overlay.focus({ preventScroll: true });
    }
    syncHrMiniActive();
    hrScheduleIcons();
    return true;
  }
  function hrCloseOpenCard() {
    const overlay = document.getElementById("hr-detail-overlay");
    if (!openDetailCard) {
      if (overlay) { overlay.classList.remove('show'); overlay.setAttribute('aria-hidden', 'true'); }
      return;
    }
    const card = openDetailCard;
    const stack = document.getElementById("hr-details-stack");
    if (stack) stack.appendChild(card); else document.getElementById('hr-view')?.appendChild(card);
    card.classList.add('hr-card-hidden');
    openDetailCard = null;
    const detailLeaveBtn = document.getElementById('btn-detail-add-leave');
    const detailOtBtn = document.getElementById('btn-detail-add-overtime');
    if (detailLeaveBtn) detailLeaveBtn.style.display = 'none';
    if (detailOtBtn) detailOtBtn.style.display = 'none';
    if (overlay) { overlay.classList.remove('show'); overlay.setAttribute('aria-hidden', 'true'); }
    syncHrMiniActive();
    hrScheduleIcons();
  }

  // MODULE TACH: hr-employees.js
  const __HrEmployees = initHrEmployees({ EMP_STATUS, HR_DEPARTMENTS, attRecordOf, attStatusOf, ensureXlsx, escapeHTML, fmtDateDMY, hideTreLoading, hrDeptAliasOf, hrIdx, hrIdxGenGet: () => hrIdxGen, hrIdxValid, hrMoreRowHtml, hrRowsLimit, hrScheduleIcons, renderHrAfterBoardChange, renderHrView, requireEditPermission, resetOvertimeSelection, saveHrData, showToast, showTreLoading, state, trackDeleted });
  const { HR_IMPORT_MAX_COLS, HR_IMPORT_MAX_ROWS } = __HrEmployees;
  function hrEmpById(...args) { return __HrEmployees.hrEmpById(...args); }
  function hrEmpName(...args) { return __HrEmployees.hrEmpName(...args); }
  function hrEmpDept(...args) { return __HrEmployees.hrEmpDept(...args); }
  function hrPosById(...args) { return __HrEmployees.hrPosById(...args); }
  function hrPosName(...args) { return __HrEmployees.hrPosName(...args); }
  function renderHrEmployeesTable(...args) { return __HrEmployees.renderHrEmployeesTable(...args); }
  function syncEmployeeQuitDateRow(...args) { return __HrEmployees.syncEmployeeQuitDateRow(...args); }
  function openEmployeeModal(...args) { return __HrEmployees.openEmployeeModal(...args); }
  function closeEmployeeModal(...args) { return __HrEmployees.closeEmployeeModal(...args); }
  function handleEmployeeSubmit(...args) { return __HrEmployees.handleEmployeeSubmit(...args); }
  function deleteEmployee(...args) { return __HrEmployees.deleteEmployee(...args); }
  function renderEmployeeSkillsBox(...args) { return __HrEmployees.renderEmployeeSkillsBox(...args); }
  function collectEmployeeSkills(...args) { return __HrEmployees.collectEmployeeSkills(...args); }
  function hrEmpByName(...args) { return __HrEmployees.hrEmpByName(...args); }
  function hrPositionsNamesOf(...args) { return __HrEmployees.hrPositionsNamesOf(...args); }
  function hrWorkersForPosition(...args) { return __HrEmployees.hrWorkersForPosition(...args); }
  function isPressEpPos(...args) { return __HrEmployees.isPressEpPos(...args); }
  function hrWorkersForPress(...args) { return __HrEmployees.hrWorkersForPress(...args); }
  function pressPositionPatternFor(...args) { return __HrEmployees.pressPositionPatternFor(...args); }
  function hrWorkersForProduct(...args) { return __HrEmployees.hrWorkersForProduct(...args); }
  function hrPressWorkersNamesOf(...args) { return __HrEmployees.hrPressWorkersNamesOf(...args); }
  function renderHrPositionsTable(...args) { return __HrEmployees.renderHrPositionsTable(...args); }
  function syncSkillsFromAssignments(...args) { return __HrEmployees.syncSkillsFromAssignments(...args); }
  function openPositionModal(...args) { return __HrEmployees.openPositionModal(...args); }
  function closePositionModal(...args) { return __HrEmployees.closePositionModal(...args); }
  function handlePositionSubmit(...args) { return __HrEmployees.handlePositionSubmit(...args); }
  function deletePosition(...args) { return __HrEmployees.deletePosition(...args); }
  function hrCountEmployeesAtPosition(...args) { return __HrEmployees.hrCountEmployeesAtPosition(...args); }
  function hrStripDiacritics(...args) { return __HrEmployees.hrStripDiacritics(...args); }
  function hrStripForMatch(...args) { return __HrEmployees.hrStripForMatch(...args); }
  function autoMapEmployeeField(...args) { return __HrEmployees.autoMapEmployeeField(...args); }
  function hrPad2(...args) { return __HrEmployees.hrPad2(...args); }
  function hrNormDate(...args) { return __HrEmployees.hrNormDate(...args); }
  function hrNormGender(...args) { return __HrEmployees.hrNormGender(...args); }
  function hrNormStatus(...args) { return __HrEmployees.hrNormStatus(...args); }
  function hrNormDept(...args) { return __HrEmployees.hrNormDept(...args); }
  function hrDeptOptions(...args) { return __HrEmployees.hrDeptOptions(...args); }
  function hrCellAddrToRC(...args) { return __HrEmployees.hrCellAddrToRC(...args); }
  function hrSheetUsedRange(...args) { return __HrEmployees.hrSheetUsedRange(...args); }
  function hrNormCode(...args) { return __HrEmployees.hrNormCode(...args); }
  function hrNormNameKey(...args) { return __HrEmployees.hrNormNameKey(...args); }
  function hrDigits9(...args) { return __HrEmployees.hrDigits9(...args); }
  function hrNormGenderStrict(...args) { return __HrEmployees.hrNormGenderStrict(...args); }
  function hrNormStatusStrict(...args) { return __HrEmployees.hrNormStatusStrict(...args); }
  function hrNextEmployeeCode(...args) { return __HrEmployees.hrNextEmployeeCode(...args); }
  function hrEmpIndexBuild(...args) { return __HrEmployees.hrEmpIndexBuild(...args); }
  function hrEmpIndexAdd(...args) { return __HrEmployees.hrEmpIndexAdd(...args); }
  function hrFindEmployeeMatch(...args) { return __HrEmployees.hrFindEmployeeMatch(...args); }
  function hrImportColMap(...args) { return __HrEmployees.hrImportColMap(...args); }
  function hrImportRowValues(...args) { return __HrEmployees.hrImportRowValues(...args); }
  function hrCountImportMatches(...args) { return __HrEmployees.hrCountImportMatches(...args); }
  function openEmployeeImportModal(...args) { return __HrEmployees.openEmployeeImportModal(...args); }
  function closeEmployeeImportModal(...args) { return __HrEmployees.closeEmployeeImportModal(...args); }
  function handleEmployeeImportFile(...args) { return __HrEmployees.handleEmployeeImportFile(...args); }
  function renderEmployeeImportMapping(...args) { return __HrEmployees.renderEmployeeImportMapping(...args); }
  function importEmployeesFromSheet(...args) { return __HrEmployees.importEmployeesFromSheet(...args); }
  function doEmployeeImport(...args) { return __HrEmployees.doEmployeeImport(...args); }
  function renderEmployeeImportResult(...args) { return __HrEmployees.renderEmployeeImportResult(...args); }

  // MODULE TACH: hr-leaves.js
  const __HrLeaves = initHrLeaves({ canArea, convertSolar2Lunar, escapeHTML, fmtDateDMY, hrEmpById, hrEmpDept, hrEmpName, hrIdx, hrIdxGenGet: () => hrIdxGen, hrIdxValid, hrScheduleIcons, hrStripDiacritics, isoWeekOf, renderHrView, requireEditPermission, saveHrData, showToast, state, trackDeleted });
  const { LEAVE_TYPES, LEAVE_WORK_HOURS_PER_DAY } = __HrLeaves;
  function canApproveLeave(...args) { return __HrLeaves.canApproveLeave(...args); }
  function hrLeavesOfMap(...args) { return __HrLeaves.hrLeavesOfMap(...args); }
  function leaveDaysCount(...args) { return __HrLeaves.leaveDaysCount(...args); }
  function leaveDurationText(...args) { return __HrLeaves.leaveDurationText(...args); }
  function leaveDurationLabel(...args) { return __HrLeaves.leaveDurationLabel(...args); }
  function syncLeaveDurationUI(...args) { return __HrLeaves.syncLeaveDurationUI(...args); }
  function leaveEmployeeSuggestions(...args) { return __HrLeaves.leaveEmployeeSuggestions(...args); }
  function renderLeaveEmployeeSuggestions(...args) { return __HrLeaves.renderLeaveEmployeeSuggestions(...args); }
  function hideLeaveEmployeeSuggestions(...args) { return __HrLeaves.hideLeaveEmployeeSuggestions(...args); }
  function pickLeaveEmployee(...args) { return __HrLeaves.pickLeaveEmployee(...args); }
  function handleLeaveEmployeeKeydown(...args) { return __HrLeaves.handleLeaveEmployeeKeydown(...args); }
  function toggleHrLeaveDateDetails(...args) { return __HrLeaves.toggleHrLeaveDateDetails(...args); }
  function hrLeaveActionsHtml(...args) { return __HrLeaves.hrLeaveActionsHtml(...args); }
  function hrLeaveCompactRowHtml(...args) { return __HrLeaves.hrLeaveCompactRowHtml(...args); }
  function hrLeaveCalPad2(...args) { return __HrLeaves.hrLeaveCalPad2(...args); }
  function hrLeaveCalTodayISO(...args) { return __HrLeaves.hrLeaveCalTodayISO(...args); }
  function hrLeaveCalDaysInMonth(...args) { return __HrLeaves.hrLeaveCalDaysInMonth(...args); }
  function hrLeaveCalDays(...args) { return __HrLeaves.hrLeaveCalDays(...args); }
  function hrLeaveCalDayPortion(...args) { return __HrLeaves.hrLeaveCalDayPortion(...args); }
  function hrLeaveCalOverlapDays(...args) { return __HrLeaves.hrLeaveCalOverlapDays(...args); }
  function hrLeaveCalMonthDays(...args) { return __HrLeaves.hrLeaveCalMonthDays(...args); }
  function hrLeaveCalFmtDays(...args) { return __HrLeaves.hrLeaveCalFmtDays(...args); }
  function hrLeaveCalEnsureMonth(...args) { return __HrLeaves.hrLeaveCalEnsureMonth(...args); }
  function hrLeaveCalState(...args) { return __HrLeaves.hrLeaveCalState(...args); }
  function hrLeaveCalSetMonth(...args) { return __HrLeaves.hrLeaveCalSetMonth(...args); }
  function hrLeaveCalShiftMonth(...args) { return __HrLeaves.hrLeaveCalShiftMonth(...args); }
  function hrLeaveCalGoToday(...args) { return __HrLeaves.hrLeaveCalGoToday(...args); }
  function hrLeaveCalCells(...args) { return __HrLeaves.hrLeaveCalCells(...args); }
  function hrLeaveCalLeavesOn(...args) { return __HrLeaves.hrLeaveCalLeavesOn(...args); }
  function hrLeaveCalDotsHtml(...args) { return __HrLeaves.hrLeaveCalDotsHtml(...args); }
  function hrLeaveCalDayHtml(...args) { return __HrLeaves.hrLeaveCalDayHtml(...args); }
  function hrLeaveCalMonthCardsHtml(...args) { return __HrLeaves.hrLeaveCalMonthCardsHtml(...args); }
  function hrLeaveCalEnsureModal(...args) { return __HrLeaves.hrLeaveCalEnsureModal(...args); }
  function hrLeaveCalRenderModal(...args) { return __HrLeaves.hrLeaveCalRenderModal(...args); }
  function hrLeaveCalOpenDay(...args) { return __HrLeaves.hrLeaveCalOpenDay(...args); }
  function hrLeaveCalCloseDay(...args) { return __HrLeaves.hrLeaveCalCloseDay(...args); }
  function hrLeaveCalRefreshModal(...args) { return __HrLeaves.hrLeaveCalRefreshModal(...args); }
  function renderHrLeavesTable(...args) { return __HrLeaves.renderHrLeavesTable(...args); }
  function openLeaveModal(...args) { return __HrLeaves.openLeaveModal(...args); }
  function closeLeaveModal(...args) { return __HrLeaves.closeLeaveModal(...args); }
  function handleLeaveSubmit(...args) { return __HrLeaves.handleLeaveSubmit(...args); }
  function approveLeave(...args) { return __HrLeaves.approveLeave(...args); }
  function rejectLeave(...args) { return __HrLeaves.rejectLeave(...args); }
  function deleteLeave(...args) { return __HrLeaves.deleteLeave(...args); }
  function computeLeaveStats(...args) { return __HrLeaves.computeLeaveStats(...args); }
  function renderHrLeaveStats(...args) { return __HrLeaves.renderHrLeaveStats(...args); }
  function approvedLeaveOn(...args) { return __HrLeaves.approvedLeaveOn(...args); }
  function pendingLeaveOn(...args) { return __HrLeaves.pendingLeaveOn(...args); }

  // MODULE TACH: hr-attendance.js
  var __hrEvalProviderPending;
  var __HrAttendance = initHrAttendance({ ATT_STATUS, HR_DEPARTMENTS, RECRUIT_STATUS, approvedLeaveOn, attRecordOfMap, canApproveLeave, checkinRecordOf, escapeHTML, fmtDateDMY, fmtHm, fmtHour, hrAssignmentScheduleOf, hrAssignmentStartMin, hrAssignmentsOf, hrBoardOpenAssign, hrCloseOpenCard, hrCountEmployeesAtPosition, hrDeptAliasOf, hrDeptMergeCheckedGet: () => hrDeptMergeChecked, hrDeptMergeCheckedSet: v => { hrDeptMergeChecked = v; }, hrDeptOptions, hrDockClose, hrEmpById, hrEmpName, hrIsRestDay, hrMoreRowHtml, hrOpenCard, hrPosById, hrPosName, hrRowsLimit, hrScheduleIcons, hrShiftCfg, hrShiftDateISO, hrShortName, hrSplitAssignmentHoursDate, hrStripDiacritics, hrTodayISO, migrateHrDeptMerge, openPositionModal, pendingLeaveOn, renderHrBoard, renderHrView, requireEditPermission, saveHrData, showToast, state, trackDeleted, updateHrCardGrid });
  const { HR_NEED_UI_KEY } = __HrAttendance;
  function attRecordOf(...args) { return __HrAttendance.attRecordOf(...args); }
  function attStatusOf(...args) { return __HrAttendance.attStatusOf(...args); }
  function ensureAttRecord(...args) { return __HrAttendance.ensureAttRecord(...args); }
  function setAttendanceStatus(...args) { return __HrAttendance.setAttendanceStatus(...args); }
  function toggleAttendancePosition(...args) { return __HrAttendance.toggleAttendancePosition(...args); }
  function setAttendanceNote(...args) { return __HrAttendance.setAttendanceNote(...args); }
  function hrAttSetDate(...args) { return __HrAttendance.hrAttSetDate(...args); }
  function hrAttShiftDay(...args) { return __HrAttendance.hrAttShiftDay(...args); }
  function hrAttGoToday(...args) { return __HrAttendance.hrAttGoToday(...args); }
  function hrAttSetMonth(...args) { return __HrAttendance.hrAttSetMonth(...args); }
  function attPositionsFor(...args) { return __HrAttendance.attPositionsFor(...args); }
  function renderHrAttendanceCard(...args) { return __HrAttendance.renderHrAttendanceCard(...args); }
  function computeAttendanceStats(...args) { return __HrAttendance.computeAttendanceStats(...args); }
  function computeDeptAttendanceRates(...args) { return __HrAttendance.computeDeptAttendanceRates(...args); }
  function isHrMechanicalDepartment(...args) { return __HrAttendance.isHrMechanicalDepartment(...args); }
  function setWorkerEvaluationEfficiencyProvider(provider) {
    __hrEvalProviderPending = provider;
    if (__HrAttendance) __HrAttendance.setWorkerEvaluationEfficiencyProvider(provider);
  }
  if (__hrEvalProviderPending) __HrAttendance.setWorkerEvaluationEfficiencyProvider(__hrEvalProviderPending);
  function workerEvaluationAttendance(...args) { return __HrAttendance.workerEvaluationAttendance(...args); }
  function computeWorkerEvaluation(...args) { return __HrAttendance.computeWorkerEvaluation(...args); }
  function readWorkerEvaluationView(...args) { return __HrAttendance.readWorkerEvaluationView(...args); }
  function setWorkerEvaluationView(...args) { return __HrAttendance.setWorkerEvaluationView(...args); }
  function setWorkerEvaluationGrade(...args) { return __HrAttendance.setWorkerEvaluationGrade(...args); }
  function workerEvaluationGradeControl(...args) { return __HrAttendance.workerEvaluationGradeControl(...args); }
  function openWorkerEvaluationAttendance(...args) { return __HrAttendance.openWorkerEvaluationAttendance(...args); }
  function openWorkerEvaluationAssignmentDate(...args) { return __HrAttendance.openWorkerEvaluationAssignmentDate(...args); }
  function revealHrBoardInline(...args) { return __HrAttendance.revealHrBoardInline(...args); }
  function renderWorkerEvaluation(...args) { return __HrAttendance.renderWorkerEvaluation(...args); }
  function renderHrAttendanceStats(...args) { return __HrAttendance.renderHrAttendanceStats(...args); }
  function renderHrRecruitmentTable(...args) { return __HrAttendance.renderHrRecruitmentTable(...args); }
  function openRecruitmentModal(...args) { return __HrAttendance.openRecruitmentModal(...args); }
  function closeRecruitmentModal(...args) { return __HrAttendance.closeRecruitmentModal(...args); }
  function handleRecruitmentSubmit(...args) { return __HrAttendance.handleRecruitmentSubmit(...args); }
  function deleteRecruitment(...args) { return __HrAttendance.deleteRecruitment(...args); }
  function renderPositionNeedsTable(...args) { return __HrAttendance.renderPositionNeedsTable(...args); }
  function hrNeedReadUi(...args) { return __HrAttendance.hrNeedReadUi(...args); }
  function hrNeedWriteUi(...args) { return __HrAttendance.hrNeedWriteUi(...args); }
  function hrNeedDateISO(...args) { return __HrAttendance.hrNeedDateISO(...args); }
  function hrNeedSplitOf(...args) { return __HrAttendance.hrNeedSplitOf(...args); }
  function hrNeedModeOf(...args) { return __HrAttendance.hrNeedModeOf(...args); }
  function hrNeedColCount(...args) { return __HrAttendance.hrNeedColCount(...args); }
  function hrEmployeeHasPos(...args) { return __HrAttendance.hrEmployeeHasPos(...args); }
  function hrNeedCtx(...args) { return __HrAttendance.hrNeedCtx(...args); }
  function hrNeedRowMetrics(...args) { return __HrAttendance.hrNeedRowMetrics(...args); }
  function hrNeedAllRows(...args) { return __HrAttendance.hrNeedAllRows(...args); }
  function hrNeedTotalsOf(...args) { return __HrAttendance.hrNeedTotalsOf(...args); }
  function hrNeedDeptSummaries(...args) { return __HrAttendance.hrNeedDeptSummaries(...args); }
  function hrNeedStatusMeta(...args) { return __HrAttendance.hrNeedStatusMeta(...args); }
  function hnmToolbarHtml(...args) { return __HrAttendance.hnmToolbarHtml(...args); }
  function hnmKpiHtml(...args) { return __HrAttendance.hnmKpiHtml(...args); }
  function hnmBubblesHtml(...args) { return __HrAttendance.hnmBubblesHtml(...args); }
  function hnmFocusHtml(...args) { return __HrAttendance.hnmFocusHtml(...args); }
  function hnmPosRowHtml(...args) { return __HrAttendance.hnmPosRowHtml(...args); }
  function hnmPersonChipHtml(...args) { return __HrAttendance.hnmPersonChipHtml(...args); }
  function hnmNormQ(...args) { return __HrAttendance.hnmNormQ(...args); }
  function hnmIsPosOpen(...args) { return __HrAttendance.hnmIsPosOpen(...args); }
  function hnmSharedColHtml(...args) { return __HrAttendance.hnmSharedColHtml(...args); }
  function hnmPosListHtml(...args) { return __HrAttendance.hnmPosListHtml(...args); }
  function renderHrNeedTable(...args) { return __HrAttendance.renderHrNeedTable(...args); }
  function renderHrNeedCard(...args) { return __HrAttendance.renderHrNeedCard(...args); }
  function hnmSelectDept(...args) { return __HrAttendance.hnmSelectDept(...args); }
  function hnmBack(...args) { return __HrAttendance.hnmBack(...args); }
  function hnmSetDate(...args) { return __HrAttendance.hnmSetDate(...args); }
  function hnmShiftDay(...args) { return __HrAttendance.hnmShiftDay(...args); }
  function hnmToday(...args) { return __HrAttendance.hnmToday(...args); }
  function hnmSetSearch(...args) { return __HrAttendance.hnmSetSearch(...args); }
  function hnmSetOnlyShort(...args) { return __HrAttendance.hnmSetOnlyShort(...args); }
  function hnmSetSkillLinks(...args) { return __HrAttendance.hnmSetSkillLinks(...args); }
  function hnmTogglePos(...args) { return __HrAttendance.hnmTogglePos(...args); }
  function hnmNeedRow(...args) { return __HrAttendance.hnmNeedRow(...args); }
  function hnmSetNeed(...args) { return __HrAttendance.hnmSetNeed(...args); }
  function hnmToggleMode(...args) { return __HrAttendance.hnmToggleMode(...args); }
  function hnmOpenBoard(...args) { return __HrAttendance.hnmOpenBoard(...args); }
  function hnmOpenAssign(...args) { return __HrAttendance.hnmOpenAssign(...args); }
  function hnmAddPosition(...args) { return __HrAttendance.hnmAddPosition(...args); }
  function hnmHotPerson(...args) { return __HrAttendance.hnmHotPerson(...args); }
  function hnmDrawLinks(...args) { return __HrAttendance.hnmDrawLinks(...args); }
  function openPositionNeedModal(...args) { return __HrAttendance.openPositionNeedModal(...args); }
  function fillPosNeedPositionSelect(...args) { return __HrAttendance.fillPosNeedPositionSelect(...args); }
  function closePositionNeedModal(...args) { return __HrAttendance.closePositionNeedModal(...args); }
  function handlePositionNeedSubmit(...args) { return __HrAttendance.handlePositionNeedSubmit(...args); }
  function deletePositionNeed(...args) { return __HrAttendance.deletePositionNeed(...args); }
  function posNeedIdForPosition(...args) { return __HrAttendance.posNeedIdForPosition(...args); }
  function ensurePositionNeedsFromPositions(...args) { return __HrAttendance.ensurePositionNeedsFromPositions(...args); }
  function hrSetPositionNeedQty(...args) { return __HrAttendance.hrSetPositionNeedQty(...args); }
  function syncPositionNeedsFromEmployees(...args) { return __HrAttendance.syncPositionNeedsFromEmployees(...args); }

  // MODULE TACH: hr-board.js
  const __HrBoard = initHrBoard({ state, HR_DEPARTMENTS, attRecordOf, attStatusOf, ensureAttRecord, escapeHTML, fmtDateDMY, hrAssignmentsOf, hrDeptAliasOf, hrEmpById, hrEmpDept, hrEmpName, hrNeedModeOf, hrNeedSplitOf, hrPosById, hrPosName, hrScheduleIcons, hrShiftDateISO, hrStripDiacritics, hrStripForMatch, hrTodayISO, toMinT, renderHrAfterBoardChange, renderHrView, requireEditPermission, saveHrData, showToast, trackDeleted });
  const { BOARD_SHIFT_PRESETS, SHIFT_EPOCH, SHIFT_VERSIONS_MAX, HR_DOW_SHORT } = __HrBoard;
  function hrShiftCfg(...args) { return __HrBoard.hrShiftCfg(...args); }
  function hrShiftVersionsOf(...args) { return __HrBoard.hrShiftVersionsOf(...args); }
  function hrShiftEffectiveFromOf(...args) { return __HrBoard.hrShiftEffectiveFromOf(...args); }
  function hrShiftBrkH(...args) { return __HrBoard.hrShiftBrkH(...args); }
  function hrShiftBrkWinFrom(...args) { return __HrBoard.hrShiftBrkWinFrom(...args); }
  function hrShiftBrkWin(...args) { return __HrBoard.hrShiftBrkWin(...args); }
  function hrShortName(...args) { return __HrBoard.hrShortName(...args); }
  function fmtHour(...args) { return __HrBoard.fmtHour(...args); }
  function hrHalfHourOptions(...args) { return __HrBoard.hrHalfHourOptions(...args); }
  function hrShiftRange(...args) { return __HrBoard.hrShiftRange(...args); }
  function hrBoardResolveShiftMode(...args) { return __HrBoard.hrBoardResolveShiftMode(...args); }
  function hrAssignmentStartMin(...args) { return __HrBoard.hrAssignmentStartMin(...args); }
  function hrAssignmentInterval(...args) { return __HrBoard.hrAssignmentInterval(...args); }
  function hrAssignmentBaseEnd(...args) { return __HrBoard.hrAssignmentBaseEnd(...args); }
  function hrAssignmentScheduleOf(...args) { return __HrBoard.hrAssignmentScheduleOf(...args); }
  function hrReconcileAssignmentGroup(...args) { return __HrBoard.hrReconcileAssignmentGroup(...args); }
  function hrReconcileAssignmentEnds(...args) { return __HrBoard.hrReconcileAssignmentEnds(...args); }
  function hrReconcileAllAssignmentEnds(...args) { return __HrBoard.hrReconcileAllAssignmentEnds(...args); }
  function hrCommitAssignmentProposal(...args) { return __HrBoard.hrCommitAssignmentProposal(...args); }
  function hrSplitAssignmentHoursDate(...args) { return __HrBoard.hrSplitAssignmentHoursDate(...args); }
  function hrAssignTimesOf(...args) { return __HrBoard.hrAssignTimesOf(...args); }
  function fmtHm(...args) { return __HrBoard.fmtHm(...args); }
  function hrSplitHoursHC(...args) { return __HrBoard.hrSplitHoursHC(...args); }
  function hrSplitHoursHCMin(...args) { return __HrBoard.hrSplitHoursHCMin(...args); }
  function hrCalCfgOf(...args) { return __HrBoard.hrCalCfgOf(...args); }
  function hrDayKindOf(...args) { return __HrBoard.hrDayKindOf(...args); }
  function hrIsRestDay(...args) { return __HrBoard.hrIsRestDay(...args); }
  function hrSplitHoursHCDate(...args) { return __HrBoard.hrSplitHoursHCDate(...args); }
  function openHrCalendarModal(...args) { return __HrBoard.openHrCalendarModal(...args); }
  function closeHrCalendarModal(...args) { return __HrBoard.closeHrCalendarModal(...args); }
  function hrCalSetMonth(...args) { return __HrBoard.hrCalSetMonth(...args); }
  function hrCalToggleDay(...args) { return __HrBoard.hrCalToggleDay(...args); }
  function hrCalToggleWeekday(...args) { return __HrBoard.hrCalToggleWeekday(...args); }
  function renderHrCalendarModal(...args) { return __HrBoard.renderHrCalendarModal(...args); }
  function handleHrCalendarSubmit(...args) { return __HrBoard.handleHrCalendarSubmit(...args); }
  function hrSyncAttPositionsFromAssignments(...args) { return __HrBoard.hrSyncAttPositionsFromAssignments(...args); }
  function hrInitials(...args) { return __HrBoard.hrInitials(...args); }
  function hrEmployeeEmployedOnDate(...args) { return __HrBoard.hrEmployeeEmployedOnDate(...args); }
  function renderHrBoardAssignmentAlert(...args) { return __HrBoard.renderHrBoardAssignmentAlert(...args); }
  function renderHrBoard(...args) { return __HrBoard.renderHrBoard(...args); }
  function hrBoardSetDate(...args) { return __HrBoard.hrBoardSetDate(...args); }
  function hrBoardShiftDay(...args) { return __HrBoard.hrBoardShiftDay(...args); }
  function hrBoardGoToday(...args) { return __HrBoard.hrBoardGoToday(...args); }
  function hrBoardSetDept(...args) { return __HrBoard.hrBoardSetDept(...args); }
  function hrBoardSetShiftMode(...args) { return __HrBoard.hrBoardSetShiftMode(...args); }
  function hrBoardCycleShiftMode(...args) { return __HrBoard.hrBoardCycleShiftMode(...args); }
  function hrBoardAssignCandidates(...args) { return __HrBoard.hrBoardAssignCandidates(...args); }
  function renderBoardAssignSuggestions(...args) { return __HrBoard.renderBoardAssignSuggestions(...args); }
  function pickBoardAssignEmployee(...args) { return __HrBoard.pickBoardAssignEmployee(...args); }
  function fillBoardAssignTimeSelects(...args) { return __HrBoard.fillBoardAssignTimeSelects(...args); }
  function hrBoardOpenAssign(...args) { return __HrBoard.hrBoardOpenAssign(...args); }
  function closeBoardAssignModal(...args) { return __HrBoard.closeBoardAssignModal(...args); }
  function handleBoardAssignSubmit(...args) { return __HrBoard.handleBoardAssignSubmit(...args); }
  function hrBoardRemoveAssign(...args) { return __HrBoard.hrBoardRemoveAssign(...args); }
  function hrBoardDragStart(...args) { return __HrBoard.hrBoardDragStart(...args); }
  function hrBoardDrop(...args) { return __HrBoard.hrBoardDrop(...args); }
  function openShiftModal(...args) { return __HrBoard.openShiftModal(...args); }
  function renderShiftRows(...args) { return __HrBoard.renderShiftRows(...args); }
  function setShiftTypePreset(...args) { return __HrBoard.setShiftTypePreset(...args); }
  function closeShiftModal(...args) { return __HrBoard.closeShiftModal(...args); }
  function handleShiftSubmit(...args) { return __HrBoard.handleShiftSubmit(...args); }
  function hrFmtVnDate(...args) { return __HrBoard.hrFmtVnDate(...args); }
  function hrShiftRowsFromDom(...args) { return __HrBoard.hrShiftRowsFromDom(...args); }
  function hrShiftApplyVersion(...args) { return __HrBoard.hrShiftApplyVersion(...args); }
  function hrDeleteShiftVersion(...args) { return __HrBoard.hrDeleteShiftVersion(...args); }
  function renderShiftHistory(...args) { return __HrBoard.renderShiftHistory(...args); }
  function hrSyncShiftBreakCells(...args) { return __HrBoard.hrSyncShiftBreakCells(...args); }
  function hrFillExactBreakDefault(...args) { return __HrBoard.hrFillExactBreakDefault(...args); }
  function hrRefreshShiftPreviews(...args) { return __HrBoard.hrRefreshShiftPreviews(...args); }
  function hrVnDateLong(...args) { return __HrBoard.hrVnDateLong(...args); }
  function hrRefreshShiftEffectiveNote(...args) { return __HrBoard.hrRefreshShiftEffectiveNote(...args); }
  function migrateShiftEffectiveDates(...args) { return __HrBoard.migrateShiftEffectiveDates(...args); }

  // MODULE TACH: hr-ci.js
  const __HrCi = initHrCi({ HR_IMPORT_MAX_COLS, HR_IMPORT_MAX_ROWS, HR_ROWS_PAGE, LEAVE_WORK_HOURS_PER_DAY, attRecordOf, attStatusOf, canApproveLeave, canPayLock, checkinRecordOfMap, ensureAttRecord, ensureXlsx, escapeHTML, fmtDateDMY, fmtHm, fmtHour, hideTreLoading, hrAssignmentInterval, hrAssignmentScheduleOf, hrAssignmentStartMin, hrEmpById, hrEmpDept, hrEmpName, hrIsRestDay, hrMoreRowHtml, hrNormCode, hrNormNameKey, hrPosName, hrRowsLimit, hrScheduleIcons, hrSheetUsedRange, hrShiftCfg, hrShiftDateISO, hrShiftRange, hrSplitHoursHCDate, hrSplitHoursHCMin, hrStripDiacritics, hrTodayISO, leaveDurationText, openOvertimeModal, overtimeEffectivePlannedMin, renderHrView, requireEditPermission, requirePayApply, requirePayLock, saveHrData, showToast, showTreLoading, state, trackDeleted });
  const { CI_EARLY_ALLOW_MIN, CI_OT_BLOCK_MIN, CI_LATE_TOL_MIN, CI_WORK_DAY_MAX_MIN, HR_CI_UI_KEY, CI_VERDICT, CI_ANOMALY_LABEL, CI_CHIP_DEFS, PAY_ROW_STATUS, PAY_ACTION_LABEL } = __HrCi;
  function ciNormTime(...args) { return __HrCi.ciNormTime(...args); }
  function ciTimeFromNum(...args) { return __HrCi.ciTimeFromNum(...args); }
  function ciSerialToDateTime(...args) { return __HrCi.ciSerialToDateTime(...args); }
  function ciNormDateTime(...args) { return __HrCi.ciNormDateTime(...args); }
  function ciFindHeaderRow(...args) { return __HrCi.ciFindHeaderRow(...args); }
  function ciAutoMapCols(...args) { return __HrCi.ciAutoMapCols(...args); }
  function ciResolveEmployee(...args) { return __HrCi.ciResolveEmployee(...args); }
  function importCheckinsFromSheet(...args) { return __HrCi.importCheckinsFromSheet(...args); }
  function upsertCheckin(...args) { return __HrCi.upsertCheckin(...args); }
  function checkinRecordOf(...args) { return __HrCi.checkinRecordOf(...args); }
  function applyCheckinRecord(...args) { return __HrCi.applyCheckinRecord(...args); }
  function ciMonthShort(...args) { return __HrCi.ciMonthShort(...args); }
  function ciPayLockOfMonth(...args) { return __HrCi.ciPayLockOfMonth(...args); }
  function ciRequireMonthUnlocked(...args) { return __HrCi.ciRequireMonthUnlocked(...args); }
  function ciMonthsOfRange(...args) { return __HrCi.ciMonthsOfRange(...args); }
  function ciRequireRangeUnlocked(...args) { return __HrCi.ciRequireRangeUnlocked(...args); }
  function applyAllCheckins(...args) { return __HrCi.applyAllCheckins(...args); }
  function deleteCheckin(...args) { return __HrCi.deleteCheckin(...args); }
  function deleteCheckinsAll(...args) { return __HrCi.deleteCheckinsAll(...args); }
  function ciBulkPlanOf(...args) { return __HrCi.ciBulkPlanOf(...args); }
  function openCiBulkModal(...args) { return __HrCi.openCiBulkModal(...args); }
  function closeCiBulkModal(...args) { return __HrCi.closeCiBulkModal(...args); }
  function ciBulkSubmit(...args) { return __HrCi.ciBulkSubmit(...args); }
  function renderHrCheckinTable(...args) { return __HrCi.renderHrCheckinTable(...args); }
  function ciBuildCtx(...args) { return __HrCi.ciBuildCtx(...args); }
  function ciWithCtx(...args) { return __HrCi.ciWithCtx(...args); }
  function ciCheckinOf(...args) { return __HrCi.ciCheckinOf(...args); }
  function ciPunchListOf(...args) { return __HrCi.ciPunchListOf(...args); }
  function ciPlanNightOf(...args) { return __HrCi.ciPlanNightOf(...args); }
  function ciNightPairOf(...args) { return __HrCi.ciNightPairOf(...args); }
  function ciNightUsedByPrevOf(...args) { return __HrCi.ciNightUsedByPrevOf(...args); }
  function ciUsablePunchesOf(...args) { return __HrCi.ciUsablePunchesOf(...args); }
  function ciNightConsumedOf(...args) { return __HrCi.ciNightConsumedOf(...args); }
  function ciAttRecordOf(...args) { return __HrCi.ciAttRecordOf(...args); }
  function ciApprovedLeaveOf(...args) { return __HrCi.ciApprovedLeaveOf(...args); }
  function ciAttStatusOf(...args) { return __HrCi.ciAttStatusOf(...args); }
  function ciOtListOf(...args) { return __HrCi.ciOtListOf(...args); }
  function ciPad2(...args) { return __HrCi.ciPad2(...args); }
  function ciToMin(...args) { return __HrCi.ciToMin(...args); }
  function ciFromMin(...args) { return __HrCi.ciFromMin(...args); }
  function ciSplitForDate(...args) { return __HrCi.ciSplitForDate(...args); }
  function ciMachineDays(...args) { return __HrCi.ciMachineDays(...args); }
  function ciAckOf(...args) { return __HrCi.ciAckOf(...args); }
  function ciAssignmentsOn(...args) { return __HrCi.ciAssignmentsOn(...args); }
  function ciPlannedOf(...args) { return __HrCi.ciPlannedOf(...args); }
  function ciShiftGuess(...args) { return __HrCi.ciShiftGuess(...args); }
  function ciOtOf(...args) { return __HrCi.ciOtOf(...args); }
  function ciActualSplit(...args) { return __HrCi.ciActualSplit(...args); }
  function ciLeaveInfoOf(...args) { return __HrCi.ciLeaveInfoOf(...args); }
  function ciCompareDay(...args) { return __HrCi.ciCompareDay(...args); }
  function ciMachineTimeTextOf(...args) { return __HrCi.ciMachineTimeTextOf(...args); }
  function ciAnomalyOf(...args) { return __HrCi.ciAnomalyOf(...args); }
  function ciRowsForRange(...args) { return __HrCi.ciRowsForRange(...args); }
  function ciRowsForRangeInner(...args) { return __HrCi.ciRowsForRangeInner(...args); }
  function ciSummaryOf(...args) { return __HrCi.ciSummaryOf(...args); }
  function ciUiSaved(...args) { return __HrCi.ciUiSaved(...args); }
  function ciSaveUi(...args) { return __HrCi.ciSaveUi(...args); }
  function ciMonthRange(...args) { return __HrCi.ciMonthRange(...args); }
  function ciDefaultMonth(...args) { return __HrCi.ciDefaultMonth(...args); }
  function ciShiftDays(...args) { return __HrCi.ciShiftDays(...args); }
  function ciDefaultDay(...args) { return __HrCi.ciDefaultDay(...args); }
  function ciIsoWeekOf(...args) { return __HrCi.ciIsoWeekOf(...args); }
  function ciIsoWeekKey(...args) { return __HrCi.ciIsoWeekKey(...args); }
  function ciIsoWeekRange(...args) { return __HrCi.ciIsoWeekRange(...args); }
  function ciPeriodLabelOf(...args) { return __HrCi.ciPeriodLabelOf(...args); }
  function ciRangeOf(...args) { return __HrCi.ciRangeOf(...args); }
  function ciReadUi(...args) { return __HrCi.ciReadUi(...args); }
  function ciBaseDayOf(...args) { return __HrCi.ciBaseDayOf(...args); }
  function applyCiPeriodUi(...args) { return __HrCi.applyCiPeriodUi(...args); }
  function ciSyncToolbar(...args) { return __HrCi.ciSyncToolbar(...args); }
  function ciSetPeriodMode(...args) { return __HrCi.ciSetPeriodMode(...args); }
  function ciShiftPeriod(...args) { return __HrCi.ciShiftPeriod(...args); }
  function ciShiftMonth(...args) { return __HrCi.ciShiftMonth(...args); }
  function ciGoToday(...args) { return __HrCi.ciGoToday(...args); }
  function ciOnDayInput(...args) { return __HrCi.ciOnDayInput(...args); }
  function ciGotoDay(...args) { return __HrCi.ciGotoDay(...args); }
  function ciFilterByEmployee(...args) { return __HrCi.ciFilterByEmployee(...args); }
  function ciChip(...args) { return __HrCi.ciChip(...args); }
  function ciPlanCell(...args) { return __HrCi.ciPlanCell(...args); }
  function ciMachineCell(...args) { return __HrCi.ciMachineCell(...args); }
  function ciActualCell(...args) { return __HrCi.ciActualCell(...args); }
  function ciDiffCell(...args) { return __HrCi.ciDiffCell(...args); }
  function ciLeaveOtCell(...args) { return __HrCi.ciLeaveOtCell(...args); }
  function ciActionCell(...args) { return __HrCi.ciActionCell(...args); }
  function ciChipCountOf(...args) { return __HrCi.ciChipCountOf(...args); }
  function ciChipLabelOf(...args) { return __HrCi.ciChipLabelOf(...args); }
  function ciChipsHtml(...args) { return __HrCi.ciChipsHtml(...args); }
  function ciOnChipClick(...args) { return __HrCi.ciOnChipClick(...args); }
  function ciScrollToFirstRow(...args) { return __HrCi.ciScrollToFirstRow(...args); }
  function ciRenderCheckinTable(...args) { return __HrCi.ciRenderCheckinTable(...args); }
  function ciSuggestEndFills(...args) { return __HrCi.ciSuggestEndFills(...args); }
  function ciSuggestEndFillsInner(...args) { return __HrCi.ciSuggestEndFillsInner(...args); }
  function ciApplyEndFills(...args) { return __HrCi.ciApplyEndFills(...args); }
  function openCiEndfillModal(...args) { return __HrCi.openCiEndfillModal(...args); }
  function closeCiEndfillModal(...args) { return __HrCi.closeCiEndfillModal(...args); }
  function renderCiEndfillList(...args) { return __HrCi.renderCiEndfillList(...args); }
  function applyCiEndfill(...args) { return __HrCi.applyCiEndfill(...args); }
  function ciAckDay(...args) { return __HrCi.ciAckDay(...args); }
  function ciUnackDay(...args) { return __HrCi.ciUnackDay(...args); }
  function payWho(...args) { return __HrCi.payWho(...args); }
  function payRowId(...args) { return __HrCi.payRowId(...args); }
  function payRowOf(...args) { return __HrCi.payRowOf(...args); }
  function payRowsOfMonth(...args) { return __HrCi.payRowsOfMonth(...args); }
  function paySaveRow(...args) { return __HrCi.paySaveRow(...args); }
  function paySnapshotOf(...args) { return __HrCi.paySnapshotOf(...args); }
  function payEffectiveOf(...args) { return __HrCi.payEffectiveOf(...args); }
  function payAcceptRow(...args) { return __HrCi.payAcceptRow(...args); }
  function payRejectOtRow(...args) { return __HrCi.payRejectOtRow(...args); }
  function payWaiveRow(...args) { return __HrCi.payWaiveRow(...args); }
  function payEditRequest(...args) { return __HrCi.payEditRequest(...args); }
  function payMarkAddOt(...args) { return __HrCi.payMarkAddOt(...args); }
  function payApproveRow(...args) { return __HrCi.payApproveRow(...args); }
  function payRejectRow(...args) { return __HrCi.payRejectRow(...args); }
  function paySyncOtApproved(...args) { return __HrCi.paySyncOtApproved(...args); }
  function paySyncOtRejected(...args) { return __HrCi.paySyncOtRejected(...args); }
  function payRowChipHtml(...args) { return __HrCi.payRowChipHtml(...args); }
  function ciPayInfoHtml(...args) { return __HrCi.ciPayInfoHtml(...args); }
  function openCiPayModal(...args) { return __HrCi.openCiPayModal(...args); }
  function closeCiPayModal(...args) { return __HrCi.closeCiPayModal(...args); }
  function syncCiPayForm(...args) { return __HrCi.syncCiPayForm(...args); }
  function ciPaySubmit(...args) { return __HrCi.ciPaySubmit(...args); }
  function ciTimesheetHours(...args) { return __HrCi.ciTimesheetHours(...args); }
  function openCheckinImportModal(...args) { return __HrCi.openCheckinImportModal(...args); }
  function closeCheckinImportModal(...args) { return __HrCi.closeCheckinImportModal(...args); }
  function handleCheckinImportFile(...args) { return __HrCi.handleCheckinImportFile(...args); }
  function doCheckinImport(...args) { return __HrCi.doCheckinImport(...args); }

  // MODULE TACH: hr-payroll.js
  const __HrPayroll = initHrPayroll({ state, saveHrData, renderHrView, showToast, escapeHTML, fmtHm, fmtDateDMY, ciReadUi, ciDefaultMonth, ciMonthShort, hrScheduleIcons, requirePayLock, canApproveLeave, APP_VERSION, CI_EARLY_ALLOW_MIN, CI_OT_BLOCK_MIN, CI_LATE_TOL_MIN, CI_WORK_DAY_MAX_MIN, HR_DEPARTMENTS, hrShiftCfg, hrShiftBrkH, ciMonthRange, ciRowsForRange, hrEmpById, hrEmpName, HR_DOW_SHORT, payWho });
  const { PAY_LOCK_STATUS } = __HrPayroll;
  function payLockOf(...args) { return __HrPayroll.payLockOf(...args); }
  function payRuleSetOf(...args) { return __HrPayroll.payRuleSetOf(...args); }
  function payShiftSnapOf(...args) { return __HrPayroll.payShiftSnapOf(...args); }
  function payHashStr(...args) { return __HrPayroll.payHashStr(...args); }
  function payLockScan(...args) { return __HrPayroll.payLockScan(...args); }
  function payPrepareLock(...args) { return __HrPayroll.payPrepareLock(...args); }
  function payDriftOfLock(...args) { return __HrPayroll.payDriftOfLock(...args); }
  function payApproveLock(...args) { return __HrPayroll.payApproveLock(...args); }
  function payReopenLock(...args) { return __HrPayroll.payReopenLock(...args); }
  function payLockMonthOf(...args) { return __HrPayroll.payLockMonthOf(...args); }
  function payLockBtnStateHtml(...args) { return __HrPayroll.payLockBtnStateHtml(...args); }
  function hrPayCardIsOpen(...args) { return __HrPayroll.hrPayCardIsOpen(...args); }
  function renderHrPayCard(...args) { return __HrPayroll.renderHrPayCard(...args); }
  function payLockModalInfoHtml(...args) { return __HrPayroll.payLockModalInfoHtml(...args); }
  function openPayLockModal(...args) { return __HrPayroll.openPayLockModal(...args); }
  function closePayLockModal(...args) { return __HrPayroll.closePayLockModal(...args); }
  function payLockSubmit(...args) { return __HrPayroll.payLockSubmit(...args); }
  function paySlipRowsOf(...args) { return __HrPayroll.paySlipRowsOf(...args); }
  function paySlipPagesHtml(...args) { return __HrPayroll.paySlipPagesHtml(...args); }
  function renderPayPrintPreview(...args) { return __HrPayroll.renderPayPrintPreview(...args); }
  function openPayPrintModal(...args) { return __HrPayroll.openPayPrintModal(...args); }
  function closePayPrintModal(...args) { return __HrPayroll.closePayPrintModal(...args); }
  function doPayPrint(...args) { return __HrPayroll.doPayPrint(...args); }
  function payMarkPaperSigned(...args) { return __HrPayroll.payMarkPaperSigned(...args); }
  function paySlipCount(...args) { return __HrPayroll.paySlipCount(...args); }

  // MODULE TACH: hr-shell.js
  const __HrShell = initHrShell({ ciDefaultMonth, ciMonthShort, ciReadUi, computeAttendanceStats, fmtDateDMY, hrDeptAliasOf, hrNeedAllRows, hrNeedDateISO, hrNeedTotalsOf, hrOpenCard, hrTodayISO, leaveDaysCount, payLockOf, payRowsOfMonth, state });
  const { HR_DOCK_GROUPS, HR_CARD_DEFS } = __HrShell;
  function hrDockState(...args) { return __HrShell.hrDockState(...args); }
  function hrDockSetHidden(...args) { return __HrShell.hrDockSetHidden(...args); }
  function hrDockRender(...args) { return __HrShell.hrDockRender(...args); }
  function hrDockToggle(...args) { return __HrShell.hrDockToggle(...args); }
  function hrDockOpenGroup(...args) { return __HrShell.hrDockOpenGroup(...args); }
  function hrDockBack(...args) { return __HrShell.hrDockBack(...args); }
  function hrDockClose(...args) { return __HrShell.hrDockClose(...args); }
  function hrDockBadges(...args) { return __HrShell.hrDockBadges(...args); }
  function updateHrCardGrid(...args) { return __HrShell.updateHrCardGrid(...args); }
  function syncHrMiniActive(...args) { return __HrShell.syncHrMiniActive(...args); }

  // MODULE TACH: hr-overtime.js
  const __HrOvertime = initHrOvertime({ state, saveHrData, renderHrView, showToast, escapeHTML, fmtHm, fmtDateDMY, fmtHour, canArea, canEditAnything, canPayLock, requireEditPermission, trackDeleted, HR_DEPARTMENTS, hrDeptAliasOf, hrStripDiacritics, hrStripForMatch, hrEmpById, hrEmpName, hrEmpDept, hrPosById, hrPosName, hrAssignmentsOf, hrAssignmentScheduleOf, hrAssignmentStartMin, hrAssignmentInterval, hrReconcileAssignmentEnds, hrSyncAttPositionsFromAssignments, hrBumpIndex, hrSplitAssignmentHoursDate, hrSplitHoursHCDate, hrIsRestDay, hrHalfHourOptions, hrShiftCfg, hrShiftRange, hrScheduleIcons, ensureAttRecord, payRowOf, payMarkAddOt, paySyncOtApproved, paySyncOtRejected, renderHrAfterBoardChange, ensureOvertimeBackfill, convertSolar2Lunar });
  function toMinT(...args) { return __HrOvertime.toMinT(...args); }
  function overtimeActualMin(...args) { return __HrOvertime.overtimeActualMin(...args); }
  function overtimeEffectivePlannedMin(...args) { return __HrOvertime.overtimeEffectivePlannedMin(...args); }
  function hrAssignmentWorktimeOf(...args) { return __HrOvertime.hrAssignmentWorktimeOf(...args); }
  function overtimePlannedText(...args) { return __HrOvertime.overtimePlannedText(...args); }
  function overtimeActor(...args) { return __HrOvertime.overtimeActor(...args); }
  function sameOvertimeActor(...args) { return __HrOvertime.sameOvertimeActor(...args); }
  function overtimeCanProcessOvertimeActor(...args) { return __HrOvertime.overtimeCanProcessOvertimeActor(...args); }
  function overtimeSnapshot(...args) { return __HrOvertime.overtimeSnapshot(...args); }
  function overtimePositionLabel(...args) { return __HrOvertime.overtimePositionLabel(...args); }
  function appendOvertimeAudit(...args) { return __HrOvertime.appendOvertimeAudit(...args); }
  function overtimeNormalizedStatus(...args) { return __HrOvertime.overtimeNormalizedStatus(...args); }
  function overtimeIsEditableStatus(...args) { return __HrOvertime.overtimeIsEditableStatus(...args); }
  function overtimeCanRequestAmendment(...args) { return __HrOvertime.overtimeCanRequestAmendment(...args); }
  function overtimeAuditActionLabel(...args) { return __HrOvertime.overtimeAuditActionLabel(...args); }
  function overtimeAuditHtml(...args) { return __HrOvertime.overtimeAuditHtml(...args); }
  function hrAssignmentRecencyCompare(...args) { return __HrOvertime.hrAssignmentRecencyCompare(...args); }
  function hrDedupeOvertimeAssignments(...args) { return __HrOvertime.hrDedupeOvertimeAssignments(...args); }
  function overtimeValidClock(...args) { return __HrOvertime.overtimeValidClock(...args); }
  function overtimeSyncTargetEnd(...args) { return __HrOvertime.overtimeSyncTargetEnd(...args); }
  function overtimeAssignmentCreateProposal(...args) { return __HrOvertime.overtimeAssignmentCreateProposal(...args); }
  function overtimeAssignmentProposal(...args) { return __HrOvertime.overtimeAssignmentProposal(...args); }
  function overtimeRestoreAssignment(...args) { return __HrOvertime.overtimeRestoreAssignment(...args); }
  function overtimeResetAssignmentsToShiftEnd(...args) { return __HrOvertime.overtimeResetAssignmentsToShiftEnd(...args); }
  function applyOvertimeAssignmentSync(...args) { return __HrOvertime.applyOvertimeAssignmentSync(...args); }
  function overtimeEndSourceLabel(...args) { return __HrOvertime.overtimeEndSourceLabel(...args); }
  function openOvertimeSyncModal(...args) { return __HrOvertime.openOvertimeSyncModal(...args); }
  function closeOvertimeSyncModal(...args) { return __HrOvertime.closeOvertimeSyncModal(...args); }
  function applyOvertimeSyncFromModal(...args) { return __HrOvertime.applyOvertimeSyncFromModal(...args); }
  function overtimeDepartmentOf(...args) { return __HrOvertime.overtimeDepartmentOf(...args); }
  function overtimeTopReasons(...args) { return __HrOvertime.overtimeTopReasons(...args); }
  function overtimeReasonHtml(...args) { return __HrOvertime.overtimeReasonHtml(...args); }
  function overtimeEncodedValue(...args) { return __HrOvertime.overtimeEncodedValue(...args); }
  function overtimeDecodedValue(...args) { return __HrOvertime.overtimeDecodedValue(...args); }
  function overtimeCardStatusCounts(...args) { return __HrOvertime.overtimeCardStatusCounts(...args); }
  function overtimeCompactDetailRow(...args) { return __HrOvertime.overtimeCompactDetailRow(...args); }
  function toggleHrOvertimeDepartmentDetails(...args) { return __HrOvertime.toggleHrOvertimeDepartmentDetails(...args); }
  function renderHrOvertimeGroupCards(...args) { return __HrOvertime.renderHrOvertimeGroupCards(...args); }
  function overtimeCalPad2(...args) { return __HrOvertime.overtimeCalPad2(...args); }
  function overtimeCalTodayISO(...args) { return __HrOvertime.overtimeCalTodayISO(...args); }
  function overtimeCalEnsureMonth(...args) { return __HrOvertime.overtimeCalEnsureMonth(...args); }
  function hrOvertimeCalState(...args) { return __HrOvertime.hrOvertimeCalState(...args); }
  function hrOvertimeSetView(...args) { return __HrOvertime.hrOvertimeSetView(...args); }
  function hrOvertimeCalSetMonth(...args) { return __HrOvertime.hrOvertimeCalSetMonth(...args); }
  function hrOvertimeCalShiftMonth(...args) { return __HrOvertime.hrOvertimeCalShiftMonth(...args); }
  function hrOvertimeCalGoToday(...args) { return __HrOvertime.hrOvertimeCalGoToday(...args); }
  function overtimeCalCells(...args) { return __HrOvertime.overtimeCalCells(...args); }
  function overtimeCalDayHtml(...args) { return __HrOvertime.overtimeCalDayHtml(...args); }
  function renderHrOvertimeCalendar(...args) { return __HrOvertime.renderHrOvertimeCalendar(...args); }
  function overtimeCalEnsureModal(...args) { return __HrOvertime.overtimeCalEnsureModal(...args); }
  function overtimeCalRenderModal(...args) { return __HrOvertime.overtimeCalRenderModal(...args); }
  function hrOvertimeCalOpenDay(...args) { return __HrOvertime.hrOvertimeCalOpenDay(...args); }
  function hrOvertimeCalCloseDay(...args) { return __HrOvertime.hrOvertimeCalCloseDay(...args); }
  function overtimeCalRefreshModal(...args) { return __HrOvertime.overtimeCalRefreshModal(...args); }
  function renderHrOvertimesTable(...args) { return __HrOvertime.renderHrOvertimesTable(...args); }
  function overtimeSelectedEmployeeIds(...args) { return __HrOvertime.overtimeSelectedEmployeeIds(...args); }
  function renderOvertimeSelectedChips(...args) { return __HrOvertime.renderOvertimeSelectedChips(...args); }
  function addOvertimeSelectedEmployee(...args) { return __HrOvertime.addOvertimeSelectedEmployee(...args); }
  function removeOvertimeSelectedEmployee(...args) { return __HrOvertime.removeOvertimeSelectedEmployee(...args); }
  function overtimeClockFromAbsMin(...args) { return __HrOvertime.overtimeClockFromAbsMin(...args); }
  function overtimeShiftEndFor(...args) { return __HrOvertime.overtimeShiftEndFor(...args); }
  function overtimeDefaultTimeFor(...args) { return __HrOvertime.overtimeDefaultTimeFor(...args); }
  function overtimeTimeOptions(...args) { return __HrOvertime.overtimeTimeOptions(...args); }
  function populateOvertimePositionOptions(...args) { return __HrOvertime.populateOvertimePositionOptions(...args); }
  function overtimePositionFieldsFromModal(...args) { return __HrOvertime.overtimePositionFieldsFromModal(...args); }
  function populateOvertimeDepartmentOptions(...args) { return __HrOvertime.populateOvertimeDepartmentOptions(...args); }
  function updateOvertimeDepartmentButton(...args) { return __HrOvertime.updateOvertimeDepartmentButton(...args); }
  function updateOvertimeDefaultTimes(...args) { return __HrOvertime.updateOvertimeDefaultTimes(...args); }
  function markOvertimeTimeManual(...args) { return __HrOvertime.markOvertimeTimeManual(...args); }
  function selectOvertimeDepartmentEmployees(...args) { return __HrOvertime.selectOvertimeDepartmentEmployees(...args); }
  function overtimeDepartmentEmployeeSuggestions(...args) { return __HrOvertime.overtimeDepartmentEmployeeSuggestions(...args); }
  function renderOvertimeEmployeeSuggestions(...args) { return __HrOvertime.renderOvertimeEmployeeSuggestions(...args); }
  function hideOvertimeEmployeeSuggestions(...args) { return __HrOvertime.hideOvertimeEmployeeSuggestions(...args); }
  function pickOvertimeEmployee(...args) { return __HrOvertime.pickOvertimeEmployee(...args); }
  function handleOvertimeEmployeeKeydown(...args) { return __HrOvertime.handleOvertimeEmployeeKeydown(...args); }
  function overtimeDurationText(...args) { return __HrOvertime.overtimeDurationText(...args); }
  function syncOvertimeDurationUI(...args) { return __HrOvertime.syncOvertimeDurationUI(...args); }
  function applyOvertimeQuickTime(...args) { return __HrOvertime.applyOvertimeQuickTime(...args); }
  function applyOvertimeReason(...args) { return __HrOvertime.applyOvertimeReason(...args); }
  function openOvertimeModal(...args) { return __HrOvertime.openOvertimeModal(...args); }
  function closeOvertimeModal(...args) { return __HrOvertime.closeOvertimeModal(...args); }
  function requestOvertimeAmendment(...args) { return __HrOvertime.requestOvertimeAmendment(...args); }
  function closeOvertimeAmendmentModal(...args) { return __HrOvertime.closeOvertimeAmendmentModal(...args); }
  function handleOvertimeAmendmentSubmit(...args) { return __HrOvertime.handleOvertimeAmendmentSubmit(...args); }
  function handleOvertimeSubmit(...args) { return __HrOvertime.handleOvertimeSubmit(...args); }
  function approveOvertime(...args) { return __HrOvertime.approveOvertime(...args); }
  function rejectOvertime(...args) { return __HrOvertime.rejectOvertime(...args); }
  function overtimeBulkPendingRows(...args) { return __HrOvertime.overtimeBulkPendingRows(...args); }
  function bulkApproveOvertimes(...args) { return __HrOvertime.bulkApproveOvertimes(...args); }
  function bulkRejectOvertimes(...args) { return __HrOvertime.bulkRejectOvertimes(...args); }
  function cancelOvertime(...args) { return __HrOvertime.cancelOvertime(...args); }
  function overtimePayRowsForId(...args) { return __HrOvertime.overtimePayRowsForId(...args); }
  function deleteOvertimeRecordInternal(...args) { return __HrOvertime.deleteOvertimeRecordInternal(...args); }
  function deleteOvertimeRecord(...args) { return __HrOvertime.deleteOvertimeRecord(...args); }
  function overtimeBulkHistoryRows(...args) { return __HrOvertime.overtimeBulkHistoryRows(...args); }
  function bulkDeleteOvertimes(...args) { return __HrOvertime.bulkDeleteOvertimes(...args); }
  function deleteOvertime(...args) { return __HrOvertime.deleteOvertime(...args); }
  function approveOvertimeAmendment(...args) { return __HrOvertime.approveOvertimeAmendment(...args); }
  function rejectOvertimeAmendment(...args) { return __HrOvertime.rejectOvertimeAmendment(...args); }
  function resetOvertimeSelection(...args) { return __HrOvertime.resetOvertimeSelection(...args); }

export {
  hrGetReadOnlyRecoverySnapshot,
  hrSaveRecoveryUnionToRepo,
  HR_DEPARTMENTS,
  HR_DEPT_ALIAS,
  hrDeptAliasOf,
  migrateHrDeptMerge,
  HR_NEED_UI_KEY,
  hrNeedReadUi,
  hrNeedWriteUi,
  hrNeedDateISO,
  hrNeedSplitOf,
  hrNeedModeOf,
  hrNeedColCount,
  hrNormDept,
  hrDeptOptions,
  hrEmployeeHasPos,
  hrNeedCtx,
  hrNeedRowMetrics,
  hrNeedAllRows,
  hrNeedTotalsOf,
  hrNeedDeptSummaries,
  hrNeedStatusMeta,
  renderHrNeedCard,
  renderHrNeedTable,
  hnmToolbarHtml,
  hnmKpiHtml,
  hnmBubblesHtml,
  hnmFocusHtml,
  hnmPosRowHtml,
  hnmPosListHtml,
  hnmPersonChipHtml,
  hnmSharedColHtml,
  hnmSelectDept,
  hnmBack,
  hnmSetDate,
  hnmShiftDay,
  hnmToday,
  hnmSetSearch,
  hnmSetOnlyShort,
  hnmSetSkillLinks,
  hnmTogglePos,
  hnmSetNeed,
  hnmToggleMode,
  hnmOpenBoard,
  hnmOpenAssign,
  hnmAddPosition,
  hnmHotPerson,
  hnmDrawLinks,
  LEAVE_TYPES,
  ATT_STATUS,
  approvedLeaveOn,
  attStatusOf,
  attRecordOf,
  autoMapEmployeeField,
  hrSheetUsedRange,
  hrCellAddrToRC,
  hrNormCode,
  hrNormNameKey,
  hrDigits9,
  hrNormGenderStrict,
  hrNormStatusStrict,
  hrEmpIndexBuild,
  hrFindEmployeeMatch,
  hrImportColMap,
  hrImportRowValues,
  hrCountImportMatches,
  hrNextEmployeeCode,
  renderEmployeeImportResult,
  HR_IMPORT_MAX_COLS,
  HR_IMPORT_MAX_ROWS,
  approveLeave,
  canApproveLeave,
  syncLeaveDurationUI,
  overtimeActualMin,
  overtimeEffectivePlannedMin,
  overtimePlannedText,
  overtimeNormalizedStatus,
  overtimeIsEditableStatus,
  overtimeCanRequestAmendment,
  overtimeCanProcessOvertimeActor,
  overtimeAssignmentProposal,
  overtimeAssignmentCreateProposal,
  overtimeBackfillCandidates,
  backfillOvertimeAssignments,
  overtimeRestoreAssignment,
  overtimeResetAssignmentsToShiftEnd,
  applyOvertimeAssignmentSync,
  applyOvertimeSyncFromModal,
  openOvertimeSyncModal,
  closeOvertimeSyncModal,
  hrAssignmentWorktimeOf,
  renderHrOvertimesTable,
  openOvertimeModal,
  closeOvertimeModal,
  closeOvertimeAmendmentModal,
  handleOvertimeSubmit,
  handleOvertimeAmendmentSubmit,
  approveOvertime,
  rejectOvertime,
  bulkApproveOvertimes,
  bulkRejectOvertimes,
  deleteOvertimeRecord,
  bulkDeleteOvertimes,
  toggleHrOvertimeDepartmentDetails,
  deleteOvertime,
  cancelOvertime,
  requestOvertimeAmendment,
  approveOvertimeAmendment,
  rejectOvertimeAmendment,
  overtimeDepartmentEmployeeSuggestions,
  renderOvertimeEmployeeSuggestions,
  pickOvertimeEmployee,
  handleOvertimeEmployeeKeydown,
  hideOvertimeEmployeeSuggestions,
  overtimeSelectedEmployeeIds,
  removeOvertimeSelectedEmployee,
  syncOvertimeDurationUI,
  overtimeDurationText,
  applyOvertimeQuickTime,
  applyOvertimeReason,
  markOvertimeTimeManual,
  updateOvertimeDefaultTimes,
  updateOvertimeDepartmentButton,
  selectOvertimeDepartmentEmployees,
  populateOvertimeDepartmentOptions,
  populateOvertimePositionOptions,
  overtimeClockFromAbsMin,
  overtimeShiftEndFor,
  overtimeDefaultTimeFor,
  closeEmployeeImportModal,
  closeEmployeeModal,
  closeLeaveModal,
  closePositionModal,
  closeRecruitmentModal,
  closePositionNeedModal,
  collectEmployeeSkills,
  computeAttendanceStats,
  computeWorkerEvaluation,
  setWorkerEvaluationEfficiencyProvider,
  setWorkerEvaluationGrade,
  setWorkerEvaluationView,
  openWorkerEvaluationAttendance,
  openWorkerEvaluationAssignmentDate,
  renderWorkerEvaluation,
  computeLeaveStats,
  deleteEmployee,
  deleteLeave,
  deletePosition,
  deleteRecruitment,
  deletePositionNeed,
  hrSetPositionNeedQty,
  ensurePositionNeedsFromPositions,
  doEmployeeImport,
  handleEmployeeImportFile,
  handleEmployeeSubmit,
  handleLeaveEmployeeKeydown,
  handleLeaveSubmit,
  handlePositionSubmit,
  handleRecruitmentSubmit,
  handlePositionNeedSubmit,
  hideLeaveEmployeeSuggestions,
  hrAttGoToday,
  hrAttSetDate,
  hrAttSetMonth,
  hrAttShiftDay,
  hrTodayISO,
  hrEmpByName,
  hrOpenCard,
  hrCloseOpenCard,
  hrPositionDetailOverlay,
  HR_CARD_DEFS,
  HR_DOCK_GROUPS,
  hrDockState,
  hrDockRender,
  hrDockToggle,
  hrDockOpenGroup,
  hrDockBack,
  hrDockClose,
  hrDockBadges,
  hrEmpById,
  hrAssignmentsOf,
  hrDataVersion,
  hrAssignmentScheduleOf,
  hrPosById,
  hrPosName,
  hrPositionsNamesOf,
  hrPressWorkersNamesOf,
  hrWorkersForPress,
  isPressEpPos,
  hrWorkersForProduct,
  pressPositionPatternFor,
  importEmployeesFromSheet,
  leaveEmployeeSuggestions,
  loadHrData,
  openEmployeeImportModal,
  openEmployeeModal,
  syncEmployeeQuitDateRow,
  openLeaveModal,
  openPositionModal,
  openRecruitmentModal,
  openPositionNeedModal,
  pendingLeaveOn,
  pickLeaveEmployee,
  renderEmployeeSkillsBox,
  renderHrAttendanceCard,
  renderHrAttendanceStats,
  renderHrEmployeesTable,
  renderHrPositionsTable,
  renderHrRecruitmentTable,
  renderPositionNeedsTable,
  renderHrBoard,
  hrBoardSetDate,
  hrBoardShiftDay,
  hrBoardGoToday,
  hrBoardSetDept,
  hrBoardSetShiftMode,
  hrBoardCycleShiftMode,
  hrBoardOpenAssign,
  closeBoardAssignModal,
  handleBoardAssignSubmit,
  hrBoardRemoveAssign,
  hrBoardDragStart,
  hrBoardDrop,
  renderBoardAssignSuggestions,
  pickBoardAssignEmployee,
  openShiftModal,
  closeShiftModal,
  handleShiftSubmit,
  setShiftTypePreset,
  hrShiftCfg,
  hrAssignmentInterval,
  hrShiftRange,
  hrShiftBrkH,
  hrShiftBrkWin,
  hrShiftBrkWinFrom,
  hrShiftVersionsOf,
  hrShiftEffectiveFromOf,
  hrShiftApplyVersion,
  hrShiftRowsFromDom,
  renderShiftHistory,
  hrDeleteShiftVersion,
  hrVnDateLong,
  hrSyncShiftBreakCells,
  hrRefreshShiftPreviews,
  hrRefreshShiftEffectiveNote,
  hrFmtVnDate,
  migrateShiftEffectiveDates,
  SHIFT_EPOCH,
  SHIFT_VERSIONS_MAX,
  renderShiftRows,
  hrAssignTimesOf,
  hrSplitHoursHC,
  hrCalCfgOf,
  hrDayKindOf,
  hrIsRestDay,
  hrSplitHoursHCDate,
  openHrCalendarModal,
  closeHrCalendarModal,
  hrCalSetMonth,
  hrCalToggleDay,
  hrCalToggleWeekday,
  renderHrCalendarModal,
  handleHrCalendarSubmit,
  HR_DOW_SHORT,
  hrShortName,
  fmtHour,
  BOARD_SHIFT_PRESETS,
  renderHrView,
  renderHrVisible,
  hrShowMoreRows,
  saveHrData,
  hrCardRenderParts,
  renderHrAfterBoardChange,
  renderHrCheckinTable,
  ciCompareDay,
  ciActionCell,
  ciRowsForRange,
  ciSummaryOf,
  ciSuggestEndFills,
  ciApplyEndFills,
  ciAckDay,
  ciUnackDay,
  ciActualSplit,
  CI_ANOMALY_LABEL,
  ciAnomalyOf,
  ciPunchListOf,
  ciPlanNightOf,
  ciNightPairOf,
  ciNightConsumedOf,
  ciUsablePunchesOf,
  ciPlannedOf,
  ciTimesheetHours,
  ciShiftMonth,
  ciShiftPeriod,
  ciGoToday,
  ciSetPeriodMode,
  ciRangeOf,
  ciDefaultDay,
  ciIsoWeekOf,
  ciIsoWeekKey,
  ciIsoWeekRange,
  ciPeriodLabelOf,
  ciBaseDayOf,
  ciMonthsOfRange,
  ciRequireRangeUnlocked,
  ciOnDayInput,
  ciGotoDay,
  ciFilterByEmployee,
  ciChipsHtml,
  ciChipCountOf,
  ciChipLabelOf,
  ciOnChipClick,
  ciScrollToFirstRow,
  CI_CHIP_DEFS,
  ciSaveUi,
  ciReadUi,
  ciToMin,
  ciFromMin,
  ciTimeFromNum,
  ciSerialToDateTime,
  ciResolveEmployee,
  openCiEndfillModal,
  closeCiEndfillModal,
  renderCiEndfillList,
  applyCiEndfill,
  hrSplitHoursHCMin,
  CI_EARLY_ALLOW_MIN,
  CI_OT_BLOCK_MIN,
  CI_LATE_TOL_MIN,
  CI_VERDICT,
  HR_CI_UI_KEY,
  applyAllCheckins,
  ciBulkPlanOf,
  ciBulkSubmit,
  ciMonthShort,
  ciPayLockOfMonth,
  ciRequireMonthUnlocked,
  closeCiBulkModal,
  openCiBulkModal,
  openCiPayModal,
  closeCiPayModal,
  ciPaySubmit,
  ciPayInfoHtml,
  syncCiPayForm,
  payAcceptRow,
  payApproveRow,
  payEditRequest,
  payEffectiveOf,
  payMarkAddOt,
  payRejectOtRow,
  payRejectRow,
  payRowChipHtml,
  payRowOf,
  payRowsOfMonth,
  paySnapshotOf,
  paySyncOtApproved,
  paySyncOtRejected,
  payWaiveRow,
  PAY_ACTION_LABEL,
  PAY_ROW_STATUS,
  PAY_LOCK_STATUS,
  payLockOf,
  payLockScan,
  payPrepareLock,
  payApproveLock,
  payReopenLock,
  payDriftOfLock,
  payRuleSetOf,
  payShiftSnapOf,
  payHashStr,
  payLockMonthOf,
  payLockBtnStateHtml,
  payLockModalInfoHtml,
  renderHrPayCard,
  openPayLockModal,
  closePayLockModal,
  payLockSubmit,
  paySlipRowsOf,
  paySlipPagesHtml,
  paySlipCount,
  renderPayPrintPreview,
  openPayPrintModal,
  closePayPrintModal,
  doPayPrint,
  payMarkPaperSigned,
  applyCheckinRecord,
  checkinRecordOf,
  ciAutoMapCols,
  ciFindHeaderRow,
  ciNormDateTime,
  ciNormTime,
  closeCheckinImportModal,
  deleteCheckin,
  deleteCheckinsAll,
  doCheckinImport,
  handleCheckinImportFile,
  importCheckinsFromSheet,
  openCheckinImportModal,
  renderLeaveEmployeeSuggestions,
  rejectLeave,
  syncPositionNeedsFromEmployees,
  setAttendanceNote,
  setAttendanceStatus,
  syncHrMiniActive,
  syncSkillsFromAssignments,
  toggleAttendancePosition,
  updateHrCardGrid,
  hrStripForMatch,
  hrStripDiacritics,
  hrDedupeOvertimeAssignments,
  hrLeaveCalCloseDay,
  hrLeaveCalGoToday,
  hrLeaveCalMonthDays,
  hrLeaveCalOpenDay,
  hrLeaveCalSetMonth,
  hrLeaveCalShiftMonth,
  hrLeaveCalState,
  hrOvertimeCalCloseDay,
  hrOvertimeCalOpenDay,
  hrOvertimeCalSetMonth,
  hrOvertimeCalState,
  hrOvertimeSetView
};
