// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// tests/storage-audit.test.mjs â€” CÃ”NG Cá»¤ "Bá»˜ NHá»š MÃY" (17/11/2026)
// Kiá»ƒm: Ä‘o dung lÆ°á»£ng tá»«ng key Â· 5 hÃ m dá»n (tráº£ kÃ½ tá»± giáº£i phÃ³ng, khÃ´ng Ä‘á»¥ng
// dá»¯ liá»‡u chÃ­nh) Â· hÃ nh vi nÃºt dá»n Â· render modal Â· cáº¥u trÃºc file há»‡ thá»‘ng.
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
'use strict';

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log('PASS â€” ' + name); } else { fail++; console.log('FAIL â€” ' + name); } }
function section(t) { console.log('\n--- ' + t + ' ---'); }

// â”€â”€â”€ STUB localStorage + DOM (giá»‘ng stub cá»§a smoke) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const backing = new Map();
globalThis.localStorage = {
  getItem: (k) => (backing.has(k) ? backing.get(k) : null),
  setItem: (k, v) => { backing.set(String(k), String(v)); },
  removeItem: (k) => { backing.delete(k); },
  key: (i) => [...backing.keys()][i] ?? null,
  get length() { return backing.size; },
  clear: () => backing.clear(),
};
let confirmYes = true;
globalThis.confirm = () => confirmYes;
let toasts = [];
globalThis.showToast = (msg) => { toasts.push(msg); };

function makeEl(id) {
  return {
    id, innerHTML: '', classList: { contains: () => false, add() {}, remove() {} },
  };
}
const els = new Map();
globalThis.document = {
  getElementById: (id) => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  addEventListener() {}, removeEventListener() {}, // dashboard.js Ä‘Äƒng kÃ½ sá»± kiá»‡n á»Ÿ cáº¥p module
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });

// â”€â”€â”€ Náº¡p node:fs (dÃ¹ng cho má»¥c kiá»ƒm cáº¥u trÃºc file) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const fs = await import('node:fs');

// Náº¡p module SAU khi stub xong
const sa = await import('../js/storage-audit.js');

// â”€â”€â”€ A. ÄO DUNG LÆ¯á»¢NG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('A. Äo dung lÆ°á»£ng tá»«ng key');
backing.set('bamboo_tracker_data_v1', 'x'.repeat(3000));
backing.set('bamboo_tracker_press_records_v1', 'y'.repeat(1000));
backing.set('bamboo_tracker_autobackup_v1', 'z'.repeat(500));
backing.set('bamboo_tracker_empty_v1', '');
const entries = sa.saUsageEntries();
check('A1: Ä‘áº¿m Ä‘Ãºng sá»‘ key (bá» key rá»—ng)', entries.length === 3);
check('A2: sort giáº£m dáº§n â€” key lá»›n nháº¥t Ä‘á»©ng Ä‘áº§u', entries[0].key === 'bamboo_tracker_data_v1');
check('A3: bytes tÃ­nh theo UTF-16 (2 byte/kÃ½ tá»± + key)', entries[0].bytes > 6000 && entries[0].bytes < 6100);
check('A4: key dá»¯ liá»‡u chÃ­nh gáº¯n cá» isCore', entries[0].isCore === true && entries[2].isCore === false);
check('A5: key quen thuá»™c cÃ³ nhÃ£n thÃ¢n thiá»‡n', entries[2].label.indexOf('Báº£n cáº¥t tá»± Ä‘á»™ng') === 0);
check('A6: fmtSaBytes Ä‘Ãºng Ä‘á»‹nh dáº¡ng', sa.fmtSaBytes(1024 * 1024 * 1.5) === '1.50 MB' && sa.fmtSaBytes(2048) === '2 KB');
const totalAll = entries.reduce((s, e) => s + e.bytes, 0);
check('A7: tá»•ng khá»›p tá»•ng tá»«ng key', totalAll === entries[0].bytes + entries[1].bytes + entries[2].bytes);

