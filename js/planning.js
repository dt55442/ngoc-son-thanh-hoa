// ═══════════════════════════════════════════════════════════
// js/planning.js — tách từ app.js (refactor ES-modules phase 1)
// ═══════════════════════════════════════════════════════════
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from './cloud.js';
import { trackDeleted } from './tombstone.js';
import { logDataChange } from './history.js';
import { getDateYear, getPressedQtyForPlan, pressRecordWeek } from './press.js';
import { STORAGE_KEY_MATERIAL_RATES, STORAGE_KEY_PLANNING_FORECAST, STORAGE_KEY_PLANNING_ITEMS, STORAGE_KEY_PLANNING_STOCK, state } from './state.js';
import { safeSetItemWithRecovery } from './storage.js'; // GHI AN TOÀN — tự dọn bản cất cũ khi bộ nhớ đầy (17/11/2026)
import { escapeHTML, getBatchStageHistory, getISOWeekString, showToast, khoApprovedXuatNotes, khoFirstInDateOf, khoInCountOf, khoNormPurpose } from './utils.js';

  let planningItemIdSequence = 0;

  // =============================================================
  // KẾ HOẠCH SẢN XUẤT (PLANNING VIEW)
  // =============================================================
  function loadMaterialRates() {
    const raw = localStorage.getItem(STORAGE_KEY_MATERIAL_RATES);
    if (raw) {
      try { state.materialRates = JSON.parse(raw); }
      catch (e) { state.materialRates = []; }
    } else {
      state.materialRates = [];
      saveMaterialRates();
    }
    // Chuẩn hoá dữ liệu cũ: tách KÍCH THƯỚC khỏi tên sản phẩm + điền Sử Dụng Nan
    // (Ván/Bullig) và ĐVT (Tấm/Thanh). Chỉ lưu lại khi thực sự có thay đổi.
    if (Array.isArray(state.materialRates) && state.materialRates.length) {
      const norm = state.materialRates.map(normalizeMaterialRate);
      if (JSON.stringify(norm) !== JSON.stringify(state.materialRates)) {
        state.materialRates = norm;
        saveMaterialRates();
      }
    }
  }

  function saveMaterialRates() {
    safeSetItemWithRecovery(STORAGE_KEY_MATERIAL_RATES, JSON.stringify(state.materialRates), 'định mức nguyên vật liệu');
    logDataChange(['materialRates']);
    firePushSync();
  }

  function loadPlanningItems() {
    const raw = localStorage.getItem(STORAGE_KEY_PLANNING_ITEMS);
    if (raw) {
      try { state.planningItems = JSON.parse(raw); }
      catch (e) { state.planningItems = []; }
    } else {
      state.planningItems = [];
      savePlanningItems();
    }
  }

  function savePlanningItems() {
    safeSetItemWithRecovery(STORAGE_KEY_PLANNING_ITEMS, JSON.stringify(state.planningItems), 'kế hoạch sản xuất');
    logDataChange(['planningItems']);
    firePushSync();
  }

  function createPlanningItemId() {
    let id;
    do {
      id = `plan-${Date.now()}-${planningItemIdSequence++}`;
    } while (state.planningItems.some(item => item.id === id));
    return id;
  }

  function loadPlanningForecast() {
    const raw = localStorage.getItem(STORAGE_KEY_PLANNING_FORECAST);
    if (raw) {
      try { state.planningForecast = JSON.parse(raw); }
      catch (e) { state.planningForecast = {}; }
    } else {
      state.planningForecast = {};
    }
  }

  function savePlanningForecast() {
    safeSetItemWithRecovery(STORAGE_KEY_PLANNING_FORECAST, JSON.stringify(state.planningForecast), 'dự báo kế hoạch');
    logDataChange(['planningForecast']);
    firePushSync();
  }

  function loadPlanningStock() {
    const raw = localStorage.getItem(STORAGE_KEY_PLANNING_STOCK);
    if (raw) {
      try { state.planningStock = JSON.parse(raw); }
      catch (e) { state.planningStock = {}; }
    } else {
      state.planningStock = {};
    }
  }

  function savePlanningStock() {
    safeSetItemWithRecovery(STORAGE_KEY_PLANNING_STOCK, JSON.stringify(state.planningStock), 'tồn kho kế hoạch');
    logDataChange(['planningStock']);
    firePushSync();
  }

  // Lấy số tuần từ chuỗi "Tuần 34" -> 34
  function getWeekNumber(weekLabel) {
    if (!weekLabel) return 0;
    const m = String(weekLabel).match(/Tuần\s*(\d+)/i);
    return m ? parseInt(m[1]) : 0;
  }

  // Xác định năm của một kế hoạch dựa trên tuần (tra từ lô có cùng tuần)
  // Ưu tiên năm hiện tại để tránh lỗi khi lô nan từ năm trước có cùng tuần
  function getYearFromWeek(weekLabel) {
    const weekNum = getWeekNumber(weekLabel);
    if (!weekNum) return new Date().getFullYear();
    const currentYear = new Date().getFullYear();
    const batch = state.batches.find(b => b.week === weekLabel && b.date);
    if (batch && batch.date) {
      const y = parseInt(String(batch.date).split('-')[0]);
      if (!isNaN(y) && y === currentYear) return y;
    }
    return currentYear;
  }

  // Danh sách các năm có dữ liệu (từ lô nan và kế hoạch)
  function getAvailablePlanningYears() {
    const years = new Set();
    state.batches.forEach(b => {
      if (b.date) {
        const y = parseInt(String(b.date).split('-')[0]);
        if (!isNaN(y)) years.add(y);
      }
    });
    state.planningItems.forEach(p => {
      const y = p.year || getYearFromWeek(p.week);
      years.add(y);
    });
    return Array.from(years).sort((a, b) => a - b);
  }

  // Điền bộ lọc năm cho bảng kế hoạch tổng hợp
  function populatePlanningYearFilter() {
    const select = document.getElementById('planning-year-filter');
    if (!select) return;
    const years = getAvailablePlanningYears();
    if (years.length === 0) {
      select.innerHTML = `<option value="${new Date().getFullYear()}">Năm ${new Date().getFullYear()}</option>`;
      state.planningYearFilter = String(new Date().getFullYear());
      return;
    }
    const cur = state.planningYearFilter;
    if (cur === 'all' || !years.includes(parseInt(cur))) {
      const nowYear = new Date().getFullYear();
      state.planningYearFilter = years.includes(nowYear) ? String(nowYear) : String(years[years.length - 1]);
    }
    select.innerHTML = years.map(y => `<option value="${y}" ${String(y) === String(state.planningYearFilter) ? 'selected' : ''}>Năm ${y}</option>`).join('');
  }

  // Tính nhu cầu vật tư theo từng tuần cho một năm
  function computePlanningWeekNeeds(year) {
    const weekNeeds = {}; // weekNum -> { nanKey: qty, glue, additive }
    const yearNum = parseInt(year);
    state.planningItems.forEach(item => {
      const itemYear = item.year || getYearFromWeek(item.week);
      if (itemYear !== yearNum) return;
      const weekNum = getWeekNumber(item.week);
      if (!weekNum) return;
      const needs = calculatePlanningNeeds(item);
      if (!needs) return;
      if (!weekNeeds[weekNum]) weekNeeds[weekNum] = { glue: 0, additive: 0 };
      const useForSpr = needs.useFor || '';
      [['nan1', needs.nan1], ['nan2', needs.nan2], ['nan3', needs.nan3]].forEach(([field, nan]) => {
        if (!nan) return;
        const k = dimUseKey(nan.key, useForSpr);
        weekNeeds[weekNum][k] = (weekNeeds[weekNum][k] || 0) + nan.qty;
      });
      weekNeeds[weekNum].glue += needs.glue;
      weekNeeds[weekNum].additive += needs.additive;
    });
    return weekNeeds;
  }

  // Số lượng Sấy 1 theo từng tuần (cho nút Giả Định)
  function getSay1WeeklyQuantities(year) {
    const weekly = {}; // weekNum -> { nanKey: qty }
    state.batches.forEach(b => {
      if (b.stage !== 'say1') return;
      if (!b.date) return;
      const batchYear = parseInt(String(b.date).split('-')[0]);
      if (batchYear !== parseInt(year)) return;
      const weekNum = getWeekNumber(b.week);
      if (!weekNum) return;
      const key = dimUseKey(`${b.length}×${b.width}×${b.thickness}`, b.useFor);
      if (!weekly[weekNum]) weekly[weekNum] = {};
      weekly[weekNum][key] = (weekly[weekNum][key] || 0) + (b.quantity || 0);
    });
    return weekly;
  }

  // Giả định Dự kiến cho MỘT tuần cụ thể
  // = trung bình Sấy 1 của tối đa 10 tuần gần nhất có dữ liệu TRƯỚC tuần đó
  function forecastAssumeWeek(weekNum) {
    if (!requireEditPermission()) return;
    const year = state.planningYearFilter;
    if (!year) { showToast('Vui lòng chọn năm để giả định!', 'error'); return; }
    const say1ByWeek = getSay1WeeklyQuantities(year);
    const nanTypes = getUniqueNanTypes();
    const weeksWithData = Object.keys(say1ByWeek).map(Number).sort((a, b) => a - b);

    if (weeksWithData.length === 0) {
      showToast('Chưa có dữ liệu Sấy 1 cho năm này để giả định!', 'error');
      return;
    }

    const week = parseInt(weekNum);
    const prevWeeks = weeksWithData.filter(w => w < week).slice(-10);
    if (prevWeeks.length === 0) {
      showToast(`Tuần ${week}: Không có dữ liệu Sấy 1 của các tuần trước!`, 'error');
      return;
    }

    let filled = 0;
    getNanDisplayRows().forEach(row => {
      let sum = 0, count = 0;
      prevWeeks.forEach(w => {
        if (say1ByWeek[w] && say1ByWeek[w][row.ucKey]) {
          sum += say1ByWeek[w][row.ucKey];
          count++;
        }
      });
      if (count === 0) return;
      const avg = Math.round(sum / count);
      if (!state.planningForecast[year]) state.planningForecast[year] = {};
      if (!state.planningForecast[year][String(week)]) state.planningForecast[year][String(week)] = {};
      state.planningForecast[year][String(week)][row.ucKey] = avg;
      filled++;
    });

    savePlanningForecast();
    renderPlanningMatrix();
    showToast(`Đã giả định Dự kiến Tuần ${week} cho ${filled} loại nan (trung bình ${prevWeeks.length} tuần trước)!`, 'success');
  }

  // Xóa toàn bộ số Dự kiến đã giả định của MỘT tuần cụ thể
  function forecastClearWeek(weekNum) {
    if (!requireEditPermission()) return;
    const year = state.planningYearFilter;
    if (!year) { showToast('Vui lòng chọn năm!', 'error'); return; }
    const week = String(parseInt(weekNum));

    if (state.planningForecast[year] && state.planningForecast[year][week]) {
      const count = Object.keys(state.planningForecast[year][week]).length;
      delete state.planningForecast[year][week];
      savePlanningForecast();
      renderPlanningMatrix();
      showToast(`Đã xóa ${count} số dự kiến của Tuần ${weekNum}!`, 'success');
    } else {
      showToast(`Tuần ${weekNum} chưa có số dự kiến nào!`, 'info');
    }
  }

  // Thể tích quy đổi 1 thanh nan (m³)
  function getUnitVolume(nanType) {
    return (nanType.length * nanType.width * nanType.thickness) / 1000000000;
  }

  // ═════════════════════════════════════════════════════════════════
  // SỔ LỊCH SỬ BẢN GHI KẾ HOẠCH (bảng gọn — 1 DÒNG/TUẦN, gom nhóm theo THÁNG)
  // Trước đây là lưới thẻ (.planning-week-grid): ~6 cột → 52 tuần xuống dòng
  // 12 lần, mỗi thẻ cao 3–5 dòng ⇒ vùng cuộn rất dài. Nay 52 tuần = 52 dòng
  // mảnh (~30px), thanh lọc QUÝ / THÁNG + tìm nhanh, dòng tiêu đề THÁNG DÍNH
  // khi cuộn; bấm vào dòng để bung chi tiết (loại nan, "Có thể ép", xóa).
  // ──────────────────────────────────────────────────────────────────
  // Bộ lọc + danh sách tuần đang bung là TRẠNG THÁI GIAO DIỆN THEO MÁY
  // (thuần UI — như RATE_COLLAPSE_KEY): KHÔNG đưa vào state.js,
  // KHÔNG đồng bộ mây/backup.
  const PLAN_HIST_UI_KEY = 'bamboo_tracker_plan_hist_ui_v1';
  let planHistUi = { q: 'all', month: 'all', search: '', hideDone: false, open: {} };
  let planHistUiLoaded = false;
  // Bộ nhớ tạm của lần render gần nhất: renderPlanHistBody() vẽ lại CHỈ thân
  // bảng → gõ ở ô tìm không dựng lại thanh công cụ nên KHÔNG mất focus.
  let planHistData = { yearNum: 0, weekGroups: {}, sortedWeeks: [], weekTotals: {}, tonPre: null };
  let planHistSearchTimer = 0;

  function loadPlanHistUi() {
    try {
      const raw = JSON.parse(localStorage.getItem(PLAN_HIST_UI_KEY));
      if (raw && typeof raw === 'object') {
        if (typeof raw.q === 'string') planHistUi.q = raw.q;
        if (typeof raw.month === 'string') planHistUi.month = raw.month;
        if (typeof raw.search === 'string') planHistUi.search = raw.search;
        planHistUi.hideDone = !!raw.hideDone;
        planHistUi.open = (raw.open && typeof raw.open === 'object') ? raw.open : {};
      }
    } catch (e) { /* localStorage lỗi → giữ mặc định */ }
    planHistUiLoaded = true;
  }

  function savePlanHistUi() {
    try { localStorage.setItem(PLAN_HIST_UI_KEY, JSON.stringify(planHistUi)); } catch (e) { /* bỏ qua */ }
  }

  // Khoảng ngày của 1 tuần ISO (Thứ 2 → Chủ nhật) — tái dùng isoWeekEndISO có sẵn
  function planWeekRangeISO(yearNum, weekNum) {
    const end = isoWeekEndISO(yearNum, weekNum);
    return { start: isoShiftDays(end, -6), end };
  }

  // 'YYYY-MM-DD' → 'dd/mm'
  function planDateShort(iso) {
    const p = String(iso || '').split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}` : '';
  }

  // Tháng chứa tuần ISO = tháng của THỨ NĂM (ngày giữa tuần) → tuần nằm đè
  // 2 tháng vẫn vào đúng 1 nhóm, không tách đôi.
  function planWeekMonthOf(yearNum, weekNum) {
    const thu = isoShiftDays(isoWeekEndISO(yearNum, weekNum), -3);
    return parseInt(String(thu).slice(5, 7)) || 0;
  }

  // Tiếng Việt → không dấu + BỎ DẤU PHÂN CÁCH NGHÌN ('1.000' → '1000')
  function planHistNorm(s) {
    return String(s || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/(\d)\.(\d)/g, '$1$2');
  }

  // Quý của tuần ISO: T1–T13 | T14–T26 | T27–T39 | T40–T53
  function planHistQuarterOf(weekNum) {
    const w = Number(weekNum) || 0;
    if (w <= 13) return 'q1';
    if (w <= 26) return 'q2';
    if (w <= 39) return 'q3';
    return 'q4';
  }

  // Tuần có vượt qua bộ lọc hiện tại không
  function planHistWeekHit(weekNum, weekItems, yearNum) {
    const ui = planHistUi;
    if (ui.q !== 'all' && planHistQuarterOf(weekNum) !== ui.q) return false;
    if (ui.month !== 'all' && String(planWeekMonthOf(yearNum, weekNum)) !== String(ui.month)) return false;
    if (ui.hideDone) {
      const plan = weekItems.reduce((s, i) => s + (i.qty || 0), 0);
      const done = weekItems.reduce((s, i) => s + getPressedQtyForPlan(yearNum, weekNum, i.productId), 0);
      if (plan > 0 && done >= plan) return false; // tuần đã ép đủ → ẩn
    }
    const q = planHistNorm(ui.search);
    if (q) {
      const hit = weekItems.some(it => {
        const rate = state.materialRates.find(r => r.id === it.productId);
        return planHistNorm(`${it.week || ''} ${rate ? rate.product : ''} ${rate ? getRateNanSummary(rate) : ''}`)
          .indexOf(q) >= 0;
      });
      if (!hit) return false;
    }
    return true;
  }
  // ── Thanh công cụ: lọc QUÝ · THÁNG · tìm nhanh · ẩn tuần đã đạt ──
  function planHistToolbarHtml(yearNum) {
    const qBtn = (id, lbl) => `<button type="button" class="ph-seg-btn${planHistUi.q === id ? ' active' : ''}" data-plan-hist-q="${id}">${lbl}</button>`;
    const monthOpts = ['<option value="all">Tất cả tháng</option>'].concat(
      Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${String(planHistUi.month) === String(i + 1) ? ' selected' : ''}>Tháng ${i + 1}/${yearNum}</option>`)
    ).join('');
    return `
      <div class="plan-hist-bar">
        <div class="ph-seg" role="group" aria-label="Lọc theo quý">
          ${qBtn('all', 'Cả năm')}${qBtn('q1', 'Q1')}${qBtn('q2', 'Q2')}${qBtn('q3', 'Q3')}${qBtn('q4', 'Q4')}
        </div>
        <select id="plan-hist-month" class="ph-select" aria-label="Lọc theo tháng">${monthOpts}</select>
        <label class="ph-search">
          <i data-lucide="search" class="ph-search-ic"></i>
          <input type="search" id="plan-hist-search" placeholder="Tìm sản phẩm / loại nan…" value="${escapeHTML(planHistUi.search)}" autocomplete="off">
        </label>
        <label class="ph-hide-done" for="plan-hist-hide-done">
          <input type="checkbox" id="plan-hist-hide-done"${planHistUi.hideDone ? ' checked' : ''}>
          <span>Chỉ tuần chưa đạt</span>
        </label>
        <span class="ph-count" id="plan-hist-count"></span>
      </div>`;
  }

  // ── Thân bảng: nhóm THEO THÁNG (dòng tiêu đề dính) + 1 dòng/tuần ──
  function renderPlanHistBody() {
    const body = document.getElementById('plan-hist-body');
    if (!body) return;
    const { yearNum, weekGroups, sortedWeeks, weekTotals } = planHistData;
    if (!yearNum) return;

    const shown = sortedWeeks.filter(w => planHistWeekHit(w, weekGroups[w] || [], yearNum));
    const countEl = document.getElementById('plan-hist-count');
    if (countEl) countEl.textContent = `${shown.length}/${sortedWeeks.length} tuần`;

    if (shown.length === 0) {
      body.innerHTML = `<tr><td colspan="7" class="plan-hist-empty">
        <i data-lucide="search-x"></i><p>Không có tuần nào khớp bộ lọc hiện tại.</p></td></tr>`;
      initLucide();
      return;
    }

    // Gom các tuần hiển thị theo THÁNG (vẫn theo thứ tự tuần tăng dần)
    const groups = [];
    shown.forEach(w => {
      const m = planWeekMonthOf(yearNum, w);
      let g = groups[groups.length - 1];
      if (!g || g.month !== m) { g = { month: m, weeks: [], total: 0 }; groups.push(g); }
      g.weeks.push(w);
      g.total += weekTotals[w] || 0;
    });

    const rows = [];
    groups.forEach(g => {
      rows.push(`<tr class="plan-hist-month"><th colspan="7">
        <span class="ph-month-dot"></span>Tháng ${g.month}/${yearNum}
        <em>· ${g.weeks.length} tuần · ${g.total.toLocaleString('vi-VN')} tấm</em></th></tr>`);
      g.weeks.forEach(weekNum => rows.push(planHistRowHtml(weekNum)));
    });

    body.innerHTML = rows.join('');
    initLucide();
  }

  // HTML của 1 DÒNG TUẦN (kèm dòng chi tiết nếu đang bung)
  function planHistRowHtml(weekNum) {
    const { yearNum, weekGroups, weekTotals, tonPre } = planHistData;
    const weekItems = weekGroups[weekNum] || [];
    const range = planWeekRangeISO(yearNum, weekNum);
    const open = !!planHistUi.open[String(weekNum)];

    // Chip sản phẩm: <tên> × <số tấm> — chi tiết đầy đủ ở tooltip + dòng bung
    const chips = weekItems.map(it => {
      const rate = state.materialRates.find(r => r.id === it.productId);
      const nm = rate ? rate.product : 'Sản phẩm đã xóa';
      const tip = `${nm}${rate && getRateNanSummary(rate) ? ' · ' + getRateNanSummary(rate) : ''}`;
      return `<span class="ph-chip" title="${escapeHTML(tip)}"><b>${escapeHTML(nm)}</b> ×${(it.qty || 0).toLocaleString('vi-VN')}</span>`;
    }).join('');

    const plan = weekTotals[weekNum] || 0;
    const done = weekItems.reduce((s, i) => s + getPressedQtyForPlan(yearNum, weekNum, i.productId), 0);
    const pct = plan > 0 ? Math.min(100, Math.round(done / plan * 100)) : 0;
    // "Có thể ép" = LỚN NHẤT trong các sản phẩm của tuần (tonPre tính 1 lần/năm)
    let maxProd = 0;
    weekItems.forEach(it => {
      const mp = getMaxProductionForProduct(yearNum, it.productId, weekNum, tonPre);
      if (mp && mp.maxProduction > maxProd) maxProd = mp.maxProduction;
    });

    let html = `
      <tr class="plan-hist-row${open ? ' is-open' : ''}" data-plan-hist-week="${weekNum}">
        <td class="ph-week">
          <span class="planning-week-badge" data-plan-hist-toggle="${weekNum}" title="Bấm để ${open ? 'thu gọn' : 'xem chi tiết'}">
            <i data-lucide="${open ? 'chevron-down' : 'chevron-right'}"></i> Tuần ${weekNum}
          </span>
        </td>
        <td class="ph-range">${planDateShort(range.start)} – ${planDateShort(range.end)}</td>
        <td class="ph-items">${chips}</td>
        <td class="ph-num"><strong>${plan.toLocaleString('vi-VN')}</strong></td>
        <td class="ph-prog">
          <span class="ph-prog-track" title="Đã ép ${done.toLocaleString('vi-VN')}/${plan.toLocaleString('vi-VN')} tấm (${pct}%)"><i class="ph-prog-fill${pct >= 100 ? ' done' : ''}" style="width:${pct}%"></i></span>
          <span class="ph-prog-txt${pct >= 100 ? ' done' : ''}">${done.toLocaleString('vi-VN')}/${plan.toLocaleString('vi-VN')} · ${pct}%</span>
        </td>
        <td class="ph-num">${maxProd.toLocaleString('vi-VN')}</td>
        <td class="ph-act" data-perm="planning">
          <button class="plan-week-btn" onclick="app.duplicatePlanningGroup(${weekNum}, ${yearNum})" title="Nhân bản kế hoạch tuần này"><i data-lucide="copy"></i></button>
          <button class="plan-week-btn" onclick="app.editPlanningGroup(${weekNum}, ${yearNum})" title="Sửa tuần và số lượng ván"><i data-lucide="pencil"></i></button>
          <button class="plan-week-btn" data-plan-hist-toggle="${weekNum}" title="${open ? 'Thu gọn' : 'Mở chi tiết'}"><i data-lucide="${open ? 'chevron-up' : 'chevron-down'}"></i></button>
        </td>
      </tr>`;

    // ── Dòng chi tiết (bung ra khi bấm) — giữ nguyên thông tin cũ ──
    if (open) {
      html += `<tr class="plan-hist-detail"><td colspan="7"><div class="planning-week-items">
        ${weekItems.map(item => planHistDetailItemHtml(item, weekNum, tonPre)).join('')}
      </div></td></tr>`;
    }
    return html;
  }

  // 1 dòng chi tiết sản phẩm trong tuần (loại nan · đã ép/KH · Có thể ép · xóa)
  function planHistDetailItemHtml(item, weekNum, tonPre) {
    const rate = state.materialRates.find(r => r.id === item.productId);
    const name = rate ? rate.product : 'Sản phẩm đã xóa';
    const nanInfo = rate ? getRateNanSummary(rate) : '';
    const pressedQty = getPressedQtyForPlan(planHistData.yearNum, weekNum, item.productId);
    const doneCls = pressedQty >= (item.qty || 0) ? 'done' : '';
    const mp = getMaxProductionForProduct(planHistData.yearNum, item.productId, weekNum, tonPre);
    const capHtml = mp ? `<span class="plan-item-capacity" title="Sản lượng tối đa từ TỒN THANH KHẢ DỤNG đến tuần ${weekNum} (đồng bộ cột Tồn của Bảng Kế Hoạch). Bottleneck: ${escapeHTML(mp.bottleneck.nanKey)} ×${mp.bottleneck.rate} — còn ${mp.bottleneck.available.toLocaleString('vi-VN')} thanh"><i data-lucide="layers" style="width:10px;height:10px;"></i> Có thể ép: <strong>${mp.maxProduction.toLocaleString('vi-VN')}</strong></span>` : '';
    return `<div class="planning-week-item">
      <div class="planning-week-item-info">
        <span class="planning-week-item-name">${escapeHTML(name)}</span>
        ${nanInfo ? `<span class="planning-week-item-nan">${escapeHTML(nanInfo)}</span>` : ''}
        <span class="plan-item-progress ${doneCls}" title="Đã ép / Kế hoạch"><i data-lucide="factory" style="width:10px;height:10px;"></i> ${pressedQty.toLocaleString('vi-VN')}/${(item.qty || 0).toLocaleString('vi-VN')}</span>
        ${capHtml}
      </div>
      <div class="planning-week-item-qty"><strong>${(item.qty || 0).toLocaleString('vi-VN')}</strong> tấm</div>
      <button class="plan-item-delete" data-perm="planning" onclick="app.deletePlanningItem('${item.id}')" title="Xóa kế hoạch"><i data-lucide="x"></i></button>
    </div>`;
  }
  // ── Xử lý thanh công cụ (uỷ nhiệm trên #planning-list-section ở events.js) ──
  // Tìm kiếm: debounce 160ms → chỉ vẽ lại THÂN bảng (không dựng lại ô tìm
  // nên giữ nguyên focus + con trỏ khi gõ).
  function planHistOnSearch(e) {
    clearTimeout(planHistSearchTimer);
    const v = e && e.target ? String(e.target.value) : '';
    planHistSearchTimer = setTimeout(() => {
      planHistUi.search = v;
      savePlanHistUi();
      renderPlanHistBody();
    }, 160);
  }

  function planHistOnQuarter(q) {
    if (!['all', 'q1', 'q2', 'q3', 'q4'].includes(q)) return;
    planHistUi.q = q;
    savePlanHistUi();
    // Đổi nút active trên thanh → vẽ lại cả khối (ô tìm không mất focus vì
    // người dùng đang bấm nút, không phải đang gõ)
    renderPlanningListSection(planHistData.yearNum);
  }

  function planHistOnMonth(v) {
    planHistUi.month = (v === 'all') ? 'all' : String(v);
    savePlanHistUi();
    renderPlanHistBody();
  }

  function planHistOnHideDone(checked) {
    planHistUi.hideDone = !!checked;
    savePlanHistUi();
    renderPlanHistBody();
  }

  function planHistToggleWeek(weekKey) {
    const k = String(weekKey);
    if (!k || k === 'null' || k === 'undefined') return;
    if (planHistUi.open[k]) delete planHistUi.open[k];
    else planHistUi.open[k] = 1;
    savePlanHistUi();
    renderPlanHistBody();
  }

  // Bấm vào dòng / nhãn Tuần / nút ⌄ → bung hoặc thu dòng chi tiết
  function planHistOnRowClick(e) {
    const t = e && e.target;
    if (!t || !t.closest) return;
    const tog = t.closest('[data-plan-hist-toggle]');
    if (tog) { planHistToggleWeek(tog.getAttribute('data-plan-hist-toggle')); return; }
    // Nút ✎ ⧉ đã có onclick riêng → không bắt
    if (t.closest('button')) return;
    const row = t.closest('tr.plan-hist-row');
    if (row) planHistToggleWeek(row.getAttribute('data-plan-hist-week'));
  }

  // ═══ RENDER SỔ LỊCH SỬ BẢN GHI KẾ HOẠCH — BẢNG GỌN 1 DÒNG/TUẦN ═══
  function renderPlanningListSection(year) {
    const container = document.getElementById('planning-list-section');
    if (!container) return;
    if (!planHistUiLoaded) loadPlanHistUi();
    const currentWrap = container.querySelector('.plan-hist-wrap');
    const scrollTop = currentWrap ? currentWrap.scrollTop : 0;
    const scrollLeft = currentWrap ? currentWrap.scrollLeft : 0;
    const yearNum = parseInt(year);
    const items = state.planningItems.filter(p => {
      const py = p.year || getYearFromWeek(p.week);
      return py === yearNum;
    });
    if (items.length === 0) {
      planHistData = { yearNum: 0, weekGroups: {}, sortedWeeks: [], weekTotals: {}, tonPre: null };
      container.innerHTML = `<h5><i data-lucide="list"></i> Lịch Sử Bản Ghi Kế Hoạch Sản Xuất — Năm ${year}: Chưa có</h5>`;
      initLucide();
      return;
    }

    // Gom nhóm theo tuần + sắp xếp tăng dần + tổng số tấm mỗi tuần
    const weekGroups = {};
    items.forEach(item => {
      const weekNum = getWeekNumber(item.week);
      if (!weekGroups[weekNum]) weekGroups[weekNum] = [];
      weekGroups[weekNum].push(item);
    });
    const sortedWeeks = Object.keys(weekGroups).map(Number).sort((a, b) => a - b);
    const weekTotals = {};
    sortedWeeks.forEach(w => {
      weekTotals[w] = weekGroups[w].reduce((sum, item) => sum + (item.qty || 0), 0);
    });
    const totalQty = items.reduce((sum, item) => sum + (item.qty || 0), 0);

    // Tồn khả dụng theo tuần — tính 1 LẦN cho mọi sản phẩm (đồng bộ cột "Tồn"
    // của Bảng Kế Hoạch: gồm cả thanh chưa chuyển Bào Tinh đang nằm ở Sấy/Kho)
    const tonPre = getPlanningTonByWeek(yearNum);
    planHistData = { yearNum, weekGroups, sortedWeeks, weekTotals, tonPre };

    container.innerHTML = `
      <div class="planning-list-header">
        <h5><i data-lucide="list"></i> Lịch Sử Bản Ghi Kế Hoạch Sản Xuất — Năm ${year}</h5>
        <span class="planning-list-total"><i data-lucide="layers" style="width:12px;height:12px;"></i> Tổng: <strong>${totalQty.toLocaleString('vi-VN')} tấm</strong> (${items.length} kế hoạch · ${sortedWeeks.length} tuần)</span>
      </div>
      ${planHistToolbarHtml(yearNum)}
      <div class="plan-hist-wrap table-scroll">
        <table class="plan-hist-table">
          <thead>
            <tr>
              <th class="ph-c-week">Tuần</th>
              <th class="ph-c-range">Khoảng Ngày</th>
              <th>Sản Phẩm &amp; Số Lượng</th>
              <th class="ph-c-num">Tổng (tấm)</th>
              <th class="ph-c-prog">Đã Ép / Kế Hoạch</th>
              <th class="ph-c-num">Có Thể Ép</th>
              <th class="text-right ph-c-act">Thao Tác</th>
            </tr>
          </thead>
          <tbody id="plan-hist-body"></tbody>
        </table>
      </div>`;
    renderPlanHistBody();
    initLucide();
    const nextWrap = container.querySelector('.plan-hist-wrap');
    if (currentWrap && nextWrap) {
      nextWrap.scrollTop = scrollTop;
      nextWrap.scrollLeft = scrollLeft;
    }
  }






  // Tạo chuỗi tóm tắt loại nan cho một định mức (VD: "1200×20×12 ×16, 1200×20×8 ×8")
  function getRateNanSummary(rate) {
    if (!rate) return '';
    const parts = [];
    if (rate.nan1) parts.push(`${rate.nan1} ×${formatNanQty(rate.nan1Qty)}`);
    if (rate.nan2) parts.push(`${rate.nan2} ×${formatNanQty(rate.nan2Qty)}`);
    if (rate.nan3) parts.push(`${rate.nan3} ×${formatNanQty(rate.nan3Qty)}`);
    return parts.join(', ');
  }

