// tests/hr-posneeds.test.mjs — Kiểm thử module "NHÂN SỰ CẦN TẠI CÁC VỊ TRÍ"
// (bảng dữ liệu trung gian: số người cần / số người hiện có theo vị trí + bộ phận):
// render bảng, bộ lọc bộ phận, đếm từ hồ sơ (Đồng Bộ Từ Hồ Sơ), lưu localStorage,
// card-launcher counter, đồng bộ mây (collectCloudSnapshot / cloudCore).
'use strict';

// ─── Stubs môi trường (giống hr-cards.test.mjs) ─────────────────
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

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log('PASS — ' + name); } else { fail++; console.log('FAIL — ' + name); } }


// ─── Dữ liệu giả lập ────────────────────────────────────────────
const { state, STORAGE_KEY_HR_SHIFTS, STORAGE_KEY_HR_ASSIGN, APP_VERSION } = await import('../js/state.js');
const hr = await import('../js/hr.js');
const cloud = await import('../js/cloud.js');
cloud.setReleaseMetadata({ checked: true, approved: true, buildId: APP_VERSION, status: 'approved' });

state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.hrEmployees = [
  { id: 'empA', code: 'NV001', name: 'Nguyễn Văn A', department: 'Xưởng 2', status: 'active', skills: ['px2'] },
  { id: 'empB', code: 'NV002', name: 'Hà Văn Chiến', department: 'Xưởng 2', status: 'active', skills: [] },
  { id: 'empC', code: 'NV003', name: 'Trần Thị C',   department: 'QC',      status: 'active', skills: [] }
];
state.hrPositions = [
  { id: 'px2',  name: 'Ép ván X2', department: 'Xưởng 2', note: '' },
  { id: 'pkh2', name: 'Kho X2',    department: 'Xưởng 2', note: '' }
];
state.hrPositionNeeds = [
  { id: 'posneed-pos-px2',  department: 'Xưởng 2', position: 'Ép ván X2', positionId: 'px2',  needQty: 3, haveQty: 1 },
  { id: 'posneed-pos-pkh2', department: 'Xưởng 2', position: 'Kho X2',    positionId: 'pkh2', needQty: 2, haveQty: 0 }
];
state.hrShifts = [];
state.hrAssignments = [];
state.hrAttendance = [];
state.hrBoardShiftMode = 'auto';

// ─── A. HELPERS ────────────────────────────────────────────────
check('BOARD: hrShortName "Hà Văn Chiến" -> "H.V.Chiến"', hr.hrShortName('Hà Văn Chiến') === 'H.V.Chiến');
check('BOARD: fmtHour "07:00" -> "7h00"', hr.fmtHour('07:00') === '7h00');
check('BOARD: ca mặc định Hành chính 07:00–17:30', (() => {
  const cfg = hr.hrShiftCfg('Xưởng 2');
  return cfg.type === 'hanhchinh' && cfg.shifts[0].start === '07:00' && cfg.shifts[cfg.shifts.length - 1].end === '17:30';
})());
check('BOARD: preset Làm ca = 2 ca (ngày/đêm)', hr.BOARD_SHIFT_PRESETS.lamca.shifts.length === 2);

// ─── B. RENDER BOARD (mặc định Xưởng 2) ────────────────────────
// CỐ ĐỊNH ngày làm việc thường (thứ Ba 15/09) — tránh test flaky theo ngày hệ
// thống: nếu chạy vào Chủ nhật/lễ, quy tắc "ngày nghỉ đi làm → toàn TC" làm
// badge HC/TC lệch so với kỳ vọng (đã gặp khi chạy vào CN 20/09/2026).
state.hrBoardDate = '2026-09-15';
hr.renderHrView();
check('BOARD: mặc định mở Xưởng 2', state.hrBoardDept === 'Xưởng 2');
check('BOARD: tab bộ phận render đủ 5 bộ phận (Lò Hơi đã gộp vào Cơ Điện)', (document.getElementById('hr-board-dept-tabs').innerHTML.match(/data-board-dept/g) || []).length === 5);
check('BOARD: control ca chỉ xuất hiện khi bộ phận làm ca', !document.getElementById('hr-board-dept-tabs').innerHTML.includes('btn-board-shift-toggle'));
const boardHTML = document.getElementById('hr-board').innerHTML;
check('BOARD: lưới thẻ — 2 cột vị trí (board-col)', (boardHTML.match(/board-col-head/g) || []).length === 2);
check('BOARD: 5 ô trống "?" (cần 3 + 2, chưa gán ai)', (boardHTML.match(/slot empty/g) || []).length === 5);
check('BOARD: chip tổng hợp "Đã bố trí 0/2 người"', document.getElementById('hr-board-count').innerHTML.includes('Đã bố trí') && document.getElementById('hr-board-count').innerHTML.includes('0</strong>/2 người'));
check('BOARD: chip bỏ ngày/bộ phận trùng và giữ thông tin ca', !document.getElementById('hr-board-count').innerHTML.includes('2026') && !document.getElementById('hr-board-count').innerHTML.includes('Xưởng 2') && document.getElementById('hr-board-count').innerHTML.includes('Hành chính'));
check('BOARD: nhãn cột "Hành chính" + giờ 7h00–17h30', boardHTML.includes('Hành chính') && boardHTML.includes('7h00') && boardHTML.includes('17h30'));
check('BOARD: chấm tròn trạng thái chưa đủ (warn)', boardHTML.includes('board-col-dot warn'));
check('BOARD: badge "cần" trên đầu cột', boardHTML.includes('cần 3') && boardHTML.includes('cần 2'));

