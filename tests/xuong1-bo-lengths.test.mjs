// tests/xuong1-bo-lengths.test.mjs — luồng Bổ → tồn sau sấy → Lọc Thanh nhiều lô.
'use strict';
import fs from 'node:fs';
import { readXuong2Source } from './helpers/xuong2-source.mjs';

function makeEl(id) {
  const attrs = {};
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500, attrs,
    classList: {
      _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove() {}, focus() {}, click() {}, animate() { return { cancel() {} }; },
    setAttribute(k, v) { attrs[k] = String(v); if (k === 'hidden') el.hidden = true; },
    removeAttribute(k) { delete attrs[k]; if (k === 'hidden') el.hidden = false; },
    getAttribute(k) { return (k in attrs) ? attrs[k] : null; },
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), drawImage() {} }),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    scrollIntoView() {}, scrollTo() {}, blur() {}, scroll() {}, reset() {}
  };
  return el;
}
const els = new Map();
global.document = {
  body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  activeElement: null, readyState: 'complete', visibilityState: 'visible',
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  createElement: () => makeEl(), createTextNode: t => ({ textContent: t }),
  querySelector: () => makeEl(), querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {}, escapeCSS: s => s
};
global.location = { href: 'http://localhost:8080/', origin: 'http://localhost:8080', pathname: '/', search: '', hash: '', reload() {} };
global.history = { replaceState() {}, pushState() {}, back() {}, state: null };
Object.defineProperty(global, 'navigator', { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
const storeBacking = new Map();
global.localStorage = {
  getItem: k => storeBacking.has(k) ? storeBacking.get(k) : null,
  setItem: (k, v) => { storeBacking.set(k, String(v)); },
  removeItem: k => { storeBacking.delete(k); },
  clear: () => storeBacking.clear(),
  key: i => [...storeBacking.keys()][i] ?? null,
  get length() { return storeBacking.size; }
};
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.dispatchEvent = () => true;
global.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 0);
global.cancelAnimationFrame = clearTimeout;
global.window = global; global.self = global;
global.alert = () => {}; global.confirm = () => true; global.prompt = () => '';
global.lucide = { createIcons() {} };
global.Chart = class {
  constructor(ctx, cfg) { this.ctx = ctx; this.config = cfg; this.data = (cfg && cfg.data) || { labels: [], datasets: [] }; }
  update() {} resize() {} destroy() {} render() {} reset() {} getDatasetMeta() { return { data: [] }; }
};
Chart.register = () => {};
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};
global.XLSX = {
  utils: { book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}), json_to_sheet: () => ({}), book_append_sheet() {}, encode_cell: () => 'A1', decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }) },
  writeFile() {}, write: () => new ArrayBuffer(8)
};
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });
global.Image = class { set src(_) {} addEventListener() {} };
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

