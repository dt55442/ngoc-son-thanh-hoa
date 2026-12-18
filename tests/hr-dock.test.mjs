// tests/hr-dock.test.mjs — DOCK NGANG GIỮA DƯỚI TAB NHÂN SỰ (Đợt 3, 18/12/2026)
// Cấp 1: nút HOME ở giữa dưới (bottom-mid) mở dock → 4 nhóm dàn NGANG thành
// thanh phía trên Home (Hồ sơ & Vị trí · Chấm công · Nghỉ & Tăng ca ·
// Lương) → panel trượt LÊN trên thanh nhóm liệt kê các bảng/chức năng con.
// Bảng bố trí vị trí là nội dung MẶC ĐỊNH của tab.
'use strict';
import fs from 'node:fs';

// ─── Stubs môi trường (giống tests/hr-cards.test.mjs) ─────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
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

// ─── KHUNG CHẠY TEST ──────────────────────────────────────────────
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.error('FAIL ' + name); }
}

const { state } = await import('../js/state.js');
const hr = await import('../js/hr.js');

state.currentUser = { username: 'admin', role: 'admin', editTabs: ['hr'], allowAdvanced: true };
state.hrAttDate = '2024-06-05';
state.hrAttMonth = '2024-06';
state.hrEmployees = [
  { id: 'empA', code: 'NV001', name: 'Nguyễn Văn A', department: 'Xưởng 1', status: 'active', skills: [], joinDate: '' },
  { id: 'empB', code: 'NV002', name: 'Trần Thị B',   department: 'Xưởng 2', status: 'active', skills: [] },
  { id: 'empC', code: 'NV003', name: 'Lê Văn C',     department: 'Lò Hơi',  status: 'quit',   skills: [] }
];
state.hrPositions = [{ id: 'pos1', name: 'Ép ván', department: 'Xưởng 1', note: '' }];
state.hrAttendance = [];
state.hrCheckins = [];
state.hrLeaves = [
  { id: 'leave-1', employeeId: 'empA', type: 'Nghỉ phép', from: '2024-07-10', to: '2024-07-10', days: 1, status: 'approved' },
  { id: 'leave-2', employeeId: 'empB', type: 'Nghỉ phép', from: '2024-08-01', to: '2024-08-01', days: 1, status: 'pending' }
];
state.hrOvertimes = [];
state.hrRecruitment = [{ id: 'rec1', department: 'Xưởng 1', position: 'Ép ván', needQty: 3, hiredQty: 1, status: 'open' }];
state.hrPositionNeeds = [];

// ─── A. MÁY TRẠNG THÁI 3 CẤP ─────────────────────────────────────
check('A1. Ban đầu dock ĐÓNG (cấp 0, không nhóm)', hr.hrDockState().level === 0 && hr.hrDockState().group === '');
check('A2. hrDockToggle mở CẤP 2 (chọn nhóm)', hr.hrDockToggle() === 1 && hr.hrDockState().level === 1);
check('A3. data-level = "1" + aria-expanded = "true"',
  document.getElementById('hr-dock').getAttribute('data-level') === '1'
  && document.getElementById('hr-dock-home').getAttribute('aria-expanded') === 'true');
check('A3b. cấp 1: khối nhóm HIỆN, panel ẨN',
  document.getElementById('hr-dock-groups').hidden === false
  && document.getElementById('hr-dock-panel').hidden === true);
check('A4. hrDockToggle lần 2 đóng dock', hr.hrDockToggle() === 0 && hr.hrDockState().level === 0);
check('A4b. đóng -> data-level = "0" + aria-expanded = "false"',
  document.getElementById('hr-dock').getAttribute('data-level') === '0'
  && document.getElementById('hr-dock-home').getAttribute('aria-expanded') === 'false');

check('A5. mở nhóm hợp lệ -> CẤP 2 đúng nhóm', hr.hrDockOpenGroup('chamcong') === true
  && hr.hrDockState().level === 2 && hr.hrDockState().group === 'chamcong');
check('A6. cấp 2: panel HIỆN, khối nhóm ẨN',
  document.getElementById('hr-dock-panel').hidden === false
  && document.getElementById('hr-dock-groups').hidden === true);