// ─── C. GÁN NGƯỜI VÀO Ô (3 bước) ───────────────────────────────
// Mô phỏng modal đã điền: chọn NV B (chưa có kỹ năng Ép ván), bắt đầu 7h30, kết thúc trống (= hết ca)
document.getElementById('board-assign-mode').value = '';
document.getElementById('board-assign-movefrom').value = '';
document.getElementById('board-assign-date').value = state.hrBoardDate;
document.getElementById('board-assign-pos').value = 'px2';
document.getElementById('board-assign-shiftidx').value = '0';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '07:30';
document.getElementById('board-assign-end').value = '';
const ev = { preventDefault(){} };
hr.handleBoardAssignSubmit(ev);
check('BOARD: gán người -> hrAssignments có 1 bản ghi', (state.hrAssignments || []).length === 1);
const asg = state.hrAssignments[0];
check('BOARD: bản ghi đúng vị trí + ca + giờ bắt đầu 07:30', asg.positionId === 'px2' && asg.start === '07:30' && asg.end === '' && (asg.shiftIdx || 0) === 0);
check('BOARD: gán người -> tự chấm Đi làm ngày đó', (state.hrAttendance || []).some(a => a.employeeId === 'empB' && a.date === asg.date && a.status === 'work'));
check('BOARD: người gán tự học kỹ năng vị trí', (state.hrEmployees.find(e => e.id === 'empB').skills || []).includes('px2'));
check('BOARD: board render ô XANH avatar + tên rút gọn + giờ', document.getElementById('hr-board').innerHTML.includes('H.V.Chiến') && document.getElementById('hr-board').innerHTML.includes('7h30') && document.getElementById('hr-board').innerHTML.includes('>HC<'));
check('BOARD: đếm nhân viên đã bố trí, không đếm số công đoạn', document.getElementById('hr-board-count').innerHTML.includes('1</strong>/2 người'));
check('BOARD: nút "+" Thêm người cho từng cột vị trí (2 cột -> 2 nút)', (document.getElementById('hr-board').innerHTML.match(/slot add/g) || []).length === 2);
check('BOARD: đã bỏ thẻ mini — board luôn hiển thị trực tiếp', typeof hr.HR_CARD_DEFS['hr-board-card'] === 'undefined' && document.getElementById('hr-board-card') !== null);

// ─── D. 1 NGƯỜI NHIỀU VỊ TRÍ TRONG NGÀY ────────────────────────
document.getElementById('board-assign-pos').value = 'pkh2';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '09:00';
document.getElementById('board-assign-end').value = '11:30';
hr.handleBoardAssignSubmit(ev);
check('BOARD: empB làm 2 vị trí trong ngày (2 bản ghi)', (state.hrAssignments || []).filter(a => a.employeeId === 'empB').length === 2);
check('BOARD: một nhân viên nhiều vị trí vẫn chỉ tính một người đã bố trí', document.getElementById('hr-board-count').innerHTML.includes('1</strong>/2 người'));
const times = hr.hrAssignTimesOf('empB', state.hrBoardDate);
check('BOARD: hrAssignTimesOf trả giờ làm sắp theo bắt đầu', times.length === 2 && times[0].start === '07:30' && times[1].start === '09:00');

// ─── E. CÀI ĐẶT CA: LÀM CA -> 2 CỘT ────────────────────────────
state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '19:00' }, { name: 'Ca đêm', start: '19:00', end: '07:00' }] }];
state.hrBoardShiftMode = 'auto';
hr.renderHrBoard();
const autoLamcaTabs = document.getElementById('hr-board-dept-tabs').innerHTML;
check('BOARD: auto hiển thị đúng 1 nút ca resolved, không hiển thị Tự động', (autoLamcaTabs.match(/id="btn-board-shift-toggle"/g) || []).length === 1 && autoLamcaTabs.includes('title="Tự động theo giờ; bấm chuyển ca') && (autoLamcaTabs.includes('>Ca ngày</span>') || autoLamcaTabs.includes('>Ca đêm</span>')) && !autoLamcaTabs.includes('>Tự động<'));
hr.hrBoardSetShiftMode('all');
hr.renderHrBoard();
check('BOARD: Làm ca -> 2 cột (Ca ngày / Ca đêm)', document.getElementById('hr-board').innerHTML.includes('Ca ngày') && document.getElementById('hr-board').innerHTML.includes('Ca đêm'));
check('BOARD: bản ghi gán trước (cột 0) vẫn hiển thị sau đổi ca', document.getElementById('hr-board').innerHTML.includes('H.V.Chiến'));
const lamcaTabs = document.getElementById('hr-board-dept-tabs').innerHTML;
check('BOARD: control làm ca chỉ có đúng 1 nút chuyển ca', (lamcaTabs.match(/id="btn-board-shift-toggle"/g) || []).length === 1);
check('BOARD: control làm ca không còn 4 nút mode', !lamcaTabs.includes('data-board-shift') && !lamcaTabs.includes('Tự động') && !lamcaTabs.includes('Tất cả'));
check('BOARD: nút chuyển ca có class/id và thuộc tính aria/title', lamcaTabs.includes('class="hr-board-shift-switch"') && lamcaTabs.includes('aria-label=') && lamcaTabs.includes('aria-pressed=') && lamcaTabs.includes('title='));
check('BOARD: export hrBoardCycleShiftMode tồn tại', typeof hr.hrBoardCycleShiftMode === 'function');
hr.hrBoardSetShiftMode('day');
hr.hrBoardCycleShiftMode();
check('BOARD: cycle day -> night', state.hrBoardShiftMode === 'night');
hr.hrBoardCycleShiftMode();
check('BOARD: cycle night -> all', state.hrBoardShiftMode === 'all');
hr.hrBoardCycleShiftMode();
check('BOARD: cycle all -> day', state.hrBoardShiftMode === 'day');
state.hrAssignments.push({ id: 'board-night-test', date: state.hrBoardDate, employeeId: 'empC', positionId: 'px2', shiftIdx: 1, start: '19:00', end: '23:00' });
const lamcaAssignmentsWithNight = JSON.stringify(state.hrAssignments);
hr.hrBoardSetShiftMode('day');
const dayHTML = document.getElementById('hr-board').innerHTML;
check('BOARD: mode day chỉ render shiftIdx 0', dayHTML.includes('Ca ngày') && !dayHTML.includes('Ca đêm') && dayHTML.includes('H.V.Chiến') && !dayHTML.includes('T.T.C'));
check('BOARD: ô trống mode day tính theo need ca ngày', (dayHTML.match(/slot empty/g) || []).length === 1);
hr.hrBoardSetShiftMode('night');
const nightHTML = document.getElementById('hr-board').innerHTML;
check('BOARD: mode night chỉ render shiftIdx 1', nightHTML.includes('Ca đêm') && !nightHTML.includes('Ca ngày') && nightHTML.includes('T.T.C') && !nightHTML.includes('H.V.Chiến'));
check('BOARD: ô trống mode night tính theo need ca đêm', (nightHTML.match(/slot empty/g) || []).length === 1);
hr.hrBoardSetShiftMode('all');
const allHTML = document.getElementById('hr-board').innerHTML;
check('BOARD: mode all render đúng cả shiftIdx 0/1', allHTML.includes('Ca ngày') && allHTML.includes('Ca đêm') && allHTML.includes('H.V.Chiến') && allHTML.includes('T.T.C'));
check('BOARD: ô trống mode all cộng đúng hai ca', (allHTML.match(/slot empty/g) || []).length === 2);
check('BOARD: chuyển mode không thay hrAssignments', JSON.stringify(state.hrAssignments) === lamcaAssignmentsWithNight);
state.hrAssignments = state.hrAssignments.filter(a => a.id !== 'board-night-test');
state.hrShifts = [];