let pass = 0, fail = 0;
function check(label, condition) {
  if (condition) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const idxHtml = read('../index.html');
const stylesCss = read('../styles.css');
const eventsSrc = read('../js/events.js');
const capacitySrc = read('../js/capacity.js');
const stateSrc = read('../js/state.js');
const exportSrc = read('../js/export-xlsx.js');
const xuong2SrcParser = readXuong2Source();
const { state, STORAGE_KEY_X1_BO_LENGTHS, STORAGE_KEY_X1_BO_WIDTHS } = await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'kanban-view';
const x1 = await import('../js/xuong2.js');
const spBO = x1.X1_CHAIN_SPECS.find(spec => spec.key === 'bo');
const spLT = x1.X1_CHAIN_SPECS.find(spec => spec.key === 'locThanh');
const g = id => document.getElementById(id);
const sourceBox = g('x1-loc-thanh-source-rows');
const matrixBox = g('x1-loc-thanh-length-rows');

console.log('--- BIỂU THỨC SỐ AN TOÀN CHO MA TRẬN ---');
check('Parser biểu thức an toàn được export cho test',
  typeof x1.parseArithmeticExpression === 'function' &&
  typeof x1.parseSafeArithmeticExpression === 'function' &&
  typeof x1.parseX1MatrixValue === 'function' &&
  typeof x1.applyX1MatrixExpressionInput === 'function');
check('Ngày lô chỉ nhận serial Excel trong khoảng hợp lệ',
  typeof x1.x1LtBatchDate === 'function' &&
  x1.x1LtBatchDate(new Date(Date.UTC(2024, 0, 1))) === '2024-01-01' &&
  x1.x1LtBatchDate(45292) === '2024-01-01' &&
  x1.x1LtBatchDate('45292') === '2024-01-01' &&
  x1.x1LtBatchDate('45292.5') === '2024-01-01' &&
  x1.x1LtBatchDate(0.5) === '' &&
  x1.x1LtBatchDate('0.5') === '' &&
  x1.x1LtBatchDate(19999) === '' &&
  x1.x1LtBatchDate(80000) === '' &&
  x1.x1LtBatchDate('80000') === '');
check('Source ngày lô và giới hạn serial có kiểm tra tĩnh',
  xuong2SrcParser.includes('serial >= 20000 && serial < 80000') &&
  xuong2SrcParser.includes('const batchDate = x1LtBatchDate(source.date);') &&
  xuong2SrcParser.includes('if (batchDate) dateEl.value = batchDate;'));
check('Parser tính + - * /, ngoặc và thứ tự phép tính',
  x1.parseArithmeticExpression('123+123') === 246 &&
  x1.parseArithmeticExpression('10+2*5') === 20 &&
  x1.parseArithmeticExpression('(100-25)/5') === 15 &&
  x1.parseArithmeticExpression('-10+25') === 15 &&
  x1.parseArithmeticExpression('8/2*3') === 12);
check('Parser hỗ trợ dấu thập phân phẩy/chấm',
  x1.parseArithmeticExpression('1,5+2.25') === 3.75 &&
  x1.parseArithmeticExpression('12,5/2') === 6.25 &&
  x1.parseX1MatrixValue('40,5+9,5') === 50);
check('Biểu thức chưa đủ/không hợp lệ/chia 0 không bị tính',
  x1.parseArithmeticExpression('123+') == null &&
  x1.parseArithmeticExpression('123/0') == null &&
  x1.parseArithmeticExpression('(123+123') == null &&
  x1.parseArithmeticExpression('123abc') == null &&
  x1.parseArithmeticExpression('1,2,3') == null);
const arithmeticInput = makeEl('expression-input');
arithmeticInput.value = '123+45';
check('Ô nhập giữ nguyên expression khi gõ',
  arithmeticInput.value === '123+45');
check('Parser biểu thức đang gõ đọc đúng tổng liên tục',
  x1.parseArithmeticExpression(arithmeticInput.value) === 168 &&
  x1.parseX1MatrixValue(arithmeticInput.value) === 168);
const blurInput = makeEl('blur-expression');
blurInput.value = '123+45';
x1.applyX1MatrixExpressionInput(blurInput);
check('Blur/change áp dụng helper và thay expression bằng kết quả',
  blurInput.value === '168');
const enterInput = makeEl('enter-expression');
enterInput.value = '123+45';
x1.applyX1MatrixExpressionInput(enterInput);
check('Enter áp dụng helper và thay expression bằng kết quả',
  enterInput.value === '168');
arithmeticInput.value = '123+';
x1.applyX1MatrixExpressionInput(arithmeticInput);
check('Biểu thức chưa hoàn chỉnh giữ nguyên',
  arithmeticInput.value === '123+');
arithmeticInput.value = '123/0';
x1.applyX1MatrixExpressionInput(arithmeticInput);
check('Biểu thức chia 0/không hợp lệ giữ nguyên',
  arithmeticInput.value === '123/0');
check('Listeners chỉ finalize expression ở change/blur/Enter/submit, không thay text trong input',
  !eventsSrc.includes("safeOn(base + '-' + part, 'input', e => {\n          if (sp.key === 'locThanh') applyX1MatrixExpressionInput") &&
  !eventsSrc.includes("ltSourceRows.addEventListener('input', e => {\n        if (e && e.target) applyX1MatrixExpressionInput") &&
  !eventsSrc.includes("ltRows.addEventListener('input', e => {\n        if (e && e.target) applyX1MatrixExpressionInput") &&
  eventsSrc.includes("safeOn(base + '-' + part, 'change'") &&
  eventsSrc.includes("safeOn(base + '-' + part, 'blur'") &&
  eventsSrc.includes("safeOn(base + '-' + part, 'keydown'") &&
  eventsSrc.includes("ltRows.addEventListener('blur'") &&
  eventsSrc.includes("ltRows.addEventListener('keydown'") &&
  eventsSrc.includes("finalizeLocThanhExpressions();"));
check('Implementation parser không dùng eval hoặc Function',
  !xuong2SrcParser.includes('eval(') &&
  !/new\s+Function/.test(xuong2SrcParser) &&
  !/\bFunction\s*\(/.test(xuong2SrcParser));
check('Helper đầu ra Lọc Thanh: đạt+loại có ưu tiên; fallback ma trận kg/dòng dài kg; không dùng qtyIn',
  typeof x1.x1LocThanhOutputQtyOf === 'function' &&
  x1.x1LocThanhOutputQtyOf({ qtyOk: 60 }) === 60 &&
  x1.x1LocThanhOutputQtyOf({ qtyLoai: 10 }) === 10 &&
  x1.x1LocThanhOutputQtyOf({ qtyIn: 100, qtyOk: 60, qtyLoai: 10 }) === 70 &&
  x1.x1LocThanhOutputQtyOf({ qtyIn: 100, matrixRows: [{ weights: { bo: 60, loai: 10 } }] }) === 70 &&
  x1.x1LocThanhOutputQtyOf({ qtyIn: 100, lengthRows: [{ kg: 60 }, { kg: 10 }] }) === 70 &&
  (() => {
    const start = xuong2SrcParser.indexOf('function x1LocThanhOutputQtyOf(r)');
    if (start < 0) return false;
    const end = xuong2SrcParser.indexOf('\n  function ', start + 1);
    const body = xuong2SrcParser.slice(start, end < 0 ? xuong2SrcParser.length : end);
    return !body.includes('r.qtyIn');
  })());
check('Card Lọc Thanh dùng helper qtyOf; capacity dùng helper riêng cho locThanh và giữ d.qtyIn ở 3 X1 đầu',
  xuong2SrcParser.includes("qtyOf: r => spec.key === 'locThanh'") &&
  xuong2SrcParser.includes('x1LocThanhOutputQtyOf(r)') &&
  capacitySrc.includes("qty: c.spec === 'locThanh' ? x1LocThanhOutputQtyOf(r) : d.qtyIn") &&
  capacitySrc.includes('x1LocThanhOutputQtyOf'));

console.log('--- CẤU TRÚC VÀ DANH MỤC ---');
check('Lọc Thanh/Bó Xô dùng checkbox hoàn tất từng lô, không có ô kg phân bổ nguồn',
  idxHtml.includes('<input type="text" inputmode="decimal" id="x1-loc-thanh-ok"') &&
  idxHtml.includes('<input type="text" inputmode="decimal" id="x1-loc-thanh-loai"') &&
  xuong2SrcParser.includes('<input type="checkbox" data-x1-lt-source-done') &&
  !xuong2SrcParser.includes('data-x1-lt-source-in') &&
  xuong2SrcParser.includes('<input type="text" inputmode="decimal" class="x1-lt-kg"') &&
  xuong2SrcParser.includes('<input type="text" inputmode="decimal" class="x1-lt-c"') &&
  xuong2SrcParser.includes('<input type="text" inputmode="numeric" min="0" step="1" class="x1-lt-c"'));
const appVersion = (stateSrc.match(/APP_VERSION\s*=\s*'(v\d+)'/) || [])[1];
check('Bổ KHÔNG còn bản rộng (chọn tại ma trận Lọc Thanh); không có picker chiều dài ở Bổ',
  !idxHtml.includes('id="x1-bo-widths-btn"') && !idxHtml.includes('x1-bo-width-picker') &&
  !idxHtml.includes('id="x1-bo-lengths-btn"') &&
  idxHtml.includes('id="btn-x1-lt-length-catalog"') &&
  idxHtml.includes('x1-loc-thanh-length-wrap'));
check('Lọc Thanh chọn nhiều lô bằng popover; chip gọn có số còn và Hết riêng từng lô',
  idxHtml.includes('id="x1-loc-thanh-source-options"') &&
  idxHtml.includes('id="x1-lt-source-dropdown"') &&
  idxHtml.includes('id="x1-lt-source-trigger"') &&
  idxHtml.includes('aria-controls="x1-loc-thanh-source-options"') &&
  !idxHtml.includes('id="btn-x1-lt-add-source"') &&
  !idxHtml.includes('>Thêm lô</button>') &&
  idxHtml.includes('id="x1-loc-thanh-source-rows"') &&
  xuong2SrcParser.includes('data-x1-lt-source-remove') &&
  xuong2SrcParser.includes('Đã chọn ${sources.length} lô · ${doneCount} lô hết') &&
  !idxHtml.includes('Tổng KL Ước Tính') &&
  !idxHtml.includes('Kg ước tính') &&
  !idxHtml.includes('id="x1-loc-thanh-loss-type"') && !idxHtml.includes('id="x1-loc-thanh-loss-note"') &&
  !idxHtml.includes('x1-lt-drying-note') &&
  idxHtml.includes('x1-lt-done-row" hidden'));
check('Thanh công cụ nhập hàng loạt dùng menu Excel; phiếu in ở header; preview giữ logic cũ',
  idxHtml.includes('id="x1-lt-excel-menu-button"') &&
  idxHtml.includes('Excel <span') &&
  idxHtml.includes('>Tải mẫu</button>') &&
  idxHtml.includes('>Nhập file</button>') &&
  idxHtml.includes('>Dán từ Excel</button>') &&
  idxHtml.includes('id="btn-x1-lt-paper"') &&
  idxHtml.includes('id="x1-lt-import-file" accept=".xlsx,.xls,.xlsm" hidden') &&
  idxHtml.includes('id="x1-lt-batch-panel" hidden') &&
  idxHtml.includes('id="x1-lt-batch-text"') &&
  idxHtml.includes('V1:200kg;V2:300kg') &&
  idxHtml.includes('id="x1-lt-batch-preview"') &&
  idxHtml.includes('id="btn-x1-lt-batch-apply"'));
check('Batch Excel có headers đúng, match lô, preview xác nhận và không tự phân bổ',
  xuong2SrcParser.includes("'Ngày', 'Mã lô và kg', 'Hình thức', 'Loại nan'") &&
  xuong2SrcParser.includes("'Chiều dài mm', 'Bản rộng ly', 'Khối lượng kg', 'Đóng lô'") &&
  xuong2SrcParser.includes("import { ensureXlsx } from './xlsx-lazy.js'") &&
  xuong2SrcParser.includes('function x1LtBatchLotAllocations') &&
  xuong2SrcParser.includes('function x1LtBatchPlanOf') &&
  xuong2SrcParser.includes('Không tìm thấy mã lô nguồn') &&
  xuong2SrcParser.includes('window.confirm(message)') &&
  xuong2SrcParser.includes('không tự phân bổ'));
const x1LtExportBlock = xuong2SrcParser.slice(xuong2SrcParser.lastIndexOf('export {'));
check('Các hàm Excel hàng loạt và in phiếu được export công khai',
  ['downloadX1LtTemplate', 'openX1LtPaperForm', 'openX1LtBatchPanel',
    'handleX1LtImportFile', 'applyX1LtBatchText', 'applyX1LtParsedRows', 'x1LtBatchDate']
    .every(name => new RegExp('\\b' + name + '\\s*,').test(x1LtExportBlock)));
check('Events wire toolbar, file, preview and apply through safeOn',
  eventsSrc.includes("safeOn('btn-x1-lt-template'") &&
  eventsSrc.includes("safeOn('btn-x1-lt-import'") &&
  eventsSrc.includes("safeOn('x1-lt-import-file', 'change'") &&
  eventsSrc.includes("safeOn('x1-lt-batch-text', 'input'") &&
  eventsSrc.includes("safeOn('btn-x1-lt-batch-apply'") &&
  eventsSrc.includes("safeOn('btn-x1-lt-paper'") &&
  eventsSrc.includes("setLtSourceOpen(false)") &&
  eventsSrc.includes("setLtExcelMenuOpen(false)") &&
  eventsSrc.includes('data-x1-lt-source-remove'));
check('Phơi Sấy ẩn khỏi thao tác và công suất; lưu schema cũ để đọc lịch sử',
  /id="x1-phoi-say-card" hidden/.test(idxHtml) &&
  !/<option value="phoiSay">/.test(idxHtml) &&
  !/id:\s*'x1phoisay'/.test(capacitySrc) &&
  x1.X1_CHAIN_SPECS.some(spec => spec.key === 'phoiSay'));
check('Events và CSS nối đủ giao diện nhiều lô, danh mục và ma trận kho',
  eventsSrc.includes('data-x1-lt-select-source') &&
  eventsSrc.includes('x1LtAddSource') && eventsSrc.includes('x1LtRemoveSource') &&
  eventsSrc.includes('setLtSourceOpen(false)') &&
  eventsSrc.includes('x1LtLengthAdd') && stylesCss.includes('.x1-lt-source-options') &&
  stylesCss.includes('.x1-lt-source-trigger') &&
  stylesCss.includes('.x1-lt-source-rows') &&
  stylesCss.includes('.x1-kho-history-block') &&
  (idxHtml.includes('Ma Trận Tồn Nan') || idxHtml.includes('Tồn Theo Kích Thước') || idxHtml.includes('Lịch Sử Xuất Hàng')));
check('Cache APP_VERSION đồng bộ giữa state.js và sw.js', (() => {
  const swVersion = (read('../sw.js').match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  return /^v\d+$/.test(appVersion || '') && !!swVersion && swVersion === appVersion;
})());
check('Export Excel có các trường phân bổ nguồn và chênh kg',
  exportSrc.includes('Nguồn theo lô / kg lấy') &&
  exportSrc.includes('KL Chênh (kg)') && exportSrc.includes('Lý do chênh'));

check('11 kích thước dài chuẩn luôn có trong danh mục dùng chung',
  x1.x1BoLengthAll().join(',') === '50,60,65,70,75,80,87,90,95,100,105');
state.x1BoLengthOptions = [];
storeBacking.delete(STORAGE_KEY_X1_BO_LENGTHS);
x1.loadX1BoLengthOptions();
g('x1-lt-length-new').value = '120';
x1.x1LtLengthAdd();
check('Kích thước ngoài chuẩn được lưu vào danh mục dùng chung',
  x1.x1BoLengthAll().includes(120) &&
  JSON.parse(localStorage.getItem(STORAGE_KEY_X1_BO_LENGTHS) || '[]').includes(120));
g('x1-lt-length-new').value = '5';
x1.x1LtLengthAdd();
check('Từ chối kích thước ngoài giới hạn', !x1.x1BoLengthAll().includes(5));
check('Bản rộng mặc định của ma trận là 6/11/13/15/21 ly',
  JSON.stringify(x1.X1_LT_WIDTH_DEFAULTS) === '[6,11,13,15,21]');
check('Phân loại mới đủ 6 cột đúng thứ tự; "B non tóp" đổi nhãn thành "B" (giữ id + dữ liệu cũ)',
  JSON.stringify(x1.X1_LT_CLASSES.map(c => c.id)) === JSON.stringify(['A', 'A1', 'nonbt', 'bau', 'bnont', 'loai']) &&
  x1.X1_LT_CLASSES.find(c => c.id === 'bnont').label === 'B');

console.log('--- NHIỀU LÔ, PHIẾU BỔ VÀ ĐỐI SOÁT KHỐI LƯỢNG ---');
state.xuong1SaySinhRecords = [
  { id: 'ss-lot-1', code: 'SS-B1', qty: 500 },
  { id: 'ss-lot-2', code: 'SS-B2', qty: 750 }
];
state.xuong1BocRecords = [
  { id: 'boc-lot-1', saySinhId: 'ss-lot-1', qty: 100 },
  { id: 'boc-lot-2', saySinhId: 'ss-lot-2', qty: 70 }
];
state.xuong1LocOngRecords = [
  { id: 'loc-ong-lot-1', lotCode: 'B1', bocId: 'boc-lot-1', qtyOk: 100 },
  { id: 'loc-ong-lot-2', lotCode: 'B2', bocId: 'boc-lot-2', qtyOk: 70 }
];
state.xuong1CatMatRecords = [];
const bo1 = {
  id: 'bo-lot-1', lotCode: 'B1', date: '2026-11-03', qtyIn: 100, qtyOk: 100,
  srcType: 'Vầu thanh', srcSupplier: 'NCC Một',
  sourceAllocations: [{ sourceType: 'locOng', sourceId: 'loc-ong-lot-1', qty: 100 }]
};
const bo2 = {
  id: 'bo-lot-2', lotCode: 'B2', date: '2026-11-04', qtyIn: 70, qtyOk: 70,
  srcType: 'Vầu thanh', srcSupplier: 'NCC Hai',
  sourceAllocations: [{ sourceType: 'locOng', sourceId: 'loc-ong-lot-2', qty: 70 }]
};
state.xuong1BoRecords = [bo1, bo2];
state.xuong1PhoiSayRecords = [];
state.xuong1LocThanhRecords = [];
state.x1LocThanhEditId = null;
sourceBox.querySelectorAll = () => [];
matrixBox.querySelectorAll = () => [];
g('x1-loc-thanh-mode').value = 'bo-xo';
x1.fillX1ChainOptions(spLT);
const sourceOptionsHtml = g('x1-loc-thanh-source-options').innerHTML;
check('Danh sách chọn lô hiển thị checkbox, thông tin đầy đủ và không hiện tồn kg theo phiếu Bổ',
  (sourceOptionsHtml.match(/type="checkbox" data-x1-lt-select-source/g) || []).length === 2 &&
  sourceOptionsHtml.includes('B1') && sourceOptionsHtml.includes('03/11/26') &&
  sourceOptionsHtml.includes('NCC Một') && !sourceOptionsHtml.includes('Bản rộng') &&
  !sourceOptionsHtml.includes('Còn theo phiếu Bổ') &&
  sourceOptionsHtml.includes('Danh định Sấy Sinh 500 kg') &&
  sourceOptionsHtml.includes('Danh định Sấy Sinh 750 kg'));
const boZeroOpen = { id: 'bo-zero-open', lotCode: 'ZERO-OPEN', qtyIn: 0, qtyOk: 0 };
state.xuong1BoRecords.push(boZeroOpen);
x1.fillX1ChainOptions(spLT);
check('Nguồn có kg còn lại bằng 0 bị loại khỏi danh sách chọn',
  !g('x1-loc-thanh-source-options').innerHTML.includes('ZERO-OPEN') &&
  x1.sourceRemainingForLocThanh(boZeroOpen) === 0 &&
  x1.x1LocThanhSourceRemainingOf(boZeroOpen, null) === 0);
x1.x1LocThanhMarkLotDone(boZeroOpen, true);
x1.fillX1ChainOptions(spLT);
check('Nguồn đã đóng hết kg còn lại bằng 0 và bị loại khỏi danh sách chọn',
  x1.sourceRemainingForLocThanh(boZeroOpen) === 0 &&
  x1.x1LocThanhSourceRemainingOf(boZeroOpen, null) === 0 &&
  !g('x1-loc-thanh-source-options').innerHTML.includes('ZERO-OPEN'));
x1.x1LocThanhMarkLotDone(boZeroOpen, false);
x1.fillX1ChainOptions(spLT);
x1.x1LtAddSource(bo1.id);
x1.x1LtAddSource(bo2.id);
check('Mỗi dòng lô có checkbox hoàn tất riêng và không có ô kg phân bổ',
  (sourceBox.innerHTML.match(/data-x1-lt-source-done(?:\s|>)/g) || []).length === 2 &&
  !sourceBox.innerHTML.includes('data-x1-lt-source-in') &&
  !sourceBox.innerHTML.includes('data-x1-lt-dry-available') &&
  !sourceBox.innerHTML.includes('data-x1-lt-adjustment-reason'));
g('x1-loc-thanh-mode').value = 'loc-thanh';
x1.syncX1LocThanhMode();
check('Workspace ticket đã được render thay cho ma trận 60 chip cũ',
  matrixBox.innerHTML.includes('x1-lt-ticket-toolbar') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-add') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-chip') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-width') &&
  !matrixBox.innerHTML.includes('<select data-x1-lt-ticket-length'));
g('x1-loc-thanh-mode').value = 'bo-xo';
x1.syncX1LocThanhMode();
x1.x1LtTicketToggleLength(50);
x1.x1LtTicketToggleWidth('11');
check('Bó xô dùng ma trận kích thước/bản rộng nhưng chỉ còn hai cột khối lượng',
  matrixBox.innerHTML.includes('KL Bó') && matrixBox.innerHTML.includes('KL Loại') &&
  !matrixBox.innerHTML.includes('>A1<') && !matrixBox.innerHTML.includes('Bánh tẻ') &&
  matrixBox.innerHTML.includes('data-x1-lt-c="bo"') &&
  matrixBox.innerHTML.includes('data-x1-lt-c="loai"'));
g('x1-loc-thanh-mode').value = 'loc-thanh';
x1.syncX1LocThanhMode();
check('Events + CSS nối chip bản rộng 2 cấp; đã bỏ wiring picker bản rộng Bổ và ô select cũ',
  eventsSrc.includes('x1LtToggleWidth') && !eventsSrc.includes('x1-bo-widths-btn') &&
  !eventsSrc.includes('data-x1-lt-row-width') && stylesCss.includes('.x1-lt-wchip'));

function fakeAllocationRow(sourceId, done) {
  const fields = done == null ? {} : {
    '[data-x1-lt-source-done]': { checked: !!done }
  };
  return {
    getAttribute: name => name === 'data-x1-lt-source-row' ? sourceId
      : null,
    querySelector: selector => fields[selector] || null
  };
}
function setAllocationRows(rows) {
  sourceBox.querySelectorAll = selector => selector === '[data-x1-lt-source-row]' ? rows : [];
}
function fakeMatrixCell(width, length, category, value) {
  return {
    getAttribute: name => name === 'data-x1-lt-width' ? String(width)
      : name === 'data-x1-lt-len' ? String(length)
        : name === 'data-x1-lt-c' ? category : null,
    value: String(value)
  };
}
function setMatrixCells(cells) {
  matrixBox.querySelectorAll = selector => selector === 'input[data-x1-lt-c]' ? cells : [];
}
function saveEvent() { return { preventDefault() {} }; }

setAllocationRows([
  fakeAllocationRow(bo1.id, null),
  fakeAllocationRow(bo2.id, null)
]);
setMatrixCells([
  fakeMatrixCell(11, 50, 'A', '10*4'),
  fakeMatrixCell(11, 50, 'A1', '(50-10)/2')
]);
g('x1-loc-thanh-mode').value = 'loc-thanh';
const parsedAllocations = x1.x1LtReadSourceAllocations();
const parsedMatrix = x1.x1LtMatrixRead();
check('Đọc phân bổ nguồn bằng 0 và ô ma trận expression trả đúng số để tính',
  parsedAllocations.find(a => a.sourceId === bo1.id)?.qtyIn === 0 &&
  parsedAllocations.find(a => a.sourceId === bo2.id)?.qtyIn === 0 &&
  parsedMatrix?.ok === 60 &&
  parsedMatrix?.total === 60 &&
  parsedMatrix?.rows?.[0]?.weights?.A === 40 &&
  parsedMatrix?.rows?.[0]?.weights?.A1 === 20);

setAllocationRows([
  fakeAllocationRow(bo1.id, null),
  fakeAllocationRow(bo2.id, null)
]);
setMatrixCells([
  fakeMatrixCell(11, 50, 'A', 40),
  fakeMatrixCell(15, 50, 'A1', 20)
]);
g('x1-loc-thanh-date').value = '2026-11-05';
x1.handleX1ChainSubmit(spLT, saveEvent());
const firstFilter = state.xuong1LocThanhRecords[0];
check('Lưu lượt gom: qtyIn là tổng đầu ra và phân bổ từng nguồn bằng 0',
  !!firstFilter && firstFilter.qtyIn === 60 && firstFilter.lotAllocations.length === 2 &&
  firstFilter.lotAllocations[0].qtyDryAvailable == null &&
  firstFilter.lotAllocations[0].qtyIn === 0 &&
  firstFilter.lotAllocations[1].qtyDryAvailable == null &&
  firstFilter.lotAllocations[1].qtyIn === 0);
check('Đầu ra lưu ở cấp lượt gom, không phân bổ tỷ lệ về lô nguồn',
  firstFilter && firstFilter.matrixRows.length === 2 &&
  firstFilter.lotAllocations.every(allocation => !Object.prototype.hasOwnProperty.call(allocation, 'qtyOk')));
check('Tổng đầu ra không tạo chênh allocation và không bắt nhập lý do',
  firstFilter && firstFilter.qtyOk === 60 && firstFilter.qtyLoss === 0 &&
  !firstFilter.lossType && !firstFilter.lossNote);
check('Tồn kg còn lại truy theo từng lô sau khi lọc',
  x1.x1LocThanhSourceRemainingOf(bo1, null) === 100 &&
  x1.x1LocThanhSourceRemainingOf(bo2, null) === 70);
firstFilter.lotAllocations[0].qtyDryAvailable = 90;
check('Số cân sau sấy cũ không làm thay đổi tồn tính theo phiếu Bổ',
  x1.x1LocThanhSourceRemainingOf(bo1, null) === 100);
firstFilter.lotAllocations[0].qtyDryAvailable = null;
const firstDisplay = x1.x1ChainDisplay(spLT, firstFilter);
check('Lịch sử truy vết được mã cả hai lô và lưu snapshot kích thước',
  firstDisplay.lotCode === 'SS-B1 + SS-B2' && firstDisplay.sourceLots.length === 2 &&
  firstFilter.lengths.includes(120));
x1.renderX1CardOf(spLT.cardId);
const historyHtml = g('x1-loc-thanh-day-cards').innerHTML;
check('Lịch sử ưu tiên tổng kg theo bản rộng × kích thước; phần đối chiếu được thu gọn',
  historyHtml.includes('11 ly · 50 mm') && historyHtml.includes('40 kg') &&
  historyHtml.includes('15 ly · 50 mm') && historyHtml.includes('20 kg') &&
  historyHtml.includes('<details class="x1-lt-reference"') &&
  !historyHtml.includes('x1-lt-mini-table'));
check('P1. Lịch sử dòng chính TỔNG THEO BẢN RỘNG: 11 ly: 40 kg · 15 ly: 20 kg',
  historyHtml.includes('<strong>11 ly</strong>: 40 kg') &&
  historyHtml.includes('<strong>15 ly</strong>: 20 kg'));
check('P2. Chi tiết từng (bản rộng · kích thước) nằm trong details Chi tiết bấm mới xổ',
  historyHtml.includes('<details class="x1-lt-dim-full"><summary>Chi tiết</summary>') &&
  historyHtml.includes('x1-lt-dim-full-body') &&
  historyHtml.includes('11 ly · 50 mm') && historyHtml.includes('15 ly · 50 mm'));
const ltStart = idxHtml.indexOf('id="x1-loc-thanh-form"');
const ltFormHtml = idxHtml.slice(ltStart, idxHtml.indexOf('</form>', ltStart) + 7);
check('P3. Cấu trúc 3 nút Làm Mới > Lưu > CĐ sau (bỏ nút Lùi) + CSS 3 màu + icon điều hướng',
  ltFormHtml.indexOf('id="btn-cancel-x1-loc-thanh"') < ltFormHtml.indexOf('x1-stage-save') &&
  ltFormHtml.indexOf('x1-stage-save') < ltFormHtml.indexOf('id="btn-x1-lt-stage-next"') &&
  !idxHtml.includes('id="btn-x1-lt-stage-prev"') &&
  idxHtml.includes('x1-stage-next-arrow') && idxHtml.includes('<strong>CĐ sau</strong>') &&
  idxHtml.includes('data-lucide="arrow-right"') &&
  eventsSrc.includes("safeOn('btn-x1-lt-stage-next'") &&
  stylesCss.includes('.x1-stage-next-arrow') && stylesCss.includes('#78350f') &&
  stylesCss.includes('#15803d') && stylesCss.includes('#eff6ff') &&
  stylesCss.includes('#1e40af') && stylesCss.includes('text-shadow: none') &&
  stylesCss.includes('repeat(3, minmax(0, 1fr))'));


setAllocationRows([]);
setMatrixCells([]);
x1.x1LtAddSource(bo1.id);
setAllocationRows([fakeAllocationRow(bo1.id, null)]);
g('x1-loc-thanh-mode').value = 'bo-xo';
g('x1-loc-thanh-date').value = '2026-11-06';
g('x1-loc-thanh-ok').value = '10';
g('x1-loc-thanh-loai').value = '0';
setMatrixCells([fakeMatrixCell(11, 50, 'bo', 10)]);
x1.handleX1ChainSubmit(spLT, saveEvent());
check('Lưu đầu ra mà không phân bổ kg nguồn hoặc cần cân sau sấy',
  state.xuong1LocThanhRecords.length === 2 &&
  state.xuong1LocThanhRecords[1].qtyIn === 10 &&
  state.xuong1LocThanhRecords[1].lotAllocations[0].qtyIn === 0 &&
  state.xuong1LocThanhRecords[1].lotAllocations[0].qtyDryAvailable == null &&
  state.xuong1LocThanhRecords[1].matrixRows[0].weights.bo === 10 &&
  state.xuong1LocThanhRecords[1].matrixRows[0].width === 11 &&
  state.xuong1LocThanhRecords[1].matrixRows[0].len === 50);

setAllocationRows([]);
x1.x1LtAddSource(bo1.id);
setAllocationRows([fakeAllocationRow(bo1.id, null)]);
g('x1-loc-thanh-mode').value = 'bo-xo';
g('x1-loc-thanh-date').value = '2026-11-07';
g('x1-loc-thanh-ok').value = '20';
g('x1-loc-thanh-loai').value = '0';
setMatrixCells([fakeMatrixCell(15, 50, 'bo', 15), fakeMatrixCell(15, 50, 'loai', 5)]);
x1.handleX1ChainSubmit(spLT, saveEvent());
check('Lưu lượt Bó Xô, qtyIn theo tổng đầu ra không tạo chênh allocation',
  state.xuong1LocThanhRecords.length === 3 &&
  state.xuong1LocThanhRecords[2].qtyIn === 20 &&
  state.xuong1LocThanhRecords[2].lotAllocations[0].qtyIn === 0 &&
  state.xuong1LocThanhRecords[2].qtyLoss === 0 &&
  !state.xuong1LocThanhRecords[2].lossType &&
  !state.xuong1LocThanhRecords[2].lossNote);

console.log('--- KHO NAN VÀ BÁO CÁO ---');
const warehouse = x1.x1WarehouseStockSummary();
check('Kho Nan nhóm theo bản rộng × chiều dài, giữ số liệu phân loại để tham khảo',
  warehouse.matrixRows.some(row => row.width === 11 && row.len === 50 &&
    row.values['A'] === 40) &&
  warehouse.matrixRows.some(row => row.width === 15 && row.len === 50 &&
    row.values['Bó xô'] === 15) &&
  warehouse.matrixKinds.some(kind => kind.label === 'A'));
x1.renderX1CardOf('x1-kho-card');
check('Giao diện Kho Nan: vùng 2 là lịch sử xuất kho (ma trận đã gỡ)',
  !g('x1-kho-inventory').innerHTML.includes('x1-kho-matrix') &&
  (g('x1-kho-inventory').innerHTML.includes('x1-kho-history-block') ||
   g('x1-kho-inventory').innerHTML.includes('Chưa có giao dịch xuất hàng / tiêu hủy nào')));
const report = await import('../js/export-xlsx.js');
const exportData = report.buildX2ExportData('x1locthanh', {});
const exportText = JSON.stringify(exportData && exportData.aoa || []);
check('Excel có mã lô, kg lọc và cột chênh kg',
  exportText.includes('B1') && exportText.includes('B2') &&
  exportText.includes('Nguồn theo lô / kg lấy') &&
  exportText.includes('KL Chênh (kg)') &&
  exportText.includes('KL Bó') &&
  exportText.includes('KL Loại'));

console.log('--- THEO DÕI CỘNG DỒN THEO LÔ BỔ/SẤY SINH ---');
const ssAccept = { id: 'ss-accept-2000', code: 'SS-ACCEPT-2000', qty: 2000 };
const bocAccept = { id: 'boc-accept-2000', saySinhId: ssAccept.id, qty: 2000 };
const locOngAccept = { id: 'loc-ong-accept-2000', bocId: bocAccept.id, qtyOk: 2000 };
const boAccept = {
  id: 'bo-accept-2000', lotCode: 'SS-ACCEPT-2000', date: '2026-11-08', qtyIn: 2000, qtyOk: 2000,
  srcType: 'Vầu thanh', srcSupplier: 'NCC Chốt',
  sourceAllocations: [{ sourceType: 'locOng', sourceId: locOngAccept.id, qty: 2000 }]
};
state.xuong1SaySinhRecords.push(ssAccept);
state.xuong1BocRecords.push(bocAccept);
state.xuong1LocOngRecords.push(locOngAccept);
state.xuong1BoRecords.push(boAccept);
state.xuong1LocThanhRecords.push({
  id: 'lt-accept-650', date: '2026-11-09', qtyIn: 650, qtyOk: 650, qtyLoai: 0,
  lotAllocations: [{ sourceId: boAccept.id, lotCode: 'SS-ACCEPT-2000', qtyIn: 650 }]
});
state.xuong1LocThanhRecords.push({
  id: 'lt-accept-850', date: '2026-11-10', qtyIn: 850, qtyOk: 850, qtyLoai: 0,
  lotAllocations: [{ sourceId: boAccept.id, lotCode: 'SS-ACCEPT-2000', qtyIn: 850 }]
});
const openProgress = x1.x1LocThanhLotProgressOf(boAccept);
check('Lô 2000 kg cộng dồn hai lượt lọc: 650 + 850 = 1500 kg, chưa chốt không có tỷ lệ',
  openProgress.nominalKg === 2000 && openProgress.finishedKg === 1500 &&
  openProgress.closed === false && openProgress.ratio == null);
check('Chốt lô thủ công mới cho tỷ lệ 75% đúng danh định Sấy Sinh',
  x1.x1LocThanhMarkLotDone(boAccept.id, true) &&
  x1.x1LocThanhLotProgressOf(boAccept).closed === true &&
  x1.x1LocThanhLotProgressOf(boAccept).ratio === 75);
check('Tỷ lệ theo lọc hiện tại không được tạo từ tổng lượt đem lọc',
  x1.x1ChainDisplay(spLT, state.xuong1LocThanhRecords.find(r => r.id === 'lt-accept-650')).ratio == null);
const boNoNominal = {
  id: 'bo-no-nominal', lotCode: 'NO-NOMINAL', date: '2026-11-10', qtyIn: 200, qtyOk: 200,
  srcType: 'Vầu thanh', srcSupplier: 'NCC Thiếu danh định',
  sourceAllocations: []
};
state.xuong1BoRecords.push(boNoNominal);
state.xuong1LocThanhRecords.push({
  id: 'lt-no-nominal', date: '2026-11-10', qtyIn: 200, qtyOk: 200, qtyLoai: 0,
  lotAllocations: [{ sourceId: boNoNominal.id, lotCode: 'NO-NOMINAL', qtyIn: 200 }]
});
x1.x1LocThanhMarkLotDone(boNoNominal.id, true);
const noNominalProgress = x1.x1LocThanhLotProgressOf(boNoNominal);
check('Lô đóng có thành phẩm nhưng không có danh định: giữ trạng thái chốt, tỷ lệ lô = không có',
  noNominalProgress.closed &&
  noNominalProgress.finishedKg === 200 &&
  noNominalProgress.nominalKg == null &&
  noNominalProgress.ratio == null);
x1.renderX1CardOf(spLT.cardId);
const noNominalStatsHtml = g('x1-loc-thanh-stats').innerHTML;
check('Tổng hợp lô đóng không cộng tỷ lệ qua lô khác khi có lô thiếu danh định dương',
  noNominalStatsHtml.includes('Tỷ lệ lô đã chốt') &&
  noNominalStatsHtml.includes('—') &&
  !noNominalStatsHtml.includes('85%'));
const noNominalExportData = report.buildX2ExportData('x1locthanh', {});
const noNominalExportText = JSON.stringify(noNominalExportData && noNominalExportData.aoa || []);
check('Excel phân biệt lô đã chốt chưa có tỷ lệ với lô chưa chốt',
  noNominalExportText.includes('NO-NOMINAL') &&
  noNominalExportText.includes('Đã chốt — chưa có tỷ lệ (thiếu khối lượng danh định)') &&
  exportSrc.includes('p.closed') &&
  exportSrc.includes('; chưa chốt, chưa tính tỷ lệ'));
const mixedAccept = { id: 'lt-accept-mixed', date: '2026-11-11', qtyIn: 300, qtyOk: 300, qtyLoai: 0,
  lotAllocations: [{ sourceId: boAccept.id, lotCode: 'SS-ACCEPT-2000', qtyIn: 150 },
    { sourceId: bo1.id, lotCode: 'SS-B1', qtyIn: 150 }] };
state.xuong1LocThanhRecords.push(mixedAccept);
const mixedProgress = x1.x1LocThanhLotCumulativeFinishedOf(boAccept.id);
check('Lượt gom hỗn hợp không phân bổ thành phẩm chính xác vào từng lô',
  mixedProgress.finishedKg === 1500 && mixedProgress.mixedFinishedKg === 300);
const mixedClosedProgress = x1.x1LocThanhLotProgressOf(boAccept);
check('Lô đã chốt có thành phẩm gom hỗn hợp không có tỷ lệ đóng thuyết phục',
  mixedClosedProgress.closed &&
  mixedClosedProgress.mixedFinishedKg === 300 &&
  mixedClosedProgress.ratio == null);
const mixedClosedExportData = report.buildX2ExportData('x1locthanh', {});
const mixedClosedExportText = JSON.stringify(mixedClosedExportData && mixedClosedExportData.aoa || []);
check('Excel phân biệt lô gom hỗn hợp đã chốt với lô thiếu danh định',
  mixedClosedExportText.includes('Đã chốt — chưa có tỷ lệ (gom hỗn hợp/chưa phân bổ)'));
x1.renderX1CardOf(spLT.cardId);
const mixedClosedStatsHtml = g('x1-loc-thanh-stats').innerHTML;
check('Thẻ thống kê đóng lô gom hỗn hợp không hiện số %, mà ghi rõ Chưa phân bổ',
  mixedClosedStatsHtml.includes('Tỷ lệ lô đã chốt · Chưa phân bổ') &&
  mixedClosedStatsHtml.includes('<span class="material-stat-value">—</span>') &&
  !mixedClosedStatsHtml.includes('75%'));
const mixedRatioSource = readXuong2Source();
check("Summary nhiều lô không gắn tỷ lệ tổng của lô đầu vào một tỷ lệ gom chung",
  !mixedRatioSource.includes("const closedRatio") &&
  mixedRatioSource.includes("function sourceRemainingForLocThanh") &&
  !mixedRatioSource.includes("closedRatio ?"));
console.log('--- FOCUS: CHỐT/MỞ LẠI THEO TỪNG LÔ ---');
const mixedEditStatus = { id: 'lt-mixed-status-edit', date: '2026-11-13', mode: 'bo-xo', qtyIn: 300, qtyOk: 300, qtyLoai: 0,
  lotAllocations: [{ sourceId: bo1.id, lotCode: 'B1', qtyIn: 150 }, { sourceId: bo2.id, lotCode: 'B2', qtyIn: 150 }],
  matrixRows: [{ len: 50, width: 11, weights: { bo: 300, loai: 0 } }] };
x1.x1LocThanhMarkLotDone(bo1.id, true);
x1.x1LocThanhMarkLotDone(bo2.id, false);
state.xuong1LocThanhRecords.push(mixedEditStatus);
x1.editX1Chain(spLT, mixedEditStatus.id);
setAllocationRows([fakeAllocationRow(bo1.id, null), fakeAllocationRow(bo2.id, null)]);
setMatrixCells([fakeMatrixCell(11, 50, 'bo', 300)]);
check('Checkbox toàn cục tương thích không ép trạng thái; từng lô giữ trạng thái riêng',
  g('x1-loc-thanh-done').indeterminate === false && g('x1-loc-thanh-done').checked === false &&
  x1.x1LtReadSourceAllocations().find(a => a.sourceId === bo1.id)?.done === true &&
  x1.x1LtReadSourceAllocations().find(a => a.sourceId === bo2.id)?.done === false &&
  x1.x1LocThanhLotDoneOf(bo1) === true && x1.x1LocThanhLotDoneOf(bo2) === false);
x1.handleX1ChainSubmit(spLT, saveEvent());
check('Sửa gom hỗn hợp không đổi trạng thái từng lô nếu checkbox riêng không đổi',
  x1.x1LocThanhLotDoneOf(bo1) === true && x1.x1LocThanhLotDoneOf(bo2) === false);

const recordsBeforeMixedSummary = state.xuong1LocThanhRecords;
state.xuong1LocThanhRecords = [{ id: 'lt-two-lots-one-session', date: '2026-11-14', qtyIn: 300, qtyOk: 300, qtyLoai: 0,
  lotAllocations: [{ sourceId: bo1.id, lotCode: 'B1', qtyIn: 150 }, { sourceId: bo2.id, lotCode: 'B2', qtyIn: 150 }] }];
const twoLotMixedSummary = x1.x1LocThanhSelectedMixedSummaryOf([bo1.id, bo2.id], null);
check('Hai lô một lượt gom: selected-lot summary đếm lượt gom một lần, không nhân đôi kg',
  twoLotMixedSummary.qtyKg === 300 && twoLotMixedSummary.sessions === 1);
state.xuong1LocThanhRecords = recordsBeforeMixedSummary;
setAllocationRows([]);
setMatrixCells([]);
x1.resetX1ChainForm(spLT);

const xuong2Src = readXuong2Source();
state.x1LocThanhEditId = 'lt-accept-650';
const editProgress = x1.x1LocThanhLotProgressOf(boAccept, 'lt-accept-650');
check('Sửa lượt lọc: loại lượt cũ khỏi cộng dồn, dự phóng không cộng đúp lượt đang sửa',
  editProgress.finishedKg === 850 &&
  editProgress.finishedKg + 650 === 1500 &&
  mixedRatioSource.includes('x1LocThanhLotProgressOf(source, editId)') &&
  mixedRatioSource.includes('item.progress.finishedKg + addThisSession'));
state.x1LocThanhEditId = null;

state.xuong1LocThanhRecords = [];
x1.x1LtRemoveSource(bo1.id);
x1.x1LtRemoveSource(bo2.id);
x1.x1LtAddSource(bo1.id);
x1.x1LtAddSource(bo2.id);
setAllocationRows([
  fakeAllocationRow(bo1.id, false),
  fakeAllocationRow(bo2.id, true)
]);
x1.x1LtRemoveSource(bo2.id);
const allocationsAfterRemove = x1.x1LtReadSourceAllocations();
check('Xóa lô giữ trạng thái checkbox của các dòng còn lại trước khi DOM rerender',
  allocationsAfterRemove.find(a => a.sourceId === bo1.id)?.qtyIn === 0 &&
  allocationsAfterRemove.find(a => a.sourceId === bo1.id)?.done === false);
setAllocationRows([
  fakeAllocationRow(bo1.id, false),
  fakeAllocationRow(bo2.id, true)
]);
x1.x1LtAddSource(bo2.id);
setAllocationRows([
  fakeAllocationRow(bo1.id, false),
  fakeAllocationRow(bo2.id, false)
]);
const allocationsAfterAdd = x1.x1LtReadSourceAllocations();
check('Thêm lô giữ trạng thái riêng, phân bổ nguồn luôn bằng 0',
  allocationsAfterAdd.find(a => a.sourceId === bo1.id)?.qtyIn === 0 &&
  allocationsAfterAdd.find(a => a.sourceId === bo1.id)?.done === false &&
  allocationsAfterAdd.find(a => a.sourceId === bo2.id)?.qtyIn === 0);

x1.resetX1ChainForm(spLT);
const boReopen = {
  id: 'bo-reopen-no-session', lotCode: 'REOPEN-NO-SESSION', date: '2026-11-12', qtyIn: 120, qtyOk: 120,
  srcType: 'Vầu thanh', srcSupplier: 'NCC Mở lại',
  sourceAllocations: [{ sourceType: 'locOng', sourceId: 'loc-ong-reopen-no-session', qty: 120 }]
};
state.xuong1BoRecords.push(boReopen);
state.xuong1LocThanhRecords = [];
x1.x1LocThanhMarkLotDone(boReopen.id, true);
x1.fillX1ChainOptions(spLT);
check('Lô đã chốt không có lượt lọc bị loại khỏi danh sách nguồn',
  !g('x1-loc-thanh-source-options').innerHTML.includes('REOPEN-NO-SESSION') &&
  x1.x1LocThanhLotDoneOf(boReopen) &&
  x1.x1LocThanhSourceRemainingOf(boReopen, null) === 0);
x1.x1LtAddSource(boReopen.id);
g('x1-loc-thanh-date').value = '2026-11-12';
check('Checkbox toàn cục ẩn không thay đổi trạng thái lô',
  g('x1-loc-thanh-done').disabled === true &&
  x1.x1LocThanhLotDoneOf(boReopen) === true);
x1.x1LtSetSourceDone(boReopen.id, false);
setAllocationRows([fakeAllocationRow(boReopen.id, null)]);
x1.handleX1ChainSubmit(spLT, saveEvent());
check('Bỏ tích riêng lô mở lại không tạo lượt lọc giả',
  state.xuong1LocThanhRecords.length === 0 &&
  x1.x1LocThanhLotDoneOf(boReopen) === false &&
  boReopen.locThanhLotStatus === 'open');

boReopen.locThanhLotDone = true;
boReopen.locThanhLotClosed = true;
boReopen.finishedClosed = true;
boReopen.lotClosed = true;
boReopen.lotDone = true;
boReopen.locThanhDoneAt = '2026-11-12T00:00:00.000Z';
boReopen.doneAt = '2026-11-12T00:00:00.000Z';
x1.x1LocThanhMarkLotDone(boReopen, false);
check('Mở lô xóa toàn bộ cờ tương thích và timestamp chốt',
  boReopen.locThanhLotDone === undefined && boReopen.locThanhLotClosed === undefined &&
  boReopen.finishedClosed === undefined && boReopen.lotClosed === undefined && boReopen.lotDone === undefined &&
  boReopen.locThanhLotStatus === 'open' && boReopen.locThanhDoneAt === undefined && boReopen.doneAt === undefined);

x1.x1LtAddSource(boReopen.id);
g('x1-loc-thanh-done').checked = true;
x1.x1LtSyncDoneUi();
check('Global hidden checkbox bị vô hiệu hóa và không ép chốt toàn bộ',
  g('x1-loc-thanh-done').checked === false &&
  x1.x1LocThanhLotDoneOf(boReopen) === false);
x1.x1LtSetSourceDone(boReopen.id, true);
setAllocationRows([fakeAllocationRow(boReopen.id, true)]);
x1.handleX1ChainSubmit(spLT, saveEvent());
check('Tích checkbox riêng đóng đúng lô, không tạo lượt đầu ra 0',
  state.xuong1LocThanhRecords.length === 0 &&
  x1.x1LocThanhLotDoneOf(boReopen) === true);
x1.x1LocThanhMarkLotDone(boReopen, false);
console.log('--- MIGRATE DỮ LIỆU PHÂN LOẠI CŨ (6mm / 13mm) ---');
const legacyRec = {
  id: 'lt-legacy-1', date: '2026-11-08', mode: 'loc-thanh', qtyIn: 100, qtyOk: 100, qtyLoai: 0,
  lotAllocations: [{ sourceId: 'bo-lot-1', lotCode: 'B1', qtyIn: 100, legacy: true }],
  matrixRows: [{ len: 50, counts: { d6: 10, d13: 10, bnont: 5, loai: 2 } }]
};
state.xuong1LocThanhRecords.push(legacyRec);
const legacyDisplay = x1.x1ChainDisplay(spLT, legacyRec);
check('Dữ liệu cũ: 6mm → A; 13mm chia 60% A + 40% A1 (A làm tròn, tổng khớp đúng số cũ)',
  legacyDisplay && Array.isArray(legacyDisplay.matrixRows) &&
  legacyDisplay.matrixRows[0].counts.A === 16 &&
  legacyDisplay.matrixRows[0].counts.A1 === 4 &&
  legacyDisplay.matrixRows[0].counts.bnont === 5 &&
  legacyDisplay.matrixRows[0].counts.loai === 2 &&
  legacyDisplay.matrixRows[0].counts.d6 === undefined &&
  legacyDisplay.matrixRows[0].counts.d13 === undefined);
check('Ma trận cũ sau migrate vẫn vào Kho Nan đúng nhóm A/A1/B (tồn không có bản rộng nằm ở nhóm ngoài ma trận)',
  (() => {
    const wh = x1.x1WarehouseStockSummary();
    return wh.groups.some(g => g.kind === 'A' && g.len === 50 && g.qty === 16) &&
      wh.groups.some(g => g.kind === 'A1' && g.len === 50 && g.qty === 4) &&
      wh.groups.some(g => g.kind === 'B' && g.len === 50 && g.qty === 5);
  })());

x1.x1LocThanhMarkLotDone('bo-lot-1', true);
const legacyClosedProgress = x1.x1LocThanhLotProgressOf(bo1);
check('Lô đóng có ma trận cũ theo số lượng và danh định Sấy Sinh hợp lệ: không quy đổi thành 0kg và không tạo tỷ lệ 0%',
  legacyClosedProgress.closed &&
  legacyClosedProgress.nominalKg === 500 &&
  legacyClosedProgress.legacyCountOutputSessions === 1 &&
  legacyClosedProgress.hasUnquantifiableOutput === true &&
  legacyClosedProgress.ratio == null);

console.log('--- N. BẬT/TẮT CHIP BẢN RỘNG (14/11/2026 — sửa lỗi bấm chip không ăn) ---');
g('x1-loc-thanh-mode').value = 'loc-thanh';
x1.syncX1LocThanhMode();
check('N1. Workspace ticket đã được render',
  matrixBox.innerHTML.includes('x1-lt-ticket-toolbar') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-add') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-chip') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-width') &&
  !matrixBox.innerHTML.includes('<select data-x1-lt-ticket-length'));
check('N2. Phiếu mới không bật chip chiều dài; chip 50 được chọn sau',
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-chip="50"') &&
  !matrixBox.innerHTML.includes('x1-lt-lchip is-on') &&
  !matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="50"'));
x1.x1LtTicketToggleLength(50);
x1.x1LtTicketToggleWidth('11');
check('N3. Bấm chip 11 ly → áp dụng cho chiều dài đã chọn và hiện dòng nhập',
  matrixBox.innerHTML.includes('data-x1-lt-width="11"') &&
  matrixBox.innerHTML.includes('data-x1-lt-len="50"') &&
  (matrixBox.innerHTML.match(/class="x1-lt-wchip is-on"/g) || []).length === 1);
x1.x1LtTicketToggleLength(60);
check('N4. Bật thêm chiều dài 60 mm; 11 ly được áp dụng cho tất cả chiều dài đã chọn',
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="50"') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="60"') &&
  matrixBox.innerHTML.includes('data-x1-lt-len="50"') &&
  matrixBox.innerHTML.includes('data-x1-lt-len="60"') &&
  (matrixBox.innerHTML.match(/data-x1-lt-width="11"/g) || []).length >= 2);
x1.x1LtTicketToggleWidth('11');
check('N5. Tắt 11 ly trên nhiều chiều dài → xóa cả hai dòng',
  !matrixBox.innerHTML.includes('data-x1-lt-width="11"'));
x1.x1LtTicketToggleWidth('6');
check('N6. Bật 6 ly cho cả 50 mm và 60 mm',
  matrixBox.innerHTML.includes('data-x1-lt-len="50"') &&
  matrixBox.innerHTML.includes('data-x1-lt-len="60"') &&
  matrixBox.innerHTML.includes('data-x1-lt-width="6"'));
x1.x1LtTicketToggleLength(50);
check('N7. Tắt chiều dài 50 mm không làm 60 mm biến mất',
  !matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="50"') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="60"'));
