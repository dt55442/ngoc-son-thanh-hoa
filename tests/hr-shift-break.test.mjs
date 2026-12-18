// tests/hr-shift-break.test.mjs — GIỜ NGHỈ CỦA CA (chế độ "Làm ca") + LỖI GIỜ ĐÃ SỬA
// Quy tắc chốt với người dùng 16/10/2026 (phương án B — xem .clinerules quy tắc 58/59):
//  • Cài Đặt Ca có ô "Nghỉ (giờ)" cho TỪNG CA (chỉ chế độ Làm ca).
//  • Giờ nghỉ bị TRỪ VÀO CUỐI CA: giờ làm hiệu dụng = [vào → ra − nghỉ].
//  • Phần nghỉ KHÔNG tính vào HC lẫn TC (giống nghỉ trưa hành chính).
//  • GIỜ RA TRỐNG = làm đến HẾT CA (bỏ hẳn hack "+ 480" từng khiến ca đêm = 8h).
//  • HÀNH CHÍNH giữ nguyên 100% (07:00–17:30 → 9h HC; làm đến 19:00 → 9h HC + 1h30 TC).
'use strict';

// ─── Stubs môi trường (giống hr-board.test.mjs) ─────────────────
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
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop(){} }), drawImage(){} }),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    reset(){}, focus(){}, click(){}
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
  addEventListener(){}, removeEventListener(){}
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
global.Chart = class { constructor(ctx, cfg) { this.ctx = ctx; this.config = cfg; } update(){} resize(){} destroy(){} };
Chart.register = () => {};

const fs = await import('fs');
let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log('PASS — ' + name); } else { fail++; console.log('FAIL — ' + name); } }

const { state } = await import('../js/state.js');
const hr = await import('../js/hr.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.hrWorkCalendar = {};
state.hrShifts = [];
state.hrAssignments = [];
state.hrEmployees = []; state.hrPositions = [];

const H = (dept, s, e, idx, date) => hr.hrSplitHoursHC(dept, s, e, idx, date);
const eq = (r, hc, tc) => r.hc === hc && r.tc === tc;
const CA12 = { id: 'Xưởng 2', type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '19:00', brk: 1.5 },
  { name: 'Ca đêm',  start: '19:00', end: '07:00', brk: 1 }
] };
const CA_CU = { id: 'Xưởng 2', type: 'lamca', shifts: [   // cấu hình CŨ: chưa khai nghỉ
  { name: 'Ca ngày', start: '07:00', end: '19:00' },
  { name: 'Ca đêm',  start: '19:00', end: '07:00' }
] };


// ═══ A. HÀNH CHÍNH KHÔNG ĐỔI (hồi quy) ═══════════════════════════════════
check('A1: HC 07:00 → hết ca = 9h HC (nghỉ trưa tự loại)', eq(H('Xưởng 2', '07:00', '', 0), 540, 0));
check('A2: HC 07:00–17:30 = 9h HC', eq(H('Xưởng 2', '07:00', '17:30', 0), 540, 0));
check('A3: HC 07:00–19:00 = 9h HC + 1h30 TC (làm thêm)', eq(H('Xưởng 2', '07:00', '19:00', 0), 540, 90));
check('A4: HC 12:00–12:30 (đúng nghỉ trưa) = 0 HC · 0 TC', eq(H('Xưởng 2', '12:00', '12:30', 0), 0, 0));
check('A5: HC 08:00–11:30 = 3h30 HC', eq(H('Xưởng 2', '08:00', '11:30', 0), 210, 0));

// ═══ B. LÀM CA 12H — NGHỈ TRỪ VÀO CUỐI CA ════════════════════════════════
state.hrShifts = [CA12];
check('B1: Ca ngày 07:00 → hết ca = 10h30 HC (12h − 1h30 nghỉ) · 0 TC',
  eq(H('Xưởng 2', '07:00', '', 0), 630, 0));
