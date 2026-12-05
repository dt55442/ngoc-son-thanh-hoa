// tests/dashboard-pv-merge.test.mjs â€” Kiá»ƒm thá»­ THáºº Gá»˜P 2 BIá»‚U Äá»’ á»Ÿ tab Tá»•ng Quan:
// 1. "Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p (Theo Sáº£n Pháº©m)" + "Kháº£ NÄƒng ÄÃ¡p á»¨ng Káº¿ Hoáº¡ch" náº±m trong
//    Má»˜T tháº» duy nháº¥t (#plan-vs-press-card) â€” tháº» #plan-capacity-card cÅ© Ä‘Ã£ XÃ“A.
// 2. NÃšT CHUYá»‚N Äá»”I = CHÃNH TÃŠN BIá»‚U Äá»’ (#pv-mode-toggle): chá»‰ hiá»‡n tÃªn cá»§a biá»ƒu
//    Ä‘á»“ Ä‘ang xem; báº¥m nÃºt lÃ  biá»ƒu Ä‘á»“ + tÃªn + thanh cÃ´ng cá»¥ Ä‘á»•i CÃ™NG NHAU.
// 3. Hiá»‡u á»©ng nÃºt: Ná»”I lÃªn khi xem Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p (data-pv-mode="plan",
//    gradient tÃ­mâ†’lá»¥c), THá»¤T vÃ o khi xem Kháº£ NÄƒng ÄÃ¡p á»¨ng (data-pv-mode="cap",
//    gradient chÃ mâ†’lam + bÃ³ng inset); khung biá»ƒu Ä‘á»“ trá»“i/lÃºn khi Ä‘á»•i.
// 4. Chá»‰ váº½ biá»ƒu Ä‘á»“ ÄANG xem; cháº¿ Ä‘á»™ nhá»› theo mÃ¡y (bamboo_tracker_pv_chart_mode_v1).
'use strict';
import fs from 'node:fs';

// â”€â”€â”€ Stubs mÃ´i trÆ°á»ng (giá»‘ng than-hoa.test.mjs) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function makeEl(id) {
  const el = {
    id: id || '', value: '', checked: false, disabled: false, hidden: false,
    open: true, textContent: '', innerHTML: '', style: {}, dataset: {},
    offsetWidth: 800, offsetHeight: 500,
    classList: { _s: new Set(), add(c){ this._s.add(c); }, remove(c){ this._s.delete(c); }, toggle(c, f){ if (f === undefined) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; }, contains(c){ return this._s.has(c); } },
    addEventListener(t, f) { (el._h[t] = el._h[t] || []).push(f); },
    appendChild(c) { return c; }, removeChild(c) { return c; },
    remove(){}, setAttribute(){}, getAttribute: () => null,
    querySelector: () => makeEl(), querySelectorAll: () => [],
    closest: () => null, matches: () => false,
    getContext: () => ctxStub(),
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    reset(){}, focus(){}, click(){}, animate(){ return { cancel(){} }; }
  };
  return el;
}
function ctxStub() {
  return new Proxy({}, {
    get(_, k) {
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop(){} });
      return () => undefined;
    },
    set() { return true; }
  });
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
// Chart stub: Ä‘áº¿m sá»‘ láº§n táº¡o instance Ä‘á»ƒ kiá»ƒm tra "chá»‰ váº½ biá»ƒu Ä‘á»“ Ä‘ang xem"
let chartCreated = 0;
global.Chart = class { constructor(c, g) { this.ctx = c; this.config = g; this.data = (g && g.data) || { labels: [], datasets: [] }; chartCreated++; } update(){} resize(){} destroy(){} render(){} reset(){} getDatasetMeta(){ return { data: [] }; } };
Chart.register = () => {};
if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:stub';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};
global.XLSX = { utils: { book_new: () => ({ SheetNames: [] }), aoa_to_sheet: () => ({}), json_to_sheet: () => ({}), book_append_sheet(){}, encode_cell: () => 'A1', decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }) }, writeFile(){}, write: () => new ArrayBuffer(8) };
global.fetch = async () => ({ ok: false, status: 0, statusText: 'offline-stub', json: async () => ({}), text: async () => '' });
global.Image = class { set src(_) {} addEventListener(){} };
global.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
global.matchMedia = () => ({ matches: false, media: '', addListener(){}, removeListener(){}, addEventListener(){} });