// â”€â”€â”€ B. Dá»ŒN Báº¢N Cáº¤T Tá»° Äá»˜NG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('B. saTrimAutoBackups â€” giá»¯ 1 báº£n má»›i nháº¥t');
backing.set('bamboo_tracker_autobackup_v1', JSON.stringify([
  { ts: '2026-11-17T03:00:00Z', reason: 'R3', data: 'd3'.repeat(300) },
  { ts: '2026-11-16T03:00:00Z', reason: 'R2', data: 'd2'.repeat(300) },
  { ts: '2026-11-15T03:00:00Z', reason: 'R1', data: 'd1'.repeat(300) },
]));
const beforeLen = backing.get('bamboo_tracker_autobackup_v1').length;
const freedB = sa.saTrimAutoBackups(1);
const listB = JSON.parse(backing.get('bamboo_tracker_autobackup_v1'));
check('B1: chá»‰ cÃ²n 1 báº£n + Ä‘Ãºng báº£n Má»šI NHáº¤T', listB.length === 1 && listB[0].reason === 'R3');
check('B2: tráº£ sá»‘ kÃ½ tá»± Ä‘Ã£ giáº£i phÃ³ng > 0', freedB > 0 && beforeLen - freedB === backing.get('bamboo_tracker_autobackup_v1').length);
check('B3: Ã­t hÆ¡n 1 báº£n â†’ khÃ´ng dá»n (tráº£ 0)', sa.saTrimAutoBackups(1) === 0);
backing.set('bamboo_tracker_autobackup_v1', 'khÃ´ng pháº£i JSON');
check('B4: JSON há»ng â†’ tráº£ 0 an toÃ n', sa.saTrimAutoBackups(1) === 0);

// â”€â”€â”€ C. Dá»ŒN Lá»ŠCH Sá»¬ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('C. saTrimHistory â€” giá»¯ 60 dÃ²ng Má»šI NHáº¤T');
backing.set('bamboo_tracker_history_v1', JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ n: i, at: '2026-11-' + String(1 + (i % 28)).padStart(2, '0') }))));
const freedC = sa.saTrimHistory(60);
const listC = JSON.parse(backing.get('bamboo_tracker_history_v1'));
check('C1: cÃ²n 60 dÃ²ng + Ä‘Ãºng cÃ¡c dÃ²ng Má»šI NHáº¤T', listC.length === 60 && listC[0].n === 40 && listC[59].n === 99);
check('C2: tráº£ sá»‘ kÃ½ tá»± giáº£i phÃ³ng', freedC > 0);

// â”€â”€â”€ D. XÃ“A Sá»” XUNG Äá»˜T â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('D. saClearSyncConflicts â€” xoÃ¡ conflicts, giá»¯ base');
backing.set('bamboo_tracker_sync_state_v1', JSON.stringify({
  base: { pressRecords: { id1: 'h1' } },
  conflicts: Array.from({ length: 30 }, (_, i) => ({ domain: 'pressRecords', id: 'i' + i, a: 'x'.repeat(200), b: 'y'.repeat(200) })),
  lastRev: 7,
}));
const freedD = sa.saClearSyncConflicts();
const stD = JSON.parse(backing.get('bamboo_tracker_sync_state_v1'));
check('D1: conflicts rá»—ng + giá»¯ nguyÃªn base/lastRev', stD.conflicts.length === 0 && stD.base.pressRecords.id1 === 'h1' && stD.lastRev === 7);
check('D2: tráº£ sá»‘ kÃ½ tá»± giáº£i phÃ³ng lá»›n', freedD > 1000);
backing.set('bamboo_tracker_sync_state_v1', JSON.stringify({ base: {}, conflicts: [] }));
check('D3: sá»• Ä‘Ã£ trá»‘ng â†’ tráº£ 0', sa.saClearSyncConflicts() === 0);

