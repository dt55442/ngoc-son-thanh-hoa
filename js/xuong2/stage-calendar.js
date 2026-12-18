// js/xuong2/stage-calendar.js — HELPER DÙNG CHUNG cho các thẻ công đoạn Xưởng 2:
//   • Tính lịch tháng (tháng đang xem, nhãn, ô ngày T2→CN, xếp loại hiệu suất)
//   • Render lưới lịch tháng + số đếm "X lượt · Y ngày"
//   • Popup chi tiết ngày: mở/đóng, focus restore, focus trap, bảo toàn ô sự cố
import { escapeHTML, formatDateDDMMYY } from '../utils.js';
import { fmtRatio } from './core.js';

// ─── LỊCH THÁNG ────────────────────────────────────────────────
function x2CalMonthOf(dateVal) {
  const m = String(dateVal || '').slice(0, 7);
  return /^\d{4}-\d{2}$/.test(m) ? m : '';
}
function x2CalCurrentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function x2CalDefaultMonth(list) {
  const latest = (list && list[0] && x2CalMonthOf(list[0].date)) || '';
  return latest || x2CalCurrentMonth();
}
function x2CalMonthLabel(ym) {
  return `Tháng ${Number(ym.slice(5, 7))}/${ym.slice(0, 4)}`;
}
function x2CalShiftMonth(ym, delta) {
  const parts = String(ym || '').split('-').map(Number);
  const y = parts[0], m = parts[1];
  if (!y || !m) return x2CalCurrentMonth();
  const d = new Date(Date.UTC(y, m - 1 + (Number(delta) || 0), 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
// Danh sách ô của tháng: null = ô trống đầu tuần, còn lại { day, date, dow } (T2=0 … CN=6)
function x2CalMonthCells(month) {
  const ym = x2CalMonthOf(month);
  if (!ym) return [];
  const parts = ym.split('-').map(Number);
  const y = parts[0], m = parts[1];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // T2=0 … CN=6
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, date: `${ym}-${String(d).padStart(2, '0')}`, dow: (firstDow + d - 1) % 7 });
  }
  return cells;
}
function x2CalEffClass(eff) {
  if (eff == null) return '';
  return eff >= 100 ? 'is-high' : eff >= 70 ? 'is-mid' : 'is-low';
}

