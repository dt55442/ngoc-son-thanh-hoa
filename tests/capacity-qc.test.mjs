// tests/capacity-qc.test.mjs — Kiểm thử lao động QC độc lập dùng dữ liệu state/capacity
'use strict';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove() {}, setAttribute() {}, removeAttribute() {},
    getAttribute: () => null, querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ({
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      drawImage() {}
    }),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    reset() {}, focus() {}, click() {}, animate() { return { cancel() {} }; }
  };
  return el;
}

const els = new Map();
globalThis.document = {
  body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  activeElement: null, readyState: 'complete', visibilityState: 'visible',
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  createElement: () => makeEl(), createTextNode: (t) => ({ textContent: t }),
  querySelector: () => makeEl(), querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {}, escapeCSS: (s) => s
};
globalThis.location = { href: 'http://localhost:8080/', origin: 'http://localhost:8080', pathname: '/', search: '', hash: '', reload() {} };
globalThis.history = { replaceState() {}, pushState() {}, back() {}, state: null };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
globalThis.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {} });
const storeBacking = new Map();
globalThis.localStorage = {
  getItem: (k) => storeBacking.has(k) ? storeBacking.get(k) : null,
  setItem: (k, v) => storeBacking.set(k, String(v)),
  removeItem: (k) => storeBacking.delete(k),
  clear: () => storeBacking.clear(),
  key: (i) => [...storeBacking.keys()][i] ?? null,
  get length() { return storeBacking.size; }
};
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = () => true;
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
globalThis.cancelAnimationFrame = clearTimeout;
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.alert = () => {};
globalThis.confirm = () => true;
globalThis.prompt = () => '';
globalThis.lucide = { createIcons() {} };
globalThis.Chart = class {
  constructor(ctx, cfg) { this.ctx = ctx; this.config = cfg; this.data = cfg?.data || { labels: [], datasets: [] }; }
  update() {} resize() {} destroy() {} render() {} reset() {} getDatasetMeta() { return { data: [] }; }
};
Chart.register = () => {};
if (!globalThis.URL.createObjectURL) globalThis.URL.createObjectURL = () => 'blob:stub';
if (!globalThis.URL.revokeObjectURL) globalThis.URL.revokeObjectURL = () => {};
globalThis.XLSX = {
  utils: {
    book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}),
    json_to_sheet: () => ({}), book_append_sheet() {}, encode_cell: () => 'A1',
    decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } })
  },
  writeFile() {}, write: () => new ArrayBuffer(8)
};
globalThis.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });
globalThis.Image = class { set src(_) {} addEventListener() {} };
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const { state } = await import('../js/state.js');
const cap = await import('../js/capacity.js');
const hr = await import('../js/hr.js');

state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'dashboard-view';
state.hrWorkCalendar = {
  '2026-11': { weekdaysOff: [0], restDays: [], workDays: [] }
};
state.hrEmployees = [
  { id: 'qc-1', name: 'QC 1', department: 'QC', status: 'active', joinDate: '2026-11-25' },
  { id: 'qc-2', name: 'QC 2', department: 'QC', status: 'active', joinDate: '2026-11-25' },
  { id: 'qc-3', name: 'QC 3', department: 'QC', status: 'active', joinDate: '2026-11-25' },
  { id: 'x1-1', name: 'X1 1', department: 'Xưởng 1', status: 'active', joinDate: '2026-11-01' },
  { id: 'x1-2', name: 'X1 2', department: 'Xưởng 1', status: 'active', joinDate: '2026-11-01' },
  { id: 'x2-1', name: 'X2 1', department: 'Xưởng 2', status: 'active', joinDate: '2026-11-01' },
  { id: 'x2-2', name: 'X2 2', department: 'Xưởng 2', status: 'active', joinDate: '2026-11-01' }
];

