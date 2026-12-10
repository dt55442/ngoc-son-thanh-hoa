// tests/press-form.test.mjs — Kiểm thử FORM NHẬP LƯỢT ÉP DUY NHẤT (không phân loại)
// Quy tắc: phần nào không nhập thì thể tích phần đó = 0 —
//  • Không nhập "Ván Thô Tạo Ra" → thể tích ván thô = 0 (SL thành phẩm tính
//    từ ván thô ĐÃ ÉP TRƯỚC ĐÓ ở phần đầu vào)
//  • Không chọn Thành Phẩm → thể tích thành phẩm = 0 (vẫn lưu lượt ép)
//  • Gợi ý đầu vào gồm thanh thô (Bào Tinh) + ván thô đã ép trước đó
'use strict';

// ─── Stubs môi trường (giống export-tabs.test.mjs) ──────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', style: {}, dataset: {}, _h: {}, _kids: [], _html: '',
    get innerHTML() { return this._html || ''; },
    set innerHTML(v) { this._html = String(v); this._kids = []; },
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { (el._kids = el._kids || []).push(c); return c; }, removeChild(c) { return c; },
    remove(){}, setAttribute(){}, getAttribute: () => null,
    insertAdjacentHTML(){}, reset(){},
    querySelector: () => makeEl(),
    querySelectorAll(sel) { return (el._kids || []).filter(k => (k._tag || '') === String(sel).toLowerCase()); },
    closest: () => null, matches: () => false,
    scrollIntoView(){},
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop(){} }), createRadialGradient: () => ({ addColorStop(){} }), drawImage(){} }),
    toDataURL: () => 'data:image/jpeg;base64,CANVASOK',
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    focus(){}, click(){}, animate(){ return { cancel(){} }; }
  };
  return el;
}
const els = new Map();
global.document = {
  body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  activeElement: null, readyState: 'complete', visibilityState: 'visible',
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  createElement: (tag) => { const e = makeEl(); e._tag = String(tag || '').toLowerCase(); return e; }, createTextNode: (t) => ({ textContent: t }),
  querySelector: () => null, querySelectorAll: () => [],
  addEventListener(){}, removeEventListener(){}, escapeCSS: (s) => s
};
global.location = { href: 'http://localhost:8080/', origin: 'http://localhost:8080', pathname: '/', search: '', hash: '', reload(){} };
global.history = { replaceState(){}, pushState(){}, back(){}, state: null };
Object.defineProperty(global, "navigator", { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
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
global.FileReader = class { readAsDataURL(){} readAsText(){} };
global.Image = class { constructor() { this.width = 1200; this.height = 900; } set src(_){} };
global.Chart = class {
  constructor(ctx, cfg) { this.ctx = ctx; this.config = cfg; this.data = (cfg && cfg.data) || { labels: [], datasets: [] }; }
  update(){} resize(){} destroy(){} render(){} reset(){} getDatasetMeta(){ return { data: [] }; }
};
Chart.register = () => {};
global.lucide = { createIcons(){} };
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.error('FAIL ' + name); }
}

// ─── IMPORT MODULES (sau khi stub xong) ───────────────────────────
const { state } = await import('../js/state.js');
const press = await import('../js/press.js');

state.currentUser = { username: 'admin', role: 'admin', editTabs: ['press'], allowAdvanced: true };

// ─── Các dòng nhập giả trong modal ────────────────────────────────
const fakeRows = { sticks: [], lines: [] };
document.querySelectorAll = (sel) => {
  if (sel === '#press-sticks .press-line-row') return fakeRows.sticks;
  if (sel === '#press-lines .press-line-row') return fakeRows.lines;
  return [];
};
function setStickRows(rows) { fakeRows.sticks = rows; }
function setLineRows(rows) { fakeRows.lines = rows; }
function setVal(id, v) { const el = document.getElementById(id); el.value = v; return el; }
const stickRow = (type, qty) => ({ querySelector: (s) => s === '.ps-nan' ? { value: type } : { value: qty } });
const lineRow = (dim, qty, ratio) => ({ querySelector: (s) => s === '.pl-vtdim' ? { value: dim } : (s === '.pl-vtqty' ? { value: qty } : { value: ratio }) });

