// tests/hr-leave-calendar.test.mjs — LỊCH THÁNG NGHỈ PHÉP + LỊCH THÁNG TĂNG CA (17/12/2026)
'use strict';
import fs from 'node:fs';

function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { if (c && c.id) els.set(c.id, c); return c; },
    removeChild(c) { return c; },
    remove(){}, _attrs: {},
    setAttribute(k, v) { el._attrs[k] = String(v); },
    removeAttribute(k) { delete el._attrs[k]; },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(el._attrs, k) ? el._attrs[k] : null; },
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop(){} }), createRadialGradient: () => ({ addColorStop(){} }), drawImage(){} }),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    reset(){}, focus(){}, click(){}, animate(){ return { cancel(){} }; }
  };
  return el;
}
const els = new Map();
global.document = {
  body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  activeElement: null, readyState: 'complete', visibilityState: 'visible',
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  createElement: () => makeEl(), createTextNode: (t) => ({ textContent: t }),
  querySelector: () => makeEl(), querySelectorAll: () => [],
  addEventListener(){}, removeEventListener(){}, escapeCSS: (s) => s
};
global.location = { href: 'http://localhost:8080/', origin: 'http://localhost:8080', pathname: '/', search: '', hash: '', reload(){} };
global.history = { replaceState(){}, pushState(){}, back(){}, state: null };
Object.defineProperty(global, 'navigator', { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
global.matchMedia = () => ({ matches: false, media: '', addListener(){}, removeListener(){}, addEventListener(){} });
const storeBacking = new Map();
global.localStorage = {
  getItem: (k) => (storeBacking.has(k) ? storeBacking.get(k) : null),
  setItem: (k, v) => { storeBacking.set(k, String(v)); },
  removeItem: (k) => { storeBacking.delete(k); },
  clear: () => storeBacking.clear(),
  key: (i) => [...storeBacking.keys()][i] ?? null,
  get length() { return storeBacking.size; }
};
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.dispatchEvent = () => true;
global.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
global.cancelAnimationFrame = clearTimeout;
global.window = global; global.self = global;
global.alert = () => {}; global.confirm = () => true; global.prompt = () => '';
global.lucide = { createIcons(){} };
global.Chart = class {
  constructor(ctx, cfg) { this.ctx = ctx; this.config = cfg; this.data = (cfg && cfg.data) || { labels: [], datasets: [] }; }
  update(){} resize(){} destroy(){} render(){} reset(){} getDatasetMeta(){ return { data: [] }; }
};
Chart.register = () => {};
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};
global.XLSX = {
  utils: { book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}), json_to_sheet: () => ({}), book_append_sheet(){}, encode_cell: () => 'A1', decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }) },
  writeFile(){}, write: () => new ArrayBuffer(8)
};
global.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
global.Image = class { set src(_) {} addEventListener(){} };
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.error('FAIL ' + name); }
}

const { state } = await import('../js/state.js');
const hr = await import('../js/hr.js');

state.currentUser = { username: 'admin', role: 'admin', editTabs: ['hr'], allowAdvanced: true };
state.hrEmployees = [
  { id: 'empA', code: 'NV001', name: 'Nguyễn Văn A', department: 'Xưởng 1', status: 'active', skills: [] },
  { id: 'empB', code: 'NV002', name: 'Trần Thị B', department: 'Xưởng 2', status: 'active', skills: [] }
];
state.hrPositions = [];
state.hrPositionNeeds = [];
state.hrAttendance = []; state.hrCheckins = []; state.hrAssignments = [];
state.hrShifts = []; state.hrRecruitment = []; state.hrCiAcks = []; state.hrWorkCalendar = {};
state.hrLeaves = [
  { id: 'lv1', employeeId: 'empA', type: 'Nghỉ phép', from: '2026-12-10', to: '2026-12-11', days: 2, reason: 'Việc nhà', status: 'approved' },
  { id: 'lv2', employeeId: 'empB', type: 'Ốm', from: '2026-12-10', to: '2026-12-10', days: 0.5, reason: 'Khám bệnh', status: 'pending' },
  { id: 'lv3', employeeId: 'empA', type: 'Nghỉ phép', from: '2026-11-20', to: '2026-11-20', days: 1, reason: '', status: 'rejected' }
];
state.hrOvertimes = [
  { id: 'ot1', employeeId: 'empA', date: '2026-12-10', start: '17:00', end: '19:00', plannedMin: 120, reason: 'Gấp hàng', status: 'pending', createdBy: { uid: 'u1' } }
];