state.hrPositions = [
  { id: 'qc-position', name: 'QC Kiểm ván+thanh', department: 'QC' },
  { id: 'x1-position', name: 'X1', department: 'Xưởng 1' },
  { id: 'x2-position', name: 'X2', department: 'Xưởng 2' }
];
state.hrShifts = [{
  id: 'QC',
  type: 'hanhchinh',
  shifts: [
    { name: 'Sáng', start: '07:00', end: '11:30' },
    { name: 'Chiều', start: '13:00', end: '17:30' }
  ],
  effectiveFrom: '2000-01-01',
  versions: []
}];
state.hrAssignments = [];
state.hrAttendance = [];
for (const date of ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']) {
  for (const id of ['qc-1', 'qc-2', 'qc-3']) {
    state.hrAssignments.push({
      id: `asg-${date}-${id}`, date, department: 'QC',
      positionId: 'qc-position', employeeId: id, start: '07:00', end: '17:30'
    });
    state.hrAttendance.push({
      id: `att-${date}-${id}`, date, employeeId: id, status: 'work', positions: ['qc-position'], note: ''
    });
  }
}
for (const date of ['2026-11-25', '2026-11-26', '2026-11-27']) {
  for (const item of [
    { id: 'x1-1', department: 'Xưởng 1', positionId: 'x1-position' },
    { id: 'x1-2', department: 'Xưởng 1', positionId: 'x1-position' },
    { id: 'x2-1', department: 'Xưởng 2', positionId: 'x2-position' },
    { id: 'x2-2', department: 'Xưởng 2', positionId: 'x2-position' }
  ]) {
    state.hrAssignments.push({
      id: `asg-${date}-${item.id}`, date, department: item.department,
      positionId: item.positionId, employeeId: item.id, start: '07:00', end: '17:30'
    });
  }
}
state.hrLeaves = [];

const qcSplit = hr.hrSplitHoursHCDate('QC', '2026-11-26', '07:00', '17:30', 0);
assert.equal(qcSplit.hc, 540, 'QC hành chính 07:00–17:30 phải là 9h HC/người/ngày');
assert.equal(qcSplit.tc, 0, 'QC hành chính trong ca không có TC');

const qcIds = cap.capDepartmentEmployeeIds('qc', { from: '2026-11-23', to: '2026-11-29' });
assert.equal(qcIds.size, 3, 'QC active trong kỳ phải có đúng 3 nhân sự');

const metrics = cap.capLaborPeriodMetrics('qc', '2026-W48', 'week');
assert.equal(metrics.headcount, 3, 'headcount QC phải bằng 3');
assert.equal(metrics.capacity, 12, 'capacity QC phải bằng 12');
assert.equal(metrics.workDaysDone, 12, 'workDaysDone QC phải bằng 12');
assert.equal(metrics.rate, 100, 'tỷ lệ đi làm QC phải bằng 100');

state.qcFinalRates = {
  '2026-11': { thanh: 100, van: 50 }
};
state.qcFinalRecords = [
  { id: 'qct-26-a', date: '2026-11-26', kind: 'thanh', workshop: 'x2', qtyOk: 100, qtyExcept: 0, qtyReject: 0, workHoursHC: 6, workHoursTC: 2 },
  { id: 'qct-26-b', date: '2026-11-26', kind: 'thanh', workshop: 'x2', qtyOk: 200, qtyExcept: 0, qtyReject: 0, workHoursHC: 6, workHoursTC: 2 },
  { id: 'qcv-26', date: '2026-11-26', kind: 'van', workshop: 'x2', qtyOk: 100, qtyExcept: 0, qtyReject: 0, workHoursHC: 6, workHoursTC: 2 },
  { id: 'qct-27', date: '2026-11-27', kind: 'thanh', workshop: 'x2', qtyOk: 300, qtyExcept: 0, qtyReject: 0, workHoursHC: 6, workHoursTC: 2 },
  { id: 'qcv-28', date: '2026-11-28', kind: 'van', workshop: 'x2', qtyOk: 400, qtyExcept: 0, qtyReject: 0, workHoursHC: 6, workHoursTC: 2 }
];

