// js/xuong2/than-hoa-say.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { renderX2EpVanCard } from '../press.js';
import { STORAGE_KEY_X2_KANBAN_COLLAPSED, STORAGE_KEY_X2_SAY_FRAME, STORAGE_KEY_X2_SAY_RATE, STORAGE_KEY_X2_SAY_TIMES, STORAGE_KEY_X2_SAY_INCIDENT, STORAGE_KEY_X2_STAGE_INCIDENT, state } from '../state.js';
import { flagOn } from '../sys-settings.js';
import { escapeHTML, formatDateDDMMYY, incidentApprovedHoursOf, incidentReportStatsOf, showToast, stageIncidentKey } from '../utils.js';
import { renderKilnBoard } from '../kiln.js';
import { storageModule, normPosName, hrAssignmentsAt, posTimeStr, sumPosHoursSplit, x2ShiftCmpChipHtml, shiftMetaOf, posAssignmentsOf } from './core.js';
import { renderXuong2CutTable } from './cut-chon.js';
import { renderXuong2BoluongTable } from './boluong.js';
import { renderX2BoOngTable } from './bo-ong.js';
import { unitVolOf, renderX2BaoThoTable } from './bao-tho.js';
import { renderX2ChonNanTable } from './chon-nan-tho.js';
import { bulligNorm, renderX2BulligTable } from './bullig.js';
import { renderX2BaoTinhTable } from './bao-tinh.js';
import { renderX1CatOngTable, renderX1BocTable } from './xuong1.js';

  function isThanHoaPos(name) {
    const n = normPosName(name);
    // Vị trí "Than hóa" là chính; nới thêm "sấy" phòng khi nhà máy khai riêng
    // một vị trí cho công đoạn sấy (bỏ dấu nên "Sấy" → "say").
    return n.includes('than hoa') || n.includes('say');
  }
  function hrThanHoaAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isThanHoaPos); }

  // Mặc định 1 LẦN than hóa: PHÚT mỗi lần RIÊNG THEO LOẠI (Ván / Bullig — thời
  // gian 2 loại KHÁC NHAU; 1 lò có thể chứa cả 2 loại) + hệ số quy đổi m³ mỗi
  // lần (2 m³/lần — CHỈ dùng để gộp LÔ CŨ trước mốc SAY_NO_AUTO_FROM). Bullig
  // chưa khai số riêng → tạm bằng Ván tới khi nhập trong POPUP "Định mức".
  const SAY_RATE_DEFAULT = {
    s1: { van: 105, bullig: 105, m3: 2 },
    s2: { van: 50, bullig: 50, m3: 2 }
  };
  const sayRateGroup = stage => (stage === 'say2' ? 's2' : 's1');
  const fmtPhut = v => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const fmtM3   = v => (Number(v) || 0).toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
  const fmtGio  = v => (Number(v) || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum  = (v, d) => (Number(v) || 0).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });

  // Khóa LOẠI của lô/lần: 'bullig' hoặc 'van' — theo ô "Dùng Cho" của lô
  function sayTypeKeyOf(useFor) {
    return bulligNorm(useFor || '') === 'bullig' ? 'bullig' : 'van';
  }
  // Định mức của 1 THÁNG + công đoạn + LOẠI → { phut, m3, custom }
  // (custom = tháng đó đã được khai định mức riêng hay đang dùng mặc định)
  // Đọc được 3 DẠNG dữ liệu (tương thích dữ liệu cũ + máy khác tải mây về):
  //   • số thuần (bản rất cũ)             → hiểu là PHÚT mỗi lần (dùng chung 2 loại)
  //   • { phut, m3 }                      → phút dùng chung 2 loại
  //   • { van:{phut}, bullig:{phut}, m3 } → phút RIÊNG từng loại (dạng MỚI)
  function sayRateEntryOf(dateVal, stage, useFor) {
    const key = sayRateGroup(stage);
    const typeKey = sayTypeKeyOf(useFor);
    const defPhut = SAY_RATE_DEFAULT[key][typeKey];
    const defM3 = SAY_RATE_DEFAULT[key].m3;
    const g = ((state.x2SayRates || {})[key]) || {};
    const v = g[String(dateVal || '').slice(0, 7)];
    let phut = defPhut, m3 = defM3;
    if (typeof v === 'number') {
      if (v > 0) phut = v;
    } else if (v && typeof v === 'object') {
      if (v.van || v.bullig) {
        // Dạng MỚI: từng loại tự đọc — loại còn thiếu dùng MẶC ĐỊNH của loại đó
        const tv = (v[typeKey] && typeof v[typeKey] === 'object') ? v[typeKey] : null;
        if (tv && Number(tv.phut) > 0) phut = Number(tv.phut);
      } else if (Number(v.phut) > 0) {
        phut = Number(v.phut);
      }
      if (Number(v.m3) > 0) m3 = Number(v.m3);
    }
    return { phut, m3, custom: !!v };
  }
  // Số PHÚT của 1 lần than hóa THEO LOẠI (Ván / Bullig) của công đoạn + tháng
  // (không truyền useFor → hiểu là Ván)
  function sayMinutesPerCharge(dateVal, stage, useFor) { return sayRateEntryOf(dateVal, stage, useFor).phut; }
  // Số m³ quy đổi cho 1 lần than hóa (mặc định 2 m³/lần — số CHUNG của công đoạn,
  // không phân loại; chỉ còn dùng để tự gộp LÔ CŨ thành lần)
  function sayM3PerCharge(dateVal, stage) { return sayRateEntryOf(dateVal, stage, 'Ván').m3; }

  // Dọn định mức đã lưu: chấp nhận BẢN CŨ (số thuần = phút · { phut, m3 }) lẫn
  // bản MỚI ({ van:{phut}, bullig:{phut}, m3 }) — bản cũ chuyển thành phút RIÊNG
  // từng loại (cùng 1 số) + m³ giữ nguyên/mặc định.
  function loadX2SayRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_SAY_RATE);
    state.x2SayRates = { s1: {}, s2: {} };
    if (!raw) return;
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      ['s1', 's2'].forEach(k => {
        const g = (obj[k] && typeof obj[k] === 'object') ? obj[k] : {};
        const def = SAY_RATE_DEFAULT[k];
        const out = {};
        Object.keys(g).forEach(month => {
          if (!/^\d{4}-\d{2}$/.test(month)) return;
          const v = g[month];
          if (typeof v === 'number') {
            const phut = v > 0 ? v : def.van;
            out[month] = { van: { phut }, bullig: { phut }, m3: def.m3 };
          } else if (v && typeof v === 'object') {
            if (v.van || v.bullig) {
              const van = (v.van && typeof v.van === 'object') ? v.van : {};
              const bul = (v.bullig && typeof v.bullig === 'object') ? v.bullig : {};
              out[month] = {
                van: { phut: Number(van.phut) > 0 ? Number(van.phut) : def.van },
                bullig: { phut: Number(bul.phut) > 0 ? Number(bul.phut) : def.bullig },
                m3: Number(v.m3) > 0 ? Number(v.m3) : def.m3
              };
            } else {
              const phut = Number(v.phut) > 0 ? Number(v.phut) : def.van;
              out[month] = { van: { phut }, bullig: { phut }, m3: Number(v.m3) > 0 ? Number(v.m3) : def.m3 };
            }
          }
        });
        state.x2SayRates[k] = out;
      });
    } catch (e) {}
  }

  function saveX2SayRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_SAY_RATE, JSON.stringify(state.x2SayRates || { s1: {}, s2: {} }));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ── POPUP "ĐỊNH MỨC" — bảng theo THÁNG, 4 cột phút/lần riêng Ván/Bullig ──
  // (Sấy 1 · Ván / Sấy 1 · Bullig / Sấy 2 · Ván / Sấy 2 · Bullig; ô trống = mặc định)
  function openX2SayRateModal() {
    if (!requireRatePermission()) return; // CHỈ admin mở bảng định mức
    const modal = document.getElementById('modal-x2-say-rate');
    if (!modal) return;
    renderX2SayRateModal();
    modal.classList.add('show');
    initLucide();
  }
  function closeX2SayRateModal() {
    const modal = document.getElementById('modal-x2-say-rate');
    if (modal) modal.classList.remove('show');
  }
  // Danh sách tháng của bảng: tháng đã khai + tháng có lô vào sấy + 18 tháng gần nhất
  function sayRateMonthsList() {
    const months = new Set();
    ['s1', 's2'].forEach(k => Object.keys((state.x2SayRates || {})[k] || {}).forEach(m => months.add(m)));
    sayChargeRows().forEach(r => months.add(String(r.date || '').slice(0, 7)));
    const now = new Date();
    for (let i = 0; i < 18; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return [...months].filter(m => /^\d{4}-\d{2}$/.test(m)).sort((a, b) => b.localeCompare(a));
  }
  // 4 ô nhập của 1 hàng tháng (id: x2sr-<tháng>-<công đoạn>-<loại>)
  function sayRateRowInputs(month) {
    const g = id => document.getElementById(`x2sr-${month}-${id}`);
    return { s1van: g('s1-van'), s1bullig: g('s1-bullig'), s2van: g('s2-van'), s2bullig: g('s2-bullig') };
  }
  // Lưu 1 HÀNG (1 tháng): 4 ô phút/lần — trống = dùng mặc định của loại đó
  function handleX2SayRateRowSave(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Tháng không hợp lệ!', 'error'); return; }
    const inp = sayRateRowInputs(m);
    const readPhut = (el, def) => {
      const raw = String((el && el.value) || '').trim().replace(',', '.');
      if (raw === '') return def;
      const v = Number(raw);
      return (Number.isFinite(v) && v > 0) ? v : 0;
    };
    const s1v = readPhut(inp.s1van, SAY_RATE_DEFAULT.s1.van);
    const s1b = readPhut(inp.s1bullig, SAY_RATE_DEFAULT.s1.bullig);
    const s2v = readPhut(inp.s2van, SAY_RATE_DEFAULT.s2.van);
    const s2b = readPhut(inp.s2bullig, SAY_RATE_DEFAULT.s2.bullig);
    if (s1v <= 0 || s1b <= 0 || s2v <= 0 || s2b <= 0) {
      showToast('Số PHÚT mỗi lần than hóa phải lớn hơn 0 (hoặc để trống = dùng mặc định)!', 'error');
      return;
    }
    state.x2SayRates = state.x2SayRates || { s1: {}, s2: {} };
    state.x2SayRates.s1 = state.x2SayRates.s1 || {};
    state.x2SayRates.s2 = state.x2SayRates.s2 || {};
    // m³/lần giữ nguyên giá trị đang có của tháng (chỉnh riêng ở dòng "m³/lần (lô cũ)")
    const m3Of = (old, def) => (old && Number(old.m3) > 0) ? Number(old.m3) : def;
    state.x2SayRates.s1[m] = { van: { phut: s1v }, bullig: { phut: s1b }, m3: m3Of(state.x2SayRates.s1[m], SAY_RATE_DEFAULT.s1.m3) };
    state.x2SayRates.s2[m] = { van: { phut: s2v }, bullig: { phut: s2b }, m3: m3Of(state.x2SayRates.s2[m], SAY_RATE_DEFAULT.s2.m3) };
    saveX2SayRates();
    renderX2SayRateModal();
    renderX2SayRateChip();
    renderX2SayStats();
    showToast(`Đã lưu định mức tháng ${m.slice(5)}/${m.slice(0, 4)}: S1 V${fmtPhut(s1v)}/B${fmtPhut(s1b)}' · S2 V${fmtPhut(s2v)}/B${fmtPhut(s2b)}'.`, 'success');
  }
  // Khôi phục MẶC ĐỊNH cho 1 tháng (xóa khai báo của tháng đó)
  function handleX2SayRateRowReset(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    const has = !!(((state.x2SayRates || {}).s1 || {})[m] || ((state.x2SayRates || {}).s2 || {})[m]);
    if (!has) return;
    if (typeof confirm === 'function' && !confirm(`Khôi phục MẶC ĐỊNH định mức tháng ${m.slice(5)}/${m.slice(0, 4)}?`)) return;
    if (state.x2SayRates.s1) delete state.x2SayRates.s1[m];
    if (state.x2SayRates.s2) delete state.x2SayRates.s2[m];
    saveX2SayRates();
    renderX2SayRateModal();
    renderX2SayRateChip();
    renderX2SayStats();
    showToast(`Đã khôi phục mặc định định mức tháng ${m.slice(5)}/${m.slice(0, 4)}.`, 'info');
  }
  // Thêm 1 tháng mới vào bảng (tạo entry với giá trị mặc định để điền)
  function handleX2SayRateAddMonth() {
    if (!requireRatePermission()) return; // CHỈ admin được thêm tháng định mức
    const el = document.getElementById('x2sr-new-month');
    const m = String((el && el.value) || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Chưa chọn tháng để thêm!', 'error'); return; }
    state.x2SayRates = state.x2SayRates || { s1: {}, s2: {} };
    state.x2SayRates.s1 = state.x2SayRates.s1 || {};
    state.x2SayRates.s2 = state.x2SayRates.s2 || {};
    if (!state.x2SayRates.s1[m]) {
      state.x2SayRates.s1[m] = { van: { phut: SAY_RATE_DEFAULT.s1.van }, bullig: { phut: SAY_RATE_DEFAULT.s1.bullig }, m3: SAY_RATE_DEFAULT.s1.m3 };
      state.x2SayRates.s2[m] = { van: { phut: SAY_RATE_DEFAULT.s2.van }, bullig: { phut: SAY_RATE_DEFAULT.s2.bullig }, m3: SAY_RATE_DEFAULT.s2.m3 };
      saveX2SayRates();
    }
    renderX2SayRateModal();
    const first = document.getElementById(`x2sr-${m}-s1-van`);
    if (first) first.focus();
  }
  // Dòng "m³/lần (lô cũ)" — m³ là số CHUNG của công đoạn (không phân loại): chỉ
  // dùng để tự gộp các LÔ CŨ (trước 28/09/2026, không có mã mẻ) thành lần.
  // Điền giá trị m³/lần ĐANG DÙNG của tháng đang chọn vào 2 ô (đổi tháng → điền lại)
  // Vẽ BẢNG ĐỊNH MỨC trong popup: mỗi THÁNG 1 hàng — 4 ô phút/lần (trống = mặc định)
  function renderX2SayRateModal() {
    const tbody = document.getElementById('x2-say-rate-rows');
    if (!tbody) return;
    const months = sayRateMonthsList();
    const cell = (month, grp, typeKey) => {
      const stage = grp === 's1' ? 'say1' : 'say2';
      const cur = ((state.x2SayRates || {})[grp] || {})[month];
      const def = SAY_RATE_DEFAULT[grp][typeKey];
      const shown = cur ? sayRateEntryOf(month, stage, typeKey === 'bullig' ? 'Bullig' : 'Ván').phut : '';
      return `<td class="x2sr-cell"><input type="number" min="1" step="any" inputmode="decimal" class="x2sr-input" id="x2sr-${month}-${grp}-${typeKey}" value="${shown}" placeholder="mặc định ${def}" title="Phút/lần cho ${grp === 's1' ? 'Sấy 1' : 'Sấy 2'} · ${typeKey === 'bullig' ? 'Bullig' : 'Ván'} — trống = mặc định ${def}"></td>`;
    };
    tbody.innerHTML = months.map(m => {
      const custom = !!(((state.x2SayRates || {}).s1 || {})[m] || ((state.x2SayRates || {}).s2 || {})[m]);
      return `<tr${custom ? '' : ' class="x2sr-row-default"'}>
        <td class="x2sr-month">${escapeHTML(m.slice(5) + '/' + m.slice(0, 4))}${custom ? '' : ' <span class="x2sr-def-tag">(mặc định)</span>'}</td>
        ${cell(m, 's1', 'van')}
        ${cell(m, 's1', 'bullig')}
        ${cell(m, 's2', 'van')}
        ${cell(m, 's2', 'bullig')}
        <td class="x2sr-act">
          <button type="button" class="btn btn-primary btn-sm" data-x2sr-save="${escapeHTML(m)}" data-admin-only title="Lưu 4 ô phút/lần của tháng này"><i data-lucide="save"></i></button>
          <button type="button" class="btn btn-outline btn-sm" data-x2sr-reset="${escapeHTML(m)}" data-admin-only title="Khôi phục mặc định (xóa khai báo tháng này)"${custom ? '' : ' disabled'}><i data-lucide="rotate-ccw"></i></button>
        </td>
      </tr>`;
    }).join('');
    initLucide();
  }
  // Chip tóm tắt định mức trên thẻ (thay thanh nhập cũ) — bấm nút "Định mức" để sửa
  function renderX2SayRateChip() {
    const el = document.getElementById('x2-say-rate-chip');
    if (!el) return;
    const cur = new Date().toISOString().slice(0, 7);
    const pairOf = (stage) => {
      const van = sayRateEntryOf(cur, stage, 'Ván');
      const bul = sayRateEntryOf(cur, stage, 'Bullig');
      return van.phut === bul.phut ? `${fmtPhut(van.phut)}'` : `V${fmtPhut(van.phut)}'/B${fmtPhut(bul.phut)}'`;
    };
    el.innerHTML = `Sấy 1 <b>${pairOf('say1')}</b> · Sấy 2 <b>${pairOf('say2')}</b>`;
  }

  // ─── SỐ LIỆU SẤY THEO NGÀY (m³ vào Sấy 1 / Sấy 2 + giờ than hóa) ───
  // Thể tích (m³) của 1 lô nan — lô dữ liệu cũ thiếu volume → tự tính lại
  // từ Dài × Rộng × Dày × số lượng.
  function batchVolumeOf(b) {
    if (!b) return 0;
    const v = Number(b.volume);
    if (Number.isFinite(v) && v > 0) return v;
    return unitVolOf(Number(b.length) || 0, Number(b.width) || 0, Number(b.thickness) || 0) * (Number(b.quantity) || 0);
  }
  // Lô có TỪNG đi qua 1 công đoạn hay không (dựa vào công đoạn hiện tại + mốc
  // stageHistory). Lô tạo THẲNG vào Kho (không qua Sấy 1) sẽ không bị tính nhầm
  // là đã vào Sấy 1; lô dữ liệu cũ chưa có stageHistory thì suy theo thứ tự
  // công đoạn (Sấy 1 → Sấy 2 → Kho → Bào Tinh).
  function batchPassedStage(b, stage) {
    if (!b) return false;
    if (b.stage === stage) return true;
    const hist = Array.isArray(b.stageHistory) ? b.stageHistory.filter(h => h && h.stage) : [];
    if (hist.length) return hist.some(h => h.stage === stage);
    const order = { say1: 0, say2: 1, kho: 2, bao_tinh: 3 };
    return (order[b.stage] || 0) >= (order[stage] || 0);
  }
  // NGÀY vào Sấy 2 THẬT của lô — chỉ khi có khai báo (say2Date hoặc mốc
  // stageHistory 'say2'); lô cũ không có thông tin thì trả '' (KHÔNG lấy ngày
  // tạo lô gán nhầm vào Sấy 2 rồi thổi phồng số liệu).
  function say2EntryDateOf(b) {
    if (!b) return '';
    const d = String(b.say2Date || '').trim();
    if (d) return d;
    const hist = (Array.isArray(b.stageHistory) ? b.stageHistory : []).filter(h => h && h.stage === 'say2' && h.date);
    return hist.length ? String(hist[hist.length - 1].date).trim() : '';
  }
  // ─── GOM LẦN THAN HÓA THEO NGÀY + CÔNG ĐOẠN SẤY ───────────────
  // Nguồn số lần của 1 NHÓM (ngày + công đoạn) — ưu tiên từ trên xuống:
  //   1) Nhập tay "Số lần TH" (state.x2SayTimes['YYYY-MM-DD|say1']) → chia ĐỀU
  //      tổng thể tích nhóm thành đúng N lần.
  //   2) MÃ MẺ trên lô (sayCharges.<say> gắn lúc bấm Lưu — batch-modals.js) →
  //      mỗi mã = 1 LẦN, xếp theo thời điểm lưu tăng dần; mỗi lần liệt kê ĐÚNG
  //      các lô của lượt lưu đó (m³ thật, không chia đều giả).
  //   3) Lô cũ KHÔNG mã mẻ:
  //      • ngày < SAY_NO_AUTO_FROM → tự gộp theo định mức m³/lần (dữ liệu cũ);
  //      • ngày ≥ SAY_NO_AUTO_FROM → gộp thành 1 lần (KHÔNG tự chia m³ nữa).
  // MỐC NGÀY chuyển chế độ: dữ liệu từ ngày này trở đi đếm theo LƯỢT LƯU/điền tay.
  const SAY_NO_AUTO_FROM = '2026-09-28';
  function sayTimesKey(dateVal, stage) {
    return `${String(dateVal || '').trim()}|${stage === 'say2' ? 'say2' : 'say1'}`;
  }
  // Số lần THẬT người dùng đã nhập cho nhóm (0 = chưa nhập → theo lượt lưu/mã mẻ)
  function sayManualTimesOf(dateVal, stage) {
    const v = Number((state.x2SayTimes || {})[sayTimesKey(dateVal, stage)]);
    return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  }
  // MÃ MẺ than hóa gắn trên lô lúc bấm Lưu (sayCharges.say1 / sayCharges.say2)
  // — 0 = lô cũ không có mã (dữ liệu trước mốc SAY_NO_AUTO_FROM).
  function sayChargeIdOf(b, stage) {
    const v = b && b.sayCharges ? Number(b.sayCharges[stage === 'say2' ? 'say2' : 'say1']) : 0;
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  // CA của lô ở 1 công đoạn sấy (Giai đoạn 2) — null = chưa ghi ca / lô cũ
  function sayShiftOf(b, stage) {
    const v = (b && b.sayShift) ? b.sayShift[stage === 'say2' ? 'say2' : 'say1'] : null;
    if (v == null || v === '' || !Number.isFinite(Number(v))) return 0;
    return Number(v);
  }
  // Map ca của lô { say1, say2 } — ghi đè đúng công đoạn (giữ ca công đoạn kia)
  function sayShiftMapOf(base, stage, shiftIdx) {
    const out = Object.assign({}, base || {});
    out[stage === 'say2' ? 'say2' : 'say1'] = (shiftIdx == null ? null : Number(shiftIdx));
    return out;
  }
  // Các lô của 1 nhóm (ngày vào công đoạn + công đoạn) — theo thứ tự trong
  // state.batches (lô mới đứng trước) để việc gộp nhóm ổn định, dễ đối chiếu.
  function sayGroupLots(dateVal, stage) {
    return (state.batches || []).filter(b => {
      if (!b || !batchPassedStage(b, stage)) return false;
      if (!(batchVolumeOf(b) > 0)) return false;
      const d = stage === 'say2' ? say2EntryDateOf(b) : String(b.date || '').trim();
      return d === dateVal;
    }).map(b => ({ batch: b, id: String(b.id || ''), code: b.code || '', location: b.location || '', vol: batchVolumeOf(b), type: sayTypeKeyOf(b.useFor) }));
  }
  // Nhãn của 1 lần: các mã lô (ghi kèm "(một phần)" nếu lô bị chia) + vị trí
  function sayChargeLocationText(charge) {
    return [...new Set((charge.lots || []).map(l => l.location).filter(Boolean))].join(' + ') || '—';
  }
  function sayChargeCodeText(charge) {
    return (charge.lots || []).map(l => `${l.code || '—'}${l.part ? ' (một phần)' : ''}`).join(' + ') || '—';
  }
  // Ô "Thành phần" của 1 lần: Ván - X m³ / Bullig - Y m³ (gọn thay danh sách mã
  // lô — mã lô giữ ở tooltip title của ô để không mất thông tin)
  function sayChargeCompText(c) {
    const parts = [];
    if ((c.volVan || 0) > 1e-9) parts.push(`Ván - ${fmtM3(c.volVan)} m³`);
    if ((c.volBullig || 0) > 1e-9) parts.push(`Bullig - ${fmtM3(c.volBullig)} m³`);
    return parts.length ? parts.join('<br>') : `${fmtM3(c.vol)} m³`;
  }
  // Dựng danh sách LẦN than hóa của 1 nhóm (ngày + công đoạn) — luật ưu tiên xem
  // đầu khối GOM LẦN phía trên (điền tay > mã mẻ > lô cũ gộp m³/lần hoặc 1 lần).
  function sayBuildCharges(dateVal, stage, perCharge) {
    const lots = sayGroupLots(dateVal, stage);
    if (!lots.length) return [];
    const cap = perCharge > 0 ? perCharge : 2;
    const manual = sayManualTimesOf(dateVal, stage);
    const charges = [];
    if (manual > 0) {
      // 1) ĐIỀN TAY: chia ĐỀU tổng thể tích nhóm thành đúng N lần (theo thứ tự
      //    lô, 1 lô có thể nằm ở 2 lần liền kề).
      const each = lots.reduce((s, l) => s + l.vol, 0) / manual;
      for (let i = 0; i < manual; i++) charges.push({ lots: [], vol: 0, part: false });
      let ci = 0, remain = each;
      lots.forEach(l => {
        let left = l.vol;
        while (left > 1e-9 && ci < manual) {
          const take = Math.min(left, remain);
          const part = take < l.vol - 1e-9;
          charges[ci].lots.push({ id: l.id, code: l.code, location: l.location, vol: take, part, type: l.type });
          charges[ci].vol += take;
          if (part) charges[ci].part = true;
          left -= take; remain -= take;
          if (remain <= 1e-9) { ci++; remain = each; }
        }
      });
      charges.forEach(sayChargeEnrich);
      return charges.filter(c => c.vol > 1e-9);
    }
    // 2) MÃ MẺ: mỗi lượt Lưu = 1 lần — gom lô theo mã, xếp thời điểm lưu tăng dần
    //    (Lần 1 = lượt lưu đầu tiên của ngày).
    const byMark = new Map();
    const oldLots = [];
    lots.forEach(l => {
      const mark = sayChargeIdOf(l.batch, stage);
      if (mark) {
        if (!byMark.has(mark)) byMark.set(mark, []);
        byMark.get(mark).push(l);
      } else {
        oldLots.push(l);
      }
    });
    [...byMark.keys()].sort((a, b) => a - b).forEach(mark => {
      charges.push(sayOneChargeFromLots(byMark.get(mark)));
    });
    // 3) Lô cũ KHÔNG có mã mẻ
    if (oldLots.length) {
      if (String(dateVal || '') >= SAY_NO_AUTO_FROM) {
        // Dữ liệu mới nhưng lô không có mã (sửa tay/đường khác) → mặc định 1 LẦN
        charges.push(sayOneChargeFromLots(oldLots));
      } else {
        // Dữ liệu cũ: gộp theo định mức m³/lần
        charges.push(...sayAutoGroupLots(oldLots, cap));
      }
    }
    return charges;
  }
  // Gom 1 nhóm lô thành 1 LẦN than hóa (giữ nguyên m³ thật của từng lô).
  // LOẠI của lần = loại chiếm THỂ TÍCH NHIỀU HƠN (lô cùng lượt Lưu thường cùng
  // loại; điền tay "Số lần TH" có thể chia trộn 2 loại trong 1 lần).
  function sayOneChargeFromLots(group) {
    const c = { lots: [], vol: 0, part: false, volVan: 0, volBullig: 0, useFor: 'van' };
    group.forEach(l => {
      c.lots.push({ id: l.id, code: l.code, location: l.location, vol: l.vol, part: false, type: l.type });
      c.vol += l.vol;
      if (l.type === 'bullig') c.volBullig += l.vol; else c.volVan += l.vol;
    });
    c.useFor = c.volBullig > c.volVan ? 'bullig' : 'van';
    return c;
  }
  // Bổ sung LOẠI + thể tích theo loại cho 1 lần (dùng cho cả nhánh điền tay & lô cũ)
  function sayChargeEnrich(c) {
    c.volVan = 0; c.volBullig = 0;
    (c.lots || []).forEach(l => {
      if (l.type === 'bullig') c.volBullig += l.vol; else c.volVan += l.vol;
    });
    c.useFor = c.volBullig > c.volVan ? 'bullig' : 'van';
    return c;
  }
  // TỰ GỘP các lô thành lần theo định mức m³/lần — CHỈ còn dùng cho DỮ LIỆU CŨ
  // (lô không có mã mẻ và vào sấy trước mốc SAY_NO_AUTO_FROM): gộp lần lượt theo
  // thứ tự lô cho đến khi thêm lô kế sẽ VƯỢT m³/lần thì đóng lần (phần còn lại =
  // lần cuối); lô đơn vượt m³/lần vẫn là 1 lần riêng (lô 5 m³ = 1 lần 5 m³).
  function sayAutoGroupLots(lots, cap) {
    const charges = [];
    let cur = { lots: [], vol: 0, part: false };
    lots.forEach(l => {
      if (cur.vol > 1e-9 && cur.vol + l.vol > cap + 1e-9) {
        charges.push(cur);
        cur = { lots: [], vol: 0, part: false };
      }
      cur.lots.push({ id: l.id, code: l.code, location: l.location, vol: l.vol, part: false, type: l.type });
      cur.vol += l.vol;
    });
    if (cur.vol > 1e-9) charges.push(cur);
    charges.forEach(sayChargeEnrich);
    return charges;
  }

  // NHÃN "LẦN THAN HÓA" trên thẻ Kanban (CHỈ ĐỌC — chỉnh số lần vẫn ở ô "Số lần
  // TH" của dòng nhóm): tính theo mã mẻ sayCharges cho TỪNG công đoạn sấy mà lô
  // đã qua, dùng chung nguồn số sayBuildCharges với bảng thống kê nên luôn khớp:
  //   • Chỉ qua 1 công đoạn → "Lần N/M · Sấy 1" (hoặc "… · Sấy 2") — giữ nguyên
  //     định dạng cũ;
  //   • Qua CẢ Sấy 1 và Sấy 2 → gộp "S1: Lần a/b · S2: Lần c/d";
  //   • Lô cũ không mã mẻ / chưa qua sấy nào → chuỗi rỗng (không hiện chip).
  // Lô có mã mẻ Sấy 1 nhưng sang Sấy 2 bằng đường không có mã vẫn hiện phần
  // Sấy 1 (hồi trước chỉ xét công đoạn gần nhất nên bị bỏ trống).
  function sayBatchChargeLabel(b, cache) {
    if (!b) return '';
    const id = String(b.id || '');
    const parts = [];
    ['say1', 'say2'].forEach(stage => {
      if (!batchPassedStage(b, stage)) return;   // chưa qua công đoạn này
      if (!sayChargeIdOf(b, stage)) return;       // không có mã mẻ → bỏ qua
      const dateVal = stage === 'say2' ? say2EntryDateOf(b) : String(b.date || '').trim();
      if (!dateVal) return;
      // cache (tùy chọn, sống trong 1 lượt vẽ bảng Kanban): nhiều lô cùng ngày +
      // công đoạn dùng chung kết quả sayBuildCharges → tránh quét lại toàn bộ lô.
      const ck = stage + '|' + dateVal;
      let charges;
      if (cache && cache.has(ck)) charges = cache.get(ck);
      else {
        charges = sayBuildCharges(dateVal, stage, sayM3PerCharge(dateVal, stage));
        if (cache) cache.set(ck, charges);
      }
      const idx = charges.findIndex(c => (c.lots || []).some(l => l.id === id));
      if (idx < 0) return;
      parts.push({ stage, text: `Lần ${idx + 1}/${charges.length}` });
    });
    if (!parts.length) return '';
    if (parts.length === 1) {
      const p = parts[0];
      return `${p.text} · ${p.stage === 'say2' ? 'Sấy 2' : 'Sấy 1'}`;
    }
    return parts.map(p => `${p.stage === 'say2' ? 'S2' : 'S1'}: ${p.text}`).join(' · ');
  }

  // Bảng thống kê than hóa: mỗi NGÀY 1 dòng đầu → mỗi NHÓM công đoạn 1 dòng
  // (mang ô nhập "Số lần TH" thật của nhóm) → MỖI LẦN THAN HÓA 1 dòng.
  function sayChargeRows() {
    const days = new Map();
    const dayOf = d => {
      if (!days.has(d)) days.set(d, { date: d, stages: new Set() });
      return days.get(d);
    };
    (state.batches || []).forEach(b => {
      if (!b) return;
      if (!(batchVolumeOf(b) > 0)) return;
      if (batchPassedStage(b, 'say1')) {
        const d1 = String(b.date || '').trim();
        if (d1) dayOf(d1).stages.add('say1');
      }
      if (batchPassedStage(b, 'say2')) {
        const d2 = say2EntryDateOf(b);
        if (d2) dayOf(d2).stages.add('say2');
      }
    });
    return [...days.values()].map(day => {
      // Mỗi công đoạn 1 NHÓM: gộp các lô trong ngày thành các lần than hóa
      const groups = ['say1', 'say2'].filter(st => day.stages.has(st)).map(stage => {
        const lotList = sayGroupLots(day.date, stage);
        // Phút/giờ cần TÍNH THEO TỪNG LẦN theo LOẠI của lần đó (Ván / Bullig khác nhau)
        const charges = sayBuildCharges(day.date, stage, sayM3PerCharge(day.date, stage))
          .map(c => {
            const minutes = sayMinutesPerCharge(day.date, stage, c.useFor === 'bullig' ? 'Bullig' : 'Ván');
            // GIAI ĐOẠN 2: CA của lần = ca ghi trên các lô của lần (mã mẻ nên đồng nhất);
            // lần trộn ca / chia tay / lô cũ không có ca → null (nhóm "chưa rõ ca").
            const shiftSet = [...new Set(c.lots.map(l => {
              const b = (state.batches || []).find(x => x.id === l.id);
              return sayShiftOf(b, stage);
            }).map(v => (v == null ? '' : String(v))))];
            const shiftIdx = (shiftSet.length === 1 && shiftSet[0] !== '') ? Number(shiftSet[0]) : null;
            return {
              stage, lots: c.lots, vol: c.vol, useFor: c.useFor,
              volVan: c.volVan || 0, volBullig: c.volBullig || 0,
              locationText: sayChargeLocationText(c),
              codeText: sayChargeCodeText(c),
              minutes, need: minutes / 60,
              shiftIdx
            };
          });
        const manual = sayManualTimesOf(day.date, stage);
        const hasMark = lotList.some(l => sayChargeIdOf(l.batch, stage) > 0);
        // Nguồn số lần: manual (điền tay) > saves (mã mẻ gắn lúc Lưu) > single
        // (ngày mới chưa có lượt lưu → mặc định 1 lần) > auto (dữ liệu cũ gộp m³/lần)
        const mode = manual > 0 ? 'manual'
          : hasMark ? 'saves'
          : (String(day.date || '') >= SAY_NO_AUTO_FROM ? 'single' : 'auto');
        return {
          stage, charges,
          lots: lotList.length,
          vol: charges.reduce((s, c) => s + c.vol, 0),
          count: charges.length,
          manual,
          per: sayM3PerCharge(day.date, stage),
          mode
        };
      });
      const charges = groups.flatMap(g => g.charges);
      // Giờ HC/TC THẬT của ngày (Bảng bố trí vị trí "Than hóa") chia cho các lần
      // theo tỉ lệ PHÚT (mỗi lần tiêu tốn đúng 105' hoặc 50') → cộng lại đúng
      // bằng giờ thật của ngày.
      const live = hrThanHoaAssignmentsOf(day.date);
      const split = live.length ? sumPosHoursSplit(live, day.date) : { hc: 0, tc: 0 };
      const totalMinutes = charges.reduce((s, c) => s + c.minutes, 0);
      charges.forEach((c, i) => {
        const share = totalMinutes > 0 ? c.minutes / totalMinutes : 0;
        c.lan = i + 1;                                   // Lần 1, 2, 3… trong ngày
        c.hc = split.hc * share;
        c.tc = split.tc * share;
        c.hours = c.hc + c.tc;
        c.cap = c.hours > 0 ? c.vol / c.hours : null;     // công suất của lần (m³/h)
      });
      // HIỆU SUẤT của NGÀY = Giờ cần ÷ (Giờ thực tế − Giờ sự cố cho phép)
      const hours = split.hc + split.tc;
      const need = charges.reduce((s, c) => s + c.need, 0);
      const incident = sayIncidentOf(day.date);
      const effBase = hours - incident;
      const eff = (need > 0 && effBase > 0) ? need / effBase : null;
      return {
        date: day.date,
        groups, charges,
        lanCount: charges.length,
        vol: charges.reduce((s, c) => s + c.vol, 0),
        need, hours, incident, eff,
        workers: [...new Set(live.map(a => a.name).filter(Boolean))],
        timeStr: live.map(posTimeStr).join(', '),
        hasAssign: live.length > 0,
        hc: split.hc, tc: split.tc
      };
    }).filter(d => d.lanCount > 0).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  // ─── HIỆU SUẤT THAN HÓA + SẤY TÍNH THEO TỪNG CA (18/10/2026) ─────
  // Quy chuẩn mới (chốt với người dùng 18/10/2026): KHÔNG chia hiệu suất theo
  // Sấy 1 / Sấy 2 nữa — tính TRONG CA. Vì 1 ca có thể chạy cả Sấy 1 và Sấy 2,
  // nếu mỗi công đoạn tự chia hiệu suất bằng toàn bộ giờ của ca thì giờ bị dùng
  // 2 lần và hiệu suất từng dòng bị chia nhỏ (số vô nghĩa).
  //   • Gom MỌI lần than hóa của ngày theo CA (gộp cả 2 công đoạn sấy);
  //   • Giờ HC/TC của ca = giờ THẬT từ Bảng bố trí vị trí "Than hóa" đúng ca;
  //   • Giờ cần của ca = Σ phút các lần thuộc ca ÷ 60;
  //   • Giờ sự cố của ca = sự cố ngày × (phút ca ÷ phút ngày);
  //   • Hiệu suất ca = Giờ cần ÷ (Giờ ca − sự cố ca);
  //   • cmp = so hiệu suất với CA CÒN LẠI cùng ngày (nhãn "So ca kia").
  // Lần KHÔNG ghi ca → nhóm shiftIdx = null ("Chưa rõ ca"): KHÔNG tự gán ca,
  // KHÔNG bịa hiệu suất (chỉ hiện m³ + phút + giờ cần).
  function sayShiftPerfOf(day) {
    const charges = (day && day.charges) || [];
    const dayMinutes = charges.reduce((s, c) => s + (Number(c.minutes) || 0), 0);
    const byShift = new Map();
    charges.forEach(c => {
      const n = Number(c.shiftIdx);
      const k = c.shiftIdx == null || c.shiftIdx === '' || !Number.isFinite(n) ? '0' : String(n >= 0 && n <= 1 ? n : 0);
      if (!byShift.has(k)) byShift.set(k, []);
      byShift.get(k).push(c);
    });
    const meta = shiftMetaOf('Xưởng 2', day && day.date);
    const keys = [...byShift.keys()].sort((a, b) => (a === '' ? 99 : Number(a)) - (b === '' ? 99 : Number(b)));
    const rows = keys.map(k => {
      const list = byShift.get(k);
      const minutes = list.reduce((s, c) => s + (Number(c.minutes) || 0), 0);
      const need = minutes / 60;
      const vol = list.reduce((s, c) => s + (Number(c.vol) || 0), 0);
      const stageTurns = { say1: 0, say2: 0 };
      list.forEach(c => { stageTurns[c.stage === 'say2' ? 'say2' : 'say1'] += 1; });
      if (k === '') {
        return {
          date: day.date, shiftIdx: null, list, turns: list.length, stageTurns,
          vol, minutes, need, hours: 0, hc: 0, tc: 0, incH: 0,
          cap: null, eff: null, cmp: null, people: [], name: '', range: ''
        };
      }
      const sidx = Number(k);
      const live = posAssignmentsOf(day.date, isThanHoaPos, sidx);
      const sp = live.length ? sumPosHoursSplit(live, day.date) : { hc: 0, tc: 0 };
      const hours = sp.hc + sp.tc;
      const share = dayMinutes > 0 ? (minutes / dayMinutes) : 0;
      const incH = (Number(day.incident) || 0) * share;
      const effBase = hours - incH;
      const cap = hours > 0 ? (vol / hours) : null;
      const eff = (need > 0 && effBase > 0) ? (need / effBase) : null;
      const m = meta[sidx] || {};
      return {
        date: day.date, shiftIdx: sidx, list, turns: list.length, stageTurns,
        vol, minutes, need, hours, hc: sp.hc, tc: sp.tc, incH, cap, eff, cmp: null,
        people: [...new Set(live.map(a => a.name).filter(Boolean))],
        name: String(m.name || ('Ca ' + (sidx + 1))),
        range: (m.start || m.end) ? ` (${m.start || ''}–${m.end || ''})` : ''
      };
    });
    // Nhãn SO SÁNH: mỗi ca so với ca CÒN LẠI cùng ngày (chỉ khi cả 2 ca tính được)
    // delta tính bằng ĐIỂM % (×100) — đúng định dạng chip "So ca kia" dùng chung
    // (x2ShiftCmpChipHtml in thẳng con số, không nhân 100 lần nữa).
    rows.forEach(r => {
      if (r.eff == null) return;
      const others = rows.filter(x => x.shiftIdx != null && x.shiftIdx !== r.shiftIdx && x.eff != null);
      if (!others.length) return;
      const best = others.reduce((m, x) => (x.eff > m.eff ? x : m), others[0]);
      const delta = (r.eff - best.eff) * 100;
      r.cmp = { delta, better: delta > 0, ref: best.shiftIdx };
    });
    return rows;
  }
  function saveX2SayTimes() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_SAY_TIMES, JSON.stringify(state.x2SayTimes || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    logDataChange(['x2SayTimes']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  function loadX2SayTimes() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_SAY_TIMES);
    state.x2SayTimes = {};
    if (!raw) return;
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      Object.keys(obj).forEach(k => {
        const v = Number(obj[k]);
        if (/^\d{4}-\d{2}-\d{2}\|(say1|say2)$/.test(k) && Number.isFinite(v) && v > 0) state.x2SayTimes[k] = Math.round(v);
      });
    } catch (e) {}
  }
  // Lưu SỐ LẦN THAN HÓA THẬT của 1 NHÓM (ngày + công đoạn) — ô nhập trên bảng.
  // Để trống / 0 → xóa số nhập tay: quay lại tự gộp theo m³/lần (gần 2 m³/lần).
  function setSayGroupTimes(dateVal, stage, value) {
    if (!requireEditPermission()) return false;
    const keyStr = sayTimesKey(dateVal, stage);
    const v = Number(value);
    state.x2SayTimes = state.x2SayTimes || {};
    if (!Number.isFinite(v) || v <= 0) {
      if (state.x2SayTimes[keyStr] == null) return false;
      delete state.x2SayTimes[keyStr];
      const backTxt = String(dateVal || '') >= SAY_NO_AUTO_FROM
        ? 'theo số lượt đã Lưu (mỗi lượt bấm Lưu = 1 lần than hóa)'
        : `tự gộp theo ${fmtM3(sayM3PerCharge(dateVal, stage))} m³/lần (dữ liệu cũ)`;
      showToast(`Ngày ${formatDateDDMMYY(dateVal)} · ${stage === 'say2' ? 'Sấy 2' : 'Sấy 1'}: bỏ số lần nhập tay — ${backTxt}.`, 'info');
    } else {
      state.x2SayTimes[keyStr] = Math.round(v);
      showToast(`Ngày ${formatDateDDMMYY(dateVal)} · ${stage === 'say2' ? 'Sấy 2' : 'Sấy 1'}: ${state.x2SayTimes[keyStr]} lần than hóa.`, 'success');
    }
    saveX2SayTimes();
    renderX2SayStats();
    initLucide();
    return true;
  }

  function loadX2SayIncidents() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_SAY_INCIDENT);
    state.x2SayIncidents = {};
    if (!raw) return;
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      Object.keys(obj).forEach(k => {
        const v = Number(obj[k]);
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v > 0) state.x2SayIncidents[k] = v;
      });
    } catch (e) {}
  }
  function saveX2SayIncidents() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_SAY_INCIDENT, JSON.stringify(state.x2SayIncidents || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    logDataChange(['x2SayIncidents']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  // Giờ SỰ CỐ của 1 ngày = TỔNG giờ phiếu báo cáo sự cố ĐÃ DUYỆT (công đoạn 'say');
  // chưa có phiếu duyệt nào thì dùng số NHẬP TAY (ô trên bảng thống kê / dữ liệu cũ).
  function sayIncidentOf(dateVal) {
    const date = String(dateVal || '').trim();
    const auto = incidentApprovedHoursOf('say', date);
    if (auto > 0) return auto;
    const v = Number((state.x2SayIncidents || {})[date]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  // ÁP GIÁ TRỊ "GIỜ SỰ CỐ CỦA NGÀY" VÀO STATE — dùng chung cho lưu thường (change)
  // và lưu im lặng khi đang gõ (input). Trả về { key, v, cleared } hoặc null (không đổi).
  //
  // ⚠ ĐÃ SỬA 20/10/2026 — LỖI "SỰ CỐ TỰ HỒI SINH": trước đây xoá giá trị thì
  // `delete` HẲN khoá khỏi dict. Cơ chế đồng bộ mây chỉ coi là "dirty" những khoá
  // CÒN TỒN TẠI (dirtyDomains) và khi đẩy chỉ ghi đè các khoá dirty
  // (pushDirtyViaTransaction) ⇒ khoá vừa xoá KHÔNG được đẩy lên mây, mây vẫn giữ
  // giá trị cũ; lần đồng bộ sau (2 phút/lần, khi focus…) máy tải miền về và
  // mergeDictRemoteWins (mây thắng từng khoá) ghi lại giá trị cũ ⇒ ô Sự cố "tự
  // hồi sinh". Nay GIỮ KHOÁ với giá trị 0: khoá vẫn tồn tại ⇒ dirty ⇒ đẩy 0 lên
  // mây ⇒ mọi máy đều thấy 0. Đọc vẫn đúng vì sayIncidentOf() coi ≤ 0 là 0.
  function applySayIncidentValue(dateVal, value) {
    const key = String(dateVal || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    // Có phiếu sự cố ĐÃ DUYỆT cho ngày này → KHOÁ nhập tay (tránh đếm 2 lần)
    if (incidentApprovedHoursOf('say', key) > 0) return { key, v: 0, blocked: true };
    const v = Number(value);
    state.x2SayIncidents = state.x2SayIncidents || {};
    const cur = state.x2SayIncidents[key];
    if (!Number.isFinite(v) || v <= 0) {
      if (cur == null || cur === 0) return null;   // chưa từng có / đã 0 → không ghi
      state.x2SayIncidents[key] = 0;               // GIỮ KHOÁ = 0 (không xoá)
      return { key, v: 0, cleared: true };
    }
    if (cur === v) return null;
    state.x2SayIncidents[key] = v;
    return { key, v, cleared: false };
  }
  // Lưu Giờ sự cố cho phép của 1 NGÀY (ô nhập ở dòng đầu ngày của bảng thống kê).
  // Để trống / 0 → ghi 0 (coi như không có sự cố).
  function setSayIncident(dateVal, value) {
    if (!requireEditPermission()) return false;
    const res = applySayIncidentValue(dateVal, value);
    if (!res) return false;
    if (res.blocked) {
      showToast('Ngày này đã có phiếu sự cố ĐÃ DUYỆT — sửa/xoá phiếu trong "Báo Cáo Sự Cố" thay vì nhập tay (tránh đếm 2 lần).', 'error');
      return false;
    }
    showToast(res.cleared
      ? `Ngày ${formatDateDDMMYY(res.key)}: bỏ giờ sự cố cho phép (coi như 0 giờ).`
      : `Ngày ${formatDateDDMMYY(res.key)}: giờ sự cố cho phép ${fmtGio(res.v)}h.`,
      res.cleared ? 'info' : 'success');
    saveX2SayIncidents();
    renderX2SayStats();
    initLucide();
    return true;
  }
  // LƯU IM LẶNG khi người dùng ĐANG GÕ (uỷ nhiệm `input`): không toast, không vẽ lại.
  // Vì sao cần: ô chỉ lưu ở `change` nên nếu bảng bị dựng lại giữa lúc gõ (đồng bộ
  // mây / renderAll) thì phần tử input bị thay ⇒ `change` KHÔNG bắn ⇒ mất thao tác.
  function saveSayIncidentSilent(dateVal, value) {
    if (!requireEditPermission()) return false;
    const res = applySayIncidentValue(dateVal, value);
    if (!res || res.blocked) return false;
    saveX2SayIncidents();
    return true;
  }
  // Bộ đếm gộp cho ô nhập đang gõ (mỗi ô 1 timer, gõ tiếp thì hoãn lại)
  const x2IncidentInputTimers = new Map();
  function debounceIncidentInput(key, fn, wait) {
    if (x2IncidentInputTimers.has(key)) clearTimeout(x2IncidentInputTimers.get(key));
    x2IncidentInputTimers.set(key, setTimeout(() => {
      x2IncidentInputTimers.delete(key);
      try { fn(); } catch (e) { /* không chặn thao tác khác */ }
    }, Number(wait) || 400));
  }
  // Uỷ nhiệm change cho ô "Sự cố cho phép" (dòng đầu ngày)
  function onSayIncidentChange(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return;
    const dateVal = t.getAttribute('data-say-incident');
    if (!dateVal) return;
    setSayIncident(dateVal, t.value);
  }
  // Uỷ nhiệm input (đang gõ) → lưu im lặng sau 400ms
  function onSayIncidentInput(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return false;
    const dateVal = t.getAttribute('data-say-incident');
    if (!dateVal) return false;
    const val = t.value;
    debounceIncidentInput(`say|${dateVal}`, () => saveSayIncidentSilent(dateVal, val), 400);
    return true;
  }

  // ─── GIỜ SỰ CỐ CHO PHÉP CỦA 7 THẺ CÔNG ĐOẠN XƯỞNG 2 ────────────
  // state.x2StageIncidents = { '<cardId>|<YYYY-MM-DD>': giờ } — ô nhập nằm trên
  // ĐẦU THẺ NGÀN của từng thẻ; giờ bị TRỪ khỏi giờ làm khi tính Công suất →
  // Hiệu suất (xem utils.stageEffHours). cardId ∈ cut/boong/baotho/chonnan/
  // baotinh/bullig/epvan.
  function loadX2StageIncidents() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_STAGE_INCIDENT);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2StageIncidents = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2StageIncidents = {}; }
    } else {
      state.x2StageIncidents = {};
    }
  }
  function saveX2StageIncidents() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_STAGE_INCIDENT, JSON.stringify(state.x2StageIncidents || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    logDataChange(['x2StageIncidents']);
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }
  // ÁP GIÁ TRỊ "GIỜ SỰ CỐ" CỦA (THẺ, NGÀY) VÀO STATE — dùng chung cho lưu thường
  // (change) và lưu im lặng khi đang gõ (input). Trả { cardId, date, v, cleared } | null.
  //
  // ⚠ ĐÃ SỬA 20/10/2026 — LỖI "SỰ CỐ TỰ HỒI SINH" (xem chi tiết ở
  // applySayIncidentValue phía trên): KHÔNG `delete` khoá nữa mà GIỮ KHOÁ = 0 để
  // cơ chế đồng bộ mây thấy khoá "dirty" và đẩy 0 lên mây; nếu xoá hẳn khoá thì
  // dirtyDomains + pushDirtyViaTransaction bỏ qua ⇒ mây giữ giá trị cũ và
  // mergeDictRemoteWins ghi trả lại ⇒ giá trị hồi sinh sau ~2 phút.
  function applyStageIncidentValue(cardId, dateVal, value) {
    const cid = String(cardId || '').trim();
    const key = String(dateVal || '').trim();
    if (!cid || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    // Có phiếu sự cố ĐÃ DUYỆT cho (công đoạn, ngày) → KHOÁ nhập tay (tránh đếm 2 lần)
    if (incidentApprovedHoursOf(cid, key) > 0) return { cardId: cid, date: key, v: 0, blocked: true };
    const k = stageIncidentKey(cid, key);
    const v = Number(value);
    state.x2StageIncidents = state.x2StageIncidents || {};
    const cur = state.x2StageIncidents[k];
    if (!Number.isFinite(v) || v <= 0) {
      if (cur == null || cur === 0) return null;   // chưa từng có / đã 0 → không ghi
      state.x2StageIncidents[k] = 0;               // GIỮ KHOÁ = 0 (không xoá)
      return { cardId: cid, date: key, v: 0, cleared: true };
    }
    if (cur === v) return null;
    state.x2StageIncidents[k] = v;
    return { cardId: cid, date: key, v, cleared: false };
  }
  // Lưu giờ sự cố của 1 (thẻ, ngày) — để trống / 0 → ghi 0. Trả về true nếu có đổi.
  function setStageIncident(cardId, dateVal, value) {
    if (!requireEditPermission()) return false;
    const res = applyStageIncidentValue(cardId, dateVal, value);
    if (!res) return false;
    if (res.blocked) {
      showToast('Ngày này đã có phiếu sự cố ĐÃ DUYỆT — sửa/xoá phiếu trong "Báo Cáo Sự Cố" thay vì nhập tay (tránh đếm 2 lần).', 'error');
      return false;
    }
    showToast(res.cleared
      ? `Ngày ${formatDateDDMMYY(res.date)}: bỏ giờ sự cố cho phép (coi như 0 giờ).`
      : `Ngày ${formatDateDDMMYY(res.date)}: giờ sự cố cho phép ${fmtGio(res.v)}h.`,
      res.cleared ? 'info' : 'success');
    saveX2StageIncidents();
    return true;
  }
  // LƯU IM LẶNG khi đang gõ (uỷ nhiệm `input`) — không toast, KHÔNG vẽ lại bảng
  // (vẽ lại sẽ làm mất con trỏ). Nhờ vậy nếu bảng bị renderAll() dựng lại giữa lúc
  // gõ thì giá trị vừa xoá/nhập vẫn đã nằm trong state, không bị mất.
  function saveStageIncidentSilent(cardId, dateVal, value) {
    if (!requireEditPermission()) return false;
    const res = applyStageIncidentValue(cardId, dateVal, value);
    if (!res || res.blocked) return false;
    saveX2StageIncidents();
    return true;
  }
  // Uỷ nhiệm input (đang gõ) → lưu im lặng sau 400ms
  function onStageIncidentInput(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return false;
    const cardId = t.getAttribute('data-x2-incident');
    const dateVal = t.getAttribute('data-x2-incident-date');
    if (!cardId || !dateVal) return false;
    const val = t.value;
    debounceIncidentInput(`stage|${cardId}|${dateVal}`, () => saveStageIncidentSilent(cardId, dateVal, val), 400);
    return true;
  }
  // Uỷ nhiệm change cho ô "Sự cố cho phép" trên đầu thẻ ngày (data-x2-incident)
  function onStageIncidentChange(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return;
    const cardId = t.getAttribute('data-x2-incident');
    const dateVal = t.getAttribute('data-x2-incident-date');
    if (!cardId || !dateVal) return false;
    if (!setStageIncident(cardId, dateVal, t.value)) return false;
    // Vẽ lại THẺ NGÀN của đúng công đoạn để Hiệu suất cập nhật ngay
    if (cardId === 'boluong') renderXuong2BoluongTable();
    if (cardId === 'cut') renderXuong2CutTable();
    else if (cardId === 'boong') renderX2BoOngTable();
    else if (cardId === 'baotho') renderX2BaoThoTable();
    else if (cardId === 'chonnan') renderX2ChonNanTable();
    else if (cardId === 'baotinh') renderX2BaoTinhTable();
    else if (cardId === 'bullig') renderX2BulligTable();
    else if (cardId === 'epvan') renderX2EpVanCard();
    // XƯỞNG 1 — 3 công đoạn (khóa sự cố = id công đoạn; setStageIncident không whitelist)
    else if (cardId === 'x1catong') renderX1CatOngTable();
    else if (cardId === 'x1saysinh') renderX1SaySinhTable();
    else if (cardId === 'x1boc') renderX1BocTable();
    initLucide();
    return true;
  }

  // ─── BẢNG THỐNG KÊ THAN HÓA + SẤY THEO TỪNG LẦN THAN HÓA ──────
  // Mỗi NGÀY 1 DÒNG ĐẦU (Ngày · Người làm vị trí "Than hóa" · tổng lần · m³ ·
  // giờ cần · HC/TC) → mỗi NHÓM công đoạn 1 DÒNG NHÓM (Sấy 1/Sấy 2 · số lô · m³ ·
  // ô nhập "Số lần TH" thật của nhóm) → MỖI LẦN THAN HÓA 1 dòng:
  //   Lần N | Vị Trí | Thành phần (Ván/Bullig m³) | m³ | Phút | Giờ Cần | Giờ HC | Giờ TC
  function renderX2SayStats() {
    applyX2SayFrame();
    applyX2KanbanCollapsed();
    renderX2SayRateChip();
    renderKilnBoard(); // BẢNG ĐIỀU KHIỂN LÒ SẤY (khung mặc định — luôn vẽ dữ liệu mới nhất)
    const tbody = document.getElementById('x2-say-day-rows');
    const countEl = document.getElementById('x2-say-stats-count');
    if (!tbody) return;
    const all = sayChargeRows();
    const rows = all.slice(0, SAY_STATS_MAX_DAYS);
    if (countEl) {
      const lan = all.reduce((s, r) => s + r.lanCount, 0);
      const vol = all.reduce((s, r) => s + r.vol, 0);
      const need = all.reduce((s, r) => s + r.need, 0);
      const hc = all.reduce((s, r) => s + r.hc, 0);
      const tc = all.reduce((s, r) => s + r.tc, 0);
      countEl.textContent = all.length
        ? `${all.length} ngày · ${lan} lần than hóa · ${fmtM3(vol)} m³ · Giờ cần ${fmtGio(need)}h · HC ${fmtGio(hc)}h · TC ${fmtGio(tc)}h`
        : 'Chưa có lô nan nào vào Sấy 1 / Sấy 2';
    }
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="x2-say-empty">Chưa có số liệu — thêm lô ở Sấy 1 (nguồn: Chọn Nan Thô) hoặc chuyển lô sang Sấy 2 (nguồn: lô ở Kho) thì bảng tự cập nhật.</td></tr>`;
      return;
    }
    const dash = '<span class="x2-say-dash" title="Ngày này chưa có bố trí vị trí \'Than hóa\' ở Bảng bố trí Nhân Sự — chưa có giờ HC/TC">—</span>';
    const rowHtml = c => {
      return `<tr class="x2-say-row x2-say-row-${c.stage}">
        <td class="x2-say-lan"><span class="x2-say-lan-badge">Lần ${c.lan}</span></td>
        <td class="x2-say-loc">${escapeHTML(c.locationText || '—')}</td>
        <td class="x2-say-code" title="Mã lô: ${escapeHTML(c.codeText || '—')}">${sayChargeCompText(c)}</td>
        <td class="x2-say-vol">${fmtM3(c.vol)}</td>
        <td class="x2-say-min">${fmtPhut(c.minutes)}'</td>
        <td class="x2-say-need" title="1 lần than hóa = ${fmtPhut(c.minutes)} phút = ${fmtGio(c.need)} giờ">${fmtGio(c.need)} h</td>
        <td>${c.hours > 0 ? fmtGio(c.hc) : dash}</td>
        <td>${c.hours > 0 ? fmtGio(c.tc) : dash}</td>
      </tr>`;
    };
    // KHỐI "THEO CA" CỦA NGÀY — HIỆU SUẤT TÍNH TRONG CA, KHÔNG CHIA SẤY 1 / SẤY 2
    // (18/10/2026). Trước đây dòng phụ theo ca được vẽ LẶP cho từng nhóm công đoạn
    // nên 1 ca có cả Sấy 1 và Sấy 2 thì TOÀN BỘ giờ của ca bị chia cho riêng từng
    // công đoạn (giờ dùng 2 lần, hiệu suất bị chia nhỏ). Nay gom mọi lần than hóa
    // của ngày theo CA (sayShiftPerfOf — gộp cả 2 công đoạn), giờ là giờ THẬT của
    // ca (Bảng bố trí vị trí "Than hóa") + nhãn SO SÁNH với ca còn lại ("So ca
    // kia") giống thẻ Chọn Nan Thô.
    const sayShiftRowsHtml = day => {
      const shifts = sayShiftPerfOf(day);
      // Ngày KHÔNG ghi ca cho bất kỳ lần nào (dữ liệu cũ / bộ phận đang Hành chính)
      // → KHÔNG hiện khối ca (giữ giao diện cũ, tránh dòng "Chưa rõ ca" thừa).
      if (!shifts.some(s => s.shiftIdx != null)) return '';
      return shifts.map(s => {
        const stageTxt = [
          s.stageTurns && s.stageTurns.say1 ? `Sấy 1: ${s.stageTurns.say1}` : '',
          s.stageTurns && s.stageTurns.say2 ? `Sấy 2: ${s.stageTurns.say2}` : ''
        ].filter(Boolean).join(' · ');
        const base = `<td class="x2-say-vol">${fmtM3(s.vol)}</td><td class="x2-say-min">${fmtPhut(s.minutes)}'</td><td class="x2-say-need">${fmtGio(s.need)} h</td>`;
        if (s.shiftIdx == null) {
          return `<tr class="x2-say-shift-row x2-say-shift-none">
            <td class="x2-say-lan"><span class="x2-day-shift-chip x2-day-shift-none">Chưa rõ ca</span></td>
            <td class="x2-say-loc" colspan="2">${s.turns} lần${stageTxt ? ` · ${stageTxt}` : ''}</td>
            ${base}
            <td colspan="2" class="x2-say-shift-note" title="Các lần này KHÔNG ghi ca (lô cũ hoặc chia tay) — chưa tách được giờ nên KHÔNG tính hiệu suất riêng cho ca">chưa tách được giờ theo ca</td>
          </tr>`;
        }
        const effTxt = s.eff == null ? '—' : `${fmtNum(s.eff * 100, 0)}%`;
        const effCls = s.eff == null ? '' : (s.eff >= 1 ? ' x2-say-eff-good' : ' x2-say-eff-low');
        const people = s.people.join(', ');
        const cmp = x2ShiftCmpChipHtml(s.cmp, 'Xưởng 2');
        return `<tr class="x2-say-shift-row" data-shift-idx="${s.shiftIdx}">
          <td class="x2-say-lan"><span class="x2-day-shift-chip" data-shift-idx="${s.shiftIdx}" title="Các lần than hóa thuộc ${escapeHTML(s.name)}${escapeHTML(s.range)} — giờ + công suất + hiệu suất tính RIÊNG theo ca này (gộp cả Sấy 1 và Sấy 2)"><i data-lucide="clock"></i> ${escapeHTML(s.name)}${escapeHTML(s.range)}</span></td>
          <td class="x2-say-loc" colspan="2" title="Người bố trí vị trí 'Than hóa' của ca này: ${escapeHTML(people || '—')}">
            ${s.turns} lần${stageTxt ? ` · ${stageTxt}` : ''} · ${people ? escapeHTML(s.people[0]) + (s.people.length > 1 ? ` +${s.people.length - 1}` : '') : 'chưa bố trí'}
          </td>
          ${base}
          <td title="Giờ HC/TC của ca này (từ Bảng bố trí Nhân Sự)">${s.hours > 0 ? fmtGio(s.hc) + 'h / ' + fmtGio(s.tc) + 'h' : dash}</td>
          <td class="x2-say-shift-perf">
            <span data-flag-show="see.perf.cap" title="Công suất CỦA CA = ${fmtM3(s.vol)} m³ ÷ ${s.hours > 0 ? fmtGio(s.hours) + 'h' : '0h'} của ca">CS ${s.cap == null ? '—' : fmtM3(s.cap) + ' m³/h'}</span>
            <span class="x2-say-eff-badge${effCls}" data-flag-show="see.perf.eff"  title="Hiệu suất CỦA CA = Giờ cần ${fmtGio(s.need)}h ÷ (Giờ ca ${fmtGio(s.hours)}h${s.incH > 0 ? ` − sự cố ${fmtGio(s.incH)}h` : ''}) — gộp cả Sấy 1 và Sấy 2 trong ca">HS ${effTxt}</span>
            ${cmp}
          </td>
        </tr>`;
      }).join('');
    };
    // Dòng NHÓM (ngày + công đoạn): tổng lô/m³ + ô nhập "Số lần TH" THẬT của nhóm.
    // ĐÃ BỎ ghi chú "Tự gộp theo … m³/lần" (gây hiểu nhầm) — quy đổi m³/lần giờ
    // chỉ còn áp cho dữ liệu cũ; thay bằng CHIP NGUỒN số lần.
    const groupHtml = (day, g) => {
      const label = g.stage === 'say2' ? 'Sấy 2' : 'Sấy 1';
      const auto = g.count;
      const modeTxt = g.manual
        ? `Nhập tay ${g.manual} lần`
        : g.mode === 'saves' ? 'Theo lượt Lưu'
        : g.mode === 'single' ? '1 lần (chưa có lượt lưu)'
        : 'Dữ liệu cũ';
      const autoTitle = String(day.date || '') >= SAY_NO_AUTO_FROM
        ? 'để trống = theo số lượt đã Lưu (mỗi lượt bấm Lưu của "Thêm Lô Sấy Mới" = 1 lần than hóa); điền số lần THẬT vào ô này để ghi đè'
        : `để trống = tự gộp các lô cũ theo ${fmtM3(g.per)} m³/lần (dữ liệu trước ${formatDateDDMMYY(SAY_NO_AUTO_FROM)})`;
      return `<tr class="x2-say-group-head x2-say-row-${g.stage}">
        <td class="x2-say-lan"><span class="x2-say-lan-badge">${label}</span></td>
        <td class="x2-say-loc">${g.lots} lô</td>
        <td class="x2-say-code">${fmtM3(g.vol)} m³</td>
        <td class="x2-say-times-cell" colspan="3">
          <span class="x2-say-group-lbl">Số lần TH:</span>
          <input type="number" class="x2-say-times-input${g.manual ? ' manual' : ''}" data-say-times="${escapeHTML(day.date)}" data-say-stage="${g.stage}" min="1" step="1" value="${g.manual || ''}" placeholder="${auto}" title="Số lần than hóa THẬT của ${label} ngày ${escapeHTML(formatDateDDMMYY(day.date))} — ${autoTitle}">
          <span class="x2-say-times-auto">× ${auto} lần</span>
          <span class="x2-say-mode-chip mode-${g.mode}">${modeTxt}</span>
        </td>
        <td colspan="2"></td>
      </tr>`;
    };
    tbody.innerHTML = rows.map(r => {
      const effTxt = r.eff == null ? dash : `${fmtNum(r.eff * 100, 0)}%`;
      const effCls = r.eff == null ? '' : (r.eff >= 1 ? ' x2-say-eff-good' : ' x2-say-eff-low');
      const needTxt = `Giờ cần ${fmtGio(r.need)}h · Thực tế ${r.hasAssign ? fmtGio(r.hours) + 'h' : '—'}`;
      const workers = r.workers.length ? escapeHTML(r.workers.join(', ')) : 'chưa bố trí vị trí "Than hóa"';
      // PHIẾU BÁO CÁO SỰ CỐ ĐÃ DUYỆT → khoá ô nhập tay + chip xem phiếu
      const saySt = incidentReportStatsOf('say', r.date);
      const sayAuto = saySt.approved > 0;
      const sayChip = (sayAuto
        ? `<button type="button" class="x2-inc-chip is-auto" data-inc-open="say|${escapeHTML(r.date)}" title="${saySt.approvedCount} phiếu sự cố ĐÃ DUYỆT cho ngày này — bấm để xem/sửa phiếu">🧾 ${saySt.approvedCount} phiếu</button>`
        : '')
        + (saySt.pending > 0
          ? `<button type="button" class="x2-inc-chip is-pending" data-inc-open="say|${escapeHTML(r.date)}" title="${saySt.pending} phiếu sự cố CHỜ DUYỆT — chưa trừ vào hiệu suất">⏳ ${saySt.pending} chờ</button>`
          : '')
        + `<button type="button" class="x2-inc-chip is-new" data-inc-new="say|${escapeHTML(r.date)}" title="Lập phiếu Báo Cáo Sự Cố cho ngày này">+ Báo cáo</button>`;
      const head = `<tr class="x2-say-day-head"><td colspan="8">
        <span class="x2-say-day-date"><i data-lucide="calendar-days"></i> ${escapeHTML(formatDateDDMMYY(r.date))}</span>
        <span class="x2-say-day-workers" title="${escapeHTML(r.timeStr || '')}">${workers}</span>
        <span class="x2-say-day-inc${sayAuto ? ' is-auto' : ''}">
          <label>Sự cố:</label>
          ${flagOn('incident-manual')
            ? `<input type="number" class="x2-say-inc-input" data-say-incident="${escapeHTML(r.date)}" min="0" step="any" value="${r.incident > 0 ? r.incident : ''}" placeholder="0"${sayAuto ? ' readonly' : ''} title="${sayAuto ? `Lấy từ ${saySt.approvedCount} phiếu sự cố ĐÃ DUYỆT (${r.incident} giờ) — sửa/xoá phiếu trong Báo Cáo Sự Cố thay vì nhập tay` : 'Giờ SỰ CỐ của ngày (giờ kết thúc dự kiến bị đẩy lùi do máy hỏng/thiếu nan…) — Hiệu suất = Giờ cần ÷ (Giờ thực tế − Giờ sự cố)'}">
              <span class="x2-say-inc-unit">h</span>`
            : `<strong class="x2-inc-val" data-say-incident="${escapeHTML(r.date)}" data-say-incident-value="${r.incident > 0 ? r.incident : 0}"
                title="Giờ sự cố CHỈ lấy từ phiếu Báo Cáo Sự Cố ĐÃ DUYỆT — không nhập tay (Quản Trị mở lại ở Cài Đặt Hệ Thống khi cần)">${r.incident > 0 ? r.incident : 0} h</strong>`}
          ${sayChip}
        </span>
        <span class="x2-say-eff-badge${effCls}" data-flag-show="see.perf.eff"  title="${needTxt}${r.incident > 0 ? ' · Sự cố ' + fmtGio(r.incident) + 'h' : ''} → Hiệu suất CẢ NGÀY = Giờ cần ÷ (Giờ thực tế − Sự cố). Muốn biết từng ca làm tốt hay kém: xem các dòng phụ 'Theo ca' bên dưới (hiệu suất tính trong ca, không chia Sấy 1/Sấy 2).">Hiệu suất cả ngày ${effTxt}</span>
        <span class="x2-say-day-sum">${r.lanCount} lần · ${fmtM3(r.vol)} m³ · Cần ${fmtGio(r.need)}h · HC ${r.hasAssign ? fmtGio(r.hc) + 'h' : '—'} · TC ${r.hasAssign ? fmtGio(r.tc) + 'h' : '—'}</span>
      </td></tr>`;
      const body = sayShiftRowsHtml(r) + r.groups.map(g => groupHtml(r, g) + (g.charges.length ? g.charges.map(rowHtml).join('') : '')).join('');
      return head + body;
    }).join('');
    initLucide();
  }

  // Ô "Số lần TH" của NHÓM (ngày + công đoạn): gõ số lần than hóa THẬT rồi
  // Enter / rời ô → lưu ngay (uỷ nhiệm sự kiện change trên tbody).
  function onSayTimesChange(e) {
    const t = e && e.target;
    if (!t || typeof t.getAttribute !== 'function') return;
    const dateVal = t.getAttribute('data-say-times');
    if (!dateVal) return;
    setSayGroupTimes(dateVal, t.getAttribute('data-say-stage') || 'say1', t.value);
  }



  // Số ngày gần nhất hiện trên bảng thống kê (bảng quá dài sẽ khó xem)
  const SAY_STATS_MAX_DAYS = 30;

  // (Bảng thống kê nay vẽ theo TỪNG LẦN than hóa — xem renderX2SayStats phía trên)

  // ─── THU GỌN BẢNG KANBAN LÔ NAN (thẻ Than Hóa + Sấy) ─────────
  // Bảng Kanban rất dài → cho thu gọn: khi thu gọn vẫn thấy thanh công cụ
  // (Thêm Lô Sấy Mới / Chuyển Kho), dòng tổng quan số lô từng công đoạn và bảng
  // thống kê sấy; trạng thái nhớ theo máy (localStorage).
  function kanbanCollapsedSaved() {
    try { return localStorage.getItem(STORAGE_KEY_X2_KANBAN_COLLAPSED) === '1'; } catch (e) { return false; }
  }
  // Dòng tổng quan: Sấy 1 / Sấy 2 / Kho — số lô · m³ · số thanh (hiện khi thu gọn)
  function renderX2KanbanSummary() {
    const el = document.getElementById('x2-kanban-summary');
    if (!el) return;
    const label = { say1: 'Sấy 1', say2: 'Sấy 2', kho: 'Kho' };
    const part = stage => {
      const list = (state.batches || []).filter(b => b && b.stage === stage);
      const vol = list.reduce((s, b) => s + batchVolumeOf(b), 0);
      const qty = list.reduce((s, b) => s + (Number(b.quantity) || 0), 0);
      return `<span class="x2-kanban-sum-item"><b>${label[stage]}</b>: ${list.length} lô · ${fmtM3(vol)} m³ · ${qty.toLocaleString('vi-VN')} thanh</span>`;
    };
    el.innerHTML = ['say1', 'say2', 'kho'].map(part).join('');
  }
  // Áp trạng thái thu gọn đã lưu (gọi mỗi lần vẽ thẻ)
  function applyX2KanbanCollapsed() {
    const card = document.getElementById('x2-than-hoa-card');
    if (!card) return;
    const collapsed = kanbanCollapsedSaved();
    card.classList.toggle('kanban-board-collapsed', collapsed);
    const label = document.getElementById('x2-kanban-toggle-label');
    if (label) label.textContent = collapsed ? 'Mở bảng lô' : 'Thu gọn bảng lô';
    renderX2KanbanSummary();
  }
  function toggleX2KanbanBoard() {
    const card = document.getElementById('x2-than-hoa-card');
    if (!card) return;
    const next = !card.classList.contains('kanban-board-collapsed');
    card.classList.toggle('kanban-board-collapsed', next);
    try { localStorage.setItem(STORAGE_KEY_X2_KANBAN_COLLAPSED, next ? '1' : '0'); } catch (e) {}
    const label = document.getElementById('x2-kanban-toggle-label');
    if (label) label.textContent = next ? 'Mở bảng lô' : 'Thu gọn bảng lô';
    renderX2KanbanSummary();
    initLucide();
  }

  // ─── KHUNG THẺ THAN HÓA + SẤY: BẢNG ĐIỀU KHIỂN ↔ BẢNG DỮ LIỆU ──
  // Bảng điều khiển lò sấy (2 hàng thẻ icon — js/kiln.js) là khung MẶC ĐỊNH;
  // bấm tab "Bảng Dữ Liệu" mới thấy thống kê than hóa + Kanban lô nan như cũ.
  // Khung đang xem nhớ theo máy (localStorage — giống thu gọn bảng Kanban).
  function sayFrameSaved() {
    try { return localStorage.getItem(STORAGE_KEY_X2_SAY_FRAME) === 'data' ? 'data' : 'ctrl'; }
    catch (e) { return 'ctrl'; }
  }
  // Áp khung đã lưu (gọi mỗi lần vẽ thẻ — ẩn/hiện 2 khung + 2 nút tab)
  function applyX2SayFrame() {
    const card = document.getElementById('x2-than-hoa-card');
    if (!card) return;
    const frame = sayFrameSaved();
    card.classList.toggle('x2-say-frame-data', frame === 'data');
    const ctrl = document.getElementById('x2-say-frame-ctrl');
    const data = document.getElementById('x2-say-frame-data');
    if (ctrl) ctrl.hidden = frame !== 'ctrl';
    if (data) data.hidden = frame !== 'data';
    const tCtrl = document.getElementById('x2-say-tab-ctrl');
    const tData = document.getElementById('x2-say-tab-data');
    if (tCtrl) {
      tCtrl.classList.toggle('active', frame === 'ctrl');
      tCtrl.setAttribute('aria-selected', frame === 'ctrl' ? 'true' : 'false');
    }
    if (tData) {
      tData.classList.toggle('active', frame === 'data');
      tData.setAttribute('aria-selected', frame === 'data' ? 'true' : 'false');
    }
  }
  function switchX2SayFrame(frame) {
    try { localStorage.setItem(STORAGE_KEY_X2_SAY_FRAME, frame === 'data' ? 'data' : 'ctrl'); } catch (e) {}
    applyX2SayFrame();
    if (frame === 'ctrl') renderKilnBoard(); // đang mở khung điều khiển → vẽ lại bảng lò
    initLucide();
  }

  // ══════════════════════════════════════════════════════════════
  // ĐƠN VỊ ĐỊNH MỨC 2 CÔNG ĐOẠN: BỐC LUỒNG + CẮT CHỌN = SỐ XE / GIỜ
  // (21/10/2026 — chốt với người dùng; phương án A)
  //   • Công suất = tổng SỐ XE trong ngày ÷ giờ làm việc hiệu dụng.
  //   • Hiệu suất  = Công suất ÷ Định mức tháng (xe/h).
  //   • Lượt CHƯA có số xe (lô cũ / luồng ống) → SỐ XE TƯƠNG ĐƯƠNG
  //     ≈ KL ÷ KL/xe (kgPerCart của lượt nếu có, mặc định 600 kg) — hiển thị "≈".
  //   • Định mức đã khai theo kg/h TRƯỚC ĐÂY (VD 2000 kg/h) được QUY ĐỔI
  //     ÷ KL/xe mặc định → 3,333 xe/h. Nhờ vậy HIỆU SUẤT LỊCH SỬ KHÔNG ĐỔI
  //     (tử số và mẫu số cùng chia 600). Chỉ quy đổi giá trị > XE_RATE_LEGACY_MAX
  //     nên KHÔNG BAO GIỜ chia 2 lần (3,33 < 100 → giữ nguyên).
  // ══════════════════════════════════════════════════════════════

