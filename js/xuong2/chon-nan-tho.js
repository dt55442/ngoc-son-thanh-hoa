// js/xuong2/chon-nan-tho.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { canEditTab } from '../permissions.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_CHON_NAN, STORAGE_KEY_X2_CHON_NAN_RATE, state } from '../state.js';
import { applyTombstonesToRecordList, trackDeleted } from '../tombstone.js';
import { hydrateMonthlyDomain, persistMonthlyDomain } from '../monthly-domain.js';
import { mergeRecordsByTimestamp } from '../record-merge.js';
import { reportStorageFailure } from '../storage-diagnostics.js';
import { escapeHTML, formatDateDDMMYY, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { storageModule, todayISO, fmtKg, fmtRatio, setX2SelectOptions, isChonNanPos, posTimeStr, sumPosHoursSplit, snapshotCutHours, syncX2ShiftField, x2ShiftValueOf, x2ShiftEmptyToast, x2ShiftChipHtml, x2ShiftCmpChipHtml, x2DayShiftGroups, shiftMetaOf, x2ShiftBlockOf, posAssignmentsOf, hrChonNanSnapshot, x2Num6Ok, x2LiveWorkerInfo } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts, openX2Card } from './launcher.js';
import { parseDimList, fmtThanh, unitVolOf, dimKeyOf, x2ChonNanLiveRecordsOf, baoThoDisplay, comboLabel, renderX2BaoThoCard } from './bao-tho.js';

  const NAN_CLASSES = [
    { id: 'A',      label: 'A',                  hint: 'Nan loại A (đẹp nhất)' },
    { id: 'A1',     label: 'A1 – Ít bọng cật',   hint: 'Nan loại A1 — ít bọng cật' },
    { id: 'B',      label: 'B – Nhiều bọng cật', hint: 'Nan loại B — nhiều bọng cật' },
    { id: 'reject', label: 'Loại hẳn',           hint: 'Nan bị loại hẳn (tính vào TỶ LỆ LOẠI)' }
  ];
  function nanClassLabel(id) {
    const c = NAN_CLASSES.find(x => x.id === id);
    return c ? c.label : (id || '—');
  }

  // ─── NGUỒN "LÔ ĐÃ BÀO THÔ" (chọn theo ngày bào thô) ───────────
  function baoThoLotList() {
    return [...(state.xuong2BaoThoRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }
  function baoThoLotOf(id) {
    return (state.xuong2BaoThoRecords || []).find(r => r.id === id) || null;
  }
  // Số thanh ĐÃ chọn cho 1 kích thước của 1 lô bào thô (chỉ tính lượt chọn CÓ
  // cộng sang Bào Thô — tức không phải "nhập ngoài công đoạn")
  function chonNanQtyBySizeOf(baothoId, sizeKey, excludeId) {
    return (state.xuong2ChonNanThoRecords || [])
      .filter(x => x.baothoId === baothoId && !x.external && x.sizeKey === sizeKey && x.id !== excludeId)
      .reduce((s, x) => s + (Number(x.quantity) || 0), 0);
  }
  // Số lượt chọn nan đã ghi cho 1 lô bào thô (hiện chip "đã chọn N lượt")
  function chonNanRunsOf(baothoId, excludeId) {
    return (state.xuong2ChonNanThoRecords || [])
      .filter(x => x.baothoId === baothoId && x.id !== excludeId).length;
  }

  // ─── MỖI TỔ HỢP 1 DÒNG · SỐ NHẬP = TỔNG (16/10/2026) ────────────
  // Người chọn nan nhập SỐ TỔNG cho 1 tổ hợp (kích thước + phân loại) trong ĐÚNG
  // lô bào thô + ngày chọn. Trước đây mỗi lần bấm Lưu là THÊM 1 dòng mới nên cùng
  // tổ hợp có 2-3 dòng → khó theo dõi "còn bao nhiêu":
  //   • Khóa gộp = lô (nan mua ngoài → NCC) · ngày · kích thước · phân loại;
  //   • Lưu mới mà đã có dòng trùng → GỘP về 1 dòng (số nhập = TỔNG mới, không cộng dồn);
  //   • Nạp dữ liệu CŨ có dòng trùng → gộp lại (TỔNG = cộng các dòng cũ — đúng số
  //     hệ thống trước đây vẫn hiển thị) + trỏ lô Sấy 1 về dòng sống.
  function chonNanRowKeyOf(r) {
    if (!r) return '';
    return [
      r.external ? 'ext' : (r.baothoId || ''),
      r.date || '',
      r.sizeKey || '',
      r.cls || '',
      r.external ? (r.supplier || '') : ''
    ].join('|');
  }
  function chonNanQtyByClassOf(group) {
    const totals = Object.fromEntries(NAN_CLASSES.map(c => [c.id, 0]));
    (state.xuong2ChonNanThoRecords || []).forEach(r => {
      if (!r || !!r.external !== !!group.external ||
          String(r.date || '') !== String(group.date || '') ||
          String(r.sizeKey || '') !== String(group.sizeKey || '')) return;
      if (group.external
        ? String(r.supplier || '') !== String(group.supplier || '')
        : String(r.baothoId || '') !== String(group.baothoId || '')) return;
      if (Object.prototype.hasOwnProperty.call(totals, r.cls)) {
        totals[r.cls] += Number(r.quantity) || 0;
      }
    });
    return totals;
  }
  // Gộp các dòng TRÙNG (1 tổ hợp = 1 dòng) — trả về dòng sống nếu có gộp, null nếu không.
  //   • keepId khác rỗng (đang SỬA): giữ chính dòng keepId, gán payload, xóa dòng trùng khác.
  //   • keepId rỗng (GHI MỚI): đã có dòng trùng → chọn dòng sống (ưu tiên dòng đang có
  //     lô Sấy 1 trỏ vào), gán payload (số nhập = TỔNG), xóa dòng trùng còn lại.
  // Lô Sấy 1 trỏ vào dòng sắp xóa được TRỎ VỀ dòng sống (không mất liên kết).
  function chonNanMergeInto(payload, keepId) {
    const list = state.xuong2ChonNanThoRecords || [];
    if (!payload || !list.length) return null;
    const key = chonNanRowKeyOf(payload);
    if (!key) return null;
    const dups = list.filter(r => r && chonNanRowKeyOf(r) === key && r.id !== keepId);
    if (!dups.length) return null;
    let survivor;
    if (keepId) {
      survivor = list.find(r => r && r.id === keepId) || null;
      if (!survivor) return null;
    } else {
      survivor = dups.find(r => (state.batches || []).some(b => b && (
        String(b.sourceChonNanId || '') === String(r.id) ||
        (Array.isArray(b.sources) && b.sources.some(s => s && String(s.chonNanId || '') === String(r.id)))
      ))) || dups[0];
    }
    const removed = keepId ? dups : dups.filter(r => r.id !== survivor.id);
    Object.assign(survivor, payload, { updatedAt: new Date().toISOString() });
    const removedIds = removed.map(r => String(r.id));
    let batchTouched = false;
    (state.batches || []).forEach(b => {
      if (!b) return;
      let touched = false;
      if (removedIds.includes(String(b.sourceChonNanId || ''))) {
        b.sourceChonNanId = survivor.id;
        touched = true;
      }
      if (Array.isArray(b.sources)) {
        b.sources.forEach(src => {
          if (src && removedIds.includes(String(src.chonNanId || ''))) {
            src.chonNanId = survivor.id;
            touched = true;
          }
        });
      }
      if (touched) batchTouched = true;
    });
    if (removedIds.length) {
      state.xuong2ChonNanThoRecords = list.filter(r => r && !removedIds.includes(String(r.id)));
      removedIds.forEach(id => trackDeleted('xuong2ChonNanThoRecords', id));
      if (batchTouched) storageModule().then(m => m && m.saveData()).catch(() => {});
    }
    return survivor;
  }
  // MIGRATE khi NẠP: gộp dòng trùng của dữ liệu CŨ — TỔNG = cộng các dòng cũ
  // (trước đây hệ thống vẫn CỘNG các dòng này khi hiện số liệu → giữ nguyên đúng
  // số đã hiển thị). Có đổi mới lưu lại.
  function dedupeChonNanRecords(options) {
    const shouldPersist = !options || options.persist !== false;
    const list = state.xuong2ChonNanThoRecords || [];
    if (list.length < 2) return false;
    const groups = new Map();
    list.forEach(r => {
      if (!r) return;
      const k = chonNanRowKeyOf(r);
      if (!k) return;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    const hasBatch = id => (state.batches || [])
      .some(b => b && (
        String(b.sourceChonNanId || '') === String(id) ||
        (Array.isArray(b.sources) && b.sources.some(s => s && String(s.chonNanId || '') === String(id)))
      ));
    const removedIds = [];
    const repoint = new Map();
    groups.forEach(rows => {
      if (rows.length < 2) return;
      const survivor = rows.find(r => hasBatch(r.id)) || rows[0];
      let qty = 0, vol = 0;
      rows.forEach(r => { qty += (Number(r.quantity) || 0); vol += (Number(r.volume) || 0); });
      survivor.quantity = qty;
      survivor.volume = Math.round(vol * 10000) / 10000;
      survivor.updatedAt = new Date().toISOString();
      rows.forEach(r => {
        if (r.id === survivor.id) return;
        removedIds.push(String(r.id));
        repoint.set(String(r.id), survivor.id);
      });
    });
    if (!removedIds.length) return false;
    state.xuong2ChonNanThoRecords = list.filter(r => r && !removedIds.includes(String(r.id)));
    removedIds.forEach(id => trackDeleted('xuong2ChonNanThoRecords', id));
    let batchTouched = false;
    (state.batches || []).forEach(b => {
      if (!b) return;
      let touched = false;
      const to = repoint.get(String(b.sourceChonNanId || ''));
      if (to) { b.sourceChonNanId = to; touched = true; }
      if (Array.isArray(b.sources)) {
        b.sources.forEach(src => {
          const to2 = src && repoint.get(String(src.chonNanId || ''));
          if (to2) { src.chonNanId = to2; touched = true; }
        });
      }
      if (touched) batchTouched = true;
    });
    if (batchTouched) storageModule().then(m => m && m.saveData()).catch(() => {});
    if (shouldPersist) saveXuong2ChonNan();
    return true;
  }
  // ─── ĐỊNH MỨC CÔNG SUẤT CHỌN NAN THÔ (thanh/giờ) THEO TỪNG THÁNG ──
  function loadX2ChonNanRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_CHON_NAN_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2ChonNanRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2ChonNanRates = {}; }
    } else {
      state.x2ChonNanRates = {};
    }
  }

  function saveX2ChonNanRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_CHON_NAN_RATE, JSON.stringify(state.x2ChonNanRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // Định mức công suất chọn nan của tháng chứa dateVal (thanh/giờ) — null nếu chưa đặt
  function chonNanRateOf(dateVal) {
    const key = String(dateVal || '').slice(0, 7);
    const v = Number((state.x2ChonNanRates || {})[key]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  function handleX2ChonNanRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-cn-rate-month');
    const valEl = document.getElementById('x2-cn-rate-value');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số thanh/giờ lớn hơn 0!', 'error'); return; }
    (state.x2ChonNanRates = state.x2ChonNanRates || {})[month] = v;
    saveX2ChonNanRates();
    renderX2ChonNanRateBar();
    renderX2ChonNanTable(); // cột Hiệu suất tự cập nhật
    showToast(`Đã lưu định mức chọn nan ${fmtThanh(v)} thanh/giờ cho tháng ${month.slice(5)}!`, 'success');
  }

  // Thanh ĐỊNH MỨC (thanh/giờ): chọn tháng + chip tháng ĐÃ ĐẶT (bấm để nạp lại)
  function renderX2ChonNanRateBar() {
    const selEl = document.getElementById('x2-cn-rate-month');
    const valInput = document.getElementById('x2-cn-rate-value');
    if (!selEl) return;
    const months = new Set([
      ...(state.xuong2ChonNanThoRecords || []).map(r => String(r.date || '').slice(0, 7)),
      ...Object.keys(state.x2ChonNanRates || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list
      .map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : list[0] || '';
    if (valInput) {
      const v = Number((state.x2ChonNanRates || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-cn-rate-chips');
    if (chips) {
      const keys = Object.keys(state.x2ChonNanRates || {})
        .filter(k => Number(state.x2ChonNanRates[k]) > 0)
        .sort((a, b) => b.localeCompare(a));
      chips.innerHTML = keys.map(k => `<button type="button" class="x2-rate-chip" data-x2-cn-rate="${escapeHTML(k)}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">T${Number(k.slice(5))} = ${fmtThanh(state.x2ChonNanRates[k])} thanh/h</button>`).join('');
    }
    initLucide();
  }

  // ─── NẠP / LƯU DỮ LIỆU CHỌN NAN THÔ ──────────────────────────
  async function loadXuong2ChonNan() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_CHON_NAN);
    let local = [];
    if (raw) {
      try { local = JSON.parse(raw); }
      catch (e) { console.warn('[XƯỞNG 2] Không đọc được cache Chọn Nan Thô:', e); }
    }
    if (!Array.isArray(local)) local = [];
    let hydrationSucceeded = false;
    try {
      const hydrated = await hydrateMonthlyDomain(
        'xuong2ChonNanThoRecords',
        local,
        mergeRecordsByTimestamp
      );
      state.xuong2ChonNanThoRecords = applyTombstonesToRecordList(
        'xuong2ChonNanThoRecords',
        hydrated.records
      );
      hydrationSucceeded = true;
    } catch (error) {
      state.xuong2ChonNanThoRecords = applyTombstonesToRecordList('xuong2ChonNanThoRecords', local);
      console.error('[XƯỞNG 2] Không nạp được kho IndexedDB Chọn Nan Thô:', error);
      showToast('Không mở được kho dữ liệu Chọn Nan Thô đầy đủ trên thiết bị. Hãy kiểm tra kết nối mây hoặc khôi phục bản sao lưu trước khi tiếp tục nhập.', 'error');
    }
    // Gộp dòng trùng của dữ liệu CŨ — 1 tổ hợp (lô · ngày · kích thước · phân loại)
    // = 1 DÒNG (16/10/2026); nếu TRƯỚC ĐÓ nhiều dòng thì TỔNG = cộng các dòng cũ
    dedupeChonNanRecords({ persist: hydrationSucceeded });
    if (hydrationSucceeded) {
      const persisted = await persistMonthlyDomain(
        'xuong2ChonNanThoRecords',
        STORAGE_KEY_XUONG2_CHON_NAN,
        state.xuong2ChonNanThoRecords || [],
        { dropMissing: true, cacheMonths: 1 }
      );
      reportChonNanPersistence(persisted);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY_XUONG2_CHON_NAN, JSON.stringify(state.xuong2ChonNanThoRecords || []));
      } catch (error) {
        showToast(reportStorageFailure(
          'nhật ký Chọn Nan Thô',
          STORAGE_KEY_XUONG2_CHON_NAN,
          error
        ), 'error');
      }
    }
  }

  function reportChonNanPersistence(result) {
    if (result.indexedError) {
      console.error('[XƯỞNG 2] Không ghi được kho IndexedDB Chọn Nan Thô:', result.indexedError);
    }
    if (!result.persisted) {
      showToast(reportStorageFailure(
        'nhật ký Chọn Nan Thô',
        STORAGE_KEY_XUONG2_CHON_NAN,
        result.localError || result.indexedError
      ), 'error');
    } else if (result.indexedError) {
      showToast('Kho IndexedDB đang lỗi; nhật ký Chọn Nan Thô được giữ tạm trong localStorage trên thiết bị này.', 'error');
    } else if (result.cacheError) {
      console.warn('[XƯỞNG 2] Đã lưu Chọn Nan Thô vào IndexedDB nhưng không cập nhật được cache localStorage:', result.cacheError);
    }
  }

  function saveXuong2ChonNan(changedMonths) {
    const requestedMonths = Array.isArray(changedMonths) ? [...new Set(changedMonths.filter(Boolean))] : [];
    const months = requestedMonths.length ? requestedMonths : null;
    const saveStartedAt = Date.now();
    void persistMonthlyDomain(
      'xuong2ChonNanThoRecords',
      STORAGE_KEY_XUONG2_CHON_NAN,
      state.xuong2ChonNanThoRecords || [],
      { dropMissing: !months, changedMonths: months, cacheMonths: 1 }
    ).then(result => {
      reportChonNanPersistence(result);
      if (typeof process === 'undefined' && console.debug) {
        console.debug('[STORAGE] Đã ghi nhật ký Chọn Nan Thô', {
          durationMs: Date.now() - saveStartedAt,
          backend: result.backend,
          recordCount: (state.xuong2ChonNanThoRecords || []).length
        });
      }
    });
    logDataChange(['xuong2ChonNanThoRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT CHỌN NAN THÔ ────────────────
  // Link SỐNG tới lô đã bào thô (ngày bào thô · loại NL · NCC); lượt bào thô đã bị
  // xóa → dùng snapshot đã lưu khi ghi nhận.
  function chonNanDisplay(r, cache) {
    const bt = (cache && cache.lotById)
      ? (cache.lotById.get(r.baothoId) || null)
      : baoThoLotOf(r.baothoId);
    let btD = null;
    if (bt) {
      if (cache && cache.dispById && cache.dispById.has(bt.id)) btD = cache.dispById.get(bt.id);
      else {
        btD = baoThoDisplay(bt);
        if (cache && cache.dispById) cache.dispById.set(bt.id, btD);
      }
    }
    const dims = Array.isArray(r.dims) && r.dims.length === 3
      ? r.dims.map(Number)
      : parseDimList(String(r.sizeKey || '').replace(/×/g, ','));
    const unitVol = (r.unitVol != null) ? Number(r.unitVol) : unitVolOf(dims[0], dims[1], dims[2]);
    const quantity = Number(r.quantity) || 0;
    // Người chọn nan + giờ chọn: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot.
    // GIAI ĐOẠN 2: lượt ghi CA → CHỈ lấy người + giờ của ca đó.
    const shiftIdx = (r.shiftIdx == null || r.shiftIdx === '') ? null : Number(r.shiftIdx);
    const live = posAssignmentsOf(r.date || '', isChonNanPos, shiftIdx);
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r);
    return {
      id: r.id,
      date: r.date || '',
      external: !!r.external,
      materialType: btD ? btD.materialType : (r.materialType || ''),
      supplier: btD ? btD.supplier : (r.supplier || ''),
      boDate: btD ? btD.boDate : (r.boDate || ''),
      btDate: bt ? (bt.date || '') : (r.btDate || ''),
      dims, unitVol,
      sizeKey: r.sizeKey || dimKeyOf(dims[0], dims[1], dims[2]),
      cls: r.cls || 'A',
      quantity,
      shiftIdx,                    // ca của lượt (null = cả ngày / chưa rõ ca)
      // Thể tích của lượt = số thanh × thể tích 1 thanh (làm tròn 4 số khi hiển thị)
      volume: Math.round(quantity * unitVol * 10000) / 10000,
      workerRows,
      workHours,
      workHoursHC,
      workHoursTC
    };
  }

  // ─── THANH TIẾN ĐỘ: LÔ BÀO THÔ CHƯA ĐƯỢC CHỌN NAN ────────────
  function renderX2ChonNanStockBar() {
    const bar = document.getElementById('x2-cn-stock-bar');
    if (!bar) return;
    const lots = baoThoLotList();
    const pending = lots.filter(bt => chonNanRunsOf(bt.id) === 0);
    if (!lots.length) {
      bar.innerHTML = `<span class="x2-stock-title" title="Chưa có lô nào được chạy máy bào thô"><i data-lucide="alert-circle"></i> Chờ chọn nan: <strong>Chưa có lô bào thô</strong></span>`;
    } else if (!pending.length) {
      bar.innerHTML = `<span class="x2-stock-title" title="Mọi lô đã chạy máy bào thô đều đã có lượt chọn nan"><i data-lucide="check-circle-2"></i> Chờ chọn nan: <strong>Đã chọn hết ${lots.length} lô</strong></span>`;
    } else {
      bar.innerHTML = `<span class="x2-stock-title" title="Các lô đã chạy máy bào thô NHƯNG chưa ghi lượt chọn nan nào (chi tiết ở ô chọn lô trong form)"><i data-lucide="hourglass"></i> Chờ chọn nan: <strong>${pending.length} / ${lots.length} lô bào thô chưa chọn</strong></span>`;
    }
    initLucide();
  }

  // ─── FORM GHI NHẬN LƯỢT CHỌN NAN THÔ ─────────────────────────
  // Ô chọn lô = các lượt CHẠY MÁY BÀO THÔ (chọn theo NGÀY BÀO THÔ) — nhãn GỌN:
  // ngày bào thô · loại NL · NCC (+ số lượt đã chọn). KHÔNG liệt kê kích thước ở
  // đây (kích thước đã có ở ô "Loại nan" ngay dưới).
  // NGOÀI RA ô chọn lô còn có lựa chọn "➕ Thêm loại mới" = nan mua ở NGOÀI công
  // đoạn (không gắn lô bào thô nào): khi chọn, ô "Loại nan" được THAY bằng ô
  // "Nhà cung cấp" (tự khai NCC) và hiện 3 ô Dài/Rộng/Dày để nhập kích thước.
  const CN_NEW_LOT_VALUE = '__new__'; // lựa chọn "Thêm loại mới" trong ô LÔ BÀO THÔ
  function fillXuong2ChonNanOptions() {
    const sel = document.getElementById('x2-cn-baotho');
    if (!sel) return;
    const lots = baoThoLotList().map(bt => {
      const d = baoThoDisplay(bt);
      const runs = chonNanRunsOf(bt.id);
      const runTxt = runs > 0 ? ` · đã chọn ${runs} lượt` : '';
      const shiftName = d.shiftIdx == null ? '' : (shiftMetaOf('Xưởng 2')[d.shiftIdx] || {}).name || `Ca ${d.shiftIdx + 1}`;
      const shiftTxt = shiftName ? ` · ${escapeHTML(shiftName)}` : '';
      const weight = Number(d.klOngBo);
      const weightTxt = ` · ${Number.isFinite(weight) && weight > 0 ? fmtKg(weight) : '—'} kg`;
      return `<option value="${escapeHTML(bt.id)}">Bào thô ${formatDateDDMMYY(bt.date)}${shiftTxt}${weightTxt}${escapeHTML(runTxt)}</option>`;
    });
    let html = lots.join('');
    if (!html) html = `<option value="" disabled>— Chưa có lô bào thô (vẫn có thể chọn "Thêm loại mới") —</option>`;
    // Lựa chọn "Thêm loại mới" — nan nhập NGOÀI công đoạn (tự khai NCC + kích thước)
    html += `<option value="${CN_NEW_LOT_VALUE}">➕ Thêm loại mới (nan mua ngoài — tự khai Nhà cung cấp)</option>`;
    setX2SelectOptions(sel, html);   // giữ lô (hoặc "Thêm loại mới") đang chọn khi vẽ lại
    fillX2ChonNanNccSuggestions();
    updateXuong2ChonNanLinked();
    // Ô CA (Giai đoạn 2): hiện khi bộ phận để "Làm ca" + gợi ý ca theo bố trí ngày
    syncX2ShiftField('x2-cn-shift', 'Xưởng 2', (document.getElementById('x2-cn-date') || {}).value || '', isChonNanPos);
  }

  // Gợi ý Nhà cung cấp cho ô nhập tay (nan mua ngoài): lấy từ danh mục Nhà cung
  // cấp (tab Nguyên Liệu) + các NCC đã từng nhập ở nhật ký nguyên liệu.
  function fillX2ChonNanNccSuggestions() {
    const dl = document.getElementById('x2-cn-ncc-list');
    if (!dl) return;
    const names = new Set();
    (state.suppliers || []).forEach(s => { if (s && s.name) names.add(String(s.name).trim()); });
    (state.materialRecords || []).forEach(r => { if (r && r.supplier) names.add(String(r.supplier).trim()); });
    dl.innerHTML = [...names].filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi'))
      .map(n => `<option value="${escapeHTML(n)}"></option>`).join('');
  }

  // Ô chọn lô bào thô / đổi lô → nạp lại danh sách LOẠI NAN (kích thước của lô đó)
  // + điền sẵn ngày chọn theo ngày bào thô (khi ghi mới) + vẽ ô tự tính.
  // Chọn "Thêm loại mới" ở ô LÔ → đổi sang chế độ NAN MUA NGOÀI (ô Nhà cung cấp).
  function updateXuong2ChonNanLinked() {
    const sel = document.getElementById('x2-cn-baotho');
    const isNew = !!(sel && sel.value === CN_NEW_LOT_VALUE);
    const bt = baoThoLotOf(sel ? sel.value : '');
    if (!state.x2ChonNanEditId && bt) {
      const d = document.getElementById('x2-cn-date');
      if (d && !d.value) d.value = bt.date || todayISO();
    }
    renderX2ChonNanSizeOptions(isNew ? null : bt);
    syncX2ChonNanExternalFields();
    renderX2ChonNanCalc();
  }

  // Danh sách LOẠI NAN = các tổ hợp kích thước của LÔ ĐÃ BÀO THÔ đang chọn
  // (mỗi loại hiện kèm số thanh đã chọn để biết còn phải chọn bao nhiêu).
  // Nan mua NGOÀI công đoạn KHÔNG nằm ở đây — chọn ở ô Lô ("Thêm loại mới").
  function renderX2ChonNanSizeOptions(bt) {
    const sel = document.getElementById('x2-cn-size');
    if (!sel) return;
    const editing = state.x2ChonNanEditId
      ? (state.xuong2ChonNanThoRecords || []).find(r => r.id === state.x2ChonNanEditId)
      : null;
    const cur = sel.value;
    const combos = bt ? baoThoDisplay(bt).combos : [];
    let html = combos.map(c => {
      const key = dimKeyOf(c.d, c.r, c.t);
      const done = chonNanQtyBySizeOf(bt.id, key, editing ? editing.id : null);
      const doneTxt = done > 0 ? ` — đã chọn ${fmtThanh(done)} thanh` : '';
      return `<option value="${escapeHTML(key)}">${comboLabel(c)}${escapeHTML(doneTxt)}</option>`;
    }).join('');
    if (!html) html = `<option value="">— Chọn lô bào thô có kích thước (hoặc "Thêm loại mới" ở ô Lô) —</option>`;
    sel.innerHTML = html;
    // GIỮ NGUYÊN lựa chọn trước đó để bấm Lưu số lượng liên tiếp không phải chọn lại
    if (cur && sel.innerHTML.includes(`value="${escapeHTML(cur)}"`)) sel.value = cur;
  }

  // Hiện/ẩn theo 2 CHẾ ĐỘ của form (đổi ở ô LÔ ĐÃ BÀO THÔ):
  //   • Lô có sẵn      → hiện ô "Loại nan" (kích thước của lô), ẩn NCC + 3 ô kích thước
  //   • "Thêm loại mới" → ẩn ô "Loại nan", hiện ô "Nhà cung cấp" + 3 ô Dài/Rộng/Dày
  function syncX2ChonNanExternalFields() {
    const sel = document.getElementById('x2-cn-baotho');
    const isNew = !!(sel && sel.value === CN_NEW_LOT_VALUE);
    const sizeGroup = document.getElementById('x2-cn-size-group');
    if (sizeGroup) sizeGroup.style.display = isNew ? 'none' : '';
    const nccGroup = document.getElementById('x2-cn-ncc-group');
    if (nccGroup) nccGroup.style.display = isNew ? '' : 'none';
    const wrap = document.getElementById('x2-cn-new-size-row');
    if (wrap) wrap.style.display = isNew ? '' : 'none';
    return isNew;
  }

  // Kích thước đang chọn của form: { dims:[d,r,t], sizeKey, external }
  //   • chọn LÔ có sẵn → lấy cỡ nan ở ô "Loại nan" của lô đó, external = false (CỘNG sang Bào Thô)
  //   • chọn "Thêm loại mới" ở ô LÔ → lấy 3 ô Dài/Rộng/Dày, external = true (KHÔNG cộng)
  function currentChonNanSize() {
    const lotSel = document.getElementById('x2-cn-baotho');
    const external = !!(lotSel && lotSel.value === CN_NEW_LOT_VALUE);
    if (external) {
      const dims = [
        Number((document.getElementById('x2-cn-dai') || {}).value) || 0,
        Number((document.getElementById('x2-cn-rong') || {}).value) || 0,
        Number((document.getElementById('x2-cn-day') || {}).value) || 0
      ];
      return { dims, sizeKey: dimKeyOf(dims[0], dims[1], dims[2]), external: true };
    }
    const v = ((document.getElementById('x2-cn-size') || {}).value) || '';
    const parts = String(v || '').split('×').map(s => Number(String(s).trim()));
    return { dims: parts, sizeKey: v, external: false };
  }

  function chonNanFormGroupOf(size) {
    const lotSel = document.getElementById('x2-cn-baotho');
    return {
      baothoId: size.external ? '' : ((lotSel && lotSel.value) || ''),
      date: ((document.getElementById('x2-cn-date') || {}).value) || '',
      sizeKey: size.sizeKey || dimKeyOf(size.dims[0], size.dims[1], size.dims[2]),
      external: !!size.external,
      supplier: size.external ? (((document.getElementById('x2-cn-ncc') || {}).value) || '').trim() : ''
    };
  }

  function renderX2ChonNanQtySummary() {
    const size = currentChonNanSize();
    const totals = chonNanQtyByClassOf(chonNanFormGroupOf(size));
    NAN_CLASSES.forEach(c => {
      const el = document.getElementById(`x2-cn-current-${c.id}`);
      if (el) el.textContent = `Đã ghi: ${fmtThanh(totals[c.id])} thanh`;
    });
  }

  // Ô TỰ TÍNH: thể tích 1 thanh · thể tích các số lượng vừa nhập + cảnh báo NGUỒN
  function renderX2ChonNanCalc() {
    const box = document.getElementById('x2-cn-calc');
    if (!box) return;
    const size = currentChonNanSize();
    renderX2ChonNanQtySummary();
    const [d, r, t] = size.dims;
    if (!(d > 0 && r > 0 && t > 0)) {
      box.innerHTML = `<span class="x2-ong-calc-label">Chọn loại nan (hoặc nhập Dài/Rộng/Dày khi thêm mới)</span>`;
      return;
    }
    const unit = unitVolOf(d, r, t);
    const qty = NAN_CLASSES.reduce((sum, c) => {
      const raw = String((document.getElementById(`x2-cn-qty-${c.id}`) || {}).value || '').trim();
      return sum + (raw ? (Number(raw) || 0) : 0);
    }, 0);
    const vol = Math.round(qty * unit * 10000) / 10000;
    const srcTxt = size.external
      ? '<strong style="color:#b45309;">ngoài công đoạn</strong>'
      : '<strong style="color:#0f766e;">từ lô bào thô</strong>';
    box.innerHTML = `
      <span class="x2-ong-calc-item x2-ong-calc-in" title="Thể tích 1 thanh = Dài × Rộng × Dày (mm) ÷ 1 tỷ"><span class="x2-ong-calc-label">Thể tích 1 thanh:</span><strong>${unit.toFixed(4)} m³</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="Thể tích của lượt = số lượng × thể tích 1 thanh"><span class="x2-ong-calc-label">Thể tích lượt:</span><strong>${vol.toFixed(4)} m³</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="${size.external ? 'Loại nan nhập ở NGOÀI công đoạn → số lượng này KHÔNG cộng vào tổng của Chạy Máy Bào Thô' : 'Loại nan lấy từ lô bào thô → số lượng CỘNG vào tổng của Chạy Máy Bào Thô'}"><span class="x2-ong-calc-label">Nguồn:</span>${srcTxt}</span>`;
  }

  function resetXuong2ChonNanForm() {
    state.x2ChonNanEditId = null;
    ['x2-cn-dai', 'x2-cn-rong', 'x2-cn-day', 'x2-cn-ncc',
      ...NAN_CLASSES.map(c => `x2-cn-qty-${c.id}`)].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const d = document.getElementById('x2-cn-date');
    if (d) d.value = '';
    const sh = document.getElementById('x2-cn-shift');
    if (sh) sh.value = '0';          // về ghi mới → mặc định Ca ngày
    const sizeSel = document.getElementById('x2-cn-size');
    if (sizeSel) sizeSel.value = '';
    fillXuong2ChonNanOptions();          // nạp lại lô + chế độ lô/NCC + cỡ nan của lô đầu
    // Về CHẾ ĐỘ LÔ CÓ SẴN (thoát "Thêm loại mới"): chọn lô bào thô đầu danh sách
    const lotSel = document.getElementById('x2-cn-baotho');
    const lots = baoThoLotList();
    if (lotSel) lotSel.value = lots.length ? lots[0].id : '';
    updateXuong2ChonNanLinked();
    syncX2ChonNanEditBanner();
  }

  // ─── SAU KHI LƯU (ghi mới): GIỮ NGUYÊN Lô · Ngày · Loại nan ──
  // Các ô số lượng về trống; số đã ghi được cập nhật dưới từng phân loại.
  function keepChonNanFormAfterSave() {
    state.x2ChonNanEditId = null;
    NAN_CLASSES.forEach(c => {
      const qty = document.getElementById(`x2-cn-qty-${c.id}`);
      if (qty) qty.value = '';
    });
    const sel = document.getElementById('x2-cn-baotho');
    const isNew = !!(sel && sel.value === CN_NEW_LOT_VALUE);
    const bt = baoThoLotOf(sel ? sel.value : '');
    renderX2ChonNanSizeOptions(isNew ? null : bt); // nạp lại số "đã chọn X thanh" nhưng GIỮ lựa chọn
    syncX2ChonNanExternalFields();                 // giữ nguyên chế độ lô / nan mua ngoài
    renderX2ChonNanCalc();
    syncX2ChonNanEditBanner();
  }

  // ─── LƯU FORM CHỌN NAN THÔ (THÊM / SỬA) ──────────────────────
  function handleXuong2ChonNanSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const sel = document.getElementById('x2-cn-baotho');
    const lotVal = sel ? sel.value : '';
    const isExternalLot = lotVal === CN_NEW_LOT_VALUE;   // "Thêm loại mới" = nan mua NGOÀI công đoạn
    const baothoId = isExternalLot ? '' : lotVal;
    const bt = baoThoLotOf(lotVal);
    if (!bt && !isExternalLot) {
      showToast('Hãy chọn LÔ ĐÃ BÀO THÔ (hoặc "Thêm loại mới" khi nan mua ngoài)!', 'error');
      return;
    }

    const dateVal = (document.getElementById('x2-cn-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày chọn nan không được để trống!', 'error'); return; }

    // LOẠI NAN: chọn từ danh sách kích thước của lô, hoặc nhập mới (nan mua ngoài)
    const size = currentChonNanSize();
    const [d, r, t] = size.dims;
    if (!(d > 0 && r > 0 && t > 0)) {
      showToast(size.external
        ? 'Nhập đủ Dài / Rộng / Dày (mm) cho loại nan thêm mới!'
        : 'Hãy chọn Loại nan (kích thước) cho lượt chọn này!', 'error');
      return;
    }
    // NHÀ CUNG CẤP: nan mua ngoài → nhập tay (bắt buộc); lô có sẵn → lấy NCC của lô
    const nccInput = ((document.getElementById('x2-cn-ncc') || {}).value || '').trim();
    if (size.external && !nccInput) {
      showToast('Nan mua ngoài công đoạn: hãy ghi Nhà cung cấp!', 'error');
      return;
    }
    const quantities = NAN_CLASSES.map(c => {
      const el = document.getElementById(`x2-cn-qty-${c.id}`);
      const raw = String((el && el.value) || '').trim();
      return { cls: c.id, raw, quantity: raw ? Number(raw) : null };
    }).filter(x => x.raw !== '');
    if (!quantities.length) {
      showToast('Nhập số lượng cho ít nhất một phân loại nan!', 'error');
      return;
    }
    for (const item of quantities) {
      if (!Number.isFinite(item.quantity) || !Number.isInteger(item.quantity) || item.quantity <= 0) {
        showToast(`${nanClassLabel(item.cls)} phải là số thanh nguyên lớn hơn 0!`, 'error');
        return;
      }
      if (!x2Num6Ok(item.quantity, `Số lượng ${nanClassLabel(item.cls)}`)) return;
    }
    const editing = state.x2ChonNanEditId
      ? (state.xuong2ChonNanThoRecords || []).find(r2 => r2.id === state.x2ChonNanEditId)
      : null;
    if (state.x2ChonNanEditId && !editing) {
      showToast('Không tìm thấy lượt chọn nan cần sửa!', 'error');
      return;
    }
    const previousMonth = editing ? String(editing.date || '').slice(0, 7) : '';

    // NGƯỜI CHỌN NAN + THỜI GIAN: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí "Chọn nan")
    // GIAI ĐOẠN 2: nếu lượt ghi CA → snapshot CHỈ lấy người + giờ của ca đó; số thanh
    // của ca sẽ được cộng sang ĐÚNG ca của thẻ Bào Thô.
    const shiftIdx = x2ShiftValueOf('x2-cn-shift');
    const snap = hrChonNanSnapshot(dateVal, shiftIdx);
    const btD = bt ? baoThoDisplay(bt) : null;
    const unitVol = unitVolOf(d, r, t);
    const basePayload = {
      baothoId,
      external: !!size.external,   // true = nan mua ngoài công đoạn → KHÔNG cộng sang Bào Thô
      materialId: bt ? (bt.materialId || '') : '',
      materialType: btD ? (btD.materialType || '') : '',
      supplier: size.external ? nccInput : (btD ? (btD.supplier || '') : ''), // NCC: ngoài công đoạn → nhập tay
      boDate: btD ? (btD.boDate || '') : '',
      btDate: bt ? (bt.date || '') : '',
      date: dateVal,
      week: materialWeekLabel(dateVal),
      shiftIdx,                    // GIAI ĐOẠN 2: ca của lượt (null = cả ngày/chưa rõ ca)
      dims: [d, r, t],
      sizeKey: size.sizeKey || dimKeyOf(d, r, t),
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
    };

    const list = (state.xuong2ChonNanThoRecords = state.xuong2ChonNanThoRecords || []);
    let total = 0;
    quantities.forEach(item => {
      const payload = {
        ...basePayload,
        cls: item.cls,
        quantity: item.quantity,
        unitVol,
        volume: Math.round(item.quantity * unitVol * 10000) / 10000
      };
      total += item.quantity;
      if (editing && editing.cls === item.cls) {
        Object.assign(editing, payload, { updatedAt: new Date().toISOString() });
        chonNanMergeInto(payload, editing.id);
        return;
      }
      const merged = chonNanMergeInto(payload, null);
      if (!merged) {
        list.push({
          id: 'x2cn-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          ...payload,
          createdAt: new Date().toISOString()
        });
      }
    });
    saveXuong2ChonNan([
      previousMonth,
      String(dateVal || '').slice(0, 7)
    ]);
    if (editing) {
      showToast(`Đã cập nhật ${quantities.length} phân loại · ${fmtThanh(total)} thanh!`, 'success');
      resetXuong2ChonNanForm();
    } else {
      showToast(`Đã lưu ${quantities.length} phân loại · ${fmtThanh(total)} thanh!`, 'success');
      keepChonNanFormAfterSave();        // GIỮ lô/ngày/loại nan để nhập tiếp
      x2ShiftEmptyToast('x2-cn-shift');  // nhắc nhẹ nếu chưa ghi ca (không chặn)
    }
    renderX2ChonNanCard();
  }

  // ─── SỬA / XÓA LƯỢT CHỌN NAN (bảng lịch sử) ──────────────────
  function editXuong2ChonNan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2ChonNanThoRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x2ChonNanEditId = id;
    fillXuong2ChonNanOptions();
    const sel = document.getElementById('x2-cn-baotho');
    // Lượt nan MUA NGOÀI (external) không gắn lô bào thô → chọn lại "Thêm loại mới"
    if (sel) sel.value = rec.external ? CN_NEW_LOT_VALUE : (rec.baothoId || '');
    const d = document.getElementById('x2-cn-date');
    if (d) d.value = rec.date || '';      // NGÀY TRƯỚC khi nạp danh sách cỡ (nhãn theo ngày)
    // Ô CA của lượt (Giai đoạn 2): nạp lại đúng ca đã ghi
    syncX2ShiftField('x2-cn-shift', 'Xưởng 2', rec.date || '', isChonNanPos);
    const shEl = document.getElementById('x2-cn-shift');
    if (shEl) shEl.value = (rec.shiftIdx == null) ? '0' : String(rec.shiftIdx);
    renderX2ChonNanSizeOptions(rec.external ? null : baoThoLotOf(rec.baothoId));
    const sizeSel = document.getElementById('x2-cn-size');
    if (sizeSel && !rec.external) sizeSel.value = rec.sizeKey || '';
    const nccEl = document.getElementById('x2-cn-ncc');
    if (nccEl) nccEl.value = rec.external ? (rec.supplier || '') : '';
    syncX2ChonNanExternalFields();
    const dims = Array.isArray(rec.dims) ? rec.dims : [];
    const setVal = (fid, v) => { const el = document.getElementById(fid); if (el) el.value = (v == null || v === '') ? '' : String(v); };
    setVal('x2-cn-dai', dims[0]); setVal('x2-cn-rong', dims[1]); setVal('x2-cn-day', dims[2]);
    const qtyByClass = chonNanQtyByClassOf(rec);
    NAN_CLASSES.forEach(c => setVal(`x2-cn-qty-${c.id}`, qtyByClass[c.id] > 0 ? qtyByClass[c.id] : ''));
    renderX2ChonNanCalc();
    syncX2ChonNanEditBanner();
  }

  function deleteXuong2ChonNan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2ChonNanThoRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = chonNanDisplay(rec);
    if (!confirm(`Xóa lượt chọn nan ngày ${formatDateDDMMYY(rec.date)} (${comboLabel({ d: d.dims[0], r: d.dims[1], t: d.dims[2] })} · ${nanClassLabel(d.cls)} · ${fmtThanh(d.quantity)} thanh)?`)) return;
    trackDeleted('xuong2ChonNanThoRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2ChonNanThoRecords = (state.xuong2ChonNanThoRecords || []).filter(r => r.id !== id);
    if (state.x2ChonNanEditId === id) resetXuong2ChonNanForm();
    saveXuong2ChonNan([String(rec.date || '').slice(0, 7)]);
    renderX2ChonNanCard();
    showToast('Đã xóa lượt chọn nan thô!', 'success');
  }

  // ═══════════════════════════════════════════════════════════
  // THÔNG BÁO "ĐÃ CHỌN THAN HÓA" + SỬA NHANH TẠI BẢNG LỊCH SỬ (04/10/2026)
  // ═══════════════════════════════════════════════════════════
  // Lô Sấy 1 tạo từ thẻ nan (form "Thêm Lô Sấy Mới" — js/batch-modals.js) giữ
  // link batch.sourceChonNanId → đếm số thanh ĐÃ than hóa + CÒN LẠI của thẻ.
  function nanSay1UseOf(recId) {
    const key = String(recId);
    const lots = [];
    (state.batches || []).forEach(b => {
      if (!b) return;
      // LÔ GỘP (chế độ Bảng): chỉ tính PHẦN lấy từ thẻ này trong b.sources[],
      // không lấy cả quantity của lô (lô có thể gộp nhiều thẻ).
      if (Array.isArray(b.sources) && b.sources.length) {
        const src = b.sources.find(s => s && String(s.chonNanId || '') === key);
        const qty = Number(src && src.qty) || 0;
        if (qty > 0) lots.push({
          id: b.id, code: b.code || '', date: b.date || '',
          location: b.location || '', quantity: qty, fromSources: true
        });
        return;
      }
      if (String(b.sourceChonNanId || '') === key) {
        lots.push({
          id: b.id, code: b.code || '', date: b.date || '',
          location: b.location || '', quantity: Number(b.quantity) || 0, fromSources: false
        });
      }
    });
    const used = lots.reduce((s, l) => s + l.quantity, 0);
    return { lots, count: lots.length, used };
  }
  // Chip trên DÒNG NHÁNH — chỉ hiện khi thẻ nan đã có lô Sấy 1; đọc SỐNG nên
  // tự đổi khi có lô mới / xóa lô / sửa số lượng ngay tại bảng.
  function chonNanSay1ChipHtml(d) {
    const use = nanSay1UseOf(d.id);
    if (!use.count || use.used <= 0) return '';
    const total = Number(d.quantity) || 0;
    const remaining = Math.max(0, total - use.used);
    const tip = `Thẻ nan này đã chọn than hóa ${use.count} lô Sấy 1: ` + use.lots
      .map(l => `${l.code || '(chưa có mã)'} · ${formatDateDDMMYY(l.date)} · ${l.location || '—'} · lấy ${fmtThanh(l.quantity)} thanh`)
      .join('  |  ');
    const full = remaining <= 0;
    const label = full
      ? `Đã than hóa hết · ${fmtThanh(use.used)} thanh`
      : `Đã chọn than hóa ${fmtThanh(use.used)}/${fmtThanh(total)} thanh · còn ${fmtThanh(remaining)}`;
    return `<div><span class="x2-nan-say1${full ? ' say1-full' : ''}" title="${escapeHTML(tip)}"><i data-lucide="flame"></i> ${escapeHTML(label)}</span></div>`;
  }
  // Ô PHÂN LOẠI trong bảng: chip màu (chỉ xem) hoặc SELECT sửa nhanh (có quyền)
  function chonNanClsCellHtml(d) {
    if (!canEditTab('x2')) {
      return `<span class="x2-nan-cls x2-nan-cls-${escapeHTML(d.cls)}" title="${escapeHTML(nanClassLabel(d.cls))}">${escapeHTML(nanClassLabel(d.cls))}</span>`;
    }
    const opts = NAN_CLASSES.map(c =>
      `<option value="${escapeHTML(c.id)}"${c.id === d.cls ? ' selected' : ''}>${escapeHTML(c.label)}</option>`).join('');
    return `<select class="x2-cn-inline-cls x2-nan-cls x2-nan-cls-${escapeHTML(d.cls)}" data-x2-cn-cls="${escapeHTML(d.id)}" title="Sửa nhanh PHÂN LOẠI ngay tại bảng">${opts}</select>`;
  }
  // Ô SỐ LƯỢNG trong bảng: chữ đậm (chỉ xem) hoặc ô nhập sửa nhanh (có quyền)
  function chonNanQtyCellHtml(d) {
    if (!canEditTab('x2')) {
      return `<strong>${fmtThanh(d.quantity)}</strong> <small style="color:var(--text-muted);">thanh</small>`;
    }
    return `<span class="x2-cn-inline-qty-wrap"><input type="number" class="x2-cn-inline-qty" data-x2-cn-qty="${escapeHTML(d.id)}" min="1" step="1" inputmode="numeric" value="${Number(d.quantity) || 0}" title="Sửa nhanh SỐ LƯỢNG ngay tại bảng (thanh)"><small style="color:var(--text-muted);">thanh</small></span>`;
  }
  // ─── SỬA NHANH TẠI BẢNG — uỷ nhiệm `change` trên #x2-cn-day-cards ──
  // 2 TRƯỜNG sửa trực tiếp: Phân loại (select) · Số lượng (input). Vẽ lại PHẦN
  // DỮ LIỆU (bảng + thống kê + tồn + chip mini) và GIỮ NGUYÊN form đang nhập —
  // KHÔNG gọi renderX2ChonNanCard() (hàm đó reset lựa chọn ô LÔ của form).
  function onChonNanInlineEdit(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return false;
    const clsId = t.getAttribute('data-x2-cn-cls');
    const qtyId = t.getAttribute('data-x2-cn-qty');
    if (!clsId && !qtyId) return false;
    if (!requireEditPermission()) { renderX2ChonNanTable(); return false; } // không có quyền → đưa ô nhập về số cũ
    const id = String(clsId || qtyId);
    const rec = (state.xuong2ChonNanThoRecords || []).find(r => r && r.id === id);
    if (!rec) return false;
    if (clsId) {
      const v = String(t.value == null ? '' : t.value);
      if (!NAN_CLASSES.some(c => c.id === v) || v === rec.cls) return false;
      rec.cls = v;
    } else {
      const q = Math.floor(Number(t.value));
      if (!Number.isFinite(q) || q <= 0) {
        showToast('Số lượng phải là số thanh lớn hơn 0!', 'error');
        renderX2ChonNanTable();                                  // khôi phục ô nhập về số cũ
        return false;
      }
      if (q === Number(rec.quantity)) return false;
      const dims = Array.isArray(rec.dims) ? rec.dims : [];
      const unitVol = (rec.unitVol != null) ? Number(rec.unitVol)
        : unitVolOf(dims[0], dims[1], dims[2]);
      rec.quantity = q;
      rec.volume = Math.round(q * unitVol * 10000) / 10000;   // thể tích lượt = số thanh × thể tích 1 thanh
    }
    rec.updatedAt = new Date().toISOString();
    saveXuong2ChonNan([String(rec.date || '').slice(0, 7)]);
    // Vẽ lại dữ liệu — form nhập phía trên KHÔNG bị đụng tới
    renderX2ChonNanStats();
    renderX2ChonNanTable();
    renderX2ChonNanStockBar();
    const sel = document.getElementById('x2-cn-baotho');
    const isNew = !!(sel && sel.value === CN_NEW_LOT_VALUE);
    renderX2ChonNanSizeOptions(isNew ? null : baoThoLotOf(sel ? sel.value : '')); // làm mới "đã chọn X thanh" — GIỮ lựa chọn
    renderX2ChonNanCalc();
    updateXuong2CardCounts();
    return true;
  }

  function syncX2ChonNanEditBanner() {
    const banner = document.getElementById('x2-cn-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-cn-edit-text');
    if (state.x2ChonNanEditId) {
      const rec = (state.xuong2ChonNanThoRecords || []).find(r => r.id === state.x2ChonNanEditId);
      if (txt) {
        txt.textContent = rec
          ? `Đang sửa nhóm nan ${rec.sizeKey || ''} ngày ${formatDateDDMMYY(rec.date)} — có thể cập nhật nhiều phân loại cùng lúc.`
          : 'Đang sửa lượt chọn nan thô.';
      }
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ chọn nan (form vẫn hiện để tiếp tục nhập)
  function toggleX2ChonNanTable() {
    const wrap = document.getElementById('x2-cn-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }

  // ─── THỐNG KÊ NHANH CỦA VỊ TRÍ CHỌN NAN THÔ ──────────────────
  function renderX2ChonNanStats() {
    const box = document.getElementById('x2-cn-stats');
    if (!box) return;
    const disp = (state.xuong2ChonNanThoRecords || []).map(chonNanDisplay);
    const main = disp.filter(d => !d.external);   // phần CỘNG sang Bào Thô
    const ext = disp.filter(d => d.external);     // nhập ngoài công đoạn
    const liveIds = new Set(x2ChonNanLiveRecordsOf().map(r => r.id));
    const liveMain = main.filter(d => d.id != null && liveIds.has(d.id));
    const sumQty = arr => arr.reduce((s, d) => s + d.quantity, 0);
    const sumVol = arr => arr.reduce((s, d) => s + d.volume, 0);
    const totalQty = sumQty(liveMain);
    const rejQty = liveMain.filter(d => d.cls === 'reject').reduce((s, d) => s + d.quantity, 0);
    const rejPct = totalQty > 0 ? (rejQty / totalQty) * 100 : null;
    box.innerHTML = `
      <div class="material-stat">
        <span class="material-stat-value">${disp.length}</span>
        <span class="material-stat-label">Lượt chọn nan</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(totalQty)}</span>
        <span class="material-stat-label">Thanh nan thô (cộng sang Bào Thô)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${sumVol(liveMain).toFixed(4)}</span>
        <span class="material-stat-label">Thể tích nan thô (m³)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${rejPct == null ? '—' : `${fmtRatio(rejPct)}%`}</span>
        <span class="material-stat-label">Tỷ lệ loại hẳn</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(sumQty(ext))}</span>
        <span class="material-stat-label">Thanh nhập ngoài (không cộng)</span>
      </div>`;
  }

  // ─── BẢNG LỊCH SỬ CHỌN NAN THÔ — NHÓM THEO NGÀY (thẻ ngày) ────
  // ĐẦU THẺ (nội dung CHUNG của ngày): Ngày · Người chọn nan (tự động từ Bảng bố
  // trí Nhân Sự) · Thời gian (giờ HC/TC) · Công suất (thanh/h) · Hiệu suất ·
  // TỔNG SỐ THANH · TỔNG THỂ TÍCH · Tỷ lệ loại.
  // TRONG THẺ (nội dung RIÊNG từng nhánh): Loại nan (kích thước) · Phân loại ·
  // Số lượng · Thể tích · Tỷ lệ loại (của chính cỡ nan đó trong ngày).
  //   Công suất thực tế = TỔNG SỐ THANH ÷ tổng giờ chọn nan (thanh/h)
  //   Hiệu suất = Công suất thực tế ÷ Định mức chọn nan của tháng (thanh/h)
  const X2_CHON_NAN_PAGE_SIZE = 200;
  let x2ChonNanVisibleLimit = X2_CHON_NAN_PAGE_SIZE;

  function renderX2ChonNanTable() {
    const box = document.getElementById('x2-cn-day-cards');
    if (!box) return;
    const list = [...(state.xuong2ChonNanThoRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    const countEl = document.getElementById('x2-cn-table-count');
    if (countEl) countEl.textContent = list.length ? `${list.length} lượt chọn nan` : '';
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="list-checks"></i>
          <div>Chưa có lượt chọn nan nào.<br>Chọn <strong>Lô Đã Bào Thô</strong> + <strong>Loại nan</strong> + <strong>Phân loại</strong> + <strong>Số lượng</strong> ở form trên rồi bấm <strong>Lưu Lượt Chọn Nan</strong>.<br><span style="font-size:0.72rem;">Số lượng của loại nan lấy từ lô bào thô sẽ tự cộng sang thẻ Chạy Máy Bào Thô.</span></div>
        </div>`;
      initLucide();
      return;
    }
    const liveIds = new Set(x2ChonNanLiveRecordsOf().map(r => r.id));
    // GIAI ĐOẠN 2: gom theo (NGÀY, CA) — mỗi ca 1 THẺ NGÀY riêng + bảng so sánh 2 ca
    const { groups, cmpByDate } = x2DayShiftGroups(list, chonNanDisplay, (r, d) => (r.external || !liveIds.has(r.id) ? 0 : d.quantity), { rateOf: chonNanRateOf, incKey: 'chonnan' });
    const visibleGroups = [];
    let visibleRows = 0;
    for (const group of groups) {
      if (visibleRows >= x2ChonNanVisibleLimit) break;
      visibleGroups.push(group);
      visibleRows += (group.rows || []).length;
    }
    let html = '';
    for (const g of visibleGroups) {
      const cmp = (g.shiftIdx != null) ? ((cmpByDate.get(g.date) || new Map()).get(g.shiftIdx) || null) : null;
      html += chonNanDayCardHtml(g.date, g.rows, g.shiftIdx, cmp && cmp.cmp);
    }
    if (visibleRows < list.length) {
      const remaining = list.length - visibleRows;
      html += `<div class="x2-cn-more-wrap" style="display:flex;justify-content:center;padding:12px;"><button type="button" class="btn btn-outline btn-sm" data-x2-cn-more>Xem thêm ${Math.min(X2_CHON_NAN_PAGE_SIZE, remaining)} lượt chọn nan</button></div>`;
    }
    box.innerHTML = html;
    initLucide();
  }

  function showMoreX2ChonNan() {
    x2ChonNanVisibleLimit += X2_CHON_NAN_PAGE_SIZE;
    renderX2ChonNanTable();
  }

  // 1 THẺ NGÀY của công đoạn Chọn Nan Thô (đầu thẻ chung + bảng nhánh)
  function chonNanDayCardHtml(date, rows, shiftIdx, cmp) {
    if (shiftIdx === undefined) shiftIdx = null;
    const first = chonNanDisplay(rows[0]); // thông tin CHUNG của (ngày, ca)
    const disp = rows.map(chonNanDisplay);
    // Tổng của ngày (CHỈ tính phần cộng sang Bào Thô — bỏ lượt nhập ngoài công đoạn)
    const main = disp.filter(d => !d.external);
    const totalQty = main.reduce((s, d) => s + d.quantity, 0);
    const totalVol = main.reduce((s, d) => s + d.volume, 0);
    // Tỷ lệ loại theo TỪNG CỠ: số thanh "Loại hẳn" ÷ tổng số thanh của cỡ đó (trong ngày)
    const sizeTotals = {};
    main.forEach(d => {
      const k = d.sizeKey;
      sizeTotals[k] = sizeTotals[k] || { qty: 0, rej: 0 };
      sizeTotals[k].qty += d.quantity;
      if (d.cls === 'reject') sizeTotals[k].rej += d.quantity;
    });
    const rejQty = main.filter(d => d.cls === 'reject').reduce((s, d) => s + d.quantity, 0);
    const rejPct = totalQty > 0 ? (rejQty / totalQty) * 100 : null;
    const rowsHtml = disp.map(d => chonNanRowHtml(d, sizeTotals[d.sizeKey])).join('');
    const hours = first.workHours || 0;                 // tổng giờ chọn nan (HC + TC)
    // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ làm khi tính CÔNG SUẤT → HIỆU SUẤT
    const hoursEff = stageEffHours('chonnan', date, hours);
    const incH = stageIncidentOf('chonnan', date);
    const cap = hoursEff > 0 ? (totalQty / hoursEff) : null; // công suất thực tế (thanh/h)
    const rate = chonNanRateOf(date);                   // định mức tháng (thanh/h)
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
    const effTip = eff == null
      ? 'Chưa đủ dữ liệu (thiếu giờ chọn nan / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức công suất chọn nan cho tháng này)'
      : `Hiệu suất = Công suất thực tế (${fmtThanh(cap)} thanh/h = ${fmtThanh(totalQty)} thanh ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ Định mức chọn nan tháng ${Number(String(date).slice(5))} (${fmtThanh(rate)} thanh/h)`;
    const hcTxt = first.workHoursHC != null ? fmtRatio(first.workHoursHC) : '—';
    const tcTxt = first.workHoursTC != null ? fmtRatio(first.workHoursTC) : '—';
    const workers = first.workerRows.filter(x => x.name);
    const workersMain = workers.length
      ? `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`
      : '<em style="color:var(--text-muted);">Chưa có bố trí vị trí Chọn Nan Thô</em>';
    const workersMore = workers.length > 1
      ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
      : '';
    return `
      <div class="x2-day-card" data-shift="${shiftIdx == null ? '' : shiftIdx}">
        <div class="x2-day-head">
          <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
          ${x2ShiftChipHtml(shiftIdx, 'Xưởng 2')}
          ${x2ShiftCmpChipHtml(cmp, 'Xưởng 2')}
          <span class="x2-day-cutters" title="Người chọn nan — tự động từ Bảng bố trí vị trí 'Chọn Nan Thô' (tab Nhân Sự) đúng ca">
            <i data-lucide="users"></i> ${workersMain} ${workersMore}
          </span>
          <span class="x2-day-hours" title="Thời gian ${shiftIdx == null ? 'trong ngày' : 'CỦA CA NÀY'} (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Thời gian: <span class="x2-hours-hc">${hcTxt}h HC</span><span class="x2-hours-tc">${tcTxt}h TC</span></span>
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế ${shiftIdx == null ? '' : 'CỦA CA NÀY '}= Tổng số thanh (${fmtThanh(totalQty)} thanh) ÷ giờ chọn nan hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${fmtGio(incH)}h sự cố` : ''})">Công suất: <strong>${cap != null ? `${fmtThanh(cap)} thanh/h` : '—'}</strong></span>
          <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">Hiệu suất: <strong>${effTxt}</strong></span>
          ${stageIncidentInputHtml('chonnan', date)}
          <span class="x2-day-sum" title="Tổng số thanh nan thô đã chọn trong ngày (KHÔNG gồm các lượt nhập ở ngoài công đoạn)"><i data-lucide="hash"></i> Tổng thanh: <strong>${fmtThanh(totalQty)}</strong></span>
          <span class="x2-day-sum" title="Tổng thể tích quy đổi của số thanh đã chọn trong ngày"><i data-lucide="box"></i> Tổng thể tích: <strong>${totalVol.toFixed(4)} m³</strong></span>
          <span class="x2-day-sum" title="Tỷ lệ loại = số thanh 'Loại hẳn' ÷ tổng số thanh đã chọn trong ${shiftIdx == null ? 'ngày' : 'CA này'}"><i data-lucide="alert-triangle"></i> Tỷ lệ loại: <strong>${rejPct == null ? '—' : `${fmtRatio(rejPct)}%`}</strong></span>
        </div>
        ${shiftIdx == null ? x2ShiftBlockOf(date, isChonNanPos, 'Chọn nan', { qty: totalQty, unit: 'thanh/h', rate, incH }) : ''}
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Loại nan (Dài × Rộng × Dày)</th>
              <th>Phân loại</th>
              <th class="text-right">Số lượng</th>
              <th class="text-right">Thể tích</th>
              <th class="text-right">Tỷ lệ loại</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }

  // 1 DÒNG NHÁNH: Loại nan · Phân loại · Số lượng · Thể tích · Tỷ lệ loại (theo cỡ)
  function chonNanRowHtml(d, sizeStat) {
    const rejPct = (sizeStat && sizeStat.qty > 0) ? (sizeStat.rej / sizeStat.qty) * 100 : null;
    const clsCell = chonNanClsCellHtml(d);        // chip (chỉ xem) hoặc ô SELECT sửa nhanh
    const qtyCell = chonNanQtyCellHtml(d);        // số đậm hoặc ô NHẬP sửa nhanh
    const say1Cell = chonNanSay1ChipHtml(d);      // chip "ĐÃ CHỌN THAN HÓA" (nếu thẻ đã có lô Sấy 1)
    const extChip = d.external
      ? `<div><span class="x2-nan-ext" title="Loại nan nhập ở NGOÀI công đoạn — KHÔNG cộng vào tổng của Chạy Máy Bào Thô"><i data-lucide="alert-triangle"></i> ngoài công đoạn</span></div>`
      : '';
    // Nan mua ngoài: KHÔNG có lô bào thô → ghi rõ nhà cung cấp tự khai
    const noteLine = d.external
      ? `Nan mua ngoài · NCC ${escapeHTML(d.supplier || '—')}`
      : `Bào thô ${formatDateDDMMYY(d.btDate)} · ${escapeHTML(d.materialType || '—')} · NCC ${escapeHTML(d.supplier || '—')}`;
    return `
      <tr class="x2-day-row" data-x2-cn-row="${escapeHTML(d.id)}">
        <td>
          <span class="x2-nan-chip">${comboLabel({ d: d.dims[0], r: d.dims[1], t: d.dims[2] })}</span>
          <div class="x2-row-note">${noteLine}</div>
        </td>
        <td>${clsCell}${extChip}${say1Cell}</td>
        <td class="text-right">${qtyCell}</td>
        <td class="text-right"><strong style="color:#0f766e;">${d.volume.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small></td>
        <td class="text-right">${rejPct == null ? '—' : `<strong style="color:${rejPct > 10 ? '#b45309' : '#0f766e'};">${fmtRatio(rejPct)}%</strong>`}</td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-cn-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-cn-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }

  // ─── RENDER BẢNG CHI TIẾT CHỌN NAN THÔ ───────────────────────
  function renderX2ChonNanCard() {
    fillXuong2ChonNanOptions();   // ô chọn lô bào thô + danh sách loại nan + ô tự tính
    renderX2ChonNanStockBar();    // tiến độ: lô bào thô chưa chọn nan
    renderX2ChonNanRateBar();     // định mức công suất chọn nan theo tháng (thanh/h)
    renderX2ChonNanStats();
    renderX2ChonNanTable();       // thẻ ngày: đầu thẻ chung + các nhánh trong thẻ
    syncX2ChonNanEditBanner();
    updateXuong2CardCounts();
    // Số thanh vừa chọn → cập nhật lại thẻ CHẠY MÁY BÀO THÔ nếu đang mở (chỉ 1
    // thẻ được mở tại một thời điểm nên không thể là chính thẻ này → không lặp)
    if (openX2Card && openX2Card.id === 'x2-bao-tho-card') renderX2BaoThoCard();
  }

  // ─── RENDER KHU VỰC XƯỞNG 2 (gọi từ main.js) ─────────────────
  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: BULLIG — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // 2 công đoạn nhỏ chạy ĐỒNG THỜI trong 1 thẻ (bảng lịch sử chia 2 VÙNG trên 1 thẻ ngày):
  //   • 'gc' GIA CÔNG  — nguồn = LÔ Ở KHO đã qua Sấy 2, Dùng Cho = Bullig;
  //     SL nhập "x / tổng đã chọn" (chọn được nhiều lô) + KÍCH THƯỚC THÀNH PHẨM
  //     (gợi ý từ lịch sử gia công đã nhập, có thể sửa lại).
  //   • 'ct' CHỌN THANH — nguồn = THÀNH PHẨM GIA CÔNG (chọn Loại thanh = kích thước
  //     thành phẩm) → SL ĐẠT + SL LỖI → TỔNG tự tính = đạt + lỗi.
  //   • NGƯỜI LÀM + GIỜ HC/TC tự động từ Bảng bố trí Nhân Sự (vị trí chứa
  //     "gia công" hoặc "chọn thanh" — Xưởng 2, đúng ngày; giờ tách HC/TC).
  //   • ĐỊNH MỨC CÔNG SUẤT theo THÁNG + TỪNG CÔNG ĐOẠN NHỎ (thanh/giờ) → Hiệu suất.
  // Dữ liệu: state.xuong2BulligRecords (localStorage + file + mây, tombstone).

export {
  NAN_CLASSES,
  chonNanRowKeyOf,
  chonNanMergeInto,
  dedupeChonNanRecords,
  loadX2ChonNanRates,
  chonNanRateOf,
  handleX2ChonNanRateSave,
  renderX2ChonNanRateBar,
  loadXuong2ChonNan,
  saveXuong2ChonNan,
  chonNanDisplay,
  fillXuong2ChonNanOptions,
  updateXuong2ChonNanLinked,
  syncX2ChonNanExternalFields,
  renderX2ChonNanCalc,
  resetXuong2ChonNanForm,
  handleXuong2ChonNanSubmit,
  editXuong2ChonNan,
  deleteXuong2ChonNan,
  nanSay1UseOf,
  chonNanSay1ChipHtml,
  chonNanClsCellHtml,
  chonNanQtyCellHtml,
  onChonNanInlineEdit,
  toggleX2ChonNanTable,
  renderX2ChonNanTable,
  showMoreX2ChonNan,
  renderX2ChonNanCard,
};