// ─── E2. KÉO SANG VỊ TRÍ KHÁC: GIỮ LỊCH SỬ TẠI VỊ TRÍ CŨ ───────
// Mô phỏng dời bản ghi đầu (px2 07:30) sang pkh2 bắt đầu 12:00
document.getElementById('board-assign-mode').value = '';
document.getElementById('board-assign-movefrom').value = asg.id;
document.getElementById('board-assign-pos').value = 'pkh2';
document.getElementById('board-assign-shiftidx').value = '0';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '12:00';
document.getElementById('board-assign-end').value = '';
hr.handleBoardAssignSubmit(ev);
const oldHist = state.hrAssignments.find(a => a.id === asg.id);
check('BOARD: kéo đi -> bản ghi cũ VẪN còn tại vị trí cũ (lịch sử)', !!oldHist && oldHist.positionId === 'px2');
check('BOARD: chuỗi công đoạn nối theo mốc kế tiếp (07:30–09:00)', oldHist.end === '09:00');
check('BOARD: bản ghi mới tại vị trí kéo đến (12:00 -> hết ca)', (state.hrAssignments || []).some(a => a.positionId === 'pkh2' && a.employeeId === 'empB' && a.start === '12:00' && a.end === ''));
// Giờ mới <= giờ cũ -> bản ghi cũ GIỮ NGUYÊN (không bao giờ xóa lịch sử)
state.hrPositions.push({ id: 'pkh3', name: 'Kho TP X2', department: 'Xưởng 2', note: '' });
const moved = state.hrAssignments.find(a => a.positionId === 'pkh2' && a.start === '12:00');
document.getElementById('board-assign-movefrom').value = moved.id;
document.getElementById('board-assign-pos').value = 'pkh3';
document.getElementById('board-assign-start').value = '07:00';
document.getElementById('board-assign-end').value = '';
hr.handleBoardAssignSubmit(ev);
check('BOARD: giờ mới <= giờ cũ -> bản ghi cũ GIỮ NGUYÊN (không xóa)', (state.hrAssignments || []).some(a => a.id === moved.id && a.positionId === 'pkh2' && a.end === ''));
check('BOARD: công đoạn mới trước các công đoạn đã xếp tự nối đến mốc kế tiếp', (state.hrAssignments || []).some(a => a.positionId === 'pkh3' && a.employeeId === 'empB' && a.start === '07:00' && a.end === '07:30'));

// ─── E2b. LUỒNG KÉO THẺ THẬT (qua hrBoardOpenAssign mode=move) ──
// Kéo chip pkh3 07h00 sang px2, điền giờ mới 13h00:
//   giữ lịch sử cũ và chèn công đoạn mới vào đúng vị trí trong chuỗi
const asg4 = state.hrAssignments.find(a => a.positionId === 'pkh3' && a.start === '07:00');
hr.hrBoardOpenAssign('px2', 0, `move:${asg4.id}`);
check('BOARD: luồng kéo thật -> modal ở chế độ TẠO MỚI (mode rỗng) + movefrom đúng', document.getElementById('board-assign-mode').value === '' && document.getElementById('board-assign-movefrom').value === asg4.id);
document.getElementById('board-assign-date').value = state.hrBoardDate;
document.getElementById('board-assign-start').value = '13:00';
document.getElementById('board-assign-end').value = '';
hr.handleBoardAssignSubmit(ev);
check('BOARD: kéo (luồng thật) -> lịch sử pkh3 nối tới công đoạn kế tiếp', (state.hrAssignments || []).some(a => a.id === asg4.id && a.positionId === 'pkh3' && a.start === '07:00' && a.end === '07:30'));
check('BOARD: kéo (luồng thật) -> bản ghi MỚI px2 13:00→hết ca (không ghi đè cũ)', (state.hrAssignments || []).some(a => a.positionId === 'px2' && a.employeeId === 'empB' && a.start === '13:00' && a.end === ''));

