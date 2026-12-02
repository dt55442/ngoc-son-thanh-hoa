// tests/ui-mobile.test.mjs â€” BAMBU BRANDING + HEADER MOBILE + MENU â‹® CUá»˜N ÄÆ¯á»¢C
// (19/10/2026): wordmark gá»n trÃªn Ä‘iá»‡n thoáº¡i Â· nÃºt thu gá»n Báº£ng bá»‘
// trÃ­ chá»‰ cÃ²n icon Â· menu â‹® giá»¯ Ä‘á»§ 20 chá»©c nÄƒng nhÆ°ng cÃ³ nhÃ£n nhÃ³m, cuá»™n Ä‘Æ°á»£c
// (desktop = dropdown, Ä‘iá»‡n thoáº¡i = bottom sheet náº±m trÃªn thanh nav dÆ°á»›i).
'use strict';
import fs from 'node:fs';

const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const evSrc = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const stateSrc = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
const swSrc = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
const storageSrc = fs.readFileSync(new URL('../js/storage.js', import.meta.url), 'utf8');
const wordmark = fs.readFileSync(new URL('../icons/bambu-wordmark.svg', import.meta.url), 'utf8');

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.error('FAIL ' + name); }
}

// â”€â”€â”€ A. BAMBU WORDMARK + APP METADATA â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('A1. header and login use the BAMBU wordmark asset',
  (idx.match(/src="icons\/bambu-wordmark\.svg" alt="BAMBU"/g) || []).length === 2);
check('A2. wordmark is sized for desktop and compact mobile headers',
  /\.bambu-wordmark\s*\{\s*display:\s*block;\s*width:\s*148px;/.test(css) &&
  /@media \(max-width: 540px\)[\s\S]*?\.bambu-wordmark\s*\{\s*width:\s*126px;\s*\}/.test(css) &&
  /@media \(max-width: 380px\)[\s\S]*?\.bambu-wordmark\s*\{\s*width:\s*112px;\s*\}/.test(css));
check('A3. browser and installed-app names show BAMBU',
  /<title>BAMBU/.test(idx) && /apple-mobile-web-app-title" content="BAMBU"/.test(idx) &&
  manifest.name.startsWith('BAMBU') && manifest.short_name === 'BAMBU');
check('A4. wordmark SVG includes the leaf A and uses offline shell caching',
  wordmark.includes('BAMBU') && wordmark.includes('#a3e635') && swSrc.includes("'./icons/bambu-wordmark.svg'"));
check('A5. backup filename and share labels use BAMBU',
  storageSrc.includes('BAMBU_Backup_') && storageSrc.includes('BAMBU - Sao lÆ°u dá»¯ liá»‡u') &&
  storageSrc.includes('tá»« á»©ng dá»¥ng BAMBU'));
check('A6. all manifest PNG icons exist at their declared sizes', manifest.icons.every((entry) => {
  const png = fs.readFileSync(new URL('../' + entry.src, import.meta.url));
  const size = Number.parseInt(entry.sizes, 10);
  return png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    png.readUInt32BE(16) === size && png.readUInt32BE(20) === size;
}));

// â”€â”€â”€ B. NÃšT THU Gá»ŒN Báº¢NG Bá» TRÃ = CHá»ˆ ICON â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const boardBtn = (idx.match(/<button[^>]*id="btn-toggle-hr-board"[\s\S]*?<\/button>/) || [''])[0];
check('B1. nÃºt thu gá»n báº£ng bá»‘ trÃ­ cÃ²n tá»“n táº¡i', !!boardBtn);
check('B2. nÃºt dÃ¹ng btn-icon (36Ã—36) + cÃ³ title/aria-label',
  boardBtn.includes('btn-icon') && boardBtn.includes('title="Thu gá»n / Má»Ÿ rá»™ng"')
  && boardBtn.includes('aria-label="Thu gá»n / Má»Ÿ rá»™ng"'));
check('B3. KHÃ”NG cÃ²n chá»¯ "Thu gá»n" trong nÃºt (chá»‰ icon)',
  !boardBtn.includes('Thu gá»n</span>') && !/<span>/.test(boardBtn) && boardBtn.includes('chevron-up'));

// â”€â”€â”€ C. MENU â‹®: GIá»® Äá»¦ CHá»¨C NÄ‚NG + NHÃƒN NHÃ“M â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const MENU_IDS = ['btn-sync-now', 'btn-save-local', 'btn-sync-conflicts', 'btn-hard-reload',
  'btn-select-data-folder', 'btn-disconnect-data-folder', 'btn-export-json', 'btn-import-json',
  'file-import-json', 'btn-open-autobackup', 'btn-open-cloud-backup',
  'btn-upload-cloud', 'btn-pull-cloud', 'btn-sync-photos', 'btn-pending-list',
  'btn-open-users-mgr', 'btn-fx-low', 'app-version-row', 'app-version-label', 'btn-logout'];