// ─── Dữ liệu giả ──────────────────────────────────────────────────
state.materialRates = [
  { id: 'rate-1', product: 'Ván 1200x600x9' },
  { id: 'rate-2', product: 'Ván 1220x2440x12' }
];
state.planningItems = [
  { year: 2026, week: 'Tuần 33', productId: 'rate-1', qty: 100 },
  { year: 2026, week: 'Tuần 33', productId: 'rate-2', qty: 50 }
];
// Lượt ép cũ đã tạo ván thô 1200x600x9 (làm gợi ý "ván thô đã ép trước đó") + mã thanh A1
state.pressRecords = [
  { id: 'p-old', date: '2026-08-10', week: '2026-W33', year: 2026, productId: 'rate-1', productName: 'Ván 1200x600x9', worker: 'Nam', fpDim: '1200×600×9', finishedQty: 40, glue: 8.5, additive: 1.2, vanTho: [{ vtDim: '1200x600x9', vtQty: 50, ratio: 1 }], sticks: [{ nanKey: 'A1', sticks: 120 }] }
];
state.batches = [];

const ev = { preventDefault(){} };
const volVT = (r) => (r.vanTho || []).reduce((a, l) => a + press.dimVolume(l.vtDim, l.vtQty), 0);
const volFP = (r) => press.dimVolume(r.fpDim, r.finishedQty);
function lastRecord() { return state.pressRecords[state.pressRecords.length - 1]; }
function fillForm({ date = '2026-08-12', product = '', worker = 'Nam', sticks = [], lines = [] } = {}) {
  setVal('press-id', '');
  setVal('press-date', date);
  setVal('press-product', product);
  setVal('press-glue', '');
  setVal('press-additive', '');
  setVal('press-worker', worker);
  setVal('press-fp-qty', '');
  setStickRows(sticks);
  setLineRows(lines);
}

// ═══════════════════════════════════════════════════════════
// 1) Không chọn Thành Phẩm → vẫn lưu, THỂ TÍCH THÀNH PHẨM = 0
// ═══════════════════════════════════════════════════════════
fillForm({
  product: '',
  sticks: [stickRow('A1', '4800')],
  lines: [lineRow('1200x600x9', '96', '1')]
});
const before1 = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('Không TP: lưu được mà không cần chọn thành phẩm', state.pressRecords.length === before1 + 1);
const r1 = lastRecord();
check('Không TP: productId rỗng', r1.productId === '');
check('Không TP: ca thiếu trong form cũ vẫn lưu legacy shiftIdx=0 (Ca ngày)',
  r1.shiftIdx === 0);
check('Không TP: SL thành phẩm = 0', (r1.finishedQty || 0) === 0);
check('Không TP: THỂ TÍCH THÀNH PHẨM = 0', volFP(r1) === 0);
check('Không TP: vẫn tính thể tích ván thô tạo ra (96 tấm)', volVT(r1) > 0 && (r1.vanTho || []).some(l => l.vtQty === 96));

// ═══════════════════════════════════════════════════════════
// 2) Có TP + "Ván Thô Tạo Ra" → SL tự tính theo THỂ TÍCH
//    12 tấm ván 1200×600×9 = 77.760.000 mm³ ÷ (1220×2440×12 = 35.721.600) = 2
// ═══════════════════════════════════════════════════════════
fillForm({
  date: '2026-08-13', product: 'rate-2', worker: 'Hùng',
  sticks: [stickRow('A1', '4800')],
  lines: [lineRow('1200x600x9', '12', '')]
});
setVal('press-fp-qty', '2'); // NHẬP TAY ô Số Lượng Thành Phẩm (đã bỏ tự quy đổi)
const before2 = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('Có TP + VT tạo ra: lưu được (SL nhập tay)', state.pressRecords.length === before2 + 1);
const r2 = lastRecord();
check('Có TP + VT tạo ra: SL = 2 (nhập tay — KHÔNG còn tự quy đổi)', r2.finishedQty === 2);
check('Có TP + VT tạo ra: THỂ TÍCH VÁN THÔ > 0', volVT(r2) > 0);
check('Có TP + VT tạo ra: THỂ TÍCH THÀNH PHẨM > 0', volFP(r2) > 0);

