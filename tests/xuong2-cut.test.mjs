// tests/xuong2-cut.test.mjs — Kiểm thử KHU VỰC XƯỞNG 2 (tab Công Đoạn):
// thẻ launcher "Cắt Chọn" — chọn nguyên liệu đầu vào Xưởng 2 (tab Nguyên Liệu),
// tự link Nhà cung cấp / Mã số / KL đầu vào, tự tính KL ngọn/ống loại,
// lưu / sửa / xóa lượt cắt/chọn, pop-up mở-đóng, đếm trên thẻ.
'use strict';
import fs from 'node:fs';
import { readXuong2Source } from './helpers/xuong2-source.mjs';

// ─── Stubs môi trường (giống hr-cards.test.mjs) ──────────────────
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

const { state, STORAGE_KEY_XUONG2_CUTS, STORAGE_KEY_X2_CAP_RATE } = await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'kanban-view';

// ─── Dữ liệu nguyên liệu mẫu (tab Nguyên Liệu) ───────────────────
state.materialRecords = [
  { id: 'mat-a', type: 'Luồng cây xô', supplier: 'Tế',  location: 'xuong-2', inputIndex: 1200, outputIndex: 200, weight: 1000, date: '2026-09-10', createdAt: '2026-09-10T02:00:00.000Z' },
  { id: 'mat-b', type: 'Luồng ống',    supplier: 'Trung', location: 'xuong-2', inputIndex: 800,  outputIndex: 0,   weight: 800,  date: '2026-09-11', createdAt: '2026-09-11T02:00:00.000Z' },
  { id: 'mat-c', type: 'Thanh tre thô', supplier: 'Khác',  location: 'xuong-1', inputIndex: 500,  outputIndex: 0,   weight: 500,  date: '2026-09-12', createdAt: '2026-09-12T02:00:00.000Z' }
];
state.xuong2CutRecords = [];
// Bảng Thông Tin Nhà Cung (tab Nguyên Liệu) — để kiểm tra Mã NCC khớp mềm "Tế" ≡ "Nhà Tế"
state.suppliers = [{ id: 'sup-te', name: 'Nhà Tế', code: 'NCC01', createdAt: '2026-09-01T00:00:00.000Z' }];
// Dữ liệu Nhân Sự (tab Nhân Sự): NGƯỜI CẮT + THỜI GIAN CẮT TỰ ĐỘNG từ Bảng bố trí
// (vị trí tên chứa "cắt" của Xưởng 2, đúng ngày cắt — ngày 10/09 có 2 người)
state.hrEmployees = [
  { id: 'empA', name: 'Nguyễn Văn A', quitDate: '' },
  { id: 'empB', name: 'Nguyễn Văn B', quitDate: '' },
  { id: 'empC', name: 'Trần Văn C', quitDate: '' }
];
state.hrPositions = [{ id: 'pcat', name: 'Cắt Chọn', department: 'Xưởng 2' }, { id: 'pcv', name: 'Cắt Ván', department: 'Xưởng 2' }];
state.hrAssignments = [
  { id: 'asg-1', date: '2026-09-10', department: 'Xưởng 2', positionId: 'pcat', employeeId: 'empA', start: '07:00', end: '12:00' },
  { id: 'asg-2', date: '2026-09-10', department: 'Xưởng 2', positionId: 'pcat', employeeId: 'empB', start: '13:00', end: '' },
  { id: 'asg-cv', date: '2026-09-10', department: 'Xưởng 2', positionId: 'pcv', employeeId: 'empC', start: '07:00', end: '' }
];

const x2 = await import('../js/xuong2.js');

// Định mức mới dạng object lưu kg/h trực tiếp; number thuần chỉ dành cho dữ liệu legacy.
state.x2CapRates = { '2026-09': { cut: 50, chon: 75 } };
check('ĐỊNH MỨC OBJECT: cut 50 kg/h không bị quy đổi heuristic xe/h',
  x2.capRateOf('2026-09-10') === 50 &&
  x2.cutChonRateOf('2026-09-10').cut === 50 &&
  x2.cutChonRateOf('2026-09-10').chon === 75);