// â”€â”€â”€ E. CACHE NHÃ‚N Sá»° 1 THÃNG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('E. saTrimHrCache â€” 3 cache vá» 1 thÃ¡ng gáº§n nháº¥t');
const now = new Date();
const m0 = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
const m1dt = new Date(now.getFullYear(), now.getMonth() - 1, 1);
const m1 = m1dt.getFullYear() + '-' + String(m1dt.getMonth() + 1).padStart(2, '0');
const mOld = '2020-01';
function hrRec(m, n, pad) { return { id: n, date: m + '-10', note: 'v'.repeat(pad) }; }
backing.set('bamboo_tracker_hr_assignments_v1', JSON.stringify([hrRec(m0, 'a', 100), hrRec(m1, 'b', 100), hrRec(mOld, 'c', 100)]));
backing.set('bamboo_tracker_hr_attendance_v1', JSON.stringify([hrRec(m1, 'd', 100), hrRec(mOld, 'e', 100)]));
backing.set('bamboo_tracker_hr_checkins_v1', JSON.stringify([]));
const freedE = sa.saTrimHrCache();
const keptAsg = JSON.parse(backing.get('bamboo_tracker_hr_assignments_v1'));
const keptAtt = JSON.parse(backing.get('bamboo_tracker_hr_attendance_v1'));
check('E1: bá»‘ trÃ­ chá»‰ giá»¯ thÃ¡ng NÃ€Y (cache 1 thÃ¡ng)', keptAsg.length === 1 && keptAsg[0].id === 'a');
check('E2: thÃ¡ng nÃ y chÆ°a cÃ³ dá»¯ liá»‡u â†’ giá»¯ thÃ¡ng Má»šI NHáº¤T cÃ³ dá»¯ liá»‡u', keptAtt.length === 1 && keptAtt[0].id === 'd');
check('E3: tráº£ sá»‘ kÃ½ tá»± giáº£i phÃ³ng', freedE > 0);
check('E4: cache rá»—ng â†’ khÃ´ng lá»—i, KHÃ”NG ghi Ä‘Ã¨ (giá»¯ nguyÃªn "[]")', backing.get('bamboo_tracker_hr_checkins_v1') === '[]');

// â”€â”€â”€ F. TOMBSTONE > 90 NGÃ€Y â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('F. saPruneTombstones â€” dá»n dáº¥u váº¿t xÃ³a quÃ¡ 90 ngÃ y');
const oldTs = new Date(Date.now() - 120 * 24 * 3600 * 1000).toISOString();
const newTs = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString();
backing.set('bamboo_tracker_deleted_ids_v1', JSON.stringify({
  batches: { lot_old: oldTs, lot_new: newTs },
  pressRecords: { p_old: oldTs },
}));
const freedF = sa.saPruneTombstones(90);
const tombF = JSON.parse(backing.get('bamboo_tracker_deleted_ids_v1'));
check('F1: tombstone má»›i giá»¯, cÅ© bá»‹ gá»¡', tombF.batches.lot_new === newTs && tombF.batches.lot_old === undefined);
check('F2: cá»™t háº¿t dáº¥u váº¿t bá»‹ xoÃ¡ háº³n', tombF.pressRecords === undefined);
check('F3: tráº£ sá»‘ kÃ½ tá»± giáº£i phÃ³ng', freedF > 0);