// ═══════════════════════════════════════════════════════════
// 3) Không nhập "Ván Thô Tạo Ra" → THỂ TÍCH VÁN THÔ = 0,
//    SL thành phẩm tính từ ván thô ĐÃ ÉP TRƯỚC ĐÓ (đầu vào)
// ═══════════════════════════════════════════════════════════
fillForm({
  date: '2026-08-14', product: 'rate-2', worker: 'Hùng',
  sticks: [stickRow('1200x600x9', '12')],           // ván thô đã ép trước đó
  lines: [lineRow('', '', '')]                       // không nhập VT tạo ra
});
setVal('press-fp-qty', '2'); // NHẬP TAY (trước đây hệ thống tự tính từ ván thô đầu vào)
const before3 = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('Không VT tạo ra: lưu được', state.pressRecords.length === before3 + 1);
const r3 = lastRecord();
check('Không VT tạo ra: vanTho rỗng', (r3.vanTho || []).length === 0);
check('Không VT tạo ra: THỂ TÍCH VÁN THÔ = 0', volVT(r3) === 0);
check('Không VT tạo ra: SL = 2 (nhập tay — trước đây tự tính từ ván thô đầu vào)', r3.finishedQty === 2);
check('Không VT tạo ra: THỂ TÍCH THÀNH PHẨM > 0', volFP(r3) > 0);

// ═══════════════════════════════════════════════════════════
// 3b) Không có ván thô → người dùng TỰ NHẬP SL thành phẩm
// ═══════════════════════════════════════════════════════════
fillForm({
  date: '2026-08-14', product: 'rate-2', worker: 'Hùng',
  sticks: [stickRow('A1', '4800')],
  lines: []
});
setVal('press-fp-qty', '50'); // nhập tay ô Số Lượng Thành Phẩm
const before3b = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('SL sửa tay: không có ván thô vẫn lưu được lượt ép', state.pressRecords.length === before3b + 1);
check('SL sửa tay: finishedQty = 50 (số người dùng nhập)', lastRecord().finishedQty === 50);

// ═══════════════════════════════════════════════════════════
// 4) Bảo vệ: chọn TP nhưng đầu vào chỉ có loại thanh (không phải
//    kích thước ván thô) → SL tính ra 0 → không lưu
// ═══════════════════════════════════════════════════════════
fillForm({
  date: '2026-08-15', product: 'rate-1', worker: 'Lan',
  sticks: [stickRow('A1', '4800')],
  lines: []
});
const before4 = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('Bảo vệ: TP + chỉ có thanh (không phải ván thô) -> không lưu', state.pressRecords.length === before4);

// ═══════════════════════════════════════════════════════════
// 5) Trống cả "Ván Thô Tạo Ra" lẫn Thành Phẩm → không lưu
// ═══════════════════════════════════════════════════════════
fillForm({
  sticks: [stickRow('A1', '4800')],
  lines: []
});
const before5 = state.pressRecords.length;
press.handlePressRecordSubmit(ev);
check('Trống cả hai phần -> không lưu', state.pressRecords.length === before5);

// ═══════════════════════════════════════════════════════════
// 6) Chuẩn hóa kích thước nhập tay ("x" → "×")
// ═══════════════════════════════════════════════════════════
fillForm({
  date: '2026-08-16', product: '',
  sticks: [stickRow('1200x38x16', '4800')],
  lines: [lineRow('1220x2440x9', '30', '2')]
});
press.handlePressRecordSubmit(ev);
const r6 = lastRecord();
check('Chuẩn hóa: "1200x38x16" → "1200×38×16"', r6.sticks[0].nanKey === '1200×38×16');
check('Chuẩn hóa: "1220x2440x9" → "1220×2440×9"', r6.vanTho[0].vtDim === '1220×2440×9');

// ═══════════════════════════════════════════════════════════
// 7) Gợi ý đầu vào: thanh thô (Bào Tinh/dùng trước đó) + VÁN THÔ ĐÃ ÉP
// ═══════════════════════════════════════════════════════════
press.populatePressInputTypeList();
const dlHTML = document.getElementById('press-input-type-list').innerHTML;
check('Gợi ý: có ván thô đã ép "1200×600×9"', dlHTML.includes('1200×600×9'));
check('Gợi ý: mô tả "ván thô đã ép" kèm tổng số tấm', dlHTML.includes('ván thô đã ép') && /ván thô đã ép · [\d.,]+ tấm/.test(dlHTML));
check('Gợi ý: có loại thanh "A1" (đã dùng ở lượt ép trước)', dlHTML.includes('A1') && dlHTML.includes('thanh · đã dùng ở lượt ép trước'));

