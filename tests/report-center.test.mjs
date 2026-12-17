// tests/report-center.test.mjs — TRUNG TÂM XUẤT EXCEL (17/10/2026)
//   • 1 modal dùng chung thay 6 modal cũ: Tab → Báo cáo → Bộ lọc → Xem Trước/Xuất
//   • Mọi báo cáo đi qua engine chuẩn hoá: ô SỐ = number, dòng TỔNG CỘNG,
//     AutoFilter trên vùng dữ liệu, ngày giờ theo GIỜ MÁY VN
// • 9 báo cáo Xưởng 1 (8 công đoạn + kế hoạch xuất nan) xuất ĐÚNG vùng dữ liệu
'use strict';

// ─── Stubs môi trường (giống export-stage.test.mjs) ────────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: {
      _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; }, remove() {},
    setAttribute() {}, getAttribute: () => null,
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,CANVASOK',
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    focus() {}, click() {}, animate() { return { cancel() {} }; }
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
  addEventListener() {}, removeEventListener() {}, escapeCSS: (s) => s
};
global.location = { href: 'http://localhost:8080/', origin: 'http://localhost:8080', pathname: '/', search: '', hash: '', reload() {} };
global.history = { replaceState() {}, pushState() {}, back() {}, state: null };
Object.defineProperty(global, 'navigator', { value: { onLine: true, userAgent: 'node-test', language: 'vi' }, configurable: true });
global.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {} });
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

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.error('FAIL ' + name); }
}

const fs = await import('node:fs');
const { state } = await import('../js/state.js');
const rc = await import('../js/report-center.js');
const specs = await import('../js/report-specs.js');
const x2 = await import('../js/xuong2.js');
const xlsx = await import('../js/export-xlsx.js');
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const evSrc = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const cssSrc = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

state.currentUser = { username: 'admin', role: 'admin', editTabs: ['kanban'], allowAdvanced: true };

// ─── XLSX ghép để bắt file ────────────────────────────────────────
let writtenFiles = [];
let lastSheetAoa = null, lastSheetName = '';
global.XLSX = {
  utils: {
    book_new: () => ({ sheets: [], SheetNames: [] }),
    aoa_to_sheet: (aoa) => ({ aoa }),
    book_append_sheet: (wb, ws, name) => {
      wb.sheets.push({ name, aoa: ws.aoa }); wb.SheetNames.push(name);
      lastSheetAoa = ws.aoa; lastSheetName = name;
    }
  },
  writeFile: (wb, filename) => { writtenFiles.push({ filename, wb }); },
  write: () => new ArrayBuffer(8)
};

// ─── A. DANH MỤC BÁO CÁO ─────────────────────────────────────────
check('A1. Có đủ 6 nhóm báo cáo (X2/X1/Kế Hoạch/Nguyên Liệu/QC/Nhân Sự)',
  specs.REPORT_GROUPS.length === 6 && specs.REPORT_GROUPS.map(g => g.id).join(',') === 'x2,x1,planning,materials,qc,hr');
check('A2. Danh mục báo cáo cập nhật sau gộp thẻ (48 báo cáo)',
  specs.REPORT_SPECS.length === 48);
check('A3. 16 báo cáo Xưởng 2 (gồm Xử lý lỗi + sự cố) + 9 báo cáo Xưởng 1',
  specs.reportsOfGroup('x2').length === 16 && specs.reportsOfGroup('x1').length === 9);
check('A4. Thẻ Xử lý lỗi có báo cáo riêng và hai alias cũ vẫn có vùng dữ liệu',
  specs.reportIdForCard('x2-xu-ly-loi-card') === 'xulyloi' &&
  Object.keys(x2.X2_CARD_EXPORT_SOURCE).some(cardId => cardId === 'x2-xu-ly-loi-card'));
check('A5. Thẻ Xưởng 1 trỏ ĐÚNG báo cáo X1 (không còn rơi về batch)',
  specs.reportIdForCard('x1-cat-ong-card') === 'x1catong' &&
  specs.reportIdForCard('x1-loc-thanh-card') === 'x1locthanh' &&
  specs.reportIdForCard('x1-kho-card') === 'x1locthanh' &&
  specs.reportIdForCard('x1-nan-plan-card') === 'x1nanplan' &&
  specs.reportById('x1nanplan').source === 'x1nanplan' &&
  specs.reportById('x1catong').source === 'x1catong');
