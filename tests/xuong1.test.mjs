// tests/xuong1.test.mjs — Kiểm thử TAB "CÔNG ĐOẠN SX" với 2 XƯỞNG RIÊNG BIỆT:
// ① CÔNG TẮC chuyển Xưởng 1 ⇄ Xưởng 2 (nhớ theo máy)
// ② TÁCH QUYỀN x1 / x2 (migrate user cũ chỉ có 'kanban')
// 8 thẻ launcher Xưởng 1; Phơi Sấy là tồn trung gian ẩn, giữ schema lịch sử.
// (lô NL X1 → Cắt Ống → Sấy Sinh → Bốc), chặn vượt phần còn lại, định mức
// kg/h, người + giờ HC/TC từ bộ phận "Xưởng 1", nối state/storage/cloud/
// history/main/capacity.
'use strict';
import fs from 'node:fs';
import { mergeX1RecordsByTimestamp } from '../js/record-merge.js';

// ─── Stubs môi trường (giống xuong2-boc-luong.test.mjs) ────────────
function makeEl(id) {
  const attrs = {};
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {}, _h: {},
    offsetWidth: 800, offsetHeight: 500, attrs,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove(){}, focus(){}, click(){}, animate(){ return { cancel(){} }; },
    // THEO DÕI attribute để test được ẩn/hiện khối Xưởng 1 / Xưởng 2
    setAttribute(k, v) { attrs[k] = String(v); if (k === 'hidden') el.hidden = true; },
    removeAttribute(k) { delete attrs[k]; if (k === 'hidden') el.hidden = false; },
    getAttribute(k) { return (k in attrs) ? attrs[k] : null; },
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop(){} }), createRadialGradient: () => ({ addColorStop(){} }), drawImage(){} }),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    scrollIntoView(){}, scrollTo(){}, blur(){}, scroll(){},
    reset(){}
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

// ─── Nguồn HTML/CSS/JS đọc từ file ────────────────────────────────
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const stylesCss = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const eventsSrc = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const mainSrc = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const storageSrc = fs.readFileSync(new URL('../js/storage.js', import.meta.url), 'utf8');
const cloudSrc = fs.readFileSync(new URL('../js/cloud.js', import.meta.url), 'utf8');
const historySrc = fs.readFileSync(new URL('../js/history.js', import.meta.url), 'utf8');

const { state, APP_VERSION, STORAGE_KEY_STAGE_WS, STORAGE_KEY_XUONG1_CAT_ONG,
        STORAGE_KEY_XUONG1_SAY_SINH, STORAGE_KEY_XUONG1_BOC, STORAGE_KEY_X1_RATES,
        STORAGE_KEY_X1_NAN_PLAN, STORAGE_KEY_X1_KHO_EXPORTS } =
  await import('../js/state.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'kanban-view';

// ─── Dữ liệu mẫu: nguyên liệu XƯỞNG 1 + bộ phận "Xưởng 1" ──────────
// ⚠ 12/10/2026: Cắt Ống CHỈ nhận lô có CHỮ "CÂY" → x1m-a/b/e có chữ cây,
//   x1m-d (Xưởng 1 NHƯNG không chữ cây) PHẢI bị loại khỏi ô chọn;
//   x1m-e viết HOA "CÂY" để kiểm tra khớp KHÔNG phân biệt hoa/thường.
state.materialRecords = [
  { id: 'x1m-a', type: 'Vầu cây tươi',     supplier: 'Tế',   location: 'xuong-1', code: 'NNA01', weight: 1000, date: '2026-09-10', createdAt: '2026-09-10T02:00:00.000Z' },
  { id: 'x1m-b', type: 'Nứa cây khô',      supplier: 'Trung', location: 'xuong-1', code: 'NNB02', weight: 800,  date: '2026-09-11', createdAt: '2026-09-11T02:00:00.000Z' },
  { id: 'x1m-d', type: 'Vầu/nứa mua sẵn',  supplier: 'Dung', location: 'xuong-1', code: 'NND04', weight: 600,  date: '2026-09-13', createdAt: '2026-09-13T02:00:00.000Z' },
  { id: 'x1m-e', type: 'Nứa CÂY Tươi',     supplier: 'Lý',   location: 'xuong-1', code: 'NNE05', weight: 400,  date: '2026-09-14', createdAt: '2026-09-14T02:00:00.000Z' },
  { id: 'x2m-c', type: 'Luồng cây xô', supplier: 'Khác',  location: 'xuong-2', weight: 500,  date: '2026-09-12', createdAt: '2026-09-12T02:00:00.000Z' }
];
state.xuong1CatOngRecords = [];
state.xuong1SaySinhRecords = [];
state.xuong1BocRecords = [];
state.x1CatOngEditId = null; state.x1SaySinhEditId = null; state.x1BocEditId = null;
state.x1Rates = { catOng: {}, saySinh: {}, boc: {} };
state.suppliers = [{ id: 'sup-te', name: 'Nhà Tế', code: 'NCC01', createdAt: '2026-09-01T00:00:00.000Z' }];
// Nhân Sự: người Xưởng 1 — vị trí "Cắt Ống" / "Sấy Sinh" / "Bốc"
state.hrEmployees = [
  { id: 'e1', name: 'Lý Văn Một', quitDate: '' },
  { id: 'e2', name: 'Đỗ Văn Hai', quitDate: '' },
  { id: 'e3', name: 'Phạm Văn Ba', quitDate: '' },
  { id: 'e4', name: 'Ngô Văn Bốn', quitDate: '' },
  { id: 'e5', name: 'Nguyễn Bổ Một', quitDate: '' },
  { id: 'e6', name: 'Nguyễn Bổ Hai', quitDate: '' }
];
state.hrPositions = [
  { id: 'p-co',  name: 'Cắt Ống',  department: 'Xưởng 1' },
  { id: 'p-ss',  name: 'Sấy Sinh', department: 'Xưởng 1' },
  { id: 'p-bo',  name: 'Bốc',      department: 'Xưởng 1' },
  { id: 'p-bo1', name: 'Bổ ống 1', department: 'Xưởng 1' },
  { id: 'p-bo2', name: 'Bổ ống 2', department: 'Xưởng 1' },
  { id: 'p-bl',  name: 'Bốc Luồng', department: 'Xưởng 2' }
];
state.hrAssignments = [
  { id: 'a1', date: '2026-09-10', department: 'Xưởng 1', positionId: 'p-co', employeeId: 'e1', start: '07:00', end: '12:00' },
  { id: 'a2', date: '2026-09-10', department: 'Xưởng 1', positionId: 'p-ss', employeeId: 'e2', start: '13:00', end: '17:30' },
  { id: 'a3', date: '2026-09-11', department: 'Xưởng 1', positionId: 'p-bo', employeeId: 'e3', start: '07:00', end: '' },
  { id: 'a4', date: '2026-09-10', department: 'Xưởng 2', positionId: 'p-bl', employeeId: 'e4', start: '07:00', end: '17:30' },
  { id: 'a5', date: '2026-09-22', department: 'Xưởng 1', positionId: 'p-bo1', employeeId: 'e5', start: '07:00', end: '11:00' },
  { id: 'a6', date: '2026-09-22', department: 'Xưởng 1', positionId: 'p-bo2', employeeId: 'e6', start: '07:00', end: '16:00' }
];

const x1 = await import('../js/xuong2.js');
const hr = await import('../js/hr.js');
const perms = await import('../js/permissions.js');
const sysSettings = await import('../js/sys-settings.js');
const reportSpecs = await import('../js/report-specs.js');
const exportXlsx = await import('../js/export-xlsx.js');


// ─── A. CÔNG TẮC CHUYỂN XƯỞNG ─────────────────────────────────────
console.log('--- A. CÔNG TẮC CHUYỂN XƯỞNG ---');
check('A1: index.html có 2 nút công tắc Xưởng 2 / Xưởng 1',
  idxHtml.includes('id="stage-ws-x2"') && idxHtml.includes('id="stage-ws-x1"'));
check('A2: có 2 khối thẻ #ws-x2-block + #ws-x1-block (khối X1 ẩn sẵn)',
  idxHtml.includes('id="ws-x2-block"') && /id="ws-x1-block"[^>]*hidden/.test(idxHtml));
check('A3: state.stageWs mặc định "x2"', state.stageWs === 'x2');
check('A4: key nhớ theo MÁY = bamboo_tracker_stage_ws_v1', STORAGE_KEY_STAGE_WS === 'bamboo_tracker_stage_ws_v1');
check('A5: công tắc có CSS riêng', stylesCss.includes('.stage-ws-switch') && stylesCss.includes('.stage-ws-active'));

localStorage.removeItem(STORAGE_KEY_STAGE_WS);
x1.loadStageWs();
check('A6: loadStageWs khi chưa lưu → về mặc định x2', state.stageWs === 'x2');
x1.applyStageWsDom();
check('A7: áp DOM mặc định → khối X2 HIỆN, khối X1 ẨN',
  document.getElementById('ws-x2-block').hidden === false &&
  document.getElementById('ws-x1-block').hidden === true);

x1.setStageWs('x1');
check('A8: setStageWs("x1") đổi state + lưu theo máy',
  state.stageWs === 'x1' && localStorage.getItem(STORAGE_KEY_STAGE_WS) === 'x1');
check('A9: áp DOM → khối X1 HIỆN, khối X2 ẨN',
  document.getElementById('ws-x1-block').hidden === false &&
  document.getElementById('ws-x2-block').hidden === true);
check('A10: nút X1 đánh dấu đang chọn (aria-selected)',
  document.getElementById('stage-ws-x1').getAttribute('aria-selected') === 'true' &&
  document.getElementById('stage-ws-x2').getAttribute('aria-selected') === 'false');

x1.setStageWs('x2');
x1.loadStageWs();
check('A11: loadStageWs đọc lại được trạng thái đã lưu (x2)', state.stageWs === 'x2');
localStorage.setItem(STORAGE_KEY_STAGE_WS, 'rác-tùy-tý');
x1.loadStageWs();
check('A12: dữ liệu rác tự về an toàn (x2)', state.stageWs === 'x2');
x1.toggleStageWs();
check('A13: toggleStageWs đảo chiều 2 xưởng', state.stageWs === 'x1');
x1.setStageWs('x2');


// ─── B. TÁCH QUYỀN XƯỞNG 1 / XƯỞNG 2 ─────────────────────────────
console.log('--- B. TÁCH QUYỀN XƯỞNG ---');
check('B1: APP_TABS có 2 tab-phụ x1 + x2 (viewId null, chỉ dùng cho quyền)',
  perms.APP_TABS.some(t => t.id === 'x1') && perms.APP_TABS.some(t => t.id === 'x2') &&
  perms.APP_TABS.filter(t => t.id === 'x1' || t.id === 'x2').every(t => t.viewId === null));
check('B2: tab cha "kanban" vẫn đứng ĐẦU (currentTabId của tab Công Đoạn SX)',
  perms.APP_TABS[0].id === 'kanban' && perms.APP_TABS[0].name === 'Công Đoạn SX');
check('B3: ALL_EDITABLE_IDS chứa cả x1 và x2',
  perms.ALL_EDITABLE_IDS.includes('x1') && perms.ALL_EDITABLE_IDS.includes('x2'));

// Migration: user cũ chỉ có 'kanban' → được cấp cả 2 xưởng (không mất quyền)
check('B4: expandWsTabs(user cũ có kanban) → thêm x1 + x2',
  JSON.stringify(perms.expandWsTabs(['kanban'])) === JSON.stringify(['kanban', 'x1', 'x2']));
check('B5: expandWsTabs idempotent (chạy 2 lần cùng kết quả)',
  JSON.stringify(perms.expandWsTabs(perms.expandWsTabs(['kanban', 'planning']))) ===
  JSON.stringify(['kanban', 'planning', 'x1', 'x2']));
check('B6: expandWsTabs(user đã tách quyền) → KHÔNG tự cấp lại',
  JSON.stringify(perms.expandWsTabs(['x1'])) === JSON.stringify(['x1']) &&
  JSON.stringify(perms.expandWsTabs(['x2'])) === JSON.stringify(['x2']));
check('B7: normalizeUser(user cũ) ghi luôn quyền x1+x2 vào editTabs',
  (() => { const u = perms.normalizeUser({ role: 'editor', editTabs: ['kanban'] });
    return u.editTabs.includes('x1') && u.editTabs.includes('x2'); })());

// canEditTab: từng xưởng RIÊNG BIỆT, tab cha = hợp của 2 xưởng
state.currentUser = { username: 'ed1', role: 'editor', editTabs: ['x1'], allowAdvanced: false };
check('B8: chỉ được Xưởng 1 → canEditTab(x1)=true · canEditTab(x2)=false',
  perms.canEditTab('x1') === true && perms.canEditTab('x2') === false);
check('B9: chỉ được Xưởng 1 → vẫn đứng được tab cha kanban', perms.canEditTab('kanban') === true);
state.currentUser = { username: 'ed2', role: 'editor', editTabs: ['x2'], allowAdvanced: false };
check('B10: chỉ được Xưởng 2 → canEditTab(x2)=true · canEditTab(x1)=false',
  perms.canEditTab('x2') === true && perms.canEditTab('x1') === false);
state.currentUser = { username: 'vw', role: 'viewer', editTabs: [], allowAdvanced: false };
check('B11: viewer → không có xưởng nào', !perms.canEditTab('x1') && !perms.canEditTab('x2'));
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };

// CSS ẩn nút theo quyền xưởng
check('B12: styles.css có rule ẩn nút [data-perm="x1"] / [data-perm="x2"]',
  stylesCss.includes('[data-perm="x1"]') && stylesCss.includes('[data-perm="x2"]'));
check('B13: 3 thẻ Xưởng 1 trong index.html dùng data-perm="x1" (nút Lưu + Sửa/Xóa)',
  /id="x1-cat-ong-card"[\s\S]*?data-perm="x1"/.test(idxHtml) &&
  idxHtml.includes('data-x1-boc-edit') === false /* nút sửa/xóa render động trong JS */);
