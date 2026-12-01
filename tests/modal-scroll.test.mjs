// tests/modal-scroll.test.mjs â€” CHUáº¨N MODAL & Báº¢NG Rá»˜NG (20/10/2026)
// Má»¥c Ä‘Ã­ch: cháº·n tÃ¡i phÃ¡t lá»—i "pháº£i kÃ©o xuá»‘ng CUá»I má»›i tháº¥y thanh cuá»™n ngang"
// vÃ  "cuá»™n ngang xong quÃªn máº¥t dÃ²ng Ä‘Ã³ lÃ  ai" á»Ÿ cÃ¡c pop-up/form/báº£ng lá»›n.
//   A. Vá» modal: tiÃªu Ä‘á» + thanh nÃºt DÃNH á»Ÿ Má»ŒI kÃ­ch thÆ°á»›c mÃ n hÃ¬nh.
//   B. Báº£ng trong modal: khung cuá»™n riÃªng (thanh ngang trong táº§m máº¯t) + thead dÃ­nh.
//   C. Cá»™t nháº­n diá»‡n dÃ­nh TRÃI (.tbl-pin1 / .tbl-pin2) + ná»n Ä‘Ãºng sáº¯c dÃ²ng.
//   D. Modal chá»©a báº£ng rá»™ng hÆ¡n (.modal-wide / .modal-lg) + class Ä‘Ã£ gáº¯n Ä‘Ãºng.
//   E. Äiá»‡n thoáº¡i: modal lá»›n = bottom sheet (trá»« .modal-sm vÃ  3 shell chi tiáº¿t).
//   F. Cáº¥u trÃºc CSS: selector á»Ÿ cáº¥p cao nháº¥t, ngoáº·c cÃ¢n báº±ng, khÃ´ng phÃ¡ khá»‘i cÅ©.
//   G. PhiÃªn báº£n: sw.js CACHE_NAME khá»›p APP_VERSION trong state.js.
'use strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const stSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
const incSrc = fs.readFileSync(new URL('../js/x2-incidents.js', import.meta.url), 'utf8');

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.error('FAIL ' + name); }
}

// Äá»™ sÃ¢u ngoáº·c táº¡i vá»‹ trÃ­ selector (0 = cáº¥p cao nháº¥t, >0 = náº±m trong @media/khá»‘i khÃ¡c)
function depthAt(src, needle) {
  const i = src.indexOf(needle);
  if (i < 0) return -1;
  let d = 0;
  for (let k = 0; k < i; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') d--;
  }
  return d;
}

// â”€â”€â”€ A. Vá»Ž MODAL: TIÃŠU Äá»€ + THANH NÃšT DÃNH (má»i kÃ­ch thÆ°á»›c) â”€â”€â”€â”€â”€
check('A1. `.modal-card > .modal-header` khai á»Ÿ Cáº¤P CAO NHáº¤T (khÃ´ng náº±m trong @media)',
  depthAt(css, '.modal-card > .modal-header {') === 0);