const kindRows = cap.capQcKindRowsForPeriod('2026-W48', 'week');
const thanh = kindRows.find(k => k.kind === 'thanh');
const van = kindRows.find(k => k.kind === 'van');
assert.ok(thanh, 'phải có dòng Thanh');
assert.ok(van, 'phải có dòng Ván');
assert.equal(thanh.hours, 54, 'Thanh phải đếm giờ duy nhất theo từng ngày có record');
assert.ok(Math.abs(thanh.eff - (100 / 9)) < 0.001, 'Thanh phải cộng sản lượng theo ngày rồi chia giờ/định mức');
assert.equal(van.hours, 54, 'Ván phải đếm giờ duy nhất theo từng ngày có record');
assert.ok(Math.abs(van.eff - (1000 / 54)) < 0.001, 'Ván phải weighted theo giờ từng ngày');

const qcHours = cap.capQcHoursValues('2026-W48', 'week');
assert.equal(qcHours.hc, 108, 'giờ HC QC = 3 QC × 9h × 4 effective days');
assert.equal(qcHours.tc, null, 'không có giờ TC trong khoảng hành chính');
assert.equal(qcHours.hours, 108, 'giờ QC = tổng 108 giờ thực trong effective range');

state.hrEmployees.push(
  { id: 'qc-quit', name: 'QC Quit', department: 'QC', status: 'quit', joinDate: '2026-11-25', quitDate: '2026-11-28' },
  { id: 'qc-join', name: 'QC Join', department: 'QC', status: 'active', joinDate: '2026-11-27' },
  { id: 'qc-future', name: 'QC Future', department: 'QC', status: 'active', joinDate: '2026-12-01' }
);
state.hrAssignments.push(
  { id: 'asg-quit-28', date: '2026-11-28', department: 'QC', positionId: 'qc-position', employeeId: 'qc-quit', start: '07:00', end: '17:30' },
  { id: 'asg-join-27', date: '2026-11-27', department: 'QC', positionId: 'qc-position', employeeId: 'qc-join', start: '07:00', end: '17:30' },
  { id: 'asg-join-28', date: '2026-11-28', department: 'QC', positionId: 'qc-position', employeeId: 'qc-join', start: '07:00', end: '17:30' }
);
const qcHoursWithJoinQuit = cap.capQcHoursValues('2026-W48', 'week');
assert.equal(qcHoursWithJoinQuit.hc, 135, 'QC active và quit trong range phải cộng đúng; nhân viên chưa join/nhân viên sau quit không cộng');
assert.equal(qcHoursWithJoinQuit.hours, 135, 'giờ QC trực tiếp phải cộng thêm nhân viên QC join/quit trong effective range');

const x1Hours = cap.capDepartmentHoursValues('x1', '2026-W48', 'week');
const x2Hours = cap.capDepartmentHoursValues('x2', '2026-W48', 'week');
assert.equal(x1Hours.weekKey, '2026-W48', 'helper X1 phải trả về cùng khóa kỳ');
assert.equal(x2Hours.weekKey, '2026-W48', 'helper X2 phải trả về cùng khóa kỳ');
assert.equal(x1Hours.hc, 54, 'X1 = 2 nhân viên × 9h × 3 ngày bố trí');
assert.equal(x1Hours.hours, 54, 'X1 tổng giờ thực = 54 giờ trong 3 ngày bố trí');
assert.equal(x2Hours.hc, 54, 'X2 = 2 nhân viên × 9h × 3 ngày bố trí');
assert.equal(x2Hours.hours, 54, 'X2 tổng giờ thực = 54 giờ trong 3 ngày bố trí');

const capJs = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const cardStart = capJs.indexOf('function capLaborCard');
const chartStart = capJs.indexOf("const laborCanvas = document.getElementById('cap-labor-chart')");
const chartEnd = capJs.indexOf('state.capacityLaborInstance', chartStart);
const cardSource = cardStart >= 0
  ? capJs.slice(cardStart, capJs.indexOf('function capLaborChartCard', cardStart))
  : '';