check('B14: nút sửa/xóa X1 render động gắn data-perm="x1"',
  fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8').includes('data-x1-cat-ong-edit="${escapeHTML(r.id)}" data-perm="x1"'));
check('B15: checkbox phân quyền 2 modal đã tách Xưởng 1 / Xưởng 2',
  idxHtml.includes('<input type="checkbox" value="x1" checked> Công Đoạn SX — Xưởng 1') &&
  idxHtml.includes('<input type="checkbox" value="x2"> Công Đoạn SX — Xưởng 2') &&
  !idxHtml.includes('value="kanban" checked> Công Đoạn (Kanban)'));


// ─── C. 8 THẺ CÔNG ĐOẠN XƯỞNG 1 (GIAI ĐOẠN 2 — TẤT CẢ CÓ CHỨC NĂNG) ──
console.log('--- C. THẺ XƯỞNG 1 ---');
const X1_CARDS = ['x1-cat-ong-card', 'x1-say-sinh-card', 'x1-boc-card', 'x1-loc-ong-card',
                  'x1-cat-mat-card', 'x1-bo-card', 'x1-phoi-say-card', 'x1-loc-thanh-card', 'x1-kho-card'];
const X1_LAUNCHER_CARDS = X1_CARDS.filter(id => id !== 'x1-phoi-say-card');
const X1_PFX = ['x1-cat-ong', 'x1-say-sinh', 'x1-boc', 'x1-loc-ong',
                'x1-cat-mat', 'x1-bo', 'x1-phoi-say', 'x1-loc-thanh'];
check('C1: X2_CARD_DEFS đăng ký các thẻ Xưởng 1, gồm thẻ Phơi Sấy lịch sử và Kho Nan',
  X1_CARDS.every(id => x1.X2_CARD_DEFS[id] && x1.X2_CARD_DEFS[id].ws === 'x1'));
check('C2: mọi thẻ Xưởng 1 đã có chức năng — không còn cờ soon nào',
  X1_CARDS.every(id => !x1.X2_CARD_DEFS[id].soon));
check('C3: launcher Xưởng 1 ẩn Phơi Sấy trong khối #ws-x1-block',
  (() => { const blk = idxHtml.slice(idxHtml.indexOf('id="ws-x1-block"'), idxHtml.indexOf('/#ws-x1-block'));
    return X1_LAUNCHER_CARDS.every(id => blk.includes(`data-x2-card="${id}"`)) &&
      !blk.includes('data-x2-card="x1-phoi-say-card"'); })());
check('C4: thứ tự thẻ theo luồng SX, Kho Nan sau Lọc Thanh/Bó Xô',
  (() => { const blk = idxHtml.slice(idxHtml.indexOf('id="ws-x1-block"'), idxHtml.indexOf('/#ws-x1-block'));
    const pos = X1_LAUNCHER_CARDS.map(id => blk.indexOf(`data-x2-card="${id}"`));
    return pos.every((p, i) => p > 0 && (i === 0 || p > pos[i - 1])); })());
check('C5: chi tiết 8 công đoạn và Kho Nan nằm trong #x2-details-stack',
  (() => { const blk = idxHtml.slice(idxHtml.indexOf('id="x2-details-stack"'), idxHtml.indexOf('/#x2-details-stack'));
    return X1_PFX.every(p => blk.includes(`id="${p}-card"`)) && blk.includes('id="x1-kho-card"'); })());
check('C6: mọi thẻ chi tiết X1 có form + thanh tồn + khung thẻ ngày (KPI Thống Kê TRỪ Sấy Sinh — đã gỡ 11/2026)',
  X1_PFX.every(p =>
    idxHtml.includes(`id="${p}-form"`) && idxHtml.includes(`id="${p}-stock-bar"`) &&
    idxHtml.includes(`id="${p}-day-cards"`)) &&
  X1_PFX.filter(p => p !== 'x1-say-sinh').every(p => idxHtml.includes(`id="${p}-stats"`)) &&
  !idxHtml.includes('id="x1-say-sinh-stats"'));
check('C7: chip đếm + sparkline trên launcher X1 có ô riêng (#x2-mini-count/spark-x1-*)',
  X1_PFX.filter(p => p !== 'x1-phoi-say').every(p => idxHtml.includes(`id="x2-mini-count-${p}"`) &&
                    idxHtml.includes(`id="x2-mini-spark-${p}"`)));
check('C8: x2CardCountText trả TỒN (không còn "Sắp có") cho 5 thẻ đuôi',
  ['x1-loc-ong-card', 'x1-cat-mat-card', 'x1-bo-card', 'x1-phoi-say-card', 'x1-loc-thanh-card']
    .every(id => x1.x1CardCountText(id) === 'Hết tồn'));
check('C9: X1_CHAIN_SPECS mô tả đủ 5 công đoạn đuôi theo đúng thứ tự chuỗi',
  x1.X1_CHAIN_SPECS.map(s => s.key).join(',') === 'locOng,catMat,bo,phoiSay,locThanh' &&
  x1.X1_CHAIN_SPECS.every(s => s.storeKey && s.stateKey && s.rateKind && s.cardId));
check('C10: form Lọc Ống đổi tên KL sót mắt và gom 3 ô KL theo kích thước gọn',
  /id="x1-loc-ong-card"[\s\S]*?KL Sót Mắt \(kg\)/.test(idxHtml) &&
  idxHtml.indexOf('for="x1-loc-ong-loai"') < idxHtml.indexOf('for="x1-loc-ong-ok"') &&
  idxHtml.indexOf('for="x1-loc-ong-date"') < idxHtml.indexOf('for="x1-loc-ong-src"') &&
  idxHtml.indexOf('for="x1-loc-ong-in"') < idxHtml.indexOf('for="x1-loc-ong-note"') &&
  eventsSrc.includes("sp.key !== 'locOng'") &&
  eventsSrc.includes("part !== 'in' && part !== 'loai'") &&
  eventsSrc.includes('Math.min(safeQtyIn, Math.max(0, safeQtyIn - safeQtyLoai))') &&
  (idxHtml.match(/class="form-group x1-loc-ong-qty-group"/g) || []).length === 3 &&
  stylesCss.includes('#x1-loc-ong-card #x1-loc-ong-form .x1-loc-ong-qty-group { flex: 0 0 160px; }') &&
  stylesCss.includes('#x1-loc-ong-card #x1-loc-ong-form > .x2-form-row:first-child') &&
  stylesCss.includes('grid-template-columns: 155px minmax(220px, 1fr);') &&
  stylesCss.includes('grid-template-columns: 160px 160px 160px minmax(180px, 1fr);'));

// ─── D. CHUỖI LIÊN KẾT: lô NL X1 → CẮT ỐNG → SẤY SINH → BỐC ─────
console.log('--- D. CHUỖI LIÊN KẾT 3 CÔNG ĐOẠN ---');
check('D1: nguồn Cắt Ống CHỈ lấy lô vị trí "xuong-1" (bỏ lô Xưởng 2)',
  (() => { document.getElementById('x1-cat-ong-material').value = 'x2m-c';
    return true; })() && (() => {
    // fillX1CatOngOptions chỉ liệt kê lô X1 → lô X2 không có trong danh sách
    x1.fillX1CatOngOptions();
    return !document.getElementById('x1-cat-ong-material').innerHTML.includes('x2m-c') &&
            document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-a');
  })());

// Ghi 1 lượt Cắt Ống: lô 1000kg → đạt 850 + loại 150
document.getElementById('x1-cat-ong-material').value = 'x1m-a';
document.getElementById('x1-cat-ong-date').value = '2026-09-10';
document.getElementById('x1-cat-ong-kl-dat').value = '850';
document.getElementById('x1-cat-ong-kl-loai').value = '150';
document.getElementById('x1-cat-ong-note').value = '';
x1.handleX1CatOngSubmit({ preventDefault(){} });
check('D2: ghi lượt Cắt Ống (850 đạt + 150 loại = 1000 đầu vào)',
  state.xuong1CatOngRecords.length === 1 &&
  state.xuong1CatOngRecords[0].klDat === 850 && state.xuong1CatOngRecords[0].klLoai === 150);
check('D3: lô đã cắt TỰ ẨN khỏi ô chọn (lô X1 thứ 2 vẫn còn)',
  document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-b') &&
  !document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-a'));
const co = state.xuong1CatOngRecords[0];
check('D4: tồn Cắt Ống = KL ống ĐẠT (850kg) − phần đã sấy (chưa có → 850)',
  x1.x1CatOngRemainingOf(co, null) === 850);
check('D5: người cắt tự động từ bộ phận "Xưởng 1" (Lý Văn Một)',
  state.xuong1CatOngRecords[0].worker.includes('Lý Văn Một'));
check('D6: giờ cắt snapshot = 4.5h HC (07:00–11:30, nửa sau vắt vào nghỉ trưa 11:30–13:00 → loại 0.5h)',
  Math.abs((state.xuong1CatOngRecords[0].workHoursHC || 0) - 4.5) < 0.01 &&
  Math.abs((state.xuong1CatOngRecords[0].workHoursTC || 0) - 0) < 0.01 &&
  Math.abs((state.xuong1CatOngRecords[0].workHours || 0) - 4.5) < 0.01);
check('D6a: sumPosHoursSplitX1 dedupe employee/start/end/shift, cộng đúng các khoảng start/end khác nhau',
  (() => {
    const date = '2026-09-10';
    state.hrWorkCalendar = {};
    const list = [
      { employeeId: 'e-dedupe', start: '07:00', end: '12:00', shiftIdx: 0 },
      { employeeId: 'e-dedupe', start: '07:00', end: '12:00', shiftIdx: 0 },
      { employeeId: 'e-dedupe', start: '13:00', end: '17:00', shiftIdx: 0 }
    ];
    const got = x1.sumPosHoursSplitX1(list, date);
    const a = hr.hrSplitHoursHCDate('Xưởng 1', date, '07:00', '12:00', 0);
    const b = hr.hrSplitHoursHCDate('Xưởng 1', date, '13:00', '17:00', 0);
    return typeof x1.sumPosHoursSplitX1 === 'function' &&
      Math.abs(got.hc - ((a.hc + b.hc) / 60)) < 0.01 &&
      Math.abs(got.tc - ((a.tc + b.tc) / 60)) < 0.01 &&
      Math.abs(got.hc - 8.5) < 0.01 && got.tc === 0;
  })());
check('D6b: sumPosHoursSplitX1 ngày nghỉ/lễ chuyển toàn bộ giờ sang TC',
  (() => {
    const date = '2026-09-10';
    state.hrWorkCalendar = {
      '2026-09': { weekdaysOff: [0], restDays: [date], workDays: [] }
    };
    const got = x1.sumPosHoursSplitX1([
      { employeeId: 'e-rest', start: '07:00', end: '12:00', shiftIdx: 0 }
    ], date);
    state.hrWorkCalendar = {};
    return Math.abs(got.hc) < 0.01 && Math.abs(got.tc - 4.5) < 0.01;
  })());

// Ghi 1 lượt Sấy Sinh — CHẶN vượt phần còn chưa sấy
document.getElementById('x1-say-sinh-source').value = co.id;
document.getElementById('x1-say-sinh-date').value = '2026-09-10';
x1.x1SaySinhRenderAllocations();
document.getElementById(`x1-say-sinh-allocation-${co.id}`).value = '900'; // VƯỢT 850
document.getElementById('x1-say-sinh-sulfur-qty').value = '2';
x1.handleX1SaySinhSubmit({ preventDefault(){} });
check('D7: CHẶN lưu KL sấy vượt phần còn chưa sấy (900 > 850)',
  state.xuong1SaySinhRecords.length === 0);
document.getElementById(`x1-say-sinh-allocation-${co.id}`).value = '500';
x1.handleX1SaySinhSubmit({ preventDefault(){} });
check('D8: ghi lượt Sấy Sinh 500kg → tồn Cắt Ống còn 350kg',
  state.xuong1SaySinhRecords.length === 1 && x1.x1CatOngRemainingOf(co, null) === 350);
const ss = state.xuong1SaySinhRecords[0];
check('D9: người sấy tự động từ bộ phận "Xưởng 1" (Đỗ Văn Hai)',
  ss.worker.includes('Đỗ Văn Hai'));


// Ghi lượt Bốc — nguồn = lượt Sấy Sinh, chặn vượt
document.getElementById('x1-boc-source').value = ss.id;
document.getElementById('x1-boc-date').value = '2026-09-11';
document.getElementById('x1-boc-qty').value = '600'; // VƯỢT 500
x1.handleX1BocSubmit({ preventDefault(){} });
check('D10: CHẶN lưu KL bốc vượt phần còn chưa bốc (600 > 500)',
  state.xuong1BocRecords.length === 0);
document.getElementById('x1-boc-qty').value = '300';
x1.handleX1BocSubmit({ preventDefault(){} });
check('D11: ghi lượt Bốc 300kg → tồn Sấy Sinh còn 200kg',
  state.xuong1BocRecords.length === 1 && x1.x1SaySinhRemainingOf(ss, null) === 200);
check('D12: người bốc tự động từ bộ phận "Xưởng 1" (Phạm Văn Ba)',
  state.xuong1BocRecords[0].worker.includes('Phạm Văn Ba'));
check('D13: KHÔNG nhầm vị trí "Bốc Luồng" của Xưởng 2 (Ngô Văn Bốn không xuất hiện)',
  JSON.stringify(state.xuong1BocRecords[0].worker).indexOf('Bốn') === -1);

// Xóa lượt Sấy Sinh → tồn Cắt Ống TRẢ LẠI phần đã sấy
const bocRec = state.xuong1BocRecords[0];
state.xuong1BocRecords = [];
check('D14: xóa lượt Bốc → tồn Sấy Sinh trả lại đủ 500kg', x1.x1SaySinhRemainingOf(ss, null) === 500);
state.xuong1SaySinhRecords = [];
check('D15: xóa lượt Sấy Sinh → tồn Cắt Ống trả lại đủ 850kg', x1.x1CatOngRemainingOf(co, null) === 850);

// Sửa 1 lượt (excludeId) → phần của lượt đó được trả lại khi tính tồn
state.xuong1SaySinhRecords = [ss];
check('D16: đang SỬA lượt sấy → excludeId trả lại phần của chính nó (850)',
  x1.x1CatOngRemainingOf(co, ss.id) === 850);

// Chip đếm trên thẻ launcher = TỒN CHỜ XỬ LÝ
check('D17: chip "Tồn … kg" trên thẻ Cắt Ống / Sấy Sinh / Bốc',
  /^Tồn /.test(x1.x1CardCountText('x1-cat-ong-card')) &&
  /^Tồn /.test(x1.x1CardCountText('x1-say-sinh-card')) &&
  /^Tồn /.test(x1.x1CardCountText('x1-boc-card')));

// ─── E. ĐỊNH MỨC CÔNG SUẤT XƯỞNG 1 (kg/h) ────────────────────────
console.log('--- E. ĐỊNH MỨC XƯỞNG 1 ---');
check('E1: key định mức = bamboo_tracker_x1_rates_v1 (dict 3 khối)',
  STORAGE_KEY_X1_RATES === 'bamboo_tracker_x1_rates_v1' &&
  state.x1Rates.catOng !== undefined && state.x1Rates.saySinh !== undefined && state.x1Rates.boc !== undefined);
check('E2: popup định mức X1 có trong index.html (1 popup cho 3 công đoạn)',
  idxHtml.includes('id="modal-x1-rate"') && idxHtml.includes('id="x1-rate-kind"') &&
  idxHtml.includes('id="x1-rate-month"') && idxHtml.includes('id="x1-rate-value"'));
check('E3: 3 nút "Định mức" trong 3 form đều gắn data-admin-only (chỉ Admin)',
  ['btn-x1-cat-ong-rate', 'btn-x1-say-sinh-rate', 'btn-x1-boc-rate']
    .every(id => new RegExp(`id="${id}"[^>]*data-admin-only`).test(idxHtml)));
check('E4: x1RateOf trả 0 khi chưa đặt định mức', x1.x1RateOf('2026-09', 'catOng') === 0);

document.getElementById('x1-rate-kind').value = 'catOng';
document.getElementById('x1-rate-month').value = '2026-09';
document.getElementById('x1-rate-value').value = '600';
x1.handleX1RateSave();
check('E5: lưu định mức Cắt Ống tháng 09/2026 = 600 kg/h',
  ((state.x1Rates.catOng || {})['2026-09']) === 600 && x1.x1RateOf('2026-09-10', 'catOng') === 600);
check('E6: mỗi công đoạn có ĐM RIÊNG (Sấy Sinh/Bốc chưa đặt)',
  x1.x1RateOf('2026-09-10', 'saySinh') === 0 && x1.x1RateOf('2026-09-10', 'boc') === 0);
check('E7: lưu xuống localStorage đúng key', (() => {
  const o = JSON.parse(localStorage.getItem(STORAGE_KEY_X1_RATES) || '{}');
  return ((o.catOng || {})['2026-09']) === 600; })());
check('E8: reader chuẩn hoá dữ liệu cũ thiếu khối vẫn đủ 3 khối',
  (() => { const m = JSON.parse(JSON.stringify(state.x1Rates)); delete m.boc;
    state.x1Rates = m; x1.loadX1Rates();
    return state.x1Rates.boc !== undefined; })());


// ─── F. NỐI ĐỦ 6 CHỖ (state · storage · cloud · history · main · capacity) ──
console.log('--- F. NỐI 6 CHỖ + SW ---');
const x2Src = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
const exportSrc = fs.readFileSync(new URL('../js/export-xlsx.js', import.meta.url), 'utf8');
const capSrc = fs.readFileSync(new URL('../js/capacity.js', import.meta.url), 'utf8');
const swJs = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
check('F1: state.js khai 4 key + export',
  ['bamboo_tracker_xuong1_cat_ong_v1', 'bamboo_tracker_xuong1_say_sinh_v1',
   'bamboo_tracker_xuong1_boc_v1', 'bamboo_tracker_x1_rates_v1']
    .every(k => fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').includes(k)));
check('F2: storage.js có hàm restore 4 khóa + ghi vào snapshot file/export/import',
  ['restoreXuong1CatOng', 'restoreXuong1SaySinh', 'restoreXuong1Boc', 'restoreX1Rates']
    .every(n => storageSrc.includes(n + ',') || storageSrc.includes('function ' + n)) &&
  storageSrc.includes('xuong1CatOngRecords: state.xuong1CatOngRecords || []') &&
  storageSrc.includes('x1Rates: state.x1Rates || {}'));
check('F3: cloud.js có đủ 4 điểm (snapshot · parse · merge · apply · persist · RATE_DOMAINS)',
  cloudSrc.includes('xuong1CatOngRecords: state.xuong1CatOngRecords || []') &&
  cloudSrc.includes("xuong1CatOngRecords: obj.xuong1CatOngRecords || []") &&
  cloudSrc.includes("state.xuong1CatOngRecords = m(clean('xuong1CatOngRecords'") &&
  cloudSrc.includes("state.xuong1CatOngRecords = clean('xuong1CatOngRecords'") &&
  cloudSrc.includes('STORAGE_KEY_XUONG1_CAT_ONG') && cloudSrc.includes("'x1Rates'"));
check('F4: history.js đăng ký 4 vùng dữ liệu (tab kanban)',
  historySrc.includes('xuong1CatOngRecords:') && historySrc.includes('xuong1SaySinhRecords:') &&
  historySrc.includes('xuong1BocRecords:') && historySrc.includes('x1Rates:'));
check('F5: main.js nạp 4 khóa lúc boot + áp công tắc',
  mainSrc.includes('loadXuong1CatOng()') && mainSrc.includes('loadXuong1SaySinh()') &&
  mainSrc.includes('loadXuong1Boc()') && mainSrc.includes('loadX1Rates()') &&
  mainSrc.includes('loadStageWs()') && mainSrc.includes('applyStageWsDom()'));
check('F6: events.js wire 3 form + công tắc + ủy quyền sửa/xóa X1',
  eventsSrc.includes("'x1-cat-ong-form', 'submit'") &&
  eventsSrc.includes("'x1-say-sinh-form', 'submit'") &&
  eventsSrc.includes("'x1-boc-form', 'submit'") &&
  eventsSrc.includes("'stage-ws-x1', 'click'") &&
  eventsSrc.includes('data-x1-cat-ong-edit') &&
  eventsSrc.includes('data-x1-boc-delete') &&
  eventsSrc.includes("'btn-x1-rate-save', 'click'"));
check('F6b: Bổ / Bốc / Lọc Ống / Cắt Mắt dùng 3 nút đồng bộ Làm Mới > Lưu > CĐ sau',
  idxHtml.includes('id="btn-x1-bo-stage-next"') &&
  idxHtml.includes('id="btn-x1-boc-stage-next"') &&
  idxHtml.includes('id="btn-x1-loc-ong-stage-next"') &&
  idxHtml.includes('id="btn-x1-cat-mat-stage-next"') &&
  !idxHtml.includes('id="btn-x1-bo-stage-prev"') &&
  !idxHtml.includes('id="btn-x1-loc-ong-stage-prev"') &&
  !idxHtml.includes('id="btn-x1-cat-mat-stage-prev"') &&
  idxHtml.includes('x1-bo-actions-bo') &&
  idxHtml.includes('x1-boc-actions') &&
  idxHtml.includes('x1-loc-ong-actions') &&
  idxHtml.includes('x1-cat-mat-actions') &&
  stylesCss.includes('repeat(3, minmax(0, 1fr))'));
check('F6c: gộp bản ghi X1 trùng id không làm mất field schema cũ',
  (() => {
    const oldRecord = {
      id: 'x1-merge-test', updatedAt: '2026-11-18T12:00:00.000Z',
      qtyIn: 100, legacyLotCode: 'X1-CU', lotAllocations: [{ sourceId: 'lot-cu', qtyIn: 100 }]
    };
    const newRecord = {
      id: 'x1-merge-test', updatedAt: '2026-11-18T13:00:00.000Z',
      qtyIn: 125, matrixRows: [{ len: 50, width: 11, total: 125 }]
    };
    const merged = mergeX1RecordsByTimestamp([newRecord], [oldRecord])[0];
    return merged.qtyIn === 125 &&
      merged.legacyLotCode === 'X1-CU' &&
      merged.lotAllocations[0].sourceId === 'lot-cu' &&
      merged.matrixRows[0].total === 125;
  })());
check('F7: capacity.js có 3 dòng CAP_STAGES ws:"x1" + 3 sparkline + khóa giờ sự cố',
  capSrc.includes("id: 'x1catong', ws: 'x1'") && capSrc.includes("id: 'x1saysinh', ws: 'x1'") &&
  capSrc.includes("id: 'x1boc', ws: 'x1'") && capSrc.includes("'x2-mini-spark-x1-cat-ong'") &&
  capSrc.includes('x1catong: \'x1catong\''));

// ─── G. CẤU TRÚC SW + TIÊU ĐỀ TAB ─────────────────────────────────
console.log('--- G. CẤU TRÚC SW + TAB ---');
check('G1: sw.js CACHE_NAME hợp lệ cho giao diện mới', /CACHE_NAME = 'nha-may-ngoc-son-v\d+'/.test(swJs));
check('G2: nav desktop + mobile đổi nhãn "Công Đoạn SX"',
  idxHtml.includes('<span>Công đoạn</span>') &&
  idxHtml.includes('aria-label="Công Đoạn SX"'));
check('G3: tab Công Đoạn SX có ô nhận diện 2 xưởng ở header',
  idxHtml.includes('2 xưởng riêng biệt — chuyển bằng nút XƯỞNG 1 / XƯỞNG 2'));
check('G4: CSS điện thoại cho công tắc (2 nút chia đều + lưới X1 2 cột)',
  stylesCss.includes('#x1-cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }'));

// ─── H. CHUỖI 5 CÔNG ĐOẠN ĐUÔI (05/10/2026 — GIAI ĐOẠN 2) ──────────
// Bốc → Lọc Ống → Cắt Mắt → Bổ → Phơi Sấy → Lọc Thanh/Bó Xô
console.log('--- H. CHUỖI 5 CÔNG ĐOẠN ĐUÔI ---');
const spLO = x1.x1ChainSpecByKey('locOng'), spCM = x1.x1ChainSpecByKey('catMat');
const spBO = x1.x1ChainSpecByKey('bo'),     spPS = x1.x1ChainSpecByKey('phoiSay');
const spLT = x1.x1ChainSpecByKey('locThanh');
const ALL5 = [spLO, spCM, spBO, spPS, spLT];
ALL5.forEach(s => { state[s.stateKey] = []; state[s.editKey] = null; });
// Nguồn gốc = 1 lượt BỐC 1000kg (xây độc lập cho mục H)
const saySinhRecordsBeforeChain = state.xuong1SaySinhRecords;
state.xuong1BocRecords = [{
  id: 'boc-h', date: '2026-09-12', qty: 1000,
  materialType: 'Vầu/nứa tươi', supplier: 'Tế',
  srcType: 'Vầu/nứa tươi', srcSupplier: 'Tế', saySinhId: 'ss-x'
}];
state.xuong1SaySinhRecords = [...saySinhRecordsBeforeChain, {
  id: 'ss-x', code: 'SS-2026-0910-01', date: '2026-09-10'
}];
const bocH = state.xuong1BocRecords[0];
function hFill(spec, srcId, d, qi, qok, ql) {
  x1.fillX1ChainOptions(spec); // đổ danh sách nguồn — như khi mở thẻ ở app thật
  const g = p => document.getElementById('x1-' + spec.prefix + '-' + p);
  const grouped = spec.sourceGroups
    ? x1.x1ChainPending(spec).find(s => s.sources.some(a => a.sourceId === srcId))
    : null;
  g('src').value = grouped ? grouped.id : srcId; g('date').value = d;
  g('in').value = String(qi); g('ok').value = String(qok); g('loai').value = String(ql);
  x1.handleX1ChainSubmit(spec, { preventDefault(){} });
}
check('H1: Cắt Mắt lấy qtyLoai từ Lọc Ống; các công đoạn kế tiếp vẫn lấy qtyOk',
  spLO.srcOutputOf(bocH) === 1000 &&
  spCM.srcOutputOf({ qtyOk: 500, qtyLoai: 30 }) === 30 && spBO.srcOutputOf({ qtyOk: 500 }) === 500 &&
  spPS.srcOutputOf({ qtyOk: 500 }) === 500 && spLT.srcOutputOf({ qtyOk: 500 }) === 500 &&
  ALL5.every(s => !!s.storeKey && s.storeKey.startsWith('bamboo_tracker_xuong1_')));
check('H2: tồn nguồn Bốc = 1000kg (chưa lượt Lọc Ống nào)', x1.x1ChainRemainingOf(spLO, bocH, null) === 1000);
check('H3: ô chọn Lọc Ống liệt kê lượt Bốc + tự điền ngày + qtyIn = phần còn lại',
  (() => { x1.fillX1ChainOptions(spLO);
    const sel = document.getElementById('x1-loc-ong-src');
    const okHtml = sel.innerHTML.includes('boc-h') &&
      sel.innerHTML.includes('[SS-2026-0910-01]') && sel.innerHTML.includes('NCC Tế') &&
      sel.innerHTML.includes('Bốc 12/09/26') && sel.innerHTML.includes('Tồn 1.000 kg');
    sel.value = 'boc-h';                    // người dùng chọn (browser tự chọn option đầu)
    x1.x1ChainSyncLinked(spLO, true);       // đúng handler 'change' của events.js
    return okHtml &&
      document.getElementById('x1-loc-ong-date').value === '2026-09-12' &&
      document.getElementById('x1-loc-ong-in').value === '1000'; })());

// ── CHẶN 2 lớp ──
hFill(spLO, 'boc-h', '2026-09-13', 1200, 1100, 100); // qtyIn VƯỢT tồn
check('H4: CHẶN qtyIn vượt phần còn lại của nguồn (1200 > 1000)', state.xuong1LocOngRecords.length === 0);
hFill(spLO, 'boc-h', '2026-09-13', 800, 700, 200);    // đạt + loại > đem xử lý
check('H5: CHẶN Đạt + Loại vượt Đem xử lý (900 > 800)', state.xuong1LocOngRecords.length === 0);
hFill(spLO, 'boc-h', '2026-09-13', 800, 750, 50);
check('H6: ghi lượt Lọc Ống 800kg (750 đạt + 50 loại) → tồn Bốc còn 200kg',
  state.xuong1LocOngRecords.length === 1 && x1.x1ChainRemainingOf(spLO, bocH, null) === 200);
const lo = state.xuong1LocOngRecords[0];
check('H7: snapshot nguồn theo BỐC (type + NCC + ngày) chép vào lượt Lọc Ống',
  lo.srcType === 'Vầu/nứa tươi' && lo.srcSupplier === 'Tế' && lo.srcDate === '2026-09-12' &&
  lo.lotCode === 'SS-2026-0910-01');

// ── Vòng tiếp: Lọc Ống → Cắt Mắt → Bổ → Phơi Sấy → Lọc Thanh ──
check('H8: Cắt Mắt nhận tồn từ KL sót mắt của Lọc Ống (50kg)',
  x1.x1ChainRemainingOf(spCM, lo, null) === 50 &&
  (() => { x1.fillX1ChainOptions(spCM);
    const optionHtml = document.getElementById('x1-cat-mat-src').innerHTML;
    return optionHtml.includes('[SS-2026-0910-01]') && optionHtml.includes('NCC Tế') &&
      optionHtml.includes('Lọc Ống 13/09/26') && optionHtml.includes('Tồn 50 kg'); })());
hFill(spCM, lo.id, '2026-09-14', 50, 45, 5);
const cm = state.xuong1CatMatRecords[0];
check('H9: ghi lượt Cắt Mắt 50kg → KL sót mắt của Lọc Ống hết hàng (TỰ ẨN khỏi ô chọn)',
  !!cm && cm.lotCode === 'SS-2026-0910-01' &&
  x1.x1ChainDisplay(spCM, cm).lotCode === 'SS-2026-0910-01' &&
  x1.x1ChainRemainingOf(spCM, lo, null) === 0 &&
  (() => { x1.fillX1ChainOptions(spCM);
    return !document.getElementById('x1-cat-mat-src').innerHTML.includes(lo.id); })());
x1.fillX1ChainOptions(spBO);
const boGroup = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === cm.id));
check('H9a: chọn theo lô tự gom Ống Đạt từ Lọc Ống + Đạt từ Cắt Mắt = 795kg',
  !!boGroup && document.getElementById('x1-bo-in').value === '795' &&
  document.getElementById('x1-bo-src').innerHTML.includes('Ống Đạt từ Lọc Ống + Sót Mắt đã Cắt Mắt'));
check('H9b: đổi nguồn Bổ tạo mới ưu tiên ngày Cắt Mắt mới nhất rồi cập nhật lại ngày khi đổi sang nguồn khác',
  (() => {
    x1.fillX1ChainOptions(spBO);
    const firstGroup = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === cm.id));
    if (!firstGroup) return false;
    const srcEl = document.getElementById('x1-bo-src');
    const dateEl = document.getElementById('x1-bo-date');
    srcEl.value = firstGroup.id;
    x1.x1ChainSyncLinked(spBO, true);
    if (dateEl.value !== '2026-09-14') return false;

    dateEl.value = '2026-09-30';
    const invalidLocs = [
      { id: 'lo-date-malformed', date: '2026-02-30', qtyOk: 12, qtyIn: 12, qtyLoai: 0,
        lotCode: 'LOT-DATE-MALFORMED', srcType: 'Vầu/nứa tươi', srcSupplier: 'Tế' },
      { id: 'lo-date-missing', date: '', qtyOk: 11, qtyIn: 11, qtyLoai: 0,
        lotCode: 'LOT-DATE-MISSING', srcType: 'Vầu/nứa tươi', srcSupplier: 'Tế' }
    ];
    state.xuong1LocOngRecords.push(...invalidLocs);
    x1.fillX1ChainOptions(spBO);
    for (const loc of invalidLocs) {
      const invalidGroup = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === loc.id));
      if (!invalidGroup) return false;
      srcEl.value = invalidGroup.id;
      dateEl.value = '2026-09-30';
      x1.x1ChainSyncLinked(spBO, true);
      if (dateEl.value !== '') return false;
    }
    srcEl.value = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === invalidLocs[0].id)).id;
    state.x1BoEditId = 'bo-edit-malformed-test';
    dateEl.value = '2026-09-20';
    x1.x1ChainSyncLinked(spBO, true);
    const malformedEditPreserved = dateEl.value === '2026-09-20';
    state.x1BoEditId = null;
    state.xuong1LocOngRecords = state.xuong1LocOngRecords.filter(r => !invalidLocs.some(loc => loc.id === r.id));
    x1.fillX1ChainOptions(spBO);

    const locTwo = {
      id: 'lo-date-two', date: '2026-09-16', qtyOk: 20, qtyIn: 20, qtyLoai: 0,
      lotCode: 'LOT-DATE-TWO', srcType: 'Vầu/nứa tươi', srcSupplier: 'Tế'
    };
    const cmTwo = {
      id: 'cm-date-two', locOngId: locTwo.id, date: '2026-09-15', qtyOk: 15, qtyIn: 15, qtyLoai: 0,
      lotCode: 'LOT-DATE-TWO', srcType: 'Vầu/nứa tươi', srcSupplier: 'Tế'
    };
    state.xuong1LocOngRecords.push(locTwo);
    state.xuong1CatMatRecords.push(cmTwo);
    x1.fillX1ChainOptions(spBO);
    const secondGroup = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === cmTwo.id));
    if (!secondGroup) return false;
    srcEl.value = secondGroup.id;
    x1.x1ChainSyncLinked(spBO, true);
    const updated = dateEl.value === '2026-09-15';
    state.xuong1LocOngRecords = state.xuong1LocOngRecords.filter(r => r.id !== locTwo.id);
    state.xuong1CatMatRecords = state.xuong1CatMatRecords.filter(r => r.id !== cmTwo.id);
    state.x1BoEditId = 'bo-edit-date-test';
    dateEl.value = '2026-09-20';
    x1.x1ChainSyncLinked(spBO, false);
    const editingPreserved = dateEl.value === '2026-09-20';
    state.x1BoEditId = null;
    return updated && malformedEditPreserved && editingPreserved;
  })());
