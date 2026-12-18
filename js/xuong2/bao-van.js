// js/xuong2/bao-van.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { pushUndo } from '../events.js';
import { logDataChange } from '../history.js';
import { renderAll } from '../main.js';
import { materialWeekLabel } from '../materials.js';
import { rateUnit } from '../planning.js';
import { STORAGE_KEY_XUONG2_BAO_VAN, STORAGE_KEY_X2_BAO_VAN_RATE, STORAGE_KEY_X2_BAO_VAN_SPAN, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { calculateVolume, escapeHTML, formatDateDDMMYY, generateBatchCodeYYMMDD, getISOWeekString, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { storageModule, todayISO, fmtRatio, normPosName, isBoThanhTopPos, hrAssignmentsAt, hrBoThanhTopAssignmentsOf, posTimeStr, sumPosHoursSplit, snapshotCutHours, hrPositionSnapshot, syncX2ShiftField, x2ShiftValueOf, shiftGroupsFor, x2ShiftBlockMulti, workerSnapOf, x2LiveWorkerInfo, x2GroupByDate, x2SortByDateDesc, x2DayWorkerBlock, x2HoursHcTcHtml } from './core.js';
import { fmtM3, fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { fmtThanh, unitVolOf, dimKeyOf } from './bao-tho.js';
import { CAT_VAN_GROUPS, x2GroupOptLabel, catVanPeriodLabel, baoVanInputPool, renderX2CatVanSource, renderX2CatVanCalc, renderX2CatVanStockBar, syncX2CatVanKindRows } from './cat-van.js';
import { baoTinhTopSizeRows } from './kho.js';

  function hrBoThanhTopSnapshot(dateVal, shiftIdx) {
    const live = hrBoThanhTopAssignmentsOf(dateVal);
    return workerSnapOf(hrPositionSnapshot(dateVal, live, shiftIdx));
  }
  function renderX2TopBundleStock() {
    const box = document.getElementById('x2-xl-top-stock');
    if (!box) return;
    const rows = baoTinhTopSizeRows();
    if (!rows.length) {
      box.innerHTML = '<div class="al-empty">— Chưa có Thanh Tóp theo kích thước trước bào —</div>';
      return;
    }
    box.innerHTML = rows.map(row =>
      `<button type="button" class="al-card" data-x2-xl-top-stock-size="${escapeHTML(row.sizeKey)}" title="Chọn cỡ ${escapeHTML(row.sizeKey)} để thêm dòng bó lô">
        <span class="al-card-body">
          <span class="al-card-main"><strong>${escapeHTML(row.sizeKey)}</strong> mm</span>
          <span class="al-card-sub">Tồn: <strong>${fmtThanh(row.remaining)}</strong> thanh</span>
        </span>
      </button>`).join('');
  }
  function x2TopBundleRowHtml(sizeKey) {
    const rows = baoTinhTopSizeRows();
    const options = rows.map(row =>
      `<option value="${escapeHTML(row.sizeKey)}"${sizeKey && row.sizeKey === sizeKey ? ' selected' : ''}>${escapeHTML(row.sizeKey)} — còn ${fmtThanh(row.remaining)}</option>`).join('');
    return `<tr data-x2-xl-top-row>
      <td><select data-x2-xl-top-row-size aria-label="Cỡ Thanh Tóp trước bào"><option value="">Chọn cỡ</option>${options}</select></td>
      <td><input type="number" min="1" step="1" data-x2-xl-top-row-qty placeholder="0" aria-label="Số lượng thanh"></td>
      <td><select data-x2-xl-top-row-type aria-label="Phân loại"><option value="A">A</option><option value="A1">A1</option><option value="B">B</option></select></td>
      <td><select data-x2-xl-top-row-use aria-label="Dùng cho"><option value="Ván">Ván</option><option value="Bullig">Bullig</option></select></td>
      <td><input type="text" data-x2-xl-top-row-location placeholder="VD: K21 (không bắt buộc)" aria-label="Vị trí tham khảo"></td>
      <td><button type="button" class="btn btn-outline btn-sm" data-x2-xl-top-row-remove aria-label="Xóa dòng lô">×</button></td>
    </tr>`;
  }
  function resetX2TopBundleForm() {
    const dateEl = document.getElementById('x2-xl-top-date');
    if (dateEl) dateEl.value = todayISO();
    syncX2ShiftField('x2-xl-top-shift', 'Xưởng 2', dateEl ? dateEl.value : '', isBoThanhTopPos);
    const noteEl = document.getElementById('x2-xl-top-note');
    if (noteEl) noteEl.value = '';
    const body = document.getElementById('x2-xl-top-rows');
    if (body) body.innerHTML = x2TopBundleRowHtml('');
    renderX2TopBundleStock();
    renderX2TopBundleHistory();
  }
  function addX2TopBundleRow(sizeKey) {
    const body = document.getElementById('x2-xl-top-rows');
    if (!body) return;
    body.insertAdjacentHTML('beforeend', x2TopBundleRowHtml(sizeKey || ''));
  }
  function onX2TopBundleStockClick(e) {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return false;
    const stock = t.closest('[data-x2-xl-top-stock-size]');
    if (stock) {
      addX2TopBundleRow(stock.getAttribute('data-x2-xl-top-stock-size') || '');
      return true;
    }
    const remove = t.closest('[data-x2-xl-top-row-remove]');
    if (remove) {
      const row = remove.closest('[data-x2-xl-top-row]');
      const body = document.getElementById('x2-xl-top-rows');
      if (row && body) {
        if (body.querySelectorAll('[data-x2-xl-top-row]').length <= 1) row.querySelectorAll('input, select').forEach(el => { el.value = el.tagName === 'SELECT' ? (el.getAttribute('data-x2-xl-top-row-size') ? '' : el.options[0].value) : ''; });
        else row.remove();
      }
      return true;
    }
    return false;
  }
  function renderX2TopBundleHistory() {
    const box = document.getElementById('x2-xl-top-day-cards');
    const count = document.getElementById('x2-xl-top-table-count');
    const lots = (state.batches || []).filter(b => b && b.topBundle === true).sort((a, b) => String(b.topBundleDate || b.date || '').localeCompare(String(a.topBundleDate || a.date || '')));
    const totalThanh = lots.reduce((sum, lot) => sum + (Number(lot.quantity) || 0), 0);
    if (count) count.textContent = lots.length ? `${lots.length} lô · ${fmtThanh(totalThanh)} thanh` : 'Chưa có lô';
    if (!box) return;
    if (!lots.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="boxes"></i>
          <div>Chưa bó Thanh Tóp thành lô.</div>
        </div>`;
      initLucide();
      return;
    }
    const groups = new Map();
    lots.forEach(lot => {
      const date = String(lot.topBundleDate || lot.date || '').trim();
      if (!date) return;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(lot);
    });
    let html = '';
    for (const [date, dayLots] of groups) {
      const live = hrBoThanhTopAssignmentsOf(date);
      const liveSplit = live.length ? sumPosHoursSplit(live, date) : null;
      let hc = liveSplit ? (Number(liveSplit.hc) || 0) : 0;
      let tc = liveSplit ? (Number(liveSplit.tc) || 0) : 0;
      if (!live.length) {
        hc = dayLots.reduce((sum, lot) => sum + (Number(lot.workHoursHC) || 0), 0);
        tc = dayLots.reduce((sum, lot) => sum + (Number(lot.workHoursTC) || 0), 0);
        if (hc + tc <= 0) hc = dayLots.reduce((sum, lot) => sum + (Number(lot.workHours) || 0), 0);
      }
      const workerNames = live.length
        ? live.map(a => String(a.name || '').trim()).filter(Boolean)
        : [...new Set(dayLots.map(lot => String(lot.worker || '').trim()).filter(Boolean))];
      const workerText = workerNames.length ? escapeHTML(workerNames.join(', ')) : '<em style="color:var(--text-muted);">chưa bố trí vị trí "Bó thanh"</em>';
      const timeText = live.length
        ? live.map(posTimeStr).filter(Boolean).join(', ')
        : [...new Set(dayLots.map(lot => String(lot.workTime || '').trim()).filter(Boolean))].join(', ');
      const dayThanh = dayLots.reduce((sum, lot) => sum + (Number(lot.quantity) || 0), 0);
      const hours = hc + tc;
      const cap = hours > 0 ? dayThanh / hours : null;
      const rows = dayLots.map(lot => {
        const sizeKey = String(lot.topSizeKey || dimKeyOf(lot.length, lot.width, lot.thickness));
        return `<tr>
          <td data-label="Mã lô"><strong>${escapeHTML(lot.code || lot.id || '—')}</strong></td>
          <td data-label="Cỡ trước bào">${escapeHTML(sizeKey)} mm</td>
          <td data-label="Số lượng" class="text-right"><strong>${fmtThanh(Number(lot.quantity) || 0)}</strong> thanh</td>
          <td data-label="Loại">${escapeHTML(lot.bambooType || '—')}</td>
          <td data-label="Dùng cho">${escapeHTML(lot.useFor || '—')}</td>
          <td data-label="Vị trí">${escapeHTML(String(lot.location || '').trim() || '—')}</td>
          <td data-label="Người làm">${escapeHTML(String(lot.worker || '').trim() || '—')}</td>
        </tr>`;
      }).join('');
      html += `
        <div class="x2-day-card" data-date="${escapeHTML(date)}">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
            <span class="x2-day-cutters" title="${escapeHTML(timeText ? `Khung giờ: ${timeText}` : 'Người làm tự động từ vị trí Bó thanh')}"><i data-lucide="users"></i> Người làm: ${workerText}</span>
            <span class="x2-day-hours" title="Giờ làm = tổng giờ HC/TC của vị trí Bó thanh trong ngày">
              <span class="x2-hours-hc">${fmtRatio(hc)}h HC</span>
              <span class="x2-hours-tc">${fmtRatio(tc)}h TC</span>
            </span>
            <span class="x2-day-cap" title="Công suất thực = tổng Thanh Tóp bó trong ngày ÷ giờ làm HC/TC">Công suất thực: <strong>${cap != null ? `${fmtThanh(cap)} thanh/h` : '—'}</strong></span>
            <span class="x2-xl-top-totals" title="Tổng số lô và tổng số thanh bó trong ngày">Tổng: <strong>${dayLots.length} lô · ${fmtThanh(dayThanh)} thanh</strong></span>
          </div>
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Mã lô</th>
                <th>Cỡ trước bào</th>
                <th class="text-right">Số lượng</th>
                <th>Loại</th>
                <th>Dùng cho</th>
                <th>Vị trí</th>
                <th>Người làm</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
            <tfoot>
              <tr>
                <td colspan="2"><strong>Tổng ngày:</strong></td>
                <td class="text-right"><strong>${fmtThanh(dayThanh)} thanh</strong></td>
                <td colspan="4">${dayLots.length} lô</td>
              </tr>
            </tfoot>
          </table>
        </div>`;
    }
    box.innerHTML = html;
    initLucide();
  }
  function moveX2XuLyLoiKind(tab) {
    const kindSel = document.getElementById('x2-xl-kind');
    if (!kindSel) return;
    const slotId = tab === 'bao' || tab === 'cha'
      ? 'x2-xl-kind-slot-bao'
      : tab === 'top'
        ? 'x2-xl-kind-slot-top'
        : 'x2-xl-kind-slot-cat';
    const slot = document.getElementById(slotId);
    if (slot && kindSel.parentElement !== slot) slot.appendChild(kindSel);
  }
  function switchX2XuLyLoiTab(kind) {
    const tab = kind === 'xe' ? 'xe' : kind === 'bao' ? 'bao' : kind === 'cha' ? 'cha' : kind === 'top' ? 'top' : 'cat';
    const kindSel = document.getElementById('x2-xl-kind');
    if (kindSel) kindSel.value = tab;
    const hiddenKind = document.getElementById('x2-cv-kind');
    if (hiddenKind) hiddenKind.value = tab === 'xe' ? 'xe' : 'cat';
    moveX2XuLyLoiKind(tab);
    const catPanel = document.getElementById('x2-cat-van-card');
    const baoPanel = document.getElementById('x2-bao-van-card');
    const topPanel = document.getElementById('x2-error-top-panel');
    if (catPanel) catPanel.hidden = !(tab === 'cat' || tab === 'xe');
    if (baoPanel) baoPanel.hidden = !(tab === 'bao' || tab === 'cha');
    if (topPanel) topPanel.hidden = tab !== 'top';
    if (tab === 'cat' || tab === 'xe') {
      syncX2CatVanKindRows();
      renderX2CatVanCalc();
    }
    renderX2CatVanSource();
    renderX2CatVanStockBar();
    if (tab === 'bao' || tab === 'cha') {
      const sel = document.getElementById('x2-bv-kind');
      if (sel) sel.value = tab === 'cha' ? 'cha' : 'bao';
      renderX2BaoVanCalc();
    }
    if (tab === 'top') {
      renderX2TopBundleStock();
      renderX2TopBundleHistory();
      const dateEl = document.getElementById('x2-xl-top-date');
      if (dateEl && !dateEl.value) dateEl.value = todayISO();
      if (!document.querySelector('[data-x2-xl-top-row]')) resetX2TopBundleForm();
    }
  }
  function handleX2TopBundleSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const dateVal = String((document.getElementById('x2-xl-top-date') || {}).value || '').trim();
    if (!dateVal) { showToast('Chọn ngày bó Thanh Tóp!', 'error'); return; }
    const body = document.getElementById('x2-xl-top-rows');
    if (!body) return;
    const rows = [...body.querySelectorAll('[data-x2-xl-top-row]')].map(row => {
      const sizeKey = String(row.querySelector('[data-x2-xl-top-row-size]').value || '').trim();
      const qty = Math.floor(Number(row.querySelector('[data-x2-xl-top-row-qty]').value) || 0);
      const bambooType = String(row.querySelector('[data-x2-xl-top-row-type]').value || 'A');
      const useFor = String(row.querySelector('[data-x2-xl-top-row-use]').value || 'Ván');
      const location = String(row.querySelector('[data-x2-xl-top-row-location]').value || '').trim();
      return { sizeKey, qty, bambooType, useFor, location };
    }).filter(r => r.sizeKey && r.qty > 0);
    if (!rows.length) { showToast('Chọn ít nhất 1 cỡ Thanh Tóp và nhập số lượng!', 'error'); return; }
    const stockMap = new Map(baoTinhTopSizeRows().map(row => [row.sizeKey, row.remaining]));
    const sumMap = new Map();
    for (const row of rows) sumMap.set(row.sizeKey, (sumMap.get(row.sizeKey) || 0) + row.qty);
    for (const [sizeKey, qty] of sumMap) {
      const avail = stockMap.get(sizeKey) || 0;
      if (qty > avail) { showToast(`Cỡ ${sizeKey} chỉ còn ${fmtThanh(avail)} thanh Thanh Tóp!`, 'error'); return; }
    }
    pushUndo('Bó Thanh Tóp thành nhiều lô');
    const shiftIdx = x2ShiftValueOf('x2-xl-top-shift');
    const snap = hrBoThanhTopSnapshot(dateVal, shiftIdx);
    const note = String((document.getElementById('x2-xl-top-note') || {}).value || '').trim();
    const now = new Date().toISOString();
    const created = [];
    rows.forEach(row => {
      const nums = String(row.sizeKey).split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
      if (nums.length < 3) return;
      const batch = {
        id: `batch-${Date.now()}-top-bundle-${Math.random().toString(36).slice(2, 8)}`,
        code: generateBatchCodeYYMMDD(dateVal),
        stage: 'kho',
        date: dateVal,
        week: getISOWeekString(dateVal),
        length: nums[0], width: nums[1], thickness: nums[2],
        quantity: row.qty,
        volume: calculateVolume(nums[0], nums[1], nums[2], row.qty),
        bambooType: row.bambooType,
        useFor: row.useFor,
        location: row.location,
        khoDate: dateVal,
        dryStage: null,
        topRework: true,
        topBundle: true,
        topSizeKey: row.sizeKey,
        topBundleDate: dateVal,
        worker: snap.worker,
        workTime: snap.workTime,
        workHours: snap.workHours,
        workHoursHC: snap.workHoursHC,
        workHoursTC: snap.workHoursTC,
        shiftIdx: shiftIdx == null ? undefined : shiftIdx,
        notes: note,
        stageHistory: [{ stage: 'kho', date: dateVal }],
        createdAt: now,
        updatedAt: now
      };
      state.batches = state.batches || [];
      state.batches.unshift(batch);
      created.push(batch);
    });
    if (!created.length) { showToast('Không tạo được lô — kích thước Thanh Tóp không hợp lệ!', 'error'); return; }
    storageModule().then(m => m && m.saveData()).catch(() => {});
    resetX2TopBundleForm();
    renderAll();
    showToast(`Đã bó Thanh Tóp thành ${created.length} lô — người làm/lịch sử lấy từ vị trí Bó thanh!`, 'success');
  }

  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: BÀO VÁN — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // 2 công đoạn nhỏ trong 1 thẻ + nút "Thêm" cho TƯƠNG LAI — form CHỈ CÓ
  // ĐẦU VÀO + SỐ LƯỢNG (như thẻ Cắt ván, KHÔNG có ô Đầu ra):
  //   • 'bao' BÀO       — Đầu vào = VÁN ở Ép Ván (2 nhóm RIÊNG: ván thô +
  //     thành phẩm) → Số lượng bào (tấm).
  //   • 'cha' CHÀ THÙNG — Đầu vào = VÁN ở Ép Ván → Số lượng chà (tấm).
  // TỒN ĐẦU VÀO KHÔNG THEO CẶP TUẦN:
  //   • pool DÙNG CHUNG tồn Ép Ván lũy kế, SỔ RIÊNG `baoVanRecords`;
  //   • KHÔNG trừ chéo với thẻ Cắt Ván (mỗi thẻ tự trừ phần mình).
  //   • NGƯỜI BÀO / NGƯỜI CHÀ + GIỜ HC/TC tự động từ Bảng bố trí Nhân Sự.
  //   • ĐỊNH MỨC theo THÁNG + CÔNG ĐOẠN: CẢ 2 = tấm/h → 2 DÒNG trong
  //     Bảng Tổng Hợp Công Suất.
  // Dữ liệu: state.xuong2BaoVanRecords (localStorage + file + mây, tombstone).
  const BAO_VAN_KINDS = [
    { id: 'bao', label: 'Bào' },
    { id: 'cha', label: 'Chà thùng' }
  ];
  function baoVanKindLabel(id) { const k = BAO_VAN_KINDS.find(x => x.id === id); return k ? k.label : (id || '—'); }
  // CẢ 2 công đoạn nhỏ đều tính bằng TẤM (form chỉ có Đầu vào + Số lượng)
  const baoVanUnitOf = () => 'tấm';
  const baoVanRateUnitOf = () => 'tấm/h';

  // ─── TƯƠNG THÍCH CŨ: tham số kỳ của dữ liệu Bào/Chà đã lưu ─────────
  function baoVanSpanOf() { return Number(state.x2BaoVanSpan) === 2 ? 2 : 1; }
  function loadX2BaoVanSpan() {
    try {
      const v = localStorage.getItem(STORAGE_KEY_X2_BAO_VAN_SPAN);
      state.x2BaoVanSpan = (v === '2') ? 2 : 1;
    } catch (e) { state.x2BaoVanSpan = 1; }
  }
  function saveX2BaoVanSpan() { try { localStorage.setItem(STORAGE_KEY_X2_BAO_VAN_SPAN, String(baoVanSpanOf())); } catch (e) {} }
  // ─── Ô ĐẦU VÀO (2 optgroup Ván thô / Thành phẩm — chỉ phần CÒN LẠI) ──
  function renderX2BaoVanSource() {
    const sel = document.getElementById('x2-bv-source');
    if (!sel) return;
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    const items = baoVanInputPool(dateVal);
    const editing = state.x2BaoVanEditId
      ? (state.xuong2BaoVanRecords || []).find(r => r.id === state.x2BaoVanEditId) : null;
    const editKey = editing ? `${editing.inGroup || 'vantho'}|${editing.inSizeKey || ''}` : '';
    const visible = items.filter(it => it.remaining > 0 || (editKey && it.key === editKey));
    if (!visible.length) {
      sel.innerHTML = '<option value="">— Không còn ván Ép Ván / thanh từ Xẻ thanh —</option>';
      return;
    }
    const prev = sel.value;
    const grp = (g, list) => !list.length ? '' :
      `<optgroup label="${escapeHTML(x2GroupOptLabel(g))}">${list.map(it =>
        `<option value="${escapeHTML(it.key)}">${escapeHTML(it.sizeKey)} — còn ${fmtThanh(it.remaining)} / ${fmtThanh(it.total)} ${it.unit === 'thanh' ? 'thanh' : 'tấm'}${it.remaining > 0 ? '' : ' (đang sửa)'}</option>`).join('')}</optgroup>`;
    sel.innerHTML = grp('vantho', visible.filter(it => it.group === 'vantho')) +
                    grp('thanhpham', visible.filter(it => it.group === 'thanhpham')) +
                    grp('xe_thanh', visible.filter(it => it.group === 'xe_thanh'));
    if (visible.some(it => it.key === prev)) sel.value = prev;
  }
  function baoVanSelectedItem() {
    const key = String((document.getElementById('x2-bv-source') || {}).value || '');
    if (!key) return null;
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    return baoVanInputPool(dateVal).find(it => it.key === key) || null;
  }

  // ─── NGƯỜI BÀO / NGƯỜI CHÀ THÙNG + GIỜ HC/TC (Bảng bố trí — X2) ─────
  // Khớp MỀM: "Bào Ván" → bao van (KHÔNG nhầm "Bào tinh"/"Bào thanh"/"Bào thô");
  // "Chà Thùng" → cha thung.
  function isBaoVanPos(name) { return normPosName(name).includes('bao van'); }
  function isChaThungPos(name) { return normPosName(name).includes('cha thung'); }
  function hrBaoVanAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBaoVanPos); }
  function hrChaThungAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isChaThungPos); }
  function hrBaoVanSnapshot(dateVal, kind, shiftIdx) {
    const list = kind === 'cha' ? hrChaThungAssignmentsOf(dateVal) : hrBaoVanAssignmentsOf(dateVal);
    return workerSnapOf(hrPositionSnapshot(dateVal, list, shiftIdx));
  }
  // ─── ĐỊNH MỨC CÔNG SUẤT (CẢ 2 = tấm/h) THEO THÁNG + CÔNG ĐOẠN ──────
  function loadX2BaoVanRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BAO_VAN_RATE);
    state.x2BaoVanRates = { bao: {}, cha: {} };
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          state.x2BaoVanRates = {
            bao: (obj.bao && typeof obj.bao === 'object') ? obj.bao : {},
            cha: (obj.cha && typeof obj.cha === 'object') ? obj.cha : {}
          };
        }
      } catch (e) {}
    }
  }
  function saveX2BaoVanRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BAO_VAN_RATE, JSON.stringify(state.x2BaoVanRates || { bao: {}, cha: {} }));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  function baoVanRateOf(dateVal, kind) {
    const grp = ((state.x2BaoVanRates || {})[kind === 'cha' ? 'cha' : 'bao']) || {};
    const v = Number(grp[String(dateVal || '').slice(0, 7)]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  function handleX2BaoVanRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-bv-rate-month');
    const valEl = document.getElementById('x2-bv-rate-value');
    const kindSel = document.getElementById('x2-bv-rate-kind');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    const kind = (kindSel && kindSel.value === 'cha') ? 'cha' : 'bao';
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số tấm/giờ lớn hơn 0!', 'error'); return; }
    (state.x2BaoVanRates = state.x2BaoVanRates || { bao: {}, cha: {} })[kind] = state.x2BaoVanRates[kind] || {};
    state.x2BaoVanRates[kind][month] = v;
    saveX2BaoVanRates();
    renderX2BaoVanRateBar();
    renderX2BaoVanTable();
    showToast(`Đã lưu định mức ${baoVanKindLabel(kind)} ${fmtThanh(v)} tấm/h cho tháng ${month.slice(5)}!`, 'success');
  }
  function renderX2BaoVanRateBar() {
    const selEl = document.getElementById('x2-bv-rate-month');
    const valInput = document.getElementById('x2-bv-rate-value');
    const kindSel = document.getElementById('x2-bv-rate-kind');
    if (!selEl) return;
    const months = new Set([
      ...Object.keys((state.x2BaoVanRates || {}).bao || {}),
      ...Object.keys((state.x2BaoVanRates || {}).cha || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    (state.xuong2BaoVanRecords || []).forEach(r => { if (r && r.date) months.add(String(r.date).slice(0, 7)); });
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list.map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : (list[0] || '');
    const curKind = (kindSel && kindSel.value === 'cha') ? 'cha' : 'bao';
    if (valInput) {
      const v = Number(((state.x2BaoVanRates || {})[curKind] || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-bv-rate-chips');
    if (chips) {
      const keys = Object.keys((state.x2BaoVanRates || {}).bao || {}).filter(k => Number(state.x2BaoVanRates.bao[k]) > 0)
        .map(k => ({ kind: 'bao', k })).concat(
        Object.keys((state.x2BaoVanRates || {}).cha || {}).filter(k => Number(state.x2BaoVanRates.cha[k]) > 0)
          .map(k => ({ kind: 'cha', k })));
      keys.sort((a, b) => b.k.localeCompare(a.k));
      chips.innerHTML = keys.map(x => `<button type="button" class="x2-rate-chip" data-x2-bv-rate="${escapeHTML(x.k)}" data-x2-bv-rate-kind="${x.kind}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">${baoVanKindLabel(x.kind)} T${Number(x.k.slice(5))} = ${fmtThanh(state.x2BaoVanRates[x.kind][x.k])} tấm/h</button>`).join('');
    }
    initLucide();
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT BÀO VÁN ──────────────────────────
  function baoVanDisplay(r) {
    const kind = r.kind === 'cha' ? 'cha' : 'bao';
    const inDims = Array.isArray(r.inDims) ? r.inDims.map(Number) : [];
    const inSizeKey = String(r.inSizeKey ||
      (inDims.length === 3 ? dimKeyOf(inDims[0], inDims[1], inDims[2]) : ''));
    const qtyIn = Number(r.qtyIn) || 0;      // tấm ván ĐEM ĐI (bào / chà)
    const quantity = Number(r.quantity) || 0; // = qtyIn (CẢ 2 công đoạn đều tấm)
    const unitVol = (r.unitVol != null) ? Number(r.unitVol)
      : (inDims[0] > 0 ? unitVolOf(inDims[0], inDims[1], inDims[2]) : 0);
    const volume = Math.round(qtyIn * unitVol * 10000) / 10000;
    // Người làm + giờ: SỐNG từ Bảng bố trí theo ngày; mất bố trí → snapshot lượt
    const live = kind === 'cha' ? hrChaThungAssignmentsOf(r.date || '') : hrBaoVanAssignmentsOf(r.date || '');
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r, { legacyTotal: false });
    const span = Number(r.span) === 2 ? 2 : 1;
    return {
      id: r.id, kind, kindLabel: baoVanKindLabel(kind),
      date: r.date || '', week: r.week || '',
      span, periodKey: r.periodKey || '',
      periodLabel: catVanPeriodLabel(r.date, span),
      group: r.inGroup || 'vantho',
      groupLabel: CAT_VAN_GROUPS[r.inGroup || 'vantho'] || r.inGroup || '',
      unit: r.inGroup === 'xe_thanh' ? 'thanh' : 'tấm',
      inSizeKey, inDims,
      qtyIn, quantity, unitVol, volume,
      pressIds: Array.isArray(r.pressIds) ? r.pressIds : [],
      workerRows, workHours, workHoursHC, workHoursTC
    };
  }
  // ─── Ô TỰ TÍNH (chỉ Kỳ · Tồn · Ván vào · Thể tích — không có Đầu ra) ──
  function renderX2BaoVanCalc() {
    const box = document.getElementById('x2-bv-calc');
    if (!box) return;
    const kind = ((document.getElementById('x2-bv-kind') || {}).value) === 'cha' ? 'cha' : 'bao';
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    const item = baoVanSelectedItem();
    const qtyIn = Math.floor(Number((document.getElementById('x2-bv-qty') || {}).value) || 0);
    const inVol = item && item.dims[0] > 0 ? unitVolOf(item.dims[0], item.dims[1], item.dims[2]) : 0;
    const isThanh = !!item && item.unit === 'thanh';
    const unitTxt = isThanh ? 'thanh' : 'tấm';
    box.innerHTML = `
      <span class="x2-ong-calc-item" title="Tồn nguồn SAU khi đã trừ phần đã bào/chà"><span class="x2-ong-calc-label">Tồn đầu vào:</span><strong>${item ? `${fmtThanh(item.remaining)} / ${fmtThanh(item.total)} ${unitTxt}` : '—'}</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="${isThanh ? 'Số thanh đem bào / chà' : 'Số tấm ván đem bào / chà'}"><span class="x2-ong-calc-label">${isThanh ? 'Thanh vào:' : 'Ván vào:'}</span><strong>${fmtThanh(qtyIn)} ${unitTxt}</strong></span>
      <span class="x2-ong-calc-item" title="Thể tích đầu vào (m³) = số lượng × thể tích 1 đơn vị"><span class="x2-ong-calc-label">Thể tích:</span><strong>${(qtyIn * inVol).toFixed(4)} m³</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Cả Bào và Chà thùng đều tính bằng ${isThanh ? 'THANH' : 'TẤM'} — số lượng xử lý = số lượng vào"><span class="x2-ong-calc-label">${baoVanKindLabel(kind)} được:</span><strong>${fmtThanh(qtyIn)} ${unitTxt}</strong></span>`;
  }

  // ─── THANH TỒN (form Bào/Chà) — nguồn ván Ép Ván lũy kế ────────────
  function renderX2BaoVanStockBar() {
    const bar = document.getElementById('x2-bv-stock-bar');
    if (!bar) return;
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    const items = baoVanInputPool(dateVal);
    const vt = items.filter(it => it.group === 'vantho');
    const fp = items.filter(it => it.group === 'thanhpham');
    const xt = items.filter(it => it.group === 'xe_thanh');
    const rem = list => list.reduce((s, it) => s + it.remaining, 0);
    const tot = list => list.reduce((s, it) => s + it.total, 0);
    bar.innerHTML = `
      <span class="x2-stock-title" title="Tồn ván THÔ Ép Ván — ĐÃ trừ phần đã BÀO/CHÀ (sổ riêng của thẻ Bào Ván)"><i data-lucide="layers"></i> Ván thô Ép Ván: <strong>${fmtThanh(rem(vt))} tấm</strong> <small>(${fmtThanh(tot(vt))} tấm ép)</small></span>
      <span class="x2-stock-title" title="Tồn THÀNH PHẨM Ép Ván LIVE từ Dashboard — ĐÃ trừ phần đã BÀO/CHÀ (sổ riêng)"><i data-lucide="package"></i> Thành phẩm Ép Ván: <strong>${fmtThanh(rem(fp))} tấm</strong> <small>(${fmtThanh(tot(fp))} tấm)</small></span>
      <span class="x2-stock-title" title="Thanh đầu ra từ Xẻ thanh — ĐÃ trừ phần đã BÀO/CHÀ (sổ riêng)"><i data-lucide="git-branch"></i> Thanh từ Xẻ thanh: <strong>${fmtThanh(rem(xt))} thanh</strong> <small>(${fmtThanh(tot(xt))} thanh)</small></span>`;
    initLucide();
  }

  // ─── NÚT KỲ "1 TUẦN / 2 TUẦN" (RIÊNG thẻ Bào Ván) ─────────────────
  function syncX2BaoVanSpanDom() {
    const v = baoVanSpanOf();
    document.querySelectorAll('[data-x2-bv-span]').forEach(b => {
      const on = Number(b.getAttribute('data-x2-bv-span')) === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const lab = document.getElementById('x2-bv-period-label');
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    if (lab) lab.textContent = catVanPeriodLabel(dateVal, v);
  }
  function setX2BaoVanSpan(span, silent) {
    const v = Number(span) === 2 ? 2 : 1;
    const changed = baoVanSpanOf() !== v;
    state.x2BaoVanSpan = v;
    saveX2BaoVanSpan();
    syncX2BaoVanSpanDom();
    if (silent) return;
    renderX2BaoVanSource();
    renderX2BaoVanStockBar();
    renderX2BaoVanCalc();
    if (changed) {
      showToast('Nguồn Bào/Chà dùng tồn ván Ép Ván lũy kế.', 'info');
    }
  }

  // ─── THỐNG KÊ NHANH ────────────────────────────────────────────────
  function renderX2BaoVanStats() {
    const box = document.getElementById('x2-bv-stats');
    if (!box) return;
    const disp = (state.xuong2BaoVanRecords || []).map(baoVanDisplay);
    const bao = disp.filter(d => d.kind === 'bao');
    const cha = disp.filter(d => d.kind === 'cha');
    const baoTam = bao.reduce((s, d) => s + d.qtyIn, 0);
    const chaTam = cha.reduce((s, d) => s + d.qtyIn, 0);
    const vol = disp.reduce((s, d) => s + (Number(d.volume) || 0), 0);
    box.innerHTML = `
      <div class="material-stat"><span class="material-stat-value">${bao.length}</span><span class="material-stat-label">Lượt Bào</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(baoTam)}</span><span class="material-stat-label">Sản phẩm đã bào</span></div>
      <div class="material-stat"><span class="material-stat-value">${cha.length}</span><span class="material-stat-label">Lượt Chà thùng</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(chaTam)}</span><span class="material-stat-label">Sản phẩm đã chà</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(baoTam + chaTam)}</span><span class="material-stat-label">Tổng sản phẩm xử lý</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtM3(vol)}</span><span class="material-stat-label">Thể tích ván vào (m³)</span></div>`;
  }
  // ─── LƯU FORM (THÊM / SỬA) — form CHỈ có Đầu vào + Số lượng ─────────
  function handleXuong2BaoVanSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const kind = ((document.getElementById('x2-bv-kind') || {}).value) === 'cha' ? 'cha' : 'bao';
    const dateVal = (document.getElementById('x2-bv-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày không được để trống!', 'error'); return; }
    const item = baoVanSelectedItem();
    if (!item) { showToast(`Hãy chọn ĐẦU VÀO là ván ở Ép Ván lũy kế cho ${kind === 'cha' ? 'Chà' : 'Bào'}!`, 'error'); return; }
    if (item.group === 'loai_loi') {
      showToast('Loại/Lỗi QC không dùng cho Bào/Chà — hãy chọn nguồn hợp lệ!', 'error');
      return;
    }
    // pool đã LOẠI trừ phần của lượt đang sửa → remaining = phần còn lại
    const remaining = item.remaining;
    const qtyIn = Math.floor(Number((document.getElementById('x2-bv-qty') || {}).value) || 0);
    if (qtyIn <= 0) { showToast('Số lượng ván vào phải lớn hơn 0!', 'error'); return; }
    if (qtyIn > remaining) {
      const unitTxt = item.unit === 'thanh' ? 'thanh' : 'tấm';
      showToast(`Cảnh báo: vượt tồn ${item.groupLabel || 'nguồn'} (còn ${fmtThanh(remaining)} ${unitTxt}) — vẫn lưu!`, 'warning');
    }
    const span = 1;
    const periodKey = '';
    const shiftIdx = x2ShiftValueOf('x2-bv-shift');
    const snap = hrBaoVanSnapshot(dateVal, kind, shiftIdx);
    const payload = {
      kind, date: dateVal, week: materialWeekLabel(dateVal),
      span, periodKey,
      inGroup: item.group, inSizeKey: item.sizeKey, inDims: item.dims,
      qtyIn, quantity: qtyIn,           // CẢ 2 công đoạn = số tấm xử lý
      unitVol: item.dims[0] > 0 ? unitVolOf(item.dims[0], item.dims[1], item.dims[2]) : 0,
      pressIds: item.pressIds || [],
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
      shiftIdx: shiftIdx == null ? undefined : shiftIdx
    };
    if (state.x2BaoVanEditId) {
      const rec = (state.xuong2BaoVanRecords || []).find(r2 => r2.id === state.x2BaoVanEditId);
      if (!rec) { showToast('Không tìm thấy lượt Bào Ván cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2BaoVan();
      showToast(`Đã cập nhật lượt ${baoVanKindLabel(kind)}!`, 'success');
      resetXuong2BaoVanForm();
    } else {
      payload.id = `x2bv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      payload.createdAt = new Date().toISOString();
      state.xuong2BaoVanRecords = [...(state.xuong2BaoVanRecords || []), payload];
      saveXuong2BaoVan();
      showToast(`Đã ghi lượt ${baoVanKindLabel(kind)} (Bào Ván)!`, 'success');
      keepBaoVanFormAfterSave();
    }
    renderX2BaoVanCard();
  }

  // Sau khi LƯU GHI MỚI: giữ ngày + công đoạn + kỳ để nhập tiếp; XOÁ số lượng
  function keepBaoVanFormAfterSave() {
    state.x2BaoVanEditId = null;
    const q = document.getElementById('x2-bv-qty');
    if (q) q.value = '';
    renderX2BaoVanSource();
    renderX2BaoVanStockBar();
    renderX2BaoVanCalc();
    syncX2BaoVanEditBanner();
  }

  function resetXuong2BaoVanForm() {
    state.x2BaoVanEditId = null;
    const q = document.getElementById('x2-bv-qty');
    if (q) q.value = '';
    const d = document.getElementById('x2-bv-date');
    if (d) d.value = '';
    const kind = document.getElementById('x2-bv-kind');
    if (kind) kind.value = 'bao';
    syncX2ShiftField('x2-bv-shift', 'Xưởng 2', '', isBaoVanPos);
    const commonKind = document.getElementById('x2-xl-kind');
    if (commonKind) commonKind.value = 'bao';
    moveX2XuLyLoiKind('bao');
    renderX2BaoVanCard();
  }
  // ─── SỬA / XÓA LƯỢT BÀO VÁN ───────────────────────────────────────
  function editXuong2BaoVan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BaoVanRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x2BaoVanEditId = id;
    const d = document.getElementById('x2-bv-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-bv-shift', 'Xưởng 2', rec.date || '', rec.kind === 'cha' ? isChaThungPos : isBaoVanPos);
    const sh = document.getElementById('x2-bv-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
    // Nạp lại KỲ đã lưu của lượt (TRƯỚC — để nguồn dựng đúng kỳ rồi mới chọn)
    setX2BaoVanSpan(Number(rec.span) === 2 ? 2 : 1, true);
    const kindEl = document.getElementById('x2-bv-kind');
    if (kindEl) kindEl.value = rec.kind === 'cha' ? 'cha' : 'bao';
    const commonKind = document.getElementById('x2-xl-kind');
    if (commonKind) commonKind.value = rec.kind === 'cha' ? 'cha' : 'bao';
    moveX2XuLyLoiKind(rec.kind === 'cha' ? 'cha' : 'bao');
    renderX2BaoVanSource();
    const src = document.getElementById('x2-bv-source');
    if (src) src.value = `${rec.inGroup || 'vantho'}|${rec.inSizeKey || ''}`;
    const q = document.getElementById('x2-bv-qty');
    if (q) q.value = Number(rec.qtyIn) || 0;
    renderX2BaoVanStockBar();
    renderX2BaoVanCalc();
    syncX2BaoVanEditBanner();
  }

  function deleteXuong2BaoVan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BaoVanRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = baoVanDisplay(rec);
    const desc = `${fmtThanh(d.qtyIn)} tấm ${d.inSizeKey || ''}`;
    if (!confirm(`Xóa lượt ${baoVanKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)} (${desc})?`)) return;
    trackDeleted('xuong2BaoVanRecords', id);
    state.xuong2BaoVanRecords = (state.xuong2BaoVanRecords || []).filter(r => r.id !== id);
    if (state.x2BaoVanEditId === id) state.x2BaoVanEditId = null;
    saveXuong2BaoVan();
    renderX2BaoVanCard();
    showToast('Đã xóa lượt Bào Ván!', 'success');
  }

  // Banner cam "đang sửa" của form Bào Ván
  function syncX2BaoVanEditBanner() {
    const banner = document.getElementById('x2-bv-edit-banner');
    const text = document.getElementById('x2-bv-edit-text');
    if (!banner || !text) return;
    if (state.x2BaoVanEditId) {
      const rec = (state.xuong2BaoVanRecords || []).find(r => r.id === state.x2BaoVanEditId);
      text.textContent = rec
        ? `Đang sửa lượt ${baoVanKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)}.`
        : 'Đang sửa lượt Bào Ván.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ Bào Ván
  function toggleX2BaoVanTable() {
    const wrap = document.getElementById('x2-bv-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }
  // ─── TÍNH CÔNG SUẤT + HIỆU SUẤT 1 CÔNG ĐOẠN NHỎ TRONG NGÀY ────────
  function baoVanCapOf(disp, kind) {
    const rows = disp.filter(d => d.kind === kind);
    const qty = rows.reduce((s, d) => s + d.qtyIn, 0);   // CẢ 2 = số tấm
    const hours = rows.reduce((s, d) => s + (d.workHours || 0), 0);
    const date = disp.length ? disp[0].date : '';
    // Giờ SỰ CỐ CHO PHÉP (khóa chung 'baovan') → công suất = tấm ÷ giờ hiệu dụng
    const hoursEff = stageEffHours('baovan', date, hours);
    const incH = stageIncidentOf('baovan', date);
    const cap = hoursEff > 0 ? (qty / hoursEff) : null;
    const rate = baoVanRateOf(date, kind);
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    return { qty, hours, hoursEff, incH, cap, rate, eff, unit: 'tấm', rateUnit: 'tấm/h' };
  }
  function baoVanEffHtml(info, kind) {
    const eff = info.eff;
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
    const label = baoVanKindLabel(kind);
    const effTip = eff == null
      ? `Chưa đủ dữ liệu (thiếu giờ ${label.toLowerCase()} / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức ${label} cho tháng này)`
      : `Hiệu suất = Công suất thực tế (${fmtThanh(info.cap)} tấm/h = ${fmtThanh(info.qty)} tấm ÷ ${fmtRatio(info.hoursEff)} giờ${info.incH > 0 ? ` [đã trừ ${fmtGio(info.incH)}h sự cố]` : ''}) ÷ Định mức ${label} (${fmtThanh(info.rate)} tấm/h)`;
    return `<span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">H.suất ${label}: <strong>${effTxt}</strong></span>`;
  }

  // 1 DÒNG NHÁNH — giống nhau cho cả Bào lẫn Chà thùng (chỉ Đầu vào + Số lượng)
  function baoVanRowHtml(d) {
    return `
      <tr class="x2-day-row" data-x2-bv-row="${escapeHTML(d.id)}">
        <td>${escapeHTML(d.groupLabel || '—')}<span class="x2-nan-chip" style="margin-left:6px;">${escapeHTML(d.inSizeKey || '—')}</span><div class="x2-row-note">Kỳ ${escapeHTML(d.periodLabel)} · ${d.pressIds.length || 0} lượt ép</div></td>
        <td class="text-right"><strong style="color:#475569;">${fmtThanh(d.qtyIn)}</strong> <small style="color:var(--text-muted);">${d.unit === 'thanh' ? 'thanh' : 'tấm'}</small></td>
        <td class="text-right"><strong style="color:#0f766e;">${d.volume.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small></td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-bv-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-bv-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }
  // 1 THẺ NGÀY — chia 2 VÙNG (Bào · Chà thùng) — mỗi vùng cột: Đầu vào · SL · Thể tích
  function baoVanDayCardHtml(date, rows) {
    const disp = rows.map(baoVanDisplay);
    const baoDisp = disp.filter(d => d.kind === 'bao');
    const chaDisp = disp.filter(d => d.kind === 'cha');
    const liveBao = hrBaoVanAssignmentsOf(date);
    const liveCha = hrChaThungAssignmentsOf(date);
    const workerBlock = x2DayWorkerBlock;
    const spBao = liveBao.length ? sumPosHoursSplit(liveBao, date) : null;
    const spCha = liveCha.length ? sumPosHoursSplit(liveCha, date) : null;
    const hoursTxt = x2HoursHcTcHtml;
    const hoursTip = 'Thời gian = tổng giờ công phân vị trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)';
    const baoCap = baoVanCapOf(disp, 'bao');
    const chaCap = baoVanCapOf(disp, 'cha');
    const baoRows = baoDisp.map(baoVanRowHtml).join('');
    const chaRows = chaDisp.map(baoVanRowHtml).join('');
    const baoTam = baoDisp.reduce((s, d) => s + d.qtyIn, 0);
    const chaTam = chaDisp.reduce((s, d) => s + d.qtyIn, 0);
    const baoFoot = baoDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="2">Tổng ngày: <strong>${fmtThanh(baoTam)}</strong> sản phẩm đã bào</td><td colspan="2" class="text-right">Thể tích: <strong>${baoDisp.reduce((s, d) => s + (Number(d.volume) || 0), 0).toFixed(4)}</strong> m³</td></tr></tfoot>`
      : '';
    const chaFoot = chaDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="2">Tổng ngày: <strong>${fmtThanh(chaTam)}</strong> sản phẩm đã chà thùng</td><td colspan="2" class="text-right">Thể tích: <strong>${chaDisp.reduce((s, d) => s + (Number(d.volume) || 0), 0).toFixed(4)}</strong> m³</td></tr></tfoot>`
      : '';
    const emptyZone = (msg) => `<tr class="x2-day-row"><td colspan="4" style="color:var(--text-muted); font-style:italic; text-align:center; padding:8px;">${msg}</td></tr>`;
    const periodChip = disp.length
      ? `<span class="x2-day-period" title="Kỳ tồn của các lượt trong ngày"><i data-lucide="calendar-range"></i> ${escapeHTML(disp[0].periodLabel)}</span>` : '';
    return `
      <div class="x2-day-card">
        <div class="x2-day-head">
          <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
          ${workerBlock(liveBao, baoDisp.length ? baoDisp[0].workerRows : [], 'Bào Ván')}
          ${workerBlock(liveCha, chaDisp.length ? chaDisp[0].workerRows : [], 'Chà Thùng')}
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ bào: ${hoursTxt(spBao)}</span>
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ chà: ${hoursTxt(spCha)}</span>
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất Bào = tổng tấm ván bào ÷ tổng giờ bào">CS Bào: <strong>${baoCap.cap != null ? `${fmtThanh(baoCap.cap)} tấm/h` : '—'}</strong></span>
          ${baoVanEffHtml(baoCap, 'bao')}
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất Chà thùng = tổng tấm ván chà ÷ tổng giờ chà">CS Chà: <strong>${chaCap.cap != null ? `${fmtThanh(chaCap.cap)} tấm/h` : '—'}</strong></span>
          ${baoVanEffHtml(chaCap, 'cha')}
          ${periodChip}
          ${stageIncidentInputHtml('baovan', date)}
        </div>
        ${x2ShiftBlockMulti(date, [
          { label: 'Bào ván', groups: shiftGroupsFor(date, isBaoVanPos), qty: baoTam, unit: 'tấm/h', rate: baoVanRateOf(date, 'bao'), incHours: baoCap.incH },
          { label: 'Chà thùng', groups: shiftGroupsFor(date, isChaThungPos), qty: chaTam, unit: 'tấm/h', rate: baoVanRateOf(date, 'cha'), incHours: chaCap.incH }
        ], 0)}
        <!-- VÙNG 1: BÀO -->
        <div class="x2-bl-zone-head x2-bl-zone-gc"><i data-lucide="wind"></i> Bào — đầu vào từ Ép Ván (ván thô / thành phẩm)</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Đầu Vào (nhóm · kích thước)</th>
              <th class="text-right">SL bào</th>
              <th class="text-right">Thể tích</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${baoRows || emptyZone('Chưa có lượt Bào nào trong ngày.')}</tbody>
          ${baoFoot}
        </table>
        <!-- VÙNG 2: CHÀ THÙNG -->
        <div class="x2-bl-zone-head x2-bl-zone-ct"><i data-lucide="box"></i> Chà thùng — đầu vào từ Ép Ván (ván thô / thành phẩm)</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Đầu Vào (nhóm · kích thước)</th>
              <th class="text-right">SL chà</th>
              <th class="text-right">Thể tích</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${chaRows || emptyZone('Chưa có lượt Chà thùng nào trong ngày.')}</tbody>
          ${chaFoot}
        </table>
      </div>`;
  }
  // ─── BẢNG LỊCH SỬ — NHÓM THEO NGÀY, THẺ NGÀY CHIA 2 VÙNG ─────────
  function renderX2BaoVanTable() {
    const box = document.getElementById('x2-bv-day-cards');
    if (!box) return;
    const list = x2SortByDateDesc(state.xuong2BaoVanRecords);
    const countEl = document.getElementById('x2-bv-table-count');
    const totalTam = list.reduce((s, r) => s + (Number(r.qtyIn) || 0), 0);
    if (countEl) countEl.textContent = list.length ? `${list.length} lượt Bào Ván · ${fmtThanh(totalTam)} sản phẩm` : '';
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="wind"></i>
          <div>Chưa có lượt Bào Ván nào.<br>Chọn <strong>Công đoạn</strong> (Bào / Chà thùng) ở form trên rồi bấm <strong>Lưu Lượt Bào Ván</strong>.</div>
        </div>`;
      initLucide();
      return;
    }
    const groups = x2GroupByDate(list);
    let html = '';
    for (const [date, rows] of groups) html += baoVanDayCardHtml(date, rows);
    box.innerHTML = html;
    initLucide();
  }

  // ─── RENDER THẺ BÀO VÁN ────────────────────────────────────────────
  function renderX2BaoVanCard() {
    const dt = document.getElementById('x2-bv-date');
    if (dt && !dt.value) dt.value = new Date().toISOString().slice(0, 10);
    syncX2BaoVanSpanDom();
    renderX2BaoVanSource();
    renderX2BaoVanStockBar();
    renderX2BaoVanRateBar();
    renderX2BaoVanStats();
    renderX2BaoVanTable();
    renderX2BaoVanCalc();
    syncX2BaoVanEditBanner();
    updateXuong2CardCounts();
  }

  // ─── NẠP / LƯU DỮ LIỆU BÀO VÁN ────────────────────────────────────
  function loadXuong2BaoVan() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BAO_VAN);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BaoVanRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BaoVanRecords = []; }
    } else {
      state.xuong2BaoVanRecords = [];
    }
  }
  function saveXuong2BaoVan() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BAO_VAN, JSON.stringify(state.xuong2BaoVanRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BaoVanRecords']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: HỖ TRỢ + CÔNG ĐOẠN LẺ — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // Ghi nhận công việc HỖ TRỢ / CÔNG ĐOẠN LẺ PHÁT SINH — không link lô,
  // không định mức → KHÔNG công suất / HIỆU SUẤT (khác mọi thẻ công đoạn).
  // Thẻ CHỈ CÓ 2 VÙNG: ① Nhập liệu · ② Bảng lịch sử theo ngày.
  //   • form: Ngày · Nội dung công việc (điền tay) · Người thực hiện
  //     (CHỌN TỪNG NGƯỜI trong Bảng bố trí vị trí "Hỗ Trợ + Công Đoạn Lẻ"
  //      của Xưởng 2 theo ngày ở tab Nhân Sự; 1 việc chọn được NHIỀU người)
  //     · Mô tả (điền tay)
  //   • GIỜ LÀM của từng công việc = tổng khung giờ của ĐÚNG những người được
  //     chọn trong ngày (tách HC/TC theo cửa sổ ca từng bộ phận; ngày nghỉ
  //     đi làm → toàn TC) — LƯU SNAPSHOT lúc ghi (mất bố trí vẫn hiện đủ),
  //     đọc SỐNG lại từ Bảng bố trí khi còn (sửa bố trí → bảng tự đổi).
  // Dữ liệu: state.xuong2HoTroRecords (localStorage + file + mây, tombstone).

  // Khóa 1 LƯỢT BỐ TRÍ — theo id; bản cũ thiếu id → khóa phụ theo
  // (người + vị trí + ngày + giờ vào) để vẫn chọn lại được.

export {
  renderX2TopBundleStock,
  resetX2TopBundleForm,
  addX2TopBundleRow,
  onX2TopBundleStockClick,
  renderX2TopBundleHistory,
  moveX2XuLyLoiKind,
  switchX2XuLyLoiTab,
  handleX2TopBundleSubmit,
  baoVanKindLabel,
  loadX2BaoVanSpan,
  renderX2BaoVanSource,
  isBaoVanPos,
  isChaThungPos,
  loadX2BaoVanRates,
  baoVanRateOf,
  handleX2BaoVanRateSave,
  renderX2BaoVanRateBar,
  baoVanDisplay,
  renderX2BaoVanCalc,
  renderX2BaoVanStockBar,
  syncX2BaoVanSpanDom,
  setX2BaoVanSpan,
  renderX2BaoVanStats,
  handleXuong2BaoVanSubmit,
  resetXuong2BaoVanForm,
  editXuong2BaoVan,
  deleteXuong2BaoVan,
  toggleX2BaoVanTable,
  renderX2BaoVanTable,
  renderX2BaoVanCard,
  loadXuong2BaoVan,
};