// ─── RENDER LƯỚI LỊCH THÁNG ────────────────────────────────────
// cfg = { containerId, countId, labelId, month, records, dateOf,
//         summaryOf(date, recs) → { sum, eff }, emptyText({ ym, year, month }),
//         dayAttr (mặc định data-x2-stage-day), clsPrefix (vd 'x2-blg' → x2-blg-cal-*),
//         initIcons, afterRender }
function renderStageMonthCalendar(cfg) {
  const o = cfg || {};
  const box = o.containerId ? document.getElementById(o.containerId) : null;
  if (!box) return null;
  const ym = x2CalMonthOf(o.month) || x2CalCurrentMonth();
  const dateOf = typeof o.dateOf === 'function' ? o.dateOf : (r => (r && r.date) || '');
  const list = Array.isArray(o.records) ? o.records : [];
  const groups = new Map();
  list.forEach(r => {
    const k = dateOf(r);
    if (!k) return;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  });
  const monthRecs = list.filter(r => String(dateOf(r) || '').startsWith(ym + '-'));
  const monthDays = new Set(monthRecs.map(dateOf)).size;
  const countEl = o.countId ? document.getElementById(o.countId) : null;
  if (countEl) countEl.textContent = `${monthRecs.length} lượt · ${monthDays} ngày`;
  const labelEl = o.labelId ? document.getElementById(o.labelId) : null;
  if (labelEl) labelEl.textContent = x2CalMonthLabel(ym);

  const cells = x2CalMonthCells(ym);
  const hasData = cells.some(c => c && groups.has(c.date));
  const prefix = o.clsPrefix || 'x2-stage';
  const dayAttr = o.dayAttr || 'data-x2-stage-day';
  const parts = ym.split('-').map(Number);
  const y = parts[0], m = parts[1];
  const done = () => {
    if (typeof o.initIcons === 'function') o.initIcons();
    if (typeof o.afterRender === 'function') o.afterRender();
  };
  if (!hasData) {
    const text = typeof o.emptyText === 'function'
      ? o.emptyText({ ym, year: y, month: m })
      : (o.emptyText || `Tháng ${m}/${y} chưa có dữ liệu.`);
    box.innerHTML = `<div class="x2-stage-cal-empty ${prefix}-cal-empty"><i data-lucide="calendar-x"></i> ${escapeHTML(text)}</div>`;
    done();
    return { ym, count: monthRecs.length, days: monthDays };
  }

  let html = '';
  for (const c of cells) {
    if (!c) {
      html += `<span class="x2-stage-cal-blank ${prefix}-cal-blank" aria-hidden="true"></span>`;
      continue;
    }
    const recs = groups.get(c.date);
    if (!recs || !recs.length) {
      html += `<button type="button" class="x2-stage-cal-day ${prefix}-cal-day is-empty" disabled aria-disabled="true"><span class="x2-stage-cal-dnum ${prefix}-cal-dnum">${c.day}</span></button>`;
      continue;
    }
    const s = (typeof o.summaryOf === 'function' ? o.summaryOf(c.date, recs) : null) || {};
    const effCls = x2CalEffClass(s.eff);
    const effLine = s.eff == null
      ? ''
      : `<span class="x2-stage-cal-eff ${prefix}-cal-eff ${effCls}">${fmtRatio(s.eff)}%</span>`;
    html += `<button type="button" class="x2-stage-cal-day ${prefix}-cal-day has-data" ${dayAttr}="${escapeHTML(c.date)}" title="Xem chi tiết ngày ${formatDateDDMMYY(c.date)}">
        <span class="x2-stage-cal-dnum ${prefix}-cal-dnum">${c.day}</span>
        ${effLine}
        <span class="x2-stage-cal-sum ${prefix}-cal-sum">${escapeHTML(s.sum || '')}</span>
      </button>`;
  }
  box.innerHTML = html;
  done();
  return { ym, count: monthRecs.length, days: monthDays };
}

// ─── POPUP CHI TIẾT NGÀY ───────────────────────────────────────
const stageDayModalStore = new Map(); // modalId → { date, returnFocus }

function stageDayModalIsOpen(modalId) {
  const modal = modalId ? document.getElementById(modalId) : null;
  return !!(modal && modal.classList && modal.classList.contains('show'));
}

// Ghi nhớ ô đang focus trong popup ngày (ô sự cố) để bảo toàn sau re-render
function stageDayModalCaptureFocus(bodyId) {
  const body = bodyId ? document.getElementById(bodyId) : null;
  const active = document.activeElement;
  if (!body || !active || active === document.body) return null;
  if (typeof body.contains === 'function' && !body.contains(active)) return null;
  if (active === body) return null;
  const info = { value: active.value, selectionStart: null, selectionEnd: null };
  if (typeof active.getAttribute === 'function') {
    info.incident = active.getAttribute('data-x2-incident');
    info.date = active.getAttribute('data-x2-incident-date');
  }
  try { info.selectionStart = active.selectionStart; info.selectionEnd = active.selectionEnd; } catch (_) {}
  return info;
}
function stageDayModalRestoreFocus(bodyId, info) {
  if (!info || !info.incident || !info.date) return;
  const body = bodyId ? document.getElementById(bodyId) : null;
  if (!body || typeof body.querySelector !== 'function') return;
  let el = null;
  try {
    el = body.querySelector(`input[data-x2-incident="${info.incident}"][data-x2-incident-date="${info.date}"]`);
  } catch (_) { el = null; }
  if (!el) return;
  if (info.value != null && el.value !== info.value) el.value = info.value;
  if (typeof el.focus === 'function') { try { el.focus(); } catch (_) {} }
  if (info.selectionStart != null && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(info.selectionStart, info.selectionEnd); } catch (_) {}
  }
}