// ═══════════════════════════════════════════════════════════
// 8) recalc: ĐÃ BỎ tự quy đổi SL thành phẩm — chỉ giữ số người dùng nhập
// ═══════════════════════════════════════════════════════════
const fpEl = document.getElementById('press-fp-qty');
let fpManualFlag = null;
fpEl.setAttribute = (k, v) => { if (k === 'data-manual') fpManualFlag = v; };
fpEl.getAttribute = (k) => (k === 'data-manual' ? fpManualFlag : null);

// Có ván thô tạo ra → KHÔNG còn tự ghi số vào ô SL (nhập tay)
setVal('press-product', 'rate-2');
setStickRows([stickRow('A1', '100')]);
setLineRows([lineRow('1200x600x9', '12', '')]);
fpEl.value = ''; fpManualFlag = null;
press.recalcPressQuantities();
check('recalc: ĐÃ BỎ tự quy đổi — ô SL vẫn trống dù có ván thô', String(fpEl.value) === '');

// Không có ván thô + người dùng đã tự nhập → giữ nguyên số đã nhập
setLineRows([]);
fpEl.value = '77'; fpManualFlag = '1';
press.recalcPressQuantities();
check('recalc: không ván thô → giữ SL người dùng tự nhập (77)', String(fpEl.value) === '77');

// ═══════════════════════════════════════════════════════════
// 9) Bấm cột biểu đồ → chuyển khung Lượt Ép + highlight THẺ NGÀY + cuộn tới
//    (bảng "Danh Sách Lượt Ép" đã gỡ — dữ liệu chi tiết nằm trong thẻ ngày)
// ═══════════════════════════════════════════════════════════
press.renderX2EpVanDayCards();
const dayBox = document.getElementById('x2-epv-day-cards');
const dayHTML = String(dayBox.innerHTML || '');
check('Highlight: thẻ ngày gắn data-date cho từng ngày', /<div class="x2-day-card" data-date="\d{4}-\d{2}-\d{2}"/.test(dayHTML));
// Giả lập phần tử thẻ ngày (stub DOM không parse HTML) để kiểm logic highlight
const mkDayCard = (d) => { const c = makeEl(); c.dataset = { date: d }; c.scrollCalls = 0; c.scrollIntoView = function () { this.scrollCalls++; }; return c; };
const cardNewest = mkDayCard('2026-08-16'); // ngày mới nhất
const cardOldest = mkDayCard('2026-08-10');
dayBox.querySelectorAll = (sel) => (sel === '.x2-day-card[data-date]' ? [cardNewest, cardOldest] : []);
press.highlightPressDayCardByDate('2026-08-16');
check('Highlight: chỉ thẻ ngày cùng ngày được đánh dấu', cardNewest.classList.contains('press-row-highlight') && !cardOldest.classList.contains('press-row-highlight'));
check('Highlight: thẻ ngày được cuộn tới (scrollIntoView)', cardNewest.scrollCalls > 0);
check('Highlight: tự chuyển về khung "Lượt Ép" (khung biểu đồ ẩn)', document.getElementById('x2-epv-frame-list').hidden === false && document.getElementById('x2-epv-frame-chart').hidden === true);
press.highlightPressDayCardByDate('2026-08-10');
check('Highlight: bấm ngày khác → chuyển highlight sang thẻ ngày đó', cardOldest.classList.contains('press-row-highlight') && !cardNewest.classList.contains('press-row-highlight'));

