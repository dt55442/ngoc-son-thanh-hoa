// js/xuong2/cut-chon.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_CUTS, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { X2_KG_PER_CART_DEFAULT, materialInputWeightOf, x2CartsAvailable, x2OngDatRawOf, x2OngDatUsedOf, x2SupplierLabelOf, x2TicketAllocOf, x2TicketRemainingOf, x2TypeLabelOf } from '../x2-pool.js';
import { storageModule, todayISO, xuong2MaterialInputs, materialCodeOf, fmtKg, fmtRatio, setX2SelectOptions, cutMaterialIds, supplierCodeOf, isCutSelectPos, hrCutAssignmentsOf, cutTimeStr, xeCartsOf, xeTextOf, cutChonRateOf, renderX2RateBar, sumCutHoursSplit, snapshotCutHours, syncX2ShiftField, x2ShiftValueOf, x2ShiftBlockOf, hrCutSnapshot, x2CutPoolUi, x2Round2, x2Num6Ok, x2SortByDateDesc } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { renderX2TicketPicker, x2DraftTotalKg, x2DraftToggle, x2DraftSetKg, renderX2TicketSummary, closeX2TicketSheet } from './ticket-sheet.js';
import { renderX2StockBar } from './bo-ong.js';
import { x2CalDefaultMonth, x2CalShiftMonth, x2CalEffClass, renderStageMonthCalendar, stageDayModalOpen, stageDayModalClose, stageDayModalRefresh } from './stage-calendar.js';

  function loadXuong2Cuts() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_CUTS);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2CutRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2CutRecords = []; }
    } else {
      state.xuong2CutRecords = [];
    }
  }

  function saveXuong2Cuts() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_CUTS, JSON.stringify(state.xuong2CutRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    // Ghi lịch sử sửa đổi (tóm tắt ai đã thêm/sửa/xóa lượt cắt/chọn nào)
    logDataChange(['xuong2CutRecords']);
    // Ghi file bamboo_data.json NGAY LẶP TỨC (như saveMaterialRecords)
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT CẮT/CHỌN (link SỐNG tới nguyên liệu) ──
  // Ưu tiên giá trị hiện tại của bản ghi nguyên liệu (tự động link); bản ghi
  // nguyên liệu đã bị xóa → dùng số liệu đã lưu (snapshot) khi ghi nhận.
  function cutDisplay(r) {
    const mat = (state.materialRecords || []).find(m => m.id === r.materialId) || null;
    const isNew = !!r.inputKind;   // lượt kiểu MỚI (xe luồng cây / luồng ống)
    const inputWeight = isNew
      ? (Number(r.inputWeight) || 0)
      : (mat ? materialInputWeightOf(mat) : (Number(r.inputWeight) || 0));
    const klOngLuong = Number(r.klOngLuong) || 0;
    const klOngLoi    = Number(r.klOngLoi)    || 0;
    const klMatLuong  = Number(r.klMatLuong)  || 0;
    const klCuiDot   = Number(r.klCuiDot)   || 0;
    const klCayLoai  = Number(r.klCayLoai)  || 0;
    // Người cắt + giờ cắt: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot
    const liveCut = hrCutAssignmentsOf(r.date || '');
    const cutterRows = liveCut.length
      ? liveCut.map(a => ({ name: a.name, time: cutTimeStr(a) }))
      : String(r.cutter || '').split(',').map(s => s.trim()).filter(Boolean)
          .map((name, i) => ({ name, time: String(r.cutTime || '').split(',').map(s => s.trim())[i] || '' }));
    // Giờ cắt: SỐNG từ Bảng bố trí (tách HC/TC theo cửa sổ ca); mất bố trí →
    // snapshot (cutHoursHC/TC của bản mới; cutHours tổng của bản cũ — chưa tách)
    let cutHours = 0, cutHoursHC = null, cutHoursTC = null;
    if (liveCut.length) {
      const sp = sumCutHoursSplit(liveCut, r.date || '');
      cutHours = sp.hc + sp.tc;
      cutHoursHC = sp.hc; cutHoursTC = sp.tc;
    } else if (Number.isFinite(Number(r.cutHoursHC)) || Number.isFinite(Number(r.cutHoursTC))) {
      cutHoursHC = Number(r.cutHoursHC) || 0;
      cutHoursTC = Number(r.cutHoursTC) || 0;
      cutHours = cutHoursHC + cutHoursTC;
      if (!cutHours && Number(r.cutHours) > 0) cutHours = Number(r.cutHours);
    } else if (Number(r.cutHours) > 0) {
      cutHours = Number(r.cutHours); // bản cũ chỉ có tổng (chưa tách HC/TC)
    } else {
      cutHours = snapshotCutHours(r.cutTime);
    }
    // SỐ XE dùng cho CÔNG SUẤT/HIỆU SUẤT (xe/h): số xe THẬT, thiếu (lô cũ /
    // luồng ống) → số XE TƯƠNG ĐƯƠNG ≈ KL đầu vào ÷ KL/xe (mặc định 600 kg).
    const xe = xeCartsOf(r.carts, inputWeight, r.kgPerCart);
    return {
      date: r.date || '',
      inputKind: isNew ? r.inputKind : 'legacy',
      inputKindLabel: cutInputKindLabel(r),
      cutKg: isNew && r.inputKind === 'ong' ? 0 : inputWeight,
      chonKg: isNew && r.inputKind === 'ong' ? inputWeight : 0,
      carts: Number(r.carts) || 0,
      kgPerCart: Number(r.kgPerCart) || 0,
      cartsEq: xe.carts,
      cartsEst: xe.est,
      materialType: isNew ? (r.materialType || '') : (mat ? (mat.type || '') : (r.materialType || '')),
      supplier: isNew
        ? (r.supplierLabel || r.supplier || '')
        : (mat ? (mat.supplier || '') : (r.supplier || '')),
      // Mã NCC: từ Bảng Thông Tin Nhà Cung (khớp mềm tên NCC; mất gốc → theo snapshot)
      supplierCode: isNew ? (r.supplier ? supplierCodeOf(r.supplier) : '')
        : (mat ? supplierCodeOf(mat.supplier) : supplierCodeOf(r.supplier || '')),
      // Người cắt (từng người kèm giờ) + SỐ GIỜ CẮT ngày (tách HC/TC theo ca)
      cutterRows,
      cutHours,
      cutHoursHC,
      cutHoursTC,
      inputWeight,
      klOngLuong,
      klOngLoi,
      klMatLuong,
      klCuiDot,
      klCayLoai,
      // Hao hụt/khác: kiểu mới = vào − đạt − lỗi − mắt; kiểu cũ = ngọn/ống loại
      klNgonOngLoai: isNew
        ? (inputWeight - klOngLuong - klOngLoi - klMatLuong)
        : (inputWeight - klOngLuong - klCuiDot - klCayLoai),
      rejectRoute: r.rejectRoute || '',
      returnedKg: Number(r.returnedKg) || 0,
      // Tỷ lệ quy đổi = KL ống luồng : KL đầu vào (%)
      ratio: inputWeight > 0 ? (klOngLuong / inputWeight) * 100 : null,
      note: r.note || ''
    };
  }

  // ─── THẺ LAUNCHER: ĐẾM TRÊN THẺ ──────────────────────────────
  let x2CutInputKind = 'cart';
  let x2CutCalMonth = null;         // 'YYYY-MM' — tháng đang xem của lịch sử
  let x2CutCalMonthTouched = false; // người dùng đã tự chuyển tháng
  let x2CutDayModalDate = null;     // 'YYYY-MM-DD' — ngày đang mở popup

  function x2CutKindOf() {
    return x2CutInputKind === 'ong' || x2CutInputKind === 'legacy' ? x2CutInputKind : 'cart';
  }
  function x2CutExclude() {
    return state.x2CutEditId ? { domain: 'cut', id: state.x2CutEditId } : null;
  }
  // Loại đầu vào của 1 bản ghi (bản cũ không có inputKind → 'legacy')
  function cutInputKindOf(rec) {
    if (rec && (rec.inputKind === 'cart' || rec.inputKind === 'ong')) return rec.inputKind;
    return 'legacy';
  }
  function cutInputKindLabel(rec) {
    const k = cutInputKindOf(rec);
    if (k === 'cart') return 'Xe luồng cây';
    if (k === 'ong') return 'Luồng ống';
    return 'Lô cũ';
  }

  // Đồng bộ khối nhập theo loại đầu vào
  function syncX2CutMode() {
    if (!x2CutPoolUi()) return;   // trang/test cũ: giữ nguyên form theo lô
    const kind = x2CutKindOf();
    const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? '' : 'none'; };
    show('x2-cut-cart-group', kind === 'cart');
    show('x2-cut-kind-switch', kind !== 'legacy');
    show('x2-cut-ong-group', kind === 'ong');
    show('x2-cut-legacy-group', kind === 'legacy');
    show('x2-cut-ongloi-group', kind !== 'legacy');
    show('x2-cut-matluong-group', kind === 'cart');
    show('x2-cut-reject-route-group', kind === 'ong');
    const bc = document.getElementById('x2-cut-kind-cart');
    const bo = document.getElementById('x2-cut-kind-ong');
    if (bc) bc.classList.toggle('is-on', kind === 'cart');
    if (bo) bo.classList.toggle('is-on', kind === 'ong');
    renderX2CutTickets();
    renderX2CutCalc();
  }
  function setX2CutInputKind(kind) {
    // Đang SỬA một lượt KIỂU CŨ → không cho đổi loại (tránh ghi đè mất dữ liệu lô cũ)
    const editing = state.x2CutEditId
      ? (state.xuong2CutRecords || []).find(r => r.id === state.x2CutEditId)
      : null;
    if (editing && cutInputKindOf(editing) === 'legacy') {
      showToast('Đang sửa một lượt cắt KIỂU CŨ — bấm "Làm Mới Form" trước khi đổi loại đầu vào!', 'error');
      return;
    }
    x2CutInputKind = kind === 'ong' ? 'ong' : 'cart';
    closeX2TicketSheet('cut');   // đổi loại đầu vào → đóng sheet cũ
    syncX2CutMode();
  }
  function renderX2CutTickets() {
    if (!x2CutPoolUi() || x2CutKindOf() !== 'ong') return;
    renderX2TicketPicker('x2-cut-tickets', 'ong', x2CutTicketsDraft, x2CutExclude());
    renderX2TicketSummary('cut');
  }
  // Dòng tự tính của Cắt Chọn: KL vào · Ống đạt · Ống lỗi · Mắt luồng · Hao hụt
  function x2CutOngDatValue(inputKg, loi) {
    const el = document.getElementById('x2-cut-ongluong');
    const raw = el && el.value != null ? String(el.value).trim() : '';
    if (raw !== '') {
      const provided = Number(raw);
      if (Number.isFinite(provided)) return { value: provided, auto: false };
    }
    return { value: Math.max(0, x2Round2(inputKg - loi)), auto: true };
  }
  function renderX2CutCalc() {
    const box = document.getElementById('x2-cut-calc');
    if (!box) return;
    const kind = x2CutKindOf();
    if (kind === 'legacy') { box.innerHTML = ''; return; }
    const val = id => Number((document.getElementById(id) || {}).value) || 0;
    let inputKg = 0, sourceTxt = '';
    if (kind === 'cart') {
      const carts = val('x2-cut-carts');
      const per = val('x2-cut-kg-cart');
      inputKg = x2Round2(carts * per);
      sourceTxt = `${fmtKg(carts)} xe × ${fmtKg(per)} kg`;
    } else {
      inputKg = x2Round2(x2DraftTotalKg(x2CutTicketsDraft));
      sourceTxt = `${x2CutTicketsDraft.size} phiếu · ${fmtKg(inputKg)} kg`;
    }
    const loi = val('x2-cut-ongloi');
    const mat = kind === 'cart' ? val('x2-cut-matluong') : 0;
    const datResult = kind === 'ong'
      ? x2CutOngDatValue(inputKg, loi)
      : { value: val('x2-cut-ongluong'), auto: false };
    let dat = datResult.value;
    const datAuto = datResult.auto;
    const other = x2Round2(inputKg - dat - loi - mat);
    box.innerHTML = `
      <span class="x2-pool-calc-item" title="Khối lượng đầu vào của lượt cắt">
        <span class="x2-pool-calc-label">KL đầu vào:</span><strong>${fmtKg(inputKg)} kg</strong><em class="x2-pool-calc-sub">(${sourceTxt})</em>
      </span>
      <span class="x2-pool-calc-item" title="KL ống đạt — đi tiếp sang công đoạn Bổ Ống">
        <span class="x2-pool-calc-label">Ống đạt:</span><strong>${fmtKg(dat)} kg</strong>${datAuto ? '<em class="x2-pool-calc-sub">(tự tính = vào − ống lỗi)</em>' : ''}
      </span>
      <span class="x2-pool-calc-item" title="Ống lỗi — hướng xử lý chọn ở ô bên (trả NCC hoặc băm)">
        <span class="x2-pool-calc-label">Ống lỗi:</span><strong>${fmtKg(loi)} kg</strong>
      </span>
      ${kind === 'cart' ? `<span class="x2-pool-calc-item" title="Mắt luồng — đưa đi băm tận dụng"><span class="x2-pool-calc-label">Mắt luồng:</span><strong>${fmtKg(mat)} kg</strong></span>` : ''}
      <span class="x2-pool-calc-item${other < 0 ? ' is-bad' : ''}" title="Hao hụt / khác = KL vào − ống đạt − ống lỗi − mắt luồng (âm = nhập vượt)">
        <span class="x2-pool-calc-label">Hao hụt / khác:</span><strong>${fmtKg(other)} kg</strong>
      </span>`;
  }
  function onX2CutTicketToggle(materialId, checked) {
    x2DraftToggle(x2CutTicketsDraft, materialId, checked, x2CutExclude());
    renderX2CutTickets();
    renderX2CutCalc();
  }
  function onX2CutTicketKg(materialId, value) {
    const v = x2DraftSetKg(x2CutTicketsDraft, materialId, value, x2CutExclude());
    const box = document.getElementById('x2-cut-tickets');
    const inp = box && box.querySelector ? box.querySelector(`[data-x2-ticket-kg="${materialId}"]`) : null;
    if (inp) inp.value = String(v);
    renderX2CutCalc();
    renderX2TicketSummary('cut');
  }

  // ─── FORM GHI NHẬN LƯỢT CẮT/CHỌN ─────────────────────────────
  // Đổ danh sách nguyên liệu đầu vào của Xưởng 2 vào ô chọn.
  // CHỈ hiện các lô CHƯA cắt/chọn (lô đã cắt tự ẩn); đang SỬA 1 lượt cắt
  // → vẫn giữ lại đúng lô của lượt đó để chỉnh số liệu.
  function fillXuong2CutMaterialOptions() {
    // Giao diện MỚI không dùng ô chọn lô (trừ khi đang SỬA một lượt kiểu cũ)
    if (x2CutPoolUi() && x2CutKindOf() !== 'legacy') return;
    const sel = document.getElementById('x2-cut-material');
    if (!sel) return;
    const cutIds = cutMaterialIds();
    const editing = state.x2CutEditId ? (state.xuong2CutRecords || []).find(r => r.id === state.x2CutEditId) : null;
    const mats = xuong2MaterialInputs().filter(r => !cutIds.has(r.id) || (editing && r.id === editing.materialId));
    let html = mats.map(r => {
      const w = materialInputWeightOf(r);
      return `<option value="${escapeHTML(r.id)}">${escapeHTML(r.type || 'Nguyên liệu')} · NCC ${escapeHTML(r.supplier || '—')} · ${formatDateDDMMYY(r.date)} · ${fmtKg(w)} kg</option>`;
    }).join('');
    if (!html) html = `<option value="">— Hết lô chờ cắt (mọi lô Xưởng 2 đã được cắt/chọn) —</option>`;
    setX2SelectOptions(sel, html);   // giữ lô đang chọn khi thẻ được vẽ lại
    updateXuong2CutLinked();
  }

  // Ô chọn lô đổi / đang sửa: mặc định Ngày cắt theo ngày nhập nguyên liệu (ghi mới).
  // (Đã gỡ khối "thông tin lặp lại" và dòng tự tính dưới form — bảng lịch sử
  //  + bảng công suất là nơi hiển thị các số liệu này.)
  function updateXuong2CutLinked() {
    if (x2CutPoolUi() && x2CutKindOf() !== 'legacy') return;  // giao diện mới: không auto ngày
    const sel = document.getElementById('x2-cut-material');
    const mat = (state.materialRecords || []).find(r => r.id === (sel ? sel.value : '')) || null;
    if (!state.x2CutEditId && mat) {
      const d = document.getElementById('x2-cut-date');
      if (d && !d.value) d.value = mat.date || todayISO();
    }
  }

    // KL ngọn/ống loại TỰ TÍNH = KL đầu vào − KL ống luồng − KL củi đốt − KL cây loại
    // (đã gỡ dòng hiển thị tự tính dưới form — chỉ còn dùng trong handleXuong2CutSubmit)

  // Form về trạng thái "ghi mới" (sau Lưu / nút Làm Mới Form)
  function resetXuong2CutForm() {
    state.x2CutEditId = null;
    x2CutInputKind = 'cart';
    x2CutTicketsDraft = new Map();
    closeX2TicketSheet('cut');   // thu gọn sheet chọn phiếu khi về form ghi mới
    ['x2-cut-ongluong', 'x2-cut-cuidot', 'x2-cut-cayloai', 'x2-cut-note',
     'x2-cut-carts', 'x2-cut-ongloi', 'x2-cut-matluong'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const per = document.getElementById('x2-cut-kg-cart');
    if (per) per.value = String(X2_KG_PER_CART_DEFAULT);
    const d = document.getElementById('x2-cut-date');
    if (d) d.value = '';
    syncX2ShiftField('x2-cut-shift', 'Xưởng 2', '', isCutSelectPos);
    fillXuong2CutMaterialOptions(); // gồm cả updateXuong2CutLinked (chế độ lô cũ)
    syncX2CutMode();
    renderX2CutCalc();
    syncX2CutEditBanner();
  }

  // ─── LƯU LƯỢT CẮT/CHỌN KIỂU MỚI (2 loại đầu vào) ────────────
  // Trả true khi đã lưu; false khi bị chặn (đã hiện toast lỗi).
  function saveX2CutPool(dateVal, note, val) {
    const kind = x2CutKindOf();
    const shiftIdx = x2ShiftValueOf('x2-cut-shift');
    const snap = hrCutSnapshot(dateVal, shiftIdx);
    let payload = null;

    if (kind === 'cart') {
      const carts = Math.floor(Number((document.getElementById('x2-cut-carts') || {}).value) || 0);
      if (!(carts > 0)) { showToast('Số xe phải là số nguyên lớn hơn 0!', 'error'); return false; }
      if (!x2Num6Ok(carts, 'Số xe')) return false;
      const perRaw = Number((document.getElementById('x2-cut-kg-cart') || {}).value);
      const kgPerCart = Number.isFinite(perRaw) && perRaw > 0 ? perRaw : X2_KG_PER_CART_DEFAULT;
      if (!x2Num6Ok(kgPerCart, 'KL / xe')) return false;
      const inputWeight = x2Round2(carts * kgPerCart);
      // Chặn vượt số XE đã bốc & CHƯA cắt (đang sửa → xe của lượt đó trả lại)
      const availCarts = x2CartsAvailable(x2CutExclude());
      if (carts > availCarts + 1e-9) {
        showToast(`Chỉ còn ${fmtKg(availCarts)} xe đã bốc nhưng CHƯA cắt (đang nhập ${carts} xe) — ghi lượt Bốc Luồng trước!`, 'error');
        return false;
      }
      const klOngLuong = val('x2-cut-ongluong');
      const klOngLoi = val('x2-cut-ongloi');
      const klMatLuong = val('x2-cut-matluong');
      if (klOngLuong < 0 || klOngLoi < 0 || klMatLuong < 0) { showToast('Các khối lượng phải là số không âm!', 'error'); return false; }
      if (!x2Num6Ok(klOngLuong, 'KL ống đạt') || !x2Num6Ok(klOngLoi, 'KL ống lỗi') || !x2Num6Ok(klMatLuong, 'KL mắt luồng')) return false;
      const out = x2Round2(klOngLuong + klOngLoi + klMatLuong);
      if (out <= 0) { showToast('Nhập ít nhất 1 khối lượng đầu ra (ống đạt / ống lỗi / mắt luồng)!', 'error'); return false; }
      if (out > inputWeight + 1e-6) { showToast(`Tổng đầu ra ${fmtKg(out)} kg vượt KL đầu vào ${fmtKg(inputWeight)} kg!`, 'error'); return false; }
      payload = {
        inputKind: 'cart',
        carts, kgPerCart,
        tickets: [],
        materialId: '', materialType: 'Xe luồng cây',
        supplier: '', supplierLabel: 'Nhiều nguồn (xe bốc)', code: '',
        inputWeight,
        klOngLuong, klOngLoi, klMatLuong,
        klCuiDot: 0, klCayLoai: 0,
        klNgonOngLoai: x2Round2(inputWeight - out),
        rejectRoute: 'bam',        // xe luồng cây: ống lỗi + mắt luồng đi băm
        date: dateVal, week: materialWeekLabel(dateVal),
        cutter: snap.cutter, cutTime: snap.cutTime,
        cutHours: snap.cutHours, cutHoursHC: snap.cutHoursHC, cutHoursTC: snap.cutHoursTC,
        shiftIdx: shiftIdx == null ? undefined : shiftIdx,
        note
      };
    } else {
      const excl = x2CutExclude();
      const picks = [...x2CutTicketsDraft.entries()]
        .map(([materialId, kg]) => ({ materialId, kg: x2Round2(kg) }))
        .filter(t => t.materialId && t.kg > 0);
      if (!picks.length) { showToast('Hãy chọn ít nhất 1 phiếu cân "Luồng ống" ở danh sách bên trên!', 'error'); return false; }
      for (const t of picks) {
        const m = (state.materialRecords || []).find(x => x.id === t.materialId) || null;
        const rest = x2TicketRemainingOf(m, excl);
        if (t.kg > rest + 1e-9) {
          showToast(`Phiếu "${(m && m.type) || ''}" chỉ còn ${fmtKg(rest)} kg nhưng đang lấy ${fmtKg(t.kg)} kg!`, 'error');
          return false;
        }
      }
      const inputWeight = x2Round2(picks.reduce((s, t) => s + t.kg, 0));
      const klOngLoi = val('x2-cut-ongloi');
      if (klOngLoi < 0) { showToast('KL ống lỗi phải là số không âm!', 'error'); return false; }
      const datResult = x2CutOngDatValue(inputWeight, klOngLoi);
      let klOngLuong = datResult.value;
      // Luồng ống: ô trống tự tính đạt = vào − lỗi; nhập rõ 0 thì giữ 0.
      if (klOngLuong < 0) { showToast('KL ống đạt phải là số không âm!', 'error'); return false; }
      if (klOngLuong + klOngLoi > inputWeight + 1e-6) {
        showToast(`Ống đạt + ống lỗi (${fmtKg(klOngLuong + klOngLoi)} kg) vượt KL đầu vào ${fmtKg(inputWeight)} kg!`, 'error');
        return false;
      }
      if (klOngLuong + klOngLoi <= 0) { showToast('Nhập ống đạt hoặc ống lỗi!', 'error'); return false; }
      const route = ((document.getElementById('x2-cut-reject-route') || {}).value === 'bam') ? 'bam' : 'tra_ncc';
      const sup = x2SupplierLabelOf(picks);
      const firstMat = (state.materialRecords || []).find(x => x.id === picks[0].materialId) || null;
      payload = {
        inputKind: 'ong',
        carts: 0, kgPerCart: 0,
        tickets: picks,
        materialId: picks[0].materialId,
        materialType: x2TypeLabelOf(picks, 'ong'),
        supplier: sup.single, supplierLabel: sup.label,
        code: firstMat ? materialCodeOf(firstMat) : '',
        inputWeight,
        klOngLuong, klOngLoi, klMatLuong: 0,
        klCuiDot: 0, klCayLoai: 0,
        klNgonOngLoai: x2Round2(inputWeight - klOngLuong - klOngLoi),
        rejectRoute: route,
        returnedKg: route === 'tra_ncc' ? klOngLoi : 0,  // trả NCC → giảm KL mua (phục vụ thống kê tiền NL sau)
        date: dateVal, week: materialWeekLabel(dateVal),
        cutter: snap.cutter, cutTime: snap.cutTime,
        cutHours: snap.cutHours, cutHoursHC: snap.cutHoursHC, cutHoursTC: snap.cutHoursTC,
        note
      };
    }

    if (state.x2CutEditId) {
      const rec = (state.xuong2CutRecords || []).find(r => r.id === state.x2CutEditId);
      if (!rec) { showToast('Không tìm thấy lượt cắt/chọn cần sửa!', 'error'); return false; }
      // SỔ ÂM: giảm klOngLuong sau khi đã có lượt bổ lấy số → bắt xác nhận (quy tắc 98)
      if (!confirmCutOngDatAm(rec, payload.klOngLuong)) return false;
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2Cuts();
      showToast('Đã cập nhật lượt cắt/chọn!', 'success');
    } else {
      (state.xuong2CutRecords = state.xuong2CutRecords || []).push({
        id: 'x2cut-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2Cuts();
      showToast('Đã ghi lượt cắt/chọn!', 'success');
    }
    return true;
  }

  // ─── LƯU FORM (THÊM / SỬA) ───────────────────────────────────
  function handleXuong2CutSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;

    const dateEl = document.getElementById('x2-cut-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày cắt/chọn không được để trống!', 'error'); return; }

    const val = id => Number((document.getElementById(id) || {}).value) || 0;
    const note = (((document.getElementById('x2-cut-note') || {}).value) || '').trim();

    // ══════════ ĐƯỜNG MỚI: 2 LOẠI ĐẦU VÀO (18/10/2026) ══════════
    if (x2CutPoolUi() && x2CutKindOf() !== 'legacy') {
      if (saveX2CutPool(dateVal, note, val)) {
        resetXuong2CutForm();
        renderXuong2CutCard();
      }
      return;
    }

    // ══════════ ĐƯỜNG CŨ: 1 LÔ NGUYÊN LIỆU (giữ tương thích dữ liệu) ══════════
    const sel = document.getElementById('x2-cut-material');
    const materialId = sel ? sel.value : '';
    const mat = (state.materialRecords || []).find(r => r.id === materialId) || null;
    if (!mat) { showToast('Hãy chọn lần nhập nguyên liệu đầu vào của Xưởng 2!', 'error'); return; }

    const klOngLuong = val('x2-cut-ongluong');
    const klCuiDot   = val('x2-cut-cuidot');
    const klCayLoai  = val('x2-cut-cayloai');
    if (klOngLuong < 0 || klCuiDot < 0 || klCayLoai < 0) {
      showToast('Các khối lượng phải là số không âm!', 'error'); return;
    }
    const inputWeight = materialInputWeightOf(mat);
    const klNgonOngLoai = inputWeight - klOngLuong - klCuiDot - klCayLoai;
    if (klNgonOngLoai < 0) {
      showToast('KL ống luồng + củi đốt + cây loại đã vượt KL đầu vào — kiểm tra lại!', 'error');
      return;
    }
    // NGƯỜI CẮT + THỜI GIAN CẮT: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí "cắt" —
    // Xưởng 2, đúng ngày cắt) — không điền tay; lưu snapshot phòng khi bố trí bị xóa
    const shiftIdx = x2ShiftValueOf('x2-cut-shift');
    const snap = hrCutSnapshot(dateVal, shiftIdx);

    // TỰ ĐỘNG LINK: snapshot nhà cung cấp / mã số / KL đầu vào từ lần nhập NL
    const payload = {
      materialId,
      materialType: mat.type || '',
      supplier: mat.supplier || '',
      code: materialCodeOf(mat),
      inputWeight,
      date: dateVal,
      week: materialWeekLabel(dateVal),
      klOngLuong, klCuiDot, klCayLoai, klNgonOngLoai,
      cutter: snap.cutter, cutTime: snap.cutTime,
      cutHours: snap.cutHours, cutHoursHC: snap.cutHoursHC, cutHoursTC: snap.cutHoursTC,
      shiftIdx: shiftIdx == null ? undefined : shiftIdx,
      note
    };

    if (state.x2CutEditId) {
      const rec = (state.xuong2CutRecords || []).find(r => r.id === state.x2CutEditId);
      if (!rec) { showToast('Không tìm thấy lượt cắt/chọn cần sửa!', 'error'); return; }
      // SỔ ÂM: giảm klOngLuong sau khi đã có lượt bổ lấy số → bắt xác nhận (quy tắc 98)
      if (!confirmCutOngDatAm(rec, payload.klOngLuong)) return;
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2Cuts();
      showToast('Đã cập nhật lượt cắt/chọn!', 'success');
    } else {
      (state.xuong2CutRecords = state.xuong2CutRecords || []).push({
        id: 'x2cut-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2Cuts();
      showToast('Đã ghi lượt cắt/chọn!', 'success');
    }

    resetXuong2CutForm();
    renderXuong2CutCard();
  }

  // ─── SỬA / XÓA LƯỢT CẮT/CHỌN (bảng lịch sử) ──────────────────
  function editXuong2Cut(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2CutRecords || []).find(r => r.id === id);
    if (!rec) return;
    closeX2CutDayModal(); // sửa từ popup chi tiết → tự đóng popup, đổ dữ liệu vào form bên trái
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      const formEl = document.getElementById('x2-cut-form');
      if (formEl && typeof formEl.scrollIntoView === 'function') formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    state.x2CutEditId = id;
    x2CutTicketsDraft = new Map(x2TicketAllocOf(rec).map(t => [t.materialId, t.kg]));

    const kind = cutInputKindOf(rec);
    if (kind !== 'legacy') {
      x2CutInputKind = kind;
      closeX2TicketSheet('cut');   // đang sửa → đóng sheet cũ trước khi nạp lại
      const d = document.getElementById('x2-cut-date');
      if (d) d.value = rec.date || '';
      syncX2ShiftField('x2-cut-shift', 'Xưởng 2', rec.date || '', isCutSelectPos);
      const sh = document.getElementById('x2-cut-shift');
      if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
      const cartsEl = document.getElementById('x2-cut-carts');
      if (cartsEl) cartsEl.value = rec.carts != null ? String(rec.carts) : '';
      const perEl = document.getElementById('x2-cut-kg-cart');
      if (perEl) perEl.value = rec.kgPerCart != null ? String(rec.kgPerCart) : String(X2_KG_PER_CART_DEFAULT);
      const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = (v ?? '') === '' ? '' : String(v); };
      setVal('x2-cut-ongluong', rec.klOngLuong);
      setVal('x2-cut-ongloi', rec.klOngLoi);
      setVal('x2-cut-matluong', rec.klMatLuong);
      setVal('x2-cut-note', rec.note || '');
      const routeEl = document.getElementById('x2-cut-reject-route');
      if (routeEl) routeEl.value = rec.rejectRoute === 'bam' ? 'bam' : 'tra_ncc';
      fillXuong2CutMaterialOptions();
      syncX2CutMode();
      syncX2CutEditBanner();
      return;
    }

    // Lượt kiểu CŨ (lô): giữ nguyên hành vi
    x2CutInputKind = 'legacy';
    fillXuong2CutMaterialOptions(); // có fallback nếu bản ghi NL gốc đã xóa
    const sel = document.getElementById('x2-cut-material');
    if (sel) sel.value = rec.materialId || '';
    updateXuong2CutLinked();
    const d = document.getElementById('x2-cut-date');
    if (d) d.value = rec.date || '';
    syncX2ShiftField('x2-cut-shift', 'Xưởng 2', rec.date || '', isCutSelectPos);
    const sh = document.getElementById('x2-cut-shift');
    if (sh) sh.value = rec.shiftIdx == null ? '0' : String(rec.shiftIdx);
    const ong = document.getElementById('x2-cut-ongluong');
    if (ong) ong.value = (rec.klOngLuong ?? '') === '' ? '' : String(rec.klOngLuong);
    const cui = document.getElementById('x2-cut-cuidot');
    if (cui) cui.value = (rec.klCuiDot ?? '') === '' ? '' : String(rec.klCuiDot);
    const cay = document.getElementById('x2-cut-cayloai');
    if (cay) cay.value = (rec.klCayLoai ?? '') === '' ? '' : String(rec.klCayLoai);
    const note = document.getElementById('x2-cut-note');
    if (note) note.value = rec.note || '';
    syncX2CutMode();
    syncX2CutEditBanner();
  }

  // ─── CẢNH BÁO SỔ ÂM KHI XÓA/GIẢM LƯỢT CẮT (13/11/2026) ────────
  // Nguyên tắc "sổ cộng dồn": tồn Bổ Ống = Σ ống đạt cắt − Σ ống đem bổ,
  // luôn phải ≥ 0. Xóa hoặc GIẢM klOngLuong của lượt cắt SAU KHI đã có lượt
  // bổ lấy số ⇒ sổ ống đạt chờ bổ ÂM (mất tính chính xác). Cổng confirm()
  // bắt người dùng xác nhận rõ ràng trước khi phá nguyên tắc (quy tắc 98).
  function confirmCutOngDatAm(rec, newKlOngLuong) {
    if (!rec) return true;
    const oldKl = Number(rec.klOngLuong) || 0;
    const newKl = (newKlOngLuong == null) ? 0 : (Number(newKlOngLuong) || 0);
    if (newKl >= oldKl) return true;                    // tăng/giữ nguyên — không ảnh hưởng sổ
    const rawAfter = x2OngDatRawOf() - oldKl + newKl;   // dư sổ SAU khi đổi
    if (rawAfter >= 0) return true;                     // sổ vẫn không âm — cho qua
    const linked = (state.xuong2BoOngRecords || []).filter(r => r && r.cutId === rec.id).length;
    const hanhDong = (newKlOngLuong == null) ? 'xóa lượt này' : `giảm còn ${fmtKg(newKl)} kg`;
    return confirm(
      `⚠ Lượt cắt ngày ${formatDateDDMMYY(rec.date)} đang giữ ${fmtKg(oldKl)} kg ống đạt` +
      (linked ? ` và có ${linked} lượt Bổ Ống link trực tiếp` : '') +
      `.\n${hanhDong.charAt(0).toUpperCase() + hanhDong.slice(1)} làm TỔNG ống ĐEM BỔ (${fmtKg(x2OngDatUsedOf())} kg) VƯỢT tổng ống đạt — ` +
      `SỔ ỐNG ĐẠT CHỜ BỔ SẼ ÂM ${fmtKg(-rawAfter)} kg (thẻ Bổ Ống hiện cảnh báo đỏ).\n\n` +
      `Nguyên tắc: khối lượng tồn công đoạn sau phải ≥ 0 so với công đoạn trước. ` +
      `Hãy kiểm tra lại Lịch Sử Bổ Ống (có thể có lượt cắt bị xóa trước đó hoặc lượt bổ nhập sai).\n\nTiếp tục dù sổ sẽ âm?`
    );
  }

  function deleteXuong2Cut(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2CutRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = cutDisplay(rec);
    // Cảnh báo nếu lô ống của lượt cắt này đã được bổ → lượt bổ ống sẽ mất nguồn
    // (vẫn giữ số liệu snapshot, nhưng nên biết trước khi xóa)
    const linked = (state.xuong2BoOngRecords || []).filter(r => r.cutId === id).length;
    const warn = linked ? `\nLưu ý: có ${linked} lượt BỔ ỐNG đang link lô ống này (số liệu bổ ống vẫn giữ, nhưng mất link nguồn).` : '';
    // SỔ ÂM: xóa làm tổng ống đạt giảm — nếu đã có lượt bổ lấy số thì sổ ống
    // đạt chờ bổ sẽ âm → cổng confirm riêng nêu rõ mức lệch (quy tắc 98).
    const okAm = confirmCutOngDatAm(rec, null);
    if (!okAm) return;
    if (!confirm(`Xóa lượt cắt/chọn ngày ${formatDateDDMMYY(rec.date)} (NCC ${d.supplier || '—'})?${warn}`)) return;
    trackDeleted('xuong2CutRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2CutRecords = (state.xuong2CutRecords || []).filter(r => r.id !== id);
    if (state.x2CutEditId === id) resetXuong2CutForm(); // đang sửa chính nó → về form ghi mới
    saveXuong2Cuts();
    renderXuong2CutCard();
    showToast('Đã xóa lượt cắt/chọn!', 'success');
  }

  function syncX2CutEditBanner() {
    const banner = document.getElementById('x2-cut-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-cut-edit-text');
    if (state.x2CutEditId) {
      const rec = (state.xuong2CutRecords || []).find(r => r.id === state.x2CutEditId);
      txt.textContent = rec
        ? `Đang sửa lượt cắt/chọn ngày ${formatDateDDMMYY(rec.date)} — bấm "Lưu Lượt Cắt/Chọn" hoặc "Làm Mới Form" để thoát.`
        : 'Đang sửa lượt cắt/chọn.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // ─── RENDER THẺ CẮT/CHỌN (layout 2 cột + lịch tháng lịch sử) ──
  function renderXuong2CutCard() {
    fillXuong2CutMaterialOptions();
    syncX2CutMode();       // hiện đúng khối nhập (xe luồng cây / luồng ống / lô cũ)
    renderX2StockBar();
    renderX2RateBar(); // Định mức công suất theo tháng (cho cột Hiệu suất)
    renderXuong2CutCalendar(); // lịch tháng lịch sử theo ngày
    syncX2CutEditBanner(); // banner "Đang sửa" luôn đồng bộ trạng thái
    updateXuong2CardCounts();
  }

  // ─── LỊCH SỬ CẮT/CHỌN: TÍNH TOÁN 1 NGÀY (dùng chung cho lịch + popup) ──
  // DÒNG NHÓM NGÀY: Ngày | Người cắt | Giờ cắt HC | TC | Công suất thực tế |
  // Hiệu suất (= Công suất thực tế ÷ Định mức của tháng).
  // Sau đó các DÒNG LÔ trong ngày: Loại NL | NCC | KL đầu vào | KL ống đạt |
  // KL củi đốt | KL cây loại | KL ngọn/ống loại | Tỷ lệ QĐ | Giá ống tương đương |
  // Thao tác. Nguồn giờ cắt: Bảng bố trí Nhân Sự (dữ liệu SỐNG); mất bố trí → snapshot.
  function cutDayStats(date, recs) {
    const list = recs || [];
    const first = cutDisplay(list[0]); // thông tin CHUNG của ngày (người cắt/giờ)
    let totalIn = 0;
    let totalCutKg = 0;
    let totalChonKg = 0;
    let totalXe = 0;      // Σ SỐ XE (thật + tương đương) — nguồn tính công suất xe/h
    let totalXeEst = 0;   // phần xe phải quy đổi ≈ từ kg (để ghi trong tooltip)
    const rowsHtml = list.map(r => {
      const d = cutDisplay(r);
      totalIn += d.inputWeight;
      totalCutKg += d.cutKg || 0;
      totalChonKg += d.chonKg || 0;
      totalXe += d.cartsEq;
      if (d.cartsEst) totalXeEst += d.cartsEq;
      const ratioTxt = d.ratio == null ? '—' : `${fmtRatio(d.ratio)}%`;
      const kindSub = d.inputKind === 'cart'
        ? `Xe luồng cây · ${fmtKg(d.carts)} xe × ${fmtKg(d.kgPerCart)} kg`
        : d.inputKind === 'ong'
          ? `Luồng ống · ${x2TicketAllocOf(r).length} phiếu${d.rejectRoute === 'tra_ncc' ? ' · ống lỗi TRẢ NCC' : d.rejectRoute === 'bam' ? ' · ống lỗi BĂM' : ''}`
          : 'Lô cũ (theo lô nguyên liệu)';
      return `
      <tr class="x2-day-row" data-x2-cut-row="${escapeHTML(r.id)}">
        <td><strong>${escapeHTML(d.materialType || '—')}</strong><div class="x2-row-note">${escapeHTML(kindSub)}</div></td>
        <td>${escapeHTML(d.supplier || '—')}${d.note ? `<div class="x2-row-note">${escapeHTML(d.note)}</div>` : ''}</td>
        <td class="text-right"${d.cartsEst && d.cartsEq > 0 ? ' title="Số xe TƯƠNG ĐƯƠNG — quy đổi từ KL đầu vào ÷ KL/xe mặc định (600 kg) vì lượt này chưa ghi Số Xe. Số xe thật chỉ có ở lượt nhập theo xe luồng cây."' : ''}><strong>${xeTextOf(d.cartsEq, d.cartsEst)}</strong></td>
        <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.cutKg || 0)}</strong></td>
        <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.chonKg || 0)}</strong></td>
        <td class="text-right">${fmtKg(d.klOngLuong)}</td>
        <td class="text-right">${d.inputKind === 'legacy' ? '—' : fmtKg(d.klOngLoi)}</td>
        <td class="text-right">${d.inputKind === 'legacy' ? '—' : fmtKg(d.klMatLuong)}</td>
        <td class="text-right">${d.inputKind === 'legacy' ? fmtKg(d.klCuiDot + d.klCayLoai) : '—'}</td>
        <td class="text-right"><strong style="color:#b45309;">${fmtKg(d.klNgonOngLoai)}</strong></td>
        <td class="text-right"><strong style="color:#0f766e;" title="Tỷ lệ quy đổi = KL ống đạt : KL đầu vào">${ratioTxt}</strong></td>
        <td class="text-right"><span style="color:var(--text-muted);" title="Giá ống tương đương — bổ sung sau">—</span></td>
        <td class="text-right x2-stage-day-actions x2-cut-day-actions">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-cut-edit="${escapeHTML(r.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-cut-delete="${escapeHTML(r.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
    }).join('');
    const hours = first.cutHours || 0; // tổng giờ làm việc (HC + TC) từ Nhân Sự
    // Giờ SỰ CỐ CHO PHÉP (nhập trên đầu thẻ) được TRỪ khỏi giờ làm khi tính
    // CÔNG SUẤT → HIỆU SUẤT của ngày.
    const hoursEff = stageEffHours('cut', date, hours);
    const incH = stageIncidentOf('cut', date);
    // Hiệu suất gộp = (kg Cắt/DM Cắt + kg Chọn/DM Chọn) / giờ làm thực tế chung ×100%.
    const rates = cutChonRateOf(date);
    const cutHoursNeeded = totalCutKg > 0 && rates.cut > 0 ? totalCutKg / rates.cut : 0;
    const chonHoursNeeded = totalChonKg > 0 && rates.chon > 0 ? totalChonKg / rates.chon : 0;
    const convertedHours = cutHoursNeeded + chonHoursNeeded;
    const eff = hoursEff > 0 && convertedHours > 0 ? (convertedHours / hoursEff) * 100 : null;
    const xeNote = totalXeEst > 0
      ? ` · trong đó ≈ ${fmtKg(totalXeEst)} xe quy đổi từ kg (lượt chưa ghi Số Xe)`
      : '';
    const effClass = x2CalEffClass(eff);
    const effTxt = eff == null
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
    const effTip = eff == null
      ? 'Chưa đủ dữ liệu (thiếu giờ làm thực tế, giờ sự cố ≥ giờ làm, hoặc chưa đặt đủ 2 định mức kg/h cho tháng)'
      : `Hiệu suất = (Luồng cây Cắt ${fmtKg(totalCutKg)} kg ÷ ${fmtKg(rates.cut)} kg/h + Luồng ống Chọn ${fmtKg(totalChonKg)} kg ÷ ${fmtKg(rates.chon)} kg/h) ÷ ${fmtRatio(hoursEff)} giờ thực tế${incH > 0 ? ` (đã trừ ${fmtGio(incH)}h sự cố)` : ''} × 100%`;
    const hcTxt = first.cutHoursHC != null ? fmtRatio(first.cutHoursHC) : '—';
    const tcTxt = first.cutHoursTC != null ? fmtRatio(first.cutHoursTC) : '—';
    const cutters = first.cutterRows.filter(x => x.name);
    const cuttersMain = cutters.length
      ? `${escapeHTML(cutters[0].name)}${cutters[0].time ? ` (${escapeHTML(cutters[0].time)})` : ''}`
      : '';
    const cuttersMore = cutters.length > 1
      ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(cutters.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${cutters.length - 1} người khác</em>`
      : '';
    return {
      date, recs: list, first, rowsHtml, totalIn, totalCutKg, totalChonKg, totalXe, totalXeEst,
      hours, hoursEff, incH, rates, cutHoursNeeded, chonHoursNeeded, convertedHours,
      eff, effClass, effTxt, effTip, hcTxt, tcTxt, cutters, cuttersMain, cuttersMore, xeNote
    };
  }

  // Đầu thẻ ngày: Ngày · Người cắt · Giờ cắt HC/TC · Giờ quy đổi · Hiệu suất · Sự cố
  function cutDayHeadHtml(st) {
    return `
      <div class="x2-day-head">
        <span class="x2-day-date"><i data-lucide="calendar-days"></i> ${formatDateDDMMYY(st.date)}</span>
        <span class="x2-day-cutters" title="Người cắt/chọn tự động từ Bảng bố trí Nhân Sự (vị trí Cắt — Xưởng 2)"><i data-lucide="users"></i> ${st.cuttersMain || '<em style="color:var(--text-muted);">chưa bố trí người cắt</em>'}${st.cuttersMore}</span>
        <span class="x2-day-hours" title="Số giờ cắt = tổng giờ công vị trí Cắt trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Giờ cắt: <span class="x2-hours-hc">${st.hcTxt}h HC</span><span class="x2-hours-tc">${st.tcTxt}h TC</span></span>
        <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Giờ quy đổi Cắt: ${fmtRatio(st.cutHoursNeeded)}h · Chọn: ${fmtRatio(st.chonHoursNeeded)}h · tổng ${fmtRatio(st.convertedHours)}h">Giờ quy đổi: <strong>Cắt ${fmtRatio(st.cutHoursNeeded)}h · Chọn ${fmtRatio(st.chonHoursNeeded)}h</strong></span>
        <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(st.effTip)}">Hiệu suất: <strong>${st.effTxt}</strong></span>
        ${stageIncidentInputHtml('cut', st.date)}
      </div>`;
  }

  // ─── POPUP CHI TIẾT NGÀY CẮT/CHỌN ─────────────────────────────
  function cutDayModalHtml(date, recs) {
    const st = cutDayStats(date, recs);
    return `
      <div class="x2-day-card x2-stage-day-card x2-cut-day-card">
        ${cutDayHeadHtml(st)}
        ${x2ShiftBlockOf(date, isCutSelectPos, 'Cắt chọn', { incH: st.incH })}
        <div class="x2-stage-day-table-wrap x2-cut-day-table-wrap">
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Loại nguyên liệu</th>
                <th>Nhà cung cấp</th>
                <th class="text-right">Số xe</th>
                <th class="text-right">Cắt</th>
                <th class="text-right">Chọn</th>
                <th class="text-right">KL ống đạt</th>
                <th class="text-right">KL ống lỗi</th>
                <th class="text-right">KL mắt luồng</th>
                <th class="text-right">Củi / cây loại <em>(lô cũ)</em></th>
                <th class="text-right">Hao hụt / ngọn/ống loại</th>
                <th class="text-right">Tỷ lệ QĐ</th>
                <th class="text-right">Giá ống tương đương</th>
                <th class="text-right x2-stage-day-actions x2-cut-day-actions">Thao tác</th>
              </tr>
            </thead>
            <tbody>${st.rowsHtml}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderX2CutDayModalBody(date) {
    const recs = (state.xuong2CutRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const parts = String(date).split('-');
    const titleEl = document.getElementById('x2-cut-day-title');
    if (titleEl) titleEl.textContent = `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`;
    const body = document.getElementById('x2-cut-day-body');
    if (body) body.innerHTML = cutDayModalHtml(date, recs);
    return true;
  }

  function openX2CutDayModal(date) {
    if (!date) return false;
    const recs = (state.xuong2CutRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const modal = document.getElementById('modal-x2-cut-day');
    if (!modal) return false;
    x2CutDayModalDate = date;
    const parts = String(date).split('-');
    return stageDayModalOpen({
      modalId: 'modal-x2-cut-day',
      titleId: 'x2-cut-day-title',
      bodyId: 'x2-cut-day-body',
      closeBtnId: 'btn-close-x2-cut-day',
      date,
      dayAttr: 'data-x2-cut-day',
      titleText: `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`,
      renderBody: renderX2CutDayModalBody,
      initIcons: initLucide,
    });
  }

  function closeX2CutDayModal() {
    stageDayModalClose({ modalId: 'modal-x2-cut-day' });
    x2CutDayModalDate = null;
    return true;
  }

  // Đồng bộ popup đang mở sau khi dữ liệu đổi; ngày không còn lượt → tự đóng
  function refreshX2CutDayModal() {
    const modal = document.getElementById('modal-x2-cut-day');
    if (!modal || !modal.classList.contains('show')) return;
    const date = x2CutDayModalDate;
    if (!date) return;
    stageDayModalRefresh({
      modalId: 'modal-x2-cut-day',
      bodyId: 'x2-cut-day-body',
      date,
      renderBody: renderX2CutDayModalBody,
      closeFn: closeX2CutDayModal,
      initIcons: initLucide,
    });
  }

  // Chuyển tháng đang xem của lịch sử cắt/chọn (không đổi dữ liệu)
  function shiftX2CutMonth(delta) {
    const list = x2SortByDateDesc(state.xuong2CutRecords);
    const base = x2CutCalMonth || x2CalDefaultMonth(list);
    x2CutCalMonth = x2CalShiftMonth(base, delta);
    x2CutCalMonthTouched = true;
    renderXuong2CutTable();
    return x2CutCalMonth;
  }

  // ─── LỊCH THÁNG LỊCH SỬ CẮT/CHỌN ─────────────────────────────
  // Lưới 7 cột T2→CN; mỗi ngày có lượt là 1 nút mở popup chi tiết ngày.
  function renderXuong2CutCalendar() {
    const list = x2SortByDateDesc(state.xuong2CutRecords);
    if (!x2CutCalMonthTouched || !x2CutCalMonth) {
      x2CutCalMonth = x2CalDefaultMonth(list);
    }
    renderStageMonthCalendar({
      containerId: 'x2-cut-calendar',
      countId: 'x2-cut-table-count',
      labelId: 'x2-cut-month-label',
      month: x2CutCalMonth,
      records: list,
      dateOf: r => r.date,
      summaryOf: (date, recs) => {
        const st = cutDayStats(date, recs);
        const sum = st.totalXe > 0
          ? `${fmtKg(st.totalXe)} xe · ${fmtKg(st.totalIn)} kg`
          : `${recs.length} lượt · ${fmtKg(st.totalIn)} kg`;
        return { sum, eff: st.eff };
      },
      emptyText: ({ month, year }) => `Tháng ${month}/${year} chưa có lượt cắt/chọn nào.`,
      dayAttr: 'data-x2-cut-day',
      clsPrefix: 'x2-cut',
      initIcons: initLucide,
      afterRender: refreshX2CutDayModal,
    });
  }
  // Alias tên cũ (dùng trong barrel + các module khác)
  function renderXuong2CutTable() {
    renderXuong2CutCalendar();
  }

  // Thu gọn / mở rộng khung lịch sử (giữ API cũ)
  function toggleX2CutTable() {
    const wrap = document.getElementById('x2-cut-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }

  // ═════════════════════════════════════════════════════════════
  // VỊ TRÍ: BỐC LUỒNG — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═════════════════════════════════════════════════════════════
  // Nguồn ĐẦU VÀO = lô nguyên liệu "Luồng cây..." ở tab Nguyên Liệu
  // (state.materialRecords — khớp MỀM chữ "luồng cây" trong Loại NL).
  //   • Mỗi lượt = 1 lô + KHỐI LƯỢNG THỰC TẾ bốc được (kg);
  //   • Tồn lô = KL đầu vào − Σ khối lượng ĐÃ BỐC → bốc HẾT thì lô TỰ ẨN
  //     khỏi ô chọn (đang sửa lượt cũ vẫn thấy đúng lô của lượt đó);
  //   • NGƯỜI BỐC + GIỜ BỐC tự động từ Bảng bố trí Nhân Sự (vị trí chứa
  //     "bốc luồng" — Xưởng 2, đúng ngày; giờ tách HC/TC theo cửa sổ ca);
  //   • ĐỊNH MỨC CÔNG SUẤT BỐC LUỒNG theo THÁNG (SỐ XE/GIỜ) → Hiệu suất
  //     = Công suất thực tế ÷ Định mức.
  // Dữ liệu: state.xuong2BoluongRecords (localStorage + file + mây, tombstone).

  // Loại NL có chứa "Luồng cây" (bỏ dấu, không phân biệt hoa/thường)
  let x2CutTicketsDraft = new Map();   // Cắt Chọn (luồng ống): materialId → kg

export {
  loadXuong2Cuts,
  saveXuong2Cuts,
  cutDisplay,
  cutInputKindOf,
  cutInputKindLabel,
  setX2CutInputKind,
  renderX2CutTickets,
  x2CutOngDatValue,
  renderX2CutCalc,
  onX2CutTicketToggle,
  onX2CutTicketKg,
  fillXuong2CutMaterialOptions,
  updateXuong2CutLinked,
  resetXuong2CutForm,
  handleXuong2CutSubmit,
  editXuong2Cut,
  confirmCutOngDatAm,
  deleteXuong2Cut,
  renderXuong2CutCard,
  renderXuong2CutCalendar,
  renderXuong2CutTable,
  shiftX2CutMonth,
  openX2CutDayModal,
  closeX2CutDayModal,
  toggleX2CutTable,
  x2CutTicketsDraft,
};