const chartSource = chartStart >= 0
  ? capJs.slice(chartStart, chartEnd >= 0 ? chartEnd : capJs.length)
  : '';
const dashboardCardsStart = capJs.indexOf('function capDashboardCardsHtml');
const dashboardCardsEnd = capJs.indexOf('function destroyCapacitySummaryCharts', dashboardCardsStart);
const dashboardCardsSource = dashboardCardsStart >= 0
  ? capJs.slice(dashboardCardsStart, dashboardCardsEnd >= 0 ? dashboardCardsEnd : capJs.length)
  : '';
const summaryChartsStart = capJs.indexOf('function renderCapacitySummaryCharts');
const summaryChartsEnd = capJs.indexOf('// ─── DẢI TRỰC QUAN', summaryChartsStart);
const summaryChartsSource = summaryChartsStart >= 0
  ? capJs.slice(summaryChartsStart, summaryChartsEnd >= 0 ? summaryChartsEnd : capJs.length)
  : '';

assert.ok(cardSource, 'phải tìm thấy nguồn thẻ lao động');
assert.ok(chartSource, 'phải tìm thấy nguồn biểu đồ lao động');
assert.equal(cardSource.includes('capQcEmployeeIds'), false, 'card lao động không được dùng capQcEmployeeIds');
assert.equal(chartSource.includes('capQcEmployeeIds'), false, 'chart lao động không được dùng capQcEmployeeIds');
assert.ok(capJs.includes('import { qcFinalDayHoursOf, qcFinalDisplay }'), 'capacity phải dùng qcFinalDayHoursOf cùng qcFinalDisplay');
assert.ok(capJs.includes('function capQcKindRowsForPeriod'), 'capacity phải có hàm QC kind theo kỳ');
assert.ok(capJs.includes('function capQcHoursValues'), 'capacity phải có hàm giờ QC theo kỳ');
assert.ok(capJs.includes('function capDepartmentHoursValues'), 'capacity phải có helper giờ theo bộ phận');
const kindRowsStart = capJs.indexOf('function capQcKindRowsForPeriod');
const kindRowsEnd = capJs.indexOf('function capQcEfficiencyCard', kindRowsStart);
const kindRowsSource = kindRowsStart >= 0
  ? capJs.slice(kindRowsStart, kindRowsEnd >= 0 ? kindRowsEnd : capJs.length)
  : '';
assert.ok(kindRowsSource.includes('qcFinalDayHoursOf(date, dayDisplays)'), 'capQcKindRowsForPeriod phải tính giờ duy nhất bằng qcFinalDayHoursOf');

const departmentHoursStart = capJs.indexOf('function capDepartmentHoursValues');
const departmentHoursEnd = capJs.indexOf('function capQcHoursValues', departmentHoursStart);
const departmentHoursSource = departmentHoursStart >= 0
  ? capJs.slice(departmentHoursStart, departmentHoursEnd >= 0 ? departmentHoursEnd : capJs.length)
  : '';
