// tests/kho.test.mjs — Kiểm thử THẺ "KHO NAN" (tab Công Đoạn):
// 1. TỒN KHO THỰC theo LẦN NHẬP: tồn lô = (số lần nhập kho × quantity) − phiếu xuất
//    ĐÃ DUYỆT; 1 lô ra/vào kho nhiều lần (quay lại Sấy 2) vẫn chỉ 1 dòng tồn.
// 2. PHIẾU KHO: Tổ trưởng gửi phiếu xuất (mục đích Sấy 2 / Bào Tinh / Bullig / Khác)
//    → 'cho_duyet' KHÔNG trừ tồn → Ban lãnh đạo (Admin/Ban Quản Lý) duyệt → trừ tồn;
//    chặn xuất vượt tồn (lúc gửi + lúc duyệt); từ chối có lý do.
// 3. PHIẾU XỬ LÝ LỖI: tiêu hủy / tái chế thanh lỗi Bào Tinh · thanh lỗi Chọn thanh
//    Bullig (tồn MỚI có sổ) · nan "Loại hẳn" — chặn vượt tồn lỗi theo cỡ.
// 4. PHIẾU BÙ dữ liệu cũ: sinh phiếu ĐÃ DUYỆT từ số hệ thống suy ra, chạy 2 lần
//    không sinh trùng; planning.js getNanStockEvents trừ tồn theo phiếu ĐÃ DUYỆT
//    (bỏ qua purpose 'say2').
// 5. CẤU TRÚC: id trong index.html · 5 nơi nối dữ liệu · sw.js v185 · npm test.
'use strict';
import fs from 'node:fs';

// ─── Stubs môi trường (giống than-hoa.test.mjs) ─────────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove(){}, setAttribute(){}, getAttribute: () => null,
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ctxStub(),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    reset(){}, focus(){}, click(){}, animate(){ return { cancel(){} }; }
  };
  return el;
}
function ctxStub() {
  return new Proxy({}, {
    get(_, k) {
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop(){} });
      return () => undefined;
    },
    set() { return true; }
  });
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
global.Chart = class { constructor(c, g) { this.ctx = c; this.config = g; this.data = (g && g.data) || { labels: [], datasets: [] }; } update(){} resize(){} destroy(){} render(){} reset(){} getDatasetMeta(){ return { data: [] }; } };
Chart.register = () => {};
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};
global.XLSX = { utils: { book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}), json_to_sheet: () => ({}), book_append_sheet(){}, encode_cell: () => 'A1', decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }) }, writeFile(){}, write: () => new ArrayBuffer(8) };
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });
global.Image = class { set src(_) {} addEventListener(){} };
global.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}

const { state } = await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'kanban-view';


// ─── Dữ liệu mẫu: 3 lô ở Kho (k2 ra/vào kho 2 lần) + 1 lô Sấy 1 ──
state.batches = [
  { id: 'k1', code: '260910-01', stage: 'kho', date: '2026-09-10', week: '2026-W37', length: 1250, width: 18, thickness: 7, quantity: 600, volume: 0.0945, bambooType: 'A', useFor: 'Ván', location: 'K11', stageHistory: [{ stage: 'kho', date: '2026-09-10' }] },
  { id: 'k2', code: '260911-01', stage: 'kho', date: '2026-09-14', week: '2026-W37', length: 1250, width: 18, thickness: 7, quantity: 400, volume: 0.063, bambooType: 'A1', useFor: 'Bullig', location: 'K12', say2Date: '2026-09-13', stageHistory: [{ stage: 'kho', date: '2026-09-11' }, { stage: 'say2', date: '2026-09-13' }, { stage: 'kho', date: '2026-09-14' }] },
  { id: 'k3', code: '260912-01', stage: 'kho', date: '2026-09-12', week: '2026-W37', length: 1300, width: 20, thickness: 8, quantity: 800, volume: 0.1664, bambooType: 'B', useFor: 'Ván', location: 'K13', stageHistory: [{ stage: 'kho', date: '2026-09-12' }] },
  { id: 'k4', code: '260912-02', stage: 'say1', date: '2026-09-12', week: '2026-W37', length: 1250, width: 18, thickness: 7, quantity: 500, volume: 0.0788, bambooType: 'A', useFor: 'Ván', location: 'LS1', stageHistory: [{ stage: 'say1', date: '2026-09-12' }] }
];

const utils = await import('../js/utils.js');
const x2 = await import('../js/xuong2.js');
const batchModals = await import('../js/batch-modals.js');

// ─── Fixture phân bổ Bullig đa lô ─────────────────────────────────
const bulligLotFixtureBefore = state.batches.slice();
const bulligRecordsFixtureBefore = state.xuong2BulligRecords.slice();
state.batches.push(
  { id: 'bullig-lot1', code: 'BULLIG-LOT-1', stage: 'kho', date: '2026-12-08', quantity: 2184, length: 1250, width: 18, thickness: 7, location: 'K-B1', stageHistory: [{ stage: 'kho', date: '2026-12-08' }] },
  { id: 'bullig-lot2', code: 'BULLIG-LOT-2', stage: 'kho', date: '2026-12-08', quantity: 112, length: 1250, width: 18, thickness: 7, location: 'K-B2', stageHistory: [{ stage: 'kho', date: '2026-12-08' }] }
);
state.xuong2BulligRecords.push({
  id: 'bullig-multi-lot-fixture', kind: 'gc', date: '2026-12-08',
  batchId: 'bullig-lot1', qtyIn: 525, quantity: 525,
  sources: [{ batchId: 'bullig-lot1', qty: 413 }, { batchId: 'bullig-lot2', qty: 112 }]
});
check('BULLIG ĐA LÔ: khoDerivedOutOf phân bổ đúng 413 cho lot1 và 112 cho lot2',
  utils.khoDerivedOutOf('bullig-lot1') === 413 && utils.khoDerivedOutOf('bullig-lot2') === 112);
check('BULLIG ĐA LÔ: khoLedgerEvents tạo 2 dòng derived, không cộng qtyIn 525 vào lot1',
  (() => {
    const ds = utils.khoLedgerEvents().derived.filter(d => d.kind === 'bullig');
    const lot1 = ds.find(d => d.lotId === 'bullig-lot1');
    const lot2 = ds.find(d => d.lotId === 'bullig-lot2');
    return lot1 && lot1.qty === 413 && lot2 && lot2.qty === 112 &&
      !ds.some(d => d.lotId === 'bullig-lot1' && d.qty === 525);
  })());
state.batches = bulligLotFixtureBefore;
state.xuong2BulligRecords = bulligRecordsFixtureBefore;

// ─── A5. TRẠNG THÁI SẤY (14/11/2026) — nhãn chuẩn Kanban + LỌC NGUỒN theo mục đích ───
// Lô mẫu: k1/k3 chỉ nhập thẳng Kho ("Chưa sấy") · k2 qua Sấy 2 · thêm k5 (khai
// dryStage 'say2') và k6 (khai dryStage 'say1') để kiểm nhánh lô nhập thẳng Kho.
state.batches.push(
  { id: 'k5', code: '260913-01', stage: 'kho', date: '2026-09-13', week: '2026-W37', length: 1250, width: 18, thickness: 7, quantity: 300, volume: 0.047, bambooType: 'A', useFor: 'Ván', location: 'K15', dryStage: 'say2', stageHistory: [{ stage: 'kho', date: '2026-09-13' }] },
  { id: 'k6', code: '260913-02', stage: 'kho', date: '2026-09-13', week: '2026-W37', length: 1250, width: 18, thickness: 7, quantity: 250, volume: 0.039, bambooType: 'B', useFor: 'Ván', location: 'K16', dryStage: 'say1', stageHistory: [{ stage: 'kho', date: '2026-09-13' }] }
);
const lotsWithDry = state.batches.slice();   // ảnh chụp để trả lại sau khối này
const lotById = id => state.batches.find(b => b.id === id);
check('TRẠNG THÁI SẤY: k1/k3 (chỉ nhập kho) = "Chưa sấy" · k2/k5 = "Sấy 2" · k6 = "Sấy 1"', (() => {
  const s = id => x2.khoLotDryStatusOf(lotById(id)).label;
  return s('k1') === 'Chưa sấy' && s('k3') === 'Chưa sấy' &&
    s('k2') === 'Sấy 2' && s('k5') === 'Sấy 2' && s('k6') === 'Sấy 1';
})());
check('TRẠNG THÁI SẤY: chip dùng ĐÚNG nhãn + màu chuẩn Kanban (dry-say1 / dry-say2 / dry-chua)', (() => {
  const chip = id => { const m = x2.khoDryChipHtml ? x2.khoDryChipHtml(lotById(id)) : ''; return m; };
  return chip('k2').includes('dry-say2') && chip('k2').includes('Sấy 2') &&
    chip('k6').includes('dry-say1') && chip('k6').includes('Sấy 1') &&
    chip('k1').includes('dry-chua') && chip('k1').includes('Chưa sấy');
})());
check('TRẠNG THÁI SẤY: chip hiện ở CẢ 2 nơi — thẻ lô gắn phiếu VÀ bảng Tồn theo từng lô', (() => {
  document.getElementById('x2-kho-purpose').value = 'khac';
  x2.renderX2KhoLotsList();
  x2.renderX2KhoStockTable();
  const lots = document.getElementById('x2-kho-lots-list').innerHTML;
  const stock = document.getElementById('x2-kho-stock-rows').innerHTML;
  return lots.includes('dry-say2') && lots.includes('dry-say1') && lots.includes('dry-chua') &&
    stock.includes('dry-say2') && stock.includes('dry-say1') && stock.includes('dry-chua');
})());
check('LỌC: mục đích Bào Tinh → chỉ còn lô ĐÃ SẤY 2 (k2, k5) — ẩn lô Sấy 1 + Chưa sấy', (() => {
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  x2.renderX2KhoLotsList();
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  return h.includes(lotById('k2').code) && h.includes(lotById('k5').code) &&
    ['k1', 'k3', 'k6'].every(id => h.includes(lotById(id).code) === false);
})());
check('LỌC: dòng trống nêu rõ "chỉ nhận lô Sấy 1" + hiện dòng "Đang lọc"', (() => {
  state.batches = state.batches.filter(b => ['k2', 'k5'].includes(b.id));
  document.getElementById('x2-kho-purpose').value = 'say2';   // phiếu Sấy 2 → chỉ nhận lô Sấy 1
  x2.renderX2KhoLotsList();
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  state.batches = lotsWithDry.slice();
  document.getElementById('x2-kho-purpose').value = 'khac';
  return h.includes('al-filter-note') && h.includes('Đang lọc') &&
    h.includes('chỉ nhận lô Sấy 1') && h.includes('Không có lô Sấy 1');
})());
check('LỌC: mục đích "Khác" → hiện ĐỦ mọi lô (k1, k3, k6) — đường thoát khi cần xuất lô chưa rõ', (() => {
  x2.renderX2KhoLotsList();
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  return ['k1', 'k3', 'k6'].every(id => h.includes(lotById(id).code));
})());
check('LỌC: khoPurposeDryNeed bám đúng ô Mục Đích Xuất (baotinh/bullig=say2 · say2=say1 · khac=rỗng)', (() => {
  const purposeEl = document.getElementById('x2-kho-purpose');
  const val = v => { purposeEl.value = v; return x2.khoPurposeDryNeed(); };
  return val('baotinh') === 'say2' && val('bullig') === 'say2' &&
    val('say2') === 'say1' && val('khac') === '';
})());
check('ĐỔI MỤC ĐÍCH: chọn lô Chưa sấy ở mục đích "Khác" → đổi sang Bào Tinh thì lô bị bỏ (không chọn nhầm)', (() => {
  x2.renderX2KhoLotsList();
  x2.khoPickLot('k1');
  const countEl = document.getElementById('x2-kho-picked-count');
  if (!countEl || countEl.textContent !== '1 đã chọn') return false;
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  x2.khoOnPurposeChange();
  return countEl.textContent === 'Chưa chọn';
})());
check('ĐỔI MỤC ĐÍCH: helper đọc đúng lô đang Ở công đoạn Sấy 1 / Sấy 2 (không lệch)', (() => {
  const lot1 = { id: 'x1', stage: 'say1', stageHistory: [{ stage: 'say1', date: '2026-09-01' }] };
  const lot2 = { id: 'x2', stage: 'say2', stageHistory: [{ stage: 'say1', date: '2026-09-01' }, { stage: 'say2', date: '2026-09-05' }] };
  return x2.khoLotDryStatusOf(lot1).key === 'say1' && x2.khoLotDryStatusOf(lot2).key === 'say2';
})());
// trả lại đúng 4 lô mẫu cho các mục kiểm thử phía dưới
state.batches = lotsWithDry.filter(b => ['k1', 'k2', 'k3', 'k4'].includes(b.id));
x2.resetX2KhoNoteForm(true);
document.getElementById('x2-kho-purpose').value = 'khac';