check('B2: Ca ngày 07:00–19:00 = 10h30 HC · 0 TC (KHÔNG còn 12h)', eq(H('Xưởng 2', '07:00', '19:00', 0), 630, 0));
check('B3: Ca ngày làm thêm 07:00–20:30 = 10h30 HC + 1h30 TC', eq(H('Xưởng 2', '07:00', '20:30', 0), 630, 90));
check('B4: Ca ngày vào trễ 09:00–19:00 = 8h30 HC · 0 TC', eq(H('Xưởng 2', '09:00', '19:00', 0), 510, 0));
check('B5: Ca đêm 19:00 → hết ca = 11h TC · nightMin 11h (12h − 1h nghỉ) — KHÔNG còn 8h',
  eq(H('Xưởng 2', '19:00', '', 1), 0, 660) && H('Xưởng 2', '19:00', '', 1).nightMin === 660);
check('B6: Ca đêm 19:00–07:00 (vắt qua nửa đêm) = 11h TC · nightMin 11h',
  eq(H('Xưởng 2', '19:00', '07:00', 1), 0, 660) && H('Xưởng 2', '19:00', '07:00', 1).nightMin === 660);
check('B7: Ca đêm làm thêm 19:00–08:00 = 12h TC · nightMin 11h (1h ngoài khung ca là TC ngày)',
  eq(H('Xưởng 2', '19:00', '08:00', 1), 0, 720) && H('Xưởng 2', '19:00', '08:00', 1).nightMin === 660);
check('B8: Ca đêm ra sớm 19:00–23:00 = 4h TC · nightMin 4h (chưa tới giờ nghỉ)',
  eq(H('Xưởng 2', '19:00', '23:00', 1), 0, 240) && H('Xưởng 2', '19:00', '23:00', 1).nightMin === 240);
check('B9: ca đêm ra 01:00 (đã lẹm 30\' vào giờ nghỉ giữa ca 00:30–01:30) = 5h30 TC · nightMin 5h30',
  eq(H('Xưởng 2', '19:00', '01:00', 1), 0, 330) && H('Xưởng 2', '19:00', '01:00', 1).nightMin === 330);
check('B9b: ca đêm ra 00:30 (hết phần làm TRƯỚC giờ nghỉ) = 5h30 TC · nightMin 5h30',
  eq(H('Xưởng 2', '19:00', '00:30', 1), 0, 330) && H('Xưởng 2', '19:00', '00:30', 1).nightMin === 330);
check('B9c: ca NGÀY 19:00–07:00 (không phải ca đêm) giữ nguyên HC/TC và nightMin 0',
  (() => { const r = H('Xưởng 2', '19:00', '07:00', 0); return r.nightMin === 0 && r.hc + r.tc > 0; })());

// ═══ C. CA 10 GIỜ → NGHỈ 1H = 9H (đúng ví dụ người dùng) ═════════════════
state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '17:00', brk: 1 },
  { name: 'Ca đêm',  start: '19:00', end: '05:00', brk: 1 }
] }];
check('C1: Ca 10h 07:00 → hết ca = 9h HC (10h − 1h nghỉ) · 0 TC', eq(H('Xưởng 2', '07:00', '', 0), 540, 0));
check('C2: Ca 10h để TRỐNG giờ ra (ca đêm 19:00) = 9h TC · nightMin 9h — không còn đoán 8h',
  eq(H('Xưởng 2', '19:00', '', 1), 0, 540) && H('Xưởng 2', '19:00', '', 1).nightMin === 540);

// ═══ D. NGHỈ = 0 → KHÔNG TRỪ (người dùng chủ động tắt) ═══════════════════
state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '19:00', brk: 0 }
] }];
check('D1: Ca ngày khai nghỉ 0 → làm đủ ca = 12h HC · 0 TC', eq(H('Xưởng 2', '07:00', '19:00', 0), 720, 0));

// ═══ E. MIGRATE CẤU HÌNH CŨ (chưa có ô nghỉ) ══════════════════════════════
check('E1: ca 1 chưa khai nghỉ → mặc định 1h30', hr.hrShiftBrkH(CA_CU, 0) === 1.5);
check('E2: ca 2 chưa khai nghỉ → mặc định 1h', hr.hrShiftBrkH(CA_CU, 1) === 1);
check('E3: Hành chính luôn 0 (nghỉ trưa tự loại giữa 2 buổi)',
  hr.hrShiftBrkH({ type: 'hanhchinh', shifts: [{ name: 'Sáng', start: '07:00', end: '11:30' }] }, 0) === 0);