hFill(spBO, cm.id, '2026-09-15', 45, 40, 5);
const bo = state.xuong1BoRecords[0];
check('H10: Bổ một phần ưu tiên Đạt từ Cắt Mắt, giữ lại phần Lọc Ống chưa Bổ',
  !!bo && bo.lotCode === 'SS-2026-0910-01' &&
  bo.sourceAllocations.some(a => a.sourceType === 'catMat' && a.sourceId === cm.id && a.qty === 45) &&
  x1.x1ChainRemainingOf(spBO, cm, null) === 0 &&
  x1.x1ChainPending(spBO).reduce((s, g) => s + x1.x1ChainRemainingOf(spBO, g, null), 0) === 750);
hFill(spPS, bo.id, '2026-09-16', 40, 35, 5);
const ps = state.xuong1PhoiSayRecords[0];
check('H11: ghi lượt Phơi Sấy 40kg → tồn Bổ = 5kg',
  !!ps && ps.lotCode === 'SS-2026-0910-01' && x1.x1ChainRemainingOf(spPS, bo, null) === 5);
const lt = {
  id: 'lt-legacy-h', date: '2026-09-17', phoiSayId: ps.id, boId: bo.id,
  qtyIn: 35, qtyOk: 30, qtyLoai: 5, lotCode: 'SS-2026-0910-01'
};
state.xuong1LocThanhRecords.push(lt);
check('H12: bản ghi cũ Lọc Thanh vẫn lấy 35kg từ Phơi Sấy; nguồn mới chờ theo Bổ',
  !!lt && lt.lotCode === 'SS-2026-0910-01' &&
  x1.x1ChainRemainingOf(spLT, ps, null) === 0 &&
  x1.x1ChainPending(spLT).some(src => src.id === bo.id) &&
  x1.x1ChainPending(spLT).reduce((sum, src) => sum + x1.x1ChainRemainingOf(spLT, src, null), 0) === 5);
const chainForLot = [[spLO, lo], [spCM, cm], [spBO, bo], [spPS, ps], [spLT, lt]];
chainForLot.forEach(([, record]) => { delete record.lotCode; });
check('H12a: dữ liệu cũ vẫn truy ngược mã lô qua các liên kết công đoạn',
  chainForLot.every(([spec, record]) =>
    x1.x1ChainDisplay(spec, record).lotCode === 'SS-2026-0910-01'));
chainForLot.forEach(([, record]) => { record.lotCode = 'SS-2026-0910-01'; });
check('H13: chip đếm 5 thẻ đuôi trả SỐ LIỆU thật (không còn "Sắp có"/"–")',
  ALL5.every(s => !['Sắp có', '–'].includes(x1.x1CardCountText(s.cardId))) &&
  ['catMat', 'bo', 'phoiSay', 'locThanh']
    .every(k => k === 'bo'
      ? x1.x1CardCountText(x1.x1ChainSpecByKey(k).cardId) === 'Tồn 750 kg'
      : k === 'phoiSay'
        ? x1.x1CardCountText(x1.x1ChainSpecByKey(k).cardId) === 'Tồn 5 kg'
        : k === 'locThanh'
          ? x1.x1CardCountText(x1.x1ChainSpecByKey(k).cardId) === 'Tồn 5 kg'
          : x1.x1CardCountText(x1.x1ChainSpecByKey(k).cardId) === 'Hết tồn') &&
  /^Tồn /.test(x1.x1CardCountText(spLO.cardId)));

// ── SỬA trả lại phần của lượt đang sửa (excludeId) ──
x1.editX1Chain(spLO, lo.id); // vào mode sửa
document.getElementById('x1-loc-ong-in').value = '400';
document.getElementById('x1-loc-ong-ok').value = '380';
document.getElementById('x1-loc-ong-loai').value = '20';
x1.handleX1ChainSubmit(spLO, { preventDefault(){} });
check('H14: sửa lượt Lọc Ống 800 → 400 kg trả lại 400kg cho nguồn Bốc',
  state.xuong1LocOngRecords.length === 1 &&
  state.xuong1LocOngRecords[0].qtyIn === 400 &&
  x1.x1ChainRemainingOf(spLO, bocH, null) === 600);
check('H15: sửa KHÔNG sinh bản ghi trùng (vẫn đúng 1 lượt)',
  state.xuong1LocOngRecords.length === 1 && state.x1LocOngEditId === null);

// ── XÓA có tombstone ──
const delId = lt.id;
globalThis.confirm = () => true;
x1.deleteX1Chain(spLT, delId);
check('H16: xóa lượt Lọc Thanh → mảng trống + tồn Phơi Sấy trả lại 35kg',
  state.xuong1LocThanhRecords.length === 0 && x1.x1ChainRemainingOf(spPS, ps, null) === 35);

// ── RENDER thẻ ngày + thanh tồn của 1 thẻ đuôi ──
x1.renderX1ChainCard(spLO);
check('H17: render thẻ Lọc Ống → hiển thị mã lô trong lịch sử',
  document.getElementById('x1-loc-ong-day-cards').innerHTML.includes('SS-2026-0910-01'));
check('H17b: lịch sử Lọc Ống vẫn hiển thị nguồn và thống kê',
  document.getElementById('x1-loc-ong-day-cards').innerHTML.includes('Vầu/nứa tươi') &&
  document.getElementById('x1-loc-ong-stock-bar').innerHTML.length > 0 &&
  document.getElementById('x1-loc-ong-stats').innerHTML.includes('Lượt lọc ống'));
check('H17c: xuất Excel chuỗi Xưởng 1 có cột Mã Lô',
  exportSrc.includes("'Mã Lô'") && exportSrc.includes("d.lotCode || ''"));
check('H17d: xuất Excel Lọc Ống gọi KL Loại là KL Sót Mắt, công đoạn khác giữ nhãn chung',
  exportSrc.includes("spec.key === 'locOng' ? 'KL Sót Mắt (kg)' : 'KL Loại (kg)'"));
state.xuong1SaySinhRecords = saySinhRecordsBeforeChain;

check('H18: 5 form có đủ nguồn · ô tính · nút định mức data-admin-only',
  ALL5.every(s => {
    const p = s.prefix;
    return idxHtml.includes(`id="x1-${p}-form"`) && idxHtml.includes(`id="x1-${p}-calc"`) &&
      new RegExp(`id="btn-x1-${p}-rate"[^>]*data-admin-only`).test(idxHtml);
  }));
check('H19: events.js nối đủ 5 form (submit · cancel · src change · ô tính · định mức · ủy quyền)',
  eventsSrc.includes('X1_CHAIN_SPECS.forEach(sp => {') &&
  eventsSrc.includes("safeOn(base + '-form', 'submit'") &&
  eventsSrc.includes("safeOn(base + '-src', 'change'") &&
  eventsSrc.includes("['in', 'ok', 'loai'].forEach") &&
  eventsSrc.includes("safeOn('btn-' + base + '-rate', 'click'") &&
  eventsSrc.includes("closest('[data-x1-edit]')") &&
  eventsSrc.includes("closest('[data-x1-delete]')"));
check('H20: storage · cloud · history · main · capacity giữ dữ liệu cũ nhưng bỏ Phơi Sấy khỏi công suất',
  ['restoreXuong1LocOng', 'restoreXuong1CatMat', 'restoreXuong1Bo', 'restoreXuong1PhoiSay', 'restoreXuong1LocThanh']
    .every(n => storageSrc.includes('function ' + n)) &&
  ['xuong1LocOngRecords', 'xuong1CatMatRecords', 'xuong1BoRecords',
   'xuong1PhoiSayRecords', 'xuong1LocThanhRecords']
    .every(k => cloudSrc.includes(k + ': state.' + k) && historySrc.includes(k + ':')) &&
  mainSrc.includes('loadX1ChainAll()') &&
  capSrc.includes("id: 'x1locong'") && capSrc.includes("id: 'x1locthanh'") &&
  capSrc.includes("x1locthanh: 'x1locthanh'") &&
  !capSrc.includes("id: 'x1phoisay'") &&
  !capSrc.includes("'x2-mini-spark-x1-phoi-say'"));
check('H21: popup định mức X1 chỉ có 7 công đoạn thao tác',
  ['catOng', 'saySinhNew', 'saySinhRepeat', 'boc', 'locOng', 'catMat', 'bo', 'locThanh']
    .every(k => new RegExp(`<option value="${k}">`).test(idxHtml)) &&
  !new RegExp('<option value="phoiSay">').test(idxHtml) &&
  x1.x1RateOf('2026-09-10', 'locOng') === 0);

// ─── I. YÊU CẦU 12/10/2026: LỌC LÔ "CÂY" · BỎ QUA CẮT MẮT · VÙNG XƯỞNG 1 ──
console.log('--- I. LỌC CÂY + BỎ QUA CẮT MẮT + VÙNG THẺ X1 ---');
check('I1: nguồn Cắt Ống CHỈ nhận lô có chữ "cây" (lô X1 không chữ cây + lô X2 bị loại)',
  (() => { x1.fillX1CatOngOptions();
    const h = document.getElementById('x1-cat-ong-material').innerHTML;
    // x1m-a đã cắt (ẩn — D3), còn x1m-b/e chờ cắt; x1m-d (không chữ cây) + x2m-c (X2) loại
    return h.includes('x1m-b') && h.includes('x1m-e') && !h.includes('x1m-d') && !h.includes('x2m-c'); })());
check('I1b: x1IsCayLot khớp mềm — "Vầu CÂY"/"nua cay" nhận, "Vầu/nứa mua sẵn" loại',
  x1.x1IsCayLot({ type: 'Vầu CÂY tươi' }) && x1.x1IsCayLot({ type: 'nua cay kho' }) &&
  x1.x1IsCayLot({ type: 'Luồng cây xô' }) && !x1.x1IsCayLot({ type: 'Vầu/nứa mua sẵn' }) &&
  !x1.x1IsCayLot({ type: '' }) && !x1.x1IsCayLot(null));

// ── Lô Lọc Ống sinh ra từ chuỗi ĐẦU TIÊN là Cắt Ống → BỎ QUA Cắt Mắt ──
// (dùng lại lượt sấy ss + lượt cắt ống co của mục D — chuỗi link nguyên vẹn)
state.xuong1BocRecords.push({
  id: 'boc-via', date: '2026-09-20', qty: 2060, saySinhId: ss.id,
  materialType: 'Vầu cây tươi', supplier: 'Tế', srcType: 'Vầu cây tươi', srcSupplier: 'Tế'
});
state.xuong1LocOngRecords.push({
  id: 'lo-via', bocId: 'boc-via', lotCode: 'SS-2026-0920-01', date: '2026-09-21', qtyIn: 500, qtyOk: 480, qtyLoai: 100,
  srcType: 'Vầu cây tươi', srcSupplier: 'Tế', srcDate: '2026-09-10'
});
const loVia = state.xuong1LocOngRecords.find(r => r.id === 'lo-via');
check('I2: x1LocOngViaCutOng truy được chuỗi Lọc Ống → Bốc → Sấy Sinh → Cắt Ống',
  x1.x1LocOngViaCutOng(loVia) === true && x1.x1LocOngViaCutOng({ id: 'x', bocId: 'không-có' }) === false &&
  x1.x1LocOngViaCutOng(null) === false);
check('I3: lô ĐÃ qua Cắt Ống ẨN khỏi ô chọn CẮT MẮT (kể cả khi còn tồn)',
  x1.x1ChainRemainingOf(spCM, loVia, null) === 100 &&
  (() => { x1.fillX1ChainOptions(spCM);
    return !document.getElementById('x1-cat-mat-src').innerHTML.includes('lo-via'); })());
// Lượt CẮT MẮT CŨ vẫn đóng góp đầu ra riêng; không trừ chéo vào Ống Đạt từ Lọc.
state.xuong1CatMatRecords.push({
  id: 'cm-legacy', locOngId: 'lo-via', date: '2026-09-19', qtyIn: 100, qtyOk: 95, qtyLoai: 5,
  srcType: 'Vầu cây tươi', srcSupplier: 'Tế'
});
const viaGroup = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === 'lo-via'));
check('I4: lô có 480kg Ống Đạt từ Lọc + 95kg Đạt từ Cắt Mắt, không trừ chéo',
  !!viaGroup && x1.x1ChainRemainingOf(spBO, viaGroup, null) === 575 &&
  x1.x1ChainRemainingOf(spCM, loVia, null) === 0);