// ---------------------------------------------------------------
  // Phân tách tồn kho & nhu cầu theo MỤC ĐÍCH (Ván / Bullig)
  // ---------------------------------------------------------------
  // Sản phẩm "Ván 1200x382x12" chỉ dùng loại nan có mục đích "Ván",
  // sản phẩm "Bullig 304x14x7" chỉ dùng thanh nan mục đích "Bullig".
  // Mỗi lô nan mang trường useFor ('Ván' | 'Bullig') để phân biệt → trước
  // đây phần tính toán gộp chung theo kích thước, gây trộn tồn Ván và Bullig.
  // Khóa composite: <kach-thuoc>@<mục-đích>, VD: 1250×18×7@Ván.
  // (Không mục đích thì giữ nguyên khóa kích thước để tương thích dữ liệu cũ)

  // Suy mục đích từ tên sản phẩm / định mức (CHỈ còn dùng làm fallback cho dữ
  // liệu cũ chưa có ô "Sử Dụng Nan" — dữ liệu mới lấy trực tiếp từ nanUse).
  function getUseForFromName(name) {
    const s = String(name || '').toLowerCase();
    if (s.includes('bullig') || s.includes('bullgi')) return 'Bullig';
    if (s.includes('ván')) return 'Ván';
    return '';
  }

  // ─── SỬ DỤNG NAN (Ván/Bullig) + ĐVT (Tấm/Thanh) CỦA ĐỊNH MỨC ──────────────
  // Từ 01/10/2026 "Tên Sản Phẩm" chỉ còn KÍCH THƯỚC (VD 1200x382x12). Việc xác
  // định sản phẩm dùng nan Ván hay Bullig (điều kiện TRỪ SỐ THANH khi tính kế
  // hoạch) lấy từ ô "Sử Dụng Nan" thay vì cắt chữ trong tên sản phẩm.
  const RATE_NAN_USES = ['Ván', 'Bullig'];
  const RATE_UNITS = ['Tấm', 'Thanh'];

  // Sử Dụng Nan của định mức: ưu tiên trường nanUse, fallback suy từ tên cũ.
  function rateNanUse(rate) {
    if (!rate) return '';
    if (RATE_NAN_USES.includes(rate.nanUse)) return rate.nanUse;
    return getUseForFromName(rate.product);
  }

  // ĐVT của định mức: ưu tiên trường unit, fallback Bullig → Thanh, còn lại → Tấm.
  function rateUnit(rate) {
    if (!rate) return 'Tấm';
    if (RATE_UNITS.includes(rate.unit)) return rate.unit;
    return rateNanUse(rate) === 'Bullig' ? 'Thanh' : 'Tấm';
  }

  // Tên lõi = tên sản phẩm đã bỏ tiền tố Ván/Bullig/Thanh ở đầu — CHỈ bỏ khi
  // phần sau BẮT ĐẦU BẰNG KÍCH THƯỚC (số), tránh cắt oan tên thật (VD "Ván ép 9mm").
  function rateCoreProduct(rate) {
    const s = String((rate && rate.product) || '').trim();
    const m = s.match(/^(ván|bullig|bullgi|thanh)\s+(?=\d)/i);
    return m ? s.slice(m[0].length).trim() : s;
  }

  // Nhãn hiển thị của sản phẩm định mức (dùng cho biểu đồ Kế Hoạch vs Đã Ép):
  //   • Bullig → "Bullig <kích thước>" (LUÔN hiện Bullig ở cả 2 chế độ, kể cả Total)
  //   • còn lại → theo ĐVT: Tấm → "Ván …", Thanh → "Thanh …"
  function rateDisplayLabel(rate) {
    if (!rate) return 'Sản phẩm đã xóa';
    const core = rateCoreProduct(rate) || String(rate.product || '').trim();
    const prefix = rateNanUse(rate) === 'Bullig' ? 'Bullig' : (rateUnit(rate) === 'Thanh' ? 'Thanh' : 'Ván');
    if (new RegExp('^\\s*' + prefix + '\\b', 'i').test(core)) return core; // tên đã có tiền tố
    return core ? `${prefix} ${core}` : prefix;
  }

  // Chuẩn hoá định mức dữ liệu cũ: tách tiền tố khỏi product + điền nanUse/unit.
  function normalizeMaterialRate(rate) {
    if (!rate) return rate;
    const out = { ...rate };
    const use = rateNanUse(rate);
    if (RATE_NAN_USES.includes(use)) out.nanUse = use;
    if (RATE_UNITS.includes(rate.unit)) out.unit = rate.unit;
    else out.unit = use === 'Bullig' ? 'Thanh' : 'Tấm';
    const core = rateCoreProduct(rate);
    if (core) out.product = core;
    return out;
  }

  function useSuffix(useFor) { return useFor ? '@' + useFor : ''; }

  // Khóa composite (kích thước + mục đích)
  function dimUseKey(dimKey, useFor) { return dimKey + useSuffix(useFor); }

  // Danh sách hàng nan hiển thị trong bảng kế hoạch: mỗi (kích thước, mục đích) là 1 hàng
  function getNanDisplayRows() {
    const dims = getUniqueNanTypes();
    const byDim = {};
    const addPurpose = (dim, p) => { (byDim[dim] = byDim[dim] || new Set()).add(p); };

    state.batches.forEach(b => addPurpose(`${b.length}×${b.width}×${b.thickness}`, b.useFor || ''));
    state.materialRates.forEach(rate => {
      const p = rateNanUse(rate);
      [rate.nan1, rate.nan2, rate.nan3].forEach(nk => {
        if (!nk) return;
        addPurpose(String(nk).replace(/x/gi, '×'), p);
      });
    });

    const order = { 'Ván': 0, 'Bullig': 1, '': 2 };
    const rows = [];
    dims.forEach(dim => {
      const set = byDim[dim.key] && byDim[dim.key].size ? Array.from(byDim[dim.key]) : [''];
      set.sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
      set.forEach(p => {
        rows.push({
          dimKey: dim.key, ucKey: dimUseKey(dim.key, p), useFor: p,
          label: p ? `${dim.label} (${p})` : dim.label,
          length: dim.length, width: dim.width, thickness: dim.thickness
        });
      });
    });
    return rows;
  }

  // Đọc số Dự kiến của một hàng (composite) từ dữ liệu đã lưu; fallback dữ liệu cũ theo kích thước
  function getForecastVal(yearNum, weekKey, row) {
    const fc = state.planningForecast[yearNum]?.[weekKey];
    if (!fc) return 0;
    if (fc[row.ucKey] !== undefined) return fc[row.ucKey] || 0;
    if (row.useFor === '' && fc[row.dimKey] !== undefined) return fc[row.dimKey] || 0;
    return 0;
  }

  // Render bảng kế hoạch tổng hợp theo tuần (BẢNG KẾ HOẠCH MỚI)
  // Trục X: Tuần 1..52, mỗi tuần gồm 4 khối chính: Tổng tồn, Dự kiến, Cần, Đáp ứng;
  //         trong mỗi khối là 2 cột con theo mục đích: Ván | Bullig
  // Trục Y: Loại nan + Keo + Phụ gia
  // ─── Trợ giúp hiển thị gọn trên điện thoại ──────────────────────
  // Desktop: số đầy đủ kiểu vi-VN. Phone (<768px): rút gọn để vừa 8 cột/tuần;
  // giá trị đầy đủ luôn nằm trong thuộc tính title của ô.
  function isPhoneLayout() {
    try { return window.matchMedia && window.matchMedia('(max-width: 768px)').matches; }
    catch (e) { return false; }
  }
  function fmtShortVal(v) {
    if (v == null || isNaN(v)) return '';
    if (!isPhoneLayout()) return v.toLocaleString('vi-VN');
    const a = Math.abs(v);
    if (a >= 1000000) return (v / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + 'M';
    if (a >= 10000) return (v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'k';
    return v.toLocaleString('vi-VN'); // <=9.999 giữ nguyên cho chính xác
  }

  // Pre-compute dữ liệu từng tuần của BẢNG KẾ HOẠCH TỔNG HỢP (dùng cho body + footer).
  // Trả về: weekData[week] = { nan: { ucKey: { ton, dk, can } }, glue, additive,
  //          glueTon, additiveTon, glueInput, additiveInput }
  // TỒNG TỒN THEO TUẦN — NEO VÀO TỒN THỰC (không còn cộng dồn nhập kho thuần):
  //   TUẦN HIỆN TẠI = Σ số thanh thực có ở Sấy 1 + Sấy 2 + Kho − phần ĐÃ BÀO TINH
  //     (lô vẫn nằm ở Kho sau khi bào nên phải trừ phần đã bào — xem getNanStockEvents)
  //   TUẦN ĐÃ QUA = suy NGƯỢC từ tuần sau: Tồn(W) = Tồn(W+1) − Thêm mới(W+1) + Rời nhóm(W+1)
  //   TUẦN TƯƠNG LAI = nối tiếp tồn thực: Tồn(W) = Tồn(W−1) − Cần(W−1) + Dự kiến(W)
  // (Dự kiến chỉ cộng cho tuần TƯƠNG LAI — quá khứ/hiện tại dùng số THỰC tế)
  // Tồn keo & phụ gia lũy kế (kế thừa qua các tuần) — vẫn trừ Cần kế hoạch:
  //   Tồn tuần (n) = Tồn tuần (n-1) - Cần tuần (n-1) + Nhập tay tuần (n)
  function computePlanningWeekData(yearNum) {
    const year = parseInt(yearNum);
    const purposeList = ['Ván', 'Bullig'];
    const nanTypes = getUniqueNanTypes();
    const rowByUc = {};
    getNanDisplayRows().forEach(r => { rowByUc[r.ucKey] = r; });
    const gridCells = [];
    nanTypes.forEach(dim => purposeList.forEach(p => {
      const ucKey = dimUseKey(dim.key, p);
      gridCells.push(rowByUc[ucKey] || { dimKey: dim.key, ucKey, useFor: p, label: dim.key, length: 0, width: 0, thickness: 0 });
    }));

    const weekNeeds = computePlanningWeekNeeds(year);
    // Dòng chảy tồn nguyên liệu: lô NHẬP nhóm Sấy 1/2/Kho · thanh RỜI nhóm khi bào tinh
    const stockEvents = getNanStockEvents();
    const todayISO = new Date().toISOString().slice(0, 10);
    const curYear = new Date().getFullYear();
    const curWeek = getCurrentISOWeeks();

    // ĐIỂM NEO = TỒN THỰC hiện tại (Σ dòng chảy đến hôm nay) — dùng cho tuần TƯƠNG LAI
    const carryByKey = {};
    const runByKey = {};    // cộng dồn dòng chảy theo tuần (bắt đầu 0, chạy từ tuần 1)
    const evIdxByKey = {};  // con trỏ duyệt dòng chảy
    const prevTonByKey = {};// tồn tuần liền trước (ghi vào sổ theo dõi)
    gridCells.forEach(c => {
      let s = 0;
      (stockEvents[c.ucKey] || []).forEach(e => { if (e.date <= todayISO) s += e.delta; });
      carryByKey[c.ucKey] = Math.max(0, s);
      runByKey[c.ucKey] = 0;
      evIdxByKey[c.ucKey] = 0;
      prevTonByKey[c.ucKey] = 0;
    });
    const weekData = {}; // week -> { nan: { key: { ton, dk, can } }, glue, additive }
    // Sổ theo dõi từng ô tồn (tra cứu "số này từ đâu ra"): ledger[ucKey][week-1] =
    // { week, carryIn (lũy kế đầu tuần), import (nhập thực tế), dk (dự kiến),
    //   deduct + deductLabel (trượt: xuất kho phiếu đã duyệt / cần kế hoạch), ton (hiển thị) }
    // → dùng cho tooltip biểu thức & hộp thoại chi tiết khi bấm vào ô TỔNG TỒN.
    const ledger = {};
    gridCells.forEach(c => { ledger[c.ucKey] = []; });

    let cumulativeGlueStock = 0;
    let cumulativeAdditiveStock = 0;

    for (let week = 1; week <= 52; week++) {
      const weekKey = String(week);
      const needs = weekNeeds[week] || { glue: 0, additive: 0 };
      weekData[week] = { nan: {}, glue: needs.glue, additive: needs.additive };

      // Lấy số tồn nhập tay cho tuần này (nếu có)
      const stockWeek = state.planningStock[year]?.[weekKey] || {};
      const glueInput = parseFloat(stockWeek.glue) || 0;
      const additiveInput = parseFloat(stockWeek.additive) || 0;

      // Tồn keo/phụ gia tuần hiện tại = tồn lũy kế + nhập tay tuần này
      const glueTon = cumulativeGlueStock + glueInput;
      const additiveTon = cumulativeAdditiveStock + additiveInput;
      weekData[week].glueTon = glueTon;
      weekData[week].additiveTon = additiveTon;
      weekData[week].glueInput = glueInput;
      weekData[week].additiveInput = additiveInput;

      // Trừ lượng "Cần" của tuần hiện tại để tính tồn cho tuần tiếp theo
      cumulativeGlueStock = glueTon - needs.glue;
      cumulativeAdditiveStock = additiveTon - needs.additive;

      const weekIsPast = isPlanningWeekPast(year, week);
      // Tuần HIỆN TẠI (năm hiện tại) → tồn = TỒN THỰC hiện tại (Sấy 1 + Sấy 2 + Kho − đã bào)
      const weekIsCurrent = !weekIsPast && year === curYear && week === curWeek;
      const useActual = weekIsPast || weekIsCurrent;
      // Mốc chặn của tuần = hết tuần ISO, nhưng KHÔNG vượt quá hôm nay
      const weekEndISO = isoWeekEndISO(year, week);
      const capISO = weekEndISO > todayISO ? todayISO : weekEndISO;
      const winStartISO = isoShiftDays(weekEndISO, -7); // mốc đầu tuần (ngày sau khi tuần trước kết thúc)
      gridCells.forEach(c => {
        const key = c.ucKey;
        const evs = stockEvents[key] || [];
        // Cộng dồn dòng chảy tới mốc chặn của tuần (mỗi sự kiện chỉ cộng 1 lần)
        while (evIdxByKey[key] < evs.length && evs[evIdxByKey[key]].date <= capISO) {
          runByKey[key] += evs[evIdxByKey[key]].delta;
          evIdxByKey[key]++;
        }
        const dkVal = getForecastVal(year, weekKey, c);
        const cellNeeds = needs[key] || 0;
        // Dòng vào/ra RIÊNG của tuần này (hiện trong sổ theo dõi)
        let flowIn = 0, flowOut = 0;
        evs.forEach(e => {
          if (e.date <= winStartISO || e.date > weekEndISO) return;
          if (e.delta > 0) flowIn += e.delta; else flowOut += -e.delta;
        });
        let tonVal;
        if (useActual) {
          // TỒN THỰC cuối tuần (tuần hiện tại = tồn thực NGAY LÚC NÀY)
          tonVal = Math.max(0, runByKey[key]);
        } else {
          // Tuần TƯƠNG LAI: nối tiếp tồn thực + dòng nhập của tuần + Dự kiến (giả định)
          tonVal = carryByKey[key] + flowIn + dkVal;
        }
        weekData[week].nan[key] = { ton: tonVal, dk: dkVal, can: cellNeeds };
        // Tiêu hao chuẩn bị cho tuần sau:
        //  - Tuần hiện tại: phần KẾ HOẠCH CHƯA thực hiện (phần đã xuất kho đã trừ trong tồn thực)
        //  - Tuần đã qua: số thanh ĐÃ XUẤT KHO (phiếu đã duyệt) rời nhóm trong tuần đó
        //  - Tuần tương lai: số thanh THEO KẾ HOẠCH (Cần)
        let deduction, deductLabel;
        if (weekIsCurrent) {
          deduction = Math.max(0, cellNeeds - flowOut); deductLabel = 'cần còn lại (kế hoạch)';
        } else if (useActual) {
          deduction = flowOut; deductLabel = 'xuất kho (phiếu đã duyệt)';
        } else {
          deduction = cellNeeds; deductLabel = 'cần (kế hoạch)';
        }
        carryByKey[key] = tonVal - deduction;
        // Ghi sổ theo dõi cho ô này
        ledger[key].push({
          week,
          mode: useActual ? 'actual' : 'plan',
          carryIn: prevTonByKey[key],
          import: flowIn,
          dk: dkVal,
          deduct: deduction,
          deductLabel,
          ton: tonVal
        });
        prevTonByKey[key] = tonVal;
      });
    }
    weekData.ledger = ledger; // đính kèm sổ theo dõi (không trùng khóa tuần 1..52)
    return weekData;
  }

  // Dòng biểu thức tính tồn của 1 tuần trong sổ theo dõi (tooltip + hộp thoại chi tiết):
  //  • Tuần ĐÃ QUA / HIỆN TẠI (mode 'actual') — tồn suy NGƯỢC từ tuần SAU:
  //      Tồn(W) = Tồn(W+1) − Thêm mới(W+1) + Rời nhóm(W+1)
  //    riêng TUẦN HIỆN TẠI = tồn THỰC NGAY LÚC NÀY (Sấy 1 + Sấy 2 + Kho − phần đã bào).
  //  • Tuần TƯƠNG LAI (mode 'plan'): Tồn(W) = Tồn(W−1) − Cần(W−1) + Nhập(W) + Dự kiến(W)
  function buildTonExpression(entry, prevEntry, nextEntry) {
    const f = (v) => (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('vi-VN');
    if (entry.mode === 'actual') {
      if (nextEntry && nextEntry.mode === 'actual') {
        let s = `${f(entry.ton)} = ${f(nextEntry.ton)} tồn tuần ${nextEntry.week}`;
        if (nextEntry.import) s += ` − ${f(nextEntry.import)} thêm mới tuần ${nextEntry.week}`;
        if (nextEntry.deduct) s += ` + ${f(nextEntry.deduct)} ${nextEntry.deductLabel} tuần ${nextEntry.week}`;
        return s;
      }
      return `${f(entry.ton)} = tổng tồn THỰC TẾ hiện tại (Sấy 1 + Sấy 2 + Kho − phần đã bào tinh)`;
    }
    const parts = [];
    if (prevEntry) {
      parts.push({ sign: '', text: `${f(prevEntry.ton)} tồn tuần ${prevEntry.week}` });
      if (prevEntry.deduct) parts.push({ sign: '−', text: `${f(prevEntry.deduct)} ${prevEntry.deductLabel} tuần ${prevEntry.week}` });
    }
    parts.push({ sign: prevEntry ? '+' : '', text: `${f(entry.import)} nhập mới tuần ${entry.week}` });
    if (entry.dk) parts.push({ sign: '+', text: `${f(entry.dk)} dự kiến tuần ${entry.week}` });
    return `${f(entry.ton)} = ` + parts.map((p, i) => (i === 0 ? p.text : ` ${p.sign} ${p.text}`)).join('');
  }

  // Hộp thoại chi tiết một ô TỔNG TỒN: biểu thức tính + chuỗi tích lũy từng tuần
  // (yearNum, ucKey "kích thước@mục đích", week) — đọc từ data-trace trên ô bảng.
  function openMatrixTraceModal(yearNum, ucKey, week) {
    const modal = document.getElementById('modal-matrix-trace');
    if (!modal) return;
    const year = parseInt(yearNum);
    const w = Math.min(Math.max(parseInt(week) || 1, 1), 52);
    const weekData = computePlanningWeekData(year); // tính lại để luôn khớp dữ liệu mới nhất
    const rows = (weekData.ledger || {})[ucKey] || [];
    const entry = rows[w - 1];
    if (!entry) return;
    const prevEntry = w > 1 ? rows[w - 2] : null;
    const nextEntry = rows[w] || null;

    const rowInfo = getNanDisplayRows().find(r => r.ucKey === ucKey);
    const rowLabel = rowInfo ? rowInfo.label : ucKey;
    const f = (v) => (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('vi-VN');

    const titleEl = document.getElementById('matrix-trace-title');
    const exprEl = document.getElementById('matrix-trace-expression');
    const bodyEl = document.getElementById('matrix-trace-body');
    if (titleEl) titleEl.innerHTML = `<i data-lucide="calculator"></i> Chi Tiết: ${escapeHTML(rowLabel)} — Tuần ${w} · Năm ${year}`;
    if (exprEl) {
      const note = entry.mode === 'actual'
        ? ` <span style="color:var(--text-muted);">(tồn quá khứ SUY NGƯỢC từ tồn thực hiện tại; tuần hiện tại = tổng thanh thực có ở Sấy 1 + Sấy 2 + Kho − phần đã bào tinh)</span>`
        : ` <span style="color:var(--text-muted);">(tồn tuần ${prevEntry ? prevEntry.week : '—'} − ${prevEntry ? prevEntry.deductLabel : ''} + nhập/dự kiến tuần ${w})</span>`;
      exprEl.innerHTML = `<strong>${escapeHTML(buildTonExpression(entry, prevEntry, nextEntry))}</strong>` + note;
    }
    if (bodyEl) {
      bodyEl.innerHTML = rows.slice(0, w).map(r => `
        <tr${r.week === w ? ' style="background:rgba(124,58,237,0.08);"' : ''}>
          <td><strong>Tuần ${r.week}</strong>${r.week === w ? ' ←' : ''}</td>
          <td>${r.import ? f(r.import) : '—'}</td>
          <td>${r.dk ? f(r.dk) : '—'}</td>
          <td>${r.deduct ? `− ${f(r.deduct)} <small style="color:var(--text-muted);">(${escapeHTML(r.deductLabel)})</small>` : '—'}</td>
          <td><strong>${f(r.ton)}</strong></td>
        </tr>`).join('');
    }
    modal.classList.add('show');
    initLucide();
  }

  function closeMatrixTraceModal() {
    document.getElementById('modal-matrix-trace')?.classList.remove('show');
  }

  function renderPlanningMatrix() {
    const thead = document.getElementById('planning-matrix-head');
    const tbody = document.getElementById('planning-matrix-body');
    const tfoot = document.getElementById('planning-matrix-foot');
    if (!thead || !tbody || !tfoot) return;

    // Đảm bảo bộ lọc năm được đồng bộ
    populatePlanningYearFilter();
    const year = state.planningYearFilter;
    const yearNum = parseInt(year) || new Date().getFullYear();
    const nanTypes = getUniqueNanTypes();
    const nanRows = getNanDisplayRows(); // danh sách (kích thước nan, mục đích)

    // Bố cục / tuần: 4 KHỐI CHÍNH (Tổng tồn, Dự kiến, Cần, Đáp ứng); trong mỗi khối
    // là 2 cột con theo MỤC ĐÍCH: Ván | Bullig.
    const purposeList = ['Ván', 'Bullig'];
    const rowByUc = {};
    nanRows.forEach(r => { rowByUc[r.ucKey] = r; });
    const rowForCell = (dimKey, purpose) => {
      const ucKey = dimUseKey(dimKey, purpose);
      return rowByUc[ucKey] || { dimKey, ucKey, useFor: purpose, label: dimKey, length: 0, width: 0, thickness: 0 };
    };
    const gridCells = [];
    nanTypes.forEach(dim => purposeList.forEach(p => gridCells.push(rowForCell(dim.key, p))));
    // Mỗi hàng tương ứng 1 KÍCH THƯỚC nan; trong mỗi tuần hiển thị 2 cột dọc Ván | Bullig
    const gridDims = nanTypes;

    // ---------- HEADER (3 dòng: Tuần → Mục đích → 4 cột con) ----------
    const curWeek = getCurrentISOWeeks();
    // Dòng 1: nhãn tuần, mỗi tuần có 2 nhóm mục đích × 4 cột = 8 cột
    const groupHeader = `<th class="mat-week-col" rowspan="3">Loại Nan</th>` +
      Array.from({ length: 52 }, (_, i) => {
        const w = i + 1;
        const hasForecast = state.planningForecast[yearNum]?.[String(w)] && Object.keys(state.planningForecast[yearNum][String(w)]).length > 0;
        const warningIcon = hasForecast ? '<span style="color:#f59e0b; margin-left:4px;" title="Đã có số giả định"><i data-lucide="wand-2" style="width:10px;height:10px;"></i></span>' : '';
        const isCurrent = w === curWeek;
        return `<th id="mat-week-${w}" class="mat-type-col${isCurrent ? ' current-week' : ''}" colspan="8">${isCurrent ? '▼ ' : ''}Tuần ${w}${warningIcon}</th>`;
      }).join('');

    // Hàng 2: 4 KHỐI CHÍNH: TỔNG TỒN | DỰ KIẾN | CẦN | ĐÁP ỨNG (mỗi khối chứa 2 cột con Ván/Bullig).
    // Nút Giả Định + Xóa đặt trong khối DỰ KIẾN vì cả hai đều tác động lên số Dự kiến.
    // Nhãn có 2 lớp: .hl-full (desktop) / .hl-short (điện thoại) để co giãn theo màn hình.
    const metricHeader = Array.from({ length: 52 }, (_, i) => {
      const w = i + 1;
      const curCls = w === curWeek ? ' class="current-week"' : '';
      return `<th${curCls} colspan="2"><span style="font-size:0.68rem;font-weight:700;"><span class="hl-full">TỔNG TỒN</span><span class="hl-short">TỒN</span></span></th>` +
        `<th${curCls} colspan="2" style="padding:2px 3px;">
          <div style="display:flex; flex-direction:column; gap:2px; align-items:center;">
            <span style="font-size:0.68rem;font-weight:700;"><span class="hl-full">DỰ KIẾN</span><span class="hl-short">DK</span></span>
            <div style="display:flex; gap:3px;" data-perm="planning">
              <button class="btn btn-forecast-week" title="Giả định Dự kiến cho Tuần ${w}" onclick="app.forecastAssumeWeek(${w})" style="white-space:nowrap;">
                <i data-lucide="wand-2" style="width:10px;height:10px;"></i><span class="btn-lbl">Giả Định</span>
              </button>
              <button class="btn btn-forecast-clear-week" title="Xóa số giả định cho Tuần ${w}" onclick="app.forecastClearWeek(${w})" style="white-space:nowrap;">
                <i data-lucide="trash-2" style="width:10px;height:10px;"></i><span class="btn-lbl">Xóa</span>
              </button>
            </div>
          </div>
        </th>` +
        `<th${curCls} colspan="2"><span style="font-size:0.68rem;font-weight:700;"><span class="hl-full">CẦN</span><span class="hl-short">CN</span></span></th>` +
        `<th${curCls} colspan="2"><span style="font-size:0.68rem;font-weight:700;"><span class="hl-full">ĐÁP ỨNG</span><span class="hl-short">ĐA</span></span></th>`;
    }).join('');

    // Hàng 3: cột con Ván | Bullig lặp lại cho từng khối chính (điện thoại rút còn V/B)
    const subHeader = Array.from({ length: 52 }, (_, i) => {
      const w = i + 1;
      const curCls = w === curWeek ? ' class="current-week"' : '';
      const pair =
        `<th${curCls}><span style="font-size:0.65rem;font-weight:600;color:#4338ca;"><span class="hp-full">Ván</span><span class="hp-short">V</span></span></th>` +
        `<th${curCls}><span style="font-size:0.65rem;font-weight:600;color:#0f766e;"><span class="hp-full">Bullig</span><span class="hp-short">B</span></span></th>`;
      return pair.repeat(4);
    }).join('');

    thead.innerHTML = `<tr>${groupHeader}</tr><tr>${metricHeader}</tr><tr>${subHeader}</tr>`;

    // ---------- BODY ----------
    // Pre-compute dữ liệu từng tuần (tồn lũy kế, Dự kiến, Cần, keo, phụ gia) —
    // xem computePlanningWeekData() phía trên: tuần đã qua trượt tồn bằng SỐ THANH
    // ĐÃ ÉP THỰC TẾ (tab Ép Ván), tuần hiện tại trở đi trượt bằng số thanh KẾ HOẠCH (Cần).
    const weekData = computePlanningWeekData(yearNum);

    const rows = [];

    // Hàng cho từng KÍCH THƯỚC nan (Trục Y); mỗi tuần xuất 8 ô theo 4 khối chính,
    // mỗi khối 2 cột con Ván | Bullig: [Tồn][Dự kiến][Cần][Đáp ứng]
    gridDims.forEach((dim, dimIdx) => {
      let tr = `<tr>`;
      tr += `<td class="mat-week-cell">${escapeHTML(dim.label)}</td>`;

      for (let week = 1; week <= 52; week++) {
        const weekKey = String(week);
        // Chuẩn bị dữ liệu 2 mục đích trước để xuất theo đúng thứ tự cột (metric-major)
        const cellInfo = purposeList.map(purpose => {
          const c = rowForCell(dim.key, purpose);
          const data = weekData[week].nan[c.ucKey];
          // Đáp ứng: % so với nhu cầu
          let dapUngClass = 'mat-cell-dap-ung';
          let dapUngText = '—';
          if (data.can > 0) {
            const pct = Math.min(100, Math.round((data.ton / data.can) * 100));
            dapUngText = pct + '%';
            if (pct >= 100) dapUngClass += ' ok';
            else if (pct >= 50) dapUngClass += ' warn';
            else dapUngClass += ' danger';
          }
          return { purpose, ucKey: c.ucKey, data, dapUngClass, dapUngText };
        });

        // Khối TỔNG TỒN (Ván | Bullig) — tooltip kèm BIỂU THỨC TÍNH, bấm vào ô mở
        // hộp thoại chi tiết chuỗi tích lũy từng tuần (xem openMatrixTraceModal)
        cellInfo.forEach(ci => {
          const fullTon = ci.data.ton.toLocaleString('vi-VN');
          const led = weekData.ledger ? weekData.ledger[ci.ucKey] : null;
          const entry = led ? led[week - 1] : null;
          const prevEntry = (led && week > 1) ? led[week - 2] : null;
          const expr = entry ? buildTonExpression(entry, prevEntry, led ? led[week] : null) : '';
          const title = expr
            ? `TỔNG TỒN: ${fullTon} thanh\n${expr}\n— Bấm vào ô để xem chi tiết từng tuần —`
            : `TỔNG TỒN: ${fullTon} thanh`;
          tr += `<td class="mat-cell-ton" data-trace="${yearNum}|${ci.ucKey}|${week}" title="${escapeHTML(title)}">${fmtShortVal(ci.data.ton)}</td>`;
        });
        // Khối DỰ KIẾN (Ván | Bullig) - ô nhập tay
        cellInfo.forEach(ci => {
          const inputVal = ci.data.dk ? ci.data.dk : '';
          tr += `<td class="mat-input-cell plan-fc-cell"><input type="number" min="0" id="plan-fc-${yearNum}-${weekKey}-${dimIdx}-${ci.purpose}" value="${inputVal}" placeholder="0" title="Dự kiến tuần ${week}: ${escapeHTML(dim.label)} (${ci.purpose})"></td>`;
        });
        // Khối CẦN (Ván | Bullig)
        cellInfo.forEach(ci => {
          if (ci.data.can > 0) {
            const fullCan = ci.data.can.toLocaleString('vi-VN');
            tr += `<td title="${escapeHTML(fullCan)}">${fmtShortVal(ci.data.can)}</td>`;
          } else {
            tr += '<td>—</td>';
          }
        });
        // Khối ĐÁP ỨNG (Ván | Bullig)
        cellInfo.forEach(ci => {
          tr += `<td class="${ci.dapUngClass}">${ci.dapUngText}</td>`;
        });
      }

      tr += '</tr>';
      rows.push(tr);
    });

    // Hàng Keo (Trục Y) - có ô nhập tay số tồn, tồn kế thừa qua các tuần
    let keoRow = `<tr><td class="mat-week-cell">Keo (kg)</td>`;
    for (let week = 1; week <= 52; week++) {
      const weekKey = String(week);
      const data = weekData[week];
      const glueTon = data.glueTon;
      const glueInput = data.glueInput;
      const glueCan = data.glue;
      const inputVal = glueInput ? glueInput : '';
      keoRow += `<td colspan="2" class="mat-cell-ton">${glueTon > 0 ? glueTon.toFixed(2) : '—'}</td>`;
      keoRow += `<td colspan="2" class="mat-input-cell plan-stock-cell"><input type="number" min="0" step="0.01" id="plan-stock-glue-${yearNum}-${weekKey}" value="${inputVal}" placeholder="0" title="Nhập tay số tồn keo tuần ${week} (kg). Tồn kế thừa qua các tuần sau."></td>`;
      keoRow += `<td colspan="2" class="mat-cell-center">${glueCan > 0 ? glueCan.toFixed(2) : '—'}</td>`;
      keoRow += `<td colspan="2" class="mat-cell-dap-ung">${glueCan > 0 ? (glueTon >= glueCan ? 'Đủ' : 'Thiếu') : '—'}</td>`;
    }
    keoRow += '</tr>';
    rows.push(keoRow);

    // Hàng Phụ gia (Trục Y) - có ô nhập tay số tồn, tồn kế thừa qua các tuần
    let additiveRow = `<tr><td class="mat-week-cell">Phụ Gia (kg)</td>`;
    for (let week = 1; week <= 52; week++) {
      const weekKey = String(week);
      const data = weekData[week];
      const additiveTon = data.additiveTon;
      const additiveInput = data.additiveInput;
      const additiveCan = data.additive;
      const inputVal = additiveInput ? additiveInput : '';
      additiveRow += `<td colspan="2" class="mat-cell-ton">${additiveTon > 0 ? additiveTon.toFixed(2) : '—'}</td>`;
      additiveRow += `<td colspan="2" class="mat-input-cell plan-stock-cell"><input type="number" min="0" step="0.01" id="plan-stock-additive-${yearNum}-${weekKey}" value="${inputVal}" placeholder="0" title="Nhập tay số tồn phụ gia tuần ${week} (kg). Tồn kế thừa qua các tuần sau."></td>`;
      additiveRow += `<td colspan="2" class="mat-cell-center">${additiveCan > 0 ? additiveCan.toFixed(2) : '—'}</td>`;
      additiveRow += `<td colspan="2" class="mat-cell-dap-ung">${additiveCan > 0 ? (additiveTon >= additiveCan ? 'Đủ' : 'Thiếu') : '—'}</td>`;
    }
    additiveRow += '</tr>';
    rows.push(additiveRow);

    tbody.innerHTML = rows.join('');

    // ---------- FOOT: Tổng thể tích theo từng tuần (keo & phụ gia không tính) ----------
    let footRow = '<tr><td class="mat-week-cell">TỔNG THỂ TÍCH (m³)</td>';
    for (let week = 1; week <= 52; week++) {
      let tonVol = 0, dkVol = 0, canVol = 0;
      gridCells.forEach(c => {
        const unitVol = getUnitVolume(c);
        const data = weekData[week].nan[c.ucKey];
        tonVol += data.ton * unitVol;
        dkVol += data.dk * unitVol;
        canVol += data.can * unitVol;
      });
      footRow += `<td colspan="2">${tonVol.toFixed(2)}</td><td colspan="2">${dkVol.toFixed(2)}</td><td colspan="2">${canVol.toFixed(2)}</td><td colspan="2" class="mat-cell-dap-ung">•</td>`;
    }
    footRow += '</tr>';
    tfoot.innerHTML = footRow;

    // Danh sách kế hoạch sản phẩm theo năm
    renderPlanningListSection(yearNum);

    // Chỉ ĐẶT VỊ TRÍ NGAY VỀ TUẦN HIỆN TẠI khi vừa mở tab / reset trang —
    // GỌI TRỰC TIẾP, không requestAnimationFrame + không smooth → không còn
    // hiệu ứng trượt mỗi lần bật sang tab (hiển thị sẵn tuần hiện tại).
    // Khi chỉnh sửa trong tab (nhập Dự kiến, tồn keo/phụ gia, Giả định/Xóa tuần,
    // đổi năm...) sẽ KHÔNG tự động đặt lại để giữ nguyên vị trí cuộn của người dùng.
    if (state.planningPendingScroll) {
      state.planningPendingScroll = false;
      scrollMatrixToCurrentWeek();
    }

    initLucide();
  }

  // ĐẶT bảng Kế Hoạch Tổng Hợp vào TUẦN HIỆN TẠI — TỨC THỜI (không trượt):
  // mở tab là thấy sẵn cột tuần hiện tại, không còn hoạt ảnh cuộn mượt.
  // TRỪ thêm bề rộng cột "Loại Nan" DÍNH TRÁI (position:sticky left:0 — đo ĐỘNG:
  // 120px desktop / 88px điện thoại) vì trước đây chỉ trừ 24px nên 2 ô TỒN
  // Ván/Bullig đầu tuần nằm TRONG vùng cột dính → bị che số.
  function scrollMatrixToCurrentWeek() {
    try {
      const weekNum = Math.min(Math.max(getCurrentISOWeeks(), 1), 52);
      const th = document.getElementById('mat-week-' + weekNum);
      if (!th) return;
      // Vùng chứa có thanh cuộn ngang chính là .table-responsive bao quanh bảng
      const container = th.closest('.table-responsive');
      if (!container) return;
      const thRect = th.getBoundingClientRect();
      const cRect  = container.getBoundingClientRect();
      // Cột tên nan dính mép trái luôn phủ lên số tuần đang nhìn → chừa đúng bề rộng đó
      const sticky = container.querySelector('th.mat-week-col');
      const stickyW = sticky ? sticky.getBoundingClientRect().width : 120;
      // Vị trí thật của đầu tuần trong bảng (không phụ thuộc scrollLeft hiện tại)
      const thOffset = container.scrollLeft + (thRect.left - cRect.left);
      // Đặt đầu tuần ngay SAU cột dính + khe 8px → số TỒN nhìn thấy trọn
      const left = Math.max(0, thOffset - stickyW - 8);
      if (Math.abs(left - container.scrollLeft) < 1) return; // đã ở đúng vị trí
      container.scrollLeft = left; // gán trực tiếp = không bao giờ có hoạt ảnh trượt
    } catch (e) { console.warn('[Matrix] Lỗi đặt tuần hiện tại', e); }
  }

  // Chuyển đổi giá trị nhập vào thành số thập phân
  // Hỗ trợ: số nguyên (16), số thập phân (0.5), phân số (1/6)
  function parseFractionValue(value) {
    if (!value) return 0;
    const str = String(value).trim();
    if (!str) return 0;
    // Kiểm tra dạng phân số a/b
    const fracMatch = str.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (fracMatch) {
      const num = parseFloat(fracMatch[1]);
      const den = parseFloat(fracMatch[2]);
      if (den === 0) return 0;
      return num / den;
    }
    // Số thường
    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  }

  // Định dạng hiển thị số thanh (giữ nguyên phân số nếu nhập phân số)
  // SỬA LỖI: bản cũ làm tròn 6 số rồi so khớp CỨNG với khóa phân số →
  // 1/6 = 0.16666666666666666 làm tròn thành 0.166667 ≠ khóa → hiện "0.1667"
  // (tương tự 1/3, 2/3, 5/6). Nay so khớp CÓ DUNG SAI 1e-6 → luôn ra "1/6".
  function formatNanQty(value) {
    if (value === undefined || value === null || value === '') return '0';
    // Chuỗi phân số '1/6' (dữ liệu cũ / nhập tay) → tự chuyển, tránh parseFloat('1/6') = 1
    if (typeof value === 'string' && /^\s*\d+\s*\/\s*\d+\s*$/.test(value)) {
      const [n, d] = value.split('/').map(x => parseFloat(x));
      if (d) value = n / d;
    }
    const num = parseFloat(value);
    if (isNaN(num)) return String(value);
    // Nếu là số nguyên
    if (Number.isInteger(num)) return String(num);
    // Phân số đơn giản (1/8 1/6 1/5 1/4 1/3 1/2 2/3 3/4 5/6) — so khớp CÓ DUNG SAI
    const commonFractions = [
      [0.125, '1/8'],
      [1 / 6, '1/6'],
      [0.2, '1/5'],
      [0.25, '1/4'],
      [1 / 3, '1/3'],
      [0.5, '1/2'],
      [2 / 3, '2/3'],
      [0.75, '3/4'],
      [5 / 6, '5/6']
    ];
    for (const [val, txt] of commonFractions) {
      if (Math.abs(num - val) < 1e-6) return txt;
    }
    // Số thập phân khác
    return String(Math.round(num * 10000) / 10000);
  }

  // Lấy danh sách các loại nan duy nhất từ dữ liệu lô nan
  // Tự động thêm loại nan mới khi có trong lô nan (Sấy 1, Sấy 2, Kho, Bào Tinh)
  // hoặc khi được tham chiếu trong định mức nguyên vật liệu
  // Hỗ trợ cả ký tự phân cách "×" và "x" (VD: 1200x382x12 hoặc 1200×382×12)
  function getUniqueNanTypes() {
    const types = new Map();
    state.batches.forEach(b => {
      const key = `${b.length}×${b.width}×${b.thickness}`;
      if (!types.has(key)) {
        types.set(key, {
          key,
          length: b.length,
          width: b.width,
          thickness: b.thickness,
          label: `${b.length}×${b.width}×${b.thickness} mm`
        });
      }
    });
    // Tự động thêm các loại nan từ định mức (kể cả chưa có trong lô nan)
    state.materialRates.forEach(rate => {
      [rate.nan1, rate.nan2, rate.nan3].forEach(nanKey => {
        if (!nanKey) return;
        // Chuẩn hóa key: thay "x" bằng "×" để đồng nhất với key từ lô nan
        const normalizedKey = String(nanKey).replace(/x/gi, '×');
        if (types.has(normalizedKey)) return;
        const parts = normalizedKey.split('×').map(parseFloat);
        if (parts.length === 3 && parts.every(p => !isNaN(p))) {
          types.set(normalizedKey, {
            key: normalizedKey,
            length: parts[0],
            width: parts[1],
            thickness: parts[2],
            label: `${normalizedKey} mm`
          });
        }
      });
    });
    return Array.from(types.values()).sort((a, b) => {
      if (a.length !== b.length) return a.length - b.length;
      if (a.width !== b.width) return a.width - b.width;
      return a.thickness - b.thickness;
    });
  }

  // Tính tồn kho THANH NGUYÊN LIỆU theo từng tuần (thời gian thực) — bao gồm cả lô
  // đã chuyển Bào Tinh (tính tại tuần NHẬP lô, vì trước khi chuyển nó vẫn là tồn kho).
  // Lượng thanh RỜI kho nguyên liệu được trừ ở TUẦN GHI LƯỢT BÀO trên THẺ Bào Tinh —
  // xem getBaoTinhConvertedByWeek() + phép trượt trong computePlanningWeekData():
  // bào tinh là mốc thanh lỗi bị loại khỏi tồn, thanh đạt chuyển sang ép ván.
  // Nếu dữ liệu chỉ có tuần 33, 34 thì các tuần 1-32 sẽ có tồn = 0
  function getNanInventoryByWeek(year) {
    const inventoryByWeek = {}; // weekNum -> { nanKey: qty }
    const yearNum = parseInt(year);
    state.batches.forEach(b => {
      if (!b.date) return;
      const batchYear = parseInt(String(b.date).split('-')[0]);
      if (batchYear !== yearNum) return;
      const weekNum = getWeekNumber(b.week);
      if (!weekNum) return;
      const key = dimUseKey(`${b.length}×${b.width}×${b.thickness}`, b.useFor);
      if (!inventoryByWeek[weekNum]) inventoryByWeek[weekNum] = {};
      inventoryByWeek[weekNum][key] = (inventoryByWeek[weekNum][key] || 0) + (b.quantity || 0);
    });
    return inventoryByWeek;
  }

  // ─── NEO TỒN NGUYÊN LIỆU VÀO THỰC TẾ (thay cách cộng dồn nhập kho trước đây) ───
  // Tồn của MỘT TUẦN = số thanh thực có ở CUỐI tuần đó, suy từ TỒN THỰC hiện tại
  // (Σ quantity − phần đã bào của các lô đang ở Sấy 1 / Sấy 2 / Kho) bằng dòng chảy:
  //   + Lô NHẬP vào nhóm Sấy 1 / Sấy 2 / Kho (ngày vào nhóm)
  //   − Số thanh RỜI nhóm theo PHIẾU XUẤT KHO ĐÃ DUYỆT (state.khoNotes — thẻ "Kho Nan";
  //     bỏ qua purpose 'say2' vì lô đi Sấy 2 vẫn nằm trong nhóm)
  // LƯU Ý (từ 30/09/2026): số CHÍNH THỨC trừ tồn = phiếu xuất ĐÃ DUYỆT do Tổ trưởng
  // khai + Ban lãnh đạo duyệt; số hệ thống suy ra từ lượt bào tinh CHỈ dùng đối chiếu.
  const NAN_POOL_STAGES = ['say1', 'say2', 'kho'];

  // Ngày lô NHẬP (hoặc quay lại) nhóm Sấy 1 / Sấy 2 / Kho — mốc cuối cùng lô vào nhóm;
  // lô chưa từng rời nhóm thì lấy ngày tạo lô.
  function nanPoolEntryDate(b) {
    const hist = getBatchStageHistory(b).filter(h => h && h.date);
    if (!hist.length) return b.date || '';
    let i = hist.length - 1;
    while (i > 0 && NAN_POOL_STAGES.includes(hist[i].stage) && NAN_POOL_STAGES.includes(hist[i - 1].stage)) i--;
    return hist[i].date || b.date || '';
  }

  // Ngày CHỦ NHẬT kết thúc tuần ISO của (năm, tuần) — so sánh trực tiếp chuỗi 'YYYY-MM-DD'
  function isoWeekEndISO(year, week) {
    const y = parseInt(year), w = parseInt(week);
    const jan4 = new Date(Date.UTC(y, 0, 4));          // ngày 04/01 luôn thuộc tuần 1 ISO
    const dow = (jan4.getUTCDay() + 6) % 7;            // Thứ 2 = 0
    const mon = new Date(jan4);
    mon.setUTCDate(jan4.getUTCDate() - dow + (w - 1) * 7);
    mon.setUTCDate(mon.getUTCDate() + 6);              // Chủ nhật
    return mon.toISOString().slice(0, 10);
  }

  // Dịch ngày ISO đi `days` ngày (âm = lùi)
  function isoShiftDays(iso, days) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  // Dòng chảy tồn nguyên liệu theo khóa kế hoạch: { [ucKey]: [{ date, delta }] } (đã xếp ngày)
  function getNanStockEvents() {
    const eventsByKey = {};
    const pool = state.batches.filter(b => b && NAN_POOL_STAGES.includes(b.stage));
    const poolIds = new Set(pool.map(b => b.id));
    const keyOfBatch = (b) => dimUseKey(`${b.length}×${b.width}×${b.thickness}`, b.useFor || '');
    const push = (key, date, delta) => {
      if (!key || !date || !delta) return;
      (eventsByKey[key] = eventsByKey[key] || []).push({ date, delta });
    };
    // 1) Lô nhập vào nhóm Sấy 1 / Sấy 2 / Kho
    pool.forEach(b => push(keyOfBatch(b), nanPoolEntryDate(b), Number(b.quantity) || 0));
    // 2) Thanh RỜI nhóm theo PHIẾU XUẤT KHO ĐÃ DUYỆT (state.khoNotes — type 'xuat',
    //    status 'da_duyet' — SỐ CHÍNH THỨC trừ tồn, xem thẻ "Kho Nan" / js/utils.js):
    //    • purpose 'say2' KHÔNG trừ: lô đi Sấy 2 vẫn nằm trong nhóm Sấy 1/2/Kho;
    //    • purpose 'baotinh' / 'bullig' / 'khac' trừ theo NGÀY của phiếu;
    //    • phiếu GẮN LÔ → trừ đúng lô đó; phiếu khai TỔNG → phân bổ FIFO (lô vào
    //      kho LÂU NHẤT trừ trước — giống khoFifoAllocation của js/utils.js);
    //    • chặn không vượt sức chứa của lô (số lần nhập kho × quantity) như bản cũ.
    //    Số hệ thống SUY RA từ lượt bào tinh chỉ là cột ĐỐI CHIẾU — KHÔNG trừ tồn.
    const removals = {}; // batchId -> [{date, qty}]
    const poolQty = {};  // batchId -> sức chứa (số lần nhập kho × quantity)
    const usedById = {}; // batchId -> tổng đã trừ (tránh reduce lại mỗi phiếu)
    pool.forEach(b => { poolQty[b.id] = khoInCountOf(b) * (Number(b.quantity) || 0); });
    // Precompute 1 lần: ngày nhập kho đầu tiên + thứ tự FIFO (thay vì gọi
    // khoFirstInDateOf (quét lịch sử lô) lặp lại trong vòng lặp phiếu xuất).
    const firstInDateById = new Map();
    pool.forEach(b => firstInDateById.set(b.id, khoFirstInDateOf(b)));
    const fifo = pool.slice().sort((a, b) =>
      String(firstInDateById.get(a.id) || '').localeCompare(String(firstInDateById.get(b.id) || '')));
    const addRemoval = (id, date, qty) => {
      (removals[id] = removals[id] || []).push({ date, qty });
      usedById[id] = (usedById[id] || 0) + qty;
    };
    khoApprovedXuatNotes()
      .filter(n => khoNormPurpose(n.purpose) !== 'say2')
      .slice().sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')))
      .forEach(n => {
        // a) phần phiếu GẮN LÔ tường minh
        (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
          const id = String((l && l.batchId) || '');
          if (!id || !poolIds.has(id)) return;
          addRemoval(id, n.date, Number(l.qty) || 0);
        });
        const tagged = (Array.isArray(n.lots) ? n.lots : []).reduce((s, l) => s + (Number(l && l.qty) || 0), 0);
        // b) phần khai TỔNG → phân bổ FIFO
        let remain = (Number(n.qty) || 0) - tagged;
        for (const b of fifo) {
          if (remain <= 0) break;
          const used = usedById[b.id] || 0;
          const free = Math.max(0, (poolQty[b.id] || 0) - used);
          const take = Math.min(free, remain);
          if (take > 0) { addRemoval(b.id, n.date, take); remain -= take; }
        }
      });
    pool.forEach(b => {
      const list = (removals[b.id] || []).sort((x, y) => (x.date < y.date ? -1 : (x.date > y.date ? 1 : 0)));
      if (!list.length) return;
      let remain = poolQty[b.id] || 0;
      list.forEach(x => {
        const take = Math.min(x.qty, remain);
        if (take <= 0) return;
        remain -= take;
        push(keyOfBatch(b), x.date, -take);
      });
    });
    Object.keys(eventsByKey).forEach(k =>
      eventsByKey[k].sort((x, y) => (x.date < y.date ? -1 : (x.date > y.date ? 1 : 0))));
    return eventsByKey;
  }


  //   (điền sẵn "Ngày Vào Bào Tinh"). Logic KẾ HOẠCH không dùng nữa — số liệu
  //   kế hoạch đọc từ THẺ Bào Tinh (state.xuong2BaoTinhRecords), xem hàm dưới.
  //   ƯU TIÊN 1 — "Ngày Bào Tinh thực tế" (b.baoTinhDate).
  //   ƯU TIÊN 2 — mốc 'bao_tinh' CUỐI cùng trong stageHistory.
  //   Fallback — ngày/tuần của lô.
  function getBaoTinhConversion(b) {
    if (b.baoTinhDate) {
      const weekNum = getWeekNumber(getISOWeekString(b.baoTinhDate));
      if (weekNum) return { date: b.baoTinhDate, weekNum };
    }
    const history = getBatchStageHistory(b);
    const baoEntries = history.filter(h => h && h.stage === 'bao_tinh' && h.date);
    if (baoEntries.length) {
      const date = baoEntries[baoEntries.length - 1].date;
      return { date, weekNum: getWeekNumber(getISOWeekString(date)) };
    }
    return { date: b.date, weekNum: getWeekNumber(b.week) };
  }

  // ─── SỐ THANH ĐÃ CHUYỂN BÀO TINH THEO TUẦN — NGUỒN MỚI: THẺ BÀO TINH ───
  // Thay HOÀN TOÀN logic cũ (lô stage === 'bao_tinh' — cột Kanban "4. Bào Tinh"
  // đã XÓA). Chỉ tính lượt kind 'tinh' (lấy thanh từ lô ĐANG Ở KHO) — mốc lúc
  // thanh RỜI kho nguyên liệu, khớp phép trượt tồn của computePlanningWeekData:
  //   - Mỗi dòng nguồn (sources[]) khớp 1 lô → khóa theo CHÍNH lô đó
  //     (kích thước + mục đích useFor) — đồng bộ khóa bảng kế hoạch (dimUseKey).
  //   - Lượt 'ha_cap' (tái bào thanh lỗi) & 'bao_thanh' (tự nhập) KHÔNG đóng góp:
  //     thanh lỗi đã rời kho ở lượt đầu; thanh tự nhập không nằm trong tồn lô.
  //   - Nguồn mất lô (đã xóa) → bỏ qua (tồn lô cũng không còn trong tồn nguyên liệu).
  // Trả về { [weekNum]: { [ucKey]: số thanh } }.
  function getBaoTinhConvertedByWeek(year) {
    const convertedByWeek = {}; // weekNum -> { ucKey: qty }
    const yearNum = parseInt(year);
    const batchById = {};
    state.batches.forEach(b => { batchById[b.id] = b; });
    (Array.isArray(state.xuong2BaoTinhRecords) ? state.xuong2BaoTinhRecords : []).forEach(r => {
      if (!r || r.kind !== 'tinh') return;
      if (!r.date) return;
      if (parseInt(String(r.date).split('-')[0]) !== yearNum) return;
      const weekNum = getWeekNumber(getISOWeekString(r.date));
      if (!weekNum) return;
      (Array.isArray(r.sources) ? r.sources : []).forEach(s => {
        const b = s ? batchById[s.batchId] : null;
        const qty = s ? (Number(s.qty) || 0) : 0;
        if (!b || qty <= 0) return;
        const key = dimUseKey(`${b.length}×${b.width}×${b.thickness}`, b.useFor || '');
        if (!convertedByWeek[weekNum]) convertedByWeek[weekNum] = {};
        convertedByWeek[weekNum][key] = (convertedByWeek[weekNum][key] || 0) + qty;
      });
    });
    return convertedByWeek;
  }

  // Tồn Bào Tinh theo NĂM GHI LƯỢT — NGUỒN MỚI: THẺ BÀO TINH (xuong2BaoTinhRecords).
  // = tổng số thanh ĐƯA VÀO bào (inQty) của lượt kind 'tinh' trong năm — cùng đơn vị
  // với getBaoTinhConvertedByWeek, để bảng "Bào Tinh ↔ Đã Ép" ước tính thanh lỗi.
  function getBaoTinhStockByConversionYear() {
    const byYear = {}; // year -> qty
    (Array.isArray(state.xuong2BaoTinhRecords) ? state.xuong2BaoTinhRecords : []).forEach(r => {
      if (!r || r.kind !== 'tinh' || !r.date) return;
      const y = parseInt(String(r.date).split('-')[0]);
      if (isNaN(y)) return;
      byYear[y] = (byYear[y] || 0) + (Number(r.inQty) || 0);
    });
    return byYear;
  }

  // ─── Số thanh ĐÃ ÉP THỰC TẾ theo tuần (nguồn: các lượt ép trong tab Ép Ván) ──
  // Trả về { [weekNum]: { [ucKey]: số thanh đã dùng } } với ucKey là khóa composite
  // "kích thước@mục đích" đồng bộ với bảng kế hoạch (dimUseKey).
  // Ánh xạ từng dòng đầu vào (sticks[].nanKey) của lượt ép:
  //  - nanKey là KÍCH THƯỚC (VD: 1250×18×7) → khóa trực tiếp; mục đích suy từ sản
  //    phẩm của lượt ép (getUseForFromName).
  //  - nanKey là MÃ RIÊNG (VD: A1) → suy kích thước theo thứ tự:
  //      (1) định mức của sản phẩm lượt ép nếu chỉ khai báo ĐÚNG 1 loại nan;
  //      (2) các lô nan cùng loại (bambooType) nếu cùng duy nhất 1 kích thước.
  //    Không suy được → bỏ qua dòng này (không trừ tồn).
  function getActualPressedByWeek(yearNum) {
    const pressedByWeek = {}; // weekNum -> { ucKey: qty }
    const year = parseInt(yearNum);
    // Chuỗi kích thước chuẩn (thay x/* bằng ×, viết thường) — trả null nếu không phải kích thước
    const asDimKey = (k) => {
      const norm = String(k || '').trim().toLowerCase().replace(/[x*]/g, '×');
      const parts = norm.split('×').map(parseFloat);
      return (parts.length === 3 && parts.every(p => !isNaN(p) && p > 0)) ? norm : null;
    };
    // Suy khóa composite từ MÃ loại thanh qua các lô nan (bambooType trùng mã)
    const batchDimByCode = (code) => {
      const ucKeys = new Set();
      state.batches.forEach(b => {
        if (String(b.bambooType || '').trim().toLowerCase() !== code) return;
        const dim = asDimKey(`${b.length}×${b.width}×${b.thickness}`);
        if (dim) ucKeys.add(dimUseKey(dim, b.useFor || ''));
      });
      return ucKeys.size === 1 ? [...ucKeys][0] : null;
    };
    state.pressRecords.forEach(r => {
      const ry = r.year || getDateYear(r.date);
      if (ry !== year) return;
      const weekNum = pressRecordWeek(r);
      if (!weekNum) return;
      const rate = state.materialRates.find(rt => rt.id === r.productId) || null;
      const useForSpr = rate ? rateNanUse(rate) : '';
      // Định mức chỉ có 1 loại nan → mã riêng cũng quy về kích thước đó
      const rateDims = rate ? [rate.nan1, rate.nan2, rate.nan3].filter(Boolean).map(asDimKey).filter(Boolean) : [];
      const singleRateKey = rateDims.length === 1 ? dimUseKey(rateDims[0], useForSpr) : null;
      (r.sticks || []).forEach(s => {
        const qty = parseFloat(s.sticks) || 0;
        const rawKey = String(s.nanKey || '').trim();
        if (!qty || !rawKey) return;
        const dim = asDimKey(rawKey);
        const ucKey = dim
          ? dimUseKey(dim, useForSpr)
          : (singleRateKey || batchDimByCode(rawKey.toLowerCase()));
        if (!ucKey) return; // không suy được kích thước → bỏ qua
        if (!pressedByWeek[weekNum]) pressedByWeek[weekNum] = {};
        pressedByWeek[weekNum][ucKey] = (pressedByWeek[weekNum][ucKey] || 0) + qty;
      });
    });
    return pressedByWeek;
  }

  // Tuần (năm, tuần) đã qua chưa so với hiện tại — quyết định nguồn số liệu tiêu hao
  // khi trượt tồn sang tuần sau: tuần đã qua dùng số ĐÃ ÉP thực tế, còn lại dùng KẾ HOẠCH.
  function isPlanningWeekPast(yearNum, week) {
    const now = new Date();
    const y = parseInt(yearNum);
    if (y !== now.getFullYear()) return y < now.getFullYear();
    return parseInt(week) < getCurrentISOWeeks();
  }

  // Điền danh sách loại nan vào các select trong modal định mức
  function populateNanSelects() {
    const nanTypes = getUniqueNanTypes();
    const options = nanTypes.map(n => `<option value="${n.key}">${n.label}</option>`).join('');
    ['mat-rate-nan1', 'mat-rate-nan2', 'mat-rate-nan3'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = `<option value="">-- Chọn loại nan --</option>${options}`;
    });
  }

  // Điền danh sách sản phẩm (loại ván) vào modal kế hoạch dưới dạng thẻ trực quan
  function populatePlanningProductSelect() {
    const container = document.getElementById('plan-product-selector');
    const hiddenInput = document.getElementById('plan-item-product');
    if (!container || !hiddenInput) return;

    if (state.materialRates.length === 0) {
      container.innerHTML = `<div class="plan-product-empty">
        <i data-lucide="package-open" style="width:28px;height:28px;color:var(--text-muted);"></i>
        <p>Chưa có định mức sản phẩm. Vui lòng thêm định mức trước.</p>
      </div>`;
      initLucide();
      return;
    }

    container.innerHTML = state.materialRates.map(r => {
      const nan1Qty = formatNanQty(r.nan1Qty);
      const nan2Qty = r.nan2 ? formatNanQty(r.nan2Qty) : null;
      const nan3Qty = r.nan3 ? formatNanQty(r.nan3Qty) : null;

      const nanChips = [];
      if (r.nan1) nanChips.push(`<span class="plan-product-nan-chip"><i data-lucide="ruler" style="width:10px;height:10px;"></i> ${escapeHTML(r.nan1)} × ${nan1Qty}</span>`);
      if (r.nan2) nanChips.push(`<span class="plan-product-nan-chip"><i data-lucide="ruler" style="width:10px;height:10px;"></i> ${escapeHTML(r.nan2)} × ${nan2Qty}</span>`);
      if (r.nan3) nanChips.push(`<span class="plan-product-nan-chip"><i data-lucide="ruler" style="width:10px;height:10px;"></i> ${escapeHTML(r.nan3)} × ${nan3Qty}</span>`);

      return `<div class="plan-product-card" data-product-id="${escapeHTML(r.id)}" onclick="app.selectPlanningProduct('${escapeHTML(r.id)}')">
        <div class="plan-product-card-header">
          <span class="plan-product-name">${escapeHTML(r.product)}</span>
          <span class="plan-product-check"><i data-lucide="check-circle-2" style="width:16px;height:16px;"></i></span>
        </div>
        <div class="plan-product-nan-list">${nanChips.join('')}</div>
        <div class="plan-product-meta">
          <span class="plan-product-meta-item"><i data-lucide="droplets" style="width:10px;height:10px;"></i> Keo: ${r.glue} kg</span>
          <span class="plan-product-meta-item"><i data-lucide="flask-conical" style="width:10px;height:10px;"></i> Phụ gia: ${r.additive} kg</span>
          <span class="plan-product-meta-item"><i data-lucide="gauge" style="width:10px;height:10px;"></i> Hiệu suất: ${r.efficiency}%</span>
        </div>
      </div>`;
    }).join('');

    // Reset selection
    hiddenInput.value = '';
    initLucide();
  }

  // Chọn sản phẩm (loại ván) từ thẻ trực quan
  function selectPlanningProduct(productId) {
    const hiddenInput = document.getElementById('plan-item-product');
    if (!hiddenInput) return;
    hiddenInput.value = productId;
    // Cập nhật trạng thái active cho các thẻ
    document.querySelectorAll('.plan-product-card').forEach(card => {
      const isActive = card.dataset.productId === productId;
      card.classList.toggle('active', isActive);
    });
  }

  // Lấy số tuần ISO hiện tại của năm hiện tại (VD: Tuần 34)
  function getCurrentISOWeeks() {
    const now = new Date();
    // Tính tuần ISO cho ngày hiện tại
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 4 - (d.getDay() || 7));
    const yearStart = new Date(d.getFullYear(), 0, 1);
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  // Điền danh sách năm và tuần vào modal thêm kế hoạch
  // Gợi ý mặc định: Năm hiện tại, Tuần hiện tại (thời điểm hiện tại)
  function populatePlanningItemYearWeekDefaults() {
    // Năm
    const yearSelect = document.getElementById('plan-item-year');
    if (yearSelect) {
      const years = getAvailablePlanningYears();
      const currentYear = new Date().getFullYear();
      if (!years.includes(currentYear)) years.push(currentYear);
      years.sort((a, b) => a - b);
      // Ưu tiên năm hiện tại lên đầu nếu có, nếu không chọn năm gần nhất
      const defaultYear = currentYear;
      yearSelect.innerHTML = '<option value="">-- Chọn năm --</option>' +
        years.map(y => `<option value="${y}" ${y === defaultYear ? 'selected' : ''}>Năm ${y}</option>`).join('');
    }

    // Tuần
    const weekSelect = document.getElementById('plan-item-week');
    if (weekSelect) {
      const currentWeek = getCurrentISOWeeks();
      weekSelect.innerHTML = '<option value="">-- Chọn tuần --</option>' +
        Array.from({ length: 52 }, (_, i) => i + 1)
          .map(w => `<option value="${w}" ${w === currentWeek ? 'selected' : ''}>Tuần ${w}</option>`)
          .join('');
    }
  }

  // Render toàn bộ view Kế Hoạch Sản Xuất
  function renderPlanningView() {
    restoreRateTableCollapse();
    renderMaterialRatesTable();
    populatePlanningProductSelect();
    populatePlanningYearFilter();
    renderPlanningMatrix();
    initLucide();
  }

  // Render bảng định mức
  function renderMaterialRatesTable() {
    const tbody = document.getElementById('material-rate-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (state.materialRates.length === 0) {
      tbody.innerHTML = `<tr><td colspan="13" class="text-center" style="padding:30px;color:var(--text-muted);">
        <i data-lucide="book-open" style="width:28px;height:28px;margin-bottom:8px;"></i>
        <p>Chưa có định mức nào. Hãy thêm định mức nguyên vật liệu cho từng loại sản phẩm.</p></td></tr>`;
      return;
    }

    state.materialRates.forEach(rate => {
      const tr = document.createElement('tr');
      // Số lượng nan IN Ở DÒNG NHỎ trong ô "Loại Nan N" — KHÔNG còn cột "Số Lượng"
      // riêng nữa (bảng rút từ 16 → 13 cột, hết phình ngang).
      const nan1 = rate.nan1 ? `<div class="rate-nan-info"><strong>${escapeHTML(rate.nan1)}</strong><span class="rate-nan-qty">× ${formatNanQty(rate.nan1Qty)}</span></div>` : '<span class="text-muted">-</span>';
      const nan2 = rate.nan2 ? `<div class="rate-nan-info"><strong>${escapeHTML(rate.nan2)}</strong><span class="rate-nan-qty">× ${formatNanQty(rate.nan2Qty)}</span></div>` : '<span class="text-muted">-</span>';
      const nan3 = rate.nan3 ? `<div class="rate-nan-info"><strong>${escapeHTML(rate.nan3)}</strong><span class="rate-nan-qty">× ${formatNanQty(rate.nan3Qty)}</span></div>` : '<span class="text-muted">-</span>';
      // Sử Dụng Nan (điều kiện trừ số thanh khi tính kế hoạch) + ĐVT hiển thị
      const useTxt = rateNanUse(rate);
      const unitTxt = rateUnit(rate);
      const useCls = useTxt === 'Bullig' ? 'rate-use-bullig' : 'rate-use-van';

      tr.innerHTML = `
        <td><span class="rate-product-name">${escapeHTML(rate.product)}</span></td>
        <td>${useTxt ? `<span class="rate-use-tag ${useCls}">${escapeHTML(useTxt)}</span>` : '—'}</td>
        <td>${unitTxt ? `<span class="rate-unit-tag">${escapeHTML(unitTxt)}</span>` : '—'}</td>
        <td>${rate.productCode ? escapeHTML(rate.productCode) : '—'}</td>
        <td>${rate.fullName ? escapeHTML(rate.fullName) : '—'}</td>
        <td>${rate.pressType ? escapeHTML(rate.pressType) : '—'}</td>
        <td>${nan1}</td>
        <td>${nan2}</td>
        <td>${nan3}</td>
        <td>${rate.glue} kg</td>
        <td>${rate.additive} kg</td>
        <td>${rate.efficiency}%</td>
        <td class="text-right">
          <div style="display:flex;justify-content:flex-end;gap:4px;" data-perm="planning" data-admin-only>
            <button class="btn btn-outline btn-icon btn-sm" onclick="app.editMaterialRate('${rate.id}')" title="Sửa định mức (CHỈ Quản Trị)"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" onclick="app.deleteMaterialRate('${rate.id}')" title="Xóa định mức (CHỈ Quản Trị)" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </td>`;
      tbody.appendChild(tr);
    });
    initLucide();
  }

  // ── Thu gọn / mở rộng bảng dữ liệu trong thẻ .planning-card ──
  // Áp dụng chung cho: 2 bảng định mức (Kế hoạch), nhật ký nhập nguyên liệu
  // (Nguyên liệu), bảng QC. Trạng thái lưu localStorage, nhớ từng thẻ.
  const RATE_COLLAPSE_KEY = 'bamboo_tracker_rate_collapse_v1';
  const COLLAPSE_CARDS = ['rate-main-card', 'material-table-card', 'material-plan-card', 'qc-export-card'];
  function saveRateCollapseState() {
    try {
      const data = {};
      COLLAPSE_CARDS.forEach((id) => {
        data[id] = document.getElementById(id)?.classList.contains('rate-table-collapsed') || false;
      });
      localStorage.setItem(RATE_COLLAPSE_KEY, JSON.stringify(data));
    } catch (e) {}
  }
  function toggleRateTableCollapse(cardId) {
    const card = document.getElementById(cardId);
    if (!card) return;
    card.classList.toggle('rate-table-collapsed');
    saveRateCollapseState();
    initLucide();
  }
  function restoreRateTableCollapse() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(RATE_COLLAPSE_KEY)); } catch (e) {}
    if (!saved) return;
    COLLAPSE_CARDS.forEach((id) => {
      if (saved[id]) document.getElementById(id)?.classList.add('rate-table-collapsed');
    });
  }

  // Tính nhu cầu nguyên liệu cho một kế hoạch
  // "Cần" = số tấm ván x định mức / hiệu suất
  function calculatePlanningNeeds(planItem) {
    const rate = state.materialRates.find(r => r.id === planItem.productId);
    if (!rate) return null;
    const qty = planItem.qty || 0;
    const efficiency = (rate.efficiency || 70) / 100;

    // Chuẩn hóa key nan: thay "x" bằng "×" để khớp với key trong bảng kế hoạch
    const normalizeKey = (k) => k ? String(k).replace(/x/gi, '×') : null;

    // Nhu cầu nan: số nan cần cho 1 tấm x số tấm ván / hiệu suất
    // Hỗ trợ số thanh phân số (VD: 1/6 = 1 thanh làm được 6 sản phẩm)
    const nan1Rate = parseFractionValue(rate.nan1Qty);
    const nan2Rate = parseFractionValue(rate.nan2Qty);
    const nan3Rate = parseFractionValue(rate.nan3Qty);

    const needs = {
      useFor: rateNanUse(rate),
      nan1: rate.nan1 ? { key: normalizeKey(rate.nan1), qty: Math.ceil(nan1Rate * qty / efficiency) } : null,
      nan2: rate.nan2 ? { key: normalizeKey(rate.nan2), qty: Math.ceil(nan2Rate * qty / efficiency) } : null,
      nan3: rate.nan3 ? { key: normalizeKey(rate.nan3), qty: Math.ceil(nan3Rate * qty / efficiency) } : null,
      glue: (rate.glue || 0) * qty,
      additive: (rate.additive || 0) * qty
    };
    return needs;
  }

  // ═══════════════════════════════════════════════════════════
  // TÍNH SẢN LƯỢNG (NGƯỢC CỦA calculatePlanningNeeds)
  // ═══════════════════════════════════════════════════════════
  // "Sản lượng" = số lượng Ván Thành Phẩm TỐI ĐA có thể sản xuất từ
  // số ván thô (Ván Thô) hiện có trong kho, dựa trên công thức (BOM/định mức).
  //
  // Nguyên tắc: với mỗi loại ván thô i:
  //   SP_i = floor(available_i × efficiency / rate_i)
  // Sản lượng = min(SP_i) — giới hạn bởi nhân tố kém nhất (bottleneck).
  //
  // Đây là phép tính NGHỊCH ĐẢO của calculatePlanningNeeds:
  //   • calculatePlanningNeeds : qty (sản phẩm)  →  raw material cần (ván thô)
  //   • calculateMaxProduction : available (ván thô) →  max qty (sản phẩm có thể ép)
  //
  // Tham số:
  //  - rate      : materialRate (BOM) chứa nan1/nan2/nan3 + nan1Qty/nan2Qty/nan3Qty
  //  - inventory : { [dimUseKey]: quantity } — tồn kho ván thô
  // Trả về: { maxProduction, components[], bottleneck, efficiency, useFor } | null
  function calculateMaxProductionFromInventory(rate, inventory) {
    if (!rate || !inventory) return null;
    const efficiency   = (rate.efficiency || 70) / 100;
    const useForSpr    = rateNanUse(rate);
    const normalizeKey = (k) => k ? String(k).replace(/x/gi, '×') : null;

    const components = [];
    [['nan1', rate.nan1, rate.nan1Qty], ['nan2', rate.nan2, rate.nan2Qty], ['nan3', rate.nan3, rate.nan3Qty]]
      .forEach(([field, nanKey, nanQty]) => {
        if (!nanKey) return;
        const rateValue   = parseFractionValue(nanQty);
        if (!rateValue || rateValue <= 0) return;
        const normKey     = normalizeKey(nanKey);
        const invKey      = dimUseKey(normKey, useForSpr);
        const available   = Math.max(0, inventory[invKey] || 0);
        const maxProducts = Math.floor(available * efficiency / rateValue);
        components.push({ field, nanKey: normKey, available, rate: rateValue, maxProducts });
      });

    if (components.length === 0) return null;
    const maxProduction = Math.min(...components.map(c => c.maxProducts));
    const bottleneck = components.reduce((min, c) =>
      c.maxProducts < min.maxProducts ? c : min, components[0]);

    return { maxProduction, components, useFor: useForSpr, bottleneck, efficiency };
  }

  // Tổng hợp tồn kho THANH ĐẠT (đầu ra Bào Tinh) KHẢ DỤNG đến tuần upToWeek —
  // ĐỒNG BỘ với cột "Còn lại (lũy kế)" của bảng "Bào Tinh ↔ Đã Ép" (tab Ép Ván):
  //   Tồn thanh đạt tuần W = Σ ĐÃ BÀO TINH(1..W) + Σ Dự kiến(1..W)
  //                          − Σ ĐÃ ÉP thực tế(các tuần ĐÃ QUÁ KHỨ trước W)
  //                          − Σ Cần(các tuần từ HIỆN TẠI → W−1)
  //   (tuần W không tự trừ lượng tiêu hao của tuần W — đó chính là thứ cần đánh giá)
  // Tuần đã qua: đã có số liệu ÉP THỰC TẾ (tab Ép Ván) → trừ số đã ép.
  // Tuần hiện tại trở đi: chưa có số đã ép thực tế → trừ số thanh THEO KẾ HOẠCH (Cần).
  // upToWeek = null/0 → tính cho tuần 52 (toàn năm).
  function getCumulativeInventoryByWeek(yearNum, upToWeek) {
    const year = parseInt(yearNum);
    const convertedByWeek = getBaoTinhConvertedByWeek(year); // thanh đưa vào bào tinh theo THẺ Bào Tinh (tuần ghi)
    const weekNeeds = computePlanningWeekNeeds(year);
    const pressedByWeek = getActualPressedByWeek(year);
    const isNanKey = (k) => k !== 'glue' && k !== 'additive';

    // Gom toàn bộ khóa composite (kích thước@mục đích) từ 3 nguồn: đã bào tinh + Dự kiến + Cần
    const keys = new Set();
    Object.values(convertedByWeek).forEach(wk => Object.keys(wk).forEach(k => keys.add(k)));
    for (let w = 1; w <= 52; w++) {
      const fc = state.planningForecast[year]?.[String(w)] || {};
      Object.keys(fc).forEach(k => keys.add(k));
      const needs = weekNeeds[w] || {};
      Object.keys(needs).forEach(k => { if (isNanKey(k)) keys.add(k); });
    }

    const maxWeek = (upToWeek && upToWeek > 0) ? Math.min(Math.floor(upToWeek), 52) : 52;

    // Trượt tuần 1 → upToWeek:
    //   + Số thanh ĐÃ BÀO TINH tuần w (thanh đạt xuất hiện đúng tuần chuyển bào tinh)
    //   + Dự kiến tuần w (cộng dồn vì Dự kiến đã về là còn nằm trong lũy kế)
    //   − Số thanh ĐÃ ÉP thực tế của các tuần ĐÃ QUÁ KHỨ trước tuần đích
    //   − Số thanh THEO KẾ HOẠCH (Cần) của các tuần từ HIỆN TẠI trở đi trước tuần đích
    const cumulative = {};
    keys.forEach(k => { cumulative[k] = 0; });
    for (let w = 1; w <= maxWeek; w++) {
      const fc = state.planningForecast[year]?.[String(w)] || {};
      const conv = convertedByWeek[w] || {};
      keys.forEach(k => {
        cumulative[k] += (conv[k] || 0) + (parseFloat(fc[k]) || 0);
      });
      if (w < maxWeek) {
        const weekIsPast = isPlanningWeekPast(year, w);
        const needs = weekNeeds[w] || {};
        const pressed = pressedByWeek[w] || {};
        keys.forEach(k => {
          cumulative[k] -= weekIsPast ? (pressed[k] || 0) : (parseFloat(needs[k]) || 0);
        });
      }
    }
    return cumulative;
  }

  // Tồn thanh KHẢ DỤNG theo từng tuần cho phép tính "Có thể ép" — ĐỒNG BỘ 1:1
  // với cột "TỔNG TỒN" của Bảng Kế Hoạch Tổng Hợp (computePlanningWeekData):
  //   Tồn(W) = Σ Nhập thực tế(1..W) + Σ Dự kiến(1..W) − Σ trượt(1..W−1)
  //   (tuần đã qua trượt SỐ THANH ĐÃ BÀO TINH; tuần hiện tại trở đi trượt CẦN kế hoạch)
  // Trước đây "Có thể ép" chỉ tính từ tồn THANH ĐẠT (đầu ra bào tinh) khiến
  // nguyên liệu còn nằm ở Sấy/Kho (chưa chuyển Bào Tinh) bị coi là 0 dù kho còn
  // rất nhiều — biểu đồ Khả Năng Đáp Ứng báo "còn 0 thanh" sai thực tế.
  // Trả về: { [ucKey]: { [week]: tồn } }
  function getPlanningTonByWeek(yearNum) {
    const weekData = computePlanningWeekData(yearNum);
    const out = {};
    for (let w = 1; w <= 52; w++) {
      const nan = (weekData[w] && weekData[w].nan) || {};
      Object.keys(nan).forEach(k => {
        (out[k] = out[k] || {})[w] = nan[k].ton;
      });
    }
    return out;
  }

  // Lấy sản lượng tối đa có thể sản xuất của một sản phẩm (theo productId)
  // tại một tuần — suy từ ĐỊNH MỨC NAN trên TỒN THANH KHẢ DỤNG, ĐỒNG BỘ cột
  // "TỔNG TỒN" của Bảng Kế Hoạch (gồm cả thanh chưa chuyển Bào Tinh):
  //   Tồn khả dụng(W) = Tồn hiển thị của Bảng Kế Hoạch tại tuần W
  // weekNum = null → tính đến cuối năm (tuần 52).
  // tonPre (tùy chọn) = { [ucKey]: { [week]: tồn } } tính sẵn từ getPlanningTonByWeek
  // → truyền vào khi gọi NHIỀU sản phẩm liên tiếp để tránh tính lặp.
  function getMaxProductionForProduct(yearNum, productId, weekNum, tonPre) {
    const rate = state.materialRates.find(r => r.id === productId);
    if (!rate) return null;

    const targetWeek = (weekNum && weekNum > 0) ? Math.min(Math.floor(weekNum), 52) : 52;
    const tonByWeek = tonPre || getPlanningTonByWeek(yearNum);
    const inventory = {};
    Object.keys(tonByWeek).forEach(k => {
      const t = tonByWeek[k][targetWeek];
      inventory[k] = (t && t > 0) ? t : 0; // tồn âm (kế hoạch vượt tồn) coi như 0
    });
    const fromNan = calculateMaxProductionFromInventory(rate, inventory);
    return fromNan ? { ...fromNan, source: 'nan' } : fromNan;
  }

  // Tính sản lượng tối đa cho TẤT CẢ sản phẩm trong một năm/tuần
  // → { [productId]: { maxProduction, components[], bottleneck, ... } }
  function computeMaxProductionByProduct(yearNum, weekNum) {
    const result = {};
    const tonPre = getPlanningTonByWeek(yearNum); // tính tồn 1 lần cho mọi sản phẩm
    state.materialRates.forEach(rate => {
      const mp = getMaxProductionForProduct(yearNum, rate.id, weekNum, tonPre);
      if (mp) result[rate.id] = mp;
    });
    return result;
  }

  function openMaterialRateModal(rateId = null) {
    if (!requireRatePermission()) return; // CHỈ admin xem/sửa định mức nguyên vật liệu
    const modal = document.getElementById('modal-material-rate');
    const form = document.getElementById('material-rate-form');
    const titleEl = document.getElementById('material-rate-modal-title');
    if (!modal || !form) return;

    form.reset();
    populateNanSelects();

    if (rateId) {
      const rate = state.materialRates.find(r => r.id === rateId);
      if (!rate) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Sửa Định Mức: ${escapeHTML(rate.product)}`;
      document.getElementById('mat-rate-id').value = rate.id;
      document.getElementById('mat-rate-product').value = rate.product;
      document.getElementById('mat-rate-nan-use').value = rateNanUse(rate) || 'Ván';
      document.getElementById('mat-rate-unit').value = rateUnit(rate);
      document.getElementById('mat-rate-code').value = rate.productCode || '';
      document.getElementById('mat-rate-fullname').value = rate.fullName || '';
      document.getElementById('mat-rate-press-type').value = rate.pressType || '';
      document.getElementById('mat-rate-nan1').value = rate.nan1 || '';
      document.getElementById('mat-rate-nan1-qty').value = formatNanQty(rate.nan1Qty);
      document.getElementById('mat-rate-nan2').value = rate.nan2 || '';
      document.getElementById('mat-rate-nan2-qty').value = formatNanQty(rate.nan2Qty);
      document.getElementById('mat-rate-nan3').value = rate.nan3 || '';
      document.getElementById('mat-rate-nan3-qty').value = formatNanQty(rate.nan3Qty);
      document.getElementById('mat-rate-glue').value = rate.glue;
      document.getElementById('mat-rate-additive').value = rate.additive;
      document.getElementById('mat-rate-efficiency').value = rate.efficiency;
    } else {
      if (titleEl) titleEl.innerHTML = `<i data-lucide="book-open"></i> Thêm Định Mức Mới`;
      document.getElementById('mat-rate-id').value = '';
      document.getElementById('mat-rate-nan-use').value = 'Ván';
      document.getElementById('mat-rate-unit').value = 'Tấm';
      document.getElementById('mat-rate-efficiency').value = 70;
    }

    modal.classList.add('show');
    initLucide();
  }

  function closeMaterialRateModal() {
    document.getElementById('modal-material-rate')?.classList.remove('show');
  }

  function handleMaterialRateSubmit(e) {
    e.preventDefault();
    if (!requireRatePermission()) return; // CHỈ admin lưu định mức nguyên vật liệu
    const rateId = document.getElementById('mat-rate-id').value;
    // Bản gốc đang sửa (để GIỮ createdAt khi ghi updatedAt — xem rateData)
    const oldRate = rateId ? state.materialRates.find(r => r.id === rateId) : null;
    const product = document.getElementById('mat-rate-product').value.trim();
    const nanUseSel = document.getElementById('mat-rate-nan-use');
    const nanUse = nanUseSel && RATE_NAN_USES.includes(nanUseSel.value) ? nanUseSel.value : 'Ván';
    const unitSel = document.getElementById('mat-rate-unit');
    const unit = unitSel && RATE_UNITS.includes(unitSel.value) ? unitSel.value : 'Tấm';
    const productCode = document.getElementById('mat-rate-code').value.trim();
    const fullName = document.getElementById('mat-rate-fullname').value.trim();
    const pressType = document.getElementById('mat-rate-press-type').value.trim();
    const nan1 = document.getElementById('mat-rate-nan1').value;
    const nan1Qty = parseFractionValue(document.getElementById('mat-rate-nan1-qty').value);
    const nan2 = document.getElementById('mat-rate-nan2').value;
    const nan2Qty = parseFractionValue(document.getElementById('mat-rate-nan2-qty').value);
    const nan3 = document.getElementById('mat-rate-nan3').value;
    const nan3Qty = parseFractionValue(document.getElementById('mat-rate-nan3-qty').value);
    // Cho phép tối đa 3 số thập phân (khớp step="0.001" của form) — làm tròn chống lỗi số thực
    const glue = Math.round((parseFloat(document.getElementById('mat-rate-glue').value) || 0) * 1000) / 1000;
    const additive = Math.round((parseFloat(document.getElementById('mat-rate-additive').value) || 0) * 1000) / 1000;
    const efficiency = Math.round((parseFloat(document.getElementById('mat-rate-efficiency').value) || 70) * 1000) / 1000;

    if (!product) { showToast('Tên sản phẩm không được để trống!', 'error'); return; }
    if (!nan1 || nan1Qty <= 0) { showToast('Phải chọn ít nhất 1 loại nan và số lượng!', 'error'); return; }
    if (glue < 0 || additive < 0) { showToast('Keo và phụ gia không được âm!', 'error'); return; }
    if (efficiency < 1 || efficiency > 100) { showToast('Hiệu suất phải từ 1-100%!', 'error'); return; }

    const nowIso = new Date().toISOString();
    const rateData = {
      id: rateId || `rate-${Date.now()}`,
      product,
      // Sử Dụng Nan (Ván/Bullig) = điều kiện TRỪ SỐ THANH khi tính kế hoạch;
      // ĐVT (Tấm/Thanh) = đơn vị tính sản phẩm (nhãn biểu đồ Ván/Thanh).
      nanUse, unit,
      // Thông tin bổ sung (không bắt buộc) — Tên sản phẩm (kích thước) là khóa chính
      productCode: productCode || null,
      fullName: fullName || null,
      pressType: pressType || null,
      nan1, nan1Qty,
      nan2: nan2 || null, nan2Qty: nan2 ? nan2Qty : 0,
      nan3: nan3 || null, nan3Qty: nan3 ? nan3Qty : 0,
      glue, additive, efficiency,
      // SỬA định mức: GIỮ createdAt gốc + ghi updatedAt mới. Trước đây cả 2
      // trường đều bị ghi đè = "lúc nay" nên mốc không phân biệt được bản sửa
      // với bản gốc; giữ createdAt + đổi updatedAt mới là đúng nghĩa "bản sửa".
      createdAt: rateId ? (oldRate && oldRate.createdAt) || nowIso : nowIso,
      updatedAt: nowIso
    };

    if (rateId) {
      const idx = state.materialRates.findIndex(r => r.id === rateId);
      if (idx !== -1) state.materialRates[idx] = rateData;
      showToast('Đã cập nhật định mức thành công!', 'success');
    } else {
      state.materialRates.push(rateData);
      showToast('Đã thêm định mức mới thành công!', 'success');
    }

    saveMaterialRates();
    closeMaterialRateModal();
    renderPlanningView();
  }

  function deleteMaterialRate(rateId) {
    if (!requireRatePermission()) return;
    const rate = state.materialRates.find(r => r.id === rateId);
    if (!rate) return;
    if (confirm(`Bạn có chắc muốn xóa định mức "${rate.product}"?`)) {
      trackDeleted('materialRates', rateId);
      state.materialRates = state.materialRates.filter(r => r.id !== rateId);
      saveMaterialRates();
      renderPlanningView();
      showToast('Đã xóa định mức', 'info');
    }
  }

  // Mở modal thêm kế hoạch
  function openPlanningItemModal() {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-planning-item');
    if (!modal) return;
    if (state.materialRates.length === 0) {
      showToast('Vui lòng thêm định mức trước khi tạo kế hoạch!', 'error');
      return;
    }
    document.getElementById('planning-item-form').reset();
    populatePlanningProductSelect();
    // Mặc định: Năm hiện tại, Tuần hiện tại
    populatePlanningItemYearWeekDefaults();
    modal.classList.add('show');
    initLucide();
  }

  function closePlanningItemModal() {
    document.getElementById('modal-planning-item')?.classList.remove('show');
  }

  function handlePlanningItemSubmit(e) {
    e.preventDefault();
    const yearVal = document.getElementById('plan-item-year').value;
    const weekNum = document.getElementById('plan-item-week').value;
    const productId = document.getElementById('plan-item-product').value;
    const qty = parseInt(document.getElementById('plan-item-qty').value) || 0;

    if (!yearVal) { showToast('Năm sản xuất không được để trống!', 'error'); return; }
    if (!weekNum) { showToast('Tuần sản xuất không được để trống!', 'error'); return; }
    if (!productId) { showToast('Vui lòng chọn sản phẩm!', 'error'); return; }
    if (qty <= 0) { showToast('Số lượng phải lớn hơn 0!', 'error'); return; }

    const weekLabel = `Tuần ${weekNum}`;

    state.planningItems.push({
      id: createPlanningItemId(),
      week: weekLabel,
      year: parseInt(yearVal),
      productId,
      qty,
      createdAt: new Date().toISOString(),
      // BẮT BUỘC có updatedAt: không có mốc này thì khi đồng bộ recCompare()
      // hòa createdAt → quyết định bằng BĂM NỘI DUNG → bản trên mây có thể
      // "thắng" và số vừa nhập bị trả về số cũ (lỗi "kế hoạch tự hồi sinh").
      updatedAt: new Date().toISOString()
    });

    savePlanningItems();
    closePlanningItemModal();
    renderPlanningView();
    showToast('Đã thêm kế hoạch sản xuất!', 'success');
  }

  function deletePlanningItem(itemId) {
    if (!requireEditPermission()) return;
    const item = state.planningItems.find(p => p.id === itemId);
    if (!item) return;
    if (confirm('Bạn có chắc muốn xóa kế hoạch này?')) {
      trackDeleted('planningItems', itemId);
      state.planningItems = state.planningItems.filter(p => p.id !== itemId);
      savePlanningItems();
      renderPlanningView();
      showToast('Đã xóa kế hoạch', 'info');
    }
  }

  // Lấy các kế hoạch thuộc một tuần (theo năm) để nhân bản/sửa cả thẻ
  function getPlanningItemsOfWeek(weekNum, yearNum) {
    return state.planningItems.filter(p => {
      const py = p.year || getYearFromWeek(p.week);
      return py === parseInt(yearNum) && getWeekNumber(p.week) === parseInt(weekNum);
    });
  }

  // Điền năm & tuần cho modal nhân bản/sửa thẻ
  function populatePlanningEditYearWeek(year, weekNum) {
    const yearSelect = document.getElementById('plan-edit-year');
    if (yearSelect) {
      const years = getAvailablePlanningYears();
      const currentYear = new Date().getFullYear();
      if (!years.includes(currentYear)) years.push(currentYear);
      const selectedYear = parseInt(year);
      if (Number.isFinite(selectedYear) && !years.includes(selectedYear)) years.push(selectedYear);
      years.sort((a, b) => a - b);
      yearSelect.innerHTML = '<option value="">-- Chọn năm --</option>' +
        years.map(y => `<option value="${y}" ${String(y) === String(year) ? 'selected' : ''}>Năm ${y}</option>`).join('');
    }
    const weekSelect = document.getElementById('plan-edit-week');
    if (weekSelect) {
      weekSelect.innerHTML = '<option value="">-- Chọn tuần --</option>' +
        Array.from({ length: 52 }, (_, i) => i + 1)
          .map(w => `<option value="${w}" ${String(w) === String(weekNum) ? 'selected' : ''}>Tuần ${w}</option>`)
          .join('');
    }
  }

  // Xây danh sách sản phẩm + số lượng trong modal (mỗi hàng một sản phẩm)
  function buildPlanningEditItems(rows) {
    const container = document.getElementById('plan-edit-items');
    if (!container) return;
    container.innerHTML = rows.map((r, i) => `
      <div class="plan-edit-item-row">
        <span class="plan-edit-item-name">${escapeHTML(r.name)}</span>
        <label class="plan-edit-qty-label"><span>Số ván (tấm)</span>
          <input type="number" class="plan-edit-qty" data-index="${i}" min="1" step="1" value="${r.qty}">
        </label>
      </div>`).join('');
  }

  // Mở modal nhân bản / sửa thẻ kế hoạch
  function openPlanningEditModal(mode, itemIds, year, weekNum) {
    const modal = document.getElementById('modal-planning-edit');
    if (!modal) return;
    if (state.materialRates.length === 0) {
      showToast('Vui lòng thêm định mức trước khi thao tác với kế hoạch!', 'error');
      return;
    }
    document.getElementById('plan-edit-mode').value = mode;
    document.getElementById('plan-edit-id').value = itemIds.join(',');

    const items = state.planningItems.filter(p => itemIds.includes(p.id));
    const rows = items.map(p => {
      const rate = state.materialRates.find(r => r.id === p.productId);
      return { name: rate ? rate.product : 'Sản phẩm đã xóa', qty: p.qty || 0 };
    });
    buildPlanningEditItems(rows);
    populatePlanningEditYearWeek(year, weekNum);

    const title = document.getElementById('plan-edit-title');
    const saveBtn = document.getElementById('btn-save-plan-edit');
    if (mode === 'dup') {
      title.innerHTML = '<i data-lucide="copy"></i> Nhân Bản Thẻ Kế Hoạch';
      saveBtn.innerHTML = '<i data-lucide="copy"></i> Nhân Bản';
    } else {
      title.innerHTML = '<i data-lucide="edit-3"></i> Sửa Thẻ Kế Hoạch';
      saveBtn.innerHTML = '<i data-lucide="check"></i> Lưu Thay Đổi';
    }
    modal.classList.add('show');
    initLucide();
  }

  // Nhân bản thẻ kế hoạch: tạo bản sao, mặc định chuyển sang tuần kế tiếp để nằm ngay cạnh thẻ gốc
  function duplicatePlanningGroup(weekNum, yearNum) {
    if (!requireEditPermission()) return;
    const items = getPlanningItemsOfWeek(weekNum, yearNum);
    if (items.length === 0) return;
    const currentWeek = parseInt(weekNum);
    const nextWeek = currentWeek >= 52 ? 1 : currentWeek + 1;
    const nextYear = currentWeek >= 52 ? parseInt(yearNum) + 1 : parseInt(yearNum);
    openPlanningEditModal('dup', items.map(p => p.id), nextYear, nextWeek);
  }

  // Sửa thẻ kế hoạch: đổi tên tuần & số lượng ván của cả nhóm
  function editPlanningGroup(weekNum, yearNum) {
    if (!requireEditPermission()) return;
    const items = getPlanningItemsOfWeek(weekNum, yearNum);
    if (items.length === 0) return;
    openPlanningEditModal('edit', items.map(p => p.id), yearNum, weekNum);
  }

  function closePlanningEditModal() {
    document.getElementById('modal-planning-edit')?.classList.remove('show');
  }

  function handlePlanningEditSubmit(e) {
    e.preventDefault();
    const mode = document.getElementById('plan-edit-mode').value;
    const yearVal = document.getElementById('plan-edit-year').value;
    const weekNum = document.getElementById('plan-edit-week').value;
    const ids = (document.getElementById('plan-edit-id').value || '').split(',').filter(Boolean);

    if (!yearVal) { showToast('Vui lòng chọn năm sản xuất!', 'error'); return; }
    if (!weekNum) { showToast('Vui lòng chọn tuần sản xuất!', 'error'); return; }

    const qtys = Array.from(document.querySelectorAll('#plan-edit-items .plan-edit-qty'))
      .map(inp => parseInt(inp.value) || 0);
    if (qtys.length === 0) { showToast('Không có sản phẩm nào trong thẻ!', 'error'); return; }
    if (qtys.some(q => q <= 0)) { showToast('Số lượng ván phải lớn hơn 0!', 'error'); return; }

    const weekLabel = `Tuần ${weekNum}`;
    const yearNum = parseInt(yearVal);
    const targetItems = state.planningItems.filter(p => ids.includes(p.id));
    if (targetItems.length !== ids.length) {
      showToast('Một hoặc nhiều kế hoạch nguồn không còn tồn tại. Vui lòng mở lại thao tác.', 'error');
      return;
    }

    if (mode === 'dup') {
      const nowIso = new Date().toISOString();
      targetItems.forEach((src, i) => {
        state.planningItems.push({
          id: createPlanningItemId(),
          week: weekLabel,
          year: yearNum,
          productId: src.productId,
          qty: qtys[i] !== undefined ? qtys[i] : (src.qty || 0),
          createdAt: nowIso,
          updatedAt: nowIso,
          duplicatedFrom: src.id
        });
      });
      showToast('Đã nhân bản thẻ kế hoạch!', 'success');
    } else {
      // SỬA thẻ: BẮT BUỘC ghi updatedAt mới — nếu chỉ đổi qty/giữ nguyên
      // createdAt thì recCompare() coi bản mây (cùng mốc) là "mới hơn/bằng"
      // và quyết định bằng băm nội dung ⇒ số vừa sửa bị trả về số cũ.
      const nowIso = new Date().toISOString();
      targetItems.forEach((item, i) => {
        item.week = weekLabel;
        item.year = yearNum;
        if (qtys[i] !== undefined) item.qty = qtys[i];
        item.updatedAt = nowIso;
      });
      showToast('Đã cập nhật thẻ kế hoạch!', 'success');
    }

    savePlanningItems();
    closePlanningEditModal();
    renderPlanningView();
  }

export {
  buildPlanningEditItems,
  buildTonExpression,
  calculateMaxProductionFromInventory,
  calculatePlanningNeeds,
  closeMaterialRateModal,
  closeMatrixTraceModal,
  closePlanningEditModal,
  closePlanningItemModal,
  computeMaxProductionByProduct,
  computePlanningWeekData,
  computePlanningWeekNeeds,
  deleteMaterialRate,
  deletePlanningItem,
  dimUseKey,
  duplicatePlanningGroup,
  editPlanningGroup,
  forecastAssumeWeek,
  forecastClearWeek,
  formatNanQty,
  getActualPressedByWeek,
  getAvailablePlanningYears,
  getBaoTinhConversion,
  getBaoTinhConvertedByWeek,
  getBaoTinhStockByConversionYear,
  getCumulativeInventoryByWeek,
  getPlanningTonByWeek,
  getCurrentISOWeeks,
  getMaxProductionForProduct,
  getForecastVal,
  getNanDisplayRows,
  getNanInventoryByWeek,
  getPlanningItemsOfWeek,
  getRateNanSummary,
  getSay1WeeklyQuantities,
  getUniqueNanTypes,
  getUnitVolume,
  getUseForFromName,
  getWeekNumber,
  getYearFromWeek,
  handleMaterialRateSubmit,
  handlePlanningEditSubmit,
  handlePlanningItemSubmit,
  loadMaterialRates,
  loadPlanningForecast,
  loadPlanningItems,
  loadPlanningStock,
  openMaterialRateModal,
  openMatrixTraceModal,
  openPlanningEditModal,
  openPlanningItemModal,
  parseFractionValue,
  planHistOnHideDone,
  planHistOnMonth,
  planHistOnQuarter,
  planHistOnRowClick,
  planHistOnSearch,
  planHistQuarterOf,
  planHistToggleWeek,
  planHistWeekHit,
  planWeekMonthOf,
  planWeekRangeISO,
  populateNanSelects,
  populatePlanningEditYearWeek,
  populatePlanningItemYearWeekDefaults,
  populatePlanningProductSelect,
  populatePlanningYearFilter,
  rateDisplayLabel,
  rateCoreProduct,
  rateNanUse,
  rateUnit,
  normalizeMaterialRate,
  renderMaterialRatesTable,
  renderPlanHistBody,
  renderPlanningListSection,
  renderPlanningMatrix,
  renderPlanningView,
  restoreRateTableCollapse,
  saveMaterialRates,
  savePlanningForecast,
  savePlanningItems,
  savePlanningStock,
  scrollMatrixToCurrentWeek,
  selectPlanningProduct,
  toggleRateTableCollapse,
  useSuffix
};
