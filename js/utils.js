// ═══════════════════════════════════════════════════════════
// js/utils.js — tách từ app.js (refactor ES-modules phase 1)
// ═══════════════════════════════════════════════════════════
import { initLucide } from './cloud.js';
import { state } from './state.js';
import { flagOn } from './sys-settings.js';

  // ─── HELPERS ──────────────────────────────────────────────────
  function formatDateDDMMYY(dateString) {
    if (!dateString) return '';
    const parts = dateString.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
    return dateString;
  }

  function generateBatchCodeYYMMDD(dateString) {
    if (!dateString) dateString = new Date().toISOString().split('T')[0];
    const parts = dateString.split('-');
    if (parts.length === 3) {
      const prefix = `${parts[0].slice(-2)}${parts[1]}${parts[2]}`;
      const count = state.batches.filter(b => b.code && b.code.startsWith(prefix)).length + 1;
      return `${prefix}-${String(count).padStart(2, '0')}`;
    }
    return `26${Math.floor(Math.random() * 899999 + 100000)}`;
  }

  function getISOWeekString(dateString) {
    if (!dateString) return 'Tuần 1';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return 'Tuần 1';
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 4 - (d.getDay() || 7));
    const yearStart = new Date(d.getFullYear(), 0, 1);
    return `Tuần ${Math.ceil((((d - yearStart) / 86400000) + 1) / 7)}`;
  }

  function calculateVolume(length, width, thickness, quantity) {
    const l = parseFloat(length) || 0, w = parseFloat(width) || 0,
          t = parseFloat(thickness) || 0, q = parseInt(quantity) || 0;
    return Math.round((l * w * t / 1000000000) * q * 10000) / 10000;
  }

  function escapeHTML(str) {
    if (!str) return '';
    const A = String.fromCharCode(38);
    const L = String.fromCharCode(60);
    const G = String.fromCharCode(62);
    const Q = String.fromCharCode(34);
    const S = String.fromCharCode(39);
    const AMP = A + 'amp;';
    const LT  = A + 'lt;';
    const GT  = A + 'gt;';
    const QUOT = A + 'quot;';
    return String(str)
      .split(A).join(AMP)
      .split(L).join(LT)
      .split(G).join(GT)
      .split(Q).join(QUOT)
      .split(S).join(A + '#039;');
  }

  // ─── ĐẾM NGÀY TỰ ĐỘNG THEO TỪNG CÔNG ĐOẠN ────────────────────
  // Đếm số ngày từ ngày nhập/chuyển công đoạn đến ngày kết thúc (hoặc hôm nay nếu không có endDate)
  function calculateStageDays(dateString, endDateString) {
    if (!dateString) return 0;
    const start = new Date(dateString + 'T00:00:00');
    const end = endDateString ? new Date(endDateString + 'T00:00:00') : new Date();
    end.setHours(0, 0, 0, 0);
    if (isNaN(start.getTime())) return 0;
    const diff = Math.floor((end - start) / 86400000);
    return Math.max(0, diff);
  }

  function getStageDaysLabel(dateString, endDateString) {
    const days = calculateStageDays(dateString, endDateString);
    if (days === 0) return 'Hôm nay';
    if (days === 1) return '1 ngày';
    return `${days} ngày`;
  }

  // Lịch sử các mốc công đoạn của một lô nan
  function getBatchStageHistory(batch) {
    if (batch.stageHistory && batch.stageHistory.length > 0) return batch.stageHistory;
    // Dữ liệu cũ chưa có history -> coi như được tạo ở công đoạn hiện tại
    return [{ stage: batch.stage, date: batch.date }];
  }

  // Tính số ngày tại một công đoạn trong lịch sử
  // (từ ngày vào công đoạn đến ngày vào công đoạn kế tiếp, hoặc đến hôm nay nếu là công đoạn hiện tại)
  function getHistoryEntryDays(history, index) {
    if (!history || !history[index]) return 0;
    const nextEntry = history[index + 1];
    return calculateStageDays(history[index].date, nextEntry ? nextEntry.date : null);
  }

  // Màu cảnh báo theo công đoạn & số ngày (Bào Tinh & Kho không cảnh báo màu)
  function getStageDaysClass(stage, days) {
    if (stage === 'bao_tinh' || stage === 'kho') return '';
    if (stage === 'say1') {
      if (days >= 15) return 'days-danger';    // từ 15 ngày: đỏ
      if (days >= 10) return '';                // 10-14 ngày: xanh (mặc định)
      return 'days-warning';                    // 0-9 ngày: vàng
    }
    if (stage === 'say2') {
      if (days >= 15) return 'days-danger';     // từ 15 ngày: đỏ
      return 'days-warning';                    // 0-14 ngày: vàng
    }
    return '';
  }

  // ─── VALIDATION KHI NHẬP ──────────────────────────────────────
  function validateBatchInput() {
    const code = (document.getElementById('form-code')?.value || '').trim();
    const lengthVal = parseFloat(document.getElementById('form-length')?.value);
    const widthVal  = parseFloat(document.getElementById('form-width')?.value);
    const thicknessVal = parseFloat(document.getElementById('form-thickness')?.value);
    const quantityVal  = parseInt(document.getElementById('form-quantity')?.value);
    const location = (document.getElementById('form-location')?.value || '').trim();
    const dateVal = document.getElementById('form-date')?.value;

    if (!code) { showToast('Mã lô nan không được để trống!', 'error'); return false; }
    if (!/^\d{6}-\d{2}$/.test(code)) { showToast('Mã lô phải đúng định dạng YYMMDD-NN (VD: 260816-01)!', 'error'); return false; }
    if (!dateVal) { showToast('Ngày tạo/nhập không được để trống!', 'error'); return false; }
    if (!location) { showToast('Vị trí không được để trống!', 'error'); return false; }
    if (!lengthVal || lengthVal <= 0) { showToast('Chiều dài (Dài) phải lớn hơn 0!', 'error'); return false; }
    if (!widthVal || widthVal <= 0) { showToast('Chiều rộng (Rộng) phải lớn hơn 0!', 'error'); return false; }
    if (!thicknessVal || thicknessVal <= 0) { showToast('Độ dày (Dày) phải lớn hơn 0!', 'error'); return false; }
    if (!quantityVal || quantityVal <= 0) { showToast('Số lượng phải lớn hơn 0!', 'error'); return false; }
    return true;
  }

  // ─── FORM VOLUME CALCULATION ──────────────────────────────────
  function setupFormCalculations() {
    const lInput   = document.getElementById('form-length');
    const wInput   = document.getElementById('form-width');
    const tInput   = document.getElementById('form-thickness');
    const qInput   = document.getElementById('form-quantity');
    const volDisp  = document.getElementById('form-calculated-vol');
    function updateVol() {
      const vol = calculateVolume(lInput?.value, wInput?.value, tInput?.value, qInput?.value);
      if (volDisp) volDisp.textContent = `${vol.toFixed(4)} m³`;
    }
    [lInput, wInput, tInput, qInput].forEach(inp => { if (inp) inp.addEventListener('input', updateVol); });
  }

  // ─── NGÀY VÀO CÔNG ĐOẠN (THỰC TẾ) ─────────────────────────────
  // Ngày lô BẮT ĐẦU ở một công đoạn, theo thứ tự ưu tiên:
  //   1) ngày thực tế người dùng khai báo (say2Date / khoDate / baoTinhDate)
  //   2) mốc CUỐI cùng của công đoạn đó trong stageHistory (lô có thể qua đi quay lại)
  //   3) ngày tạo lô (fallback: lô nhập trực tiếp ở công đoạn đó / dữ liệu cũ)
  // Dùng cho thống kê theo tuần & xuất Excel theo công đoạn.
  function getBatchStageEntryDate(batch, stage) {
    if (!batch) return '';
    if (!stage || stage === 'say1') return batch.date || '';
    const overrideKey = stage === 'say2' ? 'say2Date' : stage === 'kho' ? 'khoDate' : stage === 'bao_tinh' ? 'baoTinhDate' : null;
    if (overrideKey && batch[overrideKey]) return batch[overrideKey];
    const entries = (Array.isArray(batch.stageHistory) ? batch.stageHistory : []).filter(h => h && h.stage === stage && h.date);
    if (entries.length) return entries[entries.length - 1].date;
    return batch.date || '';
  }

  // ─── ĐỊNH DẠNG NGÀY dd/mm/yyyy CHO Ô CHỌN NGÀY ────────────────
  // Ô <input type="date"> hiển thị theo ngôn ngữ trình duyệt (thường mm/dd/yyyy).
  // Bộ này phủ một ô chữ dd/mm/yyyy LÊN TRƯỚC ô gốc (ô gốc ẩn đi nhưng vẫn giữ
  // nguyên id + giá trị ISO 'YYYY-MM-DD'), nên toàn bộ logic cũ đọc/ghi .value,
  // lắng nghe 'change'… hoạt động như cũ, còn người dùng nhìn & gõ dd/mm/yyyy.
  const pad2 = n => String(n).padStart(2, '0');

  function isoToDmy(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  }

  function dmyToIso(str) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(str || '').trim());
    if (!m) return '';
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  function fireInputEvent(el, type) {
    try { el.dispatchEvent(new Event(type, { bubbles: true })); } catch (e) { /* môi trường thử nghiệm không có Event */ }
  }

  function enhanceVnDateInput(input) {
    if (!input || input.dataset.vnDate === '1') return;
    const parent = input.parentNode;
    if (!parent || typeof parent.insertBefore !== 'function' || typeof document.createElement !== 'function') return;
    input.dataset.vnDate = '1';

    // Ô chữ hiển thị dd/mm/yyyy cho người dùng
    const txt = document.createElement('input');
    txt.type = 'text';
    txt.id = input.id ? `${input.id}-vn` : '';
    txt.className = input.className || '';
    txt.style.cssText = input.style.cssText || '';
    txt.inputMode = 'numeric';
    txt.autocomplete = 'off';
    txt.placeholder = 'dd/mm/yyyy';
    // required chuyển sang ô chữ (ô gốc ẩn, trình duyệt không focus được để báo lỗi)
    if (input.required) { txt.required = true; input.removeAttribute('required'); }

    parent.insertBefore(txt, input);
    // Ẩn ô gốc NHƯNG vẫn giữ nó được bốc dàn trang (position:fixed, out-of-flow):
    // nếu dùng display:none thì input.showPicker() KHÔNG có điểm neo → bảng lịch
    // bị trình duyệt (Chrome/Edge) đẩy lên góc trên-trái màn hình, rất bất tiện.
    // Ô gốc trong suốt + không nhận chuột; trước khi mở picker sẽ được neo đúng
    // vị trí ô chữ (xem openNativePicker bên dưới).
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.top = '0px';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    input.style.zIndex = '-1';

    const syncTextFromNative = () => {
      const d = isoToDmy(input.value);
      if (txt.value !== d) txt.value = d;
    };

    // Code khác gán .value cho ô gốc (VD: mở modal điền sẵn) → ô chữ tự cập nhật
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      if (desc && desc.set) {
        Object.defineProperty(input, 'value', {
          configurable: true,
          get() { return desc.get.call(input); },
          set(v) { desc.set.call(input, v); const d = isoToDmy(v); if (txt.value !== d) txt.value = d; }
        });
      }
    } catch (e) { /* không ghi đè được thì vẫn chạy qua listener change */ }

    // Người dùng gõ/sửa → ghi ngày chuẩn vào ô gốc + bắn sự kiện cho logic cũ
    txt.addEventListener('input', () => {
      const raw = txt.value.replace(/[^0-9/]/g, '');
      if (raw !== txt.value) txt.value = raw;
      const trimmed = txt.value.trim();
      if (trimmed === '') { input.value = ''; fireInputEvent(input, 'change'); fireInputEvent(input, 'input'); return; }
      const iso = dmyToIso(txt.value);
      if (iso) { input.value = iso; fireInputEvent(input, 'change'); fireInputEvent(input, 'input'); }
    });
    txt.addEventListener('change', () => {
      const trimmed = txt.value.trim();
      const iso = dmyToIso(txt.value);
      if (iso) { input.value = iso; fireInputEvent(input, 'change'); }
      else if (trimmed === '') { input.value = ''; fireInputEvent(input, 'change'); }
      else { showToast('Ngày không hợp lệ — nhập theo dd/mm/yyyy!', 'error'); syncTextFromNative(); }
    });
    // Logic cũ dispatch 'change' lên ô gốc → ô chữ cập nhật theo
    input.addEventListener('change', syncTextFromNative);
    input.addEventListener('input', syncTextFromNative);
    // form.reset() đặt lại giá trị nội bộ (không qua setter) → đồng bộ sau khi reset xong
    const form = input.closest ? input.closest('form') : null;
    if (form) form.addEventListener('reset', () => setTimeout(syncTextFromNative, 0));
    // Bấm vào ô chữ → mở lịch chọn ngày của ô gốc, neo ĐÚNG vị trí ô chữ:
    // đặt ô gốc (invisible) đè lên ô chữ theo tọa độ khung nhìn rồi mới gọi
    // showPicker() — không thì lịch hiện bừa ở góc trên-trái màn hình.
    const openNativePicker = () => {
      try {
        const r = txt.getBoundingClientRect();
        input.style.left = Math.round(r.left) + 'px';
        input.style.top = Math.round(r.top) + 'px';
        input.style.width = Math.max(1, Math.round(r.width)) + 'px';
        input.style.height = Math.max(1, Math.round(r.height)) + 'px';
        if (input.showPicker) input.showPicker();
      } catch (e) { /* trình duyệt chặn */ }
    };
    txt.addEventListener('click', openNativePicker);
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); openNativePicker(); } });

    syncTextFromNative();
  }

  function initVnDateInputs(root) {
    const scope = root && root.querySelectorAll ? root : document;
    if (!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll('input[type="date"]').forEach(enhanceVnDateInput);
  }


  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast  = document.createElement('div');
    toast.className = `toast ${type}`;
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle-2';
    if (type === 'error')   iconName = 'alert-triangle';
    toast.innerHTML = `<i data-lucide="${iconName}"></i> <span>${escapeHTML(message)}</span>`;
    container.appendChild(toast);
    initLucide();
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // ── Vuốt ngang (chuột/cảm ứng) trên canvas biểu đồ để dịch cửa sổ hiển thị ──
  // Dùng cho các biểu đồ có nhiều cột dữ liệu: chỉ vẽ 1 cửa sổ (VD 14 cột máy tính
  // / 7 cột điện thoại), vuốt trái/phải để xem các cột còn lại.
  // opts = {
  //   canDrag : () => bool   — có cần vuốt không (tổng dữ liệu > cỡ cửa sổ)
  //   getStart: () => số     — vị trí cửa sổ hiện tại (đã kẹp trong khoảng hợp lệ)
  //   setStart: (v) => void  — lưu vị trí mới (v đã qua clamp)
  //   clamp   : (v) => số    — kẹp vị trí vào [0, tổng − cỡ cửa sổ]
  //   span    : () => số     — số cột hiển thị (đổi px kéo → số cột)
  //   unit    : () => số     — số cột mỗi bước vuốt (VD 3 cột = 1 ngày; mặc định 1)
  //   onShift : () => void   — vẽ lại biểu đồ sau khi dịch
  // }
  // Trả { dragging, consumeMoved }: chặn hover & click phát sinh ngay sau vuốt.
  // Cỡ cửa sổ hiển thị mặc định theo màn hình: 14 cột máy tính / 7 cột điện thoại.
  function uiChartWinSize() {
    return (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) ? 14 : 7;
  }
  function attachChartPanDrag(canvas, opts) {
    if (!canvas || !canvas.addEventListener || canvas.__panDrag) {
      return { dragging: () => false, consumeMoved: () => false };
    }
    canvas.__panDrag = true;
    if (canvas.style) canvas.style.touchAction = 'pan-y'; // ngang = vuốt biểu đồ, dọc = cuộn trang
    let active = false, startX = 0, baseStart = 0, moved = false, dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (!opts || typeof opts.canDrag !== 'function' || !opts.canDrag()) return;
      active = true; dragging = true;
      startX = e.clientX; baseStart = opts.getStart(); moved = false;
      if (canvas.classList) canvas.classList.add('panning');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!active) return;
      const span = Math.max(1, (opts.span ? opts.span() : uiChartWinSize()) || 1);
      const unit = Math.max(1, (opts.unit ? opts.unit() : 1) || 1); // bước vuốt theo cột
      const colW = Math.max(1, (canvas.clientWidth || 800) / span);
      if (Math.abs(e.clientX - startX) > 6) moved = true;
      const rawTarget = baseStart + Math.round((startX - e.clientX) / (colW * unit)) * unit;
      const target = (opts.clamp ? opts.clamp : (v) => v)(rawTarget);
      if (typeof opts.getStart === 'function' && target !== opts.getStart()) {
        opts.setStart(target);
        if (opts.onShift) opts.onShift();
      }
    });
    const endDrag = () => {
      active = false; dragging = false;
      if (canvas.classList) canvas.classList.remove('panning');
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
    return {
      dragging: () => dragging,
      consumeMoved: () => { const m = moved; moved = false; return m; }
    };
  }

  // ═══════════════════════════════════════════════════════════
  // KHO NAN — TÍNH TOÁN TỒN KHO + SỔ NHẬP/XUẤT (hàm thuần, chỉ đọc state)
  // Dùng chung cho: js/kanban.js (cột Kho) · js/xuong2.js (thẻ "Kho Nan") ·
  // js/planning.js (getNanStockEvents — trừ tồn kế hoạch theo phiếu ĐÃ DUYỆT).
  // Nguyên tắc:
  //   • Mỗi entry 'kho' trong stageHistory = 1 lần NHẬP kho (1 lô có thể ra/vào
  //     kho nhiều lần: lần 1 từ Sấy 1, xuất sang Sấy 2 rồi quay lại kho, ...)
  //     ⇒ Tồn của lô = (số lần nhập × quantity) − Σ phiếu xuất ĐÃ DUYỆT gắn lô,
  //     KHÔNG phải quantity − đã dùng (sai khi lô quay lại kho lần 2).
  //   • Phiếu xuất KHÔNG gắn lô (tổ trưởng khai theo tổng) → tự phân bổ FIFO:
  //     lô vào kho LÂU NHẤT trừ trước, hết mới sang lô kế tiếp.
  //   • Phiếu 'cho_duyet' KHÔNG trừ tồn — chỉ hiện chip chờ Ban lãnh đạo duyệt.
  // ═══════════════════════════════════════════════════════════

  // Nhãn tiếng Việt: mục đích xuất / nguồn xử lý / cách xử lý tồn trung gian
  const KHO_PURPOSE_LABELS = { say2: 'Sấy 2', baotinh: 'Bào Tinh', bullig: 'Bullig', khac: 'Khác' };
  const KHO_SOURCE_LABELS  = { baotinh_loi: 'Thanh lỗi Bào Tinh', bullig_loi: 'Thanh lỗi Chọn thanh Bullig', nan_loai_han: 'Nan Loại hẳn (Bào Tinh / Chọn Nan Thô)', khac: 'Khác (không theo cỡ)' };
  const KHO_METHOD_LABELS  = { tieu_huy: 'Tiêu hủy', tai_che: 'Tái chế' };
  // Thứ tự cột tổng hợp theo mục đích xuất
  const KHO_PURPOSE_ORDER = ['say2', 'baotinh', 'bullig', 'khac'];
  // Nhóm Sấy 1 / Sấy 2 / Kho (khớp NAN_POOL_STAGES của js/planning.js)
  const KHO_POOL_STAGES = ['say1', 'say2', 'kho'];

  // Chuẩn hóa mục đích xuất (giá trị lạ → 'khac')
  function khoNormPurpose(p) { return ['say2', 'baotinh', 'bullig'].includes(p) ? p : 'khac'; }

  // Các entry NHẬP kho của 1 lô — MỖI entry = 1 lần vào kho
  function khoInEntriesOf(b) {
    return getBatchStageHistory(b).filter(h => h && h.stage === 'kho' && h.date);
  }
  // Số lần NHẬP kho (lô không có entry lịch sử nhưng đang ở kho → coi như 1 lần)
  function khoInCountOf(b) {
    if (!b) return 0;
    const n = khoInEntriesOf(b).length;
    return n || (b.stage === 'kho' ? 1 : 0);
  }
  function khoFirstInDateOf(b) { const e = khoInEntriesOf(b); return (e[0] && e[0].date) || b.khoDate || b.date || ''; }
  function khoLastInDateOf(b)  { const e = khoInEntriesOf(b); return (e[e.length - 1] && e[e.length - 1].date) || b.khoDate || b.date || ''; }
  // Số lần lô RA KHỎI kho (mốc 'say2' xuất hiện NGAY SAU mốc 'kho' — quay lại sấy)
  function khoOutRoundCountOf(b) {
    let out = 0, inKho = false;
    getBatchStageHistory(b).forEach(h => {
      if (!h || !h.stage) return;
      if (h.stage === 'kho') inKho = true;
      else if (h.stage === 'say2' && inKho) { out++; inKho = false; }
    });
    return out;
  }
  // NGÀY của TỪNG lần Kho → Sấy 2 (mốc 'say2' ngay sau mốc 'kho').
  // Dùng cho PHIẾU XUẤT TỰ ĐỘNG (mỗi lần chuyển = 1 phiếu, số lượng = số lượng
  // CHUẨN của lô) + nút "Rà soát sổ kho" bù phiếu cho dữ liệu cũ.
  function khoSay2RoundDatesOf(b) {
    const out = [];
    let inKho = false;
    getBatchStageHistory(b).forEach(h => {
      if (!h || !h.stage) return;
      if (h.stage === 'kho') inKho = true;
      else if (h.stage === 'say2' && h.date && inKho) { out.push(String(h.date)); inKho = false; }
    });
    return out;
  }
  // Phần phiếu ĐÃ DUYỆT vượt SỨC CHỨA của lô (thanh) — để CẢNH BÁO thay vì
  // im lặng kẹp tồn về 0 (dữ liệu phiếu bù cũ có thể ghi quá số lượng lô).
  function khoOverAllocOf(b, alloc) {
    if (!b) return 0;
    const a = alloc || khoFifoAllocation();
    const cap = khoInCountOf(b) * (Number(b.quantity) || 0);
    return Math.max(0, (a.byLot.get(b.id) || 0) - cap);
  }

  // Phiếu XUẤT kho ĐÃ DUYỆT — nguồn chính thức trừ tồn
  function khoApprovedXuatNotes() {
    return (state.khoNotes || []).filter(n => n && n.type === 'xuat' && n.status === 'da_duyet');
  }
  // Phiếu xử lý TỒN TRUNG GIAN ĐÃ DUYỆT (tiêu hủy / tái chế) — lọc theo nguồn nếu cần
  function khoApprovedScrapNotes(source) {
    return (state.khoNotes || []).filter(n => n && (n.type === 'tieuhuy' || n.type === 'taiche') &&
      n.status === 'da_duyet' && (!source || n.source === source));
  }

  // PHÂN BỔ FIFO số thanh xuất ĐÃ DUYỆT vào các lô đang ở Kho:
  // trả { byLot: Map(batchId → đã xuất), unallocated: phần chưa gắn được lô (thanh) }
  function khoFifoAllocation(lotsArr) {
    // lotsArr (tuỳ chọn): danh sách lô cần phân bổ phiếu (mặc định = lô ĐANG Ở KHO).
    // Dùng danh sách rộng hơn (Sấy 1 + Sấy 2 + Kho) cho phép ĐỐI CHIẾU "thiếu phiếu"
    // đúng với cả lô vừa rời Kho sang Sấy 2 (nếu chỉ phân bổ lô ở Kho thì phiếu của
    // lô đang Sấy 2 bị tính = 0 → cảnh báo "thiếu phiếu" ảo).
    const src = Array.isArray(lotsArr)
      ? lotsArr.filter(b => b && b.id)
      : (state.batches || []).filter(b => b && b.stage === 'kho');
    const lots = src.slice()
      .sort((a, b) => khoFirstInDateOf(a).localeCompare(khoFirstInDateOf(b)));
    const byLot = new Map(lots.map(b => [b.id, 0]));
    const cap = new Map(lots.map(b => [b.id, khoInCountOf(b) * (Number(b.quantity) || 0)]));
    let unallocated = 0;
    khoApprovedXuatNotes()
      .slice().sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')))
      .forEach(n => {
        // 1) Phần phiếu GẮN LÒ tường minh → trừ đúng lô đó
        (Array.isArray(n.lots) ? n.lots : []).forEach(l => {
          const id = String((l && l.batchId) || '');
          if (id && byLot.has(id)) byLot.set(id, (byLot.get(id) || 0) + (Number(l.qty) || 0));
        });
        const tagged = (Array.isArray(n.lots) ? n.lots : []).reduce((s, l) => s + (Number(l && l.qty) || 0), 0);
        // 2) Phần khai TỔNG → phân bổ FIFO (lô vào kho lâu nhất trừ trước)
        let remain = (Number(n.qty) || 0) - tagged;
        for (const b of lots) {
          if (remain <= 0) break;
          const free = Math.max(0, (cap.get(b.id) || 0) - (byLot.get(b.id) || 0));
          const take = Math.min(free, remain);
          if (take > 0) { byLot.set(b.id, (byLot.get(b.id) || 0) + take); remain -= take; }
        }
        if (remain > 0) unallocated += remain;
      });
    return { byLot, unallocated };
  }

  // Tồn THỰC của 1 lô đang ở Kho (thanh) — lô không ở kho trả 0
  function khoLotRemainingOf(b, alloc) {
    if (!b || b.stage !== 'kho') return 0;
    const a = alloc || khoFifoAllocation();
    const used = a.byLot.get(b.id) || 0;
    return Math.max(0, khoInCountOf(b) * (Number(b.quantity) || 0) - used);
  }


  // Số thanh hệ thống SUY RA đã rời kho của 1 lô (chỉ để ĐỐI CHIẾU với phiếu):
  // bào tinh (sources[].qty) + Bullig gia công (qtyIn) + mỗi lần quay lại Sấy 2 (nguyên lô)
  function khoDerivedOutOf(batchId) {
    const id = String(batchId || '');
    if (!id) return 0;
    const b = (state.batches || []).find(x => x && x.id === id);
    if (!b) return 0;
    let out = 0;
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'tinh') return;
      if (Array.isArray(r.sources) && r.sources.length) {
        r.sources.forEach(s => { if (s && String(s.batchId || '') === id) out += Number(s.qty) || 0; });
      } else if (String(r.batchId || '') === id) {
        out += (Number(r.qtyOk) || 0) + (Number(r.qtyErr) || 0);
      }
    });
    (state.xuong2BulligRecords || []).forEach(r => {
      if (!r || r.kind !== 'gc') return;
      if (Array.isArray(r.sources) && r.sources.length) {
        r.sources.forEach(s => { if (s && String(s.batchId || '') === id) out += (Number(s.qty) || 0); });
      } else if (String(r.batchId || '') === id) {
        out += (r.qtyIn != null ? (Number(r.qtyIn) || 0) : (Number(r.quantity) || 0));
      }
    });
    let inKho = false;
    getBatchStageHistory(b).forEach(h => {
      if (!h || !h.stage) return;
      if (h.stage === 'kho') inKho = true;
      else if (h.stage === 'say2' && inKho) { out += Number(b.quantity) || 0; inKho = false; }
    });
    return out;
  }

  function khoDerivedOutByLot(lots) {
    const outByLot = new Map();
    const add = (batchId, qty) => {
      const id = String(batchId || '');
      if (!id) return;
      outByLot.set(id, (outByLot.get(id) || 0) + (Number(qty) || 0));
    };
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'tinh') return;
      if (Array.isArray(r.sources) && r.sources.length) {
        r.sources.forEach(s => { if (s) add(s.batchId, s.qty); });
      } else {
        add(r.batchId, (Number(r.qtyOk) || 0) + (Number(r.qtyErr) || 0));
      }
    });
    (state.xuong2BulligRecords || []).forEach(r => {
      if (!r || r.kind !== 'gc') return;
      if (Array.isArray(r.sources) && r.sources.length) {
        r.sources.forEach(s => { if (s) add(s.batchId, s.qty); });
      } else {
        add(r.batchId, r.qtyIn != null ? r.qtyIn : r.quantity);
      }
    });
    (lots || []).forEach(b => {
      if (!b || !b.id) return;
      let inKho = false;
      getBatchStageHistory(b).forEach(h => {
        if (!h || !h.stage) return;
        if (h.stage === 'kho') inKho = true;
        else if (h.stage === 'say2' && inKho) {
          add(b.id, b.quantity);
          inKho = false;
        }
      });
    });
    return outByLot;
  }

  // Tổng hợp TỒN KHO hiện tại (vật lý) + TỒN NAN TOÀN NHÓM (Sấy 1/2/Kho) + đối chiếu
  function khoStockSummary(allocation) {
    const lots = (state.batches || []).filter(b => b && b.stage === 'kho');
    const alloc = allocation || khoFifoAllocation();
    let thanh = 0, m3 = 0, live = 0, usedUp = 0, overLots = 0, overThanh = 0, overAckThanh = 0;
    lots.forEach(b => {
      const used = alloc.byLot.get(b.id) || 0;
      const cap = khoInCountOf(b) * (Number(b.quantity) || 0);
      const rem = Math.max(0, cap - used);
      // Phiếu vượt sức chứa lô — TRỪ phần Admin đã "Chốt lệch" (khoOverAck).
      const over = Math.max(0, used - cap);
      const ack = Math.max(0, Number(b.khoOverAck && b.khoOverAck.qty) || 0);
      if (over > 0) overAckThanh += Math.min(ack, over);
      if (over > ack) { overLots++; overThanh += (over - ack); }
      if (rem <= 0) { usedUp++; return; }
      live++;
      thanh += rem;
      m3 += calculateVolume(b.length, b.width, b.thickness, rem);
    });
    // Tồn THẬT (đối chiếu chéo) = Σ nhập − Σ xuất đã duyệt — dùng làm giới hạn
    // duyệt phiếu (không cho tồn âm) và phát hiện phiếu vượt sức chứa của các lô.
    const inTotal = lots.reduce((s, b) => s + khoInCountOf(b) * (Number(b.quantity) || 0), 0);
    const outTotal = khoApprovedXuatNotes().reduce((s, n) => s + (Number(n.qty) || 0), 0);
    const pending = (state.khoNotes || []).filter(n => n && n.status === 'cho_duyet');
    const pendingQty = pending.filter(n => n.type === 'xuat').reduce((s, n) => s + (Number(n.qty) || 0), 0);
    // Tồn nan TOÀN NHÓM ("Tổng nan trong nhà máy") — con số dùng cho KẾ HOẠCH:
    // = số lô ĐANG SẤY (S1+S2, số nguyên bản) + Tồn Kho theo TỪNG LÔ (đã trừ phiếu
    // FIFO) — CÙNG sổ với thanh Tồn Kho nên LUÔN ≥ Tồn Kho, không thể về 0 vô nghĩa.
    // Công thức cũ (Σ số lượng lô 1 lần − Σ toàn bộ phiếu bù) cho số ÂM rồi bị kẹp
    // về 0 khi 189 phiếu bù mục đích 'khac' (273.436 thanh — gồm cả phần quay lại
    // Sấy 2 vẫn nằm trong nhóm) vượt tổng số lượng lô (260.839) — 06/10/2026.
    const pool = (state.batches || []).filter(b => b && KHO_POOL_STAGES.includes(b.stage));
    const poolSay1Thanh = pool.filter(b => b.stage === 'say1').reduce((s, b) => s + (Number(b.quantity) || 0), 0);
    const poolSay2Thanh = pool.filter(b => b.stage === 'say2').reduce((s, b) => s + (Number(b.quantity) || 0), 0);
    const poolSayThanh = poolSay1Thanh + poolSay2Thanh;
    // ĐỐI CHIẾU theo lô: hệ thống suy ra − phiếu đã duyệt. CHỈ đếm phần DƯƠNG
    // (suy ra nhiều hơn phiếu = còn THIẾU phiếu — cần "Tạo phiếu bù"). Phần âm
    // là bình thường: nhiều phiếu xuất hợp lệ (bán, điều chuyển…) không có nguồn
    // suy ra tương ứng nên không phải là "lệch".
    let mismatch = 0;
    const mismatchLots = [];
    // ĐỐI CHIẾU đúng cho CẢ nhóm: phân bổ phiếu trên toàn bộ lô Sấy 1 / Sấy 2 / Kho
    // (trước đây dùng `alloc` chỉ có lô ở Kho ⇒ lô đang Sấy 2 bị coi là chưa có phiếu
    // → cảnh báo Thiếu phiếu kho ảo 46.138 thanh).
    const allocPool = khoFifoAllocation(pool);
    const derivedByLot = khoDerivedOutByLot(pool);
    pool.forEach(b => {
      const d = (derivedByLot.get(String(b.id)) || 0) - (allocPool.byLot.get(b.id) || 0);
      if (d >= 1) { mismatch += d; mismatchLots.push({ id: b.id, code: b.code || '', stage: b.stage, diff: d }); }
    });
    return {
      lots, liveLots: live, usedUpLots: usedUp,
      remainingThanh: thanh, remainingM3: m3,
      honestThanh: Math.max(0, inTotal - outTotal),
      inTotal, outTotal,
      overAlloc: Math.max(0, alloc.unallocated),
      poolLots: pool.length, poolSay1Thanh, poolSay2Thanh, poolSayThanh,
      poolThanh: poolSayThanh + thanh,
      pendingCount: pending.length, pendingQty,
      mismatchThanh: mismatch, mismatchLots,
      overLots, overThanh, overAckThanh
    };
  }

  // Bản đồ ẨN/HIỆN lô ở cột Kho Kanban: lô tồn 0 ẨN (mặc định; state.khoShowUsed
  // = true thì hiện lại) — tránh tưởng "1 lô ra/vào kho nhiều lần" là nhiều lô.
  function khoVisibilityMap() {
    const alloc = khoFifoAllocation();
    const hide = new Set(), remain = new Map();
    (state.batches || []).forEach(b => {
      if (!b || b.stage !== 'kho') return;
      const r = khoLotRemainingOf(b, alloc);
      remain.set(b.id, r);
      if (r <= 0 && !state.khoShowUsed) hide.add(b.id);
    });
    return { hide, remain };
  }

  // ─── SỔ NHẬP/XUẤT KHO (mỗi lô có thể nhiều dòng — luôn ghi rõ LẦN) ──
  // inRows:  [{ date, lotId, code, round, qty, m3, length, width, thickness,
  //             bambooType, useFor, location }]  — mỗi entry 'kho' = 1 dòng NHẬP
  // outRows: [{ date, noteId, purpose, purposeNote, qty, m3, lotIds[], lots[] ({ batchId, qty, loc }), note, createdBy }]
  //          — từ phiếu XUẤT ĐÃ DUYỆT (số chính thức); lots[].loc = vị trí lúc
  //          xuất (snapshot, phiếu mới) hoặc vị trí hiện tại của lô (phiếu cũ).
  // derived: [{ date, kind 'baotinh'|'bullig'|'say2', lotId, code, qty }]
  //          — số hệ thống suy ra (CHỈ để đối chiếu, không trừ tồn)
  function khoLedgerEvents() {
    const inRows = [], outRows = [], derived = [];
    const codeOf = id => { const b = (state.batches || []).find(x => x && x.id === id); return b ? (b.code || '') : ''; };
    (state.batches || []).forEach(b => {
      if (!b) return;
      let round = 0;
      getBatchStageHistory(b).forEach(h => {
        if (!h || h.stage !== 'kho' || !h.date) return;
        round++;
        const qty = Number(b.quantity) || 0;
        inRows.push({
          date: h.date, lotId: b.id, code: b.code || '', round, qty,
          m3: calculateVolume(b.length, b.width, b.thickness, qty),
          length: b.length, width: b.width, thickness: b.thickness,
          bambooType: b.bambooType || '', useFor: b.useFor || '', location: b.location || ''
        });
      });
      // Mỗi lần quay lại Sấy 2 (mốc 'say2' sau mốc 'kho') = 1 dòng suy ra
      let inKho = false;
      getBatchStageHistory(b).forEach(h => {
        if (!h || !h.stage) return;
        if (h.stage === 'kho') inKho = true;
        else if (h.stage === 'say2' && h.date && inKho) {
          derived.push({ date: h.date, kind: 'say2', lotId: b.id, code: b.code || '', qty: Number(b.quantity) || 0 });
          inKho = false;
        }
      });
    });
    khoApprovedXuatNotes().forEach(n => {
      const lots = (Array.isArray(n.lots) ? n.lots : []).map(l => {
        const id = String((l && l.batchId) || '');
        const b = (state.batches || []).find(x => x && x.id === id);
        return {
          batchId: id,
          qty: Number((l && l.qty) || 0),
          loc: String((l && l.loc) || (b && b.location) || '')
        };
      });
      outRows.push({
        date: n.date || '', noteId: n.id, purpose: khoNormPurpose(n.purpose),
        purposeNote: n.purposeNote || '', qty: Number(n.qty) || 0, m3: Number(n.m3) || 0,
        lotIds: lots.map(l => l.batchId).filter(Boolean), lots,
        note: n.note || '', createdBy: n.createdByName || n.createdBy || '',
        approverName: n.approverName || ''
      });
    });
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'tinh' || !r.date) return;
      const srcs = (Array.isArray(r.sources) && r.sources.length)
        ? r.sources
        : [{ batchId: r.batchId, qty: (Number(r.qtyOk) || 0) + (Number(r.qtyErr) || 0) }];
      srcs.forEach(s => {
        const id = String((s && s.batchId) || '');
        const qty = Number(s && s.qty) || 0;
        if (id && qty > 0) derived.push({ date: r.date, kind: 'baotinh', lotId: id, code: codeOf(id), qty });
      });
    });
    (state.xuong2BulligRecords || []).forEach(r => {
      if (!r || r.kind !== 'gc' || !r.date) return;
      const srcs = (Array.isArray(r.sources) && r.sources.length)
        ? r.sources
        : [{ batchId: r.batchId, qty: r.qtyIn != null ? (Number(r.qtyIn) || 0) : (Number(r.quantity) || 0) }];
      srcs.forEach(s => {
        const id = String((s && s.batchId) || '');
        const qty = Number(s && s.qty) || 0;
        if (id && qty > 0) derived.push({ date: r.date, kind: 'bullig', lotId: id, code: codeOf(id), qty });
      });
    });
    const byDateDesc = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));
    inRows.sort(byDateDesc); outRows.sort(byDateDesc); derived.sort(byDateDesc);
    return { inRows, outRows, derived };
  }

  // Khóa kỳ sổ: 'day' = theo ngày · 'tuan' = theo tuần ISO · 'thang' = theo tháng
  function khoPeriodKeyOf(date, mode) {
    const d = String(date || '');
    if (!d) return '';
    if (mode === 'tuan') return getISOWeekString(d);
    if (mode === 'thang') return d.slice(0, 7);
    return d;
  }

  // ─── GIỜ SỰ CỐ: NHẬP TAY + PHIẾU BÁO CÁO SỰ CỐ ĐÃ DUYỆT ────────
  // 2 NGUỒN dữ liệu:
  //   ① state.x2StageIncidents = { '<cardId>|<YYYY-MM-DD>': giờ } — NHẬP TAY trên
  //      đầu thẻ ngày của từng công đoạn (hành vi cũ, dùng cho dữ liệu lịch sử /
  //      sửa nhanh khi chưa kịp lập phiếu).
  //   ② state.x2IncidentReports = [{ stage, date, hours, status, ... }] — PHIẾU
  //      BÁO CÁO SỰ CỐ (tab Công Đoạn SX). CHỈ phiếu status 'da_duyet' mới tính.
  // GIỜ SỰ CỐ HIỆU LỰC của (công đoạn, ngày) = TỔNG giờ phiếu ĐÃ DUYỆT; nếu chưa
  // có phiếu duyệt nào thì dùng số NHẬP TAY. Nhờ vậy khi Ban lãnh đạo DUYỆT phiếu,
  // thời gian sự cố tự "link" sang đúng công đoạn + ngày mà KHÔNG phải sửa tay —
  // mọi nơi đọc chung stageIncidentOf() (13 thẻ Xưởng 2 · Than Hóa + Sấy · 8 thẻ
  // Xưởng 1 · Ép Ván · Bảng Tổng Hợp Công Suất · Truy Xuất · Xuất Excel).
  // Cache theo THAM CHIẾU mảng + SỐ PHIÊN BẢN (bumpIncidentCache mỗi lần ghi) để
  // stageIncidentOf() vẫn O(1) dù được gọi hàng nghìn lần khi vẽ bảng.
  let incidentMapRef = null;
  let incidentMapVer = 0;
  let incidentMapValue = null;
  function bumpIncidentCache() {
    incidentMapVer++;
    incidentMapValue = null;
    incidentMapRef = null;
  }
  function incidentReportMap() {
    const list = Array.isArray(state.x2IncidentReports) ? state.x2IncidentReports : [];
    if (incidentMapValue && incidentMapRef === list && incidentMapValue.__ver === incidentMapVer) return incidentMapValue;
    const map = { __ver: incidentMapVer };
    list.forEach((r) => {
      if (!r || !r.date || !r.stage) return;
      const k = `${String(r.stage).trim()}|${String(r.date).trim()}`;
      const slot = map[k] || (map[k] = { approved: 0, approvedCount: 0, pending: 0, rejected: 0 });
      const st = String(r.status || '');
      if (st === 'da_duyet') {
        const h = Number(r.hours);
        if (Number.isFinite(h) && h > 0) { slot.approved += h; slot.approvedCount++; }
      } else if (st === 'cho_duyet') slot.pending++;
      else if (st === 'tu_choi') slot.rejected++;
    });
    // Làm tròn tổng (0,1 + 0,2 → 0,3) để hiệu suất không lệch số lẻ vô nghĩa
    Object.keys(map).forEach((k) => {
      if (k !== '__ver') map[k].approved = Math.round(map[k].approved * 100) / 100;
    });
    incidentMapValue = map;
    incidentMapRef = list;
    return map;
  }
  function incidentReportStatsOf(stage, date) {
    const m = incidentReportMap();
    return m[`${String(stage || '').trim()}|${String(date || '').trim()}`]
      || { approved: 0, approvedCount: 0, pending: 0, rejected: 0 };
  }
  // Tổng giờ sự cố của các PHIẾU ĐÃ DUYỆT (0 = chưa có phiếu nào được duyệt)
  function incidentApprovedHoursOf(stage, date) {
    return incidentReportStatsOf(stage, date).approved || 0;
  }
  function stageIncidentKey(cardId, date) {
    return `${String(cardId || '').trim()}|${String(date || '').trim()}`;
  }
  // GIỜ SỰ CỐ HIỆU LỰC: ưu tiên tổng giờ phiếu ĐÃ DUYỆT, không có thì số nhập tay
  function stageIncidentOf(cardId, date) {
    const auto = incidentApprovedHoursOf(cardId, date);
    if (auto > 0) return auto;
    const v = Number((state.x2StageIncidents || {})[stageIncidentKey(cardId, date)]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
  // Giờ làm VIỆC ĐƯỢC TÍNH = giờ thực − giờ sự cố (không bao giờ < 0)
  function stageEffHours(cardId, date, hours) {
    const h = Number(hours) || 0;
    return Math.max(0, h - stageIncidentOf(cardId, date));
  }
  // Ô NHẬP "Sự cố" đặt trên ĐẦU THẺ NGÀY của từng thẻ công đoạn + CHIP trạng thái:
  //   • Có phiếu ĐÃ DUYỆT  → ô bị KHOÁ (readonly) + chip "🧾 N phiếu đã duyệt"
  //   • Có phiếu CHỜ DUYỆT  → chip "⏳ N chờ duyệt" (chưa trừ giờ)
  //   • Luôn có nút "＋ Báo cáo" → mở form Báo Cáo Sự Cố điền sẵn công đoạn + ngày
  // Uỷ nhiệm `change`/`input` trên document (js/events.js) → xuong2.onStageIncident…
  // Bấm chip/nút → js/events.js đọc data-inc-open / data-inc-new.
  function stageIncidentInputHtml(cardId, date, label) {
    const st = incidentReportStatsOf(cardId, date);
    const manual = Number((state.x2StageIncidents || {})[stageIncidentKey(cardId, date)]);
    const auto = st.approved > 0;
    const v = auto ? st.approved : (Number.isFinite(manual) && manual > 0 ? manual : 0);
    const dmy = formatDateDDMMYY(date);
    const key = `${cardId}|${date}`;
    // CỜ "incident-manual" (Cài Đặt Hệ Thống — mặc định TẮT): cho phép admin bật
    // lại ô NHẬP TAY khi cần chỉnh dữ liệu cũ; tắt (mặc định) = CHỈ ĐỌC, lấy từ
    // phiếu Báo Cáo Sự Cố ĐÃ DUYỆT.
    const manualEdit = flagOn('incident-manual');
    const legacy = (!auto && v > 0);
    const title = auto
      ? `Giờ sự cố ngày ${dmy} lấy từ ${st.approvedCount} phiếu báo cáo sự cố ĐÃ DUYỆT (${v} giờ). Muốn đổi: sửa/xoá phiếu trong "Báo Cáo Sự Cố".`
      : (manualEdit
        ? `Giờ SỰ CỐ CHO PHÉP của ngày ${dmy} (máy hỏng, thiếu nan, mất điện…) — giờ này được TRỪ khỏi giờ làm khi tính CÔNG SUẤT → HIỆU SUẤT. Để trống = 0. Nên lập phiếu "Báo Cáo Sự Cố" để có biên bản + người duyệt.`
        : `Giờ SỰ CỐ của ngày ${dmy} chỉ lấy từ phiếu "Báo Cáo Sự Cố" ĐÃ DUYỆT — KHÔNG nhập tay (Quản Trị có thể mở lại ở Cài Đặt Hệ Thống khi cần sửa dữ liệu cũ).`);
    const chipAuto = auto
      ? `<button type="button" class="x2-inc-chip is-auto" data-inc-open="${escapeHTML(key)}" title="Có ${st.approvedCount} phiếu sự cố ĐÃ DUYỆT cho ${escapeHTML(dmy)} — bấm để xem/sửa phiếu">🧾 ${st.approvedCount} phiếu</button>`
      : '';
    const chipPending = st.pending > 0
      ? `<button type="button" class="x2-inc-chip is-pending" data-inc-open="${escapeHTML(key)}" title="${st.pending} phiếu sự cố đang CHỜ DUYỆT cho ${escapeHTML(dmy)} — chưa trừ vào hiệu suất cho tới khi duyệt">⏳ ${st.pending} chờ</button>`
      : '';
    const chipLegacy = legacy
      ? `<span class="x2-inc-legacy" title="Số giờ sự cố NHẬP TAY từ trước (khi chưa có phiếu) — chỉ đọc, vẫn được tính để không đổi hiệu suất lịch sử">số cũ</span>`
      : '';
    const btnNew = `<button type="button" class="x2-inc-chip is-new" data-inc-new="${escapeHTML(key)}" title="Lập phiếu Báo Cáo Sự Cố cho ngày ${escapeHTML(dmy)} (điền sẵn công đoạn + ngày)">＋ Báo cáo</button>`;
    const valueHtml = manualEdit
      ? `<input type="number" class="x2-say-inc-input" data-x2-incident="${escapeHTML(cardId)}" data-x2-incident-date="${escapeHTML(date)}" min="0" step="any" value="${v > 0 ? v : ''}" placeholder="0"${auto ? ' readonly' : ''} aria-label="Giờ sự cố cho phép">`
      : `<strong class="x2-inc-val" data-x2-incident="${escapeHTML(cardId)}" data-x2-incident-date="${escapeHTML(date)}" data-x2-incident-value="${v}" aria-label="Giờ sự cố (từ phiếu đã duyệt)">${v > 0 ? v : 0} h</strong>`;
    return `<span class="x2-day-inc${auto ? ' is-auto' : ''}${manualEdit ? '' : ' is-readonly'}" title="${escapeHTML(title)}">
      <i data-lucide="alert-triangle"></i> ${escapeHTML(label || 'Sự cố')}:
      ${valueHtml}${manualEdit ? '<small>h</small>' : ''}${chipAuto}${chipPending}${chipLegacy}${btnNew}
    </span>`;
  }

  // ─── NHẬP "1 SỐ HOẶC 1 KHOẢNG SỐ" CHO MỘT Ô ─────────────────────
  // Dùng cho LỰC ÉP NGANG / ĐỨNG (MPa) của form Thêm/Sửa Lượt Ép Ván:
  // người dùng ghi "8-10" nghĩa là máy ép trong khoảng 8 → 10 MPa.
  //   parseNumRange('8-10')  → { ok, empty:false, min:8,  max:10, isRange:true  }
  //   parseNumRange('18')    → { ok, empty:false, min:18, max:18, isRange:false }
  //   parseNumRange('')      → { ok, empty:true,  min:null, max:null }
  // Nhận dấu phân cách - – — ~ ÷ và chữ "đến"; thập phân kiểu Việt Nam (8,5).
  // KHÔNG tự đảo khi số đầu > số sau → trả lỗi để người nhập sửa (tránh hiểu sai số liệu).
  // Đặt ở utils.js để press.js + qc-press.js + report-center.js dùng chung KHÔNG vòng import.
  function parseNumRange(text) {
    const raw = String(text == null ? '' : text).trim();
    if (!raw) return { ok: true, empty: true, min: null, max: null, isRange: false, error: '' };
    const norm = raw
      .replace(/\s*(?:đến|den)\s*/gi, '~')
      .replace(/\s*[-–—~÷]\s*/g, '~')
      .replace(/,/g, '.');
    const parts = norm.split('~').map(s => s.trim());
    if (parts.length > 2 || parts.some(p => p === '')) {
      return { ok: false, empty: false, min: null, max: null, isRange: false, error: 'chỉ nhập 1 số hoặc 1 khoảng (VD: 18 hoặc 8-10)' };
    }
    const nums = parts.map(p => Number(p));
    if (nums.some(n => !Number.isFinite(n))) {
      return { ok: false, empty: false, min: null, max: null, isRange: false, error: 'giá trị phải là số (VD: 18 hoặc 8-10)' };
    }
    if (nums.some(n => n < 0)) {
      return { ok: false, empty: false, min: null, max: null, isRange: false, error: 'không được âm (VD: 18 hoặc 8-10)' };
    }
    const min = nums[0];
    const max = nums.length > 1 ? nums[1] : nums[0];
    if (max < min) {
      return { ok: false, empty: false, min, max, isRange: true, error: 'số đầu phải nhỏ hơn hoặc bằng số sau (VD: 8-10)' };
    }
    return { ok: true, empty: false, min, max, isRange: nums.length > 1 && max > min, error: '' };
  }
  // Hiện lại dạng đã nhập: (8, 10) → "8-10" · (18, 0/undefined) → "18" · rỗng → ''
  // Thập phân hiển thị dấu phẩy (8,5) theo cách ghi tiếng Việt.
  function numRangeText(min, max) {
    const fmt = n => String(n).replace('.', ',');
    const a = Number(min);
    const b = Number(max);
    const aOk = Number.isFinite(a) && a > 0;
    const bOk = Number.isFinite(b) && b > a;
    if (!aOk) return bOk ? fmt(b) : '';
    return bOk ? `${fmt(a)}-${fmt(b)}` : fmt(a);
  }

  // ─── TÁCH DỮ LIỆU THEO CA LÀM VIỆC (2 CA) ────────────────────────
  // Khi bộ phận (Xưởng 2 / Xưởng 1 / QC) được đặt chế độ "Làm ca" ở Bảng bố
  // trí Nhân Sự thì 1 ngày có thể có 2 ca cùng làm 1 công đoạn. Gộp chung 1
  // con số cho cả ngày thì KHÔNG đánh giá được ca nào làm tốt hơn → tách mỗi
  // ca 1 dòng (Người · Giờ HC/TC · Công suất · Hiệu suất).
  // ⚠ NGƯỜI + GIỜ là số THẬT (Bảng bố trí Nhân Sự; HC/TC tách theo cửa sổ ca);
  //    SẢN LƯỢNG mỗi ca là ƯỚC TÍNH — form nhập 1 số lượng cho CẢ NGÀY nên phần
  //    của từng ca được phân bổ theo TỈ LỆ GIỜ LÀM của ca đó (ghi rõ trên UI).
  // Đặt ở utils.js (cùng chỗ stageIncidentOf) để xuong2.js + press.js +
  // qc-final.js dùng chung mà KHÔNG vòng import (hr.js import utils.js).
  // rows: [{ shiftIdx, name, hc, tc }] — hc/tc là GIỜ (đã tách HC/TC theo ca)
  function shiftGroupRows(rows) {
    const map = new Map();
    (rows || []).forEach(r => {
      const k = Number(r.shiftIdx) || 0;
      if (!map.has(k)) map.set(k, { shiftIdx: k, names: [], hc: 0, tc: 0, hours: 0, qty: null });
      const g = map.get(k);
      const nm = String(r.name || '').trim();
      if (nm && !g.names.includes(nm)) g.names.push(nm);
      g.hc += Number(r.hc) || 0;
      g.tc += Number(r.tc) || 0;
      // Sản lượng nhập RIÊNG cho ca (bước sau) — cộng dồn nếu có
      if (r.qty != null && Number.isFinite(Number(r.qty))) {
        g.qty = (g.qty == null ? 0 : g.qty) + Number(r.qty);
      }
    });
    const out = [...map.values()];
    out.forEach(g => { g.hours = g.hc + g.tc; });
    return out.sort((a, b) => a.shiftIdx - b.shiftIdx);
  }

  // Định dạng số kiểu Việt Nam cho khối ca (VD 1.234,5)
  function shiftFmtNum(v, d) {
    return (Number(v) || 0).toLocaleString('vi-VN', {
      minimumFractionDigits: d == null ? 0 : d,
      maximumFractionDigits: d == null ? 2 : d
    });
  }

  // 1 CÔNG ĐOẠN trong khối ca — trả null khi công đoạn đó KHÔNG có ≥2 ca bố trí.
  //   sec = { label, groups, qty, unit ('xe/h'|'kg/h'|'thanh/h'|'m³/h'|'tấm/h'),
  //           rate (định mức tháng CÙNG đơn vị), incHours (giờ sự cố cho phép) }
  function shiftSectionRows(sec) {
    const groups = (sec && sec.groups) || [];
    if (groups.length < 2) return null;
    const totalHours = groups.reduce((s, g) => s + (g.hours || 0), 0);
    const totalQty = (sec.qty == null || !Number.isFinite(Number(sec.qty))) ? null : Number(sec.qty);
    const inc = Number(sec.incHours) || 0;
    const rate = (Number(sec.rate) > 0) ? Number(sec.rate) : null;
    return groups.map(g => {
      const share = totalHours > 0 ? (g.hours / totalHours) : 0;
      // Sản lượng nhập RIÊNG cho ca (bước sau) → dùng số THẬT của ca;
      // chưa có → ƯỚC TÍNH phân bổ theo tỉ lệ giờ làm của ca.
      const ownQty = (g.qty == null) ? null : Number(g.qty);
      const qty = ownQty != null ? ownQty : (totalQty == null ? null : totalQty * share);
      const incH = inc * share;
      const hoursEff = Math.max(0, g.hours - incH);
      const cap = (qty != null && hoursEff > 0) ? (qty / hoursEff) : null;
      const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
      return { shiftIdx: g.shiftIdx, names: g.names, hc: g.hc, tc: g.tc, hours: g.hours, qty, hoursEff, incH, cap, eff };
    });
  }

  // KHỐI "THEO CA" của 1 THẺ NGÀY — trả '' khi không công đoạn nào có ≥2 ca
  // (ngày 1 ca / hành chính → giao diện giữ NGUYÊN như trước).
  // opts = { date, incHours, shiftMeta: { 0: {name,start,end}, 1: {…} }, sections,
  //          perShiftQty } — perShiftQty = true CHỈ khi sản lượng được nhập RIÊNG
  // từng ca (bước sau): lúc đó mới hiện Công suất/Hiệu suất từng ca.
  // ⚠ Khi sản lượng còn ghi CHUNG cho cả ngày (hiện tại) thì công suất mỗi ca
  // theo cách phân bổ tỉ lệ giờ LUÔN bằng nhau ⇒ không so được ca nào tốt hơn,
  // nên KHÔNG hiện hiệu suất từng ca để tránh kết luận sai.
  function shiftBreakdownHtml(opts) {
    const o = opts || {};
    const meta = o.shiftMeta || {};
    const showPerf = o.perShiftQty === true;
    const secs = (o.sections || [])
      .map(s => ({ label: (s && s.label) || '', unit: (s && s.unit) || '', rows: shiftSectionRows(s) }))
      .filter(s => s.rows && s.rows.length > 1);
    if (!secs.length) return '';
    const metaOf = i => meta[i] || meta[String(i)] || null;
    const labelOf = i => { const m = metaOf(i); return (m && m.name) ? m.name : `Ca ${i + 1}`; };
    const timeOf = i => { const m = metaOf(i); return (m && (m.start || m.end)) ? `${m.start || ''}–${m.end || ''}` : ''; };
    const secHtml = secs.map(sec => {
      // Ca có hiệu suất cao nhất — CHỈ khi so được (sản lượng nhập riêng từng ca)
      let best = null;
      if (showPerf) {
        const effs = sec.rows.map(r => r.eff).filter(v => v != null);
        if (effs.length > 1) {
          const maxEff = Math.max.apply(null, effs);
          const top = sec.rows.filter(r => r.eff != null && Math.abs(r.eff - maxEff) < 1e-9).length;
          best = top === 1 ? maxEff : null;   // hòa nhau → KHÔNG gắn ★
        }
      }
      const rowsHtml = sec.rows.map(r => {
        const ppl = r.names.length ? r.names.join(', ') : '—';
        const unitQty = sec.unit ? sec.unit.replace('/h', '') : '';
        const star = (best != null && r.eff != null && Math.abs(r.eff - best) < 1e-9)
          ? '<span class="x2-shift-best" title="Ca có hiệu suất cao nhất trong ngày">★</span>' : '';
        const qtyTxt = r.qty == null ? ''
          : `<span class="x2-shift-qty" title="Sản lượng của ca này là ƯỚC TÍNH — phân bổ theo tỉ lệ giờ làm của ca (form nhập 1 số lượng cho cả ngày)">SL ~<strong>${shiftFmtNum(r.qty, 0)}</strong>${unitQty ? ` ${escapeHTML(unitQty)}` : ''}</span>`;
        const shareTxt = `<span class="x2-shift-share" title="Tỉ lệ giờ làm của ca này trên tổng giờ của cả ngày">${shiftFmtNum(r.hours, 1)}h/ngày</span>`;
        const capTxt = (showPerf && r.cap != null)
          ? `<span class="x2-shift-cap" data-flag-show="see.perf.cap" title="Công suất của ca = sản lượng nhập RIÊNG của ca ÷ giờ hiệu dụng của ca${r.incH > 0 ? ` (đã trừ ${shiftFmtNum(r.incH, 2)}h sự cố)` : ''}">C.suất: <strong>${shiftFmtNum(r.cap)}${sec.unit ? ' ' + escapeHTML(sec.unit) : ''}</strong></span>`
          : '';
        const effTxt = (showPerf && r.eff != null)
          ? `<span class="x2-shift-eff" data-flag-show="see.perf.eff" title="Hiệu suất của ca = công suất ca ÷ định mức tháng">H.suất: <strong style="color:${r.eff >= 100 ? '#16a34a' : r.eff >= 70 ? '#0f766e' : '#b45309'};">${shiftFmtNum(r.eff, 1)}%</strong></span>`
          : '';
        const t = timeOf(r.shiftIdx);
        return `<div class="x2-shift-row" data-shift-idx="${r.shiftIdx}">
          <span class="x2-shift-chip">${escapeHTML(labelOf(r.shiftIdx))}${t ? ` <em>${escapeHTML(t)}</em>` : ''}</span>
          <span class="x2-shift-ppl" title="Người làm ca này (từ Bảng bố trí Nhân Sự): ${escapeHTML(ppl)}"><i data-lucide="users"></i> ${escapeHTML(ppl)}</span>
          <span class="x2-shift-hours"><span class="x2-hours-hc">${shiftFmtNum(r.hc, 1)}h HC</span><span class="x2-hours-tc">${shiftFmtNum(r.tc, 1)}h TC</span></span>
          ${shareTxt}${qtyTxt}${capTxt}${effTxt}${star}
        </div>`;
      }).join('');
      const head = (secs.length > 1 && sec.label) ? `<div class="x2-shift-sec-head">${escapeHTML(sec.label)}</div>` : '';
      return `<div class="x2-shift-sec">${head}${rowsHtml}</div>`;
    }).join('');
    const noteHtml = showPerf ? ''
      : `<div class="x2-shift-note" title="Cách phân bổ hiện tại chia sản lượng của ngày theo TỈ LỆ GIỜ LÀM nên công suất tính ra của 2 ca luôn bằng nhau — không dùng để kết luận ca nào làm tốt hơn."><i data-lucide="info"></i> Sản lượng đang ghi CHUNG cho cả ngày nên số mỗi ca là ước tính; <strong>chưa so được ca nào làm tốt hơn</strong> — cần ghi sản lượng RIÊNG từng ca.</div>`;
    return `<div class="x2-shift-rows" title="Ngày ${formatDateDDMMYY(o.date)} có 2 ca bố trí ở công đoạn này → tách riêng từng ca. NGƯỜI và GIỜ là số THẬT từ Bảng bố trí Nhân Sự; SẢN LƯỢNG mỗi ca là ƯỚC TÍNH (phân bổ theo tỉ lệ giờ làm).">
      <div class="x2-shift-title"><i data-lucide="clock"></i> Theo ca — tách riêng từng ca <em>(người + giờ là số thật)</em></div>
      ${secHtml}
      ${noteHtml}
    </div>`;
  }

  // Options cho Ô "CA" của các form nhập (chỉ dùng khi bộ phận đang ở chế độ
  // "Làm ca"). Chỉ giữ đúng 2 ca chuẩn: index 0 = Ca ngày, index 1 = Ca đêm.
  // Không tạo option rỗng/“Cả ngày / chưa rõ ca”; record cũ thiếu ca mặc định 0
  // ở nơi nạp/sync form.
  function shiftOptionsHtml(meta, selected, emptyLabel) {
    const raw = Number(selected);
    const sel = Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 0;
    const labels = ['Ca ngày', 'Ca đêm'];
    const opts = [];
    [0, 1].forEach(k => {
      const m = (meta || {})[k] || {};
      const time = (m.start || m.end) ? ` (${m.start || ''}–${m.end || ''})` : '';
      opts.push(`<option value="${k}"${sel === k ? ' selected' : ''}>${escapeHTML(labels[k] + time)}</option>`);
    });
    return opts.join('');
  }

  // GỢI Ý CA cho 1 lượt: nếu ngày đó vị trí chỉ có ĐÚNG 1 ca được bố trí thì
  // chọn sẵn ca đó; có ≥2 ca → null (để người dùng tự chọn).
  // rows: [{ shiftIdx }] — các lượt bố trí của vị trí trong ngày.
  function shiftSuggestOf(rows) {
    const set = new Set((rows || []).map(r => Number(r.shiftIdx) || 0));
    return set.size === 1 ? [...set][0] : null;
  }

  // BẢNG HIỆU SUẤT THEO CA của 1 công đoạn trong CÙNG 1 ngày (dùng cho chip so
  // sánh ca nào làm tốt hơn) — sản lượng mỗi ca là SỐ NHẬP RIÊNG của ca đó.
  // totals: [{ shiftIdx, hours, qty }] · opts: { rate, incHours (giờ sự cố ngày) }
  // Trả Map: shiftIdx → { hoursEff, cap, eff, cmp: { delta, better, ref } | null }
  function shiftCompareMap(totals, opts) {
    const o = opts || {};
    const inc = Number(o.incHours) || 0;
    const rate = (Number(o.rate) > 0) ? Number(o.rate) : null;
    const list = (totals || [])
      .filter(t => t && t.shiftIdx != null && Number(t.shiftIdx) >= 0 && Number(t.hours) > 0)
      .map(t => ({ shiftIdx: Number(t.shiftIdx), hours: Number(t.hours) || 0, qty: (t.qty == null ? null : Number(t.qty)) }));
    const totalHours = list.reduce((s, t) => s + t.hours, 0);
    const withEff = list.map(t => {
      const share = totalHours > 0 ? (t.hours / totalHours) : 0;
      const hoursEff = Math.max(0, t.hours - inc * share);
      const cap = (t.qty != null && hoursEff > 0) ? (t.qty / hoursEff) : null;
      const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
      return { shiftIdx: t.shiftIdx, hours: t.hours, qty: t.qty, hoursEff, cap, eff };
    });
    const map = new Map();
    withEff.forEach(t => {
      if (t.eff == null) { map.set(t.shiftIdx, { hoursEff: t.hoursEff, cap: t.cap, eff: null, cmp: null }); return; }
      const others = withEff.filter(x => x.shiftIdx !== t.shiftIdx && x.eff != null);
      let cmp = null;
      if (others.length) {
        const best = others.reduce((m, x) => (x.eff > m.eff ? x : m), others[0]);
        const delta = t.eff - best.eff;
        cmp = { delta, better: delta > 0, ref: best.shiftIdx };
      }
      map.set(t.shiftIdx, { hoursEff: t.hoursEff, cap: t.cap, eff: t.eff, cmp });
    });
    return map;
  }

function setupHScrollNav(selector) {
  if (typeof document === 'undefined' || !document.querySelectorAll) return 0;
  const wraps = document.querySelectorAll(selector);
  wraps.forEach(el => {
    const parent = el.parentElement;
    if (!parent) return;
    let head = null;
    const children = parent.children || [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.classList && (child.classList.contains('x2-cut-table-head') || child.classList.contains('x2-day-head'))) {
        head = child;
        break;
      }
    }
    let nav = el._hscrollNav || (head && head.querySelector ? head.querySelector('.x2-hscroll-nav') : null);
    let row = el._hscrollNavRow || null;
    if (!nav) {
      nav = document.createElement('div');
      nav.className = 'x2-hscroll-nav';
      nav.innerHTML = '<button type="button" class="x2-hscroll-btn" data-hscroll="left" aria-label="Trượt sang trái" title="Xem cột bên trái">‹</button>'
        + '<button type="button" class="x2-hscroll-btn" data-hscroll="right" aria-label="Trượt sang phải" title="Xem cột bên phải">›</button>';
      if (head) {
        const toggle = head.querySelector('.rate-toggle-btn');
        if (toggle) head.insertBefore(nav, toggle); else head.appendChild(nav);
      } else {
        row = document.createElement('div');
        row.className = 'x2-hscroll-row';
        row.appendChild(nav);
        parent.insertBefore(row, el);
      }
      el._hscrollNav = nav;
      el._hscrollNavRow = row;
    }
    const sync = () => {
      const max = el.scrollWidth - el.clientWidth;
      const over = max > 2;
      if (row) row.hidden = !over;
      else nav.hidden = !over;
      if (!over) return;
      const left = nav.querySelector('[data-hscroll="left"]');
      const right = nav.querySelector('[data-hscroll="right"]');
      if (left) left.disabled = el.scrollLeft <= 2;
      if (right) right.disabled = el.scrollLeft >= max - 2;
    };
    if (el.dataset.hscrollReady !== '1') {
      el.dataset.hscrollReady = '1';
      el.addEventListener('scroll', sync, { passive: true });
      nav.addEventListener('click', e => {
        const button = e.target && e.target.closest ? e.target.closest('[data-hscroll]') : null;
        if (!button) return;
        e.preventDefault();
        const direction = button.getAttribute('data-hscroll') === 'left' ? -1 : 1;
        const step = Math.max(160, Math.round(el.clientWidth * 0.8));
        if (typeof el.scrollBy === 'function') el.scrollBy({ left: direction * step, behavior: 'smooth' });
        else el.scrollLeft += direction * step;
      });
      if (typeof ResizeObserver !== 'undefined') {
        try { new ResizeObserver(sync).observe(el); } catch (e) { /* bỏ qua */ }
      }
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', sync);
    }
    sync();
  });
  return wraps.length;
}

export {
  KHO_METHOD_LABELS,
  KHO_POOL_STAGES,
  KHO_PURPOSE_LABELS,
  KHO_PURPOSE_ORDER,
  KHO_SOURCE_LABELS,
  khoApprovedScrapNotes,
  khoApprovedXuatNotes,
  khoDerivedOutOf,
  khoFifoAllocation,
  khoFirstInDateOf,
  khoInCountOf,
  khoInEntriesOf,
  khoLastInDateOf,
  khoLedgerEvents,
  khoLotRemainingOf,
  khoNormPurpose,
  khoOutRoundCountOf,
  khoSay2RoundDatesOf,
  khoOverAllocOf,
  khoPeriodKeyOf,
  khoStockSummary,
  khoVisibilityMap,
  attachChartPanDrag,
  calculateStageDays,
  calculateVolume,
  dmyToIso,
  escapeHTML,
  formatDateDDMMYY,
  generateBatchCodeYYMMDD,
  getBatchStageEntryDate,
  getBatchStageHistory,
  getHistoryEntryDays,
  getISOWeekString,
  getStageDaysClass,
  getStageDaysLabel,
  initVnDateInputs,
  isoToDmy,
  numRangeText,
  parseNumRange,
  setupFormCalculations,
  showToast,
  shiftBreakdownHtml,
  shiftCompareMap,
  shiftFmtNum,
  shiftGroupRows,
  shiftOptionsHtml,
  shiftSectionRows,
  shiftSuggestOf,
  setupHScrollNav,
  stageEffHours,
  stageIncidentInputHtml,
  bumpIncidentCache,
  incidentReportMap,
  incidentReportStatsOf,
  incidentApprovedHoursOf,
  stageIncidentKey,
  stageIncidentOf,
  uiChartWinSize,
  validateBatchInput
};