// ─── A. LỊCH NGHỈ PHÉP ──────────────────────────────────────────
check('A1. hrLeaveCalSetMonth hợp lệ', hr.hrLeaveCalSetMonth('2026-12') === true && hr.hrLeaveCalState().month === '2026-12');
check('A2. hrLeaveCalSetMonth sai định dạng → false', hr.hrLeaveCalSetMonth('12/2026') === false);
const host = document.getElementById('hr-leave-group-view');
const html = host.innerHTML;
check('A3. render ra lịch tháng + toolbar tháng', html.includes('class="hr-lcal"') && html.includes('Tháng 12/2026')
  && html.includes('data-hr-leave-month-shift="-1"') && html.includes('data-hr-leave-month-shift="1"')
  && html.includes('data-hr-leave-month-today="1"'));
check('A4. KPI tổng + tháng', html.includes('Tổng đơn') && html.includes('Chờ duyệt') && html.includes('Đã duyệt')
  && html.includes('Tổng công nghỉ tháng'));
check('A5. thẻ tháng có số công nghỉ + tháng đang xem highlight', html.includes('data-hr-leave-month="2026-12"')
  && html.includes('data-hr-leave-month="2026-11"')
  && /class="hr-lcal-mchip is-active"[^>]*data-hr-leave-month="2026-12"|data-hr-leave-month="2026-12"[^>]*/.test(html)
  && html.includes('công nghỉ'));
check('A6. ô ngày có tóm tắt "x đơn - y Công" + chấm trạng thái + âm lịch',
  html.includes('data-hr-leave-day="2026-12-10"')
  && html.includes('2 đơn - 1.5 Công')
  && html.includes('hr-lcal-dot is-pending') && html.includes('hr-lcal-dot is-approved')
  && html.includes('hr-lcal-lunar'));
check('A7. có cột tuần ISO', html.includes('hr-lcal-wk') && html.includes('Tuần ISO'));
check('A8. ngày ngoài tháng mờ + cuối tuần + hôm nay có class',
  html.includes('is-out') && html.includes('is-sun') && html.includes('is-sat'));
check('A9. Tổng công nghỉ tháng 12 = 2.5 (2 + 0.5)', Math.abs(hr.hrLeaveCalMonthDays('2026-12') - 2.5) < 1e-9);
check('A10. Tổng công nghỉ tháng 11 = 1', Math.abs(hr.hrLeaveCalMonthDays('2026-11') - 1) < 1e-9);
check('A11. chuyển tháng bằng shift', hr.hrLeaveCalShiftMonth(-1) === '2026-11' && hr.hrLeaveCalState().month === '2026-11');
check('A12. render lại theo tháng 11', document.getElementById('hr-leave-group-view').innerHTML.includes('data-month="2026-11"'));
check('A13. Hôm nay quay về tháng hiện tại', /^\d{4}-\d{2}$/.test(hr.hrLeaveCalGoToday()) && hr.hrLeaveCalState().month === hr.hrLeaveCalGoToday());
hr.hrLeaveCalSetMonth('2026-12');
check('A14. mở popup ngày hợp lệ', hr.hrLeaveCalOpenDay('2026-12-10') === true && hr.hrLeaveCalState().openDate === '2026-12-10');
check('A15. đóng popup', hr.hrLeaveCalCloseDay() === true && hr.hrLeaveCalState().openDate === '');
check('A16. mở popup ngày sai → false', hr.hrLeaveCalOpenDay('10/12/2026') === false);

// ─── B. LỊCH TĂNG CA (TOGGLE) ───────────────────────────────────
hr.renderHrOvertimesTable();
const listHtml = document.getElementById('hr-ot-group-view').innerHTML;
check('B1. mặc định vẫn là DANH SÁCH (không phá logic cũ)', hr.hrOvertimeCalState().view === 'list'
  && listHtml.includes('hr-overtime-date-card'));
