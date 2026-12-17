// tests/capacity.test.mjs — Kiểm thử BẢNG TỔNG HỢP CÔNG SUẤT & HIỆU SUẤT
// (thẻ #capacity-card — đầu tab Tổng Quan, js/capacity.js):
//   • Khóa tuần ISO khớp materialWeekLabel + dịch tuần 2 chiều;
//   • Giờ đếm ĐÚNG 1 LẦN mỗi (công đoạn, ca) khi có ca; nếu không thì 1 lần/ngày;
//   • Công suất/Hiệu suất TUẦN = Σ sản lượng ÷ Σ giờ ÷ định mức tuần;
//   • Định mức TUẦN vắt 2 tháng = bình quân GIA QUYỀN theo sản lượng;
//   • Chọn Nan Thô bỏ lượt nan mua ngoài (external); Bào Thô chờ Chọn Nan Thô → "—";
//   • Than Hóa + Sấy: hiệu suất = giờ cần ÷ (giờ thực − sự cố) + ĐM phút/m³ mỗi lần;
//   • Ép Ván theo m³/h; Hiệu suất XƯỞNG bình quân gia quyền theo giờ + nút thắt;
//   • 3 tầng render (tuần → công đoạn → ngày) + đổi xưởng + thu gọn + nhớ UI;
//   • Sparkline SVG 8 tuần trên mini card; cấu trúc index.html/styles.css/sw.js.
'use strict';
import fs from 'node:fs';

// ─── Stubs môi trường (giống xuong2-bo-ong.test.mjs) ─────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove(){}, setAttribute(){}, removeAttribute(){}, getAttribute: () => null,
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
const approx = (a, b, eps = 1e-6) => Math.abs(Number(a) - Number(b)) < eps;

const { state, STORAGE_KEY_CAPACITY_UI } = await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'dashboard-view';

const mats = await import('../js/materials.js');
const x2 = await import('../js/xuong2.js');
const cap = await import('../js/capacity.js');

check('NGƯỠNG: 49,999 không đủ điều kiện; 50 và 51 đủ điều kiện',
  !cap.capEfficiencyIsEligible(49.999) &&
  cap.capEfficiencyIsEligible(50) &&
  cap.capEfficiencyIsEligible(51));

const indexedDisplayState = {
  hrAssignments: state.hrAssignments,
  hrEmployees: state.hrEmployees,
  hrPositions: state.hrPositions,
  materialRecords: state.materialRecords,
  xuong2BoluongRecords: state.xuong2BoluongRecords,
  xuong1CatOngRecords: state.xuong1CatOngRecords,
  pressRecords: state.pressRecords
};
let fullAssignmentFilterCalls = 0, fullAssignmentIterationCalls = 0;
const indexedDisplayAssignments = Array.from({ length: 15000 }, (_, i) => ({
  id: `indexed-noise-${i}`,
  date: `2026-09-${String((i % 28) + 1).padStart(2, '0')}`,
  department: 'Xưởng 2',
  positionId: 'indexed-unmatched-position',
  employeeId: 'indexed-worker',
  start: '07:00',
  end: '08:00'
}));
indexedDisplayAssignments.push(
  { id: 'indexed-x2', date: '2026-09-10', department: 'Xưởng 2', positionId: 'indexed-x2-position', employeeId: 'indexed-worker', start: '07:00', end: '08:00' },
  { id: 'indexed-x1', date: '2026-09-10', department: 'Xưởng 1', positionId: 'indexed-x1-position', employeeId: 'indexed-worker', start: '07:00', end: '08:00' },
  { id: 'indexed-press', date: '2026-09-10', department: 'Xưởng 2', positionId: 'indexed-press-position', employeeId: 'indexed-worker', start: '07:00', end: '08:00' }
);
state.hrAssignments = new Proxy(indexedDisplayAssignments, {
  get(target, property, receiver) {
    if (property === 'filter') return (...args) => {
      fullAssignmentFilterCalls++;
      return Array.prototype.filter.apply(target, args);
    };
    if (property === 'forEach') return (...args) => {
      fullAssignmentIterationCalls++;
      return Array.prototype.forEach.apply(target, args);
    };
    return Reflect.get(target, property, receiver);
  }
});
state.hrEmployees = [{ id: 'indexed-worker', name: 'Indexed Worker' }];
state.hrPositions = [
  { id: 'indexed-x2-position', name: 'Bốc Luồng', department: 'Xưởng 2' },
  { id: 'indexed-x1-position', name: 'Cắt Ống', department: 'Xưởng 1' },
  { id: 'indexed-press-position', name: 'Ép Ván', department: 'Xưởng 2' }
];
state.materialRecords = [];
state.xuong2BoluongRecords = [];
state.xuong1CatOngRecords = [];
state.pressRecords = [{ id: 'indexed-press-record', date: '2026-09-10', fpDim: '100x100x10', finishedQty: 1 }];
const indexedBoluongDisplay = x2.boluongDisplay({
  id: 'indexed-boluong', materialId: 'indexed-material', date: '2026-09-10',
  inputWeight: 100, qty: 100, workHours: 1
});
const indexedCatOngDisplay = x2.x1CatOngDisplay({
  id: 'indexed-cat-ong', materialId: 'indexed-material', date: '2026-09-10',
  inputWeight: 100, klDat: 100
});
const press = await import('../js/press.js');
const indexedPressSnapshot = press.epVanSnapshotOf('2026-09-10');
const indexedPressRows = cap.CAP_STAGES.find(stage => stage.id === 'epvan').rows();
check('HIỆU NĂNG: tra cứu bố trí công đoạn dùng chỉ mục theo ngày',
  fullAssignmentIterationCalls === 1 && fullAssignmentFilterCalls === 0 &&
  indexedBoluongDisplay.workerRows.some(row => row.name === 'Indexed Worker') &&
  indexedCatOngDisplay.workerRows.some(row => row.name === 'Indexed Worker') &&
  indexedPressSnapshot.hours === 1 && indexedPressRows.length === 1);
state.hrAssignments = indexedDisplayState.hrAssignments;
state.hrEmployees = indexedDisplayState.hrEmployees;
state.hrPositions = indexedDisplayState.hrPositions;
state.materialRecords = indexedDisplayState.materialRecords;
state.xuong2BoluongRecords = indexedDisplayState.xuong2BoluongRecords;
state.xuong1CatOngRecords = indexedDisplayState.xuong1CatOngRecords;
state.pressRecords = indexedDisplayState.pressRecords;

// ─── A. TUẦN ISO ──────────────────────────────────────────────
check('TUẦN: khóa tuần khớp materialWeekLabel (chuẩn chung của app)',
  cap.capWeekKeyOf('2026-09-10') === mats.materialWeekLabel('2026-09-10'));
const wk = cap.capWeekKeyOf('2026-09-10');
check('TUẦN: khóa đúng dạng YYYY-Wnn', /^\d{4}-W\d{2}$/.test(wk));
check('TUẦN: dịch −1 tuần rồi +1 tuần → về đúng khóa ban đầu',
  cap.capWeekShift(cap.capWeekShift(wk, -1), 1) === wk);
check('TUẦN: nhãn khoảng ngày dạng dd/MM – dd/MM',
  /^\d{2}\/\d{2} – \d{2}\/\d{2}$/.test(cap.capWeekRangeLabel(wk)));
check('TUẦN: số tuần khớp khóa', cap.capWeekNumOf(wk) === Number(wk.split('-W')[1]));

// helper: ISO từ nhãn khoảng tuần (dùng để tìm tuần vắt 2 tháng)
function isoFromRangeLabel(lbl, year) {
  const m = /^(\d{2})\/(\d{2}) – (\d{2})\/(\d{2})$/.exec(String(lbl || ''));
  if (!m) return null;
  return [`${year}-${m[2]}-${m[1]}`, `${year}-${m[4]}-${m[3]}`];
}

// ─── B. CẮT CHỌN: giờ đếm 1 LẦN/ngày + công suất/hiệu suất tuần ──
state.materialRecords = [
  { id: 'mat-a', type: 'Luồng cây xô', supplier: 'Nhà Tế', location: 'xuong-2', weight: 1000, date: '2026-09-10' },
  { id: 'mat-b', type: 'Luồng cây xô', supplier: 'Nhà Tế', location: 'xuong-2', weight: 500, date: '2026-09-10' },
  { id: 'mat-c', type: 'Luồng ống', supplier: 'Nhà Trung', location: 'xuong-2', weight: 800, date: '2026-09-11' }
];
state.xuong2CutRecords = [
  { id: 'c1', materialId: 'mat-a', date: '2026-09-10', cutHours: 5 },
  { id: 'c2', materialId: 'mat-b', date: '2026-09-10', cutHours: 5 },
  { id: 'c3', materialId: 'mat-c', date: '2026-09-11', cutHours: 4 }
];
const cutSt = cap.CAP_STAGES.find(s => s.id === 'cut');
const cutDays = cap.capStageDayRows(cutSt, wk);
check('CẮT: 2 ngày có dữ liệu trong tuần (10/09 và 11/09)', cutDays.length === 2);
check('CẮT: ngày 10/09 có 2 lượt nhưng GIỜ chỉ đếm 1 LẦN = 5h (không nhân đôi)',
  cutDays[0].turns === 2 && cutDays[0].hours === 5);
check('CẮT: sản lượng ngày 10/09 = 1.500 kg (đơn vị sản lượng kg, không còn xe)',
  Math.abs(cutDays[0].qty - 1500) < 1e-9);
const cutRow = cap.capStageWeekRow(cutSt, wk); // CHƯA có ĐM — dùng kiểm tra số thô
check('CẮT: tuần = 3 lượt · 2.300 kg · 9 giờ (5 + 4)',
  cutRow.turns === 3 && cutRow.qty === 2300 && cutRow.hours === 9);
check('CẮT: chưa có ĐM → hiệu suất tuần "—"', cutRow.eff == null);
// Dữ liệu CŨ khai 300 kg/h được giữ nguyên và hiệu suất so trực tiếp bằng kg/h
state.x2CapRates = { '2026-09': 300 };
const cutRowRated = cap.capStageWeekRow(cutSt, wk);
check('CẮT: công suất tuần = 2.300 kg ÷ 9h ≈ 255,56 kg/h',
  approx(cutRowRated.cap, 2300 / 9));
check('Cắt: ĐM 300 kg/h so trực tiếp công suất kg/h',
  approx(cutRowRated.rate, 300) &&
  approx(cutRowRated.eff, (2300 / 9) / 300 * 100, 1e-4));
check('EXPORT: 6 hàm đọc định mức đã export từ xuong2.js (1 nguồn chân lý)',
  typeof x2.capRateOf === 'function' && typeof x2.bulligRateOf === 'function' &&
  typeof x2.boOngRateOf === 'function' && typeof x2.baoThoRateOf === 'function' &&
  typeof x2.chonNanRateOf === 'function' && typeof x2.baoTinhRateOf === 'function');
check('EXPORT: helper đầu ra Lọc Thanh được export ở cả xuong2 và capacity',
  typeof x2.x1LocThanhOutputQtyOf === 'function' &&
  typeof cap.x1LocThanhOutputQtyOf === 'function');

// ─── LỌC THANG: đầu ra dùng qtyOk + qtyLoai, không dùng qtyIn ──
const savedLocThanhRecords = state.xuong1LocThanhRecords;
const savedX1Rates = state.x1Rates;
const locThanhTestDate = '2026-12-07';
const locThanhTestWeek = cap.capWeekKeyOf(locThanhTestDate);
state.xuong1LocThanhRecords = [{
  id: 'lt-cap-output-test',
  date: locThanhTestDate,
  qtyIn: 100,
  qtyOk: 60,
  qtyLoai: 10,
  workHours: 2
}];
state.x1Rates = Object.assign({}, state.x1Rates || {}, {
  locThanh: Object.assign({}, ((state.x1Rates || {}).locThanh || {}), { '2026-12': 50 })
});
const locThanhTestStage = cap.CAP_STAGES.find(s => s.id === 'x1locthanh');
const locThanhTestRow = cap.capStageWeekRow(locThanhTestStage, locThanhTestWeek);
check('LỌC THANG: qtyIn=100, qtyOk=60, qtyLoai=10 → tuần qty=70',
  locThanhTestRow.turns === 1 &&
  approx(locThanhTestRow.qty, 70));
