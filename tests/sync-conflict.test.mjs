// tests/sync-conflict.test.mjs — ĐỒNG BỘ 2 CHIỀU AN TOÀN (17/10/2026)
// Mục đích: chứng minh 3 lỗi đã sửa + 3 lớp bảo vệ mới:
//   A. So sánh bản ghi hội tụ (updatedAt → rev → băm nội dung) — 2 máy chọn CÙNG bản.
//   B. Sổ đồng bộ: biết bản ghi nào CHƯA lên mây kể cả khi thiếu updatedAt.
//   C. NHẬN mây nhận cả bản SỬA (trước đây chỉ bổ sung bản thiếu → máy khác không thấy).
//   D. Bản ghi máy đang sửa CHƯA ĐẨY không bị mây ghi đè + ghi sổ xung đột.
//   E. Dict (định mức tháng): chỉ giữ khóa máy đang sửa, nhận các khóa khác từ mây.
//   F. Đẩy bằng TRANSACTION: chỉ gộp bản ghi dirty → KHÔNG xóa bản ghi máy khác.
//   G. rev tăng đơn điệu + lastRev/lastSyncedAt lưu đúng.
//   H. Cấu trúc: index.html / events.js / styles.css / sw.js.
'use strict';
import fs from 'node:fs';

// ─── Stubs môi trường (giống tests/cloud-delta.test.mjs) ──────────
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
global.Chart = class { constructor(){ this.data = { labels: [], datasets: [] }; } update(){} resize(){} destroy(){} render(){} reset(){} getDatasetMeta(){ return { data: [] }; } };
Chart.register = () => {};
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};
global.XLSX = { utils: { book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}), json_to_sheet: () => ({}), book_append_sheet(){}, encode_cell: () => 'A1', decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }) }, writeFile(){}, write: () => new ArrayBuffer(8) };
global.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
global.Image = class { set src(_) {} addEventListener(){} };
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });

// ─── IMPORT MODULES ───────────────────────────────────────────────
const cloud = await import('../js/cloud.js');
const { state } = await import('../js/state.js');
const CURRENT_APP_VERSION = (fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8').match(/APP_VERSION = '(v\d+)'/) || [])[1];
cloud.setReleaseMetadata({ checked: true, approved: true, buildId: CURRENT_APP_VERSION, schemaVersion: 1, status: 'approved' });

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  \u2713 ' + name); }
  else { fail++; console.error('  \u2717 ' + name); }
}
const SRC = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ─── A. SO SÁNH BẢN GHI HỘI TỤ ───────────────────────────────────
{
  const a = { id: 'x', qty: 10, updatedAt: '2026-10-10T00:00:00.000Z' };
  const b = { id: 'x', qty: 20, updatedAt: '2026-10-11T00:00:00.000Z' };
  check('A1: bản mới hơn (updatedAt) thắng', cloud.recCompare(b, a) > 0 && cloud.recCompare(a, b) < 0);
  check('A2: cùng mốc → so rev',
    cloud.recCompare({ id: 'x', rev: 2, updatedAt: a.updatedAt }, { id: 'x', rev: 1, updatedAt: a.updatedAt }) > 0);
  const c = { id: 'x', qty: 10, createdAt: '2026-10-10T00:00:00.000Z' };
  const d = { id: 'x', qty: 20, createdAt: '2026-10-10T00:00:00.000Z' };
  check('A3: THIẾU updatedAt + cùng createdAt → băm nội dung quyết định (2 máy chọn CÙNG bản)',
    cloud.recCompare(c, d) !== 0 && Math.sign(cloud.recCompare(c, d)) === -Math.sign(cloud.recCompare(d, c)));
  check('A4: giống hệt → 0', cloud.recCompare(c, Object.assign({}, c)) === 0);
  check('A5: recHashOf ổn định (cùng nội dung → cùng băm)', cloud.recHashOf(c) === cloud.recHashOf(Object.assign({}, c)));
}

// ─── B. SỔ ĐỒNG BỘ: BẢN GHI NÀO CHƯA LÊN MÂY ─────────────────────
{
  localStorage.removeItem(cloud.SYNC_STATE_KEY);
  const st = cloud.loadSyncState();
  st.base = {}; st.conflicts = []; st.lastRev = -1;
  state.batches = [{ id: 'b1', qty: 100, quantity: 1, createdAt: '2026-10-01T00:00:00.000Z' }];
  // ĐỔI CHUẨN 18/10/2026 (xem .clinerules quy tắc 73): trước đây "chưa có base"
  // bị coi là KHÔNG dirty → máy mới/xoá cache/phục hồi backup MẤT lớp bảo vệ
  // bản-sửa-chưa-đẩy. Nay coi MỌI bản ghi hiện có là chưa đẩy.
  check('B0: chưa có base → COI MỌI bản ghi là dirty (bảo vệ bản chưa đẩy)',
    !!cloud.dirtyDomains().batches && cloud.dirtyDomains().batches.ids.join(',') === 'b1');
  cloud.captureSyncBase();
  check('B1: chụp base → không còn dirty', Object.keys(cloud.dirtyDomains()).length === 0);
  state.batches[0].qty = 150;   // sửa nhưng KHÔNG đổi updatedAt/createdAt
  const d = cloud.dirtyDomains();
  check('B2: sửa bản ghi (KHÔNG có updatedAt) vẫn phát hiện dirty nhờ băm nội dung',
    !!d.batches && d.batches.ids.join(',') === 'b1');
  state.batches.push({ id: 'b2', qty: 5 });
  check('B3: thêm bản ghi mới → dirty', cloud.dirtyDomains().batches.ids.includes('b2'));
  state.x2CapRates = { '2026-10': 100, '2026-11': 200 };
  cloud.captureSyncBase();
  state.x2CapRates['2026-11'] = 250;
  const d2 = cloud.dirtyDomains();
  check('B4: dict → dirty theo TỪNG KHÓA tháng (không dirty cả dict)',
    !!d2.x2CapRates && d2.x2CapRates.keys.join(',') === '2026-11');
}

// ─── C. NHẬN MÂY: BẢN SỬA PHẢI LAN SANG MÁY KHÁC ─────────────────
{
  state.batches = [{ id: 'b1', qty: 100, updatedAt: '2026-10-01T00:00:00.000Z' }];
  cloud.captureSyncBase();
  const remote = [{ id: 'b1', qty: 999, updatedAt: '2026-10-05T00:00:00.000Z' }];
  const changed = cloud.mergeRemoteIntoLocal({ batches: remote }, false, true, { protectDirty: true, mergeNewer: true });
  check('C1: NHẬN bản SỬA từ mây (mới hơn) → máy đổi theo (lỗi cũ: chỉ bổ sung bản thiếu)',
    state.batches.length === 1 && state.batches[0].qty === 999 && changed === true);
}