export {
  isThanHoaPos,
  hrThanHoaAssignmentsOf,
  SAY_RATE_DEFAULT,
  fmtM3,
  fmtGio,
  fmtNum,
  sayTypeKeyOf,
  sayRateEntryOf,
  sayMinutesPerCharge,
  sayM3PerCharge,
  loadX2SayRates,
  openX2SayRateModal,
  closeX2SayRateModal,
  handleX2SayRateRowSave,
  handleX2SayRateRowReset,
  handleX2SayRateAddMonth,
  renderX2SayRateModal,
  renderX2SayRateChip,
  batchVolumeOf,
  batchPassedStage,
  SAY_NO_AUTO_FROM,
  sayManualTimesOf,
  sayShiftOf,
  sayShiftMapOf,
  sayGroupLots,
  sayBuildCharges,
  sayBatchChargeLabel,
  sayChargeRows,
  sayShiftPerfOf,
  loadX2SayTimes,
  setSayGroupTimes,
  loadX2SayIncidents,
  sayIncidentOf,
  applySayIncidentValue,
  setSayIncident,
  saveSayIncidentSilent,
  debounceIncidentInput,
  onSayIncidentChange,
  onSayIncidentInput,
  loadX2StageIncidents,
  applyStageIncidentValue,
  setStageIncident,
  saveStageIncidentSilent,
  onStageIncidentInput,
  onStageIncidentChange,
  renderX2SayStats,
  onSayTimesChange,
  renderX2KanbanSummary,
  applyX2KanbanCollapsed,
  toggleX2KanbanBoard,
  applyX2SayFrame,
  switchX2SayFrame,
};