check('A5a. Có báo cáo hr-evaluation trong nhóm Nhân sự (đúng builder/filters)',
  (() => {
    const sp = specs.reportById('hr-evaluation');
    return !!sp && sp.group === 'hr' && sp.builder === 'hr' &&
      sp.filters.includes('dept') && sp.filters.includes('month');
  })());
check('A5a2. Bộ lọc bộ phận của hr-evaluation ẩn Văn Phòng', (() => {
  rc.openReportCenter('hr-evaluation');
  const html = String(document.getElementById('report-center-filters').innerHTML);
  return html.includes('id="rc-f-dept"') && html.includes('id="rc-f-month"') &&
    !/value="Văn Phòng"/.test(html);
})());
check('A5b. Export kế hoạch nan bỏ TT La Mã và gom A+A1 thành một quy cách',
  (() => {
    state.x1NanPlans = [
      { id: 'rp-a', year: 2026, romanNo: 'I', productName: 'Thanh gom', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 80 } },
      { id: 'rp-a1', year: 2026, romanNo: 'II', productName: 'Thanh gom', material: 'Vầu', width: 11, length: 50, classification: 'A1', weeks: { '38': 20 } }
    ];
    const data = xlsx.buildX2ExportData('x1nanplan', { year: '2026', from: '', to: '' });
    const aoa = data && Array.isArray(data.aoa) ? data.aoa : [];
    const header = aoa.find(row => Array.isArray(row) && row.includes('Tên Sản Phẩm')) || [];
    const productRows = aoa.filter(row => Array.isArray(row) && row.includes('Thanh gom'));
    const ok = !header.includes('TT La Mã') &&
      header.includes('Tên Sản Phẩm') &&
      header.includes('Phân Loại') &&
      productRows.length === 1 &&
      productRows[0][6] === 'A / A1';
    state.x1NanPlans = [];
    return ok;
  })());

// ─── B. DỮ LIỆU MẪU + DỰNG BÁO CÁO ──────────────────────────────
state.materialRecords = [
  { id: 'm1', type: 'Luồng cây tươi', supplier: 'Nhà Tế', location: 'xuong-2', weight: 1000, date: '2026-10-05' }
];
state.xuong2CutRecords = [
  { id: 'c1', materialId: 'm1', date: '2026-10-05', inputWeight: 1000, klOngLuong: 450, klCuiDot: 50, klCayLoai: 20, note: '' }
];
state.xuong1CatOngRecords = [
  { id: 'x1a', materialId: 'm1', date: '2026-10-06', inputWeight: 500, klDat: 300, klLoai: 50, klMat: 20, klNgon: 30, note: '' }
];
state.batches = [
  { id: 'b1', code: 'L1', stage: 'kho', location: 'K1', quantity: 100, length: 1250, width: 18, thickness: 7, date: '2026-10-01', createdAt: '2026-10-01T01:00:00.000Z' }
];

rc.openReportCenter('cut');
check('B1. Mở Trung Tâm Xuất: modal hiện + tiêu đề đúng báo cáo',
  document.getElementById('modal-report-center').classList.contains('show') &&
  String(document.getElementById('report-center-subtitle').textContent).includes('Nhật ký Cắt'));
check('B2. Vẽ 6 tab nhóm + chip báo cáo của nhóm đang chọn',
  String(document.getElementById('report-center-tabs').innerHTML).includes('data-rc-group="x2"') &&
  String(document.getElementById('report-center-list').innerHTML).includes('data-rc-report="cut"'));
check('B3. Bộ lọc KỲ tự sinh (chọn kiểu kỳ + giá trị + nút ‹ ›)',
  String(document.getElementById('report-center-filters').innerHTML).includes('id="rc-f-period-mode"'));

rc.rcValues.periodMode = 'all';
rc.rcValues.periodKey = '';
const dCut = rc.buildReportData();
check('B4. Báo cáo Cắt Chọn: header hàng 5 (index 4) + 1 dòng dữ liệu (cột chính lên trước, có LOẠI ĐẦU VÀO + SỐ XE)',
  !!dCut && dCut.headerRow === 4 && dCut.aoa[4][0] === 'Stt' &&
  dCut.aoa[4][5] === 'KL Đầu Vào (kg)' && dCut.aoa[4][6] === 'KL Ống Đạt (kg)' &&
  dCut.aoa[4].includes('Loại Đầu Vào') && dCut.aoa[4].includes('Số Xe') &&
  dCut.aoa.length === 7);