check('I5: ô chọn Bổ gom theo mã lô sống và tự tính tổng 575kg từ hai nhánh',
  (() => { x1.fillX1ChainOptions(spBO);
    const h = document.getElementById('x1-bo-src').innerHTML;
    document.getElementById('x1-bo-src').value = viaGroup.id;
    x1.x1ChainSyncLinked(spBO, true);
    return h.includes('Theo lô: Lọc Ống + Cắt Mắt') &&
           h.includes('[V260910001]') && h.includes('Tồn 575/2.060 kg') &&
           document.getElementById('x1-bo-in').value === '575'; })());
const oldViaOk = loVia.qtyOk, oldCmOk = state.xuong1CatMatRecords.find(r => r.id === 'cm-legacy').qtyOk;
loVia.qtyOk = 480.5;
state.xuong1CatMatRecords.find(r => r.id === 'cm-legacy').qtyOk = 95.25;
x1.fillX1ChainOptions(spBO);
document.getElementById('x1-bo-src').value = viaGroup.id;
x1.x1ChainSyncLinked(spBO, true);
check('I5a: tự điền giữ nguyên phần thập phân của tổng hai nhánh',
  document.getElementById('x1-bo-in').value === '575.75');
loVia.qtyOk = oldViaOk;
state.xuong1CatMatRecords.find(r => r.id === 'cm-legacy').qtyOk = oldCmOk;
hFill(spBO, loVia.id, '2026-09-22', 575, 370, 10);
const boVia = state.xuong1BoRecords.find(r =>
  Array.isArray(r.sourceAllocations) && r.sourceAllocations.some(a => a.sourceId === 'lo-via'));
check('I6: lượt Bổ lưu phân bổ vào cả hai nguồn; hết tồn của lô và tự ẩn',
  !!boVia && !boVia.catMatId && !boVia.locOngId &&
  boVia.sourceAllocations.some(a => a.sourceType === 'locOng' && a.sourceId === 'lo-via' && a.qty === 480) &&
  boVia.sourceAllocations.some(a => a.sourceType === 'catMat' && a.sourceId === 'cm-legacy' && a.qty === 95) &&
  x1.x1ChainRemainingOf(spBO, loVia, null) === 0 &&
  x1.x1ChainRemainingOf(spBO, state.xuong1CatMatRecords.find(r => r.id === 'cm-legacy'), null) === 0 &&
  (() => { x1.fillX1ChainOptions(spBO);
    return !document.getElementById('x1-bo-src').innerHTML.includes('[SS-2026-0920-01]'); })());
check('I6a: giờ Bổ lấy đúng vị trí HR "Bổ ống 1", không lấy "Bổ ống 2"',
  boVia.worker === 'Nguyễn Bổ Một' && !boVia.worker.includes('Nguyễn Bổ Hai') &&
  boVia.workHours > 0 && boVia.workHoursHC > 0);
state.x1Rates.bo = { '2026-09': 1 };
check('I6b: thẻ ngày Bổ có công suất và hiệu suất theo định mức tháng như Xưởng 2',
  (() => { x1.renderX1ChainCard(spBO);
    const h = document.getElementById('x1-bo-day-cards').innerHTML;
    const cap = h.match(/Công suất thực tế: <strong>([^<]+)<\/strong>/);
    const eff = h.match(/Hiệu suất: <strong><strong[^>]*>([^<]+)<\/strong>/);
    return x1.x1RateOf('2026-09-22', 'bo') === 1 &&
      !!cap && /\d/.test(cap[1]) && !!eff && /\d/.test(eff[1]) && eff[1].includes('%');
  })());
check('I7: chip Cắt Mắt hết tồn cho lô đã đi theo nhánh bỏ qua',
  x1.x1CardCountText('x1-cat-mat-card') === 'Hết tồn' &&
  spCM.srcVisible(loVia) === false &&
  /^Tồn /.test(x1.x1CardCountText('x1-bo-card')));
check('I8: bảng lịch sử Bổ hiện rõ nguồn tổng hợp theo lô',
  (() => { x1.renderX1ChainCard(spBO);
    return document.getElementById('x1-bo-day-cards').innerHTML.includes('Ống Đạt từ Lọc Ống + Sót Mắt đã Cắt Mắt'); })());
(() => {
    x1.editX1Chain(spBO, boVia.id);
    document.getElementById('x1-bo-in').value = '500';
    x1.handleX1ChainSubmit(spBO, { preventDefault(){} });
})();
check('I8a: sửa lượt Bổ cập nhật cùng bản ghi thành 500kg',
  boVia.qtyIn === 500 && boVia.qtyOk === 500 && boVia.qtyLoai === 0 &&
  state.xuong1BoRecords.filter(r => r.boSourceGroupId === boVia.boSourceGroupId).length === 1);
check('I8b: sửa Bổ vẫn lấy 95kg từ Cắt Mắt',
  boVia.sourceAllocations.some(a => a.sourceType === 'catMat' && a.qty === 95));
check('I8c: sửa Bổ lấy 405kg từ Lọc Ống',
  boVia.sourceAllocations.some(a => a.sourceType === 'locOng' && a.qty === 405));
check('I8d: sửa Bổ trả 75kg còn lại về tồn theo lô',
  (() => {
    const editedGroup = x1.x1ChainPending(spBO).find(g => g.id === boVia.boSourceGroupId);
    return !!editedGroup && x1.x1ChainRemainingOf(spBO, editedGroup, null) === 75;
  })());
check('I8e: xóa lượt Bổ trả lại lượng đã dùng ở cả Lọc Ống và Cắt Mắt',
  (() => {
    x1.deleteX1Chain(spBO, boVia.id);
    const restored = x1.x1ChainPending(spBO).find(g => g.sources.some(s => s.sourceId === 'lo-via'));
    return !state.xuong1BoRecords.includes(boVia) && !!restored &&
      x1.x1ChainRemainingOf(spBO, restored, null) === 575;
  })());
const legacyBoDirect = {
  id: 'legacy-bo-direct', locOngId: lo.id, date: '2026-09-23',
  qtyIn: 20, qtyOk: 18, qtyLoai: 2, lotCode: 'SS-2026-0910-01'
};
state.xuong1BoRecords.push(legacyBoDirect);
check('I8f: lượt Bổ cũ liên kết Lọc Ống vẫn hiển thị đúng nguồn và mã lô',
  x1.x1ChainDisplay(spBO, legacyBoDirect).srcRoute === 'Lọc Ống — bỏ qua Cắt Mắt' &&
  x1.x1ChainDisplay(spBO, legacyBoDirect).lotCode === 'SS-2026-0910-01');
x1.editX1Chain(spBO, legacyBoDirect.id);
document.getElementById('x1-bo-in').value = '30';
x1.handleX1ChainSubmit(spBO, { preventDefault(){} });
check('I8g: sửa lượt Bổ cũ đổi sang liên kết phân bổ mới mà không tạo lượt trùng',
  !legacyBoDirect.locOngId && !legacyBoDirect.catMatId &&
  legacyBoDirect.sourceAllocations.some(a =>
    a.sourceType === 'locOng' && a.sourceId === lo.id && a.qty === 30) &&
  state.xuong1BoRecords.filter(r => r.id === legacyBoDirect.id).length === 1);
const legacyBoCatMat = {
  id: 'legacy-bo-catmat', catMatId: 'cm-legacy', date: '2026-09-23',
  qtyIn: 10, qtyOk: 9, qtyLoai: 1, lotCode: 'SS-2026-0920-01'
};
state.xuong1BoRecords.push(legacyBoCatMat);
check('I8h: lượt Bổ cũ liên kết Cắt Mắt vẫn truy được lô và nguồn',
  x1.x1ChainDisplay(spBO, legacyBoCatMat).srcRoute === 'Cắt Mắt' &&
  x1.x1ChainDisplay(spBO, legacyBoCatMat).lotCode === 'V260910001');

// ── CẤU TRÚC: 8 công đoạn Xưởng 1 bọc đủ 3 vùng như Xưởng 2 ──
check('I9: 8 công đoạn Xưởng 1 bọc vùng .x2-zone — Sấy Sinh 2 vùng, 7 thẻ còn lại 3 vùng = 23 vùng',
  (() => { const blk = idxHtml.slice(idxHtml.indexOf('id="x1-cat-ong-card"'), idxHtml.indexOf('id="x1-kho-card"'));
    return (blk.match(/class="x2-zone"/g) || []).length === 23 &&
      (blk.match(new RegExp('data-zone="1"', 'g')) || []).length === 8 &&
      (blk.match(new RegExp('data-zone="2"', 'g')) || []).length === 7 &&
      (blk.match(new RegExp('data-zone="3"', 'g')) || []).length === 8; })());
check('I10: nhãn form phản ánh quy tắc mới (CHỈ lô chữ "CÂY" · bỏ qua Cắt Mắt)',
  idxHtml.includes('CHỈ hiện lô CÓ CHỮ "CÂY"') &&
  idxHtml.includes('lô ĐÃ qua Cắt Ống hiện ở thẻ Bổ (bỏ qua Cắt Mắt)') &&
  idxHtml.includes('Gom theo lô: Ống Đạt từ Lọc Ống + phần Ống Sót Mắt đã Cắt Mắt') &&
  idxHtml.includes('Lô đã qua Cắt Ống vẫn giữ nhánh bỏ qua Cắt Mắt.'));
check('I11: SPEC thẻ Bổ gom theo lô và khớp riêng vị trí HR "Bổ ống 1"',
  typeof spBO.sourceGroups === 'function' && typeof spBO.sourceAllocationsOf === 'function' &&
  spBO.posMatch('Bổ ống 1') && !spBO.posMatch('Bổ ống 2') &&
  typeof spCM.srcVisible === 'function' && spBO.altSrcField === 'locOngId');

// ─── J. SẤY SINH 2 NGUỒN — LÔ VẦU/NỨA KHÔNG CHỮ "CÂY" SẤY THẲNG ────────
// (12/10/2026: nguồn ① lượt Cắt Ống (Vầu cây) · nguồn ② lô NL Xưởng 1
//  KHÔNG chữ "cây" — sấy THẲNG, bỏ qua Cắt Ống)
console.log('--- J. SẤY SINH 2 NGUỒN ---');
const mDirect = (state.materialRecords || []).find(m => m.id === 'x1m-d');
check('J1: ô chọn Sấy Sinh có 2 nhóm — Cắt Ống + "Nhập thẳng … bỏ qua Cắt Ống" (chỉ lô không chữ cây)',
  (() => { x1.fillX1SaySinhOptions();
    const h = document.getElementById('x1-say-sinh-source').innerHTML;
    return h.includes('optgroup') && h.includes('Từ Cắt Ống') &&
           h.includes('Nhập thẳng Vầu/Nứa — bỏ qua Cắt Ống') &&
           h.includes('x1m-d') && h.includes('còn 600 kg') &&
           !h.includes('x1m-b') && !h.includes('x1m-e') && !h.includes('x2m-c'); })());
check('J2: helper tồn nguồn thẳng (600kg) + x1SaySinhFindSrc phân loại đúng nhánh',
  x1.x1SaySinhDirectRemainingOf(mDirect, null) === 600 &&
  (() => { const f = x1.x1SaySinhFindSrc('x1m-d'); return f && f.kind === 'material'; })() &&
  (() => { const f = x1.x1SaySinhFindSrc(co.id); return f && f.kind === 'catOng'; })() &&
  x1.x1SaySinhFindSrc('không-tồn-tại') === null);

// Ghi lượt sấy THẲNG — chặn trước
document.getElementById('x1-say-sinh-source').value = 'x1m-d';
document.getElementById('x1-say-sinh-date').value = '2026-09-25';
x1.x1SaySinhRenderAllocations();
document.getElementById('x1-say-sinh-allocation-x1m-d').value = '700'; // VƯỢT 600
document.getElementById('x1-say-sinh-sulfur-qty').value = '2';
x1.handleX1SaySinhSubmit({ preventDefault(){} });
check('J3: CHẶN KL sấy thẳng vượt phần còn lại của lô (700 > 600) — vẫn 1 lượt cũ',
  state.xuong1SaySinhRecords.length === 1);
document.getElementById('x1-say-sinh-allocation-x1m-d').value = '200';
x1.handleX1SaySinhSubmit({ preventDefault(){} });
const ssDirect = state.xuong1SaySinhRecords.find(r => r.materialId === 'x1m-d');
check('J4: ghi lượt sấy thẳng 200kg — ghi materialId (catOngId rỗng) + tồn lô về 400kg',
  !!ssDirect && !ssDirect.catOngId && x1.x1SaySinhDirectRemainingOf(mDirect, null) === 400);

check('J5: thanh tồn + chip Sấy Sinh CỘNG cả 2 nhánh (350 Cắt Ống + 400 thẳng = 750kg)',
  (() => { x1.renderX1SaySinhCard();
    return document.getElementById('x1-say-sinh-stock-bar').innerHTML.includes('750'); })() &&
  x1.x1CardCountText('x1-say-sinh-card').startsWith('Tồn 750 kg'));

check('J6: sửa lượt sấy thẳng khôi phục ô nguồn x1m-d + excludeId trả phần lượt (600)',
  (() => { x1.editX1SaySinh(ssDirect.id);
    const ok = document.getElementById('x1-say-sinh-source').value === 'x1m-d';
    const rest = x1.x1SaySinhDirectRemainingOf(mDirect, ssDirect.id);
    x1.resetX1SaySinhForm();
    return ok && rest === 600; })());

check('J7: bảng lịch sử lượt sấy thẳng hiện dòng chú "Nhập thẳng — bỏ qua Cắt Ống"',
  (() => { x1.renderX1SaySinhCard();
    const h = document.getElementById('x1-say-sinh-day-cards').innerHTML;
    return h.includes('bỏ qua Cắt Ống') && h.includes('200'); })());
check('J8: nhãn form diễn giải 2 nguồn + capacity.js vẫn đọc x1SaySinhDisplay + thẻ Bốc nhận nguồn sấy thẳng',
  x2Src.includes('phiếu đầu vào ở form trên rồi ghi chu kỳ sấy') &&
  capSrc.includes('x1SaySinhDisplay') &&
  (() => { x1.fillX1BocOptions();
    return document.getElementById('x1-boc-source').innerHTML.includes('x1ss-'); })());

// ─── K. CẮT NHIỀU LẦN + KL MẮT/NGỌN + CHỐT HAO HỤT (13/10/2026) ────
// 1 lô NL X1 có thể cắt NHIỀU lần; 4 ô KL (Đạt/Loại/Mắt/Ngọn) cộng dồn
// không được vượt KL đầu vào; tick "Đã cắt xong" → chốt hao hụt + khóa lô.
console.log('--- K. CẮT NHIỀU LẦN + HAO HỤT ---');
check('K1: form Cắt Ống có 4 ô KL (dat/loai/mat/ngon) + checkbox "Đã cắt xong" + max=99999',
  ['x1-cat-ong-kl-dat', 'x1-cat-ong-kl-loai', 'x1-cat-ong-kl-mat', 'x1-cat-ong-kl-ngon']
    .every(id => idxHtml.includes(`id="${id}"`)) &&
  idxHtml.includes('id="x1-cat-ong-done"') && /max="99999"/.test(idxHtml) &&
  idxHtml.includes('Đã cắt xong lô này'));
check('K2: CSS 4 ô hẹp (.x1-co-kg) + hàng chốt (.x1-co-done-row) + chip (.x1-co-done-tag)',
  stylesCss.includes('.x1-co-kg') && stylesCss.includes('.x1-co-done-row') &&
  stylesCss.includes('.x1-co-done-tag'));
check('K3: events.js nối 4 ô input + checkbox change vào x1CatOngCalc',
  eventsSrc.includes("'x1-cat-ong-kl-mat'") && eventsSrc.includes("'x1-cat-ong-kl-ngon'") &&
  eventsSrc.includes("'x1-cat-ong-done', 'change'"));
state.materialRecords.push(
  { id: 'x1m-f', type: 'Vầu cây cắt nhiều lần', supplier: 'Tế', location: 'xuong-1', code: 'NNF06', weight: 800, date: '2026-09-15', createdAt: '2026-09-15T02:00:00.000Z' });
