'use strict';

import fs from 'node:fs';

let pass = 0;
let fail = 0;
function check(name, condition) {
  if (condition) {
    pass++;
    console.log('PASS - ' + name);
  } else {
    fail++;
    console.log('FAIL - ' + name);
  }
}

// ─── Stub Storage.prototype + localStorage (mô phỏng trình duyệt thật) ───
// quotaFull = true → native setItem ném QuotaExceededError (mô phỏng đầy).
let quotaFull = false;
class FakeStorage {
  constructor() { this._map = new Map(); }
  getItem(key) { return this._map.has(String(key)) ? this._map.get(String(key)) : null; }
  setItem(key, value) {
    if (quotaFull) {
      const error = new Error('QuotaExceededError');
      error.name = 'QuotaExceededError';
      throw error;
    }
    this._map.set(String(key), String(value));
  }
  removeItem(key) { this._map.delete(String(key)); }
  clear() { this._map.clear(); }
  key(index) { return [...this._map.keys()][index] ?? null; }
  get length() { return this._map.size; }
}
globalThis.Storage = FakeStorage;
globalThis.localStorage = new FakeStorage();
globalThis.window = globalThis;

// ─── Fake IndexedDB tối thiểu cho repo.js (store 'kv' + 'months' + 'meta') ───
function createFakeIndexedDB() {
  const stores = new Map();
  let failKvWrites = false;
  function ensureStore(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name);
  }
  return {
    stores,
    setFailKvWrites(value) { failKvWrites = !!value; },
    open(name, version) {
      const req = {};
      setTimeout(() => {
        const db = {
          objectStoreNames: { contains: (n) => stores.has(n) },
          createObjectStore: (n) => ensureStore(n),
          close() {},
          transaction(storeName, mode) {
            const tx = { oncomplete: null, onerror: null, onabort: null };
            const map = ensureStore(storeName);
            const fail = failKvWrites && storeName === 'kv' && mode === 'readwrite';
            const store = {
              put(value, key) { if (!fail) map.set(key, value); },
              delete(key) { if (!fail) map.delete(key); },
              get(key) {
                const r = {};
                setTimeout(() => {
                  r.result = map.get(key);
                  if (r.onsuccess) r.onsuccess();
                }, 0);
                return r;
              },
              openCursor() {
                const r = {};
                setTimeout(() => { if (r.onsuccess) r.onsuccess(); }, 0);
                return r;
              }
            };
            tx.objectStore = () => store;
            setTimeout(() => {
              if (fail) { if (tx.onerror) tx.onerror(); }
              else if (tx.oncomplete) tx.oncomplete();
            }, 0);
            return tx;
          }
        };
        req.result = db;
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      }, 0);
      return req;
    }
  };
}

const DATA_KEY = 'bamboo_tracker_data_v3';
const HISTORY_KEY = 'bamboo_tracker_history_v1';
const UI_KEY = 'bamboo_tracker_capacity_ui_v1';

// Chưa có IndexedDB (fallback) — seed dữ liệu legacy native.
localStorage.setItem(DATA_KEY, JSON.stringify([{ id: 'lot-1' }]));
localStorage.setItem(HISTORY_KEY, JSON.stringify([{ n: 1 }]));
localStorage.setItem(UI_KEY, 'x1');

const adapter = await import('../js/storage-adapter.js');

check('A1: registry contains core data and audit domains',
  adapter.isCoreStorageKey(DATA_KEY)
  && adapter.isCoreStorageKey(HISTORY_KEY));
check('A2: UI preference key is not a core domain',
  !adapter.isCoreStorageKey(UI_KEY));

// ─── Fallback khi KHÔNG có IndexedDB ──────────────────────────
const initFallback = await adapter.initializeCoreStorage();
check('A3: IndexedDB fallback does not delete legacy core data',
  typeof initFallback.migrated === 'number'
  && initFallback.migrated === 0
  && localStorage._map.has(DATA_KEY)
  && localStorage._map.has(HISTORY_KEY));

// Khi chưa có IndexedDB: ghi core vẫn phải xuống native như cũ.
localStorage.setItem(DATA_KEY, JSON.stringify([{ id: 'lot-2' }]));
check('A4: core write falls back to native when IndexedDB unavailable',
  localStorage._map.get(DATA_KEY) === JSON.stringify([{ id: 'lot-2' }]));

// ─── Có IndexedDB: migrate + IndexedDB là nguồn chính ─────────
const idb = createFakeIndexedDB();
globalThis.indexedDB = idb;