x1.x1LtTicketToggleWidth('6');
check('N8. Tắt chip 6 ly không có số → chiều dài còn lại không bị mất',
  !matrixBox.innerHTML.includes('data-x1-lt-width="11"') &&
  !matrixBox.innerHTML.includes('data-x1-lt-width="6"') &&
  matrixBox.innerHTML.includes('data-x1-lt-ticket-length-row="60"'));

console.log('--- MA TRẬN 2 CẤP + PIVOT KHO ---');
x1.renderX1LtMatrix([
  { width: 6, len: 50, weights: { A: 50 } },
  { width: 11, len: 60, weights: { A: 10 } },
  { width: 13, len: 60, weights: { A1: 20 } }
]);
check('Ví dụ 2 cấp: 50mm có 6ly (A 50kg); 60mm có 11ly (A 10kg) + 13ly (A1 20kg) cùng lúc',
  matrixBox.innerHTML.includes('rowspan="2"') &&
  matrixBox.innerHTML.includes('6 ly') && matrixBox.innerHTML.includes('11 ly') && matrixBox.innerHTML.includes('13 ly') &&
  (matrixBox.innerHTML.match(/class="x1-lt-wchip is-on"/g) || []).length === 3 &&
  matrixBox.innerHTML.includes('value="50"') && matrixBox.innerHTML.includes('value="20"'));