function kCut(matId, d, dat, loai, matKg, ngon, done) {
  document.getElementById('x1-cat-ong-material').value = matId;
  document.getElementById('x1-cat-ong-date').value = d;
  document.getElementById('x1-cat-ong-kl-dat').value = String(dat);
  document.getElementById('x1-cat-ong-kl-loai').value = String(loai);
  document.getElementById('x1-cat-ong-kl-mat').value = String(matKg);
  document.getElementById('x1-cat-ong-kl-ngon').value = String(ngon);
  document.getElementById('x1-cat-ong-done').checked = !!done;
  x1.handleX1CatOngSubmit({ preventDefault(){} });
}
kCut('x1m-f', '2026-09-15', 300, 50, 20, 10, false);
const kfRecs = () => (state.xuong1CatOngRecords || []).filter(r => r.materialId === 'x1m-f');
const matF = (state.materialRecords || []).find(m => m.id === 'x1m-f');
check('K4: cắt lượt 1 (300+50+20+10=380) — lô x1m-f VẪN hiện ở ô chọn (còn 420) vì CHƯA chốt xong',
  kfRecs().length === 1 && kfRecs()[0].klMat === 20 && kfRecs()[0].klNgon === 10 &&
  x1.x1CatOngLotUsedOf('x1m-f', null) === 380 &&
  x1.x1CatOngLotRemainingOf(matF, null) === 420 &&
  x1.x1CatOngLotTurnsOf('x1m-f') === 1 &&
  (() => { x1.fillX1CatOngOptions();
    return document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-f'); })());
kCut('x1m-f', '2026-09-16', 300, 100, 20, 20, false);
check('K5: CHẶN lượt 2 vượt phần còn lại (380 + 440 = 820 > 800) — vẫn 1 lượt',
  kfRecs().length === 1);
kCut('x1m-f', '2026-09-16', 200, 50, 30, 20, false);
check('K6: cắt lượt 2 (300) — cộng dồn 680, còn 120, 2 lượt, lô vẫn hiện ở ô chọn',
  kfRecs().length === 2 && x1.x1CatOngLotUsedOf('x1m-f', null) === 680 &&
  x1.x1CatOngLotRemainingOf(matF, null) === 120 && x1.x1CatOngLotTurnsOf('x1m-f') === 2 &&
  (() => { x1.fillX1CatOngOptions();
    return document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-f'); })());
kCut('x1m-f', '2026-09-17', 100000, 0, 0, 0, false);
check('K7: CHẶN ô KL vượt 5 chữ số (100000 > 99999) — vẫn 2 lượt', kfRecs().length === 2);
kCut('x1m-f', '2026-09-17', 0, 0, 0, 0, true);
check('K8: tick "Đã cắt xong" — cờ lotDone trên CẢ 2 lượt + hao hụt 120 + lô ẨN khỏi ô chọn',
  kfRecs().length === 2 && kfRecs().every(r => r.lotDone === true) &&
  x1.x1CatOngLotDoneOf('x1m-f') === true &&
  (() => { x1.fillX1CatOngOptions();
    return !document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-f'); })());
check('K9: display trả lotDone=true + loss=120 (hao hụt = đầu vào − cộng dồn)',
  (() => { const d = x1.x1CatOngDisplay(kfRecs()[1]);
    return d.lotDone === true && d.loss === 120 && d.lotRemaining === 120 && d.turnKg === 300; })());
x1.editX1CatOng(kfRecs()[0].id);
document.getElementById('x1-cat-ong-kl-dat').value = '350';
document.getElementById('x1-cat-ong-done').checked = true;
x1.handleX1CatOngSubmit({ preventDefault(){} });
check('K10: sửa lượt 1 (đạt 300→350) khi lô đã chốt — hao hụt TÍNH LẠI 120→70 + vẫn giữ cờ',
  x1.x1CatOngLotUsedOf('x1m-f', null) === 730 &&
  x1.x1CatOngLotRemainingOf(matF, null) === 70 &&
  x1.x1CatOngLotDoneOf('x1m-f') === true &&
  (() => { const d = x1.x1CatOngDisplay(kfRecs()[0]);
    return d.loss === 70 && d.lotDone === true; })());
x1.editX1CatOng(kfRecs()[1].id);
document.getElementById('x1-cat-ong-done').checked = false;
x1.handleX1CatOngSubmit({ preventDefault(){} });
check('K11: bỏ tick "Đã cắt xong" — cờ gỡ hết + lô hiện lại ở ô chọn (còn 70)',
  kfRecs().every(r => !r.lotDone) && x1.x1CatOngLotDoneOf('x1m-f') === false &&
  x1.x1CatOngLotRemainingOf(matF, null) === 70 &&
  (() => { x1.fillX1CatOngOptions();
    return document.getElementById('x1-cat-ong-material').innerHTML.includes('x1m-f'); })());
check('K12: chip launcher Cắt Ống = TỔNG phần CHƯA cắt của MỌI lô chờ (x1m-f góp 70, không phải 800)',
  (() => {
    const pend = x1.x1MaterialInputs().filter(m =>
      !x1.x1CatOngLotDoneOf(m.id) && x1.x1CatOngLotRemainingOf(m, null) > 0);
    const total = pend.reduce((s, m) => s + x1.x1CatOngLotRemainingOf(m, null), 0);
    const chip = x1.x1CardCountText('x1-cat-ong-card');
    return chip === `Tồn ${total.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg` && total > 0;
  })());
check('K13: lượt CŨ thiếu klMat/klNgon → display hiểu bằng 0 (không vỡ bảng/capacity)',
  (() => { const old = { materialId: 'x1m-f', klDat: 100, klLoai: 10 };
    const d = x1.x1CatOngDisplay(old);
    return d.klMat === 0 && d.klNgon === 0 && d.turnKg === 110; })());
check('K14: capacity.js đọc turnKg (KL cắt được/lượt) — cắt nhiều lần không đếm trùng',
  capSrc.includes('qty: d.turnKg') && capSrc.includes('d.turnKg'));

state.xuong1BocRecords.push({
  id: 'boc-stock-denominator', date: '2026-11-09', qty: 2060,
  saySinhId: ss.id, srcType: 'Vầu', srcSupplier: 'Nhà Khanh'
});
state.xuong1LocOngRecords.push({
  id: 'loc-ong-stock-denominator', bocId: 'boc-stock-denominator',
  lotCode: 'V261019002', date: '2026-11-09', qtyIn: 2060, qtyOk: 2056, qtyLoai: 4,
  srcType: 'Vầu', srcSupplier: 'Nhà Khanh'
});
x1.fillX1ChainOptions(spBO);
check('K15: nguồn Bổ gom mã lô sống hiển thị đúng lượng còn / tổng lượng gốc từ Bốc',
  document.getElementById('x1-bo-src').innerHTML.includes('Tồn 2.621/4.120 kg'));

state.xuong1LocThanhRecords = [
  {
    id: 'warehouse-loc-thanh', date: '2026-11-10', mode: 'loc-thanh',
    lotCode: 'W01', srcType: 'Vầu thanh không cạo', qtyIn: 50, qtyOk: 40, qtyLoai: 5,
    matrixRows: [{ width: 11, len: 50, weights: { A: 25, A1: 15, loai: 5 } }]
  },
  { id: 'warehouse-bo-xo', date: '2026-11-11', mode: 'bo-xo', lotCode: 'W02', qtyIn: 15, qtyOk: 12, qtyLoai: 3 },
  {
    id: 'warehouse-legacy-count', date: '2026-11-12', mode: 'loc-thanh',
    lotCode: 'W03', qtyIn: 10, qtyOk: 3, qtyLoai: 1,
    matrixRows: [{ len: 60, counts: { A: 3, loai: 1 } }]
  }
];
const warehouseStock = x1.x1WarehouseStockSummary();
check('K16: Kho Nan Xưởng 1 tự cộng kg đạt, tách Bó Xô và không tính Loại/SL cũ thành kg',
  warehouseStock.totalKg === 52 && warehouseStock.locThanhKg === 40 &&
  warehouseStock.boXoKg === 12 && warehouseStock.legacyCount === 3);
check('K17: chip Kho Nan hiển thị tổng thành phẩm tự tính',
  x1.x1CardCountText('x1-kho-card') === 'Tồn 52 kg');
x1.x2OpenCard('x1-kho-card');
const warehouseHtml = document.getElementById('x1-kho-inventory').innerHTML;
check('K18: vùng 2 = LỊCH SỬ XUẤT KHO (bảng ma trận đã gỡ — chi tiết tồn xem ở popup)',
  (warehouseHtml.includes('x1-kho-history-block') ||
   warehouseHtml.includes('Chưa có giao dịch xuất hàng / tiêu hủy nào')) &&
  !warehouseHtml.includes('x1-kho-matrix') &&
  !warehouseHtml.includes('Phân loại tham khảo'));
x1.x2CloseOpenCard();
check('K19: nút Lùi mở Bổ và nút Tiến mở Kho Nan Xưởng 1',
  x1.x1LocThanhNavigateStage(-1) && state.x2OpenCardId === 'x1-bo-card' &&
  (x1.x2CloseOpenCard(), x1.x1LocThanhNavigateStage(1)) &&
  state.x2OpenCardId === 'x1-kho-card' &&
  eventsSrc.includes("safeOn('btn-x1-lt-stage-prev'") &&
  eventsSrc.includes("safeOn('btn-x1-lt-stage-next'"));

// ─── K2. KHO NAN XƯỞNG 1 — SỬA LỖI "BẤM NÚT KHÔNG CÓ TÁC DỤNG" + NÚT ĐỔ MÀU ──
// Lỗi gốc: `x1KhoExportFormHtml` quyết định mở form bằng
// `getElementById('x1-kho-export-form')?.classList.contains('show')` — element bị innerHTML
// dựng lại mỗi lần render nên KHÔNG TỒN TẠI ⇒ isOpen luôn false ⇒ bấm Xuất hàng/Tiêu hủy
// chỉ đổi state rồi vẽ lại toolbar, không bao giờ hiện form.
check('K20: trạng thái mở form dựa theo STATE, bỏ hẳn kiểm tra classList.contains(\'show\') trên DOM',
  !x2Src.includes("getElementById('x1-kho-export-form')?.classList.contains('show')") &&
  x2Src.includes('const isOpen = !!f.type;'));
state.x1KhoExportForm = { type: 'xuat', material: '', width: 0, len: 0, qty: 0, note: '' };
x1.x2CloseOpenCard(); x1.x2OpenCard('x1-kho-card'); // ép vẽ lại (thẻ đang mở từ K19)
const khoStatsOpen = document.getElementById('x1-kho-stats').innerHTML;
check('K21: state có type → ma trận Loại nguyên liệu/Chiều dài/Bản rộng/Lưu phiếu',
  khoStatsOpen.includes('id="x1-kho-export-form"') &&
  khoStatsOpen.includes('data-x1-kho-export-save') &&
  khoStatsOpen.includes('Lưu phiếu') &&
  !khoStatsOpen.includes('Thêm dòng') &&
  khoStatsOpen.includes('Tổng dòng') &&
  khoStatsOpen.includes('Tổng kg') &&
  khoStatsOpen.includes('Loại nguyên liệu') &&
  khoStatsOpen.includes('Chiều dài') &&
  khoStatsOpen.includes('Bản rộng') &&
  khoStatsOpen.includes('x1-kho-export-material') &&
  khoStatsOpen.includes('x1-kho-export-size') &&
  khoStatsOpen.includes('x1-kho-export-qty'));
check('K21A: form kho không giữ nguyên liệu/kích thước đã hết hoặc stale',
  (() => {
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[{ material:'Nguyên liệu đã hết', width:99, len:99, qty:1, note:'' }],
      note:''
    };
    x1.x2CloseOpenCard(); x1.x2OpenCard('x1-kho-card');
    let html = document.getElementById('x1-kho-stats').innerHTML;
    if (html.includes('Nguyên liệu đã hết') || html.includes('99 ly × 99 mm')) return false;

    const real = (x1.x1WarehouseStockSummary().groups || [])
      .find(g => g.unit === 'kg' && (Number(g.qty) || 0) > 0);
    if (!real) return false;
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[{ material:String(real.material || ''), width:Number(real.width) || 0, len:Number(real.len) || 0, qty:1, note:'' }],
      note:''
    };
    x1.x2CloseOpenCard(); x1.x2OpenCard('x1-kho-card');
    html = document.getElementById('x1-kho-stats').innerHTML;
    const realCat = x1.x1KhoMatCategoryOf(real.material);
    return (html.includes(String(realCat || '')) || html.includes(String(real.material || ''))) &&
      html.includes('Chiều dài') &&
      html.includes('Bản rộng') &&
      html.includes('Tồn ') &&
      (html.includes('A') || html.includes('KL Bó') || html.includes('Loại'));
  })());
state.x1KhoExportForm = { type: '', material: '', width: 0, len: 0, qty: 0, note: '' };
x1.x2CloseOpenCard(); x1.x2OpenCard('x1-kho-card'); // ép vẽ lại (renderX1KhoCard không export)
const khoStatsClosed = document.getElementById('x1-kho-stats').innerHTML;
check('K22: state trống → hiển thị nút Xuất hàng / Tiêu hủy (không còn form)',
  khoStatsClosed.includes('data-x1-kho-export-open="xuat"') &&
  khoStatsClosed.includes('data-x1-kho-export-open="tieu-huy"') &&
  !khoStatsClosed.includes('x1-kho-export-save'));
check('K23: hàm đồng bộ ô nhập form được export + events nối change/input cho cả dòng legacy và dòng mới',
  typeof x1.x1KhoSyncFormFields === 'function' &&
  eventsSrc.includes('x1KhoSyncFormFields') &&
  eventsSrc.includes("'x1-kho-export-material', 'x1-kho-export-size', 'x1-kho-export-qty', 'x1-kho-export-note', 'x1-kho-export-date'") &&
  eventsSrc.includes('data-x1-kho-export-line-material') &&
  eventsSrc.includes('data-x1-kho-export-line-size') &&
  eventsSrc.includes('data-x1-kho-export-line-qty') &&
  eventsSrc.includes('data-x1-kho-export-line-note') &&
  eventsSrc.includes("['change', 'input']"));
check('K23D: form phiếu Kho Nan có ngày local, validate và lưu date thay vì createdAt',
  khoStatsOpen.includes('id="x1-kho-export-date"') &&
  x2Src.includes('date: f.date') &&
  x2Src.includes('Vui lòng chọn ngày xuất/tiêu hủy hợp lệ') &&
  x2Src.includes('const backupRaw = JSON.stringify(next)') &&
  x2Src.includes("trackDeleted('x1KhoExports'") &&
  x2Src.includes("untrackDeleted('x1KhoExports'"));
// Lưu giao dịch CHẠY THẬT: ô nhập stub trả giá trị người dùng → sync đọc kịp → không bị
// toast "Vui lòng chọn nguyên liệu" (lỗi cũ do f.material luôn rỗng) và không "Không đủ tồn"
// (lỗi cũ do options nguyên liệu không khớp material thực của tồn kho)
const khoMat = (x1.x1WarehouseStockSummary().groups.find(g => g.width === 11 && g.len === 50 && g.unit === 'kg') || {}).material || 'Vầu';
document.getElementById('x1-kho-export-material').value = khoMat;
document.getElementById('x1-kho-export-size').value = '11|50';
document.getElementById('x1-kho-export-qty').value = '10';
document.getElementById('x1-kho-export-note').value = 'bán thử';
state.x1KhoExportForm = { type: 'xuat', material: '', width: 0, len: 0, qty: 0, note: '' };
state.x1KhoExports = [];
state.releaseReadOnly = false;
if (typeof window !== 'undefined') {
  window.__BAMBU_RELEASE_READ_ONLY__ = false;
  window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
}
x1.x1KhoSaveExport();
const savedExp = (state.x1KhoExports || [])[0] || {};
check('K24: Lưu phiếu legacy đọc đúng ô nhập (nguyên liệu/kích thước/SL/ghi chú) và trừ tồn',
  !!savedExp.id && savedExp.type === 'xuat' && savedExp.material === khoMat &&
  savedExp.width === 11 && savedExp.len === 50 && savedExp.qty === 10 &&
  savedExp.note === 'bán thử' && savedExp.unit === 'kg' &&
  x1.x1WarehouseStockSummary().totalKg === 42); // 52 − 10 đã xuất
check('K24A: ma trận giữ fallback legacy và không còn dòng/thêm thủ công',
  (() => {
    state.x1KhoExportForm = { type: 'xuat', material: khoMat, width: 11, len: 50, qty: 5, note: 'legacy' };
    const fallback = x1.x1KhoNormalizeExportForm(state.x1KhoExportForm);
    const html = x1.x1KhoExportFormHtml();
    return fallback.lines.length === 1 &&
      fallback.lines[0].qty === 5 &&
      !html.includes('Thêm dòng') &&
      html.includes('Tổng dòng') &&
      html.includes('Tổng kg');
  })());
check('K24-MATRIX-BIND: source bind chip, bỏ document delegation và render gọi binding',
 (() => {
   const source = fs.readFileSync(new URL('../js/xuong2.js', import.meta.url), 'utf8');
   const events = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
   return source.includes('function x1KhoBindMatrixChipEvents()') &&
     source.includes('button[data-x1-kho-matrix-length]') &&
     source.includes('button[data-x1-kho-matrix-width]') &&
     source.includes('clone.addEventListener') &&
     source.includes('x1KhoBindMatrixChipEvents();') &&
     !events.includes("closest('[data-x1-kho-matrix-length]')") &&
     !events.includes("closest('[data-x1-kho-matrix-width]')");
 })());
check('K24-MATRIX-TOGGLE: helper đồng bộ thẻ, toggle length/width giữ state và xóa đúng line',
  (() => {
    if (typeof x1.x1KhoSyncMatrixCardsOnly !== 'function') return false;
    state.x1KhoExportForm = {
      type: 'xuat', material: 'Vầu',
      lengths: [1200, 1300], widths: [10, 12],
      lines: [
        { material: 'Vầu', width: 10, len: 1200, qty: 5, classes: { A: 5 }, note: 'keep-a' },
        { material: 'Vầu', width: 12, len: 1300, qty: 7, classes: { B: 7 }, note: 'keep-b' }
      ],
      note: ''
    };
    const cardClass = id => ({
      getAttribute: k => k === 'data-x1-kho-matrix-card' ? id : null,
      querySelectorAll: sel => sel === '[data-x1-kho-matrix-class]' ? [] : [],
      querySelector: sel => sel.startsWith('[data-x1-kho-matrix-note') ? { value: 'from-card' } : null
    });
    const oldQueryAll = document.querySelectorAll;
    document.querySelectorAll = sel => {
      if (sel !== '[data-x1-kho-matrix-card]') return [];
      const f = state.x1KhoExportForm;
      const cards = [];
      (f.widths || []).forEach(w => (f.lengths || []).forEach(l => cards.push(cardClass(`${w}|${l}`))));
      return cards;
    };
    const oldQuery = document.querySelector;
    document.querySelector = sel => sel === '[data-x1-kho-matrix-material]' ? { value: 'Vầu' } : null;
    x1.x1KhoSyncMatrixCardsOnly();
    x1.x1KhoToggleMatrixLength(1300);
    const lenState = state.x1KhoExportForm;
    x1.x1KhoToggleMatrixWidth(12);
    const widthState = state.x1KhoExportForm;
    document.querySelectorAll = oldQueryAll;
    document.querySelector = oldQuery;
    return lenState.activeLength === 1300 &&
      JSON.stringify(lenState.lengths) === JSON.stringify([1300]) &&
      widthState.widths.includes(10) && !widthState.widths.includes(12) &&
      widthState.material === 'Vầu' &&
      !widthState.lines.some(line => Number(line.width) === 12);
  })());
check('K24B: lưu batch nhiều dòng gom duplicate key và batchId, tổng tồn giảm đúng',
  (() => {
    state.releaseReadOnly = false;
    if (typeof window !== 'undefined') {
      window.__BAMBU_RELEASE_READ_ONLY__ = false;
      window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
    }
    state.xuong1LocThanhRecords = [
      { id:'batch-stock-a', date:'2026-11-20', mode:'loc-thanh', lotCode:'BA',
        srcType:'Vầu thanh không cạo', qtyOk:40,
        matrixRows:[{ width:11, len:50, weights:{A:25,A1:15,loai:0} }] },
      { id:'batch-stock-b', date:'2026-11-20', mode:'loc-thanh', lotCode:'BB',
        srcType:'Vầu thanh không cạo', qtyOk:20,
        matrixRows:[{ width:12, len:50, weights:{A:20,loai:0} }] }
    ];
    state.x1KhoExports = [];
    document.getElementById('x1-kho-export-material').value = 'Vầu thanh không cạo';
    document.getElementById('x1-kho-export-size').value = '11|50';
    document.getElementById('x1-kho-export-qty').value = '10';
    document.getElementById('x1-kho-export-note').value = 'dòng một';
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[
        { material:'Vầu thanh không cạo', width:11, len:50, qty:10, note:'dòng một' },
        { material:'Vầu thanh không cạo', width:12, len:50, qty:20, note:'dòng hai' }
      ],
      note:''
    };
    x1.x1KhoSaveExport();
    const records = state.x1KhoExports || [];
    const batchIds = [...new Set(records.map(r => r.batchId).filter(Boolean))];
    const stock = x1.x1WarehouseStockSummary();
    const group11Qty = stock.groups
      .filter(g => g.material === 'Vầu thanh không cạo' && g.width === 11 && g.len === 50)
      .reduce((sum, g) => sum + g.qty, 0);
    const group12Qty = stock.groups
      .filter(g => g.material === 'Vầu thanh không cạo' && g.width === 12 && g.len === 50)
      .reduce((sum, g) => sum + g.qty, 0);
    return records.length === 2 &&
      batchIds.length === 1 &&
      records.every(r => r.unit === 'kg' && r.createdAt && r.updatedAt && r.createdBy) &&
      group11Qty === 30 &&
      group12Qty === 0;
  })());
check('K24C: duplicate key cộng tồn và chặn khi tổng vượt tồn đã trừ export',
  (() => {
    state.releaseReadOnly = false;
    if (typeof window !== 'undefined') {
      window.__BAMBU_RELEASE_READ_ONLY__ = false;
      window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
    }
    state.xuong1LocThanhRecords = [{
      id:'duplicate-stock', date:'2026-11-21', mode:'loc-thanh', lotCode:'D',
      srcType:'Vầu thanh không cạo', qtyOk:40,
      matrixRows:[{ width:11, len:50, weights:{A:25,A1:15,loai:0} }]
    }];
    state.x1KhoExports = [];
    document.getElementById('x1-kho-export-material').value = 'Vầu thanh không cạo';
    document.getElementById('x1-kho-export-size').value = '11|50';
    document.getElementById('x1-kho-export-qty').value = '25';
    document.getElementById('x1-kho-export-note').value = '';
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[
        { material:'Vầu thanh không cạo', width:11, len:50, qty:25, note:'một' },
        { material:'Vầu thanh không cạo', width:11, len:50, qty:25, note:'hai' }
      ],
      note:''
    };
    x1.x1KhoSaveExport();
    return (state.x1KhoExports || []).length === 0 &&
      x1.x1WarehouseStockSummary().totalKg === 40;
  })());
check('K24D: backup save/restore và rollback khi localStorage ghi thất bại',
  (() => {
    const safeImportUsed = x2Src.includes("import { safeSetItemWithRecovery } from './storage.js'") &&
      x2Src.includes('safeSetItemWithRecovery(X1_KHO_EXPORT_BACKUP_KEY()') &&
      x2Src.includes('safeSetItemWithRecovery(STORAGE_KEY_X1_KHO_EXPORTS');
    const readbackRetryVerified = x2Src.includes('function x1KhoVerifyRawKey(key, expectedRaw)') &&
      x2Src.includes('for (let attempt = 0; attempt < 2; attempt++)') &&
      x2Src.includes('for (let read = 0; read < 2; read++)') &&
      x2Src.includes('x1KhoVerifyRawKey(STORAGE_KEY_X1_KHO_EXPORTS, mainRaw)') &&
      x2Src.includes('let eitherReadMatched = false') &&
      x2Src.includes('if (verification.ok)') &&
      x2Src.includes('eitherReadMatched = true') &&
      x2Src.includes('main verify failed (readback mismatch, actualLength=${mismatch.actualLength}, actualEqualsOld=${mismatch.actualEqualsOld})') &&
      x2Src.includes('const actualEqualsOld = verification.actual === oldMainRaw');
    const backupIsBestEffort = readbackRetryVerified &&
      x2Src.includes("console.warn('[Kho Nan Xưởng 1] Ghi bản dự phòng thất bại; commit chính vẫn được giữ:");
    const mainCatchReportsDetails = x2Src.includes("console.error('[Kho Nan Xưởng 1] Commit chính thất bại:") &&
      x2Src.includes('e.message') && x2Src.includes('e.name') &&
      x2Src.includes("reportStorageFailure('phiếu Kho Nan Xưởng 1'");
    const restoreVerifies = x2Src.includes('if (raw === null)') &&
      x2Src.includes('localStorage.removeItem(key);') &&
      x2Src.includes('return localStorage.getItem(key) === null;') &&
      x2Src.includes("safeSetItemWithRecovery(key, raw, 'khôi phục bộ nhớ Kho Nan Xưởng 1')") &&
      x2Src.includes('return localStorage.getItem(key) === raw;');
    const rollbackReportsRecoveryVerify = x2Src.includes('const mainRestored = x1KhoRestoreRawLocal(STORAGE_KEY_X1_KHO_EXPORTS, oldMainRaw);') &&
      x2Src.includes('const backupRestored = x1KhoRestoreRawLocal(X1_KHO_EXPORT_BACKUP_KEY(), oldBackupRaw);') &&
      x2Src.includes('if (!mainRestored || !backupRestored)');
    const deleteTombstoneRollback = x2Src.includes("trackDeleted('x1KhoExports', [id].filter(Boolean))") &&
      x2Src.includes("untrackDeleted('x1KhoExports', [id].filter(Boolean))") &&
      x2Src.includes("trackDeleted('x1KhoExports', ids)") &&
      x2Src.includes("untrackDeleted('x1KhoExports', ids)");
    state.releaseReadOnly = false;
    if (typeof window !== 'undefined') {
      window.__BAMBU_RELEASE_READ_ONLY__ = false;
      window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
    }
    const old = [{ id:'old-good', date:'2026-11-22', type:'xuat', material:'Vầu', width:11, len:50, qty:3, unit:'kg', note:'good' }];
    const next = [{ id:'next-save', date:'2026-11-22', type:'xuat', material:'Vầu', width:11, len:50, qty:4, unit:'kg', note:'next' }];
    state.x1KhoExports = old;
    localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, JSON.stringify(old));
    const committed = x1.x1KhoCommitExportState(next);
    const backupRaw = localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS + '_last_good_v1');
    const backupOk = !!backupRaw && JSON.parse(backupRaw)[0].id === 'next-save';
    const mainOk = committed && JSON.parse(localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS))[0].id === 'next-save';
    localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, '{bad-json');
    x1.loadX1KhoExports();
    const restoredByLoad = (state.x1KhoExports || [])[0]?.id === 'next-save';
    state.x1KhoExports = old;
    localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, JSON.stringify(old));
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = () => { throw new Error('offline write failure'); };
    const before = JSON.stringify(state.x1KhoExports);
    const failed = x1.x1KhoCommitExportState(next);
    localStorage.setItem = originalSetItem;
    const rolledBack = JSON.stringify(state.x1KhoExports) === before;
    return safeImportUsed && backupIsBestEffort && mainCatchReportsDetails && restoreVerifies && rollbackReportsRecoveryVerify &&
      deleteTombstoneRollback && backupOk && mainOk && restoredByLoad && !failed && rolledBack &&
      typeof x1.x1KhoRestoreLastExportBackup === 'function';
  })());