check('E4: nghỉ khai bằng CHUỖI "2" vẫn đọc đúng (form trả string)', hr.hrShiftBrkH({ type: 'lamca', shifts: [{ brk: '2' }] }, 0) === 2);
check('E5: nghỉ để TRỐNG "" → rơi về mặc định', hr.hrShiftBrkH({ type: 'lamca', shifts: [{ brk: '' }] }, 0) === 1.5);
state.hrShifts = [CA_CU];
check('E6: cấu hình CŨ → áp mặc định (Ca ngày 10h30 HC · Ca đêm 11h TC/nightMin)',
  eq(H('Xưởng 2', '07:00', '19:00', 0), 630, 0) && eq(H('Xưởng 2', '19:00', '07:00', 1), 0, 660) && H('Xưởng 2', '19:00', '07:00', 1).nightMin === 660);

// ═══ F. MỐC PHÚT ĐÃ CHUẨN HOÁ (hrShiftRange) ═════════════════════════════
state.hrShifts = [CA12];
const rNgay = hr.hrShiftRange(CA12, 0), rDem = hr.hrShiftRange(CA12, 1);
check('F1: Ca ngày → startMin 420 · endMin 1140 · brkH 1.5', rNgay.startMin === 420 && rNgay.endMin === 1140 && rNgay.brkH === 1.5);
check('F2: Ca đêm → endMin VẮT QUA NỬA ĐÊM (1860) · brkH 1', rDem.startMin === 1140 && rDem.endMin === 1860 && rDem.brkH === 1);
const rHanh = hr.hrShiftRange(hr.hrShiftCfg('Bộ phận chưa cài'), 0);
check('F3: Hành chính → 07:00–17:30 (420–1050) · brkH 0', rHanh.startMin === 420 && rHanh.endMin === 1050 && rHanh.brkH === 0 && rHanh.label === 'Hành chính');

// ═══ G. NGÀY NGHỈ/LỄ ĐI LÀM → TOÀN BỘ GIỜ SANG TC (giữ nguyên) ═══════════
state.hrWorkCalendar = { '2026-10': { restDays: ['2026-10-05'] } };
const rLe = hr.hrSplitHoursHCDate('Xưởng 2', '2026-10-05', '07:00', '19:00', 0);
check('G1: ngày lễ đi làm (Làm ca) → HC 0 · TC 10h30', rLe.hc === 0 && rLe.tc === 630);
state.hrWorkCalendar = {};
const rThuong = hr.hrSplitHoursHCDate('Xưởng 2', '2026-10-06', '07:00', '19:00', 0);
check('G2: ngày thường → HC 10h30 · TC 0', rThuong.hc === 630 && rThuong.tc === 0);

// ═══ H. CÀI ĐẶT CA — Ô "NGHỈ (GIỜ)" ══════════════════════════════════════
hr.renderShiftRows({ type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '19:00' },
  { name: 'Ca đêm',  start: '19:00', end: '07:00' }
] });
const shiftHtml = els.get('shift-rows').innerHTML;
check('H1: chế độ Làm ca → mỗi ca có 1 ô nhập nghỉ (2 ca = 2 ô)',
  (shiftHtml.match(/data-shift-f="brk"/g) || []).length === 2);
check('H2: hàng tiêu đề ghi "Nghỉ (giờ)"', shiftHtml.includes('Nghỉ (giờ)') && shiftHtml.includes('shift-row-head'));
check('H3: ô nghỉ nạp ĐÚNG mặc định (ca 1 = 1.5 · ca 2 = 1)',
  shiftHtml.includes('data-shift-f="brk" value="1.5"') && shiftHtml.includes('data-shift-f="brk" value="1"'));
check('H4: chú thích nói rõ trừ vào GIỮA CA + mặc định', shiftHtml.includes('GIỮA CA') && shiftHtml.includes('mặc định ca 1 nghỉ 1h30'));
hr.renderShiftRows({ type: 'hanhchinh', shifts: [
  { name: 'Sáng', start: '07:00', end: '11:30' }, { name: 'Chiều', start: '13:00', end: '17:30' }
] });
const shiftHcHtml = els.get('shift-rows').innerHTML;
check('H5: Hành chính → KHÔNG có ô nghỉ, chỉ ghi chú "nghỉ trưa"',
  !shiftHcHtml.includes('data-shift-f="brk"') && shiftHcHtml.includes('shift-row-na'));