check('ĐỊNH MỨC LEGACY: number 50 được quy đổi thành 30000 kg/h',
  x2.legacyCutStreamRateKgPerHour(50) === 30000 &&
  x2.directCutStreamRateKgPerHour(50) === 50);

// ─── A. THẺ LAUNCHER + MỞ/ĐÓNG POP-UP ────────────────────────────
x2.renderXuong2Cards();
check('THẺ: mini card hiển thị TỒN NGUYÊN LIỆU còn lại (không đếm lượt) — "Tồn 1.800 kg"',
  document.getElementById('x2-mini-count-cut').textContent === 'Tồn 1.800 kg');

check('THẺ: x2OpenCard trả về true lần đầu', x2.x2OpenCard('x2-cut-card') === true);
check('THẺ: pop-up bật (overlay có class show)', document.getElementById('x2-detail-overlay').classList.contains('show'));
check('THẺ: bảng Cắt Chọn hiện (không còn x2-card-hidden)', !document.getElementById('x2-cut-card').classList.contains('x2-card-hidden'));
// Stub makeEl.querySelector không hỗ trợ CSS selector (như test hr-cards) →
// tiêu đề pop-up rơi về giá trị mặc định "Vị Trí Xưởng 2"; trên trình duyệt thật
// sẽ là textContent của <h4> trong bảng = "Cắt Chọn — Xưởng 2".
check('THẺ: tiêu đề pop-up được gán (fallback mặc định trong stub)',
  document.getElementById('x2-detail-title').textContent.trim() === 'Vị Trí Xưởng 2');
check('THẺ: bấm lại thẻ đang mở → trả về false (đóng)', x2.x2OpenCard('x2-cut-card') === false);
check('THẺ: sau khi đóng overlay tắt + bảng ẩn lại',
  !document.getElementById('x2-detail-overlay').classList.contains('show')
  && document.getElementById('x2-cut-card').classList.contains('x2-card-hidden'));

// Mở lại để test nội dung
x2.x2OpenCard('x2-cut-card');

// ─── B. Ô CHỌN NGUYÊN LIỆU ĐẦU VÀO XƯỞNG 2 ──────────────────────
const sel = document.getElementById('x2-cut-material');
const optHtml = sel.innerHTML;
check('Ô CHỌN: có "Luồng cây xô" (lô Xưởng 2)', optHtml.includes('Luồng cây xô'));
check('Ô CHỌN: có "Luồng ống" (lô Xưởng 2)', optHtml.includes('Luồng ống'));
check('Ô CHỌN: KHÔNG chứa lô Xưởng 1 ("Thanh tre thô")', !optHtml.includes('Thanh tre thô'));

// ─── C. THANH TỒN GỌN + NGÀY MẶC ĐỊNH ───────────────────────────
sel.value = 'mat-a';
x2.updateXuong2CutLinked();
check('LINK: Ngày cắt/chọn mặc định theo ngày nhập NL = 2026-09-10',
  document.getElementById('x2-cut-date').value === '2026-09-10');
// Thanh tồn = MỘT Ô NHỎ tóm tắt (không còn chip từng lô)
const stockBarHtml = document.getElementById('x2-stock-bar').innerHTML;
check('TỒN GỌN: 1 ô tóm tắt "2 lô · 1.800 kg" (không chip lô)',
  stockBarHtml.includes('2 lô · 1.800 kg') && !stockBarHtml.includes('data-x2-stock-pick'));
check('TỒN GỌN: mini card hiển thị "Tồn 1.800 kg" thay đếm lượt',
  document.getElementById('x2-mini-count-cut').textContent === 'Tồn 1.800 kg');
check('FORM: banner chế độ ghi mới ĐANG ẨN (tiêu đề form + nút Ghi Cắt/Chọn đã bỏ khỏi HTML — xem mục D)',
  document.getElementById('x2-cut-edit-banner').style.display === 'none');