check('B2. chuyển sang Lịch tháng', hr.hrOvertimeSetView('calendar') === 'calendar'
  && hr.hrOvertimeCalState().view === 'calendar');
hr.hrOvertimeCalSetMonth('2026-12');
const calHtml = document.getElementById('hr-ot-group-view').innerHTML;
check('B3. lịch tăng ca có ô ngày + tổng giờ', calHtml.includes('hr-ot-cal')
  && calHtml.includes('data-hr-ot-cal-day="2026-12-10"')
  && calHtml.includes('1 đơn - 2h'));
check('B4. lịch tăng ca có KPI + chuyển tháng', calHtml.includes('Đơn trong tháng')
  && calHtml.includes('TC dự kiến tháng') && calHtml.includes('data-hr-ot-cal-shift="-1"'));
check('B5. mở/đóng popup ngày tăng ca', hr.hrOvertimeCalOpenDay('2026-12-10') === true
  && hr.hrOvertimeCalState().openDate === '2026-12-10'
  && hr.hrOvertimeCalCloseDay() === true && hr.hrOvertimeCalState().openDate === '');
check('B6. quay lại danh sách', hr.hrOvertimeSetView('list') === 'list'
  && document.getElementById('hr-ot-group-view').innerHTML.includes('hr-overtime-date-card'));

// ─── C. MARKUP + CSS + WIRING ───────────────────────────────────
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const hrSrc = fs.readFileSync(new URL('../js/hr.js', import.meta.url), 'utf8')
  + '\n' + fs.readFileSync(new URL('../js/hr-leaves.js', import.meta.url), 'utf8');
check('C1. index có toggle Danh sách / Lịch tháng trong card tăng ca',
  idx.includes('data-hr-ot-view="list"') && idx.includes('data-hr-ot-view="calendar"')
  && idx.includes('Lịch tháng'));
check('C2. CSS lịch tháng: ẩn âm lịch dưới 900px, mobile bottom sheet, ẩn bảng khi xem lịch TC',
  /@media \(max-width: 899\.98px\)\s*\{\s*\.hr-lcal-lunar\s*\{\s*display:\s*none;\s*\}/.test(css)
  && css.includes('#hr-ot-card.hr-ot-calendar > .table-responsive')
  && /@media \(max-width: 640px\)[\s\S]{0,800}?\.hr-lcal-modal-overlay\s*\{\s*align-items:\s*flex-end;/.test(css));
check('C3. popup ngày dùng lại action duyệt/từ chối/xóa hiện có',
  hrSrc.includes('hrLeaveCompactRowHtml(l, approver)')
  && hrSrc.includes("app.hrApproveLeave(") && hrSrc.includes("app.hrRejectLeave(")
  && hrSrc.includes("app.hrDeleteLeave("));
check('C4. popup đóng bằng Esc + click ngoài + nút X',
  hrSrc.includes("e.key === 'Escape' && hrLeaveCalOpenDate") && hrSrc.includes("t.id === 'hr-leave-day-modal'")
  && hrSrc.includes('data-hr-leave-day-close'));
check('C5. popup nổi TRÊN modal (z-index > 10000) + portal ra body + fallback top/left/right/bottom',
  /\.hr-lcal-modal-overlay\s*\{[^}]*position:\s*fixed[^}]*top:\s*0[^}]*right:\s*0[^}]*bottom:\s*0[^}]*left:\s*0[^}]*z-index:\s*(1[0-9]{4}|[2-9][0-9]{4})/.test(css)
  && hrSrc.includes("ov.parentNode !== document.body") && hrSrc.includes('document.body.appendChild(ov)'));
check('C6. bố cục 2 cột 60/40 + nền khung vừa nội dung',
  /\.hr-lcal\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*3fr\)\s*minmax\(0,\s*2fr\)/.test(css)
  && css.includes('.hr-lcal-main') && css.includes('.hr-lcal-side')
  && css.includes('hr-lcal-progress-fill') && css.includes('hr-lcal-pbadge'));

console.log(`\nHR-LEAVE-CALENDAR: ${pass} PASS, ${fail} FAIL`);
if (fail > 0) process.exit(1);