// â”€â”€â”€ G. HÃ€NH VI NÃšT Dá»ŒN + RENDER MODAL â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('G. runStorageAuditAction + renderStorageAudit');
backing.set('bamboo_tracker_autobackup_v1', JSON.stringify([
  { ts: '2026-11-17T03:00:00Z', reason: 'R2', data: 'q'.repeat(400) },
  { ts: '2026-11-16T03:00:00Z', reason: 'R1', data: 'q'.repeat(400) },
]));
confirmYes = false;
check('G1: ngÆ°á»i dÃ¹ng tá»« chá»‘i confirm â†’ khÃ´ng dá»n', sa.runStorageAuditAction('autobackup') === 0 && JSON.parse(backing.get('bamboo_tracker_autobackup_v1')).length === 2);
confirmYes = true;
toasts = [];
const freedG = sa.runStorageAuditAction('autobackup');
check('G2: cháº¡y dá»n â€” giáº£i phÃ³ng > 0 + cÃ²n Ä‘Ãºng 1 báº£n', freedG > 0 && JSON.parse(backing.get('bamboo_tracker_autobackup_v1')).length === 1);
check('G3: act láº¡ â†’ tráº£ 0 an toÃ n', sa.runStorageAuditAction('khong-ton-tai') === 0);
const body = document.getElementById('sa-body');
sa.renderStorageAudit();
check('G4: render tá»•ng + báº£ng + 5 nÃºt dá»n + dáº·n sao lÆ°u + ghi chÃº háº¡n má»©c',
  body.innerHTML.indexOf('/ ~5 MB háº¡n má»©c') !== -1
  && body.innerHTML.indexOf('Sao LÆ°u JSON') !== -1
  && (body.innerHTML.match(/data-sa-act="/g) || []).length === 5
  && body.innerHTML.indexOf('KHÃ”NG thá»ƒ nÃ¢ng cáº¥p') !== -1
  && body.innerHTML.indexOf('Báº£n cáº¥t tá»± Ä‘á»™ng (tá»‘i Ä‘a 10 báº£n)') !== -1);
check('G5: module gá»i showToast khi dá»n (thÃ´ng bÃ¡o giáº£i phÃ³ng)', (fs.readFileSync(new URL('../js/storage-audit.js', import.meta.url), 'utf8')).includes("showToast(msg"));
sa.openStorageAudit();
check('G6: openStorageAudit render khÃ´ng nÃ©m lá»—i', body.innerHTML.length > 100);
sa.closeStorageAudit();
check('G7: storageAuditIsOpen export cÃ³ sáºµn', typeof sa.storageAuditIsOpen === 'function');

// â”€â”€â”€ H. Cáº¤U TRÃšC FILE Há»† THá»NG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
section('H. Cáº¥u trÃºc index/events/sw/CSS/cache');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ev = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const stateSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
check('H1: index.html cÃ³ nÃºt menu (admin-only) + modal + cÃ¡c id cáº§n thiáº¿t',
  idx.includes('id="btn-storage-audit"') && /id="btn-storage-audit"[^>]*data-admin-only/.test(idx)
  && idx.includes('id="modal-storage-audit"') && idx.includes('id="btn-close-storage-audit"')
  && idx.includes('id="btn-sa-refresh"') && idx.includes('id="btn-sa-ok"'));
check('H2: modal náº±m cáº¥p trang (sau modal-pending-list)', idx.indexOf('id="modal-pending-list"') < idx.indexOf('id="modal-storage-audit"'));
check('H3: events.js import + wire má»Ÿ/Ä‘Ã³ng/Ä‘o láº¡i/nÃºt dá»n/Esc',
  ev.includes("from './storage-audit.js'")
  && /safeOn\('btn-storage-audit', 'click', \(\) => openStorageAudit\(\)\)/.test(ev)
  && ev.includes("safeOn('btn-sa-refresh', 'click', () => renderStorageAudit())")
  && /safeOn\('sa-actions', 'click'/.test(ev)
  && ev.includes("getAttribute('data-sa-act')")
  && ev.includes("if (e.key === 'Escape') closeStorageAudit()"));
check('H4: sw.js cÃ³ js/storage-audit.js trong APP_SHELL', sw.includes("'./js/storage-audit.js'"));
const cssAt = css.indexOf('.sa-card {');
check('H5: khá»‘i CSS .sa-* Ä‘áº·t CUá»I file + depth 0 (khÃ´ng lá»t vÃ o @media)',
  cssAt > 0 && css.indexOf('.sa-card {') === cssAt // láº§n Äáº¦U tiÃªn xuáº¥t hiá»‡n chÃ­nh lÃ  khá»‘i CUá»I file
  && (() => { let d = 0; for (const ch of css.slice(0, cssAt)) { if (ch === '{') d++; else if (ch === '}') d--; } return d === 0; })()
  && css.slice(cssAt).includes('.sa-act-btn'));
const swVer = /nha-may-ngoc-son-v(\d+)/.exec(sw);
const appVer = /APP_VERSION = 'v(\d+)'/.exec(stateSrc);
check('H6: cache sw.js khá»›p APP_VERSION (v498)', swVer && appVer && swVer[1] === appVer[1] && swVer[1] === '498');

console.log('\nâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€');
console.log('STORAGE-AUDIT: ' + pass + ' PASS, ' + fail + ' FAIL');
if (fail) process.exit(1);
