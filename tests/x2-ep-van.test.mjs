// tests/x2-ep-van.test.mjs — Kiểm thử THẺ "ÉP VÁN" (launcher tab Công Đoạn) sau khi
// DỜI module Sản Lượng Ép Ván từ tab riêng vào thẻ:
//   • Tab Ép Ván đã bị XÓA (nav desktop + nav điện thoại + section press-view).
//   • Thẻ Ép Ván có 2 KHUNG: "Lượt Ép" (thẻ NGÀY: Ngày · Người ép tự động ·
//     Giờ HC/TC · Công suất m³/ngày [· m³/h + Hiệu suất khi có định mức] ·
//     Thành phẩm) và "Biểu Đồ" (biểu đồ thể tích ván ép theo ngày).
//   • Định mức công suất ép ván theo tháng (m³/h) + nối storage/cloud/history.
//   • Bảng "Bào Tinh ↔ Đã Ép" đã GỠ HẲN (30/09/2026 — không dùng đến).
'use strict';
import fs from 'node:fs';
import { readXuong2Source } from './helpers/xuong2-source.mjs';

// ─── Stubs môi trường (giống xuong2-bao-tinh.test.mjs) ───────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, attrs: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove(){},
    setAttribute(k, v){ el.attrs[k] = String(v); },
    removeAttribute(k){ delete el.attrs[k]; },
    getAttribute(k){ return Object.prototype.hasOwnProperty.call(el.attrs, k) ? el.attrs[k] : null; },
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
Object.defineProperty(global, "navigator", { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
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
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });
global.Image = class { set src(_) {} addEventListener(){} };
global.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}


const { state, STORAGE_KEY_X2_EP_VAN_RATE } = await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };

// ─── Dữ liệu mẫu: 1 lượt ép (ván thô 2000×600×20 × 50 tấm = 1,2 m³) ───
const D = '2026-09-21';
state.pressRecords = [{
  id: 'pr-1', date: D, year: 2026, week: '2026-W39',
  productId: 'prod-1', productName: 'Ván 2000x600x20', fpDim: '2000x600x20',
  finishedQty: 50, glue: 30, additive: 2.5,
  vanTho: [{ vtDim: '2000x600x20', vtQty: 50 }],
  sticks: [{ nanKey: '1250x18x7', sticks: 1000 }],
  createdAt: '2026-09-21T02:00:00.000Z'
}];
state.pressNotes = [];
state.materialRates = [{ id: 'prod-1', product: 'Ván 2000x600x20', rate: 1 }];
state.x2EpVanRates = {};
state.xuong2BaoTinhRecords = [];
state.batches = [];
state.planningItems = [];
// Nhân Sự: vị trí "Ép" (khớp) + "Bào tinh" (KHÔNG khớp) + chấm công đi làm
state.hrEmployees = [
  { id: 'empEp', name: 'Nguyễn Văn Ép', status: 'active', department: 'Xưởng 2' },
  { id: 'empKhac', name: 'Trần Văn Khác', status: 'active', department: 'Xưởng 2' }
];
state.hrPositions = [
  { id: 'p-ep', name: 'Ép', department: 'Xưởng 2' },
  { id: 'p-btinh', name: 'Bào tinh', department: 'Xưởng 2' }
];
state.hrAssignments = [
  { id: 'asg-1', date: D, department: 'Xưởng 2', positionId: 'p-ep', employeeId: 'empEp', start: '07:00', end: '12:00' },
  { id: 'asg-2', date: D, department: 'Xưởng 2', positionId: 'p-ep', employeeId: 'empEp', start: '13:00', end: '' },
  { id: 'asg-3', date: D, department: 'Xưởng 2', positionId: 'p-btinh', employeeId: 'empKhac', start: '07:00', end: '12:00' }
];
state.hrAttendance = [
  { id: 'att-1', date: D, employeeId: 'empEp', status: 'work', positions: ['p-ep'] },
  { id: 'att-2', date: D, employeeId: 'empKhac', status: 'work', positions: ['p-btinh'] }
];
state.hrLeaves = [];
state.hrWorkCalendar = {};

const x2 = await import('../js/xuong2.js');
const press = await import('../js/press.js');

// ─── A. THẺ LAUNCHER + 2 KHUNG ──────────────────────────────────
x2.renderXuong2Cards();
check('THẺ: mini card Ép Ván đếm "1 lượt · 1,2 m³" (KHÔNG còn "Sắp có")',
  document.getElementById('x2-mini-count-ep-van').textContent === '1 lượt · 1,2 m³' &&
  !document.getElementById('x2-mini-count-ep-van').classList.contains('x2-count-soon'));
// Khung Biểu Đồ trong index.html có thuộc tính `hidden` — stub DOM không đọc HTML
// nên đặt lại đúng trạng thái ban đầu trước khi mở thẻ
document.getElementById('x2-epv-frame-chart').hidden = true;
document.getElementById('x2-epv-tab-list').classList.add('active');
check('THẺ: mở thẻ Ép Ván trả về true + pop-up bật + thẻ không còn ẩn',
  x2.x2OpenCard('x2-ep-van-card') === true &&
  document.getElementById('x2-detail-overlay').classList.contains('show') &&
  !document.getElementById('x2-ep-van-card').classList.contains('x2-card-hidden'));
check('KHUNG: mặc định mở khung "Lượt Ép" — khung Biểu Đồ ẩn',
  document.getElementById('x2-epv-frame-list').hidden === false &&
  document.getElementById('x2-epv-frame-chart').hidden === true);
press.switchX2EpVanFrame('chart');
check('KHUNG: bấm tab "Biểu Đồ" → khung biểu đồ hiện, khung lượt ép ẩn, tab đổi active',
  document.getElementById('x2-epv-frame-chart').hidden === false &&
  document.getElementById('x2-epv-frame-list').hidden === true &&
  document.getElementById('x2-epv-tab-chart').classList.contains('active') &&
  !document.getElementById('x2-epv-tab-list').classList.contains('active') &&
  document.getElementById('x2-epv-tab-chart').getAttribute('aria-selected') === 'true' &&
  document.getElementById('x2-epv-tab-list').getAttribute('aria-selected') === 'false' &&
  document.getElementById('x2-epv-tab-chart').getAttribute('aria-controls') === 'x2-epv-frame-chart');
press.switchX2EpVanFrame('list');
check('KHUNG: quay lại tab "Lượt Ép" → đúng trạng thái ban đầu + tab Lượt Ép active',
  document.getElementById('x2-epv-frame-list').hidden === false &&
  document.getElementById('x2-epv-frame-chart').hidden === true &&
  document.getElementById('x2-epv-tab-list').classList.contains('active') &&
  document.getElementById('x2-epv-tab-list').getAttribute('aria-selected') === 'true' &&
  document.getElementById('x2-epv-tab-chart').getAttribute('aria-selected') === 'false' &&
  document.getElementById('x2-epv-tab-list').getAttribute('aria-controls') === 'x2-epv-frame-list');

// ─── B. KHUNG 1: THẺ NGÀY (người ép · giờ HC/TC · công suất m³/ngày) ──
const snap = press.epVanSnapshotOf(D);
check('TỰ ĐỘNG: giờ HC/TC lấy từ Bảng bố trí vị trí "Ép" (không lấy "Bào tinh")',
  snap.hours > 0 && snap.hoursHC > 0 && snap.hoursTC === 0 &&
  snap.workers.length === 1 && snap.workers[0].name === 'Nguyễn Văn Ép');
check('TỰ ĐỘNG: nguồn giờ của Ép Ván chỉ gồm vị trí "Ép" (posRows) — phục vụ tooltip',
  Array.isArray(snap.posRows) && snap.posRows.length === 2 && snap.posRows.every(r => r.name === 'Ép' && r.employee === 'Nguyễn Văn Ép'));
{
  // Thêm bố trí ở vị trí "Chọn thanh Bullig" cùng ngày → Ép Ván PHẢI bỏ qua (giờ không đổi)
  state.hrPositions.push({ id: 'p-bull', name: 'Chọn thanh Bullig', department: 'Xưởng 2' });
  state.hrAssignments.push({ id: 'asg-4', date: D, department: 'Xưởng 2', positionId: 'p-bull', employeeId: 'empKhac', start: '13:00', end: '' });
  const snapBull = press.epVanSnapshotOf(D);
  check('TỰ ĐỘNG: ÉP VÁN KHÔNG cộng thời gian của công đoạn Chọn thanh Bullig (giờ giữ nguyên, người ép không đổi)',
    Math.abs(snapBull.hours - snap.hours) < 0.001 && snapBull.hoursHC === snap.hoursHC &&
    snapBull.posRows.length === 2 && snapBull.workers.length === 1 &&
    snapBull.workers[0].name === 'Nguyễn Văn Ép');
  // Vị trí gộp tên cả 2 công đoạn cũng KHÔNG được tính vào Ép Ván
  state.hrPositions.push({ id: 'p-mix', name: 'Ép ván + Chọn thanh Bullig', department: 'Xưởng 2' });
  state.hrAssignments.push({ id: 'asg-5', date: D, department: 'Xưởng 2', positionId: 'p-mix', employeeId: 'empKhac', start: '07:00', end: '11:30' });
  const snapMix = press.epVanSnapshotOf(D);
  check('TỰ ĐỘNG: vị trí gộp "Ép ván + Chọn thanh Bullig" cũng bị loại khỏi giờ Ép Ván',
    Math.abs(snapMix.hours - snap.hours) < 0.001);
  state.hrAssignments.pop(); state.hrAssignments.pop();
  state.hrPositions.pop(); state.hrPositions.pop();
}
check('M³: thể tích 1 lượt = ván thô tạo ra (2000×600×20 × 50 = 1,2 m³)',
  Math.round(press.pressRecordVolumeOf(state.pressRecords[0]) * 100) / 100 === 1.2);