check('B5. Ô SỐ là NUMBER THẬT (1000 kg vào + 450 kg ống đạt) — không còn chuỗi "1.000"',
  typeof dCut.aoa[5][5] === 'number' && dCut.aoa[5][5] === 1000 &&
  typeof dCut.aoa[5][6] === 'number' && dCut.aoa[5][6] === 450);
check('B6. Có dòng TỔNG CỘNG + tổng KL đầu vào = 1000',
  String(dCut.aoa[6][1]).includes('TỔNG CỘNG') && dCut.aoa[6][5] === 1000);
check('B7. AutoFilter chỉ trên VÙNG DỮ LIỆU, KHÔNG gồm dòng tổng (A5:T6)',
  dCut.autofilter === 'A5:T6');
check('B8. Có zCells định dạng số cho cột kg (2 chữ số thập phân)',
  Object.keys(dCut.zCells || {}).length > 0 && dCut.zCells['5,5'] === '#,##0.00');
check('B9. Ngày xuất dùng GIỜ MÁY (dd/mm/yyyy HH:mm), không phải UTC ISO',
  /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(String(dCut.aoa[1][0]).replace('Ngày xuất: ', '')));
// Dạng xuất TÓM TẮT (theo ngày + hiệu suất) — 2 khối công đoạn/ngày, Cắt Chọn có dòng phụ
const dCutSummary = xlsx.buildX2ExportData('cut', { variant: 'summary', from: '', to: '' });
const dCutDetail = xlsx.buildX2ExportData('cut', { variant: 'detail', from: '', to: '' });
const cutB2 = dCutSummary ? dCutSummary.aoa.findIndex(r => r && r[0] === 'Ngày') : -1;
check('B10. Dạng TÓM TẮT: tiêu đề + 2 khối có nhãn + dòng phụ Cắt/Chọn + tên file TomTat',
  !!dCutSummary && String(dCutSummary.aoa[0][0]).includes('(TÓM TẮT)') &&
  dCutSummary.aoa[4][0] === 'TỔNG HỢP CÔNG ĐOẠN' && dCutSummary.aoa[5][0] === 'Công đoạn' &&
  dCutSummary.aoa[8][0] === 'CHI TIẾT THEO NGÀY' && cutB2 === 9 &&
  dCutSummary.headerRow === cutB2 && dCutSummary.aoa[cutB2][6] === 'Công suất / Quy đổi' &&
  dCutSummary.autofilter === `A${cutB2 + 1}:I${dCutSummary.aoa.length}` &&
  String(dCutSummary.aoa[cutB2 + 2][0]).includes('Cắt') && String(dCutSummary.aoa[cutB2 + 3][0]).includes('Chọn') &&
  /Xuong2_cut_TomTat_.*\.xlsx/.test(dCutSummary.filename));
check('B10b. Tóm tắt Bullig gồm ĐỦ 2 công đoạn (Gia công + Chọn thanh)',
  (() => {
    const saved = state.xuong2BulligRecords;
    state.xuong2BulligRecords = [
      { id: 'bg1', date: '2026-10-05', kind: 'gc', quantity: 100, workHours: 4, workHoursHC: 4, workHoursTC: 0 },
      { id: 'bc1', date: '2026-10-05', kind: 'ct', qtyOk: 50, qtyErr: 10, workHours: 2, workHoursHC: 2, workHoursTC: 0 }
    ];
    const d = xlsx.buildX2ExportData('bullig', { variant: 'summary', from: '', to: '' });
    state.xuong2BulligRecords = saved;
    if (!d) return false;
    const b1 = d.aoa.findIndex(r => r && r[0] === 'Công đoạn');
    const b2 = d.aoa.findIndex(r => r && r[0] === 'Công đoạn' && r[1] === 'Ngày');
    return b1 > 0 && b2 > b1 &&
      String(d.aoa[b1 + 1][0]).includes('Gia công') && String(d.aoa[b1 + 2][0]).includes('Chọn thanh') &&
      d.aoa[b2].includes('Công suất / Quy đổi') &&
      d.aoa.slice(b2 + 1).some(r => String(r[0]).includes('Gia công')) &&
      d.aoa.slice(b2 + 1).some(r => String(r[0]).includes('Chọn thanh'));
  })());