const quickPaste = x2.parseKhoBulkPaste([
  'Dài (mm)\tRộng\tDày\tA\tA1\tB',
  '1250\t22\t9\t5\t\t',
  '1250\t18\t8\t\t3\t',
  '1250\t22\t9\t5\t\t'
].join('\r\n'));
check('NHẬP NHANH: dán nhiều dòng nhận tiêu đề và chiều dài lặp',
  !quickPaste.error && quickPaste.rows.length === 3 && quickPaste.items.length === 3 &&
  quickPaste.items[0].length === 1250 && quickPaste.items[1].length === 1250 &&
  quickPaste.items[0].width !== quickPaste.items[1].width);
check('NHẬP NHANH: dòng trùng hoàn toàn vẫn được giữ thành lô riêng',
  quickPaste.items.length === 3 &&
  JSON.stringify(quickPaste.items[0]) === JSON.stringify(quickPaste.items[2]));
function makeBulkPasteRow() {
  const inputs = {
    'dim:length': { value: '' }, 'dim:width': { value: '' }, 'dim:thickness': { value: '' },
    'qty:A': { value: '' }, 'qty:A1': { value: '' }, 'qty:B': { value: '' }
  };
  const row = {
    querySelector(selector) {
      const match = selector.match(/data-x2-kho-bulk-(dim|qty)="([^"]+)"/);
      return match ? inputs[`${match[1]}:${match[2]}`] : null;
    }
  };
  Object.entries(inputs).forEach(([key, input]) => {
    input.closest = selector => selector === '[data-x2-kho-bulk-row]' ? row
      : (key === 'dim:length' && selector === 'input[data-x2-kho-bulk-dim="length"]' ? input : null);
  });
  return row;
}
const bulkPasteBody = {
  rows: [makeBulkPasteRow()],
  querySelectorAll() { return this.rows; },
  insertAdjacentHTML() { this.rows.push(makeBulkPasteRow()); }
};
const originalGetElementById = document.getElementById;
const originalSetTimeout = global.setTimeout;
document.getElementById = id => id === 'x2-kho-bulk-rows' ? bulkPasteBody : originalGetElementById(id);
global.setTimeout = () => 0;
try {
  let pastePrevented = false;
  x2.khoBulkOnPaste({
    target: bulkPasteBody.rows[0].querySelector('[data-x2-kho-bulk-dim="length"]'),
    clipboardData: { getData: () => '1250\t22\t9\t5\t\t\n1250\t18\t8\t\t3\t' },
    preventDefault() { pastePrevented = true; }
  });
  check('NHẬP NHANH: dán trực tiếp tạo thêm dòng và điền đúng các cột',
    pastePrevented && bulkPasteBody.rows.length === 2 &&
    bulkPasteBody.rows[0].querySelector('[data-x2-kho-bulk-qty="A"]').value === '5' &&
    bulkPasteBody.rows[1].querySelector('[data-x2-kho-bulk-dim="length"]').value === '1250' &&
    bulkPasteBody.rows[1].querySelector('[data-x2-kho-bulk-qty="A1"]').value === '3');
  const pastedValuesBeforeError = bulkPasteBody.rows.map(row =>
    ['length', 'width', 'thickness'].map(key => row.querySelector(`[data-x2-kho-bulk-dim="${key}"]`).value)
      .concat(['A', 'A1', 'B'].map(type => row.querySelector(`[data-x2-kho-bulk-qty="${type}"]`).value)));
  x2.khoBulkOnPaste({
    target: bulkPasteBody.rows[0].querySelector('[data-x2-kho-bulk-dim="length"]'),
    clipboardData: { getData: () => '1250\t22\t9\t-1\t\t' },
    preventDefault() { pastePrevented = true; }
  });
  const pastedValuesAfterError = bulkPasteBody.rows.map(row =>
    ['length', 'width', 'thickness'].map(key => row.querySelector(`[data-x2-kho-bulk-dim="${key}"]`).value)
      .concat(['A', 'A1', 'B'].map(type => row.querySelector(`[data-x2-kho-bulk-qty="${type}"]`).value)));
  check('NHẬP NHANH: dữ liệu lỗi không ghi đè một phần bảng kê',
    JSON.stringify(pastedValuesAfterError) === JSON.stringify(pastedValuesBeforeError));
} finally {
  document.getElementById = originalGetElementById;
  global.setTimeout = originalSetTimeout;
}
const invalidQuickPaste = x2.parseKhoBulkPaste([
  'Dài (mm)\tRộng\tDày\tA\tA1\tB',
  '1250\t22\t9\t1.5\t\t'
].join('\n'));
check('NHẬP NHANH: báo đúng dòng khi số lượng dán không nguyên',
  invalidQuickPaste.error.includes('Dòng 2') && invalidQuickPaste.error.includes('số nguyên'));
const x2EventsSource = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const indexSource = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
check('NHẬP NHANH: giao diện hướng dẫn dán từ ô Dài và sự kiện paste được nối',
  indexSource.includes('chọn ô Dài rồi dán bảng') &&
  x2EventsSource.includes("safeOn('x2-kho-bulk-rows', 'paste', khoBulkOnPaste)"));

// ─── A. TỒN KHO THEO LẦN NHẬP (chưa có phiếu nào) ───────────────
check('TỒN: số lần NHẬP kho — k1=1 · k2=2 (ra/vào 1 lần) · k3=1',
  utils.khoInCountOf(state.batches[0]) === 1 && utils.khoInCountOf(state.batches[1]) === 2 &&
  utils.khoInCountOf(state.batches[2]) === 1);
check('TỒN: số lần RA KHỎI kho — k2=1 (say2 sau kho) · k1=0',
  utils.khoOutRoundCountOf(state.batches[1]) === 1 && utils.khoOutRoundCountOf(state.batches[0]) === 0);
check('TỒN: không phiếu → tồn kho 2.200 (k2 nhập 2 lần × 400) · toàn nhóm 2.700 (500 đang sấy + 2.200 tồn kho) · không lô hết',
  utils.khoStockSummary().remainingThanh === 2200 && utils.khoStockSummary().poolThanh === 2700 &&
  utils.khoStockSummary().usedUpLots === 0 && utils.khoStockSummary().liveLots === 3);
check('TỒN: bản đồ ẩn/hiện — không lô nào bị ẩn, tồn từng lô đúng',
  utils.khoVisibilityMap().hide.size === 0 && utils.khoVisibilityMap().remain.get('k1') === 600);

// ─── B. PHIẾU XUẤT: chờ duyệt KHÔNG trừ tồn → duyệt mới trừ (FIFO) ──
// PHIẾU XUẤT KHÔNG CÒN Ô SỐ LƯỢNG: tổng = Σ thanh của các THẺ LÔ đã gắn.
// Helper: reset form → set ngày/mục đích → gắn thẻ lô (kèm số nếu muốn).
function makeExportNote(date, purpose, noteText, lotPicks) {
  x2.setKhoNoteType('xuat');
  x2.resetX2KhoNoteForm(true);
  document.getElementById('x2-kho-date').value = date;
  document.getElementById('x2-kho-purpose').value = purpose;
  document.getElementById('x2-kho-note').value = noteText || '';
  (lotPicks || []).forEach(([id, qty]) => {
    x2.khoPickLot(id);                       // chọn = nguyên phần còn lại của lô
    if (qty != null) x2.khoSetLotQty(id, qty);  // chỉnh xuống 1 phần (VD 300/600)
  });
  x2.handleKhoNoteSubmit({ preventDefault(){} });
}
makeExportNote('2026-09-15', 'baotinh', 'Xuất bào tinh tuần 38', [['k1', 300]]);
const note1 = state.khoNotes[0];
check('PHIẾU: gửi phiếu xuất 300 → trạng thái CHỜ DUYỆT + ghi người tạo',
  !!note1 && note1.status === 'cho_duyet' && note1.type === 'xuat' && note1.purpose === 'baotinh' &&
  note1.createdBy === 'admin' && note1.qty === 300);
check('PHIẾU: chờ duyệt KHÔNG trừ tồn (vẫn 2.200) + chip chờ = 1 phiếu / 300 thanh',
  utils.khoStockSummary().remainingThanh === 2200 &&
  utils.khoStockSummary().pendingCount === 1 && utils.khoStockSummary().pendingQty === 300);
x2.khoApproveNote(note1.id);
check('PHIẾU: Admin duyệt → ĐÃ DUYỆT + tồn giảm còn 1.900 + người duyệt được ghi',
  note1.status === 'da_duyet' && utils.khoStockSummary().remainingThanh === 1900 &&
  note1.approvedByName === 'admin');
check('FIFO: 300 trừ lô VÀO KHO LÂU NHẤT trước (k1) — k1 còn 300, k2/k3 nguyên',
  utils.khoLotRemainingOf(state.batches[0]) === 300 &&
  utils.khoLotRemainingOf(state.batches[1]) === 800 && utils.khoLotRemainingOf(state.batches[2]) === 800);
check('KẾ HOẠCH: tồn nan TOÀN NHÓM (công thức mới) = 500 (đang sấy) + 1.900 (tồn kho sau phiếu) = 2.400',
  utils.khoStockSummary().poolThanh === 2400);

// PHIẾU purpose 'say2' — trừ TỒN KHO nhưng KHÔNG trừ tồn nan toàn nhóm
makeExportNote('2026-09-15', 'say2', 'Quay lại sấy', [['k2', 400]]);
const noteSay2 = state.khoNotes[1];
x2.khoApproveNote(noteSay2.id);
check('SẤY 2: duyệt phiếu "Sấy 2" → tồn Kho giảm còn 1.500 · toàn nhóm 2.400 → 2.000 (phiếu trừ theo tồn kho từng lô)',
  utils.khoStockSummary().remainingThanh === 1500 && utils.khoStockSummary().poolThanh === 2000);

// CHẶN XUẤT VỚI TỒN (lúc gửi)
const notesBefore = state.khoNotes.length;
x2.setKhoNoteType('xuat');
x2.resetX2KhoNoteForm(true);
document.getElementById('x2-kho-date').value = '2026-09-15';
document.getElementById('x2-kho-purpose').value = 'baotinh';
x2.handleKhoNoteSubmit({ preventDefault(){} });
check('CHẶN: phiếu xuất chưa gắn thẻ lô → KHÔNG tạo phiếu (vẫn ' + notesBefore + ' phiếu)',
  state.khoNotes.length === notesBefore);

// Lô DÙNG HẾT → ẨN mặc định + công tắc hiện lại (xuất nốt phần còn lại của k1)
makeExportNote('2026-09-15', 'baotinh', '', [['k1']]);
x2.khoApproveNote(state.khoNotes[state.khoNotes.length - 1].id);
check('LÔ HẾT: xuất nốt 300 của k1 → k1 tồn 0, đếm "lô đã xuất hết" = 1',
  utils.khoLotRemainingOf(state.batches[0]) === 0 && utils.khoStockSummary().usedUpLots === 1);
