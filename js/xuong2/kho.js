// js/xuong2/kho.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, warnOfflineWrite, pendingMarkHtml, claimEditLock, releaseEditLock, editLockWarnHtml } from '../cloud.js';
import { captureAutoBackup } from '../autobackup.js';
import { canArea } from '../permissions.js';
import { pushUndo } from '../events.js';
import { logDataChange } from '../history.js';
import { renderAll } from '../main.js';
import { STORAGE_KEY_KHO_NOTES, STORAGE_KEY_KHO_SHOW_USED, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { calculateVolume, escapeHTML, formatDateDDMMYY, generateBatchCodeYYMMDD, getBatchStageHistory, getHistoryEntryDays, getISOWeekString, showToast, KHO_METHOD_LABELS, KHO_PURPOSE_LABELS, KHO_PURPOSE_ORDER, KHO_SOURCE_LABELS, khoApprovedScrapNotes, khoApprovedXuatNotes, khoDerivedOutOf, khoFifoAllocation, khoFirstInDateOf, khoInCountOf, khoLastInDateOf, khoLedgerEvents, khoLotRemainingOf, khoNormPurpose, khoOutRoundCountOf, khoOverAllocOf, khoPeriodKeyOf, khoSay2RoundDatesOf, khoStockSummary } from '../utils.js';
import { storageModule, todayISO, x2BuildKhoBatch } from './core.js';
import { batchPassedStage } from './than-hoa-say.js';
import { x2OpenCard } from './launcher.js';
import { fmtThanh, dimKeyOf } from './bao-tho.js';
import { bulligCtPending, bulligGcPending } from './bullig.js';
import { switchX2XuLyLoiTab } from './bao-van.js';
import { baoTinhDefectStock, baoTinhDefectStockOf, baoTinhUsedLabel } from './bao-tinh.js';

  let khoNoteType = 'xuat';
  let khoNoteEditId = null;        // id phiếu đang sửa (null = ghi mới)
  let khoLotsOpen = false;         // danh sách thẻ lô (gắn lô cho phiếu xuất) đang mở?
  let khoLotsQuery = '';           // tìm nhanh trong danh sách thẻ lô (CHỮ: mã/vị trí/k.thước)
  let khoLotsQtyQuery = '';        // tìm THEO SỐ LƯỢNG còn lại của lô (lọc KẾT HỢP điều kiện VÀ)
  let khoLedgerQuery = '';         // tìm nhanh trong sổ (mã lô / kích thước / vị trí)
  let khoStockQuery = '';          // tìm nhanh trong bảng TỒN
  let khoPeriodMode = 'day';       // 'day' | 'tuan' | 'thang' — nhóm sổ theo kỳ
  let khoLedgerOpen = true;        // bảng sổ đang mở?
  let khoStockOpen = true;         // bảng TỒN đang mở?
  let khoNotePicked = {};          // { batchId: số thanh xuất gắn lô (mặc định = tồn lô) }
  let khoBulkEntry = false;
  const khoPickIds = new Set();    // phiếu đang tích chọn để duyệt hàng loạt

  // Tên / khóa người dùng đang đăng nhập (Người tạo · Người duyệt phiếu)
  function khoUserName() {
    const u = state.currentUser || {};
    return u.fullname || u.name || u.username || u.email || '—';
  }
  function khoUserKey() {
    const u = state.currentUser || {};
    return u.email || u.username || '—';
  }

  // ─── NẠP / LƯU DỮ LIỆU PHIẾU KHO (nối storage/cloud/history/main) ──
  function loadKhoNotes() {
    const raw = localStorage.getItem(STORAGE_KEY_KHO_NOTES);
    if (raw) {
      try { state.khoNotes = JSON.parse(raw) || []; }
      catch (e) { state.khoNotes = []; }
    } else {
      state.khoNotes = [];
    }
    if (!Array.isArray(state.khoNotes)) state.khoNotes = [];
    state.khoShowUsed = localStorage.getItem(STORAGE_KEY_KHO_SHOW_USED) === '1';
  }
  function saveKhoNotes() {
    try { localStorage.setItem(STORAGE_KEY_KHO_NOTES, JSON.stringify(state.khoNotes || [])); }
    catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    try { localStorage.setItem(STORAGE_KEY_KHO_SHOW_USED, state.khoShowUsed ? '1' : '0'); } catch (e) {}
    logDataChange(['khoNotes']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }
  function khoNoteFormUsesBatches(ids) {
    const targetIds = new Set((Array.isArray(ids) ? ids : [ids]).map(id => String(id || '')).filter(Boolean));
    if (!targetIds.size) return false;
    if (Object.keys(khoNotePicked || {}).some(id => targetIds.has(String(id)))) return true;
    const editing = (state.khoNotes || []).find(n => n && String(n.id) === String(khoNoteEditId || ''));
    return !!(editing && (Array.isArray(editing.lots) ? editing.lots : [])
      .some(lot => lot && targetIds.has(String(lot.batchId || ''))));
  }

  // ─── TỒN TRUNG GIAN (WIP) — nằm ở TỪNG CÔNG ĐOẠN, KHÔNG nằm ở Kho ──
  // • Thanh lỗi BÀO TINH: baoTinhDefectStock() (đã có) + trừ phiếu xử lý ĐÃ DUYỆT.
  // • Thành phẩm Bullig chờ CHỌN thanh: bulligCtPending() (đã có).
  // • Thanh LỖI CHỌN THANH Bullig: trước đây KHÔNG có tồn (mất dấu) → hàm mới.
  // • Nan "Loại hẳn" của Chọn Nan Thô: trước đây chỉ tính tỷ lệ loại → hàm mới.
  function bulligDefectStock() {
    const map = new Map();
    (state.xuong2BulligRecords || []).forEach(r => {
      if (!r || r.kind !== 'ct') return;
      const k = String(r.inSizeKey || '');
      if (!k) return;
      const cur = map.get(k) || { sizeKey: k, dims: Array.isArray(r.inDims) ? r.inDims.map(Number) : [], total: 0, used: 0 };
      cur.total += Number(r.qtyErr) || 0;
      map.set(k, cur);
    });
    khoApprovedScrapNotes('bullig_loi').forEach(n => {
      const cur = map.get(String(n.sizeKey || ''));
      if (cur) cur.used += Number(n.qty) || 0;
    });
    return [...map.values()]
      .map(x => Object.assign({}, x, { remaining: Math.max(0, x.total - x.used) }))
      .filter(x => x.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining);
  }
  function nanRejectStock() {
    const map = new Map();
    (state.xuong2ChonNanThoRecords || []).forEach(r => {
      if (!r || r.cls !== 'reject') return;
      const dims = Array.isArray(r.dims) ? r.dims.map(Number) : [0, 0, 0];
      const k = String(r.sizeKey || dimKeyOf(dims[0], dims[1], dims[2]));
      if (!k) return;
      const cur = map.get(k) || { sizeKey: k, dims, total: 0, used: 0 };
      cur.total += Number(r.quantity) || 0;
      map.set(k, cur);
    });
    // Bào Tinh: gom qtyOther (Loại hẳn) vào cùng pool nan_loai_han.
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || (r.kind !== 'tinh' && r.kind !== 'ha_cap')) return;
      const qty = Number(r.qtyOther) || 0;
      if (!(qty > 0)) return;
      let dims = Array.isArray(r.inDims) ? r.inDims.map(Number) : [];
      let k = String(r.inSizeKey || '').trim();
      if (k && dims.length !== 3) {
        const parsed = k.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
        if (parsed.length >= 3) dims = parsed.slice(0, 3);
      }
      if (!k && dims.length === 3) k = dimKeyOf(dims[0], dims[1], dims[2]);
      if (!k) return;
      const cur = map.get(k) || { sizeKey: k, dims: dims.length === 3 ? dims : [0, 0, 0], total: 0, used: 0 };
      cur.total += qty;
      map.set(k, cur);
    });
    khoApprovedScrapNotes('nan_loai_han').forEach(n => {
      const cur = map.get(String(n.sizeKey || ''));
      if (cur) cur.used += Number(n.qty) || 0;
    });
    return [...map.values()]
      .map(x => Object.assign({}, x, { remaining: Math.max(0, x.total - x.used) }))
      .filter(x => x.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining);
  }

  // ─── FORM PHIẾU KHO ──────────────────────────────────────────
  function khoNoteTypeOf() { return khoNoteType === 'xu_ly' ? 'xu_ly' : 'xuat'; }
  // Tồn khả dụng để DUYỆT phiếu xuất (Σ nhập kho − Σ xuất đã duyệt) — không cho âm
  function khoAvailableForApproval() { return khoStockSummary().honestThanh; }
  // ── CHẶN XUẤT THEO TỒN TỪNG LÔ (06/10/2026) ──────────────────────
  // Trước đây chặn theo TỔNG kho (honestThanh) → khi sổ bị lệch (phiếu bù cũ ghi
  // nhiều hơn sức chứa → "Tổng trong nhà máy" nhỏ hơn số đã ghi) thì honestThanh = 0
  // và KHÔNG TẠO ĐƯỢC PHIẾU NÀO dù lô vẫn còn hàng thật.
  // Nay chặn theo PHẦN CÒN LẠI CỦA TỪNG LÔ đang gắn phiếu — đúng với dữ liệu thật;
  // cảnh báo lệch SỔ chỉ là cảnh báo (hiện ở ô tự tính), không khóa thao tác mới.
  // Trả [{ id, code, qty, cap }] = các lô gắn phiếu xuất quá phần còn lại của nó.
  function khoLotsOverflow(lots, allocation) {
    const bad = [];
    if (!(lots || []).length) return bad;
    const alloc = allocation || khoFifoAllocation();
    (lots || []).forEach(l => {
      const b = (state.batches || []).find(x => x && x.id === String((l && l.batchId) || ''));
      if (!b) return;
      const cap = khoLotRemainingOf(b, alloc);     // phiếu SỬA LUÔN là chờ duyệt → chưa trừ FIFO → cap đúng
      const qty = Number(l.qty) || 0;
      if (qty > cap) bad.push({ id: b.id, code: b.code || b.id, qty, cap });
    });
    return bad;
  }
  // Tồn lỗi khả dụng của 1 nguồn xử lý (theo kích thước) — null = không chặn theo cỡ
  function khoScrapRemainingOf(source, sizeKey) {
    const k = String(sizeKey || '');
    if (source === 'baotinh_loi') return (baoTinhDefectStockOf(k) || {}).remaining || 0;
    if (source === 'bullig_loi') return (bulligDefectStock().find(x => x.sizeKey === k) || {}).remaining || 0;
    if (source === 'nan_loai_han') return (nanRejectStock().find(x => x.sizeKey === k) || {}).remaining || 0;
    if (source === 'top_other') {
      if (k) return (baoTinhTopSizeRows().find(x => x.sizeKey === k) || {}).remaining || 0;
      return baoTinhTopOtherStock().remaining;
    }
    return null;
  }
  // Danh sách LÔ đang ở Kho CÒN HÀNG (chọn gắn lô cho phiếu xuất) — mới nhất lên đầu.
  // Khi đang SỬA phiếu (khoNoteEditId): cộng thêm các lô đang gắn trong phiếu
  // (kể cả tồn 0) để luôn THÊM/BỚT được lô — hết sửa thì về lọc cũ.
  function khoLotPickerList(allocation) {
    const alloc = allocation || khoFifoAllocation();
    const editingIds = khoNoteEditId
      ? new Set(((state.khoNotes || []).find(n => n && n.id === khoNoteEditId) || { lots: [] }).lots.map(l => String((l && l.batchId) || '')).filter(Boolean))
      : null;
    // LỌC NGUỒN theo MỤC ĐÍCH XUẤT: Bào Tinh / Bullig chỉ lô ĐÃ SẤY 2, phiếu
    // xuất Sấy 2 chỉ lô ĐÃ SẤY 1 → không chọn nhầm lô. Lô đang gắn trong phiếu
    // ĐANG SỬA và lô ĐÃ CHỌN trong form vẫn hiện (để bỏ chọn / thêm bớt được).
    const need = khoPurposeDryNeed();
    return (state.batches || [])
      .filter(b => {
        if (!b || b.stage !== 'kho') return false;
        const keep = khoLotRemainingOf(b, alloc) > 0 || (editingIds && editingIds.has(String(b.id)));
        if (!keep) return false;
        if (need && khoNotePicked[String(b.id)] == null && khoLotDryStatusOf(b).key !== need) return false;
        return true;
      })
      .sort((a, b) => khoFirstInDateOf(b).localeCompare(khoFirstInDateOf(a)));
  }
  function khoPickLot(id) {
    const b = (state.batches || []).find(x => x && x.id === id);
    if (!b) return;
    const alloc = khoFifoAllocation();
    if (khoNotePicked[id] != null) delete khoNotePicked[id];
    else khoNotePicked[id] = khoLotRemainingOf(b, alloc); // mặc định lấy NGUYÊN phần còn lại của lô
    renderX2KhoLotsList(alloc);
    renderX2KhoCalc(alloc);
  }
  function khoPickedQtyOf(id) { return Number(khoNotePicked[id]) || 0; }
  function khoPickedTotal() { return Object.keys(khoNotePicked).reduce((s, id) => s + khoPickedQtyOf(id), 0); }
  // m³ của phiếu: chỉ tính CHÍNH XÁC khi phiếu gắn lô (theo kích thước từng lô)
  function khoNoteM3Of(lots) {
    if (!Array.isArray(lots) || !lots.length) return 0;
    return lots.reduce((s, l) => {
      const b = (state.batches || []).find(x => x && x.id === l.batchId);
      if (!b) return s;
      return s + calculateVolume(khoLotLenOf(b), khoLotWidOf(b), khoLotThkOf(b), Number(l.qty) || 0);
    }, 0);
  }
  // Kích thước lô: 3 trường riêng, không có thì dùng mảng dimensions (dữ liệu cũ)
  function khoLotLenOf(b) { return Number(b && b.length) > 0 ? Number(b.length) : (b && Array.isArray(b.dimensions) ? Number(b.dimensions[0]) || 0 : 0); }
  function khoLotWidOf(b) { return Number(b && b.width) > 0 ? Number(b.width) : (b && Array.isArray(b.dimensions) ? Number(b.dimensions[1]) || 0 : 0); }
  function khoLotThkOf(b) { return Number(b && b.thickness) > 0 ? Number(b.thickness) : (b && Array.isArray(b.dimensions) ? Number(b.dimensions[2]) || 0 : 0); }
  function khoLocationsInUse() {
    return [...new Set((state.batches || [])
      .filter(b => b && b.stage === 'kho' && String(b.location || '').trim())
      .map(b => String(b.location).trim()))].sort((a, b) => a.localeCompare(b, 'vi'));
  }

  // ═══════════════════════════════════════════════════════════════════
  // PHIẾU XUẤT KHO LÀM ĐẦU VÀO CÔNG ĐOẠN (Bào Tinh · Bullig)
  // ═══════════════════════════════════════════════════════════════════
  // Thanh đã qua Sấy 2 có thể XUẤT 1 phiếu nhưng làm NHIỀU NGÀY mới hết —
  // nên nguồn đầu vào của Bào Tinh / Gia công Bullig = PHIẾU XUẤT (mục đích
  // 'baotinh' / 'bullig'), làm tới khi hết tồn phiếu mới thôi.
  //   • Phiếu ĐÃ DUYỆT còn tồn → CHỌN ĐƯỢC.
  //   • Phiếu CHỜ DUYỆT → vẫn hiện nhưng mờ + chip "Chờ duyệt", KHÔNG chọn được.
  //   • Số đã dùng = Σ noteUses của các lượt Bào Tinh ('tinh') + Bullig ('gc');
  //     mỗi lượt lưu noteUses: [{ noteId, batchId, sizeKey, qty }] → tồn phiếu
  //     tính đúng theo TỪNG KÍCH THƯỚC và vẫn link được lô (planning/đối chiếu).
  function khoNoteOf(id) {
    return (state.khoNotes || []).find(n => n && String(n.id) === String(id)) || null;
  }
  // Số thanh của 1 phiếu đã bị các lượt công đoạn dùng (loại trừ lượt đang sửa)
  function khoNoteUsedOf(noteId, excludeId) {
    let used = 0;
    const scan = (recs) => (recs || []).forEach(r => {
      if (!r || String(r.id) === String(excludeId)) return;
      (Array.isArray(r.noteUses) ? r.noteUses : []).forEach(u => {
        if (u && String(u.noteId) === String(noteId)) used += Number(u.qty) || 0;
      });
    });
    scan(state.xuong2BaoTinhRecords);
    scan(state.xuong2BulligRecords);
    return used;
  }
  // Số thanh của 1 lô trong 1 phiếu đã bị dùng — cho phân bổ sources
  function khoNoteBatchUsedOf(noteId, batchId, excludeId) {
    let used = 0;
    const scan = (recs) => (recs || []).forEach(r => {
      if (!r || String(r.id) === String(excludeId)) return;
      (Array.isArray(r.noteUses) ? r.noteUses : []).forEach(u => {
        if (u && String(u.noteId) === String(noteId) && String(u.batchId) === String(batchId)) used += Number(u.qty) || 0;
      });
    });
    scan(state.xuong2BaoTinhRecords);
    scan(state.xuong2BulligRecords);
    return used;
  }
  // Tồn THEO KÍCH THƯỚC của 1 phiếu: [{ sizeKey, dims, total, used, remaining }]
  function khoNoteSizeRows(note, excludeId) {
    const map = new Map();
    if (!note) return [];
    (Array.isArray(note.lots) ? note.lots : []).forEach(l => {
      const b = (state.batches || []).find(x => x && x.id === String((l && l.batchId) || ''));
      if (!b) return;
      // Kích thước lô: 3 trường riêng, không có thì dùng mảng dimensions (dữ liệu cũ)
      const dims = (Number(b.length) > 0 && Number(b.width) > 0 && Number(b.thickness) > 0)
        ? [Number(b.length), Number(b.width), Number(b.thickness)]
        : (Array.isArray(b.dimensions) && b.dimensions.length === 3
          ? b.dimensions.map(Number) : [0, 0, 0]);
      const key = dimKeyOf(dims[0], dims[1], dims[2]);
      const cur = map.get(key) || { sizeKey: key, dims, total: 0, used: 0 };
      cur.total += Number(l.qty) || 0;
      map.set(key, cur);
    });
    const scan = (recs) => (recs || []).forEach(r => {
      if (!r) return;
      const isEdit = String(r.id) === String(excludeId);
      (Array.isArray(r.noteUses) ? r.noteUses : []).forEach(u => {
        if (!u || String(u.noteId) !== String(note.id)) return;
        const row = map.get(String(u.sizeKey || ''));
        if (row) row.used += (isEdit ? -(Number(u.qty) || 0) : (Number(u.qty) || 0));
      });
    });
    scan(state.xuong2BaoTinhRecords);
    scan(state.xuong2BulligRecords);
    return [...map.values()].map(r => Object.assign(r, { remaining: Math.max(0, r.total - r.used) }));
  }
  // DANH SÁCH PHIẾU LÀM ĐẦU VÀO — purpose: 'baotinh' | 'bullig'.
  // Trả [{ id, note, pending, total, used, remaining, sizes, date }]:
  //   pending = phiếu CHỜ DUYỆT (hiện mờ, chưa chọn được) · còn lại = phần CHƯA làm.
  // includeUsed = true → GIỮ phiếu đã rút hết (remaining = 0) cho dòng GIẢI THÍCH
  //   "ĐÃ DÙNG HẾT" của Bào Tinh; mặc định vẫn ẨN như cũ.
  function khoNoteInputPool(purpose, excludeId, includeUsed) {
    const out = [];
    (state.khoNotes || []).forEach(n => {
      if (!n || n.type !== 'xuat' || khoNormPurpose(n.purpose) !== purpose) return;
      const total = Number(n.qty) || 0;
      const used = khoNoteUsedOf(n.id, excludeId);
      const remaining = Math.max(0, total - used);
      const pending = n.status !== 'da_duyet';
      if (!includeUsed && !pending && remaining <= 0) return;   // đã làm hết → ẨN
      out.push({
        id: String(n.id), note: n, pending, total, used, remaining,
        date: n.date || '',
        sizes: khoNoteSizeRows(n, excludeId).filter(s => s.remaining > 0 || pending || includeUsed)
      });
    });
    return out.sort((a, b) => String(a.date).localeCompare(String(b.date))); // cũ trước (FIFO)
  }
  // Tooltip nhanh liệt kê kích thước + số lượng của phiếu: "1250x18x7 SL:1500 · …"
  function khoNoteSizeTooltip(sizes) {
    return (sizes || []).map(s =>
      `${Number(s.dims[0])}x${Number(s.dims[1])}x${Number(s.dims[2])} SL:${Math.round(s.remaining)}`).join(' · ');
  }
  // PHÂN BỔ qty thanh (sizeKey) từ các phiếu đã chọn →
  //   { ok, uses: [{noteId,batchId,sizeKey,qty}], lots: [{batchId,code,location,dims,qty}], left }
  // FIFO: phiếu CŨ trước · trong phiếu, lô theo thứ tự gắn; thiếu → ok=false.
  function khoNoteAllocate(noteIds, sizeKey, qty, excludeId) {
    let left = Math.round(Number(qty) || 0);
    const uses = [], lots = [];
    const picks = (noteIds || []).map(id => khoNoteOf(id)).filter(Boolean)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    for (const n of picks) {
      if (left <= 0) break;
      const row = khoNoteSizeRows(n, excludeId).find(r => r.sizeKey === sizeKey);
      if (!row || row.remaining <= 0) continue;
      const take = Math.min(row.remaining, left);
      if (take <= 0) continue;
      let sub = take;
      for (const l of (Array.isArray(n.lots) ? n.lots : [])) {
        if (sub <= 0) break;
        const b = (state.batches || []).find(x => x && x.id === String((l && l.batchId) || ''));
        if (!b) continue;
        const d = (Number(b.length) > 0 && Number(b.width) > 0 && Number(b.thickness) > 0)
          ? [Number(b.length), Number(b.width), Number(b.thickness)]
          : (Array.isArray(b.dimensions) && b.dimensions.length === 3 ? b.dimensions.map(Number) : [0, 0, 0]);
        if (dimKeyOf(d[0], d[1], d[2]) !== sizeKey) continue;
        const lotRem = Math.max(0, (Number(l.qty) || 0) - khoNoteBatchUsedOf(n.id, b.id, excludeId));
        const takeLot = Math.min(lotRem, sub);
        if (takeLot <= 0) continue;
        uses.push({ noteId: String(n.id), batchId: String(b.id), sizeKey, qty: takeLot });
        lots.push({ batchId: String(b.id), code: b.code || '', location: b.location || '', dims: d, qty: takeLot });
        sub -= takeLot;
      }
      left -= take;
    }
    return { ok: left <= 0, uses, lots, left: Math.max(0, left) };
  }

  // Ẩn/hiện các ô theo LOẠI PHIẾU: xuất (mục đích + gắn lô) vs xử lý lỗi (nguồn + cỡ)
  function syncX2KhoNoteTypeRows() {
    const type = khoNoteTypeOf();
    const setDisp = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; };
    setDisp('x2-kho-purpose-group', type === 'xuat');
    setDisp('x2-kho-purpose-note-group', type === 'xuat');
    setDisp('x2-kho-approver-group', type === 'xuat');
    setDisp('x2-kho-lots-group', type === 'xuat');
    setDisp('x2-kho-source-group', type === 'xu_ly');
    setDisp('x2-kho-method-group', type === 'xu_ly');
    setDisp('x2-kho-size-group', type === 'xu_ly');
    // Ô SỐ LƯỢNG: CHỈ phiếu XỬ LÝ LỖI mới nhập tay — phiếu XUẤT tự cộng từ thẻ lô
    setDisp('x2-kho-qty-group', type === 'xu_ly');
    // banner cam "đang sửa phiếu" (mẫu banner sửa của thẻ Cắt Chọn)
    const banner = document.getElementById('x2-kho-edit-banner');
    const text = document.getElementById('x2-kho-edit-text');
    if (banner) banner.style.display = khoNoteEditId ? '' : 'none';
    if (text && khoNoteEditId) {
      const n = (state.khoNotes || []).find(x => x && x.id === khoNoteEditId);
      text.textContent = n
        ? `Đang sửa phiếu ngày ${formatDateDDMMYY(n.date)} · ${n.type === 'xuat'
          ? ('Xuất → ' + (KHO_PURPOSE_LABELS[khoNormPurpose(n.purpose)] || ''))
          : ('Xử lý ' + (KHO_SOURCE_LABELS[n.source] || ''))}`
        : '';
    }
    syncX2KhoTopRecycleRows(
      (document.getElementById('x2-kho-source') || {}).value || 'baotinh_loi',
      (document.getElementById('x2-kho-method') || {}).value || 'tieu_huy'
    );
    renderX2KhoTopPicker(
      (document.getElementById('x2-kho-source') || {}).value || 'baotinh_loi',
      (document.getElementById('x2-kho-method') || {}).value || 'tieu_huy'
    );
    const bX = document.getElementById('x2-kho-type-xuat');
    const bS = document.getElementById('x2-kho-type-scr');
    if (bX) bX.classList.toggle('active', type === 'xuat');
    if (bS) bS.classList.toggle('active', type === 'xu_ly');
  }
  function syncX2KhoTopRecycleRows(source, method) {
    const group = document.getElementById('x2-kho-top-recycle-group');
    if (group) group.style.display =
      (khoNoteTypeOf() === 'xu_ly' && source === 'top_other' && method === 'taiche') ? '' : 'none';
  }
  function renderX2KhoTopPicker(source, method) {
    const group = document.getElementById('x2-kho-top-picker-group');
    const box = document.getElementById('x2-kho-top-picker');
    if (group) group.style.display =
      (khoNoteTypeOf() === 'xu_ly' && source === 'top_other' && (method || 'tieu_huy') === 'taiche') ? '' : 'none';
    if (!box) return;
    if (khoNoteTypeOf() !== 'xu_ly' || source !== 'top_other' || method !== 'taiche') {
      box.innerHTML = '';
      return;
    }
    const rows = baoTinhTopSizeRows();
    if (!rows.length) {
      box.innerHTML = '<div class="al-empty">— Chưa có Thanh Tóp theo kích thước trước bào —</div>';
      return;
    }
    const selected = ((document.getElementById('x2-kho-size') || {}).value || '').trim();
    box.innerHTML = rows.map(row => {
      const on = selected === row.sizeKey;
      return `<button type="button" class="al-card${on ? ' picked' : ''}" data-x2-kho-top-size="${escapeHTML(row.sizeKey)}" aria-pressed="${on ? 'true' : 'false'}">
        <span class="al-card-body">
          <span class="al-card-main"><strong>${escapeHTML(row.sizeKey)}</strong> mm</span>
          <span class="al-card-sub">Tồn Thanh Tóp: <strong>${fmtThanh(row.remaining)}</strong> thanh</span>
        </span>
      </button>`;
    }).join('');
  }
  function khoOnTopPickerClick(e) {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return false;
    const card = t.closest('[data-x2-kho-top-size]');
    if (!card) return false;
    const sizeKey = card.getAttribute('data-x2-kho-top-size') || '';
    const sizeEl = document.getElementById('x2-kho-size');
    if (sizeEl) sizeEl.value = sizeKey;
    syncX2KhoTopSizeFields();
    const row = baoTinhTopSizeRows().find(x => x.sizeKey === sizeKey);
    const qtyEl = document.getElementById('x2-kho-qty');
    if (qtyEl && row) {
      qtyEl.max = String(row.remaining);
      if (!(Number(qtyEl.value) > 0) || Number(qtyEl.value) > row.remaining) qtyEl.value = String(row.remaining);
    }
    renderX2KhoTopPicker('top_other', 'taiche');
    renderX2KhoCalc();
    return true;
  }
  function syncX2KhoTopSizeFields() {
    const src = (document.getElementById('x2-kho-source') || {}).value || '';
    if (src !== 'top_other') return false;
    const raw = ((document.getElementById('x2-kho-size') || {}).value || '').trim();
    const parsed = raw.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
    if (parsed.length < 3) return false;
    const lengthEl = document.getElementById('x2-kho-top-length');
    const widthEl = document.getElementById('x2-kho-top-width');
    const thicknessEl = document.getElementById('x2-kho-top-thickness');
    if (lengthEl) lengthEl.value = String(parsed[0]);
    if (widthEl) widthEl.value = String(parsed[1]);
    if (thicknessEl) thicknessEl.value = String(parsed[2]);
    return true;
  }
  function setKhoNoteType(t) {
    khoNoteType = (t === 'xu_ly') ? 'xu_ly' : 'xuat';
    if (khoNoteType !== 'xuat') khoBulkEntry = false;
    syncKhoBulkEntryUi();
    syncX2KhoNoteTypeRows();
    fillX2KhoSizeSuggestions();
    renderX2KhoCalc();
  }
  function khoToggleLotsPanel(force) {
    khoLotsOpen = (force != null) ? !!force : !khoLotsOpen;
    const p = document.getElementById('x2-kho-lots-panel');
    if (p) p.hidden = !khoLotsOpen;
    const btnText = document.getElementById('x2-kho-lots-btn-text');
    if (btnText) btnText.textContent = khoLotsOpen ? 'Đóng danh sách lô' : 'Chọn Lô Gắn Phiếu';
    if (khoLotsOpen) renderX2KhoLotsList();
  }
  function khoBulkRowHtml() {
    return `<tr data-x2-kho-bulk-row>
      <td><input type="number" min="1" step="1" data-x2-kho-bulk-dim="length" aria-label="Dài (mm)" placeholder="1250"></td>
      <td><input type="number" min="0.1" step="0.1" data-x2-kho-bulk-dim="width" aria-label="Rộng (mm)" placeholder="22"></td>
      <td><input type="number" min="0.1" step="0.1" data-x2-kho-bulk-dim="thickness" aria-label="Dày (mm)" placeholder="9"></td>
      <td><input type="number" min="0" step="1" inputmode="numeric" data-x2-kho-bulk-qty="A" aria-label="Số lượng loại A"></td>
      <td><input type="number" min="0" step="1" inputmode="numeric" data-x2-kho-bulk-qty="A1" aria-label="Số lượng loại A1"></td>
      <td><input type="number" min="0" step="1" inputmode="numeric" data-x2-kho-bulk-qty="B" aria-label="Số lượng loại B"></td>
      <td><button type="button" class="btn btn-outline btn-sm" data-x2-kho-bulk-remove aria-label="Xóa dòng">×</button></td>
    </tr>`;
  }
  function resetKhoBulkRows() {
    const body = document.getElementById('x2-kho-bulk-rows');
    if (body) body.innerHTML = khoBulkRowHtml();
  }
  function syncKhoBulkEntryUi() {
    const available = khoNoteTypeOf() === 'xuat';
    const toggle = document.getElementById('x2-kho-bulk-toggle');
    const panel = document.getElementById('x2-kho-bulk-entry');
    if (toggle) {
      toggle.hidden = !available;
      toggle.setAttribute('aria-pressed', available && khoBulkEntry ? 'true' : 'false');
      toggle.innerHTML = khoBulkEntry
        ? '<i data-lucide="list"></i> Đóng nhập lô mới'
        : '<i data-lucide="table-2"></i> Tạo lô mới theo bảng kê';
    }
    if (panel) panel.hidden = !available || !khoBulkEntry;
    initLucide();
  }
  function setKhoBulkEntry(enabled) {
    khoBulkEntry = khoNoteTypeOf() === 'xuat' && !!enabled;
    syncKhoBulkEntryUi();
    renderX2KhoCalc();
  }
  function toggleKhoBulkEntry() { setKhoBulkEntry(!khoBulkEntry); }
  function khoBulkAddRow() {
    const body = document.getElementById('x2-kho-bulk-rows');
    if (body) body.insertAdjacentHTML('beforeend', khoBulkRowHtml());
  }
  function khoBulkOnClick(e) {
    const button = e && e.target && e.target.closest ? e.target.closest('[data-x2-kho-bulk-remove]') : null;
    if (!button) return;
    const body = document.getElementById('x2-kho-bulk-rows');
    const row = button.closest('[data-x2-kho-bulk-row]');
    if (!body || !row) return;
    const rows = body.querySelectorAll('[data-x2-kho-bulk-row]');
    if (rows.length <= 1) row.querySelectorAll('input').forEach(input => { input.value = ''; });
    else row.remove();
    renderX2KhoCalc();
  }
  function khoBulkItemsFromValues(values, rowNumber) {
    const dimValues = { length: values[0], width: values[1], thickness: values[2] };
    const dimNums = Object.fromEntries(Object.entries(dimValues).map(([key, value]) => [key, Number(String(value || '').trim())]));
    const quantities = {};
    let hasQty = false;
    for (const [index, type] of ['A', 'A1', 'B'].entries()) {
      const raw = String(values[index + 3] || '').trim();
      if (!raw) { quantities[type] = 0; continue; }
      const quantity = Number(raw);
      if (!Number.isInteger(quantity) || quantity < 0) {
        return { items: [], error: `Dòng ${rowNumber}: số lượng phải là số nguyên không âm.` };
      }
      quantities[type] = quantity;
      if (quantity > 0) hasQty = true;
    }
    if (!hasQty) return { items: [], error: '' };
    if (Object.values(dimNums).some(value => !Number.isFinite(value) || value <= 0)) {
      return { items: [], error: `Dòng ${rowNumber}: nhập đủ Dài × Rộng × Dày lớn hơn 0.` };
    }
    return {
      items: ['A', 'A1', 'B'].filter(type => quantities[type] > 0).map(type => ({
        ...dimNums, bambooType: type, quantity: quantities[type]
      })),
      error: ''
    };
  }
  function parseKhoBulkPaste(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const rows = lines.map(line => line.split('\t').map(value => value.trim()));
    const normalizeHeader = value => String(value || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const header = rows[0] || [];
    const headerTypes = ['a', 'a1', 'b'].every((type, index) => {
      const value = normalizeHeader(header[index + 3]);
      return value === type || value === `loai${type}`;
    });
    const hasHeader = header.length >= 6 &&
      normalizeHeader(header[0]).startsWith('dai') &&
      normalizeHeader(header[1]).startsWith('rong') &&
      normalizeHeader(header[2]).startsWith('day') &&
      headerTypes;
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const normalizedRows = [];
    const items = [];
    for (let index = 0; index < dataRows.length; index++) {
      const values = dataRows[index];
      const rowNumber = index + (hasHeader ? 2 : 1);
      if (values.every(value => !value)) {
        normalizedRows.push(Array(6).fill(''));
        continue;
      }
      if (values.length > 6) return { rows: [], items: [], error: `Dòng ${rowNumber}: bảng kê tối đa 6 cột (Dài, Rộng, Dày, A, A1, B).` };
      if (values.length < 3) return { rows: [], items: [], error: `Dòng ${rowNumber}: cần đủ cột Dài, Rộng, Dày.` };
      const normalized = [...values, ...Array(6 - values.length).fill('')];
      const checked = khoBulkItemsFromValues(normalized, rowNumber);
      if (checked.error) return { rows: [], items: [], error: checked.error };
      normalizedRows.push(normalized);
      items.push(...checked.items);
    }
    if (!normalizedRows.length) return { rows: [], items: [], error: 'Bảng kê chưa có dòng dữ liệu.' };
    return { rows: normalizedRows, items, error: '' };
  }
  function khoBulkOnPaste(e) {
    const target = e && e.target && e.target.closest
      ? e.target.closest('input[data-x2-kho-bulk-dim="length"]')
      : null;
    const clipboard = e && e.clipboardData;
    const text = clipboard && typeof clipboard.getData === 'function'
      ? clipboard.getData('text/plain')
      : '';
    if (!target || (!text.includes('\t') && !/[\r\n]/.test(text))) return;
    if (e.preventDefault) e.preventDefault();
    const parsed = parseKhoBulkPaste(text);
    if (parsed.error) { showToast(parsed.error, 'error'); return; }
    const body = document.getElementById('x2-kho-bulk-rows');
    const startRow = target.closest('[data-x2-kho-bulk-row]');
    if (!body || !startRow) {
      showToast('Không tìm thấy dòng bắt đầu để dán bảng kê.', 'error');
      return;
    }
    let rows = [...body.querySelectorAll('[data-x2-kho-bulk-row]')];
    const startIndex = rows.indexOf(startRow);
    if (startIndex < 0) {
      showToast('Không tìm thấy dòng bắt đầu để dán bảng kê.', 'error');
      return;
    }
    while (rows.length < startIndex + parsed.rows.length) {
      khoBulkAddRow();
      rows = [...body.querySelectorAll('[data-x2-kho-bulk-row]')];
    }
    parsed.rows.forEach((values, index) => {
      const row = rows[startIndex + index];
      const inputs = [
        ...['length', 'width', 'thickness'].map(key => row.querySelector(`[data-x2-kho-bulk-dim="${key}"]`)),
        ...['A', 'A1', 'B'].map(type => row.querySelector(`[data-x2-kho-bulk-qty="${type}"]`))
      ];
      inputs.forEach((input, column) => { if (input) input.value = values[column]; });
    });
    renderX2KhoCalc();
    const count = parsed.rows.filter(values => values.some(value => value)).length;
    showToast(`Đã dán ${count} dòng bảng kê.`, 'success');
  }
  function readKhoBulkRows() {
    const body = document.getElementById('x2-kho-bulk-rows');
    const rows = body ? [...body.querySelectorAll('[data-x2-kho-bulk-row]')] : [];
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const values = [
        ...['length', 'width', 'thickness'].map(key =>
          String((row.querySelector(`[data-x2-kho-bulk-dim="${key}"]`) || {}).value || '').trim()),
        ...['A', 'A1', 'B'].map(type =>
          String((row.querySelector(`[data-x2-kho-bulk-qty="${type}"]`) || {}).value || '').trim())
      ];
      const checked = khoBulkItemsFromValues(values, i + 1);
      if (checked.error) return { items: [], error: checked.error };
      items.push(...checked.items);
    }
    return { items, error: '' };
  }
  // ─── TRẠNG THÁI SẤY của lô (nhãn/màu đúng chuẩn Kanban — js/kanban.js) ──
  // Dùng cho (a) chip trên thẻ lô Kho + bảng tồn và (b) LỌC NGUỒN của phiếu
  // xuất: Bào Tinh / Bullig chỉ nhận lô ĐÃ SẤY 2 · phiếu xuất Sấy 2 chỉ nhận lô
  // ĐÃ SẤY 1 → KHÔNG chọn nhầm lô (yêu cầu 14/11/2026).
  // Thứ tự ưu tiên: công đoạn HIỆN TẠI → mốc stageHistory THẬT → khai báo
  // dryStage (lô nhập thẳng vào Kho) → Chưa sấy. Lô cũ không có stageHistory
  // thì suy theo thứ tự Sấy 1 → Sấy 2 → Kho (batchPassedStage).
  const KHO_DRY_STATUS = {
    'say2': {
      key: 'say2', label: 'Sấy 2', cls: 'dry-say2',
      title: 'Trạng thái sấy: Sấy 2 — đã xong sấy, chọn được cho phiếu xuất kho → Bào Tinh / Bullig.'
    },
    'say1': {
      key: 'say1', label: 'Sấy 1', cls: 'dry-say1',
      title: 'Trạng thái sấy: Sấy 1 — mới qua Sấy 1 (chưa qua Sấy 2): là nguồn chọn cho Sấy 2 ở thẻ Than Hóa + Sấy, CHƯA chọn được cho phiếu Bào Tinh / Bullig.'
    },
    'chua-say': {
      key: 'chua-say', label: 'Chưa sấy', cls: 'dry-chua',
      title: 'Trạng thái sấy: Chưa sấy — lô chưa được ghi nhận qua Sấy 1 / Sấy 2 (nhập thẳng vào Kho hoặc dữ liệu cũ chưa khai). Sửa được ở form Sửa lô (ô "Trạng Thái Sấy").'
    }
  };
  function khoLotDryStatusOf(b) {
    if (!b) return KHO_DRY_STATUS['chua-say'];
    if (b.stage === 'say1') return KHO_DRY_STATUS.say1;
    if (b.stage === 'say2') return KHO_DRY_STATUS.say2;
    if (batchPassedStage(b, 'say2') || b.dryStage === 'say2') return KHO_DRY_STATUS.say2;
    if (batchPassedStage(b, 'say1') || b.dryStage === 'say1') return KHO_DRY_STATUS.say1;
    return KHO_DRY_STATUS['chua-say'];
  }
  // Chip trạng thái sấy dùng chung (thẻ lô gắn phiếu + bảng Tồn theo từng lô)
  function khoDryChipHtml(b) {
    const s = khoLotDryStatusOf(b);
    return `<span class="tag-badge ${s.cls}" title="${escapeHTML(s.title)}"><i data-lucide="thermometer" style="width:10px;height:10px;"></i> ${s.label}</span>`;
  }
  // TRẠNG THÁI SẤY cần có của lô NGUỒN theo MỤC ĐÍCH XUẤT đang chọn trên form:
  //   Bào Tinh / Bullig → chỉ lô ĐÃ SẤY 2 (ra sản xuất được ngay)
  //   Xuất Sấy 2 (phiếu do hệ thống sinh) → chỉ lô ĐÃ SẤY 1 (nguồn để sấy tiếp)
  //   Khác → '' = KHÔNG lọc (mục đích tự do — hiện mọi lô). Trả '' = tất cả.
  function khoPurposeDryNeed() {
    const p = khoNormPurpose(((document.getElementById('x2-kho-purpose') || {}).value) || '');
    if (p === 'baotinh' || p === 'bullig') return 'say2';
    if (p === 'say2') return 'say1';
    return '';
  }
  // Số NGÀY đã ở từng công đoạn của 1 lô Kho (Sấy 1 · Sấy 2 · Kho) — cùng cách
  // tính với thẻ nguồn Than Hóa + Sấy (alStageDaysOf trong js/batch-modals.js).
  // Sao chép logic tại đây để tránh vòng lặp import (batch-modals không được
  // nhập ngược từ xuong2).
  function khoStageDaysOf(batch) {
    const out = { say1: 0, say2: 0, kho: 0 };
    if (!batch) return out;
    const hist = getBatchStageHistory(batch);
    (hist || []).forEach((h, idx) => {
      if (!h || !(h.stage in out)) return;
      out[h.stage] += getHistoryEntryDays(hist, idx) || 0;
    });
    return out;
  }
  // Thẻ lô trong danh sách gắn phiếu (2 dòng như thẻ nguồn "Thêm Lô Sấy Mới")
  function khoLotCardHtml(b, alloc) {
    const rem = khoLotRemainingOf(b, alloc);
    const over = khoOverAllocOf(b, alloc);
    const picked = khoNotePicked[b.id] != null;
    const useCls = String(b.useFor || '').toLowerCase().includes('bullig') ? 'use-bullig' : 'use-van';
    const outRounds = khoOutRoundCountOf(b);
    const btLbl = baoTinhUsedLabel(b);   // chip "ĐÃ BÀO X/Y THANH" — đối chiếu ô Chọn Thanh của thẻ Bào Tinh
    const stageDays = khoStageDaysOf(b); // badge đếm ngày S1/S2/K — cùng mẫu thẻ Than Hóa + Sấy
    return `<div class="kho-lot-card${picked ? ' picked' : ''}" data-kho-lot="${escapeHTML(b.id)}">
      <div class="kho-lot-line1"><strong>${escapeHTML(b.code || '—')}</strong> · ${escapeHTML(b.location || '—')} · ${khoLotLenOf(b)}×${khoLotWidOf(b)}×${khoLotThkOf(b)} mm · ${escapeHTML(b.bambooType || '—')} · còn <strong>${fmtThanh(rem)}</strong> thanh</div>
      <div class="kho-lot-line2"><span class="al-use-tag ${useCls}">${escapeHTML(b.useFor || 'Ván')}</span>
        ${khoDryChipHtml(b)}
        <span class="al-day-badge day-s1" title="Số ngày đã ở Sấy 1">S1-${stageDays.say1} ngày</span>
        <span class="al-day-badge day-s2" title="Số ngày đã ở Sấy 2">S2-${stageDays.say2} ngày</span>
        <span class="al-day-badge day-k" title="Số ngày đã ở Kho">K-${stageDays.kho} ngày</span>
        ${outRounds > 0 ? `<span class="kho-round-badge" title="Số lần lô này đã RA khỏi kho (sang Sấy 2) rồi NHẬP lại — mỗi lần đi đều có PHIẾU XUẤT TỰ ĐỘNG nên tồn không bị nhân đôi">ra/vào kho ${outRounds} lần</span>` : ''}${over > 0 ? `<span class="kho-over-badge" title="Phiếu xuất ĐÃ DUYỆT đang ghi vượt SỐ LƯỢNG CHUẨN của lô (${fmtThanh(over)} thanh) — bấm 'Rà soát sổ kho' hoặc xem Lịch Sử sửa đổi để kiểm tra phiếu bù cũ">⚠ phiếu vượt ${fmtThanh(over)} thanh</span>` : ''}${btLbl ? `<span class="tag-badge tag-baotinh-used" title="Số thanh lô này đã ghi ở các lượt Bào Tinh — đối chiếu với ô Chọn Thanh của thẻ Bào Tinh"><i data-lucide="sparkles" style="width:10px;height:10px;"></i> ${escapeHTML(btLbl)}</span>` : ''}</div>
      ${picked ? `<div class="kho-lot-qty-row"><label>Số thanh xuất từ lô này:</label><input type="number" min="1" max="${rem}" step="1" value="${khoPickedQtyOf(b.id)}" data-kho-lot-qty="${escapeHTML(b.id)}"></div>` : ''}
    </div>`;
  }
  function renderX2KhoLotsList(allocation) {
    const list = document.getElementById('x2-kho-lots-list');
    if (!list) return;
    const alloc = allocation || khoFifoAllocation();
    const q = khoLotsQuery.trim().toLowerCase();
    const qQty = khoLotsQtyQuery.trim();
    let items = khoLotPickerList(alloc);
    // Ô ① — TÌM NHANH: CHỈ khớp khi lô KHÔNG bị lọc ở trên (khoLotPickerList) —
    // nhãn trạng thái sấy cũng nối vào chuỗi tìm (gõ "sấy 2" / "sấy 1" / "chưa sấy")
    if (q) items = items.filter(b => `${b.code || ''} ${b.location || ''} ${b.length}x${b.width}x${b.thickness} ${b.bambooType || ''} ${b.useFor || ''} ${khoLotDryStatusOf(b).label}`.toLowerCase().includes(q));
    // Ô ② — TÌM THEO SỐ LƯỢNG: chỉ so SỐ (bỏ dấu phân cách nghìn) — điều kiện VÀ với ô chữ
    if (qQty) {
      const digits = qQty.replace(/\D/g, '');
      if (digits) items = items.filter(b => String(Math.round(khoLotRemainingOf(b, alloc))).includes(digits));
    }
    // Dòng giải thích khi đang LỌC NGUỒN theo mục đích xuất (tránh tưởng "mất lô")
    const need = khoPurposeDryNeed();
    const needLabel = need ? ((KHO_DRY_STATUS[need] || {}).label || '') : '';
    const filterNote = need
      ? `<div class="al-filter-note" title="Phiếu xuất theo mục đích này chỉ nhận lô ${needLabel} — lô khác trạng thái sấy đã được ẩn để khỏi chọn nhầm. Chọn mục đích "Khác" nếu cần xuất mọi loại lô.">Đang lọc: chỉ hiện lô <strong>${needLabel}</strong> (theo Mục Đích Xuất)</div>`
      : '';
    const needTxt = need ? ` ${needLabel}` : '';
    if (!items.length) {
      list.innerHTML = filterNote + ((q || qQty)
        ? `<div class="al-empty">— Không có lô nào khớp "${escapeHTML([q, qQty].filter(Boolean).join(' · '))}" —</div>`
        : `<div class="al-empty">— Không có lô${needTxt} còn hàng ở Kho${need ? ' — mục đích xuất này chỉ nhận lô ' + needLabel : ''} —</div>`);
    }
    else {
      list.innerHTML = filterNote + items.map(b => khoLotCardHtml(b, alloc)).join('');
    }
    // chip đếm "N đã chọn" trên nút mở danh sách (mẫu ô đếm của Thêm Lô Sấy Mới)
    khoSyncPickedCount();
  }
  // Cập nhật ô đếm "N đã chọn" — gọi riêng khi danh sách lô ĐANG ĐÓNG (đổi mục
  // đích xuất có thể vừa bỏ lô không khớp → ô đếm phải đổi theo).
  function khoSyncPickedCount() {
    const countEl = document.getElementById('x2-kho-picked-count');
    if (!countEl) return;
    const n = Object.keys(khoNotePicked).length;
    countEl.textContent = n ? `${n} đã chọn` : 'Chưa chọn';
    countEl.classList.toggle('has-pick', n > 0);
  }
  function khoSetLotsQuery(v) { khoLotsQuery = String(v || ''); renderX2KhoLotsList(); }
  function khoSetLotsQtyQuery(v) { khoLotsQtyQuery = String(v || ''); renderX2KhoLotsList(); }
  // ĐỔI "MỤC ĐÍCH XUẤT" → lọc lại danh sách lô nguồn + BỎ các lô đã chọn
  // không còn là nguồn của mục đích mới (tránh chọn nhầm lô). Khi đang SỬA
  // phiếu thì GIỮ nguyên lô của phiếu (dữ liệu đã lưu — người dùng tự bỏ tích).
  function khoOnPurposeChange() {
    const need = khoPurposeDryNeed();
    if (need && !khoNoteEditId) {
      const bad = Object.keys(khoNotePicked).filter(id => {
        const b = (state.batches || []).find(x => x && x.id === id);
        return b && khoLotDryStatusOf(b).key !== need;
      });
      if (bad.length) {
        const codes = bad.map(id => {
          const b = (state.batches || []).find(x => x && x.id === id);
          return (b && b.code) || id;
        });
        bad.forEach(id => { delete khoNotePicked[id]; });
        const lbl = (KHO_DRY_STATUS[need] || {}).label || '';
        showToast(`Đã bỏ ${bad.length} lô không phải nguồn "${lbl}" của mục đích xuất mới: ${codes.join(', ')}`, 'error');
      }
    }
    if (khoLotsOpen) renderX2KhoLotsList();
    else khoSyncPickedCount();   // danh sách đang đóng → vẫn phải cập nhật ô đếm
    renderX2KhoCalc();
  }

  // Bấm thẻ = CHỌN / BỎ CHỌN (không ô vuông tích — như thẻ nguồn Thêm Lô Sấy Mới)
  function khoOnLotsPanelClick(e) {
    if (e.target && e.target.closest && e.target.closest('[data-kho-lot-qty]')) return; // ô số lượng tự xử qua input
    const card = e.target && e.target.closest ? e.target.closest('[data-kho-lot]') : null;
    if (card) khoPickLot(card.getAttribute('data-kho-lot'));
  }
  // Gõ ô số lượng = đổi phần xuất của lô đó (kẹp trong phần còn lại của lô)
  function khoOnLotsQtyInput(e) {
    const input = e.target && e.target.closest ? e.target.closest('[data-kho-lot-qty]') : null;
    if (!input) return;
    khoSetLotQty(input.getAttribute('data-kho-lot-qty'), input.value, input);
  }
  // Đặt số thanh xuất của 1 thẻ lô (dùng cho ô nhập trong thẻ + test) — kẹp 0..còn lại
  function khoSetLotQty(id, qty, inputEl) {
    const b = (state.batches || []).find(x => x && x.id === id);
    const alloc = b ? khoFifoAllocation() : null;
    const max = b ? khoLotRemainingOf(b, alloc) : 0;
    let v = Math.floor(Number(qty) || 0);
    const el = inputEl || null;
    if (v > max) { v = max; if (el && el != null) el.value = max; }
    if (v <= 0) { delete khoNotePicked[id]; renderX2KhoLotsList(alloc); }
    else khoNotePicked[id] = v;
    renderX2KhoCalc(alloc);
    return v;
  }
  // Gợi ý kích thước TỒN LỖI theo nguồn đang chọn (datalist)
  function fillX2KhoSizeSuggestions() {
    const dl = document.getElementById('x2-kho-size-list');
    const src = (document.getElementById('x2-kho-source') || {}).value || 'baotinh_loi';
    const method = (document.getElementById('x2-kho-method') || {}).value || 'tieu_huy';
    // Thanh Tóp chọn theo danh sách cỡ trước bào; ô nhập cỡ tay được ẩn.
    const grp = document.getElementById('x2-kho-size-group');
    if (grp) grp.style.display = (src === 'top_other' || src === 'khac') ? 'none' : '';
    syncX2KhoTopRecycleRows(src, method);
    renderX2KhoTopPicker(src, method);
    syncX2KhoTopSizeFields();
    const locList = document.getElementById('x2-kho-top-location-list');
    if (locList) locList.innerHTML = khoLocationsInUse()
      .map(l => `<option value="${escapeHTML(l)}"></option>`).join('');
    if (!dl) return;
    let rows = [];
    if (src === 'baotinh_loi') rows = baoTinhDefectStock();
    else if (src === 'bullig_loi') rows = bulligDefectStock();
    else if (src === 'nan_loai_han') rows = nanRejectStock();
    else if (src === 'top_other') rows = baoTinhTopSizeRows();
    dl.innerHTML = rows.map(x => `<option value="${escapeHTML(x.sizeKey)}"></option>`).join('');
  }
  // Ô tự tính: nguồn · số thanh · m³ · chặn vượt tồn (tô đỏ ô số lượng)
  function renderX2KhoCalc(allocation) {
    const el = document.getElementById('x2-kho-calc');
    if (!el) return;
    const type = khoNoteTypeOf();
    const qtyEl = document.getElementById('x2-kho-qty');
    const qty = Math.floor(Number((qtyEl || {}).value) || 0);
    if (type === 'xuat') {
      // PHIẾU XUẤT: tổng gồm thẻ lô đã chọn và lô mới đang nhập theo bảng kê.
      const picked = khoPickedTotal();
      const bulk = khoBulkEntry ? readKhoBulkRows() : { items: [], error: '' };
      const bulkQty = bulk.items.reduce((sum, item) => sum + item.quantity, 0);
      const bulkM3 = bulk.items.reduce((sum, item) =>
        sum + calculateVolume(item.length, item.width, item.thickness, item.quantity), 0);
      const total = picked + bulkQty;
      let alloc = allocation || null;
      let text = '';
      if (bulk.error) {
        text = `<span class="kho-warn">${escapeHTML(bulk.error)}</span>`;
      } else if (total > 0) {
        if (!alloc) alloc = khoFifoAllocation();
        const pickedLots = Object.keys(khoNotePicked).map(id => ({ batchId: id, qty: khoPickedQtyOf(id) }));
        const m3 = khoNoteM3Of(pickedLots) + bulkM3;
        const countLabel = [
          picked > 0 ? `${Object.keys(khoNotePicked).length} lô tồn` : '',
          bulkQty > 0 ? `${bulk.items.length} lô mới` : ''
        ].filter(Boolean).join(' + ');
        text = `Tổng phiếu (${countLabel}): <strong>${fmtThanh(total)}</strong> thanh · ${m3.toFixed(3)} m³`;
        // ① Chặn theo TỒN TỪNG LÔ đang gắn (dữ liệu thật) → đỏ, bấm Lưu sẽ bị từ chối
        const bad = khoLotsOverflow(pickedLots, alloc);
        if (bad.length) {
          const b0 = bad[0];
          text += ` · <span class="kho-warn" title="Mỗi lô không được xuất quá phần CÒN LẠI của chính nó — bấm Lưu sẽ bị từ chối">VƯỢT tồn lô ${escapeHTML(b0.code)} (còn ${fmtThanh(b0.cap)} thanh)</span>`;
        }
        // ② Lệch SỔ (phiếu bù cũ ghi hơn sức chứa) → CHỈ cảnh báo vàng, KHÔNG chặn
        else {
          const sum = khoStockSummary(alloc);
          if (sum.mismatchThanh >= 1 || sum.honestThanh < total) {
            text += ` · <span class="kho-warn" style="color:#b45309;" title="Sổ kho đang lệch (phiếu bù cũ ghi nhiều hơn sức chứa, xem chip ⚠ ở thanh tồn) — chỉ là CẢNH BÁO, vẫn tạo được phiếu nếu các lô đã chọn còn tồn">⚠ Sổ kho lệch — không chặn phiếu gắn lô còn tồn</span>`;
          }
        }
      } else {
        text = 'Chưa chọn thẻ lô — bấm \"Chọn Lô Gắn Phiếu\" (tổng phiếu tự cộng từ số thanh các thẻ)';
      }
      el.innerHTML = text;
      if (qtyEl) qtyEl.classList.remove('kho-qty-bad');
    } else {
      const src = (document.getElementById('x2-kho-source') || {}).value || 'baotinh_loi';
      const method = (document.getElementById('x2-kho-method') || {}).value || 'tieu_huy';
      const sizeKey = ((document.getElementById('x2-kho-size') || {}).value || '').trim();
      const avail = khoScrapRemainingOf(src, sizeKey);
      let text = `Nguồn: <strong>${KHO_SOURCE_LABELS[src] || escapeHTML(src)}</strong>`;
      if (sizeKey) text += ` · kích thước <strong>${escapeHTML(sizeKey)}</strong>`;
      let dims = null;
      if (src === 'nan_loai_han') {
        const row = nanRejectStock().find(x => x.sizeKey === sizeKey);
        if (row && row.dims && row.dims.length === 3) dims = row.dims.map(Number);
      } else if (src !== 'khac') {
        const row = src === 'baotinh_loi'
          ? baoTinhDefectStock().find(x => x.sizeKey === sizeKey)
          : src === 'bullig_loi'
            ? bulligDefectStock().find(x => x.sizeKey === sizeKey)
            : null;
        if (row && row.dims && row.dims.length === 3) dims = row.dims.map(Number);
      }
      if (!dims && sizeKey) {
        const parsed = sizeKey.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
        if (parsed.length >= 3) dims = parsed.slice(0, 3);
      }
      text += ` · Số lượng thanh: <strong>${fmtThanh(qty)}</strong>`;
      if (dims && qty > 0) text += ` · <strong>${calculateVolume(dims[0], dims[1], dims[2], qty).toFixed(3)} m³</strong>`;
      if (avail != null) {
        text += ` · tồn lỗi: <strong>${fmtThanh(avail)}</strong> thanh`;
        if (qty > avail) text += ` · <span class="kho-warn">VƯỢT tồn lỗi</span>`;
      }
      el.innerHTML = text;
      if (qtyEl && avail != null) qtyEl.classList.toggle('kho-qty-bad', qty > avail);
    }
  }

  // ─── TỒN TRUNG GIAN: THANH TÓP THEO TỪNG KÍCH THƯỚC ────────────
  // Thanh Tóp lấy kích thước thanh thô đầu vào (inSizeKey/inDims), không lấy kích thước sau bào.
  // Phiếu tái chế/tiêu hủy Thanh Tóp ghi sizeKey để trừ đúng đúng cỡ, không gom mù.
  function baoTinhTopSizeRows() {
    const map = new Map();
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || (r.kind !== 'tinh' && r.kind !== 'ha_cap')) return;
      const qtyTop = Number(r.qtyTop) || 0;
      if (!(qtyTop > 0)) return;
      const inDims = Array.isArray(r.inDims) ? r.inDims.map(Number) : [];
      let sizeKey = String(r.inSizeKey || '').trim();
      let dims = inDims.length === 3 ? inDims : [];
      if (sizeKey && (!dims.length || dims.some(v => !(v > 0)))) {
        const parsed = sizeKey.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
        if (parsed.length >= 3) {
          dims = parsed.slice(0, 3);
          sizeKey = dimKeyOf(dims[0], dims[1], dims[2]);
        }
      }
      if (sizeKey && dims.length !== 3) {
        const parsed = sizeKey.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
        if (parsed.length >= 3) dims = parsed.slice(0, 3);
      }
      if (!sizeKey && dims.length === 3) sizeKey = dimKeyOf(dims[0], dims[1], dims[2]);
      if (!sizeKey) sizeKey = '—';
      if (!dims.length) dims = [0, 0, 0];
      const cur = map.get(sizeKey) || { sizeKey, dims, total: 0, used: 0 };
      cur.total += qtyTop;
      map.set(sizeKey, cur);
    });

    let legacyUsed = 0;
    khoApprovedScrapNotes('top_other').forEach(n => {
      const key = String(n.sizeKey || '').trim();
      const qty = Number(n.qty) || 0;
      if (key) {
        const row = map.get(key);
        if (row) row.used += qty;
        else legacyUsed += 0;
      } else {
        legacyUsed += qty;
      }
    });
    (state.batches || []).forEach(b => {
      if (!b || b.topBundle !== true) return;
      const key = String(b.topSizeKey || '').trim();
      const qty = Number(b.quantity) || 0;
      if (!key || !(qty > 0)) return;
      const row = map.get(key);
      if (row) row.used += qty;
    });
    const rows = [...map.values()].map(row => {
      const remaining = Math.max(0, row.total - row.used);
      return Object.assign({}, row, { remaining });
    }).sort((a, b) => b.remaining - a.remaining);
    if (legacyUsed > 0) {
      let left = legacyUsed;
      for (const row of rows) {
        if (left <= 0) break;
        const take = Math.min(row.remaining, left);
        row.remaining -= take;
        row.used += take;
        left -= take;
      }
    }
    return rows.filter(row => row.remaining > 0);
  }
  function baoTinhTopOtherStock() {
    const rows = baoTinhTopSizeRows();
    const remaining = rows.reduce((sum, row) => sum + row.remaining, 0);
    let total = 0;
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || (r.kind !== 'tinh' && r.kind !== 'ha_cap')) return;
      total += (Number(r.qtyTop) || 0);
    });
    const used = Math.max(0, total - remaining);
    return { total, used, remaining };
  }

  // ─── RENDER CÁC KHỐI CỦA THẺ KHO NAN ─────────────────────────
  // Thanh tồn trên cùng: 3 Ô KPI (Tồn Kho · Đang sấy · Tổng trong nhà máy) + chip chờ duyệt / thiếu phiếu
  function renderX2KhoStockBar() {
    const bar = document.getElementById('x2-kho-stock-bar');
    if (!bar) return;
    const s = khoStockSummary();
    const fmt = v => Math.round(v).toLocaleString('vi-VN');
    // 3 Ô KPI — nhãn NGẮN; mọi câu giải thích chỉ nằm trong title (tooltip)
    const parts = [
      `<span class="kho-kpi kho-kpi-kho" title="Tồn Kho THỰC = (số lần nhập kho × số lượng) − phiếu xuất ĐÃ DUYỆT. Lô đã xuất hết được ẨN (công tắc ở bảng Tồn Theo Lô)."><span class="kho-kpi-label"><i data-lucide="warehouse"></i> Tồn Kho:</span> <strong>${fmt(s.remainingThanh)} thanh</strong> · ${s.remainingM3.toFixed(2)} m³ · ${s.liveLots} lô</span>`,
      `<span class="kho-kpi kho-kpi-say" title="Nan ĐANG SẤY (Sấy 1 + Sấy 2 — chưa vào kho). Số này KHÔNG trừ phiếu kho."><span class="kho-kpi-label"><i data-lucide="flame"></i> Đang sấy:</span> <strong>${fmt(s.poolSayThanh)} thanh</strong> · S1 ${fmt(s.poolSay1Thanh)} + S2 ${fmt(s.poolSay2Thanh)}</span>`,
      `<span class="kho-kpi kho-kpi-total" title="TỔNG nan trong nhà máy = Tồn Kho + nan đang sấy — con số dùng cho bảng Kế Hoạch."><span class="kho-kpi-label"><i data-lucide="layers"></i> Tổng trong nhà máy:</span> <strong>${fmt(s.poolThanh)} thanh</strong></span>`
    ];
    if (s.pendingCount) parts.push(`<span class="kho-pending-chip" title="Phiếu chờ Ban lãnh đạo duyệt — CHƯA trừ tồn"><i data-lucide="clock"></i> ${s.pendingCount} phiếu chờ duyệt (${fmt(s.pendingQty)} thanh)</span>`);
    if (s.overAlloc > 0) parts.push(`<span class="kho-warn-chip" title="Phiếu đã duyệt vượt sức chứa của các lô đang ở Kho — hãy gắn lô hoặc nhập kho bổ sung">⚠ Vượt ${fmt(s.overAlloc)} thanh chưa gắn lô</span>`);
    if (s.overThanh > 0) parts.push(`<button type="button" class="kho-warn-chip kho-warn-btn" data-kho-warn="over" title="Phiếu xuất ĐÃ DUYỆT ghi vượt SỐ LƯỢNG CHUẨN của lô (thường do phiếu bù cũ bị nhân / phiếu tay trùng). Bấm để xem CHI TIẾT từng lô + Chốt lệch (Admin/BQL).${s.overAckThanh > 0 ? ` Đã chốt lệch ${fmt(s.overAckThanh)} thanh.` : ''}">⚠ ${s.overLots} lô phiếu vượt số lượng (${fmt(s.overThanh)} thanh) · Chi tiết</button>`);
    if (s.mismatchThanh >= 1) parts.push(`<button type="button" class="kho-warn-chip kho-warn-btn" data-kho-warn="mismatch" title="Hệ thống ghi đã dùng (Bào Tinh / Bullig / quay lại Sấy 2) nhiều hơn số phiếu kho ĐÃ DUYỆT — bấm để xem CHI TIẾT lô nào còn thiếu; nút 'Rà soát sổ kho' sẽ bổ sung phiếu bù (chỉ Admin / Ban Quản Lý).">⚠ Thiếu phiếu kho ${fmt(s.mismatchThanh)} thanh · Chi tiết</button>`);
    bar.innerHTML = parts.join('');
  }
  // ─── CHI TIẾT CẢNH BÁO TỒN KHO + CHỐT LỆCH (17/10/2026) ──────────────
  // 2 chip cảnh báo trên thanh tồn nay BẤM ĐƯỢC → mở #modal-kho-warn:
  //  • 'over'     — lô có tổng phiếu xuất ĐÃ DUYỆT > sức chứa (số lần nhập × quantity):
  //                 liệt kê phiếu theo mục đích + các lượt Bullig/Bào Tinh gây vượt.
  //  • 'mismatch' — lô có sổ suy ra > phiếu đã duyệt (thiếu phiếu).
  // "Chốt lệch" lưu batch.khoOverAck = { qty, at, by, name } → cảnh báo không hiện
  let khoWarnKind = '';
  function khoWarnOverRows() {
    const alloc = khoFifoAllocation();
    const rows = [];
    (state.batches || []).filter(b => b && b.stage === 'kho').forEach(b => {
      const cap = khoInCountOf(b) * (Number(b.quantity) || 0);
      const used = alloc.byLot.get(b.id) || 0;
      const over = Math.max(0, used - cap);
      const ack = Math.max(0, Number(b.khoOverAck && b.khoOverAck.qty) || 0);
      if (over <= ack) return;
      // Phiếu đã duyệt của lô — gộp theo MỤC ĐÍCH + nguồn (Hệ thống / Tay)
      const byPurpose = {};
      (state.khoNotes || []).forEach(n => {
        if (!n || n.type !== 'xuat' || n.status !== 'da_duyet') return;
        const q = (Array.isArray(n.lots) ? n.lots : []).reduce((s, l) =>
          s + (String((l && l.batchId) || '') === String(b.id) ? (Number(l.qty) || 0) : 0), 0);
        if (q <= 0) return;
        const key = `${KHO_PURPOSE_LABELS[khoNormPurpose(n.purpose)] || 'Khác'} · ${n.createdBy === 'system' ? 'hệ thống' : 'tay'}`;
        byPurpose[key] = (byPurpose[key] || 0) + q;
      });
      // Lượt Bullig / Bào Tinh đang lấy thanh của lô (để biết vượt do đâu)
      const rounds = [];
      (state.xuong2BulligRecords || []).forEach(r => {
        if (!r || r.kind !== 'gc') return;
        const srcs = (Array.isArray(r.sources) && r.sources.length)
          ? r.sources
          : [{ batchId: r.batchId, qty: r.qtyIn != null ? (Number(r.qtyIn) || 0) : (Number(r.quantity) || 0) }];
        srcs.forEach(s => {
          if (String((s && s.batchId) || '') !== String(b.id)) return;
          rounds.push({ date: r.date || '', kind: 'Bullig', qty: Number(s.qty) || 0 });
        });
      });
      (state.xuong2BaoTinhRecords || []).forEach(r => {
        if (!r || r.kind !== 'tinh') return;
        const srcs = (Array.isArray(r.sources) && r.sources.length)
          ? r.sources : [{ batchId: r.batchId, qty: (Number(r.qtyOk) || 0) + (Number(r.qtyErr) || 0) }];
        srcs.forEach(s => {
          if (String((s && s.batchId) || '') !== String(b.id)) return;
          rounds.push({ date: r.date || '', kind: 'Bào tinh', qty: Number(s.qty) || 0 });
        });
      });
      rows.push({ b, cap, used, over, ack, byPurpose, rounds });
    });
    return rows.sort((a, b) => (b.over - b.ack) - (a.over - a.ack));
  }
  function khoWarnMismatchRows() {
    const s = khoStockSummary();
    return (s.mismatchLots || []).map(x => {
      const b = (state.batches || []).find(y => y && y.id === x.id);
      return b ? { b, diff: x.diff, derived: khoDerivedOutOf(x.id) } : null;
    }).filter(Boolean).sort((a, b) => b.diff - a.diff);
  }
  function khoWarnRowHtml(r, kind) {
    const b = r.b;
    const ack = kind === 'over' ? r.ack : 0;
    if (kind === 'mismatch') {
      return `<div class="kho-warn-row">
        <div class="kho-warn-line1"><strong>${escapeHTML(b.code || '—')}</strong> · ${escapeHTML(b.location || '—')} ·
          ${Number(b.length) || 0}×${Number(b.width) || 0}×${Number(b.thickness) || 0} mm · ${escapeHTML(b.bambooType || '—')}</div>
        <div class="kho-warn-line2">Sổ suy ra <strong>${fmtThanh(r.derived)}</strong> thanh · Thiếu phiếu <strong style="color:#b91c1c;">${fmtThanh(r.diff)}</strong> thanh</div>
        <div class="kho-warn-actions"><button type="button" class="btn btn-outline btn-sm" data-kho-warn-edit="${escapeHTML(b.id)}"><i data-lucide="edit-3"></i> Mở thẻ lô</button></div>
      </div>`;
    }
    const purposeTxt = Object.keys(r.byPurpose).length
      ? Object.keys(r.byPurpose).map(k => `${escapeHTML(k)}: <strong>${fmtThanh(r.byPurpose[k])}</strong>`).join(' · ')
      : '—';
    const roundTxt = r.rounds.length
      ? r.rounds.map(x => `${escapeHTML(x.kind)} ${formatDateDDMMYY(x.date)}: <strong>${fmtThanh(x.qty)}</strong>`).join(' · ')
      : '—';
    return `<div class="kho-warn-row">
      <div class="kho-warn-line1"><strong>${escapeHTML(b.code || '—')}</strong> · ${escapeHTML(b.location || '—')} ·
        ${Number(b.length) || 0}×${Number(b.width) || 0}×${Number(b.thickness) || 0} mm · ${escapeHTML(b.bambooType || '—')}</div>
      <div class="kho-warn-line2">SL <strong>${fmtThanh(b.quantity)}</strong> × ${khoInCountOf(b)} lần nhập = <strong>${fmtThanh(r.cap)}</strong>
        · Đã xuất <strong>${fmtThanh(r.used)}</strong>
        · <span style="color:#b91c1c;font-weight:700;">Vượt ${fmtThanh(r.over - ack)} thanh</span>
        ${ack > 0 ? `<span class="kho-ack-chip" title="Đã chốt lệch ${fmtThanh(ack)} thanh — cảnh báo không tính phần này">đã chốt ${fmtThanh(ack)}</span>` : ''}</div>
      <div class="kho-warn-line3">Phiếu đã duyệt: ${purposeTxt}</div>
      <div class="kho-warn-line3">Lượt lấy thanh: ${roundTxt}</div>
      <div class="kho-warn-actions">
        <button type="button" class="btn btn-outline btn-sm" data-kho-warn-edit="${escapeHTML(b.id)}"><i data-lucide="edit-3"></i> Mở thẻ lô</button>
        ${r.rounds.some(x => x.kind === 'Bullig') ? `<button type="button" class="btn btn-outline btn-sm" data-kho-warn-card="x2-bullig-card"><i data-lucide="layers"></i> Mở thẻ Bullig</button>` : ''}
        ${r.rounds.some(x => x.kind === 'Bào tinh') ? `<button type="button" class="btn btn-outline btn-sm" data-kho-warn-card="x2-bao-tinh-card"><i data-lucide="sparkles"></i> Mở thẻ Bào Tinh</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" data-kho-warn-ack="${escapeHTML(b.id)}" title="Chốt phần lệch này (không sửa dữ liệu gốc, có ghi lịch sử)"><i data-lucide="check"></i> Chốt lệch</button>
        ${ack > 0 ? `<button type="button" class="btn btn-outline btn-sm" data-kho-warn-unack="${escapeHTML(b.id)}" title="Bỏ chốt — cảnh báo hiện lại"><i data-lucide="rotate-ccw"></i> Bỏ chốt</button>` : ''}
      </div>
    </div>`;
  }
  function renderKhoWarnDetail(kind) {
    const box = document.getElementById('kho-warn-body');
    const title = document.getElementById('kho-warn-title');
    if (!box) return;
    const k = kind || khoWarnKind || 'over';
    khoWarnKind = k;
    const rows = k === 'over' ? khoWarnOverRows() : khoWarnMismatchRows();
    if (title) {
      title.innerHTML = k === 'over'
        ? `<i data-lucide="alert-triangle"></i> Chi tiết lô có phiếu xuất vượt số lượng (${rows.length} lô)`
        : `<i data-lucide="alert-triangle"></i> Chi tiết lô thiếu phiếu kho (${rows.length} lô)`;
    }
    box.innerHTML = rows.length
      ? rows.map(r => khoWarnRowHtml(r, k)).join('')
      : '<div class="al-empty">— Không còn lô nào trong cảnh báo này —</div>';
    initLucide();
  }
  function openKhoWarnModal(kind) {
    khoWarnKind = kind === 'mismatch' ? 'mismatch' : 'over';
    renderKhoWarnDetail(khoWarnKind);
    const ov = document.getElementById('modal-kho-warn');
    if (ov) { ov.hidden = false; ov.classList.add('show'); }
    initLucide();
  }
  function closeKhoWarnModal() {
    const ov = document.getElementById('modal-kho-warn');
    if (ov) { ov.classList.remove('show'); ov.hidden = true; }
  }

  // CHỐT LỆCH: ghi nhận phần vượt đã được duyệt (Admin/BQL) — chỉ để tắt cảnh báo,
  // KHÔNG sửa quantity / phiếu gốc; lưu trên lô nên đi theo batches (mây/file/history).
  function khoAckOverAlloc(id) {
    if (!requireEditPermission()) return;
    if (!canArea('ap.kho', 'approve')) { showToast('Bạn không có quyền chốt lệch tồn kho — liên hệ Quản Trị.', 'error'); return; }
    const b = (state.batches || []).find(x => x && x.id === String(id || ''));
    if (!b) return;
    const cap = khoInCountOf(b) * (Number(b.quantity) || 0);
    const used = khoFifoAllocation().byLot.get(b.id) || 0;
    const over = Math.max(0, used - cap);
    const ack = Math.max(0, Number(b.khoOverAck && b.khoOverAck.qty) || 0);
    if (over <= ack) { showToast('Lô này không còn phần vượt cần chốt.', 'success'); return; }
    pushUndo('Chốt lệch tồn kho');
    b.khoOverAck = { qty: over, at: new Date().toISOString(), by: khoUserKey(), name: khoUserName() };
    b.updatedAt = b.khoOverAck.at;
    storageModule().then(m => m && m.saveData()).catch(() => {});
    renderAll();
    renderKhoWarnDetail(khoWarnKind);
    showToast(`Đã chốt lệch ${fmtThanh(over - ack)} thanh cho lô ${b.code || b.id}.`, 'success');
  }
  function khoClearOverAck(id) {
    if (!requireEditPermission()) return;
    if (!canArea('ap.kho', 'approve')) { showToast('Bạn không có quyền bỏ chốt lệch — liên hệ Quản Trị.', 'error'); return; }
    const b = (state.batches || []).find(x => x && x.id === String(id || ''));
    if (!b || !b.khoOverAck) return;
    if (!confirm(`Bỏ chốt lệch của lô ${b.code || b.id}? Cảnh báo sẽ hiện lại.`)) return;
    pushUndo('Bỏ chốt lệch tồn kho');
    delete b.khoOverAck;
    b.updatedAt = new Date().toISOString();
    storageModule().then(m => m && m.saveData()).catch(() => {});
    renderAll();
    renderKhoWarnDetail(khoWarnKind);
    showToast('Đã bỏ chốt lệch — cảnh báo hiện lại.', 'success');
  }

  // Khối TỒN TRUNG GIAN (WIP): mỗi dòng bấm = mở thẳng thẻ công đoạn tương ứng
  function renderX2KhoWipBar() {
    const bar = document.getElementById('x2-kho-wip-bar');
    if (!bar) return;
    const bt = baoTinhDefectStock().reduce((s, x) => s + x.remaining, 0);
    const blCt = bulligCtPending();
    const blErr = bulligDefectStock().reduce((s, x) => s + x.remaining, 0);
    const rej = nanRejectStock().reduce((s, x) => s + x.remaining, 0);
    const gcPending = bulligGcPending();
    const topRows = baoTinhTopSizeRows();
    const topDetail = topRows.length
      ? topRows.map(row => `${row.sizeKey}: ${fmtThanh(row.remaining)} thanh`).join(' · ')
      : '';
    const rows = [
      { label: 'Thanh lỗi Bào Tinh (chờ hạ cấp)', qty: bt, card: 'x2-bao-tinh-card' },
      { label: 'Thanh Tóp (chờ xử lý)', qty: baoTinhTopOtherStock().remaining, card: 'x2-xu-ly-loi-card', subtab: 'top', detail: topDetail },
      { label: 'Thành phẩm Bullig (chờ Chọn thanh)', qty: blCt, card: 'x2-bullig-card' },
      { label: 'Thanh lỗi Chọn thanh Bullig (chờ xử lý)', qty: blErr, card: 'x2-bullig-card' },
      { label: 'Nan Loại hẳn — Chọn Nan Thô (chờ xử lý)', qty: rej, card: 'x2-chon-nan-tho-card' },
      { label: 'Thanh thô Bullig chờ Gia công (đang tính trong Tồn Kho)', qty: gcPending, card: 'x2-bullig-card' }
    ];
    bar.innerHTML = `<div class="kho-wip-title"><i data-lucide="layers"></i> Tồn trung gian (nằm ở TỪNG CÔNG ĐOẠN — không phải tồn Kho):</div>` +
      rows.map(r => `<button type="button" class="kho-wip-row${r.qty > 0 ? '' : ' zero'}" data-kho-open-card="${r.card}"${r.subtab ? ` data-kho-open-subtab="${r.subtab}"` : ''} title="${escapeHTML(r.detail ? `${r.detail} — Mở thẻ công đoạn để xem chi tiết / xử lý` : 'Mở thẻ công đoạn để xem chi tiết / xử lý')}">
        <span>${escapeHTML(r.label)}</span><strong>${r.qty > 0 ? fmtThanh(r.qty) + ' thanh' : '—'}</strong></button>`).join('');
  }
  // Thống kê nhanh (material-stats)
  function renderX2KhoStats() {
    const box = document.getElementById('x2-kho-stats');
    if (!box) return;
    const s = khoStockSummary();
    const fmt = v => Math.round(v).toLocaleString('vi-VN');
    const byPurpose = {};
    KHO_PURPOSE_ORDER.forEach(p => { byPurpose[p] = 0; });
    khoApprovedXuatNotes().forEach(n => { byPurpose[khoNormPurpose(n.purpose)] += Number(n.qty) || 0; });
    box.innerHTML = `
      <div class="material-stat" title="Tồn trong kho = (số lần nhập kho × số lượng) − phiếu xuất ĐÃ DUYỆT"><span class="material-stat-label">Tồn kho (thanh)</span><span class="material-stat-value">${fmt(s.remainingThanh)}</span></div>
      <div class="material-stat" title="Tồn trong kho quy đổi theo mét khối"><span class="material-stat-label">Tồn kho (m³)</span><span class="material-stat-value">${s.remainingM3.toFixed(2)}</span></div>
      <div class="material-stat" title="Số lô còn hàng trong kho (lô xuất hết bị ẩn)"><span class="material-stat-label">Lô còn hàng</span><span class="material-stat-value">${s.liveLots}</span></div>
      <div class="material-stat" title="Lô đã xuất hết — đang bị ẩn ở bảng Tồn Theo Lô"><span class="material-stat-label">Lô đã xuất hết (ẩn)</span><span class="material-stat-value">${s.usedUpLots}</span></div>
      <div class="material-stat" title="Nan ĐANG SẤY (Sấy 1 + Sấy 2) — chưa vào kho, không trừ phiếu kho"><span class="material-stat-label">Đang sấy (S1+S2)</span><span class="material-stat-value">${fmt(s.poolSayThanh)}</span></div>
      <div class="material-stat" title="TỔNG nan trong nhà máy = Tồn Kho + nan đang sấy — số dùng cho bảng Kế Hoạch"><span class="material-stat-label">Tổng trong nhà máy</span><span class="material-stat-value">${fmt(s.poolThanh)}</span></div>
      <div class="material-stat" title="Phiếu chờ Ban lãnh đạo duyệt — CHƯA trừ tồn"><span class="material-stat-label">Phiếu chờ duyệt</span><span class="material-stat-value">${s.pendingCount} · ${fmt(s.pendingQty)} thanh</span></div>
      <div class="material-stat" title="Hệ thống ghi đã dùng nhiều hơn phiếu kho ĐÃ DUYỆT — bấm 'Rà soát sổ kho' ở bảng Tồn Theo Lô"><span class="material-stat-label">Thiếu phiếu kho</span><span class="material-stat-value">${s.mismatchThanh >= 1 ? fmt(s.mismatchThanh) + ' thanh' : 'Khớp'}</span></div>
      <div class="material-stat" title="Tổng phiếu xuất ĐÃ DUYỆT theo mục đích (Sấy 2 · Bào Tinh · Bullig · Khác)"><span class="material-stat-label">Xuất đã duyệt (S2 · BT · BL · Khác)</span><span class="material-stat-value">${KHO_PURPOSE_ORDER.map(p => fmt(byPurpose[p])).join(' · ')} thanh</span></div>`;
  }

  // ─── BẢNG PHIẾU CHỜ DUYỆT (Ban lãnh đạo duyệt) ───────────────
  function khoPendingNotes() {
    return (state.khoNotes || []).filter(n => n && n.status === 'cho_duyet')
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
  // Cột "Hệ thống suy ra": tổng số thanh hệ thống tự tính CÙNG NGÀY + CÙNG loại
  // (bào tinh / bullig / quay lại Sấy 2) — để lãnh đạo đối chiếu trước khi duyệt
  function khoDerivedTextOf(n) {
    if (n.type !== 'xuat') return '—';
    const p = khoNormPurpose(n.purpose);
    if (p === 'khac') return '—';
    const dv = khoLedgerEvents().derived.filter(d => d.date === n.date && d.kind === p);
    return dv.length ? `${fmtThanh(dv.reduce((s, d) => s + d.qty, 0))} thanh` : '0 thanh';
  }
  function khoNoteRowHtml(n) {
    const canApprove = canArea('ap.kho', 'approve');
    const picked = khoPickIds.has(n.id);
    const topLotText = n.source === 'top_other' && n.method === 'taiche' && n.topLot
      ? ` · lô: ${escapeHTML(n.topLot.location || '—')} · ${Number(n.topLot.length) || 0}×${Number(n.topLot.width) || 0}×${Number(n.topLot.thickness) || 0} mm · ${escapeHTML(n.topLot.bambooType || '—')} · ${escapeHTML(n.topLot.useFor || '—')}${n.topLot.batchId ? ' · có cờ Tóp' : ''}`
      : '';
    const kind = n.type === 'xuat'
      ? `Xuất → <strong>${KHO_PURPOSE_LABELS[khoNormPurpose(n.purpose)] || '—'}</strong>${n.purposeNote ? ` (${escapeHTML(n.purposeNote)})` : ''}`
      : `${KHO_METHOD_LABELS[n.method] || escapeHTML(n.type || '')} · ${KHO_SOURCE_LABELS[n.source] || escapeHTML(n.source || '—')}${n.sizeKey ? ` · cỡ ${escapeHTML(n.sizeKey)}` : ''}${topLotText}`;
    const lotsTxt = (Array.isArray(n.lots) && n.lots.length)
      ? n.lots.map(l => {
          const b = (state.batches || []).find(x => x && x.id === l.batchId);
          return `${b ? (b.code || l.batchId) : l.batchId} (${fmtThanh(l.qty)})`;
        }).join(' + ')
      : 'Tổng (tự phân bổ FIFO)';
    return `<div class="kho-note-row" data-kho-note="${escapeHTML(n.id)}">
      <label class="kho-note-pick" title="Chọn để duyệt hàng loạt"><input type="checkbox" data-kho-note-pick="${escapeHTML(n.id)}" ${picked ? 'checked' : ''}></label>
      <div class="kho-note-main">
        <div class="kho-note-line1"><span class="kho-badge kho-badge-${n.type === 'xuat' ? 'xuat' : 'xu_ly'}">${n.type === 'xuat' ? 'Xuất kho' : 'Xử lý lỗi'}</span> ${kind} · <strong>${fmtThanh(Number(n.qty) || 0)}</strong> thanh · ngày ${formatDateDDMMYY(n.date)}</div>
        <div class="kho-note-line2">${pendingMarkHtml('khoNotes', n.id)}${editLockWarnHtml(n)} Gắn lô: ${escapeHTML(lotsTxt)} · Người tạo: ${escapeHTML(n.createdByName || n.createdBy || '—')} · Người duyệt: ${escapeHTML(n.approverName || '—')} · Hệ thống suy ra cùng ngày: ${khoDerivedTextOf(n)}${n.note ? ` · Ghi chú: ${escapeHTML(n.note)}` : ''}</div>
      </div>
      <div class="kho-note-actions">
        ${canApprove ? `<button type="button" class="btn btn-success btn-sm" data-kho-approve="${escapeHTML(n.id)}" title="Duyệt phiếu (số liệu chính thức trừ tồn)"><i data-lucide="check"></i> Duyệt</button>
        <button type="button" class="btn btn-outline btn-sm" data-kho-reject="${escapeHTML(n.id)}" title="Từ chối phiếu"><i data-lucide="x"></i> Từ chối</button>` : '<span class="kho-note-wait">Chờ Ban lãnh đạo duyệt</span>'}
        ${n.status === 'cho_duyet' ? `<button type="button" class="btn btn-outline btn-icon btn-sm" data-kho-edit="${escapeHTML(n.id)}" title="Sửa phiếu"><i data-lucide="pencil"></i></button>` : ''}
        <button type="button" class="btn btn-outline btn-icon btn-sm" data-kho-delete="${escapeHTML(n.id)}" title="Xóa phiếu" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
      </div>
    </div>`;
  }
  function renderX2KhoPending() {
    const wrap = document.getElementById('x2-kho-pending-wrap');
    if (!wrap) return;
    const rows = khoPendingNotes();
    const count = document.getElementById('x2-kho-pending-count');
    if (count) count.textContent = rows.length ? `${rows.length} phiếu chờ duyệt` : '';
    const list = document.getElementById('x2-kho-pending-rows');
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = '<div class="al-empty">— Không có phiếu nào chờ duyệt —</div>';
      wrap.classList.add('empty');
    } else {
      wrap.classList.remove('empty');
      list.innerHTML = rows.map(khoNoteRowHtml).join('');
    }
    const approveAll = document.getElementById('x2-kho-approve-all');
    if (approveAll) approveAll.style.display = (rows.length && canArea('ap.kho', 'approve')) ? '' : 'none';
    initLucide();
  }

  // ─── SỔ NHẬP/XUẤT THEO KỲ (Ngày / Tuần / Tháng) ──────────────
  function khoGroupLabelOf(key, mode) {
    if (mode === 'tuan') { const m = /^(\d{4})-W(\d{1,2})$/.exec(String(key || '')); return m ? `Tuần ${m[2]} / ${m[1]}` : String(key || ''); }
    if (mode === 'thang') { const m = /^(\d{4})-(\d{2})$/.exec(String(key || '')); return m ? `Tháng ${m[2]}/${m[1]}` : String(key || ''); }
    return formatDateDDMMYY(key);
  }
  function khoInRowHtml(r, showDate) {
    return `<tr>
      ${showDate ? `<td>${formatDateDDMMYY(r.date)}</td>` : ''}
      <td>Lần ${r.round}</td><td>${escapeHTML(r.code)}</td><td>${Number(r.length) || 0}×${Number(r.width) || 0}×${Number(r.thickness) || 0}</td>
      <td>${escapeHTML(r.bambooType || '—')}</td><td>${escapeHTML(r.useFor || '—')}</td><td>${escapeHTML(r.location || '—')}</td>
      <td>${fmtThanh(r.qty)}</td><td>${(Number(r.m3) || 0).toFixed(4)}</td></tr>`;
  }
  function khoOutRowHtml(r, showDate) {
    const lots = Array.isArray(r.lots) && r.lots.length
      ? r.lots
      : (r.lotIds || []).map(id => ({ batchId: id, qty: 0, loc: '' }));
    const lotsTxt = lots.length
      ? lots.map(l => {
        const b = (state.batches || []).find(x => x && x.id === l.batchId);
        const code = b ? (b.code || l.batchId) : l.batchId;
        const qtyTxt = l.qty > 0 ? ` (${fmtThanh(l.qty)})` : '';
        return `${code}${qtyTxt}`;
      }).join(' + ')
      : 'Tổng (FIFO)';
    const locTxt = lots.length
      ? lots.map(l => {
        const b = (state.batches || []).find(x => x && x.id === l.batchId);
        return String(l.loc || (b && b.location) || '—');
      }).filter((v, i, arr) => v && arr.indexOf(v) === i).join(' · ') || '—'
      : '—';
    const locTitle = 'Vị trí lô lúc xuất (phiếu mới lưu snapshot; phiếu cũ hiện vị trí hiện tại)';
    // MỞ LẠI / XÓA dòng xuất đã duyệt — chỉ admin (data-admin-only), kiểu A:
    // Mở lại → phiếu về chờ duyệt (tồn hồi ngay) → sửa thêm/bớt lô → duyệt lại.
    // PHIẾU TỰ ĐỘNG (autoSay2) do hệ thống quản lý — không mở lại/sửa tay.
    const noteObj = (state.khoNotes || []).find(n => n && n.id === r.noteId);
    const isAuto = !!(noteObj && noteObj.autoSay2);
    const autoChip = isAuto
      ? ' <span class="kho-auto-chip" title="Phiếu do hệ thống tự tạo khi lô rời Kho sang Sấy 2 — dùng nút Rà soát sổ kho nếu cần dọn">Tự động</span>'
      : '';
    const adminBtns = isAuto
      ? '<span class="kho-auto-hint" title="Phiếu tự động — hệ thống tự quản lý">Hệ thống</span>'
      : `<span data-admin-only><button type="button" class="btn btn-outline btn-sm" data-kho-reopen="${escapeHTML(r.noteId || '')}" title="Mở lại phiếu đã duyệt về CHỜ DUYỆT để sửa thêm/bớt lô (chỉ Quản Trị / Ban Quản Lý)"><i data-lucide="rotate-ccw"></i> Mở lại</button> <button type="button" class="btn btn-outline btn-icon btn-sm" data-kho-ledger-del="${escapeHTML(r.noteId || '')}" title="Xóa phiếu đã duyệt (tồn lô tự hồi — chỉ Quản Trị / Ban Quản Lý)" style="color:var(--danger);"><i data-lucide="trash-2"></i></button></span>`;
    return `<tr>
      ${showDate ? `<td class="kho-cell-date">${formatDateDDMMYY(r.date)}</td>` : ''}
      <td class="kho-cell-purpose"><span class="kho-purpose-chip kho-purpose-${r.purpose}">${KHO_PURPOSE_LABELS[r.purpose] || r.purpose}</span>${autoChip}${r.purposeNote ? ` ${escapeHTML(r.purposeNote)}` : ''}</td>
      <td class="kho-cell-lots">${escapeHTML(lotsTxt)}</td><td class="kho-cell-location" title="${escapeHTML(locTitle)}">${escapeHTML(locTxt)}</td><td class="kho-cell-qty">${fmtThanh(r.qty)}</td><td class="kho-cell-m3">${r.m3 ? Number(r.m3).toFixed(3) : '—'}</td><td class="kho-cell-note">${escapeHTML(r.note || '')}</td><td class="kho-cell-actions" data-perm="x2">${adminBtns}</td></tr>`;
  }
  function khoDerivedRowHtml(r, showDate) {
    const kindLabel = { baotinh: 'Bào Tinh', bullig: 'Bullig (gia công)', say2: 'Quay lại Sấy 2' }[r.kind] || r.kind;
    return `<tr>${showDate ? `<td>${formatDateDDMMYY(r.date)}</td>` : ''}<td>${kindLabel}</td><td>${escapeHTML(r.code)}</td><td>${fmtThanh(r.qty)}</td></tr>`;
  }
  function khoGroupCardHtml(g, mode) {
    const showDate = mode !== 'day';
    const inRowsHtml = g.inRows.map(r => khoInRowHtml(r, showDate)).join('');
    const outRowsHtml = g.outRows.map(r => khoOutRowHtml(r, showDate)).join('');
    const dvRowsHtml = (g.derivedRows || []).map(r => khoDerivedRowHtml(r, showDate)).join('');
    return `<div class="kho-day-card">
      <div class="x2-day-head">
        <span class="x2-day-date"><i data-lucide="warehouse"></i> ${escapeHTML(khoGroupLabelOf(g.key, mode))}</span>
        <span class="kho-sum kho-sum-in">Nhập: ${g.inRows.length} lô · ${fmtThanh(g.inQty)} thanh · ${g.inM3.toFixed(3)} m³</span>
        <span class="kho-sum kho-sum-out">Xuất: ${g.outRows.length} phiếu · ${fmtThanh(g.outQty)} thanh · ${g.outM3.toFixed(3)} m³</span>
        <span class="kho-sum kho-sum-end">Tồn cuối kỳ: ${fmtThanh(g.endThanh)} thanh</span>
      </div>
      <div class="kho-note-hint">1 lô có thể ra/vào kho NHIỀU LẦN — sổ ghi từng lần (Lần 1, Lần 2…); bảng Tồn bên dưới chỉ hiện MỖI lô 1 dòng.</div>
      <div class="kho-zone kho-zone-in"><div class="kho-zone-head">NHẬP KHO</div>
        <table class="kho-table"><thead><tr>${showDate ? '<th>Ngày</th>' : ''}<th>Lần</th><th>Mã lô</th><th>K.thước</th><th>Loại</th><th>Dùng cho</th><th>Vị trí</th><th>Thanh</th><th>m³</th></tr></thead>
        <tbody>${inRowsHtml || '<tr><td colspan="9">— Không có lô nhập trong kỳ này —</td></tr>'}</tbody></table></div>
      <div class="kho-zone kho-zone-out"><div class="kho-zone-head">XUẤT KHO (phiếu ĐÃ DUYỆT)</div>
        <table class="kho-table"><thead><tr>${showDate ? '<th class="kho-cell-date">Ngày</th>' : ''}<th class="kho-cell-purpose">Mục đích</th><th class="kho-cell-lots">Lô gắn</th><th class="kho-cell-location">Vị trí</th><th class="kho-cell-qty">Thanh</th><th class="kho-cell-m3">m³</th><th class="kho-cell-note">Ghi chú</th><th class="kho-cell-actions" data-perm="x2"><span data-admin-only>Thao tác</span></th></tr></thead>
        <tbody>${outRowsHtml || '<tr><td colspan="8">— Không có phiếu xuất đã duyệt trong kỳ này —</td></tr>'}</tbody></table></div>
      ${dvRowsHtml ? `<div class="kho-zone kho-zone-dv"><div class="kho-zone-head">ĐỐI CHIẾU — hệ thống suy ra (không trừ tồn)</div>
        <table class="kho-table"><thead><tr>${showDate ? '<th>Ngày</th>' : ''}<th>Nguồn</th><th>Mã lô</th><th>Thanh</th></tr></thead><tbody>${dvRowsHtml}</tbody></table></div>` : ''}
    </div>`;
  }

  function renderX2KhoLedger() {
    const box = document.getElementById('x2-kho-day-cards');
    if (!box) return;
    const mode = khoPeriodMode;
    const from = ((document.getElementById('x2-kho-from') || {}).value || '').trim();
    const to = ((document.getElementById('x2-kho-to') || {}).value || '').trim();
    const q = khoLedgerQuery.trim().toLowerCase();
    const { inRows, outRows, derived } = khoLedgerEvents();
    const inRange = d => (!from || String(d || '') >= from) && (!to || String(d || '') <= to);
    const groups = new Map();
    const groupOf = (date) => {
      const key = khoPeriodKeyOf(date, mode);
      if (!key) return null;
      let g = groups.get(key);
      if (!g) { g = { key, dates: new Set(), inRows: [], outRows: [], derivedRows: [] }; groups.set(key, g); }
      return g;
    };
    const rowMatch = text => !q || String(text || '').toLowerCase().includes(q);
    inRows.forEach(r => {
      if (!inRange(r.date)) return;
      const g = groupOf(r.date);
      if (!g) return;
      g.dates.add(r.date);
      if (rowMatch(`${r.code} ${r.length}x${r.width}x${r.thickness} ${r.location} ${r.useFor} ${r.bambooType}`)) g.inRows.push(r);
    });
    outRows.forEach(r => {
      if (!inRange(r.date)) return;
      const g = groupOf(r.date);
      if (!g) return;
      g.dates.add(r.date);
      const locTxt = (Array.isArray(r.lots) ? r.lots : []).map(l => String(l.loc || '')).join(' ');
      if (rowMatch(`${KHO_PURPOSE_LABELS[r.purpose] || ''} ${r.note} ${r.createdBy} ${locTxt}`)) g.outRows.push(r);
    });
    derived.forEach(r => {
      if (!inRange(r.date)) return;
      const g = groupOf(r.date);
      if (!g) return;
      g.dates.add(r.date);
      if (rowMatch(r.code)) g.derivedRows.push(r);
    });
    // TỒN CUỐI KỲ — TÍNH NGƯỢC từ tồn thực (không lệch với các thẻ khác):
    //   Tồn(D) = Tồn thực hiện tại − Σ NHẬP (sau D) + Σ XUẤT (sau D)
    const summary = khoStockSummary();
    const list = [...groups.values()].map(g => {
      const dates = [...g.dates].sort();
      const dMax = dates[dates.length - 1] || '';
      const inAfter = inRows.filter(r => r.date > dMax).reduce((s, r) => s + r.qty, 0);
      const outAfter = outRows.filter(r => r.date > dMax).reduce((s, r) => s + r.qty, 0);
      g.endThanh = Math.max(0, summary.honestThanh - inAfter + outAfter);
      g.inQty = g.inRows.reduce((s, r) => s + r.qty, 0);
      g.inM3 = g.inRows.reduce((s, r) => s + r.m3, 0);
      g.outQty = g.outRows.reduce((s, r) => s + r.qty, 0);
      g.outM3 = g.outRows.reduce((s, r) => s + r.m3, 0);
      return g;
    }).sort((a, b) => String(b.key).localeCompare(String(a.key)));
    box.innerHTML = list.length
      ? list.map(g => khoGroupCardHtml(g, mode)).join('')
      : '<div class="al-empty">— Chưa có nhập/xuất kho nào trong khoảng đã chọn —</div>';
    const count = document.getElementById('x2-kho-table-count');
    if (count) count.textContent = `${list.length} kỳ · ${list.reduce((s, g) => s + g.inRows.length, 0)} dòng nhập · ${list.reduce((s, g) => s + g.outRows.length, 0)} dòng xuất`;
    initLucide();
  }

  // ─── BẢNG TỒN (mỗi lô 1 dòng — lô đã xuất hết ẨN mặc định) ───
  function khoStockRowHtml(b, rem, used, over) {
    const inN = khoInCountOf(b);
    const cap = inN * (Number(b.quantity) || 0);
    const outR = khoOutRoundCountOf(b);
    const pickMode = state.khoStockPickMode && state.currentUser && state.currentUser.role === 'admin';
    const picked = (state.khoStockPicked || []).includes(String(b.id));
    const pick = pickMode
      ? `<label class="kho-stock-pick"><input type="checkbox" data-x2-kho-pick-id="${escapeHTML(b.id)}"${picked ? ' checked' : ''} aria-label="Chọn lô ${escapeHTML(b.code || b.id)}"> Chọn</label>`
      : '';
    return `<div class="kho-stock-row${rem <= 0 ? ' used' : ''}">
      <div class="kho-stock-line1">${pick}<strong>${escapeHTML(b.code || '—')}</strong> · ${escapeHTML(b.location || '—')} · ${Number(b.length) || 0}×${Number(b.width) || 0}×${Number(b.thickness) || 0} mm
        <span class="tag-badge tag-type-${escapeHTML(b.bambooType || 'A')}">Loại ${escapeHTML(b.bambooType || '—')}</span>
        <span class="tag-badge tag-use-${escapeHTML(b.useFor || 'Van')}">${escapeHTML(b.useFor || '—')}</span>
        ${khoDryChipHtml(b)}</div>
      <div class="kho-stock-line2">
        <span>SL gốc ${fmtThanh(b.quantity)} × ${inN} lần nhập = ${fmtThanh(cap)}</span>
        <span>Đã xuất: <strong>${fmtThanh(used)}</strong></span>
        <span>Còn lại: <strong>${fmtThanh(rem)}</strong> thanh · ${(calculateVolume(b.length, b.width, b.thickness, rem)).toFixed(3)} m³</span>
        <span>vào kho ${formatDateDDMMYY(khoLastInDateOf(b))}</span>
        ${outR > 0 ? `<span class="kho-round-badge" title="Mỗi lần lô ra khỏi kho (sang Sấy 2) đều có PHIẾU XUẤT TỰ ĐỘNG — số lượng lô không đổi">ra/vào ${outR} lần</span>` : ''}
        ${over > 0 ? `<span class="kho-over-badge" title="Phiếu xuất ĐÃ DUYỆT ghi vượt sức chứa của lô — bấm 'Rà soát sổ kho' để dọn phiếu bù trùng/quá khứ">⚠ phiếu vượt ${fmtThanh(over)} thanh</span>` : ''}
      </div>
      <div class="card-actions" data-perm="x2">
        <button class="btn btn-outline btn-icon btn-sm" onclick="app.openEditModal('${escapeHTML(b.id)}')" title="Sửa thẻ nan"><i data-lucide="edit-3"></i></button>
        <button class="btn btn-outline btn-icon btn-sm" onclick="app.deleteBatch('${escapeHTML(b.id)}')" title="Xóa thẻ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
      </div>
    </div>`;
  }
  function renderX2KhoStockTable() {
    const box = document.getElementById('x2-kho-stock-rows');
    if (!box) return;
    const pickMode = state.khoStockPickMode && state.currentUser && state.currentUser.role === 'admin';
    if (box.classList) box.classList.toggle('kho-stock-pick-mode', !!pickMode);
    const alloc = khoFifoAllocation();
    const q = khoStockQuery.trim().toLowerCase();
    const lots = (state.batches || []).filter(b => b && b.stage === 'kho')
      .sort((a, b) => khoFirstInDateOf(b).localeCompare(khoFirstInDateOf(a)));
    const rows = [];
    lots.forEach(b => {
      const rem = khoLotRemainingOf(b, alloc);
      if (rem <= 0 && !state.khoShowUsed) return; // ẨN lô đã xuất hết (mặc định)
      rows.push({ b, rem, used: Math.max(0, khoInCountOf(b) * (Number(b.quantity) || 0) - rem), over: khoOverAllocOf(b, alloc) });
    });
    const filtered = q
      ? rows.filter(x => `${x.b.code || ''} ${x.b.location || ''} ${x.b.length}x${x.b.width}x${x.b.thickness} ${x.b.bambooType || ''} ${x.b.useFor || ''}`.toLowerCase().includes(q))
      : rows;
    box.innerHTML = filtered.length
      ? filtered.map(x => khoStockRowHtml(x.b, x.rem, x.used, x.over)).join('')
      : '<div class="al-empty">— Không có lô nào ở Kho (hoặc tất cả đã xuất hết — bật "Hiện lô đã xuất hết" để xem) —</div>';
    const count = document.getElementById('x2-kho-stock-count');
    if (count) count.textContent = `${filtered.length} lô`;
    const pickedCount = document.getElementById('x2-kho-bulk-count');
    if (pickedCount) pickedCount.textContent = String((state.khoStockPicked || []).length);
    const deleteButton = document.getElementById('x2-kho-bulk-delete');
    if (deleteButton) deleteButton.disabled = !(state.khoStockPicked || []).length;
    const chk = document.getElementById('x2-kho-show-used');
    if (chk) chk.checked = !!state.khoShowUsed;
    initLucide();
  }
  // Nút gạt kỳ sổ Ngày / Tuần / Tháng
  function syncKhoPeriodButtons() {
    [['x2-kho-period-day', 'day'], ['x2-kho-period-tuan', 'tuan'], ['x2-kho-period-thang', 'thang']].forEach(([id, m]) => {
      const b = document.getElementById(id);
      if (b) b.classList.toggle('active', khoPeriodMode === m);
    });
  }
  function setKhoPeriodMode(m) {
    khoPeriodMode = ['tuan', 'thang'].includes(m) ? m : 'day';
    syncKhoPeriodButtons();
    renderX2KhoLedger();
  }
  // Công tắc "Hiện lô đã xuất hết" (mặc định ẨN — nhớ theo máy)
  function khoSetShowUsed(v) {
    state.khoShowUsed = !!v;
    try { localStorage.setItem(STORAGE_KEY_KHO_SHOW_USED, state.khoShowUsed ? '1' : '0'); } catch (e) {}
    renderX2KhoStockTable();
    renderAll();
  }
  // Điểm render DUY NHẤT của thẻ Kho Nan (gọi khi mở thẻ + sau mọi thao tác dữ liệu)
  function renderX2KhoCard() {
    renderX2KhoStockBar();
    renderX2KhoWipBar();
    syncKhoBulkEntryUi();
    syncX2KhoNoteTypeRows();
    if (khoLotsOpen) renderX2KhoLotsList();
    fillX2KhoSizeSuggestions();
    renderX2KhoCalc();
    renderX2KhoStats();
    renderX2KhoPending();
    renderX2KhoLedger();
    renderX2KhoStockTable();
    syncKhoPeriodButtons();
    initLucide();
  }

  // ─── THAO TÁC PHIẾU KHO ──────────────────────────────────────
  // Xóa trắng form: giữ NGÀY + LOẠI PHIẾU (keepHeader) để nhập phiếu kế tiếp nhanh
  function resetX2KhoNoteForm(keepHeader) {
    const today = new Date().toISOString().split('T')[0];
    if (!keepHeader) {
      const dateEl = document.getElementById('x2-kho-date');
      if (dateEl) dateEl.value = today;
      khoNoteType = 'xuat';
    }
    khoBulkEntry = false;
    resetKhoBulkRows();
    const bulkUseEl = document.getElementById('x2-kho-bulk-use');
    if (bulkUseEl) bulkUseEl.value = 'Ván';
    const qtyEl = document.getElementById('x2-kho-qty');
    if (qtyEl) { qtyEl.value = ''; qtyEl.classList.remove('kho-qty-bad'); }
    const sizeEl = document.getElementById('x2-kho-size');
    if (sizeEl) sizeEl.value = '';
    const topFieldIds = [
      'x2-kho-top-location', 'x2-kho-top-length',
      'x2-kho-top-width', 'x2-kho-top-thickness'
    ];
    topFieldIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const topTypeEl = document.getElementById('x2-kho-top-type');
    if (topTypeEl) topTypeEl.value = 'A';
    const topUseEl = document.getElementById('x2-kho-top-use');
    if (topUseEl) topUseEl.value = 'Ván';
    const noteEl = document.getElementById('x2-kho-note');
    if (noteEl) noteEl.value = '';
    const pnEl = document.getElementById('x2-kho-purpose-note');
    if (pnEl) pnEl.value = '';
    const apClear = document.getElementById('x2-kho-approver');
    if (apClear) apClear.value = '';
    khoNotePicked = {};
    khoNoteEditId = null;
    if (khoLotsOpen) khoToggleLotsPanel(false);
    syncX2KhoNoteTypeRows();
    syncKhoBulkEntryUi();
    renderX2KhoCalc();
  }
  // Sửa phiếu — CHỈ phiếu 'cho_duyet' (phiếu đã duyệt đã trừ tồn: xóa rồi tạo lại)
  function khoEditNote(id) {
    if (!requireEditPermission()) return;
    const n = (state.khoNotes || []).find(x => x && x.id === id);
    if (!n) return;
    if (n.status !== 'cho_duyet') { showToast('Phiếu ĐÃ DUYỆT đã trừ tồn — hãy xóa phiếu rồi tạo phiếu mới (cần quyền duyệt).', 'error'); return; }
    if (khoNormPurpose(n.purpose) === 'say2') { showToast('Phiếu xuất Sấy 2 do hệ thống quản lý (mỗi lần Kho → Sấy 2 tự sinh) — dùng nút "Rà soát sổ kho" nếu cần dọn.', 'error'); return; }
    if (n.source === 'top_other') { showToast('Thanh Tóp không xử lý trong Kho — mở thẻ Xử lý lỗi/Bó Thanh Tóp', 'error'); return; }
    // KHOÁ MỀM 60 giây: máy khác thấy "🟡 … đang sửa" và biết sẽ bị ghi đè nếu lưu sau
    if (!claimEditLock(n)) return;
    khoNoteEditId = id;
    khoBulkEntry = false;
    resetKhoBulkRows();
    syncKhoBulkEntryUi();
    khoNoteType = n.type === 'xuat' ? 'xuat' : 'xu_ly';
    syncKhoBulkEntryUi();
    const dateEl = document.getElementById('x2-kho-date');
    if (dateEl) dateEl.value = n.date || '';
    const purposeEl = document.getElementById('x2-kho-purpose');
    if (purposeEl) purposeEl.value = khoNormPurpose(n.purpose);
    const pnEl = document.getElementById('x2-kho-purpose-note');
    if (pnEl) pnEl.value = n.purposeNote || '';
    const srcEl = document.getElementById('x2-kho-source');
    if (srcEl) srcEl.value = n.source || 'baotinh_loi';
    const methodEl = document.getElementById('x2-kho-method');
    if (methodEl) methodEl.value = n.method || 'tieu_huy';
    const sizeEl = document.getElementById('x2-kho-size');
    if (sizeEl) sizeEl.value = n.sizeKey || '';
    const qtyEl = document.getElementById('x2-kho-qty');
    if (qtyEl) qtyEl.value = Number(n.qty) || 0;
    const topTemplate = n.topLot && typeof n.topLot === 'object' ? n.topLot : {};
    const topLocationEl = document.getElementById('x2-kho-top-location');
    if (topLocationEl) topLocationEl.value = topTemplate.location || '';
    const topLengthEl = document.getElementById('x2-kho-top-length');
    if (topLengthEl) topLengthEl.value = Number(topTemplate.length) || '';
    const topWidthEl = document.getElementById('x2-kho-top-width');
    if (topWidthEl) topWidthEl.value = Number(topTemplate.width) || '';
    const topThicknessEl = document.getElementById('x2-kho-top-thickness');
    if (topThicknessEl) topThicknessEl.value = Number(topTemplate.thickness) || '';
    const topTypeEl = document.getElementById('x2-kho-top-type');
    if (topTypeEl) topTypeEl.value = topTemplate.bambooType || 'A';
    const topUseEl = document.getElementById('x2-kho-top-use');
    if (topUseEl) topUseEl.value = topTemplate.useFor || 'Ván';
    const noteEl = document.getElementById('x2-kho-note');
    if (noteEl) noteEl.value = n.note || '';
    const apEl = document.getElementById('x2-kho-approver');
    if (apEl) apEl.value = n.approverName || '';
    khoNotePicked = {};
    (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
      if (l && l.batchId) khoNotePicked[String(l.batchId)] = Number(l.qty) || 0;
    });
    if (Object.keys(khoNotePicked).length) khoToggleLotsPanel(true);
    syncX2KhoNoteTypeRows();
    fillX2KhoSizeSuggestions();
    renderX2KhoCalc();
  }

  // LƯU PHIẾU KHO (thêm mới / cập nhật phiếu chờ duyệt)
  function handleKhoNoteSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!requireEditPermission()) return;
    warnOfflineWrite('khoNotes', 'phiếu kho');   // SỔ CÁI: báo ngay khi chưa kết nối mây
    const isEdit = !!khoNoteEditId;
    if (isEdit) {
      const old = (state.khoNotes || []).find(x => x && x.id === khoNoteEditId);
      if (old && khoNormPurpose(old.purpose) === 'say2') {
        showToast('Phiếu xuất Sấy 2 do hệ thống quản lý — không sửa tay được (dùng "Rà soát sổ kho").', 'error');
        return;
      }
    }
    const type = khoNoteTypeOf();
    const dateVal = ((document.getElementById('x2-kho-date') || {}).value || '').trim();
    const note = ((document.getElementById('x2-kho-note') || {}).value || '').trim();
    const approver = ((document.getElementById('x2-kho-approver') || {}).value || '').trim();
    if (!dateVal) { showToast('Chọn NGÀY phiếu!', 'error'); return; }
    const now = new Date().toISOString();
    let data;
    let bulkItems = [];
    if (type === 'xuat') {
      // ── PHIẾU XUẤT: KHÔNG có ô số lượng — tổng = Σ số thanh của các thẻ lô đã gắn ──
      const purpose = khoNormPurpose((document.getElementById('x2-kho-purpose') || {}).value);
      const purposeNote = ((document.getElementById('x2-kho-purpose-note') || {}).value || '').trim();
      const bulk = khoBulkEntry ? readKhoBulkRows() : { items: [], error: '' };
      if (bulk.error) { showToast(bulk.error, 'error'); return; }
      bulkItems = bulk.items;
      // Snapshot VỊ TRÍ từng lô lúc tạo/sửa (l.spec loc) để sổ xuất kiểm chứng
      // được lô đang nằm đâu — dữ liệu cũ không có lịch sử vị trí nên fallback
      // vị trí hiện tại khi vẽ sổ (js/utils.js khoLedgerEvents).
      const lots = Object.keys(khoNotePicked).map(id => {
        const b = (state.batches || []).find(x => x && x.id === id);
        return { batchId: id, qty: khoPickedQtyOf(id), loc: (b && b.location) || '' };
      });
      const qty = lots.reduce((s, l) => s + l.qty, 0);
      if ((!lots.length || qty <= 0) && !bulkItems.length) {
        showToast('Chọn ít nhất 1 thẻ lô hoặc nhập số lượng lô mới theo bảng kê.', 'error');
        return;
      }
      // ── CHẶN THEO TỒN TỪNG LÔ (không dùng tổng kho — sổ có thể lệch do phiếu bù cũ) ──
      // Mỗi lô không được xuất quá phần CÒN LẠI của chính nó; chạy CẢ khi sửa phiếu
      // (phiếu đang sửa chưa duyệt → chưa từng trừ FIFO → tồn lô vẫn là số đúng).
      const badLots = khoLotsOverflow(lots);
      if (badLots.length) {
        const b0 = badLots[0];
        showToast(`Lô ${b0.code} chỉ còn ${Math.round(b0.cap).toLocaleString('vi-VN')} thanh — phiếu ghi ${Math.round(b0.qty).toLocaleString('vi-VN')} thanh!`, 'error');
        return;
      }
      data = { type: 'xuat', purpose, purposeNote, qty, m3: khoNoteM3Of(lots), lots };
    } else {
      // ── PHIẾU XỬ LÝ LỖI: vẫn nhập tay ô Số Lượng (riêng phiếu này) ──
      const qty = Math.floor(Number((document.getElementById('x2-kho-qty') || {}).value) || 0);
      if (qty <= 0) { showToast('Nhập số lượng thanh!', 'error'); return; }
      const source = (document.getElementById('x2-kho-source') || {}).value || 'baotinh_loi';
      const method = (document.getElementById('x2-kho-method') || {}).value || 'tieu_huy';
      let sizeKey = ((document.getElementById('x2-kho-size') || {}).value || '').trim();
      if (source !== 'khac' && !sizeKey) { showToast('Chọn / nhập KÍCH THƯỚC của tồn lỗi cần xử lý!', 'error'); return; }
      const avail = khoScrapRemainingOf(source, sizeKey);
      if (avail != null) {
        const old = isEdit ? (state.khoNotes || []).find(x => x && x.id === khoNoteEditId) : null;
        const cap = avail + (old ? (Number(old.qty) || 0) : 0); // khi sửa: trả lại phần phiếu cũ trước khi so
        if (qty > cap) {
          showToast(`Vượt tồn lỗi của cỡ này (${Math.round(cap).toLocaleString('vi-VN')} thanh)!`, 'error');
          return;
        }
      }
      if (source === 'top_other') { showToast('Thanh Tóp không xử lý trong Kho — mở thẻ Xử lý lỗi/Bó Thanh Tóp', 'error'); return; }
      let m3 = 0;
      if (source !== 'khac') {
        let dims = null;
        const row = source === 'nan_loai_han'
          ? nanRejectStock().find(x => x.sizeKey === sizeKey)
          : source === 'baotinh_loi'
            ? baoTinhDefectStock().find(x => x.sizeKey === sizeKey)
            : source === 'bullig_loi'
              ? bulligDefectStock().find(x => x.sizeKey === sizeKey)
              : null;
        if (row && row.dims && row.dims.length === 3) dims = row.dims.map(Number);
        if (!dims) {
          const parsed = sizeKey.split(/[x×*,;\s]+/).map(v => Number(v)).filter(v => v > 0);
          if (parsed.length >= 3) dims = parsed.slice(0, 3);
        }
        if (dims) m3 = calculateVolume(dims[0], dims[1], dims[2], qty);
      }
      data = { type: method === 'taiche' ? 'taiche' : 'tieuhuy', source, method, sizeKey, qty, m3, lots: [] };
    }
    pushUndo(isEdit ? 'Sửa phiếu kho' : 'Thêm phiếu kho');
    if (type === 'xuat' && bulkItems.length) {
      if (!state.batches) state.batches = [];
      const useFor = (document.getElementById('x2-kho-bulk-use') || {}).value || 'Ván';
      // TRẠNG THÁI SẤY của lô mới: phiếu Bào Tinh / Bullig chỉ nhận lô ĐÃ SẤY 2
      // nên lô tạo nhanh theo bảng kê được gán luôn 'say2' — nếu không chúng sẽ
      // bị coi là "Chưa sấy" và biến mất khỏi lần chọn sau. Mục đích "Khác" thì
      // để trống (chưa rõ — sửa được ở form Sửa lô).
      const bulkPurpose = khoNormPurpose(((document.getElementById('x2-kho-purpose') || {}).value) || '');
      const bulkDryStage = (bulkPurpose === 'baotinh' || bulkPurpose === 'bullig') ? 'say2' : null;
      const newLots = bulkItems.map(item => {
        const id = `batch-${Date.now()}-bulk-${Math.random().toString(36).slice(2, 8)}`;
        const batch = x2BuildKhoBatch({ id, dateVal, item, useFor, now, dryStage: bulkDryStage, notes: note, withDryFields: true });
        state.batches.unshift(batch);
        return { batchId: id, qty: item.quantity, loc: '' };
      });
      data.lots = [...(data.lots || []), ...newLots];
      data.qty = data.lots.reduce((sum, lot) => sum + (Number(lot.qty) || 0), 0);
      data.m3 = khoNoteM3Of(data.lots);
    }
    if (isEdit) {
      const n = (state.khoNotes || []).find(x => x && x.id === khoNoteEditId);
      // Lưu xong → NHẢ khoá mềm để máy khác sửa tiếp (khoá chỉ để báo "đang sửa")
      if (n) {
        releaseEditLock(n);
        if (!(data.source === 'top_other' && data.method === 'taiche')) delete n.topLot;
        Object.assign(n, data, { note, approverName: approver, updatedAt: now });
      }
    } else {
      state.khoNotes = [...(state.khoNotes || []), Object.assign({
        id: `kho-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: dateVal, note,
        status: 'cho_duyet',                     // CHỜ BAN LÃNH ĐẠO DUYỆT
        createdBy: khoUserKey(), createdByName: khoUserName(), approverName: approver, createdAt: now
      }, data, { updatedAt: now })];
    }
    saveKhoNotes();
    if (type === 'xuat' && bulkItems.length) {
      storageModule().then(m => {
        if (!m || typeof m.saveData !== 'function') {
          showToast('Phiếu đã lưu nhưng không thể lưu các lô mới vào bộ nhớ dữ liệu. Vui lòng kiểm tra và tải lại.', 'error');
          return;
        }
        return m.saveData();
      }).catch(() => {
        showToast('Phiếu đã lưu nhưng không lưu được các lô mới vào bộ nhớ dữ liệu.', 'error');
      });
    }
    resetX2KhoNoteForm(true); // giữ ngày + loại phiếu để nhập phiếu kế tiếp
    renderAll();
    showToast(type === 'xuat' && bulkItems.length
      ? `Đã tạo ${bulkItems.length} lô mới ở Kho và ${isEdit ? 'cập nhật' : 'gửi'} phiếu xuất — chờ Ban lãnh đạo duyệt!`
      : (isEdit ? 'Đã cập nhật phiếu kho!' : 'Đã gửi phiếu kho — chờ Ban lãnh đạo duyệt!'), 'success');
  }
  // MỞ LẠI phiếu đã duyệt về CHỜ DUYỆT (kiểu A — chỉ Admin/Ban Quản Lý):
  // tồn lô TỰ HỒI ngay (phiếu chờ không trừ FIFO) → sửa thêm/bớt lô ở form → duyệt lại.
  function khoReopenNote(id) {
    if (!requireEditPermission()) return;
    if (!canArea('ap.kho', 'approve')) { showToast('Bạn không có quyền mở lại phiếu kho — liên hệ Quản Trị.', 'error'); return; }
    const n = (state.khoNotes || []).find(x => x && x.id === id);
    if (!n) return;
    if (n.status !== 'da_duyet') { showToast('Chỉ mở lại được phiếu ĐÃ DUYỆT!', 'error'); return; }
    if (n.autoSay2 || khoNormPurpose(n.purpose) === 'say2') { showToast('Phiếu Sấy 2 do hệ thống quản lý (mỗi lần Kho → Sấy 2 tự sinh) — bấm "Rà soát sổ kho" nếu cần dọn.', 'error'); return; }
    const label = n.type === 'xuat'
      ? `phiếu xuất ${KHO_PURPOSE_LABELS[khoNormPurpose(n.purpose)] || ''} ngày ${formatDateDDMMYY(n.date)} (${fmtThanh(n.qty)} thanh)`
      : `phiếu xử lý ${KHO_SOURCE_LABELS[n.source] || ''} ngày ${formatDateDDMMYY(n.date)}`;
    if (!confirm(`Mở lại ${label} về CHỜ DUYỆT để sửa thêm/bớt lô? (Tồn kho sẽ HỒI lại, duyệt lại mới trừ.)`)) return;
    pushUndo('Mở lại phiếu kho đã duyệt');
    const now = new Date().toISOString();
    n.status = 'cho_duyet';
    n.reopenedBy = khoUserKey(); n.reopenedByName = khoUserName(); n.reopenedAt = now; n.updatedAt = now;
    saveKhoNotes();
    khoEditNote(id); // nạp phiếu vào form để sửa thêm/bớt lô ngay
    renderAll();
    showToast('Đã mở lại phiếu về CHỜ DUYỆT — tồn kho đã hồi, sửa xong hãy duyệt lại!', 'success');
  }
  // XÓA PHIẾU (phiếu đã duyệt chỉ Admin/Ban Quản Lý được xóa — vì đã trừ tồn)
  function khoDeleteNote(id) {
    if (!requireEditPermission()) return;
    const n = (state.khoNotes || []).find(x => x && x.id === id);
    if (!n) return;
    if (n.status === 'da_duyet' && !canArea('ap.kho', 'approve')) {
      showToast('Phiếu ĐÃ DUYỆT — bạn không có quyền xóa phiếu đã duyệt.', 'error');
      return;
    }
    const label = n.type === 'xuat'
      ? `phiếu xuất ${KHO_PURPOSE_LABELS[khoNormPurpose(n.purpose)] || ''} ngày ${formatDateDDMMYY(n.date)} (${fmtThanh(n.qty)} thanh)`
      : `phiếu xử lý ${KHO_SOURCE_LABELS[n.source] || ''} ngày ${formatDateDDMMYY(n.date)}`;
    if (!confirm(`Xóa ${label}?`)) return;
    pushUndo('Xóa phiếu kho');
    trackDeleted('khoNotes', id); // tombstone: chặn mây/máy khác hồi sinh phiếu đã xóa
    if (n.topLot && n.topLot.batchId) {
      const batchId = String(n.topLot.batchId);
      const batch = (state.batches || []).filter(b => b && String(b.id) === batchId)[0];
      if (batch && batch.stage === 'kho' && batch.topRework) {
        trackDeleted('batches', batchId);
        state.batches = (state.batches || []).filter(b => b && String(b.id) !== batchId);
        storageModule().then(m => m && m.saveData()).catch(() => {});
      }
    }
    state.khoNotes = (state.khoNotes || []).filter(x => x && x.id !== id);
    if (khoNoteEditId === id) khoNoteEditId = null;
    saveKhoNotes();
    renderAll();
    showToast('Đã xóa phiếu kho!', 'success');
  }

  // ── KIỂM TỒN TRƯỚC KHI DUYỆT 1 PHIẾU XUẤT — trả thông báo lỗi (null = OK) ──
  // Phiếu GẮN LÔ → kiểm theo TỒN TỪNG LÔ (sổ tổng có thể lệch do phiếu bù cũ).
  // Phiếu KHÔNG gắn lô (phiếu bù dữ liệu cũ) → giữ nguyên kiểm theo tổng kho.
  function khoApproveCheckError(n) {
    if (!n || n.type !== 'xuat') return null;
    const lots = Array.isArray(n.lots) ? n.lots : [];
    if (lots.length) {
      const bad = khoLotsOverflow(lots);
      if (bad.length) {
        const b0 = bad[0];
        return `Lô ${b0.code} chỉ còn ${Math.round(b0.cap).toLocaleString('vi-VN')} thanh — phiếu ghi ${Math.round(b0.qty).toLocaleString('vi-VN')} thanh. Hãy sửa phiếu trước khi duyệt!`;
      }
      return null;
    }
    const otherOut = khoApprovedXuatNotes().reduce((s, x) => s + (Number(x.qty) || 0), 0);
    const inTotal = (state.batches || []).filter(b => b && b.stage === 'kho')
      .reduce((s, b) => s + khoInCountOf(b) * (Number(b.quantity) || 0), 0);
    return ((Number(n.qty) || 0) > Math.max(0, inTotal - otherOut))
      ? 'Phiếu vượt tồn kho hiện tại — hãy sửa số lượng trước khi duyệt!'
      : null;
  }
  // DUYỆT / TỪ CHỐI — chỉ Ban lãnh đạo (Admin / Ban Quản Lý, cổng canApproveLeave)
  function khoApproveNote(id) {
    if (!requireEditPermission()) return;
    warnOfflineWrite('khoNotes', 'duyệt phiếu kho');
    if (!canArea('ap.kho', 'approve')) { showToast('Chỉ Quản Trị / Ban Quản Lý duyệt được phiếu kho!', 'error'); return; }
    const n = (state.khoNotes || []).find(x => x && x.id === id);
    if (!n || n.status !== 'cho_duyet') return;
    if (n.type === 'xuat') {
      // KIỂM LẠI tồn LÚC DUYỆT (tồn có thể đã đổi do phiếu khác được duyệt trước)
      const err = khoApproveCheckError(n);
      if (err) { showToast(err, 'error'); return; }
    } else {
      const avail = khoScrapRemainingOf(n.source, n.sizeKey);
      if (avail != null && (Number(n.qty) || 0) > avail) {
        showToast('Phiếu vượt tồn lỗi của cỡ này — hãy sửa số lượng trước khi duyệt!', 'error');
        return;
      }
    }
    pushUndo('Duyệt phiếu kho');
    const now = new Date().toISOString();
    n.status = 'da_duyet';
    n.approvedBy = khoUserKey(); n.approvedByName = khoUserName(); n.approvedAt = now; n.updatedAt = now;
    if (!n.approverName) n.approverName = n.approvedByName || n.approvedBy || '';   // Người duyệt: tự điền người bấm Duyệt
    if (n.source === 'top_other' && n.method === 'taiche') khoSyncApprovedTopReworkLot(n);
    saveKhoNotes();
    renderAll();
    showToast('Đã duyệt phiếu kho — số liệu tồn đã cập nhật!', 'success');
  }
  function khoRejectNote(id) {
    if (!requireEditPermission()) return;
    warnOfflineWrite('khoNotes', 'từ chối phiếu kho');
    if (!canArea('ap.kho', 'approve')) { showToast('Chỉ Quản Trị / Ban Quản Lý duyệt được phiếu kho!', 'error'); return; }
    const n = (state.khoNotes || []).find(x => x && x.id === id);
    if (!n || n.status !== 'cho_duyet') return;
    const reason = (typeof prompt === 'function') ? (prompt('Lý do từ chối phiếu (ghi chú cho người tạo):', '') || '') : '';
    pushUndo('Từ chối phiếu kho');
    const now = new Date().toISOString();
    n.status = 'tu_choi';
    n.rejectReason = String(reason).trim();
    n.approvedBy = khoUserKey(); n.approvedByName = khoUserName(); n.approvedAt = now; n.updatedAt = now;
    saveKhoNotes();
    renderAll();
    showToast('Đã từ chối phiếu kho!', 'success');
  }
  // Chọn NHIỀU phiếu để duyệt hàng loạt
  function khoTogglePick(id) {
    if (khoPickIds.has(id)) khoPickIds.delete(id);
    else khoPickIds.add(id);
    renderX2KhoPending();
  }
  function khoPickAllPending() {
    const rows = khoPendingNotes();
    const allPicked = rows.length && rows.every(n => khoPickIds.has(n.id));
    khoPickIds.clear();
    if (!allPicked) rows.forEach(n => khoPickIds.add(n.id));
    renderX2KhoPending();
  }
  function khoApprovePicked() {
    if (!requireEditPermission()) return;
    if (!canArea('ap.kho', 'approve')) { showToast('Chỉ Quản Trị / Ban Quản Lý duyệt được phiếu kho!', 'error'); return; }
    const ids = [...khoPickIds];
    if (!ids.length) { showToast('Chưa chọn phiếu nào để duyệt!', 'error'); return; }
    pushUndo('Duyệt nhiều phiếu kho');
    const now = new Date().toISOString();
    let ok = 0, skipped = 0;
    ids.forEach(id => {
      const n = (state.khoNotes || []).find(x => x && x.id === id);
      if (!n || n.status !== 'cho_duyet') return;
      // Phiếu xuất: kiểm tồn LÚC DUYỆT (đã duyệt 1 phiếu thì tồn lô đã giảm → phiếu sau kiểm tiếp)
      if (n.type === 'xuat' && khoApproveCheckError(n)) { skipped++; return; }
      if (n.type !== 'xuat') {
        const avail = khoScrapRemainingOf(n.source, n.sizeKey);
        if (avail != null && (Number(n.qty) || 0) > avail) { skipped++; return; }
      }
      n.status = 'da_duyet';
      n.approvedBy = khoUserKey(); n.approvedByName = khoUserName(); n.approvedAt = now; n.updatedAt = now;
      if (!n.approverName) n.approverName = n.approvedByName || n.approvedBy || '';   // Người duyệt: tự điền người bấm Duyệt
      if (n.source === 'top_other' && n.method === 'taiche') khoSyncApprovedTopReworkLot(n);
      ok++;
    });
    khoPickIds.clear();
    saveKhoNotes();
    renderAll();
    showToast(skipped
      ? `Đã duyệt ${ok} phiếu kho — ${skipped} phiếu vượt tồn đã bị BỎ QUA (sửa số lượng rồi duyệt lại)!`
      : `Đã duyệt ${ok} phiếu kho!`, skipped ? 'error' : 'success');
  }
  // Bấm vào 1 dòng XUẤT trong sổ (uỷ nhiệm — wire nút sổ ở js/events.js):
  // Mở lại (kiểu A) + Xóa dòng đã duyệt — cả 2 chỉ Admin/Ban Quản Lý.
  function khoOnLedgerClick(e) {
    const t = e && e.target;
    if (!t || !t.closest) return false;
    const reopen = t.closest('[data-kho-reopen]');
    if (reopen) { khoReopenNote(reopen.getAttribute('data-kho-reopen')); return true; }
    const del = t.closest('[data-kho-ledger-del]');
    if (del) { khoDeleteNote(del.getAttribute('data-kho-ledger-del')); return true; }
    return false;
  }

  // Tái chế Thanh Tóp: khi phiếu xử lý được duyệt, tạo 1 thẻ lô chuẩn ở Kho
  // mang cờ topRework để thẻ Than Hóa + Sấy có thể chọn chức năng Than Hóa Lại.
  function khoSyncApprovedTopReworkLot(n) {
    if (!n || n.source !== 'top_other' || n.method !== 'taiche') return null;
    const top = n.topLot && typeof n.topLot === 'object' ? n.topLot : null;
    if (!top) return null;
    const length = Number(top.length) || 0;
    const width = Number(top.width) || 0;
    const thickness = Number(top.thickness) || 0;
    const qty = Math.max(0, Math.floor(Number(n.qty) || 0));
    if (!(length > 0 && width > 0 && thickness > 0 && qty > 0)) return null;

    let batch = top.batchId
      ? (state.batches || []).find(b => b && String(b.id) === String(top.batchId))
      : null;
    if (!batch) {
      batch = {
        id: `batch-${Date.now()}-top-${Math.random().toString(36).slice(2, 8)}`,
        code: generateBatchCodeYYMMDD(n.date || todayISO()),
        stage: 'kho',
        date: n.date || todayISO(),
        week: getISOWeekString(n.date || todayISO()),
        length, width, thickness,
        quantity: qty,
        volume: calculateVolume(length, width, thickness, qty),
        bambooType: top.bambooType || 'A',
        useFor: top.useFor || 'Ván',
        location: top.location || '',
        khoDate: n.date || todayISO(),
        notes: n.note || '',
        topRework: true,
        recycleFromTop: true,
        topSizeKey: String(top.sizeKey || dimKeyOf(length, width, thickness)),
        topScrapNoteId: String(n.id),
        stageHistory: [{ stage: 'kho', date: n.date || todayISO() }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      if (!state.batches) state.batches = [];
      state.batches.unshift(batch);
    } else {
      batch.stage = 'kho';
      batch.date = n.date || batch.date;
      batch.week = getISOWeekString(n.date || batch.date);
      batch.length = length;
      batch.width = width;
      batch.thickness = thickness;
      batch.quantity = qty;
      batch.volume = calculateVolume(length, width, thickness, qty);
      batch.bambooType = top.bambooType || batch.bambooType || 'A';
      batch.useFor = top.useFor || batch.useFor || 'Ván';
      batch.location = top.location || '';
      batch.khoDate = n.date || batch.khoDate || batch.date;
      batch.notes = n.note || '';
      batch.topRework = true;
      batch.recycleFromTop = true;
      batch.topSizeKey = String(top.sizeKey || dimKeyOf(length, width, thickness));
      batch.topScrapNoteId = String(n.id);
      if (!Array.isArray(batch.stageHistory) || !batch.stageHistory.length) {
        batch.stageHistory = [{ stage: 'kho', date: batch.date }];
      } else if (!batch.stageHistory.some(h => h && h.stage === 'kho')) {
        batch.stageHistory.push({ stage: 'kho', date: batch.date });
      }
      batch.updatedAt = new Date().toISOString();
    }
    top.batchId = String(batch.id);
    storageModule().then(m => m && m.saveData()).catch(() => {});
    return batch;
  }
  // Bấm vào 1 dòng phiếu chờ duyệt (uỷ nhiệm sự kiện — wire trong js/events.js)
  function khoOnPendingClick(e) {
    const t = e.target;
    const approve = t && t.closest ? t.closest('[data-kho-approve]') : null;
    if (approve) { khoApproveNote(approve.getAttribute('data-kho-approve')); return; }
    const reject = t && t.closest ? t.closest('[data-kho-reject]') : null;
    if (reject) { khoRejectNote(reject.getAttribute('data-kho-reject')); return; }
    const edit = t && t.closest ? t.closest('[data-kho-edit]') : null;
    if (edit) { khoEditNote(edit.getAttribute('data-kho-edit')); return; }
    const del = t && t.closest ? t.closest('[data-kho-delete]') : null;
    if (del) { khoDeleteNote(del.getAttribute('data-kho-delete')); return; }
    const pick = t && t.closest ? t.closest('[data-kho-note-pick]') : null;
    if (pick) { khoTogglePick(pick.getAttribute('data-kho-note-pick')); return; }
  }
  // Bấm 1 dòng WIP → mở thẳng thẻ công đoạn tương ứng
  function khoOnWipClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('[data-kho-open-card]') : null;
    if (!btn) return;
    const subtab = btn.getAttribute('data-kho-open-subtab');
    if (subtab === 'top') switchX2XuLyLoiTab('top');
    x2OpenCard(btn.getAttribute('data-kho-open-card'));
  }
  // Nút thu gọn bảng sổ / bảng tồn — dùng class `x2-cut-collapsed` (CHUẨN của khối
  // `.x2-cut-table-wrap`, có CSS `.x2-cut-collapsed .x2-cut-table-scroll {display:none}`).
  // Trước đây dùng `rate-table-collapsed` (CSS chỉ áp cho .planning-card) → bấm không ăn.
  function toggleX2KhoTable() {
    khoLedgerOpen = !khoLedgerOpen;
    const wrap = document.getElementById('x2-kho-table-wrap');
    if (wrap) wrap.classList.toggle('x2-cut-collapsed', !khoLedgerOpen);
    const btn = document.getElementById('btn-toggle-x2kho-table');
    if (btn) btn.innerHTML = `<i data-lucide="${khoLedgerOpen ? 'chevron-up' : 'chevron-down'}"></i> <span>${khoLedgerOpen ? 'Thu gọn' : 'Mở rộng'}</span>`;
    initLucide();
  }
  function toggleX2KhoStockTable() {
    khoStockOpen = !khoStockOpen;
    const wrap = document.getElementById('x2-kho-stock-wrap');
    if (wrap) wrap.classList.toggle('x2-cut-collapsed', !khoStockOpen);   // class CHUẨN của khối .x2-cut-table-wrap
    const btn = document.getElementById('btn-toggle-x2kho-stock');
    if (btn) btn.innerHTML = `<i data-lucide="${khoStockOpen ? 'chevron-up' : 'chevron-down'}"></i> <span>${khoStockOpen ? 'Thu gọn' : 'Mở rộng'}</span>`;
    initLucide();
  }

  // ─── PHIẾU XUẤT TỰ ĐỘNG KHI LÔ RỜI KHO SANG SẤY 2 (17/10/2026) ─────
  // LÝ DO: tồn lô ở Kho = (số lần NHẬP kho × số lượng chuẩn) − phiếu xuất ĐÃ DUYỆT.
  // Lô đi Kho → Sấy 2 rồi quay lại Kho làm số lần nhập = 2 ⇒ nếu lần đi KHÔNG có
  // phiếu xuất thì tồn bị NHÂN ĐÔI (VD lô 1.946 hiện 3.892 → chọn xuất sai).
  // Nay mỗi lần chuyển Kho → Sấy 2 TỰ SINH 1 phiếu xuất 'say2' ĐÃ DUYỆT:
  //   • chuyển NGUYÊN lô → qty = SỐ LƯỢNG CHUẨN của lô (KHÔNG phải phần còn lại:
  //     phần đã xuất trước đó vẫn nằm ở phiếu riêng; nếu ghi phần còn lại thì khi
  //     quay về Kho tồn sẽ bị THIẾU);
  //   • tách 1 PHẦN (lô Tóp) → qty = đúng phần tách.
  // Phiếu tự động: createdBy 'system', autoSay2 = true, duyệt sẵn (đây là bút toán
  // CHUYỂN CÔNG ĐOẠN, không phải xuất bán). Bấm Lưu 2 lần KHÔNG sinh trùng.
  function khoSay2NoteSameDateOf(lotId, dateVal) {
    const id = String(lotId || ''), d = String(dateVal || '').slice(0, 10);
    return (state.khoNotes || []).find(n => n && n.type === 'xuat' && n.status === 'da_duyet'
      && khoNormPurpose(n.purpose) === 'say2' && String(n.date || '') === d
      && (Array.isArray(n.lots) ? n.lots : []).some(l => l && String(l.batchId || '') === id)) || null;
  }
  function khoPushSay2Note(lot, qty, dateVal, source) {
    if (!lot || !lot.id) return null;
    const d = String(dateVal || '').slice(0, 10);
    const q = Math.round(Number(qty) || 0);
    if (!d || !(q > 0)) return null;
    const now = new Date().toISOString();
    const isBackfill = source === 'backfill';
    const note = {
      id: `kho-note-auto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'xuat', date: d, purpose: 'say2',
      purposeNote: isBackfill ? 'Khởi tạo từ dữ liệu cũ' : '',
      qty: q, m3: calculateVolume(lot.length, lot.width, lot.thickness, q),
      lots: [{ batchId: String(lot.id), qty: q, loc: lot.location || '' }],
      note: isBackfill
        ? 'Phiếu bù tự động: bổ sung lần Kho → Sấy 2 cho dữ liệu cũ (Rà soát sổ kho)'
        : (source === 'top-split'
          ? 'Tự động: tách 1 phần lô Tóp → Sấy 2'
          : 'Tự động: chuyển Kho → Sấy 2'),
      status: 'da_duyet', autoSay2: true,
      createdBy: 'system', createdByName: 'Hệ thống (tự động)', createdAt: now,
      approvedBy: 'system', approvedByName: 'Hệ thống (tự động)', approvedAt: now,
      updatedAt: now
    };
    state.khoNotes = [...(state.khoNotes || []), note];
    return note;
  }
  // Gọi từ form "Thêm Lô Sấy Mới" (js/batch-modals.js). Trả phiếu vừa tạo (null = bỏ qua).
  function addKhoSay2AutoNote(lot, qty, dateVal, source) {
    if (!lot || !lot.id) return null;
    if (khoSay2NoteSameDateOf(lot.id, dateVal)) return null;   // lần đi này đã có phiếu
    return khoPushSay2Note(lot, qty, dateVal, source);
  }
  // Phiếu TỰ ĐỘNG cho lần TÓP ĐỐT LẠI (lấy 1 phần lô Tóp sang Sấy 1 / Sấy 2):
  // mục đích 'khac' (Tóp đốt lại) để TỒN KHO + TỒN KẾ HOẠCH cùng giảm đúng phần lấy ra;
  // KHÔNG dùng 'say2' vì phần này coi như RỜI nhóm (Sấy 1 tạo lô mới / Sấy 2 tách lô).
  function addKhoReworkAutoNote(lot, qty, dateVal, target) {
    if (!lot || !lot.id) return null;
    const d = String(dateVal || '').slice(0, 10);
    const q = Math.round(Number(qty) || 0);
    if (!d || !(q > 0)) return null;
    const dup = (state.khoNotes || []).some(n => n && n.type === 'xuat' && n.autoRework
      && String(n.date || '') === d
      && (Array.isArray(n.lots) ? n.lots : []).some(l => l && String(l.batchId || '') === String(lot.id)));
    if (dup) return null;
    const now = new Date().toISOString();
    const note = {
      id: `kho-note-auto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'xuat', date: d, purpose: 'khac', purposeNote: 'Tóp đốt lại',
      qty: q, m3: calculateVolume(lot.length, lot.width, lot.thickness, q),
      lots: [{ batchId: String(lot.id), qty: q, loc: lot.location || '' }],
      note: `Tự động: Tóp đốt lại → ${target || 'Sấy 1'}`,
      status: 'da_duyet', autoSay2: false, autoRework: true,
      createdBy: 'system', createdByName: 'Hệ thống (tự động)', createdAt: now,
      approvedBy: 'system', approvedByName: 'Hệ thống (tự động)', approvedAt: now,
      updatedAt: now
    };
    state.khoNotes = [...(state.khoNotes || []), note];
    return note;
  }

  // ─── RÀ SOÁT SỔ KHO (thay nút "Tạo phiếu bù" cũ — 17/10/2026) ───────
  // Dọn 4 loại sai do công thức cũ / bấm bù nhiều lần:
  //  D1) Phiếu HỆ THỐNG trùng y hệt (cùng lô + ngày + mục đích + số lượng) —
  //      mỗi lần/mỗi máy bấm "Tạo phiếu bù" sinh thêm 1 bản ⇒ xóa bản trùng.
  //  D2) Phiếu bù CŨ (hệ thống) TRÙNG với phiếu TAY: bản bù sinh theo sổ suy ra
  //      (Bào Tinh + Bullig) trong khi người dùng ĐÃ ghi phiếu tay cho cùng sự kiện
  //      ⇒ 'khac' hệ thống bị cắt xuống = phần sổ suy ra CHƯA có phiếu tay.
  //      KHÔNG đụng phiếu do người dùng tạo; lô chỉ có phiếu hệ thống giữ nguyên.
  //  D3) Bổ sung phiếu 'say2' còn THIẾU = (số lần Kho→Sấy 2 × số lượng lô) −
  //      Σ phiếu 'say2' hiện có; gắn đúng NGÀY của từng lần.
  //  D4) Bổ sung phiếu 'khac' còn thiếu cho sổ suy ra (Bào Tinh + Bullig).
  // Chạy lại nhiều lần KHÔNG sinh trùng; KHÔNG sửa số lượng lô; chỉ Admin/BQL.
  function khoReconcilePlan() {
    const notes = (state.khoNotes || []).filter(Boolean);
    // ─ D1: phiếu hệ thống trùng y hệt (mỗi phiếu gắn đúng 1 lô) ─
    const seen = new Set();
    const dupIds = [];
    let dupQty = 0;
    const kept = [];
    notes.forEach(n => {
      const lots = Array.isArray(n.lots) ? n.lots.filter(Boolean) : [];
      const isSys = n.type === 'xuat' && n.status === 'da_duyet' && n.createdBy === 'system' && lots.length === 1;
      if (isSys) {
        const key = `${lots[0].batchId}|${String(n.date || '')}|${khoNormPurpose(n.purpose)}|${Math.round(Number(lots[0].qty) || 0)}`;
        if (seen.has(key)) { dupIds.push(String(n.id)); dupQty += Number(lots[0].qty) || 0; return; }
        seen.add(key);
      }
      kept.push(n);
    });
    // Sổ đã duyệt (sau D1) theo lô — để biết lô nào đang bị ghi VƯỢT sức chứa
    const usedOf = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (id) usedOf[id] = (usedOf[id] || 0) + (Number(l.qty) || 0);
      });
    });
    // Sổ suy ra KHÔNG phải Sấy 2 (Bào Tinh + Bullig) — theo lô và theo lô|ngày
    const derivedNon = {};
    const derivedByDate = {};
    khoLedgerEvents().derived.forEach(d => {
      if (!d || !d.lotId || d.kind === 'say2') return;
      const q = Number(d.qty) || 0;
      if (!(q > 0)) return;
      derivedNon[d.lotId] = (derivedNon[d.lotId] || 0) + q;
      const k = `${d.lotId}|${String(d.date || '')}`;
      derivedByDate[k] = (derivedByDate[k] || 0) + q;
    });
    // Phiếu do NGƯỜI DÙNG tạo (không phải hệ thống), mục đích KHÁC Sấy 2 — để biết
    // sổ suy ra đã được ghi tay chưa (tránh cộng trùng với phiếu bù hệ thống).
    const manualNonSay2 = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet' || n.createdBy === 'system') return;
      if (khoNormPurpose(n.purpose) === 'say2') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (id) manualNonSay2[id] = (manualNonSay2[id] || 0) + (Number(l.qty) || 0);
      });
    });
    // ─ D2: cắt phiếu 'khac' BÙ HỆ THỐNG bị TRÙNG với phiếu tay ─────
    // Bản bù cũ sinh theo sổ suy ra (Bào Tinh + Bullig) trong khi người dùng ĐÃ ghi
    // phiếu tay cho đúng sự kiện đó ⇒ cùng 1 sự kiện bị trừ 2 lần (VD lô 1.750 có
    // baotinh tay 1.750 + khac hệ thống 1.750 → tồn về 0 sai, cảnh báo "vượt").
    // Nay: 'khac' hệ thống chỉ giữ = phần sổ suy ra CHƯA có phiếu tay.
    const khacOf = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet' || n.createdBy !== 'system') return;
      if (khoNormPurpose(n.purpose) !== 'khac') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (id) (khacOf[id] = khacOf[id] || []).push({ n, l });
      });
    });
    const trims = [];
    let trimsQty = 0;
    Object.keys(khacOf).forEach(lid => {
      const manual = Math.max(0, Number(manualNonSay2[lid]) || 0);
      if (!(manual > 0)) return;                  // lô chỉ có phiếu hệ thống → giữ nguyên
      const khacTotal = khacOf[lid].reduce((s, x) => s + (Number(x.l.qty) || 0), 0);
      const target = Math.max(0, Math.round((derivedNon[lid] || 0) - manual));
      let left = Math.max(0, Math.round(khacTotal - target));
      if (left <= 0) return;
      khacOf[lid].forEach(x => {
        if (left <= 0) return;
        const cut = Math.min(Number(x.l.qty) || 0, left);
        if (cut <= 0) return;
        trims.push({ noteId: String(x.n.id), lotId: lid, qty: cut });
        trimsQty += cut;
        left -= cut;
      });
    });
    const trimOf = {};
    trims.forEach(t => {
      const k = `${t.noteId}|${t.lotId}`;
      trimOf[k] = (trimOf[k] || 0) + t.qty;
    });
    // ─ D3: bổ sung phiếu 'say2' còn thiếu cho từng lần Kho → Sấy 2 ─
    const say2Have = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet' || khoNormPurpose(n.purpose) !== 'say2') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (id) say2Have[id] = (say2Have[id] || 0) + (Number(l.qty) || 0);
      });
    });
    const adds = [];
    let addQty = 0, addLots = 0;
    (state.batches || []).forEach(b => {
      if (!b || !b.id) return;
      const dates = khoSay2RoundDatesOf(b);
      if (!dates.length) return;
      const q = Number(b.quantity) || 0;
      if (!(q > 0)) return;
      let need = Math.round(dates.length * q - (say2Have[b.id] || 0));
      if (need <= 0) return;
      const before = need;
      dates.forEach(d => {
        if (need <= 0) return;
        if (khoSay2NoteSameDateOf(b.id, d)) return;   // ngày đó đã có phiếu Sấy 2
        const take = Math.min(q, need);
        adds.push({ lot: b, qty: take, date: d });
        need -= take;
      });
      if (need > 0) adds.push({ lot: b, qty: need, date: dates[0] });
      addQty += (before - need);
      addLots++;
    });
    // ─ D4: bổ sung phiếu 'khac' còn thiếu cho sổ suy ra (Bào Tinh + Bullig) ─
    // So THEO TỔNG CỦA LÔ (không theo ngày): phiếu tay có thể ghi ngày khác ngày
    // lượt Bào Tinh/Bullig — so theo ngày sẽ tưởng "còn thiếu" rồi sinh phiếu trùng.
    const usedNonSay = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet' || khoNormPurpose(n.purpose) === 'say2') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (!id) return;
        let q = Number(l.qty) || 0;
        const cut = trimOf[`${n.id}|${id}`] || 0;
        if (cut > 0) q = Math.max(0, q - cut);
        if (q > 0) usedNonSay[id] = (usedNonSay[id] || 0) + q;
      });
    });
    Object.keys(derivedNon).forEach(lid => {
      const b = (state.batches || []).find(x => x && x.id === lid);
      if (!b) return;
      const need = Math.round((derivedNon[lid] || 0) - (usedNonSay[lid] || 0));
      if (need <= 0) return;
      // Ngày ghi = ngày sự kiện suy ra MUỘN NHẤT của lô (để sổ nằm đúng kỳ)
      let date = '';
      Object.keys(derivedByDate).forEach(k => {
        if (k.indexOf(lid + '|') !== 0) return;
        const d = k.slice(lid.length + 1);
        if (d > date) date = d;
      });
      adds.push({ lot: b, qty: need, date: date || b.date || '', khac: true });
    });
    // ─ Tình trạng SAU khi dọn: còn lô nào ghi vượt sức chứa? ─
    const finalUsed = {};
    kept.forEach(n => {
      if (!n || n.type !== 'xuat' || n.status !== 'da_duyet') return;
      (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
        const id = String((l && l.batchId) || '');
        if (!id) return;
        let q = Number(l.qty) || 0;
        const cut = trimOf[`${n.id}|${id}`] || 0;
        if (cut > 0) q = Math.max(0, q - cut);
        if (q > 0) finalUsed[id] = (finalUsed[id] || 0) + q;
      });
    });
    adds.forEach(a => { finalUsed[a.lot.id] = (finalUsed[a.lot.id] || 0) + a.qty; });
    let overAfter = 0, overThanh = 0;
    (state.batches || []).forEach(b => {
      if (!b || b.stage !== 'kho') return;
      const cap = khoInCountOf(b) * (Number(b.quantity) || 0);
      const u = finalUsed[b.id] || 0;
      if (u > cap) { overAfter++; overThanh += (u - cap); }
    });
    return {
      dupIds, dupQty,
      trims, trimsQty, trimNotes: new Set(trims.map(t => t.noteId)).size,
      adds, addQty, addLots,
      overAfter, overThanh
    };
  }
  function khoReconcileLedger() {
    if (!requireEditPermission()) return;
    if (!canArea('x2.kho.recon', 'approve')) { showToast('Chỉ Quản Trị / Ban Quản Lý rà soát được sổ kho.', 'error'); return; }
    const plan = khoReconcilePlan();
    if (!plan.dupIds.length && !plan.trims.length && !plan.adds.length) {
      showToast(plan.overAfter
        ? `Sổ kho không còn gì để dọn — vẫn còn ${plan.overAfter} lô có phiếu vượt số lượng (${fmtThanh(plan.overThanh)} thanh, xem cảnh báo đỏ).`
        : 'Sổ kho đã khớp — không có gì để dọn!', 'success');
      return;
    }
    const say2Adds = plan.adds.filter(a => !a.khac);
    const khacAdds = plan.adds.filter(a => a.khac);
    const sumOf = list => list.reduce((s, a) => s + a.qty, 0);
    const msg = 'Rà soát sổ kho (tự chụp bản cất trước khi sửa):\n'
      + `• D1 — Xóa ${plan.dupIds.length} phiếu hệ thống TRÙNG (dư ${fmtThanh(plan.dupQty)} thanh)\n`
      + `• D2 — Cắt ${fmtThanh(plan.trimsQty)} thanh ở ${plan.trimNotes} phiếu "Khác" bù cũ TRÙNG với phiếu tay\n`
      + `• D3 — Bổ sung ${say2Adds.length} phiếu Sấy 2 tự động (${fmtThanh(sumOf(say2Adds))} thanh) cho ${plan.addLots} lô\n`
      + `• D4 — Bổ sung ${khacAdds.length} phiếu bù Bào Tinh/Bullig (${fmtThanh(sumOf(khacAdds))} thanh)\n`
      + `Sau khi dọn còn ${plan.overAfter} lô phiếu vượt số lượng (${fmtThanh(plan.overThanh)} thanh) — sẽ hiện cảnh báo đỏ để xem tay.\n`
      + 'Tiếp tục?';
    if (!confirm(msg)) return;
    try { captureAutoBackup('Trước khi rà soát sổ kho (phiếu bù / phiếu Sấy 2 tự động)', true); } catch (e) { /* lỗi chụp không chặn */ }
    pushUndo('Rà soát sổ kho');
    const now = new Date().toISOString();
    // D1 — xóa phiếu trùng (tombstone để mây/máy khác không hồi sinh)
    if (plan.dupIds.length) {
      plan.dupIds.forEach(id => trackDeleted('khoNotes', id));
      state.khoNotes = (state.khoNotes || []).filter(n => !n || !plan.dupIds.includes(String(n.id)));
    }
    // D2 — cắt phần 'khac' dư
    plan.trims.forEach(t => {
      const n = (state.khoNotes || []).find(x => x && x.id === t.noteId);
      if (!n) return;
      const l = (Array.isArray(n.lots) ? n.lots : []).find(x => x && String(x.batchId) === t.lotId);
      if (!l) return;
      l.qty = Math.max(0, (Number(l.qty) || 0) - t.qty);
      n.qty = (Array.isArray(n.lots) ? n.lots : []).reduce((s, x) => s + (Number(x && x.qty) || 0), 0);
      n.updatedAt = now;
    });
    const zeroNotes = (state.khoNotes || []).filter(n => n && n.type === 'xuat'
      && Array.isArray(n.lots) && n.lots.length && n.lots.every(l => (Number(l && l.qty) || 0) <= 0));
    if (zeroNotes.length) {
      zeroNotes.forEach(n => trackDeleted('khoNotes', n.id));
      const ids = new Set(zeroNotes.map(n => n.id));
      state.khoNotes = (state.khoNotes || []).filter(n => !n || !ids.has(n.id));
    }
    // D3 — phiếu Sấy 2 tự động; D4 — phiếu bù Bào Tinh / Bullig
    plan.adds.forEach(a => {
      if (!a.khac) { khoPushSay2Note(a.lot, a.qty, a.date, 'backfill'); return; }
      const b = a.lot;
      const q = Math.round(Number(a.qty) || 0);
      if (!(q > 0)) return;
      state.khoNotes = [...(state.khoNotes || []), {
        id: `kho-note-auto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: 'xuat', date: String(a.date || ''), purpose: 'khac',
        purposeNote: 'Khởi tạo từ dữ liệu cũ',
        qty: q, m3: calculateVolume(b.length, b.width, b.thickness, q),
        lots: [{ batchId: String(b.id), qty: q, loc: b.location || '' }],
        note: 'Phiếu bù tự động: Bào Tinh / Bullig ghi trước khi có sổ kho (Rà soát sổ kho)',
        status: 'da_duyet', autoSay2: false,
        createdBy: 'system', createdByName: 'Hệ thống (tự động)', createdAt: now,
        approvedBy: 'system', approvedByName: 'Hệ thống (tự động)', approvedAt: now,
        updatedAt: now
      }];
    });
    saveKhoNotes();
    renderAll();
    showToast(`Đã rà soát sổ kho: xóa ${plan.dupIds.length} phiếu trùng · cắt ${fmtThanh(plan.trimsQty)} thanh dư · bổ sung ${plan.adds.length} phiếu bù.`, 'success');
  }
  // Giữ tên cũ: mọi chỗ đang gọi (nút + test) không phải sửa
  const khoBackfillFromLegacy = khoReconcileLedger;

  // ═════════════════════════════════════════════════════════════
  // XƯỞNG 1 — CÁC CÔNG ĐOẠN (04/10/2026)
  // ═════════════════════════════════════════════════════════════
  // LUỒNG SX: Cắt Ống → Sấy Sinh → Bốc → Lọc Ống → Cắt Mắt → Bổ →
  //           Phơi Sấy → Lọc Thanh / Bó Xô
  // GIAI ĐOẠN 1: 3 thẻ ĐẦU có chức năng — Cắt Ống · Sấy Sinh · Bốc
  // (5 thẻ đuôi là launcher "Sắp có" — nay ĐÃ CÓ chức năng, gỡ cờ soon ở
  //  X2_CARD_DEFS + thêm SPEC vào X1_CHAIN_SPECS).
  //
  // Nguồn nguyên liệu ĐẦU VÀO = tab Nguyên Liệu, vị trí "Xưởng 1"
  // (state.materialRecords location === 'xuong-1').
  // ⚠ YÊU CẦU 12/10/2026: CHỈ nhận lô có CHỮ "CÂY" trong tên loại
  //   (Vầu cây, Nứa cây, Luồng cây...) — xem x1IsCayLot / x1MaterialInputs.
  // Người + giờ HC/TC = Bảng bố trí Nhân Sự, bộ phận "Xưởng 1".
  // Định mức công suất theo tháng = state.x1Rates { <khối>: { 'YYYY-MM': kg/h } }
  //   → Hiệu suất = Công suất thực tế (KL ÷ giờ hiệu dụng) ÷ Định mức.
  //
  // CHUỖI LIÊN KẾT (giống mẫu X2: Bổ Ống ← Cắt Chọn):
  //   Cắt Ống  ← lô NL Xưởng 1
  //   Sấy Sinh ← lượt Cắt Ống   (tiêu thụ phần ống ĐẠT chưa sấy)
  //   Bốc      ← lượt Sấy Sinh  (tiêu thụ phần đã sấy chưa bốc)
  // Tồn của công đoạn trước = phần CHƯA bị công đoạn sau tiêu thụ →
  // xong hết tự ẨN khỏi ô chọn; đang sửa 1 lượt thì phần của nó được trả lại.
  // ─── NGUỒN LIỆU XƯỞNG 1 — CHỈ LẤY LÔ CÓ CHỮ "CÂY" ──────────
  // Yêu cầu 12/10/2026: đầu vào Cắt Ống chỉ nhận lô nguyên liệu có TỪ
  // "cây" trong tên loại (Vầu cây, Nứa cây, Luồng cây, VẦU CÂY...) —
  // khớp MỀM: bỏ dấu + không phân biệt hoa/thường ("Vầu/CÂY" vẫn nhận).
  // Lô Xưởng 1 KHÔNG có chữ "cây" (VD "Vầu/nứa mua sẵn") KHÔNG hiện
  // ở ô chọn Cắt Ống (kể cả thanh tồn + chip đếm trên thẻ launcher).

export {
  loadKhoNotes,
  saveKhoNotes,
  khoNoteFormUsesBatches,
  bulligDefectStock,
  nanRejectStock,
  khoAvailableForApproval,
  khoLotsOverflow,
  khoLotPickerList,
  khoPickLot,
  khoPickedTotal,
  khoLocationsInUse,
  khoNoteOf,
  khoNoteUsedOf,
  khoNoteSizeRows,
  khoNoteInputPool,
  khoNoteSizeTooltip,
  khoNoteAllocate,
  syncX2KhoNoteTypeRows,
  renderX2KhoTopPicker,
  khoOnTopPickerClick,
  syncX2KhoTopSizeFields,
  setKhoNoteType,
  khoToggleLotsPanel,
  toggleKhoBulkEntry,
  khoBulkAddRow,
  khoBulkOnClick,
  parseKhoBulkPaste,
  khoBulkOnPaste,
  KHO_DRY_STATUS,
  khoLotDryStatusOf,
  khoDryChipHtml,
  khoPurposeDryNeed,
  khoStageDaysOf,
  khoLotCardHtml,
  renderX2KhoLotsList,
  khoSetLotsQuery,
  khoSetLotsQtyQuery,
  khoOnPurposeChange,
  khoOnLotsPanelClick,
  khoOnLotsQtyInput,
  khoSetLotQty,
  fillX2KhoSizeSuggestions,
  renderX2KhoCalc,
  baoTinhTopSizeRows,
  baoTinhTopOtherStock,
  renderX2KhoStockBar,
  khoWarnOverRows,
  khoWarnMismatchRows,
  renderKhoWarnDetail,
  openKhoWarnModal,
  closeKhoWarnModal,
  khoAckOverAlloc,
  khoClearOverAck,
  renderX2KhoWipBar,
  renderX2KhoStats,
  renderX2KhoPending,
  khoOutRowHtml,
  khoDerivedRowHtml,
  khoGroupCardHtml,
  renderX2KhoLedger,
  renderX2KhoStockTable,
  setKhoPeriodMode,
  khoSetShowUsed,
  renderX2KhoCard,
  resetX2KhoNoteForm,
  khoEditNote,
  handleKhoNoteSubmit,
  khoReopenNote,
  khoDeleteNote,
  khoApproveCheckError,
  khoApproveNote,
  khoRejectNote,
  khoPickAllPending,
  khoApprovePicked,
  khoOnLedgerClick,
  khoSyncApprovedTopReworkLot,
  khoOnPendingClick,
  khoOnWipClick,
  toggleX2KhoTable,
  toggleX2KhoStockTable,
  addKhoSay2AutoNote,
  addKhoReworkAutoNote,
  khoReconcilePlan,
  khoReconcileLedger,
  khoBackfillFromLegacy,
};