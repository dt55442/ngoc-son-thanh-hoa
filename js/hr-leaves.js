// ===========================================================
// js/hr-leaves.js - tach tu js/hr.js (dot 1 - lat cat 5). KHONG import nguoc hr.js.
// hr.js goi initHrLeaves(ctx) va truyen phu thuoc; hanh vi/schema/API giu nguyen.
// ===========================================================
export function initHrLeaves(ctx) {
  const { canArea, convertSolar2Lunar, escapeHTML, fmtDateDMY, hrEmpById, hrEmpDept, hrEmpName, hrIdx, hrIdxGenGet, hrIdxValid, hrScheduleIcons, hrStripDiacritics, isoWeekOf, renderHrView, requireEditPermission, saveHrData, showToast, state, trackDeleted } = ctx || {};

  const LEAVE_TYPES  = ['Nghỉ phép', 'Nghỉ chờ việc', 'Nghỉ không lương', 'Ốm', 'Việc gia đình', 'Khác'];
  const LEAVE_STATUS = { pending: 'Chờ duyệt', approved: 'Đồng ý', rejected: 'Không đồng ý' };
  // Duyệt/xóa đơn nghỉ: CHỈ Admin & Ban Quản Lý — xét theo VAI TRÒ (trước đây
  // dựa trên quyền "xem vùng nâng cao" nên editor được cấp riêng vẫn duyệt được).
  // Editor dù được cấp tab Nhân Sự cũng chỉ được TẠO đơn mới, không được duyệt/xóa.
  function canApproveLeave() {
    const role = state.currentUser ? state.currentUser.role : null;
    return role === 'admin' || role === 'manager';
  }
  function hrLeavesOfMap() {
    const list = state.hrLeaves || [];
    if (!hrIdxValid(hrIdx.leave, list)) {
      const map = new Map();
      list.forEach(l => {
        if (!l || !l.employeeId) return;
        if (!map.has(l.employeeId)) map.set(l.employeeId, []);
        map.get(l.employeeId).push(l);
      });
      hrIdx.leave = { src: list, len: list.length, gen: hrIdxGenGet, map };
    }
    return hrIdx.leave.map;
  }
  function leaveDaysCount(from, to) {
    if (!from || !to || to < from) return 1;
    return Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
  }

  // ─── THỜI GIAN NGHỈ: cả ngày / nửa ngày (0.5) / theo giờ ─────────
  // 1 ngày làm việc chuẩn = 8 giờ. Chế độ "theo giờ" quy đổi ra ngày lẻ
  // (VD: 4 giờ = 0.5 ngày) để thống kê ngày nghỉ vẫn cộng đúng.
  const LEAVE_WORK_HOURS_PER_DAY = 8;
  // Nhãn dạng chữ (toast/thống kê): "3 ngày" | "0.5 ngày" | "4 giờ (≈ 0.5 ngày)"
  function leaveDurationText(l) {
    const days = l.days || leaveDaysCount(l.from, l.to);
    if (l.durationMode === 'hours' && l.hours) {
      return `${Number(l.hours).toLocaleString('vi-VN')} giờ (≈ ${days} ngày)`;
    }
    return `${days} ngày`;
  }
  // Nhãn dạng HTML cho bảng đơn nghỉ (bản ghi cũ không có durationMode → như trước)
  function leaveDurationLabel(l) {
    const days = l.days || leaveDaysCount(l.from, l.to);
    if (l.durationMode === 'hours' && l.hours) {
      return `<strong>${Number(l.hours).toLocaleString('vi-VN')} giờ</strong> <span style="font-size:0.68rem;color:var(--text-muted);">(≈ ${days} ngày)</span>`;
    }
    return `<strong>${days}</strong> ngày`;
  }
  // Đồng bộ UI form theo chế độ thời gian đã chọn:
  //  - "Cả ngày": chọn khoảng từ ngày → đến ngày (như cũ)
  //  - "Nửa ngày" / "Theo giờ": nghỉ TRONG MỘT ngày → khóa "Đến ngày" = "Từ ngày";
  //    riêng "Theo giờ" hiện thêm ô nhập số giờ.
  function syncLeaveDurationUI() {
    const mode = document.getElementById('leave-duration')?.value || 'full';
    const fromInput = document.getElementById('leave-from');
    const toInput = document.getElementById('leave-to');
    const hoursGroup = document.getElementById('group-leave-hours');
    if (!toInput) return;
    if (mode === 'full') {
      toInput.disabled = false;
      if (hoursGroup) hoursGroup.style.display = 'none';
      return;
    }
    if (fromInput && fromInput.value) toInput.value = fromInput.value;
    toInput.disabled = true;
    if (hoursGroup) hoursGroup.style.display = mode === 'hours' ? '' : 'none';
  }
  // ─── Ô GỢI Ý NHÂN VIÊN (COMBOBOX) TRONG FORM XIN NGHỈ PHÉP ──────
  // Gõ tên / mã NV / SĐT → lọc không phân biệt dấu → bấm chọn (hoặc ↑↓ Enter)
  function leaveEmployeeSuggestions(q) {
    const key = hrStripDiacritics(q);
    return (state.hrEmployees || [])
      .filter(e => (e.status || 'active') !== 'quit')
      .filter(e => !key || hrStripDiacritics(`${e.name} ${e.code} ${e.phone} ${e.department} ${e.position}`).includes(key))
      .slice(0, 30);
  }

  function renderLeaveEmployeeSuggestions() {
    const box = document.getElementById('leave-employee-suggest');
    if (!box) return;
    const list = leaveEmployeeSuggestions(document.getElementById('leave-employee')?.value || '');
    if (!list.length) {
      box.innerHTML = '<div class="hr-combobox-empty">Không tìm thấy nhân viên nào</div>';
      box.style.display = 'block';
      return;
    }
    box.innerHTML = list.map(e => `
      <div class="hr-combobox-item" data-emp-id="${escapeHTML(e.id)}">
        <strong>${escapeHTML(e.name)}</strong>
        <span class="hr-combobox-meta">${escapeHTML((e.code ? e.code + ' · ' : '') + (e.department || '') + (e.position ? ' · ' + e.position : ''))}</span>
      </div>`).join('');
    box.style.display = 'block';
  }

  function hideLeaveEmployeeSuggestions() {
    const box = document.getElementById('leave-employee-suggest');
    if (box) box.style.display = 'none';
  }

  // Chọn 1 nhân viên từ danh sách gợi ý
  function pickLeaveEmployee(id) {
    const e = hrEmpById(id);
    const input = document.getElementById('leave-employee');
    const hidden = document.getElementById('leave-employee-id');
    if (e && input) input.value = e.name;
    if (hidden) hidden.value = id;
    hideLeaveEmployeeSuggestions();
  }

  // Điều hướng bằng bàn phím: ↑↓ di chuyển, Enter chọn, Esc đóng
  function handleLeaveEmployeeKeydown(evt) {
    const box = document.getElementById('leave-employee-suggest');
    if (!box || box.style.display === 'none') return;
    const items = box.querySelectorAll ? Array.from(box.querySelectorAll('.hr-combobox-item')) : [];
    if (!items.length) return;
    let activeIdx = items.findIndex(it => it.classList && it.classList.contains('active'));
    if (evt.key === 'ArrowDown' || evt.key === 'ArrowUp') {
      evt.preventDefault();
      const delta = evt.key === 'ArrowDown' ? 1 : -1;
      activeIdx = (activeIdx + delta + items.length) % items.length;
      items.forEach((it, i) => it.classList && it.classList.toggle('active', i === activeIdx));
      if (items[activeIdx] && items[activeIdx].scrollIntoView) items[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (evt.key === 'Enter') {
      evt.preventDefault();
      const target = items[activeIdx >= 0 ? activeIdx : 0];
      if (target) pickLeaveEmployee(target.getAttribute('data-emp-id'));
    } else if (evt.key === 'Escape') {
      hideLeaveEmployeeSuggestions();
    }
  }

  // ─── 2) XIN NGHỈ PHÉP ────────────────────────────────────────────
  // Gom đơn theo NGÀY (ngày bắt đầu nghỉ, mới nhất trước) giống Bảng tăng ca:
  // mỗi ngày 1 card gọn (chip trạng thái + tổng đơn/ngày nghỉ + nút Xem/Ẩn).
  const hrLeaveExpandedDates = new Set();
  function toggleHrLeaveDateDetails(date) {
    const key = String(date || '');
    if (!key) return false;
    if (hrLeaveExpandedDates.has(key)) hrLeaveExpandedDates.delete(key);
    else hrLeaveExpandedDates.add(key);
    renderHrLeavesTable();
    return true;
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      const t = e && e.target;
      if (!t || typeof t.closest !== 'function') return;
      const btn = t.closest('[data-hr-leave-toggle]');
      if (!btn) return;
      const date = btn.getAttribute('data-hr-leave-toggle');
      if (date) toggleHrLeaveDateDetails(decodeURIComponent(date));
    });
  }
  function hrLeaveActionsHtml(l, approver) {
    const st = l.status || 'pending';
    const actions = [];
    if (st === 'pending' && approver) {
      actions.push(`<button type="button" class="btn btn-success btn-sm" onclick="app.hrApproveLeave('${escapeHTML(l.id)}')" title="Duyệt Đồng ý"><i data-lucide="check"></i> Đồng Ý</button>`);
      actions.push(`<button type="button" class="btn btn-outline btn-sm" onclick="app.hrRejectLeave('${escapeHTML(l.id)}')" title="Không duyệt" style="color:var(--danger);"><i data-lucide="x"></i> Không Đồng Ý</button>`);
    }
    // IM LẶNG lúc render: dùng canEditTab('hr') thay vì requireEditPermission()
    // (trước đây render bảng đơn nghỉ bắn toast "không có quyền" MỖI lần
    // chuyển sang tab Nhân Sự — nguyên nhân chính của cảnh báo phiền toái).
    // Xóa đơn: chỉ ban lãnh đạo (Admin & Ban Quản Lý) — editor chỉ tạo đơn mới
    if (approver) {
      actions.push(`<button type="button" class="btn btn-outline btn-icon btn-sm" onclick="app.hrDeleteLeave('${escapeHTML(l.id)}')" title="Xóa đơn" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>`);
    }
    return actions.join('');
  }
  function hrLeaveCompactRowHtml(l, approver) {
    const st = l.status || 'pending';
    const stCls = st === 'approved' ? 'ok' : (st === 'rejected' ? 'off' : 'warn');
    const actions = hrLeaveActionsHtml(l, approver);
    return `<div class="hr-leave-detail-row">
      <div class="hr-leave-detail-main">
        <strong>${escapeHTML(hrEmpName(l.employeeId))}</strong>
        <span class="hr-leave-detail-dept">${escapeHTML(hrEmpDept(l.employeeId))}</span>
        <span class="hr-leave-detail-meta">${escapeHTML(l.type || 'Nghỉ phép')} · ${escapeHTML(fmtDateDMY(l.from))} → ${escapeHTML(fmtDateDMY(l.to))} · ${escapeHTML(leaveDurationLabel(l))}</span>
        ${l.reason ? `<span class="hr-leave-detail-reason" title="${escapeHTML(l.reason)}">${escapeHTML(l.reason)}</span>` : ''}
      </div>
      <div class="hr-leave-detail-status">
        <span class="hr-chip ${stCls}">${escapeHTML(LEAVE_STATUS[st] || st)}</span>
        ${l.approvedBy ? `<span class="hr-leave-detail-by">bởi ${escapeHTML(l.approvedBy)}</span>` : ''}
      </div>
      <div class="hr-leave-detail-actions">${actions}</div>
    </div>`;
  }
  // ─── LỊCH THÁNG NGHỈ PHÉP (17/12/2026) ───────────────────────────
  // Thay danh sách gom theo ngày bằng lịch tháng: tuần ISO + âm lịch (desktop),
  // KPI tháng + tổng, bấm ngày mở popup chi tiết đơn (duyệt/từ chối/xóa).
  let hrLeaveCalMonth = '';      // 'YYYY-MM' đang xem
  let hrLeaveCalOpenDate = '';   // 'YYYY-MM-DD' popup đang mở
  function hrLeaveCalPad2(n) { return String(n).padStart(2, '0'); }
  function hrLeaveCalTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${hrLeaveCalPad2(d.getMonth() + 1)}-${hrLeaveCalPad2(d.getDate())}`;
  }
  function hrLeaveCalDaysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function hrLeaveCalDays(l) {
    const n = Number(l && l.days);
    return (n > 0) ? n : leaveDaysCount(l && l.from, l && l.to);
  }
  function hrLeaveCalDayPortion(l, dateISO) {
    const total = hrLeaveCalDays(l);
    const span = leaveDaysCount(l && l.from, l && l.to);
    if (!(span > 1)) return total;
    return total / span;
  }
  function hrLeaveCalOverlapDays(l, y, m) {
    if (!l || !l.from || !l.to) return 0;
    const start = `${y}-${hrLeaveCalPad2(m + 1)}-01`;
    const end = `${y}-${hrLeaveCalPad2(m + 1)}-${hrLeaveCalPad2(hrLeaveCalDaysInMonth(y, m))}`;
    const a = String(l.from) > start ? String(l.from) : start;
    const b = String(l.to) < end ? String(l.to) : end;
    if (!a || !b || b < a) return 0;
    return Math.round((new Date(b) - new Date(a)) / 86400000) + 1;
  }
  function hrLeaveCalMonthDays(ym) {
    const mt = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
    if (!mt) return 0;
    const y = Number(mt[1]);
    const m = Number(mt[2]) - 1;
    return (state.hrLeaves || []).reduce((sum, l) => {
      const ov = hrLeaveCalOverlapDays(l, y, m);
      if (!ov) return sum;
      const span = leaveDaysCount(l.from, l.to);
      const total = hrLeaveCalDays(l);
      return sum + (span > 1 ? (total / span) * ov : total);
    }, 0);
  }
  function hrLeaveCalFmtDays(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return String(v);
  }
  function hrLeaveCalEnsureMonth() {
    if (/^\d{4}-\d{2}$/.test(String(hrLeaveCalMonth || ''))) return hrLeaveCalMonth;
    const leaves = state.hrLeaves || [];
    const todayYm = hrLeaveCalTodayISO().slice(0, 7);
    const hasIn = leaves.some(l => l && String(l.from || '').slice(0, 7) === todayYm);
    if (hasIn || !leaves.length) { hrLeaveCalMonth = todayYm; return hrLeaveCalMonth; }
    const months = leaves.map(l => String(l && l.from || '').slice(0, 7)).filter(Boolean).sort();
    hrLeaveCalMonth = months[months.length - 1] || todayYm;
    return hrLeaveCalMonth;
  }
  function hrLeaveCalState() {
    return { month: hrLeaveCalEnsureMonth(), openDate: hrLeaveCalOpenDate };
  }
  function hrLeaveCalSetMonth(ym) {
    if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return false;
    hrLeaveCalMonth = String(ym);
    renderHrLeavesTable();
    return true;
  }
  function hrLeaveCalShiftMonth(delta) {
    const ym = hrLeaveCalEnsureMonth();
    const parts = ym.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1 + (Number(delta) || 0), 1);
    hrLeaveCalMonth = `${d.getFullYear()}-${hrLeaveCalPad2(d.getMonth() + 1)}`;
    renderHrLeavesTable();
    return hrLeaveCalMonth;
  }
  function hrLeaveCalGoToday() {
    hrLeaveCalMonth = hrLeaveCalTodayISO().slice(0, 7);
    renderHrLeavesTable();
    return hrLeaveCalMonth;
  }
  function hrLeaveCalCells(y, m) {
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7; // Thứ 2 = 0
    const daysInMonth = hrLeaveCalDaysInMonth(y, m);
    const prevDays = hrLeaveCalDaysInMonth(y, m - 1);
    const cells = [];
    for (let i = offset; i > 0; i--) {
      const d = prevDays - i + 1;
      const pd = new Date(y, m - 1, d);
      cells.push({ y: pd.getFullYear(), m: pd.getMonth(), d, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) cells.push({ y, m, d, inMonth: true });
    let nd = 1;
    while (cells.length % 7 !== 0) {
      const nx = new Date(y, m + 1, nd);
      cells.push({ y: nx.getFullYear(), m: nx.getMonth(), d: nd, inMonth: false });
      nd++;
    }
    return cells;
  }
  function hrLeaveCalLeavesOn(dateISO) {
    return (state.hrLeaves || []).filter(l => l && l.from && l.to
      && String(l.from) <= dateISO && dateISO <= String(l.to));
  }
  function hrLeaveCalDotsHtml(rows) {
    const counts = { pending: 0, approved: 0, rejected: 0 };
    rows.forEach(l => {
      const st = l.status || 'pending';
      if (Object.prototype.hasOwnProperty.call(counts, st)) counts[st]++;
    });
    const labels = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Không đồng ý' };
    const dots = ['pending', 'approved', 'rejected']
      .filter(st => counts[st] > 0)
      .map(st => `<span class="hr-lcal-dot is-${st}" title="${labels[st]}: ${counts[st]}"></span>`)
      .join('');
    return dots ? `<span class="hr-lcal-dots">${dots}</span>` : '';
  }
  function hrLeaveCalDayHtml(dateISO, dayNum, inMonth, y, m) {
    const rows = hrLeaveCalLeavesOn(dateISO);
    const dow = new Date(y, m, dayNum).getDay();
    const isToday = dateISO === hrLeaveCalTodayISO();
    const cls = ['hr-lcal-day'];
    if (!inMonth) cls.push('is-out');
    if (dow === 0) cls.push('is-sun');
    else if (dow === 6) cls.push('is-sat');
    if (isToday) cls.push('is-today');
    if (rows.length) cls.push('has-leave');
    let lun = null;
    try { lun = convertSolar2Lunar(dayNum, m + 1, y); } catch (e) { lun = null; }
    const lunHtml = lun
      ? `<span class="hr-lcal-lunar" title="Âm lịch ${lun.day}/${lun.month}${lun.leap ? ' nhuận' : ''}">${lun.day}${lun.day === 1 ? '/' + lun.month : ''}</span>`
      : '';
    const totalDays = rows.reduce((s, l) => s + hrLeaveCalDayPortion(l, dateISO), 0);
    const summary = rows.length
      ? `<span class="hr-lcal-sum">${rows.length} đơn - ${escapeHTML(hrLeaveCalFmtDays(totalDays))} Công</span>`
      : '';
    const pendingCount = rows.filter(l => (l.status || 'pending') === 'pending').length;
    const pendingBadge = pendingCount > 0
      ? `<span class="hr-lcal-pbadge" title="Chờ duyệt: ${pendingCount}" aria-label="Chờ duyệt: ${pendingCount}">${pendingCount}</span>`
      : '';
    const todayTag = isToday ? '<span class="hr-lcal-today-tag">Hôm nay</span>' : '';
    const title = `${fmtDateDMY(dateISO)}${lun ? ` · ÂL ${lun.day}/${lun.month}${lun.leap ? ' nhuận' : ''}` : ''}${rows.length ? ` — ${rows.length} đơn` : ''}${isToday ? ' · Hôm nay' : ''}`;
    return `<button type="button" class="${cls.join(' ')}" data-hr-leave-day="${dateISO}" title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}">
      <span class="hr-lcal-drow"><span class="hr-lcal-d">${dayNum}</span>${pendingBadge}</span>
      ${lunHtml}
      ${todayTag}
      ${summary}
      ${hrLeaveCalDotsHtml(rows)}
    </button>`;
  }
  function hrLeaveCalMonthCardsHtml(leaves, currentYm) {
    const counts = new Map();
    leaves.forEach(l => {
      const ym = String(l && l.from || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      counts.set(ym, (counts.get(ym) || 0) + 1);
    });
    if (!counts.has(currentYm)) counts.set(currentYm, 0);
    const keys = [...counts.keys()].sort((a, b) => b.localeCompare(a)).slice(0, 12);
    if (!keys.includes(currentYm)) keys.unshift(currentYm);
    return keys.map(ym => {
      const parts = ym.split('-').map(Number);
      const on = ym === currentYm;
      const days = hrLeaveCalMonthDays(ym);
      return `<button type="button" class="hr-lcal-mchip${on ? ' is-active' : ''}" data-hr-leave-month="${ym}" aria-pressed="${on ? 'true' : 'false'}">
        <span class="hr-lcal-mchip-t">Tháng ${parts[1]}/${parts[0]}</span>
        <span class="hr-lcal-mchip-v">${escapeHTML(hrLeaveCalFmtDays(days))} công nghỉ</span>
        <span class="hr-lcal-mchip-c">${counts.get(ym) || 0} đơn</span>
      </button>`;
    }).join('');
  }
  function hrLeaveCalEnsureModal() {
    if (typeof document === 'undefined' || !document.body) return null;
    let ov = document.getElementById('hr-leave-day-modal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'hr-leave-day-modal';
      ov.className = 'hr-lcal-modal-overlay';
      ov.setAttribute('aria-hidden', 'true');
      ov.innerHTML = `<div class="hr-lcal-modal glass-modal" role="dialog" aria-modal="true" aria-labelledby="hr-leave-day-modal-title">
        <div class="hr-lcal-modal-head">
          <h4 id="hr-leave-day-modal-title"></h4>
          <button type="button" class="modal-close-btn" data-hr-leave-day-close="1" title="Đóng (Esc)" aria-label="Đóng"><i data-lucide="x"></i></button>
        </div>
        <div class="hr-lcal-modal-body" id="hr-leave-day-modal-body"></div>
      </div>`;
    }
    // Portal ra document.body: tránh bị kẹt trong container có overflow/transform
    // (vd. #hr-leave-group-view nằm trong modal chi tiết nhân sự).
    if (ov.parentNode !== document.body) document.body.appendChild(ov);
    return ov;
  }
  function hrLeaveCalRenderModal() {
    if (!hrLeaveCalOpenDate || typeof document === 'undefined') return;
    const ov = document.getElementById('hr-leave-day-modal');
    if (!ov) return;
    const dateISO = hrLeaveCalOpenDate;
    const parts = dateISO.split('-').map(Number);
    const y = parts[0], m = parts[1], d = parts[2];
    let lun = null;
    try { lun = convertSolar2Lunar(d, m, y); } catch (e) { lun = null; }
    const dowNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const dow = new Date(y, m - 1, d).getDay();
    const titleEl = document.getElementById('hr-leave-day-modal-title');
    if (titleEl) {
      titleEl.textContent = `${dowNames[dow]}, ${hrLeaveCalPad2(d)}/${hrLeaveCalPad2(m)}/${y}`
        + (lun ? ` · ÂL ${lun.day}/${lun.month}${lun.leap ? ' nhuận' : ''}` : '');
    }
    const bodyEl = document.getElementById('hr-leave-day-modal-body');
    if (!bodyEl) return;
    const rows = hrLeaveCalLeavesOn(dateISO);
    if (!rows.length) {
      bodyEl.innerHTML = '<p class="hr-lcal-modal-empty">Không có đơn nghỉ phép trong ngày này.</p>';
      return;
    }
    const approver = canArea('ap.leave', 'approve');
    bodyEl.innerHTML = `<div class="hr-lcal-modal-list">${rows.map(l => hrLeaveCompactRowHtml(l, approver)).join('')}</div>`;
  }
  function hrLeaveCalOpenDay(dateISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return false;
    hrLeaveCalOpenDate = String(dateISO);
    const ov = hrLeaveCalEnsureModal();
    if (!ov) return false;
    hrLeaveCalRenderModal();
    if (ov.classList) ov.classList.add('show');
    try { ov.setAttribute('aria-hidden', 'false'); } catch (e) {}
    hrScheduleIcons();
    return true;
  }
  function hrLeaveCalCloseDay() {
    hrLeaveCalOpenDate = '';
    const ov = typeof document !== 'undefined' ? document.getElementById('hr-leave-day-modal') : null;
    if (ov) {
      if (ov.classList) ov.classList.remove('show');
      try { ov.setAttribute('aria-hidden', 'true'); } catch (e) {}
    }
    return true;
  }
  function hrLeaveCalRefreshModal() {
    if (hrLeaveCalOpenDate) hrLeaveCalRenderModal();
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      const t = e && e.target;
      if (!t || typeof t.closest !== 'function') return;
      if (t.closest('[data-hr-leave-day-close]')) { hrLeaveCalCloseDay(); return; }
      const dayBtn = t.closest('[data-hr-leave-day]');
      if (dayBtn) { hrLeaveCalOpenDay(dayBtn.getAttribute('data-hr-leave-day')); return; }
      const monthBtn = t.closest('[data-hr-leave-month]');
      if (monthBtn) { hrLeaveCalSetMonth(monthBtn.getAttribute('data-hr-leave-month')); return; }
      const shiftBtn = t.closest('[data-hr-leave-month-shift]');
      if (shiftBtn) { hrLeaveCalShiftMonth(Number(shiftBtn.getAttribute('data-hr-leave-month-shift')) || 0); return; }
      if (t.closest('[data-hr-leave-month-today]')) { hrLeaveCalGoToday(); return; }
      if (t.id === 'hr-leave-day-modal') { hrLeaveCalCloseDay(); }
    });
    document.addEventListener('change', (e) => {
      const t = e && e.target;
      if (!t || t.id !== 'hr-leave-cal-month-input') return;
      if (t.value) hrLeaveCalSetMonth(t.value);
    });
    document.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && hrLeaveCalOpenDate) hrLeaveCalCloseDay();
    });
  }

  function renderHrLeavesTable() {
    const tbody = document.getElementById('hr-leaves-body');
    const host = document.getElementById('hr-leave-group-view');
    const leaves = state.hrLeaves || [];
    const countEl = document.getElementById('hr-leaves-count');
    if (countEl) {
      const pending = leaves.filter(l => (l.status || 'pending') === 'pending').length;
      countEl.textContent = `${leaves.length} đơn (${pending} chờ duyệt)`;
    }
    const sorted = [...leaves].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const approver = canArea('ap.leave', 'approve');
    if (tbody) {
      if (!leaves.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding:26px;color:var(--text-muted);">
          <i data-lucide="calendar-x" style="width:26px;height:26px;margin-bottom:6px;"></i>
          <p>Chưa có đơn xin nghỉ phép nào. Bấm "Xin Nghỉ Phép" để gửi đơn.</p></td></tr>`;
      } else {
        tbody.innerHTML = sorted.map(l => {
          const st = l.status || 'pending';
          const stCls = st === 'approved' ? 'ok' : (st === 'rejected' ? 'off' : 'warn');
          return `<tr>
            <td><strong>${escapeHTML(hrEmpName(l.employeeId))}</strong><br><span style="font-size:0.7rem;color:var(--text-muted);">${escapeHTML(hrEmpDept(l.employeeId))}</span></td>
            <td>${escapeHTML(l.type || 'Nghỉ phép')}</td>
            <td>${fmtDateDMY(l.from)}</td>
            <td>${fmtDateDMY(l.to)}</td>
            <td>${leaveDurationLabel(l)}</td>
            <td class="hr-notes" title="${escapeHTML(l.reason || '')}">${escapeHTML(l.reason || '—')}</td>
            <td><span class="hr-chip ${stCls}">${LEAVE_STATUS[st]}</span>${l.approvedBy ? `<br><span style="font-size:0.68rem;color:var(--text-muted);">bởi ${escapeHTML(l.approvedBy)}</span>` : ''}</td>
            <td class="text-right"><div style="display:flex;justify-content:flex-end;gap:4px;flex-wrap:wrap;">${hrLeaveActionsHtml(l, approver)}</div></td>
          </tr>`;
        }).join('');
      }
    }
    if (host) {
      if (!leaves.length) {
        host.innerHTML = '';
      } else {
        const ym = hrLeaveCalEnsureMonth();
        const parts = ym.split('-').map(Number);
        const y = parts[0];
        const mIdx = parts[1] - 1;
        const total = leaves.length;
        const pending = leaves.filter(l => (l.status || 'pending') === 'pending').length;
        const approved = leaves.filter(l => (l.status || 'pending') === 'approved').length;
        const monthDays = hrLeaveCalMonthDays(ym);
        const cells = hrLeaveCalCells(y, mIdx);
        let weeksHtml = '';
        for (let i = 0; i < cells.length; i += 7) {
          const week = cells.slice(i, i + 7);
          const ref = week.find(c => c.inMonth) || week[0];
          const wk = isoWeekOf(new Date(ref.y, ref.m, ref.d));
          weeksHtml += `<div class="hr-lcal-week">
            <div class="hr-lcal-wk" title="Tuần ISO ${wk}">${wk}</div>
            ${week.map(c => {
              const iso = `${c.y}-${hrLeaveCalPad2(c.m + 1)}-${hrLeaveCalPad2(c.d)}`;
              return hrLeaveCalDayHtml(iso, c.d, c.inMonth, c.y, c.m);
            }).join('')}
          </div>`;
        }
        const rejected = leaves.filter(l => (l.status || 'pending') === 'rejected').length;
        const approvePct = total ? Math.round((approved / total) * 100) : 0;
        host.innerHTML = `<div class="hr-lcal" data-month="${ym}">
          <div class="hr-lcal-main">
            <div class="hr-lcal-toolbar">
              <button type="button" class="btn btn-outline btn-sm hr-lcal-nav" data-hr-leave-month-shift="-1" title="Tháng trước" aria-label="Tháng trước"><i data-lucide="chevron-left"></i></button>
              <strong class="hr-lcal-title">Tháng ${parts[1]}/${y}</strong>
              <button type="button" class="btn btn-outline btn-sm hr-lcal-nav" data-hr-leave-month-shift="1" title="Tháng sau" aria-label="Tháng sau"><i data-lucide="chevron-right"></i></button>
              <button type="button" class="btn btn-outline btn-sm hr-lcal-today" data-hr-leave-month-today="1">Hôm nay</button>
              <input type="month" class="hr-lcal-month-input" id="hr-leave-cal-month-input" value="${ym}" aria-label="Chọn tháng">
            </div>
            <div class="hr-lcal-grid" role="grid" aria-label="Lịch nghỉ phép tháng ${parts[1]}/${y}">
              <div class="hr-lcal-head hr-lcal-wk">Tuần</div>
              ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d, idx) => `<div class="hr-lcal-head${idx === 6 ? ' is-sun' : ''}">${d}</div>`).join('')}
              ${weeksHtml}
            </div>
            <div class="hr-lcal-legend">
              <span><i class="hr-lcal-dot is-approved"></i> Đã duyệt</span>
              <span><i class="hr-lcal-dot is-pending"></i> Chờ duyệt</span>
              <span><i class="hr-lcal-dot is-rejected"></i> Không đồng ý</span>
              <span class="hr-lcal-legend-hint">Bấm vào ngày để xem chi tiết đơn</span>
            </div>
          </div>
          <aside class="hr-lcal-side">
            <div class="hr-lcal-kpis">
              <div class="hr-lcal-kpi"><span>Tổng đơn</span><strong>${total}</strong></div>
              <div class="hr-lcal-kpi is-warn"><span>Chờ duyệt</span><strong>${pending}</strong></div>
              <div class="hr-lcal-kpi is-ok"><span>Đã duyệt</span><strong>${approved}</strong></div>
              <div class="hr-lcal-kpi is-total"><span>Tổng công nghỉ tháng</span><strong>${escapeHTML(hrLeaveCalFmtDays(monthDays))}</strong></div>
            </div>
            <div class="hr-lcal-progress">
              <div class="hr-lcal-progress-head">
                <span>Tỷ lệ duyệt</span>
                <strong>${approvePct}%</strong>
              </div>
              <div class="hr-lcal-progress-track" role="progressbar" aria-valuenow="${approvePct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tỷ lệ duyệt đơn nghỉ phép">
                <span class="hr-lcal-progress-fill" style="width:${approvePct}%"></span>
              </div>
              <div class="hr-lcal-progress-meta">
                <span class="is-ok">${approved} đã duyệt</span>
                <span class="is-warn">${pending} chờ duyệt</span>
                <span class="is-off">${rejected} từ chối</span>
              </div>
            </div>
            <div class="hr-lcal-mchips" role="tablist" aria-label="Tháng có đơn nghỉ">${hrLeaveCalMonthCardsHtml(leaves, ym)}</div>
          </aside>
        </div>`;
      }
    }
    hrLeaveCalRefreshModal();
    hrScheduleIcons();
  }

  function openLeaveModal() {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-leave');
    const form = document.getElementById('leave-form');
    if (!modal || !form) return;
    form.reset();
    if (!(state.hrEmployees || []).length) {
      showToast('Chưa có nhân viên nào — thêm nhân viên trước khi xin nghỉ phép!', 'error');
      return;
    }
    const typeSel = document.getElementById('leave-type');
    if (typeSel) typeSel.innerHTML = LEAVE_TYPES.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('leave-from').value = today;
    document.getElementById('leave-to').value = today;
    // Thời gian nghỉ về mặc định "Cả ngày" (reset form đã trả select về mặc định)
    syncLeaveDurationUI();
    // Xóa nội dung ô tìm kiếm nhân viên + ẩn gợi ý
    const empInput = document.getElementById('leave-employee');
    if (empInput) empInput.value = '';
    const empHidden = document.getElementById('leave-employee-id');
    if (empHidden) empHidden.value = '';
    hideLeaveEmployeeSuggestions();
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeLeaveModal() {
    document.getElementById('modal-leave')?.classList.remove('show');
  }

  function handleLeaveSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    // Nhân viên: ưu tiên id đã chọn từ gợi ý; nếu gõ tay mà trùng khớp đúng 1 tên thì chấp nhận
    const empInput = (document.getElementById('leave-employee')?.value || '').trim();
    let employeeId = document.getElementById('leave-employee-id')?.value || '';
    if (!employeeId && empInput) {
      const exact = (state.hrEmployees || []).filter(x =>
        (x.status || 'active') !== 'quit' && x.name.toLowerCase() === empInput.toLowerCase());
      if (exact.length === 1) employeeId = exact[0].id;
    }
    if (!employeeId) { showToast('Vui lòng gõ tên và chọn nhân viên từ danh sách gợi ý!', 'error'); return; }
    const type = document.getElementById('leave-type').value;
    const from = document.getElementById('leave-from').value;
    let to = document.getElementById('leave-to').value;
    const reason = document.getElementById('leave-reason').value.trim();
    if (!employeeId) { showToast('Vui lòng chọn nhân viên!', 'error'); return; }
    if (!from || !to) { showToast('Vui lòng chọn ngày nghỉ (từ ngày → đến ngày)!', 'error'); return; }
    if (to < from) { showToast('"Đến ngày" không được trước "Từ ngày"!', 'error'); return; }

    // Thời gian nghỉ: Cả ngày / Nửa ngày (0.5) / Theo giờ (1 ngày làm = 8 giờ)
    const mode = document.getElementById('leave-duration')?.value || 'full';
    let days = leaveDaysCount(from, to);
    let hours = null;
    if (mode === 'half') {
      to = from;            // nửa ngày chỉ áp dụng TRONG MỘT ngày
      days = 0.5;
    } else if (mode === 'hours') {
      to = from;            // nghỉ theo giờ cũng trong 1 ngày
      hours = parseFloat((document.getElementById('leave-hours')?.value || '').replace(',', '.'));
      if (!hours || hours <= 0) { showToast('Vui lòng nhập số giờ nghỉ (VD: 4)!', 'error'); return; }
      if (hours > 12) { showToast('Số giờ nghỉ tối đa 12 giờ (1 ngày làm = 8 giờ).', 'error'); return; }
      days = Math.round((hours / LEAVE_WORK_HOURS_PER_DAY) * 100) / 100; // VD: 4 giờ = 0.5 ngày
    }

    state.hrLeaves.push({
      id: `leave-${Date.now()}`,
      employeeId, type, from, to,
      days,
      durationMode: mode,                    // 'full' | 'half' | 'hours'
      hours: (mode === 'hours') ? hours : null,
      reason,
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    saveHrData();
    closeLeaveModal();
    renderHrView();
    showToast(`Đã gửi đơn nghỉ ${leaveDurationText({ durationMode: mode, hours, days, from, to })} cho ${hrEmpName(employeeId)} — chờ ban lãnh đạo duyệt`, 'success');
  }


  // Ban lãnh đạo duyệt: Đồng ý / Không đồng ý (chỉ đơn đang chờ)
  function approveLeave(id) {
    if (!canArea('ap.leave', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý (ban lãnh đạo) mới được duyệt đơn nghỉ phép!', 'error');
      return;
    }
    const l = (state.hrLeaves || []).find(x => x.id === id);
    if (!l || (l.status || 'pending') !== 'pending') return;
    l.status = 'approved';
    l.approvedBy = state.currentUser?.fullname || state.currentUser?.email || 'Ban lãnh đạo';
    l.approvedAt = new Date().toISOString();
    l.updatedAt = l.approvedAt;
    saveHrData();
    renderHrView();
    showToast(`Đã ĐỒNG Ý đơn nghỉ của ${hrEmpName(l.employeeId)} (${leaveDurationText(l)})`, 'success');
  }

  function rejectLeave(id) {
    if (!canArea('ap.leave', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý (ban lãnh đạo) mới được duyệt đơn nghỉ phép!', 'error');
      return;
    }
    const l = (state.hrLeaves || []).find(x => x.id === id);
    if (!l || (l.status || 'pending') !== 'pending') return;
    l.status = 'rejected';
    l.approvedBy = state.currentUser?.fullname || state.currentUser?.email || 'Ban lãnh đạo';
    l.approvedAt = new Date().toISOString();
    l.updatedAt = l.approvedAt;
    saveHrData();
    renderHrView();
    showToast(`Đã KHÔNG ĐỒNG Ý đơn nghỉ của ${hrEmpName(l.employeeId)}`, 'info');
  }


  function deleteLeave(id) {
    // Chỉ Admin & Ban Quản Lý được xóa đơn nghỉ — editor chỉ được TẠO đơn mới
    if (!canArea('ap.leave', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được xóa đơn nghỉ phép!', 'error');
      return;
    }
    trackDeleted('hrLeaves', id);
    state.hrLeaves = (state.hrLeaves || []).filter(l => l.id !== id);
    saveHrData();
    renderHrView();
    showToast('Đã xóa đơn nghỉ phép', 'info');
  }

  // ─── 3) THỐNG KÊ NGHỈ PHÉP + TOP NGHỈ ────────────────────────────
  // Chỉ tính đơn ĐÃ ĐƯỢC DUYỆT (Đồng ý) — thống kê theo từng nhân viên,
  // sắp xếp giảm dần theo số ngày nghỉ = bảng xếp hạng (TOP).
  function computeLeaveStats() {
    const stats = {}; // employeeId -> { name, dept, times, days }
    (state.hrLeaves || []).forEach(l => {
      if ((l.status || 'pending') !== 'approved') return;
      if (!stats[l.employeeId]) {
        stats[l.employeeId] = { name: hrEmpName(l.employeeId), dept: hrEmpDept(l.employeeId), times: 0, days: 0 };
      }
      stats[l.employeeId].times += 1;
      stats[l.employeeId].days += (l.days || leaveDaysCount(l.from, l.to));
    });
    return Object.values(stats).sort((a, b) => b.days - a.days);
  }

  function renderHrLeaveStats() {
    const stats = computeLeaveStats();
    const approved = stats.reduce((s, x) => s + x.times, 0);
    const totalDays = stats.reduce((s, x) => s + x.days, 0);
    const pending = (state.hrLeaves || []).filter(l => (l.status || 'pending') === 'pending').length;

    const chipsEl = document.getElementById('hr-leave-stat-chips');
    if (chipsEl) {
      chipsEl.innerHTML = `
        <span class="hr-stat-chip"><i data-lucide="calendar-x"></i> Đã duyệt: <strong>${approved} đơn</strong></span>
        <span class="hr-stat-chip"><i data-lucide="clock"></i> Chờ duyệt: <strong>${pending} đơn</strong></span>
        <span class="hr-stat-chip"><i data-lucide="hourglass"></i> Tổng ngày nghỉ: <strong>${totalDays} ngày</strong></span>`;
    }

    const tbody = document.getElementById('hr-leave-stats-body');
    if (!tbody) return;
    if (!stats.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="padding:22px;color:var(--text-muted);">Chưa có đơn nghỉ nào được duyệt.</td></tr>`;
      return;
    }
    const medals = ['🥇', '🥈', '🥉'];
    tbody.innerHTML = stats.map((s, i) => `<tr>
        <td><strong>${medals[i] || '#' + (i + 1)}</strong></td>
        <td><strong>${escapeHTML(s.name)}</strong></td>
        <td>${escapeHTML(s.dept)}</td>
        <td>${s.times} lần</td>
        <td><strong>${s.days}</strong> ngày</td>
      </tr>`).join('');
  }
  // Đơn nghỉ ĐÃ DUYỆT phủ đúng ngày của nhân viên (nếu có)
  function approvedLeaveOn(employeeId, date) {
    const list = hrLeavesOfMap().get(employeeId) || [];
    return list.find(l => (l.status || 'pending') === 'approved'
      && String(l.from) <= date && date <= String(l.to)) || null;
  }
  // Đơn nghỉ CHỜ DUYỆT phủ ngày (chỉ để gợi ý trên bảng chấm công)
  function pendingLeaveOn(employeeId, date) {
    const list = hrLeavesOfMap().get(employeeId) || [];
    return list.find(l => (l.status || 'pending') === 'pending'
      && String(l.from) <= date && date <= String(l.to)) || null;
  }

  return { canApproveLeave, hrLeavesOfMap, leaveDaysCount, leaveDurationText, leaveDurationLabel, syncLeaveDurationUI, leaveEmployeeSuggestions, renderLeaveEmployeeSuggestions, hideLeaveEmployeeSuggestions, pickLeaveEmployee, handleLeaveEmployeeKeydown, toggleHrLeaveDateDetails, hrLeaveActionsHtml, hrLeaveCompactRowHtml, hrLeaveCalPad2, hrLeaveCalTodayISO, hrLeaveCalDaysInMonth, hrLeaveCalDays, hrLeaveCalDayPortion, hrLeaveCalOverlapDays, hrLeaveCalMonthDays, hrLeaveCalFmtDays, hrLeaveCalEnsureMonth, hrLeaveCalState, hrLeaveCalSetMonth, hrLeaveCalShiftMonth, hrLeaveCalGoToday, hrLeaveCalCells, hrLeaveCalLeavesOn, hrLeaveCalDotsHtml, hrLeaveCalDayHtml, hrLeaveCalMonthCardsHtml, hrLeaveCalEnsureModal, hrLeaveCalRenderModal, hrLeaveCalOpenDay, hrLeaveCalCloseDay, hrLeaveCalRefreshModal, renderHrLeavesTable, openLeaveModal, closeLeaveModal, handleLeaveSubmit, approveLeave, rejectLeave, deleteLeave, computeLeaveStats, renderHrLeaveStats, approvedLeaveOn, pendingLeaveOn, LEAVE_TYPES, LEAVE_STATUS, LEAVE_WORK_HOURS_PER_DAY, hrLeaveExpandedDates, hrLeaveCalMonth, hrLeaveCalOpenDate };
}