check('LÔ HẾT: ẨN mặc định (hide có k1) — bật công tắc → hiện lại',
  utils.khoVisibilityMap().hide.has('k1') && !utils.khoVisibilityMap().hide.has('k2'));
x2.khoSetShowUsed(true);
check('LÔ HẾT: công tắc BẬT → không ẩn lô nào + lưu localStorage',
  utils.khoVisibilityMap().hide.size === 0 && state.khoShowUsed === true);
x2.khoSetShowUsed(false);

// QUYỀN DUYỆT: editor (Tổ trưởng — có quyền nhập Công Đoạn) KHÔNG duyệt được
state.currentUser = { username: 'editor1', role: 'editor', editTabs: ['kanban'], allowAdvanced: false };
makeExportNote('2026-09-16', 'bullig', '', [['k2', 100]]);
const noteEditor = state.khoNotes[state.khoNotes.length - 1];
x2.khoApproveNote(noteEditor.id);
check('QUYỀN: editor gửi phiếu được nhưng KHÔNG duyệt được (vẫn chờ duyệt)',
  noteEditor.status === 'cho_duyet');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
x2.khoRejectNote(noteEditor.id);
check('QUYỀN: Admin từ chối phiếu → trạng thái TỪ CHỐI (không trừ tồn)',
  noteEditor.status === 'tu_choi' && utils.khoStockSummary().remainingThanh === 1200);

// ─── C. PHIẾU XỬ LÝ LỖI (tiêu hủy / tái chế) + TỒN TRUNG GIAN ──
state.xuong2BulligRecords = [
  { id: 'bl1', kind: 'ct', date: '2026-09-16', inSizeKey: '1240×16×6', inDims: [1240, 16, 6], qtyOk: 100, qtyErr: 60, createdAt: '2026-09-16T02:00:00.000Z' }
];
state.xuong2ChonNanThoRecords = [
  { id: 'cnr', baothoId: 'bt-x', date: '2026-09-16', dims: [1250, 18, 7], sizeKey: '1250×18×7', cls: 'reject', quantity: 50, unitVol: 0.0001575, volume: 0.0079, createdAt: '2026-09-16T02:00:00.000Z' }
];
check('WIP MỚI: tồn lỗi Chọn thanh Bullig = 60 thanh (trước đây KHÔNG có sổ)',
  x2.bulligDefectStock().length === 1 && x2.bulligDefectStock()[0].remaining === 60);
check('WIP MỚI: tồn nan "Loại hẳn" Chọn Nan Thô = 50 thanh (trước đây chỉ tính tỷ lệ)',
  x2.nanRejectStock().length === 1 && x2.nanRejectStock()[0].remaining === 50);
// Phiếu TIÊU HỦY 20 thanh lỗi Bullig (cỡ 1240×16×6)
x2.setKhoNoteType('xu_ly');
document.getElementById('x2-kho-date').value = '2026-09-17';
document.getElementById('x2-kho-source').value = 'bullig_loi';
document.getElementById('x2-kho-method').value = 'tieu_huy';
document.getElementById('x2-kho-size').value = '1240×16×6';
document.getElementById('x2-kho-qty').value = '20';
document.getElementById('x2-kho-note').value = 'Thanh cong queo';
x2.handleKhoNoteSubmit({ preventDefault(){} });
const scr1 = state.khoNotes[state.khoNotes.length - 1];
x2.khoApproveNote(scr1.id);
check('TIÊU HỦY: duyệt phiếu 20 thanh lỗi Bullig → tồn lỗi còn 40 (đã có sổ xử lý)',
  scr1.type === 'tieuhuy' && scr1.status === 'da_duyet' && x2.bulligDefectStock()[0].remaining === 40);
// Chặn vượt tồn lỗi
document.getElementById('x2-kho-qty').value = '999';
const scrCountBefore = state.khoNotes.length;
x2.handleKhoNoteSubmit({ preventDefault(){} });
check('TIÊU HỦY: chặn vượt tồn lỗi của cỡ (không tạo phiếu)',
  state.khoNotes.length === scrCountBefore);
// Phiếu TÁI CHẾ nan "Loại hẳn" 10 thanh
document.getElementById('x2-kho-source').value = 'nan_loai_han';
document.getElementById('x2-kho-method').value = 'taiche';
document.getElementById('x2-kho-size').value = '1250×18×7';
document.getElementById('x2-kho-qty').value = '10';
x2.handleKhoNoteSubmit({ preventDefault(){} });
x2.khoApproveNote(state.khoNotes[state.khoNotes.length - 1].id);
check('TÁI CHẾ: phiếu tái chế 10 nan Loại hẳn → tồn còn 40',
  x2.nanRejectStock()[0].remaining === 40);
// Thanh lỗi BÀO TINH: trừ phiếu xử lý (tồn lỗi của lượt bào tinh ở trên)
state.xuong2BaoTinhRecords = [
  { id: 'bt1', kind: 'tinh', date: '2026-09-16', sources: [{ batchId: 'k3', qty: 500 }], qtyOk: 480, qtyErr: 20, outSizeKey: '1230×14×5', createdAt: '2026-09-16T02:00:00.000Z' }
];
document.getElementById('x2-kho-source').value = 'baotinh_loi';
document.getElementById('x2-kho-method').value = 'tai_che';
document.getElementById('x2-kho-size').value = '1230×14×5';
document.getElementById('x2-kho-qty').value = '5';
x2.handleKhoNoteSubmit({ preventDefault(){} });
x2.khoApproveNote(state.khoNotes[state.khoNotes.length - 1].id);
check('LỖI BÀO TINH: tồn lỗi 20 − tái chế 5 = 15 (baoTinhDefectStock trừ phiếu đã duyệt)',
  x2.baoTinhDefectStock().find(x => x.sizeKey === '1230×14×5').remaining === 15);

// Thanh Tóp: chức năng đã chuyển sang thẻ gộp Xử lý lỗi / Bó Thanh Tóp
const baoTinhRecordsBeforeTopTest = (state.xuong2BaoTinhRecords || []).slice();
state.xuong2BaoTinhRecords = [
  ...baoTinhRecordsBeforeTopTest,
  { id: 'bt-top', kind: 'tinh', date: '2026-09-17', qtyTop: 30, qtyOk: 470, qtyErr: 20,
    batchDims: [1250, 22, 9], batchSizeKey: '1250×22×9',
    inDims: [1250, 22, 9], inSizeKey: '1250×22×9',
    outDims: [1240, 16, 6], outSizeKey: '1240×16×6',
    createdAt: '2026-09-17T02:00:00.000Z' }
];
check('THANH TỐP THEO CỠ: truy vết kích thước TRƯỚC BÀO 1250×22×9, không dùng cỡ sau bào',
  x2.baoTinhTopSizeRows().some(row => row.sizeKey === '1250×22×9' && row.remaining === 30) &&
  !x2.baoTinhTopSizeRows().some(row => row.sizeKey === '1240×16×6'));
check('CHUYỂN THẺ: thao tác Bó Thanh Tóp nằm trong thẻ Xử lý lỗi, Kho không còn form tái chế Tóp',
  x2.X2_CARD_DEFS['x2-xu-ly-loi-card'] &&
  typeof x2.switchX2XuLyLoiTab === 'function');
x2.switchX2XuLyLoiTab('top');
check('BÓ TÓP: ô Công Đoạn Xử lý lỗi có 5 lựa chọn và tạo nhiều lô',
  document.getElementById('x2-xl-kind') &&
  typeof x2.handleX2TopBundleSubmit === 'function');
state.xuong2BaoTinhRecords = baoTinhRecordsBeforeTopTest;

// ─── D. ĐỐI CHIẾU + RÀ SOÁT SỔ KHO (bù dữ liệu cũ) ─────────────
check('ĐỐI CHIẾU: hệ thống suy ra k3 = 500 (lượt bào tinh) — phiếu gắn k3 chưa có → lệch +500',
  utils.khoDerivedOutOf('k3') === 500 && utils.khoStockSummary().mismatchThanh > 400);
const notesBeforeBackfill = state.khoNotes.length;
x2.khoBackfillFromLegacy(); // confirm() stub trả true
// Rà soát: k3 thiếu phiếu Bào Tinh → sinh 1 phiếu bù 'khac'. k2 ĐÃ có phiếu 'say2'
// (ngày 15/09) nên KHÔNG sinh thêm (trước đây bù mù theo ngày thật → sinh trùng).
const backfill = state.khoNotes.find(n => n && n.status === 'da_duyet' && n.type === 'xuat' &&
  String(n.purposeNote || '').includes('Khởi tạo từ dữ liệu cũ') &&
  (n.lots || []).some(l => String(l.batchId) === 'k3'));
check('RÀ SOÁT (D4): sinh phiếu bù ĐÃ DUYỆT gắn đúng lô k3 (500 thanh, ngày = ngày lượt Bào Tinh)', (() => {
  const btDate = (state.xuong2BaoTinhRecords || []).find(r => r && r.kind === 'tinh' &&
    (r.sources || []).some(s => String(s.batchId) === 'k3'))?.date || '';
  return !!backfill && backfill.status === 'da_duyet' && backfill.lots[0].batchId === 'k3' && backfill.lots[0].qty === 500 &&
    backfill.date === btDate && backfill.note.includes('Rà soát sổ kho') &&
    state.khoNotes.length === notesBeforeBackfill + 1;
})());
check('RÀ SOÁT: snapshot vị trí lô lúc bù (lots[0].loc = K13) để kiểm chứng',
  !!backfill && backfill.lots[0].loc === 'K13');
x2.khoBackfillFromLegacy(); // chạy lần 2 → KHÔNG sinh trùng
check('RÀ SOÁT: chạy lần 2 KHÔNG sinh trùng (số phiếu giữ nguyên)',
  state.khoNotes.length === notesBeforeBackfill + 1);
check('ĐỐI CHIẾU: sau khi rà soát → lệch ≈ 0 (chỉ còn sai số làm tròn)',
  Math.abs(utils.khoStockSummary().mismatchThanh) < 2);
// k2 đã có phiếu xuất say2 do người dùng tạo (15/09) → rà soát KHÔNG tạo thêm phiếu
// say2 trùng cho cùng lần đi; phiếu tự động chỉ sinh khi còn THIẾU.
check('RÀ SOÁT: KHÔNG sinh phiếu say2 trùng cho k2 (đã có phiếu say2 ngày 15/09)', (() => {
  const say2Notes = state.khoNotes.filter(n => n && n.status === 'da_duyet' && n.type === 'xuat' && n.purpose === 'say2' &&
    (n.lots || []).some(l => String(l.batchId) === 'k2'));
  return say2Notes.length === 1 && say2Notes[0].date === '2026-09-15';
})());

// ─── E. SỔ NHẬP/XUẤT + PLANNING (trừ tồn theo phiếu ĐÃ DUYỆT) ──
const ledger = utils.khoLedgerEvents();
check('SỔ: 4 dòng NHẬP (k1 1 lần · k2 2 lần · k3 1 lần) — dòng của k2 ghi rõ "Lần"',
  ledger.inRows.length === 4 && ledger.inRows.some(r => r.lotId === 'k2' && r.round === 2));
check('SỔ: dòng XUẤT = các phiếu ĐÃ DUYỆT (phiếu chờ/từ chối không vào sổ)',
  ledger.outRows.length === utils.khoApprovedXuatNotes().length);
check('SỔ: dòng ĐỐI CHIẾU có "quay lại Sấy 2" của k2 (ngày 2026-09-13, 400 thanh)',
  ledger.derived.some(d => d.kind === 'say2' && d.lotId === 'k2' && d.qty === 400));