x1.renderX1LtMatrix();
x1.x1KhoOpenDetail('vau');
const khoPivot = g('x1-kho-detail-body').innerHTML;
check('Popup Kho 2 cấp: Bản rộng → Kích thước dài, cột khối lượng từng loại',
  khoPivot.includes('Bản rộng') && khoPivot.includes('Kích thước dài') &&
  khoPivot.includes('x1-kho-pivot') && khoPivot.includes('rowspan=') &&
  khoPivot.includes('Tổng cộng'));

console.log('--- O. FORM GỌN 3 HÀNG + DÒNG LÔ CHỈ TÊN (14/11/2026 đợt 4) ---');
const idxForm = idxHtml.slice(idxHtml.indexOf('id="x1-loc-thanh-form"'), idxHtml.indexOf('id="x1-loc-thanh-calc"'));
check('O1. Đã bỏ ô Ghi Chú khỏi form Lọc Thanh',
  idxHtml.includes('id="x1-loc-thanh-form"') &&
  !idxForm.includes('x1-loc-thanh-note') && !idxForm.includes('Ghi Chù'));
check('O2. Header gọn theo thứ tự Ngày Lọc → Hình thức → Chọn lô nguồn; đầu ra được tính từ ma trận',
  ltFormHtml.includes('class="x1-lt-compact-top"') &&
  ltFormHtml.indexOf('id="x1-loc-thanh-date"') < ltFormHtml.indexOf('id="x1-loc-thanh-mode"') &&
  ltFormHtml.indexOf('id="x1-loc-thanh-mode"') < ltFormHtml.indexOf('id="x1-loc-thanh-src"') &&
  ltFormHtml.indexOf('id="x1-loc-thanh-src"') < ltFormHtml.indexOf('id="x1-loc-thanh-calc"') &&
  (ltFormHtml.match(/id="x1-loc-thanh-mode"/g) || []).length === 1 &&
  (ltFormHtml.match(/id="x1-loc-thanh-date"/g) || []).length === 1 &&
  !ltFormHtml.includes('Ước Tính') &&
  !ltFormHtml.includes('kg tươi') &&
  idxHtml.includes('type="hidden" id="x1-loc-thanh-in"'));
