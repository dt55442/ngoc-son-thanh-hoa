// js/xuong2/bao-tho.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG2_BAO_THO, STORAGE_KEY_X2_BAO_THO_RATE, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { escapeHTML, formatDateDDMMYY, showToast, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { storageModule, fmtKg, fmtRatio, isBaoThoPos, posTimeStr, sumPosHoursSplit, snapshotCutHours, syncX2ShiftField, x2ShiftValueOf, x2ShiftEmptyToast, x2ShiftChipHtml, x2ShiftCmpChipHtml, x2DayShiftGroups, x2ShiftBlockOf, posAssignmentsOf, hrBaoThoSnapshot, x2LiveWorkerInfo, x2DayWorkersMainMore } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts } from './launcher.js';
import { boOngDisplay } from './bo-ong.js';

  function boOngLotList() {
    return [...(state.xuong2BoOngRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }
  function boOngLotOf(id) {
    return (state.xuong2BoOngRecords || []).find(r => r.id === id) || null;
  }
  // Số lượt chạy máy đã ghi cho 1 lô đã bổ (1 lô có thể chạy máy nhiều lượt/ngày)
  // — lượt có thể CHỌN NHIỀU lô (boOngIds) nên đếm theo MẢNG; bản cũ chỉ có
  // boOngId đơn → coi như mảng 1 phần tử.
  function baoThoLotIdsOf(r) {
    if (!r) return [];
    if (Array.isArray(r.boOngIds) && r.boOngIds.length) return r.boOngIds.filter(Boolean);
    return r.boOngId ? [r.boOngId] : [];
  }
  function baoThoRunsOf(boOngId, excludeId) {
    return (state.xuong2BaoThoRecords || [])
      .filter(r => r.id !== excludeId && baoThoLotIdsOf(r).includes(boOngId)).length;
  }

  // ─── LOẠI NAN: DÀI + CÁC CẶP RỘNG/DÀY ────────────────────────────
  const BAO_THO_MAX_COMBOS = 400; // chặn nhập quá nhiều tổ hợp (lỗi gõ)
  function parseDimList(text, preserveOrder = false) {
    const values = [...new Set(String(text || '')
      .split(/[,;]+/)
      .map(s => Number(String(s).trim()))
      .filter(v => Number.isFinite(v) && v > 0))];
    return preserveOrder ? values : values.sort((a, b) => a - b);
  }
  function baoThoThicknessInputId(index) {
    return `x2-bao-tho-day-${index}`;
  }
  function syncX2BaoThoThicknessInputs(valuesByWidth) {
    const box = document.getElementById('x2-bao-tho-day-groups');
    if (!box) return;
    const values = new Map();
    const current = box.querySelectorAll ? box.querySelectorAll('[data-x2-bao-tho-width]') : [];
    Array.from(current).forEach(input => {
      if (input.dataset && input.dataset.x2BaoThoWidth != null) {
        values.set(String(input.dataset.x2BaoThoWidth), String(input.value || ''));
      }
    });
    if (valuesByWidth) {
      Object.entries(valuesByWidth).forEach(([width, text]) => values.set(String(width), String(text || '')));
    }
    const widths = parseDimList((document.getElementById('x2-bao-tho-rong') || {}).value, true);
    box.innerHTML = widths.length
      ? widths.map((width, index) => {
        const key = String(width);
        const value = escapeHTML(values.get(key) || '');
        return `<div class="x2-bao-tho-thickness-cell">
          <label for="${baoThoThicknessInputId(index)}">Rộng ${escapeHTML(key)} → Dày</label>
          <input type="text" id="${baoThoThicknessInputId(index)}" data-x2-bao-tho-width="${escapeHTML(key)}" inputmode="numeric" placeholder="VD: 12,15" value="${value}" aria-label="Dày (mm) cho Rộng ${escapeHTML(key)}">
        </div>`;
      }).join('')
      : '<span class="al-hint">Nhập Rộng để tạo ô Dày tương ứng.</span>';
    widths.forEach((width, index) => {
      const input = document.getElementById(baoThoThicknessInputId(index));
      if (input) input.value = values.get(String(width)) || '';
    });
  }
  function baoThoWidthThicknessPairsFromForm() {
    const widths = parseDimList((document.getElementById('x2-bao-tho-rong') || {}).value, true);
    return widths.map((width, index) => {
      const input = document.getElementById(baoThoThicknessInputId(index));
      const text = input ? input.value : '';
      return { width, thicknesses: parseDimList(text) };
    });
  }
  // Số thanh hiển thị gọn: 1.200 (không thập phân)
  function fmtThanh(v) {
    return (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 0 });
  }
  // Thể tích 1 thanh (m³) — d×r×t (mm) ÷ 1 tỷ. GIỮ NHIỀU CHỮ SỐ THẬP PHÂN
  // (chỉ làm tròn khi HIỂN THỊ / khi ra TỔNG) để không bị sai số khi nhân với số
  // thanh lớn — cùng cách tính với lô nan (utils.calculateVolume làm tròn 1 lần).
  const unitVolOf = (d, r, t) => (Number(d) || 0) * (Number(r) || 0) * (Number(t) || 0) / 1e9;
  // Danh sách tổ hợp kích thước từ 3 mảng giá trị (Dài × Rộng × Dày)
  function baoThoCombosOf(dais, rongs, thicks) {
    const out = [];
    (dais || []).forEach(d => (rongs || []).forEach(r => (thicks || []).forEach(t => {
      out.push({ d, r, t, unitVol: unitVolOf(d, r, t) });
    })));
    return out;
  }
  function baoThoCombosFromPairs(dais, widthThicknessPairs) {
    const out = [];
    (dais || []).forEach(d => (widthThicknessPairs || []).forEach(pair => {
      (pair.thicknesses || []).forEach(t => {
        out.push({ d, r: pair.width, t, unitVol: unitVolOf(d, pair.width, t) });
      });
    }));
    return out;
  }
  function baoThoCombos(rec) {
    if (rec && Array.isArray(rec.widthThicknessPairs) && rec.widthThicknessPairs.length) {
      return baoThoCombosFromPairs(rec.dais, rec.widthThicknessPairs);
    }
    return baoThoCombosOf(rec && rec.dais, rec && rec.rongs, rec && rec.thicks);
  }
  // Thể tích quy đổi TRUNG BÌNH 1 thanh (m³) của các tổ hợp trong lượt
  // (giữ 8 chữ số thập phân — đủ chính xác cho tổng thể tích)
  function baoThoUnitVolAvg(rec) {
    const combos = baoThoCombos(rec);
    if (!combos.length) return null;
    const avg = combos.reduce((s, c) => s + c.unitVol, 0) / combos.length;
    return Math.round(avg * 1e8) / 1e8;
  }
  const dimKeyOf = (d, r, t) => `${Number(d) || 0}×${Number(r) || 0}×${Number(t) || 0}`;

  // ─── SỐ LƯỢNG THANH — TỰ ĐỘNG theo kích thước ─────────────────
  // Bộ lọc DÙNG CHUNG cho mọi tổng live của thẻ Chọn Nan Thô:
  // - Bỏ nan mua ngoài (external);
  // - Bỏ lượt có lô bào thô đã bị xóa hoặc không còn link hợp lệ;
  // - Khi cả hai bên ghi ca, chỉ giữ lượt cùng ca.
  function x2ChonNanLiveRecordsOf() {
    const baoThoById = new Map(
      (state.xuong2BaoThoRecords || [])
        .filter(r => r && r.id != null)
        .map(r => [String(r.id), r])
    );
    return (state.xuong2ChonNanThoRecords || []).filter(r => {
      if (!r || r.external) return false;
      const baoTho = baoThoById.get(String(r.baothoId || ''));
      if (!baoTho) return false;
      const baoThoShift = (baoTho.shiftIdx == null || baoTho.shiftIdx === '') ? null : Number(baoTho.shiftIdx);
      const chonNanShift = (r.shiftIdx == null || r.shiftIdx === '') ? null : Number(r.shiftIdx);
      return baoThoShift === chonNanShift;
    });
  }

  // NGUỒN: công đoạn CHỌN NAN THÔ (state.xuong2ChonNanThoRecords) — cộng số thanh
  // của các lượt chọn nan ĐÃ LINK đúng lô bào thô này (baothoId), BỎ QUA các lượt
  // "nhập ở NGOÀI công đoạn" (external = true → không cộng sang Bào Thô).
  // Gồm CẢ nan bị "Loại hẳn" vì máy vẫn phải chạy ra số thanh đó (tỷ lệ loại
  // phản ánh chất lượng). Trả null = CHƯA CÓ SỐ LIỆU (thẻ hiện "Chờ Chọn Nan Thô").
  function chonNanShiftKeyOf(x) {
    const xn = Number(x && x.shiftIdx);
    return (x && x.shiftIdx != null && x.shiftIdx !== '' && Number.isFinite(xn)) ? (xn >= 0 && xn <= 1 ? xn : 0) : 0;
  }
  // Gộp 1 lượt quét: trả { official, otherQty } — official giống chonNanQtyOf,
  // otherQty = số thanh chọn nan cùng lô nhưng KHÁC ca (cảnh báo). Trước đây
  // baoThoQtyOf quét 2 lần (chonNanQtyOf + reduce otherQty) mỗi lượt gọi.
  function chonNanQtySplitOf(rec, shiftIdx) {
    const src = state.xuong2ChonNanThoRecords;
    if (!Array.isArray(src) || !src.length) return { official: null, otherQty: 0 };
    // GIAI ĐOẠN 2: lọc theo CA khi thẻ Bào Thô ghi ca —
    //   • thẻ ghi ca X  → chỉ cộng lượt chọn nan của ca X
    //   • thẻ không ghi ca → cộng MỌI lượt không ghi ca
    const wantShift = shiftIdx == null ? 0 : (Number(shiftIdx) >= 0 && Number(shiftIdx) <= 1 ? Number(shiftIdx) : 0);
    const hit = [];
    let otherQty = 0;
    src.forEach(x => {
      if (!x || x.external || x.baothoId !== rec.id) return;
      if (chonNanShiftKeyOf(x) === wantShift) hit.push(x);
      else otherQty += Number(x.quantity) || 0;
    });
    if (!hit.length) return { official: null, otherQty };
    let qty = 0, volume = 0;
    const byClass = { A: 0, A1: 0, B: 0, reject: 0 };
    hit.forEach(x => {
      const q = Number(x.quantity) || 0;
      qty += q;
      // Thể tích CHÍNH XÁC của từng lượt chọn (đã lưu) — không dùng trung bình
      volume += Number.isFinite(Number(x.volume)) ? (Number(x.volume) || 0) : q * (Number(x.unitVol) || 0);
      if (byClass[x.cls] != null) byClass[x.cls] += q;
    });
    return { official: { qty, volume, records: hit.length, byClass, source: 'chonnan' }, otherQty };
  }
  function chonNanQtyOf(rec, shiftIdx) {
    return chonNanQtySplitOf(rec, shiftIdx).official;
  }
  // Số lượng thanh tự động của 1 lượt chạy máy: { qty|null, volume|null, records, source }
  function baoThoQtyOf(rec) {
    // GIAI ĐOẠN 2: lượt Bào Thô ghi CA → CHỈ cộng số thanh của lượt Chọn Nan
    // CÙNG CA (lượt chọn nan không ghi ca chỉ tính khi lượt bào thô cũng không ghi ca)
    const rn = rec ? Number(rec.shiftIdx) : NaN;
    const shiftIdx = rec && rec.shiftIdx != null && rec.shiftIdx !== '' && Number.isFinite(rn) ? (rn >= 0 && rn <= 1 ? rn : 0) : 0;
    const { official, otherQty } = chonNanQtySplitOf(rec, shiftIdx);
    if (official) return Object.assign({}, official, { otherQty });
    return { qty: null, volume: null, records: 0, source: 'none', otherQty };
  }
  // THỂ TÍCH QUY ĐỔI (m³) của 1 lượt chạy máy:
  //   • Có số liệu Chọn Nan Thô → TỔNG thể tích chính xác của các lượt chọn nan
  //   • Chưa có → null (thẻ hiện "Chờ Chọn Nan Thô")
  function baoThoVolumeOf(rec, qOpt) {
    const q = qOpt || baoThoQtyOf(rec);
    if (q.qty == null) return null;
    if (q.volume != null) return Math.round(q.volume * 10000) / 10000;
    const unit = baoThoUnitVolAvg(rec);
    if (unit == null) return null;
    return Math.round(q.qty * unit * 10000) / 10000;
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT BÀO THÔ (thanh/giờ) THEO TỪNG THÁNG ───
  // Người quản lý đặt riêng cho từng tháng (VD tháng 9 = 900 thanh/giờ) —
  // nguồn cho cột "Hiệu suất" của thẻ ngày Chạy Máy Bào Thô.
  // ─── POPUP "ĐỊNH MỨC" CỦA 6 THẺ CÔNG ĐOẠN (nút nằm TRONG form nhập) ──
  // ánh xạ nút mở → id popup · id đóng (btn-close-<popup>)
  const X2_RATE_POPUPS = {
    'btn-x2-blg-rate': 'modal-x2-blg-rate',
    'btn-x2-cut-rate': 'modal-x2-cut-rate',
    'btn-x2-ong-rate': 'modal-x2-ong-rate',
    'btn-x2-bt-rate': 'modal-x2-bt-rate',
    'btn-x2-cn-rate': 'modal-x2-cn-rate',
    'btn-x2-epv-rate': 'modal-x2-epv-rate',
    'btn-x2-bl-rate': 'modal-x2-bl-rate',
    'btn-x2-cv-rate': 'modal-x2-cv-rate',
    'btn-x2-bv-rate': 'modal-x2-bv-rate'
  };
  function openX2RatePopup(popupId) {
    if (!requireRatePermission()) return false; // CHỈ admin mở bảng định mức
    const m = document.getElementById(popupId);
    if (!m) return false;
    m.classList.add('show');
    return true;
  }
  function closeX2RatePopup(popupId) {
    const m = document.getElementById(popupId);
    if (!m) return false;
    m.classList.remove('show');
    return true;
  }
  // Bấm nút "Định mức" trên form → mở popup tương ứng
  function onX2RateBtnClick(e) {
    const btn = e && e.target && e.target.closest ? e.target.closest('[data-x2-rate-popup]') : null;
    if (!btn) return false;
    openX2RatePopup(btn.getAttribute('data-x2-rate-popup'));
    return true;
  }

  function loadX2BaoThoRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_BAO_THO_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2BaoThoRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2BaoThoRates = {}; }
    } else {
      state.x2BaoThoRates = {};
    }
  }

  function saveX2BaoThoRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_BAO_THO_RATE, JSON.stringify(state.x2BaoThoRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // Định mức công suất bào thô của tháng chứa dateVal (thanh/giờ) — null nếu chưa đặt
  function baoThoRateOf(dateVal) {
    const key = String(dateVal || '').slice(0, 7);
    const v = Number((state.x2BaoThoRates || {})[key]);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  function handleX2BaoThoRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-bt-rate-month');
    const valEl = document.getElementById('x2-bt-rate-value');
    const month = String((monthEl && monthEl.value) || '').trim();
    const v = Number((valEl && valEl.value) || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(v) || v <= 0) { showToast('Định mức công suất phải là số thanh/giờ lớn hơn 0!', 'error'); return; }
    (state.x2BaoThoRates = state.x2BaoThoRates || {})[month] = v;
    saveX2BaoThoRates();
    renderX2BaoThoRateBar();
    renderX2BaoThoTable(); // cột Hiệu suất tự cập nhật
    showToast(`Đã lưu định mức bào thô ${fmtThanh(v)} thanh/giờ cho tháng ${month.slice(5)}!`, 'success');
  }

  // Thanh ĐỊNH MỨC (thanh/giờ): chọn tháng + chip tháng ĐÃ ĐẶT (bấm để nạp lại)
  function renderX2BaoThoRateBar() {
    const selEl = document.getElementById('x2-bt-rate-month');
    const valInput = document.getElementById('x2-bt-rate-value');
    if (!selEl) return;
    const months = new Set([
      ...(state.xuong2BaoThoRecords || []).map(r => String(r.date || '').slice(0, 7)),
      ...Object.keys(state.x2BaoThoRates || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    const curMonth = selEl.value || new Date().toISOString().slice(0, 7);
    const list = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a));
    selEl.innerHTML = list
      .map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    selEl.value = months.has(curMonth) ? curMonth : list[0] || '';
    if (valInput) {
      const v = Number((state.x2BaoThoRates || {})[selEl.value]);
      valInput.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x2-bt-rate-chips');
    if (chips) {
      const keys = Object.keys(state.x2BaoThoRates || {})
        .filter(k => Number(state.x2BaoThoRates[k]) > 0)
        .sort((a, b) => b.localeCompare(a));
      chips.innerHTML = keys.map(k => `<button type="button" class="x2-rate-chip" data-x2-bt-rate="${escapeHTML(k)}" title="Bấm để nạp định mức tháng này vào ô nhập để sửa lại">T${Number(k.slice(5))} = ${fmtThanh(state.x2BaoThoRates[k])} thanh/h</button>`).join('');
    }
    initLucide();
  }

  // ─── NẠP / LƯU DỮ LIỆU CHẠY MÁY BÀO THÔ ──────────────────────
  function loadXuong2BaoTho() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG2_BAO_THO);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.xuong2BaoThoRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.xuong2BaoThoRecords = []; }
    } else {
      state.xuong2BaoThoRecords = [];
    }
  }

  function saveXuong2BaoTho() {
    try {
      localStorage.setItem(STORAGE_KEY_XUONG2_BAO_THO, JSON.stringify(state.xuong2BaoThoRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
    }
    logDataChange(['xuong2BaoThoRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
  }

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT CHẠY MÁY BÀO THÔ ─────────────
  // Link SỐNG tới lô đã bổ (lượt Bổ Ống): NCC/loại NL/KL ống bổ đạt luôn theo dữ
  // liệu hiện tại; lượt bổ đã bị xóa → dùng snapshot đã lưu khi ghi nhận.
  // LƯỢT CHỌN NHIỀU LÔ (boOngIds): NCC gộp "NCC A + NCC B" · loại NL gộp ·
  // KL ống bổ = TỔNG các lô · ngày bổ = ngày SỚM NHẤT trong các lô đã chọn.
  function baoThoDisplay(r) {
    const ids = baoThoLotIdsOf(r);
    const lots = ids.map(boOngLotOf).filter(Boolean);   // lô còn sống (đã xóa → bỏ)
    const lotDs = lots.map(boOngDisplay);
    const joinUniq = arr => [...new Set(arr.map(s => String(s || '').trim()).filter(Boolean))].join(' + ');
    const multi = lotDs.length > 1;
    const boDate = lotDs.length
      ? lotDs.map(d => d.date).filter(Boolean).sort()[0] || ''
      : '';
    const klOngBo = lotDs.reduce((s, d) => s + (Number(d.klOngBo) || 0), 0);
    const combos = baoThoCombos(r);
    const q = baoThoQtyOf(r);
    // Người chạy máy + giờ chạy: SỐNG từ Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot.
    // GIAI ĐOẠN 2: lượt ghi CA → CHỈ lấy người + giờ của ca đó.
    const shiftIdx = (r.shiftIdx == null || r.shiftIdx === '') ? null : Number(r.shiftIdx);
    const live = posAssignmentsOf(r.date || '', isBaoThoPos, shiftIdx);
    const { workerRows, workHours, workHoursHC, workHoursTC } = x2LiveWorkerInfo(live, r);
    // Công suất thực tế (thanh/h) = tổng số thanh ÷ tổng giờ chạy máy
    const cap = (q.qty != null && workHours > 0) ? q.qty / workHours : null;
    // Có lô còn sống → tính SỐNG (gộp NCC/loại NL, cộng tổng KL); tất cả đã bị
    // xóa → dùng snapshot đã lưu khi ghi nhận.
    const liveOk = lotDs.length > 0;
    const cutDates = lotDs.map(d => d.cutDate).filter(Boolean).sort();
    return {
      date: r.date || '',
      materialType: liveOk ? joinUniq(lotDs.map(d => d.materialType)) : (r.materialType || ''),
      supplier: liveOk ? joinUniq(lotDs.map(d => d.supplier)) : (r.supplier || ''),
      boDate: liveOk ? (boDate || (r.boDate || '')) : (r.boDate || ''),
      cutDate: liveOk ? (cutDates[0] || '') : (r.cutDate || ''),
      klOngBo: liveOk ? klOngBo : (Number(r.klOngBo) || 0),
      lotCount: Math.max(lotDs.length, ids.length ? ids.length : 1),   // số lô trong lượt
      lotMulti: multi,                                                  // lượt chọn NHIỀU lô
      daiText: r.daiText || '', rongText: r.rongText || '', dayText: r.dayText || '',
      combos,
      unitVolAvg: baoThoUnitVolAvg(r),
      qty: q.qty, qtySource: q.source, qtyRecords: q.records,
      volume: baoThoVolumeOf(r, q),
      cap,
      shiftIdx,                    // ca của lượt (null = cả ngày / chưa rõ ca)
      workerRows,
      workHours,
      workHoursHC,
      workHoursTC
    };
  }

  // Chuỗi mô tả kích thước 1 tổ hợp: "1250 × 80 × 12"
  const comboLabel = c => `${Number(c.d)} × ${Number(c.r)} × ${Number(c.t)}`;

  // ─── SỐ LƯỢNG THANH hiển thị (chờ Chọn Nan Thô khi chưa có nguồn) ──
  function qtyCellHtml(d) {
    if (d.qty == null) {
      return `<span class="x2-qty-pending" title="Số lượng thanh lấy TỰ ĐỘNG từ công đoạn CHỌN NAN THÔ (theo kích thước Dài × Rộng × Dày) — công đoạn đó chưa có dữ liệu"><i data-lucide="hourglass"></i> Chờ Chọn Nan Thô</span>`;
    }
    const src = d.qtySource === 'chonnan'
      ? `từ ${d.qtyRecords} dòng chọn nan thô`
      : 'tự động';
    return `<strong>${fmtThanh(d.qty)}</strong> <small style="color:var(--text-muted);">thanh</small>
      <div class="x2-row-note" title="Số thanh lấy tự động theo kích thước">${escapeHTML(src)}</div>`;
  }

  // ─── FORM GHI NHẬN LƯỢT CHẠY MÁY BÀO THÔ ─────────────────────
  // Ô chọn = LÔ ĐÃ BỔ (từ công đoạn Bổ Ống) — CHỌN ĐƯỢC NHIỀU LÔ cho 1 lượt
  // chạy (select multiple + 2 nút Chọn tất cả / Bỏ chọn). Nhãn hiện đủ Loại NL ·
  // NCC · ngày bổ · KL ống bổ đạt + số lượt đã chạy.
  // Lấy danh sách lô ĐANG CHỌN — đọc selectedOptions (trình duyệt thật);
  // stub/test không có selectedOptions → fallback về sel.value (1 lô).
  function baoThoPickedIds() {
    const sel = document.getElementById('x2-bao-tho-lot');
    if (!sel) return [];
    if (sel.selectedOptions && sel.selectedOptions.length) {
      return Array.from(sel.selectedOptions).map(o => (o ? o.value : '')).filter(Boolean);
    }
    return sel.value ? [sel.value] : [];
  }
  // Đánh dấu chọn lại các lô theo mảng id (dùng khi nạp lại danh sách / sửa lượt)
  function setBaoThoPicked(ids) {
    const want = new Set((ids || []).filter(Boolean));
    const sel = document.getElementById('x2-bao-tho-lot');
    if (!sel) return;
    if (sel.options && sel.options.length) {
      for (const o of sel.options) o.selected = want.has(o.value);
    } else {
      sel.value = ids && ids.length ? ids[0] : ''; // stub/test: ghi thẳng giá trị
    }
    state.x2BaoThoPicked = [...want];
  }
  // Nút "Chọn tất cả" / "Bỏ chọn" dưới ô chọn lô
  function baoThoLotSelectAll() {
    const sel = document.getElementById('x2-bao-tho-lot');
    if (sel && sel.options) for (const o of sel.options) o.selected = true;
    updateXuong2BaoThoLinked();
  }
  function baoThoLotSelectNone() {
    const sel = document.getElementById('x2-bao-tho-lot');
    if (sel && sel.options) for (const o of sel.options) o.selected = false;
    state.x2BaoThoPicked = [];
    updateXuong2BaoThoLinked();
  }

  function fillXuong2BaoThoOptions() {
    const sel = document.getElementById('x2-bao-tho-lot');
    if (!sel) return;
    // GIỮ lựa chọn đang có qua lần vẽ lại (state → nếu rỗng thì đọc từ DOM)
    const keep = new Set((state.x2BaoThoPicked && state.x2BaoThoPicked.length)
      ? state.x2BaoThoPicked : baoThoPickedIds());
    const editing = state.x2BaoThoEditId
      ? (state.xuong2BaoThoRecords || []).find(r => r.id === state.x2BaoThoEditId)
      : null;
    const editId = editing ? editing.id : null;
    const lots = boOngLotList().map(bo => {
      const d = boOngDisplay(bo);
      const runs = baoThoRunsOf(bo.id, editId);
      const runTxt = runs > 0 ? ` · đã chạy ${runs} lượt` : '';
      const selAttr = keep.has(bo.id) ? ' selected' : '';
      return `<option value="${escapeHTML(bo.id)}"${selAttr}>${escapeHTML(d.materialType || 'Lô ống')} · NCC ${escapeHTML(d.supplier || '—')} · bổ ${formatDateDDMMYY(bo.date)} · ống bổ ${fmtKg(d.klOngBo)} kg${escapeHTML(runTxt)}</option>`;
    });
    let html = lots.join('');
    if (!html) html = `<option value="">— Chưa có lô đã bổ (ghi lượt ở thẻ Bổ Ống trước) —</option>`;
    sel.innerHTML = html;
    state.x2BaoThoPicked = [...keep];
    updateXuong2BaoThoLinked();
    // Ô CA (Giai đoạn 2): hiện khi bộ phận để "Làm ca" + gợi ý ca theo bố trí ngày
    syncX2ShiftField('x2-bao-tho-shift', 'Xưởng 2', (document.getElementById('x2-bao-tho-date') || {}).value || '', isBaoThoPos);
  }

  // Đổi lô đã bổ: điền sẵn NGÀY theo NGÀY BỔ SỚM NHẤT trong các lô đang chọn
  // (ghi mới) + vẽ ô kích thước tự tính (gồm TỔNG KL ống bổ của các lô đã chọn)
  function updateXuong2BaoThoLinked() {
    state.x2BaoThoPicked = baoThoPickedIds();
    const boDates = state.x2BaoThoPicked.map(id => boOngLotOf(id)).filter(Boolean)
      .map(b => b.date).filter(Boolean).sort();
    if (!state.x2BaoThoEditId && boDates.length) {
      const d = document.getElementById('x2-bao-tho-date');
      if (d && !d.value) d.value = boDates[0];
    }
    renderX2BaoThoCalc();
  }

  // Ô TỰ TÍNH: số lô đã chọn + TỔNG KL ống bổ (kg) · số tổ hợp kích thước ·
  // thể tích quy đổi 1 thanh (m³) · số lượng (chờ Chọn Nan Thô)
  function renderX2BaoThoCalc() {
    const box = document.getElementById('x2-bao-tho-calc');
    if (!box) return;
    const picks = (state.x2BaoThoPicked && state.x2BaoThoPicked.length)
      ? state.x2BaoThoPicked : baoThoPickedIds();
    const lotDs = picks.map(boOngLotOf).filter(Boolean).map(boOngDisplay);
    const totOng = lotDs.reduce((s, d) => s + (Number(d.klOngBo) || 0), 0);
    const lotItem = `<span class="x2-ong-calc-item x2-ong-calc-bo" title="TỔNG KL ống bổ đạt của CÁC LÔ đã chọn trong lượt này — chọn nhiều lô thì CỘNG TỔNG các lô"><span class="x2-ong-calc-label">Lô đã chọn:</span><strong>${picks.length} lô · ${fmtKg(totOng)} kg</strong></span>`;
    const dais = parseDimList((document.getElementById('x2-bao-tho-dai') || {}).value);
    const pairs = baoThoWidthThicknessPairsFromForm();
    const combos = baoThoCombosFromPairs(dais, pairs);
    if (!combos.length) {
      box.innerHTML = `${lotItem}<span class="x2-ong-calc-label">Nhập Dài, Rộng và Dày tương ứng cho từng Rộng</span>`;
      return;
    }
    const unit = Math.round((combos.reduce((s, c) => s + c.unitVol, 0) / combos.length) * 10000) / 10000;
    const tooMany = combos.length > BAO_THO_MAX_COMBOS;
    const missingWidths = pairs.filter(pair => !pair.thicknesses.length).map(pair => pair.width);
    box.innerHTML = `${lotItem}
      <span class="x2-ong-calc-item x2-ong-calc-in" title="Số tổ hợp = số Dài × tổng số Dày đã nhập trong các ô Rộng tương ứng"><span class="x2-ong-calc-label">Tổ hợp kích thước:</span><strong style="${tooMany ? 'color:#dc2626;' : ''}">${combos.length}</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-bo" title="Thể tích quy đổi TRUNG BÌNH 1 thanh = Dài × Rộng × Dày (mm) ÷ 1 tỷ"><span class="x2-ong-calc-label">Thể tích 1 thanh (TB):</span><strong>${unit.toFixed(4)} m³</strong></span>
      <span class="x2-ong-calc-item x2-ong-calc-after" title="Số lượng thanh lấy TỰ ĐỘNG từ công đoạn Chọn Nan Thô (chưa có dữ liệu)"><span class="x2-ong-calc-label">Số lượng:</span><strong>chờ Chọn Nan Thô</strong></span>
      ${missingWidths.length ? `<span class="x2-ong-calc-label" style="color:#dc2626;">Còn thiếu Dày cho Rộng ${missingWidths.map(escapeHTML).join(', ')} mm</span>` : ''}`;
  }

  function resetXuong2BaoThoForm() {
    state.x2BaoThoEditId = null;
    state.x2BaoThoPicked = [];          // bỏ hết lô đang chọn
    ['x2-bao-tho-dai', 'x2-bao-tho-rong'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    syncX2BaoThoThicknessInputs();
    const d = document.getElementById('x2-bao-tho-date');
    if (d) d.value = '';
    const sh = document.getElementById('x2-bao-tho-shift');
    if (sh) sh.value = '0';          // về ghi mới → mặc định Ca ngày
    const sel = document.getElementById('x2-bao-tho-lot');
    if (sel) {
      if (sel.options) for (const o of sel.options) o.selected = false;
      sel.value = '';
    }
    fillXuong2BaoThoOptions();
    syncX2BaoThoEditBanner();
  }
  // ─── LƯU FORM CHẠY MÁY BÀO THÔ (THÊM / SỬA) ──────────────────
  function handleXuong2BaoThoSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    const boIds = baoThoPickedIds();                       // CHỌN ĐƯỢC NHIỀU lô
    const lots = boIds.map(boOngLotOf).filter(Boolean);
    if (!lots.length) { showToast('Hãy chọn ít nhất 1 LÔ ĐÃ BỔ (từ công đoạn Bổ Ống)!', 'error'); return; }

    const dateVal = (document.getElementById('x2-bao-tho-date') || {}).value || '';
    if (!dateVal) { showToast('Ngày chạy máy không được để trống!', 'error'); return; }

    // LOẠI NAN: Dài × các cặp Rộng-Dày; mỗi ô Dày có thể chứa nhiều giá trị
    const dais   = parseDimList((document.getElementById('x2-bao-tho-dai')  || {}).value);
    const widthThicknessPairs = baoThoWidthThicknessPairsFromForm();
    const rongs = widthThicknessPairs.map(pair => pair.width);
    if (!dais.length || !widthThicknessPairs.length) {
      showToast('Nhập đủ Dài và Rộng (mm) của loại nan!', 'error');
      return;
    }
    const missingWidths = widthThicknessPairs.filter(pair => !pair.thicknesses.length).map(pair => pair.width);
    if (missingWidths.length) {
      showToast(`Nhập Dày cho từng Rộng (còn thiếu: ${missingWidths.join(', ')} mm)!`, 'error');
      return;
    }
    const thicks = parseDimList(widthThicknessPairs.flatMap(pair => pair.thicknesses).join(','));
    const nCombo = dais.length * widthThicknessPairs.reduce((sum, pair) => sum + pair.thicknesses.length, 0);
    if (nCombo > BAO_THO_MAX_COMBOS) {
      showToast(`Quá nhiều tổ hợp kích thước (${nCombo}) — kiểm tra lại các ô Dài/Rộng/Dày!`, 'error');
      return;
    }
    // NGƯỜI CHẠY MÁY + THỜI GIAN: TỰ ĐỘNG từ Bảng bố trí Nhân Sự (vị trí "Bào thô")
    // GIAI ĐOẠN 2: nếu lượt ghi CA → snapshot CHỈ lấy người + giờ của ca đó.
    const shiftIdx = x2ShiftValueOf('x2-bao-tho-shift');
    const snap = hrBaoThoSnapshot(dateVal, shiftIdx);
    // Gộp THÔNG TIN CÁC LÔ: NCC "Nhà A + Nhà B" · loại NL gộp · KL ống bổ = TỔNG
    const lotDs = lots.map(boOngDisplay);
    const joinUniq = arr => [...new Set(arr.map(s => String(s || '').trim()).filter(Boolean))].join(' + ');
    const dates = lotDs.map(d => d.date).filter(Boolean).sort();
    const cutDates = lotDs.map(d => d.cutDate).filter(Boolean).sort();
    const payload = {
      boOngId: lots[0].id,            // lô ĐẦU (giữ tên trường cũ — dữ liệu cũ vẫn đọc được)
      boOngIds: lots.map(l => l.id),   // MỌI lô đã chọn trong lượt chạy này
      materialId: lots[0].materialId || '',
      materialType: joinUniq(lotDs.map(d => d.materialType)),
      supplier: joinUniq(lotDs.map(d => d.supplier)),   // "Nhà Tế + Nhà Trung"
      boDate: dates[0] || '',          // ngày bổ SỚM NHẤT trong các lô đã chọn
      cutDate: cutDates[0] || '',
      klOngBo: lotDs.reduce((s, d) => s + (Number(d.klOngBo) || 0), 0), // TỔNG KL ống bổ
      date: dateVal,
      week: materialWeekLabel(dateVal),
      shiftIdx,                    // GIAI ĐOẠN 2: ca của lượt (null = cả ngày/chưa rõ ca)
      daiText:  String((document.getElementById('x2-bao-tho-dai')  || {}).value || '').trim(),
      rongText: String((document.getElementById('x2-bao-tho-rong') || {}).value || '').trim(),
      dayText: thicks.join(','),
      dais, rongs, thicks,
      widthThicknessPairs: widthThicknessPairs.map(pair => ({
        width: pair.width,
        thicknesses: [...pair.thicknesses]
      })),
      worker: snap.worker, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC
    };

    if (state.x2BaoThoEditId) {
      const rec = (state.xuong2BaoThoRecords || []).find(r => r.id === state.x2BaoThoEditId);
      if (!rec) { showToast('Không tìm thấy lượt chạy máy cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong2BaoTho();
      showToast('Đã cập nhật lượt chạy máy bào thô!', 'success');
    } else {
      (state.xuong2BaoThoRecords = state.xuong2BaoThoRecords || []).push({
        id: 'x2bt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong2BaoTho();
      showToast('Đã ghi lượt chạy máy bào thô!', 'success');
      x2ShiftEmptyToast('x2-bao-tho-shift');   // nhắc nhẹ nếu chưa ghi ca (không chặn)
    }
    resetXuong2BaoThoForm();
    renderX2BaoThoCard();
  }

  // ─── SỬA / XÓA LƯỢT CHẠY MÁY (bảng lịch sử) ──────────────────
  function editXuong2BaoTho(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BaoThoRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x2BaoThoEditId = id;
    // Nạp lại CẢ MẢNG lô của lượt (dữ liệu cũ chỉ có boOngId đơn → mảng 1 phần tử)
    state.x2BaoThoPicked = baoThoLotIdsOf(rec);
    fillXuong2BaoThoOptions();
    setBaoThoPicked(baoThoLotIdsOf(rec));
    const d = document.getElementById('x2-bao-tho-date');
    if (d) d.value = rec.date || '';
    // Ô CA của lượt (Giai đoạn 2): nạp lại đúng ca đã ghi
    syncX2ShiftField('x2-bao-tho-shift', 'Xưởng 2', rec.date || '', isBaoThoPos);
    const shEl = document.getElementById('x2-bao-tho-shift');
    if (shEl) shEl.value = (rec.shiftIdx == null) ? '0' : String(rec.shiftIdx);
    const widthText = rec.rongText || (rec.rongs || []).join(',');
    const fields = { 'x2-bao-tho-dai': rec.daiText, 'x2-bao-tho-rong': widthText };
    Object.keys(fields).forEach(fid => {
      const el = document.getElementById(fid);
      if (el) el.value = fields[fid] || '';
    });
    const widthThicknessValues = {};
    if (Array.isArray(rec.widthThicknessPairs) && rec.widthThicknessPairs.length) {
      rec.widthThicknessPairs.forEach(pair => {
        widthThicknessValues[String(pair.width)] = (pair.thicknesses || []).join(',');
      });
    } else {
      const legacyThicknessText = rec.dayText || (rec.thicks || []).join(',');
      parseDimList(widthText, true).forEach(width => {
        widthThicknessValues[String(width)] = legacyThicknessText;
      });
    }
    syncX2BaoThoThicknessInputs(widthThicknessValues);
    renderX2BaoThoCalc();
    syncX2BaoThoEditBanner();
  }

  function deleteXuong2BaoTho(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong2BaoThoRecords || []).find(r => r.id === id);
    if (!rec) return;
    const d = baoThoDisplay(rec);
    if (!confirm(`Xóa lượt chạy máy bào thô ngày ${formatDateDDMMYY(rec.date)} (lô ${d.materialType || '—'} · NCC ${d.supplier || '—'})?`)) return;
    trackDeleted('xuong2BaoThoRecords', id); // tombstone: không bị mây/máy khác hồi sinh
    state.xuong2BaoThoRecords = (state.xuong2BaoThoRecords || []).filter(r => r.id !== id);
    if (state.x2BaoThoEditId === id) resetXuong2BaoThoForm();
    saveXuong2BaoTho();
    renderX2BaoThoCard();
    showToast('Đã xóa lượt chạy máy bào thô!', 'success');
  }

  function syncX2BaoThoEditBanner() {
    const banner = document.getElementById('x2-bao-tho-edit-banner');
    if (!banner) return;
    const txt = document.getElementById('x2-bao-tho-edit-text');
    if (state.x2BaoThoEditId) {
      const rec = (state.xuong2BaoThoRecords || []).find(r => r.id === state.x2BaoThoEditId);
      if (txt) {
        txt.textContent = rec
          ? `Đang sửa lượt chạy máy ngày ${formatDateDDMMYY(rec.date)} — bấm "Lưu Lượt Chạy Máy" hoặc "Làm Mới Form" để thoát.`
          : 'Đang sửa lượt chạy máy bào thô.';
      }
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }

  // Thu gọn / mở rộng BẢNG LỊCH SỬ chạy máy (form vẫn hiện để tiếp tục nhập)
  function toggleX2BaoThoTable() {
    const wrap = document.getElementById('x2-bt-table-wrap');
    if (!wrap) return;
    wrap.classList.toggle('x2-cut-collapsed');
    initLucide();
  }

  // ─── THỐNG KÊ NHANH CỦA VỊ TRÍ CHẠY MÁY BÀO THÔ ──────────────
  function renderX2BaoThoStats() {
    const box = document.getElementById('x2-bt-stats');
    if (!box) return;
    const disp = (state.xuong2BaoThoRecords || []).map(baoThoDisplay);
    const known = disp.filter(d => d.qty != null);
    const haveQty = known.length > 0;
    const totalQty = known.reduce((s, d) => s + d.qty, 0);
    const totalVol = known.reduce((s, d) => s + (d.volume || 0), 0);
    const totalHours = disp.reduce((s, d) => s + (d.workHours || 0), 0);
    const capAvg = (haveQty && totalHours > 0) ? totalQty / totalHours : null;
    box.innerHTML = `
      <div class="material-stat">
        <span class="material-stat-value">${disp.length}</span>
        <span class="material-stat-label">Lượt chạy máy</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${haveQty ? fmtThanh(totalQty) : '—'}</span>
        <span class="material-stat-label">Tổng số thanh${haveQty ? '' : ' (chờ Chọn Nan Thô)'}</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${haveQty ? totalVol.toFixed(4) : '—'}</span>
        <span class="material-stat-label">Thể tích quy đổi (m³)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${fmtRatio(totalHours)}</span>
        <span class="material-stat-label">Tổng giờ chạy máy</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${capAvg == null ? '—' : `${fmtThanh(capAvg)}`}</span>
        <span class="material-stat-label">Công suất TB (thanh/h)</span>
      </div>`;
  }

  // ─── BẢNG LỊCH SỬ CHẠY MÁY BÀO THÔ — NHÓM THEO NGÀY (thẻ ngày) ──
  // ĐẦU THẺ (nội dung CHUNG của ngày): Ngày · Người chạy máy (tự động từ Bảng bố
  // trí Nhân Sự) · Thời gian (giờ HC/TC) · Công suất (thanh/h) · Hiệu suất.
  // TRONG THẺ (nội dung RIÊNG từng nhánh): Loại nan (các tổ hợp Dài×Rộng×Dày) ·
  // Số lượng thanh (tự động theo kích thước) · Thể tích quy đổi (m³).
  //   Công suất thực tế = TỔNG SỐ THANH ÷ tổng giờ chạy máy (thanh/h)
  //   Hiệu suất = Công suất thực tế ÷ Định mức bào thô của tháng (thanh/h)
  function renderX2BaoThoTable() {
    const box = document.getElementById('x2-bt-day-cards');
    if (!box) return;
    const list = [...(state.xuong2BaoThoRecords || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    const countEl = document.getElementById('x2-bt-table-count');
    if (countEl) countEl.textContent = list.length ? `${list.length} lượt chạy máy` : '';
    if (!list.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="cog"></i>
          <div>Chưa có lượt chạy máy nào.<br>Chọn <strong>Lô Đã Bổ</strong> + khai báo <strong>Dài / Rộng / Dày</strong> ở form trên rồi bấm <strong>Lưu Lượt Chạy Máy</strong>.<br><span style="font-size:0.72rem;">Số lượng thanh + thể tích quy đổi sẽ tự lấy từ công đoạn Chọn Nan Thô.</span></div>
        </div>`;
      initLucide();
      return;
    }
    // GIAI ĐOẠN 2: gom theo (NGÀY, CA) — mỗi ca 1 THẺ NGÀY riêng + bảng so sánh 2 ca
    const { groups, cmpByDate } = x2DayShiftGroups(list, baoThoDisplay, (r, d) => d.qty, { rateOf: baoThoRateOf, incKey: 'baotho' });
    let html = '';
    for (const g of groups) {
      const date = g.date;
      const shiftIdx = g.shiftIdx;
      const rows = g.rows;
      const first = g.first;                    // thông tin CHUNG của (ngày, ca)
      let totalQty = 0, allQtyKnown = true;
      const rowsHtml = rows.map((r, i) => {
        const d = g.dsp[i];
        if (d.qty == null) allQtyKnown = false; else totalQty += d.qty;
        return baoThoRowHtml(r, d);
      }).join('');
      const hours = first.workHours || 0;                        // tổng giờ chạy máy (HC + TC)
      // Giờ SỰ CỐ CHO PHÉP được TRỪ khỏi giờ chạy máy khi tính CÔNG SUẤT → HIỆU SUẤT
      const hoursEff = stageEffHours('baotho', date, hours);
      const incH = stageIncidentOf('baotho', date);
      const cap = (allQtyKnown && hoursEff > 0) ? (totalQty / hoursEff) : null;
      const rate = baoThoRateOf(date);                           // định mức tháng (thanh/h)
      const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
      const effTxt = eff == null
        ? '<em style="color:var(--text-muted);">—</em>'
        : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
      const effTip = eff == null
        ? (allQtyKnown ? 'Chưa đặt Định mức công suất bào thô cho tháng này (hoặc giờ sự cố ≥ giờ chạy máy)' : 'Chờ số lượng thanh từ công đoạn Chọn Nan Thô')
        : `Hiệu suất = Công suất thực tế (${fmtThanh(cap)} thanh/h = ${fmtThanh(totalQty)} thanh ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ Định mức bào thô tháng ${Number(String(date).slice(5))} (${fmtThanh(rate)} thanh/h)`;
      const hcTxt = first.workHoursHC != null ? fmtRatio(first.workHoursHC) : '—';
      const tcTxt = first.workHoursTC != null ? fmtRatio(first.workHoursTC) : '—';
      const workers = first.workerRows.filter(x => x.name);
      const { main: workersMain, more: workersMore } = x2DayWorkersMainMore(workers, '<em style="color:var(--text-muted);">Chưa có bố trí vị trí Bào Thô</em>');
      // Cảnh báo TRUNG THỰC: còn thanh chọn nan của cùng lô nhưng KHÁC ca (không cộng vào ca này)
      const crossQty = rows.reduce((s, r) => s + (Number(baoThoQtyOf(r).otherQty) || 0), 0);
      const crossChip = crossQty > 0
        ? `<span class="x2-shift-cross" title="Lô của lượt này còn ${fmtThanh(crossQty)} thanh chọn nan ở CA KHÁC (hoặc chưa ghi ca) — KHÔNG cộng vào ca này. Để ô Ca của lượt Bào Thô trống (Cả ngày) nếu muốn cộng chung."><i data-lucide="alert-triangle"></i> ${fmtThanh(crossQty)} thanh chọn nan ở ca khác</span>`
        : '';
      const cmp = (shiftIdx != null) ? ((cmpByDate.get(date) || new Map()).get(shiftIdx) || null) : null;
      html += `
        <div class="x2-day-card" data-shift="${shiftIdx == null ? '' : shiftIdx}">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
            ${x2ShiftChipHtml(shiftIdx, 'Xưởng 2')}
            ${x2ShiftCmpChipHtml(cmp && cmp.cmp, 'Xưởng 2')}
            ${crossChip}
            <span class="x2-day-cutters" title="Người chạy máy — tự động từ Bảng bố trí vị trí 'Bào thô' (tab Nhân Sự) đúng ca">
              <i data-lucide="users"></i> ${workersMain} ${workersMore}
            </span>
            <span class="x2-day-hours" title="Thời gian ${shiftIdx == null ? 'trong ngày' : 'CỦA CA NÀY'} (từ tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC)">Thời gian: <span class="x2-hours-hc">${hcTxt}h HC</span><span class="x2-hours-tc">${tcTxt}h TC</span></span>
            <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất ${shiftIdx == null ? '' : 'CỦA CA NÀY '}= Tổng số thanh ${allQtyKnown ? `(${fmtThanh(totalQty)} thanh)` : '(chờ Chọn Nan Thô)'} ÷ giờ chạy máy hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${fmtGio(incH)}h sự cố` : ''})">Công suất: <strong>${cap != null ? `${fmtThanh(cap)} thanh/h` : '—'}</strong></span>
            <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">Hiệu suất: <strong>${effTxt}</strong></span>
            ${stageIncidentInputHtml('baotho', date)}
          </div>
          ${shiftIdx == null ? x2ShiftBlockOf(date, isBaoThoPos, 'Bào thô', { qty: (allQtyKnown ? totalQty : null), unit: 'thanh/h', rate, incH }) : ''}
          <table class="data-table x2-day-table">
            <thead>
              <tr>
                <th>Loại nan (Dài × Rộng × Dày)</th>
                <th class="text-right">Số lượng</th>
                <th class="text-right">Thể tích quy đổi</th>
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

  // 1 DÒNG NHÁNH của thẻ ngày: Loại nan (tổ hợp) · Số lượng · Thể tích quy đổi
  function baoThoRowHtml(r, d) {
    const combos = d.combos || [];
    const shown = combos.slice(0, 6);
    const chips = shown.map(c => `<span class="x2-nan-chip">${comboLabel(c)}</span>`).join('');
    const more = combos.length > shown.length
      ? `<span class="x2-nan-chip x2-nan-chip-more" title="Còn ${combos.length - shown.length} tổ hợp kích thước khác">+${combos.length - shown.length}</span>`
      : '';
    const unitTxt = d.unitVolAvg == null ? '' : `${d.unitVolAvg.toFixed(4)} m³/thanh`;
    // Nguồn: 1 lô = "Lô đã bổ <ngày>"; NHIỀU lô = "N lô đã bổ" + cộng tổng KL
    const srcNote = d.lotMulti
      ? `${d.lotCount} lô đã bổ ${formatDateDDMMYY(d.boDate)} · NCC ${escapeHTML(d.supplier || '—')} · ống bổ tổng ${fmtKg(d.klOngBo)} kg`
      : `Lô đã bổ ${formatDateDDMMYY(d.boDate)} · NCC ${escapeHTML(d.supplier || '—')} · ống bổ đạt ${fmtKg(d.klOngBo)} kg`;
    return `
      <tr class="x2-day-row" data-x2-bt-row="${escapeHTML(r.id)}">
        <td>
          <div class="x2-nan-chips" title="Dài × Rộng × Dày (mm) — nhiều giá trị cách nhau dấu phẩy">
            ${chips}${more}
          </div>
          <div class="x2-row-note">${srcNote}${unitTxt ? ` · ${unitTxt}` : ''}</div>
        </td>
        <td class="text-right">${qtyCellHtml(d)}</td>
        <td class="text-right">
          ${d.volume == null
            ? `<span class="x2-row-note" title="Thể tích quy đổi = số thanh × thể tích 1 thanh — chờ số lượng từ công đoạn Chọn Nan Thô">—</span>`
            : `<strong style="color:#0f766e;">${d.volume.toFixed(4)}</strong> <small style="color:var(--text-muted);">m³</small>`}
        </td>
        <td class="text-right">
          <button class="btn btn-icon btn-outline" title="Sửa" data-x2-bt-edit="${escapeHTML(r.id)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-icon btn-danger" title="Xóa" data-x2-bt-delete="${escapeHTML(r.id)}"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }

  // ─── RENDER BẢNG CHI TIẾT CHẠY MÁY BÀO THÔ ───────────────────
  function renderX2BaoThoCard() {
    fillXuong2BaoThoOptions();   // ô chọn lô đã bổ + ô kích thước tự tính
    renderX2BaoThoRateBar();     // định mức công suất bào thô theo tháng (thanh/h)
    renderX2BaoThoStats();
    renderX2BaoThoTable();       // thẻ ngày: đầu thẻ chung + các nhánh trong thẻ
    syncX2BaoThoEditBanner();
    updateXuong2CardCounts();
  }

  // ═══════════════════════════════════════════════════════════
  // VỊ TRÍ: CHỌN NAN THÔ — Xưởng 2 (thẻ launcher tab Công Đoạn)
  // ═══════════════════════════════════════════════════════════
  // Nguồn "lô": các lượt CHẠY MÁY BÀO THÔ (state.xuong2BaoThoRecords) — chọn theo
  // NGÀY BÀO THÔ; mỗi lượt chọn nan link 1 lô bào thô + 1 KÍCH THƯỚC (chọn từ
  // danh sách kích thước của lô đó, hoặc THÊM MỚI khi nan nhập ở ngoài công đoạn)
  // + PHÂN LOẠI (A / A1 – ít bọng cật / B – nhiều bọng cật / Loại hẳn) + SỐ LƯỢNG.
  //   • Lượt "thêm mới" (ngoài công đoạn) đánh dấu external = true → KHÔNG cộng
  //     vào tổng số thanh/thể tích của Chạy Máy Bào Thô.
  //   • NGƯỜI CHỌN NAN + THỜI GIAN tự động từ Bảng bố trí Nhân Sự (vị trí chứa
  //     "chọn nan" — Xưởng 2, đúng ngày; giờ tách HC/TC theo cửa sổ ca)
  //   • ĐỊNH MỨC CÔNG SUẤT theo THÁNG (THANH/GIỜ) → Hiệu suất
  //     = Công suất thực tế (thanh/h) ÷ Định mức
  // Dữ liệu: state.xuong2ChonNanThoRecords (localStorage + file + mây, tombstone).

  // ─── PHÂN LOẠI NAN (đúng thuật ngữ của xưởng) ─────────────────

export {
  parseDimList,
  syncX2BaoThoThicknessInputs,
  fmtThanh,
  unitVolOf,
  dimKeyOf,
  x2ChonNanLiveRecordsOf,
  chonNanQtyOf,
  baoThoQtyOf,
  X2_RATE_POPUPS,
  openX2RatePopup,
  closeX2RatePopup,
  loadX2BaoThoRates,
  baoThoRateOf,
  handleX2BaoThoRateSave,
  renderX2BaoThoRateBar,
  loadXuong2BaoTho,
  saveXuong2BaoTho,
  baoThoDisplay,
  comboLabel,
  baoThoPickedIds,
  baoThoLotSelectAll,
  baoThoLotSelectNone,
  fillXuong2BaoThoOptions,
  updateXuong2BaoThoLinked,
  renderX2BaoThoCalc,
  resetXuong2BaoThoForm,
  handleXuong2BaoThoSubmit,
  editXuong2BaoTho,
  deleteXuong2BaoTho,
  toggleX2BaoThoTable,
  renderX2BaoThoTable,
  renderX2BaoThoCard,
};