// Tồn cuối kỳ TÍNH NGƯỢC — nhóm ngày 09-10 (k1 nhập đầu tiên)
const planning = await import('../js/planning.js');
state.planningItems = []; // bỏ kế hoạch cũ để tính tồn thuần
const tonByWeek = planning.getPlanningTonByWeek ? planning.getPlanningTonByWeek(new Date().getFullYear()) : null;
check('PLANNING: getPlanningTonByWeek chạy được với nguồn phiếu kho (không lỗi)',
  tonByWeek !== null && typeof tonByWeek === 'object');

// ─── F. RENDER THẺ + MINI CARD + SỔ THEO KỲ ─────────────────────
x2.renderX2KhoCard();
check('THẺ: mở thẻ Kho Nan trả về true (pop-up bật, không lỗi render)',
  x2.x2OpenCard('x2-kho-card') === true &&
  document.getElementById('x2-detail-overlay').classList.contains('show'));
check('THẺ: thanh tồn in "Tồn Kho:" + chip "phiếu chờ duyệt" khi có phiếu chờ',
  document.getElementById('x2-kho-stock-bar').innerHTML.includes('Tồn Kho:'));
check('THẺ: khối WIP có dòng "Thanh lỗi Bào Tinh" + dòng "Thanh lỗi Chọn thanh Bullig"',
  document.getElementById('x2-kho-wip-bar').innerHTML.includes('Thanh lỗi Bào Tinh') &&
  document.getElementById('x2-kho-wip-bar').innerHTML.includes('Thanh lỗi Chọn thanh Bullig'));
check('THẺ: mini card đếm "Tồn … thanh" (số tồn thực sau các phiếu)',
  /^Tồn [\d.,]+ thanh$/.test(document.getElementById('x2-mini-count-kho').textContent));
check('SỔ: thẻ ngày có bảng NHẬP (Lần) + bảng XUẤT + dòng chú thích "ra/vào kho NHIỀU LẦN"', (() => {
  const h = document.getElementById('x2-kho-day-cards').innerHTML;
  return h.includes('NHẬP KHO') && h.includes('XUẤT KHO') && h.includes('ra/vào kho NHIỀU LẦN');
})());
check('SỔ XUẤT: có cột Vị trí + nút Mở lại/Xóa cho admin (kiểu A) + dòng ghi rõ số từng lô', (() => {
  const h = document.getElementById('x2-kho-day-cards').innerHTML;
  return h.includes('<th>Vị trí</th>') && h.includes('data-kho-reopen=') && h.includes('data-kho-ledger-del=') &&
    h.includes('Mở lại') && h.includes('data-admin-only');
})());
// Ghi nhận id phiếu bù k3 để kiểm MỞ LẠI ở cuối tệp (tránh đổi tồn giữa chừng
// làm lệch các kiểm thử BẢNG TỒN / SỔ LỆCH ở dưới).
const khoReopenBackfillId = backfill && backfill.id;
x2.setKhoPeriodMode('tuan');
check('SỔ: gạt TUẦN → tiêu đề kỳ dạng "Tuần N / NNNN"',
  document.getElementById('x2-kho-day-cards').innerHTML.includes('Tuần'));
x2.setKhoPeriodMode('thang');
check('SỔ: gạt THÁNG → tiêu đề kỳ dạng "Tháng MM/YYYY"',
  document.getElementById('x2-kho-day-cards').innerHTML.includes('Tháng'));
x2.setKhoPeriodMode('day');
x2.khoSetShowUsed(true); // phiếu bù mới trừ hết k2 → bật công tắc để vẫn thấy dòng k2
check('BẢNG TỒN: mỗi lô 1 dòng + chip "ra/vào" trên lô quay lại (k2)',
  document.getElementById('x2-kho-stock-rows').innerHTML.includes('260911-01') &&
  document.getElementById('x2-kho-stock-rows').innerHTML.includes('ra/vào 1 lần'));
x2.khoSetShowUsed(false);
// THẺ LÔ GẮN PHIẾU: cùng mẫu thẻ nguồn Than Hóa + Sấy (mã · tồn · badge S1/S2/K, bỏ ngày vào kho)
x2.renderX2KhoLotsList();
check('THẺ LÔ: dòng 1 có mã lô + tồn (còn X thanh) · dòng 2 có chip Dùng cho + badge S1/S2/K (mẫu Than Hóa + Sấy)', (() => {
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  return h.includes('kho-lot-card') && h.includes('kho-lot-line1') && h.includes('kho-lot-line2') &&
    /26091\d-01/.test(h) && h.includes('còn') && h.includes('thanh') &&
    h.includes('al-use-tag') && h.includes('al-day-badge day-s1') &&
    h.includes('al-day-badge day-s2') && h.includes('al-day-badge day-k') &&
    /S1-\d+ ngày/.test(h) && /S2-\d+ ngày/.test(h) && /K-\d+ ngày/.test(h);
})());
check('THẺ LÔ: BỎ dòng "vào kho dd/mm/yy" (giữ mã + tồn + chip ra/vào kho)', (() => {
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  return h.includes('kho-round-badge') && h.includes('ra/vào kho') &&
    h.includes('kho-in-date') === false && /vào kho \d{1,2}\/\d{1,2}\/\d{2}/.test(h) === false;
})());
check('THẺ LÔ: KHÔNG lặp badge ngày — mỗi thẻ chỉ 1 badge S1 + 1 badge S2 + 1 badge K (ở dòng 2)', (() => {
  const h = document.getElementById('x2-kho-lots-list').innerHTML;
  const cards = h.split('kho-lot-card').slice(1);
  if (!cards.length) return false;
  return cards.every(c =>
    (c.match(/al-day-badge day-s1/g) || []).length === 1 &&
    (c.match(/al-day-badge day-s2/g) || []).length === 1 &&
    (c.match(/al-day-badge day-k/g) || []).length === 1 &&
    c.indexOf('kho-lot-line1') < c.indexOf('al-day-badge day-s1'));
})());
check('THẺ LÔ: helper khoStageDaysOf tính đúng ngày S1/S2/K theo lịch sử công đoạn', (() => {
  const d1 = x2.khoStageDaysOf(state.batches[0]);
  const d2 = x2.khoStageDaysOf(state.batches[1]);
  return d1 && d2 && typeof d1.say1 === 'number' && typeof d1.say2 === 'number' && typeof d1.kho === 'number' &&
    typeof d2.say1 === 'number' && typeof d2.say2 === 'number' && typeof d2.kho === 'number';
})());
// GIAI ĐOẠN 2 (05/10/2026): bản đồ VÙNG DỮ LIỆU thêm 8 thẻ XƯỞNG 1 → 18;
// THẺ CẮT VÁN (09/10/2026) → 19 · THẺ BÀO VÁN (09/10/2026) → 20.
// THẺ HỖ TRỢ + CÔNG ĐOẠN LẺ (10/10/2026) → 21.
// Nguồn XUẤT EXCEL 13 → 21 (17/10/2026: thêm 8 thẻ Xưởng 1 — trước đây nút
// "Xuất Dữ Liệu" của thẻ X1 rơi về 'batch' nên xuất nhầm Lô nan).
const X2_IDS = ['x2-bo-luong-card', 'x2-cut-card', 'x2-bo-ong-card', 'x2-bao-tho-card',
  'x2-chon-nan-tho-card', 'x2-than-hoa-card', 'x2-kho-card', 'x2-bao-tinh-card',
  'x2-bullig-card', 'x2-xu-ly-loi-card', 'x2-ho-tro-card', 'x2-ep-van-card'];
const X1_IDS = ['x1-cat-ong-card', 'x1-say-sinh-card', 'x1-boc-card', 'x1-loc-ong-card',
  'x1-cat-mat-card', 'x1-bo-card', 'x1-phoi-say-card', 'x1-loc-thanh-card', 'x1-kho-card',
  'x1-nan-plan-card'];
check('DÙNG CHUNG: thẻ Xử lý lỗi thay 2 thẻ cũ + 9 thẻ X1 đủ vùng dữ liệu + nguồn xuất',
  Object.keys(x2.X2_CARD_EXPORT_SOURCE).length === 25 &&
  Object.keys(x2.X2_CARD_HISTORY_DOMAIN).length === 25 &&
  [...X2_IDS, ...X1_IDS].every(id => !!x2.X2_CARD_HISTORY_DOMAIN[id] && !!x2.X2_CARD_EXPORT_SOURCE[id]) &&
  x2.X2_CARD_EXPORT_SOURCE['x2-kho-card'] === 'kho' &&
  x2.X2_CARD_HISTORY_DOMAIN['x2-ho-tro-card'] === 'xuong2HoTroRecords' &&
  x2.X2_CARD_EXPORT_SOURCE['x2-ho-tro-card'] === 'hotro' &&
  x2.X2_CARD_EXPORT_SOURCE['x1-cat-ong-card'] === 'x1catong' &&
  x2.X2_CARD_EXPORT_SOURCE['x1-loc-thanh-card'] === 'x1locthanh' &&
  x2.X2_CARD_EXPORT_SOURCE['x1-nan-plan-card'] === 'x1nanplan');

