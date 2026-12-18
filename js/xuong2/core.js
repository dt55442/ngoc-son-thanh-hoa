// js/xuong2/core.js ? t?ch t? js/xuong2.js (Pha 2 d?n d?p tab C?ng ?o?n SX)
import { firePushSync, requireRatePermission } from '../cloud.js';
import { hrAssignmentsOf, hrEmpById, hrPosById, hrShiftCfg, hrSplitHoursHCDate, hrAssignmentInterval, hrDataVersion } from '../hr.js';
import { supplierKey } from '../suppliers.js';
import { STORAGE_KEY_X2_CAP_RATE, state } from '../state.js';
import { calculateVolume, escapeHTML, generateBatchCodeYYMMDD, getISOWeekString, setupHScrollNav, showToast, shiftBreakdownHtml, shiftCompareMap, shiftGroupRows, shiftOptionsHtml, stageIncidentOf } from '../utils.js';
import { X2_KG_PER_CART_DEFAULT } from '../x2-pool.js';
import { isThanHoaPos } from './than-hoa-say.js';
import { renderXuong2CutTable } from './cut-chon.js';
import { openX2Card } from './launcher.js';
import { isBulligGcPos, isBulligCtPos } from './bullig.js';
import { isCatVanPos, isXeThanhPos } from './cat-van.js';
import { isBaoVanPos, isChaThungPos } from './bao-van.js';
import { isBaoTinhPos } from './bao-tinh.js';
import { isX1CatOngPos, isX1SaySinhPos, isX1BocPos, x1ChainSpecByKey } from './xuong1.js';

  function storageModule() {
    return import('./storage.js').catch(() => null);
  }

  function todayISO() {
    return new Date().toISOString().split('T')[0];
  }

  // ─── HẰNG SỐ: CÁC VỊ TRÍ CÔNG ĐOẠN XƯỞNG 2 (launcher) ────────
  // 12 vị trí theo đúng LUỒNG SX (thứ tự hiển thị trong #x2-cards-grid —
  // index.html). Bổ sung vị trí mới: thêm 1 thẻ button trong index.html
  // + 1 dòng ở đây (cardId ↔ id ô đếm trên thẻ).
  //   soon: true → thẻ chỉ là LAUNCHER PLACEHOLDER (bảng chi tiết hiện ghi
  //   chú "Sắp có" — .x2-soon-note). Khi bổ sung chức năng cho vị trí:
  //   gỡ cờ `soon`, viết hàm render riêng + thêm nhánh trong x2OpenCard.
  const X2_CARD_DEFS = {
    'x2-bo-luong-card':     { el: 'x2-mini-count-bo-luong' },                   // Bốc Luồng (ĐÃ CÓ chức năng)
    'x2-cut-card':          { el: 'x2-mini-count-cut' },                      // Cắt Chọn (ĐÃ CÓ chức năng)
    'x2-bo-ong-card':       { el: 'x2-mini-count-bo-ong' },                   // Bổ Ống (ĐÃ CÓ chức năng)
    'x2-bao-tho-card':      { el: 'x2-mini-count-bao-tho' },                  // Chạy Máy Bào Thô (ĐÃ CÓ chức năng)
    'x2-chon-nan-tho-card': { el: 'x2-mini-count-chon-nan-tho' },            // Chọn Nan Thô (ĐÃ CÓ chức năng)
    'x2-than-hoa-card':     { el: 'x2-mini-count-than-hoa' },                 // Than Hóa + Sấy (CHỨA BẢNG KANBAN lô nan)
    'x2-kho-card':          { el: 'x2-mini-count-kho' },                      // Kho Nan (tồn · phiếu xuất/tiêu hủy/tái chế + sổ theo kỳ)
    'x2-bao-tinh-card':     { el: 'x2-mini-count-bao-tinh' },                 // Bào Tinh (ĐÃ CÓ chức năng)
    'x2-ep-van-card':       { el: 'x2-mini-count-ep-van' },                    // Ép Ván (ĐÃ CÓ chức năng — 2 khung: Lượt Ép / Biểu Đồ)
    'x2-bullig-card':       { el: 'x2-mini-count-bullig' },                   // Bullig (ĐÃ CÓ chức năng — Gia công + Chọn thanh)
    'x2-xu-ly-loi-card':    { el: 'x2-mini-count-xu-ly-loi' },                // Xử lý lỗi (Cắt · Xẻ · Bào · Chà · Bó Thanh Tóp)
    // Alias THẺ CŨ — giữ dữ liệu/logic/hàm cũ, không còn launcher riêng.
    'x2-cat-van-card':      { el: 'x2-mini-count-cat-van' },
    'x2-bao-van-card':      { el: 'x2-mini-count-bao-van' },
    'x2-ho-tro-card':       { el: 'x2-mini-count-ho-tro' },                    // Hỗ Trợ + Công Đoạn Lẻ (CÓ chức năng — 2 vùng: nhập liệu + lịch sử)
    'x2-phu-pham-card':     { el: 'x2-mini-count-phu-pham' },                  // Phụ Phẩm & Băm + Cân đối + Kiểm kê (Giai đoạn 2/3)

    // ─── XƯỞNG 1 — 8 CÔNG ĐOẠN + KHO NAN ───────────────────────
    // Thứ tự theo LUỒNG SX: Cắt Ống → Sấy Sinh → Bốc → Lọc Ống →
    // Cắt Mắt → Bổ → Phơi Sấy → Lọc Thanh/Bó Xô.
    // ws: 'x1' → thẻ thuộc khối Xưởng 1 (ẩn/hiện theo công tắc XƯỞNG 1/2);
    // `soon: true` → launcher placeholder, mở ra chỉ có chú thích "Sắp có".
    // Gỡ cờ soon = viết hàm render riêng + thêm nhánh trong x2OpenCard.
    'x1-cat-ong-card':      { el: 'x2-mini-count-x1-cat-ong',   ws: 'x1' },             // Cắt Ống (CÓ chức năng)
    'x1-say-sinh-card':     { el: 'x2-mini-count-x1-say-sinh',  ws: 'x1' },             // Sấy Sinh (CÓ chức năng)
    'x1-boc-card':          { el: 'x2-mini-count-x1-boc',       ws: 'x1' },             // Bốc (CÓ chức năng)
    'x1-loc-ong-card':      { el: 'x2-mini-count-x1-loc-ong',   ws: 'x1' },             // Lọc Ống
    'x1-cat-mat-card':      { el: 'x2-mini-count-x1-cat-mat',   ws: 'x1' },             // Cắt Mắt
    'x1-bo-card':           { el: 'x2-mini-count-x1-bo',        ws: 'x1' },             // Bổ
    'x1-phoi-say-card':     { el: 'x2-mini-count-x1-phoi-say',  ws: 'x1' },             // Phơi Sấy
    'x1-loc-thanh-card':    { el: 'x2-mini-count-x1-loc-thanh', ws: 'x1' },             // Lọc Thanh / Bó Xô
    'x1-kho-card':          { el: 'x2-mini-count-x1-kho', ws: 'x1' },                   // Kho Nan Xưởng 1
    'x1-nan-plan-card':     { el: 'x2-mini-count-x1-nan-plan', ws: 'x1' }               // Kế hoạch xuất nan Xưởng 1
  };


  // ─── NÚT DÙNG CHUNG Ở TAB CÔNG ĐOẠN (Lịch Sử + Xuất Dữ Liệu X2) ──
  // Mỗi thẻ Xưởng 2 → VÙNG DỮ LIỆU (khóa trong DOMAINS của history.js) và
  // NGUỒN XUẤT Excel (khóa trong X2_EXPORT_SOURCES của export-xlsx.js) để 2 nút
  // dùng chung tự phục vụ đúng thẻ đang mở.
  const X2_CARD_HISTORY_DOMAIN = {
    'x2-bo-luong-card': 'xuong2BoluongRecords',
    'x2-cut-card': 'xuong2CutRecords',
    'x2-bo-ong-card': 'xuong2BoOngRecords',
    'x2-bao-tho-card': 'xuong2BaoThoRecords',
    'x2-chon-nan-tho-card': 'xuong2ChonNanThoRecords',
    'x2-than-hoa-card': 'batches',
    'x2-kho-card': 'khoNotes',
    'x2-bao-tinh-card': 'xuong2BaoTinhRecords',
    'x2-bullig-card': 'xuong2BulligRecords',
    'x2-xu-ly-loi-card': 'xuong2XuLyLoiRecords',
    'x2-cat-van-card': 'xuong2CatVanRecords',
    'x2-bao-van-card': 'xuong2BaoVanRecords',
    'x2-ho-tro-card':  'xuong2HoTroRecords',
    'x2-phu-pham-card': 'x2PhuPhamRecords',
    'x2-ep-van-card': 'pressRecords',
    // XƯỞNG 1 — 8 công đoạn + Kho Nan (05/10/2026)
    'x1-cat-ong-card': 'xuong1CatOngRecords',
    'x1-say-sinh-card': 'xuong1SaySinhRecords',
    'x1-boc-card': 'xuong1BocRecords',
    'x1-loc-ong-card': 'xuong1LocOngRecords',
    'x1-cat-mat-card': 'xuong1CatMatRecords',
    'x1-bo-card': 'xuong1BoRecords',
    'x1-phoi-say-card': 'xuong1PhoiSayRecords',
    'x1-loc-thanh-card': 'xuong1LocThanhRecords',
    'x1-kho-card': 'xuong1LocThanhRecords',
    'x1-nan-plan-card': 'x1NanPlans'
  };
  const X2_CARD_EXPORT_SOURCE = {
    'x2-bo-luong-card': 'boluong',
    'x2-cut-card': 'cut',
    'x2-bo-ong-card': 'boong',
    'x2-bao-tho-card': 'baotho',
    'x2-chon-nan-tho-card': 'chonnan',
    'x2-than-hoa-card': 'batch',
    'x2-kho-card': 'kho',
    'x2-bao-tinh-card': 'baotinh',
    'x2-bullig-card': 'bullig',
    'x2-xu-ly-loi-card': 'xulyloi',
    'x2-cat-van-card': 'catvan',
    'x2-bao-van-card': 'baovan',
    'x2-ho-tro-card':  'hotro',
    'x2-phu-pham-card': 'phupham',
    'x2-ep-van-card': 'epvan',
    // XƯỞNG 1 — 8 công đoạn + Kho Nan (17/10/2026): trước đây KHÔNG khai báo nên nút
    // "Xuất Dữ Liệu" của thẻ X1 rơi về 'batch' (xuất nhầm Lô nan).
    'x1-cat-ong-card':   'x1catong',
    'x1-say-sinh-card':  'x1saysinh',
    'x1-boc-card':       'x1boc',
    'x1-loc-ong-card':   'x1locong',
    'x1-cat-mat-card':   'x1catmat',
    'x1-bo-card':        'x1bo',
    'x1-phoi-say-card':  'x1phoisay',
    'x1-loc-thanh-card': 'x1locthanh',
    'x1-kho-card': 'x1locthanh',
    'x1-nan-plan-card': 'x1nanplan'
  };
  // Thẻ đang mở (null = không thẻ nào) — Lịch Sử/Xuất Excel dùng chung + gợi ý AI
  function x2OpenCardId() { return openX2Card ? openX2Card.id : null; }
  function x2OpenCardHistoryDomain() {
    const id = x2OpenCardId();
    return (id && X2_CARD_HISTORY_DOMAIN[id]) || '';
  }
  function x2OpenCardExportSource() {
    const id = x2OpenCardId();
    return (id && X2_CARD_EXPORT_SOURCE[id]) || 'batch';
  }

  // ─── NGUỒN DỮ LIỆU: NGUYÊN LIỆU ĐẦU VÀO CỦA XƯỞNG 2 ──────────
  // Các lượt nhập nguyên liệu cho vị trí 'xuong-2' ở tab Nguyên Liệu
  // (Luồng cây xô, Luồng ống, ...) — mới nhất lên đầu.
  function xuong2MaterialInputs() {
    return [...(state.materialRecords || [])]
      .filter(r => r.location === 'xuong-2')
      .sort((a, b) => {
        if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }

  // Mã số của lần nhập nguyên liệu — trường SẮP BỔ SUNG bên tab Nguyên Liệu.
  // Đọc dự phòng nhiều tên trường ('code' / 'matCode' / 'maSo') để khi tab
  // Nguyên Liệu thêm mã số, thẻ Cắt Chọn TỰ ĐỘNG link ra không cần sửa gì.
  function materialCodeOf(rec) {
    if (!rec) return '';
    return String(rec.code ?? rec.matCode ?? rec.maSo ?? '').trim();
  }

  // `materialInputWeightOf` đã chuyển sang js/x2-pool.js (sổ nhóm dùng chung,
  // tránh chép lại công thức ở nhiều module) — import ở đầu file.

  const fmtKg = v => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const fmtRatio = v => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 });

  // ─── GIỮ LỰA CHỌN CỦA Ô CHỌN KHI VẼ LẠI DANH SÁCH (18/10/2026) ────────
  // Mỗi lần thẻ chi tiết được vẽ lại (renderAll khi đồng bộ mây, chuyển tab,
  // mở lại thẻ…) các hàm fill*Options dựng lại toàn bộ <option>. Trình duyệt
  // đặt lại selectedIndex = 0 sau khi gán innerHTML ⇒ ô chọn TỰ NHẢY VỀ DÒNG
  // ĐẦU TIÊN, mà danh sách luôn xếp MỚI NHẤT LÊN ĐẦU ⇒ "nhảy về lô mới nhất"
  // dù người dùng đang chọn lô khác giữa lúc nhập liệu.
  // Helper này:
  //   • danh sách KHÔNG đổi → bỏ qua (không phá DOM, không đóng dropdown
  //     đang mở, không mất con trỏ);
  //   • danh sách đổi nhưng option đang chọn VẪN CÒN → trả lại đúng lựa chọn
  //     cũ (chỉ khi lô đã hết/hết tồn mới rơi về option đầu — đúng nghiệp vụ).
  const x2SelHtmlCache = new Map();
  function setX2SelectOptions(sel, html) {
    if (!sel) return;
    const key = sel.id || '';
    const prev = String(sel.value == null ? '' : sel.value);
    if (key && x2SelHtmlCache.get(key) === html) return; // danh sách y nguyên
    sel.innerHTML = html;
    if (key) x2SelHtmlCache.set(key, html);
    if (prev && String(sel.innerHTML || '').includes(`value="${escapeHTML(prev)}"`)) sel.value = prev;
  }

  // ─── form.reset() LÀM MẤT LỰA CHỌN Ô CHỌN NGUỒN (19/10/2026) ──────────
  // Trình duyệt quy ước: form.reset() đưa <select> về option ĐẦU TIÊN (không
  // có option nào mang `selected` mặc định). Danh sách nguồn luôn xếp MỚI NHẤT
  // lên đầu ⇒ mỗi lần Lưu lượt / Xoá lượt đang sửa (đều gọi resetX1*Form) là
  // ô chọn tự nhảy về nguồn mới nhất, mất nguồn người dùng đang làm.
  // Cách sửa: CHỤP nguồn đang chọn TRƯỚC khi reset rồi TRẢ LẠI NGAY sau reset
  // (trước khi fill*Options) — nhờ vậy `prev` bên trong setX2SelectOptions
  // chính là nguồn người dùng, kể cả nhánh cache "danh sách y nguyên".
  // Nguồn đã hết tồn (bị lọc khỏi danh sách) → giá trị trả lại không còn option
  // ⇒ để trống, fill*Options tự chọn nguồn còn hàng đầu tiên (đúng nghiệp vụ).
  function x1ResetKeepingSelect(formEl, selId) {
    const sel = document.getElementById(selId);
    const keep = sel ? String(sel.value == null ? '' : sel.value) : '';
    if (formEl) formEl.reset();
    if (sel && keep) sel.value = keep;
    return keep;
  }

  // ─── TỒN CHƯA CẮT + MÃ NCC + NGƯỜI CẮT (nguồn tab Nhân Sự) ────
  // Tồn hiện tại = các lô nguyên liệu đầu vào Xưởng 2 CHƯA có lượt cắt/chọn nào
  function cutMaterialIds() {
    return new Set((state.xuong2CutRecords || []).map(r => r.materialId).filter(Boolean));
  }
  function xuong2PendingInputs() {
    const cutIds = cutMaterialIds();
    return xuong2MaterialInputs().filter(r => !cutIds.has(r.id));
  }
  // Mã NCC từ Bảng Thông Tin Nhà Cung (khớp tên mềm "Tế" ≡ "Nhà Tế")
  function supplierCodeOf(name) {
    const k = supplierKey(name);
    if (!k) return '';
    const sup = (state.suppliers || []).find(s => supplierKey(s.name) === k);
    return sup ? String(sup.code || '').trim() : '';
  }
  // ─── NGƯỜI LÀM + THỜI GIAN LÀM — TỰ ĐỘNG từ tab Nhân Sự ────────
  // Nguồn: Bảng bố trí vị trí theo ngày (hrAssignments) — các lượt bố trí tại
  // bộ phận "Xưởng 2" vào ĐÚNG VỊ TRÍ công đoạn (Cắt Chọn / Bổ Ống...) đúng
  // ngày. Trả về MẢNG (một ngày có thể nhiều người/ca) để tính công suất:
  // [{ employeeId, name, positionName, shiftIdx, start, end }]
  // Tên vị trí so khớp MỀM: bỏ dấu, không phân biệt hoa/thường (isCutSelectPos
  // → "cắt chọn" — KHÔNG nhầm "Cắt ván"; isBoOngPos → "bổ ống", khớp cả
  // "Bổ Ống", "Bổ ống 2"...).
  // ─── CACHE TRA CỨU NHÂN SỰ (tối ưu tốc độ — 12/2026) ─────────
  // Đo thật: boot/chuyển tab gọi hrAssignmentsAt HÀNG CHỤC NGHÌN LẦN cho
  // cùng (ngày, vị trí) → normPosName + lọc/sort bố trí chiếm ~4,4s.
  // Cache theo (ngày → bộ phận → hàm khớp vị trí); tự xóa khi dữ liệu
  // Nhân sự đổi (hrDataVersion / tham chiếu–độ dài mảng đổi).
  const POS_NAME_CACHE_MAX = 4000;
  const posNameNormCache = new Map();
  function normPosName(name) {
    const key = String(name || '');
    const hit = posNameNormCache.get(key);
    if (hit !== undefined) return hit;
    const out = key.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ').trim();
    if (posNameNormCache.size >= POS_NAME_CACHE_MAX) posNameNormCache.clear();
    posNameNormCache.set(key, out);
    return out;
  }
  function isNonEfficiencyEvaluationPosition(name) {
    const normalized = normPosName(name).replace(/đ/g, 'd');
    const compact = normalized.replace(/\s*\/\s*/g, '/');
    return normalized.includes('ho tro') ||
      compact.includes('tt/tp') ||
      normalized.includes('to truong') ||
      normalized.includes('to pho');
  }
  function isCutSelectPos(name) {
    return normPosName(name).includes('cat chon');
  }
  // Vị trí BỐC LUỒNG (chứa "bốc luồng") — khớp "Bốc Luồng", "Bốc luồng 2"...
  function isBocLuongPos(name) {
    return normPosName(name).includes('boc luong');
  }
  function isBoOngPos(name) {
    return normPosName(name).includes('bo ong');
  }
  // Vị trí CHẠY MÁY BÀO THÔ (chứa "bào thô") — KHÔNG nhầm "Bào tinh"/"Bào ván"
  function isBaoThoPos(name) {
    return normPosName(name).includes('bao tho');
  }
  // Vị trí CHỌN NAN THÔ (chứa "chọn nan") — khớp "Chọn Nan Thô", "Chọn nan thô 2"...
  function isChonNanPos(name) {
    return normPosName(name).includes('chon nan');
  }
  function isBoThanhTopPos(name) {
    const n = normPosName(name);
    return n.includes('bo thanh') || n.includes('bo thanh top') || n.includes('bo thanh top');
  }
  const HR_ASG_CACHE_MAX_DAYS = 400;
  let hrAsgCache = { gen: null, asgSrc: null, asgLen: -1, empSrc: null, empLen: -1, posSrc: null, posLen: -1, map: new Map() };
  function hrAsgCacheFresh() {
    const gen = (typeof hrDataVersion === 'function') ? hrDataVersion() : -1;
    const asg = state.hrAssignments || [];
    const emp = state.hrEmployees || [];
    const pos = state.hrPositions || [];
    const c = hrAsgCache;
    if (c.gen === gen && c.asgSrc === asg && c.asgLen === asg.length
      && c.empSrc === emp && c.empLen === emp.length
      && c.posSrc === pos && c.posLen === pos.length) return;
    hrAsgCache = {
      gen, asgSrc: asg, asgLen: asg.length,
      empSrc: emp, empLen: emp.length,
      posSrc: pos, posLen: pos.length,
      map: new Map()
    };
  }
  function hrAssignmentsInDepartmentAt(dateVal, department, matchPos) {
    if (!dateVal) return [];
    hrAsgCacheFresh();
    let byDept = hrAsgCache.map.get(dateVal);
    if (!byDept) {
      // Giới hạn số ngày cache (Map giữ thứ tự chèn) → tránh phình bộ nhớ phiên dài.
      if (hrAsgCache.map.size >= HR_ASG_CACHE_MAX_DAYS) {
        const oldest = hrAsgCache.map.keys().next().value;
        if (oldest !== undefined) hrAsgCache.map.delete(oldest);
      }
      byDept = new Map(); hrAsgCache.map.set(dateVal, byDept);
    }
    let byFn = byDept.get(department);
    if (!byFn) { byFn = new Map(); byDept.set(department, byFn); }
    if (byFn.has(matchPos)) return byFn.get(matchPos).slice();
    const computed = hrAssignmentsOf(dateVal)
      .map(a => {
        const p = hrPosById(a.positionId);
        return { assignment: a, positionName: String((p && p.name) || '').trim() };
      })
      .filter(({ assignment, positionName }) =>
        String(assignment.department || '').trim() === department && matchPos(positionName))
      .sort((a, b) => String(a.assignment.start || '').localeCompare(String(b.assignment.start || '')))
      .map(({ assignment: a, positionName }) => {
        const e = hrEmpById(a.employeeId);
        return {
          employeeId: a.employeeId || '',
          name: String((e && e.name) || a.employeeId || '').trim(),
          positionName,
          shiftIdx: Number(a.shiftIdx) || 0,
          start: String(a.start || '').trim(),
          end: String(a.end || '').trim()
        };
      });
    byFn.set(matchPos, computed);
    return computed.slice();
  }
  // Bố trí của 1 vị trí trong ngày (matchPos = hàm khớp tên vị trí)
  function hrAssignmentsAt(dateVal, matchPos) {
    return hrAssignmentsInDepartmentAt(dateVal, 'Xưởng 2', matchPos);
  }
  function hrCutAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isCutSelectPos); }
  function hrBoluongAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBocLuongPos); }
  function hrBoOngAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBoOngPos); }
  function hrBaoThoAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBaoThoPos); }
  function hrChonNanAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isChonNanPos); }
  function isChonStreamPos(name) {
    const n = normPosName(name).replace(/đ/g, 'd');
    return (n.includes('chon') && !n.includes('chon nan')) || n.includes('cat chon');
  }
  function hrChonStreamAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isChonStreamPos); }
  function hrBoThanhTopAssignmentsOf(dateVal) { return hrAssignmentsAt(dateVal, isBoThanhTopPos); }
  // Chuỗi giờ 1 lượt bố trí: "07:00–12:00"; giờ ra TRỐNG = làm đến HẾT CA
  // (mặc định theo quy ước Bảng bố trí Nhân Sự) → hiển thị "07:00 → hết ca"
  const posTimeStr = a => (a.end ? `${a.start}–${a.end}` : `${a.start} → hết ca`);
  const cutTimeStr = posTimeStr; // tên cũ (lượt cắt/chọn) — giữ để không phá code khác

  // ─── THAN HÓA + SẤY: ĐỊNH MỨC 1 LẦN THAN HÓA (theo tháng + công đoạn sấy) ───
  // Mỗi LẦN than hóa là 1 mẻ: đưa nan vào lò than hóa → ra vị trí sấy.
  //   • Sấy 1: mọi lô nan trong lần đó đều qua 105 phút (mặc định)
  //   • Sấy 2: 50 phút (mặc định)
  //   • 1 lần than hóa chứa bao nhiêu m³ → dùng hệ số 2 m³/lần để QUY ĐỔI — CHỈ
  //     còn áp cho DỮ LIỆU CŨ (lô vào sấy TRƯỚC mốc SAY_NO_AUTO_FROM mà không có
  //     mã mẻ): lô 3,5 m³ → 2 lần than hóa.
  // Dữ liệu MỚI (từ 28/09/2026): mỗi lượt bấm "Lưu" của form Thêm Lô Sấy Mới =
  // 1 lần than hóa (mã mẻ sayCharges gắn lên từng lô — batch-modals.js), hoặc
  // điền tay số lần ở ô "Số lần TH" của bảng thống kê để ghi đè.
  const XE_RATE_LEGACY_MAX = 100;   // xe/h không thể > 100 ⇒ số lớn hơn = kg/h cũ
  function xeRateOf(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    // Đơn vị hiện hành là kg/h. Giữ nguyên cả số nguyên kg/h và số thập phân
    // kg/h mới nhập để không biến 0,8 thành 480 kg/h.
    return n;
  }
  // Số xe dùng cho CÔNG SUẤT/HIỆU SUẤT của 1 lượt:
  // ưu tiên SỐ XE THẬT; thiếu (lô cũ / luồng ống) → suy từ KL ÷ KL/xe.
  //   est = true nghĩa là số XE TƯƠNG ĐƯƠNG (ước tính) — cần hiển thị dấu "≈".
  function xeCartsOf(cartsVal, kgVal, kgPerCartVal) {
    const real = Number(cartsVal) || 0;
    if (real > 0) return { carts: real, est: false };
    const kg = Number(kgVal) || 0;
    const per = Number(kgPerCartVal) > 0 ? Number(kgPerCartVal) : X2_KG_PER_CART_DEFAULT;
    if (!(kg > 0) || !(per > 0)) return { carts: 0, est: true };
    // GIỮ NGUYÊN độ chính xác (không làm tròn) để hiệu suất khớp cách tính theo
    // kg trước đây — chỉ làm tròn lúc HIỂN THỊ.
    return { carts: kg / per, est: true };
  }
  // Nhãn số xe: "40" (thật) · "≈ 40" (tương đương từ kg)
  function xeTextOf(carts, est) {
    const n = Number(carts) || 0;
    if (!(n > 0)) return '—';
    return `${est ? '≈ ' : ''}${fmtKg(n)}`;
  }

  // ─── ĐỊNH MỨC CÔNG SUẤT CẮT (SỐ XE/GIỜ) THEO TỪNG THÁNG ──────
  // Người quản lý đặt riêng cho từng tháng (VD tháng 10 = 3,33 xe/h) — nguồn
  // cho cột "Hiệu suất" = Công suất thực tế (xe/h) ÷ Định mức (xe/h).
  // Số cũ khai theo kg/h (1800–3000) được `xeRateOf()` quy đổi ÷ 600 khi đọc.
  function loadX2CapRates() {
    const raw = localStorage.getItem(STORAGE_KEY_X2_CAP_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.x2CapRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.x2CapRates = {}; }
    } else {
      state.x2CapRates = {};
    }
  }

  function saveX2CapRates() {
    try {
      localStorage.setItem(STORAGE_KEY_X2_CAP_RATE, JSON.stringify(state.x2CapRates || {}));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?).', 'error');
    }
    // Ghi file + đồng bộ mây (định mức ít đổi — gọn, gởi cùng dữ liệu)
    if (state.fileStorage.connected) {
      storageModule().then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // Hai định mức kg/h của tháng chứa dateVal.
  // - object {cut,chon}: giá trị lưu trực tiếp là kg/h, không áp dụng heuristic xe/h.
  // - number thuần (legacy): <=100 quy đổi xe/h nhân 600; >100 coi là kg/h cũ.
  function legacyCutStreamRateKgPerHour(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n <= XE_RATE_LEGACY_MAX) return Math.round(n * 600 * 1000) / 1000;
    return n;
  }
  function directCutStreamRateKgPerHour(v) {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function capRateOf(dateVal) {
    const key = String(dateVal || '').slice(0, 7);
    const raw = (state.x2CapRates || {})[key];
    if (raw && typeof raw === 'object') return directCutStreamRateKgPerHour(raw.cut);
    return legacyCutStreamRateKgPerHour(raw);
  }
  function cutChonRateOf(dateVal) {
    const raw = (state.x2CapRates || {})[String(dateVal || '').slice(0, 7)];
    if (!raw || typeof raw !== 'object') return { cut: legacyCutStreamRateKgPerHour(raw), chon: null };
    return {
      cut: directCutStreamRateKgPerHour(raw.cut),
      chon: directCutStreamRateKgPerHour(raw.chon)
    };
  }

  // Lưu định mức 1 tháng (từ popup "Định mức" trên form nhập)
  function handleX2CapRateSave() {
    if (!requireRatePermission()) return;
    const monthEl = document.getElementById('x2-rate-month');
    const cutEl = document.getElementById('x2-rate-value-cut') || document.getElementById('x2-rate-value');
    const chonEl = document.getElementById('x2-rate-value-chon');
    const month = String((monthEl && monthEl.value) || '').trim();
    const cut = Number((cutEl && cutEl.value) || 0);
    const chon = Number((chonEl && chonEl.value) || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chưa chọn tháng để lưu định mức!', 'error'); return; }
    if (!Number.isFinite(cut) || cut <= 0 || (chonEl && (!Number.isFinite(chon) || chon <= 0))) {
      showToast('Nhập đủ 2 định mức kg/h lớn hơn 0 cho Luồng cây — Cắt và Luồng ống — Chọn!', 'error'); return;
    }
    (state.x2CapRates = state.x2CapRates || {})[month] = chonEl ? { cut: cut, chon: chon } : cut;
    saveX2CapRates();
    renderX2RateBar();
    renderXuong2CutTable(); // cột Hiệu suất tự cập nhật
    showToast(`Đã lưu định mức Cắt ${fmtKg(cut)} kg/h${chonEl ? ` và Chọn ${fmtKg(chon)} kg/h` : ''} cho tháng ${month.slice(5)}!`, 'success');
  }

  // Ô chọn tháng trong popup ĐỊNH MỨC: chọn tháng (gợi ý các tháng có lượt cắt
  // + các tháng đã đặt định mức + tháng hiện tại) — số hiện ra ĐÃ quy đổi xe/h.
  function renderX2RateBar() {
    const bar = document.getElementById('x2-rate-bar');
    if (!bar) return;
    const sel = bar.querySelector('#x2-rate-month');
    const cutEl = bar.querySelector('#x2-rate-value-cut') || bar.querySelector('#x2-rate-value');
    const chonEl = bar.querySelector('#x2-rate-value-chon');
    if (!sel) return;
    const months = new Set([
      ...(state.xuong2CutRecords || []).map(r => String(r.date || '').slice(0, 7)),
      ...Object.keys(state.x2CapRates || {}),
      new Date().toISOString().slice(0, 7)
    ]);
    const curMonth = sel.value || new Date().toISOString().slice(0, 7);
    sel.innerHTML = [...months].filter(Boolean).sort((a, b) => b.localeCompare(a))
      .map(m => `<option value="${escapeHTML(m)}">Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</option>`).join('');
    sel.value = months.has(curMonth) ? curMonth : [...months][0] || '';
    const rates = cutChonRateOf(sel.value);
    if (cutEl) cutEl.value = rates.cut != null ? rates.cut : '';
    if (chonEl) chonEl.value = rates.chon != null ? rates.chon : '';
  }

  // ─── SỐ GIỜ CẮT — TÁCH HC/TC (dùng cho CÔNG SUẤT) ────────────
  function hhmmToMin(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
    return m ? (parseInt(m[1], 10) * 60) + parseInt(m[2], 10) : null;
  }
  // Tổng SỐ GIỜ LÀM tách theo HC/TC (giờ hành chính / giờ tăng ca) — dùng cho
  // MỌI vị trí công đoạn (Cắt Chọn, Bổ Ống...): mỗi lượt bố trí (giờ vào–giờ ra)
  // được tách theo CỬA SỔ CA làm việc của bộ phận Xưởng 2
  // (hrSplitHoursHCDate — ngày nghỉ/lễ đi làm → toàn TC).
  // GIỜ RA TRỐNG = làm đến HẾT CA (quy ước Bảng bố trí) — hrSplitHoursHCDate
  // tự mặc định giờ ra = giờ kết thúc ca → VD 07:00 → hết ca = 9h HC.
  function sumPosHoursSplit(list, dateVal) {
    let hc = 0, tc = 0;
    (list || []).forEach(a => {
      if (!a.start) return;
      const r = hrSplitHoursHCDate('Xưởng 2', dateVal, a.start, a.end, a.shiftIdx || 0);
      hc += r.hc || 0; tc += r.tc || 0;
    });
    return { hc: hc / 60, tc: tc / 60 }; // giờ
  }
  const sumCutHoursSplit = sumPosHoursSplit;
  // Giờ cắt từ SNAPSHOT cutTime lưu cùng lượt ("07:00–12:00, 13:00–17:00") —
  // dự phòng khi bố trí Nhân Sự đã bị xóa; lượt chỉ có giờ vào = 0 giờ
  function snapshotCutHours(cutTimeStr) {
    let min = 0;
    String(cutTimeStr || '').split(',').forEach(part => {
      const rng = part.trim().split('–');
      if (rng.length === 2) {
        const st = hhmmToMin(rng[0]), en = hhmmToMin(rng[1]);
        if (st != null && en != null && en > st) min += en - st;
      }
    });
    return min / 60;
  }

  // Snapshot NGƯỜI LÀM + GIỜ LÀM lúc lưu lượt (phòng khi bố trí Nhân Sự bị
  // xóa về sau) — dùng chung mọi vị trí công đoạn:
  //   names = "Tên A, Tên B" · timeStr = "07:00–12:00, 13:00–17:00" ·
  //   hours = tổng giờ · hc/tc = giờ tách theo HC/TC
  function hrPositionSnapshot(dateVal, list, shiftIdx) {
    const rows = (shiftIdx == null) ? list : (list || []).filter(a => (Number(a.shiftIdx) || 0) === Number(shiftIdx));
    const split = sumPosHoursSplit(rows, dateVal);
    return {
      names: rows.map(a => a.name).filter(Boolean).join(', '),
      timeStr: rows.map(posTimeStr).filter(s => s).join(', '),
      hours: split.hc + split.tc,
      hc: split.hc,
      tc: split.tc
    };
  }
  // ═══ GIAI ĐOẠN 2: NHẬP SẢN LƯỢNG RIÊNG THEO CA (Bổ Ống · Bào Thô · Chọn Nan) ══
  // Ô "CA" chỉ có ý nghĩa khi bộ phận đặt chế độ "Làm ca" (≥2 ca).
  function x2ShiftFieldReady(dept) {
    const cfg = hrShiftCfg(dept || 'Xưởng 2');
    return !!cfg && cfg.type === 'lamca' && Array.isArray(cfg.shifts) && cfg.shifts.length > 1;
  }
  // Đồng bộ Ô CA của form nhập: ẩn khi bộ phận để "Hành chính"; khi "Làm ca" thì
  // nạp danh sách ca + TỰ CHỌN ca nếu ngày đó vị trí chỉ có ĐÚNG 1 ca bố trí.
  function syncX2ShiftField(selId, dept, dateVal, matchPos) {
    const el = document.getElementById(selId);
    if (!el) return;
    const wrap = document.getElementById(selId + '-wrap');
    const d = dept || 'Xưởng 2';
    const on = x2ShiftFieldReady(d);
    if (wrap) wrap.style.display = on ? '' : 'none';
    if (!on) { el.value = ''; el.innerHTML = ''; return; }
    const raw = String(el.value == null ? '' : el.value).trim();
    const curNum = Number(raw);
    const cur = raw !== '' && Number.isFinite(curNum) && curNum >= 0 && curNum <= 1 ? String(curNum) : '0';
    el.innerHTML = shiftOptionsHtml(shiftMetaOf(d, dateVal), cur);
    el.value = cur;
  }
  // Giá trị Ô CA của form: ô đang hiện → mặc định Ca ngày; ô ẩn (chế độ hành chính)
  // giữ null để dữ liệu/hiển thị cũ không bịa ca.
  function x2ShiftValueOf(selId) {
    const el = document.getElementById(selId);
    if (!el) return null;
    const wrap = document.getElementById(selId + '-wrap');
    if (wrap && wrap.style && wrap.style.display === 'none') return null;
    const v = String(el.value == null ? '' : el.value).trim();
    const n = Number(v);
    if (v !== '' && Number.isFinite(n) && n >= 0 && n <= 1) return n;
    return 0;
  }
  // Không còn lưu/nhắc "chưa rõ ca" trên form làm ca mới.
  function x2ShiftEmptyToast(selId, dept) {
    return;
  }
  // ─── Ô "CA" CỦA FORM THÊM LÔ SẤY MỚI (Than Hóa + Sấy) ────────────
  // Dùng bộ phận Xưởng 2 + vị trí "Than hóa" để gợi ý ca theo bảng bố trí.
  function syncAlShiftField() {
    const dateVal = (document.getElementById('al-date') || {}).value || '';
    syncX2ShiftField('al-shift', 'Xưởng 2', dateVal, isThanHoaPos);
  }
  // Ca của lần than hóa đang nhập ở form (null = chưa rõ ca — vẫn lưu được)
  function alShiftIdxValue() {
    const el = document.getElementById('al-shift');
    const wrap = document.getElementById('al-shift-wrap');
    if (!el || (wrap && wrap.style && wrap.style.display === 'none')) return null;
    return x2ShiftValueOf('al-shift');
  }
  // Chip tên CA trên đầu thẻ ngày (null = nhóm Cả ngày / chưa rõ ca)
  function x2ShiftChipHtml(shiftIdx, dept) {
    const d = dept || 'Xưởng 2';
    if (shiftIdx == null) {
      return '<span class="x2-day-shift-chip" data-shift-idx="0" title="Bản ghi cũ thiếu ca → mặc định Ca ngày."><i data-lucide="clock"></i> Ca ngày</span>';
    }
    const m = shiftMetaOf(d)[shiftIdx] || {};
    const t = (m.start || m.end) ? ` (${m.start || ''}–${m.end || ''})` : '';
    return `<span class="x2-day-shift-chip" data-shift-idx="${shiftIdx}" title="Ca của các lượt trong thẻ này — NGƯỜI + GIỜ + CÔNG SUẤT chỉ tính ca này (số liệu so sánh được giữa 2 ca)"><i data-lucide="clock"></i> ${escapeHTML(m.name || ('Ca ' + (shiftIdx + 1)))}${escapeHTML(t)}</span>`;
  }
  // Chip SO SÁNH hiệu suất với CA CÒN LẠI cùng ngày (chỉ khi cả 2 ca có hiệu suất)
  function x2ShiftCmpChipHtml(cmp, dept) {
    if (!cmp || cmp.delta == null) return '';
    const d = dept || 'Xưởng 2';
    const ref = shiftMetaOf(d)[cmp.ref] || {};
    const refName = ref.name || ('Ca ' + (cmp.ref + 1));
    const pct = fmtRatio(Math.abs(cmp.delta));
    const tip = cmp.better
      ? `Hiệu suất ca này CAO HƠN ca "${refName}" ${pct} điểm % (cùng ngày, cùng công đoạn)`
      : `Hiệu suất ca này THẤP HƠN ca "${refName}" ${pct} điểm % (cùng ngày, cùng công đoạn)`;
    return `<span class="x2-shift-cmp ${cmp.better ? 'better' : 'worse'}" data-flag-show="see.perf.eff"  title="${escapeHTML(tip)}">So ca kia: <strong>${cmp.better ? '▲' : '▼'} ${pct}%</strong></span>`;
  }
  // GOM BẢN GHI THEO (NGÀY, CA) — mỗi ca 1 THẺ NGÀY riêng + bảng so sánh 2 ca.
  // disp(r) = hàm hiển thị của thẻ · qtyOf(r, d) = sản lượng của lượt
  // o = { rateOf(date), incKey, dept }
  function x2DayShiftGroups(records, disp, qtyOf, o) {
    const opts = o || {};
    const map = new Map();
    (records || []).forEach(r => {
      const n = Number(r.shiftIdx);
      const s = r.shiftIdx == null || r.shiftIdx === '' || !Number.isFinite(n) ? '0' : String(n >= 0 && n <= 1 ? n : 0);
      const k = `${String(r.date || '')}|${s}`;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    const groups = [...map.entries()].map(([k, rows]) => {
      const parts = k.split('|');
      const dsp = rows.map(disp);
      return {
        key: k,
        date: parts[0],
        shiftIdx: parts[1] === '' ? null : Number(parts[1]),
        rows, dsp,
        first: dsp[0],
        hours: Number(dsp[0] && dsp[0].workHours) || 0,
        totalQty: rows.reduce((s, r, i) => s + (Number(qtyOf(r, dsp[i])) || 0), 0)
      };
    }).sort((a, b) => {
      if (String(a.date) !== String(b.date)) return String(b.date).localeCompare(String(a.date));
      return (a.shiftIdx == null ? 99 : a.shiftIdx) - (b.shiftIdx == null ? 99 : b.shiftIdx);
    });
    const perfByDate = new Map();
    groups.forEach(g => {
      if (!perfByDate.has(g.date)) perfByDate.set(g.date, []);
      perfByDate.get(g.date).push({ shiftIdx: g.shiftIdx, hours: g.hours, qty: g.totalQty });
    });
    const cmpByDate = new Map();
    perfByDate.forEach((totals, date) => {
      cmpByDate.set(date, shiftCompareMap(totals, {
        rate: opts.rateOf ? opts.rateOf(date) : null,
        incHours: opts.incKey ? stageIncidentOf(opts.incKey, date) : 0
      }));
    });
    return { groups, cmpByDate };
  }

  // Chỉ có ý nghĩa khi bộ phận được đặt chế độ "Làm ca" ở Cài Đặt Ca (tab Nhân
  // Sự) → 1 ngày có 2 cột ca. Mọi thẻ ngày (Xưởng 2 / Xưởng 1 / Ép Ván / QC)
  // đọc chung bộ hàm này để số liệu KHÔNG lệch giữa các thẻ.
  // Tên + khung giờ từng ca lấy từ chính Cài Đặt Ca của bộ phận.
  function shiftMetaOf(dept, date) {
    const cfg = hrShiftCfg(dept || 'Xưởng 2', date);
    const meta = {};
    ((cfg && cfg.shifts) || []).forEach((s, i) => {
      meta[i] = {
        name: String((s && s.name) || ('Ca ' + (i + 1))),
        start: String((s && s.start) || ''),
        end: String((s && s.end) || '')
      };
    });
    return meta;
  }
  // Các lượt bố trí của 1 vị trí trong ngày → NHÓM THEO CA (giờ thật, HC/TC
  // tách đúng cửa sổ ca của bộ phận). Mất bố trí thì khối ca không hiện —
  // người/giờ vẫn còn ở snapshot của khối đầu thẻ như cũ.
  function shiftGroupsFor(dateVal, matchPos, dept) {
    const d = dept || 'Xưởng 2';
    const rows = hrAssignmentsAt(dateVal, matchPos).filter(a => a.start).map(a => {
      const r = hrSplitHoursHCDate(d, dateVal, a.start, a.end, a.shiftIdx || 0);
      return { shiftIdx: a.shiftIdx || 0, name: a.name, hc: (r.hc || 0) / 60, tc: (r.tc || 0) / 60 };
    });
    return shiftGroupRows(rows);
  }
  // Khối "Theo ca" của thẻ MỘT công đoạn
  // o = { qty, unit, rate, incH, dept }
  function x2ShiftBlockOf(dateVal, matchPos, label, o) {
    const opts = o || {};
    const dept = opts.dept || 'Xưởng 2';
    const incH = Number(opts.incH) || 0;
    return shiftBreakdownHtml({
      date: dateVal,
      incHours: incH,
      shiftMeta: shiftMetaOf(dept, dateVal),
      sections: [{
        label,
        groups: shiftGroupsFor(dateVal, matchPos, dept),
        qty: opts.qty, unit: opts.unit || '', rate: opts.rate, incHours: incH
      }]
    });
  }
  // Khối "Theo ca" của thẻ NHIỀU công đoạn (Bullig · Cắt Ván · Bào Ván)
  // Mỗi section có thể tự truyền incHours (sự cố tính riêng theo từng phân vị).
  function x2ShiftBlockMulti(dateVal, sections, incH, dept) {
    const inc = Number(incH) || 0;
    return shiftBreakdownHtml({
      date: dateVal,
      incHours: inc,
      shiftMeta: shiftMetaOf(dept || 'Xưởng 2', dateVal),
      sections: (sections || []).map(s => ({
        ...s,
        incHours: (s && s.incHours != null) ? s.incHours : inc
      }))
    });
  }

  // Snapshot của lượt CẮT/CHỌN (tên trường cũ — giữ nguyên để không phá dữ liệu cũ)
  function hrCutSnapshot(dateVal, shiftIdx) {
    const s = hrPositionSnapshot(dateVal, hrCutAssignmentsOf(dateVal), shiftIdx);
    return {
      cutter: s.names,
      cutTime: s.timeStr,
      cutHours: s.hours,
      cutHoursHC: s.hc,
      cutHoursTC: s.tc
    };
  }
  // Snapshot của lượt BỐC LUỒNG (người bốc + giờ bốc + số giờ tách HC/TC)
  function hrBoluongSnapshot(dateVal, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, hrBoluongAssignmentsOf(dateVal), shiftIdx));
  }
  // Các lượt bố trí của 1 vị trí trong ngày — LỌC THEO CA khi lượt ghi ca
  // (r.shiftIdx == null → lấy CẢ NGÀY như hành vi cũ).
  function posAssignmentsOf(dateVal, matchPos, shiftIdx) {
    const list = hrAssignmentsAt(dateVal, matchPos);
    if (shiftIdx == null) return list;
    const s = Number(shiftIdx);
    return list.filter(a => (Number(a.shiftIdx) || 0) === s);
  }
  // Snapshot của lượt BỔ ỐNG (người bổ + thời gian bổ + số giờ tách HC/TC)
  function hrBoOngSnapshot(dateVal, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, hrBoOngAssignmentsOf(dateVal), shiftIdx));
  }
  // Snapshot của lượt CHẠY MÁY BÀO THÔ (người chạy máy + thời gian + giờ HC/TC)
  function hrBaoThoSnapshot(dateVal, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, hrBaoThoAssignmentsOf(dateVal), shiftIdx));
  }
  // Snapshot của lượt CHỌN NAN THÔ (người chọn nan + thời gian + giờ HC/TC)
  function hrChonNanSnapshot(dateVal, shiftIdx) {
    return workerSnapOf(hrPositionSnapshot(dateVal, hrChonNanAssignmentsOf(dateVal), shiftIdx));
  }
  // Đổi tên trường chung (names/timeStr/hours/hc/tc) → tên dùng trong nhật ký vị trí
  function workerSnapOf(s) {
    return {
      worker: s.names,
      workTime: s.timeStr,
      workHours: s.hours,
      workHoursHC: s.hc,
      workHoursTC: s.tc
    };
  }

  // ─── NẠP / LƯU DỮ LIỆU CẮT CHỌN ──────────────────────────────
  function x2PoolUiOn(id) {
    const el = document.getElementById(id);
    return !!(el && typeof el.getAttribute === 'function' && el.getAttribute('data-x2-pool') === '1');
  }
  const x2BoluongPoolUi = () => x2PoolUiOn('x2-blg-tickets');
  const x2CutPoolUi = () => x2PoolUiOn('x2-cut-kind-switch');
  const x2BoOngPoolUi = () => x2PoolUiOn('x2-bo-ong-pool-note');
  const x2Round2 = v => Math.round((Number(v) || 0) * 100) / 100;
  // Ô SỐ tối đa 6 CHỮ SỐ (999.999) — chặn dán nhầm / thừa số 0 (áp cho Số xe,
  // KL/xe, các ô khối lượng của Cắt Chọn · Bổ Ống · Phụ Phẩm).
  const X2_MAX6 = 999999;
  function x2Num6Ok(v, label) {
    if (Number(v) > X2_MAX6) {
      showToast(`${label} tối đa ${X2_MAX6.toLocaleString('vi-VN')} (6 chữ số)!`, 'error');
      return false;
    }
    return true;
  }

  // HTML danh sách phiếu cân còn hàng của 1 nhóm nguồn
  function setupHistoryHScroll() {
    return setupHScrollNav('.x2-cut-table-scroll');
  }

  function workerAssignmentsForCapacityMonth(month, options = {}) {
    const monthKey = String(month || '');
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return [];
    const assignments = [];
    const [year, monthNum] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${monthKey}-${String(day).padStart(2, '0')}`;
      hrAssignmentsOf(date).forEach(a => {
        if (a) assignments.push(a);
      });
    }
    const positions = new Map((state.hrPositions || []).filter(p => p && p.id).map(p => [p.id, p.name || '']));
    const positionNameOf = assignment => String(positions.get(assignment.positionId) || '').trim();
    const strictBulligGcDates = new Set();
    const strictBulligCtDates = new Set();
    assignments.forEach(assignment => {
      if (String(assignment.department || '').trim() !== 'Xưởng 2') return;
      const positionName = positionNameOf(assignment);
      if (isBulligGcPos(positionName)) strictBulligGcDates.add(assignment.date);
      if (isBulligCtPos(positionName)) strictBulligCtDates.add(assignment.date);
    });
    const stageMatchers = [
      { id: 'boluong', dept: 'Xưởng 2', match: isBocLuongPos },
      { id: 'cut', dept: 'Xưởng 2', match: isCutSelectPos },
      { id: 'boong', dept: 'Xưởng 2', match: isBoOngPos },
      { id: 'baotho', dept: 'Xưởng 2', match: isBaoThoPos },
      { id: 'chonnan', dept: 'Xưởng 2', match: isChonNanPos },
      { id: 'say', dept: 'Xưởng 2', match: isThanHoaPos },
      { id: 'baotinh', dept: 'Xưởng 2', match: isBaoTinhPos },
      { id: 'epvan', dept: 'Xưởng 2', match: name => normPosName(name).includes('ep van') },
      { id: 'bullig_gc', dept: 'Xưởng 2', match: (name, date) =>
        isBulligGcPos(name) || (!strictBulligGcDates.has(date) && normPosName(name).includes('gia cong')) },
      { id: 'bullig_ct', dept: 'Xưởng 2', match: (name, date) =>
        isBulligCtPos(name) || (!strictBulligCtDates.has(date) && normPosName(name).includes('chon thanh')) },
      { id: 'catvan_cat', dept: 'Xưởng 2', match: name => isCatVanPos(name) && !isXeThanhPos(name) },
      { id: 'catvan_xe', dept: 'Xưởng 2', match: isXeThanhPos },
      { id: 'baovan_bao', dept: 'Xưởng 2', match: name => isBaoVanPos(name) && !isChaThungPos(name) },
      { id: 'baovan_cha', dept: 'Xưởng 2', match: isChaThungPos },
      { id: 'x1catong', dept: 'Xưởng 1', match: isX1CatOngPos },
      { id: 'x1saysinh', dept: 'Xưởng 1', match: isX1SaySinhPos },
      { id: 'x1boc', dept: 'Xưởng 1', match: isX1BocPos }
    ];
    [
      ['locOng', 'x1locong'],
      ['catMat', 'x1catmat'],
      ['bo', 'x1bo'],
      ['phoiSay', 'x1phoisay'],
      ['locThanh', 'x1locthanh']
    ].forEach(([key, id]) => {
      const spec = x1ChainSpecByKey(key);
      if (spec) stageMatchers.push({ id, dept: 'Xưởng 1', match: spec.posMatch });
    });

    const employees = new Set((state.hrEmployees || []).filter(e => e && e.id).map(e => String(e.id)));
    const out = [];
    assignments.forEach((assignment, index) => {
      const department = String(assignment.department || '').trim();
      if (department !== 'Xưởng 1' && department !== 'Xưởng 2') return;
      const positionName = positionNameOf(assignment);
      if (isNonEfficiencyEvaluationPosition(positionName)) return;
      const matches = stageMatchers.filter(stage =>
        stage.dept === department && stage.match(positionName, assignment.date));
      const employeeId = String(assignment.employeeId || '').trim();
      const start = String(assignment.start || '').trim();
      const end = String(assignment.end || '').trim();
      if (!employeeId || !employees.has(employeeId)) return;
      if (!options.includeUnmatched && (matches.length !== 1 || !start)) return;
      const timePattern = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;
      const timeValid = timePattern.test(start) && (!end || timePattern.test(end));
      const shiftIdx = assignment.shiftIdx == null || assignment.shiftIdx === ''
        ? null : Number(assignment.shiftIdx);
      const split = !options.includeUnmatched || timeValid ? hrSplitHoursHCDate(
        department,
        assignment.date,
        start,
        end,
        shiftIdx == null ? 0 : shiftIdx
      ) : { hc: 0, tc: 0 };
      const hours = ((Number(split.hc) || 0) + (Number(split.tc) || 0)) / 60;
      if (!(hours > 0) && !options.includeUnmatched) return;
      const interval = timeValid ? hrAssignmentInterval(assignment, end) : null;
      const unmatchedReason = matches.length === 0
        ? 'Vị trí chưa được ánh xạ vào công đoạn hiệu suất'
        : matches.length > 1
          ? 'Vị trí khớp nhiều công đoạn hiệu suất'
          : !start
            ? 'Thiếu giờ bắt đầu'
            : !timeValid
              ? 'Giờ phân công không hợp lệ'
              : !(hours > 0)
                ? 'Không tính được giờ phân công'
                : '';
      out.push({
        id: String(assignment.id || `hr-assignment-${index}`),
        stageId: matches.length === 1 && start && hours > 0 ? matches[0].id : null,
        unmatchedReason,
        date: String(assignment.date),
        department,
        employeeId,
        positionName,
        shiftIdx,
        start,
        end,
        startMin: interval ? interval.startMin : null,
        endMin: interval ? interval.endMin : null,
        hours
      });
    });
    return out;
  }

  // ─── HELPER DÙNG CHUNG (Pha 4) ───────────────────────────────────
  function x2GroupByDate(list) {
    const groups = new Map();
    (list || []).forEach(r => {
      const key = (r && r.date) || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    return groups;
  }
  function x2SortByDateDesc(list) {
    return [...(list || [])].sort((a, b) => {
      if ((b.date || '') !== (a.date || '')) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }
  function x2LiveWorkerInfo(live, r, opts) {
    const allowLegacyTotal = !opts || opts.legacyTotal !== false;
    const workerRows = live.length
      ? live.map(a => ({ name: a.name, time: posTimeStr(a) }))
      : String(r.worker || '').split(',').map(s => s.trim()).filter(Boolean)
          .map((name, i) => ({ name, time: String(r.workTime || '').split(',').map(s => s.trim())[i] || '' }));
    let workHours = 0, workHoursHC = null, workHoursTC = null;
    if (live.length) {
      const sp = sumPosHoursSplit(live, r.date || '');
      workHours = sp.hc + sp.tc;
      workHoursHC = sp.hc; workHoursTC = sp.tc;
    } else if (Number.isFinite(Number(r.workHoursHC)) || Number.isFinite(Number(r.workHoursTC))) {
      workHoursHC = Number(r.workHoursHC) || 0;
      workHoursTC = Number(r.workHoursTC) || 0;
      workHours = workHoursHC + workHoursTC;
      if (!workHours && Number(r.workHours) > 0) workHours = Number(r.workHours);
    } else if (allowLegacyTotal && Number(r.workHours) > 0) {
      workHours = Number(r.workHours);
    } else {
      workHours = snapshotCutHours(r.workTime);
    }
    return { workerRows, workHours, workHoursHC, workHoursTC };
  }
  function x2DayWorkerBlock(live, snapRows, label) {
    const workers = live.length ? live.map(a => ({ name: a.name, time: posTimeStr(a) })) : snapRows;
    if (!workers.length) return '';
    const main = `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`;
    const more = workers.length > 1
      ? `<em class="x2-day-cutters-more" title="Người khác cùng ngày: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
      : '';
    return `<span class="x2-day-cutters" title="Người ${label} — tự động từ Bảng bố trí vị trí '${label}' (tab Nhân Sự) đúng ngày"><i data-lucide="users"></i> ${label}: ${main} ${more}</span>`;
  }
  function x2HoursHcTcHtml(sp) {
    return !sp
      ? '<em style="color:var(--text-muted);">—</em>'
      : `<span class="x2-hours-hc">${fmtRatio(sp.hc)}h HC</span><span class="x2-hours-tc">${fmtRatio(sp.tc)}h TC</span>`;
  }
  function x2DayWorkersMainMore(workers, emptyHtml) {
    const main = workers.length
      ? `${escapeHTML(workers[0].name)}${workers[0].time ? ` (${escapeHTML(workers[0].time)})` : ''}`
      : emptyHtml;
    const more = workers.length > 1
      ? `<em class="x2-day-cutters-more" title="Người khác cùng ca: ${escapeHTML(workers.slice(1).map(x => `${x.name}${x.time ? ` (${x.time})` : ''}`).join(', '))}">+${workers.length - 1} người khác</em>`
      : '';
    return { main, more };
  }
  function x2BuildKhoBatch(opts) {
    const o = opts || {};
    const item = o.item || {};
    const batch = {
      id: o.id,
      code: generateBatchCodeYYMMDD(o.dateVal),
      stage: o.stage || 'kho',
      date: o.dateVal,
      week: getISOWeekString(o.dateVal),
      length: item.length, width: item.width, thickness: item.thickness,
      quantity: item.quantity,
      volume: calculateVolume(item.length, item.width, item.thickness, item.quantity),
      bambooType: item.bambooType,
      useFor: o.useFor,
      location: '',
      khoDate: o.dateVal,
      stageHistory: [{ stage: 'kho', date: o.dateVal }],
      createdAt: o.now,
      updatedAt: o.now
    };
    if (o.withDryFields) {
      batch.dryStage = o.dryStage == null ? null : o.dryStage;
      batch.notes = o.notes || '';
    }
    return batch;
  }