check('A7. tiêu đề panel = tên nhóm', document.getElementById('hr-dock-title').textContent === 'Chấm công');
check('A8. nhóm KHÔNG hợp lệ -> false + giữ nguyên trạng thái',
  hr.hrDockOpenGroup('khong-co') === false && hr.hrDockState().group === 'chamcong');
hr.hrDockBack();
check('A9. hrDockBack quay lại CẤP 2', hr.hrDockState().level === 1 && hr.hrDockState().group === '');
hr.hrDockClose();
check('A10. hrDockClose về CẤP 1 (đóng hẳn)', hr.hrDockState().level === 0);

// ─── B. RENDER TAB + BADGE NHÓM ──────────────────────────────────
let threw = false, errMsg = '';
try { hr.renderHrView(); } catch (e) { threw = true; errMsg = String((e && e.message) || e); }
check('B1. renderHrView chạy không lỗi khi có dock', !threw);
if (threw) console.log('   lỗi:', errMsg);
check('B2. vẫn cập nhật count thẻ Nhân Viên', document.getElementById('hr-mini-count-emp').textContent === '2/3 NV');
check('B3. badge Hồ sơ = số NV đang làm', document.getElementById('hr-dock-badge-hoso').textContent === '2 NV');
check('B4. badge Nghỉ & Tăng ca = số đơn chờ duyệt', document.getElementById('hr-dock-badge-nghitangca').textContent === '1 chờ');
check('B5. panel có badge chờ duyệt', document.getElementById('hr-dock-pending').textContent.includes('1 chờ duyệt'));
check('B6. badge có class is-on khi có số', document.getElementById('hr-dock-badge-hoso').classList.contains('is-on'));
check('B7. hrDockRender gọi lặp không lỗi',
  (() => { try { hr.hrDockRender(); hr.hrDockRender(); return true; } catch (e) { return false; } })());

// ─── C. CẤU TRÚC index.html ──────────────────────────────────────
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const idxDock = idx.slice(idx.indexOf('id="hr-dock"'), idx.indexOf('id="hr-detail-overlay"'));

check('C1. đủ id dock / Home / nhóm / panel / tiêu đề / nút / badge',
  ['hr-dock', 'hr-dock-home', 'hr-dock-groups', 'hr-dock-panel', 'hr-dock-back', 'hr-dock-close',
    'hr-dock-title', 'hr-dock-pending', 'hr-dock-badge-hoso',
    'hr-dock-badge-chamcong', 'hr-dock-badge-nghitangca',
    'hr-dock-badge-luong'].every(id => idx.includes(`id="${id}"`))
  && !idx.includes('hr-dock-badge-botri'));
check('C1b. mặc định data-level="0": khối nhóm + panel ẩn (chỉ hiện nút Home)',
  /id="hr-dock"[^>]*data-level="0"/.test(idx)
  && /id="hr-dock-groups"[^>]*hidden/.test(idx)
  && /id="hr-dock-panel"[^>]*hidden/.test(idx));
const groupOrder = (idxDock.match(/data-hr-group="([a-z]+)"/g) || []).map(x => x.split('"')[1]);
check('C2. đúng 4 nhóm (bỏ Tổng quan + Bố trí) + đúng thứ tự Hồ sơ & Vị trí → Chấm công → Nghỉ & Tăng ca → Lương',
  groupOrder.length === 4 && groupOrder.join(',') === 'hoso,chamcong,nghitangca,luong');