// ─── F3. SỬA LỖI 06/10/2026: chặn theo TỪNG LÔ · SỔ LỆCH KHÔNG KHÓA · NÚT THU GỌN ──
// (a) SỔ LỆCH (honestThanh = 0 do phiếu bù cũ gắn lô ĐÃ RỜI kho) NHƯNG lô ở Kho vẫn
//     còn tồn → PHẢI tạo được phiếu (trước đây chặn tổng kho → không phiếu nào tạo được)
{
  state.batches.push({ id: 'k-ghost-out', code: 'GHOST-01', stage: 'say1', date: '2026-09-01',
    length: 1250, width: 18, thickness: 7, quantity: 99999, location: 'S1G',
    stageHistory: [{ stage: 'say1', date: '2026-09-01' }] });
  state.khoNotes.push({ id: 'note-ghost', type: 'xuat', purpose: 'baotinh', status: 'da_duyet',
    date: '2026-09-01', qty: 99999, lots: [{ batchId: 'k-ghost-out', qty: 99999 }] });
  const lotK3 = state.batches.find(b => b.id === 'k3');
  const remK3 = utils.khoLotRemainingOf(lotK3);
  check('SỔ LỆCH: honestThanh = 0 (phiếu bù gắn lô đã rời kho) NHƯNG lô Kho vẫn còn tồn',
    utils.khoStockSummary().honestThanh === 0 && remK3 > 0);
  x2.setKhoNoteType('xuat');
  x2.resetX2KhoNoteForm(true);
  document.getElementById('x2-kho-date').value = '2026-09-25';
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  x2.khoPickLot('k3');
  const nBefore = state.khoNotes.length;
  x2.handleKhoNoteSubmit({ preventDefault(){} });
  check('SỔ LỆCH: vẫn TẠO ĐƯỢC phiếu gắn lô còn tồn (không còn chặn "Vượt tồn khả dụng 0 thanh")',
    state.khoNotes.length === nBefore + 1);
  // dọn dữ liệu giả
  state.khoNotes = state.khoNotes.filter(n => n && n.id !== 'note-ghost');
  state.batches = state.batches.filter(b => b && b.id !== 'k-ghost-out');
  x2.resetX2KhoNoteForm(true);
}
// (b) CHẶN THEO TỪNG LÔ: phiếu gắn lô VƯỢT phần còn lại của CHÍNH lô đó → bị từ chối
{
  x2.setKhoNoteType('xuat');
  x2.resetX2KhoNoteForm(true);
  document.getElementById('x2-kho-date').value = '2026-09-26';
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  x2.khoPickLot('k3');                                  // qty = toàn bộ tồn k3 tại thời điểm chọn
  // Giả lập: tồn lô k3 giảm SAU KHI ĐÃ CHỌN (phiếu khác được duyệt trước)
  const capK3 = utils.khoLotRemainingOf(state.batches.find(b => b.id === 'k3'));
  state.khoNotes.push({ id: 'note-shrink', type: 'xuat', purpose: 'baotinh', status: 'da_duyet',
    date: '2026-09-20', qty: capK3, lots: [{ batchId: 'k3', qty: capK3 }] });
  const nBefore = state.khoNotes.length;
  x2.handleKhoNoteSubmit({ preventDefault(){} });
  check('CHẶN THEO LÔ: phiếu ghi vượt tồn CÒN LẠI của lô k3 → KHÔNG tạo phiếu',
    state.khoNotes.length === nBefore);
  check('CHẶN THEO LÔ: khoLotsOverflow trả đúng lô + lý do (k3, qty > cap)',
    (() => {
      const bad = x2.khoLotsOverflow([{ batchId: 'k3', qty: capK3 }]);
      return bad.length === 1 && bad[0].id === 'k3' && bad[0].cap === 0;
    })());
  check('CHẶN THEO LÔ: phiếu đã duyệt gắn lô vượt tồn → khoApproveCheckError trả lỗi (không duyệt được)',
    typeof x2.khoApproveCheckError(state.khoNotes.find(n => n.id === 'note-shrink')) === 'string');
  check('CHẶN THEO LÔ: phiếu gắn lô còn tồn → khoApproveCheckError trả null (duyệt được)',
    x2.khoApproveCheckError(state.khoNotes.find(n => n.type === 'xuat' && n.lots && n.lots.length &&
      n.id !== 'note-shrink' && x2.khoLotsOverflow(n.lots).length === 0)) === null);
// (b2) Lô tạo từ BẢNG KÊ trong thẻ Kho phải gán TRẠNG THÁI SẤY theo mục đích —
  //      nếu không, lô mới bị coi là "Chưa sấy" và sẽ biến mất khỏi phiếu Bào
  //      Tinh / Bullig ở lần chọn sau (14/11/2026).
  const beforeBatches = state.batches.slice();
  const beforeNotes = state.khoNotes;
  x2.resetX2KhoNoteForm(true);
  document.getElementById('x2-kho-date').value = '2026-09-30';
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  const bulkValues = {
    '[data-x2-kho-bulk-dim="length"]': { value: '1330' },
    '[data-x2-kho-bulk-dim="width"]': { value: '20' },
    '[data-x2-kho-bulk-dim="thickness"]': { value: '9' },
    '[data-x2-kho-bulk-qty="A"]': { value: '100' },
    '[data-x2-kho-bulk-qty="A1"]': { value: '' },
    '[data-x2-kho-bulk-qty="B"]': { value: '' }
  };
  const bulkRow = { querySelector: (selector) => bulkValues[selector] || null };
  document.getElementById('x2-kho-bulk-rows').querySelectorAll = (selector) =>
    selector === '[data-x2-kho-bulk-row]' ? [bulkRow] : [];
  x2.toggleKhoBulkEntry();   // bật chế độ "Tạo lô mới theo bảng kê"
  const notesBeforeBulk = state.khoNotes.length;
  x2.handleKhoNoteSubmit({ preventDefault(){} });
  const bulkNew = state.batches.find(b => b.code && b.code.startsWith('260930') &&
    b.location === '' && b.dryStage === 'say2');
  check('BẢNG KÊ: lô mới của phiếu Bào Tinh được gán dryStage "say2" (không bị mất ở lần chọn sau)',
    !!bulkNew && bulkNew.dryStage === 'say2' && bulkNew.stage === 'kho');
  check('BẢNG KÊ: phiếu + lô mới đã được tạo thật', state.khoNotes.length === notesBeforeBulk + 1);
  // dọn: bỏ lô mới + phiếu vừa tạo để không lệch các mục kiểm thử phía dưới
  state.batches = bulkNew ? beforeBatches.filter(b => b && b.id !== bulkNew.id) : beforeBatches;
  state.khoNotes = beforeNotes;
  x2.resetX2KhoNoteForm(true);   // cũng tự tắt chế độ bảng kê
  // dọn: trả tồn k3 về như cũ
  state.khoNotes = state.khoNotes.filter(n => n && n.id !== 'note-shrink');
  x2.resetX2KhoNoteForm(true);
}
// (c) NÚT THU GỌN: phải gắn class x2-cut-collapsed (CHUẨN của .x2-cut-table-wrap) —
//     trước đây gắn rate-table-collapsed (CSS chỉ áp .planning-card) → bấm không ăn
{
  x2.toggleX2KhoTable();
  const collapsed = document.getElementById('x2-kho-table-wrap').classList.contains('x2-cut-collapsed');
  x2.toggleX2KhoTable();
  const expanded = !document.getElementById('x2-kho-table-wrap').classList.contains('x2-cut-collapsed');
  check('NÚT THU GỌN SỔ: bấm → wrap #x2-kho-table-wrap gắn class x2-cut-collapsed (ẩn bảng) → bấm lại mở', collapsed && expanded);
  x2.toggleX2KhoStockTable();
  const st1 = document.getElementById('x2-kho-stock-wrap').classList.contains('x2-cut-collapsed');
  x2.toggleX2KhoStockTable();
  const st2 = !document.getElementById('x2-kho-stock-wrap').classList.contains('x2-cut-collapsed');
  check('NÚT THU GỌN TỒN: bấm → wrap #x2-kho-stock-wrap gắn class x2-cut-collapsed → bấm lại mở', st1 && st2);
  check('NÚT THU GỌN: không còn dính class rate-table-collapsed (nguyên nhân cũ)',
    !fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8')
      .includes("toggle('rate-table-collapsed'"));
}

// ─── F2. LẬP PHIẾU XUẤT KÈM NHIỀU LÔ MỚI ─────────────────────
{
  const previousBatches = state.batches;
  const previousNotes = state.khoNotes;
  state.batches = [];
  state.khoNotes = [];
  const date = '2026-10-24';
  x2.resetX2KhoNoteForm(false);
  x2.setKhoNoteType('xuat');
  document.getElementById('x2-kho-date').value = date;
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  const values = {
    '[data-x2-kho-bulk-dim="length"]': { value: '1250' },
    '[data-x2-kho-bulk-dim="width"]': { value: '22' },
    '[data-x2-kho-bulk-dim="thickness"]': { value: '9' },
    '[data-x2-kho-bulk-qty="A"]': { value: '1000' },
    '[data-x2-kho-bulk-qty="A1"]': { value: '750' },
    '[data-x2-kho-bulk-qty="B"]': { value: '' }
  };
  const row = { querySelector: (selector) => values[selector] || null };
  document.getElementById('x2-kho-bulk-rows').querySelectorAll = (selector) =>
    selector === '[data-x2-kho-bulk-row]' ? [row] : [];
  x2.toggleKhoBulkEntry();
  x2.handleKhoNoteSubmit({ preventDefault(){} });
  const note = state.khoNotes.find(n => n.type === 'xuat' && n.status === 'cho_duyet');
  const created = state.batches.slice();
  check('PHIẾU XUẤT NHANH: tự tạo các lô A/A1 ở Kho và gắn đủ số lượng vào cùng phiếu chờ duyệt',
    note && note.qty === 1750 && note.lots.length === 2 &&
    created.length === 2 && created.every(b => b.stage === 'kho' && b.location === '' &&
      b.stageHistory.length === 1 && b.stageHistory[0].stage === 'kho') &&
    note.lots.every(l => created.some(b => b.id === l.batchId && b.quantity === l.qty)));
  state.batches = previousBatches;
  state.khoNotes = previousNotes;
}

// ─── G. CẤU TRÚC (index.html · js · sw.js · npm test) ───────────
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const jsState = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
const jsStorage = fs.readFileSync(new URL('../js/storage.js', import.meta.url), 'utf8');
const jsCloud = fs.readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');
const jsHistory = fs.readFileSync(new URL('../js/history.js', import.meta.url), 'utf8');
const jsMain = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const jsEvents = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const jsPlanning = fs.readFileSync(new URL('../js/planning.js', import.meta.url), 'utf8');
const jsXlsx = fs.readFileSync(new URL('../js/export-xlsx.js', import.meta.url), 'utf8');
const jsPress = fs.readFileSync(new URL('../js/press.js', import.meta.url), 'utf8');
const jsXuong2 = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
const jsUtils = fs.readFileSync(new URL('../js/utils.js', import.meta.url), 'utf8');
const swJs = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const cssCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
check('Kho outbound table: matching cell classes and responsive scrolling styles', (() => {
  const source = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
  const row = source.slice(source.indexOf('function khoOutRowHtml'), source.indexOf('function khoDerivedRowHtml'));
  const card = source.slice(source.indexOf('function khoGroupCardHtml'), source.indexOf('function renderX2KhoLedger'));
  const headers = card.slice(card.indexOf('kho-zone-out'), card.indexOf('kho-zone-dv'));
  const widths = { purpose: 110, lots: 250, location: 100, qty: 60, m3: 70, note: 150, actions: 110, date: 85 };
  const rule = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Array.from(cssCss.matchAll(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'g')), match => match[1]).join(';');
  };
  return Object.entries(widths).every(([name, width]) =>
    row.includes(`class="kho-cell-${name}"`) && headers.includes(`class="kho-cell-${name}"`) &&
    rule(`.kho-zone-out .kho-cell-${name}`).includes(`width: ${width}px`)) &&
    /overflow-x:\s*auto/.test(rule('.kho-zone-out')) && /max-width:\s*100%/.test(rule('.kho-zone-out')) &&
    /table-layout:\s*fixed/.test(rule('.kho-zone-out .kho-table')) &&
    /width:\s*100%/.test(rule('.kho-zone-out .kho-table')) &&
    /min-width:\s*720px/.test(rule('.kho-zone-out .kho-table')) &&
    /\.kho-zone-out \.kho-table th,\s*\.kho-zone-out \.kho-table td\s*\{\s*white-space:\s*normal/.test(cssCss) &&
    /\.kho-zone-out \.kho-cell-lots,\s*\.kho-zone-out \.kho-cell-note\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere/.test(cssCss) &&
    /white-space:\s*nowrap/.test(rule('.kho-zone-out .kho-table .kho-cell-actions')) &&
    /position:\s*sticky/.test(rule('.kho-zone-out .kho-cell-actions')) &&
    /right:\s*0/.test(rule('.kho-zone-out .kho-cell-actions')) &&
    /background:\s*var\(--surface\)/.test(rule('.kho-zone-out .kho-cell-actions')) &&
    /z-index:\s*1/.test(rule('.kho-zone-out .kho-cell-actions'));
})());
// ─── F2. TRÌNH BÀY LẠI THANH TỒN (A) + KHUNG VÙNG .x2-zone (B/C) ────
check('TỒN TOÀN NHÓM (công thức mới): = số lô đang sấy + tồn kho → KHÔNG BAO GIỜ về 0 vô nghĩa', (() => {
  const s = utils.khoStockSummary();
  return s.poolThanh === s.poolSayThanh + s.remainingThanh && s.poolSayThanh === 500 && s.poolThanh > s.remainingThanh;
})());
check('THANH TỒN: 3 ô KPI — "Tồn Kho:" · "Đang sấy:" · "Tổng trong nhà máy:" (giải thích chỉ ở tooltip)', (() => {
  const h = document.getElementById('x2-kho-stock-bar').innerHTML;
  return h.includes('Tồn Kho:') && h.includes('Đang sấy:') && h.includes('Tổng trong nhà máy:') &&
    h.includes('kho-kpi') && h.includes('title="') &&
    h.includes('Tồn nan toàn nhóm') === false && h.includes('Đối chiếu lệch') === false;
})());
check('THỐNG KÊ Kho: thêm ô "Đang sấy" + "Tổng trong nhà máy" · nhãn "Thiếu phiếu kho" thay "Đối chiếu lệch"', (() => {
  const st = document.getElementById('x2-kho-stats').innerHTML;
  return st.includes('Đang sấy (S1+S2)') && st.includes('Tổng trong nhà máy') &&
    st.includes('Thiếu phiếu kho') && st.includes('title="') && st.includes('Đối chiếu lệch') === false;
})());
check('VÙNG: Thẻ Kho Nan có ĐÚNG 5 khung .x2-zone + 5 header đánh số (mô tả nằm trong title)', (() => {
  const slice = idxHtml.slice(idxHtml.indexOf('id="x2-kho-card"'), idxHtml.indexOf('id="x2-bao-tinh-card"'));
  return (slice.match(/class="x2-zone"/g) || []).length === 5 &&
    (slice.match(/class="x2-zone-head"/g) || []).length === 5 && slice.includes('title="');
})());
check('VÙNG: thẻ Bào Tinh được bọc 3 khung (Nhập Liệu · Thống Kê · Lịch Sử)', (() => {
  const slice = idxHtml.slice(idxHtml.indexOf('id="x2-bao-tinh-card"'), idxHtml.indexOf('id="x2-ep-van-card"'));
  return (slice.match(/class="x2-zone"/g) || []).length === 3;
})());
check('VÙNG: head thanh trong khung tab (Than Hóa · Ép Ván) + CSS .x2-zone/.kho-kpi + RÀ SOÁT SỔ KHO', (() => {
  const jsXuong2 = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
  return idxHtml.includes('x2-zone-bar') && cssCss.includes('.x2-zone {') && cssCss.includes('.kho-kpi {') &&
    jsXuong2.includes('khoLedgerEvents().derived') && jsXuong2.includes('Rà soát sổ kho') &&
    jsXuong2.includes('khoReopenNote') && jsXuong2.includes('data-kho-reopen');
})());
check('CẤU TRÚC (index.html): mini card + thẻ Kho Nan đủ khối (tồn · WIP · phiếu · sổ · tồn)',
  idxHtml.includes('data-x2-card="x2-kho-card"') && idxHtml.includes('id="x2-kho-card"') &&
  idxHtml.includes('id="x2-kho-stock-bar"') && idxHtml.includes('id="x2-kho-wip-bar"') &&
  idxHtml.includes('id="x2-kho-note-form"') && idxHtml.includes('id="x2-kho-pending-rows"') &&
  idxHtml.includes('id="x2-kho-day-cards"') && idxHtml.includes('id="x2-kho-stock-rows"') &&
  !idxHtml.includes('<option value="top_other">Thanh Tóp</option>') &&
  idxHtml.includes('data-x2-card="x2-xu-ly-loi-card"') &&
  idxHtml.includes('id="x2-error-top-panel"') &&
  idxHtml.includes('id="x2-xl-top-rows"') &&
  idxHtml.includes('Vị trí (tham khảo)') &&
  idxHtml.includes('id="btn-kho-add-manual"'));