let pass = 0, fail = 0;
function check(label, cond) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}

const { state, STORAGE_KEY_PV_CHART_MODE } = await import('../js/state.js');
const press = await import('../js/press.js');
state.currentUser = { username: 'admin', role: 'admin', editTabs: [], allowAdvanced: true };
state.activeView = 'dashboard-view';

// â”€â”€â”€ Dá»¯ liá»‡u máº«u: 1 sáº£n pháº©m cÃ³ Ä‘á»‹nh má»©c + káº¿ hoáº¡ch tuáº§n hiá»‡n táº¡i â”€â”€â”€
// LÆ¯U Ã: planningItems.week dÃ¹ng Ä‘á»‹nh dáº¡ng "Tuáº§n N" (getWeekNumber Ä‘á»c nhÃ£n tiáº¿ng Viá»‡t)
const curYear = String(new Date().getFullYear());
state.materialRates = [{ id: 'p1', product: 'VÃ¡n 1200x382x9', nan1: 10 }];
state.planningItems = [
  { id: 'pl1', productId: 'p1', year: curYear, week: 'Tuáº§n 40', qty: 100 }
];

check('Máº¶C Äá»ŠNH: Ä‘Æ¡n vá»‹ Sá»‘ lÆ°á»£ng + khoáº£ng 2 tuáº§n', state.planVsPressUnit === 'qty' && state.planVsPressSpan === 2);