// cfg = { modalId, bodyId, closeBtnId, titleId, titleText, date, dayAttr,
//         renderBody(date) → boolean, initIcons, returnFocus }
function stageDayModalOpen(cfg) {
  const o = cfg || {};
  if (!o.modalId) return false;
  const modal = document.getElementById(o.modalId);
  if (!modal) return false;
  let ret = o.returnFocus;
  if (ret === undefined) {
    ret = document.activeElement;
    if (!ret || ret === document.body) {
      ret = o.dayAttr ? (document.querySelector(`[${o.dayAttr}="${o.date}"]`) || null) : null;
    }
  }
  if (o.titleId && o.titleText != null) {
    const titleEl = document.getElementById(o.titleId);
    if (titleEl) titleEl.textContent = o.titleText;
  }
  if (typeof o.renderBody === 'function' && !o.renderBody(o.date)) return false;
  stageDayModalStore.set(o.modalId, { date: o.date || null, returnFocus: ret || null });
  modal.classList.add('show');
  if (typeof o.initIcons === 'function') o.initIcons();
  const closeBtn = o.closeBtnId ? document.getElementById(o.closeBtnId) : null;
  const card = modal.querySelector ? modal.querySelector('.modal-card') : null;
  const target = (closeBtn && typeof closeBtn.focus === 'function') ? closeBtn : card;
  if (target && typeof target.focus === 'function') {
    try { target.focus(); } catch (_) {}
  }
  return true;
}

// cfg = { modalId, returnFocus } — returnFocus: phần tử cần trả focus khi đóng
function stageDayModalClose(cfg) {
  const o = cfg || {};
  const modal = o.modalId ? document.getElementById(o.modalId) : null;
  const wasOpen = !!(modal && modal.classList && modal.classList.contains('show'));
  if (modal) modal.classList.remove('show');
  const saved = stageDayModalStore.get(o.modalId) || null;
  stageDayModalStore.delete(o.modalId);
  const ret = o.returnFocus !== undefined ? o.returnFocus : (saved && saved.returnFocus);
  if (wasOpen && ret && typeof ret.focus === 'function') {
    const stillInDom = (document.contains ? document.contains(ret) : true) && ret.isConnected !== false;
    if (stillInDom) { try { ret.focus(); } catch (_) {} }
  }
  return wasOpen;
}

function stageDayModalDateOf(modalId) {
  const saved = stageDayModalStore.get(modalId);
  return saved ? saved.date : null;
}

// Đồng bộ popup đang mở sau khi dữ liệu đổi; renderBody trả false → tự đóng
function stageDayModalRefresh(cfg) {
  const o = cfg || {};
  if (!stageDayModalIsOpen(o.modalId)) return false;
  const date = o.date || stageDayModalDateOf(o.modalId);
  if (!date) return false;
  const focusInfo = stageDayModalCaptureFocus(o.bodyId);
  if (typeof o.renderBody === 'function' && !o.renderBody(date)) {
    if (typeof o.closeFn === 'function') o.closeFn();
    return true;
  }
  if (typeof o.initIcons === 'function') o.initIcons();
  stageDayModalRestoreFocus(o.bodyId, focusInfo);
  return true;
}

// Giữ Tab trong phạm vi hộp thoại (focus trap đơn giản)
function stageDayModalTrapTab(modal, e) {
  if (!modal || !e || e.key !== 'Tab' || typeof modal.querySelectorAll !== 'function') return;
  const focusables = Array.from(modal.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
  )).filter(el => el && el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !modal.contains(active))) {
    e.preventDefault(); last.focus();
  } else if (!e.shiftKey && (active === last || !modal.contains(active))) {
    e.preventDefault(); first.focus();
  }
}

export {
  x2CalMonthOf,
  x2CalCurrentMonth,
  x2CalDefaultMonth,
  x2CalMonthLabel,
  x2CalShiftMonth,
  x2CalMonthCells,
  x2CalEffClass,
  renderStageMonthCalendar,
  stageDayModalIsOpen,
  stageDayModalCaptureFocus,
  stageDayModalRestoreFocus,
  stageDayModalOpen,
  stageDayModalClose,
  stageDayModalRefresh,
  stageDayModalTrapTab,
};