check('C1. giá»¯ Ä‘á»§ 20 id chá»©c nÄƒng (má»—i id Ä‘Ãºng 1 láº§n)',
  MENU_IDS.every(id => (idx.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1));
const menuStart = idx.indexOf('id="header-dropdown"');
const menuEnd = idx.indexOf('</header>', menuStart);
const menu = idx.slice(menuStart, menuEnd);
const labels = (menu.match(/<div class="dropdown-label">([^<]+)<\/div>/g) || [])
  .map(x => x.replace(/<[^>]+>/g, '').trim());
check('C2. 4 nhÃ£n nhÃ³m Ä‘Ãºng thá»© tá»± (ThÆ°á»ng dÃ¹ng â†’ Dá»¯ liá»‡u & sao lÆ°u â†’ Äá»“ng bá»™ mÃ¢y â†’ KhÃ¡c)',
  labels.length === 4 && labels[0] === 'ThÆ°á»ng dÃ¹ng' && labels[1].indexOf('Dá»¯ liá»‡u') === 0
  && labels[2] === 'Äá»“ng bá»™ mÃ¢y' && labels[3] === 'KhÃ¡c');
check('C3. má»¥c thÆ°á»ng dÃ¹ng náº±m trong nhÃ³m 1 (trÆ°á»›c nhÃ£n "Dá»¯ liá»‡u")',
  menu.indexOf('id="btn-sync-now"') < menu.indexOf('Dá»¯ liá»‡u &amp; sao lÆ°u')
  && menu.indexOf('id="btn-save-local"') < menu.indexOf('Dá»¯ liá»‡u &amp; sao lÆ°u'));
check('C4. ÄÄƒng Xuáº¥t náº±m CUá»I menu (sau nhÃ£n "KhÃ¡c")',
  menu.indexOf('id="btn-logout"') > menu.indexOf('KhÃ¡c'));
check('C5. má»¥c Ä‘iá»u kiá»‡n váº«n giá»¯ display:none (Ngáº¯t káº¿t ná»‘i / phá»¥c há»“i tá»± Ä‘á»™ng / báº£n cáº¥t mÃ¢y)',
  /id="btn-disconnect-data-folder"[^>]*style="display:none;"/.test(menu)
  && /id="btn-open-autobackup"[^>]*style="display:none;"/.test(menu)
  && /id="btn-open-cloud-backup"[^>]*style="display:none;"/.test(menu));

// â”€â”€â”€ D. CSS: MENU CUá»˜N ÄÆ¯á»¢C + BOTTOM SHEET â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('D1. menu cÃ³ max-height + overflow-y auto + overscroll chá»©a',
  /\.dropdown-menu\s*\{[\s\S]{0,420}?max-height:\s*calc\(100dvh - 90px\);[\s\S]{0,220}?overflow-y:\s*auto;[\s\S]{0,220}?overscroll-behavior:\s*contain;/.test(css));
check('D2. cÃ³ fallback 100vh cho trÃ¬nh duyá»‡t cÅ©',
  /@supports not \(height: 100dvh\)[\s\S]{0,160}?max-height:\s*calc\(100vh - 90px\)/.test(css));
check('D3. Ä‘iá»‡n thoáº¡i: bottom sheet fixed, náº±m TRÃŠN thanh nav',
  /@media \(max-width: 640px\)\s*\{[\s\S]{0,400}?\.dropdown-menu\s*\{[\s\S]{0,420}?position:\s*fixed;[\s\S]{0,260}?bottom:\s*calc\(64px \+ env\(safe-area-inset-bottom, 0px\)\);[\s\S]{0,220}?max-height:\s*74dvh;/.test(css));
check('D4. bottom sheet cÃ³ tay náº¯m + animation + item cao â‰¥44px',
  /\.dropdown-menu::before\s*\{[\s\S]{0,260}?height:\s*4px;/.test(css)
  && css.includes('@keyframes ddSheetUp')
  && /\.dropdown-item\s*\{\s*min-height:\s*44px;/.test(css));
check('D5. tÃ´n trá»ng giáº£m hiá»‡u á»©ng + áº©n khi in',
  /@media \(prefers-reduced-motion: reduce\)[\s\S]{0,160}?\.dropdown-menu\s*\{\s*animation:\s*none/.test(css)
  && /@media print\s*\{[\s\S]{0,120}?\.dropdown-menu\s*\{\s*display:\s*none/.test(css));

// â”€â”€â”€ E. WIRING + PHIÃŠN Báº¢N â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
check('E1. events giá»¯ menu má»Ÿ khi báº¥m vÃ¹ng trá»‘ng/nhÃ£n nhÃ³m (chá»‰ item má»›i Ä‘Ã³ng)',
  /dropdown\.addEventListener\('click'[\s\S]{0,220}?closest\('\.dropdown-item'\)[\s\S]{0,80}?stopPropagation\(\)/.test(evSrc));
check('E2. sw.js cache v490', swSrc.includes('nha-may-ngoc-son-v496'));
check('E3. APP_VERSION v490', stateSrc.includes("APP_VERSION = 'v496'"));
check('E4. thanh Ä‘iá»u khiá»ƒn: tÃªn tab cho phÃ©p xuá»‘ng dÃ²ng, Header dÃ¹ng grid tÃ¡ch 3 vÃ¹ng',
  css.includes('grid-template-columns: auto minmax(0, 1fr) auto') &&
  css.includes('.nav-btn span') && css.includes('white-space: normal') &&
  css.includes('.header-actions') && css.includes('flex: 0 0 auto'));
check('E5. Header gá»n: tÃªn tab ngáº¯n, tráº¡ng thÃ¡i file/sync thu gá»n á»Ÿ desktop vá»«a',
  idx.includes('<span>Tá»•ng quan</span>') &&
  idx.includes('<span>QC + CÆ¡ Ä‘iá»‡n</span>') &&
  css.includes('@media (min-width: 960px) and (max-width: 1700px)') &&
  css.includes('.file-storage-status-text') &&
  css.includes('#sync-status-text'));

console.log(`\nUI-MOBILE: ${pass} PASS, ${fail} FAIL`);
if (fail > 0) process.exit(1);