// ─── E3. CHẶN TRÙNG + CHO PHÉP NHIỀU KHUNG GIỜ ─────────────────
const cntBefore = state.hrAssignments.length;
document.getElementById('board-assign-mode').value = '';
document.getElementById('board-assign-movefrom').value = '';
document.getElementById('board-assign-pos').value = 'pkh2';
document.getElementById('board-assign-shiftidx').value = '0';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '10:00';
document.getElementById('board-assign-end').value = '11:00';
hr.handleBoardAssignSubmit(ev);
check('BOARD: chặn trùng — cùng vị trí, khung giờ giao nhau (10h–11h giao 9h–11h30)', state.hrAssignments.length === cntBefore);
// Khung giờ KHÔNG giao nhau (13h30–15h00) -> cho phép (người làm nhiều khung giờ)
document.getElementById('board-assign-start').value = '13:30';
document.getElementById('board-assign-end').value = '15:00';
hr.handleBoardAssignSubmit(ev);
check('BOARD: cùng vị trí, khung giờ KHÁC -> vẫn thêm được', state.hrAssignments.length === cntBefore + 1);
// Gợi ý: người đã bố trí được ĐÁNH DẤU (không ẩn) kèm tóm tắt giờ đã làm
hr.hrBoardOpenAssign('px2', 0, '');
hr.renderBoardAssignSuggestions('');
const sugHTML = document.getElementById('board-assign-suggest').innerHTML;
check('BOARD: gợi ý đánh dấu "Đã bố trí" cho người đã có giờ (vẫn chọn được)', sugHTML.includes('Đã bố trí') && sugHTML.includes('data-emp-id="empB"'));
hr.closeBoardAssignModal();

// ─── F. XÓA GÁN + ĐỒNG BỘ MÂY ──────────────────────────────────
hr.hrBoardRemoveAssign(state.hrAssignments[0].id);
check('BOARD: bỏ người khỏi vị trí -> còn 5 bản ghi + tombstone', (state.hrAssignments || []).length === 5 && (state.deletedIds.hrAssignments || {})[asg.id]);
const snap = cloud.collectCloudSnapshot();
check('BOARD: snapshot mây chứa hrAssignments + hrShifts', Array.isArray(snap.hrAssignments) && Array.isArray(snap.hrShifts));
check('BOARD: cloudCore có 2 khóa mới', cloud.cloudCore(snap).includes('"hrAssignments"') && cloud.cloudCore(snap).includes('"hrShifts"'));
const savedAssignments = state.hrAssignments;
cloud.applyFireSnapshot({ hrAssignments: [{ id: 'asg-remote', date: state.hrBoardDate, department: 'Xưởng 2', positionId: 'px2', shiftIdx: 1, employeeId: 'empC', start: '19:00', end: '' }] });
check('BOARD: applyFireSnapshot nhận gán từ mây', (state.hrAssignments || []).some(a => a.id === 'asg-remote'));
check('BOARD: dữ liệu mây lưu localStorage', JSON.parse(storeBacking.get(STORAGE_KEY_HR_ASSIGN) || '[]').some(a => a.id === 'asg-remote'));
// applyFireSnapshot THAY THẾ toàn bộ collection theo mây — khôi phục dữ liệu
// địa phương để các test sau (HC/TC, chấm công) tiếp tục với bản ghi đã tạo
state.hrAssignments = savedAssignments;

// ─── G. TÁCH GIỜ HC (hành chính) / TC (tăng ca) + hiển thị chấm công ──
// Quy tắc: HC = trong giờ ca chuẩn (07:00–17:30), nghỉ trưa 11:30–13:00
// KHÔNG tính vào HC lẫn TC; TC = chỉ phần ngoài giờ ca (trước 7h00 / sau 17h30)
check('HC/TC: làm đủ ngày 07:00–17h30 -> HC 9h, TC 0', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '07:00', '17:30', 0);
  return r.hc === 540 && r.tc === 0;
})());
check('HC/TC: 07:00–18:00 -> HC 9h, TC 0h30 (ví dụ của khách)', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '07:00', '18:00', 0);
  return r.hc === 540 && r.tc === 30;
})());
check('HC/TC: 07:00–19:00 -> HC 9h, TC 1h30', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '07:00', '19:00', 0);
  return r.hc === 540 && r.tc === 90;
})());
check('HC/TC: 06:30–18:00 -> HC 9h, TC 1h (sớm 30p + muộn 30p)', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '06:30', '18:00', 0);
  return r.hc === 540 && r.tc === 60;
})());
check('HC/TC: trong ca (08:00–11:00) -> HC 3h, TC 0', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '08:00', '11:00', 0);
  return r.hc === 180 && r.tc === 0;
})());
check('HC/TC: vắng mặt cả ngày (12:00–12:30 đúng nghỉ trưa) -> HC 0, TC 0', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '12:00', '12:30', 0);
  return r.hc === 0 && r.tc === 0;
})());
state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [{ name: 'Ca ngày', start: '07:00', end: '19:00' }, { name: 'Ca đêm', start: '19:00', end: '07:00' }] }];
check('HC/TC: làm ca 07:00–20:30 -> HC 10h30 (12h − 1h30 nghỉ mặc định), TC 1h30', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '07:00', '20:30', 0);
  return r.hc === 630 && r.tc === 90;
})());
check('HC/TC: ca đêm 19:00–07:00 (qua đêm) -> HC 0, TC 11h (12h − 1h nghỉ mặc định), nightMin 11h', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '19:00', '07:00', 1);
  return r.hc === 0 && r.tc === 660 && r.nightMin === 660;
})());
check('HC/TC: ca đêm để TRỐNG giờ ra = HẾT CA -> HC 0, TC 11h, nightMin 11h (KHÔNG còn đoán 8h)', (() => {
  const r = hr.hrSplitHoursHC('Xưởng 2', '19:00', '', 1);
  return r.hc === 0 && r.tc === 660 && r.nightMin === 660;
})());
state.hrShifts = [];

