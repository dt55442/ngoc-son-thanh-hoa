// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// js/cloud.js â€” tÃ¡ch tá»« app.js (refactor ES-modules phase 1)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
import { saveSession, updateUserProfileHeader } from './auth.js';
// TRáº NG THÃI CHá»œ + Báº¢NG Lá»–I XÃC THá»°C (module khÃ´ng import gÃ¬ â€” trÃ¡nh vÃ²ng import)
import { authMarkStep, authNotifySettled } from './auth-ui.js';
import { HISTORY_LIMIT, syncHistorySnapshots } from './history.js';
import { renderAll } from './main.js';
import { areaLabel, canArea, canEditAnything, canEditRate, canEditTab, canPayApply, canPayLock, currentAreaId, currentTabId, getEditableTabs, getTabDef, syncPermissionUI } from './permissions.js';
import { STORAGE_KEY_CUSTOM_CHARTS, STORAGE_KEY_DATA, STORAGE_KEY_DELETED_IDS, STORAGE_KEY_HR_ATTENDANCE, STORAGE_KEY_HR_CALENDAR, STORAGE_KEY_HR_CHECKINS, STORAGE_KEY_HR_CI_ACKS, STORAGE_KEY_HR_PAY_ROWS, STORAGE_KEY_HR_PAY_LOCKS, STORAGE_KEY_HR_EMPLOYEES, STORAGE_KEY_HR_LEAVES, STORAGE_KEY_HR_POSNEEDS, STORAGE_KEY_HR_SHIFTS, STORAGE_KEY_HR_ASSIGN, STORAGE_KEY_HR_POSITIONS, STORAGE_KEY_HR_RECRUITMENT, STORAGE_KEY_HR_OVERTIMES, STORAGE_KEY_HISTORY, STORAGE_KEY_KHO_NOTES, STORAGE_KEY_X2_PHU_PHAM, STORAGE_KEY_X2_STOCKTAKE, STORAGE_KEY_X2_YIELD_RATE, STORAGE_KEY_RATE_APPROVALS, STORAGE_KEY_SYS_SETTINGS, STORAGE_KEY_MATERIAL_PLAN, STORAGE_KEY_MATERIAL_RATES, STORAGE_KEY_MATERIALS, STORAGE_KEY_PLANNING_FORECAST, STORAGE_KEY_PLANNING_ITEMS, STORAGE_KEY_PLANNING_STOCK, STORAGE_KEY_PRESS_NOTES, STORAGE_KEY_PRESS_RECORDS, STORAGE_KEY_QC_EXPORTS, STORAGE_KEY_QC_FINAL, STORAGE_KEY_QC_FINAL_RATE, STORAGE_KEY_QC_PRESS, STORAGE_KEY_QC_KILN_HUMIDITY, STORAGE_KEY_QC_KILN_THRESHOLD, STORAGE_KEY_SUPPLIERS, STORAGE_KEY_X2_BAO_THO_RATE, STORAGE_KEY_X2_BAO_TINH_RATE, STORAGE_KEY_X2_BULLIG_RATE, STORAGE_KEY_X2_SAY_RATE, STORAGE_KEY_X2_SAY_TIMES, STORAGE_KEY_X2_SAY_INCIDENT, STORAGE_KEY_X2_STAGE_INCIDENT, STORAGE_KEY_X2_INCIDENT_REPORTS, STORAGE_KEY_X2_EP_VAN_RATE, STORAGE_KEY_X2_BO_ONG_RATE, STORAGE_KEY_X2_CAP_RATE, STORAGE_KEY_X2_BOLUONG_RATE, STORAGE_KEY_X2_CHON_NAN_RATE, STORAGE_KEY_X2_LOT_LOCATIONS, STORAGE_KEY_X2_BAO_THANH_OUT_SIZES, STORAGE_KEY_XUONG2_BAO_THO, STORAGE_KEY_XUONG2_BAO_TINH, STORAGE_KEY_XUONG2_BULLIG, STORAGE_KEY_XUONG2_CAT_VAN, STORAGE_KEY_X2_CAT_VAN_RATE, STORAGE_KEY_XUONG2_BAO_VAN, STORAGE_KEY_XUONG2_HO_TRO, STORAGE_KEY_X2_BAO_VAN_RATE, STORAGE_KEY_XUONG2_BO_ONG, STORAGE_KEY_XUONG2_CHON_NAN, STORAGE_KEY_XUONG2_CUTS, STORAGE_KEY_XUONG2_BOLUONG, STORAGE_KEY_XUONG1_CAT_ONG, STORAGE_KEY_XUONG1_SAY_SINH, STORAGE_KEY_XUONG1_BOC, STORAGE_KEY_XUONG1_LOC_ONG, STORAGE_KEY_XUONG1_CAT_MAT, STORAGE_KEY_XUONG1_BO, STORAGE_KEY_XUONG1_PHOI_SAY, STORAGE_KEY_XUONG1_LOC_THANH, STORAGE_KEY_X1_BO_LENGTHS, STORAGE_KEY_X1_BO_WIDTHS, STORAGE_KEY_X1_RATES, STORAGE_KEY_X1_KHO_EXPORTS, STORAGE_KEY_X1_NAN_PLAN, state } from './state.js';
import { STORAGE_KEY_HR_WORKER_EVALUATIONS } from './state.js';
import { STORAGE_KEY_MECH_WORK_PLANS } from './state.js';
import { STORAGE_KEY_PRESS_INVENTORY_ADJUSTMENTS } from './state.js';
import { persistMonthlyDomain } from './monthly-domain.js';
import { reportStorageFailure } from './storage-diagnostics.js';
import { restoreMaterialRecords } from './storage.js';
import { mergeX1RecordsByTimestamp } from './record-merge.js';
import { captureAutoBackup, maybeWriteCloudBackup } from './autobackup.js';
import { hideTreLoading, showTreLoading } from './loading.js'; // LOADING nÃ´ng dÃ¢n cháº·t tre â€” 2 nÃºt mÃ¢y THá»¦ CÃ”NG (auto push ná»n KHÃ”NG hiá»‡n â€” badge Ä‘Ã£ bÃ¡o)
import { applySysSettings, mergeSysSettings, normalizeSysSettings } from './sys-settings.js';
import { applyTombstonesToRecordList, getDeletedMap, hasDeletedIds, mergeTombstones, saveDeletedIds, stripTombstonedPlanWeeks, untrackDeleted } from './tombstone.js';
import { showToast } from './utils.js';
import * as repo from './repo.js'; // KHO Dá»® LIá»†U Lá»šN THEO THÃNG (IndexedDB) â€” cache localStorage 1 thÃ¡ng

  // NhÃ£n danh sÃ¡ch tab Ä‘Æ°á»£c sá»­a (dÃ¹ng trong thÃ´ng bÃ¡o phÃ¢n quyá»n)
  function listEditableTabsLabel() {
    const tabs = getEditableTabs();
    if (tabs.length === 0) return 'khÃ´ng cÃ³ tab nÃ o';
    return tabs.map(id => getTabDef(id)?.short || id).join(', ');
  }


  // â”€â”€â”€ FIREBASE (ONLINE - Äá»’NG Bá»˜ MÃ‚Y) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Giá»¯ nguyÃªn cháº¿ Ä‘á»™ OFFLINE (localStorage). Khi cÃ³ káº¿t ná»‘i + SDK Firebase:
  //   - ÄÄƒng nháº­p báº±ng Firebase Auth (email)
  //   - PhÃ¢n quyá»n: admin / editor (sá»­a) / viewer (chá»‰ xem)
  //   - Äá»“ng bá»™ dá»¯ liá»‡u thá»i gian thá»±c qua Firestore
  let fbEnabled = false;
  let fbDb = null;
  let fbAuthLoaded = false;       // Ä‘Ã£ cÃ³ káº¿t quáº£ tráº¡ng thÃ¡i Ä‘Äƒng nháº­p
  let fbLastAuthUid = '';         // uid/email cá»§a láº§n Ä‘Äƒng nháº­p ÄÃƒ bÃ¡o toast (chá»‘ng láº·p khi refresh token)
  let fbDidLoadRemote = false;    // Ä‘Ã£ nháº­n dá»¯ liá»‡u tá»« Firestore Ã­t nháº¥t 1 láº§n
  let fbApplying = false;         // Ä‘ang Ã¡p dá»¥ng remote (trÃ¡nh láº·p vÃ´ háº¡n)
  let fbUnsubDoc = null;
  let fbInitialSyncPromise = null;
  let fbInitialSyncResolve = null;
  let fbInitialSyncSettled = false;
  let fbHasServerSnapshot = false;
  let fbPushTimer = null;
  let fbSeedCore = null; // core dá»¯ liá»‡u táº¡i láº§n Ä‘á»“ng bá»™ (Ä‘áº©y/Ã¡p mÃ¢y) gáº§n nháº¥t - nháº­n diá»‡n "chÆ°a cÃ³ thay Ä‘á»•i tháº­t"
  let fbRemoteDocExists = false;   // doc apps/main Ä‘Ã£ tá»“n táº¡i trÃªn mÃ¢y
  let fbRemoteHasData = false;     // doc trÃªn mÃ¢y cÃ³ dá»¯ liá»‡u thá»±c (khÃ¡c rá»—ng)
  let fbLastRemote = null;         // báº£n snapshot mÃ¢y gáº§n nháº¥t (nÃºt táº£i vá» + gá»™p khÃ©o trÆ°á»›c khi Ä‘áº©y)
  let fbDirty = false;             // cÃ³ thay Ä‘á»•i CHÆ¯A Ä‘Æ°á»£c Ä‘áº©y lÃªn mÃ¢y
  let fbChangeVersion = 0;
  const fbDeltaPulls = new Map();  // gá»™p cÃ¡c callback snapshot Ä‘á»“ng thá»i cÃ¹ng chá»¯ kÃ½ miá»n
  let fbSyncWarnAt = 0;            // thá»i Ä‘iá»ƒm láº§n cuá»‘i cáº£nh bÃ¡o khÃ´ng Ä‘á»“ng bá»™ Ä‘Æ°á»£c (chá»‘ng spam)
  let fbListenWarnAt = 0;          // thá»i Ä‘iá»ƒm láº§n cuá»‘i cáº£nh bÃ¡o lá»—i láº¯ng nghe mÃ¢y (chá»‘ng spam)

  // â”€â”€â”€ TRáº NG THÃI Äá»’NG Bá»˜ Cá»¤C Bá»˜ THEO MÃY (17/10/2026) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // LÆ°u: má»‘c Ä‘Ã£ Ä‘á»“ng bá»™ (rev), áº£nh chá»¥p "Ä‘Ã£ Ä‘á»“ng bá»™" tá»«ng báº£n ghi (base) Ä‘á»ƒ biáº¿t
  // báº£n ghi nÃ o CHÆ¯A lÃªn mÃ¢y (dirty), vÃ  sá»• XUNG Äá»˜T Ä‘á»ƒ Admin xem.
  // THUáº¦N Cá»¤C Bá»˜: KHÃ”NG Ä‘áº©y mÃ¢y, KHÃ”NG vÃ o auto backup, KHÃ”NG vÃ o history
  // (giá»‘ng tiá»n lá»‡ bamboo_tracker_pv_chart_mode_v1 / bamboo_tracker_capacity_ui_v1).
  const SYNC_STATE_KEY = 'bamboo_tracker_sync_state_v1';
  const SYNC_DEVICE_KEY = 'bamboo_tracker_device_id_v1';
  // Giá»›i háº¡n sá»• xung Ä‘á»™t: 12/11/2026 giáº£m 100 â†’ 60 vÃ  báº£n xem trÆ°á»›c JSON
  // 4000 â†’ 1500 kÃ½ tá»±. TrÆ°á»›c Ä‘Ã¢y sá»• cÃ³ thá»ƒ phÃ¬nh tá»›i ~700KB (60 dÃ²ng Ã— 2 báº£n Ã—
  // 4000 kÃ½ tá»±) Náº°M CHUNG key vá»›i dá»¯ liá»‡u tá»‘i háº£o `base`; khi localStorage cáº­n
  // Ä‘áº§y thÃ¬ saveSyncState() tháº¥t báº¡i Ã‚M THÄ‚M â†’ base khÃ´ng lÆ°u Ä‘Æ°á»£c â†’ má»—i láº§n má»Ÿ
  // trang dirtyDomains() coi Má»ŒI báº£n ghi lÃ  "chÆ°a Ä‘áº©y" â†’ ghi láº¡i hÃ ng loáº¡t xung
  // Ä‘á»™t (Ä‘Ãºng lá»—i "99 báº£n má»—i láº§n táº£i láº¡i, xÃ³a rá»“i váº«n vá»").
  const SYNC_CONFLICT_LIMIT = 60;
  const SYNC_PREVIEW_LIMIT = 1500;
  const SYNC_MIN_GAP_MS = 15000;       // khÃ´ng gá»i syncNow dÃ y hÆ¡n 15 giÃ¢y/láº§n
  let fbSyncState = null;   // { lastRev, lastSyncedAt, base: {miá»n: {id: bÄƒm}}, conflicts: [] }
  let fbPendingPull = false; // cÃ³ snapshot mÃ¢y Ä‘áº¿n trong lÃºc Ä‘ang ghi â†’ pháº£i pull láº¡i sau
  let fbSyncWired = false;   // Ä‘Ã£ gáº¯n listener focus/visibility/online chÆ°a
  let fbLastSyncTryAt = 0;   // láº§n cuá»‘i gá»i syncNow (chá»‘ng gá»i dá»“n)
  let fbLastSyncOkAt = 0;    // láº§n cuá»‘i Ä‘á»“ng bá»™ THÃ€NH CÃ”NG (hiá»‡n trÃªn badge)
  let fbSyncing = false;     // Ä‘ang cháº¡y syncNow

  // â”€â”€â”€ Cháº©n Ä‘oÃ¡n lá»—i quyá»n (permission-denied) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function isPermDeniedErr(e) {
    const code = String((e && e.code) || '');
    const msg = String((e && e.message) || '');
    return code.indexOf('permission-denied') !== -1 || /insufficient permissions|permission/i.test(msg);
  }
  function fbOwnerHint() {
    const cfg = window.FIREBASE_CONFIG || {};
    let authInfo = 'CHÆ¯A xÃ¡c thá»±c Firebase Auth';
    try {
      const au = (window.firebase && window.firebase.auth) ? window.firebase.auth().currentUser : null;
      if (au) authInfo = 'Ä‘Ã£ auth: ' + (au.email || au.uid);
    } catch (e) {}
    return 'Project: ' + (cfg.projectId || '?') + ' | ' + authInfo
      + ' | Email Ä‘Ã£ Ä‘Äƒng nháº­p app: ' + ((state.currentUser && state.currentUser.email) || '?');
  }

  // Cháº©n Ä‘oÃ¡n sÃ¢u khi bá»‹ permission-denied: Ä‘á»c doc roles tháº­t trÃªn mÃ¢y,
  // Ä‘á»‘i chiáº¿u email, vÃ  náº¿u lÃ  owner thÃ¬ Tá»° THÃŠM mÃ¬nh vÃ o adminEmails rá»“i Ä‘áº©y láº¡i.
  // PhÃ©p thá»­ phÃ¢n biá»‡t: náº¿u cáº£ bÆ°á»›c thÃªm quyá»n cÅ©ng bá»‹ cháº·n -> Firebase Ä‘ang cháº¡y RULES CÅ¨.
  let fbDiagRunning = false;
  async function deepPermissionDiagnosis() {
    if (fbDiagRunning || !fbDb) return;
    fbDiagRunning = true;
    try {
      const email = ((state.currentUser && state.currentUser.email) || '').trim().toLowerCase();
      let d = null;
      try {
        const snap = await fbDb.collection(FB_SETTINGS_COLL).doc(FB_ROLES_DOC).get();
        d = snap.exists ? (snap.data() || {}) : null;
      } catch (e) {
        showToast('CHáº¨N ÄOÃN: khÃ´ng Ä‘á»c Ä‘Æ°á»£c settings/roles (' + (e.code || e.message) + ') â†’ rules khÃ´ng cho ngÆ°á»i Ä‘Äƒng nháº­p Ä‘á»c. Publish láº¡i file firestore.rules.', 'error');
        return;
      }
      if (!d) {
        showToast('CHáº¨N ÄOÃN: settings/roles chÆ°a tá»“n táº¡i trÃªn mÃ¢y. ÄÄƒng xuáº¥t â†’ Ä‘Äƒng nháº­p láº¡i Ä‘á»ƒ app tá»± táº¡o quyá»n Admin cho báº¡n.', 'warning');
        return;
      }
      const ad = (d.adminEmails || []).map(s => String(s).trim().toLowerCase());
      const ed = (d.editorEmails || []).map(s => String(s).trim().toLowerCase());
      const inA = ad.indexOf(email) !== -1, inE = ed.indexOf(email) !== -1;
      const cfgOwner = String((window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.ownerEmail) || '').trim().toLowerCase();
      if (inA || inE) {
        showToast('CHáº¨N ÄOÃN: email ÄÃƒ náº±m trong roles (admin=' + inA + ', editor=' + inE + ') mÃ  ghi váº«n bá»‹ cháº·n â†’ Firebase Ä‘ang cháº¡y RULES CÅ¨. Má»Ÿ Console â†’ Firestore â†’ Rules â†’ dÃ¡n báº£n trong file firestore.rules â†’ Publish.', 'error');
        return;
      }
      if (cfgOwner && email === cfgOwner) {
        // Owner bá»‹ thiáº¿u trong roles -> tá»± thÃªm rá»“i Ä‘áº©y láº¡i dá»¯ liá»‡u
        try {
          await fbDb.collection(FB_SETTINGS_COLL).doc(FB_ROLES_DOC).set({
            adminEmails: ad.concat([email]),
            editorEmails: ed,
            viewerEmails: d.viewerEmails || []
          });
        } catch (e2) {
          showToast('CHáº¨N ÄOÃN: owner tá»± thÃªm quyá»n cÅ©ng bá»‹ cháº·n (' + (e2.code || e2.message) + ') â†’ cháº¯c cháº¯n Ä‘ang cháº¡y RULES CÅ¨. Publish láº¡i file firestore.rules rá»“i báº¥m Äá»“ng Bá»™ láº§n ná»¯a.', 'error');
          return;
        }
        try {
          await writeCloudSnapshot();
          fbDirty = false;
          showToast('ÄÃƒ Tá»° Cá»¨U Há»˜: thÃªm ' + email + ' vÃ o adminEmails trÃªn mÃ¢y vÃ  Ä‘áº©y dá»¯ liá»‡u thÃ nh cÃ´ng!', 'success');
        } catch (e3) {
          showToast('ÄÃ£ thÃªm quyá»n nhÆ°ng Ä‘áº©y dá»¯ liá»‡u váº«n lá»—i (' + (e3.code || e3.message) + '). Báº¥m Äá»“ng Bá»™ láº§n ná»¯a.', 'warning');
        }
        return;
      }
      showToast('CHáº¨N ÄOÃN: ' + email + ' CHÆ¯A cÃ³ trong roles (admin: ' + ad.length + ', editor: ' + ed.length + ' má»¥c). Nhá» Quáº£n Trá»‹ thÃªm email nÃ y vÃ o adminEmails/editorEmails.', 'error');
    } finally {
      fbDiagRunning = false;
    }
  }

  const FB_COLL = 'apps';
  const FB_DOC = 'main';
  const FB_SETTINGS_COLL = 'settings';
  const FB_ROLES_DOC = 'roles';
  const FB_SHARDS_COLL = 'shards';
  // â”€â”€â”€ GIá»šI Háº N KÃCH THÆ¯á»šC DOC (nguyÃªn nhÃ¢n lá»—i "exceeds the maximum allowed
  // size of 1,048,576 bytes") â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Firestore giá»›i háº¡n Má»–I document 1 MiB. TrÆ°á»›c Ä‘Ã¢y toÃ n bá»™ dá»¯ liá»‡u náº±m trong
  // 1 doc apps/main â†’ khi vÆ°á»£t má»©c, Má»ŒI láº§n Ä‘áº©y lÃªn mÃ¢y Ä‘á»u lá»—i vÄ©nh viá»…n.
  // Giáº£i phÃ¡p 2 lá»›p:
  //   1) NÃ‰N GZIP (CompressionStream cÃ³ sáºµn cá»§a trÃ¬nh duyá»‡t) báº£n JSON trÆ°á»›c khi
  //      Ä‘áº©y â€” JSON láº·p khÃ³a ráº¥t nhiá»u nÃªn thÆ°á»ng giáº£m ~85-90% dung lÆ°á»£ng.
  //   2) Náº¿u nÃ©n rá»“i váº«n vÆ°á»£t má»©c cho phÃ©p â†’ CHIA NHá»Ž (shard) thÃ nh nhiá»u doc
  //      con apps/main/shards/0..N-1; doc apps/main chá»‰ cÃ²n lÃ  "má»¥c lá»¥c".
  // Äá»‹nh dáº¡ng doc apps/main trÃªn mÃ¢y (trÆ°á»ng __fmt bÃ¡o hiá»‡u):
  //   - KHÃ”NG cÃ³ __fmt        : JSON trÆ¡n nguyÃªn váº¹n (Ä‘á»‹nh dáº¡ng cÅ©, â‰¤ ~800KB)
  //   - __fmt 'gzip'          : { payload: base64(gzip(json)) }  â€” 1 doc duy nháº¥t
  //   - __fmt 'shard-gzip'    : { shards: N, epoch } + shards/i = { part, idx, epoch, ts }
  //   - __fmt 'shard-plain'   : nhÆ° trÃªn nhÆ°ng máº£nh lÃ  JSON trÆ¡n (trÃ¬nh duyá»‡t cÅ©)
  const CLOUD_PLAIN_LIMIT = 800 * 1024;      // JSON trÆ¡n â‰¤ 800KB â†’ giá»¯ Ä‘á»‹nh dáº¡ng cÅ© (tÆ°Æ¡ng thÃ­ch 100%)
  const CLOUD_GZIP_LIMIT = 900 * 1024;       // base64 lÃ  ASCII: byte = kÃ½ tá»± â†’ â‰¤ 900KB trong 1 doc
  const CLOUD_SHARD_PART_GZIP = 700 * 1024;  // má»—i máº£nh gzip-base64 â‰¤ 700KB (giá»›i háº¡n 1MiB/doc, chá»«a biÃªn)
  const CLOUD_SHARD_PART_PLAIN = 250000;     // máº£nh JSON trÆ¡n: kÃ½ tá»± cÃ³ thá»ƒ tá»‘n 3 bytes UTF-8 â†’ biÃªn ~750KB
  let fbRemoteSeq = 0;             // chá»‘ng "Ä‘ua": chá»‰ Ã¡p dá»¥ng báº£n láº¯p rÃ¡p mÃ¢y Má»šI NHáº¤T
  let fbReadWarnAt = 0;            // chá»‘ng spam cáº£nh bÃ¡o lá»—i Ä‘á»c/láº¯p rÃ¡p mÃ¢y
  let fbWriteChain = Promise.resolve(); // xÃ¢u Ä‘á»£i ghi: trÃ¡nh 2 láº§n Ä‘áº©y cÃ¹ng lÃºc trá»™n máº£nh shard cá»§a nhau
  let fbShardCleanupCount = -1;    // sá»‘ máº£nh Ä‘Ã£ dá»n láº§n trÆ°á»›c (-1: chÆ°a dá»n láº§n nÃ o)

  // â”€â”€ Tiá»‡n Ã­ch byte / nÃ©n gzip (khÃ´ng cáº§n thÆ° viá»‡n ngoÃ i) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function utf8Bytes(str) {
    try { return new TextEncoder().encode(str).length; } catch (e) { return str.length; }
  }
  function isGzipSupported() {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  }
  function bytesToBase64(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  }
  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function gzipStringToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return bytesToBase64(new Uint8Array(buf));
  }
  async function gunzipBase64ToString(b64) {
    const stream = new Blob([base64ToBytes(b64)]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new TextDecoder('utf-8').decode(new Uint8Array(buf));
  }
  // Chia chuá»—i theo Sá» KÃ Tá»° (an toÃ n tuyá»‡t Ä‘á»‘i: ghÃ©p Ä‘Ãºng thá»© tá»± â†’ khÃ´i phá»¥c nguyÃªn váº¹n)
  function chunkString(str, size) {
    const parts = [];
    for (let i = 0; i < str.length; i += size) parts.push(str.slice(i, i + size));
    return parts.length ? parts : [''];
  }
  function cloudDocRef() { return fbDb.collection(FB_COLL).doc(FB_DOC); }
  function shardColRef() { return cloudDocRef().collection(FB_SHARDS_COLL); }

  // â”€â”€â”€ CHá»® KÃ MIá»€N (__dh) â€” Tá»I Æ¯U Tá»C Äá»˜ Äá»’NG Bá»˜ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Má»—i máº£ng/object dá»¯ liá»‡u (batches, pressRecords, hrAssignmentsâ€¦) = 1 "miá»n".
  // Doc mÃ¢y Ä‘Ã­nh kÃ¨m __dh = { <miá»n>: <bÄƒm ná»™i dung> }. MÃ¡y nháº­n so __dh vá»›i bÄƒm
  // cá»¥c bá»™: GIá»NG NHAU â†’ dá»¯ liá»‡u y há»‡t â†’ THOÃT NGAY (khá»i giáº£i nÃ©n + so 835KB +
  // gá»™p) â€” Ä‘Ã¢y lÃ  nguyÃªn nhÃ¢n chÃ­nh gÃ¢y lag khi online, nháº¥t lÃ  "echo" báº£n mÃ¬nh
  // vá»«a Ä‘áº©y. KHÃC â†’ cháº¡y Ä‘Æ°á»ng Ä‘áº§y Ä‘á»§ nhÆ° trÆ°á»›c (tÆ°Æ¡ng thÃ­ch 100%).
  // Bá» qua cÃ¡c khÃ³a META (thá»i gian/ngÆ°á»i Ä‘áº©y) vÃ¬ chÃºng Ä‘á»•i má»—i láº§n Ä‘áº©y.
  const DELTA_META_KEYS = { updatedBy: 1, updatedAt: 1, __dh: 1, __fmt: 1 };
  // BÄƒm nhanh 64-bit (2 thanh ghi 32-bit) + Ä‘á»™ dÃ i chuá»—i â†’ va cháº¡m gáº§n nhÆ° báº±ng 0
  function hashStr(s) {
    let h1 = 0x811c9dc5, h2 = 0x27d4eb2f;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
      h2 = (h2 ^ (h2 >>> 13)) >>> 0;
    }
    return h1.toString(36) + '.' + h2.toString(36) + '.' + s.length.toString(36);
  }
  // Báº£n Ä‘á»“ bÄƒm tá»«ng miá»n cá»§a má»™t object snapshot (bá» khÃ³a meta)
  function domainHashes(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const k of Object.keys(obj)) {
      if (DELTA_META_KEYS[k]) continue;
      try { out[k] = hashStr(JSON.stringify(obj[k])); } catch (e) { out[k] = '!'; }
    }
    return out;
  }
  // 2 báº£n Ä‘á»“ bÄƒm cÃ³ giá»‘ng há»‡t nhau khÃ´ng (cÃ¹ng táº­p khÃ³a + cÃ¹ng giÃ¡ trá»‹)
  function sameHashes(a, b) {
    if (!a || !b) return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    for (let i = 0; i < ka.length; i++) if (a[ka[i]] !== b[ka[i]]) return false;
    return true;
  }
  let fbLocalHashes = null;          // bÄƒm miá»n cá»¥c bá»™ (cache) â€” null = cáº§n tÃ­nh láº¡i
  let fbPushedDomainHashes = null;   // bÄƒm cá»§a láº§n Äáº¨Y gáº§n nháº¥t (nháº­n diá»‡n echo cá»§a chÃ­nh mÃ¬nh)
  let fbRemoteDomainHashes = null;   // bÄƒm miá»n theo Má»¤C Lá»¤C mÃ¢y gáº§n nháº¥t (Ä‘á»ƒ biáº¿t miá»n nÃ o cáº§n ghi)
  function localHashesNow(force) {
    if (fbLocalHashes && !force) return fbLocalHashes;
    try { fbLocalHashes = domainHashes(collectCloudPayload()); }
    catch (e) { return {}; }
    return fbLocalHashes;
  }

  // â”€â”€â”€ GIAI ÄOáº N 2: TÃCH DOC THEO Tá»ªNG MIá»€N + Má»¤C Lá»¤C (delta) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // MÃ¢y lÆ°u: doc Má»¤C Lá»¤C `apps/main` = { __fmt:'delta-v1', __dh, deletedIds, ... }
  // + má»—i miá»n 1 doc `apps/main/d/<miá»n>` = { h, data } (hoáº·c { h, enc:'gzip', payload }).
  // Äáº¨Y: chá»‰ ghi doc cá»§a miá»n Äá»”I. NHáº¬N: chá»‰ táº£i doc miá»n Äá»”I (mÃ¡y khÃ¡c nhanh hÆ¡n).
  // Miá»n quÃ¡ lá»›n cho 1 doc â†’ rÆ¡i vá» Ä‘á»‹nh dáº¡ng 1-doc cÅ© (váº«n kÃ¨m __dh). Rules
  // `apps/{doc}/{document=**}` Ä‘Ã£ phá»§ sáºµn subcollection 'd' â€” khÃ´ng cáº§n sá»­a rules.
  const FB_DOMAIN_COLL = 'd';
  const CLOUD_DOMAIN_PLAIN_LIMIT = 600 * 1024;  // â‰¤ 600KB â†’ lÆ°u tháº³ng { h, data }
  const CLOUD_DOMAIN_GZIP_LIMIT = 880 * 1024;   // gzip-base64 â‰¤ 880KB â†’ 1 doc miá»n
  let fbRemoteIsDelta = false;      // cloud hiá»‡n á»Ÿ Ä‘á»‹nh dáº¡ng delta-v1?
  let fbOversizeDomains = {};       // miá»n tá»«ng quÃ¡ lá»›n cho 1 doc (â†’ dÃ¹ng Ä‘á»‹nh dáº¡ng cÅ©)
  function DomainTooBigError(k) {
    const e = new Error('Miá»n quÃ¡ lá»›n cho 1 doc: ' + k);
    e.domainTooBig = true;
    return e;
  }
  function domainDocRef(k) { return cloudDocRef().collection(FB_DOMAIN_COLL).doc(k); }
  // Ghi 1 miá»n lÃªn doc riÃªng. NÃ©m DomainTooBigError náº¿u vÆ°á»£t giá»›i háº¡n 1 doc.
  async function writeDomainDoc(k, h, val) {
    const ref = domainDocRef(k);
    const value = (val === undefined) ? null : val;
    const raw = JSON.stringify(value);
    const rawSize = utf8Bytes(raw);
    if (rawSize <= CLOUD_DOMAIN_PLAIN_LIMIT) {
      await ref.set({ h, data: value });
      return { size: rawSize };
    }
    if (!isGzipSupported()) { fbOversizeDomains[k] = true; throw DomainTooBigError(k); }
    const b64 = await gzipStringToBase64(raw);
    if (b64.length > CLOUD_DOMAIN_GZIP_LIMIT) { fbOversizeDomains[k] = true; throw DomainTooBigError(k); }
    await ref.set({ h, enc: 'gzip', payload: b64 });
    return { size: b64.length };
  }
  // Äá»c 1 miá»n tá»« doc riÃªng (undefined = khÃ´ng cÃ³ / khÃ´ng Ä‘á»c Ä‘Æ°á»£c)
  async function readDomainDoc(k) {
    const d = await domainDocRef(k).get();
    if (!d || !d.exists) return undefined;
    const dd = d.data() || {};
    if (dd.enc === 'gzip') return JSON.parse(await gunzipBase64ToString(dd.payload || ''));
    return ('data' in dd) ? dd.data : undefined;
  }
  // Äá»c TOÃ€N Bá»˜ dá»¯ liá»‡u mÃ¢y thÃ nh 1 object Ä‘áº§y Ä‘á»§ (nÃºt "Táº£i Tá»« MÃ¢y Vá»" + gá»™p trÆ°á»›c khi Ä‘áº©y)
  async function readFullCloudObject() {
    if (!fbDb) return null;
    const d = await cloudDocRef().get();
    if (!d.exists) { fbRemoteDocExists = false; return null; }
    fbRemoteDocExists = true;
    const meta = d.data() || {};
    if (meta.__fmt === 'delta-v1') {
      const dh = meta.__dh || {};
      const out = { deletedIds: meta.deletedIds || {} };
      const keys = Object.keys(dh).filter(k => k !== 'deletedIds');
      const vals = await Promise.all(keys.map(k => readDomainDoc(k).catch(() => undefined)));
      // Lá»–I ÄÃƒ Sá»¬A (07/10/2026): TRÆ¯á»šC ÄÃ‚Y miá»n nÃ o Ä‘á»c lá»—i/tá»“n táº¡i trong má»¥c lá»¥c
      // mÃ  doc bá»‹ máº¥t Ä‘á»u bá»‹ Bá»Ž QUA IM Láº¶NG â†’ nÃºt "Táº£i Tá»« MÃ¢y Vá» MÃ¡y" váº«n bÃ¡o
      // "thÃ nh cÃ´ng" nhÆ°ng mÃ¡y giá»¯ dá»¯ liá»‡u CÅ¨ (nguyÃªn nhÃ¢n "táº£i vá» váº«n khÃ¡c sá»‘ liá»‡u").
      // Nay thu tháº­p miá»n thiáº¿u vÃ  NÃ‰N Lá»–I lÃªn ngÆ°á»i dÃ¹ng (nÃºt táº£i vá» báº¯t lá»—i â†’
      // toast rÃµ rÃ ng thay vÃ¬ khen thÃ nh cÃ´ng).
      const missing = [];
      keys.forEach((k, i) => {
        if (vals[i] !== undefined) out[k] = vals[i];
        else missing.push(k);
      });
      // LÃ m má»›i CHá»® KÃ MIá»€N tá»« má»¥c lá»¥c Vá»ªA Äá»ŒC â€” TRÆ¯á»šC khi nÃ©m lá»—i, vÃ  LOáº I cÃ¡c
      // miá»n thiáº¿u khá»i cache: láº§n Ä‘áº©y sau tháº¥y remoteH[k] khÃ¡c â†’ Tá»° GHI Láº I doc
      // miá»n bá»‹ máº¥t (tá»± chá»¯a lÃ nh). Cache cÅ© chá»‰ do listener cáº­p nháº­t; náº¿u listener
      // bá»‹ sÃ³t (máº¡ng cháº­p chá»n / vá»«a reconnect) láº§n Ä‘áº©y so nháº§m â†’ Bá»Ž GHI doc miá»n
      // â†’ má»¥c lá»¥c nÃ³i "Ä‘Ã£ Ä‘Ãºng" trong khi doc mÃ¢y tháº­t váº«n cÅ© â†’ mÃ¡y khÃ¡c táº£i vá»
      // váº«n khÃ¡c sá»‘ liá»‡u.
      fbRemoteIsDelta = true;
      fbRemoteDomainHashes = missing.length
        ? Object.assign({}, dh, missing.reduce((o, k) => { o[k] = null; return o; }, {}))
        : dh;
      if (missing.length) {
        const e = new Error('Ä‘á»c thiáº¿u ' + missing.length + ' miá»n dá»¯ liá»‡u trÃªn mÃ¢y ('
          + missing.slice(0, 5).join(', ') + (missing.length > 5 ? 'â€¦' : '') + ') â€” báº¥m thá»­ láº¡i');
        e.missingDomains = missing;
        throw e;
      }
      if (meta.updatedBy) out.updatedBy = meta.updatedBy;
      if (meta.updatedAt) out.updatedAt = meta.updatedAt;
      if (typeof meta.rev === 'number') out.rev = meta.rev;
      return out;
    }
    const full = await assembleRemoteObject(meta);
    // Äá»‹nh dáº¡ng 1-doc cÅ©: cÅ©ng lÃ m má»›i chá»¯ kÃ½ tá»« meta vá»«a Ä‘á»c (meta cÃ³ __dh)
    fbRemoteIsDelta = false;
    fbRemoteDomainHashes = meta.__dh || null;
    return full;
  }

  // Dá»n máº£nh shard cÅ© khÃ´ng cÃ²n má»¥c lá»¥c dÃ¹ng (best-effort, khÃ´ng cháº·n Ä‘áº©y dá»¯ liá»‡u).
  // Chá»‰ xÃ³a máº£nh "giÃ " (>5 phÃºt) Ä‘á»ƒ khÃ´ng Ä‘á»¥ng máº£nh mÃ¡y khÃ¡c Vá»ªA ghi; máº£nh má»›i
  // thá»«a sáº½ Ä‘Æ°á»£c dá»n trong cÃ¡c láº§n Ä‘áº©y sau.
  function cleanupStaleShards(keepCount, epoch) {
    if (fbShardCleanupCount === keepCount || !fbDb) return;
    fbShardCleanupCount = keepCount;
    const hotBefore = Date.now() - 5 * 60 * 1000;
    shardColRef().where('idx', '>=', keepCount).get().then((qs) => {
      const dels = [];
      qs.forEach((d) => {
        const dd = d.data() || {};
        const ts = Number(dd.ts) || 0;
        if (ts && ts >= hotBefore) return;   // máº£nh vá»«a ghi (mÃ¡y khÃ¡c/Ä‘ua) â†’ Ä‘á»ƒ láº§n dá»n sau
        if (dd.epoch === epoch) return;      // máº£nh cá»§a má»¥c lá»¥c hiá»‡n táº¡i thÃ¬ tuyá»‡t Ä‘á»‘i khÃ´ng Ä‘á»¥ng
        dels.push(d.ref.delete());
      });
      return Promise.all(dels);
    }).catch(() => { fbShardCleanupCount = -1; });
  }

  // â”€â”€â”€ TÆ¯á»œNG LÆ¯A Äá»ŠNH Má»¨C KHI Äáº¨Y (CHá»ˆ ADMIN GHI Äá»ŠNH Má»¨C LÃŠN MÃ‚Y) â”€â”€â”€â”€â”€
  // MÃ¡y khÃ¡c cÃ³ thá»ƒ cÃ²n Sá» Äá»ŠNH Má»¨C CÅ¨ trong localStorage; náº¿u cá»© Ä‘áº©y tháº¿ nÃ o
  // thÃ¬ chÃºng sáº½ Ä‘Ã¨ sá»‘ cá»§a admin. TrÆ°á»›c khi ghi, thay cÃ¡c miá»n Ä‘á»‹nh má»©c trong
  // payload báº±ng báº£n ÄANG CÃ“ trÃªn mÃ¢y (Ä‘á»c trá»±c tiáº¿p) â†’ mÃ¡y khÃ´ng cÃ³ quyá»n
  // sá»­a Ä‘á»‹nh má»©c khÃ´ng bao giá» lÃ m Ä‘á»•i miá»n nÃ y.
  //   Â· mÃ¢y Ä‘ang á»Ÿ delta â†’ Ä‘á»c doc tá»«ng miá»n (chá»‰ miá»n khÃ¡c bÄƒm cá»¥c bá»™)
  //   Â· mÃ¢y Ä‘ang á»Ÿ 1-doc cÅ© â†’ láº¥y fbLastRemote (Ä‘Ã£ Ä‘á»c lÃºc vÃ o trang)
  //   Â· mÃ¢y trá»‘ng â†’ bá» háº³n miá»n Ä‘á»‹nh má»©c (khÃ´ng seed mÃ¢y báº±ng sá»‘ cÅ©)
  // Lá»—i máº¡ng khi Ä‘á»c â†’ NÃ‰N RA (láº§n Ä‘áº©y sau thá»­ láº¡i) thay vÃ¬ ghi má»¥c lá»¥c sai.
  // Tráº£ vá» { snap, hashes } â€” hashes = bÄƒm báº£n mÃ¢y cá»§a cÃ¡c miá»n Ä‘Ã£ thay Ä‘á»ƒ
  // gáº¯n vÃ o má»¥c lá»¥c __dh (má»¥c lá»¥c pháº£i nÃ³i ÄÃšNG dá»¯ liá»‡u tháº­t trÃªn mÃ¢y).
  async function shieldRateDomainsForPush(snap) {
    const out = Object.assign({}, snap);
    const hashes = {};
    const need = [];
    for (const k of RATE_DOMAINS) {
      if (!(k in out)) continue;
      // mÃ¢y Ä‘Ã£ cÃ³ Ä‘Ãºng báº£n nÃ y (theo bÄƒm má»¥c lá»¥c gáº§n nháº¥t) â†’ khÃ´ng cáº§n Ä‘á»¥ng
      if (fbRemoteDomainHashes && fbRemoteDomainHashes[k] === hashStr(JSON.stringify(out[k]))) continue;
      need.push(k);
    }
    if (!need.length) return { snap: out, hashes, shielded: 0 };
    if (fbRemoteIsDelta) {
      // Äá»c doc tá»«ng miá»n (undefined = mÃ¢y chÆ°a cÃ³ â†’ bá» khá»i payload)
      const vals = await Promise.all(need.map(k => readDomainDoc(k)));
      need.forEach((k, i) => {
        if (vals[i] !== undefined) {
          out[k] = vals[i];
          hashes[k] = hashStr(JSON.stringify(vals[i]));
        } else delete out[k];
      });
      return { snap: out, hashes, shielded: need.length };
    }
    // Äá»ŠNH Dáº NG 1-DOC CÅ¨
    if (!fbRemoteDocExists) { need.forEach(k => delete out[k]); return { snap: out, hashes, shielded: need.length }; } // mÃ¢y trá»‘ng
    // Lá»—i Ä‘á»c â†’ Ã‰N LÃŠN lÃ m láº§n Ä‘áº©y tháº¥t báº¡i cÃ³ thÃ´ng bÃ¡o (khÃ´ng nuá»‘t im láº·ng):
    // tuyá»‡t Ä‘á»‘i khÃ´ng ghi má»¥c lá»¥c sai â€” Ä‘á»c thiáº¿u miá»n thÃ¬ readFullCloudObject
    // cÅ©ng Ä‘Ã£ tá»± nÃ©m lá»—i trÆ°á»›c Ä‘Ã³.
    const full = fbLastRemote || await readFullCloudObject();
    if (!full) { need.forEach(k => delete out[k]); return { snap: out, hashes, shielded: need.length }; } // chÆ°a Ä‘á»c Ä‘Æ°á»£c â†’ bá» miá»n Ä‘á»‹nh má»©c khá»i láº§n Ä‘áº©y nÃ y
    need.forEach((k) => {
      if (full[k] !== undefined) {
        out[k] = full[k];
        hashes[k] = hashStr(JSON.stringify(full[k]));
      } else delete out[k];
    });
    return { snap: out, hashes, shielded: need.length };
  }

  // Äáº¨Y dá»¯ liá»‡u lÃªn mÃ¢y (tá»± chá»n Ä‘á»‹nh dáº¡ng: trÆ¡n / gzip / shard). Tráº£ vá» { mode, ... }.
  // Khi shard: ghi cÃ¡c Máº¢NH trÆ°á»›c (epoch má»›i) â†’ má»¥c lá»¥c apps/main SAU CÃ™NG. Náº¿u
  // ghi dá»Ÿ giá»¯a chá»«ng, má»¥c lá»¥c váº«n trá» dá»¯ liá»‡u cÅ© nguyÃªn váº¹n â†’ khÃ´ng máº¥t dá»¯ liá»‡u mÃ¢y.
  function writeCloudSnapshot() {
    const run = () => doWriteCloudSnapshot();
    const p = fbWriteChain.then(run, run);
    fbWriteChain = p.catch(() => {});
    return p;
  }
  async function doWriteCloudSnapshot() {
    let snap = collectCloudPayload(); // Äáº¨Y báº£n Gá»  áº£nh base64 (674KB thumb á»Ÿ láº¡i mÃ¡y)
    let shieldedHashes = null;
    let shieldedCount = 0;
    if (!canEditRate()) { // khÃ´ng cÃ³ quyá»n sá»­a Ä‘á»‹nh má»©c â†’ khÃ´ng Ä‘Æ°á»£c ghi miá»n Ä‘á»‹nh má»©c
      const r = await shieldRateDomainsForPush(snap);
      snap = r.snap;
      shieldedCount = r.shielded || 0;
      if (Object.keys(r.hashes).length) shieldedHashes = r.hashes;
    }
    const dh = domainHashes(snap);
    if (shieldedHashes) Object.assign(dh, shieldedHashes); // má»¥c lá»¥c nÃ³i Ä‘Ãºng báº£n mÃ¢y Ä‘ang cÃ³
    const done = (res) => {
      // MÃ¡y bá»‹ "che" Ä‘á»‹nh má»©c: bÄƒm cá»¥c bá»™ pháº£i tÃ­nh láº¡i tá»« dá»¯ liá»‡u THáº¬T cá»§a mÃ¡y
      // (miá»n trong dh lÃ  bÄƒm MÃ‚Y) â€” náº¿u khÃ´ng láº§n so sÃ¡nh sau sáº½ so nháº§m.
      if (shieldedHashes) fbLocalHashes = null;
      if (res && shieldedCount) res.shielded = shieldedCount; // bÃ¡o sá»‘ miá»n bá»‹ bá» qua cho toast
      return res;
    };
    // Náº¿u tá»«ng cÃ³ miá»n quÃ¡ lá»›n cho 1 doc: chá»‰ thá»­ delta khi miá»n Ä‘Ã³ Ä‘Ã£ nhá» láº¡i
    const stillOversize = Object.keys(fbOversizeDomains).some((k) => {
      if (!fbOversizeDomains[k]) return false;
      const raw = utf8Bytes(JSON.stringify(snap[k] === undefined ? null : snap[k]));
      if (raw <= CLOUD_DOMAIN_PLAIN_LIMIT) { delete fbOversizeDomains[k]; return false; }
      return true;
    });
    if (stillOversize) return done(await writeLegacySnapshot(snap, dh));
    // Æ¯U TIÃŠN 1 (17/10/2026): GHI Báº°NG TRANSACTION â€” chá»‰ gá»™p báº£n ghi ÄÃƒ Äá»”I vÃ o
    // báº£n mÃ¢y HIá»†N Táº I, tÄƒng `rev`. ÄÃ¢y lÃ  lá»›p chá»‘ng "dá»¯ liá»‡u cÅ© Ä‘Ã¨ dá»¯ liá»‡u Ä‘Ãºng":
    // mÃ¡y Ä‘ang cÅ© mÃ  lÆ°u má»™t thay Ä‘á»•i KHÃ”NG cÃ²n ghi Ä‘Ã¨ cáº£ miá»n báº±ng áº£nh chá»¥p cÅ©.
    try {
      const txRes = await pushDirtyViaTransaction(snap, dh);
      if (txRes) return done(txRes);
    } catch (e) {
      if (e && e.domainTooBig) return done(await writeLegacySnapshot(snap, dh));
      console.warn('[FB] Ghi transaction lá»—i â†’ dÃ¹ng Ä‘Æ°á»ng ghi cÅ© (váº«n chá»‰ ghi miá»n Ä‘á»•i)', e);
    }
    // Æ¯U TIÃŠN 2: Äá»ŠNH Dáº NG DELTA (giai Ä‘oáº¡n 2) â€” chá»‰ ghi doc cá»§a miá»n Äá»”I
    try {
      return done(await writeDeltaSnapshot(snap, dh));
    } catch (e) {
      if (!e || !e.domainTooBig) throw e;
      return done(await writeLegacySnapshot(snap, dh)); // cÃ³ miá»n quÃ¡ lá»›n â†’ dÃ¹ng Ä‘á»‹nh dáº¡ng cÅ©
    }
  }

  // â”€â”€â”€ Há»¢P Dáº¤U Váº¾T XOÃ (tombstone) â€” Sá»¬A Lá»–I 18/10/2026 â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // TrÆ°á»›c Ä‘Ã¢y Ä‘Æ°á»ng Äáº¨Y ghi `deletedIds: snap.deletedIds` (CHá»ˆ báº£n Ä‘á»“ cá»§a MÃY
  // NÃ€Y) Ä‘Ã¨ lÃªn má»¥c lá»¥c mÃ¢y â‡’ xoÃ¡ máº¥t dáº¥u váº¿t xoÃ¡ do mÃ¡y khÃ¡c vá»«a Ä‘áº©y â‡’ báº£n ghi
  // Ä‘Ã£ xoÃ¡ "sá»‘ng láº¡i" á»Ÿ mÃ¡y khÃ¡c vÃ  hai mÃ¡y lá»‡ch VÄ¨NH VIá»„N (VD 25 vs 24 lÆ°á»£t).
  // Nay: Há»¢P 2 báº£n Ä‘á»“, má»‘c thá»i gian MUá»˜N HÆ N tháº¯ng â€” khÃ´ng bao giá» ghi Ä‘Ã¨.
  function mergeTombMaps(a, b) {
    const out = {};
    const put = (src) => {
      if (!src || typeof src !== 'object') return;
      for (const colKey of Object.keys(src)) {
        const col = src[colKey];
        if (!col || typeof col !== 'object') continue;
        const dst = out[colKey] = out[colKey] || {};
        for (const id of Object.keys(col)) {
          const ts = String(col[id] || '');
          if (!ts) continue;
          if (!dst[id] || ts > String(dst[id])) dst[id] = ts;
        }
      }
    };
    put(a); put(b);
    return out;
  }

  // Ghi Má»¤C Lá»¤C + doc cá»§a cÃ¡c miá»n Äá»”I. NÃ©m lá»—i e.domainTooBig náº¿u 1 miá»n vÆ°á»£t giá»›i háº¡n doc.
  async function writeDeltaSnapshot(snap, dh) {
    let mergedTomb = null;
    let dhOut = dh;
    const remoteH = fbRemoteDomainHashes;
    const cloudIsDelta = fbRemoteIsDelta === true;
    const keys = Object.keys(dh).filter(k => k !== 'deletedIds');
    // Cloud CHÆ¯A á»Ÿ delta (láº§n Ä‘áº§u / Ä‘ang lÃ  1-doc cÅ©) â†’ pháº£i ghi Äá»¦ má»i miá»n
    const changed = keys.filter(k => !cloudIsDelta || !remoteH || remoteH[k] !== dh[k]);
    const results = await Promise.all(changed.map(k => writeDomainDoc(k, dh[k], snap[k])));
    const size = results.reduce((a, r) => a + ((r && r.size) || 0), 0);
    // Má»¥c lá»¥c: ghi khi mÃ¢y chÆ°a cÃ³ má»¥c lá»¥c delta, hoáº·c cÃ³ báº¥t ká»³ miá»n Ä‘á»•i
    if (!cloudIsDelta || !remoteH || !sameHashes(remoteH, dh)) {
      // `rev` tÄƒng Ä‘Æ¡n Ä‘iá»‡u = má»‘c Ä‘á»ƒ mÃ¡y khÃ¡c biáº¿t "mÃ¬nh cÃ³ cÅ© khÃ´ng"
      let prevRev = 0;
      let curMeta = {};
      try {
        const cur = await cloudDocRef().get();
        if (cur && cur.exists) { curMeta = cur.data() || {}; prevRev = Number(curMeta.rev) || 0; }
      } catch (e) { prevRev = 0; curMeta = {}; }
      // Há»¢P tombstone MÃ‚Y + MÃY (má»‘c muá»™n hÆ¡n tháº¯ng) â†’ khÃ´ng xoÃ¡ dáº¥u váº¿t xoÃ¡
      // cá»§a mÃ¡y khÃ¡c; Ä‘á»“ng thá»i náº¡p tombstone mÃ¢y vÃ o mÃ¡y nÃ y.
      mergedTomb = mergeTombMaps(curMeta.deletedIds, snap.deletedIds);
      dhOut = Object.assign({}, dh, { deletedIds: hashStr(JSON.stringify(mergedTomb)) });
      try {
        const chT = { flag: false };
        mergeTombstones(mergedTomb, chT);
        if (chT.flag) saveDeletedIds();
      } catch (e) { /* bá» qua */ }
      await cloudDocRef().set({
        __fmt: 'delta-v1', __dh: dhOut,
        deletedIds: mergedTomb,
        rev: prevRev + 1,
        updatedBy: snap.updatedBy, updatedAt: snap.updatedAt
      });
      fbRemoteDocExists = true;
      fbRemoteHasData = true;
    }
    fbPushedDomainHashes = dhOut; fbLocalHashes = dhOut; fbRemoteDomainHashes = dhOut; fbRemoteIsDelta = true;
    cleanupStaleShards(0); // dá»n máº£nh shard cÅ© cá»§a Ä‘á»‹nh dáº¡ng 1-doc (náº¿u cÃ²n)
    return { mode: 'delta-v1', changed: changed.length, size };
  }

  // â”€â”€â”€ Gá»˜P Báº¢N GHI DIRTY VÃ€O Báº¢N MÃ‚Y HIá»†N Táº I (khÃ´ng Ä‘Ã¨ cáº£ miá»n) â”€â”€â”€â”€â”€â”€â”€
  // Chá»‰ nhá»¯ng báº£n ghi mÃ¡y nÃ y ÄÃƒ Äá»”I má»›i Ä‘Æ°á»£c ghi vÃ o máº£ng mÃ¢y; báº£n ghi khÃ¡c
  // trÃªn mÃ¢y GIá»® NGUYÃŠN â†’ mÃ¡y Ä‘ang cÅ© cÅ©ng KHÃ”NG thá»ƒ xÃ³a máº¥t dá»¯ liá»‡u mÃ¡y khÃ¡c.
  // Xung Ä‘á»™t tháº­t (mÃ¢y cÅ©ng Ä‘á»•i ká»ƒ tá»« base cá»§a mÃ¡y) â†’ ghi vÃ o sá»• xung Ä‘á»™t.
  function mergeDirtyIntoRemote(domain, remoteArr, localArr, d) {
    const local = Array.isArray(localArr) ? localArr : [];
    const ids = new Set(((d && d.ids) || []));
    const base = (loadSyncState().base || {})[domain] || {};
    const localById = new Map();
    local.forEach((r) => { if (r && r.id && ids.has(r.id)) localById.set(r.id, r); });
    const out = [];
    const used = new Set();
    (Array.isArray(remoteArr) ? remoteArr : []).forEach((r) => {
      if (!r || !r.id) { out.push(r); return; }
      const loc = localById.get(r.id);
      if (!loc) { out.push(r); return; }           // báº£n mÃ¢y khÃ´ng Ä‘á»¥ng tá»›i
      used.add(r.id);
      const baseHash = base[r.id];
      const remoteChanged = baseHash !== undefined && recHashOf(r) !== baseHash;
      // Chá»‰ ghi sá»• khi hai báº£n THá»°C Sá»° lá»‡ch nhau (trÃ¡nh dÃ²ng "Ä‘Ã£ há»™i tá»¥" do
      // base cÅ© so bÄƒm lá»‡ch thá»© tá»± khÃ³a â€” nay recHashOf Ä‘Ã£ chuáº©n hÃ³a nÃªn trÆ°á»ng
      // há»£p nÃ y khÃ´ng cÃ²n, nhÆ°ng váº«n giá»¯ thÃªm lá»›p lá»c an toÃ n).
      if (remoteChanged && !recSame(loc, r)) recordSyncConflict(domain, r.id, loc, r);
      // MÃ¢y má»›i hÆ¡n (hoáº·c báº±ng) â†’ nhÆ°á»ng mÃ¢y; mÃ¡y má»›i hÆ¡n â†’ giá»¯ mÃ¡y
      out.push(recCompare(loc, r) > 0 ? loc : r);
    });
    localById.forEach((loc, id) => { if (!used.has(id)) out.push(loc); });
    const changedTomb = { flag: false };
    const cleaned = applyTombstonesToRecordList(domain, out, changedTomb);
    if (changedTomb.flag) saveDeletedIds();
    return cleaned;
  }
  // Ghi 1 doc miá»n TRONG transaction (nÃ©n gzip náº¿u lá»›n â€” giá»‘ng writeDomainDoc)
  async function writeDomainDocTx(tx, k, h, val) {
    const value = (val === undefined) ? null : val;
    const raw = JSON.stringify(value);
    const size = utf8Bytes(raw);
    if (size <= CLOUD_DOMAIN_PLAIN_LIMIT) {
      tx.set(domainDocRef(k), { h, data: value });
      return { size };
    }
    if (!isGzipSupported()) { fbOversizeDomains[k] = true; throw DomainTooBigError(k); }
    const b64 = await gzipStringToBase64(raw);
    if (b64.length > CLOUD_DOMAIN_GZIP_LIMIT) { fbOversizeDomains[k] = true; throw DomainTooBigError(k); }
    tx.set(domainDocRef(k), { h, enc: 'gzip', payload: b64 });
    return { size: b64.length };
  }
  // Äáº¨Y Báº°NG TRANSACTION: Ä‘á»c má»¥c lá»¥c + doc miá»n â†’ gá»™p báº£n ghi dirty â†’ ghi láº¡i
  // + tÄƒng `rev`. Tráº£ null náº¿u mÃ´i trÆ°á»ng khÃ´ng cÃ³ runTransaction (test cÅ©).
  async function pushDirtyViaTransaction(snap, dh) {
    if (!fbDb || typeof fbDb.runTransaction !== 'function') return null;
    const dirty = dirtyDomains();
    // Chá»‰ tin base khi mÃ¢y ÄÃƒ cÃ³ doc: náº¿u mÃ¢y trá»‘ng thÃ¬ pháº£i Ä‘áº©y Äá»¦ (láº§n Ä‘áº§u).
    const hasBase = hasSyncBase() && fbRemoteDocExists;
    const remoteH = fbRemoteDomainHashes;
    const cloudIsDelta = fbRemoteIsDelta === true;
    const keys = Object.keys(dh).filter(k => k !== 'deletedIds');
    // TÆ¯á»œNG Lá»¬A Äá»ŠNH Má»¨C: ngÆ°á»i khÃ´ng cÃ³ quyá»n sá»­a Ä‘á»‹nh má»©c KHÃ”NG Ä‘Æ°á»£c ghi cÃ¡c
    // miá»n Ä‘á»‹nh má»©c ká»ƒ cáº£ qua transaction (giá»¯ nguyÃªn cÆ¡ cháº¿ shieldRateDomainsForPush).
    const canRate = canEditRate();
    const rateFilter = (k) => canRate || !RATE_DOMAINS.has(k);
    // ChÆ°a cÃ³ base (láº§n Ä‘áº§u sau cáº­p nháº­t) â†’ luáº­t cÅ©: ghi miá»n cÃ³ bÄƒm khÃ¡c mÃ¢y.
    const changed = (hasBase
      ? keys.filter(k => !!dirty[k])
      : keys.filter(k => !cloudIsDelta || !remoteH || remoteH[k] !== dh[k])).filter(rateFilter);
    const deletedChanged = !remoteH || remoteH.deletedIds !== dh.deletedIds;
    if (!changed.length && !deletedChanged && cloudIsDelta) {
      // KhÃ´ng cÃ³ gÃ¬ pháº£i ghi: Ä‘á»“ng nghÄ©a "cá»¥c bá»™ ÄÃƒ khá»›p mÃ¢y" â†’ cáº­p nháº­t bÄƒm mÃ¢y
      // gáº§n nháº¥t Ä‘á»ƒ (a) láº§n sau khÃ´ng tÃ­nh láº¡i miá»n Ä‘Ã£ khá»›p, (b) pruneConvergedConflicts()
      // dá»n Ä‘Æ°á»£c cÃ¡c dÃ²ng xung Ä‘á»™t Ä‘Ã£ há»™i tá»¥.
      try { fbRemoteDomainHashes = Object.assign({}, remoteH || {}); } catch (e) { /* bá» qua */ }
      return { mode: 'delta-v1', changed: 0, size: 0, rev: Number(loadSyncState().lastRev) || 0 };
    }
    const res = await fbDb.runTransaction(async (tx) => {
      const idxRef = cloudDocRef();
      const idxSnap = await tx.get(idxRef);
      const idx = (idxSnap && idxSnap.exists) ? (idxSnap.data() || {}) : {};
      // Äá»ŒC Háº¾T trÆ°á»›c khi GHI (yÃªu cáº§u cá»§a Firestore transaction)
      const domSnaps = await Promise.all(changed.map(k => tx.get(domainDocRef(k))));
      const remoteVals = [];
      for (const ds of domSnaps) {
        if (!ds || !ds.exists) { remoteVals.push(undefined); continue; }
        const dd = ds.data() || {};
        if (dd.enc === 'gzip') {
          try { remoteVals.push(JSON.parse(await gunzipBase64ToString(dd.payload || ''))); }
          catch (e) { remoteVals.push(undefined); }
        } else remoteVals.push(('data' in dd) ? dd.data : undefined);
      }
      const mergedTomb = mergeTombMaps(idx.deletedIds, snap.deletedIds);
      const newH = Object.assign({}, idx.__dh || {}, { deletedIds: hashStr(JSON.stringify(mergedTomb)) });
      const writes = [];
      for (let i = 0; i < changed.length; i++) {
        const k = changed[i];
        const d = dirty[k];
        const remoteVal = remoteVals[i];
        let merged;
        if (Array.isArray(snap[k])) {
          merged = hasBase
            ? mergeDirtyIntoRemote(k, remoteVal, snap[k], d)
            // ChÆ°a cÃ³ base (Ä‘áº©y Ä‘áº§u/mÃ¢y trá»‘ng): Há»¢P 2 phÃ­a (khÃ´ng xÃ³a báº£n ghi mÃ¢y)
            : mergeById(Array.isArray(remoteVal) ? remoteVal : [], snap[k]);
          merged = applyTombstonesToRecordList(k, merged, { flag: false });
        } else if (snap[k] && typeof snap[k] === 'object') {
          const kk2 = (d && d.kind === 'dict') ? d.keys : Object.keys(snap[k]);
          const pickLocal = {};
          kk2.forEach((kk) => { pickLocal[kk] = snap[k][kk]; });
          merged = Object.assign({}, (remoteVal && typeof remoteVal === 'object') ? remoteVal : {}, pickLocal);
        } else merged = snap[k];
        const h = hashStr(JSON.stringify(merged === undefined ? null : merged));
        newH[k] = h;
        writes.push({ k, merged, h });
      }
      let size = 0;
      for (const w of writes) {
        const r = await writeDomainDocTx(tx, w.k, w.h, w.merged);
        size += (r && r.size) || 0;
      }
      const rev = (Number(idx.rev) || 0) + 1;
      tx.set(idxRef, {
        __fmt: 'delta-v1', __dh: newH,
        deletedIds: mergedTomb,
        rev,
        updatedBy: snap.updatedBy, updatedAt: snap.updatedAt
      });
      return { mode: 'delta-v1', changed: changed.length, size, rev, newH, tomb: mergedTomb };
    });
    if (res && res.newH) {
      // Náº¡p tombstone cá»§a mÃ¢y vÃ o MÃY NÃ€Y (mÃ¡y cÅ©ng pháº£i xoÃ¡ báº£n ghi mÃ¡y khÃ¡c Ä‘Ã£
      // xoÃ¡) â€” bÄƒm cá»¥c bá»™ sáº½ tÃ­nh láº¡i tá»« táº­p há»£p Ä‘Ã£ há»£p.
      if (res.tomb) {
        try {
          const chT = { flag: false };
          mergeTombstones(res.tomb, chT);
          if (chT.flag) saveDeletedIds();
        } catch (e) { /* bá» qua */ }
      }
      fbRemoteDomainHashes = res.newH;
      fbPushedDomainHashes = res.newH;
      fbLocalHashes = null;
      fbRemoteIsDelta = true;
      fbRemoteDocExists = true;
      fbRemoteHasData = true;
    }
    return res;
  }
  async function writeLegacySnapshot(snap, dh) {
    const docRef = cloudDocRef();
    const raw = JSON.stringify(snap);
    const size = utf8Bytes(raw);
    const markPushed = () => { fbPushedDomainHashes = dh; fbLocalHashes = dh; fbRemoteDomainHashes = dh; fbRemoteIsDelta = false; };
    if (size <= CLOUD_PLAIN_LIMIT) {
      await docRef.set(Object.assign({}, snap, { __dh: dh })); // nhá» â†’ JSON trÆ¡n + chá»¯ kÃ½ miá»n
      markPushed();
      cleanupStaleShards(0);
      return { mode: 'plain', size };
    }
    let payload = null;
    if (isGzipSupported()) {
      const b64 = await gzipStringToBase64(raw);
      if (b64.length <= CLOUD_GZIP_LIMIT) {
        await docRef.set({ __fmt: 'gzip', payload: b64, __dh: dh, updatedBy: snap.updatedBy, updatedAt: snap.updatedAt });
        markPushed();
        cleanupStaleShards(0);
        return { mode: 'gzip', size: b64.length };
      }
      payload = b64; // nÃ©n rá»“i váº«n lá»›n â†’ shard base64
    }
    const isGzipShard = payload !== null;
    const fmt = isGzipShard ? 'shard-gzip' : 'shard-plain';
    const partSize = isGzipShard ? CLOUD_SHARD_PART_GZIP : CLOUD_SHARD_PART_PLAIN;
    const parts = chunkString(isGzipShard ? payload : raw, partSize);
    const epoch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    await Promise.all(parts.map((part, i) =>
      shardColRef().doc(String(i)).set({ part, idx: i, epoch, ts: Date.now() })));
    await docRef.set({
      __fmt: fmt, shards: parts.length, epoch, __dh: dh,
      updatedBy: snap.updatedBy, updatedAt: snap.updatedAt
    });
    markPushed();
    cleanupStaleShards(parts.length, epoch);
    return { mode: fmt, parts: parts.length, size: isGzipShard ? payload.length : size };
  }

  // Láº®P RÃP dá»¯ liá»‡u mÃ¢y tá»« má»¥c lá»¥c â†’ object dá»¯ liá»‡u Ä‘áº§y Ä‘á»§ (nhÆ° Ä‘á»‹nh dáº¡ng cÅ©).
  // plain: tráº£ nguyÃªn doc; gzip: giáº£i nÃ©n; shard: náº¡p Ä‘á»§ máº£nh cÃ¹ng epoch â†’ ghÃ©p â†’ giáº£i nÃ©n.
  // CACHE THEO EPOCH: epoch trÃªn mÃ¢y chá»‰ Ä‘á»•i khi CÃ“ Láº¦N Äáº¨Y Má»šI â†’ cÃ¹ng epoch lÃ 
  // cÃ¹ng dá»¯ liá»‡u. TrÆ°á»›c Ä‘Ã¢y Má»–I snapshot (ká»ƒ cáº£ echo/kill metadata cá»§a chÃ­nh mÃ¬nh
  // vÃ  snapshot trÃ¹ng) Ä‘á»u náº¡p láº¡i TOÃ€N Bá»˜ N máº£nh qua máº¡ng â†’ nguyÃªn nhÃ¢n chÃ­nh
  // lÃ m web cháº­m/lag khi online. Giá» chá»‰ náº¡p láº¡i khi epoch (láº§n Ä‘áº©y) Ä‘á»•i.
  let fbAssembleCache = { epoch: null, promise: null };
  async function assembleRemoteObject(meta) {
    const fmt = (meta && meta.__fmt) || 'plain';
    if (fmt === 'plain') return meta; // JSON trÆ¡n náº±m ngay trong doc má»¥c lá»¥c
    const epoch = (meta && meta.epoch) || null;
    if (epoch && fbAssembleCache.epoch === epoch && fbAssembleCache.promise) {
      return fbAssembleCache.promise; // Ä‘Ã£ láº¯p rÃ¡p báº£n nÃ y rá»“i â€” dÃ¹ng láº¡i, khÃ´ng náº¡p máº£nh
    }
    const p = assembleRemoteObjectFresh(meta).catch((e) => {
      // Lá»—i láº¯p rÃ¡p â†’ gá»¡ cache Ä‘á»ƒ láº§n snapshot sau thá»­ náº¡p láº¡i tá»« Ä‘áº§u
      if (epoch && fbAssembleCache.epoch === epoch) { fbAssembleCache.epoch = null; fbAssembleCache.promise = null; }
      throw e;
    });
    if (epoch) { fbAssembleCache.epoch = epoch; fbAssembleCache.promise = p; }
    return p;
  }
  async function assembleRemoteObjectFresh(meta) {
    const fmt = (meta && meta.__fmt) || 'plain';
    if (fmt === 'plain') return meta;
    if (fmt === 'gzip') return JSON.parse(await gunzipBase64ToString(meta.payload || ''));
    const n = Math.max(0, Math.floor(meta.shards) || 0);
    if (!n) throw new Error('Má»¥c lá»¥c mÃ¢y (apps/main) thiáº¿u sá»‘ máº£nh dá»¯ liá»‡u (shards)');
    const parts = new Array(n).fill(null);
    const gets = [];
    for (let i = 0; i < n; i++) gets.push(shardColRef().doc(String(i)).get());
    const snaps = await Promise.all(gets);
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i];
      if (s && s.exists) {
        const d = s.data() || {};
        const idx = Number.isFinite(d.idx) ? d.idx : i;
        if (d.epoch === meta.epoch && typeof d.part === 'string' && idx >= 0 && idx < n) parts[idx] = d.part;
      }
    }
    const missing = parts.filter((p) => p === null).length;
    if (missing) throw new Error('Thiáº¿u ' + missing + '/' + n + ' máº£nh dá»¯ liá»‡u trÃªn mÃ¢y â€” báº¥m Äá»“ng Bá»™ láº§n ná»¯a Ä‘á»ƒ ghi láº¡i');
    const joined = parts.join('');
    return fmt === 'shard-gzip' ? JSON.parse(await gunzipBase64ToString(joined)) : JSON.parse(joined);
  }

  function isFirebaseOnline() {
    return !!window.__BAMBOO_FIREBASE_READY__ && fbEnabled;
  }

  async function initFirebase() {
    if (!window.__BAMBOO_FIREBASE_READY__) { console.warn('[FB] SKIP - cháº¿ Ä‘á»™ OFFLINE'); return false; }
    try { fbDb = window.firebase.firestore(); } catch (e) {
      console.warn('[FB] Lá»—i Firestore', e);
      setRemoteDataWarning('KhÃ´ng káº¿t ná»‘i Ä‘Æ°á»£c Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u Ä‘Ã£ lÆ°u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
      return false;
    }
    fbEnabled = true;
    console.log('[FB] Äá»“ng bá»™ online Ä‘Ã£ khá»Ÿi Ä‘á»™ng');
    loadSyncState(); // sá»• Ä‘á»“ng bá»™ cá»¥c bá»™ (base/dirty/xung Ä‘á»™t) â€” thuáº§n mÃ¡y
    try { if (fbSeedCore === null) fbSeedCore = cloudCore(collectCloudSnapshot()); } catch (e) {}
    try {
      if (await repo.getSyncPending()) {
        fbPendingLocal = true;
        fbDirty = true;
      }
    } catch (e) {
      console.error('[FB] KhÃ´ng Ä‘á»c Ä‘Æ°á»£c hÃ ng chá» Ä‘á»“ng bá»™ bá»n trÃªn thiáº¿t bá»‹:', e);
      showToast('KhÃ´ng Ä‘á»c Ä‘Æ°á»£c hÃ ng chá» Ä‘á»“ng bá»™ trÃªn thiáº¿t bá»‹. Kiá»ƒm tra bá»™ nhá»› trÃ¬nh duyá»‡t trÆ°á»›c khi Ä‘Ã³ng á»©ng dá»¥ng.', 'error');
    }
    // XEM CÃ”NG KHAI: láº¯ng nghe dá»¯ liá»‡u ngay cáº£ khi CHÆ¯A Ä‘Äƒng nháº­p
    const initialSync = setupFirestoreSync();
    // Listener tá»± nháº­n dá»¯ liá»‡u realtime; khÃ´ng chá» cloud trÆ°á»›c khi giao diá»‡n cá»¥c bá»™ hoáº¡t Ä‘á»™ng.
    scheduleSyncWatch();
    wireSyncBadgeListeners();
    updateSyncBadge();
    applyRoleToUI(state.currentUser ? state.currentUser.role : null);
    try {
      window.firebase.auth().onAuthStateChanged((user) => handleFirebaseAuth(user));
    } catch (e) { console.warn('[FB] Lá»—i Auth', e); }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      fbNetState = 'dead';
      setRemoteDataWarning('Äang ngoáº¡i tuyáº¿n. Dashboard dÃ¹ng dá»¯ liá»‡u trÃªn mÃ¡y, cÃ³ thá»ƒ chÆ°a pháº£i sá»‘ liá»‡u má»›i nháº¥t.');
      settleInitialSync(false);
    }
    return await initialSync;
  }

  function handleFirebaseAuth(user) {
    fbAuthLoaded = true;
    if (!user) {
      // TÃ€I KHOáº¢N Cá»¤C Bá»˜ (11/2026): báº£n ghi khÃ´ng cÃ³ `uid` = Ä‘Äƒng nháº­p tá»« danh
      // sÃ¡ch ngÆ°á»i dÃ¹ng TRÃŠN MÃY â€” Firebase chÆ°a Ä‘Äƒng nháº­p KHÃ”NG Ä‘Æ°á»£c Ä‘Ã¡ phiÃªn
      // nÃ y (trÆ°á»›c Ä‘Ã¢y onAuthStateChanged(null) xÃ³a state.currentUser khiáº¿n
      // ngÆ°á»i dÃ¹ng cá»¥c bá»™ máº¥t phiÃªn má»—i láº§n online).
      const cur = state.currentUser;
      if (cur && !cur.uid) {
        applyRoleToUI(cur.role);
        authNotifySettled();
        return;
      }
      const hadSession = !!state.currentUser;
      state.currentUser = null;
      fbLastAuthUid = ''; // Ä‘Äƒng xuáº¥t â†’ láº§n Ä‘Äƒng nháº­p sau váº«n cÃ³ toast chÃ o
      if (hadSession) saveSession();
      applyRoleToUI(null);
      // Cá»”NG KHÃ“A ÄÄ‚NG NHáº¬P: háº¿t phiÃªn (Ä‘Äƒng xuáº¥t / háº¿t háº¡n) â†’ quay láº¡i mÃ n
      // Ä‘Äƒng nháº­p. Chá»‰ lÃ m khi TRÆ¯á»šC ÄÃ“ cÃ³ phiÃªn â€” trÃ¡nh dá»±ng láº¡i toÃ n bá»™
      // dashboard vÃ´ Ã­ch má»—i láº§n má»Ÿ app (authState null báº¯n ngay lÃºc boot;
      // lÃºc boot thÃ¬ checkAuthAndRender Ä‘Ã£ má»Ÿ cá»•ng).
      if (hadSession) checkAuthAndRenderFirebase();
      authNotifySettled(); // nháº£ tráº¡ng thÃ¡i chá» Ä‘Äƒng nháº­p (náº¿u cÃ³)
      return;
    }
    resolveFirebaseRole(user);
  }

  async function resolveFirebaseRole(user) {
    authMarkStep('Äang xÃ¡c minh quyá»nâ€¦');
    let notGranted = false;
    try {
      const email = (user.email || '').trim().toLowerCase();
      const rolesSnap = await fbDb.collection(FB_SETTINGS_COLL).doc(FB_ROLES_DOC).get();
      const roles = rolesSnap.exists ? (rolesSnap.data() || {}) : { adminEmails: [], managerEmails: [], editorEmails: [], viewerEmails: [] };
      let role = null;

      // OWNER bypass: chá»§ sá»Ÿ há»¯u khai bÃ¡o trong firebase-config.js luÃ´n lÃ  Admin
      // (khá»›p vá»›i isOwner() bÃªn rules) - dÃ¹ doc roles cÃ³ tá»“n táº¡i mÃ  thiáº¿u há» hay khÃ´ng.
      const cfgOwner = String((window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.ownerEmail) || '').trim().toLowerCase();
      if (cfgOwner && email === cfgOwner) {
        role = 'admin';
        if (!rolesSnap.exists) {
          // NgÆ°á»i Ä‘áº§u tiÃªn Ä‘Äƒng nháº­p sáº½ lÃ  Quáº£n Trá»‹ (táº¡o doc quyá»n)
          await fbDb.collection(FB_SETTINGS_COLL).doc(FB_ROLES_DOC).set({
            adminEmails: [email], managerEmails: [], editorEmails: [], viewerEmails: []
          });
        }
      }
      else if ((roles.adminEmails  || []).includes(email)) role = 'admin';
      else if ((roles.managerEmails || []).includes(email)) role = 'manager';
      else if ((roles.editorEmails || []).includes(email)) role = 'editor';
      else if ((roles.viewerEmails || []).includes(email)) role = 'viewer';

      if (!role) {
        if (!rolesSnap.exists) {
          // NgÆ°á»i Ä‘áº§u tiÃªn Ä‘Äƒng nháº­p sáº½ lÃ  Quáº£n Trá»‹ (táº¡o doc quyá»n)
          role = 'admin';
          await fbDb.collection(FB_SETTINGS_COLL).doc(FB_ROLES_DOC).set({
            adminEmails: [email], managerEmails: [], editorEmails: [], viewerEmails: []
          });
        } else {
          role = 'viewer'; // email chÆ°a khai bÃ¡o => chá»‰ xem
          notGranted = true; // P3: Admin chÆ°a cáº¥p quyá»n â†’ nháº¯c ngÆ°á»i dÃ¹ng liÃªn há»‡
        }
      }

      // Äá»c tÃªn hiá»ƒn thá»‹ do Admin Ä‘áº·t (náº¿u cÃ³)
      let displayFullname = '';
      try {
        const dnSnap = await fbDb.collection(FB_SETTINGS_COLL).doc('displayNames').get();
        if (dnSnap.exists && dnSnap.data()[email]) displayFullname = dnSnap.data()[email];
      } catch (e) {}

      state.currentUser = {
        username: user.email, email: user.email,
        fullname: displayFullname || user.displayName || (user.email ? user.email.split('@')[0] : user.uid),
        role, uid: user.uid
      };
      // Há»£p nháº¥t quyá»n chi tiáº¿t cáº¥p riÃªng cho email nÃ y (náº¿u Admin Ä‘Ã£ cáº¥u hÃ¬nh):
      // userGrants: { '<email>': { editTabs: ['kanban','press'], allowAdvanced: true } }
      try {
        const grants = ((roles.userGrants || {})[email]) || null;
        if (grants) {
          if (Array.isArray(grants.editTabs)) state.currentUser.editTabs = grants.editTabs;
          if (typeof grants.allowAdvanced === 'boolean') state.currentUser.allowAdvanced = grants.allowAdvanced;
          // Quyá»n CHá»T CÃ”NG (20/10/2026) â€” chá»‰ Admin cáº¥p, máº·c Ä‘á»‹nh KHÃ”NG cÃ³
          if (typeof grants.payApply === 'boolean') state.currentUser.payApply = grants.payApply;
          if (typeof grants.payLock === 'boolean') state.currentUser.payLock = grants.payLock;
          // Quyá»n KHO NAN â€” XÆ°á»Ÿng 2 (22/11/2026): tÃ­ch = Cáº¤P THÃŠM quyá»n riÃªng
          if (typeof grants.khoXuat === 'boolean') state.currentUser.khoXuat = grants.khoXuat;
          if (typeof grants.khoApprove === 'boolean') state.currentUser.khoApprove = grants.khoApprove;
        }
      } catch (e) {}
      saveSession();
      applyRoleToUI(role);
      setupFirestoreSync();
      checkAuthAndRenderFirebase();
      flushPendingCloudPush(); // vá»«a cÃ³ quyá»n -> Ä‘áº©y ná»‘t cÃ¡c thay Ä‘á»•i cÃ²n káº¹t trÃªn mÃ¡y
      // Chá»‘ng toast láº·p: Firebase báº¯n onAuthStateChanged láº¡i má»—i láº§n refresh token
      const authKey = user.uid || email;
      if (fbLastAuthUid !== authKey) {
        fbLastAuthUid = authKey;
        if (notGranted) {
          showToast('TÃ i khoáº£n chÆ°a Ä‘Æ°á»£c cáº¥p quyá»n â€” Ä‘ang á»Ÿ cháº¿ Ä‘á»™ chá»‰ xem. Vui lÃ²ng liÃªn há»‡ Quáº£n trá»‹ viÃªn.', 'info');
        } else {
          showToast(`ÄÃ£ Ä‘Äƒng nháº­p (${role})`, 'success');
        }
      }
    } catch (e) {
      console.warn('[FB] Lá»—i láº¥y quyá»n', e);
      showToast('Lá»—i xÃ¡c thá»±c quyá»n: ' + (e && e.message ? e.message : e)
        + (isPermDeniedErr(e) ? '. ' + fbOwnerHint() : ''), 'error');
    } finally {
      authNotifySettled(); // nháº£ tráº¡ng thÃ¡i chá» cá»§a modal Ä‘Äƒng nháº­p
    }
  }

  function applyRoleToUI(role) {
    // PhÃ¢n quyá»n Ä‘Ã£ dá»“n vá» js/permissions.js â€” hÃ m nÃ y giá»¯ láº¡i Ä‘á»ƒ tÆ°Æ¡ng thÃ­ch
    // vá»›i cÃ¡c nÆ¡i gá»i cÅ© (auth.js, events.js...). state.currentUser pháº£i Ä‘Æ°á»£c
    // gÃ¡n TRÆ¯á»šC khi gá»i (role chá»‰ dÃ¹ng Ä‘á»ƒ hiá»ƒn thá»‹).
    syncPermissionUI();
  }

  function canEditNow() {
    return canEditAnything();
  }
  // Cá»•ng cháº·n theo ngá»¯ cáº£nh tab Ä‘ang má»Ÿ: ngÆ°á»i dÃ¹ng chá»‰ sá»­a Ä‘Æ°á»£c tab
  // Ä‘Æ°á»£c chá»‰ Ä‘á»‹nh trong quyá»n cá»§a há» (editTabs / admin = má»i tab)
  // 22/10/2026 â€” thÃªm tham sá»‘ `area` (CÃ i Äáº·t Há»‡ Thá»‘ng): kiá»ƒm thÃªm QUYá»€N THEO
  // VÃ™NG (none/view/edit/approve). Gá»i 1 tham sá»‘ nhÆ° cÅ© váº«n cháº¡y (chá»‰ tab).
  function requireEditPermission(area) {
    const ar = area || currentAreaId();
    if (ar && !canArea(ar, 'edit')) {
      showToast(`Báº¡n khÃ´ng cÃ³ quyá»n "${areaLabel(ar)}". LiÃªn há»‡ Quáº£n Trá»‹ náº¿u cáº§n.`, 'error');
      return false;
    }
    if (canEditTab(currentTabId())) {
      // Sá»¬A Lá»–I 18/10/2026: tÃ i khoáº£n KHÃ”NG cÃ³ quyá»n Ä‘áº©y mÃ¢y (NgÆ°á»i Xem) mÃ  váº«n
      // sá»­a Ä‘Æ°á»£c â†’ báº£n ghi Má»’ CÃ”I vÄ©nh viá»…n trÃªn mÃ¡y nÃ y, mÃ¡y khÃ¡c khÃ´ng tháº¥y,
      // sá»‘ liá»‡u hai bÃªn lá»‡ch mÃ£i. Nay cháº·n ngay tá»« cá»•ng quyá»n.
      if (state.currentUser && !canPushToCloud()) {
        showToast('TÃ i khoáº£n nÃ y chá»‰ XEM nÃªn thay Ä‘á»•i sáº½ KHÃ”NG lÃªn mÃ¢y (mÃ¡y khÃ¡c khÃ´ng tháº¥y). Cáº§n quyá»n NgÆ°á»i Chá»‰nh Sá»­a / Ban Quáº£n LÃ½ / Quáº£n Trá»‹.', 'error');
        return false;
      }
      return true;
    }
    if (canEditAnything()) {
      showToast(`Báº¡n khÃ´ng cÃ³ quyá»n chá»‰nh sá»­a á»Ÿ tab nÃ y. Chá»‰ Ä‘Æ°á»£c sá»­a: ${listEditableTabsLabel()}.`, 'error');
    } else {
      showToast('Báº¡n Ä‘ang XEM á»Ÿ cháº¿ Ä‘á»™ cÃ´ng khai. Vui lÃ²ng ÄÄƒng Nháº­p Ä‘á»ƒ sá»­a Ä‘á»•i thÃ´ng tin.', 'error');
      // Má»Ÿ qua NÃšT CHUáº¨N Ä‘á»ƒ panel luÃ´n vá» "ÄÄƒng Nháº­p" + Ä‘iá»n email Quáº£n trá»‹
      const openLoginBtn = document.getElementById('btn-open-login');
      if (openLoginBtn) openLoginBtn.click();
      else document.getElementById('modal-login')?.classList.add('show');
    }
    return false;
  }
  // Cá»•ng cháº·n tÆ°á»ng minh theo tab/chá»‰ Ä‘á»‹nh (dÃ¹ng cho biá»ƒu Ä‘á»“ theo nguá»“n dá»¯ liá»‡u)
  function requireTabEditPermission(tabId) {
    if (canEditTab(tabId)) return true;
    showToast(`Báº¡n khÃ´ng cÃ³ quyá»n chá»‰nh sá»­a á»Ÿ tab ${getTabDef(tabId)?.short || tabId}.`, 'error');
    return false;
  }
  // â”€â”€â”€ Cá»”NG QUYá»€N Äá»ŠNH Má»¨C â€” CHá»ˆ QUáº¢N TRá»Š (ADMIN) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // KhÃ¡c vá»›i requireEditPermission (theo TAB): Ä‘á»‹nh má»©c quyáº¿t Ä‘á»‹nh Hiá»‡u suáº¥t
  // cá»§a má»i mÃ¡y â†’ chá»‰ admin má»›i Ä‘Æ°á»£c cáº­p nháº­t, dÃ¹ ngÆ°á»i dÃ¹ng cÃ³ Ä‘Æ°á»£c cáº¥p tab
  // CÃ´ng Äoáº¡n / Káº¿ Hoáº¡ch / QC. ChÃ­nh sÃ¡ch náº±m á»Ÿ permissions.canEditRate().
  function requireRatePermission() {
    if (canEditRate()) {
      // Äá»‹nh má»©c lÃ  dá»¯ liá»‡u DÃ™NG CHUNG: váº«n cho ghi khi chÆ°a káº¿t ná»‘i mÃ¢y nhÆ°ng
      // PHáº¢I cáº£nh bÃ¡o (táº§ng warn â€” xem DOMAIN_POLICY).
      warnOfflineWrite('materialRates');
      return true;
    }
    showToast('Chá»‰ Quáº£n Trá»‹ má»›i Ä‘Æ°á»£c cáº­p nháº­t Ä‘á»‹nh má»©c.', 'error');
    return false;
  }
  // â”€â”€â”€ Cá»”NG QUYá»€N CHá»T CÃ”NG (20/10/2026) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Chá»‰ ngÆ°á»i Ä‘Æ°á»£c Admin cáº¥p quyá»n riÃªng (Quáº£n Trá»‹ luÃ´n cÃ³) má»›i Ä‘Æ°á»£c ÃP Dá»¤NG
  // cháº¥m cÃ´ng theo mÃ¡y / XÃ“A giá» mÃ¡y / Xá»¬ LÃ dÃ²ng cÃ´ng / TRÃŒNH CHá»T CÃ”NG.
  // Quyá»n tab 'hr' (nháº­p liá»‡u) KHÃ”NG Ä‘á»§ â€” xem js/permissions.js.
  function requirePayApply() {
    if (canPayApply()) return true;
    showToast('Báº¡n chÆ°a Ä‘Æ°á»£c Quáº£n Trá»‹ cáº¥p quyá»n ÃP Dá»¤NG cháº¥m cÃ´ng theo mÃ¡y. LiÃªn há»‡ Quáº£n Trá»‹ náº¿u cáº§n.', 'error');
    return false;
  }
  function requirePayLock() {
    if (canPayLock()) return true;
    showToast('Báº¡n chÆ°a Ä‘Æ°á»£c Quáº£n Trá»‹ cáº¥p quyá»n Xá»¬ LÃ / CHá»T CÃ”NG. LiÃªn há»‡ Quáº£n Trá»‹ náº¿u cáº§n.', 'error');
    return false;
  }
  // â•â•â• KIá»‚M TRA Káº¾T Ná»I MÃ‚Y THáº¬T + TRáº NG THÃI TRUNG THá»°C (18/10/2026) â•â•â•â•â•â•
  // Sá»¬A Lá»–I "áº¢O ONLINE": isFirebaseOnline() chá»‰ xem SDK Ä‘Ã£ náº¡p hay chÆ°a. Wifi cÃ³
  // nhÆ°ng máº¥t internet / Firestore bá»‹ cháº·n â†’ app váº«n tÆ°á»Ÿng Ä‘Ã£ online, ngÆ°á»i dÃ¹ng
  // váº«n sá»­a offline mÃ  KHÃ”NG biáº¿t. Nay cÃ³ phÃ©p thá»­ THáº¬T (Ä‘á»c má»¥c lá»¥c tá»« server).
  const CLOUD_PROBE_TIMEOUT_MS = 8000;
  const CLOUD_PROBE_GAP_MS = 20000;
  let fbNetState = 'unknown';   // 'ok' = mÃ¢y tráº£ lá»i Â· 'dead' = khÃ´ng tráº£ lá»i Â· 'unknown'
  let fbNetCheckedAt = 0;
  let fbProbing = null;
  // 'local' = chÆ°a báº­t Firebase (cháº¡y hoÃ n toÃ n cá»¥c bá»™) Â· 'ok' Â· 'dead' Â· 'unknown'
  function cloudNetState() {
    if (!window.__BAMBOO_FIREBASE_READY__ || !fbEnabled) return 'local';
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'dead';
    return fbNetState;
  }
  async function probeCloud(force) {
    if (!isFirebaseOnline() || !fbDb) { fbNetState = 'dead'; return fbNetState; }
    const now = Date.now();
    if (!force && now - fbNetCheckedAt < CLOUD_PROBE_GAP_MS) return fbNetState;
    if (fbProbing) return fbProbing;
    fbNetCheckedAt = now;
    fbProbing = (async () => {
      let tid = null;
      try {
        const timeout = new Promise((_, rej) => {
          tid = setTimeout(() => rej(new Error('timeout')), CLOUD_PROBE_TIMEOUT_MS);
          if (tid && typeof tid.unref === 'function') tid.unref();
        });
        const read = cloudDocRef().get({ source: 'server' });
        await Promise.race([read, timeout]);
        fbNetState = 'ok';
      } catch (e) {
        fbNetState = 'dead';
      } finally {
        if (tid) clearTimeout(tid);
        fbProbing = null;
        try { updateSyncBadge(); updateSyncPendingBanner(); } catch (er) { /* bá» qua */ }
      }
      return fbNetState;
    })();
    return fbProbing;
  }

  // â•â•â• DANH SÃCH "VIá»†C CHÆ¯A LÃŠN MÃ‚Y" (tá»«ng báº£n ghi) â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // TrÆ°á»›c Ä‘Ã¢y chá»‰ cÃ³ badge chung á»Ÿ header â†’ khÃ´ng biáº¿t DÃ’NG NÃ€O Ä‘ang chá» Ä‘áº©y.
  let fbPendingCache = null;
  let fbPendingCacheAt = 0;
  function pendingRecords() {
    const d = dirtyDomains();
    const out = [];
    Object.keys(d).forEach((k) => {
      const x = d[k];
      if (!x) return;
      if (x.kind === 'array' && Array.isArray(x.ids)) x.ids.forEach(id => out.push({ domain: k, id: String(id), kind: 'array' }));
      else if (x.kind === 'dict' && Array.isArray(x.keys)) x.keys.forEach(id => out.push({ domain: k, id: String(id), kind: 'dict' }));
    });
    return out;
  }
  function pendingRecordsCached() {
    const now = Date.now();
    if (fbPendingCache && now - fbPendingCacheAt < 20000) return fbPendingCache;
    try { fbPendingCache = pendingRecords(); } catch (e) { fbPendingCache = []; }
    fbPendingCacheAt = now;
    return fbPendingCache;
  }
  function pendingRecordCount() { return pendingRecordsCached().length; }
  function isRecordPending(domain, id) {
    return pendingRecordsCached().some(p => p.domain === domain && p.id === String(id));
  }
  // Cháº¥m vÃ ng "chÆ°a lÃªn mÃ¢y" cáº¡nh 1 báº£n ghi (dÃ¹ng á»Ÿ báº£ng: phiáº¿u kho, tháº» lÃ´â€¦)
  function pendingMarkHtml(domain, id) {
    return isRecordPending(domain, id)
      ? '<span class="sync-rec-pending" title="CHÆ¯A lÃªn mÃ¢y â€” thay Ä‘á»•i má»›i chá»‰ náº±m trÃªn mÃ¡y nÃ y">â—</span>'
      : '';
  }
  function pendingSinceOf() {
    const st = loadSyncState();
    return Number(st.pendingSince) || 0;
  }
  const PENDING_BANNER_COUNT = 50;                 // â‰¥ 50 báº£n ghi chá» â†’ hiá»‡n banner
  const PENDING_BANNER_AGE_MS = 5 * 60 * 1000;     // chá» quÃ¡ 5 phÃºt â†’ hiá»‡n banner
  // Banner "GHI Táº M TRÃŠN MÃY": Ä‘á»ƒ ngÆ°á»i dÃ¹ng KHÃ”NG tÆ°á»Ÿng sá»‘ liá»‡u Ä‘Ã£ lÃªn mÃ¢y.
  // Sá»” CÃI = miá»n trá»« tá»“n: cÃ³ 1 phiáº¿u chÆ°a lÃªn mÃ¢y lÃ  pháº£i bÃ¡o NGAY (khÃ´ng chá» ngÆ°á»¡ng)
  const CORE_LEDGER_DOMAINS = ['khoNotes', 'x2Stocktakes'];
  function updateSyncPendingBanner() {
    const el = document.getElementById('sync-pending-banner');
    if (!el) return;
    const canPush = !!(state.currentUser && canPushToCloud());
    if (!canPush || (!fbDirty && !pendingLocalChanges())) {
      el.hidden = true;
      el.classList.remove('is-core');
      return;
    }
    const list = pendingRecordsCached();
    const n = list.length;
    const core = list.filter(p => CORE_LEDGER_DOMAINS.indexOf(p.domain) >= 0).length;
    const since = pendingSinceOf();
    const wait = since ? (Date.now() - since) : 0;
    const show = !!canPush && (core > 0 || n >= PENDING_BANNER_COUNT || (n > 0 && wait >= PENDING_BANNER_AGE_MS));
    el.hidden = !show;
    el.classList.toggle('is-core', core > 0);
    if (!show) return;
    const txt = document.getElementById('sync-pending-banner-text');
    if (txt) {
      const mins = Math.max(1, Math.round(wait / 60000));
      txt.textContent = core > 0
        ? ('ðŸ”´ ' + core + ' phiáº¿u Sá»” CÃI (phiáº¿u kho / kiá»ƒm kÃª) CHÆ¯A lÃªn mÃ¢y â€” mÃ¡y khÃ¡c CHÆ¯A tháº¥y, Äá»ªNG duyá»‡t trÃ¹ng trÃªn mÃ¡y khÃ¡c!')
        : ('âš  ' + n + ' thay Ä‘á»•i CHÆ¯A lÃªn mÃ¢y (chá» ' + mins + ' phÃºt) â€” mÃ¡y khÃ¡c CHÆ¯A tháº¥y sá»‘ liá»‡u nÃ y.');
    }
  }

  function setRemoteDataWarning(message) {
    const el = document.getElementById('firebase-data-warning');
    const txt = document.getElementById('firebase-data-warning-text');
    if (!el || !txt) {
      if (message) console.warn('[FB] KhÃ´ng tÃ¬m tháº¥y vÃ¹ng cáº£nh bÃ¡o dá»¯ liá»‡u cá»¥c bá»™:', message);
      return;
    }
    txt.textContent = message || '';
    el.hidden = !message;
  }

  // â•â•â• PANEL "VIá»†C CHÆ¯A LÃŠN MÃ‚Y" â€” Tá»ªNG Báº¢N GHI (18/10/2026) â•â•â•â•â•â•â•â•â•â•
  // Badge á»Ÿ header chá»‰ nÃ³i "Ä‘ang chá» Ä‘áº©y"; panel nÃ y chá»‰ ra ÄÃšNG miá»n + id Ä‘á»ƒ
  // ngÆ°á»i dÃ¹ng biáº¿t viá»‡c gÃ¬ chÆ°a lÃªn mÃ¢y (Ä‘iá»u tra lá»‡ch sá»‘ giá»¯a 2 mÃ¡y).
  function openPendingList() {
    const el = document.getElementById('modal-pending-list');
    if (!el) return;
    fbPendingCache = null;   // má»Ÿ panel = quÃ©t láº¡i cho Ä‘Ãºng thá»i Ä‘iá»ƒm
    renderPendingList();
    el.classList.add('show');
    try { initLucide(); } catch (e) { /* bá» qua */ }
  }
  function closePendingList() {
    const el = document.getElementById('modal-pending-list');
    if (el) el.classList.remove('show');
  }
  function renderPendingList() {
    const body = document.getElementById('pending-list-body');
    const list = pendingRecordsCached();
    const cnt = document.getElementById('pending-count');
    if (cnt) cnt.textContent = list.length ? '(' + list.length + ')' : '';
    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<div class="pending-empty">âœ“ Táº¥t cáº£ thay Ä‘á»•i trÃªn mÃ¡y nÃ y Ä‘Ã£ lÃªn mÃ¢y.</div>';
      return;
    }
    const byDomain = {};
    list.forEach((p) => { (byDomain[p.domain] = byDomain[p.domain] || []).push(p.id); });
    const rows = Object.keys(byDomain).map((k) => {
      const ids = byDomain[k];
      const core = CORE_LEDGER_DOMAINS.indexOf(k) >= 0;
      const shown = ids.slice(0, 8).join(' Â· ') + (ids.length > 8 ? ' â€¦' : '');
      return '<div class="pending-row' + (core ? ' is-core' : '') + '">'
        + '<div class="pending-row-main"><strong>' + escTx(syncDomainLabel(k) || k) + '</strong>'
        + '<span class="pending-count-chip">' + ids.length + '</span>'
        + (core ? '<span class="pending-count-chip" style="background:#dc2626">Sá»” CÃI</span>' : '') + '</div>'
        + '<div class="pending-row-ids">' + escTx(shown) + '</div></div>';
    }).join('');
    body.innerHTML = '<p class="pending-intro">Báº£n ghi <strong>Ä‘Ã£ thay Ä‘á»•i trÃªn MÃY NÃ€Y nhÆ°ng CHÆ¯A lÃªn mÃ¢y</strong>. '
      + 'DÃ²ng Ä‘á» = Sá»” CÃI (phiáº¿u kho / kiá»ƒm kÃª): <strong>Ä‘á»«ng duyá»‡t trÃ¹ng trÃªn mÃ¡y khÃ¡c</strong>. '
      + 'MÃ¡y sáº½ tá»± Ä‘áº©y khi cÃ³ máº¡ng â€” hoáº·c báº¥m â€œÄá»“ng Bá»™ Ngayâ€.</p>'
      + '<div class="pending-list">' + rows + '</div>';
  }

  // â•â•â• CHÃNH SÃCH GHI THEO MIá»€N â€” 3 Táº¦NG (18/10/2026) â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // offline : ghi offline bÃ¬nh thÆ°á»ng (lÆ°á»£t sáº£n xuáº¥t, cháº¥m cÃ´ng, QC, Ä‘á»™ áº©mâ€¦)
  // warn    : cho ghi nhÆ°ng Cáº¢NH BÃO khi chÆ°a káº¿t ná»‘i mÃ¢y (Ä‘á»‹nh má»©c, káº¿ hoáº¡châ€¦)
  // online  : Báº®T BUá»˜C mÃ¢y tráº£ lá»i má»›i ghi (Sá»” CÃI trá»« tá»“n: phiáº¿u kho, kiá»ƒm kÃª)
  // LÃ½ do: sá»• cÃ¡i mÃ  2 mÃ¡y cÃ¹ng ghi offline rá»“i gá»™p thÃ¬ 1 phiáº¿u bá»‹ máº¥t (gá»™p theo
  // báº£n ghi, khÃ´ng gá»™p tá»«ng trÆ°á»ng) â†’ Æ°u tiÃªn "Ä‘Ãºng" hÆ¡n "ghi Ä‘Æ°á»£c má»i lÃºc".
  const DOMAIN_POLICY = {
    khoNotes: 'warn',          // CHá»T 18/10/2026: KHÃ”NG cháº·n khi máº¥t máº¡ng (khÃ´ng giÃ¡n Ä‘oáº¡n sáº£n xuáº¥t) â€” banner Äá»Ž + cháº¥m vÃ ng hiá»‡n NGAY
    x2Stocktakes: 'warn',      // kiá»ƒm kÃª: cáº£nh bÃ¡o ngay, khÃ´ng cháº·n
    materialRates: 'warn',
    planningItems: 'warn',
    planningForecast: 'warn',
    planningStock: 'warn',
    materialPlan: 'warn',
    x2LotLocations: 'warn',
    x2BaoThanhOutSizes: 'warn',
    rateApprovals: 'warn',  // phÃª duyá»‡t Ä‘á»‹nh má»©c: cáº£nh bÃ¡o khi chÆ°a káº¿t ná»‘i mÃ¢y, khÃ´ng cháº·n
    sysSettings: 'warn'     // cÃ i Ä‘áº·t há»‡ thá»‘ng: cáº£nh bÃ¡o, khÃ´ng cháº·n
  };
  function domainPolicyOf(k) { return DOMAIN_POLICY[k] || 'offline'; }
  let fbWarnPolicyAt = 0;
  function warnOfflineWrite(domainKey, label) {
    if (domainPolicyOf(domainKey) === 'offline') return true;
    // CHá»ˆ cáº£nh bÃ¡o khi CHáº®C CHáº®N máº¥t káº¿t ná»‘i (tráº¡ng thÃ¡i 'unknown' lÃºc vá»«a má»Ÿ
    // app chÆ°a thÄƒm dÃ² xong â†’ im láº·ng, trÃ¡nh bÃ¡o Ä‘á»™ng giáº£ má»—i láº§n lÆ°u).
    if (cloudNetState() !== 'dead') return true;
    if (Date.now() - fbWarnPolicyAt < 60000) return true;
    fbWarnPolicyAt = Date.now();
    const name = label || syncDomainLabel(domainKey) || domainKey;
    showToast('Äang ghi Táº M TRÃŠN MÃY cho "' + name + '" (chÆ°a káº¿t ná»‘i Ä‘Æ°á»£c mÃ¢y) â€” sáº½ Ä‘áº©y lÃªn khi cÃ³ máº¡ng.', 'info');
    return true;
  }
  // Cá»•ng cháº·n dÃ¹ng cho handler GHI dá»¯ liá»‡u sá»• cÃ¡i. Tráº£ vá» true = Ä‘Æ°á»£c ghi.
  async function requireOnlineWrite(domainKey, label) {
    const policy = domainPolicyOf(domainKey);
    // ChÆ°a báº­t Firebase (cháº¡y hoÃ n toÃ n cá»¥c bá»™ / mÃ¡y khÃ´ng cáº¥u hÃ¬nh mÃ¢y) â†’ cho ghi.
    if (!window.__BAMBOO_FIREBASE_READY__ || !fbEnabled) return true;
    if (policy === 'offline') return true;
    const st = (fbNetState === 'ok') ? 'ok' : await probeCloud(true);
    if (st === 'ok') return true;
    const name = label || syncDomainLabel(domainKey) || domainKey;
    if (policy === 'warn') {
      if (Date.now() - fbWarnPolicyAt > 60000) {
        fbWarnPolicyAt = Date.now();
        showToast('Äang ghi Táº M TRÃŠN MÃY cho "' + name + '" (chÆ°a káº¿t ná»‘i Ä‘Æ°á»£c mÃ¢y).', 'info');
      }
      return true;
    }
    showToast('KhÃ´ng ghi Ä‘Æ°á»£c "' + name + '" khi chÆ°a káº¿t ná»‘i mÃ¢y â€” Ä‘Ã¢y lÃ  Sá»” CÃI (trá»« tá»“n) nÃªn pháº£i Ä‘á»“ng bá»™ ngay Ä‘á»ƒ khÃ´ng lá»‡ch sá»‘. Kiá»ƒm tra máº¡ng rá»“i lÆ°u láº¡i.', 'error');
    return false;
  }

  // â•â•â• KHOÃ Má»€M KHI Sá»¬A Báº¢N GHI Sá»” CÃI (60 giÃ¢y) â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // KhÃ´ng cÃ³ khoÃ¡ thÃ¬ 2 ngÆ°á»i cÃ¹ng má»Ÿ 1 phiáº¿u, ngÆ°á»i lÆ°u sau ghi Ä‘Ã¨ ngÆ°á»i trÆ°á»›c.
  const EDIT_LOCK_MS = 60 * 1000;
  function escTx(v) {
    return String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  }
  function lockStampOf(rec) { return Number(rec && rec.editLock && rec.editLock.at) || 0; }
  function editLockOf(rec) {
    if (!rec || !rec.editLock) return null;
    const at = lockStampOf(rec);
    if (!at || Date.now() - at > EDIT_LOCK_MS) return null;
    return rec.editLock;
  }
  function claimEditLock(rec) {
    if (!rec) return false;
    const u = state.currentUser || {};
    const me = String(u.email || u.username || u.id || 'local');
    const cur = editLockOf(rec);
    if (cur && String(cur.by || '') && String(cur.by) !== me) {
      const who = cur.name || cur.by || 'NgÆ°á»i khÃ¡c';
      const secs = Math.max(1, Math.round((Date.now() - Number(cur.at || 0)) / 1000));
      if (typeof confirm === 'function'
        && !confirm(who + ' Ä‘ang sá»­a báº£n ghi nÃ y (' + secs + ' giÃ¢y trÆ°á»›c).\nVáº«n sá»­a? NgÆ°á»i lÆ°u sau sáº½ GHI ÄÃˆ ngÆ°á»i kia.')) return false;
    }
    rec.editLock = { by: me, name: u.fullname || u.username || '', at: Date.now() };
    return true;
  }
  function releaseEditLock(rec) { if (rec && rec.editLock) delete rec.editLock; }
  function editLockWarnHtml(rec) {
    const l = editLockOf(rec);
    if (!l) return '';
    const mins = Math.max(1, Math.round((Date.now() - Number(l.at || 0)) / 60000));
    return '<span class="sync-edit-lock" title="NgÆ°á»i khÃ¡c Ä‘ang má»Ÿ báº£n ghi nÃ y Ä‘á»ƒ sá»­a">ðŸŸ¡ ' + escTx(l.name || l.by) + ' Ä‘ang sá»­a Â· ' + mins + ' phÃºt</span>';
  }



  // Hiá»ƒn thá»‹ app + Cá»”NG KHÃ“A ÄÄ‚NG NHáº¬P (11/2026 â€” báº¯t buá»™c Ä‘Äƒng nháº­p, chá»‘t vá»›i
  // ngÆ°á»i dÃ¹ng): chÆ°a Ä‘Äƒng nháº­p â†’ giá»¯/má»Ÿ modal; chá»‰ tá»± Ä‘Ã³ng khi vá»«a THOÃT khá»i
  // cá»•ng (loginGateWasOn) â€” trÃ¡nh Ä‘Ã³ng nháº§m modal Ä‘Äƒng nháº­p Ä‘Æ°á»£c má»Ÿ tay khÃ¡c.
  function checkAuthAndRenderFirebase() {
    const gate = !state.currentUser;
    const loginModal = document.getElementById('modal-login');
    if (loginModal) {
      if (gate) loginModal.classList.add('show');
      else if (state.loginGateWasOn) loginModal.classList.remove('show');
    }
    state.loginGateWasOn = gate;
    if (state.currentUser) updateUserProfileHeader();
    renderAll();
  }
  // â”€â”€â”€ Äá»’NG Bá»˜ Dá»® LIá»†U (FIRESTORE) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  function settleInitialSync(ok) {
    if (fbInitialSyncSettled) return;
    fbInitialSyncSettled = true;
    if (fbInitialSyncResolve) fbInitialSyncResolve(!!ok);
    fbInitialSyncResolve = null;
  }
  function setupFirestoreSync() {
    if (fbUnsubDoc) return fbInitialSyncPromise || Promise.resolve(fbHasServerSnapshot);
    if (!fbInitialSyncPromise) {
      fbInitialSyncSettled = false;
      fbInitialSyncPromise = new Promise(resolve => { fbInitialSyncResolve = resolve; });
    }
    try {
      fbUnsubDoc = fbDb.collection(FB_COLL).doc(FB_DOC).onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          const fromCache = !!(snap && snap.metadata && snap.metadata.fromCache);
          if (!fromCache) {
            fbHasServerSnapshot = true;
            fbNetState = 'ok';
            fbNetCheckedAt = Date.now();
            fbLastSyncTryAt = fbNetCheckedAt;
          } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
            fbNetState = 'dead';
          }
          Promise.resolve().then(() => handleRemoteSnapshot(snap)).then(ok => {
            if (fromCache || ok === null) return;
            if (ok === false) {
              setRemoteDataWarning('ChÆ°a nháº­n Ä‘á»§ dá»¯ liá»‡u má»›i tá»« Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
              settleInitialSync(false);
              return;
            }
            if (ok !== true) return;
            setRemoteDataWarning('');
            settleInitialSync(true);
          }).catch(err => {
            console.warn('[FB] Lá»—i xá»­ lÃ½ snapshot Ä‘áº§u tiÃªn', err);
            setRemoteDataWarning('KhÃ´ng thá»ƒ Ã¡p dá»¥ng dá»¯ liá»‡u má»›i tá»« Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
            settleInitialSync(false);
          });
        },
        (err) => {
        console.warn('[FB] Lá»—i láº¯ng nghe dá»¯ liá»‡u', err);
        fbUnsubDoc = null;
        fbNetState = 'dead';
        setRemoteDataWarning('Máº¥t káº¿t ná»‘i Ä‘á»“ng bá»™ Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
        settleInitialSync(false);
        // TrÆ°á»›c Ä‘Ã¢y chá»‰ console.warn -> mÃ¡y nháº­n "mÃ¹" dá»¯ liá»‡u mÃ¢y mÃ  khÃ´ng ai hay biáº¿t
        if (Date.now() - fbListenWarnAt > 30000) {
          fbListenWarnAt = Date.now();
          showToast('Máº¥t káº¿t ná»‘i láº¯ng nghe dá»¯ liá»‡u mÃ¢y: ' + ((err && err.message) || err), 'error');
        }
        }
      );
    } catch (e) {
      console.warn('[FB] KhÃ´ng thá»ƒ Ä‘Äƒng kÃ½ láº¯ng nghe dá»¯ liá»‡u', e);
      fbUnsubDoc = null;
      fbNetState = 'dead';
      setRemoteDataWarning('KhÃ´ng thá»ƒ báº¯t Ä‘áº§u Ä‘á»“ng bá»™ Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
      settleInitialSync(false);
    }
    return fbInitialSyncPromise;
  }

  // Dá»¯ liá»‡u á»©ng dá»¥ng hiá»‡n táº¡i (toÃ n bá»™) Ä‘á»ƒ gá»­i lÃªn mÃ¢y
  function collectCloudSnapshot() {
    return {
      batches: state.batches,
      customCharts: state.customCharts,
      materialRates: state.materialRates,
      materialRecords: state.materialRecords,
      materialPlan: state.materialPlan || {},
      planningItems: state.planningItems,
      planningForecast: state.planningForecast,
      planningStock: state.planningStock,
      qcExports: state.qcExports || [],
      mechWorkPlans: state.mechWorkPlans || [],
      qcKilnReadings: state.qcKilnReadings || [],
      qcKilnThresholds: state.qcKilnThresholds || {},
      qcFinalRecords: state.qcFinalRecords || [],   // KIá»‚M SAU Sáº¢N XUáº¤T (tab QC)
      qcFinalRates: state.qcFinalRates || {},
      qcPressLogs: state.qcPressLogs || [],         // NHáº¬T KÃ THEO DÃ•I Ã‰P VÃN (tab QC â€” verdict PASS/Fail)
      x2IncidentReports: state.x2IncidentReports || [],   // PHIáº¾U BÃO CÃO Sá»° Cá» (tab CÃ´ng Äoáº¡n SX)
      rateApprovals: state.rateApprovals || [],           // PHÃŠ DUYá»†T Äá»ŠNH Má»¨C theo (xÆ°á»Ÿng, thÃ¡ng)
      sysSettings: state.sysSettings || {},               // CÃ€I Äáº¶T Há»† THá»NG (cá» + quyá»n vÃ¹ng + nháº­t kÃ½)
      pressRecords: state.pressRecords,
      pressNotes: state.pressNotes || [],
      pressInventoryAdjustments: state.pressInventoryAdjustments || [],
      hrEmployees: state.hrEmployees || [],
      hrLeaves: state.hrLeaves || [],
      hrRecruitment: state.hrRecruitment || [],
      hrPositionNeeds: state.hrPositionNeeds || [],
      hrShifts: state.hrShifts || [],
      hrAssignments: state.hrAssignments || [],
      hrPositions: state.hrPositions || [],
      hrAttendance: state.hrAttendance || [],
      hrCheckins: state.hrCheckins || [],
      hrCiAcks: state.hrCiAcks || [],
      hrPayRows: state.hrPayRows || [],
      hrPayLocks: state.hrPayLocks || [],
      hrOvertimes: state.hrOvertimes || [],
      hrWorkCalendar: state.hrWorkCalendar || {},
      hrWorkerEvaluations: state.hrWorkerEvaluations || [],
      xuong2CutRecords: state.xuong2CutRecords || [],
      xuong2BoluongRecords: state.xuong2BoluongRecords || [],
      xuong1CatOngRecords: state.xuong1CatOngRecords || [],
      xuong1SaySinhRecords: state.xuong1SaySinhRecords || [],
      xuong1BocRecords: state.xuong1BocRecords || [],
      xuong1LocOngRecords: state.xuong1LocOngRecords || [],
      xuong1CatMatRecords: state.xuong1CatMatRecords || [],
      xuong1BoRecords: state.xuong1BoRecords || [],
      xuong1PhoiSayRecords: state.xuong1PhoiSayRecords || [],
      xuong1LocThanhRecords: state.xuong1LocThanhRecords || [],
      x1NanPlans: state.x1NanPlans || [],
      x1KhoExports: state.x1KhoExports || [],   // Xuáº¥t kho thÃ nh pháº©m X1 (xuáº¥t hÃ ng / tiÃªu há»§y)
      x1Rates: state.x1Rates || { catOng: {}, saySinh: {}, boc: {}, locOng: {}, catMat: {}, bo: {}, phoiSay: {}, locThanh: {} },
      x1BoLengthOptions: state.x1BoLengthOptions || [],   // Danh má»¥c chiá»u dÃ i gá»£i Ã½ tháº» Bá»• X1 (11/2026)
      x1BoWidthOptions: state.x1BoWidthOptions || [],
      xuong2BoOngRecords: state.xuong2BoOngRecords || [],
      xuong2BaoThoRecords: state.xuong2BaoThoRecords || [],
      xuong2ChonNanThoRecords: state.xuong2ChonNanThoRecords || [],
      xuong2BulligRecords: state.xuong2BulligRecords || [],
      xuong2CatVanRecords: state.xuong2CatVanRecords || [],
      xuong2BaoVanRecords: state.xuong2BaoVanRecords || [],
      xuong2HoTroRecords: state.xuong2HoTroRecords || [],
      xuong2BaoTinhRecords: state.xuong2BaoTinhRecords || [],
      suppliers: state.suppliers || [],
      x2CapRates: state.x2CapRates || {},
      x2BoluongRates: state.x2BoluongRates || {},
      x2BoOngRates: state.x2BoOngRates || {},
      x2BaoThoRates: state.x2BaoThoRates || {},
      x2ChonNanRates: state.x2ChonNanRates || {},
      x2BulligRates: state.x2BulligRates || { gc: {}, ct: {} },
      x2CatVanRates: state.x2CatVanRates || { cat: {}, xe: {} },
      x2BaoVanRates: state.x2BaoVanRates || { bao: {}, cha: {} },
      x2SayRates: state.x2SayRates || { s1: {}, s2: {} },
      x2SayTimes: state.x2SayTimes || {},
      x2SayIncidents: state.x2SayIncidents || {},
      x2StageIncidents: state.x2StageIncidents || {},
      x2BaoTinhRates: state.x2BaoTinhRates || {},
      x2EpVanRates: state.x2EpVanRates || {},
      x2LotLocations: state.x2LotLocations || [],
      x2BaoThanhOutSizes: state.x2BaoThanhOutSizes || [],   // Cá»¡ Ä‘áº§u ra BÃ o thanh (tháº» BÃ o Tinh)
      khoNotes: state.khoNotes || [],
      x2PhuPhamRecords: state.x2PhuPhamRecords || [],
      x2Stocktakes: state.x2Stocktakes || [],
      x2YieldRates: state.x2YieldRates || {},
      history: state.history || [],
      deletedIds: state.deletedIds || {},
      updatedBy: state.currentUser ? state.currentUser.email : 'unknown',
      updatedAt: new Date().toISOString()
    };
  }

    // â”€â”€â”€ Gá»  áº¢NH BASE64 KHá»ŽI PAYLOAD MÃ‚Y â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // áº¢nh thumb JPEG base64 nhÃ©t trong materialRecords.images chiáº¿m ~674KB/800KB
  // (84% payload) vÃ  lÃ  JPEG ÄÃƒ NÃ‰N nÃªn gzip khÃ´ng thu nhá» Ä‘Æ°á»£c â†’ Má»ŒI láº§n Ä‘áº©y
  // Ä‘á»u upload ~700KB â†’ Ä‘á»“ng bá»™ cháº­m. MÃ¢y chá»‰ cáº§n ID áº£nh:
  //   Â· thumb váº«n náº±m trong localStorage mÃ¡y ghi (hiá»ƒn thá»‹ bÃ¬nh thÆ°á»ng trÃªn mÃ¡y Ä‘Ã³)
  //   Â· áº£nh full vá»‘n Ä‘Ã£ á»Ÿ kho IndexedDB (js/photo-store.js) â€” chÆ°a tá»«ng lÃªn mÃ¢y.
  // Backup Cá»¤C Bá»˜ + backup mÃ¢y NGÃ€Y váº«n dÃ¹ng collectCloudSnapshot() thuáº§n (giá»¯
  // áº£nh) â€” chá»‰ luá»“ng Äáº¨Y apps/main má»›i gá»¡ áº£nh.
  function stripMaterialPhotoPayload(records) {
    if (!Array.isArray(records)) return records || [];
    return records.map((r) => {
      if (!r || !Array.isArray(r.images) || !r.images.length) return r;
      let changed = false;
      const images = r.images.map((e) => {
        if (e && typeof e === 'object' && (e.thumb || e.full)) { changed = true; return { id: e.id || '' }; }
        return e; // áº£nh dáº¡ng chuá»—i dataURL cÅ© / entry rá»—ng: giá»¯ nguyÃªn
      });
      return changed ? Object.assign({}, r, { images }) : r;
    });
  }
  // GhÃ©p NGÆ¯á»¢C thumb tá»« báº£n ghi LOCAL trÆ°á»›c Ä‘Ã³ vÃ o báº£n ghi má»›i nháº­n tá»« mÃ¢y
  // (mÃ¢y khÃ´ng mang base64 â†’ khÃ´ng Ä‘Æ°á»£c lÃ m máº¥t hÃ¬nh Ä‘Ã£ cÃ³ trÃªn mÃ¡y nÃ y).
  // Khá»›p theo id áº£nh; entry mÃ¢y Ä‘Ã£ tá»± mang thumb (báº£n cÅ©) thÃ¬ giá»¯ nguyÃªn.
  function restoreLocalThumbs(prevRecords, nextRecords) {
    if (!Array.isArray(nextRecords) || !nextRecords.length) return nextRecords;
    const prevMap = new Map(); // recordId â†’ Map(imageId â†’ entry cÃ³ thumb)
    (Array.isArray(prevRecords) ? prevRecords : []).forEach((r) => {
      if (r && r.id && Array.isArray(r.images)) {
        const im = new Map();
        r.images.forEach((e) => { if (e && typeof e === 'object' && e.id && (e.thumb || e.full)) im.set(e.id, e); });
        if (im.size) prevMap.set(r.id, im);
      }
    });
    if (!prevMap.size) return nextRecords;
    return nextRecords.map((r) => {
      const prev = r && r.id ? prevMap.get(r.id) : null;
      if (!prev || !Array.isArray(r.images) || !r.images.length) return r;
      const images = r.images.map((e) =>
        (e && typeof e === 'object' && e.id && prev.has(e.id) && !(e.thumb || e.full))
          ? Object.assign({}, prev.get(e.id)) : e);
      return Object.assign({}, r, { images });
    });
  }
  // Payload Äáº¨Y MÃ‚Y = snapshot thuáº§n Gá»  áº£nh (materialRecords chá»‰ cÃ²n id áº£nh)
  function collectCloudPayload() {
    return Object.assign(collectCloudSnapshot(), {
      materialRecords: stripMaterialPhotoPayload(state.materialRecords || [])
    });
  }

  // LÃµi dá»¯ liá»‡u (bá» meta) Ä‘á»ƒ so sÃ¡nh â€” materialRecords so sÃ¡nh á»Ÿ dáº¡ng ÄÃƒ Gá»  áº£nh
  // (mÃ¢y khÃ´ng mang base64 nÃªn báº¯t buá»™c bá» áº£nh á»Ÿ Cáº¢ HAI phÃ­a, náº¿u khÃ´ng má»i echo
  // tá»« chÃ­nh láº§n Ä‘áº©y cá»§a mÃ¬nh Ä‘á»u bá»‹ coi lÃ  "dá»¯ liá»‡u khÃ¡c" â†’ gá»™p/váº½ láº¡i vÃ´ táº­n)
  function cloudCore(obj) {
    return JSON.stringify({
      batches: obj.batches || [], customCharts: obj.customCharts || [],
      materialRates: obj.materialRates || [], materialRecords: stripMaterialPhotoPayload(obj.materialRecords || []),
      materialPlan: obj.materialPlan || {},
      planningItems: obj.planningItems || [],
      pressNotes: obj.pressNotes || [],
      pressInventoryAdjustments: obj.pressInventoryAdjustments || [],
      planningForecast: obj.planningForecast || {}, planningStock: obj.planningStock || {},
      qcExports: obj.qcExports || [],
      mechWorkPlans: obj.mechWorkPlans || [],
      qcKilnReadings: obj.qcKilnReadings || [],
      qcKilnThresholds: obj.qcKilnThresholds || {},
      qcFinalRecords: obj.qcFinalRecords || [],   // KIá»‚M SAU Sáº¢N XUáº¤T (tab QC)
      qcFinalRates: obj.qcFinalRates || {},
      qcPressLogs: obj.qcPressLogs || [],         // NHáº¬T KÃ THEO DÃ•I Ã‰P VÃN (tab QC â€” verdict PASS/Fail)
      x2IncidentReports: obj.x2IncidentReports || [],   // PHIáº¾U BÃO CÃO Sá»° Cá» (tab CÃ´ng Äoáº¡n SX)
      rateApprovals: obj.rateApprovals || [],           // PHÃŠ DUYá»†T Äá»ŠNH Má»¨C theo (xÆ°á»Ÿng, thÃ¡ng)
      sysSettings: obj.sysSettings || {},
      pressRecords: obj.pressRecords || [],
      hrEmployees: obj.hrEmployees || [], hrLeaves: obj.hrLeaves || [], hrRecruitment: obj.hrRecruitment || [],
      hrPositionNeeds: obj.hrPositionNeeds || [],
      hrShifts: obj.hrShifts || [],
      hrAssignments: obj.hrAssignments || [],
      hrPositions: obj.hrPositions || [], hrAttendance: obj.hrAttendance || [], hrCheckins: obj.hrCheckins || [],
      hrCiAcks: obj.hrCiAcks || [],
      hrPayRows: obj.hrPayRows || [], hrPayLocks: obj.hrPayLocks || [],
      hrOvertimes: obj.hrOvertimes || [],
      hrWorkCalendar: obj.hrWorkCalendar || {},
      hrWorkerEvaluations: obj.hrWorkerEvaluations || [],
      xuong2CutRecords: obj.xuong2CutRecords || [],
      xuong2BoluongRecords: obj.xuong2BoluongRecords || [],
      xuong1CatOngRecords: obj.xuong1CatOngRecords || [],
      xuong1SaySinhRecords: obj.xuong1SaySinhRecords || [],
      xuong1BocRecords: obj.xuong1BocRecords || [],
      xuong1LocOngRecords: obj.xuong1LocOngRecords || [],
      xuong1CatMatRecords: obj.xuong1CatMatRecords || [],
      xuong1BoRecords: obj.xuong1BoRecords || [],
      xuong1PhoiSayRecords: obj.xuong1PhoiSayRecords || [],
      xuong1LocThanhRecords: obj.xuong1LocThanhRecords || [],
      x1NanPlans: obj.x1NanPlans || [],
      x1KhoExports: obj.x1KhoExports || [],   // Xuáº¥t kho thÃ nh pháº©m X1 (xuáº¥t hÃ ng / tiÃªu há»§y)
      x1Rates: obj.x1Rates || { catOng: {}, saySinh: {}, boc: {}, locOng: {}, catMat: {}, bo: {}, phoiSay: {}, locThanh: {} },
      x1BoLengthOptions: obj.x1BoLengthOptions || [],
      x1BoWidthOptions: obj.x1BoWidthOptions || [],
      xuong2BoOngRecords: obj.xuong2BoOngRecords || [],
      xuong2BaoThoRecords: obj.xuong2BaoThoRecords || [],
      xuong2ChonNanThoRecords: obj.xuong2ChonNanThoRecords || [],
      xuong2BulligRecords: obj.xuong2BulligRecords || [],
      xuong2CatVanRecords: obj.xuong2CatVanRecords || [],
      xuong2BaoVanRecords: obj.xuong2BaoVanRecords || [],
      xuong2HoTroRecords: obj.xuong2HoTroRecords || [],
      xuong2BaoTinhRecords: obj.xuong2BaoTinhRecords || [],
      suppliers: obj.suppliers || [],
      x2CapRates: obj.x2CapRates || {},
      x2BoluongRates: obj.x2BoluongRates || {},
      x2BoOngRates: obj.x2BoOngRates || {},
      x2BaoThoRates: obj.x2BaoThoRates || {},
      x2ChonNanRates: obj.x2ChonNanRates || {},
      x2BulligRates: obj.x2BulligRates || { gc: {}, ct: {} },
      x2CatVanRates: obj.x2CatVanRates || { cat: {}, xe: {} },
      x2BaoVanRates: obj.x2BaoVanRates || { bao: {}, cha: {} },
      x2SayRates: obj.x2SayRates || { s1: {}, s2: {} },
      x2SayTimes: obj.x2SayTimes || {},
      x2SayIncidents: obj.x2SayIncidents || {},
      x2StageIncidents: obj.x2StageIncidents || {},
      x2BaoTinhRates: obj.x2BaoTinhRates || {},
      x2EpVanRates: obj.x2EpVanRates || {},
      x2LotLocations: obj.x2LotLocations || [],
      x2BaoThanhOutSizes: obj.x2BaoThanhOutSizes || [],   // Cá»¡ Ä‘áº§u ra BÃ o thanh (tháº» BÃ o Tinh)
      khoNotes: obj.khoNotes || [],
      x2PhuPhamRecords: obj.x2PhuPhamRecords || [],
      x2Stocktakes: obj.x2Stocktakes || [],
      x2YieldRates: obj.x2YieldRates || {},
      history: obj.history || [],
      deletedIds: obj.deletedIds || {}
    });
  }

  // â”€â”€â”€ Gá»˜P Dá»® LIá»†U Tá»ª MÃ‚Y (chá»‘ng máº¥t báº£n ghi khi nhiá»u mÃ¡y cÃ¹ng nháº­p) â”€â”€
  // Dáº¥u thá»i gian so sÃ¡nh báº£n ghi (Æ°u tiÃªn updatedAt)
  function recStamp(r) {
    return String((r && (r.updatedAt || r.createdAt)) || '');
  }
  // BÄƒm Ná»˜I DUNG 1 báº£n ghi â€” biáº¿t "Ä‘Ã£ Ä‘á»•i hay chÆ°a" Ká»‚ Cáº¢ khi báº£n ghi thiáº¿u
  // updatedAt (nhiá»u module cÅ© chá»‰ ghi createdAt â†’ sá»­a xong má»‘c thá»i gian váº«n y
  // nguyÃªn, náº¿u chá»‰ so má»‘c sáº½ KHÃ”NG BAO GIá»œ phÃ¡t hiá»‡n Ä‘Æ°á»£c báº£n sá»­a).
  // âš  CHUáº¨N HOÃ THá»¨ Tá»° KHÃ“A (12/11/2026): trÆ°á»›c Ä‘Ã¢y dÃ¹ng JSON.stringify thÃ´
  // nÃªn HAI báº£n ghi CÃ™NG Ná»˜I DUNG nhÆ°ng lá»‡ch thá»© tá»± khÃ³a (báº£n Ä‘i vÃ²ng qua mÃ¢y
  // JSON.parse so vá»›i báº£n dá»±ng táº¡i mÃ¡y) bá»‹ coi lÃ  KHÃC NHAU â†’ (a) dirtyDomains()
  // bÃ¡o "chÆ°a Ä‘áº©y" mÃ£i mÃ£i, (b) stripDirtyFromRemote ghi XUNG Äá»˜T GIáº¢ dÃ¹ hai bÃªn
  // in giá»‘ng há»‡t (Ä‘Ãºng lá»—i ngÆ°á»i dÃ¹ng bÃ¡o: sá»• xung Ä‘á»™t nÃ o cÅ©ng tháº¥y 2 báº£n
  // "Báº£n trÃªn MÃY" / "Báº£n trÃªn MÃ‚Y" giá»‘ng nhau). Nay bÄƒm theo khÃ³a ÄÃƒ Sáº®P nÃªn
  // thá»© tá»± khÃ³a khÃ´ng cÃ²n áº£nh hÆ°á»Ÿng.
  function canonicalJson(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v) || 'null';
    if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
    const keys = Object.keys(v).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  }
  function recHashOf(r) {
    try { return hashStr(canonicalJson(r)); } catch (e) { return '!'; }
  }
  // Hai báº£n ghi cÃ³ CÃ˜NG Ná»˜I DUNG khÃ´ng (khÃ´ng phÃ¢n biá»‡t thá»© tá»± khÃ³a) â€” dÃ¹ng Ä‘á»ƒ
  // KHÃ”NG ghi xung Ä‘á»™t khi thá»±c cháº¥t hai bÃªn Ä‘Ã£ giá»‘ng nhau.
  function recSame(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    return recHashOf(a) === recHashOf(b);
  }
  // So sÃ¡nh 2 báº£n ghi: >0 = a Má»šI HÆ N b.
  // Thá»© tá»±: updatedAt/createdAt â†’ rev (náº¿u cÃ³) â†’ bÄƒm ná»™i dung. BÄƒm ná»™i dung cho
  // káº¿t quáº£ GIá»NG NHAU trÃªn má»i mÃ¡y nÃªn 2 mÃ¡y luÃ´n há»™i tá»¥ vá» CÃ™NG má»™t báº£n ghi
  // (trÆ°á»›c Ä‘Ã¢y hÃ²a má»‘c thÃ¬ "mÃ¡y nÃ o giá»¯ mÃ¡y náº¥y" â†’ dá»¯ liá»‡u 2 mÃ¡y mÃ£i khÃ¡c nhau).
  function recCompare(a, b) {
    const sa = recStamp(a), sb = recStamp(b);
    if (sa !== sb) return sa > sb ? 1 : -1;
    const ra = Number((a && a.rev) || 0), rb = Number((b && b.rev) || 0);
    if (ra !== rb) return ra > rb ? 1 : -1;
    const ha = recHashOf(a), hb = recHashOf(b);
    if (ha === hb) return 0;
    return ha > hb ? 1 : -1;
  }
  // â”€â”€â”€ Sá»” Äá»’NG Bá»˜ Cá»¤C Bá»˜: base (Ä‘Ã£ Ä‘á»“ng bá»™) Â· dirty (chÆ°a Ä‘áº©y) Â· xung Ä‘á»™t â”€â”€
  // base[miá»n][id] = bÄƒm báº£n ghi táº¡i láº§n Ä‘á»“ng bá»™ gáº§n nháº¥t. Báº£n ghi hiá»‡n táº¡i cÃ³
  // bÄƒm KHÃC base â‡’ mÃ¡y nÃ y cÃ³ thay Ä‘á»•i CHÆ¯A lÃªn mÃ¢y (dirty) â‡’ lÃºc nháº­n mÃ¢y pháº£i
  // GIá»® báº£n mÃ¡y + ghi xung Ä‘á»™t, lÃºc Ä‘áº©y chá»‰ gá»­i Ä‘Ãºng báº£n ghi Ä‘Ã³.
  function loadSyncState() {
    if (fbSyncState) return fbSyncState;
    let o = null;
    try { o = JSON.parse(localStorage.getItem(SYNC_STATE_KEY) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') o = {};
    if (!o.base || typeof o.base !== 'object') o.base = {};
    if (!Array.isArray(o.conflicts)) o.conflicts = [];
    // DÃ²ng ÄÃƒ Xá»¬ LÃ khÃ´ng cáº§n giá»¯ trong bá»™ nhá»› (chá»‰ lÃ m phÃ¬nh key). Lá»c ngay
    // khi Ä‘á»c; láº§n saveSyncState() káº¿ tiáº¿p sáº½ ghi báº£n thu gá»n xuá»‘ng mÃ¡y.
    if (o.conflicts.some(c => !c || c.resolved)) o.conflicts = o.conflicts.filter(c => c && !c.resolved);
    if (typeof o.lastRev !== 'number') o.lastRev = -1;
    if (typeof o.lastSyncedAt !== 'string') o.lastSyncedAt = '';
    if (typeof o.pendingSince !== 'number') o.pendingSince = 0;
    fbSyncState = o;
    return fbSyncState;
  }
  function saveSyncState() {
    if (!fbSyncState) return;
    try { localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(fbSyncState)); return; } catch (e) { /* thá»­ thu gá»n rá»“i ghi láº¡i */ }
    // Bá»™ nhá»› Ä‘áº§y: LOáº I dÃ²ng Ä‘Ã£ xá»­ lÃ½ + bá»›t dÃ²ng cÅ© nháº¥t rá»“i thá»­ láº¡i. TrÆ°á»›c Ä‘Ã¢y
    // báº¯t lá»—i xong Bá»Ž QUáº N im láº·ng â†’ `base` (dá»¯ liá»‡u tá»‘i háº£o) khÃ´ng bao giá» lÆ°u
    // Ä‘Æ°á»£c vÃ  ngÆ°á»i dÃ¹ng báº¥m "XÃ³a sá»• xung Ä‘á»™t" khÃ´ng cÃ³ tÃ¡c dá»¥ng sau khi táº£i láº¡i.
    try {
      const st = fbSyncState;
      const live = (st.conflicts || []).filter(c => c && !c.resolved);
      st.conflicts = live.slice(-Math.max(10, Math.floor(SYNC_CONFLICT_LIMIT / 2)));
      localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(st));
      return;
    } catch (e2) { /* váº«n khÃ´ng Ä‘á»§ chá»— */ }
    // CÃ¹ng cáº¡n: bÃ¡o 1 láº§n cho ngÆ°á»i dÃ¹ng biáº¿t (khÃ´ng im láº·ng nhÆ° trÆ°á»›c)
    if (Date.now() - fbSyncWarnAt > 60000) {
      fbSyncWarnAt = Date.now();
      try { showToast('Bá»™ nhá»› trÃ¬nh duyá»‡t gáº§n Ä‘áº§y nÃªn sá»• Ä‘á»“ng bá»™ chÆ°a lÆ°u Ä‘Æ°á»£c. HÃ£y sao lÆ°u JSON rá»“i xÃ³a bá»›t dá»¯ liá»‡u cÅ©.', 'error'); } catch (e3) {}
      console.warn('[FB] KhÃ´ng ghi Ä‘Æ°á»£c sá»• Ä‘á»“ng bá»™ cá»¥c bá»™ (bá»™ nhá»› Ä‘áº§y).');
    }
  }
  // MÃ£ mÃ¡y (chá»‰ Ä‘á»ƒ cháº©n Ä‘oÃ¡n â€” KHÃ”NG báº¯t buá»™c trÃªn báº£n ghi)
  function deviceId() {
    let d = '';
    try { d = localStorage.getItem(SYNC_DEVICE_KEY) || ''; } catch (e) { d = ''; }
    if (!d) {
      d = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem(SYNC_DEVICE_KEY, d); } catch (e) { /* bá» qua */ }
    }
    return d;
  }
  // ChÆ°a cÃ³ áº£nh chá»¥p base (láº§n Ä‘áº§u sau khi cáº­p nháº­t) â†’ dÃ¹ng luáº­t cÅ© (so bÄƒm tá»«ng
  // miá»n vá»›i má»¥c lá»¥c mÃ¢y) Ä‘á»ƒ khÃ´ng Ä‘áº©y thá»«a toÃ n bá»™ dá»¯ liá»‡u.
  function hasSyncBase() {
    const st = loadSyncState();
    return !!(st.base && Object.keys(st.base).length);
  }
  function jsonPreview(v) {
    let s = '';
    try { s = JSON.stringify(v); } catch (e) { s = ''; }
    return s.length > SYNC_PREVIEW_LIMIT ? s.slice(0, SYNC_PREVIEW_LIMIT) + 'â€¦' : s;
  }
  // Ghi 1 dÃ²ng XUNG Äá»˜T (cÃ¹ng báº£n ghi/1 miá»n thÃ¬ GHI ÄÃˆ dÃ²ng cÅ© chÆ°a xá»­ lÃ½)
  // âš  Chá»‰ ghi khi hai báº£n THá»°C Sá»° khÃ¡c nhau (so ná»™i dung chuáº©n hÃ³a) â€” trÆ°á»›c Ä‘Ã¢y
  // so bÄƒm JSON.stringify thÃ´ nÃªn lá»‡ch thá»© tá»± khÃ³a cÅ©ng sinh xung Ä‘á»™t giáº£.
  function recordSyncConflict(domain, recId, localRec, remoteRec) {
    if (localRec && remoteRec && recSame(localRec, remoteRec)) return;   // hai bÃªn Ä‘Ã£ giá»‘ng nhau â†’ khÃ´ng pháº£i xung Ä‘á»™t
    const st = loadSyncState();
    const key = String(domain) + '|' + String(recId);
    const list = Array.isArray(st.conflicts) ? st.conflicts.slice() : [];
    const idx = list.findIndex(c => c && c.key === key && !c.resolved);
    const row = {
      id: 'sc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      key, domain, recId,
      kind: Array.isArray(state[domain]) ? 'array' : 'dict',
      at: new Date().toISOString(),
      localStamp: recStamp(localRec), remoteStamp: recStamp(remoteRec),
      localPreview: jsonPreview(localRec), remotePreview: jsonPreview(remoteRec),
      resolved: false
    };
    if (idx >= 0) list[idx] = row; else list.push(row);
    // DÃ²ng Ä‘Ã£ xá»­ lÃ½ KHÃ”NG cÃ²n giá»¯ láº¡i (chá»‰ giá»¯ tá»‘i Ä‘a SYNC_CONFLICT_LIMIT dÃ²ng
    // CHÆ¯A xá»­ lÃ½) â†’ sá»• khÃ´ng phÃ¬nh vÃ´ háº¡n vÃ  khÃ´ng chiáº¿m bá»™ nhá»› trÃ¬nh duyá»‡t.
    st.conflicts = list.filter(c => c && !c.resolved).slice(-SYNC_CONFLICT_LIMIT);
    saveSyncState();
  }
  // Dá»n dÃ²ng xung Ä‘á»™t ÄÃƒ Há»˜I Tá»¤: báº£n ghi (domain, recId) giá» Ä‘Ã£ khá»›p báº£n mÃ¢y
  // (bÄƒm miá»n cá»¥c bá»™ == bÄƒm miá»n mÃ¢y gáº§n nháº¥t) thÃ¬ coi nhÆ° Ä‘Ã£ xá»­ lÃ½ â†’ bá» khá»i
  // sá»•. Gá»i trong captureSyncBase() (sau má»—i láº§n Ä‘á»“ng bá»™/push thÃ nh cÃ´ng) nÃªn
  // sá»• luÃ´n pháº£n Ã¡n Ä‘Ãºng cÃ¡c lá»‡ch THá»°C Sá»° cÃ²n láº¡i.
  function pruneConvergedConflicts() {
    const st = loadSyncState();
    const list = (st.conflicts || []).filter(c => c && !c.resolved);
    if (!list.length) return 0;
    const localH = localHashesNow(true);
    const remoteH = fbRemoteDomainHashes || null;
    if (!remoteH) return 0;
    let dropped = 0;
    const keep = [];
    list.forEach((c) => {
      const inSync = localH[c.domain] !== undefined && localH[c.domain] === remoteH[c.domain];
      if (inSync) { c.resolved = true; c.resolvedAuto = true; dropped++; }
      else keep.push(c);
    });
    if (dropped) {
      st.conflicts = keep;
      saveSyncState();
    }
    return dropped;
  }
  function syncConflicts() {
    const st = loadSyncState();
    return (st.conflicts || []).filter(c => c && !c.resolved);
  }
  function syncConflictCount() {
    return syncConflicts().length;
  }
  function clearSyncConflict(id) {
    const st = loadSyncState();
    // LOáº I Háº²N dÃ²ng khá»i sá»• (trÆ°á»›c Ä‘Ã¢y chá»‰ gáº¯n cá» resolved rá»“i váº«n giá»¯ trong
    // localStorage â†’ key phÃ¬nh vÃ´ háº¡n vÃ  bá»™ nhá»› trÃ¬nh duyá»‡t bá»‹ chiáº¿m).
    st.conflicts = (st.conflicts || []).filter(c => !(c && c.id === id));
    saveSyncState();
    return st.conflicts.filter(c => c && !c.resolved).length;
  }
  function clearAllSyncConflicts() {
    const st = loadSyncState();
    st.conflicts = [];
    saveSyncState();
    return 0;
  }
  // Chá»¥p áº£nh "Ä‘Ã£ Ä‘á»“ng bá»™" tá»« 1 object dá»¯ liá»‡u (máº·c Ä‘á»‹nh = dá»¯ liá»‡u mÃ¡y hiá»‡n táº¡i).
  // keepDirtyOf = báº£n Ä‘á»“ dirty CHá»¤P TRÆ¯á»šC khi gá»™p mÃ¢y: cÃ¡c báº£n ghi Ä‘Ã³ giá»¯ nguyÃªn
  // má»¥c base CÅ¨ Ä‘á»ƒ váº«n Ä‘Æ°á»£c coi lÃ  "chÆ°a Ä‘áº©y" (khÃ´ng bá»‹ Ä‘Ã¡nh dáº¥u nháº§m lÃ  Ä‘Ã£ Ä‘á»“ng bá»™).
  function captureSyncBase(obj, keepDirtyOf) {
    const st = loadSyncState();
    const snap = obj || collectCloudPayload();
    const oldBase = st.base || {};
    const keep = keepDirtyOf || {};
    const base = {};
    for (const k of Object.keys(snap)) {
      if (DELTA_META_KEYS[k]) continue;
      const v = snap[k];
      if (Array.isArray(v)) {
        const m = {};
        v.forEach((r) => { if (r && r.id) m[r.id] = recHashOf(r); });
        const kd = keep[k];
        if (kd && kd.kind === 'array' && Array.isArray(kd.ids)) {
          kd.ids.forEach((id) => {
            if (!(id in m)) return;
            const old = (oldBase[k] || {})[id];
            if (old === undefined) delete m[id]; else m[id] = old;
          });
        }
        base[k] = m;
      } else if (v && typeof v === 'object') {
        const m = {};
        Object.keys(v).forEach((kk) => { m[kk] = hashStr(JSON.stringify(v[kk])); });
        const kd = keep[k];
        if (kd && kd.kind === 'dict' && Array.isArray(kd.keys)) {
          kd.keys.forEach((kk) => {
            if (!(kk in m)) return;
            const old = (oldBase[k] || {})[kk];
            if (old === undefined) delete m[kk]; else m[kk] = old;
          });
        }
        base[k] = m;
      }
    }
    st.base = base;
    saveSyncState();
    // Dá»n dÃ²ng xung Ä‘á»™t Ä‘Ã£ há»™i tá»¥ (báº£n ghi giá» khá»›p mÃ¢y) â€” khÃ´ng Ä‘á»ƒ sá»• tÃ­ch
    // nhá»¯ng dÃ²ng "cháº¿t" khiáº¿n ngÆ°á»i dÃ¹ng tÆ°á»Ÿng cÃ²n lá»‡ch.
    try { pruneConvergedConflicts(); } catch (e) { /* bá» qua */ }
    return base;
  }
  // Miá»n/báº£n ghi mÃ¡y nÃ y ÄÃƒ Äá»”I nhÆ°ng CHÆ¯A lÃªn mÃ¢y
  function dirtyDomains() {
    const st = loadSyncState();
    const base = st.base || {};
    const snap = collectCloudPayload();
    const out = {};
    // CHÆ¯A CÃ“ BASE (mÃ¡y má»›i Â· vá»«a xoÃ¡ cache Â· vá»«a phá»¥c há»“i backup) KHÃ”NG Ä‘Æ°á»£c coi
    // lÃ  "khÃ´ng cÃ³ gÃ¬ báº©n": náº¿u váº­y lá»›p báº£o vá»‡ báº£n-sá»­a-chÆ°a-Ä‘áº©y bá»‹ vÃ´ hiá»‡u vÃ 
    // báº£n ghi cá»§a mÃ¡y cÃ³ thá»ƒ bá»‹ báº£n mÃ¢y cÅ© cuá»‘n máº¥t. Nay coi Má»ŒI báº£n ghi hiá»‡n cÃ³
    // lÃ  "chÆ°a Ä‘áº©y" cho tá»›i láº§n captureSyncBase() káº¿ tiáº¿p.
    const hasBase = Object.keys(base).length > 0;
    for (const k of Object.keys(snap)) {
      if (DELTA_META_KEYS[k]) continue;
      const v = snap[k];
      const b = base[k] || null;
      if (Array.isArray(v)) {
        const ids = [];
        v.forEach((r) => { if (r && r.id && (!hasBase || !b || b[r.id] !== recHashOf(r))) ids.push(r.id); });
        if (ids.length) out[k] = { kind: 'array', ids };
      } else if (v && typeof v === 'object') {
        const keys = Object.keys(v).filter((kk) => !hasBase || !b || b[kk] !== hashStr(JSON.stringify(v[kk])));
        if (keys.length) out[k] = { kind: 'dict', keys };
      }
    }
    return out;
  }
  // Bá»Ž khá»i báº£n mÃ¢y nhá»¯ng báº£n ghi mÃ¡y Ä‘ang DIRTY (giá»¯ báº£n mÃ¡y) + ghi sá»• xung Ä‘á»™t.
  // Nhá» váº­y hÃ m gá»™p cÅ© (mergeById/mergeAddMissing) KHÃ”NG thá»ƒ ghi Ä‘Ã¨ báº£n sá»­a chÆ°a Ä‘áº©y.
  function stripDirtyFromRemote(remote, dirtyMap) {
    if (!remote || typeof remote !== 'object' || !dirtyMap) return remote;
    let touched = false;
    const out = Object.assign({}, remote);
    for (const k of Object.keys(dirtyMap)) {
      if (!(k in out) || out[k] === undefined || out[k] === null) continue;
      const d = dirtyMap[k];
      if (!d) continue;
      if (d.kind === 'array' && Array.isArray(out[k])) {
        const keep = new Set(d.ids);
        const kept = out[k].filter(r => r && r.id && keep.has(r.id));
        if (!kept.length) continue;
        const localArr = Array.isArray(state[k]) ? state[k] : [];
        kept.forEach((r) => {
          const cur = localArr.find(x => x && x.id === r.id);
          // Chá»‰ ghi xung Ä‘á»™t khi hai báº£n THá»°C Sá»° khÃ¡c ná»™i dung (recSame Ä‘Ã£ chuáº©n
          // hÃ³a thá»© tá»± khÃ³a) â€” trÆ°á»›c Ä‘Ã¢y so bÄƒm thÃ´ nÃªn báº£n "Ä‘i vÃ²ng mÃ¢y" bá»‹ coi
          // lÃ  khÃ¡c báº£n táº¡i mÃ¡y dÃ¹ giá»‘ng há»‡t â‡’ sá»• xung Ä‘á»™t Ä‘áº§y dÃ²ng vÃ´ nghÄ©a.
          if (cur && !recSame(cur, r)) recordSyncConflict(k, r.id, cur, r);
        });
        out[k] = out[k].filter(r => !r || !r.id || !keep.has(r.id));
        touched = true;
      } else if (d.kind === 'dict' && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        const o = Object.assign({}, out[k]);
        let hit = false;
        d.keys.forEach((kk) => { if (kk in o) { delete o[kk]; hit = true; } });
        if (hit) { out[k] = o; touched = true; }
      }
    }
    return touched ? out : remote;
  }
  // Gá»™p 2 danh sÃ¡ch theo id: báº£n ghi chá»‰ cÃ³ á»Ÿ má»™t phÃ­a váº«n Ä‘Æ°á»£c giá»¯ láº¡i;
  // trÃ¹ng id -> báº£n Má»šI HÆ N tháº¯ng (recCompare: má»‘c thá»i gian â†’ rev â†’ bÄƒm ná»™i dung).
  function mergeById(localArr, incomingArr) {
    const local = Array.isArray(localArr) ? localArr : [];
    const incoming = Array.isArray(incomingArr) ? incomingArr : [];
    const map = new Map();
    const localNoIdKeys = new Set();
    const incomingNoId = [];
    for (const r of local) {
      if (!r) continue;
      if (!r.id) { localNoIdKeys.add(JSON.stringify(r)); continue; }
    }
    for (const r of incoming) {
      if (!r) continue;
      if (!r.id) {
        // báº£n ngoÃ i khÃ´ng cÃ³ id: chá»‰ nháº­n náº¿u mÃ¡y chÆ°a cÃ³ báº£n y há»‡t (trÃ¡nh nhÃ¢n Ä‘Ã´i)
        const key = JSON.stringify(r);
        if (!localNoIdKeys.has(key)) { incomingNoId.push(r); localNoIdKeys.add(key); }
        continue;
      }
      const cur = map.get(r.id);
      if (!cur || recCompare(r, cur) > 0) map.set(r.id, r);
    }
    for (const r of local) {
      if (!r || !r.id) continue;
      const cur = map.get(r.id);
      if (!cur || recCompare(r, cur) > 0) map.set(r.id, r);
    }
    return [...incomingNoId, ...map.values()];
  }
  // Chá»‰ Bá»” SUNG báº£n ghi mÃ  mÃ¡y CHÆ¯A cÃ³ (khÃ´ng Ä‘á»¥ng báº£n trÃ¹ng id) - dÃ¹ng trÆ°á»›c khi
  // Ä‘áº©y mÃ¡y lÃªn mÃ¢y Ä‘á»ƒ khÃ´ng bao giá» xÃ³a máº¥t dá»¯ liá»‡u ngÆ°á»i khÃ¡c vá»«a thÃªm trÃªn mÃ¢y.
  function mergeAddMissing(localArr, incomingArr) {
    const local = Array.isArray(localArr) ? localArr : [];
    const incoming = Array.isArray(incomingArr) ? incomingArr : [];
    const ids = new Set(local.filter(r => r && r.id).map(r => r.id));
    const add = incoming.filter(r => r && r.id && !ids.has(r.id));
    return add.length ? [...local, ...add] : local;
  }