// ─── D. CẤU TRÚC HTML THẬT: form gọn + bảng công suất có sẵn ────
// (stub getElementById tự tạo element cho mọi ID → kiểm tra trên index.html thật)
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const jsTxt = readXuong2Source();
check('FORM GỌN (index.html): đã bỏ dòng tự tính + các ô lặp + nút Ghi Cắt/Chọn + tiêu đề form',
  !idxHtml.includes('x2-cut-remain-display') && !idxHtml.includes('x2-cut-ratio-display') &&
  !idxHtml.includes('x2-cut-inweight') && !idxHtml.includes('"x2-cut-type"') &&
  !idxHtml.includes('"x2-cut-supplier"') && !idxHtml.includes('"x2-cut-code"') &&
  !idxHtml.includes('btn-add-x2-cut') && !idxHtml.includes('x2-cut-form-title'));
check('CẤU TRÚC (index.html): layout 2 cột + lịch tháng (x2-cut-calendar) + nút chuyển tháng + nhãn tháng',
  idxHtml.includes('x2-stage-layout') && idxHtml.includes('id="x2-cut-calendar"') &&
  idxHtml.includes('id="btn-x2-cut-month-prev"') && idxHtml.includes('id="btn-x2-cut-month-next"') &&
  idxHtml.includes('id="x2-cut-month-label"') && idxHtml.includes('id="x2-cut-table-count"'));
check('CẤU TRÚC (index.html): KHÔNG còn vùng Thống Kê + bảng thẻ ngày cũ + nút thu gọn',
  !idxHtml.includes('id="x2-cut-stats"') && !idxHtml.includes('id="x2-cut-table-wrap"') &&
  !idxHtml.includes('id="btn-toggle-x2cut-table"') && !idxHtml.includes('x2-cut-table-body'));
check('CẤU TRÚC (index.html): có popup chi tiết ngày #modal-x2-cut-day + role/aria + nút đóng',
  /id="modal-x2-cut-day"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="x2-cut-day-title"/.test(idxHtml) &&
  idxHtml.includes('id="x2-cut-day-title"') && idxHtml.includes('id="btn-close-x2-cut-day"') &&
  idxHtml.includes('id="x2-cut-day-body"'));
check('CẤU TRÚC (index.html): thanh ĐỊNH MỨC CÔNG SUẤT có sẵn',
  idxHtml.includes('x2-rate-month') && idxHtml.includes('btn-x2-rate-save'));
check('POPUP: có đúng 2 ô định mức Cắt/Chọn',
  idxHtml.includes('x2-rate-value-cut') && idxHtml.includes('x2-rate-value-chon'));
// Seed ĐỊNH MỨC tháng 9 = 3000 (số CŨ khai theo kg/h → hệ thống tự quy đổi
// ÷ 600 = 5 xe/h khi ĐỌC; nhờ vậy HIỆU SUẤT không đổi so với cách tính cũ)
state.x2CapRates = { '2026-09': 3000 };
check('ĐỊNH MỨC: dữ liệu cũ 3000 kg/h vẫn tương thích, Luồng cây giữ kg/h',
  x2.capRateOf('2026-09-10') === 3000 && state.x2CapRates['2026-09'] === 3000);
// Điền khối lượng (dùng cho lưu ở mục E — validate khi lưu thay cho dòng tự tính đã gỡ)
document.getElementById('x2-cut-ongluong').value = '400';
document.getElementById('x2-cut-cuidot').value   = '100';
document.getElementById('x2-cut-cayloai').value  = '150';

document.getElementById('x2-cut-ongloi').value = '40';
document.getElementById('x2-cut-ongluong').value = '0';
check('ỐNG ĐẠT: helper giữ rõ 0 thay vì tự tính',
  x2.x2CutOngDatValue(100, 40).value === 0 &&
  x2.x2CutOngDatValue(100, 40).auto === false);
document.getElementById('x2-cut-ongluong').value = '';
check('ỐNG ĐẠT: ô trống tự tính 60 kg từ 100 kg vào trừ 40 kg lỗi',
  x2.x2CutOngDatValue(100, 40).value === 60 &&
  x2.x2CutOngDatValue(100, 40).auto === true);
document.getElementById('x2-cut-ongluong').value = '400';
document.getElementById('x2-cut-ongloi').value = '0';