// Chấm công: có bố trí qua Board -> chỉ hiện vị trí hôm đó + badge HC/TC
state.hrAttDate = state.hrBoardDate;
hr.renderHrAttendanceCard();
const attHTML2 = document.getElementById('hr-att-body').innerHTML;
const fsDbg = await import('node:fs');
fsDbg.writeFileSync('debug-att.html', attHTML2);
check('HC/TC: badge tổng HC 6h30 sau khi các công đoạn được nối theo giờ', attHTML2.includes('HC <strong>6h30</strong>'));
check('HC/TC: không có TC khi làm trong giờ', attHTML2.includes('TC <strong>') === false);
check('HC/TC: chip từng lượt gán hiển thị mốc kết thúc động', attHTML2.includes('Kho TP X2') && attHTML2.includes('7h00–9h00') && attHTML2.includes('9h00–12h00') && attHTML2.includes('12h00–13h00') && attHTML2.includes('13h30–15h00'));

// ─── H. THÊM VỊ TRÍ: trùng tên KHÁC bộ phận vẫn thêm được ─────────
// ("Kho X2" đã tồn tại ở Xưởng 2 — thêm "Kho X2" cho QC phải được phép)
const posCntBefore = state.hrPositions.length;
document.getElementById('position-id').value = '';
document.getElementById('position-name').value = 'Kho X2';
document.getElementById('position-department').value = 'QC';
document.getElementById('position-note').value = '';
hr.handlePositionSubmit(ev);
check('POS: thêm vị trí TRÙNG TÊN nhưng KHÁC bộ phận -> thành công', state.hrPositions.length === posCntBefore + 1 && state.hrPositions.some(p => p.name === 'Kho X2' && p.department === 'QC'));
// Trùng tên + trùng bộ phận -> chặn (đúng là trùng)
hr.handlePositionSubmit(ev);
check('POS: trùng tên + trùng bộ phận -> chặn (không thêm)', state.hrPositions.length === posCntBefore + 1);
// Modal thêm vị trí mặc định Bộ Phận theo bộ phận đang xem trên Board
hr.openPositionModal();
check('POS: modal thêm vị trí mặc định Bộ Phận = bộ phận Board đang xem', document.getElementById('position-department').value === 'Xưởng 2');
hr.closePositionModal();
// Vị trí mới tự xuất hiện trong bảng trung gian + Board (tự nạp)
check('POS: vị trí mới tự có dòng trong "Nhân sự cần tại vị trí"', (state.hrPositionNeeds || []).some(r => r.position === 'Kho X2' && r.department === 'QC'));

// ─── I. ĐIỀN TAY KHUNG GIỜ KHÁC: giờ bắt đầu mới = giờ kết thúc vị trí cũ ──
// (cùng logic với kéo thẻ: bản cũ được chấm dứt lúc giờ bắt đầu mới, giữ lịch sử)
const dayT = '2030-05-10';
state.hrAssignments = (state.hrAssignments || []).filter(a => a.date !== dayT);
// aT1: empB tại Kho X2 (pkh2) 7h00 → hết ca (end rỗng)
const aT1 = { id: 'asg-t1', date: dayT, department: 'Xưởng 2', positionId: 'pkh2', shiftIdx: 0, employeeId: 'empB', start: '07:00', end: '', shiftLabel: 'Hành chính' };
state.hrAssignments.push(aT1);
document.getElementById('board-assign-mode').value = '';
document.getElementById('board-assign-movefrom').value = '';
document.getElementById('board-assign-date').value = dayT;
document.getElementById('board-assign-pos').value = 'px2';
document.getElementById('board-assign-shiftidx').value = '0';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '09:00';
document.getElementById('board-assign-end').value = '12:00';
hr.handleBoardAssignSubmit(ev);
const aT2 = (state.hrAssignments || []).find(a => a.positionId === 'px2' && a.date === dayT && a.employeeId === 'empB');
check('BOARD: điền tay khung khác -> tạo bản ghi mới tại vị trí mới (09h00–12h00)', !!aT2 && aT2.start === '09:00' && aT2.end === '12:00');
check('BOARD: điền tay -> giờ kết thúc vị trí cũ TỰ = giờ bắt đầu mới (9h00)', aT1.end === '09:00');
check('BOARD: điền tay GIỮ LỊCH SỬ vị trí cũ (bản ghi vẫn còn, chỉ cắt giờ)', (state.hrAssignments || []).some(a => a.id === 'asg-t1'));

// Giờ kết thúc cũ là GIỜ CỤ THỂ (17h30) — cũng tự cắt về giờ bắt đầu mới
const aT3 = { id: 'asg-t3', date: dayT, department: 'Xưởng 2', positionId: 'pkh2', shiftIdx: 0, employeeId: 'empA', start: '07:00', end: '17:30', shiftLabel: 'Hành chính' };
state.hrAssignments.push(aT3);
document.getElementById('board-assign-employee-id').value = 'empA';
document.getElementById('board-assign-start').value = '15:00';
document.getElementById('board-assign-end').value = '';
hr.handleBoardAssignSubmit(ev);
check('BOARD: giờ cũ cụ thể (17h30) cũng tự cắt về giờ bắt đầu mới (15h00)', aT3.end === '15:00');

// Giờ mới KHÔNG muộn hơn giờ bắt đầu cũ -> bản cũ giữ nguyên (không xóa lịch sử)
const aT5 = { id: 'asg-t5', date: dayT, department: 'Xưởng 2', positionId: 'pkh2', shiftIdx: 0, employeeId: 'empB', start: '13:00', end: '17:30', shiftLabel: 'Hành chính' };
state.hrAssignments.push(aT5);
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '07:00';
document.getElementById('board-assign-end').value = '08:00';
hr.handleBoardAssignSubmit(ev);
check('BOARD: giờ mới sớm hơn giờ bắt đầu cũ -> bản cũ GIỮ NGUYÊN (13h00–17h30)', aT5.start === '13:00' && aT5.end === '17:30');