check('K24F: tồn theo nhóm rộng Vầu cộng đúng tên exact và matrix width/len/kinds khớp exact',
  (() => {
    const stock = { groups: [
      { unit:'kg', material:'Vầu xanh', width:11, len:50, kind:'A', qty:30 },
      { unit:'kg', material:'Vầu đỏ', width:11, len:50, kind:'A1', qty:20 },
      { unit:'kg', material:'Vầu xanh', width:12, len:60, kind:'A', qty:7 }
    ] };
    return x1.x1KhoLineAvailableQty('Vầu', 11, 50, stock) === 50 &&
      x1.x1KhoLineAvailableQty('Vầu xanh', 11, 50, stock) === 30 &&
      x1.x1KhoMatrixWidth('Vầu', stock).join(',') === '11,12' &&
      x1.x1KhoMatrixLen('Vầu', stock).join(',') === '50,60' &&
      x1.x1KhoMatrixKinds('Vầu xanh', 11, 50, stock).find(k => k.id === 'A')?.qty === 30 &&
      x1.x1KhoMatrixKinds('Vầu đỏ', 11, 50, stock).find(k => k.id === 'A1')?.qty === 20;
  })());
check('K24G: không lưu phiếu khi một loại trong dòng vượt tồn kind',
  (() => {
    state.releaseReadOnly = false;
    if (typeof window !== 'undefined') {
      window.__BAMBU_RELEASE_READ_ONLY__ = false;
      window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
    }
    state.xuong1LocThanhRecords = [{
      id:'kind-over-stock', date:'2026-11-23', mode:'loc-thanh', lotCode:'KO',
      srcType:'Vầu thanh không cạo', qtyOk:20,
      matrixRows:[{ width:11, len:50, weights:{A:10,loai:0} }]
    }];
    state.x1KhoExports = [];
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[{ material:'Vầu', width:11, len:50, qty:11,
        classes:{ A:11 }, note:'vượt loại A' }],
      note:''
    };
    x1.x1KhoSaveExport();
    return (state.x1KhoExports || []).length === 0 &&
      x1.x1WarehouseStockSummary().totalKg === 10;
  })());
check('K24E: releaseReadOnly/window freeze chặn ghi trước khi đổi state hoặc localStorage',
  (() => {
    state.releaseReadOnly = true;
    if (typeof window === 'undefined') global.window = {};
    window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
    window.__BAMBU_RELEASE_READ_ONLY__ = false;
    state.x1KhoExports = [];
    localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, '[]');
    state.x1KhoExportForm = {
      type:'xuat',
      lines:[{ material:'Vầu thanh không cạo', width:11, len:50, qty:1, note:'blocked' }],
      note:''
    };
    x1.x1KhoSaveExport();
    const blockedState = state.x1KhoExports.length === 0;
    const blockedRaw = localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS) === '[]';
    const stateReadReason = x1.x1KhoReadOnlyReason();
    state.releaseReadOnly = false;
    window.__BAMBU_RELEASE_READ_ONLY__ = true;
    x1.x1KhoSaveExport();
    const windowBlocked = state.x1KhoExports.length === 0 &&
      localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS) === '[]';
    const windowReadReason = x1.x1KhoReadOnlyReason();
    window.__BAMBU_RELEASE_READ_ONLY__ = false;
    return blockedState && blockedRaw && windowBlocked &&
      !!stateReadReason && !!windowReadReason;
  })());
check('K25: bấm thẻ/nút Vầu mở POPUP chi tiết (không nở rộng ngay trong thẻ nữa)',
  eventsSrc.includes('[data-x1-kho-detail]') &&
  eventsSrc.includes('.x1-kho-detail-wrap') &&
  eventsSrc.includes('modal-x1-kho-detail') &&
  eventsSrc.includes('x1KhoCloseDetail') &&
  !x2Src.includes("${detailOpen.vau ? x1KhoDetailHtml('Vầu') : ''}") &&
  !x2Src.includes("${detailOpen.nua ? x1KhoDetailHtml('Nứa') : ''}"));
check('K26: nút Kho Nan dùng màu semantic không gradient + hiệu ứng nổi (hover translateY + shadow, tắt khi Giảm Hiệu Ứng)',
  stylesCss.includes('.x1-kho-export-toolbar .btn-success {') &&
  stylesCss.includes('background: #15803d') &&
  stylesCss.includes('.x1-kho-export-toolbar .btn-danger {') &&
  !stylesCss.includes('linear-gradient(135deg, #16a34a') &&
  !stylesCss.includes('linear-gradient(135deg, #ef4444') &&
  !stylesCss.includes('linear-gradient(135deg, #0ea5e9') &&
  stylesCss.includes('.x1-kho-export-actions .btn-primary {') &&
  stylesCss.includes('.x1-kho-history-table .btn-danger {') &&
  stylesCss.includes('.x1-kho-kpi-toggle:hover {') &&
  stylesCss.includes('translateY(-2px)') &&
  stylesCss.includes('body[data-fx="low"] .x1-kho-export-toolbar .btn') &&
  stylesCss.includes('.x1-kho-kpi-card { cursor: pointer; }'));
// ─── K3. SỬA LỖI BỐ CỤC / TRỰC QUAN (ánh ảnh người dùng 11/2026) ──
check('K27: bảng không còn mở/đóng bằng <details> (phân loại hiện trực tiếp)', !x2Src.includes('x1-kho-kind-details'));
check('K28: có dòng đối chiếu Vầu/Nứa/Khác = Tổng; vùng 2 lo phần trống (không còn gợi ý mờ trôi nổi)',
  x2Src.includes('x1-kho-recon') && x2Src.includes('Đối chiếu:') &&
  x2Src.includes('Chưa có giao dịch xuất hàng / tiêu hủy nào') &&
  !x2Src.includes('x1-kho-empty-hint'));
// Sửa lỗi lưới: #x1-kho-stats phải trở về khối dọc (material-stats là grid auto-fit 150px
// ⇒ nút + chữ "chưa có giao dịch" nằm cùng hàng, thẻ KPI bị bóp — đúng lỗi trong ảnh)
check('K29: #x1-kho-stats ép display:block (không còn bị grid .material-stats kéo lệch hàng)',
  stylesCss.includes('#x1-kho-stats { display: block; }') &&
  !stylesCss.includes('#x1-kho-stats material-stats'));
// POPUP chi tiết: bấm Vầu → đổ bảng vào #x1-kho-detail-body + hiện overlay .show
state.x1KhoExports = []; state.x1KhoExportForm = { type: '', material: '', width: 0, len: 0, qty: 0, note: '' };
state.x1KhoDetailOpen = { vau: false, nua: false };
state.xuong1LocThanhRecords = [
  { id:'warehouse-loc-thanh', date:'2026-11-10', mode:'loc-thanh',
    lotCode:'W01', srcType:'Vầu thanh không cạo', qtyIn:50, qtyOk:40, qtyLoai:5,
    matrixRows:[{ width:11, len:50, weights:{A:25,A1:15,loai:5} }] },
  { id:'warehouse-bo-xo', date:'2026-11-11', mode:'bo-xo', lotCode:'W02', qtyIn:15, qtyOk:12, qtyLoai:3 },
  { id:'warehouse-legacy-count', date:'2026-11-12', mode:'loc-thanh',
    lotCode:'W03', qtyIn:10, qtyOk:3, qtyLoai:1,
    matrixRows:[{len:60, counts:{A:3,loai:1}}] }
];
x1.x1KhoOpenDetail('Vầu');
const khoDetailBody = document.getElementById('x1-kho-detail-body').innerHTML;
const khoOverlay = document.getElementById('modal-x1-kho-detail');
check('K30: POPUP chi tiết hiện CẢ hàng không kích thước (Bó xô → "—"), không báo "chưa có kích thước"',
  khoDetailBody.includes('x1-kho-detail-wrap') &&
  khoDetailBody.includes('data-label="Kích thước dài">—') && // hàng chưa khai ghi "—", không mất dòng
  khoDetailBody.includes('Bó xô') &&
  khoOverlay.classList.contains('show') &&
  khoOverlay.getAttribute('aria-hidden') === 'false' &&
  !khoDetailBody.includes('Chưa có kích thước nào tồn kho'));
x1.x1KhoCloseDetail();
check('K31: đóng popup → overlay bỏ .show, ▲ trên thẻ KPI tắt (không còn nở rộng inline)',
  !khoOverlay.classList.contains('show') &&
  !document.getElementById('x1-kho-stats').innerHTML.includes('x1-kho-detail-wrap') &&
  document.getElementById('x1-kho-stats').innerHTML.includes('data-x1-kho-detail-toggle="vau"'));
check('K32: chính tả "Nứa" (không còn "Nửa") trên toàn bộ khối thẻ Kho X1',
  !x2Src.includes('NửA') &&
  x2Src.includes('Nứa') &&
  x2Src.includes("x1KhoMatGroupOf(g.material) === 'Nứa'"));
check('K33: nhãn phân loại X1 TRUNG TÍNH — thẻ Nứa không được hiện "Vầu A/13mm/…"',
  !x2Src.includes("label: 'Vầu ") &&
  !x2Src.includes("label: 'Vầu A'") &&
  ["label: 'A'", "label: 'A1'", "label: 'Non bánh tẻ'",
   "label: 'Cắt đầu'", "label: 'B'", "label: 'Loại'"].every(s => x2Src.includes(s)));
// Gọi bằng KHÓA 'vau'/'nua' đúng như click thật trên thẻ (delegation truyền data-* = khóa)
x1.x1KhoOpenDetail('vau');
const khoDetailByKey = document.getElementById('x1-kho-detail-body').innerHTML;
const khoTitleByKey = document.getElementById('x1-kho-detail-title').innerHTML;
check('K34: gọi bằng khóa "vau" vẫn mở đúng bảng Vầu (tiêu đề CÓ DẤU + bảng tồn không rỗng)',
  khoTitleByKey.includes('Vầu — Chi Tiết Tồn Kho') &&
  khoDetailByKey.includes('x1-kho-detail-wrap') &&
  khoDetailByKey.includes('Bó xô') &&
  !khoDetailByKey.includes('Chưa có tồn kho (kg) nào ghi nhận'));
x1.x1KhoOpenDetail('nua');
const khoDetailNua = document.getElementById('x1-kho-detail-body').innerHTML;
const khoTitleNua = document.getElementById('x1-kho-detail-title').innerHTML;
check('K35: gọi bằng khóa "nua" → tiêu đề "Nứa" CÓ DẤU (không hiện "nua" không dấu nữa)',
  khoTitleNua.includes('Nứa — Chi Tiết Tồn Kho') &&
  !khoTitleNua.includes('>nua<') &&
  khoDetailNua.includes('cho Nứa')); // dữ liệu mẫu chưa có tồn Nứa → báo trung thực, nhưng tên có dấu
x1.x1KhoCloseDetail();

// ─── L. KẾ HOẠCH XUẤT NAN XƯỞNG 1 (52/53 TUẦN ISO) ─────────────
console.log('--- L. KẾ HOẠCH XUẤT NAN X1 ---');
check('L1: state.js / storage-adapter khai báo key và state kế hoạch X1',
  STORAGE_KEY_X1_NAN_PLAN === 'bamboo_tracker_x1_nan_plan_v1' &&
  fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').includes('x1NanPlans: []') &&
  fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').includes("x1NanPlanViewMode: 'week'") &&
  fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').includes("x1NanPlanPeriod: ''") &&
  fs.readFileSync(new URL('../js/storage-adapter.js', import.meta.url), 'utf8')
    .includes('[STORAGE_KEY_X1_NAN_PLAN, \'x1NanPlans\']'));
check('L2: HTML có launcher + toolbar Tuần/Tháng/Năm, điều hướng kỳ, năm/form/bảng động',
  idxHtml.includes('data-x2-card="x1-nan-plan-card"') &&
  idxHtml.includes('id="x1-nan-plan-card"') &&
  idxHtml.includes('data-x1-nan-plan-view="week"') &&
  idxHtml.includes('data-x1-nan-plan-view="month"') &&
  idxHtml.includes('data-x1-nan-plan-view="year"') &&
  idxHtml.includes('id="x1-nan-plan-prev"') &&
  idxHtml.includes('id="x1-nan-plan-next"') &&
  idxHtml.includes('id="x1-nan-plan-period-label"') &&
  idxHtml.includes('id="x1-nan-plan-year"') &&
  idxHtml.includes('Thêm sản phẩm') &&
  idxHtml.includes('id="x1-nan-plan-form"') &&
  idxHtml.includes('id="x1-nan-plan-head"') &&
  idxHtml.includes('id="x1-nan-plan-body"') &&
  !idxHtml.includes('id="x1-nan-plan-roman"') &&
  !idxHtml.includes('Cả hai') &&
  idxHtml.includes('Vầu / Nứa') &&
  idxHtml.includes('data-x1-nan-plan-material="Vầu"') &&
  idxHtml.includes('data-x1-nan-plan-material="Nứa"') &&
  idxHtml.includes('id="x1-nan-plan-product"') &&
  !idxHtml.includes('id="x1-nan-plan-priority"') &&
  !idxHtml.includes('x1-nan-plan-priority-toggle') &&
  idxHtml.includes('id="x1-nan-plan-material-chips"') &&
  idxHtml.includes('data-x1-nan-plan-width="11"') &&
  idxHtml.includes('data-x1-nan-plan-length="50"') &&
  idxHtml.includes('data-x1-nan-plan-class="A"') &&
  idxHtml.includes('data-x1-nan-plan-class="Loại"'));
check('L3: CSS kế hoạch gọn, có cuộn, form/44px/khối điểm liên tục nhưng KHÔNG còn bảng 13k px',
  stylesCss.includes('.x1-nan-plan-table-wrap') &&
  stylesCss.includes('.x1-nan-plan-week input') &&
  stylesCss.includes('.x1-nan-plan-week-priority') &&
  stylesCss.includes('.x1-nan-plan-level.level-1') &&
  stylesCss.includes('.x1-nan-plan-level.level-2') &&
  stylesCss.includes('.x1-nan-plan-level.level-4') &&
  stylesCss.includes('.x1-nan-plan-level.level-8') &&
  stylesCss.includes('.x1-nan-plan-view-modes') &&
  stylesCss.includes('.x1-nan-plan-period-label') &&
  stylesCss.includes('.x1-nan-plan-identity') &&
  !stylesCss.includes('.x1-nan-plan-product-priority') &&
  !stylesCss.includes('.x1-nan-plan-child-priority') &&
  !stylesCss.includes('.x1-nan-plan-priority-toggle') &&
  !stylesCss.includes('min-width: 13000px'));
check('L4: không tạo dữ liệu kế hoạch mẫu — load key rỗng trả mảng rỗng',
  (() => {
    localStorage.removeItem(STORAGE_KEY_X1_NAN_PLAN);
    state.x1NanPlans = [];
    x1.loadX1NanPlans();
    return Array.isArray(state.x1NanPlans) && state.x1NanPlans.length === 0;
  })());
check('L5: normalize dòng kế hoạch bắt buộc đủ year/material/width/len và theo số tuần ISO',
  (() => {
    const n = x1.x1NanNormalizePlanRecord({
      id: 'plan-normalize', year: 2026, material: 'nua',
      romanNo: 'ii', productName: 'Thanh Nứa A', width: 11.26, length: 50.4,
      classification: 'A1',
      weeks: { '1': 100, '53': 999, '0': 200, 'x': 300 }
    });
    const n2021 = x1.x1NanNormalizePlanRecord({
      id: 'plan-2021', year: 2021, material: 'vau',
      romanNo: 'I', productName: 'Thanh Vầu', width: 11, len: 50,
      classification: 'Non bánh tẻ', weeks: { '53': 999, '52': 200 }
    });
    return n && n.romanNo === '' && x1.x1NanNormalizeRomanNo('II') === '' && n.productName === 'Thanh Nứa A' &&
      n.material === 'Nứa' && n.width === 11.3 && n.len === 50 && n.length === 50 &&
      n.classification === 'A1' &&
      n.weeks['1'] === 100 && n.weeks['53'] === 999 &&
      !Object.prototype.hasOwnProperty.call(n.weeks, '0') &&
      n2021 && n2021.romanNo === '' && n2021.weeks['52'] === 200 &&
      !Object.prototype.hasOwnProperty.call(n2021.weeks, '53');
  })());