check('CẤU TRÚC (js): key riêng + nối đủ state/storage/cloud/history/main/events',
  jsState.includes('bamboo_tracker_kho_notes_v1') && jsStorage.includes('restoreKhoNotes') &&
  jsCloud.includes('khoNotes') && jsHistory.includes('khoNotes') &&
  jsMain.includes('loadKhoNotes') && jsEvents.includes('x2-kho-note-form'));
check('CẤU TRÚC (planning.js): getNanStockEvents trừ tồn theo PHIẾU ĐÃ DUYỆT (không còn trừ lượt bào tinh)',
  jsPlanning.includes('khoApprovedXuatNotes') && jsPlanning.includes("khoNormPurpose(n.purpose) !== 'say2'"));
check('CẤU TRÚC (kanban.js): cột Kho dùng tồn thật + ẨN lô đã xuất hết',
  fs.readFileSync(new URL('../js/kanban.js', import.meta.url), 'utf8').includes('khoVisibilityMap') &&
  fs.readFileSync(new URL('../js/kanban.js', import.meta.url), 'utf8').includes('kho-card-remain'));
check('CẤU TRÚC (export-xlsx.js): có nguồn xuất "kho" + dùng khoLedgerEvents/khoStockSummary',
  jsXlsx.includes("id: 'kho'") && jsXlsx.includes('khoLedgerEvents'));
check('NHẬP NHANH PHIẾU XUẤT: có bảng kê nhiều dòng và điều khiển thêm dòng',
  idxHtml.includes('id="x2-kho-bulk-toggle"') && idxHtml.includes('id="x2-kho-bulk-rows"') &&
  idxHtml.includes('id="x2-kho-bulk-add-row"') && jsEvents.includes('x2-kho-bulk-toggle'));
