// js/xuong2/bullig.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_BULLIG, STORAGE_KEY_X2_BULLIG_RATE, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, getBatchStageHistory, getHistoryEntryDays, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { storageModule, fmtRatio, normPosName, hrAssignmentsAt, posTimeStr, sumPosHoursSplit, snapshotCutHours, hrPositionSnapshot, syncX2ShiftField, x2ShiftValueOf, shiftGroupsFor, x2ShiftBlockMulti, workerSnapOf, x2GroupByDate, x2SortByDateDesc } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { fmtThanh, unitVolOf, dimKeyOf, comboLabel } from './bao-tho.js';
import { x2FloatShow, x2FloatHide } from './bao-tinh.js';
import { khoNoteInputPool, khoNoteSizeTooltip, khoNoteAllocate } from './kho.js';

  const BULLIG_KINDS = [
    { id: 'gc', label: 'Gia công' },
    { id: 'ct', label: 'Chọn thanh' }
  ];
  function bulligKindLabel(id) { const k = BULLIG_KINDS.find(x => x.id === id); return k ? k.label : (id || '—'); }
  // So khớp MỀM chuỗi trong thẻ Bullig (bỏ dấu, 'đ'→'d', thường hóa) — dùng cho
  // "Dùng Cho = Bullig" và ô tìm nhanh (KHÔNG phụ thuộc module khác).
  function bulligNorm(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
  }
  // Đọc KÍCH THƯỚC THÀNH PHẨM từ ô nhập 1 dòng: chấp nhận "1250x80x12",
  // "1250 × 80 × 12", "1250*80*12" hoặc "1250,80,12" — GIỮ ĐÚNG THỨ TỰ
  // Dài → Rộng → Dày (KHÔNG dùng parseDimList vì hàm đó sắp xếp lại giá trị,
  // chỉ hợp với ô MỘT loại kích thước của Chạy Máy Bào Thô).
  function bulligParseOutDims(text) {
    return String(text || '')
      .split(/[x×*,;\s]+/)
      .map(s => Number(String(s).trim()))
      .filter(v => Number.isFinite(v) && v > 0)
      .slice(0, 3);
  }
  // ─── HỆ SỐ QUY ĐỔI "1 THANH THÔ = N THANH GIA CÔNG" ────────────
  // Lấy từ ĐỊNH MỨC của BẢNG KẾ HOẠCH (tab Kế Hoạch → Định Mức Nguyên Vật
  // Liệu): ô "Số thanh nan cho 1 sản phẩm" nhập dạng PHÂN SỐ '1/6' nghĩa là
  // 1 thanh nan (thanh thô) làm được 6 sản phẩm ⇒ hệ số = 1 ÷ (1/6) = 6.
  //   • Sản phẩm nhận diện theo TÊN chứa "bullig" (bỏ dấu).
  //   • Ưu tiên bản định mức khớp KÍCH THƯỚC thành phẩm đang nhập (VD '304×14×7');
  //     không khớp mà chỉ có ĐÚNG 1 định mức Bullig thì dùng luôn bản đó.
  //   • Chưa khai định mức Bullig → hệ số 1 (1 thô = 1 thành phẩm) + cảnh báo.
  function bulligRateFactorOf(rate) {
    const qs = [rate.nan1Qty, rate.nan2Qty, rate.nan3Qty]
      .map(v => Number(v)).filter(v => Number.isFinite(v) && v > 0);
    if (!qs.length) return 1;
    const q = Math.min(...qs);                                  // phần nan nhỏ nhất = loại nan chính
    return Math.max(1, Math.round((1 / q) * 1000) / 1000);       // ≥ 1 thanh thành phẩm / 1 thanh thô
  }
  // Bộ số trong 1 chuỗi (tên sản phẩm / kích thước) — dùng để khớp định mức theo cỡ
  function bulligNumsOf(s) {
    return (String(s || '').match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'));
  }
  // { factor, rateName, hasRate, matched } cho kích thước thành phẩm đang chọn
  // Nhận diện định mức Bullig theo trường "Sử Dụng Nan" (dữ liệu mới) HOẶC tên
  // chứa "bullig" (dữ liệu cũ) — tên sản phẩm nay chỉ còn kích thước.
  function bulligConvertInfo(outSizeKey) {
    const entries = (state.materialRates || []).filter(r => r && (r.nanUse === 'Bullig' || bulligNorm(r.product).includes('bullig')));
    if (!entries.length) return { factor: 1, rateName: '', hasRate: false, matched: false };
    const want = bulligNumsOf(outSizeKey);
    let hit = null;
    if (want.length === 3) {
      hit = entries.find(r => { const nums = bulligNumsOf(r.product); return want.every(w => nums.includes(w)); }) || null;
    }
    const rate = hit || (entries.length === 1 ? entries[0] : null);
    if (!rate) return { factor: 1, rateName: '', hasRate: true, matched: false };
    return { factor: bulligRateFactorOf(rate), rateName: rate.product || '', hasRate: true, matched: true };
  }
  // NGƯỜI LÀM lấy từ Bảng bố trí Nhân Sự theo TỪNG CÔNG ĐOẠN NHỎ:
  //   • Gia công    → phân vị "Gia công Bullig"
  //   • Chọn thanh  → phân vị "Chọn thanh Bullig"
  // Khớp mềm tên vị trí (bỏ dấu): phải có CẢ "bullig" và từ khóa công đoạn.
  // Nếu hôm đó bảng bố trí KHÔNG có vị trí nào kèm "bullig" thì mới nới ra
  // tên rộng hơn ("Gia công…" / "Chọn thanh…") để vẫn hiện được người làm.
  function isBulligGcPos(name) {
    const n = normPosName(name);
    return n.includes('gia cong') && n.includes('bullig');
  }
  function isBulligCtPos(name) {
    const n = normPosName(name);
    return n.includes('chon thanh') && n.includes('bullig');
  }
  // Hàm khớp DỰ PHÒNG cấp module (tham chiếu cố định → cache hrAssignmentsAt hit ổn định;
  // arrow mới mỗi lần gọi sẽ làm cache key miss + phình Map theo hàm).
  function isBulligGcFallbackPos(name) {
    return normPosName(name).includes('gia cong');
  }
  function isBulligCtFallbackPos(name) {
    return normPosName(name).includes('chon thanh');
  }
  function hrBulligGcAssignmentsOf(dateVal) {
    const strict = hrAssignmentsAt(dateVal, isBulligGcPos);
    if (strict.length) return strict;
    return hrAssignmentsAt(dateVal, isBulligGcFallbackPos);
  }
  function hrBulligCtAssignmentsOf(dateVal) {
    const strict = hrAssignmentsAt(dateVal, isBulligCtPos);
    if (strict.length) return strict;
    return hrAssignmentsAt(dateVal, isBulligCtFallbackPos);
  }
  function hrBulligSnapshot(dateVal, kind, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, kind === 'ct' ? hrBulligCtAssignmentsOf(dateVal) : hrBulligGcAssignmentsOf(dateVal), shiftIdx));
  }

  // ─── Nguồn GIA CÔNG: LÔ Ở KHO có Dùng Cho = Bullig (đã qua Sấy 2) ──
  function bulligLotList() {
    return [...(state.batches || [])]
      .filter(b => b && b.stage === 'kho' && bulligNorm(b.useFor || '') === 'bullig')
      .sort((a, b) => {
        if ((b.khoDate || b.date || '') !== (a.khoDate || a.date || '')) return (b.khoDate || b.date || '').localeCompare(a.khoDate || a.date || '');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }
  function bulligLotOf(id) { return (state.batches || []).find(b => b && b.id === id) || null; }
  // Số thanh ĐÃ gia công lấy từ 1 lô (trừ chính lượt đang sửa)
  function bulligLotUsedOf(batchId, excludeId) {
    const id = String(batchId || '');
    if (!id) return 0;
    return (state.xuong2BulligRecords || []).reduce((s, r) => {
      if (!r || r.kind !== 'gc' || r.id === excludeId) return s;
      if (Array.isArray(r.sources) && r.sources.length) {
        return s + r.sources.reduce((a, src) => a + ((src && String(src.batchId) === id) ? (Number(src.qty) || 0) : 0), 0);
      }
      return s + (String(r.batchId || '') === id ? (Number(r.quantity) || 0) : 0);
    }, 0);
  }
  function bulligLotRemainingOf(b, excludeId) {
    if (!b) return 0;
    return Math.max(0, (Number(b.quantity) || 0) - bulligLotUsedOf(b.id, excludeId));
  }

  // ─── Nguồn CHỌN THANH: cỡ thành phẩm GIA CÔNG CÒN LẠI ───────────
  // Tổng ĐÃ gia công theo cỡ (dành cho Chọn thanh)
  function bulligGcQtyOf(sizeKey, excludeId) {
    return (state.xuong2BulligRecords || [])
      .filter(r => r && r.kind === 'gc' && r.id !== excludeId && (r.outSizeKey || '') === sizeKey)
      .reduce((s, r) => s + (Number(r.quantity) || 0), 0);
  }
  // Tổng ĐÃ chọn thanh theo cỡ (đạt + lỗi)
  function bulligCtQtyOf(sizeKey, excludeId) {
    return (state.xuong2BulligRecords || [])
      .filter(r => r && r.kind === 'ct' && r.id !== excludeId && (r.inSizeKey || '') === sizeKey)
      .reduce((s, r) => s + (Number(r.qtyOk) || 0) + (Number(r.qtyErr) || 0), 0);
  }
  // Danh sách cỡ thành phẩm còn lại (nhiều nhất → ít nhất)
  function bulligCtCandidates() {
    const map = new Map();
    (state.xuong2BulligRecords || []).forEach(r => {
      if (!r || r.kind !== 'gc') return;
      const k = String(r.outSizeKey || '');
      if (!k) return;
      const cur = map.get(k) || { sizeKey: k, dims: Array.isArray(r.outDims) ? r.outDims.map(Number) : [] };
      map.set(k, cur);
    });
    return [...map.values()]
      .map(x => ({ ...x, remaining: Math.max(0, bulligGcQtyOf(x.sizeKey) - bulligCtQtyOf(x.sizeKey)) }))
      .filter(x => x.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining);
  }
  // Tồn thanh đang chờ CHỌN thanh (thanh).
  function bulligCtPending() {
    return bulligCtCandidates().reduce((s, x) => s + x.remaining, 0);
  }
  // Tồn thanh thô lô Bullig ở Kho CHƯA gia công (thanh)
  function bulligGcPending() {
    return bulligLotList().reduce((s, b) => s + bulligLotRemainingOf(b), 0);
  }

  // ─── Gợi ý KÍCH THƯỚC THÀNH PHẨM (từ lịch sử gia công đã nhập) ──
  function bulligOutSizeSuggestions() {
    const seen = new Map();
    [...(state.xuong2BulligRecords || [])].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .forEach(r => {
        if (!r || r.kind !== 'gc' || !r.outSizeKey) return;
        if (!seen.has(r.outSizeKey)) seen.set(r.outSizeKey, Array.isArray(r.outDims) ? r.outDims.map(Number) : []);
      });
    return [...seen.entries()].map(([sizeKey, dims]) => ({ sizeKey, dims }));
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT BULLIG (thanh/giờ) THEO THÁNG + CÔNG ĐOẠN ──
  function loadX2BulligRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BULLIG_RATE);
    state.x2BulligRates = { gc: {}, ct: {} };
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          state.x2BulligRates = {
            gc: (obj.gc && typeof obj.gc === 'object') ? obj.gc : {},
            ct: (obj.ct && typeof obj.ct === 'object') ? obj.ct : {}
          };
        }
      } catch (e) {}
    }
  }

  function saveX2BulligRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BULLIG_RATE, JSON.stringify(state.x2BulligRates || { gc: {}, ct: {} }));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  function bulligRateOf(dateVal, kind) {
    const grp = ((state.x2BulligRates || {})[kind === 'ct' ? 'ct' : 'gc']) || {};
    const v = Number(grp[String(dateVal || '').slice(0, 7)]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  function handleX2BulligRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-bl-rate-month');
    const valEl = document.getElementById('x2-bl-rate-value');
    const kindSel = document.getElementById('x2-bl-rate-kind');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    const kind = (kindSel && kindSel.value === 'ct') ? 'ct' : 'gc';
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số thanh/giờ lớn hơn 0!', 'error'); return; }
    (state.x2BulligRates = state.x2BulligRates || { gc: {}, ct: {} })[kind] = state.x2BulligRates[kind] || {};
    state.x2BulligRates[kind][month] = v;
    saveX2BulligRates();
    renderX2BulligRateBar();
    renderX2BulligTable();
    showToast(`Đã lưu định mức ${bulligKindLabel(kind)} ${fmtThanh(v)} thanh/giờ cho tháng ${month.slice(5)}!`, 'success');
  }

  function renderX2BulligRateBar() {
    const selEl = document.getElementById('x2-bl-rate-month');
    const valInput = document.getElementById('x2-bl-rate-value');
    const kindSel = document.getElementById('x2-bl-rate-kind');
    if (!selEl) return;
    const allRecs = state.xuong2BulligRecords || [];
    const months = new Set([...Object.keys(state.x2BulligRates.gc || {}), ...Object.keys(state.x2BulligRates.ct || {}), new Date().toISOString().slice(0, 7)]);
    allRecs.forEach(r => { if (r && r.date) months.add(String(r.date).slice(0, 7)); });
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list.map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : list[0] || '';
    const curKind = (kindSel && kindSel.value === 'ct') ? 'ct' : 'gc';
    if (valInput) {
      const v = Number((state.x2BulligRates[curKind] || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-bl-rate-chips');
    if (chips) {
      const keys = Object.keys(state.x2BulligRates.gc || {}).filter(k => Number(state.x2BulligRates.gc[k]) > 0)
        .map(k => ({ kind: 'gc', k })).concat(
        Object.keys(state.x2BulligRates.ct || {}).filter(k => Number(state.x2BulligRates.ct[k]) > 0)
          .map(k => ({ kind: 'ct', k })));
      keys.sort((a, b) => b.k.localeCompare(a.k));
      chips.innerHTML = keys.map(x => `<button type="button" class="x2-rate-chip" data-x2-bl-rate="${escapeHTML(x.k)}" data-x2-bl-rate-kind="${x.kind}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">${bulligKindLabel(x.kind)} T${Number(x.k.slice(5))} = ${fmtThanh(state.x2BulligRates[x.kind][x.k])} thanh/h</button>`).join('');
    }
    initLucide();
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT BULLIG ────────────────────────
  function bulligDisplay(r) {
    const gc = r.kind === 'gc';
    const lots = gc && Array.isArray(r.sources)
      ? r.sources.map(src => ({ batch: bulligLotOf(src.batchId), qty: Number(src.qty) || 0 })).filter(x => x.batch)
      : [];
    const firstLot = lots.length ? lots[0].batch : (gc ? bulligLotOf(r.batchId) : null);
    // Kích thước thành phẩm của lượt GIA CÔNG (nếu chưa lưu → suy từ lô)
    let outDims = Array.isArray(r.outDims) ? r.outDims.map(Number) : [];
    if (gc && !(outDims[0] > 0 && outDims[1] > 0 && outDims[2] > 0) && firstLot) {
      // Lượt cũ chưa lưu k.thước thành phẩm → suy từ kích thước lô (giữ đúng thứ tự)
      outDims = Array.isArray(firstLot.dimensions)
        ? firstLot.dimensions.map(Number)
        : bulligParseOutDims(String(firstLot.dimensions || ''));
    }
    // HỆ SỐ QUY ĐỔI (1 thanh thô = N thanh thành phẩm) — chốt trong lượt lúc lưu
    // (định mức thay đổi sau vẫn đúng); lượt cũ chưa có → 1 (1 thô = 1 thành phẩm)
    const factor = Number(r.convertFactor) > 0 ? Number(r.convertFactor) : 1;
    const inSizeKey = String(r.inSizeKey || '').trim();
    const outSizeKey = gc ? (r.outSizeKey || dimKeyOf(outDims[0], outDims[1], outDims[2])) : inSizeKey;
    const inDims = gc ? outDims : (Array.isArray(r.inDims) ? r.inDims.map(Number) : []);
    const quantity = gc ? (Number(r.quantity) || 0) : 0;                 // SỐ LƯỢNG GIA CÔNG ĐƯỢC (thành phẩm)
    const qtyIn = gc ? (Number(r.qtyIn) > 0 ? Number(r.qtyIn) : quantity) : 0; // thanh THÔ đã dùng
    const gcTotalPicked = gc ? (Number(r.gcTotalPicked) || 0) : 0;       // tổng thanh thô đã chọn
    const maxOut = gc ? Math.floor(gcTotalPicked * factor) : 0;          // gia công được tối đa
    const qtyOk = gc ? 0 : (Number(r.qtyOk) || 0);
    const qtyErr = gc ? 0 : (Number(r.qtyErr) || 0);
    const inQty = gc ? quantity : qtyOk + qtyErr;
    const unitVol = gc
      ? (outDims[0] > 0 ? unitVolOf(outDims[0], outDims[1], outDims[2]) : 0)
      : (r.unitVol != null ? Number(r.unitVol) : (inDims[0] > 0 ? unitVolOf(inDims[0], inDims[1], inDims[2]) : 0));
    const volume = Math.round((gc ? quantity : qtyOk) * unitVol * 10000) / 10000;
    // Người làm + giờ: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot
    const live = gc ? hrBulligGcAssignmentsOf(r.date || '') : hrBulligCtAssignmentsOf(r.date || '');
    const workerRows = live.length
      ? live.map(a => ({ name: a.name, time: posTimeStr(a) }))
      : String(r.worker || '').split(',').map(s => s.trim()).filter(Boolean)
          .map((name, i) => ({ name, time: String(r.workTime || '').split(',').map(s => s.trim())[i] || '' }));
    let workHours = 0, workHoursHC = null, workHoursTC = null;
    if (live.length) {
      const sp = sumPosHoursSplit(live, r.date || '');
      workHours = sp.hc + sp.tc;
      workHoursHC = sp.hc; workHoursTC = sp.tc;
    } else if (Number.isFinite(Number(r.workHoursHC)) || Number.isFinite(Number(r.workHoursTC))) {
      workHoursHC = Number(r.workHoursHC) || 0;
      workHoursTC = Number(r.workHoursTC) || 0;
      workHours = workHoursHC + workHoursTC;
      if (!workHours && Number(r.workHours) > 0) workHours = Number(r.workHours);
    } else {
      workHours = snapshotCutHours(r.workTime);
    }
    return {
      id: r.id,
      kind: r.kind || 'gc',
      kindLabel: bulligKindLabel(r.kind || 'gc'),
      date: r.date || '',
      lots, firstLot,
      materialType: firstLot ? (firstLot.materialType || firstLot.bambooType || '') : '',
      supplier: firstLot ? (firstLot.supplier || '') : '',
      lotCodes: lots.map(x => x.batch.code || '').filter(Boolean).join(', '),
      outDims, outSizeKey, inSizeKey, inDims,
      quantity, qtyOk, qtyErr, inQty,
      qtyIn, convertFactor: factor, maxOut,
      unitVol, volume,
      gcTotalPicked,
      workerRows, workHours, workHoursHC, workHoursTC
    };
  }

  // ─── THANH TỒN (form Bullig) ───────────────────────────────────
  function renderX2BulligStockBar() {
    const bar = document.getElementById('x2-bl-stock-bar');
    if (!bar) return;
    const gcPending = bulligGcPending();
    const ctPending = bulligCtPending();
    // Đếm theo số lô CÒN thanh thô (lô đã dùng hết không còn nằm trong danh sách chọn)
    const liveLots = bulligLotList().filter(b => bulligLotRemainingOf(b) > 0);
    bar.innerHTML = `
      <span class="x2-stock-title" title="Tổng số thanh thô còn lại của các lô ở Kho (Dùng Cho = Bullig) chưa được gia công">
        <i data-lucide="warehouse"></i> Tồn thanh thô chờ Gia công: <strong>${fmtThanh(gcPending)} thanh</strong> (${liveLots.length} lô)
      </span>
      <span class="x2-stock-title" title="Tổng số thanh thành phẩm đã Gia công nhưng chưa được Chọn thanh">
        <i data-lucide="layers"></i> Tồn thành phẩm chờ Chọn thanh: <strong>${fmtThanh(ctPending)} thanh</strong>
      </span>`;
    initLucide();
  }

  // ─── Ô CHỌN LÔ (Gia công) + Ô LOẠI THANH (Chọn thanh) ──────────
  function fillXuong2BulligOptions() {
    const sel = document.getElementById('x2-bl-gc-lot');
    if (sel) {
      const cur = sel.value;
      const lots = bulligLotList();
      let html = lots.map(b => {
        const rem = bulligLotRemainingOf(b);
        return `<option value="${escapeHTML(b.id)}">${escapeHTML(b.code || '—')} · ${escapeHTML(b.location || '—')} · ${fmtThanh(b.quantity)} thanh${rem < b.quantity ? ` (còn ${fmtThanh(rem)})` : ''}</option>`;
      }).join('');
      if (!html) html = `<option value="" disabled>— Chưa có lô Bullig ở Kho (lô đã qua Sấy 2, Dùng Cho = Bullig) —</option>`;
      sel.innerHTML = html;
      if (cur && sel.innerHTML.includes(`value="${escapeHTML(cur)}"`)) sel.value = cur;
    }
    const ctSel = document.getElementById('x2-bl-ct-size');
    if (ctSel) {
      const cur = ctSel.value;
      const cands = bulligCtCandidates();
      let html = cands.map(c => `<option value="${escapeHTML(c.sizeKey)}">${comboLabel({ d: c.dims[0], r: c.dims[1], t: c.dims[2] })} — còn ${fmtThanh(c.remaining)} thanh</option>`).join('');
      if (!html) html = `<option value="">— Chưa có thành phẩm Gia công (hãy ghi lượt Gia công trước) —</option>`;
      ctSel.innerHTML = html;
      if (cur && ctSel.innerHTML.includes(`value="${escapeHTML(cur)}"`)) ctSel.value = cur;
      else if (cands.length) ctSel.value = cands[0].sizeKey;
    }
  }

  // ─── Gợi ý KÍCH THƯỚC THÀNH PHẨM (datalist từ lịch sử) ─────────
  function fillX2BulligOutSuggestions() {
    const dl = document.getElementById('x2-bl-out-list');
    if (!dl) return;
    dl.innerHTML = bulligOutSizeSuggestions()
      .map(s => `<option value="${escapeHTML(s.sizeKey)}"></option>`).join('');
  }

  // ─── GỢI Ý "/ TỐI ĐA" + CHIP "1 THANH THÔ = N THANH GIA CÔNG" ──
  // Đồng bộ mỗi lần chọn/bỏ chọn lô, đổi kích thước thành phẩm hoặc gõ số lượng.
  // Số nhập VƯỢT khả năng (hoặc chưa chọn lô nào mà đã nhập) → tô ĐỎ.
  function syncX2BulligQtyHint(totalTho, conv) {
    const c = conv || bulligConvertInfo('');
    const sum = Number(totalTho) || 0;
    const maxOut = Math.floor(sum * c.factor);
    const qty = Number((document.getElementById('x2-bl-gc-qty') || {}).value) || 0;
    const hint = document.getElementById('x2-bl-gc-total-hint');
    if (hint) {
      hint.textContent = `/ ${fmtThanh(maxOut)}`;
      hint.title = sum > 0
        ? `Gia công được TỐI ĐA ${fmtThanh(maxOut)} thanh = ${fmtThanh(sum)} thanh thô × ${fmtThanh(c.factor)} thanh/thô`
        : 'Chưa chọn lô nào — bấm "Mở danh sách lô Bullig" để chọn lô thanh thô';
      hint.classList.toggle('over', qty > maxOut);
    }
    const chip = document.getElementById('x2-bl-gc-conv-hint');
    if (chip) {
      chip.textContent = 'i';
      chip.title = c.rateName
        ? `Theo ĐỊNH MỨC "${c.rateName}" ở tab Kế Hoạch: 1 thanh thô làm được ${fmtThanh(c.factor)} thanh thành phẩm`
        : 'Chưa có định mức cho sản phẩm Bullig ở tab Kế Hoạch — tạm tính 1 thanh thô = 1 thanh thành phẩm (khai định mức với số thanh nan dạng "1/6" để đúng hệ số)';
      chip.setAttribute('aria-label', chip.title);
      chip.classList.toggle('warn', !c.matched);
    }
  }

  // ─── Ô TỰ TÍNH của form (đổi theo công đoạn nhỏ) ───────────────
  function renderX2BulligCalc() {
    const box = document.getElementById('x2-bl-calc');
    if (!box) return;
    const kind = ((document.getElementById('x2-bl-kind') || {}).value) || 'gc';
    // Tổng THANH THÔ còn lại của các lô đã chọn (dùng cho gợi ý số lượng)
    const totalTho = bulligPickedTotal();
    // Kích thước thành phẩm đang nhập + HỆ SỐ QUY ĐỔI theo định mức Bullig
    const outV = ((document.getElementById('x2-bl-out') || {}).value || '').trim();
    const outDims = bulligParseOutDims(outV);
    const outKey = (outDims[0] > 0 && outDims[1] > 0 && outDims[2] > 0) ? dimKeyOf(outDims[0], outDims[1], outDims[2]) : '';
    const conv = bulligConvertInfo(outKey);
    const maxOut = Math.floor(totalTho * conv.factor);
    syncX2BulligQtyHint(totalTho, conv);
    if (kind === 'ct') {
      const ok = Number((document.getElementById('x2-bl-ct-ok') || {}).value) || 0;
      const err = Number((document.getElementById('x2-bl-ct-err') || {}).value) || 0;
      // THÀNH PHẨM sau Chọn thanh = ĐÚNG kích thước đã chọn ở ô Loại thanh
      const sizeKey = String((document.getElementById('x2-bl-ct-size') || {}).value || '');
      box.innerHTML = `
        <span class="x2-ong-calc-item x2-ong-calc-in" title="Kích thước thành phẩm sau Chọn thanh giữ nguyên theo cỡ đã chọn."><span class="x2-ong-calc-label">Thành phẩm:</span><strong>${sizeKey ? escapeHTML(sizeKey) : '—'}</strong></span>
        <span class="x2-ong-calc-item" title="Tổng chọn = số thanh đạt + số thanh lỗi."><span class="x2-ong-calc-label">Tổng chọn:</span><strong>${fmtThanh(ok + err)} thanh</strong></span>
        <span class="x2-ong-calc-item" title="Tỷ lệ đạt = số thanh đạt ÷ tổng số thanh chọn."><span class="x2-ong-calc-label">Tỷ lệ đạt:</span><strong>${ok + err > 0 ? fmtRatio((ok / (ok + err)) * 100) + '%' : '—'}</strong></span>`;
      return;
    }
    // GIA CÔNG (nguồn = phiếu xuất): tổng hợp từ BẢNG theo kích thước
    const gcs = bulligGcGroups();
    const tIn = gcs.reduce((s, g) => s + g.inQty, 0);
    let tQty = 0, tTho = 0, tUsed = 0, tErr = 0;
    gcs.forEach(g => {
      blRowKeysOf(g.key).forEach(rowKey => {
        const qty = blNumDraft(blQtyDraft, rowKey);
        const err = blNumDraft(blErrDraft, rowKey, 3);
        const tho = blEquivalentOf(rowKey);
        tQty += qty;
        tTho += tho;
        tUsed += blUsedOf(rowKey, tho, err);
        tErr += err;
      });
    });
    const tTon = Math.max(0, Math.round((tIn - tUsed) * 1000) / 1000);
    box.innerHTML = `
      <span class="x2-ong-calc-item x2-ong-calc-in" title="Tổng thanh thô CÒN LẠI của các phiếu xuất đã chọn (theo kích thước trong phiếu)"><span class="x2-ong-calc-label">Thô vào:</span><strong>${fmtThanh(tIn)} thanh</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="Tổng số thanh THÀNH PHẨM gia công được (nhập trong bảng tổng hợp)"><span class="x2-ong-calc-label">Gia công:</span><strong>${fmtThanh(tQty)} thanh</strong></span>
      <span class="x2-ong-calc-item" title="Tổng thanh thô TƯƠNG ĐƯỢNG đã dùng = Σ (SL gia công ÷ hệ số định mức)"><span class="x2-ong-calc-label">Thô tương đương:</span><strong>${fmtThanh(tTho)} thanh</strong></span>
      <span class="x2-ong-calc-item" title="Tổng thanh thô thực dùng (nhập tay hoặc bằng tương đương + lỗi)"><span class="x2-ong-calc-label">Thô dùng:</span><strong>${fmtThanh(tUsed)} thanh</strong></span>
      <span class="x2-ong-calc-item" title="Tổng thanh THÔ LỖI; tự tính bằng Thô dùng − Thô tương đương khi nhập Thô dùng"><span class="x2-ong-calc-label">Lỗi:</span><strong>${fmtThanh(tErr)} thanh</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Tồn = vào − Thô dùng"><span class="x2-ong-calc-label">Tồn:</span><strong>${fmtThanh(tTon)} thanh</strong></span>
      <span class="x2-ong-calc-item" title="Kích thước thành phẩm nhập trong bảng tổng hợp (1 dòng/cỡ)"><span class="x2-ong-calc-label">K.thước TP:</span><strong>${blOutDraft.size ? [...blOutDraft.values()].filter(Boolean).join(' · ') : '—'}</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Số thanh lấy từ PHIẾU XUẤT KHO mục đích Bullig (mục đích = Bullig)"><span class="x2-ong-calc-label">Nguồn:</span><strong style="color:#0f766e;">phiếu xuất Bullig</strong></span>`;
  }

  // ─── DANH SÁCH THẺ PHIẾU XUẤT (Gia công) — chọn được NHIỀU ─────
  function bulligPicked() { return state.x2BulligPicked || []; }
  // Tổng THANH THÔ còn lại của các PHIẾU đã chọn (nguồn mới = phiếu xuất mục Bullig)
  function bulligPickedTotal() {
    let total = 0;
    bulligPicked().forEach(id => {
      const p = (khoNoteInputPool('bullig', state.x2BulligEditId) || []).find(x => x.id === String(id));
      if (p && !p.pending) total += p.remaining;
    });
    return total;
  }
  function bulligClearPicks() { state.x2BulligPicked = []; }

  // Kích thước 1 lô: ưu tiên 3 trường Dài/Rộng/Dày, không có thì dùng mảng dimensions
  // → luôn hiện "1250 × 80 × 12 mm" (KHÔNG dùng parseDimList vì hàm đó SẮP XẾP LẠI giá trị)
  function bulligLotDimText(b) {
    const d = (Number(b.length) > 0 && Number(b.width) > 0 && Number(b.thickness) > 0)
      ? [b.length, b.width, b.thickness]
      : (Array.isArray(b.dimensions) && b.dimensions.length === 3 ? b.dimensions : null);
    if (!d) return '—';
    return comboLabel({ d: d[0], r: d[1], t: d[2] }) + ' mm';
  }
  // Kích thước lô GỌN (không khoảng trắng, không đơn vị): "1250×24×7" —
  // dùng cho dòng NGUỒN LÔ của bảng lịch sử: 1250×24×7(A1,2.016)
  function bulligLotSizeText(b) {
    const d = (Number(b.length) > 0 && Number(b.width) > 0 && Number(b.thickness) > 0)
      ? [b.length, b.width, b.thickness]
      : (Array.isArray(b.dimensions) && b.dimensions.length === 3 ? b.dimensions : null);
    return d ? `${Number(d[0])}×${Number(d[1])}×${Number(d[2])}` : '—';
  }
  // Số NGÀY đã ở từng công đoạn của 1 lô: { say1, say2, kho } — cùng cách đếm với
  // badge đếm ngày của THẺ NGUỒN "Thêm Lô Sấy Mới" (S1 cam · S2 xanh dương · K xanh lá)
  function bulligLotDaysOf(b) {
    const out = { say1: 0, say2: 0, kho: 0 };
    if (!b) return out;
    const hist = getBatchStageHistory(b);
    hist.forEach((h, idx) => {
      if (!h || !(h.stage in out)) return;
      out[h.stage] += getHistoryEntryDays(hist, idx) || 0;
    });
    return out;
  }

  // Mỗi PHIẾU XUẤT = 1 THẺ theo khuôn THẺ NGUỒN (`.al-card`, 2 DÒNG):
  //   Dòng 1 = "Xuất Bullig · dd/mm/yyyy · còn X/Y thanh"
  //   Dòng 2 = chip Bullig + chip "Chờ duyệt" (phiếu chưa duyệt — KHÔNG chọn được)
  //   title  = tooltip liệt kê kích thước & số lượng: "1250x18x7 SL:1500 · …"
  function renderX2BulligLotList() {
    const box = document.getElementById('x2-bl-gc-list');
    if (!box) return;
    const q = bulligNorm(String((document.getElementById('x2-bl-gc-search') || {}).value || ''));
    const pool = khoNoteInputPool('bullig', state.x2BulligEditId);
    const list = pool.filter(p => {
      if (!q) return true;
      const tip = khoNoteSizeTooltip(p.sizes);
      return bulligNorm(`${formatDateDDMMYY(p.date)} ${tip} ${((p.note && p.note.purposeNote) || '')}`).includes(q);
    });
    if (!list.length) {
      box.innerHTML = `<div class="al-empty">${pool.length
        ? '— Không có phiếu xuất nào khớp —'
        : '— Chưa có PHIẾU XUẤT KHO mục đích "Bullig" nào (tạo phiếu ở thẻ Kho Nan) —'}</div>`;
      initLucide(); return;
    }
    box.innerHTML = list.map(p => {
      const dateTxt = p.date ? formatDateDDMMYY(p.date) : '—';
      const qtyTxt = (p.total > 0 && p.remaining < p.total)
        ? `${fmtThanh(p.remaining)}/${fmtThanh(p.total)} thanh (còn)`
        : `${fmtThanh(p.remaining)} thanh`;
      const on = bulligPicked().includes(p.id);
      const main = `Xuất Bullig · ${dateTxt} · ${qtyTxt}`;
      const chips = [
        `<span class="al-use-tag use-bullig">Bullig</span>`,
        p.pending
          ? `<span class="al-day-badge day-pending" title="Phiếu chưa được Ban lãnh đạo duyệt — CHỌN ĐƯỢC SAU KHI DUYỆT">Chờ duyệt</span>`
          : `<span class="al-day-badge day-k" title="Số kích thước thanh thô trong phiếu">${p.sizes.length} kích thước</span>`
      ];
      const titleTxt = `Ngày xuất ${dateTxt} — ${khoNoteSizeTooltip(p.sizes)}`;
      return `<button type="button" class="al-card${on ? ' picked' : ''}${p.pending ? ' al-card-pending' : ''}" data-bl-pick="${escapeHTML(p.id)}" aria-pressed="${on ? 'true' : 'false'}"${p.pending ? ' aria-disabled="true"' : ''} title="${escapeHTML(titleTxt)}">
        <span class="al-card-body">
          <span class="al-card-main">${escapeHTML(main)}</span>
          <span class="al-card-sub">${chips.join(' ')}</span>
        </span>
      </button>`;
    }).join('');
    initLucide();
  }

  function bulligTogglePick(id) {
    const key = String(id || '');
    // Phiếu CHỜ DUYỆT → hiện nhưng CHỌN KHÔNG ĐƯỢC
    const p = (khoNoteInputPool('bullig', state.x2BulligEditId) || []).find(x => x.id === key);
    if (p && p.pending) {
      showToast('Phiếu này CHỜ DUYỆT — chọn được sau khi Ban lãnh đạo duyệt phiếu kho.', 'error');
      return;
    }
    const cur = bulligPicked();
    const i = cur.indexOf(key);
    if (i >= 0) cur.splice(i, 1); else cur.push(key);
    state.x2BulligPicked = cur;
  }

  function onBulligListClick(e) {
    const card = e.target.closest && e.target.closest('[data-bl-pick]');
    if (!card) return;
    bulligTogglePick(card.getAttribute('data-bl-pick'));
    renderX2BulligLotList();
    renderX2BulligGroups();     // bảng tổng hợp theo kích thước của các phiếu đã chọn
    renderX2BulligCalc();
  }

  // ─── BẢNG TỔNG HỢP GIA CÔNG theo KÍCH THƯỚC (nguồn = PHIẾU XUẤT) ──
  // Nháp theo kích thước: KT thành phẩm · SL gia công · Thô dùng (tùy chọn) · SL lỗi.
  const blOutDraft = new Map();    // sizeKey → text "1250x80x12"
  const blQtyDraft = new Map();    // sizeKey → SL gia công được (thành phẩm)
  const blUsedDraft = new Map();   // sizeKey → SL thô thực dùng (nếu nhập tay)
  const blErrDraft = new Map();    // sizeKey → SL thanh THÔ lỗi
  const blErrManualDraft = new Set();
  const blRowsDraft = new Map();   // group raw key → row composite keys
  let blRowSeed = 0;
  function blRowKeysOf(groupKey) {
    if (!blRowsDraft.has(groupKey) || !blRowsDraft.get(groupKey).length) blRowsDraft.set(groupKey, [groupKey]);
    return blRowsDraft.get(groupKey);
  }
  function blNewRowKey(groupKey) {
    blRowSeed += 1;
    const rowKey = `${groupKey}|r${Date.now().toString(36)}${blRowSeed}`;
    blRowsDraft.set(groupKey, [...blRowKeysOf(groupKey), rowKey]);
    return rowKey;
  }
  function blRemoveRow(groupKey, rowKey) {
    const rows = blRowKeysOf(groupKey).filter(k => k !== rowKey);
    blRowsDraft.set(groupKey, rows.length ? rows : [groupKey]);
    [blOutDraft, blQtyDraft, blUsedDraft, blErrDraft].forEach(map => map.delete(rowKey));
    blErrManualDraft.delete(rowKey);
  }
  // Nhóm các kích thước CÒN LẠI của các phiếu Gia công đã chọn (gộp cùng cỡ)
  function bulligGcGroups() {
    const map = new Map();
    const exId = state.x2BulligEditId;
    bulligPicked().forEach(id => {
      const p = (khoNoteInputPool('bullig', exId) || []).find(x => x.id === String(id));
      if (!p || p.pending) return;
      p.sizes.forEach(s => {
        if (!(Number(s.remaining) > 0)) return;
        const cur = map.get(s.sizeKey) || { key: s.sizeKey, dims: s.dims, inQty: 0, noteIds: [] };
        cur.inQty += Number(s.remaining) || 0;
        if (!cur.noteIds.includes(p.id)) cur.noteIds.push(p.id);
        map.set(s.sizeKey, cur);
      });
    });
    return [...map.values()].sort((a, b) => b.inQty - a.inQty);
  }
  function blNumDraft(map, key, precision) {
    const scale = Math.pow(10, precision || 0);
    return Math.max(0, Math.round((Number(map.get(key)) || 0) * scale) / scale);
  }
  // Hệ số quy đổi cho 1 dòng (theo kích thước thành phẩm đang nhập)
  function blConvOf(key) {
    const raw = String(blOutDraft.get(key) || '').trim();
    const d = raw ? raw.split(/[x×*,;\s]+/).map(s => Number(String(s).trim())).filter(v => Number.isFinite(v) && v > 0) : [];
    const outKey = d.length >= 3 ? dimKeyOf(d[0], d[1], d[2]) : '';
    return bulligConvertInfo(outKey);
  }
  function blEquivalentOf(key) {
    const qty = blNumDraft(blQtyDraft, key);
    const factor = blConvOf(key).factor;
    return Math.round((factor > 0 ? qty / factor : qty) * 1000) / 1000;
  }
  function blUsedOf(key, equivalent, err) {
    return blUsedDraft.has(key)
      ? blNumDraft(blUsedDraft, key)
      : Math.round((equivalent + err) * 1000) / 1000;
  }
  function updateBulligAutoError(key) {
    if (!blUsedDraft.has(key)) return;
    const used = blNumDraft(blUsedDraft, key);
    const equivalent = blEquivalentOf(key);
    blErrDraft.set(key, Math.max(0, Math.round((used - equivalent) * 1000) / 1000));
    blErrManualDraft.delete(key);
  }
  function blResolveAttrKey(attrKey) {
    if (!attrKey) return '';
    // Exact attr/row key wins first, including composite keys.
    for (const rows of blRowsDraft.values()) {
      if (rows && rows.includes(attrKey)) return attrKey;
    }
    if (blRowsDraft.has(attrKey)) {
      const rows = blRowsDraft.get(attrKey);
      if (rows && rows.length) return rows[0];
    }
    return attrKey;
  }
  // Vẽ bảng tổng hợp (ẩn khi chưa chọn phiếu / đang ở Chọn thanh)
  function renderX2BulligGroups() {
    const box = document.getElementById('x2-bl-groups');
    if (!box) return;
    const kind = ((document.getElementById('x2-bl-kind') || {}).value) || 'gc';
    if (kind !== 'gc') { box.style.display = 'none'; box.innerHTML = ''; return; }
    const groups = bulligGcGroups();
    if (!groups.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = '';
    const rows = groups.map(g => {
      const inCell = `<span class="x2-nan-chip">${comboLabel({ d: g.dims[0], r: g.dims[1], t: g.dims[2] })}</span>${g.noteIds.length > 1 ? ` <small class="x2-btinh-src">${g.noteIds.length} phiếu</small>` : ''}`;
      const rowHtml = blRowKeysOf(g.key).map(rowKey => {
        const attrKey = (rowKey === g.key ? g.key : rowKey);
        const raw = String(blOutDraft.get(rowKey) || '');
        const qty = blNumDraft(blQtyDraft, rowKey);
        const err = blNumDraft(blErrDraft, rowKey, 3);
        const equivalent = blEquivalentOf(rowKey);
        const used = blUsedOf(rowKey, equivalent, err);
        const rawUsed = blUsedDraft.has(rowKey) ? String(blNumDraft(blUsedDraft, rowKey)) : '';
        return `<tr data-bl-row="${escapeHTML(rowKey)}" data-bl-group="${escapeHTML(g.key)}" data-row-key="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}">
          <td class="x2-btinh-in-cell">${inCell}</td>
          <td class="text-right x2-btinh-qty-cell"><strong>${fmtThanh(g.inQty)}</strong></td>
          <td class="x2-btinh-out-cell"><input type="text" class="x2-btinh-out-text" data-bl-out="${escapeHTML(attrKey)}" data-row-key="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}" list="x2-bl-out-list" placeholder="VD: 1250x80x12" autocomplete="off" value="${escapeHTML(raw)}"></td>
          <td class="x2-btinh-ok-cell"><input type="number" class="x2-btinh-ok" data-bl-qty="${escapeHTML(attrKey)}" data-row-key="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}" min="0" step="1" placeholder="0" value="${qty ? qty : ''}"></td>
          <td class="x2-btinh-ok-cell"><input type="number" class="x2-btinh-ok" data-bl-used="${escapeHTML(attrKey)}" data-row-key="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}" min="0" step="1" placeholder="Tự tính" value="${escapeHTML(rawUsed)}"></td>
          <td class="x2-btinh-ok-cell"><input type="number" class="x2-btinh-ok x2-bl-err" data-bl-err="${escapeHTML(attrKey)}" data-row-key="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}" min="0" step="0.001" placeholder="0" value="${err ? err : ''}"></td>
          <td class="text-right x2-btinh-ton-cell"><strong class="x2-btinh-ton">${fmtThanh(Math.max(0, Math.round((g.inQty - used) * 1000) / 1000))}</strong></td>
          <td class="x2-btinh-actions"><button type="button" class="btn btn-sm x2-bl-remove-row" data-bl-remove="${escapeHTML(rowKey)}" data-key="${escapeHTML(g.key)}" title="Xóa dòng" ${blRowKeysOf(g.key).length === 1 ? 'disabled' : ''}>Xóa dòng</button></td>
        </tr>`;
      }).join('');
      return rowHtml + `<tr class="x2-bl-add-row"><td colspan="8"><button type="button" class="btn btn-sm" data-bl-add="${escapeHTML(g.key)}">+ Thêm sản phẩm</button></td></tr>`;
    }).join('');
    box.innerHTML = `
      <div class="x2-btinh-groups-head" title="Nhập kích thước thành phẩm và số lượng gia công. Nhập thô dùng để tự tính lỗi; để trống nếu muốn nhập lỗi thủ công.">
        <i data-lucide="calculator"></i> Tổng hợp theo kích thước lô
      </div>
      <div class="x2-btinh-group-scroll">
        <table class="data-table x2-btinh-group-table">
          <thead><tr>
            <th title="Kích thước thanh thô TRƯỚC khi gia công (trong phiếu xuất)">K.thước vào</th>
            <th class="text-right" title="Tổng thanh thô của kích thước này còn lại trong phiếu">SL vào</th>
            <th title="Kích thước THÀNH PHẨM làm ra (nhập 1 dòng, VD 1250x80x12)">K.thước thành phẩm</th>
            <th title="Số thanh THÀNH PHẨM gia công được">SL gia công</th>
            <th title="Số thanh thô thực dùng; nhập để tự tính lỗi = Thô dùng − Thô tương đương">Thô dùng</th>
            <th title="Số thanh THÔ bị lỗi trong lúc gia công">SL lỗi</th>
            <th class="text-right" title="Tồn = vào − thô tương đương − lỗi — phần phiếu CHƯA dùng">Tồn</th>
            <th>Thao tác</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    box.querySelectorAll('[data-bl-add]').forEach(btn => {
      btn.addEventListener('click', () => { blNewRowKey(btn.getAttribute('data-bl-add')); renderX2BulligGroups(); });
    });
    box.querySelectorAll('[data-bl-remove]').forEach(btn => {
      btn.addEventListener('click', () => {
        blRemoveRow(btn.getAttribute('data-key'), btn.getAttribute('data-bl-remove'));
        renderX2BulligGroups();
        updateBulligGroupNumbers();
      });
    });
    initLucide();
  }
  // Nhập liệu bảng tổng hợp Gia công (uỷ nhiệm 'input' trên #x2-bl-groups)
  function onBulligGroupInput(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return;
    const raw = t.value;
    const v = Number(raw);
    const bad = (raw === '' || raw == null || !Number.isFinite(v));
    const attrOut = t.getAttribute('data-bl-out');
    const outKey = attrOut ? blResolveAttrKey(attrOut) : '';
    if (outKey) {
      blOutDraft.set(outKey, String(raw || '').trim());
      updateBulligAutoError(outKey);
      updateBulligGroupNumbers();
      return;
    }
    const attrQty = t.getAttribute('data-bl-qty');
    const qtyKey = attrQty ? blResolveAttrKey(attrQty) : '';
    if (qtyKey) {
      if (bad) blQtyDraft.delete(qtyKey); else blQtyDraft.set(qtyKey, Math.max(0, Math.floor(v)));
      updateBulligAutoError(qtyKey);
      updateBulligGroupNumbers(); return;
    }
    const attrUsed = t.getAttribute('data-bl-used');
    const usedKey = attrUsed ? blResolveAttrKey(attrUsed) : '';
    if (usedKey) {
      if (bad) blUsedDraft.delete(usedKey);
      else blUsedDraft.set(usedKey, Math.max(0, Math.floor(v)));
      updateBulligAutoError(usedKey);
      updateBulligGroupNumbers();
      return;
    }
    const attrErr = t.getAttribute('data-bl-err');
    const errKey = attrErr ? blResolveAttrKey(attrErr) : '';
    if (errKey) {
      if (bad) {
        blErrDraft.delete(errKey);
        blErrManualDraft.delete(errKey);
      } else {
        blErrDraft.set(errKey, Math.max(0, Math.round(v * 1000) / 1000));
        blErrManualDraft.add(errKey);
      }
      updateBulligGroupNumbers(); return;
    }
  }
  // Cập nhật SL lỗi + Tồn từng dòng mà không vẽ lại bảng, giữ nguyên con trỏ nhập.
  function updateBulligGroupNumbers() {
    const box = document.getElementById('x2-bl-groups');
    if (box && typeof box.querySelectorAll === 'function') {
      const rows = box.querySelectorAll('tr[data-bl-row]');
      rows.forEach(row => {
        const rowKey = row.getAttribute('data-bl-row');
        const groupKey = row.getAttribute('data-bl-group');
        const g = bulligGcGroups().find(x => x.key === groupKey);
        if (!g || !rowKey) return;
        const equivalent = blEquivalentOf(rowKey);
        const err = blNumDraft(blErrDraft, rowKey, 3);
        const used = blUsedOf(rowKey, equivalent, err);
        const groupKeys = blRowKeysOf(groupKey);
        let usedBefore = 0;
        for (const k of groupKeys) {
          if (k === rowKey) break;
          usedBefore += blUsedOf(k, blEquivalentOf(k), blNumDraft(blErrDraft, k, 3));
        }
        const ton = Math.max(0, Math.round((g.inQty - usedBefore - used) * 1000) / 1000);
        const errEl = row.querySelector('.x2-bl-err');
        const tonEl = row.querySelector('.x2-btinh-ton');
        if (errEl) errEl.value = String(err);
        if (tonEl) tonEl.textContent = fmtThanh(ton);
      });
    }
    renderX2BulligCalc();
  }

  // ─── ẨN/HIỆN FORM theo CÔNG ĐOẠN NHỎ ───────────────────────────
  // ─── RESET FORM BULLIG (về GIA CÔNG, trắng sạch) ───────────────
  function resetXuong2BulligForm() {
    state.x2BulligEditId = null;
    state.x2BulligLotOpen = false;   // đóng danh sách phiếu
    bulligClearPicks();
    blOutDraft.clear();
    blQtyDraft.clear();
    blUsedDraft.clear();
    blErrDraft.clear();
    blErrManualDraft.clear();
    blRowsDraft.clear();
    ['x2-bl-gc-qty', 'x2-bl-out', 'x2-bl-ct-ok', 'x2-bl-ct-err'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const d = document.getElementById('x2-bl-date');
    if (d) d.value = '';
    syncX2ShiftField('x2-bl-shift', 'Xưởng 2', '', isBulligGcPos);
    const kind = document.getElementById('x2-bl-kind');
    if (kind) kind.value = 'gc';
    fillXuong2BulligOptions();
    fillX2BulligOutSuggestions();
    renderX2BulligLotList();
    syncX2BulligKindRows();
    renderX2BulligGroups();
    renderX2BulligCalc();
    syncX2BulligEditBanner();
  }

  // Sau khi LƯU GHI MỚI: giữ ngày + công đoạn nhỏ + lựa chọn để nhập tiếp;
  // ─── LƯU FORM BULLIG (THÊM / SỬA) ──────────────────────────────
  function handleXuong2BulligSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const kind = syncX2BulligKindRows();
    const dateVal = (document.getElementById('x2-bl-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày không được để trống!', 'error'); return; }
    const shiftIdx = x2ShiftValueOf('x2-bl-shift');
    const snap = hrBulligSnapshot(dateVal, kind, shiftIdx);

    let payload;
    if (kind === 'ct') {
      // ── CHỌN THANH ──
      const sizeKey = ((document.getElementById('x2-bl-ct-size') || {}).value) || '';
      const cand = bulligCtCandidates().find(c => c.sizeKey === sizeKey);
      const remaining = cand ? bulligGcQtyOf(sizeKey) - bulligCtQtyOf(sizeKey) : 0;
      const ok = Number((document.getElementById('x2-bl-ct-ok') || {}).value) || 0;
      const err = Number((document.getElementById('x2-bl-ct-err') || {}).value) || 0;
      if (!sizeKey || !cand) { showToast('Hãy chọn Loại thanh (kích thước thành phẩm đã Gia công)!', 'error'); return; }
      if (!Number.isFinite(ok) || ok < 0 || !Number.isFinite(err) || err < 0) { showToast('Số lượng đạt/lỗi phải là số không âm!', 'error'); return; }
      if (ok + err <= 0) { showToast('Tổng số lượng chọn (đạt + lỗi) phải lớn hơn 0!', 'error'); return; }
      if (ok + err > remaining) { showToast(`Vượt số thanh còn lại của cỡ này (còn ${fmtThanh(remaining)} thanh)!`, 'error'); return; }
      const dims = cand.dims;
      const unitVol = dims[0] > 0 ? unitVolOf(dims[0], dims[1], dims[2]) : 0;
      payload = {
        kind: 'ct',
        date: dateVal,
        week: materialWeekLabel(dateVal),
        inSizeKey: sizeKey,
        inDims: dims,
        qtyOk: ok,
        qtyErr: err,
        unitVol,
        worker: snap.worker, workTime: snap.workTime,
        workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
        , shiftIdx: shiftIdx == null ? undefined : shiftIdx
      };
    } else {
      // ── GIA CÔNG (nguồn = PHIẾU XUẤT mục Bullig — bảng tổng hợp theo kích thước) ──
      // Mỗi dòng = 1 kích thước: KT thành phẩm · SL gia công · Thô dùng tùy chọn · SL lỗi.
      const groups = bulligGcGroups();
      if (!bulligPicked().length) { showToast('Hãy chọn ít nhất 1 PHIẾU XUẤT mục đích "Bullig"!', 'error'); return; }
      if (!groups.length) { showToast('Chưa có kích thước nào trong các phiếu đã chọn!', 'error'); return; }
      const recs = [];
      let skipped = 0;
      for (const g of groups) {
        let cumulativeNeed = 0;
        for (const rowKey of blRowKeysOf(g.key)) {
          const raw = String(blOutDraft.get(rowKey) || '').trim();
          const outDims = raw ? raw.split(/[x×*,;\s]+/).map(s => Number(String(s).trim())).filter(v => Number.isFinite(v) && v > 0).slice(0, 3) : [];
          const quantity = blNumDraft(blQtyDraft, rowKey);
          const errTho = blNumDraft(blErrDraft, rowKey, 3);
          const hasRawUsed = blUsedDraft.has(rowKey);
          const rawUsed = hasRawUsed ? blNumDraft(blUsedDraft, rowKey) : null;
          if (quantity <= 0 && errTho <= 0 && (!hasRawUsed || rawUsed <= 0)) { skipped++; continue; }
          if (quantity <= 0) { showToast(`Kích thước ${g.key}: nhập SỐ LƯỢNG GIA CÔNG ĐƯỢC (lớn hơn 0)!`, 'error'); return; }
          if (outDims.length < 3) { showToast(`Kích thước ${g.key}: nhập KÍCH THƯỚC THÀNH PHẨM (VD 1250x80x12)!`, 'error'); return; }
          const outSizeKey = dimKeyOf(outDims[0], outDims[1], outDims[2]);
          const factor = bulligConvertInfo(outSizeKey).factor;
          const qtyIn = factor > 0 ? Math.round((quantity / factor) * 1000) / 1000 : quantity;
          if (hasRawUsed && rawUsed + 0.001 < qtyIn) { showToast(`Kích thước ${g.key}: Thô dùng (${fmtThanh(rawUsed)}) nhỏ hơn Thô tương đương (${fmtThanh(qtyIn)})!`, 'error'); return; }
          const need = hasRawUsed ? rawUsed : Math.round((qtyIn + errTho) * 1000) / 1000;
          cumulativeNeed = Math.round((cumulativeNeed + need) * 1000) / 1000;
          if (cumulativeNeed > g.inQty) { showToast(`Kích thước ${g.key}: tổng thô dùng (${fmtThanh(cumulativeNeed)}) vượt tồn (${fmtThanh(g.inQty)})!`, 'error'); return; }

          const alloc = khoNoteAllocate(g.noteIds, g.key, cumulativeNeed, state.x2BulligEditId);
          if (!alloc.ok) { showToast(`Kích thước ${g.key}: các phiếu không đủ ${fmtThanh(cumulativeNeed)} thanh thô!`, 'error'); return; }
          const rowUses = [], rowLots = [];
          // Rebuild row allocation by sequential FIFO cursor using cumulative source totals
          let cursor = cumulativeNeed - need;
          let remainingRow = need;
          for (const u of alloc.uses) {
            const uQty = Number(u.qty) || 0;
            if (cursor >= uQty) { cursor -= uQty; continue; }
            const take = Math.min(uQty - cursor, remainingRow);
            if (take > 0) {
              rowUses.push({ ...u, qty: take });
              const lotIndex = rowLots.findIndex(l => l.batchId === u.batchId);
              if (lotIndex >= 0) rowLots[lotIndex].qty += take;
              else rowLots.push({ batchId: u.batchId, code: '', qty: take });
              remainingRow -= take;
            }
            cursor = 0;
            if (remainingRow <= 0) break;
          }
          const unitVol = unitVolOf(outDims[0], outDims[1], outDims[2]);
          recs.push({
            kind: 'gc', date: dateVal, week: materialWeekLabel(dateVal),
            batchId: rowLots[0] ? rowLots[0].batchId : '',
            sources: rowLots.map(l => ({ batchId: l.batchId, code: l.code || '', qty: l.qty })),
            noteUses: rowUses,
            gcTotalPicked: g.inQty, quantity, qtyIn: need,
            qtyRawUsed: hasRawUsed ? rawUsed : null, qtyErr: errTho,
            qtyErrManual: blErrManualDraft.has(rowKey), convertFactor: factor,
            inSizeKey: g.key, inDims: g.dims, outDims, outSizeKey, unitVol,
            volume: Math.round(quantity * unitVol * 10000) / 10000,
            worker: snap.worker, workTime: snap.workTime,
            workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
            , shiftIdx: shiftIdx == null ? undefined : shiftIdx
          });
        }
      }
      if (!recs.length) {
        showToast('Chưa nhập số liệu cho dòng nào — nhập K.thước thành phẩm + SL gia công rồi bấm Lưu!', 'error');
        return;
      }
      if (state.x2BulligEditId) {
        const rec = (state.xuong2BulligRecords || []).find(r2 => r2.id === state.x2BulligEditId);
        if (!rec) { showToast('Không tìm thấy lượt Bullig cần sửa!', 'error'); return; }
        Object.assign(rec, recs[0], { updatedAt: new Date().toISOString() });
        if (recs.length > 1) {
          const tail = recs.slice(1).map((rc, i) => Object.assign({
            id: 'x2bl-' + Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 7),
            createdAt: new Date().toISOString()
          }, rc));
          state.xuong2BulligRecords.push(...tail);
        }
        saveXuong2Bullig();
        showToast(recs.length > 1 ? `Đã cập nhật và thêm ${recs.length} dòng sản phẩm Gia công!` : 'Đã cập nhật lượt Gia công!', 'success');
        resetXuong2BulligForm();
      } else {
        (state.xuong2BulligRecords = state.xuong2BulligRecords || []);
        recs.forEach((rc, i) => {
          state.xuong2BulligRecords.push(Object.assign({
            id: 'x2bl-' + Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 7),
            createdAt: new Date().toISOString()
          }, rc));
        });
        saveXuong2Bullig();
        showToast(`Đã ghi ${recs.length} lượt Gia công (Bullig)` + (skipped ? ` · bỏ qua ${skipped} dòng chưa nhập số liệu` : '') + '!', 'success');
        keepBulligFormAfterSave();
      }
      renderX2BulligCard();
      return;
    }

    if (state.x2BulligEditId) {
      const rec = (state.xuong2BulligRecords || []).find(r2 => r2.id === state.x2BulligEditId);
      if (!rec) { showToast('Không tìm thấy lượt Bullig cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2Bullig();
      showToast('Đã cập nhật lượt Bullig!', 'success');
      resetXuong2BulligForm();
    } else {
      (state.xuong2BulligRecords = state.xuong2BulligRecords || []).push({
        id: 'x2bl-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2Bullig();
      showToast(`Đã ghi lượt ${bulligKindLabel(payload.kind)} (Bullig)!`, 'success');
      keepBulligFormAfterSave();
    }
    renderX2BulligCard();
  }

  // ─── SỬA / XÓA LƯỢT BULLIG ─────────────────────────────────────
  function editXuong2Bullig(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BulligRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x2BulligEditId = id;
    const kindEl = document.getElementById('x2-bl-kind');
    if (kindEl) kindEl.value = rec.kind === 'ct' ? 'ct' : 'gc';
    syncX2BulligKindRows();
    const d = document.getElementById('x2-bl-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-bl-shift', 'Xưởng 2', rec.date || '', rec.kind === 'ct' ? isBulligCtPos : isBulligGcPos);
    const sh = document.getElementById('x2-bl-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
    if (rec.kind === 'ct') {
      fillXuong2BulligOptions();
      const s = document.getElementById('x2-bl-ct-size');
      if (s) s.value = rec.inSizeKey || '';
      const ok = document.getElementById('x2-bl-ct-ok');
      if (ok) ok.value = Number(rec.qtyOk) || 0;
      const er = document.getElementById('x2-bl-ct-err');
      if (er) er.value = Number(rec.qtyErr) || 0;
    } else {
      blOutDraft.clear();
      blQtyDraft.clear();
      blUsedDraft.clear();
      blErrDraft.clear();
      blErrManualDraft.clear();
      blRowsDraft.clear();
      // Nguồn PHIẾU XUẤT: chọn lại đúng phiếu đã dùng (noteUses) hoặc dữ liệu cũ (lô)
      if (Array.isArray(rec.noteUses) && rec.noteUses.length) {
        const noteIds = [...new Set(rec.noteUses.map(u => String(u.noteId)))];
        state.x2BulligPicked = noteIds;
      } else {
        const srcs = Array.isArray(rec.sources) && rec.sources.length ? rec.sources : (rec.batchId ? [{ batchId: rec.batchId }] : []);
        state.x2BulligPicked = srcs.map(x => String(x.batchId || '')).filter(Boolean);
      }
      // Khôi phục BẢNG TỔNG HỢP theo dòng: kích thước THÔ nguồn (key) → TP · SL · lỗi
      const od0 = Array.isArray(rec.outDims) ? rec.outDims : [];
      const inKey = String(rec.inSizeKey ||
        (rec.inDims && rec.inDims.length === 3 ? dimKeyOf(rec.inDims[0], rec.inDims[1], rec.inDims[2]) : '') || '');
      if (inKey) {
        blRowsDraft.set(inKey, [inKey]);
        blOutDraft.set(inKey, (od0[0] > 0) ? `${od0[0]}x${od0[1]}x${od0[2]}` : '');
        blQtyDraft.set(inKey, Math.round(Number(rec.quantity) || 0));
        blErrDraft.delete(inKey);
        blErrManualDraft.delete(inKey);
        if (rec.qtyRawUsed != null && Number.isFinite(Number(rec.qtyRawUsed))) {
          const used = Math.max(0, Math.floor(Number(rec.qtyRawUsed)));
          blUsedDraft.set(inKey, used);
          blErrDraft.set(inKey, Math.max(0, Math.round((used - blEquivalentOf(inKey)) * 1000) / 1000));
        } else {
          blUsedDraft.delete(inKey);
          blErrDraft.set(inKey, Number.isFinite(Number(rec.qtyErr)) ? Number(rec.qtyErr) : 0);
          blErrManualDraft.add(inKey);
        }
        if (rec.qtyErrManual === true) blErrManualDraft.add(inKey);
        else blErrManualDraft.delete(inKey);
      }
      fillXuong2BulligOptions();
      renderX2BulligLotList();
      renderX2BulligGroups();
      const q = document.getElementById('x2-bl-gc-qty');
      if (q) q.value = Number(rec.quantity) || 0;
      const outEl = document.getElementById('x2-bl-out');
      if (outEl) outEl.value = (od0[0] > 0) ? `${od0[0]}x${od0[1]}x${od0[2]}` : '';
    }
    fillX2BulligOutSuggestions();
    renderX2BulligCalc();
    syncX2BulligEditBanner();
  }

  function deleteXuong2Bullig(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BulligRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = bulligDisplay(rec);
    const desc = rec.kind === 'ct'
      ? `${comboLabel({ d: d.inDims[0], r: d.inDims[1], t: d.inDims[2] })} · đạt ${fmtThanh(d.qtyOk)} / lỗi ${fmtThanh(d.qtyErr)} thanh`
      : `${fmtThanh(d.quantity)}/${fmtThanh(d.gcTotalPicked)} thanh · ${d.outSizeKey}`;
    if (!confirm(`Xóa lượt ${bulligKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)} (${desc})?`)) return;
    trackDeleted('xuong2BulligRecords', id);
    state.xuong2BulligRecords = (state.xuong2BulligRecords || []).filter(r => r.id !== id);
    if (state.x2BulligEditId === id) resetXuong2BulligForm();
    saveXuong2Bullig();
    renderX2BulligCard();
    showToast('Đã xóa lượt Bullig!', 'success');
  }

  // ─── THỐNG KÊ NHANH CỦA VỊ TRÍ BULLIG ──────────────────────────
  function renderX2BulligStats() {
    const box = document.getElementById('x2-bl-stats');
    if (!box) return;
    const disp = (state.xuong2BulligRecords || []).map(bulligDisplay);
    const gc = disp.filter(d => d.kind === 'gc');
    const ct = disp.filter(d => d.kind === 'ct');
    const gcTho = gc.reduce((s, d) => s + d.qtyIn, 0);        // thanh THÔ đã dùng để gia công
    const gcOut = gc.reduce((s, d) => s + d.quantity, 0);     // SỐ THÀNH PHẨM gia công được
    const okQty = ct.reduce((s, d) => s + d.qtyOk, 0);
    const errQty = ct.reduce((s, d) => s + d.qtyErr, 0);
    const totalChosen = okQty + errQty;
    const rate = totalChosen > 0 ? (okQty / totalChosen) * 100 : null;
    box.innerHTML = `
      <div class="material-stat" title="Tổng số thanh thành phẩm đã gia công được.">
        <span class="material-stat-value">${fmtThanh(gcOut)}</span>
        <span class="material-stat-label">Gia công được</span>
        <span class="material-stat-detail">${gc.length} lượt</span>
      </div>
      <div class="material-stat" title="Tổng số thanh thô đã dùng cho Gia công.">
        <span class="material-stat-value">${fmtThanh(gcTho)}</span>
        <span class="material-stat-label">Thô đã dùng</span>
        <span class="material-stat-detail">Đầu vào Gia công</span>
      </div>
      <div class="material-stat" title="Số thanh đạt sau công đoạn Chọn thanh.">
        <span class="material-stat-value">${fmtThanh(okQty)}</span>
        <span class="material-stat-label">Chọn đạt</span>
        <span class="material-stat-detail">${ct.length} lượt · lỗi ${fmtThanh(errQty)}</span>
      </div>
      <div class="material-stat" title="Tỷ lệ đạt = thanh đạt ÷ tổng thanh đã chọn.">
        <span class="material-stat-value">${rate == null ? '—' : fmtRatio(rate) + '%'}</span>
        <span class="material-stat-label">Tỷ lệ đạt</span>
        <span class="material-stat-detail">Tổng chọn ${fmtThanh(totalChosen)} thanh</span>
      </div>`;
  }

  // ─── BẢNG LỊCH SỬ BULLIG — NHÓM THEO NGÀY, THẺ NGÀY CHIA 2 VÙNG ──
  // 1 thẻ ngày chứa cả 2 công đoạn nhỏ chạy đồng thời:
  //   • VÙNG 1 "Gia công": nguồn lô · SL x/tổng đã chọn · K.thước thành phẩm · Thể tích
  //   • VÙNG 2 "Chọn thanh": Loại thanh · SL đạt · SL lỗi · Tổng · Tỷ lệ đạt
  // Đầu thẻ (chung): Ngày · Người làm 2 phân vị · Giờ HC/TC từng phân vị ·
  // Công suất + Hiệu suất TỪNG công đoạn (÷ định mức tháng tương ứng).
  function renderX2BulligTable() {
    const box = document.getElementById('x2-bl-day-cards');
    if (!box) return;
    const allRecords = state.xuong2BulligRecords || [];
    const search = bulligNorm(String((document.getElementById('x2-bl-history-search') || {}).value || '').trim());
    const dateFilter = String((document.getElementById('x2-bl-history-date') || {}).value || '');
    const kindFilter = String((document.getElementById('x2-bl-history-kind') || {}).value || '');
    const filterActive = !!(search || dateFilter || kindFilter);
    const list = x2SortByDateDesc([...allRecords].filter(r => {
      if (dateFilter && String(r.date || '') !== dateFilter) return false;
      if (kindFilter && (r.kind || 'gc') !== kindFilter) return false;
      if (!search) return true;
      const d = bulligDisplay(r);
      const haystack = bulligNorm([
        d.lotCodes, d.outSizeKey, d.inSizeKey, d.materialType, d.supplier,
        r.worker, r.workTime, bulligKindLabel(r.kind || 'gc')
      ].join(' '));
      return haystack.includes(search);
    }));
    const countEl = document.getElementById('x2-bl-table-count');
    // TỔNG số thanh THÔ đã sử dụng của toàn bộ lịch sử (hiện ngay ở thanh tiêu đề)
    const totalTho = list.map(bulligDisplay).filter(d => d.kind === 'gc').reduce((s, d) => s + (Number(d.qtyIn) || 0), 0);
    if (countEl) {
      countEl.textContent = list.length
        ? `${list.length} lượt${filterActive ? ' phù hợp' : ''} · thô đã dùng ${fmtThanh(totalTho)} thanh`
        : (filterActive ? 'Không có kết quả' : '');
      countEl.title = filterActive ? `Đang lọc từ ${allRecords.length} lượt Bullig.` : 'Tổng số lượt và thanh thô trong lịch sử.';
    }
    const clearFilter = document.getElementById('btn-x2-bl-filter-clear');
    if (clearFilter) clearFilter.disabled = !filterActive;
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="package"></i>
          <div>${filterActive ? 'Không có lượt Bullig phù hợp bộ lọc.' : 'Chưa có lượt Bullig nào.'}</div>
        </div>`;
      initLucide();
      return;
    }
    const groups = x2GroupByDate(list);
    let html = '';
    for (const [date, rows] of groups) html += bulligDayCardHtml(date, rows);
    box.innerHTML = html;
    initLucide();
  }

  // Tính công suất + hiệu suất 1 công đoạn nhỏ trong ngày
  function bulligCapOf(disp, kind) {
    const rows = disp.filter(d => d.kind === kind);
    const qty = kind === 'ct'
      ? rows.reduce((s, d) => s + d.qtyOk + d.qtyErr, 0)
      : rows.reduce((s, d) => s + d.quantity, 0);
    // Each row carries the same total daily position hours; count them once.
    const hours = rows.length ? (Number(rows[0].workHours) || 0) : 0;
    const date = disp.length ? disp[0].date : '';
    // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ làm khi tính CÔNG SUẤT → HIỆU SUẤT
    const hoursEff = stageEffHours('bullig', date, hours);
    const incH = stageIncidentOf('bullig', date);
    const cap = hoursEff > 0 ? (qty / hoursEff) : null;
    const rate = bulligRateOf(date, kind);
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    return { qty, hours, hoursEff, incH, cap, rate, eff };
  }

  // Nhãn Hiệu suất của 1 công đoạn nhỏ (kèm tooltip giải thích cách tính)
  function bulligEffHtml(capInfo, kindLabel) {
    const eff = capInfo.eff;
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
    const effTip = eff == null
      ? `Chưa đủ dữ liệu (thiếu giờ ${kindLabel} / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức công suất ${kindLabel} cho tháng này)`
      : `Hiệu suất = Công suất thực tế (${fmtThanh(capInfo.cap)} thanh/h = ${fmtThanh(capInfo.qty)} thanh ÷ ${fmtRatio(capInfo.hoursEff)} giờ${capInfo.incH > 0 ? ` [đã trừ ${fmtGio(capInfo.incH)}h sự cố]` : ''}) ÷ Định mức ${kindLabel} (${fmtThanh(capInfo.rate)} thanh/h)`;
    return `<span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">H.suất ${kindLabel}: <strong>${effTxt}</strong></span>`;
  }

  // 1 DÒNG NHÁNH VÙNG 1: GIA CÔNG — nguồn lô ghi rõ KÍCH THƯỚC + PHÂN LOẠI +
  // SỐ LƯỢNG thô: "1250×24×7(A1,2.016)" · SL gia công được / tối đa · k.thước TP
  function bulligGcRowHtml(d) {
    const srcTxt = d.lots.length
      ? d.lots.map(x => `${bulligLotSizeText(x.batch)}(${escapeHTML(x.batch.bambooType || '—')},${fmtThanh(x.qty)})`).join(' + ')
      : '—';
    const lotCodes = d.lots.map(x => x.batch.code || '—').filter(Boolean).join(' + ');
    const sourceTip = [`Lô ${lotCodes || '—'}`, d.materialType, d.supplier ? `NCC ${d.supplier}` : ''].filter(Boolean).join(' · ');
    return `
      <tr class="x2-day-row" data-x2-bl-row="${escapeHTML(d.id)}">
        <td data-label="Nguồn" title="${escapeHTML(sourceTip)}">${srcTxt}</td>
        <td class="text-right" data-label="Gia công" title="Thô dùng ${fmtThanh(d.qtyIn)} thanh · hệ số ${fmtThanh(d.convertFactor)} thanh thành phẩm/thô"><strong>${fmtThanh(d.quantity)}</strong> <small style="color:var(--text-muted);">/ ${fmtThanh(d.maxOut)} thanh</small></td>
        <td data-label="Kích thước"><span class="x2-nan-chip">${escapeHTML(d.outSizeKey || '—')}</span></td>
        <td class="text-right" data-label="Thể tích" title="Thể tích thành phẩm gia công được"><strong style="color:#0f766e;">${d.volume.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small></td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-bl-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-bl-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }

  // 1 DÒNG NHÁNH VÙNG 2: CHỌN THANH (Loại thanh = THÀNH PHẨM sau Chọn thanh ·
  // đạt · lỗi · tổng · tỷ lệ đạt)
  function bulligCtRowHtml(d) {
    const rate = (d.qtyOk + d.qtyErr) > 0 ? (d.qtyOk / (d.qtyOk + d.qtyErr)) * 100 : null;
    return `
      <tr class="x2-day-row" data-x2-bl-row="${escapeHTML(d.id)}">
        <td data-label="Loại thanh" title="Kích thước thành phẩm sau Chọn thanh giữ nguyên theo cỡ đã chọn"><span class="x2-nan-chip">${escapeHTML(d.inSizeKey || '—')}</span></td>
        <td class="text-right" data-label="Đạt"><strong style="color:#16a34a;">${fmtThanh(d.qtyOk)}</strong></td>
        <td class="text-right" data-label="Lỗi"><strong style="color:#b45309;">${fmtThanh(d.qtyErr)}</strong></td>
        <td class="text-right" data-label="Tổng chọn" title="Tổng chọn = số thanh đạt + số thanh lỗi"><strong>${fmtThanh(d.inQty)}</strong> <small style="color:var(--text-muted);">thanh</small></td>
        <td class="text-right" data-label="Tỷ lệ đạt" title="Tỷ lệ đạt = thanh đạt ÷ tổng thanh đã chọn">${rate == null ? '—' : `<strong style="color:${rate >= 90 ? '#16a34a' : '#b45309'};">${fmtRatio(rate)}%</strong>`}</td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-bl-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-bl-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }

  // 1 THẺ NGÀY của vị trí Bullig — chia 2 VÙNG công đoạn nhỏ trên CÙNG thẻ
  function bulligDayCardHtml(date, rows) {
    const disp = rows.map(bulligDisplay);
    const gcDisp = disp.filter(d => d.kind === 'gc');
    const ctDisp = disp.filter(d => d.kind === 'ct');
    // Người làm + giờ HC/TC: dữ liệu SỐNG từ Bảng bố trí; mất bố trí → snapshot lượt
    const liveGc = hrBulligGcAssignmentsOf(date);
    const liveCt = hrBulligCtAssignmentsOf(date);
    const workerBlock = (live, snapRows, label) => {
      const workers = live.length
        ? live.map(a => ({ name: a.name, time: posTimeStr(a) }))
        : snapRows;
      if (!workers.length) return '';
      const main = `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`;
      const more = workers.length > 1
        ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
        : '';
      return `<span class="x2-day-cutters" title="Người ${label} — tự động từ Bảng bố trí vị trí '${label}' (tab Nhân Sự) đúng ngày">
        <i data-lucide="users"></i> ${label}: ${main} ${more}</span>`;
    };
    const spGc = liveGc.length ? sumPosHoursSplit(liveGc, date) : null;
    const spCt = liveCt.length ? sumPosHoursSplit(liveCt, date) : null;
    const hoursTxt = (sp) => {
      if (!sp) return '<em style="color:var(--text-muted);">—</em>';
      return `<span class="x2-hours-hc">${fmtRatio(sp.hc)}h HC</span><span class="x2-hours-tc">${fmtRatio(sp.tc)}h TC</span>`;
    };
    const hoursTip = 'Thời gian = tổng giờ công phân vị trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)';
    const gcCap = bulligCapOf(disp, 'gc');
    const ctCap = bulligCapOf(disp, 'ct');
    const gcWorkerRows = gcDisp.length ? gcDisp[0].workerRows : [];
    const ctWorkerRows = ctDisp.length ? ctDisp[0].workerRows : [];
    const gcRows = gcDisp.map(d => bulligGcRowHtml(d)).join('');
    const ctRows = ctDisp.map(d => bulligCtRowHtml(d)).join('');
    // TỔNG của ngày: thành phẩm gia công được + TỔNG SỐ THANH THÔ ĐÃ SỬ DỤNG
    const gcOutSum = gcDisp.reduce((s, d) => s + (Number(d.quantity) || 0), 0);
    const gcThoSum = gcDisp.reduce((s, d) => s + (Number(d.qtyIn) || 0), 0);
    const ctOkSum = ctDisp.reduce((s, d) => s + (Number(d.qtyOk) || 0), 0);
    const ctErrSum = ctDisp.reduce((s, d) => s + (Number(d.qtyErr) || 0), 0);
    const ctRate = (ctOkSum + ctErrSum) > 0 ? (ctOkSum / (ctOkSum + ctErrSum)) * 100 : null;
    const gcFoot = gcDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="2">Gia công <strong>${fmtThanh(gcOutSum)}</strong></td><td colspan="3" class="text-right" title="Tổng thanh thô đã sử dụng">Thô dùng <strong>${fmtThanh(gcThoSum)}</strong></td></tr></tfoot>`
      : '';
    const ctFoot = ctDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="6">Đạt <strong>${fmtThanh(ctOkSum)}</strong> · lỗi <strong>${fmtThanh(ctErrSum)}</strong> · tỷ lệ <strong>${ctRate == null ? '—' : `${fmtRatio(ctRate)}%`}</strong></td></tr></tfoot>`
      : '';
    const emptyZone = (msg) => `
      <tr class="x2-day-row"><td colspan="5" style="color:var(--text-muted); font-style:italic; text-align:center; padding:8px;">${msg}</td></tr>`;
    return `
      <div class="x2-day-card">
        <div class="x2-day-head">
          <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
          ${workerBlock(liveGc, gcWorkerRows, 'Gia công')}
          ${workerBlock(liveCt, ctWorkerRows, 'Chọn thanh')}
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ Gia công: ${hoursTxt(spGc)}</span>
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ Chọn thanh: ${hoursTxt(spCt)}</span>
          <span class="x2-day-cap x2-bl-day-cap-primary" data-flag-show="see.perf.cap" title="Công suất Gia công = tổng thanh gia công được ÷ tổng giờ Gia công trong ngày">Gia công <strong>${gcCap.cap != null ? `${fmtThanh(gcCap.cap)} thanh/h` : '—'}</strong></span>
          ${bulligEffHtml(gcCap, 'Gia công')}
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất Chọn thanh = tổng thanh chọn (đạt + lỗi) ÷ tổng giờ Chọn thanh">Chọn <strong>${ctCap.cap != null ? `${fmtThanh(ctCap.cap)} thanh/h` : '—'}</strong></span>
          ${bulligEffHtml(ctCap, 'Chọn thanh')}
          ${stageIncidentInputHtml('bullig', date)}
        </div>
        ${x2ShiftBlockMulti(date, [
          { label: 'Gia công', groups: shiftGroupsFor(date, isBulligGcPos), qty: gcOutSum, unit: 'thanh/h', rate: bulligRateOf(date, 'gc'), incHours: gcCap.incH },
          { label: 'Chọn thanh', groups: shiftGroupsFor(date, isBulligCtPos), qty: (ctOkSum + ctErrSum), unit: 'thanh/h', rate: bulligRateOf(date, 'ct'), incHours: ctCap.incH }
        ], 0)}
        <!-- VÙNG 1: GIA CÔNG -->
        <div class="x2-bl-zone-head x2-bl-zone-gc"><i data-lucide="wrench"></i> Gia công — Chọn thanh thô từ lô Bullig (Kho)</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Nguồn lô Kho (Kích thước · Phân loại · Số lượng thô)</th>
              <th class="text-right">SL gia công được (x/tối đa)</th>
              <th>K.thước thành phẩm</th>
              <th class="text-right">Thể tích</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${gcRows || emptyZone('Chưa có lượt Gia công nào trong ngày.')}</tbody>
          ${gcFoot}
        </table>
        <!-- VÙNG 2: CHỌN THANH -->
        <div class="x2-bl-zone-head x2-bl-zone-ct"><i data-lucide="check-square"></i> Chọn thanh — thành phẩm Gia công</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Loại thanh = THÀNH PHẨM sau Chọn thanh</th>
              <th class="text-right">SL Đạt</th>
              <th class="text-right">SL Lỗi</th>
              <th class="text-right">Tổng chọn (tự tính)</th>
              <th class="text-right">Tỷ lệ đạt</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${ctRows || emptyZone('Chưa có lượt Chọn thanh nào trong ngày.')}</tbody>
          ${ctFoot}
        </table>
      </div>`;
  }

  // ─── RENDER BẢNG CHI TIẾT BULLIG ──────────────────────────────
  function renderX2BulligCard() {
    fillXuong2BulligOptions();     // ô chọn lô (Gia công) + ô Loại thanh (Chọn thanh)
    fillX2BulligOutSuggestions();  // gợi ý kích thước thành phẩm từ lịch sử
    renderX2BulligStockBar();      // thanh tồn: thanh thô chờ Gia công + thành phẩm chờ Chọn
    renderX2BulligRateBar();       // định mức công suất theo tháng + công đoạn (thanh/h)
    renderX2BulligStats();
    renderX2BulligTable();         // thẻ ngày chia 2 vùng Gia công / Chọn thanh
    renderX2BulligLotList();
    syncX2BulligKindRows();
    renderX2BulligCalc();
    syncX2BulligEditBanner();
    updateXuong2CardCounts();
  }

  // Banner cam "đang sửa" của form Bullig
  function syncX2BulligEditBanner() {
    const banner = document.getElementById('x2-bl-edit-banner');
    const text = document.getElementById('x2-bl-edit-text');
    if (!banner || !text) return;
    if (state.x2BulligEditId) {
      const rec = (state.xuong2BulligRecords || []).find(r => r.id === state.x2BulligEditId);
      text.textContent = rec
        ? `Đang sửa lượt ${bulligKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)}.`
        : 'Đang sửa lượt Bullig.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ Bullig (form vẫn hiện để tiếp tục nhập)
  function toggleX2BulligTable() {
    const wrap = document.getElementById('x2-bl-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }

  // Sau khi LƯU GHI MỚI: giữ ngày + công đoạn nhỏ để nhập tiếp; XOÁ bảng tổng hợp cũ
  function keepBulligFormAfterSave() {
    state.x2BulligEditId = null;
    ['x2-bl-gc-qty', 'x2-bl-ct-ok', 'x2-bl-ct-err'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    bulligClearPicks();
    blOutDraft.clear();
    blQtyDraft.clear();
    blUsedDraft.clear();
    blErrDraft.clear();
    blErrManualDraft.clear();
    blRowsDraft.clear();
    fillXuong2BulligOptions();
    renderX2BulligLotList();
    renderX2BulligGroups();
    renderX2BulligCalc();
    syncX2BulligEditBanner();
  }

  // ─── ẨN/HIỆN FORM theo CÔNG ĐOẠN NHỎ ───────────────────────────
  // Danh sách THẺ LÔ (Gia công) chỉ mở khi người dùng bấm nút "Mở danh sách lô"
  // (cờ state.x2BulligLotOpen) — vẽ lại thẻ KHÔNG tự mở, và chuyển sang
  // "Chọn thanh" thì luôn ẩn.
  function syncX2BulligKindRows() {
    const kind = ((document.getElementById('x2-bl-kind') || {}).value) || 'gc';
    const gc = kind !== 'ct';
    const lotOpen = !!state.x2BulligLotOpen;
    const set = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; };
    // Hàng 1: nút MỞ DANH SÁCH PHIẾU (đứng chung hàng với Ngày + Công Đoạn)
    set('x2-bl-gc-btn-group', gc);
    // Hàng 2 (CŨ): K.thước thành phẩm + Số lượng — ĐÃ THAY bằng BẢNG TỔNG HỢP theo
    // kích thước trong phiếu xuất (#x2-bl-groups) → ẩn hẳn hàng cũ.
    set('x2-bl-gc-group', false);
    set('x2-bl-ct-size-group', !gc);
    set('x2-bl-ct-ok-group', !gc);
    set('x2-bl-ct-err-group', !gc);
    renderX2BulligGroups();
    // KHUNG DANH SÁCH LÔ = dropdown NỔI (portal ra overlay — không đẩy form xuống)
    const pick = document.getElementById('x2-bl-gc-picker');
    const wantOpen = gc && lotOpen;
    if (pick && pick.hidden !== !wantOpen) {
      if (wantOpen) x2FloatShow('x2-bl-gc-picker', 'x2-bl-gc-btn');
      else x2FloatHide('x2-bl-gc-picker', 'x2-bl-gc-btn');
    }
    return kind;
  }

  // ─── NẠP DỮ LIỆU BULLIG ────────────────────────────────────────
  function loadXuong2Bullig() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BULLIG);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BulligRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BulligRecords = []; }
    } else {
      state.xuong2BulligRecords = [];
    }
  }

  function saveXuong2Bullig() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BULLIG, JSON.stringify(state.xuong2BulligRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BulligRecords']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: CẮT VÁN — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // 2 công đoạn nhỏ chạy trong 1 thẻ + nút "Thêm" dành cho TƯƠNG LAI:
  //   • 'cat' CẮT VÁN — Đầu vào = VÁN ở Ép Ván (2 nhóm RIÊNG: "Ván Thô Tạo
  //     Ra" + "Thành Phẩm" của lượt ép) → Số lượng cắt (tấm).
  //   • 'xe'  XẺ THANH — Đầu vào = sản phẩm/biến thể ĐVT Tấm ở Ép Ván hoặc
  //     Loại/Lỗi ĐVT Tấm trong QC → Đầu ra = kích thước thanh (nhập tay)
  //     → SL tấm vào + SL thanh ra (thanh). Record/biến thể ĐVT Thanh bị loại.
  // TỒN ĐẦU VÀO KHÔNG THEO CẶP TUẦN:
  //   • Cắt ván dùng tồn Ép Ván lũy kế;
  //   • Xẻ thanh chỉ dùng thành phẩm/ván lũy kế ĐVT Tấm ở Ép Ván hoặc Loại/Lỗi
  //     ĐVT Tấm trong QC Kiểm sau sản xuất;
  //   • mỗi lượt sửa được trả lại phần của nó nhờ excludeId.
  //   • NGƯỜI CẮT / NGƯỜI XẺ + GIỜ HC/TC tự động từ Bảng bố trí Nhân Sự.
  //   • ĐỊNH MỨC theo THÁNG + CÔNG ĐOẠN: Cắt ván = tấm/h · Xẻ thanh = thanh/h
  //     → 2 DÒNG riêng trong Bảng Tổng Hợp Công Suất.
  // Dữ liệu: state.xuong2CatVanRecords (localStorage + file + mây, tombstone).

export {
  bulligNorm,
  bulligParseOutDims,
  bulligConvertInfo,
  isBulligGcPos,
  isBulligCtPos,
  bulligCtPending,
  bulligGcPending,
  loadX2BulligRates,
  bulligRateOf,
  handleX2BulligRateSave,
  renderX2BulligRateBar,
  bulligDisplay,
  renderX2BulligStockBar,
  renderX2BulligCalc,
  bulligLotSizeText,
  renderX2BulligLotList,
  onBulligListClick,
  renderX2BulligGroups,
  onBulligGroupInput,
  resetXuong2BulligForm,
  handleXuong2BulligSubmit,
  editXuong2Bullig,
  deleteXuong2Bullig,
  renderX2BulligTable,
  renderX2BulligCard,
  toggleX2BulligTable,
  syncX2BulligKindRows,
  loadXuong2Bullig,
  saveXuong2Bullig,
};