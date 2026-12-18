// tests/hr-overtime.test.mjs — Kiểm thử thẻ "Đăng Ký Tăng Ca" (tab Nhân Sự):
// tạo đăng ký (giờ DỰ KIẾN), duyệt CHỈ Admin/Manager, giờ TC THỰC TẾ tự tính
// từ Bảng bố trí vị trí theo ngày (hrAssignments) — không lưu cứng.
'use strict';
import fs from 'node:fs';

// ─── Stubs môi trường (giống hr-cards.test.mjs) ─────────────────
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {}, children: [],
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { el.children.push(c); return c; }, removeChild(c) { const i = el.children.indexOf(c); if (i >= 0) el.children.splice(i, 1); return c; },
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
global.matchMedia = () => ({ matches: false, media: '', addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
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
global.alert = () => {};
let confirmMessages = [];
global.confirm = (message) => { confirmMessages.push(String(message || '')); return true; };
let promptResult = '';
const promptCalls = [];
global.prompt = (message) => { promptCalls.push(String(message || '')); return promptResult; };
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

// ─── KHUNG CHẠY TEST ──────────────────────────────────────────
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name); }
}


const { state, STORAGE_KEY_HR_OVERTIMES, STORAGE_KEY_RATE_APPROVALS, APP_VERSION } = await import('../js/state.js');
const hr = await import('../js/hr.js');
const cloud = await import('../js/cloud.js');
cloud.setReleaseMetadata({ checked: true, approved: true, buildId: APP_VERSION, status: 'approved' });

state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
state.activeView = 'hr-view';
state.hrEmployees = [
  { id: 'empA', code: 'NV001', name: 'Nguyễn Văn A', department: 'Xưởng 1', status: 'active', skills: [], position: '' },
  { id: 'empB', code: 'NV002', name: 'Trần Thị B',   department: 'Xưởng 2', status: 'active', skills: [], position: '' }
];
state.hrPositions = [{ id: 'px1', name: 'Ép ván', department: 'Xưởng 1', note: '' }];
state.hrOvertimes = [];
state.hrAssignments = [];
state.hrShifts = [];
function setField(id, v) { document.getElementById(id).value = v; }

// ─── DUYỆT ĐƠN NGHỈ: BẢN TRẠNG THÁI MỚI THẮNG BẢN CHỜ CŨ ─────────
state.hrLeaves = [{
  id: 'leave-approve', employeeId: 'empA', type: 'Nghỉ phép',
  from: '2024-06-10', to: '2024-06-10', days: 1, status: 'pending',
  createdAt: '2024-06-01T00:00:00.000Z'
}];
const stalePendingLeave = { ...state.hrLeaves[0] };
hr.approveLeave(stalePendingLeave.id);
cloud.mergeRemoteIntoLocal({
  hrLeaves: [{ ...stalePendingLeave, updatedAt: '2024-01-01T00:00:00.000Z' }]
}, false, false, { mergeNewer: true });
check('LEAVE: duyệt ghi updatedAt mới hơn và không bị bản chờ cũ đồng bộ đè',
  state.hrLeaves[0].status === 'approved'
  && !!state.hrLeaves[0].updatedAt
  && cloud.recCompare(state.hrLeaves[0], stalePendingLeave) > 0);

state.hrLeaves = [{
  id: 'leave-reject', employeeId: 'empB', type: 'Ốm',
  from: '2024-06-10', to: '2024-06-10', days: 1, status: 'pending',
  createdAt: '2024-06-01T00:00:00.000Z'
}];
const stalePendingRejectedLeave = { ...state.hrLeaves[0] };
hr.rejectLeave(stalePendingRejectedLeave.id);
cloud.mergeRemoteIntoLocal({
  hrLeaves: [{ ...stalePendingRejectedLeave, updatedAt: '2024-01-01T00:00:00.000Z' }]
}, false, false, { mergeNewer: true });
check('LEAVE: từ chối ghi updatedAt mới hơn và không bị bản chờ cũ đồng bộ đè',
  state.hrLeaves[0].status === 'rejected'
  && !!state.hrLeaves[0].updatedAt
  && cloud.recCompare(state.hrLeaves[0], stalePendingRejectedLeave) > 0);

// ─── A. EDITOR GỬI ĐĂNG KÝ (được phép) ──────────────────────────
state.currentUser = { username: 'ed', role: 'editor', fullname: 'Kế Toán', editTabs: ['hr'], allowAdvanced: false };
setField('ot-employee', 'Nguyễn Văn A'); setField('ot-employee-id', 'empA');
setField('ot-date', '2024-06-06'); setField('ot-start', '17:30'); setField('ot-end', '19:30');
setField('ot-reason', 'Gấp đơn hàng');
hr.handleOvertimeSubmit({ preventDefault(){} });
check('OT: editor gửi được đăng ký (1 đơn, chờ duyệt)', state.hrOvertimes.length === 1 && state.hrOvertimes[0].status === 'pending');
const ot = state.hrOvertimes[0];
check('OT: giờ dự kiến lưu đúng (17:30→19:30, 120 phút)', ot.start === '17:30' && ot.end === '19:30' && ot.plannedMin === 120);
check('OT: localStorage đã ghi', JSON.parse(storeBacking.get(STORAGE_KEY_HR_OVERTIMES) || '[]').length === 1);
const overtimeHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const overtimeEvents = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const overtimeMain = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
check('OT: modal điều chỉnh nằm ngoài form đăng ký gốc và có trường lý do bắt buộc',
  overtimeHtml.includes('id="modal-overtime-amendment"')
  && /id="ot-amend-why"[^>]*required/.test(overtimeHtml)
  && overtimeHtml.indexOf('id="modal-overtime-amendment"')
    > overtimeHtml.indexOf('</form>', overtimeHtml.indexOf('id="ot-form"')));
check('OT: modal đồng bộ nằm sau modal điều chỉnh và có đầy đủ DOM điều khiển',
  overtimeHtml.indexOf('id="modal-overtime-sync"')
    > overtimeHtml.indexOf('id="modal-overtime-amendment"')
  && overtimeHtml.includes('id="ot-sync-title"')
  && overtimeHtml.includes('id="ot-sync-id"')
  && overtimeHtml.includes('id="ot-sync-summary"')
  && overtimeHtml.includes('id="ot-sync-body"')
  && overtimeHtml.includes('id="ot-sync-cancel"')
  && overtimeHtml.includes('id="ot-sync-apply"')
  && overtimeHtml.includes('id="btn-close-overtime-sync"'));
check('OT: submit/đóng modal và các thao tác audit được nối tới app',
  overtimeEvents.includes("safeOn('ot-amend-form', 'submit', handleOvertimeAmendmentSubmit)")
  && overtimeEvents.includes("safeOn('ot-sync-cancel', 'click', closeOvertimeSyncModal)")
  && overtimeEvents.includes("safeOn('btn-close-overtime-sync', 'click', closeOvertimeSyncModal)")
  && overtimeEvents.includes("safeOn('ot-sync-apply', 'click', applyOvertimeSyncFromModal)")
  && overtimeMain.includes('hrApproveOvertimeAmendment: approveOvertimeAmendment')
  && overtimeMain.includes('hrApplyOvertimeSync: applyOvertimeSyncFromModal')
  && overtimeMain.includes('hrCloseOvertimeSync: closeOvertimeSyncModal')
  && overtimeMain.includes('hrCancelOvertime: cancelOvertime'));

// ─── B. GIỜ THỰC TẾ: chưa có trên Bảng bố trí → 0 ───────────────
check('OT: chưa có trên Bảng bố trí -> TC thực tế = 0', hr.overtimeActualMin(ot) === 0);
hr.renderHrView();
check('OT: bảng hiển thị "chưa có"', document.getElementById('hr-ot-body').innerHTML.includes('chưa có'));
check('OT: licznik thẻ mini = 1 chờ duyệt', document.getElementById('hr-mini-count-ot').textContent === '1 chờ duyệt');

// ─── C. SỰ CỐ KÉO DÀI CA: cập nhật giờ thật trên Bảng bố trí ────
// Xưởng 1 hành chính 07:00–17:30 (nghỉ trưa 11:30–13:00):
// làm 07:00–19:00 = 12h -> HC 9h + nghỉ trưa 1h30 -> TC = 1h30 (90 phút)
state.hrAssignments = [{ id: 'a1', date: '2024-06-06', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '07:00', end: '19:00', shiftIdx: 0 }];
check('OT: TC thực tế = 90 phút (1h30) tự tính từ Bảng bố trí', hr.overtimeActualMin(ot) === 90);
hr.renderHrView();
check('OT: bảng hiển thị "TC 1h30"', document.getElementById('hr-ot-body').innerHTML.includes('1h30'));
check('OT: giờ dự kiến 19h30 KHÔNG bị đè (hiển thị riêng, định dạng 19h30)', document.getElementById('hr-ot-body').innerHTML.includes('19h30'));
// Sửa lại giờ do sự cố (kéo thêm): 07:00–20:00 -> TC = 2h30
state.hrAssignments[0].end = '20:00';
check('OT: sửa giờ trên Bảng bố trí -> TC thực tế tự cập nhật 150 phút', hr.overtimeActualMin(ot) === 150);

// ─── D. QUYỀN: editor KHÔNG duyệt/xóa được ──────────────────────
hr.approveOvertime(ot.id);
check('OT: editor duyệt -> bị chặn (vẫn pending)', ot.status === 'pending');
hr.deleteOvertime(ot.id);
check('OT: editor xóa -> bị chặn (còn 1 đơn)', state.hrOvertimes.length === 1);
hr.renderHrView();
check('OT: editor thấy Yêu cầu sửa thay vì Sửa đơn',
  document.getElementById('hr-ot-body').innerHTML.includes('Yêu cầu sửa')
  && !document.getElementById('hr-ot-body').innerHTML.includes('Sửa đơn'));
// Manager duyệt được
state.currentUser = { username: 'ql', role: 'manager', fullname: 'Ban Quản Lý', editTabs: [], allowAdvanced: true };
const managerSelfOt = {
  id: 'ot-manager-self', employeeId: 'empB', date: '2024-06-10',
  start: '17:00', end: '19:00', plannedMin: 120, reason: 'Đơn do Manager tạo',
  status: 'pending', createdBy: { uid: 'ql', email: 'ql', name: 'Ban Quản Lý' }, auditTrail: []
};
state.hrOvertimes.push(managerSelfOt);
hr.approveOvertime(managerSelfOt.id);
promptCalls.length = 0;
promptResult = 'Manager tự từ chối';
hr.rejectOvertime(managerSelfOt.id);
check('OT: Manager không được tự duyệt/tự từ chối đơn do chính mình tạo',
  managerSelfOt.status === 'pending'
  && !managerSelfOt.auditTrail.some(e => e && (e.action === 'approved' || e.action === 'rejected'))
  && promptCalls.length === 0);
state.hrOvertimes = state.hrOvertimes.filter(o => o && o.id !== managerSelfOt.id);

const stalePendingOt = { ...ot, updatedAt: '2024-01-01T00:00:00.000Z' };
hr.approveOvertime(ot.id);
cloud.mergeRemoteIntoLocal({ hrOvertimes: [stalePendingOt] }, false, false, { mergeNewer: true });
check('OT: manager duyệt -> bản chờ cũ đồng bộ không ghi đè',
  ot.status === 'approved' && ot.approvedBy === 'Ban Quản Lý'
  && cloud.recCompare(ot, stalePendingOt) > 0);
check('OT: submit và duyệt có người thực hiện trong nhật ký', ot.auditTrail.length === 2
  && ot.auditTrail[0].action === 'submitted' && ot.auditTrail[1].action === 'approved');
hr.renderHrView();
check('OT: approver thấy Sửa đơn thay vì Yêu cầu sửa',
  document.getElementById('hr-ot-body').innerHTML.includes('Sửa đơn')
  && !document.getElementById('hr-ot-body').innerHTML.includes('Yêu cầu sửa'));

// ─── G. ĐỒNG BỘ GIỜ KẾT THÚC & QUYỀN SỞ HỮU DUY NHẤT ──────────
const syncAssignmentsBefore = state.hrAssignments.slice();
const syncAssignment = {
  id: 'a-sync', date: '2024-07-01', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '', endSource: 'manual'
};
state.hrAssignments = [syncAssignment];
const otSync1 = { id: 'ot-sync-1', employeeId: 'empA', date: '2024-07-01', end: '19:30', status: 'approved' };
const syncProposal1 = hr.overtimeAssignmentProposal(otSync1);
hr.openOvertimeSyncModal(otSync1, syncProposal1);
check('OT: modal đồng bộ populate DOM và đánh dấu đơn đang chờ',
  document.getElementById('ot-sync-id').value === 'ot-sync-1'
  && document.getElementById('modal-overtime-sync').classList.contains('show')
  && window.__pendingOtSync.ot.id === 'ot-sync-1');
const syncApply1 = hr.applyOvertimeSyncFromModal();
check('OT: áp dụng đồng bộ cập nhật phân công cuối và giữ owner duy nhất',
  syncApply1.ok && syncAssignment.end === '19:30'
  && syncAssignment.endSource === 'overtime' && syncAssignment.overtimeId === 'ot-sync-1');