const dayHtml = document.getElementById('x2-epv-day-cards').innerHTML;
check('THẺ NGÀY: có Ngày 21/09/26 · Người ép · Giờ HC/TC · Công suất m³/ngày · Thành phẩm',
  dayHtml.includes('21/09/26') && dayHtml.includes('Nguyễn Văn Ép') &&
  dayHtml.includes('h HC') && dayHtml.includes('Công suất:') && dayHtml.includes('1,2 m³/ngày') &&
  dayHtml.includes('50</strong> tấm'));
check('THẺ NGÀY: từng dòng ép có chip nan, thành phẩm, ván/thanh thô, thông số, keo/phụ gia, thể tích và nút Sửa/Xóa',
  dayHtml.includes('x2-epv-row') && dayHtml.includes('x2-nan-chip') &&
  dayHtml.includes('50</strong> tấm') && dayHtml.includes('2000x600x20') &&
  dayHtml.includes('Thanh thô (bào tinh) đầu vào') &&
  dayHtml.includes('30.00') && dayHtml.includes('2.50') &&
  dayHtml.includes('1,2 m³') && dayHtml.includes('press-vol-basis') &&
  dayHtml.includes("app.editPressRecord('pr-1')") &&
  dayHtml.includes("app.deletePressRecord('pr-1')") && dayHtml.includes('data-perm="press"'));
check('THẺ NGÀY: mỗi dòng Ép Ván có nhãn ca ở đầu dòng',
  dayHtml.includes('x2-epv-shift-chip') && dayHtml.includes('Ca ngày'));
check('THẺ NGÀY: không còn block chi tiết, giờ ca riêng hoặc dòng thể tích riêng',
  !dayHtml.includes('x2-epv-detail') &&
  !dayHtml.includes('x2-epv-shift-hours') &&
  !dayHtml.includes('x2-epv-row-volume'));
check('THẺ NGÀY: mỗi dòng hiện keo, phụ gia và nút công nhân/sửa/xóa',
  dayHtml.includes('Keo') && dayHtml.includes('Phụ gia') &&
  dayHtml.includes('app.editPressRecord') && dayHtml.includes('app.deletePressRecord'));
check('THẺ NGÀY: CHƯA đặt định mức → KHÔNG hiện m³/h và Hiệu suất',
  !dayHtml.includes('m³/h:') && !dayHtml.includes('Hiệu suất'));
{
  const originalRecords = state.pressRecords;
  const originalAssignments = state.hrAssignments;
  const originalShifts = state.hrShifts;
  const originalRates = state.x2EpVanRates;
  state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [
    { name: 'Ca ngày', start: '07:00', end: '19:00', brk: 1.5 },
    { name: 'Ca đêm', start: '19:00', end: '07:00', brk: 1 }
  ] }];
  state.hrAssignments = [
    { id: 'asg-day', date: D, department: 'Xưởng 2', positionId: 'p-ep', employeeId: 'empEp', shiftIdx: 0, start: '07:00', end: '12:00' },
    { id: 'asg-night', date: D, department: 'Xưởng 2', positionId: 'p-ep', employeeId: 'empEp', shiftIdx: 1, start: '19:00', end: '23:00' }
  ];
  state.pressRecords = [
    { ...originalRecords[0], id: 'pr-legacy', shiftIdx: undefined, finishedQty: 50, vanTho: [{ vtDim: '2000x600x20', vtQty: 50 }] },
    { ...originalRecords[0], id: 'pr-night', shiftIdx: 1, finishedQty: 20, vanTho: [{ vtDim: '2000x600x20', vtQty: 20 }] }
  ];
  state.x2EpVanRates = { '2026-09': 2 };
  press.renderX2EpVanDayCards();
  const shiftHtml = document.getElementById('x2-epv-day-cards').innerHTML;
  const groups = press.epVanShiftGroups(D, { 0: 1.2, 1: 0.48 });
  check('CA ÉP VÁN: record thiếu shiftIdx mặc định Ca ngày; record Ca đêm giữ thể tích thật riêng',
    groups.find(g => g.shiftIdx === 0)?.qty === 1.2 &&
    groups.find(g => g.shiftIdx === 1)?.qty === 0.48 &&
    shiftHtml.includes('data-shift-idx="0"') && shiftHtml.includes('data-shift-idx="1"'));
  check('CA ÉP VÁN: perShiftQty hiện công suất/hiệu suất theo số thật từng ca',
    shiftHtml.includes('C.suất:') && shiftHtml.includes('H.suất:'));
  state.pressRecords = originalRecords;
  state.hrAssignments = originalAssignments;
  state.hrShifts = originalShifts;
  state.x2EpVanRates = originalRates;
  press.renderX2EpVanDayCards();
}

// ─── C. ĐỊNH MỨC CÔNG SUẤT ÉP VÁN (m³/h) ────────────────────────
press.renderX2EpVanRateBar();
check('ĐỊNH MỨC: chưa đặt → chip báo "Chưa đặt định mức"',
  document.getElementById('x2-epv-rate-chips').innerHTML.includes('Chưa đặt định mức'));
document.getElementById('x2-epv-rate-month').value = '2026-09';
document.getElementById('x2-epv-rate-value').value = '2';
press.handleX2EpVanRateSave();
check('ĐỊNH MỨC: lưu tháng 9 = 2 m³/h → state + localStorage + chip "T9/26 = 2 m³/h"',
  state.x2EpVanRates['2026-09'] === 2 &&
  JSON.parse(localStorage.getItem(STORAGE_KEY_X2_EP_VAN_RATE) || '{}')['2026-09'] === 2 &&
  document.getElementById('x2-epv-rate-chips').innerHTML.includes('T9/26 = 2 m³/h'));
const dayHtml2 = document.getElementById('x2-epv-day-cards').innerHTML;
check('ĐỊNH MỨC: CÓ định mức → thẻ ngày hiện thêm m³/h + Hiệu suất + nhãn ĐM',
  dayHtml2.includes('m³/h:') && dayHtml2.includes('Hiệu suất') && dayHtml2.includes('ĐM:'));