check('B10c. Chỉ nguồn hỗ trợ tóm tắt mới có bộ lọc variant',
  specs.reportById('bullig').filters.includes('variant') &&
  !specs.reportById('epvan').filters.includes('variant') &&
  !specs.reportById('kho').filters.includes('variant') &&
  !specs.reportById('hotro').filters.includes('variant') &&
  !specs.reportById('phupham').filters.includes('variant') &&
  !specs.reportById('xulyloi').filters.includes('variant') &&
  !specs.reportById('x1phoisay').filters.includes('variant') &&
  !specs.reportById('x1nanplan').filters.includes('variant') &&
  xlsx.x2SummarySupported('bullig') && !xlsx.x2SummarySupported('kho'));
check('B11. Dạng CHI TIẾT giữ bảng từng lượt (khác dạng Tóm tắt)',
  !!dCutDetail && dCutDetail.aoa[4][0] === 'Stt' && dCutDetail !== dCutSummary);
// ─── C. XƯỞNG 1 KHÔNG CÒN XUẤT NHẦM LÔ NAN ─────────────────────
rc.openReportCenter('x1catong');
const dX1 = rc.buildReportData();
check('C1. Thẻ Cắt Ống xuất ĐÚNG dữ liệu Xưởng 1 (không phải Lô nan)',
  !!dX1 && String(dX1.aoa[0][0]).includes('XƯỞNG 1') && String(dX1.aoa[0][0]).includes('CẮT ỐNG') &&
  !String(dX1.aoa[0][0]).includes('LÔ NAN'));
check('C2. Cột đúng công đoạn Cắt Ống (KL Lô Đầu Vào · KL Đạt · KL Mắt · KL Ngọn)',
  dX1.aoa[4].join('|').includes('KL Đạt (kg)') && dX1.aoa[4].join('|').includes('KL Mắt (kg)') &&
  dX1.aoa[4].join('|').includes('KL Ngọn (kg)'));
check('C3. Số liệu X1 là number thật (KL lô đầu vào lấy từ Nguyên liệu = 1000)',
  typeof dX1.aoa[5][5] === 'number' && dX1.aoa[5][5] === 1000);

// Lượt Lọc Ống (công đoạn đuôi X1) — dùng spec chung X1_CHAIN_SPECS
state.xuong1LocOngRecords = [
  { id: 'lo1', bocId: '', date: '2026-10-07', qtyIn: 100, qtyOk: 80, qtyLoai: 20, srcType: 'Vầu/nứa', srcSupplier: 'Nhà Tế', note: '' }
];
rc.openReportCenter('x1locong');
const dX1Chain = rc.buildReportData();
check('C4. Báo cáo 5 công đoạn đuôi X1 dùng spec chung (có cột KL Vào/Đạt/Loại + Nguồn)',
  !!dX1Chain && dX1Chain.aoa[4].join('|').includes('KL Vào (kg)') &&
  dX1Chain.aoa[4].join('|').includes('KL Đạt (kg)'));

// ─── D. KỲ LỌC (Ngày/Tuần/Tháng/Năm) ───────────────────────────
check('D1. Tuần ISO: khóa dạng YYYY-Www + khoảng đúng 7 ngày',
  (function () {
    const k = rc.isoWeekKey('2026-10-17');
    const r = rc.periodRange('week', k);
    const days = (new Date(r.to) - new Date(r.from)) / 86400000;
    return /^2026-W\d{2}$/.test(k) && days === 6;
  })());
check('D2. Tháng 10/2026 = 01/10 → 31/10',
  JSON.stringify(rc.periodRange('month', '2026-10')) === JSON.stringify({ from: '2026-10-01', to: '2026-10-31' }));
check('D3. Năm 2026 = 01/01 → 31/12',
  JSON.stringify(rc.periodRange('year', '2026')) === JSON.stringify({ from: '2026-01-01', to: '2026-12-31' }));
check('D4. "Tất cả thời gian" = không lọc',
  rc.periodRange('all', '') .from === '' && rc.periodRange('all', '').to === '');

rc.openReportCenter('cut');
rc.rcValues.periodMode = 'month';
rc.rcValues.periodKey = '2026-11';
check('D5. Chọn tháng KHÔNG có dữ liệu → không dựng báo cáo (không tạo file rỗng)',
  rc.buildReportData() === null);
rc.rcValues.periodKey = '2026-10';
check('D6. Chọn đúng tháng có dữ liệu → dựng được báo cáo',
  !!rc.buildReportData());

