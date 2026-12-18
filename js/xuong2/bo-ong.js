// js/xuong2/bo-ong.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_BO_ONG, STORAGE_KEY_X2_BO_ONG_RATE, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { materialInputWeightOf, x2OngDatAvailable, x2OngDatRawOf, x2OngDatSourceCount, x2PoolSnapshot } from '../x2-pool.js';
import { storageModule, todayISO, fmtKg, fmtRatio, setX2SelectOptions, xuong2PendingInputs, isBoOngPos, posTimeStr, sumPosHoursSplit, snapshotCutHours, syncX2ShiftField, x2ShiftValueOf, x2ShiftEmptyToast, x2ShiftChipHtml, x2ShiftCmpChipHtml, x2DayShiftGroups, x2ShiftBlockOf, posAssignmentsOf, hrBoOngSnapshot, x2CutPoolUi, x2BoOngPoolUi, x2Round2, x2Num6Ok, x2LiveWorkerInfo, x2DayWorkersMainMore } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { cutDisplay } from './cut-chon.js';
import { updateXuong2CardCounts } from './launcher.js';
import { x2CalDefaultMonth, x2CalShiftMonth, renderStageMonthCalendar, stageDayModalOpen, stageDayModalClose, stageDayModalRefresh } from './stage-calendar.js';

  function sortedCutRecords() {
    return [...(state.xuong2CutRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }
  function cutRecordOf(id) {
    return (state.xuong2CutRecords || []).find(r => r.id === id) || null;
  }
  // KL ống luồng (kg) của 1 lượt cắt/chọn = "KL ống đạt" của công đoạn Cắt Chọn
  function cutOngWeight(rec) {
    return Number(rec && rec.klOngLuong) || 0;
  }
  // SỐ LƯỢNG ỐNG (kg) ĐÃ đem bổ của 1 lô cắt = tổng "KL ống đầu vào" của MỌI
  // lượt bổ ống link lô đó. excludeId = bỏ qua 1 lượt (dùng khi SỬA: phần của
  // chính lượt đang sửa được TRẢ LẠI để người dùng nhập lại).
  function boOngUsedOf(cutId, excludeId) {
    if (!cutId) return 0;
    return (state.xuong2BoOngRecords || [])
      .filter(r => r.cutId === cutId && r.id !== excludeId)
      .reduce((s, r) => s + boOngInputOf(r), 0);
  }
  // KL ống đầu vào (đem bổ) của 1 lượt bổ ống (bản cũ thiếu trường → suy ra)
  function boOngInputOf(r) {
    const v = Number(r && r.inputOng);
    if (Number.isFinite(v)) return v;
    return (Number(r && r.klOngBo) || 0) + (Number(r && r.klOngLoai) || 0);
  }
  // PHẦN ỐNG CÒN LẠI của 1 lô cắt (kg) = KL ống luồng của lô − đã đem bổ
  function boOngRemainingOf(cut, excludeId) {
    if (!cut) return 0;
    return Math.max(0, cutOngWeight(cut) - boOngUsedOf(cut.id, excludeId));
  }
  // TỒN ỐNG CHỜ BỔ = các lô ống CÒN phần CHƯA bổ (KL ống > 0). Bổ 1 PHẦN thì lô
  // vẫn nằm trong ô chọn (kèm số kg còn lại) cho tới khi bổ hết.
  function xuong2PendingOngs() {
    return sortedCutRecords().filter(c => boOngRemainingOf(c) > 0);
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT BỔ ỐNG (kg/giờ) THEO TỪNG THÁNG ──────
  // Người quản lý đặt riêng cho từng tháng (VD tháng 9 = 2500 kg/giờ, tháng 10 =
  // 2700 kg/giờ) — nguồn cho cột "Hiệu suất" của thẻ ngày Bổ Ống.
  function loadX2BoOngRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BO_ONG_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2BoOngRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2BoOngRates = {}; }
    } else {
      state.x2BoOngRates = {};
    }
  }

  function saveX2BoOngRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BO_ONG_RATE, JSON.stringify(state.x2BoOngRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // Định mức công suất bổ ống của tháng chứa dateVal (kg/giờ) — null nếu chưa đặt
  function boOngRateOf(dateVal) {
    const key = String(dateVal || '').slice(0, 7);
    const v = Number((state.x2BoOngRates || {})[key]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  // Lưu định mức 1 tháng (từ thanh định mức trên bảng Bổ Ống)
  function handleX2BoOngRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-ong-rate-month');
    const valEl = document.getElementById('x2-ong-rate-value');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số kg/giờ lớn hơn 0!', 'error'); return; }
    (state.x2BoOngRates = state.x2BoOngRates || {})[month] = v;
    saveX2BoOngRates();
    renderX2BoOngRateBar();
    renderX2BoOngTable(); // cột Hiệu suất tự cập nhật
    showToast(`Đã lưu định mức bổ ống ${fmtKg(v)} kg/giờ cho tháng ${month.slice(5)}!`, 'success');
  }

  // Thanh ĐỊNH MỨC: chọn tháng (các tháng có lượt bổ + tháng đã đặt định mức +
  // tháng hiện tại) + dãy chip tháng ĐÃ ĐẶT (bấm chip để nạp vào ô nhập chỉnh lại)
  function renderX2BoOngRateBar() {
    const selEl = document.getElementById('x2-ong-rate-month');
    const valInput = document.getElementById('x2-ong-rate-value');
    if (!selEl) return;
    const months = new Set([
      ...(state.xuong2BoOngRecords || []).map(r => String(r.date || '').slice(0, 7)),
      ...Object.keys(state.x2BoOngRates || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list
      .map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : list[0] || '';
    if (valInput) {
      const v = Number((state.x2BoOngRates || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-ong-rate-chips');
    if (chips) {
      const keys = Object.keys(state.x2BoOngRates || {})
        .filter(k => Number(state.x2BoOngRates[k]) > 0)
        .sort((a, b) => b.localeCompare(a));
      chips.innerHTML = keys.map(k => `<button type="button" class="x2-rate-chip" data-x2-ong-rate="${escapeHTML(k)}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">T${Number(k.slice(5))} = ${fmtKg(state.x2BoOngRates[k])} kg/h</button>`).join('');
    }
    initLucide();
  }

  // ─── NẠP / LƯU DỮ LIỆU BỔ ỐNG ────────────────────────────────
  function loadXuong2BoOng() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BO_ONG);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BoOngRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BoOngRecords = []; }
    } else {
      state.xuong2BoOngRecords = [];
    }
  }

  function saveXuong2BoOng() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BO_ONG, JSON.stringify(state.xuong2BoOngRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BoOngRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT BỔ ỐNG (link SỐNG tới lô cắt) ──
  // Ưu tiên số liệu hiện tại của lượt Cắt Chọn (KL ống luồng có thể vừa sửa);
  // lượt cắt đã bị xóa → dùng số liệu đã lưu (snapshot) khi ghi nhận.
  function boOngDisplay(r) {
    const cut = cutRecordOf(r.cutId);
    const cutD = cut ? cutDisplay(cut) : null;
    // LƯỢT KIỂU MỚI (sổ nhóm): KHÔNG có cutId — đầu vào chỉ còn khối lượng,
    // không truy vết lô/nhà cung cấp (đúng thực tế từ công đoạn Bổ trở đi).
    const poolMode = !cut && (!r.cutId || r.poolMode);
    // KL ống của CẢ LÔ (sống theo lượt Cắt Chọn; lượt cắt đã xóa → snapshot lotOng)
    const lotOng = poolMode ? 0 : (cutD ? cutD.klOngLuong : (Number(r.lotOng) || boOngInputOf(r)));
    // KL ống ĐEM BỔ trong lượt này (bổ 1 phần thì nhỏ hơn KL ống của lô)
    const inputOng = boOngInputOf(r);
    const klOngLoai = Number(r.klOngLoai) || 0;
    // KL ống bổ (đạt) = KL ống đem bổ − KL ống loại (không âm)
    const klOngBo = Math.max(0, inputOng - klOngLoai);
    // Phần ống CÒN LẠI của lô SAU lượt này (vẫn hiện trong ô chọn để bổ tiếp)
    const lotRest = poolMode ? 0 : Math.max(0, lotOng - boOngUsedOf(r.cutId));
    // Người bổ + giờ bổ: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot.
    // GIAI ĐOẠN 2: lượt ghi CA → CHỈ lấy người + giờ của ca đó (so sánh được 2 ca).
    const shiftIdx = (r.shiftIdx == null || r.shiftIdx === '') ? null : Number(r.shiftIdx);
    const live = posAssignmentsOf(r.date || '', isBoOngPos, shiftIdx);
    // Giờ bổ: SỐNG từ Bảng bố trí (tách HC/TC theo cửa sổ ca); mất bố trí → snapshot
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r);
    return {
      date: r.date || '',
      shiftIdx,                    // ca của lượt (null = cả ngày / chưa rõ ca)
      poolMode,
      materialType: poolMode ? (r.materialType || 'Nhiều nguồn (chỉ khối lượng)')
        : (cutD ? cutD.materialType : (r.materialType || '')),
      supplier: poolMode ? '' : (cutD ? cutD.supplier : (r.supplier || '')),
      cutDate: poolMode ? '' : (cut ? (cut.date || '') : (r.cutDate || '')),
      lotOng,
      lotRest,
      inputOng,
      klOngLoai,
      klOngBo,
      // Tỷ lệ đạt = KL ống bổ : KL ống đem bổ (%)
      ratio: inputOng > 0 ? (klOngBo / inputOng) * 100 : null,
      workerRows,
      workHours,
      workHoursHC,
      workHoursTC
    };
  }

  // ─── TỒN ỐNG CHỜ BỔ (thanh gọn TRÊN CÙNG thẻ Bổ Ống) ─────────
  // SỔ NHÓM: tồn = Σ ống đạt của MỌI lượt Cắt Chọn − Σ KL đem bổ.
  // Từ công đoạn Bổ trở đi KHÔNG truy vết lô/nhà cung cấp — chỉ khối lượng.
  function renderX2BoOngStockBar() {
    const bar = document.getElementById('x2-ong-stock-bar');
    if (!bar) return;
    // TRANG/TEST CŨ: giữ nguyên cách hiện theo lô
    if (!x2BoOngPoolUi()) {
      const pending = xuong2PendingOngs();
      const totalRest = pending.reduce((s, c) => s + boOngRemainingOf(c), 0);
      if (!pending.length) {
        bar.innerHTML = `<span class="x2-stock-title" title="Mọi lô ống của Cắt Chọn đã được bổ hết"><i data-lucide="check-circle-2"></i> Tồn ống chờ bổ: <strong>Hết tồn</strong></span>`;
      } else {
        bar.innerHTML = `<span class="x2-stock-title" title="Phần ống CÒN LẠI của các lô Cắt Chọn chưa bổ hết"><i data-lucide="boxes"></i> Tồn ống chờ bổ: <strong>${pending.length} lô · ${fmtKg(totalRest)} kg còn lại</strong></span>`;
      }
      initLucide();
      return;
    }
    // Giá trị THÔ (có thể ÂM): sổ âm = tổng bổ vượt tổng cắt → cảnh báo đỏ
    // thay vì "Hết tồn" để kịp rà soát (thiếu lượt cắt / lượt cắt bị xóa /
    // lượt bổ nhập sai). x2OngDatAvailable kẹp 0 nên không thấy được mức lệch.
    const raw = x2OngDatRawOf();
    const kg = Math.max(0, raw);
    const src = x2OngDatSourceCount();
    if (raw < 0) {
      bar.innerHTML = `<span class="x2-stock-title x2-stock-warn" title="TỔNG KL ống đem bổ đã VƯỢT tổng ống đạt của các lượt Cắt Chọn (âm ${fmtKg(-raw)} kg). Nguyên nhân thường gặp: còn thiếu lượt Cắt Chọn chưa nhập · lượt cắt bị xóa/sửa giảm sau khi đã bổ · lượt bổ nhập sai số. Hãy rà Lịch Sử 2 thẻ hoặc dùng Kiểm kê bãi — nhóm Ống đạt chờ bổ (thẻ Phụ Phẩm & Băm) để hiệu chỉnh."><i data-lucide="alert-triangle"></i> Tồn ống đạt chờ bổ: <strong>Sổ âm ${fmtKg(-raw)} kg</strong> <em class="x2-stock-sub">— bổ vượt cắt, cần rà soát</em></span>`;
    } else if (kg <= 0) {
      bar.innerHTML = `<span class="x2-stock-title" title="Toàn bộ ống đạt của các lượt Cắt Chọn đã được bổ hết"><i data-lucide="check-circle-2"></i> Tồn ống đạt chờ bổ: <strong>Hết tồn</strong></span>`;
    } else {
      bar.innerHTML = `<span class="x2-stock-title" title="Tổng ống ĐẠT của mọi lượt Cắt Chọn TRỪ phần đã đem bổ. Nhóm khối lượng — từ đây KHÔNG còn truy vết lô/nhà cung cấp."><i data-lucide="boxes"></i> Tồn ống đạt chờ bổ: <strong>${fmtKg(kg)} kg</strong> <em class="x2-stock-sub">(từ ${src} lượt cắt · chỉ khối lượng)</em></span>`;
    }
    initLucide();
  }

  // ─── TỒN NGUYÊN LIỆU CHỜ CẮT (thanh gọn TRÊN CÙNG thẻ) ────────
  // Trả lời "tồn nguyên liệu Xưởng 2 còn lại bao nhiêu" — MỘT Ô NHỎ tóm tắt
  // số lô + tổng kg (chi tiết từng lô đã có ở ô chọn trong form).
  function renderX2StockBar() {
    const bar = document.getElementById('x2-stock-bar');
    if (!bar) return;
    // TRANG/TEST CŨ (chưa có giao diện sổ nhóm): giữ nguyên cách hiện theo lô
    if (!x2CutPoolUi()) {
      const pending = xuong2PendingInputs();
      const totalW = pending.reduce((s, r) => s + materialInputWeightOf(r), 0);
      if (!pending.length) {
        bar.innerHTML = `<span class="x2-stock-title" title="Tất cả lô nguyên liệu Xưởng 2 đã được cắt/chọn"><i data-lucide="check-circle-2"></i> Tồn chờ cắt: <strong>Hết tồn</strong></span>`;
      } else {
        bar.innerHTML = `<span class="x2-stock-title" title="Tổng khối lượng các lô nguyên liệu Xưởng 2 CHƯA được cắt/chọn (chi tiết từng lô ở ô chọn trong form)"><i data-lucide="boxes"></i> Tồn chờ cắt: <strong>${pending.length} lô · ${fmtKg(totalW)} kg</strong></span>`;
      }
      initLucide();
      return;
    }
    // SỔ NHÓM: XE LUỒNG CÂY chưa cắt + LUỒNG ỐNG còn lại ở bãi
    const snap = x2PoolSnapshot(null);
    const parts = [];
    parts.push(`<span class="x2-stock-seg" title="Xe luồng cây đã bốc nhưng CHƯA cắt — bấm thẻ Bốc Luồng để xem chi tiết"><i data-lucide="truck"></i> Xe chưa cắt: <strong>${snap.carts} xe · ${fmtKg(snap.cartKg)} kg</strong></span>`);
    parts.push(`<span class="x2-stock-seg" title="Luồng ống nguyên liệu còn lại ở bãi Xưởng 2 (đã trừ các phần đã lấy ở lượt cắt trước)"><i data-lucide="boxes"></i> Luồng ống: <strong>${snap.ongTickets} phiếu · ${fmtKg(snap.ongKg)} kg</strong></span>`);
    if (snap.carts + snap.ongTickets <= 0) {
      bar.innerHTML = `<span class="x2-stock-title" title="Không còn xe luồng cây chưa cắt và không còn phiếu luồng ống"><i data-lucide="check-circle-2"></i> Tồn chờ cắt: <strong>Hết tồn</strong></span>`;
    } else {
      bar.innerHTML = `<span class="x2-stock-title"><i data-lucide="boxes"></i> Tồn chờ cắt:</span>${parts.join('')}`;
    }
    initLucide();
  }

  // ─── FORM GHI NHẬN LƯỢT BỔ ỐNG ───────────────────────────────
  // Đổ danh sách LÔ ỐNG (từ các lượt Cắt Chọn) vào ô chọn — mỗi lô hiện kèm
  // PHẦN ỐNG CÒN LẠI. Lô bổ 1 PHẦN vẫn nằm trong danh sách cho tới khi bổ hết;
  // đang SỬA 1 lượt bổ → vẫn giữ lại đúng lô ống của lượt đó.
  function fillXuong2BoOngOptions() {
    const sel = document.getElementById('x2-bo-ong-cut');
    if (!sel) return;
    syncX2BoOngMode();
    const editing = state.x2BoOngEditId
      ? (state.xuong2BoOngRecords || []).find(r => r.id === state.x2BoOngEditId)
      : null;
    const editId = editing ? editing.id : null;
    const cuts = sortedCutRecords().filter(c => boOngRemainingOf(c, editId) > 0 || (editing && c.id === editing.cutId));
    let html = cuts.map(c => {
      const d = cutDisplay(c);
      const rest = boOngRemainingOf(c, editId);
      return `<option value="${escapeHTML(c.id)}">${escapeHTML(d.materialType || 'Ống luồng')} · NCC ${escapeHTML(d.supplier || '—')} · cắt ${formatDateDDMMYY(c.date)} · còn ${fmtKg(rest)} / ${fmtKg(d.klOngLuong)} kg</option>`;
    }).join('');
    if (!html) html = `<option value="">— Hết lô ống chờ bổ (mọi lô Cắt Chọn đã bổ hết) —</option>`;
    setX2SelectOptions(sel, html);   // giữ lô ống đang chọn khi thẻ được vẽ lại
    updateXuong2BoOngLinked(true);
    // Ô CA (Giai đoạn 2): hiện khi bộ phận để "Làm ca" + gợi ý ca theo bố trí ngày
    syncX2ShiftField('x2-bo-ong-shift', 'Xưởng 2', (document.getElementById('x2-bo-ong-date') || {}).value || '', isBoOngPos);
  }

  // Ô chọn lô ống đổi (hoặc đang sửa): mặc định Ngày bổ theo ngày cắt/chọn và
  // ĐIỀN SẴN ô "KL Ống Bổ" = PHẦN CÒN LẠI của lô (bổ hết lô = không phải sửa gì);
  // ngày đó chỉ bổ 1 phần thì sửa lại số nhỏ hơn → phần dư vẫn ở lại ô chọn.
  // autoFillDefault = false (đang gõ số) → KHÔNG ghi đè số người dùng đã nhập.
  //
  // CHỐNG "NHẢY VỀ LÔ MỚI NHẤT" (18/10/2026): tự điền KL Ống Bổ CHỈ khi lô
  // ĐỔI THẬT (người dùng chọn lô khác) hoặc ô đang TRỐNG. Trước đây hàm này
  // điền vô điều kiện nên mỗi lần thẻ được vẽ lại (renderAll khi đồng bộ mây /
  // chuyển tab) là số vừa nhập bị xoá và điền lại phần còn lại của lô.
  // Lượt bổ đang sửa (null = ghi mới)
  function x2BoOngEditRec() {
    return state.x2BoOngEditId
      ? (state.xuong2BoOngRecords || []).find(r => r.id === state.x2BoOngEditId) || null
      : null;
  }
  // Chế độ SỔ NHÓM (bỏ chọn lô) hay LÔ CŨ (đang sửa 1 lượt cũ có cutId)
  function x2BoOngPoolMode() {
    if (!x2BoOngPoolUi()) return false;
    const editing = x2BoOngEditRec();
    return !(editing && editing.cutId && !editing.poolMode);
  }
  // Hiện/ẩn khối nhập theo chế độ (sổ nhóm ⇄ lô cũ)
  function syncX2BoOngMode() {
    if (!x2BoOngPoolUi()) return;
    const pool = x2BoOngPoolMode();
    const g = document.getElementById('x2-bo-ong-legacy-group');
    if (g) g.style.display = pool ? 'none' : '';
    const n = document.getElementById('x2-bo-ong-pool-note');
    if (n) n.style.display = pool ? '' : 'none';
  }

  let boOngFilledCutId = null;
  function updateXuong2BoOngLinked(autoFillDefault) {
    // SỔ NHÓM: không có lô → chỉ hiện tồn nhóm + ô tự tính (KHÔNG tự điền số)
    if (x2BoOngPoolMode()) {
      const editing = x2BoOngEditRec();
      if (!editing) {
        const d = document.getElementById('x2-bo-ong-date');
        if (d && !d.value) d.value = todayISO();
      }
      boOngFilledCutId = null;
      renderX2BoOngCalc(null);
      return;
    }
    const sel = document.getElementById('x2-bo-ong-cut');
    const cutId = sel ? String(sel.value == null ? '' : sel.value) : '';
    const cut = cutRecordOf(cutId);
    const editing = x2BoOngEditRec();
    if (!editing && cut) {
      const d = document.getElementById('x2-bo-ong-date');
      if (d && !d.value) d.value = cut.date || todayISO();
      if (autoFillDefault) {
        const boEl = document.getElementById('x2-bo-ong-bo');
        const changedLot = boOngFilledCutId !== cutId;
        const empty = !boEl || String(boEl.value == null ? '' : boEl.value).trim() === '';
        if (boEl && (changedLot || empty)) boEl.value = String(Number(boOngRemainingOf(cut).toFixed(2)));
      }
    }
    boOngFilledCutId = cutId;
    renderX2BoOngCalc(cut);
  }

  // Ô TỰ TÍNH: Tồn nhóm/lô · Ống bổ đạt (= KL ống bổ − KL ống loại) · Còn sau lượt
  function renderX2BoOngCalc(cut) {
    const box = document.getElementById('x2-bo-ong-calc');
    if (!box) return;
    const poolMode = x2BoOngPoolMode();
    if (!cut && !poolMode) {
      box.innerHTML = `<span class="x2-ong-calc-label">Chọn lô ống để xem khối lượng</span>`;
      return;
    }
    const editing = x2BoOngEditRec();
    const rest = poolMode
      ? x2OngDatRawOf(editing ? { domain: 'boong', id: editing.id } : null)   // THÔ — âm = sổ bị bổ vượt
      : boOngRemainingOf(cut, editing ? editing.id : null); // còn lại TRƯỚC lượt này
    const bo = Number((document.getElementById('x2-bo-ong-bo') || {}).value) || 0;
    const loai = Number((document.getElementById('x2-bo-ong-loai') || {}).value) || 0;
    const dat = Math.max(0, bo - loai);      // ống bổ đạt
    const after = rest - bo;                 // còn sau lượt (âm = nhập vượt)
    const restAm = poolMode && rest < 0;
    box.innerHTML = `
      <span class="x2-ong-calc-item x2-ong-calc-in" title="${restAm ? 'SỔ ÂM: tổng KL đem bổ đã vượt tổng ống đạt của các lượt Cắt Chọn — rà lại Lịch Sử 2 thẻ hoặc dùng Kiểm kê bãi để hiệu chỉnh' : poolMode ? 'Tổng ống ĐẠT của các lượt Cắt Chọn chưa đem bổ (nhóm khối lượng)' : 'Phần ống của lô CHƯA bổ (trước lượt này)'}"><span class="x2-ong-calc-label">${poolMode ? 'Tồn nhóm ống đạt:' : 'Còn lại của lô:'}</span><strong${restAm ? ' style="color:#dc2626;"' : ''}>${restAm ? `Sổ âm ${fmtKg(-rest)} kg` : `${fmtKg(rest)} kg`}</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="KL ống bổ đạt = KL ống đem bổ − KL ống loại"><span class="x2-ong-calc-label">Ống bổ đạt:</span><strong>${fmtKg(dat)} kg</strong><em class="x2-ong-calc-eq">(= ${fmtKg(bo)} − ${fmtKg(loai)})</em></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Phần ống còn lại sau lượt này"><span class="x2-ong-calc-label">Còn sau lượt:</span><strong${after < 0 ? ' style="color:#dc2626;"' : ''}>${fmtKg(after)} kg</strong></span>`;
  }

  // Form về trạng thái "ghi mới" (sau Lưu / nút Làm Mới Form)
  function resetXuong2BoOngForm() {
    state.x2BoOngEditId = null;
    ['x2-bo-ong-bo', 'x2-bo-ong-loai'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const d = document.getElementById('x2-bo-ong-date');
    if (d) d.value = '';
    const sh = document.getElementById('x2-bo-ong-shift');
    if (sh) sh.value = '0';          // về ghi mới → mặc định Ca ngày
    fillXuong2BoOngOptions(); // gồm cả updateXuong2BoOngLinked (điền sẵn phần còn lại)
    syncX2BoOngEditBanner();
  }

  // ─── LƯU LƯỢT BỔ ỐNG KIỂU MỚI (sổ nhóm — chỉ khối lượng) ─────
  function saveX2BoOngPool(dateVal) {
    const inputOng = Number((document.getElementById('x2-bo-ong-bo') || {}).value) || 0;
    if (!Number.isFinite(inputOng) || inputOng <= 0) { showToast('KL ống đem bổ phải là số lớn hơn 0!', 'error'); return false; }
    if (!x2Num6Ok(inputOng, 'KL ống đem bổ')) return false;
    const klOngLoai = Number((document.getElementById('x2-bo-ong-loai') || {}).value) || 0;
    if (klOngLoai < 0) { showToast('KL ống loại phải là số không âm!', 'error'); return false; }
    if (!x2Num6Ok(klOngLoai, 'KL ống loại')) return false;
    if (klOngLoai > inputOng) { showToast('KL ống loại không được lớn hơn KL ống đem bổ!', 'error'); return false; }
    const klOngBo = x2Round2(inputOng - klOngLoai);
    const editing = x2BoOngEditRec();
    const avail = x2OngDatAvailable(editing ? { domain: 'boong', id: editing.id } : null);
    if (inputOng > avail + 1e-6) {
      // Sổ ÂM = tổng bổ đã vượt tổng cắt (thiếu lượt cắt / lượt cắt bị xóa /
      // nhập sai) — nêu rõ trong thông báo để người nhập kịp rà soát.
      const rawNow = x2OngDatRawOf(editing ? { domain: 'boong', id: editing.id } : null);
      showToast(`KL ống đem bổ (${fmtKg(inputOng)} kg) vượt TỒN NHÓM ống đạt chờ bổ (${fmtKg(avail)} kg)${rawNow < 0 ? ` — sổ đang ÂM ${fmtKg(-rawNow)} kg (bổ vượt cắt, cần rà lại lịch sử 2 thẻ)` : ''} — kiểm tra lại!`, 'error');
      return false;
    }
    const shiftIdx = x2ShiftValueOf('x2-bo-ong-shift');
    const snap = hrBoOngSnapshot(dateVal, shiftIdx);
    const payload = {
      cutId: '', poolMode: true,
      materialId: '', materialType: 'Nhiều nguồn (chỉ khối lượng)', supplier: '', cutDate: '',
      lotOng: 0,                    // sổ nhóm: không có "lô" để hiển thị phần còn lại
      inputOng, klOngLoai, klOngBo,
      date: dateVal,
      week: materialWeekLabel(dateVal),
      shiftIdx,
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
    };
    if (editing) {
      Object.assign(editing, payload, { updatedAt: new Date().toISOString() });
      saveXuong2BoOng();
      showToast('Đã cập nhật lượt bổ ống!', 'success');
    } else {
      (state.xuong2BoOngRecords = state.xuong2BoOngRecords || []).push({
        id: 'x2bo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2BoOng();
      showToast('Đã ghi lượt bổ ống (chỉ khối lượng)!', 'success');
      x2ShiftEmptyToast('x2-bo-ong-shift');   // nhắc nhẹ nếu chưa ghi ca (không chặn)
    }
    return true;
  }

  // ─── LƯU FORM BỔ ỐNG (THÊM / SỬA) ────────────────────────────
  function handleXuong2BoOngSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;

    const dateEl = document.getElementById('x2-bo-ong-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày bổ không được để trống!', 'error'); return; }

    // SỔ NHÓM: không chọn lô — nhập KL đem bổ + KL ống loại
    if (x2BoOngPoolMode()) {
      if (saveX2BoOngPool(dateVal)) {
        resetXuong2BoOngForm();
        renderX2BoOngCard();
      }
      return;
    }

    // LÔ CŨ (giữ tương thích dữ liệu)
    const sel = document.getElementById('x2-bo-ong-cut');
    const cutId = sel ? sel.value : '';
    const cut = cutRecordOf(cutId);
    if (!cut) { showToast('Hãy chọn lô ống (từ công đoạn Cắt Chọn)!', 'error'); return; }

    const inputOng = Number((document.getElementById('x2-bo-ong-bo') || {}).value) || 0;
    if (!Number.isFinite(inputOng) || inputOng <= 0) { showToast('KL ống bổ phải là số lớn hơn 0!', 'error'); return; }
    const klOngLoai = Number((document.getElementById('x2-bo-ong-loai') || {}).value) || 0;
    if (klOngLoai < 0) { showToast('KL ống loại phải là số không âm!', 'error'); return; }
    if (klOngLoai > inputOng) { showToast('KL ống loại không được lớn hơn KL ống bổ!', 'error'); return; }
    const klOngBo = inputOng - klOngLoai;
    // BỔ 1 PHẦN: số lượng bổ không được VƯỢT phần ống CÒN LẠI của lô (khi SỬA,
    // phần của chính lượt đang sửa được trả lại trước khi so sánh)
    const editing = state.x2BoOngEditId
      ? (state.xuong2BoOngRecords || []).find(r => r.id === state.x2BoOngEditId)
      : null;
    const avail = boOngRemainingOf(cut, editing ? editing.id : null);
    if (inputOng > avail + 1e-6) {
      showToast(`KL ống bổ (${fmtKg(inputOng)} kg) vượt phần CÒN LẠI của lô (${fmtKg(avail)} kg) — kiểm tra lại!`, 'error');
      return;
    }
    // NGƯỜI BỔ + THỜI GIAN BỔ: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí "Bổ Ống" —
    // Xưởng 2, đúng ngày bổ) — không điền tay; lưu snapshot phòng khi bố trí bị xóa.
    // GIAI ĐOẠN 2: nếu lượt ghi CA thì snapshot CHỈ lấy người + giờ của ca đó.
    const shiftIdx = x2ShiftValueOf('x2-bo-ong-shift');
    const snap = hrBoOngSnapshot(dateVal, shiftIdx);

    // TỰ ĐỘNG LINK: snapshot loại NL / NCC / ngày cắt / KL ống của cả lô
    const cutD = cutDisplay(cut);
    const payload = {
      cutId,
      materialId: cut.materialId || '',
      materialType: cutD.materialType || '',
      supplier: cutD.supplier || '',
      cutDate: cut.date || '',
      lotOng: cutOngWeight(cut),   // KL ống của CẢ LÔ (để hiển thị phần còn lại)
      inputOng,                    // KL ống ĐEM BỔ trong lượt này (có thể là 1 phần)
      klOngLoai,
      klOngBo,
      date: dateVal,
      week: materialWeekLabel(dateVal),
      shiftIdx,                    // GIAI ĐOẠN 2: ca của lượt (null = cả ngày/chưa rõ ca)
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
    };

    if (state.x2BoOngEditId) {
      const rec = (state.xuong2BoOngRecords || []).find(r => r.id === state.x2BoOngEditId);
      if (!rec) { showToast('Không tìm thấy lượt bổ ống cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2BoOng();
      showToast('Đã cập nhật lượt bổ ống!', 'success');
    } else {
      (state.xuong2BoOngRecords = state.xuong2BoOngRecords || []).push({
        id: 'x2bo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2BoOng();
      showToast('Đã ghi lượt bổ ống!', 'success');
      x2ShiftEmptyToast('x2-bo-ong-shift');   // nhắc nhẹ nếu chưa ghi ca (không chặn)
    }

    resetXuong2BoOngForm();
    renderX2BoOngCard();
  }

  // ─── SỬA / XÓA LƯỢT BỔ ỐNG (bảng lịch sử) ────────────────────
  function editXuong2BoOng(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BoOngRecords || []).find(r => r.id === id);
    if (!rec) return;
    closeX2BoOngDayModal(); // sửa từ popup chi tiết → tự đóng popup, đổ dữ liệu vào form bên trái
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      const formEl = document.getElementById('x2-bo-ong-form');
      if (formEl && typeof formEl.scrollIntoView === 'function') formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    state.x2BoOngEditId = id;
    fillXuong2BoOngOptions(); // có fallback nếu lô cắt gốc đã bị xóa
    const sel = document.getElementById('x2-bo-ong-cut');
    if (sel) sel.value = rec.cutId || '';
    updateXuong2BoOngLinked();
    const d = document.getElementById('x2-bo-ong-date');
    if (d) d.value = rec.date || '';
    // Ô CA của lượt (Giai đoạn 2): nạp lại đúng ca đã ghi
    syncX2ShiftField('x2-bo-ong-shift', 'Xưởng 2', rec.date || '', isBoOngPos);
    const shEl = document.getElementById('x2-bo-ong-shift');
    if (shEl) shEl.value = (rec.shiftIdx == null) ? '0' : String(rec.shiftIdx);
    const boEl = document.getElementById('x2-bo-ong-bo');
    if (boEl) boEl.value = (rec.inputOng ?? '') === '' ? '' : String(rec.inputOng);
    const loai = document.getElementById('x2-bo-ong-loai');
    if (loai) loai.value = (rec.klOngLoai ?? '') === '' ? '' : String(rec.klOngLoai);
    renderX2BoOngCalc(cutRecordOf(rec.cutId));
    syncX2BoOngEditBanner();
  }

  function deleteXuong2BoOng(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BoOngRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = boOngDisplay(rec);
    if (!confirm(`Xóa lượt bổ ống ngày ${formatDateDDMMYY(rec.date)} (lô ${d.materialType || '—'} · NCC ${d.supplier || '—'})?`)) return;
    trackDeleted('xuong2BoOngRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2BoOngRecords = (state.xuong2BoOngRecords || []).filter(r => r.id !== id);
    if (state.x2BoOngEditId === id) resetXuong2BoOngForm(); // đang sửa chính nó → về form ghi mới
    saveXuong2BoOng();
    renderX2BoOngCard();
    showToast('Đã xóa lượt bổ ống!', 'success');
  }

  function syncX2BoOngEditBanner() {
    const banner = document.getElementById('x2-bo-ong-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-bo-ong-edit-text');
    if (state.x2BoOngEditId) {
      const rec = (state.xuong2BoOngRecords || []).find(r => r.id === state.x2BoOngEditId);
      if (txt) {
        txt.textContent = rec
          ? `Đang sửa lượt bổ ống ngày ${formatDateDDMMYY(rec.date)} — bấm "Lưu Lượt Bổ Ống" hoặc "Làm Mới Form" để thoát.`
          : 'Đang sửa lượt bổ ống.';
      }
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // ─── LỊCH SỬ BỔ ỐNG: LỊCH THÁNG + POPUP CHI TIẾT NGÀY ─────────
  let x2BoOngCalMonth = '';
  let x2BoOngCalMonthTouched = false;
  let x2BoOngDayModalDate = null;

  // Tính toán 1 ngày (dùng chung cho ô lịch + popup chi tiết)
  function boOngDayStats(date, recs) {
    const list = recs || [];
    const { groups, cmpByDate } = x2DayShiftGroups(list, boOngDisplay, (r, d) => d.inputOng, { rateOf: boOngRateOf, incKey: 'boong' });
    const totalIn = groups.reduce((s, g) => s + g.totalQty, 0);
    const hours = groups.reduce((s, g) => s + (Number(g.hours) || 0), 0);
    const hoursEff = stageEffHours('boong', date, hours);
    const incH = stageIncidentOf('boong', date);
    const cap = hoursEff > 0 ? (totalIn / hoursEff) : null;
    const rate = boOngRateOf(date);
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    return { date, recs: list, groups, cmpByDate, totalIn, hours, hoursEff, incH, cap, rate, eff };
  }

  function renderX2BoOngDayModalBody(date) {
    const recs = (state.xuong2BoOngRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const parts = String(date).split('-');
    const titleEl = document.getElementById('x2-bo-ong-day-title');
    if (titleEl) titleEl.textContent = `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`;
    const body = document.getElementById('x2-bo-ong-day-body');
    if (body) body.innerHTML = boOngDayCardsHtml(date, recs);
    return true;
  }

  function openX2BoOngDayModal(date) {
    if (!date) return false;
    const recs = (state.xuong2BoOngRecords || []).filter(r => r.date === date);
    if (!recs.length) return false;
    const modal = document.getElementById('modal-x2-bo-ong-day');
    if (!modal) return false;
    x2BoOngDayModalDate = date;
    const parts = String(date).split('-');
    return stageDayModalOpen({
      modalId: 'modal-x2-bo-ong-day',
      titleId: 'x2-bo-ong-day-title',
      bodyId: 'x2-bo-ong-day-body',
      closeBtnId: 'btn-close-x2-bo-ong-day',
      date,
      dayAttr: 'data-x2-bo-ong-day',
      titleText: `Chi tiết ngày ${parts[2] || ''}/${parts[1] || ''}/${parts[0] || ''}`,
      renderBody: renderX2BoOngDayModalBody,
      initIcons: initLucide,
    });
  }

  function closeX2BoOngDayModal() {
    stageDayModalClose({ modalId: 'modal-x2-bo-ong-day' });
    x2BoOngDayModalDate = null;
    return true;
  }

  // Đồng bộ popup đang mở sau khi dữ liệu đổi; ngày không còn lượt → tự đóng
  function refreshX2BoOngDayModal() {
    const modal = document.getElementById('modal-x2-bo-ong-day');
    if (!modal || !modal.classList.contains('show')) return;
    const date = x2BoOngDayModalDate;
    if (!date) return;
    stageDayModalRefresh({
      modalId: 'modal-x2-bo-ong-day',
      bodyId: 'x2-bo-ong-day-body',
      date,
      renderBody: renderX2BoOngDayModalBody,
      closeFn: closeX2BoOngDayModal,
      initIcons: initLucide,
    });
  }

  // Chuyển tháng đang xem của lịch sử bổ ống (không đổi dữ liệu)
  function shiftX2BoOngMonth(delta) {
    const list = [...(state.xuong2BoOngRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    const base = x2BoOngCalMonth || x2CalDefaultMonth(list);
    x2BoOngCalMonth = x2CalShiftMonth(base, delta);
    x2BoOngCalMonthTouched = true;
    renderX2BoOngTable();
    return x2BoOngCalMonth;
  }

  // ─── BẢNG LỊCH SỬ BỔ ỐNG — NHÓM THEO NGÀY (mỗi ngày 1 THỂ RIÊNG) ──
  // ĐẦU THẺ (nội dung CHUNG của ngày): Ngày · Người bổ (tự động từ Bảng bố trí
  // Nhân Sự) · Giờ bổ tách HC/TC · Công suất thực tế · Hiệu suất.
  // TRONG THẺ (nội dung RIÊNG từng nhánh): mỗi lô ống đã bổ 1 dòng —
  // Lô ống (từ Cắt Chọn) · KL ống đầu vào · KL ống bổ · KL ống loại · Tỷ lệ đạt.
  //   Công suất thực tế = TỔNG KL ỐNG ĐẦU VÀO ÷ tổng số giờ bổ (kg/h)
  //   Hiệu suất = Công suất thực tế ÷ Định mức công suất bổ ống của tháng (%)
  function boOngDayCardsHtml(date, recs) {
    const list = recs || [];
    // GIAI ĐOẠN 2: gom theo (NGÀY, CA) — mỗi ca 1 THẺ NGÀY riêng + bảng so sánh 2 ca
    const { groups, cmpByDate } = x2DayShiftGroups(list, boOngDisplay, (r, d) => d.inputOng, { rateOf: boOngRateOf, incKey: 'boong' });
    let html = '';
    for (const g of groups) {
      const date = g.date;
      const shiftIdx = g.shiftIdx;
      const rows = g.rows;
      const first = g.first;                    // thông tin CHUNG của (ngày, ca)
      const totalIn = g.totalQty;               // KL ống đem bổ của CA này
      const rowsHtml = rows.map((r, i) => {
        const d = g.dsp[i];
        const ratioTxt = d.ratio == null ? '—' : `${fmtRatio(d.ratio)}%`;
        return `
        <tr class="x2-day-row" data-x2-ong-row="${escapeHTML(r.id)}">
          <td>
            <strong>${escapeHTML(d.materialType || '—')}</strong>
            <div class="x2-row-note">${d.poolMode
              ? 'Chỉ khối lượng — không truy vết lô / nhà cung cấp (đúng thực tế từ công đoạn Bổ)'
              : `NCC ${escapeHTML(d.supplier || '—')} · cắt ${formatDateDDMMYY(d.cutDate)} · lô ${fmtKg(d.lotOng)} kg${d.lotRest > 0 ? ` · <span class="x2-ong-rest" title="Phần ống CÒN LẠI của lô sau lượt bổ này — vẫn nằm trong ô chọn để bổ tiếp">còn ${fmtKg(d.lotRest)} kg</span>` : ''}`}</div>
          </td>
          <td class="text-right">${fmtKg(d.inputOng)}</td>
          <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.klOngBo)}</strong></td>
          <td class="text-right"><strong style="color:#b45309;">${fmtKg(d.klOngLoai)}</strong></td>
          <td class="text-right"><strong style="color:#0f766e;" title="Tỷ lệ đạt = KL ống bổ : KL ống đem bổ">${ratioTxt}</strong></td>
          <td class="text-right x2-stage-day-actions x2-bo-ong-day-actions">
            <button class="btn btn-icon btn-outline" title="Sửa" data-x2-ong-edit="${escapeHTML(r.id)}"><i data-lucide="pencil"></i></button>
            <button class="btn btn-icon btn-danger" title="Xóa" data-x2-ong-delete="${escapeHTML(r.id)}"><i data-lucide="trash-2"></i></button>
          </td>
        </tr>`;
      }).join('');

      const hours = first.workHours || 0;                    // tổng giờ bổ (HC + TC)
      // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ làm khi tính CÔNG SUẤT → HIỆU SUẤT
      const hoursEff = stageEffHours('boong', date, hours);
      const incH = stageIncidentOf('boong', date);
      const cap = hoursEff > 0 ? (totalIn / hoursEff) : null; // Công suất thực tế (kg/h)
      const rate = boOngRateOf(date);                        // Định mức của tháng (kg/h)
      const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
      const effTxt = eff == null
        ? '<em style="color:var(--text-muted);">—</em>'
        : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
      const effTip = eff == null
        ? 'Chưa đủ dữ liệu (thiếu giờ bổ / giờ sự cố ≥ giờ làm, hoặc chưa đặt Định mức công suất bổ ống cho tháng này)'
        : `Hiệu suất = Công suất thực tế (${fmtKg(cap)} kg/h = ${fmtKg(totalIn)} kg ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ Định mức bổ ống tháng ${Number(String(date).slice(5))} (${fmtKg(rate)} kg/h)`;
      const hcTxt = first.workHoursHC != null ? fmtRatio(first.workHoursHC) : '—';
      const tcTxt = first.workHoursTC != null ? fmtRatio(first.workHoursTC) : '—';
      const workers = first.workerRows.filter(x => x.name);
      const { main: workersMain, more: workersMore } = x2DayWorkersMainMore(workers, '<em style="color:var(--text-muted);">Chưa có bố trí vị trí Bổ Ống</em>');
      const cmp = (shiftIdx != null) ? ((cmpByDate.get(date) || new Map()).get(shiftIdx) || null) : null;
      html += `
        <div class="x2-day-card x2-stage-day-card x2-bo-ong-day-card" data-shift="${shiftIdx == null ? '' : shiftIdx}">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
            ${x2ShiftChipHtml(shiftIdx, 'Xưởng 2')}
            ${x2ShiftCmpChipHtml(cmp && cmp.cmp, 'Xưởng 2')}
            <span class="x2-day-cutters" title="Người bổ — tự động từ Bảng bố trí vị trí 'Bổ Ống' (tab Nhân Sự) đúng ca">
              <i data-lucide="users"></i> ${workersMain} ${workersMore}
            </span>
            <span class="x2-day-hours" title="Số giờ bổ ${shiftIdx == null ? 'trong ngày' : 'CỦA CA NÀY'} (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Giờ bổ: <span class="x2-hours-hc">${hcTxt}h HC</span><span class="x2-hours-tc">${tcTxt}h TC</span></span>
            <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế ${shiftIdx == null ? '= Tổng KL ống đầu vào' : 'CỦA CA NÀY'} (${fmtKg(totalIn)} kg) ÷ giờ làm việc hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${fmtGio(incH)}h sự cố cho phép` : ''})">Công suất thực tế: <strong>${cap != null ? `${fmtKg(cap)} kg/h` : '—'}</strong></span>
            <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">Hiệu suất: <strong>${effTxt}</strong></span>
            ${stageIncidentInputHtml('boong', date)}
          </div>
          ${shiftIdx == null ? x2ShiftBlockOf(date, isBoOngPos, 'Bổ ống', { qty: totalIn, unit: 'kg/h', rate, incH }) : ''}
          <div class="x2-stage-day-table-wrap x2-bo-ong-day-table-wrap">
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Lô ống (từ Cắt Chọn)</th>
                <th class="text-right">KL ống đầu vào</th>
                <th class="text-right">KL ống bổ</th>
                <th class="text-right">KL ống loại</th>
                <th class="text-right">Tỷ lệ đạt</th>
                <th class="text-right x2-stage-day-actions x2-bo-ong-day-actions">Thao tác</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          </div>
        </div>`;
    }
    return html;
  }

  // ─── LỊCH THÁNG LỊCH SỬ BỔ ỐNG ───────────────────────────────
  function renderX2BoOngCalendar() {
    const list = [...(state.xuong2BoOngRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    if (!x2BoOngCalMonthTouched || !x2BoOngCalMonth) {
      x2BoOngCalMonth = x2CalDefaultMonth(list);
    }
    renderStageMonthCalendar({
      containerId: 'x2-bo-ong-calendar',
      countId: 'x2-ong-table-count',
      labelId: 'x2-bo-ong-month-label',
      month: x2BoOngCalMonth,
      records: list,
      dateOf: r => r.date,
      summaryOf: (dateStr, recs) => {
        const st = boOngDayStats(dateStr, recs);
        return { sum: `${fmtKg(st.totalIn)} kg`, eff: st.eff };
      },
      emptyText: ({ month, year }) => `Tháng ${month}/${year} chưa có lượt bổ ống nào.`,
      dayAttr: 'data-x2-bo-ong-day',
      clsPrefix: 'x2-bo-ong',
      initIcons: initLucide,
      afterRender: refreshX2BoOngDayModal,
    });
  }
  // Alias tên cũ (dùng trong barrel + than-hoa-say.js)
  function renderX2BoOngTable() {
    renderX2BoOngCalendar();
  }

  // ─── RENDER BẢNG CHI TIẾT BỔ ỐNG ────────────────────────────
  function renderX2BoOngCard() {
    fillXuong2BoOngOptions();       // ô chọn lô ống (từ Cắt Chọn) + ô tự tính KL ống bổ
    renderX2BoOngStockBar();        // tồn ống chờ bổ (thanh trên cùng)
    renderX2BoOngRateBar();         // định mức công suất bổ ống theo tháng
    renderX2BoOngTable();           // lịch tháng lịch sử theo ngày
    syncX2BoOngEditBanner();
    updateXuong2CardCounts();
  }

  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: CHẠY MÁY BÀO THÔ — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // Nguồn "lô đã bổ" = các lượt BỔ ỐNG (state.xuong2BoOngRecords) đã có ống bổ.
  // Mỗi lượt chạy máy link 1 lô đã bổ + khai báo Dài và các cặp Rộng-Dày.
  // Mỗi ô Dày có thể chứa nhiều giá trị; mọi Dài sẽ ghép với các cặp đã khai báo.
  //   • NGƯỜI CHẠY MÁY + THỜI GIAN tự động từ Bảng bố trí Nhân Sự (vị trí chứa
  //     "bào thô" — Xưởng 2, đúng ngày; giờ tách HC/TC theo cửa sổ ca)
  //   • ĐỊNH MỨC CÔNG SUẤT theo THÁNG (THANH/GIỜ) → Hiệu suất
  //     = Công suất thực tế (thanh/h) ÷ Định mức
  //   • SỐ LƯỢNG (thanh) + THỂ TÍCH QUY ĐỔI (m³) lấy TỰ ĐỘNG theo kích thước từ
  //     công đoạn CHỌN NAN THÔ (sắp làm) — xem chonNanQtyOf(); chưa có nguồn thì
  //     hiện "Chờ Chọn Nan Thô" (KHÔNG bịa số).
  // Dữ liệu: state.xuong2BaoThoRecords (localStorage + file + mây, có tombstone).

  // ─── NGUỒN "LÔ ĐÃ BỔ" (từ công đoạn Bổ Ống) ──────────────────

export {
  loadX2BoOngRates,
  boOngRateOf,
  handleX2BoOngRateSave,
  renderX2BoOngRateBar,
  loadXuong2BoOng,
  saveXuong2BoOng,
  boOngDisplay,
  renderX2BoOngStockBar,
  renderX2StockBar,
  fillXuong2BoOngOptions,
  boOngFilledCutId,
  updateXuong2BoOngLinked,
  resetXuong2BoOngForm,
  handleXuong2BoOngSubmit,
  editXuong2BoOng,
  deleteXuong2BoOng,
  renderX2BoOngTable,
  shiftX2BoOngMonth,
  openX2BoOngDayModal,
  closeX2BoOngDayModal,
  renderX2BoOngCard,
};