check('ĐỊNH MỨC: m³/h = thể tích ÷ giờ bố trí · hiệu suất = m³/h ÷ định mức (đúng số)',
  (function () {
    const raw = 1.2 / snap.hours;                                  // m³/h chưa làm tròn
    const shown = raw.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
    const eff = ((raw / 2) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
    return dayHtml2.includes(shown) && dayHtml2.includes(eff + '%');
  })());
check('ĐỊNH MỨC: chặn lưu khi để trống/0',
  (function () {
    document.getElementById('x2-epv-rate-value').value = '0';
    press.handleX2EpVanRateSave();
    return state.x2EpVanRates['2026-09'] === 2;
  })());


// ─── D. BẢNG "BÀO TINH ↔ ĐÃ ÉP" ĐÃ GỠ HẲN (không dùng đến) ───
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const pressSrc = fs.readFileSync(new URL('../js/press.js', import.meta.url), 'utf8');
const eventsSrc = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const xuong2Src = readXuong2Source();
check('GỠ BẢNG: index.html không còn #baotinh-eff-card · #baotinh-eff-table · #bt-year-filter',
  !idxHtml.includes('id="baotinh-eff-card"') && !idxHtml.includes('id="baotinh-eff-table"') &&
  !idxHtml.includes('id="bt-year-filter"') && !idxHtml.includes('Bào Tinh ↔ Đã Ép'));
check('GỠ BẢNG: press.js không còn hàm/export renderBaoTinhEffTable (hàm dữ liệu compute vẫn giữ)',
  !pressSrc.includes('renderBaoTinhEffTable') && pressSrc.includes('computeBaoTinhEfficiencyByWeek'));
check('GỠ BẢNG: events.js + xuong2.js không còn import/gọi renderBaoTinhEffTable',
  !eventsSrc.includes('renderBaoTinhEffTable') && !xuong2Src.includes('renderBaoTinhEffTable'));

// ─── E. TAB ÉP VÁN ĐÃ XÓA + CẤU TRÚC MỚI ────────────────────────
check('XÓA TAB: index.html không còn section press-view, nút nav desktop (#nav-press) và nav điện thoại',
  !idxHtml.includes('id="press-view"') && !idxHtml.includes('id="nav-press"') &&
  !idxHtml.includes('data-target="press-view"'));
check('CẤU TRÚC: thẻ Ép Ván có 2 khung + 2 tab chuyển khung + định mức m³/h + thẻ ngày',
  idxHtml.includes('id="x2-epv-frame-list"') && idxHtml.includes('id="x2-epv-frame-chart"') &&
  idxHtml.includes('id="x2-epv-tab-list"') && idxHtml.includes('id="x2-epv-tab-chart"') &&
  idxHtml.includes('id="x2-epv-day-cards"') && idxHtml.includes('id="x2-epv-rate-month"') &&
  idxHtml.includes('id="x2-epv-rate-value"') && idxHtml.includes('id="btn-x2-epv-rate-save"'));
check('CẤU TRÚC: biểu đồ + nút Thêm Lượt Ép nằm trong thẻ Ép Ván · bảng "Danh Sách Lượt Ép" đã gỡ',
  idxHtml.includes('id="press-chart"') && !idxHtml.includes('id="press-table-body"') &&
  !idxHtml.includes('press-table-card') && !idxHtml.includes('btn-toggle-press-table') &&
  idxHtml.includes('id="press-year-filter"') && idxHtml.includes('id="btn-add-press-2"') &&
  idxHtml.includes('id="btn-add-press-note-2"'));
// Footer biểu đồ đã gỡ: bỏ nút "Thêm Lượt Ép"/"Ghi Chú Giải Trình" (đã có khung Lượt Ép),
// dời "Hiện Ghi Chú" lên thanh tiêu đề, bỏ chú thích "Vuốt trái/phải…"
check('BIỂU ĐỒ: footer đã gỡ (không còn press-chart-footer · nút btn-add-press/note · chú thích vuốt)',
  !idxHtml.includes('press-chart-footer') && !idxHtml.includes('id="btn-add-press"') &&
  !idxHtml.includes('id="btn-add-press-note"') && !idxHtml.includes('Vuốt trái/phải trên biểu đồ'));
check('BIỂU ĐỒ: "Hiện Ghi Chú" ở THANH TIÊU ĐỀ (trước canvas) + mũi tên ‹ › cạnh ô Tuần',
  idxHtml.includes('id="btn-toggle-press-notes"') &&
  idxHtml.indexOf('id="btn-toggle-press-notes"') < idxHtml.indexOf('id="press-chart"') &&
  idxHtml.includes('id="press-week-prev"') && idxHtml.includes('id="press-week-next"') &&
  idxHtml.indexOf('id="press-week-prev"') < idxHtml.indexOf('id="press-week-filter"') &&
  idxHtml.indexOf('id="press-week-filter"') < idxHtml.indexOf('id="press-week-next"'));
const jsPress = fs.readFileSync(new URL('../js/press.js', import.meta.url), 'utf8');
const jsMain = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const dashboardSrc = fs.readFileSync(new URL('../js/dashboard.js', import.meta.url), 'utf8');
check('CẤU TRÚC: press.js KHÔNG còn renderPressView/renderPressTable · main.js không gọi hàm này',
  !/function renderPressView/.test(jsPress) && !/function renderPressTable/.test(jsPress) &&
  !/renderPressView/.test(jsMain) && jsMain.includes('loadX2EpVanRates'));
check('DASHBOARD: mixed-chart line dùng nhãn đen y-8, không ghi đè bar stacked và line thuần',
  dashboardSrc.includes("dataset.type === 'line' || dataset.yAxisID === 'yHours'") &&
  dashboardSrc.includes("if (dataset.type === 'line' || dataset.yAxisID === 'yHours') continue;") &&
  dashboardSrc.includes("const isDatasetLine") &&
  dashboardSrc.includes("ctx.fillStyle = '#111827';") &&
  dashboardSrc.includes("ctx.textBaseline = 'bottom';") &&
  dashboardSrc.includes("ctx.fillText(label, el.x, el.y - 8)") &&
  !/if\s*\(isLine\)\s*\{\s*ctx\.fillStyle\s*= '#ffffff'/m.test(dashboardSrc) &&
  dashboardSrc.includes("ctx.fillText(label, el.x, el.y - 12)") &&
  dashboardSrc.includes("ctx.fillStyle = '#ffffff';"));
check('CẤU TRÚC: events.js nối tab chuyển khung + nút thêm lượt + lưu định mức',
  (function () {
    const jsE = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
    return jsE.includes("safeOn('x2-epv-tab-list'") && jsE.includes("safeOn('x2-epv-tab-chart'") &&
      jsE.includes("safeOn('btn-add-press-2'") && jsE.includes("safeOn('btn-x2-epv-rate-save'") &&
      jsE.includes("safeOn('x2-epv-rate-month'");
  })());
const cssHtml = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
check('CẤU TRÚC (styles.css): khối THẺ ÉP VÁN 2 KHUNG (tab active · khung ẩn · dòng lượt ép)',
  cssHtml.includes('THẺ ÉP VÁN (launcher tab Công Đoạn) — 2 KHUNG') &&
  cssHtml.includes('.x2-epv-tab.active') && cssHtml.includes('.x2-epv-frame[hidden]') &&
  cssHtml.includes('.x2-epv-row-main') &&
  /\.x2-epv-row\s*\{[^}]*display:\s*flex;[^}]*align-items:\s*center;/s.test(cssHtml) &&
  cssHtml.includes('.x2-epv-shift-chip') &&
  !cssHtml.includes('.x2-epv-detail') &&
  !cssHtml.includes('.x2-epv-shift-hours') &&
  !cssHtml.includes('.x2-epv-row-volume') &&
  cssHtml.includes('overflow-x: hidden') &&
  cssHtml.includes('#x2-epv-day-cards .x2-shift-rows') &&
  cssHtml.includes('#x2-epv-day-wrap .x2-day-card { width: 100%;') &&
  !/#x2-epv-day-wrap \.x2-day-card \{[^}]*min-width:\s*760px/.test(cssHtml));
check('CẤU TRÚC: chip Thành phẩm ngay sau ô sự cố, ngay cạnh trong header',
  pressSrc.includes("${stageIncidentInputHtml('epvan', date)}") &&
  pressSrc.indexOf("${stageIncidentInputHtml('epvan', date)}") <
    pressSrc.indexOf('<span class="x2-day-cap x2-day-finished-chip"') &&
  cssHtml.includes('.x2-day-finished-chip'));
check('CẤU TRÚC: định mức ép ván nối storage/cloud/history (x2EpVanRates)',
  (function () {
    const st = fs.readFileSync(new URL('../js/storage.js', import.meta.url), 'utf8');
    const cl = fs.readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');
    const hi = fs.readFileSync(new URL('../js/history.js', import.meta.url), 'utf8');
    return st.includes('restoreX2EpVanRates') && st.includes('x2EpVanRates') &&
      cl.includes('x2EpVanRates') && cl.includes('STORAGE_KEY_X2_EP_VAN_RATE') &&
      hi.includes('x2EpVanRates');
  })());
const swJs = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
check('CẤU TRÚC (sw.js): CACHE_NAME hợp lệ và khớp APP_VERSION', (() => {
  const s = (swJs.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('CẤU TRÚC: thẻ Xử lý lỗi giữ markup và export hiện hành',
  idxHtml.includes('id="x2-xu-ly-loi-card"') &&
  xuong2Src.includes('renderX2XuLyLoiCard') &&
  xuong2Src.includes('  renderX2XuLyLoiCard'));
check('CẤU TRÚC: biểu đồ Ép Ván có dữ liệu hourValues và line Giờ Ép trên yHours',
  jsPress.includes("label: 'Giờ Ép'") &&
  jsPress.includes("yAxisID: 'yHours'") &&
  jsPress.includes('hourValues') &&
  jsPress.includes("type: 'line'") &&
  jsPress.includes('stepSize: 40') &&
  jsPress.includes("text: 'Giờ'") &&
  jsPress.includes("id: 'pressHourLine'") &&
  jsPress.includes('afterDatasetsDraw(chart)') &&
  jsPress.includes('chart.scales.yHours') &&
  jsPress.includes("ctx.fillStyle = '#111827';") &&
  jsPress.includes('ctx.fillText(Number(hour).toFixed(2), x, y - 8);') &&
  jsPress.includes('pointHitRadius: 8') &&
  jsPress.includes('clip: false'));

// ═══ E2. MŨI TẦN ‹ › CẠNH Ô TUẦN — nhảy nhanh cả tuần (bao vòng) ═══
state.pressRecords.push({
  id: 'pr-2', date: '2026-09-14', year: 2026, week: '2026-W38',
  productId: 'prod-1', productName: 'Ván 2000x600x20', fpDim: '2000x600x20',
  finishedQty: 20, glue: 12, additive: 1,
  vanTho: [{ vtDim: '2000x600x20', vtQty: 20 }], sticks: [],
  createdAt: '2026-09-14T02:00:00.000Z'
});
state.pressYearFilter = 'all';
state.pressWeekFilter = 'all';
press.populatePressWeekFilter();
press.shiftPressWeekFilter(1);
check('MŨI TUẦN: từ "Tất cả" bấm › → tuần nhỏ nhất có lượt ép (38)', state.pressWeekFilter === '38');
press.shiftPressWeekFilter(1);
check('MŨI TUẦN: › tiếp → tuần kế (39)', state.pressWeekFilter === '39');
press.shiftPressWeekFilter(1);
check('MŨI TUẦN: › ở tuần cuối → bao vòng về tuần 38', state.pressWeekFilter === '38');
press.shiftPressWeekFilter(-1);
check('MŨI TUẦN: ‹ ở tuần đầu → bao vòng về tuần 39', state.pressWeekFilter === '39');
check('MŨI TUẦN: ô Tuần tự đồng bộ giá trị mới (select.value = 39)',
  document.getElementById('press-week-filter').value === '39');
check('MŨI TUẦN: thẻ ngày chỉ còn tuần đang chọn (21/09 ≠ 14/09)',
  document.getElementById('x2-epv-day-cards').innerHTML.includes('21/09/26') &&
  !document.getElementById('x2-epv-day-cards').innerHTML.includes('14/09/26'));
check('MŨI TUẦN: events.js nối 2 nút ‹ › cạnh ô Tuần',
  (function () {
    const jsE = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
    return jsE.includes("safeOn('press-week-prev'") && jsE.includes("safeOn('press-week-next'") &&
      !jsE.includes("safeOn('btn-add-press'") && !jsE.includes("safeOn('btn-add-press-note'") &&
      jsE.includes("safeOn('btn-toggle-press-notes'");
  })());
state.pressWeekFilter = 'all'; // trả bộ lọc về mặc định cho các section sau
press.renderX2EpVanDayCards();

// ═══ F. BƯỚC 4/5: NÚT DÙNG CHUNG (LỊCH SỬ theo thẻ + XUẤT EXCEL theo thẻ) ═══
check('DÙNG CHUNG: thẻ đang mở → vùng dữ liệu + nguồn xuất Excel tương ứng',
  x2.x2OpenCardId() === 'x2-ep-van-card' &&
  x2.x2OpenCardHistoryDomain() === 'pressRecords' &&
  x2.x2OpenCardExportSource() === 'epvan');
x2.x2CloseOpenCard();
check('DÙNG CHUNG: đóng thẻ → không còn thẻ đang mở (vùng dữ liệu mặc định rỗng)',
  x2.x2OpenCardId() === null && x2.x2OpenCardHistoryDomain() === '' &&
  state.x2OpenCardId === null);
const mapCn = x2.X2_CARD_HISTORY_DOMAIN, mapEx = x2.X2_CARD_EXPORT_SOURCE;
// GIAI ĐOẠN 2 (05/10/2026): 8 công đoạn Xưởng 1 đã thêm vào bản đồ VÙNG DỮ LIỆU;
// Kho Nan Xưởng 1 dùng chung dữ liệu Lọc Thanh/Bó Xô.
// (nút "Lịch Sử" của thẻ X1 tự lọc đúng vùng) + Cắt Ván · Bào Ván (09/10/2026)
// + Hỗ Trợ + Công Đoạn Lẻ (10/10/2026).
// 17/10/2026: NGUỒN XUẤT EXCEL của 8 thẻ X1 ĐÃ KHAI BÁO (trước đây rơi về 'batch'
// ⇒ bấm "Xuất Dữ Liệu" trên thẻ Xưởng 1 lại xuất Lô nan).
check('DÙNG CHUNG: thẻ Xử lý lỗi thay 2 thẻ cũ, bản đồ giữ đủ vùng dữ liệu',
  Object.keys(mapCn).length === 25 && Object.keys(mapEx).length === 25 &&
  mapCn['x2-bo-luong-card'] === 'xuong2BoluongRecords' && mapEx['x2-bo-luong-card'] === 'boluong' &&
  mapCn['x2-kho-card'] === 'khoNotes' && mapEx['x2-kho-card'] === 'kho' &&
  mapCn['x2-bao-tinh-card'] === 'xuong2BaoTinhRecords' && mapEx['x2-bao-tinh-card'] === 'baotinh' &&
  mapCn['x2-bullig-card'] === 'xuong2BulligRecords' && mapEx['x2-bullig-card'] === 'bullig' &&
  mapCn['x2-cat-van-card'] === 'xuong2CatVanRecords' && mapEx['x2-cat-van-card'] === 'catvan' &&
  mapCn['x2-bao-van-card'] === 'xuong2BaoVanRecords' && mapEx['x2-bao-van-card'] === 'baovan' &&
  mapCn['x2-ho-tro-card'] === 'xuong2HoTroRecords' && mapEx['x2-ho-tro-card'] === 'hotro' &&
  mapCn['x2-than-hoa-card'] === 'batches' && mapEx['x2-than-hoa-card'] === 'batch' &&
  mapCn['x1-kho-card'] === 'xuong1LocThanhRecords' && mapEx['x1-kho-card'] === 'x1locthanh' &&
  mapEx['x1-cat-ong-card'] === 'x1catong' && mapEx['x1-say-sinh-card'] === 'x1saysinh' &&
  mapEx['x1-boc-card'] === 'x1boc' && mapEx['x1-loc-ong-card'] === 'x1locong' &&
  mapEx['x1-cat-mat-card'] === 'x1catmat' && mapEx['x1-bo-card'] === 'x1bo' &&
  mapEx['x1-phoi-say-card'] === 'x1phoisay' && mapEx['x1-loc-thanh-card'] === 'x1locthanh' &&
  mapCn['x1-nan-plan-card'] === 'x1NanPlans' && mapEx['x1-nan-plan-card'] === 'x1nanplan');
check('DÙNG CHUNG: 8 công đoạn Xưởng 1 và Kho Nan có vùng dữ liệu đúng',
  ['x1-cat-ong-card', 'x1-say-sinh-card', 'x1-boc-card',
   'x1-loc-ong-card', 'x1-cat-mat-card', 'x1-bo-card',
   'x1-phoi-say-card', 'x1-loc-thanh-card']
    .every(id => !!mapCn[id]) &&
  mapCn['x1-loc-ong-card'] === 'xuong1LocOngRecords' &&
  mapCn['x1-loc-thanh-card'] === 'xuong1LocThanhRecords');

// Lịch sử: modal có bộ lọc VÙNG DỮ LIỆU (nút dùng chung mở đúng vùng của thẻ)
const history = await import('../js/history.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true, fullname: 'Quản trị viên' };
state.history = [
  { id: 'h1', ts: Date.now(), user: 'Quản trị viên', action: 'add', tab: 'kanban', domain: 'pressRecords', domainLabel: 'Lượt ép ván', detail: 'Thêm 1 lượt ép' },
  { id: 'h2', ts: Date.now() - 1000, user: 'Quản trị viên', action: 'add', tab: 'kanban', domain: 'xuong2BaoTinhRecords', domainLabel: 'Bào tinh Xưởng 2', detail: 'Thêm 1 lượt bào tinh' }
];
history.openHistoryModal('kanban', 'pressRecords');
const histHtml = document.getElementById('history-list').innerHTML;
check('LỊCH SỬ: mở theo vùng pressRecords → chỉ hiện dòng của vùng đó',
  histHtml.includes('Lượt ép ván') && !histHtml.includes('Thêm 1 lượt bào tinh'));
check('LỊCH SỬ: có dropdown VÙNG DỮ LIỆU (#history-domain-filter) + tiêu đề ghi rõ vùng',
  idxHtml.includes('id="history-domain-filter"') &&
  document.getElementById('history-modal-title').innerHTML.includes('Lượt ép ván'));


// Xuất Excel Xưởng 2: form tự chọn nguồn theo thẻ + dựng được dữ liệu
const xlsx = await import('../js/export-xlsx.js');
check('XUẤT X2: modal có dropdown nguồn + khoảng ngày + nút dùng chung (index.html)',
  idxHtml.includes('id="modal-export-x2"') && idxHtml.includes('id="export-x2-source"') &&
  idxHtml.includes('id="export-x2-from"') && idxHtml.includes('id="export-x2-to"') &&
  idxHtml.includes('id="btn-export-x2"'));
// Dữ liệu mẫu 2 nguồn: Lô nan + Bào tinh
state.batches = [{ id: 'b1', code: '260921-01', stage: 'say2', location: 'LS3', length: 1250, width: 18, thickness: 7, quantity: 500, bambooType: 'A1', useFor: 'Ván', createdAt: '2026-09-21T02:00:00.000Z', say2Date: '2026-09-21' }];
state.xuong2BaoTinhRecords = [{
  id: 'bt1', date: D, week: '2026-W39', kind: 'tinh',
  sources: [{ batchId: 'b1', code: '260921-01', location: 'LS3', dims: [1250, 18, 7], qty: 500 }],
  batchId: 'b1', batchCode: '260921-01', batchLocation: 'LS3', batchDims: [1250, 18, 7], batchQty: 500,
  inQty: 500, inSizeKey: '1250×18×7', inDims: [], manualRowId: '',
  outDims: [1245, 17, 6], outSizeKey: '1245×17×6', unitVol: 0.0127,
  qtyOk: 480, qtyErr: 20, qtyIn: 500, volumeOk: 6.1,
  worker: '', workTime: '', workHours: 0, workHoursHC: 0, workHoursTC: 0,
  createdAt: '2026-09-21T03:00:00.000Z'
}];
document.getElementById('export-x2-from').value = '';
document.getElementById('export-x2-to').value = '';
const dBatch = xlsx.buildX2ExportData('batch');
check('XUẤT X2 (Lô nan): có tiêu đề + hàng cột + dòng dữ liệu + tên file .xlsx',
  !!dBatch && dBatch.aoa[0][0].includes('LÔ NAN') && dBatch.aoa[4][0] === 'Stt' &&
  dBatch.aoa.length >= 6 && /Xuong2_batch_.*\.xlsx/.test(dBatch.filename));
const dBtinh = xlsx.buildX2ExportData('baotinh');
check('XUẤT X2 (Bào tinh): cột có "K.Thước Sau Bào" + "Thanh Lỗi" + dòng tổng kết đúng số',
  !!dBtinh && dBtinh.aoa[4].join('|').includes('K.Thước Sau Bào') &&
  dBtinh.aoa[4].join('|').includes('Thanh Lỗi') &&
  dBtinh.aoa[2][0].includes('Tổng đạt 480') && /Xuong2_baotinh_.*\.xlsx/.test(dBtinh.filename));
check('XUẤT X2: lọc theo khoảng ngày — ngoài khoảng thì không có dữ liệu (trả null)',
  (function () {
    document.getElementById('export-x2-to').value = '2026-09-01';
    const d = xlsx.buildX2ExportData('baotinh');
    document.getElementById('export-x2-to').value = '';
    return d === null;
  })());
check('XUẤT X2: chọn nguồn "Ép Ván" → tự chuyển sang form xuất Ép Ván chuyên sâu',
  (function () {
    xlsx.openX2ExportModal('epvan');
    const wasOpen = document.getElementById('modal-export-x2').classList.contains('show');
    document.getElementById('export-x2-source').value = 'epvan';
    xlsx.handleX2ExportSubmit({ preventDefault(){} });
    return wasOpen && !document.getElementById('modal-export-x2').classList.contains('show') &&
      document.getElementById('modal-export-press').classList.contains('show');
  })());
check('XUẤT X2: mở form theo thẻ → tự chọn đúng nguồn (Bào Tinh → baotinh) + hiện modal',
  (function () {
    document.getElementById('modal-export-x2').classList.remove('show');
    xlsx.openX2ExportModal('baotinh');
    return document.getElementById('export-x2-source').value === 'baotinh' &&
      document.getElementById('modal-export-x2').classList.contains('show');
  })());
check('CẤU TRÚC: nút dùng chung đã nối ở events.js + đã bỏ 2 nút cũ trong thẻ Ép Ván',
  (function () {
    const jsE = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
    return jsE.includes("safeOn('btn-export-x2'") && jsE.includes("safeOn('btn-history-x2'") &&
      jsE.includes("safeOn('history-domain-filter'") && jsE.includes("safeOn('x2-export-form'") &&
      !jsE.includes("safeOn('btn-open-export-press'") && !jsE.includes("safeOn('btn-history-press'") &&
      !idxHtml.includes('id="btn-open-export-press"') && !idxHtml.includes('id="btn-history-press"');
  })());
check('CẤU TRÚC: 2 nút dùng chung nằm TRONG thanh tiêu đề pop-up thẻ Xưởng 2 (.x2-detail-actions)',
  (function () {
    const iShell = idxHtml.indexOf('id="x2-detail-overlay"');
    const iHeader = idxHtml.indexOf('x2-detail-actions', iShell);
    const iTitle = idxHtml.indexOf('id="x2-detail-title"', iShell);
    const iClose = idxHtml.indexOf('id="btn-close-x2-detail"', iShell);
    const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    return iTitle > iShell && iHeader > iTitle && iHeader < iClose &&
      idxHtml.includes('id="btn-history-x2"') && css.includes('.x2-detail-actions');
  })());


// ═══ G. NHÃN DẢI TUẦN KÈM TRUNG BÌNH ÉP VÁN NGÀY (MỘT DÒNG) ═══════
// MỖI NGÀY BIỂU ĐỒ VẼ 2 CỘT RIÊNG BIỆT:
//   • CỘT TRÁI (stack 'ep')  = tất cả các loại trong ngày (t1+t2+t3)
//   • CỘT PHẢI (stack 'fp')  = thành phẩm tương đương (fp)
// → Trung bình phải tính theo TỪNG CỘT, KHÔNG cộng gộp cả 2 cột.
//
// Tuần 39/2026 (21–27/09) có 3 ngày ép:
//   21/09: trái = 2 (t1), phải = 1 (fp)
//   22/09: trái = 3 (t2), phải = 0 (fp)
//   23/09: trái = 2 (t3), phải = 2 (fp)
// Mẫu số = số ngày CÓ lượt ép = 3
//   avgProduct (CỘT PHẢI) = (1+0+2) ÷ 3 = 1
//   avgAll     (CỘT TRÁI) = (2+3+2) ÷ 3 = 7/3 ≈ 2,33
state.pressRecords = [
  { id: 'w1', date: '2026-09-21', year: 2026, week: '2026-W39', worker: 'A',
    sticks: [{ nanKey: '1000×1000×1000', sticks: 100 }],
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 2 }],
    productId: 'prod-1', productName: 'Ván 2000x600x20',
    fpDim: '1000×1000×1000', finishedQty: 1, glue: 10, additive: 1 },
  { id: 'w2', date: '2026-09-22', year: 2026, week: '2026-W39', worker: 'B',
    sticks: [{ nanKey: '1000×1000×1000', sticks: 100 }],
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 3 }],
    productId: '', productName: '' },
  { id: 'w3', date: '2026-09-23', year: 2026, week: '2026-W39', worker: 'C',
    sticks: [{ nanKey: '1000×1000×1000', sticks: 2 }],
    vanTho: [],
    productId: 'prod-1', productName: 'Ván 2000x600x20',
    fpDim: '1000×1000×1000', finishedQty: 2, glue: 8, additive: 0.5 }
];
state.pressYearFilter = 'all';
state.pressWeekFilter = 'all';
state.pressChartWinStart = null;
press.renderPressChart();
const epvCfg = state.pressChartInstance.config;
const wbOpts = epvCfg.options.plugins.pressWeekBands;
check('TB TUẦN: nhận đủ nhóm tuần + stats (week 39)',
  Array.isArray(wbOpts.groups) && wbOpts.groups.length === 1 &&
  wbOpts.groups[0].week === 39 && wbOpts.groups[0].i0 === 0 && wbOpts.groups[0].i1 === 2 &&
  !!wbOpts.stats);
check('TB TUẦN: mẫu số = 3 ngày CÓ lượt ép (không chia 7)',
  wbOpts.stats[39] && wbOpts.stats[39].days === 3);
check('TB TUẦN: avgProduct = TB ngày CỘT PHẢI "Thành phẩm tương đương" (1+0+2)/3 = 1 m³',
  wbOpts.stats[39] && Math.abs(wbOpts.stats[39].avgProduct - 1) < 1e-9);
check('TB TUẦN: avgAll = TB ngày CỘT TRÁI "tất cả các loại" (2+3+2)/3 ≈ 2,33 m³',
  wbOpts.stats[39] && Math.abs(wbOpts.stats[39].avgAll - 7 / 3) < 1e-9);
check('TB TUẦN: 2 giá trị KHÔNG bị cộng gộp (sumAll = t1+t2+t3, KHÔNG chứa fp)',
  wbOpts.stats[39] && Math.abs(wbOpts.stats[39].avgAll - 7 / 3) < 1e-9 &&
  Math.abs(wbOpts.stats[39].avgAll - wbOpts.stats[39].avgProduct) > 1);
check('TB TUẦN: dataset vẫn vẽ đúng theo cửa sổ (4 bar/1 line · 3 cột)',
  epvCfg.data.datasets.length === 5 &&
  JSON.stringify(epvCfg.data.datasets[3].data) === JSON.stringify([1, 0, 2]) &&
  epvCfg.data.datasets[4].yAxisID === 'yHours');
// Gọi trực tiếp plugin dải tuần với ctx giả — bắt chữ fillText THẬT trên canvas.
// measureText bám theo ctx.font (0,6 × cỡ chữ/ký tự) để kiểm tra cả nhánh
// tự GIẢM CỠ CHỮ khi dải hẹp.
function fakeChart(areaRight) {
  const drawn = [];
  return {
    drawn,
    height: 220,
    chartArea: { left: 50, right: areaRight, top: 0, bottom: 200 },
    scales: { x: { getPixelForValue: v => 100 + v * 100 } },
    ctx: {
      font: '600 10px system-ui',
      save() {}, restore() {}, beginPath() {}, fill() {}, rect() {}, roundRect() {},
      measureText(t) {
        const m = /(\d+(?:\.\d+)?)px/.exec(this.font || ''); // lấy CỠ CHỮ trong "600 10px …"
        const px = m ? parseFloat(m[1]) : 10;
        return { width: t.length * px * 0.6 };
      },
      fillText: t => drawn.push(t)
    }
  };
}
const weekBandPlugin = epvCfg.plugins.find(p => p && p.id === 'pressWeekBands');
check('TB TUẦN: plugin dải tuần có trong danh sách plugin của biểu đồ',
  !!weekBandPlugin && typeof weekBandPlugin.afterDraw === 'function');
const wide = fakeChart(500);
weekBandPlugin.afterDraw(wide, {}, wbOpts);
check('TB TUẦN: nhãn 1 DÒNG "Tuần 39 · TB ngày 1/2,33 m³" (đủ chữ khi dải rộng)',
  wide.drawn.length === 1 && wide.drawn[0] === 'Tuần 39 · TB ngày 1/2,33 m³');
check('TB TUẦN: không xuống dòng (chỉ 1 lần fillText, không có ký tự xuống dòng)',
  wide.drawn.length === 1 && !/[\n\r]/.test(wide.drawn[0]));
const narrow = fakeChart(120);
weekBandPlugin.afterDraw(narrow, {}, wbOpts);
check('TB TUẦN: dải hẹp → tự rút gọn nhưng VẪN giữ 2 số trung bình',
  narrow.drawn.length === 1 && narrow.drawn[0].includes('/2,33') &&
  /^T?\d{2}/.test(narrow.drawn[0]) && !/[\n\r]/.test(narrow.drawn[0]));
check('TB TUẦN: press.js có mã vẽ "TB ngày" + 2 biến trung bình (cấu trúc)',
  pressSrc.includes('TB ngày') && pressSrc.includes('avgProduct') && pressSrc.includes('avgAll') &&
  pressSrc.includes('stats: weekStats'));


// ═══ G. FORM 5 CỤM NÚT MỞ PANEL + HEADER ICON + TRƯỜNG MỚI (06/10/2026) ═══
const countId = (id) => (idxHtml.match(new RegExp('id="' + id + '"', 'g')) || []).length;
check('HEADER: 3 nút icon chuyển lên (gộp tên) — mỗi id chỉ xuất hiện ĐÚNG 1 lần (không trùng)',
  idxHtml.includes('class="x2-epv-head-btns"') &&
  countId('btn-add-press-2') === 1 && countId('btn-add-press-note-2') === 1 &&
  countId('btn-x2-epv-rate') === 1 &&
  idxHtml.includes('x2-epv-note-warn') &&
  !idxHtml.includes('btn-x2-epv-rate-head'));
check('HEADER: nút định mức giữ data-admin-only + data-perm="press" (quy tắc 34)',
  /id="btn-x2-epv-rate"[^>]*data-admin-only/.test(idxHtml) &&
  /id="btn-x2-epv-rate"[^>]*data-perm="press"/.test(idxHtml));
check('FORM: 5 nút cụm (Ngày · Đầu vào · Đầu ra · Thông số KT · Hóa chất) + 5 panel + 5 tick xanh',
  ['date', 'input', 'output', 'tech', 'chem'].every(k =>
    idxHtml.includes('data-press-sec="' + k + '"') &&
    idxHtml.includes('data-press-panel="' + k + '"') &&
    idxHtml.includes('data-press-check="' + k + '"')));
check('FORM: ô mới Thông số KT (lực ép ngang/đứng đơn vị MPa · nhiệt độ · thời gian) + Hóa chất (tên keo/phụ gia)',
  ['press-force-h', 'press-force-v', 'press-temp', 'press-time', 'press-glue-name', 'press-additive-name'].every(id =>
    idxHtml.includes('id="' + id + '"')));
const qcPressSrc = fs.readFileSync(new URL('../js/qc-press.js', import.meta.url), 'utf8');
check('ĐƠN VỊ MPa (16/10/2026): form nhập + thẻ ngày + bảng QC đều theo MPa — KHÔNG còn "Kg/cm²"',
  idxHtml.includes('Lực Ép Ngang (MPa)') && idxHtml.includes('Lực Ép Đứng (MPa)') &&
  !idxHtml.includes('Kg/cm²') && !pressSrc.includes('Kg/cm²') && !qcPressSrc.includes('Kg/cm²'));
check('ĐƠN VỊ MPa: giữ NGUYÊN số liệu (không quy đổi 0,098) — 18 vẫn là 18',
  idxHtml.includes('placeholder="VD: 18"') && idxHtml.includes('placeholder="VD: 22"') &&
  !pressSrc.includes('0.0980665') && !pressSrc.includes('forceUnit'));
check('FORM: Thành phẩm + Số Lượng TP CÙNG DÒNG (.press-fp-row) · SL nhập tay (không còn "Tự động tính từ ván thô")',
  idxHtml.includes('press-fp-row') && !idxHtml.includes('Tự động tính từ ván thô'));
check('FORM: chú thích dài đã chuyển sang title (không còn nhãn "(1 đến 3 loại — gõ kí tự để thấy gợi ý)")',
  !idxHtml.includes('(1 đến 3 loại — gõ kí tự để thấy gợi ý)</span>') &&
  idxHtml.includes('title="Thanh thô từ Bào Tinh hoặc ván thô đã ép trước đó (1 đến 3 loại — gõ kí tự để thấy gợi ý)"'));
check('PRESS.JS: có hàm gợi ý sau Bào Tinh +5 cụm panel + text thông số (đã export)',
  pressSrc.includes('function pressBaoTinhHintOf') &&
  pressSrc.includes('function pressToggleSec') &&
  pressSrc.includes('function pressSecFilled') &&
  pressSrc.includes('function pressTechTextOf') &&
  /pressTechTextOf,/.test(pressSrc));
check('EVENTS.JS: nối nút cụm + đồng bộ tick + gợi ý Bào Tinh (ủy quyền trong modal)',
  eventsSrc.includes('pressToggleSec') && eventsSrc.includes('refreshPressSecChecks') &&
  eventsSrc.includes('refreshPressStickHints'));
check('STYLES.CSS: khối header icon + tick xanh + gợi ý Bào Tinh + SL cùng dòng',
  cssHtml.includes('.x2-epv-head-btns') && cssHtml.includes('.press-sec-check') &&
  cssHtml.includes('.ps-bt-hint') && cssHtml.includes('.press-fp-row') &&
  cssHtml.includes('.press-sec-panel'));

// ── Gợi ý KÍCH THƯỚC SAU BÀO TINH dưới ô đầu vào ──
state.xuong2BaoTinhRecords = [
  { id: 'bt-hint-1', kind: 'tinh', date: '2026-09-20', inSizeKey: '1250×22×7', outSizeKey: '1250×20×5', qtyOk: 1000, qtyErr: 50 }
];
const btHint = press.pressBaoTinhHintOf('1250x22x7');
check('GỢI Ý: chọn 1250x22x7 → hiện "1250×20×5 (Kích thước sau bào tinh) · 1.000 thanh (SL đạt tồn)"',
  btHint.includes('1250×20×5') && btHint.includes('Kích thước sau bào tinh') &&
  btHint.includes('1.000') && btHint.includes('SL đạt tồn từ Bào Tinh'));
check('GỢI Ý: đầu vào không phải kích thước (A1) → không hiện gì', press.pressBaoTinhHintOf('A1') === '');
check('GỢI Ý: kích thước chưa có lượt Bào Tinh → không hiện gì', press.pressBaoTinhHintOf('999x99x9') === '');

// ── Thông số kỹ thuật + tên hóa chất hiển thị trên THẺ NGÀY ──
state.pressRecords = [{
  id: 'pr-tech', date: D, year: 2026, week: '2026-W39',
  productId: 'prod-1', productName: 'Ván 2000x600x20', fpDim: '2000x600x20',
  finishedQty: 10, glue: 5, additive: 1,
  glueName: 'Keo UF', additiveName: 'Bột mì',
  forceH: 18, forceV: 22, tempC: 120, pressMin: 25,
  vanTho: [{ vtDim: '2000x600x20', vtQty: 10 }], sticks: [],
  createdAt: '2026-09-21T02:00:00.000Z'
}];
state.pressYearFilter = 'all';
state.pressWeekFilter = 'all';
press.renderX2EpVanDayCards();
const techHtml = String(document.getElementById('x2-epv-day-cards').innerHTML || '');
check('THẺ NGÀY: hiện Thông số KT theo MPa (Ép ngang 18 · Ép đứng 22 · 120°C · 25 phút/lượt)',
  techHtml.includes('Ép ngang 18 MPa') && techHtml.includes('Ép đứng 22 MPa') &&
  techHtml.includes('120°C') && techHtml.includes('25 phút/lượt'));
check('THẺ NGÀY: hiện TÊN keo + TÊN phụ gia cạnh số kg', techHtml.includes('Keo UF') && techHtml.includes('Bột mì'));
check('THẺ NGÀY: giờ HC/TC hiển thị lại đầy đủ (không còn stub)', techHtml.includes('h HC') && techHtml.includes('h TC'));

// ── Tick xanh từng cụm + dòng tổng hợp ──
document.getElementById('press-date').value = '2026-09-21';
check('TICK: cụm "Ngày" đã điền → pressSecFilled("date") = true', press.pressSecFilled('date') === true);
check('TICK: cụm "Thông số KT" chưa điền 4 ô → false', press.pressSecFilled('tech') === false);
press.refreshPressSecChecks();
check('TICK: dòng tổng hợp ghi "Đã nhập 1/5 cụm"',
  String(document.getElementById('press-sec-sum').textContent).includes('1/5'));
check('PANEL: pressToggleSec chạy không lỗi trên stub DOM',
  (() => { try { press.pressToggleSec('tech'); return true; } catch (e) { return false; } })());

// ═══ R. M³ CỦA LƯỢT ÉP — ƯU TIÊN ĐẦU RA + ĐẦU VÀO THEO THANH ĐÃ BÀO TINH
//    (17/10/2026) ═══════════════════════════════════════════════════════
// Quy ước mới: ① Ván thô tạo ra → ② Thành phẩm (khi không khai ván thô) →
// ③ thể tích ĐẦU VÀO tính theo THANH ĐÃ BÀO TINH (chỉ khi lượt không khai đầu
// ra nào). Ô đầu vào ghi nhiều cỡ → tổng thể tích các cỡ (chia đều số lượng).
state.xuong2BaoTinhRecords = [
  { id: 'r-bt1', kind: 'tinh', date: '2026-09-18', inSizeKey: '1250×18×7', outSizeKey: '1250×18×5', qtyOk: 3000 },
  { id: 'r-bt2', kind: 'tinh', date: '2026-09-19', inSizeKey: '1250×18×7', outSizeKey: '1250×16×5', qtyOk: 1000 },
  // Bào thanh KHÔNG được dùng làm nguồn quy đổi cho đầu vào Ép Ván
  { id: 'r-bt3', kind: 'bao_thanh', date: '2026-09-19', inSizeKey: '1250×18×7', outSizeKey: '1250×999×999', qtyOk: 9999 }
];

const rVt = {
  id: 'r-vt', vanTho: [{ vtDim: '1200×382×12', vtQty: 30 }],
  fpDim: '1200×382×12', finishedQty: 30, sticks: [{ nanKey: '1250×18×7', sticks: 1080 }]
};
check('R1: CÓ Ván thô → m³ = ván thô (0,165) · cơ sở tính = vanTho',
  Math.abs(press.pressRecordVolumeOf(rVt) - 0.165024) < 1e-9 &&
  press.pressRecordVolumeBasisOf(rVt) === 'vanTho');

const rTp = {
  id: 'r-tp', vanTho: [], fpDim: '1200×382×12', finishedQty: 30,
  sticks: [{ nanKey: '1250×18×7', sticks: 1080 }]
};
check('R2: KHÔNG khai Ván thô → m³ = THÀNH PHẨM 0,165 (KHÔNG lấy thanh thô 0,2592) · cơ sở = thanhPham',
  Math.abs(press.pressRecordVolumeOf(rTp) - 0.165024) < 1e-9 &&
  press.pressRecordVolumeBasisOf(rTp) === 'thanhPham');

const rBoard = {
  id: 'r-board', vanTho: [], fpDim: '1200×340×33', finishedQty: 203,
  sticks: [{ nanKey: '1200×340×18', sticks: 406 }]
};
check('R3: chỉ Thành phẩm + đầu vào là VÁN THÔ → vẫn lấy thể tích thành phẩm',
  Math.abs(press.pressRecordVolumeOf(rBoard) - (1200 * 340 * 33 / 1e9) * 203) < 1e-9 &&
  press.pressRecordVolumeBasisOf(rBoard) === 'thanhPham');

// 1250×18×7 → 1250×18×5 (3.000) + 1250×16×5 (1.000):
// bình quân gia quyền = (0,0001125×3000 + 0,0001×1000) ÷ 4000 = 0,000109375 m³
const unitBt = press.pressStickUnitVolOf('1250×18×7');
check('R4: thể tích 1 thanh lấy theo SAU BÀO TINH (0,000109375 m³ — không phải thanh thô 0,0001575)',
  Math.abs(unitBt - 0.000109375) < 1e-12 &&
  Math.abs(unitBt - 0.0001575) > 1e-9);

const rIn = { id: 'r-in', vanTho: [], fpDim: '', finishedQty: 0, sticks: [{ nanKey: '1250×18×7', sticks: 1080 }] };
check('R5: KHÔNG có đầu ra → m³ = ĐẦU VÀO theo thanh đã bào tinh (1080 × 0,000109375 = 0,118125)',
  Math.abs(press.pressRecordVolumeOf(rIn) - 0.118125) < 1e-9 &&
  press.pressRecordVolumeBasisOf(rIn) === 'dauVao');
check('R5b: lượt "Bào thanh" bị LOẠI khỏi nguồn quy đổi (nếu lọt vào, thể tích đã khác)',
  press.pressBaoTinhOutOfStick('1250×18×7').every(o => o.outKey !== '1250×999×999'));

// Ô đầu vào ghi NHIỀU cỡ (dữ liệu thật) → thể tích = tổng thể tích các cỡ
const multiKey = '1250 x 22 x 10 ; 1250 x 22 x 8';
const unitMulti = press.pressStickUnitVolOf(multiKey);
check('R6: ô nhiều cỡ → thể tích 1 thanh = bình quân các cỡ (0,0002475 m³)',
  Math.abs(unitMulti - 0.0002475) < 1e-12 &&
  press.parseDimListLoose(multiKey).length === 2);
check('R6b: tổng thể tích đầu vào ô nhiều cỡ = 2.052 × 0,0002475 = 0,50787 m³ (không đếm trùng)',
  Math.abs(press.pressInputVolumeOf({ sticks: [{ nanKey: multiKey, sticks: 2052 }] }) - 0.50787) < 1e-9);

// (A) DỮ LIỆU MỚI: mỗi cỡ 1 ô SỐ LƯỢNG RIÊNG → tổng = Σ thể tích từng cỡ
const twoSizes = [
  { dim: '1250×24×8', qty: 1000 },
  { dim: '1250×24×10', qty: 2000 }
];
check('R6c: SL riêng từng cỡ → 1.000×0,00024 + 2.000×0,00030 = 0,84 m³',
  Math.abs(press.pressStickVolOf('', twoSizes) - 0.84) < 1e-9);
check('R6d: bản ghi 2 dòng sticks (1.000 + 2.000) → thể tích đầu vào 0,84 m³',
  Math.abs(press.pressInputVolumeOf({ sticks: [
    { nanKey: '1250×24×8', sticks: 1000 },
    { nanKey: '1250×24×10', sticks: 2000 }
  ] }) - 0.84) < 1e-9);

// ── Mô phỏng DOM: tách ô số lượng theo từng cỡ + giữ số đã nhập ──
// Phân loại Ép Ván: ván thô có TP luôn t2; thanh thô + TP là t1; trùng vtDim đã ghi là t3
state.pressRecords = [
  {
    id: 'r-vt-prior', date: '2026-09-22', year: 2026, week: '2026-W39',
    productId: '', productName: '', fpDim: '', finishedQty: 0,
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 3 }],
    sticks: [{ nanKey: '1250×18×7', sticks: 100 }]
  },
  {
    id: 'r-vt-tp', date: '2026-09-23', year: 2026, week: '2026-W39',
    productId: '', productName: '', fpDim: '1000×1000×1000', finishedQty: 2,
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 1 }],
    sticks: [{ nanKey: '1250×18×7', sticks: 100 }]
  }
];
press.renderPressChart();
const rDs = state.pressChartInstance.config.data.datasets;
check('R11a: vt output + TP → t2 only, TP vẫn nằm cột phải',
  JSON.stringify(rDs[0].data) === JSON.stringify([0, 0]) &&
  JSON.stringify(rDs[1].data) === JSON.stringify([3, 1]) &&
  JSON.stringify(rDs[2].data) === JSON.stringify([0, 0]) &&
  rDs[3].data[1] === 2);
