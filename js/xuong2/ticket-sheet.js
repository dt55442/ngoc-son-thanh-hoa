// js/xuong2/ticket-sheet.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { initLucide } from '../cloud.js';
import { state } from '../state.js';
import { escapeHTML, formatDateDDMMYY } from '../utils.js';
import { materialInputWeightOf, x2MaterialKindLabel, x2PendingTickets, x2SupplierLabelOf, x2TicketRemainingOf } from '../x2-pool.js';
import { fmtKg, x2Round2 } from './core.js';
import { renderX2CutTickets, x2CutTicketsDraft } from './cut-chon.js';
import { x2BocTicketsDraft, renderX2BoluongTickets } from './boluong.js';
import { x2FloatShow, x2FloatHide } from './bao-tinh.js';

  function renderX2TicketPickerHtml(kind, draft, exclude) {
    const list = x2PendingTickets(kind, exclude);
    if (!list.length) {
      return `<div class="x2-ticket-empty"><i data-lucide="inbox"></i> Không còn phiếu cân <strong>${escapeHTML(x2MaterialKindLabel(kind))}</strong> nào còn khối lượng.</div>`;
    }
    return list.map(m => {
      const rest = x2TicketRemainingOf(m, exclude);
      const picked = draft.has(m.id);
      const kg = picked ? (Number(draft.get(m.id)) || 0) : rest;
      return `<div class="x2-ticket-row${picked ? ' is-picked' : ''}">
        <label class="x2-ticket-pick">
          <input type="checkbox" data-x2-ticket-pick="${escapeHTML(m.id)}" ${picked ? 'checked' : ''} aria-label="Chọn phiếu cân">
          <span class="x2-ticket-main">
            <strong>${escapeHTML(m.type || 'Nguyên liệu')}</strong>
            <em>NCC ${escapeHTML(m.supplier || '—')} · ${formatDateDDMMYY(m.date)} · còn <b>${fmtKg(rest)}</b> / ${fmtKg(materialInputWeightOf(m))} kg</em>
          </span>
        </label>
        <input type="number" class="x2-ticket-kg" data-x2-ticket-kg="${escapeHTML(m.id)}" step="any" min="0" max="${rest}" value="${kg}" ${picked ? '' : 'disabled'} title="Khối lượng lấy từ phiếu này — mặc định lấy HẾT phần còn lại; chỉ lấy một phần thì sửa số nhỏ hơn">
      </div>`;
    }).join('');
  }
  function renderX2TicketPicker(containerId, kind, draft, exclude) {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = renderX2TicketPickerHtml(kind, draft, exclude);
    initLucide();
  }
  // Tổng kg đang chọn từ các phiếu
  function x2DraftTotalKg(draft) {
    return [...draft.values()].reduce((s, v) => s + (Number(v) || 0), 0);
  }
  // Bật/tắt 1 phiếu trong bản nháp (mặc định lấy hết phần còn lại)
  function x2DraftToggle(draft, materialId, checked, exclude) {
    if (!materialId) return;
    if (!checked) { draft.delete(materialId); return; }
    const mat = (state.materialRecords || []).find(m => m.id === materialId) || null;
    const rest = x2TicketRemainingOf(mat, exclude);
    if (rest > 0) draft.set(materialId, x2Round2(rest));
    else draft.delete(materialId);
  }
  // Sửa KL lấy của 1 phiếu — chặn vượt phần còn lại
  function x2DraftSetKg(draft, materialId, value, exclude) {
    const mat = (state.materialRecords || []).find(m => m.id === materialId) || null;
    const rest = x2TicketRemainingOf(mat, exclude);
    const v = Math.max(0, Math.min(Number(value) || 0, rest));
    draft.set(materialId, x2Round2(v));
    return x2Round2(v);
  }
  // ─── SHEET CHỌN PHIẾU CÂN (dropdown desktop / bottom-sheet điện thoại) ──
  // Nút hiện "N phiếu · X kg"; bấm mở panel, CHỌN XONG bấm "Xong" (hoặc chạm ra
  // ngoài / Esc) mới thu gọn — KHÔNG tự đóng sau mỗi lần tick (chọn được nhiều).
  const X2_TICKET_SHEETS = {
    boluong: {
      panel: 'x2-blg-tickets-sheet', btn: 'x2-blg-tickets-btn',
      summary: 'x2-blg-tickets-summary', sub: 'x2-blg-tickets-sub',
      draft: () => x2BocTicketsDraft, render: () => renderX2BoluongTickets()
    },
    cut: {
      panel: 'x2-cut-tickets-sheet', btn: 'x2-cut-tickets-btn',
      summary: 'x2-cut-tickets-summary', sub: 'x2-cut-tickets-sub',
      draft: () => x2CutTicketsDraft, render: () => renderX2CutTickets()
    }
  };
  function x2TicketSheetCfg(which) { return X2_TICKET_SHEETS[which] || null; }
  function isX2TicketSheetOpen(which) {
    const cfg = x2TicketSheetCfg(which);
    const panel = cfg ? document.getElementById(cfg.panel) : null;
    return !!(panel && !panel.hidden);
  }
  // Cập nhật nút: "N phiếu · X kg" + nhãn NCC (chỉ tính phiếu có KL > 0)
  function renderX2TicketSummary(which) {
    const cfg = x2TicketSheetCfg(which);
    if (!cfg) return;
    const draft = cfg.draft ? cfg.draft() : null;
    const picks = draft ? [...draft.entries()].filter(([, kg]) => Number(kg) > 0) : [];
    const kg = picks.reduce((s, [, v]) => s + (Number(v) || 0), 0);
    const main = document.getElementById(cfg.summary);
    const sub = document.getElementById(cfg.sub);
    if (main) main.textContent = picks.length ? `${picks.length} phiếu · ${fmtKg(kg)} kg` : 'Chưa chọn phiếu cân';
    if (sub) {
      if (!picks.length) sub.textContent = 'Bấm để chọn 1 hoặc nhiều phiếu';
      else {
        const sup = x2SupplierLabelOf(picks.map(([materialId, v]) => ({ materialId, kg: v })));
        sub.textContent = `NCC: ${sup.label}`;
      }
    }
  }
  // Bật/tắt sheet chọn phiếu (mở → vẽ lại danh sách mới nhất)
  function toggleX2TicketSheet(which) {
    const cfg = x2TicketSheetCfg(which);
    if (!cfg) return false;
    const panel = document.getElementById(cfg.panel);
    if (!panel) return false;
    if (panel.hidden) {
      x2FloatShow(cfg.panel, cfg.btn, () => { if (cfg.render) cfg.render(); renderX2TicketSummary(which); });
    } else {
      x2FloatHide(cfg.panel, cfg.btn);
    }
    renderX2TicketSummary(which);
    return !panel.hidden;
  }
  function closeX2TicketSheet(which) {
    const cfg = x2TicketSheetCfg(which);
    if (!cfg) return false;
    if (isX2TicketSheetOpen(which)) x2FloatHide(cfg.panel, cfg.btn);
    return true;
  }
  function closeX2TicketSheets() {
    Object.keys(X2_TICKET_SHEETS).forEach(k => closeX2TicketSheet(k));
  }

  // ─── BỐC LUỒNG: TỰ TÍNH + CHỌN PHIẾU ─────────────────────────

export {
  renderX2TicketPicker,
  x2DraftTotalKg,
  x2DraftToggle,
  x2DraftSetKg,
  X2_TICKET_SHEETS,
  isX2TicketSheetOpen,
  renderX2TicketSummary,
  toggleX2TicketSheet,
  closeX2TicketSheet,
  closeX2TicketSheets,
};