// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// tests/boot-lazy-load.test.mjs â€” BOOT NHANH + Náº P Ná»€N (11/2026)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// Kiá»ƒm cáº¥u trÃºc cÃ¡c sá»­a Ä‘á»•i "má»Ÿ app láº§n Ä‘áº§u khÃ´ng treo mÃ¡y yáº¿u":
//   A. index.html: script vendor/firebase-config cÃ³ DEFER; KHÃ”NG cÃ²n SheetJS
//      trÃªn Ä‘Æ°á»ng boot (náº¡p trá»… qua js/xlsx-lazy.js); CSS ná»™i tuyáº¿n mÃ n hÃ¬nh chá».
//   B. js/xlsx-lazy.js: ensureXlsx + kickXlsxBackgroundLoad; váº«n cÃ³ trong APP_SHELL
//      (kÃ¨m xlsx.full.min.js â€” dÃ¹ng OFFLINE Ä‘Æ°á»£c).
//   C. js/main.js: hoÃ£n váº½ biá»ƒu Ä‘á»“ láº§n Ä‘áº§u (deferInitialDashDecor + scheduleViewDecor);
//      initHistory hoÃ£n setTimeout; ná»™i dung ná»n qua scheduleBootBackgroundTasks.
//   D. js/cloud.js: registerServiceWorker Ä‘Äƒng kÃ½ NGAY khi trang Ä‘Ã£ táº£i xong.
//   E. js/hr.js: so sÃ¡nh Ráºº thay stringify kÃ©p (hrArrDiffers).
//   F. HÃ nh vi: ensureXlsx giáº£i NGAY khi window.XLSX cÃ³ sáºµn (stub test).
//   G. sw.js CACHE_NAME = state.js APP_VERSION (quy táº¯c 73).
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
import fs from 'fs';
import assert from 'assert/strict';

const rd = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
let pass = 0, fail = 0;
const check = (name, cond) => {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name); }
};