const knownKeys = press.pressKnownVanThoInputKeysOf(state.pressRecords);
check('R11b: helper trả key ván thô đã ghi',
  knownKeys.includes('1000×1000×1000'));
check('R11c: thanh-thô input + TP → t1',
  press.pressRecordChartClassificationOf({
    vanTho: [], fpDim: '1000×1000×1000', finishedQty: 2,
    sticks: [{ nanKey: '1250×18×7', sticks: 100 }]
  }, state.pressRecords) === 't1');
const knownTp = {
  vanTho: [], fpDim: '1000×1000×1000', finishedQty: 2,
  sticks: [{ nanKey: '1000x1000x1000', sticks: 100 }]
};
check('R11d: known ván thô input + TP → t3',
  press.pressRecordChartClassificationOf(knownTp, state.pressRecords) === 't3');

function fakeStickRow(key, total) {
  const sizes = [];
  const list = {
    hidden: true,
    _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = v;
      sizes.length = 0;
      const re = /data-size="([^"]+)"[^>]*value="([^"]*)"/g;
      let m;
      while ((m = re.exec(v))) {
        const dim = m[1];
        sizes.push({ value: m[2], getAttribute: () => dim });
      }
    }
  };
  const nanInp = { value: key };
  const totalInp = { value: String(total || ''), hidden: false };
  const label = { textContent: '' };
  const row = {
    dataset: {}, _sizes: sizes, _list: list, _total: totalInp, _label: label, _nan: nanInp,
    querySelector(sel) {
      if (sel === '.ps-nan') return nanInp;
      if (sel === '.ps-sticks') return totalInp;
      if (sel === '.ps-qty-list') return list;
      if (sel === '.ps-qty-label') return label;
      return null;
    },
    querySelectorAll(sel) { return sel === '.ps-size-qty' ? sizes : []; }
  };
  return row;
}
const r19Key = '1250x24x8 ; 1250x24x10';
const fk = fakeStickRow(r19Key, 3000);
press.syncPressStickQtyInputs(fk);
fk._sizes.length = 0;
fk._list.innerHTML = ['1250×24×8', '1250×24×10'].map(dim =>
  `<label class="ps-size-qty-row"><input type="number" class="ps-size-qty" data-size="${dim}" value="1500"></label>`
).join('') + '<div class="ps-qty-note">Chia đều tổng cũ</div>';
fk._total.hidden = true;
fk._label.textContent = 'Số lượng (từng cỡ)';
check('R19: ô nhiều cỡ → tách N ô SL riêng, chia đều tổng cũ 3.000 (1.500/1.500) + ghi chú',
  fk._sizes.length === 2 && fk._sizes[0].value === '1500' && fk._sizes[1].value === '1500' &&
  fk._total.hidden === true && fk._label.textContent.includes('từng cỡ') &&
  fk._list.innerHTML.includes('Chia đều tổng cũ'));
