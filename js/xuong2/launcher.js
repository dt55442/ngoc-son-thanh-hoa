// js/xuong2/launcher.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { initLucide, requireRatePermission } from '../cloud.js';
import { pressVolumeTotalOf, renderX2EpVanCard } from '../press.js';
import { STORAGE_KEY_STAGE_WS, state } from '../state.js';
import { applySysAreaDom } from '../sys-settings.js';
import { escapeHTML, showToast, khoStockSummary } from '../utils.js';
import { x2OngDatRawOf, x2PoolSnapshot, x2TicketTotals } from '../x2-pool.js';
import { renderX2PhuPhamCard, setX2PhuPhamStageDataReader, x2PhuPhamCardCount } from '../x2-phu-pham.js';
import { X2_CARD_DEFS, x2OpenCardId, fmtKg, x2CutPoolUi } from './core.js';
import { renderX2SayStats } from './than-hoa-say.js';
import { renderXuong2CutCard } from './cut-chon.js';
import { renderXuong2BoluongCard } from './boluong.js';
import { renderX2BoOngCard } from './bo-ong.js';
import { fmtThanh, x2ChonNanLiveRecordsOf, baoThoDisplay, renderX2BaoThoCard } from './bao-tho.js';
import { renderX2ChonNanCard } from './chon-nan-tho.js';
import { renderX2BulligCard } from './bullig.js';
import { renderX2CatVanCard } from './cat-van.js';
import { renderX2TopBundleStock, renderX2TopBundleHistory, switchX2XuLyLoiTab, renderX2BaoVanCard } from './bao-van.js';
import { renderXuong2HoTroCard } from './ho-tro.js';
import { baoTinhQtyOkOf, baoTinhDisplay, x2FloatHideAll, renderX2BaoTinhCard } from './bao-tinh.js';
import { renderX2KhoCard } from './kho.js';
import { X1_RATE_KINDS, normalizeX1Rates, saveX1Rates, x1CatOngLotRemainingOf, x1CatOngPendingInputs, x1CatOngRemainingOf, x1SaySinhRemainingOf, x1SaySinhDirectInputs, x1SaySinhDirectRemainingOf, x1SsDaysOf, x1SsOldLots, x1SsTotalCycleCount, x1BocPending, x1ChainSpec, renderX1CardOf, x1ChainRemainingOf, x1ChainPending } from './xuong1.js';
import { x1WarehouseStockSummary } from './xuong1-loc-thanh.js';

  function updateXuong2CardCounts() {
    Object.keys(X2_CARD_DEFS).forEach(cardId => {
      const el = document.getElementById(X2_CARD_DEFS[cardId].el);
      if (!el) return;
      const txt = x2CardCountText(cardId);
      el.textContent = txt;
      // Chip "Sắp có" tô XÁM (thẻ chưa có bảng số liệu); khi bổ sung số liệu
      // thật (text khác 'Sắp có') chip tự về màu accent của thẻ đó.
      if (txt === 'Sắp có') el.classList.add('x2-count-soon');
      else el.classList.remove('x2-count-soon');
    });
  }

  function x2CardCountText(cardId) {
    // Thẻ "Bốc Luồng": TỒN LUỒNG CÂY CHƯA BỐC — trả lời "còn bao nhiêu phải bốc"
    if (cardId === 'x2-bo-luong-card') {
      const t = x2TicketTotals('cay');
      if (t.kg <= 0) return 'Hết tồn';
      return `Tồn ${fmtKg(t.kg)} kg`;
    }
    if (cardId === 'x2-cut-card') {
      // Tồn chờ cắt = XE LUỒNG CÂY chưa cắt + LUỒNG ỐNG còn lại ở bãi
      const snap = x2PoolSnapshot(null);
      const total = x2CutPoolUi()
        ? ((snap.cartKg || 0) + (snap.ongKg || 0))
        : ((snap.cayKg || 0) + (snap.ongKg || 0));
      if (total <= 0) return 'Hết tồn';
      return `Tồn ${fmtKg(total)} kg`;
    }
    // Thẻ "Bổ Ống": TỒN ỐNG ĐẠT CHỜ BỔ (nhóm khối lượng — không truy vết lô)
    if (cardId === 'x2-bo-ong-card') {
      const raw = x2OngDatRawOf();
      if (raw < 0) return `Sổ âm ${fmtKg(-raw)} kg`;   // bổ vượt cắt — cần rà soát
      if (raw <= 0) return 'Hết tồn';
      return `Tồn ${fmtKg(raw)} kg`;
    }
    // Thẻ "Chạy Máy Bào Thô": số lượt chạy máy đã ghi (+ tổng thanh khi đã có
    // số liệu tự động theo kích thước từ công đoạn Chọn Nan Thô)
    if (cardId === 'x2-bao-tho-card') {
      const list = state.xuong2BaoThoRecords || [];
      if (!list.length) return 'Chưa chạy';
      const known = list.map(baoThoDisplay).filter(d => d.qty != null);
      if (!known.length) return `${list.length} lượt`;
      const totalQty = known.reduce((s, d) => s + d.qty, 0);
      return `${list.length} lượt · ${fmtThanh(totalQty)} thanh`;
    }
    // Thẻ "Chọn Nan Thô": số lượt chọn nan + tổng số thanh đã chọn
    if (cardId === 'x2-chon-nan-tho-card') {
      const list = state.xuong2ChonNanThoRecords || [];
      if (!list.length) return 'Chưa chọn';
      const qty = x2ChonNanLiveRecordsOf().reduce((s, x) => s + (Number(x.quantity) || 0), 0);
      return `${list.length} lượt · ${fmtThanh(qty)} thanh`;
    }
    // Thẻ "Bào Tinh": số lượt bào + tổng SL thanh ĐẠT (+ tồn thanh lỗi chờ hạ cấp)
    if (cardId === 'x2-bao-tinh-card') {
      const list = state.xuong2BaoTinhRecords || [];
      if (!list.length) return 'Chưa bào';
      const ok = list.reduce((s, r) => s + baoTinhQtyOkOf(r), 0);
      return `${list.length} lượt · ${fmtThanh(ok)} thanh`;
    }
    // Thẻ "Bullig": số lượt (Gia công + Chọn thanh) + tổng thanh ĐẠT đã chọn
    if (cardId === 'x2-bullig-card') {
      const list = state.xuong2BulligRecords || [];
      if (!list.length) return 'Chưa ghi';
      const ok = list.filter(r => r.kind === 'ct').reduce((s, r) => s + (Number(r.qtyOk) || 0), 0);
      return `${list.length} lượt · ${fmtThanh(ok)} thanh`;
    }
    // Thẻ gộp "Xử lý lỗi": 5 chức năng — tổng lượt dữ liệu 4 chức năng cũ + số lô bó Tóp
    if (cardId === 'x2-xu-ly-loi-card') {
      const cat = (state.xuong2CatVanRecords || []).length;
      const bv = (state.xuong2BaoVanRecords || []).length;
      const top = (state.batches || []).filter(b => b && b.topBundle === true).length;
      const total = cat + bv + top;
      return total ? `${cat + bv} lượt · ${top} lô bó Tóp` : 'Chưa xử lý';
    }
    // Thẻ "Cắt Ván": số lượt + số TẤM VÁN đã cắt/xẻ trong nhật ký
    if (cardId === 'x2-cat-van-card') {
      const list = state.xuong2CatVanRecords || [];
      if (!list.length) return 'Chưa ghi';
      const tam = list.reduce((s, r) => s + (Number(r.qtyIn) || 0), 0);
      return `${list.length} lượt · ${fmtThanh(tam)} tấm`;
    }
    // Thẻ "Bào Ván": số lượt + số TẤM VÁN đã bào/chà trong nhật ký
    if (cardId === 'x2-bao-van-card') {
      const list = state.xuong2BaoVanRecords || [];
      if (!list.length) return 'Chưa ghi';
      const tam = list.reduce((s, r) => s + (Number(r.qtyIn) || 0), 0);
      return `${list.length} lượt · ${fmtThanh(tam)} tấm`;
    }
    // Thẻ "Hỗ Trợ + Công Đoạn Lẻ": số CÔNG VIỆC hỗ trợ đã ghi (việc phát sinh —
    // không có số lượng sản lượng, không công suất/hiệu suất)
    if (cardId === 'x2-ho-tro-card') {
      const n = (state.xuong2HoTroRecords || []).length;
      return n ? `${n} việc` : 'Chưa ghi';
    }
    // Thẻ "Phụ Phẩm & Băm": TỒN PHỤ PHẨM (ước tính) — hoặc số lượt bán nếu đã bán hết
    if (cardId === 'x2-phu-pham-card') return x2PhuPhamCardCount();
    // ── XƯỞNG 1: 8 công đoạn (chip = TỒN CHỜ XỬ LÝ) ──
    if (cardId.startsWith('x1-')) {
      const t = x1CardCountText(cardId);
      return t === '–' ? (X2_CARD_DEFS[cardId] && X2_CARD_DEFS[cardId].soon ? 'Sắp có' : '–') : t;
    }
    // Thẻ mới thêm CHƯA có bảng số liệu → chip "Sắp có" (chức năng bổ sung sau)
    const def = X2_CARD_DEFS[cardId];
    if (def && def.soon) return 'Sắp có';
    // Thẻ "Ép Ván": số lượt ép + tổng thể tích đã ép (m³) — số liệu module Ép Ván
    if (cardId === 'x2-ep-van-card') {
      const list = state.pressRecords || [];
      if (!list.length) return 'Chưa ép';
      const vol = pressVolumeTotalOf(list).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
      return `${list.length} lượt · ${vol} m³`;
    }
    // Thẻ "Kho Nan": tồn kho thực (thanh) — phiếu xuất đã duyệt là số chính thức
    if (cardId === 'x2-kho-card') {
      const s = khoStockSummary();
      return s.remainingThanh > 0 ? `Tồn ${fmtThanh(Math.round(s.remainingThanh))} thanh` : 'Hết tồn';
    }
    // Thẻ "Than Hóa + Sấy" chứa bảng Kanban lô nan → chip = số lô đang có
    if (cardId === 'x2-than-hoa-card') {
      const n = (state.batches || []).length;
      return `${n.toLocaleString('vi-VN')} lô`;
    }
    return '–';
  }

  // Đồng bộ trạng thái "đang mở" của thẻ (accordion 1 thẻ mở tại 1 thời điểm)
  function syncX2MiniActive() {
    let openId = null;
    Object.keys(X2_CARD_DEFS).forEach(cardId => {
      const c = document.getElementById(cardId);
      if (c && !c.classList.contains('x2-card-hidden')) openId = cardId;
    });
    document.querySelectorAll('.x2-mini-card').forEach(t => {
      const act = t.getAttribute('data-x2-card') === openId;
      t.classList.toggle('x2-mini-active', act);
      t.setAttribute('aria-expanded', act ? 'true' : 'false');
    });
  }

  // ─── CÔNG TẮC CHUYỂN XƯỞNG (tab Công Đoạn SX) ─────────────────
  // 2 khối thẻ trong tab: #ws-x2-block (13 thẻ Xưởng 2) ↔ #ws-x1-block
  // (8 công đoạn + Kho Nan Xưởng 1). Pop-up thẻ chi tiết dùng CHUNG #x2-detail-overlay nên
  // không cần overlay mới. Trạng thái nhớ theo MÁY (thuần UI — không mây/backup).
  const STAGE_WS_LABELS = { x1: 'Xưởng 1', x2: 'Xưởng 2' };

  function loadStageWs() {
    try {
      const v = localStorage.getItem(STORAGE_KEY_STAGE_WS);
      state.stageWs = (v === 'x1') ? 'x1' : 'x2';
    } catch (e) { state.stageWs = 'x2'; }
    if (state.stageWs !== 'x1' && state.stageWs !== 'x2') state.stageWs = 'x2';
  }

  function saveStageWs() {
    try { localStorage.setItem(STORAGE_KEY_STAGE_WS, state.stageWs); } catch (e) {}
  }

  // Đổi/áp trạng thái lên DOM — gọi lúc boot, khi bấm nút và sau khi render thẻ
  function applyStageWsDom() {
    const ws = state.stageWs === 'x1' ? 'x1' : 'x2';
    const set = (id, on) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (on) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
    };
    set('ws-x2-block', ws === 'x2');
    set('ws-x1-block', ws === 'x1');
    // Nút nào đang chọn → aria-selected + class active (CSS tô màu)
    ['x2', 'x1'].forEach(k => {
      const btn = document.getElementById('stage-ws-' + k);
      if (!btn) return;
      const on = (k === ws);
      btn.classList.toggle('stage-ws-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const hint = document.getElementById('stage-ws-hint');
    if (hint) {
      hint.textContent = ws === 'x1'
        ? '8 công đoạn · Vầu/nứa — nguồn liệu ở tab Nguyên Liệu (Xưởng 1)'
        : '13 vị trí · nan tre — nguồn liệu ở tab Nguyên Liệu (Xưởng 2)';
    }
  }

  // Bấm nút: đổi xưởng + đóng pop-up đang mở (thẻ thuộc xưởng khác → đừng treo)
  function setStageWs(ws) {
    const next = ws === 'x1' ? 'x1' : 'x2';
    if (state.stageWs === next) return;
    if (openX2Card) x2CloseOpenCard(); // trả thẻ về stack trước khi ẩn khối
    state.stageWs = next;
    saveStageWs();
    applyStageWsDom();
    // Thẻ mini của xưởng KHÁC không được giữ class "đang mở"
    syncX2MiniActive();
    initLucide();
  }

  function toggleStageWs() { setStageWs(state.stageWs === 'x1' ? 'x2' : 'x1'); }

  // ─── POP-UP: NỔI LÊN KHI BẤM THẺ (như tab Nhân Sự) ───────────
  let openX2Card = null;

  // Đặt đỉnh pop-up ngay dưới header — header không bị che / không bị làm mờ
  function x2PositionDetailOverlay() {
    // TỐI ƯU (12/2026): trước đây đọc header.getBoundingClientRect() ngay sau
    // khi vừa render thẻ → forced reflow trên DOM lớn (đo thật: ~396ms khi mở
    // Kho Nan). CSS #x2-detail-overlay đã đặt `top: var(--app-header-h) !important`
    // (main.js syncAppChromeVars cập nhật biến này khi resize) nên giá trị
    // inline cũ vốn không có tác dụng → bỏ phép đo, giữ nguyên hành vi hiển thị.
  }

  function renderX2XuLyLoiCard() {
    switchX2XuLyLoiTab('cat');
    renderX2CatVanCard();
    renderX2BaoVanCard();
    renderX2TopBundleStock();
    renderX2TopBundleHistory();
  }

  function x2OpenCard(cardId) {
    const card = document.getElementById(cardId);
    if (!card) return false;
    // Bấm lại thẻ đang mở → đóng pop-up (trả về chế độ thu gọn)
    if (openX2Card === card) { x2CloseOpenCard(); return false; }
    // Đóng thẻ đang mở (nếu có) trước khi mở thẻ mới (accordion)
    if (openX2Card) x2CloseOpenCard();
    card.classList.remove('x2-card-hidden');
    card.classList.remove('rate-table-collapsed');
    const content = document.getElementById('x2-detail-content');
    if (content) content.appendChild(card);
    openX2Card = card;
    state.x2OpenCardId = card.id; // để AI + nút Lịch Sử/Xuất Excel dùng chung biết thẻ đang mở
    // Luôn vẽ dữ liệu mới nhất mỗi lần mở — 5 thẻ đã có chức năng (Cắt Chọn,
    // Bổ Ống, Chạy Máy Bào Thô, Chọn Nan Thô); các thẻ "Sắp có" chỉ placeholder.
    if (cardId === 'x2-bo-luong-card') renderXuong2BoluongCard();
    if (cardId === 'x2-cut-card') renderXuong2CutCard();
    if (cardId === 'x2-bo-ong-card') renderX2BoOngCard();
    if (cardId === 'x2-bao-tho-card') renderX2BaoThoCard();
    if (cardId === 'x2-chon-nan-tho-card') renderX2ChonNanCard();
    if (cardId === 'x2-than-hoa-card') renderX2SayStats(); // bảng thống kê Sấy 1/Sấy 2 theo ngày
    if (cardId === 'x2-kho-card') renderX2KhoCard(); // Kho Nan: tồn · phiếu kho · sổ nhập/xuất
    if (cardId === 'x2-bao-tinh-card') renderX2BaoTinhCard();
    if (cardId === 'x2-bullig-card') renderX2BulligCard();
    if (cardId === 'x2-xu-ly-loi-card') renderX2XuLyLoiCard();
    if (cardId === 'x2-cat-van-card') renderX2CatVanCard();
    if (cardId === 'x2-bao-van-card') renderX2BaoVanCard();
    if (cardId === 'x2-ho-tro-card') renderXuong2HoTroCard();
    if (cardId === 'x2-phu-pham-card') renderX2PhuPhamCard();
    if (cardId === 'x2-ep-van-card') renderX2EpVanCard();
    // ── XƯỞNG 1 (8 công đoạn + Kho Nan tự tổng hợp) ──
    renderX1CardOf(cardId);
    const h4 = card.querySelector && card.querySelector('.planning-card-header h4');
    const titleText = (h4 && typeof h4.textContent === 'string') ? h4.textContent.trim() : '';
    const titleEl = document.getElementById('x2-detail-title');
    if (titleEl) titleEl.textContent = titleText || 'Vị Trí Xưởng 2';
    const overlay = document.getElementById('x2-detail-overlay');
    if (overlay) {
      overlay.classList.add('show');
      overlay.setAttribute('aria-hidden', 'false');
      x2PositionDetailOverlay();
      // Ẩn nút không đủ quyền theo VÙNG của thẻ vừa mở (Cài Đặt Hệ Thống)
      try { applySysAreaDom(); } catch (e) { /* bỏ qua */ }
      if (typeof overlay.focus === 'function') overlay.focus({ preventScroll: true });
    }
    syncX2MiniActive();
    initLucide();
    return true;
  }

  function x2CloseOpenCard() {
    // Đóng hết dropdown nổi trước khi trả thẻ về ngăn xếp (tránh node mồ côi)
    x2FloatHideAll();
    state.x2BulligLotOpen = false; // đừng tự mở lại danh sách lô khi mở lại thẻ
    const overlay = document.getElementById('x2-detail-overlay');
    if (!openX2Card) {
      if (overlay) { overlay.classList.remove('show'); overlay.setAttribute('aria-hidden', 'true'); }
      return;
    }
    const card = openX2Card;
    const stack = document.getElementById('x2-details-stack');
    if (stack) stack.appendChild(card); else document.getElementById('kanban-view')?.appendChild(card);
    card.classList.add('x2-card-hidden');
    openX2Card = null;
    state.x2OpenCardId = null;
    if (overlay) { overlay.classList.remove('show'); overlay.setAttribute('aria-hidden', 'true'); }
    updateXuong2CardCounts(); // cập nhật chip mini card (Phụ phẩm/kiểm kê… đổi trong popup)
    syncX2MiniActive();
    initLucide();
  }

  // ═══════════════════════════════════════════════════════════
  // ─── CẮT CHỌN: 2 LOẠI ĐẦU VÀO + CHỌN PHIẾU CÂN (18/10/2026) ──
  // 'cart'   = XE LUỒNG CÂY (từ Bốc Luồng) — nhập SỐ XE, KL tự suy
  // 'ong'    = LUỒNG ỐNG NGUYÊN LIỆU — chọn phiếu cân + hướng ống lỗi
  // 'legacy' = LÔ CŨ (chỉ hiện khi SỬA một lượt cắt kiểu cũ)
  // ═══════════════════════════════════════════════════════════
  function renderXuong2Cards() {
    updateXuong2CardCounts();
    // Bảng chi tiết đang mở → làm mới luôn (nguồn dữ liệu có thể vừa đổi).
    // 5 thẻ đã có chức năng render động; các thẻ "Sắp có" là placeholder tĩnh.
    if (openX2Card && openX2Card.id === 'x2-bo-luong-card') renderXuong2BoluongCard();
    if (openX2Card && openX2Card.id === 'x2-cut-card') renderXuong2CutCard();
    if (openX2Card && openX2Card.id === 'x2-bo-ong-card') renderX2BoOngCard();
    if (openX2Card && openX2Card.id === 'x2-bao-tho-card') renderX2BaoThoCard();
    if (openX2Card && openX2Card.id === 'x2-chon-nan-tho-card') renderX2ChonNanCard();
    if (openX2Card && openX2Card.id === 'x2-than-hoa-card') renderX2SayStats(); // thống kê Sấy theo ngày
    if (openX2Card && openX2Card.id === 'x2-kho-card') renderX2KhoCard(); // Kho Nan — tự làm mới theo dữ liệu
    if (openX2Card && openX2Card.id === 'x2-bao-tinh-card') renderX2BaoTinhCard();
    if (openX2Card && openX2Card.id === 'x2-bullig-card') renderX2BulligCard();
    if (openX2Card && openX2Card.id === 'x2-xu-ly-loi-card') renderX2XuLyLoiCard();
    if (openX2Card && openX2Card.id === 'x2-cat-van-card') renderX2CatVanCard();
    if (openX2Card && openX2Card.id === 'x2-bao-van-card') renderX2BaoVanCard();
    if (openX2Card && openX2Card.id === 'x2-ho-tro-card') renderXuong2HoTroCard();
    if (openX2Card && openX2Card.id === 'x2-ep-van-card') renderX2EpVanCard();
    // Xưởng 1 — 8 công đoạn + Kho Nan tự tổng hợp
    if (openX2Card) renderX1CardOf(openX2Card.id);
  }

  // ═══════════════════════════════════════════════════════════
  // THẺ "KHO NAN" (launcher Xưởng 2) — Tồn kho · Phiếu kho · Sổ nhập/xuất
  // ───────────────────────────────────────────────────────────
  // • PHIẾU KHO: Tổ trưởng (người có quyền nhập Tab Công Đoạn) tạo phiếu
  //   XUẤT kho (mục đích: Sấy 2 / Bào Tinh / Bullig / Khác) hoặc phiếu XỬ LÝ
  //   tồn trung gian (tiêu hủy / tái chế thanh lỗi · nan Loại hẳn) theo NGÀY;
  //   sổ xem gộp theo NGÀY / TUẦN / THÁNG.
  // • Ban lãnh đạo (Admin / Ban Quản Lý — cổng canApproveLeave của js/hr.js)
  //   DUYỆT / TỪ CHỐI; CHỈ phiếu đã duyệt mới trừ tồn.
  // • SỐ CHÍNH THỨC trừ tồn = phiếu xuất ĐÃ DUYỆT; số hệ thống SUY RA từ các
  //   thẻ Bào Tinh / Bullig / quay lại Sấy 2 chỉ dùng để ĐỐI CHIẾU (cột "suy ra").
  // • Kho KHÔNG có vị trí nhân sự riêng → không có "Người nhập kho"/giờ HC/TC;
  //   phiếu ghi Người tạo (tài khoản) + Người duyệt.
  // • Số liệu tính toán nằm ở js/utils.js (khoStockSummary/khoLedgerEvents/...)
  //   để js/kanban.js + js/planning.js dùng CHUNG, không lệch số.
  // ═══════════════════════════════════════════════════════════

  // Loại phiếu đang nhập ('xuat' = xuất kho | 'xu_ly' = tiêu hủy / tái chế)
  function x1CardCountText(cardId) {
    if (cardId === 'x1-cat-ong-card') {
      const pend = x1CatOngPendingInputs();
      if (!pend.length) return 'Hết tồn';
      // Cộng dồn phần CHƯA CẮT của từng lô (cắt nhiều lần)
      return `Tồn ${fmtKg(pend.reduce((s, r) => s + x1CatOngLotRemainingOf(r, null), 0))} kg`;
    }
    if (cardId === 'x1-say-sinh-card') {
      const pend = (state.xuong1CatOngRecords || []).filter(c => x1CatOngRemainingOf(c, null) > 0);
      const pend2 = x1SaySinhDirectInputs().filter(m => x1SaySinhDirectRemainingOf(m, null) > 0);
      const oldest = x1SsOldLots()[0];
      const cyclesTxt = x1SsTotalCycleCount()
        ? ` · ${x1SsTotalCycleCount()} lần sấy${oldest ? ` · lô cũ nhất ${x1SsDaysOf(oldest)} ngày` : ''}` : '';
      if (!pend.length && !pend2.length) return `Hết tồn${cyclesTxt}`;
      const total = pend.reduce((s, c) => s + x1CatOngRemainingOf(c, null), 0)
        + pend2.reduce((s, m) => s + x1SaySinhDirectRemainingOf(m, null), 0);
      return `Tồn ${fmtKg(total)} kg${cyclesTxt}`;
    }
    if (cardId === 'x1-boc-card') {
      const pend = x1BocPending();
      if (!pend.length) return 'Hết tồn';
      return `Tồn ${fmtKg(pend.reduce((s, x) => s + x1SaySinhRemainingOf(x, null), 0))} kg`;
    }
    if (cardId === 'x1-kho-card') {
      const stock = x1WarehouseStockSummary();
      if (stock.totalKg > 0) return `Tồn ${fmtKg(stock.totalKg)} kg`;
      if (stock.legacyCount > 0) return `Ma trận cũ ${stock.legacyCount.toLocaleString('vi-VN')} SL`;
      return 'Chưa có thành phẩm';
    }
    if (cardId === 'x1-nan-plan-card') {
      const plans = (state.x1NanPlans || []).filter(p => p && p.id);
      return plans.length ? `${plans.length} dòng` : 'Chưa lập';
    }
    // 5 công đoạn đuôi — cùng 1 nhánh (SPEC)
    const spec = x1ChainSpec(cardId);
    if (spec) {
      const pend = x1ChainPending(spec);
      if (!pend.length) return 'Hết tồn';
      return `Tồn ${fmtKg(pend.reduce((s, x) => s + x1ChainRemainingOf(spec, x, null), 0))} kg`;
    }
    return '–';
  }
  // ─── POPUP ĐỊNH MỨC XƯỞNG 1 (1 popup cho cả 8 công đoạn) ──────
  // Mở: openX1RatePopup('catOng'|'saySinh'|'boc'|'locOng'|'catMat'|'bo'|'phoiSay'|'locThanh')
  function openX1RatePopup(kind) {
    if (!requireRatePermission()) return;
    const sel = document.getElementById('x1-rate-kind');
    if (sel) sel.value = X1_RATE_KINDS.some(k => k.id === kind) ? kind : 'catOng';
    renderX1RatePopup();
    document.getElementById('modal-x1-rate')?.classList.add('show');
    initLucide();
  }
  function closeX1RatePopup() {
    document.getElementById('modal-x1-rate')?.classList.remove('show');
  }
  function renderX1RatePopup() {
    const kind = (document.getElementById('x1-rate-kind') || {}).value || 'catOng';
    const srcDates = [
      ...(state.xuong1CatOngRecords || []),
      ...(state.xuong1SaySinhRecords || []),
      ...(state.xuong1BocRecords || [])
    ].map(r => String(r.date || '').slice(0, 7)).filter(Boolean);
    const months = [...new Set([...Object.keys(((state.x1Rates || {})[kind]) || {}), ...srcDates])];
    if (!months.includes(new Date().toISOString().slice(0, 7))) months.push(new Date().toISOString().slice(0, 7));
    const sel = document.getElementById('x1-rate-month');
    if (sel) {
      const cur = sel.value || new Date().toISOString().slice(0, 7);
      const arr = months.filter(Boolean).sort((a, b) => b.localeCompare(a));
      sel.innerHTML = arr.map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
      sel.value = arr.includes(cur) ? cur : (arr[0] || '');
    }
    const month = sel ? sel.value : '';
    const valEl = document.getElementById('x1-rate-value');
    if (valEl) {
      const v = Number((((state.x1Rates || {})[kind]) || {})[month]);
      valEl.value = Number.isFinite(v) && v > 0 ? v : '';
    }
    const chips = document.getElementById('x1-rate-chips');
    if (chips) {
      const dict = (state.x1Rates || {})[kind] || {};
      const keys = Object.keys(dict).filter(k => Number(dict[k]) > 0).sort().reverse();
      chips.innerHTML = keys.length
        ? keys.map(k => `<span class="x2-rate-chip" title="Tháng ${Number(k.slice(5))}/${k.slice(0, 4)} — ${fmtKg(dict[k])} kg/h">${Number(k.slice(5))}/${k.slice(0, 4)}</span>`).join('')
        : '<span style="color:var(--text-muted); font-size:0.75rem;">Chưa đặt định mức tháng nào</span>';
    }
  }
  function handleX1RateSave() {
    if (!requireRatePermission()) return;
    const kind = (document.getElementById('x1-rate-kind') || {}).value || 'catOng';
    const month = (document.getElementById('x1-rate-month') || {}).value || '';
    if (!month) { showToast('Chưa chọn tháng cần đặt định mức!', 'error'); return; }
    const v = Number((document.getElementById('x1-rate-value') || {}).value) || 0;
    if (v <= 0) { showToast('Định mức công suất phải lớn hơn 0 (kg/giờ)!', 'error'); return; }
    state.x1Rates = normalizeX1Rates(state.x1Rates);
    state.x1Rates[kind] = state.x1Rates[kind] || {};
    state.x1Rates[kind][month] = v;
    saveX1Rates();
    renderX1RatePopup();
    if (openX2Card) renderX1CardOf(openX2Card.id);
    showToast(`Đã lưu định mức ${fmtKg(v)} kg/giờ cho tháng ${Number(month.slice(5))}/${month.slice(0, 4)}!`, 'success');
  }
  function handleX1RateReset() {
    if (!requireRatePermission()) return;
    const kind = (document.getElementById('x1-rate-kind') || {}).value || 'catOng';
    const month = (document.getElementById('x1-rate-month') || {}).value || '';
    if (!month) return;
    state.x1Rates = normalizeX1Rates(state.x1Rates);
    state.x1Rates[kind] = state.x1Rates[kind] || {};
    delete state.x1Rates[kind][month];
    saveX1Rates();
    renderX1RatePopup();
    showToast(`Đã xóa định mức tháng ${Number(month.slice(5))}/${month.slice(0, 4)}.`, 'info');
  }
  // ─── (X1) HẾT KHỐI ───

  // ═══ NÚT TRƯỢT NGANG CHO KHUNG LỊCH SỬ (VÙNG 3) — 22/10/2026 ═══
  // 25 khung `.x2-cut-table-scroll` (mọi thẻ công đoạn + Kho + Ép Ván) được
  // chèn 2 nút ‹ › vào `.x2-cut-table-head` (trước nút Thu gọn).
  // • Tự ẩn khi nội dung không tràn; disable nút ở 2 đầu.
  // • Theo dõi scroll + ResizeObserver ⇒ thẻ mở muộn (pop-up) vẫn đúng.
  // • Bấm = trượt 80% bề ngang khung (hỗ trợ điện thoại không cần vuốt).
setX2PhuPhamStageDataReader(() => ({
  baoTho: (state.xuong2BaoThoRecords || [])
    .filter(r => r)
    .map(r => Object.assign({ id: r.id }, baoThoDisplay(r))),
  baoTinh: (state.xuong2BaoTinhRecords || [])
    .filter(r => r)
    .map(r => Object.assign({ id: r.id, inSizeKey: r.inSizeKey }, baoTinhDisplay(r)))
}));


export {
  updateXuong2CardCounts,
  x2CardCountText,
  syncX2MiniActive,
  loadStageWs,
  saveStageWs,
  applyStageWsDom,
  setStageWs,
  toggleStageWs,
  openX2Card,
  x2PositionDetailOverlay,
  renderX2XuLyLoiCard,
  x2OpenCard,
  x2CloseOpenCard,
  renderXuong2Cards,
  x1CardCountText,
  openX1RatePopup,
  closeX1RatePopup,
  renderX1RatePopup,
  handleX1RateSave,
  handleX1RateReset,
};