const otSync2 = { id: 'ot-sync-2', employeeId: 'empA', date: '2024-07-01', end: '20:00', status: 'approved' };
hr.openOvertimeSyncModal(otSync2, hr.overtimeAssignmentProposal(otSync2));
const syncApply2 = hr.applyOvertimeSyncFromModal();
check('OT: đơn tăng ca thứ hai không ghi đè owner của đơn trước',
  !syncApply2.ok && syncApply2.reason === 'conflict'
  && syncAssignment.end === '19:30' && syncAssignment.overtimeId === 'ot-sync-1');
const otSyncNoAssignment = { id: 'ot-sync-none', employeeId: 'empB', date: '2024-07-02', end: '19:00', status: 'approved' };
state.hrAssignments = [];
hr.openOvertimeSyncModal(otSyncNoAssignment, hr.overtimeAssignmentProposal(otSyncNoAssignment));
const syncNoAssignment = hr.applyOvertimeSyncFromModal();
check('OT: không có phân công thì không tạo dòng mới',
  !syncNoAssignment.ok && syncNoAssignment.reason === 'no_assignment'
  && state.hrAssignments.length === 0);

const ownerConflictEnd = {
  id: 'a-owner-conflict-end', date: '2024-07-02', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '19:00', endSource: 'manual', overtimeId: 'ot-owner-a'
};
state.hrAssignments = [ownerConflictEnd];
const ownerConflictOtEnd = { id: 'ot-owner-b', employeeId: 'empA', date: '2024-07-02', start: '17:00', end: '19:00', status: 'approved' };
check('OT: owner khác luôn conflict dù end trùng otEnd',
  hr.overtimeAssignmentProposal(ownerConflictOtEnd).type === 'conflict');

const ownerConflictManual = {
  id: 'a-owner-conflict-manual', date: '2024-07-02', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'manual', overtimeId: 'ot-owner-a'
};
state.hrAssignments = [ownerConflictManual];
const ownerConflictManualOt = { id: 'ot-owner-b', employeeId: 'empA', date: '2024-07-02', start: '17:00', end: '19:00', status: 'approved' };
check('OT: owner khác luôn conflict dù end thủ công',
  hr.overtimeAssignmentProposal(ownerConflictManualOt).type === 'conflict');

const ownerSameUpdate = {
  id: 'a-owner-same', date: '2024-07-02', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'overtime', overtimeId: 'ot-owner-a'
};
state.hrAssignments = [ownerSameUpdate];
const ownerSameOt = { id: 'ot-owner-a', employeeId: 'empA', date: '2024-07-02', start: '17:00', end: '20:00', status: 'approved' };
check('OT: owner trùng được phép update',
  hr.overtimeAssignmentProposal(ownerSameOt).type === 'update');

const manualEndAtStart = {
  id: 'a-manual-start', date: '2024-07-04', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
};
state.hrAssignments = [manualEndAtStart];
const otManualStart = { id: 'ot-manual-start', employeeId: 'empA', date: '2024-07-04', start: '17:00', end: '19:00', status: 'approved' };
const proposalManualStart = hr.overtimeAssignmentProposal(otManualStart);
check('OT: giờ kết thúc thủ công bằng giờ bắt đầu TC là update',
  proposalManualStart.type === 'update');
const applyManualStart = hr.applyOvertimeAssignmentSync(otManualStart);
check('OT: áp dụng TC với end 17→19 và lưu nguồn gốc thủ công',
  applyManualStart.ok && manualEndAtStart.end === '19:00'
  && manualEndAtStart.endSource === 'overtime'
  && manualEndAtStart.overtimeId === 'ot-manual-start'
  && manualEndAtStart.overtimeEndOriginal === '17:00'
  && manualEndAtStart.overtimeEndSourceOriginal === 'manual');

const manualEndAtOtEnd = {
  id: 'a-manual-end', date: '2024-07-05', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '19:00', endSource: 'manual'
};
state.hrAssignments = [manualEndAtOtEnd];
const otManualEnd = { id: 'ot-manual-end', employeeId: 'empA', date: '2024-07-05', start: '17:00', end: '19:00', status: 'approved' };
const proposalManualEnd = hr.overtimeAssignmentProposal(otManualEnd);
check('OT: giờ kết thúc thủ công bằng giờ kết thúc TC là update',
  proposalManualEnd.type === 'update');
const applyManualEnd = hr.applyOvertimeAssignmentSync(otManualEnd);
check('OT: áp dụng TC với end đã bằng 19 không đổi giờ thì không chiếm owner',
  applyManualEnd.ok && manualEndAtOtEnd.end === '19:00'
  && manualEndAtOtEnd.endSource === 'manual'
  && !manualEndAtOtEnd.overtimeId
  && manualEndAtOtEnd.overtimeEndOriginal === undefined
  && manualEndAtOtEnd.overtimeEndSourceOriginal === undefined);

const manualEndMismatch = {
  id: 'a-manual-mismatch', date: '2024-07-06', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'manual'
};
state.hrAssignments = [manualEndMismatch];
const otManualMismatch = { id: 'ot-manual-mismatch', employeeId: 'empA', date: '2024-07-06', start: '17:00', end: '19:00', status: 'approved' };
const proposalManualMismatch = hr.overtimeAssignmentProposal(otManualMismatch);
check('OT: end thủ công 18 không khớp 17–19 thì update',
  proposalManualMismatch.type === 'update');
const applyManualMismatch = hr.applyOvertimeAssignmentSync(otManualMismatch);
check('OT: end thủ công 18 được áp dụng thành 19',
  applyManualMismatch.ok
  && manualEndMismatch.end === '19:00'
  && manualEndMismatch.endSource === 'overtime'
  && manualEndMismatch.overtimeId === 'ot-manual-mismatch'
  && manualEndMismatch.overtimeEndOriginal === '18:00'
  && manualEndMismatch.overtimeEndSourceOriginal === 'manual');

const legacyManualMismatch = {
  id: 'a-legacy-manual-mismatch', date: '2024-07-07', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00'
};
state.hrAssignments = [legacyManualMismatch];
const otLegacyManualMismatch = { id: 'ot-legacy-manual-mismatch', employeeId: 'empA', date: '2024-07-07', start: '17:00', end: '19:00', status: 'approved' };
check('OT: end legacy thiếu nguồn được coi là thủ công và update',
  hr.overtimeAssignmentProposal(otLegacyManualMismatch).type === 'update');

const machineEndMismatch = {
  id: 'a-machine-mismatch', date: '2024-07-08', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'machine'
};
state.hrAssignments = [machineEndMismatch];
const otMachineMismatch = { id: 'ot-machine-mismatch', employeeId: 'empA', date: '2024-07-08', start: '17:00', end: '19:00', status: 'approved' };
const proposalMachineMismatch = hr.overtimeAssignmentProposal(otMachineMismatch);
// Yêu cầu mới: chưa có owner thì cho phép update kể cả endSource='machine'.
check('OT: end máy 18 chưa có owner thì update (không conflict)',
  proposalMachineMismatch.type === 'update');
const applyMachineMismatch = hr.applyOvertimeAssignmentSync(otMachineMismatch);
check('OT: end máy được apply thành 19 và nhận owner',
  applyMachineMismatch.ok
  && machineEndMismatch.end === '19:00'
  && machineEndMismatch.endSource === 'overtime'
  && machineEndMismatch.overtimeId === 'ot-machine-mismatch');