// Kéo thẻ (move) — hành vi cũ GIỮ NGUYÊN: dời aT5 sang px2 lúc 15h00 -> aT5.end = 15h00
document.getElementById('board-assign-movefrom').value = 'asg-t5';
document.getElementById('board-assign-pos').value = 'px2';
document.getElementById('board-assign-shiftidx').value = '0';
document.getElementById('board-assign-employee-id').value = 'empB';
document.getElementById('board-assign-start').value = '15:00';
document.getElementById('board-assign-end').value = '';
hr.handleBoardAssignSubmit(ev);
check('BOARD: kéo thẻ dời vị trí -> giờ kết thúc cũ = giờ bắt đầu mới (không đổi hành vi)', aT5.end === '15:00' && aT5.positionId === 'pkh2');

// ─── J. KÉO CHUỘT GIỮ + KÉO NGANG BẢNG BỐ TRÍ (10/10/2026) ─────────
// Cơ chế pointer (giữ + rê) trên NỀN board để cuộn ngang khi nhiều vị trí —
// không đụng kéo-thả chip (.slot draggable) hay bấm nút/ô trong board.
const boardFs = (await import('node:fs')).default;
const boardIdx = boardFs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const boardCss = boardFs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const boardEv  = boardFs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
check('PAN: events.js có handler pointerdown/pointermove trên #hr-board', /getElementById\('hr-board'\)[\s\S]{0,1200}?pointerdown/.test(boardEv) && /getElementById\('hr-board'\)[\s\S]{0,2400}?pointermove/.test(boardEv));
check('PAN: bỏ qua khi bắt đầu trên .slot / button (không phá kéo-thả + bấm)', boardEv.includes("closest('.slot, button, input, select, a')"));
check('PAN: ngưỡng 6px phân biệt bấm thường với kéo', boardEv.includes('Math.abs(dx) < 6'));
check('PAN: styles.css có cursor grab + is-drag-scrolling grabbing trên .board-grid', boardCss.includes('cursor: grab') && boardCss.includes('.board-grid.is-drag-scrolling { cursor: grabbing; }'));
check('PAN: hướng dẫn cuộn ngang chỉ hiển thị trong tooltip', /class="hr-board-help"[^>]*title="[^"]*rê ngang/.test(boardIdx));

// ─── K. GIỜ KẾT THÚC ĐỘNG, KHÔI PHỤC KHI XÓA + HC/TC ───────────
state.hrAssignments = [];
state.hrShifts = [];
state.hrBoardDept = 'Xưởng 2';
state.hrBoardDate = '2030-05-11';
state.hrAttendance = [];
function submitDynamicAssignment(date, positionId, start, end, shiftIdx = 0) {
  document.getElementById('board-assign-mode').value = '';
  document.getElementById('board-assign-movefrom').value = '';
  document.getElementById('board-assign-date').value = date;
  document.getElementById('board-assign-pos').value = positionId;
  document.getElementById('board-assign-shiftidx').value = String(shiftIdx);
  document.getElementById('board-assign-employee-id').value = 'empA';
  document.getElementById('board-assign-start').value = start;
  document.getElementById('board-assign-end').value = end;
  hr.handleBoardAssignSubmit(ev);
}
submitDynamicAssignment('2030-05-11', 'px2', '07:00', '');
submitDynamicAssignment('2030-05-11', 'pkh2', '17:30', '19:30');
const dynamicDay = state.hrAssignments.filter(a => a.date === '2030-05-11');
const dynamicBoardTimes = hr.hrAssignTimesOf('empA', '2030-05-11');
check('CHAIN: công đoạn trước nhận giờ bắt đầu của công đoạn sau', dynamicDay.length === 2 && dynamicDay.find(a => a.positionId === 'px2').end === '17:30');
check('CHAIN: ca hành chính 07:00–17:30 + 17:30–19:30 = 9h HC + 2h TC', (() => {
  const first = hr.hrSplitHoursHC('Xưởng 2', dynamicDay.find(a => a.positionId === 'px2').start, dynamicDay.find(a => a.positionId === 'px2').end, 0);
  const second = hr.hrSplitHoursHC('Xưởng 2', dynamicDay.find(a => a.positionId === 'pkh2').start, dynamicDay.find(a => a.positionId === 'pkh2').end, 0);
  return first.hc === 540 && first.tc === 0 && second.hc === 0 && second.tc === 120;
})());
check('CHAIN: giờ hiển thị và giờ tính công cùng nhận mốc kết thúc động', dynamicBoardTimes.length === 2 && dynamicBoardTimes[0].end === '17:30' && dynamicBoardTimes[1].start === '17:30' && dynamicBoardTimes[1].end === '19:30');
state.hrAttDate = '2030-05-11';
hr.renderHrAttendanceCard();
const dynamicAttendance = document.getElementById('hr-att-body').innerHTML;
check('CHAIN: chấm công ghi 9h HC + 2h TC cho ví dụ 17:30–19:30', dynamicAttendance.includes('HC <strong>9h</strong>') && dynamicAttendance.includes('TC <strong>2h</strong>'));
hr.renderHrBoard();
const repeatedBoard = document.getElementById('hr-board').innerHTML;
check('CHAIN: cả hai ô được đánh dấu nhân viên bố trí 2 công đoạn', (repeatedBoard.match(/slot filled repeated/g) || []).length === 2 && (repeatedBoard.match(/×2/g) || []).length === 2);
check('CHAIN: công đoạn nối tiếp không bị cảnh báo trùng giờ', !repeatedBoard.includes('slot filled conflict'));
submitDynamicAssignment('2030-05-11', 'px2', '17:30', '18:00');
check('CHAIN: cùng nhân viên cùng giờ bắt đầu ở vị trí khác bị chặn', state.hrAssignments.filter(a => a.date === '2030-05-11').length === 2);
state.hrAssignments.push({ id: 'legacy-overlap', date: '2030-05-11', department: 'Xưởng 2', positionId: 'px2', shiftIdx: 0, employeeId: 'empA', start: '17:30', end: '18:00' });
hr.renderHrBoard();
check('CHAIN: dữ liệu trùng giờ cũ được tô cảnh báo đỏ trên board', /class="slot filled[^"]*conflict/.test(document.getElementById('hr-board').innerHTML) && document.getElementById('hr-board').innerHTML.includes('Trùng giờ'));
state.hrAssignments = state.hrAssignments.filter(a => a.id !== 'legacy-overlap');
const dynamicNext = dynamicDay.find(a => a.positionId === 'pkh2');
hr.hrBoardRemoveAssign(dynamicNext.id);
check('CHAIN: xóa công đoạn sau khôi phục giờ gốc trống (= hết ca)', dynamicDay.find(a => a.positionId === 'px2').end === '' && !Object.prototype.hasOwnProperty.call(dynamicDay.find(a => a.positionId === 'px2'), '_hrEndBase'));