check('LỌC THANG: công suất tuần 70kg ÷ 2h = 35kg/h; ĐM 50kg/h',
  approx(locThanhTestRow.cap, 35) &&
  approx(locThanhTestRow.rate, 50));
state.xuong1LocThanhRecords = savedLocThanhRecords;
state.x1Rates = savedX1Rates;

// ─── C. BỔ ỐNG: Định mức TUẦN vắt 2 tháng = bình quân theo sản lượng ──
let straddle = null;
{
  let cursor = cap.capWeekKeyOf('2026-09-05');
  for (let i = 0; i < 10 && !straddle; i++) {
    const pair = isoFromRangeLabel(cap.capWeekRangeLabel(cursor), cap.capWeekYearOf(cursor));
    if (pair && pair[0].slice(0, 7) !== pair[1].slice(0, 7)) straddle = { wk: cursor, d1: pair[0], d2: pair[1] };
    cursor = cap.capWeekShift(cursor, 1);
  }
}
check('TUẦN: tìm được tuần vắt 2 tháng quanh tháng 9/2026', !!straddle);
const boongSt = cap.CAP_STAGES.find(s => s.id === 'boong');
if (straddle) {
  state.xuong2BoOngRecords = [
    { id: 'b1', date: straddle.d1, inputOng: 600, workHours: 6 },
    { id: 'b2', date: straddle.d2, inputOng: 400, workHours: 4 }
  ];
  const m1 = straddle.d1.slice(0, 7), m2 = straddle.d2.slice(0, 7);
  state.x2BoOngRates = { [m1]: 100, [m2]: 200 };
  const boongRow = cap.capStageWeekRow(boongSt, straddle.wk);
  check('BỔ ỐNG: định mức tuần = (600×100 + 400×200) ÷ 1.000 = 140 kg/h', approx(boongRow.rate, 140));
  check('BỔ ỐNG: công suất tuần = 1.000 ÷ 10 = 100 kg/h', approx(boongRow.cap, 100));
  check('BỔ ỐNG: hiệu suất tuần = 100 ÷ 140 ≈ 71,4%', approx(boongRow.eff, (100 / 140) * 100, 1e-4));
}

// ─── D. CHỌN NAN THÔ: bỏ lượt nan mua ngoài (external) ──────────
state.xuong2BaoThoRecords = [
  { id: 'bt-cap-cn', date: '2026-08-01', shiftIdx: null, workHours: 4 }
];
state.xuong2ChonNanThoRecords = [
  { id: 'cn1', baothoId: 'bt-cap-cn', date: '2026-09-10', dims: [1250, 80, 7], quantity: 200, shiftIdx: null, workHours: 4 },
  { id: 'cn2', date: '2026-09-10', dims: [1250, 80, 7], quantity: 100, external: true, workHours: 4 }
];
state.x2ChonNanRates = { '2026-09': 60 };
const cnSt = cap.CAP_STAGES.find(s => s.id === 'chonnan');
const cnRow = cap.capStageWeekRow(cnSt, wk);
check('CHỌN NAN: chỉ cộng phần sang Bào Thô (bỏ external) → 200 thanh · 2 lượt', cnRow.qty === 200 && cnRow.turns === 2);
check('CHỌN NAN: giờ đếm 1 lần/ngày = 4h', cnRow.hours === 4);
check('CHỌN NAN: hiệu suất = (200÷4) ÷ 60 ≈ 83,3%', approx(cnRow.eff, (200 / 4) / 60 * 100, 1e-4));

// ─── E. BÀO THÔ: chờ Chọn Nan Thô → sản lượng "—" (không bịa số) ──
state.xuong2BaoThoRecords = [
  { id: 'bt1', date: '2026-09-10', daiText: '1250', rongText: '80', dayText: '12', workHours: 3 },
  { id: 'bt-cap-cn', date: '2026-08-01', shiftIdx: null, workHours: 4 }
];
state.x2BaoThoRates = {}; // chưa khai định mức
const bthSt = cap.CAP_STAGES.find(s => s.id === 'baotho');
const bthRow = cap.capStageWeekRow(bthSt, wk);
check('BÀO THÔ: chưa link Chọn Nan Thô → qty null (không bịa số)', bthRow.qty == null && bthRow.qtyKnown === false);
check('BÀO THÔ: công suất + hiệu suất đều "—"', bthRow.cap == null && bthRow.eff == null);

// ─── E1. CÔNG ĐOẠN GHI SẢN LƯỢNG THEO CA: tổng giờ phải cộng theo CA ──
const shiftDate = '2026-09-11';
const shiftWeek = cap.capWeekKeyOf(shiftDate);
const baselineBoOngRecords = state.xuong2BoOngRecords;
const baselineBoOngRates = state.x2BoOngRates;
const baselineBaoThoRecords = state.xuong2BaoThoRecords;
const baselineBaoThoRates = state.x2BaoThoRates;
const baselineChonNanRecords = state.xuong2ChonNanThoRecords;
const baselineChonNanRates = state.x2ChonNanRates;
state.hrAssignments = [];
state.xuong2BoOngRecords = [
  { id: 'bo-s0a', date: shiftDate, shiftIdx: 0, inputOng: 500, workHoursHC: 10.5, workHoursTC: 0 },
  { id: 'bo-s0b', date: shiftDate, shiftIdx: 0, inputOng: 300, workHoursHC: 10.5, workHoursTC: 0 },
  { id: 'bo-s1', date: shiftDate, shiftIdx: 1, inputOng: 1200, workHoursHC: 5.5, workHoursTC: 0 }
];
state.x2BoOngRates = { '2026-09': 100 };
const boOngShiftDays = cap.capStageDayRows(boongSt, shiftWeek);
const boOngShiftRow = cap.capStageWeekRow(boongSt, shiftWeek);
check('BỔ ỐNG: ngày ghi riêng 2 ca → chi tiết có 2 hàng ca, giờ của ca lặp nhiều lượt chỉ đếm 1 lần',
  boOngShiftDays.length === 2 &&
  boOngShiftDays[0].shiftIdx === 0 && boOngShiftDays[0].turns === 2 &&
  boOngShiftDays[0].qty === 800 && boOngShiftDays[0].hours === 10.5 &&
  boOngShiftDays[1].shiftIdx === 1 && boOngShiftDays[1].qty === 1200 &&
  boOngShiftDays[1].hours === 5.5);
check('BỔ ỐNG: tổng tuần chia 2.000 kg cho tổng 16h (không chỉ 10,5h ca ngày)',
  boOngShiftRow.qty === 2000 && boOngShiftRow.hours === 16 &&
  approx(boOngShiftRow.cap, 125) && approx(boOngShiftRow.eff, 125));
const baselineStageIncidents = state.x2StageIncidents;
const baselineIncidentReports = state.x2IncidentReports;
state.x2StageIncidents = { 'boong|2026-09-11': 2 };
state.x2IncidentReports = [];
const boOngIncidentRow = cap.capStageWeekRow(boongSt, shiftWeek);
check('BỔ ỐNG: 2h sự cố theo ngày phân bổ theo tỉ lệ ca và chỉ trừ đúng 2h trong tổng kỳ',
  approx(boOngIncidentRow.days.reduce((sum, day) => sum + day.incident, 0), 2) &&
  approx(boOngIncidentRow.cap, 2000 / 14));
state.xuong2BoOngRecords = [
  { id: 'bo-no-hours-s0', date: shiftDate, shiftIdx: 0, inputOng: 500, workHoursHC: 0, workHoursTC: 0 },
  { id: 'bo-no-hours-s1', date: shiftDate, shiftIdx: 1, inputOng: 500, workHoursHC: 0, workHoursTC: 0 }
];
state.x2StageIncidents = { 'boong|2026-09-11': 1 };
const boOngNoHoursIncidentRow = cap.capStageWeekRow(boongSt, shiftWeek);
check('BỔ ỐNG: khi tổng giờ ca bằng 0, sự cố vẫn chỉ ghi một lần và không gây lỗi',
  approx(boOngNoHoursIncidentRow.days.reduce((sum, day) => sum + day.incident, 0), 1) &&
  boOngNoHoursIncidentRow.days[0].incident === 1 &&
  boOngNoHoursIncidentRow.days[1].incident === 0);
state.x2StageIncidents = baselineStageIncidents;
state.x2IncidentReports = baselineIncidentReports;

state.xuong2BaoThoRecords = [
  { id: 'bt-s0', date: shiftDate, shiftIdx: 0, daiText: '1250', rongText: '80', dayText: '12', workHoursHC: 10.5, workHoursTC: 0 },
  { id: 'bt-s1', date: shiftDate, shiftIdx: 1, daiText: '1250', rongText: '80', dayText: '12', workHoursHC: 5.5, workHoursTC: 0 }
];
state.xuong2ChonNanThoRecords = [
  { id: 'cn-bt-s0', date: shiftDate, baothoId: 'bt-s0', quantity: 800, cls: 'A', dims: [1250, 80, 12], unitVol: 0.0012, volume: 0.96, shiftIdx: 0 },
  { id: 'cn-bt-s1', date: shiftDate, baothoId: 'bt-s1', quantity: 400, cls: 'A', dims: [1250, 80, 12], unitVol: 0.0012, volume: 0.48, shiftIdx: 1 }
];
state.x2BaoThoRates = { '2026-09': 100 };
const bthShiftRow = cap.capStageWeekRow(bthSt, shiftWeek);
check('BÀO THÔ: tổng sản lượng liên kết theo ca chia cho tổng giờ của cả hai ca',
  bthShiftRow.qty === 1200 && bthShiftRow.hours === 16 && approx(bthShiftRow.cap, 75));

state.xuong2ChonNanThoRecords = [
  { id: 'cn-s0', baothoId: 'bt-s0', date: shiftDate, quantity: 800, cls: 'A', dims: [1250, 80, 12], shiftIdx: 0, workHoursHC: 10.5, workHoursTC: 0 },
  { id: 'cn-s1', baothoId: 'bt-s1', date: shiftDate, quantity: 400, cls: 'A', dims: [1250, 80, 12], shiftIdx: 1, workHoursHC: 5.5, workHoursTC: 0 }
];
state.x2ChonNanRates = { '2026-09': 100 };
const cnShiftRow = cap.capStageWeekRow(cnSt, shiftWeek);
check('CHỌN NAN: tổng hiệu suất dùng đủ giờ của hai ca',
  cnShiftRow.qty === 1200 && cnShiftRow.hours === 16 && approx(cnShiftRow.cap, 75));

state.xuong2BoOngRecords = [
  { id: 'bo-mixed-day', date: '2026-09-12', inputOng: 100, workHours: 9 },
  { id: 'bo-mixed-shift', date: '2026-09-12', shiftIdx: 1, inputOng: 200, workHoursHC: 5.5, workHoursTC: 0 }
];
const mixedBoOngDays = cap.capStageDayRows(boongSt, cap.capWeekKeyOf('2026-09-12'));
check('BỔ ỐNG: ngày trộn dữ liệu cũ và ghi ca vẫn gộp ngày, giữ giờ bản ghi đầu',
  mixedBoOngDays.length === 1 && mixedBoOngDays[0].shiftIdx == null &&
  mixedBoOngDays[0].qty === 300 && mixedBoOngDays[0].hours === 9);
state.xuong2BoOngRecords = baselineBoOngRecords;
state.x2BoOngRates = baselineBoOngRates;
state.xuong2BaoThoRecords = baselineBaoThoRecords;
state.x2BaoThoRates = baselineBaoThoRates;
state.xuong2ChonNanThoRecords = baselineChonNanRecords;
state.x2ChonNanRates = baselineChonNanRates;