const init = await adapter.initializeCoreStorage();
const kvStore = idb.stores.get('kv');
check('A6: initialize migrates native core keys to IndexedDB and removes native copies',
  init.migrated >= 2
  && !localStorage._map.has(DATA_KEY)
  && !localStorage._map.has(HISTORY_KEY)
  && kvStore.get(DATA_KEY) && kvStore.get(HISTORY_KEY));
check('A7: non-core key is untouched by migration',
  localStorage._map.get(UI_KEY) === 'x1');
check('A8: localCoreUsage measures native localStorage only (not kvCache)',
  adapter.localCoreUsage().keys === 0 && adapter.localCoreUsage().chars === 0);
check('A9: getItem interceptor serves kvCache for core keys after native removal',
  localStorage.getItem(DATA_KEY) === JSON.stringify([{ id: 'lot-2' }])
  && localStorage.getItem(HISTORY_KEY) === JSON.stringify([{ n: 1 }]));

// ─── Guard: setItem core TRƯỚC restoreCoreStorage không được ghi đè ───
const preRestoreJson = JSON.stringify([{ id: 'lot-pre-restore' }]);
localStorage.setItem(DATA_KEY, preRestoreJson);
check('A11: core write before restoreCoreStorage is ignored (kvCache/IDB unchanged)',
  localStorage.getItem(DATA_KEY) === JSON.stringify([{ id: 'lot-2' }])
  && JSON.parse(kvStore.get(DATA_KEY).json)[0].id === 'lot-2'
  && !localStorage._map.has(DATA_KEY));

const restored = await adapter.restoreCoreStorage();
check('A5: restore keeps state/data safe after migration',
  Array.isArray(restored.restored)
  && restored.restored.includes('batches')
  && restored.restored.includes('history')
  && !localStorage._map.has(DATA_KEY));

// Sau khi restore xong: ghi core hoạt động bình thường.
const postRestoreJson = JSON.stringify([{ id: 'lot-post-restore' }]);
localStorage.setItem(DATA_KEY, postRestoreJson);
await adapter.flushCoreStorage();
check('A12: core write after restore persists to kvCache and IndexedDB',
  localStorage.getItem(DATA_KEY) === postRestoreJson
  && JSON.parse(kvStore.get(DATA_KEY).json)[0].id === 'lot-post-restore'
  && !localStorage._map.has(DATA_KEY));

// ─── Hồi quy: localStorage đầy (QuotaExceeded) ────────────────
quotaFull = true;
const newJson = JSON.stringify([{ id: 'lot-3' }]);
let coreWriteThrew = false;
try { localStorage.setItem(DATA_KEY, newJson); } catch (e) { coreWriteThrew = true; }
check('B1: core write succeeds even when native localStorage is full',
  !coreWriteThrew
  && !localStorage._map.has(DATA_KEY)
  && localStorage.getItem(DATA_KEY) === newJson);
await adapter.flushCoreStorage();
check('B2: queued core write persisted to IndexedDB (kv store)',
  kvStore.has(DATA_KEY) && JSON.parse(kvStore.get(DATA_KEY).json)[0].id === 'lot-3');
check('B3: native localStorage did not grow any core keys',
  adapter.localCoreUsage().keys === 0);
let nonCoreThrew = false;
try { localStorage.setItem('bamboo_tracker_other_ui_v1', '1'); } catch (e) { nonCoreThrew = true; }
check('B4: non-core write still goes through native (throws on quota)',
  nonCoreThrew);
quotaFull = false;

// ─── putKv thất bại → fallback native để không mất dữ liệu ───
idb.setFailKvWrites(true);
const fallbackJson = JSON.stringify([{ id: 'lot-4' }]);
let failWriteThrew = false;
try { localStorage.setItem(DATA_KEY, fallbackJson); } catch (e) { failWriteThrew = true; }
await adapter.flushCoreStorage();
check('B5: IndexedDB write failure falls back to native localStorage without throwing',
  !failWriteThrew
  && localStorage._map.get(DATA_KEY) === fallbackJson
  && localStorage.getItem(DATA_KEY) === fallbackJson);