// ─── E. XEM TRƯỚC / XUẤT FILE / XUẤT CẢ NHÓM ───────────────────
rc.openReportCenter('cut');
rc.rcValues.periodMode = 'all';
rc.openReportPreview();
check('E1. "Xem Trước" mở màn xem trước dùng chung + đóng modal xuất',
  document.getElementById('modal-export-preview').classList.contains('show') &&
  !document.getElementById('modal-report-center').classList.contains('show'));
check('E2. Bảng xem trước có <thead> cho hàng tiêu đề (in lặp trang)',
  String(document.getElementById('export-preview-table-box').innerHTML).includes('<thead>'));

writtenFiles = [];
rc.openReportCenter('cut');
rc.handleReportSubmit({ preventDefault() {} });
check('E3. Xuất file .xlsx đúng tên + sheet name KHÔNG chứa ký tự cấm',
  writtenFiles.length === 1 && /^Xuong2_cut_\d{4}-\d{2}-\d{2}\.xlsx$/.test(writtenFiles[0].filename) &&
  !/[\\/?*[\]:]/.test(lastSheetName));
check('E4. Xuất xong đóng Trung Tâm Xuất',
  !document.getElementById('modal-report-center').classList.contains('show'));

writtenFiles = [];
rc.openReportCenter('x1catong');
rc.exportReportGroup();
check('E5. "Xuất Cả Nhóm": 1 file nhiều sheet (chỉ báo cáo CÓ dữ liệu — X1: Cắt Ống + Lọc Ống)',
  writtenFiles.length === 1 && /^BaoCao_X1_\d{4}-\d{2}-\d{2}\.xlsx$/.test(writtenFiles[0].filename) &&
  writtenFiles[0].wb.SheetNames.length === 2 &&
  writtenFiles[0].wb.SheetNames.some(n => n.includes('Cắt Ống')) &&
  writtenFiles[0].wb.SheetNames.some(n => n.includes('Lọc Ống')));


// ─── F. CẤU TRÚC (index / events / sw / css / engine) ──────────
check('F1. index.html có modal Trung Tâm Xuất + ĐÃ XÓA 6 modal xuất cũ',
  idxHtml.includes('id="modal-report-center"') && idxHtml.includes('id="report-center-filters"') &&
  idxHtml.includes('id="btn-report-export"') && idxHtml.includes('id="btn-report-preview"') &&
  idxHtml.includes('id="btn-report-multi"') &&
  !idxHtml.includes('id="modal-custom-export"') && !idxHtml.includes('id="modal-export-planning"') &&
  !idxHtml.includes('id="modal-export-press"') && !idxHtml.includes('id="modal-export-materials"') &&
  !idxHtml.includes('id="modal-export-qc"') && !idxHtml.includes('id="modal-export-hr"'));
check('F2. Nút xuất ở từng tab vẫn còn (đổi ruột sang center, không đổi vị trí)',
  idxHtml.includes('id="btn-open-export-modal"') && idxHtml.includes('id="btn-export-x2"') &&
  idxHtml.includes('id="btn-open-export-planning"') && idxHtml.includes('id="btn-open-export-materials"') &&
  idxHtml.includes('id="btn-open-export-qc"') && idxHtml.includes('id="btn-open-export-hr"') &&
  idxHtml.includes('id="btn-preview-x2"'));
check('F3. events.js nối center: mở theo thẻ/tab + 4 nút + lọc',
  evSrc.includes("safeOn('btn-report-export'") && evSrc.includes("safeOn('btn-report-preview'") &&
  evSrc.includes("safeOn('btn-report-multi'") && evSrc.includes("openReportCenter(x2OpenCardExportSource())") &&
  evSrc.includes("openReportCenter('plan-items')") && evSrc.includes("openReportCenter('qc-export')") &&
  evSrc.includes("safeOn('report-center-filters',      'change', onReportFilterChange)"));
check('F4. sw.js: cache hợp lệ khớp APP_VERSION + nạp report-specs.js/report-center.js vào APP_SHELL', (() => {
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a && swSrc.includes("./js/report-specs.js") &&
    swSrc.includes("./js/report-center.js");
})());
check('F5. CSS có khối .rc-* + in lặp tiêu đề + JS ghi rõ giới hạn viền/màu',
  cssSrc.includes('.rc-card') && cssSrc.includes('.rc-filter-grid') &&
  cssSrc.includes('#export-preview-print-area thead { display: table-header-group; }') &&
  fs.readFileSync(new URL('../js/report-center.js', import.meta.url), 'utf8')
    .includes('KHÔNG ghi được viền/màu'));
