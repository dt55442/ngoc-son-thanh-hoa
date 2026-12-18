// js/xuong2/cat-van.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { pressRecordWeek, pressDateISOOf, isoWeekStartDate, pressFinishedStockPool } from '../press.js';
import { rateUnit } from '../planning.js';
import { STORAGE_KEY_XUONG2_CAT_VAN, STORAGE_KEY_X2_CAT_VAN_RATE, STORAGE_KEY_X2_CAT_VAN_SPAN, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, getISOWeekString, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { storageModule, fmtRatio, normPosName, hrAssignmentsAt, posTimeStr, sumPosHoursSplit, snapshotCutHours, hrPositionSnapshot, syncX2ShiftField, x2ShiftValueOf, shiftGroupsFor, x2ShiftBlockMulti, workerSnapOf, x2GroupByDate, x2SortByDateDesc, x2DayWorkerBlock, x2HoursHcTcHtml } from './core.js';
import { fmtM3, fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { fmtThanh, unitVolOf, dimKeyOf } from './bao-tho.js';
import { bulligParseOutDims } from './bullig.js';
import { moveX2XuLyLoiKind } from './bao-van.js';

  const CAT_VAN_KINDS = [
    { id: 'cat', label: 'Cắt ván' },
    { id: 'xe', label: 'Xẻ thanh' }
  ];
  function catVanKindLabel(id) { const k = CAT_VAN_KINDS.find(x => x.id === id); return k ? k.label : (id || '—'); }
  // Đơn vị SẢN LƯỢNG của từng công đoạn nhỏ (Cắt = tấm · Xẻ = thanh)
  const catVanUnitOf = kind => (kind === 'xe' ? 'thanh' : 'tấm');
  const catVanRateUnitOf = kind => (kind === 'xe' ? 'thanh/h' : 'tấm/h');
  // Nhóm ĐẦU VÀO từ Ép Ván — 2 sổ RIÊNG, KHÔNG trừ chéo dù trùng kích thước
  const CAT_VAN_GROUPS = {
    vantho: 'Ván thô (Ép Ván)',
    thanhpham: 'Thành phẩm (Ép Ván)',
    loai_loi: 'Loại/Lỗi — Kiểm sau sản xuất (QC)',
    xe_thanh: 'Thanh từ Xẻ thanh'
  };
  // Nhãn optgroup dùng chung cho 2 thẻ Cắt/Xẻ và Bào/Chà.
  function x2GroupOptLabel(g) {
    return g === 'loai_loi' ? 'Loại/Lỗi QC'
      : g === 'vantho' ? 'Ván thô Ép Ván'
      : g === 'thanhpham' ? 'Thành phẩm Ép Ván'
      : g === 'xe_thanh' ? 'Thanh từ Xẻ thanh'
      : (CAT_VAN_GROUPS[g] || g);
  }

  // Đầu vào Xẻ thanh chỉ nhận sản phẩm/biến thể có ĐVT = Tấm.
  // Đơn vị lấy từ chính bản ghi (nếu có) hoặc dòng định mức khớp ID/tên/kích thước.
  // Không suy đoán kích thước là Thanh — 1200×18×15 chỉ bị loại khi bản ghi/định mức
  // thực tế đang ghi ĐVT = Thanh.
  function catVanNormalizeUnit(unit) {
    const u = String(unit || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (u === 'tam') return 'Tấm';
    if (u === 'thanh') return 'Thanh';
    return '';
  }
  function catVanRateUnit(rate) {
    if (!rate) return '';
    const explicit = catVanNormalizeUnit(rate.unit || rate.DVT || rate.dvt || rate.unitName);
    if (explicit) return explicit;
    return String(rate.nanUse || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'bullig'
      ? 'Thanh'
      : '';
  }
  function catVanNumsOf(value) {
    const nums = String(value || '').match(/\d+(?:[.,]\d+)?/g) || [];
    const out = nums.map(s => parseFloat(String(s).replace(',', '.')));
    return out.length === 3 && out.every(n => Number.isFinite(n)) ? out : [];
  }
  function catVanDimensionsOfRef(ref) {
    if (!ref) return [];
    const firstValid = value => {
      if (Array.isArray(value) && value.length >= 3) {
        const dims = value.slice(0, 3).map(Number);
        if (dims.every(n => Number.isFinite(n) && n > 0)) return dims;
      }
      return [];
    };
    if (typeof ref !== 'object') {
      const dims = bulligParseOutDims(String(ref || '').trim());
      return dims.every(n => n > 0) ? dims : [];
    }
    for (const key of ['sizeDims', 'dims']) {
      const dims = firstValid(ref[key]);
      if (dims.length) return dims;
    }
    for (const key of ['sizeKey', 'outSizeKey', 'fpDim', 'productName', 'name']) {
      const text = String(ref[key] || '').trim();
      if (!text) continue;
      const dims = bulligParseOutDims(text);
      if (dims.length === 3 && dims.every(n => n > 0)) return dims;
    }
    const idRefs = [
      ref.productId, ref.rateId, ref.variantId, ref.id, ref.product, ref.size
    ].map(v => String(v || '').trim()).filter(Boolean);
    const sizeRefs = [
      ref.size, ref.sizeKey, ref.outSizeKey, ref.fpDim, ref.productName, ref.name,
      ref.fullName, ref.product
    ].map(v => String(v || '').trim()).filter(Boolean);
    for (const rate of (state.materialRates || [])) {
      if (!rate) continue;
      const rateIds = [rate.id, rate.productId, rate.rateId].map(v => String(v || '').trim()).filter(Boolean);
      const idHit = idRefs.some(id => rateIds.includes(id));
      if (!idHit && !sizeRefs.length) continue;
      let sizeHit = false;
      for (const sizeText of sizeRefs) {
        const refNums = catVanNumsOf(sizeText);
        if (refNums.length !== 3) continue;
        const rateTexts = [
          rate.size, rate.sizeKey, rate.outSizeKey, rate.fpDim,
          rate.product, rate.productName, rate.name, rate.fullName
        ].map(v => String(v || '').trim()).filter(Boolean);
        if (rateTexts.some(text => {
          const nums = catVanNumsOf(text);
          return nums.length === 3 && nums.every((n, i) => n === refNums[i]);
        })) {
          sizeHit = true;
          break;
        }
      }
      if (!idHit && !sizeHit) continue;
      for (const key of ['sizeDims', 'dims']) {
        const dims = firstValid(rate[key]);
        if (dims.length) return dims;
      }
      for (const key of ['sizeKey', 'outSizeKey', 'fpDim', 'size', 'product', 'productName', 'name']) {
        const text = String(rate[key] || '').trim();
        if (!text) continue;
        const dims = bulligParseOutDims(text);
        if (dims.length === 3 && dims.every(n => n > 0)) return dims;
      }
    }
    return [];
  }
  function catVanVariantRate(ref) {
    const id = String(ref && (ref.productId || ref.rateId || ref.variantId) || '').trim();
    const names = ref && typeof ref === 'object'
      ? [ref.productName, ref.name, ref.fullName, ref.sizeKey, ...(Array.isArray(ref.sizeDims) ? [ref.sizeDims.join('×')] : [])]
      : [];
    if (id) {
      const byId = (state.materialRates || []).find(r => r && String(r.id || '').trim() === id);
      if (byId) return byId;
    }
    const refs = names.map(v => String(v || '').trim()).filter(Boolean);
    for (const name of refs) {
      const nameNums = catVanNumsOf(name);
      const hit = (state.materialRates || []).find(r => {
        if (!r) return false;
        const rateId = String(r.id || '').trim();
        if (rateId && refs.includes(rateId)) return true;
        const productNums = catVanNumsOf(r.product || r.productName || r.name);
        return nameNums.length === 3 && productNums.length === 3 &&
          nameNums.every((n, i) => n === productNums[i]);
      });
      if (hit) return hit;
    }
    return null;
  }
  function catVanVariantUnitOf(ref) {
    if (!ref) return '';
    // Kích thước nhỏ hơn ngưỡng được xác nhận là Thanh trước mọi unit/rate
    // (đặc biệt 304/270 vẫn là Thanh dù fixture/record ghi nhầm unit Tấm).
    const dims = catVanDimensionsOfRef(ref);
    let volumeM3 = 0;
    if (dims[0] > 0 && dims[1] > 0 && dims[2] > 0) {
      const maxDim = Math.max(...dims);
      volumeM3 = maxDim > 10
        ? (dims[0] * dims[1] * dims[2]) / 1000000000
        : (dims[0] * dims[1] * dims[2]);
      if (Number.isFinite(volumeM3) && volumeM3 > 0 && volumeM3 < 0.0015) return 'Thanh';
    }
    if (typeof ref === 'object') {
      const direct = catVanNormalizeUnit(
        ref.unit || ref.unitName || ref.variantUnit || ref.DVT || ref.dvt ||
        ref.donVi || ref.don_vi || ref.unitOfMeasure
      );
      if (direct) return direct;
    }
    const rate = catVanVariantRate(ref);
    const unit = catVanRateUnit(rate);
    if (unit) return unit;
    // Resolver thống nhất: mảng/từ khóa kích thước và định mức, không đoán bằng một field riêng.
    if (!(dims[0] > 0 && dims[1] > 0 && dims[2] > 0)) return '';
    if (!Number.isFinite(volumeM3) || volumeM3 <= 0) return '';
    return volumeM3 < 0.0015 ? 'Thanh' : 'Tấm';
  }
  function catVanActiveKindOf() {
    const commonKind = document.getElementById('x2-xl-kind');
    if (commonKind && (commonKind.value === 'xe' || commonKind.value === 'cat')) {
      return commonKind.value;
    }
    const hiddenKind = document.getElementById('x2-cv-kind');
    return hiddenKind && hiddenKind.value === 'xe' ? 'xe' : 'cat';
  }
  function catVanIsTamVariant(ref) {
    return catVanVariantUnitOf(ref) === 'Tấm';
  }

  // ─── TƯƠNG THÍCH CŨ: tham số kỳ của dữ liệu đã lưu ───────────────
  function catVanSpanOf() { return Number(state.x2CatVanSpan) === 2 ? 2 : 1; }
  function loadX2CatVanSpan() {
    try {
      const v = localStorage.getItem(STORAGE_KEY_X2_CAT_VAN_SPAN);
      state.x2CatVanSpan = (v === '2') ? 2 : 1;
    } catch (e) { state.x2CatVanSpan = 1; }
  }
  function saveX2CatVanSpan() { try { localStorage.setItem(STORAGE_KEY_X2_CAT_VAN_SPAN, String(catVanSpanOf())); } catch (e) {} }
  // Số tuần ISO của 1 ngày ('Tuần 41' → 41) — cùng nguồn getISOWeekString với Ép Ván
  function catVanWeekNumOf(dateISO) {
    if (!dateISO) return 0;
    const m = String(getISOWeekString(dateISO)).match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  }
  // Kỳ của NGÀY theo chế độ: 1 tuần = [w] · 2 tuần = cặp lẻ–chẵn (tuần CHẶN
  // lùi về tuần lẻ trước; tuần 53 không có 54 → tính riêng).
  function catVanPeriodOf(dateISO, span) {
    const wk = catVanWeekNumOf(dateISO);
    const year = Number(String(dateISO || '').slice(0, 4)) || new Date().getFullYear();
    if (!wk) return { year, start: 0, end: null };
    if ((span || catVanSpanOf()) === 2) {
      const start = wk % 2 === 1 ? wk : wk - 1;
      return { year, start, end: start >= 53 ? null : start + 1 };
    }
    return { year, start: wk, end: null };
  }
  // Khóa kỳ của lượt ('2026-W41' · cặp '2026-W41-42') — lưu CÙNG lượt để
  // TRỪ TỒN đúng kỳ (sửa/lọc không cộng nhầm sang kỳ khác).
  function catVanPeriodKeyOf(dateISO, span) {
    const p = catVanPeriodOf(dateISO, span);
    if (!p.start) return '';
    const w2 = p.end != null ? `-${String(p.end).padStart(2, '0')}` : '';
    return `${p.year}-W${String(p.start).padStart(2, '0')}${w2}`;
  }
  function catVanPeriodLabel(dateISO, span) {
    const p = catVanPeriodOf(dateISO, span);
    if (!p.start) return '—';
    return p.end ? `Tuần ${p.start}–${p.end}` : `Tuần ${p.start}`;
  }
  // Lượt Ép Ván thuộc kỳ của ngày (tuần ISO + CÙNG NĂM — tránh lẫn tuần năm khác)
  function catVanPressInPeriod(r, p) {
    if (!r || !p || !p.start) return false;
    const w = pressRecordWeek(r);
    if (!w || (w !== p.start && (p.end == null || w !== p.end))) return false;
    const y = Number(r.year || String(r.date || '').slice(0, 4));
    return !(y && p.year && y !== p.year);
  }
  function catVanPressOfPeriod(dateISO, span) {
    const p = catVanPeriodOf(dateISO, span);
    return (state.pressRecords || []).filter(r => catVanPressInPeriod(r, p));
  }
  // Tuần của 1 periodKey ĐÃ LƯU: '2026-W41' → [41] · '2026-W41-42' → [41,42]
  function catVanPeriodWeeksOfKey(pkey) {
    const m = String(pkey || '').match(/^(\d{4})-W(\d{1,2})(?:-(\d{1,2}))?$/);
    if (!m) return { year: 0, weeks: [] };
    const weeks = [Number(m[2])];
    if (m[3]) weeks.push(Number(m[3]));
    return { year: Number(m[1]), weeks };
  }
  // ─── POOL ĐẦU VÀO DÙNG CHUNG: x2InputPool('catxe' | 'baocha', dateISO, excludeId) ──
  // • Ván thô: CHỈ từ field vanTho của lượt Ép Ván (ngày ép <= dateISO; thiếu ngày vẫn tính).
  // • Thành phẩm: tồn LIVE từ bảng "Kế hoạch vs Đã ép" (pressFinishedStockPool — ĐVT Tấm, bỏ Bullig).
  // • catxe: trừ theo sổ Cắt Ván + Xẻ thanh (cả kind cat/xe) + nguồn Loại/Lỗi QC (loai_loi).
  // • baocha: trừ theo sổ Bào Ván (cả kind bao/cha) + nguồn thanh từ Xẻ thanh (xe_thanh).
  // key = '<nhóm>|<kích thước>' — 2 nhóm Cắt-xẻ và Bào-chà KHÔNG trừ chéo.
  function x2InputPool(groupKey, dateISO, excludeId) {
    const isCat = groupKey !== 'baocha';
    const ex = excludeId || '';
    const dISO = String(dateISO || '').trim();
    const inDate = d => !dISO || !d || String(d) <= dISO;
    const map = new Map();
    const add = (group, dims, qty, unit, pressId) => {
      if (!(dims[0] > 0 && dims[1] > 0 && dims[2] > 0) || !(qty > 0)) return;
      const sizeKey = dimKeyOf(dims[0], dims[1], dims[2]);
      const key = `${group}|${sizeKey}`;
      let it = map.get(key);
      if (!it) {
        it = {
          key, group, groupLabel: CAT_VAN_GROUPS[group] || group,
          sizeKey, dims, total: 0, used: 0, remaining: 0,
          unit: unit || 'tấm', pressIds: []
        };
        map.set(key, it);
      }
      it.total += qty;
      if (pressId && it.pressIds.indexOf(pressId) < 0) it.pressIds.push(pressId);
    };
    // Ván thô: CHỈ field vanTho của lượt Ép Ván, lọc ngày ép <= dateISO.
    // Ngày ép: chuẩn hóa ISO; không có ISO hợp lệ → đầu tuần ISO từ week/year;
    // vẫn không xác định được → tính vào (không loại oan).
    const pressFilterDateOf = r => {
      const iso = pressDateISOOf(r && r.date);
      if (iso) return iso;
      const wm = String((r && r.week) || '').match(/(\d+)/);
      const w = wm ? Number(wm[1]) : 0;
      const y = Number(r && r.year) || Number(String((r && r.date) || '').slice(0, 4)) || 0;
      return (y && w) ? isoWeekStartDate(y, w) : '';
    };
    (state.pressRecords || []).forEach(r => {
      if (!r) return;
      const d = pressFilterDateOf(r);
      if (dISO && d && d > dISO) return;
      (Array.isArray(r.vanTho) ? r.vanTho : []).forEach(l => {
        add('vantho', bulligParseOutDims(l && l.vtDim), Number(l && l.vtQty) || 0, 'tấm', r.id);
      });
    });
    // Thành phẩm: tồn LIVE từ Dashboard (ĐVT Tấm, đã bỏ Bullig).
    if (dISO) {
      pressFinishedStockPool(dISO).forEach(it => {
        add('thanhpham', it.dims, Number(it.qty) || 0, 'tấm');
      });
    }
    if (isCat) {
      // Loại/Lỗi QC (chỉ Xẻ thanh dùng) — kind van, ĐVT Tấm, ngày <= dateISO.
      (state.qcFinalRecords || []).forEach(r => {
        if (!r || r.kind !== 'van') return;
        if (!inDate(r.date)) return;
        const reject = Number(r.qtyReject) || 0;
        if (reject <= 0) return;
        const dims = catVanDimensionsOfRef(r);
        if (!(dims[0] > 0 && dims[1] > 0 && dims[2] > 0)) return;
        const sizeKey = dimKeyOf(dims[0], dims[1], dims[2]);
        if (!catVanIsTamVariant(Object.assign({}, r, { sizeKey, sizeDims: dims }))) return;
        add('loai_loi', dims, reject, 'tấm');
        const it = map.get(`loai_loi|${sizeKey}`);
        if (it && r.id) {
          it.qcIds = it.qcIds || [];
          if (it.qcIds.indexOf(r.id) < 0) it.qcIds.push(r.id);
        }
      });
    } else {
      // Đầu ra Xẻ thanh → nguồn thanh cho Bào/Chà (kind xe, ngày <= dateISO).
      (state.xuong2CatVanRecords || []).forEach(r => {
        if (!r || r.kind !== 'xe') return;
        if (!inDate(r.date)) return;
        let dims = Array.isArray(r.outDims) ? r.outDims.map(Number) : [];
        if (!(dims.length === 3 && dims.every(n => n > 0))) dims = bulligParseOutDims(r.outSizeKey || '');
        add('xe_thanh', dims, Number(r.quantity) || 0, 'thanh');
      });
    }
    // ĐÃ DÙNG: trừ theo sổ RIÊNG của nhóm (Cắt-xẻ vs Bào-chà KHÔNG trừ chéo),
    // lọc ngày <= dateISO và bỏ lượt đang sửa (excludeId).
    const usedMap = new Map();
    const recList = isCat ? (state.xuong2CatVanRecords || []) : (state.xuong2BaoVanRecords || []);
    recList.forEach(r => {
      if (!r || r.id === ex) return;
      if (!inDate(r.date)) return;
      const g = r.inGroup || (r.kind === 'xe' ? 'loai_loi' : 'vantho');
      const k = `${g}|${r.inSizeKey || ''}`;
      usedMap.set(k, (usedMap.get(k) || 0) + (Number(r.qtyIn) || 0));
    });
    return [...map.values()].map(it => {
      const used = usedMap.get(it.key) || 0;
      return Object.assign(it, { used, remaining: Math.max(0, it.total - used) });
    }).sort((a, b) => (b.remaining - a.remaining) || (b.total - a.total));
  }
  // Tương thích cũ: các pool export hoạt động trên pool mới.
  function catVanXeRejectPool(excludeId) {
    return x2InputPool('catxe', '', excludeId).filter(it => it.group === 'loai_loi');
  }
  function catVanXePressPool(excludeId) {
    return x2InputPool('catxe', '', excludeId)
      .filter(it => it.group === 'vantho' || it.group === 'thanhpham');
  }
  function catVanXePool(excludeId) {
    return x2InputPool('catxe', '', excludeId);
  }
  // Pool của THẺ CẮT VÁN: Cắt ván + Xẻ thanh dùng chung tồn nền (Ván thô + Thành phẩm);
  // Xẻ thanh có thêm nguồn Loại/Lỗi QC.
  function catVanInputPool(dateISO) {
    const kind = catVanActiveKindOf();
    const ex = state.x2CatVanEditId || '';
    const items = x2InputPool('catxe', dateISO, ex);
    return kind === 'xe' ? items : items.filter(it => it.group !== 'loai_loi');
  }
  // Pool của THẺ BÀO VÁN: sổ baoVanRecords RIÊNG — KHÔNG trừ chéo với Cắt-xẻ;
  // có thêm nguồn thanh đầu ra từ Xẻ thanh (xe_thanh).
  function baoVanInputPool(dateISO) {
    return x2InputPool('baocha', dateISO, state.x2BaoVanEditId || '');
  }

  // Ô ĐẦU VÀO: 2 optgroup (Ván thô / Thành phẩm) — chỉ hiện phần CÒN LẠI > 0;
  // lượt ĐANG SỬA vẫn thấy đúng nguồn của nó (kể cả đã hết).
  function renderX2CatVanSource() {
    const sel = document.getElementById('x2-cv-source');
    if (!sel) return;
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    const items = catVanInputPool(dateVal);
    const kind = catVanActiveKindOf();
    const editing = state.x2CatVanEditId
      ? (state.xuong2CatVanRecords || []).find(r => r.id === state.x2CatVanEditId) : null;
    const editKey = editing
      ? `${editing.inGroup || (editing.kind === 'xe' ? 'loai_loi' : 'vantho')}|${editing.inSizeKey || ''}`
      : '';
    const visible = items.filter(it => it.remaining > 0 || (editKey && it.key === editKey));
    if (!visible.length) {
      sel.innerHTML = kind === 'xe'
        ? '<option value="">— Không còn sản phẩm/biến thể đơn vị Tấm hợp lệ —</option>'
        : '<option value="">— Không còn ván Ép Ván —</option>';
      return;
    }
    const prev = sel.value;
    const grpLabel = x2GroupOptLabel;
    const grp = (g, list) => !list.length ? '' :
      `<optgroup label="${escapeHTML(grpLabel(g))}">${list.map(it =>
        `<option value="${escapeHTML(it.key)}">${escapeHTML(it.sizeKey)} — còn ${fmtThanh(it.remaining)} ${escapeHTML(it.unit || 'tấm')}</option>`).join('')}</optgroup>`;
    sel.innerHTML = kind === 'xe'
      ? (grp('vantho', visible.filter(it => it.group === 'vantho')) +
         grp('thanhpham', visible.filter(it => it.group === 'thanhpham')) +
         grp('loai_loi', visible.filter(it => it.group === 'loai_loi')))
      : (grp('vantho', visible.filter(it => it.group === 'vantho')) +
         grp('thanhpham', visible.filter(it => it.group === 'thanhpham')));
    if (visible.some(it => it.key === prev)) sel.value = prev;
  }
  function catVanSelectedItem() {
    const key = String((document.getElementById('x2-cv-source') || {}).value || '');
    if (!key) return null;
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    return catVanInputPool(dateVal).find(it => it.key === key) || null;
  }
  // ─── NGƯỜI CẮT / NGƯỜI XẺ + GIỜ HC/TC (Bảng bố trí — Xưởng 2) ──
  // Khớp tên vị trí MỀM (bỏ dấu): "Cắt Ván" → cat van · "Xẻ Thanh" → xe thanh.
  function isCatVanPos(name) { return normPosName(name).includes('cat van'); }
  function isXeThanhPos(name) { return normPosName(name).includes('xe thanh'); }
  function hrCatVanAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isCatVanPos); }
  function hrXeThanhAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isXeThanhPos); }
  function hrCatVanSnapshot(dateVal, kind, shiftIdx) {
    const list = kind === 'xe' ? hrXeThanhAssignmentsOf(dateVal) : hrCatVanAssignmentsOf(dateVal);
    return workerSnapOf(hrPositionSnapshot(dateVal, list, shiftIdx));
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT (Cắt = tấm/h · Xẻ = thanh/h) THEO THÁNG ──
  function loadX2CatVanRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_CAT_VAN_RATE);
    state.x2CatVanRates = { cat: {}, xe: {} };
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          state.x2CatVanRates = {
            cat: (obj.cat && typeof obj.cat === 'object') ? obj.cat : {},
            xe: (obj.xe && typeof obj.xe === 'object') ? obj.xe : {}
          };
        }
      } catch (e) {}
    }
  }
  function saveX2CatVanRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_CAT_VAN_RATE, JSON.stringify(state.x2CatVanRates || { cat: {}, xe: {} }));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  function catVanRateOf(dateVal, kind) {
    const grp = ((state.x2CatVanRates || {})[kind === 'xe' ? 'xe' : 'cat']) || {};
    const v = Number(grp[String(dateVal || '').slice(0, 7)]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  function handleX2CatVanRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-cv-rate-month');
    const valEl = document.getElementById('x2-cv-rate-value');
    const kindSel = document.getElementById('x2-cv-rate-kind');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    const kind = (kindSel && kindSel.value === 'xe') ? 'xe' : 'cat';
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast(`Định mức công suất phải là số ${catVanRateUnitOf(kind)} lớn hơn 0!`, 'error'); return; }
    (state.x2CatVanRates = state.x2CatVanRates || { cat: {}, xe: {} })[kind] = state.x2CatVanRates[kind] || {};
    state.x2CatVanRates[kind][month] = v;
    saveX2CatVanRates();
    renderX2CatVanRateBar();
    renderX2CatVanTable();
    showToast(`Đã lưu định mức ${catVanKindLabel(kind)} ${fmtThanh(v)} ${catVanRateUnitOf(kind)} cho tháng ${month.slice(5)}!`, 'success');
  }
  function renderX2CatVanRateBar() {
    const selEl = document.getElementById('x2-cv-rate-month');
    const valInput = document.getElementById('x2-cv-rate-value');
    const kindSel = document.getElementById('x2-cv-rate-kind');
    if (!selEl) return;
    const months = new Set([
      ...Object.keys((state.x2CatVanRates || {}).cat || {}),
      ...Object.keys((state.x2CatVanRates || {}).xe || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    (state.xuong2CatVanRecords || []).forEach(r => { if (r && r.date) months.add(String(r.date).slice(0, 7)); });
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list.map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : (list[0] || '');
    const curKind = (kindSel && kindSel.value === 'xe') ? 'xe' : 'cat';
    const unit = document.getElementById('x2-cv-rate-unit');
    if (unit) unit.textContent = catVanRateUnitOf(curKind);
    if (valInput) {
      const v = Number(((state.x2CatVanRates || {})[curKind] || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-cv-rate-chips');
    if (chips) {
      const keys = Object.keys((state.x2CatVanRates || {}).cat || {}).filter(k => Number(state.x2CatVanRates.cat[k]) > 0)
        .map(k => ({ kind: 'cat', k })).concat(
        Object.keys((state.x2CatVanRates || {}).xe || {}).filter(k => Number(state.x2CatVanRates.xe[k]) > 0)
          .map(k => ({ kind: 'xe', k })));
      keys.sort((a, b) => b.k.localeCompare(a.k));
      chips.innerHTML = keys.map(x => `<button type="button" class="x2-rate-chip" data-x2-cv-rate="${escapeHTML(x.k)}" data-x2-cv-rate-kind="${x.kind}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">${catVanKindLabel(x.kind)} T${Number(x.k.slice(5))} = ${fmtThanh(state.x2CatVanRates[x.kind][x.k])} ${catVanRateUnitOf(x.kind)}</button>`).join('');
    }
    initLucide();
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT CẮT VÁN ─────────────────────
  function catVanDisplay(r) {
    const kind = r.kind === 'xe' ? 'xe' : 'cat';
    const inDims = Array.isArray(r.inDims) ? r.inDims.map(Number) : [];
    const inSizeKey = String(r.inSizeKey ||
      (inDims.length === 3 ? dimKeyOf(inDims[0], inDims[1], inDims[2]) : ''));
    const outDims = Array.isArray(r.outDims) ? r.outDims.map(Number) : [];
    const outSizeKey = String(r.outSizeKey ||
      (outDims.length === 3 && outDims[0] > 0 ? dimKeyOf(outDims[0], outDims[1], outDims[2]) : ''));
    const qtyIn = Number(r.qtyIn) || 0;        // tấm ván ĐEM ĐI (cắt/xẻ)
    const quantity = Number(r.quantity) || 0;  // cat = tấm cắt · xe = THANH RA
    const unitVol = (r.unitVol != null) ? Number(r.unitVol)
      : (kind === 'xe' && outDims[0] > 0 ? unitVolOf(outDims[0], outDims[1], outDims[2])
        : (inDims[0] > 0 ? unitVolOf(inDims[0], inDims[1], inDims[2]) : 0));
    const volume = Math.round((kind === 'xe' ? quantity : qtyIn) * unitVol * 10000) / 10000;
    // Người làm + giờ: SỐNG từ Bảng bố trí theo ngày; mất bố trí → snapshot lượt
    const live = kind === 'xe' ? hrXeThanhAssignmentsOf(r.date || '') : hrCatVanAssignmentsOf(r.date || '');
    const workerRows = live.length
      ? live.map(a => ({ name: a.name, time: posTimeStr(a) }))
      : String(r.worker || '').split(',').map(s => s.trim()).filter(Boolean)
          .map((name, i) => ({ name, time: String(r.workTime || '').split(',').map(s => s.trim())[i] || '' }));
    let workHours = 0, workHoursHC = null, workHoursTC = null;
    if (live.length) {
      const sp = sumPosHoursSplit(live, r.date || '');
      workHours = sp.hc + sp.tc; workHoursHC = sp.hc; workHoursTC = sp.tc;
    } else if (Number.isFinite(Number(r.workHoursHC)) || Number.isFinite(Number(r.workHoursTC))) {
      workHoursHC = Number(r.workHoursHC) || 0;
      workHoursTC = Number(r.workHoursTC) || 0;
      workHours = workHoursHC + workHoursTC;
      if (!workHours && Number(r.workHours) > 0) workHours = Number(r.workHours);
    } else {
      workHours = snapshotCutHours(r.workTime);
    }
    const span = Number(r.span) === 2 ? 2 : 1;
    return {
      id: r.id, kind, kindLabel: catVanKindLabel(kind),
      date: r.date || '', week: r.week || '',
      span, periodKey: r.periodKey || '',
      periodLabel: catVanPeriodLabel(r.date, span),
      group: r.inGroup || 'vantho',
      groupLabel: r.inGroup === 'loai_loi'
        ? 'Loại/Lỗi — Kiểm sau sản xuất (QC)'
        : (CAT_VAN_GROUPS[r.inGroup || 'vantho'] || r.inGroup || ''),
      inSizeKey, inDims, outSizeKey, outDims,
      qtyIn, quantity, unitVol, volume,
      pressIds: Array.isArray(r.pressIds) ? r.pressIds : [],
      workerRows, workHours, workHoursHC, workHoursTC
    };
  }
  // ─── Ô TỰ TÍNH ───────────────────────────────────────────────
  function renderX2CatVanCalc() {
    const box = document.getElementById('x2-cv-calc');
    if (!box) return;
    const kind = catVanActiveKindOf();
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    const span = catVanSpanOf();
    const item = catVanSelectedItem();
    const qtyIn = Math.floor(Number((document.getElementById('x2-cv-qty') || {}).value) || 0);
    const outDims = bulligParseOutDims(String((document.getElementById('x2-cv-out') || {}).value || ''));
    const outQty = Math.floor(Number((document.getElementById('x2-cv-out-qty') || {}).value) || 0);
    const inVol = item && item.dims[0] > 0 ? unitVolOf(item.dims[0], item.dims[1], item.dims[2]) : 0;
    box.innerHTML = `
      <span class="x2-ong-calc-item" title="Tồn nguồn Tấm SAU khi đã trừ phần đã cắt/xẻ hoặc đã xẻ lô loại/lỗi"><span class="x2-ong-calc-label">Tồn đầu vào:</span><strong>${item ? `${fmtThanh(item.remaining)} / ${fmtThanh(item.total)} tấm` : '—'}</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="${kind === 'xe' ? 'Số sản phẩm đơn vị Tấm đem xẻ' : 'Số tấm ván đem cắt'}"><span class="x2-ong-calc-label">${kind === 'xe' ? 'Sản phẩm Tấm vào:' : 'Ván vào:'}</span><strong>${fmtThanh(qtyIn)} tấm</strong></span>
      <span class="x2-ong-calc-item" title="Thể tích đầu vào (m³) = số tấm × thể tích 1 tấm"><span class="x2-ong-calc-label">Thể tích:</span><strong>${(qtyIn * inVol).toFixed(4)} m³</strong></span>
      ${kind === 'xe'
        ? `<span class="x2-ong-calc-item x2-ong-calc-after" title="Số thanh THÀNH PHẨM sau khi xẻ (nhập tay)"><span class="x2-ong-calc-label">Thanh ra:</span><strong>${fmtThanh(outQty)} thanh${outDims[0] > 0 ? ` · ${escapeHTML(dimKeyOf(outDims[0], outDims[1], outDims[2]))}` : ''}</strong></span>`
        : `<span class="x2-ong-calc-item x2-ong-calc-after" title="Cắt ván: số tấm cắt = số tấm ván vào"><span class="x2-ong-calc-label">Cắt được:</span><strong>${fmtThanh(qtyIn)} tấm</strong></span>`}`;
  }

  // ─── THANH TỒN (form Cắt/Xẻ) — nguồn lũy kế / QC Loại/Lỗi ─────
  function renderX2CatVanStockBar() {
    const bar = document.getElementById('x2-cv-stock-bar');
    if (!bar) return;
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    const items = catVanInputPool(dateVal);
    const vt = items.filter(it => it.group === 'vantho');
    const fp = items.filter(it => it.group === 'thanhpham');
    const rem = list => list.reduce((s, it) => s + it.remaining, 0);
    const tot = list => list.reduce((s, it) => s + it.total, 0);
    const kind = catVanActiveKindOf();
    if (kind === 'xe') {
      const rejectItems = items.filter(it => it.group === 'loai_loi');
      bar.innerHTML = `
        <span class="x2-stock-title x2-xe-stock-title" title="Tồn Ván thô Ép Ván (lọc theo ngày ép <= ngày đang chọn)"><i data-lucide="layers"></i> Ván thô Ép Ván: <strong>${fmtThanh(rem(vt))} tấm</strong></span>
        <span class="x2-stock-title x2-xe-stock-title" title="Tồn Thành phẩm Ép Ván LIVE từ Dashboard (ĐVT Tấm, bỏ Bullig)"><i data-lucide="package"></i> Thành phẩm Ép Ván: <strong>${fmtThanh(rem(fp))} tấm</strong></span>
        <span class="x2-stock-title x2-xe-stock-title" title="Tồn Loại/Lỗi QC ghi nhận cho sản phẩm đơn vị Tấm"><i data-lucide="alert-circle"></i> Loại/Lỗi QC: <strong>${fmtThanh(rem(rejectItems))} tấm</strong></span>`;
      initLucide();
      return;
    }
    bar.innerHTML = `
      <span class="x2-stock-title" title="Tồn ván THÔ Ép Ván — ĐÃ trừ phần đã cắt/xẻ"><i data-lucide="layers"></i> Ván thô Ép Ván: <strong>${fmtThanh(rem(vt))} tấm</strong> <small>(${fmtThanh(tot(vt))} tấm ép)</small></span>
      <span class="x2-stock-title" title="Tồn THÀNH PHẨM Ép Ván LIVE từ Dashboard — ĐÃ trừ phần đã cắt/xẻ"><i data-lucide="package"></i> Thành phẩm Ép Ván: <strong>${fmtThanh(rem(fp))} tấm</strong> <small>(${fmtThanh(tot(fp))} tấm)</small></span>`;
    initLucide();
  }

  // ─── ẨN/HIỆN FORM theo CÔNG ĐOẠN NHỎ ───────────────────────
  // Xẻ thanh thêm 2 ô: Kích thước Đầu ra + SL thanh ra
  function syncX2CatVanKindRows() {
    const kind = catVanActiveKindOf();
    const xe = kind === 'xe';
    const set = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; };
    set('x2-cv-out-group', xe);
    set('x2-cv-out-qty-group', xe);
    return kind;
  }
  // ─── NÚT KỲ "1 TUẦN / 2 TUẦN" ───────────────────────────────
  function syncX2CatVanSpanDom() {
    const v = catVanSpanOf();
    document.querySelectorAll('[data-x2-cv-span]').forEach(b => {
      const on = Number(b.getAttribute('data-x2-cv-span')) === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const lab = document.getElementById('x2-cv-period-label');
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    if (lab) lab.textContent = catVanPeriodLabel(dateVal, v);
  }
  // Đổi kỳ TỒN của form (silent = khi nạp lượt đang sửa — không toast)
  function setX2CatVanSpan(span, silent) {
    const v = Number(span) === 2 ? 2 : 1;
    const changed = catVanSpanOf() !== v;
    state.x2CatVanSpan = v;
    saveX2CatVanSpan();
    syncX2CatVanSpanDom();
    if (silent) return;
    renderX2CatVanSource();   // nguồn lũy kế/QC Loại/Lỗi — giữ lựa chọn nếu vẫn còn hàng
    renderX2CatVanStockBar();
    renderX2CatVanCalc();
    if (changed) {
      showToast('Nguồn Cắt dùng tồn ván Ép Ván lũy kế; Xẻ dùng sản phẩm đơn vị Tấm ở Ép Ván hoặc Loại/Lỗi QC.', 'info');
    }
  }

  // ─── THỐNG KÊ NHANH ──────────────────────────────────────────
  function renderX2CatVanStats() {
    const box = document.getElementById('x2-cv-stats');
    if (!box) return;
    const disp = (state.xuong2CatVanRecords || []).map(catVanDisplay);
    const cat = disp.filter(d => d.kind === 'cat');
    const xe = disp.filter(d => d.kind === 'xe');
    const cutTam = cat.reduce((s, d) => s + d.qtyIn, 0);
    const xeTam = xe.reduce((s, d) => s + d.qtyIn, 0);
    const thanh = xe.reduce((s, d) => s + d.quantity, 0);
    const vol = disp.reduce((s, d) => s + (Number(d.volume) || 0), 0);
    box.innerHTML = `
      <div class="material-stat"><span class="material-stat-value">${cat.length}</span><span class="material-stat-label">Lượt Cắt ván</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(cutTam)}</span><span class="material-stat-label">Tấm đã cắt</span></div>
      <div class="material-stat"><span class="material-stat-value">${xe.length}</span><span class="material-stat-label">Lượt Xẻ thanh</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(xeTam)}</span><span class="material-stat-label">Tấm đã xẻ</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtThanh(thanh)}</span><span class="material-stat-label">Thanh xẻ ra</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtM3(vol)}</span><span class="material-stat-label">Thể tích ván vào (m³)</span></div>`;
  }
  // ─── LƯU FORM (THÊM / SỬA) ───────────────────────────────────
  function handleXuong2CatVanSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const kind = syncX2CatVanKindRows();
    const dateVal = (document.getElementById('x2-cv-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày không được để trống!', 'error'); return; }
    const item = catVanSelectedItem();
    if (!item) {
      showToast(kind === 'xe'
        ? 'Hãy chọn sản phẩm/biến thể ĐVT Tấm từ Ép Ván hoặc Loại/Lỗi QC!'
        : 'Hãy chọn ĐẦU VÀO là ván ở Ép Ván lũy kế!', 'error');
      return;
    }
    if (kind === 'cat' && item.group === 'loai_loi') {
      showToast('Loại/Lỗi QC chỉ dùng cho Xẻ thanh — hãy chọn Ván thô hoặc Thành phẩm!', 'error');
      return;
    }
    // pool đã LOẠI trừ phần của lượt đang sửa → remaining = phần được phép ghi
    const remaining = item.remaining;
    const qtyIn = Math.floor(Number((document.getElementById('x2-cv-qty') || {}).value) || 0);
    if (qtyIn <= 0) { showToast('Số lượng ván vào phải lớn hơn 0!', 'error'); return; }
    if (qtyIn > remaining) {
      const unitTxt = item.unit === 'thanh' ? 'thanh' : 'tấm';
      showToast(`Cảnh báo: vượt tồn ${item.groupLabel || 'nguồn'} (còn ${fmtThanh(remaining)} ${unitTxt}) — vẫn lưu!`, 'warning');
    }
    const span = 1;
    const periodKey = '';
    const shiftIdx = x2ShiftValueOf('x2-cv-shift');
    const snap = hrCatVanSnapshot(dateVal, kind, shiftIdx);
    const payload = {
      kind, date: dateVal, week: materialWeekLabel(dateVal),
      span, periodKey,
      inGroup: item.group, inSizeKey: item.sizeKey, inDims: item.dims,
      qtyIn, pressIds: item.pressIds || [],
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
      shiftIdx: shiftIdx == null ? undefined : shiftIdx
    };
    if (kind === 'cat') {
      payload.quantity = qtyIn;   // số TẤM cắt = số tấm ván vào
      payload.outSizeKey = ''; payload.outDims = [];
      payload.unitVol = item.dims[0] > 0 ? unitVolOf(item.dims[0], item.dims[1], item.dims[2]) : 0;
    } else {
      const outV = String((document.getElementById('x2-cv-out') || {}).value || '').trim();
      const outDims = bulligParseOutDims(outV);
      if (!(outDims[0] > 0 && outDims[1] > 0 && outDims[2] > 0)) {
        showToast('Nhập KÍCH THƯỚC ĐẦU RA (Dài×Rộng×Dày mm), VD 1200x18x15!', 'error'); return;
      }
      const outQty = Math.floor(Number((document.getElementById('x2-cv-out-qty') || {}).value) || 0);
      if (outQty <= 0) { showToast('Số lượng THANH RA phải lớn hơn 0!', 'error'); return; }
      payload.quantity = outQty;
      payload.outSizeKey = dimKeyOf(outDims[0], outDims[1], outDims[2]);
      payload.outDims = outDims;
      payload.unitVol = unitVolOf(outDims[0], outDims[1], outDims[2]);
    }
    if (state.x2CatVanEditId) {
      const rec = (state.xuong2CatVanRecords || []).find(r2 => r2.id === state.x2CatVanEditId);
      if (!rec) { showToast('Không tìm thấy lượt Cắt Ván cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2CatVan();
      showToast(`Đã cập nhật lượt ${catVanKindLabel(kind)}!`, 'success');
      resetXuong2CatVanForm();
    } else {
      payload.id = `x2cv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      payload.createdAt = new Date().toISOString();
      state.xuong2CatVanRecords = [...(state.xuong2CatVanRecords || []), payload];
      saveXuong2CatVan();
      showToast(`Đã ghi lượt ${catVanKindLabel(kind)} (Cắt Ván)!`, 'success');
      keepCatVanFormAfterSave();
    }
    renderX2CatVanCard();
  }

  // Sau khi LƯU GHI MỚI: giữ ngày + công đoạn + kỳ để nhập tiếp; XOÁ số lượng
  function keepCatVanFormAfterSave() {
    state.x2CatVanEditId = null;
    ['x2-cv-qty', 'x2-cv-out', 'x2-cv-out-qty'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    renderX2CatVanSource();
    renderX2CatVanStockBar();
    renderX2CatVanCalc();
    syncX2CatVanEditBanner();
  }

  function resetXuong2CatVanForm() {
    state.x2CatVanEditId = null;
    ['x2-cv-qty', 'x2-cv-out', 'x2-cv-out-qty'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const d = document.getElementById('x2-cv-date');
    if (d) d.value = '';
    const kind = document.getElementById('x2-cv-kind');
    if (kind) kind.value = 'cat';
    syncX2ShiftField('x2-cv-shift', 'Xưởng 2', '', isCatVanPos);
    const commonKind = document.getElementById('x2-xl-kind');
    if (commonKind) commonKind.value = 'cat';
    moveX2XuLyLoiKind('cat');
    renderX2CatVanCard();
  }
  // ─── SỬA / XÓA LƯỢT CẮT VÁN ─────────────────────────────────
  function editXuong2CatVan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2CatVanRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x2CatVanEditId = id;
    const d = document.getElementById('x2-cv-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-cv-shift', 'Xưởng 2', rec.date || '', rec.kind === 'xe' ? isXeThanhPos : isCatVanPos);
    const sh = document.getElementById('x2-cv-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
    // Nạp lại KỲ đã lưu của lượt (TRƯỚC — để nguồn dựng đúng kỳ rồi mới chọn)
    setX2CatVanSpan(Number(rec.span) === 2 ? 2 : 1, true);
    const kindEl = document.getElementById('x2-cv-kind');
    if (kindEl) kindEl.value = rec.kind === 'xe' ? 'xe' : 'cat';
    const commonKind = document.getElementById('x2-xl-kind');
    if (commonKind) commonKind.value = rec.kind === 'xe' ? 'xe' : 'cat';
    moveX2XuLyLoiKind(rec.kind === 'xe' ? 'xe' : 'cat');
    renderX2CatVanSource();
    const src = document.getElementById('x2-cv-source');
    if (src) src.value = `${rec.inGroup || (rec.kind === 'xe' ? 'loai_loi' : 'vantho')}|${rec.inSizeKey || ''}`;
    const q = document.getElementById('x2-cv-qty');
    if (q) q.value = Number(rec.qtyIn) || 0;
    const o = document.getElementById('x2-cv-out');
    if (o) { const od = rec.outDims || []; o.value = (od[0] > 0) ? `${od[0]}x${od[1]}x${od[2]}` : ''; }
    const oq = document.getElementById('x2-cv-out-qty');
    if (oq) oq.value = rec.kind === 'xe' ? (Number(rec.quantity) || 0) : '';
    syncX2CatVanKindRows();
    renderX2CatVanStockBar();
    renderX2CatVanCalc();
    syncX2CatVanEditBanner();
  }

  function deleteXuong2CatVan(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2CatVanRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = catVanDisplay(rec);
    const desc = d.kind === 'xe'
      ? `${fmtThanh(d.qtyIn)} tấm → ${fmtThanh(d.quantity)} thanh ${d.outSizeKey || ''}`
      : `${fmtThanh(d.quantity)} tấm ${d.inSizeKey || ''}`;
    if (!confirm(`Xóa lượt ${catVanKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)} (${desc})?`)) return;
    trackDeleted('xuong2CatVanRecords', id);
    state.xuong2CatVanRecords = (state.xuong2CatVanRecords || []).filter(r => r.id !== id);
    if (state.x2CatVanEditId === id) state.x2CatVanEditId = null;
    saveXuong2CatVan();
    renderX2CatVanCard();
    showToast('Đã xóa lượt Cắt Ván!', 'success');
  }

  // Banner cam "đang sửa" của form Cắt Ván
  function syncX2CatVanEditBanner() {
    const banner = document.getElementById('x2-cv-edit-banner');
    const text = document.getElementById('x2-cv-edit-text');
    if (!banner || !text) return;
    if (state.x2CatVanEditId) {
      const rec = (state.xuong2CatVanRecords || []).find(r => r.id === state.x2CatVanEditId);
      text.textContent = rec
        ? `Đang sửa lượt ${catVanKindLabel(rec.kind)} ngày ${formatDateDDMMYY(rec.date)}.`
        : 'Đang sửa lượt Cắt Ván.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ Cắt Ván
  function toggleX2CatVanTable() {
    const wrap = document.getElementById('x2-cv-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }
  // ─── TÍNH CÔNG SUẤT + HIỆU SUẤT 1 CÔNG ĐOẠN NHỎ TRONG NGÀY ──
  function catVanCapOf(disp, kind) {
    const rows = disp.filter(d => d.kind === kind);
    const qty = kind === 'xe'
      ? rows.reduce((s, d) => s + d.quantity, 0)
      : rows.reduce((s, d) => s + d.qtyIn, 0);
    const hours = rows.reduce((s, d) => s + (d.workHours || 0), 0);
    const date = disp.length ? disp[0].date : '';
    // Giờ SỰ CỐ CHO PHÉP (khóa chung 'catvan') → công suất = SL ÷ giờ hiệu dụng
    const hoursEff = stageEffHours('catvan', date, hours);
    const incH = stageIncidentOf('catvan', date);
    const cap = hoursEff > 0 ? (qty / hoursEff) : null;
    const rate = catVanRateOf(date, kind);
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    return { qty, hours, hoursEff, incH, cap, rate, eff, unit: catVanUnitOf(kind), rateUnit: catVanRateUnitOf(kind) };
  }
  function catVanEffHtml(info, kind) {
    const eff = info.eff;
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
    const label = catVanKindLabel(kind);
    const effTip = eff == null
      ? `Chưa đủ dữ liệu (thiếu giờ ${label.toLowerCase()} / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức ${label} cho tháng này)`
      : `Hiệu suất = Công suất thực tế (${fmtThanh(info.cap)} ${info.rateUnit} = ${fmtThanh(info.qty)} ${info.unit} ÷ ${fmtRatio(info.hoursEff)} giờ${info.incH > 0 ? ` [đã trừ ${fmtGio(info.incH)}h sự cố]` : ''}) ÷ Định mức ${label} (${fmtThanh(info.rate)} ${info.rateUnit})`;
    return `<span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">H.suất ${label}: <strong>${effTxt}</strong></span>`;
  }

  // 1 DÒNG NHÁNH VÙNG 1: CẮT VÁN
  function catVanCatRowHtml(d) {
    return `
      <tr class="x2-day-row" data-x2-cv-row="${escapeHTML(d.id)}">
        <td>${escapeHTML(d.groupLabel || '—')}<span class="x2-nan-chip" style="margin-left:6px;">${escapeHTML(d.inSizeKey || '—')}</span><div class="x2-row-note">Kỳ ${escapeHTML(d.periodLabel)} · ${d.pressIds.length || 0} lượt ép</div></td>
        <td class="text-right"><strong style="color:#be123c;">${fmtThanh(d.qtyIn)}</strong> <small style="color:var(--text-muted);">tấm</small></td>
        <td class="text-right"><strong style="color:#0f766e;">${d.volume.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small></td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-cv-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-cv-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }
  // 1 DÒNG NHÁNH VÙNG 2: XẺ THANH
  function catVanXeRowHtml(d) {
    return `
      <tr class="x2-day-row" data-x2-cv-row="${escapeHTML(d.id)}">
        <td>${escapeHTML(d.groupLabel || '—')}<span class="x2-nan-chip" style="margin-left:6px;">${escapeHTML(d.inSizeKey || '—')}</span><div class="x2-row-note">Kỳ ${escapeHTML(d.periodLabel)}</div></td>
        <td><span class="x2-nan-chip">${escapeHTML(d.outSizeKey || '—')}</span></td>
        <td class="text-right"><strong>${fmtThanh(d.qtyIn)}</strong> <small style="color:var(--text-muted);">tấm</small></td>
        <td class="text-right"><strong style="color:#be123c;">${fmtThanh(d.quantity)}</strong> <small style="color:var(--text-muted);">thanh</small></td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-cv-edit="${escapeHTML(d.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-cv-delete="${escapeHTML(d.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }
  // 1 THẺ NGÀY — chia 2 VÙNG công đoạn nhỏ (Cắt ván + Xẻ thanh)
  function catVanDayCardHtml(date, rows) {
    const disp = rows.map(catVanDisplay);
    const catDisp = disp.filter(d => d.kind === 'cat');
    const xeDisp = disp.filter(d => d.kind === 'xe');
    const liveCat = hrCatVanAssignmentsOf(date);
    const liveXe = hrXeThanhAssignmentsOf(date);
    const workerBlock = x2DayWorkerBlock;
    const spCat = liveCat.length ? sumPosHoursSplit(liveCat, date) : null;
    const spXe = liveXe.length ? sumPosHoursSplit(liveXe, date) : null;
    const hoursTxt = x2HoursHcTcHtml;
    const hoursTip = 'Thời gian = tổng giờ công phân vị trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)';
    const catCap = catVanCapOf(disp, 'cat');
    const xeCap = catVanCapOf(disp, 'xe');
    const catRows = catDisp.map(catVanCatRowHtml).join('');
    const xeRows = xeDisp.map(catVanXeRowHtml).join('');
    const catTam = catDisp.reduce((s, d) => s + d.qtyIn, 0);
    const xeTam = xeDisp.reduce((s, d) => s + d.qtyIn, 0);
    const thanhRa = xeDisp.reduce((s, d) => s + d.quantity, 0);
    const catFoot = catDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="2">Tổng ngày: <strong>${fmtThanh(catTam)}</strong> tấm ván đã cắt</td><td colspan="2" class="text-right">Thể tích: <strong>${catDisp.reduce((s, d) => s + (Number(d.volume) || 0), 0).toFixed(4)}</strong> m³</td></tr></tfoot>`
      : '';
    const xeFoot = xeDisp.length
      ? `<tfoot><tr class="x2-bl-day-total"><td colspan="5">Tổng ngày: ván vào <strong>${fmtThanh(xeTam)}</strong> tấm · xẻ ra <strong>${fmtThanh(thanhRa)}</strong> thanh</td></tr></tfoot>`
      : '';
    const emptyZone = (msg) => `<tr class="x2-day-row"><td colspan="5" style="color:var(--text-muted); font-style:italic; text-align:center; padding:8px;">${msg}</td></tr>`;
    const periodChip = disp.length
      ? `<span class="x2-day-period" title="Kỳ tồn của các lượt trong ngày"><i data-lucide="calendar-range"></i> ${escapeHTML(disp[0].periodLabel)}</span>` : '';
    return `
      <div class="x2-day-card">
        <div class="x2-day-head">
          <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
          ${workerBlock(liveCat, catDisp.length ? catDisp[0].workerRows : [], 'Cắt Ván')}
          ${workerBlock(liveXe, xeDisp.length ? xeDisp[0].workerRows : [], 'Xẻ Thanh')}
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ cắt: ${hoursTxt(spCat)}</span>
          <span class="x2-day-hours" title="${escapeHTML(hoursTip)}">Giờ xẻ: ${hoursTxt(spXe)}</span>
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất Cắt ván = tổng tấm ván cắt ÷ tổng giờ cắt">CS Cắt: <strong>${catCap.cap != null ? `${fmtThanh(catCap.cap)} tấm/h` : '—'}</strong></span>
          ${catVanEffHtml(catCap, 'cat')}
          <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất Xẻ thanh = tổng THANH xẻ ra ÷ tổng giờ xẻ">CS Xẻ: <strong>${xeCap.cap != null ? `${fmtThanh(xeCap.cap)} thanh/h` : '—'}</strong></span>
          ${catVanEffHtml(xeCap, 'xe')}
          ${periodChip}
          ${stageIncidentInputHtml('catvan', date)}
        </div>
        ${x2ShiftBlockMulti(date, [
          { label: 'Cắt ván', groups: shiftGroupsFor(date, isCatVanPos), qty: catTam, unit: 'tấm/h', rate: catVanRateOf(date, 'cat'), incHours: catCap.incH },
          { label: 'Xẻ thanh', groups: shiftGroupsFor(date, isXeThanhPos), qty: thanhRa, unit: 'thanh/h', rate: catVanRateOf(date, 'xe'), incHours: xeCap.incH }
        ], 0)}
        <!-- VÙNG 1: CẮT VÁN -->
        <div class="x2-bl-zone-head x2-bl-zone-gc"><i data-lucide="crop"></i> Cắt ván — đầu vào từ Ép Ván (ván thô / thành phẩm)</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Đầu Vào (nhóm · kích thước)</th>
              <th class="text-right">SL cắt (tấm)</th>
              <th class="text-right">Thể tích</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${catRows || emptyZone('Chưa có lượt Cắt ván nào trong ngày.')}</tbody>
          ${catFoot}
        </table>
        <!-- VÙNG 2: XẺ THANH -->
        <div class="x2-bl-zone-head x2-bl-zone-ct"><i data-lucide="scissors"></i> Xẻ thanh — sản phẩm đơn vị Tấm → kích thước thanh</div>
        <table class="data-table x2-day-table">
          <thead>
            <tr>
              <th>Đầu Vào (nhóm · kích thước)</th>
              <th>Đầu Ra (k.thước thanh)</th>
              <th class="text-right">Ván vào (tấm)</th>
              <th class="text-right">Thanh ra</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>${xeRows || emptyZone('Chưa có lượt Xẻ thanh nào trong ngày.')}</tbody>
          ${xeFoot}
        </table>
      </div>`;
  }
  // ─── BẢNG LỊCH SỬ — NHÓM THEO NGÀY, THẺ NGÀY CHIA 2 VÙNG ───
  function renderX2CatVanTable() {
    const box = document.getElementById('x2-cv-day-cards');
    if (!box) return;
    const list = x2SortByDateDesc(state.xuong2CatVanRecords);
    const countEl = document.getElementById('x2-cv-table-count');
    const totalTam = list.reduce((s, r) => s + (Number(r.qtyIn) || 0), 0);
    if (countEl) countEl.textContent = list.length ? `${list.length} lượt Cắt Ván · ${fmtThanh(totalTam)} tấm ván` : '';
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="crop"></i>
          <div>Chưa có lượt Cắt Ván nào.<br>Chọn <strong>Công đoạn</strong> (Cắt ván / Xẻ thanh) ở form trên rồi bấm <strong>Lưu Lượt Cắt Ván</strong>.</div>
        </div>`;
      initLucide();
      return;
    }
    const groups = x2GroupByDate(list);
    let html = '';
    for (const [date, rows] of groups) html += catVanDayCardHtml(date, rows);
    box.innerHTML = html;
    initLucide();
  }

  // ─── RENDER THẺ CẮT VÁN ──────────────────────────────────────
  function renderX2CatVanCard() {
    const dt = document.getElementById('x2-cv-date');
    if (dt && !dt.value) dt.value = new Date().toISOString().slice(0, 10);
    // Gợi ý kích thước ĐẦU RA (Xẻ thanh) từ lịch sử đã nhập
    const dl = document.getElementById('x2-cv-out-list');
    if (dl) {
      const seen = [];
      (state.xuong2CatVanRecords || []).forEach(r => {
        if (r && r.kind === 'xe' && r.outSizeKey && seen.indexOf(r.outSizeKey) < 0) seen.push(r.outSizeKey);
      });
      dl.innerHTML = seen.map(k => `<option value="${escapeHTML(String(k).replace(/×/g, 'x'))}"></option>`).join('');
    }
    syncX2CatVanSpanDom();
    renderX2CatVanSource();
    renderX2CatVanStockBar();
    renderX2CatVanRateBar();
    renderX2CatVanStats();
    renderX2CatVanTable();
    syncX2CatVanKindRows();
    renderX2CatVanCalc();
    syncX2CatVanEditBanner();
    updateXuong2CardCounts();
  }

  // ─── NẠP / LƯU DỮ LIỆU CẮT VÁN ──────────────────────────────
  function loadXuong2CatVan() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_CAT_VAN);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2CatVanRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2CatVanRecords = []; }
    } else {
      state.xuong2CatVanRecords = [];
    }
  }
  function saveXuong2CatVan() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_CAT_VAN, JSON.stringify(state.xuong2CatVanRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2CatVanRecords']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ═══════════════════════════════════════════════════════════
  // CHỨC NĂNG: BÓ THANH TÓP — Xử lý lỗi / tạo nhiều lô 1 lần
  // ═══════════════════════════════════════════════════════════
  // Lấy nguồn theo kích thước TRƯỚC BÀO, bó thành nhiều thẻ lô ở Kho.
  // Người làm + giờ làm LẤY SỐNG từ vị trí "Bó thanh" trong Bảng bố trí Nhân Sự.

export {
  catVanKindLabel,
  CAT_VAN_GROUPS,
  x2GroupOptLabel,
  catVanDimensionsOfRef,
  catVanVariantUnitOf,
  catVanActiveKindOf,
  catVanIsTamVariant,
  loadX2CatVanSpan,
  catVanPeriodOf,
  catVanPeriodKeyOf,
  catVanPeriodLabel,
  x2InputPool,
  catVanXeRejectPool,
  catVanXePressPool,
  catVanXePool,
  catVanInputPool,
  baoVanInputPool,
  renderX2CatVanSource,
  isCatVanPos,
  isXeThanhPos,
  loadX2CatVanRates,
  catVanRateOf,
  handleX2CatVanRateSave,
  renderX2CatVanRateBar,
  catVanDisplay,
  renderX2CatVanCalc,
  renderX2CatVanStockBar,
  syncX2CatVanKindRows,
  syncX2CatVanSpanDom,
  setX2CatVanSpan,
  renderX2CatVanStats,
  handleXuong2CatVanSubmit,
  resetXuong2CatVanForm,
  editXuong2CatVan,
  deleteXuong2CatVan,
  toggleX2CatVanTable,
  renderX2CatVanTable,
  renderX2CatVanCard,
  loadXuong2CatVan,
};