// ═══ I. CẤU TRÚC (js / index / styles / sw) ══════════════════════════════
const hrSrc = fs.readFileSync('js/hr.js', 'utf8') + '\n' + fs.readFileSync('js/hr-board.js', 'utf8');
const idxSrc = fs.readFileSync('index.html', 'utf8');
const cssSrc = fs.readFileSync('styles.css', 'utf8');
const swSrc = fs.readFileSync('sw.js', 'utf8');
check('I1: ĐÃ BỎ HẲN hack "+ 480" (nguyên nhân ca đêm ra 8h)', !hrSrc.includes('+ 480'));
check('I2: hr.js có hrShiftBrkH + mốc endMin + quy ước ghi rõ',
  hrSrc.includes('function hrShiftBrkH') && hrSrc.includes('endMin') && hrSrc.includes('TRỪ VÀO GIỮA CA'));
check('I3: hrShiftBrkH + hrShiftRange + renderShiftRows đã export',
  typeof hr.hrShiftBrkH === 'function' && typeof hr.hrShiftRange === 'function' && typeof hr.renderShiftRows === 'function');
check('I4: index.html modal Cài Đặt Ca ghi rõ "giờ nghỉ"', idxSrc.includes('Thời Gian Ca (tên ca / bắt đầu / kết thúc / giờ nghỉ)'));
check('I5: styles.css có bảng 4 cột ca (.shift-row / -head / -na)',
  cssSrc.includes('.shift-row-head, .shift-row') && cssSrc.includes('.shift-row-na'));
check('I6: sw.js cache hợp lệ và khớp APP_VERSION', (() => {
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync('js/state.js', 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());

// ═══ J. MỐC HIỆU LỰC — đổi ca giữa kỳ KHÔNG tính lại lịch sử (11/2026) ═══
const D_MOI = '2026-11-05';
const V1 = { id: 'Xưởng 2', type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '19:00', brk: 1.5 }, { name: 'Ca đêm', start: '19:00', end: '07:00', brk: 1 }], effectiveFrom: '2026-10-01', versions: [] };
state.hrShifts = [JSON.parse(JSON.stringify(V1))];
check('J1: không truyền date → cấu hình HIỆN TẠI', hr.hrShiftCfg('Xưởng 2').shifts[0].end === '19:00');
check('J2: ngày trước mốc → bản cũ nhất (vẫn 19:00)', hr.hrShiftCfg('Xưởng 2', '2026-09-20').shifts[0].end === '19:00');
hr.hrShiftApplyVersion('Xưởng 2', { type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '17:30', brk: 1.5 }, { name: 'Ca đêm', start: '20:00', end: '06:00', brk: 1 }], effectiveFrom: D_MOI });
check('J3: lưu bản mới → versions giữ bản cũ (mốc 01/10)', state.hrShifts[0].versions.length === 1 && state.hrShifts[0].versions[0].effectiveFrom === '2026-10-01');
check('J4: bản hiện tại đổi + mốc hiệu lực mới', state.hrShifts[0].shifts[0].end === '17:30' && state.hrShifts[0].effectiveFrom === D_MOI);
check('J5: ngày 04/11 (trước mốc mới) → giờ CŨ (19:00)', hr.hrShiftCfg('Xưởng 2', '2026-11-04').shifts[0].end === '19:00');
check('J6: ngày 05/11 (từ mốc mới) → giờ MỚI (17:30)', hr.hrShiftCfg('Xưởng 2', D_MOI).shifts[0].end === '17:30');
check('J7: HÀM TÍNH GIỜ theo ngày — quá khứ 10h30, từ mốc mới 9h',
  eq(H('Xưởng 2', '07:00', '', 0, '2026-11-04'), 630, 0) && eq(H('Xưởng 2', '07:00', '', 0, D_MOI), 540, 0));