// â”€â”€â”€ A. index.html â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const html = rd('index.html');
for (const f of ['vendor/lucide.min.js', 'vendor/chart.umd.js', 'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js', 'firebase-config.js']) {
  check('A. ' + f + ' cÃ³ defer', new RegExp('<script defer src="' + f.replace(/[.\\/]/g, (m) => '\\' + m) + '"></script>').test(html));
}
// script thÆ°á»ng (cÃ³ src) pháº£i defer; script type="module" tá»± deferred sáºµn; script inline (khÃ´ng src) Ä‘Æ°á»£c phÃ©p
check('A. KHÃ”NG cÃ²n script cháº·n (script src khÃ´ng defer, khÃ´ng pháº£i module)', !/<script(?![^>]*defer)(?![^>]*type="module")[^>]*\ssrc=/.test(html));
check('A. SheetJS KHÃ”NG cÃ²n trÃªn Ä‘Æ°á»ng boot (náº¡p trá»…)', !html.includes('<script src="vendor/xlsx.full.min.js"') && !html.includes('<script defer src="vendor/xlsx.full.min.js"'));
check('A. CSS ná»™i tuyáº¿n mÃ n hÃ¬nh chá» (.tre-loading + treChop)', /<style>[\s\S]*?\.tre-loading\s*\{[\s\S]*?@keyframes treChop[\s\S]*?<\/style>/.test(html));

// â”€â”€â”€ B. js/xlsx-lazy.js + APP_SHELL â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const lazy = rd('js/xlsx-lazy.js');
check('B. xlsx-lazy.js export ensureXlsx + kickXlsxBackgroundLoad', lazy.includes('export function ensureXlsx') && lazy.includes('export function kickXlsxBackgroundLoad'));
check('B. xlsx-lazy.js KHÃ”NG import gÃ¬ (trÃ¡nh vÃ²ng import)', !/^import\s/m.test(lazy));
check('B. xlsx-lazy.js trá» Ä‘Ãºng vendor/xlsx.full.min.js', lazy.includes("'vendor/xlsx.full.min.js'"));
const sw = rd('sw.js');
check('B. APP_SHELL cÃ³ js/xlsx-lazy.js', sw.includes("'./js/xlsx-lazy.js'"));
check('B. APP_SHELL VáºªN precache vendor/xlsx.full.min.js (OFFLINE)', sw.includes("'./vendor/xlsx.full.min.js'"));

// â”€â”€â”€ C. js/main.js â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const mainSrc = rd('js/main.js');
const eventsSrc = rd('js/events.js');
check('C. renderAll láº§n Ä‘áº§u hoÃ£n váº½ (deferInitialDashDecor + scheduleViewDecor)', mainSrc.includes('let deferInitialDashDecor = false;') && /if \(deferInitialDashDecor\) \{[\s\S]{0,600}scheduleViewDecor\('dashboard-view', true\)/.test(mainSrc));
check('C. boot báº­t cá» quanh checkAuthAndRender rá»“i Táº®T', /deferInitialDashDecor = true;\s*\n\s*checkAuthAndRender\(\);\s*\n\s*deferInitialDashDecor = false;/.test(mainSrc));
check('C. initHistory hoÃ£n setTimeout (váº«n sau má»i load*())', /setTimeout\(\(\) => \{\s*try \{ initHistory\(\);/.test(mainSrc));
check('C. ná»™i dung ná»n qua scheduleBootBackgroundTasks (SW + SheetJS)', mainSrc.includes('function scheduleBootBackgroundTasks') && /scheduleBootBackgroundTasks\(\);/.test(mainSrc) && mainSrc.includes('kickXlsxBackgroundLoad'));
check('C. runWhenIdle cÃ³ unref cho Node (khÃ´ng giá»¯ process test)', /t\.unref\(\)/.test(mainSrc));
check('C. switchViewCore khong flush tab cu truoc khi chuyen', /async function switchViewCore\(targetViewId\) {[\s\S]{0,1000}?cleanupByPrefix/.test(mainSrc) && !/async function switchViewCore\(targetViewId\) {[\s\S]{0,1000}?flushRenderAll\(\)/.test(mainSrc));
check('C. observer ngay chi debounce khi mutation them input[type="date"]', /MutationObserver\(\(mutations\) => {[\s\S]{0,700}?record.addedNodes[\s\S]{0,300}?input\[type=["']date["']\][\s\S]{0,300}?setTimeout\(\(\) => initVnDateInputs\(\), 200\)/.test(mainSrc));
check('C. events preloads nav/mobile theo data-target khi pointerenter hoac focus', eventsSrc.includes("import { preloadModulesForView } from './module-loader.js';") && /pointerenter[\s\S]{0,300}?preloadModulesForView\(target\)/.test(eventsSrc) && /focus[\s\S]{0,300}?preloadModulesForView\(target\)/.test(eventsSrc));

// â”€â”€â”€ D. js/cloud.js â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const cloudSrc = rd('js/cloud.js');
check('D. registerServiceWorker Ä‘Äƒng kÃ½ NGAY khi readyState === complete', /function registerServiceWorker\(\) \{[\s\S]{0,600}document\.readyState === 'complete'\) doReg\(\);/.test(cloudSrc));

// â”€â”€â”€ E. js/hr.js â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const hrSrc = rd('js/hr.js');
check('E. hr.js dÃ¹ng hrArrDiffers thay stringify kÃ©p', hrSrc.includes('function hrArrDiffers') && hrSrc.includes('hrArrDiffers(merged, arr)') && !/\n\s*if \(JSON\.stringify\(merged\)/.test(hrSrc));
check('E. hr.js náº¡p Excel chá» thÆ° viá»‡n trá»… (ensureXlsx)', /if \(!window\.XLSX\) \{\s*showToast\('Äang náº¡p thÆ° viá»‡n Ä‘á»c Excelâ€¦'/.test(hrSrc));

// â”€â”€â”€ F. HÃ nh vi ensureXlsx â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
global.window = global;
global.XLSX = { utils: {} };
const lazyMod = await import('../js/xlsx-lazy.js');
let resolved = null;
await lazyMod.ensureXlsx().then((x) => { resolved = x; });
check('F. ensureXlsx giáº£i NGAY khi window.XLSX cÃ³ sáºµn', resolved === global.XLSX);

// â”€â”€â”€ G. sw.js CACHE_NAME = APP_VERSION â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const stateSrc = rd('js/state.js');
const swVer = (sw.match(/nha-may-ngoc-son-v(\d+)/) || [])[1];
check('G. sw.js CACHE_NAME = v498', swVer === '498');
check('G. APP_VERSION khá»›p CACHE_NAME (quy táº¯c 73)', stateSrc.includes("APP_VERSION = 'v" + swVer + "'"));

// â”€â”€â”€ H. Báº£o vá»‡ rapid switchView + retry module lá»—i â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('H. switchViewCore dÃ¹ng latest-request guard',
  /let viewSwitchRequestId = 0;/.test(mainSrc)
  && /async function switchViewCore\(targetViewId\) \{\s*const requestId = \+\+viewSwitchRequestId;/.test(mainSrc)
  && /await loadModulesForView\(targetViewId\);[\s\S]{0,120}?if \(requestId !== viewSwitchRequestId\) return;/.test(mainSrc)
  && /if \(requestId !== viewSwitchRequestId\) return;[\s\S]{0,300}?cleanupByPrefix/.test(mainSrc));
const moduleLoaderSrc = rd('js/module-loader.js');
check('H. module lá»—i khÃ´ng cache false Ä‘á»ƒ load/preload cÃ³ thá»ƒ retry',
  !moduleLoaderSrc.includes('loadedModules.set(moduleName, false)')
  && !/\.catch\([^{}]*=>[^{}]*loadedModules\.set\([^,\n]+,\s*false\)/.test(moduleLoaderSrc));

console.log('â”€â”€â”€ Káº¾T QUáº¢: ' + pass + ' PASS / ' + fail + ' FAIL â”€â”€â”€');
if (fail) process.exit(1);
