// ═══════════════════════════════════════════════════════════
// js/press.js — tách từ app.js (refactor ES-modules phase 1)
// ═══════════════════════════════════════════════════════════
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from './cloud.js';
import { trackDeleted } from './tombstone.js';
import { collapseChartCard } from './dashboard.js';
import { logDataChange } from './history.js';
import { attRecordOf, attStatusOf, approvedLeaveOn, hrAssignmentsOf, hrEmpById, hrEmpByName, hrPositionsNamesOf, hrPosName, hrShiftCfg, hrSplitHoursHCDate, hrWorkersForPress, hrWorkersForProduct, isPressEpPos, pressPositionPatternFor } from './hr.js';
import { getUniqueNanTypes, getWeekNumber, getYearFromWeek, renderPlanningView, getMaxProductionForProduct, getPlanningTonByWeek, getActualPressedByWeek, getBaoTinhConvertedByWeek, getBaoTinhStockByConversionYear, rateDisplayLabel, rateNanUse, rateUnit } from './planning.js';
import { STORAGE_KEY_PRESS_INVENTORY_ADJUSTMENTS, STORAGE_KEY_PRESS_NOTES, STORAGE_KEY_PRESS_RECORDS, STORAGE_KEY_PV_CHART_MODE, STORAGE_KEY_X2_EP_VAN_RATE, state } from './state.js';
import { safeSetItemWithRecovery } from './storage.js'; // GHI AN TOÀN — tự dọn bản cất cũ khi bộ nhớ đầy (17/11/2026)
import { attachChartPanDrag, escapeHTML, formatDateDDMMYY, getISOWeekString, numRangeText, parseNumRange, shiftBreakdownHtml, shiftGroupRows, shiftOptionsHtml, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf, uiChartWinSize } from './utils.js';

  // =============================================================
  // SẢN LƯỢNG ÉP VÁN (PRESS VIEW)
  // =============================================================
  // Chuyển đổi bản ghi cũ (mảng lines gộp) sang cấu trúc mới (sticks + vanTho tách riêng).
  // Đồng thời XÓA trường "worker" nhập tay cũ — công nhân ép giờ LẤY TỰ ĐỘNG
  // từ phân vị "Ép" theo ngày ở tab Nhân Sự (không còn lưu trong lượt ép).
  function migratePressRecord(r) {
    if (!r) return r;
    if ((!r.sticks || !r.sticks.length) && (!r.vanTho || !r.vanTho.length) && Array.isArray(r.lines)) {
      r.sticks = r.lines.filter(l => l.nanKey).map(l => ({ nanKey: l.nanKey, sticks: l.sticks || 0 }));
      r.vanTho = r.lines.filter(l => l.vtDim || l.vtQty).map(l => ({ vtDim: l.vtDim, vtQty: l.vtQty || 0, ratio: l.ratio || 0 }));
    }
    if (!r.sticks) r.sticks = [];
    if (!r.vanTho) r.vanTho = [];
    const legacyShift = Number(r.shiftIdx);
    r.shiftIdx = Number.isFinite(legacyShift) && legacyShift >= 0 && legacyShift <= 1 ? legacyShift : 0;
    if (r.worker !== undefined) delete r.worker; // dọn dữ liệu công nhân ép nhập tay cũ
    return r;
  }

  function loadPressRecords() {
    const raw = localStorage.getItem(STORAGE_KEY_PRESS_RECORDS);
    if (raw) {
      try { state.pressRecords = JSON.parse(raw).map(migratePressRecord); }
      catch (e) { state.pressRecords = []; }
    } else {
      state.pressRecords = [];
      savePressRecords();
    }
  }

  function savePressRecords() {
    safeSetItemWithRecovery(STORAGE_KEY_PRESS_RECORDS, JSON.stringify(state.pressRecords), 'sản lượng ép ván');
    logDataChange(['pressRecords']);
    firePushSync();
  }

  // ── GHI CHÚ GIẢI TRÌNH THEO NGÀY (sản lượng không đáp ứng) ──
  // Mỗi bản ghi: { id, date: 'YYYY-MM-DD', text, createdAt, updatedAt }
  function loadPressNotes() {
    const raw = localStorage.getItem(STORAGE_KEY_PRESS_NOTES);
    if (raw) {
      try { state.pressNotes = JSON.parse(raw); }
      catch (e) { state.pressNotes = []; }
    } else {
      state.pressNotes = [];
    }
  }

  function savePressNotes() {
    safeSetItemWithRecovery(STORAGE_KEY_PRESS_NOTES, JSON.stringify(state.pressNotes || []), 'ghi chú giải trình ép ván');
    logDataChange(['pressNotes']);
    firePushSync();
  }

  function loadPressInventoryAdjustments() {
    const raw = localStorage.getItem(STORAGE_KEY_PRESS_INVENTORY_ADJUSTMENTS);
    if (!raw) {
      state.pressInventoryAdjustments = [];
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Dữ liệu điều chỉnh tồn ép ván không phải danh sách.');
      state.pressInventoryAdjustments = parsed;
    } catch (err) {
      console.warn('[Press] Không thể nạp điều chỉnh tồn ép ván', err);
      state.pressInventoryAdjustments = [];
      showToast('Không thể nạp dữ liệu điều chỉnh tồn ép ván từ máy.', 'error');
    }
  }

  function savePressInventoryAdjustments() {
    try {
      localStorage.setItem(STORAGE_KEY_PRESS_INVENTORY_ADJUSTMENTS, JSON.stringify(state.pressInventoryAdjustments || []));
    } catch (err) {
      console.error('[Press] Không thể lưu điều chỉnh tồn ép ván', err);
      showToast('Không thể lưu điều chỉnh tồn ép ván trên máy.', 'error');
      return false;
    }
    logDataChange(['pressInventoryAdjustments']);
    firePushSync();
    return true;
  }

  // Map ngày -> nội dung ghi chú (dùng cho biểu đồ & bảng)
  function getPressNotesByDate() {
    const map = new Map();
    (state.pressNotes || []).forEach(n => { if (n.date && n.text) map.set(n.date, n.text); });
    return map;
  }

  // Năm từ chuỗi ngày 'YYYY-MM-DD'
  function getDateYear(dateStr) {
    const y = parseInt(String(dateStr || '').split('-')[0]);
    return isNaN(y) ? new Date().getFullYear() : y;
  }

  // Định dạng ngày hiển thị DD/MM
  // Định dạng số gọn (thanh / m³) — dùng cho thẻ ngày Ép Ván + chip định mức
  const fmtThanh = v => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  // Định dạng thể tích nhỏ (m³) — 1 thanh chỉ ~0,00018 m³ nên cần nhiều chữ số
  const fmtVol = (v, d = 4) => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: d });
  // Định dạng tỷ lệ / số giờ (1 chữ số thập phân) — giờ HC/TC + hiệu suất %
  const fmtRatio = v => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  function fmtDateDM(dateStr) {
    const parts = String(dateStr || '').split('-');
    if (parts.length !== 3) return String(dateStr || '');
    return `${parts[2]}/${parts[1]}`;
  }

  // Đọc chuỗi kích thước '1200×240×18' (nhận cả x, *) -> {l,w,t} hoặc null
  function parseDimString(str) {
    if (!str) return null;
    const norm = String(str).trim().toLowerCase().replace(/[x*]/g, '×');
    const parts = norm.split('×').map(s => parseFloat(s.trim()));
    if (parts.length !== 3 || parts.some(p => isNaN(p) || p <= 0)) return null;
    return { l: parts[0], w: parts[1], t: parts[2] };
  }

  // Thể tích (m³) của một số tấm ván theo chuỗi kích thước mm
  function dimVolume(dimStr, qty) {
    const d = parseDimString(dimStr);
    if (!d) return 0;
    return ((d.l * d.w * d.t) / 1000000000) * (parseFloat(qty) || 0);
  }

  // ─── THỂ TÍCH ĐẦU VÀO ÉP VÁN — TÍNH THEO THANH ĐÃ BÀO TINH (17/10/2026) ──
  // Thanh thực sự đi vào máy ép là thanh ĐÃ QUA BÀO TINH (mỏng/ngắn hơn thanh
  // thô 25–35%), nên thể tích đầu vào phải lấy theo kích thước SAU bào tinh
  // (state.xuong2BaoTinhRecords: inSizeKey = thanh thô → outSizeKey = sau bào
  // tinh, qtyOk = số thanh đạt). Ô đầu vào ghi NHIỀU cỡ (VD
  // "1250 x 22 x 10 ; 1250 x 22 x 8") thì thể tích = TỔNG thể tích các cỡ —
  // chia đều số lượng cho các cỡ vì mỗi dòng chỉ có 1 ô Số lượng.

  // Tách ô ghi nhiều cỡ (';' ',' '+') → [{ dim, unitVol }] (bỏ cụm không hợp lệ)
  function parseDimListLoose(str) {
    const raw = String(str || '').trim();
    if (!raw) return [];
    const seen = new Set();
    const out = [];
    raw.split(/[;,]/).forEach(part => {
      const norm = part.trim().toLowerCase().replace(/[x*]/g, '×').replace(/\s+/g, '');
      if (!norm) return;
      const nums = norm.split('×').map(s => parseFloat(s));
      if (nums.length !== 3 || nums.some(n => isNaN(n) || n <= 0)) return;
      const key = nums.join('×');
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ dim: key, unitVol: (nums[0] * nums[1] * nums[2]) / 1000000000 });
    });
    return out;
  }

  // Các cỡ SAU BÀO TINH tương ứng 1 cỡ thanh thô (gộp theo outSizeKey, nhiều
  // nhất trước). BỎ "Bào thanh" (đầu vào của nó là thành phẩm Ép Ván, không
  // phải nan chờ ép) — giống quy ước của getBaoTinhStockByNanKey.
  function pressBaoTinhOutOfStick(key) {
    const wanted = normalizeStickKey(key);
    if (!wanted || !parseDimString(wanted)) return [];
    const byOut = new Map();
    (Array.isArray(state.xuong2BaoTinhRecords) ? state.xuong2BaoTinhRecords : []).forEach(r => {
      if (!r || r.kind === 'bao_thanh') return;
      if (normalizeStickKey(r.inSizeKey) !== wanted) return;
      const outKey = normalizeStickKey(r.outSizeKey);
      const ok = Number(r.qtyOk) || 0;
      if (!parseDimString(outKey) || ok <= 0) return;
      const cur = byOut.get(outKey) || { outKey, qtyOk: 0 };
      cur.qtyOk += ok;
      byOut.set(outKey, cur);
    });
    return [...byOut.values()]
      .map(o => Object.assign({}, o, { unitVol: dimVolume(o.outKey, 1) }))
      .filter(o => o.unitVol > 0)
      .sort((a, b) => b.qtyOk - a.qtyOk);
  }

  // Thể tích 1 thanh của ô đầu vào: cỡ thô → bình quân GIA QUYỀN theo qtyOk
  // của các cỡ sau bào tinh; không có lượt Bào tinh → dùng chính cỡ đã ghi
  // (ván thô đã ép trước, mã A1, dữ liệu cũ). Ô nhiều cỡ → bình quân các cỡ.
  function pressStickUnitVolOf(key) {
    const segs = parseDimListLoose(key);
    if (!segs.length) return 0;
    let sum = 0;
    segs.forEach(seg => {
      const outs = pressBaoTinhOutOfStick(seg.dim);
      if (!outs.length) { sum += seg.unitVol; return; }
      const totQty = outs.reduce((s, o) => s + o.qtyOk, 0);
      const wVol = outs.reduce((s, o) => s + o.unitVol * o.qtyOk, 0);
      sum += totQty > 0 ? (wVol / totQty) : seg.unitVol;
    });
    return sum / segs.length;
  }

  // Tổng thể tích ĐẦU VÀO của 1 lượt ép (theo thanh đã bào tinh)
  function pressInputVolumeOf(r) {
    if (!r) return 0;
    return (r.sticks || []).reduce((s, x) =>
      s + pressStickUnitVolOf(x && x.nanKey) * (Number(x && x.sticks) || 0), 0);
  }

  // Cơ sở tính m³ của lượt: vanTho | thanhPham | dauVao | none (để in chip)
  function pressRecordVolumeBasisOf(r) {
    if (!r) return 'none';
    const vt = (r.vanTho || []).reduce((s, l) => s + dimVolume(l.vtDim, l.vtQty), 0);
    if (vt > 0) return 'vanTho';
    if (dimVolume(r.fpDim, r.finishedQty) > 0) return 'thanhPham';
    return pressInputVolumeOf(r) > 0 ? 'dauVao' : 'none';
  }

  // Tồn thanh ĐÃ BÀO (thẻ Bào Tinh — xuong2BaoTinhRecords) theo kích thước ĐẦU VÀO,
  // dùng cho gợi ý đầu vào Ép Ván ("tồn BT"). Thay logic cũ đếm lô stage bao_tinh
  // (cột Kanban đã xóa); chỉ tính loại bào tinh / hạ cấp — thanh đạt (qtyOk) của
  // lượt nào thì còn góp gợi ý.
  // RIÊNG "Bào thanh" BỊ LOẠI: đầu vào của nó nay là THÀNH PHẨM Ép Ván (thanh BTP
  // lấy từ khối "Ván Thô Tạo Ra") chứ KHÔNG phải nan chờ ép → nếu cộng vào đây sẽ
  // gợi ý sai "tồn BT" cho form Ép Ván.
  function getBaoTinhStockByNanKey() {
    const stock = {};
    (Array.isArray(state.xuong2BaoTinhRecords) ? state.xuong2BaoTinhRecords : []).forEach(r => {
      if (!r || r.kind === 'bao_thanh') return;
      const key = String(r.inSizeKey || '').trim();
      const ok = Number(r.qtyOk) || 0;
      if (!key || ok <= 0) return;
      stock[key] = (stock[key] || 0) + ok;
    });
    return stock;
  }

  // Tổng số thành phẩm ĐÃ ÉP cho một kế hoạch (cùng năm + cùng tuần + cùng sản phẩm)
  function getPressedQtyForPlan(yearNum, weekNum, productId) {
    return state.pressRecords.reduce((sum, r) => {
      const ry = r.year || getDateYear(r.date);
      if (ry !== parseInt(yearNum)) return sum;
      if (getWeekNumber(r.week) !== parseInt(weekNum)) return sum;
      if (r.productId !== productId) return sum;
      return sum + (parseFloat(r.finishedQty) || 0);
    }, 0);
  }

  // Danh sách sản phẩm (thành phẩm) theo kế hoạch của một tuần trong năm
  function getPressProductsForWeek(yearNum, weekNum) {
    return state.planningItems
      .filter(p => {
        const py = p.year || getYearFromWeek(p.week);
        return py === parseInt(yearNum) && getWeekNumber(p.week) === parseInt(weekNum);
      })
      .map(p => {
        const rate = state.materialRates.find(r => r.id === p.productId);
        return { planId: p.id, productId: p.productId, name: rate ? rate.product : 'Sản phẩm đã xóa', planQty: p.qty || 0 };
      });
  }

  // Kích thước thành phẩm suy ra trực tiếp từ tên sản phẩm (VD: 'Ván 1200x382x12' -> '1200×382×12')
  function computeFpDimFromProduct(productId) {
    const rate = state.materialRates.find(r => r.id === productId);
    if (!rate) return '';
    const m = String(rate.product || '').match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i);
    if (!m) return '';
    const nums = m.slice(1, 4).map(s => parseFloat(String(s).replace(',', '.')));
    if (nums.some(n => isNaN(n) || n <= 0)) return '';
    return nums.join('×');
  }

  // Xây HTML cho một dòng ĐẦU VÀO (thanh thô từ Bào Tinh HOẶC ván thô đã ép
  // trước đó) — ô loại là ô nhập tự do kèm danh sách gợi ý (datalist):
  // gõ kí tự sẽ lọc danh sách và cho chọn nhanh loại đã có.
  // Dưới mỗi dòng: dòng gợi ý KÍCH THƯỚc SAU BÀO TINH + SL đạt tồn từ Bào Tinh
  // (VD chọn 1250x22x7 -> hiện 1250x20x5 + 1.000 thanh).
  // Ô SỐ LƯỢNG: 1 cỡ → 1 ô như cũ; ghi NHIỀU cỡ (tách ';' ',') → danh sách
  // .ps-qty-list gồm N ô số lượng RIÊNG từng cỡ (dựng bởi syncPressStickQtyInputs).
  function buildPressStickHTML(idx, stick = {}) {
    return `
      <div class="press-line-row" data-stick-idx="${idx}">
        <div class="press-line-head">
          <span class="press-line-no"><i data-lucide="layers" style="width:11px;height:11px;"></i> Đầu vào #${idx + 1}</span>
          <button type="button" class="press-line-remove" onclick="app.removePressStick(this)" title="Bo loai nay"><i data-lucide="x"></i></button>
        </div>
        <div class="press-line-grid">
          <label class="pl-field"><span>Loại thanh / ván thô</span>
            <input type="text" class="ps-nan" list="press-input-type-list" placeholder="VD: 1250x18x7 hoặc 1250x24x8 ; 1250x24x10" title="Gõ để lọc loại đã có. Ghi NHIỀU CỠ cách nhau dấu ; (VD 1250x24x8 ; 1250x24x10) → hiện ô số lượng riêng từng cỡ." value="${escapeHTML(stick.nanKey || '')}">
          </label>
          <div class="pl-field ps-qty-field">
            <span class="ps-qty-label">Số lượng</span>
            <input type="number" class="ps-sticks" min="0" step="1" inputmode="numeric" placeholder="VD: 4800" value="${stick.sticks || ''}">
            <div class="ps-qty-list" hidden></div>
          </div>
        </div>
        <div class="ps-bt-hint">${pressStickInfoHtml(stick.nanKey || '', stick.sticks || 0)}</div>
      </div>`;
  }


  // Xây HTML cho một dòng VÁN THÔ tạo ra (kích thước + số lượng + tỷ lệ)
  function buildPressLineHTML(idx, line = {}) {
    return `
      <div class="press-line-row" data-line-idx="${idx}">
        <div class="press-line-head">
          <span class="press-line-no"><i data-lucide="box" style="width:11px;height:11px;"></i> Ván thô #${idx + 1}</span>
          <button type="button" class="press-line-remove" onclick="app.removePressLine(this)" title="Bỏ loại này"><i data-lucide="x"></i></button>
        </div>
        <div class="press-line-grid">
          <label class="pl-field"><span>Kích thước ván thô (mm)</span>
            <input type="text" class="pl-vtdim" placeholder="VD: 1220×2440×9" value="${escapeHTML(line.vtDim || '')}">
          </label>
          <label class="pl-field"><span>Số lượng ván thô</span>
            <input type="number" class="pl-vtqty" min="0" step="1" inputmode="numeric" placeholder="VD: 30" value="${line.vtQty || ''}">
          </label>
        </div>
      </div>`;
  }

  // Thêm một dòng đầu vào (tối đa 6 — đủ khi 1 dòng tách ra nhiều cỡ)
  function addPressStick(stick = {}) {
    const container = document.getElementById('press-sticks');
    if (!container) return;
    if (container.querySelectorAll('.press-line-row').length >= 6) {
      showToast('Tối đa 6 dòng đầu vào cho mỗi lượt ép!', 'error');
      return;
    }
    container.insertAdjacentHTML('beforeend', buildPressStickHTML(container.querySelectorAll('.press-line-row').length, stick));
    const row = container.lastElementChild;
    if (row) syncPressStickQtyInputs(row); // dữ liệu cũ nhiều cỡ → tách ô số lượng từng cỡ
    updatePressRemoveButtons();
    initLucide();
  }

  // Xóa một dòng thanh thô
  function removePressStick(btn) {
    const row = btn.closest('.press-line-row');
    if (row) row.remove();
    document.querySelectorAll('#press-sticks .press-line-row').forEach((r, i) => {
      const noEl = r.querySelector('.press-line-no');
      if (noEl) noEl.innerHTML = `<i data-lucide="layers" style="width:11px;height:11px;"></i> Đầu vào #${i + 1}`;
    });
    updatePressRemoveButtons();
    initLucide();
  }

  // Thêm một loại ván thô vào modal (tối đa 3)
  function addPressLine(line = {}) {
    const container = document.getElementById('press-lines');
    if (!container) return;
    if (container.querySelectorAll('.press-line-row').length >= 3) {
      showToast('Tối đa 3 loại ván thô cho mỗi lượt ép!', 'error');
      return;
    }
    container.insertAdjacentHTML('beforeend', buildPressLineHTML(container.querySelectorAll('.press-line-row').length, line));
    updatePressRemoveButtons();
    initLucide();
    recalcPressQuantities();
  }

  // Xóa một dòng ván thô
  function removePressLine(btn) {
    const row = btn.closest('.press-line-row');
    if (row) row.remove();
    document.querySelectorAll('#press-lines .press-line-row').forEach((r, i) => {
      const noEl = r.querySelector('.press-line-no');
      if (noEl) noEl.innerHTML = `<i data-lucide="box" style="width:11px;height:11px;"></i> Ván thô #${i + 1}`;
    });
    updatePressRemoveButtons();
    initLucide();
    recalcPressQuantities();
  }

  // Ẩn nút xóa khi mỗi danh sách chỉ còn 1 dòng
  function updatePressRemoveButtons() {
    ['#press-sticks', '#press-lines'].forEach(sel => {
      const rows = document.querySelectorAll(sel + ' .press-line-row');
      rows.forEach(r => {
        const btn = r.querySelector('.press-line-remove');
        if (btn) btn.style.display = rows.length <= 1 ? 'none' : '';
      });
    });
  }

  // Đọc dữ liệu các dòng VÁN THÔ từ modal (chuẩn hóa kích thước "x"/"*" → "×")
  function collectPressLines() {
    const lines = [];
    document.querySelectorAll('#press-lines .press-line-row').forEach(row => {
      lines.push({
        vtDim: normalizeStickKey(row.querySelector('.pl-vtdim')?.value),
        vtQty: parseFloat(row.querySelector('.pl-vtqty')?.value) || 0
      });
    });
    return lines;
  }

  // Đọc dữ liệu các dòng ĐẦU VÀO từ modal (thanh thô hoặc ván thô đã ép trước đó).
  // Ô NHIỀU CỠ (có N ô số lượng riêng) → tách thành N phần tử `sticks` (mỗi cỡ 1
  // dòng, số lượng riêng) để Trace/Excel và lần Sửa sau đọc đúng từng cỡ.
  function collectPressSticks() {
    const arr = [];
    document.querySelectorAll('#press-sticks .press-line-row').forEach(row => {
      const raw = normalizeStickKey(row.querySelector('.ps-nan')?.value);
      const segs = parseDimListLoose(row.querySelector('.ps-nan')?.value);
      const sizes = (segs.length >= 2 && row.querySelectorAll) ? readPressSizeQtys(row) : [];
      if (sizes.length >= 2) {
        const picked = sizes.filter(s => s && s.dim && s.qty > 0);
        if (picked.length) picked.forEach(s => arr.push({ nanKey: s.dim, sticks: s.qty }));
        else arr.push({ nanKey: raw, sticks: 0 }); // để validate báo "số lượng phải lớn hơn 0"
        return;
      }
      arr.push({
        nanKey: raw,
        sticks: parseFloat(row.querySelector('.ps-sticks')?.value) || 0
      });
    });
    return arr;
  }

  // Điền dropdown thành phẩm theo kế hoạch của tuần của ngày đang chọn
  function refreshPressProductSelect(keepId = '') {
    const sel = document.getElementById('press-product');
    if (!sel) return;
    const dateVal = document.getElementById('press-date')?.value;
    if (!dateVal) {
      sel.innerHTML = '<option value="">-- Chọn ngày để xem sản phẩm --</option>';
      return;
    }
    const yearNum = getDateYear(dateVal);
    const weekNum = getWeekNumber(getISOWeekString(dateVal));
    const products = getPressProductsForWeek(yearNum, weekNum);
    if (products.length === 0) {
      sel.innerHTML = `<option value="">-- Tuần ${weekNum}/${yearNum} chưa có kế hoạch --</option>`;
      return;
    }
    sel.innerHTML = '<option value="">-- Chọn thành phẩm --</option>' +
      products.map(p => `<option value="${p.productId}" data-plan-qty="${p.planQty}" ${p.productId === keepId ? 'selected' : ''}>${escapeHTML(p.name)} (KH: ${p.planQty.toLocaleString('vi-VN')} tấm)</option>`).join('');
  }

  // Tính số lượng thành phẩm từ các dòng "Ván Thô Tạo Ra" theo THỂ TÍCH:
  //   SL = floor( tổng thể tích ván thô đã ép ÷ thể tích 1 thành phẩm )
  // (Trường "tỷ lệ" đã bỏ — quy đổi hoàn toàn theo kích thước hai bên;
  //  các dòng kích thước không hợp lệ được bỏ qua, không làm hỏng cả phép tính.)
  function computeFinishedQtyFromLines(lines, fpDimStr) {
    const fp = parseDimString(fpDimStr);
    if (!fp) return 0;
    const active = (lines || []).filter(l => (parseFloat(l.vtQty) || 0) > 0);
    if (active.length === 0) return 0;
    // Tính trong miền mm³ nguyên để tránh sai số thập phân (chia hết phải ra đúng số nguyên)
    const vtVolMm3 = active.reduce((sum, l) => {
      const d = parseDimString(l.vtDim);
      return d ? sum + d.l * d.w * d.t * (parseFloat(l.vtQty) || 0) : sum;
    }, 0);
    const fpVolMm3 = fp.l * fp.w * fp.t;
    if (vtVolMm3 <= 0 || fpVolMm3 <= 0) return 0;
    return Math.floor(vtVolMm3 / fpVolMm3 + 1e-9);
  }

  // Form nhập liệu DUY NHẤT cho lượt ép — không phân loại:
  // - "Ván Thô Tạo Ra" không nhập  → thể tích ván thô = 0
  // - Thành Phẩm không chọn        → thể tích thành phẩm = 0
  // - SL thành phẩm tự chọn nguồn tính: ưu tiên "Ván Thô Tạo Ra" (nếu có nhập
  //   số lượng), không thì tính từ ván thô ĐÃ ÉP TRƯỚC ĐÓ ở phần đầu vào.

  // Chuẩn hóa key đầu vào: nếu là kích thước (l×w×t) thì đồng nhất dấu '×',
  // nếu là mã thường (VD: A1) thì giữ nguyên
  function normalizeStickKey(str) {
    const raw = String(str || '').trim();
    if (!raw) return '';
    const norm = raw.toLowerCase().replace(/[x*]/g, '×');
    return parseDimString(norm) ? norm : raw;
  }

  // Các kích thước ván thô đã từng có ở các lượt ép trước.
  // Dùng chuẩn DIM canonical (l×w×t) để khớp cả dấu x/* và dấu ×.
  function pressKnownVanThoInputKeysOf(records = state.pressRecords) {
    const keys = new Set();
    (Array.isArray(records) ? records : []).forEach(r => {
      (r && Array.isArray(r.vanTho) ? r.vanTho : []).forEach(line => {
        const segs = parseDimListLoose(line && line.vtDim);
        segs.forEach(seg => {
          if ((Number(line.vtQty) || 0) > 0) keys.add(seg.dim);
        });
      });
    });
    return [...keys];
  }

  // Phân loại 1 lượt ép trên cột trái của biểu đồ Ép Ván:
  // t2 — có đầu ra ván thô dương (không xếp sang t1 dù lượt đó cũng có TP)
  // t1 — không có ván thô và TP dương; đầu vào không chứa kích thước ván thô đã ghi
  // t3 — không có ván thô và TP dương; đầu vào chứa ít nhất 1 kích thước ván thô đã ghi
  function pressRecordChartClassificationOf(r, records = state.pressRecords) {
    if (!r) return '';
    const vt = (r.vanTho || []).reduce((s, l) => s + dimVolume(l.vtDim, l.vtQty), 0);
    if (vt > 0) return 't2';

    const fp = dimVolume(r.fpDim, r.finishedQty);
    if (fp > 0) {
      const knownKeys = pressKnownVanThoInputKeysOf(records);
      const hasKnownVanThoInput = (r.sticks || []).some(s => {
        if (!s || !s.nanKey) return false;
        return parseDimListLoose(s.nanKey).some(seg => knownKeys.includes(seg.dim));
      });
      return hasKnownVanThoInput ? 't3' : 't1';
    }

    // Giữ ngữ nghĩa cũ cho lượt không khai đầu ra: thể tích đầu vào vẫn thuộc BTP sang TP.
    return 't3';
  }

  // GỢI Ý KÍCH THƯỚC SAU BÀO TINH + TỒN ĐẠT dưới mỗi dòng ĐẦU VÀO:
  // chọn thanh thô 1250x22x7 → hiện dòng 1250x20x5 (Kích thước sau bào tinh)
  // + số lượng đạt tồn từ Bào Tinh. Số liệu đọc từ state.xuong2BaoTinhRecords
  // theo inSizeKey (cùng nguồn với getBaoTinhStockByNanKey).
  function pressBaoTinhHintOf(rawKey) {
    const key = normalizeStickKey(rawKey);
    if (!key || !parseDimString(key)) return '';
    const outs = pressBaoTinhOutOfStick(key);
    if (!outs.length) return '';
    const fmtN = n => Number(n || 0).toLocaleString('vi-VN');
    return outs.map(o =>
      '<div class="ps-bt-hint-line">' + escapeHTML(o.outKey) + ' (Kích thước sau bào tinh) · <strong>' + fmtN(o.qtyOk) + '</strong> thanh (SL đạt tồn từ Bào Tinh)</div>'
    ).join('');
  }

  // Khối thông tin dưới mỗi dòng ĐẦU VÀO:
  //   dòng 1 = cỡ thanh thô đã ghi (+ thể tích 1 thanh khi chỉ 1 cỡ)
  //   dòng 2 = cỡ SAU BÀO TINH tương ứng + tồn BT (chưa có → cảnh báo)
  //   dòng 3 = thể tích ĐẦU VÀO:
  //     • qty là MẢNG {dim, qty} (ô nhiều cỡ, SL riêng từng cỡ) → mỗi cỡ 1 dòng
  //       "1250×24×8 × 1.000 = 0,24 m³" + TỔNG = Σ các cỡ
  //     • qty là SỐ (dữ liệu cũ 1 ô nhiều cỡ) → chia đều các cỡ, ghi rõ "ước tính"
  function pressStickInfoHtml(key, qty) {
    const raw = String(key || '').trim();
    if (!raw) {
      return '<div class="ps-bt-line ps-bt-empty">Chọn loại thanh thô / ván thô để xem cỡ sau bào tinh và thể tích đầu vào.</div>';
    }
    const segs = parseDimListLoose(raw);
    if (!segs.length) {
      return `<div class="ps-bt-line ps-bt-warn">Mã "${escapeHTML(raw)}" không phải kích thước (D×R×D) — không tính được thể tích.</div>`;
    }
    const isBoard = segs.every(s => s.unitVol >= 0.0015); // ≥ 0,0015 m³/thanh = tấm ván thô
    const rawLabel = segs.map(s => escapeHTML(s.dim)).join(' + ');
    const unitTxt = segs.length === 1 ? ` <em>· 1 thanh = ${fmtVol(segs[0].unitVol, 6)} m³</em>` : '';
    const line1 = `<div class="ps-bt-line ps-bt-raw"><span class="ps-bt-k">${isBoard ? 'Ván thô' : 'Thanh thô'}</span> <strong>${rawLabel}</strong>${unitTxt}</div>`;
    // Cỡ sau bào tinh: gộp mọi cỡ của mọi đoạn trong ô
    const outs = [];
    segs.forEach(seg => pressBaoTinhOutOfStick(seg.dim).forEach(o => {
      const cur = outs.find(x => x.outKey === o.outKey);
      if (cur) cur.qtyOk += o.qtyOk;
      else outs.push({ outKey: o.outKey, qtyOk: o.qtyOk });
    }));
    const line2 = outs.length
      ? `<div class="ps-bt-line ps-bt-out"><span class="ps-bt-k">Sau bào tinh</span> ${outs.map(o => `<strong>${escapeHTML(o.outKey)}</strong> <em>· tồn BT ${o.qtyOk.toLocaleString('vi-VN')} thanh</em>`).join(' · ')}</div>`
      : '<div class="ps-bt-line ps-bt-warn">Chưa có lượt Bào tinh cho cỡ này — tạm tính theo kích thước đã ghi.</div>';

    // (A) Ô NHIỀU CỠ có số lượng RIÊNG từng cỡ → cộng thể tích từng cỡ
    const list = Array.isArray(qty) ? qty.filter(it => it && it.dim) : null;
    if (list && list.length >= 2) {
      let total = 0;
      const rows = list.map(it => {
        const q = Number(it.qty) || 0;
        if (q <= 0) return '';
        const outs1 = pressBaoTinhOutOfStick(it.dim);
        const vol = pressStickUnitVolOf(it.dim) * q;
        total += vol;
        const outTxt = outs1.length ? ` <em>(sau bào tinh ${escapeHTML(outs1[0].outKey)})</em>` : '';
        return `<div class="ps-bt-line ps-bt-size"><strong>${escapeHTML(it.dim)}</strong> × ${q.toLocaleString('vi-VN')} = <strong>${fmtVol(vol, 4)} m³</strong>${outTxt}</div>`;
      }).join('');
      const totalLine = total > 0
        ? `<div class="ps-bt-line ps-bt-vol">Tổng thể tích đầu vào ≈ <strong>${fmtVol(total, 4)} m³</strong></div>`
        : '';
      return line1 + line2 + rows + totalLine;
    }

    // (B) 1 cỡ, hoặc dữ liệu cũ chỉ có TỔNG số lượng → chia đều (ước tính)
    const q = Number(qty) || 0;
    const vol = pressStickUnitVolOf(raw) * q;
    let line3 = '';
    if (q > 0 && vol > 0) {
      const est = segs.length >= 2
        ? ` <em class="ps-bt-est">≈ ước tính — chia đều ${segs.length} cỡ (dữ liệu cũ; nhập lại số từng cỡ để chính xác)</em>`
        : (outs.length ? ' <em>(tính theo thanh đã bào tinh)</em>' : '');
      line3 = `<div class="ps-bt-line ps-bt-vol">Thể tích đầu vào ≈ <strong>${fmtVol(vol, 4)} m³</strong>${est}</div>`;
    }
    return line1 + line2 + line3;
  }

  // Thể tích đầu vào của 1 dòng: qty là MẢNG {dim, qty} (SL riêng từng cỡ) hoặc SỐ
  function pressStickVolOf(key, qty) {
    if (Array.isArray(qty)) {
      return qty.reduce((s, it) => s + (it && it.dim ? pressStickUnitVolOf(it.dim) * (Number(it.qty) || 0) : 0), 0);
    }
    return pressStickUnitVolOf(key) * (Number(qty) || 0);
  }

  // Đọc N ô số lượng riêng từng cỡ của 1 dòng đầu vào
  function readPressSizeQtys(row) {
    if (!row || !row.querySelectorAll) return [];
    return [...row.querySelectorAll('.ps-size-qty')].map(i => ({
      dim: i.getAttribute('data-size'),
      qty: parseFloat(i.value) || 0
    }));
  }

  // Đồng bộ ô SỐ LƯỢNG theo danh sách cỡ đang ghi:
  //   1 cỡ  → ô Số lượng chung (như cũ)
  //   ≥2 cỡ → N ô số lượng RIÊNG từng cỡ (mặc định chia đều tổng cũ nếu có)
  // Chỉ dựng lại khi DANH SÁCH CỠ ĐỔI (giữ giá trị đã nhập, không mất focus).
  function syncPressStickQtyInputs(row) {
    if (!row || !row.querySelector) return;
    const inp = row.querySelector('.ps-nan');
    const listEl = row.querySelector('.ps-qty-list');
    const totalInp = row.querySelector('.ps-sticks');
    const labelEl = row.querySelector('.ps-qty-label');
    if (!listEl || !totalInp) return;
    const segs = parseDimListLoose(inp ? inp.value : '');
    const sig = segs.map(s => s.dim).join('|');
    if (row.dataset && row.dataset.sizeSig === sig) return;
    const prev = {};
    const prevList = [];
    (row.querySelectorAll ? [...row.querySelectorAll('.ps-size-qty')] : []).forEach(i => {
      const q = parseFloat(i.value) || 0;
      prev[i.getAttribute('data-size')] = q;
      prevList.push(q);
    });
    const legacyTotal = parseFloat(totalInp.value) || 0;
    if (row.dataset) row.dataset.sizeSig = sig;
    if (segs.length < 2) {
      listEl.hidden = true;
      listEl.innerHTML = '';
      totalInp.hidden = false;
      if (labelEl) labelEl.textContent = 'Số lượng';
      const prevSum = Object.keys(prev).reduce((s, k) => s + (prev[k] || 0), 0);
      if (prevSum > 0) totalInp.value = String(prevSum); // nhiều cỡ → 1 cỡ: cộng dồn
      return;
    }
    const base = Math.floor(legacyTotal / segs.length);
    const rem = legacyTotal - base * segs.length;
    const estNote = legacyTotal > 0 && Object.keys(prev).length === 0;
    listEl.innerHTML = segs.map((s, i) => {
      const has = Object.prototype.hasOwnProperty.call(prev, s.dim);
      // giữ số đã nhập: ưu tiên khớp theo cỡ, không khớp thì theo ĐÚNG VỊ TRÍ
      // (người dùng sửa ký tự cỡ nhưng số lượng vẫn giữ), cuối cùng mới chia đều
      const v = has ? prev[s.dim]
        : (prevList.length === segs.length ? prevList[i]
          : (legacyTotal > 0 ? base + (i < rem ? 1 : 0) : ''));
      return `<label class="ps-size-qty-row"><span class="ps-size-label">${escapeHTML(s.dim)}</span>`
        + `<input type="number" class="ps-size-qty" data-size="${escapeHTML(s.dim)}" min="0" step="1" inputmode="numeric" placeholder="SL thanh" value="${v === '' ? '' : v}"></label>`;
    }).join('') + (estNote
      ? '<div class="ps-qty-note">Chia đều tổng cũ — sửa lại số từng cỡ nếu thực tế khác nhau.</div>'
      : '');
    listEl.hidden = false;
    totalInp.hidden = true;
    if (labelEl) labelEl.textContent = 'Số lượng (từng cỡ)';
  }

  // Vẽ lại thông tin dưới mọi ô đầu vào + tổng thể tích đầu vào của lượt
  // (gọi sau khi thêm dòng / mở modal sửa / gõ loại hoặc số lượng).
  function refreshPressStickHints() {
    const rows = document.querySelectorAll ? document.querySelectorAll('#press-sticks .press-line-row') : [];
    let total = 0;
    (rows || []).forEach(row => {
      const inp = row.querySelector ? row.querySelector('.ps-nan') : null;
      syncPressStickQtyInputs(row);
      const segs = parseDimListLoose(inp ? inp.value : '');
      const list = segs.length >= 2 ? readPressSizeQtys(row) : null;
      const qty = (list && list.length >= 2) ? list : (parseFloat(row.querySelector('.ps-sticks')?.value) || 0);
      const box = row.querySelector ? row.querySelector('.ps-bt-hint') : null;
      if (box) box.innerHTML = pressStickInfoHtml(inp ? inp.value : '', qty);
      total += pressStickVolOf(inp ? inp.value : '', qty);
    });
    const totalEl = document.getElementById('press-input-vol-total');
    if (totalEl) {
      totalEl.innerHTML = total > 0
        ? `Tổng thể tích đầu vào ≈ <strong>${fmtVol(total, 4)} m³</strong> <em>(tính theo thanh đã bào tinh)</em>`
        : '';
    }
  }


  // Điền danh sách gợi ý cho ô "Loại" của dòng đầu vào (gõ kí tự để lọc):
  // các loại thanh (Bào Tinh / định mức, kèm tồn BT) + các VÁN THÔ ĐÃ ÉP
  // TRƯỚC ĐÓ (tổng hợp từ các lượt ép, kèm tổng số tấm đã ép).
  function populatePressInputTypeList() {
    const dl = document.getElementById('press-input-type-list');
    if (!dl) return;
    const items = new Map(); // value -> mô tả
    const btStock = getBaoTinhStockByNanKey();
    getUniqueNanTypes().forEach(n => {
      if (!items.has(n.key)) {
        const stock = btStock[n.key] || 0;
        items.set(n.key, `thanh · tồn BT: ${stock.toLocaleString('vi-VN')}`);
      }
    });
    const vtTotals = {};
    state.pressRecords.forEach(r => (r.vanTho || []).forEach(l => {
      const k = normalizeStickKey(l.vtDim);
      if (k) vtTotals[k] = (vtTotals[k] || 0) + (parseFloat(l.vtQty) || 0);
    }));
    Object.keys(vtTotals).sort().forEach(k => {
      if (!items.has(k)) items.set(k, `ván thô đã ép · ${vtTotals[k].toLocaleString('vi-VN')} tấm`);
    });
    // Các loại thanh đã từng dùng ở các lượt ép trước (kể cả mã riêng như A1)
    state.pressRecords.forEach(r => (r.sticks || []).forEach(s => {
      const k = normalizeStickKey(s.nanKey);
      if (k && !items.has(k) && !vtTotals[k]) items.set(k, 'thanh · đã dùng ở lượt ép trước');
    }));
    dl.innerHTML = [...items.entries()].map(([v, label]) =>
      `<option value="${escapeHTML(v)}">${escapeHTML(label)}</option>`).join('');
  }

  // SL thành phẩm từ các dòng ĐẦU VÀO (khi không nhập "Ván Thô Tạo Ra"):
  // chỉ các dòng là KÍCH THƯỚC ván thô (l×w×t) — tức ván thô đã ép trước đó —
  // mới dùng để tính, quy đổi theo thể tích.
  function computeFinishedQtyFromInputs(sticks, fpDimStr) {
    const lines = (sticks || [])
      .filter(s => s.nanKey && s.sticks > 0 && parseDimString(s.nanKey))
      .map(s => ({ vtDim: s.nanKey, vtQty: s.sticks }));
    return computeFinishedQtyFromLines(lines, fpDimStr);
  }

  // Đồng bộ form khi nhập dòng thành phần: KHÔNG còn tự quy đổi số lượng
  // thành phẩm (người dùng nhập tay ô Số Lượng TP) — chỉ gợi ý keo/phụ gia
  // theo định mức × số đã nhập + vẽ lại tick xanh các cụm.
  function recalcPressQuantities() {
    suggestPressMaterialFields(false);
    refreshPressSecChecks();
  }


  // Gợi ý keo/phụ gia theo định mức x số lượng thành phẩm
  // (Kích thước thành phẩm lấy trực tiếp từ tên sản phẩm, không cần nhập.
  //  KHỐI "SẢN LƯỢNG TỐI ĐA" ĐÃ BỊ LOẠI BỎ — nó quét toàn bộ kế hoạch +
  //  lượt ép theo TỪNG keystroke, làm chậm tốc độ nhập dữ liệu.)
  function suggestPressMaterialFields(force = false) {
    const productId = document.getElementById('press-product')?.value;
    const glueInput = document.getElementById('press-glue');
    const additiveInput = document.getElementById('press-additive');
    if (!productId) return;
    const rate = state.materialRates.find(r => r.id === productId);
    if (!rate) return;

    const qty = parseFloat(document.getElementById('press-fp-qty')?.value) || 0;
    [[glueInput, rate.glue], [additiveInput, rate.additive]].forEach(([inp, perUnit]) => {
      if (!inp) return;
      const manual = inp.getAttribute('data-manual') === '1';
      if (force || !manual) inp.value = ((perUnit || 0) * qty).toFixed(2);
    });
  }
  // Tên keo / phụ gia đã dùng ở các lượt ép trước (datalist gợi ý khi gõ)
  function pressChemNameOptions(field) {
    const seen = [];
    (state.pressRecords || []).forEach(r => {
      const v = (r && r[field] ? String(r[field]) : '').trim();
      if (v && !seen.includes(v)) seen.push(v);
    });
    return seen;
  }
  function populatePressChemNameLists() {
    const g = document.getElementById('press-glue-name-list');
    if (g) g.innerHTML = pressChemNameOptions('glueName').map(v => '<option value="' + escapeHTML(v) + '"></option>').join('');
    const a = document.getElementById('press-additive-name-list');
    if (a) a.innerHTML = pressChemNameOptions('additiveName').map(v => '<option value="' + escapeHTML(v) + '"></option>').join('');
  }
  // Tên keo / phụ gia của lượt ép gần nhất (tự điền cho lần nhập sau)
  function pressLastChemNames() {
    const recs = [...(state.pressRecords || [])].sort((a, b) => String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || '')));
    const last = recs.find(r => (r && r.glueName) || (r && r.additiveName)) || {};
    return { glueName: (last.glueName || '').trim(), additiveName: (last.additiveName || '').trim() };
  }

  // FORM 5 CỤM NÚT MỞ PANEL: mở 1 panel, thu gọn các panel còn lại
  function pressToggleSec(name) {
    const panels = document.querySelectorAll ? [...document.querySelectorAll('[data-press-panel]')] : [];
    panels.forEach(p => {
      const key = p.getAttribute ? p.getAttribute('data-press-panel') : '';
      if (p.hidden !== undefined) p.hidden = (key !== name) ? true : p.hidden;
    });
    const target = document.querySelector ? document.querySelector('[data-press-panel="' + name + '"]') : null;
    if (target && target.hidden !== undefined) target.hidden = !target.hidden;
    const btns = document.querySelectorAll ? [...document.querySelectorAll('[data-press-sec]')] : [];
    btns.forEach(b => {
      const key = b.getAttribute ? b.getAttribute('data-press-sec') : '';
      if (!key || !b.setAttribute) return;
      const panel = document.querySelector ? document.querySelector('[data-press-panel="' + key + '"]') : null;
      b.setAttribute('aria-expanded', String(!!panel && panel.hidden === false));
    });
    if (typeof initLucide === 'function') initLucide();
  }
  // Thu gọn TẤT CẢ panel (gọi khi mở modal)
  function pressCollapseAllSecs() {
    const panels = document.querySelectorAll ? [...document.querySelectorAll('[data-press-panel]')] : [];
    panels.forEach(p => { if (p.hidden !== undefined) p.hidden = true; });
    const btns = document.querySelectorAll ? [...document.querySelectorAll('[data-press-sec]')] : [];
    btns.forEach(b => { if (b.setAttribute) b.setAttribute('aria-expanded', 'false'); });
  }
  // Điều kiện tick xanh từng cụm: date = có ngày · input = có dòng đầu vào hợp lệ ·
  // output = có ván thô SL>0 hoặc TP+SL>0 · tech = đủ 4 ô · chem = có tên hoặc SL keo/phụ gia
  function pressSecFilled(name) {
    const val = id => (document.getElementById(id)?.value || '').trim();
    if (name === 'date') return !!val('press-date');
    if (name === 'input') return collectPressSticks().some(s => s.nanKey && s.sticks > 0);
    if (name === 'output') {
      const vtOk = collectPressLines().some(l => parseDimString(l.vtDim) && l.vtQty > 0);
      const fpOk = !!val('press-product') && (parseFloat(val('press-fp-qty')) || 0) > 0;
      return vtOk || fpOk;
    }
    if (name === 'tech') return ['press-force-h', 'press-force-v', 'press-temp', 'press-time'].every(id => {
      if (id === 'press-force-h' || id === 'press-force-v') {
        const r = parseNumRange(val(id));
        return r.ok && !r.empty && r.min > 0;
      }
      return (parseFloat(val(id)) || 0) > 0;
    });
    if (name === 'chem') return !!val('press-glue-name') || !!val('press-additive-name') || (parseFloat(val('press-glue')) || 0) > 0 || (parseFloat(val('press-additive')) || 0) > 0;
    return false;
  }
  // Vẽ tick xanh + dòng tóm tắt các cụm (gọi sau mỗi lần nhập / mở modal)
  function refreshPressSecChecks() {
    const names = ['date', 'input', 'output', 'tech', 'chem'];
    let done = 0;
    names.forEach(nm => {
      const okFill = pressSecFilled(nm);
      if (okFill) done++;
      const tick = document.querySelector ? document.querySelector('[data-press-check="' + nm + '"]') : null;
      if (tick && tick.hidden !== undefined) tick.hidden = !okFill;
    });
    const sum = document.getElementById('press-sec-sum');
    if (sum) sum.textContent = done === names.length
      ? 'Đã đủ thông tin 5/5 cụm — kiểm tra lại rồi bấm Lưu Lượt Ép.'
      : 'Đã nhập ' + done + '/5 cụm — bấm từng nút để nhập tiếp (tick xanh = cụm đã đủ).';
  }


  // Ngày hôm nay theo định dạng YYYY-MM-DD (giờ địa phương)
  function todayLocalISO() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  }

  // Ô CA của form Ép Ván: chỉ làm ca mới có 2 lựa chọn; mặc định index 0 = Ca ngày.
  // Lượt cũ thiếu shiftIdx nạp về 0 để tương thích, không tạo option rỗng.
  function syncPressShiftField(dateVal = '') {
    const el = document.getElementById('press-shift');
    if (!el) return;
    const wrap = document.getElementById('press-shift-wrap');
    const cfg = hrShiftCfg('Xưởng 2', dateVal || undefined);
    const on = !!cfg && cfg.type === 'lamca' && Array.isArray(cfg.shifts) && cfg.shifts.length > 1;
    if (wrap) wrap.style.display = on ? '' : 'none';
    if (!on) { el.innerHTML = ''; el.value = ''; return; }
    const raw = String(el.value == null ? '' : el.value).trim();
    const n = Number(raw);
    const cur = raw !== '' && Number.isFinite(n) && n >= 0 && n <= 1 ? String(n) : '0';
    const meta = {};
    cfg.shifts.slice(0, 2).forEach((s, i) => {
      meta[i] = { name: i === 0 ? 'Ca ngày' : 'Ca đêm', start: s.start || '', end: s.end || '' };
    });
    el.innerHTML = shiftOptionsHtml(meta, cur);
    el.value = cur;
  }

  function pressShiftValueOf() {
    const el = document.getElementById('press-shift');
    const wrap = document.getElementById('press-shift-wrap');
    if (!el || (wrap && wrap.style && wrap.style.display === 'none')) return null;
    const n = Number(el.value);
    return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0;
  }

  // Mở modal thêm/sửa lượt ép ván (form 5 cụm nút mở panel — gọn màn hình)
  function openPressModal(recordId = null) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-press-record');
    if (!modal) return;
    if (state.materialRates.length === 0) {
      showToast('Vui lòng thêm định mức & kế hoạch sản xuất trước khi ghi nhận lượt ép!', 'error');
      return;
    }
    const form = document.getElementById('press-record-form');
    form.reset();
    ['press-glue', 'press-additive', 'press-fp-qty'].forEach(id => {
      document.getElementById(id)?.removeAttribute('data-manual');
    });
    document.getElementById('press-sticks').innerHTML = '';
    document.getElementById('press-lines').innerHTML = '';
    document.getElementById('press-id').value = recordId || '';

    // Gợi ý loại đầu vào (thanh thô + VÁN THÔ ĐÃ ÉP TRƯỚC ĐÓ) — công nhân ép
    // giờ lấy TỰ ĐỘNG theo phân vị (preview ở ô "Công Nhân Ép")
    populatePressInputTypeList();
    populatePressChemNameLists();

    const titleEl = document.getElementById('press-modal-title');
    if (recordId) {
      const rec = state.pressRecords.find(r => r.id === recordId);
      if (!rec) return;
      if (titleEl) titleEl.innerHTML = '<i data-lucide="edit-3"></i> Sửa Lượt Ép Ván';
      document.getElementById('press-date').value = rec.date || '';
      syncPressShiftField(rec.date || '');
      const shiftEl = document.getElementById('press-shift');
      if (shiftEl) shiftEl.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
      const weekHint = document.getElementById('press-week-hint');
      if (weekHint) weekHint.textContent = rec.week || '';
      (rec.sticks && rec.sticks.length ? rec.sticks : [{}]).forEach(s => addPressStick(s));
      (rec.vanTho && rec.vanTho.length ? rec.vanTho : [{}]).forEach(l => addPressLine(l));
      refreshPressProductSelect(rec.productId);
      document.getElementById('press-fp-qty').value = rec.finishedQty || '';
      document.getElementById('press-glue').value = rec.glue ?? '';
      document.getElementById('press-additive').value = rec.additive ?? '';
      const gn = document.getElementById('press-glue-name');
      if (gn && rec.glueName) gn.value = rec.glueName;
      const an = document.getElementById('press-additive-name');
      if (an && rec.additiveName) an.value = rec.additiveName;
      const fh = document.getElementById('press-force-h');
      if (fh && rec.forceH != null) fh.value = numRangeText(rec.forceH, rec.forceHMax);
      const fv = document.getElementById('press-force-v');
      if (fv && rec.forceV != null) fv.value = numRangeText(rec.forceV, rec.forceVMax);
      const tp = document.getElementById('press-temp');
      if (tp && rec.tempC != null) tp.value = rec.tempC;
      const tm = document.getElementById('press-time');
      if (tm && rec.pressMin != null) tm.value = rec.pressMin;
      ['press-glue', 'press-additive'].forEach(id => {
        document.getElementById(id)?.setAttribute('data-manual', '1');
      });
      refreshPressStickHints();
    } else {
      if (titleEl) titleEl.innerHTML = '<i data-lucide="factory"></i> Thêm Lượt Ép Ván';
      document.getElementById('press-date').value = todayLocalISO();
      syncPressShiftField(document.getElementById('press-date').value);
      const weekHint = document.getElementById('press-week-hint');
      if (weekHint) weekHint.textContent = getISOWeekString(todayLocalISO());
      addPressStick();
      addPressLine();
      refreshPressProductSelect();
      // Tên keo / phụ gia tự điền từ lần nhập gần nhất (đổi thì gõ lại)
      const last = pressLastChemNames();
      if (last.glueName) document.getElementById('press-glue-name').value = last.glueName;
      if (last.additiveName) document.getElementById('press-additive-name').value = last.additiveName;
    }
    pressCollapseAllSecs();
    suggestPressMaterialFields(false);
    refreshPressWorkersPreview();
    refreshPressSecChecks();
    refreshPressStickHints(); // dựng ô số lượng từng cỡ + tổng thể tích đầu vào

    modal.classList.add('show');
    initLucide();
  }


  function closePressModal() {
    document.getElementById('modal-press-record')?.classList.remove('show');
  }

  // Chuyển nội dung ô lực ép ("18" / "8-10" / "8,5-10,5") → 2 TRƯỜNG lưu trữ:
  //   forceH  = cận DƯỚI (luôn là số, 0 khi để trống)
  //   forceHMax = cận TRÊN (CHỈ có khi nhập khoảng; không có → dữ liệu 1 số như cũ)
  // Tách riêng để kiểm thử được mà không cần dựng cả form.
  function pressForceFieldsOf(text) {
    const r = parseNumRange(text);
    if (!r.ok) return { ok: false, error: r.error, forceH: 0 };
    const out = { ok: true, error: '', forceH: r.empty ? 0 : r.min };
    if (r.isRange) out.forceHMax = r.max;
    return out;
  }

  // L\u01b0u l\u01b0\u1ee3t \u00e9p v\u00e1n (th\u00eam m\u1edbi ho\u1eb7c c\u1eadp nh\u1eadt) \u2014 1 form nh\u1eadp li\u1ec7u duy nh\u1ea5t:
  // - Kh\u00f4ng nh\u1eadp "V\u00e1n Th\u00f4 T\u1ea1o Ra" \u2192 th\u1ec3 t\u00edch v\u00e1n th\u00f4 = 0
  // - Kh\u00f4ng ch\u1ecdn Th\u00e0nh Ph\u1ea9m       \u2192 th\u1ec3 t\u00edch th\u00e0nh ph\u1ea9m = 0
  // - SL th\u00e0nh ph\u1ea9m NH\u1eacP TAY (\u0111\u00e3 b\u1ecf t\u1ef1 quy \u0111\u1ed5i theo th\u1ec3 t\u00edch)
  function handlePressRecordSubmit(e) {
    e.preventDefault();
    const recordId = document.getElementById('press-id').value;
    const dateVal = document.getElementById('press-date').value;
    const productId = document.getElementById('press-product').value || '';
    const glue = parseFloat(document.getElementById('press-glue').value) || 0;
    const additive = parseFloat(document.getElementById('press-additive').value) || 0;
    const glueName = (document.getElementById('press-glue-name')?.value || '').trim();
    const additiveName = (document.getElementById('press-additive-name')?.value || '').trim();
    // LỰC ÉP: cho phép nhập 1 số ("18") hoặc 1 khoảng ("8-10" = từ 8 đến 10 MPa).
    // parseNumRange trả lỗi rõ ràng (sai định dạng · số âm · số đầu > số sau) → KHÔNG lưu.
    const forceHF = pressForceFieldsOf(document.getElementById('press-force-h')?.value);
    const forceVF = pressForceFieldsOf(document.getElementById('press-force-v')?.value);
    if (!forceHF.ok) { showToast('Lực Ép Ngang: ' + forceHF.error + '!', 'error'); return; }
    if (!forceVF.ok) { showToast('Lực Ép Đứng: ' + forceVF.error + '!', 'error'); return; }
    const tempC = parseFloat(document.getElementById('press-temp')?.value);
    const pressMin = parseFloat(document.getElementById('press-time')?.value);
    const sticks = collectPressSticks().filter(s => s.nanKey || s.sticks > 0);
    const lines = collectPressLines().filter(l => l.vtDim || l.vtQty > 0);

    if (!dateVal) { showToast('Vui l\u00f2ng ch\u1ecdn ng\u00e0y \u00e9p!', 'error'); return; }
    // C\u00f4ng nh\u00e2n \u00e9p KH\u00d4NG c\u00f2n nh\u1eadp tay \u2014 suy ra t\u1ef1 \u0111\u1ed9ng t\u1eeb ph\u00e2n v\u1ecb "\u00c9p" theo
    // ng\u00e0y \u00e9p (tab Nh\u00e2n S\u1ef1); ch\u01b0a c\u00f3 d\u1eef li\u1ec7u th\u00ec l\u01b0\u1ee3t \u00e9p \u0111\u1ec3 tr\u1ed1ng c\u00f4ng nh\u00e2n.
    if (sticks.length === 0) { showToast('C\u1ea7n \u00edt nh\u1ea5t 1 d\u00f2ng \u0111\u1ea7u v\u00e0o (ch\u1ecdn lo\u1ea1i thanh th\u00f4/v\u00e1n th\u00f4 + s\u1ed1 l\u01b0\u1ee3ng)!', 'error'); return; }
    for (let i = 0; i < sticks.length; i++) {
      const s = sticks[i];
      if (!s.nanKey) { showToast('D\u00f2ng \u0111\u1ea7u v\u00e0o #' + (i + 1) + ': ch\u01b0a ch\u1ecdn lo\u1ea1i!', 'error'); return; }
      if (s.sticks <= 0) { showToast('D\u00f2ng \u0111\u1ea7u v\u00e0o #' + (i + 1) + ': s\u1ed1 l\u01b0\u1ee3ng ph\u1ea3i l\u1edbn h\u01a1n 0!', 'error'); return; }
    }
    if (lines.length === 0 && !productId) {
      showToast('C\u1ea7n nh\u1eadp V\u00e1n Th\u00f4 T\u1ea1o Ra ho\u1eb7c ch\u1ecdn Th\u00e0nh Ph\u1ea9m (m\u1ed9t trong hai \u2014 ph\u1ea7n kh\u00f4ng nh\u1eadp s\u1ebd c\u00f3 th\u1ec3 t\u00edch 0)!', 'error'); return;
    }
    if (lines.length > 0) {
      // V\u00e1n th\u00f4 \u00e9p \u1edf c\u00e1c th\u1edd\u00ed \u0111i\u1ec3m kh\u00e1c nhau: m\u1ed7i l\u01b0\u1ee3t ch\u1ec9 \u0111\u01b0\u1ee3c nh\u1eadp s\u1ed1 l\u01b0\u1ee3ng cho \u0110\u00daNG 1 lo\u1ea1i
      const activeLines = lines.filter(l => l.vtQty > 0);
      if (activeLines.length > 1) { showToast('M\u1ed7i l\u01b0\u1ee3t \u00e9p ch\u1ec9 \u0111\u01b0\u1ee3c nh\u1eadp s\u1ed1 l\u01b0\u1ee3ng cho 1 lo\u1ea1i v\u00e1n th\u00f4 \u2014 c\u00e1c lo\u1ea1i c\u00f2n l\u1ea1i ph\u1ea3i \u0111\u1ec3 s\u1ed1 l\u01b0\u1ee3ng 0 (v\u00e1n th\u00f4 \u00e9p \u1edf c\u00e1c th\u1edd\u00ed \u0111i\u1ec3m kh\u00e1c nhau)!', 'error'); return; }
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (!parseDimString(l.vtDim)) { showToast('D\u00f2ng v\u00e1n th\u00f4 #' + (i + 1) + ': k\u00edch th\u01b0\u1edbc v\u00e1n th\u00f4 kh\u00f4ng h\u1ee3p l\u1ec7 (VD: 1220x2440x9)!', 'error'); return; }
        if (l.ratio <= 0) { showToast('D\u00f2ng v\u00e1n th\u00f4 #' + (i + 1) + ': t\u1ef7 l\u1ec7 ph\u1ea3i l\u1edbn h\u01a1n 0!', 'error'); return; }
      }
    }

    // \u2500\u2500 Th\u00e0nh Ph\u1ea9m (tu\u1ef3 ch\u1ecdn \u2014 kh\u00f4ng ch\u1ecdn th\u00ec th\u1ec3 t\u00edch th\u00e0nh ph\u1ea9m = 0) \u2500\u2500
    let fpDim = '';
    let finishedQty = 0;
    if (productId) {
      fpDim = computeFpDimFromProduct(productId); // suy ra t\u1eeb t\u00ean s\u1ea3n ph\u1ea9m (VD: V\u00e1n 1200x382x12)
      if (!parseDimString(fpDim)) { showToast('T\u00ean s\u1ea3n ph\u1ea9m trong \u0111\u1ecbnh m\u1ee9c ph\u1ea3i ch\u1ee9a k\u00edch th\u01b0\u1edbc (VD: V\u00e1n 1200x382x12) \u0111\u1ec3 t\u00ednh th\u1ec3 t\u00edch!', 'error'); return; }
      // SL th\u00e0nh ph\u1ea9m: NG\u01af\u1edcI D\u00d9NG NH\u1eacP TAY \u00f4 S\u1ed1 L\u01b0\u1ee3ng TP (\u0111\u00e3 b\u1ecf t\u1ef1 quy \u0111\u1ed5i theo th\u1ec3 t\u00edch)
      finishedQty = parseFloat(document.getElementById('press-fp-qty').value) || 0;
      if (finishedQty <= 0) { showToast('Ch\u01b0a nh\u1eadp S\u1ed1 L\u01b0\u1ee3ng Th\u00e0nh Ph\u1ea9m \u2014 vui l\u00f2ng nh\u1eadp tay s\u1ed1 t\u1ea5m!', 'error'); return; }
    }

    const recordData = {
      id: recordId || 'press-' + Date.now(),
      date: dateVal,
      week: getISOWeekString(dateVal),
      year: getDateYear(dateVal),
      shiftIdx: pressShiftValueOf(),
      sticks,
      vanTho: lines,
      productId,
      productName: productId ? ((state.materialRates.find(r => r.id === productId) || {}).product || '') : '',
      fpDim,
      finishedQty,
      glue, additive,
      glueName, additiveName,
      forceH: forceHF.forceH,
      forceV: forceVF.forceH,
      tempC: Number.isFinite(tempC) ? tempC : 0,
      pressMin: Number.isFinite(pressMin) ? pressMin : 0,
      updatedAt: new Date().toISOString()
    };

    // GHI KÈM cận TRÊN khi người dùng nhập khoảng (VD 8-10 MPa). Chỉ nhập 1 số thì
    // KHÔNG có trường max → dữ liệu cũ/new đều đọc ra đúng "18".
    if (forceHF.forceHMax != null) recordData.forceHMax = forceHF.forceHMax;
    if (forceVF.forceHMax != null) recordData.forceVMax = forceVF.forceHMax;

    if (recordId) {
      const idx = state.pressRecords.findIndex(r => r.id === recordId);
      if (idx !== -1) {
        recordData.createdAt = state.pressRecords[idx].createdAt;
        state.pressRecords[idx] = recordData;
      }
    } else {
      recordData.createdAt = new Date().toISOString();
      state.pressRecords.push(recordData);
    }

    savePressRecords();
    closePressModal();
    renderX2EpVanCard();
    renderPlanningView(); // c\u1eadp nh\u1eadt s\u1ed1 "\u0110\u00e3 \u00e9p" tr\u00ean th\u1ebb k\u1ebf ho\u1ea1ch
    showToast(recordId ? '\u0110\u00e3 c\u1eadp nh\u1eadt l\u01b0\u1ee3t \u00e9p!' : '\u0110\u00e3 ghi nh\u1eadn l\u01b0\u1ee3t \u00e9p v\u00e1n!', 'success');
  }


  function deletePressRecord(recordId) {
    if (!requireEditPermission()) return;
    const rec = state.pressRecords.find(r => r.id === recordId);
    if (!rec) return;
    if (!confirm(`Xóa lượt ép ngày ${rec.date} (${rec.finishedQty} tấm)?`)) return;
    trackDeleted('pressRecords', recordId); // tombstone: lượt ép đã xóa không bị máy khác đẩy ngược lên mây
    state.pressRecords = state.pressRecords.filter(r => r.id !== recordId);
    savePressRecords();
    renderX2EpVanCard();
    renderPlanningView();
    showToast('Đã xóa lượt ép', 'info');
  }

  // ─── DỮ LIỆU: BÀO TINH ↔ ĐÃ ÉP — HIỆU SUẤT CHUYỂN ĐỔI THEO TUẦN ──
  // (BẢNG UI ĐÃ GỠ 30/09/2026 — chỉ giữ hàm thuần cho kiểm thử + đối soát)
  // Cân đối đầu ra công đoạn Bào Tinh với lượng thanh đạt dùng ép thực tế:
  //   Đã bào tinh (tuần) = số thanh ĐƯA VÀO bào theo THẺ Bào Tinh (nguồn mới —
  //                        state.xuong2BaoTinhRecords, thay lô stage bao_tinh cũ)
  //   Đã ép (tuần)       = số thanh đạt dùng cho lượt ép thực tế (sticks) trong tuần
  //   Còn lại (lũy kế)   = Σ Đã bào tinh − Σ Đã ép = thanh đạt chưa sử dụng + thanh lỗi chưa ghi nhận
  //   Hiệu suất          = Σ Đã ép ÷ Σ Đã bào tinh (lũy kế, %)
  // Dữ liệu thuần (bảng hiển thị đã gỡ — giữ cho kiểm thử planning-ton)
  function computeBaoTinhEfficiencyByWeek(yearNum) {
    const year = parseInt(yearNum);
    const convByWeek = getBaoTinhConvertedByWeek(year);
    const pressedByWeek = getActualPressedByWeek(year);
    const sumVals = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);

    const weekSet = new Set();
    Object.keys(convByWeek).forEach(w => weekSet.add(Number(w)));
    Object.keys(pressedByWeek).forEach(w => weekSet.add(Number(w)));

    let cumConv = 0, cumPressed = 0;
    const rows = [...weekSet].sort((a, b) => a - b).map(w => {
      const conv = sumVals(convByWeek[w]);
      const pressed = sumVals(pressedByWeek[w]);
      cumConv += conv; cumPressed += pressed;
      return {
        week: w,
        conv, pressed,
        cumConv, cumPressed,
        remaining: cumConv - cumPressed,
        effPct: cumConv > 0 ? Math.round((cumPressed / cumConv) * 1000) / 10 : null
      };
    });

    // Tồn Bào Tinh hiện tại (thanh đạt chờ ép) quy về năm chuyển đổi + ước tính thanh lỗi:
    //   Thanh lỗi ≈ Σ Đã bào tinh − Σ Đã ép − Tồn Bào Tinh hiện tại (kẹp ≥ 0)
    const stockByYear = getBaoTinhStockByConversionYear();
    const currentBtStock = stockByYear[year] || 0;
    const estDefect = Math.max(0, cumConv - cumPressed - currentBtStock);
    return { rows, totalConv: cumConv, totalPressed: cumPressed, currentBtStock, estDefect };
  }

  // ─── THẺ ÉP VÁN (launcher tab Công Đoạn) — 2 KHUNG: Lượt Ép / Biểu Đồ ──
  // M³ của 1 lượt ép — ƯU TIÊN ĐẦU RA (sửa 17/10/2026, cùng công thức với biểu đồ):
  //   ① có "Ván thô tạo ra"  → thể tích ván thô (tránh đếm trùng khi 1 lượt vừa
  //      khai ván thô vừa khai thành phẩm — đó là CÙNG những tấm ván)
  //   ② không có ①, có Thành phẩm → thể tích THÀNH PHẨM (fpDim × finishedQty)
  //   ③ không có cả ① và ② (bản ghi cũ/thiếu đầu ra) → thể tích ĐẦU VÀO tính
  //      theo THANH ĐÃ BÀO TINH (pressInputVolumeOf), KHÔNG dùng thanh thô.
  // Nhờ vậy m³ giữ đúng 1 nghĩa (khối lượng sản phẩm ép ra) dù người dùng có
  // điền "Ván thô" hay không.
  function pressRecordVolumeOf(r) {
    if (!r) return 0;
    const vt = (r.vanTho || []).reduce((s, l) => s + dimVolume(l.vtDim, l.vtQty), 0);
    if (vt > 0) return vt;
    const fp = dimVolume(r.fpDim, r.finishedQty);
    if (fp > 0) return fp;
    return pressInputVolumeOf(r);
  }
  // Tổng m³ của danh sách lượt ép (mini card + thẻ ngày dùng chung)
  function pressVolumeTotalOf(list) {
    return (list || []).reduce((s, r) => s + pressRecordVolumeOf(r), 0);
  }

  // ── GIỜ ÉP HC/TC (tự động từ Bảng bố trí Nhân Sự, vị trí ÉP VÁN thật) ──
  // Trả về { workers, hours, hoursHC, hoursTC, posRows } — workers ĐI LÀM & được
  // phân vị Ép đúng ngày (giống chip Người ép của thẻ ngày); giờ cộng theo từng
  // khung bố trí. CHỈ tính vị trí Ép Ván thật (`isPressEpPos`) — KHÔNG tính vị trí
  // của các công đoạn Xưởng 2 (Chọn thanh Bullig / Gia công Bullig) vì các công
  // đoạn đó có thẻ riêng và tự tính giờ riêng.
  function epVanSnapshotOf(date) {
    const workers = hrWorkersForPress(date);
    let hours = 0, hoursHC = 0, hoursTC = 0;
    const posRows = [];
    hrAssignmentsOf(date).forEach(a => {
      const posName = hrPosName(a.positionId);
      if (!isPressEpPos(posName)) return;
      const h = hrSplitHoursHCDate(a.department || '', date, a.start, a.end, a.shiftIdx || 0);
      if (!h) return;
      // hrSplitHoursHC trả về PHÚT → chia 60 để ra GIỜ (giống sumPosHoursSplit)
      const hc = (h.hc || 0) / 60, tc = (h.tc || 0) / 60;
      hours += hc + tc;
      hoursHC += hc;
      hoursTC += tc;
      posRows.push({ name: String(posName || ''), employee: hrEmpNameOf(a.employeeId), hc, tc });
    });
    return {
      workers,
      hours: Math.round(hours * 100) / 100,
      hoursHC: Math.round(hoursHC * 100) / 100,
      hoursTC: Math.round(hoursTC * 100) / 100,
      posRows
    };
  }
  // ── TÁCH THEO CA (khi bộ phận Xưởng 2 đặt chế độ "Làm ca" ở tab Nhân Sự) ──
  // Tên + khung giờ ca lấy từ Cài Đặt Ca của bộ phận "Xưởng 2" (nơi có vị trí Ép Ván).
  function epVanShiftMeta() {
    const cfg = hrShiftCfg('Xưởng 2');
    const meta = {};
    ((cfg && cfg.shifts) || []).forEach((s, i) => {
      meta[i] = {
        name: String((s && s.name) || ('Ca ' + (i + 1))),
        start: String((s && s.start) || ''),
        end: String((s && s.end) || '')
      };
    });
    return meta;
  }
  // Các lượt bố trí vị trí ÉP VÁN thật trong ngày → NHÓM THEO CA (giờ HC/TC
  // tách đúng cửa sổ ca). Mất bố trí thì khối ca không hiện (không bịa số).
  function epVanShiftGroups(date, qtyByShift) {
    const rows = [];
    hrAssignmentsOf(date).forEach(a => {
      if (a.start && isPressEpPos(hrPosName(a.positionId))) {
        const h = hrSplitHoursHCDate(a.department || 'Xưởng 2', date, a.start, a.end, a.shiftIdx || 0);
        rows.push({ shiftIdx: a.shiftIdx || 0, name: hrEmpNameOf(a.employeeId), hc: (h.hc || 0) / 60, tc: (h.tc || 0) / 60 });
      }
    });
    const groups = shiftGroupRows(rows);
    const qtyMap = qtyByShift && typeof qtyByShift === 'object' ? qtyByShift : {};
    groups.forEach(g => {
      const raw = qtyMap[g.shiftIdx] ?? qtyMap[String(g.shiftIdx)];
      g.qty = raw != null && Number.isFinite(Number(raw)) ? Number(raw) : null;
    });
    return groups;
  }

  // Tên nhân viên theo id (dùng cho tooltip nguồn giờ) — '' nếu không tìm thấy
  function hrEmpNameOf(employeeId) {
    const e = hrEmpById(employeeId);
    return e ? String(e.name || '') : '';
  }

  // ── ĐỊNH MỨC CÔNG SUẤT ÉP VÁN theo tháng (m³/giờ) ──────────────
  function epVanRateOf(month) {
    const m = String(month || '').slice(0, 7);
    const v = Number((state.x2EpVanRates || {})[m]);
    return v > 0 ? v : null;
  }
  function renderX2EpVanRateBar() {
    const sel = document.getElementById('x2-epv-rate-month');
    const chips = document.getElementById('x2-epv-rate-chips');
    // Nạp danh sách tháng 1 lần (18 tháng gần nhất). Dùng 'innerHTML === ""' thay vì
    // sel.options.length để chạy được cả khi môi trường test không có .options.
    const empty = !sel || sel.innerHTML === '' || !sel.innerHTML;
    if (sel && empty) {
      const now = new Date();
      const opts = [];
      for (let i = 0; i < 18; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        opts.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
      sel.innerHTML = opts.map(m => `<option value="${m}">T${Number(m.slice(5))}/${m.slice(2, 4)}</option>`).join('');
      sel.value = opts[0];
    }
    if (sel) {
      const v = (state.x2EpVanRates || {})[sel.value];
      const inp = document.getElementById('x2-epv-rate-value');
      if (inp && document.activeElement !== inp) inp.value = (v > 0 ? v : '');
    }
    if (chips) {
      const dict = state.x2EpVanRates || {};
      const keys = Object.keys(dict).filter(k => Number(dict[k]) > 0).sort().reverse().slice(0, 6);
      chips.innerHTML = keys.length
        ? keys.map(m => `<button type="button" class="x2-rate-chip" data-x2-epv-rate="${m}" title="Bấm để nạp định mức tháng này vào ô nhập">T${Number(m.slice(5))}/${m.slice(2, 4)} = ${fmtThanh(Number(dict[m]))} m³/h</button>`).join('')
        : '<span class="text-muted" style="font-size:0.72rem;">Chưa đặt định mức — thẻ ngày chỉ hiện m³/ngày</span>';
    }
  }
  function handleX2EpVanRateSave() {
    if (!requireRatePermission()) return; // CHỈ admin cập nhật định mức Ép Ván
    const sel = document.getElementById('x2-epv-rate-month');
    const inp = document.getElementById('x2-epv-rate-value');
    if (!sel || !inp) return;
    const v = Number(inp.value);
    if (!(v > 0)) { showToast('Nhập định mức công suất ép (m³/giờ) lớn hơn 0!', 'error'); return; }
    state.x2EpVanRates = state.x2EpVanRates || {};
    state.x2EpVanRates[sel.value] = v;
    try { localStorage.setItem(STORAGE_KEY_X2_EP_VAN_RATE, JSON.stringify(state.x2EpVanRates)); } catch (err) {}
    logDataChange('x2EpVanRates');
    firePushSync();
    renderX2EpVanRateBar();
    renderX2EpVanDayCards(); // cột m³/h + hiệu suất cập nhật theo định mức mới
    showToast(`Đã lưu định mức ép ván T${Number(sel.value.slice(5))}/${sel.value.slice(2, 4)} = ${fmtThanh(v)} m³/h!`, 'success');
  }
  function loadX2EpVanRates() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_X2_EP_VAN_RATE) || '{}');
      state.x2EpVanRates = (raw && typeof raw === 'object') ? raw : {};
    } catch (err) { state.x2EpVanRates = {}; }
  }

  // Chip "Người ép" trên đầu thẻ ngày (tự động từ phân vị ÉP VÁN — tab Nhân Sự)
  function epVanWorkerBadge(list) {
    const ws = (list || []).filter(w => w && w.name);
    if (!ws.length) {
      return '<span class="x2-day-cutters" title="Chưa có ai được phân vị Ép Ván ngày này ở tab Nhân Sự (Chấm Công & Phân Vị Theo Ngày)"><i data-lucide="users"></i> <em style="color:var(--text-muted);">Chưa phân vị Ép</em></span>';
    }
    const names = ws.map(w => String(w.name || '').trim()).filter(Boolean);
    return `<span class="x2-day-cutters" title="Người ép: ${escapeHTML(names.join(', '))} — tự động từ Bảng bố trí vị trí ÉP VÁN (tab Nhân Sự) đúng ngày."><i data-lucide="users"></i> ${ws.length} người ép</span>`;
  }
  // KHUNG 1: BẢNG DỮ LIỆU ÉP VÁN = THẺ NGÀY (như các công đoạn Xưởng 2)
  function renderX2EpVanDayCards() {
    const box = document.getElementById('x2-epv-day-cards');
    if (!box) return;
    const notesByDate = getPressNotesByDate();
    let records = [...(state.pressRecords || [])];
    if (state.pressYearFilter !== 'all') {
      records = records.filter(r => String(r.year || getDateYear(r.date)) === String(state.pressYearFilter));
    }
    if (state.pressWeekFilter !== 'all') {
      records = records.filter(r => pressRecordWeek(r) === parseInt(state.pressWeekFilter));
    }
    const countEl = document.getElementById('x2-epv-day-count');
    if (countEl) countEl.textContent = records.length ? `${records.length} lượt ép` : '';
    const noteEl = document.getElementById('x2-epv-day-note');
    if (noteEl) {
      const vol = records.reduce((s, r) => s + pressRecordVolumeOf(r), 0);
      noteEl.textContent = records.length ? `${records.length} lượt · ${fmtThanh(vol)} m³` : '';
    }
    records.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!records.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="factory"></i>
          <div>Chưa có lượt ép nào. Bấm <strong>Thêm Lượt Ép</strong> để ghi nhận sản lượng ép ván.</div>
        </div>`;
      initLucide();
      return;
    }
    // Gom theo ngày (một ngày có thể nhiều lượt ép) — định mức lấy theo THÁNG của ngày đó
    const groups = new Map();
    records.forEach(r => {
      const key = r.date || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    let html = '';
    for (const [date, rows] of groups) {
      const snap = epVanSnapshotOf(date);
      const vol = rows.reduce((s, r) => s + pressRecordVolumeOf(r), 0);
      const qtyByShift = { 0: 0, 1: 0 };
      rows.forEach(r => {
        const rawShift = Number(r.shiftIdx);
        const shiftIdx = Number.isFinite(rawShift) && rawShift >= 0 && rawShift <= 1 ? rawShift : 0;
        qtyByShift[shiftIdx] += pressRecordVolumeOf(r);
      });
      const fpQty = rows.reduce((s, r) => s + (Number(r.finishedQty) || 0), 0);
      const rate = epVanRateOf(date);
      // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ phân vị Ép khi tính m³/h → HIỆU SUẤT
      const hoursEff = stageEffHours('epvan', date, snap.hours);
      const incH = stageIncidentOf('epvan', date);
      const perHour = (hoursEff > 0 && vol > 0) ? (vol / hoursEff) : null;
      const eff = (perHour != null && rate) ? (perHour / rate) * 100 : null;
      const m3hTxt = (rate && perHour != null)
        ? `<span class="x2-day-cap" data-flag-show="see.perf.cap" title="m³/h = tổng thể tích ép trong ngày ÷ giờ Ép hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${incH}h sự cố` : ''})">m³/h: <strong>${fmtThanh(perHour)}</strong></span>
           <span class="x2-day-eff" data-flag-show="see.perf.eff" title="Hiệu suất = m³/h thực tế (${fmtThanh(perHour)} = ${fmtThanh(vol)} m³ ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${incH}h sự cố]` : ''}) ÷ định mức ép ván tháng ${Number(String(date).slice(5, 7))} (${fmtThanh(rate)} m³/h)">Hiệu suất: <strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong></span>`
        : '';
      const rateBadge = rate
        ? `<span class="x2-day-cap" data-flag-show="see.perf.eff" title="Định mức công suất ép ván của tháng">ĐM: <strong>${fmtThanh(rate)} m³/h</strong></span>`
        : '';
      // Nguồn giờ: liệt kê ĐÚNG các vị trí Ép Ván đã cộng (không gồm vị trí công đoạn Xưởng 2)
      const posTip = (snap.posRows || []).length
        ? ' · Nguồn giờ: ' + snap.posRows.map(p => `${p.name}${p.employee ? ` — ${p.employee}` : ''} ${fmtRatio(p.hc + p.tc)}h`).join(' · ')
        : '';
      const hourTxt = snap.hours > 0
        ? `<span class="x2-day-hours" title="${escapeHTML('Thời gian = tổng giờ công vị trí ÉP VÁN trong ngày (tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC). KHÔNG cộng giờ của các công đoạn Xưởng 2 (Chọn thanh Bullig / Gia công Bullig).' + posTip)}"><span class="x2-hours-hc">${fmtRatio(snap.hoursHC)}h HC</span><span class="x2-hours-tc">${fmtRatio(snap.hoursTC)}h TC</span></span>`
        : '';
      const rowsHtml = rows.map(r => {
        const vol1 = pressRecordVolumeOf(r);
        const rawShift = Number(r.shiftIdx);
        const shiftIdx = Number.isFinite(rawShift) && rawShift >= 0 && rawShift <= 1 ? rawShift : 0;
        const shiftName = shiftIdx === 1 ? 'Ca đêm' : 'Ca ngày';
        // Chip CƠ SỞ TÍNH m³ (17/10/2026): ván thô → thành phẩm → đầu vào (bào tinh)
        const basis = pressRecordVolumeBasisOf(r);
        const basisMap = {
          vanTho: ['m³ ván thô', 'Thể tích = Ván thô tạo ra khai ở lượt này'],
          thanhPham: ['m³ thành phẩm', 'Lượt KHÔNG khai Ván thô → thể tích = Kích thước thành phẩm × Số lượng TP'],
          dauVao: ['m³ đầu vào (bào tinh)', 'Lượt không khai đầu ra → thể tích = nguyên liệu ĐẦU VÀO tính theo THANH ĐÃ BÀO TINH']
        };
        const bm = basisMap[basis];
        const basisChip = bm
          ? ` <span class="press-vol-basis press-vol-${basis}" title="${escapeHTML(bm[1])}">${bm[0]}</span>`
          : '';
        const noteText = notesByDate.get(r.date) || '';
        const noteBadge = noteText
          ? ` <span class="press-note-badge" data-note="${escapeHTML(noteText)}" data-date="${escapeHTML(r.date)}" title="Ghi chú giải trình">!</span>`
          : '';
        const vtDesc = (r.vanTho || []).map(l => `${escapeHTML(l.vtDim)} ×${(l.vtQty || 0).toLocaleString('vi-VN')}`).join(' · ') || '—';
        const stickDesc = (r.sticks || []).map(s => `${escapeHTML(s.nanKey)} ×${(s.sticks || 0).toLocaleString('vi-VN')}`).join(' · ') || '—';
        // Nút XEM CHI TIẾT CÔNG NHÂN ÉP của chính lượt này — trước đây nằm ở cột
        // "Công Nhân Ép" của bảng Danh Sách Lượt Ép (bảng đã gỡ) → giữ trên thẻ ngày
        const rowWorkers = hrWorkersForProduct(r.date, r.productName, productIsBullig(r.productId));
        const workerBtn = rowWorkers.length
          ? ` <button class="btn btn-outline btn-icon btn-sm" onclick="app.pressWorkersDetail('${r.id}')" title="Công nhân ép: ${escapeHTML(rowWorkers.map(w => w && w.name).filter(Boolean).join(', '))} — xem chi tiết chấm công & phân vị"><i data-lucide="users"></i></button>`
          : '';
        return `<div class="x2-epv-row" data-shift-idx="${shiftIdx}">
          <span class="x2-epv-shift-chip" title="Ca của lượt ép">${escapeHTML(shiftName)}</span>
          <div class="x2-epv-row-main">
            <span class="x2-nan-chip" title="Thành phẩm của lượt ép">${escapeHTML(r.productName || '— (chưa ép TP)')}</span>
            <strong style="color:var(--primary);">${(r.finishedQty || 0).toLocaleString('vi-VN')}</strong> tấm
            · <span title="Ván thô tạo ra">${vtDesc}</span>
            · <span title="Thanh thô (bào tinh) đầu vào">${stickDesc}</span>
            · <span title="Thông số kỹ thuật: lực ép ngang · lực ép đứng (MPa) · nhiệt độ (°C) · thời gian (phút/lượt)">${pressTechTextOf(r)}</span>
            · Keo${r.glueName ? ' ' + escapeHTML(r.glueName) : ''} <strong>${(Number(r.glue) || 0).toFixed(2)}</strong> kg
            · Phụ gia${r.additiveName ? ' ' + escapeHTML(r.additiveName) : ''} <strong>${(Number(r.additive) || 0).toFixed(2)}</strong> kg
            · <strong>${fmtThanh(vol1)} m³</strong>${basisChip}${noteBadge}${workerBtn}
          </div>

          <div class="x2-epv-row-actions" data-perm="press">
            <button class="btn btn-outline btn-icon btn-sm" onclick="app.editPressRecord('${r.id}')" title="Sửa lượt ép"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" style="color:var(--danger);" onclick="app.deletePressRecord('${r.id}')" title="Xóa lượt ép"><i data-lucide="trash-2"></i></button>
          </div>
        </div>`;
      }).join('');
      html += `
        <div class="x2-day-card" data-date="${escapeHTML(date)}">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
            ${epVanWorkerBadge(snap.workers)}
            ${hourTxt}
            <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế = tổng thể tích SẢN PHẨM ép ra trong ngày (m³). Mỗi lượt tính theo thứ tự: ① Ván thô tạo ra → ② Thành phẩm (khi không khai ván thô) → ③ thể tích đầu vào theo thanh đã bào tinh (chỉ khi lượt không khai đầu ra)"><i data-lucide="gauge"></i> Công suất: <strong>${fmtThanh(vol)} m³/ngày</strong></span>
            ${m3hTxt}${rateBadge}
            ${stageIncidentInputHtml('epvan', date)}
            <span class="x2-day-cap x2-day-finished-chip" title="Tổng thành phẩm trong ngày">Thành phẩm: <strong>${fpQty.toLocaleString('vi-VN')} tấm</strong></span>
            ${shiftBreakdownHtml({
              date, incHours: incH, shiftMeta: epVanShiftMeta(),
              perShiftQty: true,
              sections: [{ label: 'Ép ván', groups: epVanShiftGroups(date, qtyByShift), qty: vol, unit: 'm³/h', rate, incHours: incH }]
            })}
          </div>
          <div class="x2-epv-rows">${rowsHtml}</div>
        </div>`;
    }
    box.innerHTML = html;
    initLucide();
  }

  // Nút chuyển 2 KHUNG của thẻ Ép Ván (Lượt Ép ↔ Biểu Đồ)
  function switchX2EpVanFrame(frame) {
    const list = document.getElementById('x2-epv-frame-list');
    const chart = document.getElementById('x2-epv-frame-chart');
    if (!list || !chart) return;
    const isChart = frame === 'chart';
    list.hidden = isChart;
    chart.hidden = !isChart;
    const tabList = document.getElementById('x2-epv-tab-list');
    const tabChart = document.getElementById('x2-epv-tab-chart');
    if (tabList) {
      tabList.classList.toggle('active', !isChart);
      tabList.setAttribute('aria-selected', (!isChart) ? 'true' : 'false');
      tabList.setAttribute('aria-controls', 'x2-epv-frame-list');
    }
    if (tabChart) {
      tabChart.classList.toggle('active', isChart);
      tabChart.setAttribute('aria-selected', isChart ? 'true' : 'false');
      tabChart.setAttribute('aria-controls', 'x2-epv-frame-chart');
    }
    if (isChart) renderPressChart(); // vẽ khi khung đã hiển thị (canvas phải visible)
  }

  // Text thông số kỹ thuật của 1 lượt ép (hiện trên thẻ ngày): lực ép ngang ·
  // lực ép đứng (MPa) · nhiệt độ (°C) · thời gian (phút/lượt) — thiếu thì '—'.
  // Lực ép nhận CẢ 2 dạng: 1 số (18) hoặc 1 khoảng (8-10 → "8-10 MPa").
  function pressTechTextOf(r) {
    const rr = r || {};
    const parts = [];
    const fhTxt = numRangeText(rr.forceH, rr.forceHMax);
    const fvTxt = numRangeText(rr.forceV, rr.forceVMax);
    if (fhTxt) parts.push(`Ép ngang ${fhTxt} MPa`);
    if (fvTxt) parts.push(`Ép đứng ${fvTxt} MPa`);
    if (Number(rr.tempC) > 0) parts.push(`${rr.tempC}°C`);
    if (Number(rr.pressMin) > 0) parts.push(`${rr.pressMin} phút/lượt`);
    return parts.length ? parts.join(' · ') : '—';
  }

  // Render toàn bộ THẺ ÉP VÁN (gọi khi mở pop-up + khi dữ liệu đổi)
  function renderX2EpVanCard() {
    populatePressYearFilter();
    populatePressWeekFilter();
    renderX2EpVanRateBar();
    renderX2EpVanDayCards();
    const chartFrame = document.getElementById('x2-epv-frame-chart');
    if (chartFrame && !chartFrame.hidden) renderPressChart(); // đang ở khung Biểu Đồ
    // Cập nhật LUÔN chip trên mini card (đổi lượt ép ở bất kỳ màn hình nào cũng đúng)
    const chip = document.getElementById('x2-mini-count-ep-van');
    if (chip) {
      const list = state.pressRecords || [];
      chip.textContent = list.length ? `${list.length} lượt · ${fmtThanh(pressVolumeTotalOf(list))} m³` : 'Chưa ép';
      chip.classList.remove('x2-count-soon');
    }
    initLucide();
  }

  // Điền bộ lọc năm cho biểu đồ & thẻ ngày ép
  function populatePressYearFilter() {
    const select = document.getElementById('press-year-filter');
    if (!select) return;
    const years = new Set(state.pressRecords.map(r => r.year || getDateYear(r.date)));
    years.add(new Date().getFullYear());
    const sorted = Array.from(years).sort((a, b) => a - b);
    const cur = state.pressYearFilter;
    if (cur === 'all' || !sorted.includes(parseInt(cur))) {
      state.pressYearFilter = String(sorted[sorted.length - 1]);
    }
    select.innerHTML = '<option value="all" ' + (state.pressYearFilter === 'all' ? 'selected' : '') + '>Tất cả</option>' +
      sorted.map(y => `<option value="${y}" ${String(y) === String(state.pressYearFilter) ? 'selected' : ''}>Năm ${y}</option>`).join('');
  }

  // Số tuần của một lượt ép (ưu tiên trường week dạng "Tuần X", fallback suy từ ngày)
  function pressRecordWeek(r) {
    const w = getWeekNumber(r.week);
    return w > 0 ? w : getWeekNumber(getISOWeekString(r.date));
  }

  // Danh sách tuần có lượt ép thuộc năm đang chọn (tăng dần) — dùng cho ô lọc
  // Tuần và cho 2 mũi tên ‹ › nhảy nhanh cả tuần
  function pressWeeksOfYear() {
    let recs = state.pressRecords;
    if (state.pressYearFilter !== 'all') {
      recs = recs.filter(r => String(r.year || getDateYear(r.date)) === String(state.pressYearFilter));
    }
    return Array.from(new Set(recs.map(pressRecordWeek).filter(w => w > 0))).sort((a, b) => a - b);
  }

  // Điền bộ lọc tuần (danh sách tuần có lượt ép thuộc năm đang chọn)
  function populatePressWeekFilter() {
    const select = document.getElementById('press-week-filter');
    if (!select) return;
    const weeks = pressWeeksOfYear();
    // Nếu tuần đang chọn không còn hợp lệ với năm mới thì trả về "Tất cả"
    if (state.pressWeekFilter !== 'all' && !weeks.includes(parseInt(state.pressWeekFilter))) {
      state.pressWeekFilter = 'all';
    }
    select.innerHTML = '<option value="all" ' + (state.pressWeekFilter === 'all' ? 'selected' : '') + '>Tất cả</option>' +
      weeks.map(w => `<option value="${w}" ${String(w) === String(state.pressWeekFilter) ? 'selected' : ''}>Tuần ${w}</option>`).join('');
  }

  // Mũi tên ‹ › cạnh ô Tuần: nhảy nhanh 1 tuần trong danh sách tuần có lượt ép
  // (bao vòng). Từ "Tất cả": › → tuần đầu, ‹ → tuần cuối. Tự đồng bộ ô Tuần +
  // biểu đồ + thẻ ngày (như đổi ô Tuần trực tiếp).
  function shiftPressWeekFilter(dir) {
    const weeks = pressWeeksOfYear();
    if (!weeks.length) return;
    const cur = state.pressWeekFilter;
    let next;
    if (cur === 'all' || !weeks.includes(parseInt(cur))) {
      next = dir > 0 ? weeks[0] : weeks[weeks.length - 1];
    } else {
      const i = weeks.indexOf(parseInt(cur));
      next = weeks[(i + dir + weeks.length) % weeks.length]; // bao vòng
    }
    state.pressWeekFilter = String(next);
    state.pressChartWinStart = null; // reset cửa sổ vuốt về mặc định
    const sel = document.getElementById('press-week-filter');
    if (sel) sel.value = String(next);
    renderPressChart();
    renderX2EpVanDayCards(); // khung "Lượt Ép" cũng theo bộ lọc tuần
  }

  // Plugin vẽ lên biểu đồ ngày:
  //   • đơn vị "m³" trên đỉnh trục Y
  //   • tổng thể tích trên đỉnh cột ép (cột trái)
  //   • dấu "!" vàng cho ngày có ghi chú giải trình (+ lưu hit-area để
  //     bắt hover/chạm và mở form sửa ghi chú khi bấm)
  let pressNoteMarkerHits = [];
  const fmtVolShort = (v) => String(+(+v).toFixed(2));

  // Vẽ hình chữ nhật bo góc (hỗ trợ trình duyệt không có ctx.roundRect)
  function roundedRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, rr); return; }
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // Tách văn bản ghi chú thành nhiều dòng vừa khung vẽ (canvas không tự wrap),
  // tối đa maxLines dòng; nếu còn dư thì thêm dấu "…" vào dòng cuối.
  function wrapNoteText(ctx, text, maxWidth, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const cand = cur ? cur + ' ' + words[i] : words[i];
      if (!cur || ctx.measureText(cand).width <= maxWidth) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    const shownWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
    if (shownWords < words.length && lines.length) {
      let last = lines[lines.length - 1];
      while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
      lines[lines.length - 1] = last.replace(/[\s,.:;]+$/, '') + '…';
    }
    return lines;
  }

  const pressHourLinePlugin = {
    id: 'pressHourLine',
    afterDatasetsDraw(chart) {
      const cfg = (chart.options.plugins && chart.options.plugins.pressHourLine) || {};
      const hourValues = cfg.hourValues || [];
      const dates = cfg.dates || [];
      const xs = chart.scales.x;
      const ys = chart.scales.yHours;
      if (!xs || !ys || !hourValues.length) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      hourValues.forEach((hour, i) => {
        const x = xs.getPixelForValue(i);
        const y = ys.getPixelForValue(hour);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.beginPath();
      hourValues.forEach((hour, i) => {
        const x = xs.getPixelForValue(i);
        const y = ys.getPixelForValue(hour);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.stroke();
      hourValues.forEach((hour, i) => {
        const x = xs.getPixelForValue(i);
        const y = ys.getPixelForValue(hour);
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.save();
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 10px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(Number(hour).toFixed(2), x, y - 8);
        ctx.restore();
      });
      ctx.restore();
    }
  };

  const pressNoteMarkerPlugin = {
    id: 'pressNoteMarkers',
    afterDatasetsDraw(chart) {
      pressNoteMarkerHits = [];
      const cfg = (chart.options.plugins && chart.options.plugins.pressNoteMarkers) || {};
      const dts = cfg.dates || [];
      const epTotals = cfg.epTotals || [];
      const fpValues = cfg.fpValues || [];
      const notesByDate = cfg.notesByDate || new Map();
      if (!dts.length) return;
      const xs = chart.scales.x;
      const ys = chart.scales.y;
      if (!xs || !ys || !chart.chartArea) return;
      const ctx = chart.ctx;
      const top = chart.chartArea.top;
      const epMeta = chart.getDatasetMeta(0); // cột ép xếp chồng 3 loại
      const fpMeta = chart.getDatasetMeta(3); // cột thành phẩm

      // Đơn vị "m³" nằm trên cùng của trục Y (không lặp lại ở từng vạch)
      ctx.save();
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('m³', chart.chartArea.left - 6, top - 4);
      ctx.restore();

      // Lượt 1: dấu "!" vàng cho các ngày có ghi chú giải trình
      const markerByDate = {};
      dts.forEach((d, i) => {
        const text = notesByDate.get(d);
        if (!text) return;
        const epVal = epTotals[i] || 0;
        const fpVal = fpValues[i] || 0;
        const useFp = fpVal > epVal;
        const meta = useFp ? fpMeta : epMeta;
        const bar = meta && meta.data ? meta.data[i] : null;
        const x = bar ? bar.x : xs.getPixelForValue(i);
        let y = ys.getPixelForValue(useFp ? fpVal : epVal) - 14;
        if (y < top + 12) y = top + 12;
        markerByDate[d] = { x, y, onEp: !useFp };
        pressNoteMarkerHits.push({ x, y, r: 12, date: d, text });
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', x, y + 0.5);
        ctx.restore();
      });

      // Lượt 2: tổng thể tích trên đỉnh cột ép bên trái (né dấu "!" nếu có)
      dts.forEach((d, i) => {
        const epVal = epTotals[i] || 0;
        if (epVal <= 0) return;
        const epBar = epMeta && epMeta.data ? epMeta.data[i] : null;
        if (!epBar) return;
        let y = ys.getPixelForValue(epVal) - 4;
        const m = markerByDate[d];
        if (m && m.onEp && m.y - 10 < y) y = m.y - 10;
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(fmtVolShort(epVal), epBar.x, y);
        ctx.restore();
      });

      // Lượt 3: nội dung đầy đủ của TẤT CẢ ghi chú (khi bật nút "Hiện Ghi Chú")
      if (!cfg.showText) return;
      const noteFont = '10px sans-serif';
      const maxTextW = 150;
      const maxLines = 4;
      const lineH = 12;
      const padX = 6, padY = 4;
      dts.forEach((d, i) => {
        const text = notesByDate.get(d);
        if (!text) return;
        const m = markerByDate[d];
        if (!m) return;
        ctx.save();
        ctx.font = noteFont;
        const lines = wrapNoteText(ctx, text, maxTextW, maxLines);
        if (!lines.length) { ctx.restore(); return; }
        const boxW = Math.min(maxTextW, Math.max(...lines.map(l => ctx.measureText(l).width))) + padX * 2;
        const boxH = lines.length * lineH + padY * 2 - 2;
        let bx = m.x - boxW / 2;
        const minX = chart.chartArea.left + 2;
        const maxX = chart.chartArea.right - boxW - 2;
        if (bx < minX) bx = minX;
        if (bx > maxX) bx = maxX;
        let by = m.y - 12 - boxH; // đặt phía trên dấu "!"
        if (by < top + 2) by = top + 2;
        roundedRectPath(ctx, bx, by, boxW, boxH, 5);
        ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#f59e0b';
        ctx.stroke();
        ctx.fillStyle = '#92400e';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((ln, li) => ctx.fillText(ln, bx + padX, by + padY + li * lineH));
        ctx.restore();
        // Bấm vào nội dung ghi chú cũng mở form sửa (thêm vùng bấm hình chữ nhật)
        pressNoteMarkerHits.push({ rect: { x: bx, y: by, w: boxW, h: boxH }, date: d, text });
      });
    }
  };

  // Tìm dấu "!" vàng / nhãn ghi chú tại vị trí con trỏ (evt của Chart.js v4 có sẵn tọa độ x/y)
  function findPressNoteMarkerHit(evt) {
    if (!evt || !pressNoteMarkerHits.length) return null;
    const x = (evt.x != null) ? evt.x : (evt.native ? evt.native.offsetX : null);
    const y = (evt.y != null) ? evt.y : (evt.native ? evt.native.offsetY : null);
    if (x == null || y == null) return null;
    return pressNoteMarkerHits.find(m => {
      if (m.rect) { // vùng nhãn nội dung ghi chú (hình chữ nhật)
        return x >= m.rect.x && x <= m.rect.x + m.rect.w && y >= m.rect.y && y <= m.rect.y + m.rect.h;
      }
      return Math.hypot(x - m.x, y - m.y) <= m.r;
    }) || null;
  }

  // ── Cửa sổ hiển thị của biểu đồ ép ván ──
  // Chỉ vẽ tối đa 14 cột (≈2 tuần) trên máy tính / 7 cột (≈1 tuần) trên điện thoại;
  // vuốt trái/phải (chuột hoặc cảm ứng) trên biểu đồ để xem thêm các ngày khác.
  function pressWinSize() {
    return uiChartWinSize(); // 14 cột máy tính / 7 cột điện thoại (dùng chung utils)
  }
  function pressChartFilteredRecords() {
    let records = state.pressRecords.filter(r => r.date);
    if (state.pressYearFilter !== 'all') {
      records = records.filter(r => String(r.year || getDateYear(r.date)) === String(state.pressYearFilter));
    }
    if (state.pressWeekFilter !== 'all') {
      records = records.filter(r => pressRecordWeek(r) === parseInt(state.pressWeekFilter));
    }
    return records;
  }
  // Cửa sổ hiện tại: { start (cột đầu), size (số cột), total (tổng ngày có dữ liệu) }
  // Mặc định neo CUỐI (hiện các tuần mới nhất); start được kẹp vào [0, total − size].
  function pressChartWindow(total) {
    const size = Math.max(1, Math.min(pressWinSize(), Math.max(total, 1)));
    const raw = state.pressChartWinStart;
    let start = (raw == null) ? NaN : Number(raw); // null/undefined → mặc định neo cuối
    if (!Number.isFinite(start) || start < 0) start = Math.max(0, total - size);
    start = Math.min(Math.max(start, 0), Math.max(0, total - size));
    return { start, size, total };
  }

  // ── Vuốt trái/phải trên biểu đồ (chuột/cảm ứng) → dịch cửa sổ hiển thị ──
  // Dùng chung attachChartPanDrag (utils.js) — cùng cơ chế với biểu đồ Nguyên liệu.
  let pressChartPan = null;
  function pressChartFilteredDates() {
    return [...new Set(pressChartFilteredRecords().map(r => r.date))].sort();
  }
  function attachPressChartDrag() {
    const canvas = document.getElementById('press-chart');
    if (!canvas) return;
    if (!pressChartPan) {
      const total = () => pressChartFilteredDates().length;
      pressChartPan = attachChartPanDrag(canvas, {
        canDrag: () => total() > pressChartWindow(total()).size,
        getStart: () => pressChartWindow(total()).start,
        setStart: (v) => { state.pressChartWinStart = v; },
        clamp: (v) => {
          const t = total();
          return Math.min(Math.max(v, 0), Math.max(0, t - pressChartWindow(t).size));
        },
        span: () => pressChartWindow(total()).size,
        onShift: () => renderPressChart()
      });
    }
    return pressChartPan;
  }

  // ── Dải màu tuần trên trục X: các ngày cùng tuần chung 1 dải, xen kẽ màu theo
  // tuần; NHÃN DUY NHẤT 1 DÒNG: "Tuần 39 · TB ngày 1/2,33 m³"
  //   • Số TRƯỚC gạch chéo = TB ngày của CỘT PHẢI "Thành phẩm tương đương".
  //   • Số SAU gạch chéo    = TB ngày của CỘT TRÁI  "tất cả các loại" (t1+t2+t3).
  //   (Mỗi ngày biểu đồ vẽ 2 cột riêng biệt → tính TB theo từng cột,
  //    KHÔNG cộng tổng cả 2 cột.)
  // Số liệu do renderPressChart tính, truyền qua opts.stats. Dải hẹp thì tự rút
  // gọn (giảm cỡ chữ trước, rồi bỏ chữ) cho vừa chiều rộng — KHÔNG xuống dòng ──
  const pressWeekBandPlugin = {
    id: 'pressWeekBands',
    afterDraw(chart, args, opts) {
      const groups = opts && opts.groups;
      const stats = (opts && opts.stats) || {};
      const xScale = chart.scales && chart.scales.x;
      const area = chart.chartArea;
      if (!groups || !groups.length || !xScale || !area) return;
      const count = groups[groups.length - 1].i1 + 1;
      const half = count > 1 ? Math.abs(xScale.getPixelForValue(1) - xScale.getPixelForValue(0)) / 2 : area.width / 2;
      const H = 20;
      const y1 = chart.height - 4;
      const y0 = y1 - H;
      const colors = [
        { fill: 'rgba(14,165,233,0.16)', text: '#0369a1' },
        { fill: 'rgba(139,92,246,0.16)', text: '#6d28d9' }
      ];
      const ctx = chart.ctx;
      ctx.save();
      const FONT_FAM = 'system-ui, -apple-system, "Segoe UI", sans-serif';
      const SIZES = [10, 9, 8]; // giảm cỡ chữ TRƯỚC khi phải bỏ phần chữ/ số
      const setFont = px => { ctx.font = `600 ${px}px ${FONT_FAM}`; };
      const textW = t => (ctx && typeof ctx.measureText === 'function' ? ctx.measureText(t).width : t.length * 5);
      groups.forEach((g, gi) => {
        const c = colors[gi % 2];
        const x0 = Math.max(area.left, xScale.getPixelForValue(g.i0) - half + 1);
        const x1 = Math.min(area.right, xScale.getPixelForValue(g.i1) + half - 1);
        if (x1 - x0 < 2) return;
        // Số TB ngày của tuần (nếu có). Ưu tiên 1 dòng đầy đủ; dải hẹp thì theo
        // thứ tự: bỏ "TB ngày … m³" → bỏ cả chữ "Tuần" — LUÔN cố giữ 2 con số.
        const s = stats && stats[g.week];
        const has = !!(s && s.days > 0);
        const tbFull = has ? ` · TB ngày ${fmtThanh(s.avgProduct)}/${fmtThanh(s.avgAll)} m³` : '';
        const tbShort = has ? ` · ${fmtThanh(s.avgProduct)}/${fmtThanh(s.avgAll)}` : '';
        const candidates = [
          `Tuần ${g.week}${tbFull}`,
          `Tuần ${g.week}${tbShort}`,
          `T${g.week}${tbShort}`,
          `Tuần ${g.week}`,
          `T${g.week}`
        ];
        const avail = (x1 - x0) - 8; // chừa 2 bên 4px
        let picked = null;
        for (const cand of candidates) {
          for (const sz of SIZES) {
            setFont(sz);
            if (textW(cand) <= avail) { picked = { text: cand, size: sz }; break; }
          }
          if (picked) break;
        }
        if (!picked) { setFont(10); picked = { text: `T${g.week}`, size: 10 }; }
        setFont(picked.size);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, x1 - x0, H, 5);
        else ctx.rect(x0, y0, x1 - x0, H);
        ctx.fillStyle = c.fill;
        ctx.fill();
        ctx.fillStyle = c.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(picked.text, (x0 + x1) / 2, y0 + H / 2);
      });
      ctx.restore();
    }
  };

  // Biểu đồ: thể tích ván thô & thành phẩm tương đương mỗi ngày, nhóm theo tuần
  function renderPressChart() {
    const canvas = document.getElementById('press-chart');
    if (!canvas || !window.Chart) return;
    attachPressChartDrag(); // vuốt trái/phải để xem thêm các ngày (gắn 1 lần)
    // Đồng bộ nhãn nút "Hiện Ghi Chú" với trạng thái đang lưu
    updatePressNotesToggleButton();
    if (state.pressChartInstance) { state.pressChartInstance.destroy(); state.pressChartInstance = null; }

    const records = pressChartFilteredRecords();
    const allDates = pressChartFilteredDates();
    const win = pressChartWindow(allDates.length);
    const dates = allDates.slice(win.start, win.start + win.size); // chỉ vẽ cửa sổ hiện tại

    // Gom thể tích theo ngày (TỔNG của các loại ván thô/thành phẩm trong ngày)
    // Phân loại từng lượt ép trong ngày thành 3 loại thể tích ép:
    //   t2 — có Ván thô tạo ra dương: toàn bộ vt volume thuộc "Chỉ BTP", kể cả khi cũng có TP
    //   t1 — không có Ván thô tạo ra và TP dương; đầu vào không là kích thước ván thô đã ghi
    //   t3 — không có Ván thô tạo ra và TP dương; đầu vào chứa kích thước ván thô đã ghi
    //        trước đó, hoặc lượt legacy không khai đầu ra dùng thể tích đầu vào
    // Thành phẩm tương đương ở cột phải vẫn lấy riêng fpDim × finishedQty.
    // Dùng CHUNG pressRecordVolumeOf với thẻ ngày nên 2 nơi luôn khớp số.
    // Gom cho TOÀN BỘ ngày trong bộ lọc (không giới hạn cửa sổ) để nhãn tuần
    // "TB ngày" tính trọn tuần, không đổi theo lúc người dùng vuốt/trượt biểu đồ.
    const byDay = {}; // date -> { t1, t2, t3, fp }
    records.forEach(r => {
      if (!byDay[r.date]) byDay[r.date] = { t1: 0, t2: 0, t3: 0, fp: 0 };
      const d = byDay[r.date];
      const vt = (r.vanTho || []).reduce((s, l) => s + dimVolume(l.vtDim, l.vtQty), 0);
      const fp = dimVolume(r.fpDim, r.finishedQty);
      const chartType = pressRecordChartClassificationOf(r, state.pressRecords);
      if (chartType === 't2') d.t2 += vt;
      else if (chartType === 't1') d.t1 += fp;
      else if (chartType === 't3') d.t3 += fp > 0 ? fp : pressRecordVolumeOf(r);
      d.fp += fp;
    });

    if (dates.length === 0) {
      const ctx = canvas.getContext('2d');
      state.pressChartInstance = new Chart(ctx, {
        type: 'bar',
        data: { labels: [], datasets: [] },
        options: { responsive: true, maintainAspectRatio: false }
      });
      return;
    }

    // Nhãn trục X: ngày (dd/mm) — tên tuần hiển thị trong DẢI MÀU dưới trục (plugin)
    const labels = dates.map(d => fmtDateDM(d));
    const hourValues = dates.map(d => +(epVanSnapshotOf(d).hours || 0).toFixed(2));
    const hourAxisMax = Math.max(200, Math.ceil(Math.max(...hourValues, 0) / 20) * 20);

    // Nhóm ngày theo tuần → dải màu xen kẽ dưới trục X, tên "Tuần X" căn giữa
    const weekGroups = [];
    dates.forEach((d, i) => {
      const wk = getWeekNumber(getISOWeekString(d));
      const last = weekGroups[weekGroups.length - 1];
      if (last && last.week === wk) last.i1 = i;
      else weekGroups.push({ week: wk, i0: i, i1: i });
    });

    // ── TRUNG BÌNH ÉP VÁN THEO NGÀY CỦA TỪNG TUẦN (nhãn dải tuần) ──
    //   • Mẫu số = số ngày CÓ lượt ép trong tuần (tuần làm 5 ngày → chia 5).
    //   • avgProduct = TB ngày của CỘT PHẢI "Thành phẩm tương đương" (= byDay.fp).
    //   • avgAll     = TB ngày của CỘT TRÁI "tất cả các loại" = t1 + t2 + t3.
    //     MỖI NGÀY VẼ 2 CỘT (stack ép | stack fp) → tính theo TỪNG CỘT RIÊNG,
    //     KHÔNG được cộng gộp cả 2 cột (vậy fp chỉ được đếm 1 lần ở avgProduct).
    // Tính trên TOÀN BỘ ngày trong bộ lọc (không theo cửa sổ vuốt) → số liệu
    // của một tuần không đổi khi người dùng vuốt biểu đồ sang ngày khác.
    const weekStats = {}; // week (number) -> { days, avgProduct, avgAll }
    Object.keys(byDay).forEach(d => {
      const wk = getWeekNumber(getISOWeekString(d));
      const s = weekStats[wk] || (weekStats[wk] = { days: 0, sumFp: 0, sumAll: 0 });
      const v = byDay[d];
      s.days += 1;
      s.sumFp += v.fp;              // cột PHẢI — thành phẩm tương đương
      s.sumAll += v.t1 + v.t2 + v.t3; // cột TRÁI — tất cả các loại (KHÔNG + fp)
    });
    Object.keys(weekStats).forEach(wk => {
      const s = weekStats[wk];
      s.avgProduct = s.days ? (s.sumFp / s.days) : 0;
      s.avgAll = s.days ? (s.sumAll / s.days) : 0;
    });

    const notesByDate = getPressNotesByDate();
    const ctx = canvas.getContext('2d');
    state.pressChartInstance = new Chart(ctx, {
      type: 'bar',
      plugins: [pressHourLinePlugin, pressNoteMarkerPlugin, pressWeekBandPlugin],
      data: {
        labels,
        datasets: [
          { label: 'Có thể chuyển TP ngay', data: dates.map(d => +(byDay[d].t1).toFixed(4)), backgroundColor: '#0ea5e9', stack: 'ep', borderRadius: 4 },
          { label: 'Chỉ BTP', data: dates.map(d => +(byDay[d].t2).toFixed(4)), backgroundColor: '#94a3b8', stack: 'ep', borderRadius: 4 },
          { label: 'BTP sang TP', data: dates.map(d => +(byDay[d].t3).toFixed(4)), backgroundColor: '#8b5cf6', stack: 'ep', borderRadius: 4 },
          { label: 'Thành phẩm tương đương (m³)', data: dates.map(d => +(byDay[d].fp).toFixed(4)), backgroundColor: '#15803d', stack: 'fp', borderRadius: 4 },
          { label: 'Giờ Ép', data: hourValues, type: 'line', yAxisID: 'yHours', order: 20, borderColor: '#dc2626', borderWidth: 0, backgroundColor: 'transparent', pointRadius: 0, pointHitRadius: 8, pointHoverRadius: 5, pointBorderWidth: 0, clip: false, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Chừa dải dưới trục X cho dải màu tuần (plugin pressWeekBands)
        layout: { padding: { bottom: 28 } },
        // Bấm/chạm vào CỘT → chuyển khung "Lượt Ép" + highlight thẻ ngày cùng ngày;
        // bấm/chạm vào dấu "!" vàng → mở form sửa ghi chú giải trình ngày đó
        onClick: (evt, elements) => {
          if (pressChartPan && pressChartPan.consumeMoved()) return; // vừa vuốt xong → không phải click
          const markerHit = findPressNoteMarkerHit(evt);
          if (markerHit) {
            hidePressNotePopover();
            openPressNoteModal(markerHit.date); // tự thoát toàn màn hình nếu đang bật
            return;
          }
          if (!elements || !elements.length) return;
          const date = dates[elements[0].index];
          if (date) highlightPressDayCardByDate(date);
        },
        onHover: (evt, elements) => {
          if (pressChartPan && (pressChartPan.dragging() || pressChartPan.consumeMoved())) { hidePressNotePopover(); return; } // đang/vừa vuốt
          const target = evt && evt.native ? evt.native.target : null;
          const markerHit = findPressNoteMarkerHit(evt);
          if (target) target.style.cursor = markerHit ? 'help' : ((elements && elements.length) ? 'pointer' : 'default');
          if (markerHit && evt.native) {
            showPressNotePopover(markerHit.text, evt.native.clientX, evt.native.clientY, markerHit.date, null);
          } else if (!markerHit) {
            hidePressNotePopover();
          }
        },
        plugins: {
          pressHourLine: { hourValues, dates },
          pressNoteMarkers: {
            dates,
            epTotals: dates.map(d => +(byDay[d].t1 + byDay[d].t2 + byDay[d].t3).toFixed(4)),
            fpValues: dates.map(d => +(byDay[d].fp).toFixed(4)),
            notesByDate,
            showText: !!state.pressNotesExpanded // nút "Hiện Ghi Chú" đang bật → vẽ nội dung tất cả ghi chú
          },
          pressWeekBands: { groups: weekGroups, stats: weekStats }, // dải màu tuần dưới trục X (kèm TB ngày)
          legend: { display: true, position: 'top', labels: { font: { size: 11 }, boxWidth: 12 } },
          tooltip: {
            callbacks: {
              title: items => {
                if (!items.length) return '';
                const d = dates[items[0].dataIndex];
                return `Tuần ${getWeekNumber(getISOWeekString(d))} • ${fmtDateDM(d)}`;
              },
              label: c => c.dataset.yAxisID === 'yHours'
                ? ` Giờ Ép: ${Number(c.parsed.y).toFixed(2)} giờ`
                : ` ${c.dataset.label}: ${Number(c.parsed.y).toFixed(4)} m³`
            }
          }
        },
        scales: {
          x: { beginAtZero: true, stacked: true, ticks: { font: { size: 10 } } },
          y: { beginAtZero: true, stacked: true, ticks: { font: { size: 10 }, callback: (v) => Number(v).toFixed(1) } },
          yHours: { position: 'right', beginAtZero: true, min: 0, max: hourAxisMax, title: { display: true, text: 'Giờ' }, grid: { drawOnChartArea: false }, ticks: { stepSize: 40, font: { size: 10 } } }
        }
      }
    });
  }

  // Bật/tắt hiển thị NỘI DUNG của tất cả ghi chú giải trình ngay trên biểu đồ
  // (nút "Hiện Ghi Chú" dưới biểu đồ ép ván)
  function togglePressNotesExpanded() {
    state.pressNotesExpanded = !state.pressNotesExpanded;
    updatePressNotesToggleButton();
    hidePressNotePopover();
    renderPressChart();
  }

  // Đồng bộ nhãn / màu / chú thích của nút "Hiện Ghi Chú" theo trạng thái
  function updatePressNotesToggleButton() {
    const btn = document.getElementById('btn-toggle-press-notes');
    if (!btn) return;
    const on = !!state.pressNotesExpanded;
    const label = document.getElementById('btn-toggle-press-notes-label');
    if (label) label.textContent = on ? 'Ẩn Ghi Chú' : 'Hiện Ghi Chú';
    btn.classList.toggle('notes-on', on);
    btn.title = on
      ? 'Ẩn nội dung tất cả ghi chú giải trình trên biểu đồ'
      : 'Hiện nội dung tất cả ghi chú giải trình ngay trên biểu đồ';
  }

  // Bấm/chạm vào CỘT trong biểu đồ "Thể Tích Ván Ép Theo Ngày" → tự chuyển về
  // khung "Lượt Ép", highlight THẺ NGÀY cùng ngày (khớp data-date) và cuộn tới.
  // (Bảng "Danh Sách Lượt Ép" đã gỡ — mọi ngày đều có trong thẻ ngày.)
  function highlightPressDayCardByDate(date) {
    if (!date) return;
    // Thoát chế độ biểu đồ toàn màn hình (nếu đang bật) trước khi về khung Lượt Ép
    const canvas = document.getElementById('press-chart');
    const card = canvas && canvas.closest ? canvas.closest('.press-chart-card') : null;
    if (card && card.classList.contains('chart-expanded')) collapseChartCard(card);
    // Đang ở khung Biểu Đồ → chuyển về khung Lượt Ép (nơi chứa thẻ ngày)
    switchX2EpVanFrame('list');
    const box = document.getElementById('x2-epv-day-cards');
    if (!box || !box.querySelectorAll) return;
    let first = null;
    box.querySelectorAll('.x2-day-card[data-date]').forEach(el => {
      const match = el.dataset && el.dataset.date === date;
      el.classList.toggle('press-row-highlight', match);
      if (match && !first) first = el;
    });
    if (first && first.scrollIntoView) {
      first.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      // Nhấp nháy để dễ định vị (bấm lại cùng cột vẫn chạy hiệu ứng)
      first.classList.remove('press-row-flash');
      void first.offsetWidth;
      first.classList.add('press-row-flash');
    }
  }

  // ── CÔNG NHÂN ÉP: suy ra TỰ ĐỘNG từ phân vị "Ép" theo ngày (tab Nhân Sự) ──
  // Không còn nhập tay: cột trong bảng, preview trong form và modal chi tiết
  // đều đọc từ hrWorkersForPress(ngày lượt ép) — người ĐI LÀM & được phân vị Ép.
  // Modal chi tiết: từng công nhân kèm bộ phận, ghi chú chấm công và các vị trí
  // được phân trong ngày. Cột "Giờ Ép" từng người sẽ bổ sung ở giai đoạn sau.
  function openPressWorkersModal(recordId) {
    const r = (state.pressRecords || []).find(x => x.id === recordId);
    if (!r) return;
    const modal = document.getElementById('modal-press-workers');
    if (!modal) return;
    const titleEl = document.getElementById('press-workers-modal-title');
    const dateLabel = fmtDateDM(r.date);
    const summaryEl = document.getElementById('press-workers-summary');
    const tbody = document.getElementById('press-workers-body');
    if (!tbody) return;

    // Danh sách công nhân: ƯU TIÊN tên đã lưu trên lượt ép (kể cả trước khi có
    // chấm công — theo quy trình mới: chưa có dữ liệu Nhân Sự thì để trống nên
    // lượt ép cũ có thể vẫn giữ tên tay). Nếu lượt ép KHÔNG lưu tên (quy trình
    // mới) → suy ra theo THÀNH PHẨM: TP "Bullig..." lấy phân vị "Chọn thanh
    // Bullig", TP thường lấy phân vị "Ép" — theo ngày lượt ép ở tab Nhân Sự.
    // Mỗi tên được đối chiếu: hồ sơ Nhân Sự + chấm công + phân vị + đơn nghỉ duyệt.
    const savedNames = String(r.worker || '').split(',').map(s => s.trim()).filter(Boolean);
    const posPattern = pressPositionPatternFor(r.productName, productIsBullig(r.productId));
    const names = savedNames.length ? savedNames : hrWorkersForProduct(r.date, r.productName, productIsBullig(r.productId)).map(w => w.name);
    if (titleEl) titleEl.innerHTML = `<i data-lucide="users"></i> Công Nhân Ép — Lượt ${dateLabel} (${names.length} người)`;

    if (!names.length) {
      if (summaryEl) summaryEl.innerHTML = `<span class="hr-stat-chip"><i data-lucide="info"></i> Chưa có ai được phân vị Ép ngày <strong>${dateLabel}</strong> — cập nhật ở tab Nhân Sự.</span>`;
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding:22px;color:var(--text-muted);">
        <i data-lucide="user-x" style="width:24px;height:24px;margin-bottom:6px;"></i>
        <p>Chưa có phân vị Ép trong ngày này — vào tab Nhân Sự, bảng "Chấm Công &amp; Phân Vị Theo Ngày" để phân.</p></td></tr>`;
      modal.classList.add('show');
      initLucide();
      return;
    }

    const rows = names.map(rawName => {
      const emp = hrEmpByName(rawName);
      const status = emp ? attStatusOf(emp.id, r.date) : '';
      const positions = emp ? hrPositionsNamesOf(emp.id, r.date) : [];
      const leave = emp ? approvedLeaveOn(emp.id, r.date) : null;
            return { name: rawName, emp, status, positions, leave, isPress: positions.some(n => posPattern.test(n)) };
    });
    const matched = rows.filter(x => x.emp).length;
    const pressCount = rows.filter(x => x.isPress).length;

    const statusCell = (x) => {
      if (!x.emp) return '<span class="hr-chip warn">Chưa có hồ sơ</span>';
      if (x.leave || x.status === 'leave') return '<span class="hr-chip warn">Nghỉ có phép</span>';
      if (x.status === 'work') return '<span class="hr-chip ok">Đi làm ✓</span>';
      if (x.status === 'absent') return '<span class="hr-chip bad">Vắng</span>';
      return '<span class="text-muted">— Chưa chấm —</span>';
    };

    tbody.innerHTML = rows.map((x, i) => {
      const posCell = (x.positions || []).length
                ? x.positions.map(n => `<span class="hr-chip ${posPattern.test(n) ? 'ok' : ''}" style="${posPattern.test(n) ? '' : 'background:var(--bg-subtle);color:var(--text-main);'}">${escapeHTML(n)}</span>`).join(' ')
        : '<span class="text-muted">—</span>';
      const note = (x.emp && (attRecordOf(x.emp.id, r.date) || {}).note) || '';
      return `<tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHTML(x.name)}</strong>${x.emp && x.leave ? ' <span class="hr-chip warn" title="Có đơn nghỉ đã duyệt trong ngày này">Nghỉ có phép</span>' : ''}</td>
        <td class="hr-emp-code">${x.emp ? escapeHTML(x.emp.code || '—') : '<span class="text-muted">Chưa có hồ sơ</span>'}</td>
        <td>${x.emp ? escapeHTML(x.emp.department || '—') : '—'}</td>
        <td>${statusCell(x)}${note ? `<div class="text-muted" style="font-size:0.75rem;" title="${escapeHTML(note)}">${escapeHTML(note)}</div>` : ''}</td>
        <td>${posCell}</td>
      </tr>`;
    }).join('');

    if (summaryEl) {
      summaryEl.innerHTML =
        `<span class="hr-stat-chip"><i data-lucide="users"></i> Công nhân: <strong>${rows.length}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="user-check"></i> Khớp hồ sơ Nhân Sự: <strong>${matched}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="check-circle-2"></i> Được phân vị Ép: <strong>${pressCount}</strong></span>`;
    }
    modal.classList.add('show');
    initLucide();
  }

  function closePressWorkersModal() {
    document.getElementById('modal-press-workers')?.classList.remove('show');
  }

  // Ô xem trước trong FORM lượt ép: danh sách công nhân tự động theo Ngày Ép
  function refreshPressWorkersPreview() {
    const box = document.getElementById('press-workers-auto');
    if (!box) return;
    const dateVal = document.getElementById('press-date')?.value;
    if (!dateVal) {
      box.innerHTML = 'Chọn <strong>Ngày Ép</strong> để xem danh sách công nhân tự động.';
      box.classList.add('muted');
      return;
    }
    const productName = selectedPressProductName();
    const productIdSel = document.getElementById('press-product')?.value || '';
    let workers = hrWorkersForProduct(dateVal, productName, productIsBullig(productIdSel));
    const shiftIdx = pressShiftValueOf();
    if (shiftIdx != null) {
      const pattern = pressPositionPatternFor(productName, productIsBullig(productIdSel));
      const names = new Set();
      hrAssignmentsOf(dateVal).forEach(a => {
        const idx = a.shiftIdx == null ? 0 : (Number(a.shiftIdx) === 1 ? 1 : 0);
        if (idx !== shiftIdx) return;
        if (!pattern.test(hrPosName(a.positionId))) return;
        const emp = hrEmpById(a.employeeId);
        if (emp && emp.name) names.add(String(emp.name));
      });
      workers = [...names].map(name => ({ name }));
    }
    const posLabel = pressWorkersPositionLabel(productName, productIsBullig(productIdSel));
    if (!workers.length) {
      box.innerHTML = `Chưa có ai được phân vị <strong>${escapeHTML(posLabel)}</strong> ngày <strong>${fmtDateDM(dateVal)}</strong> — công nhân để trống. Cập nhật ở tab Nhân Sự (Chấm Công &amp; Phân Vị Theo Ngày).`;
      box.classList.add('muted');
      return;
    }
    box.classList.remove('muted');
    box.innerHTML = `<strong>${posLabel} — ${workers.length} người:</strong> ${workers.map(w => escapeHTML(w.name)).join(', ')}`;
  }

  // Nhãn vị trí phân theo thành phẩm (cho thông báo trong form lượt ép):
  // TP "Bullig..." → "Chọn thanh Bullig"; TP thường → "Ép".
  //   isBullig = true khi định mức của TP có "Sử Dụng Nan = Bullig" (tên sản phẩm
  //   nay chỉ còn kích thước, không còn chữ "Bullig" để nhận diện).
    function pressWorkersPositionLabel(productName, isBullig) {
    const bull = isBullig === true || /bullig/i.test(String(productName || ''));
    return bull ? 'Chọn thanh Bullig' : 'Ép';
  }

  // Định mức của 1 sản phẩm có "Sử Dụng Nan = Bullig" không (fallback theo tên cũ)
  function productIsBullig(productId) {
    const rate = (state.materialRates || []).find(r => r.id === productId);
    if (!rate) return false;
    return rateNanUse(rate) === 'Bullig' || /bullig/i.test(String(rate.product || ''));
  }

  // Tên thành phẩm đang chọn trong form (theo id select #press-product)
  function selectedPressProductName() {
    const productId = document.getElementById('press-product')?.value || '';
    const rate = (state.materialRates || []).find(r => r.id === productId);
    return rate ? (rate.product || rate.name || '') : '';
  }

  // ── POPOVER hiển thị nội dung ghi chú (dùng chung cho biểu đồ & bảng) ──
  let notePopoverSource = null;
  function ensureNotePopoverEl() {
    let el = document.getElementById('press-note-popover');
    if (!el) {
      el = document.createElement('div');
      el.id = 'press-note-popover';
      el.innerHTML = '<div class="press-note-popover-text"></div>' +
        '<button type="button" class="press-note-popover-edit"><i data-lucide="edit-3"></i> Sửa ghi chú</button>';
      document.body.appendChild(el);
      initLucide();
    }
    return el;
  }

  function showPressNotePopover(text, clientX, clientY, date, sourceEl) {
    if (!text) return;
    const el = ensureNotePopoverEl();
    // Bấm lại đúng biểu tượng đang mở → ẩn (toggle cho cảm ứng)
    if (sourceEl && notePopoverSource === sourceEl && el.style.display === 'block') {
      hidePressNotePopover();
      return;
    }
    notePopoverSource = sourceEl || null;
    const textEl = el.querySelector('.press-note-popover-text');
    if (textEl) textEl.textContent = text;
    const editBtn = el.querySelector('.press-note-popover-edit');
    if (editBtn) {
      editBtn.style.display = (date && requireEditPermission()) ? 'inline-flex' : 'none';
      editBtn.dataset.date = date || '';
    }
    el.style.display = 'block';
    // Đo kích thước & kẹp trong khung nhìn
    const rect = el.getBoundingClientRect();
    let left = clientX + 12;
    let top = clientY + 14;
    if (Number.isFinite(window.innerWidth) && left + rect.width > window.innerWidth - 8) {
      left = Math.max(8, clientX - rect.width - 12);
    }
    if (Number.isFinite(window.innerHeight) && top + rect.height > window.innerHeight - 8) {
      top = Math.max(8, clientY - rect.height - 14);
    }
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }

  function hidePressNotePopover() {
    const el = document.getElementById('press-note-popover');
    // Chặn sớm khi popover đang ẩn: listener cuộn (capture) bắn RẤT nhiều lần
    // trong một lần cuộn — đừng ghi style mỗi lần (ép invalidate style vô ích)
    if (!el || el.style.display === 'none') { notePopoverSource = null; return; }
    el.style.display = 'none';
    notePopoverSource = null;
  }

  // ── MODAL: tạo/sửa/xóa ghi chú giải trình ──
  function openPressNoteModal(date) {
    if (!requireEditPermission()) return;
    // Thoát chế độ toàn màn hình của biểu đồ (nếu đang bật) để form ghi chú
    // hiển thị đúng trên điện thoại (fullscreen chỉ render nội dung thẻ biểu đồ)
    const pressCanvas = document.getElementById('press-chart');
    const chartCard = pressCanvas && pressCanvas.closest ? pressCanvas.closest('.press-chart-card') : null;
    if (chartCard && chartCard.classList.contains('chart-expanded')) collapseChartCard(chartCard);
    const modal = document.getElementById('modal-press-note');
    if (!modal) return;
    const form = document.getElementById('press-note-form');
    if (form) form.reset();
    hidePressNotePopover();
    const note = date ? (state.pressNotes || []).find(n => n.date === date) : null;
    document.getElementById('press-note-id').value = note ? note.id : '';
    document.getElementById('press-note-date').value = note ? note.date : (date || todayLocalISO());
    document.getElementById('press-note-text').value = note ? note.text : '';
    const delBtn = document.getElementById('btn-delete-press-note');
    if (delBtn) delBtn.style.display = note ? '' : 'none';
    const titleEl = document.getElementById('press-note-modal-title');
    if (titleEl) {
      titleEl.innerHTML = `<i data-lucide="sticky-note"></i> ${note ? 'Sửa Ghi Chú Giải Trình' : 'Thêm Ghi Chú Giải Trình'}`;
    }
    modal.classList.add('show');
    initLucide();
  }

  function closePressNoteModal() {
    document.getElementById('modal-press-note')?.classList.remove('show');
  }

  function handlePressNoteSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const id = document.getElementById('press-note-id').value;
    const date = document.getElementById('press-note-date').value;
    const text = document.getElementById('press-note-text').value.trim();
    if (!date) { showToast('Vui lòng chọn ngày!', 'error'); return; }
    if (!text) { showToast('Vui lòng nhập nội dung giải trình!', 'error'); return; }
    state.pressNotes = state.pressNotes || [];
    // 1 ngày 1 ghi chú — nếu ngày đã có ghi chú khác thì cập nhật nội dung bản ghi đó
    const dup = state.pressNotes.find(n => n.date === date && n.id !== id);
    const nowIso = new Date().toISOString();
    if (dup) {
      dup.text = text;
      dup.updatedAt = nowIso;
      showToast(`Ngày ${fmtDateDM(date)} đã có ghi chú — đã cập nhật nội dung.`, 'info');
    } else if (id) {
      const idx = state.pressNotes.findIndex(n => n.id === id);
      if (idx !== -1) {
        state.pressNotes[idx] = { ...state.pressNotes[idx], date, text, updatedAt: nowIso };
      } else {
        state.pressNotes.push({ id, date, text, createdAt: nowIso, updatedAt: nowIso });
      }
    } else {
      state.pressNotes.push({ id: `pnote-${Date.now()}`, date, text, createdAt: nowIso, updatedAt: nowIso });
    }
    savePressNotes();
    closePressNoteModal();
    renderX2EpVanCard();
    showToast('Đã lưu ghi chú giải trình!', 'success');
  }

  function handlePressNoteDelete() {
    if (!requireEditPermission()) return;
    const id = document.getElementById('press-note-id').value;
    const note = (state.pressNotes || []).find(n => n.id === id);
    if (!note) return;
    if (!confirm(`Xóa ghi chú giải trình ngày ${fmtDateDM(note.date)}?`)) return;
    trackDeleted('pressNotes', id);
    state.pressNotes = state.pressNotes.filter(n => n.id !== id);
    savePressNotes();
    closePressNoteModal();
    renderX2EpVanCard();
    showToast('Đã xóa ghi chú giải trình', 'info');
  }

  // ─── BIỂU ĐỒ TĨNH: KẾ HOẠCH vs ĐÃ ÉP (Dashboard) ─────────────
  // Gộp 2 nguồn dữ liệu (planningItems + pressRecords) — thứ mà biểu
  // đồ tùy chỉnh không làm được. Chiều cao cột LUÔN theo m³ (quy đổi
  // theo kích thước đọc từ tên sản phẩm, VD: 'Ván 1200x382x12'); nút
  // Số lượng/m³ chỉ đổi SỐ HIỂN THỊ trên cột & tooltip, giữ nguyên tỷ lệ cột.
  function getProductDimsStr(productId) {
    const rate = state.materialRates.find(r => r.id === productId);
    if (!rate) return '';
    const m = String(rate.product || '').match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i);
    return m ? `${m[1]}x${m[2]}x${m[3]}` : '';
  }

  // ─── KẾT QUẢ "CHỌN THANH" (thẻ Bullig — Xưởng 2) → CỘT "ĐÃ ÉP" ──
  // Thành phẩm ĐẠT của công đoạn nhỏ Chọn thanh (thành phẩm của Gia công Bullig)
  // được CỘNG vào cột Đã Ép của bảng "Kế Hoạch vs Đã Ép" (tab Tổng Quan):
  // khớp KÍCH THƯỚC của lượt Chọn thanh với TÊN sản phẩm Bullig trong Định Mức
  // (tab Kế Hoạch → Định Mức Nguyên Vật Liệu). Không khớp định mức nào → bỏ qua.
  function bulligPlanProductId(sizeKey) {
    const nums = String(sizeKey || '').match(/\d+(?:[.,]\d+)?/g) || [];
    if (nums.length !== 3) return '';
    // Nhận diện định mức Bullig theo "Sử Dụng Nan" (dữ liệu mới) HOẶC tên chứa
    // "bullig" (dữ liệu cũ) — tên sản phẩm nay chỉ còn kích thước.
    const rates = (state.materialRates || []).filter(r => r && (rateNanUse(r) === 'Bullig' || String(r.product || '').toLowerCase().includes('bullig')));
    const hit = rates.find(r => {
      const rn = String(r.product || '').match(/\d+(?:[.,]\d+)?/g) || [];
      return nums.every(n => rn.includes(n));
    });
    return hit ? hit.id : '';
  }
  // Danh sách kết quả Chọn thanh đã khớp sản phẩm kế hoạch: { productId, qty, date, sizeKey }
  function getBulligCtOutputRows() {
    return (state.xuong2BulligRecords || [])
      .filter(r => r && r.kind === 'ct' && (Number(r.qtyOk) || 0) > 0)
      .map(r => ({
        productId: bulligPlanProductId(r.inSizeKey),
        qty: Number(r.qtyOk) || 0,
        date: String(r.date || ''),
        sizeKey: String(r.inSizeKey || '')
      }))
      .filter(x => x.productId);
  }

  // ─── KẾT QUẢ KIỂM THANH (thẻ Kiểm Sau Sản Xuất — tab QC) → CỘT ĐÃ ÉP ──
  // Số thanh ĐẠT của các lượt QC Kiểm thanh (kind = thanh) được CỘNG vào cột
  // ĐÃ ÉP cho các sản phẩm ĐVT = THANH — TRỪ nhóm Bullig (nguồn riêng lấy từ
  // thẻ Bullig, công đoạn nhỏ Chọn Thanh — xem getBulligCtOutputRows ở trên).
  // Khớp KÍCH THƯỚC (cỡ thanh) với TÊN sản phẩm Định Mức (tab Kế Hoạch → Định
  // Mức Nguyên Vật Liệu); không khớp định mức nào → bỏ qua.
  function qcThanhPlanProductId(sizeKey) {
    const nums = String(sizeKey || '').match(/\d+(?:[.,]\d+)?/g) || [];
    if (nums.length !== 3) return '';
    // CHỈ định mức ĐVT = Thanh và KHÔNG phải Bullig (Bullig đã có nguồn riêng)
    const rates = (state.materialRates || []).filter(r => r && rateUnit(r) === 'Thanh' && rateNanUse(r) !== 'Bullig');
    const hit = rates.find(r => {
      const rn = String(r.product || '').match(/\d+(?:[.,]\d+)?/g) || [];
      return nums.every(n => rn.includes(n));
    });
    return hit ? hit.id : '';
  }
  // Danh sách kết quả Kiểm thanh đã khớp sản phẩm kế hoạch:
  // { productId, qty, date, sizeKey } — qty = Đạt + Ngoại lệ (Tổng đạt).
  function getQcThanhOutputRows() {
    return (state.qcFinalRecords || [])
      .map(r => {
        if (!r || r.kind !== 'thanh') return null;
        const passQty = (Number(r.qtyOk) || 0) + (Number(r.qtyExcept) || 0);
        if (passQty <= 0 || !String(r.sizeKey || '').trim()) return null;
        return {
          productId: qcThanhPlanProductId(r.sizeKey),
          qty: passQty,
          date: String(r.date || ''),
          sizeKey: String(r.sizeKey || '')
        };
      })
      .filter(Boolean)
      .filter(x => x.productId);
  }

  function isStockISODate(value) {
    const date = pressDateISOOf(value);
    return !!date;
  }

  function pressDateISOOf(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const validCalendarDate = (y, mo, d) => {
      if (!Number.isInteger(y) || y < 1 || !Number.isInteger(mo) || mo < 1 || mo > 12
        || !Number.isInteger(d) || d < 1) return false;
      const leap = (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return d <= days[mo - 1];
    };
    let m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (validCalendarDate(y, mo, d)) {
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    m = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[T\s].*)?$/);
    if (m) {
      const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
      if (validCalendarDate(y, mo, d)) {
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return '';
  }

  function isoWeekStartDate(year, week) {
    const y = Number(year), w = Number(week);
    if (!Number.isInteger(y) || y < 1 || !Number.isInteger(w) || w < 1 || w > 53) return '';
    const jan4 = new Date(Date.UTC(y, 0, 4));
    const mondayOffset = (jan4.getUTCDay() + 6) % 7;
    jan4.setUTCDate(jan4.getUTCDate() - mondayOffset + (w - 1) * 7);
    return jan4.toISOString().slice(0, 10);
  }

  const PRESS_INVENTORY_LIVE_START_DATE = '2026-10-05';

  function isoWeekEndDate(year, week) {
    const monday = isoWeekStartDate(year, week);
    if (!monday) return '';
    const sunday = new Date(`${monday}T00:00:00Z`);
    sunday.setUTCDate(sunday.getUTCDate() + 6);
    return sunday.toISOString().slice(0, 10);
  }

  function isoWeekParts(dateISO) {
    if (!isStockISODate(dateISO)) return null;
    const date = new Date(`${dateISO}T00:00:00Z`);
    const thursday = new Date(date);
    thursday.setUTCDate(date.getUTCDate() + 3 - ((date.getUTCDay() + 6) % 7));
    return { year: thursday.getUTCFullYear(), week: getWeekNumber(getISOWeekString(dateISO)) };
  }

  function pressRecordDateOf(record) {
    const normalized = pressDateISOOf(record && record.date);
    if (normalized) return normalized;
    const rawWeek = String((record && record.week) || '');
    const week = getWeekNumber(rawWeek);
    const match = rawWeek.match(/^(\d{4})-W/i);
    const year = Number((match && match[1]) || (record && record.year) || 0);
    return week > 0 ? isoWeekEndDate(year, week) : '';
  }

  function pressExportPeriodOf(record) {
    const rawWeek = String(record && record.week || '');
    const weeks = Array.isArray(record && record.weeks) && record.weeks.length
      ? record.weeks.map(Number).filter(week => Number.isInteger(week) && week >= 1 && week <= 53)
      : [getWeekNumber(rawWeek)].filter(week => week >= 1 && week <= 53);
    const week = weeks.length ? Math.max(...weeks) : 0;
    const yearMatch = rawWeek.match(/^(\d{4})-W/i);
    const year = Number(record && record.year) || Number(yearMatch && yearMatch[1]) || 0;
    return week ? { year, week } : null;
  }

  function pressExportPeriodDateOf(record) {
    const period = pressExportPeriodOf(record);
    return period ? isoWeekEndDate(period.year, period.week) : '';
  }

  function pressExportDateOf(record) {
    const normalized = pressDateISOOf(record && record.exportDate);
    if (normalized) return normalized;
    return pressExportPeriodDateOf(record);
  }

  function pressStockProductId(productId, name) {
    if (productId) return String(productId);
    const normalized = String(name || '').trim().toLowerCase();
    if (!normalized) return '';
    const rate = (state.materialRates || []).find(item =>
      String(item && item.product || '').trim().toLowerCase() === normalized);
    return rate ? String(rate.id) : '';
  }

  function pressInventoryEvents() {
    const events = [];
    const add = (date, productId, field, qty) => {
      const amount = Number(qty);
      const normalizedDate = pressDateISOOf(date);
      const period = isoWeekParts(normalizedDate);
      if (!period || !productId || !Number.isFinite(amount) ||
        (field === 'adjusted' ? amount === 0 : amount <= 0)) return;
      events.push({ date: normalizedDate, year: period.year, week: period.week, productId, field, qty: amount });
    };

    (state.pressRecords || []).forEach(record => {
      if (!record) return;
      add(pressRecordDateOf(record), pressStockProductId(record.productId, record.productName), 'produced', record.finishedQty);
    });
    getBulligCtOutputRows().forEach(record => {
      add(record.date, pressStockProductId(record.productId), 'produced', record.qty);
    });
    getQcThanhOutputRows().forEach(record => {
      add(record.date, pressStockProductId(record.productId), 'produced', record.qty);
    });
    (state.qcExports || []).forEach(record => {
      if (!record) return;
      const exportDate = pressExportDateOf(record);
      add(pressExportPeriodDateOf(record) || exportDate,
        pressStockProductId(record.productId, record.name), 'exported', record.qty);
    });
    (state.qcFinalRecords || []).forEach(record => {
      if (!record) return;
      const productId = pressStockProductId(
        record.productId || (record.kind === 'thanh' ? qcThanhPlanProductId(record.sizeKey) : ''),
        record.productName
      );
      add(pressRecordDateOf(record), productId, 'rejected', record.qtyReject);
    });
    (state.pressInventoryAdjustments || []).forEach(record => {
      const year = Number(record && record.year);
      const week = Number(record && record.week);
      const productId = String(record && record.productId || '').trim();
      const qty = Number(record && record.qty);
      const date = isStockISODate(record && record.date)
        ? String(record.date)
        : isoWeekEndDate(year, week);
      if (!isStockISODate(date) || !productId || !Number.isFinite(qty) || qty === 0) return;
      const period = isoWeekParts(date);
      if (period) events.push({ date, year: period.year, week: period.week, productId, field: 'adjusted', qty });
    });
    return events;
  }

  function pressInventoryLiveByProduct(asOfDate = todayLocalISO()) {
    if (!isStockISODate(asOfDate)) return [];
    const asOfPeriod = isoWeekParts(asOfDate);
    if (!asOfPeriod) return [];
    const byProduct = new Map();
    const rowOf = productId => {
      if (!byProduct.has(productId)) {
        byProduct.set(productId, {
          productId, produced: 0, exported: 0, rejected: 0, adjusted: 0, closing: 0
        });
      }
      return byProduct.get(productId);
    };
    const byProductDate = new Map();
    pressInventoryEvents().forEach(event => {
      if (event.date < PRESS_INVENTORY_LIVE_START_DATE) return;
      const eventIsInFutureWeek = event.year > asOfPeriod.year ||
        (event.year === asOfPeriod.year && event.week > asOfPeriod.week);
      if (event.field === 'exported' ? eventIsInFutureWeek : event.date > asOfDate) return;
      const row = rowOf(event.productId);
      if (!byProductDate.has(event.productId)) byProductDate.set(event.productId, new Map());
      const days = byProductDate.get(event.productId);
      if (!days.has(event.date)) days.set(event.date, { produced: 0, exported: 0, rejected: 0, adjusted: 0 });
      days.get(event.date)[event.field] += event.qty;
      row[event.field] += event.qty;
    });
    return [...byProduct.values()]
      .map(row => {
        let closing = 0;
        const days = byProductDate.get(row.productId);
        if (days) {
          [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([, totals]) => {
            closing = Math.max(0, closing + totals.produced - totals.exported - totals.rejected + totals.adjusted);
          });
        }
        row.closing = closing;
        return row;
      })
      .sort((a, b) => a.productId.localeCompare(b.productId));
  }

  function pressInventoryByWeek(year, week, fromDate = '') {
    const start = isoWeekStartDate(year, week);
    if (!start) return [];
    const byProduct = new Map();
    const rowOf = productId => {
      if (!byProduct.has(productId)) {
        byProduct.set(productId, { productId, opening: 0, produced: 0, exported: 0, rejected: 0, adjusted: 0 });
      }
      return byProduct.get(productId);
    };
    const priorWeeks = new Map();
    pressInventoryEvents().forEach(event => {
      if (fromDate && event.date < fromDate) return;
      const eventWeekStart = isoWeekStartDate(event.year, event.week);
      if (!eventWeekStart || eventWeekStart > start) return;
      const row = rowOf(event.productId);
      if (eventWeekStart < start) {
        if (!priorWeeks.has(event.productId)) priorWeeks.set(event.productId, new Map());
        const weeks = priorWeeks.get(event.productId);
        if (!weeks.has(eventWeekStart)) weeks.set(eventWeekStart, { produced: 0, exported: 0, rejected: 0, adjusted: 0 });
        weeks.get(eventWeekStart)[event.field] += event.qty;
      } else {
        row[event.field] += event.qty;
      }
    });
    return [...byProduct.values()]
      .map(row => {
        let opening = 0;
        const weeks = priorWeeks.get(row.productId);
        if (weeks) {
          [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([, totals]) => {
            opening = Math.max(0, opening + totals.produced - totals.exported - totals.rejected + totals.adjusted);
          });
        }
        row.opening = opening;
        row.closing = Math.max(0, opening + row.produced - row.exported - row.rejected + row.adjusted);
        return row;
      })
      .sort((a, b) => a.productId.localeCompare(b.productId));
  }

  // Tồn THÀNH PHẨM LIVE cho kỳ chứa dateISO — cùng công thức bảng "Kế hoạch vs
  // Đã ép" (opening + produced − exported − rejected + adjusted), kỳ 1/2 tuần
  // theo chế độ biểu đồ Dashboard (state.planVsPressSpan; cặp lẻ–chẵn, tuần 53 riêng).
  // Chỉ nhận sản phẩm ĐVT Tấm, bỏ Bullig. Trả về [{ productId, sizeKey, dims, dimStr, qty }].
  function pressFinishedStockPool(dateISO) {
    const norm = pressDateISOOf(dateISO);
    if (!norm) return [];
    const period = isoWeekParts(norm);
    if (!period) return [];
    const span = state.planVsPressSpan === 2 ? 2 : 1;
    let week = period.week;
    if (span === 2) {
      const start = week % 2 === 1 ? week : week - 1;
      week = start >= 53 ? start : start + 1;
    }
    const rates = new Map();
    (state.materialRates || []).forEach(rate => {
      if (rate && rate.id) rates.set(String(rate.id), rate);
    });
    const out = [];
    pressInventoryByWeek(period.year, week, PRESS_INVENTORY_LIVE_START_DATE).forEach(row => {
      const qty = Number(row && row.closing) || 0;
      if (qty <= 0) return;
      const productId = String(row.productId || '');
      const rate = rates.get(productId);
      if (!rate) return;
      if (rateNanUse(rate) === 'Bullig') return;
      if (rateUnit(rate) !== 'Tấm') return;
      const dimStr = getProductDimsStr(productId);
      const dims = String(dimStr || '').split(/[x×*]/i)
        .map(s => Number(String(s).trim()))
        .filter(n => Number.isFinite(n) && n > 0)
        .slice(0, 3);
      if (dims.length !== 3) return;
      out.push({ productId, sizeKey: `${dims[0]}×${dims[1]}×${dims[2]}`, dims, dimStr, qty });
    });
    return out;
  }

  function pressInventoryQtyLabel(value) {
    return (Number(value) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  }

  function renderPlanVsPressInventoryTable() {
    const tableEl = document.getElementById('pv-inventory-table');
    if (!tableEl) return;
    const asOfDate = todayLocalISO();
    const periodEl = document.getElementById('pv-inventory-period');
    if (periodEl) periodEl.textContent = `Cập nhật đến ${formatDateDDMMYY(asOfDate)}`;
    const stocks = new Map(pressInventoryLiveByProduct(asOfDate).map(row => [row.productId, row]));
    const products = new Map();
    (state.materialRates || []).forEach(rate => {
      if (rate && rate.id) products.set(String(rate.id), rate);
    });
    stocks.forEach((row, id) => {
      if (!products.has(id)) products.set(id, null);
    });
    if (!products.size) {
      tableEl.innerHTML = '<div class="pv-inventory-empty">Chưa có mã sản phẩm trong định mức hoặc lịch sử ép/xuất.</div>';
      const countEl = document.getElementById('pv-inventory-count');
      if (countEl) countEl.textContent = '0 sản phẩm';
      return;
    }

    const rows = [...products.entries()].sort((a, b) => {
      const labelA = a[1] ? rateDisplayLabel(a[1]) : a[0];
      const labelB = b[1] ? rateDisplayLabel(b[1]) : b[0];
      return labelA.localeCompare(labelB, 'vi');
    }).map(([productId, rate]) => {
      const stock = stocks.get(productId) || { produced: 0, exported: 0, rejected: 0, adjusted: 0, closing: 0 };
      const sourceName = [
        ...(state.pressRecords || []),
        ...(state.qcExports || []),
        ...(state.qcFinalRecords || [])
      ].find(record => String(record.productId || '') === productId &&
        (record.productName || record.name));
      const productLabel = rate
        ? rateDisplayLabel(rate)
        : String(sourceName && (sourceName.productName || sourceName.name) ||
          (/^rate-\d+$/i.test(productId) ? 'Sản phẩm ngoài danh mục' : `Sản phẩm ${productId}`));
      const productCode = rate && String(rate.productCode || '').trim();
      const visibleCode = productCode && !/^rate-\d+$/i.test(productCode) ? productCode : '';
      const unit = rate ? rateUnit(rate) : '—';
      const closing = Math.max(0, Number(stock.closing) || 0);
      const searchText = [productLabel, visibleCode, productId].filter(Boolean).join(' ');
      return `<tr data-pv-product-row data-pv-search="${escapeHTML(searchText)}">
        <td class="pv-inventory-product">
          <strong>${escapeHTML(productLabel)}</strong>
          ${visibleCode ? `<span class="pv-inventory-product-code">${escapeHTML(visibleCode)}</span>` : ''}
        </td>
        <td>${escapeHTML(unit)}</td>
        <td class="num">${pressInventoryQtyLabel(stock.produced)}</td>
        <td class="num">${pressInventoryQtyLabel(stock.exported)}</td>
        <td class="num">${pressInventoryQtyLabel(stock.rejected)}</td>
        <td class="num">${pressInventoryQtyLabel(stock.adjusted)}</td>
        <td><div class="pv-inventory-edit">
          <input type="number" min="0" step="1" data-pv-stock-value="${escapeHTML(productId)}" value="${closing}" aria-label="Tồn thực tế ${escapeHTML(productLabel)}">
          <button type="button" class="pv-stock-save" data-pv-stock-save="${escapeHTML(productId)}">Lưu</button>
        </div></td>
      </tr>`;
    }).join('');
    tableEl.innerHTML = `<div class="pv-inventory-table-wrap"><table class="pv-inventory-table">
      <thead><tr><th>Sản phẩm</th><th>ĐVT</th><th>Đã ép</th><th>Đã xuất</th><th>QC loại</th><th>Điều chỉnh</th><th>Tồn hiện tại</th></tr></thead>
      <tbody>${rows}<tr id="pv-inventory-no-results" hidden><td colspan="7">Không tìm thấy sản phẩm phù hợp.</td></tr></tbody>
    </table></div>`;
    const searchInput = document.getElementById('pv-inventory-search');
    filterPressInventoryProducts(searchInput ? searchInput.value : '');
  }

  function filterPressInventoryProducts(query) {
    const tableEl = document.getElementById('pv-inventory-table');
    if (!tableEl || !tableEl.querySelectorAll) return 0;
    const normalizedQuery = String(query == null ? '' : query).trim().toLocaleLowerCase('vi')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const rows = [...tableEl.querySelectorAll('[data-pv-product-row]')];
    let visible = 0;
    rows.forEach(row => {
      const text = String(row.getAttribute('data-pv-search') || '').toLocaleLowerCase('vi')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      const matches = !normalizedQuery || text.includes(normalizedQuery);
      row.hidden = !matches;
      if (matches) visible += 1;
    });
    const noResults = tableEl.querySelector('#pv-inventory-no-results');
    if (noResults) noResults.hidden = !normalizedQuery || visible > 0;
    const countEl = document.getElementById('pv-inventory-count');
    if (countEl) countEl.textContent = `${visible.toLocaleString('vi-VN')} / ${rows.length.toLocaleString('vi-VN')} sản phẩm`;
    const clearButton = document.getElementById('pv-inventory-search-clear');
    if (clearButton) clearButton.hidden = !normalizedQuery;
    return visible;
  }

  function savePressInventoryLive(productId, liveQty) {
    if (!requireEditPermission()) return false;
    const id = String(productId || '').trim();
    const submittedQty = Number(liveQty);
    if (!id || !Number.isFinite(submittedQty) || (submittedQty >= 0 && !Number.isSafeInteger(submittedQty))) {
      showToast('Tồn thực tế phải là số nguyên; giá trị âm được quy về 0.', 'error');
      return false;
    }
    const qty = Math.max(0, submittedQty);
    const currentStock = pressInventoryLiveByProduct().find(row => row.productId === id);
    const currentLive = currentStock ? currentStock.closing : 0;
    const delta = qty - currentLive;
    if (delta === 0) {
      showToast(submittedQty < 0
        ? `Tồn âm đã được điều chỉnh về 0 cho ${id}.`
        : `Tồn live của ${id} đã khớp với số liệu đang tính.`, 'info');
      renderPlanVsPressInventoryTable();
      return true;
    }

    const adjustments = Array.isArray(state.pressInventoryAdjustments) ? state.pressInventoryAdjustments : [];
    state.pressInventoryAdjustments = adjustments;
    const date = todayLocalISO();
    const index = adjustments.findIndex(record =>
      record.live === true && record.date === date && String(record.productId) === id);
    const existing = index >= 0 ? adjustments[index] : null;
    if (existing) {
      const combinedDelta = (Number(existing.qty) || 0) + delta;
      if (combinedDelta === 0) adjustments.splice(index, 1);
      else Object.assign(existing, { qty: combinedDelta, updatedAt: new Date().toISOString() });
    } else {
      const now = new Date();
      const timestamp = now.toISOString();
      adjustments.push({
        id: `press-stock-live-${encodeURIComponent(id)}-${date}`,
        live: true,
        date,
        productId: id,
        qty: delta,
        createdAt: timestamp,
        updatedAt: timestamp
      });
    }
    if (!savePressInventoryAdjustments()) return false;
    renderPlanVsPressChart();
    showToast(submittedQty < 0
      ? `Tồn âm đã được điều chỉnh về 0 cho ${id}.`
      : `Đã cập nhật tồn live cho ${id}.`, 'success');
    return true;
  }

  function handlePressInventoryAdjustment(e) {
    const button = e && e.target && e.target.closest ? e.target.closest('[data-pv-stock-save]') : null;
    if (!button) return false;
    const productId = button.getAttribute('data-pv-stock-save') || '';
    const row = button.closest ? button.closest('tr') : null;
    const input = row && row.querySelector ? row.querySelector('[data-pv-stock-value]') : null;
    if (!input) {
      showToast('Không tìm thấy ô nhập tồn cho mã sản phẩm này.', 'error');
      return true;
    }
    savePressInventoryLive(productId, input.value);
    return true;
  }

  // ─── THẺ GỘP 2 BIỂU ĐỒ DASHBOARD: NÚT TÊN BIỂU ĐỒ ─────────────
  // Thẻ #plan-vs-press-card chứa CẢ HAI biểu đồ (chỉ hiện 1 khung tại 1 thời điểm):
  //   'plan' = Kế Hoạch vs Đã Ép (Theo Sản Phẩm) → nút tên NỔI lên
  //   'cap'  = Khả Năng Đáp Ứng Kế Hoạch         → nút tên THỤT vào
  // Nút chuyển đổi CHÍNH LÀ TÊN biểu đồ (#pv-mode-toggle): chỉ hiện tên của biểu
  // đồ đang xem; bấm nút là biểu đồ + tên + thanh công cụ đổi CÙNG NHAU.
  // Chế độ nhớ theo MÁY (thuần giao diện — không đồng bộ mây/backup).
  function pvChartModeOf(mode) { return mode === 'cap' ? 'cap' : 'plan'; }
  function loadPvChartMode() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PV_CHART_MODE);
      if (raw === 'cap' || raw === 'plan') state.pvChartMode = raw;
    } catch (e) { /* lưu trữ chưa sẵn sàng — giữ mặc định 'plan' */ }
    return state.pvChartMode;
  }
  function savePvChartMode(mode) {
    try { localStorage.setItem(STORAGE_KEY_PV_CHART_MODE, pvChartModeOf(mode)); } catch (e) { /* bỏ qua */ }
  }
  // Nhãn tiêu đề của từng biểu đồ (nút tên chỉ hiện nhãn của biểu đồ đang xem)
  const PV_MODE_LABELS = {
    plan: 'Kế Hoạch vs Đã Ép (Theo Sản Phẩm)',
    cap: 'Khả Năng Đáp Ứng Kế Hoạch'
  };
  // Đồng bộ giao diện thẻ theo state.pvMode — KHÔNG vẽ biểu đồ (render tự gọi lại)
  function applyPvChartModeDom() {
    const mode = pvChartModeOf(state.pvChartMode);
    state.pvChartMode = mode;
    const card = document.getElementById('plan-vs-press-card');
    if (card && card.dataset) card.dataset.pvMode = mode; // data-pv-mode → CSS nút nổi/thụt
    const btn = document.getElementById('pv-mode-toggle');
    if (btn) {
      if (btn.setAttribute) btn.setAttribute('aria-pressed', mode === 'plan' ? 'true' : 'false');
      btn.title = mode === 'plan'
        ? 'Đang xem: Kế Hoạch vs Đã Ép — bấm để đổi sang Khả Năng Đáp Ứng Kế Hoạch'
        : 'Đang xem: Khả Năng Đáp Ứng Kế Hoạch — bấm để đổi sang Kế Hoạch vs Đã Ép';
    }
    const label = document.getElementById('pv-mode-label');
    if (label) label.textContent = PV_MODE_LABELS[mode];
    // Ẩn/hiện từng thanh công cụ + dòng gợi ý màu + khung canvas theo chế độ
    const tbPlan  = document.getElementById('pv-toolbar-plan');
    const tbCap   = document.getElementById('pv-toolbar-cap');
    const hint    = document.getElementById('pv-cap-hint-row');
    const boxPlan = document.getElementById('pv-chart-box-plan');
    const boxCap  = document.getElementById('pv-chart-box-cap');
    if (tbPlan) tbPlan.hidden = mode !== 'plan';
    if (tbCap) tbCap.hidden = mode !== 'cap';
    if (hint) hint.hidden = mode !== 'cap';
    if (boxPlan) boxPlan.hidden = mode !== 'plan';
    if (boxCap) boxCap.hidden = mode !== 'cap';
  }
  // Đặt chế độ hiển thị của thẻ gộp (mode: 'plan' | 'cap') + hiệu ứng đổi biểu đồ
  function setPvChartMode(mode) {
    state.pvChartMode = pvChartModeOf(mode);
    savePvChartMode(state.pvChartMode);
    applyPvChartModeDom();
    // Hiệu ứng: khung biểu đồ Kế Hoạch TRỒI lên / khung Khả Năng LÚN xuống;
    // nút tên nổi/thụt do CSS xử lý qua data-pv-mode trên thẻ.
    const box = document.getElementById(state.pvChartMode === 'cap' ? 'pv-chart-box-cap' : 'pv-chart-box-plan');
    if (box && box.classList) {
      box.classList.remove('pv-rise-in', 'pv-sink-in');
      void box.offsetWidth; // ép reflow để animation chạy lại từ đầu
      box.classList.add(state.pvChartMode === 'cap' ? 'pv-sink-in' : 'pv-rise-in');
    }
    if (window.lucide) lucide.createIcons();
    renderPlanVsPressChart();   // mỗi hàm render tự bỏ qua nếu không phải chế độ của mình
    renderPlanCapacityChart();
  }
  // Bấm nút TÊN BIỂU ĐỒ: đảo giữa 2 biểu đồ (biểu đồ + tên + công cụ đổi cùng nhau)
  function togglePlanVsPressMode() {
    setPvChartMode(state.pvChartMode === 'cap' ? 'plan' : 'cap');
  }

  function renderPlanVsPressChart() {
    // Thẻ GỘP 2 BIỂU ĐỒ: chỉ vẽ khi ĐANG xem biểu đồ này (nút tên NỔI = 'plan');
    // nhỡ nhãn/nút/toolbar luôn khớp chế độ đã nhớ trước khi vẽ.
    applyPvChartModeDom();
    renderPlanVsPressInventoryTable();
    if (state.pvChartMode !== 'plan') return;
    const canvas = document.getElementById('plan-vs-press-chart');
    if (!canvas || !window.Chart) return;
    if (state.planVsPressInstance) { state.planVsPressInstance.destroy(); state.planVsPressInstance = null; }

    // Mặc định lần đầu mở trang: năm & tuần hiện tại
    const curWeekNum = getWeekNumber(getISOWeekString(todayLocalISO()));
    const curYearStr = String(getDateYear(todayLocalISO()));
    if (state.planVsPressWeek === 'current' || !state.planVsPressWeek) state.planVsPressWeek = curWeekNum;
    if (state.planVsPressYear === 'current' || !state.planVsPressYear) state.planVsPressYear = curYearStr;
    const wkNum = Number(state.planVsPressWeek);
    if (state.planVsPressWeek !== 'all' && (!Number.isFinite(wkNum) || wkNum < 1 || wkNum > 53)) state.planVsPressWeek = curWeekNum;

    // Khoảng tuần áp dụng: CẶP 2 TUẦN KHÔNG CHỒNG LẮN (mặc định) hoặc 1 tuần —
    // ghép tuần LẺ với tuần kế: (33-34), (35-36), (37-38)...; chọn tuần chẵn
    // thì tự lùi về cặp chứa nó (chọn Tuần 34 -> xem cặp 33-34). Phục vụ tần
    // suất xuất hàng 1 hoặc 2 tuần/lần; áp cho cả 3 nguồn: kế hoạch / đã ép /
    // xuất hàng. Tuần 53 lẻ -> chỉ tuần 53 (không có tuần 54).
    const pvSpan = state.planVsPressSpan === 2 ? 2 : 1;
    const wkNow = Number(state.planVsPressWeek);
    let pvPairStart = wkNow;
    if (pvSpan === 2 && state.planVsPressWeek !== 'all') {
      pvPairStart = wkNow % 2 === 1 ? wkNow : wkNow - 1;
      // Neo tuần đang chọn về tuần ĐẦU cặp để ô chọn tuần hiển thị đúng cặp
      if (wkNow !== pvPairStart) state.planVsPressWeek = pvPairStart;
    }
    const pvPairEnd = pvSpan === 2 ? (pvPairStart >= 53 ? null : pvPairStart + 1) : wkNow;
    const wkOn = w => state.planVsPressWeek === 'all' || Number(w) === Number(state.planVsPressWeek)
      || (pvSpan === 2 && pvPairEnd != null && (Number(w) === pvPairStart || Number(w) === pvPairEnd));

    // Điền bộ lọc năm (năm hiện tại + năm gộp từ cả 2 nguồn dữ liệu)
    const years = new Set([curYearStr]);
    (state.planningItems || []).forEach(p => { if (p.year) years.add(String(p.year)); });
    (state.pressRecords || []).forEach(r => { years.add(String(r.year || getDateYear(r.date))); });
    // Năm của các lượt Chọn thanh Bullig (nguồn "Đã Ép" thứ 2) — để bộ lọc Năm chọn được
    getBulligCtOutputRows().forEach(x => { if (x.date) years.add(String(getDateYear(x.date))); });
    // Năm của các lượt QC Kiểm thanh — nguồn ĐÃ ÉP cho sản phẩm ĐVT = Thanh
    getQcThanhOutputRows().forEach(x => { if (x.date) years.add(String(getDateYear(x.date))); });
    (state.qcExports || []).forEach(record => {
      const period = isoWeekParts(pressExportPeriodDateOf(record));
      if (period) years.add(String(period.year));
    });
    const yearList = [...years].filter(Boolean).sort((a, b) => Number(b) - Number(a));
    if (!['all', ...yearList].includes(String(state.planVsPressYear))) state.planVsPressYear = curYearStr;
    const yearSel = document.getElementById('pv-year-filter');
    if (yearSel) {
      yearSel.innerHTML = '<option value="all">Tất Cả</option>' +
        yearList.map(y => `<option value="${y}"${String(state.planVsPressYear) === y ? ' selected' : ''}>${y}</option>`).join('');
    }
    const yOn = y => state.planVsPressYear === 'all' || String(y) === String(state.planVsPressYear);

    // Điền ô chọn tuần: 1 tuần = Tuần 1..53; 2 tuần = các CẶP "Tuần 1-2"…
    // "Tuần 53" — giá trị option = tuần ĐẦU của cặp (khớp phép gộp số liệu)
    const wkSel = document.getElementById('pv-week-filter');
    if (wkSel) {
      if (pvSpan === 2) {
        wkSel.innerHTML = '<option value="all">Tất Cả</option>' +
          Array.from({ length: 27 }, (_, i) => i * 2 + 1)
            .map(w => {
              const lbl = w >= 53 ? `Tuần ${w}` : `Tuần ${w}-${w + 1}`;
              return `<option value="${w}"${String(state.planVsPressWeek) === String(w) ? ' selected' : ''}>${lbl}</option>`;
            }).join('');
      } else {
        wkSel.innerHTML = '<option value="all">Tất Cả</option>' +
          Array.from({ length: 53 }, (_, i) => i + 1)
            .map(w => `<option value="${w}"${String(state.planVsPressWeek) === String(w) ? ' selected' : ''}>Tuần ${w}</option>`).join('');
      }
    }

    // Gộp số liệu theo sản phẩm (lọc năm + tuần)
    const planQty = {}, pressQty = {}, pressVol = {};
    (state.planningItems || []).forEach(p => {
      if (!p.productId || !yOn(p.year) || !wkOn(getWeekNumber(p.week))) return;
      planQty[p.productId] = (planQty[p.productId] || 0) + (Number(p.qty) || 0);
    });
    (state.pressRecords || []).forEach(r => {
      if (!r.productId || !yOn(r.year || getDateYear(r.date)) || !wkOn(pressRecordWeek(r))) return;
      const q = Number(r.finishedQty) || 0;
      pressQty[r.productId] = (pressQty[r.productId] || 0) + q;
      pressVol[r.productId] = (pressVol[r.productId] || 0) + dimVolume(r.fpDim || getProductDimsStr(r.productId), q);
    });

    // CỘNG KẾT QUẢ "CHỌN THANH" của thẻ Bullig (Xưởng 2) vào ĐÃ ÉP — thành phẩm
    // đạt của công đoạn Gia công Bullig chính là thành phẩm của sản phẩm Bullig.
    getBulligCtOutputRows().forEach(x => {
      if (!yOn(getDateYear(x.date)) || !wkOn(getWeekNumber(getISOWeekString(x.date)))) return;
      pressQty[x.productId] = (pressQty[x.productId] || 0) + x.qty;
      pressVol[x.productId] = (pressVol[x.productId] || 0) + dimVolume(x.sizeKey || getProductDimsStr(x.productId), x.qty);
    });
    // CỘNG KẾT QUẢ KIỂM THANH của thẻ Kiểm Sau Sản Xuất (tab QC) vào ĐÃ ÉP —
    // Số lượng Tổng đạt (qtyOk + qtyExcept) của các lượt QC Kiểm thanh, cho sản phẩm ĐVT = THANH
    // (KHÁC Bullig). Số đọc LIVE từ state.qcFinalRecords nên sửa/xóa lượt QC là
    // biểu đồ tự cập nhật.
    getQcThanhOutputRows().forEach(x => {
      if (!yOn(getDateYear(x.date)) || !wkOn(getWeekNumber(getISOWeekString(x.date)))) return;
      pressQty[x.productId] = (pressQty[x.productId] || 0) + x.qty;
      pressVol[x.productId] = (pressVol[x.productId] || 0) + dimVolume(x.sizeKey || getProductDimsStr(x.productId), x.qty);
    });

    // Tuần giao đã chọn quyết định kỳ xuất; ngày cụ thể chỉ phục vụ tra cứu.
    const exportQty = {};
    (state.qcExports || []).forEach(q => {
      if (!q) return;
      const period = isoWeekParts(pressExportPeriodDateOf(q));
      if (!period || !yOn(period.year) || !wkOn(period.week)) return;
      const pid = pressStockProductId(q.productId, q.name);
      if (!pid) return;
      exportQty[pid] = (exportQty[pid] || 0) + (Number(q.qty) || 0);
    });

    // Tồn đầu khoảng lấy từ cùng sổ phát sinh, để xếp chồng với sản lượng kỳ này.
    const stockQty = {};
    if (state.planVsPressYear !== 'all' || state.planVsPressWeek !== 'all') {
      const carryWeek = state.planVsPressWeek === 'all'
        ? 1
        : (pvSpan === 2 ? pvPairStart : Number(state.planVsPressWeek));
      const stockYears = state.planVsPressYear === 'all' ? yearList.map(Number) : [Number(state.planVsPressYear)];
      stockYears.forEach(year => {
        pressInventoryByWeek(year, carryWeek, PRESS_INVENTORY_LIVE_START_DATE).forEach(row => {
          if (row.opening !== 0) stockQty[row.productId] = (stockQty[row.productId] || 0) + row.opening;
        });
      });
    }

    renderPlanVsPressInventoryTable();
    // Chỉ vẽ sản phẩm có kế hoạch trong kỳ lọc; các mã khác vẫn có mặt trong bảng tồn.
    const ids = Object.keys(planQty);
    // Sắp xếp: sản phẩm có tổng số lượng (kế hoạch + ép + xuất) lớn nhất đứng trước
    ids.sort((a, b) => ((planQty[b] || 0) + (pressQty[b] || 0) + (stockQty[b] || 0) + (exportQty[b] || 0)) - ((planQty[a] || 0) + (pressQty[a] || 0) + (stockQty[a] || 0) + (exportQty[a] || 0)));
    // Nhãn sản phẩm theo ĐỊNH MỨC (tab Kế Hoạch): Bullig → "Bullig <kích thước>"
    // ở CẢ 2 chế độ; còn lại theo ĐVT — Tấm → "Ván …", Thanh → "Thanh …".
    const rateOf = id => state.materialRates.find(r => r.id === id);
    const labelOf = id => {
      const rate = rateOf(id);
      return rate ? rateDisplayLabel(rate) : 'Sản phẩm đã xóa';
    };

    // Đơn vị HIỂN THỊ số liệu: 'qty' (Số lượng, mặc định) hoặc 'vol' (m³).
    // Chiều cao cột LUÔN tính theo m³ — bấm nút chuyển chỉ thay số trên
    // cột/tooltip, giữ nguyên tỷ lệ; khi xem "Số lượng" thì ẩn trục Y (vạch chia
    // theo m³ sẽ gây hiểu nhầm với số lượng).
    const isVol = state.planVsPressUnit === 'vol';
    const unitVol = id => dimVolume(getProductDimsStr(id), 1);
    // Chế độ TOTAL: gộp sản phẩm theo SỬ DỤNG NAN + ĐVT của ĐỊNH MỨC (không còn
    // cắt chữ trong tên) — Bullig → nhóm "Bullig" (luôn giữ tên Bullig như cũ);
    // còn lại theo ĐVT: Tấm → "Ván", Thanh → "Thanh". Tồn chuyển kỳ cũng
    // được gộp theo cùng nhóm khi bật Total.
    const isTotalMode = state.planVsPressTotal === true;
    const groupOfId = id => {
      const rate = rateOf(id);
      if (!rate) return 'Khác';
      if (rateNanUse(rate) === 'Bullig') return 'Bullig';
      return rateUnit(rate) === 'Thanh' ? 'Thanh' : 'Ván';
    };
    const GROUP_ORDER = { Bullig: 0, 'Ván': 1, 'Thanh': 2, 'Khác': 3 };
    // Dựng từng dòng số liệu theo sản phẩm, rồi (nếu bật Total) gộp theo nhóm
    let pvRows = ids.map(id => ({
      label: labelOf(id),
      planVol: (planQty[id] || 0) * unitVol(id),
      pressVol: pressVol[id] || 0,
      stockVol: (stockQty[id] || 0) * unitVol(id),
      exportVol: (exportQty[id] || 0) * unitVol(id),
      planQty: planQty[id] || 0,
      pressQty: pressQty[id] || 0,
      stockQty: stockQty[id] || 0,
      exportQty: exportQty[id] || 0
    }));
    if (isTotalMode) {
      pvRows = [...new Set(ids.map(groupOfId))]
        .sort((a, b) => (GROUP_ORDER[a] ?? 9) - (GROUP_ORDER[b] ?? 9))
        .map(g => ids.reduce((acc, id) => {
          if (groupOfId(id) !== g) return acc;
          acc.planVol += (planQty[id] || 0) * unitVol(id);
          acc.pressVol += pressVol[id] || 0;
          acc.stockVol += (stockQty[id] || 0) * unitVol(id);
          acc.exportVol += (exportQty[id] || 0) * unitVol(id);
          acc.planQty += planQty[id] || 0;
          acc.pressQty += pressQty[id] || 0;
          acc.stockQty += stockQty[id] || 0;
          acc.exportQty += exportQty[id] || 0;
          return acc;
        }, { label: g, planVol: 0, pressVol: 0, stockVol: 0, exportVol: 0, planQty: 0, pressQty: 0, stockQty: 0, exportQty: 0 }));
    }
    const planVolData   = pvRows.map(r => r.planVol);
    const pressVolData  = pvRows.map(r => r.pressVol);
    const stockVolData  = pvRows.map(r => r.stockVol);
    const exportVolData = pvRows.map(r => r.exportVol);
    const planQtyData   = pvRows.map(r => r.planQty);
    const pressQtyData  = pvRows.map(r => r.pressQty);
    const stockQtyData  = pvRows.map(r => r.stockQty);
    const exportQtyData = pvRows.map(r => r.exportQty);
    const labelsData    = pvRows.map(r => r.label);

    // Sticker "Đạt x%" kiểu dấu đỏ nghiêng (CHỈ hiện ở chế độ Total): tỉ lệ
    // XUẤT HÀNG so với KẾ HOẠCH theo đơn vị đang hiển thị (m³ hoặc Số lượng),
    // tính trên TOÀN BỘ các nhóm đang có trong biểu đồ.
    const stampEl = document.getElementById('pv-total-stamp');
    if (stampEl) {
      if (isTotalMode) {
        const sumPlan = (isVol ? planVolData : planQtyData).reduce((s, v) => s + (Number(v) || 0), 0);
        const sumExport = (isVol ? exportVolData : exportQtyData).reduce((s, v) => s + (Number(v) || 0), 0);
        if (sumPlan > 0) {
          stampEl.textContent = `Đạt ${Math.round((sumExport / sumPlan) * 100)}%`;
          stampEl.classList.add('show');
        } else {
          stampEl.classList.remove('show');
        }
      } else {
        stampEl.classList.remove('show');
      }
    }
    const fmtVol = v => String(+Number(v).toFixed(3));
    const fmtQty = v => Math.round(Number(v)).toLocaleString('vi-VN');
    const valOf  = (dIdx, i) => dIdx === 0
      ? (isVol ? planVolData[i] : planQtyData[i])
      : dIdx === 1
      ? (isVol ? pressVolData[i] : pressQtyData[i])
      : dIdx === 2
      ? (isVol ? stockVolData[i] : stockQtyData[i])
      : (isVol ? exportVolData[i] : exportQtyData[i]);
    const fmtVal = v => (isVol ? fmtVol(v) : fmtQty(v));
    const fmtTick = v => String(Number(Number(v).toFixed(2)));

    // Plugin vẽ số thực tế lên từng cột/thành phần chồng.
    const valueLabelPlugin = {
      id: 'pvValueLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        chart.data.datasets.forEach((ds, dIdx) => {
          (chart.getDatasetMeta(dIdx).data || []).forEach((bar, i) => {
            const val = valOf(dIdx, i);
            if (!val) return;
            ctx.save();
            ctx.font = 'bold 10px sans-serif';
            ctx.fillStyle = ds.borderColor || '#334155';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(fmtVal(val), bar.x, bar.y - 3);
            ctx.restore();
          });
        });
      }
    };

    state.planVsPressInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      plugins: [valueLabelPlugin],
      data: {
        labels: labelsData,
        // Màu cột: Kế Hoạch TÍM · Đã Ép XANH LÁ · Tồn đầu khoảng XANH NHẠT ·
        // Số Lượng Xuất CAM. Tồn và sản lượng dùng chung stack.
        datasets: [
          { label: 'Kế Hoạch',       data: planVolData,   backgroundColor: 'rgba(124, 58, 237, 0.78)', borderColor: '#7c3aed', borderWidth: 1, borderRadius: 4, stack: 'plan' },
          { label: 'Đã Ép',          data: pressVolData,  backgroundColor: 'rgba(22, 163, 74, 0.78)',  borderColor: '#16a34a', borderWidth: 1, borderRadius: 4, stack: 'actual' },
          { label: 'Tồn đầu khoảng', data: stockVolData,  backgroundColor: 'rgba(134, 239, 172, 0.82)', borderColor: '#22c55e', borderWidth: 1, borderRadius: 4, stack: 'actual' },
          { label: 'Số Lượng Xuất',  data: exportVolData, backgroundColor: 'rgba(234, 88, 12, 0.78)', borderColor: '#ea580c', borderWidth: 1, borderRadius: 4, stack: 'export' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          // Tắt plugin nhãn toàn cục (bambooDataLabels) cho biểu đồ này —
          // đã có pvValueLabels vẽ số theo đơn vị hiển thị, tránh vẽ đè đôi
          bambooDataLabels: false,
          legend: { display: true, position: 'top', labels: { font: { size: 11 }, boxWidth: 12 } },
          tooltip: {
            callbacks: {
              label: c => {
                const i = c.dataIndex;
                const qty = c.datasetIndex === 0 ? planQtyData[i]
                  : c.datasetIndex === 1 ? pressQtyData[i]
                  : c.datasetIndex === 2 ? stockQtyData[i]
                  : exportQtyData[i];
                const vol = c.datasetIndex === 0 ? planVolData[i]
                  : c.datasetIndex === 1 ? pressVolData[i]
                  : c.datasetIndex === 2 ? stockVolData[i]
                  : exportVolData[i];
                return ` ${c.dataset.label}: ${isVol ? `${fmtVol(vol)} m³` : fmtQty(qty)}`;
              }
            }
          }
        },
        scales: {
          x: { stacked: true, ticks: { font: { size: 10 } } },
          // Xem "Số lượng": chiều cao cột theo m³ → ẩn trục Y để tránh hiểu nhầm
          y: { stacked: true, display: isVol, beginAtZero: true, ticks: { font: { size: 10 }, callback: v => fmtTick(v) } }
        }
      }
    });
  }

  // Chuyển đổi đơn vị hiển thị của biểu đồ Kế Hoạch vs Đã Ép
  function setPlanVsPressUnit(unit) {
    state.planVsPressUnit = unit === 'vol' ? 'vol' : 'qty';
    const q = document.getElementById('pv-unit-qty');
    const v = document.getElementById('pv-unit-vol');
    if (q) q.classList.toggle('active', state.planVsPressUnit === 'qty');
    if (v) v.classList.toggle('active', state.planVsPressUnit === 'vol');
    renderPlanVsPressChart();
  }

  // Chuyển khoảng hiển thị của biểu đồ: 2 tuần (mặc định) hoặc 1 tuần —
  // chế độ 2 tuần gộp số liệu của cặp tuần lẻ–chẵn chứa tuần đang chọn
  function setPlanVsPressSpan(span) {
    state.planVsPressSpan = span === 2 ? 2 : 1;
    const s1 = document.getElementById('pv-span-1');
    const s2 = document.getElementById('pv-span-2');
    if (s1) s1.classList.toggle('active', state.planVsPressSpan === 1);
    if (s2) s2.classList.toggle('active', state.planVsPressSpan === 2);
    renderPlanVsPressChart();
  }

  // Bật/tắt chế độ Total: gộp toàn bộ sản phẩm theo nhóm (Bullig / Ván)
  function setPlanVsPressTotal(on) {
    state.planVsPressTotal = !!on;
    const t = document.getElementById('pv-total-toggle');
    if (t) t.classList.toggle('active', state.planVsPressTotal);
    renderPlanVsPressChart();
  }

  // ─── BIỂU ĐỒ TĨNH: KHẢ NĂNG ĐÁP ỨNG KẾ HOẠCH (Dashboard) ─────
  // So sánh "Có thể ép" (tồn thanh khả dụng đến tuần chọn — cùng cơ chế
  // "Có thể ép" ở tab Kế Hoạch qua getMaxProductionForProduct, ĐỒNG BỘ cột
  // "Tồn" của Bảng Kế Hoạch) với số Kế hoạch.
  // 1 cột / mã thành phẩm: đủ 100% → cột xanh đầy; thiếu → lấp đúng % và màu vàng.
  // Trả { cap, reason }: cap = số ép tối đa (null = không tính được),
  // reason = nhân tố giới hạn (bottleneck) — tooltip ghép thành "Thiếu ...".
  function planCapacityReason(productId, yearNum, weekNum, tonPre) {
    const rate = state.materialRates.find(r => r.id === productId);
    if (!rate) return { cap: null, reason: 'Sản phẩm chưa có định mức nguyên vật liệu để tính khả năng ép' };
    const mp = getMaxProductionForProduct(yearNum, productId, weekNum, tonPre);
    if (!mp || !Number.isFinite(mp.maxProduction)) {
      return { cap: null, reason: 'Sản phẩm chưa có định mức nguyên vật liệu để tính khả năng ép' };
    }
    const b = mp.bottleneck || {};
    const fmtN = v => Number(v || 0).toLocaleString('vi-VN');
    const reason = `thanh ${b.nanKey || '?'} — còn ${fmtN(b.available)} thanh, định mức ${fmtN(b.rate)}/tấm`;
    return { cap: mp.maxProduction, reason };
  }

  // Khoảng tuần LIÊN TỤC (từ tuần đầu đến tuần cuối có kế hoạch) của 1 năm —
  // dùng cho cửa sổ hiển thị của biểu đồ Khả Năng Đáp Ứng: mỗi lượt bấm ◀/▶
  // dịch ĐÚNG 1 TUẦN LỊCH (kể cả tuần không có kế hoạch — hiển thị trống),
  // cửa sổ luôn tối đa 2 tuần.
  function planCapacityWeeks(yearNum) {
    const set = new Set();
    (state.planningItems || []).forEach(p => {
      if (String(p.year) !== String(yearNum) || !p.productId) return;
      const w = getWeekNumber(p.week);
      if (w > 0) set.add(w);
    });
    if (!set.size) return [];
    const first = Math.min(...set), last = Math.max(...set);
    const out = [];
    for (let w = first; w <= last; w++) out.push(w);
    return out;
  }
  // Số tuần trong 1 cửa sổ hiển thị: luôn tối đa 2 tuần (mỗi lượt nút ◀/▶ dịch 1 tuần)
  function planCapacityWinSize() {
    return 2;
  }
  // % đáp ứng = Có thể ép / Kế hoạch — kẹp trần 100%; không tính được (cap null) = 0
  function planCapacityPct(cap, plan) {
    if (cap == null || !Number.isFinite(cap) || !(Number(plan) > 0)) return 0;
    return Math.min(100, Math.round((cap / plan) * 1000) / 10);
  }

  function renderPlanCapacityChart() {
    // Thẻ GỘP 2 biểu đồ: chỉ vẽ khi ĐANG xem biểu đồ này (nút tên THỤT = 'cap');
    // đồng bộ luôn nhãn/nút/toolbar để khớp chế độ đã nhớ.
    applyPvChartModeDom();
    if (state.pvChartMode !== 'cap') return;
    const canvas = document.getElementById('plan-capacity-chart');
    if (!canvas || !window.Chart) return;
    if (state.planCapacityInstance) { state.planCapacityInstance.destroy(); state.planCapacityInstance = null; }

    // Bộ lọc RIÊNG của biểu đồ này (tách khỏi Kế Hoạch vs Đã Ép phía trên)
    const curYearStr = String(getDateYear(todayLocalISO()));
    if (!state.planCapYear || state.planCapYear === 'current') state.planCapYear = curYearStr;
    const yearNum = Number(state.planCapYear);

    // Điền ô chọn năm riêng của biểu đồ (năm hiện tại + các năm có kế hoạch)
    const capYearSel = document.getElementById('pv-cap-year-filter');
    if (capYearSel) {
      const capYears = new Set([curYearStr]);
      (state.planningItems || []).forEach(p => { if (p.year) capYears.add(String(p.year)); });
      const capYearList = [...capYears].filter(Boolean).sort((a, b) => Number(b) - Number(a));
      capYearSel.innerHTML = capYearList
        .map(y => `<option value="${y}"${String(y) === String(state.planCapYear) ? ' selected' : ''}>${y}</option>`).join('');
    }

    // Khoảng tuần liên tục của năm + cửa sổ hiển thị (tối đa 2 tuần, mỗi bước ◀/▶ = 1 tuần)
    const weeks = planCapacityWeeks(yearNum);
    const winLabel = document.getElementById('pv-cap-window-label');
    if (!weeks.length) {
      if (winLabel) winLabel.textContent = `Không có kế hoạch năm ${yearNum}`;
      return;
    }
    const winSize = Math.min(planCapacityWinSize(), weeks.length);
    const maxStart = Math.max(0, weeks.length - winSize);
    let startIdx = (state.planCapStartIdx == null) ? null : Number(state.planCapStartIdx);
    if (startIdx == null || !Number.isFinite(startIdx)) {
      // Mặc định: neo tuần hiện tại (ngoài khoảng thì kẹp về đầu/cuối)
      const cur = getWeekNumber(getISOWeekString(todayLocalISO()));
      if (cur < weeks[0]) startIdx = 0;
      else if (cur > weeks[weeks.length - 1]) startIdx = maxStart;
      else startIdx = cur - weeks[0];
    }
    if (!Number.isFinite(startIdx) || startIdx < 0) startIdx = 0;
    startIdx = Math.min(startIdx, maxStart);
    state.planCapStartIdx = startIdx;
    const winWeeks = weeks.slice(startIdx, startIdx + winSize);
    if (winLabel) winLabel.textContent = `Tuần ${winWeeks[0]} – ${winWeeks[winWeeks.length - 1]}`;

    const labelOf = id => {
      const rate = state.materialRates.find(r => r.id === id);
      return rate ? rateDisplayLabel(rate) : 'Sản phẩm đã xóa';
    };
    const fmtQty = v => Math.round(Number(v) || 0).toLocaleString('vi-VN');
    // Tồn khả dụng theo tuần — tính 1 LẦN cho mọi sản phẩm/tuần trong cửa sổ
    // (đồng bộ cột "Tồn" của Bảng Kế Hoạch: gồm cả thanh chưa chuyển Bào Tinh)
    const tonPre = getPlanningTonByWeek(yearNum);
    // Mỗi tuần = 1 nhóm cột; cột quy về % đáp ứng nên CAO BẰNG NHAU (tổng đúng 100%)
    const labels = [], planArr = [], capArr = [], pctArr = [], reasonArr = [], weekArr = [];
    const groups = [];
    winWeeks.forEach(w => {
      const planQty = {};
      (state.planningItems || []).forEach(p => {
        if (String(p.year) !== String(yearNum) || getWeekNumber(p.week) !== w || !p.productId) return;
        planQty[p.productId] = (planQty[p.productId] || 0) + (Number(p.qty) || 0);
      });
      const ids = Object.keys(planQty).filter(id => planQty[id] > 0).sort((a, b) => planQty[b] - planQty[a]);
      const startCol = labels.length;
      if (!ids.length) {
        // Tuần KHÔNG có kế hoạch: giữ 1 nhóm trống (chỉ vẽ thẻ tuần, không có cột)
        labels.push('');
        planArr.push(null); capArr.push(null); pctArr.push(null); reasonArr.push(''); weekArr.push(w);
      }
      ids.forEach(id => {
        const plan = planQty[id];
        const info = planCapacityReason(id, yearNum, w, tonPre);
        const cap = (info.cap == null || !Number.isFinite(info.cap)) ? null : info.cap;
        const pct = planCapacityPct(cap, plan);
        labels.push(labelOf(id));
        planArr.push(plan); capArr.push(cap); pctArr.push(pct); reasonArr.push(info.reason); weekArr.push(w);
      });
      groups.push({ week: w, start: startCol, end: labels.length - 1 });
    });

    // ── Cấu hình Chart: cột xếp tầng TRÊN TRỤC % 0–100% ──
    // Mọi cột CAO BẰNG NHAU (đúng 100% — đáp ứng là tỉ lệ):
    //  - đủ 100%   -> lấp đầy màu XANH
    //  - dưới 100% -> lấp đến % "Có thể ép" màu VÀNG, phần trên xám rỗng
    //  - không tính được (thiếu định mức/BOM) -> cột xám rỗng toàn bộ
    //  - tuần không có kế hoạch -> không vẽ cột (chỉ còn thẻ nền của tuần)
    // Tooltip vẫn hiện số LƯỢNG thật (kế hoạch / có thể ép).
    const fillData  = labels.map((_, i) => (capArr[i] == null || planArr[i] == null ? 0 : pctArr[i]));
    const shortData = labels.map((_, i) => (planArr[i] == null ? 0 : 100 - fillData[i]));
    const fillColors = labels.map((_, i) =>
      capArr[i] == null ? 'rgba(148, 163, 184, 0.35)' :
      (capArr[i] >= planArr[i] ? 'rgba(22, 163, 74, 0.85)' : 'rgba(234, 179, 8, 0.85)')
    );
    const fillBorders = labels.map((_, i) =>
      capArr[i] == null ? '#94a3b8' : (capArr[i] >= planArr[i] ? '#15803d' : '#ca8a04')
    );
    const showBands = true; // luôn vẽ thẻ tuần — mỗi tuần 1 thẻ màu riêng

    // Plugin 1: vẽ THẺ TUẦN — mỗi tuần 1 thẻ màu riêng (nền tint + viền nổi,
    // bo góc), tên tuần đồng màu phía trên; ranh giới tuần = khe hở giữa 2 thẻ
    const BAND_CARDS = [
      { fill: 'rgba(99, 102, 241, 0.14)', border: 'rgba(99, 102, 241, 0.60)', label: '#4338ca' }, // chàm
      { fill: 'rgba(16, 185, 129, 0.13)', border: 'rgba(5, 150, 105, 0.60)',  label: '#047857' }, // lục
      { fill: 'rgba(245, 158, 11, 0.16)', border: 'rgba(217, 119, 6, 0.60)',  label: '#b45309' }, // hổ phách
      { fill: 'rgba(236, 72, 153, 0.12)', border: 'rgba(219, 39, 119, 0.55)', label: '#be185d' }, // hồng
      { fill: 'rgba(14, 165, 233, 0.13)', border: 'rgba(2, 132, 199, 0.60)',  label: '#0369a1' }  // xanh da trời
    ];
    const CARD_GAP = 3;     // khe hở giữa 2 thẻ tuần (tạo ranh giới rõ)
    const CARD_RADIUS = 10; // độ bo góc thẻ
    const capRoundRect = (ctx, x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') { ctx.roundRect(x, y, w, h, rr); return; }
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };
    const capBandPlugin = {
      id: 'capWeekBands',
      beforeDraw(chart) {
        if (!showBands) return;
        const area = chart.chartArea;
        if (!area) return;
        const ctx = chart.ctx;
        const total = labels.length || 1;
        ctx.save();
        groups.forEach((g, gi) => {
          const cx1 = area.left + area.width * (g.start / total) + CARD_GAP;
          const cx2 = area.left + area.width * ((g.end + 1) / total) - CARD_GAP;
          const card = BAND_CARDS[gi % BAND_CARDS.length];
          capRoundRect(ctx, cx1, area.top, Math.max(8, cx2 - cx1), area.bottom - area.top, CARD_RADIUS);
          ctx.fillStyle = card.fill;
          ctx.fill();
          ctx.strokeStyle = card.border;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = 'bold 11px sans-serif';
          ctx.fillStyle = card.label;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(`Tuần ${g.week}`, (cx1 + cx2) / 2, area.top - 18); // nằm trong padding top
        });
        ctx.restore();
      }
    };

    // Plugin 2: vẽ % đáp ứng ngay trong phần lấp của cột (không dùng plugin toàn cục
    // bambooDataLabels vì cột gồm 2 tầng — % nằm ở tầng dưới mới đúng ý nghĩa)
    const capPctPlugin = {
      id: 'capPctLabels',
      afterDatasetsDraw(chart) {
        const meta0 = chart.getDatasetMeta(0);
        (meta0.data || []).forEach((bar, i) => {
          if (capArr[i] == null || !fillData[i]) return;
          const segH = Math.abs(bar.base - bar.y);
          if (segH < 13) return; // quá thấp không đủ chỗ vẽ chữ
          const ctx = chart.ctx;
          ctx.save();
          ctx.font = 'bold 10px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${pctArr[i]}%`, bar.x, (bar.base + bar.y) / 2);
          ctx.restore();
        });
      }
    };

    state.planCapacityInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      plugins: [capBandPlugin, capPctPlugin],
      data: {
        labels, // nhãn sản phẩm theo nhóm tuần (đã gom từ các tuần trong cửa sổ)
        datasets: [
          { // Tầng dưới: phần ĐÁP ỨNG được (xanh = đủ, vàng = thiếu)
            label: 'Đáp ứng được',
            data: fillData,
            backgroundColor: fillColors,
            borderColor: fillBorders,
            borderWidth: 1,
            stack: 'cap',
            borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 }
          },
          { // Tầng trên: phần CÒN THIÊU so với kế hoạch (xám rỗng)
            label: 'Còn thiếu',
            data: shortData,
            backgroundColor: capArr.map(c => (c == null ? 'rgba(148, 163, 184, 0.18)' : 'rgba(203, 213, 225, 0.35)')),
            borderColor: 'rgba(148, 163, 184, 0.6)',
            borderWidth: 1,
            stack: 'cap',
            borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 }
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18 } }, // chừa chỗ cho tên tuần (mỗi tuần 1 mảng màu)
        plugins: {
          bambooDataLabels: false, // tắt plugin toàn cục — biểu đồ tự vẽ % ở tầng lấp
          legend: { display: false }, // màu đã giải thích ở dòng gợi ý trên thẻ
          tooltip: {
            callbacks: {
              beforeLabel: c => (showBands ? `Tuần ${weekArr[c.dataIndex]}` : ''),
              label: c => {
                const i = c.dataIndex;
                if (c.datasetIndex === 0) {
                  const capTxt = capArr[i] == null
                    ? 'không tính được'
                    : `${fmtQty(capArr[i])} (${pctArr[i]}%)`;
                  return ` Có thể ép: ${capTxt}`;
                }
                return ` Kế hoạch: ${fmtQty(planArr[i])}`;
              },
              afterLabel: c => {
                const i = c.dataIndex;
                if (capArr[i] == null) return `⚠ ${reasonArr[i]}`;
                if (capArr[i] < planArr[i]) return `⚠ Thiếu ${reasonArr[i]}`;
                return '✔ Đủ khả năng đáp ứng 100%';
              }
            }
          }
        },
        scales: {
          x: {
            stacked: true,
            ticks: { font: { size: 10 }, maxRotation: 45, minRotation: 0 }
          },
          y: {
            stacked: true,
            min: 0,
            max: 110, // cột 100% dừng đúng vạch 100, chừa ~10% khoảng thở trên khung
            ticks: { callback: v => (v > 100 ? '' : `${v}%`), font: { size: 10 }, stepSize: 25 }
          }
        }
      }
    });

    if (window.lucide) lucide.createIcons();
  }

  // Số tuần ISO của 1 năm (ngày 28/12 luôn thuộc tuần cuối cùng của năm)
  function weeksInISOYear(year) {
    const w = getWeekNumber(getISOWeekString(`${year}-12-28`));
    return w > 0 ? w : 52;
  }

  // Lùi/tiến 1 tuần cho biểu đồ Kế Hoạch vs Đã Ép (dir: -1 = tuần trước, 1 = tuần sau).
  // Chế độ 2 tuần: mỗi bấm ◀/▶ dịch MỘT CẶP (33-34 -> 35-36...).
  function shiftPlanVsPressWeek(dir) {
    const w = Number(state.planVsPressWeek);
    if (!w || state.planVsPressWeek === 'all') return; // đang "Tất Cả" thì không điều hướng
    const curYearStr = String(getDateYear(todayLocalISO()));
    const yNum = state.planVsPressYear === 'all' ? Number(curYearStr) : Number(state.planVsPressYear);
    const maxWk = weeksInISOYear(yNum || Number(curYearStr));
    const step = state.planVsPressSpan === 2 ? 2 : 1;
    let nw = w + dir * step;
    if (nw > maxWk) nw = 1;     // tuần cuối -> quay về tuần 1
    if (nw < 1) nw = maxWk;     // tuần 1 -> lùi về tuần cuối
    if (state.planVsPressSpan === 2 && nw % 2 === 0) nw -= 1; // neo về tuần ĐẦU cặp (lẻ)
    state.planVsPressWeek = nw;
    renderPlanVsPressChart();
  }

  // Lùi/tiến cửa sổ tuần của biểu đồ Khả Năng Đáp Ứng (mỗi lượt = 1 tuần + hiệu ứng trượt)
  function shiftPlanCapacityWindow(dir) {
    const curYearStr = String(getDateYear(todayLocalISO()));
    const yearNum = (!state.planCapYear || state.planCapYear === 'current') ? Number(curYearStr) : Number(state.planCapYear);
    const weeks = planCapacityWeeks(yearNum);
    if (!weeks.length) return;
    const winSize = Math.min(planCapacityWinSize(), weeks.length);
    const maxStart = Math.max(0, weeks.length - winSize);
    let startIdx = (state.planCapStartIdx == null) ? null : Number(state.planCapStartIdx);
    if (startIdx == null || !Number.isFinite(startIdx) || startIdx < 0) {
      // Mặc định: neo tuần hiện tại (ngoài khoảng thì kẹp về đầu/cuối)
      const cur = getWeekNumber(getISOWeekString(todayLocalISO()));
      if (cur < weeks[0]) startIdx = 0;
      else if (cur > weeks[weeks.length - 1]) startIdx = maxStart;
      else startIdx = cur - weeks[0];
    }
    const next = Math.max(0, Math.min(maxStart, startIdx + dir));
    if (next === startIdx) return; // đã ở biên — không trượt
    state.planCapStartIdx = next;
    // Hiệu ứng trượt: đánh dấu hướng vào khung biểu đồ rồi vẽ lại
    // (khung canvas của biểu đồ Khả Năng nằm trong thẻ GỘP — id riêng)
    const box = document.getElementById('pv-chart-box-cap');
    if (box && box.classList) {
      box.classList.remove('pv-cap-in-left', 'pv-cap-in-right');
      void box.offsetWidth; // ép reflow để animation chạy lại từ đầu
      box.classList.add(dir > 0 ? 'pv-cap-in-right' : 'pv-cap-in-left');
    }
    renderPlanCapacityChart();
  }

  // ═══ TRỢ GIÚP THẺ ÉP VÁN (nút "?" + modal #modal-epv-help) ═══════════════
  // Nội dung hướng dẫn/công thức CHỈ nằm ở đây (không rải chữ trên thẻ) —
  // mở bằng nút "?" ở header thẻ hoặc nút "Hướng Dẫn" trong form nhập lượt ép.
  const EPV_HELP = `
    <div class="dash-help-sec">
      <h5>① Cách điền 1 lượt ép (5 cụm)</h5>
      <ul>
        <li><b>Ngày Ép</b>: chọn ngày → tuần tự tính; <b>Người ép + Giờ HC/TC</b> tự lấy từ Bảng bố trí Nhân Sự (vị trí Ép Ván).</li>
        <li><b>Đầu vào</b>: gõ để lọc "Loại thanh / ván thô". Dưới dòng hiện: cỡ thanh thô · cỡ <b>SAU BÀO TINH</b> + tồn BT · thể tích đầu vào.</li>
        <li>Ghi <b>NHIỀU CỠ</b> trong 1 ô: cách nhau <b>;</b> (VD <code>1250×24×8 ; 1250×24×10</code>) → ô Số lượng tách thành <b>N ô riêng từng cỡ</b>; tổng thể tích = <b>cộng thể tích từng cỡ</b>.</li>
        <li><b>Đầu ra</b>: nhập <b>Ván Thô Tạo Ra</b> (kích thước + số lượng) và/hoặc chọn <b>Thành phẩm</b> theo kế hoạch cùng tuần + nhập <b>Số lượng TP (tấm)</b> — bắt buộc có ít nhất 1 trong 2.</li>
        <li><b>Thông số KT</b>: lực ép ngang/đứng theo <b>MPa</b> (đúng số đồng hồ máy) · nhiệt độ °C · thời gian phút/lượt.</li>
        <li><b>Hóa chất</b>: tên keo / phụ gia + số kg — tự gợi ý theo định mức × số lượng TP; sửa tay thì giữ số đã sửa.</li>
      </ul>
    </div>

    <div class="dash-help-sec">
      <h5>② Cách tính thể tích (m³)</h5>
      <div class="epv-help-formula">Thể tích = Dài × Rộng × Dày ÷ 1.000.000.000 × Số lượng <span>(mm → m³)</span></div>
      <ul>
        <li>Mỗi lượt lấy theo thứ tự: <b>① Ván thô tạo ra</b> → <b>② Thành phẩm</b> (khi không khai ván thô) → <b>③ Đầu vào</b> (chỉ khi lượt không khai đầu ra nào).</li>
        <li>Chip cạnh số m³ trên thẻ ngày cho biết đang tính theo nguồn nào:
          <span class="epv-help-chip">m³ ván thô</span>
          <span class="epv-help-chip is-tp">m³ thành phẩm</span>
          <span class="epv-help-chip is-in">m³ đầu vào (bào tinh)</span>
        </li>
        <li>Thể tích đầu vào dùng kích thước <b>SAU BÀO TINH</b> (mỏng hơn thanh thô 25–35%), <b>không</b> dùng thanh thô.</li>
      </ul>
      <table class="epv-help-ex">
        <thead><tr><th>Ví dụ</th><th>Cách tính</th><th>Kết quả</th></tr></thead>
        <tbody>
          <tr><td>30 tấm <b>1200×382×12</b></td><td>0,0055008 m³/tấm × 30</td><td><b>0,165 → 0,17 m³</b></td></tr>
          <tr><td>1.000 thanh <b>1250×24×8</b></td><td>0,00024 × 1.000</td><td>0,24 m³</td></tr>
          <tr><td>2.000 thanh <b>1250×24×10</b></td><td>0,00030 × 2.000</td><td>0,60 m³</td></tr>
          <tr><td><b>Tổng 2 cỡ trên</b></td><td>0,24 + 0,60</td><td><b>0,84 m³</b></td></tr>
          <tr><td>Có Bào tinh <b>1250×24×10 → 1250×22×8</b></td><td>0,24 + (0,00022 × 2.000)</td><td><b>0,68 m³</b></td></tr>
        </tbody>
      </table>
      <p class="epv-help-note">KHÔNG cộng số lượng các cỡ rồi chia đều — nhập số lượng riêng từng cỡ để tổng đúng. Dữ liệu cũ chỉ có tổng sẽ hiện "≈ ước tính" và có thể mở Sửa để nhập lại từng cỡ.</p>
    </div>

    <div class="dash-help-sec">
      <h5>③ Công suất &amp; Hiệu suất</h5>
      <ul>
        <li><b>Công suất m³/ngày</b> = tổng m³ các lượt trong ngày.</li>
        <li><b>Giờ Ép</b> = giờ HC + TC tự động từ Bảng bố trí vị trí <b>Ép Ván</b> (không lấy vị trí Bullig / Chọn thanh); giờ ra trống = làm đến hết ca; nghỉ của ca trừ vào cuối ca.</li>
        <li><b>m³/h</b> = m³ ÷ (giờ Ép − giờ sự cố). <b>Hiệu suất</b> = m³/h ÷ <b>định mức tháng</b> (m³/h) × 100%.</li>
        <li>≥100% tô xanh · ≥70% teal · &lt;70% cam. Chưa đặt định mức tháng → ẩn Hiệu suất (không phải lỗi).</li>
      </ul>
      <table class="epv-help-ex">
        <thead><tr><th>Ví dụ</th><th>Cách tính</th><th>Kết quả</th></tr></thead>
        <tbody>
          <tr><td>2,4 m³ · 8h HC · ĐM 0,25 m³/h</td><td>(2,4 ÷ 8) ÷ 0,25 × 100</td><td><b>120%</b></td></tr>
          <tr><td>2,4 m³ · 8h − 1h sự cố · ĐM 0,3</td><td>(2,4 ÷ 7) ÷ 0,3 × 100</td><td><b>114,3%</b></td></tr>
        </tbody>
      </table>
    </div>

    <div class="dash-help-sec">
      <h5>④ Cách đọc biểu đồ</h5>
      <ul>
        <li>Mỗi ngày 2 cột: <b>cột trái</b> xếp chồng 3 loại (Có thể chuyển TP ngay · Chỉ BTP · BTP sang TP = thể tích thành phẩm), <b>cột phải</b> = Thành phẩm tương đương.</li>
        <li>Phân loại cột trái: có <b>Ván thô tạo ra dương</b> → luôn "Chỉ BTP" (kể cả khi cùng lượt có Thành phẩm). Không có Ván thô: TP theo đầu vào thanh thô chưa từng là ván thô → "Có thể chuyển TP ngay"; đầu vào trùng kích thước <b>ván thô đã ghi trước đó</b> → "BTP sang TP".</li>
        <li>Nhãn tuần <b>"TB ngày a/b m³"</b> = trung bình cột phải / cột trái trên số ngày CÓ lượt ép (không chia 7).</li>
        <li>Bấm cột → nhảy về thẻ ngày đó; <b>‹ ›</b> nhảy tuần; nút "Hiện Ghi Chú" hiện ghi chú giải trình; nút ⤢ phóng to.</li>
      </ul>
    </div>

    <div class="dash-help-sec">
      <h5>⑤ Lỗi thường gặp</h5>
      <ul>
        <li>Chỉ khai Ván thô mà quên Thành phẩm → vẫn có m³ nhưng <b>không cộng "Đã ép"</b> bên tab Kế Hoạch.</li>
        <li>Ghi mã không phải kích thước (VD <code>A1</code>) → không tính được thể tích đầu vào.</li>
        <li>Số lượng TP = 0 → form chặn lưu; chọn sai cỡ thanh thô → dòng "Sau bào tinh" trống + cảnh báo.</li>
        <li>Định mức tháng chỉ Quản Trị sửa (nút Định mức trong form nhập lượt ép).</li>
      </ul>
    </div>`;

  function buildEpvHelpHtml() {
    return EPV_HELP;
  }

  // Mở/đóng modal trợ giúp thẻ Ép Ván (đè lên form nhập nếu đang mở)
  function openEpvHelp() {
    const modal = document.getElementById('modal-epv-help');
    if (!modal) return;
    const body = document.getElementById('epv-help-body');
    if (body) body.innerHTML = buildEpvHelpHtml();
    modal.classList.add('show');
    try { initLucide(); } catch (e) { /* icon chưa sẵn sàng — nội dung vẫn thấy */ }
  }
  function closeEpvHelp() {
    const modal = document.getElementById('modal-epv-help');
    if (modal) modal.classList.remove('show');
  }