export {
  storageModule,
  todayISO,
  X2_CARD_DEFS,
  X2_CARD_HISTORY_DOMAIN,
  X2_CARD_EXPORT_SOURCE,
  x2OpenCardId,
  x2OpenCardHistoryDomain,
  x2OpenCardExportSource,
  xuong2MaterialInputs,
  materialCodeOf,
  fmtKg,
  fmtRatio,
  x2SelHtmlCache,
  setX2SelectOptions,
  x1ResetKeepingSelect,
  cutMaterialIds,
  xuong2PendingInputs,
  supplierCodeOf,
  normPosName,
  isCutSelectPos,
  isBocLuongPos,
  isBoOngPos,
  isBaoThoPos,
  isChonNanPos,
  isBoThanhTopPos,
  hrAssignmentsAt,
  hrCutAssignmentsOf,
  hrBoluongAssignmentsOf,
  hrBoThanhTopAssignmentsOf,
  posTimeStr,
  cutTimeStr,
  XE_RATE_LEGACY_MAX,
  xeRateOf,
  xeCartsOf,
  xeTextOf,
  loadX2CapRates,
  legacyCutStreamRateKgPerHour,
  directCutStreamRateKgPerHour,
  capRateOf,
  cutChonRateOf,
  handleX2CapRateSave,
  renderX2RateBar,
  sumPosHoursSplit,
  sumCutHoursSplit,
  snapshotCutHours,
  hrPositionSnapshot,
  x2ShiftFieldReady,
  syncX2ShiftField,
  x2ShiftValueOf,
  x2ShiftEmptyToast,
  syncAlShiftField,
  alShiftIdxValue,
  x2ShiftChipHtml,
  x2ShiftCmpChipHtml,
  x2DayShiftGroups,
  shiftMetaOf,
  shiftGroupsFor,
  x2ShiftBlockOf,
  x2ShiftBlockMulti,
  hrCutSnapshot,
  hrBoluongSnapshot,
  posAssignmentsOf,
  hrBoOngSnapshot,
  hrBaoThoSnapshot,
  hrChonNanSnapshot,
  workerSnapOf,
  x2BoluongPoolUi,
  x2CutPoolUi,
  x2BoOngPoolUi,
  x2Round2,
  X2_MAX6,
  x2Num6Ok,
  setupHistoryHScroll,
  workerAssignmentsForCapacityMonth,
  x2GroupByDate,
  x2SortByDateDesc,
  x2LiveWorkerInfo,
  x2DayWorkerBlock,
  x2HoursHcTcHtml,
  x2DayWorkersMainMore,
  x2BuildKhoBatch,
};