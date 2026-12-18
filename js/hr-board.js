// ===========================================================
// js/hr-board.js - BOARD / SHIFT CONFIG / WORK CALENDAR
// -----------------------------------------------------------
// Tach tu js/hr.js (dot 1 - tach module). KHONG import hr.js de tranh
// vong lap: hr.js goi initHrBoard(ctx) mot lan truoc khi khoi tao cac
// module khac va truyen phu thuoc (state, saveHrData, renderHrView, ...).
// Hanh vi / schema du lieu / ten export cua hr.js giu nguyen.
// ===========================================================
export function initHrBoard(ctx) {
  const {
    state, HR_DEPARTMENTS, attRecordOf, attStatusOf, ensureAttRecord, escapeHTML, fmtDateDMY, hrAssignmentsOf, hrDeptAliasOf, hrEmpById, hrEmpDept, hrEmpName, hrNeedModeOf, hrNeedSplitOf, hrPosById, hrPosName, hrScheduleIcons, hrShiftDateISO, hrStripDiacritics, hrStripForMatch, hrTodayISO, toMinT, renderHrAfterBoardChange, renderHrView, requireEditPermission, saveHrData, showToast, trackDeleted
  } = ctx || {};
  // ─── 9) BỐ TRÍ VỊ TRÍ THEO NGÀY — BẢNG ĐIỀU KHIỂN TRỰC QUAN ──────
  // Cột Y = số người (ô xếp chồng theo "Số Người Cần" của bảng trung gian),
  // cột X = các vị trí, mỗi bộ phận hiển thị riêng (mặc định Xưởng 2).
  // Ô trống = "?" màu xám; ô đã gán người = xanh + tên rút gọn (Hà Văn Chiến
  // → H.V.Chiến) + giờ làm. Bộ phận "Hành chính" hiển thị 1 cột/vị trí,
  // "Làm ca" hiển thị 2 cột (Ca ngày / Ca đêm — chỉnh trong Cài Đặt Ca).
  // Dữ liệu giờ (hrAssignments) là nguồn cho bảng chấm công: công thường + tăng ca.
  const BOARD_SHIFT_PRESETS = {
    hanhchinh: { type: 'hanhchinh', shifts: [
      { name: 'Sáng',  start: '07:00', end: '11:30' },
      { name: 'Chiều', start: '13:00', end: '17:30' }
    ] },
    // brk = số GIỜ NGHỈ của ca (CHỈ chế độ Làm ca) — TRỪ VÀO GIỮA CA
    // (20/10/2026: trước đây trừ ở cuối ca nên người làm nửa ngày bị trừ oan):
    // cửa sổ nghỉ = [bắt đầu + (dài ca − nghỉ)/2 , + nghỉ]; giờ nghỉ KHÔNG
    // tính vào HC lẫn TC (xem hrSplitHoursHC). Sửa được trong Cài Đặt Ca.
    lamca: { type: 'lamca', shifts: [
      { name: 'Ca ngày', start: '07:00', end: '19:00', brk: 1.5 },
      { name: 'Ca đêm',  start: '19:00', end: '07:00', brk: 1 }
    ] }
  };

  // ─── CẤU HÌNH CA THEO MỐC HIỆU LỰC (11/2026 — xử lý "lãnh đạo đổi giờ
  //    giữa kỳ"): mỗi bản cấu hình gắn `effectiveFrom`; bản HIỆN TẠI nằm ở
  //    cấp trên (`type/shifts/effectiveFrom`), các bản CŨ nằm trong `versions`.
  //    hrShiftCfg(dept, date) chọn bản có hiệu lực tại `date`: quá khứ → bản
  //    cũ (giờ công/HC-TC/chấm công KHÔNG bị tính lại), hôm nay & tương lai
  //    → bản hiện hành. Không truyền date = bản hiện hành.
  const SHIFT_EPOCH = '2000-01-01';   // mốc "từ đầu" — cấu hình chưa rõ ngày
  const SHIFT_VERSIONS_MAX = 20;      // tối đa bản lịch sử giữ mỗi bộ phận
  // Cấu hình ca của 1 bộ phận (mặc định Hành chính cho mọi bộ phận)
  function hrShiftCfg(dept, date) {
    const cur = (state.hrShifts || []).find(s => s.id === dept);
    if (!cur) return { id: dept, type: 'hanhchinh', shifts: BOARD_SHIFT_PRESETS.hanhchinh.shifts, effectiveFrom: SHIFT_EPOCH };
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date)) && date < hrTodayISO()) {
      const all = hrShiftVersionsOf(cur);
      let pick = null;
      all.forEach(v => { if (String(v.effectiveFrom) <= date && (!pick || String(v.effectiveFrom) >= String(pick.effectiveFrom))) pick = v; });
      if (!pick) pick = all[0];               // ngày trước cả mốc cũ nhất → bản cũ nhất
      if (pick && pick !== cur) return { ...pick, id: dept };
    }
    return cur;
  }
  // Các bản cấu hình đã có của 1 bộ phận (lịch sử + bản hiện tại), xếp tăng theo mốc
  function hrShiftVersionsOf(cur) {
    if (!cur) return [];
    const list = Array.isArray(cur.versions) ? cur.versions.filter(Boolean).slice() : [];
    list.push({ effectiveFrom: hrShiftEffectiveFromOf(cur), type: cur.type, shifts: cur.shifts, note: cur.note || '', by: cur.updatedByName || '', at: cur.updatedAt || '' });
    list.sort((a, b) => String(a.effectiveFrom) < String(b.effectiveFrom) ? -1 : 1);
    return list;
  }
  // Mốc hiệu lực của bản cấu hình (mặc định = "từ đầu" cho dữ liệu cũ)
  function hrShiftEffectiveFromOf(cur) {
    return (cur && /^\d{4}-\d{2}-\d{2}$/.test(String(cur.effectiveFrom || ''))) ? cur.effectiveFrom : SHIFT_EPOCH;
  }
  // Số GIỜ NGHỈ của 1 ca (chỉ chế độ Làm ca; Hành chính = 0 vì nghỉ trưa nằm
  // giữa 2 buổi, đã tự loại). MẶC ĐỊNH "GIỮA CA": chưa khai → ca 1 = 1h30
  // (bằng nghỉ trưa hành chính 11:30–13:00), ca sau = 1h. Nếu khai giờ nghỉ
  // CỤ THỂ (brkStart–brkEnd) → suy ra số giờ từ cửa sổ đó. Giá trị rác của
  // form CŨ (VD chuỗi "05:03") KHÔNG đọc nhầm thành 5 giờ — rơi về mặc định.
  function hrShiftBrkH(cfg, shiftIdx) {
    if (!cfg || cfg.type !== 'lamca') return 0;
    const idx = Number(shiftIdx) || 0;
    const sh = cfg.shifts[idx] || cfg.shifts[0];
    if (!sh) return 0;
    const win = hrShiftBrkWinFrom(sh);
    if (win) return win.minutes / 60;
    const raw = sh.brk;
    if (raw === '' || raw == null) return idx === 0 ? 1.5 : 1;
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0) return idx === 0 ? 1.5 : 1;   // rác → mặc định
    if (v === 0) return 0;                                        // chủ động KHÔNG trừ nghỉ
    return Math.min(v, 6);
  }
  // Cửa sổ nghỉ CỤ THỂ của 1 ca nếu khai brkStart + brkEnd (số phút;
  // null = không khai/khai thiếu/lệch mốc/không hợp lệ).
  function hrShiftBrkWinFrom(sh) {
    const toM = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    const a = toM(sh && sh.brkStart), b = toM(sh && sh.brkEnd);
    if (!a && !b) return null;                          // không khai → GIỮA CA tự tính
    if (!a || !b || a === b) return null;               // khai thiếu/lệch → bỏ qua
    let min = b - a; if (min < 0) min += 1440;          // qua nửa đêm
    if (min <= 0 || min > 180) return null;             // vô lý (>3h) → bỏ qua
    return { minutes: min };
  }
  // Cửa sổ GIỜ NGHỈ của ca theo mốc phút TUYỆT ĐỐI trong [rStart, rEnd):
  //  • khai giờ cụ thể → đặt ĐÚNG mốc đó vào khung ca (ca đêm vắt nửa đêm vẫn
  //    đúng — VD nghỉ 00:30–01:30 → 1470–1530); mốc ngoài khung ca → bỏ qua.
  //  • chưa khai → MẶC ĐỊNH GIỮA CA: [bắt đầu + (dài ca − nghỉ)/2 , + nghỉ].
  // Trả { gs0, ge0, minutes, exact } | null (không có giờ nghỉ).
  function hrShiftBrkWin(cfg, shiftIdx, rangeIn) {
    if (!cfg || cfg.type !== 'lamca') return null;
    const idx = Number(shiftIdx) || 0;
    const sh = (cfg.shifts || [])[idx] || (cfg.shifts || [])[0];
    if (!sh) return null;
    const range = rangeIn || hrShiftRange(cfg, shiftIdx);
    const rStart = range.startMin, rEnd = range.endMin;
    const win = hrShiftBrkWinFrom(sh);
    if (win) {
      const toM = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
      const gs = rStart + (((toM(sh.brkStart) - rStart) % 1440) + 1440) % 1440;
      if (gs < rEnd) {
        const ge = gs + win.minutes;
        if (ge <= rEnd) return { gs0: gs, ge0: ge, minutes: win.minutes, exact: true };
      }
      // Mốc/cửa sổ nghỉ nằm NGOÀI khung ca → KHÔNG coi là không nghỉ —
      // rơi về mặc định GIỮA CA (số giờ lấy từ hrShiftBrkH) như bên dưới.
    }
    const brk = Math.max(0, Number(hrShiftBrkH(cfg, idx)) || 0) * 60;
    if (brk <= 0) return null;
    const len = Math.max(0, rEnd - rStart);
    const b = Math.min(brk, len);
    const gs0 = rStart + Math.round((len - b) / 2);
    return { gs0, ge0: gs0 + b, minutes: b, exact: false };
  }
  // Tên rút gọn "Hà Văn Chiến" → "H.V.Chiến" (chữ cuối nguyên vẹn, các chữ đầu lấy nguyên âm đầu)
  function hrShortName(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return parts[0] || '';
    const cap = w => (w[0] || '').toUpperCase() + (w.length > 1 ? w.slice(1) : '');
    return parts.slice(0, -1).map(w => cap(w[0]) + '.').join('') + cap(parts[parts.length - 1]);
  }
  // '07:00' → '7h00' (hiển thị trên board & chấm công)
  function fmtHour(t) {
    const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? `${+m[1]}h${m[2]}` : (t || '—');
  }
  // Danh sách mốc giờ 30 phút (05:00 → 23:30) cho select giờ bắt đầu/kết thúc
  function hrHalfHourOptions(extraValues) {
    const out = [];
    for (let h = 0; h <= 23; h++) { out.push(`${String(h).padStart(2, '0')}:00`, `${String(h).padStart(2, '0')}:30`); }
    (Array.isArray(extraValues) ? extraValues : []).forEach(value => {
      if (/^\d{1,2}:\d{2}$/.test(String(value || ''))) out.push(String(value).padStart(5, '0'));
    });
    return out.filter((value, index) => out.indexOf(value) === index);
  }
  // Khoảng giờ làm của 1 cột (shift) trong ngày: hành chính gộp Sáng+Chiều.
  //  • Ca đêm (giờ ra <= giờ vào) tự hiểu là VẮT QUA NỬA ĐÊM → endMin = end + 1440
  //  • startMin/endMin = mốc phút ĐÃ CHUẨN HOÁ (nguồn duy nhất để tính giờ —
  //    xem hrSplitHoursHC + handleBoardAssignSubmit)
  //  • brkH = số giờ NGHỈ của ca (0 với Hành chính) — trừ GIỮA CA
  function hrShiftRange(cfg, shiftIdx) {
    const toM = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    if (!cfg.shifts.length) return { start: '07:00', end: '17:30', label: 'Hành chính', brkH: 0, startMin: 420, endMin: 1050 };
    if (cfg.type === 'hanhchinh') {
      const last = cfg.shifts[cfg.shifts.length - 1];
      return { start: cfg.shifts[0].start, end: last.end, label: 'Hành chính', brkH: 0, startMin: toM(cfg.shifts[0].start), endMin: toM(last.end) };
    }
    const idx = Number(shiftIdx) || 0;
    const s = cfg.shifts[idx] || cfg.shifts[0];
    const startMin = toM(s.start);
    let endMin = toM(s.end);
    if (!endMin || endMin <= startMin) endMin += 1440;   // ca đêm vắt qua nửa đêm
    return { start: s.start, end: s.end, label: s.name, brkH: hrShiftBrkH(cfg, idx), startMin, endMin };
  }
  function hrBoardResolveShiftMode(cfg) {
    const mode = ['auto', 'day', 'night', 'all'].includes(state.hrBoardShiftMode)
      ? state.hrBoardShiftMode : 'auto';
    if (!cfg || cfg.type !== 'lamca' || !Array.isArray(cfg.shifts) || !cfg.shifts.length) {
      return { mode: 'all', visible: [0], shiftIdx: 0 };
    }
    const count = Math.max(1, cfg.shifts.length);
    if (mode === 'day') return { mode, visible: [0], shiftIdx: 0 };
    if (mode === 'night') return { mode, visible: [count > 1 ? 1 : 0], shiftIdx: count > 1 ? 1 : 0 };
    if (mode === 'all') return { mode, visible: Array.from({ length: count }, (_, i) => i), shiftIdx: 0 };
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let shiftIdx = 0;
    for (let i = 0; i < count; i++) {
      const range = hrShiftRange(cfg, i);
      const active = range.endMin > 1440
        ? (nowMin >= range.startMin || nowMin < range.endMin - 1440)
        : (nowMin >= range.startMin && nowMin < range.endMin);
      if (active) { shiftIdx = i; break; }
    }
    return { mode: 'auto', visible: [shiftIdx], shiftIdx };
  }
  const HR_ASSIGN_END_BASE = '_hrEndBase';

  function hrAssignmentStartMin(a) {
    const cfg = hrShiftCfg(a.department || hrEmpDept(a.employeeId), a.date);
    const range = hrShiftRange(cfg, a.shiftIdx || 0);
    const start = toMinT(a.start);
    return range.endMin > 1440 && start < range.startMin ? start + 1440 : start;
  }

  function hrAssignmentInterval(a, endValue) {
    const cfg = hrShiftCfg(a.department || hrEmpDept(a.employeeId), a.date);
    const range = hrShiftRange(cfg, a.shiftIdx || 0);
    const startMin = hrAssignmentStartMin(a);
    const rawEnd = endValue !== undefined
      ? endValue
      : (Object.prototype.hasOwnProperty.call(a, HR_ASSIGN_END_BASE) ? a[HR_ASSIGN_END_BASE] : a.end);
    if (!rawEnd) {
      return { startMin, endMin: range.endMin > startMin ? range.endMin : startMin };
    }
    let endMin = toMinT(rawEnd);
    if (range.endMin > 1440 && endMin < range.startMin) endMin += 1440;
    if (endMin < startMin || endMin === startMin) endMin += 1440;
    return { startMin, endMin };
  }

  function hrAssignmentBaseEnd(a, next) {
    if (Object.prototype.hasOwnProperty.call(a, HR_ASSIGN_END_BASE)) return a[HR_ASSIGN_END_BASE] || '';
    // Older versions replaced an implicit end-of-shift with the next start.
    if (next && hrAssignmentStartMin(next) > hrAssignmentStartMin(a) && a.end === next.start) return '';
    return a.end || '';
  }

  function hrAssignmentScheduleOf(assignments) {
    const groups = new Map();
    (assignments || []).forEach(a => {
      if (!a || !a.employeeId || !a.date) return;
      const key = `${a.date}|${a.employeeId}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(a);
    });
    const endById = new Map();
    const nextById = new Map();
    const intervals = new Map();
    const conflictIds = new Set();
    const conflictPairs = [];
    groups.forEach(items => {
      items.sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b) || String(a.id).localeCompare(String(b.id)));
      items.forEach((a, i) => {
        const next = items[i + 1];
        const startMin = hrAssignmentStartMin(a);
        const nextStartMin = next ? hrAssignmentStartMin(next) : startMin;
        const end = next && nextStartMin > startMin ? next.start : hrAssignmentBaseEnd(a, next);
        nextById.set(a.id, next || null);
        endById.set(a.id, end || '');
        intervals.set(a.id, hrAssignmentInterval(a, end));
      });
      for (let i = 0; i < items.length; i++) {
        const first = items[i];
        const firstTime = intervals.get(first.id);
        for (let j = i + 1; j < items.length; j++) {
          const second = items[j];
          const secondTime = intervals.get(second.id);
          const sameStart = firstTime.startMin === secondTime.startMin;
          const overlap = firstTime.startMin < secondTime.endMin && secondTime.startMin < firstTime.endMin;
          if (sameStart || overlap) {
            conflictIds.add(first.id);
            conflictIds.add(second.id);
            conflictPairs.push([first, second]);
          }
        }
      }
    });
    return { endById, nextById, intervals, conflictIds, conflictPairs };
  }

  function hrReconcileAssignmentGroup(items) {
    items.sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b) || String(a.id).localeCompare(String(b.id)));
    let changed = false;
    items.forEach((a, i) => {
      const next = items[i + 1];
      let itemChanged = false;
      if (next && hrAssignmentStartMin(next) > hrAssignmentStartMin(a)) {
        if (!Object.prototype.hasOwnProperty.call(a, HR_ASSIGN_END_BASE)) {
          a[HR_ASSIGN_END_BASE] = a.end === next.start ? '' : (a.end || '');
          changed = true;
          itemChanged = true;
        }
        if (a.end !== next.start) {
          a.end = next.start;
          changed = true;
          itemChanged = true;
        }
        if (itemChanged) a.updatedAt = new Date().toISOString();
      } else if (Object.prototype.hasOwnProperty.call(a, HR_ASSIGN_END_BASE)) {
        const restoredEnd = a[HR_ASSIGN_END_BASE] || '';
        if (a.end !== restoredEnd) {
          a.end = restoredEnd;
          changed = true;
          itemChanged = true;
        }
        delete a[HR_ASSIGN_END_BASE];
        changed = true;
        itemChanged = true;
        if (itemChanged) a.updatedAt = new Date().toISOString();
      }
    });
    return changed;
  }

  function hrReconcileAssignmentEnds(assignments, employeeId, date) {
    const items = (assignments || []).filter(a => a && a.employeeId === employeeId && a.date === date);
    return hrReconcileAssignmentGroup(items);
  }

  function hrReconcileAllAssignmentEnds() {
    const groups = new Map();
    (state.hrAssignments || []).forEach(a => {
      if (!a || !a.employeeId || !a.date) return;
      const key = `${a.employeeId}|${a.date}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(a);
    });
    let changed = false;
    groups.forEach(items => {
      if (hrReconcileAssignmentGroup(items)) changed = true;
    });
    return changed;
  }

  function hrCommitAssignmentProposal(current, proposed) {
    const currentById = new Map((current || []).map(a => [a.id, a]));
    return (proposed || []).map(next => {
      const existing = currentById.get(next.id);
      if (!existing) return next;
      Object.keys(existing).forEach(key => {
        if (!Object.prototype.hasOwnProperty.call(next, key)) delete existing[key];
      });
      Object.assign(existing, next);
      return existing;
    });
  }

  function hrSplitAssignmentHoursDate(a, date, schedule) {
    const interval = schedule?.intervals.get(a.id) || hrAssignmentInterval(a, schedule?.endById.get(a.id));
    if (interval.endMin <= interval.startMin) return { hc: 0, tc: 0, nightMin: 0 };
    const r = hrSplitHoursHCMin(a.department || hrEmpDept(a.employeeId), interval.startMin, interval.endMin, a.shiftIdx || 0, date);
    if (date && hrIsRestDay(date) && r.hc > 0) return { hc: 0, tc: r.hc + r.tc, nightMin: r.nightMin || 0 };
    return r;
  }

  // Các bản ghi gán người của 1 ngày (tùy chọn lọc vị trí)
  // → đã chuyển sang CHỈ MỤC Map ở đầu file (hrAssignmentsOf — tránh quét
  //   toàn bộ state.hrAssignments mỗi lần vẽ bảng chấm công).
  // Giờ làm của 1 nhân viên trong ngày (từ board) — nguồn cho chấm công/tăng ca:
  // [{ position, positionId, start, end, shiftLabel }] đã sắp theo giờ bắt đầu
  function hrAssignTimesOf(employeeId, date) {
    const assignments = hrAssignmentsOf(date).filter(a => a.employeeId === employeeId);
    const schedule = hrAssignmentScheduleOf(assignments);
    return assignments.slice().sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b))
      .map(a => ({ position: hrPosName(a.positionId), positionId: a.positionId, start: a.start, end: schedule.endById.get(a.id) || '', shiftLabel: a.shiftLabel || '' }));
  }

  // '540' phút -> '9h' / '390' -> '6h30'
  function fmtHm(min) {
    min = Math.max(0, Math.round(min));
    const h = Math.floor(min / 60), m = min % 60;
    return `${h}h${m ? String(m).padStart(2, '0') : ''}`;
  }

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
  function hrSplitHoursHC(dept, start, end, shiftIdx, date) {
    const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    const cfg = hrShiftCfg(dept, date);
    const range = hrShiftRange(cfg, shiftIdx);
    let startMin = toMin(start);
    let endMin = toMin(end);
    if (range.endMin > 1440) {
      if (startMin < range.startMin) startMin += 1440;
      if (end && endMin < range.startMin) endMin += 1440;
    }
    return hrSplitHoursHCMin(dept, startMin, endMin, shiftIdx, date);
  }
  // Bản dùng PHÚT trực tiếp — engine đối chiếu chấm công cần mốc > 1440 (ca đêm)
  function hrSplitHoursHCMin(dept, startMin, endMin, shiftIdx, date, cfgIn) {
    // cfgIn = cấu hình dựng TẠM THỜI (form Cài Đặt Ca xem trước) — không tra state
    const cfg = cfgIn || hrShiftCfg(dept, date);
    const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    let s = Number(startMin) || 0;
    let e = Number(endMin) || 0;
    // Khung ca của cột ca đang dùng — mốc phút ĐÃ CHUẨN HOÁ (ca đêm vắt đêm)
    const range = hrShiftRange(cfg, shiftIdx);
    const rStart = range.startMin, rEnd = range.endMin;
    // Giờ ra TRỐNG = HẾT CA. LƯU Ý (20/10/2026): CHỈ `!e` mới là "hết ca" —
    // KHÔNG còn `e === s` (đoạn làm việc 0 phút từng bị phình thành cả ca →
    // "HC 9h · TC 13h30" cho người vào muộn hơn cả giờ bắt đầu bố trí).
    if (!e) e = rEnd;
    // Ca đêm vắt qua nửa đêm: mốc phút sau nửa đêm (VD 00:30 = 30) phải
    // chuẩn hoá vào khung ca [rStart, rEnd) (VD 1140–1860) — chỉ cộng 1 lần,
    // mốc đã >= rStart giữ nguyên (tránh cộng kép).
    if (cfg.type === 'lamca' && rEnd > 1440) {
      if (s < rStart) s += 1440;
      if (e < rStart) e += 1440;
    }
    if (e <= s) e += 1440;        // làm qua nửa đêm

    // Các cửa sổ giờ HC (hành chính: từng buổi, đã loại nghỉ trưa)
    const hcWindows = [];
    if (cfg.type === 'lamca') {
      hcWindows.push([rStart, rEnd]);
    } else {
      cfg.shifts.forEach(sh => hcWindows.push([toMin(sh.start), toMin(sh.end)]));
    }
    // HC = giao của giờ làm với các cửa sổ HC
    let hc = 0;
    hcWindows.forEach(([ws, we]) => {
      [0, 1440].forEach(off => {
        const a = Math.max(s, ws + off), b = Math.min(e, we + off);
        if (b > a) hc += b - a;
      });
    });
    // ─── PHẦN NGHỈ (không tính vào HC lẫn TC) ───
    //  • Hành chính: khoảng hở GIỮA các buổi (nghỉ trưa 11:30–13:00)
    //  • Làm ca: số giờ nghỉ khai ở Cài Đặt Ca, đặt GIỮA CA (20/10/2026 —
    //    trước đây trừ ở CUỐI CA nên người làm nửa ngày bị trừ oan cả giờ
    //    nghỉ: 12:59–17:34 bị ra 3h01 thay vì 4h30).
    //    Cửa sổ nghỉ = [bắt đầu + (dài ca − nghỉ)/2 , + nghỉ]
    //    VD ca 07:00–17:30 nghỉ 1h30 → nghỉ 11:30–13:00 (đúng nghỉ trưa);
    //       ca đêm 20:00–06:00 nghỉ 1h → nghỉ 00:30–01:30.
    //    Ca ĐỦ NGÀY không đổi (dài ca − nghỉ như cũ).
    let gap = 0;
    if (cfg.type === 'lamca') {
      // Cửa sổ nghỉ: giờ CỤ THỂ (brkStart–brkEnd) hoặc MẶC ĐỊNH GIỮA CA
      const win = hrShiftBrkWin(cfg, shiftIdx, range);
      if (win) {
        const gs0 = win.gs0, ge0 = win.ge0;
        [0, 1440].forEach(off => {
          const a = Math.max(s, gs0 + off), b2 = Math.min(e, ge0 + off);
          if (b2 > a) gap += b2 - a;
        });
      }
      // Nghỉ nằm GIỮA cửa sổ ca → phải TRỪ khỏi HC (khác nghỉ trưa hành chính
      // nằm NGOÀI các buổi nên HC không bị trừ)
      hc = Math.max(0, hc - gap);
    } else {
      for (let i = 0; i < hcWindows.length - 1; i++) {
        const gs = hcWindows[i][1], ge = hcWindows[i + 1][0];
        [0, 1440].forEach(off => {
          const a = Math.max(s, gs + off), b = Math.min(e, ge + off);
          if (b > a) gap += b - a;
        });
      }
    }
    // CA ĐÊM (khung ca vắt qua nửa đêm, endMin > 1440): toàn bộ giờ làm tính TC,
    // phần nằm trong khung ca (đã trừ nghỉ) lưu riêng vào nightMin để sau này
    // tính lương đêm 130% (khác TC ngày 150%). Giờ ngoài khung ca vẫn là TC ngày.
    if (cfg.type === 'lamca' && rEnd > 1440) {
      const nightMin = hc;
      const tc = Math.max(0, (e - s) - gap);
      return { hc: 0, tc, nightMin };
    }
    // TC = phần còn lại của giờ làm ngoài HC và ngoài nghỉ
    //     (= làm trước giờ vào / sau giờ ra của ca chuẩn)
    return { hc, tc: Math.max(0, (e - s) - hc - gap), nightMin: 0 };
  }

  // ─── LỊCH LÀM VIỆC THEO THÁNG (ngày nghỉ / lễ) ──────────────────
  // Cấu hình theo từng tháng { 'YYYY-MM': { weekdaysOff, restDays, workDays } }:
  //  • weekdaysOff: nghỉ ĐỊNH KỲ theo thứ (mặc định [0] = nghỉ Chủ nhật;
  //    mảng RỖNG = tắt hẳn nghỉ định kỳ — mọi ngày đều là ngày làm việc)
  //  • restDays   : nghỉ/LỄ RIÊNG của tháng (1/9, 2/9, nghỉ toàn nhà máy...)
  //  • workDays   : LÀM BÙ theo TỪNG ngày — đi làm bình thường dù rơi vào thứ
  //    nghỉ (VD Chủ nhật làm bù; các Chủ nhật khác vẫn nghỉ theo thứ)
  // Quy tắc tính giờ: đi làm vào ngày nghỉ/lễ → TOÀN BỘ giờ làm trong ngày
  // (theo cửa sổ ca chuẩn của bộ phận, đã trừ nghỉ trưa) được tính vào TC.
  const HR_DOW_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']; // theo Date.getDay() (0 = Chủ nhật)
  const HR_DOW_GRID  = [1, 2, 3, 4, 5, 6, 0];                      // thứ tự lưới lịch bắt đầu Thứ 2
  // Cấu hình lịch của 1 tháng (null nếu chưa cài — mặc định nghỉ Chủ nhật)
  function hrCalCfgOf(month) {
    const cal = state.hrWorkCalendar;
    if (!cal || typeof cal !== 'object') return null;
    const cfg = cal[month];
    return (cfg && typeof cfg === 'object') ? cfg : null;
  }
  // Loại ngày: 'work' (ngày làm việc — gồm cả LÀM BÙ) | 'off' (nghỉ định kỳ
  // theo thứ) | 'holiday' (nghỉ/lễ riêng). Ưu tiên: restDays > workDays > weekdaysOff.
  function hrDayKindOf(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return 'work';
    const cfg = hrCalCfgOf(String(iso).slice(0, 7));
    if (cfg && Array.isArray(cfg.restDays) && cfg.restDays.includes(iso)) return 'holiday';
    if (cfg && Array.isArray(cfg.workDays) && cfg.workDays.includes(iso)) return 'work'; // ngày làm bù
    const wdOff = (cfg && Array.isArray(cfg.weekdaysOff)) ? cfg.weekdaysOff : [0]; // mặc định nghỉ CN
    let dow = -1;
    try { dow = new Date(iso + 'T00:00:00').getDay(); } catch (e) { dow = -1; }
    return (dow >= 0 && wdOff.includes(dow)) ? 'off' : 'work';
  }
  // Ngày nghỉ (định kỳ hoặc lễ) — đi làm ngày này thì giờ làm tính vào TC
  function hrIsRestDay(iso) { return hrDayKindOf(iso) !== 'work'; }
  // Tách giờ HC/TC CÓ XÉT LỊCH THÁNG: ngày nghỉ/lễ thì phần giờ nằm trong
  // cửa sổ ca chuẩn KHÔNG tính HC nữa mà chuyển hết sang TC (hc=0, tc=hc+tc).
  function hrSplitHoursHCDate(dept, date, start, end, shiftIdx) {
    // PHAI truyen date → lay cau hinh co hieu luc NGAY DO (moc hieu luc)
    const r = hrSplitHoursHC(dept, start, end, shiftIdx, date);
    if (date && hrIsRestDay(date) && r.hc > 0) return { hc: 0, tc: r.hc + r.tc, nightMin: r.nightMin || 0 };
    return r;
  }

  // ── MODAL CÀI ĐẶT LỊCH LÀM VIỆC THEO THÁNG ──
  // Bản nháp đang chỉnh (Lưu mới ghi vào state + localStorage + mây)
  let hrCalDraft = { month: '', weekdaysOff: [0], restDays: [], workDays: [] };

  function openHrCalendarModal() {
    if (!requireEditPermission()) return;
    const input = document.getElementById('hr-calendar-month');
    const month = (input && /^\d{4}-\d{2}$/.test(input.value)) ? input.value
      : (/^\d{4}-\d{2}$/.test(state.hrCalMonth || '') ? state.hrCalMonth : hrTodayISO().slice(0, 7));
    hrCalSetMonth(month);
    const modal = document.getElementById('modal-hr-calendar');
    if (modal) { modal.classList.add('show'); hrScheduleIcons(); }
  }

  function closeHrCalendarModal() {
    document.getElementById('modal-hr-calendar')?.classList.remove('show');
  }

  // Đổi tháng trong modal — nạp cấu hình hiện có vào bản nháp rồi vẽ lại
  function hrCalSetMonth(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return;
    state.hrCalMonth = month;
    const cfg = hrCalCfgOf(month) || {};
    hrCalDraft = {
      month,
      weekdaysOff: Array.isArray(cfg.weekdaysOff) ? [...cfg.weekdaysOff] : [0],
      restDays: Array.isArray(cfg.restDays) ? [...cfg.restDays] : [],
      workDays: Array.isArray(cfg.workDays) ? [...cfg.workDays] : []
    };
    const input = document.getElementById('hr-calendar-month');
    if (input && input.value !== month) input.value = month;
    renderHrCalendarModal();
  }

  // Bật/tắt trạng thái của 1 ngày (click ô lịch) — chu kỳ:
  //   ngày làm việc  → nghỉ/lễ riêng → (bấm nữa) ngày làm việc
  //   nghỉ theo thứ  → LÀM BÙ (đi làm bình thường) → (bấm nữa) nghỉ theo thứ
  function hrCalToggleDay(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) || iso.slice(0, 7) !== hrCalDraft.month) return;
    let dow = -1;
    try { dow = new Date(iso + 'T00:00:00').getDay(); } catch (e) { dow = -1; }
    const iRest = hrCalDraft.restDays.indexOf(iso);
    const iWork = hrCalDraft.workDays.indexOf(iso);
    if (iRest !== -1) {
      hrCalDraft.restDays.splice(iRest, 1);              // đang nghỉ/lễ riêng -> bỏ đánh dấu
    } else if (iWork !== -1) {
      hrCalDraft.workDays.splice(iWork, 1);              // đang làm bù -> trả lại nghỉ theo thứ
    } else if (dow >= 0 && hrCalDraft.weekdaysOff.includes(dow)) {
      hrCalDraft.workDays.push(iso);                     // nghỉ theo thứ -> LÀM BÙ ngày này
      showToast(`Đã đánh dấu LÀM BÙ ngày ${iso} — đi làm bình thường, giờ tính như ngày làm việc. (Các ${HR_DOW_SHORT[dow]} khác vẫn nghỉ)`, 'info');
    } else {
      hrCalDraft.restDays.push(iso);                     // ngày làm việc -> nghỉ/lễ riêng
    }
    renderHrCalendarModal();
  }

  // Bật/tắt nghỉ định kỳ theo thứ (CN..T7)
  function hrCalToggleWeekday(dow) {
    const i = hrCalDraft.weekdaysOff.indexOf(dow);
    if (i !== -1) hrCalDraft.weekdaysOff.splice(i, 1);
    else hrCalDraft.weekdaysOff.push(dow);
    renderHrCalendarModal();
  }

  // Vẽ nội dung modal lịch (grid tháng + các nút nghỉ theo thứ)
  function renderHrCalendarModal() {
    const labelEl = document.getElementById('hr-calendar-month-label');
    if (labelEl) labelEl.textContent = hrCalDraft.month;
    // Các nút "Nghỉ định kỳ theo thứ"
    const wdBox = document.getElementById('hr-calendar-weekdays');
    if (wdBox) {
      wdBox.innerHTML = HR_DOW_GRID.map(d =>
        `<button type="button" class="hr-cal-wd${hrCalDraft.weekdaysOff.includes(d) ? ' on' : ''}" data-cal-wd="${d}" ` +
        `title="${hrCalDraft.weekdaysOff.includes(d) ? 'Nghỉ' : 'Làm việc'} định kỳ mỗi ${HR_DOW_SHORT[d]}">${HR_DOW_SHORT[d]}</button>`).join('');
    }
    // Lưới ngày của tháng (bắt đầu Thứ 2)
    const grid = document.getElementById('hr-calendar-grid');
    if (grid && /^\d{4}-\d{2}$/.test(hrCalDraft.month)) {
      const [yy, mm] = hrCalDraft.month.split('-').map(Number);
      const nDays = new Date(yy, mm, 0).getDate();
      const firstDow = new Date(yy, mm - 1, 1).getDay();        // 0 = CN
      const pad = (firstDow + 6) % 7;                            // lưới bắt đầu T2
      const todayISO = hrTodayISO();
      let html = '';
      for (let p = 0; p < pad; p++) html += '<span class="hr-cal-cell hr-cal-empty"></span>';
      for (let d = 1; d <= nDays; d++) {
        const iso = `${hrCalDraft.month}-${String(d).padStart(2, '0')}`;
        const dow = new Date(yy, mm - 1, d).getDay();
        const inRest = hrCalDraft.restDays.includes(iso);
        const inWork = hrCalDraft.workDays.includes(iso);
        const isOff = hrCalDraft.weekdaysOff.includes(dow);
        const kind = inRest ? 'holiday' : (inWork ? 'workday' : (isOff ? 'off' : 'work'));
        const cls = kind === 'holiday' ? 'hr-cal-holiday'
          : (kind === 'workday' ? 'hr-cal-workday'
          : (kind === 'off' ? 'hr-cal-off' : 'hr-cal-work'));
        const tips = {
          work: 'Ngày làm việc',
          workday: 'Ngày LÀM BÙ — đi làm bình thường dù rơi vào thứ nghỉ (bấm để trả lại nghỉ theo thứ)',
          off: `Nghỉ định kỳ (${HR_DOW_SHORT[dow]}) — bấm để đánh dấu LÀM BÙ cho riêng ngày này`,
          holiday: 'Nghỉ/Lễ riêng — đi làm sẽ tính hết giờ vào TC'
        };
        html += `<button type="button" class="hr-cal-cell ${cls}${iso === todayISO ? ' today' : ''}" data-cal-day="${iso}" title="${tips[kind]}">` +
          `<b>${d}</b><span>${HR_DOW_SHORT[dow]}${kind === 'workday' ? ' · bù' : ''}</span></button>`;
      }
      grid.innerHTML = html;
    }
    // Dòng trạng thái
    const stEl = document.getElementById('hr-calendar-status');
    if (stEl) {
      const nRest = hrCalDraft.restDays.length;
      const nWork = hrCalDraft.workDays.length;
      const wdTxt = hrCalDraft.weekdaysOff.length
        ? 'nghỉ định kỳ: ' + hrCalDraft.weekdaysOff.slice().sort((a, b) => a - b).map(d => HR_DOW_SHORT[d]).join(', ')
        : 'KHÔNG nghỉ định kỳ theo thứ nào (mọi ngày đều là ngày làm việc)';
      stEl.textContent = `${hrCalDraft.month} — ${wdTxt} · ${nRest} ngày nghỉ/lễ riêng · ${nWork} ngày làm bù`;
    }
    hrScheduleIcons();
  }

  // Lưu lịch tháng đang chỉnh vào state + localStorage (+ đồng bộ mây qua saveHrData)
  function handleHrCalendarSubmit(e) {
    e.preventDefault();
    const month = hrCalDraft.month;
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Tháng không hợp lệ — hãy chọn tháng trước khi lưu!', 'error'); return; }
    state.hrWorkCalendar[month] = {
      weekdaysOff: [...new Set(hrCalDraft.weekdaysOff)].sort((a, b) => a - b),
      restDays: [...new Set(hrCalDraft.restDays)].sort(),
      workDays: [...new Set(hrCalDraft.workDays)].sort(),
      updatedAt: new Date().toISOString(),
      updatedBy: state.currentUser ? (state.currentUser.email || state.currentUser.username || '') : ''
    };
    saveHrData();
    closeHrCalendarModal();
    renderHrView();
    const saved = state.hrWorkCalendar[month];
    showToast(`Đã lưu lịch làm việc tháng ${month} (${saved.restDays.length} ngày nghỉ/lễ riêng` +
      `${saved.workDays.length ? ` · ${saved.workDays.length} ngày làm bù` : ''})`, 'success');
  }

  // Đồng bộ cột "Vị Trí Trong Ngày" của chấm công theo dữ liệu Board:
  // rec.positions = các vị trí ĐANG được gán trong ngày (nguồn cho liên kết
  // công nhân ép ván + thống kê phân vị)
  function hrSyncAttPositionsFromAssignments(employeeId, date) {
    const rec = attRecordOf(employeeId, date);
    if (!rec) return;
    rec.positions = [...new Set((state.hrAssignments || [])
      .filter(a => a.date === date && a.employeeId === employeeId)
      .map(a => a.positionId))];
    rec.updatedAt = new Date().toISOString();
  }

  // ── RENDER BOARD — BẢNG ĐIỀU KHIỂN TRỰC QUAN (kiểu Kanban) ──────
  // Mỗi VỊ TRÍ = 1 thẻ cột; bên trong là các Ô NGƯỜI xếp chồng (số ô =
  // "Số Người Cần" của bảng trung gian). Ô trống "?" xám; ô đã gán = chip
  // xanh avatar + tên rút gọn + giờ. Bộ phận "Làm ca" tách 2 cột ca/thẻ.
  function hrInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function hrEmployeeEmployedOnDate(employee, date) {
    if (!employee) return false;
    const joinDate = String(employee.joinDate || '').slice(0, 10);
    if (joinDate && date < joinDate) return false;
    const status = employee.status || 'active';
    if (status === 'active') return true;
    if (status !== 'quit') return false;
    const quitDate = String(employee.quitDate || '').slice(0, 10);
    return !!quitDate && date <= quitDate;
  }

  function renderHrBoardAssignmentAlert(date) {
    const alertEl = document.getElementById('hr-board-assignment-alert');
    if (!alertEl) return;

    const clearAlert = () => {
      alertEl.className = 'hr-board-assignment-alert';
      alertEl.innerHTML = '';
    };
    if (hrIsRestDay(date)) { clearAlert(); return; }

    const assignedIds = new Set((state.hrAssignments || [])
      .filter(a => a && a.date === date && a.employeeId)
      .map(a => String(a.employeeId)));
    const eligible = (state.hrEmployees || []).filter(employee => {
      if (!hrEmployeeEmployedOnDate(employee, date)) return false;
      const department = hrDeptAliasOf(employee.department);
      if (hrStripDiacritics(department).trim().toLowerCase() === 'van phong') return false;
      const attendanceStatus = attStatusOf(employee.id, date);
      return attendanceStatus !== 'absent' && attendanceStatus !== 'leave';
    });

    if (!eligible.length) {
      clearAlert();
      return;
    }

    const unassigned = eligible.filter(employee => !assignedIds.has(String(employee.id)));
    if (!unassigned.length) {
      clearAlert();
      return;
    }

    const byDepartment = new Map();
    unassigned.forEach(employee => {
      const department = hrDeptAliasOf(employee.department) || 'Chưa rõ bộ phận';
      if (!byDepartment.has(department)) byDepartment.set(department, []);
      byDepartment.get(department).push(employee);
    });
    const departmentOrder = new Map(HR_DEPARTMENTS.map((department, index) => [department, index]));
    const groups = [...byDepartment.entries()]
      .sort((a, b) => (departmentOrder.get(a[0]) ?? Number.MAX_SAFE_INTEGER)
        - (departmentOrder.get(b[0]) ?? Number.MAX_SAFE_INTEGER))
      .map(([department, employees]) => `<section class="hr-board-assignment-dept">
        <strong>${escapeHTML(department)} · ${employees.length}</strong>
        <ul>${employees.map(employee => {
          const label = [employee.code, employee.name].filter(Boolean).join(' · ') || 'Chưa có tên';
          return `<li>${escapeHTML(label)}</li>`;
        }).join('')}</ul>
      </section>`).join('');

    const detailLabel = `Có ${unassigned.length} nhân viên chưa được bố trí · bấm để xem danh sách`;
    alertEl.className = 'hr-board-assignment-alert is-warning';
    alertEl.innerHTML = `<details class="hr-board-assignment-details">
      <summary title="${escapeHTML(detailLabel)}" aria-label="${escapeHTML(detailLabel)}">
        <i data-lucide="alert-triangle" aria-hidden="true"></i>
        <span aria-hidden="true">${unassigned.length}</span>
      </summary>
      <div class="hr-board-assignment-details-body">
        <strong>Chưa bố trí việc: ${unassigned.length}/${eligible.length} nhân viên · ${escapeHTML(fmtDateDMY(date))}</strong>
        <div class="hr-board-assignment-groups">${groups}</div>
      </div>
    </details>`;
  }

  function renderHrBoard() {
    const board = document.getElementById('hr-board');
    if (!board) return;
    if (!state.hrBoardDate) state.hrBoardDate = hrTodayISO();
    if (!state.hrBoardDept) state.hrBoardDept = 'Xưởng 2';
    if (!['auto', 'day', 'night', 'all'].includes(state.hrBoardShiftMode)) state.hrBoardShiftMode = 'auto';
    const dateInput = document.getElementById('hr-board-date');
    if (dateInput && dateInput.value !== state.hrBoardDate) dateInput.value = state.hrBoardDate;
    renderHrBoardAssignmentAlert(state.hrBoardDate);
    const dept = state.hrBoardDept;
    const cfg = hrShiftCfg(dept, state.hrBoardDate);
    const shiftView = hrBoardResolveShiftMode(cfg);
    const deptTabs = document.getElementById('hr-board-dept-tabs');
    if (deptTabs) {
      const deptButtons = HR_DEPARTMENTS.map(d =>
        `<button type="button" class="hr-board-tab${d === state.hrBoardDept ? ' on' : ''}" data-board-dept="${escapeHTML(d)}">${escapeHTML(d)}</button>`).join('');
      let shiftSwitch = '';
      if (cfg.type === 'lamca') {
        const isAuto = state.hrBoardShiftMode === 'auto';
        let label = 'Cả hai';
        let icon = 'columns-2';
        if (shiftView.mode === 'day' || (isAuto && shiftView.shiftIdx === 0)) {
          label = 'Ca ngày';
          icon = 'sun';
        } else if (shiftView.mode === 'night' || (isAuto && shiftView.shiftIdx !== 0)) {
          label = 'Ca đêm';
          icon = 'moon';
        } else if (shiftView.mode === 'all') {
          label = 'Cả hai';
          icon = 'columns-2';
        }
        const title = isAuto ? 'Tự động theo giờ; bấm chuyển ca' : `Chuyển sang chế độ ca tiếp theo; hiện ${label}`;
        shiftSwitch =
          `<button type="button" id="btn-board-shift-toggle" class="hr-board-shift-switch" ` +
          `aria-label="Chế độ hiển thị ca: ${label}" aria-pressed="${isAuto ? 'false' : 'true'}" title="${escapeHTML(title)}">` +
          `<i data-lucide="${icon}"></i><span>${label}</span></button>`;
      }
      deptTabs.innerHTML = deptButtons + shiftSwitch;
    }
    const allShiftCount = cfg.type === 'lamca' ? Math.max(1, cfg.shifts.length) : 1;
    const visibleShiftIndices = shiftView.visible;
    const colCount = visibleShiftIndices.length;
    const positions = (state.hrPositions || []).filter(p => hrDeptAliasOf(p.department) === dept);
    const posNeedOf = pid => (state.hrPositionNeeds || []).find(r => r.positionId === pid);
    const visibleShiftSet = new Set(visibleShiftIndices);
    const dayAssignments = hrAssignmentsOf(state.hrBoardDate);
    const visibleAssignments = dayAssignments.filter(a =>
      visibleShiftSet.has(a.shiftIdx || 0) &&
      positions.some(p => p.id === a.positionId));
    const schedule = hrAssignmentScheduleOf(visibleAssignments);
    const assigns = visibleAssignments;

    // Tóm tắt số người của bộ phận, không đếm trùng công đoạn.
    const countEl = document.getElementById('hr-board-count');
    if (countEl) {
      const departmentEmployees = (state.hrEmployees || []).filter(employee =>
        hrEmployeeEmployedOnDate(employee, state.hrBoardDate) &&
        hrDeptAliasOf(employee.department) === dept);
      const departmentEmployeeIds = new Set(departmentEmployees.map(employee => String(employee.id)));
      const assignedEmployeeCount = new Set(assigns
        .filter(assignment => assignment.employeeId && departmentEmployeeIds.has(String(assignment.employeeId)))
        .map(assignment => String(assignment.employeeId))).size;
      const resolvedLabel = cfg.type === 'lamca'
        ? (shiftView.mode === 'all'
          ? 'Tất cả ca'
          : (cfg.shifts[shiftView.shiftIdx]?.name || `Ca ${shiftView.shiftIdx + 1}`))
        : 'Hành chính';
      const shiftLabel = cfg.type === 'lamca' ? resolvedLabel : 'Hành chính';
      countEl.innerHTML =
        `<span class="hr-stat-chip" title="Chế độ ca làm việc của bộ phận"><i data-lucide="${cfg.type === 'lamca' ? 'moon-star' : 'sun'}"></i> ${shiftLabel}</span>` +
        `<span class="hr-stat-chip" title="Số nhân viên của bộ phận đã được bố trí ít nhất một vị trí / tổng nhân viên tính đến ngày đã chọn"><i data-lucide="users"></i> Đã bố trí <strong>${assignedEmployeeCount}</strong>/${departmentEmployees.length} người</span>`;
    }

    if (!positions.length) {
      board.innerHTML = `<div class="board-empty">
        <i data-lucide="layout-panel-left"></i>
        <p>Chưa có vị trí nào thuộc bộ phận <b>${escapeHTML(dept)}</b>.<br>Thêm ở thẻ "Vị Trí &amp; Kỹ Năng" (chọn Bộ Phận = ${escapeHTML(dept)}) — board tự lên cột.</p>
      </div>`;
      hrScheduleIcons();
      return;
    }

    board.innerHTML = positions.map(p => {
      const row = posNeedOf(p.id);
      const needDay = Math.max(0, parseInt(row && row.needQty, 10) || 1);
      const needPerAllShift = hrNeedSplitOf(needDay, allShiftCount, hrNeedModeOf(row));
      const needPerShift = visibleShiftIndices.map(si => needPerAllShift[si] || 0);
      const need = needPerShift.reduce((s, n) => s + n, 0);
      let complete = true;
      const shifts = visibleShiftIndices.map((si, ci) => {
        const range = hrShiftRange(cfg, si);
        const needSi = needPerAllShift[si] || 0;
        const mine = assigns.filter(a => a.positionId === p.id && (a.shiftIdx || 0) === si)
          .sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b));
        if (mine.length < needSi) complete = false;
        const slots = mine.map(a => {
          const emp = hrEmpById(a.employeeId);
          const end = schedule.endById.get(a.id) || '';
          const timeTxt = `${fmtHour(a.start)}${end ? '–' + fmtHour(end) : ' → hết ca'}`;
          const sameEmployee = assigns.filter(x => x.employeeId === a.employeeId);
          const repeatCount = sameEmployee.length;
          const repeatTxt = sameEmployee.map(x => {
            const xEnd = schedule.endById.get(x.id) || '';
            return `${hrPosName(x.positionId)} ${fmtHour(x.start)}${xEnd ? '–' + fmtHour(xEnd) : '→ hết ca'}`;
          }).join(', ');
          const conflicts = schedule.conflictPairs.filter(pair => pair.some(x => x.id === a.id));
          const conflictTxt = conflicts.map(pair => {
            const other = pair.find(x => x.id !== a.id);
            return other ? `${hrPosName(other.positionId)} ${fmtHour(other.start)}${schedule.endById.get(other.id) ? '–' + fmtHour(schedule.endById.get(other.id)) : '→ hết ca'}` : '';
          }).filter(Boolean).join(', ');
          const flag = conflicts.length
            ? `<em class="slot-repeat-badge conflict" aria-label="Trùng giờ">!</em>`
            : (repeatCount > 1 ? `<em class="slot-repeat-badge" aria-label="Được bố trí nhiều công đoạn">×${repeatCount}</em>` : '');
          const title = `${emp?.name || ''} · ${timeTxt}` +
            (repeatCount > 1 ? ` · Đã bố trí ${repeatCount} công đoạn: ${repeatTxt}` : '') +
            (conflictTxt ? ` · Trùng giờ với: ${conflictTxt}` : '');
          return `<div class="slot filled${repeatCount > 1 ? ' repeated' : ''}${conflicts.length ? ' conflict' : ''}" draggable="true" title="${escapeHTML(title)}"
            ondragstart="app.hrBoardDragStart(event, '${a.id}')" ondragend="this.classList.remove('dragging')" onclick="app.hrBoardOpenAssign('${p.id}', ${si}, '${a.id}')">
            <span class="slot-ava">${escapeHTML(hrInitials(emp?.name))}</span>
            <span class="slot-info"><b>${escapeHTML(hrShortName(emp?.name || 'Đã xóa'))}${flag}</b><i>${escapeHTML(timeTxt)}</i></span>
            <button type="button" class="slot-x" title="Bỏ người khỏi vị trí" onclick="event.stopPropagation(); app.hrBoardRemoveAssign('${a.id}')"><i data-lucide="x"></i></button>
          </div>`;
        });
        for (let k = mine.length; k < needSi; k++) {
          slots.push(`<div class="slot empty" title="Chưa có người — bấm để thêm"
            onclick="app.hrBoardOpenAssign('${p.id}', ${si}, '')"
            ondragover="event.preventDefault()" ondragenter="this.classList.add('over')" ondragleave="this.classList.remove('over')"
            ondrop="app.hrBoardDrop(event, '${p.id}', ${si})"><span>?</span></div>`);
        }
        // Nút "+" thêm nhanh nhân viên cho vị trí (mở cùng hộp thoại 3 bước)
        slots.push(`<button type="button" class="slot add" title="Thêm nhân viên cho vị trí này"
          onclick="app.hrBoardOpenAssign('${p.id}', ${si}, '')"><i data-lucide="plus"></i><span>Thêm người</span></button>`);
        return `<div class="board-shift">
          <div class="board-shift-name">${escapeHTML(cfg.type === 'lamca' ? (cfg.shifts[si]?.name || ('Ca ' + (si + 1))) : 'Hành chính')}<span>${fmtHour(range.start)}–${fmtHour(range.end)}${range.brkH ? ' · nghỉ ' + fmtHm(range.brkH * 60) : ''}</span></div>
          <div class="board-slots">${slots.join('')}</div>
        </div>`;
      }).join('');
      return `<div class="board-col${complete ? ' complete' : ''}">
        <div class="board-col-head">
          <span class="board-col-title" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</span>
          <span class="board-col-need">cần ${need}${colCount > 1 ? ` → ${needPerShift.join('+')}` : ''}</span>
          <span class="board-col-dot${complete ? ' ok' : ' warn'}" title="${complete ? 'Đã đủ người' : 'Chưa đủ người'}"></span>
        </div>
        <div class="board-col-body">${shifts}</div>
      </div>`;
    }).join('');
    hrScheduleIcons();
  }

  function hrBoardSetDate(d) { state.hrBoardDate = d || hrTodayISO(); renderHrBoard(); }
  function hrBoardShiftDay(days) { state.hrBoardDate = hrShiftDateISO(state.hrBoardDate || hrTodayISO(), days); renderHrBoard(); }
  function hrBoardGoToday() { state.hrBoardDate = hrTodayISO(); renderHrBoard(); }
  function hrBoardSetDept(dept) { if (!dept) return; state.hrBoardDept = dept; renderHrBoard(); }
  function hrBoardSetShiftMode(mode) {
    state.hrBoardShiftMode = ['auto', 'day', 'night', 'all'].includes(mode) ? mode : 'auto';
    renderHrBoard();
  }
  function hrBoardCycleShiftMode() {
    const cfg = hrShiftCfg(state.hrBoardDept || 'Xưởng 2', state.hrBoardDate);
    let mode = state.hrBoardShiftMode;
    if (!['day', 'night', 'all'].includes(mode)) {
      const resolved = hrBoardResolveShiftMode(cfg);
      mode = resolved.shiftIdx === 0 ? 'day' : 'night';
    }
    state.hrBoardShiftMode = mode === 'day' ? 'night' : (mode === 'night' ? 'all' : 'day');
    renderHrBoard();
  }

  // ── MODAL GÁN NGƯỜI VÀO Ô (3 bước: nhân viên → giờ bắt đầu → giờ kết thúc) ──
  // mode: '' = thêm mới (bấm ô trống) | id bản ghi = sửa | 'move:<id>' = kéo ô
  // sang vị trí khác (điền giờ bắt đầu mới tại vị trí mới, bản ghi cũ được dời)
  let hrBoardSuggestFor = ''; // positionId đang gợi ý nhân viên (ưu tiên kỹ năng)
  function hrBoardAssignCandidates(positionId, q) {
    const pos = hrPosById(positionId);
    const dept = pos?.department || '';
    const key = hrStripForMatch(q || '');
    return (state.hrEmployees || [])
      .filter(e => (e.status || 'active') === 'active')
      .filter(e => !key || hrStripForMatch(`${e.name || ''} ${e.code || ''}`).includes(key))
      .sort((a, b) => {
        const sk = x => ((x.skills || []).includes(positionId) ? 0 : 1);
        const dp = x => (x.department === dept ? 0 : 1);
        return sk(a) - sk(b) || dp(a) - dp(b) || String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      });
  }
  function renderBoardAssignSuggestions(q) {
    const box = document.getElementById('board-assign-suggest');
    if (!box || !hrBoardSuggestFor) return;
    const list = hrBoardAssignCandidates(hrBoardSuggestFor, q).slice(0, 12);
    if (!list.length) {
      box.innerHTML = '<div class="hr-combobox-empty">Không tìm thấy nhân viên nào</div>';
      box.style.display = 'block';
      return;
    }
    const dayAssignments = hrAssignmentsOf(state.hrBoardDate);
    const schedule = hrAssignmentScheduleOf(dayAssignments);
    box.innerHTML = list.map(e => {
      const skilled = (e.skills || []).includes(hrBoardSuggestFor);
      // Người đã được bố trí trong ngày -> đánh dấu "Đã bố trí: ..." ngay trên
      // dòng gợi ý (VẪN chọn được — phục vụ 1 người nhiều công đoạn theo khung giờ)
      const mine = dayAssignments.filter(a => a.employeeId === e.id)
        .sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b));
      const mineTxt = mine.length
        ? ` · Đã bố trí: ${mine.map(a => `${hrPosName(a.positionId)} ${fmtHour(a.start)}${schedule.endById.get(a.id) ? '–' + fmtHour(schedule.endById.get(a.id)) : '→hết ca'}`).join(', ')}`
        : '';
      return `<div class="hr-combobox-item${mine.length ? ' picked' : ''}" data-emp-id="${escapeHTML(e.id)}">
        <strong>${escapeHTML(e.name)}</strong>
        <span class="hr-combobox-meta">${escapeHTML((e.code ? e.code + ' · ' : '') + (e.department || ''))}${skilled ? ' · ★ có kỹ năng' : ''}${escapeHTML(mineTxt)}</span>
      </div>`;
    }).join('');
    box.style.display = 'block';
  }
  function pickBoardAssignEmployee(id) {
    const e = hrEmpById(id);
    const input = document.getElementById('board-assign-employee');
    const hidden = document.getElementById('board-assign-employee-id');
    if (e && input) input.value = e.name;
    if (hidden) hidden.value = id;
    const box = document.getElementById('board-assign-suggest');
    if (box) box.style.display = 'none';
  }
  function fillBoardAssignTimeSelects(cfg, shiftIdx, defStart, defEnd) {
    const startSel = document.getElementById('board-assign-start');
    const endSel = document.getElementById('board-assign-end');
    if (!startSel || !endSel) return;
    const range = hrShiftRange(cfg, shiftIdx);
    const opts = hrHalfHourOptions();
    startSel.innerHTML = opts.map(t => `<option value="${t}" ${t === (defStart || range.start) ? 'selected' : ''}>${fmtHour(t)}</option>`).join('');
    endSel.innerHTML = `<option value="">— Hết ca (${fmtHour(range.end)}) —</option>` +
      opts.map(t => `<option value="${t}" ${t === defEnd ? 'selected' : ''}>${fmtHour(t)}</option>`).join('');
  }

  function hrBoardOpenAssign(positionId, shiftIdx, assignId) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-board-assign');
    const form = document.getElementById('board-assign-form');
    if (!modal || !form) return;
    form.reset();
    const dept = state.hrBoardDept || 'Xưởng 2';
    const cfg = hrShiftCfg(dept, state.hrBoardDate);
    hrBoardSuggestFor = positionId;
    const pos = hrPosById(positionId);
    const mode = String(assignId || '').startsWith('move:') ? 'move' : (assignId ? 'edit' : 'new');
    const srcId = mode === 'move' ? String(assignId).slice(5) : assignId;
    const src = srcId ? (state.hrAssignments || []).find(a => a.id === srcId) : null;
    const range = hrShiftRange(cfg, shiftIdx);
    const srcSchedule = src ? hrAssignmentScheduleOf(hrAssignmentsOf(src.date)) : null;
    const srcEnd = src ? hrAssignmentBaseEnd(src, srcSchedule.nextById.get(src.id)) : '';

    document.getElementById('board-assign-mode').value = mode === 'edit' ? srcId : '';
    document.getElementById('board-assign-movefrom').value = mode === 'move' ? srcId : '';
    document.getElementById('board-assign-date').value = state.hrBoardDate;
    document.getElementById('board-assign-pos').value = positionId;
    document.getElementById('board-assign-shiftidx').value = shiftIdx;
    const titleEl = document.getElementById('board-assign-title');
    if (titleEl) {
      titleEl.innerHTML = mode === 'new'
        ? `<i data-lucide="user-plus"></i> Bố Trí: ${escapeHTML(pos?.name || '')} (${escapeHTML(range.label || '')})`
        : mode === 'move'
          ? `<i data-lucide="move"></i> Dời Người → ${escapeHTML(pos?.name || '')} <span style="font-weight:400;font-size:0.72rem;">(giờ mới = giờ kết thúc tại vị trí cũ)</span>`
          : `<i data-lucide="edit-3"></i> Sửa Bố Trí: ${escapeHTML(pos?.name || '')}`;
    }
    if (src && mode !== 'new') {
      pickBoardAssignEmployee(src.employeeId);
      fillBoardAssignTimeSelects(cfg, shiftIdx, src.start, mode === 'move' ? '' : srcEnd);
    } else {
      fillBoardAssignTimeSelects(cfg, shiftIdx, range.start, '');
      const inp = document.getElementById('board-assign-employee');
      if (inp) inp.value = '';
    }
    const box = document.getElementById('board-assign-suggest');
    if (box) box.style.display = 'none';
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeBoardAssignModal() {
    document.getElementById('modal-board-assign')?.classList.remove('show');
    hrBoardSuggestFor = '';
  }

  function handleBoardAssignSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const date = document.getElementById('board-assign-date').value;
    const positionId = document.getElementById('board-assign-pos').value;
    const shiftIdx = parseInt(document.getElementById('board-assign-shiftidx').value, 10) || 0;
    const employeeId = document.getElementById('board-assign-employee-id').value;
    const start = document.getElementById('board-assign-start').value;
    const end = document.getElementById('board-assign-end').value; // '' = mặc định hết ca
    const editId = document.getElementById('board-assign-mode').value;
    const moveFromId = document.getElementById('board-assign-movefrom').value;
    if (!employeeId) { showToast('Chọn nhân viên trước đã!', 'error'); return; }
    if (!date || !positionId) { showToast('Thiếu vị trí / ngày.', 'error'); return; }
    const dept = state.hrBoardDept || 'Xưởng 2';
    const cfg = hrShiftCfg(dept, date);
    const data = {
      // Khóa sinh nhật + suffix ngẫu nhiên: 2 lượt gán trong CÙNG 1 mili-giây
      // (kéo thẻ liên tiếp / máy nhanh) từng bị TRÙNG id → find(id) lấy nhầm bản
      // ghi khác → cắt sai giờ lịch sử. suffix làm id luôn DUY NHẤT.
      id: editId || `asg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date, department: dept, positionId, shiftIdx,
      employeeId, start, end,
      shiftLabel: cfg.type === 'lamca' ? (cfg.shifts[shiftIdx]?.name || '') : 'Hành chính',
      updatedAt: new Date().toISOString()
    };
    const currentAssignments = state.hrAssignments || [];
    const existing = currentAssignments.find(a => a.id === editId);
    const currentSchedule = hrAssignmentScheduleOf(currentAssignments.filter(a => a.date === date && a.employeeId === employeeId && a.id !== editId));
    const candidateInterval = hrAssignmentInterval(data, end);
    const duplicateStart = currentAssignments.find(a =>
      a.id !== editId && a.date === date && a.employeeId === employeeId &&
      hrAssignmentStartMin(a) === candidateInterval.startMin);
    const samePositionConflict = currentAssignments.find(a => {
      if (a.id === editId || a.date !== date || a.employeeId !== employeeId ||
          a.positionId !== positionId || (a.shiftIdx || 0) !== shiftIdx) return false;
      const interval = currentSchedule.intervals.get(a.id) || hrAssignmentInterval(a, currentSchedule.endById.get(a.id));
      return interval.startMin < candidateInterval.endMin && candidateInterval.startMin < interval.endMin;
    });
    const conflict = duplicateStart || samePositionConflict;
    if (conflict) {
      const conflictSchedule = currentSchedule;
      const conflictEnd = conflictSchedule.endById.get(conflict.id) || '';
      const reason = duplicateStart ? 'cùng giờ bắt đầu với một công đoạn khác' : 'trùng khung giờ tại cùng vị trí';
      showToast(`Đã bố trí ${hrEmpName(employeeId)} tại "${hrPosName(conflict.positionId)}" lúc ${fmtHour(conflict.start)}${conflictEnd ? '–' + fmtHour(conflictEnd) : ' → hết ca'} — ${reason}.`, 'error');
      return;
    }
    const proposedAssignments = currentAssignments.map(a => ({ ...a }));
    if (existing) hrReconcileAssignmentEnds(proposedAssignments, existing.employeeId, existing.date);
    const oldIndex = proposedAssignments.findIndex(a => a.id === editId);
    if (oldIndex !== -1) proposedAssignments.splice(oldIndex, 1);
    if (!editId) data.createdAt = new Date().toISOString();
    proposedAssignments.push(data);
    if (existing && (existing.employeeId !== employeeId || existing.date !== date)) {
      hrReconcileAssignmentEnds(proposedAssignments, existing.employeeId, existing.date);
    }
    hrReconcileAssignmentEnds(proposedAssignments, employeeId, date);
    const proposedSchedule = hrAssignmentScheduleOf(proposedAssignments.filter(a => a.date === date));
    const invalidPair = proposedSchedule.conflictPairs.find(pair => pair.some(a => a.id === data.id));
    if (invalidPair) {
      const other = invalidPair.find(a => a.id !== data.id);
      showToast(`Đã bố trí ${hrEmpName(employeeId)} tại "${hrPosName(other?.positionId || positionId)}" cùng giờ ${fmtHour(start)} — không thể xếp đồng thời hai vị trí.`, 'error');
      return;
    }
    const cutPos = proposedAssignments
      .filter(a => a.id !== data.id && a.date === date && a.employeeId === employeeId &&
        proposedSchedule.endById.get(a.id) === start &&
        currentSchedule.endById.get(a.id) !== start)
      .map(a => hrPosName(a.positionId));
    state.hrAssignments = hrCommitAssignmentProposal(currentAssignments, proposedAssignments);
    if (moveFromId && moveFromId !== editId) {
      const src = state.hrAssignments.find(a => a.id === moveFromId);
      if (src) hrSyncAttPositionsFromAssignments(src.employeeId, src.date);
    }
    // Gán người = có mặt làm việc: tự chấm "Đi làm" nếu ngày chưa chấm tay
    const rec = ensureAttRecord(employeeId, date);
    if (rec.status !== 'leave') rec.status = 'work';
    rec.updatedAt = new Date().toISOString();
    // Cột "Vị Trí Trong Ngày" của chấm công = đúng các vị trí được gán hôm đó
    hrSyncAttPositionsFromAssignments(employeeId, date);
    // Người làm vị trí này → tự học kỹ năng (như cơ chế phân vị chấm công)
    const emp = hrEmpById(employeeId);
    if (emp && !(emp.skills || []).includes(positionId)) emp.skills = [...(emp.skills || []), positionId];
    // Chỉ ghi key THAY ĐỔI: bố trí + chấm công (tự chấm) + kỹ năng nhân viên
    saveHrData(['hrAssignments', 'hrAttendance', 'hrEmployees']);
    closeBoardAssignModal();
    renderHrAfterBoardChange();
    showToast(`Đã bố trí ${hrEmpName(employeeId)} — ${hrPosName(positionId)} ${fmtHour(start)}${end ? '–' + fmtHour(end) : ''}`, 'success');
    if (cutPos.length) {
      showToast(`Giờ ${fmtHour(start)} tại "${hrPosName(positionId)}" cũng là giờ kết thúc tại: ${cutPos.join(', ')} — lịch sử cũ được giữ lại.`, 'info');
    }
  }

  function hrBoardRemoveAssign(id) {
    if (!requireEditPermission()) return;
    const a = (state.hrAssignments || []).find(x => x.id === id);
    if (!a) return;
    trackDeleted('hrAssignments', id);
    const currentAssignments = state.hrAssignments || [];
    const assignments = currentAssignments.map(x => ({ ...x }));
    hrReconcileAssignmentEnds(assignments, a.employeeId, a.date);
    const proposedAssignments = assignments.filter(x => x.id !== id);
    hrReconcileAssignmentEnds(proposedAssignments, a.employeeId, a.date);
    state.hrAssignments = hrCommitAssignmentProposal(currentAssignments, proposedAssignments);
    hrSyncAttPositionsFromAssignments(a.employeeId, a.date);
    saveHrData(['hrAssignments', 'hrAttendance']);
    renderHrAfterBoardChange();
    showToast(`Đã bỏ ${hrEmpName(a.employeeId)} khỏi ${hrPosName(a.positionId)}`, 'info');
  }

  // ── KÉO Ô NGƯỜI SANG VỊ TRÍ KHÁC ────────────────────────────────
  let hrBoardDraggingId = '';
  function hrBoardDragStart(ev, assignId) {
    hrBoardDraggingId = assignId;
    if (ev && ev.target && ev.target.classList) ev.target.classList.add('dragging'); // hiệu ứng mờ chip đang kéo
    if (ev && ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = 'move';
      try { ev.dataTransfer.setData('text/plain', assignId); } catch (e) {}
    }
  }
  function hrBoardDrop(ev, positionId, shiftIdx) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const id = hrBoardDraggingId || (ev && ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '');
    hrBoardDraggingId = '';
    if (!id) return;
    const src = (state.hrAssignments || []).find(a => a.id === id);
    if (!src) return;
    if (src.positionId === positionId && (src.shiftIdx || 0) === shiftIdx) return;
    // Dời người: giữ nguyên nhân viên, điền giờ bắt đầu mới tại vị trí mới
    hrBoardOpenAssign(positionId, shiftIdx, `move:${id}`);
    const cfg = hrShiftCfg(state.hrBoardDept || 'Xưởng 2');
    fillBoardAssignTimeSelects(cfg, shiftIdx, src.start, '');
    showToast(`Giờ chọn tại vị trí mới cũng là giờ kết thúc tại "${hrPosName(src.positionId)}" — lịch sử cũ được giữ lại.`, 'info');
  }

  // ── CÀI ĐẶT CA LÀM VIỆC THEO BỘ PHẬN (mốc hiệu lực) ──
  // Mở modal: nạp cấu hình HIỆN TẠI của bộ phận đang xem; ô "Áp dụng từ
  // ngày" mặc định = hôm nay; kèm lịch sử các bản cấu hình đã lưu.
  function openShiftModal() {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-shift');
    if (!modal) return;
    const dept = state.hrBoardDept || 'Xưởng 2';
    const cfg = hrShiftCfg(dept);
    document.getElementById('shift-dept').value = dept;
    const labelEl = document.getElementById('shift-dept-label');
    if (labelEl) labelEl.textContent = dept;
    const effEl = document.getElementById('shift-effective');
    if (effEl && !effEl.value) effEl.value = hrTodayISO();
    renderShiftRows(cfg);
    renderShiftHistory(cfg);
    hrRefreshShiftEffectiveNote();
    hrSyncShiftBreakCells();
    hrRefreshShiftPreviews();
    modal.classList.add('show');
    hrScheduleIcons();
  }
  // Vẽ các dòng thời gian ca: hành chính = Sáng/Chiều; làm ca = Ca ngày/Ca đêm.
  // Mỗi dòng: Tên ca · Bắt đầu · Kết thúc · chế độ NGHỈ (Giữa ca tự tính —
  // mặc định | Giờ cụ thể) · ô tương ứng · XEM TRƯỚC giờ HC/TC của dòng đó.
  // Chế độ/giờ nghỉ lưu theo bản ghi (brkMode + brkStart/brkEnd) nên đổi quy
  // tắc nghỉ sau này KHỎI phải sửa code — chỉ cần cài trong giao diện.
  function renderShiftRows(cfg) {
    const type = cfg.type || 'hanhchinh';
    const preset = BOARD_SHIFT_PRESETS[type];
    const shifts = (cfg.shifts && cfg.shifts.length) ? cfg.shifts : preset.shifts;
    document.querySelectorAll('input[name="shift-type"]').forEach(r => { r.checked = r.value === type; });
    const box = document.getElementById('shift-rows');
    if (!box) return;
    const isCa = type === 'lamca';
    box.innerHTML = `<div class="shift-row-head">
        <span>Tên ca</span><span>Bắt đầu</span><span>Kết thúc</span><span>Nghỉ (giờ)</span>
      </div>` +
      shifts.map((s, i) => {
        const brk = hrShiftBrkH({ type, shifts }, i);
        const win = hrShiftBrkWinFrom(s);
        const mode = win ? 'exact' : 'auto';
        return `
      <div class="shift-row${mode === 'exact' ? ' is-exact' : ''}" data-shift-row="${i}">
        <input type="text" data-shift-i="${i}" data-shift-f="name" value="${escapeHTML(s.name || '')}" placeholder="Tên ca">
        <input type="time" data-shift-i="${i}" data-shift-f="start" value="${escapeHTML(s.start || '')}">
        <input type="time" data-shift-i="${i}" data-shift-f="end" value="${escapeHTML(s.end || '')}">
        ${isCa
          ? `<div class="shift-row-brk">
               <select class="shift-brk-mode" data-shift-i="${i}" data-shift-f="brkMode" title="Giữa ca = nhập số giờ, hệ thống tự đặt vào giữa ca · Giờ cụ thể = nhập đúng giờ bắt đầu–kết thúc nghỉ">
                 <option value="auto"${mode === 'auto' ? ' selected' : ''}>Giữa ca</option>
                 <option value="exact"${mode === 'exact' ? ' selected' : ''}>Giờ cụ thể</option>
               </select>
               <input type="number" class="shift-brk-auto" data-shift-i="${i}" data-shift-f="brk" value="${brk}" min="0" max="6" step="0.5"
                 title="Số giờ NGHỈ của ca — trừ vào GIỮA CA, KHÔNG tính vào HC lẫn TC (VD 1.5 = 1h30)">
               <span class="shift-brk-exact">
                 <input type="time" data-shift-i="${i}" data-shift-f="brkStart" value="${win ? escapeHTML(s.brkStart || '') : ''}" title="Giờ BẮT ĐẦU nghỉ">
                 <span class="shift-brk-dash">→</span>
                 <input type="time" data-shift-i="${i}" data-shift-f="brkEnd" value="${win ? escapeHTML(s.brkEnd || '') : ''}" title="Giờ KẾT THÚC nghỉ">
               </span>
               <span class="shift-row-prev" data-shift-prev="${i}" title="Giờ HC/TC của ca này nếu làm đến hết ca">—</span>
             </div>`
          : `<span class="shift-row-na" title="Nghỉ trưa nằm giữa 2 buổi — hệ thống tự loại khỏi HC/TC">— nghỉ trưa —</span>
             <span class="shift-row-prev" data-shift-prev="${i}" title="Tổng giờ HC/TC của ca này">—</span>`}
      </div>`;
      }).join('') +
      `<div class="shift-note">Hành chính: các ca gộp thành 1 cột/ngày · Làm ca: mỗi ca là 1 cột riêng — giờ nghỉ trừ vào <b>GIỮA CA</b> hoặc đúng <b>Giờ cụ thể</b> đã khai, KHÔNG tính vào HC lẫn TC (VD ca 07:00–17:30 nghỉ 1h30 → 11:30–13:00, làm đủ ca = 9h HC, làm nửa ngày 13:00–17:30 vẫn 4h30 HC). Để trống = mặc định ca 1 nghỉ 1h30, ca sau nghỉ 1h.</div>`;
  }
  // Đổi loại ca trong modal → nạp lại giờ mặc định của loại đó (chưa lưu)
  function setShiftTypePreset(type) {
    if (!BOARD_SHIFT_PRESETS[type]) return;
    const dept = state.hrBoardDept || 'Xưởng 2';
    const cfg = hrShiftCfg(dept);
    const preset = BOARD_SHIFT_PRESETS[type];
    const cur = { ...cfg, type };
    cur.shifts = (cfg.type === type) ? (cfg.shifts || preset.shifts) : preset.shifts;
    renderShiftRows(cur);
    hrRefreshShiftPreviews();
  }
  function closeShiftModal() {
    document.getElementById('modal-shift')?.classList.remove('show');
  }
  function handleShiftSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const dept = document.getElementById('shift-dept').value;
    const typeEl = document.querySelector('input[name="shift-type"]:checked');
    const type = typeEl ? typeEl.value : 'hanhchinh';
    const parsed = hrShiftRowsFromDom(type);
    if (parsed.error) { showToast(parsed.error, 'error'); return; }
    const shifts = parsed.shifts;
    if (!shifts.length) { showToast('Cần ít nhất 1 ca có giờ bắt đầu và giờ kết thúc!', 'error'); return; }
    // ── MỐC HIỆU LỰC: đổi giờ giữa kỳ KHÔNG được tính lại lịch sử ──
    const effEl = document.getElementById('shift-effective');
    const effectiveFrom = (effEl && /^\d{4}-\d{2}-\d{2}$/.test(String(effEl.value || '')))
      ? effEl.value : hrTodayISO();
    const today = hrTodayISO();
    if (effectiveFrom > today) {
      const ok = confirm(`Mốc hiệu lực ${hrFmtVnDate(effectiveFrom)} nằm ở TƯƠNG LAI.\n` +
        `Từ ngày đó trở đi mọi phép tính giờ (bảng bố trí, chấm công, công suất) dùng giờ mới.\nTiếp tục lưu?`);
      if (!ok) return;
    }
    const cur = (state.hrShifts || []).find(s => s.id === dept);
    const pick = list => JSON.stringify((list || []).map(s => ({ start: s.start, end: s.end, brk: s.brk, brkMode: s.brkMode || 'auto', brkStart: s.brkStart || '', brkEnd: s.brkEnd || '' })));
    const changed = !cur || pick(cur.shifts) !== pick(shifts) || cur.type !== type;
    const hasHistory = (state.hrAssignments || []).some(a => a && a.department === dept);
    if (hasHistory && (changed || (cur && hrShiftEffectiveFromOf(cur) !== effectiveFrom))) {
      const ok = confirm(
        `Lưu ca làm việc "${dept}" áp dụng TỪ NGÀY ${hrFmtVnDate(effectiveFrom)}:\n` +
        `• Từ ngày đó trở đi: dùng giờ ca mới (bảng bố trí, đối chiếu máy, bảng chấm công, thống kê đi làm).\n` +
        `• Các ngày TRƯỚC ngày này: vẫn tính theo cấu hình cũ — số liệu lịch sử KHÔNG bị thay đổi.\n\n` +
        `Các lượt bố trí để trống "giờ kết thúc" (= hết ca) trước ngày này vẫn lấy giờ kết thúc của cấu hình cũ.\nTiếp tục lưu?`
      );
      if (!ok) return;
    }
    hrShiftApplyVersion(dept, { type, shifts, effectiveFrom, note: 'Cài đặt ca' });
    saveHrData(['hrShifts']);
    closeShiftModal();
    renderHrView();
    showToast(`Đã lưu ca làm việc cho ${dept} — áp dụng từ ${hrFmtVnDate(effectiveFrom)}: ${type === 'lamca' ? shifts.length + ' ca' : 'Hành chính'}`, 'success');
  }

  // ─── CA LÀM VIỆC THEO MỐC HIỆU LỰC — HÀM DÙNG CHUNG (11/2026) ───
  // dd/mm/yyyy cho nhãn/cảnh báo
  function hrFmtVnDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }
  // Đọc bảng ca trên form → { shifts, error } (thuần: chỉ cần DOM ô nhập).
  // Giờ nghỉ: brkMode 'auto' = số giờ (mặc định ca 1 = 1h30, ca sau = 1h) ·
  // 'exact' = giờ bắt đầu–kết thúc (chặn thiếu mốc/lệch/dài quá 3 giờ).
  function hrShiftRowsFromDom(type) {
    const box = document.getElementById('shift-rows');
    if (!box) return { shifts: [], error: 'Không tìm thấy bảng cấu hình ca.' };
    const rows = {};
    box.querySelectorAll('[data-shift-i]').forEach(inp => {
      const i = inp.getAttribute('data-shift-i');
      const f = inp.getAttribute('data-shift-f');
      rows[i] = rows[i] || { name: '', start: '', end: '', brk: '', brkMode: 'auto', brkStart: '', brkEnd: '' };
      rows[i][f] = String(inp.value == null ? '' : inp.value).trim();
    });
    const toM = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    const isCa = type === 'lamca';
    const shifts = [];
    const keys = Object.keys(rows).sort((a, b) => Number(a) - Number(b));
    for (const k of keys) {
      const r = rows[k];
      if (!r.start || !r.end) continue;                                  // dòng trống → bỏ
      if (!/^\d{1,2}:\d{2}$/.test(r.start) || !/^\d{1,2}:\d{2}$/.test(r.end)) {
        return { shifts: [], error: `Ca "${r.name || ('ca ' + (Number(k) + 1))}": giờ bắt đầu/kết thúc chưa đúng (định dạng HH:MM).` };
      }
      if (r.start === r.end) {
        return { shifts: [], error: `Ca "${r.name || ('ca ' + (Number(k) + 1))}": giờ kết thúc phải khác giờ bắt đầu (ca đêm ghi giờ ra sang ngày hôm sau, VD 19:00 → 06:00).` };
      }
      const sh = { name: r.name, start: r.start, end: r.end, brk: 0 };
      if (isCa) {
        const rawBrk = String(r.brk == null ? '' : r.brk).replace(',', '.');
        let brk = Number(rawBrk);
        if (rawBrk === '' || !Number.isFinite(brk) || brk < 0) brk = (Number(k) === 0 ? 1.5 : 1);
        brk = Math.min(brk, 6);
        if (r.brkMode === 'exact') {
          const bs = toM(r.brkStart), be = toM(r.brkEnd);
          if (!bs || !be || bs === be) {
            return { shifts: [], error: `Ca "${r.name || ('ca ' + (Number(k) + 1))}": chọn "Giờ cụ thể" thì phải nhập giờ bắt đầu VÀ giờ kết thúc nghỉ.` };
          }
          let min = be - bs; if (min < 0) min += 1440;
          if (min > 180) {
            return { shifts: [], error: `Ca "${r.name || ('ca ' + (Number(k) + 1))}": giờ nghỉ cụ thể dài quá 3 giờ — kiểm tra lại.` };
          }
          sh.brkMode = 'exact'; sh.brkStart = r.brkStart; sh.brkEnd = r.brkEnd; sh.brk = Math.round(min) / 60;
        } else {
          sh.brkMode = 'auto'; sh.brk = brk;
        }
      }
      shifts.push(sh);
    }
    return { shifts, error: '' };
  }
  // Ghi cấu hình mới THEO MỐC HIỆU LỰC: bản CŨ (giữ nguyên mốc cũ) được lưu
  // vào `versions`; bản mới thành hiện hành với `effectiveFrom` = ngày chọn.
  // Giới hạn SHIFT_VERSIONS_MAX bản lịch sử (giữ bản mới nhất).
  function hrShiftApplyVersion(dept, entry) {
    const now = new Date().toISOString();
    const by = (state.currentUser && (state.currentUser.fullname || state.currentUser.email || state.currentUser.username)) || '';
    const list = state.hrShifts || (state.hrShifts = []);
    const idx = list.findIndex(s => s.id === dept);
    if (idx === -1) {
      // Bộ phận CHƯA TỪNG cài ca: trước mốc hiệu lực vẫn dùng MẶC ĐỊNH hệ thống
      // (Hành chính 07:00–17:30) → seed 1 bản lịch sử ở mốc "từ đầu", KHÔNG ĐỂ
      // ngày quá khứ bị tính lại theo giờ mới (đúng lỗi QC / Xưởng 1 đã gặp).
      const uot = { effectiveFrom: SHIFT_EPOCH, type: 'hanhchinh', shifts: BOARD_SHIFT_PRESETS.hanhchinh.shifts, note: 'Mặc định hệ thống (trước khi cài đặt)', by: '', at: '' };
      list.push({ id: dept, type: entry.type, shifts: entry.shifts, effectiveFrom: entry.effectiveFrom, versions: [uot], createdAt: now, updatedAt: now, updatedByName: by });
      return { archived: 1 };
    }
    const cur = list[idx];
    const versions = Array.isArray(cur.versions) ? cur.versions.filter(Boolean).slice() : [];
    versions.push({ effectiveFrom: hrShiftEffectiveFromOf(cur), type: cur.type, shifts: cur.shifts, note: cur.note || '', by: cur.updatedByName || '', at: cur.updatedAt || now });
    // Gộp trùng mốc (bản mới thắng), xếp tăng, giữ tối đa SHIFT_VERSIONS_MAX
    const byFrom = {};
    versions.forEach(v => { byFrom[String(v.effectiveFrom)] = v; });
    const sorted = Object.keys(byFrom).sort().map(k => byFrom[k]).slice(-SHIFT_VERSIONS_MAX);
    list[idx] = { ...cur, type: entry.type, shifts: entry.shifts, effectiveFrom: entry.effectiveFrom, versions: sorted, note: entry.note || '', updatedAt: now, updatedByName: by };
    return { archived: sorted.length };
  }
  // XOÁ 1 bản lịch sử (khi lưu nhầm mốc hiệu lực — VD để 01/11 thay vì 12/11):
  // sau khi xoá, các ngày trước mốc kế tiếp quay về dùng bản CŨ HƠN.
  function hrDeleteShiftVersion(effectiveFrom) {
    if (!requireEditPermission()) return;
    const dept = document.getElementById('shift-dept')?.value || state.hrBoardDept || 'Xưởng 2';
    const cfg = (state.hrShifts || []).find(x => x.id === dept);
    if (!cfg || !Array.isArray(cfg.versions)) return;
    const idx = cfg.versions.findIndex(v => String(v.effectiveFrom) === String(effectiveFrom));
    if (idx === -1) { showToast('Không tìm thấy bản lịch sử cần xoá.', 'error'); return; }
    const ok = confirm(`Xoá bản cấu hình ca có hiệu lực từ ${hrFmtVnDate(effectiveFrom)} (${hrVnDateLong(effectiveFrom)})? Các ngày trước mốc kế tiếp sẽ quay về dùng bản CŨ HƠN. Tiếp tục?`);
    if (!ok) return;
    cfg.versions.splice(idx, 1);
    cfg.updatedAt = new Date().toISOString();
    saveHrData(['hrShifts']);
    renderShiftHistory(cfg);
    renderHrView();
    showToast('Đã xoá bản lịch sử cấu hình ca — các ngày trước mốc kế tiếp giờ dùng bản cũ hơn.', 'success');
  }
  // Vẽ LỊCH SỬ các bản cấu hình (mới nhất trước) trong modal Cài Đặt Ca
  function renderShiftHistory(cfg) {
    const box = document.getElementById('shift-history');
    const cnt = document.getElementById('shift-history-count');
    if (!box) return;
    const all = hrShiftVersionsOf(cfg || {});
    const old = all.slice(0, -1).reverse();   // bỏ bản hiện tại (đang hiện ở bảng)
    if (cnt) cnt.textContent = old.length ? `(${old.length} bản cũ)` : '';
    if (!old.length) {
      const from = hrShiftEffectiveFromOf(cfg || {});
      box.innerHTML = `<div class="shift-history-empty">Chưa từng đổi — cấu hình hiện tại áp dụng ${from === SHIFT_EPOCH ? 'từ đầu' : 'từ ' + hrFmtVnDate(from)}.</div>`;
      return;
    }
    box.innerHTML = old.map(v => {
      const times = (v.shifts || []).map(s => `${s.start}–${s.end}`).join(' · ');
      const brks = (v.type === 'lamca')
        ? (v.shifts || []).map((s, i) => { const w = hrShiftBrkWinFrom(s); return w ? `${String(s.brkStart)}–${String(s.brkEnd)}` : `${hrShiftBrkH({ type: 'lamca', shifts: v.shifts }, i)}h`; }).join(' / ')
        : 'nghỉ trưa';
      return `<div class="shift-history-row">
        <span class="shift-history-date">Từ ${hrFmtVnDate(v.effectiveFrom)}</span>
        <span class="shift-history-body">${v.type === 'lamca' ? `Làm ca · ${(v.shifts || []).length} ca` : 'Hành chính'} — ${escapeHTML(times)}${v.type === 'lamca' ? ` · nghỉ ${escapeHTML(brks)}` : ''}</span>
        ${v.at ? `<span class="shift-history-at" title="Lưu lúc">${hrFmtVnDate(String(v.at).slice(0, 10))}</span>` : ''}
        <button type="button" class="shift-history-del" data-shift-del="${v.effectiveFrom}" title="Xoá bản lịch sử này — các ngày trước mốc kế tiếp sẽ quay về dùng bản cũ hơn">×</button>
      </div>`;
    }).join('');
  }
  // Bật/tắt ô nhập theo chế độ nghỉ của TỪNG dòng (Giữa ca ⇄ Giờ cụ thể)
  function hrSyncShiftBreakCells() {
    const box = document.getElementById('shift-rows');
    if (!box) return;
    box.querySelectorAll('[data-shift-row]').forEach(row => {
      const i = row.getAttribute('data-shift-row');
      const sel = box.querySelector(`[data-shift-i="${i}"][data-shift-f="brkMode"]`);
      const exact = !!(sel && sel.value === 'exact');
      row.classList.toggle('is-exact', exact);
      if (exact) hrFillExactBreakDefault(box, i);
    });
  }
  // Đổi sang chế độ GIỜ CỤ THỂ mà 2 ô đang trống → điền sẵn cửa sổ GIỮA CA
  // (người dùng chỉ cần chỉnh khác đi nếu muốn — khỏi gõ từ đầu).
  function hrFillExactBreakDefault(box, i) {
    const el = f => box.querySelector(`[data-shift-i="${i}"][data-shift-f="${f}"]`);
    const bs = el('brkStart'), be = el('brkEnd');
    if (!bs || !be) return;
    if (bs.value || be.value) return;
    const start = (el('start') || {}).value || '', end = (el('end') || {}).value || '';
    const toM = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
    const sm = toM(start), em = toM(end);
    if (!sm || !em || sm === em) return;
    const e2 = em <= sm ? em + 1440 : em;
    const brkMin = Math.max(0, Number((el('brk') || {}).value) || 0) * 60;
    const b = Math.min(brkMin, e2 - sm);
    const gs = sm + Math.round(((e2 - sm) - b) / 2);
    const fmt = m => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    bs.value = fmt(gs);
    be.value = fmt(gs + b);
  }
  // Xem trước giờ HC/TC của mỗi dòng (làm đến hết ca) — cập nhật khi gõ form
  function hrRefreshShiftPreviews() {
    const box = document.getElementById('shift-rows');
    if (!box) return;
    const dept = document.getElementById('shift-dept')?.value || state.hrBoardDept || 'Xưởng 2';
    box.querySelectorAll('[data-shift-row]').forEach(row => {
      const i = row.getAttribute('data-shift-row');
      const prev = box.querySelector(`[data-shift-prev="${i}"]`);
      if (!prev) return;
      const val = f => { const el = box.querySelector(`[data-shift-i="${i}"][data-shift-f="${f}"]`); return el ? String(el.value || '').trim() : ''; };
      const start = val('start'), end = val('end');
      if (!/^\d{1,2}:\d{2}$/.test(start) || !/^\d{1,2}:\d{2}$/.test(end) || start === end) { prev.textContent = '—'; return; }
      // Dựng cấu hình TẠM THỜI từ đúng dòng đang nhập (gồm chế độ nghỉ) để xem trước
      const brk = Number(val('brk')) || 0;
      const sh = { name: '', start, end, brk };
      if (val('brkMode') === 'exact' && val('brkStart') && val('brkEnd')) {
        sh.brkMode = 'exact'; sh.brkStart = val('brkStart'); sh.brkEnd = val('brkEnd');
      }
      const typeEl = document.querySelector('input[name="shift-type"]:checked');
      const cfg = { type: typeEl ? typeEl.value : 'hanhchinh', shifts: [sh] };
      try {
        const rng = hrShiftRange(cfg, 0);
        const r = hrSplitHoursHCMin(dept, rng.startMin, rng.endMin, 0, null, cfg);
        const total = (r.hc || 0) + (r.tc || 0);
        const txt = total > 0 ? `= ${fmtHm(r.hc)} HC${r.tc ? ' + ' + fmtHm(r.tc) + ' TC' : ''}` : '= 0 giờ';
        // Ca dài bất thường (>16h — thường do giờ cũ bị lạ) → cảnh báo ngay trên dòng
        prev.textContent = total > 16 * 60 ? '⚠ ' + txt : txt;
      } catch (e) { prev.textContent = '—'; }
    });
  }
  // Ngày dạng chữ đầy đủ: '2026-11-01' → 'ngày 1 tháng 11 năm 2026' (tránh nhầm dd/mm với mm/dd)
  function hrVnDateLong(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? `ngày ${Number(m[3])} tháng ${Number(m[2])} năm ${Number(m[1])}` : String(iso || '');
  }
  // Ghi chú tác động của mốc hiệu lực (dưới ô "Áp dụng từ ngày") — ghi rõ ngày BẰNG CHỮ
  function hrRefreshShiftEffectiveNote() {
    const note = document.getElementById('shift-effective-note');
    if (!note) return;
    const effEl = document.getElementById('shift-effective');
    const dept = document.getElementById('shift-dept')?.value || state.hrBoardDept || 'Xưởng 2';
    const eff = (effEl && /^\d{4}-\d{2}-\d{2}$/.test(String(effEl.value || ''))) ? effEl.value : hrTodayISO();
    const cur = (state.hrShifts || []).find(s => s.id === dept);
    const curFrom = cur ? hrShiftEffectiveFromOf(cur) : SHIFT_EPOCH;
    const past = eff < hrTodayISO();
    note.classList.toggle('is-past', past);
    note.innerHTML = past
      ? `⚠ Mốc hiệu lực <b>${hrFmtVnDate(eff)}</b> (${hrVnDateLong(eff)}) nằm ở QUÁ KHỨ: từ ngày đó đến hôm nay dùng giờ mới; các ngày TRƯỚC đó giữ nguyên theo cấu hình cũ — dùng khi lãnh đạo đổi giờ vào giữa kỳ và cần giữ số liệu đã qua.`
      : `Thay đổi sẽ áp dụng từ <b>${hrFmtVnDate(eff)}</b> (${hrVnDateLong(eff)}). Các ngày TRƯỚC đó vẫn tính theo cấu hình cũ (giờ công, HC/TC, bảng chấm công, thống kê đi làm KHÔNG bị tính lại).`
      + (cur && curFrom !== SHIFT_EPOCH ? `<br>Cấu hình hiện tại đang có hiệu lực từ ${hrFmtVnDate(curFrom)}.` : `<br>Bộ phận này chưa từng đổi ca — cấu hình hiện tại áp dụng từ đầu.`);
  }
  // DI TRÚ cấu hình ca theo mốc hiệu lực (11/2026): dữ liệu cũ chưa có
  // `effectiveFrom`/`versions` → mốc = "từ đầu", versions rỗng; dọn giá trị
  // nghỉ rác (form cũ từng lưu chuỗi "HH:MM"). Idempotent — chỉ ghi khi đổi thật.
  function migrateShiftEffectiveDates() {
    let touched = 0;
    (state.hrShifts || []).forEach(cfg => {
      if (!cfg || !cfg.id) return;
      let dirty = false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(cfg.effectiveFrom || ''))) { cfg.effectiveFrom = SHIFT_EPOCH; dirty = true; }
      if (!Array.isArray(cfg.versions)) { cfg.versions = []; dirty = true; }
      // Entry tạo bởi bản trước (versions rỗng nhưng mốc cụ thể): ngày trước mốc
      // đang bị tính theo giờ MỚI → seed bản MẶC ĐỊNH ở mốc "từ đầu" để lùi về đúng.
      if (cfg.versions.length === 0 && cfg.effectiveFrom && cfg.effectiveFrom !== SHIFT_EPOCH) {
        cfg.versions.unshift({ effectiveFrom: SHIFT_EPOCH, type: 'hanhchinh', shifts: BOARD_SHIFT_PRESETS.hanhchinh.shifts, note: 'Mặc định hệ thống (trước khi cài đặt)', by: '', at: '' });
        dirty = true;
      }
      (cfg.shifts || []).forEach(sh => {
        if (!sh) return;
        // brk rác (không phải số / ngoài 0–6) → xoá để hrShiftBrkH áp mặc định
        if (sh.brk != null && sh.brk !== '') {
          const v = Number(sh.brk);
          if (!Number.isFinite(v) || v < 0 || v > 6) { delete sh.brk; dirty = true; }
        }
      });
      if (dirty) { cfg.updatedAt = new Date().toISOString(); touched++; }
    });
    if (touched) {
      saveHrData(['hrShifts']);
      try { showToast(`Đã chuẩn hoá cấu hình ca làm việc theo mốc hiệu lực (${touched} bộ phận) — giờ ca đang dùng giữ nguyên.`, 'info'); } catch (e) {}
    }
    return touched;
  }

  return {
    BOARD_SHIFT_PRESETS,
    HR_DOW_SHORT,
    SHIFT_EPOCH,
    SHIFT_VERSIONS_MAX,
    closeBoardAssignModal,
    closeHrCalendarModal,
    closeShiftModal,
    fmtHm,
    fmtHour,
    handleBoardAssignSubmit,
    handleHrCalendarSubmit,
    handleShiftSubmit,
    hrAssignTimesOf,
    hrAssignmentInterval,
    hrAssignmentScheduleOf,
    hrAssignmentStartMin,
    hrBoardCycleShiftMode,
    hrBoardDragStart,
    hrBoardDrop,
    hrBoardGoToday,
    hrBoardOpenAssign,
    hrBoardRemoveAssign,
    hrBoardSetDate,
    hrBoardSetDept,
    hrBoardSetShiftMode,
    hrBoardShiftDay,
    hrCalCfgOf,
    hrCalSetMonth,
    hrCalToggleDay,
    hrCalToggleWeekday,
    hrDayKindOf,
    hrDeleteShiftVersion,
    hrFmtVnDate,
    hrHalfHourOptions,
    hrIsRestDay,
    hrReconcileAllAssignmentEnds,
    hrReconcileAssignmentEnds,
    hrRefreshShiftEffectiveNote,
    hrRefreshShiftPreviews,
    hrShiftApplyVersion,
    hrShiftBrkH,
    hrShiftBrkWin,
    hrShiftBrkWinFrom,
    hrShiftCfg,
    hrShiftEffectiveFromOf,
    hrShiftRange,
    hrShiftRowsFromDom,
    hrShiftVersionsOf,
    hrShortName,
    hrSplitAssignmentHoursDate,
    hrSplitHoursHC,
    hrSplitHoursHCDate,
    hrSplitHoursHCMin,
    hrSyncAttPositionsFromAssignments,
    hrSyncShiftBreakCells,
    hrVnDateLong,
    migrateShiftEffectiveDates,
    openHrCalendarModal,
    openShiftModal,
    pickBoardAssignEmployee,
    renderBoardAssignSuggestions,
    renderHrBoard,
    renderHrCalendarModal,
    renderShiftHistory,
    renderShiftRows,
    setShiftTypePreset
  };
}