check('J8: di trú dữ liệu CŨ (thiếu effectiveFrom/versions + brk rác) → mốc từ đầu, giờ giữ nguyên', (() => {
  state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '19:00', brk: '05:03' }, { name: 'Ca đêm', start: '19:00', end: '07:00' }] }];
  const touched = hr.migrateShiftEffectiveDates();
  const cfg = state.hrShifts[0];
  return touched === 1 && cfg.effectiveFrom === '2000-01-01' && Array.isArray(cfg.versions)
    && cfg.shifts[0].brk === undefined && hr.hrShiftBrkH(cfg, 0) === 1.5 && hr.hrShiftBrkH(cfg, 1) === 1
    && eq(H('Xưởng 2', '07:00', '19:00', 0), 630, 0);
})());
check('J9: di trú chạy lại → KHÔNG ghi thêm (idempotent)', hr.migrateShiftEffectiveDates() === 0);
check('J10: giới hạn versions (tối đa 20 bản)', (() => {
  for (let i = 1; i <= 25; i++) hr.hrShiftApplyVersion('Xưởng 2', { type: 'lamca', shifts: [{ name: 'C', start: '06:00', end: '16:00', brk: 1 }], effectiveFrom: '2027-01-' + String(i).padStart(2, '0') });
  return state.hrShifts[0].versions.length === 20;
})());

// ═══ K. GIỜ NGHỈ CỤ THỂ (brkStart–brkEnd) — mặc định vẫn GIỮA CA ═══
const EX = { id: 'Xưởng 2', type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '17:30', brk: 1.5, brkMode: 'exact', brkStart: '11:30', brkEnd: '13:00' },
  { name: 'Ca đêm', start: '20:00', end: '06:00', brk: 1, brkMode: 'exact', brkStart: '00:30', brkEnd: '01:30' }
], effectiveFrom: '2026-11-01', versions: [] };
state.hrShifts = [EX];
check('K1: cửa sổ nghỉ cụ thể ca ngày (11:30–13:00 → 690–780 · exact)', (() => {
  const w = hr.hrShiftBrkWin(EX, 0, hr.hrShiftRange(EX, 0));
  return w.gs0 === 690 && w.ge0 === 780 && w.minutes === 90 && w.exact === true;
})());
check('K2: cửa sổ nghỉ ca đêm vắt nửa đêm (00:30–01:30 → 1470–1530)', (() => {
  const w = hr.hrShiftBrkWin(EX, 1, hr.hrShiftRange(EX, 1));
  return w.gs0 === 1470 && w.ge0 === 1530 && w.minutes === 60;
})());
check('K3: ca ngày đủ ca = 9h HC (nghỉ đúng 11:30–13:00)', eq(H('Xưởng 2', '07:00', '', 0), 540, 0));
check('K4: nửa ngày 13:00–17:30 = 4h30 HC', eq(H('Xưởng 2', '13:00', '17:30', 0), 270, 0));
check('K5: làm ĐÚNG lúc nghỉ 11:30–13:00 = 0 giờ', eq(H('Xưởng 2', '11:30', '13:00', 0), 0, 0));
check('K6: ca đêm đủ ca = 9h TC · nightMin 9h (12h − 1h)', eq(H('Xưởng 2', '20:00', '', 1), 0, 540) && H('Xưởng 2', '20:00', '', 1).nightMin === 540);
check('K7: hrShiftBrkH suy ra từ giờ cụ thể = 1.5 / 1', hr.hrShiftBrkH(EX, 0) === 1.5 && hr.hrShiftBrkH(EX, 1) === 1);
// Hồi quy: gọi trực tiếp hrSplitHoursHCMin với mốc SAU NỬA ĐÊM (00:30–06:00)
// phải chuẩn hoá vào khung ca đêm [1200, 1800) → trừ nghỉ 00:30–01:30.
check('K6b: HCMin trực tiếp 00:30–06:00 ca đêm → hc 0 · tc 4h30 · nightMin 4h30', (() => {
  const r = hr.hrSplitHoursHCMin('Xưởng 2', 30, 360, 1);
  return r.hc === 0 && r.tc === 270 && r.nightMin === 270;
})());
check('K6c: HCDate 00:30–06:00 ca đêm → hc 0 · tc 4h30 · nightMin 4h30', (() => {
  const r = hr.hrSplitHoursHCDate('Xưởng 2', '2026-11-03', '00:30', '06:00', 1);
  return r.hc === 0 && r.tc === 270 && r.nightMin === 270;
})());
check('K8: mốc nghỉ NGOÀI khung ca → rơi về GIỮA CA (không mất nghỉ)', (() => {
  const bad = { type: 'lamca', shifts: [{ name: 'C', start: '07:00', end: '17:30', brk: 1.5, brkStart: '23:00', brkEnd: '23:30' }] };
  const w = hr.hrShiftBrkWin(bad, 0, hr.hrShiftRange(bad, 0));
  return w.exact === false && w.minutes === 30;   // ngoài khung ca → GIỮA CA, số giờ suy từ cửa sổ (30')
})());
check('K9: khai thiếu 1 mốc / 2 mốc trùng / không khai → WinFrom null → GIỮA CA',
  hr.hrShiftBrkWinFrom({ brkStart: '11:30' }) === null && hr.hrShiftBrkWinFrom({ brkStart: '11:30', brkEnd: '11:30' }) === null && hr.hrShiftBrkWinFrom({}) === null);