state.hrAssignments = [
  { id: 'legacy-cut', date: '2030-05-14', department: 'Xưởng 2', positionId: 'px2', shiftIdx: 0, employeeId: 'empA', start: '07:00', end: '09:00' },
  { id: 'legacy-next', date: '2030-05-14', department: 'Xưởng 2', positionId: 'pkh2', shiftIdx: 0, employeeId: 'empA', start: '09:00', end: '' }
];
hr.hrBoardRemoveAssign('legacy-next');
check('CHAIN: xóa lượt cũ đã bị cắt tự động khôi phục giả định hết ca', state.hrAssignments.length === 1 && state.hrAssignments[0].end === '');

// Xóa công đoạn giữa: nối lại công đoạn trước với công đoạn kế tiếp còn tồn tại,
// sau đó xóa công đoạn cuối sẽ khôi phục giờ ra gốc của công đoạn đầu.
state.hrAssignments = [];
submitDynamicAssignment('2030-05-12', 'px2', '07:00', '');
submitDynamicAssignment('2030-05-12', 'pkh2', '09:00', '12:00');
submitDynamicAssignment('2030-05-12', 'px2', '13:00', '14:00');
const chain = state.hrAssignments.filter(a => a.date === '2030-05-12');
const middle = chain.find(a => a.positionId === 'pkh2');
const last = chain.find(a => a.start === '13:00');
hr.hrBoardRemoveAssign(middle.id);
check('CHAIN: xóa công đoạn giữa nối mốc trước tới công đoạn còn lại', chain.find(a => a.start === '07:00').end === '13:00');
hr.hrBoardRemoveAssign(last.id);
check('CHAIN: xóa công đoạn cuối trả công đoạn đầu về hết ca', chain.find(a => a.start === '07:00').end === '');

state.hrAssignments = [];
state.hrShifts = [{ id: 'Xưởng 2', type: 'lamca', shifts: [
  { name: 'Ca ngày', start: '07:00', end: '19:00' },
  { name: 'Ca đêm', start: '19:00', end: '07:00' }
] }];
submitDynamicAssignment('2030-05-13', 'px2', '19:00', '', 1);
submitDynamicAssignment('2030-05-13', 'pkh2', '01:00', '02:00', 1);
const nightTimes = hr.hrAssignTimesOf('empA', '2030-05-13');
check('CHAIN: ca đêm sắp xếp 19:00 trước 01:00 và nối giờ qua nửa đêm', nightTimes.length === 2 && nightTimes[0].start === '19:00' && nightTimes[0].end === '01:00' && nightTimes[1].start === '01:00');
check('CHAIN: ca đêm qua nửa đêm tính TC/nightMin đúng, không bị nhầm sang ngày khác', (() => {
  const first = hr.hrSplitHoursHC('Xưởng 2', '19:00', '01:00', 1);
  const second = hr.hrSplitHoursHC('Xưởng 2', '01:00', '02:00', 1);
  return first.hc === 0 && second.hc === 0 && first.tc === 330 && second.tc === 30 && first.nightMin === 330 && second.nightMin === 30;
})());

