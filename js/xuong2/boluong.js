// js/xuong2/boluong.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_BOLUONG, STORAGE_KEY_X2_BOLUONG_RATE, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { X2_KG_PER_CART_DEFAULT, materialInputWeightOf, x2SupplierLabelOf, x2TicketAllocOf, x2TicketRemainingOf, x2TicketTotals, x2TypeLabelOf } from '../x2-pool.js';
import { storageModule, todayISO, materialCodeOf, fmtKg, fmtRatio, setX2SelectOptions, supplierCodeOf, normPosName, isBocLuongPos, hrBoluongAssignmentsOf, posTimeStr, xeRateOf, xeCartsOf, xeTextOf, sumPosHoursSplit, snapshotCutHours, syncX2ShiftField, x2ShiftValueOf, x2ShiftBlockOf, hrBoluongSnapshot, x2BoluongPoolUi, x2Round2, x2Num6Ok, x2LiveWorkerInfo, x2GroupByDate, x2SortByDateDesc } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { renderX2TicketPicker, x2DraftTotalKg, x2DraftToggle, x2DraftSetKg, renderX2TicketSummary, closeX2TicketSheet } from './ticket-sheet.js';
import { x2CalMonthOf, x2CalCurrentMonth, x2CalDefaultMonth, x2CalMonthLabel, x2CalShiftMonth, renderStageMonthCalendar, stageDayModalCaptureFocus, stageDayModalRestoreFocus, stageDayModalOpen, stageDayModalClose, stageDayModalRefresh } from './stage-calendar.js';

  function boluongIsLuongCay(type) {
    return normPosName(type).includes('luong cay');
  }
  // Tất cả lô "Luồng cây..." — mới nhất lên đầu
  function boluongMaterialInputs() {
    return [...(state.materialRecords || [])]
      .filter(r => boluongIsLuongCay(r.type))
      .sort((a, b) => {
        if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }
  // Tổng khối lượng ĐÃ BỐC của 1 lô — excludeId = bỏ qua 1 lượt (đang SỬA:
  // phần của lượt đó được trả lại để người dùng nhập lại)
  function boluongUsedOf(materialId, excludeId) {
    if (!materialId) return 0;
    return (state.xuong2BoluongRecords || [])
      .filter(r => r.materialId === materialId && r.id !== excludeId)
      .reduce((s, r) => s + (Number(r.qty) || 0), 0);
  }
  // Phần CÒN LẠI của lô (kg) — nguồn ẩn lô đã bốc hết + chặn nhập vượt
  function boluongRemainingOf(mat, excludeId) {
    if (!mat) return 0;
    return Math.max(0, materialInputWeightOf(mat) - boluongUsedOf(mat.id, excludeId));
  }
  // Các lô "Luồng cây..." CÒN khối lượng chưa bốc
  function boluongPendingInputs() {
    return boluongMaterialInputs().filter(r => boluongRemainingOf(r) > 0);
  }

  // ═══════════════════════════════════════════════════════════
  // ─── CHỌN NHIỀU PHIẾU CÂN (Bốc Luồng + Cắt Chọn) — 18/10/2026 ──
  // Bãi tập kết trộn lô nên KHÔNG chọn "lô" nữa: chọn trực tiếp các PHIẾU
  // CÂN CHUYẾN (NCC A 12.000 kg + NCC B 8.000 kg), mỗi phiếu mặc định lấy
  // HẾT phần còn lại — sửa được nếu chỉ lấy một phần (không phải gõ KL).
  // Bản nháp chọn phiếu là THUẦN PHIÊN (Map trong bộ nhớ, không lưu).
  // ═══════════════════════════════════════════════════════════
  let x2BocTicketsDraft = new Map();   // Bốc Luồng: materialId → kg lấy
  let boluongLegacyEditing = false;    // đang sửa 1 lượt bốc kiểu CŨ (theo lô)
  // Lịch sử bốc luồng: tháng đang xem + ngày đang mở popup chi tiết (biến module)
  let x2BoluongCalMonth = null;         // 'YYYY-MM'
  let x2BoluongCalMonthTouched = false; // người dùng đã tự chuyển tháng
  let x2BoluongDayModalDate = null;     // 'YYYY-MM-DD'
  let x2BoluongDayModalReturnFocus = null; // phần tử cần trả focus khi đóng popup ngày

  // Giao diện MỚI đã nạp chưa? index.html gắn data-x2-pool="1" trên khối chọn
  // phiếu. Test / bản cũ không có thuộc tính ⇒ chạy đường "LÔ CŨ" như trước
  // (giữ tương thích dữ liệu và các bài kiểm thử cũ).
  function x2BoluongExclude() {
    return state.x2BoluongEditId ? { domain: 'boluong', id: state.x2BoluongEditId } : null;
  }
  // Đồng bộ ô nhập: giao diện MỚI (phiếu + xe) hay LÔ CŨ (đang sửa bản cũ)
  function syncX2BoluongMode() {
    const pool = x2BoluongPoolUi();
    const newGroup = document.getElementById('x2-blg-pool-group');
    const legacyGroup = document.getElementById('x2-blg-legacy-group');
    const useNew = pool && !boluongLegacyEditing;
    if (newGroup) newGroup.style.display = useNew ? '' : 'none';
    if (legacyGroup) legacyGroup.style.display = useNew ? 'none' : '';
  }
  function renderX2BoluongTickets() {
    if (!x2BoluongPoolUi()) return;
    renderX2TicketPicker('x2-blg-tickets', 'cay', x2BocTicketsDraft, x2BoluongExclude());
    renderX2TicketSummary('boluong');
  }
  function renderX2BoluongCalc() {
    const box = document.getElementById('x2-blg-calc');
    if (!box) return;
    const total = x2DraftTotalKg(x2BocTicketsDraft);
    const picks = x2BocTicketsDraft.size;
    const carts = Number((document.getElementById('x2-blg-carts') || {}).value) || 0;
    const per = Number((document.getElementById('x2-blg-kg-cart') || {}).value) || 0;
    const qty = x2Round2(carts * per);
    const ngon = x2Round2(total - qty);
    const bad = ngon < 0;
    box.innerHTML = `
      <span class="x2-pool-calc-item" title="Khối lượng lấy từ các phiếu cân đã chọn (mặc định lấy hết phần còn lại của phiếu)">
        <span class="x2-pool-calc-label">Phiếu chọn:</span><strong>${picks} phiếu · ${fmtKg(total)} kg</strong>
      </span>
      <span class="x2-pool-calc-item" title="Khối lượng luồng cây xếp lên xe = Số xe × KL trung bình 1 xe">
        <span class="x2-pool-calc-label">Xe bốc:</span><strong>${fmtKg(carts)} xe × ${fmtKg(per)} kg = ${fmtKg(qty)} kg</strong>
      </span>
      <span class="x2-pool-calc-item${bad ? ' is-bad' : ''}" title="Ngọn + hao hụt (ƯỚC TÍNH) = KL phiếu chọn − KL xe. Không cân được chính xác vì còn hao hụt mất nước khi để ngoài trời.">
        <span class="x2-pool-calc-label">Ngọn + hao hụt <em>(ước tính)</em>:</span><strong>${fmtKg(ngon)} kg</strong>
      </span>`;
  }
  function onX2BoluongTicketToggle(materialId, checked) {
    x2DraftToggle(x2BocTicketsDraft, materialId, checked, x2BoluongExclude());
    renderX2BoluongTickets();
    renderX2BoluongCalc();
  }
  function onX2BoluongTicketKg(materialId, value) {
    const v = x2DraftSetKg(x2BocTicketsDraft, materialId, value, x2BoluongExclude());
    const box = document.getElementById('x2-blg-tickets');
    const inp = box && box.querySelector ? box.querySelector(`[data-x2-ticket-kg="${materialId}"]`) : null;
    if (inp) inp.value = String(v);
    renderX2BoluongCalc();
    renderX2TicketSummary('boluong');
  }

  // ─── NẠP / LƯU DỮ LIỆU BỐC LUỒNG ──────────────────────────────
  function loadXuong2Boluong() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BOLUONG);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BoluongRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BoluongRecords = []; }
    } else {
      state.xuong2BoluongRecords = [];
    }
  }

  function saveXuong2Boluong() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BOLUONG, JSON.stringify(state.xuong2BoluongRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BoluongRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ═══════════════════════════════════════════════════════════
  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT BỐC LUỒNG (link SỐNG tới lô NL) ──
  // Ưu tiên số liệu hiện tại của lô nguyên liệu; lô đã bị xóa → dùng số liệu
  // đã lưu (snapshot) khi ghi nhận.
  function boluongDisplay(r) {
    const mat = (state.materialRecords || []).find(m => m.id === r.materialId) || null;
    const alloc = x2TicketAllocOf(r);
    const poolMode = alloc.length > 0 || r.carts != null; // lượt kiểu MỚI (phiếu + xe)
    const inputWeight = poolMode
      ? (Number(r.inputWeight) || alloc.reduce((s, t) => s + t.kg, 0))
      : (mat ? materialInputWeightOf(mat) : (Number(r.inputWeight) || 0));
    const qty = Number(r.qty) || 0;
    const lotUsed = poolMode ? 0 : boluongUsedOf(r.materialId);
    const carts = Number(r.carts) || 0;
    const kgPerCart = Number(r.kgPerCart) > 0 ? Number(r.kgPerCart) : (carts > 0 ? qty / carts : 0);
    const ngonKg = poolMode
      ? (r.ngonKg != null ? Number(r.ngonKg) || 0 : Math.max(0, inputWeight - qty))
      : 0;
    // Người bốc + giờ bốc: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot
    const live = hrBoluongAssignmentsOf(r.date || '');
    // Giờ bốc: SỐNG từ Bảng bố trí (tách HC/TC theo cửa sổ ca); mất bố trí → snapshot
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r);
    // SỐ XE dùng cho CÔNG SUẤT/HIỆU SUẤT (xe/h): số xe THẬT, thiếu → số XE
    // TƯƠNG ĐƯƠNG ≈ KL luồng lên xe ÷ KL/xe (dữ liệu cũ chỉ ghi KL, chưa có Số xe).
    const xe = xeCartsOf(carts, qty, kgPerCart);
    return {
      date: r.date || '',
      materialType: poolMode ? (r.materialType || x2TypeLabelOf(alloc, 'cay')) : (mat ? (mat.type || '') : (r.materialType || '')),
      supplier: poolMode
        ? (r.supplierLabel || r.supplier || '')
        : (mat ? (mat.supplier || '') : (r.supplier || '')),
      supplierCode: poolMode ? (r.supplier ? supplierCodeOf(r.supplier) : '')
        : (mat ? supplierCodeOf(mat.supplier) : supplierCodeOf(r.supplier || '')),
      inputWeight,
      qty,
      poolMode,
      carts,
      kgPerCart,
      cartsEq: xe.carts,
      cartsEst: xe.est,
      ngonKg,
      tickets: alloc,
      lotUsed,
      lotRest: poolMode ? 0 : Math.max(0, inputWeight - lotUsed),
      workerRows,
      workHours,
      workHoursHC,
      workHoursTC
    };
  }

  // ─── TỒN LUỒNG CÂY CHỜ BỐC (thanh gọn TRÊN CÙNG thẻ) ──────────
  // SỔ NHÓM: tồn = Σ phần CÒN LẠI của các phiếu cân "Luồng cây" ở bãi Xưởng 2
  // (khớp cả dữ liệu cũ: lô cũ chưa bốc/bốc một phần vẫn tính đúng).
  function renderX2BoluongStockBar() {
    const bar = document.getElementById('x2-blg-stock-bar');
    if (!bar) return;
    const t = x2TicketTotals('cay', x2BoluongExclude());
    const unit = x2BoluongPoolUi() ? 'phiếu' : 'lô';
    if (!t.tickets) {
      bar.innerHTML = `<span class="x2-stock-title" title="Mọi phiếu cân Luồng cây ở bãi Xưởng 2 đã được bốc hết khối lượng"><i data-lucide="check-circle-2"></i> Tồn chờ bốc: <strong>Hết tồn</strong></span>`;
    } else {
      bar.innerHTML = `<span class="x2-stock-title" title="Tổng khối lượng CÒN LẠI của các phiếu cân Luồng cây chưa bốc hết (chi tiết từng phiếu ở ô chọn trong form)"><i data-lucide="boxes"></i> Tồn chờ bốc: <strong>${t.tickets} ${unit} · ${fmtKg(t.kg)} kg</strong></span>`;
    }
    initLucide();
  }

  // ─── FORM GHI NHẬN LƯỢT BỐC LUỒNG ─────────────────────────────
  // Đổ danh sách lô "Luồng cây..." CÒN khối lượng vào ô chọn — mỗi lô hiện
  // PHẦN CÒN LẠI. Lô bốc 1 phần vẫn nằm trong danh sách cho tới khi bốc hết;
  // đang SỬA 1 lượt → vẫn giữ lại đúng lô của lượt đó.
  function fillXuong2BoluongOptions() {
    const sel = document.getElementById('x2-blg-material');
    if (!sel) return;
    const editing = state.x2BoluongEditId
      ? (state.xuong2BoluongRecords || []).find(r => r.id === state.x2BoluongEditId)
      : null;
    const excl = editing ? editing.id : null;
    const mats = boluongMaterialInputs()
      .filter(m => boluongRemainingOf(m, excl) > 0 || (editing && m.id === editing.materialId));
    let html = mats.map(m => {
      const w = materialInputWeightOf(m);
      const rest = boluongRemainingOf(m, excl);
      return `<option value="${escapeHTML(m.id)}">${escapeHTML(m.type || 'Nguyên liệu')} · NCC ${escapeHTML(m.supplier || '—')} · ${formatDateDDMMYY(m.date)} · còn ${fmtKg(rest)} / ${fmtKg(w)} kg</option>`;
    }).join('');
    if (!html) html = `<option value="">— Hết lô "Luồng cây" chờ bốc (mọi lô đã bốc hết khối lượng) —</option>`;
    setX2SelectOptions(sel, html);   // giữ lô đang chọn khi thẻ được vẽ lại
    updateXuong2BoluongLinked();
  }

  // Ô chọn lô đổi / đang sửa: mặc định Ngày bốc theo ngày nhập nguyên liệu (ghi mới)
  function updateXuong2BoluongLinked() {
    // Giao diện MỚI (chọn phiếu + xe) KHÔNG tự lấy ngày của phiếu — ngày bốc
    // là ngày làm việc thật; chỉ đường "LÔ CŨ" mới giữ hành vi cũ.
    if (x2BoluongPoolUi() && !boluongLegacyEditing) return;
    const sel = document.getElementById('x2-blg-material');
    const mat = (state.materialRecords || []).find(r => r.id === (sel ? sel.value : '')) || null;
    if (!state.x2BoluongEditId && mat) {
      const d = document.getElementById('x2-blg-date');
      if (d && !d.value) d.value = mat.date || todayISO();
    }
  }

  // Form về trạng thái "ghi mới" (sau Lưu / nút Làm Mới Form)
  function resetXuong2BoluongForm() {
    state.x2BoluongEditId = null;
    boluongLegacyEditing = false;
    x2BocTicketsDraft = new Map();     // bỏ chọn phiếu
    closeX2TicketSheet('boluong');     // thu gọn sheet chọn phiếu khi về form ghi mới
    ['x2-blg-qty', 'x2-blg-carts'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const per = document.getElementById('x2-blg-kg-cart');
    if (per) per.value = String(X2_KG_PER_CART_DEFAULT);
    const d = document.getElementById('x2-blg-date');
    if (d) d.value = '';
    syncX2ShiftField('x2-blg-shift', 'Xưởng 2', '', isBocLuongPos);
    fillXuong2BoluongOptions();        // danh sách lô (chỉ dùng cho lượt kiểu cũ)
    syncX2BoluongMode();
    renderX2BoluongTickets();
    renderX2BoluongCalc();
    syncX2BoluongEditBanner();
  }

  function syncX2BoluongEditBanner() {
    const banner = document.getElementById('x2-blg-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-blg-edit-text');
    if (state.x2BoluongEditId) {
      const rec = (state.xuong2BoluongRecords || []).find(r => r.id === state.x2BoluongEditId);
      txt.textContent = rec
        ? `Đang sửa lượt bốc luồng ngày ${formatDateDDMMYY(rec.date)} — bấm "Lưu Lượt Bốc Luồng" hoặc "Làm Mới Form" để thoát.`
        : 'Đang sửa lượt bốc luồng.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // ─── LƯU FORM (THÊM / SỬA) ─────────────────────────────────────
  function handleXuong2BoluongSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;

    const dateEl = document.getElementById('x2-blg-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày bốc không được để trống!', 'error'); return; }

    // ══════════ ĐƯỜNG MỚI: CHỌN NHIỀU PHIẾU CÂN + SỐ XE (18/10/2026) ══════════
    if (x2BoluongPoolUi() && !boluongLegacyEditing) {
      const excl = x2BoluongExclude();
      const picks = [...x2BocTicketsDraft.entries()]
        .map(([materialId, kg]) => ({ materialId, kg: x2Round2(kg) }))
        .filter(t => t.materialId && t.kg > 0);
      if (!picks.length) { showToast('Hãy chọn ít nhất 1 phiếu cân "Luồng cây" ở danh sách bên trên!', 'error'); return; }
      // Chặn vượt phần còn lại của TỪNG phiếu (đang sửa → phần của lượt đó trả lại)
      for (const t of picks) {
        const m = (state.materialRecords || []).find(x => x.id === t.materialId) || null;
        const rest = x2TicketRemainingOf(m, excl);
        if (t.kg > rest + 1e-9) {
          showToast(`Phiếu "${(m && m.type) || ''}" chỉ còn ${fmtKg(rest)} kg nhưng đang lấy ${fmtKg(t.kg)} kg!`, 'error');
          return;
        }
      }
      const carts = Math.floor(Number((document.getElementById('x2-blg-carts') || {}).value) || 0);
      if (!(carts > 0)) { showToast('Số xe phải là số nguyên lớn hơn 0!', 'error'); return; }
      if (!x2Num6Ok(carts, 'Số xe')) return;
      const perRaw = Number((document.getElementById('x2-blg-kg-cart') || {}).value);
      const kgPerCart = Number.isFinite(perRaw) && perRaw > 0 ? perRaw : X2_KG_PER_CART_DEFAULT;
      if (!x2Num6Ok(kgPerCart, 'KL / xe')) return;
      const qty = x2Round2(carts * kgPerCart);              // KL luồng cây lên xe
      const ticketsKg = x2Round2(picks.reduce((s, t) => s + t.kg, 0));
      if (qty > ticketsKg + 1e-9) {
        showToast(`Số xe × KL/xe = ${fmtKg(qty)} kg đang VƯỢT khối lượng phiếu đã chọn (${fmtKg(ticketsKg)} kg) — chọn thêm phiếu hoặc giảm số xe!`, 'error');
        return;
      }
      const ngonKg = x2Round2(ticketsKg - qty);             // ngọn + hao hụt (ƯỚC TÍNH)
      const sup = x2SupplierLabelOf(picks);
      const firstMat = (state.materialRecords || []).find(x => x.id === picks[0].materialId) || null;
      const shiftIdx = x2ShiftValueOf('x2-blg-shift');
      const snap = hrBoluongSnapshot(dateVal, shiftIdx);
      const payload = {
        materialId: picks[0].materialId,
        materialType: x2TypeLabelOf(picks, 'cay'),
        supplier: sup.single,                 // chỉ ghi khi MỌI phiếu cùng 1 NCC
        supplierLabel: sup.label,             // nhãn hiển thị: "Nhà A + Nhà B"
        code: firstMat ? materialCodeOf(firstMat) : '',
        tickets: picks,                       // phần lấy từ TỪNG phiếu cân
        carts, kgPerCart,
        qty,                                  // KL luồng cây đã xếp lên xe
        inputWeight: ticketsKg,               // KL lấy từ bãi (theo phiếu)
        ngonKg, ngonEst: true,                // ngọn + hao hụt ƯỚC TÍNH
        date: dateVal,
        week: materialWeekLabel(dateVal),
        worker: snap.worker, workTime: snap.workTime,
        workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
        shiftIdx: shiftIdx == null ? undefined : shiftIdx
      };
      if (state.x2BoluongEditId) {
        const rec = (state.xuong2BoluongRecords || []).find(r => r.id === state.x2BoluongEditId);
        if (!rec) { showToast('Không tìm thấy lượt bốc luồng cần sửa!', 'error'); return; }
        Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
        saveXuong2Boluong();
        showToast('Đã cập nhật lượt bốc luồng!', 'success');
      } else {
        (state.xuong2BoluongRecords = state.xuong2BoluongRecords || []).push({
          id: 'x2blg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          ...payload,
          createdAt: new Date().toISOString()
        });
        saveXuong2Boluong();
        showToast(`Đã ghi lượt bốc luồng (${carts} xe · ${fmtKg(qty)} kg)!`, 'success');
      }
      resetXuong2BoluongForm();
      renderXuong2BoluongCard();
      return;
    }

    // ══════════ ĐƯỜNG CŨ: 1 LÔ "LUỒNG CÂY" + KL THỰC TẾ ══════════
    const sel = document.getElementById('x2-blg-material');
    const materialId = sel ? sel.value : '';
    const mat = (state.materialRecords || []).find(r => r.id === materialId) || null;
    if (!mat) { showToast('Hãy chọn lô nguyên liệu "Luồng cây..." làm Đầu vào!', 'error'); return; }
    if (!boluongIsLuongCay(mat.type)) { showToast('Đầu vào phải là lô nguyên liệu có chữ "Luồng cây"!', 'error'); return; }

    const qty = Number((document.getElementById('x2-blg-qty') || {}).value) || 0;
    if (!(qty > 0)) { showToast('Khối lượng thực tế phải là số lớn hơn 0 kg!', 'error'); return; }
    // CHẶN VƯỢT phần còn lại của lô (đang sửa thì phần của lượt đó được trả lại)
    const excl = state.x2BoluongEditId || null;
    const rest = boluongRemainingOf(mat, excl);
    if (qty > rest + 1e-9) {
      showToast(`Khối lượng thực tế ${fmtKg(qty)} kg vượt phần còn lại ${fmtKg(rest)} kg của lô!`, 'error');
      return;
    }

    // NGƯỜI BỐC + GIỜ BỐC: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí "bốc luồng" —
    // Xưởng 2, đúng ngày bốc) — không điền tay; lưu snapshot phòng khi bố trí bị xóa
    const shiftIdx = x2ShiftValueOf('x2-blg-shift');
    const snap = hrBoluongSnapshot(dateVal, shiftIdx);

    // TỰ ĐỘNG LINK: snapshot nhà cung cấp / mã số / KL đầu vào từ lần nhập NL
    const payload = {
      materialId,
      materialType: mat.type || '',
      supplier: mat.supplier || '',
      code: materialCodeOf(mat),
      inputWeight: materialInputWeightOf(mat),
      date: dateVal,
      week: materialWeekLabel(dateVal),
      qty,
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
      shiftIdx: shiftIdx == null ? undefined : shiftIdx
    };

    if (state.x2BoluongEditId) {
      const rec = (state.xuong2BoluongRecords || []).find(r => r.id === state.x2BoluongEditId);
      if (!rec) { showToast('Không tìm thấy lượt bốc luồng cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2Boluong();
      showToast('Đã cập nhật lượt bốc luồng!', 'success');
    } else {
      (state.xuong2BoluongRecords = state.xuong2BoluongRecords || []).push({
        id: 'x2blg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2Boluong();
      showToast('Đã ghi lượt bốc luồng!', 'success');
    }

    resetXuong2BoluongForm();
    renderXuong2BoluongCard();
  }

  // ─── SỬA / XÓA LƯỢT BỐC LUỒNG (bảng lịch sử) ──────────────────
  function editXuong2Boluong(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BoluongRecords || []).find(r => r.id === id);
    if (!rec) return;
    closeX2BoluongDayModal(); // sửa từ popup chi tiết → tự đóng popup, đổ dữ liệu vào form bên trái
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      const formEl = document.getElementById('x2-blg-form');
      if (formEl && typeof formEl.scrollIntoView === 'function') formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    state.x2BoluongEditId = id;
    const d = document.getElementById('x2-blg-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-blg-shift', 'Xưởng 2', rec.date || '', isBocLuongPos);
    const sh = document.getElementById('x2-blg-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);

    // Lượt kiểu MỚI (phiếu cân + xe): nạp lại đúng phiếu + số xe + KL/xe
    const alloc = x2TicketAllocOf(rec);
    if (alloc.length || rec.carts != null) {
      boluongLegacyEditing = false;
      closeX2TicketSheet('boluong');   // đang sửa → đóng sheet cũ trước khi nạp lại
      x2BocTicketsDraft = new Map(alloc.map(t => [t.materialId, t.kg]));
      const cartsEl = document.getElementById('x2-blg-carts');
      if (cartsEl) cartsEl.value = rec.carts != null ? String(rec.carts) : '';
      const perEl = document.getElementById('x2-blg-kg-cart');
      if (perEl) perEl.value = rec.kgPerCart != null ? String(rec.kgPerCart) : String(X2_KG_PER_CART_DEFAULT);
      fillXuong2BoluongOptions();
      syncX2BoluongMode();
      renderX2BoluongTickets();
      renderX2BoluongCalc();
      syncX2BoluongEditBanner();
      return;
    }

    // Lượt kiểu CŨ (theo lô): giữ nguyên hành vi cũ
    boluongLegacyEditing = true;
    x2BocTicketsDraft = new Map();
    fillXuong2BoluongOptions(); // giữ lại đúng lô của lượt đang sửa
    const sel = document.getElementById('x2-blg-material');
    if (sel) sel.value = rec.materialId || '';
    const qty = document.getElementById('x2-blg-qty');
    if (qty) qty.value = (rec.qty ?? '') === '' ? '' : String(rec.qty);
    syncX2BoluongMode();
    renderX2BoluongTickets();
    renderX2BoluongCalc();
    syncX2BoluongEditBanner();
  }

  function deleteXuong2Boluong(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BoluongRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = boluongDisplay(rec);
    if (!confirm(`Xóa lượt bốc luồng ngày ${formatDateDDMMYY(rec.date)} (${fmtKg(d.qty)} kg — lô ${d.materialType || '—'})?`)) return;
    trackDeleted('xuong2BoluongRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2BoluongRecords = (state.xuong2BoluongRecords || []).filter(r => r.id !== id);
    if (state.x2BoluongEditId === id) resetXuong2BoluongForm(); // đang sửa chính nó → về form ghi mới
    saveXuong2Boluong();
    renderXuong2BoluongCard();
    showToast('Đã xóa lượt bốc luồng!', 'success');
  }

  // ─── LỊCH SỬ BỐC LUỒNG: THÁNG ĐANG XEM + TÍNH TOÁN 1 NGÀY ────
  // Lịch tháng dùng helper chung js/xuong2/stage-calendar.js
  function boluongMonthOf(dateVal) { return x2CalMonthOf(dateVal); }
  function boluongCurrentMonth() { return x2CalCurrentMonth(); }
  function boluongDefaultMonth(list) { return x2CalDefaultMonth(list); }
  function boluongMonthLabel(ym) { return x2CalMonthLabel(ym); }
  function boluongShiftMonth(ym, delta) { return x2CalShiftMonth(ym, delta); }

  // Thông tin + bảng các lượt của 1 NGÀY (dùng chung cho lịch tháng + popup chi tiết)
  function boluongDayStats(date, recs) {
    const first = boluongDisplay(recs[0]); // thông tin CHUNG của ngày (người bốc/giờ)
    let totalQty = 0;
    let totalXe = 0;      // Σ SỐ XE (thật + tương đương) — nguồn tính công suất xe/h
    let totalXeEst = 0;   // phần xe phải quy đổi ≈ từ kg (để ghi trong tooltip)
    const rowsHtml = recs.map(r => {
      const d = boluongDisplay(r);
      totalQty += d.qty;
      totalXe += d.cartsEq;
      if (d.cartsEst) totalXeEst += d.cartsEq;
      return `
      <tr class="x2-day-row" data-x2-blg-row="${escapeHTML(r.id)}">
        <td><strong>${escapeHTML(d.materialType || '—')}</strong>${!d.poolMode && d.lotRest > 0 ? `<div class="x2-row-note">lô cũ · còn ${fmtKg(d.lotRest)} kg</div>` : ''}</td>
        <td>${escapeHTML(d.supplier || '—')}${d.supplierCode ? ` <span style="color:var(--text-muted);">(${escapeHTML(d.supplierCode)})</span>` : ''}</td>
        <td class="text-right"${d.cartsEst && d.cartsEq > 0 ? ' title="Số xe TƯƠNG ĐƯƠNG — quy đổi từ KL bốc được ÷ KL/xe mặc định (600 kg) vì lượt này chưa ghi Số xe"' : ''}>${d.cartsEq > 0 ? `<strong>${xeTextOf(d.cartsEq, d.cartsEst)}</strong>${d.poolMode ? `<em class="x2-row-note"> × ${fmtKg(d.kgPerCart)} kg</em>` : ''}` : '—'}</td>
        <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.qty)}</strong></td>
        <td class="text-right">${fmtKg(d.inputWeight)}</td>
        <td class="text-right">${d.poolMode ? `<strong style="color:#b45309;">${fmtKg(d.ngonKg)}</strong>` : '—'}</td>
        <td class="text-right x2-blg-day-actions">
          <button class="btn btn-icon btn-outline" title="Sửa" data-perm="x2" data-x2-blg-edit="${escapeHTML(r.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-perm="x2" data-x2-blg-delete="${escapeHTML(r.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
    }).join('');
    const hours = first.workHours || 0; // tổng giờ làm việc (HC + TC) từ Nhân Sự
    // Giờ SỰ CỐ CHO PHÉP (nhập trên đầu thẻ) được TRỪ khỏi giờ làm khi tính
    // CÔNG SUẤT → HIỆU SUẤT của ngày.
    const hoursEff = stageEffHours('boluong', date, hours);
    const incH = stageIncidentOf('boluong', date);
    // Sản lượng/Công suất hiển thị bằng KG; xe/h chỉ dùng quy đổi hiệu suất.
    const capKg = hoursEff > 0 ? (totalQty / hoursEff) : null;
    const cap = capKg;
    const rate = boluongRateOf(date);              // Định mức tháng (kg/h)
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null; // Hiệu suất (%)
    const xeNote = totalXeEst > 0
      ? ` · trong đó ≈ ${fmtKg(totalXeEst)} xe quy đổi từ kg (lượt chưa ghi Số xe)`
      : '';
    const effColor = eff == null ? '' : (eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309');
    const effClass = eff == null ? '' : (eff >= 100 ? 'is-high' : eff >= 70 ? 'is-mid' : 'is-low');
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${effColor};">${fmtRatio(eff)}%</strong>`;
    const effTip = eff == null
      ? 'Chưa đủ dữ liệu (chưa có số xe / thiếu giờ bốc / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức cho tháng này)'
      : `Hiệu suất = ${fmtKg(capKg)} kg/h (${fmtKg(totalQty)} kg ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ Định mức tháng ${Number(String(date).slice(5))} (${fmtKg(rate)} kg/h)`;
    const hcTxt = first.workHoursHC != null ? fmtRatio(first.workHoursHC) : '—';
    const tcTxt = first.workHoursTC != null ? fmtRatio(first.workHoursTC) : '—';
    const workers = first.workerRows.filter(x => x.name);
    const workerMain = workers.length
      ? `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`
      : '';
    const workerMore = workers.length > 1
      ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
      : '';
    return {
      date, recs, first, rowsHtml, totalQty, totalXe, totalXeEst,
      hours, hoursEff, incH, capKg, cap, rate, eff, effTxt, effTip,
      hcTxt, tcTxt, workers, workerMain, workerMore, xeNote, effClass
    };
  }

  // Đầu thẻ ngày: Ngày · Người bốc · Giờ bốc HC/TC · Công suất thực tế · Hiệu suất · Sự cố
  function boluongDayHeadHtml(st) {
    return `
      <div class="x2-day-head">
        <span class="x2-day-date"><i data-lucide="calendar-days"></i> ${formatDateDDMMYY(st.date)}</span>
        <span class="x2-day-cutters" title="Người bốc tự động từ Bảng bố trí Nhân Sự (vị trí Bốc Luồng — Xưởng 2)"><i data-lucide="users"></i> ${st.workerMain || '<em style="color:var(--text-muted);">chưa bố trí người bốc</em>'}${st.workerMore}</span>
        <span class="x2-day-hours" title="Giờ bốc = tổng giờ công vị trí Bốc Luồng trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Giờ bốc: <span class="x2-hours-hc">${st.hcTxt}h HC</span><span class="x2-hours-tc">${st.tcTxt}h TC</span></span>
        <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế = Tổng khối lượng (${fmtKg(st.totalQty)} kg${st.xeNote}) ÷ giờ làm việc hiệu dụng (${fmtRatio(st.hoursEff)} h${st.incH > 0 ? ` — đã TRỪ ${fmtGio(st.incH)}h sự cố cho phép` : ''})">Công suất thực tế: <strong>${st.cap != null ? `${fmtKg(st.cap)} kg/h` : '—'}</strong></span>
        <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(st.effTip)}">Hiệu suất: <strong>${st.effTxt}</strong></span>
        ${stageIncidentInputHtml('boluong', st.date)}
      </div>`;
  }

  // ─── POPUP CHI TIẾT NGÀY BỐC LUỒNG ────────────────────────────
  function boluongDayModalHtml(date, recs) {
    const st = boluongDayStats(date, recs);
    return `
      <div class="x2-day-card x2-blg-day-card">
        ${boluongDayHeadHtml(st)}
        ${x2ShiftBlockOf(date, isBocLuongPos, 'Bốc luồng', { qty: st.totalQty, unit: 'kg/h', rate: st.rate || null, incH: st.incH })}
        <div class="x2-blg-day-table-wrap">
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Loại nguyên liệu</th>
                <th>Nhà cung cấp</th>
                <th class="text-right">Số xe</th>
                <th class="text-right">KL luồng lên xe (kg)</th>
                <th class="text-right">KL lấy từ bãi (kg)</th>
                <th class="text-right" title="Ngọn + hao hụt = KL lấy từ bãi − KL xe. Đây là số ƯỚC TÍNH (không cân được chính xác vì còn hao hụt mất nước khi để ngoài trời).">Ngọn + hao hụt <em>(ước tính)</em></th>
                <th class="text-right x2-blg-day-actions">Thao tác</th>
              </tr>
            </thead>
            <tbody>${st.rowsHtml}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderX2BoluongDayModalBody(date) {
    const recs = (state.xuong2BoluongRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const parts = String(date).split('-');
    const titleEl = document.getElementById('x2-blg-day-title');
    if (titleEl) titleEl.textContent = `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`;
    const body = document.getElementById('x2-blg-day-body');
    if (body) body.innerHTML = boluongDayModalHtml(date, recs);
    return true;
  }

  function openX2BoluongDayModal(date) {
    if (!date) return false;
    const recs = (state.xuong2BoluongRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const modal = document.getElementById('modal-x2-blg-day');
    if (!modal) return false;
    // Lưu phần tử đang focus để trả lại khi đóng (ưu tiên ô ngày đã bấm)
    let ret = document.activeElement;
    if (!ret || ret === document.body) {
      ret = document.querySelector(`[data-x2-blg-day="${date}"]`) || null;
    }
    x2BoluongDayModalReturnFocus = ret;
    x2BoluongDayModalDate = date;
    const parts = String(date).split('-');
    return stageDayModalOpen({
      modalId: 'modal-x2-blg-day',
      titleId: 'x2-blg-day-title',
      bodyId: 'x2-blg-day-body',
      closeBtnId: 'btn-close-x2-blg-day',
      date,
      dayAttr: 'data-x2-blg-day',
      titleText: `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`,
      renderBody: renderX2BoluongDayModalBody,
      initIcons: initLucide,
      returnFocus: ret,
    });
  }

  function closeX2BoluongDayModal() {
    const ret = x2BoluongDayModalReturnFocus;
    stageDayModalClose({ modalId: 'modal-x2-blg-day', returnFocus: ret });
    x2BoluongDayModalDate = null;
    x2BoluongDayModalReturnFocus = null;
    return true;
  }

  // Ghi nhớ ô đang focus trong popup ngày (ô sự cố) để bảo toàn sau re-render
  function captureX2BoluongDayModalFocus() {
    return stageDayModalCaptureFocus('x2-blg-day-body');
  }
  function restoreX2BoluongDayModalFocus(info) {
    return stageDayModalRestoreFocus('x2-blg-day-body', info);
  }

  // Đồng bộ popup đang mở sau khi dữ liệu đổi (xóa lượt / sự cố / định mức);
  // ngày không còn lượt nào → tự đóng popup.
  function refreshX2BoluongDayModal() {
    const modal = document.getElementById('modal-x2-blg-day');
    if (!modal || !modal.classList.contains('show')) return;
    const date = x2BoluongDayModalDate;
    if (!date) return;
    stageDayModalRefresh({
      modalId: 'modal-x2-blg-day',
      bodyId: 'x2-blg-day-body',
      date,
      renderBody: renderX2BoluongDayModalBody,
      closeFn: closeX2BoluongDayModal,
      initIcons: initLucide,
    });
  }

  // Chuyển tháng đang xem của lịch sử bốc luồng (không đổi dữ liệu)
  function shiftX2BoluongMonth(delta) {
    const list = x2SortByDateDesc(state.xuong2BoluongRecords);
    const base = x2BoluongCalMonth || boluongDefaultMonth(list);
    x2BoluongCalMonth = boluongShiftMonth(base, delta);
    x2BoluongCalMonthTouched = true;
    renderXuong2BoluongTable();
    return x2BoluongCalMonth;
  }

  // ─── LỊCH THÁNG LỊCH SỬ BỐC LUỒNG ─────────────────────────────
  // Lưới 7 cột T2→CN; mỗi ngày có lượt là 1 nút mở popup chi tiết ngày.
  // Giữ tên renderXuong2BoluongTable để giảm churn (than-hoa-say.js gọi).
  function renderXuong2BoluongCalendar() {
    const list = x2SortByDateDesc(state.xuong2BoluongRecords);
    if (!x2BoluongCalMonthTouched || !x2BoluongCalMonth) {
      x2BoluongCalMonth = boluongDefaultMonth(list);
    }
    renderStageMonthCalendar({
      containerId: 'x2-blg-calendar',
      countId: 'x2-blg-table-count',
      labelId: 'x2-blg-month-label',
      month: x2BoluongCalMonth,
      records: list,
      dateOf: r => r.date,
      summaryOf: (dateStr, recs) => {
        const st = boluongDayStats(dateStr, recs);
        const sum = st.totalXe > 0
          ? `${fmtKg(st.totalXe)} xe · ${fmtKg(st.totalQty)} kg`
          : `${recs.length} lượt · ${fmtKg(st.totalQty)} kg`;
        return { sum, eff: st.eff };
      },
      emptyText: ({ month, year }) => `Tháng ${month}/${year} chưa có lượt bốc luồng nào.`,
      dayAttr: 'data-x2-blg-day',
      clsPrefix: 'x2-blg',
      initIcons: initLucide,
      afterRender: refreshX2BoluongDayModal,
    });
  }
  // Alias tên cũ (dùng trong barrel + than-hoa-say.js)
  function renderXuong2BoluongTable() {
    renderXuong2BoluongCalendar();
  }

  // RENDER TOÀN BỘ THẺ CHI TIẾT BỐC LUỒNG (gọi khi mở thẻ + sau khi lưu/xóa)
  function renderXuong2BoluongCard() {
    fillXuong2BoluongOptions();
    renderX2BoluongStockBar();
    renderX2BoluongRateBar(); // Định mức công suất theo tháng (cho cột Hiệu suất)
    renderXuong2BoluongTable(); // lịch tháng lịch sử
    syncX2BoluongMode();       // hiện đúng nhóm ô: phiếu+xe (mới) / lô cũ
    renderX2BoluongTickets(); // danh sách phiếu cân còn hàng
    renderX2BoluongCalc();     // dòng tự tính phiếu · xe · ngọn/hao hụt
    syncX2BoluongEditBanner(); // banner "Đang sửa" luôn đồng bộ trạng thái
    updateXuong2CardCounts();
  }


  // ═══════════════════════════════════════════════════════════
  // ─── ĐỊNH MỨC CÔNG SUẤT BỐC LUỒNG (SỐ XE/GIỜ) THEO TỪNG THÁNG ──
  // Người quản lý đặt riêng cho từng tháng — nguồn cho cột "Hiệu suất"
  // = Công suất thực tế ÷ Công suất định mức.
  function loadX2BoluongRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BOLUONG_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2BoluongRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2BoluongRates = {}; }
    } else {
      state.x2BoluongRates = {};
    }
  }

  function saveX2BoluongRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BOLUONG_RATE, JSON.stringify(state.x2BoluongRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // Định mức công suất bốc luồng của tháng chứa dateVal (SỐ XE/GIỜ) — null nếu chưa đặt
  // (số cũ khai theo kg/h được quy đổi ÷ KL/xe mặc định qua xeRateOf)
  function boluongRateOf(dateVal) {
    const key = String(dateVal || '').slice(0, 7);
    return xeRateOf((state.x2BoluongRates || {})[key]);
  }

  // Lưu định mức 1 tháng (từ popup "Định mức" trên form nhập)
  function handleX2BoluongRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-blg-rate-month');
    const valEl = document.getElementById('x2-blg-rate-value');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số XE/GIỜ lớn hơn 0!', 'error'); return; }
    (state.x2BoluongRates = state.x2BoluongRates || {})[month] = v;
    saveX2BoluongRates();
    renderX2BoluongRateBar();
    renderXuong2BoluongTable(); // cột Hiệu suất tự cập nhật
    showToast(`Đã lưu định mức bốc luồng ${fmtKg(v)} xe/giờ cho tháng ${month.slice(5)}!`, 'success');
  }

  // Ô chọn tháng trong popup ĐỊNH MỨC (các tháng có lượt bốc + tháng đã đặt
  // định mức + tháng hiện tại) + dãy chip tháng ĐÃ ĐẶT (bấm chip để nạp lại)
  function renderX2BoluongRateBar() {
    const selEl = document.getElementById('x2-blg-rate-month');
    const valInput = document.getElementById('x2-blg-rate-value');
    if (!selEl) return;
    const months = new Set([
      ...(state.xuong2BoluongRecords || []).map(r => String(r.date || '').slice(0, 7)),
      ...Object.keys(state.x2BoluongRates || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list
      .map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : list[0] || '';
    if (valInput) {
      const v = boluongRateOf(selEl.value);
      valInput.value = v != null ? v : '';
    }
    const chips = document.getElementById('x2-blg-rate-chips');
    if (chips) {
      const keys = Object.keys(state.x2BoluongRates || {})
        .filter(k => xeRateOf(state.x2BoluongRates[k]) != null)
        .sort((a, b) => b.localeCompare(a));
      chips.innerHTML = keys.map(k => `<button type="button" class="x2-rate-chip" data-x2-boluong-rate="${escapeHTML(k)}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">T${Number(k.slice(5))} = ${fmtKg(xeRateOf(state.x2BoluongRates[k]))} kg/h</button>`).join('');
    }
    initLucide();
  }

  // ═════════════════════════════════════════════════════════════
  // VỊ TRÍ: BỔ ỐNG — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // Nguồn "lô ống" = các lượt CẮT CHỌN đã ghi (xuong2CutRecords): mỗi lượt cắt
  // cho ra 1 LÔ ỐNG (KL ống luồng). Mỗi lô ống chỉ bổ 1 lần — lô đã bổ tự ẩn
  // khỏi ô chọn (giống cách Cắt Chọn ẩn lô nguyên liệu đã cắt).
  //   • Nhập: Lô ống chọn · Ngày bổ · KL ống loại
  //   • KL ỐNG BỔ tự tính = KL ống đầu vào (của lô cắt) − KL ống loại
  //   • NGƯỜI BỔ + THỜI GIAN BỔ tự động từ Bảng bố trí Nhân Sự (vị trí chứa
  //     "bổ ống" — Xưởng 2, đúng ngày; giờ tách HC/TC theo cửa sổ ca)
  //   • ĐỊNH MỨC CÔNG SUẤT BỔ ỐNG theo THÁNG (kg/h) → Hiệu suất
  //     = Công suất thực tế ÷ Định mức
  // Dữ liệu: state.xuong2BoOngRecords (localStorage + file + mây, có tombstone).

  // Danh sách lượt cắt/chọn (mới nhất lên đầu — dùng chung cho bảng + ô chọn)

export {
  boluongMaterialInputs,
  boluongUsedOf,
  boluongRemainingOf,
  boluongPendingInputs,
  x2BocTicketsDraft,
  renderX2BoluongTickets,
  renderX2BoluongCalc,
  onX2BoluongTicketToggle,
  onX2BoluongTicketKg,
  loadXuong2Boluong,
  boluongDisplay,
  renderX2BoluongStockBar,
  fillXuong2BoluongOptions,
  updateXuong2BoluongLinked,
  resetXuong2BoluongForm,
  syncX2BoluongEditBanner,
  handleXuong2BoluongSubmit,
  editXuong2Boluong,
  deleteXuong2Boluong,
  renderXuong2BoluongCalendar,
  renderXuong2BoluongTable,
  shiftX2BoluongMonth,
  openX2BoluongDayModal,
  closeX2BoluongDayModal,
  renderXuong2BoluongCard,
  loadX2BoluongRates,
  boluongRateOf,
  handleX2BoluongRateSave,
  renderX2BoluongRateBar,
};