// ─── E. LƯU LƯỢT CẮT/CHỌN ───────────────────────────────────────
document.getElementById('x2-cut-note').value = 'luồng đạt chuẩn';
x2.handleXuong2CutSubmit({ preventDefault(){} });
check('LƯU: state có đúng 1 lượt cắt/chọn', (state.xuong2CutRecords || []).length === 1);
const rec = state.xuong2CutRecords[0];
check('LƯU: materialId link đúng lô nguyên liệu', rec.materialId === 'mat-a');
check('LƯU: snapshot nhà cung cấp = "Tế"', rec.supplier === 'Tế');
check('LƯU: snapshot KL đầu vào = 1000', rec.inputWeight === 1000);
check('LƯU: KL ống luồng = 400, củi đốt = 100, cây loại = 150',
  rec.klOngLuong === 400 && rec.klCuiDot === 100 && rec.klCayLoai === 150);
check('LƯU: KL ngọn/ống loại tự tính = 350', rec.klNgonOngLoai === 350);
check('LƯU: NGƯỜI CẮT tự động từ Bảng bố trí Nhân Sự (2 người CẮT CHỌN ngày 10/09)',
  rec.cutter === 'Nguyễn Văn A, Nguyễn Văn B');
check('LỌC VỊ TRÍ: KHÔNG nhầm người "Cắt Ván" (Trần Văn C) vào cắt chọn',
  !rec.cutter.includes('Trần Văn C'));
check('LƯU: THỜI GIAN CẮT tự động = "07:00–12:00, 13:00 → hết ca" (giờ ra trống = hết ca)', rec.cutTime === '07:00–12:00, 13:00 → hết ca');
check('LƯU: SỐ GIỜ CẮT tự động = 9 giờ HC (07:00–12:00 + 13:00→hết ca 17h30, TRỪ nghỉ trưa)', rec.cutHours === 9);
check('LƯU: GIỜ CẮT tách HC/TC = 9h HC / 0h TC (07:00–11:30 + 13:00–17:30 trong ca hành chính)',
  rec.cutHoursHC === 9 && rec.cutHoursTC === 0);
check('LƯU: ĐỊNH MỨC tháng 9 (số cũ kg/h) vẫn giữ trong state + localStorage (lưu cùng lượt cắt)',
  state.x2CapRates['2026-09'] === 3000);
check('LƯU: tuần tự tạo theo ngày (2026-W…)', String(rec.week || '').startsWith('2026-W'));
check('LƯU: form reset về chế độ ghi mới (x2CutEditId = null)', state.x2CutEditId === null);
check('LƯU: localStorage đã ghi danh sách', JSON.parse(localStorage.getItem(STORAGE_KEY_XUONG2_CUTS) || '[]').length === 1);
check('LỌC: lô ĐÃ cắt (mat-a "Luồng cây xô") tự ẩn khỏi ô chọn', !sel.innerHTML.includes('Luồng cây xô'));
const cutCalHtml = document.getElementById('x2-cut-calendar').innerHTML;
check('LỊCH: tháng mặc định theo bản ghi mới nhất = Tháng 9/2026',
  document.getElementById('x2-cut-month-label').textContent === 'Tháng 9/2026');
check('LỊCH: ô ngày 2026-09-10 có data-x2-cut-day + hiệu suất + tóm tắt',
  cutCalHtml.includes('data-x2-cut-day="2026-09-10"') && cutCalHtml.includes('x2-cut-cal-eff') &&
  cutCalHtml.includes('x2-cut-cal-sum'));
check('LỊCH: đếm theo tháng đang xem "1 lượt · 1 ngày"',
  document.getElementById('x2-cut-table-count').textContent === '1 lượt · 1 ngày');
check('LỊCH: bấm ngày có dữ liệu → mở popup chi tiết',
  x2.openX2CutDayModal('2026-09-10') === true &&
  document.getElementById('modal-x2-cut-day').classList.contains('show'));
check('POPUP NGÀY: tiêu đề "Chi tiết ngày 10/09/2026"',
  document.getElementById('x2-cut-day-title').textContent === 'Chi tiết ngày 10/09/2026');