// Gộp cấu hình ca làm việc (hrShifts): giữ tất cả bản lịch sử (versions) từ
// cả hai phía, deduplicate theo effectiveFrom; bản hiện hành = bản có
// effectiveFrom mới nhất (hoặc updatedAt mới nhất nếu bằng). Tránh việc bản
// mây có mốc cũ nhưng updatedAt mới ghi đè toàn bộ bản máy (loại mất versions
// + giờ ca đã cài) — chính là lỗi "cài giờ xong sau một thời gian quay lại mặc định".
function mergeHrShifts(localArr, remoteArr) {
  const local = Array.isArray(localArr) ? localArr : [];
  const remote = Array.isArray(remoteArr) ? remoteArr : [];
  const map = new Map();
  for (const r of local) { if (r && r.id) map.set(r.id, { ...r }); }
  const toVersion = (r) => ({
    effectiveFrom: r.effectiveFrom,
    type: r.type,
    shifts: r.shifts,
    note: r.note || '',
    by: r.updatedByName || '',
    at: r.updatedAt || ''
  });
  for (const r of remote) {
    if (!r || !r.id) continue;
    const cur = map.get(r.id);
    if (!cur) { map.set(r.id, { ...r }); continue; }
    const byFrom = new Map();
    const addV = (arr) => {
      (Array.isArray(arr) ? arr : []).forEach(v => {
        if (v && v.effectiveFrom) byFrom.set(String(v.effectiveFrom), v);
      });
    };
    addV(cur.versions);
    addV(r.versions);
    addV([toVersion(cur), toVersion(r)]);
    const curFrom = String(cur.effectiveFrom || '');
    const rFrom = String(r.effectiveFrom || '');
    const curStamp = cur.updatedAt || cur.createdAt || '';
    const rStamp = r.updatedAt || r.createdAt || '';
    const current = (rFrom > curFrom || (rFrom === curFrom && rStamp > curStamp)) ? r : cur;
    map.set(r.id, {
      ...current,
      id: r.id,
      versions: [...byFrom.values()].sort((a, b) => String(a.effectiveFrom || '').localeCompare(String(b.effectiveFrom || ''))),
      updatedAt: curStamp > rStamp ? curStamp : rStamp,
    });
  }
  return [...map.values()];
}

  // Gá»™p dict theo khÃ³a trÃªn cÃ¹ng (planningForecast / planningStock: { nÄƒm: {...} })
  function mergeKeyedDict(localObj, remoteObj) {
    const out = Object.assign({}, (localObj && typeof localObj === 'object') ? localObj : {});
    const src = (remoteObj && typeof remoteObj === 'object') ? remoteObj : {};
    for (const k of Object.keys(src)) if (!(k in out)) out[k] = src[k];
    return out;
  }
  // Gá»™p dict MÃ‚Y THáº®NG tá»«ng khÃ³a (giá»¯ thÃªm khÃ³a chá»‰ mÃ¡y nÃ y cÃ³) â€” dÃ¹ng khi
  // NHáº¬N dá»¯ liá»‡u mÃ¢y cho cÃ¡c miá»n Äá»ŠNH Má»¨C/GIá»œ Sá»° Cá». Báº£n cÅ© cá»§a mergeKeyedDict
  // "mÃ¡y tháº¯ng" khiáº¿n sá»‘ Ä‘á»‹nh má»©c mÃ¡y khÃ¡c khÃ´ng bao giá» Ä‘Æ°á»£c cáº­p nháº­t.
  function mergeDictRemoteWins(localObj, remoteObj) {
    const out = Object.assign({}, (localObj && typeof localObj === 'object') ? localObj : {});
    const src = (remoteObj && typeof remoteObj === 'object') ? remoteObj : {};
    for (const k of Object.keys(src)) out[k] = src[k];
    return out;
  }
  // Danh sÃ¡ch MIá»€N Äá»ŠNH Má»¨C â€” CHá»ˆ ngÆ°á»i cÃ³ quyá»n sá»­a Ä‘á»‹nh má»©c má»›i Ä‘Æ°á»£c GHI
  // cÃ¡c miá»n nÃ y lÃªn mÃ¢y (tÆ°á»ng lá»­a: mÃ¡y khÃ¡c cÃ³ sá»‘ cÅ© trong localStorage sáº½
  // khÃ´ng thá»ƒ Ä‘Ã¨ sá»‘ cá»§a admin â€” xem shieldRateDomainsForPush).
  const RATE_DOMAINS = new Set([
    'materialRates',      // Äá»‹nh Má»©c NguyÃªn Váº­t Liá»‡u (tab Káº¿ Hoáº¡ch)
    'qcFinalRates',       // Äá»‹nh má»©c Kiá»ƒm Sau Sáº£n Xuáº¥t (tab QC)
    'x2CapRates',         // Cáº¯t Chá»n (kg/h)
    'x2BoluongRates',     // Bá»‘c Luá»“ng (kg/h)
    'x2BoOngRates',       // Bá»• á»ng (kg/h)
    'x2BaoThoRates',      // Cháº¡y MÃ¡y BÃ o ThÃ´ (thanh/h)
    'x2ChonNanRates',     // Chá»n Nan ThÃ´ (thanh/h)
    'x2BaoTinhRates',     // BÃ o Tinh / Háº¡ cáº¥p / BÃ o thanh (thanh/h)
    'x2BulligRates',      // Bullig Gia cÃ´ng + Chá»n thanh (thanh/h)
    'x2CatVanRates',      // Cáº¯t VÃ¡n: Cáº¯t vÃ¡n (táº¥m/h) + Xáº» thanh (thanh/h)
    'x2BaoVanRates',      // BÃ o VÃ¡n: BÃ o + ChÃ  thÃ¹ng (cáº£ 2 táº¥m/h)
    'x2SayRates',         // Thá»i gian 1 láº§n than hÃ³a (phÃºt/mÂ³)
    'x2EpVanRates',       // Ã‰p VÃ¡n (mÂ³/h)
    'sysSettings'         // CÃ€I Äáº¶T Há»† THá»NG â€” chá»‰ admin ghi
    , 'x1Rates'           // XÆ°á»Ÿng 1: Cáº¯t á»ng Â· Sáº¥y Sinh Â· Bá»‘c (kg/h)
    , 'x2YieldRates'      // Äá»‹nh má»©c Tá»¶ Lá»† thu há»“i (%) â€” tháº» Phá»¥ Pháº©m & CÃ¢n Äá»‘i
  ]);

  // â”€â”€â”€ Cá»œ "CÃ“ THAY Äá»”I Cá»¤C Bá»˜ CHÆ¯A LÃŠN MÃ‚Y" (lÆ°u xuá»‘ng mÃ¡y) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Khi NHáº¬N mÃ¢y mÃ  cá» nÃ y Báº¬T â†’ mÃ¡y Ä‘ang giá»¯ báº£n mÃ¬nh Vá»ªA Sá»¬A chÆ°a ká»‹p Ä‘áº©y
  // (sá»­a khi offline, Ä‘ang chá» debounce) â†’ GIá»® giÃ¡ trá»‹ mÃ¡y, Ä‘á»«ng Ä‘á»ƒ mÃ¢y cuá»‘n
  // máº¥t. Cá» Ä‘Æ°á»£c LÆ¯U localStorage nÃªn Táº¢I Láº I TRANG váº«n nhá»›. Chá»‰ Ä‘áº·t khi
  // ngÆ°á»i dÃ¹ng CÃ“ QUYá»€N Ä‘áº©y â€” mÃ¡y chá»‰-xem khÃ´ng bao giá» Ä‘áº·t â†’ luÃ´n nháº­n Ä‘á»‹nh
  // má»©c má»›i tá»« mÃ¢y (Ä‘Ãºng vai trÃ² mÃ¡y xem).
  const PENDING_LOCAL_KEY = 'bamboo_tracker_cloud_pending_v1';
  let fbPendingLocal = null;
  let fbPendingStoreWarnAt = 0;
  function warnPendingStoreFailure(message, error) {
    console.error('[FB] ' + message, error);
    if (Date.now() - fbPendingStoreWarnAt < 30000) return;
    fbPendingStoreWarnAt = Date.now();
    showToast(message + ' Dá»¯ liá»‡u chÆ°a Ä‘Æ°á»£c xÃ¡c nháº­n trÃªn mÃ¢y; hÃ£y giá»¯ thiáº¿t bá»‹ vÃ  thá»­ Ä‘á»“ng bá»™ láº¡i.', 'error');
  }
  function pendingLocalChanges() {
    if (fbPendingLocal === null) {
      try { fbPendingLocal = localStorage.getItem(PENDING_LOCAL_KEY) === '1'; }
      catch (e) { fbPendingLocal = false; }
    }
    return fbPendingLocal;
  }
  function markPendingLocal() {
    const wasPending = pendingLocalChanges();
    fbPendingLocal = true;
    if (!wasPending) fbPendingCache = null;
    try { localStorage.setItem(PENDING_LOCAL_KEY, '1'); }
    catch (e) { warnPendingStoreFailure('KhÃ´ng lÆ°u Ä‘Æ°á»£c cá» chá» Ä‘á»“ng bá»™ vÃ o localStorage.', e); }
    repo.setSyncPending(true).catch(e => warnPendingStoreFailure('KhÃ´ng lÆ°u Ä‘Æ°á»£c hÃ ng chá» Ä‘á»“ng bá»™ vÃ o IndexedDB.', e));
    // Má»‘c "báº¯t Ä‘áº§u cÃ³ thay Ä‘á»•i chÆ°a Ä‘áº©y" â€” banner cáº£nh bÃ¡o khi chá» quÃ¡ lÃ¢u
    try {
      const st = loadSyncState();
      if (!Number(st.pendingSince)) { st.pendingSince = Date.now(); saveSyncState(); }
    } catch (e) { /* bá» qua */ }
  }
  function clearPendingLocal() {
    fbPendingLocal = false;
    fbPendingCache = null;
    try { localStorage.removeItem(PENDING_LOCAL_KEY); }
    catch (e) { warnPendingStoreFailure('KhÃ´ng xÃ³a Ä‘Æ°á»£c cá» chá» Ä‘á»“ng bá»™ trong localStorage.', e); }
    repo.setSyncPending(false).catch(e => warnPendingStoreFailure('KhÃ´ng cáº­p nháº­t Ä‘Æ°á»£c hÃ ng chá» Ä‘á»“ng bá»™ trong IndexedDB.', e));
    try {
      const st = loadSyncState();
      if (Number(st.pendingSince)) { st.pendingSince = 0; saveSyncState(); }
    } catch (e) { /* bá» qua */ }
  }
  // Gá»™p 2 danh sÃ¡ch CHUá»–I (vá»‹ trÃ­ sáº¥y, cá»¡ Ä‘áº§u ra bÃ o thanhâ€¦) â€” khÃ´ng máº¥t cÃ¡i
  // nÃ o cá»§a 2 phÃ­a, bá» trÃ¹ng theo chá»¯ thÆ°á»ng.
  function unionNamedList(localArr, remoteArr) {
    const out = (Array.isArray(localArr) ? localArr : []).slice();
    const seen = new Set(out.map(v => String(v || '').trim().toLowerCase()));
    (Array.isArray(remoteArr) ? remoteArr : []).forEach(v => {
      const name = String(v || '').trim();
      if (!name || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      out.push(name);
    });
    return out;
  }
  // Gá»™p káº¿ hoáº¡ch nguyÃªn liá»‡u ({ '2026-W36': { 'lo-hoi': x, ... } }): tuáº§n chá»‰ cÃ³ á»Ÿ
  // má»™t phÃ­a -> giá»¯ láº¡i; trÃ¹ng tuáº§n -> gá»™p theo Tá»ªNG vá»‹ trÃ­ (mÃ¡y thiáº¿u vá»‹ trÃ­ nÃ o
  // thÃ¬ nháº­n vá»‹ trÃ­ Ä‘Ã³ tá»« mÃ¢y, khÃ´ng ghi Ä‘Ã¨ vá»‹ trÃ­ mÃ¡y Ä‘Ã£ nháº­p).
  // deletedWeeks: tombstone cá»§a materialPlan ({ tuáº§n: thá»i Ä‘iá»ƒm xÃ³a }) â€” tuáº§n Ä‘Ã£
  // bá»‹ xÃ³a thÃ¬ KHÃ”NG nháº­n láº¡i tá»« mÃ¢y (trá»« khi mÃ¢y cÃ³ báº£n Má»šI HÆ N láº§n xÃ³a ->
  // há»“i sinh: gá»¡ dáº¥u váº¿t xÃ³a). MÃ¡y cÃ³ báº£n Má»šI HÆ N mÃ¢y -> giá»¯ nguyÃªn báº£n mÃ¡y
  // (khÃ´ng nháº­n láº¡i vá»‹ trÃ­ Ä‘Ã£ bá»‹ mÃ¡y xÃ³a/ghi trá»‘ng).
  function mergeMaterialPlan(localObj, remoteObj, deletedWeeks, changedTomb) {
    const out = Object.assign({}, (localObj && typeof localObj === 'object') ? localObj : {});
    const src = (remoteObj && typeof remoteObj === 'object') ? remoteObj : {};
    for (const wk of Object.keys(src)) {
      const rWeek = (src[wk] && typeof src[wk] === 'object') ? src[wk] : {};
      const rStamp = String((rWeek && rWeek.updatedAt) || '');
      const delTs = deletedWeeks ? String(deletedWeeks[wk] || '') : '';
      if (delTs) {
        if (rStamp > delTs) untrackDeleted('materialPlan', wk); // táº¡o/sá»­a láº¡i sau khi xÃ³a -> há»“i sinh
        else continue;                                          // tuáº§n Ä‘Ã£ bá»‹ xÃ³a -> khÃ´ng nháº­n láº¡i
      }
      if (!out[wk] || typeof out[wk] !== 'object') { out[wk] = Object.assign({}, rWeek); continue; }
      if (String((out[wk] && out[wk].updatedAt) || '') >= rStamp) continue; // mÃ¡y má»›i hÆ¡n -> giá»¯ mÃ¡y
      for (const k of Object.keys(rWeek)) {
        if (!(k in out[wk]) || out[wk][k] === null || out[wk][k] === undefined) out[wk][k] = rWeek[k];
      }
    }
    return out;
  }
  // Gá»™p báº£n snapshot mÃ¢y vÃ o state mÃ¡y.
  //   onlyAddMissing=true: chá»‰ bá»• sung báº£n ghi mÃ¡y thiáº¿u (dÃ¹ng khi Gá»˜P TRÆ¯á»šC KHI Äáº¨Y
  //     náº¿u khÃ´ng muá»‘n nháº­n báº£n sá»­a cá»§a mÃ¢y â€” nay máº·c Ä‘á»‹nh dÃ¹ng mergeById).
  //   cloudDictWins=true (dÃ¹ng khi NHáº¬N mÃ¢y): miá»n Äá»ŠNH Má»¨C/giá» sá»± cá»‘ láº¥y theo mÃ¢y.
  //   opts.protectDirty=true (Ä‘Æ°á»ng NHáº¬N Tá»° Äá»˜NG): báº£n ghi mÃ¡y Ä‘ang cÃ³ thay Ä‘á»•i CHÆ¯A
  //     Äáº¨Y Ä‘Æ°á»£c GIá»® NGUYÃŠN + ghi sá»• xung Ä‘á»™t; má»i báº£n ghi khÃ¡c nháº­n báº£n Má»šI HÆ N.
  //   opts.mergeNewer=true: máº£ng dÃ¹ng mergeById (báº£n Sá»¬A tá»« mÃ¡y khÃ¡c lan sang) thay
  //     vÃ¬ chá»‰ bá»• sung báº£n thiáº¿u.
  // Tráº£ vá» true náº¿u cÃ³ thay Ä‘á»•i (Ä‘Ã£ tá»± lÆ°u localStorage + render láº¡i).
  function mergeRemoteIntoLocal(remote, onlyAddMissing, cloudDictWins, opts) {
    if (!remote || typeof remote !== 'object') return false;
    const before = cloudCore(collectCloudSnapshot());
    const protectDirty = !!(opts && opts.protectDirty);
    const mergeNewer = !!(opts && opts.mergeNewer);
    // Chá»¥p dirty TRÆ¯á»šC khi gá»™p (Ä‘á»ƒ sau khi gá»™p váº«n biáº¿t báº£n ghi nÃ o CHÆ¯A Ä‘áº©y)
    let dirtyMap = null;
    if (protectDirty) {
      try { dirtyMap = dirtyDomains(); } catch (e) { dirtyMap = null; }
      if (dirtyMap) remote = stripDirtyFromRemote(remote, dirtyMap);
    }
    // CÃ¡ch gá»™p dict theo khÃ³a thÃ¡ng/nÄƒm: mÃ¢y tháº¯ng. Khi cÃ³ sá»• dirty theo Tá»ªNG KHÃ“A
    // thÃ¬ khÃ´ng cáº§n cháº·n toÃ n bá»™ ná»¯a (khÃ³a mÃ¡y Ä‘ang sá»­a Ä‘Ã£ bá»‹ bá» khá»i báº£n mÃ¢y).
    const dictWins = !!cloudDictWins && (dirtyMap ? true : !pendingLocalChanges());
    const dict = (localObj, remoteObj) =>
      (dictWins ? mergeDictRemoteWins(localObj, remoteObj) : mergeKeyedDict(localObj, remoteObj));
    // CÃ¡ch gá»™p Máº¢NG báº£n ghi cÃ³ Dáº¤U THá»œI GIAN: khi nháº­n mÃ¢y dÃ¹ng mergeById
    // (má»›i hÆ¡n tháº¯ng) Ä‘á»ƒ báº£n Sá»¬A lan sang mÃ¡y khÃ¡c â€” thay vÃ¬ chá»‰ bá»• sung báº£n thiáº¿u.
    const arrWins = !!(cloudDictWins || mergeNewer);
    const rateArrMerge = arrWins ? mergeById : (onlyAddMissing ? mergeAddMissing : mergeById);
    // Há»£p nháº¥t dáº¥u váº¿t xÃ³a (tombstone) tá»« mÃ¢y TRÆ¯á»šC TIÃŠN: láº§n xÃ³a tá»« mÃ¡y khÃ¡c
    // pháº£i cháº·n báº£n ghi cÅ© â€” khÃ´ng nháº­n vá» mÃ¡y vÃ  gá»¡ luÃ´n báº£n cÅ© cÃ²n sÃ³t.
    const changedTomb = { flag: false };
    mergeTombstones(remote.deletedIds, changedTomb);
    const m = (mergeNewer || cloudDictWins) ? mergeById : (onlyAddMissing ? mergeAddMissing : mergeById);
    const mx = (localArr, incomingArr) => {
      const merged = mergeById(localArr, incomingArr);
      return merged.map(record => {
        if (!record || !record.id) return record;
        const localRecord = (Array.isArray(localArr) ? localArr : []).find(r => r && r.id === record.id);
        const incomingRecord = (Array.isArray(incomingArr) ? incomingArr : []).find(r => r && r.id === record.id);
        if (!localRecord || !incomingRecord) return record;
        const stampRecord = recCompare(incomingRecord, localRecord) >= 0 ? incomingRecord : localRecord;
        const olderRecord = stampRecord === incomingRecord ? localRecord : incomingRecord;
        const baseMerged = mergeX1RecordsByTimestamp([olderRecord], [stampRecord])[0];
        return baseMerged && baseMerged.id ? baseMerged : record;
      });
    };
    // Lá»c tombstone cáº£ HAI phÃ­a: danh sÃ¡ch mÃ¢y gá»­i vá» & danh sÃ¡ch Ä‘ang cÃ³ trÃªn mÃ¡y
    const clean = (colKey, arr) => applyTombstonesToRecordList(colKey, arr, changedTomb);
    if (remote.batches) state.batches = m(clean('batches', state.batches), clean('batches', remote.batches));
    if (remote.pressRecords) state.pressRecords = m(clean('pressRecords', state.pressRecords), clean('pressRecords', remote.pressRecords));
    if (remote.pressInventoryAdjustments) {
      state.pressInventoryAdjustments = m(
        clean('pressInventoryAdjustments', state.pressInventoryAdjustments || []),
        clean('pressInventoryAdjustments', remote.pressInventoryAdjustments)
      );
    }
    if (remote.materialRecords) {
      const prevRecs = state.materialRecords; // thumb cá»¥c bá»™ â€” láº¥y láº¡i sau khi gá»™p
      state.materialRecords = clean('materialRecords', state.materialRecords);
      if (arrWins) state.materialRecords = mergeById(state.materialRecords, clean('materialRecords', remote.materialRecords));
      else if (onlyAddMissing) state.materialRecords = mergeAddMissing(state.materialRecords, clean('materialRecords', remote.materialRecords));
      else restoreMaterialRecords(clean('materialRecords', remote.materialRecords)); // Ä‘Ã£ cÃ³ logic gá»™p theo dáº¥u thá»i gian riÃªng
      // MÃ¢y KHÃ”NG mang áº£nh base64 â†’ ghÃ©p láº¡i thumb tá»« báº£n ghi local trÆ°á»›c Ä‘Ã³
      state.materialRecords = restoreLocalThumbs(prevRecs, state.materialRecords);
    }
    if (remote.planningItems) state.planningItems = m(clean('planningItems', state.planningItems), clean('planningItems', remote.planningItems));
    if (remote.pressNotes) state.pressNotes = m(clean('pressNotes', state.pressNotes || []), clean('pressNotes', remote.pressNotes));
    // Äá»ŠNH Má»¨C NGUYÃŠN Váº¬T LIá»†U (máº£ng báº£n ghi â€” báº£n sá»­a Ä‘Æ°á»£c createdAt Má»šI):
    if (remote.materialRates) state.materialRates = rateArrMerge(clean('materialRates', state.materialRates), clean('materialRates', remote.materialRates));
    if (remote.customCharts) state.customCharts = m(clean('customCharts', state.customCharts), clean('customCharts', remote.customCharts));
    if (remote.qcExports) state.qcExports = m(clean('qcExports', state.qcExports || []), clean('qcExports', remote.qcExports));
    if (remote.mechWorkPlans) state.mechWorkPlans = m(clean('mechWorkPlans', state.mechWorkPlans || []), clean('mechWorkPlans', remote.mechWorkPlans));
    // Äá»˜ áº¨M LÃ’ Sáº¤Y (QC nháº­p hÃ ng ngÃ y) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng + tÃ´n trá»ng tombstone
    if (remote.qcKilnReadings) state.qcKilnReadings = m(clean('qcKilnReadings', state.qcKilnReadings || []), clean('qcKilnReadings', remote.qcKilnReadings));
    // KIá»‚M SAU Sáº¢N XUáº¤T (tab QC) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng + tÃ´n trá»ng tombstone
    if (remote.qcFinalRecords) state.qcFinalRecords = m(clean('qcFinalRecords', state.qcFinalRecords || []), clean('qcFinalRecords', remote.qcFinalRecords));
    // NHáº¬T KÃ THEO DÃ•I Ã‰P VÃN (tab QC â€” verdict PASS/Fail) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng
    if (remote.qcPressLogs) state.qcPressLogs = m(clean('qcPressLogs', state.qcPressLogs || []), clean('qcPressLogs', remote.qcPressLogs));
    // PHIáº¾U BÃO CÃO Sá»° Cá» â€” gá»™p theo id (má»›i hÆ¡n tháº¯ng, tÃ´n trá»ng tombstone)
    if (remote.x2IncidentReports) state.x2IncidentReports = m(clean('x2IncidentReports', state.x2IncidentReports || []), clean('x2IncidentReports', remote.x2IncidentReports));
    // PHÃŠ DUYá»†T Äá»ŠNH Má»¨C theo (xÆ°á»Ÿng, thÃ¡ng) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng
    if (remote.rateApprovals) state.rateApprovals = m(clean('rateApprovals', state.rateApprovals || []), clean('rateApprovals', remote.rateApprovals));
    if (remote.sysSettings) state.sysSettings = mergeSysSettings(state.sysSettings || {}, remote.sysSettings);
    // PHIáº¾U KHO (xuáº¥t / tiÃªu há»§y / tÃ¡i cháº¿) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng + tÃ´n trá»ng tombstone
    // (phiáº¿u do tá»• trÆ°á»Ÿng táº¡o trÃªn mÃ¡y nÃ y, lÃ£nh Ä‘áº¡o duyá»‡t trÃªn mÃ¡y khÃ¡c â†’ pháº£i gá»™p 2 chiá»u)
    if (remote.khoNotes) state.khoNotes = m(clean('khoNotes', state.khoNotes || []), clean('khoNotes', remote.khoNotes));
    // NGÆ¯á» NG Ä‘á»™ áº©m Ä‘áº¡t theo cÃ´ng Ä‘oáº¡n sáº¥y ({ say1, say2 }) â€” mÃ¢y tháº¯ng vá»›i key cÃ³ trÃªn mÃ¢y
    if (remote.qcKilnThresholds) state.qcKilnThresholds = Object.assign({}, state.qcKilnThresholds || {}, remote.qcKilnThresholds);
    // Äá»ŠNH Má»¨C kiá»ƒm sau sáº£n xuáº¥t theo thÃ¡ng ({ 'YYYY-MM': táº¥m/h }) â€” gá»™p theo key thÃ¡ng
    if (remote.qcFinalRates) state.qcFinalRates = dict(state.qcFinalRates || {}, remote.qcFinalRates);
    if (remote.hrEmployees) state.hrEmployees = m(clean('hrEmployees', state.hrEmployees || []), clean('hrEmployees', remote.hrEmployees));
    if (remote.hrLeaves) state.hrLeaves = m(clean('hrLeaves', state.hrLeaves || []), clean('hrLeaves', remote.hrLeaves));
    if (remote.hrPositions) state.hrPositions = m(clean('hrPositions', state.hrPositions || []), clean('hrPositions', remote.hrPositions));
    if (remote.hrAttendance) state.hrAttendance = m(clean('hrAttendance', state.hrAttendance || []), clean('hrAttendance', remote.hrAttendance));
    if (remote.hrCheckins) state.hrCheckins = m(clean('hrCheckins', state.hrCheckins || []), clean('hrCheckins', remote.hrCheckins));
    if (remote.hrCiAcks) state.hrCiAcks = m(clean('hrCiAcks', state.hrCiAcks || []), clean('hrCiAcks', remote.hrCiAcks));
    // DÃ’NG CÃ”NG ÄÃƒ Xá»¬ LÃ + Báº¢N CHá»T CÃ”NG (20/10/2026) â€” gá»™p theo id, má»›i hÆ¡n tháº¯ng
    if (remote.hrPayRows) state.hrPayRows = m(clean('hrPayRows', state.hrPayRows || []), clean('hrPayRows', remote.hrPayRows));
    if (remote.hrPayLocks) state.hrPayLocks = m(clean('hrPayLocks', state.hrPayLocks || []), clean('hrPayLocks', remote.hrPayLocks));
    if (remote.hrRecruitment) state.hrRecruitment = m(clean('hrRecruitment', state.hrRecruitment || []), clean('hrRecruitment', remote.hrRecruitment));
    if (remote.hrPositionNeeds) state.hrPositionNeeds = m(clean('hrPositionNeeds', state.hrPositionNeeds || []), clean('hrPositionNeeds', remote.hrPositionNeeds));
    if (remote.hrShifts) state.hrShifts = mergeHrShifts(clean('hrShifts', state.hrShifts || []), clean('hrShifts', remote.hrShifts));
    if (remote.hrAssignments) state.hrAssignments = m(clean('hrAssignments', state.hrAssignments || []), clean('hrAssignments', remote.hrAssignments));
    if (remote.hrOvertimes) state.hrOvertimes = m(clean('hrOvertimes', state.hrOvertimes || []), clean('hrOvertimes', remote.hrOvertimes));
    if (remote.hrWorkCalendar) state.hrWorkCalendar = mergeKeyedDict(state.hrWorkCalendar || {}, remote.hrWorkCalendar);
    if (remote.hrWorkerEvaluations) state.hrWorkerEvaluations = m(clean('hrWorkerEvaluations', state.hrWorkerEvaluations || []), clean('hrWorkerEvaluations', remote.hrWorkerEvaluations));
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ cáº¯t/chá»n (tháº» launcher tab CÃ´ng Äoáº¡n)
    if (remote.xuong2CutRecords) state.xuong2CutRecords = m(clean('xuong2CutRecords', state.xuong2CutRecords || []), clean('xuong2CutRecords', remote.xuong2CutRecords));
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ bá»‘c luá»“ng (tháº» launcher tab CÃ´ng Äoáº¡n)
    if (remote.xuong2BoluongRecords) state.xuong2BoluongRecords = m(clean('xuong2BoluongRecords', state.xuong2BoluongRecords || []), clean('xuong2BoluongRecords', remote.xuong2BoluongRecords));
    // XÆ¯á»žNG 1 â€” 3 cÃ´ng Ä‘oáº¡n Ä‘áº§u
    if (remote.xuong1CatOngRecords) state.xuong1CatOngRecords = m(clean('xuong1CatOngRecords', state.xuong1CatOngRecords || []), clean('xuong1CatOngRecords', remote.xuong1CatOngRecords));
    if (remote.xuong1SaySinhRecords) state.xuong1SaySinhRecords = m(clean('xuong1SaySinhRecords', state.xuong1SaySinhRecords || []), clean('xuong1SaySinhRecords', remote.xuong1SaySinhRecords));
    if (remote.xuong1BocRecords) state.xuong1BocRecords = mx(clean('xuong1BocRecords', state.xuong1BocRecords || []), clean('xuong1BocRecords', remote.xuong1BocRecords));
    if (remote.xuong1LocOngRecords) state.xuong1LocOngRecords = mx(clean('xuong1LocOngRecords', state.xuong1LocOngRecords || []), clean('xuong1LocOngRecords', remote.xuong1LocOngRecords));
    if (remote.xuong1CatMatRecords) state.xuong1CatMatRecords = mx(clean('xuong1CatMatRecords', state.xuong1CatMatRecords || []), clean('xuong1CatMatRecords', remote.xuong1CatMatRecords));
    if (remote.xuong1BoRecords) state.xuong1BoRecords = m(clean('xuong1BoRecords', state.xuong1BoRecords || []), clean('xuong1BoRecords', remote.xuong1BoRecords));
    if (remote.xuong1PhoiSayRecords) state.xuong1PhoiSayRecords = m(clean('xuong1PhoiSayRecords', state.xuong1PhoiSayRecords || []), clean('xuong1PhoiSayRecords', remote.xuong1PhoiSayRecords));
    if (remote.xuong1LocThanhRecords) state.xuong1LocThanhRecords = m(clean('xuong1LocThanhRecords', state.xuong1LocThanhRecords || []), clean('xuong1LocThanhRecords', remote.xuong1LocThanhRecords));
    if (remote.x1NanPlans) state.x1NanPlans = m(clean('x1NanPlans', state.x1NanPlans || []), clean('x1NanPlans', remote.x1NanPlans));
    if (remote.x1KhoExports) state.x1KhoExports = m(clean('x1KhoExports', state.x1KhoExports || []), clean('x1KhoExports', remote.x1KhoExports));
    // Danh má»¥c chiá»u dÃ i gá»£i Ã½ tháº» Bá»• X1 â€” máº£ng sá»‘: Gá»˜P há»£p nháº¥t 2 chiá»u
    if (remote.x1BoLengthOptions) {
      const uni = [...new Set([...(state.x1BoLengthOptions || []), ...(remote.x1BoLengthOptions || [])]
        .map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
      state.x1BoLengthOptions = uni;
    }
    if (remote.x1BoWidthOptions) {
      const uni = [...new Set([...(state.x1BoWidthOptions || []), ...(remote.x1BoWidthOptions || [])]
        .map(Number).filter(n => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
      state.x1BoWidthOptions = uni;
    }
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ bá»• á»‘ng (tháº» launcher tab CÃ´ng Äoáº¡n)
    if (remote.xuong2BoOngRecords) state.xuong2BoOngRecords = m(clean('xuong2BoOngRecords', state.xuong2BoOngRecords || []), clean('xuong2BoOngRecords', remote.xuong2BoOngRecords));
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ cháº¡y mÃ¡y bÃ o thÃ´
    if (remote.xuong2BaoThoRecords) state.xuong2BaoThoRecords = m(clean('xuong2BaoThoRecords', state.xuong2BaoThoRecords || []), clean('xuong2BaoThoRecords', remote.xuong2BaoThoRecords));
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ chá»n nan thÃ´
    if (remote.xuong2ChonNanThoRecords) state.xuong2ChonNanThoRecords = m(clean('xuong2ChonNanThoRecords', state.xuong2ChonNanThoRecords || []), clean('xuong2ChonNanThoRecords', remote.xuong2ChonNanThoRecords));
    // Vá»‹ trÃ­ cÃ´ng Ä‘oáº¡n XÆ°á»Ÿng 2 â€” nháº­t kÃ½ BÃ€O TINH (loáº¡i bÃ o Â· nguá»“n thanh Â· Ä‘áº¡t/lá»—i)
    if (remote.xuong2BaoTinhRecords) state.xuong2BaoTinhRecords = m(clean('xuong2BaoTinhRecords', state.xuong2BaoTinhRecords || []), clean('xuong2BaoTinhRecords', remote.xuong2BaoTinhRecords));
    if (remote.xuong2BulligRecords) state.xuong2BulligRecords = m(clean('xuong2BulligRecords', state.xuong2BulligRecords || []), clean('xuong2BulligRecords', remote.xuong2BulligRecords));
    if (remote.xuong2CatVanRecords) state.xuong2CatVanRecords = m(clean('xuong2CatVanRecords', state.xuong2CatVanRecords || []), clean('xuong2CatVanRecords', remote.xuong2CatVanRecords));
    if (remote.xuong2BaoVanRecords) state.xuong2BaoVanRecords = m(clean('xuong2BaoVanRecords', state.xuong2BaoVanRecords || []), clean('xuong2BaoVanRecords', remote.xuong2BaoVanRecords));
    // Nháº­t kÃ½ Há»– TRá»¢ + CÃ”NG ÄOáº N Láºº (XÆ°á»Ÿng 2 â€” cÃ´ng viá»‡c phÃ¡t sinh)
    if (remote.xuong2HoTroRecords) state.xuong2HoTroRecords = m(clean('xuong2HoTroRecords', state.xuong2HoTroRecords || []), clean('xuong2HoTroRecords', remote.xuong2HoTroRecords));
    // ThÃ´ng Tin NhÃ  Cung (tab NguyÃªn Liá»‡u)
    if (remote.suppliers) state.suppliers = m(clean('suppliers', state.suppliers || []), clean('suppliers', remote.suppliers));
    // â”€â”€ Äá»ŠNH Má»¨C + GIá»œ Sá»° Cá» + Sá» Láº¦N THAN HÃ“A (dict theo thÃ¡ng/ngÃ y) â”€â”€
    // DÃ¹ng dict() â€” khi NHáº¬N mÃ¢y mÃ  mÃ¡y khÃ´ng cÃ³ báº£n sá»­a chá» Ä‘áº©y â†’ MÃ‚Y THáº®NG
    // (báº£n cÅ© "mÃ¡y tháº¯ng" khiáº¿n tab CÃ´ng Äoáº¡n luÃ´n hiá»ƒn thá»‹ sá»‘ Ä‘á»‹nh má»©c cÅ©).
    // Äá»‹nh má»©c cÃ´ng suáº¥t cáº¯t theo thÃ¡ng (dict theo 'YYYY-MM')
    if (remote.x2CapRates) state.x2CapRates = dict(state.x2CapRates || {}, remote.x2CapRates);
    // Äá»‹nh má»©c cÃ´ng suáº¥t bá»‘c luá»“ng theo thÃ¡ng (dict theo 'YYYY-MM')
    if (remote.x2BoluongRates) state.x2BoluongRates = dict(state.x2BoluongRates || {}, remote.x2BoluongRates);
    // Äá»‹nh má»©c cÃ´ng suáº¥t bá»• á»‘ng theo thÃ¡ng (dict theo 'YYYY-MM')
    if (remote.x2BoOngRates) state.x2BoOngRates = dict(state.x2BoOngRates || {}, remote.x2BoOngRates);
    // Äá»‹nh má»©c cÃ´ng suáº¥t bÃ o thÃ´ theo thÃ¡ng (thanh/giá»)
    if (remote.x2BaoThoRates) state.x2BaoThoRates = dict(state.x2BaoThoRates || {}, remote.x2BaoThoRates);
    // Äá»‹nh má»©c cÃ´ng suáº¥t chá»n nan theo thÃ¡ng (thanh/giá»)
    if (remote.x2ChonNanRates) state.x2ChonNanRates = dict(state.x2ChonNanRates || {}, remote.x2ChonNanRates);
    // Äá»‹nh má»©c cÃ´ng suáº¥t bÃ o tinh theo thÃ¡ng (thanh/giá»)
    if (remote.x2BaoTinhRates) state.x2BaoTinhRates = dict(state.x2BaoTinhRates || {}, remote.x2BaoTinhRates);
    if (remote.x2BulligRates) {
      const src = remote.x2BulligRates || {};
      state.x2BulligRates = state.x2BulligRates || { gc: {}, ct: {} };
      ['gc', 'ct'].forEach(k => {
        if (src[k]) state.x2BulligRates[k] = dict(state.x2BulligRates[k] || {}, src[k]);
      });
    }
    if (remote.x2CatVanRates) {
      const src = remote.x2CatVanRates || {};
      state.x2CatVanRates = state.x2CatVanRates || { cat: {}, xe: {} };
      ['cat', 'xe'].forEach(k => {
        if (src[k]) state.x2CatVanRates[k] = dict(state.x2CatVanRates[k] || {}, src[k]);
      });
    }
    if (remote.x2BaoVanRates) {
      const src = remote.x2BaoVanRates || {};
      state.x2BaoVanRates = state.x2BaoVanRates || { bao: {}, cha: {} };
      ['bao', 'cha'].forEach(k => {
        if (src[k]) state.x2BaoVanRates[k] = dict(state.x2BaoVanRates[k] || {}, src[k]);
      });
    }
    // Sá» Láº¦N THAN HÃ“A THáº¬T theo nhÃ³m (ngÃ y + cÃ´ng Ä‘oáº¡n sáº¥y) â€” dict theo key
    if (remote.x2SayTimes) state.x2SayTimes = dict(state.x2SayTimes || {}, remote.x2SayTimes);
    // GIá»œ Sá»° Cá» CHO PHÃ‰P theo ngÃ y (Than HÃ³a + Sáº¥y) â€” dict theo 'YYYY-MM-DD'
    if (remote.x2SayIncidents) state.x2SayIncidents = dict(state.x2SayIncidents || {}, remote.x2SayIncidents);
    // GIá»œ Sá»° Cá» CHO PHÃ‰P theo (THáºº CÃ”NG ÄOáº N, NGÃ€Y) â€” 7 tháº» XÆ°á»Ÿng 2
    if (remote.x2StageIncidents) state.x2StageIncidents = dict(state.x2StageIncidents || {}, remote.x2StageIncidents);
    // PHá»¤ PHáº¨M & BÄ‚M + KIá»‚M KÃŠ BÃƒI + Äá»ŠNH Má»¨C Tá»¶ Lá»† (tháº» x2-phu-pham-card)
    if (remote.x2PhuPhamRecords) state.x2PhuPhamRecords = m(clean('x2PhuPhamRecords', state.x2PhuPhamRecords || []), clean('x2PhuPhamRecords', remote.x2PhuPhamRecords));
    if (remote.x2Stocktakes) state.x2Stocktakes = m(clean('x2Stocktakes', state.x2Stocktakes || []), clean('x2Stocktakes', remote.x2Stocktakes));
    if (remote.x2YieldRates) {
      const src = remote.x2YieldRates || {};
      state.x2YieldRates = state.x2YieldRates || {};
      ['cay', 'ong'].forEach(k => {
        if (src[k]) state.x2YieldRates[k] = dict(state.x2YieldRates[k] || {}, src[k]);
      });
    }
    // Äá»‹nh má»©c THá»œI GIAN THAN HÃ“A theo thÃ¡ng + cÃ´ng Ä‘oáº¡n sáº¥y (phÃºt/mÂ³)
    if (remote.x2SayRates) {
      const src = remote.x2SayRates || {};
      state.x2SayRates = state.x2SayRates || { s1: {}, s2: {} };
      ['s1', 's2'].forEach(k => {
        if (src[k]) state.x2SayRates[k] = dict(state.x2SayRates[k] || {}, src[k]);
      });
    }
    // Äá»‹nh má»©c XÆ¯á»žNG 1 (dict Lá»’NG: catOng Â· saySinh Â· boc) â€” mÃ¢y tháº¯ng tá»«ng thÃ¡ng
    if (remote.x1Rates) {
      const src = remote.x1Rates || {};
      state.x1Rates = state.x1Rates || { catOng: {}, saySinh: {}, boc: {}, locOng: {}, catMat: {}, bo: {}, phoiSay: {}, locThanh: {} };
      ['catOng', 'saySinh', 'boc', 'locOng', 'catMat', 'bo', 'phoiSay', 'locThanh'].forEach(k => {
        if (src[k]) state.x1Rates[k] = dict(state.x1Rates[k] || {}, src[k]);
      });
    }
    // Äá»‹nh má»©c cÃ´ng suáº¥t Ã‰P VÃN theo thÃ¡ng (mÂ³/giá»)
    if (remote.x2EpVanRates) state.x2EpVanRates = dict(state.x2EpVanRates || {}, remote.x2EpVanRates);
    // Vá»‹ trÃ­ sáº¥y khai bÃ¡o THÃŠM (Than HÃ³a + Sáº¥y) â€” Gá»˜P 2 chiá»u, khÃ´ng máº¥t vá»‹ trÃ­ nÃ o
    if (Array.isArray(remote.x2LotLocations) && remote.x2LotLocations.length) {
      const cur = Array.isArray(state.x2LotLocations) ? state.x2LotLocations.slice() : [];
      const seen = new Set(cur.map(v => String(v || '').trim().toLowerCase()));
      remote.x2LotLocations.forEach(v => {
        const name = String(v || '').trim();
        if (!name || seen.has(name.toLowerCase())) return;
        seen.add(name.toLowerCase());
        cur.push(name);
      });
      state.x2LotLocations = cur;
    }
    // Cá»¡ Äáº¦U RA cá»§a BÃ o thanh khai bÃ¡o thÃªm â€” Gá»˜P 2 chiá»u, khÃ´ng máº¥t cá»¡ nÃ o
    if (Array.isArray(remote.x2BaoThanhOutSizes) && remote.x2BaoThanhOutSizes.length) {
      const cur = Array.isArray(state.x2BaoThanhOutSizes) ? state.x2BaoThanhOutSizes.slice() : [];
      const seen = new Set(cur.map(v => String(v || '').trim().toLowerCase()));
      remote.x2BaoThanhOutSizes.forEach(v => {
        const name = String(v || '').trim();
        if (!name || seen.has(name.toLowerCase())) return;
        seen.add(name.toLowerCase());
        cur.push(name);
      });
      state.x2BaoThanhOutSizes = cur;
    }
    // Lá»‹ch sá»­ sá»­a Ä‘á»•i: gá»™p thÃªm cÃ¡c dÃ²ng mÃ¡y nÃ y chÆ°a cÃ³ (má»—i dÃ²ng 1 id riÃªng)
    if (remote.history) {
      state.history = mergeAddMissing(state.history || [], remote.history || []);
      if (state.history.length > HISTORY_LIMIT) state.history = state.history.slice(-HISTORY_LIMIT);
    }
    // Káº¾ HOáº CH: dá»± bÃ¡o Â· tá»“n kho Â· káº¿ hoáº¡ch nguyÃªn liá»‡u theo tuáº§n.
    // TrÆ°á»›c Ä‘Ã¢y 3 nhÃ¡nh nÃ y náº±m trong `if (!onlyAddMissing)` â†’ Ä‘Æ°á»ng nháº­n mÃ¢y
    // Tá»° Äá»˜NG khÃ´ng bao giá» cáº­p nháº­t (tab Káº¿ Hoáº¡ch mÃ¡y khÃ¡c váº«n sá»‘ cÅ©). Nay
    // gá»™p á»Ÿ Má»ŒI Ä‘Æ°á»ng: dict theo nÄƒm dÃ¹ng dict() (mÃ¢y tháº¯ng khi mÃ¬nh khÃ´ng cÃ³
    // báº£n sá»­a chá» Ä‘áº©y); materialPlan Ä‘Ã£ cÃ³ updatedAt tá»«ng tuáº§n â†’ má»›i hÆ¡n tháº¯ng.
    if (remote.planningForecast) state.planningForecast = dict(state.planningForecast, remote.planningForecast);
    if (remote.planningStock) state.planningStock = dict(state.planningStock, remote.planningStock);
    if (remote.materialPlan) state.materialPlan = mergeMaterialPlan(state.materialPlan, remote.materialPlan, getDeletedMap('materialPlan'), changedTomb);
    if (changedTomb.flag) saveDeletedIds(); // tombstone Ä‘á»•i (há»£p nháº¥t/há»“i sinh) -> lÆ°u ngay
    // Dá»¯ liá»‡u vá»«a gá»™p tá»« mÃ¢y (khÃ´ng pháº£i thao tÃ¡c sá»­a trÃªn mÃ¡y nÃ y) ->
    // Ä‘áº·t láº¡i ná»n so sÃ¡nh lá»‹ch sá»­ Ä‘á»ƒ láº§n lÆ°u sau khÃ´ng ghi log áº£o
    syncHistorySnapshots();
    // Cáº¬P NHáº¬T Sá»” Äá»’NG Bá»˜: báº£n ghi vá»«a khá»›p mÃ¢y = "Ä‘Ã£ Ä‘á»“ng bá»™"; cÃ¡c báº£n ghi mÃ¡y
    // Ä‘ang DIRTY giá»¯ nguyÃªn má»¥c base CÅ¨ Ä‘á»ƒ váº«n Ä‘Æ°á»£c Ä‘áº©y á»Ÿ láº§n sau (khÃ´ng máº¥t).
    if (protectDirty || mergeNewer) {
      try { captureSyncBase(null, dirtyMap || {}); } catch (e) { /* bá» qua */ }
    }
    const after = cloudCore(collectCloudSnapshot());
    if (after !== before) {
      fbLocalHashes = null; // dá»¯ liá»‡u cá»¥c bá»™ Ä‘á»•i do gá»™p mÃ¢y â†’ bÄƒm miá»n cáº§n tÃ­nh láº¡i
      persistAllLocal();
      renderAll();
      return true;
    }
    return false;
  }
  // Ghi toÃ n bá»™ dá»¯ liá»‡u state xuá»‘ng localStorage (dÃ¹ng chung cho apply/merge)
  let persistAllLocalRunning = false; // ngÄƒn gá»i láº¡i lá»“ng nhau (re-entrancy guard)

  // flushPersistAllLocal: Ã©p ghi ngay toÃ n bá»™ 45+ key (dÃ¹ng trÆ°á»›c khi táº¯t tab).
  function flushPersistAllLocal() {
    _persistAllLocalDoWork();
  }

  function _persistAllLocalDoWork() {
    try { localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(state.batches)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_CUSTOM_CHARTS, JSON.stringify(state.customCharts)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_MATERIAL_RATES, JSON.stringify(state.materialRates)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_MATERIALS, JSON.stringify(state.materialRecords)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_MATERIAL_PLAN, JSON.stringify(state.materialPlan || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PLANNING_ITEMS, JSON.stringify(state.planningItems)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PLANNING_FORECAST, JSON.stringify(state.planningForecast)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PLANNING_STOCK, JSON.stringify(state.planningStock)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PRESS_RECORDS, JSON.stringify(state.pressRecords)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PRESS_NOTES, JSON.stringify(state.pressNotes || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_PRESS_INVENTORY_ADJUSTMENTS, JSON.stringify(state.pressInventoryAdjustments || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_EXPORTS, JSON.stringify(state.qcExports || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_MECH_WORK_PLANS, JSON.stringify(state.mechWorkPlans || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_KILN_HUMIDITY, JSON.stringify(state.qcKilnReadings || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_KILN_THRESHOLD, JSON.stringify(state.qcKilnThresholds || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_FINAL, JSON.stringify(state.qcFinalRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_FINAL_RATE, JSON.stringify(state.qcFinalRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_QC_PRESS, JSON.stringify(state.qcPressLogs || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_INCIDENT_REPORTS, JSON.stringify(state.x2IncidentReports || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_RATE_APPROVALS, JSON.stringify(state.rateApprovals || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_SYS_SETTINGS, JSON.stringify(state.sysSettings || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_KHO_NOTES, JSON.stringify(state.khoNotes || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_PHU_PHAM, JSON.stringify(state.x2PhuPhamRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_STOCKTAKE, JSON.stringify(state.x2Stocktakes || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_YIELD_RATE, JSON.stringify(state.x2YieldRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_SUPPLIERS, JSON.stringify(state.suppliers || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_CAP_RATE, JSON.stringify(state.x2CapRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BOLUONG_RATE, JSON.stringify(state.x2BoluongRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BO_ONG_RATE, JSON.stringify(state.x2BoOngRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BAO_THO_RATE, JSON.stringify(state.x2BaoThoRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_CHON_NAN_RATE, JSON.stringify(state.x2ChonNanRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_LOT_LOCATIONS, JSON.stringify(state.x2LotLocations || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BAO_THANH_OUT_SIZES, JSON.stringify(state.x2BaoThanhOutSizes || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_EMPLOYEES, JSON.stringify(state.hrEmployees || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_LEAVES, JSON.stringify(state.hrLeaves || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_RECRUITMENT, JSON.stringify(state.hrRecruitment || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_POSNEEDS, JSON.stringify(state.hrPositionNeeds || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_SHIFTS, JSON.stringify(state.hrShifts || [])); } catch (e) {}
    // 3 miá»n Lá»šN cá»§a NhÃ¢n Sá»±: localStorage chá»‰ giá»¯ cache 1 thÃ¡ng gáº§n nháº¥t,
    // toÃ n bá»™ dá»¯ liá»‡u ghi vÃ o IndexedDB theo thÃ¡ng (js/repo.js) â€” trÃ¡nh Ä‘áº§y
    // localStorage (5â€“10 MB) vÃ  trÃ¡nh ghi láº¡i cáº£ máº£ng má»—i láº§n nháº­n dá»¯ liá»‡u mÃ¢y.
    try { localStorage.setItem(STORAGE_KEY_HR_ASSIGN, JSON.stringify(repo.healthy('hrAssignments') ? repo.cacheSlice(state.hrAssignments || [], repo.CACHE_MONTHS) : (state.hrAssignments || []))); } catch (e) {}
    try { repo.putDomain('hrAssignments', state.hrAssignments || [], { dropMissing: true }); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_POSITIONS, JSON.stringify(state.hrPositions || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_ATTENDANCE, JSON.stringify(repo.healthy('hrAttendance') ? repo.cacheSlice(state.hrAttendance || [], repo.CACHE_MONTHS) : (state.hrAttendance || []))); } catch (e) {}
    try { repo.putDomain('hrAttendance', state.hrAttendance || [], { dropMissing: true }); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_CHECKINS, JSON.stringify(repo.healthy('hrCheckins') ? repo.cacheSlice(state.hrCheckins || [], repo.CACHE_MONTHS) : (state.hrCheckins || []))); } catch (e) {}
    try { repo.putDomain('hrCheckins', state.hrCheckins || [], { dropMissing: true }); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_CI_ACKS, JSON.stringify(state.hrCiAcks || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_PAY_ROWS, JSON.stringify(state.hrPayRows || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_PAY_LOCKS, JSON.stringify(state.hrPayLocks || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_OVERTIMES, JSON.stringify(state.hrOvertimes || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_CALENDAR, JSON.stringify(state.hrWorkCalendar || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HR_WORKER_EVALUATIONS, JSON.stringify(state.hrWorkerEvaluations || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_CUTS, JSON.stringify(state.xuong2CutRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BOLUONG, JSON.stringify(state.xuong2BoluongRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_CAT_ONG, JSON.stringify(state.xuong1CatOngRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_SAY_SINH, JSON.stringify(state.xuong1SaySinhRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_BOC, JSON.stringify(state.xuong1BocRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_LOC_ONG, JSON.stringify(state.xuong1LocOngRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_CAT_MAT, JSON.stringify(state.xuong1CatMatRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_BO, JSON.stringify(state.xuong1BoRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_PHOI_SAY, JSON.stringify(state.xuong1PhoiSayRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG1_LOC_THANH, JSON.stringify(state.xuong1LocThanhRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X1_NAN_PLAN, JSON.stringify(state.x1NanPlans || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, JSON.stringify(state.x1KhoExports || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X1_RATES, JSON.stringify(state.x1Rates || { catOng: {}, saySinh: {}, boc: {}, locOng: {}, catMat: {}, bo: {}, phoiSay: {}, locThanh: {} })); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X1_BO_LENGTHS, JSON.stringify(state.x1BoLengthOptions || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X1_BO_WIDTHS, JSON.stringify(state.x1BoWidthOptions || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BO_ONG, JSON.stringify(state.xuong2BoOngRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BAO_THO, JSON.stringify(state.xuong2BaoThoRecords || [])); } catch (e) {}
    void persistMonthlyDomain(
      'xuong2ChonNanThoRecords',
      STORAGE_KEY_XUONG2_CHON_NAN,
      state.xuong2ChonNanThoRecords || [],
      { dropMissing: true, cacheMonths: 1 }
    ).then(result => {
      if (result.indexedError) console.error('[FB] KhÃ´ng ghi Ä‘Æ°á»£c kho IndexedDB Chá»n Nan ThÃ´:', result.indexedError);
      if (!result.persisted) {
        showToast(reportStorageFailure(
          'nháº­t kÃ½ Chá»n Nan ThÃ´',
          STORAGE_KEY_XUONG2_CHON_NAN,
          result.localError || result.indexedError
        ), 'error');
      } else if (result.indexedError) {
        showToast('Kho IndexedDB lá»—i; nháº­t kÃ½ Chá»n Nan ThÃ´ Ä‘ang Ä‘Æ°á»£c giá»¯ táº¡m trong localStorage trÃªn thiáº¿t bá»‹ nÃ y.', 'error');
      }
    }).catch(error => {
      showToast(reportStorageFailure('nháº­t kÃ½ Chá»n Nan ThÃ´', STORAGE_KEY_XUONG2_CHON_NAN, error), 'error');
    });
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BAO_TINH, JSON.stringify(state.xuong2BaoTinhRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BULLIG, JSON.stringify(state.xuong2BulligRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_CAT_VAN, JSON.stringify(state.xuong2CatVanRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_BAO_VAN, JSON.stringify(state.xuong2BaoVanRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_XUONG2_HO_TRO, JSON.stringify(state.xuong2HoTroRecords || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BULLIG_RATE, JSON.stringify(state.x2BulligRates || { gc: {}, ct: {} })); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_CAT_VAN_RATE, JSON.stringify(state.x2CatVanRates || { cat: {}, xe: {} })); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BAO_VAN_RATE, JSON.stringify(state.x2BaoVanRates || { bao: {}, cha: {} })); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_SAY_RATE, JSON.stringify(state.x2SayRates || { s1: {}, s2: {} })); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_SAY_TIMES, JSON.stringify(state.x2SayTimes || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_SAY_INCIDENT, JSON.stringify(state.x2SayIncidents || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_STAGE_INCIDENT, JSON.stringify(state.x2StageIncidents || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_BAO_TINH_RATE, JSON.stringify(state.x2BaoTinhRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_X2_EP_VAN_RATE, JSON.stringify(state.x2EpVanRates || {})); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(state.history || [])); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEY_DELETED_IDS, JSON.stringify(state.deletedIds || {})); } catch (e) {}
    syncHistorySnapshots(); // thay Ä‘á»•i Ä‘áº¿n tá»« mÃ¢y/náº¡p file â†’ Ä‘áº·t láº¡i ná»n so sÃ¡nh lá»‹ch sá»­
  }

  // Ghi toÃ n bá»™ dá»¯ liá»‡u state xuá»‘ng localStorage (dÃ¹ng chung cho apply/merge).
  // Ghi Ä‘á»“ng bá»™ (chá»‰ gá»i khi Ä‘á»“ng bá»™ mÃ¢y/xá»­ lÃ½ xung Ä‘á»™t â€” khÃ´ng pháº£i nháº­p liá»‡u
  // liÃªn tá»¥c). Cá» re-entrancy trÃ¡nh gá»i lá»“ng nhau khi renderAll() gá»i láº¡i
  // persistAllLocal() trong khi Ä‘ang ghi.
  function persistAllLocal() {
    if (persistAllLocalRunning) return;
    persistAllLocalRunning = true;
    try { _persistAllLocalDoWork(); } finally { persistAllLocalRunning = false; }
  }

  function handleRemoteSnapshot(snap) {
    const firstLoad = !fbDidLoadRemote;   // láº§n náº¡p Äáº¦U váº«n Ä‘i Ä‘Æ°á»ng Ä‘áº§y Ä‘á»§ (thiáº¿t láº­p fbLastRemote)
    fbDidLoadRemote = true;
    fbRemoteDocExists = snap.exists;
    const meta = snap.exists ? (snap.data() || {}) : {};
    // Äang Tá»° GHI (Ä‘áº©y/táº£i) â†’ KHÃ”NG bá» nhá»‹p nÃ y: Ä‘Ã¡nh dáº¥u Ä‘á»ƒ pull láº¡i NGAY sau khi
    // ghi xong. TrÆ°á»›c Ä‘Ã¢y `return` luÃ´n â†’ náº¿u mÃ¡y khÃ¡c vá»«a sá»­a Ä‘Ãºng lÃºc nÃ y thÃ¬
    // nhá»‹p Ä‘Ã³ Máº¤T, pháº£i táº£i láº¡i trang má»›i tháº¥y dá»¯ liá»‡u má»›i.
    if (fbApplying) { fbPendingPull = true; return Promise.resolve(null); }
    // â”€â”€â”€ Äá»ŠNH Dáº NG DELTA (giai Ä‘oáº¡n 2): Má»¤C Lá»¤C apps/main + doc tá»«ng miá»n â”€â”€
    // Chá»‰ táº£i doc cá»§a miá»n Äá»”I; __dh giá»‘ng há»‡t bÄƒm cá»¥c bá»™ â†’ THOÃT NGAY.
    if (snap.exists && meta && meta.__fmt === 'delta-v1' && meta.__dh) {
      fbRemoteIsDelta = true;
      fbRemoteDomainHashes = meta.__dh;
      fbRemoteHasData = Object.keys(meta.__dh).some(k => k !== 'deletedIds');
      // BÄƒm pháº£i tÃ­nh Láº I (force): cache cÃ³ thá»ƒ cÅ© náº¿u cÃ³ Ä‘Æ°á»ng ghi quÃªn vÃ´ hiá»‡u hÃ³a
      // â†’ trÆ°á»›c Ä‘Ã¢y mÃ¡y tÆ°á»Ÿng "Ä‘Ã£ giá»‘ng mÃ¢y" nÃªn KHÃ”NG táº£i, mÃ£i hiá»ƒn thá»‹ dá»¯ liá»‡u cÅ©.
      if (!firstLoad && sameHashes(meta.__dh, localHashesNow(true))) {
        markSynced(meta);
        return Promise.resolve(true);
      }
      return pullDeltaSnapshot(meta);
    }
    // Äá»‹nh dáº¡ng 1-DOC cÅ©: ghi nhá»› chá»¯ kÃ½ miá»n (náº¿u cÃ³) Ä‘á»ƒ láº§n Ä‘áº©y sau chuyá»ƒn dáº§n sang delta
    fbRemoteIsDelta = false;
    if (snap.exists && meta && meta.__dh) fbRemoteDomainHashes = meta.__dh;
    // â”€â”€â”€ THOÃT NHANH NHá»œ "CHá»® KÃ MIá»€N" (__dh) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // MÃ¢y kÃ¨m __dh (bÄƒm tá»«ng máº£ng). Náº¿u __dh GIá»NG Há»†T bÄƒm cá»¥c bá»™ â†’ hai bÃªn
    // dá»¯ liá»‡u Y Há»†T â†’ khá»i giáº£i nÃ©n/so 835KB/gá»™p. ÄÃ¢y chÃ­nh lÃ  cÃº "cáº¯t lag"
    // cho echo báº£n mÃ¬nh vá»«a Ä‘áº©y (nguyÃªn nhÃ¢n chÃ­nh web cháº­m khi online).
    // KhÃ´ng Ã¡p dá»¥ng cho láº§n náº¡p Äáº¦U (Ä‘á»ƒ thiáº¿t láº­p fbLastRemote/fbRemoteHasData).
    if (snap.exists && !firstLoad && meta && meta.__dh && sameHashes(meta.__dh, localHashesNow(true))) {
      markSynced(meta);
      return Promise.resolve(true);
    }
    // Dá»¯ liá»‡u mÃ¢y cÃ³ thá»ƒ á»Ÿ dáº¡ng gzip/shard â†’ pháº£i Láº®P RÃP Báº¤T Äá»’NG Bá»˜ trÆ°á»›c khi
    // gá»™p vá» mÃ¡y. fbRemoteSeq: náº¿u má»¥c lá»¥c Ä‘á»•i giá»¯a chá»«ng (mÃ¡y khÃ¡c vá»«a Ä‘áº©y) thÃ¬
    // káº¿t quáº£ láº¯p rÃ¡p cá»§a báº£n cÅ© bá»‹ bá» qua â€” chá»‰ Ã¡p dá»¥ng báº£n Má»šI NHáº¤T.
    // Tráº£ vá» promise Ä‘á»ƒ cÃ³ thá»ƒ chá» (dÃ¹ng trong kiá»ƒm thá»­ / Ä‘á»“ng bá»™ tuáº§n tá»±).
    const seq = ++fbRemoteSeq;
    return assembleRemoteObject(meta).then((remote) => {
      if (seq !== fbRemoteSeq) return null; // Ä‘Ã£ cÃ³ báº£n mÃ¢y má»›i hÆ¡n â†’ bá» qua
      fbLastRemote = remote;
      fbRemoteHasData = hasCloudData(remote);
      if (fbApplying) { fbPendingPull = true; return null; }   // Ä‘ang ghi â†’ pull láº¡i sau
      if (!snap.exists) return true;         // mÃ¢y chÆ°a cÃ³ dá»¯ liá»‡u -> KHÃ”NG há»i, dÃ¹ng nÃºt thá»§ cÃ´ng khi cáº§n
      if (cloudCore(remote) === cloudCore(collectCloudSnapshot())) { markSynced(meta); return true; } // giá»‘ng nhau
      // MÃ¡y nÃ y chÆ°a cÃ³ dá»¯ liá»‡u tháº­t -> nháº­n theo mÃ¢y luÃ´n, KHÃ”NG há»i (trÃ¡nh ghi Ä‘Ã¨ máº¥t dá»¯ liá»‡u)
      if (!localHasAnyData()) { applyFireSnapshot(remote); markSynced(meta); return true; }
      // Dá»¯ liá»‡u mÃ¢y KHÃC mÃ¡y -> KHÃ”NG Há»ŽI (trÃ¡nh báº¥m nháº§m gÃ¢y ghi Ä‘Ã¨): nháº­n báº£n
      // Má»šI HÆ N cho tá»«ng báº£n ghi; báº£n ghi mÃ¡y Ä‘ang cÃ³ sá»­a CHÆ¯A Äáº¨Y thÃ¬ giá»¯ báº£n mÃ¡y
      // + ghi sá»• xung Ä‘á»™t (xem mergeRemoteIntoLocal / stripDirtyFromRemote).
      if (fbRemoteHasData || hasDeletedIds(remote)) {
        mergeRemoteIntoLocal(remote, false, true, { protectDirty: true, mergeNewer: true });
      }
      if (!hasSyncBase()) { try { captureSyncBase(null, {}); } catch (e) { /* bá» qua */ } }
      markSynced(meta);
      return true;
    }).catch((e) => {
      console.warn('[FB] Lá»—i Ä‘á»c/láº¯p rÃ¡p dá»¯ liá»‡u mÃ¢y', e);
      if (Date.now() - fbReadWarnAt > 30000) {
        fbReadWarnAt = Date.now();
        showToast('Lá»—i Ä‘á»c dá»¯ liá»‡u tá»« mÃ¢y: ' + ((e && e.message) || e), 'error');
      }
      return false;
    });
  }

  // â”€â”€â”€ Sá»” XUNG Äá»˜T: giao diá»‡n cho Admin xem & chá»n â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const SYNC_DOMAIN_LABELS = {
    batches: 'LÃ´ nan (Than HÃ³a + Sáº¥y)',
    pressRecords: 'LÆ°á»£t Ã‰p VÃ¡n',
    pressNotes: 'Ghi chÃº giáº£i trÃ¬nh Ã‰p VÃ¡n',
    pressInventoryAdjustments: 'Äiá»u chá»‰nh tá»“n Ã‰p VÃ¡n',
    materialRecords: 'Nháº­p NguyÃªn Liá»‡u',
    materialRates: 'Äá»‹nh Má»©c NguyÃªn Váº­t Liá»‡u',
    planningItems: 'Káº¿ Hoáº¡ch Sáº£n Xuáº¥t',
    qcExports: 'Xuáº¥t HÃ ng QC',
    x1BoLengthOptions: 'Danh má»¥c chiá»u dÃ i Bá»• X1',
    x1BoWidthOptions: 'Danh má»¥c báº£n rá»™ng Bá»• X1',
    mechWorkPlans: 'Káº¿ hoáº¡ch cÃ´ng viá»‡c CÆ¡ Ä‘iá»‡n',
    qcFinalRecords: 'Kiá»ƒm Sau Sáº£n Xuáº¥t',
    qcPressLogs: 'Nháº­t KÃ½ Ã‰p VÃ¡n (QC)',
    x2IncidentReports: 'BÃ¡o CÃ¡o Sá»± Cá»‘ (CÃ´ng Äoáº¡n SX)',
    rateApprovals: 'PhÃª duyá»‡t Ä‘á»‹nh má»©c (theo xÆ°á»Ÿng + thÃ¡ng)',
    sysSettings: 'CÃ i Ä‘áº·t há»‡ thá»‘ng (cá» hiá»ƒn thá»‹ + quyá»n vÃ¹ng)',
    qcKilnReadings: 'Äá»™ áº¨m LÃ² Sáº¥y',
    khoNotes: 'Phiáº¿u Kho',
    x2Stocktakes: 'Kiá»ƒm KÃª BÃ£i (XÆ°á»Ÿng 2)',
    suppliers: 'NhÃ  Cung Cáº¥p',
    x1NanPlans: 'Káº¿ hoáº¡ch xuáº¥t nan X1',
    hrEmployees: 'NhÃ¢n ViÃªn',
    hrWorkerEvaluations: 'ÄÃ¡nh GiÃ¡ CÃ´ng NhÃ¢n',
    hrAssignments: 'Bá»‘ TrÃ­ NhÃ¢n Sá»±',
    hrAttendance: 'Cháº¥m CÃ´ng',
    hrCheckins: 'Giá» MÃ¡y Cháº¥m CÃ´ng',
    hrCiAcks: 'XÃ¡c Nháº­n Äá»‘i Chiáº¿u Cháº¥m CÃ´ng',
    hrPayRows: 'DÃ²ng CÃ´ng ÄÃ£ Xá»­ LÃ½ (chá»‘t lÆ°Æ¡ng)',
    hrPayLocks: 'Báº£n Chá»‘t CÃ´ng Theo ThÃ¡ng',
    xuong2CutRecords: 'Cáº¯t Chá»n (X2)',
    xuong2BoluongRecords: 'Bá»‘c Luá»“ng (X2)',
    xuong2BoOngRecords: 'Bá»• á»ng (X2)',
    xuong2BaoThoRecords: 'BÃ o ThÃ´ (X2)',
    xuong2ChonNanThoRecords: 'Chá»n Nan ThÃ´ (X2)',
    xuong2BaoTinhRecords: 'BÃ o Tinh (X2)',
    xuong2BulligRecords: 'Bullig (X2)',
    xuong2CatVanRecords: 'Cáº¯t VÃ¡n (X2)',
    xuong2BaoVanRecords: 'BÃ o VÃ¡n (X2)',
    xuong2HoTroRecords: 'Há»— Trá»£ (X2)',
    x2PhuPhamRecords: 'Phá»¥ pháº©m & BÄƒm (X2)',
    x2Stocktakes: 'Kiá»ƒm kÃª bÃ£i (X2)',
    x2YieldRates: 'Äá»‹nh má»©c tá»· lá»‡ (X2)'
  };
  function syncDomainLabel(k) { return SYNC_DOMAIN_LABELS[k] || k; }
  function renderSyncConflicts() {
    const body = document.getElementById('sync-conflict-body');
    if (!body) return;
    const list = syncConflicts();
    const countEl = document.getElementById('sync-conflict-count');
    if (countEl) countEl.textContent = list.length ? ('(' + list.length + ')') : '';
    const headEl = document.getElementById('sync-conflict-count-head');
    if (headEl) headEl.textContent = list.length ? ('(' + list.length + ')') : '';
    // NÃºt trong menu â‹® chá»‰ hiá»‡n khi CÃ“ xung Ä‘á»™t (Admin + Ban Quáº£n LÃ½ â€” CSS data-manager-only)
    const menuBtn = document.getElementById('btn-sync-conflicts');
    if (menuBtn) menuBtn.style.display = list.length ? '' : 'none';
    if (!list.length) {
      body.innerHTML = '<p class="sync-conflict-empty">KhÃ´ng cÃ³ xung Ä‘á»™t nÃ o. '
        + 'Báº£n sá»­a trÃªn mÃ¡y nÃ y vÃ  trÃªn mÃ¢y Ä‘ang khá»›p nhau.</p>';
      return;
    }
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    body.innerHTML = list.slice().reverse().map((c) => {
      const when = c.at ? new Date(c.at).toLocaleString('vi-VN') : '';
      return '<div class="sync-conflict-row">'
        + '<div class="sync-conflict-head"><strong>' + esc(syncDomainLabel(c.domain)) + '</strong>'
        + ' Â· <code>' + esc(c.recId) + '</code>'
        + '<span class="sync-conflict-time">' + esc(when) + '</span></div>'
        + '<div class="sync-conflict-cols">'
        + '<div><div class="sync-conflict-tag">Báº£n trÃªn MÃY</div><pre class="sync-conflict-json">' + esc(c.localPreview) + '</pre></div>'
        + '<div><div class="sync-conflict-tag">Báº£n trÃªn MÃ‚Y</div><pre class="sync-conflict-json">' + esc(c.remotePreview) + '</pre></div>'
        + '</div>'
        + '<div class="sync-conflict-acts">'
        + '<button class="btn btn-outline sync-conflict-btn" data-sync-conflict="local" data-sync-id="' + esc(c.id) + '">Giá»¯ báº£n mÃ¡y</button>'
        + '<button class="btn btn-outline sync-conflict-btn" data-sync-conflict="cloud" data-sync-id="' + esc(c.id) + '">Láº¥y báº£n mÃ¢y</button>'
        + '<button class="btn btn-outline sync-conflict-btn" data-sync-conflict="ack" data-sync-id="' + esc(c.id) + '">ÄÃ£ kiá»ƒm tra</button>'
        + '</div></div>';
    }).join('');
  }
  function openSyncConflicts() {
    renderSyncConflicts();
    document.getElementById('modal-sync-conflicts')?.classList.add('show');
    try { initLucide(); } catch (e) {}
  }
  function closeSyncConflicts() {
    document.getElementById('modal-sync-conflicts')?.classList.remove('show');
  }
  // Chá»n cÃ¡ch xá»­ lÃ½ 1 xung Ä‘á»™t: mÃ¡y tháº¯ng (Ä‘áº©y láº¡i) Â· mÃ¢y tháº¯ng (nháº­n báº£n mÃ¢y) Â· Ä‘Ã£ kiá»ƒm tra
  // âš  12/11/2026: "Láº¥y báº£n mÃ¢y" KHÃ”NG cÃ²n dá»±a báº£n xem trÆ°á»›c JSON (báº£n xem trÆ°á»›c bá»‹
  // cáº¯t 1500 kÃ½ tá»± nÃªn JSON.parse cÃ³ thá»ƒ há»ng â†’ nÃºt báº¥m khÃ´ng Äƒn) mÃ  Äá»ŒC Láº I Ä‘Ãºng
  // miá»n Ä‘Ã³ tá»« mÃ¢y rá»“i gá»™p Ä‘Ãºng 1 báº£n ghi/1 khÃ³a Ä‘ang lá»‡ch.
  async function applySyncConflictChoice(id, choice) {
    const st = loadSyncState();
    const row = (st.conflicts || []).find(c => c && c.id === id && !c.resolved);
    if (!row) return false;
    const listKey = row.domain;
    const isArr = Array.isArray(state[listKey]);
    const arr = isArr ? state[listKey] : null;
    let applied = false;
    if (choice === 'cloud') {
      // Chá» Ä‘á»c Ä‘Ãºng báº£n mÃ¢y â€” náº¿u tráº£ vá» Promise thÃ¬ applied luÃ´n "thÃ nh cÃ´ng" giáº£
      applied = !!(await adoptCloudRecord(listKey, row.recId));
    } else if (choice === 'local') {
      if (arr) {
        const idx = arr.findIndex(r => r && r.id === row.recId);
        if (idx >= 0) {
          arr[idx] = Object.assign({}, arr[idx], {
            updatedAt: new Date().toISOString(),
            rev: (Number(arr[idx].rev) || 0) + 1
          });
          applied = true;
        }
      } else {
        applied = true;   // miá»n dict: giá»¯ nguyÃªn sá»‘ mÃ¡y â†’ push láº¡i lÃªn mÃ¢y
      }
    } else { applied = true; }   // 'ack' = chá»‰ ghi nháº­n Ä‘Ã£ xem
    clearSyncConflict(id);
    if (applied) {
      persistAllLocal();
      renderAll();
      if (choice !== 'ack') firePushSync();
    }
    renderSyncConflicts();
    return applied;
  }
  // Äá»c láº¡i ÄÃšNG miá»n Ä‘ang lá»‡ch tá»« mÃ¢y rá»“i láº¥y vá» báº£n ghi/khÃ³a cá»§a dÃ²ng xung Ä‘á»™t.
  // Tráº£ vá» true náº¿u Ä‘Ã£ Ã¡p Ä‘Æ°á»£c. DÃ¹ng cho nÃºt "Láº¥y báº£n mÃ¢y".
  async function adoptCloudRecord(domain, recId) {
    let val = null;
    try { val = await readDomainDoc(domain); } catch (e) { val = null; }
    if (val === undefined || val === null) {
      // MÃ¢y Ä‘ang á»Ÿ Ä‘á»‹nh dáº¡ng 1-doc cÅ© â†’ láº¥y tá»« báº£n Ä‘áº§y Ä‘á»§ Ä‘Ã£ Ä‘á»c gáº§n nháº¥t
      try { val = (fbLastRemote && fbLastRemote[domain]) || null; } catch (e) { val = null; }
    }
    if (val === null || val === undefined) return false;
    let applied = false;
    if (Array.isArray(state[domain])) {
      const cur = state[domain] || [];
      const inc = Array.isArray(val) ? val.find(r => r && r.id === recId) : null;
      if (inc) {
        const idx = cur.findIndex(r => r && r.id === recId);
        if (idx >= 0) cur[idx] = inc; else cur.push(inc);
        applied = true;
      }
    } else if (state[domain] && typeof state[domain] === 'object') {
      if (!Array.isArray(val) && val && typeof val === 'object' && Object.prototype.hasOwnProperty.call(val, recId)) {
        state[domain][recId] = val[recId];
        applied = true;
      } else if (!Array.isArray(val) && val && typeof val === 'object') {
        state[domain] = Object.assign({}, state[domain], val);   // cáº£ dict
        applied = true;
      }
    }
    if (applied) {
      fbLocalHashes = null;
      try { captureSyncBase(null, {}); } catch (e) { /* láº§n sau tá»± Ä‘á»‘i chiáº¿u */ }
    }
    return applied;
  }
  const SYNC_RETRY_WAITS = [2000, 5000, 15000];   // Ä‘á»c lá»—i miá»n â†’ thá»­ láº¡i (tá»•ng 3 láº§n)
  function pullDeltaSnapshot(meta, attempt) {
    if (fbApplying) { fbPendingPull = true; return Promise.resolve(null); }  // Ä‘ang ghi â†’ pull láº¡i sau
    const remoteH = (meta && meta.__dh) || {};
    const pullKey = JSON.stringify(Object.keys(remoteH).sort().map(k => [k, remoteH[k]]));
    const activePull = fbDeltaPulls.get(pullKey);
    if (activePull) return activePull;
    const seq = ++fbRemoteSeq;
    const tryNo = Number(attempt) || 0;
    const pullTask = (async () => {
      const localH = localHashesNow(true);   // LUÃ”N tÃ­nh láº¡i â€” cache cÅ© tá»«ng lÃ m sÃ³t cáº­p nháº­t
      const changed = Object.keys(remoteH).filter(k => k !== 'deletedIds' && localH[k] !== remoteH[k]);
      const partial = {};
      if (meta && meta.deletedIds !== undefined) partial.deletedIds = meta.deletedIds;
      const vals = await Promise.all(changed.map(k => readDomainDoc(k).catch(() => undefined)));
      if (seq !== fbRemoteSeq) return null;     // Ä‘Ã£ cÃ³ má»¥c lá»¥c má»›i hÆ¡n â†’ bá»
      // KhÃ´ng nuá»‘t im láº·ng: miá»n nÃ o Ä‘á»c lá»—i/tá»“n táº¡i trong má»¥c lá»¥c mÃ  doc máº¥t
      // thÃ¬ bÃ¡o + Tá»° THá»¬ Láº I (2s â†’ 5s â†’ 15s). TrÆ°á»›c Ä‘Ã¢y chá»‰ chá» "láº§n Ä‘á»“ng bá»™ sau"
      // mÃ  láº§n sau chá»‰ xáº£y ra khi cÃ³ ngÆ°á»i ghi lÃªn mÃ¢y â†’ mÃ¡y káº¹t dá»¯ liá»‡u cÅ©.
      const missed = changed.filter((k, i) => vals[i] === undefined);
      if (missed.length) {
        console.warn('[FB] Nháº­n mÃ¢y delta: khÃ´ng Ä‘á»c Ä‘Æ°á»£c ' + missed.length + ' miá»n ('
          + missed.join(', ') + ') â€” sáº½ thá»­ láº¡i');
        setRemoteDataWarning('ChÆ°a nháº­n Ä‘á»§ dá»¯ liá»‡u má»›i tá»« Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
        if (tryNo < SYNC_RETRY_WAITS.length) {
          const wait = SYNC_RETRY_WAITS[tryNo];
          setTimeout(() => { try { if (!fbApplying) pullDeltaSnapshot(meta, tryNo + 1); } catch (e) {} }, wait);
        }
      }
      changed.forEach((k, i) => { if (vals[i] !== undefined) partial[k] = vals[i]; });
      if (fbApplying) { fbPendingPull = true; return null; }   // Ä‘ang ghi â†’ pull láº¡i sau
      // MÃ¡y chÆ°a cÃ³ dá»¯ liá»‡u tháº­t -> nháº­n tháº³ng cÃ¡c miá»n vá»«a táº£i (mÃ¡y má»›i: táº£i Ä‘á»§)
      if (!localHasAnyData()) {
        applyFireSnapshot(partial);
        if (!hasSyncBase()) { try { captureSyncBase(null, {}); } catch (e) {} }
        if (!missed.length) {
          markSynced(meta);
          if (fbHasServerSnapshot) {
            setRemoteDataWarning('');
            settleInitialSync(true);
          }
        }
        return !missed.length;
      }
      // MÃ¡y Ä‘Ã£ cÃ³ dá»¯ liá»‡u -> Tá»° Gá»˜P theo mÃ¢y: báº£n Má»šI HÆ N tháº¯ng; báº£n ghi mÃ¡y Ä‘ang
      // cÃ³ sá»­a CHÆ¯A Äáº¨Y thÃ¬ giá»¯ báº£n mÃ¡y + ghi sá»• xung Ä‘á»™t (xem mergeRemoteIntoLocal)
      if (Object.keys(partial).length) {
        mergeRemoteIntoLocal(partial, false, true, { protectDirty: true, mergeNewer: true });
      }
      // Khá»Ÿi táº¡o sá»• Ä‘á»“ng bá»™ náº¿u chÆ°a cÃ³ (miá»n khÃ´ng Ä‘á»•i â‡’ local == mÃ¢y â‡’ base = local)
      if (!hasSyncBase()) { try { captureSyncBase(null, {}); } catch (e) { /* bá» qua */ } }
      if (!missed.length) {
        markSynced(meta);
        if (fbHasServerSnapshot) {
          setRemoteDataWarning('');
          settleInitialSync(true);
        }
      }
      return !missed.length;
    })().catch((e) => {
      console.warn('[FB] Lá»—i nháº­n dá»¯ liá»‡u mÃ¢y (delta)', e);
      if (Date.now() - fbReadWarnAt > 30000) {
        fbReadWarnAt = Date.now();
        showToast('Lá»—i nháº­n dá»¯ liá»‡u mÃ¢y: ' + ((e && e.message) || e), 'error');
      }
      setRemoteDataWarning('KhÃ´ng thá»ƒ táº£i Ä‘á»§ dá»¯ liá»‡u má»›i tá»« Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
      settleInitialSync(false);
      if (tryNo < SYNC_RETRY_WAITS.length) {
        setTimeout(() => { try { if (!fbApplying) pullDeltaSnapshot(meta, tryNo + 1); } catch (err) {} }, SYNC_RETRY_WAITS[tryNo]);
      }
      return false;
    });
    let trackedPull;
    trackedPull = pullTask.finally(() => {
      if (fbDeltaPulls.get(pullKey) === trackedPull) fbDeltaPulls.delete(pullKey);
    });
    fbDeltaPulls.set(pullKey, trackedPull);
    return trackedPull;
  }

  // â”€â”€â”€ Äá»’NG Bá»˜ NGAY: Ä‘á»c má»¥c lá»¥c mÃ¢y 1 láº§n rá»“i xá»­ lÃ½ nhÆ° snapshot â”€â”€â”€â”€â”€â”€
  // DÃ¹ng cho nÃºt "Äá»“ng Bá»™ Ngay"; listener xá»­ lÃ½ thay Ä‘á»•i realtime.
  async function syncNow(opts) {
    if (!isFirebaseOnline() || !fbDb) return false;
    if (fbApplying || fbSyncing) { fbPendingPull = true; return false; }
    const force = !!(opts && opts.force);
    const now = Date.now();
    if (!force && now - fbLastSyncTryAt < SYNC_MIN_GAP_MS) return false;
    fbLastSyncTryAt = now;
    fbSyncing = true;
    updateSyncBadge();
    try {
      const snap = await cloudDocRef().get();
      const meta = snap && snap.exists ? (snap.data() || {}) : {};
      fbHasServerSnapshot = true;
      fbNetState = 'ok';
      const applied = await handleRemoteSnapshot({ exists: !!(snap && snap.exists), data: () => meta });
      if (applied !== true) {
        if (applied === false) {
          setRemoteDataWarning('ChÆ°a nháº­n Ä‘á»§ dá»¯ liá»‡u má»›i tá»« Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
          settleInitialSync(false);
        }
        return false;
      }
      setRemoteDataWarning('');
      settleInitialSync(true);
      if (snap && snap.exists) markSynced(meta);
      return true;
    } catch (e) {
      console.warn('[FB] syncNow lá»—i', e);
      if (Date.now() - fbReadWarnAt > 30000) {
        fbReadWarnAt = Date.now();
        showToast('KhÃ´ng kiá»ƒm tra Ä‘Æ°á»£c dá»¯ liá»‡u má»›i trÃªn mÃ¢y: ' + ((e && e.message) || e), 'error');
      }
      setRemoteDataWarning('KhÃ´ng kiá»ƒm tra Ä‘Æ°á»£c Firebase. Äang hiá»ƒn thá»‹ dá»¯ liá»‡u Ä‘Ã£ lÆ°u trÃªn mÃ¡y; sá»‘ liá»‡u cÃ³ thá»ƒ chÆ°a má»›i nháº¥t.');
      return false;
    } finally { fbSyncing = false; updateSyncBadge(); }
  }
  // ÄÃ¡nh dáº¥u vá»«a Ä‘á»“ng bá»™ xong (rev má»¥c lá»¥c + thá»i Ä‘iá»ƒm) â†’ badge hiá»‡n giá»
  function markSynced(meta) {
    const st = loadSyncState();
    if (meta && typeof meta.rev === 'number') st.lastRev = meta.rev;
    st.lastSyncedAt = new Date().toISOString();
    saveSyncState();
    fbLastSyncOkAt = Date.now();
    updateSyncBadge();
  }
  // CÃ³ snapshot mÃ¢y Ä‘áº¿n TRONG LÃšC Ä‘ang ghi â†’ pull láº¡i ngay sau khi ghi xong.
  // TrÆ°á»›c Ä‘Ã¢y nhá»‹p Ä‘Ã³ bá»‹ bá» â‡’ mÃ¡y khÃ¡c vá»«a sá»­a Ä‘Ãºng lÃºc nÃ y thÃ¬ pháº£i táº£i láº¡i trang.
  function resumePendingPull() {
    if (!fbPendingPull) return;
    fbPendingPull = false;
    setTimeout(() => { try { syncNow({ force: true }); } catch (e) { /* bá» qua */ } }, 300);
  }
  // Listener realtime tá»± cáº­p nháº­t khi tab hoáº¡t Ä‘á»™ng láº¡i; focus chá»‰ khÃ´i phá»¥c listener náº¿u bá»‹ ngáº¯t.
  function scheduleSyncWatch() {
    if (fbSyncWired) return;
    fbSyncWired = true;
    const ensureListener = () => {
      if (!fbUnsubDoc && isFirebaseOnline()) setupFirestoreSync();
    };
    try { window.addEventListener('focus', ensureListener); } catch (e) {}
    try {
      window.addEventListener('online', () => {
        fbNetState = 'unknown';
        updateSyncBadge();
        ensureListener();
      });
      window.addEventListener('offline', () => {
        fbNetState = 'dead';
        updateSyncBadge();
        setRemoteDataWarning('Äang ngoáº¡i tuyáº¿n. Dashboard dÃ¹ng dá»¯ liá»‡u trÃªn mÃ¡y, cÃ³ thá»ƒ chÆ°a pháº£i sá»‘ liá»‡u má»›i nháº¥t.');
        settleInitialSync(false);
      });
    } catch (e) {}
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') ensureListener();
      });
    } catch (e) {}
  }

  function applyFireSnapshot(data) {
    fbApplying = true;
    try {
      // Há»£p nháº¥t dáº¥u váº¿t xÃ³a (tombstone) tá»« mÃ¢y TRÆ¯á»šC, rá»“i lá»c má»i danh sÃ¡ch:
      // báº£n ghi Ä‘Ã£ bá»‹ xÃ³a tá»« mÃ¡y khÃ¡c khÃ´ng Ä‘Æ°á»£c há»“i sinh qua "táº£i tá»« mÃ¢y vá» mÃ¡y".
      const changedTomb = { flag: false };
      mergeTombstones(data.deletedIds, changedTomb);
      const clean = (colKey, arr) => applyTombstonesToRecordList(colKey, arr, changedTomb);
      if (data.batches) state.batches = clean('batches', data.batches);
      if (data.customCharts) state.customCharts = clean('customCharts', data.customCharts);
      if (data.materialRates) state.materialRates = clean('materialRates', data.materialRates);
      // Gá»˜P theo dáº¥u thá»i gian (má»›i hÆ¡n tháº¯ng) thay vÃ¬ ghi Ä‘Ã¨ â€” trÃ¡nh máº¥t
      // Ä‘Æ¡n giÃ¡/áº£nh cá»§a cÃ¡c láº§n nháº­p nguyÃªn liá»‡u má»›i hÆ¡n báº£n trÃªn mÃ¢y.
      if (data.materialRecords) {
        const prevRecs = state.materialRecords;
        restoreMaterialRecords(clean('materialRecords', data.materialRecords));
        // GhÃ©p láº¡i thumb cá»¥c bá»™ â€” mÃ¢y khÃ´ng mang base64 áº£nh (Ä‘Ã£ gá»¡ khi Ä‘áº©y)
        state.materialRecords = restoreLocalThumbs(prevRecs, state.materialRecords);
      }
      if (data.materialPlan !== undefined) state.materialPlan = stripTombstonedPlanWeeks(data.materialPlan || {}, changedTomb);
      if (data.planningItems) state.planningItems = clean('planningItems', data.planningItems);
      if (data.planningForecast !== undefined) state.planningForecast = data.planningForecast;
      if (data.planningStock !== undefined) state.planningStock = data.planningStock;
      if (data.qcExports) state.qcExports = clean('qcExports', data.qcExports);
      if (data.mechWorkPlans) state.mechWorkPlans = clean('mechWorkPlans', data.mechWorkPlans);
      // Äá»˜ áº¨M LÃ’ Sáº¤Y: sá»‘ Ä‘o gá»™p theo tombstone; ngÆ°á»¡ng nháº­n nguyÃªn theo mÃ¢y (táº£i vá» = ghi Ä‘Ã¨)
      if (data.qcKilnReadings) state.qcKilnReadings = clean('qcKilnReadings', data.qcKilnReadings);
      // KIá»‚M SAU Sáº¢N XUáº¤T: nháº­n theo mÃ¢y khi táº£i vá» (gá»™p theo tombstone â€” khÃ´ng há»“i sinh lÆ°á»£t Ä‘Ã£ xÃ³a)
      if (data.qcFinalRecords) state.qcFinalRecords = clean('qcFinalRecords', data.qcFinalRecords);
      // NHáº¬T KÃ THEO DÃ•I Ã‰P VÃN (verdict PASS/Fail): nháº­n theo mÃ¢y khi táº£i vá»
      if (data.qcPressLogs) state.qcPressLogs = clean('qcPressLogs', data.qcPressLogs);
      if (data.x2IncidentReports) state.x2IncidentReports = clean('x2IncidentReports', data.x2IncidentReports);
      // PHÃŠ DUYá»†T Äá»ŠNH Má»¨C: nháº­n theo mÃ¢y khi táº£i vá» (gá»™p theo id)
      if (data.rateApprovals) state.rateApprovals = clean('rateApprovals', data.rateApprovals);
      if (data.x1KhoExports) state.x1KhoExports = clean('x1KhoExports', data.x1KhoExports);
      if (data.sysSettings) { state.sysSettings = normalizeSysSettings(data.sysSettings); applySysSettings(); }
      // Äá»ŠNH Má»¨C KIá»‚M SAU Sáº¢N XUáº¤T: nháº­n theo mÃ¢y khi táº£i vá» (ghi Ä‘Ã¨ tá»«ng thÃ¡ng)
      if (data.qcFinalRates && typeof data.qcFinalRates === 'object' && !Array.isArray(data.qcFinalRates)) {
        state.qcFinalRates = Object.assign({}, state.qcFinalRates || {}, data.qcFinalRates);
      }
      // PHIáº¾U KHO: nháº­n theo mÃ¢y khi táº£i vá» (gá»™p theo tombstone â€” khÃ´ng há»“i sinh phiáº¿u Ä‘Ã£ xÃ³a)
      if (data.khoNotes) state.khoNotes = clean('khoNotes', data.khoNotes);
      // PHá»¤ PHáº¨M & BÄ‚M + KIá»‚M KÃŠ BÃƒI (gá»™p theo tombstone) + Äá»ŠNH Má»¨C Tá»¶ Lá»† (mÃ¢y tháº¯ng tá»«ng khÃ³a)
      if (data.x2PhuPhamRecords) state.x2PhuPhamRecords = clean('x2PhuPhamRecords', data.x2PhuPhamRecords);
      if (data.x2Stocktakes) state.x2Stocktakes = clean('x2Stocktakes', data.x2Stocktakes);
      if (data.x2YieldRates && typeof data.x2YieldRates === 'object' && !Array.isArray(data.x2YieldRates)) {
        state.x2YieldRates = state.x2YieldRates || {};
        ['cay', 'ong'].forEach(k => {
          if (data.x2YieldRates[k] && typeof data.x2YieldRates[k] === 'object') {
            state.x2YieldRates[k] = Object.assign({}, state.x2YieldRates[k] || {}, data.x2YieldRates[k]);
          }
        });
      }
      if (data.qcKilnThresholds !== undefined && data.qcKilnThresholds && typeof data.qcKilnThresholds === 'object') {
        state.qcKilnThresholds = data.qcKilnThresholds;
      }
      if (data.pressRecords) state.pressRecords = clean('pressRecords', data.pressRecords);
      if (data.pressNotes) state.pressNotes = clean('pressNotes', data.pressNotes);
      if (data.pressInventoryAdjustments) {
        state.pressInventoryAdjustments = clean('pressInventoryAdjustments', data.pressInventoryAdjustments);
      }
      // â”€â”€ NHáº¬T KÃ XÆ¯á»žNG 2 + DANH Má»¤C NHÃ€ CUNG (tab CÃ´ng Äoáº¡n / NguyÃªn Liá»‡u) â”€â”€
      // TRÆ¯á»šC ÄÃ‚Y THIáº¾U TOÃ€N Bá»˜ NHÃ“M NÃ€Y â†’ nÃºt "Táº£i Tá»« MÃ¢y Vá» MÃ¡y" bÃ¡o thÃ nh
      // cÃ´ng nhÆ°ng mÃ¡y váº«n giá»¯ dá»¯ liá»‡u/Ä‘á»‹nh má»©c CÅ¨ (nguyÃªn nhÃ¢n chÃ­nh cá»§a lá»—i
      // "mÃ¡y khÃ¡c khÃ´ng cáº­p nháº­t Ä‘á»‹nh má»©c â€“ hiá»‡u suáº¥t").
      if (data.xuong2CutRecords) state.xuong2CutRecords = clean('xuong2CutRecords', data.xuong2CutRecords);
      if (data.xuong2BoluongRecords) state.xuong2BoluongRecords = clean('xuong2BoluongRecords', data.xuong2BoluongRecords);
      // XÆ¯á»žNG 1 â€” 3 cÃ´ng Ä‘oáº¡n Ä‘áº§u
      if (data.xuong1CatOngRecords) state.xuong1CatOngRecords = clean('xuong1CatOngRecords', data.xuong1CatOngRecords);
      if (data.xuong1SaySinhRecords) state.xuong1SaySinhRecords = clean('xuong1SaySinhRecords', data.xuong1SaySinhRecords);
      if (data.xuong1BocRecords) state.xuong1BocRecords = clean('xuong1BocRecords', data.xuong1BocRecords);
      if (data.xuong1LocOngRecords) state.xuong1LocOngRecords = clean('xuong1LocOngRecords', data.xuong1LocOngRecords);
      if (data.xuong1CatMatRecords) state.xuong1CatMatRecords = clean('xuong1CatMatRecords', data.xuong1CatMatRecords);
      if (data.xuong1BoRecords) state.xuong1BoRecords = clean('xuong1BoRecords', data.xuong1BoRecords);
      if (data.xuong1PhoiSayRecords) state.xuong1PhoiSayRecords = clean('xuong1PhoiSayRecords', data.xuong1PhoiSayRecords);
      if (data.xuong1LocThanhRecords) state.xuong1LocThanhRecords = clean('xuong1LocThanhRecords', data.xuong1LocThanhRecords);
      if (data.x1NanPlans) state.x1NanPlans = clean('x1NanPlans', data.x1NanPlans);
      if (data.x1BoLengthOptions) {
        state.x1BoLengthOptions = [...new Set([...(state.x1BoLengthOptions || []),
          ...(Array.isArray(data.x1BoLengthOptions) ? data.x1BoLengthOptions : [])]
          .map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
      }
      if (data.x1BoWidthOptions) {
        state.x1BoWidthOptions = [...new Set([...(state.x1BoWidthOptions || []),
          ...(Array.isArray(data.x1BoWidthOptions) ? data.x1BoWidthOptions : [])]
          .map(Number).filter(n => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
      }
      if (data.xuong2BoOngRecords) state.xuong2BoOngRecords = clean('xuong2BoOngRecords', data.xuong2BoOngRecords);
      if (data.xuong2BaoThoRecords) state.xuong2BaoThoRecords = clean('xuong2BaoThoRecords', data.xuong2BaoThoRecords);
      if (data.xuong2ChonNanThoRecords) state.xuong2ChonNanThoRecords = clean('xuong2ChonNanThoRecords', data.xuong2ChonNanThoRecords);
      if (data.xuong2BulligRecords) state.xuong2BulligRecords = clean('xuong2BulligRecords', data.xuong2BulligRecords);
      if (data.xuong2CatVanRecords) state.xuong2CatVanRecords = clean('xuong2CatVanRecords', data.xuong2CatVanRecords);
      if (data.xuong2BaoVanRecords) state.xuong2BaoVanRecords = clean('xuong2BaoVanRecords', data.xuong2BaoVanRecords);
      if (data.xuong2HoTroRecords) state.xuong2HoTroRecords = clean('xuong2HoTroRecords', data.xuong2HoTroRecords);
      if (data.xuong2BaoTinhRecords) state.xuong2BaoTinhRecords = clean('xuong2BaoTinhRecords', data.xuong2BaoTinhRecords);
      if (data.suppliers) state.suppliers = clean('suppliers', data.suppliers);
      // Äá»ŠNH Má»¨C THEO THÃNG (dict pháº³ng): "táº£i vá»" = mÃ¢y tháº¯ng Tá»ªNG KHÃ“A thÃ¡ng,
      // nhÆ°ng GIá»® thÃ¡ng mÃ¡y Ä‘Ã£ Ä‘áº·t mÃ  mÃ¢y chÆ°a khai.
      ['x2CapRates', 'x2BoluongRates', 'x2BoOngRates', 'x2BaoThoRates', 'x2ChonNanRates',
        'x2BaoTinhRates', 'x2EpVanRates'
      ].forEach((key) => {
        const v = data[key];
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          state[key] = Object.assign({}, state[key] || {}, v);
        }
      });
      // 3 KHÃ“A Dá»® LIá»†U THáºº THAN HÃ“A (sá»‘ láº§n TH Â· giá» sá»± cá»‘ theo ngÃ y/cÃ´ng Ä‘oáº¡n):
      // NÃšT THá»¦ CÃ”NG "Táº£i Tá»« MÃ¢y Vá» MÃ¡y" = CHáº¾ Äá»˜ GHI Äá»€ â†’ ghi ÄÃˆ TOÃ€N Bá»˜ theo
      // mÃ¢y. TrÆ°á»›c Ä‘Ã¢y gá»™p kiá»ƒu Object.assign (giá»¯ khÃ³a mÃ¡y cÃ³ mÃ  mÃ¢y Ä‘Ã£ xÃ³a) â†’
      // ngÆ°á»i dÃ¹ng xÃ³a sá»‘ á»Ÿ mÃ¡y A, mÃ¡y B táº£i vá» váº«n giá»¯ sá»‘ cÅ© â†’ 2 mÃ¡y MÃƒI KHÃC
      // sá»‘ liá»‡u (lá»—i Ä‘Ã£ bÃ¡o 07/10/2026). KhÃ³a mÃ¡y cÃ³ mÃ  mÃ¢y khÃ´ng cÃ³ sáº½ bá»‹ gá»¡ â€”
      // Ä‘Ãºng nghÄ©a "ghi Ä‘Ã¨ dá»¯ liá»‡u mÃ¡y". (Äá»“ng bá»™ Tá»° Äá»˜NG á»Ÿ mergeRemoteIntoLocal
      // váº«n gá»™p nhÆ° cÅ© Ä‘á»ƒ khÃ´ng cuá»‘n máº¥t báº£n sá»­a Ä‘ang chá» Ä‘áº©y.)
      ['x2SayTimes', 'x2SayIncidents', 'x2StageIncidents'].forEach((key) => {
        const v = data[key];
        if (v && typeof v === 'object' && !Array.isArray(v)) state[key] = Object.assign({}, v);
      });
      // 2 dict Lá»’NG: x2SayRates { s1, s2 } Â· x2BulligRates { gc, ct }
      if (data.x2SayRates && typeof data.x2SayRates === 'object' && !Array.isArray(data.x2SayRates)) {
        const src = data.x2SayRates;
        state.x2SayRates = state.x2SayRates || { s1: {}, s2: {} };
        ['s1', 's2'].forEach((k) => {
          if (src[k] && typeof src[k] === 'object') state.x2SayRates[k] = Object.assign({}, state.x2SayRates[k] || {}, src[k]);
        });
      }
      // Äá»‹nh má»©c XÆ¯á»žNG 1 (dict Lá»’NG 3 khá»‘i) â€” "Táº£i MÃ¢y Vá»" = mÃ¢y tháº¯ng tá»«ng thÃ¡ng
      if (data.x1Rates && typeof data.x1Rates === 'object' && !Array.isArray(data.x1Rates)) {
        const src = data.x1Rates;
        state.x1Rates = state.x1Rates || { catOng: {}, saySinh: {}, boc: {}, locOng: {}, catMat: {}, bo: {}, phoiSay: {}, locThanh: {} };
        ['catOng', 'saySinh', 'boc', 'locOng', 'catMat', 'bo', 'phoiSay', 'locThanh'].forEach((k) => {
          if (src[k] && typeof src[k] === 'object') state.x1Rates[k] = Object.assign({}, state.x1Rates[k] || {}, src[k]);
        });
      }
      if (data.x2BulligRates && typeof data.x2BulligRates === 'object' && !Array.isArray(data.x2BulligRates)) {
        const src = data.x2BulligRates;
        state.x2BulligRates = state.x2BulligRates || { gc: {}, ct: {} };
        ['gc', 'ct'].forEach((k) => {
          if (src[k] && typeof src[k] === 'object') state.x2BulligRates[k] = Object.assign({}, state.x2BulligRates[k] || {}, src[k]);
        });
      }
      if (data.x2CatVanRates && typeof data.x2CatVanRates === 'object' && !Array.isArray(data.x2CatVanRates)) {
        const src = data.x2CatVanRates;
        state.x2CatVanRates = state.x2CatVanRates || { cat: {}, xe: {} };
        ['cat', 'xe'].forEach((k) => {
          if (src[k] && typeof src[k] === 'object') state.x2CatVanRates[k] = Object.assign({}, state.x2CatVanRates[k] || {}, src[k]);
        });
      }
      if (data.x2BaoVanRates && typeof data.x2BaoVanRates === 'object' && !Array.isArray(data.x2BaoVanRates)) {
        const src = data.x2BaoVanRates;
        state.x2BaoVanRates = state.x2BaoVanRates || { bao: {}, cha: {} };
        ['bao', 'cha'].forEach((k) => {
          if (src[k] && typeof src[k] === 'object') state.x2BaoVanRates[k] = Object.assign({}, state.x2BaoVanRates[k] || {}, src[k]);
        });
      }
      // Vá»‹ trÃ­ sáº¥y + cá»¡ Ä‘áº§u ra BÃ o thanh khai bÃ¡o thÃªm â€” há»£p nháº¥t 2 chiá»u
      if (Array.isArray(data.x2LotLocations) && data.x2LotLocations.length) {
        state.x2LotLocations = unionNamedList(state.x2LotLocations, data.x2LotLocations);
      }
      if (Array.isArray(data.x2BaoThanhOutSizes) && data.x2BaoThanhOutSizes.length) {
        state.x2BaoThanhOutSizes = unionNamedList(state.x2BaoThanhOutSizes, data.x2BaoThanhOutSizes);
      }
      if (data.hrEmployees) state.hrEmployees = clean('hrEmployees', data.hrEmployees);
      if (data.hrLeaves) state.hrLeaves = clean('hrLeaves', data.hrLeaves);
      if (data.hrRecruitment) state.hrRecruitment = clean('hrRecruitment', data.hrRecruitment);
      if (data.hrPositionNeeds) state.hrPositionNeeds = clean('hrPositionNeeds', data.hrPositionNeeds);
      if (data.hrShifts) state.hrShifts = clean('hrShifts', data.hrShifts);
      if (data.hrAssignments) state.hrAssignments = clean('hrAssignments', data.hrAssignments);
      if (data.hrPositions) state.hrPositions = clean('hrPositions', data.hrPositions);
      if (data.hrAttendance) state.hrAttendance = clean('hrAttendance', data.hrAttendance);
      if (data.hrCheckins) state.hrCheckins = clean('hrCheckins', data.hrCheckins);
      if (data.hrCiAcks) state.hrCiAcks = clean('hrCiAcks', data.hrCiAcks);
      if (data.hrPayRows) state.hrPayRows = clean('hrPayRows', data.hrPayRows);
      if (data.hrPayLocks) state.hrPayLocks = clean('hrPayLocks', data.hrPayLocks);
      if (data.hrOvertimes) state.hrOvertimes = clean('hrOvertimes', data.hrOvertimes);
      if (data.hrWorkCalendar) state.hrWorkCalendar = mergeKeyedDict(state.hrWorkCalendar || {}, data.hrWorkCalendar);
      if (data.hrWorkerEvaluations) state.hrWorkerEvaluations = clean('hrWorkerEvaluations', data.hrWorkerEvaluations);
      if (data.history) {
        // Lá»‹ch sá»­ tá»« mÃ¢y: gá»™p thÃªm cÃ¡c dÃ²ng mÃ¡y chÆ°a cÃ³ + giá»›i háº¡n sá»‘ dÃ²ng
        state.history = mergeAddMissing(state.history || [], data.history || []);
        if (state.history.length > HISTORY_LIMIT) state.history = state.history.slice(-HISTORY_LIMIT);
      }
      if (changedTomb.flag) saveDeletedIds();
      syncHistorySnapshots();
      persistAllLocal();
      // MÃ¡y vá»«a khá»›p vá»›i mÃ¢y -> cáº­p nháº­t má»‘c "Ä‘Ã£ Ä‘á»“ng bá»™" Ä‘á»ƒ láº§n so sÃ¡nh sau chÃ­nh xÃ¡c
      try { fbSeedCore = cloudCore(collectCloudSnapshot()); } catch (e) {}
      fbLocalHashes = null; // vá»«a Ã¡p dá»¯ liá»‡u mÃ¢y â†’ bÄƒm miá»n cáº§n tÃ­nh láº¡i
      clearPendingLocal();  // táº£i vá» = ghi Ä‘Ã¨ chá»§ Ä‘á»™ng â†’ coi nhÆ° Ä‘Ã£ Ä‘á»“ng bá»™ vá»›i mÃ¢y
      // Táº£i vá» = mÃ¡y Ä‘Ã£ báº±ng mÃ¢y â†’ Ä‘áº·t láº¡i sá»• Ä‘á»“ng bá»™ (dirty rá»—ng)
      try { loadSyncState(); captureSyncBase(null, {}); if (data && typeof data.rev === 'number') fbSyncState.lastRev = data.rev; markSynced(data); } catch (e) {}
      renderAll();
    } finally { fbApplying = false; updateSyncBadge(); resumePendingPull(); }
  }

  // CÃ³ quyá»n ghi dá»¯ liá»‡u lÃªn mÃ¢y khÃ´ng? (Quáº£n Trá»‹ / NgÆ°á»i Chá»‰nh Sá»­a / Ban Quáº£n LÃ½)
  // TrÆ°á»›c Ä‘Ã¢y Ban Quáº£n LÃ½ bá»‹ cháº·n Ä‘áº©y dá»¯ liá»‡u: láº§n XÃ“A cá»§a há» khÃ´ng bao giá» lÃªn
  // mÃ¢y â†’ dÃ²ng Ä‘Ã£ xÃ³a "sá»‘ng láº¡i" sau má»—i láº§n táº£i láº¡i trang (nguyÃªn nhÃ¢n chÃ­nh).
  function canPushToCloud() {
    const r = state.currentUser ? state.currentUser.role : null;
    return r === 'admin' || r === 'editor' || r === 'manager';
  }

  // â”€â”€â”€ BADGE TRáº NG THÃI Äá»’NG Bá»˜ (header) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Cho ngÆ°á»i dÃ¹ng biáº¿t dá»¯ liá»‡u Ä‘Ã£ lÃªn mÃ¢y hay chÆ°a mÃ  khÃ´ng pháº£i Ä‘oÃ¡n/báº¥m nÃºt:
  //   ðŸŸ¢ ÄÃ£ Ä‘á»“ng bá»™ Â· ðŸŸ¡ Äang chá» Ä‘áº©y / Ä‘ang nháº­n Â· ðŸ”´ Máº¥t máº¡ng Â· âšª chÆ°a Ä‘Äƒng nháº­p/offline
  let fbBadgeWired = false;
  function updateSyncBadge() {
    const el = document.getElementById('sync-status-badge');
    if (!el) return;
    const txt = document.getElementById('sync-status-text');
    let cls = 'ok', label = 'ÄÃ£ Ä‘á»“ng bá»™';
    const hhmmss = (ts) => {
      const d = new Date(ts);
      const p = (n) => String(n).padStart(2, '0');
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    };
    if (!window.__BAMBOO_FIREBASE_READY__ || !fbEnabled) { cls = 'off'; label = 'MÃ¡y cá»¥c bá»™ (offline)'; }
    else if (!navigator.onLine) { cls = 'err'; label = 'Máº¥t máº¡ng â€” chá» Ä‘á»“ng bá»™ láº¡i'; }
    else if (fbNetState === 'dead') { cls = 'err'; label = 'KhÃ´ng káº¿t ná»‘i Ä‘Æ°á»£c mÃ¢y â€” ghi táº¡m trÃªn mÃ¡y'; }
    else if (!fbAuthLoaded) { cls = 'wait'; label = 'Äang káº¿t ná»‘i mÃ¢yâ€¦'; }
    else if (!state.currentUser) { cls = 'off'; label = 'ChÆ°a Ä‘Äƒng nháº­p â€” chá»‰ xem'; }
    else if (!canPushToCloud()) { cls = 'off'; label = 'Chá»‰ xem â€” khÃ´ng Ä‘áº©y mÃ¢y'; }
    else if (fbApplying) { cls = 'wait'; label = 'Äang nháº­n dá»¯ liá»‡u mÃ¢yâ€¦'; }
    else if (fbSyncing) { cls = 'wait'; label = 'Äang kiá»ƒm tra dá»¯ liá»‡u má»›iâ€¦'; }
    else if (fbDirty) { cls = 'wait'; label = 'Äang chá» Ä‘áº©y lÃªn mÃ¢yâ€¦'; }
    else if (fbLastSyncOkAt) { label = 'ÄÃ£ Ä‘á»“ng bá»™ ' + hhmmss(fbLastSyncOkAt); }
    el.className = 'sync-status-badge ' + cls;
    if (txt) txt.textContent = label;
    el.setAttribute('aria-label', label);
    const conflictN = fbSyncState ? (fbSyncState.conflicts || []).filter(c => c && !c.resolved).length : 0;
    const conflictBtn = document.getElementById('btn-sync-conflicts');
    // Sá»‘ "viá»‡c chÆ°a lÃªn mÃ¢y" cáº¡nh má»¥c menu â‹® (cache 20 giÃ¢y â€” khÃ´ng quÃ©t láº¡i liÃªn tá»¥c)
    try {
      const cntEl = document.getElementById('pending-count');
      if (cntEl) {
        // Chá»‰ quÃ©t khi THáº¬T Sá»° cÃ³ gÃ¬ chá» (trÃ¡nh bÄƒm toÃ n bá»™ dá»¯ liá»‡u má»—i láº§n cáº­p nháº­t badge)
        const pn = (fbDirty || pendingLocalChanges()) ? pendingRecordsCached().length : 0;
        cntEl.textContent = pn ? '(' + pn + ')' : '';
      }
    } catch (e) { /* bá» qua */ }
    if (conflictBtn) conflictBtn.style.display = conflictN ? '' : 'none';
    try { updateSyncPendingBanner(); } catch (e) { /* bá» qua */ }
    try { updateSyncFreshBanner(); } catch (e) { /* bá» qua */ }
    el.title = 'Tráº¡ng thÃ¡i Ä‘á»“ng bá»™ dá»¯ liá»‡u mÃ¢y (tá»± Ä‘á»™ng 2 chiá»u)'
      + (fbSyncState && fbSyncState.lastSyncedAt ? '\nLáº§n Ä‘á»“ng bá»™ gáº§n nháº¥t: ' + new Date(fbSyncState.lastSyncedAt).toLocaleString('vi-VN') : '')
      + (conflictN ? '\nâš  CÃ³ ' + conflictN + ' báº£n ghi xung Ä‘á»™t â€” má»Ÿ menu â‹® â†’ Xung Äá»™t Äá»“ng Bá»™' : '');
  }
  function wireSyncBadgeListeners() {
    if (fbBadgeWired) return;
    fbBadgeWired = true;
    window.addEventListener('online', updateSyncBadge);
    window.addEventListener('offline', updateSyncBadge);
    document.addEventListener('visibilitychange', updateSyncBadge);
  }

  // â”€â”€â”€ Dáº¢I "ÄANG Cáº¬P NHáº¬T Sá» LIá»†U Tá»ª MÃY KHÃC" (11/2026 â€” náº¡p theo vai trÃ²) â”€â”€
  // Hiá»‡n tá»« lÃºc má»Ÿ app tá»›i khi láº§n Ä‘á»“ng bá»™ Äáº¦U hoÃ n táº¥t (Ä‘Ã£ nháº­n dá»¯ liá»‡u mÃ¢y
  // â‰¥ 1 láº§n) â†’ ngÆ°á»i dÃ¹ng biáº¿t báº£ng/cÃ´ng Ä‘oáº¡n cÃ³ thá»ƒ CHÆ¯A Ä‘á»§ sá»‘ má»›i nháº¥t, khá»i
  // tÆ°á»Ÿng sá»‘ liá»‡u sai. Offline / mÃ¡y cá»¥c bá»™ â†’ áº©n (badge Ä‘Ã£ bÃ¡o Ä‘á»/xÃ¡m).
  function cloudInitialSyncPending() {
    return !!window.__BAMBOO_FIREBASE_READY__ && fbEnabled && !fbDidLoadRemote
      && (typeof navigator === 'undefined' || navigator.onLine !== false);
  }
  function updateSyncFreshBanner() {
    const el = document.getElementById('sync-fresh-banner');
    if (!el) return;
    el.hidden = !cloudInitialSyncPending();
  }

  // â”€â”€â”€ Äáº¨Y MÃ‚Y THEO CHUá»–I VIá»†C (idle-debounce) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // TrÆ°á»›c Ä‘Ã¢y debounce 600ms: má»—i láº§n lÆ°u/xÃ³a (thÆ°á»ng cÃ¡ch nhau hÆ¡n 600ms vÃ¬ cÃ³
  // bÆ°á»›c confirm()) lÃ  1 láº§n Ä‘áº©y FULL payload â€” serialize ~800KB nhiá»u láº§n +
  // gzip + ghi Firestore + echo nháº­n/giáº£i nÃ©n â†’ chÃ­nh lÃ  nguyÃªn nhÃ¢n web cháº­m
  // khi ngÆ°á»i dÃ¹ng lÃ m LIÃŠN Tá»¤C (xÃ³a tá»«ng lÃ´, nháº­p liÃªn tiáº¿pâ€¦).
  // Nay: chá»‰ Ä‘áº©y khi NGÆ¯á»œI DÃ™NG NGá»ªNG THAO TÃC 5 giÃ¢y; chuá»—i viá»‡c kÃ©o dÃ i quÃ¡
  // 30 giÃ¢y ká»ƒ tá»« thay Ä‘á»•i Äáº¦U váº«n Ä‘Æ°á»£c Ä‘áº©y 1 láº§n (chá»‘ng Ä‘á»ƒ dá»¯ liá»‡u cÅ© quÃ¡ lÃ¢u).
  // Váº«n Ä‘áº©y NGAY khi: áº©n tab / rá»i trang / online trá»Ÿ láº¡i / vá»«a Ä‘Äƒng nháº­p
  // (flushPendingCloudPush giá»¯ nguyÃªn) â†’ khÃ´ng tÄƒng nguy cÆ¡ máº¥t dá»¯ liá»‡u.
  const FB_PUSH_IDLE_MS = 5000;      // Ä‘á»£i "ngá»«ng viá»‡c" 5 giÃ¢y rá»“i má»›i Ä‘áº©y
  const FB_PUSH_MAX_WAIT_MS = 30000; // chuá»—i viá»‡c dÃ i quÃ¡ 30 giÃ¢y váº«n Ä‘áº©y 1 láº§n
  const FB_PUSH_RETRY_WAITS = [5000, 15000, 60000];
  let fbPushFirstAt = 0;             // thá»i Ä‘iá»ƒm thay Ä‘á»•i Äáº¦U TIÃŠN cá»§a chuá»—i Ä‘ang chá»
  let fbPushRetryAttempt = 0;

  function isRetryablePushError(err) {
    const code = String((err && err.code) || '').toLowerCase().split('/').pop();
    return ['aborted', 'cancelled', 'deadline-exceeded', 'network-request-failed', 'resource-exhausted', 'unavailable'].includes(code);
  }

  function schedulePushRetry() {
    if (!fbDirty || fbPushRetryAttempt >= FB_PUSH_RETRY_WAITS.length) return;
    clearTimeout(fbPushTimer);
    const wait = FB_PUSH_RETRY_WAITS[fbPushRetryAttempt++];
    fbPushTimer = setTimeout(() => {
      fbPushTimer = null;
      doFirePush();
    }, wait);
  }

  // Äáº©y dá»¯ liá»‡u hiá»‡n táº¡i lÃªn mÃ¢y (admin/editor/manager)
  function firePushSync() {
    fbLocalHashes = null; // cÃ³ thay Ä‘á»•i cá»¥c bá»™ â†’ bÄƒm miá»n cáº§n tÃ­nh láº¡i
    fbChangeVersion++;
    // ÄÃ¡nh dáº¥u "báº£n sá»­a CHÆ¯A lÃªn mÃ¢y" (lÆ°u xuá»‘ng mÃ¡y â€” váº«n nhá»› sau khi táº£i láº¡i
    // trang). Chá»‰ Ä‘áº·t khi ngÆ°á»i dÃ¹ng CÃ“ QUYá»€N Ä‘áº©y: mÃ¡y chá»‰-xem khÃ´ng bao giá»
    // Ä‘áº©y nÃªn khÃ´ng Ä‘áº·t â†’ luÃ´n nháº­n Ä‘á»‹nh má»©c má»›i tá»« mÃ¢y.
    if (state.currentUser && canPushToCloud()) markPendingLocal();
    if (!isFirebaseOnline() || !fbAuthLoaded || !state.currentUser || !canPushToCloud()) {
      // CÃ³ thay Ä‘á»•i nhÆ°ng Ä‘iá»u kiá»‡n Ä‘áº©y chÆ°a Ä‘á»§ -> Ä‘Ã¡nh dáº¥u "báº©n" vÃ  cáº£nh bÃ¡o Ã­t thÃ´i
      fbDirty = true;
      warnSyncBlocked();
      return;
    }
    fbDirty = true;
    fbPushRetryAttempt = 0;
    const now = Date.now();
    if (!fbPushFirstAt) fbPushFirstAt = now;          // má»Ÿ chuá»—i má»›i
    clearTimeout(fbPushTimer);
    // Háº¹n láº§n Ä‘áº©y: chá» "ngá»«ng viá»‡c" 5s, nhÆ°ng KHÃ”NG hoÃ£n quÃ¡ 30s ká»ƒ tá»« thay Ä‘á»•i Ä‘áº§u
    const waitMax = FB_PUSH_MAX_WAIT_MS - (now - fbPushFirstAt);
    fbPushTimer = setTimeout(() => {
      fbPushTimer = null;
      doFirePush();
    }, Math.max(0, Math.min(FB_PUSH_IDLE_MS, waitMax)));
    updateSyncBadge();
  }

  // Cáº£nh bÃ¡o (tá»‘i Ä‘a 1 láº§n/90 giÃ¢y) vÃ¬ sao dá»¯ liá»‡u chÆ°a lÃªn mÃ¢y
  function warnSyncBlocked() {
    if (Date.now() - fbSyncWarnAt < 90000) return;
    fbSyncWarnAt = Date.now();
    if (!window.__BAMBOO_FIREBASE_READY__ || !navigator.onLine) {
      showToast('CÃ³ thay Ä‘á»•i má»›i nhÆ°ng Ä‘ang OFFLINE â€” dá»¯ liá»‡u sáº½ náº±m trÃªn mÃ¡y nÃ y cho tá»›i khi Ä‘á»“ng bá»™ lÃªn mÃ¢y.', 'info');
    } else if (!state.currentUser) {
      showToast('CÃ³ thay Ä‘á»•i má»›i nhÆ°ng CHÆ¯A ÄÄ‚NG NHÃ‚P â€” hÃ£y Ä‘Äƒng nháº­p quyá»n Sá»­a/Quáº£n trá»‹ Ä‘á»ƒ dá»¯ liá»‡u lÃªn mÃ¢y dÃ¹ng chung.', 'info');
    } else {
      showToast(`TÃ i khoáº£n "${state.currentUser.fullname || state.currentUser.email}" chá»‰ xem â€” khÃ´ng cÃ³ quyá»n ghi dá»¯ liá»‡u lÃªn mÃ¢y (cáº§n NgÆ°á»i Chá»‰nh Sá»­a / Ban Quáº£n LÃ½ / Quáº£n Trá»‹).`, 'info');
    }
  }

  // Äáº©y NGAY pháº§n dá»¯ liá»‡u chá» Ä‘áº©y (dÃ¹ng khi rá»i trang / vá»«a cÃ³ quyá»n / vá»«a online)
  function flushPendingCloudPush() {
    if (!fbDirty && pendingLocalChanges()) fbDirty = true;
    if (!fbDirty) return Promise.resolve(true);
    clearTimeout(fbPushTimer);
    fbPushTimer = null;
    fbPushRetryAttempt = 0;
    return doFirePush();
  }

  async function doFirePush() {
    if (fbApplying) {
      if (fbDirty && !fbPushTimer) {
        fbPushTimer = setTimeout(() => {
          fbPushTimer = null;
          if (fbDirty) doFirePush();
        }, 1000);
      }
      return false;
    }
    if (!fbDidLoadRemote) {
      // ChÆ°a nháº­n dá»¯ liá»‡u mÃ¢y láº§n nÃ o -> háº¹n thá»­ láº¡i thay vÃ¬ bá» im láº·ng (dá»¯ liá»‡u káº¹t trÃªn mÃ¡y)
      if (fbDirty) {
        clearTimeout(fbPushTimer);
        fbPushTimer = setTimeout(() => {
          fbPushTimer = null;
          if (fbDirty) doFirePush();
        }, 3000);
      }
      return false;
    }
    fbPushFirstAt = 0; // chuá»—i thay Ä‘á»•i nÃ y Ä‘Ã£ Ä‘Æ°á»£c xá»­ lÃ½ â€” thao tÃ¡c káº¿ tiáº¿p má»Ÿ chuá»—i má»›i
    if (fbSeedCore && cloudCore(collectCloudSnapshot()) === fbSeedCore) {
      fbDirty = false;
      fbPushRetryAttempt = 0;
      clearPendingLocal();
      return true;
    } // chÆ°a cÃ³ thay Ä‘á»•i thá»±c táº¿
    if (!isFirebaseOnline() || !state.currentUser || !canPushToCloud()) return false; // giá»¯ cá» báº©n, chá» láº§n sau
    const pushVersion = fbChangeVersion;
    fbApplying = true;
    try {
      const t0 = Date.now();
      const res = await writeCloudSnapshot();
      // Log Ä‘o 1 dÃ²ng: KB Â· cháº¿ Ä‘á»™ (plain/gzip/shard) Â· thá»i gian ms â€” Ä‘á»ƒ phÃ¢n biá»‡t
      // cháº­m do Máº NG/host (ms lá»›n, KB nhá») hay do PAYLOAD (KB lá»›n)
      console.log('[FB] ÄÃ£ Ä‘áº©y: ' + Math.round(((res && res.size) || 0) / 1024) + 'KB'
        + ' Â· cháº¿ Ä‘á»™ ' + ((res && res.mode) || '?')
        + ' Â· ' + (Date.now() - t0) + 'ms');
      if (fbChangeVersion === pushVersion) {
        fbDirty = false;
        fbPushRetryAttempt = 0;
        clearPendingLocal(); // Ä‘Ã£ lÃªn mÃ¢y â†’ háº¿t cáº£nh "báº£n sá»­a chÆ°a Ä‘á»“ng bá»™"
        try { fbSeedCore = cloudCore(collectCloudSnapshot()); } catch (e) {}
        // Äáº©y xong = cÃ¡c báº£n ghi dirty Ä‘Ã£ náº±m trÃªn mÃ¢y â†’ Ä‘áº·t láº¡i sá»• Ä‘á»“ng bá»™ (dirty rá»—ng)
        try { captureSyncBase(null, {}); markSynced({ rev: (res && typeof res.rev === 'number') ? res.rev : undefined }); } catch (e) {}
      } else {
        fbDirty = true;
      }
      // AUTO BACKUP: báº£n cáº¥t cá»¥c bá»™ (throttle 5 phÃºt) + backup mÃ¢y 1 láº§n/ngÃ y
      captureAutoBackup('Sau khi Ä‘á»“ng bá»™ mÃ¢y', false);
      maybeWriteCloudBackup();
      return true;
    } catch (e) {
      console.warn('[FB] Lá»—i Ä‘áº©y dá»¯ liá»‡u', e);
      showToast('KhÃ´ng Ä‘á»“ng bá»™ lÃªn mÃ¢y: ' + e.message, 'error');
      if (isPermDeniedErr(e)) deepPermissionDiagnosis();
      else if (isRetryablePushError(e)) schedulePushRetry();
      return false;
    } finally {
      fbApplying = false;
      updateSyncBadge();
      // CÃ³ snapshot mÃ¢y Ä‘áº¿n trong lÃºc Ä‘ang ghi â†’ pull láº¡i NGAY (khÃ´ng bá» máº¥t nhá»‹p)
      resumePendingPull();
    }
  }

  // Dá»¯ liá»‡u cÃ³ "tháº­t" trÃªn mÃ¢y: materialRecords (tab NguyÃªn Liá»‡u) cÅ©ng lÃ  dá»¯ liá»‡u thá»±c â€”
  // náº¿u khÃ´ng tÃ­nh thÃ¬ mÃ¢y rá»—ng + mÃ¡y cÃ³ nguyÃªn liá»‡u sáº½ bá»‹ coi lÃ  "mÃ¡y khÃ´ng cÃ³ gÃ¬".
  function hasCloudData(data) {
    if (!data) return false;
    const arrFilled = (v) => Array.isArray(v) && v.length > 0;
    if (arrFilled(data.batches) || arrFilled(data.customCharts) ||
        arrFilled(data.materialRates) || arrFilled(data.planningItems) ||
        arrFilled(data.pressRecords) || arrFilled(data.pressInventoryAdjustments) ||
        arrFilled(data.materialRecords)) return true;
    if (data.planningForecast && typeof data.planningForecast === 'object' && Object.keys(data.planningForecast).length > 0) return true;
    if (data.planningStock && typeof data.planningStock === 'object' && Object.keys(data.planningStock).length > 0) return true;
    if (data.materialPlan && typeof data.materialPlan === 'object' && Object.keys(data.materialPlan).length > 0) return true;
    return false;
  }

  // Cá»¥c bá»™ (mÃ¡y nÃ y) cÃ³ dá»¯ liá»‡u nÃ o khÃ´ng
  function localHasAnyData() {
    if (Array.isArray(state.batches) && state.batches.length) return true;
    if (Array.isArray(state.materialRates) && state.materialRates.length) return true;
    if (Array.isArray(state.planningItems) && state.planningItems.length) return true;
    if (Array.isArray(state.customCharts) && state.customCharts.length) return true;
    if (Array.isArray(state.pressRecords) && state.pressRecords.length) return true;
    if (Array.isArray(state.pressInventoryAdjustments) && state.pressInventoryAdjustments.length) return true;
    if (Array.isArray(state.materialRecords) && state.materialRecords.length) return true;
    if (state.planningForecast && typeof state.planningForecast === 'object' && Object.keys(state.planningForecast).length) return true;
    if (state.planningStock && typeof state.planningStock === 'object' && Object.keys(state.planningStock).length) return true;
    if (state.materialPlan && typeof state.materialPlan === 'object' && Object.keys(state.materialPlan).length) return true;
    return false;
  }

  // Äáº©y Máº NH toÃ n bá»™ dá»¯ liá»‡u hiá»‡n táº¡i (local) lÃªn mÃ¢y - dÃ¹ng cho nÃºt thá»§ cÃ´ng
  async function uploadLocalDataToCloud() {
    if (!isFirebaseOnline()) { showToast('ChÆ°a á»Ÿ cháº¿ Ä‘á»™ online (cáº§n káº¿t ná»‘i máº¡ng + SDK)', 'error'); return; }
    if (!state.currentUser) { showToast('ChÆ°a Ä‘Äƒng nháº­p', 'error'); return; }
    if (!canPushToCloud()) { showToast('Báº¡n khÃ´ng cÃ³ quyá»n ghi dá»¯ liá»‡u lÃªn mÃ¢y (cáº§n NgÆ°á»i Chá»‰nh Sá»­a / Ban Quáº£n LÃ½ / Quáº£n Trá»‹).', 'error'); return; }
    if (!fbDidLoadRemote) {
      showToast('Äang chá» dá»¯ liá»‡u tá»« mÃ¢y... Thá»­ láº¡i sau 1 giÃ¢y', 'info');
      setTimeout(uploadLocalDataToCloud, 1200);
      return;
    }
    if (fbApplying) return;
    fbApplying = true;
    // LOADING "nÃ´ng dÃ¢n cháº·t tre" â€” CHá»ˆ 2 NÃšT THá»¦ CÃ”NG (Ä‘áº©y/táº£i); auto push
    // ná»n giá»¯ nguyÃªn (badge sync Ä‘Ã£ bÃ¡o, khÃ´ng che mÃ n hÃ¬nh ngÆ°á»i dÃ¹ng).
    showTreLoading('Äang Ä‘áº©y dá»¯ liá»‡u lÃªn mÃ¢yâ€¦');
    let treOk = false;
    try {
      // Gá»˜P KHÃ‰O trÆ°á»›c khi Ä‘áº©y: bá»• sung cÃ¡c báº£n ghi Ä‘ang cÃ³ trÃªn mÃ¢y mÃ  mÃ¡y nÃ y
      // CHÆ¯A cÃ³ -> nÃºt "Äá»“ng Bá»™ Dá»¯ Liá»‡u MÃ¡y LÃªn MÃ¢y" khÃ´ng cÃ²n nguy cÆ¡ xÃ³a máº¥t
      // dá»¯ liá»‡u má»›i vá»«a Ä‘Æ°á»£c mÃ¡y khÃ¡c thÃªm lÃªn mÃ¢y (nguyÃªn nhÃ¢n "thÃ nh cÃ´ng
      // nhÆ°ng dá»¯ liá»‡u má»›i biáº¿n máº¥t"). Tombstone tá»« mÃ¢y cÅ©ng Ä‘Æ°á»£c gá»™p trÆ°á»›c Ä‘á»ƒ
      // báº£n ghi Ä‘Ã£ bá»‹ mÃ¡y khÃ¡c xÃ³a KHÃ”NG bá»‹ Ä‘áº©y ngÆ°á»£c láº¡i lÃªn mÃ¢y.
      let mergedFromCloud = false;
      // Äá»c TRá»°C TIáº¾P báº£n mÃ¢y Má»šI NHáº¤T (fbLastRemote chá»‰ cÃ³ á»Ÿ Ä‘á»‹nh dáº¡ng cÅ© vÃ  cÃ³
      // thá»ƒ ÄÃƒ CÅ¨ náº¿u listener bá»‹ sÃ³t) â€” vá»«a Ä‘á»ƒ gá»™p khÃ©o trÆ°á»›c khi Ä‘áº©y, vá»«a LÃ€M
      // Má»šI chá»¯ kÃ½ miá»n (fbRemoteDomainHashes) cho láº§n ghi delta: khÃ´ng thÃ¬ láº§n
      // Ä‘áº©y so nháº§m cache cÅ© â†’ Bá»Ž GHI doc miá»n mÃ¡y khÃ¡c vá»«a Ä‘á»•i â†’ mÃ¡y khÃ¡c táº£i
      // vá» váº«n khÃ¡c sá»‘ liá»‡u (lá»—i Ä‘Ã£ bÃ¡o 07/10/2026).
      let full = null;
      try { full = await readFullCloudObject(); } catch (e) { full = null; } // Ä‘á»c lá»—i â†’ chá»¯ kÃ½ váº«n Ä‘Ã£ lÃ m má»›i, láº§n Ä‘áº©y sau tá»± chá»¯a
      if (!full) full = fbLastRemote;
      if (full && (hasCloudData(full) || hasDeletedIds(full)) &&
          cloudCore(full) !== cloudCore(collectCloudSnapshot())) {
        mergedFromCloud = mergeRemoteIntoLocal(full, true);
      }
      const w = await writeCloudSnapshot();
      treOk = true; // Ä‘áº©y xong â†’ tre GÃƒY
      fbDirty = false;
      clearPendingLocal(); // báº£n cá»§a mÃ¡y nÃ y Ä‘Ã£ lÃªn mÃ¢y
      try { fbSeedCore = cloudCore(collectCloudSnapshot()); } catch (e) {}
      // NÃºt Ä‘áº©y thá»§ cÃ´ng cÅ©ng pháº£i cáº­p nháº­t sá»• base; náº¿u thiáº¿u, dá»¯ liá»‡u cÅ© sáº½
      // bá»‹ tÃ­nh láº¡i lÃ  dirty sau khi táº£i láº¡i trang.
      try {
        captureSyncBase(null, {});
        markSynced({ rev: (w && typeof w.rev === 'number') ? w.rev : undefined });
      } catch (e) { /* láº§n Ä‘á»“ng bá»™ sau sáº½ Ä‘á»‘i chiáº¿u láº¡i */ }
      // AUTO BACKUP: báº£n cáº¥t cá»¥c bá»™ (throttle 5 phÃºt) + backup mÃ¢y 1 láº§n/ngÃ y
      captureAutoBackup('Sau khi Ä‘á»“ng bá»™ mÃ¢y (thá»§ cÃ´ng)', false);
      maybeWriteCloudBackup();
      const counts = 'lÃ´: ' + ((state.batches || []).length)
        + ', nguyÃªn liá»‡u: ' + ((state.materialRecords || []).length)
        + ', Ã©p vÃ¡n: ' + ((state.pressRecords || []).length);
      const note = w.mode === 'delta-v1' ? ' â€” chá»‰ Ä‘áº©y ' + w.changed + ' miá»n Ä‘á»•i (' + Math.round(w.size / 1024) + ' KB)'
        : (w.mode === 'gzip' ? ' â€” Ä‘Ã£ nÃ©n gzip (' + Math.round(w.size / 1024) + ' KB trÃªn mÃ¢y)'
          : (w.mode === 'shard-gzip' ? ' â€” Ä‘Ã£ nÃ©n + chia ' + w.parts + ' máº£nh'
            : (w.mode === 'shard-plain' ? ' â€” chia ' + w.parts + ' máº£nh' : '')));
      // Báº¢O TRá»ŒNG (07/10/2026): nÃ³i rÃµ khi Ä‘á»‹nh má»©c bá»‹ TÆ¯á»œNG LÆ¯A bá» qua â€” trÆ°á»›c Ä‘Ã¢y
      // toast váº«n "thÃ nh cÃ´ng" khiáº¿n ngÆ°á»i dÃ¹ng tÆ°á»Ÿng Ä‘á»‹nh má»©c Ä‘Ã£ lÃªn mÃ¢y.
      const shieldNote = w.shielded ? ' Â· Ä‘Ã£ bá» qua ' + w.shielded
        + ' miá»n Ä‘á»‹nh má»©c (chá»‰ Quáº£n Trá»‹ Ä‘Æ°á»£c cáº­p nháº­t Ä‘á»‹nh má»©c)' : '';
      showToast('ÄÃ£ Ä‘áº©y dá»¯ liá»‡u lÃªn mÃ¢y thÃ nh cÃ´ng! (' + counts + note + shieldNote
        + (mergedFromCloud ? ' â€” Ä‘Ã£ gá»™p thÃªm báº£n ghi tá»« mÃ¢y' : '') + ')', 'success');
    } catch (e) {
      console.warn('[FB] Lá»—i Ä‘áº©y dá»¯ liá»‡u lÃªn mÃ¢y', e);
      showToast('Lá»—i khi Ä‘áº©y dá»¯ liá»‡u lÃªn mÃ¢y: ' + e.message
        + (isPermDeniedErr(e) ? '. ' + fbOwnerHint() : ''), 'error');
      if (isPermDeniedErr(e)) deepPermissionDiagnosis();
    } finally { fbApplying = false; hideTreLoading(treOk); resumePendingPull(); }
  }

  // Táº¢I dá»¯ liá»‡u tá»« mÃ¢y vá» mÃ¡y (ghi Ä‘Ã¨ mÃ¡y) - chiá»u NGÆ¯á»¢C Láº I vá»›i uploadLocalDataToCloud.
  // DÃ¹ng khi mÃ¡y nÃ y bá»‹ "tua ngÆ°á»£c"/thiáº¿u dá»¯ liá»‡u vÃ  muá»‘n láº¥y Ä‘Ãºng báº£n má»›i nháº¥t trÃªn mÃ¢y.
  async function pullCloudToLocal() {
    if (!isFirebaseOnline()) { showToast('ChÆ°a á»Ÿ cháº¿ Ä‘á»™ online (cáº§n káº¿t ná»‘i máº¡ng + SDK)', 'error'); return; }
    // Äá»c TRá»°C TIáº¾P báº£n mÃ¢y má»›i nháº¥t (há»— trá»£ cáº£ Ä‘á»‹nh dáº¡ng 1-doc cÅ© láº«n delta nhiá»u miá»n)
    let full = null;
    try { full = await readFullCloudObject(); }
    catch (e) { showToast('Lá»—i Ä‘á»c dá»¯ liá»‡u mÃ¢y: ' + e.message, 'error'); return; }
    if (!full || !hasCloudData(full)) {
      showToast('TrÃªn mÃ¢y chÆ°a cÃ³ dá»¯ liá»‡u Ä‘á»ƒ táº£i vá».', 'error');
      return;
    }
    // LOADING "nÃ´ng dÃ¢n cháº·t tre" â€” táº£i mÃ¢y vá» mÃ¡y xong â†’ tre GÃƒY
    showTreLoading('Äang táº£i dá»¯ liá»‡u tá»« mÃ¢y vá» mÃ¡yâ€¦');
    let treOk = false;
    try {
      // AUTO BACKUP (lá»›p 1): chá»¥p dá»¯ liá»‡u mÃ¡y TRÆ¯á»šC khi bá»‹ ghi Ä‘Ã¨ theo mÃ¢y
      captureAutoBackup('TrÆ°á»›c khi táº£i dá»¯ liá»‡u tá»« mÃ¢y vá» mÃ¡y', true);
      applyFireSnapshot(full);
      treOk = true;
      showToast('ÄÃ£ táº£i dá»¯ liá»‡u tá»« mÃ¢y vá» mÃ¡y thÃ nh cÃ´ng! (ghi Ä‘Ã¨ dá»¯ liá»‡u mÃ¡y)', 'success');
    } finally { hideTreLoading(treOk); }
  }

  // ÄÄƒng kÃ½ Service Worker - cho phÃ©p á»©ng dá»¥ng hoáº¡t Ä‘á»™ng ngoáº¡i tuyáº¿n hoÃ n toÃ n
  // BOOT NHANH (11/2026): hÃ m cÃ³ thá»ƒ Ä‘Æ°á»£c gá»i SAU khi trang Ä‘Ã£ táº£i xong (hoÃ£n
  // tá»›i khi mÃ¡y ráº£nh â€” js/main.js scheduleBootBackgroundTasks) â†’ khi Ä‘Ã³ Ä‘Äƒng kÃ½
  // NGAY, Ä‘á»«ng chá» sá»± kiá»‡n load Ä‘Ã£ qua (sáº½ khÃ´ng bao giá» báº¯n ná»¯a).
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      const doReg = () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
          .then(reg => console.log('[PWA] Service Worker Ä‘Ã£ Ä‘Äƒng kÃ½:', reg.scope))
          .catch(err => console.warn('[PWA] Lá»—i Ä‘Äƒng kÃ½ Service Worker:', err));
      };
      if (document.readyState === 'complete') doReg();
      else window.addEventListener('load', doReg);
    }
  }

  function initLucide() {
    if (!window.lucide) return;
    window.lucide.createIcons();
    // Tá»I Æ¯U Tá»C Äá»˜ (sá»­a lag khi lÆ°u/xÃ³a lÃ´ liÃªn tá»¥c): lucide Gá»® data-lucide trÃªn
    // <svg> vá»«a váº½, mÃ  createIcons() quÃ©t [data-lucide] TOÃ€N TRANG â†’ Má»–I láº§n gá»i
    // initLucide() lÃ  THAY THáº¾ Láº I má»i icon Ä‘Ã£ cÃ³ trong trang (hÃ ng nghÃ¬n khi
    // Kanban nhiá»u tháº» â€” vÃ  1 thao tÃ¡c render gá»i initLucide nhiá»u láº§n) â†’ nguyÃªn
    // nhÃ¢n chÃ­nh gÃ¢y giáº­t/cháº­m. Gá»¡ attr sau khi váº½ xong â†’ cÃ¡c láº§n sau CHá»ˆ xá»­ lÃ½
    // <i data-lucide> Má»šI, icon cÅ© Ä‘Ã£ váº½ xong thÃ¬ khÃ´ng Ä‘á»¥ng láº¡i.
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('svg[data-lucide]').forEach(s => {
        if (s && s.removeAttribute) s.removeAttribute('data-lucide');
      });
    }
  }

export {
  CLOUD_GZIP_LIMIT,
  CLOUD_PLAIN_LIMIT,
  CLOUD_SHARD_PART_GZIP,
  CLOUD_SHARD_PART_PLAIN,
  FB_COLL,
  FB_DOC,
  FB_ROLES_DOC,
  FB_SETTINGS_COLL,
  FB_SHARDS_COLL,
  applyFireSnapshot,
  applyRoleToUI,
  applySyncConflictChoice,
  assembleRemoteObject,
  canEditNow,
  canPushToCloud,
  captureSyncBase,
  checkAuthAndRenderFirebase,
  cloudInitialSyncPending,
  updateSyncFreshBanner,
  chunkString,
  clearAllSyncConflicts,
  clearSyncConflict,
  closeSyncConflicts,
  cloudCore,
  collectCloudSnapshot,
  collectCloudPayload,
  deviceId,
  dirtyDomains,
  doFirePush,
  domainHashes,
  domainDocRef,
  FB_DOMAIN_COLL,
  fbApplying,
  fbAuthLoaded,
  fbDb,
  fbDidLoadRemote,
  fbEnabled,
  fbPushTimer,
  fbRemoteDocExists,
  fbRemoteHasData,
  fbSeedCore,
  fbUnsubDoc,
  firePushSync,
  flushPendingCloudPush,
  gzipStringToBase64,
  gunzipBase64ToString,
  handleFirebaseAuth,
  handleRemoteSnapshot,
  hasCloudData,
  hashStr,
  hasSyncBase,
  initFirebase,
  initLucide,
  isFirebaseOnline,
  loadSyncState,
  localHasAnyData,
  localHashesNow,
  markSynced,
  mergeDirtyIntoRemote,
  openSyncConflicts,
  pushDirtyViaTransaction,
  readDomainDoc,
  readFullCloudObject,
  recCompare,
  recHashOf,
  recSame,
  canonicalJson,
  recStamp,
  recordSyncConflict,
  pruneConvergedConflicts,
  renderSyncConflicts,
  scheduleSyncWatch,
  syncConflictCount,
  syncConflicts,
  syncDomainLabel,
  syncNow,
  SYNC_STATE_KEY,
  writeDomainDoc,
  mergeRemoteIntoLocal,
  pullCloudToLocal,
  pullDeltaSnapshot,
  RATE_DOMAINS,
  registerServiceWorker,
  requireEditPermission,
  requirePayApply,
  requirePayLock,
  requireRatePermission,
  requireTabEditPermission,
  restoreLocalThumbs,
  sameHashes,
  shieldRateDomainsForPush,
  pendingLocalChanges,
  markPendingLocal,
  clearPendingLocal,
  resolveFirebaseRole,
  setupFirestoreSync,
  stripMaterialPhotoPayload,
  uploadLocalDataToCloud,
  utf8Bytes,
  writeCloudSnapshot,
  // â”€â”€â”€ Bá»” SUNG 18/10/2026 (quy táº¯c 73): tráº¡ng thÃ¡i máº¡ng tháº­t Â· viá»‡c chá» Ä‘áº©y Â·
  // chÃ­nh sÃ¡ch ghi 3 táº§ng Â· khoÃ¡ má»m khi sá»­a Â· há»£p tombstone
  cloudNetState,
  probeCloud,
  pendingRecords,
  pendingRecordCount,
  isRecordPending,
  pendingMarkHtml,
  updateSyncPendingBanner,
  pendingSinceOf,
  CORE_LEDGER_DOMAINS,
  DOMAIN_POLICY,
  domainPolicyOf,
  requireOnlineWrite,
  warnOfflineWrite,
  claimEditLock,
  releaseEditLock,
  editLockOf,
  editLockWarnHtml,
  mergeTombMaps,
  openPendingList,
  closePendingList,
  renderPendingList,
  flushPersistAllLocal
};