// ─── D. BẢN GHI MÁY ĐANG SỬA CHƯA ĐẨY: MÂY KHÔNG ĐƯỢC GHI ĐÈ ─────
{
  state.batches = [{ id: 'b1', qty: 100, updatedAt: '2026-10-01T00:00:00.000Z' }];
  cloud.clearAllSyncConflicts();
  cloud.captureSyncBase();
  state.batches[0] = { id: 'b1', qty: 555, updatedAt: '2026-10-09T00:00:00.000Z' }; // máy sửa, CHƯA đẩy
  const remote = [
    { id: 'b1', qty: 777, updatedAt: '2026-10-05T00:00:00.000Z' },
    { id: 'b9', qty: 1, updatedAt: '2026-10-06T00:00:00.000Z' }
  ];
  cloud.mergeRemoteIntoLocal({ batches: remote }, false, true, { protectDirty: true, mergeNewer: true });
  check('D1: bản ghi máy đang sửa CHƯA ĐẨY không bị mây ghi đè',
    state.batches.find(r => r.id === 'b1').qty === 555);
  check('D2: bản ghi MỚI của mây vẫn được nhận', !!state.batches.find(r => r.id === 'b9'));
  const cs = cloud.syncConflicts();
  check('D3: ghi sổ XUNG ĐỘT (batches · b1) để Admin xem',
    cs.some(c => c.domain === 'batches' && c.recId === 'b1'));
  check('D4: đếm xung đột cho menu/badge', cloud.syncConflictCount() === cs.length && cs.length >= 1);
  cloud.clearAllSyncConflicts();
}