check('L6: helper ISO tuần đọc đúng năm–tuần ISO',
  (() => {
    const w1 = x1.x1NanIsoWeekParts('2026-01-01');
    const w38 = x1.x1NanIsoWeekParts('2026-09-14');
    const w53 = x1.x1NanIsoWeekParts('2026-12-31');
    return w1.year === 2026 && w1.week === 1 &&
      w38.year === 2026 && w38.week === 38 &&
      w53.year === 2026 && w53.week === 53 &&
      x1.x1NanWeeksInYear(2026) === 53 &&
      x1.x1NanWeeksInYear(2021) === 52 &&
      x1.x1NanIsoWeekParts('invalid').week === 0;
  })());
check('L6B: tháng gộp tuần theo NGÀY THỨ HAI của tuần ISO',
  (() => {
    const sep = x1.x1NanMonthMondayWeeks('2026-09');
    const dec = x1.x1NanMonthMondayWeeks('2025-12');
    const jan = x1.x1NanMonthMondayWeeks('2026-01');
    return sep.length >= 4 && sep.every(w => w.monday.slice(0, 7) === '2026-09') &&
      dec.some(w => w.year === 2026 && w.week === 1 && w.monday === '2025-12-29') &&
      jan.every(w => w.monday.slice(0, 7) === '2026-01') &&
      x1.x1NanMonthShift('2026-12', 1) === '2027-01' &&
      x1.x1NanWeekKey(2026, 53) === '2026-W53';
  })());
check('L7: thực tế ghép ngày ISO + nguồn Vầu/Nứa + matrix width/len, không cộng KL Loại',
  (() => {
    state.xuong1LocThanhRecords = [{
      id: 'lt-plan-a', date: '2026-09-14',
      lotAllocations: [{ srcType: 'Vầu', qtyIn: 100 }, { srcType: 'Nứa', qtyIn: 100 }],
      matrixRows: [{ width: 11, len: 50, weights: { A: 40, A1: 10, loai: 25 } }]
    }, {
      id: 'lt-plan-bo', date: '2026-09-15', mode: 'bo-xo',
      srcType: 'Vầu',
      matrixRows: [{ width: 12, len: 100, weights: { bo: 80, loai: 20 } }]
    }, {
      id: 'lt-plan-old', date: '2026-09-16', srcType: 'Nứa',
      lengthRows: [{ len: 50, kg: 30 }]
    }];
    const map = x1.x1NanActualMap(2026, state.xuong1LocThanhRecords);
    return map['2026|38|Vầu|11|50'] === 25 &&
      map['2026|38|Nứa|11|50'] === 25 &&
      map['2026|38|Vầu|11|50|A'] === 20 &&
      map['2026|38|Nứa|11|50|A'] === 20 &&
      map['2026|38|Vầu|11|50|A1'] === 5 &&
      map['2026|38|Nứa|11|50|A1'] === 5 &&
      map['2026|38|Vầu|12|100'] === 80 &&
      !Object.keys(map).some(k => k.includes('|Nứa|0|50'));
  })());
check('L7B: A + A1 gom vào một quy cách material-size, không tạo dòng riêng',
  (() => {
    const plans = [
      { id: 'pa', year: 2026, romanNo: '', productName: 'Thanh A', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 40 } },
      { id: 'pa1', year: 2026, romanNo: '', productName: 'Thanh A', material: 'Vầu', width: 11, length: 50, classification: 'A1', weeks: { '38': 10 } }
    ];
    const grouped = x1.x1NanPlanGroupedRecords(plans);
    const child = grouped[0] && grouped[0].children[0];
    const actualWeeks = child ? x1.x1NanPlanChildActualWeeks(child, 2026, x1.x1NanActualMap(2026, state.xuong1LocThanhRecords)) : [];
    return grouped.length === 1 &&
      grouped[0].children.length === 1 &&
      child.plans.length === 2 &&
      x1.x1NanPlanChildClassifications(child).join('/') === 'A/A1' &&
      (actualWeeks[37] || 0) === 25;
  })());
check('L7C: "Vầu / Nứa" là nguyên liệu thay thế duy nhất và gom tồn theo phân loại',
  (() => {
    const alt = x1.x1NanNormalizePlanRecord({
      id: 'plan-alt', year: 2026, material: 'Vầu / Nứa',
      productName: 'Thanh thay thế', width: 11, length: 50,
      classification: 'A', priority: true, weeks: { '38': 800 }
    });
    const groupedLegacy = x1.x1NanPlanGroupedRecords([
      { id: 'legacy-vau', year: 2026, productName: 'Thanh thử', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 100 } },
      { id: 'legacy-nua', year: 2026, productName: 'Thanh thử', material: 'Nứa', width: 11, length: 50, classification: 'A1', weeks: { '38': 200 } }
    ]);
    const stock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 500 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A1', qty: 300 }
    ] };
    const exactBreakdown = x1.x1NanStockBreakdownOf('Vầu', 11, 50, stock);
    const altBreakdown = x1.x1NanStockBreakdownOf('Vầu / Nứa', 11, 50, stock);
    const text = x1.x1NanStockBreakdownText('Vầu', 11, 50, stock);
    return alt &&
      alt.material === 'Vầu / Nứa' &&
      alt.priority === false &&
      groupedLegacy.length === 1 &&
      groupedLegacy[0].children.length === 1 &&
      groupedLegacy[0].children[0].material === 'Vầu / Nứa' &&
      exactBreakdown.A === 500 &&
      exactBreakdown.A1 === 300 &&
      exactBreakdown.total === 800 &&
      altBreakdown.total === 800 &&
      text === 'Vầu A 500 kg · Vầu A1 300 kg';
  })());
check('L7D: tooltip tồn theo nguyên liệu + các phân loại đã chọn, không lặp tổng kho',
  (() => {
    const stock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 1472 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A1', qty: 600 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'B', qty: 900 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'Loại', qty: 100 }
    ] };
    const textPrimitive = x1.x1NanStockBreakdownText(
      'Vầu', 11, 50, ['A', 'A1'], stock);
    const textObject = x1.x1NanStockBreakdownText(
      { material: 'Vầu', width: 11, length: 50,
        plans: [
          { classification: 'A' },
          { classification: 'A1' }
        ] },
      stock);
    const altStock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 1472 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A1', qty: 600 },
      { unit: 'kg', material: 'Nứa', width: 11, len: 50, kind: 'A', qty: 100 },
      { unit: 'kg', material: 'Nứa', width: 11, len: 50, kind: 'A1', qty: 50 }
    ] };
    const altText = x1.x1NanStockTooltipText(
      'Vầu / Nứa', 11, 50, altStock, ['A', 'A1']);
    return textPrimitive === 'Vầu A 1472 kg · Vầu A1 600 kg' &&
      textObject === textPrimitive &&
      !textPrimitive.includes('B ') &&
      !textPrimitive.includes('Loại') &&
      !textPrimitive.includes('Tổng') &&
      altText === 'Vầu A 1472 kg · Vầu A1 600 kg · Nứa A 100 kg · Nứa A1 50 kg';
  })());
check('L8: helper tỷ lệ đáp ứng và chuỗi liên tục 1/2/4/8 tuần',
  x1.x1NanResponseRatio(80, 80) === 100 &&
  x1.x1NanResponseRatio(80, 100) === 125 &&
  x1.x1NanResponseRatio(0, 100) === null &&
  x1.x1NanContinuousStreakAt([100,100,100,100,100,100,100,100], [100,100,100,100,100,100,100,100], 0) === 1 &&
  x1.x1NanContinuousStreakAt([100,100,100,100,100,100,100,100], [100,100,100,100,100,100,100,100], 1) === 2 &&
  x1.x1NanContinuousStreakAt([100,100,100,100,100,100,100,100], [100,100,100,100,100,100,100,100], 3) >= 4 &&
  x1.x1NanContinuousStreakAt([100,100,100,100,100,100,100,100], [100,100,100,100,100,100,100,100], 7) === 8 &&
  x1.x1NanContinuousMaxLevel(
    [100,100,100,100,100,100,100,100],
    [100,100,100,100,100,100,100,100]
  ) === 8);
check('L8B: ưu tiên đúng tuần phân bổ tồn trước, thay thế dùng cả Vầu/Nứa',
  (() => {
    state.x1NanPlans = [
      { id: 'priority-a', year: 2026, productName: 'Ưu tiên A', material: 'Vầu', width: 11, length: 50, classification: 'A', priority: false, priorityWeeks: { '2026-W38': true }, weeks: { '38': 800 } },
      { id: 'priority-b', year: 2026, productName: 'Thường B', material: 'Vầu', width: 11, length: 50, classification: 'A', priority: false, priorityWeeks: { '2026-W38': false }, weeks: { '38': 500 } }
    ];
    const grouped = x1.x1NanPlanGroupedRecords(state.x1NanPlans);
    const stock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 800 }
    ] };
    const allocation = x1.x1NanAllocateStockForPlans(
      grouped, 'week', 2026, '2026-W38', [], stock);
    const high = grouped.find(group => group.productName === 'Ưu tiên A').children[0];
    const low = grouped.find(group => group.productName === 'Thường B').children[0];
    const highAllocation = allocation.get(high);
    const lowAllocation = allocation.get(low);
    const altPlans = [
      { id: 'alt-a', year: 2026, productName: 'Thay thế', material: 'Vầu / Nứa', width: 11, length: 50, classification: 'A', priority: false, priorityWeeks: { '2026-W38': true }, weeks: { '38': 800 } }
    ];
    const altGrouped = x1.x1NanPlanGroupedRecords(altPlans);
    const altStock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 500 },
      { unit: 'kg', material: 'Nứa', width: 11, len: 50, kind: 'A', qty: 300 }
    ] };
    const altAllocation = x1.x1NanAllocateStockForPlans(
      altGrouped, 'week', 2026, '2026-W38', [], altStock);
    const altChild = altGrouped[0].children[0];
    const altResult = altAllocation.get(altChild);
    return highAllocation.allocatedStock === 800 &&
      lowAllocation.allocatedStock === 0 &&
      x1.x1NanResponseRatio(highAllocation.planQty, highAllocation.allocatedStock) === 100 &&
      altResult.allocatedStock === 800 &&
      altResult.planQty === 800;
  })());
check('L9: form thêm/sửa lưu dòng và số ô tuần động trong localStorage',
  (() => {
    state.x1NanPlans = [];
    state.x1NanPlanYear = '2026';
    const yearEl = document.getElementById('x1-nan-plan-year');
    if (yearEl) yearEl.value = '2026';
    x1.x1NanPlanStartForm();
    document.getElementById('x1-nan-plan-product').value = 'Thanh Vầu';
    document.getElementById('x1-nan-plan-material').value = 'Vầu';
    document.getElementById('x1-nan-plan-width').value = '11';
    document.getElementById('x1-nan-plan-length').value = '50';
    document.getElementById('x1-nan-plan-class').value = 'A';
    if (!x1.x1NanPlanSaveForm()) return false;
    const plan = (state.x1NanPlans || [])[0];
    if (!plan || plan.year !== 2026 || plan.romanNo !== '' ||
        plan.productName !== 'Thanh Vầu' || plan.material !== 'Vầu' ||
        plan.width !== 11 || plan.len !== 50 || plan.length !== 50 ||
        plan.classification !== 'A') return false;
    if (!x1.x1NanPlanStartForm(plan.id)) return false;
    document.getElementById('x1-nan-plan-product').value = 'Thanh Vầu';
    document.getElementById('x1-nan-plan-material').value = 'Vầu';
    document.getElementById('x1-nan-plan-width').value = '12';
    document.getElementById('x1-nan-plan-length').value = '50';
    document.getElementById('x1-nan-plan-class').value = 'A';
    if (!x1.x1NanPlanSaveForm()) return false;
    const savedPlan = (state.x1NanPlans || []).find(p => p && p.width === 12);
    if (!savedPlan || savedPlan.width !== 12) return false;
    if (!x1.x1NanPlanSetWeekValue(savedPlan.id, 38, '125.5')) return false;
    if (!x1.x1NanPlanSetWeekValue(savedPlan.id, 53, '175.5')) return false;
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_X1_NAN_PLAN) || '[]');
    const saved = stored.find(p => p && p.id === savedPlan.id);
    return !!saved && saved.weeks['38'] === 125.5 && saved.weeks['53'] === 175.5;
  })());
check('L9B: chọn Vầu + Nứa tạo một tổ hợp thay thế "Vầu / Nứa", không nhân bản exact',
  (() => {
    const nodeWith = (attr, value) => {
      const node = makeEl();
      node.setAttribute(attr, value);
      node.setAttribute('aria-pressed', 'true');
      node.classList.toggle('is-active', true);
      return node;
    };
    const matBox = makeEl('x1-nan-plan-material-chips');
    matBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-material', 'Vầu'),
      nodeWith('data-x1-nan-plan-material', 'Nứa')
    ];
    const widthBox = makeEl('x1-nan-plan-width-chips');
    widthBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-width', '11'),
      nodeWith('data-x1-nan-plan-width', '12')
    ];
    const lengthBox = makeEl('x1-nan-plan-length-chips');
    lengthBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-length', '50'),
      nodeWith('data-x1-nan-plan-length', '60')
    ];
    const classBox = makeEl('x1-nan-plan-class-chips');
    classBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-class', 'A'),
      nodeWith('data-x1-nan-plan-class', 'A1')
    ];
    els.set('x1-nan-plan-material-chips', matBox);
    els.set('x1-nan-plan-width-chips', widthBox);
    els.set('x1-nan-plan-length-chips', lengthBox);
    els.set('x1-nan-plan-class-chips', classBox);
    state.x1NanPlans = [];
    state.x1NanPlanYear = '2026';
    if (document.getElementById('x1-nan-plan-year')) document.getElementById('x1-nan-plan-year').value = '2026';
    x1.x1NanPlanStartForm();
    document.getElementById('x1-nan-plan-product').value = 'Thanh Vầu/Nứa';
    if (!x1.x1NanPlanSaveForm()) return false;
    return state.x1NanPlans.length === 8 &&
      state.x1NanPlans.every(p => p.romanNo === '' &&
        p.productName === 'Thanh Vầu/Nứa') &&
      new Set(state.x1NanPlans.map(p => p.material)).size === 1 &&
      state.x1NanPlans.every(p => p.material === 'Vầu / Nứa') &&
      state.x1NanPlans.every(p => p.priority === false) &&
      state.x1NanPlans.every(p => p.priorityWeeks && Object.keys(p.priorityWeeks).length === 0) &&
      new Set(state.x1NanPlans.map(p => p.width)).size === 2 &&
      new Set(state.x1NanPlans.map(p => p.length)).size === 2 &&
      new Set(state.x1NanPlans.map(p => p.classification)).size === 2 &&
      eventsSrc.includes("const pressed = target.getAttribute") &&
      !eventsSrc.includes("sibling === target");
  })());
check('L10: mặc định tuần chỉ render 1 kỳ, không render 52/53 cột tuần',
  (() => {
    state.x1NanPlanYear = '2026';
    state.x1NanPlanViewMode = 'week';
    state.x1NanPlanPeriod = '2026-W38';
    const yearEl = document.getElementById('x1-nan-plan-year');
    if (yearEl) yearEl.value = '2026';
    x1.renderX1NanPlanCard();
    const head = document.getElementById('x1-nan-plan-head').innerHTML;
    const body = document.getElementById('x1-nan-plan-body').innerHTML;
    return !head.includes('colspan="3"') &&
      !head.includes('Tuần 53') &&
      !head.includes('TT La Mã') &&
      !body.includes('data-x1-nan-plan-week="53"') &&
      (head.match(/Kế hoạch/g) || []).length === 1 &&
      !head.includes('Thực tế kỳ') &&
      !body.includes('x1-nan-plan-actual') &&
      (head.match(/Đáp ứng/g) || []).length === 1 &&
      head.includes('Sản phẩm') &&
      head.includes('Quy cách') &&
      head.includes('Phân loại') &&
      head.includes('Tồn hiện tại') &&
      head.includes('Khả năng') &&
      head.includes('Kế hoạch kỳ (kg)') &&
      body.includes('x1-nan-plan-product-header') &&
      !body.includes('data-x1-nan-plan-product-priority') &&
      !body.includes('data-x1-nan-plan-child-priority') &&
      !body.includes('TT La Mã') &&
      body.includes('data-x1-nan-plan-week="38"') &&
      body.includes('data-x1-nan-plan-week-priority="2026-W38"') &&
      body.includes('>Ưu tiên</') &&
      body.includes('x1-nan-plan-input-unit') &&
      body.includes('Kế hoạch');
  })());
check('L10B: tháng/năm là view read-only; chỉ giữ kế hoạch/đáp ứng/tồn/khả năng',
  (() => {
    state.x1NanPlanYear = '2026';
    state.x1NanPlanViewMode = 'month';
    state.x1NanPlanPeriod = '2026-09';
    x1.renderX1NanPlanCard();
    const monthHead = document.getElementById('x1-nan-plan-head').innerHTML;
    const monthBody = document.getElementById('x1-nan-plan-body').innerHTML;
    state.x1NanPlanViewMode = 'year';
    state.x1NanPlanPeriod = '2026';
    x1.renderX1NanPlanCard();
    const yearHead = document.getElementById('x1-nan-plan-head').innerHTML;
    const yearBody = document.getElementById('x1-nan-plan-body').innerHTML;
    return monthHead.includes('Tháng') &&
      monthHead.includes('Kế hoạch kỳ') &&
      !monthBody.includes('data-x1-nan-plan-week=') &&
      !yearHead.includes('12 tháng') &&
      yearHead.includes('Kế hoạch kỳ') &&
      !yearBody.includes('data-x1-nan-plan-week=') &&
      !monthHead.includes('Thực tế kỳ') &&
      !yearHead.includes('Thực tế kỳ') &&
      !monthBody.includes('x1-nan-plan-week-priority') &&
      !yearBody.includes('x1-nan-plan-week-priority') &&
      !monthBody.includes('data-x1-nan-plan-child-priority') &&
      !yearBody.includes('data-x1-nan-plan-child-priority') &&
      !monthBody.includes('data-x1-nan-plan-product-priority') &&
      !yearBody.includes('data-x1-nan-plan-product-priority') &&
      yearHead.includes('Đáp ứng') &&
      yearHead.includes('Tồn hiện tại') &&
      yearHead.includes('Khả năng') &&
      yearHead.includes('Thao tác');
  })());
check('L11: events nối chế độ xem, điều hướng kỳ, năm/thêm/hủy/lưu/sửa/xóa/nhập tuần',
  eventsSrc.includes("safeOn('x1-nan-plan-year', 'change'") &&
  eventsSrc.includes("safeOn('x1-nan-plan-prev', 'click'") &&
  eventsSrc.includes("safeOn('x1-nan-plan-next', 'click'") &&
  eventsSrc.includes("data-x1-nan-plan-view") &&
  eventsSrc.includes("safeOn('btn-x1-nan-plan-add', 'click'") &&
  eventsSrc.includes("safeOn('btn-x1-nan-plan-save', 'click'") &&
  eventsSrc.includes("safeOn('x1-nan-plan-form', 'click'") &&
  eventsSrc.includes('data-x1-nan-plan-material') &&
  eventsSrc.includes('data-x1-nan-plan-width') &&
  eventsSrc.includes('data-x1-nan-plan-length') &&
  eventsSrc.includes('data-x1-nan-plan-class') &&
  eventsSrc.includes('data-x1-nan-plan-week-priority') &&
  eventsSrc.includes('x1NanPlanSetWeekPriority') &&
  !eventsSrc.includes('data-x1-nan-plan-product-priority') &&
  !eventsSrc.includes('data-x1-nan-plan-child-priority') &&
  eventsSrc.includes("[data-x1-nan-plan-week]") &&
  eventsSrc.includes("[data-x1-nan-plan-edit]") &&
  eventsSrc.includes("[data-x1-nan-plan-delete]") &&
  eventsSrc.includes('requestAnimationFrame') &&
  eventsSrc.includes('saveInlinePlanWeek'));