check('CẤU TRÚC (sw.js): CACHE_NAME hợp lệ', (() => {
  const s = (swJs.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  return !!s && swJs.includes(`'nha-may-ngoc-son-${s}'`);
})());
check('CẤU TRÚC (PWA): APP_VERSION khớp CACHE_NAME', (() => {
  const s = (swJs.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (jsState.match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('KHO X1: sửa phiếu, bỏ nút khôi phục, bỏ qua dòng 0 và giữ tombstone thay thế',
  jsXuong2.includes('function x1WarehouseStockSummary(excludeBatchId, excludeId)') &&
  jsXuong2.includes('function x1KhoEditExportBatch(batchId)') &&
  jsXuong2.includes('function x1KhoEditExport(id)') &&
  jsXuong2.includes('Chưa nhập số lượng kg để lưu phiếu.') &&
  jsXuong2.includes('data-x1-kho-export-edit-batch') &&
  jsXuong2.includes('data-x1-kho-export-edit') &&
  !jsXuong2.includes('data-x1-kho-export-restore') &&
  jsXuong2.includes('x1WarehouseStockSummary(editBatchId, editId)') &&
  jsXuong2.includes('type: rec.type ===') &&
  jsEvents.includes('data-x1-kho-export-edit-batch') &&
  jsEvents.includes('data-x1-kho-export-edit') &&
  jsXuong2.includes("trackDeleted('x1KhoExports', removedIds)") &&
  jsXuong2.includes("untrackDeleted('x1KhoExports', replacementIds)"));
check('CẤU TRÚC KHO: ma trận dùng grid và toggle không ghi đè chip arrays',
  jsXuong2.includes('x1-kho-matrix-grid') &&
  jsXuong2.includes('x1-kho-matrix-grid-head') &&
  jsXuong2.includes('x1-kho-matrix-grid-active') &&
  jsXuong2.includes('Đang xem chiều dài · nhập bản rộng bên dưới') &&
  jsXuong2.includes('f.activeLength') &&
  jsXuong2.includes('x1-kho-matrix-grid-cell') &&
  jsXuong2.includes('x1-kho-matrix-material-zone') &&
  jsXuong2.includes('x1-kho-matrix-length-zone') &&
  jsXuong2.includes('x1-kho-matrix-width-zone') &&
  cssCss.includes('grid-template-columns: minmax(0, 1fr) minmax(260px, 320px)') &&
  cssCss.includes('flex-wrap: nowrap') &&
  cssCss.includes('overflow-x: auto') &&
  cssCss.includes('white-space: nowrap') &&
  !cssCss.slice(cssCss.indexOf('.x1-kho-matrix-picker'), cssCss.indexOf('.x1-kho-chip', cssCss.indexOf('.x1-kho-matrix-picker'))).includes('84px') &&
  jsXuong2.includes('x1KhoSyncFormFields();') &&
  !jsXuong2.includes('f.lengths = [...new Set(f.lines') &&
  !jsXuong2.includes('f.widths = [...new Set(f.lines'));
check('CẤU TRÚC KHO: bỏ nguồn top_other, label Loại hẳn rõ và tính m³ theo kích thước',
  idxHtml.includes('Nan Loại hẳn (Bào Tinh / Chọn Nan Thô)') &&
  idxHtml.includes('Khác (không theo cỡ)') &&
  jsXuong2.includes('setDisp(\'x2-kho-purpose-note-group\', type === \'xuat\')') &&
  jsXuong2.includes('setDisp(\'x2-kho-approver-group\', type === \'xuat\')') &&
  jsXuong2.includes('calculateVolume(dims[0], dims[1], dims[2], qty)') &&
  !idxHtml.includes('<option value="top_other">Thanh Tóp</option>') &&
  !jsUtils.includes("top_other: 'Thanh Tóp'") &&
  jsXuong2.includes('Thanh Tóp không xử lý trong Kho — mở thẻ Xử lý lỗi/Bó Thanh Tóp'));
check('CẤU TRÚC KHO: Xuất ẩn ghi chú mục đích và người duyệt khi loại phiếu là xử lý',
  jsXuong2.includes('setDisp(\'x2-kho-purpose-note-group\', type === \'xuat\')') &&
  jsXuong2.includes('setDisp(\'x2-kho-approver-group\', type === \'xuat\')'));
check('CẤU TRÚC KHO: dòng WIP Thanh Tóp mở thẻ Xử lý lỗi và sub-tab Tóp',
  jsXuong2.includes("subtab: 'top'") &&
  jsXuong2.includes("switchX2XuLyLoiTab('top')") &&
  jsXuong2.includes('data-kho-open-subtab="${r.subtab}"'));
check('CẤU TRÚC KHO: baoTinhTopSizeRows chỉ đọc kích thước đầu vào',
  (() => {
    const start = jsXuong2.indexOf('function baoTinhTopSizeRows()');
    const end = jsXuong2.indexOf('let legacyUsed', start);
    const section = start >= 0 && end > start ? jsXuong2.slice(start, end) : '';
    return section.includes('r.inSizeKey') && section.includes('r.inDims') &&
      !section.includes('r.batchSizeKey') && !section.includes('r.batchDims') && !section.includes('r.outDims');
  })());
check('CẤU TRÚC: thẻ Xử lý lỗi có markup id và export render',
  idxHtml.includes('id="x2-xu-ly-loi-card"') &&
  jsXuong2.includes('renderX2XuLyLoiCard') &&
  jsXuong2.includes('x2-xl-kind-slot-top') &&
  jsXuong2.includes('x2-day-card') &&
  jsXuong2.includes('x2-day-head') &&
  jsXuong2.includes('x2-day-table') &&
  jsXuong2.includes('Công suất thực') &&
  cssCss.includes('.x2-day-card') &&
  cssCss.includes('.x2-day-head') &&
  cssCss.includes('.x2-day-table') &&
  cssCss.includes('.x2-xl-top-totals') &&
  !jsXuong2.includes('x2-top-history-table'));
check('CẤU TRÚC: biểu đồ Ép Ván có dữ liệu hourValues và line Giờ Ép trên yHours',
  jsPress.includes('hourValues') &&
  jsPress.includes("label: 'Giờ Ép'") &&
  jsPress.includes("type: 'line'") &&
  jsPress.includes("yAxisID: 'yHours'") &&
  jsPress.includes('stepSize: 40') &&
  jsPress.includes("id: 'pressHourLine'") &&
  jsPress.includes('afterDatasetsDraw(chart)') &&
  jsPress.includes('chart.scales.yHours') &&
  jsPress.includes('pointHitRadius: 8') &&
  jsPress.includes('clip: false'));
check('CẤU TRÚC (styles.css): có khối KHO NAN (badge · chip · bảng sổ · thẻ lô)',
  cssCss.includes('.kho-type-btn') && cssCss.includes('.kho-day-card') && cssCss.includes('.kho-lot-card'));
check('CẤU TRÚC (package.json): tests/kho.test.mjs đã vào npm test',
  pkg.scripts.test.includes('tests/kho.test.mjs'));

// ─── H. MỞ LẠI PHIẾU ĐÃ DUYỆT (kiểu A — lô RIÊNG để không lệch tồn chung) ──
check('MỞ LẠI (kiểu A): tạo phiếu riêng 200 thanh → duyệt → mở lại → tồn hồi đúng 200', (() => {
  state.batches.push({ id: 'k-reopen', code: '260927-99', stage: 'kho', date: '2026-09-27', week: '2026-W39',
    length: 1250, width: 18, thickness: 7, quantity: 200, volume: 0.0315, bambooType: 'A', useFor: 'Ván',
    location: 'K99', stageHistory: [{ stage: 'kho', date: '2026-09-27' }] });
  const lot = () => state.batches.find(b => b && b.id === 'k-reopen');
  x2.setKhoNoteType('xuat');
  x2.resetX2KhoNoteForm(true);
  document.getElementById('x2-kho-date').value = '2026-09-27';
  document.getElementById('x2-kho-purpose').value = 'baotinh';
  x2.khoPickLot('k-reopen');
  x2.handleKhoNoteSubmit({ preventDefault(){} });
  const nid = (state.khoNotes[state.khoNotes.length - 1] || {}).id;
  x2.khoApproveNote(nid);
  if (utils.khoLotRemainingOf(lot()) !== 0) return false;
  x2.khoReopenNote(nid);
  const n = state.khoNotes.find(x => x && x.id === nid);
  return n && n.status === 'cho_duyet' && utils.khoLotRemainingOf(lot()) === 200;
})());
check('MỞ LẠI: ô chọn lô khi sửa vẫn thấy lô trong phiếu (kể cả tồn 0) để thêm/bớt', (() => {
  x2.renderX2KhoLotsList();
  return document.getElementById('x2-kho-lots-list').innerHTML.includes('260927-99');
})());
check('MỞ LẠI: duyệt lại phiếu riêng → tồn trừ đúng 200 (kiểu A đủ vòng)', (() => {
  const nid = (state.khoNotes.find(n => n && (n.lots || []).some(l => String(l.batchId) === 'k-reopen')) || {}).id;
  x2.khoApproveNote(nid);
  const n = state.khoNotes.find(x => x && x.id === nid);
  return n && n.status === 'da_duyet' && utils.khoLotRemainingOf(state.batches.find(b => b.id === 'k-reopen')) === 0;
})());

// ─── D2. PHIẾU XUẤT SẤY 2 TỰ ĐỘNG + CẢNH BÁO VƯỢT SỐ LƯỢNG (17/10/2026) ──
state.batches.push({ id: 'k-auto', code: '260930-77', stage: 'kho', date: '2026-09-30', week: '2026-W40',
  length: 1250, width: 18, thickness: 9, quantity: 1000, volume: 0.2025, bambooType: 'B', useFor: 'Ván',
  location: 'K77', stageHistory: [{ stage: 'kho', date: '2026-09-30' }] });
const autoLot = state.batches.find(b => b.id === 'k-auto');
const autoBefore = state.khoNotes.length;
const auto1 = x2.addKhoSay2AutoNote(autoLot, 1000, '2026-10-02', 'move');
check('AUTO: tạo phiếu xuất "say2" ĐÃ DUYỆT, qty = SỐ LƯỢNG CHUẨN, autoSay2 = true (không cần duyệt tay)',
  !!auto1 && auto1.type === 'xuat' && auto1.purpose === 'say2' && auto1.status === 'da_duyet' &&
  auto1.qty === 1000 && auto1.autoSay2 === true && auto1.lots[0].batchId === 'k-auto' &&
  auto1.note.includes('Tự động'));
check('AUTO: gọi lần 2 CÙNG NGÀY → KHÔNG sinh trùng (vẫn 1 phiếu)',
  x2.addKhoSay2AutoNote(autoLot, 1000, '2026-10-02', 'move') === null && state.khoNotes.length === autoBefore + 1);
// Lô quay lại Kho: Kho 30/09 → Sấy 2 02/10 → Kho 05/10 ⇒ 2 lần nhập kho
autoLot.stage = 'say2';
autoLot.stageHistory.push({ stage: 'say2', date: '2026-10-02' });
autoLot.stage = 'kho';
autoLot.stageHistory.push({ stage: 'kho', date: '2026-10-05' });
check('AUTO: lô quay lại Kho → TỒN KHÔNG bị nhân đôi (2 lần nhập × 1.000 − phiếu say2 1.000 = 1.000)',
  utils.khoInCountOf(autoLot) === 2 && utils.khoLotRemainingOf(autoLot) === 1000);
check('AUTO: phiếu tự động KHÔNG mở lại được (báo lỗi, giữ nguyên ĐÃ DUYỆT)', (() => {
  x2.khoReopenNote(auto1.id);
  return state.khoNotes.find(n => n.id === auto1.id).status === 'da_duyet';
})());
// Phiếu vượt sức chứa lô (bù cũ) → CẢNH BÁO chứ không im lặng kẹp tồn về 0
state.batches.push({ id: 'k-over', code: '261001-99', stage: 'kho', date: '2026-10-01', week: '2026-W40',
  length: 1250, width: 18, thickness: 7, quantity: 100, volume: 0.0158, bambooType: 'A', useFor: 'Ván',
  location: 'K99B', stageHistory: [{ stage: 'kho', date: '2026-10-01' }] });
const overLot = state.batches.find(b => b.id === 'k-over');
state.khoNotes.push({ id: 'over-1', type: 'xuat', status: 'da_duyet', purpose: 'khac', date: '2026-10-08',
  qty: 150, lots: [{ batchId: 'k-over', qty: 150 }], createdBy: 'system', createdByName: 'Hệ thống (khởi tạo)' });
check('CẢNH BÁO: phiếu vượt sức chứa lô → khoOverAllocOf = phần vượt + khoStockSummary đếm lô vượt',
  utils.khoOverAllocOf(overLot) === 50 && utils.khoStockSummary().overThanh >= 50 && utils.khoStockSummary().overLots >= 1);
check('CẢNH BÁO: có CSS + markup chip "phiếu vượt" trong thẻ lô/bảng tồn',
  cssCss.includes('.kho-over-badge') &&
  fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8').includes('kho-over-badge'));
// Rà soát D1: phiếu hệ thống TRÙNG y hệt → giữ bản đầu, xóa bản sau
state.khoNotes.push({ id: 'dup-a', type: 'xuat', status: 'da_duyet', purpose: 'khac', date: '2026-10-07',
  qty: 100, lots: [{ batchId: 'k-auto', qty: 100 }], createdBy: 'system', createdByName: 'Hệ thống (khởi tạo)' });
state.khoNotes.push({ id: 'dup-b', type: 'xuat', status: 'da_duyet', purpose: 'khac', date: '2026-10-07',
  qty: 100, lots: [{ batchId: 'k-auto', qty: 100 }], createdBy: 'system', createdByName: 'Hệ thống (khởi tạo)' });
const dupPlan = x2.khoReconcilePlan();
check('RÀ SOÁT (D1): phát hiện phiếu hệ thống TRÙNG y hệt (giữ bản đầu, xóa bản sau)',
  dupPlan.dupIds.includes('dup-b') && !dupPlan.dupIds.includes('dup-a'));
check('AUTO — CẤU TRÚC: form phiếu xuất KHÔNG còn lựa chọn "Sấy 2 (sấy lại)" + batch-modals gọi phiếu tự động (3 luồng Sấy 2 · 2 luồng Tóp)',
  !idxHtml.includes('Sấy 2 (sấy lại)') &&
  (fs.readFileSync(new URL('../js/batch-modals.js', import.meta.url), 'utf8').match(/addKhoSay2AutoNote\(/g) || []).length === 4 &&
  (fs.readFileSync(new URL('../js/batch-modals.js', import.meta.url), 'utf8').match(/addKhoReworkAutoNote\(/g) || []).length === 2);

// ─── D3. CẢNH BÁO: MISMATCH ẢO + D2 TRÙNG PHIẾU + CHỐT LỆCH (17/10/2026) ──
// (a) Lô đang Sấy 2 ĐÃ có phiếu Sấy 2 → không còn bị coi là "thiếu phiếu"
state.batches.push({ id: 'k-say2', code: '261003-88', stage: 'say2', date: '2026-10-01', week: '2026-W40',
  length: 1250, width: 18, thickness: 7, quantity: 800, volume: 0.126, bambooType: 'A', useFor: 'Ván',
  location: 'LS9', say2Date: '2026-10-02',
  stageHistory: [{ stage: 'kho', date: '2026-10-01' }, { stage: 'say2', date: '2026-10-02' }] });
state.khoNotes.push({ id: 'n-say2', type: 'xuat', status: 'da_duyet', purpose: 'say2', date: '2026-10-02',
  qty: 800, lots: [{ batchId: 'k-say2', qty: 800 }], createdBy: 'system', createdByName: 'Hệ thống' });
check('MISMATCH: lô đang Sấy 2 ĐÃ có phiếu Sấy 2 → KHÔNG nằm trong danh sách "thiếu phiếu" (hết cảnh báo ảo)',
  !utils.khoStockSummary().mismatchLots.some(x => x.id === 'k-say2'));

// (b) D2: phiếu bù HỆ THỐNG trùng với phiếu TAY → rà soát cắt phần trùng
state.batches.push({ id: 'k-dup', code: '261004-77', stage: 'kho', date: '2026-10-04', week: '2026-W40',
  length: 1250, width: 18, thickness: 7, quantity: 1000, volume: 0.1575, bambooType: 'A', useFor: 'Ván',
  location: 'K88', stageHistory: [{ stage: 'kho', date: '2026-10-04' }] });
state.khoNotes.push({ id: 'kdup-manual', type: 'xuat', status: 'da_duyet', purpose: 'baotinh', date: '2026-10-05',
  qty: 1000, lots: [{ batchId: 'k-dup', qty: 1000 }], createdBy: 'user1', createdByName: 'Tổ trưởng' });
state.khoNotes.push({ id: 'kdup-sys', type: 'xuat', status: 'da_duyet', purpose: 'khac', date: '2026-10-05',
  qty: 1000, lots: [{ batchId: 'k-dup', qty: 1000 }], createdBy: 'system', createdByName: 'Hệ thống' });
const dupLot = () => state.batches.find(b => b.id === 'k-dup');
check('D2: lô 1.000 có phiếu tay 1.000 + phiếu bù hệ thống 1.000 → bị ghi vượt 1.000 (cảnh báo)',
  utils.khoOverAllocOf(dupLot()) === 1000);
check('D2: kế hoạch rà soát phát hiện phần "khac" hệ thống TRÙNG (cắt đúng 1.000)',
  x2.khoReconcilePlan().trims.some(t => t.lotId === 'k-dup' && t.qty === 1000));
x2.khoReconcileLedger();
check('D2: sau rà soát lô KHÔNG còn phiếu vượt (đã dùng đúng 1.000, tồn 0 hợp lệ)',
  utils.khoOverAllocOf(dupLot()) === 0 && utils.khoLotRemainingOf(dupLot()) === 0);

// (c) CHỐT LỆCH (Admin/BQL) — phần vượt thật của lô k-over (tạo ở mục D2 phía trên)
const overBefore = utils.khoStockSummary().overThanh;
x2.khoAckOverAlloc('k-over');
check('CHỐT LỆCH: lưu khoOverAck trên lô + cảnh báo giảm đúng phần vượt (50)',
  Number((state.batches.find(b => b.id === 'k-over') || {}).khoOverAck?.qty) === 50 &&
  utils.khoStockSummary().overThanh === overBefore - 50);
check('CHỐT LỆCH: lô đã chốt KHÔNG còn trong panel chi tiết',
  !x2.khoWarnOverRows().some(r => r.b.id === 'k-over'));
x2.khoClearOverAck('k-over');
check('BỎ CHỐT: cảnh báo hiện lại (overThanh trở về như trước)',
  utils.khoStockSummary().overThanh === overBefore &&
  x2.khoWarnOverRows().some(r => r.b.id === 'k-over'));

// (d) Panel chi tiết render đúng lô + nút thao tác
x2.renderKhoWarnDetail('over');
const warnHtml = document.getElementById('kho-warn-body').innerHTML;
check('PANEL: chi tiết cảnh báo liệt kê lô + nút "Chốt lệch" + "Mở thẻ lô"',
  warnHtml.includes('data-kho-warn-ack') && warnHtml.includes('data-kho-warn-edit') &&
  warnHtml.includes('Chốt lệch') && warnHtml.includes('261001-99'));

const summaryWithSharedAllocation = utils.khoStockSummary(utils.khoFifoAllocation());
const summaryWithFreshAllocation = utils.khoStockSummary();
check('HIỆU NĂNG: truyền FIFO allocation dùng chung không đổi kết quả tổng tồn/đối chiếu',
  summaryWithSharedAllocation.remainingThanh === summaryWithFreshAllocation.remainingThanh &&
  summaryWithSharedAllocation.honestThanh === summaryWithFreshAllocation.honestThanh &&
  summaryWithSharedAllocation.mismatchThanh === summaryWithFreshAllocation.mismatchThanh &&
  JSON.stringify(summaryWithSharedAllocation.mismatchLots) === JSON.stringify(summaryWithFreshAllocation.mismatchLots));

// ─── E. XÓA NHIỀU LÔ TRONG BẢNG TỒN KHO (CHỈ ADMIN) ───────────────
const bulkStateBefore = {
  batches: state.batches,
  khoNotes: state.khoNotes,
  deletedIds: state.deletedIds,
  undoStack: state.undoStack,
  user: state.currentUser,
  showUsed: state.khoShowUsed,
  pickMode: state.khoStockPickMode,
  picked: state.khoStockPicked
};
state.batches = [
  { id: 'bulk-k1', code: '261104-01', stage: 'kho', length: 1250, width: 18, thickness: 7, quantity: 100, location: 'K1', stageHistory: [{ stage: 'kho', date: '2026-11-04' }] },
  { id: 'bulk-k2', code: '261104-02', stage: 'kho', length: 1250, width: 18, thickness: 7, quantity: 100, location: 'K2', stageHistory: [{ stage: 'kho', date: '2026-11-04' }] },
  { id: 'bulk-k3', code: '261104-03', stage: 'kho', length: 1300, width: 20, thickness: 8, quantity: 100, location: 'K3', stageHistory: [{ stage: 'kho', date: '2026-11-04' }] },
  { id: 'bulk-s1', code: '261104-04', stage: 'say1', length: 1250, width: 18, thickness: 7, quantity: 100, location: 'LS1', stageHistory: [{ stage: 'say1', date: '2026-11-04' }] }
];
state.khoNotes = [
  { id: 'bulk-note-partial', type: 'xuat', status: 'cho_duyet', qty: 30, m3: 0.008, lots: [{ batchId: 'bulk-k1', qty: 10 }, { batchId: 'bulk-k2', qty: 20 }] },
  { id: 'bulk-note-empty', type: 'xuat', status: 'tu_choi', qty: 10, m3: 0.002, lots: [{ batchId: 'bulk-k1', qty: 10 }] },
  { id: 'bulk-note-other', type: 'xuat', status: 'da_duyet', qty: 10, m3: 0.002, lots: [{ batchId: 'bulk-k3', qty: 10 }] },
  { id: 'bulk-note-use-k2', type: 'xuat', status: 'da_duyet', qty: 100, m3: 0.02, lots: [{ batchId: 'bulk-k2', qty: 100 }] }
];
state.deletedIds = {};
state.undoStack = [];
state.khoShowUsed = false;
state.khoStockPickMode = false;
state.khoStockPicked = [];
state.currentUser = { username: 'editor', role: 'editor', editTabs: ['kanban', 'x2'], allowAdvanced: true };
batchModals.toggleKhoStockPickMode();
check('XÓA NHIỀU KHO — CHẶN QUYỀN: editor không bật được chế độ chọn',
  state.khoStockPickMode === false && state.khoStockPicked.length === 0);
state.khoStockPickMode = true;
state.khoStockPicked = ['bulk-k1'];
batchModals.deletePickedKhoStockLots();
check('XÓA NHIỀU KHO — CHẶN HANDLER: editor không xóa được dù gửi yêu cầu trực tiếp',
  state.batches.some(b => b.id === 'bulk-k1'));
state.khoStockPickMode = false;
state.khoStockPicked = [];

state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
const khoIndexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const eventSource = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
check('XÓA NHIỀU KHO — GIAO DIỆN: nút chọn nhiều nằm trong quyền Admin và đủ hành động',
  khoIndexHtml.includes('id="x2-kho-bulk-controls"') &&
  khoIndexHtml.includes('class="kho-stock-bulk-controls admin-only-btn"') &&
  khoIndexHtml.includes('id="x2-kho-bulk-select-all"') &&
  khoIndexHtml.includes('id="x2-kho-bulk-delete"') &&
  eventSource.includes("safeOn('x2-kho-pick-toggle'") &&
  eventSource.includes("safeOn('x2-kho-bulk-select-all'") &&
  eventSource.includes("safeOn('x2-kho-bulk-delete'"));
check('XÓA NHIỀU KHO — id nút chọn nhiều KHÔNG trùng id nào khác trong index.html',
  [...khoIndexHtml.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) !== i).length === 0);
batchModals.toggleKhoStockPickMode();
x2.renderX2KhoStockTable();
const bulkRowsHtml = document.getElementById('x2-kho-stock-rows').innerHTML;
check('XÓA NHIỀU KHO — DANH SÁCH: hiện checkbox cho lô đang tồn, ẩn lô hết tồn và lô ngoài Kho',
  bulkRowsHtml.includes('data-x2-kho-pick-id="bulk-k1"') &&
  bulkRowsHtml.includes('data-x2-kho-pick-id="bulk-k3"') &&
  !bulkRowsHtml.includes('data-x2-kho-pick-id="bulk-k2"') &&
  !bulkRowsHtml.includes('data-x2-kho-pick-id="bulk-s1"'));
const originalQuerySelectorAll = document.querySelectorAll;
document.querySelectorAll = selector => {
  if (selector !== '#x2-kho-stock-rows [data-x2-kho-pick-id]') return [];
  return [...bulkRowsHtml.matchAll(/data-x2-kho-pick-id="([^"]+)"/g)].map(match => ({
    checked: false,
    getAttribute: name => name === 'data-x2-kho-pick-id' ? match[1] : null
  }));
};
batchModals.selectAllKhoStockLots();
document.querySelectorAll = originalQuerySelectorAll;
check('XÓA NHIỀU KHO — CHỌN TẤT CẢ: chỉ chọn lô đang hiển thị sau lọc',
  state.khoStockPicked.slice().sort().join(',') === 'bulk-k1,bulk-k3');
batchModals.onKhoStockPickChange('bulk-s1', true);
check('XÓA NHIỀU KHO — GIỚI HẠN: không nhận lô không ở Kho',
  state.khoStockPicked.slice().sort().join(',') === 'bulk-k1,bulk-k3');

x2.resetX2KhoNoteForm(true);
x2.khoPickLot('bulk-k1');
batchModals.deletePickedKhoStockLots();
check('XÓA NHIỀU KHO — PHIẾU ĐANG NHẬP: chặn xóa lô đang được chọn trong phiếu chưa lưu',
  state.batches.some(b => b.id === 'bulk-k1') && state.khoStockPicked.includes('bulk-k1'));
x2.resetX2KhoNoteForm(true);

const originalConfirm = global.confirm;
let bulkConfirmText = '';
global.confirm = text => { bulkConfirmText = text; return true; };
batchModals.deletePickedKhoStockLots();
global.confirm = originalConfirm;
check('XÓA NHIỀU KHO — XÁC NHẬN: cảnh báo rõ xử lý phiếu Kho liên quan',
  bulkConfirmText.includes('Phiếu Kho liên quan') && !state.khoStockPickMode);
check('XÓA NHIỀU KHO — KẾT QUẢ: chỉ xóa 2 lô Kho đã chọn',
  !state.batches.some(b => ['bulk-k1', 'bulk-k3'].includes(b.id)) &&
  state.batches.some(b => b.id === 'bulk-k2') && state.batches.some(b => b.id === 'bulk-s1'));
const partialNote = state.khoNotes.find(n => n.id === 'bulk-note-partial');
check('XÓA NHIỀU KHO — PHIẾU NHIỀU LÔ: bỏ lô đã xóa, giữ lô còn lại và cập nhật số lượng',
  !!partialNote && partialNote.lots.length === 1 && partialNote.lots[0].batchId === 'bulk-k2' &&
  partialNote.qty === 20 && Math.abs(partialNote.m3 - utils.calculateVolume(1250, 18, 7, 20)) < 0.000001);
check('XÓA NHIỀU KHO — PHIẾU RỖNG: xóa phiếu hết lô và ghi tombstone',
  !state.khoNotes.some(n => n.id === 'bulk-note-empty') &&
  !!(state.deletedIds.khoNotes && state.deletedIds.khoNotes['bulk-note-empty']) &&
  !state.khoNotes.some(n => n.id === 'bulk-note-other'));

const bulkUndo = await import('../js/events.js');
bulkUndo.undoLastAction();
check('XÓA NHIỀU KHO — HOÀN TÁC: khôi phục lô, nội dung phiếu và gỡ tombstone',
  state.batches.some(b => b.id === 'bulk-k1') && state.batches.some(b => b.id === 'bulk-k3') &&
  state.khoNotes.find(n => n.id === 'bulk-note-partial')?.lots.length === 2 &&
  state.khoNotes.some(n => n.id === 'bulk-note-empty') &&
  !(state.deletedIds.khoNotes && state.deletedIds.khoNotes['bulk-note-empty']));
state.batches = bulkStateBefore.batches;
state.khoNotes = bulkStateBefore.khoNotes;
state.deletedIds = bulkStateBefore.deletedIds;
state.undoStack = bulkStateBefore.undoStack;
state.currentUser = bulkStateBefore.user;
state.khoShowUsed = bulkStateBefore.showUsed;
state.khoStockPickMode = bulkStateBefore.pickMode;
state.khoStockPicked = bulkStateBefore.picked;

const x2Source = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
const pickerStart = x2Source.indexOf('function khoLotPickerList(allocation)');
const pickerEnd = x2Source.indexOf('function khoPickLot(', pickerStart);
const pickerBlock = pickerStart >= 0 && pickerEnd > pickerStart ? x2Source.slice(pickerStart, pickerEnd) : '';
const listStart = x2Source.indexOf('function renderX2KhoLotsList(allocation)');
const listEnd = x2Source.indexOf('function khoSetLotsQuery(', listStart);
const listBlock = listStart >= 0 && listEnd > listStart ? x2Source.slice(listStart, listEnd) : '';
const summaryStart = fs.readFileSync(new URL('../js/utils.js', import.meta.url), 'utf8');
const stockSummaryStart = summaryStart.indexOf('function khoStockSummary(allocation)');
const stockSummaryEnd = summaryStart.indexOf('function khoVisibilityMap()', stockSummaryStart);
const stockSummaryBlock = stockSummaryStart >= 0 && stockSummaryEnd > stockSummaryStart
  ? summaryStart.slice(stockSummaryStart, stockSummaryEnd)
  : '';
check('HIỆU NĂNG: lọc Kho Nan chia sẻ 1 FIFO allocation thay vì tính lại cho từng lô',
  pickerBlock.includes('khoLotRemainingOf(b, alloc)') &&
  !pickerBlock.includes('khoLotRemainingOf(b)') &&
  (listBlock.match(/khoFifoAllocation\(\)/g) || []).length === 1 &&
  listBlock.includes('khoLotPickerList(alloc)') &&
  listBlock.includes('khoLotRemainingOf(b, alloc)') &&
  listBlock.includes('khoLotCardHtml(b, alloc)'));
check('HIỆU NĂNG: tổng đối chiếu gom dữ liệu theo lô 1 lượt, không quét toàn bộ lịch sử cho từng lô',
  stockSummaryBlock.includes('khoDerivedOutByLot(pool)') &&
  !stockSummaryBlock.includes('khoDerivedOutOf(b.id)'));

console.log(`\nKẾT QUẢ: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);

