// js/xuong2/bao-tinh.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { rateNanUse } from '../planning.js';
import { STORAGE_KEY_XUONG2_BAO_TINH, STORAGE_KEY_X2_BAO_TINH_RATE, STORAGE_KEY_X2_BAO_THANH_OUT_SIZES, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, getISOWeekString, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf, khoApprovedScrapNotes } from '../utils.js';
import { storageModule, todayISO, fmtRatio, normPosName, hrAssignmentsAt, posTimeStr, sumPosHoursSplit, snapshotCutHours, hrPositionSnapshot, syncX2ShiftField, x2ShiftValueOf, x2ShiftBlockOf, workerSnapOf, x2LiveWorkerInfo, x2GroupByDate, x2SortByDateDesc } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { fmtThanh, unitVolOf, dimKeyOf, comboLabel } from './bao-tho.js';
import { bulligNorm } from './bullig.js';
import { khoNoteOf, khoNoteInputPool, khoNoteSizeTooltip, khoNoteAllocate } from './kho.js';

  const BAO_TINH_KINDS = [
    { id: 'tinh',      label: 'Bào tinh' },
    { id: 'ha_cap',    label: 'Bào tinh hạ cấp' },
    { id: 'bao_thanh', label: 'Bào thanh' }
  ];
  // Cỡ ĐẦU RA mặc định của "Bào thanh" (Dài×Rộng×Dày mm) — 4 cỡ hay dùng
  const BAO_THANH_OUT_DEFAULT = ['640x14x12', '640x12x10', '1200x10x10', '1200x10x8'];
  // NGƯỠNG THỂ TÍCH 1 THANH (m³): dưới ngưỡng = THANH BÁN THÀNH PHẨM của Ép Ván
  // (ván thô 1220×2440×9 = 0,0268 m³ · 1200×600×9 = 0,00648 m³ ⇒ bị loại;
  //  thanh BTP 1200×18×15 = 0,000324 m³ · 1200×38×16 = 0,00073 m³ ⇒ được nhận)
  const BAO_THANH_PIECE_MAX_VOL = 0.0015;

  // ─── CỠ ĐẦU RA KHAI BÁO THÊM (localStorage + file + mây) ──────
  function loadX2BaoThanhOutSizes() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BAO_THANH_OUT_SIZES);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.x2BaoThanhOutSizes = Array.isArray(arr) ? arr.filter(v => String(v || '').trim()) : [];
      } catch (e) { state.x2BaoThanhOutSizes = []; }
    } else {
      state.x2BaoThanhOutSizes = [];
    }
  }
  function saveX2BaoThanhOutSizes() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BAO_THANH_OUT_SIZES, JSON.stringify(state.x2BaoThanhOutSizes || []));
    } catch (err) { /* bộ nhớ đầy — bỏ qua, vẫn còn trên state */ }
    logDataChange(['x2BaoThanhOutSizes']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  // Danh sách cỡ đầu ra đang dùng = 4 cỡ MẶC ĐỊNH + cỡ khai báo THÊM (bỏ trùng)
  function baoThanhOutList() {
    const defaultKeys = new Set();
    BAO_THANH_OUT_DEFAULT.forEach(raw => {
      const dims = baoThanhParseDims(raw);
      if (dims) defaultKeys.add(dimKeyOf(dims[0], dims[1], dims[2]));
    });
    const out = [];
    const seen = new Set();
    BAO_THANH_OUT_DEFAULT.concat(Array.isArray(state.x2BaoThanhOutSizes) ? state.x2BaoThanhOutSizes : [])
      .forEach(raw => {
        const dims = baoThanhParseDims(raw);
        if (!dims) return;
        const key = dimKeyOf(dims[0], dims[1], dims[2]);
        if (seen.has(key)) return;
        seen.add(key);
        out.push({ sizeKey: key, dims, isDefault: defaultKeys.has(key) });
      });
    return out;
  }

  function baoTinhKindLabel(id) {
    const k = BAO_TINH_KINDS.find(x => x.id === id);
    return k ? k.label : (id || '—');
  }
  // Vị trí BÀO TINH (chứa "bào tinh") — cũng nhận "Bào thanh" (cùng thẻ này)
  function isBaoTinhPos(name) {
    const n = normPosName(name);
    return n.includes('bao tinh') || n.includes('bao thanh');
  }
  function hrBaoTinhAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBaoTinhPos); }
  // Snapshot của lượt BÀO TINH (người bào + thời gian + giờ HC/TC)
  function hrBaoTinhSnapshot(dateVal, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, hrBaoTinhAssignmentsOf(dateVal), shiftIdx));
  }

  // ─── NGUỒN "LÔ ĐANG Ở KHO" (thanh đã qua Sấy 2) ────────────────
  function baoTinhLotList() {
    return [...(state.batches || [])]
      .filter(b => b && b.stage === 'kho')
      .sort((a, b) => {
        if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }
  function baoTinhLotOf(id) {
    return (state.batches || []).find(b => b && b.id === id) || null;
  }
  // Số thanh ĐÃ bào tinh của 1 lô = Σ số thanh lấy từ lô đó ở các lượt loại 'tinh'.
  // Lượt mới lưu `sources: [{ batchId, qty }]` (chọn được NHIỀU thẻ cùng lúc);
  // bản cũ chỉ có batchId → dùng inQty (= đạt + lỗi).
  function baoTinhLotUsedOf(batchId, excludeId) {
    const id = String(batchId || '');
    if (!id) return 0;
    return (state.xuong2BaoTinhRecords || []).reduce((s, r) => {
      if (!r || r.kind !== 'tinh' || r.id === excludeId) return s;
      if (Array.isArray(r.sources) && r.sources.length) {
        return s + r.sources.reduce((a, src) => a + ((src && String(src.batchId) === id) ? (Number(src.qty) || 0) : 0), 0);
      }
      return s + (String(r.batchId || '') === id ? baoTinhQtyInOf(r) : 0);
    }, 0);
  }

  // Số thanh CÒN LẠI của lô (chưa bào tinh)
  function baoTinhLotRemainingOf(b) {
    if (!b) return 0;
    return Math.max(0, (Number(b.quantity) || 0) - baoTinhLotUsedOf(b.id));
  }

  // ─── TỒN THANH LỖI THEO CỠ ────────────────────────────────────
  // Tổng lỗi = Σ lỗi của MỌI lượt bào tinh ghi ra cỡ đó (loại 'bao_thanh' đọc
  // LIVE từ tab QC). Số "đã dùng" = Σ của các lượt HẠ CẤP + Σ của các lượt
  // BÀO THANH lấy nguồn "thanh lỗi" (inSource 'defect') + phiếu kho đã duyệt.
  // VD: bào 500 thanh ra 480 đạt + 20 lỗi (cỡ 1240×16×6) → lỗi cỡ đó = 20;
  // hạ cấp dùng 15 → còn 5.
  // THAM SỐ TÙY CHỌN (mặc định = hành vi cũ, không truyền là như trước):
  // • `excludeId` — bỏ qua lượt đang SỬA khi tính phần đã dùng (trả lại phần của nó).
  // • `totalKinds` — mảng LOẠI bào được tính vào TỔNG (VD ['bao_thanh'] = chỉ đếm
  //   LỖI ĐẦU RA của Bào thanh → dùng cho ô chọn đầu vào của chính Bào thanh;
  //   không truyền = đếm tất cả tinh / ha_cap / bao_thanh).
  function baoTinhDefectStock(excludeId, totalKinds) {
    const recs = state.xuong2BaoTinhRecords || [];
    const kinds = Array.isArray(totalKinds) && totalKinds.length ? totalKinds : null;
    const map = new Map();
    recs.forEach(r => {
      if (kinds && kinds.indexOf(String(r.kind || '')) < 0) return;   // không tính loại này vào TỔNG
      const dims = Array.isArray(r.outDims) ? r.outDims.map(Number) : [0, 0, 0];
      const sizeKey = String(r.outSizeKey || dimKeyOf(dims[0], dims[1], dims[2]));
      if (!sizeKey) return;
      const cur = map.get(sizeKey) || { sizeKey, dims, total: 0, used: 0 };
      // 'bao_thanh' → LỖI đọc LIVE từ tab QC (qtyErr lưu là 0); loại khác đọc số đã lưu
      cur.total += baoTinhQtyErrOf(r);
      map.set(sizeKey, cur);
    });
    recs.forEach(r => {
      if (excludeId && r.id === excludeId) return;   // lượt đang SỬA → không trừ phần của nó
      let usedKey = '', usedQty = 0;
      if (r.kind === 'ha_cap') {
        // Lượt HẠ CẤP lấy thanh lỗi của cỡ đó (thanh vào = số lấy ra)
        usedKey = String(r.defectKey || '');
        usedQty = baoTinhQtyInOf(r);
      } else if (r.kind === 'bao_thanh' && String(r.inSource || '') === 'defect') {
        // Lượt BÀO THANH lấy lại thanh lỗi (nguồn 'defect') — trừ vào CỠ ĐẦU VÀO
        usedKey = String(r.inSizeKey || '');
        usedQty = Number(r.inQty) || 0;
      } else return;
      const cur = map.get(usedKey);
      if (cur) cur.used += usedQty;
    });
    // PHIẾU KHO ĐÃ DUYỆT (tiêu hủy / tái chế thanh lỗi Bào Tinh) — trừ phần đã xử lý
    khoApprovedScrapNotes('baotinh_loi').forEach(n => {
      const cur = map.get(String(n.sizeKey || ''));
      if (cur) cur.used += Number(n.qty) || 0;
    });
    return [...map.values()]
      .map(x => ({ ...x, remaining: Math.max(0, x.total - x.used) }))
      .sort((a, b) => b.remaining - a.remaining);
  }
  function baoTinhDefectStockOf(sizeKey) {
    const key = String(sizeKey || '');
    return baoTinhDefectStock().find(x => x.sizeKey === key) || null;
  }

  // ─── NGUỒN ĐẦU VÀO CỦA "BÀO THANH" (2 NHÓM: thanh BTP Ép Ván + thanh lỗi của chính Bào thanh) ──
  // ① THANH BTP ÉP VÁN — NHẬN DIỆN BẰNG THỂ TÍCH 1 THANH < BAO_THANH_PIECE_MAX_VOL
  //   (0,0015 m³): đọc khối "Ván Thô Tạo Ra" của lượt ép (`pressRecord.vanTho[].vtDim`)
  //   — ván thô 1220×2440×9 = 0,0268 m³ · 1200×600×9 = 0,00648 m³ ⇒ LOẠI;
  //   thanh BTP 1200×18×15 = 0,000324 m³ ⇒ nhận. LOẠI nhóm sản phẩm BULLIG (Định mức
  //   nanUse / tên sản phẩm). KHÔNG đọc `fpDim` (đã tính ra từ vanTho → đọc cả 2 nhân đôi).
  // ② THANH LỖI CỦA BÀO THANH — xem baoThanhDefectPool() (dưới đây).
  // ⚠ KHÔNG LỌC THEO CẶP TUẦN cho cả 2 nhóm (đã bỏ — hàng có thể tồn lâu hơn 1 cặp tuần).
  // Số thanh của 1 cỡ ĐÃ DÙNG = Σ inQty của các lượt Bào thanh cùng inSizeKey (trừ lượt
  // đang sửa) — với nguồn 'defect' phần này nằm ở baoTinhDefectStock(excludeId, ['bao_thanh']).
  function baoThanhQtyInUsedOf(sizeKey, excludeId) {
    const key = String(sizeKey || '');
    if (!key) return 0;
    return (state.xuong2BaoTinhRecords || []).reduce((s, r) => {
      if (!r || r.kind !== 'bao_thanh' || r.id === excludeId) return s;
      if (String(r.inSizeKey || '') !== key) return s;
      return s + (Number(r.inQty) || 0);
    }, 0);
  }
  // Lượt ép thuộc NHÓM SẢN PHẨM BULLIG? → KHÔNG lấy làm nguồn đầu vào Bào thanh
  function baoThanhIsBulligPress(r) {
    if (!r) return false;
    const rate = (state.materialRates || []).find(x => x && String(x.id) === String(r.productId));
    if (rate) return rateNanUse(rate) === 'Bullig';
    return /bullig/i.test(String(r.productName || ''));
  }
  // Tồn thanh BÁN THÀNH PHẨM (Ép Ván) theo cỡ — LOẠI nhóm Bullig, KHÔNG lọc theo tuần
  function baoThanhPressPool() {
    const ex = state.x2BaoTinhEditId || '';
    const map = new Map();
    (state.pressRecords || []).forEach(r => {
      if (baoThanhIsBulligPress(r)) return;                       // nhóm Bullig → bỏ
      (Array.isArray(r && r.vanTho) ? r.vanTho : []).forEach(l => {
        const dims = baoThanhParseDims(l && l.vtDim);
        if (!dims) return;
        if (unitVolOf(dims[0], dims[1], dims[2]) >= BAO_THANH_PIECE_MAX_VOL) return; // ván thô → bỏ
        const key = dimKeyOf(dims[0], dims[1], dims[2]);
        const cur = map.get(key) || { sizeKey: key, dims, total: 0, lots: 0 };
        cur.total += Number(l.vtQty) || 0;
        cur.lots += 1;
        map.set(key, cur);
      });
    });
    return [...map.values()].map(x => {
      const used = baoThanhQtyInUsedOf(x.sizeKey, ex);
      return { sizeKey: x.sizeKey, dims: x.dims, total: x.total, lots: x.lots, used, remaining: Math.max(0, x.total - used) };
    }).sort((a, b) => b.remaining - a.remaining || b.total - a.total);
  }
  // ─── TỒN THANH LỖI ĐẦU RA CỦA CHÍNH CÁC LƯỢT "BÀO THANH" ──────
  // Tồn lỗi theo cỡ nhưng CHỈ đếm lỗi của các lượt Bào thanh (totalKinds = ['bao_thanh'])
  // — KHÔNG lấy lỗi của Bào tinh / Bào tinh hạ cấp. Số lỗi đọc LIVE từ tab QC
  // ("Kiểm thanh": LỖI = đã kiểm − đạt). Đã dùng = lượt HẠ CẤP cùng cỡ +
  // lượt Bào thanh bào lại nguồn 'defect' cùng cỡ + phiếu kho đã duyệt (sổ dùng chung).
  // KHÔNG lọc theo tuần. id tiền tố 'd:<cỡ>'.
  function baoThanhDefectPool() {
    const ex = state.x2BaoTinhEditId || '';
    return baoTinhDefectStock(ex, ['bao_thanh'])
      .filter(x => Number(x.total) > 0)
      .map(x => ({
        id: 'd:' + x.sizeKey, inSource: 'defect', sizeKey: x.sizeKey, dims: x.dims,
        total: x.total, used: x.used, remaining: x.remaining,
        code: '', location: 'Thanh lỗi Bào thanh', cls: 'Thanh lỗi',
        useFor: '', materialType: '', supplier: '', days: null, isLot: false
      }));
  }
  // DANH SÁCH THẺ nguồn đầu vào của "Bào thanh" = ① thanh BTP Ép Ván (id 'p:<cỡ>')
  //            + ② thanh LỖI do chính Bào thanh tạo ra (id 'd:<cỡ>')
  function baoTinhInputPool() {
    return baoThanhPressPool().map(x => ({
      id: 'p:' + x.sizeKey, inSource: 'press', sizeKey: x.sizeKey, dims: x.dims,
      total: x.total, used: x.used, remaining: x.remaining,
      code: '', location: 'Ép Ván (Ván thô tạo ra)', cls: 'Thanh BTP',
      useFor: '', materialType: '', supplier: '', days: null, isLot: false
    })).concat(baoThanhDefectPool());
  }
  // Cỡ ĐẦU RA hợp lệ với 1 kích thước ĐẦU VÀO: Rộng_vào × Dày_vào > Rộng_ra × Dày_ra
  function baoThanhOutCandidates(inDims) {
    const list = baoThanhOutList();
    if (!inDims || !(Number(inDims[1]) > 0 && Number(inDims[2]) > 0)) return list;
    const side = Number(inDims[1]) * Number(inDims[2]);
    return list.filter(o => side > (o.dims[1] * o.dims[2]));
  }
  // Cỡ đầu ra `sizeKey` có hợp lệ với đầu vào `inDims` không (dùng khi LƯU)
  function baoTinhBaoThanhOutCandidatesOk(inDims, sizeKey) {
    const key = String(sizeKey || '');
    return !!key && baoThanhOutCandidates(inDims).some(o => o.sizeKey === key);
  }
  // Thêm 1 cỡ ĐẦU RA mới (nút "Thêm" trong dropdown Đầu Ra) — lưu state + mây/file
  function addBaoThanhOutSize() {
    if (!requireEditPermission()) return;
    const raw = (typeof prompt === 'function')
      ? prompt('Nhập kích thước ĐẦU RA mới (Dài × Rộng × Dày, mm) — VD: 640x16x10')
      : '';
    const dims = baoThanhParseDims(raw);
    if (!dims) { showToast('Kích thước không hợp lệ — nhập dạng Dài×Rộng×Dày (mm), VD 640x16x10!', 'error'); return; }
    const key = dimKeyOf(dims[0], dims[1], dims[2]);
    if (baoThanhOutList().some(o => o.sizeKey === key)) {
      setBaoThanhOut(key);
      showToast(`Cỡ ${key} đã có trong danh sách — đã chọn luôn.`, 'info');
      return;
    }
    state.x2BaoThanhOutSizes = (Array.isArray(state.x2BaoThanhOutSizes) ? state.x2BaoThanhOutSizes : []).concat([key]);
    saveX2BaoThanhOutSizes();
    setBaoThanhOut(key);
    showToast(`Đã thêm cỡ đầu ra ${key}!`, 'success');
  }

  // ─── SỐ THANH ĐƯA VÀO của 1 lượt ──────────────────────────────
  // 'bao_thanh' = số thanh ĐEM BÀO (lưu `inQty` — kết quả lấy từ QC); các loại
  // khác = thanh đạt + thanh lỗi.
  function baoTinhQtyInOf(rec) {
    if (rec && rec.kind === 'bao_thanh') return Number(rec.inQty) || 0;
    // Nguồn phiếu xuất: số RÚT = Đạt + Lỗi + Tóp + Khác (Tóp/Khác là 0 với lượt cũ)
    if (rec && rec.kind === 'tinh' && (Number(rec.qtyTop) || Number(rec.qtyOther))) {
      return (Number(rec.qtyOk) || 0) + (Number(rec.qtyErr) || 0) +
        (Number(rec.qtyTop) || 0) + (Number(rec.qtyOther) || 0);
    }
    return (Number(rec && rec.qtyOk) || 0) + (Number(rec && rec.qtyErr) || 0);
  }

  // ─── ĐỌC KÍCH THƯỚC TỪ CHUỖI ──────────────────────────────────
  // Nhận '1200x18x15' · '1200 × 18 × 15' · '1200*18*15' · '1200,18,15' →
  // [dài, rộng, dày]; GIỮ ĐÚNG THỨ TỰ (không sắp xếp lại như parseDimList).
  function baoThanhParseDims(text) {
    const parts = String(text || '').split(/[x×*,;\s]+/).map(s => Number(String(s).trim()));
    if (parts.length < 3) return null;
    const d = parts[0], r = parts[1], t = parts[2];
    if (![d, r, t].every(v => Number.isFinite(v) && v > 0)) return null;
    return [d, r, t];
  }

  // ─── LINK SỐ LƯỢNG ĐẠT TỪ TAB QC ("Kiểm thanh") ────────────────
  // Bản ghi QC "Kiểm thanh" lưu `sizeKey` = cỡ thanh được kiểm → lượt Bào thanh
  // đọc lại Σ (Đạt + Ngoại lệ) của các lượt kiểm CÙNG CỠ.
  // PHÂN BỔ FIFO theo NGÀY: lượt bào CŨ hơn nhận trước, mỗi lượt không nhận quá
  // `inQty` của mình ⇒ tổng các lượt luôn bằng đúng số QC (KHÔNG cộng trùng khi
  // 2 lượt cùng xuất ra 1 cỡ). Lượt QC chưa có cỡ (dữ liệu cũ) bị bỏ qua.
  // Trả Map: id lượt bào thanh → { checked, ok }
  function getBaoTinhQcAlloc() {
    const alloc = new Map();
    const lots = (state.xuong2BaoTinhRecords || [])
      .filter(r => r && r.kind === 'bao_thanh' && String(r.outSizeKey || '').trim() && (Number(r.inQty) || 0) > 0)
      .sort((a, b) => {
        if ((a.date || '') !== (b.date || '')) return (a.date || '').localeCompare(b.date || '');
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });
    const lotsBySize = new Map();
    lots.forEach(r => {
      const k = String(r.outSizeKey).trim();
      if (!lotsBySize.has(k)) lotsBySize.set(k, []);
      lotsBySize.get(k).push(r.id);
    });
    if (!lotsBySize.size) return alloc;
    const qcs = (state.qcFinalRecords || [])
      .filter(r => r && r.kind === 'thanh' && String(r.sizeKey || '').trim() && (Number(r.inputQty) || 0) > 0)
      .map(r => ({
        sizeKey: String(r.sizeKey).trim(),
        date: String(r.date || ''),
        checked: Number(r.inputQty) || 0,
        ok: (Number(r.qtyOk) || 0) + (Number(r.qtyExcept) || 0)
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const room = new Map();   // id lượt → số thanh còn nhận được
    lots.forEach(r => room.set(r.id, Number(r.inQty) || 0));
    const cursor = new Map(); // sizeKey → chỉ số lượt kế tiếp
    qcs.forEach(q => {
      const ids = lotsBySize.get(q.sizeKey);
      if (!ids || !ids.length) return;
      const ratio = q.checked > 0 ? q.ok / q.checked : 0;
      let left = q.checked;
      let i = cursor.get(q.sizeKey) || 0;
      while (left > 0 && i < ids.length) {
        const id = ids[i];
        const free = room.get(id) || 0;
        if (free <= 0) { i += 1; continue; }
        const take = Math.min(free, left);
        const cur = alloc.get(id) || { checked: 0, ok: 0 };
        cur.checked += take;
        cur.ok += Math.round(take * ratio * 100) / 100;
        alloc.set(id, cur);
        room.set(id, free - take);
        left -= take;
        if (take >= free) i += 1;
      }
      cursor.set(q.sizeKey, i);
    });
    return alloc;
  }
  // Số thanh ĐÃ KIỂM của 1 lượt (đọc LIVE — 'bao_thanh' lấy từ QC)
  function baoTinhCheckedOf(r) {
    if (!r || r.kind !== 'bao_thanh') return baoTinhQtyInOf(r);
    const a = getBaoTinhQcAlloc().get(r.id);
    return a ? a.checked : 0;
  }
  // Số thanh ĐẠT của 1 lượt (đọc LIVE — 'bao_thanh' = Σ Đạt + Ngoại lệ của QC)
  function baoTinhQtyOkOf(r) {
    if (!r) return 0;
    if (r.kind !== 'bao_thanh') return Number(r.qtyOk) || 0;
    const a = getBaoTinhQcAlloc().get(r.id);
    return a ? a.ok : 0;
  }
  // Số thanh LỖI của 1 lượt (đọc LIVE — 'bao_thanh' = đã kiểm − đạt)
  function baoTinhQtyErrOf(r) {
    if (!r) return 0;
    if (r.kind !== 'bao_thanh') return Number(r.qtyErr) || 0;
    return Math.max(0, baoTinhCheckedOf(r) - baoTinhQtyOkOf(r));
  }
  // Số thanh CHỜ KIỂM của lượt bào thanh = vào − đã kiểm
  function baoTinhPendingOf(r) {
    if (!r || r.kind !== 'bao_thanh') return 0;
    return Math.max(0, (Number(r.inQty) || 0) - baoTinhCheckedOf(r));
  }
  // Tồn CHỜ KIỂM / ĐÃ KIỂM / ĐẠT của 1 CỠ ĐẦU RA (gộp mọi lượt cùng cỡ)
  function baoThanhOutSizeQcStats(sizeKey) {
    const key = String(sizeKey || '');
    const stats = { total: 0, checked: 0, ok: 0, pending: 0 };
    if (!key) return stats;
    const alloc = getBaoTinhQcAlloc();
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'bao_thanh' || String(r.outSizeKey || '') !== key) return;
      stats.total += Number(r.inQty) || 0;
      const a = alloc.get(r.id);
      stats.checked += a ? a.checked : 0;
      stats.ok += a ? a.ok : 0;
    });
    stats.pending = Math.max(0, stats.total - stats.checked);
    return stats;
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT BÀO TINH (thanh/giờ) THEO TỪNG THÁNG ──
  function loadX2BaoTinhRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BAO_TINH_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2BaoTinhRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2BaoTinhRates = {}; }
    } else {
      state.x2BaoTinhRates = {};
    }
    // MIGRATE dữ liệu CŨ (object 3 trường) về 1 SỐ thuần — gộp định mức 3 cột → 1 chỉ số
    let changed = false;
    const dictRates = state.x2BaoTinhRates || {};
    Object.keys(dictRates).forEach(k => {
      const norm = baoTinhRateNorm(dictRates[k]);
      if (norm !== dictRates[k]) { dictRates[k] = norm; changed = true; }
    });
    if (changed) {
      try { localStorage.setItem(STORAGE_KEY_X2_BAO_TINH_RATE, JSON.stringify(dictRates)); } catch (e) { /* giữ nguyên bản cũ */ }
    }
  }

  function saveX2BaoTinhRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BAO_TINH_RATE, JSON.stringify(state.x2BaoTinhRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ─── ĐỊNH MỨC 1 CHỈ SỐ: "Bào tinh" (thanh/giờ) THEO TỪNG THÁNG ──
  // state.x2BaoTinhRates[tháng] = <SỐ thuần> — GỘP cả 3 nhánh (tinh · hạ cấp ·
  // Bào thanh) về 1 chỉ số: giờ người làm KHÔNG tách theo nhánh nên tách 3 định mức
  // sẽ khiến mọi nhánh chia chung 1 mẫu số giờ → hiệu suất sai từng nhánh.
  // Dữ liệu CŨ { tinh, ha_cap, bao_thanh } → baoTinhRateNorm() gộp về 1 số
  // (ưu tiên tinh; tinh = 0 thì lấy số lớn nhất) — migrate lúc loadX2BaoTinhRates.
  function baoTinhRateNorm(raw) {
    if (raw == null) return 0;
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const t = Number(raw.tinh) || 0;
      if (t > 0) return t;
      return Math.max(Number(raw.ha_cap) || 0, Number(raw.bao_thanh) || 0);
    }
    return Number(raw) || 0;
  }
  function baoTinhRateLabel() { return 'Bào tinh'; }   // chỉ còn 1 chỉ số chung
  // Đọc 1 tháng → SỐ định mức chung (thanh/giờ); bản cũ là object → đã gộp
  function baoTinhRateEntryOf(monthKey) {
    return baoTinhRateNorm((state.x2BaoTinhRates || {})[String(monthKey || '')]);
  }
  // Định mức BÀO TINH tại tháng chứa dateVal (thanh/giờ) — null nếu chưa đặt.
  // (Tham số kind BỎ QUA — định mức đã gộp 1 chỉ số chung cho cả 3 nhánh.)
  function baoTinhRateOf(dateVal) {
    const v = baoTinhRateEntryOf(String(dateVal || '').slice(0, 7));
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  // Danh sách tháng hiện trong popup ĐỊNH MỨC (mới nhất lên đầu)
  function baoTinhRateMonthsList() {
    const months = new Set(Object.keys(state.x2BaoTinhRates || {}));
    (state.xuong2BaoTinhRecords || []).forEach(r => months.add(String(r.date || '').slice(0, 7)));
    months.add(new Date().toISOString().slice(0, 7));
    return [...months].filter(m => /^\d{4}-\d{2}$/.test(m)).sort((a, b) => b.localeCompare(a));
  }
  function openX2BaoTinhRateModal() {
    if (!requireRatePermission()) return; // CHỈ admin mở bảng định mức
    const m = document.getElementById('modal-x2-btinh-rate');
    if (!m) return;
    renderX2BaoTinhRateModal();
    m.classList.add('show');
    initLucide();
  }
  function closeX2BaoTinhRateModal() {
    const m = document.getElementById('modal-x2-btinh-rate');
    if (m) m.classList.remove('show');
    const inM = document.getElementById('x2-btinh-rate-new-month');
    if (inM) inM.value = '';
  }

  // Bảng popup: THÁNG | Bào tinh (thanh/h — CHUNG cả 3 nhánh) | Lưu · Xóa
  function renderX2BaoTinhRateModal() {
    const tbody = document.getElementById('x2-btinh-rate-rows');
    if (!tbody) return;
    const rows = baoTinhRateMonthsList();
    tbody.innerHTML = rows.length ? rows.map(m => {
      const v = baoTinhRateEntryOf(m);
      const custom = v > 0;
      return `<tr${custom ? '' : ' class="qcf-rate-row-default"'}>
        <td><strong>Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</strong></td>
        <td class="qcf-rate-cell"><input type="number" min="0" step="any" inputmode="decimal" class="qcf-rate-input" id="x2-btinh-rate-${m}" value="${v > 0 ? v : ''}" placeholder="—" title="Định mức BÀO TINH CHUNG của tháng (thanh/giờ) — dùng cho CẢ Bào tinh · Hạ cấp · Bào thanh; trống = chưa đặt"></td>
        <td class="text-right">
          <button type="button" class="btn btn-outline btn-icon btn-sm" data-x2-btinh-rate-save="${escapeHTML(m)}" data-admin-only title="Lưu định mức tháng này"><i data-lucide="save"></i></button>
          <button type="button" class="btn btn-outline btn-icon btn-sm" style="color:var(--danger);" data-x2-btinh-rate-reset="${escapeHTML(m)}" data-admin-only title="Xóa định mức tháng này"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="3"><em style="color:var(--text-muted);">Chưa có tháng nào — dùng ô "Thêm tháng" bên dưới.</em></td></tr>';
    initLucide();
  }
  // Lưu 1 HÀNG (1 tháng): 1 ô thanh/giờ (CHUNG cả 3 nhánh) — trống = chưa đặt
  function handleX2BaoTinhRateRowSave(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Tháng không hợp lệ!', 'error'); return; }
    const raw = String((document.getElementById(`x2-btinh-rate-${m}`) || {}).value || '').trim().replace(',', '.');
    let v = 0;
    if (raw !== '') {
      const n = Number(raw);
      if (!(Number.isFinite(n) && n > 0)) {
        showToast('Định mức phải là số lớn hơn 0 (hoặc để trống = chưa đặt)!', 'error');
        return;
      }
      v = n;
    }
    (state.x2BaoTinhRates = state.x2BaoTinhRates || {})[m] = v;
    saveX2BaoTinhRates();
    renderX2BaoTinhRateModal();
    renderX2BaoTinhTable();   // chip Hiệu suất CHUNG trên thẻ ngày tự cập nhật
    showToast(`Đã lưu định mức Bào tinh ${v > 0 ? `${fmtThanh(v)} thanh/h` : '(chưa đặt)'} cho tháng ${Number(m.slice(5))}/${m.slice(0, 4)}!`, 'success');
  }
  function handleX2BaoTinhRateRowReset(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    delete (state.x2BaoTinhRates || {})[m];
    saveX2BaoTinhRates();
    renderX2BaoTinhRateModal();
    renderX2BaoTinhTable();
    showToast(`Đã xóa định mức tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`, 'info');
  }
  function handleX2BaoTinhRateAddMonth() {
    if (!requireRatePermission()) return;
    const inM = document.getElementById('x2-btinh-rate-new-month');
    const m = String((inM && inM.value) || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Chọn tháng cần thêm!', 'error'); return; }
    (state.x2BaoTinhRates = state.x2BaoTinhRates || {})[m] =
      baoTinhRateMonthsList().includes(m) ? baoTinhRateEntryOf(m) : 0;
    saveX2BaoTinhRates();
    renderX2BaoTinhRateModal();
    if (inM) inM.value = '';
  }

  // ─── NẠP / LƯU DỮ LIỆU BÀO TINH ──────────────────────────────
  function loadXuong2BaoTinh() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BAO_TINH);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BaoTinhRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BaoTinhRecords = []; }
    } else {
      state.xuong2BaoTinhRecords = [];
    }
  }

  function saveXuong2BaoTinh() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BAO_TINH, JSON.stringify(state.xuong2BaoTinhRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BaoTinhRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT BÀO TINH ────────────────────
  // Link SỐNG tới lô ở Kho (nguồn) và tới Bảng bố trí Nhân Sự theo ngày.
  function baoTinhDisplay(r) {
    const lot = r.kind === 'tinh' ? baoTinhLotOf(r.batchId) : null;
    const outDims = Array.isArray(r.outDims) ? r.outDims.map(Number) : [0, 0, 0];
    const outSizeKey = r.outSizeKey || dimKeyOf(outDims[0], outDims[1], outDims[2]);
    const unitVol = (r.unitVol != null) ? Number(r.unitVol) : unitVolOf(outDims[0], outDims[1], outDims[2]);
    const qtyOk = baoTinhQtyOkOf(r);        // 'bao_thanh' → LIVE từ tab QC ("Kiểm thanh")
    const qtyErr = baoTinhQtyErrOf(r);
    const qtyIn = baoTinhQtyInOf(r);
    const checked = baoTinhCheckedOf(r);     // số thanh ĐÃ KIỂM (bao_thanh)
    const pending = baoTinhPendingOf(r);     // số thanh CHỜ KIỂM (bao_thanh)
    // Người bào + giờ bào: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot
    const live = hrBaoTinhAssignmentsOf(r.date || '');
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r);
    // Công suất thực tế (thanh/h) = tổng số thanh đưa vào ÷ tổng giờ bào
    const cap = workHours > 0 ? qtyIn / workHours : null;
    return {
      date: r.date || '',
      kind: r.kind || 'tinh',
      kindLabel: baoTinhKindLabel(r.kind),
      // Nguồn
      batchCode: lot ? (lot.code || '') : (r.batchCode || ''),
      batchLocation: lot ? (lot.location || '') : (r.batchLocation || ''),
      batchDims: (r.kind === 'bao_thanh')
        ? (Array.isArray(r.inDims) ? r.inDims.map(Number) : [])
        : (lot
          ? [Number(lot.length) || 0, Number(lot.width) || 0, Number(lot.thickness) || 0]
          : (Array.isArray(r.batchDims) ? r.batchDims.map(Number) : [])),
      batchQty: lot ? (Number(lot.quantity) || 0) : (Number(r.batchQty) || 0),
      batchRemaining: lot ? baoTinhLotRemainingOf(lot) : null,
      inDims: Array.isArray(r.inDims) && r.inDims.length === 3 ? r.inDims.map(Number) : [],
      inQty: Number(r.inQty) || 0,
      inSource: String(r.inSource || ''),
      defectKey: r.defectKey || '',
      defectDims: Array.isArray(r.defectDims) && r.defectDims.length === 3 ? r.defectDims.map(Number) : [],
      outDims, outSizeKey, unitVol,
      qtyOk, qtyErr, qtyIn, checked, pending,
      // TÓP / KHÁC — chỉ nguồn phiếu xuất (cột mới ở bảng tổng hợp + thẻ ngày)
      qtyTop: Number(r.qtyTop) || 0,
      qtyOther: Number(r.qtyOther) || 0,
      otherNote: String(r.otherNote || ''),
      volumeOk: Math.round(qtyOk * unitVol * 10000) / 10000,
      cap,
      workerRows,
      workHours, workHoursHC, workHoursTC
    };
  }
  // Chuỗi mô tả NGUỒN của 1 lượt (dùng ở thẻ ngày + hộp xác nhận xóa)
  function baoTinhSourceText(r, d) {
    if (!d) d = baoTinhDisplay(r);
    if (d.kind === 'tinh') {
      // ── NGUỒN PHIẾU XUẤT KHO (mới): in ngày phiếu + kích thước trong phiếu ──
      const uses = Array.isArray(r.noteUses) ? r.noteUses.filter(u => u && u.noteId) : [];
      if (uses.length) {
        const noteIds = [...new Set(uses.map(u => String(u.noteId)))];
        const notes = noteIds.map(id => khoNoteOf(id)).filter(Boolean);
        const noteTxt = notes.map(n => formatDateDDMMYY(n.date)).join(', ');
        const sizes = [...new Set(uses.map(u => String(u.sizeKey || '')))].filter(Boolean);
        const locs = [...new Set((Array.isArray(r.sources) ? r.sources : []).map(s => String(s.location || '')))].filter(Boolean);
        return `Phiếu xuất${notes.length > 1 ? 's' : ''} Bào Tinh ${noteTxt}`
          + (sizes.length ? ` · ${sizes.join(', ')}` : '')
          + (locs.length ? ` · ${locs.join(', ')}` : '');
      }
      const srcs = Array.isArray(r.sources) && r.sources.length ? r.sources : null;
      const dims = d.batchDims.length === 3 ? d.batchDims.map(Number).join(' × ') : '';
      if (srcs && srcs.length > 1) {
        const locs = [...new Set(srcs.map(s => String(s.location || '—')))].join(', ');
        return `${srcs.length} lô ở Kho · ${locs}`;
      }
      return `Lô ở Kho ${d.batchCode || '—'} · ${d.batchLocation || '—'}${dims ? ` · ${dims} mm` : ''}`;
    }
    if (d.kind === 'ha_cap') {
      const dims = d.defectDims.length === 3 ? d.defectDims.map(Number).join(' × ') : (d.defectKey || '—');
      return `Thanh lỗi của Bào Tinh · cỡ ${dims}`;
    }
    const dims = d.inDims.length === 3 ? d.inDims.map(Number).join(' × ') : '';
    const srcLbl = d.inSource === 'press'
      ? 'Thanh BTP Ép Ván'
      : (d.inSource === 'defect' ? 'Thanh lỗi Bào thanh' : 'Tự nhập');
    const pend = d.pending > 0 ? ` · chờ QC ${fmtThanh(d.pending)} thanh` : '';
    return `${srcLbl}${dims ? ` · ${dims} mm` : ''}${d.inQty ? ` · ${fmtThanh(d.inQty)} thanh` : ''}${pend}`;
  }

  // ─── FORM GHI NHẬN LƯỢT BÀO TINH ─────────────────────────────
  // "Chọn thanh" đổi theo Loại bào: lô ở Kho · cỡ thanh lỗi · tự nhập.
  function baoTinhRecOf(id) {
    return (state.xuong2BaoTinhRecords || []).find(r => r && r.id === id) || null;
  }
  function baoTinhKindOf() {
    return String((document.getElementById('x2-btinh-kind') || {}).value || 'tinh');
  }
  // KÍCH THƯỚC SAU BÀO + SL thanh ĐẠT nhập THEO TỪNG DÒNG (key = sizeKey — loại
  // 'tinh' / 'ha_cap'; riêng 'bao_thanh' đọc LIVE từ tab QC, xem getBaoTinhQcAlloc)
  const btinhOutDraft = new Map();       // key → { d, r, t }
  function baoTinhOutDrafts() { return btinhOutDraft; }
  // KÍCH THƯỚC SAU BÀO của 1 dòng (theo key) → [d, r, t]
  // Nguồn phiếu xuất nhập THÔ 1 dòng ("1250x20x5") → ưu tiên btinhOutRaw;
  // nhánh HẠ CẤP vẫn nhập 3 ô riêng (btinhOutDraft { d, r, t }).
  function baoTinhOutDimsOf(key) {
    const k = String(key);
    const raw = String(btinhOutRaw.get(k) || '').trim();
    if (raw) {
      const p = raw.split(/[x×*,;\s]+/).map(s => Number(String(s).trim())).filter(v => Number.isFinite(v) && v > 0);
      if (p.length >= 3) return [p[0], p[1], p[2]];
      if (p.length) return [p[0], p[1] || 0, p[2] || 0];
      return [0, 0, 0];
    }
    const o = btinhOutDraft.get(k) || {};
    return [Number(o.d) || 0, Number(o.r) || 0, Number(o.t) || 0];
  }
  // ─── CHỌN THANH: nút mở DANH SÁCH THẺ — bấm 1 thẻ = CHỌN, bấm lần nữa = BỎ CHỌN ──
  // (không dùng ô vuông tích; thẻ 2 DÒNG CHUẨN như phần chọn thanh thô của thẻ Bullig:
  //  dòng 1 = mã lô · vị trí · k.thước · loại · số thanh (còn) — dòng 2 = chip Dùng cho
  //  + badge đếm ngày S1/S2/K + luồng NL + NCC; kèm Ô TÌM NHANH lọc bỏ dấu)
  let btinhPicked = [];                 // id các phiếu / thẻ đang chọn
  const btinhOkDraft = new Map();       // sizeKey → SL thanh ĐẠT đã nhập (giữ khi vẽ lại)
  // Bản nháp RIÊNG cho nguồn PHIẾU XUẤT (kind 'tinh'): Lỗi · Tóp · Loại hẳn
  const btinhErrDraft = new Map();
  const btinhTopDraft = new Map();
  const btinhOtherDraft = new Map();
  const btinhOtherNoteDraft = new Map();  // sizeKey → ghi chú "Khác"
  const btinhOutRaw = new Map();          // sizeKey → KT sau bào NHẬP 1 DÒNG (VD "1250x20x5")
  function baoTinhPickedIds() { return btinhPicked.slice(); }
  function baoTinhOkDrafts() { return btinhOkDraft; }
  // Danh sách thẻ nguồn theo Loại bào — BẢN THÔ (kèm số thanh còn lại + phần của lượt
  // đang sửa), CHƯA lọc số lượng → gồm cả thẻ đã DÙNG HẾT (qty = 0)
  function baoTinhCandidateRaw() {
    const kind = baoTinhKindOf();
    const editing = state.x2BaoTinhEditId ? baoTinhRecOf(state.x2BaoTinhEditId) : null;
    if (kind === 'tinh') {
      // ── NGUỒN = PHIẾU XUẤT KHO mục đích "Bào Tinh" (làm nhiều ngày mới hết) ──
      const exId = editing && editing.kind === 'tinh' ? editing.id : null;
      // includeUsed = true → bản THÔ giữ cả phiếu đã rút hết (baoTinhCandidates lọc qty>0,
      // baoTinhUsedUpItems trả lại cho dòng GIẢI THÍCH "ĐÃ DÙNG HẾT")
      return khoNoteInputPool('baotinh', exId, true).map(p => ({
        id: p.id, isNote: true, pending: p.pending, note: p.note,
        dims: (p.sizes[0] && p.sizes[0].dims) || [0, 0, 0],   // 1 size đại diện (group tách theo từng size)
        cls: p.pending ? 'Chờ duyệt' : '—',
        qty: p.remaining, total: p.total,
        location: p.note && p.note.purposeNote ? String(p.note.purposeNote) : 'Kho',
        code: '',
        useFor: 'Bào Tinh', materialType: '', supplier: '',
        noteSizes: p.sizes, noteDate: p.date, days: null
      }));
    }
    if (kind === 'ha_cap') {
      return baoTinhDefectStock().map(x => {
        const selfUse = (editing && editing.kind === 'ha_cap' && String(editing.defectKey) === String(x.sizeKey))
          ? baoTinhQtyInOf(editing) : 0;
        return {
          id: x.sizeKey, dims: x.dims, cls: 'Thanh lỗi', qty: x.remaining + selfUse,
          location: 'Bào Tinh (chờ hạ cấp)', code: '',
          // Thẻ THÀNH LỖI không phải lô — vẫn đủ trường cho khuôn 2 dòng chuẩn
          isLot: false, total: 0, useFor: '', materialType: '', supplier: '', days: null
        };
      });
    }
    return [];
  }
  // Danh sách thẻ nguồn theo Loại bào — CHỈ thẻ CÒN HÀNG (qty > 0): thẻ đã dùng hết
  // bị ẨN khỏi danh sách (hành vi cũ giữ nguyên) → xem baoTinhUsedUpItems() để giải thích
  function baoTinhCandidates() {
    return baoTinhCandidateRaw().filter(c => c.qty > 0 || btinhPicked.includes(String(c.id)));
  }
  // Thẻ nguồn đã DÙNG HẾT (qty <= 0, chưa chọn) — bị ẩn; dùng cho dòng GIẢI THÍCH
  // khi người dùng tìm mà không thấy ở ô "Chọn Thanh" (B1 — 06/10/2026)
  function baoTinhUsedUpItems() {
    return baoTinhCandidateRaw().filter(c => c.qty <= 0 && !btinhPicked.includes(String(c.id)));
  }
  // Ngày (dd/mm/yyyy) của lượt Bào Tinh MỚI NHẤT đã rút thanh từ lô — cho dòng giải thích
  function baoTinhLastTurnDateOf(batchId) {
    const id = String(batchId || '');
    if (!id) return '';
    let last = '';
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'tinh') return;
      let hit = false;
      if (Array.isArray(r.sources) && r.sources.length) hit = r.sources.some(s => s && String(s.batchId) === id);
      else hit = String(r.batchId || '') === id;
      if (hit && String(r.date || '') > last) last = String(r.date || '');
    });
    // Hiện ĐỦ dd/mm/yyyy (quy tắc 3) — khác chip ngắn dd/mm/yy của thẻ Kanban
    return last ? `${last.slice(8, 10)}/${last.slice(5, 7)}/${last.slice(0, 4)}` : '';
  }
  // Block .al-warn-usedup giải thích các thẻ bị ẨN vì đã dùng hết — CHỈ khi có ít nhất 1 ô tìm
  // không rỗng (trừ khi always = true: danh sách trống vì TẤT CẢ đã dùng hết)
  function baoTinhUsedUpHintHtml(always) {
    const qTxt = baoTinhSearchQuery();
    const qQty = baoTinhQtyQuery();
    if (!always && !qTxt && !qQty) return '';
    const all = baoTinhUsedUpItems();
    const hits = (qTxt || qQty) ? all.filter(baoTinhListMatch) : all;
    if (!hits.length) return '';
    const lines = hits.map(it => {
      const when = it.isLot ? baoTinhLastTurnDateOf(it.id) : '';
      return `<div class="al-warn-line">⚠ <strong>ĐÃ DÙNG HẾT — ẩn khỏi danh sách</strong>: ${escapeHTML(baoTinhCardOf(it).main)}${when ? ` — lượt Bào Tinh ${when}` : ''}</div>`;
    });
    return `<div class="al-warn-usedup">${lines.join('')}</div>`;
  }
  // Nhãn CHIP "ĐÃ BÀO X/Y THANH" cho thẻ lô (Kanban + Thẻ Kho) — rỗng nếu chưa bào (B2)
  function baoTinhUsedLabel(batch) {
    if (!batch) return '';
    const used = baoTinhLotUsedOf(batch.id);
    if (used <= 0) return '';
    return `Đã bào ${fmtThanh(used)}/${fmtThanh(Number(batch.quantity) || 0)} thanh`;
  }
  // GỘP theo KÍCH THƯỚC CHUNG (KHÔNG chia phân loại) — kèm kích thước SAU BÀO của TỪNG dòng
  // [{ key, manual, dims, sizeKey, inQty, sources }]  (outDims đọc qua baoTinhOutDimsOf(key))
  function baoTinhGroups() {
    const kind = baoTinhKindOf();
    if (kind === 'bao_thanh') {
      // 'Bào thanh': 1 LƯỢT = 1 cặp (Chọn thanh đầu vào → Đầu ra) — dòng CHỈ ĐỌC
      const inItem = baoTinhBaoThanhInItem();
      const outItem = baoTinhBaoThanhOutItem();
      return [{
        key: 'bt-cur', manual: false, btinh: true,
        dims: inItem ? inItem.dims : [],
        sizeKey: inItem ? inItem.sizeKey : '',
        inQty: baoTinhBaoThanhQtyIn(),
        sources: [],
        inSource: inItem ? inItem.inSource : '',
        inTotal: inItem ? inItem.total : 0,
        inRemaining: inItem ? inItem.remaining : 0,
        outDims: outItem ? outItem.dims : [],
        outSizeKey: outItem ? outItem.sizeKey : ''
      }];
    }
    const map = new Map();
    baoTinhCandidates().filter(c => btinhPicked.includes(String(c.id))).forEach(c => {
      // ── THẺ PHIẾU XUẤT: 1 phiếu nhiều kích thước → tách mỗi kích thước 1 dòng ──
      if (c.isNote) {
        (c.noteSizes || []).forEach(s => {
          if (!(Number(s.remaining) > 0)) return;
          const cur = map.get(s.sizeKey) || { key: s.sizeKey, manual: false, dims: s.dims, sizeKey: s.sizeKey, inQty: 0, sources: [], noteIds: [] };
          cur.inQty += Number(s.remaining) || 0;
          if (!cur.noteIds.includes(String(c.id))) cur.noteIds.push(String(c.id));
          cur.sources.push(c);
          map.set(s.sizeKey, cur);
        });
        return;
      }
      const key = dimKeyOf(c.dims[0], c.dims[1], c.dims[2]);
      const cur = map.get(key) || { key, manual: false, dims: c.dims, sizeKey: key, inQty: 0, sources: [] };
      cur.inQty += Number(c.qty) || 0;
      cur.sources.push(c);
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.inQty - a.inQty);
  }
  // Dòng có ĐỦ dữ liệu để lưu: thanh vào > 0 · kích thước sau bào > 0 · SL đạt > 0
  function baoTinhGroupReady(g) {
    const out = baoTinhOutDimsOf(g.key);
    const ok = Math.max(0, Math.round(Number(btinhOkDraft.get(g.key)) || 0));
    return g.inQty > 0 && !!g.sizeKey && out[0] > 0 && out[1] > 0 && out[2] > 0 && ok > 0;
  }
  // Dựng nội dung 1 THẺ 2 DÒNG CHUẨN — giống phần chọn thanh thô đầu vào của thẻ Bullig:
  //   Dòng 1 (main) = Mã lô · Vị trí · K.thước · Loại · Số thanh (còn)
  //   Dòng 2 (sub)  = chip Dùng cho + badge đếm ngày S1/S2/K + luồng NL + NCC
  // plain = chuỗi BỎ THẺ HTML để so khớp Ô TÌM NHANH (chuẩn hóa qua bulligNorm).
  function baoTinhCardOf(it) {
    const size = `${comboLabel({ d: it.dims[0], r: it.dims[1], t: it.dims[2] })} mm`;
    // ── THẺ PHIẾU XUẤT KHO (nguồn mới của Bào tinh) — dòng 1 = tóm tắt ngày
    // xuất + tồn phiếu; di chuột hiện tooltip liệt kê kích thước & số lượng ──
    if (it.isNote) {
      const dateTxt = it.noteDate ? formatDateDDMMYY(it.noteDate) : '—';
      const qtyTxt = (it.total > 0 && it.qty < it.total)
        ? `${fmtThanh(it.qty)}/${fmtThanh(it.total)} thanh (còn)`
        : `${fmtThanh(it.qty)} thanh`;
      const mainNoQty = `Xuất Bào Tinh · ${dateTxt}`;
      const main = `${mainNoQty} · ${qtyTxt}`;
      const tip = khoNoteSizeTooltip(it.noteSizes);
      const chips = [
        `<span class="al-use-tag use-van">Bào Tinh</span>`,
        it.pending
          ? `<span class="al-day-badge day-pending" title="Phiếu chưa được Ban lãnh đạo duyệt — CHỌN ĐƯỢC SAU KHI DUYỆT">Chờ duyệt</span>`
          : `<span class="al-day-badge day-k" title="Số kích thước nan khác nhau trong phiếu">${it.noteSizes.length} kích thước</span>`
      ];
      const sub = chips.join(' ');
      return {
        main, sub,
        titleTxt: tip ? `Ngày xuất ${dateTxt} — ${tip}` : main,
        plain: `${main} Bào Tinh phiếu xuất`,
        plainTxt: `${mainNoQty} Bào Tinh phiếu xuất`,   // CHỮ — ô tìm nhanh
        pending: !!it.pending
      };
    }
    if (it.isLot) {
      // Lô đã bào một phần → hiện "còn X/Y thanh" (cùng cách thẻ thanh thô Bullig)
      const qtyTxt = (it.total > 0 && it.qty < it.total)
        ? `${fmtThanh(it.qty)}/${fmtThanh(it.total)} thanh (còn)`
        : `${fmtThanh(it.qty)} thanh`;
      // DÒNG 1 TÁCH phần số lượng sang Ô RIÊNG — chữ giữ: mã · vị trí · kích thước · loại
      const mainNoQty = `${it.code || '—'} · ${it.location || '—'} · ${size} · ${it.cls || '—'}`;
      const main = `${mainNoQty} · ${qtyTxt}`;
      const d = it.days || { say1: 0, say2: 0, kho: 0 };
      const useLbl = String(it.useFor || '').trim() || '—';
      const chips = [
        `<span class="al-use-tag use-${bulligNorm(useLbl).replace(/[^a-z]/g, '') || 'khac'}">${escapeHTML(useLbl)}</span>`,
        `<span class="al-day-badge day-s1" title="Số ngày đã ở Sấy 1">S1-${d.say1} ngày</span>`,
        `<span class="al-day-badge day-s2" title="Số ngày đã ở Sấy 2">S2-${d.say2} ngày</span>`,
        `<span class="al-day-badge day-k" title="Số ngày đã ở Kho">K-${d.kho} ngày</span>`
      ];
      if (it.materialType) chips.push(`<span class="al-day-badge day-luuong" title="Luồng nguyên liệu">${escapeHTML(it.materialType)}</span>`);
      if (it.supplier) chips.push(`<span class="al-day-badge day-ext" title="Nhà cung cấp">${escapeHTML(it.supplier)}</span>`);
      const sub = chips.join(' ');
      const chipsTxt = chips.map(c => c.replace(/<[^>]*>/g, ' ')).join(' ');
      return {
        main, sub,
        titleTxt: `${main} · S1-${d.say1} ngày · S2-${d.say2} ngày · K-${d.kho} ngày`,
        plain: `${main} ${chipsTxt}`,
        plainTxt: `${mainNoQty} ${chipsTxt}`   // CHỮ (không số lượng) — ô tìm nhanh
      };
    }
    // Thẻ THANH LỖI (Bào tinh hạ cấp) — không có lô/ngày, vẫn đúng khuôn 2 dòng
    const mainNoQty = `${it.location || '—'} · ${size} · ${it.cls || '—'}`;
    const main = `${mainNoQty} · ${fmtThanh(it.qty)} thanh`;
    const sub = `<span class="al-use-tag use-khac">Bào tinh hạ cấp</span> `
      + `<span class="al-day-badge day-luuong" title="Thanh lỗi của công đoạn Bào Tinh chờ hạ cấp">Lỗi Bào Tinh</span>`;
    return {
      main, sub, titleTxt: main,
      plain: `${main} Bào tinh hạ cấp Lỗi Bào Tinh`,
      plainTxt: `${mainNoQty} Bào tinh hạ cấp Lỗi Bào Tinh`   // CHỮ — ô tìm nhanh
    };
  }
  // ── 2 Ô TÌM KẾT HỢP (điều kiện VÀ) — tách riêng ô SỐ LƯỢNG như form "Thêm Lô Sấy Mới":
  //    ô ① = CHỮ (mã lô · vị trí · kích thước · loại · Dùng cho · NL · NCC)
  //    ô ② = CHỈ số lượng (còn lại / tổng) — thẻ chỉ hiện khi khớp CẢ HAI ──
  // Ô ①: đọc + chuẩn hóa từ khóa (bỏ dấu, 'đ'→'d' + BỎ DẤU PHÂN CÁCH
  // NGHÌN → gõ "1000" khớp "1.000") — KHÔNG dùng alNorm
  function baoTinhSearchQuery() {
    return baoTinhSearchNorm(String((document.getElementById('x2-btinh-search') || {}).value || '')).trim();
  }
  // Ô ②: từ khóa TÌM THEO SỐ LƯỢNG (đọc trực tiếp ô #x2-btinh-qty-search)
  function baoTinhQtyQuery() {
    return String((document.getElementById('x2-btinh-qty-search') || {}).value || '').trim();
  }
  // Chuẩn chuỗi số: bỏ MỌI ký tự không phải chữ số → gõ "1.000" khớp 1000
  function baoTinhQtyDigits(s) {
    return String(s == null ? '' : s).replace(/\D/g, '');
  }
  // So SỐ LƯỢNG (mảng giá trị cho trước) với từ khóa số — dạng CHỨA;
  // từ khóa rỗng / không có chữ số → không lọc (hiện mọi thẻ)
  function baoTinhQtyMatchVals(vals, qtyQuery) {
    const q = baoTinhQtyDigits(qtyQuery);
    if (!q) return true;
    return (vals || []).some(v => Number(v) > 0 && String(Math.round(Number(v))).includes(q));
  }
  // Thẻ nguồn có khớp CẢ 2 ô không (ô chữ ∧ ô số lượng)
  function baoTinhListMatch(it) {
    const q = baoTinhSearchQuery();
    if (q && !baoTinhSearchNorm(`${baoTinhCardOf(it).plainTxt} ${it.code || ''} ${it.id}`).includes(q)) return false;
    return baoTinhQtyMatchVals([it.qty, it.total], baoTinhQtyQuery());
  }
  // Từ khóa hiển thị khi không có thẻ nào khớp (gộp 2 ô, giữ nguyên ký tự người gõ)
  function baoTinhQueryKeys() {
    return [
      String((document.getElementById('x2-btinh-search') || {}).value || '').trim(),
      baoTinhQtyQuery()
    ].filter(Boolean).join(' · ');
  }
  // Danh sách thẻ ĐANG HIỂN THỊ (lọc KẾT HỢP 2 ô) — dùng cho render + "Chọn tất cả"
  function baoTinhVisibleItems() {
    return baoTinhCandidates().filter(baoTinhListMatch);
  }
  // Vẽ danh sách THẺ theo CHUẨN 2 DÒNG như thanh thô của thẻ Bullig (KHÔNG ô vuông tích —
  // bấm cả thẻ để CHỌN/BỎ CHỌN; có Ô TÌM NHANH lọc mã · vị trí · kích thước · loại · Dùng cho · NL · NCC)
  function renderX2BaoTinhList() {
    const listEl  = document.getElementById('x2-btinh-list');
    const countEl = document.getElementById('x2-btinh-picked-count');
    const textEl  = document.getElementById('x2-btinh-picker-text');
    const kind = baoTinhKindOf();
    if (textEl) textEl.textContent = kind === 'ha_cap' ? 'Chọn thanh lỗi' : 'Chọn thanh nan';
    if (kind === 'bao_thanh') {   // 'Bào thanh' dùng danh sách nguồn riêng (renderBaoThanhInputList)
      if (listEl) listEl.innerHTML = '';
      return;
    }
    if (countEl) {
      countEl.textContent = btinhPicked.length ? `${btinhPicked.length} đã chọn` : 'Chưa chọn';
      countEl.classList.toggle('has-pick', btinhPicked.length > 0);
    }
    if (!listEl) return;
    const items = baoTinhCandidates();
    if (!items.length) {
      // Không còn thẻ NÀO — phân biệt "chưa có" vs "ĐÃ DÙNG HẾT" cho người dùng rõ
      const usedUpAll = baoTinhUsedUpItems();
      listEl.innerHTML = usedUpAll.length
        ? `<div class="al-empty">— Tất cả thẻ nguồn đã DÙNG HẾT (đã ghi hết ở các lượt Bào Tinh) —</div>` + baoTinhUsedUpHintHtml(true)
        : `<div class="al-empty">${kind === 'ha_cap'
          ? '— Chưa có thanh lỗi nào chờ hạ cấp (ghi lượt Bào tinh có SL thanh lỗi trước) —'
          : '— Kho chưa có thanh nào (chuyển lô vào Kho ở thẻ Than Hóa + Sấy trước) —'}</div>`;
      return;
    }
    // Lọc KẾT HỢP 2 ô: chữ (mã · vị trí · kích thước · loại · …) ∧ số lượng
    const rows = items.filter(baoTinhListMatch).map(it => ({ it, card: baoTinhCardOf(it) }));
    // Dòng GIẢI THÍCH (block .al-warn-usedup): thẻ KHỚP tìm kiếm nhưng bị ẨN vì đã dùng hết (nếu có)
    const warn = baoTinhUsedUpHintHtml();
    if (!rows.length) {
      listEl.innerHTML = `<div class="al-empty">— Không tìm thấy thẻ nào khớp "${escapeHTML(baoTinhQueryKeys())}" —</div>` + warn;
      return;
    }
    listEl.innerHTML = rows.map(({ it, card }) => {
      const on = btinhPicked.includes(String(it.id));
      const pend = !!card.pending;
      return `<button type="button" class="al-card x2-btinh-card${on ? ' picked' : ''}${pend ? ' al-card-pending' : ''}" data-btinh-pick="${escapeHTML(String(it.id))}" aria-pressed="${on ? 'true' : 'false'}"${pend ? ' aria-disabled="true"' : ''} title="${escapeHTML(card.titleTxt)}">
        <span class="al-card-body">
          <span class="al-card-main">${escapeHTML(card.main)}</span>
          <span class="al-card-sub">${card.sub}</span>
        </span>
      </button>`;
    }).join('') + warn;
    initLucide();
  }
  // Bấm 1 thẻ → CHỌN; bấm lần nữa → BỎ CHỌN (rồi vẽ lại bảng tổng hợp + ô tổng kết)
  function toggleBaoTinhPick(id) {
    const key = String(id || '');
    if (!key) return btinhPicked.slice();
    // Phiếu CHỜ DUYỆT → hiện nhưng CHỌN KHÔNG ĐƯỢC (chờ Ban lãnh đạo duyệt)
    const cand = baoTinhCandidates().find(c => String(c.id) === key);
    if (cand && cand.pending) {
      showToast('Phiếu này CHỜ DUYỆT — chọn được sau khi Ban lãnh đạo duyệt phiếu kho.', 'error');
      return btinhPicked.slice();
    }
    btinhPicked = btinhPicked.includes(key) ? btinhPicked.filter(x => x !== key) : [...btinhPicked, key];
    renderX2BaoTinhList();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
    return btinhPicked.slice();
  }
  function baoTinhPickAll() {
    // "Chọn tất cả" = các thẻ ĐANG HIỂN THỊ (đã lọc theo ô tìm nhanh) — BỎ phiếu chờ duyệt
    const visible = baoTinhVisibleItems().filter(c => !c.pending);
    btinhPicked = btinhPicked.filter(id => visible.some(c => String(c.id) === String(id)))
      .concat(visible.map(c => String(c.id)).filter(id => !btinhPicked.includes(id)));
    renderX2BaoTinhList();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
    return btinhPicked.slice();
  }
  function baoTinhClearPicks() {
    btinhPicked = [];
    btinhOkDraft.clear();
    renderX2BaoTinhList();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
    return [];
  }
  function onBaoTinhListClick(e) {
    const btn = (e && e.target && typeof e.target.closest === 'function') ? e.target.closest('[data-btinh-pick]') : null;
    if (!btn) return;
    toggleBaoTinhPick(btn.getAttribute('data-btinh-pick'));
  }
  // Ẩn/hiện danh sách thẻ (nút "Chọn thanh")
  // ═══════════════════════════════════════════════════════════════
  // DROPDOWN NỔI DÙNG CHO CÁC PICKER TRONG THẺ XƯỞNG 2
  // (Bào Tinh — Chọn Thanh / Đầu vào / Đầu ra · Bullig — Danh sách lô)
  // ═══════════════════════════════════════════════════════════════
  // Khi MỞ: kéo node panel ra làm CON TRỰC TIẾP của `#x2-detail-overlay` (lớp
  // fixed phủ toàn màn hình) + neo INLINE `position:absolute` theo rect của nút
  // → danh sách NỔI đè lên nội dung, KHÔNG bị `.x2-detail-content` (overflow:auto)
  // cắt, KHÔNG đẩy form xuống — cùng cơ chế dropdown nổi của thẻ "Kiểm Sau Sản
  // Xuất" (js/qc-final.js). ĐÓNG thì đưa node về lại chỗ cũ trong form.
  const x2FloatHome = new Map();   // panelId -> { parent, next }

  // Neo panel vào đúng vị trí nút (gọi lúc mở + khi cuộn / đổi cỡ màn hình)
  function positionX2FloatPicker(panelId, btnId) {
    const panel = document.getElementById(panelId);
    const btn = btnId ? document.getElementById(btnId) : null;
    if (!panel || panel.hidden) return;
    if (!btn || typeof btn.getBoundingClientRect !== 'function') return;
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
    const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 800;
    const ov = document.getElementById('x2-detail-overlay');
    const ovRect = (ov && typeof ov.getBoundingClientRect === 'function')
      ? ov.getBoundingClientRect()
      : { left: 0, top: 0, bottom: vh, width: vw, height: vh };
    // ĐIỆN THOẠI: sheet chọn phiếu cân = BOTTOM-SHEET (full bề ngang, neo đáy overlay)
    const isSheet = !!(panel.classList && typeof panel.classList.contains === 'function'
      && panel.classList.contains('x2-ticket-sheet'));
    if (isSheet && vw <= 639) {
      panel.style.position = 'absolute';
      panel.style.zIndex = '260';
      panel.style.overflow = 'auto';
      panel.style.left = '8px';
      panel.style.right = '8px';
      panel.style.width = 'auto';
      panel.style.top = 'auto';
      panel.style.bottom = '8px';
      panel.style.maxHeight = `${Math.round(Math.max(vh * 0.68, 220))}px`;
      return;
    }
    const rect = btn.getBoundingClientRect();
    const width = Math.max(Math.min(Math.max(rect.width, 300), vw - 16), 240);
    const left = Math.max(8, Math.min(rect.left - ovRect.left, vw - width - 8));
    const spaceBelow = ovRect.bottom - rect.bottom;
    const spaceAbove = rect.top - ovRect.top;
    const openUp = spaceBelow < 280 && spaceAbove > spaceBelow;
    panel.style.position = 'absolute';   // INLINE — thắng stylesheet cũ (SW cache)
    panel.style.zIndex = '260';
    panel.style.overflow = 'auto';
    panel.style.right = 'auto';
    panel.style.left = `${Math.round(left)}px`;
    panel.style.width = `${Math.round(width)}px`;
    panel.style.maxHeight = `${Math.round(Math.max(openUp ? spaceAbove - 12 : spaceBelow - 12, 180))}px`;
    if (openUp) {
      panel.style.top = 'auto';
      panel.style.bottom = `${Math.round(ovRect.bottom - rect.top + 6)}px`;
    } else {
      panel.style.bottom = 'auto';
      panel.style.top = `${Math.round(rect.bottom - ovRect.top + 6)}px`;
    }
  }

  // MỞ dropdown nổi. renderFn (tuỳ chọn) vẽ nội dung panel TRƯỚC khi neo.
  function x2FloatShow(panelId, btnId, renderFn) {
    const panel = document.getElementById(panelId);
    if (!panel) return false;
    panel.hidden = false;
    if (typeof renderFn === 'function') { try { renderFn(); } catch (err) { /* bỏ qua */ } }
    const ov = document.getElementById('x2-detail-overlay') || (document.body || null);
    if (ov && typeof ov.appendChild === 'function' && panel.parentElement !== ov) {
      if (!x2FloatHome.has(panelId)) {
        x2FloatHome.set(panelId, { parent: panel.parentElement, next: panel.nextSibling });
      }
      ov.appendChild(panel);
    }
    positionX2FloatPicker(panelId, btnId);
    const btn = btnId ? document.getElementById(btnId) : null;
    if (btn && typeof btn.setAttribute === 'function') btn.setAttribute('aria-expanded', 'true');
    return true;
  }

  // ĐÓNG dropdown nổi — đưa node về lại chỗ cũ trong form + xoá neo inline
  function x2FloatHide(panelId, btnId) {
    const panel = document.getElementById(panelId);
    if (!panel) return false;
    panel.hidden = true;
    const home = x2FloatHome.get(panelId);
    if (home && home.parent && typeof home.parent.insertBefore === 'function'
        && panel.parentElement !== home.parent) {
      try {
        if (home.next && home.next.parentElement === home.parent) {
          home.parent.insertBefore(panel, home.next);
        } else {
          home.parent.appendChild(panel);
        }
      } catch (err) { /* bố cục đã đổi — bỏ qua */ }
      x2FloatHome.delete(panelId);
    }
    if (panel.style) {
      panel.style.position = ''; panel.style.zIndex = ''; panel.style.overflow = '';
      panel.style.left = ''; panel.style.right = ''; panel.style.top = ''; panel.style.bottom = '';
      panel.style.width = ''; panel.style.maxHeight = '';
    }
    const btn = btnId ? document.getElementById(btnId) : null;
    if (btn && typeof btn.setAttribute === 'function') btn.setAttribute('aria-expanded', 'false');
    return true;
  }

  // Danh sách (panel, nút) của TẤT CẢ dropdown nổi Xưởng 2
  const X2_FLOAT_PAIRS = [
    ['x2-btinh-picker', 'x2-btinh-picker-btn'],
    ['x2-btinh-bt-in-picker', 'x2-btinh-bt-in-btn'],
    ['x2-btinh-bt-out-picker', 'x2-btinh-bt-out-btn'],
    ['x2-bl-gc-picker', 'x2-bl-gc-btn'],
    // Sheet chọn PHIẾU CÂN của Bốc Luồng + Cắt Chọn (18/10/2026) — bottom-sheet trên điện thoại
    ['x2-blg-tickets-sheet', 'x2-blg-tickets-btn'],
    ['x2-cut-tickets-sheet', 'x2-cut-tickets-btn'],
    // Danh sách CHIỀU DÀI của thẻ Bổ Xưởng 1 (11/2026) — bấm ra ngoài / Esc tự ẩn
    ['x1-bo-lengths-picker', 'x1-bo-lengths-btn']
  ];
  // Đóng TẤT CẢ dropdown nổi (gọi khi đóng pop-up thẻ / chuyển tab)
  function x2FloatHideAll() {
    X2_FLOAT_PAIRS.forEach(([p, b]) => {
      const el = document.getElementById(p);
      if (el && !el.hidden) x2FloatHide(p, b);
    });
  }
  // Bấm RA NGOÀI panel/nút → tự đóng (uỷ nhiệm document)
  function x2FloatMaybeClose(e) {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return false;
    if (typeof document.contains === 'function' && !document.contains(t)) return false;
    let closed = false;
    X2_FLOAT_PAIRS.forEach(([p, b]) => {
      const el = document.getElementById(p);
      if (!el || el.hidden) return;
      if (t.closest(`#${p}`) || t.closest(`#${b}`)) return;
      x2FloatHide(p, b);
      closed = true;
    });
    return closed;
  }
  // Neo lại các dropdown đang mở khi CUỘN / ĐỔI CỠ màn hình
  function x2FloatRepositionAll() {
    X2_FLOAT_PAIRS.forEach(([p, b]) => {
      const el = document.getElementById(p);
      if (el && !el.hidden) positionX2FloatPicker(p, b);
    });
  }

  // Bật/tắt dropdown nổi "Chọn Thanh" của thẻ Bào Tinh
  function x2BaoTinhTogglePicker() {
    const panel = document.getElementById('x2-btinh-picker');
    if (!panel) return false;
    if (panel.hidden) x2FloatShow('x2-btinh-picker', 'x2-btinh-picker-btn', renderX2BaoTinhList);
    else x2FloatHide('x2-btinh-picker', 'x2-btinh-picker-btn');
    return !panel.hidden;
  }

  // Nhập liệu trong BẢNG TỔNG HỢP (uỷ nhiệm 'input'): SL thanh ĐẠT · KÍCH THƯỚC SAU BÀO ·
  // (Bào thanh) kích thước TRƯỚC bào + số lượng → cập nhật nháp + dòng TỔNG + ô tổng kết
  function onBaoTinhGroupInput(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return;
    const raw = t.value;
    const v = Number(raw);
    const bad = (raw === '' || raw == null || !Number.isFinite(v));
    const okKey = t.getAttribute('data-btinh-ok');
    if (okKey) {
      if (bad) btinhOkDraft.delete(okKey); else btinhOkDraft.set(okKey, Math.max(0, v));
      renderX2BaoTinhNumbers();
      renderX2BaoTinhCalc();
      return;
    }
    const outKey = t.getAttribute('data-btinh-out');
    if (outKey) {
      const cur = btinhOutDraft.get(outKey) || {};
      cur[t.getAttribute('data-out-part') || 'd'] = bad ? '' : v;
      btinhOutDraft.set(outKey, cur);
      renderX2BaoTinhCalc();
      return;
    }
    // ── NGUỒN PHIẾU XUẤT: KT sau bào nhập 1 DÒNG · SL Lỗi / Tóp / Khác / ghi chú Khác ──
    const rawKey = t.getAttribute('data-btinh-out-raw');
    if (rawKey) {
      btinhOutRaw.set(rawKey, String(raw || '').trim());
      renderX2BaoTinhNumbers();
      renderX2BaoTinhCalc();
      return;
    }
    const numKey =
      t.getAttribute('data-btinh-err') || t.getAttribute('data-btinh-top') ||
      t.getAttribute('data-btinh-other');
    if (numKey) {
      const map = t.getAttribute('data-btinh-err') ? btinhErrDraft
        : t.getAttribute('data-btinh-top') ? btinhTopDraft : btinhOtherDraft;
      if (bad) map.delete(numKey); else map.set(numKey, Math.max(0, Math.floor(v)));
      renderX2BaoTinhNumbers();
      renderX2BaoTinhCalc();
      return;
    }
    const noteKey = t.getAttribute('data-btinh-other-note');
    if (noteKey) {
      const s = String(raw || '').trim();
      if (s) btinhOtherNoteDraft.set(noteKey, s); else btinhOtherNoteDraft.delete(noteKey);
      return;
    }
    // 'bao_thanh' không còn ô nhập tay (nguồn chọn từ danh sách + SL đạt LINK từ QC)
  }
  // Bấm nút xóa HÀNG nhập tay — ĐÃ BỎ (Bào thanh không còn hàng nhập tay)
  function onBaoTinhGroupClick() { return false; }
  // Nút "Thêm hàng thông tin khác" — ĐÃ BỎ (Bào thanh = 1 lượt 1 cặp đầu vào → đầu ra)
  function baoTinhAddRow() { return false; }
  // Hiện/ẩn ô nhập theo Loại bào + reset lựa chọn khi ĐỔI loại bào
  function syncX2BaoTinhKindRows(keepPicks) {
    const kind = baoTinhKindOf();
    const set = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; };
    set('x2-btinh-picker-row', kind !== 'bao_thanh');  // Bào thanh dùng DÒNG 4 TRƯỜNG riêng
    set('x2-btinh-bt-row', kind === 'bao_thanh');
    // Ghi chú loại bào hiện khi DÊ CHUỘT (không in ra màn hình cho gọn ô)
    const sel = document.getElementById('x2-btinh-kind');
    if (sel) sel.title = kind === 'ha_cap'
      ? 'Bào tinh hạ cấp — lấy thanh lỗi của công đoạn Bào Tinh (gom theo cỡ)'
      : kind === 'bao_thanh'
        ? 'Bào thanh — Chọn thanh đầu vào từ Ép Ván (Ván Thô Tạo Ra) / thanh lỗi · chọn cỡ Đầu ra; Số lượng đạt LINK từ tab QC (Kiểm thanh)'
        : 'Bào tinh — lấy thanh từ Kho (đã qua Sấy 2)';
    if (!keepPicks) {
      btinhPicked = [];
      btinhOkDraft.clear();
      btinhOutDraft.clear();
      btinhErrDraft.clear();
      btinhTopDraft.clear();
      btinhOtherDraft.clear();
      btinhOtherNoteDraft.clear();
      btinhOutRaw.clear();
      btinhBtIn = '';
      btinhBtOut = '';
      const q = document.getElementById('x2-btinh-bt-qty');
      if (q) q.value = '';
    }
    return kind;
  }
  // Đổi Loại bào → vẽ lại thẻ + bảng tổng hợp + ô tổng kết
  function updateXuong2BaoTinhLinked() {
    syncX2BaoTinhKindRows();
    renderX2BaoTinhList();
    renderX2BaoThanhForm();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
  }

  // BẢNG TÓM TẮT CHỈ ĐỌC của "Bào thanh" — nguồn đầu vào · SL vào · cỡ đầu ra ·
  // ĐẠT (LINK từ tab QC "Kiểm thanh") · LỖI (đã kiểm − đạt) · CHỜ KIỂM.
  function renderBaoThanhSummaryTable(box) {
    const inItem = baoTinhBaoThanhInItem();
    const outItem = baoTinhBaoThanhOutItem();
    const inQty = baoTinhBaoThanhQtyIn();
    const editing = state.x2BaoTinhEditId ? baoTinhRecOf(state.x2BaoTinhEditId) : null;
    let ok = 0, err = 0, pend = 0, checked = 0;
    if (editing && editing.kind === 'bao_thanh' && outItem && String(editing.outSizeKey || '') === outItem.sizeKey) {
      ok = baoTinhQtyOkOf(editing); err = baoTinhQtyErrOf(editing);
      checked = baoTinhCheckedOf(editing); pend = baoTinhPendingOf(editing);
    }
    const inCell = inItem
      ? `<span class="x2-nan-chip">${comboLabel({ d: inItem.dims[0], r: inItem.dims[1], t: inItem.dims[2] })}</span> <small class="x2-btinh-src">${escapeHTML(inItem.cls)} · còn ${fmtThanh(inItem.remaining)}/${fmtThanh(inItem.total)}</small>`
      : '<em style="color:var(--text-muted);">Chưa chọn thanh đầu vào</em>';
    const outCell = outItem
      ? `<span class="x2-nan-chip">${comboLabel({ d: outItem.dims[0], r: outItem.dims[1], t: outItem.dims[2] })}</span>`
      : '<em style="color:var(--text-muted);">Chưa chọn đầu ra</em>';
    const pendCell = pend > 0
      ? `<strong style="color:#b45309;">${fmtThanh(pend)}</strong>`
      : '<em style="color:var(--text-muted);">—</em>';
    box.innerHTML = `
      <div class="x2-btinh-groups-head">
        <i data-lucide="calculator"></i> <strong>Bào thanh</strong> — nguồn tự động từ <strong>Ép Ván (Ván Thô Tạo Ra)</strong> + <strong>thanh lỗi Bào thanh</strong>; <strong>Số lượng đạt LINK từ tab QC (Kiểm thanh)</strong>
      </div>
      <div class="x2-btinh-group-scroll">
        <table class="data-table x2-btinh-group-table">
          <thead><tr>
            <th title="Thanh đem bào — chọn từ danh sách nguồn (Ép Ván / thanh lỗi)">Thanh đầu vào</th>
            <th class="text-right" title="Số thanh đem bào của lượt này">SL vào</th>
            <th title="Cỡ thanh sau khi bào (Dài × Rộng × Dày, mm)">Đầu ra</th>
            <th class="text-right" title="Số thanh ĐẠT — LINK LIVE từ tab QC 'Kiểm thanh' (Σ Đạt + Ngoại lệ của các lượt kiểm cùng cỡ)">SL đạt (từ QC)</th>
            <th class="text-right" title="Số thanh LỖI = đã kiểm − đạt">Lỗi</th>
            <th class="text-right" title="Số thanh chưa có kết quả QC">Chờ kiểm</th>
          </tr></thead>
          <tbody><tr>
            <td class="x2-btinh-in-cell">${inCell}</td>
            <td class="text-right"><strong>${fmtThanh(inQty)}</strong></td>
            <td class="x2-btinh-out-cell">${outCell}</td>
            <td class="text-right"><strong style="color:#16a34a;">${fmtThanh(ok)}</strong>${checked > 0 ? ` <small style="color:var(--text-muted);">/${fmtThanh(checked)}</small>` : ''}</td>
            <td class="text-right"><strong style="color:#b45309;">${fmtThanh(err)}</strong></td>
            <td class="text-right">${pendCell}</td>
          </tr></tbody>
          <tfoot><tr>
            <td><strong>Tổng</strong></td>
            <td class="text-right"><strong>${fmtThanh(inQty)}</strong></td>
            <td></td>
            <td class="text-right"><strong>${fmtThanh(ok)}</strong></td>
            <td class="text-right"><strong>${fmtThanh(err)}</strong></td>
            <td class="text-right"><strong>${fmtThanh(pend)}</strong></td>
          </tr></tfoot>
        </table>
      </div>`;
    initLucide();
  }

  // BẢNG TỔNG HỢP: Kích thước vào · Số lượng vào · KÍCH THƯỚC SAU BÀO (mỗi dòng) · SL thanh ĐẠT
  // Nhánh HẠ CẤP thêm cột SL LỖI nhập tay + CÒN LẠI (chạy 1 phần — phần CHƯA chạy giữ ở tồn)
  function renderX2BaoTinhGroups() {
    const box = document.getElementById('x2-btinh-groups');
    const actions = document.getElementById('x2-btinh-actions');
    if (!box) return;
    const kind = baoTinhKindOf();
    if (kind === 'bao_thanh') {
      // 'Bào thanh': dòng CHỈ ĐỌC (nguồn + SL vào + cỡ đầu ra + ĐẠT từ QC + lỗi + chờ kiểm)
      if (actions) actions.style.display = 'none';
      box.style.display = '';
      renderBaoThanhSummaryTable(box);
      return;
    }
    const groups = baoTinhGroups();
    const show = groups.length > 0;
    box.style.display = show ? '' : 'none';
    if (actions) actions.style.display = show ? '' : 'none';
    if (!show) { box.innerHTML = ''; return; }
    const dimCellOut = (g, part, ph) => {
      const o = btinhOutDraft.get(g.key) || {};
      const v = (o[part] == null || o[part] === '') ? '' : String(o[part]);
      return `<input type="number" class="x2-btinh-dim" data-btinh-out="${escapeHTML(g.key)}" data-out-part="${part}" min="0" step="any" placeholder="${ph}" value="${escapeHTML(v)}">`;
    };
    // Ô nháp: SL LỖI · TÓP · LOẠI HẲN — chỉ nguồn PHIẾU XUẤT
    const numCell = (attr, map, key, ph) => {
      const v = map.get(key);
      return `<input type="number" class="x2-btinh-ok" data-${attr}="${escapeHTML(key)}" min="0" step="1" placeholder="${ph}" value="${(v == null) ? '' : escapeHTML(String(v))}">`;
    };
    const numDraft = (map, key) => Math.max(0, Math.round(Number(map.get(key)) || 0));
    const rows = groups.map(g => {
      const ok = btinhOkDraft.get(g.key);
      const okTxt = (ok == null) ? '' : String(ok);
      const inCell = `<span class="x2-nan-chip">${comboLabel({ d: g.dims[0], r: g.dims[1], t: g.dims[2] })}</span>${g.sources.length > 1 ? ` <small class="x2-btinh-src">${g.sources.length} phiếu</small>` : ''}`;
      const qtyCell = `<strong>${fmtThanh(g.inQty)}</strong>`;
      // ── NGUỒN PHIẾU XUẤT: KT sau bào nhập 1 DÒNG TEXT · thêm Lỗi / Tóp / Khác + Tồn ──
      if (kind === 'tinh') {
        const raw = btinhOutRaw.get(g.key) || '';
        const errN = numDraft(btinhErrDraft, g.key);
        const topN = numDraft(btinhTopDraft, g.key);
        const othN = numDraft(btinhOtherDraft, g.key);
        const othNote = btinhOtherNoteDraft.get(g.key) || '';
        const ton = Math.max(0, g.inQty - (Math.max(0, Math.round(Number(ok) || 0)) + errN + topN + othN));
        return `<tr data-btinh-row="${escapeHTML(g.key)}">
          <td class="x2-btinh-in-cell">${inCell}</td>
          <td class="text-right x2-btinh-qty-cell">${qtyCell}</td>
          <td class="x2-btinh-out-cell"><input type="text" class="x2-btinh-out-text" data-btinh-out-raw="${escapeHTML(g.key)}" placeholder="VD: 1250x20x5" autocomplete="off" value="${escapeHTML(raw)}"></td>
          <td class="x2-btinh-ok-cell">${numCell('btinh-ok', btinhOkDraft, g.key, '0')}</td>
          <td class="x2-btinh-ok-cell">${numCell('btinh-err', btinhErrDraft, g.key, '0')}</td>
          <td class="x2-btinh-ok-cell">${numCell('btinh-top', btinhTopDraft, g.key, '0')}</td>
          <td class="x2-btinh-ok-cell">${numCell('btinh-other', btinhOtherDraft, g.key, '0')}</td>
          <td class="text-right x2-btinh-ton-cell"><strong class="x2-btinh-ton">${fmtThanh(ton)}</strong></td>
        </tr>`;
      }
      // ── HẠ CẤP: 3 ô kích thước + SL đạt + SL LỖI nhập tay — ĐẠT + LỖI = số ĐEM
      // CHẠY đợt này, phần CÒN LẠI vẫn giữ ở tồn lỗi (chạy đợt sau).
      // (Lỗi cũ: thiếu ô lỗi nên vào − đạt = lỗi → luôn ôm trọn cả cỡ) ──
      const errHc = numDraft(btinhErrDraft, g.key);
      const takeHc = Math.max(0, Math.round(Number(ok) || 0)) + errHc;
      const remainHc = Math.max(0, g.inQty - takeHc);
      return `<tr data-btinh-row="${escapeHTML(g.key)}">
        <td class="x2-btinh-in-cell">${inCell}</td>
        <td class="text-right x2-btinh-qty-cell">${qtyCell}</td>
        <td class="x2-btinh-out-cell"><span class="x2-btinh-dims">${dimCellOut(g, 'd', 'Dài')}<span class="x2-dim-x">×</span>${dimCellOut(g, 'r', 'Rộng')}<span class="x2-dim-x">×</span>${dimCellOut(g, 't', 'Dày')}</span></td>
        <td class="x2-btinh-ok-cell"><input type="number" class="x2-btinh-ok" data-btinh-ok="${escapeHTML(g.key)}" min="0" step="1" placeholder="0" value="${escapeHTML(okTxt)}"></td>
        <td class="x2-btinh-ok-cell">${numCell('btinh-err', btinhErrDraft, g.key, '0')}</td>
        <td class="text-right x2-btinh-ton-cell"><strong class="x2-btinh-ton">${fmtThanh(remainHc)}</strong></td>
      </tr>`;
    }).join('');
    const tIn = groups.reduce((s, g) => s + g.inQty, 0);
    const tOk = groups.reduce((s, g) => s + Math.min(Math.max(0, Math.round(Number(btinhOkDraft.get(g.key)) || 0)), g.inQty), 0);
    // Tổng Lỗi / Tồn — cả nguồn PHIẾU (tinh) lẫn HẠ CẤP (Tóp/Khác = 0, chỉ Đạt + Lỗi được rút)
    const dOf = (m, g) => Math.max(0, Math.round(Number(m.get(g.key)) || 0));
    const tErr = groups.reduce((s, g) => s + dOf(btinhErrDraft, g), 0);
    const tTop = kind === 'tinh' ? groups.reduce((s, g) => s + dOf(btinhTopDraft, g), 0) : 0;
    const tOth = kind === 'tinh' ? groups.reduce((s, g) => s + dOf(btinhOtherDraft, g), 0) : 0;
    const tTon = groups.reduce((s, g) => s + Math.max(0, g.inQty - (dOf(btinhOkDraft, g) + dOf(btinhErrDraft, g) + dOf(btinhTopDraft, g) + dOf(btinhOtherDraft, g))), 0);
    box.innerHTML = `
      <div class="x2-btinh-groups-head">
        ${(kind === 'tinh')
          ? `<i data-lucide="calculator"></i> Tổng hợp theo <strong>kích thước trong phiếu xuất</strong> — nhập <strong>KT sau bào</strong> 1 dòng (VD 1250x20x5) · Đạt · Lỗi · Tóp · Khác. <strong>Tồn = tổng − Đạt − Lỗi − Tóp − Khác</strong> (phần chưa làm vẫn ở trong phiếu, làm tiếp ngày sau)`
          : `<i data-lucide="calculator"></i> Tổng hợp theo <strong>kích thước chung</strong> — mỗi dòng điền <strong>kích thước sau bào</strong> + <strong>SL đạt</strong> + <strong>SL lỗi</strong>. <strong>Số đem chạy = Đạt + Lỗi</strong>, phần <strong>Còn lại</strong> vẫn giữ ở tồn lỗi (chạy đợt sau)`}
      </div>
      <div class="x2-btinh-group-scroll">
        <table class="data-table x2-btinh-group-table">
          ${(kind === 'tinh')
            ? `<thead><tr>
                <th title="Kích thước thanh TRƯỚC khi bào (trong phiếu xuất)">K.thước vào</th>
                <th class="text-right" title="Tổng số thanh của kích thước này còn lại trong phiếu">SL vào</th>
                <th title="Kích thước SAU khi bào — nhập 1 dòng, VD 1250x20x5">KT sau bào</th>
                <th title="Số thanh ĐẠT của dòng này">SL đạt</th>
                <th title="Số thanh LỖI nhập tay">SL lỗi</th>
                <th title="Số thanh TÓP (hao hụt)">Tóp</th>
                <th title="Số thanh Loại hẳn">Loại hẳn</th>
                <th class="text-right" title="Tồn = tổng − Đạt − Lỗi − Tóp − Khác — phần CHƯA LÀM còn ở trong phiếu">Tồn</th>
              </tr></thead>`
            : `<thead><tr>
                <th title="Kích thước thanh TRƯỚC khi bào (kích thước chung của các thẻ đã chọn)">K.thước vào</th>
                <th class="text-right" title="Tổng số thanh LỖI còn lại của kích thước này">SL vào</th>
                <th title="Kích thước SAU khi bào (Dài × Rộng × Dày, mm)">K.thước sau bào</th>
                <th title="Số thanh ĐẠT của phần ĐÃ CHẠY đợt này">SL đạt</th>
                <th title="Số thanh LỖI của phần ĐÃ CHẠY đợt này (nhập tay)">SL lỗi</th>
                <th class="text-right" title="Còn lại = SL vào − Đạt − Lỗi — phần CHƯA chạy vẫn ở tồn lỗi, chạy đợt sau">Còn lại</th>
              </tr></thead>`}
          <tbody>${rows}</tbody>
          ${(kind === 'tinh')
            ? `<tfoot><tr>
                <td><strong>Tổng</strong></td>
                <td class="text-right"><strong>${fmtThanh(tIn)}</strong></td>
                <td></td>
                <td><strong>${fmtThanh(tOk)}</strong></td>
                <td><strong>${fmtThanh(tErr)}</strong></td>
                <td><strong>${fmtThanh(tTop)}</strong></td>
                <td><strong>${fmtThanh(tOth)}</strong></td>
                <td class="text-right"><strong>${fmtThanh(tTon)}</strong></td>
              </tr></tfoot>`
            : `<tfoot><tr>
                <td><strong>Tổng</strong></td>
                <td class="text-right"><strong>${fmtThanh(tIn)}</strong></td>
                <td></td>
                <td><strong>${fmtThanh(tOk)}</strong></td>
                <td><strong>${fmtThanh(tErr)}</strong></td>
                <td class="text-right"><strong>${fmtThanh(tTon)}</strong></td>
              </tr></tfoot>`}
        </table>
      </div>`;
    initLucide();
  }
  // Cập nhật lại dòng TỔNG khi gõ (KHÔNG vẽ lại ô nhập → không mất con trỏ)
  function renderX2BaoTinhNumbers() {
    const groups = baoTinhGroups();
    const box = document.getElementById('x2-btinh-groups');
    const foot = (box && typeof box.querySelector === 'function') ? box.querySelector('tfoot') : null;
    const tds = (foot && typeof foot.querySelectorAll === 'function') ? foot.querySelectorAll('td') : null;
    if (!tds || tds.length < 4) return;
    const tIn = groups.reduce((s, g) => s + g.inQty, 0);
    const tOk = groups.reduce((s, g) => s + Math.min(Math.max(0, Math.round(Number(btinhOkDraft.get(g.key)) || 0)), g.inQty), 0);
    tds[1].innerHTML = `<strong>${fmtThanh(tIn)}</strong>`;
    tds[3].innerHTML = `<strong>${fmtThanh(tOk)}</strong>`;
    const dOf = (m, g) => Math.max(0, Math.round(Number(m.get(g.key)) || 0));
    const kindNow = baoTinhKindOf();
    // Nguồn phiếu xuất: 8 cột (Lỗi · Tóp · Khác · Tồn) — HẠ CẤP: 6 cột (Lỗi · Còn lại)
    if (tds.length >= 8 && kindNow === 'tinh') {
      const tErr = groups.reduce((s, g) => s + dOf(btinhErrDraft, g), 0);
      const tTop = groups.reduce((s, g) => s + dOf(btinhTopDraft, g), 0);
      const tOth = groups.reduce((s, g) => s + dOf(btinhOtherDraft, g), 0);
      const tTon = groups.reduce((s, g) => s + Math.max(0, g.inQty - (dOf(btinhOkDraft, g) + dOf(btinhErrDraft, g) + dOf(btinhTopDraft, g) + dOf(btinhOtherDraft, g))), 0);
      tds[4].innerHTML = `<strong>${fmtThanh(tErr)}</strong>`;
      tds[5].innerHTML = `<strong>${fmtThanh(tTop)}</strong>`;
      tds[6].innerHTML = `<strong>${fmtThanh(tOth)}</strong>`;
      tds[7].innerHTML = `<strong>${fmtThanh(tTon)}</strong>`;
    } else if (tds.length >= 6 && kindNow === 'ha_cap') {
      // Nhánh HẠ CẤP (6 cột): 2 ô Tổng cuối = Lỗi · Còn lại của lần chạy 1 phần
      const tErrHc = groups.reduce((s, g) => s + dOf(btinhErrDraft, g), 0);
      const tTonHc = groups.reduce((s, g) => s + Math.max(0, g.inQty - (dOf(btinhOkDraft, g) + dOf(btinhErrDraft, g))), 0);
      tds[4].innerHTML = `<strong>${fmtThanh(tErrHc)}</strong>`;
      tds[5].innerHTML = `<strong>${fmtThanh(tTonHc)}</strong>`;
    }
    if (kindNow === 'tinh' || kindNow === 'ha_cap') {
      // Cập nhật CÒN LẠI từng dòng (không vẽ lại bảng → giữ con trỏ ô nhập)
      groups.forEach(g => {
        const esc = (typeof CSS !== 'undefined' && CSS && typeof CSS.escape === 'function') ? CSS.escape(g.key) : String(g.key).replace(/"/g, '\\"');
        const row = (typeof box.querySelector === 'function') ? box.querySelector(`tr[data-btinh-row="${esc}"]`) : null;
        const tonEl = row && typeof row.querySelector === 'function' ? row.querySelector('.x2-btinh-ton') : null;
        if (tonEl) {
          const v = Math.max(0, g.inQty - (dOf(btinhOkDraft, g) + dOf(btinhErrDraft, g) + dOf(btinhTopDraft, g) + dOf(btinhOtherDraft, g)));
          tonEl.textContent = fmtThanh(v);
        }
      });
    }
  }

  // Ô TỔNG KẾT (tự tính): tổng thanh vào · tổng đạt · tỷ lệ đạt · thể tích đạt (tính theo TỪNG dòng
  // với kích thước SAU BÀO riêng) · nguồn.
  // Nguồn phiếu + HẠ CẤP: hiện thêm Lỗi · Còn lại (phần CHƯA chạy vẫn ở tồn).
  function renderX2BaoTinhCalc() {
    const box = document.getElementById('x2-btinh-calc');
    if (!box) return;
    const kind = baoTinhKindOf();
    const groups = baoTinhGroups();
    const tIn = groups.reduce((s, g) => s + g.inQty, 0);
    const isBt = (kind === 'bao_thanh');
    const btEditing = isBt && state.x2BaoTinhEditId ? baoTinhRecOf(state.x2BaoTinhEditId) : null;
    // 'Bào thanh' → ĐẠT đọc LIVE từ QC (lượt đang sửa); lượt mới = 0 (chờ QC)
    const tOk = isBt
      ? ((btEditing && btEditing.kind === 'bao_thanh') ? baoTinhQtyOkOf(btEditing) : 0)
      : groups.reduce((s, g) => s + Math.min(Math.max(0, Math.round(Number(btinhOkDraft.get(g.key)) || 0)), g.inQty), 0);
    const okPct = tIn > 0 ? (tOk / tIn) * 100 : null;
    // Thể tích đạt: cộng theo TỪNG dòng (mỗi dòng 1 kích thước sau bào riêng)
    let volOk = 0;
    let volAny = false;
    groups.forEach(g => {
      const o = (isBt && g.outDims && g.outDims.length === 3) ? g.outDims : baoTinhOutDimsOf(g.key);
      if (!(o[0] > 0 && o[1] > 0 && o[2] > 0)) return;
      volAny = true;
      const q = Math.min(Math.max(0, Math.round(Number(btinhOkDraft.get(g.key)) || 0)), g.inQty);
      volOk += q * unitVolOf(o[0], o[1], o[2]);
    });
    const kindTxt = kind === 'bao_thanh'
      ? '<strong style="color:#b45309;">bào thanh (đầu vào Ép Ván / thanh lỗi · đạt LINK từ QC)</strong>'
      : kind === 'ha_cap'
        ? '<strong style="color:#b45309;">thanh lỗi (hạ cấp)</strong>'
        : '<strong style="color:#0f766e;">PHIẾU XUẤT KHO mục đích Bào Tinh (qua Sấy 2)</strong>';
    // Nguồn phiếu + HẠ CẤP: còn Lỗi · (Tóp · Khác chỉ nguồn phiếu) · CÒN LẠI (phần CHƯA chạy)
    const nOf = (m, g) => Math.max(0, Math.round(Number(m.get(g.key)) || 0));
    const isNoteRows = (kind === 'tinh');
    const hasErrRows = (kind !== 'bao_thanh');    // tinh lẫn ha_cap đều nhập được Lỗi
    const tErr2 = hasErrRows ? groups.reduce((s, g) => s + nOf(btinhErrDraft, g), 0) : 0;
    const tTop2 = isNoteRows ? groups.reduce((s, g) => s + nOf(btinhTopDraft, g), 0) : 0;
    const tOth2 = isNoteRows ? groups.reduce((s, g) => s + nOf(btinhOtherDraft, g), 0) : 0;
    const tTon2 = hasErrRows ? groups.reduce((s, g) => s + Math.max(0, g.inQty - (nOf(btinhOkDraft, g) + nOf(btinhErrDraft, g) + nOf(btinhTopDraft, g) + nOf(btinhOtherDraft, g))), 0) : 0;
    box.innerHTML = `
      <span class="x2-ong-calc-item x2-ong-calc-in" title="Tổng số thanh của các phiếu đã chọn (cộng cả các hàng tự nhập)"><span class="x2-ong-calc-label">Tổng vào:</span><strong>${fmtThanh(tIn)} thanh</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="Tổng SL thanh ĐẠT đã nhập trong bảng tổng hợp"><span class="x2-ong-calc-label">Đạt:</span><strong>${fmtThanh(tOk)} thanh</strong></span>
      ${hasErrRows ? `
      <span class="x2-ong-calc-item" title="SL thanh LỖI nhập tay của dòng"><span class="x2-ong-calc-label">Lỗi:</span><strong>${fmtThanh(tErr2)} thanh</strong></span>` : ''}
      ${isNoteRows ? `
      <span class="x2-ong-calc-item" title="SL thanh TÓP (hao hụt) — vào tồn trung gian chờ xử lý"><span class="x2-ong-calc-label">Tóp:</span><strong>${fmtThanh(tTop2)} thanh</strong></span>
      <span class="x2-ong-calc-item" title="SL thanh Loại hẳn — vào tồn trung gian chờ xử lý"><span class="x2-ong-calc-label">Loại hẳn:</span><strong>${fmtThanh(tOth2)} thanh</strong></span>` : ''}
      ${hasErrRows ? `
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Còn lại = SL vào − Đạt − Lỗi − Tóp − Khác — phần CHƯA CHẠY vẫn ở tồn (phiếu hoặc cỡ lỗi), chạy đợt sau"><span class="x2-ong-calc-label">Còn lại:</span><strong>${fmtThanh(tTon2)} thanh</strong></span>` : ''}
      <span class="x2-ong-calc-item" title="Tỷ lệ đạt = tổng thanh đạt ÷ tổng thanh vào (SL thanh lỗi tự tính chỉ hiện ở bảng lịch sử)"><span class="x2-ong-calc-label">Tỷ lệ đạt:</span><strong>${okPct == null ? '—' : `${fmtRatio(okPct)}%`}</strong></span>
      <span class="x2-ong-calc-item" title="Thể tích thanh ĐẠT: cộng theo TỪNG dòng, mỗi dòng dùng kích thước SAU BÀO của nó"><span class="x2-ong-calc-label">Thể tích đạt:</span><strong>${volAny ? `${(Math.round(volOk * 10000) / 10000).toFixed(4)} m³` : '—'}</strong></span>
      <span class="x2-ong-calc-item" title="Nguồn thanh của lượt bào này"><span class="x2-ong-calc-label">Nguồn:</span>${kindTxt}</span>`;
  }

  // Vẽ 4 trường của "Bào thanh": Chọn thanh đầu vào · Số lượng · Đầu ra · SL đạt (từ QC)
  function renderX2BaoThanhForm() {
    const inItem = baoTinhBaoThanhInItem();
    const outItem = baoTinhBaoThanhOutItem();
    const inText = document.getElementById('x2-btinh-bt-in-text');
    if (inText) {
      inText.textContent = inItem
        ? `${comboLabel({ d: inItem.dims[0], r: inItem.dims[1], t: inItem.dims[2] })} · ${inItem.cls}`
        : 'Chọn thanh đầu vào';
    }
    const inCount = document.getElementById('x2-btinh-bt-in-count');
    if (inCount) inCount.textContent = inItem ? `còn ${fmtThanh(inItem.remaining)}/${fmtThanh(inItem.total)}` : 'Chưa chọn';
    const outText = document.getElementById('x2-btinh-bt-out-text');
    if (outText) {
      outText.textContent = outItem
        ? comboLabel({ d: outItem.dims[0], r: outItem.dims[1], t: outItem.dims[2] })
        : 'Chọn kích thước đầu ra';
    }
    const hint = document.getElementById('x2-btinh-bt-qty-hint');
    if (hint) {
      hint.textContent = inItem
        ? `Tối đa ${fmtThanh(inItem.remaining)} thanh (còn lại của nguồn)`
        : 'Chọn thanh đầu vào trước';
    }
    // Ô SỐ LƯỢNG ĐẠT — LINK LIVE từ tab QC ("Kiểm thanh" — thẻ Kiểm Sau Sản Xuất)
    const okEl = document.getElementById('x2-btinh-bt-ok');
    const okHint = document.getElementById('x2-btinh-bt-ok-hint');
    const editing = state.x2BaoTinhEditId ? baoTinhRecOf(state.x2BaoTinhEditId) : null;
    if (okEl) {
      if (editing && editing.kind === 'bao_thanh' && outItem && String(editing.outSizeKey || '') === outItem.sizeKey) {
        const pend = baoTinhPendingOf(editing);
        okEl.value = fmtThanh(baoTinhQtyOkOf(editing));
        if (okHint) {
          okHint.textContent = pend > 0
            ? `Đã kiểm ${fmtThanh(baoTinhCheckedOf(editing))}/${fmtThanh(editing.inQty)} · lỗi ${fmtThanh(baoTinhQtyErrOf(editing))} · còn ${fmtThanh(pend)} chờ QC`
            : `Đã kiểm đủ · lỗi ${fmtThanh(baoTinhQtyErrOf(editing))} thanh`;
        }
      } else if (outItem) {
        const st = baoThanhOutSizeQcStats(outItem.sizeKey);
        okEl.value = '0';
        if (okHint) {
          okHint.textContent = st.total > 0
            ? `Cỡ này đã có ${fmtThanh(st.total)} thanh (đã kiểm ${fmtThanh(st.checked)} · còn ${fmtThanh(st.pending)} chờ QC)`
            : 'Lượt mới — số đạt tự cập nhật khi QC "Kiểm thanh" nhập kết quả cho cỡ này';
        }
      } else {
        okEl.value = '—';
        if (okHint) okHint.textContent = 'Chọn kích thước đầu ra để xem số đạt từ QC';
      }
    }
    renderBaoThanhInputList();
    renderBaoThanhOutList();
  }

  // Chuẩn hóa chuỗi TÌM NHANH: bỏ dấu + bỏ dấu phân cách nghìn
  // → gõ "1000" khớp "1.000", gõ "500" khớp "còn 500/1.000 thanh"
  function baoTinhSearchNorm(s) {
    return bulligNorm(s).replace(/(\d)\.(\d)/g, '$1$2');
  }
  // Danh sách THẺ nguồn đầu vào Bào thanh — 2 NHÓM: thanh BTP Ép Ván + thanh LỖI
  // do chính Bào thanh tạo ra (đọc LIVE từ tab QC): 2 dòng: kích thước · nguồn ·
  // "còn X/Y thanh" / chip nguồn + số tổng. KHÔNG lọc theo tuần — lọc 2 Ô KẾT HỢP
  // (ô chữ = kích thước/nguồn/loại · ô RIÊNG = CHỈ số lượng — điều kiện VÀ).
  function renderBaoThanhInputList() {
    const listEl = document.getElementById('x2-btinh-bt-in-list');
    if (!listEl) return;
    const head = `<div class="al-picker-head"><i data-lucide="calendar-range"></i> Nguồn đầu vào: <strong>thanh BTP Ép Ván</strong> + <strong>thanh lỗi Bào thanh</strong> (không lọc theo tuần)</div>`;
    const all = baoTinhInputPool();
    if (!all.length) {
      listEl.innerHTML = head +
        '<div class="al-empty">Chưa có nguồn nào — ghi lượt Ép Ván (khối "Ván Thô Tạo Ra") hoặc nhập kết quả QC ("Kiểm thanh") cho lượt Bào thanh (phần LỖI sẽ tự hiện ở đây).</div>';
      initLucide();
      return;
    }
    const qTxt = baoTinhSearchNorm(String((document.getElementById('x2-btinh-bt-in-search') || {}).value || '')).trim();
    const qQty = String((document.getElementById('x2-btinh-bt-in-qty-search') || {}).value || '').trim();
    // 2 ô LỌC KẾT HỢP (điều kiện VÀ): chữ (kích thước · nguồn · loại) ∧ số lượng (còn X/Y)
    const hits = all.filter(it =>
      (!qTxt || baoTinhSearchNorm(
        `${it.cls} ${it.location} ${comboLabel({ d: it.dims[0], r: it.dims[1], t: it.dims[2] })} ${it.sizeKey}`).includes(qTxt))
      && baoTinhQtyMatchVals([it.remaining, it.total], qQty));
    if (!hits.length) {
      const keys = [
        String((document.getElementById('x2-btinh-bt-in-search') || {}).value || '').trim(),
        String((document.getElementById('x2-btinh-bt-in-qty-search') || {}).value || '').trim()
      ].filter(Boolean).join(' · ');
      listEl.innerHTML = head + `<div class="al-empty">— Không tìm thấy thanh nào khớp "${escapeHTML(keys)}" —</div>`;
      initLucide();
      return;
    }
    listEl.innerHTML = head + hits.map(it => {
      const size = `${comboLabel({ d: it.dims[0], r: it.dims[1], t: it.dims[2] })} mm`;
      const on = String(it.id) === String(btinhBtIn);
      const dead = it.remaining <= 0;
      const main = `${it.cls} · ${size} · còn ${fmtThanh(it.remaining)}/${fmtThanh(it.total)} thanh`;
      const sub = `<span class="al-day-badge day-luuong" title="Nguồn thanh đầu vào">${escapeHTML(it.location)}</span>`
        + (it.used > 0 ? `<span class="al-day-badge day-k" title="Đã dùng trong cặp tuần này">đã dùng ${fmtThanh(it.used)}</span>` : '');
      return `<button type="button" class="al-card x2-btinh-card${on ? ' picked' : ''}${dead ? ' disabled' : ''}" data-btinh-bt-in="${escapeHTML(it.id)}" aria-pressed="${on ? 'true' : 'false'}"${dead ? ' aria-disabled="true"' : ''} title="${escapeHTML(main)}">
        <span class="al-card-body">
          <span class="al-card-main">${escapeHTML(main)}</span>
          <span class="al-card-sub">${sub}</span>
        </span>
      </button>`;
    }).join('');
    initLucide();
  }
  // Dropdown nổi CỠ ĐẦU RA — chỉ hiện cỡ thoả Rộng_vào × Dày_vào > Rộng_ra × Dày_ra
  function renderBaoThanhOutList() {
    const listEl = document.getElementById('x2-btinh-bt-out-list');
    if (!listEl) return;
    const inItem = baoTinhBaoThanhInItem();
    const inDims = inItem ? inItem.dims : null;
    const head = document.getElementById('x2-btinh-bt-out-head');
    if (head) {
      head.textContent = inDims
        ? `Cỡ hợp lệ: Rộng × Dày đầu vào ${inDims[1]}×${inDims[2]} > Rộng × Dày đầu ra`
        : 'Chưa chọn thanh đầu vào — đang hiện tất cả cỡ';
    }
    const cands = baoThanhOutCandidates(inDims);
    if (!cands.length) {
      listEl.innerHTML = '<div class="al-empty">— Không có cỡ nào nhỏ hơn kích thước đầu vào — chọn thanh đầu vào khác hoặc bấm "Thêm" —</div>';
      return;
    }
    listEl.innerHTML = cands.map(o => {
      const on = String(o.sizeKey) === String(btinhBtOut);
      const main = `${comboLabel({ d: o.dims[0], r: o.dims[1], t: o.dims[2] })} mm`;
      const sub = `<span class="al-day-badge day-luuong" title="Rộng × Dày đầu ra">R×D ${o.dims[1]}×${o.dims[2]}</span>`
        + (o.isDefault ? '' : '<span class="al-day-badge day-ext" title="Cỡ do người dùng khai báo thêm">tự thêm</span>');
      return `<button type="button" class="al-card x2-btinh-card${on ? ' picked' : ''}" data-btinh-bt-out="${escapeHTML(o.sizeKey)}" aria-pressed="${on ? 'true' : 'false'}" title="${escapeHTML(main)}">
        <span class="al-card-body">
          <span class="al-card-main">${escapeHTML(main)}</span>
          <span class="al-card-sub">${sub}</span>
        </span>
      </button>`;
    }).join('');
    initLucide();
  }

  // ─── TRẠNG THÁI FORM "BÀO THANH" (chọn đầu vào / đầu ra) ───────
  let btinhBtIn = '';    // id thẻ nguồn đầu vào đang chọn ('p:…' Ép Ván / 'd:…' lỗi)
  let btinhBtOut = '';   // sizeKey cỡ ĐẦU RA đang chọn
  function baoTinhBaoThanhInItem() {
    if (!btinhBtIn) return null;
    return baoTinhInputPool().find(x => x.id === btinhBtIn) || null;
  }
  function baoTinhBaoThanhOutItem() {
    if (!btinhBtOut) return null;
    return baoThanhOutList().find(x => x.sizeKey === btinhBtOut) || null;
  }
  function baoTinhBaoThanhQtyIn() {
    const el = document.getElementById('x2-btinh-bt-qty');
    const v = Number((el && el.value) || 0);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  function setBaoThanhInput(id) {
    btinhBtIn = String(id || '');
    const panel = document.getElementById('x2-btinh-bt-in-picker');
    if (panel) panel.hidden = true;
    const btn = document.getElementById('x2-btinh-bt-in-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    renderX2BaoThanhForm();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
  }
  function setBaoThanhOut(sizeKey) {
    btinhBtOut = String(sizeKey || '');
    const panel = document.getElementById('x2-btinh-bt-out-picker');
    if (panel) panel.hidden = true;
    const btn = document.getElementById('x2-btinh-bt-out-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    renderX2BaoThanhForm();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
  }
  function toggleBaoThanhInputPicker() {
    const panel = document.getElementById('x2-btinh-bt-in-picker');
    if (!panel) return false;
    if (panel.hidden) x2FloatShow('x2-btinh-bt-in-picker', 'x2-btinh-bt-in-btn', renderBaoThanhInputList);
    else x2FloatHide('x2-btinh-bt-in-picker', 'x2-btinh-bt-in-btn');
    return !panel.hidden;
  }
  function toggleBaoThanhOutPicker() {
    const panel = document.getElementById('x2-btinh-bt-out-picker');
    if (!panel) return false;
    if (panel.hidden) x2FloatShow('x2-btinh-bt-out-picker', 'x2-btinh-bt-out-btn', renderBaoThanhOutList);
    else x2FloatHide('x2-btinh-bt-out-picker', 'x2-btinh-bt-out-btn');
    return !panel.hidden;
  }

  function resetXuong2BaoTinhForm() {
    state.x2BaoTinhEditId = null;
    btinhPicked = [];
    btinhOkDraft.clear();
    btinhOutDraft.clear();
    btinhErrDraft.clear();
    btinhTopDraft.clear();
    btinhOtherDraft.clear();
    btinhOtherNoteDraft.clear();
    btinhOutRaw.clear();
    btinhBtIn = '';
    btinhBtOut = '';
    const d = document.getElementById('x2-btinh-date');
    if (d) d.value = '';
    syncX2ShiftField('x2-btinh-shift', 'Xưởng 2', '', isBaoTinhPos);
    const k = document.getElementById('x2-btinh-kind');
    if (k) k.value = 'tinh';
    const q = document.getElementById('x2-btinh-bt-qty');
    if (q) q.value = '';
    ['x2-btinh-picker', 'x2-btinh-bt-in-picker', 'x2-btinh-bt-out-picker'].forEach(id => {
      const panel = document.getElementById(id);
      if (panel) panel.hidden = true;
    });
    syncX2BaoTinhKindRows(true);
    renderX2BaoTinhList();
    renderX2BaoThanhForm();
    renderX2BaoTinhGroups();
    syncX2BaoTinhEditBanner();
    renderX2BaoTinhCalc();
  }

  // ─── LƯU FORM BÀO TINH (THÊM / SỬA) ──────────────────────────
  function handleXuong2BaoTinhSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const kind = baoTinhKindOf();
    if (!BAO_TINH_KINDS.some(k => k.id === kind)) { showToast('Hãy chọn Loại bào!', 'error'); return; }

    const dateVal = (document.getElementById('x2-btinh-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày bào không được để trống!', 'error'); return; }

    // ── NGUỒN THANH ───────────────────────────────────────────────
    // 'tinh' / 'ha_cap' → các THẺ đã chọn, gộp theo KÍCH THƯỚC CHUNG (không chia phân loại)
    // 'bao_thanh'      → 1 cặp (Chọn thanh đầu vào → Đầu ra); ĐẠT đọc LIVE từ tab QC
    let defectKey = '', defectDims = [], inDims = [];
    let btInItem = null, btOutItem = null;
    if (kind === 'bao_thanh') {
      btInItem = baoTinhBaoThanhInItem();
      btOutItem = baoTinhBaoThanhOutItem();
      if (!btInItem) { showToast('Bấm "Chọn thanh đầu vào" rồi chọn 1 cỡ thanh đem bào!', 'error'); return; }
      const qtyIn = baoTinhBaoThanhQtyIn();
      if (qtyIn <= 0) { showToast('Nhập SỐ LƯỢNG thanh đem bào (lớn hơn 0)!', 'error'); return; }
      if (qtyIn > btInItem.remaining) {
        showToast(`Số lượng vượt phần CÒN LẠI của nguồn (còn ${fmtThanh(btInItem.remaining)}/${fmtThanh(btInItem.total)} thanh) — kiểm tra lại!`, 'error');
        return;
      }
      if (!btOutItem) { showToast('Bấm "Đầu ra" rồi chọn cỡ thanh SAU khi bào!', 'error'); return; }
      if (!baoTinhBaoThanhOutCandidatesOk(btInItem.dims, btOutItem.sizeKey)) {
        showToast('Cỡ đầu ra phải NHỎ HƠN kích thước đầu vào (Rộng × Dày đầu vào > Rộng × Dày đầu ra)!', 'error');
        return;
      }
    } else {
      const picked = btinhPicked.slice();
      if (!picked.length) {
        showToast(kind === 'ha_cap'
          ? 'Bấm "Chọn thanh lỗi" rồi chọn (các) cỡ thanh lỗi cần hạ cấp!'
          : 'Bấm "Chọn thanh nan" rồi chọn (các) thẻ thanh cần bào!', 'error');
        return;
      }
      const all = baoTinhCandidates().filter(c => picked.includes(String(c.id)));
      if (!all.length) { showToast('Không tìm thấy thẻ thanh đã chọn — chọn lại giúp!', 'error'); return; }
    }

    // BẢNG TỔNG HỢP: mỗi dòng → KÍCH THƯỚC SAU BÀO + SL thanh ĐẠT
    // SL thanh LỖI = vào − đạt (tự tính, chỉ hiện ở bảng lịch sử)
    const groups = baoTinhGroups();
    const plans = [];
    let skipped = 0;
    const exId = state.x2BaoTinhEditId || null;   // lượt đang sửa → kho NoteSizeRows cộng lại phần cũ
    if (kind === 'bao_thanh') {
      // 1 LƯỢT = 1 cặp (đầu vào → đầu ra). qtyOk/qtyErr KHÔNG lưu cứng —
      // đọc LIVE từ tab QC ("Kiểm thanh") qua getBaoTinhQcAlloc().
      plans.push({ g: groups[0], outDims: btOutItem.dims, qtyOk: 0, qtyErr: 0 });
    } else {
      if (!groups.length) { showToast('Chưa có số liệu để lưu — kiểm tra kích thước/số lượng thanh!', 'error'); return; }
      for (const g of groups) {
        const out = baoTinhOutDimsOf(g.key);
        // ── NGUỒN PHIẾU XUẤT (kind 'tinh'): Đạt · Lỗi · Tóp · Khác NHẬP TAY ──
        // Số RÚT khỏi phiếu = Đạt + Lỗi + Tóp + Khác · Tồn = vào − số rút (ở lại phiếu)
        if (kind === 'tinh') {
          const n = (m) => Math.max(0, Math.round(Number(m.get(g.key)) || 0));
          const okRaw = n(btinhOkDraft), errRaw = n(btinhErrDraft), topRaw = n(btinhTopDraft), othRaw = n(btinhOtherDraft);
          const taken = okRaw + errRaw + topRaw + othRaw;
          if (taken <= 0 && !(out[0] > 0)) { skipped++; continue; }
          if (!g.sizeKey || g.inQty <= 0) {
            showToast('Có dòng chưa nhập đủ KÍCH THƯỚC TRƯỚC BÀO hoặc SỐ LƯỢNG — kiểm tra bảng tổng hợp!', 'error');
            return;
          }
          if (taken <= 0) {
            showToast(`Kích thước ${g.sizeKey}: chưa nhập số liệu (Đạt/Lỗi/Tóp/Khác) — nhập rồi bấm Lưu!`, 'error');
            return;
          }
          if (taken > g.inQty) {
            showToast(`Kích thước ${g.sizeKey}: tổng Đạt+Lỗi+Tóp+Khác (${fmtThanh(taken)}) vượt SL vào (${fmtThanh(g.inQty)}) — kiểm tra lại!`, 'error');
            return;
          }
          if (!(out[0] > 0 && out[1] > 0 && out[2] > 0)) {
            showToast(`Kích thước ${g.sizeKey}: nhập KÍCH THƯỚC SAU BÀO (VD 1250x20x5) cho dòng này!`, 'error');
            return;
          }
          // Phân bổ FIFO số rút vào các PHIẾU đã chọn (phiếu cũ trước, trong phiếu theo lô)
          const alloc = khoNoteAllocate(g.noteIds || [], g.sizeKey, taken, exId);
          if (!alloc.ok) {
            showToast(`Kích thước ${g.sizeKey}: các phiếu đã chọn không đủ ${fmtThanh(taken)} thanh (còn ${fmtThanh(alloc.left)}) — chọn thêm phiếu hoặc giảm số liệu!`, 'error');
            return;
          }
          plans.push({
            g, outDims: out, qtyOk: okRaw, qtyErr: errRaw,
            qtyTop: topRaw, qtyOther: othRaw,
            otherNote: btinhOtherNoteDraft.get(g.key) || '',
            taken, alloc
          });
          continue;
        }
        // ── HẠ CẤP: ĐẠT + LỖI nhập tay = số ĐEM CHẠY đợt này; phần còn lại giữ ở tồn
        // (CHẠY 1 PHẦN — trước đây thiếu ô lỗi nên luôn ôm trọn cả cỡ) ──
        const okRaw = Math.round(Math.max(0, Number(btinhOkDraft.get(g.key)) || 0));
        const errRaw = Math.round(Math.max(0, Number(btinhErrDraft.get(g.key)) || 0));
        const takeHc = okRaw + errRaw;
        if (takeHc <= 0 && !(out[0] > 0 || out[1] > 0 || out[2] > 0)) { skipped++; continue; }
        if (!g.sizeKey || g.inQty <= 0) {
          showToast('Có dòng chưa nhập đủ KÍCH THƯỚC TRƯỚC BÀO hoặc SỐ LƯỢNG — kiểm tra bảng tổng hợp!', 'error');
          return;
        }
        if (takeHc <= 0) {
          showToast(`Kích thước ${g.sizeKey}: nhập SL thanh ĐẠT + SL thanh LỖI của đợt này (chưa chạy hết thì để phần CÒN LẠI lại) rồi bấm Lưu!`, 'error');
          return;
        }
        if (takeHc > g.inQty) {
          showToast(`Kích thước ${g.sizeKey}: Đạt + Lỗi (${fmtThanh(takeHc)}) vượt tồn lỗi còn lại (${fmtThanh(g.inQty)}) — kiểm tra lại!`, 'error');
          return;
        }
        if (!(out[0] > 0 && out[1] > 0 && out[2] > 0)) {
          showToast(`Kích thước ${g.sizeKey}: nhập đủ KÍCH THƯỚC SAU BÀO (Dài × Rộng × Dày) cho dòng này!`, 'error');
          return;
        }
        plans.push({ g, outDims: out, qtyOk: okRaw, qtyErr: errRaw, taken: takeHc });
      }
      if (!plans.length) {
        showToast('Chưa nhập số liệu cho dòng nào — nhập KÍCH THƯỚC SAU BÀO + SL thanh ĐẠT rồi bấm Lưu!', 'error');
        return;
      }
      if (state.x2BaoTinhEditId && plans.length > 1) {
        showToast('Đang SỬA 1 lượt — chỉ nhập số liệu cho đúng dòng của lượt đó!', 'error');
        return;
      }
    }

    // NGƯỜI BÀO + THỜI GIAN: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí Bào tinh / Bào thanh)
    const shiftIdx = x2ShiftValueOf('x2-btinh-shift');
    const snap = hrBaoTinhSnapshot(dateVal, shiftIdx);
    const recOfGroup = (plan) => {
      const g = plan.g;
      const outDims = plan.outDims;                                  // KÍCH THƯỚC SAU BÀO của RIÊNG dòng này
      const unitVol = unitVolOf(outDims[0], outDims[1], outDims[2]);
      const outSizeKey = dimKeyOf(outDims[0], outDims[1], outDims[2]);
      const isBt = (kind === 'bao_thanh');
      const isNote = (kind === 'tinh' && plan.alloc);   // nguồn = PHIẾU XUẤT KHO
      // ── NGUỒN PHIẾU XUẤT: sources = lô được phân bổ FIFO trong phiếu (link
      //    planning/đối chiếu) · noteUses = số rút theo (phiếu, lô) ──
      const allocLots = isNote ? plan.alloc.lots : [];
      const first = isNote ? (allocLots[0] || null) : ((g.sources || []).filter(s => kind === 'tinh')[0] || null);
      const defect = kind === 'ha_cap' ? baoTinhDefectStockOf(g.sizeKey) : null;
      const taken = plan.taken || 0;   // tinh = Đạt+Lỗi+Tóp+Khác · ha_cap = Đạt+Lỗi (số đem chạy)
      return {
        date: dateVal,
        week: materialWeekLabel(dateVal),
        kind,
        // Nguồn (kèm snapshot phòng khi lô/cỡ bị xóa)
        sources: isNote
          ? allocLots.map(l => ({ batchId: l.batchId, code: l.code || '', location: l.location || '', dims: l.dims, qty: l.qty }))
          : (g.sources || []).filter(s => kind === 'tinh').map(s => ({
              batchId: s.id, code: s.code || '', location: s.location || '', dims: s.dims, qty: Number(s.qty) || 0
            })),
        // SỐ RÚT khỏi phiếu xuất theo từng (phiếu, lô, kích thước) — tồn phiếu tính từ đây
        noteUses: isNote ? plan.alloc.uses : [],
        batchId: first ? first.batchId || first.id : '',
        batchCode: first ? (first.code || '') : '',
        batchLocation: first ? (first.location || '') : '',
        batchDims: first ? first.dims : [],
        batchQty: first ? (Number(first.qty) || 0) : 0,
        defectKey: kind === 'ha_cap' ? g.sizeKey : '',
        defectDims: defect ? defect.dims : (kind === 'ha_cap' ? g.dims : []),
        // 'bao_thanh': nguồn = thanh BTP Ép Ván ('press') hoặc thanh LỖI của chính
        // Bào thanh ('defect') — nhớ đúng nhóm nguồn người dùng vừa chọn
        inSource: isBt ? ((btInItem && btInItem.inSource) || 'press') : '',
        inDims: isBt ? (btInItem ? btInItem.dims : []) : [],
        manualRowId: '',
        // Số thanh RÚT khỏi nguồn của dòng (phiếu: Đạt+Lỗi+Tóp+Khác; hạ cấp: Đạt+Lỗi = số đem chạy)
        inQty: isBt ? baoTinhBaoThanhQtyIn() : ((isNote || kind === 'ha_cap') ? taken : g.inQty),
        inSizeKey: isBt ? (btInItem ? btInItem.sizeKey : '') : g.sizeKey,
        // Kết quả — 'bao_thanh' để 0 (ĐẠT/LỖI đọc LIVE từ tab QC "Kiểm thanh")
        outDims,
        outSizeKey,
        unitVol,
        qtyOk: isBt ? 0 : plan.qtyOk,
        qtyErr: isBt ? 0 : plan.qtyErr,   // phiếu: NHẬP TAY · hạ cấp: NHẬP TAY (đợt chạy 1 phần)
        // TÓP / KHÁC + ghi chú loại khác — chỉ nguồn phiếu xuất (tồn trung gian chờ xử lý)
        qtyTop: isNote ? (plan.qtyTop || 0) : 0,
        qtyOther: isNote ? (plan.qtyOther || 0) : 0,
        otherNote: isNote ? (plan.otherNote || '') : '',
        volumeOk: isBt ? 0 : Math.round(plan.qtyOk * unitVol * 10000) / 10000,
        worker: snap.worker, workTime: snap.workTime,
        workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
        shiftIdx: shiftIdx == null ? undefined : shiftIdx
      };
    };

    if (state.x2BaoTinhEditId) {
      const rec = baoTinhRecOf(state.x2BaoTinhEditId);
      if (!rec) { showToast('Không tìm thấy lượt bào tinh cần sửa!', 'error'); return; }
      Object.assign(rec, recOfGroup(plans[0]), { updatedAt: new Date().toISOString() });
      saveXuong2BaoTinh();
      showToast('Đã cập nhật lượt bào tinh!', 'success');
    } else {
      state.xuong2BaoTinhRecords = state.xuong2BaoTinhRecords || [];
      plans.forEach((plan, i) => {
        state.xuong2BaoTinhRecords.push({
          id: 'x2btinh-' + Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 7),
          ...recOfGroup(plan),
          createdAt: new Date().toISOString(),
          // updatedAt: mốc để đồng bộ 2 chiều biết bản nào MỚI HƠN (thiếu mốc thì
          // máy khác sửa xong cũng không thể thắng — xem js/cloud.js recCompare)
          updatedAt: new Date().toISOString()
        });
      });
      saveXuong2BaoTinh();
      const doneMsg = (kind === 'bao_thanh')
        ? `Đã ghi lượt Bào thanh: ${fmtThanh(plans[0].g.inQty)} thanh ${btInItem ? btInItem.sizeKey : ''} → ${btOutItem ? btOutItem.sizeKey : ''} (số ĐẠT sẽ tự cập nhật từ tab QC "Kiểm thanh")!`
        : `Đã ghi ${plans.length} lượt bào tinh (${plans.reduce((s, p) => s + p.qtyOk, 0).toLocaleString('vi-VN')} thanh đạt)` +
          (skipped ? ` · bỏ qua ${skipped} kích thước chưa nhập SL đạt` : '') + '!';
      showToast(doneMsg, 'success');
    }
    resetXuong2BaoTinhForm();
    renderX2BaoTinhCard();
  }

  // ─── SỬA / XÓA LƯỢT BÀO TINH (bảng lịch sử) ──────────────────
  function editXuong2BaoTinh(id) {
    if (!requireEditPermission()) return;
    const rec = baoTinhRecOf(id);
    if (!rec) return;
    state.x2BaoTinhEditId = id;
    btinhPicked = [];
    btinhOkDraft.clear();
    btinhOutDraft.clear();
    btinhErrDraft.clear();
    btinhTopDraft.clear();
    btinhOtherDraft.clear();
    btinhOtherNoteDraft.clear();
    btinhOutRaw.clear();
    btinhBtIn = '';
    btinhBtOut = '';
    const k = document.getElementById('x2-btinh-kind');
    if (k) k.value = rec.kind || 'tinh';
    const d = document.getElementById('x2-btinh-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-btinh-shift', 'Xưởng 2', rec.date || '', isBaoTinhPos);
    const sh = document.getElementById('x2-btinh-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
    // Nguồn: chọn lại ĐÚNG thẻ của lượt này (PHIẾU XUẤT / cỡ thanh lỗi)
    if (rec.kind === 'tinh') {
      if (Array.isArray(rec.noteUses) && rec.noteUses.length) {
        // Phiếu mới: chọn lại các PHIẾU mà lượt này đã rút số liệu
        const noteIds = [...new Set(rec.noteUses.map(u => String(u.noteId)))];
        btinhPicked = noteIds.filter(id2 => baoTinhCandidates().some(c => String(c.id) === id2));
        if (!btinhPicked.length) btinhPicked = noteIds;   // phiếu đã hết tồn → vẫn chọn để sửa
      } else {
        // Dữ liệu cũ: nguồn = lô ở Kho
        const srcs = Array.isArray(rec.sources) && rec.sources.length ? rec.sources : (rec.batchId ? [{ batchId: rec.batchId }] : []);
        btinhPicked = srcs.map(s => String(s.batchId)).filter(Boolean);
      }
    } else if (rec.kind === 'ha_cap') {
      btinhPicked = rec.defectKey ? [String(rec.defectKey)] : [];
    } else if (rec.kind === 'bao_thanh') {
      // 'bao_thanh': khôi phục nguồn đầu vào + cỡ đầu ra + số lượng
      const src = String(rec.inSource || '');
      const inKey = String(rec.inSizeKey || '');
      const pref = src === 'press' ? 'p:' : (src === 'defect' ? 'd:' : '');
      if (pref && inKey) btinhBtIn = pref + inKey;
      btinhBtOut = String(rec.outSizeKey || '');
      const q = document.getElementById('x2-btinh-bt-qty');
      if (q) q.value = rec.inQty ? String(rec.inQty) : '';
    }
    // KHÓA của dòng: Bào thanh = 'bt-cur' (1 cặp) · còn lại = kích thước chung (đầu vào)
    let rowKey = '';
    if (rec.kind === 'bao_thanh') {
      rowKey = 'bt-cur';
    } else {
      rowKey = String(rec.inSizeKey
        || dimKeyOf.apply(null, (Array.isArray(rec.inDims) && rec.inDims.length === 3 ? rec.inDims : (Array.isArray(rec.batchDims) && rec.batchDims.length === 3 ? rec.batchDims : rec.defectDims || []))) || '');
    }
    // SL thanh ĐẠT của dòng + KÍCH THƯỚC SAU BÀO của dòng (nhập theo dòng)
    if (rowKey && rec.kind !== 'bao_thanh') {
      btinhOkDraft.set(rowKey, Math.round(Number(rec.qtyOk) || 0));
      const outDims = Array.isArray(rec.outDims) ? rec.outDims : [];
      if (rec.kind === 'tinh') {
        // Nguồn phiếu: KT sau bào nhập 1 DÒNG + Lỗi / Tóp / Khác / ghi chú Khác
        btinhOutRaw.set(rowKey, outDims.length === 3 && outDims[0] > 0
          ? `${outDims[0]}x${outDims[1]}x${outDims[2]}` : '');
        if (Number(rec.qtyErr)) btinhErrDraft.set(rowKey, Math.round(Number(rec.qtyErr)));
        if (Number(rec.qtyTop)) btinhTopDraft.set(rowKey, Math.round(Number(rec.qtyTop)));
        if (Number(rec.qtyOther)) btinhOtherDraft.set(rowKey, Math.round(Number(rec.qtyOther)));
        if (rec.otherNote) btinhOtherNoteDraft.set(rowKey, String(rec.otherNote));
      } else {
        btinhOutDraft.set(rowKey, { d: outDims[0] || '', r: outDims[1] || '', t: outDims[2] || '' });
        // HẠ CẤP: khôi phục SL LỖI đã lưu (đợt chạy 1 phần) → cột "Còn lại" đúng khi sửa
        if (Number(rec.qtyErr)) btinhErrDraft.set(rowKey, Math.round(Number(rec.qtyErr)));
      }
    }
    syncX2BaoTinhKindRows(true);
    renderX2BaoTinhList();
    renderX2BaoThanhForm();
    renderX2BaoTinhGroups();
    renderX2BaoTinhCalc();
    syncX2BaoTinhEditBanner();
  }

  function deleteXuong2BaoTinh(id) {
    if (!requireEditPermission()) return;
    const rec = baoTinhRecOf(id);
    if (!rec) return;
    const d = baoTinhDisplay(rec);
    if (!confirm(`Xóa lượt bào tinh ngày ${formatDateDDMMYY(rec.date)} (${d.kindLabel} · ${baoTinhSourceText(rec, d)} · đạt ${fmtThanh(d.qtyOk)} + lỗi ${fmtThanh(d.qtyErr)} thanh)?`)) return;
    trackDeleted('xuong2BaoTinhRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2BaoTinhRecords = (state.xuong2BaoTinhRecords || []).filter(r => r.id !== id);
    if (state.x2BaoTinhEditId === id) resetXuong2BaoTinhForm();
    saveXuong2BaoTinh();
    renderX2BaoTinhCard();
    showToast('Đã xóa lượt bào tinh!', 'success');
  }

  function syncX2BaoTinhEditBanner() {
    const banner = document.getElementById('x2-btinh-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-btinh-edit-text');
    if (state.x2BaoTinhEditId) {
      const rec = baoTinhRecOf(state.x2BaoTinhEditId);
      if (txt) {
        txt.textContent = rec
          ? `Đang sửa lượt bào tinh ngày ${formatDateDDMMYY(rec.date)} — bấm "Lưu Lượt Bào Tinh" hoặc "Làm Mới Form" để thoát.`
          : 'Đang sửa lượt bào tinh.';
      }
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ bào tinh (form vẫn hiện để tiếp tục nhập)
  function toggleX2BaoTinhTable() {
    const wrap = document.getElementById('x2-btinh-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }

  // ─── THANH TIẾN ĐỘ: THANH LỖI CHỜ HẠ CẤP ─────────────────────
  function renderX2BaoTinhStockBar() {
    const bar = document.getElementById('x2-btinh-stock-bar');
    if (!bar) return;
    const stock = baoTinhDefectStock();
    const remain = stock.reduce((s, x) => s + x.remaining, 0);
    const total = stock.reduce((s, x) => s + x.total, 0);
    if (!total) {
      bar.innerHTML = `<span class="x2-stock-title" title="Thanh lỗi = SL thanh lỗi ghi ở các lượt Bào tinh (nguồn của Bào tinh hạ cấp)"><i data-lucide="alert-circle"></i> Thanh lỗi chờ hạ cấp: <strong>chưa có</strong></span>`;
    } else if (!remain) {
      bar.innerHTML = `<span class="x2-stock-title" title="Toàn bộ thanh lỗi đã được hạ cấp lại"><i data-lucide="check-circle-2"></i> Thanh lỗi chờ hạ cấp: <strong>đã hạ cấp hết ${fmtThanh(total)} thanh</strong></span>`;
    } else {
      const detail = stock.filter(x => x.remaining > 0)
        .map(x => `${comboLabel({ d: x.dims[0], r: x.dims[1], t: x.dims[2] })}: ${fmtThanh(x.remaining)}`)
        .join(' · ');
      bar.innerHTML = `<span class="x2-stock-title" title="Chi tiết theo cỡ — ${escapeHTML(detail)}"><i data-lucide="hourglass"></i> Thanh lỗi chờ hạ cấp: <strong>${fmtThanh(remain)} thanh</strong> · ${stock.filter(x => x.remaining > 0).length} cỡ</span>`;
    }
    initLucide();
  }

  // ─── BỘ LỌC KỲ: TUẦN / THÁNG / NĂM ────────────────────────────
  // DÙNG CHUNG cho dải ô "Thống kê nhanh" + bảng "Lịch Sử Bào Tinh".
  // Trạng thái thuần UI (KHÔNG đồng bộ mây/backup) — mẫu bamboo_tracker_pv_chart_mode_v1.
  const X2_BTINH_FILTER_KEY = 'bamboo_tracker_x2_btinh_filter_v1';
  let btinhFilter = { mode: 'week', key: '' };   // mode 'week'|'month'|'year' · key 'YYYY-Wnn'|'YYYY-MM'|'YYYY'
  let btinhFilterLoaded = false;
  // Khóa kỳ theo NGÀY THAM CHIẾU (mặc định hôm nay)
  function btinhFilterPeriodKey(mode, refDate) {
    const d = String(refDate || todayISO());
    if (mode === 'month') return d.slice(0, 7);
    if (mode === 'year') return d.slice(0, 4);
    const m = getISOWeekString(d).match(/Tuần\s*(\d+)/i);
    return m ? `${d.slice(0, 4)}-W${String(Number(m[1])).padStart(2, '0')}` : '';
  }
  function loadX2BaoTinhFilter() {
    if (btinhFilterLoaded) return;
    btinhFilterLoaded = true;
    try {
      const raw = localStorage.getItem(X2_BTINH_FILTER_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      if (obj && ['week', 'month', 'year'].includes(obj.mode) && obj.key) {
        btinhFilter = { mode: obj.mode, key: String(obj.key) };
      }
    } catch (e) { /* localStorage lỗi → giữ mặc định */ }
    if (!btinhFilter.key) btinhFilter.key = btinhFilterPeriodKey('week');
  }
  function saveX2BaoTinhFilter() {
    try { localStorage.setItem(X2_BTINH_FILTER_KEY, JSON.stringify(btinhFilter)); } catch (e) { /* bỏ qua */ }
  }
  // Khoảng ngày của 1 tuần ISO ('2026-W39' → '21/09/2026 – 27/09/2026')
  function isoWeekRangeLabel(key) {
    const m = /^(\d{4})-W(\d{2})$/.exec(String(key || ''));
    if (!m) return '';
    const wn = Number(m[2]);
    const jan1 = new Date(Date.UTC(Number(m[1]), 0, 4));
    const dow = jan1.getUTCDay() || 7;
    const start = new Date(jan1);
    start.setUTCDate(jan1.getUTCDate() - dow + 1 + (wn - 1) * 7);
    const end = new Date(start); end.setUTCDate(start.getUTCDate() + 6);
    const f = d => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    return `${f(start)} – ${f(end)}`;
  }
  // Nhãn kỳ đang lọc
  function btinhFilterLabel() {
    const k = String(btinhFilter.key || '');
    if (btinhFilter.mode === 'month') return `Tháng ${Number(k.slice(5, 7))}/${k.slice(0, 4)}`;
    if (btinhFilter.mode === 'year') return `Năm ${k}`;
    const range = isoWeekRangeLabel(k);
    return `Tuần ${Number(k.slice(6) || 0)}${range ? ` (${range})` : ''}`;
  }
  // 1 ngày có nằm trong KỲ đang lọc không
  function btinhFilterHit(dateISO) {
    const d = String(dateISO || '');
    if (!d) return false;
    if (btinhFilter.mode === 'month') return d.slice(0, 7) === btinhFilter.key;
    if (btinhFilter.mode === 'year') return d.slice(0, 4) === btinhFilter.key;
    return btinhFilterPeriodKey('week', d) === btinhFilter.key;
  }
  function setX2BaoTinhFilterMode(mode) {
    if (!['week', 'month', 'year'].includes(mode) || btinhFilter.mode === mode) return;
    btinhFilter.mode = mode;
    // Đổi loại kỳ → chốt lại khóa theo NGÀY HÔM NAY
    btinhFilter.key = btinhFilterPeriodKey(mode);
    saveX2BaoTinhFilter();
    renderX2BaoTinhFilterBar();
    refreshX2BaoTinhPeriodViews();
  }
  // ‹ › nhảy ±1 kỳ
  function shiftX2BaoTinhFilter(dir) {
    const step = Number(dir) >= 0 ? 1 : -1;
    const k = String(btinhFilter.key || '');
    if (btinhFilter.mode === 'year') {
      const y = Number(k.slice(0, 4)) + step;
      if (!Number.isFinite(y) || y < 2000) return;
      btinhFilter.key = String(y);
    } else if (btinhFilter.mode === 'month') {
      const y = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7)) + step;
      const d = new Date(Date.UTC(y, mo - 1, 1));
      btinhFilter.key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    } else {
      const y = Number(k.slice(0, 4)), w = Number(k.slice(6, 8)) + step;
      if (w < 1) { const d = new Date(Date.UTC(y - 1, 11, 28)); btinhFilter.key = btinhFilterPeriodKey('week', d.toISOString().slice(0, 10)); }
      else if (w > 53) btinhFilter.key = `${y + 1}-W01`;
      else btinhFilter.key = `${y}-W${String(w).padStart(2, '0')}`;
    }
    saveX2BaoTinhFilter();
    renderX2BaoTinhFilterBar();
    refreshX2BaoTinhPeriodViews();
  }
  // Vẽ thanh bộ lọc + thanh tiêu đề bảng
  function renderX2BaoTinhFilterBar() {
    const bar = document.getElementById('x2-btinh-period-bar');
    if (!bar) return;
    const btn = mode => `<button type="button" class="x2-period-btn${btinhFilter.mode === mode ? ' active' : ''}" data-x2-btinh-period="${mode}">${mode === 'week' ? 'Tuần' : (mode === 'month' ? 'Tháng' : 'Năm')}</button>`;
    bar.innerHTML = `
      <button type="button" class="btn btn-outline btn-icon btn-sm" data-x2-btinh-period-dir="-1" title="Kỳ trước"><i data-lucide="chevron-left"></i></button>
      <div class="x2-period-btns">${btn('week')}${btn('month')}${btn('year')}</div>
      <button type="button" class="btn btn-outline btn-icon btn-sm" data-x2-btinh-period-dir="1" title="Kỳ sau"><i data-lucide="chevron-right"></i></button>
      <span class="x2-period-label"><i data-lucide="calendar-range"></i> ${escapeHTML(btinhFilterLabel())}</span>`;
    initLucide();
  }
  function refreshX2BaoTinhPeriodViews() {
    renderX2BaoTinhStats();
    renderX2BaoTinhTable();
  }

  // ─── THỐNG KÊ NHANH CỦA VỊ TRÍ BÀO TINH ──────────────────────
  function renderX2BaoTinhStats() {
    const box = document.getElementById('x2-btinh-stats');
    if (!box) return;
    loadX2BaoTinhFilter();
    // LỌC THEO KỲ (Tuần / Tháng / Năm) — dùng chung với bảng lịch sử.
    // Riêng ô "Thanh lỗi chờ hạ cấp" là TỒN TẠI TẠI nên KHÔNG lọc.
    const disp = (state.xuong2BaoTinhRecords || [])
      .filter(r => btinhFilterHit(r.date || ''))
      .map(baoTinhDisplay);
    const totalIn  = disp.reduce((s, d) => s + d.qtyIn, 0);
    const totalOk  = disp.reduce((s, d) => s + d.qtyOk, 0);
    const totalErr = disp.reduce((s, d) => s + d.qtyErr, 0);
    const totalVol = disp.reduce((s, d) => s + d.volumeOk, 0);
    const hours = disp.reduce((s, d) => s + (d.workHours || 0), 0);
    const capAvg = hours > 0 ? totalIn / hours : null;
    const errPct = totalIn > 0 ? (totalErr / totalIn) * 100 : null;
    const stock = baoTinhDefectStock().reduce((s, x) => s + x.remaining, 0);
    box.innerHTML = `
      <div class="material-stat material-stat-period">
        <span class="material-stat-value">${escapeHTML(btinhFilterLabel().replace(/\s*\(.*\)$/, ''))}</span>
        <span class="material-stat-label">Kỳ thống kê · ${disp.length} lượt</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${disp.length}</span>
        <span class="material-stat-label">Lượt bào tinh</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(totalIn)}</span>
        <span class="material-stat-label">Thanh đưa vào (đạt + lỗi)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(totalOk)}</span>
        <span class="material-stat-label">Thanh đạt</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(totalErr)}</span>
        <span class="material-stat-label">Thanh lỗi</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${errPct == null ? '—' : `${fmtRatio(errPct)}%`}</span>
        <span class="material-stat-label">Tỷ lệ lỗi</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${totalVol.toFixed(4)}</span>
        <span class="material-stat-label">Thể tích đạt (m³)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${capAvg == null ? '—' : fmtThanh(capAvg)}</span>
        <span class="material-stat-label">Công suất TB (thanh/h)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtThanh(stock)}</span>
        <span class="material-stat-label">Thanh lỗi chờ hạ cấp</span>
      </div>`;
  }

  // ─── RENDER BẢNG CHI TIẾT BÀO TINH ───────────────────────────
  function renderX2BaoTinhCard() {
    syncX2BaoTinhKindRows(true);  // hiện/ẩn ô nguồn theo Loại bào (giữ lựa chọn thẻ)
    renderX2BaoThanhForm();       // 'Bào thanh': 4 trường (đầu vào · SL · đầu ra · ĐẠT từ QC)
    renderX2BaoTinhList();        // danh sách THẺ thanh (2 dòng, bấm để chọn/bỏ chọn)
    renderX2BaoTinhGroups();      // bảng tổng hợp theo kích thước chung + ô SL thanh ĐẠT
    renderX2BaoTinhStockBar();    // thanh lỗi chờ hạ cấp
    renderX2BaoTinhFilterBar();    // thanh bộ lọc Tuần / Tháng / Năm (dùng chung)
    renderX2BaoTinhStats();
    renderX2BaoTinhTable();       // thẻ ngày: đầu thẻ chung + các nhánh trong thẻ
    renderX2BaoTinhCalc();
    syncX2BaoTinhEditBanner();
    updateXuong2CardCounts();
  }

  // ─── BẢNG LỊCH SỬ BÀO TINH = THẺ NGÀY (đầu thẻ chung + nhánh trong thẻ) ──
  function renderX2BaoTinhTable() {
    const box = document.getElementById('x2-btinh-day-cards');
    if (!box) return;
    loadX2BaoTinhFilter();
    // LỌC THEO KỲ (Tuần / Tháng / Năm) — dùng chung với dải ô thống kê
    const list = x2SortByDateDesc((state.xuong2BaoTinhRecords || [])
      .filter(r => btinhFilterHit(r.date || '')));
    const countEl = document.getElementById('x2-btinh-table-count');
    if (countEl) countEl.textContent = list.length ? `${list.length} lượt · ${btinhFilterLabel().replace(/\s*\(.*\)$/, '')}` : '';
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="sparkles"></i>
          <div><strong>Không có lượt nào trong kỳ ${escapeHTML(btinhFilterLabel().replace(/\s*\(.*\)$/, ''))}</strong><br>Dùng nút ‹ › hoặc chuyển Tuần / Tháng / Năm ở thanh tiêu đề để xem kỳ khác.<br><span style="font-size:0.72rem;">Người bào + giờ HC/TC tự lấy từ Bảng bố trí Nhân Sự (vị trí Bào tinh).</span></div>
        </div>`;
      initLucide();
      return;
    }
    const groups = x2GroupByDate(list);
    let html = '';
    for (const [date, rows] of groups) {
      const first = baoTinhDisplay(rows[0]);   // thông tin CHUNG của ngày (người bào/giờ)
      let tIn = 0, tOk = 0, tErr = 0;
      const rowsHtml = rows.map(r => {
        const d = baoTinhDisplay(r);
        tIn += d.qtyIn; tOk += d.qtyOk; tErr += d.qtyErr;
        return baoTinhRowHtml(r, d);
      }).join('');
      const hours = first.workHours || 0;                       // tổng giờ bào (HC + TC)
      // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ bào khi tính CÔNG SUẤT → HIỆU SUẤT
      const hoursEff = stageEffHours('baotinh', date, hours);
      const incH = stageIncidentOf('baotinh', date);
      const cap = hoursEff > 0 ? (tIn / hoursEff) : null;
      // CHIP ĐỊNH MỨC · HIỆU SUẤT CHUNG CỦA CẢ NGÀY — định mức ĐÃ GỘP về 1 chỉ số
      // "Bào tinh" (giờ người làm KHÔNG tách theo nhánh → tách 3 hiệu suất là 3 nhánh
      // cùng chia 1 mẫu số giờ, gây hiểu lầm) + DÒNG CHI TIẾT sản lượng từng nhánh.
      const kindOrder = [];
      rows.forEach(r => { const k = r.kind || 'tinh'; if (!kindOrder.includes(k)) kindOrder.push(k); });
      const rateK = baoTinhRateOf(date);
      const effK = (cap != null && rateK) ? (cap / rateK) * 100 : null;
      const effTxt = effK == null ? '—' : `${fmtRatio(effK)}%`;
      const effColor = effK == null ? 'inherit' : (effK >= 100 ? '#16a34a' : effK >= 70 ? '#0f766e' : '#b45309');
      const kindChip = `<span class="x2-day-cap" data-flag-show="see.perf.eff" title="Hiệu suất CHUNG cả 3 nhánh (Bào tinh · Hạ cấp · Bào thanh): công suất ${cap != null ? `${fmtThanh(cap)} thanh/h` : '—'} (${fmtThanh(tIn)} thanh ÷ ${fmtRatio(hoursEff)} giờ hiệu dụng${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ định mức Bào tinh${rateK ? ` ${fmtThanh(rateK)} thanh/h` : ' (chưa đặt)'} — giờ làm KHÔNG tách theo nhánh nên tính CHUNG 1 hiệu suất">Hiệu suất: <strong style="color:${effColor};">${effTxt}</strong>${rateK ? ` · ĐM ${fmtThanh(rateK)} thanh/h` : ' (chưa đặt Định mức)'}</span>`;
      const kindParts = kindOrder.map(k => {
        const qtyK = rows.reduce((s, r) => s + (((r.kind || 'tinh') === k) ? baoTinhQtyInOf(r) : 0), 0);
        return `${baoTinhKindLabel(k)} ${fmtThanh(qtyK)}`;
      }).join(' · ');
      const kindDetail = kindOrder.length > 1
        ? `<span class="x2-day-kind-detail" title="Sản lượng TỪNG nhánh trong ngày — chỉ theo dõi; hiệu suất tính CHUNG (cùng 1 giờ làm của ngày)">Nhánh: ${escapeHTML(kindParts)}</span>`
        : '';
      const hcTxt = first.workHoursHC != null ? fmtRatio(first.workHoursHC) : '—';
      const tcTxt = first.workHoursTC != null ? fmtRatio(first.workHoursTC) : '—';
      const errPct = tIn > 0 ? (tErr / tIn) * 100 : null;
      const tPend = rows.reduce((s, r) => s + baoTinhPendingOf(r), 0);
      const pendChip = tPend > 0
        ? `<span class="x2-day-cap" title="Số thanh của ngày chưa có kết quả QC 'Kiểm thanh' (bấm tab QC để nhập kết quả kiểm cho cỡ thanh này)">Chờ QC: <strong style="color:#b45309;">${fmtThanh(tPend)} thanh</strong></span>`
        : '';
      const workers = first.workerRows.filter(x => x.name);
      const workersMain = workers.length
        ? `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`
        : '<em style="color:var(--text-muted);">Chưa có bố trí vị trí Bào tinh</em>';
      const workersMore = workers.length > 1
        ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
        : '';
      html += `
        <div class="x2-day-card">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
            <span class="x2-day-cutters" title="Người bào — tự động từ Bảng bố trí vị trí 'Bào tinh' (tab Nhân Sự) đúng ngày">
              <i data-lucide="users"></i> ${workersMain} ${workersMore}
            </span>
            <span class="x2-day-hours" title="Thời gian = tổng giờ công vị trí Bào tinh trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Thời gian: <span class="x2-hours-hc">${hcTxt}h HC</span><span class="x2-hours-tc">${tcTxt}h TC</span></span>
            <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế = Tổng thanh đưa vào (${fmtThanh(tIn)} thanh) ÷ giờ bào hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${fmtGio(incH)}h sự cố` : ''})">Công suất: <strong>${cap != null ? `${fmtThanh(cap)} thanh/h` : '—'}</strong></span>
            ${stageIncidentInputHtml('baotinh', date)}
            ${kindChip}${kindDetail}
            <span class="x2-day-cap" title="Tổng thanh ĐẠT trong ngày">Đạt: <strong>${fmtThanh(tOk)} thanh</strong></span>
            <span class="x2-day-eff" title="Tổng thanh LỖI trong ngày${errPct == null ? '' : ` (tỷ lệ ${fmtRatio(errPct)}%)`}">Lỗi: <strong style="color:${errPct != null && errPct > 10 ? '#b45309' : '#0f766e'};">${fmtThanh(tErr)} thanh</strong></span>
            ${pendChip}
          </div>
          ${x2ShiftBlockOf(date, isBaoTinhPos, 'Bào tinh', { qty: tIn, unit: 'thanh/h', rate: rateK, incH })}
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Loại bào · Nguồn thanh</th>
                <th>Kích thước sau bào</th>
                <th class="text-right">Thanh đưa vào</th>
                <th class="text-right">Thanh đạt</th>
                <th class="text-right">Thanh lỗi</th>
                <th class="text-right">Thể tích đạt</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>`;
    }
    box.innerHTML = html;
    initLucide();
  }

  // 1 DÒNG NHÁNH của thẻ ngày bào tinh
  function baoTinhRowHtml(r, d) {
    const kindChip = `<span class="x2-nan-chip" title="Loại bào của lượt này">${escapeHTML(d.kindLabel)}</span>`;
    const errPct = d.qtyIn > 0 ? (d.qtyErr / d.qtyIn) * 100 : null;
    // Nguồn phiếu xuất: có Tóp/Khác → thêm chú thích dưới dòng nguồn
    const topOther = (d.qtyTop || d.qtyOther)
      ? ` · Tóp ${fmtThanh(d.qtyTop)} · Khác ${fmtThanh(d.qtyOther)}${d.otherNote ? ` (${escapeHTML(d.otherNote)})` : ''}`
      : '';
    return `
      <tr class="x2-day-row" data-x2-btinh-row="${escapeHTML(r.id)}">
        <td>
          ${kindChip}
          <div class="x2-row-note">${escapeHTML(baoTinhSourceText(r, d))}${(d.kind === 'tinh' && d.batchRemaining != null && (!Array.isArray(r.sources) || r.sources.length <= 1)) ? ` · còn ${fmtThanh(d.batchRemaining)} thanh` : ''}${(d.kind === 'bao_thanh' && d.pending > 0) ? ` · CHỜ QC KIỂM ${fmtThanh(d.pending)} thanh` : ''}${topOther}</div>
        </td>
        <td><span class="x2-nan-chip">${comboLabel({ d: d.outDims[0], r: d.outDims[1], t: d.outDims[2] })}</span></td>
        <td class="text-right"><strong>${fmtThanh(d.qtyIn)}</strong> <small style="color:var(--text-muted);">thanh</small></td>
        <td class="text-right"><strong style="color:#16a34a;">${fmtThanh(d.qtyOk)}</strong> <small style="color:var(--text-muted);">thanh</small></td>
        <td class="text-right"><strong style="color:${errPct != null && errPct > 10 ? '#b45309' : '#0f766e'};">${fmtThanh(d.qtyErr)}</strong>${errPct == null ? '' : ` <small style="color:var(--text-muted);">${fmtRatio(errPct)}%</small>`}</td>
        <td class="text-right"><strong style="color:#0f766e;">${d.volumeOk.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small></td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-btinh-edit="${escapeHTML(r.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-btinh-delete="${escapeHTML(r.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }


export {
  BAO_THANH_OUT_DEFAULT,
  BAO_THANH_PIECE_MAX_VOL,
  loadX2BaoThanhOutSizes,
  saveX2BaoThanhOutSizes,
  baoThanhOutList,
  isBaoTinhPos,
  baoTinhLotRemainingOf,
  baoTinhDefectStock,
  baoTinhDefectStockOf,
  baoThanhIsBulligPress,
  baoThanhPressPool,
  baoThanhDefectPool,
  baoTinhInputPool,
  baoThanhOutCandidates,
  baoTinhBaoThanhOutCandidatesOk,
  addBaoThanhOutSize,
  baoThanhParseDims,
  getBaoTinhQcAlloc,
  baoTinhCheckedOf,
  baoTinhQtyOkOf,
  baoTinhQtyErrOf,
  baoTinhPendingOf,
  baoThanhOutSizeQcStats,
  loadX2BaoTinhRates,
  baoTinhRateNorm,
  baoTinhRateLabel,
  baoTinhRateEntryOf,
  baoTinhRateOf,
  baoTinhRateMonthsList,
  openX2BaoTinhRateModal,
  closeX2BaoTinhRateModal,
  renderX2BaoTinhRateModal,
  handleX2BaoTinhRateRowSave,
  handleX2BaoTinhRateRowReset,
  handleX2BaoTinhRateAddMonth,
  loadXuong2BaoTinh,
  baoTinhDisplay,
  baoTinhOutDrafts,
  baoTinhOutDimsOf,
  baoTinhPickedIds,
  baoTinhOkDrafts,
  baoTinhCandidateRaw,
  baoTinhCandidates,
  baoTinhUsedUpItems,
  baoTinhLastTurnDateOf,
  baoTinhUsedUpHintHtml,
  baoTinhUsedLabel,
  baoTinhGroups,
  baoTinhQtyQuery,
  baoTinhQtyMatchVals,
  baoTinhListMatch,
  renderX2BaoTinhList,
  toggleBaoTinhPick,
  baoTinhPickAll,
  baoTinhClearPicks,
  onBaoTinhListClick,
  positionX2FloatPicker,
  x2FloatShow,
  x2FloatHide,
  X2_FLOAT_PAIRS,
  x2FloatHideAll,
  x2FloatMaybeClose,
  x2FloatRepositionAll,
  x2BaoTinhTogglePicker,
  onBaoTinhGroupInput,
  onBaoTinhGroupClick,
  baoTinhAddRow,
  syncX2BaoTinhKindRows,
  updateXuong2BaoTinhLinked,
  renderBaoThanhSummaryTable,
  renderX2BaoTinhGroups,
  renderX2BaoTinhCalc,
  renderX2BaoThanhForm,
  baoTinhSearchNorm,
  renderBaoThanhInputList,
  renderBaoThanhOutList,
  baoTinhBaoThanhInItem,
  baoTinhBaoThanhOutItem,
  baoTinhBaoThanhQtyIn,
  setBaoThanhInput,
  setBaoThanhOut,
  toggleBaoThanhInputPicker,
  toggleBaoThanhOutPicker,
  resetXuong2BaoTinhForm,
  handleXuong2BaoTinhSubmit,
  editXuong2BaoTinh,
  deleteXuong2BaoTinh,
  toggleX2BaoTinhTable,
  btinhFilter,
  btinhFilterHit,
  setX2BaoTinhFilterMode,
  shiftX2BaoTinhFilter,
  renderX2BaoTinhFilterBar,
  refreshX2BaoTinhPeriodViews,
  renderX2BaoTinhStats,
  renderX2BaoTinhCard,
  renderX2BaoTinhTable,
};