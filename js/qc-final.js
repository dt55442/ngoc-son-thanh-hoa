// ═══════════════════════════════════════════════════════════
// js/qc-final.js — THẺ "KIỂM SAU SẢN XUẤT" (tab QC — qc-final-card)
// ═══════════════════════════════════════════════════════════
// QC kiểm VÁN THÔ / THÀNH PHẨM Ép Ván trước khi xuất xưởng, ghi theo NGÀY + VỊ TRÍ
// (Xưởng 1 / Xưởng 2). Mỗi lượt kiểm nhập:
//   • ĐẦU VÀO KIỂM — Xưởng 2: CHỌN từ 2 NHÓM nguồn tồn CHƯA KIỂM lũy kế đến
//     ngày kiểm (ván thô BTP + thành phẩm Ép Ván); tồn đã kiểm đạt được giữ
//     trong tồn vật lý/biểu đồ nhưng không được đưa lại vào danh sách chờ QC.
//       ① VÁN THÔ BTP (bán thành phẩm) — dòng "Ván Thô Tạo Ra" của các lượt ép
//          CHỈ điền ván thô, KHÔNG điền trường Thành Phẩm của thẻ Ép Ván;
//       ② THÀNH PHẨM Ép Ván — các lượt ép có chọn Thành Phẩm.
//     Phân biệt ván/thanh TỰ ĐỘNG theo nhóm: ① ván thô BTP lọc theo THỂ TÍCH
//     1 thế — < 0,0015 m³ = thanh BTP thì loại (VD 1200×18×15 = 0,000324 m³);
//     ② thành phẩm Ép Ván lọc theo ĐVT bảng định mức (ĐVT CHỈ phân biệt khi đã
//     là THÀNH PHẨM — VD 640x14x12 ĐVT Thanh). Chọn thẻ → tự điền số CÒN
//     LẠI (sửa được); Xưởng 1: "Sắp có" (nhập tay số lượng).
//   • SỐ LƯỢNG ĐẠT · NGOẠI LỆ · LOẠI (số lượng bị LOẠI = lỗi).
// Công thức bảng dữ liệu (đã chốt với người dùng):
//   Tổng số lượng kiểm = Đạt + Ngoại lệ + Loại
//   Tổng đạt           = Đạt + Ngoại lệ
//   Tỉ lệ lỗi          = Loại ÷ Tổng số lượng kiểm
//   Công suất (tấm/h)  = Tổng số lượng kiểm ÷ giờ kiểm (từ Bảng bố trí Nhân Sự,
//                        CHỈ vị trí Kiểm Ván/kiểm Thanh của bộ phận QC —
//                        "QC Kiểm ván+thanh")
//   Hiệu suất          = Công suất ÷ Định mức kiểm của tháng (tấm/h) — có định
//                        mức mới hiện (chức năng làm trước, số điền sau).
// Bảng dữ liệu = THẺ NGÀY (giống các thẻ công đoạn Xưởng 2): đầu thẻ chung +
// bảng lượt kiểm trong thẻ. Người kiểm + giờ HC/TC TỰ ĐỘNG từ Nhân Sự, có lưu
// SNAPSHOT cùng lượt phòng khi bố trí bị xóa.
// Dữ liệu: state.qcFinalRecords + state.qcFinalRates — localStorage + file + mây.
// ═══════════════════════════════════════════════════════════
import { firePushSync, initLucide, requireEditPermission, requireRatePermission } from './cloud.js';
import { logDataChange } from './history.js';
import { hrShiftCfg, hrSplitHoursHCDate } from './hr.js';
import { rateUnit } from './planning.js';
import { pressExportDateOf, pressRecordDateOf, pressRecordWeek } from './press.js';
import { STORAGE_KEY_DELETED_IDS, STORAGE_KEY_QC_FINAL, STORAGE_KEY_QC_FINAL_RATE, state } from './state.js';
import { trackDeleted } from './tombstone.js';
import { escapeHTML, formatDateDDMMYY, getISOWeekString, shiftBreakdownHtml, shiftGroupRows, showToast } from './utils.js';

  // ─── HẰNG SỐ ─────────────────────────────────────────────────
  const QC_FINAL_WORKSHOPS = {
    x1: { label: 'Xưởng 1', soon: true },  // Đầu vào kiểm Xưởng 1 — sắp bổ sung
    x2: { label: 'Xưởng 2', soon: false }
  };
  // 2 LOẠI KIỂM: Kiểm Thanh (nan — đơn vị THANH) · Kiểm Ván (thành phẩm Ép Ván —
  // đơn vị TẤM). Định mức cũng tách riêng 2 loại: { thanh: thanh/h, van: tấm/h }.
  const QC_FINAL_KINDS = {
    thanh: { label: 'Kiểm Thanh', unit: 'thanh' },
    van:   { label: 'Kiểm Ván',   unit: 'tấm' }
  };
  const qcFinalKindOf = k => (QC_FINAL_KINDS[String(k || 'van')] ? String(k || 'van') : 'van');
  const qcFinalUnitOf = k => QC_FINAL_KINDS[qcFinalKindOf(k)].unit;

  // ─── TIỆN ÍCH CHUNG ──────────────────────────────────────────
  function qcFinalTodayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().split('T')[0];
  }
  // Chuẩn hoá ngày ISO/ISO có giờ/dd-mm-yyyy trước mọi so sánh tồn QC.
  function qcFinalDateISOOf(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const validCalendarDate = (y, mo, d) => {
      if (!Number.isInteger(y) || y < 1 || !Number.isInteger(mo) || mo < 1 || mo > 12
        || !Number.isInteger(d) || d < 1) return false;
      const leap = (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return d <= days[mo - 1];
    };
    let m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (validCalendarDate(y, mo, d)) {
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    m = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[T\s].*)?$/);
    if (m) {
      const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
      if (validCalendarDate(y, mo, d)) {
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return '';
  }
  const qcFinalFmt = (v, d = 0) => (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: d });
  // Năm của 1 ngày ISO ('2026-09-30' → 2026; sai định dạng → năm hiện tại)
  function qcFinalYearOf(dateStr) {
    const y = parseInt(String(dateStr || '').split('-')[0], 10);
    return isNaN(y) ? new Date().getFullYear() : y;
  }
  // Số tuần ISO của 1 ngày (getISOWeekString trả "Tuần N")
  function qcFinalWeekNumOf(dateISO) {
    const m = getISOWeekString(dateISO).match(/Tuần\s*(\d+)/i);
    return m ? parseInt(m[1], 10) : 0;
  }
  // So khớp mềm tên vị trí (bỏ dấu, lowercase) — giống các thẻ công đoạn Xưởng 2
  function qcFinalNormName(name) {
    return String(name || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  // Chuẩn hoá tên/cỡ sản phẩm để xuất hàng và tồn vật lý có thể khớp nhau dù
  // dữ liệu dùng chữ hoa/thường, dấu, dấu nhân ×/x, hoặc ghi kích thước sát nhau.
  function qcFinalNormalizeName(name) {
    return qcFinalNormName(name)
      .replace(/đ/g, 'd')
      .replace(/×/g, 'x')
      .replace(/[^a-z0-9]/g, '');
  }
  // Tìm dòng tồn tương ứng của một phiếu xuất/lượt ghi.
  // Ưu tiên productId; sau đó khớp tên chuẩn hoá; cuối cùng tra qua materialRates
  // (name/productId của xuất có thể trùng id hoặc tên trong bảng định mức).
  function qcFinalResolveProduct(ref, rows) {
    const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
    if (!list.length) return null;
    const record = (ref && typeof ref === 'object') ? ref : { name: String(ref || '') };
    const ids = [record.productId, record.id].map(v => String(v || '').trim()).filter(Boolean);
    const names = [record.name, record.productName].map(v => String(v || '').trim()).filter(Boolean);
    const candidates = [...ids, ...names];

    for (const id of ids) {
      const direct = list.find(row => String(row.productId || '').trim() === id);
      if (direct) return direct;
    }

    // Khớp theo tên chuẩn hoá — CHỈ khớp chuỗi bằng nhau, không dùng contains
    // để tránh nhầm cỡ "640x14x12" với "640x14x120".
    for (const name of candidates) {
      const norm = qcFinalNormalizeName(name);
      if (!norm) continue;
      const direct = list.find(row =>
        norm === qcFinalNormalizeName(row && row.name || '')
      );
      if (direct) return direct;
    }

    // Khớp theo productId chuẩn hoá, cũng chỉ bằng nhau tuyệt đối.
    for (const name of candidates) {
      const norm = qcFinalNormalizeName(name);
      if (!norm) continue;
      const direct = list.find(row =>
        norm === qcFinalNormalizeName(row && row.productId || '')
      );
      if (direct) return direct;
    }

    // Khớp kích thước chính xác theo đúng thứ tự 3 số. Hỗ trợ cả chuỗi sizeKey
    // và mảng dims/sizeDims nếu dòng tồn không có tên hoặc productId đầy đủ.
    const refDimValues = [
      record.name, record.productName, record.productId, record.id,
      record.sizeKey,
      ...(Array.isArray(record.dims) ? record.dims : []),
      ...(Array.isArray(record.sizeDims) ? record.sizeDims : [])
    ];
    let refDims = [];
    for (const value of refDimValues) {
      const dims = qcFinalDimsNums(value);
      if (dims.length === 3) {
        refDims = dims;
        break;
      }
    }
    if (refDims.length === 3) {
      const direct = list.find(row => {
        const rowDimValues = [
          row.name, row.productName, row.productId, row.id, row.sizeKey,
          ...(Array.isArray(row.dims) ? row.dims : []),
          ...(Array.isArray(row.sizeDims) ? row.sizeDims : [])
        ];
        return rowDimValues.some(value => {
          const dims = qcFinalDimsNums(value);
          return dims.length === 3 && dims.every((n, i) => n === refDims[i]);
        });
      });
      if (direct) return direct;
    }

    // Fallback theo bảng định mức: chỉ khớp ID/tên/kích thước chính xác,
    // không dùng contains hoặc substring ở bước này.
    for (const candidate of candidates) {
      const candidateNorm = qcFinalNormalizeName(candidate);
      if (!candidateNorm) continue;
      const candidateDims = qcFinalDimsNums(candidate);
      for (const rate of (state.materialRates || [])) {
        if (!rate) continue;
        const rateId = String(rate.id || '').trim();
        const rateNameNorm = qcFinalNormalizeName(rate.product || '');
        const matchRate = (rateId && candidate === rateId)
          || (rateNameNorm && rateNameNorm === candidateNorm)
          || (candidateDims.length === 3
            && (() => {
              const rateDims = qcFinalDimsNums(rate.product || '');
              return rateDims.length === 3
                && rateDims.every((n, i) => n === candidateDims[i]);
            })());
        if (!matchRate) continue;
        const resolved = list.find(row => {
          if (rateId && String(row.productId || '').trim() === rateId) return true;
          const rowNameNorm = qcFinalNormalizeName(row.name || '');
          const rowIdNorm = qcFinalNormalizeName(row.productId || '');
          if (!!rateNameNorm
            && ((rowNameNorm && rowNameNorm === rateNameNorm)
              || (rowIdNorm && rowIdNorm === rateNameNorm))) return true;
          const rateDims = qcFinalDimsNums(rate.product || '');
          if (rateDims.length !== 3) return false;
          return [row.name, row.productName, row.productId, row.id, row.sizeKey,
            ...(Array.isArray(row.dims) ? row.dims : []),
            ...(Array.isArray(row.sizeDims) ? row.sizeDims : [])]
            .some(value => {
              const dims = qcFinalDimsNums(value);
              return dims.length === 3 && dims.every((n, i) => n === rateDims[i]);
            });
        });
        if (resolved) return resolved;
      }
    }
    return null;
  }
  // Vị trí KIỂM VÁN/THANH của QC: tên (bỏ dấu) chứa "kiểm" VÀ chứa "ván" HOẶC
  // "thanh" — thẻ CHỈ lấy giờ của vị trí "QC Kiểm ván+thanh", LOẠI các vị trí
  // kiểm khác của cùng bộ phận ("Kiểm chất", "Kiểm lò sấy", "Kiểm đầu vào"...)
  // để giờ kiểm + Công suất/Hiệu suất không bị đội lên do cộng giờ cả bộ phận.
  function isQcFinalPos(name) {
    const n = qcFinalNormName(name);
    if (!n.includes('kiem')) return false;
    return n.includes('van') || n.includes('thanh');
  }
  // ═══ PHẦN 1 ═══

  // ─── NGƯỜI KIỂM + GIỜ KIỂM — TỰ ĐỘNG từ tab Nhân Sự ──────────
  // Nguồn: Bảng bố trí vị trí theo ngày (hrAssignments) tại vị trí KIỂM VÁN/
  // KIỂM THANH (isQcFinalPos — "QC Kiểm ván+thanh"). Trả về MẢNG (1 ngày có thể
  // nhiều người/ca): [{ employeeId, name, positionName, shiftIdx, start, end }]
  // Ưu tiên bộ phận QC; ngày đó không có bố trí QC nào khớp thì nới ra mọi bộ
  // phận có vị trí tên chứa cả "kiem" lẫn "qc" (VD "QC Kiểm ván+thanh" khai
  // nhầm bộ phận khác vẫn ra người kiểm).
  // ⚠ CHỈ tính giờ vị trí Kiểm ván/kiểm thanh — các vị trí QC khác cùng ngày
  // (Kiểm chất, Kiểm lò sấy...) KHÔNG tham gia tổng giờ của thẻ này.
  function hrQcFinalAssignmentsOf(dateVal) {
    if (!dateVal) return [];
    const posNameOf = id => {
      const p = (state.hrPositions || []).find(x => x.id === id);
      return String((p && p.name) || '').trim();
    };
    const emplOf = id => (state.hrEmployees || []).find(x => x.id === id) || null;
    const rows = (state.hrAssignments || [])
      .filter(a => a.date === dateVal && isQcFinalPos(posNameOf(a.positionId)))
      .map(a => {
        const e = emplOf(a.employeeId);
        return {
          employeeId: a.employeeId || '',
          name: String((e && e.name) || a.employeeId || '').trim(),
          positionName: posNameOf(a.positionId),
          department: String(a.department || '').trim(),
          shiftIdx: Number(a.shiftIdx) || 0,
          start: String(a.start || '').trim(),
          end: String(a.end || '').trim(),
          time: qcFinalTimeStr(a) // "07:00–11:30" · "07:00 → hết ca" (giờ ra trống)
        };
      });
    const strict = rows.filter(r => r.department === 'QC');
    if (strict.length) return strict.sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const loose = rows.filter(r => qcFinalNormName(r.positionName).includes('qc'));
    return loose.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  }
  // Tổng GIỜ KIỂM tách HC/TC (hrSplitHoursHCDate trả PHÚT → chia 60; ngày nghỉ/lễ
  // đi làm → toàn TC; giờ ra TRỐNG = làm đến HẾT CA)
  function sumQcFinalHoursSplit(list, dateVal) {
    let hc = 0, tc = 0;
    (list || []).forEach(a => {
      if (!a.start) return;
      const r = hrSplitHoursHCDate(a.department || 'QC', dateVal, a.start, a.end, a.shiftIdx || 0);
      hc += r.hc || 0; tc += r.tc || 0;
    });
    return { hc: hc / 60, tc: tc / 60 }; // giờ
  }
  const qcFinalTimeStr = a => (a.end ? `${a.start}–${a.end}` : `${a.start} → hết ca`);
  // ── TÁCH THEO CA (khi bộ phận QC đặt chế độ "Làm ca" ở tab Nhân Sự) ──
  // Tên + khung giờ ca lấy từ Cài Đặt Ca của ĐÚNG bộ phận có bố trí vị trí kiểm.
  function qcShiftMeta(dateVal) {
    const list = hrQcFinalAssignmentsOf(dateVal);
    const dept = (list[0] && list[0].department) || 'QC';
    const cfg = hrShiftCfg(dept, dateVal);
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
  // Các lượt bố trí vị trí KIỂM VÁN/KIỂM THANH trong ngày → NHÓM THEO CA
  function qcShiftGroups(dateVal) {
    const rows = hrQcFinalAssignmentsOf(dateVal).filter(a => a.start).map(a => {
      const r = hrSplitHoursHCDate(a.department || 'QC', dateVal, a.start, a.end, a.shiftIdx || 0);
      return { shiftIdx: a.shiftIdx || 0, name: a.name, hc: (r.hc || 0) / 60, tc: (r.tc || 0) / 60 };
    });
    return shiftGroupRows(rows);
  }
  // Snapshot NGƯỜI KIỂM + GIỜ lúc lưu lượt (phòng khi bố trí Nhân Sự bị xóa)
  function hrQcFinalSnapshot(dateVal) {
    const list = hrQcFinalAssignmentsOf(dateVal);
    const split = sumQcFinalHoursSplit(list, dateVal);
    return {
      workers: list.map(a => ({ name: a.name, time: qcFinalTimeStr(a) })),
      workerNames: list.map(a => a.name).filter(Boolean).join(', '),
      workTime: list.map(qcFinalTimeStr).filter(Boolean).join(', '),
      workHours: split.hc + split.tc,
      workHoursHC: split.hc,
      workHoursTC: split.tc
    };
  }
  // ═══ PHẦN 2 ═══

  // ─── CẶP 2 TUẦN XUẤT HÀNG (giống nút "2 tuần" — Kế Hoạch vs Đã Ép) ──
  // Tuần LẺ = ĐẦU cặp: 39 → [39, 40] · Tuần CHẴN lùi về tuần lẻ trước: 40 → [39, 40]
  // Tuần 53 lẻ không có tuần 54 → tính riêng [53].
  function qcFinalPairWeeks(dateISO) {
    const wk = qcFinalWeekNumOf(dateISO);
    if (!wk) return { start: 0, end: null };
    const start = wk % 2 === 1 ? wk : wk - 1;
    const end = start >= 53 ? null : start + 1;
    return { start, end };
  }
  function qcFinalPairLabel(dateISO) {
    const p = qcFinalPairWeeks(dateISO);
    if (!p.start) return '';
    return p.end ? `Tuần ${p.start}–${p.end}` : `Tuần ${p.start}`;
  }
  // Khóa CẶP TUẦN của 1 ngày ('2026-39-40' · tuần 53 → '2026-53') — lưu CÙNG lượt
  // kiểm để tính "ĐÃ KIỂM" đúng cặp (1 cặp có thể kiểm nhiều ngày mới hết số).
  function qcFinalPairKeyOf(dateISO) {
    const p = qcFinalPairWeeks(dateISO);
    if (!p.start) return '';
    return `${qcFinalYearOf(dateISO)}-${p.start}${p.end ? `-${p.end}` : ''}`;
  }
  // ─── PHÂN LOẠI VÁN / THANH THEO ĐVT CỦA BẢNG ĐỊNH MỨC ─────────────────
  // Tách đúng 3 số từ chuỗi kích thước ('640x14x12' · 'Ván 1220×2440×9' →
  // [640,14,12]); không đủ 3 số → [] (không dùng để phân loại).
  function qcFinalDimsNums(str) {
    const nums = String(str || '').match(/\d+(?:[.,]\d+)?/g) || [];
    const out = nums.map(s => parseFloat(String(s).replace(',', '.')));
    return out.length === 3 && out.every(n => !isNaN(n)) ? out : [];
  }
  // Định mức có 3 số KHỚP ĐÚNG theo thứ tự với cỡ cần tra (không có → null)
  function qcFinalRateOfDims(str) {
    const dims = qcFinalDimsNums(str);
    if (!dims.length) return null;
    return (state.materialRates || []).find(r => {
      const rn = qcFinalDimsNums((r && r.product) || '');
      return rn.length === 3 && rn.every((n, i) => n === dims[i]);
    }) || null;
  }
  // Định mức này phân loại LÀ THANH (ĐVT = Thanh — Bullig fallback về Thanh)?
  // Không có định mức khớp → KHÔNG loại (không suy đoán khi chưa khai ĐVT).
  function qcFinalIsThanhRate(rate) {
    return !!rate && rateUnit(rate) === 'Thanh';
  }
  // Thành phẩm Ép Ván có ĐVT = Thanh không (tra theo id, fallback 3 số trong tên)?
  function qcFinalNameIsThanh(productId, name) {
    const byId = (state.materialRates || []).find(r => r && String(r.id) === String(productId || ''));
    return qcFinalIsThanhRate(byId || qcFinalRateOfDims(name));
  }
  // Lượt ép VÁN THÔ BTP (bán thành phẩm): CHỈ điền khối "Ván Thô Tạo Ra",
  // KHÔNG điền trường Thành Phẩm của thẻ Công đoạn Ép Ván.
  function qcFinalIsBtpPress(r) {
    if (!r) return false;
    if (String(r.productId || '').trim() || String(r.productName || '').trim()) return false;
    return (Array.isArray(r.vanTho) ? r.vanTho : []).some(l => (parseFloat(l && l.vtQty) || 0) > 0);
  }
  // Tồn chưa kiểm theo thành phẩm đến ngày kiểm: sản lượng lũy kế trừ phần đã
  // kiểm hoặc đã xuất. Xuất và QC dùng hợp nhất lượng đã dùng để không trừ hai
  // lần phần giao nhau nhưng vẫn cập nhật khi nhập/sửa/xóa từng lượt kiểm.
  function qcFinalProductStocks(dateISO, excludeId) {
    const asOf = qcFinalDateISOOf(dateISO) || String(dateISO || '').trim();
    const map = new Map();
    (state.pressRecords || []).forEach(record => {
      if (!record) return;
      const producedDate = qcFinalDateISOOf(record.date) || pressRecordDateOf(record);
      if (!producedDate || producedDate > asOf || qcFinalIsBtpPress(record)) return;
      const productId = String(record.productId || '').trim();
      const name = String(record.productName || '').trim()
        || String((state.materialRates || []).find(rate => rate.id === productId)?.product || '').trim();
      if (!productId && !name) return;
      if (qcFinalNameIsThanh(productId, name)) return;
      const key = productId || `name:${name}`;
      const row = map.get(key) || { productId, name, total: 0, used: 0, exported: 0 };
      row.total += Number(record.finishedQty) || 0;
      map.set(key, row);
    });
    (state.qcFinalRecords || []).forEach(rec => {
      if (!rec || rec.id === excludeId || qcFinalKindOf(rec.kind) !== 'van') return;
      const recDate = qcFinalDateISOOf(rec.date);
      if (!recDate || recDate > asOf) return;
      const rows = [...map.values()];
      const row = qcFinalResolveProduct(rec, rows);
      if (row) row.used += Number(rec.inputQty) || 0;
    });
    const rows = [...map.values()];
    (state.qcExports || []).forEach(record => {
      if (!record) return;
      const exportDate = qcFinalDateISOOf(record.exportDate) || pressExportDateOf(record);
      const exportISO = qcFinalDateISOOf(exportDate) || '';
      if (!exportISO || exportISO > asOf) return;
      const row = qcFinalResolveProduct(record, rows);
      if (row) row.exported += Number(record.qty) || 0;
    });
    return [...map.values()]
      .map(row => {
        // Xuất và QC có thể trùng hoặc chồng một phần. Trừ hợp nhất lượng
        // đã dùng để không trừ hai lần phần giao nhau nhưng vẫn ghi nhận cả QC.
        const overlap = Math.min(row.used, row.exported);
        const consumed = row.used + row.exported - overlap;
        return Object.assign(row, { remain: Math.max(0, row.total - consumed) });
      })
      .sort((a, b) => b.remain - a.remain || b.total - a.total);
  }
  // Danh sách THÀNH PHẨM Ép Ván của cặp 2 tuần chứa ngày kiểm: gộp finishedQty
  // theo sản phẩm (ưu tiên productId), CHỈ nhận lượt ép cùng NĂM với ngày kiểm
  // (tránh trùng số tuần khác năm), LOẠI lượt BTP (chưa điền thành phẩm — có
  // danh sách riêng) và mục ĐVT = Thanh theo định mức. Sắp theo SL giảm dần.
  function qcFinalProducts2Weeks(dateISO) {
    const pair = qcFinalPairWeeks(dateISO);
    if (!pair.start) return [];
    const year = String(qcFinalYearOf(dateISO));
    const map = new Map();
    (state.pressRecords || []).forEach(r => {
      if (!r) return;
      if (qcFinalIsBtpPress(r)) return;      // ván thô BTP → nhóm riêng
      const id = r.productId || '';
      const rawName = String(r.productName || '').trim();
      if (!id && !rawName) return;           // KHÔNG điền trường Thành Phẩm → bỏ
      if (qcFinalNameIsThanh(id, rawName)) return; // ĐVT = Thanh → không phải "Kiểm Ván"
      const w = pressRecordWeek(r);
      if (!w || (w !== pair.start && (pair.end == null || w !== pair.end))) return;
      if (String(r.year || qcFinalYearOf(r.date)) !== year) return;
      const name = rawName || 'Thành phẩm chưa đặt tên';
      const key = id || `name:${name}`;
      const cur = map.get(key) || { productId: id, name, qty: 0 };
      cur.qty += Number(r.finishedQty) || 0;
      map.set(key, cur);
    });
    return [...map.values()].filter(x => x.qty > 0).sort((a, b) => b.qty - a.qty);
  }
  // ─── TỒN VÁN THÔ BTP CHỜ KIỂM (lũy kế đến ngày kiểm) ─────────────────
  // Nguồn = dòng "Ván Thô Tạo Ra" của các lượt ép CHỈ điền ván thô, KHÔNG điền
  // trường Thành Phẩm (bán thành phẩm). Gộp theo cỡ chuẩn hoá 'A×B×C':
  //   TỔNG = Σ số lượng ván thô đã ép · ĐÃ KIỂM = Σ Đầu vào kiểm của các lượt
  //   "Kiểm ván" cùng cỡ đến ngày chọn
  //   · CÒN LẠI = TỔNG − ĐÃ KIỂM.
  // `excludeId` = lượt đang SỬA (trả lại phần của chính nó).
  // Cỡ có THỂ TÍCH 1 thế < QC_FINAL_BTP_PIECE_MAX_VOL bị LOẠI = thanh BTP
  // (sang "Kiểm Thanh") — tự phân biệt KHÔNG cần định mức.
  const QC_FINAL_BTP_PIECE_MAX_VOL = 0.0015; // m³ — GIỐNG BAO_THANH_PIECE_MAX_VOL (js/xuong2.js): 1200×18×15 = 0,000324 ⇒ thanh · 1220×2440×9 = 0,0268 ⇒ ván
  function qcFinalVanBtpStocks(dateISO, excludeId) {
    const asOf = qcFinalDateISOOf(dateISO);
    if (!asOf) return [];
    const map = new Map();
    (state.pressRecords || []).forEach(r => {
      if (!qcFinalIsBtpPress(r)) return;
      const producedDate = qcFinalDateISOOf(r && r.date) || qcFinalDateISOOf(r && r.createdAt) || pressRecordDateOf(r);
      if (!producedDate || producedDate > asOf) return;
      (Array.isArray(r.vanTho) ? r.vanTho : []).forEach(l => {
        const qty = parseFloat(l && l.vtQty) || 0;
        if (qty <= 0) return;
        const dims = qcFinalDimsNums(l && l.vtDim);
        if (!dims.length) return;
        // Tự phân loại theo THỂ TÍCH 1 thế: < 0,0015 m³ = thanh BTP → bỏ
        if ((dims[0] * dims[1] * dims[2]) / 1e9 < QC_FINAL_BTP_PIECE_MAX_VOL) return;
        const sizeKey = dims.join('×');
        const cur = map.get(sizeKey) ||
          { sizeKey, dims, name: `Ván thô ${dims.join(' × ')}`, total: 0, used: 0 };
        cur.total += qty;
        map.set(sizeKey, cur);
      });
    });
    (state.qcFinalRecords || []).forEach(rec => {
      if (!rec || rec.id === excludeId || qcFinalKindOf(rec.kind) !== 'van') return;
      const recDate = qcFinalDateISOOf(rec.date) || qcFinalDateISOOf(rec.createdAt);
      if (!recDate || recDate > asOf) return;
      const row = map.get(String(rec.sizeKey || '').trim());
      if (row) row.used += Number(rec.inputQty) || 0;
    });
    return [...map.values()]
      .map(x => Object.assign(x, { remain: Math.max(0, x.total - x.used) }))
      .sort((a, b) => b.remain - a.remain || b.total - a.total);
  }
  // ═══ PHẦN 3 ═══

  // ─── NẠP / LƯU DỮ LIỆU (localStorage + file + mây) ───────────
  function loadQcFinal() {
    const raw = localStorage.getItem(STORAGE_KEY_QC_FINAL);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        state.qcFinalRecords = Array.isArray(arr) ? arr : [];
      } catch (e) { state.qcFinalRecords = []; }
    } else {
      state.qcFinalRecords = [];
    }
  }
  function loadQcFinalRates() {
    const raw = localStorage.getItem(STORAGE_KEY_QC_FINAL_RATE);
    if (raw) {
      try {
        const obj = JSON.parse(raw);
        state.qcFinalRates = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.qcFinalRates = {}; }
    } else {
      state.qcFinalRates = {};
    }
  }
  function saveQcFinal() {
    try {
      localStorage.setItem(STORAGE_KEY_QC_FINAL, JSON.stringify(state.qcFinalRecords || []));
    } catch (err) {
      showToast('Không lưu được vào bộ nhớ máy (bộ nhớ đầy?). Dữ liệu sẽ thử ghi qua file/mây.', 'error');
      return false;
    }
    logDataChange(['qcFinalRecords']); // ghi lịch sử sửa đổi
    if (state.fileStorage && state.fileStorage.connected) {
      import('./storage.js').then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync(); // đồng bộ lên mây nếu online
    return true;
  }
  function saveQcFinalRates() {
    try {
      localStorage.setItem(STORAGE_KEY_QC_FINAL_RATE, JSON.stringify(state.qcFinalRates || {}));
    } catch (err) { /* bộ nhớ đầy — bỏ qua, vẫn còn trên state */ }
    logDataChange(['qcFinalRates']);
    if (state.fileStorage.connected) {
      import('./storage.js').then(m => m && m.writeDataToFile()).catch(() => {});
    }
    firePushSync();
  }

  // ─── ĐỊNH MỨC 2 LOẠI: { 'YYYY-MM': { thanh: thanh/h, van: tấm/h } } ──
  // Đọc được bản CŨ (số thuần → hiểu là định mức Kiểm Ván tấm/h).
  function qcFinalRateEntryOf(monthKey) {
    const raw = (state.qcFinalRates || {})[monthKey];
    if (raw && typeof raw === 'object') {
      return { thanh: Number(raw.thanh) || 0, van: Number(raw.van) || 0 };
    }
    return { thanh: 0, van: Number(raw) || 0 };
  }
  // Định mức của LOẠI kiểm tại tháng của 1 ngày (chưa đặt → null)
  function qcFinalRateOf(dateISO, kind) {
    const e = qcFinalRateEntryOf(String(dateISO || '').slice(0, 7));
    const v = Number(e[qcFinalKindOf(kind)]) || 0;
    return v > 0 ? v : null;
  }
  // Giờ kiểm THỰC của 1 NGÀY — KHÔNG nhân số lượt kiểm trong ngày (giờ lấy từ
  // Bảng bố trí Nhân Sự theo NGÀY, mọi lượt cùng ngày dùng chung một khung giờ):
  function qcFinalDayHoursOf(date, dispList) {
    const live = hrQcFinalAssignmentsOf(date);
    if (live.length) {
      const sp = sumQcFinalHoursSplit(live, date);
      return { hours: sp.hc + sp.tc, hc: sp.hc, tc: sp.tc };
    }
    let hours = 0, hc = 0, tc = 0;
    (dispList || []).forEach(d => {
      if (Number.isFinite(d.workHoursHC) || Number.isFinite(d.workHoursTC)) {
        hc = Math.max(hc, d.workHoursHC || 0); tc = Math.max(tc, d.workHoursTC || 0);
      } else if (d.workHours > 0) hours = Math.max(hours, d.workHours);
    });
    return { hours: hours || hc + tc, hc, tc };
  }
  // ═══ PHẦN 4 ═══

  // ─── SỐ LIỆU HIỂN THỊ CỦA 1 LƯỢT KIỂM ────────────────────────
  // Link SỐNG tới Bảng bố trí Nhân Sự theo ngày; mất bố trí → snapshot đã lưu.
  function qcFinalDisplay(r) {
    const ws = QC_FINAL_WORKSHOPS[r.workshop] || QC_FINAL_WORKSHOPS.x2;
    const kind = qcFinalKindOf(r.kind);          // 'thanh' | 'van' (mặc định van)
    const unit = qcFinalUnitOf(kind);
    const inputQty = Number(r.inputQty) || 0;
    const qtyOk = Number(r.qtyOk) || 0;
    const qtyExcept = Number(r.qtyExcept) || 0;
    const qtyReject = Number(r.qtyReject) || 0;
    const qtyChecked = qtyOk + qtyExcept + qtyReject; // Tổng số lượng kiểm
    const qtyPass = qtyOk + qtyExcept;                // Tổng đạt
    const errPct = qtyChecked > 0 ? (qtyReject / qtyChecked) * 100 : null;
    // Người kiểm + giờ kiểm: SỐNG từ Bảng bố trí Nhân Sự; mất bố trí → snapshot
    const live = hrQcFinalAssignmentsOf(r.date || '');
    const workers = live.length
      ? live.map(a => ({ name: a.name, time: qcFinalTimeStr(a) }))
      : String(r.workerNames || '').split(',').map(s => s.trim()).filter(Boolean)
          .map((name, i) => ({ name, time: String(r.workTime || '').split(',').map(s => s.trim())[i] || '' }));
    let workHours = 0, workHoursHC = null, workHoursTC = null;
    if (live.length) {
      const sp = sumQcFinalHoursSplit(live, r.date || '');
      workHours = sp.hc + sp.tc;
      workHoursHC = sp.hc; workHoursTC = sp.tc;
    } else if (Number.isFinite(Number(r.workHoursHC)) || Number.isFinite(Number(r.workHoursTC))) {
      workHoursHC = Number(r.workHoursHC) || 0;
      workHoursTC = Number(r.workHoursTC) || 0;
      workHours = workHoursHC + workHoursTC;
      if (!workHours && Number(r.workHours) > 0) workHours = Number(r.workHours);
    } else if (Number(r.workHours) > 0) {
      workHours = Number(r.workHours);
    }
    // Công suất thực tế (= Tổng số lượng kiểm ÷ tổng giờ kiểm, đơn vị theo loại)
    const cap = workHours > 0 ? qtyChecked / workHours : null;
    // Định mức của LOẠI kiểm tại tháng → Hiệu suất = Công suất ÷ Định mức
    const rate = qcFinalRateOf(r.date, kind);
    const eff = (cap != null && rate) ? (cap / rate) * 100 : null;
    return {
      id: r.id,
      date: r.date || '',
      workshop: r.workshop || 'x2',
      workshopLabel: ws.label,
      kind, kindLabel: QC_FINAL_KINDS[kind].label, unit,
      productId: r.productId || '',
      productName: String(r.productName || '').trim(),
      sizeKey: String(r.sizeKey || ''),
      sizeDims: Array.isArray(r.sizeDims) ? r.sizeDims.map(Number) : [],
      inputQty, qtyOk, qtyExcept, qtyReject,
      qtyChecked, qtyPass, errPct,
      workers, workerNames: workers.map(w => w.name).filter(Boolean).join(', '),
      workHours, workHoursHC, workHoursTC,
      cap, rate, eff
    };
  }
  // ═══ PHẦN 5 ═══

  // ─── TRẠNG THÁI FORM (riêng module — events.js điều khiển qua hàm xuất) ──
  let qcFinalEditId = null;      // id lượt kiểm đang sửa (null = ghi mới)
  let qcFinalPickerOpen = false; // danh sách thành phẩm Ép Ván đang mở?
  let qcFinalPicked = null;      // thành phẩm đã chọn: { productId, name, qty }
  let qcFinalPickedSize = null;  // 'Kiểm thanh': CỠ thanh Bào thanh đã chọn: { sizeKey, dims, remain }
  let qcFinalSearchQ = '';       // từ khóa tìm nhanh trong danh sách thành phẩm

  // ─── TỒN KIỂM THEO CỠ THANH (cho "Kiểm thanh" — LINK với thẻ Bào Tinh) ──
  // TỔNG = Σ số thanh ĐEM BÀO (inQty) của các lượt Bào thanh cùng cỡ đầu ra;
  // ĐÃ KIỂM = Σ Đầu vào kiểm của các lượt QC "Kiểm thanh" cùng cỡ ⇒ CÒN LẠI.
  // `excludeId` = lượt QC đang SỬA (trả lại phần của chính nó).
  function qcFinalThanhSizeStocks(excludeId, dateISO) {
    // Chấp nhận cả hai thứ tự gọi để giữ tương thích.
    let exclude = String(excludeId || '');
    let dateVal = String(dateISO || '');
    if (qcFinalDateISOOf(exclude) && dateVal && !qcFinalDateISOOf(dateVal)) {
      const oldExclude = exclude;
      exclude = dateVal;
      dateVal = oldExclude;
    } else if (qcFinalDateISOOf(exclude) && !dateVal) {
      dateVal = exclude;
      exclude = '';
    }
    dateVal = qcFinalDateISOOf(dateVal);
    const dateValid = !!dateVal;
    const map = new Map();
    (state.xuong2BaoTinhRecords || []).forEach(r => {
      if (!r || r.kind !== 'bao_thanh') return;
      if (dateValid) {
        const lotDate = qcFinalDateISOOf(r.date) || qcFinalDateISOOf(r.createdAt);
        if (!lotDate || lotDate > dateVal) return;
      }
      const key = String(r.outSizeKey || '').trim();
      if (!key) return;
      const cur = map.get(key) || {
        sizeKey: key, dims: Array.isArray(r.outDims) ? r.outDims.map(Number) : [], total: 0, used: 0
      };
      cur.total += Number(r.inQty) || 0;
      map.set(key, cur);
    });
    (state.qcFinalRecords || []).forEach(r => {
      if (!r || r.kind !== 'thanh' || r.id === exclude) return;
      if (dateValid) {
        const qcDate = qcFinalDateISOOf(r.date) || qcFinalDateISOOf(r.createdAt);
        if (!qcDate || qcDate > dateVal) return;
      }
      const cur = map.get(String(r.sizeKey || '').trim());
      if (cur) cur.used += Number(r.inputQty) || 0;
    });
    return [...map.values()]
      .map(x => Object.assign(x, { remain: Math.max(0, x.total - x.used) }))
      .sort((a, b) => b.remain - a.remain || b.total - a.total);
  }
  // Nhãn cỡ thanh 'Dài × Rộng × Dày'
  function qcFinalSizeLabel(dims) {
    const d = Array.isArray(dims) && dims.length === 3 ? dims : [];
    return d.length === 3 ? `${Number(d[0])} × ${Number(d[1])} × ${Number(d[2])}` : '—';
  }

  // So khớp tìm nhanh (bỏ dấu — giống ô tìm nhanh của các thẻ công đoạn)
  function qcFinalStripQ(s) {
    return qcFinalNormName(s).replace(/đ/g, 'd');
  }

  // ─── BANNER "ĐANG SỬA" (chỉ hiện khi đang sửa 1 lượt) ────────
  function updateQcFinalBanner() {
    const banner = document.getElementById('qcf-edit-banner');
    const text = document.getElementById('qcf-edit-text');
    if (!banner || !text) return;
    if (qcFinalEditId) {
      const r = (state.qcFinalRecords || []).find(x => x.id === qcFinalEditId);
      const ws = r ? (QC_FINAL_WORKSHOPS[r.workshop] || QC_FINAL_WORKSHOPS.x2).label : '';
      text.textContent = `Đang sửa lượt kiểm ${r ? formatDateDDMMYY(r.date) : ''} — ${ws}. Lưu để ghi đè, "Hủy / Nhập mới" để bỏ.`;
      banner.style.display = '';
    } else {
      banner.style.display = 'none';
      text.textContent = '';
    }
  }

  // ─── ĐỒNG BỘ FORM theo VỊ TRÍ + LOẠI KIỂM ────────────────────
  // Danh sách nguồn đầu vào CHỈ dùng cho Xưởng 2:
  //   • Kiểm Ván   → tồn chưa kiểm lũy kế đến ngày kiểm (BTP + thành phẩm Ép Ván)
  //   • Kiểm Thanh → danh sách CỠ thanh ĐẦU RA của công đoạn Bào thanh
  //                  (còn chờ kiểm) — LINK kết quả về thẻ Bào Tinh
  //   • Xưởng 1    → "Sắp có" (nhập tay số lượng)
  function syncQcFinalWorkshopFields() {
    const wsSel = document.getElementById('qcf-workshop');
    const kindSel = document.getElementById('qcf-kind');
    const ws = (wsSel && wsSel.value) || 'x2';
    const kind = qcFinalKindOf((kindSel && kindSel.value) || 'van');
    const pickerBtn = document.getElementById('qcf-picker-btn');
    const soonChip = document.getElementById('qcf-in-soon');
    const showPicker = ws === 'x2';   // cả Kiểm Ván LẪN Kiểm Thanh đều có danh sách nguồn
    if (pickerBtn) pickerBtn.hidden = !showPicker;
    if (soonChip) soonChip.hidden = ws !== 'x1';
    if (!showPicker) {
      // Xưởng 1: nhập tay — bỏ lựa chọn + đóng danh sách
      qcFinalPicked = null;
      qcFinalPickedSize = null;
      setQcFinalPickerOpen(false);
      const text = document.getElementById('qcf-picker-text');
      if (text) text.textContent = 'Đầu vào kiểm (nhập tay)';
      const count = document.getElementById('qcf-picked-count');
      if (count) count.textContent = 'Sắp có';
    } else {
      syncQcFinalPickerText();
    }
    updateQcFinalPreview();
    renderQcFinalProductList();
  }
  // Đổi LOẠI KIỂM (Thanh / Ván) → đổi ĐƠN VỊ các ô số lượng + đổi nguồn danh sách
  function syncQcFinalKindFields() {
    const kindSel = document.getElementById('qcf-kind');
    const kind = qcFinalKindOf((kindSel && kindSel.value) || 'van');
    const unit = qcFinalUnitOf(kind);
    ['qcf-unit-in', 'qcf-unit-ok', 'qcf-unit-ex', 'qcf-unit-re'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = unit;
    });
    // Đổi loại kiểm → nguồn khác hẳn → bỏ sạch lựa chọn nguồn cũ.
    // Trong chế độ sửa chỉ giữ nguồn khi Loại vẫn trùng Loại của lượt đang sửa.
    const editing = qcFinalEditId
      ? (state.qcFinalRecords || []).find(r => r && r.id === qcFinalEditId)
      : null;
    const preserveEditingSelection = !!editing && qcFinalKindOf(editing.kind) === kind;
    if (!preserveEditingSelection) {
      if (editing) {
        // Đổi sang Loại khác trong khi đang sửa = thoát chế độ sửa.
        // Không được để lượt cũ tiếp tục ghi đè một lượt có Loại mới.
        qcFinalEditId = null;
        ['qcf-input-qty', 'qcf-ok', 'qcf-except', 'qcf-reject'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
      } else {
        const inputQty = document.getElementById('qcf-input-qty');
        if (inputQty) inputQty.value = '';
      }
      qcFinalPicked = null;
      qcFinalPickedSize = null;
      qcFinalSearchQ = '';
      const s = document.getElementById('qcf-search');
      if (s) s.value = '';
      setQcFinalPickerOpen(false);
      updateQcFinalBanner();
    }
    syncQcFinalWorkshopFields();
    updateQcFinalPreview();
  }
  function syncQcFinalPickerText() {
    const kindSel = document.getElementById('qcf-kind');
    const kind = qcFinalKindOf((kindSel && kindSel.value) || 'van');
    const unit = qcFinalUnitOf(kind);
    const text = document.getElementById('qcf-picker-text');
    const count = document.getElementById('qcf-picked-count');
    if (kind === 'thanh') {
      if (text) text.textContent = qcFinalPickedSize
        ? `Cỡ ${qcFinalSizeLabel(qcFinalPickedSize.dims)}`
        : 'Cỡ thanh Bào thanh';
      if (count) {
        count.textContent = qcFinalPickedSize
          ? `Còn lại: ${qcFinalFmt(qcFinalPickedSize.remain)} ${unit}`
          : 'Chưa chọn';
      }
      return;
    }
    if (text) text.textContent = qcFinalPicked ? qcFinalPicked.name : 'Ván thô Ép Ván';
    if (count) {
      count.textContent = qcFinalPicked ? `Còn lại: ${qcFinalFmt(qcFinalPicked.qty)} ${unit}` : 'Chưa chọn';
    }
  }

  // ─── DANH SÁCH NGUỒN KIỂM VÁN: TỒN CHƯA KIỂM ĐẾN NGÀY ────────────────
  // Cơ chế POP-UP NỔI: khi mở, node `#qcf-picker` được KÉO RA làm CON TRỰC TIẾP
  // của `#qc-detail-overlay` (lớp fixed đã phủ toàn màn hình, z:200) + neo bằng
  // INLINE `position:absolute` theo rect của nút nguồn đầu vào:
  //   • Inline style THẮNG MỌI stylesheet (kể cả bản CSS cũ do SW cache giữ
  //     `position:absolute theo body` / `static`) → LUÔN nổi đúng chỗ nút,
  //     KHÔNG bao giờ rơi xuống đáy trang, KHÔNG biến dạng form.
  //   • Đóng thì đưa node về lại chỗ cũ trong form.
  function setQcFinalPickerOpen(open) {
    qcFinalPickerOpen = !!open;
    const box = document.getElementById('qcf-picker');
    const btn = document.getElementById('qcf-picker-btn');
    if (!box) return;
    if (qcFinalPickerOpen) {
      // PORTAL: kéo node ra làm con trực tiếp của lớp overlay (nổi trên mọi thứ)
      const ov = document.getElementById('qc-detail-overlay') || document.body;
      if (box.parentElement !== ov && ov.appendChild) {
        ov.appendChild(box);
      }
      box.hidden = false;
      renderQcFinalProductList();
      positionQcFinalPicker(); // neo ngay dưới nút (thiếu chỗ thì mở lên trên)
    } else {
      box.hidden = true;
      // Đưa node về lại ô Đầu vào kiểm (giữ markup đúng chỗ cho lần mở sau)
      const holder = document.getElementById('qcf-in-controls-holder') ||
                     document.querySelector('.qcf-in-controls');
      if (holder && box.parentElement !== holder && holder.appendChild) {
        holder.appendChild(box);
      }
    }
    if (btn) btn.setAttribute('aria-expanded', qcFinalPickerOpen ? 'true' : 'false');
  }
  // Neo danh sách nổi vào đúng vị trí nút (gọi lúc mở + khi cuộn/thay đổi cỡ màn hình):
  //   • Đủ chỗ phía dưới → mở XUỐNG dưới nút · thiếu chỗ → mở LÊN trên nút
  //   • Toạ độ tính THEO RECT CỦA OVERLAY (box là con trực tiếp của overlay) ·
  //     kẹp trong vùng nhìn (lệch 8px) · rộng = nút, tối thiểu 300px
  //   • `position:absolute` + `z-index:240` set bằng INLINE STYLE — thắng MỌI
  //     stylesheet cũ (kể cả bản do SW cache) → không phụ thuộc cache nữa.
  function positionQcFinalPicker() {
    if (!qcFinalPickerOpen) return;
    const box = document.getElementById('qcf-picker');
    const btn = document.getElementById('qcf-picker-btn');
    if (!box || !btn || typeof btn.getBoundingClientRect !== 'function') return;
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
    const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 800;
    const ov = document.getElementById('qc-detail-overlay');
    const ovRect = (ov && typeof ov.getBoundingClientRect === 'function')
      ? ov.getBoundingClientRect()
      : { left: 0, top: 0, bottom: vh, width: vw, height: vh };
    const rect = btn.getBoundingClientRect();
    const width = Math.max(Math.min(Math.max(rect.width, 300), vw - 16), 240);
    const left = Math.max(8, Math.min(rect.left - ovRect.left, vw - width - 8));
    const spaceBelow = ovRect.bottom - rect.bottom;
    const spaceAbove = rect.top - ovRect.top;
    const openUp = spaceBelow < 280 && spaceAbove > spaceBelow;
    box.style.position = 'absolute';   // INLINE — thắng mọi stylesheet cũ (static/absolute theo body)
    box.style.zIndex = '240';          // INLINE — trên khung nội dung trong overlay
    box.style.overflow = 'auto';
    box.style.left = `${Math.round(left)}px`;
    box.style.width = `${Math.round(width)}px`;
    box.style.maxHeight = `${Math.round(Math.max(openUp ? spaceAbove - 12 : spaceBelow - 12, 180))}px`;
    if (openUp) {
      box.style.top = 'auto';
      box.style.bottom = `${Math.round(ovRect.bottom - rect.top + 6)}px`;
    } else {
      box.style.bottom = 'auto';
      box.style.top = `${Math.round(rect.bottom - ovRect.top + 6)}px`;
    }
  }
  function toggleQcFinalPicker() {
    setQcFinalPickerOpen(!qcFinalPickerOpen);
  }
  function setQcFinalSearchQ(q) {
    qcFinalSearchQ = String(q || '');
    renderQcFinalProductList();
  }
  function renderQcFinalProductList() {
    const listEl = document.getElementById('qcf-product-list');
    if (!listEl) return;
    const kindSel = document.getElementById('qcf-kind');
    const kind = qcFinalKindOf((kindSel && kindSel.value) || 'van');
    if (kind === 'thanh') { renderQcFinalThanhList(listEl); return; }
    const dateVal = (document.getElementById('qcf-date') || {}).value || qcFinalTodayISO();
    const asOfLabel = formatDateDDMMYY(dateVal);
    // 2 nhóm nguồn của "Kiểm Ván" giữ tồn chưa kiểm qua nhiều tuần:
    //   ① VÁN THÔ BTP — tồn theo CỠ ván thô (lượt ép CHỈ điền "Ván Thô Tạo Ra";
    //      LOẠI cỡ thể tích < 0,0015 m³ = thanh BTP)
    //   ② THÀNH PHẨM Ép Ván — tồn theo SẢN PHẨM (tổng Ép Ván − ĐÃ KIỂM)
    const vtRows = qcFinalVanBtpStocks(dateVal, qcFinalEditId || '');
    const pdRows = qcFinalProductStocks(dateVal, qcFinalEditId || '');
    const q = qcFinalStripQ(qcFinalSearchQ);
    const vtHits = q ? vtRows.filter(r => qcFinalStripQ(`${r.name} ${r.sizeKey}`).includes(q)) : vtRows;
    const pdHits = q ? pdRows.filter(r => qcFinalStripQ(r.name).includes(q)) : pdRows;
    const vtHead = `<div class="qcf-pick-head"><i data-lucide="box"></i> Ván thô BTP chưa kiểm đến <strong>${escapeHTML(asOfLabel || '—')}</strong></div>`;
    const pdHead = `<div class="qcf-pick-head"><i data-lucide="package"></i> Thành phẩm Ép Ván chưa kiểm đến <strong>${escapeHTML(asOfLabel || '—')}</strong></div>`;
    if (!vtRows.length && !pdRows.length) {
      listEl.innerHTML = vtHead + `<div class="al-empty">Chưa có tồn chưa kiểm đến ngày này. Ván thô BTP là lượt chỉ điền khối "Ván Thô Tạo Ra"; thanh BTP thể tích < 0,0015 m³ và thành phẩm ĐVT = Thanh được loại. Kiểm tra lại Ngày hoặc ghi lượt ép ở thẻ Ép Ván.</div>`;
      initLucide();
      return;
    }
    if (!vtHits.length && !pdHits.length) {
      listEl.innerHTML = vtHead + `<div class="al-empty">Không có mục nào khớp "${escapeHTML(qcFinalSearchQ)}".</div>`;
      initLucide();
      return;
    }
    let html = '';
    if (vtRows.length) {
      html += vtHead + (vtHits.length ? vtHits.map(p => {
        const done = p.remain <= 0;
        const on = qcFinalPicked && qcFinalPicked.sizeKey && qcFinalPicked.sizeKey === p.sizeKey;
        return `
      <button type="button" class="al-card qcf-product${on ? ' picked' : ''}" data-qcf-vt="${escapeHTML(p.sizeKey)}" title="Chọn ván thô BTP này — tự điền số chưa kiểm lũy kế đến ngày đã chọn">
        <span class="qcf-product-line1">
          <span class="qcf-product-name">${escapeHTML(p.name)} mm</span>
          ${done ? '<span class="qcf-done">Đã kiểm đủ</span>' : ''}
        </span>
        <span class="qcf-product-meta">Tổng <strong>${qcFinalFmt(p.total)}</strong> · Đã kiểm ${qcFinalFmt(p.used)} · <b class="qcf-remain${done ? ' zero' : ''}">Chờ kiểm ${qcFinalFmt(p.remain)}</b></span>
      </button>`;
      }).join('') : `<div class="al-empty">Không có ván thô BTP nào khớp "${escapeHTML(qcFinalSearchQ)}".</div>`);
    }
    if (pdRows.length) {
      html += pdHead + (pdHits.length ? pdHits.map(p => {
        const done = p.remain <= 0;
        const on = qcFinalPicked && !qcFinalPicked.sizeKey &&
          qcFinalPicked.productId === p.productId && qcFinalPicked.name === p.name;
        return `
      <button type="button" class="al-card qcf-product${on ? ' picked' : ''}" data-qcf-product="${escapeHTML(p.productId || p.name)}" title="Chọn thành phẩm này — tự điền số chưa kiểm lũy kế đến ngày đã chọn">
        <span class="qcf-product-line1">
          <span class="qcf-product-name">${escapeHTML(p.name)}</span>
          ${done ? '<span class="qcf-done">Đã kiểm đủ</span>' : ''}
        </span>
        <span class="qcf-product-meta">Tổng <strong>${qcFinalFmt(p.total)}</strong> · Đã kiểm ${qcFinalFmt(p.used)} · Đã xuất ${qcFinalFmt(p.exported)} · <b class="qcf-remain${done ? ' zero' : ''}">Chờ kiểm ${qcFinalFmt(p.remain)}</b></span>
      </button>`;
      }).join('') : `<div class="al-empty">Không có thành phẩm nào khớp "${escapeHTML(qcFinalSearchQ)}".</div>`);
    }
    listEl.innerHTML = html;
    initLucide();
  }
  // ─── DANH SÁCH CỠ THANH ĐẦU RA (cho "Kiểm thanh") ─────────────
  // Nguồn = các cỡ đầu ra của lượt Bào thanh (thẻ Bào Tinh); mỗi thẻ hiện
  // Tổng (số thanh đem bào của cỡ đó) · Đã kiểm · CÒN LẠI; chọn → tự điền
  // Đầu vào kiểm = CÒN LẠI và LINK kết quả về đúng lượt Bào thanh cùng cỡ.
  function renderQcFinalThanhList(listEl) {
    const dateVal = (document.getElementById('qcf-date') || {}).value || '';
    const rows = qcFinalThanhSizeStocks(qcFinalEditId || '', dateVal);
    const q = qcFinalStripQ(qcFinalSearchQ);
    const hits = q ? rows.filter(r => qcFinalStripQ(`${r.sizeKey} ${qcFinalSizeLabel(r.dims)}`).includes(q)) : rows;
    const head = `<div class="qcf-pick-head"><i data-lucide="ruler"></i> Cỡ thanh ĐẦU RA của <strong>Bào thanh</strong> (còn chờ kiểm)</div>`;
    if (!rows.length) {
      listEl.innerHTML = head + '<div class="al-empty">Chưa có lượt Bào thanh nào ghi cỡ đầu ra. Ghi lượt ở thẻ Bào Tinh (tab Công Đoạn → Loại bào = Bào thanh) trước.</div>';
      initLucide();
      return;
    }
    if (!hits.length) {
      listEl.innerHTML = head + `<div class="al-empty">Không có cỡ nào khớp "${escapeHTML(qcFinalSearchQ)}".</div>`;
      initLucide();
      return;
    }
    listEl.innerHTML = head + hits.map(p => {
      const done = p.remain <= 0;
      const on = qcFinalPickedSize && qcFinalPickedSize.sizeKey === p.sizeKey;
      return `
      <button type="button" class="al-card qcf-product${on ? ' picked' : ''}${done ? ' qcf-product-done' : ''}" data-qcf-size="${escapeHTML(p.sizeKey)}" title="Chọn cỡ thanh này — tự điền số CÒN LẠI vào ô Đầu vào kiểm; kết quả kiểm sẽ LINK về thẻ Bào Tinh cùng cỡ">
        <span class="qcf-product-line1">
          <span class="qcf-product-name">${escapeHTML(qcFinalSizeLabel(p.dims))} mm</span>
          ${done ? '<span class="qcf-done">Đã kiểm đủ</span>' : ''}
        </span>
        <span class="qcf-product-meta">Tổng <strong>${qcFinalFmt(p.total)}</strong> · Đã kiểm ${qcFinalFmt(p.used)} · <b class="qcf-remain${done ? ' zero' : ''}">Còn lại ${qcFinalFmt(p.remain)}</b></span>
      </button>`;
    }).join('');
    initLucide();
  }
  // Chọn 1 mục trong danh sách nguồn (ủy quyền click từ events.js):
  //   • Kiểm Ván ① → VÁN THÔ BTP, tự điền số CHỜ KIỂM lũy kế đến ngày đã chọn
  //   • Kiểm Ván ② → thành phẩm Ép Ván, tự điền số CHỜ KIỂM lũy kế đến ngày đã chọn
  //   • Kiểm Thanh → CỠ thanh đầu ra của Bào thanh, tự điền số CÒN LẠI (chờ kiểm)
  function onQcFinalListClick(e) {
    const vtBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-vt]') : null;
    if (vtBtn) {
      const key = vtBtn.getAttribute('data-qcf-vt') || '';
      const dateVal = (document.getElementById('qcf-date') || {}).value || qcFinalTodayISO();
      const row = qcFinalVanBtpStocks(dateVal, qcFinalEditId || '').find(p => p.sizeKey === key);
      if (!row) return false;
      qcFinalPicked = { productId: '', name: row.name, qty: row.remain, sizeKey: row.sizeKey, dims: row.dims };
      qcFinalPickedSize = null;
      const vtQty = document.getElementById('qcf-input-qty');
      if (vtQty) vtQty.value = row.remain ? String(row.remain) : '';
      syncQcFinalPickerText();
      setQcFinalPickerOpen(false);
      renderQcFinalProductList();
      updateQcFinalPreview();
      if (row.remain <= 0) {
        showToast(`Ván thô ${qcFinalSizeLabel(row.dims)} mm đã kiểm đủ đến ngày đã chọn — nếu còn tồn dư hãy sửa số Đầu vào kiểm.`, 'info');
      }
      return true;
    }
    const sizeBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-size]') : null;
    if (sizeBtn) {
      const key = sizeBtn.getAttribute('data-qcf-size') || '';
      const dateVal = (document.getElementById('qcf-date') || {}).value || '';
      const row = qcFinalThanhSizeStocks(qcFinalEditId || '', dateVal).find(p => p.sizeKey === key);
      if (!row) return false;
      qcFinalPickedSize = { sizeKey: row.sizeKey, dims: row.dims, remain: row.remain };
      qcFinalPicked = null;
      const inputQty = document.getElementById('qcf-input-qty');
      if (inputQty) inputQty.value = row.remain ? String(row.remain) : '';
      syncQcFinalPickerText();
      setQcFinalPickerOpen(false);
      renderQcFinalProductList();
      updateQcFinalPreview();
      if (row.remain <= 0) {
        showToast(`Cỡ ${qcFinalSizeLabel(row.dims)} đã kiểm đủ — nếu còn tồn dư hãy sửa số Đầu vào kiểm.`, 'info');
      }
      return true;
    }
    const btn = e.target && e.target.closest ? e.target.closest('[data-qcf-product]') : null;
    if (!btn) return false;
    const key = btn.getAttribute('data-qcf-product') || '';
    const dateVal = (document.getElementById('qcf-date') || {}).value || qcFinalTodayISO();
    const row = qcFinalProductStocks(dateVal, qcFinalEditId || '').find(p => (p.productId || p.name) === key);
    if (!row) return false;
    qcFinalPicked = { productId: row.productId, name: row.name, qty: row.remain };
    qcFinalPickedSize = null;
    const inputQty = document.getElementById('qcf-input-qty');
    if (inputQty) inputQty.value = row.remain ? String(row.remain) : '';
    syncQcFinalPickerText();
    setQcFinalPickerOpen(false);
    renderQcFinalProductList();
    updateQcFinalPreview();
    if (row.remain <= 0) {
      showToast(`"${row.name}" đã kiểm đủ đến ngày đã chọn — nếu còn tồn dư hãy sửa số Đầu vào kiểm.`, 'info');
    }
    return true;
  }
  // ═══ PHẦN 6 ═══

  // ─── POPUP "ĐỊNH MỨC" — bảng theo THÁNG, 2 cột Kiểm Thanh (thanh/h) ·
  // Kiểm Ván (tấm/h). Nút "Định mức" nằm trong form nhập của thẻ; ô trống =
  // chưa đặt (thẻ ngày ẩn Hiệu suất của loại đó). Mẫu theo popup Định mức
  // Than Hóa (#modal-x2-say-rate). ──
  let qcFinalRateDraftMonth = ''; // tháng vừa bấm "Thêm" chưa lưu (hiện hàng trống)
  function qcFinalRateMonthsList() {
    const months = new Set(Object.keys(state.qcFinalRates || {}));
    (state.qcFinalRecords || []).forEach(r => months.add(String(r.date || '').slice(0, 7)));
    months.add(qcFinalTodayISO().slice(0, 7));
    if (qcFinalRateDraftMonth) months.add(qcFinalRateDraftMonth);
    return [...months].filter(m => /^\d{4}-\d{2}$/.test(m)).sort((a, b) => b.localeCompare(a));
  }
  function openQcFinalRateModal() {
    if (!requireRatePermission()) return; // CHỈ admin mở bảng định mức
    const modal = document.getElementById('modal-qcf-rate');
    if (!modal) return;
    renderQcFinalRateModal();
    modal.classList.add('show');
    initLucide();
  }
  function closeQcFinalRateModal() {
    const modal = document.getElementById('modal-qcf-rate');
    if (modal) modal.classList.remove('show');
    qcFinalRateDraftMonth = '';
  }
  function renderQcFinalRateModal() {
    const tbody = document.getElementById('qcf-rate-rows');
    if (!tbody) return;
    const months = qcFinalRateMonthsList();
    const cell = (m, kind) => {
      const v = Number(qcFinalRateEntryOf(m)[kind]) || 0;
      const unit = qcFinalUnitOf(kind);
      return `<td class="qcf-rate-cell"><input type="number" min="0" step="any" inputmode="decimal" class="qcf-rate-input" id="qcf-rate-${m}-${kind}" value="${v > 0 ? v : ''}" placeholder="—" title="Định mức ${QC_FINAL_KINDS[kind].label} của tháng (${unit}/giờ) — trống = chưa đặt"></td>`;
    };
    tbody.innerHTML = months.map(m => {
      const e = qcFinalRateEntryOf(m);
      const custom = !!(e.thanh > 0 || e.van > 0);
      return `<tr${custom ? '' : ' class="qcf-rate-row-default"'}>
        <td><strong>Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}</strong></td>
        ${cell(m, 'thanh')}${cell(m, 'van')}
        <td class="text-right">
          <button type="button" class="btn btn-outline btn-icon btn-sm" data-qcf-rate-save="${m}" data-admin-only title="Lưu định mức tháng này"><i data-lucide="save"></i></button>
          <button type="button" class="btn btn-outline btn-icon btn-sm" style="color:var(--danger);" data-qcf-rate-reset="${m}" data-admin-only title="Xóa định mức tháng này"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
    }).join('');
    initLucide();
  }
  // Lưu 1 HÀNG (1 tháng): 2 ô Thanh/h · Ván/h — trống = chưa đặt loại đó
  function handleQcFinalRateRowSave(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Tháng không hợp lệ!', 'error'); return; }
    const readVal = id => {
      const raw = String((document.getElementById(id) || {}).value || '').trim().replace(',', '.');
      if (raw === '') return 0;
      const v = Number(raw);
      return (Number.isFinite(v) && v > 0) ? v : -1; // -1 = số sai
    };
    const thanh = readVal(`qcf-rate-${m}-thanh`);
    const van = readVal(`qcf-rate-${m}-van`);
    if (thanh < 0 || van < 0) { showToast('Định mức phải là số lớn hơn 0 (hoặc để trống = chưa đặt)!', 'error'); return; }
    if (thanh <= 0 && van <= 0) { showToast('Cần nhập ít nhất 1 định mức (Kiểm Thanh hoặc Kiểm Ván)!', 'error'); return; }
    state.qcFinalRates = Object.assign({}, state.qcFinalRates || {}, { [m]: { thanh, van } });
    if (qcFinalRateDraftMonth === m) qcFinalRateDraftMonth = '';
    saveQcFinalRates();
    renderQcFinalRateModal();
    renderQcFinalTable(); // ĐM + Hiệu suất trên thẻ ngày cập nhật ngay
    showToast(`Đã lưu định mức tháng ${Number(m.slice(5))}/${m.slice(0, 4)}: Thanh ${thanh > 0 ? `${qcFinalFmt(thanh)} thanh/h` : '—'} · Ván ${van > 0 ? `${qcFinalFmt(van)} tấm/h` : '—'}.`, 'success');
  }
  // Xóa định mức của 1 tháng
  function handleQcFinalRateRowReset(month) {
    if (!requireRatePermission()) return;
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    if (!(m in (state.qcFinalRates || {}))) return;
    if (!confirm(`Xóa định mức kiểm tháng ${Number(m.slice(5))}/${m.slice(0, 4)}?`)) return;
    const next = Object.assign({}, state.qcFinalRates || {});
    delete next[m];
    state.qcFinalRates = next;
    saveQcFinalRates();
    renderQcFinalRateModal();
    renderQcFinalTable();
    showToast(`Đã xóa định mức tháng ${Number(m.slice(5))}/${m.slice(0, 4)}.`, 'info');
  }
  // Thêm 1 tháng mới vào bảng (hàng trống để điền — lưu mới ghi vào state)
  function handleQcFinalRateAddMonth() {
    if (!requireRatePermission()) return; // CHỈ admin thêm tháng định mức
    const el = document.getElementById('qcf-rate-new-month');
    const m = String((el && el.value) || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Chưa chọn tháng để thêm!', 'error'); return; }
    qcFinalRateDraftMonth = m;
    renderQcFinalRateModal();
    const first = document.getElementById(`qcf-rate-${m}-thanh`);
    if (first) first.focus();
  }
  // Ủy quyền click Lưu / Xóa trong bảng định mức (events.js gọi)
  function onQcFinalRateRowClick(e) {
    const saveBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-rate-save]') : null;
    if (saveBtn) { handleQcFinalRateRowSave(saveBtn.getAttribute('data-qcf-rate-save')); return true; }
    const resetBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-rate-reset]') : null;
    if (resetBtn) { handleQcFinalRateRowReset(resetBtn.getAttribute('data-qcf-rate-reset')); return true; }
    return false;
  }
  // ═══ PHẦN 7 ═══

  // ─── THỐNG KÊ NHANH CỦA VỊ TRÍ KIỂM SAU SẢN XUẤT ─────────────
  function renderQcFinalStats() {
    const box = document.getElementById('qcf-stats');
    if (!box) return;
    const disp = (state.qcFinalRecords || []).map(qcFinalDisplay);
    const totalChecked = disp.reduce((s, d) => s + d.qtyChecked, 0);
    const totalPass = disp.reduce((s, d) => s + d.qtyPass, 0);
    const totalReject = disp.reduce((s, d) => s + d.qtyReject, 0);
    const totalInput = disp.reduce((s, d) => s + d.inputQty, 0);
    const errPct = totalChecked > 0 ? (totalReject / totalChecked) * 100 : null;
    // Giờ kiểm đếm 1 LẦN mỗi NGÀY (mọi lượt cùng ngày dùng chung khung giờ bố trí)
    const seenDate = new Set();
    let hours = 0;
    disp.forEach(d => {
      if (!seenDate.has(d.date)) { seenDate.add(d.date); hours += d.workHours || 0; }
    });
    const capAvg = hours > 0 ? totalChecked / hours : null;
    box.innerHTML = `
      <div class="material-stat">
        <span class="material-stat-value">${disp.length}</span>
        <span class="material-stat-label">Lượt kiểm</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${qcFinalFmt(totalInput)}</span>
        <span class="material-stat-label">Đầu vào kiểm (tấm + thanh)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${qcFinalFmt(totalChecked)}</span>
        <span class="material-stat-label">Tổng số lượng kiểm</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value" style="color:#16a34a;">${qcFinalFmt(totalPass)}</span>
        <span class="material-stat-label">Tổng đạt (Đạt + Ngoại lệ)</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value" style="color:#b45309;">${qcFinalFmt(totalReject)}</span>
        <span class="material-stat-label">Loại / Hỏng</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${errPct == null ? '—' : `${qcFinalFmt(errPct, 1)}%`}</span>
        <span class="material-stat-label">Tỉ lệ lỗi</span>
      </div>
      <div class="material-stat">
        <span class="material-stat-value">${capAvg == null ? '—' : qcFinalFmt(capAvg, 1)}</span>
        <span class="material-stat-label">Công suất TB (/h)</span>
      </div>`;
  }

  // ─── HUY HIỆU NGƯỜI KIỂM (người chính + giờ, "+N người khác") ──
  function qcFinalWorkerBadge(workers) {
    if (!workers || !workers.length) {
      return `<span class="x2-day-cap" title="Ngày này chưa bố trí vị trí kiểm ở Bảng bố trí Nhân Sự (tab Nhân Sự) — hoặc bố trí đã bị xóa (lượt kiểm vẫn giữ snapshot cũ)"><i data-lucide="users"></i> Người kiểm: <em style="color:var(--text-muted);">—</em></span>`;
    }
    const main = workers[0];
    const tip = workers.map(w => `${w.name}${w.time ? ` — ${w.time}` : ''}`).join(' · ');
    const more = workers.length > 1 ? ` <b title="${escapeHTML(tip)}">+${workers.length - 1} người khác</b>` : '';
    return `<span class="x2-day-cap" title="${escapeHTML('Người kiểm tự động từ Bảng bố trí Nhân Sự — CHỈ vị trí Kiểm Ván/kiểm Thanh của bộ phận QC ("QC Kiểm ván+thanh"); các vị trí QC khác không tính. ' + tip)}"><i data-lucide="users"></i> Người kiểm: <strong>${escapeHTML(main.name)}</strong>${main.time ? ` <small>${escapeHTML(main.time)}</small>` : ''}${more}</span>`;
  }
  // ═══ PHẦN 8 ═══

  // ─── BẢNG DỮ LIỆU = THẺ NGÀY (đầu thẻ chung + bảng lượt kiểm trong thẻ) ──
  // Đầu thẻ: Ngày · Vị trí · Người kiểm · Giờ HC/TC · Tổng số lượng kiểm ·
  //          Tổng đạt · Tỉ lệ lỗi · Công suất · Hiệu suất (khi có định mức)
  function renderQcFinalTable() {
    const box = document.getElementById('qcf-day-cards');
    if (!box) return;
    const records = [...(state.qcFinalRecords || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const countEl = document.getElementById('qcf-day-count');
    if (countEl) countEl.textContent = records.length ? `${records.length} lượt kiểm` : '';
    if (!records.length) {
      box.innerHTML = `
        <div class="x2-day-card x2-day-card-empty">
          <i data-lucide="badge-check"></i>
          <div>Chưa có lượt kiểm nào. Nhập form phía trên rồi bấm <strong>Lưu</strong> để ghi nhận kết quả kiểm thành phẩm.</div>
        </div>`;
      initLucide();
      return;
    }
    // Gom theo ngày (1 ngày có thể kiểm nhiều vị trí / nhiều thành phẩm)
    const groups = new Map();
    records.forEach(r => {
      const key = r.date || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    let html = '';
    for (const [date, rows] of groups) {
      html += qcFinalDayCardHtml(date, rows);
    }
    box.innerHTML = html;
    initLucide();
  }
  // ═══ PHẦN 8b ═══

  // Dựng HTML 1 THẺ NGÀY (gọi từ renderQcFinalTable)
  function qcFinalDayCardHtml(date, rows) {
    const disp = rows.map(qcFinalDisplay);
    const dChecked = disp.reduce((s, d) => s + d.qtyChecked, 0);
    const dPass = disp.reduce((s, d) => s + d.qtyPass, 0);
    const dReject = disp.reduce((s, d) => s + d.qtyReject, 0);
    const dErrPct = dChecked > 0 ? (dReject / dChecked) * 100 : null;
    // Giờ kiểm THỰC của NGÀY (mọi lượt cùng ngày dùng chung khung giờ bố trí —
    // KHÔNG nhân số lượt kiểm trong ngày)
    const dayH = qcFinalDayHoursOf(date, disp);
    const dHours = dayH.hours, dHC = dayH.hc, dTC = dayH.tc;
    // Người kiểm của NGÀY (gộp hết các lượt — trùng tên + giờ chỉ lấy 1)
    const seen = new Set();
    const dayWorkers = [];
    disp.forEach(d => d.workers.forEach(w => {
      const k = `${w.name}|${w.time}`;
      if (!seen.has(k)) { seen.add(k); dayWorkers.push(w); }
    }));
    // Định mức + Công suất + Hiệu suất theo TỪNG LOẠI kiểm có trong ngày
    // (Thanh = thanh/h · Ván = tấm/h — cùng ngày có 2 loại thì hiện 2 nhóm chip)
    const kindsPresent = [...new Set(disp.map(d => d.kind))];
    const kindChips = kindsPresent.map(k => {
      const checkedK = disp.filter(d => d.kind === k).reduce((s, d) => s + d.qtyChecked, 0);
      const capK = dHours > 0 ? checkedK / dHours : null;
      const rateK = qcFinalRateOf(date, k);
      const unit = qcFinalUnitOf(k);
      let html = '';
      if (rateK) {
        html += `<span class="x2-day-cap" title="Định mức ${QC_FINAL_KINDS[k].label} của tháng">ĐM ${unit}: <strong>${qcFinalFmt(rateK)} ${unit}/h</strong></span>`;
      }
      if (capK != null) {
        html += `<span class="x2-day-cap" title="Công suất = Tổng số lượng kiểm (${unit}) ÷ giờ kiểm trong ngày"><i data-lucide="gauge"></i> Công suất: <strong>${qcFinalFmt(capK, 1)}</strong> ${unit}/h</span>`;
      }
      if (capK != null && rateK) {
        const effK = (capK / rateK) * 100;
        html += `<span class="x2-day-eff" title="Hiệu suất = Công suất (${unit}/h) ÷ Định mức ${QC_FINAL_KINDS[k].label} tháng ${Number(String(date).slice(5, 7))}">Hiệu suất: <strong style="color:${effK >= 100 ? '#16a34a' : effK >= 70 ? '#0f766e' : '#b45309'};">${qcFinalFmt(effK, 1)}%</strong></span>`;
      }
      return html;
    }).join('');
    // Vị trí của ngày: 1 vị trí → chip riêng; 2 vị trí → "Xưởng 1 + Xưởng 2"
    const wsSet = [...new Set(disp.map(d => d.workshopLabel))];
    const wsTxt = wsSet.length === 1 ? wsSet[0] : wsSet.join(' + ');
    // Khối "Theo ca" — chỉ hiện khi vị trí kiểm của ngày có ≥2 ca bố trí
    // (1 khối nhỏ cho MỖI loại kiểm có trong ngày: Kiểm Ván / Kiểm Thanh)
    const shiftBlock = shiftBreakdownHtml({
      date, incHours: 0, shiftMeta: qcShiftMeta(date),
      sections: kindsPresent.map(k => ({
        label: QC_FINAL_KINDS[k].label,
        groups: qcShiftGroups(date),
        qty: disp.filter(d => d.kind === k).reduce((s, d) => s + d.qtyChecked, 0),
        unit: `${qcFinalUnitOf(k)}/h`,
        rate: qcFinalRateOf(date, k)
      }))
    });
    const hourTxt = dHours > 0
      ? `<span class="x2-day-hours" title="Thời gian = tổng giờ công CHỈ vị trí Kiểm Ván/kiểm Thanh của bộ phận QC trong ngày (tab Nhân Sự), tách giờ hành chính (HC) / giờ tăng ca (TC) — các vị trí QC khác không tính"><span class="x2-hours-hc">${qcFinalFmt(dHC, 1)}h HC</span><span class="x2-hours-tc">${qcFinalFmt(dTC, 1)}h TC</span></span>`
      : '';
    const rowsHtml = rows.map(r => {
      const d = qcFinalDisplay(r);
      const errCls = d.errPct != null && d.errPct > 10 ? 'color:#b45309;' : 'color:#0f766e;';
      return `
        <div class="qcf-row">
          <div class="qcf-row-main">
            <span class="qcf-ws-chip" title="Vị trí kiểm">${escapeHTML(d.workshopLabel)}</span>
            <span class="qcf-kind-chip" title="Loại kiểm — quyết định đơn vị + định mức dùng tính Hiệu suất">${escapeHTML(d.kindLabel)}</span>
            ${(d.kind === 'thanh' && d.sizeKey)
              ? `<span class="x2-nan-chip" title="Cỡ thanh đầu ra của Bào thanh được kiểm — kết quả LINK về thẻ Bào Tinh cùng cỡ">Cỡ ${escapeHTML(qcFinalSizeLabel(d.sizeDims))}</span>`
              : `<span class="x2-nan-chip" title="Thành phẩm được kiểm">${escapeHTML(d.productName || '— (không gắn thành phẩm)')}</span>`}
            <span>Đầu vào <strong>${qcFinalFmt(d.inputQty)}</strong></span>
            <span>Đạt <strong style="color:#16a34a;">${qcFinalFmt(d.qtyOk)}</strong></span>
            <span>Ngoại lệ <strong>${qcFinalFmt(d.qtyExcept)}</strong></span>
            <span>Loại <strong style="${errCls}">${qcFinalFmt(d.qtyReject)}</strong></span>
            <span title="Tổng số lượng kiểm = Đạt + Ngoại lệ + Loại">Tổng kiểm <strong>${qcFinalFmt(d.qtyChecked)}</strong></span>
            <span title="Tổng đạt = Đạt + Ngoại lệ">Tổng đạt <strong style="color:#16a34a;">${qcFinalFmt(d.qtyPass)}</strong></span>
            <span title="Tỉ lệ lỗi = Loại ÷ Tổng số lượng kiểm">Lỗi <strong style="${errCls}">${d.errPct == null ? '—' : `${qcFinalFmt(d.errPct, 1)}%`}</strong></span>
            ${d.cap != null ? `<span title="Công suất = Tổng số lượng kiểm ÷ giờ kiểm">${qcFinalFmt(d.cap, 1)} ${d.unit}/h</span>` : ''}
          </div>
          <div class="qcf-row-actions" data-perm="qc">
            <button class="btn btn-outline btn-icon btn-sm" data-qcf-edit="${escapeHTML(r.id)}" title="Sửa lượt kiểm"><i data-lucide="pencil"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" style="color:var(--danger);" data-qcf-delete="${escapeHTML(r.id)}" title="Xóa lượt kiểm"><i data-lucide="trash-2"></i></button>
          </div>
        </div>`;
    }).join('');
    return `
      <div class="x2-day-card" data-date="${escapeHTML(date)}">
        <div class="x2-day-head">
          <span class="x2-day-date"><i data-lucide="calendar"></i> ${formatDateDDMMYY(date)}</span>
          <span class="qcf-ws-chip" title="Vị trí kiểm trong ngày">${escapeHTML(wsTxt)}</span>
          ${qcFinalWorkerBadge(dayWorkers)}
          ${hourTxt}
          <span class="x2-day-cap" title="Tổng số lượng kiểm = Đạt + Ngoại lệ + Loại (cả ngày)"><i data-lucide="clipboard-check"></i> Tổng kiểm: <strong>${qcFinalFmt(dChecked)}</strong></span>
          <span class="x2-day-cap" title="Tổng đạt = Đạt + Ngoại lệ (cả ngày)">Tổng đạt: <strong style="color:#16a34a;">${qcFinalFmt(dPass)}</strong></span>
          <span class="x2-day-cap" title="Tỉ lệ lỗi = Loại ÷ Tổng số lượng kiểm (cả ngày)">Tỉ lệ lỗi: <strong style="color:${dErrPct != null && dErrPct > 10 ? '#b45309' : '#0f766e'};">${dErrPct == null ? '—' : `${qcFinalFmt(dErrPct, 1)}%`}</strong></span>
          ${kindChips}
        </div>
        ${shiftBlock}
        <div class="qcf-rows">${rowsHtml}</div>
      </div>`;
  }
  // ═══ PHẦN 9 ═══

  // ─── RENDER TOÀN BỘ THẺ (gọi từ renderQcView + sau mỗi thao tác) ──
  function renderQcFinalCard() {
    const dateEl = document.getElementById('qcf-date');
    if (dateEl && !dateEl.value) dateEl.value = qcFinalTodayISO(); // mở lần đầu → hôm nay
    syncQcFinalKindFields(); // đơn vị các ô + ẩn/hiện picker theo Loại kiểm + Vị trí
    updateQcFinalBanner();
    renderQcFinalStats();
    renderQcFinalTable();
    initLucide();
  }

  // ─── ĐẾM TRÊN THẺ MINI (launcher) ────────────────────────────
  function qcFinalCardCount() {
    const list = state.qcFinalRecords || [];
    if (!list.length) return 'Chưa kiểm';
    let thanh = 0;
    let van = 0;
    list.forEach(r => {
      if (!r) return;
      const pass = (Number(r.qtyOk) || 0) + (Number(r.qtyExcept) || 0);
      if (qcFinalKindOf(r.kind) === 'thanh') thanh += pass;
      else van += pass;
    });
    if (thanh > 0 && van > 0) {
      return `${list.length} lượt · ${qcFinalFmt(van)} tấm đạt · ${qcFinalFmt(thanh)} thanh đạt`;
    }
    if (thanh > 0) {
      return `${list.length} lượt · ${qcFinalFmt(thanh)} thanh đạt`;
    }
    if (van > 0) {
      return `${list.length} lượt · ${qcFinalFmt(van)} tấm đạt`;
    }
    return `${list.length} lượt`;
  }

  // ─── LƯU / SỬA / XÓA LƯỢT KIỂM ───────────────────────────────
  const qcFinalNumOf = id => {
    const el = document.getElementById(id);
    const v = Number((el || {}).value);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  function updateQcFinalPreview() {
    const preview = document.getElementById('qcf-preview');
    if (!preview) return null;
    const kind = qcFinalKindOf(((document.getElementById('qcf-kind') || {}).value) || 'van');
    const dateISO = ((document.getElementById('qcf-date') || {}).value) || '';
    const inputQty = qcFinalNumOf('qcf-input-qty');
    const qtyOk = qcFinalNumOf('qcf-ok');
    const qtyExcept = qcFinalNumOf('qcf-except');
    const qtyReject = qcFinalNumOf('qcf-reject');
    const totalChecked = qtyOk + qtyExcept + qtyReject;
    const totalPass = qtyOk + qtyExcept;
    const errorPct = totalChecked > 0 ? (qtyReject / totalChecked) * 100 : 0;
    const unit = qcFinalUnitOf(kind);

    let sourceRemain = null;
    const editing = qcFinalEditId
      ? (state.qcFinalRecords || []).find(r => r && r.id === qcFinalEditId)
      : null;
    const originalQty = editing ? (Number(editing.inputQty) || 0) : 0;
    if (kind === 'thanh' && qcFinalPickedSize) {
      const row = qcFinalThanhSizeStocks(qcFinalEditId || '', dateISO)
        .find(p => p.sizeKey === qcFinalPickedSize.sizeKey);
      if (row) {
        sourceRemain = Number(row.remain) || 0;
        if (editing && qcFinalKindOf(editing.kind) === 'thanh'
          && String(editing.sizeKey || '') === String(qcFinalPickedSize.sizeKey || '')) {
          sourceRemain += originalQty;
        }
      }
    } else if (kind === 'van' && qcFinalPicked) {
      if (qcFinalPicked.sizeKey) {
        const row = qcFinalVanBtpStocks(dateISO, qcFinalEditId || '')
          .find(p => p.sizeKey === qcFinalPicked.sizeKey);
        if (row) {
          sourceRemain = Number(row.remain) || 0;
          if (editing && qcFinalKindOf(editing.kind) === 'van'
            && String(editing.sizeKey || '') === String(qcFinalPicked.sizeKey || '')) {
            sourceRemain += originalQty;
          }
        }
      } else if (qcFinalPicked.productId || qcFinalPicked.name) {
        const row = qcFinalProductStocks(dateISO, qcFinalEditId || '')
          .find(p => qcFinalPicked.productId
            ? p.productId === qcFinalPicked.productId
            : p.name === qcFinalPicked.name);
        if (row) {
          sourceRemain = Number(row.remain) || 0;
          if (editing && qcFinalKindOf(editing.kind) === 'van') {
            const sameProduct = qcFinalPicked.productId
              ? String(editing.productId || '') === String(qcFinalPicked.productId || '')
              : String(editing.productName || '') === String(qcFinalPicked.name || '');
            if (sameProduct) sourceRemain += originalQty;
          }
        }
      }
    }
    const remaining = sourceRemain != null
      ? Math.max(0, sourceRemain - inputQty)
      : Math.max(0, inputQty - totalChecked);
    const overSource = sourceRemain != null && inputQty > sourceRemain;
    const overChecked = inputQty > 0 && totalChecked > inputQty;

    preview.innerHTML = `
      <div class="qcf-preview-title">Xem trước kết quả</div>
      <div class="qcf-preview-grid">
        <span>Đầu vào <strong>${qcFinalFmt(inputQty)}</strong> ${escapeHTML(unit)}</span>
        <span>Đạt <strong>${qcFinalFmt(qtyOk)}</strong></span>
        <span>Ngoại lệ <strong>${qcFinalFmt(qtyExcept)}</strong></span>
        <span>Loại / Hỏng <strong>${qcFinalFmt(qtyReject)}</strong></span>
        <span>Tổng kiểm <strong>${qcFinalFmt(totalChecked)}</strong></span>
        <span>Tổng đạt <strong>${qcFinalFmt(totalPass)}</strong></span>
        <span>Còn lại nguồn <strong>${qcFinalFmt(remaining)}</strong> ${escapeHTML(unit)}</span>
        <span>Tỉ lệ lỗi <strong>${qcFinalFmt(errorPct, 1)}%</strong></span>
      </div>
      ${(overSource || overChecked)
        ? `<div class="qcf-preview-warning">${overSource ? 'Đầu vào lớn hơn nguồn còn lại.' : ''}${overSource && overChecked ? ' ' : ''}${overChecked ? 'Tổng kiểm lớn hơn đầu vào.' : ''}</div>`
        : ''}`;
    preview.dataset.inputQty = String(inputQty);
    preview.dataset.qtyOk = String(qtyOk);
    preview.dataset.qtyExcept = String(qtyExcept);
    preview.dataset.qtyReject = String(qtyReject);
    preview.dataset.totalChecked = String(totalChecked);
    preview.dataset.totalPass = String(totalPass);
    preview.dataset.remaining = String(remaining);
    preview.dataset.errorPct = String(errorPct);
    return { inputQty, qtyOk, qtyExcept, qtyReject, totalChecked, totalPass, sourceRemain, remaining, overSource, errorPct };
  }
  function resetQcFinalForm() {
    qcFinalEditId = null;
    qcFinalPicked = null;
    qcFinalPickedSize = null;
    qcFinalSearchQ = '';
    const dateEl = document.getElementById('qcf-date');
    if (dateEl) dateEl.value = qcFinalTodayISO();
    ['qcf-input-qty', 'qcf-ok', 'qcf-except', 'qcf-reject'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const searchEl = document.getElementById('qcf-search');
    if (searchEl) searchEl.value = '';
    syncQcFinalPickerText();
    setQcFinalPickerOpen(false);
    updateQcFinalBanner();
    renderQcFinalProductList();
    updateQcFinalPreview();
  }
  function handleQcFinalSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!requireEditPermission()) return;
    if (qcFinalEditId) {
      const editing = (state.qcFinalRecords || []).find(r => r && r.id === qcFinalEditId);
      if (!editing) {
        showToast('Lượt đang sửa không còn tồn tại. Hãy bấm Làm mới...', 'error');
        return;
      }
    }
    const dateEl = document.getElementById('qcf-date');
    const wsEl = document.getElementById('qcf-workshop');
    const kindEl = document.getElementById('qcf-kind');
    const dateRaw = (dateEl || {}).value || '';
    const workshop = (wsEl && wsEl.value) || 'x2';
    const kind = qcFinalKindOf((kindEl && kindEl.value) || 'van');
    if (!dateRaw) { showToast('Vui lòng chọn Ngày kiểm!', 'error'); return; }
    const date = qcFinalDateISOOf(dateRaw);
    if (!date) { showToast('Ngày kiểm không hợp lệ theo lịch!', 'error'); return; }
    if (dateEl) dateEl.value = date;
    const inputQty = qcFinalNumOf('qcf-input-qty');
    const qtyOk = qcFinalNumOf('qcf-ok');
    const qtyExcept = qcFinalNumOf('qcf-except');
    const qtyReject = qcFinalNumOf('qcf-reject');
    if (inputQty <= 0) { showToast('Vui lòng nhập ĐẦU VÀO KIỂM (số tấm đem kiểm)!', 'error'); return; }
    if (qtyOk + qtyExcept + qtyReject <= 0) {
      showToast('Chưa có kết quả kiểm — hãy nhập ít nhất Số lượng đạt / Ngoại lệ / Loại!', 'error');
      return;
    }
    // Kiểm tra tồn nguồn thực trước tổng kết quả.
    // Sửa lượt cũ: trả lại đúng lượng của chính lượt đó vào tồn, chỉ khi
    // Loại và nguồn vẫn khớp; Xưởng 1 nhập tay không có nguồn.
    let availableSource = null;
    if (workshop !== 'x1') {
      const editing = qcFinalEditId
        ? (state.qcFinalRecords || []).find(r => r && r.id === qcFinalEditId)
        : null;
      const originalQty = editing ? (Number(editing.inputQty) || 0) : 0;
      if (kind === 'thanh' && qcFinalPickedSize) {
        const row = qcFinalThanhSizeStocks(qcFinalEditId || '', date)
          .find(p => p.sizeKey === qcFinalPickedSize.sizeKey);
        if (row) {
          availableSource = Number(row.remain) || 0;
          if (editing && qcFinalKindOf(editing.kind) === 'thanh'
            && String(editing.sizeKey || '') === String(qcFinalPickedSize.sizeKey || '')) {
            availableSource += originalQty;
          }
        }
      } else if (kind === 'van' && qcFinalPicked) {
        if (qcFinalPicked.sizeKey) {
          const row = qcFinalVanBtpStocks(date, qcFinalEditId || '')
            .find(p => p.sizeKey === qcFinalPicked.sizeKey);
          if (row) {
            availableSource = Number(row.remain) || 0;
            if (editing && qcFinalKindOf(editing.kind) === 'van'
              && String(editing.sizeKey || '') === String(qcFinalPicked.sizeKey || '')) {
              availableSource += originalQty;
            }
          }
        } else if (qcFinalPicked.productId || qcFinalPicked.name) {
          const row = qcFinalProductStocks(date, qcFinalEditId || '')
            .find(p => qcFinalPicked.productId
              ? p.productId === qcFinalPicked.productId
              : p.name === qcFinalPicked.name);
          if (row) {
            availableSource = Number(row.remain) || 0;
            if (editing && qcFinalKindOf(editing.kind) === 'van') {
              const sameProduct = qcFinalPicked.productId
                ? String(editing.productId || '') === String(qcFinalPicked.productId || '')
                : String(editing.productName || '') === String(qcFinalPicked.name || '');
              if (sameProduct) availableSource += originalQty;
            }
          }
        }
      }
      if (availableSource != null && inputQty > availableSource) {
        showToast(`Đầu vào kiểm (${qcFinalFmt(inputQty)} ${qcFinalUnitOf(kind)}) lớn hơn nguồn còn lại (${qcFinalFmt(availableSource)} ${qcFinalUnitOf(kind)})!`, 'error');
        return;
      }
    }
    if (workshop === 'x2' && (kind === 'van' || kind === 'thanh')
      && ((kind === 'thanh' ? !qcFinalPickedSize : !qcFinalPicked)
        || availableSource === null)) {
      showToast('Xưởng 2: hãy chọn nguồn tồn cần kiểm...', 'error');
      return;
    }
    if (qtyOk + qtyExcept + qtyReject > inputQty) {
      showToast('Tổng số (Đạt + Ngoại lệ + Loại) không thể lớn hơn Đầu vào kiểm!', 'error');
      return;
    }
    const snap = hrQcFinalSnapshot(date);
    const now = new Date().toISOString();
    // 'Kiểm thanh' → gắn CỠ thanh được kiểm (LINK về thẻ Bào Tinh cùng cỡ);
    // 'Kiểm ván' chọn VÁN THÔ BTP → gắn cỡ để tiếp tục theo dõi tồn chờ kiểm.
    const sizeFields = kind === 'thanh'
      ? { sizeKey: qcFinalPickedSize ? qcFinalPickedSize.sizeKey : '', sizeDims: qcFinalPickedSize ? qcFinalPickedSize.dims : [] }
      : { sizeKey: (qcFinalPicked && qcFinalPicked.sizeKey) || '', sizeDims: (qcFinalPicked && qcFinalPicked.dims) || [] };
    if (qcFinalEditId) {
      const r = (state.qcFinalRecords || []).find(x => x.id === qcFinalEditId);
      if (!r) { qcFinalEditId = null; }
      else {
        const snapshot = {
          ...r,
          sizeDims: Array.isArray(r.sizeDims) ? r.sizeDims.slice() : r.sizeDims
        };
        Object.assign(r, {
          date, workshop, kind, inputQty, qtyOk, qtyExcept, qtyReject,
          pairKey: qcFinalPairKeyOf(date),
          productId: qcFinalPicked ? qcFinalPicked.productId : '',
          productName: qcFinalPicked ? qcFinalPicked.name : '',
          sizeKey: sizeFields.sizeKey, sizeDims: sizeFields.sizeDims,
          workerNames: snap.workerNames, workTime: snap.workTime,
          workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
          updatedAt: now
        });
        if (!saveQcFinal()) {
          Object.keys(r).forEach(k => { if (!(k in snapshot)) delete r[k]; });
          Object.assign(r, snapshot);
          return;
        }
        resetQcFinalForm();
        renderQcFinalCard();
        renderQcFinalTable();
        showToast(`Đã cập nhật lượt kiểm ${formatDateDDMMYY(date)}!`, 'success');
        return;
      }
    }
    state.qcFinalRecords = state.qcFinalRecords || [];
    const record = {
      id: `qcf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date, workshop, kind, inputQty, qtyOk, qtyExcept, qtyReject,
      pairKey: qcFinalPairKeyOf(date),
      productId: qcFinalPicked ? qcFinalPicked.productId : '',
      productName: qcFinalPicked ? qcFinalPicked.name : '',
      sizeKey: sizeFields.sizeKey, sizeDims: sizeFields.sizeDims,
      workerNames: snap.workerNames, workTime: snap.workTime,
      workHours: snap.workHours, workHoursHC: snap.workHoursHC, workHoursTC: snap.workHoursTC,
      createdAt: now, updatedAt: now
    };
    state.qcFinalRecords.push(record);
    if (!saveQcFinal()) {
      const popped = state.qcFinalRecords.pop();
      if (popped !== record) {
        state.qcFinalRecords = (state.qcFinalRecords || []).filter(x => x !== record);
      }
      return;
    }
    resetQcFinalForm();
    renderQcFinalCard();
    showToast(`Đã lưu lượt kiểm ${formatDateDDMMYY(date)} — ${QC_FINAL_WORKSHOPS[workshop].label}!`, 'success');
  }
  // ═══ PHẦN 10 ═══

  // Nạp 1 lượt vào form để SỬA (ủy quyền click data-qcf-edit)
  function editQcFinalRecord(id) {
    if (!requireEditPermission()) return;
    const r = (state.qcFinalRecords || []).find(x => x.id === id);
    if (!r) return;
    qcFinalEditId = id;
    qcFinalPicked = r.productId || r.productName
      ? { productId: r.productId || '', name: r.productName || '', qty: Number(r.inputQty) || 0 }
      : null;
    qcFinalPickedSize = (qcFinalKindOf(r.kind) === 'thanh' && r.sizeKey)
      ? { sizeKey: String(r.sizeKey), dims: Array.isArray(r.sizeDims) ? r.sizeDims.map(Number) : [], remain: Number(r.inputQty) || 0 }
      : null;
    // 'Kiểm ván' chọn VÁN THÔ BTP → khôi phục luôn cỡ (sizeKey/sizeDims) để
    // lưu lại vẫn liên kết đúng dòng tồn chờ kiểm.
    if (qcFinalKindOf(r.kind) === 'van' && r.sizeKey) {
      if (!qcFinalPicked) {
        qcFinalPicked = {
          productId: r.productId || '',
          name: String(r.productName || '').trim() || `Ván thô ${qcFinalSizeLabel(r.sizeDims)}`,
          qty: Number(r.inputQty) || 0
        };
      }
      qcFinalPicked.sizeKey = String(r.sizeKey);
      qcFinalPicked.dims = Array.isArray(r.sizeDims) ? r.sizeDims.map(Number) : [];
    }
    const dateEl = document.getElementById('qcf-date');
    if (dateEl) dateEl.value = r.date || '';
    const wsEl = document.getElementById('qcf-workshop');
    if (wsEl) wsEl.value = r.workshop || 'x2';
    const kindEl = document.getElementById('qcf-kind');
    if (kindEl) kindEl.value = qcFinalKindOf(r.kind);
    const set = (id2, v) => {
      const el = document.getElementById(id2);
      if (el) el.value = (v == null || v === 0) ? '' : String(v);
    };
    set('qcf-input-qty', r.inputQty);
    set('qcf-ok', r.qtyOk);
    set('qcf-except', r.qtyExcept);
    set('qcf-reject', r.qtyReject);
    syncQcFinalKindFields();
    syncQcFinalPickerText();
    // Sau khi nạp đủ dữ liệu form, trả lại lượng của chính lượt sửa vào tồn
    // nguồn đang sống để picker/preview dùng số còn lại thực tế.
    if (qcFinalKindOf(r.kind) === 'thanh' && qcFinalPickedSize) {
      const row = qcFinalThanhSizeStocks(id, r.date || '')
        .find(p => p.sizeKey === qcFinalPickedSize.sizeKey);
      if (row) {
        qcFinalPickedSize.remain = (Number(row.remain) || 0) + (Number(r.inputQty) || 0);
      } else {
        qcFinalPickedSize.remain = 0;
      }
    } else if (qcFinalKindOf(r.kind) === 'van' && qcFinalPicked) {
      if (qcFinalPicked.sizeKey) {
        const row = qcFinalVanBtpStocks(r.date || '', id)
          .find(p => p.sizeKey === qcFinalPicked.sizeKey);
        qcFinalPicked.qty = row
          ? (Number(row.remain) || 0) + (Number(r.inputQty) || 0)
          : 0;
      } else if (qcFinalPicked.productId || qcFinalPicked.name) {
        const row = qcFinalProductStocks(r.date || '', id)
          .find(p => qcFinalPicked.productId
            ? p.productId === qcFinalPicked.productId
            : p.name === qcFinalPicked.name);
        qcFinalPicked.qty = row
          ? (Number(row.remain) || 0) + (Number(r.inputQty) || 0)
          : 0;
      }
    }
    syncQcFinalPickerText();
    updateQcFinalBanner();
    renderQcFinalTable();
    updateQcFinalPreview();
    const content = document.getElementById('qc-detail-content');
    const card = document.getElementById('qc-detail-card');
    const form = document.getElementById('qcf-form');
    if (content) content.scrollTop = 0;
    if (card) card.scrollTop = 0;
    if (form && typeof form.scrollIntoView === 'function') form.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (kindEl && typeof kindEl.focus === 'function') kindEl.focus();
    else if (form && typeof form.querySelector === 'function') {
      const first = form.querySelector('input:not([type="hidden"]), select, textarea, button');
      if (first && typeof first.focus === 'function') first.focus();
    }
    initLucide();
  }
  // Xóa 1 lượt kiểm (tombstone chặn mây đẩy ngược — giống mọi danh sách khác)
  function deleteQcFinalRecord(id) {
    if (!requireEditPermission()) return;
    const r = (state.qcFinalRecords || []).find(x => x.id === id);
    if (!r) return;
    if (!confirm(`Xóa lượt kiểm ${formatDateDDMMYY(r.date)} — ${(QC_FINAL_WORKSHOPS[r.workshop] || QC_FINAL_WORKSHOPS.x2).label}?`)) return;
    const snapshotList = (state.qcFinalRecords || []).slice();
    const snapshotDeletedIds = JSON.parse(JSON.stringify(state.deletedIds && typeof state.deletedIds === 'object'
      ? state.deletedIds : {}));

    // 1) Chỉ thay đổi danh sách sau khi đã xác nhận xóa.
    // 2) Đánh dấu tombstone rồi mới lưu danh sách — tombstone đi kèm cùng snapshot.
    state.qcFinalRecords = snapshotList.filter(x => x.id !== id);
    trackDeleted('qcFinalRecords', id);
    if (!saveQcFinal()) {
      state.qcFinalRecords = snapshotList;
      state.deletedIds = snapshotDeletedIds;
      // Hoàn tác cả lần ghi tombstone trên localStorage nếu nó đã được ghi trước
      // khi ghi danh sách chính thất bại.
      try {
        localStorage.setItem(STORAGE_KEY_DELETED_IDS, JSON.stringify(snapshotDeletedIds));
      } catch (err) { /* nếu bộ nhớ cũng chặn ghi, state vẫn được hoàn tác */ }
      return;
    }
    if (qcFinalEditId === id) qcFinalEditId = null;
    updateQcFinalBanner();
    renderQcFinalCard();
    renderQcFinalTable();
    renderQcFinalProductList();
    updateQcFinalPreview();
    showToast('Đã xóa lượt kiểm.', 'info');
  }
  // Ủy quyền click Sửa/Xóa trong bảng thẻ ngày (events.js gọi)
  function onQcFinalTableClick(e) {
    const editBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-edit]') : null;
    if (editBtn) { editQcFinalRecord(editBtn.getAttribute('data-qcf-edit')); return true; }
    const delBtn = e.target && e.target.closest ? e.target.closest('[data-qcf-delete]') : null;
    if (delBtn) { deleteQcFinalRecord(delBtn.getAttribute('data-qcf-delete')); return true; }
    return false;
  }
  // Bấm RA NGOÀI danh sách nổi → tự đóng (giống các picker khác). Danh sách đã
  // PORTAL ra `document.body` nên ngoài `#qcf-in-group` phải giữ nguyên khi bấm
  // TRONG `#qcf-picker` (ô tìm nhanh / thẻ thành phẩm).
  function qcFinalMaybeClosePicker(e) {
    if (!qcFinalPickerOpen) return false;
    if (e.target && e.target.closest && (e.target.closest('#qcf-in-group') || e.target.closest('#qcf-picker'))) return false;
    setQcFinalPickerOpen(false);
    return true;
  }
  // ĐỔI NGÀY KIỂM: bỏ lựa chọn nguồn cũ để số dư được nạp lại theo ngày mới
  // (trừ khi đang SỬA 1 lượt — giữ nguyên số đang nạp), rồi vẽ lại danh sách.
  function qcFinalOnDateChange() {
    // Kiểm Ván: đổi ngày thì tra lại nguồn gốc theo cỡ hoặc thành phẩm.
    // Với lượt đang SỬA, giữ nguồn gốc và số đầu vào gốc khi nguồn vẫn còn.
    // Kiểm Thanh: cỡ thanh phụ thuộc ngày qua các lượt Bào thanh/QC đến ngày đó.
    const kindSel = document.getElementById('qcf-kind');
    const kind = qcFinalKindOf((kindSel && kindSel.value) || 'van');
    const dateVal = (document.getElementById('qcf-date') || {}).value || '';
    const editing = qcFinalEditId
      ? (state.qcFinalRecords || []).find(r => r && r.id === qcFinalEditId)
      : null;
    if (kind !== 'thanh') {
      if (editing && editing.date === dateVal) {
        // giữ nguồn khi ngày không đổi trong chế độ sửa
      } else if (editing && qcFinalKindOf(editing.kind) === 'van'
        && (String(editing.sizeKey || '').trim()
          || String(editing.productId || '').trim()
          || String(editing.productName || '').trim())) {
        let row = null;
        const originalSizeKey = String(editing.sizeKey || '').trim();
        if (originalSizeKey) {
          row = qcFinalVanBtpStocks(dateVal, qcFinalEditId || '')
            .find(p => p.sizeKey === originalSizeKey) || null;
          if (row) {
            qcFinalPicked = {
              productId: '',
              name: row.name,
              qty: Number(row.remain) || 0,
              sizeKey: row.sizeKey,
              dims: Array.isArray(row.dims) ? row.dims : []
            };
            qcFinalPickedSize = null;
          }
        } else {
          const originalProductId = String(editing.productId || '').trim();
          const originalProductName = String(editing.productName || '').trim();
          const legacyDims = qcFinalDimsNums(originalProductName);
          const legacySizeKey = legacyDims.length === 3 ? legacyDims.join('×') : '';
          const vanRows = qcFinalVanBtpStocks(dateVal, qcFinalEditId || '');
          row = vanRows.find(p => {
            if (legacySizeKey && p.sizeKey === legacySizeKey) return true;
            if (legacyDims.length === 3 && Array.isArray(p.dims)
              && p.dims.length === 3
              && p.dims.every((n, i) => Number(n) === legacyDims[i])) return true;
            return !!originalProductName
              && String(p.name || '').trim() === originalProductName;
          }) || null;
          if (row) {
            qcFinalPicked = {
              productId: '',
              name: row.name,
              qty: Number(row.remain) || 0,
              sizeKey: row.sizeKey,
              dims: Array.isArray(row.dims) ? row.dims : []
            };
            qcFinalPickedSize = null;
          } else {
            row = qcFinalProductStocks(dateVal, qcFinalEditId || '')
              .find(p => originalProductId
                ? p.productId === originalProductId
                : p.name === originalProductName) || null;
          }
          if (row) {
            if (!qcFinalPicked) {
              qcFinalPicked = {
                productId: row.productId,
                name: row.name,
                qty: Number(row.remain) || 0
              };
              qcFinalPickedSize = null;
            }
          }
        }
        if (!row) {
          qcFinalPicked = null;
          qcFinalPickedSize = null;
          const inputQty = document.getElementById('qcf-input-qty');
          if (inputQty) inputQty.value = '';
          syncQcFinalPickerText();
          showToast('Nguồn Kiểm Ván ban đầu không còn tại ngày đã chọn — hãy chọn lại nguồn tồn.', 'error');
        } else {
          const inputQty = document.getElementById('qcf-input-qty');
          if (inputQty) inputQty.value = String(Number(editing.inputQty) || 0);
          syncQcFinalPickerText();
        }
      } else {
        qcFinalPicked = null;
        qcFinalPickedSize = null;
        const inputQty = document.getElementById('qcf-input-qty');
        if (inputQty) inputQty.value = '';
        syncQcFinalPickerText();
      }
    } else {
      if (qcFinalPickedSize) {
        const row = qcFinalThanhSizeStocks(qcFinalEditId || '', dateVal)
          .find(p => p.sizeKey === qcFinalPickedSize.sizeKey);
        if (row) {
          const liveRemain = Number(row.remain) || 0;
          if (editing && qcFinalKindOf(editing.kind) === 'thanh'
            && String(editing.sizeKey || '') === String(qcFinalPickedSize.sizeKey || '')) {
            qcFinalPickedSize.remain = liveRemain + (Number(editing.inputQty) || 0);
            // Giữ nguyên ô Đầu vào kiểm khi sửa: không ghi đè bằng tồn live.
          } else {
            qcFinalPickedSize.remain = liveRemain;
            const inputQty = document.getElementById('qcf-input-qty');
            if (inputQty) inputQty.value = liveRemain ? String(liveRemain) : '';
          }
        } else {
          qcFinalPickedSize = null;
          const inputQty = document.getElementById('qcf-input-qty');
          if (inputQty) inputQty.value = '';
          syncQcFinalPickerText();
        }
      } else {
        qcFinalPickedSize = null;
        const inputQty = document.getElementById('qcf-input-qty');
        if (inputQty) inputQty.value = '';
        syncQcFinalPickerText();
      }
    }
    renderQcFinalProductList();
    updateQcFinalPreview();
  }

export {
  QC_FINAL_KINDS,
  QC_FINAL_WORKSHOPS,
  closeQcFinalRateModal,
  deleteQcFinalRecord,
  editQcFinalRecord,
  handleQcFinalRateAddMonth,
  handleQcFinalRateRowReset,
  handleQcFinalRateRowSave,
  handleQcFinalSubmit,
  hrQcFinalAssignmentsOf,
  hrQcFinalSnapshot,
  isQcFinalPos,
  loadQcFinal,
  loadQcFinalRates,
  onQcFinalListClick,
  onQcFinalRateRowClick,
  onQcFinalTableClick,
  openQcFinalRateModal,
  positionQcFinalPicker,
  qcFinalCardCount,
  qcFinalDayHoursOf,
  qcFinalDateISOOf,
  qcFinalDisplay,
  qcFinalKindOf,
  qcFinalMaybeClosePicker,
  qcFinalOnDateChange,
  qcFinalNormalizeName,
  qcFinalResolveProduct,
  qcFinalPairKeyOf,
  qcFinalPairLabel,
  qcFinalPairWeeks,
  qcFinalProductStocks,
  qcFinalProducts2Weeks,
  // ── 'KIỂM VÁN': ván thô BTP (lượt ép CHỈ điền "Ván Thô Tạo Ra") ──
  qcFinalVanBtpStocks,
  qcFinalIsBtpPress,
  // ── 'KIỂM THANH': cỡ thanh ĐẦU RA của Bào thanh (LINK về thẻ Bào Tinh) ──
  qcFinalThanhSizeStocks,
  qcFinalSizeLabel,
  qcFinalRateEntryOf,
  qcFinalRateOf,
  qcFinalTodayISO,
  qcFinalUnitOf,
  renderQcFinalCard,
  renderQcFinalProductList,
  renderQcFinalRateModal,
  renderQcFinalStats,
  renderQcFinalTable,
  resetQcFinalForm,
  saveQcFinal,
  saveQcFinalRates,
  setQcFinalPickerOpen,
  setQcFinalSearchQ,
  sumQcFinalHoursSplit,
  syncQcFinalKindFields,
  syncQcFinalWorkshopFields,
  toggleQcFinalPicker,
  updateQcFinalBanner,
  updateQcFinalPreview
};