state.hrPositions = [
  { id: 'px1', name: 'Ép ván', department: 'Xưởng 1', note: '' },
  { id: 'px2', name: 'Bào ván', department: 'Xưởng 1', note: '' }
];
state.hrAssignments = [
  { id: 'a-pos-px1', date: '2024-07-09', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual' },
  { id: 'a-pos-px2-last', date: '2024-07-09', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '15:00', end: '18:00', endSource: 'manual' }
];
const otPositionId = { id: 'ot-position-id', employeeId: 'empA', date: '2024-07-09', start: '17:00', end: '19:00', status: 'approved', overtimePositionId: 'px1', overtimePositionName: 'Ép ván' };
const proposalPositionId = hr.overtimeAssignmentProposal(otPositionId);
check('OT: positionId khớp phân công Ép ván thay vì phân công dòng cuối',
  proposalPositionId.type === 'update' && proposalPositionId.assignmentId === 'a-pos-px1');
const otPositionName = { id: 'ot-position-name', employeeId: 'empA', date: '2024-07-09', start: '17:00', end: '19:00', status: 'approved', overtimePositionName: 'Ép ván' };
check('OT: khi không có positionId thì khớp tên vị trí',
  hr.overtimeAssignmentProposal(otPositionName).assignmentId === 'a-pos-px1');
const otPositionMissing = { id: 'ot-position-missing', employeeId: 'empA', date: '2024-07-09', start: '17:00', end: '19:00', status: 'approved', overtimePositionId: 'px-missing', overtimePositionName: 'Vị trí không tồn tại' };
const proposalPositionMissing = hr.overtimeAssignmentProposal(otPositionMissing);
check('OT: vị trí tăng ca không khớp nhưng có phân công trong ngày thì fallback update dòng cuối',
  proposalPositionMissing.type === 'update'
  && proposalPositionMissing.assignmentId === 'a-pos-px2-last');

state.hrAssignments = [{
  id: 'a-restore', date: '2024-07-03', employeeId: 'empA', start: '07:00', end: '19:30',
  endSource: 'overtime', overtimeId: 'ot-sync-1',
  overtimeEndOriginal: '', overtimeEndSourceOriginal: 'manual'
}];
const restored = hr.overtimeRestoreAssignment({ id: 'ot-sync-1', employeeId: 'empA', date: '2024-07-03' });
check('OT: khôi phục bỏ owner và metadata gốc',
  restored === 1 && state.hrAssignments[0].end === ''
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId
  && state.hrAssignments[0].overtimeEndOriginal === undefined
  && state.hrAssignments[0].overtimeEndSourceOriginal === undefined);

const restoreMissingSource = [{
  id: 'a-restore-missing-source', date: '2024-07-03', employeeId: 'empA', start: '07:00', end: '19:30',
  endSource: 'overtime', overtimeId: 'ot-restore-missing-source',
  overtimeEndOriginal: '18:00'
}];
state.hrAssignments = restoreMissingSource;
const restoredMissingSource = hr.overtimeRestoreAssignment({
  id: 'ot-restore-missing-source', employeeId: 'empA', date: '2024-07-03'
});
check('OT: restore thiếu source gốc giữ end exact và chuyển source manual',
  restoredMissingSource === 1
  && restoreMissingSource[0].end === '18:00'
  && restoreMissingSource[0].endSource === 'manual'
  && !restoreMissingSource[0].overtimeId
  && restoreMissingSource[0].overtimeEndOriginal === undefined
  && restoreMissingSource[0].overtimeEndSourceOriginal === undefined);

const restoreMissingEnd = [{
  id: 'a-restore-missing-end', date: '2024-07-03', employeeId: 'empA', start: '07:00', end: '19:30',
  endSource: 'overtime', overtimeId: 'ot-restore-missing-end',
  overtimeEndSourceOriginal: 'machine'
}];
state.hrAssignments = restoreMissingEnd;
const restoredMissingEnd = hr.overtimeRestoreAssignment({
  id: 'ot-restore-missing-end', employeeId: 'empA', date: '2024-07-03'
});
check('OT: restore thiếu end gốc giữ end hiện tại và đổi manual, không đoán giờ',
  restoredMissingEnd === 1
  && restoreMissingEnd[0].end === '19:30'
  && restoreMissingEnd[0].endSource === 'manual'
  && !restoreMissingEnd[0].overtimeId
  && restoreMissingEnd[0].overtimeEndOriginal === undefined
  && restoreMissingEnd[0].overtimeEndSourceOriginal === undefined);

const restoreMissingBoth = [{
  id: 'a-restore-missing-both', date: '2024-07-03', employeeId: 'empA', start: '07:00', end: '19:30',
  endSource: 'overtime', overtimeId: 'ot-restore-missing-both'
}];
state.hrAssignments = restoreMissingBoth;
const restoredMissingBoth = hr.overtimeRestoreAssignment({
  id: 'ot-restore-missing-both', employeeId: 'empA', date: '2024-07-03'
});
const restoredMissingBothAgain = hr.overtimeRestoreAssignment({
  id: 'ot-restore-missing-both', employeeId: 'empA', date: '2024-07-03'
});
check('OT: restore legacy thiếu cả metadata giữ end, manual, bỏ owner và guard repeat',
  restoredMissingBoth === 1
  && restoredMissingBothAgain === 0
  && restoreMissingBoth[0].end === '19:30'
  && restoreMissingBoth[0].endSource === 'manual'
  && !restoreMissingBoth[0].overtimeId
  && restoreMissingBoth[0].overtimeEndOriginal === undefined
  && restoreMissingBoth[0].overtimeEndSourceOriginal === undefined);

state.hrAssignments = syncAssignmentsBefore;

// ─── E. ĐIỀU CHỈNH CÓ LÝ DO, CHỜ NGƯỜI KHÁC DUYỆT ────────────────
state.currentUser = { username: 'ed', role: 'editor', fullname: 'Kế Toán', editTabs: ['hr'], allowAdvanced: false };
hr.requestOvertimeAmendment(ot.id);
setField('ot-amend-date', '2024-06-07');
setField('ot-amend-start', '17:00'); setField('ot-amend-end', '20:00');
setField('ot-amend-reason', 'Chốt lại giờ dự kiến');
setField('ot-amend-why', 'Điều chỉnh theo phiếu xác nhận của quản đốc');
hr.handleOvertimeAmendmentSubmit({ preventDefault(){} });
const amendment = ot.amendments[0];
check('OT: yêu cầu điều chỉnh có người gửi/lý do, đơn gốc chưa đổi',
  amendment.status === 'pending' && amendment.requestedBy.name === 'Kế Toán'
  && amendment.reason.length > 0 && ot.date === '2024-06-06');
hr.approveOvertimeAmendment(ot.id, amendment.id);
check('OT: người yêu cầu không tự duyệt được điều chỉnh', amendment.status === 'pending');
state.currentUser = { username: 'admin2', role: 'admin', fullname: 'Quản Trị 2', editTabs: [], allowAdvanced: true };
state.hrAssignments = [{
  id: 'a-amend-old', date: '2024-06-06', employeeId: 'empA', start: '07:00', end: '19:30',
  endSource: 'overtime', overtimeId: ot.id,
  overtimeEndOriginal: '18:00', overtimeEndSourceOriginal: 'manual'
}];
hr.approveOvertimeAmendment(ot.id, amendment.id);
check('OT: người khác duyệt áp dụng đề xuất, giữ audit trước/sau',
  amendment.status === 'approved' && ot.date === '2024-06-07'
  && ot.auditTrail.some(e => e.action === 'amendment_approved' && e.before.date === '2024-06-06' && e.after.date === '2024-06-07'));
check('OT: duyệt điều chỉnh khôi phục owner ở ngày gốc trước mở proposal mới',
  state.hrAssignments[0].date === '2024-06-06'
  && state.hrAssignments[0].end === '18:00'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId);

// ─── E2. ADMIN SỬA TRỰC TIẾP TRÊN MODAL EXISTING ────────────────
state.hrAssignments = [{
  id: 'a-direct-approved', date: '2024-06-07', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '19:30', endSource: 'manual'
}];
const directCreator = ot.createdBy ? JSON.parse(JSON.stringify(ot.createdBy)) : null;
hr.requestOvertimeAmendment(ot.id);
check('OT: approver mở modal sửa trực tiếp thay vì modal yêu cầu',
  document.getElementById('modal-overtime').classList.contains('show')
  && document.getElementById('ot-edit-id').value === ot.id
  && !document.getElementById('modal-overtime-amendment').classList.contains('show'));
setField('ot-date', '2024-06-07');
setField('ot-start', '17:30'); setField('ot-end', '21:00');
setField('ot-reason', 'Sửa trực tiếp theo quyết định Ban lãnh đạo');
setField('ot-overtime-position', 'px1');
hr.handleOvertimeSubmit({ preventDefault(){} });
check('OT: admin sửa trực tiếp đơn đã duyệt, giữ status/employee/creator',
  ot.status === 'approved'
  && ot.employeeId === 'empA'
  && JSON.stringify(ot.createdBy) === JSON.stringify(directCreator)
  && ot.start === '17:30' && ot.end === '21:00'
  && ot.reason === 'Sửa trực tiếp theo quyết định Ban lãnh đạo'
  && ot.overtimePositionId === 'px1' && ot.overtimePositionName === 'Ép ván'
  && ot.auditTrail.some(e => e.action === 'amendment_direct'));
check('OT: sửa trực tiếp đơn đã duyệt đồng bộ phân công',
  state.hrAssignments[0].end === '21:00'
  && state.hrAssignments[0].endSource === 'overtime'
  && state.hrAssignments[0].overtimeId === ot.id);

const pendingDirect = {
  id: 'ot-direct-pending', employeeId: 'empB', date: '2024-06-11',
  start: '17:00', end: '19:00', plannedMin: 120, reason: 'Đơn chờ duyệt',
  status: 'pending', createdAt: '2024-06-10T00:00:00.000Z', updatedAt: '2024-06-10T00:00:00.000Z',
  createdBy: { name: 'Kế Toán', email: 'ed' }, auditTrail: []
};
state.hrOvertimes.push(pendingDirect);
hr.requestOvertimeAmendment(pendingDirect.id);
setField('ot-date', '2024-06-11');
setField('ot-start', '18:00'); setField('ot-end', '20:30');
setField('ot-reason', 'Admin sửa đơn chờ duyệt');
hr.handleOvertimeSubmit({ preventDefault(){} });
check('OT: admin sửa trực tiếp đơn chờ duyệt mà không tạo yêu cầu',
  pendingDirect.status === 'pending'
  && pendingDirect.start === '18:00' && pendingDirect.end === '20:30'
  && pendingDirect.auditTrail.some(e => e.action === 'amendment_direct')
  && pendingDirect.createdBy.email === 'ed');

// Hủy thay cho xóa cứng, bắt buộc lý do và giữ bản ghi.
state.currentUser = { username: 'ql', role: 'manager', fullname: 'Ban Quản Lý', editTabs: [], allowAdvanced: true };
promptResult = 'Đơn được thay bằng phiếu mới';
state.hrAssignments = [{
  id: 'a-cancel-owned', date: '2024-06-07', employeeId: 'empA', start: '07:00', end: '20:00',
  endSource: 'overtime', overtimeId: ot.id,
  overtimeEndOriginal: '18:00', overtimeEndSourceOriginal: 'manual'
}];
hr.deleteOvertime(ot.id);
check('OT: hủy có lý do giữ bản ghi và lịch sử, không tạo tombstone',
  state.hrOvertimes.some(o => o && o.id === ot.id && o.status === 'cancelled')
  && ot.auditTrail.at(-1).action === 'cancelled'
  && ot.auditTrail.at(-1).reason === promptResult
  && !(state.deletedIds.hrOvertimes || {})[ot.id]);
check('OT: hủy đơn khôi phục giờ/nguồn phân công và bỏ owner',
  state.hrAssignments[0].end === '18:00'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId
  && state.hrAssignments[0].overtimeEndOriginal === undefined);
check('OT: trạng thái hủy và audit được lưu cục bộ',
  JSON.parse(storeBacking.get(STORAGE_KEY_HR_OVERTIMES) || '[]')[0].auditTrail.at(-1).action === 'cancelled');

const adminCancelOt = {
  id: 'ot-admin-cancel', employeeId: 'empA', date: '2024-06-12',
  start: '17:00', end: '19:00', plannedMin: 120, reason: 'Đơn admin hủy trực tiếp',
  status: 'pending', createdAt: '2024-06-12T00:00:00.000Z',
  updatedAt: '2024-06-12T00:00:00.000Z', createdBy: { name: 'Kế Toán', email: 'ed' }, auditTrail: []
};
state.hrOvertimes.push(adminCancelOt);
state.hrAssignments = [{
  id: 'a-admin-cancel-owned', date: '2024-06-12', employeeId: 'empA', start: '07:00', end: '20:00',
  endSource: 'overtime', overtimeId: adminCancelOt.id,
  overtimeEndOriginal: '18:00', overtimeEndSourceOriginal: 'manual'
}];
state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản trị viên', editTabs: [], allowAdvanced: true };
promptCalls.length = 0;
hr.deleteOvertime(adminCancelOt.id);
check('OT: admin hủy/xóa đơn editable không gọi prompt, chuyển cancelled và khôi phục overtime owner',
  promptCalls.length === 0
  && adminCancelOt.status === 'cancelled'
  && adminCancelOt.auditTrail.at(-1).action === 'cancelled'
  && adminCancelOt.auditTrail.at(-1).reason === 'Hủy trực tiếp bởi Quản trị viên'
  && state.hrAssignments[0].end === '18:00'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId
  && state.hrAssignments[0].overtimeEndOriginal === undefined);

const rejected = {
  id: 'ot-reject', employeeId: 'empB', date: '2024-06-08', start: '17:30',
  end: '19:00', plannedMin: 90, reason: 'Gấp hàng', status: 'pending',
  createdBy: { uid: 'employee-b', email: 'employee-b@example.test', name: 'Nhân viên B' }
};
state.hrOvertimes.push(rejected);
promptResult = '';
hr.rejectOvertime(rejected.id);
check('OT: từ chối không có lý do thì không đổi trạng thái', rejected.status === 'pending');
promptResult = 'Không có lệnh sản xuất xác nhận';
const staleRejectedOt = { ...rejected, updatedAt: '2024-01-01T00:00:00.000Z' };
hr.rejectOvertime(rejected.id);
cloud.mergeRemoteIntoLocal({ hrOvertimes: [staleRejectedOt] }, false, false, { mergeNewer: true });
check('OT: từ chối bắt buộc lý do và lưu dấu người xử lý',
  rejected.status === 'rejected' && rejected.reviewReason === promptResult
  && rejected.auditTrail.at(-1).action === 'rejected'
  && cloud.recCompare(rejected, staleRejectedOt) > 0);

// ─── F. ĐỒNG BỘ MÂY ─────────────────────────────────────────────
state.hrOvertimes = [{ id: 'ot-r', employeeId: 'empB', date: '2024-06-07', start: '17:30', end: '20:00', plannedMin: 150, reason: '', status: 'pending', createdAt: '' }];
const snap = cloud.collectCloudSnapshot();
check('OT: snapshot mây chứa hrOvertimes', Array.isArray(snap.hrOvertimes) && snap.hrOvertimes.length === 1);
check('OT: cloudCore có khóa hrOvertimes', cloud.cloudCore(snap).includes('"hrOvertimes"'));
cloud.applyFireSnapshot({
  hrOvertimes: [{ id: 'ot-remote', employeeId: 'empA', date: '2024-06-08', start: '17:30', end: '19:00', plannedMin: 90, reason: '', status: 'pending', createdAt: '' }],
  rateApprovals: [{ id: 'approval-remote', month: '2026-10', status: 'approved' }]
});
check('OT: applyFireSnapshot nhận từ mây', state.hrOvertimes.some(o => o.id === 'ot-remote'));
check('SYNC: nạp từ mây lưu rateApprovals vào đúng localStorage key',
  JSON.parse(storeBacking.get(STORAGE_KEY_RATE_APPROVALS) || '[]').some(r => r.id === 'approval-remote'));

// ─── G. UI GỌN / CHỌN NHIỀU NHÂN VIÊN ─────────────────────────
const overtimeCompactHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const overtimeCompactCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
check('OT: toolbar có đủ tab trạng thái và bộ lọc ngày/tìm kiếm',
  overtimeCompactHtml.includes('data-hr-ot-status="all"')
  && overtimeCompactHtml.includes('id="hr-ot-date-from"')
  && overtimeCompactHtml.includes('id="hr-ot-date-to"')
  && overtimeCompactHtml.includes('id="hr-ot-search"'));
const overtimeAllTab = overtimeCompactHtml.match(/<button\b[^>]*\bdata-hr-ot-status="all"[^>]*>/)?.[0] || '';
const overtimePendingTab = overtimeCompactHtml.match(/<button\b[^>]*\bdata-hr-ot-status="pending"[^>]*>/)?.[0] || '';
check('OT: Chờ duyệt là tab active mặc định và Tất cả không active',
  /\bclass="[^"]*\bactive\b[^"]*"/.test(overtimePendingTab)
  && !/\bactive\b/.test(overtimeAllTab));
check('OT: modal desktop rộng hơn và chip nhân viên hiển thị đầy đủ không cuộn',
  /\.modal-card\.modal-sm\.hr-overtime-modal\s*\{[^}]*max-width:\s*760px/.test(overtimeCompactCss)
  && /\.hr-overtime-selected\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/.test(overtimeCompactCss)
  && /\.hr-overtime-employee-row\s*\{[^}]*grid-template-columns:\s*1fr\s+1\.25fr\s+auto/.test(overtimeCompactCss)
  && /\.modal-card\.modal-sm\.hr-overtime-modal\s*\{[^}]*max-width:\s*calc\(100vw - 16px\)/.test(overtimeCompactCss));
check('OT: dòng nhân viên là hàng desktop, không có hai microcopy tăng ca',
  overtimeCompactHtml.includes('class="hr-overtime-employee-row"')
  && overtimeCompactHtml.indexOf('id="ot-department"') < overtimeCompactHtml.indexOf('id="ot-employee"')
  && overtimeCompactHtml.indexOf('id="ot-employee"') < overtimeCompactHtml.indexOf('id="ot-select-department"')
  && overtimeCompactHtml.includes('id="ot-selected-employees"')
  && !overtimeCompactHtml.includes('Giờ kết thúc là dự kiến; giờ thực tế lấy từ Bảng bố trí.')
  && !overtimeCompactHtml.includes('Đơn gửi đi ở trạng thái "Chờ duyệt"'));
check('OT: modal có bố cục compact 2 cột, chip giờ/lý do và chip nhân viên',
  overtimeCompactHtml.includes('hr-overtime-date-grid')
  && overtimeCompactHtml.includes('id="ot-selected-employees"')
  && overtimeCompactHtml.includes('id="ot-department"')
  && overtimeCompactHtml.includes('id="ot-select-department"')
  && overtimeCompactHtml.includes('data-ot-preset="17-19"')
  && overtimeCompactHtml.includes('data-ot-reason="Gấp đơn hàng"')
  && overtimeCompactHtml.includes('id="ot-duration"'));
setField('ot-start', '17:00');
setField('ot-end', '19:30');
check('OT: duration cập nhật 2h30', hr.overtimeDurationText() === 'Thời lượng: 2h30');
hr.applyOvertimeQuickTime('17-19');
check('OT: preset 17:00–19:00 cập nhật đúng giờ',
  document.getElementById('ot-start').value === '17:00'
  && document.getElementById('ot-end').value === '19:00'
  && hr.overtimeDurationText() === 'Thời lượng: 2h');
hr.applyOvertimeReason('Sửa máy');
check('OT: chip lý do điền textarea', document.getElementById('ot-reason').value === 'Sửa máy');

state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
hr.openOvertimeModal({
  employeeId: 'empA',
  employeeName: 'Nguyễn Văn A',
  date: '2024-06-06',
  start: '16:47',
  end: '20:13',
  reason: 'Bổ sung giờ theo phiếu'
});
check('OT: preset giờ phút lẻ được thêm vào cả 2 select trước khi gán value',
  document.getElementById('ot-start').innerHTML.includes('value="16:47"')
  && document.getElementById('ot-end').innerHTML.includes('value="16:47"')
  && document.getElementById('ot-start').innerHTML.includes('value="20:13"')
  && document.getElementById('ot-end').innerHTML.includes('value="20:13"')
  && document.getElementById('ot-start').value === '16:47'
  && document.getElementById('ot-end').value === '20:13');

// ─── H. CHỌN THEO BỘ PHẬN + GIỜ KẾT THÚC CA ────────────────
setField('ot-department', 'Xưởng 1');
hr.selectOvertimeDepartmentEmployees();
check('OT: chọn cả xưởng thêm nhân viên đang làm việc và giữ chip riêng',
  hr.overtimeSelectedEmployeeIds().length === 1
  && hr.overtimeSelectedEmployeeIds().includes('empA')
  && document.getElementById('ot-selected-employees').innerHTML.includes('Nguyễn Văn A'));
hr.removeOvertimeSelectedEmployee('empA');
check('OT: xóa chip bộ phận riêng không giữ nhân viên',
  hr.overtimeSelectedEmployeeIds().length === 0);

state.hrEmployees.push({
  id: 'empQC',
  code: 'NVQC',
  name: 'Lê Thị QC',
  department: 'QC',
  status: 'active',
  position: 'Kiểm tra',
  phone: '0909000003'
});
setField('ot-department', 'QC');
setField('ot-employee', '');
hr.renderOvertimeEmployeeSuggestions();
const overtimeQcSuggestionHtml = document.getElementById('ot-employee-suggest').innerHTML;
const overtimeQcOnly = hr.overtimeDepartmentEmployeeSuggestions('');
check('OT: gợi ý tăng ca chỉ lấy nhân viên QC theo bộ phận',
  typeof hr.overtimeDepartmentEmployeeSuggestions === 'function'
  && overtimeQcOnly.some(e => e.id === 'empQC')
  && overtimeQcOnly.every(e => hr.hrDeptAliasOf ? hr.hrDeptAliasOf(e.department) === 'QC' : e.department === 'QC')
  && overtimeQcSuggestionHtml.includes('Lê Thị QC')
  && overtimeQcSuggestionHtml.includes('QC')
  && !overtimeQcSuggestionHtml.includes('Nguyễn Văn A')
  && !overtimeQcSuggestionHtml.includes('Trần Thị B')
  && !overtimeQcSuggestionHtml.includes('Xưởng 2'));

setField('ot-department', 'Xưởng 2');
setField('ot-employee', '');
hr.renderOvertimeEmployeeSuggestions();
const overtimeX2SuggestionHtml = document.getElementById('ot-employee-suggest').innerHTML;
check('OT: đổi bộ phận không trộn gợi ý nhân viên sang bộ phận cũ',
  overtimeX2SuggestionHtml.includes('Trần Thị B')
  && overtimeX2SuggestionHtml.includes('Xưởng 2')
  && !overtimeX2SuggestionHtml.includes('Lê Thị QC')
  && !overtimeX2SuggestionHtml.includes('NVQC'));

state.hrShifts = [{
  id: 'Xưởng 1',
  type: 'hanhchinh',
  effectiveFrom: '2000-01-01',
  shifts: [{ name: 'Sáng', start: '07:00', end: '17:00' }]
}];
state.hrAssignments = [{
  id: 'ot-shift-admin', employeeId: 'empA', date: '2024-06-15',
  department: 'Xưởng 1', positionId: 'px1', shiftIdx: 0, start: '07:00', end: '17:00'
}];
const adminDefault = hr.overtimeDefaultTimeFor(['empA'], '2024-06-15', 'Xưởng 1');
check('OT: hành chính dùng range.end làm giờ bắt đầu, mặc định +2 giờ',
  adminDefault.start === '17:00' && adminDefault.end === '19:00');
state.hrAssignments[0].end = '06:00';
const adminWrongAssignmentDefault = hr.overtimeShiftEndFor(['empA'], '2024-06-15', 'Xưởng 1');
check('OT: hành chính giữ 17:00 dù phân công có end sai 06:00',
  adminWrongAssignmentDefault === '17:00'
  && adminWrongAssignmentDefault !== '06:00');

state.hrShifts = [{
  id: 'Xưởng 1',
  type: 'lamca',
  effectiveFrom: '2000-01-01',
  shifts: [
    { name: 'Ca ngày', start: '07:00', end: '19:00', brk: 1.5 },
    { name: 'Ca đêm', start: '19:00', end: '07:00', brk: 1 }
  ]
}];
state.hrAssignments = [{
  id: 'ot-shift-night', employeeId: 'empA', date: '2024-06-15',
  department: 'Xưởng 1', positionId: 'px1', shiftIdx: 1, start: '19:00', end: '07:00'
}];
const lamcaDefault = hr.overtimeDefaultTimeFor(['empA'], '2024-06-15', 'Xưởng 1');
check('OT: làm ca dùng shiftIdx và giữ qua nửa đêm',
  lamcaDefault.start === '07:00' && lamcaDefault.end === '09:00');
state.hrAssignments = [];
const lamcaNoAssignmentDefault = hr.overtimeDefaultTimeFor(['empA'], '2024-06-15', 'Xưởng 1');
check('OT: làm ca không có phân công dùng shift0 end',
  lamcaNoAssignmentDefault.start === '19:00' && lamcaNoAssignmentDefault.end === '21:00');

state.hrOvertimes = [];
state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
hr.pickOvertimeEmployee('empA');
hr.pickOvertimeEmployee('empB');
check('OT: chọn hai nhân viên giữ chip riêng, không trùng',
  hr.overtimeSelectedEmployeeIds().length === 2
  && hr.overtimeSelectedEmployeeIds().includes('empA')
  && hr.overtimeSelectedEmployeeIds().includes('empB'));
setField('ot-date', '2024-06-15');
setField('ot-start', '17:30');
setField('ot-end', '19:30');
setField('ot-reason', 'Gấp đơn hàng');
setField('ot-overtime-position', 'px1');
setField('ot-employee', '');
setField('ot-employee-id', '');
hr.handleOvertimeSubmit({ preventDefault(){} });
check('OT: submit tạo đúng một hrOvertimes cho mỗi nhân viên đã chọn',
  state.hrOvertimes.length === 2
  && state.hrOvertimes.every(o => o.status === 'pending')
  && state.hrOvertimes.every(o => o.overtimePositionId === 'px1' && o.overtimePositionName === 'Ép ván')
  && new Set(state.hrOvertimes.map(o => o.employeeId)).size === 2);
const compactTable = hr.renderHrOvertimesTable();
check('OT: bảng render có cột nhật ký badge và menu thao tác',
  document.getElementById('hr-ot-body').innerHTML.includes('hr-overtime-audit-badge')
  && document.getElementById('hr-ot-body').innerHTML.includes('hr-overtime-action-menu'));

// ─── I. THẺ NHÓM NGÀY/BỘ PHẬN + DUYỆT/TỪ CHỐI HÀNG LOẠT ─────────
const overtimeCardHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const overtimeCardCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const overtimeCardHrJs = fs.readFileSync(new URL('../js/hr.js', import.meta.url), 'utf8')
  + '\n' + fs.readFileSync(new URL('../js/hr-overtime.js', import.meta.url), 'utf8');
const overtimeCardMainJs = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const overtimeHostMarkup = '<div id="hr-ot-group-view" class="hr-overtime-group-view"></div>';
const overtimePositionCardStart = overtimeCardHtml.indexOf('id="hr-pos-card"');
const overtimePositionCardEnd = overtimeCardHtml.indexOf('id="hr-ci-card"', overtimePositionCardStart);
const overtimeCardStart = overtimeCardHtml.indexOf('id="hr-ot-card"');
const overtimeCardEnd = overtimeCardHtml.indexOf('id="hr-stats-card"', overtimeCardStart);
const overtimePositionCardMarkup = overtimeCardHtml.slice(overtimePositionCardStart, overtimePositionCardEnd);
const overtimeCardMarkup = overtimeCardHtml.slice(overtimeCardStart, overtimeCardEnd);
check('OT: card view nằm trong hr-ot-card, sau toolbar và trước bảng dữ liệu',
  overtimeCardMarkup.includes('class="hr-overtime-toolbar"')
  && overtimeCardMarkup.includes(overtimeHostMarkup)
  && overtimeCardMarkup.indexOf('class="hr-overtime-toolbar"') < overtimeCardMarkup.indexOf(overtimeHostMarkup)
  && overtimeCardMarkup.indexOf(overtimeHostMarkup) < overtimeCardMarkup.indexOf('id="hr-ot-table"')
  && overtimeCardHtml.split(overtimeHostMarkup).length - 1 === 1
  && !overtimePositionCardMarkup.includes('id="hr-ot-group-view"'));
check('OT: card view có CSS scoped và bố cục 390px',
  overtimeCardCss.includes('.hr-overtime-group-view')
  && overtimeCardCss.includes('.hr-overtime-date-card')
  && overtimeCardCss.includes('.hr-overtime-department-card')
  && /@media\s*\(max-width:\s*390px\)/.test(overtimeCardCss)
  && overtimeCardCss.includes('.hr-overtime-department-list')
  && /\.hr-overtime-department-list\s*\{[^}]*grid-template-columns:\s*1fr\s*;/.test(overtimeCardCss));
check('OT: modal, card và tìm kiếm hỗ trợ vị trí tăng ca',
  overtimeCardHtml.includes('id="ot-overtime-position"')
  && overtimeCardHtml.includes('Giữ theo phân công hiện tại')
  && overtimeCardHrJs.includes('overtimePositionLabel')
  && overtimeCardHrJs.includes('overtimePositionName')
  && overtimeCardHrJs.includes('Vị trí tăng ca')
  && overtimeCardHrJs.includes('overtimePositionName ||'));
check('OT: thao tác hủy hiển thị rõ là Xóa / hủy đơn và vẫn dùng soft-cancel',
  overtimeCardHrJs.includes('Xóa / hủy đơn')
  && overtimeCardHrJs.includes('o.status = \'cancelled\'')
  && overtimeCardHrJs.includes('overtimeRestoreAssignment(o)'));
check('OT: hr.js và app/main.js export nhóm, mở xem và bulk actions',
  overtimeCardHrJs.includes('bulkApproveOvertimes')
  && overtimeCardHrJs.includes('bulkRejectOvertimes')
  && overtimeCardHrJs.includes('toggleHrOvertimeDepartmentDetails')
  && overtimeCardMainJs.includes('hrBulkApproveOvertimes: bulkApproveOvertimes')
  && overtimeCardMainJs.includes('hrBulkRejectOvertimes: bulkRejectOvertimes')
  && overtimeCardMainJs.includes('hrToggleOvertimeDepartmentDetails: toggleHrOvertimeDepartmentDetails'));
check('OT: static card chứa nhóm ngày/bộ phận, 4 trạng thái và top lý do',
  overtimeCardHrJs.includes('overtimeCardStatusCounts')
  && overtimeCardHrJs.includes('overtimeTopReasons')
  && overtimeCardHrJs.includes('hr-overtime-date-card')
  && overtimeCardHrJs.includes('hr-overtime-department-card')
  && overtimeCardHrJs.includes('Chờ duyệt')
  && overtimeCardHrJs.includes('Không đồng ý')
  && overtimeCardHrJs.includes('Đã hủy'));
check('OT: bulk card truyền danh sách id đang lọc vào action',
  overtimeCardHrJs.includes("const encIds = encodeURIComponent(rows.map(o => String(o?.id || '')).filter(Boolean).join(','));")
  && overtimeCardHrJs.includes("app.hrBulkApproveOvertimes('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}','${escapeHTML(encIds)}')")
  && overtimeCardHrJs.includes("app.hrBulkRejectOvertimes('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}','${escapeHTML(encIds)}')")
  && overtimeCardHrJs.includes('function bulkApproveOvertimes(date, department, encodedIds)')
  && overtimeCardHrJs.includes('function bulkRejectOvertimes(date, department, encodedIds)'));
check('OT: same actor hỗ trợ uid, email/username và tên chuẩn hóa',
  overtimeCardHrJs.includes('const uidA')
  && overtimeCardHrJs.includes('[a.email, a.username]')
  && overtimeCardHrJs.includes('[a.name, a.fullname]')
  && overtimeCardHrJs.includes('hrStripForMatch'));

state.hrEmployees[1].department = 'Xưởng 1';
state.currentUser = { uid: 'admin-1', username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
state.hrOvertimes = [
  { id: 'ot-bulk-same', employeeId: 'empA', date: '2024-06-20', start: '17:00', end: '19:00', plannedMin: 120, reason: 'Gấp đơn hàng', status: 'pending', createdBy: { uid: 'admin-1', email: 'admin@test.local', name: 'Quản Trị' } },
  { id: 'ot-bulk-eligible', employeeId: 'empB', date: '2024-06-20', start: '17:30', end: '20:00', plannedMin: 150, reason: 'Sửa máy', status: 'pending', createdBy: { uid: 'employee-b', email: 'employee-b@test.local', name: 'Nhân viên B' } }
];
setField('hr-ot-search', '');
setField('hr-ot-date-from', '');
setField('hr-ot-date-to', '');
setField('hr-ot-sort', 'date-desc');
hr.renderHrOvertimesTable();
const bulkCardHtml = document.getElementById('hr-ot-group-view').innerHTML;
check('OT: card render nhóm ngày/bộ phận và tổng giờ từ danh sách lọc',
  bulkCardHtml.includes('20/06/2024')
  && bulkCardHtml.includes('Xưởng 1')
  && bulkCardHtml.includes('4h30')
  && bulkCardHtml.includes('Gấp đơn hàng')
  && bulkCardHtml.includes('Sửa máy'));
confirmMessages = [];
hr.bulkApproveOvertimes('2024-06-20', 'Xưởng 1');
check('OT: bulk approve Admin được duyệt đơn do chính Admin tạo',
  confirmMessages.some(m => m.includes('2 đơn tăng ca chờ duyệt'))
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status === 'approved'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status === 'approved'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').auditTrail.at(-1).action === 'approved');

state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status = 'pending';
state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status = 'pending';
state.hrOvertimes.find(o => o.id === 'ot-bulk-same').auditTrail = [];
state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').auditTrail = [];
promptResult = 'Lý do dùng chung';
confirmMessages = [];
hr.bulkRejectOvertimes('2024-06-20', 'Xưởng 1');
check('OT: bulk reject Admin được từ chối đơn do chính Admin tạo',
  confirmMessages.some(m => m.includes('2 đơn tăng ca chờ duyệt'))
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status === 'rejected'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status === 'rejected'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-same').reviewReason === 'Lý do dùng chung'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').reviewReason === 'Lý do dùng chung');

// Direct calls without encodedIds keep the legacy date/department fallback.
state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status = 'pending';
state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status = 'pending';
state.hrOvertimes.find(o => o.id === 'ot-bulk-same').createdBy = { name: 'Quản Trị' };
confirmMessages = [];
hr.bulkApproveOvertimes('2024-06-20', 'Xưởng 1');
check('OT: bulk action fallback Admin được duyệt đơn do chính Admin tạo',
  confirmMessages.some(m => m.includes('2 đơn tăng ca chờ duyệt'))
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status === 'approved'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status === 'approved');

// Encoded IDs must limit a card action to the currently filtered department rows.
state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status = 'pending';
state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status = 'pending';
const encodedEligibleIds = encodeURIComponent('ot-bulk-eligible');
confirmMessages = [];
hr.bulkApproveOvertimes('2024-06-20', 'Xưởng 1', encodedEligibleIds);
check('OT: bulk action với encodedIds chỉ xử lý id thuộc thẻ đang lọc',
  confirmMessages.some(m => m.includes('1 đơn tăng ca chờ duyệt'))
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-same').status === 'pending'
  && state.hrOvertimes.find(o => o.id === 'ot-bulk-eligible').status === 'approved');

// ─── K. BULK APPROVAL: ĐỒNG BỘ GIỜ KẾT THÚC PHÂN CÔNG ─────────
state.currentUser = { uid: 'admin-1', username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
state.hrEmployees[0].department = 'Xưởng 1';
state.hrAssignments = [{
  id: 'a-bulk-manual',
  date: '2024-08-01',
  department: 'Xưởng 1',
  positionId: 'px1',
  employeeId: 'empA',
  start: '07:00',
  end: '18:00',
  endSource: 'manual'
}];
state.hrOvertimes = [{
  id: 'ot-bulk-manual',
  employeeId: 'empA',
  date: '2024-08-01',
  start: '17:00',
  end: '20:00',
  status: 'pending',
  createdBy: { uid: 'employee-a', email: 'a@test.local', name: 'Nhân viên A' },
  auditTrail: []
}];
confirmMessages = [];
const bulkManualResult = hr.bulkApproveOvertimes('2024-08-01', 'Xưởng 1');
check('OT: bulk eligible cập nhật giờ phân công thủ công thành end OT mới nhất',
  state.hrAssignments[0].end === '20:00'
  && state.hrAssignments[0].endSource === 'overtime'
  && state.hrAssignments[0].overtimeId === 'ot-bulk-manual'
  && state.hrAssignments[0].overtimeEndOriginal === '18:00'
  && state.hrAssignments[0].overtimeEndSourceOriginal === 'manual'
  && bulkManualResult.assignmentAppliedCount === 1);

state.hrAssignments = [{
  id: 'a-bulk-two',
  date: '2024-08-02',
  department: 'Xưởng 1',
  positionId: 'px1',
  employeeId: 'empA',
  start: '07:00',
  end: '18:00',
  endSource: 'manual'
}];
state.hrOvertimes = [
  { id: 'ot-bulk-late-1', employeeId: 'empA', date: '2024-08-02', start: '22:00', end: '23:30', status: 'pending', createdBy: { uid: 'employee-a', email: 'a@test.local', name: 'Nhân viên A' }, auditTrail: [] },
  { id: 'ot-bulk-late-2', employeeId: 'empA', date: '2024-08-02', start: '22:00', end: '02:00', status: 'pending', createdBy: { uid: 'employee-b', email: 'b@test.local', name: 'Nhân viên B' }, auditTrail: [] }
];
confirmMessages = [];
const bulkLatestResult = hr.bulkApproveOvertimes('2024-08-02', 'Xưởng 1');
check('OT: hai OT cùng nhân viên/ngày qua đêm chỉ cập nhật phân công một lần với end lớn nhất',
  state.hrAssignments[0].end === '02:00'
  && state.hrAssignments[0].endSource === 'overtime'
  && state.hrAssignments[0].overtimeId === 'ot-bulk-late-2'
  && bulkLatestResult.assignmentAppliedCount === 1
  && state.hrOvertimes.every(o => hr.overtimeNormalizedStatus(o) === 'approved'));

state.hrAssignments = [{
  id: 'a-bulk-conflict',
  date: '2024-08-03',
  department: 'Xưởng 1',
  positionId: 'px1',
  employeeId: 'empA',
  start: '07:00',
  end: '18:00',
  endSource: 'machine',
  overtimeId: 'ot-bulk-other'
}];
state.hrOvertimes = [{
  id: 'ot-bulk-conflict',
  employeeId: 'empA',
  date: '2024-08-03',
  start: '17:00',
  end: '20:00',
  status: 'pending',
  createdBy: { uid: 'employee-a', email: 'a@test.local', name: 'Nhân viên A' },
  auditTrail: []
}];
confirmMessages = [];
const bulkConflictResult = hr.bulkApproveOvertimes('2024-08-03', 'Xưởng 1');
const bulkConflictToast = document.getElementById('toast-container').children.at(-1);
check('OT: bulk conflict giữ nguyên phân công, duyệt đơn và trả warning count',
  state.hrAssignments[0].end === '18:00'
  && state.hrAssignments[0].endSource === 'machine'
  && state.hrAssignments[0].overtimeId === 'ot-bulk-other'
  && state.hrOvertimes[0].status === 'approved'
  && bulkConflictResult.conflictCount === 1
  && bulkConflictResult.assignmentAppliedCount === 0
  && String(bulkConflictToast?.innerHTML || '').includes('bỏ qua 1 phân công do chưa có phân công/xung đột'));

state.hrAssignments = [];
state.hrOvertimes = [{
  id: 'ot-bulk-none',
  employeeId: 'empA',
  date: '2024-08-04',
  start: '17:00',
  end: '20:00',
  status: 'pending',
  createdBy: { uid: 'employee-a', email: 'a@test.local', name: 'Nhân viên A' },
  auditTrail: []
}];
confirmMessages = [];
const bulkNoAssignmentResult = hr.bulkApproveOvertimes('2024-08-04', 'Xưởng 1');
check('OT: bulk không có phân công không tạo dòng mới và trả warning count',
  state.hrAssignments.length === 0
  && state.hrOvertimes[0].status === 'approved'
  && bulkNoAssignmentResult.noAssignmentCount === 1
  && bulkNoAssignmentResult.assignmentAppliedCount === 0);

// ─── J. GIỜ DỰ KIẾN NGÀY NGHỈ/LỄ: TÍNH THEO CA VÀ TRỪ GIỜ NGHỈ ─────
state.hrWorkCalendar = {
  '2024-06': {
    weekdaysOff: [0],
    restDays: ['2024-06-09'],
    workDays: []
  }
};
state.hrShifts = [{
  id: 'Xưởng 1',
  type: 'lamca',
  effectiveFrom: '2000-01-01',
  shifts: [{
    name: 'Ca ngày',
    start: '07:00',
    end: '17:00',
    brkStart: '11:30',
    brkEnd: '12:30'
  }]
}];
state.hrAssignments = [{
  id: 'ot-rest-assignment',
  employeeId: 'empA',
  date: '2024-06-09',
  department: 'Xưởng 1',
  positionId: 'px1',
  shiftIdx: 0,
  start: '07:00',
  end: '17:00'
}];
const restSplit = hr.hrSplitHoursHCDate('Xưởng 1', '2024-06-09', '07:00', '17:00', 0);
check('OT: ngày nghỉ 07–17 trừ giờ nghỉ 11:30–12:30 còn 9h',
  restSplit.hc === 0 && restSplit.tc === 540);
const restOtLegacy = {
  id: 'ot-rest-legacy',
  employeeId: 'empA',
  date: '2024-06-09',
  start: '07:00',
  end: '17:00',
  plannedMin: 600,
  status: 'pending'
};
check('OT: effective planned dùng giờ ca thay vì plannedMin cũ 10h',
  hr.overtimeEffectivePlannedMin(restOtLegacy) === 540
  && hr.overtimePlannedText(restOtLegacy).includes('9h'));
state.hrOvertimes = [restOtLegacy];
setField('hr-ot-search', '');
setField('hr-ot-date-from', '');
setField('hr-ot-date-to', '');
setField('hr-ot-sort', 'date-desc');
hr.renderHrOvertimesTable();
const restCardHtml = document.getElementById('hr-ot-group-view').innerHTML;
check('OT: card ngày/bộ phận hiển thị tổng hiệu lực 9h thay vì plannedMin 10h',
  restCardHtml.includes('09/06/2024')
  && restCardHtml.includes('9h'));

// ─── J. WHITELIST TRẠNG THÁI — UNKNOWN/CANCELLED KHÔNG ĐƯỢC SỬA/HỦY ─
check('OT: whitelist chỉ nhận pending/approved/rejected, khóa cancelled/unknown',
  hr.overtimeIsEditableStatus({ status: 'pending' })
  && hr.overtimeIsEditableStatus({ status: 'approved' })
  && hr.overtimeIsEditableStatus({ status: 'rejected' })
  && !hr.overtimeIsEditableStatus({ status: 'cancelled' })
  && !hr.overtimeIsEditableStatus({ status: 'weird-status' })
  && !hr.overtimeIsEditableStatus({ status: '' }));
check('OT: yêu cầu điều chỉnh false cho cancelled/unknown',
  !hr.overtimeCanRequestAmendment({ status: 'cancelled' })
  && !hr.overtimeCanRequestAmendment({ status: 'mystery' }));

state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
const unknownOt = {
  id: 'ot-status-unknown',
  employeeId: 'empA',
  date: '2024-12-12',
  start: '17:00',
  end: '19:00',
  plannedMin: 120,
  reason: 'Trạng thái không hợp lệ',
  status: 'mystery',
  createdAt: '2024-12-01T00:00:00.000Z',
  auditTrail: []
};
state.hrOvertimes = [unknownOt];
hr.renderHrOvertimesTable();
hr.toggleHrOvertimeDepartmentDetails(encodeURIComponent(unknownOt.date), encodeURIComponent('Xưởng 1'));
hr.renderHrOvertimesTable();
const unknownTableHtml = document.getElementById('hr-ot-body').innerHTML;
const unknownCompactHtml = document.getElementById('hr-ot-group-view').innerHTML;
check('OT: approver không thấy thao tác Sửa/Yêu cầu/Hủy cho unknown ở table',
  unknownTableHtml.includes('Không rõ')
  && !unknownTableHtml.includes('Sửa đơn')
  && !unknownTableHtml.includes('Yêu cầu sửa')
  && !unknownTableHtml.includes('Hủy đơn')
  && !unknownTableHtml.includes('Xóa / hủy đơn'));
check('OT: approver không thấy thao tác Sửa/Yêu cầu/Hủy cho unknown ở compact',
  unknownCompactHtml.includes('Không rõ')
  && !unknownCompactHtml.includes('Sửa đơn')
  && !unknownCompactHtml.includes('Yêu cầu sửa')
  && !unknownCompactHtml.includes('Hủy đơn')
  && !unknownCompactHtml.includes('Xóa / hủy đơn'));

const unknownBeforeRequest = JSON.stringify(unknownOt);
document.getElementById('modal-overtime').classList.remove('show');
document.getElementById('modal-overtime-amendment').classList.remove('show');
document.getElementById('ot-edit-id').value = '';
hr.requestOvertimeAmendment(unknownOt.id);
check('OT: request unknown bị block không mở modal hoặc đổi dữ liệu',
  !document.getElementById('modal-overtime').classList.contains('show')
  && !document.getElementById('modal-overtime-amendment').classList.contains('show')
  && JSON.stringify(unknownOt) === unknownBeforeRequest);

hr.openOvertimeModal({ editId: unknownOt.id });
check('OT: open direct-edit unknown bị block không mở modal',
  !document.getElementById('modal-overtime').classList.contains('show')
  && document.getElementById('ot-edit-id').value === ''
  && JSON.stringify(unknownOt) === unknownBeforeRequest);

document.getElementById('ot-edit-id').value = unknownOt.id;
setField('ot-date', '2024-12-13');
setField('ot-start', '18:00');
setField('ot-end', '20:00');
setField('ot-reason', 'Thử sửa đơn unknown');
const unknownBeforeSubmit = JSON.stringify(unknownOt);
hr.handleOvertimeSubmit({ preventDefault(){} });
check('OT: submit direct unknown bị block không đổi dữ liệu',
  JSON.stringify(unknownOt) === unknownBeforeSubmit
  && unknownOt.status === 'mystery'
  && unknownOt.start === '17:00'
  && unknownOt.end === '19:00');

const unknownBeforeCancel = JSON.stringify(unknownOt);
promptCalls.length = 0;
hr.cancelOvertime(unknownOt.id);
check('OT: cancel unknown bị block không prompt hoặc đổi dữ liệu',
  promptCalls.length === 0
  && JSON.stringify(unknownOt) === unknownBeforeCancel
  && unknownOt.status === 'mystery');

// ─── HARD DELETE LỊCH SỬ — CHỈ ADMIN; XÓA ĐƠN KẾT THÚC ─────────
state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản trị viên', editTabs: [], allowAdvanced: true };
state.hrShifts = [{
  id: 'Xưởng 1', type: 'lamca', effectiveFrom: '2000-01-01',
  shifts: [{ name: 'Ca 1', start: '07:00', end: '15:30', brk: 0 }]
}];
const hardCanceledOt = {
  id: 'ot-hard-cancel', employeeId: 'empA', date: '2024-06-20',
  start: '15:30', end: '20:30', plannedMin: 300, status: 'cancelled',
  reason: 'Đã hủy để test hard-delete', createdAt: '2024-06-20T08:00:00.000Z',
  auditTrail: [{ action: 'cancelled', reason: 'test audit' }]
};
state.hrOvertimes = [hardCanceledOt];
state.hrAssignments = [{
  id: 'a-hard-cancel', employeeId: 'empA', department: 'Xưởng 1',
  date: '2024-06-20', shiftIdx: 0, start: '07:00', end: '20:30',
  endSource: 'overtime', overtimeId: hardCanceledOt.id,
  overtimeEndOriginal: '15:30', overtimeEndSourceOriginal: 'manual'
}];
state.hrPayRows = [{
  id: 'pay-hard-cancel', employeeId: 'empA', date: '2024-06-20',
  month: '2024-06', action: 'add_ot', status: 'cho_duyet', otId: hardCanceledOt.id
}];
confirmMessages.length = 0;
const hardDeleteResult = hr.deleteOvertimeRecord(hardCanceledOt.id);
check('OT HARD: Admin xóa canceled, record bị lọc khỏi state và tombstone tồn tại',
  hardDeleteResult.ok === true
  && !state.hrOvertimes.some(o => o && o.id === hardCanceledOt.id)
  && !!((state.deletedIds && state.deletedIds.hrOvertimes) || {})[hardCanceledOt.id]
  && confirmMessages.length === 1);
check('OT HARD: xóa record xóa audit bằng cách gỡ cả record, không còn bản ghi',
  !state.hrOvertimes.some(o => o && Array.isArray(o.auditTrail) && o.auditTrail.some(a => a && a.action === 'cancelled'))
  && !(state.hrOvertimes || []).some(o => o && o.id === hardCanceledOt.id));
check('OT HARD: canceled restores assignment end về hết ca, manual và bỏ owner',
  state.hrAssignments[0].end === '15:30'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId
  && state.hrAssignments[0].overtimeEndOriginal === undefined
  && state.hrAssignments[0].overtimeEndSourceOriginal === undefined
  && state.hrAssignments[0]._hrEndBase === undefined);
check('OT HARD: pay row otId bị xóa và có tombstone hrPayRows',
  !state.hrPayRows.some(row => row && row.otId === hardCanceledOt.id)
  && !!((state.deletedIds && state.deletedIds.hrPayRows) || {})['pay-hard-cancel']);

// Bulk: chỉ rejected/cancelled; pending/approved và pay rows tương ứng được giữ.
const bulkRejectedOt = {
  id: 'bulk-rejected', employeeId: 'empA', date: '2024-06-21',
  start: '15:30', end: '19:30', status: 'rejected', reason: 'Từ chối', auditTrail: []
};
const bulkCancelledOt = {
  id: 'bulk-cancelled', employeeId: 'empA', date: '2024-06-21',
  start: '15:30', end: '19:30', status: 'canceled', reason: 'Đã hủy', auditTrail: []
};
const bulkPendingOt = {
  id: 'bulk-pending', employeeId: 'empA', date: '2024-06-21',
  start: '15:30', end: '19:30', status: 'pending', reason: 'Chờ duyệt', auditTrail: []
};
const bulkApprovedOt = {
  id: 'bulk-approved', employeeId: 'empA', date: '2024-06-21',
  start: '15:30', end: '19:30', status: 'approved', reason: 'Đã duyệt', auditTrail: []
};
state.hrOvertimes = [bulkRejectedOt, bulkCancelledOt, bulkPendingOt, bulkApprovedOt];
state.hrAssignments = [
  { id: 'a-bulk-rejected', employeeId: 'empA', department: 'Xưởng 1', date: '2024-06-21', shiftIdx: 0, start: '07:00', end: '19:30', endSource: 'overtime', overtimeId: 'bulk-rejected' },
  { id: 'a-bulk-cancelled', employeeId: 'empA', department: 'Xưởng 1', date: '2024-06-21', shiftIdx: 0, start: '07:00', end: '19:30', endSource: 'overtime', overtimeId: 'bulk-cancelled' },
  { id: 'a-bulk-pending', employeeId: 'empA', department: 'Xưởng 1', date: '2024-06-21', shiftIdx: 0, start: '07:00', end: '21:30', endSource: 'overtime', overtimeId: 'bulk-pending' },
  { id: 'a-bulk-approved', employeeId: 'empA', department: 'Xưởng 1', date: '2024-06-21', shiftIdx: 0, start: '07:00', end: '21:30', endSource: 'overtime', overtimeId: 'bulk-approved' }
];
state.hrPayRows = [
  { id: 'pay-bulk-rejected', otId: 'bulk-rejected' },
  { id: 'pay-bulk-cancelled', otId: 'bulk-cancelled' },
  { id: 'pay-bulk-pending', otId: 'bulk-pending' },
  { id: 'pay-bulk-approved', otId: 'bulk-approved' }
];
confirmMessages.length = 0;
const bulkDeleteResult = hr.bulkDeleteOvertimes(
  '2024-06-21',
  'Xưởng 1',
  encodeURIComponent('bulk-rejected,bulk-cancelled,bulk-pending,bulk-approved')
);
check('OT BULK: Admin hard-delete rejected/canceled, giữ pending/approved',
  bulkDeleteResult.deletedCount === 2
  && bulkDeleteResult.skippedCount === 2
  && state.hrOvertimes.map(o => o.id).includes('bulk-pending')
  && state.hrOvertimes.map(o => o.id).includes('bulk-approved')
  && !state.hrOvertimes.map(o => o.id).includes('bulk-rejected')
  && !state.hrOvertimes.map(o => o.id).includes('bulk-cancelled')
  && confirmMessages.length === 1);
check('OT BULK: pay rows chỉ của rejected/canceled bị xóa, tombstone bulk tồn tại',
  state.hrPayRows.map(row => row.otId).includes('bulk-pending')
  && state.hrPayRows.map(row => row.otId).includes('bulk-approved')
  && !state.hrPayRows.map(row => row.otId).includes('bulk-rejected')
  && !state.hrPayRows.map(row => row.otId).includes('bulk-cancelled')
  && !!((state.deletedIds && state.deletedIds.hrPayRows) || {})['pay-bulk-rejected']
  && !!((state.deletedIds && state.deletedIds.hrPayRows) || {})['pay-bulk-cancelled']);
check('OT BULK: reset đúng assignment rejected/canceled, không reset pending/approved',
  state.hrAssignments.find(a => a.id === 'a-bulk-rejected').end === '15:30'
  && state.hrAssignments.find(a => a.id === 'a-bulk-rejected').endSource === 'manual'
  && !state.hrAssignments.find(a => a.id === 'a-bulk-rejected').overtimeId
  && state.hrAssignments.find(a => a.id === 'a-bulk-cancelled').end === '15:30'
  && state.hrAssignments.find(a => a.id === 'a-bulk-cancelled').endSource === 'manual'
  && !state.hrAssignments.find(a => a.id === 'a-bulk-cancelled').overtimeId
  && state.hrAssignments.find(a => a.id === 'a-bulk-pending').end === '21:30'
  && state.hrAssignments.find(a => a.id === 'a-bulk-pending').overtimeId === 'bulk-pending'
  && state.hrAssignments.find(a => a.id === 'a-bulk-approved').end === '21:30'
  && state.hrAssignments.find(a => a.id === 'a-bulk-approved').overtimeId === 'bulk-approved');
check('OT HARD: export và app map có hàm hard-delete/bulk',
  typeof hr.deleteOvertimeRecord === 'function'
  && typeof hr.bulkDeleteOvertimes === 'function'
  && overtimeMain.includes('hrDeleteOvertimeRecord: deleteOvertimeRecord')
  && overtimeMain.includes('hrBulkDeleteOvertimes: bulkDeleteOvertimes'));
const overtimeAllHrJs = fs.readFileSync(new URL('../js/hr.js', import.meta.url), 'utf8')
  + '\n' + fs.readFileSync(new URL('../js/hr-overtime.js', import.meta.url), 'utf8');
check('OT HARD: card/full table có nút xóa lịch sử',
  overtimeAllHrJs.includes('Xóa lịch sử hàng loạt')
  && overtimeAllHrJs.includes('Xóa khỏi lịch sử'));

const overtimeComboboxHrJs = overtimeAllHrJs;
const overtimeComboboxEventsJs = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const overtimeSuggestionRenderSection = overtimeComboboxHrJs.match(/function renderOvertimeEmployeeSuggestions\(\) \{[\s\S]*?\r?\n  \}\r?\n\r?\n  function hideOvertimeEmployeeSuggestions/)?.[0] || '';
const overtimeSuggestionPickSection = overtimeComboboxHrJs.match(/function pickOvertimeEmployee\(id\) \{[\s\S]*?\r?\n  \}\r?\n\r?\n  function handleOvertimeEmployeeKeydown/)?.[0] || '';
const overtimeSuggestionKeydownSection = overtimeComboboxHrJs.match(/function handleOvertimeEmployeeKeydown\(evt\) \{[\s\S]*?\r?\n  \}\r?\n\r?\n  \/\/ pending link/)?.[0] || '';
check('OT: dòng gợi ý nhân viên đánh dấu picked và text ✓ Đã chọn',
  overtimeSuggestionRenderSection.includes("hr-combobox-item${picked ? ' picked' : ''}")
  && overtimeSuggestionRenderSection.includes('✓ Đã chọn'));
check('OT: pick nhân viên không đóng popup và render lại danh sách',
  overtimeSuggestionPickSection.includes('renderOvertimeEmployeeSuggestions();')
  && !overtimeSuggestionPickSection.includes('hideOvertimeEmployeeSuggestions();'));
check('OT: Enter giữ popup, Escape đóng popup, Arrow và mousedown giữ combobox hoạt động',
  overtimeSuggestionKeydownSection.includes("evt.key === 'Enter'")
  && overtimeSuggestionKeydownSection.includes('pickOvertimeEmployee(target.getAttribute')
  && overtimeSuggestionKeydownSection.includes("evt.key === 'Escape'")
  && overtimeSuggestionKeydownSection.includes('hideOvertimeEmployeeSuggestions();')
  && overtimeSuggestionKeydownSection.includes("evt.key === 'ArrowDown' || evt.key === 'ArrowUp'")
  && overtimeComboboxEventsJs.includes("otSuggestBox.addEventListener('mousedown'")
  && overtimeComboboxEventsJs.includes("e.preventDefault(); pickOvertimeEmployee")
  && overtimeComboboxEventsJs.includes("if (!(e.target && e.target.closest && e.target.closest('.hr-combobox'))")
  && overtimeComboboxEventsJs.includes('hideOvertimeEmployeeSuggestions();'));
check('OT: đổi bộ phận xóa text nhân viên cũ và render lại gợi ý',
  overtimeComboboxEventsJs.includes("const otEmpInput = document.getElementById('ot-employee');")
  && overtimeComboboxEventsJs.includes("if (otEmpInput) otEmpInput.value = '';")
  && overtimeComboboxEventsJs.includes("const otEmpHidden = document.getElementById('ot-employee-id');")
  && overtimeComboboxEventsJs.includes("if (otEmpHidden) otEmpHidden.value = '';")
  && overtimeComboboxEventsJs.includes("overtimeSelectedEmployeeIds().forEach(id => removeOvertimeSelectedEmployee(id))")
  && overtimeComboboxEventsJs.includes('syncOvertimeDurationUI();')
  && overtimeComboboxEventsJs.includes('updateOvertimeDepartmentButton();')
  && overtimeComboboxEventsJs.includes('updateOvertimeDefaultTimes();')
  && overtimeComboboxEventsJs.includes('renderOvertimeEmployeeSuggestions();')
  && overtimeComboboxHrJs.includes('overtimeDepartmentEmployeeSuggestions(document.getElementById(\'ot-employee\')?.value || \'\')')
  && overtimeComboboxHrJs.includes('overtimeDepartmentEmployeeSuggestions,'));

check('OT: bộ lọc vị trí dùng alias bộ phận và bộ phận duy nhất của nhân viên',
  overtimeComboboxHrJs.includes("const deptAliasCandidate = hrDeptAliasOf(deptSelect?.value || '')")
  && overtimeComboboxHrJs.includes('HR_DEPARTMENTS.includes(deptAliasCandidate)')
  && overtimeComboboxHrJs.includes('HR_DEPARTMENTS.includes(employeeDepartment)')
  && overtimeComboboxHrJs.includes('selectedDepartments.size === 1')
  && overtimeComboboxHrJs.includes("const positionDepartment = hrDeptAliasOf(p.department || '')")
  && overtimeComboboxHrJs.includes('positionDepartment && positionDepartment === departmentAlias')
  && overtimeComboboxHrJs.includes('let positions = departmentAlias')
  && overtimeComboboxHrJs.includes(': [];')
  && overtimeComboboxHrJs.includes('positions.some(p => String(p.id) === keepId)'));
check('OT: export bộ lọc vị trí tăng ca',
  /populateOvertimeDepartmentOptions,\r?\n  populateOvertimePositionOptions,\r?\n/.test(overtimeComboboxHrJs));
check('OT: đổi bộ phận reset vị trí theo bộ phận mới',
  /updateOvertimeDefaultTimes\(\);\r?\n\s*populateOvertimePositionOptions\(''\);\r?\n\s*renderOvertimeEmployeeSuggestions\(\);/.test(overtimeComboboxEventsJs));

// ─── L. VỊ TRÍ TĂNG CA: TỰ TẠO PHÂN CÔNG KHI CHƯA ĐƯỢC BỐ TRÍ ─────
state.currentUser = { uid: 'admin-1', username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
state.hrEmployees[0].department = 'Xưởng 1';
state.hrPositions = [
  { id: 'px1', name: 'Ép ván', department: 'Xưởng 1', note: '' },
  { id: 'px2', name: 'Bào ván', department: 'Xưởng 1', note: '' }
];
state.hrShifts = [{
  id: 'Xưởng 1', type: 'hanhchinh', effectiveFrom: '2000-01-01',
  shifts: [{ name: 'Hành chính', start: '07:00', end: '17:00' }]
}];
state.hrAssignments = [{
  id: 'a-ot-base', date: '2024-09-01', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otCreatePos = {
  id: 'ot-create-pos', employeeId: 'empA', date: '2024-09-01',
  start: '17:00', end: '19:00', status: 'approved',
  overtimePositionId: 'px2', overtimePositionName: 'Bào ván'
};
const createProposal = hr.overtimeAssignmentProposal(otCreatePos);
check('OT: chọn vị trí tăng ca chưa được bố trí -> proposal create đúng vị trí và giờ',
  createProposal.type === 'create'
  && createProposal.positionId === 'px2'
  && createProposal.start === '17:00' && createProposal.end === '19:00'
  && createProposal.department === 'Xưởng 1');
const createApplied = hr.applyOvertimeAssignmentSync(otCreatePos);
const createdAssign = state.hrAssignments.find(a => a.overtimeId === 'ot-create-pos');
check('OT: áp dụng proposal create tạo dòng phân công mới tại vị trí tăng ca',
  createApplied.ok && createApplied.created === true
  && !!createdAssign && createdAssign.positionId === 'px2'
  && createdAssign.start === '17:00' && createdAssign.end === '19:00'
  && createdAssign.endSource === 'overtime' && createdAssign.overtimeCreated === true
  && state.hrAssignments.find(a => a.id === 'a-ot-base').end === '17:00');
const restoredCreated = hr.overtimeRestoreAssignment({ id: 'ot-create-pos', employeeId: 'empA', date: '2024-09-01' });
check('OT: hủy đơn gỡ hẳn dòng phân công do đơn tạo mới',
  restoredCreated === 1
  && !state.hrAssignments.some(a => a.overtimeId === 'ot-create-pos')
  && state.hrAssignments.some(a => a.id === 'a-ot-base'));

state.hrAssignments = [];
state.hrOvertimes = [{
  id: 'ot-auto-approve', employeeId: 'empA', date: '2024-09-02',
  start: '17:00', end: '19:00', status: 'pending',
  overtimePositionId: 'px2', overtimePositionName: 'Bào ván',
  createdBy: { uid: 'employee-a', email: 'a@test.local', name: 'Nhân viên A' }, auditTrail: []
}];
hr.closeOvertimeSyncModal();
hr.approveOvertime('ot-auto-approve');
const autoAssign = state.hrAssignments.find(a => a.overtimeId === 'ot-auto-approve');
check('OT: duyệt đơn có vị trí tăng ca tự xếp phân công, không cần xác nhận modal',
  state.hrOvertimes[0].status === 'approved'
  && !!autoAssign && autoAssign.positionId === 'px2'
  && autoAssign.start === '17:00' && autoAssign.end === '19:00'
  && !document.getElementById('modal-overtime-sync').classList.contains('show'));

state.hrAssignments = [];
state.hrOvertimes = [
  { id: 'ot-dec-1', employeeId: 'empA', date: '2026-12-15', start: '17:00', end: '19:00', status: 'approved', overtimePositionId: 'px2', overtimePositionName: 'Bào ván' },
  { id: 'ot-dec-keep', employeeId: 'empA', date: '2026-12-16', start: '17:00', end: '19:00', status: 'approved' },
  { id: 'ot-dec-pending', employeeId: 'empA', date: '2026-12-17', start: '17:00', end: '19:00', status: 'pending', overtimePositionId: 'px2', overtimePositionName: 'Bào ván' }
];
const backfilled = hr.backfillOvertimeAssignments();
const backfilledAgain = hr.backfillOvertimeAssignments();
check('OT: bù vị trí tăng ca tháng 12/2026 tạo đúng 1 dòng và idempotent',
  backfilled === 1 && backfilledAgain === 0
  && state.hrAssignments.length === 1
  && state.hrAssignments[0].overtimeId === 'ot-dec-1'
  && state.hrAssignments[0].positionId === 'px2'
  && state.hrAssignments[0].date === '2026-12-15');

// ─── M. CHỐNG TRÙNG PHÂN CÔNG + TỰ NHẬN GIỜ KẾT THÚC ────────────
state.hrPositions = [
  { id: 'px1', name: 'Ép ván', department: 'Xưởng 1', note: '' },
  { id: 'px2', name: 'Bào ván', department: 'Xưởng 1', note: '' }
];
state.hrShifts = [{
  id: 'Xưởng 1', type: 'hanhchinh', effectiveFrom: '2000-01-01',
  shifts: [{ name: 'Hành chính', start: '07:00', end: '17:00' }]
}];

// 1. Gọi applyOvertimeAssignmentSync lặp lại nhiều lần không tạo thêm dòng
state.hrAssignments = [{
  id: 'a-dedupe-base', date: '2024-10-01', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otRepeatCreate = {
  id: 'ot-repeat-create', employeeId: 'empA', date: '2024-10-01',
  start: '17:00', end: '19:00', status: 'approved',
  overtimePositionId: 'px2', overtimePositionName: 'Bào ván'
};
const repeat1 = hr.applyOvertimeAssignmentSync(otRepeatCreate);
const repeat2 = hr.applyOvertimeAssignmentSync(otRepeatCreate);
const repeat3 = hr.applyOvertimeAssignmentSync(otRepeatCreate);
check('OT: áp dụng lặp 3 lần cùng đơn không tạo thêm dòng phân công',
  repeat1.ok && repeat2.ok && repeat3.ok
  && state.hrAssignments.filter(a => a.overtimeId === 'ot-repeat-create').length === 1
  && state.hrAssignments.length === 2);

// 2. Dữ liệu cũ có nhiều dòng trùng cùng overtimeId → dedupe còn 1 dòng + tombstone
state.hrAssignments = [
  { id: 'a-dup-old', date: '2024-10-02', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-dup', overtimeCreated: true, updatedAt: '2024-10-02T10:00:00.000Z' },
  { id: 'a-dup-new', date: '2024-10-02', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-dup', overtimeCreated: true, updatedAt: '2024-10-02T12:00:00.000Z' },
  { id: 'a-dup-mid', date: '2024-10-02', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-dup', overtimeCreated: true, updatedAt: '2024-10-02T11:00:00.000Z' },
  { id: 'a-other-ot', date: '2024-10-02', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual', overtimeId: 'ot-other' },
  { id: 'a-plain', date: '2024-10-02', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual' }
];
const dedupedCount = hr.hrDedupeOvertimeAssignments();
const dedupedAgain = hr.hrDedupeOvertimeAssignments();
check('OT: dedupe giữ dòng mới nhất, xóa dòng thừa + tombstone, idempotent',
  dedupedCount === 2 && dedupedAgain === 0
  && state.hrAssignments.some(a => a.id === 'a-dup-new')
  && !state.hrAssignments.some(a => a.id === 'a-dup-old' || a.id === 'a-dup-mid')
  && state.hrAssignments.some(a => a.id === 'a-other-ot')
  && state.hrAssignments.some(a => a.id === 'a-plain')
  && !!(state.deletedIds && state.deletedIds.hrAssignments
    && state.deletedIds.hrAssignments['a-dup-old'] && state.deletedIds.hrAssignments['a-dup-mid']));

// 3. endSource='machine' chưa có owner → update + apply cập nhật end/endSource
state.hrAssignments = [{
  id: 'a-machine-ownerless', date: '2024-10-03', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'machine'
}];
const otMachineOwnerless = { id: 'ot-machine-ownerless', employeeId: 'empA', date: '2024-10-03', start: '17:00', end: '19:00', status: 'approved' };
const machineProposal = hr.overtimeAssignmentProposal(otMachineOwnerless);
const machineApplied = hr.applyOvertimeAssignmentSync(otMachineOwnerless);
check('OT: machine không owner trả update và apply đổi end + endSource=overtime',
  machineProposal.type === 'update'
  && machineApplied.ok
  && state.hrAssignments[0].end === '19:00'
  && state.hrAssignments[0].endSource === 'overtime'
  && state.hrAssignments[0].overtimeId === 'ot-machine-ownerless');

// 4. Assignment đã thuộc overtimeId khác → vẫn conflict
state.hrAssignments = [{
  id: 'a-owned-other', date: '2024-10-04', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'overtime', overtimeId: 'ot-owner-1'
}];
const otOtherOwner = { id: 'ot-owner-2', employeeId: 'empA', date: '2024-10-04', start: '17:00', end: '20:00', status: 'approved' };
const otherOwnerProposal = hr.overtimeAssignmentProposal(otOtherOwner);
const otherOwnerApplied = hr.applyOvertimeAssignmentSync(otOtherOwner);
check('OT: assignment thuộc overtimeId khác vẫn conflict, không ghi đè',
  otherOwnerProposal.type === 'conflict'
  && !otherOwnerApplied.ok && otherOwnerApplied.reason === 'conflict'
  && state.hrAssignments[0].overtimeId === 'ot-owner-1'
  && state.hrAssignments[0].end === '18:00');

// 5. Không khớp vị trí / create thất bại nhưng có assignment trong ngày → fallback update
state.hrAssignments = [{
  id: 'a-fallback-last', date: '2024-10-05', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otFallback = {
  id: 'ot-fallback', employeeId: 'empA', date: '2024-10-05',
  start: '17:00', end: '19:00', status: 'approved',
  overtimePositionId: 'px-missing', overtimePositionName: 'Không tồn tại'
};
const fallbackProposal = hr.overtimeAssignmentProposal(otFallback);
const fallbackApplied = hr.applyOvertimeAssignmentSync(otFallback);
check('OT: không khớp vị trí nhưng có phân công trong ngày → fallback update dòng cuối',
  fallbackProposal.type === 'update'
  && fallbackProposal.assignmentId === 'a-fallback-last'
  && fallbackApplied.ok
  && state.hrAssignments[0].end === '19:00'
  && state.hrAssignments[0].endSource === 'overtime');

// 6. Không làm giảm giờ kết thúc đang lớn hơn giờ TC đề xuất
state.hrAssignments = [{
  id: 'a-keep-later', date: '2024-10-06', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '21:00', endSource: 'manual'
}];
const otShorter = { id: 'ot-shorter', employeeId: 'empA', date: '2024-10-06', start: '17:00', end: '19:00', status: 'approved' };
const shorterApplied = hr.applyOvertimeAssignmentSync(otShorter);
check('OT: không làm giảm giờ kết thúc đang lớn hơn giờ TC và không chiếm owner',
  shorterApplied.ok && state.hrAssignments[0].end === '21:00'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId);

// ─── N. VÒNG SỬA 1: RESET THEO METADATA GỐC, KHÔNG CHIẾM OWNER, DEDUPE, MODAL ──
state.hrPositions = [
  { id: 'px1', name: 'Ép ván', department: 'Xưởng 1', note: '' },
  { id: 'px2', name: 'Bào ván', department: 'Xưởng 1', note: '' }
];
state.hrShifts = [{
  id: 'Xưởng 1', type: 'hanhchinh', effectiveFrom: '2000-01-01',
  shifts: [{ name: 'Hành chính', start: '07:00', end: '17:00' }]
}];

// N1. Hard-delete reset khôi phục overtimeEndOriginal thay vì giờ kết thúc ca
state.currentUser = { username: 'admin', role: 'admin', fullname: 'Quản trị viên', editTabs: [], allowAdvanced: true };
state.hrOvertimes = [{ id: 'ot-reset-meta', employeeId: 'empA', date: '2024-11-01', start: '17:00', end: '21:00', status: 'cancelled', auditTrail: [] }];
state.hrAssignments = [{
  id: 'a-reset-meta', employeeId: 'empA', department: 'Xưởng 1', date: '2024-11-01', shiftIdx: 0,
  positionId: 'px1', start: '07:00', end: '21:00', endSource: 'overtime', overtimeId: 'ot-reset-meta',
  overtimeEndOriginal: '19:00', overtimeEndSourceOriginal: 'machine'
}];
hr.deleteOvertimeRecord('ot-reset-meta');
const resetMetaRow = state.hrAssignments.find(a => a.id === 'a-reset-meta');
check('OT RESET: hard-delete khôi phục overtimeEndOriginal và nguồn gốc thay vì giờ hết ca',
  !!resetMetaRow && resetMetaRow.end === '19:00' && resetMetaRow.endSource === 'machine'
  && !resetMetaRow.overtimeId
  && resetMetaRow.overtimeEndOriginal === undefined
  && resetMetaRow.overtimeEndSourceOriginal === undefined);

// N2. End không đổi không chiếm owner → đơn khác vẫn xử lý được
state.hrAssignments = [{
  id: 'a-no-claim', date: '2024-11-02', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '19:00', endSource: 'manual'
}];
const otNoClaim = { id: 'ot-no-claim', employeeId: 'empA', date: '2024-11-02', start: '17:00', end: '19:00', status: 'approved' };
const noClaimApplied = hr.applyOvertimeAssignmentSync(otNoClaim);
const otOtherClaim = { id: 'ot-other-claim', employeeId: 'empA', date: '2024-11-02', start: '17:00', end: '20:00', status: 'approved' };
check('OT OWNER: end không đổi không chiếm owner, đơn khác vẫn được xử lý',
  noClaimApplied.ok && state.hrAssignments[0].end === '19:00'
  && state.hrAssignments[0].endSource === 'manual'
  && !state.hrAssignments[0].overtimeId
  && hr.overtimeAssignmentProposal(otOtherClaim).type === 'update');

// N3. Fallback update chỉ khi không chọn vị trí hoặc dòng cuối thực sự kéo dài end
state.hrAssignments = [
  { id: 'a-fb-px1', date: '2024-11-03', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual' },
  { id: 'a-fb-px2', date: '2024-11-03', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '15:00', end: '21:00', endSource: 'manual' }
];
const otFbPosNoExtend = {
  id: 'ot-fb-noext', employeeId: 'empA', date: '2024-11-03', start: '17:00', end: '19:00', status: 'approved',
  overtimePositionId: 'px-missing', overtimePositionName: 'Không tồn tại'
};
const fbNoExtend = hr.overtimeAssignmentProposal(otFbPosNoExtend);
check('OT FALLBACK: có chọn vị trí nhưng dòng cuối không cần kéo dài → none (không tự áp dụng)',
  !!fbNoExtend && fbNoExtend.type === 'none');
const otFbNoChoice = { id: 'ot-fb-nochoice', employeeId: 'empA', date: '2024-11-03', start: '17:00', end: '19:00', status: 'approved' };
const fbNoChoice = hr.overtimeAssignmentProposal(otFbNoChoice);
check('OT FALLBACK: không chọn vị trí vẫn update dòng cuối',
  fbNoChoice.type === 'update' && fbNoChoice.assignmentId === 'a-fb-px2');

// N4. Dedupe theo positionId, keepId không bị xóa, update trả ok với id còn tồn tại
state.hrAssignments = [
  { id: 'a-pos-dup-1', date: '2024-11-04', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-pos-dup', overtimeCreated: true, updatedAt: '2024-11-04T10:00:00.000Z' },
  { id: 'a-pos-dup-2', date: '2024-11-04', department: 'Xưởng 1', positionId: 'px2', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-pos-dup', overtimeCreated: true, updatedAt: '2024-11-04T09:00:00.000Z' }
];
const dedupeByPos = hr.hrDedupeOvertimeAssignments();
check('OT DEDUPE: cùng overtimeId khác vị trí không bị xóa nhầm',
  dedupeByPos === 0 && state.hrAssignments.length === 2);

state.hrAssignments = [
  { id: 'a-keep-older', date: '2024-11-05', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-keep-id', updatedAt: '2024-11-05T08:00:00.000Z' },
  { id: 'a-keep-newer', date: '2024-11-05', department: 'Xưởng 1', positionId: 'px1', employeeId: 'empA', start: '17:00', end: '19:00', endSource: 'overtime', overtimeId: 'ot-keep-id', updatedAt: '2024-11-05T12:00:00.000Z' }
];
const keepOldResult = hr.hrDedupeOvertimeAssignments('a-keep-older');
check('OT DEDUPE: keepId được giữ lại, chỉ xóa dòng trùng khác',
  keepOldResult === 1
  && state.hrAssignments.some(a => a.id === 'a-keep-older')
  && !state.hrAssignments.some(a => a.id === 'a-keep-newer'));

state.hrAssignments = [{
  id: 'a-upd-ok', date: '2024-11-06', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otUpdOk = { id: 'ot-upd-ok', employeeId: 'empA', date: '2024-11-06', start: '17:00', end: '20:00', status: 'approved' };
const updOkResult = hr.applyOvertimeAssignmentSync(otUpdOk);
check('OT UPDATE: trả ok với id còn tồn tại sau dedupe',
  updOkResult.ok && updOkResult.assignmentId === 'a-upd-ok'
  && state.hrAssignments.some(a => a.id === 'a-upd-ok' && a.end === '20:00' && a.overtimeId === 'ot-upd-ok'));

// N5. Giờ sai định dạng không tạo proposal và không gán giờ rác
state.hrAssignments = [{
  id: 'a-bad-time', date: '2024-11-07', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otBadTime = { id: 'ot-bad-time', employeeId: 'empA', date: '2024-11-07', start: '17:00', end: '25:99', status: 'approved' };
const badTimeProposal = hr.overtimeAssignmentProposal(otBadTime);
const badTimeApplied = hr.applyOvertimeAssignmentSync(otBadTime);
check('OT TIME: giờ sai định dạng không tạo proposal và không gán giờ rác',
  badTimeProposal === null && !badTimeApplied.ok
  && state.hrAssignments[0].end === '17:00'
  && !state.hrAssignments[0].overtimeId);

// N6. Modal đóng khi đơn không còn trong danh sách / không còn editable
state.hrOvertimes = [];
state.hrAssignments = [{
  id: 'a-modal-close', date: '2024-11-08', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '17:00', endSource: 'manual'
}];
const otModalGone = { id: 'ot-modal-gone', employeeId: 'empA', date: '2024-11-08', start: '17:00', end: '19:00', status: 'approved' };
hr.openOvertimeSyncModal(otModalGone, hr.overtimeAssignmentProposal(otModalGone));
const modalShownBefore = document.getElementById('modal-overtime-sync').classList.contains('show');
const modalTitleHtml = document.getElementById('ot-sync-title').innerHTML;
hr.renderHrView();
check('OT MODAL: đơn không còn trong danh sách → đóng modal thay vì bật lại',
  modalShownBefore
  && !document.getElementById('modal-overtime-sync').classList.contains('show')
  && !window.__pendingOtSync);
check('OT MODAL: tiêu đề giữ icon clock-3',
  modalTitleHtml.includes('data-lucide="clock-3"'));

state.hrOvertimes = [{
  id: 'ot-modal-stay', employeeId: 'empA', date: '2024-11-08', start: '17:00', end: '19:00',
  status: 'approved', createdBy: { uid: 'x', email: 'x@test.local', name: 'X' }, auditTrail: []
}];
const otModalStay = state.hrOvertimes[0];
hr.openOvertimeSyncModal(otModalStay, hr.overtimeAssignmentProposal(otModalStay));
hr.renderHrView();
check('OT MODAL: đơn còn editable → modal vẫn mở sau render',
  document.getElementById('modal-overtime-sync').classList.contains('show')
  && !!window.__pendingOtSync);
hr.closeOvertimeSyncModal();

// N7. Nội dung cảnh báo conflict: tiếng Việt, có vị trí và hướng dẫn
state.hrAssignments = [{
  id: 'a-msg-conflict', date: '2024-11-09', department: 'Xưởng 1', positionId: 'px1',
  employeeId: 'empA', start: '07:00', end: '18:00', endSource: 'overtime', overtimeId: 'ot-owner-msg'
}];
const otMsgConflict = { id: 'ot-msg-conflict', employeeId: 'empA', date: '2024-11-09', start: '17:00', end: '20:00', status: 'approved' };
const msgProposal = hr.overtimeAssignmentProposal(otMsgConflict);
hr.openOvertimeSyncModal(otMsgConflict, msgProposal);
const msgBody = document.getElementById('ot-sync-body').textContent;
check('OT MODAL: cảnh báo conflict dùng tiếng Việt, nêu vị trí và hướng dẫn xử lý',
  msgProposal.type === 'conflict'
  && !msgBody.includes('overtime')
  && !msgBody.includes('phân công cuối cùng')
  && msgBody.includes('theo đơn tăng ca')
  && msgBody.includes('Ép ván')
  && msgBody.includes('Sửa đơn TC hoặc sửa phân công trên Bảng bố trí rồi duyệt lại.'));
hr.closeOvertimeSyncModal();

// N8. Duyệt đơn bị conflict chỉ hiện 1 toast "chưa đồng bộ", không ghi đè bằng success
state.hrOvertimes = [{
  id: 'ot-approve-conflict', employeeId: 'empA', date: '2024-11-09', start: '17:00', end: '20:00',
  status: 'pending', createdBy: { uid: 'emp', email: 'e@test.local', name: 'NV' }, auditTrail: []
}];
state.currentUser = { uid: 'admin-1', username: 'admin', role: 'admin', fullname: 'Quản Trị', editTabs: [], allowAdvanced: true };
const toastContainer = document.getElementById('toast-container');
const toastCountBefore = toastContainer.children.length;
hr.approveOvertime('ot-approve-conflict');
const newToasts = toastContainer.children.slice(toastCountBefore).map(el => String(el.innerHTML || ''));
check('OT APPROVE: conflict chỉ hiện 1 toast "chưa đồng bộ", không ghi đè bằng success',
  newToasts.length === 1
  && newToasts[0].includes('Chưa đồng bộ được giờ kết thúc')
  && !newToasts[0].includes('ĐỒNG Ý'));
hr.closeOvertimeSyncModal();

console.log(`KẾT QUẢ: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