// ─── L. CẢNH BÁO NHÂN VIÊN CHƯA ĐƯỢC BỐ TRÍ ───────────────────
const assignmentAlertIndex = boardIdx.indexOf('id="hr-board-assignment-alert"');
const departmentTabsIndex = boardIdx.indexOf('id="hr-board-dept-tabs"');
check('UNASSIGNED: cảnh báo nằm cùng hàng chọn ngày', assignmentAlertIndex >= 0 && assignmentAlertIndex < departmentTabsIndex && boardIdx.indexOf('id="hr-board-date"') < assignmentAlertIndex);
check('UNASSIGNED: có kiểu nút biểu tượng thu gọn trong styles.css', boardCss.includes('.hr-board-assignment-details summary'));
check('UNASSIGNED: ghi chú hướng dẫn chỉ còn tooltip', boardIdx.includes('class="hr-board-help"') && /class="hr-board-help"[^>]*title="/.test(boardIdx));
const assignmentAlertDate = '2030-05-13';
state.hrBoardDate = assignmentAlertDate;
state.hrBoardDept = 'Xưởng 2';
state.hrWorkCalendar = {};
state.hrEmployees = [
  { id: 'missing-x2', code: 'NV101', name: 'Chưa Xếp A', department: 'Xưởng 2', status: 'active' },
  { id: 'missing-x1', code: 'NV102', name: 'Chưa Xếp B', department: 'Xưởng 1', status: 'active' },
  { id: 'office', code: 'NV103', name: 'Nhân viên Văn phòng', department: 'văn phòng', status: 'active' },
  { id: 'quit', code: 'NV104', name: 'Đã nghỉ việc', department: 'QC', status: 'quit' },
  { id: 'on-leave', code: 'NV105', name: 'Đang nghỉ phép', department: 'QC', status: 'active' },
  { id: 'absent', code: 'NV106', name: 'Đã chấm vắng', department: 'Cơ Điện', status: 'active' },
  { id: 'assigned', code: 'NV107', name: 'Đã có việc', department: 'Xưởng 1', status: 'active' },
  { id: 'working-on-leave', code: 'NV108', name: 'Đi làm dù có đơn phép', department: 'QC', status: 'active' },
  { id: 'unknown-dept', code: 'NV109', name: 'Chưa rõ nhóm', department: 'Tổ Mới', status: 'active' }
];
state.hrAssignments = [
  { id: 'asg-assigned', date: assignmentAlertDate, department: 'Xưởng 2', positionId: 'px2', employeeId: 'assigned', start: '07:00', end: '' }
];
state.hrLeaves = [
  { id: 'leave-approved', employeeId: 'on-leave', from: assignmentAlertDate, to: assignmentAlertDate, status: 'approved' },
  { id: 'leave-working', employeeId: 'working-on-leave', from: assignmentAlertDate, to: assignmentAlertDate, status: 'approved' }
];
state.hrAttendance = [
  { id: 'att-absent', employeeId: 'absent', date: assignmentAlertDate, status: 'absent' },
  { id: 'att-working', employeeId: 'working-on-leave', date: assignmentAlertDate, status: 'work' }
];
hr.renderHrBoard();
let assignmentAlert = document.getElementById('hr-board-assignment-alert').innerHTML;
check('UNASSIGNED: đếm người thiếu trên toàn bộ bộ phận ngoài Văn phòng', assignmentAlert.includes('Chưa bố trí việc: 4/5'));
check('UNASSIGNED: hiện tên theo bộ phận, kể cả bộ phận mới', assignmentAlert.includes('Chưa Xếp A') && assignmentAlert.includes('Chưa Xếp B') && assignmentAlert.includes('Chưa rõ nhóm') && assignmentAlert.includes('Tổ Mới'));
check('UNASSIGNED: bỏ Văn phòng, nghỉ việc, nghỉ phép, chấm vắng và người đã có việc', !assignmentAlert.includes('Nhân viên Văn phòng') && !assignmentAlert.includes('Đã nghỉ việc') && !assignmentAlert.includes('Đang nghỉ phép') && !assignmentAlert.includes('Đã chấm vắng') && !assignmentAlert.includes('Đã có việc'));
check('UNASSIGNED: người được chấm đi làm vẫn phải có việc dù có đơn phép', assignmentAlert.includes('Đi làm dù có đơn phép'));
check('UNASSIGNED: chỉ hiện nút biểu tượng, danh sách đóng đến khi bấm', /<details class="hr-board-assignment-details">/.test(assignmentAlert) && assignmentAlert.includes('<summary') && !/<details[^>]*\sopen/.test(assignmentAlert));

state.hrAssignments.push({
  id: 'asg-missing-x2', date: assignmentAlertDate, department: 'Xưởng 2', positionId: 'px2',
  employeeId: 'missing-x2', start: '07:00', end: ''
});
hr.renderHrBoard();
assignmentAlert = document.getElementById('hr-board-assignment-alert').innerHTML;
check('UNASSIGNED: đổi phân công cập nhật cảnh báo ngay', assignmentAlert.includes('Chưa bố trí việc: 3/5') && !assignmentAlert.includes('Chưa Xếp A'));

hr.hrBoardSetDate('2030-05-12');
assignmentAlert = document.getElementById('hr-board-assignment-alert').innerHTML;
check('UNASSIGNED: ngày nghỉ theo lịch không hiện cảnh báo', assignmentAlert === '');
state.hrWorkCalendar = {
  '2030-05': { weekdaysOff: [0], restDays: [], workDays: ['2030-05-12'] }
};
hr.renderHrBoard();
assignmentAlert = document.getElementById('hr-board-assignment-alert').innerHTML;
check('UNASSIGNED: ngày làm bù theo lịch vẫn được kiểm tra', assignmentAlert.includes('Chưa bố trí việc: 7/7'));

// ─── M. SĨ SỐ THEO NGÀY VÀ ĐẾM NGƯỜI DUY NHẤT ─────────────────
state.hrBoardDate = '2030-05-13';
state.hrEmployees = [
  { id: 'x2-current', department: 'Xưởng 2', status: 'active', joinDate: '2030-01-01' },
  { id: 'x2-future', department: 'Xưởng 2', status: 'active', joinDate: '2030-05-14' },
  { id: 'x2-quit-before', department: 'Xưởng 2', status: 'quit', joinDate: '2020-01-01', quitDate: '2030-05-12' },
  { id: 'x2-quit-today', department: 'Xưởng 2', status: 'quit', joinDate: '2020-01-01', quitDate: '2030-05-13' }
];
state.hrLeaves = [];
state.hrAttendance = [];
state.hrAssignments = [
  { id: 'asg-current-a', date: '2030-05-13', department: 'Xưởng 2', positionId: 'px2', employeeId: 'x2-current', start: '07:00', end: '09:00' },
  { id: 'asg-current-b', date: '2030-05-13', department: 'Xưởng 2', positionId: 'pkh2', employeeId: 'x2-current', start: '09:00', end: '' },
  { id: 'asg-quit-today', date: '2030-05-13', department: 'Xưởng 2', positionId: 'px2', employeeId: 'x2-quit-today', start: '07:00', end: '' },
  { id: 'asg-future', date: '2030-05-14', department: 'Xưởng 2', positionId: 'px2', employeeId: 'x2-future', start: '07:00', end: '' }
];
hr.renderHrBoard();
check('BOARD: sĩ số trong ngày tính ngày vào làm và ngày nghỉ việc', document.getElementById('hr-board-count').innerHTML.includes('2</strong>/2 người'));
hr.hrBoardSetDate('2030-05-14');
check('BOARD: sĩ số cập nhật khi nhân viên mới bắt đầu làm', document.getElementById('hr-board-count').innerHTML.includes('1</strong>/2 người'));

console.log(`\nWYNIK: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