// ─── F. ĐẨY BẰNG TRANSACTION: KHÔNG XÓA BẢN GHI CỦA MÁY KHÁC ─────
{
  const store = new Map();
  const stats = { sets: 0, gets: 0 };
  store.set('settings/release', { buildId: CURRENT_APP_VERSION, schemaVersion: 1, status: 'approved' });
  let failCloudWrites = false;
  const makeDoc = (collPath, id) => {
    const key = collPath + '/' + id;
    return {
      _key: key,
      set(data) {
        stats.sets++;
        if (failCloudWrites) {
          const err = new Error('Temporary network failure');
          err.code = 'unavailable';
          throw err;
        }
        store.set(key, JSON.parse(JSON.stringify(data)));
        return Promise.resolve();
      },
      get() { stats.gets++; return Promise.resolve({ exists: store.has(key), data: () => store.get(key) }); },
      delete() { store.delete(key); return Promise.resolve(); },
      onSnapshot() { return () => {}; },
      collection(sub) { return makeColl(collPath + '/' + id + '/' + sub); },
      where() { return { get: () => Promise.resolve({ forEach(){} }) }; }
    };
  };
  const makeColl = (path) => ({
    doc: (id) => makeDoc(path, id),
    where: () => ({ get: () => Promise.resolve({ forEach(){} }) })
  });
  const fakeDb = {
    collection: (name) => makeColl(name),
    // Transaction giả lập: đọc/ghi NGAY vào store (Firestore thật đảm bảo nguyên tử)
    async runTransaction(fn) {
      const tx = { get: (ref) => ref.get(), set: (ref, data) => { ref.set(data); } };
      return fn(tx);
    }
  };
  global.__BAMBOO_FIREBASE_READY__ = true;
  global.FIREBASE_CONFIG = { ownerEmail: 'dt55442@gmail.com', projectId: 'test-sync' };
  global.firebase = {
    apps: [], initializeApp(){},
    firestore: () => fakeDb,
    auth: () => ({ onAuthStateChanged(){}, currentUser: null, signOut(){ return Promise.resolve(); } })
  };
  cloud.initFirebase();
  check('F0: Firebase (fake) bật → chế độ online', cloud.isFirebaseOnline() === true);

  // Admin duyệt release chỉ qua hành động retry sau khi xác nhận rõ ràng.
  state.currentUser = { username: 'dt55442@gmail.com', email: 'dt55442@gmail.com', role: 'admin', uid: 'admin-test' };
  store.set('settings/release', { buildId: 'v530', schemaVersion: 0, status: 'rejected' });
  stats.sets = 0;
  global.confirm = () => true;
  const adminReleaseOk = await cloud.retryAdminReleaseApproval();
  const adminRelease = store.get('settings/release');
  check('F0A: Admin xác nhận rồi retry mới nâng release khớp build/schema và đánh dấu approved',
    adminReleaseOk && adminRelease.buildId === CURRENT_APP_VERSION &&
    adminRelease.schemaVersion === 1 && adminRelease.status === 'approved' &&
    typeof adminRelease.updatedAt === 'string' && stats.sets === 1 &&
    state.releaseReadOnly === false);

  store.set('settings/release', { buildId: 'v530', schemaVersion: 0, status: 'rejected' });
  await cloud.readCloudReleaseMetadata();
  stats.sets = 0;
  global.confirm = () => false;
  const adminCancelled = await cloud.retryAdminReleaseApproval();
  check('F0A-CANCEL: confirm false không ghi release',
    adminCancelled === false && stats.sets === 0 &&
    store.get('settings/release').status === 'rejected' &&
    state.releaseReadOnly === true);

  global.confirm = () => true;
  store.set('settings/release', { buildId: 'v530', schemaVersion: 0, status: 'rejected' });
  stats.sets = 0;
  const viewerReleaseOk = await cloud.ensureCloudReleaseApproved('viewer');
  check('F0B: Viewer không ghi release; mismatch vẫn giữ chỉ đọc',
    viewerReleaseOk === false && stats.sets === 0 &&
    store.get('settings/release').status === 'rejected' &&
    state.releaseReadOnly === true);

  stats.sets = 0;
  await cloud.ensureCloudReleaseApproved('editor');
  check('F0C: Editor không ghi release',
    stats.sets === 0 && store.get('settings/release').status === 'rejected');
  store.delete('settings/release');
  stats.sets = 0;
  const missingMatched = await cloud.readCloudReleaseMetadata();
  check('F0D: thiếu settings/release giữ read-only, không legacy-approved',
    missingMatched === false && stats.sets === 0 &&
    state.releaseReadOnly === true &&
    cloud.releaseMismatchInfo().status === null &&
    /Thiếu settings\/release/.test(cloud.releaseMismatchInfo().mismatchReason));
  store.set('settings/release', { buildId: 'v530', schemaVersion: 1, status: 'approved' });
  const buildMismatchMatched = await cloud.readCloudReleaseMetadata();
  const buildMismatchWrite = await cloud.writeCloudSnapshot();
  check('F0E: build mismatch giữ read-only và chặn ghi',
    buildMismatchMatched === false && buildMismatchWrite === false &&
    state.releaseReadOnly === true &&
    /Build không khớp/.test(cloud.releaseMismatchInfo().mismatchReason));
  store.set('settings/release', { buildId: CURRENT_APP_VERSION, schemaVersion: 1, status: 'approved' });
  cloud.setReleaseMetadata({ checked: true, approved: true, buildId: CURRENT_APP_VERSION, schemaVersion: 1, status: 'approved' });

  // Reset sổ đồng bộ + dữ liệu tối thiểu
  const st = cloud.loadSyncState();
  st.base = {}; st.conflicts = []; st.lastRev = -1;
  state.batches = [{ id: 'a1', qty: 10, updatedAt: '2026-10-01T00:00:00.000Z' }];
  state.pressRecords = [];
  state.x2CapRates = {};

  const r1 = await cloud.writeCloudSnapshot();
  check('F1: đẩy đầu bằng TRANSACTION (mây trống → đẩy đủ)',
    r1.mode === 'delta-v1' && r1.changed > 5);
  {
    const idx = store.get('apps/main');
    const doc = store.get('apps/main/d/batches');
    check('F2: mục lục có rev ≥ 1 + __dh + deletedIds',
      !!idx && idx.__fmt === 'delta-v1' && typeof idx.rev === 'number' && idx.rev >= 1 && !!idx.__dh && ('deletedIds' in idx));
    check('F3: doc miền batches có bản ghi a1', !!doc && Array.isArray(doc.data) && doc.data.some(r => r.id === 'a1'));
  }
  // Đánh dấu đã đồng bộ (base = dữ liệu vừa đẩy lên mây)
  cloud.captureSyncBase();

  // MÁY B đẩy thêm bản ghi b2 vào CÙNG miền batches (mô phỏng trực tiếp trên mây)
  {
    const doc = store.get('apps/main/d/batches');
    doc.data.push({ id: 'b2', qty: 22, updatedAt: '2026-10-02T00:00:00.000Z' });
    doc.h = cloud.hashStr(JSON.stringify(doc.data));
    const idx = store.get('apps/main');
    idx.__dh.batches = doc.h;
    idx.rev = (Number(idx.rev) || 0) + 1;
  }
  // MÁY A sửa a1 (máy A KHÔNG hề biết b2) → đẩy
  state.batches[0] = { id: 'a1', qty: 99, updatedAt: '2026-10-03T00:00:00.000Z' };
  const revBefore = Number(store.get('apps/main').rev) || 0;
  const setsBefore = stats.sets;
  const r2 = await cloud.writeCloudSnapshot();
  {
    const doc = store.get('apps/main/d/batches');
    const idx = store.get('apps/main');
    const a1 = doc.data.find(r => r.id === 'a1');
    check('F4: bản ghi máy A sửa được ghi lên mây (qty 99)', !!a1 && a1.qty === 99);
    check('F5: bản ghi b2 của MÁY KHÁC KHÔNG bị xóa (transaction gộp, không đè cả miền)',
      doc.data.some(r => r.id === 'b2' && r.qty === 22));
    check('F6: chỉ ghi 1 doc miền + 1 mục lục (= 2 lượt ghi)', r2.changed === 1 && (stats.sets - setsBefore) === 2);
    check('F7: rev mục lục TĂNG đơn điệu', (Number(idx.rev) || 0) === revBefore + 1);
    check('F8: băm mục lục của miền batches khớp dữ liệu thật trên mây',
      idx.__dh.batches === cloud.hashStr(JSON.stringify(doc.data)));
  }
  // Đọc lại qua API công khai
  {
    const full = await cloud.readFullCloudObject();
    check('F9: readFullCloudObject thấy đủ 2 bản ghi (a1 + b2)',
      !!full && Array.isArray(full.batches) && full.batches.length === 2);
    check('F10: readFullCloudObject mang `rev` của mục lục', typeof full.rev === 'number' && full.rev >= 2);
  }

  // ─── G. syncNow: cập nhật mốc + nhận bản sửa từ mây ─────────────
  state.currentUser = { email: 'admin@example.test', fullname: 'Admin', role: 'admin' };
  state.batches = [{ id: 'a1', qty: 99, updatedAt: '2026-10-03T00:00:00.000Z' }];
  {
    const doc = store.get('apps/main/d/batches');
    doc.data = doc.data.map(r => r.id === 'b2' ? Object.assign({}, r, { qty: 33, updatedAt: '2026-10-08T00:00:00.000Z' }) : r);
    doc.h = cloud.hashStr(JSON.stringify(doc.data));
    const idx = store.get('apps/main');
    idx.__dh.batches = doc.h;
    idx.rev = (Number(idx.rev) || 0) + 1;
  }
  const okSync = await cloud.syncNow({ force: true });
  await sleep(10);
  check('G1: syncNow chạy được (đọc mục lục 1 lần)', okSync === true);
  check('G2: syncNow nhận bản b2 (bản ghi máy chưa có)', state.batches.some(r => r.id === 'b2'));
  check('G3: syncNow nhận BẢN SỬA b2 qty 33',
    state.batches.find(r => r.id === 'b2').qty === 33);
  const st2 = cloud.loadSyncState();
  check('G4: lưu mốc lastRev = rev mục lục', st2.lastRev === (Number(store.get('apps/main').rev) || 0));
  check('G5: lưu thời điểm đồng bộ lastSyncedAt', typeof st2.lastSyncedAt === 'string' && st2.lastSyncedAt.length > 10);
  state.currentUser = { email: 'admin@example.test', fullname: 'Admin', role: 'admin' };
  cloud.captureSyncBase();
  state.batches.push({ id: 'pending-upload', qty: 777, createdAt: '2026-10-09T00:00:00.000Z' });
  cloud.markPendingLocal();
  failCloudWrites = true;
  const firstPush = await cloud.flushPendingCloudPush();
  check('G6: lỗi mạng tạm thời giữ thay đổi ở trạng thái pending',
    firstPush === false && cloud.pendingLocalChanges());
  failCloudWrites = false;
  const retryPush = await cloud.flushPendingCloudPush();
  check('G7: flush thử lại đẩy được thay đổi đã lưu cục bộ',
    retryPush === true &&
    store.get('apps/main/d/batches').data.some(r => r.id === 'pending-upload' && r.qty === 777) &&
    cloud.pendingLocalChanges() === false);
}

// ─── E. DICT (ĐỊNH MỨC THÁNG): GIỮ KHÓA ĐANG SỬA, NHẬN KHÓA KHÁC ──
{
  state.x2CapRates = { '2026-10': 100, '2026-11': 200 };
  cloud.captureSyncBase();
  state.x2CapRates['2026-11'] = 250;   // máy sửa tháng 11 (chưa đẩy)
  cloud.mergeRemoteIntoLocal({ x2CapRates: { '2026-10': 111, '2026-11': 222 } }, false, true, { protectDirty: true, mergeNewer: true });
  check('E1: khóa KHÔNG sửa nhận từ mây (tháng 10 = 111)', state.x2CapRates['2026-10'] === 111);
  check('E2: khóa máy ĐANG sửa giữ bản máy (tháng 11 = 250)', state.x2CapRates['2026-11'] === 250);
}

