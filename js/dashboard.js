// ═══════════════════════════════════════════════════════════
// js/dashboard.js — DASHBOARD TỔNG QUAN & HỆ BIỂU ĐỒ ĐA VÙNG
// ───────────────────────────────────────────────────────────
// Dashboard = màn hình mặc định, gồm:
//   1. Luồng công đoạn (Kanban)
//   2. Biểu đồ tĩnh "Kế Hoạch vs Đã Ép" (theo sản phẩm, đổi tấm ↔ m³)
//   3. VÙNG CƠ BẢN  : biểu đồ ai cũng xem được
//   4. VÙNG NÂNG CAO: chỉ Admin & Ban Quản Lý (hoặc người được cấp)
// Toàn bộ biểu đồ tùy chỉnh của các tab được TẬP TRUNG tại Dashboard.
// ═══════════════════════════════════════════════════════════
import { initLucide, requireEditPermission, requireTabEditPermission } from './cloud.js';
import { trackDeleted } from './tombstone.js';
import { computeChartData, getPaletteColors, saveCustomCharts } from './export-xlsx.js';
import { canEditTab, canViewAdvanced, getTabDef } from './permissions.js';
import { hrPressWorkersNamesOf, hrStripForMatch } from './hr.js';
import { MATERIAL_LOCATIONS, materialPlanWeekOptions, renderMaterialPlanChart } from './materials.js';
import { loadPvChartMode, renderPlanVsPressChart, renderPlanCapacityChart } from './press.js';
import { STAGES, state } from './state.js';
import { renderTraceCard } from './trace.js';
import { calculateVolume, escapeHTML, formatDateDDMMYY, khoFifoAllocation, khoLotRemainingOf, showToast } from './utils.js';
import { x2OngDatAvailable, x2PoolSnapshot, x2TicketTotals } from './x2-pool.js';

  const nanInventoryState = {
    unit: 'qty',
    filter: { useFor: [], dim: [], thickness: [], bambooType: [], stage: [] },
    openFilters: new Set(),
    selectedThickness: ''
  };

  // ─── TỶ LỆ NAN THÔ — CHỌN NAN THÔ XƯỞNG 2 (THEO THÁNG) ─────────
  const NAN_RATIO_THICKNESS = [7, 8, 9, 10, 11];
  const NAN_RATIO_EMPTY_TEXT = 'Không có dữ liệu tháng này';
  const NAN_RATIO_CENTER_PLUGIN = {
    id: 'nanRatioCenter',
    afterDraw(chart) {
      const cfg = chart.options?.plugins?.nanRatioCenter;
      if (!cfg) return;
      const area = chart.chartArea;
      if (!area) return;
      const cx = area.left + (area.right - area.left) / 2;
      const cy = area.top + (area.bottom - area.top) / 2;
      const ctx = chart.ctx;
      const total = (chart.data.datasets[0]?.data || []).reduce((sum, value) => sum + (Number(value) || 0), 0);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#334155';
      ctx.font = '900 13px "Inter", "Segoe UI", sans-serif';
      ctx.fillText(cfg.label || '', cx, cy - 9);
      ctx.fillStyle = '#0f766e';
      ctx.font = '900 15px "Inter", "Segoe UI", sans-serif';
      ctx.fillText(Math.round(total).toLocaleString('vi-VN'), cx, cy + 10);
      ctx.restore();
    }
  };

  function nanRatioNormalizeCls(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'a1') return 'A1';
    if (raw === 'b') return 'B';
    if (raw === 'a') return 'A';
    if (raw === 'reject' || raw === 'loại hẳn' || raw === 'loai han') return 'reject';
    return '';
  }

  function nanRatioClsLabel(cls) {
    return cls === 'reject' ? 'Loại hẳn' : cls;
  }

  function nanRatioValidRecord(record) {
    if (!record) return false;
    const date = String(record.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (year >= 0 && year < 100) parsed.setUTCFullYear(year, month - 1, day);
    if (parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day) return false;
    if (!nanRatioNormalizeCls(record.cls)) return false;
    const qty = Number(record.quantity);
    if (!(qty > 0)) return false;
    const dims = Array.isArray(record.dims) ? record.dims : [];
    return dims.length >= 3 &&
      dims.slice(0, 3).every(value => Number(value) > 0);
  }

  function nanRatioMonthOptions() {
    const months = new Set();
    (Array.isArray(state.xuong2ChonNanThoRecords) ? state.xuong2ChonNanThoRecords : [])
      .filter(nanRatioValidRecord)
      .forEach(record => months.add(String(record.date).slice(0, 7)));
    return [...months].sort((a, b) => b.localeCompare(a));
  }

  function ensureNanRatioMonth() {
    const months = nanRatioMonthOptions();
    if (!months.length) {
      state.nanRatioMonth = '';
      return '';
    }
    if (!months.includes(state.nanRatioMonth)) state.nanRatioMonth = months[0];
    return state.nanRatioMonth;
  }

  function nanRatioFilteredRecords(month) {
    return (Array.isArray(state.xuong2ChonNanThoRecords) ? state.xuong2ChonNanThoRecords : [])
      .filter(nanRatioValidRecord)
      .filter(record => String(record.date || '').slice(0, 7) === month);
  }

  function destroyNanRatioCharts() {
    if (state.nanRatioTypeChartInstance) {
      state.nanRatioTypeChartInstance.destroy();
      state.nanRatioTypeChartInstance = null;
    }
  }

  function ensureNanRatioClasses() {
    const valid = new Set(['A', 'A1', 'B']);
    const selected = Array.isArray(state.nanRatioClasses)
      ? state.nanRatioClasses
      : ['A', 'A1', 'B'];
    state.nanRatioClasses = [...new Set(selected
      .map(value => nanRatioNormalizeCls(value))
      .filter(value => valid.has(value)))];
    return state.nanRatioClasses;
  }

  function renderNanRatioLayout() {
    const box = document.getElementById('nan-inventory-card');
    if (!box) return false;
    const layout = box.querySelector('.nan-ratio-layout');
    if (!layout) return false;

    const month = ensureNanRatioMonth();
    if (!['total', 'thickness'].includes(state.nanRatioMode)) state.nanRatioMode = 'total';
    const selectedClasses = ensureNanRatioClasses();

    layout.innerHTML = `
      <article class="nan-ratio-panel nan-ratio-type-panel">
        <div class="nan-ratio-chart-box">
          <canvas id="nan-ratio-type-chart" role="img" aria-label="Biểu đồ tròn tỷ lệ loại nan"></canvas>
          <p class="nan-ratio-empty-state" id="nan-ratio-type-empty" hidden>${NAN_RATIO_EMPTY_TEXT}</p>
          <p class="nan-ratio-chart-summary" id="nan-ratio-type-summary"></p>
        </div>
      </article>
    `;

    destroyNanRatioCharts();
    const records = nanRatioFilteredRecords(month);
    let typeLabels = [];
    let typeData = [];
    if (state.nanRatioMode === 'thickness') {
      typeLabels = NAN_RATIO_THICKNESS.map(thickness => `${thickness}`);
      typeData = NAN_RATIO_THICKNESS.map(thickness =>
        records.reduce((sum, record) =>
          selectedClasses.includes(nanRatioNormalizeCls(record.cls)) &&
          Number(record.dims[2]) === thickness
            ? sum + (Number(record.quantity) || 0)
            : sum, 0)
      );
    } else {
      const map = new Map();
      records.forEach(record => {
        const cls = nanRatioNormalizeCls(record.cls);
        const label = nanRatioClsLabel(cls);
        map.set(label, (map.get(label) || 0) + (Number(record.quantity) || 0));
      });
      typeLabels = [...map.keys()];
      typeData = typeLabels.map(label => map.get(label));
    }

    const typeCanvas = layout.querySelector('#nan-ratio-type-chart');
    const typeEmpty = layout.querySelector('#nan-ratio-type-empty');
    const typeSummary = layout.querySelector('#nan-ratio-type-summary');
    const compactSummary = (labels, data) => {
      const total = data.reduce((sum, value) => sum + (Number(value) || 0), 0);
      return labels.length
        ? labels.map((label, index) => {
            const value = Number(data[index]) || 0;
            const percentage = total ? (value / total * 100) : 0;
            return `${label}: ${Math.round(value).toLocaleString('vi-VN')} thanh (${percentage.toFixed(1).replace('.0', '')}%)`;
          }).join('; ')
        : NAN_RATIO_EMPTY_TEXT;
    };
    if (typeCanvas) typeCanvas.setAttribute('aria-label', `Biểu đồ tròn tỷ lệ loại nan${month ? ` tháng ${month}` : ''}`);
    const chartUnavailable = !records.length ||
      typeof Chart === 'undefined' ||
      (state.nanRatioMode === 'thickness' && selectedClasses.length === 0) ||
      typeData.every(value => !(Number(value) > 0));
    if (chartUnavailable) {
      if (typeCanvas) {
        typeCanvas.hidden = true;
        typeCanvas.setAttribute('aria-hidden', 'true');
      }
      if (typeEmpty) {
        typeEmpty.hidden = false;
        typeEmpty.textContent = NAN_RATIO_EMPTY_TEXT;
      }
      if (typeSummary) typeSummary.textContent = NAN_RATIO_EMPTY_TEXT;
      return true;
    }
    if (typeCanvas) {
      typeCanvas.hidden = false;
      typeCanvas.removeAttribute('aria-hidden');
    }
    if (typeEmpty) typeEmpty.hidden = true;
    if (typeSummary) typeSummary.textContent = compactSummary(typeLabels, typeData);
    const doughnutOptions = (centerLabel) => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '58%',
      plugins: {
        legend: { position: 'bottom', labels: {
          boxWidth: 10,
          boxHeight: 10,
          padding: 8,
          font: { size: 11 },
          generateLabels(chart) {
            const data = chart.data.datasets[0]?.data || [];
            const dataset = chart.data.datasets[0] || {};
            const total = data.reduce((sum, value) => sum + (Number(value) || 0), 0);
            return (chart.data.labels || []).map((label, index) => {
              const value = Number(data[index]) || 0;
              const percentage = total ? (value / total * 100) : 0;
              const color = Array.isArray(dataset.backgroundColor)
                ? dataset.backgroundColor[index]
                : dataset.backgroundColor;
              return {
                text: `${label}: ${percentage.toFixed(1).replace('.0', '')}%`,
                fillStyle: color,
                strokeStyle: dataset.borderColor || color,
                lineWidth: dataset.borderWidth || 0,
                hidden: !chart.getDataVisibility(index),
                index
              };
            });
          }
        } },
        tooltip: { callbacks: {
          label: item => {
            const total = (item.dataset.data || []).reduce((sum, value) => sum + (Number(value) || 0), 0);
            const value = Number(item.raw) || 0;
            const percentage = total ? (value / total * 100) : 0;
            return `${item.label}: ${Math.round(value).toLocaleString('vi-VN')} thanh (${percentage.toFixed(1).replace('.0', '')}%)`;
          }
        } },
        nanRatioCenter: { label: centerLabel }
      }
    });
    const clsColors = { A: '#0f766e', A1: '#2563eb', B: '#d97706', 'Loại hẳn': '#dc2626' };
    const thicknessColors = ['#0ea5e9', '#14b8a6', '#22c55e', '#eab308', '#f97316'];

    if (typeCanvas) {
      state.nanRatioTypeChartInstance = new Chart(typeCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: typeLabels,
          datasets: [{
            data: typeData,
            backgroundColor: typeLabels.map(label => clsColors[label] || thicknessColors[typeLabels.indexOf(label) % thicknessColors.length]),
            borderColor: '#fff',
            borderWidth: 2
          }]
        },
        options: doughnutOptions('Loại nan'),
        plugins: [NAN_RATIO_CENTER_PLUGIN]
      });
    }
    return true;
  }

  function positionFloatFilter(key) {
    const trigger = document.querySelector(`[data-nan-chip-toggle="${key}"]`);
    const float = document.getElementById('nan-inv-filter-float');
    if (!trigger || !float) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = window.visualViewport?.height || document.documentElement.clientHeight || window.innerHeight;
    float.style.position = 'fixed';
    float.style.zIndex = '99999';
    float.style.width = `${Math.min(520, Math.max(0, viewportWidth - 24))}px`;
    float.style.maxWidth = 'calc(100vw - 24px)';
    const floatRect = float.getBoundingClientRect();
    const height = floatRect.height;
    const width = floatRect.width;
    let left = rect.left;
    left = Math.max(12, Math.min(left, viewportWidth - width - 12));
    const preferredTop = rect.bottom + 6;
    const maxTop = Math.max(12, viewportHeight - height - 12);
    const top = Math.max(12, Math.min(preferredTop, maxTop));
    float.style.left = `${left}px`;
    float.style.top = `${top}px`;
  }

  function repositionOpenNanFilter() {
    const openKey = [...nanInventoryState.openFilters][0];
    if (openKey) positionFloatFilter(openKey);
  }

  if (!document.documentElement.dataset.nanInventoryFloatFilterWired) {
    document.documentElement.dataset.nanInventoryFloatFilterWired = 'true';
    window.addEventListener('resize', repositionOpenNanFilter);
    window.addEventListener('scroll', repositionOpenNanFilter, true);
  }

  document.addEventListener('pointerdown', (event) => {
    const float = document.getElementById('nan-inv-filter-float');
    if (!nanInventoryState.openFilters.size || !float) return;
    if (event.target instanceof Element &&
      (float.contains(event.target) || event.target.closest('[data-nan-chip-toggle]'))) return;
    nanInventoryState.openFilters.clear();
    renderNanInventoryCard();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !nanInventoryState.openFilters.size) return;
    nanInventoryState.openFilters.clear();
    renderNanInventoryCard();
  });

  // ─── NHẬP DASHBOARD: LUỒNG + CÁC VÙNG BIỂU ĐỒ ────────────────
  function renderDashboardCharts() {
    renderDashboardSummary();
    renderNanInventoryCard();
    // Thẻ GỘP 2 biểu đồ: nạp chế độ đã nhớ theo máy TRƯỚC khi vẽ
    // (mỗi hàm render tự bỏ qua nếu không phải chế độ đang xem)
    loadPvChartMode();
    renderPlanVsPressChart();
    renderPlanCapacityChart();
    renderMaterialPlanChart();
    renderDashboardZones();
    // Thẻ TRUY XUẤT ĐẦU VÀO → ĐẦU RA nằm trong Vùng Nâng Cao — chỉ vẽ khi
    // người dùng có quyền xem vùng đó (tránh tính toán vô ích cho viewer).
    if (canViewAdvanced()) renderTraceCard();
  }

  // Tóm tắt đầu trang Tổng quan — chỉ đọc 4 nguồn dữ liệu vận hành chính,
  // không suy ra tuổi nan hoặc cảnh báo theo thời gian.
  function dashboardSummaryData() {
    const batches = Array.isArray(state.batches) ? state.batches : [];
    const planningItems = Array.isArray(state.planningItems) ? state.planningItems : [];
    const pressRecords = Array.isArray(state.pressRecords) ? state.pressRecords : [];
    const incidentReports = Array.isArray(state.x2IncidentReports) ? state.x2IncidentReports : [];

    const batchCount = batches.filter(Boolean).length;
    const batchQty = batches.reduce((sum, batch) => sum + (Number(batch && batch.quantity) || 0), 0);
    const planningQty = planningItems.reduce((sum, item) => sum + (Number(item && item.qty) || 0), 0);
    const planningCount = planningItems.filter(Boolean).length;
    const pressQty = pressRecords.reduce((sum, record) => sum + (Number(record && record.finishedQty) || 0), 0);
    const pressCount = pressRecords.filter(Boolean).length;
    const incidentCount = incidentReports.filter(Boolean).length;
    const incidentPending = incidentReports.filter(record => record && record.status === 'cho_duyet').length;

    return {
      batches: batchCount,
      batchQty,
      planningItems: planningCount,
      planningQty,
      pressRecords: pressCount,
      pressQty,
      incidents: incidentCount,
      incidentPending
    };
  }

  function renderDashboardSummary() {
    const box = document.getElementById('dashboard-summary');
    if (!box) return false;
    const data = dashboardSummaryData();
    const setValue = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(value);
    };

    setValue('dashboard-kpi-batches-value', data.batches.toLocaleString('vi-VN'));
    setValue('dashboard-kpi-batches-meta', `${data.batchQty.toLocaleString('vi-VN')} thanh`);
    setValue('dashboard-kpi-planning-value', data.planningQty.toLocaleString('vi-VN'));
    setValue('dashboard-kpi-planning-meta', `${data.planningItems.toLocaleString('vi-VN')} mục kế hoạch`);
    setValue('dashboard-kpi-press-value', data.pressQty.toLocaleString('vi-VN'));
    setValue('dashboard-kpi-press-meta', `${data.pressRecords.toLocaleString('vi-VN')} lượt ép`);
    setValue('dashboard-kpi-incidents-value', data.incidents.toLocaleString('vi-VN'));
    setValue('dashboard-kpi-incidents-meta', `${data.incidentPending.toLocaleString('vi-VN')} chờ duyệt`);
    try { initLucide(); } catch (e) { /* icon chưa sẵn sàng — số liệu vẫn hiện */ }
    return true;
  }

  // LUỒNG CÔNG ĐOẠN (Kanban pipeline) ĐÃ GỠ — hàng "Phân bổ khối lượng theo công
  // đoạn" nằm trong 3 thẻ KPI cuối tab Công Đoạn đã bị bỏ (số Bào Tinh tính từ lô
  // stage 'bao_tinh' dữ liệu cũ, mâu thuẫn với thẻ Bào Tinh của cấu trúc mới).
  function updateNanInventoryFilteredContent() {
    const batches = (Array.isArray(state.batches) ? state.batches : []).filter(b => b &&
      ['say1', 'say2', 'kho'].includes(String(b.stage || '').toLowerCase()));
    const alloc = khoFifoAllocation();
    const f = nanInventoryState.filter;
    const filtered = batches.filter(b => {
      if (f.useFor.length && !f.useFor.includes(String(b.useFor || ''))) return false;
      if (f.dim.length && !f.dim.includes(`${Number(b.length) || 0}×${Number(b.width) || 0}`)) return false;
      if (f.thickness.length && !f.thickness.includes(String(Number(b.thickness) || b.thickness || ''))) return false;
      if (f.bambooType.length && !f.bambooType.includes(String(b.bambooType || ''))) return false;
      if (f.stage.length && !f.stage.includes(String(b.stage || '').toLowerCase())) return false;
      return true;
    });
    const qtyOf = b => b.stage === 'kho' ? khoLotRemainingOf(b, alloc) : (Number(b.quantity) || 0);
    const volOf = b => calculateVolume(b.length, b.width, b.thickness, qtyOf(b));
    const valueOf = b => nanInventoryState.unit === 'vol' ? volOf(b) : qtyOf(b);
    const totalQty = filtered.reduce((sum, b) => sum + qtyOf(b), 0);
    const totalVol = filtered.reduce((sum, b) => sum + volOf(b), 0);
    const totalEl = document.getElementById('x2-kpi-total');
    const totalUnitEl = document.getElementById('x2-kpi-total-unit');
    if (totalEl) totalEl.textContent = nanInventoryState.unit === 'vol'
      ? totalVol.toFixed(4) : Math.round(totalQty).toLocaleString('vi-VN');
    if (totalUnitEl) totalUnitEl.textContent = nanInventoryState.unit === 'vol' ? 'm³' : 'thanh';

    if (state.nanInventoryChartInstance) {
      state.nanInventoryChartInstance.destroy();
      state.nanInventoryChartInstance = null;
    }
    const canvas = document.getElementById('nan-inventory-chart');
    if (!canvas || typeof Chart === 'undefined') return false;
    const stages = ['say1', 'say2', 'kho'];
    const stageLabel = { say1: 'Sấy 1', say2: 'Sấy 2', kho: 'Kho' };
    const stageColors = { say1: '#f59e0b', say2: '#3b82f6', kho: '#10b981' };
    const visibleStages = f.stage.length ? stages.filter(s => f.stage.includes(s)) : stages;
    let labels = [];
    let datasets = [];
    if (nanInventoryState.selectedThickness) {
      const t = nanInventoryState.selectedThickness;
      const dimMap = new Map();
      filtered.filter(b => String(Number(b.thickness) || b.thickness || '') === t).forEach(b => {
        const dim = `${Number(b.length) || 0}×${Number(b.width) || 0}`;
        if (!dimMap.has(dim)) dimMap.set(dim, Object.fromEntries(visibleStages.map(s => [s, 0])));
        const s = String(b.stage || '').toLowerCase();
        if (dimMap.get(dim)[s] !== undefined) dimMap.get(dim)[s] += valueOf(b);
      });
      labels = [...dimMap.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
      datasets = visibleStages.map(s => ({
        label: stageLabel[s], data: labels.map(dim => dimMap.get(dim)[s]),
        backgroundColor: stageColors[s], stack: 'nan'
      }));
    } else {
      const thicknessMap = new Map();
      filtered.forEach(b => {
        const t = String(Number(b.thickness) || b.thickness || '—');
        if (!thicknessMap.has(t)) thicknessMap.set(t, Object.fromEntries(visibleStages.map(s => [s, 0])));
        const s = String(b.stage || '').toLowerCase();
        if (thicknessMap.get(t)[s] !== undefined) thicknessMap.get(t)[s] += valueOf(b);
      });
      labels = [...thicknessMap.keys()].sort((a, b) => Number(a) - Number(b));
      datasets = visibleStages.map(s => ({
        label: stageLabel[s], data: labels.map(t => thicknessMap.get(t)[s]),
        backgroundColor: stageColors[s], stack: 'nan'
      }));
    }
    state.nanInventoryChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, boxHeight: 10 } }, tooltip: { callbacks: {
          label: item => `${item.dataset.label}: ${nanInventoryState.unit === 'vol' ? Number(item.raw).toFixed(4) + ' m³' : Math.round(Number(item.raw)).toLocaleString('vi-VN') + ' thanh'}`
        } } },
        scales: { x: { stacked: true, grid: { display: false }, title: { display: true, text: nanInventoryState.selectedThickness ? `Dài×Rộng (độ dày ${nanInventoryState.selectedThickness} mm)` : 'Độ dày (mm)' } },
          y: { stacked: true, beginAtZero: true, grid: { display: false }, title: { display: true, text: nanInventoryState.unit === 'vol' ? 'm³' : 'Thanh' } } }
      }
    });
    return true;
  }

  function renderNanInventoryCard() {
    const box = document.getElementById('nan-inventory-card');
    if (!box) return false;
    const f = nanInventoryState.filter;
    const batches = (Array.isArray(state.batches) ? state.batches : []).filter(b => b &&
      ['say1', 'say2', 'kho'].includes(String(b.stage || '').toLowerCase()));
    const alloc = khoFifoAllocation();
    const uniq = (arr) => [...new Set(arr.filter(v => v !== null && v !== undefined && String(v).trim() !== ''))]
      .sort((a, b) => String(a).localeCompare(String(b), 'vi'));
    const filtered = batches.filter(b => {
      if (f.useFor.length && !f.useFor.includes(String(b.useFor || ''))) return false;
      if (f.dim.length && !f.dim.includes(`${Number(b.length) || 0}×${Number(b.width) || 0}`)) return false;
      if (f.thickness.length && !f.thickness.includes(String(Number(b.thickness) || b.thickness || ''))) return false;
      if (f.bambooType.length && !f.bambooType.includes(String(b.bambooType || ''))) return false;
      if (f.stage.length && !f.stage.includes(String(b.stage || '').toLowerCase())) return false;
      return true;
    });
    const stages = ['say1', 'say2', 'kho'];
    const stageLabel = { say1: 'Sấy 1', say2: 'Sấy 2', kho: 'Kho' };
    const stageColors = { say1: '#f59e0b', say2: '#3b82f6', kho: '#10b981' };
    const visibleStages = f.stage.length ? stages.filter(s => f.stage.includes(s)) : stages;
    const qtyOf = (b) => b.stage === 'kho' ? khoLotRemainingOf(b, alloc) : (Number(b.quantity) || 0);
    const volOf = (b) => calculateVolume(b.length, b.width, b.thickness, qtyOf(b));
    const valueOf = (b) => nanInventoryState.unit === 'vol' ? volOf(b) : qtyOf(b);

    const totalQty = filtered.reduce((sum, b) => sum + qtyOf(b), 0);
    const totalVol = filtered.reduce((sum, b) => sum + volOf(b), 0);
    const pool = x2PoolSnapshot(null);
    const yardPendingKg = Number(x2TicketTotals('cay').kg) || 0;
    const cutKg = (Number(pool.cartKg) || 0) + (Number(pool.ongKg) || 0);
    const boKg = Number(x2OngDatAvailable()) || 0;

    const chipDefs = [
      { key: 'useFor', label: 'Mục đích', values: uniq(batches.map(b => b.useFor)) },
      { key: 'dim', label: 'Dài × Rộng', values: uniq(batches.map(b => `${Number(b.length) || 0}×${Number(b.width) || 0}`)) },
      { key: 'thickness', label: 'Độ dày', values: uniq(batches.map(b => String(Number(b.thickness) || b.thickness || ''))) },
      { key: 'bambooType', label: 'Loại nan', values: uniq(batches.map(b => b.bambooType)) },
      { key: 'stage', label: 'Công đoạn', values: stages, labels: stageLabel }
    ];
    const chipHtml = chipDefs.map(chip => {
      const selected = nanInventoryState.filter[chip.key];
      const count = selected.length;
      const summary = count ? `${chip.label} · ${count}` : chip.label;
      const open = nanInventoryState.openFilters.has(chip.key);
      return `<button type="button" data-nan-chip-toggle="${chip.key}" class="nan-inv-chip-summary${count || open ? ' selected' : ''}" aria-expanded="${open ? 'true' : 'false'}">${escapeHTML(summary)} <i data-lucide="chevron-down"></i></button>`;
    }).join('');
    const selectedTotal = chipDefs.reduce((sum, chip) => sum + nanInventoryState.filter[chip.key].length, 0);
    const clearChipHtml = selectedTotal > 0
      ? `<button type="button" class="nan-inv-clear-chip" data-nan-clear-all><i data-lucide="x"></i> Bỏ bộ lọc</button>`
      : '';
    let openFilterFloatHtml = '<div class="nan-inv-filter-float" id="nan-inv-filter-float" hidden></div>';
    const openKey = [...nanInventoryState.openFilters][0];
    if (openKey) {
      const chip = chipDefs.find(item => item.key === openKey);
      if (chip) {
        const selected = nanInventoryState.filter[chip.key];
        const optionsHtml = chip.values.map(value => {
          const text = chip.labels ? chip.labels[value] : value;
          const isSelected = selected.includes(String(value));
          return `<button type="button" data-nan-filter="${chip.key}" value="${escapeHTML(value)}" class="nan-inv-filter-button${isSelected ? ' selected' : ''}" aria-pressed="${isSelected ? 'true' : 'false'}">${escapeHTML(text)}</button>`;
        }).join('');
        openFilterFloatHtml = `<div class="nan-inv-filter-float" id="nan-inv-filter-float"><div class="header"><strong>${escapeHTML(chip.label)}</strong><button type="button" class="nan-inv-filter-close" data-nan-filter-close aria-label="Đóng bộ lọc"><i data-lucide="x"></i></button></div><div class="nan-inv-filter-grid">${optionsHtml}</div></div>`;
      }
    }
    const ratioMonth = ensureNanRatioMonth();
    const ratioMonths = nanRatioMonthOptions();
    const ratioMonthOptions = ratioMonths.map(value =>
      `<option value="${escapeHTML(value)}"${value === ratioMonth ? ' selected' : ''}>${escapeHTML(value)}</option>`
    ).join('');
    const selectedRatioClasses = ensureNanRatioClasses();
    if (!['total', 'thickness'].includes(state.nanRatioMode)) state.nanRatioMode = 'total';
    const ratioControlsHtml = `
      <label class="nan-ratio-month-chip" for="nan-ratio-month">
        <span>Tháng</span>
        <select id="nan-ratio-month" aria-label="Tháng dùng chung biểu đồ tỷ lệ nan" ${!ratioMonths.length ? 'disabled' : ''}>
          ${ratioMonthOptions || '<option value="">Không có dữ liệu</option>'}
        </select>
      </label>
      <div class="nan-ratio-mode-row" role="group" aria-label="Chế độ tỷ lệ Loại nan">
        <button type="button" data-nan-ratio-mode="total" class="${state.nanRatioMode === 'total' ? 'active' : ''}">Tổng</button>
        <button type="button" data-nan-ratio-mode="thickness" class="${state.nanRatioMode === 'thickness' ? 'active' : ''}">Độ dày</button>
      </div>
      ${state.nanRatioMode === 'thickness' ? `
        <div class="nan-ratio-cls-row" role="group" aria-label="Chọn nhiều loại nan">
          ${['A', 'A1', 'B'].map(cls => `<button type="button" data-nan-ratio-cls="${cls}" class="${selectedRatioClasses.includes(cls) ? 'active' : ''}" aria-pressed="${selectedRatioClasses.includes(cls) ? 'true' : 'false'}">${cls}</button>`).join('')}
        </div>
      ` : ''}
    `;

    box.innerHTML = `
      <div class="nan-inv-toolbar">
        <button type="button" class="nan-inv-workshop-switch" aria-label="Chọn xưởng" title="Xưởng 2"><i data-lucide="factory"></i><span>Xưởng 2</span></button>
        <div class="nan-inv-unit" role="group" aria-label="Đơn vị tồn">
          <button type="button" data-nan-unit="qty" class="${nanInventoryState.unit === 'qty' ? 'active' : ''}">Thanh</button>
          <button type="button" data-nan-unit="vol" class="${nanInventoryState.unit === 'vol' ? 'active' : ''}">m³</button>
        </div>
        ${nanInventoryState.selectedThickness ? `<button type="button" class="nan-inv-back" data-nan-back><i data-lucide="arrow-left"></i> Quay lại độ dày</button>` : ''}
        <div class="nan-inv-filters">
          ${chipHtml}
          ${clearChipHtml}
          ${ratioControlsHtml}
        </div>
      </div>
      ${openFilterFloatHtml}
      <div class="nan-inv-layout">
        <div class="nan-inv-chart-wrap" data-nan-inv-panel="chart"><canvas id="nan-inventory-chart"></canvas></div>
        <div class="nan-ratio-layout" data-nan-inv-panel="ratio" aria-label="Tỷ lệ loại nan và độ dày theo tháng"></div>
        <div class="nan-inv-kpis" aria-label="KPI tồn Xưởng 2">
          <article class="nan-inv-kpi nan-inv-kpi-total">
            <span class="nan-inv-kpi-label"><i data-lucide="layers-3"></i> Tổng tồn</span>
            <strong id="x2-kpi-total">${nanInventoryState.unit === 'vol' ? totalVol.toFixed(4) : Math.round(totalQty).toLocaleString('vi-VN')}</strong>
            <small id="x2-kpi-total-unit">${nanInventoryState.unit === 'vol' ? 'm³' : 'thanh'}</small>
          </article>
          <article class="nan-inv-kpi nan-inv-kpi-kho">
            <span class="nan-inv-kpi-label"><i data-lucide="warehouse"></i> Tồn bãi</span>
            <strong id="x2-kpi-kho">${Math.round(yardPendingKg).toLocaleString('vi-VN')}</strong>
            <small>kg</small>
          </article>
          <article class="nan-inv-kpi nan-inv-kpi-wip" title="Xe luồng cây + luồng ống chờ cắt">
            <span class="nan-inv-kpi-label" title="Xe luồng cây + luồng ống chờ cắt"><i data-lucide="hourglass"></i> Dở dang</span>
            <div class="nan-inv-kpi-split">
              <div><small>Cắt Chọn</small><strong id="x2-kpi-cut">${Math.round(cutKg).toLocaleString('vi-VN')} kg</strong></div>
              <div><small>Bổ ống</small><strong id="x2-kpi-bo">${Math.round(boKg).toLocaleString('vi-VN')} kg</strong></div>
            </div>
          </article>
        </div>
      </div>`;

    box.querySelectorAll('[data-nan-unit]').forEach(btn => btn.onclick = () => {
      nanInventoryState.unit = btn.dataset.nanUnit;
      renderNanInventoryCard();
    });
    box.querySelector('#nan-ratio-month')?.addEventListener('change', event => {
      state.nanRatioMonth = String(event.target.value || '');
      renderNanRatioLayout();
    });
    box.querySelectorAll('[data-nan-ratio-mode]').forEach(button => {
      button.addEventListener('click', () => {
        state.nanRatioMode = button.dataset.nanRatioMode === 'thickness' ? 'thickness' : 'total';
        renderNanInventoryCard();
      });
    });
    box.querySelectorAll('[data-nan-ratio-cls]').forEach(button => {
      button.addEventListener('click', () => {
        const cls = ['A', 'A1', 'B'].includes(button.dataset.nanRatioCls)
          ? button.dataset.nanRatioCls
          : '';
        if (!cls) return;
        const selected = ensureNanRatioClasses();
        state.nanRatioClasses = selected.includes(cls)
          ? selected.filter(value => value !== cls)
          : [...selected, cls];
        renderNanInventoryCard();
      });
    });
    box.querySelectorAll('[data-nan-chip-toggle]').forEach(btn => {
      const key = btn.dataset.nanChipToggle;
      btn.addEventListener('click', () => {
        const wasOpen = nanInventoryState.openFilters.has(key);
        nanInventoryState.openFilters.clear();
        if (!wasOpen) nanInventoryState.openFilters.add(key);
        renderNanInventoryCard();
        if (!wasOpen) {
          requestAnimationFrame(() => {
            positionFloatFilter(key);
            requestAnimationFrame(() => positionFloatFilter(key));
          });
        }
      });
    });
    box.querySelector('[data-nan-clear-all]')?.addEventListener('click', () => {
      Object.keys(nanInventoryState.filter).forEach(key => { nanInventoryState.filter[key] = []; });
      nanInventoryState.openFilters.clear();
      renderNanInventoryCard();
    });
    box.querySelectorAll('[data-nan-filter-close]').forEach(btn => {
      btn.onclick = () => {
        nanInventoryState.openFilters.clear();
        renderNanInventoryCard();
      };
    });
    box.querySelectorAll('[data-nan-filter]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.nanFilter;
        const value = String(btn.value);
        const arr = nanInventoryState.filter[key];
        if (arr.includes(value)) {
          nanInventoryState.filter[key] = arr.filter(v => v !== value);
        } else if (!arr.includes(value)) {
          arr.push(value);
        }
        nanInventoryState.openFilters.add(key);
        btn.classList.toggle('selected', arr.includes(value));
        btn.setAttribute('aria-pressed', arr.includes(value) ? 'true' : 'false');
        const chipBtn = box.querySelector(`[data-nan-chip-toggle="${key}"]`);
        if (chipBtn) {
          const chip = [
            { key: 'useFor', label: 'Mục đích' }, { key: 'dim', label: 'Dài × Rộng' },
            { key: 'thickness', label: 'Độ dày' }, { key: 'bambooType', label: 'Loại nan' },
            { key: 'stage', label: 'Công đoạn' }
          ].find(item => item.key === key);
          chipBtn.innerHTML = `${escapeHTML(chip && chip.label ? (arr.length ? `${chip.label} · ${arr.length}` : chip.label) : key)} <i data-lucide="chevron-down"></i>`;
          chipBtn.classList.toggle('selected', arr.length > 0 || nanInventoryState.openFilters.has(key));
        }
        const filtersEl = box.querySelector('.nan-inv-filters');
        if (filtersEl) {
          const selectedTotal = Object.values(nanInventoryState.filter).reduce((sum, values) => sum + (Array.isArray(values) ? values.length : 0), 0);
          let clearBtn = filtersEl.querySelector('[data-nan-clear-all]');
          if (selectedTotal > 0 && !clearBtn) {
            clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'nan-inv-clear-chip';
            clearBtn.setAttribute('data-nan-clear-all', '');
            clearBtn.innerHTML = '<i data-lucide="x"></i> Bỏ bộ lọc';
            clearBtn.addEventListener('click', () => {
              Object.keys(nanInventoryState.filter).forEach(filterKey => { nanInventoryState.filter[filterKey] = []; });
              nanInventoryState.openFilters.clear();
              renderNanInventoryCard();
            });
            filtersEl.appendChild(clearBtn);
            try { initLucide(); } catch (e) {}
          } else if (selectedTotal === 0 && clearBtn) {
            clearBtn.remove();
          }
        }
        updateNanInventoryFilteredContent();
        requestAnimationFrame(() => {
          positionFloatFilter(key);
          requestAnimationFrame(() => positionFloatFilter(key));
        });
        try { initLucide(); } catch (e) {}
      };
    });
    box.querySelector('[data-nan-back]')?.addEventListener('click', () => {
      nanInventoryState.selectedThickness = '';
      renderNanInventoryCard();
    });

    if (state.nanInventoryChartInstance) {
      state.nanInventoryChartInstance.destroy();
      state.nanInventoryChartInstance = null;
    }
    const canvas = document.getElementById('nan-inventory-chart');
    if (!canvas || typeof Chart === 'undefined') {
      repositionOpenNanFilter();
      return true;
    }
    const ctx = canvas.getContext('2d');
    let labels = [];
    let datasets = [];
    if (nanInventoryState.selectedThickness) {
      const t = nanInventoryState.selectedThickness;
      const dimMap = new Map();
      filtered.filter(b => String(Number(b.thickness) || b.thickness || '') === t).forEach(b => {
        const dim = `${Number(b.length) || 0}×${Number(b.width) || 0}`;
        if (!dimMap.has(dim)) dimMap.set(dim, Object.fromEntries(visibleStages.map(s => [s, 0])));
        const s = String(b.stage || '').toLowerCase();
        if (dimMap.get(dim)[s] !== undefined) dimMap.get(dim)[s] += valueOf(b);
      });
      labels = [...dimMap.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
      datasets = visibleStages.map(s => ({
        label: stageLabel[s],
        data: labels.map(dim => dimMap.get(dim)[s]),
        backgroundColor: stageColors[s],
        stack: 'nan'
      }));
    } else {
      const thicknessMap = new Map();
      filtered.forEach(b => {
        const t = String(Number(b.thickness) || b.thickness || '—');
        if (!thicknessMap.has(t)) thicknessMap.set(t, Object.fromEntries(visibleStages.map(s => [s, 0])));
        const s = String(b.stage || '').toLowerCase();
        if (thicknessMap.get(t)[s] !== undefined) thicknessMap.get(t)[s] += valueOf(b);
      });
      labels = [...thicknessMap.keys()].sort((a, b) => Number(a) - Number(b));
      datasets = visibleStages.map(s => ({
        label: stageLabel[s],
        data: labels.map(t => thicknessMap.get(t)[s]),
        backgroundColor: stageColors[s],
        stack: 'nan'
      }));
    }
    state.nanInventoryChartInstance = new Chart(ctx, {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (event, elements) => {
          if (!nanInventoryState.selectedThickness && elements.length) {
            const t = String(labels[elements[0].index] || '');
            if (t) { nanInventoryState.selectedThickness = t; renderNanInventoryCard(); }
          }
        },
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, boxHeight: 10 } }, tooltip: { callbacks: {
          label: (item) => `${item.dataset.label}: ${nanInventoryState.unit === 'vol' ? Number(item.raw).toFixed(4) + ' m³' : Math.round(Number(item.raw)).toLocaleString('vi-VN') + ' thanh'}`
        } } },
        scales: { x: { stacked: true, grid: { display: false }, title: { display: true, text: nanInventoryState.selectedThickness ? `Dài×Rộng (độ dày ${nanInventoryState.selectedThickness} mm)` : 'Độ dày (mm)' } },
          y: { stacked: true, beginAtZero: true, grid: { display: false }, title: { display: true, text: nanInventoryState.unit === 'vol' ? 'm³' : 'Thanh' } } }
      }
    });
    renderNanRatioLayout();
    try { initLucide(); } catch (e) {}
    repositionOpenNanFilter();
    return true;
  }
  // ─── HIỂN THỊ GIÁ TRỊ / TỶ LỆ % TRÊN BIỂU ĐỒ ─────────────────
  function formatChartValue(v) {
    v = Number(v) || 0;
    if (Number.isInteger(v)) return v.toLocaleString('vi-VN');
    return v.toFixed(2).replace(/\.?0+$/, '');
  }

  // Plugin nội bộ Chart.js: hiển thị giá trị trên cột/điểm,
  // và tỷ lệ % trên biểu đồ tròn / vành khăn
  function registerChartDataLabelsPlugin() {
    if (!window.Chart) return;
    const dataLabelPlugin = {
      id: 'bambooDataLabels',
      afterDatasetsDraw(chart, args, opts) {
        // Biểu đồ chủ động tắt (options.plugins.bambooDataLabels = false)
        // vì đã có plugin nhãn riêng (VD: Kế Hoạch vs Đã Ép) — tránh vẽ đè đôi
        if (chart.options && chart.options.plugins && chart.options.plugins.bambooDataLabels === false) return;
        const ctx = chart.ctx;
        const chartType = chart.config.type;

        // Nhãn riêng cho biểu đồ Tồn Nan: không ảnh hưởng biểu đồ tùy chỉnh hay chart cột khác.
        if (chart.canvas?.id === 'nan-inventory-chart') {
          const isHorizontal = chartType === 'bar' && chart.options.indexAxis === 'y';
          const yTitle = chart.options?.scales?.y?.title?.text;
          const isVolume = yTitle === 'm³';
          for (const [dIdx, dataset] of chart.data.datasets.entries()) {
            if (dIdx > 2) continue;
            const meta = chart.getDatasetMeta(dIdx);
            if (!meta || !meta.data) continue;
            for (const [i, el] of meta.data.entries()) {
              const val = Number(dataset.data[i]) || 0;
              if (val <= 0) continue;
              const label = isVolume
                ? `${val.toFixed(2)} m³`
                : Math.round(val).toLocaleString('vi-VN');
              ctx.save();
              ctx.font = 'bold 10px "Inter", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#1f2937';
              if (isHorizontal) {
                ctx.fillText(label, el.x - (el.width || 0) / 2, el.y);
              } else {
                ctx.fillText(label, el.x, el.y + (el.height || 0) / 2);
              }
              ctx.restore();
            }
          }
          return;
        }

        // ── Biểu đồ tròn / vành khăn: hiển thị % của 100% ──
        if (chartType === 'pie' || chartType === 'doughnut') {
          const dataset = chart.data.datasets[0];
          if (!dataset || !dataset.data) return;
          const total = dataset.data.reduce((a, b) => a + (Number(b) || 0), 0);
          if (total <= 0) return;
          const meta = chart.getDatasetMeta(0);
          if (!meta || !meta.data) return;
          meta.data.forEach((arc, i) => {
            const val = Number(dataset.data[i]) || 0;
            const pct = (val / total) * 100;
            if (pct < 0.5) return; // Bỏ qua lát quá nhỏ gây rối mắt
            let cx = arc.x, cy = arc.y;
            if (typeof arc.getCenterPoint === 'function') {
              const cp = arc.getCenterPoint();
              cx = cp.x; cy = cp.y;
            }
            ctx.save();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 11px "Inter", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${pct.toFixed(1)}%`, cx, cy);
            ctx.restore();
          });
        }

        // ── Cột / điểm / thanh ngang: hiển thị giá trị ──
        const isLine = chartType === 'line';
        const isHorizontal = chartType === 'bar' && chart.options.indexAxis === 'y';
        const isStacked = !!(chart.options.scales && chart.options.scales.x && chart.options.scales.x.stacked) ||
                          !!(chart.options.scales && chart.options.scales.y && chart.options.scales.y.stacked);
        if (isLine || isHorizontal || chartType === 'bar') {
          for (const [dIdx, dataset] of chart.data.datasets.entries()) {
            const meta = chart.getDatasetMeta(dIdx);
            if (!meta || !meta.data) continue;
            if (dataset.type === 'line' || dataset.yAxisID === 'yHours') continue;
            for (const [i, el] of meta.data.entries()) {
              const val = Number(dataset.data[i]) || 0;
              if (val === 0) continue;
              const label = formatChartValue(val);
              const isDatasetLine = dataset.type === 'line' || dataset.yAxisID === 'yHours';

              ctx.save();
              ctx.font = 'bold 10px "Inter", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';

              if (isDatasetLine) {
                if (isLine) {
                  ctx.fillStyle = '#111827';
                  ctx.fillText(label, el.x, el.y - 12);
                  ctx.restore();
                  continue;
                }
                ctx.fillStyle = '#111827';
                ctx.textBaseline = 'bottom';
                ctx.fillText(label, el.x, el.y - 8);
                ctx.restore();
                continue;
              } else if (isLine) {
                ctx.fillStyle = '#111827';
                ctx.fillText(label, el.x, el.y - 12);
              } else if (isHorizontal) {
                if (isStacked) {
                  ctx.fillStyle = '#ffffff';
                  const segW = el.width || 0;
                  ctx.fillText(label, el.x - segW / 2, el.y);
                } else {
                  ctx.fillStyle = '#1e293b';
                  ctx.textAlign = 'left';
                  ctx.fillText(label, el.x + 4, el.y);
                }
              } else {
                if (isStacked) {
                  ctx.fillStyle = '#ffffff';
                  const segH = el.height || 0;
                  ctx.fillText(label, el.x, el.y + segH / 2);
                } else {
                  ctx.fillStyle = '#1e293b';
                  ctx.textBaseline = 'bottom';
                  ctx.fillText(label, el.x, el.y - 4);
                }
              }
              ctx.restore();
            }
          }
        }
      }
    };
    Chart.register(dataLabelPlugin);
  }

  registerChartDataLabelsPlugin();
  // ─── THẺ BIỂU ĐỒ & CÁC VÙNG HIỂN THỊ ─────────────────────────
  const TYPE_ICONS = { bar: 'bar-chart-3', horizontalBar: 'bar-chart-2', stackedBar: 'layers', line: 'trending-up', pie: 'pie-chart', doughnut: 'loader', planVsActual: 'layers' };

  // Nhãn nguồn dữ liệu (tab) của biểu đồ
  function sourceChipHtml(source) {
    const tab = getTabDef(source || 'kanban');
    if (!tab) return '';
    return `<span class="chart-source-chip" style="--chip-color:${tab.color};"><i data-lucide="${tab.icon}"></i>${escapeHTML(tab.short)}</span>`;
  }

  // ── PHỤ ĐỀ CỦA THẺ BIỂU ĐỒ (nhóm · chỉ số · xếp tầng · bộ lọc đang bật) ──
  // TÁCH thành hàm riêng vì dùng ở 2 nơi: render thẻ (phụ đề nay ĐÃ ẨN — chỉ còn
  // hiện qua tooltip title khi rê chuột + modal "?" openDashHelp('chart', id))
  // và modal trợ giúp. Logic giữ NGUYÊN như cũ.
  function chartSubtitleOf(chartDef) {
    const schema = BUILDER_SCHEMA[chartDef.source || 'kanban'];
    const groupLabel = (schema.groupBy.find(g => g[0] === chartDef.groupBy) || [, chartDef.groupBy])[1];
    const metricLabel = (schema.metric.find(g => g[0] === chartDef.metric) || [, chartDef.metric])[1];
    let subtitle = chartDef.type === 'planVsActual'
      ? 'Kế hoạch TB/ngày (vỏ) vs Thực tế nhập kho (lấp) theo từng ngày của tuần đã chọn'
      : `Nhóm: ${groupLabel} • Chỉ số: ${metricLabel}`;
    if (chartDef.stackBy && chartDef.stackBy !== 'none') {
      const stackLabel = (schema.groupBy.find(g => g[0] === chartDef.stackBy) || [, chartDef.stackBy])[1];
      subtitle += ` • Xếp tầng: ${stackLabel}`;
    }
    // Tóm tắt bộ lọc đang bật của biểu đồ (theo schema của nguồn).
    // Giá trị bộ lọc có thể là chuỗi đơn (bản cũ) hoặc MẢNG nhiều giá trị (đa chọn).
    const activeFilters = ((BUILDER_SCHEMA[chartDef.source || 'kanban'] || {}).filters || [])
      .map(f => ({ f, val: chartDef[f.id] }))
      .filter(x => x.val !== undefined && x.val !== null && x.val !== '' && x.val !== 'all' && !(Array.isArray(x.val) && x.val.length === 0))
      .map(x => {
        const valArr = (Array.isArray(x.val) ? x.val : [x.val]).map(String);
        // Ánh xạ giá trị thô → nhãn thân thiện (options là hàm sinh theo schema)
        let disp = valArr;
        try {
          const opts = (typeof x.f.options === 'function' ? x.f.options() : (x.f.opts || x.f.options || [])).map(asOptPair);
          disp = valArr.map(v => {
            const m = opts.find(([ov]) => String(ov) === v);
            return m ? String(m[1]) : v;
          });
        } catch (e) { /* giữ giá trị thô */ }
        if (x.f.type === 'date') disp = disp.map(d => formatDateDDMMYY(d) || d);
        return `${x.f.label}: ${disp.join(', ')}`;
      });
    if (activeFilters.length) {
      subtitle += ` • Lọc: ${activeFilters.slice(0, 3).join(' • ')}${activeFilters.length > 3 ? ` (+${activeFilters.length - 3})` : ''}`;
    }
    return subtitle;
  }

  // HTML của 1 thẻ biểu đồ (card). showTools: hiện nút sửa/xóa theo quyền.
  function renderChartCard(chartDef, showTools) {
    const canvasId = `custom-canvas-${chartDef.id}`;
    const subtitle = chartSubtitleOf(chartDef);
    const tools = showTools ? `
      <button class="btn btn-outline btn-icon" onclick="app.openEditChartModal('${chartDef.id}')" title="Chỉnh sửa biểu đồ">
        <i data-lucide="edit-3"></i>
      </button>
      <button class="btn btn-outline btn-icon btn-delete-chart" onclick="app.deleteCustomChart('${chartDef.id}')" title="Xóa biểu đồ">
        <i data-lucide="trash-2"></i>
      </button>` : '';
    // Nút "?" TRỢ GIÚP — mở modal giải thích nhanh THEO THẺ này (nhóm · chỉ số
    // · bộ lọc đang bật — lấy động từ chartDef). Ghi chú phụ đề đã ẨN bằng CSS.
    const helpBtn = `
      <button type="button" class="btn-dash-help" onclick="app.openDashHelp('chart', '${chartDef.id}')"
              aria-label="Giải thích biểu đồ" aria-haspopup="dialog"
              title="Giải thích nhanh biểu đồ này: nhóm · chỉ số · bộ lọc đang bật">?</button>`;
    // Nút mở rộng toàn màn hình: LUÔN hiển thị (kể cả người chỉ xem) — quan trọng trên điện thoại
    const expandBtn = `
      <button class="btn btn-outline btn-icon btn-expand-chart" onclick="app.toggleChartExpand(this)" title="Mở rộng toàn màn hình (tự xoay ngang trên điện thoại)">
        <i data-lucide="maximize"></i>
      </button>`;
    return `
      <div class="custom-chart-card ${chartDef.width === 'full' ? 'full-width' : ''}" data-chart-id="${chartDef.id}">
        <div class="drag-handle" title="Kéo để sắp xếp vị trí biểu đồ">
          <i data-lucide="grip-vertical"></i>
        </div>
        <div class="resize-handle" title="Kéo ngang để mở rộng/thu hẹp biểu đồ">
          <i data-lucide="maximize-2"></i>
        </div>
        <div class="custom-card-header">
          <!-- title = tooltip chứa phụ đề (vừa ẩn) — rê chuột vào vùng tiêu đề hiện đủ -->
          <div title="${escapeHTML(subtitle)}">
            <div class="custom-card-chips">${sourceChipHtml(chartDef.source)}</div>
            <h4 class="custom-card-title">
              <i data-lucide="${TYPE_ICONS[chartDef.type] || 'bar-chart-3'}"></i>
              ${escapeHTML(chartDef.title)}
            </h4>
            <p class="custom-card-subtitle">${escapeHTML(subtitle)}</p>
          </div>
          <div class="custom-chart-tools">${helpBtn}${expandBtn}${tools}</div>
        </div>
        <div class="custom-chart-canvas-box">
          <canvas id="${canvasId}"></canvas>
        </div>
      </div>`;
  }

  // Vẽ Chart.js cho 1 thẻ vừa gắn vào DOM
  function mountChart(chartDef, batches) {
    const canvasId = `custom-canvas-${chartDef.id}`;
    setTimeout(() => {
      const canvas = document.getElementById(canvasId);
      if (!canvas || !window.Chart) return;
      const ctx = canvas.getContext('2d');
      const chartData = computeChartData(chartDef, batches);

      let chartType = chartDef.type;
      let indexAxis = 'x';
      if (chartType === 'horizontalBar') { chartType = 'bar'; indexAxis = 'y'; }
      if (chartType === 'stackedBar')    { chartType = 'bar'; }
      if (chartType === 'planVsActual')  { chartType = 'bar'; } // cột lồng: datasets tự mang grouped/barPercentage riêng
      const isStacked = chartDef.type === 'stackedBar';

      state.customChartInstances[chartDef.id] = new Chart(ctx, {
        type: chartType,
        data: chartData,
        options: {
          indexAxis,
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: ['pie', 'doughnut'].includes(chartDef.type) || chartDef.type === 'planVsActual' || (chartDef.stackBy && chartDef.stackBy !== 'none'),
              position: 'top',
              labels: {
                font: { size: 11, weight: 'bold' },
                boxWidth: 12,
                // Mỗi nhãn legend được tô ĐÚNG màu của chuỗi dữ liệu tương ứng
                // (pie/doughnut: màu theo từng lát; cột: màu theo từng tầng/dataset)
                // → các tên nhãn nổi bật bằng màu sắc khác nhau, phân biệt tức thì
                color: (c) => {
                  const bg = c.dataset && c.dataset.backgroundColor;
                  if (Array.isArray(bg)) return bg[c.index != null ? c.index : c.datasetIndex] || bg[0] || '#334155';
                  return (typeof bg === 'string' && bg) ? bg : '#334155';
                }
              }
            },
            tooltip: {
              callbacks: {
                label: c => {
                  if (['pie', 'doughnut'].includes(chartDef.type)) {
                    const total = (c.dataset.data || []).reduce((a, b) => a + (Number(b) || 0), 0);
                    const pct = total > 0 ? ((Number(c.parsed) / total) * 100).toFixed(1) : '0.0';
                    return ` ${c.label || c.dataset.label}: ${formatChartValue(Number(c.parsed))} (${pct}%)`;
                  }
                  const v = c.parsed && c.parsed.y !== undefined ? c.parsed.y : c.parsed;
                  return ` ${c.dataset.label || c.label}: ${formatChartValue(Number(v))}`;
                }
              }
            }
          },
          scales: ['pie', 'doughnut'].includes(chartDef.type) ? {} : {
            x: { stacked: isStacked, beginAtZero: true, ticks: { font: { size: 10 } } },
            y: { stacked: isStacked, beginAtZero: true, ticks: { font: { size: 10 } } }
          }
        }
      });
    }, 50);
  }

  // Hủy toàn bộ instance biểu đồ cũ
  function destroyCustomChartInstances() {
    Object.values(state.customChartInstances).forEach(c => { if (c) c.destroy(); });
    state.customChartInstances = {};
  }

  // Thông báo "chưa có biểu đồ" cho 1 grid
  function emptyZoneHtml(text, onclickExpr, showBtn) {
    return `
      <div class="custom-charts-empty">
        <i data-lucide="bar-chart-2"></i>
        <h4>${escapeHTML(text)}</h4>
        <p style="font-size:0.8rem; margin:4px 0 12px 0;">Tạo biểu đồ để theo dõi các chỉ số đặc thù của bạn!</p>
        ${showBtn ? `<button class="btn btn-primary btn-sm" onclick="${onclickExpr}"><i data-lucide="plus-circle"></i> Tạo Biểu Đồ Mới</button>` : ''}
      </div>`;
  }
  // ─── VÙNG BIỂU ĐỒ TRONG DASHBOARD (chỉ còn vùng Cơ Bản) ────────
  // VÙNG NÂNG CAO KHÔNG CÒN tính năng biểu đồ (chỉ còn thẻ Truy Xuất
  // Đầu Vào → Đầu Ra) — nút "Tạo Biểu Đồ Nâng Cao", khung lưới + option
  // "Nâng Cao" trong builder đều ĐÃ XÓA HẲN (15/10/2026).
  function renderDashboardZones() {
    const batches = state.batches;
    destroyCustomChartInstances();

    // Vùng Cơ Bản: mọi người xem được (tất cả biểu đồ đều là zone='basic')
    const basicGrid = document.getElementById('custom-charts-grid');
    if (basicGrid) {
      const basicCharts = state.customCharts.filter(c => c.zone !== 'advanced');
      basicGrid.innerHTML = basicCharts.length
        ? basicCharts.map(c => renderChartCard(c, canEditTab(c.source || 'dashboard'))).join('')
        : emptyZoneHtml('Chưa có biểu đồ ở Vùng Cơ Bản', "app.openChartBuilderModal(null, {zone:'basic'})", canEditTab('dashboard'));
      basicCharts.forEach(c => mountChart(c, batches));
    }

    // Khóa Vùng Nâng Cao: ẩn khi người dùng không đủ quyền xem (thẻ Truy Xuất
    // trong vùng này có class advanced-only → CSS tự ẩn theo body.can-advanced)
    const lockCard = document.getElementById('advanced-zone-lock');
    const privileged = canViewAdvanced();
    if (lockCard) lockCard.style.display = privileged ? 'none' : '';

    // Kích hoạt kéo-thả & resize cho grid của Vùng Cơ Bản
    const grid = document.getElementById('custom-charts-grid');
    if (grid) {
      setupChartDragAndDrop(grid);
      setupChartResize(grid);
    }
    initLucide();
  }

  // Tương thích: các nơi gọi cũ renderCustomCharts(batches)
  function renderCustomCharts(batches) {
    renderDashboardCharts(batches || state.batches);
  }
  // ─── DRAG & DROP SẮP XẾP BIỂU ĐỒ (trên 1 vùng bất kỳ) ─────────
  const _dragInitedContainers = new WeakSet();
  function setupChartDragAndDrop(container) {
    container = container || document.getElementById('custom-charts-grid');
    if (!container || _dragInitedContainers.has(container)) return;
    _dragInitedContainers.add(container); // chống nhân đôi listener khi re-render

    let draggedCard = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let isDragging = false;

    // Helper to get all chart cards in order
    function getChartCards() {
      return Array.from(container.querySelectorAll('.custom-chart-card'));
    }

    // Sắp xếp lại thứ tự: chỉ hoán đổi tương đối các biểu đồ CÓ trong
    // vùng này (không làm xáo trộn biểu đồ ở vùng khác)
    function syncChartsOrderFromDOM() {
      const order = getChartCards().map(card => card.getAttribute('data-chart-id'));
      const present = state.customCharts.filter(c => order.includes(c.id));
      present.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      let pi = 0;
      state.customCharts = state.customCharts.map(c => order.includes(c.id) ? present[pi++] : c);
      saveCustomCharts();
    }

    // Mouse-based drag & drop
    container.addEventListener('mousedown', (e) => {
      const handle = e.target.closest('.drag-handle');
      if (!handle) return;
      const card = handle.closest('.custom-chart-card');
      if (!card) return;

      e.preventDefault();
      draggedCard = card;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      isDragging = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (!draggedCard) return;

      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;

      // Only start dragging after moving more than 5px
      if (!isDragging && Math.abs(dx) + Math.abs(dy) > 5) {
        isDragging = true;
        draggedCard.classList.add('dragging');
        // Prevent text selection during drag
        document.body.style.userSelect = 'none';
      }

      if (!isDragging) return;

      // Find the card under the cursor
      const cards = getChartCards().filter(c => c !== draggedCard);
      const mouseX = e.clientX;
      const mouseY = e.clientY;

      // Remove all drag-over classes
      cards.forEach(c => c.classList.remove('drag-over'));

      // Find the card to insert before/after
      let insertBefore = null;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        // Check if mouse is within the card bounds (with some tolerance)
        if (mouseX >= rect.left - 10 && mouseX <= rect.right + 10 &&
            mouseY >= rect.top - 10 && mouseY <= rect.bottom + 10) {
          // Determine if we should insert before or after based on mouse position
          if (mouseX < centerX || (Math.abs(mouseX - centerX) < 20 && mouseY < centerY)) {
            insertBefore = card;
          } else {
            insertBefore = card.nextElementSibling;
          }
          card.classList.add('drag-over');
          break;
        }
      }

      // Move the dragged card in DOM
      if (insertBefore) {
        container.insertBefore(draggedCard, insertBefore);
      } else {
        // If not over any card, move to end
        const lastCard = cards[cards.length - 1];
        if (lastCard && (mouseY > lastCard.getBoundingClientRect().bottom || mouseX > lastCard.getBoundingClientRect().right)) {
          container.appendChild(draggedCard);
        }
      }
    });

    document.addEventListener('mouseup', () => {
      if (!draggedCard) return;

      // Clean up
      draggedCard.classList.remove('dragging');
      getChartCards().forEach(c => c.classList.remove('drag-over'));
      document.body.style.userSelect = '';

      // Sync the order in state
      if (isDragging) {
        syncChartsOrderFromDOM();
        showToast('Đã sắp xếp lại vị trí biểu đồ!', 'success');
      }

      draggedCard = null;
      isDragging = false;
    });

    // Touch support for mobile
    let touchDraggedCard = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let isTouchDragging = false;

    container.addEventListener('touchstart', (e) => {
      const handle = e.target.closest('.drag-handle');
      if (!handle) return;
      const card = handle.closest('.custom-chart-card');
      if (!card) return;

      const touch = e.touches[0];
      touchDraggedCard = card;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      isTouchDragging = false;
    }, { passive: true });

    container.addEventListener('touchmove', (e) => {
      if (!touchDraggedCard) return;
      e.preventDefault();

      const touch = e.touches[0];
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;

      if (!isTouchDragging && Math.abs(dx) + Math.abs(dy) > 10) {
        isTouchDragging = true;
        touchDraggedCard.classList.add('dragging');
      }

      if (!isTouchDragging) return;

      const cards = getChartCards().filter(c => c !== touchDraggedCard);
      const mouseX = touch.clientX;
      const mouseY = touch.clientY;

      cards.forEach(c => c.classList.remove('drag-over'));

      let insertBefore = null;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        if (mouseX >= rect.left - 10 && mouseX <= rect.right + 10 &&
            mouseY >= rect.top - 10 && mouseY <= rect.bottom + 10) {
          if (mouseX < centerX || (Math.abs(mouseX - centerX) < 20 && mouseY < centerY)) {
            insertBefore = card;
          } else {
            insertBefore = card.nextElementSibling;
          }
          card.classList.add('drag-over');
          break;
        }
      }

      if (insertBefore) {
        container.insertBefore(touchDraggedCard, insertBefore);
      } else {
        const lastCard = cards[cards.length - 1];
        if (lastCard && (mouseY > lastCard.getBoundingClientRect().bottom || mouseX > lastCard.getBoundingClientRect().right)) {
          container.appendChild(touchDraggedCard);
        }
      }
    }, { passive: false });

    container.addEventListener('touchend', () => {
      if (!touchDraggedCard) return;

      touchDraggedCard.classList.remove('dragging');
      getChartCards().forEach(c => c.classList.remove('drag-over'));

      if (isTouchDragging) {
        syncChartsOrderFromDOM();
        showToast('Đã sắp xếp lại vị trí biểu đồ!', 'success');
      }

      touchDraggedCard = null;
      isTouchDragging = false;
    }, { passive: true });
  }
  // ─── CHART RESIZE (KÉO MỞ RỘNG/THU HẸP BIỂU ĐỒ) ──────────────
  const _resizeInitedContainers = new WeakSet();
  function setupChartResize(container) {
    container = container || document.getElementById('custom-charts-grid');
    if (!container || _resizeInitedContainers.has(container)) return;
    _resizeInitedContainers.add(container); // chống nhân đôi listener khi re-render

    let resizingCard = null;
    let startX = 0;
    let startY = 0;
    let startWidth = 0;
    let startHeight = 0;
    let isResizing = false;

    // Helper to get all chart cards
    function getChartCards() {
      return Array.from(container.querySelectorAll('.custom-chart-card'));
    }

    // Helper to sync width state
    function syncChartWidthFromDOM() {
      getChartCards().forEach(card => {
        const chartId = card.getAttribute('data-chart-id');
        const chartDef = state.customCharts.find(c => c.id === chartId);
        if (chartDef) {
          chartDef.width = card.classList.contains('full-width') ? 'full' : 'half';
        }
      });
      saveCustomCharts();
    }

    // Mouse-based resize
    container.addEventListener('mousedown', (e) => {
      const handle = e.target.closest('.resize-handle');
      if (!handle) return;
      const card = handle.closest('.custom-chart-card');
      if (!card) return;

      e.preventDefault();
      e.stopPropagation();
      resizingCard = card;
      startX = e.clientX;
      startY = e.clientY;
      startWidth = card.offsetWidth;
      startHeight = card.offsetHeight;
      isResizing = false;
      card.classList.add('resizing');
    });

    document.addEventListener('mousemove', (e) => {
      if (!resizingCard) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!isResizing && Math.abs(dx) + Math.abs(dy) > 5) {
        isResizing = true;
        document.body.style.userSelect = 'none';
      }

      if (!isResizing) return;

      // Toggle full-width when dragged significantly
      const containerWidth = container.offsetWidth;
      const threshold = containerWidth * 0.6; // 60% of container width

      if (dx > 50 && startWidth < containerWidth * 0.6) {
        resizingCard.classList.add('full-width');
        resizingCard.style.width = '';
        resizingCard.style.height = '';
      } else if (dx < -50 && startWidth >= containerWidth * 0.6) {
        resizingCard.classList.remove('full-width');
        resizingCard.style.width = '';
        resizingCard.style.height = '';
      }
    });

    document.addEventListener('mouseup', () => {
      if (!resizingCard) return;

      resizingCard.classList.remove('resizing');
      document.body.style.userSelect = '';

      if (isResizing) {
        syncChartWidthFromDOM();
        showToast('Đã cập nhật kích thước biểu đồ!', 'success');
      }

      resizingCard = null;
      isResizing = false;
    });

    // Touch support for mobile
    let touchResizingCard = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartWidth = 0;
    let isTouchResizing = false;

    container.addEventListener('touchstart', (e) => {
      const handle = e.target.closest('.resize-handle');
      if (!handle) return;
      const card = handle.closest('.custom-chart-card');
      if (!card) return;

      const touch = e.touches[0];
      touchResizingCard = card;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchStartWidth = card.offsetWidth;
      isTouchResizing = false;
      card.classList.add('resizing');
    }, { passive: true });

    container.addEventListener('touchmove', (e) => {
      if (!touchResizingCard) return;
      e.preventDefault();

      const touch = e.touches[0];
      const dx = touch.clientX - touchStartX;

      if (!isTouchResizing && Math.abs(dx) > 10) {
        isTouchResizing = true;
      }

      if (!isTouchResizing) return;

      const containerWidth = container.offsetWidth;

      if (dx > 50 && touchStartWidth < containerWidth * 0.6) {
        touchResizingCard.classList.add('full-width');
        touchResizingCard.style.width = '';
        touchResizingCard.style.height = '';
      } else if (dx < -50 && touchStartWidth >= containerWidth * 0.6) {
        touchResizingCard.classList.remove('full-width');
        touchResizingCard.style.width = '';
        touchResizingCard.style.height = '';
      }
    }, { passive: false });

    container.addEventListener('touchend', () => {
      if (!touchResizingCard) return;

      touchResizingCard.classList.remove('resizing');

      if (isTouchResizing) {
        syncChartWidthFromDOM();
        showToast('Đã cập nhật kích thước biểu đồ!', 'success');
      }

      touchResizingCard = null;
      isTouchResizing = false;
    }, { passive: true });
  }
  // ─── CHART BUILDER (TẠO/SỬA BIỂU ĐỒ THEO VÙNG & NGUỒN) ───────
  // Schema tùy chọn theo nguồn dữ liệu — thêm tab mới chỉ cần khai báo tại đây.
  // filters[]: bộ lọc RIÊNG của từng nguồn (renderBuilderFilters sinh giao diện
  // động từ đây; giá trị được lưu PHẲNG trên chartDef theo fd.id).
  // Sắp xếp tự nhiên: LS2 đứng trước LS10, Tuần 2 trước Tuần 10 (numeric collator)
  const viCollator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
  const uniqSorted = arr => [...new Set((arr || []).filter(v => v !== undefined && v !== null && String(v).trim() !== ''))].map(String).sort((a, b) => viCollator.compare(a, b));
  const numSortedDesc = arr => [...new Set((arr || []).filter(v => v !== undefined && v !== null && String(v).trim() !== ''))].map(String).sort((a, b) => Number(b) - Number(a));
  // Chuẩn hóa tùy chọn select về dạng cặp [value, label]:
  // một số provider trả chuỗi/số ĐƠN (Loại Nan, Dùng Cho, Vị Trí, Độ Dày, Tuần Kế Hoạch) —
  // nếu destructuring thẳng '[v, l]' thì chuỗi 'A1' bị tách ký tự (value 'A', label '1' → lỗi "undefined").
  const asOptPair = o => (Array.isArray(o)
    ? [String(o[0]), String(o[1] !== undefined && o[1] !== null ? o[1] : o[0])]
    : [String(o), String(o)]);
  // Sản phẩm: ánh xạ productId → tên định mức. ID không còn định mức (đã xóa/đổi)
  // được GỘP thành 1 lựa chọn "__orphan__" thay vì hiện mã thô vô nghĩa (rate-1756...).
  const ORPHAN_PRODUCT = '__orphan__';
  const productIdOptions = items => {
    const rates = state.materialRates || [];
    const opts = [], orphans = [];
    [...new Set((items || []).map(p => p.productId).filter(Boolean))].forEach(id => {
      const rate = rates.find(r => r.id === id);
      if (rate) opts.push([id, rate.product || id]); else orphans.push(id);
    });
    opts.sort((a, b) => viCollator.compare(String(a[1]), String(b[1])));
    if (orphans.length) opts.push([ORPHAN_PRODUCT, orphans.length > 1 ? `Sản phẩm cũ (định mức đã xóa — ${orphans.length} mã)` : 'Sản phẩm cũ (định mức đã xóa)']);
    return opts;
  };
  // Công nhân ép: LẤY TỰ ĐỘNG từ phân vị "Ép" theo ngày lượt ép (tab Nhân Sự;
  // hrPressWorkersNamesOf) — fallback dữ liệu cũ `r.worker` khi chưa có phân vị.
  // Danh sách cố định theo ngày: lượt ép GHI NGÀY NÀO là lấy phân vị đúng ngày đó.
  const pressWorkersOf = r => {
    const auto = (typeof hrPressWorkersNamesOf === 'function' ? hrPressWorkersNamesOf(r && r.date) : []) || [];
    const legacy = String((r && r.worker) || '').split(',').map(s => s.trim()).filter(Boolean);
    // GỘP cả 2 nguồn (tự động từ phân vị + dữ liệu cũ), khử trùng theo key chuẩn hóa
    const seen = new Set();
    const out = [];
    [...auto, ...legacy].forEach(n => {
      const k = normWorker(n);
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(n);
    });
    return out;
  };
  const normWorker = s => hrStripForMatch(s);
  const workerOptions = items => {
    const map = new Map();
    (items || []).forEach(r => {
      pressWorkersOf(r).forEach(raw => {
        const key = normWorker(raw);
        if (!key) return;
        if (!map.has(key)) map.set(key, {});
        const variants = map.get(key);
        variants[raw] = (variants[raw] || 0) + 1;
      });
    });
    return [...map.entries()].map(([key, variants]) =>
      [key, Object.entries(variants).sort((a, b) => b[1] - a[1])[0][0]]
    ).sort((a, b) => viCollator.compare(String(a[1]), String(b[1])));
  };

  const BUILDER_SCHEMA = {
    kanban: {
      label: 'Công Đoạn (Lô Nan)',
      groupBy: [
        ['stage', 'Công Đoạn'], ['thickness', 'Độ Dày'], ['dimFull', 'Kích Thước Đầy Đủ'],
        ['dimRatio', 'Dài × Rộng'], ['bambooType', 'Loại Nan'], ['useFor', 'Dùng Cho'],
        ['location', 'Vị Trí Lưu Kho'], ['week', 'Tuần Nhập'], ['date', 'Ngày Nhập']
      ],
      metric: [
        ['volume', 'Thể Tích (m³)'], ['quantity', 'Số Lượng (thanh)'],
        ['batchCount', 'Số Lô'], ['avgVolume', 'Thể Tích TB / Lô']
      ],
      stackBy: [['none', 'Không xếp tầng'], ['dimRatio', 'Dài × Rộng (1250×18, 1250×22...)'], ['bambooType', 'Loại Nan'], ['useFor', 'Dùng Cho'], ['location', 'Vị Trí Lưu Kho'], ['week', 'Tuần Nhập'], ['stage', 'Công Đoạn'], ['thickness', 'Độ Dày']],
      filters: [
        { id: 'stage',      label: 'Công Đoạn',      type: 'select', options: () => Object.entries(STAGES).map(([v, s]) => [v, s.short || s.name || v]) },
        { id: 'bambooType', label: 'Loại Nan',       type: 'select', options: () => uniqSorted(state.batches.map(b => b.bambooType)) },
        { id: 'useFor',     label: 'Dùng Cho',       type: 'select', options: () => uniqSorted(state.batches.map(b => b.useFor)) },
        { id: 'location',   label: 'Vị Trí Lưu Kho', type: 'select', options: () => uniqSorted(state.batches.map(b => b.location)) },
        { id: 'thickness',  label: 'Độ Dày (mm)',    type: 'select', options: () => uniqSorted(state.batches.map(b => b.thickness)) },
        { id: 'dateFrom',   label: 'Từ Ngày',        type: 'date' },
        { id: 'dateTo',     label: 'Đến Ngày',       type: 'date' }
      ]
    },
    planning: {
      label: 'Kế Hoạch Sản Xuất',
      groupBy: [['product', 'Sản Phẩm'], ['year', 'Năm'], ['week', 'Tuần']],
      metric: [['qty', 'SL Kế Hoạch (sản phẩm)'], ['itemCount', 'Số Mục Kế Hoạch'], ['avgQty', 'SL TB / Mục']],
      stackBy: [['none', 'Không xếp tầng'], ['product', 'Sản Phẩm'], ['year', 'Năm'], ['week', 'Tuần']],
      filters: [
        { id: 'year',    label: 'Năm',      type: 'select', options: () => numSortedDesc((state.planningItems || []).map(p => p.year)) },
        { id: 'product', label: 'Sản Phẩm', type: 'select', options: () => productIdOptions(state.planningItems) },
        { id: 'week',    label: 'Tuần',     type: 'select', options: () => uniqSorted((state.planningItems || []).map(p => p.week)) }
      ]
    },
    press: {
      label: 'Sản Lượng Ép Ván',
      groupBy: [['product', 'Sản Phẩm'], ['week', 'Tuần Ép'], ['month', 'Tháng'], ['worker', 'Công Nhân'], ['date', 'Ngày Ép'], ['fpDim', 'Kích Thước Thành Phẩm']],
      metric: [['finishedQty', 'SL Thành Phẩm (tấm)'], ['volume', 'Thể Tích Thành Phẩm (m³)'], ['glue', 'Keo tiêu thụ (kg)'], ['additive', 'Phụ gia (kg)'], ['recordCount', 'Số Lượt Ép'], ['avgQty', 'SL TB / Lượt']],
      stackBy: [['none', 'Không xếp tầng'], ['product', 'Sản Phẩm'], ['worker', 'Công Nhân'], ['week', 'Tuần Ép'], ['month', 'Tháng'], ['fpDim', 'Kích Thước Thành Phẩm']],
      filters: [
        { id: 'year',     label: 'Năm Ép',    type: 'select', options: () => numSortedDesc((state.pressRecords || []).map(r => r.year || (r.date || '').slice(0, 4))) },
        { id: 'product',  label: 'Sản Phẩm',  type: 'select', options: () => productIdOptions(state.pressRecords) },
        { id: 'worker',   label: 'Công Nhân', type: 'select', options: () => workerOptions(state.pressRecords) },
        { id: 'dateFrom', label: 'Từ Ngày',   type: 'date' },
        { id: 'dateTo',   label: 'Đến Ngày',  type: 'date' }
      ]
    },
    materials: {
      label: 'Nhập Nguyên Liệu',
      groupBy: [['location', 'Vị Trí (Dùng Cho)'], ['type', 'Loại Nguyên Liệu'], ['supplier', 'Nhà Cung Cấp'], ['week', 'Tuần Nhập'], ['month', 'Tháng'], ['date', 'Ngày Nhập']],
      metric: [['weight', 'Trọng Lượng (kg)'], ['amount', 'Thành Tiền (đ)'], ['inputIndex', 'Chỉ Số Đầu Vào'], ['outputIndex', 'Chỉ Số Đầu Ra'], ['recordCount', 'Số Lần Nhập']],
      stackBy: [['none', 'Không xếp tầng'], ['location', 'Vị Trí (Dùng Cho)'], ['type', 'Loại Nguyên Liệu'], ['supplier', 'Nhà Cung Cấp'], ['week', 'Tuần Nhập'], ['month', 'Tháng']],
      filters: [
        { id: 'location', label: 'Vị Trí (Dùng Cho)', type: 'select', options: () => MATERIAL_LOCATIONS.map(l => [l.key, l.label]) },
        { id: 'matType',  label: 'Loại Nguyên Liệu', type: 'select', options: () => uniqSorted((state.materialRecords || []).map(r => r.type)) },
        { id: 'supplier', label: 'Nhà Cung Cấp',      type: 'select', options: () => uniqSorted((state.materialRecords || []).map(r => r.supplier)) },
        { id: 'year',     label: 'Năm Nhập',          type: 'select', options: () => numSortedDesc((state.materialRecords || []).map(r => (r.date || '').slice(0, 4))) },
        { id: 'week',     label: 'Tuần Nhập',         type: 'select', options: () => uniqSorted((state.materialRecords || []).map(r => r.week)) },
        { id: 'dateFrom', label: 'Từ Ngày',           type: 'date' },
        { id: 'dateTo',   label: 'Đến Ngày',          type: 'date' },
        { id: 'mpcWeek',  label: 'Tuần (cho loại Kế Hoạch vs Thực Tế)', type: 'week' }
      ]
    }
  };

  // ─── BỘ LỌC ĐA CHỌN CỦA CHART BUILDER (chọn 1 hoặc nhiều giá trị) ──
  // Giao diện: nút tóm tắt + panel checkbox; mục "Tất Cả" (MS_ALL) = bỏ lọc.
  // Giá trị LƯU trên chartDef theo fd.id:
  //   • 'all'      → Tất Cả (không lọc) — tương thích dữ liệu cũ
  //   • chuỗi đơn  → 1 giá trị (biểu đồ đã lưu từ bản cũ, vẫn đọc/hiển thị được)
  //   • mảng chuỗi → nhiều giá trị đã chọn
  const MS_ALL = '__all__';

  // Giá trị đã lưu → danh sách mục đang chọn (không gồm MS_ALL). [] = Tất Cả.
  function savedMsSelections(saved) {
    if (Array.isArray(saved)) return saved.map(String).filter(v => v && v !== MS_ALL);
    if (saved === undefined || saved === null || saved === '' || saved === 'all') return [];
    return [String(saved)];
  }
  // Nhãn tóm tắt trên nút dropdown: "Tất Cả" / nhãn mục đơn / "Đã chọn N mục"
  function msSummaryLabel(selVals, opts) {
    if (!selVals.length) return 'Tất Cả';
    if (selVals.length === 1) {
      const m = opts.find(([v]) => String(v) === String(selVals[0]));
      return m ? String(m[1]) : String(selVals[0]);
    }
    return `Đã chọn ${selVals.length} mục`;
  }
  // Đóng mọi dropdown đa chọn đang mở (trừ wrap chỉ định)
  function closeAllChartMs(exceptWrap) {
    document.querySelectorAll('.chart-ms.open').forEach(w => {
      if (w === exceptWrap || (exceptWrap && typeof exceptWrap.contains === 'function' && exceptWrap.contains(w))) return;
      w.classList.remove('open');
      const t = w.querySelector && w.querySelector('.chart-ms-toggle');
      if (t) t.setAttribute('aria-expanded', 'false');
    });
  }
  // Bấm ra ngoài các dropdown → đóng hết (gắn listener đúng 1 lần)
  let _chartMsOutsideWired = false;
  function ensureChartMsOutsideClose() {
    if (_chartMsOutsideWired) return;
    _chartMsOutsideWired = true;
    document.addEventListener('click', (e) => {
      document.querySelectorAll('.chart-ms.open').forEach(w => {
        if (typeof w.contains === 'function' && !w.contains(e.target)) w.classList.remove('open');
      });
    });
  }
  // Gắn sự kiện cho 1 dropdown đa chọn (gọi sau khi render xong innerHTML)
  function wireChartMultiSelect(fid) {
    const toggle = document.getElementById(`builder-${fid}`);
    if (toggle) {
      toggle.addEventListener('click', (e) => {
        e.preventDefault();
        const wrap = typeof toggle.closest === 'function' ? toggle.closest('.chart-ms') : null;
        const willOpen = !(wrap && wrap.classList.contains('open'));
        closeAllChartMs(wrap);
        if (wrap) wrap.classList.toggle('open', willOpen);
        toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    }
    const panel = document.getElementById(`builder-${fid}-panel`);
    if (!panel) return;
    // Ủy quyền sự kiện change cho mọi checkbox trong panel
    panel.addEventListener('change', (e) => {
      const box = e.target;
      if (!box || box.type !== 'checkbox') return;
      syncChartMsChecks(fid, panel, box);
      updateChartBuilderPreview();
    });
  }
  // Đồng bộ trạng thái checkbox của 1 dropdown đa chọn:
  //  • tick "Tất Cả"     → bỏ tick mọi mục
  //  • tick 1 mục        → bỏ "Tất Cả"; nếu đủ TẤT CẢ các mục → thu gọn về "Tất Cả"
  //  • bỏ tick còn 0 mục → tự tick lại "Tất Cả"
  //  • cập nhật nhãn tóm tắt + trạng thái has-value trên nút dropdown
  function syncChartMsChecks(fid, panel, changed) {
    const boxes = Array.from(panel.querySelectorAll('input[type="checkbox"]'));
    const allBox = boxes.find(b => b.value === MS_ALL);
    const valBoxes = boxes.filter(b => b.value !== MS_ALL);
    const picked = () => valBoxes.filter(b => b.checked);
    if (changed === allBox) {
      if (allBox.checked) valBoxes.forEach(b => { b.checked = false; });
      else if (!picked().length) allBox.checked = true;
    } else if (changed.checked) {
      if (allBox) allBox.checked = false;
      if (valBoxes.length && valBoxes.every(b => b.checked)) {
        valBoxes.forEach(b => { b.checked = false; });
        if (allBox) allBox.checked = true;
      }
    } else if (!picked().length && allBox) {
      allBox.checked = true;
    }
    const sel = picked();
    const summary = document.getElementById(`builder-${fid}-summary`);
    if (summary) {
      if (!sel.length) summary.textContent = 'Tất Cả';
      else if (sel.length === 1) {
        const lab = typeof sel[0].closest === 'function' ? sel[0].closest('label') : null;
        const span = lab && lab.querySelector ? lab.querySelector('span') : null;
        summary.textContent = (span && span.textContent ? String(span.textContent) : sel[0].value).trim();
      } else {
        summary.textContent = `Đã chọn ${sel.length} mục`;
      }
    }
    const wrap = typeof panel.closest === 'function' ? panel.closest('.chart-ms') : null;
    if (wrap) wrap.classList.toggle('has-value', sel.length > 0);
  }

  // Gom giá trị bộ lọc hiện tại của Chart Builder theo schema của nguồn đang chọn.
  //  • select (đa chọn): 'all' khi "Tất Cả"/không chọn gì; ngược lại MẢNG giá trị đã chọn
  //  • date: chuỗi 'yyyy-mm-dd' ('' = không lọc)
  function collectBuilderFilterVals(source) {
    const vals = {};
    ((BUILDER_SCHEMA[source] || {}).filters || []).forEach(fd => {
      const ctl = document.getElementById(`builder-${fd.id}`);
      if (!ctl) return;
      if (fd.type === 'date' || fd.type === 'week') { vals[fd.id] = ctl.value || ''; return; }
      const panel = document.getElementById(`builder-${fd.id}-panel`);
      const boxes = (panel && typeof panel.querySelectorAll === 'function')
        ? Array.from(panel.querySelectorAll('input[type="checkbox"]'))
        : [];
      if (!boxes.length) { vals[fd.id] = ctl.value || 'all'; return; } // fallback: select đơn kiểu cũ
      const allBox = boxes.find(b => b.value === MS_ALL);
      const pickedVals = boxes.filter(b => b.value !== MS_ALL && b.checked).map(b => b.value);
      vals[fd.id] = (allBox && allBox.checked) || !pickedVals.length ? 'all' : pickedVals;
    });
    return vals;
  }

  // Sinh khối bộ lọc động trong Chart Builder theo schema của nguồn đang chọn.
  // chartDef (khi sửa biểu đồ): khôi phục giá trị bộ lọc đã lưu (chuỗi đơn hoặc mảng).
  // Bộ lọc dạng select là ĐA CHỌN: dropdown + checkbox, chọn 1 hoặc nhiều mục;
  // "Tất Cả" = bỏ lọc. Bộ lọc ngày (dateFrom/dateTo) giữ nguyên kiểu khoảng ngày.
  function renderBuilderFilters(source, chartDef) {
    const box = document.getElementById('builder-filters-box');
    if (!box) return;
    const schema = BUILDER_SCHEMA[source] || BUILDER_SCHEMA.kanban;
    const fds = schema.filters || [];
    if (!fds.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = '';
    const curDate = fd => (chartDef ? chartDef[fd.id] : undefined) || '';
    box.innerHTML = `
      <p style="font-size:0.75rem; font-weight:600; color:var(--text-muted); margin:0 0 8px 0; text-transform:uppercase; letter-spacing:.05em;">
        <i data-lucide="filter"></i> Bộ Lọc Dữ Liệu — Riêng Theo Nguồn: ${escapeHTML(schema.label || '')}
        <span style="text-transform:none; letter-spacing:0; font-weight:500;">(chọn 1 hoặc nhiều giá trị)</span>
      </p>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px;">
        ${fds.map(fd => {
          if (fd.type === 'date') {
            return `<div class="form-group" style="margin-bottom:0;">
              <label for="builder-${fd.id}" style="font-size:0.8rem;">${escapeHTML(fd.label)}</label>
              <input type="date" id="builder-${fd.id}" value="${escapeHTML(String(curDate(fd)))}">
            </div>`;
          }
          if (fd.type === 'week') {
            const optsW = materialPlanWeekOptions();
            const savedW = chartDef ? String(chartDef[fd.id] || '') : '';
            const selW = savedW && optsW.some(o => o[0] === savedW) ? savedW : ((optsW.find(o => o[2]) || optsW[0] || [''])[0]);
            return `<div class="form-group" style="margin-bottom:0;">
              <label for="builder-${fd.id}" style="font-size:0.8rem;" title="Chỉ dùng cho loại biểu đồ 'Kế Hoạch vs Thực Tế'">${escapeHTML(fd.label)}</label>
              <select id="builder-${fd.id}">${optsW.map(o => `<option value="${o[0]}"${o[0] === selW ? ' selected' : ''}>${escapeHTML(o[1])}</option>`).join('')}</select>
            </div>`;
          }
          const opts = fd.options().map(asOptPair);
          const selVals = savedMsSelections(chartDef ? chartDef[fd.id] : undefined);
          // Giá trị đã lưu nhưng không còn trong danh sách (dữ liệu bị đổi/xóa):
          // giữ lại dưới dạng mục đã đánh dấu "(giá trị cũ)" để không mất bộ lọc.
          const known = new Set(opts.map(([v]) => String(v)));
          const extra = selVals.filter(v => !known.has(v));
          const optHtml = opts.map(([v, l]) =>
            `<label class="chart-ms-opt"><input type="checkbox" value="${escapeHTML(String(v))}"${selVals.includes(String(v)) ? ' checked' : ''}><span>${escapeHTML(String(l))}</span></label>`
          ).join('');
          const extraHtml = extra.map(v =>
            `<label class="chart-ms-opt"><input type="checkbox" value="${escapeHTML(v)}" checked><span>${escapeHTML(v)} (giá trị cũ)</span></label>`
          ).join('');
          const emptyHtml = (!opts.length && !extra.length) ? '<p class="chart-ms-empty">Chưa có dữ liệu để lọc</p>' : '';
          return `<div class="form-group chart-ms${selVals.length ? ' has-value' : ''}" data-ms="${escapeHTML(fd.id)}" style="margin-bottom:0;">
            <label style="font-size:0.8rem;">${escapeHTML(fd.label)}</label>
            <button type="button" class="chart-ms-toggle" id="builder-${fd.id}" aria-expanded="false" title="Chọn 1 hoặc nhiều giá trị để lọc">
              <span class="chart-ms-summary" id="builder-${fd.id}-summary">${escapeHTML(msSummaryLabel(selVals, opts))}</span>
              <i data-lucide="chevrons-up-down"></i>
            </button>
            <div class="chart-ms-panel" id="builder-${fd.id}-panel">
              <label class="chart-ms-opt chart-ms-opt-all"><input type="checkbox" value="${MS_ALL}"${selVals.length ? '' : ' checked'}><span>Tất Cả</span></label>
              ${optHtml}${extraHtml}${emptyHtml}
            </div>
          </div>`;
        }).join('')}
      </div>`;
    // Sự kiện: date đổi → cập nhật xem trước; dropdown đa chọn tự gắn listener trong wireChartMultiSelect
    fds.forEach(fd => {
      if (fd.type === 'date' || fd.type === 'week') {
        const ctl = document.getElementById(`builder-${fd.id}`);
        if (ctl) ctl.addEventListener('change', updateChartBuilderPreview);
        return;
      }
      wireChartMultiSelect(fd.id);
    });
    initLucide();
    ensureChartMsOutsideClose();
  }

  // Đổ tùy chọn cho select + bộ lọc theo nguồn dữ liệu đang chọn
  function populateBuilderOptions(source, chartDef = null) {
    const schema = BUILDER_SCHEMA[source] || BUILDER_SCHEMA.kanban;
    const fill = (id, opts) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = opts.map(([v, label]) => `<option value="${v}">${escapeHTML(label)}</option>`).join('');
      if (opts.some(([v]) => v === prev)) sel.value = prev;
    };
    fill('builder-group-by', schema.groupBy);
    fill('builder-metric', schema.metric);
    fill('builder-stack-by', schema.stackBy);
    renderBuilderFilters(source, chartDef);
  }

  // Open Chart Builder Modal (New or Edit)
  //   chartId : id biểu đồ khi sửa
  //   preset  : { source, zone } gợi ý sẵn khi tạo mới (từ vùng/tab gọi)
  function openChartBuilderModal(chartId = null, preset = null) {
    const modal = document.getElementById('modal-chart-builder');
    const form = document.getElementById('chart-builder-form');
    const titleEl = document.getElementById('chart-builder-modal-title');
    if (!modal || !form) return;

    // Xác định context khi tạo mới — CHỈ CÒN vùng Cơ Bản (vùng nâng cao đã xóa)
    let defSource = (preset && preset.source) || 'kanban';

    if (chartId) {
      const chartDef = state.customCharts.find(c => c.id === chartId);
      if (!chartDef) return;
      // Quyền: phải sửa được đúng tab nguồn của biểu đồ
      if (!requireTabEditPermission(chartDef.source || 'kanban')) return;
      defSource = chartDef.source || 'kanban';

      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Chỉnh Sửa Biểu Đồ: ${escapeHTML(chartDef.title)}`;
      document.getElementById('builder-chart-id').value = chartDef.id;
      document.getElementById('builder-title').value = chartDef.title;
      document.getElementById('builder-type').value = chartDef.type;
      document.getElementById('builder-palette').value = chartDef.palette || 'vibrant';
    } else {
      if (!requireEditPermission()) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="sliders"></i> Tạo Biểu Đồ Mới`;
      document.getElementById('builder-chart-id').value = '';
      document.getElementById('builder-title').value = 'Biểu Đồ Mới';
      // Xoay vòng bảng màu mặc định theo số biểu đồ hiện có → biểu đồ mới liên tiếp
      // có chuỗi màu KHÁC nhau (vibrant → purple → amber → blue → green), dễ phân biệt
      const PAL_CYCLE = ['vibrant', 'purple', 'amber', 'blue', 'green'];
      const palSelNew = document.getElementById('builder-palette');
      if (palSelNew) palSelNew.value = PAL_CYCLE[(state.customCharts.length || 0) % PAL_CYCLE.length];
    }

    // Nguồn dữ liệu & Độ rộng (khối "Vùng Hiển Thị" ĐÃ XÓA — chỉ còn vùng Cơ Bản)
    const sourceSel = document.getElementById('builder-source');
    if (sourceSel) sourceSel.value = defSource;
    populateBuilderOptions(defSource, chartId ? (state.customCharts.find(c => c.id === chartId) || null) : null);
    if (chartId) {
      // Chọn lại group/metric/stack theo định nghĩa gốc (sau khi populate)
      const chartDef = state.customCharts.find(c => c.id === chartId);
      if (chartDef) {
        document.getElementById('builder-group-by').value = chartDef.groupBy;
        document.getElementById('builder-metric').value = chartDef.metric;
        document.getElementById('builder-stack-by').value = chartDef.stackBy || 'none';
      }
    }
    const widthSel = document.getElementById('builder-width');
    if (widthSel) widthSel.value = (chartId ? (state.customCharts.find(c => c.id === chartId) || {}).width : (preset && preset.width)) || 'half';

    modal.classList.add('show');
    initLucide();
    updateChartBuilderPreview();
  }
  function closeChartBuilderModal() {
    document.getElementById('modal-chart-builder')?.classList.remove('show');
    if (state.previewChartInstance) {
      state.previewChartInstance.destroy();
      state.previewChartInstance = null;
    }
  }

  function updateChartBuilderPreview() {
    const canvas = document.getElementById('chart-builder-preview-canvas');
    if (!canvas) return;

    const srcVal = document.getElementById('builder-source')?.value || 'kanban';
    // Gom giá trị bộ lọc động (đa chọn) theo schema của nguồn đang chọn
    const filterVals = collectBuilderFilterVals(srcVal);

    const tempDef = {
      title: document.getElementById('builder-title')?.value || 'Xem Trước',
      type: document.getElementById('builder-type')?.value || 'bar',
      source: srcVal,
      groupBy: document.getElementById('builder-group-by')?.value || 'stage',
      metric: document.getElementById('builder-metric')?.value || 'volume',
      stackBy: document.getElementById('builder-stack-by')?.value || 'none',
      palette: document.getElementById('builder-palette')?.value || 'vibrant',
      ...filterVals
    };

    if (state.previewChartInstance) {
      state.previewChartInstance.destroy();
      state.previewChartInstance = null;
    }

    const ctx = canvas.getContext('2d');
    const chartData = computeChartData(tempDef, state.batches);

    let chartType = tempDef.type;
    let indexAxis = 'x';
    if (chartType === 'horizontalBar') { chartType = 'bar'; indexAxis = 'y'; }
    if (chartType === 'stackedBar') { chartType = 'bar'; }
    if (chartType === 'planVsActual') { chartType = 'bar'; } // cột lồng: datasets tự mang cấu hình riêng

    const isStacked = tempDef.type === 'stackedBar';

    state.previewChartInstance = new Chart(ctx, {
      type: chartType,
      data: chartData,
      options: {
        indexAxis,
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: ['pie', 'doughnut'].includes(tempDef.type) || tempDef.type === 'planVsActual' || (tempDef.stackBy && tempDef.stackBy !== 'none'),
            position: 'top',
            labels: { font: { size: 10 }, boxWidth: 10 }
          }
        },
        scales: ['pie', 'doughnut'].includes(tempDef.type) ? {} : {
          x: { stacked: isStacked, beginAtZero: true, ticks: { font: { size: 9 } } },
          y: { stacked: isStacked, beginAtZero: true, ticks: { font: { size: 9 } } }
        }
      }
    });
  }

  function handleChartBuilderSubmit(e) {
    e.preventDefault();
    const chartId = document.getElementById('builder-chart-id').value;

    const source = document.getElementById('builder-source')?.value || 'kanban';
    const zone = 'basic'; // Vùng Nâng Cao của biểu đồ ĐÃ XÓA — mọi biểu đồ đều thuộc vùng Cơ Bản
    // Phải có quyền sửa đúng tab nguồn
    if (!requireTabEditPermission(source)) return;

    // Gom giá trị bộ lọc động (đa chọn) theo schema của nguồn đang chọn
    const filterVals = collectBuilderFilterVals(source);

    const chartDef = {
      id: chartId || `chart-custom-${Date.now()}`,
      title: document.getElementById('builder-title').value.trim(),
      type: document.getElementById('builder-type').value,
      source,
      zone,
      groupBy: document.getElementById('builder-group-by').value,
      metric: document.getElementById('builder-metric').value,
      stackBy: document.getElementById('builder-stack-by').value,
      palette: document.getElementById('builder-palette').value,
      ...filterVals,
      width: document.getElementById('builder-width')?.value || 'half',
      createdAt: new Date().toISOString()
    };

    if (chartId) {
      const idx = state.customCharts.findIndex(c => c.id === chartId);
      if (idx !== -1) state.customCharts[idx] = chartDef;
      showToast('Đã cập nhật biểu đồ thành công!', 'success');
    } else {
      state.customCharts.push(chartDef);
      showToast('Đã tạo biểu đồ mới thành công!', 'success');
    }

    saveCustomCharts();
    closeChartBuilderModal();
    renderDashboardCharts();
  }

  function deleteCustomChart(chartId) {
    const chart = state.customCharts.find(c => c.id === chartId);
    if (!chart) return;
    if (!requireTabEditPermission(chart.source || 'kanban')) return;
    if (confirm(`Bạn có chắc muốn xóa biểu đồ "${chart.title}"?`)) {
      trackDeleted('customCharts', chartId);
      state.customCharts = state.customCharts.filter(c => c.id !== chartId);
      saveCustomCharts();
      renderDashboardCharts();
      showToast('Đã xóa biểu đồ', 'info');
    }
  }

  // ─── MỞ RỘNG BIỂU ĐỒ TOÀN MÀN HÌNH (TỰ XOAY NGANG TRÊN ĐIỆN THOẠI) ───
  // Bấm nút ⤢ trên thẻ: vào chế độ toàn màn hình; bấm lần nữa / Esc / thoát
  // fullscreen của hệ thống => thu về vị trí cũ trong lưới.
  let expandedChartCard = null;

  // Tìm instance Chart.js của thẻ (thẻ tùy chỉnh theo data-chart-id, thẻ Ép Ván dùng pressChartInstance)
  function getCardChartInstance(card) {
    // Thẻ GỘP 2 biểu đồ Dashboard ("Kế Hoạch vs Đã Ép" + "Khả Năng Đáp Ứng"):
    // thẻ chứa CẢ HAI canvas nên phải chọn instance theo CHẾ ĐỘ ĐANG XEM
    // (state.pvChartMode) — KHÔNG được nhận nhầm biểu đồ đang ẩn.
    if (card && card.querySelector && card.querySelector('#plan-vs-press-chart')) {
      return state.pvChartMode === 'cap'
        ? (state.planCapacityInstance || null)
        : (state.planVsPressInstance || null);
    }
    // Thẻ Kế Hoạch vs Thực Tế Nguyên Liệu có canvas riêng #material-plan-chart —
    // trả đúng instance để nút Mở rộng toàn màn hình resize đúng biểu đồ.
    if (card && card.querySelector && card.querySelector('#material-plan-chart')) {
      return state.materialPlanChartInstance || null;
    }
    const id = card.getAttribute('data-chart-id');
    if (id && state.customChartInstances[id]) return state.customChartInstances[id];
    return state.pressChartInstance || null;
  }

  // Kích Chart.js vẽ lại theo khung mới. Phải gọi NHIỀU LẦN (rAF + độ trễ)
  // vì bố cục cần thời gian ổn định sau khi chuyển vào/ra toàn màn hình —
  // nếu chỉ gọi 1 lần, canvas giữ kích thước cũ => biểu đồ bị biến dạng.
  function resizeCardChart(card) {
    const fire = () => {
      const inst = getCardChartInstance(card);
      if (inst && typeof inst.resize === 'function') {
        inst.resize();
        if (typeof inst.update === 'function') inst.update('none');
      }
    };
    requestAnimationFrame(fire);
    setTimeout(fire, 150);
    setTimeout(fire, 400);
  }

  function updateExpandIcon(card, expanded) {
    // Thẻ GỘP 2 biểu đồ có 2 nút mở rộng (mỗi toolbar 1 nút) — đổi icon CẢ HAI
    const iconEls = card.querySelectorAll('.btn-expand-chart [data-lucide]');
    (iconEls || []).forEach(iconEl => iconEl.setAttribute('data-lucide', expanded ? 'minimize' : 'maximize'));
    if (iconEls && iconEls.length && window.lucide) window.lucide.createIcons();
  }

  // Vào toàn màn hình + khóa xoay ngang trên điện thoại đang cầm dọc.
  // iOS Safari không hỗ trợ fullscreen cho div => CSS fallback tự xoay thẻ 90°.
  async function tryEnterLandscapeFullscreen(card) {
    const isPhone = Math.min(window.innerWidth, window.innerHeight) < 820;
    try {
      const req = card.requestFullscreen || card.webkitRequestFullscreen;
      if (req) await req.call(card);
    } catch (e) { /* bỏ qua — CSS fallback sẽ xử lý */ }
    try {
      if (isPhone && window.matchMedia('(orientation: portrait)').matches &&
          window.screen && window.screen.orientation && window.screen.orientation.lock) {
        await window.screen.orientation.lock('landscape');
        card.__orientLocked = true;
      }
    } catch (e) { /* không khóa được hướng máy — CSS fallback xoay 90° */ }
  }

  function expandChartCard(card) {
    if (!card || expandedChartCard === card) return;
    if (expandedChartCard) collapseChartCard(expandedChartCard);
    expandedChartCard = card;
    // Nhớ vị trí cũ trong lưới để trả về đúng chỗ khi thu về
    card.__prevParent = card.parentNode;
    card.__prevNext = card.nextSibling;
    // Chuyển thẻ lên body: tránh phần cha có transform khiến position:fixed bị lệch
    document.body.appendChild(card);
    card.classList.add('chart-expanded');
    document.body.classList.add('chart-expanded-open'); // khóa cuộn trang nền
    tryEnterLandscapeFullscreen(card);
    resizeCardChart(card);
    updateExpandIcon(card, true);
  }

  function collapseChartCard(card) {
    if (!card) return;
    card.classList.remove('chart-expanded');
    document.body.classList.remove('chart-expanded-open');
    if (expandedChartCard === card) expandedChartCard = null;
    // Mở khóa hướng máy + thoát toàn màn hình (nếu còn)
    try {
      if (card.__orientLocked && window.screen && window.screen.orientation && window.screen.orientation.unlock) {
        window.screen.orientation.unlock();
      }
    } catch (e) { /* bỏ qua */ }
    card.__orientLocked = false;
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } catch (e) { /* bỏ qua */ }
    // Trả thẻ về đúng vị trí cũ
    if (card.__prevParent) {
      try { card.__prevParent.insertBefore(card, card.__prevNext || null); } catch (e) { document.body.appendChild(card); }
      card.__prevParent = null;
      card.__prevNext = null;
    }
    resizeCardChart(card);
    updateExpandIcon(card, false);
  }

  // Nút trên thẻ gọi vào: bấm 1 lần mở, bấm lần nữa thu về.
  // Chỉ áp dụng cho điện thoại/máy tính bảng — trên web màn hình lớn
  // biểu đồ đã hiển thị đủ lớn nên KHÔNG cần chế độ toàn màn hình.
  function toggleChartExpand(btn) {
    if (window.matchMedia && window.matchMedia('(min-width: 921px)').matches &&
        window.matchMedia && window.matchMedia('(pointer: fine)').matches) return;
    const card = btn && btn.closest ? btn.closest('.custom-chart-card, .press-chart-card, .capacity-card') : null;
    if (!card) return;
    if (card.classList.contains('chart-expanded')) collapseChartCard(card);
    else expandChartCard(card);
  }

  // Người dùng thoát fullscreen bằng cử chỉ hệ thống (quay máy, gesture) => tự thu về
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && expandedChartCard) collapseChartCard(expandedChartCard);
  });
  // Esc khi đang ở chế độ mở rộng mà KHÔNG có fullscreen (máy không hỗ trợ) => thu về
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && expandedChartCard && !document.fullscreenElement) {
      collapseChartCard(expandedChartCard);
    }
  });

  // ═══ TRỢ GIÚP DASHBOARD — GIẢI THÍCH NHANH THEO VÙNG/ĐỐI TƯỢNG ═══
  // Ghi chú giải thích trên THẺ BIỂU ĐỒ tab Tổng Quan đã bị ẨN khỏi mặt thẻ
  // (khối CSS "TRỢ GIÚP DASHBOARD" cuối styles.css — p.cap-note · dòng
  // #pv-cap-hint-row · .dash-zone-title p · .custom-card-subtitle). Người dùng
  // xem qua 2 lớp: ① TOOLOLTIP (title) khi rê chuột vào vùng/biểu đồ/tiêu đề cột
  // tương ứng ② MODAL #modal-dash-help khi bấm nút "?" cạnh tiêu đề thẻ/vùng.
  // Mở: openDashHelp(key) với key ∈ DASH_HELP, hoặc 'chart' + id biểu đồ tùy chỉnh.
  const DASH_HELP = {
    capacity: {
      title: 'Cách Đọc: Tổng Hợp Công Suất & Hiệu Suất',
      body: `
        <div class="dash-help-sec">
          <h5>Chọn kỳ xem</h5>
          <ul>
            <li>Nút <b>Tuần / Tháng</b> ở đầu thẻ đổi kỳ tổng hợp; <b>‹ ›</b> nhảy nhanh kỳ trước/sau; chế độ Tháng có ô chọn tháng riêng.</li>
            <li>Chế độ <b>Biểu đồ</b> = đồng hồ hiệu suất · thang xếp hạng · biểu đồ công đoạn. Chế độ <b>Bảng dữ liệu</b> = bảng 3 tầng.</li>
            <li><b>Cảnh báo dữ liệu quá hạn</b> (dải vàng dưới các chip): nêu công đoạn + xưởng chưa cập nhật quá 1 ngày làm việc, ngày cập nhật cuối, số ngày và ảnh hưởng; bấm để mở bảng chi tiết và nút <b>Mở thẻ</b>. Ngày nghỉ (CN + ngày nghỉ trong Lịch Làm Việc) không tính là quá hạn.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>3 tầng xổ tại chỗ</h5>
          <ul>
            <li><b>Bấm 1 dòng KỲ</b> → hiện từng CÔNG ĐOẠN của kỳ đó.</li>
            <li><b>Bấm tiếp công đoạn</b> → xổ từng NGÀY (kèm ô nhập giờ sự cố).</li>
            <li>Tầng công đoạn có nút <b>Mở thẻ</b> → nhảy sang tab Công Đoạn SX để sửa số liệu.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Ý nghĩa cột số liệu</h5>
          <ul>
            <li><b>Giờ HC / Giờ TC</b>: tách từ Bảng bố trí Nhân Sự — công đoạn ghi riêng ca tính giờ một lần mỗi ca, công đoạn không tách ca tính một lần mỗi ngày; ngày nghỉ/lễ đi làm tính toàn TC.</li>
            <li><b>Công suất thực</b> = sản lượng ÷ giờ hiệu dụng (giờ − giờ sự cố).</li>
            <li><b>Hiệu suất</b> = công suất thực ÷ định mức (tuần vắt 2 tháng = bình quân gia quyền theo sản lượng). ≥100% tô xanh, dưới 100% tô cam.</li>
            <li><b>Đạt ≥100%</b> = số công đoạn đạt định mức / số công đoạn tính được hiệu suất.</li>
            <li><b>Nút thắt cổ chai</b> = công đoạn hiệu suất thấp nhất kỳ — nên kiểm tra, xử lý trước.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Mẹo</h5>
          <ul>
            <li>Rê chuột vào <b>tiêu đề từng cột bảng</b> hiện giải thích của cột đó.</li>
            <li>Nút <b>In báo cáo</b> in thông tin chung của TẤT CẢ bộ phận (không kèm biểu đồ 8 kỳ).</li>
          </ul>
        </div>`
    },
    'pv-plan': {
      title: 'Cách Đọc: Kế Hoạch vs Đã Ép (Theo Sản Phẩm)',
      body: `
        <div class="dash-help-sec">
          <h5>Ý nghĩa màu cột</h5>
          <ul>
            <li><b style="color:#7c3aed">■ Tím — Kế hoạch</b> theo tuần của tab Kế Hoạch.</li>
            <li><b style="color:#16a34a">■ Xanh lá — Đã Ép</b> (xuất hàng): lượt Ép Ván + công đoạn Chọn thanh của thẻ Bullig.</li>
            <li><b style="color:#ea580c">■ Cam — Số Lượng Xuất</b> (chỉ ở chế độ <b>Total</b>).</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Thanh công cụ</h5>
          <ul>
            <li><b>m³ / Số lượng</b>: đổi đơn vị nhãn — chiều cao cột vẫn theo m³.</li>
            <li><b>1 tuần / 2 tuần</b>: 2 tuần = CẶP tuần không chồng lắn (tuần lẻ + kế: 33–34, 35–36…).</li>
            <li><b>Total</b>: gộp theo nhóm Bullig · Ván · Khác — kèm sticker <b>"Đạt x%"</b> = Xuất hàng ÷ Kế hoạch.</li>
            <li>Ô tuần / năm + <b>‹ ›</b> để đổi kỳ; <b>rê chuột vào cột</b> hiện số liệu chi tiết.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Tương tác</h5>
          <ul>
            <li>Bấm <b>tên biểu đồ</b> (nút lớn ở tiêu đề) để chuyển sang biểu đồ <b>Khả Năng Đáp Ứng</b>.</li>
            <li>Nút ⤢ xem toàn màn hình (điện thoại / máy tính bảng).</li>
          </ul>
        </div>`
    },
    'pv-cap': {
      title: 'Cách Đọc: Khả Năng Đáp Ứng Kế Hoạch',
      body: `
        <div class="dash-help-sec">
          <h5>Ý nghĩa màu cột</h5>
          <ul>
            <li><b style="color:#16a34a">Xanh</b>: tồn có thể đáp ứng ≥100% kế hoạch tuần.</li>
            <li><b style="color:#d97706">Vàng</b>: thiếu — <b>rê/chạm vào cột</b> để xem nguyên nhân (tooltip liệt kê lý do).</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Cách tính</h5>
          <ul>
            <li>Tồn khả dụng = tồn nan toàn nhóm (Sấy 1 + Sấy 2 + Kho) đã đồng bộ cột TỒN của Bảng Kế Hoạch — gồm thanh chưa chuyển Bào Tinh.</li>
            <li>Cột % = tồn đáp ứng được ÷ kế hoạch tuần; bằng hoặc vượt = chốt được kế hoạch tuần đó.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Điều hướng</h5>
          <ul>
            <li>Cửa sổ hiển thị <b>8 tuần</b>; <b>‹ ›</b> lùi/tiến cả cửa sổ; chọn năm ở thanh công cụ.</li>
            <li>Bấm <b>tên biểu đồ</b> để quay lại <b>Kế Hoạch vs Đã Ép</b>.</li>
          </ul>
        </div>`
    },
    material: {
      title: 'Cách Đọc: Kế Hoạch vs Thực Tế Nguyên Liệu',
      body: `
        <div class="dash-help-sec">
          <h5>Ý nghĩa cột</h5>
          <ul>
            <li><b>Vỏ cột (khung rỗng)</b> = Kế hoạch trung bình/ngày từ bảng Kế Hoạch Nguyên Liệu.</li>
            <li><b>Cột đặc</b> = Thực tế nhập trong ngày (lấp theo tỷ lệ đạt kế hoạch).</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Hình thân cây theo vị trí</h5>
          <ul>
            <li><b>Cây tre</b> (đốt chia theo vạch trục Y) = Xưởng 2 · <b>Ống nứa (vầu/nứa)</b> = Xưởng 1 · <b>Khúc gỗ trơn</b> = Lò hơi.</li>
            <li><b>Dải nền cam nhạt + vạch nét đứt</b> = hôm nay (nếu hôm nay ngoài khung đang xem thì không vẽ).</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Thao tác</h5>
          <ul>
            <li>Rê chuột vào cột hiện kế hoạch / thực tế / tỷ lệ của ngày đó.</li>
            <li>Vuốt ngang biểu đồ hoặc dùng <b>‹ ›</b> để xem thêm ngày; đổi tuần ở ô chọn tuần.</li>
            <li><b>Bấm tên thẻ</b> để chuyển sang <b>Tổng Nhập Mua</b> — tổng khối lượng &amp; tổng tiền chia theo vị trí nhập, lọc Tuần/Tháng/Năm.</li>
          </ul>
        </div>`
    },
    'material-totals': {
      title: 'Cách Đọc: Tổng Nhập Mua Nguyên Liệu',
      body: `
        <div class="dash-help-sec">
          <h5>2 phần của vùng thống kê</h5>
          <ul>
            <li><b>① Tổng Khối Lượng</b>: tổng kg nhập mua trong kỳ (quy đổi thêm tấn), chia theo <b>vị trí nhập</b>.</li>
            <li><b>② Tổng Tiền</b>: tổng thành tiền (đ, quy đổi triệu/tỷ), <b>đơn giá TB đ/kg</b> của từng vị trí và toàn kỳ.</li>
            <li>Mỗi phần có chip 3 vị trí ở trên + bảng chi tiết bên dưới (Lượt · Giá trị · Tỷ trọng).</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Bộ lọc kỳ &amp; cách tính</h5>
          <ul>
            <li>Chọn <b>Tuần / Tháng / Năm</b> rồi bấm <b>‹ ›</b> hoặc chọn kỳ trong ô để đổi kỳ.</li>
            <li><b>Khối lượng</b> = Σ (chỉ số đầu vào − chỉ số đầu ra) của các lần nhập trong kỳ.</li>
            <li><b>Thành tiền</b> = Σ (khối lượng × đơn giá đ/kg); <b>Đơn giá TB</b> = tổng tiền ÷ tổng khối lượng.</li>
            <li>Bản ghi cũ thiếu thành tiền nhưng có đơn giá → tự tính lại; bản ghi có vị trí lạ gom vào dòng <b>Khác / không rõ</b>.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Lưu ý số liệu</h5>
          <ul>
            <li>Chip <b>⚠ N lượt chưa có đơn giá</b> = tổng tiền CHỈ tính các lượt đã có giá (không đoán giá).</li>
            <li>Bản ghi thiếu ngày không được tính vào kỳ (có cảnh báo riêng) — số liệu không bị bỏ im lặng.</li>
            <li>Chế độ xem &amp; kỳ được nhớ theo MÁY, không đẩy lên mây (chỉ là giao diện).</li>
          </ul>
        </div>`
    },
    'zone-basic': {
      title: 'Vùng Cơ Bản — Biểu Đồ Chung',
      body: `
        <div class="dash-help-sec">
          <h5>Là gì?</h5>
          <ul>
            <li>Gom mọi biểu đồ từ tất cả các tab (Công Đoạn, Kế Hoạch, Ép Ván, Nguyên Liệu) — <b>mọi người đều xem được</b>.</li>
            <li>Chip màu trên mỗi thẻ = NGUỒN dữ liệu (tab gốc); biểu đồ vùng Nâng Cao có thêm chip NÂNG CAO.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Thao tác nhanh</h5>
          <ul>
            <li><b>?</b> trên từng biểu đồ = giải thích nhanh biểu đồ đó (nhóm · chỉ số · bộ lọc đang bật).</li>
            <li>Kéo thanh trên tiêu đề thẻ để ĐỔI VỊ TRÍ · ⤢ xem toàn màn hình · ✎ sửa / 🗑 xóa (theo quyền).</li>
            <li><b>+ Tạo Biểu Đồ</b> = dựng biểu đồ mới từ dữ liệu các tab (nguồn · nhóm · chỉ số · bộ lọc).</li>
          </ul>
        </div>`
    },
    'zone-advanced': {
      title: 'Vùng Nâng Cao — Phân Tích Chuyên Sâu',
      body: `
        <div class="dash-help-sec">
          <h5>Quyền truy cập</h5>
          <ul>
            <li>Chỉ <b>Admin</b> và <b>Ban Quản Lý</b> (hoặc người được cấp quyền riêng) thấy nội dung.</li>
            <li>Chưa đủ quyền → khối khóa hướng dẫn Đăng Nhập / Yêu Cầu Quyền.</li>
          </ul>
        </div>
        <div class="dash-help-sec">
          <h5>Nội dung</h5>
          <ul>
            <li>Chứa chỉ số nội bộ, định mức, năng suất nhân viên… — nhạy cảm hơn vùng Cơ Bản.</li>
            <li>Dùng thẻ biểu đồ như vùng Cơ Bản (kéo sắp xếp · ⤢ mở rộng · ? giải thích).</li>
          </ul>
        </div>`
    }
  };

  // Nội dung trợ giúp cho 1 THẺ BIỂU ĐỒ TÙY CHỈNH (key 'chart' + id) — dựng động
  // từ chính chartDef nên luôn khớp bộ lọc ĐANG BẬT hiện trên thẻ đó.
  function chartHelpHtml(chartDef) {
    const tab = getTabDef(chartDef.source || 'kanban');
    return `
      <div class="dash-help-sec">
        <h5>Thông Tin Biểu Đồ</h5>
        <ul>
          <li>Nguồn: <b>${escapeHTML(tab && tab.name ? tab.name : String(chartDef.source || 'kanban'))}</b>${chartDef.width === 'full' ? ' · Khổ rộng' : ''}</li>
          <li>${escapeHTML(chartSubtitleOf(chartDef))}</li>
        </ul>
      </div>
      <div class="dash-help-sec">
        <h5>Đọc & Thao Tác</h5>
        <ul>
          <li>Di chuột vào cột / miếng biểu đồ hiện số liệu + tỷ lệ %.</li>
          <li>Phụ đề thẻ (đã ẩn) = dòng trên — liệt kê nhóm · chỉ số · bộ lọc đang bật.</li>
          <li>Kéo thanh tiêu đề để đổi vị trí thẻ · ⤢ toàn màn hình (điện thoại) · ✎ sửa / 🗑 xóa theo quyền.</li>
        </ul>
      </div>`;
  }

  // Mở modal trợ giúp: key ∈ DASH_HELP, hoặc 'chart' + chartId (biểu đồ tùy chỉnh)
  function openDashHelp(key, chartId) {
    const modal = document.getElementById('modal-dash-help');
    if (!modal) return;
    let title = 'Trợ Giúp Dashboard';
    let html = '';
    if (key === 'chart') {
      const def = (state.customCharts || []).find(c => c.id === chartId);
      if (!def) return;
      title = def.title || 'Biểu Đồ';
      html = chartHelpHtml(def);
    } else {
      const entry = DASH_HELP[key];
      if (!entry) return;
      title = entry.title;
      html = entry.body;
    }
    const tEl = document.getElementById('dash-help-title');
    const bEl = document.getElementById('dash-help-body');
    if (tEl) tEl.textContent = title;
    if (bEl) bEl.innerHTML = html;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'dash-help-title');
    if (!modal.classList.contains('show')) {
      const opener = document.activeElement;
      if (opener && opener !== document.body) {
        let openerId = opener.id;
        if (!openerId) {
          openerId = `dash-help-opener-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          opener.id = openerId;
        }
        modal.setAttribute('data-dash-help-opener', openerId);
      } else if (typeof modal.removeAttribute === 'function') {
        if (typeof modal.removeAttribute === 'function') {
          modal.removeAttribute('data-dash-help-opener');
        }
      }
    }
    modal.classList.add('show');
    const closeBtn = document.getElementById('btn-close-dash-help');
    if (closeBtn) closeBtn.focus();
    try { initLucide(); } catch (e) { /* icon chưa sẵn sàng — nội dung vẫn thấy */ }
  }
  function closeDashHelp() {
    const modal = document.getElementById('modal-dash-help');
    if (!modal) return;
    const wasOpen = modal.classList.contains('show');
    modal.classList.remove('show');
    if (!wasOpen) return;
    const openerId = modal.getAttribute('data-dash-help-opener');
    if (typeof modal.removeAttribute === 'function') {
      modal.removeAttribute('data-dash-help-opener');
    }
    if (!openerId) return;
    const opener = document.getElementById(openerId);
    if (opener && typeof opener.focus === 'function') opener.focus();
  }

export {
  MS_ALL,
  asOptPair,
  BUILDER_SCHEMA,
  DASH_HELP,
  chartSubtitleOf,
  closeChartBuilderModal,
  closeDashHelp,
  collectBuilderFilterVals,
  dashboardSummaryData,
  deleteCustomChart,
  formatChartValue,
  handleChartBuilderSubmit,
  openChartBuilderModal,
  openDashHelp,
  populateBuilderOptions,
  registerChartDataLabelsPlugin,
  renderBuilderFilters,
  renderChartCard,
  renderCustomCharts,
  renderDashboardCharts,
  renderNanInventoryCard,
  nanRatioMonthOptions,
  nanRatioFilteredRecords,
  renderNanRatioLayout,
  renderDashboardZones,
  renderDashboardSummary,
  savedMsSelections,
  setupChartDragAndDrop,
  setupChartResize,
  syncChartMsChecks,
  toggleChartExpand,
  collapseChartCard,
  updateChartBuilderPreview
};