check('C3. đúng 4 khối thẻ theo nhóm (không còn khối tongquan/botri)',
  (idxDock.match(/data-hr-group-panel="/g) || []).length === 4
  && !idxDock.includes('data-hr-group-panel="botri"')
  && !idxDock.includes('data-hr-group-panel="tongquan"'));

const CARD_IDS = ['hr-emp-card', 'hr-pos-card', 'hr-att-card', 'hr-pay-card', 'hr-ci-card', 'hr-leave-card',
  'hr-ot-card', 'hr-stats-card', 'hr-att-stats-card', 'hr-worker-eval-card', 'hr-recruit-card', 'hr-posneed-card'];
const cardIds = (idxDock.match(/data-hr-card="([a-z-]+)"/g) || []).map(x => x.split('"')[1]);
check('C4. đủ 12 thẻ mini + đúng data-hr-card',
  cardIds.length === 12 && CARD_IDS.every(id => cardIds.includes(id)));

claimOk:
{
  const b = idxDock.indexOf('data-hr-group-panel="hoso"');
  const d = idxDock.indexOf('data-hr-group-panel="chamcong"');
  const e = idxDock.indexOf('data-hr-group-panel="nghitangca"');
  const f = idxDock.indexOf('data-hr-group-panel="luong"');
  const g = idxDock.indexOf('id="hr-dock-home"');
  const sec = (s, t) => idxDock.slice(s, t);
  check('C5. thẻ nằm ĐÚNG nhóm',
    sec(b, d).includes('data-hr-card="hr-emp-card"') && sec(b, d).includes('data-hr-card="hr-pos-card"')
    && sec(b, d).includes('data-hr-card="hr-posneed-card"') && sec(b, d).includes('data-hr-card="hr-recruit-card"')
    && sec(b, d).includes('data-hr-card="hr-worker-eval-card"') && !sec(b, d).includes('data-hr-card="hr-att-card"')
    && sec(d, e).includes('data-hr-card="hr-att-card"') && sec(d, e).includes('data-hr-card="hr-ci-card"')
    && sec(d, e).includes('data-hr-card="hr-att-stats-card"')
    && sec(e, f).includes('data-hr-card="hr-leave-card"') && sec(e, f).includes('data-hr-card="hr-ot-card"')
    && sec(e, f).includes('data-hr-card="hr-stats-card"')
    && sec(f, g).includes('data-hr-card="hr-pay-card"'));
}
check('C6. #hr-cards-grid nằm TRONG #hr-dock-panel',
  idxDock.indexOf('id="hr-cards-grid"') > idxDock.indexOf('id="hr-dock-panel"')
  && idxDock.indexOf('id="hr-cards-grid"') < idxDock.indexOf('id="hr-dock-home"'));
check('C6b. nút Home nằm SAU nhóm + panel trong #hr-dock (giữa dưới)',
  idxDock.indexOf('id="hr-dock-home"') > idxDock.indexOf('id="hr-dock-groups"')
  && idxDock.indexOf('id="hr-dock-home"') > idxDock.indexOf('id="hr-dock-panel"'));
check('C7. Bảng bố trí vẫn là nội dung MẶC ĐỊNH (ngoài dock, không bị ẩn)',
  idx.indexOf('id="hr-board-card"') > 0 && idx.indexOf('id="hr-board-card"') < idx.indexOf('id="hr-dock"')
  && !/id="hr-board-card"[^>]*hr-card-hidden/.test(idx) && !/hr-card-hidden[^>]*id="hr-board-card"/.test(idx));
check('C8. bỏ nhãn cụm cũ (hr-cards-cluster) + launcher cũ không còn thẻ',
  !idx.includes('hr-cards-cluster')
  && idx.indexOf('id="hr-cards-grid"') > idx.indexOf('id="hr-dock-panel"'));
check('C9. thanh tiêu đề gọn có Mở Bảng + Xuất Excel + Lịch Sử',
  idx.includes('id="btn-hr-dock-open"') && idx.includes('id="btn-open-export-hr"')
  && idx.includes('id="btn-history-hr"') && idx.includes('hr-cards-overview hr-hero'));

// ─── D. CSS ─────────────────────────────────────────────────────
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
check('D1. dock neo GIỮA DƯỚI màn hình (left 50% + translateX -50%, không neo phải), z-index 11500 (trên mọi modal overlay, dưới header/rail)',
  /\.hr-dock\s*\{[\s\S]{0,400}?position:\s*fixed;[\s\S]{0,200}?left:\s*50%;[\s\S]{0,200}?bottom:\s*16px;[\s\S]{0,200}?z-index:\s*11500;[\s\S]{0,200}?transform:\s*translateX\(-50%\);/.test(css)
  && !/\.hr-dock\s*\{[\s\S]{0,400}?right:\s*14px;/.test(css)
  && !/\.hr-dock\s*\{[\s\S]{0,300}?top:\s*50%;/.test(css));
check('D1b. z-index: Home (11500) trên overlay (10000/10060) nhưng dưới header/rail (12000)',
  /\.hr-dock\s*\{[\s\S]{0,400}?z-index:\s*11500;/.test(css)
  && /\.app-header\s*\{[\s\S]{0,200}?z-index:\s*12000;/.test(css)
  && /\.main-nav\s*\{[\s\S]{0,120}?z-index:\s*12000;/.test(css));
check('D1c. vùng popup dưới header + trái rail (CSS variables) — overlay không phủ header/rail',
  /\.modal-overlay,\s*\n\.hr-lcal-modal-overlay,[\s\S]{0,400}?top:\s*var\(--app-header-h\)\s*!important;[\s\S]{0,200}?right:\s*var\(--app-rail-w\);/.test(css));
check('D1d. CSS ẩn nhóm/panel theo data-level (mặc định 0 chỉ còn nút Home)',
  /\.hr-dock\[data-level="0"\]\s*\.hr-dock-groups,\s*\n\.hr-dock\[data-level="0"\]\s*\.hr-dock-panel/.test(css));
check('D2. nút Home tròn + gradient xanh tre',
  /\.hr-dock-home\s*\{[\s\S]{0,400}?border-radius:\s*50%;/.test(css) && css.includes('linear-gradient(135deg, #2e7d32, #15803d)'));
check('D3. thanh nhóm DÀN NGANG (flex row) + viền tre dưới 1px',
  /\.hr-dock-groups\s*\{[\s\S]{0,600}?flex-direction:\s*row;[\s\S]{0,600}?border-bottom:\s*1px solid #a5cf95;/.test(css));
check('D3b. nút Home nằm DƯỚI thanh nhóm (order 3, không margin-top auto)',
  /\.hr-dock-home\s*\{\s*order:\s*3;\s*margin-top:\s*0;\s*\}/.test(css));
check('D4. panel trượt LÊN trên thanh nhóm (relative, không absolute) + thẻ viền mảnh sạch',
  /\.hr-dock-panel\s*\{[\s\S]{0,300}?position:\s*relative;/.test(css)
  && !/\.hr-dock-panel\s*\{[\s\S]{0,300}?position:\s*absolute;/.test(css)
  && /\.hr-dock-panel\s*\{[\s\S]{0,400}?border-top:\s*2px solid/.test(css)
  && /#hr-dock \.hr-mini-card\s*\{[\s\S]{0,400}?border-left:\s*4px solid/.test(css)
  && !/border-image:\s*var\(--khung-tre-svg\)/.test(css));
check('D5. tab Nhân Sự có padding-bottom chừa chỗ cho dock',
  /#hr-view\s*\{\s*padding-bottom:\s*128px;\s*\}/.test(css));
check('D6. điện thoại: vẫn neo GIỮA, dàn ngang, nằm trên thanh nav dưới',
  /@media \(max-width: 959\.98px\)\s*\{[\s\S]{0,400}?\.hr-dock\s*\{\s*left:\s*50%;\s*bottom:\s*calc\(72px \+ env\(safe-area-inset-bottom, 0px\)\);/.test(css));
check('D7. tôn trọng giảm hiệu ứng',
  css.includes('body[data-fx="low"] .hr-dock-ping') && css.includes('@media (prefers-reduced-motion: reduce)'));

// ─── E. WIRING + PHIÊN BẢN ──────────────────────────────────────
const evSrc = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const mainSrc = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
check('E1. events nối Home / Mở Bảng / Nhóm / Back / Close',
  evSrc.includes("safeOn('hr-dock-home'") && evSrc.includes("safeOn('btn-hr-dock-open'")
  && evSrc.includes("safeOn('hr-dock-back'") && evSrc.includes("safeOn('hr-dock-close'")
  && evSrc.includes("closest('[data-hr-group]')"));
check('E2. events có Esc đóng dock (ưu tiên đóng pop-up chi tiết)',
  /hrDockState\(\)\.level === 0[\s\S]{0,400}?hrDockClose\(\)/.test(evSrc));
check('E3. rời tab Nhân Sự tự đóng dock (main.js)',
  mainSrc.includes('hrDockClose') && /closeViewScopedModals[\s\S]{0,900}?hrDockClose/.test(mainSrc));
check('E3b. chọn thẻ chức năng (data-hr-card) → tự đóng dock về Home rồi mới mở thẻ',
  /\.hr-mini-card'\)\.forEach[\s\S]{0,300}?hrDockClose\(\);[\s\S]{0,120}?hrOpenCard\(/.test(evSrc));
check('E4. sw.js cache hợp lệ và khớp APP_VERSION', (() => {
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());

console.log(`\nHR-DOCK: ${pass} PASS, ${fail} FAIL`);
if (fail > 0) process.exit(1);