check('L12: storage/cloud/history/main nối x1NanPlans',
  storageSrc.includes('restoreX1NanPlans') &&
  storageSrc.includes('x1NanPlans: state.x1NanPlans') &&
  cloudSrc.includes('x1NanPlans: state.x1NanPlans') &&
  cloudSrc.includes("if (remote.x1NanPlans)") &&
  cloudSrc.includes("if (data.x1NanPlans)") &&
  historySrc.includes('x1NanPlans:') &&
  mainSrc.includes('loadX1NanPlans()'));
check('L13: PWA/cache + APP_VERSION hợp lệ và khớp nhau', (() => {
  const stateSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
  const s = (swJs.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (stateSrc.match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return /^v\d+$/.test(String(APP_VERSION || '')) && !!s && !!a && s === a && APP_VERSION === a;
})());
check('KHO X1: edit batch/legacy có ngày, identifier thay thế và bỏ dòng 0',
  x2Src.includes('editBatchId: batchId') &&
  x2Src.includes('editId: id') &&
  x2Src.includes('editBatchId || (legacyOld && legacyOld.batchId)') &&
  x2Src.includes('if (!Number.isFinite(qty) || qty <= 0) continue') &&
  x2Src.includes('Chưa nhập số lượng kg để lưu phiếu.') &&
  x2Src.includes('x1WarehouseStockSummary(editBatchId, editId)') &&
  x2Src.includes('function x1KhoExportHistoryHtml()') &&
  !x2Src.slice(x2Src.indexOf('function x1KhoExportHistoryHtml()'), x2Src.indexOf('function x1KhoSaveExport()')).includes('data-x1-kho-export-restore') &&
  eventsSrc.includes('x1KhoEditExportBatch') &&
  eventsSrc.includes('x1KhoEditExport'));
check('K24-KHO-UI: ma trận kho có nhãn phân loại, tồn kho và tổng thẻ',
  x2Src.includes('x1KhoMatCategoryOf') &&
  x2Src.includes('Chiều dài') &&
  x2Src.includes('Bản rộng') &&
  x2Src.includes('Tồn ${fmtKg') &&
  x2Src.includes('Tổng thẻ') &&
  x2Src.includes('x1KhoLineAvailableQty') &&
  x2Src.includes('x1-kho-matrix-grid') &&
  x2Src.includes('x1-kho-matrix-grid-head') &&
  x2Src.includes('x1-kho-matrix-grid-active') &&
  x2Src.includes('Đang xem chiều dài · nhập bản rộng bên dưới') &&
  x2Src.includes('x1-kho-matrix-grid-cell') &&
  x2Src.includes('x1-kho-matrix-material-zone') &&
  x2Src.includes('x1-kho-matrix-length-zone') &&
  x2Src.includes('x1-kho-matrix-width-zone') &&
  stylesCss.includes('grid-template-columns: minmax(0, 1fr) minmax(260px, 320px)') &&
  stylesCss.includes('x1-kho-matrix-length-zone .x1-kho-chip-row') &&
  stylesCss.includes('flex-wrap: nowrap') &&
  stylesCss.includes('overflow-x: auto') &&
  stylesCss.includes('white-space: nowrap') &&
  !stylesCss.slice(stylesCss.indexOf('.x1-kho-matrix-picker'), stylesCss.indexOf('.x1-kho-chip', stylesCss.indexOf('.x1-kho-matrix-picker'))).includes('84px') &&
  x2Src.includes('f.lengths =') && x2Src.includes('f.widths =') &&
  !x2Src.includes('f.lengths = [...new Set(f.lines') &&
  !x2Src.includes('f.widths = [...new Set(f.lines') &&
  !x2Src.includes('class="x1-kho-export-stock') &&
  stylesCss.includes('.x1-kho-export-available'));
check('K24-KHO-QTY: helper khớp nguyên liệu/kích thước/đơn vị kg',
  (() => {
    const summary = { groups: [
      { material: 'Vầu A', width: 11, len: 50, unit: 'kg', qty: 42 },
      { material: 'Vầu A', width: 12, len: 50, unit: 'kg', qty: 17 },
      { material: 'Vầu A', width: 11, len: 50, unit: 'SL', qty: 999 }
    ] };
    return x1.x1KhoLineAvailableQty('Vầu A', 11, 50, summary) === 42 &&
      x1.x1KhoLineAvailableQty('Vầu A', 12, 50, summary) === 17 &&
      x1.x1KhoLineAvailableQty('Nứa A', 11, 50, summary) === 0;
  })());
check('K24-KHO-BADGE: update totals cập nhật badge, guard DOM stub',
  (() => {
    state.x1KhoExportForm = { type: 'xuat', lines: [{ material: '', width: 0, len: 0, qty: 99, note: '' }] };
    try {
      x1.x1KhoUpdateExportTotals();
      return true;
    } catch (e) {
      return false;
    }
  })());
check('L14: quyền + mapping export + báo cáo kế hoạch X1 đúng',
  (() => {
    state.x1NanPlans = [
      { id: 'p2026', year: 2026, romanNo: 'I', productName: 'Thanh Vầu A', material: 'Vầu', width: 11, length: 50, len: 50, classification: 'A', weeks: { '53': 175.5, '38': 125.5 } },
      { id: 'p2026-a1', year: 2026, romanNo: 'II', productName: 'Thanh Vầu A', material: 'Vầu', width: 11, length: 50, len: 50, classification: 'A1', weeks: { '53': 24.5, '38': 14.5 } },
      { id: 'p2021', year: 2021, romanNo: 'II', productName: 'Thanh Nứa B', material: 'Nứa', width: 12, length: 50, len: 50, classification: 'B', weeks: { '52': 200 } }
    ];
    const d2026 = exportXlsx.buildX2ExportData('x1nanplan', { year: '2026', from: '', to: '' });
    const d2021 = exportXlsx.buildX2ExportData('x1nanplan', { year: '2021', from: '', to: '' });
    const h2026 = d2026 && d2026.aoa ? d2026.aoa[4] : [];
    const h2021 = d2021 && d2021.aoa ? d2021.aoa[4] : [];
    return sysSettings.AREA_BY_CARD['x1-nan-plan-card'] === 'x1.prod' &&
      x1.X2_CARD_EXPORT_SOURCE['x1-nan-plan-card'] === 'x1nanplan' &&
      exportSrc.includes("{ id: 'x1nanplan'") &&
      exportSrc.includes("source === 'x1nanplan'") &&
      reportSpecs.reportIdForCard('x1-nan-plan-card') === 'x1nanplan' &&
      reportSpecs.reportById('x1nanplan')?.source === 'x1nanplan' &&
      !h2026.includes('TT La Mã') && h2026.includes('Tên Sản Phẩm') &&
      h2026.includes('Nguyên Liệu') &&
      h2026.includes('Bản Rộng (ly)') && h2026.includes('Phân Loại') &&
      h2026.includes('Tồn Hiện Tại (kg)') && h2026.includes('Khả Năng Đáp Ứng') &&
      h2026.includes('Tuần 53 (kg)') &&
      h2021.includes('Tuần 52 (kg)') && !h2021.includes('Tuần 53 (kg)');
  })());
check('L15: ô tuần có aria/title kg/danh mục/kích thước/tuần + action/input 44px + identity/action cố định',
  (() => {
    state.x1NanPlanYear = '2026';
    state.x1NanPlanViewMode = 'week';
    state.x1NanPlanPeriod = '2026-W38';
    x1.renderX1NanPlanCard();
    const body = document.getElementById('x1-nan-plan-body').innerHTML;
    return body.includes('aria-label=') &&
      body.includes('title=') &&
      body.includes('kg') &&
      body.includes('ly') &&
      body.includes('mm') &&
      body.includes('Tuần') &&
      stylesCss.includes('min-height: 44px') &&
      stylesCss.includes('.x1-nan-plan-actions .btn-icon { width: 44px; height: 44px') &&
      stylesCss.includes('.x1-nan-plan-table th:first-child') &&
      stylesCss.includes('.x1-nan-plan-table th:last-child');
  })());
check('L16: tồn kho exact và khả năng đáp ứng tuần hiện tại',
  (() => {
    state.xuong1LocThanhRecords = [{
      id: 'lt-stock-a', date: '2026-09-14', srcType: 'Vầu',
      mode: 'loc-thanh',
      matrixRows: [{ width: 11, len: 50, weights: { A: 100, A1: 20, loai: 30 } }]
    }];
    state.x1KhoExports = [{
      id: 'export-a', date: '2026-09-15', type: 'xuat',
      material: 'Vầu', width: 11, len: 50, qty: 40, unit: 'kg'
    }];
    const summary = x1.x1WarehouseStockSummary();
    const stockA = x1.x1NanStockQtyOf({
      material: 'Vầu', width: 11, length: 50, classification: 'A'
    }, summary);
    const stockWrong = x1.x1NanStockQtyOf({
      material: 'Nứa', width: 11, length: 50, classification: 'A'
    }, summary);
    const stockLoai = x1.x1NanStockQtyOf({
      material: 'Vầu', width: 11, length: 50, classification: 'Loại'
    }, summary);
    const plan = {
      year: 2026, material: 'Vầu', width: 11, length: 50,
      classification: 'A', weeks: { '38': 80, '39': 80 }
    };
    const actual = Array.from({ length: 53 }, () => 0);
    actual[37] = 80;
    actual[38] = 80;
    const cover = x1.x1NanCapacitySummaryOf(plan, actual, 100, 2026, 38);
    const deficit = x1.x1NanCapacitySummaryOf(plan, actual, 50, 2026, 38);
    return stockA === 60 && stockWrong === 0 && stockLoai === 0 &&
      cover.covered === true && cover.deficit === 0 &&
      deficit.covered === false && deficit.deficit === 30 &&
      cover.level >= 2;
  })());

check('L17A: nhập tổng tuần phân bổ theo tỷ lệ kế hoạch con và chia đều nếu chưa có giá trị',
  (() => {
    state.x1NanPlanViewMode = 'week';
    state.x1NanPlanPeriod = '2026-W38';
    state.x1NanPlans = [
      { id: 'child-a', year: 2026, productName: 'Chia kế hoạch', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 30, '39': 5 }, priority: false },
      { id: 'child-b', year: 2026, productName: 'Chia kế hoạch', material: 'Vầu', width: 11, length: 50, classification: 'A1', weeks: { '38': 70, '39': 7 }, priority: false }
    ];
    if (!x1.x1NanPlanSetChildWeekValue(['child-a', 'child-b'], 38, '100')) return false;
    const weightedA = state.x1NanPlans.find(p => p.id === 'child-a');
    const weightedB = state.x1NanPlans.find(p => p.id === 'child-b');
    if (!weightedA || !weightedB ||
      weightedA.weeks['38'] !== 30 || weightedB.weeks['38'] !== 70 ||
      weightedA.weeks['39'] !== 5 || weightedB.weeks['39'] !== 7) return false;

    state.x1NanPlans = [
      { id: 'child-c', year: 2026, productName: 'Chia đều', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '39': 3 }, priority: false },
      { id: 'child-d', year: 2026, productName: 'Chia đều', material: 'Vầu', width: 11, length: 50, classification: 'A1', weeks: { '39': 4 }, priority: false }
    ];
    if (!x1.x1NanPlanSetChildWeekValue(['child-c', 'child-d'], 38, '100')) return false;
    const equalC = state.x1NanPlans.find(p => p.id === 'child-c');
    const equalD = state.x1NanPlans.find(p => p.id === 'child-d');
    return !!equalC && !!equalD &&
      equalC.weeks['38'] === 50 && equalD.weeks['38'] === 50 &&
      equalC.weeks['39'] === 3 && equalD.weeks['39'] === 4;
  })());

check('L17B: tồn thay thế cộng đủ Vầu/Nứa cho cùng bản rộng, dài và phân loại',
  (() => {
    const stock = { groups: [
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A', qty: 500 },
      { unit: 'kg', material: 'Nứa', width: 11, len: 50, kind: 'A', qty: 300 },
      { unit: 'kg', material: 'Vầu', width: 11, len: 50, kind: 'A1', qty: 200 }
    ] };
    const altQty = x1.x1NanStockQtyOf(
      { material: 'Vầu / Nứa', width: 11, length: 50, classification: 'A' },
      stock);
    const altBreakdown = x1.x1NanStockBreakdownOf(
      'Vầu / Nứa', 11, 50, stock);
    return altQty === 800 &&
      altBreakdown.A === 800 &&
      altBreakdown.A1 === 200 &&
      altBreakdown.total === 1000 &&
      x1.x1NanStockQtyOf('Vầu', 11, 50, 'A', stock) === 500 &&
      x1.x1NanStockQtyOf('Nứa', 11, 50, 'A', stock) === 300;
  })());

check('L17C: merge Vầu/Nứa exact với thay thế, giữ tuần và không để exact trùng',
  (() => {
    const nodeWith = (attr, value) => {
      const node = makeEl();
      node.setAttribute(attr, value);
      node.setAttribute('aria-pressed', 'true');
      node.classList.toggle('is-active', true);
      return node;
    };
    const widthBox = makeEl('x1-nan-plan-width-chips');
    widthBox.querySelectorAll = () => [nodeWith('data-x1-nan-plan-width', '11')];
    const lengthBox = makeEl('x1-nan-plan-length-chips');
    lengthBox.querySelectorAll = () => [nodeWith('data-x1-nan-plan-length', '50')];
    const classBox = makeEl('x1-nan-plan-class-chips');
    classBox.querySelectorAll = () => [nodeWith('data-x1-nan-plan-class', 'A')];
    els.set('x1-nan-plan-width-chips', widthBox);
    els.set('x1-nan-plan-length-chips', lengthBox);
    els.set('x1-nan-plan-class-chips', classBox);

    const matAltBox = makeEl('x1-nan-plan-material-chips');
    matAltBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-material', 'Vầu'),
      nodeWith('data-x1-nan-plan-material', 'Nứa')
    ];
    els.set('x1-nan-plan-material-chips', matAltBox);
    state.x1NanPlans = [
      { id: 'merge-vau', year: 2026, productName: 'Merge thay thế', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 100 }, priority: false },
      { id: 'merge-nua', year: 2026, productName: 'Merge thay thế', material: 'Nứa', width: 11, length: 50, classification: 'A', weeks: { '38': 200 }, priority: false }
    ];
    state.x1NanPlanYear = '2026';
    document.getElementById('x1-nan-plan-year').value = '2026';
    x1.x1NanPlanStartForm();
    document.getElementById('x1-nan-plan-product').value = 'Merge thay thế';
    if (!x1.x1NanPlanSaveForm()) return false;
    const altRows = state.x1NanPlans.filter(p =>
      p && p.productName === 'Merge thay thế' &&
      p.width === 11 && p.length === 50 && p.classification === 'A');
    if (altRows.length !== 1 || altRows[0].material !== 'Vầu / Nứa' ||
      altRows[0].weeks['38'] !== 300) return false;

    const matVauBox = makeEl('x1-nan-plan-material-chips');
    matVauBox.querySelectorAll = () => [
      nodeWith('data-x1-nan-plan-material', 'Vầu')
    ];
    els.set('x1-nan-plan-material-chips', matVauBox);
    state.x1NanPlans = [
      { id: 'merge-alt', year: 2026, productName: 'Đổi sang exact', material: 'Vầu / Nứa', width: 11, length: 50, classification: 'A', weeks: { '39': 250 }, priority: false },
      { id: 'merge-vau-existing', year: 2026, productName: 'Đổi sang exact', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '39': 50 }, priority: false }
    ];
    state.x1NanPlanYear = '2026';
    document.getElementById('x1-nan-plan-year').value = '2026';
    x1.x1NanPlanStartForm();
    document.getElementById('x1-nan-plan-product').value = 'Đổi sang exact';
    if (!x1.x1NanPlanSaveForm()) return false;
    const exactRows = state.x1NanPlans.filter(p =>
      p && p.productName === 'Đổi sang exact' &&
      p.width === 11 && p.length === 50 && p.classification === 'A');
    return exactRows.length === 1 &&
      exactRows[0].material === 'Vầu' &&
      exactRows[0].weeks['39'] === 300 &&
      state.x1NanPlans.every(p => p.material !== 'Vầu / Nứa');
  })());

check('L17D: ưu tiên theo tuần rollback state và DOM khi lưu thất bại',
  (() => {
    state.x1NanPlans = [
      { id: 'priority-fail', year: 2026, productName: 'Ưu tiên rollback', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 20 }, priorityWeeks: {}, priority: false }
    ];
    state.x1NanPlanViewMode = 'week';
    state.x1NanPlanPeriod = '2026-W38';
    const originalSetItem = localStorage.setItem;
    let saveFailed = false;
    try {
      localStorage.setItem = () => { throw new Error('offline write failure'); };
      saveFailed = !x1.x1NanPlanSetWeekPriority(['priority-fail'], '2026-W38', true);
    } finally {
      localStorage.setItem = originalSetItem;
    }
    const plan = state.x1NanPlans.find(p => p.id === 'priority-fail');
    return saveFailed &&
      plan && plan.priority === false &&
      !plan.priorityWeeks['2026-W38'] &&
      eventsSrc.includes('const previous = !desired') &&
      eventsSrc.includes('x1NanPlanSetWeekPriority') &&
      eventsSrc.includes('data-x1-nan-plan-week-priority');
  })());

check('L17E: ưu tiên theo tuần lưu đúng YYYY-Www chỉ trên dòng kế hoạch exact',
  (() => {
    state.x1NanPlans = [
      { id: 'scope-a-2026', year: 2026, productName: 'Scope sản phẩm', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 20 }, priorityWeeks: {}, priority: false },
      { id: 'scope-a1-2026', year: 2026, productName: 'Scope sản phẩm', material: 'Vầu', width: 11, length: 50, classification: 'A1', weeks: { '38': 10 }, priorityWeeks: {}, priority: false },
      { id: 'scope-a-2025', year: 2025, productName: 'Scope sản phẩm', material: 'Vầu', width: 11, length: 50, classification: 'A', weeks: { '38': 30 }, priorityWeeks: {}, priority: false }
    ];
    state.x1NanPlanViewMode = 'week';
    state.x1NanPlanPeriod = '2026-W38';
    if (!x1.x1NanPlanSetWeekPriority(['scope-a-2026'], '2026-W38', true)) return false;
    const exactA = state.x1NanPlans.find(p => p.id === 'scope-a-2026');
    const exactA1 = state.x1NanPlans.find(p => p.id === 'scope-a1-2026');
    const sameSize2025 = state.x1NanPlans.find(p => p.id === 'scope-a-2025');
    if (exactA.priorityWeeks['2026-W38'] !== true ||
      exactA1.priorityWeeks['2026-W38'] ||
      sameSize2025.priorityWeeks['2026-W38']) return false;
    if (!x1.x1NanPlanSetWeekPriority(['scope-a-2026', 'scope-a1-2026'], '38', true)) return false;
    if (exactA.priorityWeeks['2026-W38'] !== true ||
      exactA1.priorityWeeks['2026-W38'] !== true ||
      sameSize2025.priorityWeeks['2026-W38']) return false;
    x1.renderX1NanPlanCard();
    const body = document.getElementById('x1-nan-plan-body').innerHTML;
    return exactA.priority === false &&
      exactA1.priority === false &&
      sameSize2025.priority === false &&
      body.includes('data-x1-nan-plan-week-priority="2026-W38"') &&
      body.includes('>Ưu tiên</') &&
      !body.includes('data-x1-nan-plan-child-priority') &&
      !body.includes('data-x1-nan-plan-product-priority');
  })());

console.log(`\n=== KẾT QUẢ XUONG1: ${pass} PASS / ${fail} FAIL ===`);
process.exit(fail > 0 ? 1 : 0);