// ─── H. CẤU TRÚC (index.html · events.js · styles.css · sw.js) ────
{
  const idx = SRC('index.html');
  const ev = SRC('js/events.js');
  const css = SRC('styles.css');
  const cl = SRC('js/cloud.js');
  const sw = SRC('sw.js');
  check('H1: index.html có modal XUNG ĐỘT ĐỒNG BỘ + nút Đồng Bộ Ngay',
    /id="modal-sync-conflicts"/.test(idx) && /id="sync-conflict-body"/.test(idx) && /id="btn-sync-now"/.test(idx));
  // ĐỔI CHUẨN 18/10/2026 (quy tắc 73): mở sổ xung đột cho BAN QUẢN LÝ — người
  // trực tiếp nhập liệu cần thấy xung đột phát sinh khi 2 máy cùng sửa.
  check('H2: nút Xung Đột trong menu ⋮ dành ADMIN + BAN QUẢN LÝ (data-manager-only)',
    /id="btn-sync-conflicts"[^>]*data-manager-only/.test(idx) &&
    /body:not\(\.is-manager\):not\(\.is-admin\) \[data-manager-only\]/.test(css));
  check('H3: events.js nối Đồng Bộ Ngay + mở/đóng sổ xung đột',
    /syncNow/.test(ev) && /openSyncConflicts/.test(ev) && /applySyncConflictChoice/.test(ev) &&
    /safeOn\('btn-sync-now'/.test(ev));
  check('H4: styles.css có khối sổ xung đột', /\.sync-conflict-row/.test(css) && /\.sync-conflict-json/.test(css));
  check('H5: cloud.js có transaction + gộp dirty + stripDirty + syncNow + scheduleSyncWatch',
    /function pushDirtyViaTransaction/.test(cl) && /function mergeDirtyIntoRemote/.test(cl) &&
    /function stripDirtyFromRemote/.test(cl) && /function syncNow/.test(cl) &&
    /function scheduleSyncWatch/.test(cl) && /captureSyncBase/.test(cl));
  check('H6: mục lục mây ghi kèm rev (mốc đơn điệu)',
    /rev: prevRev \+ 1/.test(cl) && /const rev = \(Number\(idx\.rev\) \|\| 0\) \+ 1/.test(cl));
  check('H7: đường NHẬN không còn dùng add-only (mọi bản sửa đều được xét)',
    !/mergeRemoteIntoLocal\(partial, true, true\)/.test(cl) &&
    !/mergeRemoteIntoLocal\(remote, true, true\)/.test(cl));
  check('H8: sw.js cache hợp lệ và khớp APP_VERSION cho bản đồng bộ mới', (() => {
    const s = (sw.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
    return !!s && s === CURRENT_APP_VERSION;
  })());
  check('H9: updateSyncBadge có nhãn tiếng Việt UTF-8 và không còn marker mojibake',
    (() => {
      const start = cl.indexOf('function updateSyncBadge');
      const end = cl.indexOf('function wireSyncBadgeListeners', start);
      const badge = cl.slice(start, end < 0 ? cl.length : end);
      const labels = [
        'Đã đồng bộ',
        'Máy cục bộ (offline)',
        'Mất mạng — chờ đồng bộ lại',
        'Không kết nối được mây — ghi tạm trên máy',
        'Đang kết nối mây…',
        'Chưa đăng nhập — chỉ xem',
        'Chỉ xem — không đẩy mây',
        'Đang nhận dữ liệu mây…',
        'Đang kiểm tra dữ liệu mới…',
        'Đang chờ đẩy lên mây…',
        "'Đã đồng bộ ' + hhmmss(fbLastSyncOkAt)"
      ];
      return labels.every(label => badge.includes(label)) &&
        !badge.includes('Đang chá') &&
        !badge.includes('\u00f0\u0178') &&
        !badge.includes('Ã');
    })());
  check('H10: chuỗi đăng nhập trong cloud.js dùng tiếng Việt UTF-8 sạch',
    (() => {
      const clean = [
        "authMarkStep('Đang xác minh quyền…');",
        'Tài khoản chưa được cấp quyền — đang ở chế độ chỉ xem. Vui lòng liên hệ Quản trị viên.',
        'Đã đăng nhập (${role})'
      ];
      const mojibakeMarkers = ['Ä','Ã','Â','ðŸ','â€','â€™','â€“','â€”','â†'];
      return clean.every(text => cl.includes(text)) &&
        mojibakeMarkers.every(marker => !cl.includes(marker));
    })());
  check('H11: các hàm đồng bộ hiển thị/khởi tạo không còn marker mojibake',
    (() => {
      const sectionOf = (name) => {
        const start = cl.indexOf(name);
        if (start < 0) return '';
        const open = cl.indexOf('{', start + name.length);
        if (open < 0) return '';
        let depth = 0;
        let quote = '';
        let escaped = false;
        for (let i = open; i < cl.length; i++) {
          const ch = cl[i];
          if (quote) {
            if (escaped) { escaped = false; continue; }
            if (ch === '\\') { escaped = true; continue; }
            if (ch === quote) quote = '';
            continue;
          }
          if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
          if (ch === '{') depth++;
          if (ch === '}') {
            depth--;
            if (depth === 0) return cl.slice(open, i + 1);
          }
        }
        return '';
      };
      const bodies = [
        sectionOf('function updateSyncBadge'),
        sectionOf('function updateSyncFreshBanner'),
        sectionOf('function setRemoteDataWarning'),
        sectionOf('function pendingMarkHtml'),
        sectionOf('function renderPendingList'),
        sectionOf('function warnSyncBlocked'),
        sectionOf('function applyReleaseReadOnlyUI'),
        sectionOf('async function initFirebase'),
        sectionOf('function setupFirestoreSync')
      ].filter(Boolean);
      if (bodies.length !== 9) return false;
      const markers = [
        '\u00c4',
        '\u00c3',
        '\u00c2',
        '\u00f0\u0178',
        '\u00e2\u20ac',
        '\u00e2\u2019',
        '\u00e2\u2013',
        '\u00e2\u2014'
      ];
      const releaseUi = sectionOf('function applyReleaseReadOnlyUI');
      return bodies.every(body => markers.every(marker => !body.includes(marker))) &&
        /banner\.hidden\s*=\s*!state\.releaseReadOnly/.test(releaseUi);
    })());
  check('H12: resolveFirebaseRole catch ánh xạ quota/resource/permission Firestore',
    /normalizedCode === 'permission-denied'/.test(cl) &&
    /normalizedCode === 'resource-exhausted'/.test(cl) &&
    /normalizedCode === 'quota-exceeded'/.test(cl) &&
    /Tài nguyên Firestore đã cạn khi xác minh quyền/.test(cl) &&
    /Không có quyền đọc tài liệu phân quyền trên Firestore/.test(cl) &&
    /fbOwnerHint\(\)/.test(cl));
}

// ─── I. SỔ XUNG ĐỘT TRUNG THỰC (12/11/2026 — sửa lỗi "99 dòng mỗi lần tải lại") ───
// Nguyên nhân đã sửa:
//   I1. recHashOf dùng JSON.stringify THÔ → lệch thứ tự khóa cũng bị coi là khác
//       nhau → ghi xung đột GIẢ (ảnh chụp của người dùng: 2 bên in giống hệt).
//   I2. Dòng xung đột đã hội tụ không bao giờ được dọn → sổ tích dòng "chết".
//   I3. Bản xem trước 4000 ký tự × 100 dòng ≈ 700KB nằm CHUNG key với `base` →
//       localStorage cận đầy thì saveSyncState() thất bại ÂM THĂM → base không
//       lưu được → mỗi lần mở trang dirtyDomains() coi MỌI bản ghi là "chưa đẩy"
//       → ghi lại hàng loạt xung đột; và bấm "Xóa sổ xung đột" không có tác dụng.
await (async () => {
  localStorage.removeItem(cloud.SYNC_STATE_KEY);
  const st0 = cloud.loadSyncState();
  st0.base = {}; st0.conflicts = []; st0.lastRev = -1;

  check('I1: recSame bỏ qua thứ tự khóa (cùng nội dung = cùng bản ghi)',
    cloud.recSame({ id: 'a', qty: 1, date: 'x' }, { date: 'x', qty: 1, id: 'a' }) === true);
  check('I2: recSame phân biệt được hai bản KHÁC số liệu',
    cloud.recSame({ id: 'a', qty: 1 }, { id: 'a', qty: 2 }) === false);
  check('I3: recHashOf không đổi khi chỉ đổi thứ tự khóa',
    cloud.recHashOf({ a: 1, b: { c: 2, d: 3 } }) === cloud.recHashOf({ b: { d: 3, c: 2 }, a: 1 }));
  check('I4: recHashOf VẪN đổi khi nội dung đổi',
    cloud.recHashOf({ a: 1 }) !== cloud.recHashOf({ a: 2 }));
  check('I5: canonicalJson sắp khóa lồng nhau + giữ thứ tự mảng',
    cloud.canonicalJson({ b: 1, a: [3, 1, 2] }) === '{"a":[3,1,2],"b":1}');

  // Hai bản giống nội dung → KHÔNG được ghi xung đột
  const before = cloud.syncConflicts().length;
  cloud.recordSyncConflict('khoNotes', 'k1',
    { id: 'k1', qty: 10, updatedAt: 'T1' }, { qty: 10, updatedAt: 'T1', id: 'k1' });
  check('I6: hai bên giống nội dung (lệch thứ tự khóa) → KHÔNG ghi xung đột',
    cloud.syncConflicts().length === before);

  // Hai bản thực sự khác → có ghi; xử lý xong → dòng bị loại khỏi bộ nhớ
  cloud.recordSyncConflict('khoNotes', 'k2', { id: 'k2', qty: 10 }, { id: 'k2', qty: 999 });
  check('I7: hai bên khác thật → ghi đúng 1 dòng', cloud.syncConflicts().length === before + 1);
  const rowK2 = cloud.syncConflicts().find(c => c.recId === 'k2');
  await cloud.applySyncConflictChoice(rowK2.id, 'ack');
  check('I8: chọn "Đã kiểm tra" → dòng biến mất khỏi sổ (và khỏi bộ nhớ)',
    cloud.syncConflicts().every(c => c.recId !== 'k2') &&
    (JSON.parse(localStorage.getItem(cloud.SYNC_STATE_KEY) || '{}').conflicts || []).every(c => !c.resolved));

  // Bản xem trước bị giới hạn → sổ không phình
  const big = { id: 'k3', blob: 'x'.repeat(9000) };
  cloud.recordSyncConflict('khoNotes', 'k3', big, Object.assign({}, big, { blob: 'y'.repeat(9000) }));
  const row = cloud.syncConflicts().find(c => c.recId === 'k3');
  check('I9: bản xem trước bị giới hạn (không chiếm hết bộ nhớ)',
    !!row && row.localPreview.length <= 1600 && row.remotePreview.length <= 1600);

  // Đẩy thành công → miền khớp mây → dòng xung đột đã hội tụ tự biến mất
  state.batches = [{ id: 'bk', qty: 1, updatedAt: '2026-11-12T00:00:00.000Z' }];
  state.khoNotes = [];
  try { await cloud.writeCloudSnapshot(); } catch (e) { /* bỏ qua — môi trường test */ }
  cloud.captureSyncBase(null, {});
  cloud.recordSyncConflict('batches', 'bk', { id: 'bk', qty: 1 }, { id: 'bk', qty: 2 });
  check('I10: trước khi hội tụ → sổ có dòng batches|bk',
    cloud.syncConflicts().some(c => c.key === 'batches|bk'));
  await cloud.syncNow({ force: true });   // đọc lại mục lục mây → làm mới băm mây
  cloud.pruneConvergedConflicts();
  check('I11: miền đã khớp mây sau khi đồng bộ → dòng xung đột tự biến mất',
    !cloud.syncConflicts().some(c => c.key === 'batches|bk'));

  // Kế hoạch SX: bản sửa PHẢI có updatedAt (nếu không, recCompare hòa mốc →
  // quyết định bằng băm nội dung → số vừa sửa bị trả về số cũ khi đồng bộ)
  const planSrc = SRC('js/planning.js');
  check('I12: planning.js ghi updatedAt ở MỌI đường ghi (kế hoạch + định mức)',
    (planSrc.match(/updatedAt/g) || []).length >= 5 &&
    /item\.updatedAt = nowIso;/.test(planSrc) && /createdAt: rateId \?/.test(planSrc));
  check('I13: bản sửa kế hoạch (có updatedAt mới) thắng bản mây cũ',
    cloud.recCompare(
      { id: 'p1', qty: 400, createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-11-12T09:00:00.000Z' },
      { id: 'p1', qty: 250, createdAt: '2026-10-01T00:00:00.000Z' }) > 0);
  cloud.clearAllSyncConflicts();
})();

// ─── J. PHỤC HỒI HR CHỈ ĐỌC + ĐÓNG BĂNG GHI ─────────────────────
{
  const cfg = SRC('firebase-config.js');
  const cloudSrc = SRC('js/cloud.js');
  const hrSrc = SRC('js/hr.js');
  const stateSrc = SRC('js/state.js');
  const swSrc = SRC('sw.js');
  const indexSrc = SRC('index.html');

  check('J1: cloud sync mặc định không bị đóng băng',
    /__BAMBU_CLOUD_SYNC_FROZEN__\s*=\s*false/.test(cfg));
  check('J2: Firebase SDK vẫn được khởi tạo dù freeze',
    /__BAMBU_CLOUD_SYNC_FROZEN__/.test(cfg) &&
    /__BAMBOO_FIREBASE_READY__\s*=\s*true/.test(cfg));
  check('J3: initFirebase freeze không tạo listener/danh mục ghi',
    /if \(window\.__BAMBU_CLOUD_SYNC_FROZEN__\)/.test(cloudSrc) &&
    /Chỉ đọc snapshot HR/.test(cloudSrc));
  check('J4: có export snapshot đọc HR chỉ đọc',
    /async function readCloudHrOnlySnapshot/.test(cloudSrc) &&
    /readCloudHrOnlySnapshot,/.test(cloudSrc));
  check('J5: snapshot HR chứa đủ các miền HR',
    /\['hrShifts', 'hrAssignments', 'hrAttendance', 'hrCheckins', 'hrEmployees', 'hrPositions',/.test(cloudSrc) &&
    /'hrCiAcks', 'hrPayRows', 'hrPayLocks', 'hrOvertimes', 'hrWorkCalendar'/.test(cloudSrc));
  check('J6: merge HR dùng mergeHrShifts và same-ID local wins',
    /function mergeCloudHrOnlySnapshot/.test(cloudSrc) &&
    /mergeHrShifts\(state\.hrShifts/.test(cloudSrc) &&
    /cloudOnly/.test(cloudSrc) &&
    !/mergeCloudHrOnlySnapshot[\s\S]{0,500}__BAMBU_CLOUD_SYNC_FROZEN__/.test(cloudSrc));
  check('J7: merge chỉ đọc không persist, mark synced hoặc dropMissing',
    /function mergeCloudHrOnlySnapshot/.test(cloudSrc) &&
    !/mergeCloudHrOnlySnapshot[\s\S]{0,1800}persistAllLocal/.test(cloudSrc) &&
    !/mergeCloudHrOnlySnapshot[\s\S]{0,1800}markSynced/.test(cloudSrc) &&
    !/mergeCloudHrOnlySnapshot[\s\S]{0,1800}dropMissing/.test(cloudSrc));
  {
    const localUsers = [{ id: 'local-user', username: 'local' }];
    state.users = localUsers;
    cloud.mergeRemoteReadOnly({ users: [{ id: 'remote-user', username: 'remote' }] });
    check('J7A: mergeRemoteReadOnly giữ nguyên danh sách tài khoản local',
      state.users === localUsers &&
      state.users.length === 1 &&
      state.users[0].id === 'local-user' &&
      !state.users.some(user => user && user.id === 'remote-user'));
  }
  check('J7B: mergeRemoteReadOnly giữ local same-ID, bổ sung cloud-only và bảo toàn HR',
    /function mergeRemoteReadOnly/.test(cloudSrc) &&
    /const localIds = new Set/.test(cloudSrc) &&
    /JSON\.stringify\(remoteRecord\)/.test(cloudSrc) &&
    /mergeHrShifts\(state\.hrShifts/.test(cloudSrc));
  check('J7C: mismatch handle/delta chỉ merge read-only, không markSynced/clearPending/write',
    (() => {
      const handleStart = cloudSrc.indexOf('function handleRemoteSnapshot');
      const handleMismatchStart = cloudSrc.indexOf('if (!isReleaseMatched())', handleStart);
      const handleMismatchEnd = cloudSrc.indexOf('// Nhanh trước', handleMismatchStart);
      const handleMismatch = cloudSrc.slice(handleMismatchStart, handleMismatchEnd < 0 ? handleMismatchStart + 900 : handleMismatchEnd);
      const pullStart = cloudSrc.indexOf('function pullDeltaSnapshot');
      const pullMismatchStart = cloudSrc.indexOf('if (!isReleaseMatched())', pullStart);
      const pullMismatchEnd = cloudSrc.indexOf('const remoteH', pullMismatchStart);
      const pullMismatch = cloudSrc.slice(pullMismatchStart, pullMismatchEnd < 0 ? pullMismatchStart + 900 : pullMismatchEnd);
      const readOnlyStart = cloudSrc.indexOf('async function pullReadOnlySnapshot');
      const readOnlyEnd = cloudSrc.indexOf('  function pullDeltaSnapshot', readOnlyStart);
      const readOnly = cloudSrc.slice(readOnlyStart, readOnlyEnd < 0 ? cloudSrc.length : readOnlyEnd);
      const mergeStart = cloudSrc.indexOf('function mergeRemoteReadOnly');
      const mergeEnd = cloudSrc.indexOf('// Lưu union chỉ đọc', mergeStart);
      const merge = cloudSrc.slice(mergeStart, mergeEnd < 0 ? cloudSrc.length : mergeEnd);
      const releaseUiStart = cloudSrc.indexOf('function applyReleaseReadOnlyUI');
      const releaseUi = cloudSrc.slice(releaseUiStart, cloudSrc.indexOf('\n  }', releaseUiStart) + 4);
      const forbidden = /(markSynced\(|clearPendingLocal\(|firePushSync\(|pushDirtyViaTransaction\(|mergeDirtyIntoRemote\(|cloudDocRef\()/;
      return /pullReadOnlySnapshot\(meta\)/.test(handleMismatch) &&
        /pullReadOnlySnapshot\(meta\)/.test(pullMismatch) &&
        !forbidden.test(handleMismatch) &&
        !forbidden.test(pullMismatch) &&
        /mergeRemoteReadOnly\(partial\)/.test(readOnly) &&
        /recCompare/.test(merge) &&
        /JSON\.stringify\(remoteRecord\)/.test(merge) &&
        /} else \{[\s\S]*?JSON\.stringify\(remoteRecord\)/.test(merge) &&
        !forbidden.test(merge) &&
        /banner\.hidden\s*=\s*!state\.releaseReadOnly/.test(releaseUi);
    })());
  check('J7D: mismatch merge đánh dấu đã tải mây và cập nhật badge/fresh/settle',
    (() => {
      const readOnlyStart = cloudSrc.indexOf('async function pullReadOnlySnapshot');
      const readOnlyEnd = cloudSrc.indexOf('  function pullDeltaSnapshot', readOnlyStart);
      const readOnly = cloudSrc.slice(readOnlyStart, readOnlyEnd < 0 ? cloudSrc.length : readOnlyEnd);
      const guards = s => /fbDidLoadRemote\s*=\s*true/.test(s) &&
        /fbLastSyncOkAt\s*=/.test(s) &&
        /updateSyncBadge\(\)/.test(s) &&
        /updateSyncFreshBanner\(\)/.test(s) &&
        /settleInitialSync\(true\)/.test(s);
      const nullGuards = s => /fbDidLoadRemote\s*=\s*false/.test(s) &&
        /Không tải được dữ liệu mây\. Đang hiển thị dữ liệu đã lưu trên máy; số liệu có thể chưa mới nhất\./.test(s) &&
        /settleInitialSync\(false\)/.test(s);
      return guards(readOnly) && nullGuards(readOnly);
    })());
  check('J7F: mergeRemoteReadOnly bổ sung no-id theo JSON.stringify và giữ local same-ID',
    (() => {
      const start = cloudSrc.indexOf('function mergeRemoteReadOnly');
      const end = cloudSrc.indexOf('// Lưu union chỉ đọc', start);
      const merge = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      return /const localIds = new Set/.test(merge) &&
        /!localIds\.has\(remoteRecord\.id\)/.test(merge) &&
        /JSON\.stringify\(remoteRecord\)/.test(merge) &&
        /!localNoIdJson\.has\(remoteJson\)/.test(merge);
    })());
  check('J7H: mergeRemoteReadOnly không stringify state và chỉ trả changed',
    (() => {
      const start = cloudSrc.indexOf('function mergeRemoteReadOnly');
      const end = cloudSrc.indexOf('function mergeKeyedDict', start);
      const merge = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      return !/JSON\.stringify\(state\)/.test(merge) &&
        !/\bconst before\b/.test(merge) &&
        !/\bconst after\b/.test(merge) &&
        /return changed;/.test(merge);
    })());
  check('J7I: merge loop explicitly skips key users',
    (() => {
      const start = cloudSrc.indexOf('function mergeRemoteReadOnly');
      const end = cloudSrc.indexOf('// Lưu union chỉ đọc', start);
      const merge = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      return /if \(key === 'hrShifts' \|\| key === 'users'\) return;/.test(merge);
    })());
  check('J7G: mismatch listener đọc snapshot và gọi mergeRemoteReadOnly',
    /onSnapshot[\s\S]{0,1800}handleRemoteSnapshot\(snap\)/.test(cloudSrc) &&
    /if \(!isReleaseMatched\(\)\)[\s\S]{0,1200}pullReadOnlySnapshot\(meta\)/.test(cloudSrc));
  check('J7E: releaseReadOnly badge loaded/loading và fresh text',
    /if \(state\.releaseReadOnly\)[\s\S]*?Đã tải dữ liệu mây — chỉ đọc[\s\S]*?Đang tải dữ liệu mây — chỉ đọc/.test(cloudSrc) &&
    /Đang tải dữ liệu mây — bảng có thể chưa đủ số mới nhất/.test(indexSrc));
  check('J8: hr.js export snapshot/persist recovery',
    /function hrGetReadOnlyRecoverySnapshot/.test(hrSrc) &&
    /function hrSaveRecoveryUnionToRepo/.test(hrSrc) &&
    /hrSaveRecoveryUnionToRepo/.test(hrSrc));
  check('J9: hr recovery persistence không dùng dropMissing=true',
    /hrSaveRecoveryUnionToRepo/.test(hrSrc) &&
    /dropMissing:\s*false/.test(hrSrc));
  check('J10: PWA cache khớp state và service worker', (() => {
    const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
    const a = (stateSrc.match(/APP_VERSION = '(v\d+)'/) || [])[1];
    return !!s && !!a && s === a && a === CURRENT_APP_VERSION;
  })());
  check('J11: release gate đọc settings/release và export schema v1',
    /doc\(['"]release['"]\)/.test(cloudSrc) &&
    /RELEASE_SCHEMA_VERSION\s*=\s*1/.test(cloudSrc) &&
    /status\s*===\s*['"]approved['"]/.test(cloudSrc));
  check('J12: mismatch khóa sync/pull/upload/apply/merge',
    /if\s*\(!isReleaseMatched\(\)\)/.test(cloudSrc) &&
    /isReleaseSyncAllowed/.test(cloudSrc) &&
    /function mergeRemoteIntoLocal/.test(cloudSrc) &&
    /function applyFireSnapshot/.test(cloudSrc));
  check('J13: UI banner đọc-only và ẩn nút upload/pull',
    /Release chưa khớp hoặc chưa được xác nhận/.test(cloudSrc) &&
    /release-readonly-banner/.test(cloudSrc) &&
    /btn-cloud-upload/.test(cloudSrc) &&
    /btn-cloud-pull/.test(cloudSrc));
  check('J14: state export schema/build và freeze read-only',
    /RELEASE_SCHEMA_VERSION\s*=\s*1/.test(stateSrc) &&
    /APP_VERSION\s*=\s*['"]v\d+['"]/.test(stateSrc) &&
    /releaseReadOnly/.test(stateSrc));
  check('J15: release thiếu doc read-only và auth re-read không flush/ensure/ghi',
    /approved:\s*false/.test(cloudSrc.slice(cloudSrc.indexOf('if (!snap.exists)'), cloudSrc.indexOf('} else {', cloudSrc.indexOf('if (!snap.exists)')))) &&
    /Thiếu settings\/release/.test(cloudSrc) &&
    /await readCloudReleaseMetadata\(\)/.test(cloudSrc) &&
    !/ensureCloudReleaseApproved\(/.test(cloudSrc.slice(cloudSrc.indexOf('async function resolveFirebaseRole'), cloudSrc.indexOf('function applyRoleToUI', cloudSrc.indexOf('async function resolveFirebaseRole')))) &&
    !/flushPendingCloudPush\(\);/.test(cloudSrc.slice(cloudSrc.indexOf('async function resolveFirebaseRole'), cloudSrc.indexOf('function applyRoleToUI', cloudSrc.indexOf('async function resolveFirebaseRole')))));
  check('J15A: resolve/login không gọi ensure release; init chỉ đọc release',
    (() => {
      const ensure = /async function ensureCloudReleaseApproved\(role\)/.test(cloudSrc) &&
        /ensureCloudReleaseApproved,/.test(cloudSrc);
      const start = cloudSrc.indexOf('async function resolveFirebaseRole');
      const end = cloudSrc.indexOf('function applyRoleToUI', start);
      const resolve = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      const initStart = cloudSrc.indexOf('async function initFirebase');
      const initEnd = cloudSrc.indexOf('async function resolveFirebaseRole', initStart);
      const init = cloudSrc.slice(initStart, initEnd < 0 ? cloudSrc.length : initEnd);
      return ensure &&
        !resolve.includes('ensureCloudReleaseApproved') &&
        resolve.includes('await readCloudReleaseMetadata()') &&
        !init.includes('ensureCloudReleaseApproved');
    })());
  check('J16: Admin duyệt release bằng merge khi được retry gọi và export hàm ensure',
    /async function ensureCloudReleaseApproved\(role\)/.test(cloudSrc) &&
    /normalizedRole\s*!==\s*['"]admin['"]/.test(cloudSrc) &&
    /buildId:\s*APP_VERSION/.test(cloudSrc) &&
    /schemaVersion:\s*RELEASE_SCHEMA_VERSION/.test(cloudSrc) &&
    /status:\s*['"]approved['"]/.test(cloudSrc) &&
    /\{ merge:\s*true \}/.test(cloudSrc) &&
    /ensureCloudReleaseApproved,/.test(cloudSrc) &&
    /retryAdminReleaseApproval/.test(cloudSrc));
  check('J17: resolve role chỉ đọc release, không duyệt; không ensure trước setup',
    (() => {
      const start = cloudSrc.indexOf('async function resolveFirebaseRole');
      const end = cloudSrc.indexOf('function applyRoleToUI', start);
      const resolve = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      const rolePos = resolve.indexOf('state.currentUser =');
      const ensurePos = resolve.indexOf('ensureCloudReleaseApproved');
      const readPos = resolve.indexOf('await readCloudReleaseMetadata()');
      const setupPos = resolve.indexOf('setupFirestoreSync()');
      return rolePos >= 0 && ensurePos === -1 && readPos > rolePos && setupPos > readPos &&
        !resolve.slice(resolve.indexOf("if (viewerPreviewModeOf())"), rolePos).includes('ensureCloudReleaseApproved');
    })());
  check('J18: Viewer/Editor không đi vào nhánh ghi release',
    (() => {
      const start = cloudSrc.indexOf('async function ensureCloudReleaseApproved');
      const end = cloudSrc.indexOf('// ─── Chẩn đoán lỗi quyền', start);
      const ensure = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      const nonAdmin = ensure.indexOf("normalizedRole !== 'admin'");
      const admin = ensure.indexOf("const releaseRef");
      return nonAdmin >= 0 && admin > nonAdmin &&
        /readCloudReleaseMetadata\(\)/.test(ensure.slice(nonAdmin, admin)) &&
        !/\.set\(/.test(ensure.slice(nonAdmin, admin));
    })());
  check('J19: catch duyệt release ghi code/quyền ghi và lý do chính xác',
    (() => {
      const start = cloudSrc.indexOf('async function ensureCloudReleaseApproved');
      const end = cloudSrc.indexOf('let fbReleaseRetryInFlight', start);
      const ensure = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      return /const code\s*=/.test(ensure) &&
        /e\s*&&\s*e\.code/.test(ensure) &&
        /operation:\s*['"]write['"]/.test(ensure) &&
        /code,\s*$/m.test(ensure) &&
        /reason/.test(ensure) &&
        /state\.releaseInfo\s*=/.test(ensure) &&
        /applyReleaseReadOnlyUI\(\)/.test(ensure);
    })());
  check('J20: banner Admin retry yêu cầu confirm GitHub sau triển khai trước khi duyệt',
    (() => {
      const start = cloudSrc.indexOf('async function retryAdminReleaseApproval');
      const end = cloudSrc.indexOf('// Băng tin', start);
      const retry = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      const uiStart = cloudSrc.indexOf('function applyReleaseReadOnlyUI');
      const uiEnd = cloudSrc.indexOf('// Băng tin', uiStart);
      const ui = cloudSrc.slice(uiStart, uiEnd < 0 ? cloudSrc.length : uiEnd);
      return /window\.confirm\(confirmText\)/.test(retry) &&
        /GitHub/.test(retry) &&
        /triển khai/.test(retry) &&
        /!window\.confirm/.test(retry) &&
        /await ensureCloudReleaseApproved\(['"]admin['"]\)/.test(retry) &&
        /await readCloudReleaseMetadata\(\)/.test(retry) &&
        /showToast\(/.test(retry) &&
        /updateSyncBadge\(\)/.test(retry) &&
        /applyReleaseReadOnlyUI\(\)/.test(retry) &&
        /state\.currentUser\.role\s*===\s*['"]admin['"]/.test(ui) &&
        /Thử duyệt release lại/.test(ui) &&
        /mismatchReason/.test(ui) &&
        /Lý do mismatch/.test(ui);
    })());
  check('J21: mismatch phân biệt build, schema, status và thiếu release',
    /Build không khớp/.test(cloudSrc) &&
    /Schema không khớp/.test(cloudSrc) &&
    /Trạng thái release chưa được approved/.test(cloudSrc) &&
    /Thiếu settings\/release/.test(cloudSrc));
  check('J22: onSnapshot bỏ snapshot cache và chỉ xử lý snapshot server',
    (() => {
      const start = cloudSrc.indexOf('fbDb.collection(FB_COLL).doc(FB_DOC).onSnapshot');
      const end = cloudSrc.indexOf('console.warn', start);
      const listener = cloudSrc.slice(start, end < 0 ? cloudSrc.length : end);
      return /const fromCache/.test(listener) &&
        /if \(fromCache\)/.test(listener) &&
        /return;/.test(listener) &&
        /Promise\.resolve\(\)\.then\(\(\) => handleRemoteSnapshot\(snap\)\)/.test(listener);
    })());
  check('J23: read-only delta chỉ đọc miền changed, không readFull và có cache 30 giây',
    (() => {
      const readOnlyStart = cloudSrc.indexOf('async function pullReadOnlySnapshot');
      const readOnlyEnd = cloudSrc.indexOf('  function pullDeltaSnapshot', readOnlyStart);
      const readOnly = cloudSrc.slice(readOnlyStart, readOnlyEnd < 0 ? cloudSrc.length : readOnlyEnd);
      const deltaStart = readOnly.indexOf("meta && meta.__fmt === 'delta-v1'");
      const legacyStart = readOnly.indexOf('let remote = null', deltaStart);
      const delta = readOnly.slice(deltaStart, legacyStart < 0 ? readOnly.length : legacyStart);
      return /const remoteH/.test(delta) &&
        /const localH/.test(delta) &&
        /const changed/.test(delta) &&
        /readDomainDoc\(k\)/.test(delta) &&
        /partial\.deletedIds/.test(delta) &&
        /mergeRemoteReadOnly\(partial\)/.test(delta) &&
        !/readFullCloudObject/.test(delta) &&
        /fbReadOnlyPullKey/.test(readOnly) &&
        /30000/.test(readOnly) &&
        /fbReadOnlyPullPending/.test(readOnly) &&
        !/SYNC_RETRY_WAITS/.test(delta);
    })());
  check('J24: read-only legacy mismatch vẫn được phép fallback readFull; delta không dùng readFull',
    (() => {
      const readOnlyStart = cloudSrc.indexOf('async function pullReadOnlySnapshot');
      const readOnlyEnd = cloudSrc.indexOf('  function pullDeltaSnapshot', readOnlyStart);
      const readOnly = cloudSrc.slice(readOnlyStart, readOnlyEnd < 0 ? cloudSrc.length : readOnlyEnd);
      const deltaStart = readOnly.indexOf("meta && meta.__fmt === 'delta-v1'");
      const legacyStart = readOnly.indexOf('let remote = null', deltaStart);
      const delta = readOnly.slice(deltaStart, legacyStart < 0 ? readOnly.length : legacyStart);
      const legacy = legacyStart >= 0 ? readOnly.slice(legacyStart) : '';
      return /readFullCloudObject/.test(legacy) &&
        /assembleRemoteObject\(meta\)/.test(legacy) &&
        !/readFullCloudObject/.test(delta);
    })());
}

console.log('\nKết quả: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);