export {
  addPressLine,
  addPressStick,
  closePressWorkersModal,
  dimVolume,
  buildPressLineHTML,
  buildPressStickHTML,
  closePressModal,
  closePressNoteModal,
  collectPressLines,
  collectPressSticks,
  computeBaoTinhEfficiencyByWeek,
  computeFinishedQtyFromLines,
  computeFpDimFromProduct,
  deletePressRecord,
  fmtDateDM,
  getBaoTinhStockByNanKey,
  populatePressChemNameLists,
  pressBaoTinhHintOf,
  pressForceFieldsOf,
  pressChemNameOptions,
  pressCollapseAllSecs,
  pressLastChemNames,
  pressSecFilled,
  pressTechTextOf,
  pressToggleSec,
  refreshPressSecChecks,
  refreshPressStickHints,

  getBulligCtOutputRows,
  bulligPlanProductId,
  qcThanhPlanProductId,
  getQcThanhOutputRows,
  getDateYear,
  getPressProductsForWeek,
  getPressedQtyForPlan,
  handlePressRecordSubmit,
  handlePressNoteDelete,
  handlePressNoteSubmit,
  handlePressInventoryAdjustment,
  hidePressNotePopover,
  highlightPressDayCardByDate,
  loadPressRecords,
  loadPressNotes,
  loadPressInventoryAdjustments,
  migratePressRecord,
  openPressModal,
  openPressNoteModal,
  openPressWorkersModal,
  parseDimString,
  parseDimListLoose,
  pressBaoTinhOutOfStick,
  pressStickUnitVolOf,
  pressInputVolumeOf,
  pressRecordVolumeBasisOf,
  pressKnownVanThoInputKeysOf,
  pressRecordChartClassificationOf,
  pressStickInfoHtml,
  pressStickVolOf,
  readPressSizeQtys,
  syncPressStickQtyInputs,
  EPV_HELP,
  buildEpvHelpHtml,
  openEpvHelp,
  closeEpvHelp,
  populatePressInputTypeList,
  populatePressWeekFilter,
  populatePressYearFilter,
  pressChartWindow,
  pressRecordWeek,
  pressWinSize,
  recalcPressQuantities,
  refreshPressProductSelect,
  refreshPressWorkersPreview,
  syncPressShiftField,
  pressShiftValueOf,
  removePressLine,
  removePressStick,
  planCapacityReason,
  planCapacityPct,
  planCapacityWeeks,
  planCapacityWinSize,
  renderPlanVsPressChart,
  renderPlanCapacityChart,
  shiftPlanCapacityWindow,
  loadPvChartMode,
  applyPvChartModeDom,
  setPvChartMode,
  togglePlanVsPressMode,
  renderPressChart,
  showPressNotePopover,
  setPlanVsPressUnit,
  setPlanVsPressSpan,
  setPlanVsPressTotal,
  shiftPlanVsPressWeek,
  renderX2EpVanCard,
  switchX2EpVanFrame,
  renderX2EpVanDayCards,
  renderX2EpVanRateBar,
  handleX2EpVanRateSave,
  loadX2EpVanRates,
  pressRecordVolumeOf,
  pressVolumeTotalOf,
  pressInventoryLiveByProduct,
  pressInventoryByWeek,
  pressFinishedStockPool,
  savePressInventoryLive,
  filterPressInventoryProducts,
  pressDateISOOf,
  isoWeekStartDate,
  pressRecordDateOf,
  pressExportDateOf,
  pressExportPeriodDateOf,
  epVanRateOf,
  epVanSnapshotOf,
  epVanShiftGroups,
  savePressRecords,
  suggestPressMaterialFields,
  shiftPressWeekFilter,
  togglePressNotesExpanded,
  todayLocalISO,
  updatePressRemoveButtons
};