fk._sizes[0].value = '1000';
fk._sizes[1].value = '2000';
check('R20: sửa số từng cỡ → thể tích = 1.000×0,00024 + 2.000×0,00030 = 0,84 m³',
  Math.abs(press.pressStickVolOf('', press.readPressSizeQtys(fk)) - 0.84) < 1e-9);
fk._nan.value = '1250×24×8';
press.syncPressStickQtyInputs(fk);
check('R21: quay về 1 cỡ → cộng dồn số đã nhập vào ô Số lượng chung (3.000) + ẩn danh sách',
  fk._sizes.length === 0 && fk._total.hidden === false && fk._total.value === '3000' &&
  fk._label.textContent === 'Số lượng');
check('R6e: có lượt Bào tinh 1250×24×10 → 1250×22×8 thì tổng = 0,24 + 0,44 = 0,68 m³',
  (() => {
    state.xuong2BaoTinhRecords.push({ id: 'r-bt4', kind: 'tinh', date: '2026-09-20', inSizeKey: '1250×24×10', outSizeKey: '1250×22×8', qtyOk: 1700 });
    return Math.abs(press.pressStickVolOf('', twoSizes) - 0.68) < 1e-9;
  })());
const infoSizes = press.pressStickInfoHtml('1250×24×8 ; 1250×24×10', twoSizes);
check('R6f: form in từng cỡ "× 1.000 = 0,24 m³" · "× 2.000 = 0,44 m³" + tổng 0,68 m³',
  infoSizes.includes('1250×24×8') && infoSizes.includes('1.000') && infoSizes.includes('0,24 m³') &&
  infoSizes.includes('1250×24×10') && infoSizes.includes('2.000') && infoSizes.includes('0,44 m³') &&
  infoSizes.includes('Tổng thể tích đầu vào') && infoSizes.includes('0,68 m³'));
