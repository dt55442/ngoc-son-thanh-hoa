// js/xuong2/xuong1.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, initLucide, requireEditPermission } from '../cloud.js';
import { logDataChange } from '../history.js';
import { hrAssignmentsOf, hrSplitHoursHCDate } from '../hr.js';
import { materialWeekLabel } from '../materials.js';
import { STORAGE_KEY_XUONG1_CAT_ONG, STORAGE_KEY_XUONG1_SAY_SINH, STORAGE_KEY_XUONG1_BOC, STORAGE_KEY_XUONG1_LOC_ONG, STORAGE_KEY_XUONG1_CAT_MAT, STORAGE_KEY_XUONG1_BO, STORAGE_KEY_XUONG1_PHOI_SAY, STORAGE_KEY_XUONG1_LOC_THANH, STORAGE_KEY_X1_RATES, STORAGE_KEY_X1_KHO_EXPORTS, state } from '../state.js';
import { trackDeleted } from '../tombstone.js';
import { calculateStageDays, escapeHTML, formatDateDDMMYY, showToast, shiftBreakdownHtml, shiftGroupRows, stageEffHours, stageIncidentInputHtml, stageIncidentOf } from '../utils.js';
import { materialInputWeightOf } from '../x2-pool.js';
import { storageModule, materialCodeOf, fmtKg, fmtRatio, setX2SelectOptions, x1ResetKeepingSelect, supplierCodeOf, normPosName, posTimeStr, shiftMetaOf } from './core.js';
import { fmtGio } from './than-hoa-say.js';
import { updateXuong2CardCounts, x2OpenCard } from './launcher.js';
import { x1BoWidthValue, renderX1NanPlanCard } from './xuong1-chain.js';
import { parseArithmeticExpression, parseX1MatrixValue, renderX1KhoCard } from './xuong1-loc-thanh.js';
import { x1TraceLotCodeOf, x1LocThanhLotDoneOf, renderX1ChainCard } from './xuong1-loc-thanh-form.js';

  function x1IsCayLot(r) {
    return normPosName(r && r.type).includes('cay');
  }
  function x1MaterialInputs() {
    return [...(state.materialRecords || [])]
      .filter(r => String(r.location || '') === 'xuong-1' && x1IsCayLot(r))
      .sort((a, b) => {
        if ((b.date || '') !== (a.date || '')) return String(b.date || '').localeCompare(String(a.date || ''));
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
  }

  // ─── NGƯỜI LÀM + GIỜ LÀM CỦA XƯỞNG 1 (bộ phận "Xưởng 1") ─────
  // Khớp tên vị trí vẫn MỀM (bỏ dấu).
  function hrX1AssignmentsAt(dateVal, matchPos) {
    const deptNorm = s => normPosName(s).replace(/[^a-z0-9]/g, '');
    const isX1Department = s => {
      const raw = String(s || '').trim();
      const compact = deptNorm(raw);
      if (compact === 'xuong1' || compact.includes('xuong1')) return true;
      // Chấp nhận dữ liệu cũ đã bị mojibake nhưng vẫn giữ số xưởng cuối chuỗi.
      const endsWithWorkshopNumber = /^\D*1(?:\s*)$/.test(raw);
      if (endsWithWorkshopNumber) return true;
      return /\b(?:xưởng|xuong)\s*1\b/i.test(raw);
    };
    const positions = new Map((state.hrPositions || []).filter(p => p && p.id).map(p => [p.id, p.name || '']));
    const employees = new Map((state.hrEmployees || []).filter(e => e && e.id).map(e => [e.id, e.name || '']));
    const out = [];
    hrAssignmentsOf(dateVal).forEach(a => {
      if (!a || String(a.date || '') !== String(dateVal || '') || !isX1Department(a.department)) return;
      const positionName = positions.get(a.positionId) || '';
      const row = {
        ...a,
        name: employees.get(a.employeeId) || '',
        positionName
      };
      if (!matchPos || matchPos(row.positionName)) out.push(row);
    });
    return out;
  }
  // Giờ tách HC/TC theo cửa sổ ca của bộ phận Xưởng 1 (trả GIỜ, không phải phút)
  function sumPosHoursSplitX1(list, dateVal) {
    let hc = 0, tc = 0;
    const seen = new Set();
    (list || []).forEach(a => {
      if (!a || !a.start) return;
      const shiftIdx = Number(a.shiftIdx || 0);
      const key = [String(a.employeeId ?? ''), String(a.start || ''),
        String(a.end || ''), String(shiftIdx)].join('|');
      if (seen.has(key)) return;
      seen.add(key);
      const r = hrSplitHoursHCDate('Xưởng 1', dateVal, a.start, a.end, shiftIdx);
      hc += r.hc || 0;
      tc += r.tc || 0;
    });
    return { hc: hc / 60, tc: tc / 60 };
  }
  // Nhóm bố trí Xưởng 1 theo CA (cho khối "Theo ca" của 8 thẻ ngày Xưởng 1)
  function shiftGroupsForX1(dateVal, matchPos) {
    const rows = hrX1AssignmentsAt(dateVal, matchPos).filter(a => a.start).map(a => {
      const r = hrSplitHoursHCDate('Xưởng 1', dateVal, a.start, a.end, a.shiftIdx || 0);
      return { shiftIdx: a.shiftIdx || 0, name: a.name, hc: (r.hc || 0) / 60, tc: (r.tc || 0) / 60 };
    });
    return shiftGroupRows(rows);
  }
  // Khớp tên vị trí Xưởng 1 (bỏ dấu, không phân biệt hoa/thường)
  function isX1CatOngPos(name)  { return normPosName(name).includes('cat ong'); }
  function isX1SaySinhPos(name) { return normPosName(name).includes('say sinh'); }
  // "Bốc" của Xưởng 1 — loại trừ "bốc luồng" (đó là vị trí của Xưởng 2)
  function isX1BocPos(name) { const s = normPosName(name); return s.includes('boc') && !s.includes('boc luong'); }

  const x1CatOngAssignmentsOf  = d => hrX1AssignmentsAt(d, isX1CatOngPos);
  const x1SaySinhAssignmentsOf = d => hrX1AssignmentsAt(d, isX1SaySinhPos);
  const x1BocAssignmentsOf     = d => hrX1AssignmentsAt(d, isX1BocPos);

  // SNAPSHOT người + giờ lúc lưu (phòng khi Bảng bố trí bị xóa về sau)
  function x1Snapshot(dateVal, list) {
    const split = sumPosHoursSplitX1(list, dateVal);
    return {
      names: list.map(a => a.name).filter(Boolean).join(', '),
      timeStr: list.map(posTimeStr).filter(s => s).join(', '),
      hours: split.hc + split.tc,
      hc: split.hc,
      tc: split.tc
    };
  }
  // Hiển thị người làm của 1 lượt: ƯU TIÊN bố trí SỐNG, mất thì dùng snapshot
  function x1WorkerRows(r, liveList) {
    const live = (liveList || []).map(a => ({ name: a.name, time: posTimeStr(a) }));
    if (live.length) return live;
    return String(r.worker || '').split(',').map(s => s.trim()).filter(Boolean)
      .map((name, i) => ({ name, time: String(r.workTime || '').split(',').map(s => s.trim())[i] || '' }));
  }
  // ─── ĐỊNH MỨC CÔNG SUẤT XƯỞNG 1 THEO THÁNG ───────────────────
  // state.x1Rates = { <8 khối>: { 'YYYY-MM': kg/h } }
  // (1 dict cho cả 8 công đoạn — theo mẫu x2SayRates s1/s2, x2BulligRates gc/ct)
  const X1_RATE_KINDS = [
    { id: 'catOng',    label: 'Cắt Ống',        cardId: 'x1-cat-ong-card' },
    { id: 'saySinh',   label: 'Sấy Sinh',        cardId: 'x1-say-sinh-card' },
    { id: 'boc',       label: 'Bốc',             cardId: 'x1-boc-card' },
    { id: 'locOng',    label: 'Lọc Ống',         cardId: 'x1-loc-ong-card' },
    { id: 'catMat',    label: 'Cắt Mắt',         cardId: 'x1-cat-mat-card' },
    { id: 'bo',        label: 'Bổ',              cardId: 'x1-bo-card' },
    { id: 'phoiSay',   label: 'Phơi Sấy',        cardId: 'x1-phoi-say-card' },
    { id: 'locThanh',  label: 'Lọc Thanh/Bó Xô', cardId: 'x1-loc-thanh-card' }
  ];
  function defaultX1Rates() {
    const o = {};
    X1_RATE_KINDS.forEach(k => { o[k.id] = {}; });
    o.saySinhNew = {};
    o.saySinhRepeat = {};
    return o;
  }
  // Chuẩn hoá bản đọc về (thiếu khối → thêm, không bỏ dữ liệu cũ)
  function normalizeX1Rates(o) {
    const out = defaultX1Rates();
    if (o && typeof o === 'object') {
      X1_RATE_KINDS.forEach(k => { if (o[k.id] && typeof o[k.id] === 'object') out[k.id] = { ...o[k.id] }; });
      out.saySinhNew = (o.saySinhNew && typeof o.saySinhNew === 'object') ? { ...o.saySinhNew } : {};
      out.saySinhRepeat = (o.saySinhRepeat && typeof o.saySinhRepeat === 'object') ? { ...o.saySinhRepeat } : {};
    }
    return out;
  }
  function x1RateOf(dateVal, kind) {
    const m = String(dateVal || '').slice(0, 7);
    if (!m) return 0;
    let key = kind;
    if (kind === 'saySinhNew' || kind === 'saySinhRepeat') key = kind;
    let v = Number((((state.x1Rates || {})[key]) || {})[m]);
    if (!(v > 0) && kind === 'saySinhNew') v = Number((((state.x1Rates || {}).saySinh) || {})[m]);
    if (!(v > 0) && kind === 'saySinhRepeat') v = Number((((state.x1Rates || {}).saySinh) || {})[m]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  function loadX1Rates() {
    const raw = localStorage.getItem(STORAGE_KEY_X1_RATES);
    if (raw) {
      try { state.x1Rates = normalizeX1Rates(JSON.parse(raw)); }
      catch (e) { state.x1Rates = defaultX1Rates(); }
    } else state.x1Rates = defaultX1Rates();
  }
  function saveX1Rates() {
    try { localStorage.setItem(STORAGE_KEY_X1_RATES, JSON.stringify(state.x1Rates || defaultX1Rates())); }
    catch (e) { showToast('Không lưu được định mức Xưởng 1 (bộ nhớ đầy?).', 'error'); return; }
    logDataChange(['x1Rates']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }
  // ─── THẺ NGÀY DÙNG CHUNG CHO 3 THẺ XƯỞNG 1 ──────────────────
  // cfg = { boxId, countId, records, disp, qtyOf, incKey, rateKind,
  //         headName, thead, rowHtml(r, d), emptyIcon, emptyText }
  // Đầu thẻ = Ngày · Người · Giờ HC/TC · Công suất · Hiệu suất · ô Sự cố
  // (đúng khuôn thẻ ngày của Xưởng 2).
  function x1RenderDayCards(cfg) {
    const box = document.getElementById(cfg.boxId);
    if (!box) return;
    const recs = [...(cfg.records || [])].sort((a, b) => {
      if (String(b.date || '') !== String(a.date || '')) return String(b.date || '').localeCompare(String(a.date || ''));
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    const countEl = document.getElementById(cfg.countId);
    if (countEl) countEl.textContent = recs.length ? `${recs.length} lượt` : '';
    if (!recs.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="${escapeHTML(cfg.emptyIcon || 'inbox')}"></i>
          <div>${cfg.emptyText}</div>
        </div>`;
      initLucide();
      return;
    }
    const groups = new Map();
    recs.forEach(r => {
      const k = String(r.date || '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    let html = '';
    for (const [date, list] of groups) {
      const d0 = cfg.disp(list[0]);
      const totalQty = list.reduce((s, r) => s + (Number(cfg.qtyOf(r)) || 0), 0);
      const hours = Number(d0.workHours) || 0;
      const incH = stageIncidentOf(cfg.incKey, date);
      const hoursEff = stageEffHours(cfg.incKey, date, hours);
      const cap = hoursEff > 0 ? totalQty / hoursEff : null;         // kg/h
      const rate = x1RateOf(date, cfg.rateKind);                     // định mức tháng
      const eff = (cap != null && rate) ? (cap / rate) * 100 : null; // %
      const effTxt = eff == null
        ? '<em style="color:var(--text-muted);">—</em>'
        : `<strong style="color:${eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309'};">${fmtRatio(eff)}%</strong>`;
      const effTip = eff == null
        ? 'Chưa đủ dữ liệu (thiếu giờ làm, hoặc chưa đặt Định mức công suất cho tháng này)'
        : `Hiệu suất = Công suất thực tế (${fmtKg(cap)} kg/h = ${fmtKg(totalQty)} kg ÷ ${fmtRatio(hoursEff)} giờ${incH > 0 ? ` [đã trừ ${fmtGio(incH)}h sự cố]` : ''}) ÷ Định mức tháng ${Number(String(date).slice(5))} (${fmtKg(rate)} kg/h)`;
      const hcTxt = d0.workHoursHC != null ? fmtRatio(d0.workHoursHC) : '—';
      const tcTxt = d0.workHoursTC != null ? fmtRatio(d0.workHoursTC) : '—';
      const rows0 = (d0.workerRows || []).filter(x => x.name);
      const main = rows0.length
        ? `${escapeHTML(rows0[0].name)}${rows0[0].time ? ` (${escapeHTML(rows0[0].time)})` : ''}` : '';
      const more = rows0.length > 1
        ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(rows0.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${rows0.length - 1} người khác</em>` : '';
      const rowsHtml = list.map(r => cfg.rowHtml(r, cfg.disp(r))).join('');
      const mobileRowsHtml = typeof cfg.mobileRowHtml === 'function'
        ? `<div class="x1-lt-mobile-history">${list.map(r => cfg.mobileRowHtml(r, cfg.disp(r))).join('')}</div>`
        : '';
      html += `
        <div class="x2-day-card">
          <div class="x2-day-head">
            <span class="x2-day-date"><i data-lucide="calendar-days"></i> ${formatDateDDMMYY(date)}</span>
            <span class="x2-day-cutters" title="${escapeHTML(cfg.headName)} tự động từ Bảng bố trí Nhân Sự (bộ phận Xưởng 1)"><i data-lucide="users"></i> ${main || `<em style="color:var(--text-muted);">chưa bố trí ${escapeHTML(cfg.headName.toLowerCase())}</em>`}${more}</span>
            <span class="x2-day-hours" title="Tổng giờ làm vị trí này trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / tăng ca (TC)">Giờ làm: <span class="x2-hours-hc">${hcTxt}h HC</span><span class="x2-hours-tc">${tcTxt}h TC</span></span>
            <span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất thực tế = Tổng KL (${fmtKg(totalQty)} kg) ÷ giờ hiệu dụng (${fmtRatio(hoursEff)} h${incH > 0 ? ` — đã TRỪ ${fmtGio(incH)}h sự cố cho phép` : ''})">Công suất thực tế: <strong>${cap != null ? `${fmtKg(cap)} kg/h` : '—'}</strong></span>
            <span class="x2-day-eff" data-flag-show="see.perf.eff" title="${escapeHTML(effTip)}">Hiệu suất: <strong>${effTxt}</strong></span>
            ${stageIncidentInputHtml(cfg.incKey, date)}
          </div>
          ${shiftBreakdownHtml({
            date, incHours: incH, shiftMeta: shiftMetaOf('Xưởng 1'),
            sections: [{
              label: cfg.headName,
              groups: cfg.shiftMatchPos ? shiftGroupsForX1(date, cfg.shiftMatchPos) : [],
              qty: totalQty, unit: 'kg/h', rate, incHours: incH
            }]
          })}
          <table class="data-table x2-day-table">
            <thead><tr>${cfg.thead}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${mobileRowsHtml}
        </div>`;
    }
    box.innerHTML = html;
    initLucide();
  }
  // ═════════════════════════════════════════════════════════════
  // THẺ 1 — CẮT ỐNG (x1-cat-ong-card) · nguồn = lô NL Xưởng 1
  // ═════════════════════════════════════════════════════════════
  // 13/10/2026 — CẮT NHIỀU LẦN + 4 KHỐI LƯỢNG + CHỐT HAO HỤT:
  // • 1 lô đầu vào có thể cắt NHIỀU lần (mỗi lần 1 lượt lưu).
  //   4 ô KL: Ống Đạt · Loại · MẮT · NGỌN (mỗi ô tối đa 5 chữ số).
  // • Tồn lô = KL đầu vào − Σ 4 KL của MỌI lượt cắt (cộng dồn;
  //   khi tính cho lượt ĐANG SỬA thì loại trừ phần của nó).
  //   Tồn > 0 → lô vẫn hiện ở ô chọn để cắt tiếp.
  // • TICK "ĐÃ CẮT XONG" = XÁC NHẬN chốt: hao hụt = KL đầu vào − Σ 4 KL
  //   được chốt và lô bị KHÓA khỏi ô chọn (vẫn sửa/xóa từ bảng).
  //   Cờ `lotDone` (+ `doneAt`) nằm TRÊN TỪNG LƯỢT của lô → xóa 1 lượt
  //   vẫn giữ cờ trên các lượt khác; xóa hết lượt → lô về "chưa cắt".
  //   Sửa số liệu → hao hụt TÍNH LẠI ngay (sống, không lưu cứng).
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
  // (nguồn lô = x1IsCayLot/x1MaterialInputs — khai báo phía trên, CHỈ lô chữ "CÂY")
  // ─── CẮT NHIỀU LẦN: TỒN LÔ CỘNG DỒN + CỜ "ĐÃ CẮT XONG" ──────
  // (13/10/2026) — 4 KL của MỌI lượt cắt cùng lô được CỘNG DỒN;
  // cờ chốt sống TRÊN record (`lotDone`) nên đi theo storage/mây/history
  // sẵn có, không cần khóa state mới.
  // Tổng 4 KL đã cắt của 1 lô — excludeId = lượt ĐANG SỬA (trả lại phần nó)
  function x1CatOngLotUsedOf(materialId, excludeId) {
    return (state.xuong1CatOngRecords || [])
      .filter(r => r.materialId === materialId && r.id !== excludeId)
      .reduce((s, r) => s + (Number(r.klDat) || 0) + (Number(r.klLoai) || 0) +
        (Number(r.klMat) || 0) + (Number(r.klNgon) || 0), 0);
  }
  // Phần CHƯA CẮT của lô (không âm)
  function x1CatOngLotRemainingOf(mat, excludeId) {
    if (!mat) return 0;
    return Math.max(0, materialInputWeightOf(mat) - x1CatOngLotUsedOf(mat.id, excludeId));
  }
  // Lô đã được xác nhận "ĐÃ CẮT XONG"? (cờ trên bất kỳ lượt nào của lô)
  function x1CatOngLotDoneOf(materialId) {
    return (state.xuong1CatOngRecords || []).some(r => r.materialId === materialId && r.lotDone);
  }
  // Số lượt cắt đã ghi của 1 lô
  function x1CatOngLotTurnsOf(materialId) {
    return (state.xuong1CatOngRecords || []).filter(r => r.materialId === materialId).length;
  }
  // Gắn/gỡ cờ "ĐÃ CẮT XONG" trên MỌI lượt của lô (chốt = gắn hết · mở = gỡ hết)
  function x1CatOngMarkLotDone(materialId, done) {
    const nowIso = new Date().toISOString();
    (state.xuong1CatOngRecords || []).forEach(r => {
      if (r.materialId !== materialId) return;
      if (done) {
        if (!r.lotDone) { r.lotDone = true; r.doneAt = nowIso; }
      } else {
        delete r.lotDone; delete r.doneAt;
      }
    });
  }
  // LÔ CHỜ CẮT = lô chữ "cây" CHƯA chốt xong VÀ còn phần chưa cắt
  function x1CatOngPendingInputs() {
    return x1MaterialInputs().filter(m =>
      !x1CatOngLotDoneOf(m.id) && x1CatOngLotRemainingOf(m, null) > 0);
  }
  // Lượt Cắt Ống còn CHƯA được Sấy Sinh tiêu thụ hết → vẫn hiện ở ô chọn
  function x1CatOngRemainingOf(rec, excludeId) {
    if (!rec) return 0;
    const used = (state.xuong1SaySinhRecords || [])
      .filter(r => r.id !== excludeId)
      .reduce((s, r) => s + x1SaySinhAllocationsOf(r)
        .filter(a => a.sourceId === rec.id).reduce((n, a) => n + a.qty, 0), 0);
    return Math.max(0, (Number(rec.klDat) || 0) - used);
  }

  const X1_KHO_EXPORT_BACKUP_KEY = () => STORAGE_KEY_X1_KHO_EXPORTS + '_last_good_v1';

  function x1KhoParseArrayRaw(raw) {
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      return Array.isArray(value) ? value : null;
    } catch (e) { return null; }
  }

  function loadX1KhoExports() {
    let raw = null;
    let backupRaw = null;
    try { raw = localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS); } catch (e) { raw = null; }
    try { backupRaw = localStorage.getItem(X1_KHO_EXPORT_BACKUP_KEY()); } catch (e) { backupRaw = null; }

    const main = x1KhoParseArrayRaw(raw);
    if (main) {
      state.x1KhoExports = main;
      return;
    }

    const backup = x1KhoParseArrayRaw(backupRaw);
    if (!backup) {
      state.x1KhoExports = [];
      return;
    }

    try {
      const nextRaw = JSON.stringify(backup);
      localStorage.setItem(STORAGE_KEY_X1_KHO_EXPORTS, nextRaw);
      if (localStorage.getItem(STORAGE_KEY_X1_KHO_EXPORTS) === nextRaw) {
        state.x1KhoExports = backup;
      } else {
        state.x1KhoExports = [];
      }
    } catch (e) {
      state.x1KhoExports = [];
    }
  }
  function loadXuong1CatOng() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG1_CAT_ONG);
    if (raw) {
      try { const a = JSON.parse(raw); state.xuong1CatOngRecords = Array.isArray(a) ? a : []; }
      catch (e) { state.xuong1CatOngRecords = []; }
    } else state.xuong1CatOngRecords = [];
  }
  function saveXuong1CatOng() {
    try { localStorage.setItem(STORAGE_KEY_XUONG1_CAT_ONG, JSON.stringify(state.xuong1CatOngRecords || [])); }
    catch (err) { showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error'); }
    logDataChange(['xuong1CatOngRecords']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }

  // Số liệu hiển thị của 1 lượt cắt ống (link SỐNG tới nguyên liệu)
  function x1CatOngDisplay(r) {
    const mat = (state.materialRecords || []).find(m => m.id === r.materialId) || null;
    const inputWeight = mat ? materialInputWeightOf(mat) : (Number(r.inputWeight) || 0);
    const klDat  = Number(r.klDat) || 0;
    const klLoai = Number(r.klLoai) || 0;
    const klMat  = Number(r.klMat) || 0;   // KL Mắt (kg) — 13/10/2026
    const klNgon = Number(r.klNgon) || 0;  // KL Ngọn (kg) — 13/10/2026
    const turnKg = klDat + klLoai + klMat + klNgon; // KL cắt được của LƯỢT này
    const live = x1CatOngAssignmentsOf(r.date || '');
    const hours = live.length ? sumPosHoursSplitX1(live, r.date || '') : null;
    const workHours = hours ? hours.hc + hours.tc : (Number(r.workHours) || 0);
    // Số liệu CẤP LÔ (cộng dồn mọi lượt) — dùng cho cột "Còn lại" + cờ chốt
    const lotUsed = x1CatOngLotUsedOf(r.materialId, null);
    const lotRemaining = Math.max(0, inputWeight - lotUsed);
    const lotDone = x1CatOngLotDoneOf(r.materialId);
    return {
      date: r.date || '',
      materialType: mat ? (mat.type || '') : (r.materialType || ''),
      supplier: mat ? (mat.supplier || '') : (r.supplier || ''),
      supplierCode: mat ? supplierCodeOf(mat.supplier) : supplierCodeOf(r.supplier || ''),
      inputWeight, klDat, klLoai, klMat, klNgon, turnKg,
      remain: inputWeight - klDat - klLoai,   // còn lại của LƯỢT này (giữ ý nghĩa cũ)
      ratio: inputWeight > 0 ? (klDat / inputWeight) * 100 : null,
      lotRemaining, lotUsed,
      lotTurns: x1CatOngLotTurnsOf(r.materialId),
      lotDone,
      loss: lotDone ? lotRemaining : null,
      doneAt: r.doneAt || '',
      note: r.note || '',
      workerRows: x1WorkerRows(r, live),
      workHours,
      workHoursHC: hours ? hours.hc : (r.workHoursHC != null ? Number(r.workHoursHC) : null),
      workHoursTC: hours ? hours.tc : (r.workHoursTC != null ? Number(r.workHoursTC) : null)
    };
  }

  function fillX1CatOngOptions() {
    const sel = document.getElementById('x1-cat-ong-material');
    if (!sel) return;
    const editing = state.x1CatOngEditId
      ? (state.xuong1CatOngRecords || []).find(r => r.id === state.x1CatOngEditId) : null;
    // CẮT NHIỀU LẦN: lô vẫn hiện khi CHƯA chốt xong VÀ còn phần chưa cắt
    const mats = x1MaterialInputs().filter(m =>
      (!x1CatOngLotDoneOf(m.id) && x1CatOngLotRemainingOf(m, null) > 0) ||
      (editing && m.id === editing.materialId));
    const html = mats.length
      ? mats.map(m => {
          const w = materialInputWeightOf(m);
          const rest = x1CatOngLotRemainingOf(m, null);
          const turns = x1CatOngLotTurnsOf(m.id);
          const done = x1CatOngLotDoneOf(m.id);
          // Nhãn ghi rõ còn bao nhiêu + số lượt (lô cắt nhiều lần)
          const cutTxt = turns
            ? (done
                ? ` · ✓ đã chốt xong (hao hụt ${fmtKg(w - x1CatOngLotUsedOf(m.id, null))} kg)`
                : ` · đã cắt ${turns} lần · còn ${fmtKg(rest)} / ${fmtKg(w)} kg`)
            : ` · ${fmtKg(w)} kg`;
          return `<option value="${escapeHTML(m.id)}"${turns ? ' class="co-has-cut"' : ''}>${escapeHTML(m.type || 'Vầu/nứa')} · NCC ${escapeHTML(m.supplier || '—')} · ${formatDateDDMMYY(m.date)}${cutTxt}</option>`;
        }).join('')
      : `<option value="">— Hết lô có chữ "cây" (Vầu cây, Nứa cây...) chờ cắt — nhập thêm ở tab Nguyên Liệu · Xưởng 1 —</option>`;
    setX2SelectOptions(sel, html);   // giữ lô đang chọn khi thẻ được vẽ lại
    x1CatOngSyncLinked(true);
  }
  // Đổi lô (hoặc đang sửa): điền sẵn KL Ống Đạt = phần CHƯA CẮT của lô
  // (cắt nhiều lần → chỉ điền phần còn lại, không điền cả đầu vào)
  function x1CatOngSyncLinked(autoFill) {
    const sel = document.getElementById('x1-cat-ong-material');
    const mat = (state.materialRecords || []).find(m => m.id === (sel ? sel.value : '')) || null;
    const rest = mat ? x1CatOngLotRemainingOf(mat, null) : 0;
    const datEl = document.getElementById('x1-cat-ong-kl-dat');
    if (autoFill && datEl && !datEl.value) datEl.value = rest > 0 ? String(Math.round(rest)) : '';
    x1CatOngCalc();
  }
  // Ô tự tính: 4 KL + tồn lô cộng dồn + hao hụt (nếu chốt)
  function x1CatOngCalc() {
    const box = document.getElementById('x1-cat-ong-calc');
    if (!box) return;
    const sel = document.getElementById('x1-cat-ong-material');
    const mat = (state.materialRecords || []).find(m => m.id === (sel ? sel.value : '')) || null;
    const inputWeight = mat ? materialInputWeightOf(mat) : 0;
    const val = id => Number((document.getElementById(id) || {}).value) || 0;
    const dat = val('x1-cat-ong-kl-dat'), loai = val('x1-cat-ong-kl-loai');
    const matKg = val('x1-cat-ong-kl-mat'), ngon = val('x1-cat-ong-kl-ngon');
    // Đã cắt TRƯỚC lần này (loại trừ nếu đang sửa 1 lượt cũ)
    const editing = state.x1CatOngEditId
      ? (state.xuong1CatOngRecords || []).find(r => r.id === state.x1CatOngEditId) : null;
    const usedBefore = mat ? x1CatOngLotUsedOf(mat.id, editing ? editing.id : null) : 0;
    const turnKg = dat + loai + matKg + ngon;
    const rest = inputWeight - usedBefore - turnKg;          // phần CHƯA cắt sau lần này
    const ratio = inputWeight > 0 ? ((usedBefore + dat) / inputWeight) * 100 : null; // QĐ lũy kế
    const lossIfDone = Math.max(0, rest);                    // hao hụt nếu chốt ngay lúc này
    const turns = mat ? x1CatOngLotTurnsOf(mat.id) : 0;
    box.innerHTML = `
      <span>Đầu vào: <strong>${fmtKg(inputWeight)} kg</strong></span>
      ${usedBefore > 0 ? `<span>Đã cắt trước: <strong>${fmtKg(usedBefore)} kg</strong> (${turns} lượt)</span>` : ''}
      <span>Lần này: <strong>${fmtKg(turnKg)} kg</strong></span>
      <span>Còn lại: <strong style="color:${rest < 0 ? '#dc2626' : 'inherit'};">${fmtKg(rest)} kg</strong></span>
      <span>Hao hụt (nếu chốt): <strong style="color:#b45309;">${fmtKg(lossIfDone)} kg</strong></span>
      <span>Tỷ lệ QĐ: <strong style="color:#0f766e;">${ratio == null ? '—' : fmtRatio(ratio) + '%'}</strong></span>`;
    // Dòng gợi ý cạnh checkbox "Đã cắt xong"
    const hint = document.getElementById('x1-cat-ong-done-hint');
    if (hint) {
      const doneEl = document.getElementById('x1-cat-ong-done');
      const willDone = !!(doneEl && doneEl.checked);
      hint.textContent = !mat ? ''
        : willDone
          ? `Sẽ CHỐT lô — hao hụt ${fmtKg(lossIfDone)} kg, lô khóa khỏi ô chọn.`
          : (rest > 0 ? `Còn ${fmtKg(rest)} kg chưa cắt — tick "Đã cắt xong" để chốt.` : 'Lô đã đủ — tick "Đã cắt xong" để chốt hao hụt.');
      hint.classList.toggle('is-done', willDone);
    }
  }
  // ─── LƯU LƯỢT CẮT ỐNG (4 KL · cắt nhiều lần · tick "Đã cắt xong") ──
  // Giới hạn: mỗi ô ≤ 99.999 kg (5 chữ số) · Σ 4 KL MỌI lượt ≤ KL đầu vào.
  // Tick "Đã cắt xong" → confirm hiện hao hụt (= đầu vào − Σ cộng dồn) →
  // gắn cờ lotDone trên MỌI lượt của lô → lô khóa khỏi ô chọn.
  function handleX1CatOngSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const sel = document.getElementById('x1-cat-ong-material');
    const materialId = sel ? sel.value : '';
    const mat = (state.materialRecords || []).find(m => m.id === materialId) || null;
    if (!mat) { showToast('Chưa chọn lô Vầu/nứa đầu vào của Xưởng 1!', 'error'); return; }
    const dateEl = document.getElementById('x1-cat-ong-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày cắt ống không được để trống!', 'error'); return; }
    const val = id => Number((document.getElementById(id) || {}).value) || 0;
    const klDat = val('x1-cat-ong-kl-dat'), klLoai = val('x1-cat-ong-kl-loai');
    const klMat = val('x1-cat-ong-kl-mat'), klNgon = val('x1-cat-ong-kl-ngon');
    if (klDat < 0 || klLoai < 0 || klMat < 0 || klNgon < 0) {
      showToast('Các khối lượng phải là số không âm!', 'error'); return;
    }
    // Ô nhập TỐI ĐA 5 CHỮ SỐ (99.999 kg) — chặn cả khi dán/paste số to
    const X1_CO_MAX = 99999;
    if ([klDat, klLoai, klMat, klNgon].some(v => v > X1_CO_MAX)) {
      showToast(`Mỗi ô khối lượng chỉ tối đa ${X1_CO_MAX.toLocaleString('vi-VN')} kg (5 chữ số) — kiểm tra lại!`, 'error'); return;
    }
    const inputWeight = materialInputWeightOf(mat);
    // Đã cắt TRƯỚC lần này (đang sửa 1 lượt → loại trừ phần của nó)
    const editing = state.x1CatOngEditId
      ? (state.xuong1CatOngRecords || []).find(r => r.id === state.x1CatOngEditId) : null;
    const usedBefore = x1CatOngLotUsedOf(materialId, editing ? editing.id : null);
    const turnKg = klDat + klLoai + klMat + klNgon;
    if (usedBefore + turnKg > inputWeight + 1e-9) {
      showToast(`Đã cắt trước ${fmtKg(usedBefore)} + lần này ${fmtKg(turnKg)} = ${fmtKg(usedBefore + turnKg)} kg VƯỢT KL đầu vào ${fmtKg(inputWeight)} kg — kiểm tra lại!`, 'error'); return;
    }
    // Sửa lượt cũ: KHÔNG cho hạ KL Ống Đạt xuống dưới phần Sấy Sinh ĐÃ LẤY
    if (editing) {
      const ssUsed = (state.xuong1SaySinhRecords || [])
        .filter(r => r.catOngId === editing.id)
        .reduce((s, r) => s + (Number(r.qty) || 0), 0);
      if (klDat + 1e-9 < ssUsed) {
        showToast(`KL Ống Đạt (${fmtKg(klDat)} kg) nhỏ hơn phần Sấy Sinh ĐÃ LẤY (${fmtKg(ssUsed)} kg) — không chỉnh xuống được!`, 'error'); return;
      }
    }
    // XÁC NHẬN "ĐÃ CẮT XONG" — hiện hao hụt TRƯỚC khi ghi
    const doneEl = document.getElementById('x1-cat-ong-done');
    const wantDone = !!(doneEl && doneEl.checked);
    const wasDone = x1CatOngLotDoneOf(materialId);
    const lossAfter = Math.max(0, inputWeight - (usedBefore + turnKg));
    if (wantDone && !wasDone) {
      if (!confirm(`XÁC NHẬN CHỐT LÔ "${mat.type || 'Vầu/nứa'}"?\n\nĐầu vào: ${fmtKg(inputWeight)} kg\nĐã cắt cộng dồn (sau lượt này): ${fmtKg(usedBefore + turnKg)} kg\nHAO HỤT = ${fmtKg(lossAfter)} kg\n\nLô sẽ bị KHÓA khỏi ô chọn (vẫn sửa/xóa được từ bảng lịch sử).`)) {
        showToast('Đã hủy chốt — lượt CHƯA được lưu.', 'info'); return;
      }
    } else if (!wantDone && wasDone) {
      if (!confirm('Lô này ĐÃ CHỐT xong.\n\nBấm OK để MỞ LẠI lô (cho phép cắt tiếp) — hoặc Hủy để giữ nguyên trạng thái.')) {
      }
    }
    // LƯỢT MỚI mà 4 ô KL đều 0 → không tạo record rỗng:
    //   • tick "Đã cắt xong" → CHỈ chốt lô (người dùng xác nhận lô đã cắt hết
    //     ở các lượt trước, không ghi thêm lượt)
    //   • không tick → báo lỗi (chưa có gì để lưu)
    if (!state.x1CatOngEditId && turnKg === 0) {
      if (wantDone) {
        x1CatOngMarkLotDone(materialId, true);
        saveXuong1CatOng();
        showToast(`✓ Đã CHỐT lô — hao hụt ${fmtKg(lossAfter)} kg.`, 'success');
        resetX1CatOngForm();
        renderX1CatOngCard();
      } else {
        showToast('Nhập khối lượng lần cắt (hoặc tick "Đã cắt xong" để chốt lô)!', 'error');
      }
      return;
    }
    const note = (((document.getElementById('x1-cat-ong-note') || {}).value) || '').trim();
    const snap = x1Snapshot(dateVal, x1CatOngAssignmentsOf(dateVal)); // người + giờ Xưởng 1
    const payload = {
      materialId,
      materialType: mat.type || '',
      supplier: mat.supplier || '',
      code: materialCodeOf(mat),
      inputWeight,
      date: dateVal,
      week: materialWeekLabel(dateVal),
      klDat, klLoai, klMat, klNgon,
      worker: snap.names, workTime: snap.timeStr,
      workHours: snap.hours, workHoursHC: snap.hc, workHoursTC: snap.tc,
      note
    };
    if (state.x1CatOngEditId) {
      const rec = (state.xuong1CatOngRecords || []).find(r => r.id === state.x1CatOngEditId);
      if (!rec) { showToast('Không tìm thấy lượt cắt ống cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong1CatOng();
      showToast('Đã cập nhật lượt cắt ống!', 'success');
    } else {
      (state.xuong1CatOngRecords = state.xuong1CatOngRecords || []).push({
        id: 'x1co-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong1CatOng();
      showToast('Đã ghi lượt cắt ống!', 'success');
    }
    // Gắn/gỡ cờ "ĐÃ CẮT XONG" trên MỌI lượt của lô (sau khi đã lưu record)
    x1CatOngMarkLotDone(materialId, wantDone);
    if (wantDone) {
      saveXuong1CatOng(); // persist cờ + doneAt
      showToast(`✓ Đã CHỐT lô — hao hụt ${fmtKg(lossAfter)} kg.`, 'success');
    } else if (wasDone) {
      saveXuong1CatOng();
      showToast('Đã MỞ LẠI lô — có thể cắt tiếp.', 'info');
    }
    resetX1CatOngForm();
    renderX1CatOngCard();
  }

  function editX1CatOng(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1CatOngRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x1CatOngEditId = id;
    fillX1CatOngOptions();
    const sel = document.getElementById('x1-cat-ong-material');
    if (sel) sel.value = rec.materialId || '';
    const d = document.getElementById('x1-cat-ong-date');
    if (d) d.value = rec.date || '';
    const dat = document.getElementById('x1-cat-ong-kl-dat');
    if (dat) dat.value = (rec.klDat ?? '') === '' ? '' : String(rec.klDat);
    const loai = document.getElementById('x1-cat-ong-kl-loai');
    if (loai) loai.value = (rec.klLoai ?? '') === '' ? '' : String(rec.klLoai);
    // Khôi phục 2 ô mới (13/10/2026) — lượt cũ thiếu trường → hiểu bằng 0/trống
    const matEl = document.getElementById('x1-cat-ong-kl-mat');
    if (matEl) matEl.value = (rec.klMat ?? '') === '' ? '' : String(rec.klMat);
    const ngonEl = document.getElementById('x1-cat-ong-kl-ngon');
    if (ngonEl) ngonEl.value = (rec.klNgon ?? '') === '' ? '' : String(rec.klNgon);
    // Tick "Đã cắt xong" = trạng thái CHỐT CỦA LÔ (không phải của riêng lượt này)
    const doneEl = document.getElementById('x1-cat-ong-done');
    if (doneEl) doneEl.checked = x1CatOngLotDoneOf(rec.materialId);
    const note = document.getElementById('x1-cat-ong-note');
    if (note) note.value = rec.note || '';
    x1CatOngSyncLinked(false);
    syncX1EditBanner('x1-cat-ong');
    document.getElementById('x1-cat-ong-card')?.scrollIntoView({ block: 'nearest' });
  }

  function deleteX1CatOng(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1CatOngRecords || []).find(r => r.id === id);
    if (!rec) return;
    const linked = (state.xuong1SaySinhRecords || []).filter(r => r.catOngId === id).length;
    const warn = linked ? `\nLưu ý: có ${linked} lượt SẤY SINH đang link lượt cắt này (số liệu sấy sinh vẫn giữ, nhưng mất link nguồn).` : '';
    if (!confirm(`Xóa lượt cắt ống ngày ${formatDateDDMMYY(rec.date)}?${warn}`)) return;
    trackDeleted('xuong1CatOngRecords', id);
    state.xuong1CatOngRecords = (state.xuong1CatOngRecords || []).filter(r => r.id !== id);
    if (state.x1CatOngEditId === id) resetX1CatOngForm();
    saveXuong1CatOng();
    renderX1CatOngCard();
    showToast('Đã xóa lượt cắt ống!', 'success');
  }

  function resetX1CatOngForm() {
    const f = document.getElementById('x1-cat-ong-form');
    // GIỮ nguồn đang chọn qua form.reset() — xem x1ResetKeepingSelect
    x1ResetKeepingSelect(f, 'x1-cat-ong-material');
    // Stub/test không chạy reset() thật → tự clear checkbox "Đã cắt xong"
    const doneEl = document.getElementById('x1-cat-ong-done');
    if (doneEl) doneEl.checked = false;
    state.x1CatOngEditId = null;
    fillX1CatOngOptions();
    x1CatOngSyncLinked(true);
    syncX1EditBanner('x1-cat-ong');
  }

  // Banner "Đang sửa" — dùng chung cho 8 thẻ Xưởng 1.
  // Nhận TIỀN TỐ chuỗi ('x1-cat-ong') HOẶC một SPEC của chuỗi X1 (object).
  function syncX1EditBanner(prefixOrSpec) {
    const spec = (prefixOrSpec && typeof prefixOrSpec === 'object') ? prefixOrSpec : null;
    const base = spec ? `x1-${spec.prefix}` : String(prefixOrSpec || '');
    const banner = document.getElementById(base + '-edit-banner');
    if (!banner) return;
    const txt = document.getElementById(base + '-edit-text');
    const editId = spec
      ? state[spec.editKey]
      : state[base === 'x1-cat-ong' ? 'x1CatOngEditId'
        : base === 'x1-say-sinh' ? 'x1SaySinhEditId' : 'x1BocEditId'];
    if (editId) {
      if (txt) txt.textContent = 'Đang sửa 1 lượt — bấm nút Lưu hoặc "Làm Mới Form" để thoát.';
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
    }
  }
  function renderX1CatOngCard() {
    fillX1CatOngOptions();
    renderX1CatOngStockBar();
    renderX1CatOngStats();
    renderX1CatOngTable();
    syncX1EditBanner('x1-cat-ong');
    updateXuong2CardCounts();
  }

  // Thanh TỒN: lô Vầu/nứa Xưởng 1 CHƯA cắt xong (cộng dồn phần CHƯA cắt)
  function renderX1CatOngStockBar() {
    const bar = document.getElementById('x1-cat-ong-stock-bar');
    if (!bar) return;
    const pending = x1CatOngPendingInputs();
    const totalW = pending.reduce((s, r) => s + x1CatOngLotRemainingOf(r, null), 0);
    bar.innerHTML = pending.length
      ? `<span class="x2-stock-title" title="Tổng phần CHƯA CẮT của các lô chữ CÂY (Vầu cây, Nứa cây...) nhập Xưởng 1 — lô cắt nhiều lần được cộng dồn; tick 'Đã cắt xong' để chốt hao hụt + khóa lô"><i data-lucide="boxes"></i> Tồn chờ cắt: <strong>${pending.length} lô · ${fmtKg(totalW)} kg</strong></span>`
      : `<span class="x2-stock-title" title="Tất cả lô Vầu/nứa Xưởng 1 đã được cắt xong (đã chốt hao hụt)"><i data-lucide="check-circle-2"></i> Tồn chờ cắt: <strong>Hết tồn</strong></span>`;
    initLucide();
  }

  function renderX1CatOngStats() {
    const box = document.getElementById('x1-cat-ong-stats');
    if (!box) return;
    const disp = (state.xuong1CatOngRecords || []).map(x1CatOngDisplay);
    // Tổng KL đầu vào = cộng dồn ĐỘC NHẤT theo lô (tránh đếm trùng nhiều lượt)
    const inByMat = {};
    (state.xuong1CatOngRecords || []).forEach(r => {
      const m = (state.materialRecords || []).find(x => x.id === r.materialId);
      inByMat[r.materialId] = m ? materialInputWeightOf(m) : (Number(r.inputWeight) || 0);
    });
    const totalIn = Object.values(inByMat).reduce((s, w) => s + w, 0);
    const totalDat  = disp.reduce((s, d) => s + d.klDat, 0);
    const totalLoai = disp.reduce((s, d) => s + Math.max(0, d.klLoai), 0);
    const totalMat  = disp.reduce((s, d) => s + d.klMat, 0);   // KL Mắt
    const totalNgon = disp.reduce((s, d) => s + d.klNgon, 0);  // KL Ngọn
    const doneMats = new Set((state.xuong1CatOngRecords || [])
      .filter(r => r.lotDone).map(r => r.materialId));
    const totalLoss = [...doneMats].reduce((s, mid) => {
      const m = (state.materialRecords || []).find(x => x.id === mid);
      if (!m) return s;
      return s + Math.max(0, materialInputWeightOf(m) - x1CatOngLotUsedOf(mid, null));
    }, 0);
    box.innerHTML = `
      <div class="material-stat"><span class="material-stat-value">${disp.length}</span><span class="material-stat-label">Lượt cắt ống</span></div>
      <div class="material-stat"><span class="material-stat-value">${Math.round(totalIn).toLocaleString('vi-VN')}</span><span class="material-stat-label">Tổng KL đầu vào (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalDat)}</span><span class="material-stat-label">Tổng KL ống đạt (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalLoai)}</span><span class="material-stat-label">Tổng KL loại (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalMat)}</span><span class="material-stat-label">Tổng KL mắt (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(totalNgon)}</span><span class="material-stat-label">Tổng KL ngọn (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value" style="color:#b45309;">${fmtKg(totalLoss)}</span><span class="material-stat-label">Tổng hao hụt (đã chốt)</span></div>`;
  }

  // Thẻ ngày — dùng chung x1RenderDayCards
  function renderX1CatOngTable() {
    x1RenderDayCards({
      boxId: 'x1-cat-ong-day-cards',
      countId: 'x1-cat-ong-table-count',
      records: state.xuong1CatOngRecords || [],
      disp: x1CatOngDisplay,
      // Công suất tính theo KL CẮT ĐƯỢC CỦA LƯỢT (turnKg) — cắt nhiều lần
      // không bị đếm trùng đầu vào; lượt đã CHỐT thì tính phần hao hụt riêng.
      qtyOf: r => (Number(r.klDat) || 0) + (Number(r.klLoai) || 0) + (Number(r.klMat) || 0) + (Number(r.klNgon) || 0),
      incKey: 'x1catong',
      rateKind: 'catOng',
      shiftMatchPos: isX1CatOngPos,
      headName: 'Người cắt',
      emptyIcon: 'scissors',
      emptyText: 'Chưa có lượt cắt ống nào.<br>Chọn <strong>lô Vầu/nứa nhập Xưởng 1</strong> ở form trên rồi bấm <strong>Lưu Lượt Cắt Ống</strong>.',
      thead: `<th>Loại nguyên liệu</th><th>Nhà cung cấp</th>
              <th class="text-right">KL đầu vào</th><th class="text-right">KL ống đạt</th>
              <th class="text-right">KL loại</th><th class="text-right">KL mắt</th>
              <th class="text-right">KL ngọn</th><th class="text-right">Còn lại (lô)</th>
              <th class="text-right">Tỷ lệ QĐ</th><th>Ghi chú</th><th class="text-right">Thao tác</th>`,
      rowHtml: (r, d) => `
        <tr class="x2-day-row">
          <td><strong>${escapeHTML(d.materialType || '—')}</strong></td>
          <td>${escapeHTML(d.supplier || '—')}${d.supplierCode ? ` <span class="x2-nan-code">${escapeHTML(d.supplierCode)}</span>` : ''}</td>
          <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.inputWeight)}</strong></td>
          <td class="text-right">${fmtKg(d.klDat)}</td>
          <td class="text-right"><strong style="color:#b45309;">${fmtKg(d.klLoai)}</strong></td>
          <td class="text-right">${fmtKg(d.klMat)}</td>
          <td class="text-right">${fmtKg(d.klNgon)}</td>
          <td class="text-right">${d.lotDone
            ? `<span class="x1-co-done-tag" title="Lô đã CHỐT ${d.doneAt ? formatDateDDMMYY(d.doneAt.slice(0, 10)) : ''} — hao hụt ${fmtKg(d.loss)} kg">✓ chốt · hao hụt ${fmtKg(d.loss)}</span>`
            : fmtKg(d.lotRemaining)}</td>
          <td class="text-right"><strong style="color:#0f766e;">${d.ratio == null ? '—' : fmtRatio(d.ratio) + '%'}</strong></td>
          <td>${d.note ? `<div class="x2-row-note">${escapeHTML(d.note)}</div>` : '<span style="color:var(--text-muted);">—</span>'}</td>
          <td class="text-right">
            <button class="btn btn-icon btn-outline" title="Sửa" data-x1-cat-ong-edit="${escapeHTML(r.id)}" data-perm="x1"><i data-lucide="pencil"></i></button>
            <button class="btn btn-icon btn-danger" title="Xóa" data-x1-cat-ong-delete="${escapeHTML(r.id)}" data-perm="x1"><i data-lucide="trash-2"></i></button>
          </td>
        </tr>`
    });
  }
  // ═════════════════════════════════════════════════════════════
  // THẺ 2 — SẤY SINH (x1-say-sinh-card)
  // ═════════════════════════════════════════════════════════════
  function x1SaySinhAllocationsOf(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.sourceAllocations)) {
      return rec.sourceAllocations.map(a => ({
        sourceId: String(a && a.sourceId || ''),
        qty: Math.max(0, Number(a && a.qty) || 0)
      })).filter(a => a.sourceId && a.qty > 0);
    }
    const sourceId = rec.catOngId || rec.materialId || '';
    return sourceId ? [{ sourceId, qty: Math.max(0, Number(rec.qty) || 0) }] : [];
  }
  function x1SaySinhSelectedSourceIds() {
    const sel = document.getElementById('x1-say-sinh-source');
    if (!sel) return [];
    if (sel.selectedOptions) return Array.from(sel.selectedOptions)
      .filter(o => o.selected && o.value).map(o => String(o.value));
    return sel.value ? [String(sel.value)] : [];
  }
  function x1SaySinhSourceUsedOf(sourceId, excludeId) {
    return (state.xuong1SaySinhRecords || [])
      .filter(r => r.id !== excludeId)
      .reduce((sum, r) => sum + x1SaySinhAllocationsOf(r)
        .filter(a => a.sourceId === sourceId).reduce((n, a) => n + a.qty, 0), 0);
  }
  function x1SaySinhSourceOptions() {
    const editing = state.x1SaySinhEditId
      ? (state.xuong1SaySinhRecords || []).find(r => r.id === state.x1SaySinhEditId) : null;
    return (state.xuong1CatOngRecords || [])
      .filter(c => {
        const rest = x1CatOngRemainingOf(c, editing ? editing.id : null);
        return rest > 0 || (editing && x1SaySinhAllocationsOf(editing).some(a => a.sourceId === c.id));
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  function x1SaySinhRemainingOf(rec, excludeId) {
    if (!rec) return 0;
    const used = (state.xuong1BocRecords || [])
      .filter(r => r.saySinhId === rec.id && r.id !== excludeId)
      .reduce((s, r) => s + (Number(r.qty) || 0), 0);
    return Math.max(0, (Number(rec.qty) || 0) - used);
  }


  // Mỗi lô giữ nhiều chu kỳ sấy; tuổi lô tính từ chu kỳ đầu tiên.
  let x1SsOldIdx = 0;

  // Theo dõi mã lô / lưu huỳnh do người dùng nhập tay.
  let x1SsCodeManualEdit = false;
  let x1SsSulfurManualEdit = false;
  function x1SsMarkCodeManualEdit() {
    x1SsCodeManualEdit = true;
    state.x1SsCodeManualEdit = true;
    const el = document.getElementById('x1-say-sinh-code');
    if (el) el.setAttribute('data-manual', '1');
    if (el) el.removeAttribute('data-auto');
    return true;
  }
  function x1SsMarkSulfurManualEdit() {
    x1SsSulfurManualEdit = true;
    state.x1SsSulfurManualEdit = true;
    const el = document.getElementById('x1-say-sinh-sulfur-qty');
    if (el) el.setAttribute('data-manual', '1');
    if (el) el.removeAttribute('data-auto');
    return true;
  }
  function x1SsResetCodeManualTracking() {
    x1SsCodeManualEdit = false;
    state.x1SsCodeManualEdit = false;
    state.x1SsCodeAutoValue = '';
    const el = document.getElementById('x1-say-sinh-code');
    if (el) el.removeAttribute('data-manual');
    if (el) el.removeAttribute('data-auto');
  }
  function x1SsResetSulfurManualTracking() {
    x1SsSulfurManualEdit = false;
    state.x1SsSulfurManualEdit = false;
    state.x1SsSulfurAutoValue = '';
    const el = document.getElementById('x1-say-sinh-sulfur-qty');
    if (el) el.removeAttribute('data-manual');
    if (el) el.removeAttribute('data-auto');
    if (el) el.value = '';
  }
  function x1SsResetManualTracking() {
    x1SsResetCodeManualTracking();
    x1SsResetSulfurManualTracking();
  }
  function x1SsTodayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  // Tiền tố mã lô theo tên nguyên liệu (bỏ dấu, không phân biệt hoa/thường)
  function x1SsPrefixOf(typeText) {
    const n = normPosName(typeText);
    if (n.includes('vau')) return 'V';
    if (n.includes('nua')) return 'N';
    const first = (n.match(/[a-z]/) || [])[0];
    return first ? first.toUpperCase() : 'X';
  }
  function x1SsDateISOOf(r) {
    const raw = String((r && r.date) || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const c = String((r && r.createdAt) || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(c) ? c : x1SsTodayISO();
  }
  const x1SsYearKeyOf = dateISO => String(dateISO || '').slice(0, 4);
  function x1SsCodeDatePart(dateISO) {
    const s = String(dateISO || '').slice(0, 10);
    return s.slice(2, 4) + s.slice(5, 7) + s.slice(8, 10); // yy mm dd
  }
  const X1_SS_CODE_RE = /^([A-Z])\d{9}$/;
  function x1SsCodePartsOf(code) {
    const m = X1_SS_CODE_RE.exec(String(code || ''));
    return m ? { prefix: m[1], seq: Number(String(code).slice(7)) || 0 } : null;
  }
  // Số thứ tự kế tiếp trong NĂM (riêng từng tiền tố) — quy cách: Tiền tố + YYMMDD + 3 số
  function x1SsNextSeq(prefix, yearKey, excludeId) {
    let max = 0;
    (state.xuong1SaySinhRecords || []).forEach(r => {
      if (excludeId && r.id === excludeId) return;
      const parts = x1SsCodePartsOf(r.code);
      if (!parts || parts.prefix !== prefix) return;
      if (x1SsYearKeyOf(x1SsDateISOOf(r)) !== yearKey) return;
      max = Math.max(max, parts.seq);
    });
    return max + 1;
  }
  function x1SsMakeCode(dateISO, typeText) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || '')) ? String(dateISO) : x1SsTodayISO();
    const prefix = x1SsPrefixOf(typeText);
    const year = x1SsYearKeyOf(d);
    const used = new Set((state.xuong1SaySinhRecords || []).map(r => String(r.code || '')));
    let seq = x1SsNextSeq(prefix, year, null);
    let code = `${prefix}${x1SsCodeDatePart(d)}${String(seq).padStart(3, '0')}`;
    while (used.has(code)) {
      seq += 1;
      code = `${prefix}${x1SsCodeDatePart(d)}${String(seq).padStart(3, '0')}`;
    }
    return code;
  }
  // Cấp mã cho lô CŨ (chưa có mã) — chạy lại KHÔNG đổi mã đã cấp
  function ensureX1SaySinhCodes(persist) {
    const list = (state.xuong1SaySinhRecords || []).slice().sort((a, b) => {
      const ad = x1SsDateISOOf(a), bd = x1SsDateISOOf(b);
      if (ad !== bd) return ad.localeCompare(bd);
      const ac = String(a.createdAt || ''), bc = String(b.createdAt || '');
      if (ac !== bc) return ac.localeCompare(bc);
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
    const used = new Set();
    const maxSeq = new Map();      // `${prefix}|${month}` → số lớn nhất
    let changed = false;
    // 1) Giữ mã hợp lệ + không trùng; mã rác/trùng → cấp lại
    list.forEach(r => {
      const c = String(r.code || '');
      if (X1_SS_CODE_RE.test(c) && !used.has(c)) {
        used.add(c);
        const k = c[0] + '|' + x1SsYearKeyOf(x1SsDateISOOf(r));
        maxSeq.set(k, Math.max(maxSeq.get(k) || 0, Number(c.slice(7)) || 0));
        return;
      }
      if (c) { r.code = ''; changed = true; }
    });
    // 2) Cấp mã cho lô thiếu — theo thứ tự thời gian
    list.forEach(r => {
      if (X1_SS_CODE_RE.test(String(r.code || ''))) return;
      const d = x1SsDateISOOf(r);
      const prefix = x1SsPrefixOf(r.srcType || '');
      const k = prefix + '|' + x1SsYearKeyOf(d);
      let seq = (maxSeq.get(k) || 0) + 1;
      let code = `${prefix}${x1SsCodeDatePart(d)}${String(seq).padStart(3, '0')}`;
      while (used.has(code)) {
        seq += 1;
        code = `${prefix}${x1SsCodeDatePart(d)}${String(seq).padStart(3, '0')}`;
      }
      maxSeq.set(k, seq);
      used.add(code);
      r.code = code;
      changed = true;
    });
    if (changed) {
      list.forEach(r => {
        if (r && r.id && r.code) syncX1SaySinhCodeDownstream(r.id, r.code, persist !== false);
      });
    }
    if (changed && persist !== false) saveXuong1SaySinh();
    return changed;
  }

  function x1RecordDependsOnSaySinh(record, saySinhId, seen = new Set()) {
    if (!record || seen.has(record)) return false;
    seen.add(record);
    if (record.saySinhId === saySinhId) return true;
    const links = [
      ['bocId', state.xuong1BocRecords],
      ['locOngId', state.xuong1LocOngRecords],
      ['catMatId', state.xuong1CatMatRecords],
      ['boId', state.xuong1BoRecords],
      ['phoiSayId', state.xuong1PhoiSayRecords]
    ];
    for (const [field, records] of links) {
      if (!record[field]) continue;
      const parent = (records || []).find(r => r.id === record[field]);
      if (x1RecordDependsOnSaySinh(parent, saySinhId, seen)) return true;
    }
    if (Array.isArray(record.sourceAllocations)) {
      const liveCodes = [];
      for (const allocation of record.sourceAllocations) {
        const sourceType = String(allocation && allocation.sourceType || '');
        const records = sourceType === 'locOng'
          ? state.xuong1LocOngRecords
          : sourceType === 'catMat'
            ? state.xuong1CatMatRecords
            : sourceType === 'bo'
              ? state.xuong1BoRecords
              : sourceType === 'phoiSay'
                ? state.xuong1PhoiSayRecords
                : null;
        const parent = records && records.find(r => r.id === (allocation && allocation.sourceId));
        if (x1RecordDependsOnSaySinh(parent, saySinhId, seen)) return true;
      }
    }
    if (Array.isArray(record.lotAllocations)) {
      for (const allocation of record.lotAllocations) {
        const parent = (state.xuong1BoRecords || []).find(r => r.id === (allocation && allocation.sourceId)) ||
          (state.xuong1PhoiSayRecords || []).find(r => r.id === (allocation && allocation.sourceId));
        if (x1RecordDependsOnSaySinh(parent, saySinhId, seen)) return true;
      }
    }
    return false;
  }

  function syncX1SaySinhCodeDownstream(saySinhId, newCode, persist = true) {
    const code = String(newCode || '').trim();
    if (!saySinhId || !code) return false;
    let changed = false;

    const stages = [
      [STORAGE_KEY_XUONG1_BOC, 'xuong1BocRecords'],
      [STORAGE_KEY_XUONG1_LOC_ONG, 'xuong1LocOngRecords'],
      [STORAGE_KEY_XUONG1_CAT_MAT, 'xuong1CatMatRecords'],
      [STORAGE_KEY_XUONG1_BO, 'xuong1BoRecords'],
      [STORAGE_KEY_XUONG1_PHOI_SAY, 'xuong1PhoiSayRecords'],
      [STORAGE_KEY_XUONG1_LOC_THANH, 'xuong1LocThanhRecords']
    ];

    stages.forEach(([storeKey, stateKey]) => {
      (state[stateKey] || []).forEach(record => {
        if (!x1RecordDependsOnSaySinh(record, saySinhId, new Set())) return;
        const liveCode = x1TraceLotCodeOf(record);
        if (liveCode) {
          if (record.lotCode !== liveCode) {
            record.lotCode = liveCode;
            changed = true;
          }
          if (record.srcLotCode !== liveCode) {
            record.srcLotCode = liveCode;
            changed = true;
          }
          if (record.srcCode !== liveCode) {
            record.srcCode = liveCode;
            changed = true;
          }
        }
        if (stateKey === 'xuong1LocThanhRecords' && Array.isArray(record.lotAllocations)) {
          record.lotAllocations.forEach(allocation => {
            const source = (state.xuong1BoRecords || []).find(r => r.id === (allocation && allocation.sourceId)) ||
              (state.xuong1PhoiSayRecords || []).find(r => r.id === (allocation && allocation.sourceId));
            const allocationCode = source ? x1TraceLotCodeOf(source) : code;
            if (allocationCode && allocation.lotCode !== allocationCode) {
              allocation.lotCode = allocationCode;
              changed = true;
            }
          });
        }
        if (persist) {
          try { localStorage.setItem(storeKey, JSON.stringify(state[stateKey] || [])); }
          catch (e) { /* lưu tập trung lần sau sẽ thử lại */ }
        }
      });
    });

    if (changed && persist) {
      const keys = stages.map(([, stateKey]) => stateKey);
      logDataChange(keys);
      if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
      firePushSync();
      // Vẽ lại các thẻ công đoạn sau để mã lô mới hiện ngay (không cần F5)
      renderX1BocCard();
      X1_CHAIN_SPECS.forEach(spec => renderX1ChainCard(spec));
    }
    return changed;
  }
  // ── TÌM LÔ TRÙNG MÃ SẤY SINH ────────────────────────────────────
  // Trả về mảng { code, entries: [{id, date, qty}], count } cho các mã xuất hiện >1 lần.
  function x1SsFindDupes() {
    const map = new Map();
    (state.xuong1SaySinhRecords || []).forEach(r => {
      const c = String(r.code || '').trim();
      if (!c) return;
      if (!map.has(c)) map.set(c, []);
      map.get(c).push({ id: r.id, date: r.date || '', qty: Number(r.qty) || 0 });
    });
    const dupes = [];
    map.forEach((entries, code) => {
      if (entries.length > 1) dupes.push({ code, entries, count: entries.length });
    });
    return dupes;
  }
  // KIỂM TRA LÔ SẤY SINH ĐÃ CÔNG ĐOẠN SAU DỤNG CHƯA (Bốc → Lọc Ống → Cắt Mắt → Bổ → Phơi Sấy → Lọc Thanh)
  function x1SsHasDownstream(ssId) {
    if (!ssId) return false;
    // Cấp 1: Bốc trực tiếp liên kết saySinhId
    let levelIds = new Set();
    (state.xuong1BocRecords || []).forEach(b => { if (b.saySinhId === ssId) levelIds.add(b.id); });
    if (levelIds.size > 0) return true;
    // Chuỗi công đoạn sau theo X1_CHAIN_SPECS
    const chainLevels = [
      { records: () => state.xuong1LocOngRecords || [], srcFields: ['bocId'] },
      { records: () => state.xuong1CatMatRecords || [], srcFields: ['locOngId'] },
      { records: () => state.xuong1BoRecords || [], srcFields: ['catMatId', 'locOngId'] },
      { records: () => state.xuong1PhoiSayRecords || [], srcFields: ['boId'] },
      { records: () => state.xuong1LocThanhRecords || [], srcFields: ['boId', 'phoiSayId'] },
    ];
    for (const level of chainLevels) {
      const nextLevelIds = new Set();
      let found = false;
      for (const rec of level.records()) {
        for (const field of level.srcFields) {
          const val = rec[field];
          if (val && levelIds.has(val)) {
            found = true;
            nextLevelIds.add(rec.id);
          }
        }
      }
      if (found) return true;
      if (nextLevelIds.size === 0) break;
      levelIds = nextLevelIds;
    }
    return false;
  }
  // ── NGUỒN ②: LÔ NL XƯỞNG 1 KHÔNG CHỮ "CÂY" — SẤY THẲNG ────────
  // (chính là phần CON LẠI của nguyên liệu Xưởng 1 chưa qua Cắt Ống;
  //  lô chữ "cây" KHÔNG nằm đây — chúng đi qua Cắt Ống ở nguồn ①)
  function x1SaySinhDirectInputs() {
    return [...(state.materialRecords || [])]
      .filter(r => String(r.location || '') === 'xuong-1' && !x1IsCayLot(r))
      .sort((a, b) => {
        if ((b.date || '') !== (a.date || '')) return String(b.date || '').localeCompare(String(a.date || ''));
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
  }
  // Đã sấy thẳng bao nhiêu từ lô NL này (excludeId = lượt ĐANG SỬA)
  function x1SaySinhDirectUsedOf(materialId, excludeId) {
    if (!materialId) return 0;
    return x1SaySinhSourceUsedOf(materialId, excludeId);
  }
  function x1SaySinhDirectRemainingOf(mat, excludeId) {
    if (!mat) return 0;
    return Math.max(0, materialInputWeightOf(mat) - x1SaySinhDirectUsedOf(mat.id, excludeId));
  }
  // Tìm nguồn Sấy Sinh theo id trong CẢ 2 nhánh (id 2 danh sách khác
  // tiền tố: 'x1co-…' lượt Cắt Ống · id lô NL như 'x1m-…' → không lẫn)
  function x1SaySinhFindSrc(id) {
    if (!id) return null;
    const c = (state.xuong1CatOngRecords || []).find(x => x.id === id);
    if (c) return { src: c, kind: 'catOng' };
    const m = (state.materialRecords || []).find(x => x.id === id);
    if (m) return { src: m, kind: 'material' };
    return null;
  }
  // "Còn chưa sấy" của 1 nguồn — tính theo ĐÚNG nhánh
  function x1SaySinhRestOf(found, excludeId) {
    if (!found) return 0;
    return found.kind === 'catOng'
      ? x1CatOngRemainingOf(found.src, excludeId)
      : x1SaySinhDirectRemainingOf(found.src, excludeId);
  }

  function x1SsDaysOf(r) {
    return calculateStageDays(x1SsDateISOOf(r));
  }
  function x1SsCyclesOf(r) {
    if (Array.isArray(r && r.cycles) && r.cycles.length) return r.cycles;
    return r ? [{ date: x1SsDateISOOf(r), sulfurQty: null }] : [];
  }
  function x1SsQcStatusOf(r) {
    return ['pending', 'pass', 'fail'].includes(String(r && r.qcStatus || ''))
      ? String(r.qcStatus) : 'pending';
  }
  function x1SsOldLots() {
    return (state.xuong1SaySinhRecords || [])
      .filter(r => x1SaySinhRemainingOf(r, null) > 0)
      .slice()
      .sort((a, b) => x1SsDateISOOf(a).localeCompare(x1SsDateISOOf(b))
        || String(a.code || '').localeCompare(String(b.code || '')));
  }
  function x1SsTotalCycleCount() {
    return (state.xuong1SaySinhRecords || []).reduce((n, r) => n + x1SsCyclesOf(r).length, 0);
  }
  function x1SsOldCount() { return x1SsOldLots().length; }
  function x1SsOldestDays() {
    const oldest = x1SsOldLots()[0];
    return oldest ? x1SsDaysOf(oldest) : 0;
  }

  // ═════════════════════════════════════════════════════════════
  // GỢI Ý KHỐI LƯỢNG LƯU HUỲNH THEO SỐ LẦN SẤY (19/10/2026)
  // Lần 1-2: 1.3 kg/tấn · Lần 3-4: 0.8 kg/tấn
  // ═════════════════════════════════════════════════════════════
  const X1_SS_SULFUR_RATE_1_2 = 1.3;   // kg lưu huỳnh / tấn nguyên liệu (lần 1, 2)
  const X1_SS_SULFUR_RATE_3_4 = 0.8;   // kg lưu huỳnh / tấn nguyên liệu (lần 3, 4)
  function x1SsSulfurHint(qtyKg, cycleIndex) {
    const n = Math.max(1, Number(cycleIndex || 1));
    const rate = n <= 2 ? X1_SS_SULFUR_RATE_1_2 : X1_SS_SULFUR_RATE_3_4;
    const suggested = Math.ceil(Math.max(0, Number(qtyKg || 0)) * rate / 1000 * 10) / 10;
    const note = n <= 2
      ? `Lần ${n}: ${rate} kg lưu huỳnh / 1 tấn`
      : `Lần ${n}: ${rate} kg lưu huỳnh / 1 tấn`;
    return { suggested, rate, note };
  }
  // Giờ mặc định cho mỗi chu kỳ sấy (cách nhau 24h)
  const X1_SS_DEFAULT_HOUR = '08:00';
  // Màu viền LUÂN PHIÊN phân biệt các THẺ LÔ cạnh nhau (bảng màu chuẩn quy tắc 12)
  const X1_SS_CARD_ACCENTS = ['#16a34a', '#7c3aed', '#ea580c', '#d97706', '#db2777'];

  // Cộng trừ ngày ISO (YYYY-MM-DD) — tính theo múi giờ địa phương (tránh lỗi UTC offset)
  function x1SsAddDays(dateISO, days) {
    if (!dateISO) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO));
    if (!m) return '';
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
    const yy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function loadXuong1SaySinh() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG1_SAY_SINH);
    if (raw) {
      try { const a = JSON.parse(raw); state.xuong1SaySinhRecords = Array.isArray(a) ? a : []; }
      catch (e) { state.xuong1SaySinhRecords = []; }
    } else state.xuong1SaySinhRecords = [];
    // Cấp mã lô cho dữ liệu CŨ (chỉ trong bộ nhớ — lưu ngay vào máy để mã ổn định)
    if (ensureX1SaySinhCodes(false)) {
      try {
        localStorage.setItem(STORAGE_KEY_XUONG1_SAY_SINH, JSON.stringify(state.xuong1SaySinhRecords || []));
      } catch (e) { /* bộ nhớ đầy — lần lưu sau sẽ ghi */ }
    }
  }
  function saveXuong1SaySinh() {
    try { localStorage.setItem(STORAGE_KEY_XUONG1_SAY_SINH, JSON.stringify(state.xuong1SaySinhRecords || [])); }
    catch (err) { showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error'); }
    logDataChange(['xuong1SaySinhRecords']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }

  function x1SaySinhDisplay(r) {
    const allocations = x1SaySinhAllocationsOf(r);
    const sources = allocations.map(a => {
      const found = x1SaySinhFindSrc(a.sourceId);
      if (!found) return null;
      const cat = found.kind === 'catOng' ? x1CatOngDisplay(found.src) : null;
      return {
        id: a.sourceId, qty: a.qty, kind: found.kind,
        materialType: cat ? cat.materialType : (found.src.type || ''),
        supplier: cat ? cat.supplier : (found.src.supplier || ''),
        date: found.src.date || '',
        remaining: found.kind === 'catOng'
          ? x1CatOngRemainingOf(found.src, null)
          : x1SaySinhDirectRemainingOf(found.src, null)
      };
    }).filter(Boolean);
    const srcType = sources.length
      ? [...new Set(sources.map(s => s.materialType).filter(Boolean))].join(', ')
      : (r.srcType || '');
    const srcSupplier = sources.length
      ? [...new Set(sources.map(s => s.supplier).filter(Boolean))].join(', ')
      : (r.srcSupplier || '');
    const srcDate = sources.length
      ? sources.map(s => s.date).filter(Boolean).sort()[0]
      : (r.srcDate || '');
    const srcRest = sources.reduce((sum, s) => sum + s.remaining, 0);
    const viaDirect = sources.length ? sources.every(s => s.kind === 'material') : !!r.materialId;
    const live = x1SaySinhAssignmentsOf(r.date || '');
    const hours = live.length ? sumPosHoursSplitX1(live, r.date || '') : null;
    const lotRemaining = x1SaySinhRemainingOf(r, null);
    const days = x1SsDaysOf(r);
    const cycles = x1SsCyclesOf(r);
    const inputQty = allocations.reduce((sum, a) => sum + a.qty, 0) || (Number(r.qty) || 0);
    // Tổng số giờ sấy = số chu kỳ × 24h (mỗi lần cách nhau 24h)
    const totalHours = cycles.length * 24;
    // Giờ cần kiểm tra tiếp theo = ngày/giờ chu kỳ cuối + 24h
    let nextCheckHour = '—';
    if (cycles.length) {
      const last = cycles[cycles.length - 1];
      const lastDate = last.date || r.date || '';
      const lastHour = last.hour || X1_SS_DEFAULT_HOUR;
      if (lastDate) {
        // Hiển thị theo giờ địa phương (tránh toISOString gây lệch múi giờ UTC → 01:00 sáng)
        const nextDate = x1SsAddDays(lastDate, 1);
        nextCheckHour = `${nextDate} ${lastHour}`;
      }
    }
    const cycleDetails = cycles.map((c, i) => ({
      num: i + 1,
      date: c.date || x1SsAddDays(r.date, i) || '',
      hour: c.hour || X1_SS_DEFAULT_HOUR,
      sulfurQty: Number(c.sulfurQty) || 0,
      rate: i + 1 <= 2 ? X1_SS_SULFUR_RATE_1_2 : X1_SS_SULFUR_RATE_3_4
    }));
    const repeatQty = cycles.length > 1 ? inputQty : 0;
    const newQty = cycles.length ? inputQty : 0;
    return {
      date: r.date || '',
      code: String(r.code || ''),
      days, cycleCount: cycles.length,
      sulfurQty: cycles.reduce((sum, c) => sum + (Number(c.sulfurQty) || 0), 0),
      qcStatus: x1SsQcStatusOf(r),
      remaining: lotRemaining,
      totalHours,
      nextCheckHour,
      nextCycleNum: cycles.length + 1,
      cycleDetails,
      sources,
      sourceSummary: sources.length
        ? sources.map(s => `${s.materialType || 'Vầu/nứa'} · NCC ${s.supplier || '—'} · ${formatDateDDMMYY(s.date)} · ${fmtKg(s.qty)} kg`).join(' | ')
        : `${r.srcType || 'Vầu/nứa'} · NCC ${r.srcSupplier || '—'} · ${fmtKg(inputQty)} kg`,
      srcType, srcSupplier, srcDate, srcRest, viaDirect,
      srcRoute: sources.length > 1 ? `${sources.length} phiếu đầu vào`
        : (viaDirect ? 'Nhập thẳng — bỏ qua Cắt Ống' : 'Lượt Cắt Ống'),
      qty: inputQty,
      newQty,
      repeatQty,
      note: r.note || '',
      workerRows: x1WorkerRows(r, live),
      workHours: hours ? hours.hc + hours.tc : (Number(r.workHours) || 0),
      workHoursHC: hours ? hours.hc : (r.workHoursHC != null ? Number(r.workHoursHC) : null),
      workHoursTC: hours ? hours.tc : (r.workHoursTC != null ? Number(r.workHoursTC) : null)
    };
  }

  function fillX1SaySinhOptions() {
    const sel = document.getElementById('x1-say-sinh-source');
    if (!sel) return;
    const editId = state.x1SaySinhEditId || null;
    const editing = editId ? (state.xuong1SaySinhRecords || []).find(r => r.id === editId) : null;
    const previous = x1SaySinhSelectedSourceIds();
    const previousRepeat = String((document.getElementById('x1-say-sinh-repeat-lot') || {}).value || '');
    // Nhóm ①: lượt Cắt Ống còn chưa sấy (đang sửa → vẫn thấy nguồn của lượt đó)
    const g1 = x1SaySinhSourceOptions();
    // Nhóm ②: lô NL Xưởng 1 KHÔNG chữ "cây" — sấy thẳng (bỏ qua Cắt Ống)
    const g2 = x1SaySinhDirectInputs().filter(m =>
      x1SaySinhDirectRemainingOf(m, editId) > 0 ||
      (editing && x1SaySinhAllocationsOf(editing).some(a => a.sourceId === m.id)));
    const opt1 = c => {
      const d = x1CatOngDisplay(c);
      const rest = x1CatOngRemainingOf(c, editId);
      return `<option value="${escapeHTML(c.id)}">${escapeHTML(d.materialType || 'Vầu/nứa')} · NCC ${escapeHTML(d.supplier || '—')} · cắt ${formatDateDDMMYY(c.date)} · còn ${fmtKg(rest)} kg</option>`;
    };
    const opt2 = m => {
      const rest = x1SaySinhDirectRemainingOf(m, editId);
      return `<option value="${escapeHTML(m.id)}">${escapeHTML(m.type || 'Vầu/Nứa')} · NCC ${escapeHTML(m.supplier || '—')} · nhập ${formatDateDDMMYY(m.date)} · còn ${fmtKg(rest)} kg</option>`;
    };
    let html = '';
    if (!g1.length && !g2.length) {
      html = '<option value="">— Hết nguồn chờ sấy (lượt Cắt Ống + lô Vầu/Nứa nhập thẳng) —</option>';
    } else {
      // 2 <optgroup> phân biệt rõ 2 đường — mẫu thẻ Bổ (quy tắc 50)
      html =
        (g1.length ? '<optgroup label="Từ Cắt Ống (Vầu cây — đã cắt)">' + g1.map(opt1).join('') + '</optgroup>' : '')
        + (g2.length ? '<optgroup label="Nhập thẳng Vầu/Nứa — bỏ qua Cắt Ống">' + g2.map(opt2).join('') + '</optgroup>' : '');
    }
    setX2SelectOptions(sel, html);
    if (sel.options) {
      Array.from(sel.options).forEach(o => { o.selected = previous.includes(String(o.value)); });
      if (!previous.length && !editing && !sel.multiple && (g1[0] || g2[0])) {
        sel.value = (g1[0] || g2[0]).id;
      }
    } else if (previous.length && sel.value !== previous[0]) sel.value = previous[0];
    if (!previous.length && !editing && !sel.multiple && !sel.value && (g1[0] || g2[0])) {
      sel.value = (g1[0] || g2[0]).id;
    }
    const repeatSel = document.getElementById('x1-say-sinh-repeat-lot');
    if (repeatSel) {
      // KHÔNG hiển thị lô đã Đạt (qcStatus === 'pass') trong danh sách sấy tiếp
      const lots = (state.xuong1SaySinhRecords || []).filter(r =>
        r.qcStatus !== 'pass' && (x1SaySinhRemainingOf(r, null) > 0 || (editing && r.id === editing.id)));
      const lotHtml = '<option value="">— Chọn lô sấy tiếp —</option>' + lots
        .sort((a, b) => x1SsDateISOOf(a).localeCompare(x1SsDateISOOf(b)))
        .map(r => {
          const cycles = x1SsCyclesOf(r).length;
          const next = cycles + 1;
          return `<option value="${escapeHTML(r.id)}">[${escapeHTML(r.code || '—')}] ${escapeHTML(r.srcType || 'Vầu/nứa')} · sấy tiếp lần ${next} · còn ${fmtKg(x1SaySinhRemainingOf(r, null))} kg</option>`;
        })
        .join('');
      setX2SelectOptions(repeatSel, lotHtml);
      if (previousRepeat) repeatSel.value = previousRepeat;
      if (editing) repeatSel.disabled = true;
    }
    if (editing && sel.options) {
      const ids = x1SaySinhAllocationsOf(editing).map(a => a.sourceId);
      Array.from(sel.options).forEach(o => { o.selected = ids.includes(String(o.value)); });
    }
    x1SaySinhSyncLinked(false);
  }
  function x1SaySinhSyncLinked(autoFill) {
    const ids = x1SaySinhSelectedSourceIds();
    const sources = ids.map(x1SaySinhFindSrc).filter(Boolean);
    const src = sources.length ? sources[0].src : null;
    const dateEl = document.getElementById('x1-say-sinh-date');
    const codeEl = document.getElementById('x1-say-sinh-code');
    const repeatSel = document.getElementById('x1-say-sinh-repeat-lot');
    const repeatId = repeatSel ? repeatSel.value : '';
    if (autoFill && dateEl && !dateEl.value && src && src.date) dateEl.value = src.date;
    // Tạo mới: gộp LOẠI nguyên liệu từ tất cả phiếu đã chọn.
    // Chỉ ghi đè mã còn trống hoặc mã đang là giá trị tự sinh; mã nhập tay được giữ nguyên.
    if (!repeatId && !state.x1SaySinhEditId && codeEl && dateEl && sources.length) {
      const typeTexts = [...new Set(sources.map(found => found.kind === 'catOng'
        ? ((x1CatOngDisplay(found.src) || {}).materialType || '')
        : ((found.src && found.src.type) || '')).filter(Boolean))];
      const typeText = typeTexts.join(', ');
      if (typeText) {
        const manual = x1SsCodeManualEdit || !!state.x1SsCodeManualEdit ||
          (codeEl.getAttribute && codeEl.getAttribute('data-manual') === '1');
        const current = String(codeEl.value || '');
        const autoValue = String(state.x1SsCodeAutoValue || '');
        const markedAuto = !!(codeEl.getAttribute && codeEl.getAttribute('data-auto') === '1');
        const stillAutoGenerated = markedAuto || (!!autoValue && current === autoValue) || (!current && !manual);
        if (!manual && (!current || stillAutoGenerated)) {
          const nextCode = x1SsMakeCode(dateEl.value || x1SsTodayISO(), typeText);
          codeEl.value = nextCode;
          state.x1SsCodeAutoValue = nextCode;
          codeEl.setAttribute('data-auto', '1');
          codeEl.removeAttribute('data-manual');
        }
      }
    }
    const sourceSel = document.getElementById('x1-say-sinh-source');
    if (sourceSel) sourceSel.disabled = !!repeatId;
    if (autoFill && repeatId && dateEl) {
      const lot = (state.xuong1SaySinhRecords || []).find(r => r.id === repeatId);
      if (lot) {
        // Gợi ý ngày lần tiếp theo = ngày của chu kỳ cuối cùng + 24h (nếu có), không thì hôm nay
        const lotCycles = x1SsCyclesOf(lot);
        const lastCycle = lotCycles.length ? lotCycles[lotCycles.length - 1] : null;
        const suggestedDate = lastCycle && lastCycle.date ? x1SsAddDays(lastCycle.date, 1) : x1SsTodayISO();
        dateEl.value = suggestedDate;
        // Tự điền gợi ý lưu huỳnh theo số lần tiếp theo (nếu ô đang trống)
        const sulfurEl = document.getElementById('x1-say-sinh-sulfur-qty');
        const qtyEl = document.getElementById('x1-say-sinh-qty');
        const hourEl = document.getElementById('x1-say-sinh-hour');
        const cycles = x1SsCyclesOf(lot).length;
        const nextCycle = cycles + 1;
        const hint = x1SsSulfurHint(lot.qty, nextCycle);
        const sulfurManual = x1SsSulfurManualEdit || !!state.x1SsSulfurManualEdit ||
          (sulfurEl && sulfurEl.getAttribute && sulfurEl.getAttribute('data-manual') === '1');
        if (sulfurEl && sulfurEl.value === '' && !sulfurManual) {
          sulfurEl.value = String(hint.suggested);
          sulfurEl.title = `${hint.note} · gợi ý: ${fmtKg(hint.suggested)} kg`;
        }
        // GIỜ sấy tiếp = giờ của lần sấy TRƯỚC (đúng cặp +24h với ngày gợi ý)
        // — ghi ĐÈ luôn vì ô giờ có value mặc định 08:00 cứng trong HTML
        if (hourEl) hourEl.value = (lastCycle && lastCycle.hour) || X1_SS_DEFAULT_HOUR;
        if (qtyEl) qtyEl.value = String(Number(lot.qty) || 0);
      }
    }
    x1SaySinhRenderAllocations();
    x1SaySinhCalc();
  }
  function x1SaySinhRenderAllocations() {
    const box = document.getElementById('x1-say-sinh-allocations');
    if (!box) return;
    const repeatId = String((document.getElementById('x1-say-sinh-repeat-lot') || {}).value || '');
    const ids = repeatId ? [] : x1SaySinhSelectedSourceIds();
    const current = new Map();
    ids.forEach(id => {
      const input = document.getElementById(`x1-say-sinh-allocation-${id}`);
      if (input && input.value !== '') current.set(id, input.value);
    });
    const rows = ids.map(id => {
      const found = x1SaySinhFindSrc(id);
      if (!found) return '';
      const remaining = x1SaySinhRestOf(found, state.x1SaySinhEditId || null);
      const text = found.kind === 'catOng'
        ? x1CatOngDisplay(found.src).materialType : (found.src.type || 'Vầu/nứa');
      const value = current.has(id) ? current.get(id) : String(remaining);
      return `<label class="x1-ss-allocation-row" for="x1-say-sinh-allocation-${escapeHTML(id)}">
        <span>${escapeHTML(text)} · còn ${fmtKg(remaining)} kg</span>
        <input type="number" id="x1-say-sinh-allocation-${escapeHTML(id)}" data-x1-ss-allocation="${escapeHTML(id)}" min="0" step="any" value="${escapeHTML(value)}" aria-label="Khối lượng nguyên liệu từ phiếu ${escapeHTML(text)} (kg)">
      </label>`;
    }).filter(Boolean);
    const html = repeatId ? '<span>Đang ghi thêm chu kỳ cho lô đã chọn; không trừ thêm nguyên liệu.</span>'
      : (rows.length ? `<div class="x1-ss-allocation-list">${rows.join('')}</div>`
        : '<span>Chọn ít nhất một phiếu nhập để phân bổ khối lượng.</span>');
    if (box.innerHTML !== html) box.innerHTML = html;
    const total = repeatId
      ? Number(((state.xuong1SaySinhRecords || []).find(r => r.id === repeatId) || {}).qty) || 0
      : ids.reduce((sum, id) => {
        const input = document.getElementById(`x1-say-sinh-allocation-${id}`);
        return sum + (Number(input && input.value) || 0);
      }, 0);
    const qtyEl = document.getElementById('x1-say-sinh-qty');
    if (qtyEl) qtyEl.value = String(total);
    x1SsUpdateSulfurHint();
  }
  function x1SaySinhCalc() {
    const box = document.getElementById('x1-say-sinh-calc');
    if (!box) return;
    const qty = Number((document.getElementById('x1-say-sinh-qty') || {}).value) || 0;
    const ids = x1SaySinhSelectedSourceIds();
    const repeatId = String((document.getElementById('x1-say-sinh-repeat-lot') || {}).value || '');
    const rest = repeatId ? 0 : ids.reduce((sum, id) => {
      const found = x1SaySinhFindSrc(id);
      return sum + x1SaySinhRestOf(found, state.x1SaySinhEditId || null);
    }, 0);
    const after = ids.reduce((sum, id) => {
      const input = document.getElementById(`x1-say-sinh-allocation-${id}`);
      const found = x1SaySinhFindSrc(id);
      return sum + Math.max(0, x1SaySinhRestOf(found, state.x1SaySinhEditId || null) - (Number(input && input.value) || 0));
    }, 0);
    const over = ids.some(id => {
      const input = document.getElementById(`x1-say-sinh-allocation-${id}`);
      const found = x1SaySinhFindSrc(id);
      return (Number(input && input.value) || 0) > x1SaySinhRestOf(found, state.x1SaySinhEditId || null) + 1e-9;
    });
    box.innerHTML = `
      <span>Tổng phiếu đã chọn còn: <strong>${fmtKg(rest)} kg</strong></span>
      <span>Nguyên liệu lô này: <strong style="color:${over ? '#dc2626' : 'inherit'};">${fmtKg(qty)} kg</strong></span>
      <span>Còn sau phân bổ: <strong>${fmtKg(after)} kg</strong></span>`;
  }
  function handleX1SaySinhSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const sourceIds = x1SaySinhSelectedSourceIds();
    const repeatId = String((document.getElementById('x1-say-sinh-repeat-lot') || {}).value || '');
    const dateEl = document.getElementById('x1-say-sinh-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày sấy sinh không được để trống!', 'error'); return; }
    // Đọc mã lô nhập tay (nếu có)
    const codeEl = document.getElementById('x1-say-sinh-code');
    let enteredCode = codeEl ? String(codeEl.value || '').trim() : '';
    // Mã đang tự sinh → kiểm tra lại theo Ngày Sấy ngay khi lưu.
    if (!repeatId && !state.x1SaySinhEditId && codeEl) {
      const markedManual = x1SsCodeManualEdit || !!state.x1SsCodeManualEdit ||
        (codeEl.getAttribute && codeEl.getAttribute('data-manual') === '1');
      const markedAuto = !!(codeEl.getAttribute && codeEl.getAttribute('data-auto') === '1');
      const autoValue = String(state.x1SsCodeAutoValue || '');
      if (!markedManual && (markedAuto || (autoValue && enteredCode === autoValue))) enteredCode = '';
    }
    const sulfurValue = String((document.getElementById('x1-say-sinh-sulfur-qty') || {}).value || '').trim();
    const sulfurQty = sulfurValue === '' ? null : Number(sulfurValue);
    if ((!state.x1SaySinhEditId && (!Number.isFinite(sulfurQty) || sulfurQty <= 0)) ||
        (sulfurValue !== '' && (!Number.isFinite(sulfurQty) || sulfurQty <= 0))) {
      showToast('Khối lượng lưu huỳnh phải lớn hơn 0!', 'error'); return;
    }
    const hourEl = document.getElementById('x1-say-sinh-hour');
    const hourVal = (hourEl && hourEl.value) || X1_SS_DEFAULT_HOUR;
    let allocations = [];
    if (repeatId) {
      if (state.x1SaySinhEditId) { showToast('Không thể vừa sửa lô vừa thêm chu kỳ mới!', 'error'); return; }
      const lot = (state.xuong1SaySinhRecords || []).find(r => r.id === repeatId);
      if (!lot) { showToast('Không tìm thấy lô cần sấy tiếp!', 'error'); return; }
      if (x1SaySinhRemainingOf(lot, null) <= 0) { showToast('Lô này đã Bốc hết, không thể ghi thêm chu kỳ sấy!', 'error'); return; }
      if (!Array.isArray(lot.cycles)) lot.cycles = x1SsCyclesOf(lot);
      // LƯU SNAPSHOT người + giờ của NGÀY sấy tiếp (báo cáo theo ngày không vỡ khi bố trí bị xóa)
      const snapC = x1Snapshot(dateVal, x1SaySinhAssignmentsOf(dateVal));
      lot.cycles.push({ date: dateVal, sulfurQty, hour: hourVal, worker: snapC.names, workTime: snapC.timeStr, workHours: snapC.hours, workHoursHC: snapC.hc, workHoursTC: snapC.tc });
      lot.qcStatus = 'pending';
      lot.updatedAt = new Date().toISOString();
      saveXuong1SaySinh();
      showToast('Đã thêm chu kỳ sấy cho lô!', 'success');
      resetX1SaySinhForm();
      renderX1SaySinhCard();
      return;
    }
    if (!sourceIds.length) { showToast('Chưa chọn phiếu đầu vào!', 'error'); return; }
    allocations = sourceIds.map(sourceId => {
      const input = document.getElementById(`x1-say-sinh-allocation-${sourceId}`);
      return { sourceId, qty: Number(input && input.value) || 0 };
    });
    for (const allocation of allocations) {
      const found = x1SaySinhFindSrc(allocation.sourceId);
      if (!found) { showToast('Không tìm thấy một phiếu đầu vào đã chọn!', 'error'); return; }
      const rest = x1SaySinhRestOf(found, state.x1SaySinhEditId || null);
      if (allocation.qty <= 0) { showToast('Khối lượng phân bổ cho mỗi phiếu phải lớn hơn 0!', 'error'); return; }
      if (allocation.qty > rest + 1e-9) {
        showToast(`Khối lượng phân bổ (${fmtKg(allocation.qty)} kg) vượt tồn phiếu (${fmtKg(rest)} kg)!`, 'error'); return;
      }
    }
    const qty = allocations.reduce((sum, a) => sum + a.qty, 0);
    const sources = allocations.map(a => x1SaySinhFindSrc(a.sourceId)).filter(Boolean);
    const kinds = sources.map(f => f.kind);
    const srcType = [...new Set(sources.map(f => f.kind === 'catOng'
      ? x1CatOngDisplay(f.src).materialType : (f.src.type || '')).filter(Boolean))].join(', ');
    const srcSupplier = [...new Set(sources.map(f => f.kind === 'catOng'
      ? x1CatOngDisplay(f.src).supplier : (f.src.supplier || '')).filter(Boolean))].join(', ');
    const srcDate = sources.map(f => f.src.date || '').filter(Boolean).sort()[0] || '';
    const single = allocations.length === 1 ? allocations[0] : null;
    const note = (((document.getElementById('x1-say-sinh-note') || {}).value) || '').trim();
    const snap = x1Snapshot(dateVal, x1SaySinhAssignmentsOf(dateVal));
    const payload = {
      catOngId: single && kinds[0] === 'catOng' ? single.sourceId : '',
      materialId: single && kinds[0] === 'material' ? single.sourceId : '',
      sourceAllocations: allocations,
      srcType, srcSupplier, srcDate,
      date: dateVal, qty,
      cycles: [{ date: dateVal, sulfurQty, hour: hourVal }],
      qcStatus: state.x1SaySinhEditId
        ? x1SsQcStatusOf((state.xuong1SaySinhRecords || []).find(r => r.id === state.x1SaySinhEditId))
        : 'pending',
      worker: snap.names, workTime: snap.timeStr,
      workHours: snap.hours, workHoursHC: snap.hc, workHoursTC: snap.tc,
      note
    };
    if (state.x1SaySinhEditId) {
      const rec = (state.xuong1SaySinhRecords || []).find(r => r.id === state.x1SaySinhEditId);
      if (!rec) { showToast('Không tìm thấy lượt sấy sinh cần sửa!', 'error'); return; }
      // Xử lý mã lô: nếu nhập mới → validate định dạng + không trùng mã khác; để trống → giữ mã cũ
      if (enteredCode) {
        if (!/^[A-Z]\d{9}$/.test(enteredCode)) {
          showToast('Mã lô không đúng quy cách (VD: V261105001)!', 'error');
          return;
        }
        const trùng = (state.xuong1SaySinhRecords || []).some(r => r.id !== state.x1SaySinhEditId && String(r.code || '') === enteredCode);
        if (trùng) {
          showToast('Mã lô đã tồn tại trên lô khác!', 'error');
          return;
        }
        payload.code = enteredCode;
      }
      const oldCycles = x1SsCyclesOf(rec);
      oldCycles[0] = { ...oldCycles[0], date: dateVal, sulfurQty: sulfurQty == null ? oldCycles[0].sulfurQty : sulfurQty };
      Object.assign(rec, payload, { cycles: oldCycles, updatedAt: new Date().toISOString() });
      syncX1SaySinhCodeDownstream(rec.id, rec.code || payload.code || enteredCode || '', true);
      saveXuong1SaySinh();
      showToast('Đã cập nhật lượt sấy sinh!', 'success');
    } else {
      // Xác định mã lô: nhập tay có ưu tiên, ngược lại tự sinh theo năm
      let finalCode = '';
      if (enteredCode) {
        if (!/^[A-Z]\d{9}$/.test(enteredCode)) {
          showToast('Mã lô không đúng quy cách (VD: V261105001)!', 'error');
          return;
        }
        const trùng = (state.xuong1SaySinhRecords || []).some(r => String(r.code || '') === enteredCode);
        if (trùng) {
          showToast('Mã lô đã tồn tại trên lô khác!', 'error');
          return;
        }
        finalCode = enteredCode;
      } else {
        finalCode = x1SsMakeCode(dateVal, srcType);
      }
      (state.xuong1SaySinhRecords = state.xuong1SaySinhRecords || []).push({
        id: 'x1ss-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        code: finalCode,
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong1SaySinh();
      showToast('Đã ghi lượt sấy sinh!', 'success');
    }
    resetX1SaySinhForm();
    renderX1SaySinhCard();
  }

  function editX1SaySinh(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1SaySinhRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x1SaySinhEditId = id;
    fillX1SaySinhOptions();
    const sel = document.getElementById('x1-say-sinh-source');
    const sourceIds = x1SaySinhAllocationsOf(rec).map(a => a.sourceId);
    if (sel && sel.options) Array.from(sel.options).forEach(o => { o.selected = sourceIds.includes(String(o.value)); });
    else if (sel) sel.value = sourceIds[0] || '';
    const d = document.getElementById('x1-say-sinh-date');
    if (d) d.value = rec.date || '';
    const cycle = x1SsCyclesOf(rec)[0] || {};
    const sulfur = document.getElementById('x1-say-sinh-sulfur-qty');
    if (sulfur) sulfur.value = cycle.sulfurQty == null ? '' : String(cycle.sulfurQty);
    const hour = document.getElementById('x1-say-sinh-hour');
    if (hour) hour.value = cycle.hour || X1_SS_DEFAULT_HOUR;
    const note = document.getElementById('x1-say-sinh-note');
    if (note) note.value = rec.note || '';
    const codeEdit = document.getElementById('x1-say-sinh-code');
    if (codeEdit) codeEdit.value = rec.code || '';
    x1SaySinhRenderAllocations();
    x1SaySinhAllocationsOf(rec).forEach(a => {
      const input = document.getElementById(`x1-say-sinh-allocation-${a.sourceId}`);
      if (input) input.value = String(a.qty);
    });
    const qty = document.getElementById('x1-say-sinh-qty');
    if (qty) qty.value = String(Number(rec.qty) || 0);
    // KHÔNG gọi x1SaySinhSyncLinked(false) ở đây: nó gọi x1SaySinhRenderAllocations()
    // lại sau khi đã gán giá trị phân bổ ở trên → làm mất giá trị vừa gán → ô trống → báo lỗi khi lưu.
    syncX1EditBanner('x1-say-sinh');
    // Nút Sửa trên Thẻ Lô → mở POPUP nhập liệu (prefilled) thay vì cuộn tới thẻ
    x1SsOpenInputModal('edit');
  }

  function deleteX1SaySinh(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1SaySinhRecords || []).find(r => r.id === id);
    if (!rec) return;
    const linked = (state.xuong1BocRecords || []).filter(r => r.saySinhId === id).length;
    const warn = linked ? `\nLưu ý: có ${linked} lượt BỐC đang link lượt sấy này (số liệu bốc vẫn giữ, nhưng mất link nguồn).` : '';
    if (!confirm(`Xóa lượt sấy sinh ngày ${formatDateDDMMYY(rec.date)}?${warn}`)) return;
    trackDeleted('xuong1SaySinhRecords', id);
    state.xuong1SaySinhRecords = (state.xuong1SaySinhRecords || []).filter(r => r.id !== id);
    if (state.x1SaySinhEditId === id) resetX1SaySinhForm();
    saveXuong1SaySinh();
    renderX1SaySinhCard();
    showToast('Đã xóa lượt sấy sinh!', 'success');
  }

  function setX1SaySinhQcStatus(id, status) {
    if (!requireEditPermission()) { renderX1SaySinhCard(); return false; }
    if (!['pending', 'pass', 'fail'].includes(String(status || ''))) {
      showToast('Trạng thái đánh giá QC không hợp lệ!', 'error');
      renderX1SaySinhCard();
      return false;
    }
    const rec = (state.xuong1SaySinhRecords || []).find(r => r.id === id);
    if (!rec) {
      showToast('Không tìm thấy lô Sấy Sinh cần đánh giá!', 'error');
      renderX1SaySinhCard();
      return false;
    }
    rec.qcStatus = status;
    rec.updatedAt = new Date().toISOString();
    saveXuong1SaySinh();
    renderX1SaySinhCard();
    showToast('Đã cập nhật đánh giá QC!', 'success');
    return true;
  }

  function resetX1SaySinhForm() {
    const f = document.getElementById('x1-say-sinh-form');
    const selected = x1SaySinhSelectedSourceIds();
    x1SsResetManualTracking();
    x1ResetKeepingSelect(f, 'x1-say-sinh-source');
    state.x1SaySinhEditId = null;
    const allocations = document.getElementById('x1-say-sinh-allocations');
    if (allocations) allocations.innerHTML = '';
    const repeat = document.getElementById('x1-say-sinh-repeat-lot');
    if (repeat) { repeat.value = ''; repeat.disabled = false; }
    const codeReset = document.getElementById('x1-say-sinh-code');
    if (codeReset) codeReset.value = '';
    fillX1SaySinhOptions();
    const sel = document.getElementById('x1-say-sinh-source');
    if (sel && sel.options) Array.from(sel.options).forEach(o => { o.selected = selected.includes(String(o.value)); });
    x1SaySinhRenderAllocations();
    syncX1EditBanner('x1-say-sinh');
    x1SsCloseInputModal(); // Lưu xong / Làm Mới Form → đóng pop-up nhập liệu (nếu đang mở)
  }
  function renderX1SaySinhCard() {
    // Cấp mã cho lô CŨ / lô vừa về từ mây (chưa có mã) — lưu 1 lần
    ensureX1SaySinhCodes(true);
    fillX1SaySinhOptions();
    renderX1SaySinhStockBar();
    renderX1SsAlertBanner();
    renderX1SsHistory();
    renderX1SsOldPanel();
    syncX1EditBanner('x1-say-sinh');
    updateXuong2CardCounts();
  }
  function renderX1SaySinhStockBar() {
    const bar = document.getElementById('x1-say-sinh-stock-bar');
    if (!bar) return;
    const pend = (state.xuong1CatOngRecords || []).filter(c => x1CatOngRemainingOf(c, null) > 0);
    const pend2 = x1SaySinhDirectInputs().filter(m => x1SaySinhDirectRemainingOf(m, null) > 0);
    const totalW = pend.reduce((s, c) => s + x1CatOngRemainingOf(c, null), 0)
      + pend2.reduce((s, m) => s + x1SaySinhDirectRemainingOf(m, null), 0);
    const cycles = x1SsTotalCycleCount();
    const oldest = x1SsOldLots()[0];
    bar.innerHTML = ((pend.length || pend2.length)
      ? `<span class="x2-stock-title" title="Tổng phần CHƯA sấy: ống đạt của lượt Cắt Ống (Vầu cây) + KL lô Vầu/Nứa Xưởng 1 KHÔNG chữ cây sấy thẳng"><i data-lucide="boxes"></i> Tồn chờ sấy: <strong>${pend.length + pend2.length} nguồn · ${fmtKg(totalW)} kg</strong></span>`
      : `<span class="x2-stock-title"><i data-lucide="check-circle-2"></i> Tồn chờ sấy: <strong>Hết tồn</strong></span>`)
      + (cycles || oldest
        ? `<button type="button" class="x1-ss-ready-btn" id="x1-ss-ready-btn" title="Nhắc số lần sấy sinh và số ngày tồn của lô cũ nhất; bấm để xem các lô cũ trước"><i data-lucide="alert-triangle"></i> ${cycles} lần sấy sinh${oldest ? ` · lô cũ nhất ${x1SsDaysOf(oldest)} ngày` : ''}</button>`
        : '');
    initLucide();
  }
  // (Vùng ② KPI Thống Kê ĐÃ GỠ khỏi thẻ Sấy Sinh — số liệu sẽ tổng hợp ở bảng toàn xưởng; hàm thống kê cũ đã xóa)
  // (Bảng lịch sử Sấy Sinh đã thay bằng 2 CHẾ ĐỘ XEM: Thẻ Lô + Báo cáo theo ngày — renderX1SsHistory)
  // ─── NHẮC SỐ LẦN SẤY + TUỔI LÔ CŨ NHẤT ───────────────────────
  function renderX1SsOldPanel() {
    const box = document.getElementById('x1-ss-ready-panel');
    if (!box) return;
    const lots = x1SsOldLots();
    if (!lots.length) {
      box.hidden = true;
      box.innerHTML = '';
      x1SsOldIdx = 0;
      return;
    }
    if (x1SsOldIdx < 0 || x1SsOldIdx >= lots.length) x1SsOldIdx = 0;
    const r = lots[x1SsOldIdx];
    const d = x1SaySinhDisplay(r);
    box.hidden = false;
    box.innerHTML = `
      <div class="x1-ss-ready-head">
        <span class="x1-ss-ready-title"><i data-lucide="alert-triangle"></i> Nhắc tiến độ Sấy Sinh <strong>(${x1SsOldIdx + 1}/${lots.length})</strong></span>
        <button type="button" class="btn btn-icon btn-outline x1-ss-ready-x" data-x1-ss-ready="close" title="Đóng" aria-label="Đóng"><i data-lucide="x"></i></button>
      </div>
      <div class="x1-ss-ready-body">
        <div class="x1-ss-ready-code">${escapeHTML(r.code || '—')}</div>
        <div class="x1-ss-ready-meta">
          <span><strong>${escapeHTML(d.srcType || 'Vầu/nứa')}</strong></span>
          <span>${d.cycleCount} lần sấy sinh</span>
          <span>Lô đã tồn <strong>${d.days} ngày</strong></span>
        </div>
        <div class="x1-ss-ready-kg">QC <strong>${d.qcStatus === 'pass' ? 'Đạt' : d.qcStatus === 'fail' ? 'Không đạt' : 'Chờ QC'}</strong> · Còn chưa Bốc <strong class="x1-ss-remain">${fmtKg(d.remaining)} kg</strong></div>
        ${(() => {
          const nk = x1SsNextCheckOf(r);
          const a = x1SsAlertKindOf(r);
          if (!nk && !a) return '';
          return `<div class="x1-ss-ready-when">⏰ Lần kế tiếp: <strong>${nk ? x1SsFmtDateTime(nk.date, nk.hour) : '—'}</strong>${a ? ` · <span class="x1-ss-alert-chip is-${a.kind}">${a.label}${a.when ? ' · ' + a.when : ''}</span>` : ''}</div>`;
        })()}
        ${d.note ? `<div class="x1-ss-ready-note">${escapeHTML(d.note)}</div>` : ''}
      </div>
      <div class="x1-ss-ready-actions">
        <button type="button" class="btn btn-outline btn-sm" data-x1-ss-ready="prev" title="Xem lô cũ hơn"><i data-lucide="chevron-left"></i> Cũ hơn</button>
        <button type="button" class="btn btn-outline btn-sm" data-x1-ss-ready="next" title="Xem lô kế tiếp">Mới hơn <i data-lucide="chevron-right"></i></button>
        <button type="button" class="btn btn-success btn-sm" data-x1-ss-ready="boc" data-id="${escapeHTML(r.id)}"><i data-lucide="package-open"></i> Mở thẻ Bốc</button>
        <button type="button" class="btn btn-outline btn-sm" data-x1-ss-ready="close">Đóng</button>
      </div>`;
    initLucide();
  }
  function x1SsOpenOldPanel() {
    if (!x1SsOldCount()) {
      showToast('Chưa có lô Sấy Sinh nào còn chờ Bốc.', 'info');
      renderX1SsOldPanel();
      return;
    }
    x1SsOldIdx = 0;
    renderX1SsOldPanel();
    document.getElementById('x1-ss-ready-panel')?.scrollIntoView?.({ block: 'nearest' });
  }
  function x1SsCloseReadyPanel() {
    const box = document.getElementById('x1-ss-ready-panel');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  }
  function x1SsOldStep(dir) {
    const n = x1SsOldCount();
    if (!n) { x1SsCloseReadyPanel(); return; }
    const step = dir < 0 ? -1 : 1;
    x1SsOldIdx = ((x1SsOldIdx + step) % n + n) % n;
    renderX1SsOldPanel();
  }
  // Mở thẻ Bốc + chọn sẵn đúng lô vừa xem
  function x1SsOpenBocFor(id) {
    if (!id) return;
    x1SsCloseReadyPanel();
    if (typeof x2OpenCard === 'function') x2OpenCard('x1-boc-card');
    fillX1BocOptions();
    const sel = document.getElementById('x1-boc-source');
    if (sel) sel.value = id;
    x1BocSyncLinked(true);
    document.getElementById('x1-boc-card')?.scrollIntoView?.({ block: 'nearest' });
  }

  // ═════════════════════════════════════════════════════════════
  // 2 CHẾ ĐỘ XEM LỊCH SỬ SẤY SINH (Phương án B — 11/2026):
  //   🗂 'card' THẺ LÔ (mặc định — người không rành công nghệ hiểu nhanh):
  //      mỗi lô 1 thẻ: dòng thời gian TỪNG lần sấy (ngày · giờ · lưu huỳnh)
  //      + ⏰ giờ kiểm tra & bổ lưu huỳnh lần kế tiếp.
  //   📅 'day' BÁO CÁO THEO NGÀY: mỗi ngày 1 thẻ — Người sấy + Giờ HC/TC
  //      (tự động từ Bảng bố trí, snapshot dự phòng) + từng lượt sấy trong
  //      ngày (lần thứ mấy · lưu huỳnh) + Công suất/Hiệu suất ngày.
  // Trạng thái THUẦN UI THEO MÁY: X1_SS_VIEW_KEY — KHÔNG mây/backup.
  // ═════════════════════════════════════════════════════════════
  const X1_SS_VIEW_KEY = 'bamboo_tracker_x1_ss_view_v1';
  function loadX1SsView() {
    try { return String(localStorage.getItem(X1_SS_VIEW_KEY) || '') === 'day' ? 'day' : 'card'; }
    catch (e) { return 'card'; }
  }
  function saveX1SsView(mode) {
    try { localStorage.setItem(X1_SS_VIEW_KEY, mode === 'day' ? 'day' : 'card'); } catch (e) { /* bộ nhớ đầy */ }
  }
  // "24/10/2026 08:00" — GIỜ ĐỊA PHƯƠNG (tránh toISOString lệch UTC thành 01:00 sáng)
  function x1SsFmtDateTime(dateISO, hour) {
    const d = String(dateISO || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '—';
    return `${formatDateDDMMYY(d)} ${hour || X1_SS_DEFAULT_HOUR}`;
  }
  // Ngày thực tế của 1 chu kỳ: lưu cứng khi sấy; lô CŨ thiếu → suy từ ngày đầu + i ngày
  function x1SsCycleDateOf(r, c, i) {
    return String(c.date || '') || x1SsAddDays(r.date, i) || String(r.date || '');
  }
  // ── GỢI Ý LƯU HUỲNH cập nhật theo ô KL (events.js chỉ gọi hàm này — hết dùng fmtKg trong events) ──
  function x1SsUpdateSulfurHint() {
    const qtyEl = document.getElementById('x1-say-sinh-qty');
    const hintEl = document.getElementById('x1-say-sinh-sulfur-hint-text');
    const sulfurEl = document.getElementById('x1-say-sinh-sulfur-qty');
    if (!qtyEl || !hintEl) return;
    const repeatSel = document.getElementById('x1-say-sinh-repeat-lot');
    const repeatId = repeatSel ? String(repeatSel.value || '') : '';
    const lot = repeatId ? (state.xuong1SaySinhRecords || []).find(r => r.id === repeatId) : null;
    const cycles = lot ? x1SsCyclesOf(lot).length : 0;
    const qty = Number(qtyEl.value) || 0;
    if (!repeatId && state.x1SaySinhEditId) return;
    if (qty <= 0) {
      hintEl.textContent = 'Nhập khối lượng để xem gợi ý lưu huỳnh — lần 1-2: 1,3 kg/tấn · lần 3-4: 0,8 kg/tấn';
      if (sulfurEl && !repeatId) {
        const manual = x1SsSulfurManualEdit || !!state.x1SsSulfurManualEdit ||
          (sulfurEl.getAttribute && sulfurEl.getAttribute('data-manual') === '1');
        const markedAuto = !!(sulfurEl.getAttribute && sulfurEl.getAttribute('data-auto') === '1');
        const autoValue = String(state.x1SsSulfurAutoValue || '');
        if (!manual && (markedAuto || (autoValue && String(sulfurEl.value || '') === autoValue))) {
          sulfurEl.value = '';
          sulfurEl.removeAttribute('data-auto');
          state.x1SsSulfurAutoValue = '';
        }
      }
      return;
    }
    const hint = repeatId ? x1SsSulfurHint(qty, cycles + 1) : x1SsSulfurHint(qty, 1);
    hintEl.textContent = hint.note + ' → gợi ý ' + fmtKg(hint.suggested) + ' kg';
    if (!repeatId && sulfurEl) {
      const manual = x1SsSulfurManualEdit || !!state.x1SsSulfurManualEdit ||
        (sulfurEl.getAttribute && sulfurEl.getAttribute('data-manual') === '1');
      const markedAuto = !!(sulfurEl.getAttribute && sulfurEl.getAttribute('data-auto') === '1');
      const autoValue = String(state.x1SsSulfurAutoValue || '');
      const stillAutoGenerated = markedAuto || (!!autoValue && String(sulfurEl.value || '') === autoValue) || !String(sulfurEl.value || '');
      if (!manual && stillAutoGenerated) {
        sulfurEl.value = String(hint.suggested);
        sulfurEl.setAttribute('data-auto', '1');
        sulfurEl.removeAttribute('data-manual');
        sulfurEl.title = hint.note + ' · gợi ý: ' + fmtKg(hint.suggested) + ' kg';
        state.x1SsSulfurAutoValue = String(hint.suggested);
      }
    }
  }

  // ── CHẾ ĐỘ THẺ LÔ: mỗi lô 1 thẻ trực quan ────────────────────
  function renderX1SsLotCards() {
    const box = document.getElementById('x1-say-sinh-day-cards');
    if (!box) return;
    const recs = (state.xuong1SaySinhRecords || []).slice()
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    if (!recs.length) {
      box.innerHTML = '<div class="x2-day-card x2-day-card-empty"><i data-lucide="flame-kindling"></i><div>Chưa có lô sấy sinh nào.<br>Chọn một hoặc nhiều phiếu đầu vào ở form trên rồi ghi chu kỳ sấy.</div></div>';
      initLucide();
      return;
    }
    let html = '';
    let accentIdx = 0;
    for (const r of recs) {
      const accent = X1_SS_CARD_ACCENTS[accentIdx % X1_SS_CARD_ACCENTS.length];
      accentIdx += 1;
      const d = x1SaySinhDisplay(r);
      const cycles = x1SsCyclesOf(r);
      const qc = d.qcStatus;
      const qcCls = qc === 'pass' ? 'is-pass' : qc === 'fail' ? 'is-fail' : 'is-pending';
      const qcTxt = qc === 'pass' ? 'Đạt' : qc === 'fail' ? 'Không đạt' : 'Chờ QC';
      // Dòng thời gian từng lần sấy
      let tl = '';
      cycles.forEach((c, i) => {
        const rate = i + 1 <= 2 ? X1_SS_SULFUR_RATE_1_2 : X1_SS_SULFUR_RATE_3_4;
        tl += '<div class="x1-ss-tl-row">'
          + '<span class="x1-ss-tl-num">Lần ' + (i + 1) + '</span>'
          + '<span class="x1-ss-tl-when"><i data-lucide="clock"></i> ' + x1SsFmtDateTime(x1SsCycleDateOf(r, c, i), c.hour) + '</span>'
          + '<span class="x1-ss-tl-lh">' + fmtKg(Number(c.sulfurQty) || 0) + ' kg lưu huỳnh <em>(' + fmtRatio(rate) + ' kg/tấn)</em></span>'
          + '</div>';
      });
      // Dòng ⏰ lần kế tiếp (chỉ khi lô còn hàng và chưa Đạt)
      let next = '';
      if (d.remaining > 0 && qc !== 'pass' && cycles.length) {
        const lastC = cycles[cycles.length - 1];
        const nd = x1SsAddDays(x1SsCycleDateOf(r, lastC, cycles.length - 1), 1);
        const nh = lastC.hour || X1_SS_DEFAULT_HOUR;
        const hint = x1SsSulfurHint(d.qty, cycles.length + 1);
        next = '<div class="x1-ss-tl-next" title="Sau lần sấy cuối 24 giờ cần đi kiểm tra lô và bổ lưu huỳnh cho lần sấy kế tiếp">'
          + '<i data-lucide="alarm-clock"></i> Lần kế tiếp: <strong>' + x1SsFmtDateTime(nd, nh) + '</strong>'
          + ' — kiểm tra & bổ lưu huỳnh ~' + fmtKg(hint.suggested) + ' kg (' + fmtRatio(hint.rate) + ' kg/tấn)</div>';
      } else if (d.remaining <= 0) {
        next = '<div class="x1-ss-tl-next is-done" title="Lô đã Bốc hết — chỉ còn chờ QC nghiệm thu"><i data-lucide="check-circle-2"></i> Đã Bốc hết — chờ QC nghiệm thu</div>';
      }
      const srcTxt = d.sources.length
        ? d.sources.map(s => '<div><strong>' + escapeHTML(s.materialType || 'Vầu/nứa') + '</strong> · NCC ' + escapeHTML(s.supplier || '—') + ' · ' + (s.date ? formatDateDDMMYY(s.date) : '—') + ' · ' + fmtKg(s.qty) + ' kg</div>').join('')
        : '<div><strong>' + escapeHTML(d.srcType || 'Vầu/nứa') + '</strong> · NCC ' + escapeHTML(d.srcSupplier || '—') + ' · ' + fmtKg(d.qty) + ' kg</div>';
      // Thu gọn dòng thời gian: điện thoại mặc định ĐÓNG, máy tính mặc định MỞ (nhớ lựa chọn tay)
      const tlOpen = x1SsTlState.get(r.id) || (x1SsTlDefaultOpen() ? 'open' : 'closed');
      html += '<div class="x1-ss-lot-card' + (tlOpen === 'closed' ? ' is-closed' : '') + '" id="x1-ss-card-' + escapeHTML(r.id) + '" style="border-left-color:' + accent + ';">'
        + '<div class="x1-ss-lot-head">'
        + '<span class="x1-ss-accent-dot" style="background:' + accent + '" aria-hidden="true" title="Màu phân biệt thẻ lô"></span>'
        + '<span class="x1-ss-code" title="Mã lô — sấy lần đầu ' + formatDateDDMMYY(d.date) + '" data-x1-ss-code="' + escapeHTML(r.id) + '">' + escapeHTML(d.code || '—') + '</span>'
        + '<button class="btn btn-icon btn-outline btn-xs" title="Sửa mã lô" data-x1-ss-edit-code="' + escapeHTML(r.id) + '" data-perm="x1"><i data-lucide="pencil"></i></button>'
        + '<input type="text" class="x1-ss-code-inline" data-x1-ss-code-input="' + escapeHTML(r.id) + '" data-orig="' + escapeHTML(d.code || '') + '" value="' + escapeHTML(d.code || '') + '" maxlength="10" style="display:none;">'
        + '<span class="x1-ss-qc-chip ' + qcCls + '">' + qcTxt + '</span>'
        + '<span class="x1-ss-day-chip" title="Tuổi lô tính từ lần sấy đầu tiên">' + d.days + ' ngày</span>'
        + '<span class="x1-ss-lot-tools">'
        + '<select class="x1-ss-qc ' + qcCls + '" data-x1-say-sinh-qc="' + escapeHTML(r.id) + '" data-perm="x1" aria-label="Đánh giá QC cho lô ' + escapeHTML(d.code || '') + '">'
        + '<option value="pending"' + (qc === 'pending' ? ' selected' : '') + '>Chờ QC</option>'
        + '<option value="pass"' + (qc === 'pass' ? ' selected' : '') + '>Đạt</option>'
        + '<option value="fail"' + (qc === 'fail' ? ' selected' : '') + '>Không đạt</option>'
        + '</select>'
        + '<button class="btn btn-icon btn-outline" title="Sửa" data-x1-say-sinh-edit="' + escapeHTML(r.id) + '" data-perm="x1"><i data-lucide="pencil"></i></button>'
        + '<button class="btn btn-icon btn-danger" title="Xóa" data-x1-say-sinh-delete="' + escapeHTML(r.id) + '" data-perm="x1"><i data-lucide="trash-2"></i></button>'
        + '</span></div>'
        + '<div class="x1-ss-lot-src" title="Phiếu đầu vào · ' + escapeHTML(d.srcRoute) + '">' + srcTxt
        + '<span class="x2-row-note">' + escapeHTML(d.srcRoute) + ' · Còn chưa Bốc <strong>' + fmtKg(d.remaining) + ' kg</strong></span></div>'
        + '<button type="button" class="x1-ss-tl-toggle" data-x1-ss-toggle="' + escapeHTML(r.id) + '" aria-expanded="' + (tlOpen === 'open' ? 'true' : 'false') + '" title="Thu gọn / xổ ra dòng thời gian từng lần sấy">'
        + (tlOpen === 'closed' ? '<i data-lucide="chevron-down"></i> Xem ' : '<i data-lucide="chevron-up"></i> Ẩn ') + cycles.length + ' lần sấy</button>'
        + '<div class="x1-ss-timeline">' + tl + next + '</div>'
        + '</div>';
    }
    box.innerHTML = html;
    initLucide();
  }
  // ── Người + giờ HC/TC của 1 NGÀY (SỐNG từ Bảng bố trí; mất → snapshot) ──
  function x1SsDayMetaOf(date) {
    const live = x1SaySinhAssignmentsOf(date);
    if (live.length) {
      const split = sumPosHoursSplitX1(live, date);
      return { rows: x1WorkerRows({ worker: '', workTime: '' }, live), hc: split.hc, tc: split.tc };
    }
    // SNAPSHOT: chu kỳ sấy tiếp có lưu người (từ 11/2026) hoặc lô có r.date trùng ngày
    const cands = [];
    (state.xuong1SaySinhRecords || []).forEach(r => {
      if (String(r.date || '') === date && r.worker) cands.push(r);
      x1SsCyclesOf(r).forEach(c => { if (String(c.date || '') === date && c.worker) cands.push(c); });
    });
    const src = cands[0] || null;
    if (src) {
      return { rows: x1WorkerRows(src, []), hc: src.workHoursHC != null ? Number(src.workHoursHC) : null, tc: src.workHoursTC != null ? Number(src.workHoursTC) : null };
    }
    return { rows: [], hc: null, tc: null };
  }
  // ── CHẾ ĐỘ BÁO CÁO THEO NGÀY: công nhân làm ngày nào, thế nào ──
  function renderX1SsDayReport() {
    const box = document.getElementById('x1-say-sinh-day-cards');
    const countEl = document.getElementById('x1-say-sinh-table-count');
    if (!box) return;
    // Dựng danh sách lượt = mỗi CHU KỲ 1 mục (ngày thực tế · lô · lần thứ mấy)
    const items = [];
    (state.xuong1SaySinhRecords || []).forEach(r => {
      const cycles = x1SsCyclesOf(r);
      cycles.forEach((c, i) => {
        items.push({ date: x1SsCycleDateOf(r, c, i), lot: r, idx: i, hour: c.hour, sulfurQty: Number(c.sulfurQty) || 0 });
      });
    });
    if (!items.length) {
      box.innerHTML = '<div class="x2-day-card x2-day-card-empty"><i data-lucide="calendar-days"></i><div>Chưa có chu kỳ sấy nào để lập báo cáo theo ngày.</div></div>';
      if (countEl) countEl.textContent = '';
      initLucide();
      return;
    }
    const groups = new Map();
    items.forEach(it => { if (!groups.has(it.date)) groups.set(it.date, []); groups.get(it.date).push(it); });
    const dates = [...groups.keys()].sort((a, b) => String(b).localeCompare(String(a)));
    if (countEl) countEl.textContent = dates.length + ' ngày';
    let html = '';
    for (const date of dates) {
      const list = groups.get(date);
      const meta = x1SsDayMetaOf(date);
      // Sản lượng ngày = KL các lô có lần sấy ĐẦU trong ngày (lần sấy tiếp không cộng lại — tránh đếm trùng)
      const newKg = list.filter(it => it.idx === 0).reduce((s, it) => s + (Number(it.lot.qty) || 0), 0);
      const repeatKg = list.filter(it => it.idx > 0).reduce((s, it) => s + (Number(it.lot.qty) || 0), 0);
      const hours = (meta.hc != null || meta.tc != null) ? (Number(meta.hc) || 0) + (Number(meta.tc) || 0) : 0;
      const incH = stageIncidentOf('x1saysinh', date);
      const hoursEff = stageEffHours('x1saysinh', date, hours);
      const cap = (newKg + repeatKg) > 0 && hoursEff > 0 ? (newKg + repeatKg) / hoursEff : null;
      const newRate = x1RateOf(date, 'saySinhNew');
      const repeatRate = x1RateOf(date, 'saySinhRepeat');
      let eff = null;
      if (hoursEff > 0) {
        const needHours = (newKg > 0 && newRate > 0 ? newKg / newRate : 0)
          + (repeatKg > 0 && repeatRate > 0 ? repeatKg / repeatRate : 0);
        if (needHours > 0) eff = (needHours / hoursEff) * 100;
      }
      const effTxt = eff == null ? '<em style="color:var(--text-muted);">—</em>'
        : '<strong style="color:' + (eff >= 100 ? '#16a34a' : eff >= 70 ? '#0f766e' : '#b45309') + ';">' + fmtRatio(eff) + '%</strong>';
      const hcTxt = meta.hc != null ? fmtRatio(meta.hc) : '—';
      const tcTxt = meta.tc != null ? fmtRatio(meta.tc) : '—';
      const rows0 = (meta.rows || []).filter(x => x.name);
      const main = rows0.length ? escapeHTML(rows0[0].name) + (rows0[0].time ? ' (' + escapeHTML(rows0[0].time) + ')' : '') : '';
      const more = rows0.length > 1
        ? '<em class="x2-day-cutters-more" title="Người khác cùng ngày: ' + escapeHTML(rows0.slice(1).map(x => x.name + (x.time ? ' (' + x.time + ')' : '')).join(', ')) + '">+' + (rows0.length - 1) + ' người khác</em>' : '';
      const rowsHtml = list.map(it => {
        const d = x1SaySinhDisplay(it.lot);
        const rate = it.idx + 1 <= 2 ? X1_SS_SULFUR_RATE_1_2 : X1_SS_SULFUR_RATE_3_4;
        return '<tr class="x2-day-row">'
          + '<td><span class="x1-ss-code">' + escapeHTML(d.code || '—') + '</span></td>'
          + '<td>Lần ' + (it.idx + 1) + (it.idx === 0 ? ' <em style="color:var(--text-muted);">(sấy mới)</em>' : '') + '</td>'
          + '<td>' + x1SsFmtDateTime(date, it.hour) + '</td>'
          + '<td class="text-right">' + (it.idx === 0 ? fmtKg(Number(it.lot.qty) || 0) : '<span style="color:var(--text-muted);">—</span>') + '</td>'
          + '<td class="text-right">' + fmtKg(it.sulfurQty) + '</td>'
          + '<td class="text-right">' + fmtRatio(rate) + '</td>'
          + '</tr>';
      }).join('');
      html += '<div class="x2-day-card">'
        + '<div class="x2-day-head">'
        + '<span class="x2-day-date"><i data-lucide="calendar-days"></i> ' + formatDateDDMMYY(date) + '</span>'
        + '<span class="x2-day-cutters" title="Người sấy tự động từ Bảng bố trí Nhân Sự (bộ phận Xưởng 1)"><i data-lucide="users"></i> ' + (main || '<em style="color:var(--text-muted);">chưa bố trí người sấy</em>') + more + '</span>'
        + '<span class="x2-day-hours" title="Tổng giờ làm vị trí này trong ngày (từ tab Nhân Sự), tách giờ hành chính (HC) / tăng ca (TC)">Giờ làm: <span class="x2-hours-hc">' + hcTxt + 'h HC</span><span class="x2-hours-tc">' + tcTxt + 'h TC</span></span>'
        + '<span class="x2-day-cap" data-flag-show="see.perf.cap" title="Công suất = tổng KL SẤY MỚI (' + fmtKg(newKg) + ' kg) + SẤY LẠI (' + fmtKg(repeatKg) + ' kg) ÷ giờ hiệu dụng (' + fmtRatio(hoursEff) + ' h' + (incH > 0 ? ' — đã TRỪ ' + fmtGio(incH) + 'h sự cố' : '') + ')">Công suất thực tế: <strong>' + (cap != null ? fmtKg(cap) + ' kg/h' : '—') + '</strong></span>'
        + '<span class="x2-day-eff" data-flag-show="see.perf.eff" title="Hiệu suất = Công suất thực tế ÷ Định mức tháng ' + Number(String(date).slice(5)) + ' (' + ((newRate || repeatRate) ? fmtKg(newRate || repeatRate) + ' kg/h' : 'chưa đặt') + ')">Hiệu suất: <strong>' + effTxt + '</strong></span>'
        + stageIncidentInputHtml('x1saysinh', date)
        + '</div>'
        + shiftBreakdownHtml({ date, incHours: incH, shiftMeta: shiftMetaOf('Xưởng 1'), sections: [{ label: 'Người sấy', groups: shiftGroupsForX1(date, isX1SaySinhPos), qty: newKg + repeatKg, unit: 'kg/h', rate: newRate || repeatRate, incHours: incH }] })
        + '<table class="data-table x2-day-table">'
        + '<thead><tr><th>Mã lô</th><th>Lần thứ</th><th>Giờ sấy</th><th class="text-right">KL lô (kg)</th><th class="text-right">Lưu huỳnh (kg)</th><th class="text-right">Tỉ lệ (kg/tấn)</th></tr></thead>'
        + '<tbody>' + rowsHtml + '</tbody>'
        + '</table></div>';
    }
    box.innerHTML = html;
    initLucide();
  }
  // ── DISPATCH + NÚT CHUYỂN (2 nút ở đầu VÙNG ③ — cạnh bộ đếm) ──
  function renderX1SsHistory() {
    if (!state.x1SsViewMode) state.x1SsViewMode = loadX1SsView();
    const mode = state.x1SsViewMode;
    document.querySelectorAll('.x1-ss-view-btn').forEach(b => {
      const on = b.getAttribute('data-view') === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const countEl = document.getElementById('x1-say-sinh-table-count');
    if (countEl && mode === 'card') countEl.textContent = (state.xuong1SaySinhRecords || []).length ? state.xuong1SaySinhRecords.length + ' lô' : '';
    if (mode === 'day') renderX1SsDayReport(); else renderX1SsLotCards();
  }
  function setX1SsViewMode(mode) {
    state.x1SsViewMode = mode === 'day' ? 'day' : 'card';
    saveX1SsView(state.x1SsViewMode);
    renderX1SsHistory();
  }



  // ── BANNER CẢNH BÁO TRÊN CÙNG THẺ: quá hạn · sắp đến giờ · đã Đạt chờ Bốc ──
  function x1SsNextCheckOf(r) {
    const cycles = x1SsCyclesOf(r);
    if (!cycles.length) return null;
    const lastC = cycles[cycles.length - 1];
    const nd = x1SsAddDays(x1SsCycleDateOf(r, lastC, cycles.length - 1), 1);
    return { date: nd, hour: lastC.hour || X1_SS_DEFAULT_HOUR };
  }
  // Phân loại cần xử lý của 1 lô: 'over' quá hạn · 'soon' sắp đến giờ (≤3h) · 'qcpass' đã Đạt chờ Bốc
  function x1SsAlertKindOf(r) {
    const d = x1SaySinhDisplay(r);
    if (d.qcStatus === 'pass' && d.remaining > 0) return { kind: 'qcpass', label: 'Đã Đạt QC — chờ Bốc', when: '' };
    const nk = x1SsNextCheckOf(r);
    if (!nk) return null;
    const t = new Date(nk.date + 'T' + nk.hour + ':00');
    const diffH = (t.getTime() - Date.now()) / 3600000;
    if (diffH <= 0) return { kind: 'over', label: 'QUÁ HẠN ' + fmtGio(-diffH) + 'h', when: x1SsFmtDateTime(nk.date, nk.hour) };
    if (diffH <= 3) return { kind: 'soon', label: 'Sắp đến giờ', when: x1SsFmtDateTime(nk.date, nk.hour) };
    return null;
  }
  function renderX1SsAlertBanner() {
    const box = document.getElementById('x1-ss-alert-banner');
    if (!box) return;
    const recs = (state.xuong1SaySinhRecords || []).filter(r => x1SaySinhRemainingOf(r, null) > 0);
    const alerts = recs.map(r => ({ r, a: x1SsAlertKindOf(r) })).filter(x => x.a);
    if (!alerts.length) { box.hidden = true; box.innerHTML = ''; return; }
    const over = alerts.filter(x => x.a.kind === 'over');
    const soon = alerts.filter(x => x.a.kind === 'soon');
    const qcp = alerts.filter(x => x.a.kind === 'qcpass');
    const parts = [];
    if (over.length) parts.push('🔴 <strong>' + over.length + ' lô QUÁ HẠN</strong> sấy tiếp (' + over.slice(0, 3).map(x => escapeHTML(x.r.code || '—')).join(', ') + (over.length > 3 ? '…' : '') + ')');
    if (soon.length) parts.push('⏰ ' + soon.length + ' lô <strong>sắp đến giờ</strong> (' + soon.slice(0, 3).map(x => escapeHTML(x.r.code || '—') + ' ' + x.a.when).join(', ') + (soon.length > 3 ? '…' : '') + ')');
    if (qcp.length) parts.push('📦 ' + qcp.length + ' lô <strong>đã Đạt QC</strong> — chờ Bốc (' + qcp.slice(0, 3).map(x => escapeHTML(x.r.code || '—')).join(', ') + (qcp.length > 3 ? '…' : '') + ')');
    const text = parts.join(' &nbsp;·&nbsp; ');
    const marq = alerts.length >= 2;
    box.className = 'x1-ss-alert-banner' + (over.length ? ' is-over' : ' is-soon');
    box.hidden = false;
    box.innerHTML = '<i data-lucide="bell-ring"></i>'
      + '<span class="x1-ss-alert-text' + (marq ? ' is-marquee' : '') + '"><span class="x1-ss-marq">' + text + (marq ? ' &nbsp;·&nbsp; ' + text : '') + '</span></span>'
      + '<span class="x1-ss-alert-count">' + alerts.length + '</span>';
    initLucide();
  }
  // ── POPUP NHẬP LIỆU DÙNG CHUNG (2 nút to + nút Sửa trên Thẻ Lô) ──
  const X1_SS_TITLES = { new: 'Tạo Lô Sấy Lần Đầu', repeat: 'Sấy Tiếp Lô Đã Có', edit: 'Sửa Lượt Sấy Sinh' };
  function x1SsSetGroupHidden(el, hidden) {
    if (!el) return;
    el.hidden = hidden;
    el.style.display = hidden ? 'none' : '';
  }
  // mode: 'new' (Tạo lô lần đầu) | 'repeat' (Sấy tiếp) | 'edit' (Sửa từ Thẻ Lô)
  function x1SsOpenInputModal(mode) {
    const ov = document.getElementById('modal-x1-ss-input');
    if (!ov) return;
    if (mode !== 'edit') resetX1SaySinhForm(); // form sạch trước khi mở (riêng 'edit' giữ dữ liệu prefill)
    if (mode !== 'edit') x1SsResetManualTracking();
    const title = document.getElementById('x1-ss-input-title');
    if (title) title.textContent = X1_SS_TITLES[mode] || X1_SS_TITLES.new;
    x1SsSetGroupHidden(document.getElementById('x1-ss-src-group'), mode === 'repeat');
    x1SsSetGroupHidden(document.getElementById('x1-ss-repeat-group'), mode !== 'repeat');
    x1SsSetGroupHidden(document.getElementById('x1-say-sinh-allocations'), mode === 'repeat');
    if (mode === 'repeat') x1SaySinhSyncLinked(true); // tự gợi ý ngày/giờ/lưu huỳnh theo lô
    x1SsUpdateSulfurHint(); // điền sẵn dòng gợi ý lưu huỳnh (không để icon ⓘ đứng trống)
    syncX1EditBanner('x1-say-sinh');
    ov.classList.add('show');
    initLucide();
  }
  function x1SsCloseInputModal() {
    const ov = document.getElementById('modal-x1-ss-input');
    if (ov && ov.classList.contains('show')) ov.classList.remove('show');
  }
  // ── THU GỌN DÒNG THỜI GIAN TRÊN THẺ LÔ (điện thoại mặc định thu gọn) ──
  const x1SsTlState = new Map(); // id lô → 'open' | 'closed' (lựa chọn tay của người dùng)
  function x1SsTlDefaultOpen() {
    try { return !(window.innerWidth <= 639); } catch (e) { return true; }
  }
  function x1SsToggleTimeline(id) {
    const cur = x1SsTlState.get(id) || (x1SsTlDefaultOpen() ? 'open' : 'closed');
    const next = cur === 'open' ? 'closed' : 'open';
    x1SsTlState.set(id, next);
    const card = document.getElementById('x1-ss-card-' + id);
    if (!card) return;
    card.classList.toggle('is-closed', next === 'closed');
    const btn = card.querySelector('.x1-ss-tl-toggle');
    if (btn) {
      const lot = (state.xuong1SaySinhRecords || []).find(r => r.id === id);
      const n = lot ? x1SsCyclesOf(lot).length : 0;
      btn.innerHTML = (next === 'closed' ? '<i data-lucide="chevron-down"></i> Xem ' : '<i data-lucide="chevron-up"></i> Ẩn ') + n + ' lần sấy';
      btn.setAttribute('aria-expanded', next === 'open' ? 'true' : 'false');
      initLucide();
    }
  }

  // ═════════════════════════════════════════════════════════════
  // THẺ 3 — BỐC (x1-boc-card) · nguồn = lượt SẤY SINH
  // ═════════════════════════════════════════════════════════════
  function x1BocSourceOptions() {
    const editing = state.x1BocEditId
      ? (state.xuong1BocRecords || []).find(r => r.id === state.x1BocEditId) : null;
    return (state.xuong1SaySinhRecords || [])
      .filter(s => {
        const rest = x1SaySinhRemainingOf(s, editing ? editing.id : null);
        return rest > 0 || (editing && s.id === editing.saySinhId);
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  function x1BocPending() {
    return (state.xuong1SaySinhRecords || []).filter(s => x1SaySinhRemainingOf(s, null) > 0);
  }

  function loadXuong1Boc() {
    const raw = localStorage.getItem(STORAGE_KEY_XUONG1_BOC);
    if (raw) {
      try { const a = JSON.parse(raw); state.xuong1BocRecords = Array.isArray(a) ? a : []; }
      catch (e) { state.xuong1BocRecords = []; }
    } else state.xuong1BocRecords = [];
  }
  function saveXuong1Boc() {
    try { localStorage.setItem(STORAGE_KEY_XUONG1_BOC, JSON.stringify(state.xuong1BocRecords || [])); }
    catch (err) { showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error'); }
    logDataChange(['xuong1BocRecords']);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }

  function x1BocDisplay(r) {
    const src = (state.xuong1SaySinhRecords || []).find(s => s.id === r.saySinhId) || null;
    const cd = src ? (state.xuong1CatOngRecords || []).find(c => c.id === src.catOngId) : null;
    const cdisp = cd ? x1CatOngDisplay(cd) : null;
    const live = x1BocAssignmentsOf(r.date || '');
    const hours = live.length ? sumPosHoursSplitX1(live, r.date || '') : null;
    return {
      date: r.date || '',
      // Nguồn: lượt Cắt Ống (sống) → không có thì snapshot của Sấy Sinh
      // (lượt sấy THẲNG không có catOngId → dùng srcType snapshot của nó)
      srcType: cdisp ? cdisp.materialType : (src ? (src.srcType || '') : (r.srcType || '')),
      srcSupplier: cdisp ? cdisp.supplier : (src ? (src.srcSupplier || '') : (r.srcSupplier || '')),
      srcSayDate: src ? src.date : (r.srcSayDate || ''),
      srcRest: src ? x1SaySinhRemainingOf(src, null) : 0,
      // Mã lô Sấy Sinh nguồn + đếm ngày (19/10/2026)
      srcCode: src ? String(src.code || '') : '',
      srcDays: src ? x1SsDaysOf(src) : null,
      srcQcStatus: src ? x1SsQcStatusOf(src) : 'pending',
      qty: Number(r.qty) || 0,
      note: r.note || '',
      workerRows: x1WorkerRows(r, live),
      workHours: hours ? hours.hc + hours.tc : (Number(r.workHours) || 0),
      workHoursHC: hours ? hours.hc : (r.workHoursHC != null ? Number(r.workHoursHC) : null),
      workHoursTC: hours ? hours.tc : (r.workHoursTC != null ? Number(r.workHoursTC) : null)
    };
  }

  function fillX1BocOptions() {
    const sel = document.getElementById('x1-boc-source');
    if (!sel) return;
    const list = x1BocSourceOptions();
    const html = list.length
      ? list.map(s => {
          const ss = (state.xuong1CatOngRecords || []).find(c => c.id === s.catOngId);
          const cd = ss ? x1CatOngDisplay(ss) : null;
          const rest = x1SaySinhRemainingOf(s, state.x1BocEditId || null);
          const days = x1SsDaysOf(s);
          const supplier = cd ? cd.supplier : (s.srcSupplier || '—');
          const materialType = cd ? cd.materialType : (s.srcType || 'Vầu/nứa');
          const qc = x1SsQcStatusOf(s) === 'pass' ? 'QC Đạt'
            : x1SsQcStatusOf(s) === 'fail' ? 'QC Không đạt' : 'Chờ QC';
          return `<option value="${escapeHTML(s.id)}">[${escapeHTML(s.code || '—')}] · NCC ${escapeHTML(supplier)} · ${escapeHTML(materialType)} · Sấy Sinh ${formatDateDDMMYY(s.date)} · ${days} ngày sấy sinh · ${qc} · Tồn ${fmtKg(rest)} kg</option>`;
        }).join('')
      : `<option value="">— Hết lượt Sấy Sinh chờ bốc —</option>`;
    setX2SelectOptions(sel, html);   // giữ lượt đang chọn khi thẻ được vẽ lại
    if (!sel.value && list.length) sel.value = list[0].id;
    // Ô KL Bốc: chỉ tự điền khi ĐANG TRỐNG (vẽ lại thẻ không xoá số đã nhập)
    const qtyEl = document.getElementById('x1-boc-qty');
    x1BocSyncLinked(!qtyEl || String(qtyEl.value == null ? '' : qtyEl.value).trim() === '');
  }
  function x1BocSyncLinked(autoFill) {
    const sel = document.getElementById('x1-boc-source');
    const src = (state.xuong1SaySinhRecords || []).find(s => s.id === (sel ? sel.value : '')) || null;
    const rest = src ? x1SaySinhRemainingOf(src, state.x1BocEditId || null) : 0;
    const dateEl = document.getElementById('x1-boc-date');
    if (autoFill && dateEl && !dateEl.value && src && src.date) dateEl.value = src.date;
    const qtyEl = document.getElementById('x1-boc-qty');
    if (autoFill && qtyEl && rest > 0) qtyEl.value = String(Math.round(rest));
    x1BocCalc();
  }
  function x1BocCalc() {
    const box = document.getElementById('x1-boc-calc');
    if (!box) return;
    const sel = document.getElementById('x1-boc-source');
    const src = (state.xuong1SaySinhRecords || []).find(s => s.id === (sel ? sel.value : '')) || null;
    const rest = src ? x1SaySinhRemainingOf(src, state.x1BocEditId || null) : 0;
    const qty = Number((document.getElementById('x1-boc-qty') || {}).value) || 0;
    const over = qty > rest + 1e-9;
    box.innerHTML = `
      <span>Còn chưa bốc: <strong>${fmtKg(rest)} kg</strong></span>
      <span>Lượt này: <strong style="color:${over ? '#dc2626' : 'inherit'};">${fmtKg(qty)} kg</strong></span>
      <span>Sau lượt: <strong>${fmtKg(Math.max(0, rest - qty))} kg</strong></span>`;
  }
  function handleX1BocSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const sel = document.getElementById('x1-boc-source');
    const saySinhId = sel ? sel.value : '';
    const src = (state.xuong1SaySinhRecords || []).find(s => s.id === saySinhId) || null;
    if (!src) { showToast('Chưa chọn lượt Sấy Sinh làm nguồn!', 'error'); return; }
    const dateEl = document.getElementById('x1-boc-date');
    const dateVal = (dateEl && dateEl.value) || '';
    if (!dateVal) { showToast('Ngày bốc không được để trống!', 'error'); return; }
    const qty = Number((document.getElementById('x1-boc-qty') || {}).value) || 0;
    if (qty <= 0) { showToast('KL bốc phải lớn hơn 0!', 'error'); return; }
    const rest = x1SaySinhRemainingOf(src, state.x1BocEditId || null);
    if (qty > rest + 1e-9) {
      showToast(`KL bốc (${fmtKg(qty)} kg) vượt phần còn chưa bốc (${fmtKg(rest)} kg) — kiểm tra lại!`, 'error'); return;
    }
    const catOng = (state.xuong1CatOngRecords || []).find(c => c.id === src.catOngId) || null;
    const cd = catOng ? x1CatOngDisplay(catOng) : null;
    const note = (((document.getElementById('x1-boc-note') || {}).value) || '').trim();
    const snap = x1Snapshot(dateVal, x1BocAssignmentsOf(dateVal));
    const payload = {
      saySinhId,
      lotCode: src.code || '',
      srcLotCode: src.code || '',
      // Ưu tiên lượt Cắt Ống (sống); sấy thẳng → snapshot của lượt Sấy Sinh
      srcType: cd ? cd.materialType : (src.srcType || ''),
      srcSupplier: cd ? cd.supplier : (src.srcSupplier || ''),
      srcSayDate: src.date,
      date: dateVal, qty,
      worker: snap.names, workTime: snap.timeStr,
      workHours: snap.hours, workHoursHC: snap.hc, workHoursTC: snap.tc,
      note
    };
    if (state.x1BocEditId) {
      const rec = (state.xuong1BocRecords || []).find(r => r.id === state.x1BocEditId);
      if (!rec) { showToast('Không tìm thấy lượt bốc cần sửa!', 'error'); return; }
      Object.assign(rec, payload, { updatedAt: new Date().toISOString() });
      saveXuong1Boc();
      showToast('Đã cập nhật lượt bốc!', 'success');
    } else {
      (state.xuong1BocRecords = state.xuong1BocRecords || []).push({
        id: 'x1boc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        ...payload,
        createdAt: new Date().toISOString()
      });
      saveXuong1Boc();
      showToast('Đã ghi lượt bốc!', 'success');
    }
    resetX1BocForm();
    renderX1BocCard();
  }

  function editX1Boc(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1BocRecords || []).find(r => r.id === id);
    if (!rec) return;
    state.x1BocEditId = id;
    fillX1BocOptions();
    const sel = document.getElementById('x1-boc-source');
    if (sel) sel.value = rec.saySinhId || '';
    const d = document.getElementById('x1-boc-date');
    if (d) d.value = rec.date || '';
    const q = document.getElementById('x1-boc-qty');
    if (q) q.value = (rec.qty ?? '') === '' ? '' : String(rec.qty);
    const note = document.getElementById('x1-boc-note');
    if (note) note.value = rec.note || '';
    x1BocSyncLinked(false);
    syncX1EditBanner('x1-boc');
    document.getElementById('x1-boc-card')?.scrollIntoView({ block: 'nearest' });
  }

  function deleteX1Boc(id) {
    if (!requireEditPermission()) return;
    const rec = (state.xuong1BocRecords || []).find(r => r.id === id);
    if (!rec) return;
    if (!confirm(`Xóa lượt bốc ngày ${formatDateDDMMYY(rec.date)}?`)) return;
    trackDeleted('xuong1BocRecords', id);
    state.xuong1BocRecords = (state.xuong1BocRecords || []).filter(r => r.id !== id);
    if (state.x1BocEditId === id) resetX1BocForm();
    saveXuong1Boc();
    renderX1BocCard();
    showToast('Đã xóa lượt bốc!', 'success');
  }

  function resetX1BocForm() {
    const f = document.getElementById('x1-boc-form');
    // GIỮ nguồn đang chọn qua form.reset() — xem x1ResetKeepingSelect
    x1ResetKeepingSelect(f, 'x1-boc-source');
    state.x1BocEditId = null;
    fillX1BocOptions();
    syncX1EditBanner('x1-boc');
  }
  function renderX1BocCard() {
    // Mã lô Sấy Sinh nguồn (cấp cho lô cũ nếu chưa có)
    ensureX1SaySinhCodes(true);
    fillX1BocOptions();
    renderX1BocStockBar();
    renderX1BocStats();
    renderX1BocTable();
    syncX1EditBanner('x1-boc');
    updateXuong2CardCounts();
  }
  function renderX1BocStockBar() {
    const bar = document.getElementById('x1-boc-stock-bar');
    if (!bar) return;
    const pend = x1BocPending();
    const totalW = pend.reduce((s, x) => s + x1SaySinhRemainingOf(x, null), 0);
    bar.innerHTML = pend.length
      ? `<span class="x2-stock-title" title="Tổng phần đã sấy CHƯA bốc"><i data-lucide="boxes"></i> Tồn chờ bốc: <strong>${pend.length} lượt · ${fmtKg(totalW)} kg</strong></span>`
      : `<span class="x2-stock-title"><i data-lucide="check-circle-2"></i> Tồn chờ bốc: <strong>Hết tồn</strong></span>`;
    initLucide();
  }
  function renderX1BocStats() {
    const box = document.getElementById('x1-boc-stats');
    if (!box) return;
    const disp = (state.xuong1BocRecords || []).map(x1BocDisplay);
    const total = disp.reduce((s, d) => s + d.qty, 0);
    const pend = x1BocPending().reduce((s, x) => s + x1SaySinhRemainingOf(x, null), 0);
    box.innerHTML = `
      <div class="material-stat"><span class="material-stat-value">${disp.length}</span><span class="material-stat-label">Lượt bốc</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(total)}</span><span class="material-stat-label">Tổng KL bốc (kg)</span></div>
      <div class="material-stat"><span class="material-stat-value">${fmtKg(pend)}</span><span class="material-stat-label">Còn chờ bốc (kg)</span></div>`;
  }
  function renderX1BocTable() {
    x1RenderDayCards({
      boxId: 'x1-boc-day-cards',
      countId: 'x1-boc-table-count',
      records: state.xuong1BocRecords || [],
      disp: x1BocDisplay,
      qtyOf: r => Number(r.qty) || 0,
      incKey: 'x1boc',
      rateKind: 'boc',
      shiftMatchPos: isX1BocPos,
      headName: 'Người bốc',
      emptyIcon: 'forklift',
      emptyText: 'Chưa có lượt bốc nào.<br>Chọn <strong>lượt Sấy Sinh</strong> ở form trên rồi bấm <strong>Lưu Lượt Bốc</strong>.',
      thead: `<th>Mã lô nguồn</th><th>Nguồn (lượt Sấy Sinh)</th><th>Nhà cung cấp</th><th>Ngày sấy</th>
              <th class="text-right">KL bốc</th><th class="text-right">Còn chưa bốc</th>
              <th>Ghi chú</th><th class="text-right">Thao tác</th>`,
      rowHtml: (r, d) => `
        <tr class="x2-day-row">
          <td>
            <span class="x1-ss-code">${escapeHTML(d.srcCode || '—')}</span>
            ${d.srcDays == null ? '' : `<div class="x1-ss-day-wrap"><span class="x1-ss-day-chip" title="Lô nguồn đã tồn ${d.srcDays} ngày">${d.srcDays} ngày</span><span class="x1-ss-qc ${d.srcQcStatus === 'pass' ? 'is-pass' : d.srcQcStatus === 'fail' ? 'is-fail' : 'is-pending'}">${d.srcQcStatus === 'pass' ? 'Đạt' : d.srcQcStatus === 'fail' ? 'Không đạt' : 'Chờ QC'}</span></div>`}
          </td>
          <td><strong>${escapeHTML(d.srcType || 'Vầu/nứa')}</strong></td>
          <td>${escapeHTML(d.srcSupplier || '—')}</td>
          <td>${d.srcSayDate ? formatDateDDMMYY(d.srcSayDate) : '—'}</td>
          <td class="text-right"><strong style="color:var(--primary);">${fmtKg(d.qty)}</strong></td>
          <td class="text-right">${fmtKg(d.srcRest)}</td>
          <td>${d.note ? `<div class="x2-row-note">${escapeHTML(d.note)}</div>` : '<span style="color:var(--text-muted);">—</span>'}</td>
          <td class="text-right">
            <button class="btn btn-icon btn-outline" title="Sửa" data-x1-boc-edit="${escapeHTML(r.id)}" data-perm="x1"><i data-lucide="pencil"></i></button>
            <button class="btn btn-icon btn-danger" title="Xóa" data-x1-boc-delete="${escapeHTML(r.id)}" data-perm="x1"><i data-lucide="trash-2"></i></button>
          </td>
        </tr>`
    });
  }

  // ═════════════════════════════════════════════════════════════
  // 5 SPEC CÔNG ĐOẠN ĐUÔI — KHUNG DÙNG CHUNG (Giai đoạn 2 · 05/10/2026)
  // ═════════════════════════════════════════════════════════════
  //   Lọc Ống ← Bốc · Cắt Mắt ← Lọc Ống · Bổ ← Đạt từ Lọc Ống + Cắt Mắt ·
  //   Phơi Sấy giữ dữ liệu cũ; Lọc Thanh/Bó Xô nhận nhiều lô Bổ đã phơi/sấy.
  //
  // Thay vì 5 bộ hàm gần giống nhau, mỗi công đoạn chỉ là 1 SPEC mô tả;
  // các hàm load/save/display/submit/render nhận `spec` và chạy chung.
  //
  // LƯỢT LƯU: { id, date, <srcField>, qtyIn, qtyOk, qtyLoai, srcType,
  //   srcSupplier, srcDate, worker, workTime, workHours, workHoursHC/TC, note }
  //   qtyIn  = khối lượng ĐEM XỬ LÝ trong lượt này (≤ phần CÒN LẠI của nguồn)
  //   qtyOk  = sản lượng ĐẠT sau công đoạn · qtyLoai = phần LOẠI
  //   qtyOk + qtyLoai ≤ qtyIn
  // ─── YÊU CẦU 12/10/2026 — LÔ ĐÃ QUA CẮT ỐNG BỎ QUA CẮT MẮT ────
  // Dòng chuẩn: Cắt Ống → Sấy Sinh → Bốc → Lọc Ống.
  // Lượt Lọc Ống sinh ra từ dòng này (= lô ĐÃ QUA CẮT ỐNG) sẽ KHÔNG hiện
  // ở ô chọn CẮT MẮT, mà hiện THẲM ở ô chọn BỔ (optgroup "Từ Lọc Ống —
  // bỏ qua Cắt Mắt"). Lượt Lọc Ống không truy được về Cắt Ống (dữ liệu
  // cũ / đứt link) vẫn đi đường cũ: Lọc Ống → Cắt Mắt → Bổ.
  function x1LocOngViaCutOng(lo) {
    if (!lo) return false;
    const boc = (state.xuong1BocRecords || []).find(r => r.id === lo.bocId);
    if (!boc) return false;
    const ss = (state.xuong1SaySinhRecords || []).find(r => r.id === boc.saySinhId);
    if (!ss) return false;
    return (state.xuong1CatOngRecords || []).some(r => r.id === ss.catOngId);
  }
  // TỒN của nguồn = sản lượng nguồn − Σ qtyIn các lượt liên kết
  // (đang SỬA 1 lượt → excludeId trả lại phần của chính nó; hết → tự ẩn).
  const X1_CHAIN_SPECS = [
    {
      key: 'locOng', prefix: 'loc-ong', cardId: 'x1-loc-ong-card',
      stateKey: 'xuong1LocOngRecords', storeKey: STORAGE_KEY_XUONG1_LOC_ONG,
      editKey: 'x1LocOngEditId', srcField: 'bocId', idPfx: 'x1lo',
      rateKind: 'locOng', incKey: 'x1locong',
      title: 'Lọc Ống', icon: 'list-filter',
      headName: 'Người lọc', srcName: 'Bốc',
      inLabel: 'KL ống đem lọc', okLabel: 'KL ống đạt', loaiLabel: 'KL sót mắt',
      unitWord: 'ống', statWord: 'Lượt lọc ống',
      srcRecords: () => state.xuong1BocRecords || [],
      srcOutputOf: r => Number(r.qty) || 0,
      posMatch: n => normPosName(n).includes('loc ong'),
      emptyIcon: 'list-filter',
      srcHint: 'Chỉ hiện lượt Bốc còn CHƯA lọc hết'
    },
    {
      key: 'catMat', prefix: 'cat-mat', cardId: 'x1-cat-mat-card',
      stateKey: 'xuong1CatMatRecords', storeKey: STORAGE_KEY_XUONG1_CAT_MAT,
      editKey: 'x1CatMatEditId', srcField: 'locOngId', idPfx: 'x1cm',
      rateKind: 'catMat', incKey: 'x1catmat',
      title: 'Cắt Mắt', icon: 'crop',
      headName: 'Người cắt', srcName: 'Lọc Ống',
      inLabel: 'KL đem cắt', okLabel: 'KL đạt', loaiLabel: 'KL mắt/ống loại',
      unitWord: 'ống', statWord: 'Lượt cắt mắt',
      srcRecords: () => state.xuong1LocOngRecords || [],
      srcOutputOf: r => Number(r.qtyLoai) || 0,
      posMatch: n => normPosName(n).includes('cat mat'),
      emptyIcon: 'crop',
      // Lô đã qua Cắt Ống giữ luồng bỏ qua Cắt Mắt, như các bản ghi cũ.
      srcVisible: s => !x1LocOngViaCutOng(s),
      srcEmptyNote: '— Lượt Lọc Ống đã QUA CẮT ỐNG hiện ở thẻ BỔ (bỏ qua Cắt Mắt) —',
      srcHint: 'Chỉ hiện lượt Lọc Ống còn KL sót mắt CHƯA cắt hết — lô qua Cắt Ống → thẻ Bổ'
    },
    {
      key: 'bo', prefix: 'bo', cardId: 'x1-bo-card',
      stateKey: 'xuong1BoRecords', storeKey: STORAGE_KEY_XUONG1_BO,
      editKey: 'x1BoEditId', srcField: 'catMatId', idPfx: 'x1bo',
      rateKind: 'bo', incKey: 'x1bo',
      title: 'Bổ', icon: 'split',
      headName: 'Người bổ', srcName: 'Cắt Mắt',
      inLabel: 'KL đem bổ', okLabel: 'KL bổ đạt', loaiLabel: 'KL loại',
      unitWord: 'ống', statWord: 'Lượt bổ',
      srcRecords: () => state.xuong1CatMatRecords || [],
      srcOutputOf: r => Number(r.qtyOk) || 0,
      posMatch: n => normPosName(n) === 'bo ong 1',
      emptyIcon: 'split',
      // Lượt Bổ chọn theo lô và phân bổ vào đầu ra của cả hai công đoạn.
      altSrcField: 'locOngId',
      altSrcRecords: () => state.xuong1LocOngRecords || [],
      altSrcName: 'Lọc Ống',
      altSrcVisible: s => x1LocOngViaCutOng(s),
      sourceGroups: x1BoSourceGroups,
      sourceRemainingOf: x1BoSourceRemainingOf,
      sourceGroupIdForRecord: x1BoSourceGroupIdForRecord,
      sourceGroupForRecord: x1BoSourceGroupForRecord,
      sourceAllocationsOf: x1BoAllocationsForQty,
      sourceGroupIdField: 'boSourceGroupId',
      sourceAllocationsField: 'sourceAllocations',
      autoFillQty: rest => rest,
      sourceGroupHeading: 'Theo lô: Lọc Ống + Cắt Mắt',
      sourceLabel: 'Ống Đạt từ Lọc Ống + Ống Đạt từ Cắt Mắt',
      sourceRouteOf: (r, group) => r.boSourceGroupId
        ? group.route
        : (r.locOngId ? 'Lọc Ống — bỏ qua Cắt Mắt' : 'Cắt Mắt'),
      srcEmptyNote: '— Chưa có Ống Đạt từ Lọc Ống hoặc Cắt Mắt chờ Bổ —',
      srcHint: 'Gom theo lô: Ống Đạt từ Lọc Ống + phần Ống Sót Mắt đã Cắt Mắt; Bổ một phần vẫn được'
    },
    {
      key: 'phoiSay', prefix: 'phoi-say', cardId: 'x1-phoi-say-card',
      stateKey: 'xuong1PhoiSayRecords', storeKey: STORAGE_KEY_XUONG1_PHOI_SAY,
      editKey: 'x1PhoiSayEditId', srcField: 'boId', idPfx: 'x1ps',
      rateKind: 'phoiSay', incKey: 'x1phoisay',
      title: 'Phơi Sấy', icon: 'sun',
      headName: 'Người phơi', srcName: 'Bổ',
      inLabel: 'KL đem phơi', okLabel: 'KL phơi đạt', loaiLabel: 'KL ẩm/mốc loại',
      unitWord: 'nan', statWord: 'Lượt phơi sấy',
      srcRecords: () => state.xuong1BoRecords || [],
      srcOutputOf: r => Number(r.qtyOk) || 0,
      posMatch: n => normPosName(n).includes('phoi say'),
      emptyIcon: 'sun',
      srcHint: 'Chỉ hiện lượt Bổ còn CHƯA phơi hết'
    },
    {
      key: 'locThanh', prefix: 'loc-thanh', cardId: 'x1-loc-thanh-card',
      stateKey: 'xuong1LocThanhRecords', storeKey: STORAGE_KEY_XUONG1_LOC_THANH,
      editKey: 'x1LocThanhEditId', srcField: 'boId', altSrcField: 'phoiSayId', idPfx: 'x1lt',
      rateKind: 'locThanh', incKey: 'x1locthanh',
      title: 'Lọc Thanh / Bó Xô', icon: 'package-check',
      headName: 'Người lọc', srcName: 'Bổ', altSrcName: 'Phơi Sấy (lượt cũ)',
      sourceLabel: 'Bổ Xưởng 1',
      altSrcGroupLabel: 'Lượt Phơi Sấy trong dữ liệu cũ',
      altSrcRoute: 'Phơi Sấy (bản ghi cũ)',
      inLabel: 'KL đem lọc/bó', okLabel: 'KL thành phẩm', loaiLabel: 'KL loại',
      unitWord: 'thanh', statWord: 'Lượt lọc thanh',
      srcRecords: () => state.xuong1BoRecords || [],
      altSrcRecords: () => state.xuong1PhoiSayRecords || [],
      altSrcVisible: () => false,
      srcOutputOf: r => Number(r.qtyOk) || 0,
      sourceRemainingOf: (src, excludeId) => x1LocThanhSourceRemainingOf(src, excludeId),
      posMatch: n => normPosName(n).includes('loc thanh'),
      emptyIcon: 'package-check',
      srcEmptyNote: '— Chưa có lượt Bổ Xưởng 1 còn chờ Lọc Thanh/Bó Xô —',
      srcHint: 'Chỉ hiện lượt Bổ còn lại sau Phơi Sấy và Lọc Thanh/Bó Xô'
    }
  ];
  function x1ChainSpec(cardId) { return X1_CHAIN_SPECS.find(s => s.cardId === cardId) || null; }
  function x1ChainSpecByKey(k) { return X1_CHAIN_SPECS.find(s => s.key === k) || null; }
  // VẼ LẠI THẺ XƯỞNG 1 theo id — trả về true nếu có.
  function renderX1CardOf(cardId) {
    if (cardId === 'x1-cat-ong-card') { renderX1CatOngCard(); return true; }
    if (cardId === 'x1-say-sinh-card') { renderX1SaySinhCard(); return true; }
    if (cardId === 'x1-boc-card') { renderX1BocCard(); return true; }
    if (cardId === 'x1-kho-card') { renderX1KhoCard(); return true; }
    if (cardId === 'x1-nan-plan-card') { renderX1NanPlanCard(); return true; }
    const spec = x1ChainSpec(cardId);
    if (spec) { renderX1ChainCard(spec); return true; }
    return false;
  }
  // id của các phần tử form — suy ra từ `prefix` để SPEC gọn
  const x1Id = (s, part) => `x1-${s.prefix}-${part}`;

  // Sản lượng NGUỒN: loài nguồn đang là Bốc (chỉ có `qty`) hay chuỗi (có `qtyOk`)
  const x1SrcTypeOf   = r => (r && (r.materialType || r.srcType)) || '';
  const x1SrcSupplierOf = r => (r && (r.supplier || r.srcSupplier)) || '';

  function x1BoSourceAllocationsOf(r) {
    if (Array.isArray(r && r.sourceAllocations)) {
      return r.sourceAllocations.map(a => ({
        sourceType: String(a && a.sourceType || ''),
        sourceId: String(a && a.sourceId || ''),
        qty: Math.max(0, Number(a && a.qty) || 0)
      })).filter(a => a.sourceId && a.qty > 0);
    }
    const qty = Math.max(0, Number(r && r.qtyIn) || 0);
    if (r && r.catMatId) return [{ sourceType: 'catMat', sourceId: r.catMatId, qty }];
    if (r && r.locOngId) return [{ sourceType: 'locOng', sourceId: r.locOngId, qty }];
    return [];
  }
  function x1BoSourceUsedOf(sourceType, sourceId, excludeId) {
    if (!sourceId) return 0;
    return (state.xuong1BoRecords || [])
      .filter(r => r.id !== excludeId)
      .reduce((sum, r) => sum + x1BoSourceAllocationsOf(r)
        .filter(a => a.sourceType === sourceType && a.sourceId === sourceId)
        .reduce((n, a) => n + a.qty, 0), 0);
  }
  function x1ValidIsoDate(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
    const [year, month, day] = text.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1) return '';
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= monthDays[month - 1] ? text : '';
  }
  function x1BoSourceGroups() {
    const groups = new Map();
    const add = (sourceType, record) => {
      if (!record || !record.id) return;
      const parentLoc = sourceType === 'catMat'
        ? (state.xuong1LocOngRecords || []).find(r => r.id === record.locOngId) : null;
      const lotCode = x1TraceLotCodeOf(record) || (parentLoc ? x1TraceLotCodeOf(parentLoc) : '');
      const fallbackKey = parentLoc ? `locOng:${parentLoc.id}` : `${sourceType}:${record.id}`;
      const key = lotCode ? `lot:${lotCode}` : fallbackKey;
      if (!groups.has(key)) {
        groups.set(key, {
          key, lotCode,
          sources: [], types: [], suppliers: [], dates: []
        });
      }
      const group = groups.get(key);
      group.sources.push({
        sourceType, sourceId: record.id,
        outputQty: Math.max(0, Number(record.qtyOk) || 0),
        record
      });
      const type = x1SrcTypeOf(record) || (parentLoc && x1SrcTypeOf(parentLoc)) || '';
      const supplier = x1SrcSupplierOf(record) || (parentLoc && x1SrcSupplierOf(parentLoc)) || '';
      const recordDate = x1ValidIsoDate(record.date);
      const parentDate = parentLoc ? x1ValidIsoDate(parentLoc.date) : '';
      if (type && !group.types.includes(type)) group.types.push(type);
      if (supplier && !group.suppliers.includes(supplier)) group.suppliers.push(supplier);
      if (recordDate) group.dates.push(recordDate);
      if (parentDate) group.dates.push(parentDate);
    };
    (state.xuong1LocOngRecords || []).forEach(r => add('locOng', r));
    (state.xuong1CatMatRecords || []).forEach(r => add('catMat', r));
    return [...groups.values()].map(group => {
      const hasLocOng = group.sources.some(s => s.sourceType === 'locOng');
      const hasCatMat = group.sources.some(s => s.sourceType === 'catMat');
      const onlyViaCutOng = hasLocOng && group.sources
        .filter(s => s.sourceType === 'locOng')
        .every(s => x1LocOngViaCutOng(s.record));
      const route = hasLocOng && hasCatMat
        ? 'Ống Đạt từ Lọc Ống + Sót Mắt đã Cắt Mắt'
        : hasCatMat
          ? 'Sót Mắt đã Cắt Mắt'
          : `Ống Đạt từ Lọc Ống${onlyViaCutOng ? ' — bỏ qua Cắt Mắt' : ''}`;
      return {
        ...group,
        id: `x1bo-lot:${encodeURIComponent(group.key)}`,
        srcType: group.types.join(', ') || 'Vầu/nứa',
        srcSupplier: group.suppliers.join(', '),
        date: (() => {
          const cutDates = group.sources
            .filter(s => s.sourceType === 'catMat')
            .map(s => s.record && s.record.date)
            .map(x1ValidIsoDate)
            .filter(Boolean);
          if (cutDates.length) return [...cutDates].sort((a, b) => String(b).localeCompare(String(a)))[0];
          const locDates = group.sources
            .filter(s => s.sourceType === 'locOng')
            .map(s => s.record && s.record.date)
            .map(x1ValidIsoDate)
            .filter(Boolean);
          if (locDates.length) return [...locDates].sort((a, b) => String(b).localeCompare(String(a)))[0];
          const validGroupDates = [...new Set(group.dates.map(x1ValidIsoDate).filter(Boolean))];
          return validGroupDates.sort((a, b) => String(b).localeCompare(String(a)))[0] || '';
        })(),
        route
      };
    }).sort((a, b) => String(b.date).localeCompare(String(a.date)) || a.id.localeCompare(b.id));
  }
  function x1BoSourceRemainingOf(source, excludeId) {
    let sources = source && Array.isArray(source.sources) ? source.sources : null;
    if (!sources && source && source.id) {
      const locOng = (state.xuong1LocOngRecords || []).find(r => r.id === source.id);
      const catMat = locOng ? null : (state.xuong1CatMatRecords || []).find(r => r.id === source.id);
      const record = locOng || catMat;
      if (record) {
        sources = [{
          sourceType: locOng ? 'locOng' : 'catMat',
          sourceId: record.id,
          outputQty: Math.max(0, Number(record.qtyOk) || 0)
        }];
      }
    }
    return (sources || []).reduce((sum, s) => sum + Math.max(0,
      (Number(s.outputQty) || 0) - x1BoSourceUsedOf(s.sourceType, s.sourceId, excludeId)), 0);
  }
  function x1BoSourceGroupForRecord(record, groups = x1BoSourceGroups()) {
    if (!record) return null;
    const saved = groups.find(g => g.id === record.boSourceGroupId);
    if (saved) return saved;
    const allocations = x1BoSourceAllocationsOf(record);
    return groups.find(g => allocations.some(a => g.sources.some(s =>
      s.sourceType === a.sourceType && s.sourceId === a.sourceId))) || null;
  }
  function x1BoSourceGroupIdForRecord(record) {
    return x1BoSourceGroupForRecord(record)?.id || String((record && record.boSourceGroupId) || '');
  }
  function x1BoAllocationsForQty(group, qty, excludeId) {
    const availableSources = [...(group && group.sources || [])];
    const ordered = [
      ...availableSources.filter(s => s.sourceType === 'catMat'),
      ...availableSources.filter(s => s.sourceType === 'locOng')
    ];
    let remaining = Math.max(0, Number(qty) || 0);
    const allocations = [];
    ordered.forEach(source => {
      if (remaining <= 1e-9) return;
      const rest = Math.max(0, (Number(source.outputQty) || 0) -
        x1BoSourceUsedOf(source.sourceType, source.sourceId, excludeId));
      const amount = Math.min(rest, remaining);
      if (amount > 1e-9) {
        allocations.push({ sourceType: source.sourceType, sourceId: source.sourceId, qty: amount });
        remaining -= amount;
      }
    });
    return remaining > 1e-9 ? null : allocations;
  }

  // Phần CÒN LẠI của 1 nguồn (excludeId = lượt ĐANG SỬA → phần đó được trả lại)
  // ── NHÓM NGUỒN: hỗ trợ nhóm theo lô và các link nguồn cũ ───────
  // Khi sửa, vẫn hiển thị đúng nguồn đang liên kết dù nguồn đã hết tồn.
  function x1ChainSrcGroups(spec, editId) {
    if (spec.sourceGroups) {
      const editRec = editId
        ? (state[spec.stateKey] || []).find(r => r.id === editId) : null;
      const linkedId = spec.sourceGroupIdForRecord ? spec.sourceGroupIdForRecord(editRec) : '';
      const base = spec.sourceGroups().filter(s =>
        spec.sourceRemainingOf(s, editId) > 0 || s.id === linkedId);
      return { base, alt: [] };
    }
    const linked = s => !!(editId && (state[spec.stateKey] || [])
      .some(r => r.id === editId && (
        r[spec.srcField] === s.id ||
        (spec.altSrcField && r[spec.altSrcField] === s.id) ||
        (spec.key === 'locThanh' && x1LocThanhAllocationsOfRecord(r)
          .some(a => a.sourceId === s.id))
      )));
    const base = (spec.srcRecords() || []).filter(s =>
      (spec.srcVisible ? spec.srcVisible(s) : true) &&
      ((spec.key === 'locThanh'
        ? sourceRemainingForLocThanh(s)
        : x1ChainRemainingOf(spec, s, editId)) > 0 || linked(s)));
    const alt = spec.altSrcRecords
      ? (spec.altSrcRecords() || []).filter(s =>
          (spec.altSrcVisible ? spec.altSrcVisible(s) : true) && x1ChainRemainingOf(spec, s, editId) > 0 || linked(s))
      : [];
    return { base, alt };
  }
  // Trường link nguồn cho các lượt chuỗi và bản ghi Bổ cũ.
  function x1ChainSrcFieldOf(spec, rec) {
    if (spec.altSrcField && rec && rec[spec.altSrcField]) return spec.altSrcField;
    return spec.srcField;
  }
  // Tìm nguồn theo id; thẻ Bổ còn hỗ trợ id nhóm lô mới và link nguồn cũ.
  function x1ChainFindSrc(spec, srcId) {
    if (!srcId) return null;
    if (spec.sourceGroups) {
      const group = spec.sourceGroups().find(s => s.id === srcId);
      if (group) return group;
    }
    const base = (spec.srcRecords() || []).find(s => s.id === srcId);
    if (base) return base;
    if (spec.altSrcRecords) return (spec.altSrcRecords() || []).find(s => s.id === srcId) || null;
    return null;
  }
  // true nếu id nguồn là 1 lượt LỌC ỐNG (nhánh phụ của thẻ Bổ)
  function x1ChainIsAltSrc(spec, src) {
    return !!(spec.altSrcRecords && src && (spec.altSrcRecords() || []).some(r => r.id === src.id));
  }
  function x1ChainUsedOf(spec, srcId, excludeId) {
    if (!srcId) return 0;
    return (state[spec.stateKey] || [])
      .filter(r => (r[spec.srcField] === srcId || (spec.altSrcField && r[spec.altSrcField] === srcId)) && r.id !== excludeId)
      .reduce((s, r) => s + (Number(r.qtyIn) || 0), 0);
  }
  function x1LocThanhAllocationsOfRecord(record) {
    if (Array.isArray(record && record.lotAllocations)) {
      return record.lotAllocations.map(a => ({
        sourceId: String(a && a.sourceId || ''),
        lotCode: String(a && a.lotCode || ''),
        sourceDate: String(a && a.sourceDate || ''),
        srcType: String(a && a.srcType || ''),
        supplier: String(a && a.supplier || ''),
        widths: Array.isArray(a && a.widths) ? a.widths.map(x1BoWidthValue).filter(n => n != null) : [],
        qtyIn: parseX1MatrixValue(a && a.qtyIn),
        qtyDryAvailable: a && a.qtyDryAvailable != null && a.qtyDryAvailable !== '' &&
          parseX1MatrixValue(a.qtyDryAvailable) >= 0
          ? parseX1MatrixValue(a.qtyDryAvailable) : null,
        dryAdjustment: a && a.dryAdjustment != null && a.dryAdjustment !== '' &&
          parseArithmeticExpression(a.dryAdjustment) != null
          ? parseArithmeticExpression(a.dryAdjustment) : null,
        dryAdjustmentReason: String(a && a.dryAdjustmentReason || ''),
        legacy: !!(a && a.legacy),
        sourceKind: a && a.sourceKind ? String(a.sourceKind) : 'bo'
      })).filter(a => a.sourceId);
    }
    const ps = record && record.phoiSayId
      ? (state.xuong1PhoiSayRecords || []).find(r => r.id === record.phoiSayId) : null;
    const sourceId = String((record && record.boId) || (ps && ps.boId) || '');
    const qtyIn = Math.max(0, Number(record && record.qtyIn) || 0);
    return sourceId && qtyIn > 0
      ? [{ sourceId, qtyIn, qtyDryAvailable: null, dryAdjustment: null, dryAdjustmentReason: '', legacy: true,
        sourceKind: ps ? 'phoiSay' : 'bo' }]
      : [];
  }
  function x1LocThanhSourceEventsOfBo(boId, excludeId) {
    const events = (state.xuong1PhoiSayRecords || [])
      .filter(r => r.boId === boId)
      .map(r => ({
        id: r.id, date: r.date || '', createdAt: r.createdAt || '',
        kind: 'dry', qtyIn: Math.max(0, Number(r.qtyIn) || 0),
        qtyOut: Math.max(0, Number(r.qtyOk) || 0)
      }));
    (state.xuong1LocThanhRecords || []).forEach(record => {
      if (record.id === excludeId) return;
      x1LocThanhAllocationsOfRecord(record)
        .filter(a => a.sourceId === boId)
        .forEach(a => events.push({
          id: record.id, date: record.date || '', createdAt: record.createdAt || '',
          kind: 'filter', qtyIn: a.qtyIn, qtyDryAvailable: a.qtyDryAvailable,
          sourceKind: a.sourceKind || 'bo'
        }));
    });
    return events.sort((a, b) =>
      String(a.date).localeCompare(String(b.date)) ||
      String(a.createdAt).localeCompare(String(b.createdAt)) ||
      String(a.id).localeCompare(String(b.id)));
  }
  function x1LocThanhPotentialOfBo(src, excludeId) {
    let balance = Math.max(0, Number(src && src.qtyOk) || 0);
    x1LocThanhSourceEventsOfBo(src && src.id, excludeId).forEach(event => {
      if (event.kind === 'dry') balance += event.qtyOut - event.qtyIn;
      else balance -= event.qtyIn;
    });
    return Math.max(0, balance);
  }
  function x1LocThanhKnownDryStockOfBo(src, excludeId) {
    const events = x1LocThanhSourceEventsOfBo(src && src.id, excludeId);
    let lastSnapshot = -1;
    events.forEach((event, index) => {
      if (event.kind === 'filter' && Number.isFinite(event.qtyDryAvailable)) lastSnapshot = index;
    });
    if (lastSnapshot >= 0) {
      let balance = events[lastSnapshot].qtyDryAvailable - events[lastSnapshot].qtyIn;
      events.slice(lastSnapshot + 1).forEach(event => {
        balance += event.kind === 'dry' ? event.qtyOut - event.qtyIn : -event.qtyIn;
      });
      return Math.max(0, balance);
    }
    const dryEvents = events.filter(event => event.kind === 'dry');
    if (!dryEvents.length) return null;
    const dried = dryEvents.reduce((sum, event) => sum + event.qtyOut, 0);
    const usedFromDryRecords = events
      .filter(event => event.kind === 'filter' && event.sourceKind === 'phoiSay')
      .reduce((sum, event) => sum + event.qtyIn, 0);
    return Math.max(0, dried - usedFromDryRecords);
  }
  function x1LocThanhSourceRemainingOf(src, excludeId) {
    if ((state.xuong1BoRecords || []).some(r => r.id === src.id)) {
      if (x1LocThanhLotDoneOf(src)) {
        const editRecord = excludeId
          ? (state.xuong1LocThanhRecords || []).find(r => r.id === excludeId)
          : null;
        const linkedToEdit = editRecord && x1LocThanhAllocationsOfRecord(editRecord)
          .some(a => a.sourceId === src.id);
        return linkedToEdit ? x1LocThanhPotentialOfBo(src, excludeId) : 0;
      }
      return x1LocThanhPotentialOfBo(src, excludeId);
    }
    return Math.max(0, (Number(src.qtyOk) || 0) -
      (state.xuong1LocThanhRecords || [])
        .filter(r => r.phoiSayId === src.id && r.id !== excludeId)
        .reduce((sum, r) => sum + (Number(r.qtyIn) || 0), 0));
  }
  function sourceRemainingForLocThanh(src) {
    if (!src || !src.id) return 0;
    return x1LocThanhSourceRemainingOf(src, null);
  }
  function x1ChainRemainingOf(spec, src, excludeId) {
    if (!src) return 0;
    if (spec.sourceRemainingOf) return spec.sourceRemainingOf(src, excludeId);
    return Math.max(0, (spec.srcOutputOf(src) || 0) - x1ChainUsedOf(spec, src.id, excludeId));
  }
  function x1ChainPending(spec) {
    const g = x1ChainSrcGroups(spec, null);
    return [...g.base, ...g.alt];
  }
  // ─── NẠP / LƯU ──────────────────────────────────────────────────
  function loadX1Chain(spec) {
    const raw = localStorage.getItem(spec.storeKey);
    if (raw) {
      try { const a = JSON.parse(raw); state[spec.stateKey] = Array.isArray(a) ? a : []; }
      catch (e) { state[spec.stateKey] = []; }
    } else state[spec.stateKey] = [];
  }
  function saveX1Chain(spec) {
    try { localStorage.setItem(spec.storeKey, JSON.stringify(state[spec.stateKey] || [])); }
    catch (e) { showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error'); }
    logDataChange([spec.stateKey]);
    if (state.fileStorage.connected) storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    firePushSync();
  }
  // Nạp cả 5 mảng chuỗi X1 lúc boot (gọi từ js/main.js)
  function loadX1ChainAll() { X1_CHAIN_SPECS.forEach(loadX1Chain); }

  // ─── DANH MỤC CHIỀU DÀI THANH DÙNG CHUNG — XƯỞNG 1 ────────────────
  // 11 kích thước chuẩn luôn có; kích thước bổ sung lưu chung và được snapshot
  // trên từng lượt Lọc Thanh. Các trường lengths cũ trên Bổ chỉ còn để đọc dữ liệu lịch sử.

export {
  x1IsCayLot,
  x1MaterialInputs,
  hrX1AssignmentsAt,
  sumPosHoursSplitX1,
  shiftGroupsForX1,
  isX1CatOngPos,
  isX1SaySinhPos,
  isX1BocPos,
  x1Snapshot,
  x1WorkerRows,
  X1_RATE_KINDS,
  normalizeX1Rates,
  x1RateOf,
  loadX1Rates,
  saveX1Rates,
  x1RenderDayCards,
  x1CatOngLotUsedOf,
  x1CatOngLotRemainingOf,
  x1CatOngLotDoneOf,
  x1CatOngLotTurnsOf,
  x1CatOngMarkLotDone,
  x1CatOngPendingInputs,
  x1CatOngRemainingOf,
  X1_KHO_EXPORT_BACKUP_KEY,
  x1KhoParseArrayRaw,
  loadX1KhoExports,
  loadXuong1CatOng,
  x1CatOngDisplay,
  fillX1CatOngOptions,
  x1CatOngSyncLinked,
  x1CatOngCalc,
  handleX1CatOngSubmit,
  editX1CatOng,
  deleteX1CatOng,
  resetX1CatOngForm,
  syncX1EditBanner,
  renderX1CatOngCard,
  renderX1CatOngTable,
  x1SaySinhRemainingOf,
  x1SsMarkCodeManualEdit,
  x1SsMarkSulfurManualEdit,
  x1SsResetManualTracking,
  x1SsPrefixOf,
  x1SsDateISOOf,
  x1SsYearKeyOf,
  x1SsMakeCode,
  ensureX1SaySinhCodes,
  syncX1SaySinhCodeDownstream,
  x1SsFindDupes,
  x1SsHasDownstream,
  x1SaySinhDirectInputs,
  x1SaySinhDirectRemainingOf,
  x1SaySinhFindSrc,
  x1SsDaysOf,
  x1SsCyclesOf,
  x1SsQcStatusOf,
  x1SsOldLots,
  x1SsTotalCycleCount,
  x1SsOldCount,
  x1SsSulfurHint,
  X1_SS_DEFAULT_HOUR,
  X1_SS_CARD_ACCENTS,
  x1SsAddDays,
  loadXuong1SaySinh,
  x1SaySinhDisplay,
  fillX1SaySinhOptions,
  x1SaySinhSyncLinked,
  x1SaySinhRenderAllocations,
  x1SaySinhCalc,
  handleX1SaySinhSubmit,
  editX1SaySinh,
  deleteX1SaySinh,
  setX1SaySinhQcStatus,
  resetX1SaySinhForm,
  renderX1SaySinhCard,
  renderX1SsOldPanel,
  x1SsOpenOldPanel,
  x1SsCloseReadyPanel,
  x1SsOldStep,
  x1SsOpenBocFor,
  X1_SS_VIEW_KEY,
  x1SsFmtDateTime,
  x1SsUpdateSulfurHint,
  renderX1SsDayReport,
  renderX1SsHistory,
  setX1SsViewMode,
  x1SsAlertKindOf,
  renderX1SsAlertBanner,
  x1SsOpenInputModal,
  x1SsCloseInputModal,
  x1SsToggleTimeline,
  x1BocPending,
  loadXuong1Boc,
  x1BocDisplay,
  fillX1BocOptions,
  x1BocSyncLinked,
  x1BocCalc,
  handleX1BocSubmit,
  editX1Boc,
  deleteX1Boc,
  resetX1BocForm,
  renderX1BocCard,
  renderX1BocTable,
  x1LocOngViaCutOng,
  X1_CHAIN_SPECS,
  x1ChainSpec,
  x1ChainSpecByKey,
  renderX1CardOf,
  x1Id,
  x1SrcTypeOf,
  x1SrcSupplierOf,
  x1ValidIsoDate,
  x1ChainSrcGroups,
  x1ChainSrcFieldOf,
  x1ChainFindSrc,
  x1ChainIsAltSrc,
  x1ChainUsedOf,
  x1LocThanhAllocationsOfRecord,
  x1LocThanhPotentialOfBo,
  x1LocThanhKnownDryStockOfBo,
  x1LocThanhSourceRemainingOf,
  sourceRemainingForLocThanh,
  x1ChainRemainingOf,
  x1ChainPending,
  loadX1Chain,
  saveX1Chain,
  loadX1ChainAll,
};