check('O3. Popover nguồn giữ mở khi multi-select và đóng ra ngoài/Escape',
  eventsSrc.includes('setLtSourceOpen(true)') &&
  eventsSrc.includes("e.target.closest('#x1-lt-source-dropdown')") &&
  eventsSrc.includes("e.key !== 'Escape'") &&
  stylesCss.includes('.x1-lt-source-options') &&
  stylesCss.includes('position: absolute'));
check('P1. Phiếu ticket chuẩn hóa nhiều chiều dài và export hàm bật/tắt chip',
  typeof x1.x1LtTicketToggleLength === 'function' &&
  typeof x1.x1LtTicketSelectLength === 'function' &&
  xuong2SrcParser.includes('lengths: len > 0 ? [len] : []') &&
  xuong2SrcParser.includes('lengths,') &&
  xuong2SrcParser.includes('function x1LtTicketToggleLength') &&
  xuong2SrcParser.includes('x1LtTicketSelectedLengths') &&
  !/<select\b[^>]*data-x1-lt-ticket-length(?:["\s])/i.test(
    xuong2SrcParser.slice(
      xuong2SrcParser.indexOf('function x1LtTicketRenderWorkspace'),
      xuong2SrcParser.indexOf('function x1LtTicketSelectLength'))));
check('P2. Events nối chip chiều dài và chip bản rộng áp dụng theo phiếu',
  eventsSrc.includes('x1LtTicketToggleLength') &&
  eventsSrc.includes('[data-x1-lt-ticket-length-chip]') &&
  eventsSrc.includes('[data-x1-lt-ticket-width]') &&
  xuong2SrcParser.includes('data-x1-lt-ticket-length-row') &&
  xuong2SrcParser.includes('Áp dụng bản rộng'));
check('P3. Refresh và đổi nguồn ưu tiên workspace ticket, không quay lại ma trận cũ',
  (xuong2SrcParser.match(/if \(ltEntryUi\) \{\s*x1LtTicketRenderWorkspace\(\);/g) || []).length >= 2 &&
  xuong2SrcParser.includes('function x1LtRefreshDimensions') &&
  xuong2SrcParser.includes('function x1LtOnSrcChange'));
check('P4. CSS 55/45, chip bọc dòng và mobile thu gọn',
  stylesCss.includes('grid-template-columns: minmax(0, 55fr) minmax(0, 45fr)') &&
  stylesCss.includes('.x1-lt-length-chips') &&
  stylesCss.includes('flex-wrap: wrap') &&
  stylesCss.includes('.x1-lt-compact-top') &&
  stylesCss.includes('@media (max-width: 639.98px)'));
check('P5. Phiếu mới luôn tạo blank, không clone chiều dài/bản rộng/số liệu hiện tại',
  xuong2SrcParser.includes('function x1LtTicketCreate(length = 0)') &&
  xuong2SrcParser.includes('ltEntryTickets = [x1LtTicketCreate(0)]') &&
  xuong2SrcParser.includes('const ticket = x1LtTicketCreate(0);') &&
  !xuong2SrcParser.includes('x1LtTicketCreate(current ? current.length : 0)') &&
  !xuong2SrcParser.includes('x1LtTicketCreate(ticket.length)') &&
  !xuong2SrcParser.includes('x1LtTicketCreate(defaultChoices[0]'));
state.xuong1LocThanhRecords = [];
state.x1LocThanhEditId = null;
x1.x1LtAddSource(bo1.id);
const srcRow = sourceBox.innerHTML;
check('O4. Dòng lô GỌN: tên lô + checkbox xong riêng (chi tiết lô trong tooltip)',
  srcRow.includes('class="x1-lt-src-name"') &&
  srcRow.includes('B1') &&
  srcRow.includes('data-x1-lt-source-done') &&
  !srcRow.includes('data-x1-lt-source-in') &&
  srcRow.includes('title="Vầu thanh · NCC NCC Một') &&
  srcRow.includes('Phiếu Bổ 100 kg · Danh định Sấy Sinh 500 kg') &&
  srcRow.includes('Danh định Sấy Sinh') &&
  !srcRow.includes('x1-lt-lot-progress') &&
  !stylesCss.includes('.x1-lt-lot-progress') &&
  !srcRow.includes('x1-lt-source-head') && !srcRow.includes('x1-lt-source-fields'));
x1.x1LtRemoveSource(bo1.id);
check('O5. CSS: dòng lô gọn + workspace phiếu và khung xem trước',
  stylesCss.includes('.x1-lt-src-name') && stylesCss.includes('.x1-lt-source-done') &&
 stylesCss.includes('.x1-lt-workspace { display: grid; grid-template-columns: minmax(0, 55fr) minmax(0, 45fr);') &&
 stylesCss.includes('.x1-lt-ticket-editor,') && stylesCss.includes('.x1-lt-preview-pane'));

console.log("--- FOCUS: LƯỢT MỚI CẦN MỞ TỪNG LÔ ĐÃ ĐÓNG ---");
x1.resetX1ChainForm(spLT);
const boClosedNew = {
  id: "bo-closed-new-session", lotCode: "CLOSED-NEW-SESSION", date: "2026-11-15",
  qtyIn: 100, qtyOk: 100,
  srcType: "Vầu thanh", srcSupplier: "NCC Đóng",
  sourceAllocations: []
};
state.xuong1BoRecords.push(boClosedNew);
x1.x1LocThanhMarkLotDone(boClosedNew.id, true);
x1.resetX1ChainForm(spLT);
x1.x1LtAddSource(boClosedNew.id);
g("x1-loc-thanh-mode").value = "bo-xo";
x1.syncX1LocThanhMode();
g("x1-loc-thanh-date").value = "2026-11-15";
setAllocationRows([fakeAllocationRow(boClosedNew.id, null)]);
setMatrixCells([fakeMatrixCell(11, 50, "bo", 40)]);

const originalConfirm = global.confirm;
let closedSessionConfirmCount = 0;
let closedSessionConfirmText = "";
global.confirm = message => {
  closedSessionConfirmCount++;
  closedSessionConfirmText = String(message);
  return false;
};
const recordsBeforeClosedNewSession = state.xuong1LocThanhRecords.length;
x1.handleX1ChainSubmit(spLT, saveEvent());
check("Lượt Bó Xô mới có kg nhưng lô đã chốt: xác nhận hủy không lưu và không tự mở",
  closedSessionConfirmCount === 0 &&
  state.xuong1LocThanhRecords.length === recordsBeforeClosedNewSession &&
  x1.x1LocThanhLotDoneOf(boClosedNew) === true);

x1.x1LtSetSourceDone(boClosedNew.id, false);
setAllocationRows([fakeAllocationRow(boClosedNew.id, false)]);
global.confirm = message => {
  closedSessionConfirmCount++;
  closedSessionConfirmText = String(message);
  return true;
};
x1.handleX1ChainSubmit(spLT, saveEvent());
check("Bỏ tích checkbox riêng để xác nhận mở lô và lưu lượt đầu ra",
  closedSessionConfirmCount === 1 &&
  closedSessionConfirmText.includes("MỞ LẠI") &&
  state.xuong1LocThanhRecords.length === recordsBeforeClosedNewSession + 1 &&
  state.xuong1LocThanhRecords.some(r => r.qtyIn === 40 && r.lotAllocations && r.lotAllocations[0] &&
    r.lotAllocations[0].sourceId === boClosedNew.id && r.lotAllocations[0].qtyIn === 0) &&
  x1.x1LocThanhLotDoneOf(boClosedNew) === false);

const closedEditSession = {
  id: "lt-edit-linked-closed", date: "2026-11-16", mode: "bo-xo",
  qtyIn: 30, qtyOk: 30, qtyLoai: 0,
  lotAllocations: [{ sourceId: boClosedNew.id, lotCode: "CLOSED-NEW-SESSION", qtyIn: 30 }],
  matrixRows: [{ len: 50, width: 11, weights: { bo: 30, loai: 0 } }]
};
x1.x1LocThanhMarkLotDone(boClosedNew.id, true);
state.xuong1LocThanhRecords.push(closedEditSession);
let editClosedConfirmCount = 0;
global.confirm = () => { editClosedConfirmCount++; return false; };
x1.editX1Chain(spLT, closedEditSession.id);
setAllocationRows([fakeAllocationRow(boClosedNew.id, null)]);
setMatrixCells([fakeMatrixCell(11, 50, "bo", 35)]);
g("x1-loc-thanh-date").value = "2026-11-16";
x1.handleX1ChainSubmit(spLT, saveEvent());
check("Sửa phiên hiện hữu link lô đã chốt: không bị coi là lượt mới và vẫn giữ trạng thái chốt",
  editClosedConfirmCount === 0 &&
  closedEditSession.qtyIn === 35 &&
  closedEditSession.qtyOk === 35 &&
  x1.x1LocThanhLotDoneOf(boClosedNew) === true &&
  x1.x1LocThanhSourceRemainingOf(boClosedNew, closedEditSession.id) > 0);
global.confirm = originalConfirm;

x1.resetX1ChainForm(spLT);
const noPotentialSource = {
  id: 'bo-no-potential', lotCode: 'NO-POTENTIAL', date: '2026-11-17',
  qtyIn: 0, qtyOk: 0, srcType: 'Vầu thanh', srcSupplier: 'NCC Không tồn',
  sourceAllocations: []
};
state.xuong1BoRecords.push(noPotentialSource);
x1.x1LtAddSource(noPotentialSource.id);
g('x1-loc-thanh-mode').value = 'bo-xo';
x1.syncX1LocThanhMode();
g('x1-loc-thanh-date').value = '2026-11-17';
setAllocationRows([fakeAllocationRow(noPotentialSource.id, null)]);
setMatrixCells([fakeMatrixCell(11, 50, 'bo', 1)]);
const beforeNoPotential = state.xuong1LocThanhRecords.length;
x1.handleX1ChainSubmit(spLT, saveEvent());
const noPotentialSession = state.xuong1LocThanhRecords[beforeNoPotential];
check('Submit chỉ cần đầu ra hợp lệ: không kiểm tra potential hay kg phân bổ của nguồn',
  noPotentialSession && noPotentialSession.qtyIn === 1 &&
  noPotentialSession.lotAllocations.length === 1 &&
  noPotentialSession.lotAllocations[0].qtyIn === 0);

console.log('--- X1 PHIẾU NHẬP / MA TRẬN GỘP ---');
const repeatedTicketMatrix = x1.x1LtTicketAggregateRows([
  { rows: [{ len: 50, width: 11, classId: 'A', value: 12 }] },
  { rows: [{ len: 50, width: 11, classId: 'A', value: 28 }] }
], 'loc-thanh', 'kg');
check('Tổ hợp lặp giữa hai phiếu được cộng dồn bình thường',
  repeatedTicketMatrix.rows.length === 1 &&
  repeatedTicketMatrix.rows[0].len === 50 &&
  repeatedTicketMatrix.rows[0].width === 11 &&
  repeatedTicketMatrix.rows[0].weights.A === 40 &&
  repeatedTicketMatrix.total === 40);
check('Workspace có editor/preview 55:45 và class rare ẩn qua nút mắt',
  idxHtml.includes('class="x1-lt-workspace"') &&
  idxHtml.includes('id="x1-loc-thanh-matrix-preview"') &&
  stylesCss.includes('grid-template-columns: minmax(0, 55fr) minmax(0, 45fr)') &&
  xuong2SrcParser.includes('data-x1-lt-ticket-rare') &&
  xuong2SrcParser.includes("{ id: 'bau', label: 'Cắt đầu'") &&
  xuong2SrcParser.includes("{ id: 'nonbt', label: 'Bánh tẻ'"));
check('Delegated ticket events và legacy matrixRows/lengthRows vẫn được hỗ trợ',
  eventsSrc.includes('ltRows.addEventListener') &&
  eventsSrc.includes('x1LtTicketToggleWidth') &&
  xuong2SrcParser.includes('record.entryTickets') &&
  xuong2SrcParser.includes('record.lengthRows'));

console.log(`\n=== KẾT QUẢ: ${pass} PASS / ${fail} FAIL ===`);
process.exitCode = fail > 0 ? 1 : 0;