check('A2. header modal dÃ¹ng position sticky + top 0',
  /\.modal-card > \.modal-header \{\s*position:\s*sticky;\s*top:\s*0;/.test(css));
check('A3. `.modal-footer` sticky á»Ÿ Cáº¤P CAO NHáº¤T (trÆ°á»›c Ä‘Ã¢y chá»‰ cÃ³ trong @media â‰¤540/â‰¤639)',
  /\.modal-card > \.modal-footer,\s*\n\.modal-footer \{\s*position:\s*sticky;\s*bottom:\s*0;/.test(css) &&
  depthAt(css, '.modal-card > .modal-footer,') === 0);
check('A4. cÃ³ rule theme tháº¯ng `position: relative` (modal .hud-frame váº«n dÃ­nh)',
  /body\[data-theme="night"\] \.modal-card > \.modal-header,\s*\nbody\[data-theme="night"\] \.modal-card > \.modal-footer \{\s*position:\s*sticky;/.test(css));
check('A5. rule `body[data-theme="night"] .hud-frame > *` váº«n cÃ²n (Ä‘Ã£ cÃ³ rule tháº¯ng á»Ÿ A4)',
  css.includes('body[data-theme="night"] .hud-frame > *'));

// â”€â”€â”€ B. Báº¢NG TRONG MODAL: KHUNG CUá»˜N RIÃŠNG + THEAD DÃNH â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('B1. báº£ng trong modal cÃ³ max-height + overflow auto (thanh ngang trong táº§m máº¯t)',
  /\.modal-card \.table-responsive:not\(\.table-scroll\):not\(\.hr-table-scroll\) \{\s*max-height:\s*min\(55dvh, 480px\);\s*overflow:\s*auto;/.test(css));
check('B2. báº£ng trong modal cÃ³ thead sticky (luÃ´n biáº¿t Ä‘ang xem cá»™t nÃ o)',
  /\.modal-card \.table-responsive:not\(\.table-scroll\):not\(\.hr-table-scroll\) thead th \{\s*position:\s*sticky;\s*top:\s*0;/.test(css));
check('B3. miá»…n trá»« `.table-scroll` / `.hr-table-scroll` (Ä‘Ã£ cÃ³ chuáº©n riÃªng 60vh)',
  css.includes(':not(.table-scroll):not(.hr-table-scroll)'));

// â”€â”€â”€ C. Cá»˜T NHáº¬N DIá»†N DÃNH TRÃI â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('C1. `.tbl-pin1` dÃ¹ng border-collapse separate (khÃ´ng máº¥t viá»n Ã´ dÃ­nh)',
  /\.tbl-pin1,\s*\n\.tbl-pin2 \{\s*border-collapse:\s*separate;\s*border-spacing:\s*0;/.test(css));
check('C2. Ã´ dÃ­nh dÃ¹ng position sticky + left 0 + ná»n Ä‘á»¥c + bÃ³ng pháº£i',
  /\.tbl-pin1 th:first-child,[\s\S]{0,220}?position:\s*sticky;\s*left:\s*0;[\s\S]{0,120}?background:\s*#fffdf6;[\s\S]{0,80}?box-shadow:\s*1px 0 0/.test(css));
check('C3. Ã´ tiÃªu Ä‘á» dÃ­nh cÃ³ z-index cao hÆ¡n Ã´ dá»¯ liá»‡u (khÃ´ng bá»‹ cá»™t khÃ¡c Ä‘Ã¨)',
  /\.tbl-pin1 thead th:first-child,\s*\n\.tbl-pin2 thead th:nth-child\(2\) \{\s*z-index:\s*6;/.test(css));
check('C4. Tre SÃ¡ng: dÃ²ng CHáº´N giá»¯ sáº¯c ná»n khi cá»™t bá»‹ dÃ­nh',
  /body\[data-theme="night"\] \.tbl-pin1 tbody tr:nth-child\(even\) td:first-child/.test(css));
check('C5. Tre SÃ¡ng: rÃª chuá»™t giá»¯ sáº¯c ná»n khi cá»™t bá»‹ dÃ­nh',
  /body\[data-theme="night"\] \.tbl-pin1 tbody tr:hover td:first-child/.test(css));
check('C6. cÃ³ biáº¿n thá»ƒ `.tbl-pin2` cho báº£ng cÃ³ cá»™t checkbox á»Ÿ Ä‘áº§u',
  css.includes('.tbl-pin2 td:nth-child(2)') && css.includes('.tbl-pin2 thead th:nth-child(2)'));

// â”€â”€â”€ D. MODAL Rá»˜NG HÆ N + CLASS ÄÃƒ Gáº®N â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('D1. `.modal-card.modal-wide` = min(1180px, 96vw)',
  /\.modal-card\.modal-wide \{ max-width: min\(1180px, 96vw\); \}/.test(css));
check('D2. `.modal-card.modal-lg` = min(980px, 96vw) (class trÆ°á»›c Ä‘Ã¢y KHÃ”NG cÃ³ CSS)',
  /\.modal-card\.modal-lg \{ max-width: min\(980px, 96vw\); \}/.test(css));

check('D3. #modal-users-mgr (modal trong áº£nh bÃ¡o lá»—i) dÃ¹ng modal-wide',
  /id="modal-users-mgr"[\s\S]{0,200}?modal-card modal-wide/.test(idx));
check('D4. Báº£ng NgÆ°á»i DÃ¹ng bá»c `.table-scroll` + cá»™t 1 dÃ­nh trÃ¡i (tbl-pin1)',
  /table-responsive table-scroll">\s*\n\s*<table class="data-table tbl-pin1">\s*\n\s*<thead>\s*\n\s*<tr>\s*\n\s*<th>Há» vÃ  TÃªn<\/th>/.test(idx));
check('D5. #modal-ci-endfill dÃ¹ng modal-wide (bá» inline 1000px)',
  /id="modal-ci-endfill"[\s\S]{0,160}?modal-card modal-wide/.test(idx) &&
  !idx.includes('style="max-width: 1000px;"'));
check('D6. Báº£ng "Tá»± Ä‘iá»n giá» káº¿t thÃºc" dÃ­nh 2 cá»™t (Chá»n + NhÃ¢n ViÃªn)',
  idx.includes('class="data-table tbl-pin2" id="ci-endfill-table"'));
check('D7. #modal-matrix-trace dÃ¹ng modal-wide (bá» inline 760px)',
  /id="modal-matrix-trace"[\s\S]{0,160}?modal-card modal-wide/.test(idx) &&
  !idx.includes('style="max-width:760px; width:94vw;"'));
check('D8. Báº£ng chi tiáº¿t ma tráº­n dÃ­nh cá»™t Tuáº§n (tbl-pin1)',
  idx.includes('class="data-table planning-table tbl-pin1" id="matrix-trace-table"'));
check('D9. Báº£ng cÃ´ng nhÃ¢n Ã©p dÃ­nh 2 cá»™t (# + Há» TÃªn)',
  idx.includes('class="data-table tbl-pin2" id="press-workers-table"'));
check('D10. Modal Lá»‹ch Sá»­ dÃ¹ng modal-lg',
  idx.includes('class="modal-card modal-history-card hud-frame modal-lg"'));
check('D11. Báº£ng Sá»± cá»‘ (sinh báº±ng JS) dÃ­nh cá»™t CÃ´ng Ä‘oáº¡n',
  incSrc.includes('<table class="inc-table tbl-pin1">'));
const PIN1_TABLES = ['planning-matrix-table', 'supplier-table',
  'hr-employees-table', 'hr-leaves-table', 'hr-att-stats-table', 'hr-recruit-table'];
check('D12. 6 báº£ng rá»™ng ngoÃ i modal cÃ³ tbl-pin1',
  PIN1_TABLES.every((id) => new RegExp('tbl-pin1" id="' + id + '"').test(idx)));
check('D13. Báº£ng NguyÃªn Liá»‡u dÃ­nh cá»™t NGÃ€Y (cá»™t 1 lÃ  áº¢nh nÃªn dÃ¹ng tbl-pin2)',
  idx.includes('class="data-table tbl-pin2" id="material-table"'));

// â”€â”€â”€ E. ÄIá»†N THOáº I: MODAL Lá»šN = BOTTOM SHEET â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('E1. overlay dá»“n modal xuá»‘ng Ä‘Ã¡y (align-items flex-end, padding 0) trong @media â‰¤639.98px',
  /@media \(max-width: 639\.98px\) \{\s*\/\* Khung phá»§: dá»“n modal xuá»‘ng ÄÃY mÃ n hÃ¬nh \*\/\s*\.modal-overlay\.show \{ align-items: flex-end; padding: 0; \}/.test(css));
check('E2. modal lá»›n: rá»™ng 100% + max-height 92dvh + animation sheetUp',
  /\.modal-card:not\(\.modal-sm\):not\(\.x2-detail-modal\):not\(\.qc-detail-modal\):not\(\.hr-detail-modal\) \{\s*position:\s*relative;\s*width:\s*100%;\s*max-width:\s*100% !important;\s*max-height:\s*92dvh;\s*border-radius:\s*18px 18px 0 0;\s*animation:\s*sheetUp/.test(css));
check('E3. `.modal-sm` (há»™p xÃ¡c nháº­n nhá») KHÃ”NG bá»‹ Ä‘á»•i thÃ nh sheet',
  css.includes('.modal-card:not(.modal-sm):not(.x2-detail-modal)'));
check('E4. 3 shell pop-up tháº» chi tiáº¿t Ä‘Æ°á»£c loáº¡i trá»« (Ä‘Ã£ cÃ³ khá»‘i "CHá»ˆ GIá»® 1 KHUNG")',
  css.includes(':not(.x2-detail-modal):not(.qc-detail-modal):not(.hr-detail-modal)'));
check('E5. cÃ³ tay náº¯m ::before (content rá»—ng + thanh 44Ã—4px)',
  /::before \{\s*content:\s*"";[\s\S]{0,200}?width:\s*44px; height:\s*4px;/.test(css));
check('E6. @keyframes sheetUp tá»“n táº¡i (trÆ°á»£t tá»« dÆ°á»›i lÃªn)',
  /@keyframes sheetUp \{\s*from \{ transform: translateY\(28px\); opacity: 0\.65; \}[\s\S]{0,80}?to\s*\{ transform: translateY\(0\);\s*opacity: 1; \}\s*\}/.test(css));
check('E7. "Giáº£m Hiá»‡u á»¨ng" táº¯t animation cá»§a sheet',
  /body\[data-fx="low"\] \.modal-card \{ animation: none; \}/.test(css));
check('E8. khung tre trÃªn Ä‘iá»‡n thoáº¡i háº¡ vá» 14px (thÃªm ~16px bá» ngang cho báº£ng)',
  /body\[data-theme="night"\] \.modal-card \{\s*border-width:\s*14px !important;\s*border-image-width:\s*14px !important;/.test(css));
check('E9. thanh nÃºt chá»«a váº¡ch home iPhone (safe-area-inset-bottom)',
  /\.modal-footer \{ padding-bottom: calc\(12px \+ env\(safe-area-inset-bottom, 0px\)\); \}/.test(css));

// â”€â”€â”€ F. Cáº¤U TRÃšC CSS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('F1. `.tbl-pin1` khai á»Ÿ cáº¥p cao nháº¥t', depthAt(css, '.tbl-pin1,') === 0);
check('F2. `.modal-card.modal-wide` khai á»Ÿ cáº¥p cao nháº¥t', depthAt(css, '.modal-card.modal-wide {') === 0);
check('F3. ngoáº·c styles.css cÃ¢n báº±ng', (function () {
  let d = 0;
  for (const ch of css) { if (ch === '{') d++; else if (ch === '}') d--; }
  return d === 0;
})());
check('F4. KHÃ”NG phÃ¡ khá»‘i CSS cÅ© `#modal-add-lot .modal-card` (test than-hoa phá»¥ thuá»™c)',
  css.includes('#modal-add-lot .modal-card') && css.includes('#modal-transfer-kho .modal-card'));
check('F5. váº«n giá»¯ khung cuá»™n dÃ¹ng chung `.table-scroll, .hr-table-scroll` 60vh + thead sticky',
  /\.table-scroll,\s*\n\.hr-table-scroll \{\s*max-height:\s*60vh;/.test(css));

// â”€â”€â”€ G. PHIÃŠN Báº¢N â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const swVer = (swSrc.match(/CACHE_NAME = 'nha-may-ngoc-son-(v\d+)'/) || [])[1];
const appVer = (stSrc.match(/APP_VERSION = '(v\d+)'/) || [])[1];
check('G1. sw.js CACHE_NAME = v489 (Ä‘Ã£ tÄƒng cache)', swVer === 'v489');
check('G2. APP_VERSION trong state.js = CACHE_NAME cá»§a sw.js', swVer === appVer);

console.log('\nKáº¾T QUáº¢: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail === 0 ? 0 : 1);