// ─── Cả IndexedDB lẫn native đều fail → phải báo lỗi, không im lặng ───
quotaFull = true;
const bothFailJson = JSON.stringify([{ id: 'lot-both-fail' }]);
const origConsoleError = console.error;
let consoleErrorCalls = 0;
console.error = (...args) => { consoleErrorCalls++; origConsoleError(...args); };
let bothFailThrew = false;
try { localStorage.setItem(DATA_KEY, bothFailJson); } catch (e) { bothFailThrew = true; }
await adapter.flushCoreStorage();
console.error = origConsoleError;
const errorsAfterFail = await adapter.restoreCoreStorage();
check('B9: IndexedDB + native both failing reports error (console.error + migrationErrors) without throwing',
  !bothFailThrew
  && consoleErrorCalls > 0
  && errorsAfterFail.errors.some(e => /IndexedDB|localStorage|domain/i.test(String((e && e.message) || e))));
quotaFull = false;
idb.setFailKvWrites(false);

// ─── restore + removeItem ─────────────────────────────────────
const restoredAfterFail = await adapter.restoreCoreStorage();
check('B6: restore reads kvCache/IndexedDB and cleans stale native copy',
  restoredAfterFail.restored.includes('batches')
  && restoredAfterFail.restored.includes('history')
  && !localStorage._map.has(DATA_KEY)
  && adapter.localCoreUsage().keys === 0);

localStorage.removeItem(HISTORY_KEY);
check('B7: removeItem clears kvCache for core key',
  localStorage.getItem(HISTORY_KEY) === null);
await adapter.flushCoreStorage();
check('B8: removeItem clears IndexedDB kv entry',
  !kvStore.has(HISTORY_KEY));

const estimate = await adapter.estimateBrowserStorage();
check('A10: storage estimate has a stable result shape',
  typeof estimate.supported === 'boolean'
  && typeof estimate.usagePercent === 'number');

// ─── Static checks ────────────────────────────────────────────
const repoSrc = fs.readFileSync(new URL('../js/repo.js', import.meta.url), 'utf8');
const mainSrc = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const stateSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
const adapterSrc = fs.readFileSync(new URL('../js/storage-adapter.js', import.meta.url), 'utf8');

check('C1: repo has a key-value IndexedDB store',
  repoSrc.includes('REPO_KV_STORE') && repoSrc.includes('putKv') && repoSrc.includes('loadKv'));
check('C2: boot initializes and restores core storage',
  mainSrc.includes('initializeCoreStorage()') && mainSrc.includes('restoreCoreStorage()'));
check('C3: PWA precaches the storage adapter',
  swSrc.includes("'./js/storage-adapter.js'"));
check('C4: PWA cache and app version stay synchronized', (() => {
  const s = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
  const a = (stateSrc.match(/APP_VERSION = '(v\d+)'/) || [])[1];
  return !!s && !!a && s === a;
})());
check('C5: core interceptor no longer dual-writes native localStorage when IndexedDB is available',
  !adapterSrc.includes('const nativeResult = nativeSetItem.call(this, key, json);')
  && adapterSrc.includes('nativeSetItem.call(this, k, json)')
  && adapterSrc.includes('const kvCache = new Map();')
  && adapterSrc.includes('queueCoreWrite(k, json)')
  && adapterSrc.includes('flushCoreStorage'));
check('C6: localCoreUsage reads native methods, not interceptor',
  /function localCoreUsage\(\)[\s\S]*?readNativeCoreItem\(key\)/.test(adapterSrc)
  && adapterSrc.includes('nativeGetItem.call(localStorage, key)'));
check('C7: boot restores core storage BEFORE loadModulesForView/runLoadGroups',
  mainSrc.indexOf('await initializeCoreStorage()') >= 0
  && mainSrc.indexOf('await restoreCoreStorage()') > mainSrc.indexOf('await initializeCoreStorage()')
  && mainSrc.indexOf('await restoreCoreStorage()') < mainSrc.indexOf('await loadModulesForView(')
  && mainSrc.indexOf('await restoreCoreStorage()') < mainSrc.indexOf('await runLoadGroups()'));
check('C8: pagehide and visibilitychange flush queued core writes',
  /visibilitychange[\s\S]{0,800}flushCoreStorage/.test(mainSrc)
  && /pagehide[\s\S]{0,400}flushCoreStorage/.test(mainSrc)
  && mainSrc.includes('flushCoreStorage'));
check('C9: adapter has restore guard + user-facing toast on dual storage failure',
  adapterSrc.includes('coreRestoreDone')
  && adapterSrc.includes("import('./utils.js')")
  && adapterSrc.includes('showToast')
  && adapterSrc.includes('console.error'));

console.log(`\nSTORAGE-ADAPTER: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