// ─── F. THAN HÓA + SẤY: giờ cần ÷ (giờ thực − sự cố) ────────────
const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const stylesCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const swJs = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

state.batches = [
  { id: 'lot1', code: 'L-001', date: '2026-09-10', stage: 'say1', quantity: 1000, volume: 2, location: 'LS1' }
];
state.hrEmployees = [{ id: 'e1', name: 'Nguyễn Văn A', quitDate: '' }];
state.hrPositions = [
  { id: 'pth', name: 'Than hóa', department: 'Xưởng 2' },
  { id: 'pep', name: 'Ép ván X2', department: 'Xưởng 2' }
];
state.hrAssignments = [
  { id: 'a1', date: '2026-09-10', department: 'Xưởng 2', positionId: 'pth', employeeId: 'e1', start: '07:00', end: '11:00' },
  { id: 'a2', date: '2026-09-10', department: 'Xưởng 2', positionId: 'pep', employeeId: 'e1', start: '07:00', end: '11:00' }
];
state.x2SayTimes = {};
state.x2SayIncidents = {};
const saySt = cap.CAP_STAGES.find(s => s.id === 'say');
const sayDays = cap.capStageDayRows(saySt, wk);
check('THAN HÓA + SẤY: 1 công đoạn GỘP — KHÔNG còn 2 dòng "Sấy 1" / "Sấy 2" (18/10/2026)',
  !!saySt && saySt.label === 'Than Hóa + Sấy' &&
  cap.CAP_STAGES.filter(s => s.id === 'say1' || s.id === 'say2').length === 0);
check('THAN HÓA + SẤY: 2 m³ vào sấy ngày 10/09 → 1 lần (dữ liệu mới đếm theo lượt lưu/mặc định)',
  sayDays.length === 1 && sayDays[0].turns === 1 && approx(sayDays[0].qty, 2));
check('THAN HÓA + SẤY: giờ cần = 105 phút ÷ 60 = 1,75h', approx(sayDays[0].need, 105 / 60));
check('THAN HÓA + SẤY: giờ thực từ Bảng bố trí "Than hóa" = 4h HC (07:00–11:00, không vắt nghỉ trưa)', approx(sayDays[0].hours, 4));
const sayRow = cap.capStageWeekRow(saySt, wk);
check('THAN HÓA + SẤY: không có sự cố, 43,75% thấp hơn 50 nên hiệu suất kỳ = null',
  sayRow.eff == null && sayRow.effHours === 0);
check('THAN HÓA + SẤY: nhãn ĐM hiện đủ 2 công đoạn sấy (S1 · S2) + phút/lần "105\'"',
  String(sayRow.rateText).includes('S1') && String(sayRow.rateText).includes('S2') && String(sayRow.rateText).includes("105'"));
state.x2SayIncidents = { '2026-09-10': 1 };
const sayRow2 = cap.capStageWeekRow(saySt, wk);
check('THAN HÓA + SẤY: có sự cố 1h → hiệu suất = 1,75 ÷ (4 − 1) ≈ 58,3%', approx(sayRow2.eff, (1.75 / 3) * 100, 1e-4));
check('THAN HÓA + SẤY: giờ hợp lệ của sự cố = 3h',
  approx(sayRow2.effHours, 3));

// ─── G. ÉP VÁN: m³/h theo phân vị ÉP VÁN thật ───────────────────
state.pressRecords = [
  { id: 'p1', date: '2026-09-10', finishedQty: 20, vanTho: [{ vtDim: '1200x600x12', vtQty: 10 }] }
];
state.x2EpVanRates = { '2026-09': 0.03 };
const epSt = cap.CAP_STAGES.find(s => s.id === 'epvan');
const epRow = cap.capStageWeekRow(epSt, wk);
check('ÉP VÁN: thể tích tuần = 0,0864 m³ (10 tấm ván thô 1200×600×12)', approx(epRow.qty, 0.0864, 1e-6));
check('ÉP VÁN: giờ từ phân vị Ép = 4h', approx(epRow.hours, 4));
check('ÉP VÁN: hiệu suất = (0,0864÷4) ÷ 0,03 = 72%', approx(epRow.eff, 72, 1e-4));

// ─── H. HIỆU SUẤT XƯỞNG (tầng 1) = bình quân gia quyền theo giờ ──
const w = cap.capWorkshopWeekRow('x2', wk);
const eligibleStages = [cutRowRated, cnRow, sayRow2, epRow].filter(row =>
  row.eff != null && row.effHours > 0);
const expectedWsEff = eligibleStages.reduce((sum, row) => sum + row.eff * row.effHours, 0)
  / eligibleStages.reduce((sum, row) => sum + row.effHours, 0);
check('XƯỞNG: 5 công đoạn có dữ liệu / 10 công đoạn Xưởng 2 còn công suất', w.dataCount === 5 && w.stagesCount === 10);
check('XƯỞNG: tổng giờ = 9 + 4 + 3 + 4 + 4 = 24h (mỗi ngày mỗi CĐ đếm 1 lần)', approx(w.hours, 24));
check('XƯỞNG: 4 công Ä‘oạn có hiệu suất hợp lệ · 0 công Ä‘oạn đạt ≥100%', w.effCount === 4 && w.passCount === 0);
check('XƯỞNG: tổng giờ hợp lệ = 9 + 4 + 3 + 4 = 20h', approx(w.effHours, 20));
check('XƯỞNG: hiệu suất xưởng = bình quân gia quyền theo giờ hợp lệ', approx(w.eff, expectedWsEff, 1e-6));
check('XƯỞNG: nút thắt cổ chai = Than Hóa + Sấy (hiệu suất thấp nhất)', w.bottleneck && w.bottleneck.st.id === 'say');

// ─── I. RENDER 3 TẦNG + ĐỔI XƯỞNG + THU GỌN ─────────────────────
cap.setCapacityWeek(wk);
check('RENDER: nhãn xưởng mặc định "Xưởng 2"', document.getElementById('capacity-mode-label').textContent === 'Xưởng 2');
check('RENDER: nhãn tuần hiện "Tuần ..."', document.getElementById('capacity-week-label').textContent.includes('Tuần'));
check('RENDER: dải strip cũ đã ẩn; thẻ Hiệu suất mới thay thế',
  document.getElementById('cap-summary-strip').hidden === true &&
  document.getElementById('cap-visual-row').innerHTML.includes('cap-efficiency-card'));
const tbody = document.getElementById('capacity-week-rows');
check('RENDER: dòng tuần đang chọn mang data-cap-week-row', tbody.innerHTML.includes(`data-cap-week-row="${wk}"`));
check('RENDER: bảng tầng 1 có ít nhất 2 dòng tuần (tuần dữ liệu + tuần hiện tại)',
  (tbody.innerHTML.match(/data-cap-week-row=/g) || []).length >= 2);
check('RENDER: cột Nút thắt hiện đúng công đoạn thấp nhất', tbody.innerHTML.includes('Than Hóa + Sấy'));
cap.toggleCapacityWeekOpen(wk);
check('TẦNG 2: bấm tuần → xổ bảng công đoạn (có cột "Định mức tuần")', tbody.innerHTML.includes('Định mức tuần'));
check('TẦNG 2: có dòng Cắt Chọn kèm đơn vị kg/h',
  tbody.innerHTML.includes('Cắt Chọn') && tbody.innerHTML.includes('kg/h'));
check('TẦNG 2: dòng Bào Thô hiện "chưa có ĐM" (chưa khai định mức)', tbody.innerHTML.includes('chưa có ĐM'));
check('TẦNG 2: có cột So tuần trước + nút Mở thẻ công đoạn',
  tbody.innerHTML.includes('cap-delta') && tbody.innerHTML.includes('data-cap-open-card="x2-cut-card"'));
cap.toggleCapacityStageDays('cut');
check('TẦNG 3: bấm công đoạn → xổ khối NGÀY (cap-day-tr)', tbody.innerHTML.includes('cap-day-tr'));
check('TẦNG 3: ngày 10/09/26 · 1.500 kg · công suất ngày 300 kg/h',
  tbody.innerHTML.includes('10/09/26') && tbody.innerHTML.includes('1.500 kg') &&
  tbody.innerHTML.includes('300 kg/h'));
cap.toggleCapacityStageDays('cut');
check('TẦNG 3: bấm lần nữa → đóng khối ngày', !tbody.innerHTML.includes('cap-day-tr'));
// ─── K. ĐIỀU HƯỚNG TUẦN + ĐỔI XƯỞNG + THU GỌN + NHỚ UI ─────────
cap.setCapacityWeek(wk);
cap.shiftCapacityWeek(1);
check('ĐIỀU HƯỚNG: › sang tuần kế → tuần mới được chọn + tầng công đoạn tự xổ',
  state.capUi.week === cap.capWeekShift(wk, 1) && state.capUi.weekOpen === state.capUi.week);
check('ĐIỀU HƯỚNG: tuần không có dữ liệu → hiện thông báo (không bịa số)',
  document.getElementById('capacity-week-rows').innerHTML.includes('Không có lượt nào trong tuần này'));
cap.toggleCapacityWorkshop();
check('XƯỞNG 1: đổi xưởng → nhãn "Xưởng 1" + thẻ gắn class cap-ws-x1',
  document.getElementById('capacity-mode-label').textContent === 'Xưởng 1' &&
  document.getElementById('capacity-card').classList.contains('cap-ws-x1'));
check('XƯỞNG 1: bảng hiện thông báo "chưa có số liệu" (đã khai 3 công đoạn, chưa ghi lượt — KHÔNG bịa số)',
  document.getElementById('capacity-week-rows').innerHTML.includes('Xưởng 1 — chưa có số liệu.') &&
  document.getElementById('capacity-week-rows').innerHTML.includes('Cắt Ống · Sấy Sinh · Bốc'));
check('XƯỞNG 1: sổ đăng ký đã có 7 công đoạn X1 · chưa có tuần dữ liệu nào',
  cap.capStagesOf('x1').length === 7 && cap.capWeekRowsFor('x1').length === 0);
cap.toggleCapacityWorkshop();
check('XƯỞNG 2: đổi lại → nhãn "Xưởng 2"', document.getElementById('capacity-mode-label').textContent === 'Xưởng 2');
cap.toggleCapacityCollapse();
check('THU GỌN: thân thẻ ẩn + nút thành "Mở rộng"',
  document.getElementById('capacity-body').hidden === true &&
  document.getElementById('cap-toggle-label').textContent === 'Mở rộng');
cap.toggleCapacityCollapse();
check('THU GỌN: mở lại thân thẻ', document.getElementById('capacity-body').hidden === false);
cap.setCapacityWeek(wk);
const savedUi = JSON.parse(localStorage.getItem(STORAGE_KEY_CAPACITY_UI) || '{}');
check('NHỚ UI: trạng thái đã lưu theo máy (xưởng + tuần đang xem)',
  savedUi.ws === 'x2' && savedUi.week === wk);
localStorage.setItem(STORAGE_KEY_CAPACITY_UI, JSON.stringify({ ws: 'x9', week: 'khong-hop-le', collapsed: 'yes' }));
cap.loadCapacityUi();
check('NHỚ UI: dữ liệu rác tự về mặc định an toàn (x2 · week rỗng · không thu gọn)',
  state.capUi.ws === 'x2' && state.capUi.week === '' && state.capUi.collapsed === false);
cap.setCapacityWeek(wk); // nạp lại tuần dữ liệu cho các kiểm thử sau

// ─── L. SPARKLINE HIỆU SUẤT 8 TUẦN TRÊN MINI CARD ───────────────
cap.renderX2MiniSparklines();
check('SPARK: thẻ Cắt Chọn có SVG + số % tuần này',
  document.getElementById('x2-mini-spark-cut').innerHTML.includes('cap-spark-svg') &&
  document.getElementById('x2-mini-spark-cut').innerHTML.includes('cap-spark-val'));