// â”€â”€â”€ 1. HÃ€NH VI: máº·c Ä‘á»‹nh chá»‰ váº½ biá»ƒu Ä‘á»“ Káº¾ HOáº CH vs ÄÃƒ Ã‰P â”€â”€â”€
check('Máº¶C Äá»ŠNH: state.pvChartMode = "plan" (khÃ´ng Ä‘á»c localStorage khi render)', state.pvChartMode === 'plan');
press.renderPlanVsPressChart();
check('Máº¶C Äá»ŠNH: váº½ biá»ƒu Ä‘á»“ Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p (planVsPressInstance Ä‘Æ°á»£c táº¡o)', !!state.planVsPressInstance);
const now = new Date();
const isoToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
const isoDay = isoToday.getUTCDay() || 7;
isoToday.setUTCDate(isoToday.getUTCDate() + 4 - isoDay);
const currentIsoWeek = Math.ceil(((isoToday - new Date(Date.UTC(isoToday.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
const expectedPairStart = currentIsoWeek % 2 === 0 ? currentIsoWeek - 1 : currentIsoWeek;
check('Máº¶C Äá»ŠNH: cáº·p 2 tuáº§n chá»©a tuáº§n hiá»‡n táº¡i', Number(state.planVsPressWeek) === expectedPairStart);
check('Máº¶C Äá»ŠNH: biá»ƒu Ä‘á»“ sá»‘ lÆ°á»£ng áº©n trá»¥c Y theo mÂ³', state.planVsPressInstance.config.options.scales.y.display === false);
check('Máº¶C Äá»ŠNH: KHÃ”NG váº½ biá»ƒu Ä‘á»“ Kháº£ NÄƒng ÄÃ¡p á»¨ng (planCapacityInstance rá»—ng)', state.planCapacityInstance == null);
check('Máº¶C Äá»ŠNH: tháº» cÃ³ data-pv-mode="plan"', document.getElementById('plan-vs-press-card').dataset.pvMode === 'plan');
check('Máº¶C Äá»ŠNH: nÃºt tÃªn hiá»‡n Ä‘Ãºng TÃŠN biá»ƒu Ä‘á»“ Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p', document.getElementById('pv-mode-label').textContent === 'Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p (Theo Sáº£n Pháº©m)');
check('Máº¶C Äá»ŠNH: toolbar Káº¿ Hoáº¡ch hiá»‡n Â· toolbar Kháº£ NÄƒng + gá»£i Ã½ + khung Kháº£ NÄƒng ÄANG áº¨N',
  document.getElementById('pv-toolbar-plan').hidden === false &&
  document.getElementById('pv-toolbar-cap').hidden === true &&
  document.getElementById('pv-cap-hint-row').hidden === true &&
  document.getElementById('pv-chart-box-plan').hidden === false &&
  document.getElementById('pv-chart-box-cap').hidden === true);
const planInstanceBefore = state.planVsPressInstance;

// â”€â”€â”€ 2. HÃ€NH VI: setPvChartMode('cap') â†’ Ä‘á»•i biá»ƒu Ä‘á»“ + tÃªn + cÃ´ng cá»¥ CÃ™NG NHAU â”€â”€â”€
press.setPvChartMode('cap');
check('CHUYá»‚N Äá»”I: state.pvChartMode = "cap" + lÆ°u localStorage (nhá»› theo mÃ¡y)',
  state.pvChartMode === 'cap' && localStorage.getItem(STORAGE_KEY_PV_CHART_MODE) === 'cap');
check('CHUYá»‚N Äá»”I: nÃºt tÃªn hiá»‡n Ä‘Ãºng TÃŠN biá»ƒu Ä‘á»“ Kháº£ NÄƒng ÄÃ¡p á»¨ng Káº¿ Hoáº¡ch',
  document.getElementById('pv-mode-label').textContent === 'Kháº£ NÄƒng ÄÃ¡p á»¨ng Káº¿ Hoáº¡ch');
check('CHUYá»‚N Äá»”I: tháº» cÃ³ data-pv-mode="cap" (CSS nÃºt THá»¤T vÃ o + Ä‘á»•i icon gauge)',
  document.getElementById('plan-vs-press-card').dataset.pvMode === 'cap');
check('CHUYá»‚N Äá»”I: váº½ biá»ƒu Ä‘á»“ Kháº£ NÄƒng ÄÃ¡p á»¨ng (planCapacityInstance Ä‘Æ°á»£c táº¡o)', !!state.planCapacityInstance);
check('CHUYá»‚N Äá»”I: hoÃ¡n Ä‘á»•i toolbar + gá»£i Ã½ mÃ u + 2 khung canvas',
  document.getElementById('pv-toolbar-plan').hidden === true &&
  document.getElementById('pv-toolbar-cap').hidden === false &&
  document.getElementById('pv-cap-hint-row').hidden === false &&
  document.getElementById('pv-chart-box-plan').hidden === true &&
  document.getElementById('pv-chart-box-cap').hidden === false);
const capInstanceAfter = state.planCapacityInstance;

// â”€â”€â”€ 3. HÃ€NH VI: render biá»ƒu Ä‘á»“ ÄANG áº¨N thÃ¬ Bá»Ž QUA (khÃ´ng váº½ láº¡i) â”€â”€â”€
state.planVsPressInstance = planInstanceBefore;
press.renderPlanVsPressChart(); // Ä‘ang á»Ÿ cháº¿ Ä‘á»™ 'cap' â†’ pháº£i return sá»›m
check('GUARD: renderPlanVsPressChart() khi Ä‘ang xem Kháº£ NÄƒng â†’ KHÃ”NG dá»±ng láº¡i instance',
  state.planVsPressInstance === planInstanceBefore);
press.togglePlanVsPressMode(); // quay vá» 'plan'
check('Äáº¢O CHIá»€U: togglePlanVsPressMode() quay láº¡i "plan" + dá»±ng láº¡i biá»ƒu Ä‘á»“ Káº¿ Hoáº¡ch',
  state.pvChartMode === 'plan' && !!state.planVsPressInstance && state.planVsPressInstance !== planInstanceBefore);
check('Äáº¢O CHIá»€U: biá»ƒu Ä‘á»“ Kháº£ NÄƒng GIá»® nguyÃªn instance (chá»‰ áº©n, khÃ´ng há»§y)',
  state.planCapacityInstance === capInstanceAfter);
press.togglePlanVsPressMode(); // sang 'cap' láº§n ná»¯a
check('Äáº¢O CHIá»€U: toggle láº§n ná»¯a sang "cap" â€” biá»ƒu Ä‘á»“ Kháº£ NÄƒng Ä‘Æ°á»£c dá»±ng Láº I (canvas Ä‘Ã£ Ä‘á»•i kÃ­ch thÆ°á»›c)',
  state.pvChartMode === 'cap' && !!state.planCapacityInstance && state.planCapacityInstance !== capInstanceAfter);
check('HIá»†U á»¨NG: khung vá»«a hiá»‡n Ä‘Æ°á»£c gáº¯n class trá»“i/lÃºn (pv-sink-in khi xem Kháº£ NÄƒng)',
  document.getElementById('pv-chart-box-cap').classList.contains('pv-sink-in'));

// â”€â”€â”€ 4. HÃ€NH VI: loadPvChartMode Ä‘á»c láº¡i cháº¿ Ä‘á»™ Ä‘Ã£ nhá»› â”€â”€â”€
state.pvChartMode = 'plan';
localStorage.setItem(STORAGE_KEY_PV_CHART_MODE, 'cap');
check('NHá»š THEO MÃY: loadPvChartMode() náº¡p "cap" tá»« localStorage', press.loadPvChartMode() === 'cap');
state.pvChartMode = 'plan'; // giáº£ láº­p mÃ¡y KHÃ”NG cÃ³ cháº¿ Ä‘á»™ Ä‘Ã£ lÆ°u
localStorage.setItem(STORAGE_KEY_PV_CHART_MODE, 'trash-value');
check('NHá»š THEO MÃY: giÃ¡ trá»‹ láº¡ â†’ bá» qua, giá»¯ nguyÃªn tráº¡ng thÃ¡i hiá»‡n táº¡i ("plan")', press.loadPvChartMode() === 'plan');
press.applyPvChartModeDom();
check('Äá»’NG Bá»˜ DOM: applyPvChartModeDom() cáº­p nháº­t nhÃ£n + data-pv-mode theo state',
  document.getElementById('pv-mode-label').textContent === 'Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p (Theo Sáº£n Pháº©m)' &&
  document.getElementById('plan-vs-press-card').dataset.pvMode === 'plan');

// â”€â”€â”€ 5. Cáº¤U TRÃšC: index.html â€” chá»‰ cÃ²n 1 tháº», Ä‘á»§ nÃºt/toolbar/khung â”€â”€â”€
const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cssHtml = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const jsPress = fs.readFileSync(new URL('../js/press.js', import.meta.url), 'utf8');
const jsState = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');
const jsEvents = fs.readFileSync(new URL('../js/events.js', import.meta.url), 'utf8');
const jsDash = fs.readFileSync(new URL('../js/dashboard.js', import.meta.url), 'utf8');
const swJs = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
check('Cáº¤U TRÃšC (index.html): Sá»‘ lÆ°á»£ng + 2 tuáº§n lÃ  cÃ¡c lá»±a chá»n ban Ä‘áº§u Ä‘ang active',
  /class="pv-unit-btn active" id="pv-unit-qty"/.test(idxHtml) &&
  /class="pv-unit-btn active" id="pv-span-2"/.test(idxHtml) &&
  /class="pv-unit-btn" id="pv-unit-vol"/.test(idxHtml) &&
  /class="pv-unit-btn" id="pv-span-1"/.test(idxHtml));
check('Cáº¤U TRÃšC (index.html): 2 biá»ƒu Ä‘á»“ náº±m trong Má»˜T tháº» #plan-vs-press-card (cÃ³ data-pv-mode)',
  idxHtml.includes('id="plan-vs-press-card"') && idxHtml.includes('data-pv-mode="plan"'));
check('Cáº¤U TRÃšC (index.html): tháº» cÅ© #plan-capacity-card Ä‘Ã£ XÃ“A Háº²N',
  !idxHtml.includes('id="plan-capacity-card"'));
check('Cáº¤U TRÃšC (index.html): nÃºt chuyá»ƒn Ä‘á»•i = TÃŠN biá»ƒu Ä‘á»“ (#pv-mode-toggle + #pv-mode-label + icon â‡„)',
  idxHtml.includes('id="pv-mode-toggle"') && idxHtml.includes('id="pv-mode-label"') &&
  idxHtml.includes('pv-mode-swap') && idxHtml.includes('pv-mode-ico-plan') && idxHtml.includes('pv-mode-ico-cap'));
check('Cáº¤U TRÃšC (index.html): 2 canvas + 2 toolbar + dÃ²ng gá»£i Ã½ mÃ u Ä‘á»u cÃ²n nguyÃªn id cÅ©',
  idxHtml.includes('id="plan-vs-press-chart"') && idxHtml.includes('id="plan-capacity-chart"') &&
  idxHtml.includes('id="pv-toolbar-plan"') && idxHtml.includes('id="pv-toolbar-cap"') &&
  idxHtml.includes('id="pv-cap-hint-row"') && idxHtml.includes('id="pv-chart-box-plan"') &&
  idxHtml.includes('id="pv-chart-box-cap"') &&
  idxHtml.includes('id="pv-cap-year-filter"') && idxHtml.includes('id="pv-cap-prev"') &&
  idxHtml.includes('id="pv-cap-window-label"') && idxHtml.includes('id="pv-cap-next"'));
check('Cáº¤U TRÃšC (index.html): toolbar Kháº£ NÄƒng + khung Kháº£ NÄƒng + gá»£i Ã½ mÃ u khá»Ÿi Ä‘áº§u á»Ÿ tráº¡ng thÃ¡i hidden',
  /id="pv-toolbar-cap" hidden/.test(idxHtml) &&
  /id="pv-cap-hint-row" hidden/.test(idxHtml) &&
  /id="pv-chart-box-cap" hidden/.test(idxHtml));

// â”€â”€â”€ 6. Cáº¤U TRÃšC: styles.css â€” nÃºt Ná»”I / THá»¤T + hiá»‡u á»©ng Ä‘á»•i biá»ƒu Ä‘á»“ â”€â”€â”€
check('Cáº¤U TRÃšC (styles.css): nÃºt tÃªn biá»ƒu Ä‘á»“ .pv-mode-btn + gradient tÃ­mâ†’lá»¥c (Káº¿ Hoáº¡ch vs ÄÃ£ Ã‰p)',
  cssHtml.includes('.pv-mode-btn') && cssHtml.includes('#7c3aed') && cssHtml.includes('#16a34a') &&
  cssHtml.includes('pvModeShift'));
check('Cáº¤U TRÃšC (styles.css): Ä‘ang xem Kháº£ NÄƒng â†’ nÃºt THá»¤T vÃ o (data-pv-mode="cap" + bÃ³ng inset + chÃ mâ†’lam)',
  cssHtml.includes('#plan-vs-press-card[data-pv-mode="cap"] .pv-mode-btn') &&
  cssHtml.includes('inset 0 4px') && cssHtml.includes('#4338ca') && cssHtml.includes('#0ea5e9'));
check('Cáº¤U TRÃšC (styles.css): hiá»‡u á»©ng Ä‘á»•i biá»ƒu Ä‘á»“ trá»“i/lÃºn (pvChartRise + pvChartSink + pv-rise-in/pv-sink-in)',
  cssHtml.includes('@keyframes pvChartRise') && cssHtml.includes('@keyframes pvChartSink') &&
  cssHtml.includes('.pv-rise-in') && cssHtml.includes('.pv-sink-in'));
check('Cáº¤U TRÃšC (styles.css): hidden cá»§a toolbar/khung/gá»£i Ã½ THáº®NG display:flex (rule tÆ°á»ng minh !important)',
  cssHtml.includes('.pv-toolbar[hidden],') && cssHtml.includes('display: none !important'));
check('Cáº¤U TRÃšC (styles.css): tÃ´n trá»ng cháº¿ Ä‘á»™ giáº£m hiá»‡u á»©ng (data-fx="low")',
  cssHtml.includes('body[data-fx="low"] .pv-mode-btn'));

// â”€â”€â”€ 7. Cáº¤U TRÃšC: js â€” guard theo state.pvChartMode + ná»‘i sá»± kiá»‡n + resize Ä‘Ãºng biá»ƒu Ä‘á»“ â”€â”€â”€
check('Cáº¤U TRÃšC (press.js): 2 hÃ m render Tá»° Bá»Ž QUA khi khÃ´ng pháº£i cháº¿ Ä‘á»™ Ä‘ang xem',
  jsPress.includes("if (state.pvChartMode !== 'plan') return;") &&
  jsPress.includes("if (state.pvChartMode !== 'cap') return;"));
check('Cáº¤U TRÃšC (press.js): cháº¿ Ä‘á»™ nhá»› theo mÃ¡y (STORAGE_KEY_PV_CHART_MODE) + hiá»‡u á»©ng trá»“i/lÃºn',
  jsPress.includes('STORAGE_KEY_PV_CHART_MODE') && jsPress.includes('pv-rise-in') && jsPress.includes('pv-sink-in'));
check('Cáº¤U TRÃšC (state.js): key riÃªng cho cháº¿ Ä‘á»™ biá»ƒu Ä‘á»“ (bamboo_tracker_pv_chart_mode_v1)',
  jsState.includes('bamboo_tracker_pv_chart_mode_v1'));
check('Cáº¤U TRÃšC (events.js): báº¥m nÃºt TÃŠN biá»ƒu Ä‘á»“ â†’ togglePlanVsPressMode()',
  jsEvents.includes("safeOn('pv-mode-toggle', 'click', () => togglePlanVsPressMode())"));
check('Cáº¤U TRÃšC (dashboard.js): náº¡p cháº¿ Ä‘á»™ Ä‘Ã£ nhá»› trÆ°á»›c khi váº½ + resize theo CHáº¾ Äá»˜ ÄANG XEM',
  jsDash.includes('loadPvChartMode();') && jsDash.includes("state.pvChartMode === 'cap'"));
check('Cáº¤U TRÃšC (press.js): hiá»‡u á»©ng trÆ°á»£t cá»­a sá»• tuáº§n Kháº£ NÄƒng dÃ¹ng khung Má»šI (#pv-chart-box-cap)',
  jsPress.includes("document.getElementById('pv-chart-box-cap')"));
check('Cáº¤U TRÃšC (sw.js): Ä‘Ã£ tÄƒng CACHE_NAME (PWA khÃ´ng dÃ¹ng cache cÅ©)',
  /nha-may-ngoc-son-v498/.test(swJs));

// â”€â”€â”€ 8. TRá»¢ GIÃšP DASHBOARD: áº©n ghi chÃº + tooltip + nÃºt "?" + modal â”€â”€â”€
console.log('--- 8. TRá»¢ GIÃšP DASHBOARD ---');
const jsMain = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
check('Cáº¤U TRÃšC (index.html): 4 nÃºt "?" theo vÃ¹ng + modal dÃ¹ng chung #modal-dash-help',
  ['btn-help-capacity', 'btn-help-pv', 'btn-help-material', 'btn-help-zone-advanced']
    .every(id => idxHtml.includes(`id="${id}"`)) &&
  idxHtml.includes('id="modal-dash-help"') && idxHtml.includes('id="dash-help-body"') &&
  idxHtml.includes('id="dash-help-title"') && idxHtml.includes('id="btn-close-dash-help"') &&
  idxHtml.includes('id="btn-dash-help-ok"'));
check('Cáº¤U TRÃšC (index.html): ghi chÃº cÅ© VáºªN CÃ’N trong HTML (áº©n báº±ng CSS) + tooltip title thay tháº¿',
  idxHtml.includes('class="cap-note"') && idxHtml.includes('id="pv-cap-hint-row"') &&
  /id="pv-chart-box-plan"\s+title="/.test(idxHtml) &&
  /id="pv-chart-box-cap" hidden\s+title="/.test(idxHtml) &&
  /id="cap-table-wrap"\s+title="/.test(idxHtml) &&
  idxHtml.includes('Vá» cá»™t (khung rá»—ng)'));
check('Cáº¤U TRÃšC (styles.css): khá»‘i TRá»¢ GIÃšP DASHBOARD â€” áº©n 4 ghi chÃº + kiá»ƒu nÃºt "?" + modal',
  cssHtml.includes('TRá»¢ GIÃšP DASHBOARD') && cssHtml.includes('#pv-cap-hint-row,') &&
  cssHtml.includes('.custom-chart-card .custom-card-subtitle') &&
  cssHtml.includes('.btn-dash-help') && cssHtml.includes('.dash-help-sec') &&
  cssHtml.includes('.dash-help-card'));
check('Cáº¤U TRÃšC (dashboard.js): DASH_HELP 6 má»¥c + open/closeDashHelp + chartSubtitleOf + nÃºt ? trÃªn tháº» biá»ƒu Ä‘á»“',
  jsDash.includes('const DASH_HELP = {') && jsDash.includes("'pv-cap':") &&
  jsDash.includes('function openDashHelp(') && jsDash.includes('function closeDashHelp(') &&
  jsDash.includes('function chartSubtitleOf(') &&
  jsDash.includes("app.openDashHelp('chart', '${chartDef.id}')") &&
  jsDash.includes('title="${escapeHTML(subtitle)}"'));
check('Cáº¤U TRÃšC (events.js): wire 4 nÃºt ? + Ä‘Ã³ng báº±ng nÃºt âœ• / ÄÃ£ Hiá»ƒu / ná»n má» / Esc',
  ['btn-help-capacity', 'btn-help-pv', 'btn-help-material', 'btn-help-zone-advanced', 'btn-close-dash-help', 'btn-dash-help-ok']
    .every(id => jsEvents.includes(`safeOn('${id}'`)) &&
  jsEvents.includes('if (e.target === dashHelpOv) closeDashHelp();') &&
  jsEvents.includes("if (e.key === 'Escape')") &&
  jsEvents.includes("if (e.key !== 'Tab') return;") &&
  jsEvents.includes('last.focus();') && jsEvents.includes('first.focus();'));
check('Cáº¤U TRÃšC (main.js): window.app.openDashHelp cho onclick cá»§a tháº» biá»ƒu Ä‘á»“ tÃ¹y chá»‰nh',
  jsMain.includes('openDashHelp,') && jsMain.includes('import { deleteCustomChart, openChartBuilderModal, openDashHelp,'));

const dashMod = await import('../js/dashboard.js');
check('HÃ€NH VI: openDashHelp("capacity") má»Ÿ modal + Ä‘á»• tiÃªu Ä‘á»/ná»™i dung, closeDashHelp() Ä‘Ã³ng láº¡i', (() => {
  dashMod.openDashHelp('capacity');
  const on = document.getElementById('modal-dash-help').classList.contains('show') &&
    document.getElementById('dash-help-title').textContent.includes('CÃ´ng Suáº¥t') &&
    document.getElementById('dash-help-body').innerHTML.includes('CÃ´ng suáº¥t thá»±c');
  dashMod.closeDashHelp();
  return on && !document.getElementById('modal-dash-help').classList.contains('show');
})());
check('HÃ€NH VI: openDashHelp("pv-cap") chá»©a ná»™i dung mÃ u xanh/vÃ ng cá»§a Kháº£ NÄƒng ÄÃ¡p á»¨ng', (() => {
  dashMod.openDashHelp('pv-cap');
  const ok = document.getElementById('dash-help-body').innerHTML.includes('VÃ ng') &&
    document.getElementById('dash-help-body').innerHTML.includes('nguyÃªn nhÃ¢n');
  dashMod.closeDashHelp();
  return ok;
})());
check('HÃ€NH VI: key láº¡ / tháº» biá»ƒu Ä‘á»“ khÃ´ng tá»“n táº¡i â†’ KHÃ”NG má»Ÿ modal (khÃ´ng crash)', (() => {
  dashMod.openDashHelp('chart', 'id-khong-ton-tai');
  const a = !document.getElementById('modal-dash-help').classList.contains('show');
  dashMod.openDashHelp('khu-vuc-an');
  return a && !document.getElementById('modal-dash-help').classList.contains('show');
})());

console.log(`\nKáº¾T QUáº¢: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);

