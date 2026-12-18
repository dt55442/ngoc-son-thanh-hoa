// js/xuong2/xuong1-loc-thanh.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { STORAGE_KEY_X1_KHO_EXPORTS, state } from '../state.js';
import { trackDeleted, untrackDeleted } from '../tombstone.js';
import { reportStorageFailure } from '../storage-diagnostics.js';
import { safeSetItemWithRecovery } from '../storage.js';
import { escapeHTML, formatDateDDMMYY, showToast } from '../utils.js';
import { storageModule, fmtKg, fmtRatio, x1ResetKeepingSelect } from './core.js';
import { X1_KHO_EXPORT_BACKUP_KEY, x1KhoParseArrayRaw, syncX1EditBanner, x1ChainSpecByKey, x1Id, x1SrcTypeOf, x1SrcSupplierOf, x1ChainSrcFieldOf, x1LocThanhAllocationsOfRecord, x1LocThanhPotentialOfBo } from './xuong1.js';
import { x1BoLengthAll, saveX1BoLengthOptions, x1BoWidthValue, x1BoWidthsOfRec, X1_LT_LENGTH_DEFAULTS } from './xuong1-chain.js';
import { x1LtBatchDate, x1LtBatchPlanOf, x1LtBatchRenderPreview, x1TraceLotCodeOf, x1BoSaySinhInputOf, x1LocThanhLotDoneOf, x1LocThanhLotProgressOf, x1LocThanhClosedNoRatioLabelOf, x1ChainDisplay, fillX1ChainOptions, x1ChainSyncLinked, x1ChainCalc } from './xuong1-loc-thanh-form.js';

  let ltSelectedLots = [];
  let ltLengthSnapshot = null;
  function x1LocThanhModeOf() {
    const el = document.getElementById('x1-loc-thanh-mode');
    // Mặc định (kể cả khi thiếu ô) = bó xô — đúng hành vi form cũ chỉ nhập kg
    return el && el.value === 'loc-thanh' ? 'loc-thanh' : 'bo-xo';
  }
  function x1LocThanhLengthsForForm() {
    return [...new Set((ltLengthSnapshot || x1BoLengthAll())
      .map(value => Math.round(Number(value)))
      .filter(value => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
  }
  function x1LocThanhSourceDimensions() {
    const sources = ltSelectedLots.map(item =>
      (state.xuong1BoRecords || []).find(r => r.id === item.sourceId)).filter(Boolean);
    const widths = [...new Set(sources.flatMap(x1BoWidthsOfRec))].sort((a, b) => a - b);
    return {
      sources,
      source: sources[0] || null,
      bo: sources[0] || null,
      widths,
      lengths: x1LocThanhLengthsForForm()
    };
  }
  // Danh mục chung 11 chiều dài chuẩn và các kích thước bổ sung.
  function x1LocThanhLengthChoices() {
    return x1LocThanhLengthsForForm();
  }
  function x1LocThanhRecordAllocations(record) {
    return x1LocThanhAllocationsOfRecord(record).map(allocation => ({
      sourceId: allocation.sourceId,
      qtyDryAvailable: allocation.qtyDryAvailable,
      dryAdjustment: allocation.dryAdjustment,
      qtyIn: allocation.qtyIn,
      dryAdjustmentReason: allocation.dryAdjustmentReason || '',
      legacy: !!allocation.legacy
    }));
  }
  function x1LtRefreshDimensions() {
    if (ltEntryUi) {
      x1LtTicketRenderWorkspace();
      return;
    }
    if (x1LocThanhModeOf() !== 'loc-thanh') return;
    if (ltMatrixLegacyUi) {
      renderX1LtLegacyMatrix(x1LtCountsFromDom());
    } else if (ltMatrixUi) {
      renderX1LtMatrix();
    } else {
      renderX1LocThanhLengthRows(x1LocThanhReadLengthRows());
    }
  }
  function x1LtRenderSourceRows() {
    x1LtRenderSourceSummary();
    const box = document.getElementById('x1-loc-thanh-source-rows');
    if (!box) return;
    const editId = state.x1LocThanhEditId || null;
    box.innerHTML = ltSelectedLots.map(allocation => {
      const source = (state.xuong1BoRecords || []).find(r => r.id === allocation.sourceId);
      if (!source) return '';
      const available = x1LocThanhPotentialOfBo(source, editId);
      const ticketQty = Math.max(0, Number(source.qtyOk) || 0);
      const supplier = x1SrcSupplierOf(source) || '—';
      const materialType = x1SrcTypeOf(source) || 'Vầu/nứa';
      const progress = x1LocThanhLotProgressOf(source, editId);
      const progressText = progress.nominalKg == null
        ? 'Danh định Sấy Sinh: chưa có dữ liệu'
        : 'Danh định Sấy Sinh ' + fmtKg(progress.nominalKg) + ' kg';
      const finishedText = 'Thành phẩm đo cộng dồn ' + fmtKg(progress.finishedKg) + ' kg';
      const mixedText = progress.mixedFinishedKg > 1e-9
        ? ' · Lượt gom hỗn hợp ' + fmtKg(progress.mixedFinishedKg) + ' kg (chưa phân bổ)' : '';
      const closedText = progress.closed
        ? (progress.ratio != null ? 'Đã chốt · Tỷ lệ sau chốt ' + fmtRatio(progress.ratio) + '%' : x1LocThanhClosedNoRatioLabelOf(progress))
        : 'Chưa chốt · Tỷ lệ chưa tính';
      const srcTitle = materialType + ' · NCC ' + supplier + ' · ' + (source.date ? formatDateDDMMYY(source.date) : '') + ' · Phiếu Bổ ' + fmtKg(ticketQty) + ' kg · ' + progressText + ' · ' + finishedText + mixedText + ' · ' + closedText;
      const done = allocation.doneIntent == null
        ? x1LocThanhLotDoneOf(source) : !!allocation.doneIntent;
      const countLabel = available > 1e-9 ? `Còn ${fmtKg(available)} kg` : '0 kg';
      return `<div class="x1-lt-source-row" data-x1-lt-source-row="${escapeHTML(source.id)}"
        data-x1-lt-available="${escapeHTML(String(available))}">
        <strong class="x1-lt-src-name" title="${escapeHTML(srcTitle)}">${escapeHTML(x1TraceLotCodeOf(source) || source.lotCode || 'Lô Bổ')}</strong>
        <span class="x1-lt-source-count">${escapeHTML(countLabel)}</span>
        <label class="x1-lt-source-done" title="Đánh dấu lô này đã lọc/bó xong; bỏ tích để mở lại riêng lô này.">
          <input type="checkbox" data-x1-lt-source-done value="${escapeHTML(source.id)}" data-perm="x1"
            aria-label="Hết lô ${escapeHTML(source.lotCode || '')}" ${done ? 'checked' : ''}>
          <span>Hết</span>
        </label>
        <button type="button" class="x1-lt-source-remove" data-x1-lt-source-remove="${escapeHTML(source.id)}"
          aria-label="Bỏ lô ${escapeHTML(source.lotCode || '')}" title="Bỏ lô">×</button>
      </div>`;
    }).join('');
    initLucide();
    x1LtSyncDoneUi();
  }
  function x1LtRenderSourceSummary() {
    const summary = document.getElementById('x1-lt-source-summary');
    if (!summary) return;
    const sources = ltSelectedLots.map(item =>
      (state.xuong1BoRecords || []).find(record => record.id === item.sourceId)
        ? item : null).filter(Boolean);
    if (!sources.length) {
      summary.textContent = 'Chọn một hoặc nhiều lô Bổ';
      summary.removeAttribute('title');
      return;
    }
    const doneCount = sources.reduce((count, allocation) => {
      const done = allocation.doneIntent == null
        ? x1LocThanhLotDoneOf((state.xuong1BoRecords || []).find(record => record.id === allocation.sourceId))
        : !!allocation.doneIntent;
      return count + (done ? 1 : 0);
    }, 0);
    summary.textContent = `Đã chọn ${sources.length} lô · ${doneCount} lô hết`;
    summary.setAttribute('title', sources.map(allocation => {
      const source = (state.xuong1BoRecords || []).find(record => record.id === allocation.sourceId);
      return source ? (x1TraceLotCodeOf(source) || source.lotCode || 'Lô Bổ') : '';
    }).filter(Boolean).join('\n'));
  }
  function x1LtSyncDoneUi() {
    const row = document.querySelector('.x1-lt-done-row');
    const checkbox = document.getElementById('x1-loc-thanh-done');
    const hint = document.getElementById('x1-loc-thanh-done-hint');
    if (checkbox) {
      checkbox.checked = false;
      checkbox.indeterminate = false;
      checkbox.disabled = true;
    }
    if (hint) hint.textContent = 'Đóng/mở từng lô bằng checkbox “Đã xong” ở dòng lô tương ứng.';
    if (row) row.classList.remove('is-done');
  }
  function x1LtMarkDoneIntent() {
    x1LtSyncDoneUi();
  }
  function x1LtRenderSourceOptions(sources, editId) {
    const box = document.getElementById('x1-loc-thanh-source-options');
    if (!box) return;
    x1LtRenderSourceSummary();
    const spec = x1ChainSpecByKey('locThanh');
    if (!spec || !sources.length) {
      box.innerHTML = `<div class="x1-lt-source-empty">${escapeHTML(spec && spec.srcEmptyNote || 'Chưa có lô Bổ chờ lọc.')}</div>`;
      return;
    }
    box.innerHTML = sources.map(source => {
      const sourceId = escapeHTML(source.id);
      const lotCode = x1TraceLotCodeOf(source) || source.lotCode || 'Lô Bổ';
      const supplier = x1SrcSupplierOf(source) || '—';
      const materialType = x1SrcTypeOf(source) || 'Vầu/nứa';
      const initialInput = x1BoSaySinhInputOf(source);
      const initialInputLabel = initialInput == null ? 'chưa có dữ liệu' : `${fmtKg(initialInput)} kg`;
      const progress = x1LocThanhLotProgressOf(source, editId);
      const progressLabel = progress.closed
        ? (progress.ratio == null ? x1LocThanhClosedNoRatioLabelOf(progress) : `Đã chốt · Tỷ lệ sau chốt ${fmtRatio(progress.ratio)}%`)
        : 'Chưa chốt — tỷ lệ chưa tính';
      const selected = ltSelectedLots.some(item => item.sourceId === source.id);
      return `<label class="x1-lt-source-option">
        <input type="checkbox" data-x1-lt-select-source value="${sourceId}" data-perm="x1" ${selected ? 'checked' : ''}>
        <span class="x1-lt-source-option-details">
          <span class="x1-lt-source-option-title"><strong>${escapeHTML(lotCode)}</strong> · Ngày Bổ ${escapeHTML(source.date ? formatDateDDMMYY(source.date) : '—')}</span>
          <span class="x1-lt-source-option-meta">${escapeHTML(materialType)} · NCC ${escapeHTML(supplier)}</span>
          <span class="x1-lt-source-option-stock">Danh định Sấy Sinh ${initialInputLabel} | Thành phẩm cộng dồn ${fmtKg(progress.finishedKg)} kg${progress.mixedFinishedKg > 1e-9 ? ` · Gom hỗn hợp ${fmtKg(progress.mixedFinishedKg)} kg chưa phân bổ` : ''} | ${progressLabel}</span>
        </span>
      </label>`;
    }).join('');
  }
  function x1LtAddSource(sourceId) {
    x1LtPreserveSourceAllocationsFromDom();
    if (!requireEditPermission()) return false;
    const sel = document.getElementById('x1-loc-thanh-src');
    const selectedId = sourceId || (sel ? sel.value : '');
    const source = (state.xuong1BoRecords || []).find(r => r.id === selectedId);
    if (!source) { showToast('Chọn một lô Bổ hợp lệ!', 'error'); return false; }
    if (ltSelectedLots.some(item => item.sourceId === source.id)) {
      showToast('Lô này đã có trong lượt lọc!', 'error'); return false;
    }
    ltSelectedLots.push({
      sourceId: source.id, qtyDryAvailable: null, dryAdjustment: null,
      qtyIn: 0, doneIntent: null, dryAdjustmentReason: '', legacy: false
    });
    if (sel) sel.value = source.id;
    const dateEl = document.getElementById('x1-loc-thanh-date');
    if (dateEl && !dateEl.value) {
      const batchDate = x1LtBatchDate(source.date);
      if (batchDate) dateEl.value = batchDate;
    }
    x1LtRenderSourceRows();
    x1LtRefreshDimensions();
    x1ChainCalc(x1ChainSpecByKey('locThanh'));
    x1LtSyncDoneUi();
    return true;
  }
  function x1LtRemoveSource(sourceId) {
    x1LtPreserveSourceAllocationsFromDom();
    if (!requireEditPermission()) return false;
    const source = (state.xuong1BoRecords || []).find(r => r.id === sourceId);
    if (source && x1LocThanhModeOf() === 'loc-thanh') {
      const current = x1LtMatrixRead();
      const otherWidths = new Set(ltSelectedLots
        .filter(item => item.sourceId !== sourceId)
        .flatMap(item => {
          const bo = (state.xuong1BoRecords || []).find(r => r.id === item.sourceId);
          return x1BoWidthsOfRec(bo);
        }));
      const removedWidthHasOutput = current && current.unit === 'kg' &&
        current.rows.some(row => !otherWidths.has(row.width) &&
          x1BoWidthsOfRec(source).includes(row.width) && row.total > 0);
      if (removedWidthHasOutput) {
        showToast('Hãy xóa khối lượng ma trận của bản rộng riêng lô này trước khi bỏ lô.', 'error');
        return false;
      }
    }
    ltSelectedLots = ltSelectedLots.filter(item => item.sourceId !== sourceId);
    const sel = document.getElementById('x1-loc-thanh-src');
    if (sel) sel.value = ltSelectedLots[0] ? ltSelectedLots[0].sourceId : '';
    x1LtRenderSourceRows();
    x1LtRefreshDimensions();
    x1ChainCalc(x1ChainSpecByKey('locThanh'));
    x1LtSyncDoneUi();
    return true;
  }
  function x1LtPreserveSourceAllocationsFromDom() {
    const allocations = x1LtReadSourceAllocations();
    allocations.forEach(allocation => {
      const current = ltSelectedLots.find(item => item.sourceId === allocation.sourceId);
      if (!current) return;
      current.qtyIn = 0;
      current.doneIntent = allocation.done;
      current.qtyDryAvailable = allocation.qtyDryAvailable;
      current.dryAdjustment = allocation.dryAdjustment;
      current.dryAdjustmentReason = allocation.dryAdjustmentReason || '';
      current.legacy = !!allocation.legacy;
    });
  }
  function x1LtSetSourceDone(sourceId, done) {
    if (!requireEditPermission()) return false;
    const current = ltSelectedLots.find(item => item.sourceId === sourceId);
    if (!current) return false;
    current.doneIntent = !!done;
    x1LtRenderSourceSummary();
    return true;
  }
  function x1LtReadSourceAllocations() {
    const box = document.getElementById('x1-loc-thanh-source-rows');
    if (!box || typeof box.querySelectorAll !== 'function') return [];
    return Array.prototype.map.call(box.querySelectorAll('[data-x1-lt-source-row]') || [], row => {
      const read = selector => row.querySelector(selector);
      const sourceId = row.getAttribute('data-x1-lt-source-row') || '';
      const current = ltSelectedLots.find(item => item.sourceId === sourceId);
      const source = (state.xuong1BoRecords || []).find(item => item.id === sourceId);
      const doneInput = read('[data-x1-lt-source-done]');
      const done = doneInput ? !!doneInput.checked
        : current && current.doneIntent != null ? !!current.doneIntent
          : x1LocThanhLotDoneOf(source);
      return {
        sourceId,
        qtyDryAvailable: current ? current.qtyDryAvailable : null,
        dryAdjustment: current ? current.dryAdjustment : null,
        qtyIn: 0,
        done,
        dryAdjustmentReason: current ? current.dryAdjustmentReason || '' : '',
        legacy: !!(current && current.legacy)
      };
    });
  }
  function x1LtUpdateInputTotal() {
    const allocations = x1LtReadSourceAllocations();
    let qtyIn = 0;
    const mode = x1LocThanhModeOf();
    if (ltMatrixUi) {
      const matrix = x1LtMatrixRead();
      if (matrix && Number.isFinite(matrix.total)) qtyIn = Math.max(0, matrix.total);
      else if (mode === 'bo-xo' && state.x1LocThanhEditId) {
        const existing = (state.xuong1LocThanhRecords || [])
          .find(record => record.id === state.x1LocThanhEditId);
        if (existing && (!Array.isArray(existing.matrixRows) || !existing.matrixRows.length)) {
          qtyIn = Math.max(0,
            parseX1MatrixValue((document.getElementById('x1-loc-thanh-ok') || {}).value) +
            parseX1MatrixValue((document.getElementById('x1-loc-thanh-loai') || {}).value));
        }
      }
    } else if (mode === 'loc-thanh') {
      qtyIn = x1LocThanhReadLengthRows().reduce((sum, row) => sum + (Number(row.kg) || 0), 0);
    } else {
      const ok = parseX1MatrixValue((document.getElementById('x1-loc-thanh-ok') || {}).value);
      const loai = parseX1MatrixValue((document.getElementById('x1-loc-thanh-loai') || {}).value);
      qtyIn = Math.max(0, ok + loai);
    }
    const input = document.getElementById('x1-loc-thanh-in');
    if (input) input.value = qtyIn > 0 ? String(qtyIn) : '';
    return { allocations, qtyIn };
  }
  function x1LtLengthCatalogRender() {
    const panel = document.getElementById('x1-lt-length-catalog');
    if (!panel) return;
    const selected = new Set(x1LocThanhLengthsForForm());
    const defaults = new Set(X1_LT_LENGTH_DEFAULTS);
    const custom = x1BoLengthAll().filter(length => !defaults.has(length));
    panel.innerHTML = `<div class="x1-lt-catalog-head"><strong>11 kích thước chuẩn luôn dùng</strong><span>${X1_LT_LENGTH_DEFAULTS.join(' · ')} mm</span></div>
      ${custom.length ? `<div class="x1-lt-catalog-custom"><strong>Kích thước bổ sung dùng chung</strong>${custom.map(length =>
        `<label><input type="checkbox" data-x1-lt-length="${length}" ${selected.has(length) ? 'checked' : ''}><span>${length} mm</span></label>`).join('')}</div>` : ''}
      <div class="x1-lt-catalog-add">
        <input type="number" id="x1-lt-length-new" min="10" max="200" step="1" placeholder="Kích thước mới (10–200 mm)">
        <button type="button" class="btn btn-sm btn-outline" id="x1-lt-length-add-btn" data-perm="x1"><i data-lucide="plus"></i> Thêm dùng chung</button>
      </div>`;
    initLucide();
  }
  function x1LtLengthCatalogToggle() {
    const panel = document.getElementById('x1-lt-length-catalog');
    const button = document.getElementById('btn-x1-lt-length-catalog');
    if (!panel) return;
    const open = panel.hidden;
    if (open) x1LtLengthCatalogRender();
    panel.hidden = !open;
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function x1LtLengthToggle(value, checked) {
    if (!requireEditPermission()) return;
    if (ltMatrixLegacyUi) {
      showToast('Ma trận số lượng cũ không có kích thước dài để cập nhật; hãy tạo lượt Lọc Thanh mới để dùng danh mục này.', 'error');
      x1LtLengthCatalogRender();
      return;
    }
    const length = Math.round(Number(value));
    if (!Number.isFinite(length) || length <= 0) return;
    const current = new Set(x1LocThanhLengthsForForm());
    const matrix = x1LtMatrixRead();
    const hasOutput = matrix && matrix.unit === 'kg' &&
      matrix.rows.some(row => row.len === length && row.total > 0);
    if (!checked && hasOutput) {
      showToast('Hãy xóa khối lượng của kích thước này khỏi ma trận trước khi bỏ chọn.', 'error');
      x1LtLengthCatalogRender();
      return;
    }
    if (checked) current.add(length); else current.delete(length);
    ltLengthSnapshot = [...current].sort((a, b) => a - b);
    x1LtLengthCatalogRender();
    x1LtRefreshDimensions();
    x1ChainCalc(x1ChainSpecByKey('locThanh'));
  }
  function x1LtLengthAdd() {
    if (!requireEditPermission()) return;
    const input = document.getElementById('x1-lt-length-new');
    const length = Math.round(Number(input && input.value));
    if (!Number.isFinite(length) || length < 10 || length > 200) {
      showToast('Chiều dài mới phải là số nguyên từ 10 đến 200 mm!', 'error');
      return;
    }
    if (!x1BoLengthAll().includes(length)) {
      state.x1BoLengthOptions = [...new Set([...(state.x1BoLengthOptions || []), length])].sort((a, b) => a - b);
      saveX1BoLengthOptions();
    }
    if (!ltMatrixLegacyUi) {
      ltLengthSnapshot = [...new Set([...x1LocThanhLengthsForForm(), length])].sort((a, b) => a - b);
    }
    if (input) input.value = '';
    x1LtLengthCatalogRender();
    x1LtRefreshDimensions();
    x1ChainCalc(x1ChainSpecByKey('locThanh'));
    showToast(`Đã thêm ${length} mm vào danh mục dùng chung và lượt hiện tại.`, 'success');
  }
  // ─── MA TRẬN LỌC THANH XƯỞNG 1 — bản rộng × chiều dài × phân loại Vầu ──
  // Phân loại RIÊNG của Xưởng 1 (theo bảng Excel của xưởng),
  // KHÁC với NAN_CLASSES của Xưởng 2 (Luồng: A/A1/B/Loại hẳn) — TUYỆT ĐỐI đừng dùng nhầm.
  // Cột "Loại" tính riêng; các giá trị của ma trận mới đều là kg.
  // Nhãn phân loại TRUNG TÍNH (bỏ tiền tố "Vầu") — cùng bộ dùng cho CẢ Vầu lẫn Nứa; dữ liệu vẫn key theo id nên đổi nhãn không mất số.
  // 13/11/2026 — MA TRẬN LỌC THANH XƯỞNG 1: chỉ còn 6 phân loại (yêu cầu xưởng).
  // Cột 6mm / 13mm CŨ được chuyển khi đọc dữ liệu cũ: 6mm → A; 13mm → 60% A + 40% A1
  // (x1LtNormClassValues — A làm tròn, A1 lấy phần còn lại nên TỔNG khớp đúng số cũ).
  // "B non tóp" đổi nhãn thành "B" (giữ nguyên id + dữ liệu cũ). Nhãn TRUNG TÍNH dùng chung cả Vầu lẫn Nứa.
  const X1_LT_CLASSES = [
    { id: 'A',     label: 'A',           short: 'A' },
    { id: 'A1',    label: 'A1',          short: 'A1' },
    { id: 'nonbt', label: 'Non bánh tẻ', short: 'Bánh tẻ' },
    { id: 'bau',   label: 'Cắt đầu',     short: 'Cắt đầu' },
    { id: 'bnont', label: 'B',           short: 'B' },
    { id: 'loai',  label: 'Loại',        short: 'Loại' }
  ];
  const X1_BO_XO_CLASSES = [
    { id: 'bo',   label: 'KL Bó',   short: 'KL Bó' },
    { id: 'loai', label: 'KL Loại', short: 'KL Loại' }
  ];
  // BẢN RỘNG chọn TẠI MA TRẬN (mỗi dòng kích thước 1 ô chọn) — KHÔNG còn ở thẻ Bổ
  const X1_LT_WIDTH_DEFAULTS = [6, 11, 13, 15, 21];
  // ── Bộ đọc biểu thức an toàn cho ô ma trận Lọc Thanh/Bó Xô ──
  // Không gọi evaluator động: dùng recursive-descent parser
  // (số → dấu ngoặc → nhân/chia → cộng/trừ), hỗ trợ dấu thập phân . và ,.
  function parseArithmeticExpression(input) {
    if (typeof input === 'number') return Number.isFinite(input) ? input : null;
    if (typeof input !== 'string') return null;
    const text = input.trim();
    if (!text) return null;
    let pos = 0;
    const length = text.length;
    const invalid = () => { throw new Error('Invalid arithmetic expression'); };
    const skipWhitespace = () => {
      while (pos < length && /\s/.test(text[pos])) pos++;
    };
    const isDigit = char => char != null && char >= '0' && char <= '9';
    const parseNumber = () => {
      skipWhitespace();
      if (pos >= length) invalid();
      const start = pos;
      let sawDigit = false;
      if (isDigit(text[pos])) {
        while (isDigit(text[pos])) { pos++; sawDigit = true; }
        if (text[pos] === '.' || text[pos] === ',') {
          pos++;
          const decimalStart = pos;
          while (isDigit(text[pos])) { pos++; sawDigit = true; }
          if (pos === decimalStart) invalid();
        }
      } else if (text[pos] === '.' || text[pos] === ',') {
        pos++;
        const decimalStart = pos;
        while (isDigit(text[pos])) { pos++; sawDigit = true; }
        if (pos === decimalStart) invalid();
      } else {
        invalid();
      }
      if (!sawDigit) invalid();
      const raw = text.slice(start, pos).replace(',', '.');
      const value = Number(raw);
      if (!Number.isFinite(value)) invalid();
      return value;
    };
    const parsePrimary = () => {
      skipWhitespace();
      if (text[pos] === '(') {
        pos++;
        const value = parseExpression();
        skipWhitespace();
        if (text[pos] !== ')') invalid();
        pos++;
        return value;
      }
      return parseNumber();
    };
    const parseUnary = () => {
      skipWhitespace();
      if (text[pos] === '-') {
        pos++;
        return -parseUnary();
      }
      if (text[pos] === '+') {
        pos++;
        return parseUnary();
      }
      return parsePrimary();
    };
    const parseTerm = () => {
      let value = parseUnary();
      while (true) {
        skipWhitespace();
        if (text[pos] !== '*' && text[pos] !== '/') break;
        const operator = text[pos++];
        const right = parseUnary();
        if (operator === '/') {
          if (right === 0) invalid();
          value /= right;
        } else {
          value *= right;
        }
        if (!Number.isFinite(value)) invalid();
      }
      return value;
    };
    function parseExpression() {
      let value = parseTerm();
      while (true) {
        skipWhitespace();
        if (text[pos] !== '+' && text[pos] !== '-') break;
        const operator = text[pos++];
        const right = parseTerm();
        value = operator === '+' ? value + right : value - right;
        if (!Number.isFinite(value)) invalid();
      }
      return value;
    }
    try {
      const value = parseExpression();
      skipWhitespace();
      if (pos !== length) return null;
      return Number.isFinite(value) ? value : null;
    } catch (_) {
      return null;
    }
  }
  function parseSafeArithmeticExpression(input) {
    return parseArithmeticExpression(input);
  }
  function parseX1ArithmeticExpression(input) {
    return parseArithmeticExpression(input);
  }
  function x1MatrixArithmeticValue(input) {
    const value = parseArithmeticExpression(input);
    return value == null ? 0 : Math.max(0, value);
  }
  function parseX1MatrixValue(input) {
    return x1MatrixArithmeticValue(input);
  }
  function formatArithmeticExpressionResult(value) {
    if (!Number.isFinite(value)) return null;
    if (Object.is(value, -0)) value = 0;
    const rounded = Number(value.toPrecision(15));
    if (!Number.isFinite(rounded)) return null;
    if (Object.is(rounded, -0)) return '0';
    let text = String(rounded);
    if (/e/i.test(text)) {
      const [coefficient, exponentText] = text.toLowerCase().split('e');
      const exponent = Number(exponentText);
      const sign = coefficient.startsWith('-') ? '-' : '';
      const unsigned = coefficient.replace(/^\+/, '').replace(/^-/, '');
      const parts = unsigned.split('.');
      const digits = (parts[0] || '0') + (parts[1] || '');
      const decimalIndex = (parts[0] || '0').length + exponent;
      if (decimalIndex <= 0) {
        text = sign + '0.' + '0'.repeat(-decimalIndex) + digits;
      } else if (decimalIndex >= digits.length) {
        text = sign + digits + '0'.repeat(decimalIndex - digits.length);
      } else {
        text = sign + digits.slice(0, decimalIndex) + '.' + digits.slice(decimalIndex);
      }
      text = text.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
    }
    return text;
  }
  // Chỉ gọi ở change/blur/Enter/submit để thay biểu thức hợp lệ thành kết quả.
  // Chuỗi đơn thuần (số / số thập phân) được giữ nguyên để người dùng nhập tự nhiên.
  function applyArithmeticExpressionInput(input) {
    const isElement = input && typeof input === 'object' && 'value' in input;
    const text = isElement ? String(input.value == null ? '' : input.value) : String(input == null ? '' : input);
    const hasExpressionSyntax = /[+\-*\/()]/.test(text);
    if (!hasExpressionSyntax) return isElement ? input.value : text;
    const value = parseArithmeticExpression(text);
    if (value == null) return isElement ? input.value : text;
    const formatted = formatArithmeticExpressionResult(value);
    if (formatted == null) return isElement ? input.value : text;
    if (isElement) input.value = formatted;
    return isElement ? input.value : formatted;
  }
  function applyX1MatrixExpressionInput(input) {
    return applyArithmeticExpressionInput(input);
  }
  function finalizeX1LocThanhExpressionInputs() {
    const form = document.getElementById('x1-loc-thanh-form');
    if (form && typeof form.querySelectorAll === 'function') {
      const inputs = form.querySelectorAll('input[type="text"]');
      Array.prototype.forEach.call(inputs || [], input => applyX1MatrixExpressionInput(input));
    }
    ['x1-loc-thanh-ok', 'x1-loc-thanh-loai', 'x1-loc-thanh-in'].forEach(id => {
      const input = document.getElementById(id);
      if (input) applyX1MatrixExpressionInput(input);
    });
  }
  // Chuyển 1 bộ giá trị phân loại CŨ sang phân loại mới — idempotent (không còn d6/d13 thì nguyên vẹn)
  function x1LtNormClassValues(values) {
    const out = {};
    X1_LT_CLASSES.forEach(c => { out[c.id] = 0; });
    Object.keys(values || {}).forEach(key => {
      const raw = String(key || '').trim();
      const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[\s._-]+/g, ' ').trim();
      const qty = x1MatrixArithmeticValue(values[key]);
      if (norm === 'd6') return;
      if (norm === 'd13') return;
      if (norm === 'a') out.A += qty;
      else if (norm === 'a1') out.A1 += qty;
      else if (norm === 'nonbt' || norm === 'non banh te' || norm.includes('non bánh') || norm.includes('non banh') || norm.includes('banh te')) out.nonbt += qty;
      else if (norm === 'b' || norm === 'bnont' || norm === 'bau' || norm.includes('b non') || norm === 'cắt đầu' || norm === 'cat dau') {
        if (norm === 'bau' || norm.includes('cat dau') || norm === 'cắt đầu') out.bau += qty;
        else out.bnont += qty;
      } else if (norm === 'loai' || norm === 'loại' || norm.includes('loai')) out.loai += qty;
    });
    const d6 = x1MatrixArithmeticValue(values && values.d6);
    const d13 = x1MatrixArithmeticValue(values && values.d13);
    X1_LT_CLASSES.forEach(c => { out[c.id] = x1MatrixArithmeticValue(out[c.id]); });
    if (d6) out.A += d6;
    if (d13 > 0) {
      const a = Math.round(d13 * 0.6);
      out.A += a;
      out.A1 += d13 - a;
    }
    delete out.d6;
    delete out.d13;
    return out;
  }
  // Chuẩn hóa MỘT BỘ ma trận đã lưu (cả dạng kg lẫn dạng số lượng cũ)
  function x1LtNormMatrixRows(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map(row => {
      const values = row && (row.weights || row.counts);
      if (!values) return row;
      const norm = x1LtNormClassValues(values);
      return row.weights
        ? Object.assign({}, row, { weights: norm })
        : Object.assign({}, row, { counts: norm });
    });
  }
  // Cờ giao diện ma trận mới (kg) / ma trận cũ (số lượng) / dòng kg cũ — THUẦN PHIÊN
  let ltMatrixUi = false;
  let ltMatrixLegacyUi = false;
  // SỔ CHIP BẢN RỘNG đang BẬT (thuần phiên — khóa 'len|width'): bấm chip là BẬT
  // ngay cả khi chưa nhập số; vẽ lại (đồng bộ mây) KHÔNG mất dòng đang nhập.
  // Khi SỬA lượt đã lưu, sổ được nạp lại từ preset (renderX1LtMatrix).
  const ltWidthActive = new Set();
  const X1_LT_TICKET_CLASSES = [
    { id: 'A', label: 'A', short: 'A' },
    { id: 'A1', label: 'A1', short: 'A1' },
    { id: 'bnont', label: 'B', short: 'B' },
    { id: 'loai', label: 'Loại', short: 'Loại' },
    { id: 'bau', label: 'Cắt đầu', short: 'Cắt đầu' },
    { id: 'nonbt', label: 'Bánh tẻ', short: 'Bánh tẻ' }
  ];
  let ltEntryUi = false;
  let ltEntryTickets = [];
  let ltEntryActiveId = '';
  let ltEntryOwner = undefined;
  let ltEntryUnit = 'kg';
  let ltEntryRareVisible = false;
  let ltEntryTicketSequence = 0;
  // Ma trận cũ chỉ có chiều dài × số lượng; giữ đọc được để xem/sửa dữ liệu đã lưu.
  function x1LtCountsFromDom() {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box || typeof box.querySelectorAll !== 'function') return [];
    const inputs = box.querySelectorAll('input[data-x1-lt-c]');
    if (!inputs || !inputs.length) return [];
    const map = new Map();
    Array.prototype.forEach.call(inputs, inp => {
      const gA = inp.getAttribute ? (k) => inp.getAttribute(k) : null;
      if (!gA) return;
      const len = Math.round(Number(gA('data-x1-lt-len')));
      const cls = gA('data-x1-lt-c');
      const v = parseX1MatrixValue(inp.value);
      if (!Number.isFinite(len) || len <= 0 || !X1_LT_CLASSES.some(c => c.id === cls) || v <= 0) return;
      if (!map.has(len)) map.set(len, {});
      map.get(len)[cls] = (map.get(len)[cls] || 0) + v;
    });
    return [...map.entries()].map(([len, counts]) => ({ len, counts }));
  }
  function x1LtWeightsFromDom() {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box || typeof box.querySelectorAll !== 'function') return [];
    const inputs = box.querySelectorAll('input[data-x1-lt-c]');
    if (!inputs || !inputs.length) return [];
    const mode = x1LocThanhModeOf();
    const classes = mode === 'bo-xo' ? X1_BO_XO_CLASSES : X1_LT_CLASSES;
    const map = new Map();
    Array.prototype.forEach.call(inputs, inp => {
      const get = inp.getAttribute ? key => inp.getAttribute(key) : null;
      if (!get) return;
      const width = x1BoWidthValue(get('data-x1-lt-width'));
      const len = Math.round(Number(get('data-x1-lt-len')));
      const cls = get('data-x1-lt-c');
      const value = parseX1MatrixValue(inp.value);
      if (width == null || !Number.isFinite(len) || len <= 0 ||
          !classes.some(c => c.id === cls) || value <= 0) return;
      const key = `${width}|${len}`;
      if (!map.has(key)) map.set(key, { width, len, weights: {} });
      map.get(key).weights[cls] = (map.get(key).weights[cls] || 0) + value;
    });
    return [...map.values()];
  }
  // Gộp ma trận đang nhập; dữ liệu cũ trả về unit=count, ma trận mới trả về unit=kg.
  function x1LtMatrixRead() {
    if (ltEntryUi) {
      const result = x1LtTicketMatrixRead();
      x1LtTicketRenderPreview();
      return result;
    }
    const rows = ltMatrixLegacyUi ? x1LtCountsFromDom() : x1LtWeightsFromDom();
    if (!rows.length) return null;
    const boXo = x1LocThanhModeOf() === 'bo-xo';
    const classes = boXo ? X1_BO_XO_CLASSES : X1_LT_CLASSES;
    let ok = 0, loai = 0;
    rows.forEach(r => {
      classes.forEach(c => {
        const values = ltMatrixLegacyUi ? r.counts : r.weights;
        const v = parseX1MatrixValue(values[c.id]);
        if (c.id === 'loai') loai += v;
        else if (boXo && c.id === 'bo') ok += v;
        else if (!boXo) ok += v;
      });
    });
    return {
      unit: ltMatrixLegacyUi ? 'count' : 'kg',
      rows: rows.map(r => {
        const values = ltMatrixLegacyUi ? r.counts : r.weights;
        const total = X1_LT_CLASSES.reduce((sum, c) =>
          sum + parseX1MatrixValue(values[c.id]), 0);
        return ltMatrixLegacyUi
          ? { len: r.len, counts: values, total }
          : { width: r.width, len: r.len, weights: values, total };
      }),
      ok, loai, total: ok + loai
    };
  }
  function x1LtTicketClasses(mode) {
    return mode === 'bo-xo' ? X1_BO_XO_CLASSES : X1_LT_TICKET_CLASSES;
  }
  function x1LtTicketId() {
    ltEntryTicketSequence += 1;
    return `x1lt-${Date.now()}-${ltEntryTicketSequence}`;
  }
  function x1LtTicketCreate(length = 0) {
    const len = Math.round(Number(length) || 0);
    return {
      id: x1LtTicketId(),
      length: len > 0 ? len : 0,
      lengths: len > 0 ? [len] : [],
      widths: [],
      rows: [],
      unit: ltEntryUnit
    };
  }
  function x1LtTicketNormalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const unit = raw.unit === 'count' ? 'count' : 'kg';
    const lengths = [];
    (Array.isArray(raw.lengths) ? raw.lengths : []).forEach(value => {
      const len = Math.round(Number(value) || 0);
      if (len > 0 && !lengths.includes(len)) lengths.push(len);
    });
    const primary = Math.round(Number(raw.length || raw.activeLength) || 0);
    if (primary > 0 && !lengths.includes(primary)) lengths.unshift(primary);
    const ticket = {
      id: String(raw.id || x1LtTicketId()),
      length: primary > 0 ? primary : (lengths[0] || 0),
      lengths,
      widths: [],
      rows: [],
      unit
    };
    const widths = Array.isArray(raw.widths) ? raw.widths : [];
    widths.forEach(item => {
      const len = Math.round(Number(item && typeof item === 'object' ? item.len : ticket.length) || ticket.length);
      const width = x1BoWidthValue(item && typeof item === 'object' ? item.width : item);
      if (len > 0 && width != null && !ticket.widths.some(w => w.len === len && w.width === width)) {
        ticket.widths.push({ len, width });
      }
      if (len > 0 && !ticket.lengths.includes(len)) ticket.lengths.push(len);
    });
    (Array.isArray(raw.rows) ? raw.rows : []).forEach(row => {
      if (!row || typeof row !== 'object') return;
      const len = Math.round(Number(row.len) || 0);
      const width = row.width == null || row.width === '' ? null : x1BoWidthValue(row.width);
      const classId = String(row.classId || row.cls || row.kind || '');
      const value = x1MatrixArithmeticValue(row.value ?? row.kg ?? row.qty ?? row.weight);
      if (len <= 0 || !X1_LT_CLASSES.concat(X1_BO_XO_CLASSES).some(c => c.id === classId) || value <= 0) return;
      ticket.rows.push({ len, width, classId, value });
      if (width != null && !ticket.widths.some(w => w.len === len && w.width === width)) {
        ticket.widths.push({ len, width });
      }
      if (!ticket.lengths.includes(len)) ticket.lengths.push(len);
    });
    ticket.lengths.sort((a, b) => a - b);
    if (!ticket.lengths.includes(ticket.length) && ticket.lengths.length) ticket.length = ticket.lengths[0];
    return ticket;
  }
  function x1LtTicketsFromLegacyRecord(record) {
    const ticket = x1LtTicketCreate(0);
    if (record && Array.isArray(record.matrixRows)) {
      record.matrixRows.forEach(row => {
        if (!row || typeof row !== 'object') return;
        const len = Math.round(Number(row.len) || 0);
        const width = row.width == null || row.width === '' ? null : x1BoWidthValue(row.width);
        if (len <= 0) return;
        const isCount = !!(row.counts && typeof row.counts === 'object');
        const values = row.weights && typeof row.weights === 'object' ? row.weights : row.counts;
        if (!values || typeof values !== 'object') return;
        const normalized = isCount ? x1LtNormClassValues(values) : values;
        if (isCount && Object.prototype.hasOwnProperty.call(values, 'bo')) normalized.bo = values.bo;
        Object.keys(normalized).forEach(classId => {
          const value = x1MatrixArithmeticValue(normalized[classId]);
          if (!X1_LT_CLASSES.concat(X1_BO_XO_CLASSES).some(c => c.id === classId) || value <= 0) return;
          ticket.rows.push({ len, width, classId, value });
          if (width != null && !ticket.widths.some(w => w.len === len && w.width === width)) {
            ticket.widths.push({ len, width });
          }
          if (isCount) ticket.unit = 'count';
        });
      });
    }
    if (!ticket.rows.length && record && Array.isArray(record.lengthRows)) {
      record.lengthRows.forEach(row => {
        const len = Math.round(Number(row && row.len) || 0);
        const value = x1MatrixArithmeticValue(row && row.kg);
        if (len > 0 && value > 0) ticket.rows.push({
          len, width: null, classId: record.mode === 'bo-xo' ? 'bo' : 'A', value
        });
      });
    }
    ticket.lengths = [...new Set([
      ...ticket.rows.map(row => Math.round(Number(row.len) || 0)).filter(len => len > 0),
      ...ticket.widths.map(item => Math.round(Number(item.len) || 0)).filter(len => len > 0)
    ])].sort((a, b) => a - b);
    ticket.length = ticket.lengths[0] || 0;
    if (ticket.unit === 'count') ltEntryUnit = 'count';
    return ticket;
  }
  function x1LtTicketEnsure(record) {
    const owner = record && record.id ? String(record.id) : null;
    if (ltEntryOwner === owner && ltEntryTickets.length) return;
    ltEntryOwner = owner;
    ltEntryTickets = [];
    ltEntryUnit = 'kg';
    const saved = record && Array.isArray(record.entryTickets)
      ? record.entryTickets.map(x1LtTicketNormalize).filter(Boolean) : [];
    if (saved.length) {
      ltEntryTickets = saved;
      ltEntryUnit = saved.some(ticket => ticket.unit === 'count') ? 'count' : 'kg';
    } else if (record) {
      const legacy = x1LtTicketsFromLegacyRecord(record);
      if (legacy.rows.length) {
        ltEntryTickets = [legacy];
        ltEntryUnit = legacy.unit;
      }
    }
    if (!ltEntryTickets.length) ltEntryTickets = [x1LtTicketCreate(0)];
    ltEntryActiveId = ltEntryTickets[0].id;
    const savedLength = ltEntryTickets[0].length;
    ltEntryTickets[0].length = savedLength > 0 ? savedLength : 0;
    if (!Array.isArray(ltEntryTickets[0].lengths)) ltEntryTickets[0].lengths = [];
    if (ltEntryTickets[0].length > 0 && !ltEntryTickets[0].lengths.includes(ltEntryTickets[0].length)) {
      ltEntryTickets[0].lengths.push(ltEntryTickets[0].length);
      ltEntryTickets[0].lengths.sort((a, b) => a - b);
    }
  }
  function x1LtTicketActive() {
    return ltEntryTickets.find(ticket => ticket.id === ltEntryActiveId) || ltEntryTickets[0] || null;
  }
  function x1LtTicketSelectedLengths(ticket) {
    if (!ticket) return [];
    if (!Array.isArray(ticket.lengths)) ticket.lengths = [];
    ticket.lengths = [...new Set(ticket.lengths
      .map(value => Math.round(Number(value) || 0))
      .filter(value => value > 0))].sort((a, b) => a - b);
    const primary = Math.round(Number(ticket.length) || 0);
    if (primary > 0 && !ticket.lengths.includes(primary)) ticket.lengths.unshift(primary);
    ticket.lengths.sort((a, b) => a - b);
    if (!ticket.lengths.includes(primary) && ticket.lengths.length) ticket.length = ticket.lengths[0];
    if (ticket.lengths.length && !ticket.lengths.includes(ticket.length)) ticket.length = ticket.lengths[0];
    if (!ticket.lengths.length) ticket.length = 0;
    return ticket.lengths;
  }
  function x1LtTicketSyncActiveFromDom() {
    if (!ltEntryUi) return;
    const ticket = x1LtTicketActive();
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!ticket || !box || typeof box.querySelectorAll !== 'function') return;
    const selectedLengths = x1LtTicketSelectedLengths(ticket);
    const inputs = box.querySelectorAll('input[data-x1-lt-c]') || [];
    const domCells = new Map();
    const hiddenRareClasses = new Set();
    const domLengths = new Set();
    Array.prototype.forEach.call(inputs, input => {
      if (!input || typeof input.getAttribute !== 'function') return;
      const len = Math.round(Number(input.getAttribute('data-x1-lt-len')) || 0);
      const widthValue = input.getAttribute('data-x1-lt-width');
      const width = widthValue == null || widthValue === '' ? null : x1BoWidthValue(widthValue);
      const classId = String(input.getAttribute('data-x1-lt-c') || '');
      if (len <= 0 || (widthValue != null && widthValue !== '' && width == null) ||
          !X1_LT_CLASSES.concat(X1_BO_XO_CLASSES).some(c => c.id === classId)) return;
      domLengths.add(len);
      if ((classId === 'bau' || classId === 'nonbt') &&
          typeof input.closest === 'function' && input.closest('[hidden]')) {
        hiddenRareClasses.add(classId);
        return;
      }
      const key = `${len}|${width == null ? '' : width}|${classId}`;
      domCells.set(key, { len, width, classId, value: x1MatrixArithmeticValue(input.value) });
    });
    const rows = Array.isArray(ticket.rows) ? ticket.rows : [];
    const nextRows = rows.filter(row => {
      if (!row) return true;
      const len = Math.round(Number(row.len) || 0);
      if (!domLengths.has(len)) return true;
      const classId = String(row.classId || row.cls || row.kind || '');
      return (classId === 'bau' || classId === 'nonbt') && hiddenRareClasses.has(classId);
    });
    domCells.forEach(cell => {
      if (cell.value > 0) nextRows.push(cell);
    });
    ticket.rows = nextRows;
    x1LtTicketSelectedLengths(ticket);
  }
  function x1LtTicketAggregateRows(tickets, mode, unit) {
    const classes = x1LtTicketClasses(mode);
    const byKey = new Map();
    (Array.isArray(tickets) ? tickets : []).forEach(ticket => {
      (ticket && Array.isArray(ticket.rows) ? ticket.rows : []).forEach(row => {
        if (!row) return;
        const len = Math.round(Number(row.len) || 0);
        const width = row.width == null || row.width === '' ? null : x1BoWidthValue(row.width);
        const classId = String(row.classId || row.cls || row.kind || '');
        const value = x1MatrixArithmeticValue(row.value ?? row.kg ?? row.qty);
        if (len <= 0 || value <= 0 || !classes.some(c => c.id === classId)) return;
        const key = `${len}|${width == null ? 'legacy' : width}`;
        if (!byKey.has(key)) {
          const values = {};
          classes.forEach(c => { values[c.id] = 0; });
          byKey.set(key, { len, width, values });
        }
        const values = byKey.get(key).values;
        values[classId] = x1MatrixArithmeticValue(values[classId]) + value;
      });
    });
    const rows = [...byKey.values()].sort((a, b) =>
      a.len - b.len || (a.width == null ? -1 : b.width == null ? 1 : a.width - b.width))
      .map(row => {
        const total = classes.reduce((sum, cls) => sum + x1MatrixArithmeticValue(row.values[cls.id]), 0);
        return unit === 'count'
          ? { len: row.len, width: row.width, counts: row.values, total }
          : { len: row.len, width: row.width, weights: row.values, total };
      });
    let ok = 0, loai = 0;
    rows.forEach(row => {
      const values = row.weights || row.counts || {};
      classes.forEach(cls => {
        const value = x1MatrixArithmeticValue(values[cls.id]);
        if (cls.id === 'loai') loai += value;
        else if (mode === 'bo-xo' && cls.id === 'bo') ok += value;
        else if (mode !== 'bo-xo') ok += value;
      });
    });
    const total = ok + loai;
    return { unit: unit === 'count' ? 'count' : 'kg', rows, ok, loai, total };
  }
  function x1LtTicketMatrixRead() {
    x1LtTicketSyncActiveFromDom();
    const matrix = x1LtTicketAggregateRows(ltEntryTickets, x1LocThanhModeOf(), ltEntryUnit);
    return matrix.rows.length ? matrix : null;
  }
  function x1LtTicketExport() {
    x1LtTicketSyncActiveFromDom();
    return ltEntryTickets.map(ticket => ({
      id: ticket.id,
      length: ticket.length || 0,
      lengths: x1LtTicketSelectedLengths(ticket),
      unit: ticket.unit === 'count' ? 'count' : 'kg',
      widths: (ticket.widths || []).map(width => ({ len: width.len, width: width.width })),
      rows: (ticket.rows || []).map(row => ({
        len: row.len, width: row.width, classId: row.classId, value: row.value
      }))
    }));
  }
  function x1LtTicketRenderPreview() {
    const preview = document.getElementById('x1-loc-thanh-matrix-preview');
    if (!preview) return;
    const mode = x1LocThanhModeOf();
    const classes = x1LtTicketClasses(mode);
    const matrix = x1LtTicketAggregateRows(ltEntryTickets, mode, ltEntryUnit);
    if (!matrix.rows.length) {
      preview.innerHTML = '<div class="x1-lt-ticket-empty">Chưa có số liệu. Chọn chiều dài, bản rộng và nhập khối lượng.</div>';
      return;
    }
    const head = `<tr><th>Chiều dài</th><th>Bản rộng</th>${classes.map(cls =>
      `<th>${escapeHTML(cls.short)}</th>`).join('')}<th>Tổng</th></tr>`;
    const body = matrix.rows.map(row => {
      const values = row.weights || row.counts || {};
      const cells = classes.map(cls =>
        `<td data-label="${escapeHTML(cls.short)}">${x1MatrixArithmeticValue(values[cls.id]) || ''}</td>`).join('');
      return `<tr><th>${row.len} mm</th><td>${row.width == null ? '—' : `${row.width} ly`}</td>${cells}<td class="x1-lt-total">${row.total || ''}</td></tr>`;
    }).join('');
    preview.innerHTML = `<p class="x1-lt-preview-note">Tổng hợp ${ltEntryTickets.length} phiếu · các tổ hợp trùng được cộng dồn.</p>
      <div class="x1-lt-matrix-wrap"><table class="x1-lt-matrix x1-lt-ticket-preview"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  function x1LtTicketRenderWorkspace() {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box) return;
    x1LtTicketSyncActiveFromDom();
    const ticket = x1LtTicketActive();
    if (!ticket) return;
    ltEntryUi = true;
    ltMatrixUi = true;
    ltMatrixLegacyUi = false;
    const addRow = document.getElementById('x1-lt-add-row');
    if (addRow) { addRow.hidden = true; addRow.style.display = 'none'; }
    const choices = [...new Set([
      ...x1LocThanhLengthChoices(),
      ...ltEntryTickets.flatMap(item => (item.rows || []).map(row => row.len)),
      ticket.length,
      ...x1LtTicketSelectedLengths(ticket)
    ].map(value => Math.round(Number(value))).filter(value => value > 0))].sort((a, b) => a - b);
    if (!choices.length) choices.push(50);
    let selectedLengths = x1LtTicketSelectedLengths(ticket);
    const widths = [...new Set([...X1_LT_WIDTH_DEFAULTS,
      ...(ticket.widths || []).map(item => item.width),
      ...(ticket.rows || []).map(row => row.width)
    ].filter(width => width != null))].sort((a, b) => a - b);
    const mode = x1LocThanhModeOf();
    const classes = x1LtTicketClasses(mode);
    const tabs = ltEntryTickets.map((item, index) => {
      const sum = (item.rows || []).reduce((value, row) => value + x1MatrixArithmeticValue(row.value), 0);
      return `<button type="button" class="x1-lt-ticket-tab${item.id === ticket.id ? ' is-active' : ''}"
        data-x1-lt-ticket="${escapeHTML(item.id)}" aria-pressed="${item.id === ticket.id ? 'true' : 'false'}">Phiếu ${index + 1}${sum > 0 ? ` · ${fmtKg(sum)}` : ''}</button>`;
    }).join('');
    const lengthChips = choices.map(length =>
      `<button type="button" class="x1-lt-lchip${selectedLengths.includes(length) ? ' is-on' : ''}"
        data-x1-lt-ticket-length-chip="${length}" aria-pressed="${selectedLengths.includes(length) ? 'true' : 'false'}"
        title="Bật/tắt chiều dài ${length} mm trong phiếu này">${length}</button>`).join('');
    const widthChips = widths.map(width => {
      const activeForAll = selectedLengths.length > 0 && selectedLengths.every(length =>
        (ticket.widths || []).some(item => item.len === length && item.width === width) ||
        (ticket.rows || []).some(row => row.len === length && row.width === width && row.value > 0));
      return `<button type="button" class="x1-lt-wchip${activeForAll ? ' is-on' : ''}"
        data-x1-lt-ticket-width="${width}" aria-pressed="${activeForAll ? 'true' : 'false'}"
        title="Áp dụng bản rộng ${width} ly cho tất cả chiều dài đã chọn">${width}</button>`;
    }).join('');
    const valuesFor = (length, width, cls) => {
      const row = (ticket.rows || []).find(item => item.len === length && item.width === width && item.classId === cls);
      return row && row.value ? String(row.value) : '';
    };
    const inputCard = (length, width, title) => `<section class="x1-lt-ticket-width-card">
      <strong>${title}</strong><div class="x1-lt-ticket-class-grid">${classes.map(cls => {
        const rare = cls.id === 'bau' || cls.id === 'nonbt';
        return `<label class="x1-lt-ticket-class${rare ? ' is-rare' : ''}"${rare && !ltEntryRareVisible ? ' hidden' : ''}>
          <span>${escapeHTML(cls.label)}</span><input type="text" inputmode="${ltEntryUnit === 'count' ? 'numeric' : 'decimal'}"
            class="x1-lt-c" data-x1-lt-c="${escapeHTML(cls.id)}" data-x1-lt-width="${width == null ? '' : width}"
            data-x1-lt-len="${length}" value="${escapeHTML(valuesFor(length, width, cls.id))}"
            aria-label="${escapeHTML(cls.label)} · ${length} mm · ${title}">
        </label>`;
      }).join('')}</div></section>`;
    const lengthRows = selectedLengths.map(length => {
      const widthsAtLength = [...new Set([
        ...(ticket.widths || []).filter(item => item.len === length).map(item => item.width),
        ...(ticket.rows || []).filter(row => row.len === length && row.width != null).map(row => row.width)
      ])].sort((a, b) => a - b);
      const cards = widthsAtLength.map(width => inputCard(length, width, `${width} ly`)).join('');
      const legacyAtLength = (ticket.rows || []).some(row => row.len === length && row.width == null);
      const legacyCard = legacyAtLength ? inputCard(length, null, 'Bản rộng chưa ghi (dữ liệu cũ)') : '';
      return `<section class="x1-lt-ticket-length-row" data-x1-lt-ticket-length-row="${length}">
        <div class="x1-lt-ticket-length-head"><strong>${length} mm</strong><span>${widthsAtLength.length} bản rộng</span></div>
        <div class="x1-lt-ticket-length-cards">${cards || legacyCard || '<p class="x1-lt-ticket-empty">Chưa chọn bản rộng cho chiều dài này.</p>'}${cards && legacyCard ? legacyCard : ''}</div>
      </section>`;
    }).join('');
    const rareButton = mode === 'bo-xo' ? '' :
      `<button type="button" class="btn btn-sm btn-outline x1-lt-rare-toggle" data-x1-lt-ticket-rare aria-pressed="${ltEntryRareVisible ? 'true' : 'false'}" aria-label="Hiện hoặc ẩn Cắt đầu và Bánh tẻ">${ltEntryRareVisible ? 'Ẩn phân loại ít gặp' : 'Hiện Cắt đầu / Bánh tẻ'}</button>`;
    box.innerHTML = `<div class="x1-lt-ticket-toolbar"><div class="x1-lt-ticket-tabs" role="tablist" aria-label="Phiếu nhập">${tabs}</div>
      <div class="x1-lt-ticket-actions"><button type="button" class="btn btn-sm btn-outline" data-x1-lt-ticket-add>+ Thêm phiếu</button>
      <button type="button" class="btn btn-sm btn-outline" data-x1-lt-ticket-delete>Xóa phiếu</button></div></div>
      <div class="x1-lt-ticket-controls">
        <div class="x1-lt-ticket-length-control"><span class="x1-lt-ticket-control-label">Chiều dài (mm)</span><div class="x1-lt-length-chips">${lengthChips}</div></div>
        <div><span class="x1-lt-ticket-control-label">Bản rộng (ly)</span><div class="x1-lt-width-chips">${widthChips || '<span class="x1-lt-ticket-empty">Chọn chiều dài trước</span>'}</div></div>${rareButton}</div>
      <div class="x1-lt-ticket-inputs">${lengthRows || '<p class="x1-lt-ticket-empty">Chọn một hoặc nhiều chiều dài để nhập phân loại.</p>'}</div>`;
    x1LtTicketRenderPreview();
    initLucide();
  }
  function x1LtTicketSelectLength(value) {
    x1LtTicketSyncActiveFromDom();
    const ticket = x1LtTicketActive();
    const length = Math.round(Number(value));
    if (!ticket || !Number.isFinite(length) || length <= 0) return;
    ticket.length = length;
    if (!ticket.lengths.includes(length)) ticket.lengths.push(length);
    ticket.lengths.sort((a, b) => a - b);
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketToggleLength(value) {
    x1LtTicketSyncActiveFromDom();
    const ticket = x1LtTicketActive();
    const length = Math.round(Number(value));
    if (!ticket || !Number.isFinite(length) || length <= 0) return;
    ticket.lengths = x1LtTicketSelectedLengths(ticket);
    const index = ticket.lengths.indexOf(length);
    if (index >= 0) {
      const hasValue = (ticket.rows || []).some(row =>
        row.len === length && x1MatrixArithmeticValue(row.value) > 0);
      if (hasValue && !confirm(`Tắt chiều dài ${length} mm sẽ xóa các số đã nhập của chiều dài này trong phiếu?`)) return;
      ticket.lengths.splice(index, 1);
      ticket.rows = (ticket.rows || []).filter(row => row.len !== length);
      ticket.widths = (ticket.widths || []).filter(item => item.len !== length);
      if (ticket.length === length) ticket.length = ticket.lengths[0] || 0;
    } else {
      ticket.lengths.push(length);
      ticket.lengths.sort((a, b) => a - b);
      const inheritedWidths = [...new Set([
        ...(ticket.widths || []).filter(item => item.len === ticket.length).map(item => item.width),
        ...(ticket.rows || []).filter(row => row.len === ticket.length && row.width != null).map(row => row.width)
      ])].filter(width => width != null);
      inheritedWidths.forEach(width => {
        if (!(ticket.widths || []).some(item => item.len === length && item.width === width)) {
          ticket.widths.push({ len: length, width });
        }
      });
      ticket.length = length;
    }
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketToggleWidth(value) {
    x1LtTicketSyncActiveFromDom();
    const parts = String(value || '').split('|');
    const len = parts.length > 1 ? Math.round(Number(parts[0])) : 0;
    const width = parts.length > 1 ? x1BoWidthValue(parts[1]) : x1BoWidthValue(parts[0]);
    const ticket = x1LtTicketActive();
    if (!ticket || width == null) return;
    let targetLengths = x1LtTicketSelectedLengths(ticket);
    if (!targetLengths.length && len > 0) targetLengths = [len];
    if (!targetLengths.length) return;
    const removeAll = targetLengths.every(length =>
      (ticket.widths || []).some(item => item.len === length && item.width === width) ||
      (ticket.rows || []).some(row => row.len === length && row.width === width));
    const hasValue = targetLengths.some(length =>
      (ticket.rows || []).some(row => row.len === length && row.width === width && row.value > 0));
    if (removeAll && hasValue &&
        !confirm(`Xóa số đã nhập của bản rộng ${width} ly cho các chiều dài đã chọn?`)) return;
    targetLengths.forEach(length => {
      const index = (ticket.widths || []).findIndex(item => item.len === length && item.width === width);
      if (removeAll) {
        if (index >= 0) ticket.widths.splice(index, 1);
        ticket.rows = (ticket.rows || []).filter(row => row.len !== length || row.width !== width);
      } else if (index < 0) {
        ticket.widths.push({ len: length, width });
      }
    });
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketSelect(id) {
    x1LtTicketSyncActiveFromDom();
    if (!ltEntryTickets.some(ticket => ticket.id === id)) return;
    ltEntryActiveId = id;
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketAdd() {
    x1LtTicketSyncActiveFromDom();
    const ticket = x1LtTicketCreate(0);
    ltEntryTickets.push(ticket);
    ltEntryActiveId = ticket.id;
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketDelete() {
    x1LtTicketSyncActiveFromDom();
    const ticket = x1LtTicketActive();
    if (!ticket) return;
    if ((ticket.rows || []).some(row => row.value > 0) &&
        !confirm('Xóa phiếu đang chọn cùng các số liệu của phiếu này?')) return;
    if (ltEntryTickets.length <= 1) {
      const replacement = x1LtTicketCreate(0);
      ltEntryTickets = [replacement];
      ltEntryActiveId = replacement.id;
    } else {
      ltEntryTickets = ltEntryTickets.filter(item => item.id !== ticket.id);
      ltEntryActiveId = ltEntryTickets[0].id;
    }
    x1LtTicketRenderWorkspace();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
  }
  function x1LtTicketToggleRare() {
    x1LtTicketSyncActiveFromDom();
    ltEntryRareVisible = !ltEntryRareVisible;
    x1LtTicketRenderWorkspace();
  }
  function x1LocThanhRowHtml(idx, len, kg) {
    const opts = x1LocThanhLengthChoices().map(v =>
      `<option value="${v}" ${v === Number(len) ? 'selected' : ''}>${v} mm</option>`).join('');
    return `<div class="x1-lt-row" data-x1-lt-row="${idx}">
      <select class="x1-lt-len" data-x1-lt-len>${opts}</select>
      <input type="text" inputmode="decimal" class="x1-lt-kg" data-x1-lt-kg placeholder="kg" value="${kg || ''}">
      <button type="button" class="btn btn-icon btn-danger" data-x1-lt-del title="Xóa dòng"><i data-lucide="x"></i></button>
    </div>`;
  }
  function renderX1LocThanhLengthRows(rows) {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box) return;
    ltMatrixUi = false;
    ltMatrixLegacyUi = false;
    const addBtn = document.getElementById('x1-lt-add-row');
    if (addBtn) { addBtn.hidden = false; addBtn.style.display = ''; }
    const list = Array.isArray(rows) && rows.length ? rows : [{ len: '', kg: '' }];
    box.innerHTML = list.map((r, i) => x1LocThanhRowHtml(i, r.len, r.kg)).join('');
    initLucide();
  }
  function x1LtLegacyMatrixRowHtml(len, counts) {
    const cells = X1_LT_CLASSES.map(c =>
      `<td class="x1-lt-cell" data-label="${escapeHTML(c.short)}"><input type="text" inputmode="numeric" min="0" step="1" class="x1-lt-c" data-x1-lt-c="${c.id}" data-x1-lt-len="${len}" value="${counts && counts[c.id] ? counts[c.id] : ''}" title="${escapeHTML(c.label)} — số lượng"></td>`).join('');
    const t = X1_LT_CLASSES.reduce((s, c) =>
      s + parseX1MatrixValue(counts && counts[c.id]), 0);
    return `<tr class="x1-lt-legacy-row"><th>${len} mm</th>${cells}<td class="x1-lt-total" data-x1-lt-total="legacy|${len}">${t > 0 ? t : ''}</td></tr>`;
  }
  function renderX1LtLegacyMatrix(rows) {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box) return;
    ltMatrixUi = true;
    ltMatrixLegacyUi = true;
    const addBtn = document.getElementById('x1-lt-add-row');
    if (addBtn) { addBtn.hidden = true; addBtn.style.display = 'none'; }
    const list = x1LtNormMatrixRows(rows || []).slice().sort((a, b) => Number(a.len) - Number(b.len));
    const head = `<tr><th rowspan="2">Chiều dài</th><th colspan="${X1_LT_CLASSES.length}">Số lượng (dữ liệu cũ)</th><th rowspan="2">Tổng SL</th></tr><tr>${X1_LT_CLASSES.map(c => `<th title="${escapeHTML(c.label)}">${escapeHTML(c.short)}</th>`).join('')}</tr>`;
    box.innerHTML = list.length
      ? `<div class="x1-lt-matrix-wrap"><table class="x1-lt-matrix"><thead>${head}</thead><tbody>${list.map(r => x1LtLegacyMatrixRowHtml(r.len, r.counts)).join('')}</tbody></table></div>`
      : '<div class="x2-row-note">Dữ liệu ma trận cũ không có dòng để sửa.</div>';
  }
  // Ô KÍCH THƯỚC của 1 nhóm: tên chiều dài + dải CHIP bản rộng
  // (bật/tắt được 0 / 1 / nhiều bản rộng cùng lúc cho cùng 1 kích thước)
  function x1LtLenCellHtml(len, actives, widths) {
    const chips = widths.map(w =>
      `<button type="button" class="x1-lt-wchip${actives.indexOf(w) >= 0 ? ' is-on' : ''}" data-x1-lt-chip="${len}|${w}" title="Bật/tắt bản rộng ${w} ly cho kích thước ${len} mm">${w}</button>`).join('');
    return `<strong>${len} mm</strong><div class="x1-lt-width-chips">${chips}</div>`;
  }
  // Bật/tắt 1 bản rộng của 1 kích thước: bật → thêm dòng nhập; tắt → xóa dòng
  // (đang có số thì hỏi trước). Vẽ lại ma trận — các dòng KHÁC giữ nguyên số.
  function x1LtToggleWidth(len, width) {
    if (ltEntryUi) {
      x1LtTicketToggleWidth(`${Math.round(Number(len))}|${Math.round(Number(width))}`);
      return;
    }
    if (!Number.isFinite(len) || !Number.isFinite(width)) return;
    const key = `${len}|${width}`;
    if (ltWidthActive.has(key)) {
      // TẮT: dòng đang có số thì hỏi trước — xác nhận mới xoá
      const read = x1LtMatrixRead();
      const rows = read && read.unit === 'kg' ? read.rows : [];
      const row = rows.find(r => r.len === len && r.width === width);
      const total = row ? X1_LT_CLASSES.reduce((s, c) =>
        s + parseX1MatrixValue(row.weights && row.weights[c.id]), 0) : 0;
      if (total > 0 && !confirm(`Bỏ bản rộng ${width} ly của kích thước ${len} mm sẽ XÓA các số đã nhập (tổng ${fmtKg(total)} kg). Tiếp tục?`)) return;
      ltWidthActive.delete(key);
    } else {
      // BẬT: thêm dòng nhập (trống) cho tổ hợp kích thước + bản rộng này
      ltWidthActive.add(key);
    }
    renderX1LtMatrix();
    const sp = x1ChainSpecByKey('locThanh');
    if (sp) x1ChainCalc(sp);
  }
  // 13/11/2026 (đợt 2) — MA TRẬN 2 CẤP: CẤP 1 = KÍCH THƯỚC (11 chuẩn + bổ sung),
  // CẤP 2 = BẢN RỘNG (6/11/13/15/21) — 1 kích thước bật được 0/1/NHIỀU bản rộng
  // cùng lúc, mỗi bản rộng 1 dòng nhập riêng (VD: Dài 60mm → 11ly A 10kg + 13ly A1 20kg).
  function renderX1LtMatrix(presetRows) {
    ltEntryUi = false;
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box) return;
    if (Array.isArray(presetRows) && presetRows.length && presetRows.some(r => !r.weights)) {
      renderX1LtLegacyMatrix(presetRows);
      return;
    }
    ltMatrixUi = true;
    ltMatrixLegacyUi = false;
    const addBtn = document.getElementById('x1-lt-add-row');
    if (addBtn) { addBtn.hidden = true; addBtn.style.display = 'none'; }
    const preset = Array.isArray(presetRows) && presetRows.length
      ? x1LtNormMatrixRows(presetRows).map(r => ({
          width: x1BoWidthValue(r.width),
          len: Math.round(Number(r.len)),
          weights: Object.assign({}, r.weights)
        }))
      : null;
    if (preset) {
      // SỬA lượt đã lưu: nạp lại sổ chip từ dữ liệu lưu (thay toàn bộ — dữ liệu lưu là chuẩn)
      ltWidthActive.clear();
      preset.forEach(r => { if (r.width != null && r.len > 0) ltWidthActive.add(`${r.len}|${r.width}`); });
    }
    let current = (preset || (() => {
      const read = x1LtMatrixRead();
      return read && read.unit === 'kg' ? read.rows : [];
    })()).filter(r => r.width != null && r.len > 0);
    if (!preset) {
      // Chỉ giữ dòng thuộc bản rộng ĐANG BẬT — dòng vừa tắt (đã xác nhận) bị bỏ khỏi ma trận
      current = current.filter(r => ltWidthActive.has(`${r.len}|${r.width}`));
    }
    const boXo = x1LocThanhModeOf() === 'bo-xo';
    const matrixClasses = boXo ? X1_BO_XO_CLASSES : X1_LT_CLASSES;
    // Gom theo KÍCH THƯỚC → BẢN RỘNG (cộng trùng khóa phòng dữ liệu cũ trùng dòng)
    const byLen = new Map();
    current.forEach(row => {
      if (!byLen.has(row.len)) byLen.set(row.len, new Map());
      const wMap = byLen.get(row.len);
      if (!wMap.has(row.width)) wMap.set(row.width, {});
      const w = wMap.get(row.width);
      matrixClasses.forEach(c => {
        w[c.id] = (x1MatrixArithmeticValue(w[c.id]) || 0) +
          x1MatrixArithmeticValue(row.weights && row.weights[c.id]);
      });
    });
    // Kích thước đang BẬT chip (kể cả chưa nhập số) — phải hiện dòng nhập trống
    const activeByLen = new Map();
    ltWidthActive.forEach(key => {
      const sep = key.indexOf('|');
      const len = Number(key.slice(0, sep));
      const w = Number(key.slice(sep + 1));
      if (!Number.isFinite(len) || !Number.isFinite(w) || len <= 0) return;
      if (!activeByLen.has(len)) activeByLen.set(len, new Set());
      activeByLen.get(len).add(w);
    });
    const lengths = [...new Set([...x1LocThanhLengthsForForm(), ...byLen.keys(), ...activeByLen.keys()])].sort((a, b) => a - b);
    const widths = [...new Set([...X1_LT_WIDTH_DEFAULTS, ...current.map(r => r.width)])].sort((a, b) => a - b);
    const head = `<tr><th rowspan="2">Kích thước dài</th><th rowspan="2" title="Bản rộng (ly)">Bản rộng</th><th colspan="${matrixClasses.length}">Khối lượng (kg)</th><th rowspan="2">Tổng (kg)</th></tr><tr>${matrixClasses.map(c => `<th title="${escapeHTML(c.label)}">${escapeHTML(c.short)}</th>`).join('')}</tr>`;
    const body = lengths.map(len => {
      const wMap = byLen.get(len) || new Map();
      const actives = [...new Set([...wMap.keys(), ...(activeByLen.get(len) || [])])].sort((a, b) => a - b);
      if (!actives.length) {
        return `<tr class="x1-lt-group-row"><td class="x1-lt-len-cell">${x1LtLenCellHtml(len, actives, widths)}</td><td colspan="${matrixClasses.length + 1}" class="x1-lt-none">— chọn bản rộng (bấm chip phía trên) —</td></tr>`;
      }
      return actives.map((w, i) => {
        const weights = wMap.get(w) || {};
        const total = matrixClasses.reduce((sum, c) => sum + x1MatrixArithmeticValue(weights[c.id]), 0);
        const cells = matrixClasses.map(c =>
          `<td class="x1-lt-cell" data-label="${escapeHTML(c.short)}"><input type="text" inputmode="decimal" class="x1-lt-c" data-x1-lt-c="${c.id}" data-x1-lt-width="${w}" data-x1-lt-len="${len}" value="${weights[c.id] ? weights[c.id] : ''}" title="${escapeHTML(c.label)} — kg"></td>`).join('');
        return `<tr class="x1-lt-group-row">` +
          (i === 0 ? `<td class="x1-lt-len-cell" rowspan="${actives.length}">${x1LtLenCellHtml(len, actives, widths)}</td>` : '') +
          `<th class="x1-lt-width-cell">${w} ly</th>${cells}` +
          `<td class="x1-lt-total" data-x1-lt-total="${w}|${len}">${total > 0 ? fmtKg(total) : ''}</td></tr>`;
      }).join('');
    }).join('');
    box.innerHTML = `<div class="x1-lt-matrix-wrap"><table class="x1-lt-matrix x1-lt-matrix2"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  // Cập nhật cột TỔNG từng hàng khi đang gõ (gọi từ x1ChainCalc nhánh ma trận)
  function x1LtRefreshRowTotals() {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box || !ltMatrixUi || typeof box.querySelectorAll !== 'function') return;
    const m = x1LtMatrixRead();
    const byKey = new Map((m && m.rows ? m.rows : []).map(r => [
      m.unit === 'kg' ? `${r.width}|${r.len}` : `legacy|${r.len}`, r.total
    ]));
    Array.prototype.forEach.call(box.querySelectorAll('[data-x1-lt-total]') || [], cell => {
      if (!cell.getAttribute) return;
      const key = cell.getAttribute('data-x1-lt-total');
      cell.textContent = byKey.has(key)
        ? (m.unit === 'kg' ? fmtKg(byKey.get(key)) : String(byKey.get(key)))
        : '';
    });
  }
  // Đổi nguồn ở chế độ Lọc thanh: ma trận → vẽ lại theo lô mới (giữ số đã nhập); bản cũ kg → vẽ lại dòng
  function x1LtOnSrcChange() {
    if (ltEntryUi) {
      x1LtTicketRenderWorkspace();
      const sp = x1ChainSpecByKey('locThanh');
      if (sp) x1ChainCalc(sp);
      return;
    }
    if (x1LocThanhModeOf() !== 'loc-thanh') return;
    if (ltMatrixLegacyUi) renderX1LtLegacyMatrix(x1LtCountsFromDom());
    else if (ltMatrixUi) renderX1LtMatrix();
    else renderX1LocThanhLengthRows();
    const sp = x1ChainSpecByKey('locThanh');
    if (sp) x1ChainCalc(sp);
  }
  // ─── CHIP LOẠI NGUYÊN LIỆU (Vầu/Nứa) — tự nhận theo Lô nguồn đã chọn ──
  // Lượt gom NHIỀU lô nguồn KHÁC loại thì ma trận (lưu cấp lượt) không tách được
  // kg theo từng loại → hiển thị gộp kèm chú thích "gom chung lượt".
  function x1LtMatLabelOf(srcType) {
    const parts = String(srcType || '').split(',').map(t => t.trim()).filter(Boolean);
    if (!parts.length) return 'Vầu/nứa';
    const uniq = [...new Set(parts)];
    return uniq.length > 1 ? uniq.join(' + ') : uniq[0];
  }
  function x1LtMatIsMixed(srcType) {
    const label = x1LtMatLabelOf(srcType);
    return /\s\+\s/.test(label) || /vầu\/nứa/i.test(label);
  }
  function x1LtMatChipHtml(srcType) {
    const label = x1LtMatLabelOf(srcType);
    const mixed = x1LtMatIsMixed(srcType);
    const isNua = /nứa/i.test(label) && !/vầu/i.test(label);
    const cls = mixed ? 'is-mixed' : (isNua ? 'is-nua' : 'is-vau');
    const title = mixed
      ? 'Lượt này gom chung nhiều loại nguyên liệu — không tách được khối lượng theo từng loại'
      : `Loại nguyên liệu theo lô nguồn: ${label}`;
    return `<span class="x1-mat-chip ${cls}" title="${escapeHTML(title)}">${escapeHTML(label)}</span>`;
  }
  function x1LtDimensionSummaryHtml(d) {
    const matrixRows = d.matrixRows || [];
    if (matrixRows.length) {
      const isKg = matrixRows.every(row => row.weights);
      if (d.mode === 'bo-xo' && isKg) {
        const byDimension = new Map();
        const byWidth = new Map();
        matrixRows.forEach(row => {
          const width = Number(row.width) || 0;
          const len = Number(row.len) || 0;
          const values = row.weights || {};
          const bo = parseX1MatrixValue(values.bo);
          const loai = parseX1MatrixValue(values.loai);
          if (!len || (bo <= 0 && loai <= 0)) return;
          const key = `${width}|${len}`;
          const current = byDimension.get(key) || { width, len, bo: 0, loai: 0 };
          current.bo += bo;
          current.loai += loai;
          byDimension.set(key, current);
          if (width > 0) {
            const widthTotal = byWidth.get(width) || { bo: 0, loai: 0 };
            widthTotal.bo += bo;
            widthTotal.loai += loai;
            byWidth.set(width, widthTotal);
          }
        });
        const items = [...byDimension.values()].sort((a, b) => a.width - b.width || a.len - b.len);
        if (!items.length) return '<div class="x1-lt-dimension-summary">Chưa nhập khối lượng theo kích thước.</div>';
        const detailHtml = items.map(item =>
          `<span><strong>${item.width ? `${item.width} ly · ` : ''}${item.len} mm</strong>: ${fmtKg(item.bo)} kg bó${item.loai > 0 ? ` · ${fmtKg(item.loai)} kg loại` : ''}</span>`
        ).join(' · ');
        const widthHtml = [...byWidth.entries()].sort((a, b) => a[0] - b[0]).map(([width, total]) =>
          `<span><strong>${width} ly</strong>: ${fmtKg(total.bo)} kg bó${total.loai > 0 ? ` · ${fmtKg(total.loai)} kg loại` : ''}</span>`
        ).join(' · ');
        return `<div class="x1-lt-dimension-summary">${x1LtMatChipHtml(d.srcType)}${widthHtml}
          <details class="x1-lt-dim-full"><summary>Chi tiết</summary><div class="x1-lt-dim-full-body">${detailHtml}</div></details>
        </div>`;
      }
      const byDimension = new Map();
      matrixRows.forEach(row => {
        const width = Number(row.width) || 0;
        const len = Number(row.len) || 0;
        const values = isKg ? row.weights : row.counts;
        const total = X1_LT_CLASSES.filter(c => c.id !== 'loai').reduce((sum, c) =>
          sum + parseX1MatrixValue(values && values[c.id]), 0);
        if (!len || total <= 0) return;
        const key = `${width}|${len}`;
        const current = byDimension.get(key) || { width, len, total: 0 };
        current.total += total;
        byDimension.set(key, current);
      });
      const items = [...byDimension.values()].sort((a, b) =>
        a.width - b.width || a.len - b.len);
      if (!items.length) return '<div class="x1-lt-dimension-summary">Chưa nhập khối lượng theo kích thước.</div>';
      const fmtDimTotal = total => isKg ? `${fmtKg(total)} kg` : `${total.toLocaleString('vi-VN')} SL`;
      const detailHtml = items.map(item => `
        <span><strong>${item.width ? `${item.width} ly · ` : ''}${item.len} mm</strong>: ${escapeHTML(fmtDimTotal(item.total))}</span>`).join(' · ');
      // TỔNG THEO BẢN RỘNG (14/11/2026): dòng chính gọn "6 ly: 104 kg" — chi tiết
      // từng (bản rộng · kích thước) nằm trong <details class="x1-lt-dim-full"> bấm mới xổ ra.
      if (items.every(item => item.width > 0)) {
        const byWidth = new Map();
        items.forEach(item => { byWidth.set(item.width, (byWidth.get(item.width) || 0) + item.total); });
        return `<div class="x1-lt-dimension-summary">${x1LtMatChipHtml(d.srcType)}${[...byWidth.entries()].sort((a, b) => a[0] - b[0]).map(([width, total]) => `
          <span><strong>${width} ly</strong>: ${escapeHTML(fmtDimTotal(total))}</span>`).join(' · ')}
          <details class="x1-lt-dim-full"><summary>Chi tiết</summary><div class="x1-lt-dim-full-body">${detailHtml}</div></details>
        </div>`;
      }
      // Dữ liệu không có bản rộng (ma trận cũ) → giữ nguyên danh sách từng kích thước
      return `<div class="x1-lt-dimension-summary">${x1LtMatChipHtml(d.srcType)}${detailHtml}
        ${isKg ? '' : '<small>Dữ liệu lịch sử cũ theo số lượng.</small>'}
      </div>`;
    }
    if (d.lengthRows && d.lengthRows.length) {
      return `<div class="x1-lt-dimension-summary">${x1LtMatChipHtml(d.srcType)}${d.lengthRows.map(row =>
        `<span><strong>${parseArithmeticExpression(row.len) || '—'} mm</strong>: ${escapeHTML(fmtKg(parseX1MatrixValue(row.kg)))} kg</span>`
      ).join(' · ')}</div>`;
    }
    if (d.mode === 'bo-xo') {
      return `<div class="x1-lt-dimension-summary">${x1LtMatChipHtml(d.srcType)}<strong>Bó xô:</strong> ${escapeHTML(fmtKg(parseX1MatrixValue(d.qtyOk)))} kg</div>`;
    }
    return '<div class="x1-lt-dimension-summary">Chưa có số liệu kích thước.</div>';
  }
  function x1LtSourceLotsHtml(d) {
    const lots = d.sourceLots || [];
    if (!lots.length) return '';
    return `<div class="x1-lt-source-history"><strong>Lô nguồn</strong> ${lots.map(lot =>
      `${escapeHTML(lot.lotCode || 'Lô Bổ')}: ${fmtKg(lot.qtyIn)} kg`).join(' · ')}
      ${lots.some(lot => lot.qtyDryAvailable != null || lot.dryAdjustmentReason) ? `<small>${lots
        .filter(lot => lot.qtyDryAvailable != null || lot.dryAdjustmentReason)
        .map(lot => `${escapeHTML(lot.lotCode || 'Lô Bổ')}: cân cũ ${lot.qtyDryAvailable == null
          ? '—' : `${fmtKg(lot.qtyDryAvailable)} kg`}${lot.dryAdjustmentReason
          ? ` · ${escapeHTML(lot.dryAdjustmentReason)}` : ''}`).join(' · ')}</small>` : ''}
    </div>`;
  }
  function x1LtLossHtml(d) {
    if (!(Number(d.qtyLoss) > 1e-9)) return '';
    const labels = { 'hao-hut': 'Hao hụt / bụi vụn', loai: 'Loại / phế chưa vào ma trận', 'dieu-chinh': 'Điều chỉnh khác' };
    return `<div class="x1-lt-loss-history"><strong>Chênh ${fmtKg(d.qtyLoss)} kg</strong> · ${escapeHTML(labels[d.lossType] || 'Chưa phân loại')}${d.lossNote ? ` — ${escapeHTML(d.lossNote)}` : ''}</div>`;
  }
  function x1LtReferenceHtml(d) {
    const mode = d.mode === 'bo-xo' ? 'Bó xô' : 'Lọc thanh';
    const references = [
      `<div>${mode} · Đem lọc ${fmtKg(d.qtyIn)} kg · Đạt ${fmtKg(d.qtyOk)} kg · Loại ${fmtKg(d.qtyLoai)} kg</div>`,
      d.srcType || d.srcSupplier
        ? `<div>${escapeHTML([d.srcType, d.srcSupplier].filter(Boolean).join(' · '))}</div>` : '',
      d.srcRoute ? `<div>Nguồn: ${escapeHTML(d.srcRoute)}</div>` : '',
      x1LtSourceLotsHtml(d),
      x1LtLossHtml(d),
      d.note ? `<div>${escapeHTML(d.note)}</div>` : ''
    ].filter(Boolean).join('');
    return `<details class="x1-lt-reference"><summary>Thông tin tham khảo</summary><div class="x1-lt-reference-body">${references}</div></details>`;
  }
  function x1LocThanhMobileRecordHtml(r, d) {
    return `<article class="x1-lt-mobile-entry">
      <div class="x1-lt-mobile-entry-head">
        <strong>${escapeHTML(d.lotCode || 'Chưa có mã lô')}</strong>
        <span>${escapeHTML(formatDateDDMMYY(d.date))}</span>
      </div>
      ${x1LtDimensionSummaryHtml(d)}
      ${x1LtReferenceHtml(d)}
      <div class="x1-lt-mobile-actions">
        <button class="btn btn-sm btn-outline" title="Sửa" data-x1-edit="${escapeHTML(r.id)}" data-x1-card="x1-loc-thanh-card" data-perm="x1"><i data-lucide="pencil"></i> Sửa</button>
        <button class="btn btn-sm btn-danger" title="Xóa" data-x1-delete="${escapeHTML(r.id)}" data-x1-card="x1-loc-thanh-card" data-perm="x1"><i data-lucide="trash-2"></i> Xóa</button>
      </div>
    </article>`;
  }
  function x1WarehouseStockSummary(excludeBatchId, excludeId) {
    const spec = x1ChainSpecByKey('locThanh');
    const items = [];
    const add = (record, display, kind, width, len, qty, unit) => {
      const amount = Number(qty) || 0;
      if (amount <= 0) return;
      items.push({
        recordId: record.id || '',
        date: display.date || '',
        lotCode: display.lotCode || '',
        material: display.srcType || 'Vầu/nứa',
        kind,
        width: Number(width) || 0,
        len: Number(len) || 0,
        qty: amount,
        unit
      });
    };
    if (spec) {
      (state.xuong1LocThanhRecords || []).forEach(record => {
        const display = x1ChainDisplay(spec, record);
        if (display.mode === 'bo-xo') {
          if (display.matrixRows && display.matrixRows.some(row => row.weights)) {
            display.matrixRows.forEach(row => {
              const bo = parseX1MatrixValue(row.weights && row.weights.bo);
              if (bo > 0) add(record, display, 'Bó xô', row.width, row.len, bo, 'kg');
            });
            return;
          }
          add(record, display, 'Bó xô', 0, 0, display.qtyOk, 'kg');
          return;
        }
        if (display.matrixRows && display.matrixRows.length) {
          // Đơn vị theo TỪNG DÒNG (dòng kg mới / dòng số lượng cũ) — phòng dữ liệu trộn 2 dạng
          display.matrixRows.forEach(row => {
            const isRowKg = !!row.weights;
            const values = isRowKg ? row.weights : row.counts;
            X1_LT_CLASSES.filter(c => c.id !== 'loai').forEach(c =>
              add(record, display, c.label, row.width, row.len,
                isRowKg ? parseX1MatrixValue(values && values[c.id]) : (Number(values && values[c.id]) || 0),
                isRowKg ? 'kg' : 'SL'));
          });
          return;
        }
        if (display.lengthRows && display.lengthRows.length) {
          display.lengthRows.forEach(row =>
            add(record, display, 'Lọc thanh (dữ liệu cũ)', 0,
              parseArithmeticExpression(row.len) || 0,
              parseX1MatrixValue(row.kg), 'kg'));
          return;
        }
        add(record, display, 'Lọc thanh (chưa phân loại)', 0, 0, display.qtyOk, 'kg');
      });
    }
    const grouped = new Map();
    items.forEach(item => {
      // TÁCH THEO LOẠI NGUYÊN LIỆU (Vầu/Nứa) — trước đây gộp chung nên 2 loại cộng vào nhau
      const key = [item.material, item.kind, item.width, item.len, item.unit].join('|');
      const current = grouped.get(key) || { ...item, qty: 0 };
      current.qty += item.qty;
      grouped.set(key, current);
    });
    // ── TRỪ XUẤT KHO / TIÊU HỦY (xuất hàng thành phẩm) ─────────
    // SỬA LỖI 2: trước đây so khóa [material, e.type('xuat'), …] với [material, item.kind('A'), …]
    // ⇒ KHÔNG BAO GIỜ khớp ⇒ xuất kho không bao giờ trừ tồn. Đúng vật lý: xuất theo
    // (nguyên liệu, kích thước, đơn vị) — trừ từ phân loại CÓ NHIỀU nhất trước.
    const exportBySize = new Map();
    (state.x1KhoExports || []).forEach(e => {
      if (excludeBatchId && e.batchId === excludeBatchId) return;
      if (excludeId && e.id === excludeId) return;
      const key = [e.material, e.width, e.len, e.unit].join('|');
      exportBySize.set(key, (Number(exportBySize.get(key)) || 0) + (Number(e.qty) || 0));
    });
    const bySize = new Map();
    grouped.forEach(item => {
      const sizeKey = [item.material, item.width, item.len, item.unit].join('|');
      if (!bySize.has(sizeKey)) bySize.set(sizeKey, []);
      bySize.get(sizeKey).push(item);
    });
    const groups = [];
    bySize.forEach(list => {
      const outLeft = Number(exportBySize.get(
        [list[0].material, list[0].width, list[0].len, list[0].unit].join('|'))) || 0;
      list.sort((a, b) => b.qty - a.qty);
      let out = outLeft;
      list.forEach(item => {
        if (out <= 0) { groups.push(item); return; }
        const take = Math.min(out, item.qty);
        out -= take;
        const net = item.qty - take;
        if (net > 0) groups.push({ ...item, qty: net });
      });
    });
    groups.sort((a, b) =>
      (a.material || '').localeCompare(b.material || '', 'vi') || a.kind.localeCompare(b.kind, 'vi') ||
      a.width - b.width || a.len - b.len || a.unit.localeCompare(b.unit));
    const matrixKinds = X1_LT_CLASSES.filter(c => c.id !== 'loai');
    // Ma trận tồn hiển thị số CÒN LẠI (sau trừ xuất) — khớp chip "Tồn" + thẻ KPI
    const matrixMap = new Map();
    groups.filter(item => item.width > 0 && item.len > 0 &&
      (matrixKinds.some(kind => kind.label === item.kind) || item.kind === 'Bó xô')).forEach(item => {
      const key = `${item.unit}|${item.material}|${item.width}|${item.len}`;
      const row = matrixMap.get(key) || {
        unit: item.unit, material: item.material, width: item.width, len: item.len, values: {}
      };
      row.values[item.kind] = (row.values[item.kind] || 0) + item.qty;
      matrixMap.set(key, row);
    });
    const matrixRows = [...matrixMap.values()].sort((a, b) =>
      (a.material || '').localeCompare(b.material || '', 'vi') || a.width - b.width ||
      a.len - b.len || a.unit.localeCompare(b.unit));
    const otherGroups = groups.filter(item => !item.width || !item.len ||
      (!matrixKinds.some(kind => kind.label === item.kind) && item.kind !== 'Bó xô'));
    // Tổng tính từ NHÓM SAU TRỪ XUẤT (trước đây tính từ items gốc ⇒ chip "Tồn" không giảm)
    const totalKg = groups.reduce((sum, item) => sum + (item.unit === 'kg' ? item.qty : 0), 0);
    const locThanhKg = groups.reduce((sum, item) => sum + (item.unit === 'kg' && item.kind !== 'Bó xô' ? item.qty : 0), 0);
    const boXoKg = groups.reduce((sum, item) => sum + (item.unit === 'kg' && item.kind === 'Bó xô' ? item.qty : 0), 0);
    const legacyCount = groups.reduce((sum, item) => sum + (item.unit === 'SL' ? item.qty : 0), 0);
    return { items, groups, matrixKinds, matrixRows, otherGroups, totalKg, locThanhKg, boXoKg, legacyCount };
  }
  // ── PHÂN LOẠI MỀM VẦU/NỬA theo TÊN nguyên liệu thật (srcType) ──
  // Tồn kho dùng tên thật như "Vầu thanh không cạo" / "Nứa cây" — so khớp cứng 'Vầu'/'Nứa'
  // làm 2 thẻ KPI toàn 0. Bỏ dấu + chứa 'vau' → Vầu (ưu tiên khi tên gộp "Vầu/nứa"), 'nua' → Nứa.
  function x1KhoMatGroupOf(material) {
    const raw = String(material || '').toLowerCase();
    if (raw.includes('vầu') && raw.includes('nứa')) return 'Vầu / Nứa';
    if (raw.includes('vầu') || raw.includes('vau') || raw.includes('vầu')) return 'Vầu';
    if (raw.includes('nứa') || raw.includes('nua') || raw.includes('nứa')) return 'Nứa';
    const m = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (m.includes('vau') && m.includes('nua')) return 'Vầu / Nứa';
    if (m.includes('vau')) return 'Vầu';
    if (m.includes('nua')) return 'Nứa';
    return '';
  }
  const vauKgOf = s => s.groups.reduce((t, g) => t + (
    (x1KhoMatGroupOf(g.material) === 'Vầu' || x1KhoMatGroupOf(g.material) === 'Vầu / Nứa') &&
    g.unit === 'kg' ? g.qty : 0), 0);
  const nuaKgOf = s => s.groups.reduce((t, g) => t + (
    (x1KhoMatGroupOf(g.material) === 'Nứa' || x1KhoMatGroupOf(g.material) === 'Vầu / Nứa') &&
    g.unit === 'kg' ? g.qty : 0), 0);
  function renderX1KhoCard() {
    const summary = x1WarehouseStockSummary();
    const bar = document.getElementById('x1-kho-stock-bar');
    if (bar) {
      bar.innerHTML = `<span class="x2-stock-title"><i data-lucide="boxes"></i> Tồn kho Xưởng 1: <strong>${fmtKg(summary.totalKg)} kg</strong> · Vầu ${fmtKg(vauKgOf(summary))} kg · Nứa ${fmtKg(nuaKgOf(summary))} kg</span>`;
    }
    const stats = document.getElementById('x1-kho-stats');
    if (stats) {
      const vauKg = vauKgOf(summary);
      const nuaKg = nuaKgOf(summary);
      const detailOpen = state.x1KhoDetailOpen || { vau: false, nua: false };
      // DÒNG ĐỐI CHIẾU: Vầu + Nứa + Khác = Tổng — tránh 2 thẻ KPI không khớp thanh tồn
      const otherKg = summary.groups.reduce((s, g) => s + (g.unit === 'kg' && !x1KhoMatGroupOf(g.material) ? g.qty : 0), 0);
      const reconParts = [`Vầu ${fmtKg(vauKg)} kg`, `Nứa ${fmtKg(nuaKg)} kg`];
      if (otherKg > 0) reconParts.push(`Chưa rõ loại ${fmtKg(otherKg)} kg`);
      if (summary.legacyCount > 0) reconParts.push(`${summary.legacyCount.toLocaleString('vi-VN')} SL cũ`);
      const recon = `<div class="x1-kho-recon">Đối chiếu: ${reconParts.join(' + ')} = <strong>Tổng ${fmtKg(summary.totalKg)} kg</strong></div>`;
      stats.innerHTML = `
        <div class="x1-kho-kpi-row">
          <div class="x1-kho-kpi-card ${detailOpen.vau ? 'is-open' : ''}" data-x1-kho-detail="vau">
            <div class="x1-kho-kpi-head">
              <div class="x1-kho-kpi-icon is-vau"><i data-lucide="leaf"></i></div>
              <div class="x1-kho-kpi-info">
                <div class="x1-kho-kpi-title">Vầu</div>
                <div class="x1-kho-kpi-sub">Tổng ${fmtKg(vauKg)} kg</div>
              </div>
              <button class="x1-kho-kpi-toggle" title="${detailOpen.vau ? 'Ẩn chi tiết' : 'Xem bảng chi tiết tồn kho'}" data-x1-kho-detail-toggle="vau">${detailOpen.vau ? '▲' : '▼'}</button>
            </div>
          </div>
          <div class="x1-kho-kpi-card ${detailOpen.nua ? 'is-open' : ''}" data-x1-kho-detail="nua">
            <div class="x1-kho-kpi-head">
              <div class="x1-kho-kpi-icon is-nua"><i data-lucide="sprout"></i></div>
              <div class="x1-kho-kpi-info">
                <div class="x1-kho-kpi-title">Nứa</div>
                <div class="x1-kho-kpi-sub">Tổng ${fmtKg(nuaKg)} kg</div>
              </div>
              <button class="x1-kho-kpi-toggle" title="${detailOpen.nua ? 'Ẩn chi tiết' : 'Xem bảng chi tiết tồn kho'}" data-x1-kho-detail-toggle="nua">${detailOpen.nua ? '▲' : '▼'}</button>
            </div>
          </div>
        </div>
        ${recon}
        ${x1KhoExportFormHtml()}
      `;
      x1KhoBindMatrixChipEvents();
    }
    // ── VÙNG 2 = LỊCH SỬ XUẤT HÀNG / TIÊU HỦY ──
    // (bảng ma trận đã gỡ: chi tiết tồn giờ xem bằng popup bấm vào thẻ Vầu/Nứa)
    const history = document.getElementById('x1-kho-inventory');
    if (history) {
      const html = x1KhoExportHistoryHtml();
      history.innerHTML = html
        ? `<div class="x1-kho-history-block">${html}</div>`
        : '<div class="x1-kho-empty">Chưa có giao dịch xuất hàng / tiêu hủy nào. Bấm "Xuất hàng" hoặc "Tiêu hủy" ở vùng 1 để ghi giao dịch.</div>';
    }
    initLucide();
  }
  // Gom tồn thành ô pivot (bản rộng | chiều dài) × phân loại — dùng cho popup Kho Nan
  function x1KhoPivotRows(items) {
    const cellMap = new Map();
    items.forEach(it => {
      const key = (Number(it.width) || 0) + '|' + (Number(it.len) || 0);
      const cell = cellMap.get(key) || { width: Number(it.width) || 0, len: Number(it.len) || 0, values: {}, total: 0 };
      cell.values[it.kind] = (Number(cell.values[it.kind]) || 0) + (Number(it.qty) || 0);
      cell.total += Number(it.qty) || 0;
      cellMap.set(key, cell);
    });
    return [...cellMap.values()].sort((a, b) =>
      ((a.width > 0 ? a.width : 1e9) - (b.width > 0 ? b.width : 1e9)) || a.len - b.len);
  }
  // Bảng 2 CẤP: CẤP 1 = BẢN RỘNG, CẤP 2 = CHIỀU DÀI, cột = khối lượng từng LOẠI.
  // Bản rộng chưa khai (dữ liệu cũ 6mm/13mm…) gom cuối bảng với nhãn "chưa khai".
  function x1KhoPivotTableHtml(items, unit) {
    // CỘT LOẠI = 5 phân loại ma trận + loại PHÁT SINH có trong dữ liệu (Bó xô,
    // Lọc thanh chưa phân loại…) để không mất khối lượng nào khỏi bảng.
    const baseKinds = X1_LT_CLASSES.filter(c => c.id !== 'loai').map(c => c.label);
    const extraKinds = [...new Set(items.map(it => String(it.kind || '')))].filter(k => k && !baseKinds.includes(k));
    const kinds = [...baseKinds, ...extraKinds];
    const rows = x1KhoPivotRows(items);
    const isKg = unit === 'kg';
    const fmtV = v => v > 0 ? (isKg ? fmtKg(v) : v.toLocaleString('vi-VN')) : '';
    const byWidth = new Map();
    rows.forEach(r => {
      if (!byWidth.has(r.width)) byWidth.set(r.width, []);
      byWidth.get(r.width).push(r);
    });
    const widthKeys = [...byWidth.keys()].sort((a, b) =>
      ((a > 0 ? a : 1e9) - (b > 0 ? b : 1e9)));
    let body = '';
    widthKeys.forEach(w => {
      const list = byWidth.get(w);
      const widthLabel = w > 0 ? `${w} ly` : 'chưa khai';
      const widthTitle = w > 0 ? `Bản rộng ${w} ly` : 'Tồn chưa khai bản rộng (dữ liệu cũ hoặc bó xô)';
      list.forEach((r, i) => {
        const cells = kinds.map(c =>
          `<td class="text-right" data-label="${escapeHTML(c)}">${fmtV(r.values[c] || 0)}</td>`).join('');
        body += `<tr>` +
          (i === 0 ? `<th class="x1-kho-pivot-width" rowspan="${list.length}" data-label="Bản rộng" title="${escapeHTML(widthTitle)}">${escapeHTML(widthLabel)}</th>` : '') +
          `<td data-label="Kích thước dài">${r.len > 0 ? `${r.len} mm` : '—'}</td>` + cells +
          `<td class="text-right x1-kho-pivot-total" data-label="Tổng">${fmtV(r.total)}</td></tr>`;
      });
    });
    const grand = rows.reduce((s, r) => s + r.total, 0);
    const head = `<tr><th rowspan="2">Bản rộng</th><th rowspan="2">Kích thước dài</th><th colspan="${kinds.length}">Khối lượng tồn (${isKg ? 'kg' : 'SL — dữ liệu cũ'})</th><th rowspan="2">Tổng</th></tr><tr>${kinds.map(c => `<th title="${escapeHTML(c)}">${escapeHTML(c)}</th>`).join('')}</tr>`;
    return `<table class="data-table x1-kho-detail-table x1-kho-pivot"><thead>${head}</thead><tbody>${body}</tbody>` +
      `<tfoot><tr><td colspan="${2 + kinds.length}" class="text-right"><strong>Tổng cộng</strong></td>` +
      `<td class="text-right"><strong>${fmtV(grand)}</strong></td></tr></tfoot></table>`;
  }
  function x1KhoDetailHtml(material) {
    const summary = x1WarehouseStockSummary();
    const mine = summary.groups.filter(g => {
      const gm = x1KhoMatGroupOf(g.material);
      return gm === material ||
        (gm === 'Vầu / Nứa' && material === 'Vầu');
    });
    const kgItems = mine.filter(g => g.unit === 'kg');
    const slItems = mine.filter(g => g.unit === 'SL');
    if (!kgItems.length && !slItems.length) {
      return `<div class="x1-kho-detail-empty">Chưa có tồn kho nào ghi nhận cho ${escapeHTML(material)}.</div>`;
    }
    const kgTotal = kgItems.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    return `<div class="x1-kho-detail-wrap">
      <div class="x1-kho-detail-head">${escapeHTML(material)} — chi tiết tồn kho ĐÃ TRỪ các lượt xuất hàng / tiêu hủy · tổng <strong>${fmtKg(kgTotal)} kg</strong></div>
      ${kgItems.length ? x1KhoPivotTableHtml(kgItems, 'kg') : ''}
      ${slItems.length ? `<div class="x1-kho-detail-note">Dữ liệu cũ theo SỐ LƯỢNG (trước khi nhập theo kg) — gồm phần 6mm/13mm đã quy về A/A1, chưa khai bản rộng:</div>${x1KhoPivotTableHtml(slItems, 'SL')}` : ''}
    </div>`;
  }
  // ── CHUẨN HÓA ĐẦU VÀO: nhận CẢ khóa ('vau'/'nua' — từ data-* trên thẻ) LẪN tên ('Vầu'/'Nứa') ──
  // Lỗi cũ: delegation truyền đúng khóa 'vau'/'nua' nhưng hàm so sánh với 'Vầu'/'Nứa'
  // ⇒ x1KhoMatGroupOf không khớp nhóm nào ⇒ popup rỗng + tiêu đề hiện "vau" KHÔNG DẤU.
  function x1KhoMatNameOf(material) {
    const raw = String(material || '');
    const m = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (m.includes('vau') || raw.includes('Vầu') || raw.includes('Vầu') || raw.toLowerCase() === 'vau') return 'Vầu';
    return 'Nứa';
  }
  // ── CHI TIẾT TỒN = POPUP (modal) — KHÔNG nở rộng ngay trong thẻ ──
  // Lỗi cũ: nở inline làm TRÀN trang (kéo dài trang) + vì khu vực bị layout lỗi nên
  // bấm Vầu lại hiện bảng ở khu vực thẻ Nứa. Nay mỗi loại 1 popup cấp trang.
  function x1KhoToggleDetail(material) {
    const mat = x1KhoMatNameOf(material);
    const open = state.x1KhoDetailOpen || {};
    const isOpen = mat === 'Vầu' ? open.vau : open.nua;
    if (isOpen) x1KhoCloseDetail();
    else x1KhoOpenDetail(mat);
  }
  function x1KhoOpenDetail(material) {
    const mat = x1KhoMatNameOf(material);
    state.x1KhoDetailOpen = { vau: mat === 'Vầu', nua: mat === 'Nứa' };
    const body = document.getElementById('x1-kho-detail-body');
    if (body) body.innerHTML = x1KhoDetailHtml(mat);
    const title = document.getElementById('x1-kho-detail-title');
    if (title) title.innerHTML = `<i data-lucide="${mat === 'Vầu' ? 'leaf' : 'sprout'}"></i> ${escapeHTML(mat)} — Chi Tiết Tồn Kho`;
    const ov = document.getElementById('modal-x1-kho-detail');
    if (ov) { ov.classList.add('show'); ov.setAttribute('aria-hidden', 'false'); }
    initLucide();
    renderX1KhoCard(); // cập nhật ▲/▼ trên thẻ
  }
  function x1KhoCloseDetail() {
    state.x1KhoDetailOpen = { vau: false, nua: false };
    const ov = document.getElementById('modal-x1-kho-detail');
    if (ov) { ov.classList.remove('show'); ov.setAttribute('aria-hidden', 'true'); }
    renderX1KhoCard();
  }
  function x1KhoOpenExportForm(type) {
    state.x1KhoExportForm = {
      type,
      date: x1KhoLocalToday(),
      activeLength: 0,
      lengths: [],
      widths: [],
      lines: [{ material: '', width: 0, len: 0, qty: 0, note: '' }],
      note: '',
      editBatchId: '',
      editId: ''
    };
    renderX1KhoCard();
  }
  function x1KhoEditExportBatch(batchId) {
    if (!batchId) return;
    const rows = (state.x1KhoExports || []).filter(e => e.batchId === batchId);
    if (!rows.length) return;
    const first = rows[0];
    const lengths = [...new Set(rows.map(r => Number(r.len) || 0).filter(v => v > 0))];
    const widths = [...new Set(rows.map(r => Number(r.width) || 0).filter(v => v > 0))];
    const activeLength = lengths[0] || 0;
    const lines = rows.reduce((out, r) => {
      const key = `${Number(r.width) || 0}|${Number(r.len) || 0}`;
      let line = out.find(l => `${l.width}|${l.len}` === key);
      if (!line) {
        line = { material: r.material || '', width: Number(r.width) || 0, len: Number(r.len) || 0, qty: 0, classes: {}, note: r.note || '' };
        out.push(line);
      }
      const qty = Number(r.qty) || 0;
      line.qty += qty;
      if (r.kind) line.classes[r.kind] = (Number(line.classes[r.kind]) || 0) + qty;
      if (!line.note && r.note) line.note = r.note;
      return out;
    }, []);
    state.x1KhoExportForm = x1KhoNormalizeExportForm({
      type: first.type === 'tieu-huy' ? 'tieu-huy' : 'xuat',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(first.date || '').trim()) ? first.date : x1KhoLocalToday(),
      material: first.material || '',
      activeLength,
      lengths,
      widths,
      lines: lines.length ? lines : [{ material: first.material || '', width: Number(first.width) || 0, len: Number(first.len) || 0, qty: Number(first.qty) || 0, classes: {}, note: first.note || '' }],
      note: '',
      editBatchId: batchId,
      editId: ''
    });
    renderX1KhoCard();
  }
  function x1KhoEditExport(id) {
    if (!id) return;
    const rec = (state.x1KhoExports || []).find(e => e.id === id);
    if (!rec) return;
    const line = { material: rec.material || '', width: Number(rec.width) || 0, len: Number(rec.len) || 0, qty: Number(rec.qty) || 0, classes: rec.kind ? { [rec.kind]: Number(rec.qty) || 0 } : {}, note: rec.note || '' };
    state.x1KhoExportForm = x1KhoNormalizeExportForm({
      type: rec.type === 'tieu-huy' ? 'tieu-huy' : 'xuat',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(rec.date || '').trim()) ? rec.date : x1KhoLocalToday(),
      material: rec.material || '',
      activeLength: Number(rec.len) || 0,
      lengths: (Number(rec.len) || 0) > 0 ? [Number(rec.len)] : [],
      widths: (Number(rec.width) || 0) > 0 ? [Number(rec.width)] : [],
      lines: [line],
      note: rec.note || '',
      editBatchId: '',
      editId: id
    });
    renderX1KhoCard();
  }
  function x1KhoCloseExportForm() {
    state.x1KhoExportForm = {
      type: '',
      date: x1KhoLocalToday(),
      activeLength: 0,
      lengths: [],
      widths: [],
      lines: [{ material: '', width: 0, len: 0, qty: 0, note: '' }],
      note: '',
      editBatchId: '',
      editId: ''
    };
    renderX1KhoCard();
  }
  function x1KhoLocalToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  function x1KhoNormalizeExportForm(f) {
    if (!f) return { type: '', date: x1KhoLocalToday(), material: '', activeLength: 0, lengths: [], widths: [], lines: [{ material: '', width: 0, len: 0, qty: 0, classes: {}, note: '' }], note: '', editBatchId: '', editId: '' };
    let lines = Array.isArray(f.lines) ? f.lines : null;
    if (!lines) {
      lines = [{
        material: f.material || '',
        width: Number(f.width) || 0,
        len: Number(f.len) || 0,
        qty: Number(f.qty) || 0,
        classes: {},
        note: f.note || ''
      }];
    }
    if (!lines.length) lines = [{ material: '', width: 0, len: 0, qty: 0, classes: {}, note: '' }];
    lines = lines.map(line => ({
      material: String(line && line.material || ''),
      width: Number(line && line.width) || 0,
      len: Number(line && line.len) || 0,
      qty: Number(line && line.qty) || 0,
      classes: line && line.classes && typeof line.classes === 'object' ? { ...line.classes } : {},
      note: String(line && line.note || '')
    }));
    let lengths = Array.isArray(f.lengths) ? f.lengths.map(v => Number(v)).filter(v => v > 0) : [];
    const widths = Array.isArray(f.widths) ? f.widths.map(v => Number(v)).filter(v => v > 0) : [];
    if (!lengths.length) {
      [...new Set(lines.map(l => Number(l.len)).filter(v => v > 0))].forEach(v => lengths.push(v));
    }
    if (!widths.length) {
      [...new Set(lines.map(l => Number(l.width)).filter(v => v > 0))].forEach(v => widths.push(v));
    }
    let activeLength = Number(f.activeLength) || 0;
    if (!lengths.includes(activeLength)) activeLength = lengths[0] || 0;
    lengths = activeLength ? [activeLength] : [];
    return {
      type: f.type || '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(f.date || '').trim()) ? String(f.date).trim() : x1KhoLocalToday(),
      material: String(f.material || (lines[0] && lines[0].material) || ''),
      activeLength,
      lengths,
      widths: [...new Set(widths)],
      lines,
      note: String(f.note || ''),
      editBatchId: String(f.editBatchId || ''),
      editId: String(f.editId || '')
    };
  }
  function x1KhoAddExportLine() {
    x1KhoSyncFormFields();
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    f.lines.push({ material: '', width: 0, len: 0, qty: 0, note: '' });
    state.x1KhoExportForm = f;
    renderX1KhoCard();
  }
  function x1KhoRemoveExportLine(index) {
    x1KhoSyncFormFields();
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    const i = Number(index);
    if (Number.isInteger(i) && i >= 0 && i < f.lines.length) f.lines.splice(i, 1);
    if (!f.lines.length) f.lines.push({ material: '', width: 0, len: 0, qty: 0, note: '' });
    state.x1KhoExportForm = f;
    renderX1KhoCard();
  }
  function x1KhoToggleMatrixLength(value) {
    const f = x1KhoSyncMatrixCardsOnly();
    const widths = Array.isArray(f.widths) ? [...f.widths] : [];
    const len = Number(value) || 0;
    if (!len) return;
    f.activeLength = len;
    f.lengths = [len];
    f.widths = widths;
    // Chỉ đổi chiều dài đang hoạt động: giữ mọi line cũ để dữ liệu thẻ dài khác không bị mất.
    // Sync sẽ tìm/ghép lại thẻ hiện tại, không thay thế toàn bộ mảng f.lines.
    state.x1KhoExportForm = f;
    renderX1KhoCard();
  }
  function x1KhoToggleMatrixWidth(value) {
    const f = x1KhoSyncMatrixCardsOnly();
    const lengths = Array.isArray(f.lengths) ? [...f.lengths] : [];
    const widths = Array.isArray(f.widths) ? [...f.widths] : [];
    const width = Number(value) || 0;
    if (!width) return;
    const isRemoving = widths.includes(width);
    f.widths = isRemoving ? widths.filter(v => v !== width) : [...widths, width];
    f.widths.sort((a, b) => a - b);
    f.lengths = lengths;
    f.activeLength = lengths[0] || Number(f.activeLength) || 0;
    if (isRemoving) {
      f.lines = (Array.isArray(f.lines) ? f.lines : []).filter(line => (Number(line?.width) || 0) !== width);
    }
    state.x1KhoExportForm = f;
    renderX1KhoCard();
  }
  function x1KhoLineAvailableQty(material, width, len, summary) {
    const mat = String(material || '').trim();
    const w = Number(width) || 0;
    const l = Number(len) || 0;
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    const broad = ['Vầu', 'Nứa', 'mixed'].includes(mat);
    return groups.reduce((sum, g) => {
      if (!g || g.unit !== 'kg' || (Number(g.qty) || 0) <= 0 ||
          (Number(g.width) || 0) !== w || (Number(g.len) || 0) !== l) return sum;
      if (broad) {
        const category = x1KhoMatCategoryOf(g.material);
        if (mat === 'mixed') {
          return category === 'mixed' ? sum + (Number(g.qty) || 0) : sum;
        }
        return category === mat ? sum + (Number(g.qty) || 0) : sum;
      }
      return String(g.material || '').trim() === mat
        ? sum + (Number(g.qty) || 0)
        : sum;
    }, 0);
  }
  function x1KhoMatCategoryOf(material) {
    const text = String(material || '').trim().toLowerCase();
    if (!text) return '';
    const isVau = /vầu|vau/.test(text);
    const isNua = /nứa|nua/.test(text);
    if (isVau && isNua) return 'mixed';
    if (isVau) return 'Vầu';
    if (isNua) return 'Nứa';
    if (/^(mixed|trộn|hỗn hợp)$/i.test(text)) return 'mixed';
    return String(material || '').trim();
  }
  function x1KhoMatrixMatchCategory(groupMaterial, category) {
    const cat = String(category || '').trim();
    if (!cat) return false;
    const catOfGroup = x1KhoMatCategoryOf(groupMaterial);
    if (['Vầu', 'Nứa', 'mixed'].includes(cat)) return catOfGroup === cat;
    return String(groupMaterial || '').trim() === cat;
  }
  function x1KhoMatrixKinds(category, width, len, summary) {
    const matCategory = String(category || '').trim();
    const w = Number(width) || 0;
    const l = Number(len) || 0;
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    const kindDef = kind => {
      const k = String(kind || '').trim();
      const key = k.toLowerCase();
      if (key === 'a1') return { id: 'A1', label: 'A1' };
      if (key === 'a') return { id: 'A', label: 'A' };
      if (key === 'b' || key === 'bnont') return { id: 'B', label: 'B' };
      if (key === 'bau' || k === 'Cắt đầu') return { id: 'bau', label: 'Cắt đầu' };
      if (key === 'nonbt' || k === 'Bánh tẻ') return { id: 'nonbt', label: 'Bánh tẻ' };
      if (k === 'KL Bó' || k === 'kl bo' || key === 'klbo') return { id: 'klbo', label: 'KL Bó' };
      if (k === 'KL Loại' || k === 'kl loại' || k === 'klloai') return { id: 'klloai', label: 'KL Loại' };
      if (key === 'bo' || k === 'Bó xô') return { id: 'bo', label: 'Bó xô' };
      if (key === 'loai' || k === 'Loại') return { id: 'loai', label: 'Loại' };
      return null;
    };
    const found = new Map();
    groups.forEach(g => {
      if (g && g.unit === 'kg' && (Number(g.qty) || 0) > 0 &&
          x1KhoMatrixMatchCategory(g.material, matCategory) &&
          (Number(g.width) || 0) === w && (Number(g.len) || 0) === l) {
        const def = kindDef(g.kind);
        if (!def) return;
        const qty = (Number(g.qty) || 0);
        found.set(def.id, { id: def.id, label: def.label, qty: (found.get(def.id)?.qty || 0) + qty });
      }
    });
    return [...found.values()];
  }
  function x1KhoMatrixMaterial(summary) {
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    const stock = groups.filter(g => g && g.unit === 'kg' && (Number(g.qty) || 0) > 0);
    const categories = stock.map(g => x1KhoMatCategoryOf(g.material)).filter(Boolean);
    const hasVau = stock.some(g => x1KhoMatCategoryOf(g.material) === 'Vầu');
    const hasNua = stock.some(g => x1KhoMatCategoryOf(g.material) === 'Nứa');
    if (hasVau || hasNua) {
      return [...(hasVau ? ['Vầu'] : []), ...(hasNua ? ['Nứa'] : [])];
    }
    const hasMixed = categories.includes('mixed');
    if (hasMixed) return ['mixed'];
    return [...new Set(stock.map(g => String(g.material || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'vi'));
  }
  function x1KhoMatrixWidth(category, summary) {
    const cat = String(category || '').trim();
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    return [...new Set(groups.filter(g => g && g.unit === 'kg' && (Number(g.qty) || 0) > 0 &&
      x1KhoMatrixMatchCategory(g.material, cat)).map(g => Number(g.width) || 0).filter(v => v > 0))]
      .sort((a, b) => a - b);
  }
  function x1KhoMatrixLen(category, summary) {
    const cat = String(category || '').trim();
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    return [...new Set(groups.filter(g => g && g.unit === 'kg' && (Number(g.qty) || 0) > 0 &&
      x1KhoMatrixMatchCategory(g.material, cat)).map(g => Number(g.len) || 0).filter(v => v > 0))]
      .sort((a, b) => a - b);
  }
  function x1KhoSetMatrixMaterial(value) {
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    if (!f.type) return;
    const next = String(value || '').trim();
    if (String(f.material || '') === next && Array.isArray(f.lengths) && f.lengths.length &&
        Array.isArray(f.widths) && f.widths.length) {
      state.x1KhoExportForm = f;
      return;
    }
    f.material = next;
    if (next) {
      const editBatchId = String(f.editBatchId || '').trim();
      const editId = String(f.editId || '').trim();
      const summary = editBatchId || editId
        ? x1WarehouseStockSummary(editBatchId, editId)
        : x1WarehouseStockSummary();
      const lengths = x1KhoMatrixLen(next, summary);
      const firstLength = lengths[0] || 0;
      const widths = firstLength
        ? x1KhoMatrixWidth(next, summary).filter(w =>
            (summary?.groups || []).some(g => g && g.unit === 'kg' &&
              (Number(g.qty) || 0) > 0 &&
              x1KhoMatrixMatchCategory(g.material, next) &&
              (Number(g.len) || 0) === firstLength &&
              (Number(g.width) || 0) === w))
        : [];
      f.lengths = firstLength ? [firstLength] : [];
      f.activeLength = firstLength;
      f.widths = widths;
    } else {
      f.activeLength = 0;
      f.lengths = [];
      f.widths = [];
    }
    f.lines = [{ material: next, width: 0, len: 0, qty: 0, classes: {}, note: '' }];
    state.x1KhoExportForm = f;
    renderX1KhoCard();
  }
  function x1KhoExportFormHtml() {
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    state.x1KhoExportForm = f;
    const editBatchId = String(f.editBatchId || '').trim();
    const editId = String(f.editId || '').trim();
    const summary = editBatchId || editId
      ? x1WarehouseStockSummary(editBatchId, editId)
      : x1WarehouseStockSummary();
    const groups = (summary && Array.isArray(summary.groups) ? summary.groups : [])
      .filter(g => g && g.unit === 'kg' && (Number(g.qty) || 0) > 0);
    // SỬA LỖI "BẤM NÚT KHÔNG CÓ TÁC DỤNG": trạng thái mở/đóng phải dựa theo STATE
    // (trước đây đọc `#x1-kho-export-form.classList.contains('show')` — element bị innerHTML
    // dựng lại mỗi lần render nên không bao giờ có class 'show' ⇒ form không bao giờ mở).
    const isOpen = !!f.type;
    // SỬA LỖI 3: options nguyên liệu phải lấy từ TỒN KHO THỰC (groups — srcType thật như
    // "Vầu thanh không cạo"), không lấy từ lịch sử xuất/cứng 'Vầu'/'Nứa' — chọn option nào
    // cũng không khớp material của tồn ⇒ luôn báo "Không đủ tồn".
    const materials = x1KhoMatrixMaterial(summary);
    f.material = materials.includes(f.material)
      ? f.material
      : (materials.includes(x1KhoMatCategoryOf(f.material)) ? x1KhoMatCategoryOf(f.material) : '');
    if (!f.material) {
      f.lengths = [];
      f.widths = [];
      f.lines.forEach(line => {
        line.material = '';
        line.width = 0;
        line.len = 0;
      });
    }
    f.lines.forEach(line => {
      const lineCat = x1KhoMatCategoryOf(line.material);
      line.material = materials.includes(lineCat) ? lineCat
        : (materials.includes(String(line.material || '').trim()) ? String(line.material).trim() : '');
      const w = Number(line.width) || 0;
      const l = Number(line.len) || 0;
      const sizeExists = line.material
        ? groups.some(g => x1KhoMatrixMatchCategory(g.material, line.material) &&
          (Number(g.width) || 0) === w && (Number(g.len) || 0) === l)
        : false;
      if (!sizeExists) {
        line.width = 0;
        line.len = 0;
      }
    });
    state.x1KhoExportForm = f;
    let totalKg = 0;
    f.lines.forEach(line => {
      const classQty = line.classes && typeof line.classes === 'object'
        ? Object.values(line.classes).reduce((sum, v) => sum + (Number(v) || 0), 0) : 0;
      totalKg += classQty > 0 ? classQty : (Number(line.qty) > 0 ? Number(line.qty) : 0);
    });
    return isOpen ? `<div class="x1-kho-export-form show" id="x1-kho-export-form">
      <div class="x1-kho-export-head">
        <span class="x1-kho-export-type ${f.type === 'xuat' ? 'is-xuat' : 'is-tieu-huy'}">${f.type === 'xuat' ? '📤 Xuất hàng' : '🗑️ Tiêu hủy'}</span>
        <button class="x1-kho-export-close" title="Đóng" data-x1-kho-export-close>×</button>
      </div>
      <div class="x1-kho-export-date-zone form-group">
        <label for="x1-kho-export-date">Ngày xuất/tiêu hủy</label>
        <input type="date" id="x1-kho-export-date" class="form-control" value="${escapeHTML(f.date)}">
      </div>
      <div class="x1-kho-matrix-declare">
        <div class="form-group x1-kho-matrix-material-zone">
          <label>Loại nguyên liệu</label>
          <select id="x1-kho-export-material" data-x1-kho-matrix-material class="form-control">
            <option value="">-- Chọn loại nguyên liệu --</option>
            ${materials.map(m => `<option value="${escapeHTML(m)}" ${f.material === m ? 'selected' : ''}>${escapeHTML(m)}</option>`).join('')}
          </select>
          <select id="x1-kho-export-size" hidden>
            <option value="">--</option>
            ${[...new Set(groups.map(g => `${Number(g.width) || 0}|${Number(g.len) || 0}`))]
              .map(sz => `<option value="${sz}" ${`${Number(f.lines[0]?.width) || 0}|${Number(f.lines[0]?.len) || 0}` === sz ? 'selected' : ''}>${sz}</option>`).join('')}
          </select>
          <input id="x1-kho-export-qty" type="hidden" value="${Number(f.lines[0]?.qty) || 0}">
          <input id="x1-kho-export-note" type="hidden" value="${escapeHTML(f.lines[0]?.note || '')}">
        </div>
        ${(() => {
          const stockLengths = f.material ? x1KhoMatrixLen(f.material, summary) : [];
          const stockWidths = f.material ? x1KhoMatrixWidth(f.material, summary) : [];
          const fallbackLengths = f.material
            ? [...new Set(groups.filter(g =>
                x1KhoMatrixMatchCategory(g.material, f.material)
              ).map(g => Number(g.len) || 0).filter(v => v > 0))]
                .sort((a, b) => a - b)
            : [];
          const fallbackWidths = f.material
            ? [...new Set(groups.filter(g =>
                x1KhoMatrixMatchCategory(g.material, f.material)
              ).map(g => Number(g.width) || 0).filter(v => v > 0))]
                .sort((a, b) => a - b)
            : [];
          const lengths = stockLengths.length ? stockLengths : fallbackLengths;
          const widths = stockWidths.length ? stockWidths : fallbackWidths;
              if (!f.activeLength && lengths.length) f.activeLength = lengths[0];
              if (f.activeLength) f.lengths = [f.activeLength];
              state.x1KhoExportForm = f;
              return `<div class="x1-kho-matrix-picker">
                <div class="x1-kho-matrix-length-zone"><strong>Chiều dài</strong><div class="x1-kho-chip-row">${lengths.map(v => `<button type="button" class="x1-kho-chip ${f.activeLength === v ? 'is-on' : ''}" data-x1-kho-matrix-length="${v}" aria-pressed="${f.activeLength === v}">${v} mm</button>`).join('') || '<span class="x1-kho-chip-empty">Chưa có chiều dài</span>'}</div></div>
                <div class="x1-kho-matrix-width-zone"><strong>Bản rộng</strong><div class="x1-kho-chip-row">${widths.map(v => `<button type="button" class="x1-kho-chip ${f.widths.includes(v) ? 'is-on' : ''}" data-x1-kho-matrix-width="${v}" aria-pressed="${f.widths.includes(v)}">${v} ly</button>`).join('') || '<span class="x1-kho-chip-empty">Chưa có bản rộng</span>'}</div></div>
          </div>`;
        })()}
      </div>
      <div class="x1-kho-export-lines x1-kho-matrix-grid" style="--x1-kho-width-count: ${f.widths.length};">
        ${(() => {
          if (!f.material) return '<div class="x1-kho-detail-empty">Chọn loại nguyên liệu để hiện chiều dài và bản rộng.</div>';
          if (!f.lengths.length || !f.widths.length) return '<div class="x1-kho-detail-empty">Chọn ít nhất một chiều dài và một bản rộng để tạo thẻ.</div>';
          const len = f.activeLength || f.lengths[0];
          const activeLengths = f.activeLength ? [f.activeLength] : (f.lengths[0] ? [f.lengths[0]] : []);
          const title = `<div class="x1-kho-matrix-grid-active"><strong>${len} mm</strong><span>Đang xem chiều dài · nhập bản rộng bên dưới</span></div>`;
          const head = `<div class="x1-kho-matrix-grid-head">${f.widths.map(width => `<strong>${width} ly</strong>`).join('')}</div>`;
          const rows = activeLengths.map((len, lenIndex) => {
            const cells = f.widths.map((width, widthIndex) => {
              const kinds = x1KhoMatrixKinds(f.material, width, len, summary);
              if (!kinds.length) return '<div class="x1-kho-matrix-grid-cell is-empty"></div>';
              const line = f.lines.find(l => Number(l.len) === len && Number(l.width) === width) || { width, len, classes: {}, qty: 0, note: '' };
              const available = x1KhoLineAvailableQty(f.material, width, len, summary);
              const classInputs = kinds.map(c =>
                `<label class="x1-kho-class-input"><span>${escapeHTML(c.label)} · Tồn ${fmtKg(c.qty)} kg</span><input type="number" min="0" step="any" data-x1-kho-matrix-class="${escapeHTML(c.id)}" data-x1-kho-matrix-width="${width}" data-x1-kho-matrix-length="${len}" value="${Number(line.classes && line.classes[c.id]) || 0}" title="${escapeHTML(c.label)}"></label>`
              ).join('');
              const sumClass = Object.values(line.classes || {}).reduce((sum, v) => sum + (Number(v) || 0), 0) || (Number(line.qty) || 0);
              const hidden = lenIndex === 0 && widthIndex === 0
                ? `<select id="x1-kho-export-size" hidden data-x1-kho-matrix-size><option value="${width}|${len}" selected>${width}|${len}</option></select><input id="x1-kho-export-qty" type="hidden" value="${sumClass}"><input id="x1-kho-export-note" type="hidden" value="${escapeHTML(line.note || '')}">`
                : '';
              return `<article class="x1-kho-matrix-card x1-kho-matrix-grid-cell" data-x1-kho-matrix-card="${width}|${len}">
                <div class="x1-kho-matrix-card-head"><strong>${width} ly × ${len} mm</strong><span>Tồn ${fmtKg(available)} kg</span></div>
                <div class="x1-kho-matrix-classes">${classInputs}</div>
                <div class="x1-kho-matrix-card-foot"><span>Tổng thẻ: <strong>${fmtKg(sumClass)} kg</strong></span><input type="text" class="form-control" data-x1-kho-matrix-note="${width}|${len}" value="${escapeHTML(line.note || '')}" placeholder="Ghi chú thẻ"></div>
                ${hidden}
              </article>`;
            }).join('');
            return `<div class="x1-kho-matrix-grid-row">${cells}</div>`;
          }).join('');
          return title + head + rows;
        })()}
      </div>
      <div class="x1-kho-export-add-row">
        <div class="x1-kho-export-totals">Tổng dòng: <strong data-x1-kho-export-line-count>${f.lengths.length * f.widths.length}</strong> · Tổng kg: <strong data-x1-kho-export-total-kg>${fmtKg(totalKg)}</strong> kg</div>
      </div>
      <div class="x1-kho-export-actions">
        <button type="button" class="btn btn-outline" data-x1-kho-export-cancel>Hủy</button>
        <button type="button" class="btn btn-primary" data-x1-kho-export-save>Lưu phiếu</button>
      </div>
    </div>` : `<div class="x1-kho-export-toolbar">
      <button type="button" class="btn btn-success" data-x1-kho-export-open="xuat"><i data-lucide="send"></i> Xuất hàng</button>
      <button type="button" class="btn btn-danger" data-x1-kho-export-open="tieu-huy"><i data-lucide="trash-2"></i> Tiêu hủy</button>
    </div>`;
  }
  function x1KhoExportHistoryHtml() {
    const list = (state.x1KhoExports || []).slice();
    if (!list.length) return '';
    const batchMap = new Map();
    list.forEach(e => {
      const key = e.batchId ? `batch:${e.batchId}` : `legacy:${e.id || ''}`;
      if (!batchMap.has(key)) batchMap.set(key, { batchId: e.batchId || '', legacyId: e.batchId ? '' : (e.id || ''), rows: [] });
      batchMap.get(key).rows.push(e);
    });
    const batches = [...batchMap.values()].sort((a, b) => {
      const ad = String(a.rows[0]?.date || '');
      const bd = String(b.rows[0]?.date || '');
      return bd.localeCompare(ad);
    });
    return `<div class="x1-kho-history-wrap">
      <div class="x1-kho-history-head">Lịch sử xuất kho</div>
      <table class="data-table x1-kho-history-table">
        <thead><tr><th>Ngày</th><th>Loại giao dịch</th><th>Nguyên liệu</th><th>Kích thước</th><th class="text-right">Khối lượng</th><th>Ghi chú</th><th>Thao tác</th></tr></thead>
        <tbody>${batches.map(batch => {
          const rows = batch.rows;
          const first = rows[0] || {};
          const types = [...new Set(rows.map(e => e.type))];
          const cls = types.length === 1 && types[0] === 'xuat' ? 'is-xuat' : 'is-tieu-huy';
          const label = types.length === 1 ? (types[0] === 'xuat' ? 'Xuất hàng' : 'Tiêu hủy') : 'Xuất / Tiêu hủy';
          const materials = [...new Set(rows.map(e => e.material).filter(Boolean))];
          const sizes = [...new Set(rows.map(e => e.width && e.len ? `${e.width} ly × ${e.len} mm` : '—'))];
          const notes = [...new Set(rows.map(e => String(e.note || '').trim()).filter(Boolean))];
          const qty = rows.reduce((sum, e) => sum + (Number(e.qty) || 0), 0);
          const action = batch.batchId
            ? `<button class="btn btn-sm btn-outline" title="Sửa phiếu" data-x1-kho-export-edit-batch="${escapeHTML(batch.batchId)}"><i data-lucide="pencil"></i> Sửa</button>
               <button class="btn btn-sm btn-outline" title="Hoàn tác toàn bộ phiếu" data-x1-kho-export-undo="${escapeHTML(batch.batchId)}">Hoàn tác</button>
               <button class="btn btn-sm btn-danger" title="Hủy/xóa toàn bộ phiếu" data-x1-kho-export-delete-batch="${escapeHTML(batch.batchId)}"><i data-lucide="trash-2"></i> Hủy/Xóa</button>`
            : `<button class="btn btn-sm btn-outline" title="Sửa phiếu" data-x1-kho-export-edit="${escapeHTML(batch.legacyId || '')}"><i data-lucide="pencil"></i> Sửa</button>
               <button class="btn btn-sm btn-danger" title="Xóa" data-x1-kho-export-delete="${escapeHTML(batch.legacyId || '')}"><i data-lucide="trash-2"></i> Hủy/Xóa</button>`;
          return `<tr>
            <td data-label="Ngày">${formatDateDDMMYY(first.date)}</td>
            <td data-label="Loại"><span class="x1-kho-history-chip ${cls}">${label}</span></td>
            <td data-label="Nguyên liệu">${escapeHTML(materials.join(', ') || '—')}</td>
            <td data-label="Kích thước">${escapeHTML(sizes.join(', ') || '—')}</td>
            <td class="text-right" data-label="Khối lượng"><strong>${fmtKg(qty)} kg</strong></td>
            <td data-label="Ghi chú">${escapeHTML(notes.join(' · ') || '—')}</td>
            <td data-label="Thao tác">${action}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>`;
  }
  function x1KhoSaveExport() {
    const readOnlyReason = x1KhoReadOnlyReason();
    if (readOnlyReason) {
      showToast(readOnlyReason, 'error');
      return;
    }
    x1KhoSyncFormFields();
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    state.x1KhoExportForm = f;
    if (!f.type) { showToast('Vui lòng chọn loại giao dịch.', 'error'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.date || '').trim())) {
      showToast('Vui lòng chọn ngày xuất/tiêu hủy hợp lệ.', 'error');
      return;
    }
    const dateParts = String(f.date).split('-').map(Number);
    const dateCheck = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
    if (dateCheck.getFullYear() !== dateParts[0] || dateCheck.getMonth() !== dateParts[1] - 1 || dateCheck.getDate() !== dateParts[2]) {
      showToast('Vui lòng chọn ngày xuất/tiêu hủy hợp lệ.', 'error');
      return;
    }
    if (!f.lines.length) { showToast('Vui lòng thêm ít nhất một dòng.', 'error'); return; }

    const positiveRows = f.lines.filter(line => {
      const classes = line && line.classes && typeof line.classes === 'object' ? line.classes : {};
      const classQty = Object.values(classes).reduce((sum, v) => sum + (Number(v) || 0), 0);
      return classQty > 0 || (Number(line && line.qty) || 0) > 0;
    });
    if (!positiveRows.length) {
      showToast('Chưa nhập số lượng kg để lưu phiếu.', 'error');
      return;
    }
    const editBatchId = String(f.editBatchId || '').trim();
    const editId = String(f.editId || '').trim();
    const summary = x1WarehouseStockSummary(editBatchId, editId);
    const groups = summary && Array.isArray(summary.groups) ? summary.groups : [];
    const normalizeKind = kind => {
      const k = String(kind || '').trim();
      const key = k.toLowerCase();
      if (key === 'a1') return 'A1';
      if (key === 'a') return 'A';
      if (key === 'b' || key === 'bnont') return 'B';
      if (key === 'bau' || k === 'Cắt đầu') return 'bau';
      if (key === 'nonbt' || k === 'Bánh tẻ') return 'nonbt';
      if (k === 'KL Bó' || k === 'kl bo' || key === 'klbo') return 'klbo';
      if (k === 'KL Loại' || k === 'kl loại' || k === 'klloai') return 'klloai';
      if (key === 'bo' || k === 'Bó xô') return 'bo';
      if (key === 'loai' || k === 'Loại') return 'loai';
      return '';
    };
    const aggregates = new Map();
    for (let i = 0; i < f.lines.length; i++) {
      const line = f.lines[i];
      const material = String(line.material || '').trim();
      const width = Number(line.width) || 0;
      const len = Number(line.len) || 0;
      const classQty = line.classes && typeof line.classes === 'object'
        ? Object.values(line.classes).reduce((sum, v) => sum + (Number(v) || 0), 0) : 0;
      const qty = classQty > 0 ? classQty : (Number(line.qty) || 0);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (!material) { showToast(`Dòng ${i + 1}: vui lòng chọn nguyên liệu.`, 'error'); return; }
      const classes = line.classes && typeof line.classes === 'object' ? line.classes : {};
      const classEntries = Object.entries(classes).filter(([, v]) => (Number(v) || 0) > 0);
      let classInvalid = false;
      if (classEntries.length) {
        classEntries.forEach(([kind, value]) => {
          const kindId = normalizeKind(kind);
          if (!kindId) return;
          const entered = Number(value) || 0;
          if (entered <= 0) return;
          const candidates = groups.filter(g =>
            g && g.unit === 'kg' && (Number(g.qty) || 0) > 0 &&
            x1KhoMatrixMatchCategory(g.material, material) &&
            (Number(g.width) || 0) === width && (Number(g.len) || 0) === len &&
            normalizeKind(g.kind) === kindId);
          if (!candidates.length) {
            showToast(`Dòng ${i + 1}: không tìm thấy tồn loại ${kindId} tại kích thước này.`, 'error');
            classInvalid = true;
            return;
          }
          const exactQty = candidates.reduce((sum, g) => sum + (Number(g.qty) || 0), 0);
          if (entered > exactQty) {
            showToast(`Không đủ tồn loại ${kind}: chỉ còn ${fmtKg(exactQty)} kg.`, 'error');
            classInvalid = true;
            return;
          }
          let remain = entered;
          candidates.forEach(g => {
            if (remain <= 0) return;
            const take = Math.min(remain, Number(g.qty) || 0);
            const exactMaterial = String(g.material || '').trim();
            const key = [exactMaterial, width, len, kindId, 'kg'].join('|');
            const current = aggregates.get(key) || { material: exactMaterial, width, len, kind: kindId, qty: 0, notes: [] };
            current.qty += take;
            if (String(line.note || '').trim()) current.notes.push(String(line.note).trim());
            aggregates.set(key, current);
            remain -= take;
          });
        });
        if (classInvalid) return;
      } else {
        const candidates = groups.filter(g =>
          g && g.unit === 'kg' && (Number(g.qty) || 0) > 0 &&
          x1KhoMatrixMatchCategory(g.material, material) &&
          (Number(g.width) || 0) === width && (Number(g.len) || 0) === len);
        if (!candidates.length) {
          showToast(`Dòng ${i + 1}: không tìm thấy tồn tại kích thước này.`, 'error');
          return false;
        }
        const exactQty = candidates.reduce((sum, g) => sum + (Number(g.qty) || 0), 0);
        if (qty > exactQty) {
          showToast(`Không đủ tồn: chỉ còn ${fmtKg(exactQty)} kg ${material}.`, 'error');
          return false;
        }
        let remain = qty;
        candidates.forEach(g => {
          if (remain <= 0) return;
          const take = Math.min(remain, Number(g.qty) || 0);
          const exactMaterial = String(g.material || '').trim();
          const key = [exactMaterial, width, len, 'kg'].join('|');
          const current = aggregates.get(key) || { material: exactMaterial, width, len, qty: 0, notes: [] };
          current.qty += take;
          if (String(line.note || '').trim()) current.notes.push(String(line.note).trim());
          aggregates.set(key, current);
          remain -= take;
        });
      }
    }

    for (const line of aggregates.values()) {
      const exist = summary.groups.find(g =>
        g.material === line.material &&
        Number(g.width) === line.width &&
        Number(g.len) === line.len &&
        g.unit === 'kg' &&
        (!line.kind || normalizeKind(g.kind) === line.kind));
      const existQty = exist ? (Number(exist.qty) || 0) : 0;
      if (line.qty > existQty) {
        const sizeLabel = line.width > 0 || line.len > 0
          ? ` ${line.width}×${line.len} mm`
          : '';
        showToast(`Không đủ tồn: chỉ còn ${fmtKg(existQty)} kg ${line.material}${sizeLabel}.`, 'error');
        return;
      }
    }

    const now = new Date();
    const createdBy = (state.currentUser && state.currentUser.username) || '—';
    const createdAt = now.toISOString();
    const oldList = (state.x1KhoExports || []).slice();
    const oldRows = editBatchId
      ? oldList.filter(e => e.batchId === editBatchId)
      : editId
        ? oldList.filter(e => e.id === editId)
        : [];
    const legacyOld = editId ? oldRows[0] : null;
    const batchId = editBatchId || (legacyOld && legacyOld.batchId) || ('x1kb-' + now.getTime() + '-' + Math.floor(Math.random() * 100000));
    const records = [];
    const usedOldIds = new Set();
    aggregates.forEach(line => {
      const kind = line.kind || '';
      const key = [String(line.material || '').trim(), Number(line.width) || 0, Number(line.len) || 0, kind, 'kg'].join('|');
      let old = oldRows.find(r => {
        if (usedOldIds.has(r.id)) return false;
        const oldKind = String(r.kind || '').trim();
        const oldKey = [String(r.material || '').trim(), Number(r.width) || 0, Number(r.len) || 0, oldKind, 'kg'].join('|');
        return oldKey === key || (!oldKind &&
          String(r.material || '').trim() === String(line.material || '').trim() &&
          (Number(r.width) || 0) === line.width && (Number(r.len) || 0) === line.len);
      });
      if (old && old.id) usedOldIds.add(old.id);
      records.push({
        id: old && old.id ? old.id : ('x1ke-' + now.getTime() + '-' + Math.floor(Math.random() * 100000)),
        date: f.date,
        type: f.type,
        material: line.material,
        width: line.width,
        len: line.len,
        qty: line.qty,
        unit: 'kg',
        kind: kind,
        note: line.notes.join(' · '),
        createdBy: old && old.createdBy ? old.createdBy : createdBy,
        createdAt: old && old.createdAt ? old.createdAt : createdAt,
        updatedAt: createdAt,
        batchId
      });
    });

    const replacementIds = records.map(r => r.id).filter(Boolean);
    const removedIds = oldRows.map(r => r.id).filter(id => id && !replacementIds.includes(id));
    if (removedIds.length) trackDeleted('x1KhoExports', removedIds);
    const next = editBatchId
      ? oldList.filter(e => e.batchId !== editBatchId).concat(records)
      : editId
        ? oldList.filter(e => e.id !== editId).concat(records)
        : oldList.concat(records);
    if (!x1KhoCommitExportState(next)) {
      if (removedIds.length) untrackDeleted('x1KhoExports', removedIds);
      return;
    }
    if (replacementIds.length) untrackDeleted('x1KhoExports', replacementIds);
    x1KhoCloseExportForm();
    const totalQty = records.reduce((sum, rec) => sum + rec.qty, 0);
    showToast(`Đã lưu phiếu ${f.type === 'xuat' ? 'xuất hàng' : 'tiêu hủy'} ${fmtKg(totalQty)} kg (${records.length} dòng).`, 'success');
  }
  function x1KhoReadOnlyReason() {
    if (typeof window !== 'undefined' && window.__BAMBU_CLOUD_SYNC_FROZEN__ === true) {
      return 'Kho Nan Xưởng 1 đang ở chế độ read-only: đồng bộ đám mây đang đóng băng.';
    }
    if (typeof window !== 'undefined' && window.__BAMBU_RELEASE_READ_ONLY__ === true) {
      return 'Kho Nan Xưởng 1 đang ở chế độ read-only: bản phát hành không khớp.';
    }
    if (state.releaseReadOnly) {
      return 'Kho Nan Xưởng 1 đang ở chế độ read-only: release hiện tại không cho ghi.';
    }
    return '';
  }
  function x1KhoGetValidExportBackup() {
    let raw = null;
    try { raw = localStorage.getItem(X1_KHO_EXPORT_BACKUP_KEY()); } catch (e) { return null; }
    return x1KhoParseArrayRaw(raw);
  }
  function x1KhoRestoreRawLocal(key, raw) {
    try {
      if (raw === null) {
        localStorage.removeItem(key);
        return localStorage.getItem(key) === null;
      }
      if (!safeSetItemWithRecovery(key, raw, 'khôi phục bộ nhớ Kho Nan Xưởng 1')) return false;
      return localStorage.getItem(key) === raw;
    } catch (e) {
      return false;
    }
  }
  function x1KhoVerifyRawKey(key, expectedRaw) {
    try {
      const actual = localStorage.getItem(key);
      return { ok: actual === expectedRaw, actual, error: null };
    } catch (e) {
      return { ok: false, actual: null, error: e };
    }
  }
  function x1KhoCommitExportState(next) {
    const readOnlyReason = x1KhoReadOnlyReason();
    if (readOnlyReason) {
      showToast(readOnlyReason, 'error');
      return false;
    }
    const oldState = (state.x1KhoExports || []).map(rec => ({ ...rec }));
    let oldMainRaw = null;
    let oldBackupRaw = null;
    try { oldMainRaw = localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS); } catch (e) {}
    try { oldBackupRaw = localStorage.getItem(X1_KHO_EXPORT_BACKUP_KEY()); } catch (e) {}

    const mainRaw = JSON.stringify(next);
    try {
      let mismatch = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!safeSetItemWithRecovery(STORAGE_KEY_X1_KHO_EXPORTS, mainRaw, 'phiếu Kho Nan Xưởng 1')) {
          throw new Error('main write failed');
        }

        mismatch = null;
        let eitherReadMatched = false;
        for (let read = 0; read < 2; read++) {
          const verification = x1KhoVerifyRawKey(STORAGE_KEY_X1_KHO_EXPORTS, mainRaw);
          if (verification.ok) {
            eitherReadMatched = true;
            break;
          } else {
            const actualLength = typeof verification.actual === 'string' ? verification.actual.length : 0;
            const actualEqualsOld = verification.actual === oldMainRaw;
            mismatch = { actualLength, actualEqualsOld };
          }
        }
        if (eitherReadMatched) {
          mismatch = null;
          break;
        }
      }
      if (mismatch) {
        throw new Error(`main verify failed (readback mismatch, actualLength=${mismatch.actualLength}, actualEqualsOld=${mismatch.actualEqualsOld})`);
      }
    } catch (e) {
      state.x1KhoExports = oldState;
      const mainRestored = x1KhoRestoreRawLocal(STORAGE_KEY_X1_KHO_EXPORTS, oldMainRaw);
      const backupRestored = x1KhoRestoreRawLocal(X1_KHO_EXPORT_BACKUP_KEY(), oldBackupRaw);
      const errorMessage = e && e.message ? e.message : String(e);
      const errorName = e && e.name ? e.name : 'Error';
      console.error('[Kho Nan Xưởng 1] Commit chính thất bại:', { message: errorMessage, name: errorName }, e);
      const report = reportStorageFailure('phiếu Kho Nan Xưởng 1', STORAGE_KEY_X1_KHO_EXPORTS, e);
      if (!mainRestored || !backupRestored) {
        showToast(`Không lưu phiếu Kho Nan: khôi phục hoặc verify localStorage thất bại (${errorName}: ${errorMessage}). Trạng thái bộ nhớ máy có thể không khớp; không có thay đổi nào được áp dụng.`, 'error');
      } else {
        showToast(`${report} (${errorName}: ${errorMessage})`, 'error');
      }
      return false;
    }

    const backupRaw = JSON.stringify(next);
    try {
      if (!safeSetItemWithRecovery(X1_KHO_EXPORT_BACKUP_KEY(), backupRaw, 'bản dự phòng Kho Nan Xưởng 1')) {
        throw new Error('backup write failed');
      }
      if (localStorage.getItem(X1_KHO_EXPORT_BACKUP_KEY()) !== backupRaw) throw new Error('backup verify failed');
    } catch (e) {
      const errorMessage = e && e.message ? e.message : String(e);
      const errorName = e && e.name ? e.name : 'Error';
      console.warn('[Kho Nan Xưởng 1] Ghi bản dự phòng thất bại; commit chính vẫn được giữ:', { message: errorMessage, name: errorName }, e);
    }

    state.x1KhoExports = next.map(rec => ({ ...rec }));
    logDataChange(['x1KhoExports']);
    if (state.fileStorage && state.fileStorage.connected) { storageModule().then(m => m && m.writeDataToFile()).catch(() => {}); }
    firePushSync();
    renderX1KhoCard();
    return true;
  }
  // ── ĐỒNG BỘ Ô NHẬP FORM XUẤT KHO VÀO STATE ──
  // Form bị innerHTML dựng lại mỗi lần renderAll (đồng bộ mây 2 phút/lần…) — nếu không ghi
  // ngay lựa chọn vào state thì chọn xong bị vẽ lại là mất. Uỷ nhiệm change/input từ events.js.
  function x1KhoSyncMatrixCardsOnly() {
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    if (!f.type) return f;
    const dateInput = document.getElementById('x1-kho-export-date');
    if (dateInput) f.date = dateInput.value || x1KhoLocalToday();
    const matrixMat = document.querySelector('[data-x1-kho-matrix-material]');
    if (matrixMat) f.material = matrixMat.value;
    const cards = document.querySelectorAll('[data-x1-kho-matrix-card]');
    const merged = new Map();
    (f.lines || []).forEach(line => {
      if (!line) return;
      const key = `${Number(line.width) || 0}|${Number(line.len) || 0}`;
      if (key !== '0|0') merged.set(key, { ...line });
    });
    if (cards && cards.length) {
      cards.forEach(card => {
        const key = card.getAttribute('data-x1-kho-matrix-card') || '';
        const [width, len] = key.split('|').map(Number);
        if (!width || !len) return;
        const classes = {};
        card.querySelectorAll('[data-x1-kho-matrix-class]').forEach(input => {
          classes[input.getAttribute('data-x1-kho-matrix-class')] = Number(input.value) || 0;
        });
        const noteInput = card.querySelector(`[data-x1-kho-matrix-note="${key}"]`);
        const old = f.lines.find(line => Number(line.width) === width && Number(line.len) === len);
        const qty = Object.values(classes).reduce((sum, v) => sum + (Number(v) || 0), 0);
        merged.set(key, {
          ...(old || {}),
          material: f.material,
          width,
          len,
          qty,
          classes,
          note: noteInput ? noteInput.value : (old ? old.note : '')
        });
      });
    }
    f.lines = [...merged.values()];
    state.x1KhoExportForm = f;
    return f;
  }
  function x1KhoBindMatrixChipEvents() {
    document.querySelectorAll('button[data-x1-kho-matrix-length]').forEach(button => {
      const clone = button.cloneNode(true);
      clone.addEventListener('click', e => {
        e.stopPropagation();
        x1KhoToggleMatrixLength(clone.getAttribute('data-x1-kho-matrix-length'));
      });
      button.replaceWith(clone);
    });
    document.querySelectorAll('button[data-x1-kho-matrix-width]').forEach(button => {
      const clone = button.cloneNode(true);
      clone.addEventListener('click', e => {
        e.stopPropagation();
        x1KhoToggleMatrixWidth(clone.getAttribute('data-x1-kho-matrix-width'));
      });
      button.replaceWith(clone);
    });
  }
  function x1KhoSyncFormFields() {
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    if (!f.type) return;
    const dateInput = document.getElementById('x1-kho-export-date');
    if (dateInput) f.date = dateInput.value || f.date;
    const matrixMat = document.querySelector('[data-x1-kho-matrix-material]');
    if (matrixMat) f.material = matrixMat.value;
    const matrixCards = document.querySelectorAll('[data-x1-kho-matrix-card]');
    if (matrixCards && matrixCards.length) {
      x1KhoSyncMatrixCardsOnly();
      return;
    }
    const rows = document.querySelectorAll('.x1-kho-export-line');
    if (rows && rows.length) {
      f.lines = [];
      rows.forEach((row, index) => {
        const mat = row.querySelector(`[data-x1-kho-export-line-material="${index}"]`) ||
          row.querySelector('#x1-kho-export-material');
        const size = row.querySelector(`[data-x1-kho-export-line-size="${index}"]`) ||
          row.querySelector('#x1-kho-export-size');
        const qty = row.querySelector(`[data-x1-kho-export-line-qty="${index}"]`) ||
          row.querySelector('#x1-kho-export-qty');
        const note = row.querySelector(`[data-x1-kho-export-line-note="${index}"]`) ||
          row.querySelector('#x1-kho-export-note');
        let width = 0;
        let len = 0;
        if (size && size.value) {
          const parts = String(size.value).split('|').map(Number);
          width = Number.isFinite(parts[0]) ? parts[0] : 0;
          len = Number.isFinite(parts[1]) ? parts[1] : 0;
        }
        f.lines.push({
          material: mat ? mat.value : '',
          width,
          len,
          qty: qty ? (Number(qty.value) || 0) : 0,
          note: note ? note.value : ''
        });
      });
    } else {
      // DOM fallback cho caller/test cũ chưa render danh sách dòng.
      const mat = document.getElementById('x1-kho-export-material');
      if (f.lines.length === 1) {
        if (mat && mat.value) f.lines[0].material = mat.value;
        const size = document.getElementById('x1-kho-export-size');
        if (size && size.value) {
          const [w, l] = String(size.value).split('|').map(Number);
          if (Number.isFinite(w)) f.lines[0].width = w;
          if (Number.isFinite(l)) f.lines[0].len = l;
        }
        const qty = document.getElementById('x1-kho-export-qty');
        if (qty) f.lines[0].qty = Number(qty.value) || 0;
        const note = document.getElementById('x1-kho-export-note');
        if (note) f.lines[0].note = note.value;
        f.note = f.lines[0].note;
      }
    }
    if (!f.lines.length) f.lines.push({ material: '', width: 0, len: 0, qty: 0, note: '' });
    state.x1KhoExportForm = f;
  }
  function x1KhoUpdateExportTotals() {
    x1KhoSyncFormFields();
    const f = x1KhoNormalizeExportForm(state.x1KhoExportForm);
    const total = f.lines.reduce((sum, line) => sum + (
      (() => {
        const classQty = line.classes && typeof line.classes === 'object'
          ? Object.values(line.classes).reduce((s,v) => s + (Number(v) || 0), 0) : 0;
        return classQty > 0 ? classQty : (Number(line.qty) > 0 ? Number(line.qty) : 0);
      })()
    ), 0);
    if (typeof document === 'undefined' || !document) return;
    const countEl = document.querySelector('[data-x1-kho-export-line-count]');
    const totalEl = document.querySelector('[data-x1-kho-export-total-kg]');
    if (countEl) countEl.textContent = String(f.lines.length);
    if (totalEl) totalEl.textContent = fmtKg(total);
    const editBatchId = String(f.editBatchId || '').trim();
    const editId = String(f.editId || '').trim();
    const summary = editBatchId || editId
      ? x1WarehouseStockSummary(editBatchId, editId)
      : x1WarehouseStockSummary();
    const groups = (summary && Array.isArray(summary.groups) ? summary.groups : [])
      .filter(g => g && g.unit === 'kg' && (Number(g.qty) || 0) > 0);
    f.lines.forEach(line => {
      const mat = String(line.material || '').trim();
      const materials = [...new Set(groups.map(g => String(g.material || '').trim()).filter(Boolean))];
      if (!materials.includes(mat)) {
        line.material = '';
        line.width = 0;
        line.len = 0;
        return;
      }
      const sizeExists = groups.some(g =>
        String(g.material || '').trim() === mat &&
        (Number(g.width) || 0) === (Number(line.width) || 0) &&
        (Number(g.len) || 0) === (Number(line.len) || 0));
      if (!sizeExists) {
        line.width = 0;
        line.len = 0;
      }
    });
    state.x1KhoExportForm = f;
    f.lines.forEach((line, index) => {
      const sizeSelect = document.querySelector(`[data-x1-kho-export-line-size="${index}"]`);
      if (!sizeSelect) return;
      const current = sizeSelect.value;
      const sizes = line.material
        ? [...new Set(groups.filter(g =>
          String(g.material || '').trim() === line.material &&
          (Number(g.qty) || 0) > 0
        ).map(g => `${Number(g.width) || 0}|${Number(g.len) || 0}`))]
        : [];
      if (sizes.length) {
        sizeSelect.innerHTML = `<option value="">-- Chọn kích thước --</option>` + sizes.map(sz => {
          const [w, l] = sz.split('|');
          const avail = x1KhoLineAvailableQty(line.material, w, l, summary);
          const label = (Number(w) > 0 && Number(l) > 0)
            ? `${w} ly × ${l} mm — còn ${fmtKg(avail)} kg`
            : 'Không kích thước (Bó xô / khác)';
          return `<option value="${sz}" ${current === sz ? 'selected' : ''}>${label}</option>`;
        }).join('');
      }
    });
    f.lines.forEach((line, index) => {
      const available = x1KhoLineAvailableQty(line.material, line.width, line.len, summary);
      const qty = Number(line.qty) || 0;
      const over = qty > available ? qty - available : 0;
      const badge = document.querySelector(`[data-x1-kho-export-available="${index}"]`);
      if (badge) {
        badge.textContent = over > 0
          ? `Vượt tồn: ${fmtKg(over)} kg`
          : `Tồn hiện tại: ${fmtKg(available)} kg`;
        badge.classList.toggle('is-over', over > 0);
      }
    });
  }
  function x1KhoDeleteExport(id) {
    if (x1KhoReadOnlyReason()) {
      showToast(x1KhoReadOnlyReason(), 'error');
      return;
    }
    if (!confirm('Bạn chắc chắn muốn xóa giao dịch này? Số lượng sẽ được hoàn trả vào tồn kho.')) return;
    trackDeleted('x1KhoExports', [id].filter(Boolean));
    const next = (state.x1KhoExports || []).filter(e => e.id !== id);
    if (x1KhoCommitExportState(next)) {
      showToast('Đã xóa giao dịch xuất kho.', 'success');
    } else {
      untrackDeleted('x1KhoExports', [id].filter(Boolean));
    }
  }
  function x1KhoDeleteExportBatch(batchId) {
    if (x1KhoReadOnlyReason()) {
      showToast(x1KhoReadOnlyReason(), 'error');
      return;
    }
    if (!batchId) return;
    if (!confirm('Bạn chắc chắn muốn hủy/xóa toàn bộ phiếu này? Tồn kho sẽ được hoàn trả.')) return;
    const ids = (state.x1KhoExports || []).filter(e => e.batchId === batchId).map(e => e.id).filter(Boolean);
    trackDeleted('x1KhoExports', ids);
    const next = (state.x1KhoExports || []).filter(e => e.batchId !== batchId);
    if (x1KhoCommitExportState(next)) {
      showToast('Đã hủy/xóa toàn bộ phiếu.', 'success');
    } else {
      untrackDeleted('x1KhoExports', ids);
    }
  }
  function x1KhoUndoExportBatch(batchId) {
    if (x1KhoReadOnlyReason()) {
      showToast(x1KhoReadOnlyReason(), 'error');
      return;
    }
    if (!batchId) return;
    const ids = (state.x1KhoExports || []).filter(e => e.batchId === batchId).map(e => e.id).filter(Boolean);
    trackDeleted('x1KhoExports', ids);
    const next = (state.x1KhoExports || []).filter(e => e.batchId !== batchId);
    if (x1KhoCommitExportState(next)) {
      showToast('Đã hoàn tác toàn bộ phiếu.', 'success');
    } else {
      untrackDeleted('x1KhoExports', ids);
    }
  }
  function x1KhoRestoreLastExportBackup() {
    if (x1KhoReadOnlyReason()) {
      showToast(x1KhoReadOnlyReason(), 'error');
      return;
    }
    const backup = x1KhoGetValidExportBackup();
    if (!backup) {
      showToast('Không có bản xuất kho gần nhất hợp lệ để khôi phục.', 'error');
      return;
    }
    if (!confirm('Khôi phục bản gần nhất của phiếu Kho Nan Xưởng 1?')) return;

    const oldState = (state.x1KhoExports || []).map(rec => ({ ...rec }));
    let oldMainRaw = null;
    try { oldMainRaw = localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS); } catch (e) {}
    try {
      const nextRaw = JSON.stringify(backup);
      localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, nextRaw);
      if (localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS) !== nextRaw) throw new Error('verify failed');
    } catch (e) {
      state.x1KhoExports = oldState;
      x1KhoRestoreRawLocal(STORAGE_KEY_X1_KHO_EXPORTS, oldMainRaw);
      showToast('Không khôi phục được bản gần nhất: ghi hoặc verify localStorage thất bại.', 'error');
      return;
    }
    state.x1KhoExports = backup.map(rec => ({ ...rec }));
    untrackDeleted('x1KhoExports', backup.map(rec => rec && rec.id).filter(Boolean));
    logDataChange(['x1KhoExports']);
    if (state.fileStorage && state.fileStorage.connected) { storageModule().then(m => m && m.writeDataToFile()).catch(() => {}); }
    firePushSync();
    renderX1KhoCard();
    showToast('Đã khôi phục bản xuất kho gần nhất.', 'success');
  }
  function x1LocThanhReadLengthRows() {
    const box = document.getElementById('x1-loc-thanh-length-rows');
    if (!box) return [];
    const rows = [];
    (box.querySelectorAll('.x1-lt-row') || []).forEach(row => {
      const len = Number(row.querySelector('[data-x1-lt-len]')?.value);
      const kg = parseX1MatrixValue(row.querySelector('[data-x1-lt-kg]')?.value);
      if (Number.isFinite(len) && len > 0 && kg > 0) rows.push({ len: Math.round(len), kg });
    });
    return rows;
  }
  function syncX1LocThanhMode() {
    const mode = x1LocThanhModeOf();
    const locThanh = mode === 'loc-thanh';
    const boXo = mode === 'bo-xo';
    const wrap = document.getElementById('x1-loc-thanh-length-wrap');
    const okRow = document.getElementById('x1-loc-thanh-okrow');
    const matrixTitle = document.getElementById('x1-loc-thanh-matrix-title');
    const matrixNote = document.getElementById('x1-loc-thanh-matrix-note');
    if (wrap) { wrap.hidden = !(locThanh || boXo); wrap.style.display = (locThanh || boXo) ? '' : 'none'; }
    if (matrixTitle) matrixTitle.textContent = locThanh ? 'Ma trận khối lượng lọc thanh' : 'Ma trận khối lượng bó xô';
    if (matrixNote) matrixNote.textContent = locThanh
      ? 'Mỗi kích thước bật được 0/1/nhiều bản rộng (6/11/13/15/21 ly) — nhập khối lượng theo từng phân loại.'
      : 'Mỗi kích thước bật được 0/1/nhiều bản rộng (6/11/13/15/21 ly) — chỉ nhập KL Bó và KL Loại.';
    if (okRow) {
      okRow.hidden = locThanh || boXo; okRow.style.display = (locThanh || boXo) ? 'none' : '';
      // Nhánh ma trận không nhập KL thành phẩm/loại ở ô tổng — xoá số cũ kẹt khi chuyển sang Lọc thanh
      if (locThanh) {
        const o = document.getElementById('x1-loc-thanh-ok'), l = document.getElementById('x1-loc-thanh-loai');
        if (o) o.value = ''; if (l) l.value = '';
      }
    }
    if (locThanh || boXo) {
      const editId = state.x1LocThanhEditId || null;
      const rec = editId ? (state.xuong1LocThanhRecords || []).find(r => r.id === editId) : null;
      x1LtTicketSyncActiveFromDom();
      x1LtTicketEnsure(rec);
      x1LtTicketRenderWorkspace();
    } else {
      ltMatrixUi = false;
      ltMatrixLegacyUi = false;
      const addBtn = document.getElementById('x1-lt-add-row');
      if (addBtn) { addBtn.hidden = false; addBtn.style.display = ''; }
    }
    const sp = x1ChainSpecByKey('locThanh');
    if (sp) x1ChainCalc(sp);
  }

  function applyX1LtParsedRows(rows) {
    const parsed = x1LtBatchPlanOf(rows);
    if (parsed.errors.length || !parsed.plan) {
      x1LtBatchRenderPreview(Array.isArray(rows) ? rows : [], parsed.errors);
      showToast(parsed.errors[0] || 'Không có dữ liệu hợp lệ để nạp.', 'error');
      return false;
    }
    const plan = parsed.plan;
    x1LtBatchRenderPreview(rows, []);
    const message = `XÁC NHẬN NẠP XEM TRƯỚC VÀO PHIẾU?\n\n${rows.length} dòng · ${plan.date} · ${plan.mode === 'bo-xo' ? 'Bó Xô' : 'Lọc Thanh'} · ${plan.sources.length} lô · ${fmtKg(plan.sourceTotal)} kg đầu vào.\n\nChỉ điền biểu mẫu hiện tại; chưa lưu và không tự phân bổ ma trận cho từng lô.`;
    if (typeof window === 'undefined' || typeof window.confirm !== 'function' || !window.confirm(message)) {
      showToast('Đã hủy nạp dữ liệu xem trước.', 'info');
      return false;
    }
    if (!requireEditPermission()) return false;
    const modeEl = document.getElementById('x1-loc-thanh-mode');
    const dateEl = document.getElementById('x1-loc-thanh-date');
    const sourceSelect = document.getElementById('x1-loc-thanh-src');
    const sourceRows = document.getElementById('x1-loc-thanh-source-rows');
    const matrixBox = document.getElementById('x1-loc-thanh-length-rows');
    if (!modeEl || !dateEl || !sourceSelect || !sourceRows || !matrixBox) {
      showToast('Thiếu vùng biểu mẫu Lọc Thanh/Bó Xô; chưa nạp dữ liệu.', 'error');
      return false;
    }
    modeEl.value = plan.mode;
    dateEl.value = plan.date;
    ltSelectedLots = [];
    ltWidthActive.clear();
    ltLengthSnapshot = null;
    sourceSelect.value = '';
    const sourceOptions = document.getElementById('x1-loc-thanh-source-options');
    if (sourceOptions && typeof sourceOptions.querySelectorAll === 'function') {
      Array.prototype.forEach.call(sourceOptions.querySelectorAll('[data-x1-lt-select-source]') || [], input => { input.checked = false; });
    }
    syncX1LocThanhMode();
    for (const item of plan.sources) {
      if (!x1LtAddSource(item.sourceId)) {
        showToast(`Không thể chọn lô "${item.code}". Kiểm tra quyền và thử lại.`, 'error');
        return false;
      }
    }
    if (sourceOptions && typeof sourceOptions.querySelectorAll === 'function') {
      const selectedIds = new Set(plan.sources.map(item => item.sourceId));
      Array.prototype.forEach.call(sourceOptions.querySelectorAll('[data-x1-lt-select-source]') || [], input => {
        input.checked = selectedIds.has(input.value);
      });
    }
    sourceSelect.value = plan.sources[0].sourceId;
    const importedTicket = {
      id: x1LtTicketId(),
      length: plan.matrixRows[0].length,
      lengths: [...new Set(plan.matrixRows.map(row => Number(row.length)).filter(length => length > 0))].sort((a, b) => a - b),
      widths: [],
      rows: plan.matrixRows.map(row => ({
        len: row.length,
        width: row.width,
        classId: row.classId,
        value: row.kg
      })),
      unit: 'kg'
    };
    importedTicket.rows.forEach(row => {
      if (!importedTicket.widths.some(item => item.len === row.len && item.width === row.width)) {
        importedTicket.widths.push({ len: row.len, width: row.width });
      }
    });
    ltEntryTickets = [importedTicket];
    ltEntryActiveId = importedTicket.id;
    ltEntryOwner = null;
    ltEntryUnit = 'kg';
    ltEntryUi = false;
    x1LtTicketRenderWorkspace();
    const done = document.getElementById('x1-loc-thanh-done');
    if (done) { done.checked = false; done.indeterminate = false; }
    x1LtUpdateInputTotal();
    x1LtRefreshRowTotals();
    const spec = x1ChainSpecByKey('locThanh');
    if (spec) x1ChainCalc(spec);
    showToast(`Đã nạp ${rows.length} dòng vào biểu mẫu; chưa lưu phiếu.`, 'success');
    return true;
  }
  function editX1Chain(spec, id) {
    if (!requireEditPermission()) return;
    const rec = (state[spec.stateKey] || []).find(r => r.id === id);
    if (!rec) return;
    state[spec.editKey] = id;
    if (spec.key === 'locThanh') {
      ltSelectedLots = x1LocThanhRecordAllocations(rec);
      const savedLengths = Array.isArray(rec.lengths) && rec.lengths.length
        ? rec.lengths
        : Array.isArray(rec.matrixRows) && rec.matrixRows.length
          ? rec.matrixRows.map(row => row.len)
          : Array.isArray(rec.lengthRows) ? rec.lengthRows.map(row => row.len) : [];
      ltLengthSnapshot = savedLengths.length
        ? [...new Set(savedLengths.map(Number).filter(n => Number.isFinite(n) && n > 0))]
          .sort((a, b) => a - b)
        : x1BoLengthAll();
    }
    fillX1ChainOptions(spec);
    const sel = document.getElementById(x1Id(spec, 'src'));
    if (sel) sel.value = spec.key === 'locThanh'
      ? (ltSelectedLots[0] ? ltSelectedLots[0].sourceId : '')
      : (spec.sourceGroupIdForRecord && spec.sourceGroupIdForRecord(rec)) ||
        rec[x1ChainSrcFieldOf(spec, rec)] || '';
    const d = document.getElementById(x1Id(spec, 'date'));
    if (d) d.value = rec.date || '';
    [['in', 'qtyIn'], ['ok', 'qtyOk'], ['loai', 'qtyLoai']].forEach(([part, fld]) => {
      const el = document.getElementById(x1Id(spec, part));
      if (el) el.value = (rec[fld] ?? '') === '' ? '' : String(rec[fld]);
    });
    const note = document.getElementById(x1Id(spec, 'note'));
    if (note) note.value = rec.note || '';
    if (spec.key === 'locThanh') {
      x1LtRenderSourceRows();
      x1LtSyncDoneUi();
    }
    if (spec.key === 'locThanh') {
      const m = document.getElementById('x1-loc-thanh-mode');
      if (m) m.value = rec.mode === 'bo-xo' ? 'bo-xo' : 'loc-thanh';
      // syncX1LocThanhMode tự render: bản có matrixRows → MA TRẬN (điền sẵn số lượng);
      // bản cũ lengthRows (kg) → giao diện dòng kg như lúc nhập
      syncX1LocThanhMode();
    }
    x1ChainSyncLinked(spec, false);
    syncX1EditBanner(spec);
    document.getElementById(spec.cardId)?.scrollIntoView({ block: 'nearest' });
  }

  function resetX1ChainForm(spec) {
    const f = document.getElementById(x1Id(spec, 'form'));
    // GIỮ nguồn đang chọn qua form.reset() — xem x1ResetKeepingSelect
    x1ResetKeepingSelect(f, x1Id(spec, 'src'));
    state[spec.editKey] = null;
    if (spec.key === 'locThanh') {
      ltSelectedLots = [];
      ltLengthSnapshot = null;
      ltWidthActive.clear();
      ltEntryOwner = null;
      ltEntryTickets = [];
      ltEntryActiveId = '';
      ltEntryUnit = 'kg';
      ltEntryRareVisible = false;
      x1LtRenderSourceRows();
      const catalog = document.getElementById('x1-lt-length-catalog');
      const catalogButton = document.getElementById('btn-x1-lt-length-catalog');
      if (catalog) catalog.hidden = true;
      if (catalogButton) catalogButton.setAttribute('aria-expanded', 'false');
    }
    fillX1ChainOptions(spec);
    syncX1EditBanner(spec);
    // 11/2026: về mặc định khi làm mới form (render lại do mây KHÔNG reset — xem renderX1ChainCard)
    if (spec.key === 'locThanh') {
      const m = document.getElementById('x1-loc-thanh-mode');
      if (m) m.value = 'bo-xo';
      syncX1LocThanhMode();
    }
  }

export {
  ltSelectedLots,
  x1LocThanhModeOf,
  x1LocThanhLengthsForForm,
  x1LocThanhSourceDimensions,
  x1LocThanhLengthChoices,
  x1LtRefreshDimensions,
  x1LtSyncDoneUi,
  x1LtMarkDoneIntent,
  x1LtRenderSourceOptions,
  x1LtAddSource,
  x1LtRemoveSource,
  x1LtSetSourceDone,
  x1LtReadSourceAllocations,
  x1LtUpdateInputTotal,
  x1LtLengthCatalogToggle,
  x1LtLengthToggle,
  x1LtLengthAdd,
  X1_LT_CLASSES,
  X1_BO_XO_CLASSES,
  X1_LT_WIDTH_DEFAULTS,
  parseArithmeticExpression,
  parseSafeArithmeticExpression,
  parseX1ArithmeticExpression,
  parseX1MatrixValue,
  applyArithmeticExpressionInput,
  applyX1MatrixExpressionInput,
  finalizeX1LocThanhExpressionInputs,
  x1LtNormClassValues,
  x1LtNormMatrixRows,
  ltMatrixUi,
  ltMatrixLegacyUi,
  ltEntryUi,
  ltEntryTickets,
  x1LtMatrixRead,
  x1LtTicketCreate,
  x1LtTicketSelectedLengths,
  x1LtTicketAggregateRows,
  x1LtTicketExport,
  x1LtTicketRenderWorkspace,
  x1LtTicketSelectLength,
  x1LtTicketToggleLength,
  x1LtTicketToggleWidth,
  x1LtTicketSelect,
  x1LtTicketAdd,
  x1LtTicketDelete,
  x1LtTicketToggleRare,
  x1LocThanhRowHtml,
  renderX1LocThanhLengthRows,
  x1LtToggleWidth,
  renderX1LtMatrix,
  x1LtRefreshRowTotals,
  x1LtOnSrcChange,
  x1LtDimensionSummaryHtml,
  x1LtReferenceHtml,
  x1LocThanhMobileRecordHtml,
  x1WarehouseStockSummary,
  x1KhoMatGroupOf,
  renderX1KhoCard,
  x1KhoDetailHtml,
  x1KhoToggleDetail,
  x1KhoOpenDetail,
  x1KhoCloseDetail,
  x1KhoOpenExportForm,
  x1KhoEditExportBatch,
  x1KhoEditExport,
  x1KhoCloseExportForm,
  x1KhoNormalizeExportForm,
  x1KhoAddExportLine,
  x1KhoRemoveExportLine,
  x1KhoToggleMatrixLength,
  x1KhoToggleMatrixWidth,
  x1KhoLineAvailableQty,
  x1KhoMatCategoryOf,
  x1KhoMatrixKinds,
  x1KhoMatrixMaterial,
  x1KhoMatrixWidth,
  x1KhoMatrixLen,
  x1KhoSetMatrixMaterial,
  x1KhoExportFormHtml,
  x1KhoExportHistoryHtml,
  x1KhoSaveExport,
  x1KhoReadOnlyReason,
  x1KhoGetValidExportBackup,
  x1KhoRestoreRawLocal,
  x1KhoVerifyRawKey,
  x1KhoCommitExportState,
  x1KhoSyncMatrixCardsOnly,
  x1KhoBindMatrixChipEvents,
  x1KhoSyncFormFields,
  x1KhoUpdateExportTotals,
  x1KhoDeleteExport,
  x1KhoDeleteExportBatch,
  x1KhoUndoExportBatch,
  x1KhoRestoreLastExportBackup,
  x1LocThanhReadLengthRows,
  syncX1LocThanhMode,
  applyX1LtParsedRows,
  editX1Chain,
  resetX1ChainForm,
};