const day = document.getElementById('x2-cut-day-body').innerHTML;
check('THẺ NGÀY: đầu thẻ có NCC "Tế" + tỷ lệ QĐ "40%" (thẻ ngày: không cột Mã NCC trong bảng lô)',
  day.includes('Tế') && !day.includes('NCC01') && day.includes('40%'));
check('THẺ NGÀY (NGƯỜI CẮT SỐNG): người chính kèm giờ + đếm "+1 người khác" (rê chuột xem tên + giờ)',
  day.includes('Nguyễn Văn A') && day.includes('07:00–12:00') &&
  day.includes('+1 người khác') && day.includes('13:00'));
check('THẺ NGÀY: đầu thẻ hiển thị Ngày 10/09/26 (định dạng dd/mm/yy)',
  day.includes('10/09/26') && day.includes('x2-day-head'));
check('THẺ NGÀY: giờ cắt tách badge HC/TC = "9h HC" / "0h TC" (giờ ra trống = hết ca)',
  day.includes('9h HC') && day.includes('0h TC'));
check('THẺ NGÀY: SỐ XE ≈ 1,67 (1.000 kg ÷ 600 — lượt lô cũ chưa ghi Số Xe)',
  day.includes('≈ 1,67'));
check('THẺ NGÀY: hiển thị giờ quy đổi Cắt/Chọn thay công suất xe/h',
  day.includes('Giờ quy đổi') && day.includes('Cắt'));
check('THẺ NGÀY: hiệu suất gộp luồng theo công thức tổng giờ quy đổi / giờ thực tế',
  day.includes('3,7%') && day.includes('Giờ quy đổi'));
check('THẺ NGÀY: có ô nhập GIỜ SỰ CỐ (data-x2-incident=cut)',
  day.includes('data-x2-incident="cut"'));
check('POPUP NGÀY: có nút Sửa + Xóa (data attribute cũ)',
  day.includes('data-x2-cut-edit="') && day.includes('data-x2-cut-delete="'));
check('SWITCH: đổi nhãn thành Luồng cây — Cắt / Luồng ống — Chọn',
  idxHtml.includes('Luồng cây — Cắt') && idxHtml.includes('Luồng ống — Chọn'));
check('THẺ CÔNG ĐOẠN: giữ title Cắt Chọn và desc chính xác',
  idxHtml.includes('x2-mini-title">Cắt Chọn</span>') &&
  idxHtml.includes('x2-mini-desc">Cắt luồng cây, Chọn luồng ống</span>'));
check('LỊCH SỬ: đổi header khối lượng thành Cắt / Chọn',
  jsTxt.includes('<th class="text-right">Cắt</th>') &&
  jsTxt.includes('<th class="text-right">Chọn</th>') &&
  !jsTxt.includes('<th class="text-right">KL Cây — Cắt</th>') &&
  !jsTxt.includes('<th class="text-right">KL Ống — Chọn</th>'));
check('BẢNG LÔ TRONG THẺ: đủ 4 khối lượng + tỷ lệ QĐ 40% + ô Giá ống trống (lô "Luồng cây xô")',
  day.includes('Luồng cây xô') && day.includes('400') && day.includes('350') &&
  day.includes('40%') && day.includes('Giá ống tương đương — bổ sung sau'));
check('TỒN GỌN: sau cắt còn "1 lô · 800 kg" chờ xử lý',
  document.getElementById('x2-stock-bar').innerHTML.includes('1 lô · 800 kg'));
check('THẺ: sau lưu mini card cập nhật tồn còn lại = "Tồn 800 kg"',
  document.getElementById('x2-mini-count-cut').textContent === 'Tồn 800 kg');
// Phòng mất dữ liệu Nhân Sự: bố trí bị xóa → popup dùng snapshot đã lưu cùng lượt cắt
const hrBackup = state.hrAssignments;
state.hrAssignments = [];
x2.renderXuong2CutCard();
x2.openX2CutDayModal('2026-09-10');
check('THẺ NGÀY (SNAPSHOT): bố trí Nhân Sự bị xóa → thẻ vẫn hiện người cắt đã lưu',
  document.getElementById('x2-cut-day-body').innerHTML.includes('Nguyễn Văn A'));