check('R6g: dữ liệu CŨ (chỉ có tổng SL) → ghi rõ "≈ ước tính — chia đều N cỡ"',
  press.pressStickInfoHtml(multiKey, 2052).includes('ước tính') &&
  press.pressStickInfoHtml(multiKey, 2052).includes('chia đều 2 cỡ'));



// Khối 3 dòng dưới mỗi dòng ĐẦU VÀO trong form
const infoBt = press.pressStickInfoHtml('1250×18×7', 1080);
check('R7: form hiện dòng 1 thanh thô + dòng 2 sau bào tinh (tồn BT) + dòng 3 thể tích đầu vào',
  infoBt.includes('Thanh thô') && infoBt.includes('1250×18×7') &&
  infoBt.includes('Sau bào tinh') && infoBt.includes('1250×18×5') &&
  infoBt.includes('tồn BT 3.000') && infoBt.includes('Thể tích đầu vào') &&
  infoBt.includes('0,1181'));
const infoNoBt = press.pressStickInfoHtml('999×99×9', 10);
check('R8: cỡ chưa có lượt Bào tinh → cảnh báo tạm tính theo kích thước đã ghi',
  infoNoBt.includes('Chưa có lượt Bào tinh') && infoNoBt.includes('tạm tính theo kích thước đã ghi'));
