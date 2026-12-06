'use strict';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cssText = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const jsDash = fs.readFileSync(new URL('../js/dashboard.js', import.meta.url), 'utf8');
const jsState = fs.readFileSync(new URL('../js/state.js', import.meta.url), 'utf8');

let count = 0;
function check(name, condition) {
  assert.ok(condition, name);
  count++;
  console.log(`PASS ${name}`);
}

const cardStart = indexHtml.indexOf('id="nan-inventory-card"');
const ratioStart = indexHtml.indexOf('class="nan-ratio-layout"', cardStart);
check('C1: layout tỷ lệ nằm trong thẻ nan inventory', cardStart >= 0 && ratioStart > cardStart);
check('C2: có ô chọn tháng dùng chung trên toolbar', indexHtml.includes('id="nan-ratio-month"') &&
  jsDash.includes('id="nan-ratio-month"') &&
  jsDash.includes('class="nan-inv-filters"'));
check('C3: có chế độ Tổng trên header', jsDash.includes('data-nan-ratio-mode="total"') &&
  indexHtml.includes('data-nan-ratio-mode="total"'));
check('C4: có chế độ Độ dày trên header', jsDash.includes('data-nan-ratio-mode="thickness"') &&
  indexHtml.includes('data-nan-ratio-mode="thickness"'));
check('C5: bộ chọn nhiều cls có A/A1/B', ['A', 'A1', 'B'].every(cls =>
  indexHtml.includes(`data-nan-ratio-cls="${cls}"`)
) && jsDash.includes(`['A', 'A1', 'B']`));
check('C6: chỉ còn một canvas Doughnut Loại nan', indexHtml.includes('id="nan-ratio-type-chart"') &&
  !indexHtml.includes('nan-ratio-thickness-chart') &&
  !jsDash.includes('nan-ratio-thickness-chart') &&
  !jsDash.includes('nanRatioThicknessChartInstance'));
check('C7: nhãn tâm Loại nan', jsDash.includes("doughnutOptions('Loại nan')") ||
  jsDash.includes("nan-ratio-type-chart"));
check('C8: không còn title/heading visible Tỷ lệ Loại nan', !indexHtml.includes('Tỷ lệ Loại nan') &&
  !jsDash.includes('Tỷ lệ Loại nan') &&
  !cssText.includes('.nan-ratio-title'));
check('C9: panel tỷ lệ trong suốt không card title background', cssText.includes('.nan-ratio-panel') &&
  /\.nan-ratio-panel\s*\{[^}]*background:\s*transparent/s.test(cssText) &&
  /\.nan-ratio-panel\s*\{[^}]*box-shadow:\s*none/s.test(cssText));

check('S1: field tháng tỷ lệ trong state', jsState.includes('nanRatioMonth:'));
check('S2: field chế độ tỷ lệ trong state', jsState.includes('nanRatioMode:'));
check('S3: field selected classes là plain array mặc định all', jsState.includes("nanRatioClasses: ['A', 'A1', 'B']"));
check('S4: chỉ còn chart instance Loại nan trong state', jsState.includes('nanRatioTypeChartInstance:') &&
  !jsState.includes('nanRatioThicknessChartInstance'));
check('S5: có hàm tháng mặc định/tải tháng mới nhất', jsDash.includes('ensureNanRatioMonth') &&
  jsDash.includes('nanRatioMonthOptions') &&
  jsDash.includes('months[0]'));
check('S6: lọc đúng mẫu ngày YYYY-MM-DD', jsDash.includes('/^\\d{4}-\\d{2}-\\d{2}/'));
check('S7: bỏ bản ghi quantity <= 0', jsDash.includes('if (!(qty > 0))'));
check('S8: kiểm tra cls hợp lệ', jsDash.includes("['A', 'A1', 'B', 'reject']") ||
  jsDash.includes('nanRatioNormalizeCls(record.cls)'));
check('S9: kiểm tra dims[0..2] có kích thước dương', jsDash.includes('dims.slice(0, 3).every(value => Number(value) > 0)'));
check('S10: lọc tháng theo YYYY-MM', jsDash.includes("String(record.date || '').slice(0, 7)"));
check('S11: Loại nan theo Tổng gom cls', jsDash.includes('const map = new Map()') &&
  jsDash.includes('nanRatioNormalizeCls(record.cls)'));
check('S12: Độ dày chia 7-11', jsDash.includes('const NAN_RATIO_THICKNESS = [7, 8, 9, 10, 11]'));
check('S13: Độ dày gom selected classes và dims[2]', jsDash.includes('selectedClasses.includes(nanRatioNormalizeCls(record.cls))') &&
  jsDash.includes('Number(record.dims[2]) === thickness'));
check('S14: multiple cls toggle cập nhật plain array', jsDash.includes('selected.includes(cls)') &&
  jsDash.includes('selected.filter(value => value !== cls)') &&
  jsDash.includes('[...selected, cls]'));
check('S15: dùng Chart.js Doughnut', jsDash.includes("type: 'doughnut'"));
check('S16: có plugin nhãn tâm Loại nan', jsDash.includes("id: 'nanRatioCenter'") &&
  jsDash.includes('afterDraw(chart)'));
check('S17: layout tỷ lệ một panel transparent và synchronized 300px', cssText.includes('grid-template-columns: minmax(0, 1fr)') &&
  cssText.includes('height: 300px') &&
  cssText.includes('background: transparent'));
check('S18: empty state chỉ khi không có dữ liệu hoặc chưa chọn cls', jsDash.includes('!records.length') &&
  jsDash.includes('selectedClasses.length === 0') &&
  jsDash.includes('id="nan-ratio-type-empty"'));
check('S19: Chart.js thiếu thì hiển thị empty state', jsDash.includes("typeof Chart === 'undefined'") &&
  jsDash.includes('chartUnavailable'));
check('S20: canvas bị ẩn thay vì vẽ khi không có dữ liệu', jsDash.includes('typeCanvas.hidden = true') &&
  jsDash.includes("typeCanvas.setAttribute('aria-hidden', 'true')"));
check('S21: CSS empty state căn giữa và controls mobile giữ 44px', cssText.includes('.nan-ratio-empty-state') &&
  cssText.includes('align-items: center') &&
  cssText.includes('min-height: 44px'));
check('S22: layout tồn nan desktop 60/25/15', /\.nan-inv-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*60%\)\s+minmax\(0,\s*25%\)\s+minmax\(0,\s*15%\)/s.test(cssText));
const nanInvLayoutStart = indexHtml.indexOf('<div class="nan-inv-layout">', cardStart);
const nanInvKpisStart = indexHtml.indexOf('<div class="nan-inv-kpis"', nanInvLayoutStart);
check('S23: panel tỷ lệ vẫn là cột 25 của .nan-inv-layout', nanInvLayoutStart >= 0 &&
  nanInvKpisStart > nanInvLayoutStart &&
  ratioStart > nanInvLayoutStart &&
  ratioStart < nanInvKpisStart &&
  /minmax\(0,\s*25%\)/.test(cssText));
check('S24: tooltip/legend/summary hiển thị phần trăm', jsDash.includes('percentage.toFixed(1)') &&
  jsDash.includes('generateLabels(chart)') &&
  jsDash.includes('tooltip: { callbacks'));
check('S25: thanh tồn nan bar scale x/y grid đều tắt', jsDash.includes('scales: { x: { stacked: true, grid: { display: false }') &&
  jsDash.includes('y: { stacked: true, beginAtZero: true, grid: { display: false }'));

console.log(`\n${count} assertion(s) dashboard nan ratio passed.`);
