// ═══════════════════════════════════════════════════════════════
// js/report-specs.js — DANH MỤC BÁO CÁO XUẤT EXCEL (CHỈ KHAI BÁO)
//   • Mỗi báo cáo = 1 mục trong REPORT_SPECS. Thêm công đoạn/thẻ mới
//     chỉ cần thêm 1 mục ở đây (không viết modal/hàm xuất riêng).
//   • `source`  → nguồn dữ liệu của tab Công Đoạn SX (engine js/export-xlsx.js)
//   • `builder` → hàm dựng dữ liệu có sẵn theo tab (planning/materials/qc/hr)
//   • `kind`    → báo cáo dựng trực tiếp trong js/report-center.js
//   • `filters` → các ô lọc cần hiện (engine tự vẽ, không code tay từng báo cáo)
//   KHÔNG import gì ở đây (tránh vòng import) — chỉ dữ liệu thuần.
// ═══════════════════════════════════════════════════════════════

export const REPORT_GROUPS = [
  { id: 'x2',        label: 'Xưởng 2',     short: 'X2' },
  { id: 'x1',        label: 'Xưởng 1',     short: 'X1' },
  { id: 'planning',  label: 'Kế Hoạch',    short: 'KH' },
  { id: 'materials', label: 'Nguyên Liệu', short: 'NL' },
  { id: 'qc',        label: 'QC',          short: 'QC' },
  { id: 'hr',        label: 'Nhân Sự',     short: 'NS' }
];

// 14 thẻ Xưởng 2 — id nguồn PHẢI khớp X2_EXPORT_SOURCES (js/export-xlsx.js)
const X2_REPORTS = [
  { id: 'batch',   label: 'Lô nan (Than Hóa + Sấy)',        cardId: 'x2-than-hoa-card' },
  { id: 'boluong', label: 'Bốc Luồng',                      cardId: 'x2-bo-luong-card' },
  { id: 'cut',     label: 'Nhật ký Cắt / Chọn',             cardId: 'x2-cut-card' },
  { id: 'boong',   label: 'Bổ Ống',                         cardId: 'x2-bo-ong-card' },
  { id: 'baotho',  label: 'Chạy Máy Bào Thô',               cardId: 'x2-bao-tho-card' },
  { id: 'chonnan', label: 'Chọn Nan Thô',                   cardId: 'x2-chon-nan-tho-card' },
  { id: 'baotinh', label: 'Bào Tinh',                       cardId: 'x2-bao-tinh-card' },
  { id: 'bullig',  label: 'Bullig (Gia công + Chọn thanh)', cardId: 'x2-bullig-card' },
  { id: 'xulyloi', label: 'Xử Lý Lỗi',                      cardId: 'x2-xu-ly-loi-card' },
  { id: 'hotro',   label: 'Hỗ Trợ + Công Đoạn Lẻ',          cardId: 'x2-ho-tro-card' },
  { id: 'phupham', label: 'Phụ Phẩm & Băm (bán / tiêu hủy)', cardId: 'x2-phu-pham-card' },
  { id: 'kho',     label: 'Kho Nan (Tồn · Nhập / Xuất / Phiếu)', cardId: 'x2-kho-card' },
  { id: 'epvan',   label: 'Ép Ván',                         cardId: 'x2-ep-van-card' }
];

// 8 công đoạn Xưởng 1 + Kho Nan + Kế hoạch xuất nan.
export const X1_REPORTS = [
  { id: 'x1catong',   label: 'Cắt Ống',           cardId: 'x1-cat-ong-card' },
  { id: 'x1saysinh',  label: 'Sấy Sinh',          cardId: 'x1-say-sinh-card' },
  { id: 'x1boc',      label: 'Bốc',               cardId: 'x1-boc-card' },
  { id: 'x1locong',   label: 'Lọc Ống',           cardId: 'x1-loc-ong-card' },
  { id: 'x1catmat',   label: 'Cắt Mắt',           cardId: 'x1-cat-mat-card' },
  { id: 'x1bo',       label: 'Bổ',                cardId: 'x1-bo-card' },
  { id: 'x1phoisay',  label: 'Phơi Sấy',          cardId: 'x1-phoi-say-card' },
  { id: 'x1locthanh', label: 'Lọc Thanh / Bó Xô', cardId: 'x1-loc-thanh-card', cardIds: ['x1-kho-card'] },
  { id: 'x1nanplan',  label: 'Kế Hoạch Xuất Nan', cardId: 'x1-nan-plan-card' }
];