check('R9: mã không phải kích thước (A1) → không tính thể tích',
  press.pressStickInfoHtml('A1', 5).includes('không phải kích thước'));

// Thẻ ngày: chip CƠ SỞ TÍNH + số m³ của từng lượt
state.pressRecords = [rTp, rIn];
state.pressYearFilter = 'all';
state.pressWeekFilter = 'all';
state.pressChartWinStart = null;
state.pressNotes = [];
press.renderX2EpVanDayCards();
const rDayHtml = String(document.getElementById('x2-epv-day-cards').innerHTML || '');
check('R10: thẻ ngày in số m³ thành phẩm 0,17 + chip "m³ thành phẩm"',
  rDayHtml.includes('0,17 m³') && rDayHtml.includes('press-vol-basis') && rDayHtml.includes('m³ thành phẩm'));
check('R10b: lượt không có đầu ra → chip "m³ đầu vào (bào tinh)" + số 0,12 m³',
  rDayHtml.includes('m³ đầu vào (bào tinh)') && rDayHtml.includes('0,12 m³'));

// Cấu trúc form / sự kiện / CSS / cache
check('R12: form có ô tổng thể tích đầu vào (#press-input-vol-total · tính theo thanh đã bào tinh)',
  idxHtml.includes('id="press-input-vol-total"') && idxHtml.includes('THANH ĐÃ BÀO TINH'));