// ═══════════════════════════════════════════════════════════
// 10) Ghi chú giải trình theo ngày (dấu "!" vàng + popover)
// ═══════════════════════════════════════════════════════════
const evNote = { preventDefault(){} };
setVal('press-note-id', '');
setVal('press-note-date', '2026-08-13');
setVal('press-note-text', 'Máy ép 1 hỏng bạc trục, chờ thay linh kiện');
press.handlePressNoteSubmit(evNote);
check('Ghi chú: lưu được ghi chú cho ngày 13/08', (state.pressNotes || []).some(n => n.date === '2026-08-13' && n.text.includes('hỏng bạc trục')));
press.renderX2EpVanDayCards();
const dayHTML13 = String(document.getElementById('x2-epv-day-cards').innerHTML || '');
check('Ghi chú: thẻ ngày 13/08 hiển thị biểu tượng "!" vàng', dayHTML13.includes('<div class="x2-day-card" data-date="2026-08-13"') && dayHTML13.includes('press-note-badge'));
check('Ghi chú: badge mang nội dung giải trình', dayHTML13.includes('Máy ép 1 hỏng bạc trục'));
// 1 ngày 1 ghi chú — lưu tiếp cùng ngày → cập nhật thay vì thêm mới
setVal('press-note-id', '');
setVal('press-note-date', '2026-08-13');
setVal('press-note-text', 'Đã sửa xong từ buổi chiều');
press.handlePressNoteSubmit(evNote);
const notes13 = state.pressNotes.filter(n => n.date === '2026-08-13');
check('Ghi chú: 1 ngày chỉ 1 ghi chú (cập nhật thay vì thêm mới)', notes13.length === 1 && notes13[0].text === 'Đã sửa xong từ buổi chiều');
// Xóa ghi chú
setVal('press-note-id', notes13[0].id);
press.handlePressNoteDelete();
check('Ghi chú: xóa ghi chú khỏi danh sách', !(state.pressNotes || []).some(n => n.date === '2026-08-13'));

// ═══════════════════════════════════════════════════════════
// 11) Biểu đồ 2 cột: cột ép xếp chồng 3 loại + cột thành phẩm
// ═══════════════════════════════════════════════════════════
state.pressRecords = [
  // Loại 1 — ép ra CẢ ván thô (2 m³) & thành phẩm (1 m³): vt luôn thuộc t2
  { id: 'c1', date: '2026-08-10', week: '2026-W33', year: 2026, worker: 'A',
    sticks: [{ nanKey: 'A1', sticks: 100 }],
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 2 }],
    productId: 'rate-1', productName: 'Ván 1200x600x9', fpDim: '1000×1000×1000', finishedQty: 1 },
  // Loại 2 — chỉ ép ván thô (3 m³), chưa ép thành phẩm: vt thuộc t2
  { id: 'c2', date: '2026-08-10', week: '2026-W33', year: 2026, worker: 'B',
    sticks: [{ nanKey: 'A1', sticks: 100 }],
    vanTho: [{ vtDim: '1000×1000×1000', vtQty: 3 }] },
  // Loại 3 — không vt; đầu vào trùng kích thước vt đã ghi trước đó → t3, lấy volume TP
  { id: 'c3', date: '2026-08-11', week: '2026-W33', year: 2026, worker: 'C',
    sticks: [{ nanKey: '1000×1000×1000', sticks: 3 }],
    vanTho: [], productId: 'rate-1', fpDim: '1000×1000×1000', finishedQty: 2 },
  // Loại 4 — không vt; đầu vào thanh thô chưa từng là vtDim → t1
  { id: 'c4', date: '2026-08-12', week: '2026-W33', year: 2026, worker: 'D',
    sticks: [{ nanKey: 'A1', sticks: 100 }],
    vanTho: [], productId: 'rate-1', fpDim: '1000×1000×1000', finishedQty: 2 }
];
press.renderPressChart();
const chartCfg = state.pressChartInstance.config;
const ds = chartCfg.data.datasets;
check('2 cột: 5 dataset (3 loại xếp chồng + cột thành phẩm + dòng giờ ép)', ds.length === 5);
check('2 cột: 3 loại dùng stack ép, thành phẩm stack riêng', ds[0].stack === 'ep' && ds[1].stack === 'ep' && ds[2].stack === 'ep' && ds[3].stack === 'fp');
check('2 cột: trục xếp chồng (stacked: true)', chartCfg.options.scales.x.stacked === true && chartCfg.options.scales.y.stacked === true);
check('vt output + TP: phân loại helper chỉ t2, không t1/t3', press.pressRecordChartClassificationOf(state.pressRecords[0], state.pressRecords) === 't2');
check('vt output only: cột t2 ngày 10/08 gom 2+3 m³', JSON.stringify(ds[1].data) === JSON.stringify([5, 0, 0]));
check('known vt input + TP: cột t3 = 2 m³ (thể tích thành phẩm)', JSON.stringify(ds[2].data) === JSON.stringify([0, 2, 0]));
check('thanh-thô input + TP: cột t1 = 2 m³', JSON.stringify(ds[0].data) === JSON.stringify([0, 0, 2]));
check('2 cột: thành phẩm tương đương giữ fp = 1, 2, 2 m³', JSON.stringify(ds[3].data) === JSON.stringify([1, 2, 2]));
check('2 cột: nhãn 3 loại đã đổi tên (TP ngay / Chỉ BTP / BTP sang TP)', ds[0].label === 'Có thể chuyển TP ngay' && ds[1].label === 'Chỉ BTP' && ds[2].label === 'BTP sang TP');
check('2 cột: trục Y hiển thị 1 số thập phân (2 → "2.0", 3.5 → "3.5")', chartCfg.options.scales.y.ticks.callback(2) === '2.0' && chartCfg.options.scales.y.ticks.callback(3.5) === '3.5');