check('SPARK: thẻ Bullig chưa có dữ liệu → "chưa có ĐM" (không bịa số)',
  document.getElementById('x2-mini-spark-bullig').innerHTML.includes('cap-spark-none'));
check('SPARK: thẻ Than Hóa + Sấy có sparkline (dòng gộp có hiệu suất)',
  document.getElementById('x2-mini-spark-than-hoa').innerHTML.includes('cap-spark-svg'));
const sparkCut = cap.capSparkSeries(['cut']);
check('SPARK: chuỗi 8 tuần · phần tử CUỐI là tuần có dữ liệu có hiệu suất',
  sparkCut.length === 8 && sparkCut[7].eff != null);
check('SPARK: 8 chổ gắn sparkline đều có trong index.html (8 thẻ launcher có dữ liệu)',
  ['cut', 'bo-ong', 'bao-tho', 'chon-nan-tho', 'than-hoa', 'bao-tinh', 'ep-van', 'bullig']
    .every(k => indexHtml.includes(`id="x2-mini-spark-${k}"`)));

// ─── M. CẤU TRÚC + SỔ ĐĂNG KÝ ───────────────────────────────────
check('CẤU TRÚC (index.html): thẻ tổng hợp đủ nút (đổi xưởng · tuần · thu gọn · bảng tuần)',
  indexHtml.includes('id="capacity-card"') && indexHtml.includes('id="capacity-week-rows"') &&
  indexHtml.includes('id="capacity-mode-toggle"') && indexHtml.includes('id="btn-toggle-capacity"') &&
  indexHtml.includes('id="capacity-week-prev"') && indexHtml.includes('id="capacity-week-next"'));
check('CẤU TRÚC (index.html): thẻ tổng hợp đặt TRƯỚC thẻ biểu đồ gộp #plan-vs-press-card (lãnh đạo thấy đầu tiên)',
  indexHtml.indexOf('id="capacity-card"') >= 0 &&
  indexHtml.indexOf('id="capacity-card"') < indexHtml.indexOf('id="plan-vs-press-card"'));
check('CẤU TRÚC (index.html): chữ nút toolbar bọc .cap-btn-text để gọn trên điện thoại (desktop vẫn hiện)',
  indexHtml.includes('class="cap-btn-text">Biểu đồ') && indexHtml.includes('class="cap-btn-text">Bảng dữ liệu') &&
  indexHtml.includes('class="cap-btn-text">In báo cáo') && indexHtml.includes('id="cap-toggle-label"') &&
  indexHtml.includes('id="cap-view-visual"') && indexHtml.includes('id="btn-cap-print"'));
check('CẤU TRÚC (styles.css): khối CSS thẻ tổng hợp + sparkline + màu ngưỡng',
  stylesCss.includes('.cap-mode-btn') && stylesCss.includes('.cap-spark-svg') &&
  stylesCss.includes('.cap-eff-good') && stylesCss.includes('.cap-eff-low'));
check('CẤU TRÚC (styles.css): điện thoại ẩn chữ cụm Biểu đồ/Bảng + In/Thu gọn, giữ chữ Tuần/Tháng',
  stylesCss.includes('.cap-view-toggle .cap-btn-text') && stylesCss.includes('display: none') &&
  stylesCss.includes('.cap-period-toggle .pv-unit-btn'));
check('LAYOUT: thẻ Giờ làm có KPI dọc và biểu đồ HC/TC',
  stylesCss.includes('grid-template-columns: minmax(0, 1fr) minmax(0, 2fr)') &&
  stylesCss.includes('.cap-hours-kpis') && stylesCss.includes('flex-direction: column'));