// F5b. CSS KHÔNG ĐƯỢC LỒNG SAI trong @media: khối .rc-* phải ở CẤP CAO NHẤT.
// Lỗi thật 18/10/2026: thiếu "}" đóng @media (max-width: 639.98px) của khối
// .kho-warn-* ⇒ TOÀN BỘ .rc-* bị cuốn vào media query điện thoại → mở Trung Tâm
// Xuất trên máy tính thì modal KHÔNG có style (chip báo cáo dính thành 1 dòng chữ).
// → Test phải kiểm CẤU TRÚC NGOẶC, không chỉ "includes(.rc-card)".
function cssDepthOfNeedle(src, needle) {
  const lines = String(src).split(/\r?\n/);
  let depth = 0;
  for (const line of lines) {
    if (line.includes(needle)) return depth;
    depth += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
    if (depth < 0) return -999; // ngoặc đóng thừa
  }
  return -1; // không tìm thấy
}
const cssOpenBraces = (cssSrc.match(/{/g) || []).length;
const cssCloseBraces = (cssSrc.match(/}/g) || []).length;
check('F5b. CSS .rc-* ở CẤP CAO NHẤT (không lồng trong @media) + ngoặc cân bằng',
  cssDepthOfNeedle(cssSrc, '.rc-card {') === 0 &&
  cssDepthOfNeedle(cssSrc, '.rc-list {') === 0 &&
  cssDepthOfNeedle(cssSrc, '.rc-filter-grid {') === 0 &&
  cssOpenBraces === cssCloseBraces);
check('F6. Engine ghi AutoFilter + chuẩn hoá tên sheet (Excel không cho \\ / ? * [ ] :)',
  (function () {
    const src = fs.readFileSync(new URL('../js/export-xlsx.js', import.meta.url), 'utf8');
    return src.includes("ws['!autofilter'] = { ref: d.autofilter }") &&
      src.includes("String(d.sheetName || 'Sheet').replace(/[\\\\/?*[\\]:]/g, ' ')");
  })());

// Báo cáo tab Kế Hoạch (Định Mức NVL) dựng được từ state
state.materialRates = [{
  id: 'rate-1', product: '1200x382x12', nanUse: 'Ván', unit: 'Tấm',
  productCode: 'SP1', fullName: 'Ván 1200x382x12', pressType: 'Ép nóng',
  nan1: '1250x18x7', nan1Qty: 1 / 6, nan2: '', nan2Qty: 0, nan3: '', nan3Qty: 0,
  glue: 1.2, additive: 0.3, efficiency: 70
}];
rc.openReportCenter('plan-rates');
const dRates = rc.buildReportData();
check('F7. Báo cáo Định Mức NVL: đủ cột + cỡ sản phẩm KHÔNG còn tiền tố "Ván"',
  !!dRates && dRates.aoa[4].join('|').includes('Sử Dụng Nan') &&
  dRates.aoa[4].join('|').includes('Số Lượng Nan 1') &&
  dRates.aoa[5][1] === '1200x382x12' && dRates.aoa[5][2] === 'Ván');

// Báo cáo Tổng Hợp Công: ngày công nhưng chưa có giờ → hiển thị "—" + nguồn giờ
state.hrEmployees = [{ id: 'e1', code: 'NV01', name: 'Nguyễn Văn A', department: 'Xưởng 2', status: 'active', skills: [] }];
state.hrPositions = [{ id: 'p1', name: 'Cắt chọn', department: 'Xưởng 2' }];
state.hrShifts = []; state.hrWorkCalendar = {};
state.hrAssignments = []; state.hrCheckins = [];
state.hrOvertimes = [{ id: 'ot-none', employeeId: 'e1', date: '2026-10-05', start: '17:30', end: '19:30', plannedMin: 120, status: 'approved' }];
state.hrAttendance = [{ employeeId: 'e1', date: '2026-10-05', status: 'work' }];
state.hrLeaves = []; state.hrCiAcks = []; state.hrPayRows = []; state.hrPayLocks = [];
rc.openReportCenter('hr-pay-summary');
rc.rcValues.periodMode = 'month';
rc.rcValues.periodKey = '2026-10';
const dPaySum = rc.buildReportData();
check('G1. Tổng Hợp Công: có cột Nguồn Giờ; thiếu giờ hiển thị "—" thay vì 0', (() => {
  if (!dPaySum) return false;
  const hd = dPaySum.aoa[4];
  const row = dPaySum.aoa[5];
  const iSrc = hd.indexOf('Nguồn Giờ'), iHc = hd.indexOf('Giờ HC (h)'), iTc = hd.indexOf('Giờ TC (h)');
  const iOt = hd.indexOf('TC Ghi Nhận (h)'), iRej = hd.indexOf('TC Hủy (h)');
  return iSrc > 0 && row[iSrc] === 'Chưa có giờ · thiếu 1 ngày' &&
    row[iHc] === '—' && row[iTc] === '—' && row[iOt] === '—' && row[iRej] === '—';
})());