assert.ok(departmentHoursSource.includes('const effective = capEffectiveRangeForAttendance(range)'), 'helper bộ phận phải lặp effective range');
assert.ok(departmentHoursSource.includes('while (cur <= to)'), 'helper bộ phận phải duyệt từng ngày trong effective range');
assert.ok(departmentHoursSource.includes("capDeptMatchesWorkshop(e.department, ws)"), 'helper bộ phận phải lấy nhân sự theo ws QC/X1/X2');
assert.ok(departmentHoursSource.includes("status === 'active'"), 'helper bộ phận phải lấy nhân viên trạng thái active');
assert.ok(departmentHoursSource.includes("status === 'quit'"), 'helper bộ phận phải lấy nhân viên đã nghỉ chỉ khi có quitDate trong effective range');
assert.ok(departmentHoursSource.includes('join && join > date'), 'helper bộ phận phải tôn trọng joinDate theo từng ngày');
assert.ok(departmentHoursSource.includes('quit && quit < date'), 'helper bộ phận phải tôn trọng quitDate theo từng ngày');
assert.equal(departmentHoursSource.includes('const qcIds'), false, 'helper bộ phận không được lấy nhân sự từ qcIds');
assert.equal(departmentHoursSource.includes("capDepartmentEmployeeIds('qc'"), false, 'helper bộ phận không được gọi capDepartmentEmployeeIds');
assert.ok(departmentHoursSource.includes('hrAssignmentsOf(date)'), 'helper bộ phận phải đọc bố trí theo từng ngày');
assert.ok(departmentHoursSource.includes('String(a.employeeId) === String(e.id)'), 'helper bộ phận phải tìm bố trí theo employeeId');
assert.ok(departmentHoursSource.includes('hrSplitHoursHCDate'), 'helper bộ phận phải cộng HC/TC bằng hrSplitHoursHCDate');
assert.ok(departmentHoursSource.includes('ciTimesheetHours(e, dept, date)'), 'helper bộ phận phải dùng giờ máy khi nhân viên không có bố trí');
assert.ok(departmentHoursSource.includes("const dept = String(a.department || e.department || ws).trim()"), 'helper phải hỗ trợ dept X1/X2/QC từ assignment');
assert.equal(departmentHoursSource.includes('hrAssignmentScheduleOf'), false, 'helper bộ phận không được dùng hrAssignmentScheduleOf');
assert.ok(departmentHoursSource.includes("String(e.department || ws).trim()"), 'helper phải hỗ trợ fallback timesheet theo bộ phận');

const qcHoursStart = capJs.indexOf('function capQcHoursValues');
const qcHoursEnd = capJs.indexOf('function capQcEmployeeIds', qcHoursStart);
const qcHoursSource = qcHoursStart >= 0
  ? capJs.slice(qcHoursStart, qcHoursEnd >= 0 ? qcHoursEnd : capJs.length)
  : '';
assert.ok(qcHoursSource.includes("return capDepartmentHoursValues('qc', key, mode);"), 'capQcHoursValues phải là wrapper gọi helper QC');
assert.ok(capJs.includes('ciTimesheetHours') && capJs.includes("import { attStatusOf"), 'capacity phải import ciTimesheetHours từ hr.js');
assert.equal(departmentHoursSource.includes('qcFinalDayHoursOf'), false, 'helper bộ phận không được dùng qcFinalDayHoursOf');
assert.equal(departmentHoursSource.includes('dayRecords.length'), false, 'helper bộ phận không được chặn bằng điều kiện dayRecords.length');
assert.ok(/capQcKindRowsForPeriod,\s*capDepartmentHoursValues,\s*capQcHoursValues/.test(capJs), 'QC wrapper và helper bộ phận phải được export');
assert.ok(dashboardCardsSource.includes('capDepartmentHoursValues(ws, w.weekKey, mode)'), 'thẻ dashboard phải dùng helper cho mọi bộ phận');
assert.ok(summaryChartsSource.includes('capDepartmentHoursValues(ws, k, mode)'), 'biểu đồ capacity phải dùng helper cho mọi bộ phận');
assert.equal(dashboardCardsSource.includes("capDepartmentHoursValues('qc',"), false, 'card không được hard-code riêng QC');
assert.equal(dashboardCardsSource.includes("capDepartmentHoursValues('x1',"), false, 'card không được hard-code riêng X1');
assert.equal(dashboardCardsSource.includes("capDepartmentHoursValues('x2',"), false, 'card không được hard-code riêng X2');
assert.equal(summaryChartsSource.includes("capDepartmentHoursValues('qc',"), false, 'chart không được hard-code riêng QC');
assert.equal(summaryChartsSource.includes("capDepartmentHoursValues('x1',"), false, 'chart không được hard-code riêng X1');
assert.equal(summaryChartsSource.includes("capDepartmentHoursValues('x2',"), false, 'chart không được hard-code riêng X2');

console.log('PASS capacity-qc: QC metrics và nguồn thẻ/biểu đồ dùng nhân sự theo bộ phận');