check('CẤU TRÚC (sw.js): APP_SHELL có js/capacity.js', swJs.includes("'./js/capacity.js'"));
check('CẤU TRÚC (sw.js): CACHE_NAME hợp lệ và khớp APP_VERSION', (() => {
  const s = (swJs.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('SỔ ĐĂNG KÝ: Cắt Ván và Bào Ván không còn dòng công suất; còn 10 dòng Xưởng 2 · 7 thao tác Xưởng 1',
  cap.capStagesOf('x2').length === 10 && cap.capStagesOf('x1').length === 7 &&
  !cap.capStagesOf('x2').some(s => String(s.id).startsWith('catvan_') || String(s.id).startsWith('baovan_')) &&
  cap.capStagesOf('x1').map(s => s.id).join(',') ===
    'x1catong,x1saysinh,x1boc,x1locong,x1catmat,x1bo,x1locthanh');
check('SỔ ĐĂNG KÝ: mỗi công đoạn khai đủ đơn vị + thẻ gốc ở tab Công Đoạn (cardId) + xưởng đúng',
  cap.CAP_STAGES.every(s => s.cardId && s.unit && s.unitQty &&
    (s.ws === 'x2' || (s.ws === 'x1' && s.cardId.startsWith('x1-')))) &&
  cap.CAP_STAGES.filter(s => s.ws === 'x1').every(s => s.cardId.startsWith('x1-')));

// ─── N. CHẾ ĐỘ "BIỂU ĐỒ" ⇄ "BẢNG DỮ LIỆU" + 4 WIDGET TRỰC QUAN ──
state.capUi.chartStage = '';
cap.setCapacityWeek(wk); // render lại với tuần dữ liệu (chế độ mặc định)
const visualRow = document.getElementById('cap-visual-row');
check('CHẾ ĐỘ: mặc định là "Biểu đồ" (visual)', state.capUi.view === 'visual');
check('CHẾ ĐỘ: nút "Biểu đồ" đang active, nút "Bảng" không',
  document.getElementById('cap-view-visual').classList.contains('active') &&
  !document.getElementById('cap-view-table').classList.contains('active'));
const wEffNow = cap.capWorkshopWeekRow('x2', wk);
check('CARDS: có 3 thẻ mới Hiệu suất · Giờ · Lao động',
  visualRow.innerHTML.includes('cap-efficiency-card') &&
  visualRow.innerHTML.includes('cap-hours-card') &&
  visualRow.innerHTML.includes('cap-labor-card'));
check('CARDS: nút thắt đúng công đoạn Than Hóa + Sấy',
  visualRow.innerHTML.includes('Nút thắt') && visualRow.innerHTML.includes('Than Hóa + Sấy'));
check('CARDS: chọn công đoạn bằng selector mới, không còn data-cap-rank',
  visualRow.innerHTML.includes('data-cap-open-stage') &&
  !visualRow.innerHTML.includes('data-cap-rank'));
check('GỠ BẢN ĐỒ NHIỆT: dải trực quan KHÔNG còn lưới nhiệt (đã bỏ 21/10/2026 để tiết kiệm diện tích)',
  !visualRow.innerHTML.includes('data-cap-heat') && !visualRow.innerHTML.includes('cap-heat'));
check('ĐÃ BỎ CHART 8 TUẦN (11/2026 — không dùng): dải trực quan KHÔNG còn panel biểu đồ công đoạn',
  !visualRow.innerHTML.includes('cap-stage-chart-panel') && !visualRow.innerHTML.includes('id="cap-stage-chart"'));
check('ĐÃ BỎ CHART 8 TUẦN: instance biểu đồ công đoạn không còn được tạo ở chế độ Biểu đồ',
  state.capacityStageInstance == null);
check('ĐÃ BỎ CHART 8 TUẦN: bấm chip công đoạn không crash (panel đã bỏ, mở thẻ qua events)',
  (cap.selectCapacityStage('cut'), cap.selectCapacityStage('cut'), state.capacityStageInstance == null));
cap.setCapacityWeek(wk); // quay lại tuần dữ liệu
check('ĐÃ BỎ CHART 8 TUẦN: sau khi đổi kỳ, dải trực quan vẫn không có panel biểu đồ',
  !visualRow.innerHTML.includes('cap-stage-chart-panel'));
// Chuyển sang chế độ BẢNG DỮ LIỆU
cap.setCapacityView('table');
check('CHẾ ĐỘ: nút "Bảng dữ liệu" active + dải trực quan ẨN và RỖNG (tránh 2 canvas cùng id)',
  document.getElementById('cap-view-table').classList.contains('active') &&
  document.getElementById('cap-visual-row').hidden === true &&
  document.getElementById('cap-visual-row').innerHTML === '');
check('CHẾ ĐỘ: bảng 3 tầng hiện lại (table-wrap không ẩn)', document.getElementById('cap-table-wrap').hidden === false);
cap.toggleCapacityWeekOpen(wk); // mở tầng công đoạn của tuần dữ liệu
cap.toggleCapacityStageDays('cut');
check('CHẾ ĐỘ BẢNG: tầng 2 mở → KHÔNG còn biểu đồ 8 kỳ (đã gỡ 27/11/2026)',
  !document.getElementById('capacity-week-rows').innerHTML.includes('cap-chart-tr') && !state.capacityStageInstance);
cap.toggleCapacityStageDays('cut');
const savedView = JSON.parse(localStorage.getItem(STORAGE_KEY_CAPACITY_UI) || '{}');
check('NHỚ UI: chế độ "Bảng dữ liệu" đã lưu theo máy', savedView.view === 'table');
cap.setCapacityView('visual');
const savedView2 = JSON.parse(localStorage.getItem(STORAGE_KEY_CAPACITY_UI) || '{}');
check('CHẾ ĐỘ: quay lại "Biểu đồ" → dải 4 thẻ, KHÔNG còn panel biểu đồ 8 tuần',
  savedView2.view === 'visual' && document.getElementById('cap-visual-row').hidden === false &&
  visualRow.innerHTML.includes('cap-efficiency-card') &&
  visualRow.innerHTML.includes('cap-hours-card') &&
  visualRow.innerHTML.includes('cap-labor-card') &&
  !visualRow.innerHTML.includes('cap-heat') && !visualRow.innerHTML.includes('cap-stage-chart-panel'));
const dashJs = fs.readFileSync(new URL('../js/dashboard.js', import.meta.url), 'utf8');
const capJs = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const laborCardSource = capJs.slice(capJs.indexOf('function capLaborCard'), capJs.indexOf('function capLaborChartCard'));
const laborChartCanvasPos = capJs.indexOf("const laborCanvas = document.getElementById('cap-labor-chart')");
const laborChartSource = capJs.slice(laborChartCanvasPos, capJs.indexOf('state.capacityLaborInstance', laborChartCanvasPos));
check('QC LAO ĐỘNG: helper nhân sự bộ phận đã export',
  typeof cap.capDepartmentEmployeeIds === 'function');
check('QC LAO ĐỘNG: thẻ QC dùng nhân sự theo bộ phận và không lấy workforce từ record QC',
  laborCardSource.includes('capDepartmentEmployeeIds(ws, periodEffective || periodRange)') &&
  laborCardSource.includes('capDeptHeadcountOf(ws, periodEffective || periodRange) || ids.size') &&
  !laborCardSource.includes('capQcEmployeeIds(records)'));
check('QC LAO ĐỘNG: biểu đồ QC dùng chung capLaborPeriodMetrics, không dùng record QC',
  laborChartSource.includes('const m = capLaborPeriodMetrics(ws, k, mode)') &&
  laborChartSource.includes('workforce: m.headcount') &&
  laborChartSource.includes('attendance: m.rate') &&
  laborChartSource.includes('present: m.workDaysDone') &&
  laborChartSource.includes('scheduled: m.capacity') &&
  !laborChartSource.includes('capQcEmployeeIds'));
check('QC LAO ĐỘNG: ghép xưởng và fallback chuyên cần dùng capDeptMatchesWorkshop',
  capJs.includes('const wsMatch = capDeptMatchesWorkshop(dept, ws);') &&
  laborCardSource.includes('if (capDeptMatchesWorkshop(e.department, ws))') &&
  capJs.includes('if (capDeptMatchesWorkshop(e.department, ws)) fallbackIds.add(String(e.id));') &&
  capJs.includes('if (capDeptMatchesWorkshop(e.department, ws)) fallback.add(String(e.id));'));
const savedQcEmployees = state.hrEmployees;
state.hrEmployees = [
  { id: 'qc-ok', name: 'QC OK', department: 'QC', status: 'active', joinDate: '2026-09-01' },
  { id: 'qc-late', name: 'QC Late', department: 'QC', status: 'active', joinDate: '2026-09-20' },
  { id: 'qc-left', name: 'QC Left', department: 'QC', status: 'active', quitDate: '2026-09-05' },
  { id: 'x2-ok', name: 'X2 OK', department: 'Xưởng 2', status: 'active', joinDate: '2026-09-01' }
];
const qcIds = cap.capDepartmentEmployeeIds('qc', { from: '2026-09-10', to: '2026-09-16' });
check('QC LAO ĐỘNG: helper chỉ lấy nhân sự QC đang hiệu lực trong khoảng',
  qcIds.size === 1 && qcIds.has('qc-ok') && !qcIds.has('qc-late') && !qcIds.has('qc-left'));
state.hrEmployees = savedQcEmployees;
check('LAYOUT: hiệu suất tự xuống nhiều hàng và có sản lượng cả kỳ',
  stylesCss.includes('.cap-stage-eff-list') &&
  stylesCss.includes('grid-auto-rows') &&
  stylesCss.includes('.cap-efficiency-card'));
check('CẤU TRÚC (index.html): nút chuyển chế độ + khối trực quan (canvas do JS dựng)',
  indexHtml.includes('data-cap-view="visual"') && indexHtml.includes('data-cap-view="table"') &&
  indexHtml.includes('id="cap-visual-row"') && indexHtml.includes('id="cap-table-wrap"'));
check('CẤU TRÚC (capacity.js): KHÔNG còn panel biểu đồ 8 kỳ / plugin vạch 100% (đã gỡ 27/11/2026)',
  !capJs.includes('id="cap-stage-chart"') && !capJs.includes("id: 'capTargetLine'"));
check('CẤU TRÚC (dashboard.js): KHÔNG còn tham chiếu canvas #cap-stage-chart',
  dashJs.includes('.capacity-card') && !dashJs.includes('#cap-stage-chart'));
check('CẤU TRÚC (styles.css): CSS widget trực quan + cảnh báo quá hạn + fullscreen thẻ tổng hợp',
  stylesCss.includes('.cap-stale-head') && stylesCss.includes('.planning-card.capacity-card:fullscreen') &&
  stylesCss.includes('.cap-visual-row') && !stylesCss.includes('.cap-heat-cell'));

// ─── O. NÚT CHẾ ĐỘ TƯƠNG PHẢN · KÉO NGANG NHIỆT · MÀU TAB ĐANG CHỌN ──
check('NÚT CHẾ ĐỘ: nút chưa chọn = chữ ĐẬM (không còn chữ trắng khó thấy)',
  stylesCss.includes('.pv-unit-btn {') &&
  stylesCss.includes('color: var(--text-main); /* chữ ĐẬM — đọc rõ trên nền thẻ sáng/khaki */'));
check('NÚT CHẾ ĐỘ: nút đang chọn nổi gradient xanh teal + chữ trắng',
  stylesCss.includes('.pv-unit-btn.active') &&
  stylesCss.includes('background: linear-gradient(135deg, #0f766e, #0369a1)'));
check('GỠ BẢN ĐỒ NHIỆT: KHÔNG còn CSS lưới nhiệt / kéo ngang nhiệt (đã bỏ 21/10/2026)',
  !stylesCss.includes('.cap-heat-grid') && !stylesCss.includes('.cap-heat-dragging') &&
  !stylesCss.includes('.cap-heat-cell') && !capJs.includes('capAttachHeatDrag'));
check('GỠ BẢN ĐỒ NHIỆT: KHÔNG còn markup/handler ô nhiệt trong capacity.js + events.js',
  !capJs.includes('data-cap-heat') && !capJs.includes('capHeatHtml') &&
  !fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8').includes('data-cap-heat'));
check('TAB: bỏ ép màu xanh lá #2e7d32 cho tab đang chọn ở theme hiện tại',
  !stylesCss.includes('body[data-theme="night"] .nav-btn.active') &&
  !stylesCss.includes('#2e7d32;\n  text-shadow'));
check('TAB: tab Nhân Sự có màu đặc trưng riêng (hổ phách) + bỏ accent tab đã xóa',
  stylesCss.includes('data-target="hr-view"') && stylesCss.includes('--tab-accent: #d97706') &&
  !stylesCss.includes('data-target="press-view"'));


// ─── Q. THẺ LAO ĐỘNG / CHẤM CÔNG: ĐẾM ĐƠN + 3 TẦNG TRẠNG THÁI + 2 BIỂU ĐỒ ──
state.hrLeaves = [
  { id: "l1", from: "2026-09-07", to: "2026-09-07", status: "pending" },
  { id: "l2", from: "2026-09-08", to: "2026-09-08", status: "pending" },
  { id: "l3", from: "2026-09-09", to: "2026-09-09", status: "pending" },
  { id: "l4", from: "2026-09-10", to: "2026-09-10", status: "pending" },
  { id: "l5", from: "2026-09-11", to: "2026-09-11", status: "pending" }
];
state.hrOvertimes = [];
const wkRange = cap.capPeriodRangeOf(wk, "week");
const tiles = cap.capApprovalTilesForPeriod(wkRange);
check("ĐẾM ĐƠN: 5 đơn nghỉ phép chờ duyệt → leave.count = 5", tiles.leave.count === 5);
check("ĐẾM ĐƠN: không có đơn tăng ca → overtime.count = 0", (tiles.overtime.count || 0) === 0);
check("ĐẾM ĐƠN: trạng thái leave = bad khi có đơn chờ", tiles.leave.state === "bad");

check("LAO ĐỘNG: card/thẻ labor không phụ thuộc helper KPI đã gỡ",
  typeof cap.capLaborKpiCard === "undefined" &&
  typeof cap.capLaborChartCard === "undefined");

// — SỬA LỖI LUÔN 100%: mẫu số = TỔNG lao động xưởng (không phụ thuộc phân công) —
const qEmp = state.hrEmployees, qAsg = state.hrAssignments, qAtt = state.hrAttendance;
check("MẪU SỐ: chart tỷ lệ khóa trục 0–100 và có padding trên",
  stylesCss.includes('cap-labor-chart-card') &&
  capJs.includes('suggestedMax: 100') &&
  capJs.includes('top: 18'));
state.hrEmployees = qEmp; state.hrAssignments = qAsg; state.hrAttendance = qAtt;

// ─── P. CHẾ ĐỘ THÁNG + GIỜ HC/TC TÁCH RIÊNG + IN BÁO CÁO (30/09/2026) ──
// P1. Nhãn + dịch tháng (vắt năm)
check('THÁNG: dịch ±1 tháng vắt năm đúng (2025-01 −1 = 2024-12 · 2024-12 +1 = 2025-01)',
  cap.capMonthShift('2025-01', -1) === '2024-12' && cap.capMonthShift('2024-12', 1) === '2025-01');
check('THÁNG: nhãn đầy đủ = "Tháng 9/2026 · 01/09 – 30/09"',
  cap.capMonthHeadLabel('2026-09') === 'Tháng 9/2026' &&
  cap.capMonthRangeLabel('2026-09') === '01/09 – 30/09' &&
  cap.capPeriodLabel('2026-09', 'month') === 'Tháng 9/2026 · 01/09 – 30/09');
check('THÁNG: nhãn rút gọn "T9" cho trục biểu đồ',
  cap.capPeriodShortLabel('2026-09', 'month') === 'T9' && cap.capPeriodShortLabel(wk, 'week') === `T${cap.capWeekNumOf(wk)}`);

// P2. Gộp theo THÁNG (mode='month') — cùng dữ liệu đã seed ở trên
const cutStP = cap.CAP_STAGES.find(s => s.id === 'cut');
const cutMonthRow = cap.capStagePeriodRow(cutStP, '2026-09', 'month');
check('THÁNG: Cắt Chọn gộp CẢ THÁNG = 3 lượt · 2.300 kg · 9 giờ',
  cutMonthRow.turns === 3 && cutMonthRow.qty === 2300 && cutMonthRow.hours === 9);
check('THÁNG: source <=100 xem xe/h; source >100 hiển thị trực tiếp kg/h',
  approx((300 > 100 ? 300 : 300 * 600), cutMonthRow.rate));
check('TUẦN: bản cũ capStageWeekRow giữ nguyên hành vi (không đổi gì)',
  cap.capStageWeekRow(cutStP, wk).turns === 3 && cap.capStageWeekRow(cutStP, wk).hours === 9);

// P3. Đổi chế độ + chọn tháng + điều hướng kỳ
cap.setCapacityMode('month');
check('THÁNG: setCapacityMode("month") → mode = "month" + tự neo kỳ mới nhất CÓ dữ liệu (2026-09)',
  state.capUi.mode === 'month' && state.capUi.week === '' && cap.capSelectedPeriod() === '2026-09');
cap.setCapacityMonth('2026-09');
check('THÁNG: chọn tháng 9/2026 → nhãn thẻ hiện "Tháng 9/2026"',
  state.capUi.week === '2026-09' &&
  document.getElementById('capacity-week-label').textContent.includes('Tháng 9/2026'));
check('THÁNG: ô chọn tháng #cap-month hiện ra + đồng bộ đúng giá trị',
  document.getElementById('cap-month').hidden === false &&
  document.getElementById('cap-month').value === '2026-09');
cap.shiftCapacityWeek(1);
check('THÁNG: › nhảy sang tháng kế (2026-10) + tầng công đoạn tự xổ',
  state.capUi.week === cap.capMonthShift('2026-09', 1) && state.capUi.weekOpen === state.capUi.week);
cap.setCapacityMonth('2026-09'); // tự xổ tầng công đoạn của tháng 9
cap.toggleCapacityStageDays('cut');
const capTbodyMonth = document.getElementById('capacity-week-rows');
check('THÁNG: tầng 2 có cột "Định mức tháng" + "So tháng trước" + Giờ HC/TC tách riêng (cap-hc/cap-tc)',
  capTbodyMonth.innerHTML.includes('Định mức tháng') && capTbodyMonth.innerHTML.includes('So tháng trước') &&
  capTbodyMonth.innerHTML.includes('cap-hc') && capTbodyMonth.innerHTML.includes('cap-tc'));
cap.toggleCapacityStageDays('cut');

// P4. Giờ HC/TC ở chip tổng quan + tổng xưởng
cap.setCapacityView('visual');
const stripMonth = document.getElementById('cap-summary-strip');
check('HC/TC: dải strip cũ ẩn; thẻ Giờ tách HC/TC',
  stripMonth.hidden === true &&
  document.getElementById('cap-visual-row').innerHTML.includes('HC') &&
  document.getElementById('cap-visual-row').innerHTML.includes('TC'));
const wSep = cap.capWorkshopWeekRow('x2', wk);
check('HC/TC: tổng xưởng tuần dữ liệu — HC = 8h (Sấy 4h + Ép 4h) · TC = 0 · tổng giờ 24h',
  approx(wSep.hc, 8) && wSep.tc === 0 && approx(wSep.hours, 24));

// P5. Báo cáo IN — chỉ thông tin chung của TẤT CẢ bộ phận
const reportHtml = cap.buildCapacityReportHtml();
check('IN: báo cáo có tiêu đề NHÀ MÁY + kỳ báo cáo đang xem (Tháng 9/2026)',
  reportHtml.includes('NHÀ MÁY NGỌC SƠN THANH HÓA') && reportHtml.includes('Tháng 9/2026'));
check('IN: gồm TẤT CẢ bộ phận trong sổ CAP_WORKSHOPS (Xưởng 2 có bảng + TỔNG, Xưởng 1 ghi chú chưa có dữ liệu)',
  reportHtml.includes('Xưởng 2') && reportHtml.includes('TỔNG Xưởng 2') &&
  reportHtml.includes('Xưởng 1') && reportHtml.includes('Chưa có công đoạn nào'));
check('IN: bảng có cột Giờ HC · Giờ TC · Tổng giờ RIÊNG BIỆT',
  reportHtml.includes('Giờ HC') && reportHtml.includes('Giờ TC') && reportHtml.includes('Tổng giờ'));
check('IN: KHÔNG chứa bản đồ nhiệt (đã gỡ) · biểu đồ 8 kỳ (cap-stage-chart) · gauge (cap-gauge)',
  !reportHtml.includes('data-cap-heat') && !reportHtml.includes('cap-stage-chart') && !reportHtml.includes('cap-gauge'));
check('IN: dòng TỔNG xưởng KHÔNG cộng sản lượng khác đơn vị (ô sản lượng là "—")',
  /TỔNG Xưởng 2[\s\S]*?<td class="num"[^>]*>—<\/td>/.test(reportHtml));
cap.setCapacityMode('week');
const reportWeek = cap.buildCapacityReportHtml();
check('IN: chế độ TUẦN → báo cáo neo đúng tuần đang xem (nhãn "Tuần ...")',
  reportWeek.includes('THEO TUẦN') && reportWeek.includes('Tuần '));

// P6. CẤU TRÚC mới trong index.html / styles.css / events.js
const evJs = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
check('CẤU TRÚC (index.html): đủ nút Tuần⇄Tháng + ô chọn tháng + In báo cáo + vùng in riêng',
  indexHtml.includes('id="cap-mode-week"') && indexHtml.includes('id="cap-mode-month"') &&
  indexHtml.includes('id="cap-month"') && indexHtml.includes('id="btn-cap-print"') &&
  indexHtml.includes('id="cap-print-area"'));
check('CẤU TRÚC (styles.css): CSS ô chọn tháng + khối in body.cap-printing (A4 ngang)',
  stylesCss.includes('.cap-month-input') && stylesCss.includes('body.cap-printing #cap-print-area') &&
  stylesCss.includes('@page { size: A4 landscape; margin: 8mm; }'));
check('CẤU TRÚC (events.js): đã nối Tuần⇄Tháng + ô tháng + In báo cáo',
  evJs.includes("setCapacityMode('week')") && evJs.includes("setCapacityMode('month')") &&
  evJs.includes('setCapacityMonth') && evJs.includes("'btn-cap-print'"));

// ─── R. HIỆU SUẤT THAN HÓA + SẤY TÍNH TRONG CA (18/10/2026) ─────
// 2 ca cùng ngày → mỗi ca 1 dòng, giờ là giờ THẬT của ca; KHÔNG chia Sấy 1/Sấy 2
// và KHÔNG nhân đôi giờ (Σ giờ các ca = đúng giờ của ngày).
const D2 = '2026-09-21';
const wk2 = cap.capWeekKeyOf(D2);
state.hrShifts = [{
  id: 'Xưởng 2', type: 'lamca',
  shifts: [{ name: 'Ca ngày', start: '07:00', end: '19:00' }, { name: 'Ca đêm', start: '19:00', end: '07:00' }]
}];
state.hrWorkCalendar = {};
state.hrPositions = [{ id: 'pth', name: 'Than hóa', department: 'Xưởng 2' }];
state.hrEmployees = [{ id: 'e1', name: 'Nguyễn Văn A' }, { id: 'e2', name: 'Trần Thị B' }];
state.hrAssignments = [
  { id: 'ta1', date: D2, department: 'Xưởng 2', positionId: 'pth', employeeId: 'e1', start: '07:00', end: '19:00', shiftIdx: 0 },
  { id: 'ta2', date: D2, department: 'Xưởng 2', positionId: 'pth', employeeId: 'e2', start: '19:00', end: '07:00', shiftIdx: 1 }
];
state.batches = [
  { id: 'sl1', code: 'SL-1', date: D2, stage: 'say1', quantity: 1000, volume: 4, length: 1250, width: 18, thickness: 7, sayCharges: { say1: 111 }, sayShift: { say1: 0 } },
  { id: 'sl2', code: 'SL-2', date: D2, stage: 'say1', quantity: 500, volume: 2, length: 1250, width: 18, thickness: 9, sayCharges: { say1: 222 }, sayShift: { say1: 1 } }
];
state.x2SayIncidents = {};
state.x2SayTimes = {};
const sayWeek2 = cap.capStagePeriodRow(saySt, wk2, 'week');
check('CA (Tổng hợp): 2 ca cùng ngày → 2 DÒNG (ngày, ca) — KHÔNG tách Sấy 1 / Sấy 2',
  sayWeek2.days.length === 2 && sayWeek2.days.map(d => d.shiftIdx).join(',') === '0,1');
check('CA (Tổng hợp): giờ từng ca là GIỜ THẬT (ca ngày 10,5h · ca đêm 11h) — Σ 21,5h = giờ ngày (KHÔNG nhân đôi)',
  approx(sayWeek2.days[0].hours, 10.5) && approx(sayWeek2.days[1].hours, 11) && approx(sayWeek2.hours, 21.5));
check('CA (Tổng hợp): không tạo hiệu suất kỳ từ hai ca đều dưới ngưỡng đủ điều kiện',
  approx(sayWeek2.days.reduce((a, d) => a + d.need, 0), 3.5) &&
  sayWeek2.eff == null && sayWeek2.effHours === 0);
check('CA (Tổng hợp): hiệu suất TỪNG CA = giờ cần của ca ÷ giờ thực của ca (1,75 ÷ 10,5 ≈ 16,7%)',
  approx((sayWeek2.days[0].need / (sayWeek2.days[0].hours - sayWeek2.days[0].incident)) * 100, (1.75 / 10.5) * 100, 1e-4));
check('CA (Tổng hợp): cả hai ca đều 16,7% nên eff = null và effHours = 0',
  sayWeek2.eff == null && sayWeek2.effHours === 0);
check('CA (Tổng hợp): m³ của ca = m³ THẬT của các lô thuộc ca đó',
  approx(sayWeek2.days[0].qty, 4) && approx(sayWeek2.days[1].qty, 2));
cap.setCapacityView('table');
cap.setCapacityWeek(wk2);
cap.toggleCapacityWeekOpen(wk2);
cap.toggleCapacityStageDays('say');
const capTbodyCa = document.getElementById('capacity-week-rows').innerHTML;
check('CA (Tổng hợp): tầng NGÀY gắn CHIP CA cho từng dòng (data-shift-idx)',
  capTbodyCa.includes('x2-day-shift-chip') && capTbodyCa.includes('data-shift-idx="1"'));
check('CA (Tổng hợp): cột Định mức của dòng gộp ghi rõ CẢ 2 công đoạn sấy (S1 · S2), KHÔNG phải 0 m³/h',
  capTbodyCa.includes('S1 ') && capTbodyCa.includes('S2 ') && !capTbodyCa.includes('÷ ĐM 0'));

// ─── S. CẢNH BÁO DỮ LIỆU QUÁ HẠN (21/10/2026 — thay bản đồ nhiệt đã gỡ) ──
// Quy tắc: quá 1 NGÀY LÀM VIỆC chưa cập nhật là cảnh báo; bỏ qua CN/ngày nghỉ
// theo Lịch Làm Việc (trừ ngày làm bù); công đoạn chưa từng nhập → 'never' (xám).
state.hrWorkCalendar = { '2026-10': { weekdaysOff: [0] } };
check('QUÁ HẠN: CN mặc định nghỉ → không tính là ngày làm việc (17/10 Thứ 7 → 19/10 Thứ 2 = 1 ngày)',
  cap.capIsWorkDay('2026-10-17') && !cap.capIsWorkDay('2026-10-18') &&
  cap.capIsWorkDay('2026-10-19') && cap.capWorkDaysSince('2026-10-17', '2026-10-19') === 1);
check('QUÁ HẠN: ngày nghỉ/lễ trong Lịch (restDays) và ngày LÀM BÙ (workDays) đọc đúng',
  (() => {
    state.hrWorkCalendar = { '2026-10': { weekdaysOff: [0], restDays: ['2026-10-19'], workDays: ['2026-10-18'] } };
    const ok = !cap.capIsWorkDay('2026-10-19') && cap.capIsWorkDay('2026-10-18');
    state.hrWorkCalendar = { '2026-10': { weekdaysOff: [0] } };
    return ok;
  })());
check('QUÁ HẠN: "hôm nay" lấy theo GIỜ MÁY (không lệch 1 ngày do toISOString/UTC)',
  cap.capTodayLocalISO() === (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })());
check('QUÁ HẠN: ngày lịch (16/10 → 20/10 = 4) khác ngày làm việc (3: 17, 19, 20 — bỏ CN 18)',
  cap.capCalendarDaysSince('2026-10-16', '2026-10-20') === 4 &&
  cap.capWorkDaysSince('2026-10-16', '2026-10-20') === 3);

// Dữ liệu thử: chỉ Bổ Ống cũ (16/10) + Cắt Chọn mới (20/10), các công đoạn khác rỗng
[
  'xuong2BoluongRecords', 'xuong2CutRecords', 'xuong2BoOngRecords', 'xuong2BaoThoRecords',
  'xuong2ChonNanThoRecords', 'xuong2BaoTinhRecords', 'pressRecords', 'xuong2BulligRecords',
  'xuong2CatVanRecords', 'xuong2BaoVanRecords', 'xuong1CatOngRecords', 'xuong1SaySinhRecords',
  'xuong1BocRecords', 'xuong1LocOngRecords', 'xuong1CatMatRecords', 'xuong1BoRecords',
  'xuong1PhoiSayRecords', 'xuong1LocThanhRecords'
].forEach(k => { state[k] = []; });
state.batches = [];
state.x2SayRates = {}; state.x2SayIncidents = {}; state.x2SayTimes = {};
state.xuong2CutRecords = [{ id: 's-cut', materialId: 'mat-a', date: '2026-10-20', cutHours: 8 }];
state.xuong2BoOngRecords = [{ id: 's-boong', date: '2026-10-16', inputOng: 1000 }];
const staleScan = cap.capStaleScan('2026-10-21');
const staleCut = staleScan.find(r => r.stageId === 'cut');
const staleBoong = staleScan.find(r => r.stageId === 'boong');
const staleX1 = staleScan.find(r => r.stageId === 'x1catong');
check('QUÁ HẠN: mới 1 ngày làm việc (Cắt Chọn 20/10) → KHÔNG cảnh báo', staleCut && staleCut.status === 'ok');
check('QUÁ HẠN: 4 ngày làm việc (Bổ Ống 16/10) → cảnh báo + đếm đúng ngày lịch/ngày làm việc',
  staleBoong && staleBoong.status === 'late' && staleBoong.workDays === 4 && staleBoong.calDays === 5);
check('QUÁ HẠN: nêu ĐÚNG xưởng + công đoạn (Xưởng 2 · Bổ Ống)', staleBoong.wsLabel === 'Xưởng 2' && staleBoong.stageLabel === 'Bổ Ống');
check('QUÁ HẠN: công đoạn chưa từng nhập → never (KHÔNG đỏ), vẫn có trong panel',
  staleX1 && staleX1.status === 'never' && staleX1.wsLabel === 'Xưởng 1');
check('QUÁ HẠN: quét CẢ 2 xưởng dù đang xem Xưởng 2 (10 X2 còn công suất + 7 X1 = 17 công đoạn)',
  state.capUi.ws === 'x2' && staleScan.length === 17 &&
  staleScan.some(r => r.ws === 'x1') && staleScan.some(r => r.ws === 'x2'));
const lateRows = staleScan.filter(r => r.status === 'late');
const neverRows = staleScan.filter(r => r.status === 'never');
check('QUÁ HẠN: tóm tắt 1 dòng ghi đúng xưởng + công đoạn + số ngày',
  cap.capStaleSummaryOf(lateRows).includes('Xưởng 2') && cap.capStaleSummaryOf(lateRows).includes('Bổ Ống (4 ngày)'));
check('QUÁ HẠN: câu ảnh hưởng nêu hụt hiệu suất + công đoạn sau bị thiếu đầu vào',
  cap.capStaleImpactOf(staleBoong).includes('thấp hơn thực tế') &&
  cap.capStaleImpactOf(staleBoong).includes('Chạy Máy Bào Thô'));


const staleHtml = cap.capStaleHtml(lateRows, neverRows);
check('QUÁ HẠN: banner + panel nêu ngày cập nhật cuối, số ngày, nút Mở thẻ đúng công đoạn',
  staleHtml.includes('Bổ Ống') && staleHtml.includes('16/10') &&
  staleHtml.includes('data-cap-open-card="x2-bo-ong-card"') && staleHtml.includes('Chưa cập nhật'));
check('QUÁ HẠN: panel có mục xám công đoạn chưa từng nhập + khối nhắc ẢNH HƯỞNG',
  staleHtml.includes('Chưa từng có số liệu') &&
  staleHtml.includes('Số liệu không cập nhật thì ảnh hưởng thế nào?') &&
  staleHtml.includes('Hiệu suất xưởng tuần/tháng bị hụt hoặc sai') &&
  staleHtml.includes('Báo cáo In · Xuất Excel · Trợ lý AI'));
cap.renderCapStale(staleScan, false);
check('QUÁ HẠN: renderCapStale ẩn banner, chỉ giữ chip #cap-stale-chip',
  document.getElementById('cap-stale').hidden === true &&
  document.getElementById('cap-stale').innerHTML === '' &&
  document.getElementById('cap-stale-chip').hidden === false &&
  document.getElementById('cap-stale-chip').innerHTML.includes('CĐ quá hạn'));
cap.renderCapStale(staleScan, true);
check('QUÁ HẠN: xưởng chưa có số liệu (suppress) → ẩn banner + chip, không chồng thông báo',
  document.getElementById('cap-stale').hidden === true &&
  document.getElementById('cap-stale-chip').hidden === true);
// Không báo sai khi số liệu là HÔM NAY/HÔM QUA
state.xuong2BoOngRecords = [{ id: 's-boong2', date: '2026-10-20', inputOng: 900 }];
check('QUÁ HẠN: cập nhật hôm qua → không còn cảnh báo (tránh báo phiền buổi sáng)',
  cap.capStaleScan('2026-10-21').every(r => r.stageId !== 'boong' || r.status === 'ok'));
state.xuong2BoOngRecords = [{ id: 's-boong', date: '2026-10-16', inputOng: 1000 }];
// Nhớ trạng thái mở/đóng panel THEO MÁY (state.capUi.staleOpen trong key UI sẵn có)
cap.toggleCapStale(true);
const staleUiSaved = JSON.parse(localStorage.getItem(STORAGE_KEY_CAPACITY_UI) || '{}');
check('QUÁ HẠN: mở panel nhớ theo máy (staleOpen=true) + tự mở rộng thẻ khi đang thu gọn',
  state.capUi.staleOpen === true && staleUiSaved.staleOpen === true && state.capUi.collapsed === false);
cap.toggleCapStale(false);
check('QUÁ HẠN: bấm lại → đóng panel (staleOpen=false)', state.capUi.staleOpen === false);
const capJsStale = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const evJsStale = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
check('CẤU TRÚC (index.html): có banner #cap-stale + chip #cap-stale-chip trong thẻ công suất',
  indexHtml.includes('id="cap-stale"') && indexHtml.includes('id="cap-stale-chip"'));
check('CẤU TRÚC (capacity.js): CAP_STALE_DAYS + quét 2 xưởng + ngày theo giờ máy',
  capJsStale.includes('const CAP_STALE_DAYS = 1') && capJsStale.includes('function capStaleScan(') &&
  capJsStale.includes('capTodayLocalISO'));
check('CẤU TRÚC (events.js + styles.css): nối toggle panel/chip + CSS banner & bảng chi tiết',
  evJsStale.includes('toggleCapStale') && evJsStale.includes('#cap-stale-toggle') &&
  stylesCss.includes('.cap-stale-panel') && stylesCss.includes('.cap-stale-impact'));

// ─── HIỆU SUẤT CÔNG NHÂN: gia quyền theo giờ, fail-closed khi thiếu liên kết ──
state.hrEmployees = [{ id: 'eff-worker', name: 'Công nhân kiểm thử' }];
state.hrPositions = [
  { id: 'eff-cut', name: 'Cắt Chọn', department: 'Xưởng 2' },
  { id: 'eff-boong', name: 'Bổ Ống', department: 'Xưởng 2' }
];
state.hrShifts = [{ id: 'Xưởng 2', type: 'hanhchinh', shifts: [
  { name: 'Sáng', start: '07:00', end: '11:30' },
  { name: 'Chiều', start: '13:00', end: '17:30' }
] }];
state.hrAssignments = [
  { id: 'eff-cut-day1', date: '2026-09-10', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-cut', start: '07:00', end: '09:00', shiftIdx: 0 },
  { id: 'eff-boong-day1a', date: '2026-09-10', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-boong', start: '09:00', end: '11:30', shiftIdx: 0 },
  { id: 'eff-boong-day1b', date: '2026-09-10', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-boong', start: '13:00', end: '16:30', shiftIdx: 0 },
  { id: 'eff-cut-day2a', date: '2026-09-11', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-cut', start: '07:00', end: '11:30', shiftIdx: 0 },
  { id: 'eff-cut-day2b', date: '2026-09-11', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-cut', start: '13:00', end: '16:30', shiftIdx: 0 }
];
state.x2CapRates = { '2026-09': 1 };
state.x2BoOngRates = { '2026-09': 100 };
state.materialRecords = [];
state.xuong2CutRecords = [
  { id: 'eff-cut-rec1', date: '2026-09-10', inputKind: 'luong-cay', inputWeight: 1200, carts: 2, kgPerCart: 600 },
  { id: 'eff-cut-rec2', date: '2026-09-11', inputKind: 'luong-cay', inputWeight: 3600, carts: 6, kgPerCart: 600 }
];
state.xuong2BoOngRecords = [{ id: 'eff-boong-rec', date: '2026-09-10', inputOng: 300 }];
const weightedEfficiency = cap.computeWorkerStageEfficiency('2026-09').get('eff-worker');
check('ĐÁNH GIÁ HS: chọn công đoạn nhiều giờ nhất, không chọn hiệu suất cao nhất',
  !!weightedEfficiency && weightedEfficiency.efficiency === 80 &&
  weightedEfficiency.validHours === 10 && weightedEfficiency.assignedHours === 10 &&
  weightedEfficiency.coverageRate === 100 && weightedEfficiency.stageDetails[0].id === 'cut');

state.hrAssignments = state.hrAssignments.concat([
  { id: 'eff-unlinked', date: '2026-09-10', employeeId: '', department: 'Xưởng 2', positionId: 'eff-cut', start: '09:00', end: '10:00', shiftIdx: 0 }
]);
const incompleteEfficiency = cap.computeWorkerStageEfficiency('2026-09').get('eff-worker');
check('ĐÁNH GIÁ HS: thiếu employeeId làm loại cả ngày công đoạn không khớp giờ nhóm',
  !!incompleteEfficiency && incompleteEfficiency.efficiency === 75 &&
  incompleteEfficiency.validHours === 8 && incompleteEfficiency.assignedHours === 10 && incompleteEfficiency.coverageRate === 80);

state.hrPositions = state.hrPositions.concat([{ id: 'eff-unmatched', name: 'Vị trí chưa ánh xạ', department: 'Xưởng 2' }]);
state.hrAssignments = state.hrAssignments.filter(a => a.id !== 'eff-unlinked').concat([
  { id: 'eff-unmatched-record', date: '2026-09-12', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-unmatched', start: '07:00', end: '10:00', shiftIdx: 0 }
]);
const partialEfficiency = cap.computeWorkerStageEfficiency('2026-09').get('eff-worker');
check('ĐÁNH GIÁ HS: vẫn hiển thị hiệu suất tính được dù có phân công chưa nhận diện, kèm chi tiết truy vết',
  !!partialEfficiency &&
  partialEfficiency.efficiency === 80 && partialEfficiency.unmatchedCount === 1 &&
  partialEfficiency.stageDetails.find(stage => stage.selected).id === 'cut' &&
  partialEfficiency.unmatchedAssignments[0].date === '2026-09-12' &&
  partialEfficiency.unmatchedAssignments[0].reason.includes('chưa được ánh xạ'));

state.hrAssignments = state.hrAssignments.filter(a => a.id !== 'eff-unlinked').concat([
  { id: 'eff-overlap', date: '2026-09-10', employeeId: 'eff-worker', department: 'Xưởng 2', positionId: 'eff-cut', start: '08:00', end: '10:00', shiftIdx: 0 }
]);
const overlapEfficiency = cap.computeWorkerStageEfficiency('2026-09').get('eff-worker');
check('ĐÁNH GIÁ HS: loại giờ phân công chồng lấn và không cộng trùng',
  !!overlapEfficiency && overlapEfficiency.efficiency === 75 &&
  overlapEfficiency.validHours === 8 && overlapEfficiency.overlapCount === 3 &&
  overlapEfficiency.overlapAssignments.length === 3 &&
  overlapEfficiency.overlapAssignments.some(issue => issue.date === '2026-09-10' && issue.conflicts.length > 0));

const savedCutRows = cutSt.rows, savedCutRate = cutSt.rateOf;
const savedBoRows = boongSt.rows, savedBoRate = boongSt.rateOf;
cutSt.rateOf = boongSt.rateOf = () => 100;
state.x2CapRates = { '2026-09': { cut: 100, chon: 100 } };
state.hrEmployees = [{ id: 'one', name: 'Một' }, { id: 'two', name: 'Hai' }];
const asg = (id, employeeId, positionId, date, start, end) =>
  ({ id, employeeId, positionId, date, start, end, department: 'Xưởng 2', shiftIdx: 0 });
const stageRow = (date, hours, qty) => ({ date, hours, qty, qtyKnown: true, cutKg: qty });
state.hrAssignments = [
  asg('one-cut-a', 'one', 'eff-cut', '2026-09-10', '07:00', '11:00'),
  asg('one-bo-a', 'one', 'eff-boong', '2026-09-10', '13:00', '15:00'),
  asg('two-cut-a', 'two', 'eff-cut', '2026-09-10', '07:00', '11:00'),
  asg('one-cut-b', 'one', 'eff-cut', '2026-09-11', '07:00', '09:00')
];
cutSt.rows = () => [stageRow('2026-09-10', 8, 800), stageRow('2026-09-11', 2, 100)];
boongSt.rows = () => [stageRow('2026-09-10', 2, 400)];
let byPerson = cap.computeWorkerStageEfficiency('2026-09');
check('ĐÁNH GIÁ HS: người cùng công đoạn chính có thể khác kết quả theo ngày tham gia',
  byPerson.get('one').efficiency === 83.3 && byPerson.get('two').efficiency === 100 &&
  byPerson.get('one').stageDetails[0].id === 'cut');
// TÓM TẮT XUẤT EXCEL: Cắt Chọn tách 2 định mức (Cắt + Chọn)
state.x2CapRates = { '2026-09': { cut: 100, chon: 200 } };
cutSt.rows = () => [
  { date: '2026-09-10', hours: 4, qty: 300, qtyKnown: true, cutKg: 200, chonKg: 200 },
  { date: '2026-09-11', hours: 2, qty: 150, qtyKnown: true, cutKg: 100, chonKg: 100 }
];
const cutSummary = cap.capStageSummaryExport('x2-cut-card', '2026-09-01', '2026-09-30');
check('TÓM TẮT: Cắt Chọn tính hiệu suất theo 2 định mức (cutKg/cut + chonKg/chon)',
  !!cutSummary && cutSummary.stage.id === 'cut' &&
  approx(cutSummary.totals.cutNeed, 3) && approx(cutSummary.totals.chonNeed, 1.5) &&
  approx(cutSummary.totals.need, 4.5) && approx(cutSummary.totals.eff, 75, 1e-4) &&
  approx(cutSummary.days[0].cutNeed, 2) && approx(cutSummary.days[0].chonNeed, 1));
// Cắt Chọn: tháng chỉ khai ĐM Chọn (cut null) vẫn ra hiệu suất tháng như dòng ngày/tóm tắt
state.x2CapRates = { '2026-09': { cut: null, chon: 200 } };
cutSt.rows = () => [{ date: '2026-09-10', hours: 4, qty: 200, qtyKnown: true, cutKg: 0, chonKg: 400 }];
const cutMonthOnlyChon = cap.capStagePeriodRow(cutSt, '2026-09', 'month');
check('TÓM TẮT: Cắt Chọn tháng chỉ khai ĐM Chọn vẫn ra hiệu suất (bỏ phụ thuộc ĐM Cắt)',
  !!cutMonthOnlyChon && approx(cutMonthOnlyChon.eff, 50, 1e-4));
// Tóm tắt Than Hóa + Sấy có totals.cap = qty / hours
const savedSayRows = saySt.rows;
saySt.rows = () => [{ date: '2026-09-10', turns: 1, qty: 10, need: 2, hours: 5, incident: 0, hc: 5, tc: 0 }];
const saySummary = cap.capStageSummaryExport('say', '2026-09-01', '2026-09-30');
saySt.rows = savedSayRows;
check('TÓM TẮT: Than Hóa + Sấy có totals.cap = qty / hours',
  !!saySummary && approx(saySummary.totals.cap, 2, 1e-4));
// Dòng phụ Cắt/Chọn trên Dashboard: ô không áp dụng để trống + nhãn muted + border-top dashed
const capSrcSub = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const cssSub = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
check('DASHBOARD: dòng phụ Cắt/Chọn để trống ô không áp dụng, nhãn muted, border-top dashed',
  capSrcSub.includes('<td class="cap-sub-label">↳ ${labelTxt}</td>') &&
  /tr\.cap-day-subrow td \{[^}]*border-top: 1px dashed/.test(cssSub) &&
  /tr\.cap-day-subrow td\.cap-sub-label \{ color: var\(--text-muted\)/.test(cssSub));
state.x2CapRates = { '2026-09': { cut: 100, chon: 100 } };
state.hrAssignments = [
  asg('tie-cut', 'one', 'eff-cut', '2026-09-10', '07:00', '11:00'),
  asg('tie-bo', 'one', 'eff-boong', '2026-09-10', '13:00', '17:00')
];
cutSt.rows = () => [stageRow('2026-09-10', 4, 320)];
boongSt.rows = () => [stageRow('2026-09-10', 4, 480)];
let tie = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: bằng giờ chọn công đoạn có hiệu suất cao hơn',
  tie.efficiency === 120 && tie.stageDetails.find(s => s.selected).id === 'boong' && tie.stageDetails.length === 2);
boongSt.rows = () => [stageRow('2026-09-10', 4, 320)];
tie = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: bằng giờ và hiệu suất giữ cả hai công đoạn đồng chính',
  tie.efficiency === 80 && tie.stageDetails.filter(s => s.selected).length === 2 &&
  tie.assignedHours === null && tie.coverageRate === null);
cutSt.rows = () => [stageRow('2026-09-10', 4, 320.016)];
boongSt.rows = () => [stageRow('2026-09-10', 4, 320.012)];
tie = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: so sánh tỷ lệ trước làm tròn khi các số hiển thị bằng nhau',
  tie.efficiency === 80 && tie.stageDetails.filter(s => s.selected).length === 1 &&
  tie.stageDetails.find(s => s.selected).id === 'cut' &&
  tie.stageDetails[0].efficiency === tie.stageDetails[1].efficiency);
cutSt.rows = () => [{ ...stageRow('2026-09-10', 4, 320), qtyEstimated: true }];
boongSt.rows = () => [];
tie = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: bằng giờ và thiếu một hiệu suất thì chọn số có dữ liệu kèm cảnh báo',
  tie.efficiency === 80 && tie.tieMissing && tie.stageDetails.find(s => s.selected).id === 'cut' &&
  tie.estimatedHours === 4 && tie.stageDetails.find(s => s.selected).estimatedHours === 4);
cutSt.rows = () => [];
tie = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: bằng giờ nhưng cả hai thiếu hiệu suất thì không tạo tỷ lệ',
  tie.efficiency === null && !tie.tieMissing && tie.stageDetails.length === 2);
state.hrAssignments = [
  asg('main-cut', 'one', 'eff-cut', '2026-09-10', '07:00', '11:00'),
  asg('support-bo', 'one', 'eff-boong', '2026-09-10', '13:00', '15:00')
];
boongSt.rows = () => [stageRow('2026-09-10', 2, 400)];
let missingMain = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: công đoạn chính thiếu dữ liệu không thay bằng công đoạn hỗ trợ',
  missingMain.efficiency === null && missingMain.stageDetails[0].id === 'cut');
state.hrPositions = state.hrPositions.concat([{ id: 'unknown-pos', name: 'Vị trí chưa ánh xạ', department: 'Xưởng 2' }]);
state.hrAssignments.push(asg('unknown', 'one', 'unknown-pos', '2026-09-11', '07:00', '09:00'));
state.hrPositions = state.hrPositions.concat([
  { id: 'support-odd-pos', name: 'Hỗ trợ/ Công đoạn lẻ', department: 'Xưởng 2' },
  { id: 'support-plus-pos', name: 'Hỗ trợ + Công đoạn lẻ', department: 'Xưởng 2' },
  { id: 'support-pos', name: 'Hỗ trợ', department: 'Xưởng 2' },
  { id: 'leader-compact-pos', name: 'TT/TP', department: 'Xưởng 2' },
  { id: 'leader-full-pos', name: 'Tổ trưởng', department: 'Xưởng 2' },
  { id: 'deputy-full-pos', name: 'Tổ phó', department: 'Xưởng 2' }
]);
state.hrAssignments.push(
  asg('support-odd-assignment', 'one', 'support-odd-pos', '2026-09-12', '07:00', '08:00'),
  asg('support-plus-assignment', 'one', 'support-plus-pos', '2026-09-12', '08:00', '09:00'),
  asg('support-assignment', 'one', 'support-pos', '2026-09-12', '09:00', '10:00'),
  asg('leader-compact-assignment', 'one', 'leader-compact-pos', '2026-09-12', '10:00', '11:00'),
  asg('leader-full-assignment', 'one', 'leader-full-pos', '2026-09-12', '11:00', '12:00'),
  asg('deputy-full-assignment', 'one', 'deputy-full-pos', '2026-09-12', '12:00', '13:00')
);
const evaluationAssignments = x2.workerAssignmentsForCapacityMonth('2026-09', { includeUnmatched: true });
check('ĐÁNH GIÁ HS: bỏ qua Hỗ trợ + Công đoạn lẻ và TT/TP/Tổ trưởng/Tổ phó, không tạo cảnh báo chưa nhận diện',
  !evaluationAssignments.some(assignment =>
    ['support-odd-assignment', 'support-plus-assignment', 'support-assignment', 'leader-compact-assignment', 'leader-full-assignment', 'deputy-full-assignment'].includes(assignment.id)) &&
  evaluationAssignments.some(assignment => assignment.id === 'unknown' &&
    assignment.unmatchedReason.includes('chưa được ánh xạ')));
missingMain = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: vẫn cảnh báo vị trí thực sự chưa nhận diện',
  missingMain.efficiency === null && missingMain.unmatchedCount === 1);
state.hrAssignments = [asg('invalid-time', 'one', 'eff-cut', '2026-09-10', '99:99', '11:00')];
const invalidTime = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: giờ phân công không hợp lệ không tạo công đoạn chính',
  invalidTime.efficiency === null && invalidTime.unmatchedCount === 1);
state.hrAssignments = [
  asg('open-end', 'one', 'eff-cut', '2026-09-10', '07:00', ''),
  asg('overlap-open', 'one', 'eff-boong', '2026-09-10', '13:00', '15:00')
];
const openEnd = cap.computeWorkerStageEfficiency('2026-09').get('one');
check('ĐÁNH GIÁ HS: phát hiện lịch trùng với phân công kết thúc mặc định hết ca',
  openEnd.efficiency === null && openEnd.overlapCount === 2);
cutSt.rows = savedCutRows; cutSt.rateOf = savedCutRate;
boongSt.rows = savedBoRows; boongSt.rateOf = savedBoRate;

// ─── Tổng kết ───────────────────────────────────────────────────
// ─── KIỂM TRA CUỐI: CHỦ NHẬT / NÚT XƯỞNG / COMBO CHART ───
const savedSundayEmployees = state.hrEmployees;
const savedSundayAssignments = state.hrAssignments;
const savedSundayAttendance = state.hrAttendance;
const savedSundayCalendar = state.hrWorkCalendar;
state.hrEmployees = [
  { id: 'sunday-worker', name: 'Nhân viên Chủ nhật', department: 'Xưởng 2', status: 'active' }
];
state.hrAssignments = [
  { id: 'sunday-assignment', employeeId: 'sunday-worker', date: '2026-11-29', department: 'Xưởng 2', positionId: 'eff-cut', start: '07:00', end: '11:00', shiftIdx: 0 }
];
state.hrAttendance = [
  { employeeId: 'sunday-worker', date: '2026-11-29', status: 'work' }
];
state.hrWorkCalendar = { '2026-11': { weekdaysOff: [0] } };
const sundayOff = cap.capAttendanceRateForIds(new Set(['sunday-worker']), { from: '2026-11-29', to: '2026-11-29' });
check('CHỦ NHẬT: Chủ nhật nghỉ không tính scheduled/work',
  sundayOff.scheduled === 0 && (sundayOff.work || 0) === 0);
state.hrWorkCalendar = { '2026-11': { weekdaysOff: [0], workDays: ['2026-11-29'] } };
const sundayCompensated = cap.capAttendanceRateForIds(new Set(['sunday-worker']), { from: '2026-11-29', to: '2026-11-29' });
check('CHỦ NHẬT: Chủ nhật làm bù workDays tính 1',
  sundayCompensated.scheduled === 1 && sundayCompensated.work === 1);
state.hrEmployees = savedSundayEmployees;
state.hrAssignments = savedSundayAssignments;
state.hrAttendance = savedSundayAttendance;
state.hrWorkCalendar = savedSundayCalendar;

const finalEvJs = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const finalCapJs = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const workshopButtonCount = (indexHtml.match(/data-cap-workshop=/g) || []).length;
check('NÚT XƯỞNG: static có đủ 3 data-cap-workshop',
  workshopButtonCount === 3 &&
  indexHtml.includes('data-cap-workshop="x2"') &&
  indexHtml.includes('data-cap-workshop="x1"') &&
  indexHtml.includes('data-cap-workshop="qc"'));
check('NÚT XƯỞNG: events ủy quyền một handler setCapacityWorkshop',
  typeof cap.setCapacityWorkshop === 'function' &&
  finalEvJs.includes("setCapacityWorkshop(workshopBtn.getAttribute('data-cap-workshop'))"));
check('CHART LAO ĐỘNG: combo bar/line dùng present=số công đã đi làm',
  finalCapJs.includes("type: 'bar'") &&
  finalCapJs.includes("type: 'line'") &&
  finalCapJs.includes('present: m.workDaysDone') &&
  finalCapJs.includes('r.present}/${r.scheduled}') &&
  finalCapJs.includes('ngày công'));

console.log(`\nKết quả: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);