check('R13: events.js tính lại thể tích khi gõ SỐ LƯỢNG (.ps-sticks) và SỐ LƯỢNG TỪNG CỠ (.ps-size-qty)',
  eventsSrc.includes("cl.contains('ps-sticks')") && eventsSrc.includes("cl.contains('ps-size-qty')"));
check('R14: CSS có khối 3 dòng đầu vào + tổng thể tích + chip cơ sở tính',
  cssHtml.includes('.ps-bt-line') && cssHtml.includes('.press-input-vol-total') &&
  cssHtml.includes('.press-vol-basis'));
check('R15: sw.js cache hợp lệ khớp APP_VERSION để PWA không dùng bản cũ', (() => {
  const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const stSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (stSrc.match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('R16: ô nhiều cỡ có khung .ps-qty-list + N ô .ps-size-qty (hàm đồng bộ riêng)',
  pressSrc.includes('ps-qty-list') && pressSrc.includes('ps-size-qty') &&
  pressSrc.includes('function syncPressStickQtyInputs') && pressSrc.includes('function readPressSizeQtys'));
check('R17: lưu tách mỗi cỡ 1 dòng sticks (collectPressSticks) + nâng tối đa 6 dòng đầu vào',
  /readPressSizeQtys\(row\)/.test(pressSrc) && pressSrc.includes('Tối đa 6 dòng đầu vào'));
check('R18: CSS ô số lượng từng cỡ + ghi chú "chia đều tổng cũ"',
  cssHtml.includes('.ps-qty-list') && cssHtml.includes('.ps-size-qty') &&
  cssHtml.includes('.ps-qty-note'));

// ═══ S. NÚT "?" TRỢ GIÚP — HƯỚNG DẪN ĐIỀN + CÁCH TÍNH (17/10/2026) ═══════
check('S1: header thẻ Ép Ván có nút "?" (aria-haspopup=dialog)',
  idxHtml.includes('id="btn-epv-help"') && idxHtml.includes('aria-haspopup="dialog"'));
check('S2: form nhập lượt ép có nút "Hướng Dẫn" (#btn-press-help)',
  idxHtml.includes('id="btn-press-help"') && idxHtml.includes('Hướng Dẫn'));
check('S3: modal #modal-epv-help đủ khung + nút đóng + "Đã Hiểu"',
  idxHtml.includes('id="modal-epv-help"') && idxHtml.includes('id="epv-help-body"') &&
  idxHtml.includes('id="btn-close-epv-help"') && idxHtml.includes('id="btn-epv-help-ok"'));
check('S4: press.js có EPV_HELP + 3 hàm trợ giúp (đã export)',
  typeof press.EPV_HELP === 'string' && press.EPV_HELP.length > 500 &&
  typeof press.buildEpvHelpHtml === 'function' &&
  typeof press.openEpvHelp === 'function' && typeof press.closeEpvHelp === 'function');
check('S5: nội dung đủ 5 khối + ví dụ số THẬT (0,84 · 0,68 · 120% · 114,3%)',
  press.EPV_HELP.includes('Cách điền 1 lượt ép') && press.EPV_HELP.includes('Cách tính thể tích') &&
  press.EPV_HELP.includes('Công suất') && press.EPV_HELP.includes('Cách đọc biểu đồ') &&
  press.EPV_HELP.includes('Lỗi thường gặp') &&
  press.EPV_HELP.includes('0,84 m³') && press.EPV_HELP.includes('0,68 m³') &&
  press.EPV_HELP.includes('120%') && press.EPV_HELP.includes('114,3%') &&
  press.EPV_HELP.includes('KHÔNG cộng số lượng các cỡ rồi chia đều'));
check('S6: mở modal → đổ nội dung + .show; đóng → gỡ .show',
  (() => {
    press.openEpvHelp();
    const modal = document.getElementById('modal-epv-help');
    const okOpen = modal.classList.contains('show') &&
      String(document.getElementById('epv-help-body').innerHTML).includes('Cách tính thể tích');
    press.closeEpvHelp();
    return okOpen && !modal.classList.contains('show');
  })());
check('S7: events.js nối 2 nút mở + 2 nút đóng + Esc + bấm nền mờ',
  eventsSrc.includes("safeOn('btn-epv-help'") && eventsSrc.includes("safeOn('btn-press-help'") &&
  eventsSrc.includes("safeOn('btn-close-epv-help'") && eventsSrc.includes("safeOn('btn-epv-help-ok'") &&
  eventsSrc.includes("closeEpvHelp"));
check('S8: CSS modal trợ giúp (.epv-help-card · bảng ví dụ · chip · ghi chú)',
  cssHtml.includes('.epv-help-card') && cssHtml.includes('#epv-help-body') &&
  cssHtml.includes('.epv-help-ex') && cssHtml.includes('.epv-help-chip') &&
  cssHtml.includes('.epv-help-note'));

// ── T. LỰC ÉP DẠNG KHOẢNG "8-10" MPa (19/10/2026) ───────────────
// Cho phép nhập 1 số (18) hoặc 1 khoảng (8-10 = từ 8 đến 10 MPa). Lưu forceH =
// cận dưới (SỐ, tương thích dữ liệu cũ) + forceHMax = cận trên (chỉ khi là khoảng).
console.log('--- T. LỰC ÉP: NHẬP 1 SỐ HOẶC KHOẢNG (8-10) ---');
const utils = await import('../js/utils.js');
const r810 = utils.parseNumRange('8-10');
check('T1: parse "8-10" → min 8 · max 10 · isRange true',
  r810.ok && !r810.empty && r810.min === 8 && r810.max === 10 && r810.isRange === true);
check('T2: nhận dấu – ~ ÷ và chữ "đến" (8 – 10 · 8~10 · 8÷10 · 8 đến 10)',
  ['8 – 10', '8~10', '8÷10', '8 đến 10'].every(t => {
    const r = utils.parseNumRange(t);
    return r.ok && r.min === 8 && r.max === 10;
  }));
check('T3: "18" → 1 số (min = max = 18, isRange false)',
  (() => { const r = utils.parseNumRange('18'); return r.ok && r.min === 18 && r.max === 18 && r.isRange === false; })());
check('T4: thập phân kiểu Việt Nam "8,5-10,5" → 8,5 · 10,5',
  (() => { const r = utils.parseNumRange('8,5-10,5'); return r.ok && r.min === 8.5 && r.max === 10.5; })());
check('T5: từ chối số đầu > số sau ("10-8") + nêu cách sửa',
  (() => { const r = utils.parseNumRange('10-8'); return r.ok === false && /số đầu/.test(r.error); })());
check('T6: từ chối "abc" · "-5" · "8-" · "8-10-12"',
  ['abc', '-5', '8-', '8-10-12'].every(t => utils.parseNumRange(t).ok === false));
check('T7: để trống → ok + empty (không báo lỗi)',
  (() => { const r = utils.parseNumRange(''); return r.ok === true && r.empty === true; })());
check('T8: numRangeText: (8,10)="8-10" · (18,0)="18" · (8.5,10.5)="8,5-10,5" · (0,0)=""',
  utils.numRangeText(8, 10) === '8-10' && utils.numRangeText(18, 0) === '18' &&
  utils.numRangeText(8.5, 10.5) === '8,5-10,5' && utils.numRangeText(0, 0) === '');
check('T9: pressForceFieldsOf("8-10") → lưu forceH 8 + forceHMax 10',
  (() => { const f = press.pressForceFieldsOf('8-10'); return f.ok && f.forceH === 8 && f.forceHMax === 10; })());
check('T10: pressForceFieldsOf("18") → forceH 18, KHÔNG có forceHMax (như dữ liệu 1 số cũ)',
  (() => { const f = press.pressForceFieldsOf('18'); return f.ok && f.forceH === 18 && f.forceHMax === undefined; })());
check('T11: pressForceFieldsOf("10-8") → ok false + error rõ',
  (() => { const f = press.pressForceFieldsOf('10-8'); return f.ok === false && !!f.error; })());
check('T12: THẺ NGÀY hiện "Ép ngang 8-10 MPa"; dữ liệu cũ vẫn "Ép ngang 18 MPa"',
  press.pressTechTextOf({ forceH: 8, forceHMax: 10 }).includes('Ép ngang 8-10 MPa') &&
  press.pressTechTextOf({ forceH: 18 }).includes('Ép ngang 18 MPa'));
check('T13: index.html 2 ô lực ép là type="text" (gõ được dấu "-") + có gợi ý .press-force-hint',
  /type="text"[^>]*id="press-force-h"/.test(idxHtml) &&
  /type="text"[^>]*id="press-force-v"/.test(idxHtml) &&
  !/id="press-force-h"[^>]*type="number"/.test(idxHtml) &&
  idxHtml.includes('press-force-hint') && idxHtml.includes('VD 8-10'));
check('T14: submit dùng pressForceFieldsOf + ghi forceHMax/forceVMax; sửa lượt nạp numRangeText',
  pressSrc.includes('pressForceFieldsOf(') && pressSrc.includes('recordData.forceHMax') &&
  pressSrc.includes('recordData.forceVMax') &&
  pressSrc.includes('numRangeText(rec.forceH, rec.forceHMax)'));
check('T15: CSS .press-force-hint có trong styles.css', cssHtml.includes('.press-force-hint'));
check('T16: tick xanh cụm "Thông số KT" chấp nhận khoảng (pressSecFilled dùng parseNumRange)',
  pressSrc.includes('parseNumRange(val(id))'));

console.log(`\nKẾT QUẢ: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);