// ═══════════════════════════════════════════════════════════
// 12) Fixtures tập trung ngày 02/12/2026: t1 / t2 / t3 + cột FP
// ═══════════════════════════════════════════════════════════
const historicalPressRecords = state.pressRecords;
const historicalYearFilter = state.pressYearFilter;
const historicalWeekFilter = state.pressWeekFilter;
const historicalChartWinStart = state.pressChartWinStart;
state.pressYearFilter = 'all';
state.pressWeekFilter = 'all';
state.pressChartWinStart = null;
const dateT123 = '2026-12-02';
const knownC = { id: 't123-known-c', date: '2026-12-01', week: '2026-W49', year: 2026,
  sticks: [], vanTho: [{ vtDim: '1200x340x33', vtQty: 1 }] };
const fixtureA = { id: 't123-a', date: dateT123, week: '2026-W49', year: 2026,
  sticks: [{ nanKey: 'A1', sticks: 100 }], vanTho: [{ vtDim: '1250x340x18', vtQty: 1 }],
  productId: '', fpDim: '', finishedQty: 0 };
const fixtureB = { id: 't123-b', date: dateT123, week: '2026-W49', year: 2026,
  sticks: [{ nanKey: '1250x999x18', sticks: 100 }], vanTho: [],
  productId: 'rate-1', fpDim: '1200x370x22', finishedQty: 1 };
const fixtureC = { id: 't123-c', date: dateT123, week: '2026-W49', year: 2026,
  sticks: [{ nanKey: '1200x340x33', sticks: 100 }], vanTho: [],
  productId: 'rate-1', fpDim: '1200x370x22', finishedQty: 1 };
state.pressRecords = [knownC, fixtureA, fixtureB, fixtureC];
press.renderPressChart();
const chartT123 = state.pressChartInstance.config;
const dsT123 = chartT123.data.datasets;
const dateIndex = chartT123.data.labels.indexOf('02/12');
check('T123: ngày 02/12/2026 có trên trục X', dateIndex >= 0);
check('T123 A: ván thô tạo ra 1250×340×18 phân loại t2', press.pressRecordChartClassificationOf(fixtureA, state.pressRecords) === 't2');
check('T123 B: thanh thô 1250×999×18 + TP phân loại t1', press.pressRecordChartClassificationOf(fixtureB, state.pressRecords) === 't1');
check('T123 C: đầu vào ván thô biết 1200×340×33 + TP phân loại t3', press.pressRecordChartClassificationOf(fixtureC, state.pressRecords) === 't3');
if (dateIndex >= 0) {
  const m3A = Number(press.dimVolume('1250x340x18', 1).toFixed(4));
  const m3B = Number(press.dimVolume('1200x370x22', 1).toFixed(4));
  check('T123: cột t1 ngày 02/12 riêng đúng thể tích FP', dsT123[0].data[dateIndex] === m3B);
  check('T123: cột t2 ngày 02/12 riêng đúng thể tích ván thô', dsT123[1].data[dateIndex] === m3A);
  check('T123: cột t3 ngày 02/12 riêng đúng thể tích FP', dsT123[2].data[dateIndex] === m3B);
  const m3FpBoth = Number((press.dimVolume('1200x370x22', 1) * 2).toFixed(4));
  check('T123: cột thành phẩm bên phải ngày 02/12 giữ tổng FP', dsT123[3].data[dateIndex] === m3FpBoth);
}
state.pressRecords = historicalPressRecords;
state.pressYearFilter = historicalYearFilter;
state.pressWeekFilter = historicalWeekFilter;
state.pressChartWinStart = historicalChartWinStart;

console.log(`\n=== KẾT QUẢ: ${passed} PASS / ${failed} FAIL ===`);
process.exit(failed > 0 ? 1 : 0);