// Nguồn X2/X1 HỖ TRỢ xuất dạng TÓM TẮT (theo ngày) — chỉ các nguồn này mới có bộ lọc 'variant'.
// ⚠ Giữ KHỚP danh sách id với SUMMARY_STAGES_BY_SOURCE trong js/export-xlsx.js.
export const X2_SUMMARY_SOURCES = [
  'batch', 'boluong', 'cut', 'boong', 'baotho', 'chonnan', 'baotinh', 'bullig',
  'x1catong', 'x1saysinh', 'x1boc', 'x1locong', 'x1catmat', 'x1bo', 'x1locthanh'
];
const filtersFor = r => (X2_SUMMARY_SOURCES.includes(r.id) ? ['period', 'variant'] : ['period']);

export const REPORT_SPECS = [
  // ── XƯỞNG 2 ───────────────────────────────────────────────────
  ...X2_REPORTS.map(r => ({ ...r, group: 'x2', source: r.id, filters: filtersFor(r), code: `X2_${r.id}` })),
  { id: 'x2-balance', group: 'x2', label: 'Cân Đối Khối Lượng Theo Tháng',
    kind: 'massBalance', filters: ['period'], code: 'X2_CanDoiKhoiLuong' },
  { id: 'x2-costing', group: 'x2', label: 'Giá Thành 1 KG Ống Đạt (theo tháng)',
    kind: 'costing', filters: ['period'], code: 'X2_GiaThanhOngDat' },
  // BÁO CÁO SỰ CỐ (20/10/2026): phiếu sự cố của CẢ 2 xưởng + Than Hóa + Sấy.
  // Phiếu ĐÃ DUYỆT chính là giờ sự cố đang trừ vào công suất/hiệu suất công đoạn.
  { id: 'suco', group: 'x2', label: 'Báo Cáo Sự Cố (X2 + Than Hóa + X1)',
    kind: 'incidents', filters: ['period'], code: 'BaoCao_SuCo' },
  // ── XƯỞNG 1 ───────────────────────────────────────────────────
  ...X1_REPORTS.map(r => ({ ...r, group: 'x1', source: r.id, filters: filtersFor(r), code: `X1_${r.id}` })),

  // ── KẾ HOẠCH ──────────────────────────────────────────────────
  { id: 'plan-items', group: 'planning', label: 'Kế Hoạch Sản Xuất Theo Tuần',
    builder: 'planning', filters: ['year', 'week', 'planProduct'], code: 'KeHoach_SanXuat' },
  { id: 'plan-rates', group: 'planning', label: 'Định Mức Nguyên Vật Liệu',
    kind: 'planRates', filters: [], code: 'DinhMuc_NguyenVatLieu' },
  { id: 'plan-history', group: 'planning', label: 'Sổ Kế Hoạch Theo Tuần (1 dòng/tuần)',
    kind: 'planHistory', filters: ['period'], code: 'SoKeHoach_Tuan' },

  // ── NGUYÊN LIỆU ───────────────────────────────────────────────
  { id: 'mat-records', group: 'materials', label: 'Nhật Ký Nhập Nguyên Liệu',
    builder: 'materials', filters: ['period', 'matLoc', 'matType', 'matSup'], code: 'NhatKy_NguyenLieu' },
  { id: 'mat-suppliers', group: 'materials', label: 'Bảng Thông Tin Nhà Cung',
    kind: 'suppliers', filters: [], code: 'NhaCungCap' },

  // ── QC ────────────────────────────────────────────────────────
  { id: 'qc-export', group: 'qc', label: 'Bảng Xuất Hàng QC',
    builder: 'qc', filters: ['year', 'week', 'qcProduct'], code: 'QC_XuatHang' },
  { id: 'qc-final', group: 'qc', label: 'Kiểm Sau Sản Xuất',
    kind: 'qcFinal', filters: ['period', 'qcfKind'], code: 'QC_KiemSauSanXuat' },
  { id: 'qc-press', group: 'qc', label: 'Nhật Ký Theo Dõi Ép Ván',
    kind: 'qcPress', filters: ['period', 'verdict'], code: 'QC_NhatKyEpVan' },

  // ── NHÂN SỰ (10 thẻ nhanh — giữ nguyên id cũ) ─────────────────
  { id: 'hr-emp',         group: 'hr', label: 'Nhân Viên — Danh Sách Nhân Viên',     builder: 'hr', filters: ['dept'], code: 'NhanSu_NhanVien' },
  { id: 'hr-timesheet',   group: 'hr', label: 'Bảng Chấm Công Theo Tháng (HC/TC)',   builder: 'hr', filters: ['dept', 'month'], code: 'NhanSu_ChamCongThang' },
  { id: 'hr-att-day',     group: 'hr', label: 'Chấm Công & Phân Vị — Theo Ngày',     builder: 'hr', filters: ['dept', 'date'], code: 'NhanSu_ChamCongNgay' },
  { id: 'hr-att-stats',   group: 'hr', label: 'Thống Kê Đi Làm — Theo Tháng',        builder: 'hr', filters: ['dept', 'month'], code: 'NhanSu_TK_DiLam' },
  { id: 'hr-evaluation',  group: 'hr', label: 'Đánh Giá Công Nhân — Theo Tháng',     builder: 'hr', filters: ['dept', 'month'], code: 'NhanSu_DanhGiaCongNhan' },
  { id: 'hr-pos',         group: 'hr', label: 'Vị Trí Làm Việc & Kỹ Năng',           builder: 'hr', filters: ['dept'], code: 'NhanSu_ViTri' },
  { id: 'hr-ci',          group: 'hr', label: 'Giờ Máy Chấm Công',                   builder: 'hr', filters: ['dept'], code: 'NhanSu_GioMay' },
  { id: 'hr-ci-compare',  group: 'hr', label: 'Đối Chiếu Bố Trí ↔ Máy Chấm Công',     kind: 'ciCompare', filters: ['period', 'dept'], code: 'NhanSu_DoiChieuChamCong' },
  { id: 'hr-pay-lock',    group: 'hr', label: 'Bảng Chốt Công Theo Tháng',            kind: 'payLock',   filters: ['period'], code: 'NhanSu_BangChotCong' },
  { id: 'hr-pay-summary', group: 'hr', label: 'Tổng Hợp Công Theo Nhân Viên',          kind: 'paySummary',filters: ['period'], code: 'NhanSu_TongHopCong' },
  { id: 'hr-pay-slip',    group: 'hr', label: 'Phiếu Công Cá Nhân (in ký)',            kind: 'paySlip',   filters: ['period'], code: 'NhanSu_PhieuCong' },
  { id: 'hr-leave',       group: 'hr', label: 'Đơn Xin Nghỉ Phép',                   builder: 'hr', filters: ['dept'], code: 'NhanSu_NghiPhep' },
  { id: 'hr-leave-stats', group: 'hr', label: 'Thống Kê Nghỉ Phép — Theo Nhân Viên', builder: 'hr', filters: ['dept'], code: 'NhanSu_TK_NghiPhep' },
  { id: 'hr-recruit',     group: 'hr', label: 'Nhân Sự Cần — Tuyển Dụng',            builder: 'hr', filters: [], code: 'NhanSu_TuyenDung' },
  { id: 'hr-posneed',     group: 'hr', label: 'Nhân Sự Cần Tại Các Vị Trí',          builder: 'hr', filters: [], code: 'NhanSu_NhanSuCan' }
];

export function reportById(id) {
  return REPORT_SPECS.find(r => r.id === id) || null;
}
export function reportsOfGroup(gid) {
  return REPORT_SPECS.filter(r => r.group === gid);
}
export function groupOfReport(id) {
  const r = reportById(id);
  return r ? REPORT_GROUPS.find(g => g.id === r.group) || null : null;
}
export function reportIdForCard(cardId) {
  const r = REPORT_SPECS.find(x => x.cardId === cardId || (x.cardIds || []).includes(cardId));
  return r ? r.id : '';
}
export function defaultReportId() {
  return REPORT_SPECS[0].id;
}