// G2. Bản chốt cũ trước v584: totals thiếu missingDays nhưng days>0 + hc=tc=0 → vẫn hiển thị "—"
state.hrPayLocks = [{
  id: 'paylock-2026-10', month: '2026-10', status: 'da_chot', appVersion: 'v583',
  rows: [{ employeeId: 'e1', employeeName: 'Nguyễn Văn A', empCode: 'NV01', dept: 'Xưởng 2', date: '2026-10-05',
    hc: 0, tc: 0, otAcceptedMin: 0, otRejectedMin: 0 }],
  totals: [{ employeeId: 'e1', employeeName: 'Nguyễn Văn A', empCode: 'NV01', dept: 'Xưởng 2',
    days: 1, hcMin: 0, tcMin: 0, otMin: 0, otRejectedMin: 0 }]
}];
const dPayLegacy = rc.buildReportData();
check('G2. Bản chốt cũ thiếu missingDays: days>0 + hc=tc=0 vẫn hiển thị "—"', (() => {
  if (!dPayLegacy) return false;
  const hd = dPayLegacy.aoa[4], row = dPayLegacy.aoa[5];
  const iHc = hd.indexOf('Giờ HC (h)'), iTc = hd.indexOf('Giờ TC (h)');
  return row[iHc] === '—' && row[iTc] === '—';
})());

// G3. hr-evaluation: dept lưu từ báo cáo khác ('Văn Phòng') → gán lại 'all'
rc.openReportCenter('hr-evaluation');
rc.rcValues.dept = 'Văn Phòng';
rc.renderReportCenter();
const deptAfterOffice = rc.rcValues.dept;
const evalFilterHtml = document.getElementById('report-center-filters').innerHTML;
check('G3. hr-evaluation: dept "Văn Phòng" không hợp lệ → trả về "all"',
  deptAfterOffice === 'all' && !/value="Văn Phòng"/.test(evalFilterHtml));
rc.rcValues.dept = 'Xưởng 2';
rc.renderReportCenter();
check('G3b. hr-evaluation: dept hợp lệ được giữ nguyên', rc.rcValues.dept === 'Xưởng 2');

// G4. Tổng Hợp Công: trộn plan + ngày thiếu giờ → "Hỗn hợp · thiếu 1 ngày"
state.hrPayLocks = [];
state.hrAssignments = [{ id: 'a1', employeeId: 'e1', date: '2026-10-05', department: 'Xưởng 2', positionId: 'p1', shiftIdx: 0, start: '07:00', end: '' }];
state.hrCheckins = [];
state.hrAttendance = [
  { employeeId: 'e1', date: '2026-10-05', status: 'work' },
  { employeeId: 'e1', date: '2026-10-06', status: 'work' }
];
state.hrOvertimes = [{ id: 'ot-g4', employeeId: 'e1', date: '2026-10-06', start: '17:30', end: '19:30', plannedMin: 120, status: 'approved' }];
rc.openReportCenter('hr-pay-summary');
rc.rcValues.periodMode = 'month';
rc.rcValues.periodKey = '2026-10';
const dPayMixed = rc.buildReportData();
check('G4. Tổng Hợp Công: trộn nguồn + thiếu ngày → "Hỗn hợp · thiếu 1 ngày"', (() => {
  if (!dPayMixed) return false;
  const hd = dPayMixed.aoa[4], row = dPayMixed.aoa[5];
  const iSrc = hd.indexOf('Nguồn Giờ');
  return row[iSrc] === 'Hỗn hợp · thiếu 1 ngày';
})());

console.log(`\n=== TRUNG TÂM XUẤT EXCEL: ${passed} PASS / ${failed} FAIL ===`);
process.exit(failed ? 1 : 0);

