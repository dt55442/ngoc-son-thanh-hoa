// js/xuong2/xuong1-chain.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { STORAGE_KEY_X1_BO_LENGTHS, STORAGE_KEY_X1_BO_WIDTHS, STORAGE_KEY_X1_NAN_PLAN, state } from '../state.js';
import { trackDeleted, untrackDeleted } from '../tombstone.js';
import { escapeHTML, showToast } from '../utils.js';
import { storageModule, fmtKg } from './core.js';
import { x2OpenCard } from './launcher.js';
import { x2FloatShow, x2FloatHide } from './bao-tinh.js';
import { X1_LT_CLASSES, x1LtNormClassValues, x1WarehouseStockSummary, x1KhoMatGroupOf } from './xuong1-loc-thanh.js';
import { x1LocThanhSourceSummaryOf } from './xuong1-loc-thanh-form.js';

  const X1_BO_LENGTH_DEFAULTS = [50, 60, 65, 70, 75, 80, 87, 90, 95, 100, 105];
  let boLengthPicked = new Set(); // tick hiện tại ở form Bổ — THUẦN PHIÊN (không lưu)

  function x1BoLengthAll() {
    const set = new Set(X1_BO_LENGTH_DEFAULTS);
    (state.x1BoLengthOptions || []).forEach(v => {
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n > 0) set.add(n);
    });
    return [...set].sort((a, b) => a - b);
  }
  function loadX1BoLengthOptions() {
    const raw = localStorage.getItem(STORAGE_KEY_X1_BO_LENGTHS);
    if (raw) {
      try { const a = JSON.parse(raw); state.x1BoLengthOptions = Array.isArray(a) ? a : []; }
      catch (e) { state.x1BoLengthOptions = []; }
    } else state.x1BoLengthOptions = [];
  }
  function saveX1BoLengthOptions() {
    try { localStorage.setItem(STORAGE_KEY_X1_BO_LENGTHS, JSON.stringify(state.x1BoLengthOptions || [])); }
    catch (e) { showToast('Không lưu được danh mục chiều dài (bộ nhớ đầy?).', 'error'); return; }
    logDataChange(['x1BoLengthOptions']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }
  // Tập chiều dài lịch sử trên bản ghi Bổ; bản cũ chưa có → trả danh mục gợi ý.
  function x1BoLengthsOfRec(rec) {
    const a = rec && Array.isArray(rec.lengths)
      ? rec.lengths.map(Number).filter(Number.isFinite).map(n => Math.round(n)) : [];
    return a.length ? [...new Set(a)].sort((x, y) => x - y) : x1BoLengthAll();
  }
  function x1BoLengthsOfBoId(boId) {
    const rec = (state.xuong1BoRecords || []).find(r => r.id === boId);
    return x1BoLengthsOfRec(rec);
  }
  // Truy chuỗi lịch sử Lọc Thanh ← Phơi Sấy ← Bổ để đọc chiều dài cũ.
  function x1BoLengthsOfPhoiSay(psId) {
    const ps = (state.xuong1PhoiSayRecords || []).find(r => r.id === psId);
    return x1BoLengthsOfBoId(ps && ps.boId);
  }
  function x1BoWidthsOfPhoiSay(psId) {
    const ps = (state.xuong1PhoiSayRecords || []).find(r => r.id === psId);
    const bo = (state.xuong1BoRecords || []).find(r => r.id === (ps && ps.boId));
    return x1BoWidthsOfRec(bo);
  }
  function x1BoLengthsBtnLabel() {
    const btn = document.getElementById('x1-bo-lengths-btn');
    if (!btn) return;
    btn.innerHTML = `<i data-lucide="ruler"></i> ${boLengthPicked.size} loại <i data-lucide="chevron-down"></i>`;
    initLucide();
  }
  function renderX1BoLengthsPicker() {
    const panel = document.getElementById('x1-bo-lengths-picker');
    if (!panel) return;
    panel.innerHTML = x1BoLengthAll().map(v => `
      <label class="x1-bo-len-opt"><input type="checkbox" data-x1-bo-len="${v}" ${boLengthPicked.has(v) ? 'checked' : ''}><span>${v} mm</span></label>`).join('')
      + `<div class="x1-bo-len-add">
           <input type="number" id="x1-bo-len-new" min="10" max="200" step="1" placeholder="mm mới (10–200)">
           <button type="button" class="btn btn-sm btn-outline" id="x1-bo-len-add-btn" title="Thêm chiều dài mới vào danh mục gợi ý"><i data-lucide="plus"></i> Thêm</button>
         </div>`;
    initLucide();
  }
  function x1BoLengthToggle(v, on) {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n <= 0) return;
    if (on) boLengthPicked.add(n); else boLengthPicked.delete(n);
    x1BoLengthsBtnLabel();
  }
  function x1BoLengthAdd() {
    const el = document.getElementById('x1-bo-len-new');
    const n = Math.round(Number(el && el.value));
    if (!Number.isFinite(n) || n < 10 || n > 200) {
      showToast('Chiều dài mới phải là số nguyên từ 10 đến 200 mm!', 'error'); return;
    }
    boLengthPicked.add(n);
    if (!x1BoLengthAll().includes(n)) {
      state.x1BoLengthOptions = [...new Set([...(state.x1BoLengthOptions || []), n])].sort((a, b) => a - b);
      saveX1BoLengthOptions();
    }
    if (el) el.value = '';
    renderX1BoLengthsPicker();
    x1BoLengthsBtnLabel();
    showToast(`Đã thêm chiều dài ${n} mm!`, 'success');
  }
  function x1BoLengthsResetDefault() {
    boLengthPicked = new Set(X1_BO_LENGTH_DEFAULTS);
    renderX1BoLengthsPicker();
    x1BoLengthsBtnLabel();
  }
  function x1BoLengthsLoadFromRec(rec) {
    boLengthPicked = new Set(x1BoLengthsOfRec(rec));
    renderX1BoLengthsPicker();
    x1BoLengthsBtnLabel();
  }
  // Mở/đóng dropdown nổi — đăng ký trong X2_FLOAT_PAIRS nên bấm ra ngoài / Esc tự ẩn
  function x1BoLengthsTogglePicker() {
    const panel = document.getElementById('x1-bo-lengths-picker');
    if (!panel) return false;
    if (panel.hidden) { renderX1BoLengthsPicker(); return x2FloatShow('x1-bo-lengths-picker', 'x1-bo-lengths-btn'); }
    return x2FloatHide('x1-bo-lengths-picker', 'x1-bo-lengths-btn');
  }

  // ─── BẢN RỘNG — ĐÃ BỎ KHỎI THẺ BỔ (13/11/2026) ──────────────────
  // Thẻ Bổ KHÔNG còn chọn bản rộng: bản rộng được chọn TẠI MA TRẬN của thẻ
  // Lọc Thanh (X1_LT_WIDTH_DEFAULTS). Các hàm dưới chỉ còn ĐỌC dữ liệu cũ
  // (lượt Bổ lưu `widths` trước 13/11/2026) để lịch sử không mất số.
  function x1BoWidthValue(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  }
  function loadX1BoWidthOptions() {
    const raw = localStorage.getItem(STORAGE_KEY_X1_BO_WIDTHS);
    if (raw) {
      try {
        const values = JSON.parse(raw);
        state.x1BoWidthOptions = Array.isArray(values)
          ? [...new Set(values.map(x1BoWidthValue).filter(n => n != null))].sort((a, b) => a - b)
          : [];
      } catch (e) { state.x1BoWidthOptions = []; }
    } else state.x1BoWidthOptions = [];
  }
  function x1BoWidthsOfRec(rec) {
    const values = rec && Array.isArray(rec.widths) ? rec.widths.map(x1BoWidthValue).filter(n => n != null) : [];
    return [...new Set(values)].sort((a, b) => a - b);
  }
  function x1BoNavigateStage(direction) {
    return x2OpenCard(Number(direction) < 0 ? 'x1-cat-mat-card' : 'x1-loc-thanh-card');
  }
  function x1LocThanhNavigateStage(direction) {
    return x2OpenCard(Number(direction) < 0 ? 'x1-bo-card' : 'x1-kho-card');
  }

  // ── NÚT TIẾN / LÙI Nhanh cho các thẻ Xưởng 1 (11/2026) ──
  // Luồng: Cắt Ống → Sấy Sinh → Bốc → Lọc Ống → Cắt Mắt → Bổ → Phơi Sấy → Lọc Thanh → Kho Nan
  const X1_STAGE_CHAIN = [
    'x1-cat-ong-card',
    'x1-say-sinh-card',
    'x1-boc-card',
    'x1-loc-ong-card',
    'x1-cat-mat-card',
    'x1-bo-card',
    'x1-phoi-say-card',
    'x1-loc-thanh-card',
    'x1-kho-card',
    'x1-nan-plan-card'
  ];
  function x1NavigateStage(cardId, direction) {
    const dir = Number(direction) < 0 ? -1 : 1;
    const idx = X1_STAGE_CHAIN.indexOf(cardId);
    if (idx < 0) return false;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= X1_STAGE_CHAIN.length) return false;
    return x2OpenCard(X1_STAGE_CHAIN[nextIdx]);
  }

  // ─── KẾ HOẠCH XUẤT NAN XƯỞNG 1 (52/53 TUẦN THEO NĂM ISO) ──
  // Dữ liệu KHÔNG tạo mẫu mặc định. Mỗi dòng = đúng 1 tổ hợp
  // năm · tên sản phẩm · nguyên liệu · bản rộng · chiều dài · phân loại
  // + số kg từng tuần.
  let x1NanPlanEditId = null;
  let x1NanPlanEditIds = [];
  let x1NanPlanSaving = false;

  function x1NanPlanPositiveNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  function x1NanPlanWidthOf(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0;
  }
  function x1NanPlanLengthOf(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }
  function x1NanPlanMaterialOf(value) {
    const rawValue = String(value || '');
    const raw = rawValue.toLowerCase();
    if (raw.includes('vầu') || raw.includes('vầu') || raw.includes('vau')) {
      if (raw.includes('nứa') || raw.includes('nứa') || raw.includes('nua')) return 'Vầu / Nứa';
      return 'Vầu';
    }
    if (raw.includes('nứa') || raw.includes('nứa') || raw.includes('nua')) return 'Nứa';
    const m = rawValue.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (m.includes('vau') && m.includes('nua')) return 'Vầu / Nứa';
    if (m.includes('nua')) return 'Nứa';
    if (m.includes('vau')) return 'Vầu';
    return '';
  }
  function x1NanNormalizeRomanNo(value) {
    // Trường TT La Mã chỉ còn đọc để tương thích dữ liệu cũ; UI và dữ liệu mới không dùng.
    return '';
  }
  function x1NanPlanClassificationOf(value) {
    const raw = String(value == null ? '' : value).trim();
    const m = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[\s._-]+/g, ' ').trim();
    if (!m) return '';
    if (m === 'a' || m === 'a 0') return 'A';
    if (m === 'a1' || m === 'a 1') return 'A1';
    if (m === 'nonbt' || m === 'non banh te' || m === 'banh te' ||
        m.includes('non bánh') || m.includes('non banh')) return 'Non bánh tẻ';
    if (m === 'b' || m === 'bnont' || m === 'b non tont' ||
        m === 'b non top' || m === 'b non tóp') return 'B';
    if (m === 'loai' || m.includes('loại') || m.includes('loai')) return 'Loại';
    if (m === 'bau' || m.includes('cat dau') || m.includes('cắt đầu')) return 'Cắt đầu';
    return '';
  }
  function x1NanNormalizePlanRecord(record) {
    if (!record || typeof record !== 'object') return null;
    const id = String(record.id || '').trim();
    const year = Math.round(Number(record.year) || 0);
    const material = x1NanPlanMaterialOf(record.material);
    const width = x1NanPlanWidthOf(record.width);
    const len = x1NanPlanLengthOf(record.length != null ? record.length : record.len);
    const romanNo = ''; // legacy TT La Mã is ignored
    const productName = String(record.productName != null ? record.productName :
      (record.tenSanPham != null ? record.tenSanPham : '')).trim();
    const classification = x1NanPlanClassificationOf(
      record.classification != null ? record.classification :
      (record.phanLoai != null ? record.phanLoai : (record.kind != null ? record.kind : '')));
    const priority = false; // Legacy global priority is not used; only priorityWeeks is ranked.
    if (!id || year < 2000 || year > 2100 || !material || width <= 0 || len <= 0) return null;
    const weeks = {};
    if (record.weeks && typeof record.weeks === 'object' && !Array.isArray(record.weeks)) {
      Object.keys(record.weeks).forEach(key => {
        const w = Math.round(Number(key));
        const qty = x1NanPlanPositiveNumber(record.weeks[key]);
        if (w >= 1 && w <= x1NanWeeksInYear(year) && qty > 0) weeks[String(w)] = qty;
      });
    }
    const priorityWeeks = {};
    if (record.priorityWeeks && typeof record.priorityWeeks === 'object' && !Array.isArray(record.priorityWeeks)) {
      Object.keys(record.priorityWeeks).forEach(key => {
        const normalized = x1NanPlanPriorityWeekKey(year, key);
        if (!normalized) return;
        const raw = record.priorityWeeks[key];
        if (raw === true || raw === 1 || raw === '1') priorityWeeks[normalized] = true;
        else if (raw === false || raw === 0 || raw === '0') priorityWeeks[normalized] = false;
      });
    }
    return {
      id,
      year,
      romanNo,
      productName,
      material,
      width,
      len,
      length: len,
      classification,
      weeks,
      priorityWeeks,
      priority,
      createdAt: record.createdAt || '',
      updatedAt: record.updatedAt || record.createdAt || ''
    };
  }
  function x1NanPlanPriorityWeekKey(year, value) {
    const y = Math.round(Number(year) || 0);
    if (y < 2000 || y > 2100) return '';
    const text = String(value == null ? '' : value).trim();
    let w = 0;
    const match = /^(\d{4})-W(\d{1,2})$/i.exec(text);
    if (match) {
      if (Number(match[1]) !== y) return '';
      w = Math.round(Number(match[2]) || 0);
    } else {
      w = Math.round(Number(text) || 0);
    }
    return w >= 1 && w <= x1NanWeeksInYear(y) ? x1NanWeekKey(y, w) : '';
  }
  function x1NanPlanWeekPriorityOf(plan, weekKey) {
    if (!plan || !plan.priorityWeeks || typeof plan.priorityWeeks !== 'object' ||
      Array.isArray(plan.priorityWeeks)) return false;
    const key = x1NanPlanPriorityWeekKey(plan.year, weekKey);
    if (!key || !Object.prototype.hasOwnProperty.call(plan.priorityWeeks, key)) return false;
    const value = plan.priorityWeeks[key];
    return value === true || value === 1 || value === '1';
  }
  function x1NanIsoWeekParts(dateISO) {
    const s = String(dateISO || '').slice(0, 10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return { year: 0, week: 0 };
    const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) {
      return { year: 0, week: 0 };
    }
    dt.setUTCDate(dt.getUTCDate() + 4 - (dt.getUTCDay() || 7));
    const isoYear = dt.getUTCFullYear();
    const yearStart = new Date(Date.UTC(isoYear, 0, 1));
    const week = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
    return { year: isoYear, week: week > 0 && week <= 53 ? week : 0 };
  }
  function x1NanWeeksInYear(year) {
    const y = Math.round(Number(year) || 0);
    if (y < 2000 || y > 2100) return 52;
    const dec28 = x1NanIsoWeekParts(`${y}-12-28`);
    return dec28.year === y && dec28.week === 53 ? 53 : 52;
  }
  function x1NanWeekKey(year, week) {
    const y = Math.round(Number(year) || 0);
    const w = Math.round(Number(week) || 0);
    return y > 0 && w >= 1 && w <= x1NanWeeksInYear(y)
      ? `${y}-W${String(w).padStart(2, '0')}` : '';
  }
  function x1NanIsoWeekMonday(year, week) {
    const y = Math.round(Number(year) || 0);
    const w = Math.round(Number(week) || 0);
    if (y < 2000 || y > 2100 || w < 1 || w > x1NanWeeksInYear(y)) return '';
    const jan4 = new Date(Date.UTC(y, 0, 4));
    const dow = jan4.getUTCDay() || 7;
    jan4.setUTCDate(jan4.getUTCDate() - dow + 1 + (w - 1) * 7);
    return jan4.toISOString().slice(0, 10);
  }
  function x1NanIsoWeekSunday(year, week) {
    const monday = x1NanIsoWeekMonday(year, week);
    if (!monday) return '';
    const end = new Date(`${monday}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 6);
    return end.toISOString().slice(0, 10);
  }
  function x1NanIsoWeekRangeLabel(year, week) {
    const monday = x1NanIsoWeekMonday(year, week);
    const sunday = x1NanIsoWeekSunday(year, week);
    if (!monday || !sunday) return '';
    const fmt = iso => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
      return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
    };
    return `${fmt(monday)} – ${fmt(sunday)}`;
  }
  function x1NanMonthKeyValid(monthKey) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
    if (!m) return false;
    const y = Number(m[1]), mo = Number(m[2]);
    return y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12;
  }
  function x1NanMonthShift(monthKey, direction) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
    if (!m) return '';
    const step = Number(direction) || 0;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + step, 1));
    const y = d.getUTCFullYear();
    if (y < 2000 || y > 2100) return String(monthKey || '');
    return `${y}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  function x1NanMonthRangeLabel(monthKey) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
    if (!m) return '';
    const y = Number(m[1]), mo = Number(m[2]);
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `01/${String(mo).padStart(2, '0')} – ${String(last).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  }
  // Tuần thuộc THÁNG theo NGÀY THỨ HAI của tuần ISO.
  // Đây là quy tắc duy nhất dùng ở bảng/thống kê tháng để tránh cộng trùng tuần vắt tháng.
  function x1NanMonthMondayWeeks(monthKey) {
    if (!x1NanMonthKeyValid(monthKey)) return [];
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthKey));
    const y = Number(m[1]), mo = Number(m[2]);
    const first = new Date(Date.UTC(y, mo - 1, 1));
    const last = new Date(Date.UTC(y, mo, 0));
    const result = [];
    for (let d = new Date(first); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() !== 1) continue;
      const iso = x1NanIsoWeekParts(d.toISOString().slice(0, 10));
      if (iso.year >= 2000 && iso.year <= 2100 && iso.week > 0) {
        result.push({
          year: iso.year,
          week: iso.week,
          monday: d.toISOString().slice(0, 10),
          sunday: (() => {
            const sun = new Date(d);
            sun.setUTCDate(sun.getUTCDate() + 6);
            return sun.toISOString().slice(0, 10);
          })()
        });
      }
    }
    return result;
  }
  function x1NanPlanViewModeOf() {
    return state.x1NanPlanViewMode === 'month' || state.x1NanPlanViewMode === 'year'
      ? state.x1NanPlanViewMode
      : 'week';
  }
  function x1NanCurrentIsoWeekKey() {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const p = x1NanIsoWeekParts(iso);
    return p.year && p.week ? x1NanWeekKey(p.year, p.week) : '';
  }
  function x1NanPlanPeriodValid(mode, period) {
    if (mode === 'month') return x1NanMonthKeyValid(period);
    if (mode === 'year') {
      const y = Math.round(Number(period) || 0);
      return y >= 2000 && y <= 2100;
    }
    const m = /^(\d{4})-W(\d{1,2})$/.exec(String(period || ''));
    if (!m) return false;
    const y = Number(m[1]), w = Number(m[2]);
    return y >= 2000 && y <= 2100 && w >= 1 && w <= x1NanWeeksInYear(y);
  }
  function x1NanPlanPeriodLabel(period, mode) {
    const m = mode || x1NanPlanViewModeOf();
    if (m === 'year') {
      const y = Math.round(Number(period) || 0);
      return y >= 2000 ? `Năm ${y}` : 'Năm';
    }
    if (m === 'month') {
      const n = /^(\d{4})-(\d{2})$/.exec(String(period || ''));
      if (!n) return 'Tháng';
      return `Tháng ${Number(n[2])}/${n[1]} · Theo tuần ISO (thứ Năm)`;
    }
    const w = /^(\d{4})-W(\d{1,2})$/.exec(String(period || ''));
    if (!w) return 'Tuần';
    const y = Number(w[1]), week = Number(w[2]);
    const range = x1NanIsoWeekRangeLabel(y, week);
    return `Tuần ${week}/${y}${range ? ` · ${range}` : ''}`;
  }
  function x1NanPlanEnsurePeriod(year) {
    const y = Math.round(Number(year) || 0);
    const mode = x1NanPlanViewModeOf();
    const currentWeek = x1NanCurrentIsoWeekKey();
    const currentYear = currentWeek ? Number(String(currentWeek).slice(0, 4)) : new Date().getFullYear();
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    let period = String(state.x1NanPlanPeriod || '');
    if (mode === 'week') {
      const wm = /^(\d{4})-W(\d{1,2})$/.exec(period);
      if (!wm || Number(wm[1]) !== y || !x1NanPlanPeriodValid('week', period)) {
        if (y === currentYear && x1NanPlanPeriodValid('week', currentWeek)) period = currentWeek;
        else period = x1NanWeekKey(y, 1);
      }
    } else if (mode === 'month') {
      if (!x1NanPlanPeriodValid('month', period) || Number(period.slice(0, 4)) !== y) {
        if (y === currentYear && x1NanPlanPeriodValid('month', currentMonth)) period = currentMonth;
        else period = `${y}-01`;
      }
    } else {
      period = String(y);
    }
    state.x1NanPlanPeriod = period;
    return period;
  }
  function x1NanPlanSetPeriod(period) {
    const mode = x1NanPlanViewModeOf();
    if (!x1NanPlanPeriodValid(mode, period)) return false;
    state.x1NanPlanPeriod = String(period);
    const y = mode === 'week'
      ? Number(String(period).slice(0, 4))
      : (mode === 'month' ? Number(String(period).slice(0, 4)) : Number(period));
    if (y >= 2000 && y <= 2100) state.x1NanPlanYear = String(y);
    renderX1NanPlanCard();
    return true;
  }
  function x1NanPlanSetViewMode(mode) {
    if (mode !== 'week' && mode !== 'month' && mode !== 'year') return false;
    state.x1NanPlanViewMode = mode;
    const year = x1NanPlanSelectedYear();
    if (mode === 'week') {
      const old = String(state.x1NanPlanPeriod || '');
      if (/^\d{4}-W\d{1,2}$/.test(old) && x1NanPlanPeriodValid('week', old)) {
        const m = /^(\d{4})-W(\d{1,2})$/.exec(old);
        state.x1NanPlanPeriod = Number(m[1]) === year
          ? old
          : x1NanWeekKey(year, 1);
      } else {
        const current = x1NanCurrentIsoWeekKey();
        state.x1NanPlanPeriod = current && Number(current.slice(0, 4)) === year
          ? current
          : x1NanWeekKey(year, 1);
      }
    } else if (mode === 'month') {
      const old = String(state.x1NanPlanPeriod || '');
      const current = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
      if (x1NanMonthKeyValid(old) && Number(old.slice(0, 4)) === year) {
        // giữ đúng tháng nếu đang chuyển từ mode tháng sang lại
      } else if (/^\d{4}-W\d{1,2}$/.test(old)) {
        const wm = /^(\d{4})-W(\d{1,2})$/.exec(old);
        if (Number(wm[1]) === year) {
          const weekMonday = x1NanIsoWeekMonday(Number(wm[1]), Number(wm[2]));
          state.x1NanPlanPeriod = weekMonday ? weekMonday.slice(0, 7) : `${year}-01`;
        } else {
          state.x1NanPlanPeriod = current.slice(0, 4) === String(year) ? current : `${year}-01`;
        }
      } else {
        state.x1NanPlanPeriod = current.slice(0, 4) === String(year) ? current : `${year}-01`;
      }
    } else {
      state.x1NanPlanPeriod = String(year);
    }
    state.x1NanPlanYear = String(year);
    renderX1NanPlanCard();
    return true;
  }
  function x1NanPlanShiftPeriod(direction) {
    const step = Number(direction) >= 0 ? 1 : -1;
    const mode = x1NanPlanViewModeOf();
    const period = String(state.x1NanPlanPeriod || '');
    if (mode === 'week') {
      const m = /^(\d{4})-W(\d{1,2})$/.exec(period);
      if (!m) return false;
      const monday = x1NanIsoWeekMonday(Number(m[1]), Number(m[2]));
      if (!monday) return false;
      const d = new Date(`${monday}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + step * 7);
      const p = x1NanIsoWeekParts(d.toISOString().slice(0, 10));
      if (p.year < 2000 || p.year > 2100) return false;
      state.x1NanPlanPeriod = x1NanWeekKey(p.year, p.week);
    } else if (mode === 'month') {
      const shifted = x1NanMonthShift(period, step);
      if (!shifted || shifted === period) return false;
      state.x1NanPlanPeriod = shifted;
    } else {
      const y = Math.round(Number(period) || Number(state.x1NanPlanYear) || 0) + step;
      if (y < 2000 || y > 2100) return false;
      state.x1NanPlanPeriod = String(y);
    }
    const periodY = mode === 'week'
      ? Number(String(state.x1NanPlanPeriod).slice(0, 4))
      : (mode === 'month' ? Number(String(state.x1NanPlanPeriod).slice(0, 4)) : Number(state.x1NanPlanPeriod));
    if (periodY >= 2000 && periodY <= 2100) state.x1NanPlanYear = String(periodY);
    renderX1NanPlanCard();
    return true;
  }
  function x1NanAvailableYears() {
    const now = new Date();
    const set = new Set([now.getFullYear()]);
    (state.x1NanPlans || []).forEach(plan => {
      const y = Math.round(Number(plan && plan.year) || 0);
      if (y >= 2000 && y <= 2100) set.add(y);
    });
    (state.xuong1LocThanhRecords || []).forEach(record => {
      const p = x1NanIsoWeekParts(record && record.date);
      if (p.year >= 2000 && p.year <= 2100) set.add(p.year);
    });
    return [...set].sort((a, b) => b - a);
  }
  function loadX1NanPlans() {
    state.x1NanPlans = [];
    const raw = localStorage.getItem(STORAGE_KEY_X1_NAN_PLAN);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      state.x1NanPlans = Array.isArray(arr)
        ? arr.map(x1NanNormalizePlanRecord).filter(Boolean)
        : [];
    } catch (e) {
      state.x1NanPlans = [];
    }
    return state.x1NanPlans;
  }
  function saveX1NanPlans() {
    try {
      localStorage.setItem(STORAGE_KEY_X1_NAN_PLAN, JSON.stringify(state.x1NanPlans || []));
    } catch (e) {
      showToast('Không lưu được kế hoạch xuất nan (bộ nhớ đầy hoặc bị chặn).', 'error');
      return false;
    }
    logDataChange(['x1NanPlans']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
    return true;
  }
  function x1NanPlanId() {
    return `x1-nan-plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }
  function x1NanPlanSelectedYear() {
    const el = document.getElementById('x1-nan-plan-year');
    const selected = el ? Math.round(Number(el.value) || 0) : Math.round(Number(state.x1NanPlanYear) || 0);
    if (selected >= 2000 && selected <= 2100) return selected;
    const stateYear = Math.round(Number(state.x1NanPlanYear) || 0);
    if (stateYear >= 2000 && stateYear <= 2100) return stateYear;
    const available = x1NanAvailableYears();
    return available[0] || new Date().getFullYear();
  }
  function x1NanPlanSourceMaterials(record) {
    const groups = new Map();
    const add = (srcType, qty) => {
      const weight = x1NanPlanPositiveNumber(qty);
      if (weight <= 0) return;
      const raw = String(srcType || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (raw.includes('vau') && raw.includes('nua')) {
        const share = weight / 2;
        groups.set('Vầu', (groups.get('Vầu') || 0) + share);
        groups.set('Nứa', (groups.get('Nứa') || 0) + share);
        return;
      }
      const material = x1NanPlanMaterialOf(srcType);
      if (!material) return;
      groups.set(material, (groups.get(material) || 0) + weight);
    };
    if (record && Array.isArray(record.lotAllocations)) {
      record.lotAllocations.forEach(a => add(a && a.srcType, a && a.qtyIn));
    }
    if (!groups.size) {
      const summary = record ? x1LocThanhSourceSummaryOf(record) : null;
      if (summary && Array.isArray(summary.sourceLots)) {
        summary.sourceLots.forEach(lot => add(lot && (lot.srcType || lot.material), lot && lot.qtyIn));
      }
    }
    if (!groups.size) {
      add(record && (record.srcType || record.material), record && record.qtyIn);
    }
    if (!groups.size) {
      const direct = x1NanPlanMaterialOf(record && (record.srcType || record.material));
      if (direct) groups.set(direct, x1NanPlanPositiveNumber(record && record.qtyIn) || 1);
    }
    return [...groups.entries()].map(([material, weight]) => ({ material, weight }));
  }
  function x1NanPlanRecordSizeRows(record) {
    const rows = [];
    const mode = record && record.mode === 'bo-xo' ? 'bo-xo' : 'loc-thanh';
    if (record && Array.isArray(record.matrixRows) && record.matrixRows.length) {
      record.matrixRows.forEach(row => {
        if (!row) return;
        const width = x1NanPlanWidthOf(row.width);
        const len = x1NanPlanLengthOf(row.len);
        if (width <= 0 || len <= 0) return;
        if (row.weights && typeof row.weights === 'object') {
          if (mode === 'bo-xo') {
            const qty = x1NanPlanPositiveNumber(row.weights.bo);
            if (qty > 0) rows.push({ width, len, classification: '', qty, legacyOnly: false });
          } else {
            const values = x1LtNormClassValues(row.weights);
            X1_LT_CLASSES.filter(c => c.id !== 'loai').forEach(c => {
              const qty = x1NanPlanPositiveNumber(values[c.id]);
              if (qty > 0) rows.push({
                width,
                len,
                classification: c.label,
                qty
              });
            });
          }
        } else if (row.counts && typeof row.counts === 'object') {
          const values = x1LtNormClassValues(row.counts);
          X1_LT_CLASSES.filter(c => c.id !== 'loai').forEach(c => {
            const qty = x1NanPlanPositiveNumber(values[c.id]);
            if (qty > 0) rows.push({
              width,
              len,
              classification: c.label,
              qty
            });
          });
        }
      });
    }
    if (!rows.length && record && Array.isArray(record.lengthRows) && record.lengthRows.length) {
      record.lengthRows.forEach(row => {
        const len = x1NanPlanLengthOf(row && row.len);
        const qty = x1NanPlanPositiveNumber(row && row.kg);
        // Không suy đoán bản rộng/phân loại khi dữ liệu cũ chỉ còn chiều dài.
        if (len > 0 && qty > 0) rows.push({ width: 0, len, classification: '', qty, legacyOnly: true });
      });
    }
    if (!rows.length) {
      const width = x1NanPlanWidthOf(record && (record.width || record.banRong));
      const len = x1NanPlanLengthOf(record && (record.length != null ? record.length : (record.len || record.chieuDai)));
      const qty = x1NanPlanPositiveNumber(record && record.qtyOk);
      const classification = x1NanPlanClassificationOf(record && (
        record.classification != null ? record.classification :
        (record.phanLoai != null ? record.phanLoai : record.kind)));
      if (width > 0 && len > 0 && qty > 0) rows.push({
        width,
        len,
        classification,
        qty,
        legacyOnly: !classification
      });
    }
    return rows;
  }
  function x1NanActualKey(year, week, material, width, len, classification) {
    const w = Math.round(Number(week) || 0);
    const y = Math.round(Number(year) || 0);
    const mw = x1NanPlanWidthOf(width);
    const ml = x1NanPlanLengthOf(len);
    const mat = x1NanPlanMaterialOf(material);
    if (!y || w < 1 || w > x1NanWeeksInYear(y) || !mat || mw <= 0 || ml <= 0) return '';
    if (arguments.length >= 6 && classification != null && String(classification).trim()) {
      const cls = x1NanPlanClassificationOf(classification);
      if (!cls || cls === 'Loại') return '';
      return `${y}|${w}|${mat}|${mw}|${ml}|${cls}`;
    }
    return `${y}|${w}|${mat}|${mw}|${ml}`;
  }
  function x1NanActualMap(year, records) {
    const y = Math.round(Number(year) || 0);
    const map = {};
    const list = Array.isArray(records) ? records : (state.xuong1LocThanhRecords || []);
    list.forEach(record => {
      if (!record) return;
      const p = x1NanIsoWeekParts(record.date);
      if (p.year !== y || p.week < 1 || p.week > x1NanWeeksInYear(y)) return;
      let sources = x1NanPlanSourceMaterials(record);
      // Fallback trực tiếp cho dữ liệu thử/migrated thiếu srcType snapshot:
      // vẫn gom nguồn thay thế Vầu/Nứa nhưng không cộng KL Loại vào thực tế.
      if (!sources.length) {
        const directSources = new Map();
        (Array.isArray(record.lotAllocations) ? record.lotAllocations : []).forEach(a => {
          const mat = x1NanPlanMaterialOf(a && a.srcType);
          const qty = x1NanPlanPositiveNumber(a && a.qtyIn);
          if (mat && qty > 0) directSources.set(mat, (directSources.get(mat) || 0) + qty);
        });
        if (!directSources.size) {
          const mat = x1NanPlanMaterialOf(record.srcType || record.material);
          const qty = x1NanPlanPositiveNumber(record.qtyIn);
          if (mat && qty > 0) directSources.set(mat, qty);
        }
        sources = [...directSources.entries()].map(([material, weight]) => ({ material, weight }));
      }
      if (!sources.length) return;
      const sourceTotal = sources.reduce((sum, s) => sum + s.weight, 0);
      let sizeRows = x1NanPlanRecordSizeRows(record);
      // Fallback đọc trực tiếp ma trận để không phụ thuộc snapshot rendering cũ.
      if ((!sizeRows.length) && Array.isArray(record.matrixRows) && record.matrixRows.length) {
        sizeRows = [];
        record.matrixRows.forEach(row => {
          const width = x1NanPlanWidthOf(row && row.width);
          const len = x1NanPlanLengthOf(row && row.len);
          if (width <= 0 || len <= 0) return;
          if (record.mode === 'bo-xo') {
            const qty = x1NanPlanPositiveNumber(row.weights && row.weights.bo);
            if (qty > 0) sizeRows.push({ width, len, classification: '', qty, legacyOnly: false });
          } else {
            X1_LT_CLASSES.forEach(c => {
              if (c.id === 'loai') return;
              const qty = x1NanPlanPositiveNumber(row.weights && row.weights[c.id]);
              if (qty > 0) sizeRows.push({ width, len, classification: c.label, qty });
            });
          }
        });
      }
      sizeRows.forEach(sizeRow => {
        sources.forEach(source => {
          const proportion = sourceTotal > 0 ? source.weight / sourceTotal : (1 / sources.length);
          const qty = sizeRow.qty * proportion;
          if (!(qty > 0)) return;
          if (sizeRow.width <= 0 || sizeRow.len <= 0) return;
          const cls = x1NanPlanClassificationOf(sizeRow.classification);
          if (cls && cls !== 'Loại') {
            const exactKey = x1NanActualKey(
              y, p.week, source.material, sizeRow.width, sizeRow.len, cls);
            if (exactKey) map[exactKey] = (Number(map[exactKey]) || 0) + qty;
          }
          // Chỉ giữ khóa 5 cũ để tương thích dữ liệu kế hoạch/lịch sử cũ.
          // Bảng mới luôn tra khóa 6 exact; khóa cũ không được dùng thay cho
          // phân loại khác hoặc cộng gộp sai.
          if (!sizeRow.legacyOnly) {
            const oldKey = x1NanActualKey(y, p.week, source.material, sizeRow.width, sizeRow.len);
            if (oldKey) map[oldKey] = (Number(map[oldKey]) || 0) + qty;
          }
        });
      });
    });
    return map;
  }
  function x1NanActualQtyOf(records, year, week, material, width, len, classification) {
    const y = Math.round(Number(year) || 0);
    const w = Math.round(Number(week) || 0);
    const key = arguments.length >= 7 && classification
      ? x1NanActualKey(y, w, material, width, len, classification)
      : x1NanActualKey(y, w, material, width, len);
    if (!key) return 0;
    const map = x1NanActualMap(y, records);
    return Number(map[key]) || 0;
  }
  function x1NanResponseRatio(plan, actual) {
    const p = x1NanPlanPositiveNumber(plan);
    const a = x1NanPlanPositiveNumber(actual);
    return p > 0 ? (a / p) * 100 : null;
  }
  function x1NanContinuousLevel(streak) {
    const n = Math.round(Number(streak) || 0);
    if (n >= 8) return 8;
    if (n >= 4) return 4;
    if (n >= 2) return 2;
    if (n >= 1) return 1;
    return 0;
  }
  function x1NanContinuousStreakAt(plans, actuals, index, year) {
    const p = Array.isArray(plans) ? plans : [];
    const a = Array.isArray(actuals) ? actuals : [];
    const y = Math.round(Number(year) || 0);
    const weekCount = y >= 2000 && y <= 2100
      ? x1NanWeeksInYear(y)
      : Math.max(p.length, a.length, 1);
    let streak = 0;
    for (let i = 0; i <= index && i < weekCount; i++) {
      const plan = x1NanPlanPositiveNumber(p[i]);
      const actual = x1NanPlanPositiveNumber(a[i]);
      if (plan > 0 && actual >= plan) streak++;
      else streak = 0;
    }
    return streak;
  }
  function x1NanContinuousLevelAt(plans, actuals, index, year) {
    return x1NanContinuousLevel(x1NanContinuousStreakAt(plans, actuals, index, year));
  }
  function x1NanContinuousMaxLevel(plans, actuals, year) {
    const p = Array.isArray(plans) ? plans : [];
    const a = Array.isArray(actuals) ? actuals : [];
    const y = Math.round(Number(year) || 0);
    const weekCount = y >= 2000 && y <= 2100
      ? x1NanWeeksInYear(y)
      : Math.max(p.length, a.length, 1);
    let max = 0;
    for (let i = 0; i < weekCount; i++) {
      max = Math.max(max, x1NanContinuousLevelAt(plans, actuals, i, y));
    }
    return max;
  }
  function x1NanStockQtyOf(material, width, length, classification, summaryArg) {
    let mat = material, mw = width, ml = length, cls = classification, summary = summaryArg;
    if (material && typeof material === 'object' && !Array.isArray(material)) {
      const plan = material;
      mat = plan.material;
      mw = plan.width != null ? plan.width : plan.len;
      ml = plan.length != null ? plan.length : plan.len;
      cls = plan.classifications && Array.isArray(plan.classifications)
        ? plan.classifications
        : plan.classification;
      summary = typeof width === 'object' ? width : summaryArg;
    }
    if (Array.isArray(cls)) {
      return x1NanStockQtyForClassifications(mat, mw, ml, cls, summary);
    }
    mat = x1NanPlanMaterialOf(mat);
    mw = x1NanPlanWidthOf(mw);
    ml = x1NanPlanLengthOf(ml);
    cls = x1NanPlanClassificationOf(cls);
    if (!mat || mw <= 0 || ml <= 0 || !cls) return 0;
    const stock = summary && Array.isArray(summary.groups)
      ? summary
      : x1WarehouseStockSummary();
    let qty = 0;
    (stock.groups || []).forEach(group => {
      if (!group || group.unit !== 'kg') return;
      const gm = typeof x1KhoMatGroupOf === 'function'
        ? x1KhoMatGroupOf(group.material)
        : x1NanPlanMaterialOf(group.material);
      const gw = x1NanPlanWidthOf(group.width);
      const gl = x1NanPlanLengthOf(group.len);
      const gc = x1NanPlanClassificationOf(group.kind);
      const matchesMaterial = mat === 'Vầu / Nứa'
        ? (gm === 'Vầu / Nứa' || gm === 'Vầu' || gm === 'Nứa')
        : gm === mat;
      if (matchesMaterial && gw === mw && gl === ml && gc === cls) {
        qty += x1NanPlanPositiveNumber(group.qty);
      }
    });
    return qty;
  }
  function x1NanCapacitySummaryOf(plan, actuals, stockQty, year, currentWeek) {
    const planWeeks = Array.isArray(plan)
      ? plan
      : x1NanPlanWeekArray(plan);
    const actualWeeks = Array.isArray(actuals) ? actuals : [];
    const y = Math.round(Number(year) || (plan && plan.year) || 0);
    const weekCount = y >= 2000 && y <= 2100 ? x1NanWeeksInYear(y) : planWeeks.length;
    let week = Math.round(Number(currentWeek) || 0);
    if (week < 1 || week > weekCount) {
      const now = new Date();
      const today = x1NanIsoWeekParts(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
      if (today.year === y && today.week >= 1) {
        week = today.week;
      } else {
        week = 0;
        for (let i = weekCount - 1; i >= 0; i--) {
          if (x1NanPlanPositiveNumber(planWeeks[i]) > 0) { week = i + 1; break; }
        }
      }
    }
    const planQty = week >= 1 ? x1NanPlanPositiveNumber(planWeeks[week - 1]) : 0;
    const stock = x1NanPlanPositiveNumber(stockQty);
    const deficit = Math.max(0, planQty - stock);
    return {
      level: x1NanContinuousMaxLevel(planWeeks, actualWeeks, y),
      week,
      planQty,
      stockQty: stock,
      deficit,
      covered: planQty > 0 ? stock >= planQty : true
    };
  }
  function x1NanPlanGroupedRecords(plans, mode, period) {
    const viewMode = mode === 'month' || mode === 'year'
      ? mode
      : (mode === 'week' ? 'week' : '');
    const weekMatch = /^(\d{4})-W(\d{1,2})$/i.exec(String(period || ''));
    const weekKey = viewMode === 'week' && weekMatch
      ? x1NanPlanPriorityWeekKey(Number(weekMatch[1]), weekMatch[0])
      : '';
    const productMap = new Map();
    (Array.isArray(plans) ? plans : []).forEach(plan => {
      if (!plan) return;
      const productName = String(plan.productName != null ? plan.productName :
        (plan.tenSanPham != null ? plan.tenSanPham : '')).trim() || 'Chưa đặt tên';
      const material = x1NanPlanMaterialOf(plan.material);
      const width = x1NanPlanWidthOf(plan.width);
      const length = x1NanPlanLengthOf(plan.length != null ? plan.length : plan.len);
      if (!material || width <= 0 || length <= 0) return;
      if (!productMap.has(productName)) productMap.set(productName, new Map());
      const childMap = productMap.get(productName);
      const key = `${material}|${width}|${length}`;
      if (!childMap.has(key)) {
        childMap.set(key, {
          productName,
          material,
          width,
          length,
          priority: false,
          plans: []
        });
      }
      childMap.get(key).plans.push(plan);
    });

    // Tương thích dữ liệu cũ đã lưu Vầu và Nứa riêng:
    // gom đúng cùng quy cách thành một dòng thay thế "Vầu / Nứa".
    productMap.forEach(childMap => {
      const exactBySize = new Map();
      [...childMap.values()].forEach(child => {
        if (child.material !== 'Vầu' && child.material !== 'Nứa') return;
        const sizeKey = `${child.width}|${child.length}`;
        if (!exactBySize.has(sizeKey)) exactBySize.set(sizeKey, new Map());
        exactBySize.get(sizeKey).set(child.material, child);
      });
      exactBySize.forEach((byMaterial, sizeKey) => {
        if (!byMaterial.has('Vầu') || !byMaterial.has('Nứa')) return;
        const vau = byMaterial.get('Vầu');
        const nua = byMaterial.get('Nứa');
        const key = `Vầu / Nứa|${sizeKey}`;
        let alt = childMap.get(key);
        if (!alt) {
          alt = {
            productName: vau.productName,
            material: 'Vầu / Nứa',
            width: vau.width,
            length: vau.length,
            priority: false,
            plans: []
          };
          childMap.set(key, alt);
        }
        alt.plans.push(...vau.plans, ...nua.plans);
        childMap.delete(`Vầu|${sizeKey}`);
        childMap.delete(`Nứa|${sizeKey}`);
      });
    });

    return [...productMap.entries()]
      .map(([productName, childMap]) => {
        const children = [...childMap.values()].map(child => {
          const plansOfChild = child.plans || [];
          const priorityStates = weekKey
            ? plansOfChild.map(p => p && x1NanPlanWeekPriorityOf(p, weekKey))
            : [];
          const priorityCount = priorityStates.filter(Boolean).length;
          child.priority = weekKey && plansOfChild.length > 0 &&
            priorityCount === plansOfChild.length;
          child.indeterminate = weekKey && plansOfChild.length > 0 &&
            priorityCount > 0 && priorityCount < plansOfChild.length;
          return child;
        }).sort((a, b) => {
          const priorityDiff = weekKey
            ? Number(b.priority) - Number(a.priority)
            : 0;
          return priorityDiff ||
            a.material.localeCompare(b.material, 'vi') ||
            a.width - b.width ||
            a.length - b.length;
        });
        const allPlans = children.flatMap(child => child.plans || []);
        const priorityStates = weekKey
          ? allPlans.map(p => p && x1NanPlanWeekPriorityOf(p, weekKey))
          : [];
        const priorityCount = priorityStates.filter(Boolean).length;
        return {
          productName,
          priority: !!weekKey && allPlans.length > 0 && priorityCount === allPlans.length,
          indeterminate: !!weekKey && allPlans.length > 0 &&
            priorityCount > 0 && priorityCount < allPlans.length,
          children
        };
      })
      .sort((a, b) => {
        const priorityDiff = weekKey
          ? Number(b.priority) - Number(a.priority)
          : 0;
        return priorityDiff ||
          a.productName.localeCompare(b.productName, 'vi');
      });
  }
  function x1NanPlanChildWeekPriority(child, weekKey) {
    const plans = child && Array.isArray(child.plans) ? child.plans : [];
    if (!plans.length) return { priority: false, indeterminate: false };
    const states = plans.map(plan => x1NanPlanWeekPriorityOf(plan, weekKey));
    const priorityCount = states.filter(Boolean).length;
    return {
      priority: priorityCount === plans.length,
      indeterminate: priorityCount > 0 && priorityCount < plans.length
    };
  }
  function x1NanPlanChildClassifications(child) {
    const set = new Set();
    (child && Array.isArray(child.plans) ? child.plans : []).forEach(plan => {
      const classification = x1NanPlanClassificationOf(
        plan && plan.classification != null ? plan.classification :
        (plan && plan.phanLoai != null ? plan.phanLoai : (plan && plan.kind)));
      if (classification) set.add(classification);
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
  }
  function x1NanPlanChildPlanWeeks(child, year) {
    const y = Math.round(Number(year) || (child && child.plans && child.plans[0]
      ? child.plans[0].year : 0) || 0);
    const weekCount = y >= 2000 && y <= 2100 ? x1NanWeeksInYear(y) : 53;
    const totals = Array.from({ length: weekCount }, () => 0);
    (child && Array.isArray(child.plans) ? child.plans : []).forEach(plan => {
      if (plan && Number(plan.year) === y) {
        for (let w = 1; w <= weekCount; w++) {
          totals[w - 1] += x1NanPlanPositiveNumber(plan.weeks && plan.weeks[String(w)]);
        }
      }
    });
    return totals;
  }
  function x1NanPlanChildActualWeeks(child, year, actualMapArg) {
    const y = Math.round(Number(year) || 0);
    const weekCount = y >= 2000 && y <= 2100 ? x1NanWeeksInYear(y) : 53;
    const totals = Array.from({ length: weekCount }, () => 0);
    const actualMap = actualMapArg && typeof actualMapArg === 'object'
      ? actualMapArg
      : x1NanActualMap(y, state.xuong1LocThanhRecords || []);
    const plans = (child && Array.isArray(child.plans) ? child.plans : [])
      .filter(plan => !plan || Number(plan.year) === y);
    const exactPlans = plans.filter(plan =>
      !!x1NanPlanClassificationOf(plan && plan.classification));
    const selectedPlans = exactPlans.length ? exactPlans : plans;
    for (let w = 1; w <= weekCount; w++) {
      selectedPlans.forEach(plan => {
        const classification = x1NanPlanClassificationOf(plan && plan.classification);
        let key = '';
        if (classification) {
          if (child.material === 'Vầu / Nứa') {
            totals[w - 1] += Number(actualMap[x1NanActualKey(
              y, w, 'Vầu', child.width, child.length, classification)]) || 0;
            totals[w - 1] += Number(actualMap[x1NanActualKey(
              y, w, 'Nứa', child.width, child.length, classification)]) || 0;
            return;
          }
          key = x1NanActualKey(
            y, w, child.material, child.width, child.length, classification);
        } else {
          if (child.material === 'Vầu / Nứa') {
            totals[w - 1] += Number(actualMap[x1NanActualKey(
              y, w, 'Vầu', child.width, child.length)]) || 0;
            totals[w - 1] += Number(actualMap[x1NanActualKey(
              y, w, 'Nứa', child.width, child.length)]) || 0;
            return;
          }
          key = x1NanActualKey(y, w, child.material, child.width, child.length);
        }
        if (key) totals[w - 1] += Number(actualMap[key]) || 0;
      });
    }
    return totals;
  }
  function x1NanStockQtyForClassifications(material, width, length, classifications, summaryArg) {
    const mat = x1NanPlanMaterialOf(material);
    const mw = x1NanPlanWidthOf(width);
    const ml = x1NanPlanLengthOf(length);
    if (!mat || mw <= 0 || ml <= 0) return 0;
    const breakdown = x1NanStockBreakdownOf(mat, mw, ml, summaryArg);
    const normalizedClassifications = (Array.isArray(classifications) ? classifications : [])
      .map(x1NanPlanClassificationOf)
      .filter(Boolean);
    const selected = new Set(normalizedClassifications.filter(c => c !== 'Loại'));
    if (selected.size === 0 &&
      normalizedClassifications.length > 0 &&
      normalizedClassifications.every(c => c === 'Loại')) {
      return x1NanPlanPositiveNumber(breakdown['Loại']);
    }
    if (selected.size === 0) return x1NanPlanPositiveNumber(breakdown.total);
    let qty = 0;
    selected.forEach(c => {
      qty += x1NanPlanPositiveNumber(breakdown[c]);
    });
    return qty;
  }
  function x1NanStockBreakdownOf(material, width, length, summaryArg) {
    let mat = x1NanPlanMaterialOf(material);
    let mw = x1NanPlanWidthOf(width);
    let ml = x1NanPlanLengthOf(length);
    if (material && typeof material === 'object' && !Array.isArray(material)) {
      const child = material;
      mat = x1NanPlanMaterialOf(child.material);
      mw = x1NanPlanWidthOf(child.width);
      ml = x1NanPlanLengthOf(child.length != null ? child.length : child.len);
      if (width && typeof width === 'object' && Array.isArray(width.groups)) {
        summaryArg = width;
      }
    }
    const breakdown = {
      A: 0,
      A1: 0,
      'Non bánh tẻ': 0,
      B: 0,
      'Loại': 0,
      total: 0
    };
    if (!mat || mw <= 0 || ml <= 0) return breakdown;
    const stock = summaryArg && Array.isArray(summaryArg.groups)
      ? summaryArg
      : x1WarehouseStockSummary();
    (stock.groups || []).forEach(group => {
      if (!group || group.unit !== 'kg') return;
      const gw = x1NanPlanWidthOf(group.width);
      const gl = x1NanPlanLengthOf(group.len);
      if (gw !== mw || gl !== ml) return;
      const gm = typeof x1KhoMatGroupOf === 'function'
        ? x1KhoMatGroupOf(group.material)
        : x1NanPlanMaterialOf(group.material);
      let matches = false;
      if (mat === 'Vầu / Nứa') {
        matches = gm === 'Vầu / Nứa' || gm === 'Vầu' || gm === 'Nứa';
      } else {
        matches = gm === mat;
      }
      if (!matches) return;
      const qty = x1NanPlanPositiveNumber(group.qty);
      if (qty <= 0) return;
      breakdown.total += qty;
      const gc = x1NanPlanClassificationOf(group.kind);
      if (Object.prototype.hasOwnProperty.call(breakdown, gc)) {
        breakdown[gc] += qty;
      }
    });
    return breakdown;
  }
  function x1NanStockBreakdownText(material, width, length, summaryArg, classificationsArg) {
    let mat = '';
    let mw = 0;
    let ml = 0;
    let summary = null;
    let selectedClassifications = [];
    const asSummary = value =>
      value && typeof value === 'object' && !Array.isArray(value) &&
      Array.isArray(value.groups) ? value : null;
    const asClassifications = value => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string' && value.trim()) return [value];
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        if (Array.isArray(value.groups)) return [];
        return Object.keys(value).filter(key =>
          value[key] === true || value[key] === 1 || value[key] === '1');
      }
      return [];
    };

    if (material && typeof material === 'object' && !Array.isArray(material)) {
      const child = material;
      mat = x1NanPlanMaterialOf(child.material);
      mw = x1NanPlanWidthOf(child.width);
      ml = x1NanPlanLengthOf(child.length != null ? child.length : child.len);
      summary = asSummary(width) || asSummary(length) ||
        asSummary(summaryArg) || asSummary(classificationsArg);
      selectedClassifications =
        asClassifications(width).length ? asClassifications(width) :
        (asClassifications(length).length ? asClassifications(length) :
        (asClassifications(summaryArg).length ? asClassifications(summaryArg) :
        asClassifications(classificationsArg)));
      if (selectedClassifications.length === 0 &&
        typeof x1NanPlanChildClassifications === 'function') {
        selectedClassifications = x1NanPlanChildClassifications(child);
      }
      if (selectedClassifications.length === 0) {
        const childSelected =
          Array.isArray(child.classifications) ? child.classifications :
          (Array.isArray(child.selectedClasses) ? child.selectedClasses :
          (Array.isArray(child.classes) ? child.classes :
          (child.classification != null ? [child.classification] :
          (child.phanLoai != null ? [child.phanLoai] :
          (child.kind != null ? [child.kind] : [])))));
        selectedClassifications = asClassifications(childSelected);
      }
    } else {
      mat = x1NanPlanMaterialOf(material);
      mw = x1NanPlanWidthOf(width);
      ml = x1NanPlanLengthOf(length);
      summary = asSummary(length) || asSummary(summaryArg) ||
        asSummary(classificationsArg);
      selectedClassifications =
        asClassifications(length).length ? asClassifications(length) :
        (asClassifications(summaryArg).length ? asClassifications(summaryArg) :
        asClassifications(classificationsArg));
    }
    if (!mat || mw <= 0 || ml <= 0) return '0 kg';

    const selected = [];
    const seen = new Set();
    selectedClassifications.forEach(value => {
      const classification = x1NanPlanClassificationOf(value);
      if (classification && !seen.has(classification)) {
        seen.add(classification);
        selected.push(classification);
      }
    });

    const classOrder = selected.length
      ? selected
      : ['A', 'A1', 'Non bánh tẻ', 'B', 'Loại'];
    const materials = mat === 'Vầu / Nứa' ? ['Vầu', 'Nứa'] : [mat];
    const parts = [];
    materials.forEach(materialName => {
      const breakdown = x1NanStockBreakdownOf(materialName, mw, ml, summary);
      classOrder.forEach(classification => {
        const qty = x1NanPlanPositiveNumber(breakdown[classification]);
        if (qty > 0) {
          const rounded = Math.round((qty + Number.EPSILON) * 100) / 100;
          const qtyText = String(Number.isFinite(rounded) ? rounded : 0);
          parts.push(`${materialName} ${classification} ${qtyText} kg`);
        }
      });
    });
    return parts.length ? parts.join(' · ') : '0 kg';
  }
  function x1NanStockTooltipText(material, width, length, summaryArg, classificationsArg) {
    return x1NanStockBreakdownText(material, width, length, summaryArg, classificationsArg);
  }
  function x1NanPlanChildPeriodPlanQty(child, mode, year, period, monthWeeksArg) {
    const y = Math.round(Number(year) || 0);
    const byClassification = {};
    let total = 0;
    const plans = child && Array.isArray(child.plans) ? child.plans : [];
    const addPlan = (plan, week) => {
      if (!plan || Number(plan.year) !== y && mode !== 'month') return;
      const qty = x1NanPlanPositiveNumber(plan.weeks && plan.weeks[String(week)]);
      if (qty <= 0) return;
      const cls = x1NanPlanClassificationOf(
        plan.classification != null ? plan.classification :
        (plan.phanLoai != null ? plan.phanLoai : (plan.kind != null ? plan.kind : '')));
      const key = cls || '';
      byClassification[key] = (x1NanPlanPositiveNumber(byClassification[key]) || 0) + qty;
      total += qty;
    };
    if (mode === 'week') {
      const wm = /^(\d{4})-W(\d{1,2})$/.exec(String(period || ''));
      const week = wm ? Math.round(Number(wm[2]) || 0) : 0;
      plans.forEach(plan => addPlan(plan, week));
    } else if (mode === 'month') {
      const monthWeeks = Array.isArray(monthWeeksArg) ? monthWeeksArg : [];
      monthWeeks.forEach(w => {
        plans.forEach(plan => {
          if (plan && Number(plan.year) === Number(w.year)) addPlan(plan, w.week);
        });
      });
    } else {
      plans.forEach(plan => {
        if (!plan || Number(plan.year) !== y) return;
        const weekCount = x1NanWeeksInYear(y);
        for (let w = 1; w <= weekCount; w++) {
          const qty = x1NanPlanPositiveNumber(plan.weeks && plan.weeks[String(w)]);
          if (qty <= 0) continue;
          const cls = x1NanPlanClassificationOf(
            plan.classification != null ? plan.classification :
            (plan.phanLoai != null ? plan.phanLoai : (plan.kind != null ? plan.kind : '')));
          const key = cls || '';
          byClassification[key] = (x1NanPlanPositiveNumber(byClassification[key]) || 0) + qty;
          total += qty;
        }
      });
    }
    return { total, byClassification };
  }
  function x1NanAllocateStockForPlans(grouped, mode, year, period, monthWeeksArg, stockSummaryArg) {
    const stock = stockSummaryArg && Array.isArray(stockSummaryArg.groups)
      ? stockSummaryArg
      : x1WarehouseStockSummary();
    const weekMatch = /^(\d{4})-W(\d{1,2})$/i.exec(String(period || ''));
    const weekKey = mode === 'week' && weekMatch
      ? x1NanPlanPriorityWeekKey(Number(weekMatch[1]), weekMatch[0])
      : '';
    const pools = new Map();
    (stock.groups || []).forEach(group => {
      if (!group || group.unit !== 'kg') return;
      const qty = x1NanPlanPositiveNumber(group.qty);
      const width = x1NanPlanWidthOf(group.width);
      const len = x1NanPlanLengthOf(group.len);
      const cls = x1NanPlanClassificationOf(group.kind);
      if (qty <= 0 || width <= 0 || len <= 0 || !cls) return;
      const gm = typeof x1KhoMatGroupOf === 'function'
        ? x1KhoMatGroupOf(group.material)
        : x1NanPlanMaterialOf(group.material);
      if (!gm) return;
      const mat = gm === 'Vầu / Nứa' ? gm : gm;
      const key = `${mat}|${width}|${len}|${cls}`;
      pools.set(key, (pools.get(key) || 0) + qty);
    });
    const allocations = new Map();
    const groupPriority = group => {
      if (mode !== 'week') return 0;
      if (!weekKey) return 0;
      return (group.children || []).some(child => {
        const state = x1NanPlanChildWeekPriority(child, weekKey);
        return state.priority || state.indeterminate;
      }) ? 1 : 0;
    };
    const childPriority = child => {
      if (mode !== 'week') return 0;
      if (!weekKey) return 0;
      const state = x1NanPlanChildWeekPriority(child, weekKey);
      return state.priority || state.indeterminate ? 1 : 0;
    };
    const orderedGroups = (Array.isArray(grouped) ? grouped : [])
      .slice()
      .sort((a, b) =>
        groupPriority(b) - groupPriority(a) ||
        String(a.productName || '').localeCompare(String(b.productName || ''), 'vi'));
    const classOrder = ['A', 'A1', 'Non bánh tẻ', 'B', 'Loại'];
    const consume = (child, cls, planQty) => {
      let remaining = x1NanPlanPositiveNumber(planQty);
      if (remaining <= 0) return 0;
      const width = x1NanPlanWidthOf(child.width);
      const len = x1NanPlanLengthOf(child.length != null ? child.length : child.len);
      const mat = x1NanPlanMaterialOf(child.material);
      const sources = mat === 'Vầu / Nứa'
        ? ['Vầu / Nứa', 'Vầu', 'Nứa']
        : [mat];
      const classifications = cls
        ? [cls]
        : classOrder;
      let allocated = 0;
      classifications.forEach(classification => {
        if (remaining <= 0) return;
        sources.forEach(source => {
          if (remaining <= 0) return;
          const key = `${source}|${width}|${len}|${classification}`;
          const available = x1NanPlanPositiveNumber(pools.get(key));
          if (available <= 0) return;
          const take = Math.min(available, remaining);
          pools.set(key, available - take);
          remaining -= take;
          allocated += take;
        });
      });
      return allocated;
    };
    orderedGroups.forEach(group => {
      const orderedChildren = (group.children || []).slice().sort((a, b) =>
        childPriority(b) - childPriority(a) ||
        a.material.localeCompare(b.material, 'vi') ||
        a.width - b.width ||
        a.length - b.length);
      orderedChildren.forEach(child => {
        const periodPlan = x1NanPlanChildPeriodPlanQty(
          child, mode, year, period, monthWeeksArg);
        const allocatedByClassification = {};
        let allocatedStock = 0;
        const keys = [...classOrder,
          ...Object.keys(periodPlan.byClassification).filter(c => c && classOrder.indexOf(c) < 0)];
        keys.forEach(cls => {
          const qty = x1NanPlanPositiveNumber(periodPlan.byClassification[cls]);
          if (qty <= 0) return;
          const take = consume(child, cls, qty);
          allocatedByClassification[cls] = take;
          allocatedStock += take;
        });
        if (Object.prototype.hasOwnProperty.call(periodPlan.byClassification, '') &&
          x1NanPlanPositiveNumber(periodPlan.byClassification['']) > 0) {
          const take = consume(child, '', periodPlan.byClassification['']);
          allocatedByClassification[''] = take;
          allocatedStock += take;
        }
        const deficit = Math.max(0, periodPlan.total - allocatedStock);
        const width = x1NanPlanWidthOf(child.width);
        const len = x1NanPlanLengthOf(child.length != null ? child.length : child.len);
        const mat = x1NanPlanMaterialOf(child.material);
        const sources = mat === 'Vầu / Nứa'
          ? ['Vầu / Nứa', 'Vầu', 'Nứa']
          : [mat];
        let remainingStock = 0;
        sources.forEach(source => {
          classOrder.forEach(cls => {
            remainingStock += x1NanPlanPositiveNumber(pools.get(`${source}|${width}|${len}|${cls}`));
          });
        });
        allocations.set(child, {
          planQty: periodPlan.total,
          byClassification: allocatedByClassification,
          allocatedStock,
          deficit,
          remainingStock
        });
      });
    });
    return allocations;
  }

  function x1NanPlanChipValues(containerId, dataAttr) {
    const container = document.getElementById(containerId);
    let nodes = [];
    if (container && typeof container.querySelectorAll === 'function') {
      nodes = Array.from(container.querySelectorAll(`[${dataAttr}]`) || []);
    }
    if (!nodes.length && typeof document.querySelectorAll === 'function') {
      nodes = Array.from(document.querySelectorAll(`[${dataAttr}]`) || []);
    }
    return nodes.filter(node =>
      node.checked === true ||
      node.getAttribute && node.getAttribute('aria-pressed') === 'true' ||
      node.classList && node.classList.contains && node.classList.contains('is-active'))
      .map(node => node.getAttribute ? node.getAttribute(dataAttr) : '')
      .filter(Boolean);
  }
  function x1NanPlanSetChipGroup(containerId, dataAttr, values) {
    const container = document.getElementById(containerId);
    let nodes = [];
    if (container && typeof container.querySelectorAll === 'function') {
      nodes = Array.from(container.querySelectorAll(`[${dataAttr}]`) || []);
    }
    if (!nodes.length && typeof document.querySelectorAll === 'function') {
      nodes = Array.from(document.querySelectorAll(`[${dataAttr}]`) || []);
    }
    const selected = new Set((Array.isArray(values) ? values : [values]).map(v => String(v)));
    nodes.forEach(node => {
      const value = node.getAttribute ? node.getAttribute(dataAttr) : '';
      const active = selected.has(String(value));
      if (node.setAttribute) node.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (node.classList && typeof node.classList.toggle === 'function') {
        node.classList.toggle('is-active', active);
      }
      if ('checked' in node) node.checked = active;
    });
  }
  function x1NanPlanStartForm(planId) {
    if (!requireEditPermission()) return false;
    const plan = planId
      ? (state.x1NanPlans || []).find(r => r && r.id === planId)
      : null;
    x1NanPlanEditId = plan ? plan.id : null;
    x1NanPlanEditIds = [];
    const form = document.getElementById('x1-nan-plan-form');
    if (form) form.hidden = false;
    if (plan) {
      state.x1NanPlanYear = String(plan.year);
      const yearEl = document.getElementById('x1-nan-plan-year');
      if (yearEl) yearEl.value = String(plan.year);
      const productName = String(plan.productName != null ? plan.productName :
        (plan.tenSanPham != null ? plan.tenSanPham : '')).trim();
      const material = x1NanPlanMaterialOf(plan.material);
      const width = x1NanPlanWidthOf(plan.width);
      const length = x1NanPlanLengthOf(plan.length != null ? plan.length : plan.len);
      const sameBase = (state.x1NanPlans || []).filter(p =>
        p && Number(p.year) === Number(plan.year) &&
        String(p.productName != null ? p.productName :
          (p.tenSanPham != null ? p.tenSanPham : '')).trim() === productName &&
        x1NanPlanWidthOf(p.width) === width &&
        x1NanPlanLengthOf(p.length != null ? p.length : p.len) === length);
      const materialsInBase = new Set(sameBase.map(p => x1NanPlanMaterialOf(p.material)).filter(Boolean));
      const alternativeEdit = material === 'Vầu / Nứa' ||
        (materialsInBase.has('Vầu') && materialsInBase.has('Nứa'));
      x1NanPlanEditIds = sameBase.filter(p => {
        const pm = x1NanPlanMaterialOf(p.material);
        return alternativeEdit
          ? (pm === 'Vầu / Nứa' || pm === 'Vầu' || pm === 'Nứa')
          : pm === material;
      }).map(p => p.id).filter(Boolean);
    }
    const product = document.getElementById('x1-nan-plan-product');
    if (product) product.value = plan ? String(
      plan.productName != null ? plan.productName :
      (plan.tenSanPham != null ? plan.tenSanPham : '')) : '';
    let editMaterials = [];
    let editWidths = [];
    let editLengths = [];
    let editClasses = [];
    if (plan) {
      const editPlans = (state.x1NanPlans || []).filter(p =>
        p && x1NanPlanEditIds.includes(p.id));
      editMaterials = [...new Set(editPlans.flatMap(p => {
        const pm = x1NanPlanMaterialOf(p.material);
        return pm === 'Vầu / Nứa' ? ['Vầu', 'Nứa'] : [pm];
      }).filter(Boolean))];
      editWidths = [...new Set(editPlans.map(p => x1NanPlanWidthOf(p.width)).filter(v => v > 0))];
      editLengths = [...new Set(editPlans.map(p =>
        x1NanPlanLengthOf(p.length != null ? p.length : p.len)).filter(v => v > 0))];
      editClasses = [...new Set(editPlans.map(p => x1NanPlanClassificationOf(p.classification)).filter(Boolean))];
    }
    x1NanPlanSetChipGroup('x1-nan-plan-material-chips', 'data-x1-nan-plan-material',
      plan ? editMaterials : []);
    x1NanPlanSetChipGroup('x1-nan-plan-width-chips', 'data-x1-nan-plan-width',
      plan ? editWidths : []);
    x1NanPlanSetChipGroup('x1-nan-plan-length-chips', 'data-x1-nan-plan-length',
      plan ? editLengths : []);
    x1NanPlanSetChipGroup('x1-nan-plan-class-chips', 'data-x1-nan-plan-class',
      plan ? editClasses : []);
    if (product) product.focus();
    initLucide();
    return true;
  }
  function x1NanPlanCloseForm() {
    x1NanPlanEditId = null;
    x1NanPlanEditIds = [];
    const form = document.getElementById('x1-nan-plan-form');
    if (form) form.hidden = true;
    const product = document.getElementById('x1-nan-plan-product');
    if (product) product.value = '';
    x1NanPlanSetChipGroup('x1-nan-plan-material-chips', 'data-x1-nan-plan-material', []);
    x1NanPlanSetChipGroup('x1-nan-plan-width-chips', 'data-x1-nan-plan-width', []);
    x1NanPlanSetChipGroup('x1-nan-plan-length-chips', 'data-x1-nan-plan-length', []);
    x1NanPlanSetChipGroup('x1-nan-plan-class-chips', 'data-x1-nan-plan-class', []);
  }
  function x1NanPlanSaveForm() {
    if (!requireEditPermission()) return false;
    if (x1NanPlanSaving) return false;
    const year = x1NanPlanSelectedYear();
    if (year < 2000 || year > 2100) {
      showToast('Vui lòng chọn năm kế hoạch hợp lệ.', 'error');
      return false;
    }
    state.x1NanPlanYear = String(year);
    x1NanPlanEnsurePeriod(year);
    const productName = String(document.getElementById('x1-nan-plan-product')?.value || '').trim();
    if (!productName) { showToast('Vui lòng nhập tên sản phẩm.', 'error'); return false; }

    let materialValues = x1NanPlanChipValues(
      'x1-nan-plan-material-chips', 'data-x1-nan-plan-material');
    if (!materialValues.length) {
      const legacyMaterial = document.getElementById('x1-nan-plan-material')?.value;
      if (legacyMaterial) materialValues = [legacyMaterial];
    }
    const materials = [...new Set(materialValues.map(x1NanPlanMaterialOf).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'vi'));
    if (!materials.length) { showToast('Vui lòng chọn ít nhất một nguyên liệu Vầu hoặc Nứa.', 'error'); return false; }
    const selectedHasVau = materials.includes('Vầu') || materials.includes('Vầu / Nứa');
    const selectedHasNua = materials.includes('Nứa') || materials.includes('Vầu / Nứa');
    const savedMaterials = selectedHasVau && selectedHasNua
      ? ['Vầu / Nứa']
      : materials;

    let widthValues = x1NanPlanChipValues(
      'x1-nan-plan-width-chips', 'data-x1-nan-plan-width');
    if (!widthValues.length) {
      const legacyWidth = document.getElementById('x1-nan-plan-width')?.value;
      if (legacyWidth) widthValues = [legacyWidth];
    }
    let lengthValues = x1NanPlanChipValues(
      'x1-nan-plan-length-chips', 'data-x1-nan-plan-length');
    if (!lengthValues.length) {
      const legacyLength = document.getElementById('x1-nan-plan-length')?.value;
      if (legacyLength) lengthValues = [legacyLength];
    }
    let classValues = x1NanPlanChipValues(
      'x1-nan-plan-class-chips', 'data-x1-nan-plan-class');
    if (!classValues.length) {
      const legacyClass = document.getElementById('x1-nan-plan-classification')?.value ||
        document.getElementById('x1-nan-plan-class')?.value;
      if (legacyClass) classValues = [legacyClass];
    }
    const widths = [...new Set(widthValues.map(x1NanPlanWidthOf).filter(v => v > 0))]
      .sort((a, b) => a - b);
    const lengths = [...new Set(lengthValues.map(x1NanPlanLengthOf).filter(v => v > 0))]
      .sort((a, b) => a - b);
    const classifications = [...new Set(classValues.map(x1NanPlanClassificationOf).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'vi'));
    if (!widths.length) { showToast('Vui lòng chọn ít nhất một bản rộng.', 'error'); return false; }
    if (!lengths.length) { showToast('Vui lòng chọn ít nhất một chiều dài.', 'error'); return false; }
    if (!classifications.length) { showToast('Vui lòng chọn ít nhất một phân loại.', 'error'); return false; }
    if (widths.some(v => v > 999)) { showToast('Bản rộng không vượt quá 999 ly.', 'error'); return false; }
    if (lengths.some(v => v > 9999)) { showToast('Chiều dài không vượt quá 9999 mm.', 'error'); return false; }

    const editing = !!x1NanPlanEditId;
    const plans = (state.x1NanPlans || []).map(p =>
      p && typeof p === 'object' ? JSON.parse(JSON.stringify(p)) : p);
    const editingPlan = editing
      ? plans.find(p => p && p.id === x1NanPlanEditId)
      : null;
    const editingRows = editing
      ? plans.filter(p => p && x1NanPlanEditIds.includes(p.id))
      : [];
    const originalPlans = (state.x1NanPlans || []).map(p =>
      p && typeof p === 'object' ? JSON.parse(JSON.stringify(p)) : p);
    x1NanPlanSaving = true;
    const now = new Date().toISOString();
    if (editing && !editingPlan) {
      x1NanPlanSaving = false;
      showToast('Không tìm thấy dòng kế hoạch cần sửa.', 'error');
      return false;
    }
    const remaining = editing
      ? plans.filter(p => p && !x1NanPlanEditIds.includes(p.id))
      : plans.slice();
    const convertedIds = [];
    const created = [];
    const mergePlanWeeks = sourcePlans => {
      const combined = {};
      (Array.isArray(sourcePlans) ? sourcePlans : []).forEach(p => {
        if (!p || !p.weeks || typeof p.weeks !== 'object' || Array.isArray(p.weeks)) return;
        Object.keys(p.weeks).forEach(w => {
          const qty = x1NanPlanPositiveNumber(p.weeks[w]);
          if (qty <= 0) return;
          combined[w] = (x1NanPlanPositiveNumber(combined[w]) || 0) + qty;
        });
      });
      return combined;
    };
    const mergePlanPriorityWeeks = sourcePlans => {
      const combined = {};
      (Array.isArray(sourcePlans) ? sourcePlans : []).forEach(p => {
        if (!p || !p.priorityWeeks || typeof p.priorityWeeks !== 'object' ||
          Array.isArray(p.priorityWeeks)) return;
        Object.keys(p.priorityWeeks).forEach(key => {
          const normalized = x1NanPlanPriorityWeekKey(p.year, key);
          if (!normalized) return;
          const raw = p.priorityWeeks[key];
          if (raw === true || raw === 1 || raw === '1') combined[normalized] = true;
        });
      });
      return combined;
    };
    const removeMergedRows = (sourcePlans, reusedId) => {
      const seen = new Set();
      (Array.isArray(sourcePlans) ? sourcePlans : []).forEach(p => {
        if (!p) return;
        const id = String(p.id || '').trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        const index = remaining.findIndex(row => row && row.id === id);
        if (index >= 0) remaining.splice(index, 1);
        if (id !== reusedId) {
          trackDeleted('x1NanPlans', id);
          if (!convertedIds.includes(id)) convertedIds.push(id);
        }
      });
    };
    savedMaterials.forEach(material => {
      widths.forEach(width => {
        lengths.forEach(len => {
          classifications.forEach(classification => {
            const candidates = [...remaining, ...editingRows].filter(p => {
              if (!p || Number(p.year) !== year ||
                String(p.productName != null ? p.productName :
                  (p.tenSanPham != null ? p.tenSanPham : '')).trim() !== productName ||
                x1NanPlanWidthOf(p.width) !== width ||
                x1NanPlanLengthOf(p.length != null ? p.length : p.len) !== len ||
                x1NanPlanClassificationOf(p.classification != null ? p.classification :
                  (p.phanLoai != null ? p.phanLoai : p.kind)) !== classification) return false;
              const pm = x1NanPlanMaterialOf(p.material);
              return pm === 'Vầu / Nứa' || pm === 'Vầu' || pm === 'Nứa';
            });
            const seenCandidates = new Set();
            const uniqueCandidates = candidates.filter(p => {
              const key = String(p.id || '').trim() || `${p.material}|${p.width}|${p.length}|${p.classification}`;
              if (seenCandidates.has(key)) return false;
              seenCandidates.add(key);
              return true;
            });
            const remainingCandidates = uniqueCandidates.filter(p =>
              remaining.some(row => row && row.id === p.id));
            const editingCandidates = uniqueCandidates.filter(p =>
              editingRows.some(row => row && row.id === p.id));
            let sources = [];
            let preferred = null;
            if (material === 'Vầu / Nứa') {
              const remainingAltAndExact = remainingCandidates.filter(p => {
                const pm = x1NanPlanMaterialOf(p.material);
                return pm === 'Vầu / Nứa' || pm === 'Vầu' || pm === 'Nứa';
              });
              const editingAltAndExact = editing ? editingCandidates.filter(p => {
                const pm = x1NanPlanMaterialOf(p.material);
                return pm === 'Vầu / Nứa' || pm === 'Vầu' || pm === 'Nứa';
              }) : [];
              sources = [...remainingAltAndExact, ...editingAltAndExact];
              preferred = sources.find(p => x1NanPlanMaterialOf(p.material) === 'Vầu / Nứa') ||
                sources.find(p => x1NanPlanMaterialOf(p.material) === 'Vầu') ||
                sources.find(p => x1NanPlanMaterialOf(p.material) === 'Nứa') ||
                null;
            } else {
              const remainingExactSelected = remainingCandidates.filter(p =>
                x1NanPlanMaterialOf(p.material) === material);
              const remainingAlternative = remainingCandidates.filter(p =>
                x1NanPlanMaterialOf(p.material) === 'Vầu / Nứa');
              sources = [...remainingExactSelected, ...remainingAlternative];
              if (editing) {
                sources.push(...editingCandidates.filter(p =>
                  x1NanPlanMaterialOf(p.material) === 'Vầu / Nứa' ||
                  x1NanPlanMaterialOf(p.material) === 'Vầu' ||
                  x1NanPlanMaterialOf(p.material) === 'Nứa'));
              }
              const exactSource = sources.find(p =>
                x1NanPlanMaterialOf(p.material) === material);
              preferred = exactSource ||
                sources.find(p => x1NanPlanMaterialOf(p.material) === 'Vầu / Nứa') ||
                sources.find(p => x1NanPlanMaterialOf(p.material) === 'Vầu') ||
                sources.find(p => x1NanPlanMaterialOf(p.material) === 'Nứa') ||
                null;
              sources = [...new Set(sources)];
            }
            const sourceSeen = new Set();
            sources = sources.filter(p => {
              const key = String(p && p.id || '').trim() ||
                `${p.material}|${p.width}|${p.length}|${p.classification}`;
              if (sourceSeen.has(key)) return false;
              sourceSeen.add(key);
              return true;
            });
            const reusedId = preferred ? String(preferred.id || '').trim() : '';
            removeMergedRows(sources, reusedId);
            created.push({
              id: reusedId || x1NanPlanId(),
              year,
              romanNo: '',
              productName,
              material,
              width,
              len,
              length: len,
              classification,
              priority: false,
              priorityWeeks: mergePlanPriorityWeeks(sources),
              weeks: mergePlanWeeks(sources),
              createdAt: preferred && preferred.createdAt ? preferred.createdAt : now,
              updatedAt: now
            });
          });
        });
      });
    });
    if (!created.length) {
      x1NanPlanSaving = false;
      showToast(editing
        ? 'Không có tổ hợp mới để lưu — hãy chọn kích thước hoặc phân loại khác.'
        : 'Các tổ hợp đã chọn đã có dòng kế hoạch. Hãy sửa dòng hiện có.', 'error');
      return false;
    }
    state.x1NanPlans = [...remaining, ...created];
    if (!saveX1NanPlans()) {
      state.x1NanPlans = originalPlans;
      convertedIds.forEach(id => untrackDeleted('x1NanPlans', id));
      x1NanPlanSaving = false;
      return false;
    }
    x1NanPlanCloseForm();
    renderX1NanPlanCard();
    showToast(editing
      ? `Đã cập nhật ${created.length} dòng kế hoạch.`
      : `Đã thêm ${created.length} dòng kế hoạch.`, 'success');
    x1NanPlanSaving = false;
    return true;
  }
  function x1NanPlanSetYear() {
    const el = document.getElementById('x1-nan-plan-year');
    const year = el ? Math.round(Number(el.value) || 0) : x1NanPlanSelectedYear();
    if (year < 2000 || year > 2100) return false;
    state.x1NanPlanYear = String(year);
    const mode = x1NanPlanViewModeOf();
    if (mode === 'week') {
      const old = String(state.x1NanPlanPeriod || '');
      const oldMatch = /^(\d{4})-W(\d{1,2})$/.exec(old);
      const week = oldMatch ? Math.round(Number(oldMatch[2]) || 0) : 1;
      state.x1NanPlanPeriod = x1NanWeekKey(year, week >= 1 ? week : 1);
    } else if (mode === 'month') {
      const old = String(state.x1NanPlanPeriod || '');
      const oldMatch = /^(\d{4})-(\d{2})$/.exec(old);
      const month = oldMatch ? Math.round(Number(oldMatch[2]) || 0) : 1;
      state.x1NanPlanPeriod = `${year}-${String(month >= 1 && month <= 12 ? month : 1).padStart(2, '0')}`;
    } else {
      state.x1NanPlanPeriod = String(year);
    }
    renderX1NanPlanCard();
  }
  function x1NanPlanSetWeekValue(planId, week, rawValue) {
    if (x1NanPlanViewModeOf() !== 'week') return false;
    const plan = (state.x1NanPlans || []).find(p => p && p.id === planId);
    if (!plan) return false;
    if (!requireEditPermission()) return false;
    const w = Math.round(Number(week) || 0);
    if (w < 1 || w > x1NanWeeksInYear(plan.year)) return false;
    const text = String(rawValue == null ? '' : rawValue).trim();
    const oldWeeks = plan.weeks && typeof plan.weeks === 'object' && !Array.isArray(plan.weeks)
      ? JSON.parse(JSON.stringify(plan.weeks)) : {};
    const oldUpdatedAt = plan.updatedAt || '';
    plan.weeks = plan.weeks && typeof plan.weeks === 'object' && !Array.isArray(plan.weeks) ? plan.weeks : {};
    if (!text) delete plan.weeks[String(w)];
    else {
      const qty = Number(text);
      if (!Number.isFinite(qty) || qty < 0) {
        showToast('Kế hoạch tuần phải là số không âm (kg).', 'error');
        return false;
      }
      if (qty > 999999) {
        showToast('Kế hoạch tuần không vượt quá 999.999 kg.', 'error');
        return false;
      }
      if (qty > 0) plan.weeks[String(w)] = qty;
      else delete plan.weeks[String(w)];
    }
    plan.updatedAt = new Date().toISOString();
    if (!saveX1NanPlans()) {
      plan.weeks = oldWeeks;
      plan.updatedAt = oldUpdatedAt;
      return false;
    }
    return true;
  }
  function x1NanPlanSetChildWeekValue(planIds, week, rawValue) {
    if (x1NanPlanViewModeOf() !== 'week') return false;
    if (!requireEditPermission()) return false;
    const ids = [...new Set((Array.isArray(planIds) ? planIds : String(planIds || '').split(','))
      .map(id => String(id || '').trim())
      .filter(Boolean))];
    if (!ids.length) return false;
    const plans = (state.x1NanPlans || []).filter(p => p && ids.includes(p.id));
    if (!plans.length) return false;
    const w = Math.round(Number(week) || 0);
    if (plans.some(p => w < 1 || w > x1NanWeeksInYear(p.year))) return false;
    const text = String(rawValue == null ? '' : rawValue).trim();
    let qty = 0;
    if (text) {
      qty = Number(text);
      if (!Number.isFinite(qty) || qty < 0) {
        showToast('Kế hoạch tuần phải là số không âm (kg).', 'error');
        return false;
      }
      if (qty > 999999) {
        showToast('Kế hoạch tuần không vượt quá 999.999 kg.', 'error');
        return false;
      }
    }
    const original = plans.map(p => ({
      id: p.id,
      weeks: p.weeks && typeof p.weeks === 'object' && !Array.isArray(p.weeks)
        ? JSON.parse(JSON.stringify(p.weeks))
        : {},
      updatedAt: p.updatedAt || ''
    }));
    const oldWeights = plans.map(p =>
      x1NanPlanPositiveNumber(
        p.weeks && typeof p.weeks === 'object' && !Array.isArray(p.weeks)
          ? p.weeks[String(w)]
          : 0));
    const weightTotal = oldWeights.reduce((sum, value) => sum + value, 0);
    const roundPlanQty = value => {
      const rounded = Math.round((Number(value) + Number.EPSILON) * 1000000) / 1000000;
      return Number.isFinite(rounded) ? rounded : 0;
    };
    const now = new Date().toISOString();
    plans.forEach(p => {
      p.weeks = p.weeks && typeof p.weeks === 'object' && !Array.isArray(p.weeks) ? p.weeks : {};
      delete p.weeks[String(w)];
    });
    if (qty > 0) {
      let allocated = 0;
      plans.forEach((p, index) => {
        let amount = 0;
        if (index === plans.length - 1) {
          amount = roundPlanQty(qty - allocated);
        } else if (weightTotal > 0) {
          amount = roundPlanQty(qty * oldWeights[index] / weightTotal);
          allocated = roundPlanQty(allocated + amount);
        } else {
          amount = roundPlanQty(qty / plans.length);
          allocated = roundPlanQty(allocated + amount);
        }
        if (amount > 0) p.weeks[String(w)] = amount;
      });
    }
    plans.forEach(p => { p.updatedAt = now; });
    if (!saveX1NanPlans()) {
      plans.forEach(p => {
        const old = original.find(v => v.id === p.id);
        if (!old) return;
        p.weeks = old.weeks;
        p.updatedAt = old.updatedAt;
      });
      return false;
    }
    return true;
  }
  function x1NanPlanSetWeekPriority(planIds, weekKey, priority) {
    if (x1NanPlanViewModeOf() !== 'week') return false;
    if (!requireEditPermission()) return false;
    const ids = [...new Set((Array.isArray(planIds) ? planIds : String(planIds || '').split(','))
      .map(id => String(id || '').trim())
      .filter(Boolean))];
    if (!ids.length) return false;
    const plans = (state.x1NanPlans || []).filter(p => p && ids.includes(p.id));
    if (!plans.length) return false;
    const value = priority === true || priority === 1 || priority === '1';
    const original = plans.map(p => ({
      id: p.id,
      priorityWeeks: p.priorityWeeks && typeof p.priorityWeeks === 'object' &&
        !Array.isArray(p.priorityWeeks)
        ? JSON.parse(JSON.stringify(p.priorityWeeks))
        : {},
      updatedAt: p.updatedAt || ''
    }));
    const now = new Date().toISOString();
    let changed = 0;
    plans.forEach(p => {
      const key = x1NanPlanPriorityWeekKey(p.year, weekKey);
      if (!key) return;
      p.priorityWeeks = p.priorityWeeks && typeof p.priorityWeeks === 'object' &&
        !Array.isArray(p.priorityWeeks) ? p.priorityWeeks : {};
      if (value) p.priorityWeeks[key] = true;
      else delete p.priorityWeeks[key];
      p.updatedAt = now;
      changed++;
    });
    if (!changed) return false;
    if (!saveX1NanPlans()) {
      plans.forEach(p => {
        const old = original.find(v => v.id === p.id);
        if (!old) return;
        p.priorityWeeks = old.priorityWeeks;
        p.updatedAt = old.updatedAt;
      });
      return false;
    }
    renderX1NanPlanCard();
    return true;
  }
  function x1NanPlanSetChildWeekPriority(planIds, weekKey, priority) {
    return x1NanPlanSetWeekPriority(planIds, weekKey, priority);
  }
  function x1NanPlanDelete(planId) {
    if (!requireEditPermission()) return false;
    const plan = (state.x1NanPlans || []).find(p => p && p.id === planId);
    if (!plan) return false;
    const length = plan.length != null ? plan.length : plan.len;
    const productName = String(plan.productName != null ? plan.productName :
      (plan.tenSanPham != null ? plan.tenSanPham : '')).trim() || 'Chưa đặt tên';
    const material = x1NanPlanMaterialOf(plan.material);
    const width = x1NanPlanWidthOf(plan.width);
    const sameSizePlans = (state.x1NanPlans || []).filter(p =>
      p && Number(p.year) === Number(plan.year) &&
      String(p.productName != null ? p.productName :
        (p.tenSanPham != null ? p.tenSanPham : '')).trim() === productName &&
      x1NanPlanWidthOf(p.width) === width &&
      x1NanPlanLengthOf(p.length != null ? p.length : p.len) === length);
    const sameSizeMaterials = new Set(sameSizePlans.map(p => x1NanPlanMaterialOf(p.material)).filter(Boolean));
    const alternativeDelete = material === 'Vầu / Nứa' ||
      (sameSizeMaterials.has('Vầu') && sameSizeMaterials.has('Nứa'));
    const deleteIds = sameSizePlans.filter(p => {
      const pm = x1NanPlanMaterialOf(p.material);
      return alternativeDelete
        ? (pm === 'Vầu / Nứa' || pm === 'Vầu' || pm === 'Nứa')
        : pm === material;
    })
      .map(p => p.id)
      .filter(Boolean);
    const classifications = [...new Set(deleteIds.map(id => {
      const row = (state.x1NanPlans || []).find(p => p && p.id === id);
      return x1NanPlanClassificationOf(row && row.classification);
    }).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    const title = `${productName} · ${material} · ${width} ly × ${length} mm${classifications.length ? ` · ${classifications.join(' / ')}` : ''}`;
    if (!confirm(`Xóa quy cách kế hoạch ${title} năm ${plan.year}?`)) return false;
    const original = (state.x1NanPlans || []).map(p =>
      p && typeof p === 'object' ? JSON.parse(JSON.stringify(p)) : p);
    deleteIds.forEach(id => trackDeleted('x1NanPlans', id));
    state.x1NanPlans = (state.x1NanPlans || []).filter(p => p && !deleteIds.includes(p.id));
    if (!saveX1NanPlans()) {
      state.x1NanPlans = original;
      deleteIds.forEach(id => untrackDeleted('x1NanPlans', id));
      return false;
    }
    renderX1NanPlanCard();
    showToast('Đã xóa dòng kế hoạch xuất nan.', 'success');
    return true;
  }
  function x1NanPlanYearOptionsHtml(year) {
    const years = x1NanAvailableYears();
    if (!years.includes(year)) years.unshift(year);
    return [...new Set(years)].sort((a, b) => b - a)
      .map(y => `<option value="${y}"${y === year ? ' selected' : ''}>Năm ${y}</option>`).join('');
  }
  function x1NanPlanWeekArray(plan) {
    const weeks = [];
    const weekCount = x1NanWeeksInYear(plan && plan.year);
    for (let w = 1; w <= weekCount; w++) {
      weeks.push(x1NanPlanPositiveNumber(plan && plan.weeks && plan.weeks[String(w)]));
    }
    return weeks;
  }
  function x1NanPlanResponseClass(ratio) {
    if (ratio == null) return 'is-empty';
    if (ratio >= 100) return 'is-ok';
    if (ratio >= 80) return 'is-warn';
    return 'is-bad';
  }
  function renderX1NanPlanCard() {
    const mode = x1NanPlanViewModeOf();
    let year = 0;
    const periodState = String(state.x1NanPlanPeriod || '');
    if (mode === 'week') {
      const m = /^(\d{4})-W(\d{1,2})$/.exec(periodState);
      if (m && x1NanPlanPeriodValid('week', periodState)) year = Number(m[1]);
    } else if (mode === 'month') {
      const m = /^(\d{4})-(\d{2})$/.exec(periodState);
      if (m && x1NanPlanPeriodValid('month', periodState)) year = Number(m[1]);
    } else if (mode === 'year') {
      const y = Math.round(Number(periodState) || 0);
      if (y >= 2000 && y <= 2100) year = y;
    }
    if (!year) {
      const domYear = document.getElementById('x1-nan-plan-year');
      year = domYear ? Math.round(Number(domYear.value) || 0) : 0;
    }
    if (!year) year = Math.round(Number(state.x1NanPlanYear) || 0);
    if (year < 2000 || year > 2100) year = x1NanAvailableYears()[0] || new Date().getFullYear();
    const period = x1NanPlanEnsurePeriod(year);
    state.x1NanPlanYear = String(year);

    const yearEl = document.getElementById('x1-nan-plan-year');
    if (yearEl) {
      yearEl.innerHTML = x1NanPlanYearOptionsHtml(year);
      yearEl.value = String(year);
    }
    const periodLabel = document.getElementById('x1-nan-plan-period-label');
    if (periodLabel) {
      periodLabel.textContent = x1NanPlanPeriodLabel(period, mode);
      if (mode === 'month') {
        periodLabel.setAttribute('title', 'Tháng ISO: tổng các tuần có thứ Năm thuộc tháng đã chọn');
        periodLabel.setAttribute('aria-label', 'Tháng ISO: tổng các tuần có thứ Năm thuộc tháng đã chọn');
      } else {
        periodLabel.removeAttribute('title');
        periodLabel.removeAttribute('aria-label');
      }
    }
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-x1-nan-plan-view]').forEach(btn => {
        if (!btn) return;
        const active = btn.getAttribute && btn.getAttribute('data-x1-nan-plan-view') === mode;
        if (btn.classList && typeof btn.classList.toggle === 'function') btn.classList.toggle('is-active', active);
        if (btn.setAttribute) btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    const prev = document.getElementById('x1-nan-plan-prev');
    const next = document.getElementById('x1-nan-plan-next');
    if (prev) prev.disabled = mode === 'week'
      ? /^(\d{4})-W/.test(period) && Number(period.slice(0, 4)) === 2000 && Number(period.slice(6)) === 1
      : (mode === 'month' ? period === '2000-01' : period === '2000');
    if (next) next.disabled = mode === 'week'
      ? /^(\d{4})-W/.test(period) && Number(period.slice(0, 4)) === 2100 && Number(period.slice(6)) === x1NanWeeksInYear(2100)
      : (mode === 'month' ? period === '2100-12' : period === '2100');

    const actualMapCache = {};
    const getActualMap = y => {
      const ay = Math.round(Number(y) || 0);
      if (!actualMapCache[ay]) actualMapCache[ay] = x1NanActualMap(ay, state.xuong1LocThanhRecords || []);
      return actualMapCache[ay];
    };
    const stockSummary = x1WarehouseStockSummary();
    const sortPlans = plans => plans.sort((a, b) => {
      if (mode === 'week') {
        const aPriority = x1NanPlanWeekPriorityOf(a, period);
        const bPriority = x1NanPlanWeekPriorityOf(b, period);
        if (aPriority !== bPriority) return Number(bPriority) - Number(aPriority);
      }
      return String(a.productName != null ? a.productName : (a.tenSanPham != null ? a.tenSanPham : '')).localeCompare(
        String(b.productName != null ? b.productName : (b.tenSanPham != null ? b.tenSanPham : '')), 'vi') ||
        String(a.material || '').localeCompare(String(b.material || ''), 'vi') ||
        x1NanPlanWidthOf(a.width) - x1NanPlanWidthOf(b.width) ||
        x1NanPlanLengthOf(a.length != null ? a.length : a.len) -
        x1NanPlanLengthOf(b.length != null ? b.length : b.len) ||
        String(a.classification != null ? a.classification :
          (a.phanLoai != null ? a.phanLoai : '')).localeCompare(
          String(b.classification != null ? b.classification :
            (b.phanLoai != null ? b.phanLoai : '')), 'vi');
    });

    let weekNumber = 0;
    let monthWeeks = [];
    if (mode === 'week') {
      const wm = /^(\d{4})-W(\d{1,2})$/.exec(period);
      weekNumber = wm ? Math.round(Number(wm[2]) || 0) : 0;
    } else if (mode === 'month') {
      monthWeeks = x1NanMonthMondayWeeks(period);
    }

    let plans = [];
    if (mode === 'week' || mode === 'year') {
      plans = (state.x1NanPlans || []).filter(p =>
        p && Number(p.year) === year &&
        p.material && x1NanPlanWidthOf(p.width) > 0 &&
        x1NanPlanLengthOf(p.length != null ? p.length : p.len) > 0);
    } else {
      const yearSet = new Set(monthWeeks.map(w => w.year));
      plans = (state.x1NanPlans || []).filter(p =>
        p && yearSet.has(Number(p.year)) &&
        p.material && x1NanPlanWidthOf(p.width) > 0 &&
        x1NanPlanLengthOf(p.length != null ? p.length : p.len) > 0);
    }
    sortPlans(plans);

    const grouped = x1NanPlanGroupedRecords(plans, mode, period);
    const allocationMap = x1NanAllocateStockForPlans(
      grouped, mode, year, period, monthWeeks, stockSummary);
    let totalPlanPeriod = 0;
    let childCount = 0;

    grouped.forEach(group => {
      group.children.forEach(child => {
        childCount++;
        const periodPlanInfo = x1NanPlanChildPeriodPlanQty(
          child, mode, year, period, monthWeeks);
        const periodPlan = periodPlanInfo.total;
        totalPlanPeriod += periodPlan;
      });
    });

    const summary = document.getElementById('x1-nan-plan-summary');
    if (summary) {
      summary.textContent = childCount
        ? `${grouped.length} sản phẩm · ${childCount} quy cách · KH ${fmtKg(totalPlanPeriod)} kg`
        : 'Chưa có kế hoạch';
    }

    const head = document.getElementById('x1-nan-plan-head');
    if (head) {
      const periodName = mode === 'week'
        ? `Tuần ${weekNumber}`
        : (mode === 'month'
          ? `Tháng ${period.slice(5, 7)}/${period.slice(0, 4)}`
          : `Năm ${year}`);
      head.innerHTML = `<tr>
        <th>Sản phẩm / Quy cách / Phân loại</th>
        <th>Kế hoạch kỳ (kg)<br><small>${escapeHTML(periodName)}</small></th>
        <th>Đáp ứng</th>
        <th>Tồn hiện tại</th>
        <th>Khả năng</th>
        <th>Thao tác</th>
      </tr>`;
    }

    const body = document.getElementById('x1-nan-plan-body');
    if (!body) return;
    if (!plans.length || !grouped.length) {
      body.innerHTML = `<tr><td colspan="6" class="x1-nan-plan-empty">Chưa có dòng kế hoạch trong kỳ này. Bấm "Thêm sản phẩm" để lập kế hoạch theo sản phẩm, nguyên liệu, kích thước và phân loại.</td></tr>`;
      initLucide();
      return;
    }

    const rows = [];
    grouped.forEach(group => {
      const productMaterials = [...new Set(group.children.map(child => child.material))]
        .sort((a, b) => a.localeCompare(b, 'vi'))
        .join(' / ');
      rows.push(`<tr class="x1-nan-plan-product-header">
        <th colspan="6">
          <strong class="x1-nan-plan-product-name">${escapeHTML(group.productName)}</strong>
          <small>${escapeHTML(productMaterials ? `Nguyên liệu: ${productMaterials}` : '')}</small>
        </th>
      </tr>`);
      group.children.forEach(child => {
        const classifications = x1NanPlanChildClassifications(child);
        const planIds = [...new Set(child.plans.map(p => p && p.id).filter(Boolean))];
        const planWeeks = mode === 'month'
          ? []
          : x1NanPlanChildPlanWeeks(child, year);
        const periodPlanInfo = x1NanPlanChildPeriodPlanQty(
          child, mode, year, period, monthWeeks);
        let periodPlan = periodPlanInfo.total;
        let actualWeeks = [];

        if (mode === 'week') {
          actualWeeks = x1NanPlanChildActualWeeks(child, year, getActualMap(year));
        } else if (mode === 'month') {
          actualWeeks = [];
        } else {
          actualWeeks = x1NanPlanChildActualWeeks(child, year, getActualMap(year));
        }

        const allocation = allocationMap.get(child) || {
          allocatedStock: 0,
          deficit: periodPlan,
          remainingStock: 0
        };
        const allocatedStock = x1NanPlanPositiveNumber(allocation.allocatedStock);
        const ratio = x1NanResponseRatio(periodPlan, allocatedStock);
        const ratioText = ratio == null ? '—' : `${Math.round(ratio)}%`;
        let level = 0;
        if (mode === 'week' || mode === 'year') {
          level = x1NanContinuousMaxLevel(planWeeks, actualWeeks, year);
        }
        const levelHtml = level > 0
          ? `<span class="x1-nan-plan-level level-${level}">${level} tuần</span>`
          : `<span class="x1-nan-plan-level level-0">—</span>`;
        const stockBreakdown = x1NanStockBreakdownOf(
          child, stockSummary);
        const stockQty = x1NanPlanPositiveNumber(stockBreakdown.total);
        const stockText = x1NanStockBreakdownText(child, stockSummary, classifications);
        let coverageText = '';
        let deficit = Math.max(0, periodPlan - allocatedStock);
        if (periodPlan <= 0) {
          coverageText = 'Chưa có kế hoạch';
        } else if (deficit <= 0) {
          coverageText = 'Đủ tồn kỳ';
        } else {
          coverageText = `Thiếu ${fmtKg(deficit)} kg`;
        }
        const remainingStock = x1NanPlanPositiveNumber(allocation.remainingStock);
        if (remainingStock > 0) coverageText += ` · Còn ${fmtKg(remainingStock)} kg`;
        const sizeLabel = `${child.material} · ${fmtKg(child.width)} ly × ${fmtKg(child.length)} mm`;
        const classLabel = classifications.length ? classifications.join(' / ') : 'Chưa phân loại';
        const identityTitle = `${group.productName} · ${sizeLabel} · ${classLabel}`;
        const responseLabel = `${identityTitle} · Kế hoạch ${fmtKg(periodPlan)} kg · Tồn phân bổ ${fmtKg(allocatedStock)} kg · Đáp ứng ${ratioText}`;
        const firstId = planIds[0] || '';

        let planInputHtml = `<td class="x1-nan-plan-period-plan">${fmtKg(periodPlan)} kg</td>`;
        if (mode === 'week') {
          const planLabel = `${identityTitle} · Tuần ${weekNumber}: Kế hoạch ${fmtKg(periodPlan)} kg`;
          const weekPriorityState = x1NanPlanChildWeekPriority(child, period);
          planInputHtml = `<td class="x1-nan-plan-week" data-week="${weekNumber}">
            <div class="x1-nan-plan-week-controls">
              <div class="x1-nan-plan-kg-input">
                <input type="number" min="0" max="999999" step="0.1"
                  data-x1-nan-plan-week="${weekNumber}"
                  data-x1-nan-plan-id="${escapeHTML(firstId)}"
                  data-x1-nan-plan-ids="${escapeHTML(planIds.join(','))}"
                  value="${periodPlan > 0 ? periodPlan : ''}" placeholder="0"
                  aria-label="${escapeHTML(`${planLabel} (kg)`)}" title="${escapeHTML(`${planLabel} (kg)`)}">
                <span class="x1-nan-plan-input-unit" aria-hidden="true">kg</span>
              </div>
              <label class="x1-nan-plan-week-priority" title="${escapeHTML(`Ưu tiên trừ tồn tuần ${weekNumber}/${year} cho ${identityTitle}`)}">
                <input type="checkbox"
                  data-x1-nan-plan-week-priority="${escapeHTML(period)}"
                  data-x1-nan-plan-ids="${escapeHTML(planIds.join(','))}"
                  data-x1-nan-plan-week-indeterminate="${weekPriorityState.indeterminate ? 'true' : 'false'}"
                  ${weekPriorityState.priority ? 'checked' : ''}
                  aria-checked="${weekPriorityState.indeterminate ? 'mixed' : (weekPriorityState.priority ? 'true' : 'false')}"
                  aria-label="${escapeHTML(`Ưu tiên trừ tồn tuần ${weekNumber}/${year} cho ${identityTitle}`)}">
                <span>Ưu tiên</span>
              </label>
            </div>
          </td>`;
        }

        rows.push(`<tr>
          <td class="x1-nan-plan-identity" title="${escapeHTML(identityTitle)}">
            <div class="x1-nan-plan-identity-main">
              <strong>${escapeHTML(sizeLabel)}</strong>
            </div>
            <small>${escapeHTML(`Phân loại: ${classLabel}`)}</small>
          </td>
          ${planInputHtml}
          <td class="x1-nan-plan-response ${x1NanPlanResponseClass(ratio)}" aria-label="${escapeHTML(responseLabel)}" title="${escapeHTML(responseLabel)}">${ratioText}</td>
          <td class="x1-nan-plan-stock" title="${escapeHTML(stockText)}">
            <span class="x1-nan-plan-stock-breakdown">${escapeHTML(stockText)}</span>
          </td>
          <td class="x1-nan-plan-capacity" title="${escapeHTML(`${coverageText} · mức liên tục ${level > 0 ? level + ' tuần' : '—'}`)}">
            ${levelHtml}
            <div class="x1-nan-plan-capacity-note">${escapeHTML(coverageText)}</div>
          </td>
          <td class="x1-nan-plan-actions">
            <button type="button" class="btn btn-icon btn-outline" title="Sửa quy cách" data-x1-nan-plan-edit="${escapeHTML(firstId)}" data-perm="x1"><i data-lucide="pencil"></i></button>
            <button type="button" class="btn btn-icon btn-danger" title="Xóa quy cách" data-x1-nan-plan-delete="${escapeHTML(firstId)}" data-perm="x1"><i data-lucide="trash-2"></i></button>
          </td>
        </tr>`);
      });
    });
    body.innerHTML = rows.join('');
    if (typeof body.querySelectorAll === 'function') {
      body.querySelectorAll('[data-x1-nan-plan-week-priority]').forEach(input => {
        if (!input) return;
        const mixed = input.getAttribute &&
          input.getAttribute('data-x1-nan-plan-week-indeterminate') === 'true';
        if ('indeterminate' in input) input.indeterminate = mixed;
        if (mixed && 'checked' in input) input.checked = false;
      });
    }
    initLucide();
  }

  // ─── THẺ LỌC THANH / BÓ XÔ: 2 hình thức + ma trận theo lô nguồn ──
  const X1_LT_LENGTH_DEFAULTS = X1_BO_LENGTH_DEFAULTS;

export {
  X1_BO_LENGTH_DEFAULTS,
  x1BoLengthAll,
  loadX1BoLengthOptions,
  saveX1BoLengthOptions,
  x1BoLengthsOfRec,
  x1BoLengthsOfBoId,
  x1BoLengthsOfPhoiSay,
  x1BoWidthsOfPhoiSay,
  x1BoLengthsBtnLabel,
  renderX1BoLengthsPicker,
  x1BoLengthToggle,
  x1BoLengthAdd,
  x1BoLengthsResetDefault,
  x1BoLengthsLoadFromRec,
  x1BoLengthsTogglePicker,
  x1BoWidthValue,
  loadX1BoWidthOptions,
  x1BoWidthsOfRec,
  x1BoNavigateStage,
  x1LocThanhNavigateStage,
  x1NavigateStage,
  x1NanNormalizeRomanNo,
  x1NanPlanClassificationOf,
  x1NanNormalizePlanRecord,
  x1NanPlanWeekPriorityOf,
  x1NanIsoWeekParts,
  x1NanWeeksInYear,
  x1NanWeekKey,
  x1NanIsoWeekMonday,
  x1NanIsoWeekSunday,
  x1NanIsoWeekRangeLabel,
  x1NanMonthKeyValid,
  x1NanMonthShift,
  x1NanMonthRangeLabel,
  x1NanMonthMondayWeeks,
  x1NanPlanViewModeOf,
  x1NanPlanPeriodValid,
  x1NanPlanPeriodLabel,
  x1NanPlanEnsurePeriod,
  x1NanPlanSetPeriod,
  x1NanPlanSetViewMode,
  x1NanPlanShiftPeriod,
  loadX1NanPlans,
  x1NanActualKey,
  x1NanActualMap,
  x1NanActualQtyOf,
  x1NanResponseRatio,
  x1NanContinuousLevel,
  x1NanContinuousStreakAt,
  x1NanContinuousLevelAt,
  x1NanContinuousMaxLevel,
  x1NanStockQtyOf,
  x1NanCapacitySummaryOf,
  x1NanPlanGroupedRecords,
  x1NanPlanChildWeekPriority,
  x1NanPlanChildClassifications,
  x1NanPlanChildPlanWeeks,
  x1NanPlanChildActualWeeks,
  x1NanStockQtyForClassifications,
  x1NanStockBreakdownOf,
  x1NanStockBreakdownText,
  x1NanStockTooltipText,
  x1NanPlanChildPeriodPlanQty,
  x1NanAllocateStockForPlans,
  x1NanPlanChipValues,
  x1NanPlanSetChipGroup,
  x1NanPlanStartForm,
  x1NanPlanCloseForm,
  x1NanPlanSaveForm,
  x1NanPlanSetYear,
  x1NanPlanSetWeekValue,
  x1NanPlanSetChildWeekValue,
  x1NanPlanSetWeekPriority,
  x1NanPlanSetChildWeekPriority,
  x1NanPlanDelete,
  x1NanPlanWeekArray,
  renderX1NanPlanCard,
  X1_LT_LENGTH_DEFAULTS,
};