state.hrAssignments = hrBackup;
x2.renderXuong2CutCard();
x2.closeX2CutDayModal();
check('POPUP NGÀY: đóng popup chi tiết', !document.getElementById('modal-x2-cut-day').classList.contains('show'));

// ─── F. SỬA LƯỢT CẮT/CHỌN ───────────────────────────────────────
x2.openX2CutDayModal('2026-09-10');
x2.editXuong2Cut(rec.id);
check('POPUP NGÀY: bấm Sửa → tự đóng popup + vào chế độ sửa',
  !document.getElementById('modal-x2-cut-day').classList.contains('show') &&
  state.x2CutEditId === rec.id);
check('SỬA: vào chế độ sửa (x2CutEditId = id)', state.x2CutEditId === rec.id);
check('SỬA: banner "Đang sửa lượt cắt/chọn" hiện lên (thay tiêu đề form)',
  document.getElementById('x2-cut-edit-banner').style.display === '');
check('SỬA: ô KL ống luồng nạp lại 400', document.getElementById('x2-cut-ongluong').value === '400');
check('SỬA: ô chọn nguyên liệu trỏ về lô gốc', sel.value === 'mat-a');
document.getElementById('x2-cut-cayloai').value = '250';
x2.handleXuong2CutSubmit({ preventDefault(){} });
check('SỬA: cây loại cập nhật 250, ngọn/ống loại còn 250',
  rec.klCayLoai === 250 && rec.klNgonOngLoai === 250);
check('SỬA: sau lưu về lại chế độ ghi mới', state.x2CutEditId === null);

// ─── G. CHẶN DỮ LIỆU KHÔNG HỢP LỆ ──────────────────────────────
x2.editXuong2Cut(rec.id);
document.getElementById('x2-cut-cayloai').value = '2000'; // vượt KL đầu vào
x2.handleXuong2CutSubmit({ preventDefault(){} });
check('CHẶN: không lưu khi tổng khối lượng vượt KL đầu vào', rec.klCayLoai === 250);
x2.resetXuong2CutForm();
check('RESET: form về chế độ ghi mới + xóa các ô khối lượng + banner ẩn lại',
  state.x2CutEditId === null && document.getElementById('x2-cut-ongluong').value === '' &&
  document.getElementById('x2-cut-edit-banner').style.display === 'none');

// ─── H. XÓA LƯỢT CẮT/CHỌN (+ tombstone) ────────────────────────
x2.deleteXuong2Cut(rec.id);
check('XÓA: danh sách về rỗng', (state.xuong2CutRecords || []).length === 0);
check('XÓA: localStorage cũng rỗng', JSON.parse(localStorage.getItem(STORAGE_KEY_XUONG2_CUTS) || '[]').length === 0);
check('XÓA: đã ghi tombstone (xuong2CutRecords)', !!(state.deletedIds && state.deletedIds.xuong2CutRecords && state.deletedIds.xuong2CutRecords[rec.id]));
check('LỌC: xóa lượt cắt → lô "Luồng cây xô" hiện lại trong ô chọn', sel.innerHTML.includes('Luồng cây xô'));

// ─── I. LỊCH THÁNG: CHUYỂN THÁNG ───────────────────────────────
const beforeMonth = document.getElementById('x2-cut-month-label').textContent;
x2.shiftX2CutMonth(-1);
check('LỊCH: chuyển tháng trước → nhãn đổi + thông báo rỗng',
  document.getElementById('x2-cut-month-label').textContent !== beforeMonth &&
  document.getElementById('x2-cut-calendar').innerHTML.includes('x2-cut-cal-empty'));
check('LỊCH: số đếm theo tháng đang xem (tháng rỗng → "0 lượt · 0 ngày")',
  document.getElementById('x2-cut-table-count').textContent === '0 lượt · 0 ngày');
x2.shiftX2CutMonth(1);
check('LỊCH: quay lại tháng sau → nhãn trở về tháng ban đầu',
  document.getElementById('x2-cut-month-label').textContent === beforeMonth);

console.log(`\nKẾT QUẢ: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);