// ═══ L. CẤU TRÚC MODAL MỚI (index / events / css / js / history) ═══
const evSrc = fs.readFileSync('js/events.js', 'utf8');
const histSrc = fs.readFileSync('js/history.js', 'utf8');
check('L1: modal có ô Áp dụng từ ngày + lịch sử + modal-lg',
  idxSrc.includes('id="shift-effective"') && idxSrc.includes('id="shift-history"') && idxSrc.includes('id="shift-effective-note"') && idxSrc.includes('shift-card'));
check('L2: nhãn bảng ca giữ nguyên (test cũ)', idxSrc.includes('Thời Gian Ca (tên ca / bắt đầu / kết thúc / giờ nghỉ)'));
check('L3: bảng ca có chế độ nghỉ + ô giờ cụ thể + xem trước', (() => {
  hr.renderShiftRows({ type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '17:30', brk: 1.5, brkMode: 'exact', brkStart: '11:30', brkEnd: '13:00' }] });
  const h = els.get('shift-rows').innerHTML;
  return h.includes('data-shift-f="brkMode"') && h.includes('data-shift-f="brkStart"') && h.includes('data-shift-f="brkEnd"') && h.includes('data-shift-prev="0"') && h.includes('is-exact') && h.includes('Giờ cụ thể')
    && !h.includes('step="1800"');   // picker phút PHẢI chọn được 30 (và mọi phút)
})());
check('L4: lịch sử vẽ được', (() => {
  state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [{ name: 'C', start: '07:00', end: '17:30', brk: 1.5 }], effectiveFrom: '2026-11-05', versions: [{ effectiveFrom: '2026-10-01', type: 'lamca', shifts: [{ name: 'C', start: '07:00', end: '19:00', brk: 1.5 }] }] }];
  hr.renderShiftHistory(state.hrShifts[0]);
  const h = els.get('shift-history').innerHTML;
  return h.includes('Từ 01/10/2026') && h.includes('07:00–19:00');
})());
check('L5: events.js nối mốc hiệu lực + ủy quyền bảng ca', evSrc.includes('shift-effective') && evSrc.includes('hrSyncShiftBreakCells') && evSrc.includes('hrRefreshShiftPreviews'));
check('L6: CSS có khối mới + ở cấp cao nhất (depth = 0)', (() => {
  const depth = sel => { const i = cssSrc.indexOf(sel); if (i < 0) return -1; let d = 0; for (let k = 0; k < i; k++) { if (cssSrc[k] === '{') d++; else if (cssSrc[k] === '}') d--; } return d; };
  return cssSrc.includes('.shift-row-brk') && cssSrc.includes('.shift-history-box') && cssSrc.includes('.shift-card')
    && depth('.shift-card {') === 0 && depth('.shift-history-box {') === 0;
})());
check('L7: history.js ghi nhật ký vùng hrShifts', histSrc.includes('hrShifts:') && histSrc.includes('Cấu hình ca làm việc'));
check('L8: export hàm mới', typeof hr.hrShiftBrkWin === 'function' && typeof hr.hrShiftApplyVersion === 'function' && typeof hr.migrateShiftEffectiveDates === 'function' && typeof hr.renderShiftHistory === 'function' && typeof hr.hrShiftRowsFromDom === 'function');
check('L9: sw.js cache hợp lệ và khớp APP_VERSION', (() => {
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (fs.readFileSync('js/state.js', 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('L10: hr.js có hàm điền sẵn giờ nghỉ cụ thể (hrFillExactBreakDefault) + cfgIn xem trước',
  hrSrc.includes('function hrFillExactBreakDefault') && hrSrc.includes('cfgIn || hrShiftCfg(dept, date)'));

console.log(`
=== GIỜ NGHỈ CỦA CA (LÀM CA): ${pass} PASS / ${fail} FAIL ===`);
process.exit(fail ? 1 : 0);

