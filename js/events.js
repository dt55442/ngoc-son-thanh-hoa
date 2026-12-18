// ═══════════════════════════════════════════════════════════
// js/events.js — tách từ app.js (refactor ES-modules phase 1)
// ═══════════════════════════════════════════════════════════
import { applyViewerPreviewSession, checkAuthAndRender, closeUserEditModal, closeUserPermsModal, closeUsersMgrModal, handleAddUserSubmit, handleResetSubmit, handleUserEditSubmit, handleUserPermsSubmit, onSysExport, onSysFlagPreset, onSysFlagToggle, onSysPermChange, onSysPermReset, onSysReset, openUsersMgrModal, renderSysPerms, saveSession, sendPasswordResetToUser, sysSetTab, toggleAuthPanel } from './auth.js';
// TRẠNG THÁI CHỜ + BẢNG LỖI XÁC THỰC (module không import gì — tránh vòng import)
import { authErrorText, authMarkStep, authReset, isAuthBusy, setAuthBusy } from './auth-ui.js';
import { alOnLocationChipClick, alOnReworkQtyInput, alOnSourceListClick, alOnCardQtyInput, alGridCloseHelp, alGridToggleHelp, alOnEntryModeClick, alOnGridClick, alOnGridDateClick, alOnGridKeydown, alOnGridQtyInput, alSetGridSearch, alSetGridSort, alPickAll, alPositionSourcePanel, alSetSourceQuery, alSetSourceQtyQuery, alSetRework, alSetShowDryAll, alShowNewLocationRow, alToggleLocationPanel, alToggleSourcePanel, alOnSheetClick, alBulkAddRow, alBulkOnClick, alBulkOnInput, toggleAlBulkEntryMode, closeAddLotModal, closeBatchFormModal, closeTransferKhoModal, ckOnLocChipClick, ckOnLotPanelClick, ckOnStageSegPick, ckToggleLotList, deletePickedBatches, deletePickedKhoStockLots, exitKanbanPickMode, exitKhoStockPickMode, handleAddLotSubmit, handleAlAddLocation, handleBatchFormSubmit, handleKhoAddMultiSubmit, handleTransferKhoSubmit, kanbanSelectAll, onKanbanPickChange, onKhoStockPickChange, openAddLotModal, openBatchFormModal, openKhoAddMultiModal, openTransferKhoModal, renderAlChargeOptions, renderAlGrid, selectAllKhoStockLots, syncAddLotUI, syncTransferKhoUI, toggleKanbanPickMode, toggleKhoStockPickMode, updateCkNewVolume, updateCkPosInfo, wireKhoAddMultiEvents } from './batch-modals.js';
import { applyRoleToUI, flushPendingCloudPush, initLucide, isFirebaseOnline, pendingRecordCount, pullCloudToLocal, requireEditPermission, uploadLocalDataToCloud, syncNow, openSyncConflicts, closeSyncConflicts, applySyncConflictChoice, clearAllSyncConflicts, renderSyncConflicts, openPendingList, closePendingList, renderPendingList } from './cloud.js';
import { photoSyncKick, photoSyncNow } from './photo-sync.js'; // KÊNH ẢNH THUMB (đẩy dần, js/photo-sync.js)
import { untrackDeleted } from './tombstone.js';
import { closeChartBuilderModal, closeDashHelp, handleChartBuilderSubmit, openChartBuilderModal, openDashHelp, populateBuilderOptions, updateChartBuilderPreview } from './dashboard.js';
import { closeCustomExportModal, closeExportPreviewModal, closeHrXlsxExportModal, closeMaterialsExportModal, closePlanningExportModal, closePressExportModal, closeQcXlsxExportModal, closeX2ExportModal, deleteExportPreviewRow, exportPreviewToXlsx, handleCustomExportSubmit, handleHrXlsxExportSubmit, handleMaterialsExportSubmit, handlePlanningExportSubmit, handlePressExportSubmit, handleQcXlsxExportSubmit, handleX2ExportSubmit, noteExportPreviewEdit, openCustomExportModal, openCustomExportPreview, openHrXlsxExportModal, openHrXlsxExportPreview, openMaterialsExportModal, openMaterialsExportPreview, openPlanningExportModal, openPlanningExportPreview, openPressExportModal, openPressExportPreview, openQcXlsxExportModal, openQcXlsxExportPreview, openX2ExportModal, openX2ExportPreview, printExportPreview, refreshExportPreview, setExportPreviewColWidth, syncHrXlsxCardUI, syncX2VariantAvailability } from './export-xlsx.js';
import { openStorageAudit, closeStorageAudit, renderStorageAudit, runStorageAuditAction, requestPersistentStorageFromAudit } from './storage-audit.js';
import { closeHistoryModal, openHistoryModal, setHistoryDomainFilter, setHistoryTabFilter, setHistoryUserFilter, clearHistory } from './history.js';
import { closeReportCenter, exportReportGroup, handleReportSubmit, onReportCenterClick, onReportFilterChange, openReportCenter, openReportPreview } from './report-center.js';
import { openLeadershipReportPreview, printLeadershipReport, setLeadershipPeriodKey, setLeadershipPeriodMode, shiftLeadershipPeriod } from './leadership-dashboard.js';
// BẢNG ĐỊNH MỨC TỔNG HỢP + PHÊ DUYỆT (nút "Định Mức" cạnh "Lịch Sử" — tab Công Đoạn SX)
import { closeRateCenter, onRateCenterClick, openRateCenter } from './rate-center.js';
import { closeColumnFilters, toggleKanbanDensity } from './kanban.js';
import { renderAll, setActiveMobileStage, switchView } from './main.js';
import { preloadModulesForView } from './module-loader.js';
import { showMoreX2ChonNan } from './xuong2.js';
import { closeMaterialRateModal, closeMatrixTraceModal, closePlanningEditModal, closePlanningItemModal, dimUseKey, getUniqueNanTypes, handleMaterialRateSubmit, handlePlanningEditSubmit, handlePlanningItemSubmit, openMaterialRateModal, openMatrixTraceModal, openPlanningItemModal, planHistOnHideDone, planHistOnMonth, planHistOnQuarter, planHistOnRowClick, planHistOnSearch, renderPlanningMatrix, savePlanningForecast, savePlanningStock, toggleRateTableCollapse } from './planning.js';
import { addPressLine, addPressStick, closePressModal, closePressNoteModal, closePressWorkersModal, handlePressInventoryAdjustment, filterPressInventoryProducts, handlePressNoteDelete, handlePressNoteSubmit, handlePressRecordSubmit, hidePressNotePopover, handleX2EpVanRateSave, openPressModal, openPressNoteModal, openPressWorkersModal, populatePressWeekFilter, pressToggleSec, recalcPressQuantities, refreshPressProductSelect, refreshPressSecChecks, refreshPressStickHints, refreshPressWorkersPreview, syncPressShiftField, renderPlanCapacityChart, renderPlanVsPressChart, renderPressChart, renderX2EpVanDayCards, renderX2EpVanRateBar, showPressNotePopover, setPlanVsPressSpan, setPlanVsPressTotal, setPlanVsPressUnit, setPvChartMode, shiftPlanCapacityWindow, shiftPlanVsPressWeek, suggestPressMaterialFields, shiftPressWeekFilter, switchX2EpVanFrame, togglePlanVsPressMode, togglePressNotesExpanded, openEpvHelp, closeEpvHelp } from './press.js';
import { addMaterialPlanWeek, closeMaterialModal, closeMaterialPhotoModal, deleteMaterial, handleMaterialImageSelect, handleMaterialPlanInput, handleMaterialSubmit, materialPhotoNav, mpTotalsViewOf, openMaterialModal, openMaterialPhotoModal, refreshMaterialTypeSuggestions, removeMaterialPlanWeek, renderMaterialImagePreviews, renderMaterialPlanChart, renderMaterialPlanTable, renderMaterialTotals, renderMaterialView, setMpTotalsMode, setMpTotalsPeriod, shiftMaterialPlanChartWeek, shiftMpTotalsPeriod, toggleMpView, updateMaterialWeight } from './materials.js';
import { baoTinhClearPicks, baoTinhPickAll, renderX2BaoTinhList, addBaoThanhOutSize, baoTinhInputPool, setBaoThanhInput, setBaoThanhOut, toggleBaoThanhInputPicker, toggleBaoThanhOutPicker, renderBaoThanhInputList, renderX2BaoThanhForm, openX2BaoTinhRateModal, closeX2BaoTinhRateModal, renderX2BaoTinhRateModal, handleX2BaoTinhRateAddMonth, handleX2BaoTinhRateRowSave, handleX2BaoTinhRateRowReset, setX2BaoTinhFilterMode, shiftX2BaoTinhFilter, deleteXuong2BaoTho, deleteXuong2BoOng, deleteXuong2ChonNan, deleteXuong2Bullig, deleteXuong2Cut, deleteXuong2Boluong, deleteXuong2BaoTinh, editXuong2BaoTho, editXuong2BoOng, editXuong2ChonNan, onChonNanInlineEdit, nanSay1UseOf, editXuong2Bullig, editXuong2Cut, editXuong2Boluong, editXuong2BaoTinh, handleX2BaoThoRateSave, handleX2BoOngRateSave, handleX2BulligRateSave, handleX2CapRateSave, handleX2BoluongRateSave, handleX2ChonNanRateSave, handleXuong2BaoThoSubmit, handleXuong2BaoTinhSubmit, handleXuong2BoOngSubmit, handleXuong2BulligSubmit, handleXuong2ChonNanSubmit, handleXuong2CutSubmit, handleXuong2BoluongSubmit, onBaoTinhListClick, onBaoTinhGroupInput, onBaoTinhGroupClick, onBulligListClick, onBulligGroupInput, renderX2BulligGroups, renderX2BaoThoCalc, renderX2BaoTinhCalc, renderX2BaoTinhGroups, renderX2BaoThoRateBar, renderX2BoOngRateBar, renderX2BoluongRateBar, renderX2BulligCalc, renderX2BulligRateBar, renderX2BulligLotList, renderX2ChonNanCalc, renderX2ChonNanRateBar, resetXuong2BaoThoForm, resetXuong2BaoTinhForm, resetXuong2BoOngForm, resetXuong2BulligForm, resetXuong2ChonNanForm, resetXuong2CutForm, resetXuong2BoluongForm, syncX2BulligKindRows, syncX2ChonNanExternalFields, toggleX2BaoThoTable, toggleX2BaoTinhTable, toggleX2BulligTable, toggleX2ChonNanTable, toggleX2CutTable, shiftX2CutMonth, openX2CutDayModal, closeX2CutDayModal, shiftX2BoOngMonth, openX2BoOngDayModal, closeX2BoOngDayModal, stageDayModalTrapTab, shiftX2BoluongMonth, openX2BoluongDayModal, closeX2BoluongDayModal, toggleX2HoTroTable, toggleX2KanbanBoard, handleXuong2HoTroSubmit, editXuong2HoTro, deleteXuong2HoTro, resetXuong2HoTroForm, fillXuong2HoTroWorkers, hoTroPickAll, hoTroPickNone, updateXuong2HoTroCalc, onSayTimesChange, onSayIncidentChange, onSayIncidentInput, onStageIncidentChange, onStageIncidentInput, closeX2SayRateModal, handleX2SayRateAddMonth, handleX2SayRateRowReset, handleX2SayRateRowSave, openX2SayRateModal, renderX2SayRateModal, updateXuong2BaoThoLinked, baoThoLotSelectAll, baoThoLotSelectNone, X2_RATE_POPUPS, openX2RatePopup, closeX2RatePopup, updateXuong2BaoTinhLinked, updateXuong2BoOngLinked, updateXuong2ChonNanLinked, updateXuong2CutLinked, updateXuong2BoluongLinked, x2BaoTinhTogglePicker, x2FloatHideAll, x2FloatMaybeClose, x2FloatRepositionAll, x2CloseOpenCard, x2OpenCard, x2OpenCardExportSource, x2OpenCardHistoryDomain, x2PositionDetailOverlay, switchX2SayFrame, setStageWs, toggleStageWs, handleX1CatOngSubmit, handleX1SaySinhSubmit, handleX1BocSubmit, editX1CatOng, editX1SaySinh, editX1Boc, deleteX1CatOng, deleteX1SaySinh, deleteX1Boc, resetX1CatOngForm, resetX1SaySinhForm, resetX1BocForm, x1CatOngSyncLinked, x1SaySinhSyncLinked, x1BocSyncLinked, x1CatOngCalc, x1SaySinhCalc, x1BocCalc, openX1RatePopup, closeX1RatePopup, renderX1RatePopup, handleX1RateSave, handleX1RateReset,
  x1SsOpenOldPanel, x1SsCloseReadyPanel, x1SsOldStep, x1SsOpenBocFor,
  X1_CHAIN_SPECS, x1ChainSpec, handleX1ChainSubmit, editX1Chain, deleteX1Chain, resetX1ChainForm, x1ChainSyncLinked, x1ChainCalc,
  x1KhoToggleDetail, x1KhoOpenExportForm, x1KhoCloseExportForm, x1KhoSaveExport, x1KhoEditExportBatch, x1KhoEditExport, x1KhoDeleteExport, x1KhoDeleteExportBatch, x1KhoUndoExportBatch, x1KhoRestoreLastExportBackup, x1KhoSyncFormFields, x1KhoUpdateExportTotals, x1KhoSetMatrixMaterial, x1KhoAddExportLine, x1KhoRemoveExportLine, x1KhoToggleMatrixLength, x1KhoToggleMatrixWidth, x1KhoOpenDetail, x1KhoCloseDetail,
  x1BoLengthsTogglePicker, x1BoLengthToggle, x1BoLengthAdd, x1BoNavigateStage, downloadX1LtTemplate, openX1LtPaperForm, openX1LtBatchPanel, handleX1LtImportFile, applyX1LtBatchText, x1LocThanhNavigateStage, x1NavigateStage, x1LocThanhModeOf, renderX1LocThanhLengthRows, x1LocThanhReadLengthRows, syncX1LocThanhMode, x1LtOnSrcChange, x1LtAddSource, x1LtRemoveSource, x1LtSetSourceDone, x1LtLengthCatalogToggle, x1LtLengthToggle, x1LtLengthAdd, x1LtToggleWidth, applyX1MatrixExpressionInput,
  loadX1NanPlans, renderX1NanPlanCard, x1NanPlanStartForm, x1NanPlanCloseForm, x1NanPlanSaveForm, x1NanPlanSetYear, x1NanPlanSetViewMode, x1NanPlanSetPeriod, x1NanPlanShiftPeriod, x1NanPlanSetWeekValue, x1NanPlanSetChildWeekValue, x1NanPlanSetWeekPriority, x1NanPlanDelete,
  syncX2ShiftField, syncX2BaoThoThicknessInputs, isCutSelectPos, isBocLuongPos, isBoOngPos, isBaoThoPos, isChonNanPos, isThanHoaPos, isBaoTinhPos, isBulligGcPos, isBulligCtPos, isCatVanPos, isXeThanhPos, isBaoVanPos, isChaThungPos, isBoThanhTopPos, renderX2BulligCard,
  // ── SỔ NHÓM KHỐI LƯỢNG (18/10/2026): xe bốc ~600 kg + phiếu cân + 2 loại đầu vào Cắt Chọn ──
  setX2CutInputKind, onX2BoluongTicketToggle, onX2BoluongTicketKg,
  onX2CutTicketToggle, onX2CutTicketKg,
  toggleX2TicketSheet, closeX2TicketSheet,
  renderX2BoluongCalc, renderX2CutCalc,
  // ── THẺ CẮT VÁN (Cắt ván + Xẻ thanh — tồn theo kỳ 1/2 tuần) ──
  handleXuong2CatVanSubmit, editXuong2CatVan, deleteXuong2CatVan, resetXuong2CatVanForm,
  renderX2CatVanSource, renderX2CatVanStockBar, renderX2CatVanCalc, renderX2CatVanRateBar, handleX2CatVanRateSave,
  setX2CatVanSpan, syncX2CatVanKindRows, syncX2CatVanSpanDom, toggleX2CatVanTable,
  // ── THẺ BÀO VÁN (Bào + Chà thùng — tồn theo kỳ 1/2 tuần) ──
  handleXuong2BaoVanSubmit, editXuong2BaoVan, deleteXuong2BaoVan, resetXuong2BaoVanForm,
  renderX2BaoVanSource, renderX2BaoVanCalc, renderX2BaoVanRateBar, handleX2BaoVanRateSave,
  setX2BaoVanSpan, syncX2BaoVanSpanDom, toggleX2BaoVanTable,
  switchX2XuLyLoiTab, handleX2TopBundleSubmit, resetX2TopBundleForm,
  addX2TopBundleRow, onX2TopBundleStockClick } from './xuong2.js';
import { handleKhoNoteSubmit, resetX2KhoNoteForm, setKhoNoteType, setKhoPeriodMode, khoSetShowUsed, khoToggleLotsPanel, khoOnLotsPanelClick, khoOnLotsQtyInput, khoBulkAddRow, khoBulkOnClick, khoBulkOnPaste, toggleKhoBulkEntry, khoSetLotsQuery, khoSetLotsQtyQuery, khoPickLot, khoSetLotQty, khoOnPendingClick, khoOnLedgerClick, khoOnWipClick, khoApprovePicked, khoPickAllPending, toggleX2KhoTable, toggleX2KhoStockTable, renderX2KhoCalc, khoOnPurposeChange, fillX2KhoSizeSuggestions, syncX2KhoTopSizeFields, khoOnTopPickerClick, renderX2KhoLedger, khoBackfillFromLegacy, openKhoWarnModal, closeKhoWarnModal, khoAckOverAlloc, khoClearOverAck, saveKhoNotes } from './xuong2.js'; // THẺ KHO NAN — phiếu kho + sổ nhập/xuất + chi tiết cảnh báo/chốt lệch
import { setX1SaySinhQcStatus, setX1SsViewMode, x1SsUpdateSulfurHint, x1SsMarkCodeManualEdit, x1SsMarkSulfurManualEdit, x1SsOpenInputModal, x1SsCloseInputModal, x1SsToggleTimeline, renderX1SsHistory } from './xuong2.js';
import { x1LtTicketAdd, x1LtTicketDelete, x1LtTicketSelect, x1LtTicketSelectLength, x1LtTicketToggleLength, x1LtTicketToggleRare, x1LtTicketToggleWidth } from './xuong2.js';
import { x2OngDatAvailable } from './x2-pool.js'; // SỔ NHÓM: tồn ống đạt chờ bổ (nút "Lấy Hết Tồn")
import {
  handleX2PhuPhamSubmit, editX2PhuPham, deleteX2PhuPham, resetX2PhuPhamForm, onX2PhuPhamCalc,
  handleX2StocktakeSubmit, deleteX2Stocktake, renderPpStocktakeBook, handleX2YieldRateSave,
  setPpMonth, toggleX2PhuPhamTable
} from './x2-phu-pham.js'; // THẺ PHỤ PHẨM & BĂM + CÂN ĐỐI + KIỂM KÊ
import { closeKilnMenus, closeKilnQuickTransferModal, handleKilnQuickTransferSubmit, handleKilnThresholdSave, kilnTileDragStart, onKilnBoardClick, onKilnKhoDragLeave, onKilnKhoDragOver, onKilnKhoDrop, onKilnMatrixClick, saveKilnHumidityForm } from './kiln.js'; // Bảng điều khiển lò sấy + Ma trận độ ẩm lò sấy
import { closeSupplierModal, deleteSupplier, handleSupplierSubmit, normalizeSupplierNames, openSupplierModal } from './suppliers.js';
// Bảng TỔNG HỢP CÔNG SUẤT & HIỆU SUẤT (thẻ #capacity-card — đầu tab Tổng Quan)
import { closeCapacityEfficiencyDetail, openCapacityEfficiencyDetail, printCapacityReport, selectCapacityStage, setCapacityMode, setCapacityMonth, setCapacityView, setCapacityWeek, shiftCapacityWeek, toggleCapStale, toggleCapacityCollapse, toggleCapacityStageDays, toggleCapacityWeekOpen, setCapacityWorkshop } from './capacity.js';
// Thẻ TRUY XUẤT ĐẦU VÀO → ĐẦU RA (Vùng Nâng Cao — js/trace.js)
import { closeTraceSizePanel, positionTraceSizePanel, setTraceMode, setTraceProduct, setTraceSizeQuery, shiftTracePeriod, toggleTraceDetail, toggleTraceSizePanel, traceSizePanelOpen, TRACE_SIZE_BTN_ID, TRACE_SIZE_PANEL_ID } from './trace.js';
import { closeQcExportModal, deleteQcExport, handleQcExportSubmit, hideQcCustomName, onQcProductChange, openQcExportModal, qcCloseOpenCard, qcImpAddCustom, qcImpFooterInfo, qcImpLoadPlan, qcImpOnWeeksChange, qcImpRemoveRow, qcImpSetChecked, qcImpSetQty, qcOpenCard, qcPositionDetailOverlay, renderQcImpRows, renderQcSearch, renderQcSummary, renderQcTable, showQcCustomName, updateQcCardGrid, updateQcExportRow } from './qc.js';
import { closeQcFinalRateModal, handleQcFinalRateAddMonth, handleQcFinalSubmit, onQcFinalListClick, onQcFinalRateRowClick, onQcFinalTableClick, openQcFinalRateModal, positionQcFinalPicker, qcFinalMaybeClosePicker, qcFinalOnDateChange, renderQcFinalProductList, resetQcFinalForm, setQcFinalPickerOpen, setQcFinalSearchQ, syncQcFinalKindFields, syncQcFinalWorkshopFields, toggleQcFinalPicker, updateQcFinalPreview } from './qc-final.js'; // THẺ KIỂM SAU SẢN XUẤT (tab QC — js/qc-final.js)
import { onQcPressTableClick, setQcPressFilter, setQcPressSearchQ } from './qc-press.js'; // THẺ NHẬT KÝ THEO DÕI ÉP VÁN (tab QC — js/qc-press.js)
import { closeIncidentReports, handleIncidentSubmit, onIncidentChipClick, onIncidentFiltersChange, onIncidentReportsClick, openIncidentReports, openMechanicalIncidentCenter, resetIncidentForm, showMechanicalIncidentForm, syncIncidentHoursFromTimes } from './x2-incidents.js'; // BÁO CÁO SỰ CỐ (tab Công Đoạn SX)
import { cancelMechWorkPlanEdit, closeMechWorkPlan, handleMechWorkPlanSubmit, onMechWorkPlanListClick, openMechWorkPlan, renderMechWorkPlanList, setMechWorkPlanDateToday, shiftMechWorkPlanDate, showAllMechWorkPlanDates, startMechWorkPlan } from './mech-work.js';
import { openWorkerEvaluationAssignmentDate, openWorkerEvaluationAttendance } from './hr.js';
import { applyAllCheckins, applyOvertimeSyncFromModal, applyOvertimeQuickTime, applyOvertimeReason, overtimeSelectedEmployeeIds, removeOvertimeSelectedEmployee, syncOvertimeDurationUI, markOvertimeTimeManual, updateOvertimeDefaultTimes, updateOvertimeDepartmentButton, selectOvertimeDepartmentEmployees, populateOvertimePositionOptions, closeEmployeeImportModal, closeEmployeeModal, closeCheckinImportModal, closeLeaveModal, closePositionModal, closeRecruitmentModal, closePositionNeedModal, closeOvertimeAmendmentModal, closeOvertimeSyncModal, collectEmployeeSkills, deleteCheckin, deleteCheckinsAll, doCheckinImport, doEmployeeImport, handleCheckinImportFile, handleEmployeeImportFile, handleEmployeeSubmit, handleLeaveEmployeeKeydown, handleLeaveSubmit, handleOvertimeAmendmentSubmit, handleOvertimeSubmit, openOvertimeModal, closeOvertimeModal, openHrCalendarModal, closeHrCalendarModal, hrCalSetMonth, hrCalToggleDay, hrCalToggleWeekday, handleHrCalendarSubmit, syncEmployeeQuitDateRow, renderOvertimeEmployeeSuggestions, pickOvertimeEmployee, handleOvertimeEmployeeKeydown, hideOvertimeEmployeeSuggestions, handlePositionSubmit, handleRecruitmentSubmit, handlePositionNeedSubmit, openPositionNeedModal, deletePositionNeed, renderPositionNeedsTable, syncPositionNeedsFromEmployees, renderHrBoard, hrBoardSetDate, hrBoardShiftDay, hrBoardGoToday, hrBoardSetDept, hrBoardSetShiftMode, hrBoardOpenAssign, closeBoardAssignModal, handleBoardAssignSubmit, hrBoardRemoveAssign, renderBoardAssignSuggestions, pickBoardAssignEmployee, openShiftModal, closeShiftModal, handleShiftSubmit, setShiftTypePreset, hideLeaveEmployeeSuggestions, hrAttGoToday, hrAttSetDate, hrAttSetMonth, hrAttShiftDay, hrOpenCard, hrCloseOpenCard, hrPositionDetailOverlay, openCheckinImportModal, openEmployeeImportModal, openEmployeeModal, openLeaveModal, openPositionModal, openRecruitmentModal, pickLeaveEmployee, syncLeaveDurationUI, renderEmployeeSkillsBox, renderHrAttendanceCard, renderHrAttendanceStats, renderWorkerEvaluation, renderHrEmployeesTable, renderHrRecruitmentTable, renderLeaveEmployeeSuggestions, renderHrView, setAttendanceNote, setAttendanceStatus, syncHrMiniActive, syncSkillsFromAssignments, toggleAttendancePosition, renderHrCheckinTable, ciShiftMonth, ciSaveUi, openCiEndfillModal, closeCiEndfillModal, renderCiEndfillList, applyCiEndfill, ciAckDay, ciUnackDay, hrDockToggle, hrDockOpenGroup, hrDockBack, hrDockClose, ciBulkSubmit, closeCiBulkModal, openCiBulkModal, ciPaySubmit, closeCiPayModal, openCiPayModal, syncCiPayForm, payApproveRow, payRejectRow, renderHrPayCard, openPayLockModal, closePayLockModal, payLockSubmit, openPayPrintModal, closePayPrintModal, doPayPrint, payMarkPaperSigned, renderPayPrintPreview, ciOnDayInput, ciShiftPeriod, ciGoToday, ciSetPeriodMode, ciOnChipClick, ciGotoDay, ciFilterByEmployee, hrDockState } from './hr.js';
import { setWorkerEvaluationGrade, setWorkerEvaluationView } from './hr.js';
import { hnmSelectDept, hnmBack, hnmTogglePos, hnmSetNeed, hnmToggleMode, hnmOpenBoard, hnmOpenAssign, hnmAddPosition, hnmHotPerson, hnmSetDate, hnmShiftDay, hnmToday, hnmSetSearch, hnmSetOnlyShort, hnmSetSkillLinks, hnmDrawLinks } from './hr.js'; // SƠ ĐỒ BONG BÓNG NHÂN SỰ 3 CẤP (21/10/2026)
import { hrBoardCycleShiftMode } from './hr.js';
import { hrRefreshShiftEffectiveNote, hrRefreshShiftPreviews, hrSyncShiftBreakCells } from './hr.js'; // CÀI ĐẶT CA — mốc hiệu lực + giờ nghỉ + xem trước (11/2026)
import { hrDeleteShiftVersion } from './hr.js'; // Xoá bản lịch sử cấu hình ca (lưu nhầm mốc hiệu lực)
import { state } from './state.js';
import { getFxLow, setFxLow, applyThemeForUser, getSlimFrameChoice, setSlimFrameChoice } from './theme.js';
import { captureAutoBackup, closeAutoBackupModal, closeCloudBackupModal, openAutoBackupModal, openCloudBackupModal, renderCloudBackupList } from './autobackup.js';
import { closeSaveLocalModal, disconnectDataFolder, exportToJSON, handleImportJSON, loadDataFromLocalFile, openSaveLocalModal, saveData, saveDataToLocalFile, selectDataFolder } from './storage.js';
import { generateBatchCodeYYMMDD, getISOWeekString, escapeHTML, showToast } from './utils.js';

function rafDebounced(callback) {
  let frameId = 0;
  return (...args) => {
    if (frameId) return;
    frameId = requestAnimationFrame(() => {
      frameId = 0;
      callback(...args);
    });
  };
}

  // ─── UNDO / HOÀN TÁC ──────────────────────────────────────────
  let _lastUndoBatchesSig = null; // chữ ký batches của entry undo gần nhất
  // ═════════════════════════════════════════════════════════════════════════
  // THROTTLE pushUndo: nếu dữ liệu batches chưa đổi so với entryundo cuối,
  // bỏ deep-copy (tránh JSON.stringify toàn bộ danh sách lô mỗi thao tác).
  // Giới hạn thêm tổng kích thướcSerialized của stack để không đánh lỗi bộ nhớ.
  let _undoStackSerializedSize = 0;
  const _UNDO_MAX_STEPS = 30;
  const _UNDO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
  // ═════════════════════════════════════════════════════════════════════════

  function _batchesSig(batches) {
    // Chữ ký NHẸ: số lượng + id đầu/cuối + tổng quantity (không cần deep hash)
    if (!batches || !batches.length) return '0|';
    const first = batches[0];
    const last = batches[batches.length - 1];
    const totalQty = batches.reduce((s, b) => s + (Number(b.quantity) || 0), 0);
    return `${batches.length}|${first && first.id || ''}|${last && last.id || ''}|${totalQty}`;
  }

  function pushUndo(label, options = {}) {
    const sig = _batchesSig(state.batches);
    // Nếu batches chưa đổi so với entry undo gần nhất → không tạo entry mới
    if (sig === _lastUndoBatchesSig) {
      updateUndoButton();
      return;
    }
    const entry = {
      label,
      batches: JSON.parse(JSON.stringify(state.batches)),
      timestamp: Date.now()
    };
    if (options.includeKhoNotes) entry.khoNotes = JSON.parse(JSON.stringify(state.khoNotes || []));
    state.undoStack.push(entry);
    _lastUndoBatchesSig = sig;
    _undoStackSerializedSize += JSON.stringify(entry).length || 0;
    // Giới hạn tối đa 30 bước undo
    while (state.undoStack.length > _UNDO_MAX_STEPS) {
      const removed = state.undoStack.shift();
      _undoStackSerializedSize -= JSON.stringify(removed).length || 0;
    }
    // Giới hạn tổng kích thước serialized ~2 MB
    while (_undoStackSerializedSize > _UNDO_MAX_BYTES && state.undoStack.length > 1) {
      const removed = state.undoStack.shift();
      _undoStackSerializedSize -= JSON.stringify(removed).length || 0;
    }
    updateUndoButton();
  }

  function undoLastAction() {
    if (!requireEditPermission()) return;
    const last = state.undoStack.pop();
    if (!last) {
      showToast('Không có thao tác nào để hoàn tác!', 'info');
      return;
    }
    state.batches = last.batches;
    _lastUndoBatchesSig = _batchesSig(state.batches); // reset chữ ký để pushUndo sau này đúng
    // Hoàn tác có thể khôi phục lại lô đã xóa -> gỡ tombstone của các id đang sống lại,
    // nếu không lần đẩy mây sau sẽ mang theo dấu vết xóa che mất lô vừa được phục hồi
    untrackDeleted('batches', (state.batches || []).map(b => b.id));
    if (Array.isArray(last.khoNotes)) {
      state.khoNotes = last.khoNotes;
      untrackDeleted('khoNotes', state.khoNotes.map(n => n && n.id).filter(Boolean));
      saveKhoNotes();
    }
    saveData();
    renderAll();
    updateUndoButton();
    showToast(`Đã hoàn tác: ${last.label}`, 'success');
  }

  function updateUndoButton() {
    const btn = document.getElementById('btn-undo') || document.getElementById('btn-menu-undo');
    if (btn) {
      btn.disabled = state.undoStack.length === 0;
      btn.title = state.undoStack.length > 0
        ? `Hoàn tác (${state.undoStack[state.undoStack.length - 1].label})`
        : 'Không có thao tác để hoàn tác';
    }
  }

  // ─── EVENT LISTENERS ──────────────────────────────────────────
  function setupEventListeners() {
    // Helper: safe addEventListener
    function safeOn(id, event, handler) {
      const el = document.getElementById(id);
      if (el) el.addEventListener(event, handler);
    }
    function finalizeLocThanhExpressions() {
      const form = document.getElementById('x1-loc-thanh-form');
      const inputs = form && typeof form.querySelectorAll === 'function'
        ? form.querySelectorAll('input[type="text"]')
        : [];
      Array.prototype.forEach.call(inputs || [], input => applyX1MatrixExpressionInput(input));
      ['x1-loc-thanh-ok', 'x1-loc-thanh-loai', 'x1-loc-thanh-in'].forEach(id => {
        const input = document.getElementById(id);
        if (input) applyX1MatrixExpressionInput(input);
      });
      const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
      if (sp) x1ChainCalc(sp);
    }

    // ── CÀI ĐẶT HỆ THỐNG (panel 4 tab) — UỶ NHIỆM SỰ KIỆN ──
    // Các tab/ma trận/cờ được vẽ lại nhiều lần nên KHÔNG gắn trực tiếp lên
    // từng ô; gắn 1 lần trên modal rồi đọc data-* của phần tử được bấm.
    const sysRoot = document.getElementById('modal-users-mgr');
    if (sysRoot) {
      sysRoot.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        const tab = t.closest('[data-sys-tab]');
        if (tab) { sysSetTab(tab.getAttribute('data-sys-tab')); return; }
        const rst = t.closest('[data-sys-perm-reset]');
        if (rst) { onSysPermReset(rst.getAttribute('data-sys-perm-reset')); return; }
        const all = t.closest('[data-sys-flag-all]');
        if (all) { onSysFlagPreset(all.getAttribute('data-sys-flag-all'), true); return; }
        const none = t.closest('[data-sys-flag-none]');
        if (none) { onSysFlagPreset(none.getAttribute('data-sys-flag-none'), false); return; }
      });
      sysRoot.addEventListener('change', (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('[data-sys-perm]')) { onSysPermChange(e); return; }
        if (t.closest('[data-sys-flag]')) { onSysFlagToggle(e); return; }
        if (t.id === 'sys-perm-only-set') renderSysPerms();
      });
      sysRoot.addEventListener('input', (e) => {
        if (e.target && e.target.id === 'sys-perm-search') renderSysPerms();
      });
    }
    safeOn('btn-sys-reset', 'click', onSysReset);
    safeOn('btn-sys-export', 'click', onSysExport);

    // ── SỔ NHÓM: bộ chọn NHIỀU PHIẾU CÂN (ủy nhiệm sự kiện cho danh sách) ──
    // Mỗi dòng có: checkbox chọn phiếu + ô KL lấy từ phiếu (mặc định = còn lại).
    // Dùng 1 listener cho cả 2 form Bốc Luồng / Cắt Chọn (danh sách vẽ lại
    // nhiều lần nên KHÔNG gắn sự kiện trực tiếp lên từng dòng).
    function bindX2TicketPicker(containerId, onToggle, onKg) {
      const box = document.getElementById(containerId);
      if (!box) return;
      const handle = (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        const cb = t.closest('[data-x2-ticket-pick]');
        if (cb) { onToggle(cb.getAttribute('data-x2-ticket-pick'), !!cb.checked); return; }
        const kg = t.closest('[data-x2-ticket-kg]');
        if (kg) onKg(kg.getAttribute('data-x2-ticket-kg'), kg.value);
      };
      box.addEventListener('change', handle);
      box.addEventListener('input', (e) => {
        const t = e.target;
        if (t && t.closest && t.closest('[data-x2-ticket-kg]')) handle(e);
      });
    }

    // Navigation
    document.querySelectorAll('.nav-btn, .mobile-nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-target');
        if (target) switchView(target);
      });
      btn.addEventListener('pointerenter', () => {
        const target = btn.getAttribute('data-target');
        if (target) preloadModulesForView(target);
      });
      btn.addEventListener('focus', () => {
        const target = btn.getAttribute('data-target');
        if (target) preloadModulesForView(target);
      });
    });

    // Mobile Stage Tabs — chọn công đoạn xem trên điện thoại/máy tính bảng
    document.querySelectorAll('.stage-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        setActiveMobileStage(tab.getAttribute('data-stage'));
      });
    });

    // ─── VUỐT NGANG CHUYỂN CÔNG ĐOẠN TRÊN BẢNG KANBAN (điện thoại) ───
    // Vuốt sang trái -> công đoạn kế tiếp (Sấy 1 → Sấy 2 → Kho; cột Bào Tinh ĐÃ XÓA)
    // Vuốt sang phải -> công đoạn trước
    const kanbanBoard = document.querySelector('.kanban-board');
    if (kanbanBoard) {
      const STAGE_ORDER = ['say1', 'say2', 'kho'];
      let touchStartX = 0, touchStartY = 0, isTracking = false;
      kanbanBoard.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) { isTracking = false; return; }
        isTracking = true;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      kanbanBoard.addEventListener('touchend', (e) => {
        if (!isTracking) return;
        isTracking = false;
        const touch = e.changedTouches && e.changedTouches[0];
        if (!touch) return;
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;
        // Chỉ nhận cú vuốt ngang rõ ràng, không nhầm với cuộn dọc
        if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        const curIdx = STAGE_ORDER.indexOf(state.activeMobileStage);
        if (curIdx === -1) return; // đang ở chế độ "Tất cả" (xem dọc) -> không vuốt
        const nextIdx = curIdx + (dx < 0 ? 1 : -1);
        if (nextIdx < 0 || nextIdx >= STAGE_ORDER.length) return;
        closeColumnFilters();
        setActiveMobileStage(STAGE_ORDER[nextIdx], dx < 0 ? 1 : -1);
      }, { passive: true });
    }

    // Dropdown Menu
    const moreBtn = document.getElementById('btn-more-menu');
    const dropdown = document.getElementById('header-dropdown');
    if (moreBtn && dropdown) {
      moreBtn.addEventListener('click', (e) => { e.stopPropagation(); dropdown.classList.toggle('show'); });
      document.addEventListener('click', () => dropdown.classList.remove('show'));
      // Giữ menu mở khi bấm vùng trống / nhãn nhóm / tay nắm (menu cuộn được
      // trên điện thoại) — chỉ mục chức năng (.dropdown-item) mới đóng menu.
      dropdown.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown-item')) e.stopPropagation();
      });
    }

    // Đóng dropdown lọc cột khi bấm vào vị trí trống bất kỳ bên ngoài dropdown
    // (ô tìm kiếm gợi ý cạnh nút Lọc Cột cũng được tính là vùng của bộ lọc)
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.column-filter-dropdown') && !e.target.closest('.column-filter-btn') && !e.target.closest('.column-search-wrap')) {
        closeColumnFilters();
      }
    });

    // ── ĐĂNG NHẬP (P3: KHÔNG tự đăng ký) + QUÊN MẬT KHẨU ──
    safeOn('btn-open-login', 'click', () => {
      toggleAuthPanel('login');
      // Dòng trợ giúp: hiện email Quản trị lấy từ firebase-config.js
      const ownerEl = document.getElementById('login-owner-email');
      const cfg = (typeof window !== 'undefined' && window.FIREBASE_CONFIG) || {};
      if (ownerEl) ownerEl.textContent = cfg.ownerEmail ? cfg.ownerEmail : 'Quản trị viên';
      document.getElementById('modal-login')?.classList.add('show');
      initLucide();
    });
    safeOn('btn-forgot-password', 'click', () => toggleAuthPanel('reset'));
    safeOn('btn-back-login', 'click', () => toggleAuthPanel('login'));
    safeOn('btn-close-login', 'click', () => {
      // BẮT BUỘC ĐĂNG NHẬP (11/2026): cổng khóa — chưa đăng nhập thì KHÔNG đóng
      if (state.loginGate) { showToast('Cần đăng nhập để sử dụng ứng dụng.', 'info'); return; }
      authReset();
      document.getElementById('modal-login')?.classList.remove('show');
    });
    safeOn('reset-form', 'submit', handleResetSubmit);
    // Hiện / ẩn mật khẩu (giữ nguyên giá trị ô nhập)
    safeOn('btn-toggle-pass', 'click', () => {
      const inp = document.getElementById('login-password');
      const btn = document.getElementById('btn-toggle-pass');
      if (!inp) return;
      const toText = inp.type === 'password';
      inp.type = toText ? 'text' : 'password';
      if (btn) {
        btn.innerHTML = '<i data-lucide="' + (toText ? 'eye-off' : 'eye') + '"></i>';
        btn.setAttribute('aria-label', toText ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
      }
      initLucide();
      try { inp.focus(); } catch (err) { /* bỏ qua */ }
    });
    safeOn('login-form', 'submit', (e) => {
      e.preventDefault();
      if (isAuthBusy()) return; // ĐANG xác thực → bỏ qua lượt bấm thêm (chống bấm nhiều lần)
      const userVal = (document.getElementById('login-username').value || '').trim();
      // KHÔNG trim mật khẩu: mật khẩu lưu nguyên chuỗi (tránh lỗi không đăng nhập được)
      const passVal = document.getElementById('login-password').value || '';
      if (!userVal) { showToast('Vui lòng nhập email / tên đăng nhập!', 'error'); return; }
      if (!passVal) { showToast('Vui lòng nhập mật khẩu!', 'error'); return; }

      // Email luôn đi Firebase Auth, không phụ thuộc trạng thái badge online/fbEnabled.
      // Chỉ tên đăng nhập không chứa '@' mới được kiểm tra danh sách users cục bộ.
      if (userVal.includes('@')) {
        const firebaseReady = !!window.__BAMBOO_FIREBASE_READY__;
        let authInstance = null;
        try {
          if (firebaseReady && window.firebase && typeof window.firebase.auth === 'function') {
            authInstance = window.firebase.auth();
          }
        } catch (err) {
          console.warn('[FB] Firebase Auth chưa sẵn sàng', err);
        }
        if (!firebaseReady || !authInstance || typeof authInstance.signInWithEmailAndPassword !== 'function') {
          showToast('Firebase Auth chưa nạp được. Kiểm tra vendor/firebase-*.js hoặc tải lại bản triển khai mới.', 'error');
          return;
        }
        setAuthBusy('login', true, 'Đang đăng nhập…');
        authInstance.signInWithEmailAndPassword(userVal, passVal)
          .then(() => { authMarkStep('Đang xác minh quyền & tải dữ liệu…'); })
          .catch((err) => {
            setAuthBusy('login', false); // nhả khoá NGAY để thử lại được
            console.warn('[FB] Lỗi đăng nhập', err);
            showToast(authErrorText(err && err.code, (err && err.message) || 'Đăng nhập thất bại'), 'error');
          });
        return;
      }

      // Chỉ tên đăng nhập cục bộ (không chứa '@') mới rơi vào users.
      const user = state.users.find(u => u.username.toLowerCase() === userVal.toLowerCase() && u.password === passVal);
      if (user) {
        state.currentUser = user;
        saveSession();
        applyRoleToUI(user.role); // phân quyền đã dồn về js/permissions.js
        applyThemeForUser(user.username); // áp giao diện người này đã chọn (nếu có)
        checkAuthAndRender();
        photoSyncKick(); // vừa có quyền → đẩy nốt ảnh đang chờ ở kênh ảnh
        showToast(`Xin chào ${user.fullname || user.username}!`, 'success');
      } else {
        showToast('Tên đăng nhập hoặc mật khẩu không chính xác!', 'error');
      }
    });

    // Modal Sửa Người Dùng → gửi email đặt lại mật khẩu (chỉ tài khoản Online)
    safeOn('btn-user-edit-send-reset', 'click', () => {
      const target = (document.getElementById('user-edit-target')?.value || '');
      const [kind, ...rest] = target.split(':');
      const key = rest.join(':');
      if (kind !== 'email' || !key) { showToast('Chỉ gửi được cho tài khoản Online.', 'info'); return; }
      sendPasswordResetToUser(key);
    });

    safeOn('btn-logout', 'click', () => {
      authReset(); // dọn trạng thái chờ nếu còn kẹt
      if (applyViewerPreviewSession()) {
        checkAuthAndRender();
        showToast('Chế độ xem thử không thể đăng xuất', 'info');
        return;
      }
      // Nếu online: đăng xuất khỏi Firebase (authState sẽ trả về null -> về màn hình đăng nhập)
      if (isFirebaseOnline()) {
        window.firebase.auth().signOut().catch(() => {});
      } else {
        state.currentUser = null;
        saveSession();
        applyRoleToUI(null);
        checkAuthAndRender();
      }
      showToast('Đã đăng xuất khỏi hệ thống', 'info');
    });

    // ── Đăng ký tài khoản (online) ──
    // Add Batch
    safeOn('btn-add-batch', 'click', () => openAddLotModal());
    // ── CHUYỂN KHO (Than Hóa + Sấy): Sấy 1 / Sấy 2 → Kho hoặc thêm mới vào Kho ──
    safeOn('btn-transfer-kho', 'click', () => openTransferKhoModal());
    // ── XÓA NHIỀU LÔ (CHỈ Admin): bật chế độ tích chọn trên thẻ + thanh nổi đếm ──
    safeOn('btn-multi-delete', 'click', () => {
      toggleKanbanPickMode();
      // Đang bật chế độ chọn → đảm bảo người dùng THẤY thẻ lô để tích: chuyển về
      // khung "Bảng Dữ Liệu" + mở lại bảng Kanban nếu đang thu gọn.
      if (state.kanbanPickMode) {
        const hoaCard = document.getElementById('x2-than-hoa-card');
        if (hoaCard && hoaCard.classList && hoaCard.classList.contains('kanban-board-collapsed')) toggleX2KanbanBoard();
        switchX2SayFrame('data');
      }
    });
    safeOn('kb-pick-del',    'click', () => deletePickedBatches());
    safeOn('kb-pick-all',    'click', () => kanbanSelectAll());
    safeOn('kb-pick-cancel', 'click', () => exitKanbanPickMode());
    // Nút thực thi XÓA NHIỀU ngay trên thanh công cụ (thanh nổi đáy màn hình vẫn giữ)
    safeOn('kb-pick-inline-del', 'click', () => deletePickedBatches());
    safeOn('kb-pick-inline-cancel', 'click', () => exitKanbanPickMode());
    safeOn('x2-kho-pick-toggle', 'click', () => toggleKhoStockPickMode());
    safeOn('x2-kho-bulk-select-all', 'click', () => selectAllKhoStockLots());
    safeOn('x2-kho-bulk-delete', 'click', () => deletePickedKhoStockLots());
    safeOn('x2-kho-bulk-cancel', 'click', () => exitKhoStockPickMode());
    safeOn('x2-kho-stock-rows', 'change', e => {
      const box = e.target && e.target.closest ? e.target.closest('[data-x2-kho-pick-id]') : null;
      if (!box) return;
      onKhoStockPickChange(box.getAttribute('data-x2-kho-pick-id'), !!box.checked);
    });
    // Ô tích chọn trên thẻ lô là NỘI DUNG ĐỘNG (vẽ lại mỗi lần render) → uỷ nhiệm
    // sự kiện change qua document, bắt mọi ô .kb-pick-box ở mọi thời điểm
    document.addEventListener('change', (e) => {
      const box = e.target && e.target.closest ? e.target.closest('.kb-pick-box') : null;
      if (!box) return;
      onKanbanPickChange(box.getAttribute('data-pick-id'), !!box.checked);
    });
    safeOn('btn-close-transfer-kho', 'click', closeTransferKhoModal);
    safeOn('btn-cancel-transfer-kho', 'click', closeTransferKhoModal);
    safeOn('transfer-kho-form', 'submit', handleTransferKhoSubmit);
    safeOn('ck-stage', 'change', syncTransferKhoUI);
    // ── FORM CHUYỂN KHO (14/10/2026): 4 KHỐI TRỰC QUAN — BẤM CHỌN NGAY, KHÔNG DROPDOWN ──
    // Khối ①: 3 nút chọn công đoạn (Sấy 1 / Sấy 2 / Nhập thủ công)
    safeOn('ck-stage-seg', 'click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-ck-stage-btn]') : null;
      if (b) ckOnStageSegPick(b.getAttribute('data-ck-stage-btn'));
    });
    // Khối ②: chip vị trí (bấm = chọn ngay → hiện danh sách thẻ nan 2 cột check)
    safeOn('ck-loc-chips', 'click', (e) => {
      const chip = e.target && e.target.closest ? e.target.closest('[data-ck-loc]') : null;
      if (chip) ckOnLocChipClick(chip.getAttribute('data-ck-loc'));
    });
    safeOn('ck-lot-panel', 'click', ckOnLotPanelClick);
    // Thu gọn / hiện lại danh sách thẻ nan (sau khi tick xong ở khối ② — form gọn hơn)
    safeOn('ck-lot-toggle', 'click', () => ckToggleLotList());
    ['ck-new-length', 'ck-new-width', 'ck-new-thickness', 'ck-new-qty'].forEach(id => {
      safeOn(id, 'input', updateCkNewVolume);
    });
    // ── THÊM LÔ SẤY MỚI: nguồn Sấy 1 = thẻ nan Chọn Nan Thô · Sấy 2 = lô ở Kho ──
    safeOn('btn-close-add-lot', 'click', closeAddLotModal);
    safeOn('btn-cancel-add-lot', 'click', closeAddLotModal);
    safeOn('add-lot-form', 'submit', handleAddLotSubmit);
    safeOn('al-stage', 'change', () => { alSetShowDryAll(false); syncAddLotUI(); }); // đổi công đoạn → về lọc an toàn
    safeOn('al-show-dry-all', 'change', (e) => alSetShowDryAll(!!(e && e.target && e.target.checked)));
    safeOn('al-bulk-toggle', 'click', toggleAlBulkEntryMode);
    safeOn('al-bulk-add-row', 'click', alBulkAddRow);
    safeOn('al-bulk-rows', 'click', alBulkOnClick);
    safeOn('al-bulk-rows', 'input', alBulkOnInput);
    // ── THAN HÓA LẠI (15/10/2026): ô tích + ô nhập số lượng + ô LẦN THAN HÓA ──
    safeOn('al-rework', 'change', (e) => alSetRework(!!(e && e.target && e.target.checked)));
    safeOn('al-rework-qty', 'input', () => alOnReworkQtyInput());
    safeOn('al-date', 'change', () => { renderAlChargeOptions(); renderAlGrid(); });
    // Nguồn: nút "Chọn Lô Nan" mở danh sách THẺ (chọn được NHIỀU nguồn cùng lúc)
    safeOn('al-source-btn', 'click', alToggleSourcePanel);
    safeOn('al-source-list', 'click', alOnSourceListClick);
    safeOn('al-source-info', 'input', alOnCardQtyInput);   // ô nhập SỐ LƯỢNG của từng thẻ nan (Sấy 1)
    safeOn('al-source-search', 'input', (e) => alSetSourceQuery(e.target.value));
    // Ô TÌM THEO SỐ LƯỢNG (tách riêng): CHỈ khớp số lượng — lọc KẾT HỢP với ô tìm nhanh
    safeOn('al-source-qty-search', 'input', (e) => alSetSourceQtyQuery(e.target.value));
    // Đổi Dùng Cho → vẽ lại danh sách (thẻ nan Chọn Nan Thô hiện "theo form (….)")
    safeOn('al-use-for', 'change', () => alSetSourceQuery((document.getElementById('al-source-search') || {}).value || ''));
    safeOn('al-pick-all', 'click', alPickAll);
    // ── CÁCH NHẬP NGUỒN (17/10/2026): công tắc THẺ ⇄ BẢNG NHẬP NHANH THEO PHIẾU ──
    // Bảng gộp NHÓM theo Cỡ + Phân loại; SL lấy nhập 1 lần/nhóm → tự chia thẻ
    // CŨ NHẤT trước (xem ▸ chi tiết chia); ô trống = KHÔNG lấy.
    safeOn('al-entry-mode', 'click', alOnEntryModeClick);
    safeOn('al-grid-body', 'input', alOnGridQtyInput);
    safeOn('al-grid-body', 'click', alOnGridClick);
    safeOn('al-grid-body', 'keydown', alOnGridKeydown);
    safeOn('al-grid-dates', 'click', alOnGridDateClick);
    safeOn('al-grid-search', 'input', (e) => alSetGridSearch(e.target.value));
    safeOn('al-grid-search', 'keydown', alOnGridKeydown);   // Enter ở ô tìm KHÔNG submit form
    safeOn('al-grid-sort', 'change', (e) => alSetGridSort(e.target.value));
    safeOn('al-grid-help-btn', 'click', alGridToggleHelp);
    safeOn('al-grid-help-close', 'click', alGridCloseHelp);
    // DROPDOWN NỔI danh sách nguồn: neo lại khi CUỘN bất kỳ vùng nào / đổi cỡ màn hình
    window.addEventListener('scroll', rafDebounced(() => alPositionSourcePanel()), true);
    window.addEventListener('resize', () => alPositionSourcePanel());
    // Vị trí: nút chọn → chips LS1..LS15 + nút "Thêm" (khai báo vị trí mới)
    safeOn('al-location-btn', 'click', alToggleLocationPanel);
    safeOn('al-location-chips', 'click', alOnLocationChipClick);
    safeOn('al-location-add', 'click', alShowNewLocationRow);
    safeOn('al-location-new-save', 'click', handleAlAddLocation);
    // BOTTOM-SHEET form Thêm Lô Sấy Mới: bấm dòng tóm tắt ②/③ = mở tấm trượt;
    // bấm "Xong"/nền mờ = đóng (uỷ nhiệm 1 listener trên form — mọi phần tử đều khớp).
    safeOn('add-lot-form', 'click', alOnSheetClick);
    // Enter trong ô nhập vị trí mới = LƯU vị trí (không submit cả form)
    safeOn('al-location-new', 'keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); handleAlAddLocation(); }
    });
    // Chuyển Kho: đổi VỊ TRÍ đang chọn → cập nhật ô tóm tắt vị trí
    safeOn('ck-lot', 'change', updateCkPosInfo);
    // ĐIỆN THOẠI: chạm ra ngoài danh sách mở rộng (nguồn / vị trí) → tự đóng
    // (thao tác 1 tay; chạm vào nút hoặc trong danh sách thì KHÔNG đóng)
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      // Bấm chọn thẻ nguồn / xóa chip làm danh sách VẼ LẠI → phần tử vừa chạm đã
      // rời DOM (closest không còn thấy khung chứa) ⇒ bỏ qua để danh sách ở lại
      if (typeof document.contains === 'function' && !document.contains(t)) return;
      if (!t.closest('#al-source-panel') && !t.closest('#al-source-btn')) {
        const p = document.getElementById('al-source-panel');
        if (p) p.hidden = true;
      }
      if (!t.closest('#al-location-panel') && !t.closest('#al-location-btn')) {
        const p = document.getElementById('al-location-panel');
        // Panel inline (thêm class .al-loc-inline) — không đóng khi click ngoài
        if (p && !p.classList.contains('al-loc-inline')) p.hidden = true;
      }
      // Dropdown NỔI của Xưởng 2 (Bào Tinh 3 danh sách · Bullig danh sách lô):
      // chạm ra ngoài → ĐÓNG + trả node về lại chỗ cũ trong form
      x2FloatMaybeClose(e);
    });

    // Undo / Hoàn tác khi nhập sai
    safeOn('btn-undo', 'click', undoLastAction);
    safeOn('btn-menu-undo', 'click', undoLastAction);
    // Phím tắt Ctrl+Z để hoàn tác
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' &&
          !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        undoLastAction();
      }
    });

    // Batch Form
    safeOn('form-date', 'change', (e) => {
      const dateVal = e.target.value;
      if (dateVal) {
        const weekEl = document.getElementById('form-week');
        if (weekEl) weekEl.value = getISOWeekString(dateVal);
        const batchIdEl = document.getElementById('form-batch-id');
        if (batchIdEl && !batchIdEl.value) {
          const codeEl = document.getElementById('form-code');
          if (codeEl) codeEl.value = generateBatchCodeYYMMDD(dateVal);
        }
      }
    });

    safeOn('btn-regen-code', 'click', () => {
      const dateVal = document.getElementById('form-date')?.value;
      const codeEl = document.getElementById('form-code');
      if (codeEl) codeEl.value = generateBatchCodeYYMMDD(dateVal);
      showToast('Đã tạo mã YYMMDD mới!', 'info');
    });

    safeOn('btn-close-form',  'click', closeBatchFormModal);
    safeOn('btn-cancel-form', 'click', closeBatchFormModal);
    safeOn('batch-form',      'submit', handleBatchFormSubmit);

    // ── Ngày vào công đoạn thực tế: hiện theo công đoạn được chọn (Sấy 2 / Kho / Bào Tinh) ──
    safeOn('form-stage',            'change', () => {
      const stage = document.getElementById('form-stage')?.value;
      // Form thêm/sửa thẻ: mỗi công đoạn có ô ngày thực tế riêng của nó
      const map = { say2: 'form-say2-date-group', kho: 'form-kho-date-group', bao_tinh: 'form-baotinh-date-group' };
      ['form-say2-date-group', 'form-kho-date-group', 'form-baotinh-date-group'].forEach(id => {
        const g = document.getElementById(id);
        if (!g) return;
        g.style.display = (map[stage] === id) ? '' : 'none';
        if (map[stage] === id) {
          // Điền sẵn hôm nay nếu ô còn trống (ngày thực tế khác thì sửa lại)
          const inp = document.getElementById(id.replace('-group', ''));
          if (inp && !inp.value) inp.value = new Date().toISOString().split('T')[0];
        }
      });
    });
    // User Manager
    safeOn('btn-open-users-mgr', 'click', openUsersMgrModal);
    safeOn('btn-close-users',    'click', closeUsersMgrModal);
    safeOn('btn-cancel-users',   'click', closeUsersMgrModal);
    safeOn('add-user-form',      'submit', handleAddUserSubmit);
    // Sửa người dùng (Admin)
    safeOn('btn-close-user-edit', 'click', closeUserEditModal);
    safeOn('btn-cancel-user-edit', 'click', closeUserEditModal);
    safeOn('user-edit-form',      'submit', handleUserEditSubmit);

    // Đồng bộ đám mây (Firebase) — thao tác THỦ CÔNG qua 2 nút trong menu ⋮, KHÔNG tự hỏi/nhắc nhở
    safeOn('btn-upload-cloud',      'click', uploadLocalDataToCloud);
    safeOn('btn-pull-cloud',        'click', pullCloudToLocal);
    // ĐỒNG BỘ NGAY + SỔ XUNG ĐỘT (17/10/2026 — js/cloud.js)
    safeOn('btn-sync-now', 'click', async () => {
      const ok = await syncNow({ force: true });
      showToast(ok ? 'Đã kiểm tra dữ liệu mới trên mây — máy đang dùng bản mới nhất.'
        : 'Chưa kiểm tra được mây (cần mạng). Dữ liệu máy vẫn được giữ nguyên.', ok ? 'success' : 'info');
    });
    safeOn('btn-sync-conflicts',     'click', openSyncConflicts);
    // ─── VIỆC CHƯA LÊN MÂY + TẢI LẠI BẢN MỚI (18/10/2026 — quy tắc 73) ───
    safeOn('btn-pending-list', 'click', () => openPendingList());
    safeOn('btn-close-pending-list', 'click', () => closePendingList());
    safeOn('btn-pending-ok', 'click', () => closePendingList());
    safeOn('btn-pending-sync', 'click', async () => {
      await syncNow({ force: true });
      const pushed = await flushPendingCloudPush();
      const ok = pushed && pendingRecordCount() === 0;
      try { renderPendingList(); } catch (e) { /* bỏ qua */ }
      showToast(ok ? 'Đã kiểm tra/đẩy xong — danh sách vừa cập nhật.' : 'Chưa kết nối được mây — việc vẫn nằm trên máy này.', ok ? 'success' : 'info');
    });
    safeOn('sync-pending-banner-btn', 'click', async () => {
      await syncNow({ force: true });
      const pushed = await flushPendingCloudPush();
      const ok = pushed && pendingRecordCount() === 0;
      showToast(ok ? 'Đã thử lại và đẩy xong dữ liệu đang chờ.' : 'Vẫn còn việc chưa lên mây — dữ liệu vẫn được giữ trên máy này.', ok ? 'success' : 'info');
    });
    // ─── BỘ NHỚ MÁY (17/11/2026 — js/storage-audit.js) ───────────────
    safeOn('btn-storage-audit', 'click', () => openStorageAudit());
    safeOn('btn-close-storage-audit', 'click', () => closeStorageAudit());
    safeOn('btn-sa-ok', 'click', () => closeStorageAudit());
    safeOn('btn-sa-refresh', 'click', () => renderStorageAudit());
    // #sa-actions và #btn-sa-persistent là phần tử ĐỘNG (renderStorageAudit tạo lại mỗi lần mở)
    // → không gắn listener trực tiếp; dùng event delegation trên overlay tĩnh.
    const saOverlay = document.getElementById('modal-storage-audit');
    if (saOverlay) {
      saOverlay.addEventListener('click', (e) => {
        const actBtn = e.target && e.target.closest ? e.target.closest('[data-sa-act]') : null;
        if (actBtn) {
          runStorageAuditAction(actBtn.getAttribute('data-sa-act'));
          try { renderStorageAudit(); } catch (err) { /* bỏ qua */ }
          return;
        }
        if (e.target && e.target.closest && e.target.closest('#btn-sa-persistent')) {
          requestPersistentStorageFromAudit();
        }
      });
      saOverlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeStorageAudit(); });
    }

    safeOn('btn-hard-reload', 'click', async () => {
      if (!confirm('Xoá cache ứng dụng rồi tải lại bản MỚI NHẤT?\n(Dữ liệu trên máy KHÔNG bị xoá — chỉ xoá mã nguồn cũ đã cache)')) return;
      showToast('Đang xoá cache và tải lại bản mới…', 'info');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch (e) { /* bỏ qua */ }
      try { sessionStorage.removeItem('bamboo_sw_reloaded'); } catch (e) { /* bỏ qua */ }
      try { location.reload(); } catch (e) { /* bỏ qua */ }
    });
    // Esc đóng panel "Việc chưa lên mây" TRƯỚC các modal khác
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const el = document.getElementById('modal-pending-list');
      if (el && el.classList.contains('show')) {
        e.stopPropagation();
        closePendingList();
      }
    }, true);
    safeOn('btn-close-sync-conflicts', 'click', closeSyncConflicts);
    safeOn('btn-sync-conflict-ok',   'click', closeSyncConflicts);
    safeOn('btn-sync-conflicts-clear', 'click', () => {
      clearAllSyncConflicts();
      renderSyncConflicts();
      showToast('Đã xóa sổ xung đột trên máy này (dữ liệu không thay đổi).', 'info');
    });
    // Chọn cách xử lý từng xung đột: giữ bản máy · lấy bản mây · đã kiểm tra
    const syncConflictBody = document.getElementById('sync-conflict-body');
    if (syncConflictBody && !syncConflictBody.dataset.wired) {
      syncConflictBody.dataset.wired = '1';
      syncConflictBody.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-sync-conflict]') : null;
        if (!btn) return;
        // "Lấy bản mây" cần đọc lại đúng miền từ mây (bất đồng bộ) → khoá nút
        // trong lúc chờ để khỏi bấm lặp, và bắt lỗi mạng cho người dùng biết.
        const id = btn.getAttribute('data-sync-id');
        const choice = btn.getAttribute('data-sync-conflict');
        if (btn.dataset.busy === '1') return;
        btn.dataset.busy = '1';
        const oldLabel = btn.textContent;
        btn.textContent = 'Đang xử lý…';
        Promise.resolve(applySyncConflictChoice(id, choice))
          .catch((err) => {
            console.warn('[Đồng bộ] Lỗi xử lý xung đột', err);
            showToast('Không xử lý được xung đột này: ' + ((err && err.message) || err), 'error');
          })
          .finally(() => { btn.dataset.busy = ''; btn.textContent = oldLabel; });
      });
    }
    // Đóng sổ xung đột: bấm nền mờ hoặc Esc (không ảnh hưởng modal khác)
    const syncConflictModal = document.getElementById('modal-sync-conflicts');
    if (syncConflictModal && !syncConflictModal.dataset.wired) {
      syncConflictModal.dataset.wired = '1';
      syncConflictModal.addEventListener('click', (e) => { if (e.target === syncConflictModal) closeSyncConflicts(); });
      syncConflictModal.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSyncConflicts(); });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (syncConflictModal.classList.contains('show')) closeSyncConflicts();
      });
    }
    // KÊNH ẢNH THUMB — đẩy thủ công ngay các ảnh đang chờ (js/photo-sync.js)
    safeOn('btn-sync-photos',       'click', photoSyncNow);

    // Auto backup — phục hồi bản cất trên máy / trên mây (js/autobackup.js, chỉ Admin)
    safeOn('btn-open-autobackup',     'click', openAutoBackupModal);
    safeOn('btn-close-autobackup',    'click', closeAutoBackupModal);
    safeOn('btn-cancel-autobackup',   'click', closeAutoBackupModal);
    safeOn('btn-open-cloud-backup',   'click', openCloudBackupModal);
    safeOn('btn-close-cloud-backup',  'click', closeCloudBackupModal);
    safeOn('btn-cancel-cloud-backup', 'click', closeCloudBackupModal);
    safeOn('btn-reload-cloudbackups', 'click', renderCloudBackupList);

    // ── TRUNG TÂM XUẤT EXCEL (1 modal dùng chung cho MỌI tab/báo cáo) ──
    // Nút ở từng tab chỉ mở center với ĐÚNG báo cáo của tab/thẻ đó.
    safeOn('btn-open-export-modal',      'click', () => openReportCenter(x2OpenCardExportSource()));
    safeOn('btn-report-export',          'click', handleReportSubmit);
    safeOn('btn-report-preview',         'click', openReportPreview);
    safeOn('btn-report-multi',           'click', exportReportGroup);
    safeOn('btn-report-cancel',          'click', closeReportCenter);
    safeOn('btn-close-report-center',    'click', closeReportCenter);
    safeOn('report-center-tabs',         'click', onReportCenterClick);
    safeOn('report-center-list',         'click', onReportCenterClick);
    safeOn('report-center-filters',      'click', onReportCenterClick);
    safeOn('report-center-filters',      'change', onReportFilterChange);
    safeOn('leadership-period-mode', 'change', e => setLeadershipPeriodMode(e.target.value));
    safeOn('leadership-period-key', 'change', e => setLeadershipPeriodKey(e.target.value));
    safeOn('btn-leadership-period-prev', 'click', () => shiftLeadershipPeriod(-1));
    safeOn('btn-leadership-period-next', 'click', () => shiftLeadershipPeriod(1));
    safeOn('btn-leadership-print', 'click', printLeadershipReport);
    safeOn('btn-leadership-export', 'click', openLeadershipReportPreview);
    safeOn('leadership-content', 'click', e => {
      const link = e.target && e.target.closest && e.target.closest('[data-leadership-target]');
      if (link) switchView(link.getAttribute('data-leadership-target'));
    });
    // Esc / bấm nền mờ → đóng Trung Tâm Xuất (modal cấp trang)
    const rcOverlay = document.getElementById('modal-report-center');
    if (rcOverlay) {
      rcOverlay.addEventListener('click', (e) => { if (e.target === rcOverlay) closeReportCenter(); });
    }
    // Esc toàn cục: modal Xem Trước đang mở thì đóng nó. Lưu ý openExportPreview
    // đã ẩn modal nguồn (modalHide) khi mở Xem Trước — không có 2 lớp chồng nhau
    // để đóng lần lượt; đóng Xem Trước chỉ quay về trang, không mở lại modal nguồn.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const preview = document.getElementById('modal-export-preview');
      if (preview && preview.classList.contains('show')) {
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        closeExportPreviewModal();
        return;
      }
      if (rcOverlay && rcOverlay.classList.contains('show')) closeReportCenter();
    });

    // ── BẢNG ĐỊNH MỨC TỔNG HỢP (nút cạnh "Lịch Sử" — tất cả công đoạn 1 xưởng) ──
    // Mở cho MỌI người (người xem chỉ đọc số + "Duyệt bởi ..."); nút Lưu chỉ hiện
    // với admin, nút Duyệt chỉ hiện với Admin/Ban Quản Lý (js/rate-center.js).
    safeOn('btn-rate-center',      'click', () => openRateCenter());
    safeOn('btn-close-rate-center','click', closeRateCenter);
    safeOn('btn-rc-close',         'click', closeRateCenter);
    safeOn('rc-body',              'click', onRateCenterClick);
    const rateCenterOverlay = document.getElementById('modal-rate-center');
    if (rateCenterOverlay) {
      rateCenterOverlay.addEventListener('click', (e) => { if (e.target === rateCenterOverlay) closeRateCenter(); });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const ov = document.getElementById('modal-rate-center');
      if (ov && ov.classList.contains('show')) closeRateCenter();
    });

    // Xuất Excel riêng từng tab: Kế Hoạch / Ép Ván / Nguyên Liệu
    safeOn('btn-open-export-planning',   'click', () => openReportCenter('plan-items'));
    safeOn('btn-close-export-planning',  'click', closePlanningExportModal);
    safeOn('btn-cancel-export-planning', 'click', closePlanningExportModal);
    safeOn('planning-export-form',       'submit', handlePlanningExportSubmit);
    // ── 2 NÚT DÙNG CHUNG trong pop-up thẻ Xưởng 2 (Lịch Sử + Xuất Dữ Liệu) ──
    safeOn('btn-history-x2',             'click', () => openHistoryModal('kanban', x2OpenCardHistoryDomain()));
    safeOn('btn-export-x2',              'click', () => openReportCenter(x2OpenCardExportSource())); // xuất theo THẺ đang mở
    safeOn('x2-export-form',             'submit', handleX2ExportSubmit);
    safeOn('btn-preview-x2',             'click', openX2ExportPreview);
    safeOn('export-x2-source',           'change', syncX2VariantAvailability);
    safeOn('btn-close-export-x2',        'click', closeX2ExportModal);
    safeOn('btn-cancel-export-x2',       'click', closeX2ExportModal);
    safeOn('btn-close-export-press',     'click', closePressExportModal);
    safeOn('btn-cancel-export-press',    'click', closePressExportModal);
    safeOn('press-export-form',          'submit', handlePressExportSubmit);
    safeOn('btn-open-export-materials',   'click', () => openReportCenter('mat-records'));
    safeOn('btn-close-export-materials',  'click', closeMaterialsExportModal);
    safeOn('btn-cancel-export-materials', 'click', closeMaterialsExportModal);
    safeOn('materials-export-form',       'submit', handleMaterialsExportSubmit);
    // Xuất Excel tab QC — Bảng Xuất Hàng
    safeOn('btn-open-export-qc',   'click', () => openReportCenter('qc-export'));
    safeOn('btn-close-export-qc',  'click', closeQcXlsxExportModal);
    safeOn('btn-cancel-export-qc', 'click', closeQcXlsxExportModal);
    safeOn('qc-xlsx-export-form',  'submit', handleQcXlsxExportSubmit);
    safeOn('btn-preview-qc',       'click', openQcXlsxExportPreview);
    // Xuất Excel tab Nhân Sự — chọn theo thẻ nhanh (mini card)
    safeOn('btn-open-export-hr',   'click', () => openReportCenter('hr-emp'));
    safeOn('btn-close-export-hr',  'click', closeHrXlsxExportModal);
    safeOn('btn-cancel-export-hr', 'click', closeHrXlsxExportModal);
    safeOn('hr-xlsx-export-form',  'submit', handleHrXlsxExportSubmit);
    safeOn('btn-preview-hr',       'click', openHrXlsxExportPreview);
    safeOn('export-hr-card',       'change', syncHrXlsxCardUI);

    // ── Lịch làm việc theo tháng (ngày nghỉ/lễ — modal Lịch Tháng) ──
    safeOn('btn-hr-calendar',          'click', openHrCalendarModal);
    safeOn('btn-close-hr-calendar',    'click', closeHrCalendarModal);
    safeOn('btn-cancel-hr-calendar',   'click', closeHrCalendarModal);
    safeOn('hr-calendar-form',         'submit', handleHrCalendarSubmit);
    safeOn('hr-calendar-month',        'change', (e) => hrCalSetMonth(e.target.value));
    // Lưới lịch + nút thứ render động → event delegation (click bật/tắt)
    const hrCalBox = document.getElementById('hr-calendar-grid');
    if (hrCalBox) {
      hrCalBox.addEventListener('click', (e) => {
        const cell = e.target && e.target.closest ? e.target.closest('[data-cal-day]') : null;
        if (cell) hrCalToggleDay(cell.getAttribute('data-cal-day'));
      });
    }
    const hrCalWdBox = document.getElementById('hr-calendar-weekdays');
    if (hrCalWdBox) {
      hrCalWdBox.addEventListener('click', (e) => {
        const wd = e.target && e.target.closest ? e.target.closest('[data-cal-wd]') : null;
        if (wd) hrCalToggleWeekday(parseInt(wd.getAttribute('data-cal-wd'), 10));
      });
    }

    // ── GIAO DIỆN ĐÃ KHÓA CỨNG (một giao diện duy nhất — js/theme.js):
    // không còn chọn Sáng/Đêm Kính/Auto và đã xóa nút đổi nhanh ở header.
    // Menu ⋮ chỉ còn công tắc "Giảm Hiệu Ứng" (máy yếu).
    function syncThemeMenuUi() {
      const fx = document.getElementById('btn-fx-low');
      if (fx) fx.classList.toggle('theme-active', getFxLow());
    }
    safeOn('btn-fx-low', 'click', () => {
      setFxLow(!getFxLow());
      syncThemeMenuUi();
      showToast(getFxLow() ? 'Đã GIẢM hiệu ứng — máy yếu chạy mượt hơn.' : 'Đã bật lại đầy đủ hiệu ứng kính.', 'info');
    });
    syncThemeMenuUi();

    // ── Khung giao diện: 'original' (khung tre) ⇄ 'slim' (gọn) ──
    function syncSlimFrameUi() {
      const btn = document.getElementById('btn-slim-frame');
      if (btn) btn.classList.toggle('theme-active', getSlimFrameChoice() === 'slim');
    }
    safeOn('btn-slim-frame', 'click', () => {
      const next = setSlimFrameChoice(getSlimFrameChoice() === 'slim' ? 'original' : 'slim');
      syncSlimFrameUi();
      showToast(next === 'slim' ? 'Đã chuyển sang giao diện gọn.' : 'Đã khôi phục khung tre.', 'info');
    });
    syncSlimFrameUi();

    // ── Xem trước & chỉnh sửa báo cáo trước khi xuất/in ──
    safeOn('btn-preview-custom',    'click', openCustomExportPreview);
    safeOn('btn-preview-planning',  'click', openPlanningExportPreview);
    safeOn('btn-preview-press',    'click', openPressExportPreview);
    safeOn('btn-preview-materials','click', openMaterialsExportPreview);
    safeOn('btn-preview-refresh',   'click', refreshExportPreview);
    safeOn('btn-preview-export-xlsx', 'click', exportPreviewToXlsx);
    safeOn('btn-preview-print',     'click', printExportPreview);
    safeOn('btn-close-export-preview',  'click', closeExportPreviewModal);
    safeOn('btn-cancel-export-preview', 'click', closeExportPreviewModal);
    // Bảng xem trước render động → event delegation: nút ✕ (bỏ dòng) + sửa ô
    const exportPreviewBox = document.getElementById('export-preview-table-box');
    if (exportPreviewBox) {
      exportPreviewBox.addEventListener('click', (e) => {
        const delBtn = e.target && e.target.closest ? e.target.closest('[data-del-row]') : null;
        if (delBtn) deleteExportPreviewRow(parseInt(delBtn.getAttribute('data-del-row'), 10));
      });
      exportPreviewBox.addEventListener('input', (e) => {
        const td = e.target && e.target.closest ? e.target.closest('td[data-r][data-c]') : null;
        if (td) noteExportPreviewEdit(parseInt(td.dataset.r, 10), parseInt(td.dataset.c, 10), td.textContent);
      });
      // Kéo mép phải ô (băng qua mép cột) để đổi độ rộng cột — cập nhật mượt qua <col>
      let colDragInfo = null;
      exportPreviewBox.addEventListener('mousedown', (e) => {
        const td = e.target && e.target.closest ? e.target.closest('td[data-r][data-c]') : null;
        if (!td || td.colSpan !== 1) return;
        const rect = td.getBoundingClientRect ? td.getBoundingClientRect() : null;
        if (!rect || rect.width <= 0) return;
        if ((e.clientX - rect.left) >= rect.width - 6) {
          colDragInfo = { c: parseInt(td.dataset.c, 10), startX: e.clientX, startW: rect.width };
          e.preventDefault();
        }
      });
      document.addEventListener('mousemove', (e) => {
        if (!colDragInfo) return;
        setExportPreviewColWidth(colDragInfo.c, colDragInfo.startW + (e.clientX - colDragInfo.startX));
      });
      document.addEventListener('mouseup', () => { colDragInfo = null; });
    }

    // File Storage (Lưu dữ liệu vào file cùng thư mục)
    safeOn('btn-select-data-folder',      'click', selectDataFolder);
    safeOn('btn-disconnect-data-folder',  'click', disconnectDataFolder);
    // Ẩn nút chọn thư mục trên thiết bị không hỗ trợ File System Access API (Android/iOS)
    if (!window.showDirectoryPicker) {
      const btnSelect = document.getElementById('btn-select-data-folder');
      if (btnSelect) btnSelect.style.display = 'none';
    }

    // Lưu Dữ Liệu Cục Bộ
    safeOn('btn-save-local',        'click', openSaveLocalModal);
    safeOn('btn-close-save-local',  'click', closeSaveLocalModal);
    safeOn('btn-cancel-save-local', 'click', closeSaveLocalModal);
    safeOn('btn-save-local-file',   'click', saveDataToLocalFile);
    safeOn('btn-load-local-file',   'click', () => {
      const fi = document.getElementById('file-load-local');
      if (fi) fi.click();
    });
    // AUTO BACKUP (lớp 1): chụp bản cất TRƯỚC khi nạp file cục bộ đã lưu
    safeOn('file-load-local', 'change', (e) => {
      captureAutoBackup('Trước khi nạp file cục bộ (.json)', true);
      loadDataFromLocalFile(e);
    });

    // ── TRỢ GIÚP DASHBOARD (nút "?" — giải thích nhanh theo vùng/đối tượng) ──
    // Ghi chú trên thẻ biểu đồ tab Tổng Quan đã ẨN (CSS "TRỢ GIÚP DASHBOARD") →
    // xem qua tooltip (title) hoặc modal này. Nút "?" trên TỪNG thẻ biểu đồ
    // tùy chỉnh dùng onclick app.openDashHelp('chart', id) — không qua safeOn.
    safeOn('btn-help-capacity',      'click', () => openDashHelp('capacity'));
    // Nội dung đổi theo biểu đồ đang xem (Kế Hoạch vs Đã Ép / Khả Năng Đáp Ứng)
    safeOn('btn-help-pv',            'click', () => openDashHelp(state.pvChartMode === 'cap' ? 'pv-cap' : 'pv-plan'));
    // Trợ giúp đổi nội dung theo chế độ đang xem (biểu đồ / tổng nhập mua)
    safeOn('btn-help-material',      'click', () => openDashHelp(mpTotalsViewOf() === 'totals' ? 'material-totals' : 'material'));
    safeOn('btn-help-zone-basic',    'click', () => openDashHelp('zone-basic'));
    safeOn('btn-help-zone-advanced', 'click', () => openDashHelp('zone-advanced'));
    safeOn('btn-close-dash-help',    'click', closeDashHelp);
    safeOn('btn-dash-help-ok',       'click', closeDashHelp);
    // Bấm nền mờ / phím Esc → đóng modal trợ giúp; Tab giữ focus trong modal
    const dashHelpOv = document.getElementById('modal-dash-help');
    if (dashHelpOv) dashHelpOv.addEventListener('click', (e) => { if (e.target === dashHelpOv) closeDashHelp(); });
    document.addEventListener('keydown', (e) => {
      const m = document.getElementById('modal-dash-help');
      if (!m || !m.classList.contains('show')) return;
      if (e.key === 'Escape') { closeDashHelp(); return; }
      if (e.key !== 'Tab') return;
      const focusables = m.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // Custom Chart Builder Listeners
    safeOn('btn-open-chart-builder',   'click', () => openChartBuilderModal(null, { zone: 'basic' }));
    safeOn('btn-close-chart-builder',  'click', closeChartBuilderModal);
    safeOn('btn-cancel-chart-builder', 'click', closeChartBuilderModal);
    safeOn('chart-builder-form',       'submit', handleChartBuilderSubmit);
    safeOn('btn-builder-refresh-preview', 'click', updateChartBuilderPreview);
    // Đổi nguồn dữ liệu trong Chart Builder: nạp lại tùy chọn nhóm/chỉ số
    safeOn('builder-source', 'change', (e) => {
      populateBuilderOptions(e.target.value);
      updateChartBuilderPreview();
    });
    // Preview cập nhật trực tiếp khi đổi các tùy chọn khác
    // (bộ lọc động do renderBuilderFilters tự gắn listener theo schema nguồn)
    ['builder-type', 'builder-group-by', 'builder-metric', 'builder-stack-by', 'builder-palette'].forEach(id => {
      safeOn(id, 'change', updateChartBuilderPreview);
    });
    // Modal cấu hình quyền chi tiết người dùng (Admin)
    safeOn('btn-close-user-perms', 'click', closeUserPermsModal);
    safeOn('btn-cancel-user-perms', 'click', closeUserPermsModal);
    safeOn('user-perms-form', 'submit', handleUserPermsSubmit);

    safeOn('builder-title', 'input', updateChartBuilderPreview);

    // JSON Backup
    safeOn('btn-export-json', 'click', exportToJSON);
    safeOn('btn-import-json', 'click', () => {
      const fi = document.getElementById('file-import-json');
      if (fi) fi.click();
    });
    // AUTO BACKUP (lớp 1): chụp bản cất TRƯỚC khi nạp file JSON ghi đè dữ liệu
    safeOn('file-import-json', 'change', (e) => {
      captureAutoBackup('Trước khi nạp file JSON', true);
      handleImportJSON(e);
    });

    // ── KẾ HOẠCH SẢN XUẤT (PLANNING VIEW) ──
    safeOn('btn-add-material-rate', 'click', () => openMaterialRateModal());
    safeOn('btn-close-material-rate', 'click', closeMaterialRateModal);
    safeOn('btn-cancel-material-rate', 'click', closeMaterialRateModal);
    safeOn('material-rate-form', 'submit', handleMaterialRateSubmit);

    // Thu gọn / mở rộng bảng định mức (bảng chính)
    safeOn('btn-toggle-rate-main', 'click', () => toggleRateTableCollapse('rate-main-card'));

    safeOn('btn-add-planning-item', 'click', openPlanningItemModal);
    safeOn('btn-close-planning-item', 'click', closePlanningItemModal);
    safeOn('btn-cancel-planning-item', 'click', closePlanningItemModal);
    safeOn('planning-item-form', 'submit', handlePlanningItemSubmit);
    safeOn('btn-close-plan-edit', 'click', closePlanningEditModal);
    safeOn('btn-cancel-plan-edit', 'click', closePlanningEditModal);
    safeOn('plan-edit-form', 'submit', handlePlanningEditSubmit);

    // Bộ lọc năm cho bảng kế hoạch tổng hợp
    safeOn('planning-year-filter', 'change', (e) => {
      state.planningYearFilter = e.target.value;
      renderPlanningMatrix();
    });

    // ── SỔ LỊCH SỬ BẢN GHI KẾ HOẠCH (bảng gọn 1 dòng/tuần) — UỶ NHIỆM ──
    // Thanh công cụ + thân bảng được dựng lại mỗi lần render nên gắn trực tiếp
    // sẽ mất sau lần render đầu → uỷ nhiệm trên document.
    document.addEventListener('input', (e) => {
      const id = e.target && e.target.id;
      if (id === 'plan-hist-search') planHistOnSearch(e);
    });
    document.addEventListener('change', (e) => {
      const id = e.target && e.target.id;
      if (id === 'plan-hist-month') planHistOnMonth(e.target.value);
      else if (id === 'plan-hist-hide-done') planHistOnHideDone(e.target.checked);
    });
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      // Nút QUÝ ở thanh công cụ
      const qBtn = t.closest('[data-plan-hist-q]');
      if (qBtn) { planHistOnQuarter(qBtn.getAttribute('data-plan-hist-q')); return; }
      // Bấm vào dòng tuần / nhãn Tuần / nút ⌄ → bung chi tiết
      if (t.closest('#planning-list-section')) planHistOnRowClick(e);
    });

    // ── Biểu đồ tĩnh Kế Hoạch vs Đã Ép (Dashboard) ──
    safeOn('pv-year-filter', 'change', (e) => {
      state.planVsPressYear = e.target.value;
      renderPlanVsPressChart();
    });
    safeOn('pv-unit-qty', 'click', () => setPlanVsPressUnit('qty'));
    safeOn('pv-unit-vol', 'click', () => setPlanVsPressUnit('vol'));
    // Khoảng hiển thị 1 tuần / 2 tuần (2 tuần = cặp tuần lẻ–chẵn chứa tuần chọn)
    safeOn('pv-span-1', 'click', () => setPlanVsPressSpan(1));
    safeOn('pv-span-2', 'click', () => setPlanVsPressSpan(2));
    // Nút Total: bật/tắt tính tổng theo nhóm sản phẩm (Bullig / Ván)
    safeOn('pv-total-toggle', 'click', () => setPlanVsPressTotal(!state.planVsPressTotal));
    // Nút TÊN BIỂU ĐỒ (#pv-mode-toggle): chuyển 2 biểu đồ của THẺ GỘP —
    // Kế Hoạch vs Đã Ép ↔ Khả Năng Đáp Ứng Kế Hoạch (biểu đồ + tên + công cụ đổi cùng nhau)
    safeOn('pv-mode-toggle', 'click', () => togglePlanVsPressMode());
    // Điều hướng theo tuần của biểu đồ
    safeOn('pv-week-filter', 'change', (e) => {
      state.planVsPressWeek = e.target.value === 'all' ? 'all' : Number(e.target.value);
      renderPlanVsPressChart();
    });
    safeOn('pv-inventory-table', 'click', handlePressInventoryAdjustment);
    safeOn('pv-inventory-search', 'input', (e) => filterPressInventoryProducts(e.target.value));
    safeOn('pv-inventory-search-btn', 'click', () => {
      const input = document.getElementById('pv-inventory-search');
      filterPressInventoryProducts(input ? input.value : '');
    });
    safeOn('pv-inventory-search-clear', 'click', () => {
      const input = document.getElementById('pv-inventory-search');
      if (input) input.value = '';
      filterPressInventoryProducts('');
    });
    safeOn('pv-week-prev', 'click', () => shiftPlanVsPressWeek(-1));
    safeOn('pv-week-next', 'click', () => shiftPlanVsPressWeek(1));

    // ── Biểu đồ Khả Năng Đáp Ứng — bộ lọc RIÊNG (năm + điều hướng tuần, tách khỏi biểu đồ trên) ──
    safeOn('pv-cap-year-filter', 'change', (e) => {
      state.planCapYear = e.target.value;
      state.planCapStartIdx = null; // đổi năm -> về mặc định (tuần hiện tại)
      renderPlanCapacityChart();
    });
    // Mỗi lượt bấm ◀ / ▶ dịch cửa sổ hiển thị đúng 1 TUẦN (biểu đồ luôn hiện tối đa 2 tuần)
    safeOn('pv-cap-prev', 'click', () => shiftPlanCapacityWindow(-1));
    safeOn('pv-cap-next', 'click', () => shiftPlanCapacityWindow(1));

    // Cập nhật dự kiến khi người dùng sửa ô input
    // Dùng sự kiện 'change' (Enter hoặc nhấp chuột ra ngoài) để cho phép
    // nhập nhiều số liên tiếp mà không bị mất focus do re-render mỗi lần gõ
    document.addEventListener('change', (e) => {
      if (e.target && e.target.id && e.target.id.startsWith('plan-fc-')) {
        const parts = e.target.id.split('-'); // plan-fc-<year>-<week>-<dimIdx>-<purpose>
        if (parts.length >= 6) {
          const year = parts[2];
          const week = parts[3];
          const dimIdx = parseInt(parts[4]);
          const purpose = parts.slice(5).join('-');
          const nanTypes = getUniqueNanTypes();
          const dim = nanTypes[dimIdx];
          if (!dim) return;
          const val = parseFloat(e.target.value) || 0;
          const ucKey = dimUseKey(dim.key, purpose);
          if (!state.planningForecast[year]) state.planningForecast[year] = {};
          if (!state.planningForecast[year][week]) state.planningForecast[year][week] = {};
          state.planningForecast[year][week][ucKey] = val;
          savePlanningForecast();
          renderPlanningMatrix();
        }
      }
      // Cập nhật tồn keo/phụ gia nhập tay khi người dùng sửa ô input
      // Dùng sự kiện 'change' (Enter hoặc nhấp chuột ra ngoài) để cho phép
      // nhập nhiều số liên tiếp mà không bị mất focus do re-render mỗi lần gõ
      if (e.target && e.target.id && e.target.id.startsWith('plan-stock-')) {
        const parts = e.target.id.split('-'); // plan-stock-<type>-<year>-<week>
        if (parts.length >= 5) {
          const type = parts[2]; // 'glue' hoặc 'additive'
          const year = parts[3];
          const week = parts[4];
          const val = parseFloat(e.target.value) || 0;
          if (!state.planningStock[year]) state.planningStock[year] = {};
          if (!state.planningStock[year][week]) state.planningStock[year][week] = {};
          state.planningStock[year][week][type] = val;
          savePlanningStock();
          renderPlanningMatrix();
        }
      }
      // Kế hoạch nguyên liệu cần nhập (tab Nguyên liệu): ô số TB/ngày theo tuần + vị trí
      if (e.target && e.target.id && e.target.id.startsWith('mat-plan-')) {
        handleMaterialPlanInput(e.target);
      }
    });

    // ── Sản lượng ép ván (modal nhập — mở từ nút "Thêm Lượt Ép" khung Lượt Ép) ──
    safeOn('btn-close-press-modal', 'click', closePressModal);
    safeOn('btn-cancel-press', 'click', closePressModal);
    safeOn('press-record-form', 'submit', handlePressRecordSubmit);
    // ── Ghi chú giải trình (ngày sản lượng không đáp ứng) ──
    safeOn('btn-close-press-note', 'click', closePressNoteModal);
    safeOn('btn-cancel-press-note', 'click', closePressNoteModal);
    safeOn('press-note-form', 'submit', handlePressNoteSubmit);
    safeOn('btn-delete-press-note', 'click', handlePressNoteDelete);
    // Nút "Hiện Ghi Chú": hiện/ẩn nội dung TẤT CẢ ghi chú giải trình trên biểu đồ ép ván
    safeOn('btn-toggle-press-notes', 'click', togglePressNotesExpanded);
    // Di chuột/bấm vào biểu tượng "!" trong bảng → hiển thị nội dung giải trình
    document.addEventListener('mouseover', (e) => {
      const badge = e.target && e.target.closest ? e.target.closest('.press-note-badge') : null;
      if (badge) showPressNotePopover(badge.dataset.note, e.clientX, e.clientY, badge.dataset.date, badge);
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target && e.target.closest && e.target.closest('.press-note-badge')) hidePressNotePopover();
    });
    document.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'press-chart') return; // biểu đồ tự quản popover qua onClick
      const badge = e.target && e.target.closest ? e.target.closest('.press-note-badge') : null;
      if (badge) {
        showPressNotePopover(badge.dataset.note, e.clientX, e.clientY, badge.dataset.date, badge);
        return;
      }
      const editBtn = e.target && e.target.closest ? e.target.closest('.press-note-popover-edit') : null;
      if (editBtn) {
        hidePressNotePopover();
        openPressNoteModal(editBtn.dataset.date);
        return;
      }
      if (!e.target.closest || !e.target.closest('#press-note-popover')) hidePressNotePopover();
    });
    window.addEventListener('scroll', hidePressNotePopover, { passive: true, capture: true });
    safeOn('btn-add-press-line', 'click', () => addPressLine());
    safeOn('btn-add-press-stick', 'click', () => addPressStick());
    // Modal chi tiết công nhân ép (bảng lượt ép -> nút users)
    safeOn('btn-close-press-workers', 'click', closePressWorkersModal);
    // Đổi ngày ép: cập nhật tuần tự động (hint cạnh nhãn) + danh sách thành phẩm cùng tuần
    // + xem trước công nhân ép tự động (từ phân vị tab Nhân Sự)
    safeOn('press-date', 'change', () => {
      const dateVal = document.getElementById('press-date')?.value;
      const weekHint = document.getElementById('press-week-hint');
      if (weekHint) weekHint.textContent = dateVal ? getISOWeekString(dateVal) : '';
      syncPressShiftField(dateVal);
      refreshPressProductSelect();
      refreshPressWorkersPreview();
      recalcPressQuantities();
    });
    // Đổi thành phẩm: reset chế độ sửa tay SL + gợi ý keo/phụ gia theo định mức +
    // tính lại SL + cập nhật danh sách công nhân (Bullig → "Chọn thanh Bullig")
    safeOn('press-product', 'change', () => {
      document.getElementById('press-fp-qty')?.removeAttribute('data-manual');
      suggestPressMaterialFields(true);
      recalcPressQuantities();
      refreshPressWorkersPreview();
    });
    // Người dùng sửa tay keo/phụ gia -> đánh dấu không tự gợi ý nữa
    ['press-glue', 'press-additive'].forEach(fid => {
      safeOn(fid, 'input', (e) => { e.target.setAttribute('data-manual', '1'); });
    });
    // Số lượng thành phẩm có thể sửa tay — đánh dấu để tự tính không ghi đè
    safeOn('press-fp-qty', 'input', (e) => {
      e.target.setAttribute('data-manual', '1');
      suggestPressMaterialFields(false);
    });
    // Nhập liệu trên các dòng thành phần (ván thô tạo ra / đầu vào) -> tính lại số lượng thành phẩm
    document.addEventListener('input', (e) => {
      if (e.target && e.target.closest && (e.target.closest('#press-lines') || e.target.closest('#press-sticks'))) {
        recalcPressQuantities();
      }
    });
    // Bộ lọc năm của biểu đồ & thẻ ngày ép
    safeOn('press-year-filter', 'change', (e) => {
      state.pressYearFilter = e.target.value;
      state.pressChartWinStart = null; // đổi năm → về mặc định (các tuần mới nhất)
      populatePressWeekFilter(); // danh sách tuần phụ thuộc năm đang chọn
      renderPressChart();
      renderX2EpVanDayCards(); // khung "Lượt Ép" cũng theo bộ lọc năm
    });
    // Bộ lọc tuần của biểu đồ & thẻ ngày ép
    safeOn('press-week-filter', 'change', (e) => {
      state.pressWeekFilter = e.target.value;
      state.pressChartWinStart = null; // đổi tuần → về mặc định (các tuần mới nhất)
      renderPressChart();
      renderX2EpVanDayCards(); // khung "Lượt Ép" cũng theo bộ lọc tuần
    });
    // Mũi tên ‹ › cạnh ô Tuần: nhảy nhanh cả tuần (bao vòng)
    safeOn('press-week-prev', 'click', () => shiftPressWeekFilter(-1));
    safeOn('press-week-next', 'click', () => shiftPressWeekFilter(1));
    // ── Bấm vào ô TỔNG TỒN của ma trận kế hoạch → hộp thoại chi tiết tính toán ──
    safeOn('planning-matrix-body', 'click', (e) => {
      const cell = e.target.closest ? e.target.closest('td[data-trace]') : null;
      if (!cell) return;
      const parts = (cell.getAttribute('data-trace') || '').split('|');
      if (parts.length !== 3) return;
      openMatrixTraceModal(parts[0], parts[1], Number(parts[2]) || 1);
    });
    safeOn('btn-close-matrix-trace', 'click', closeMatrixTraceModal);
    // ── THẺ ÉP VÁN (launcher tab Công Đoạn): 2 KHUNG + định mức m³/h ──
    safeOn('x2-epv-tab-list', 'click', () => switchX2EpVanFrame('list'));
    safeOn('x2-epv-tab-chart', 'click', () => switchX2EpVanFrame('chart'));
    safeOn('btn-add-press-2', 'click', () => openPressModal());            // nút trong khung "Lượt Ép"
    safeOn('btn-add-press-note-2', 'click', () => openPressNoteModal());   // ghi chú giải trình (khung 1)
    safeOn('btn-x2-epv-rate-save', 'click', handleX2EpVanRateSave);
    safeOn('x2-epv-rate-month', 'change', renderX2EpVanRateBar);
    // ── TRỢ GIÚP THẺ ÉP VÁN: nút "?" ở header thẻ + "Hướng Dẫn" trong form nhập ──
    safeOn('btn-epv-help', 'click', openEpvHelp);
    safeOn('btn-press-help', 'click', openEpvHelp);
    safeOn('btn-close-epv-help', 'click', closeEpvHelp);
    safeOn('btn-epv-help-ok', 'click', closeEpvHelp);
    const epvHelpOv = document.getElementById('modal-epv-help');
    if (epvHelpOv) epvHelpOv.addEventListener('click', (e) => { if (e.target === epvHelpOv) closeEpvHelp(); });
    // Esc: đóng help TRƯỚC (form nhập lượt ép bên dưới vẫn giữ nguyên dữ liệu)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.getElementById('modal-epv-help');
      if (m && m.classList.contains('show')) closeEpvHelp();
    });
    // ── FORM 5 CỤM NÚT MỞ PANEL (modal nhập lượt ép): bấm nút cụm / "Thu gọn" →
    // mở panel tương ứng (1 lần chỉ 1 panel) — ủy quyền trên document vì nút trong modal
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-press-sec]') : null;
      if (!btn || !btn.getAttribute) return;
      const secName = btn.getAttribute('data-press-sec');
      if (secName) pressToggleSec(secName);
    });
    // Nhập/liệt chọn trong modal Ép Ván → vẽ lại gợi ý KÍCH THƯỚC SAU BÀO TINH
    // dưới ô đầu vào đang sửa + tick xanh các cụm đã đủ thông tin
    const pressSecSync = (e) => {
      if (!e || !e.target || !e.target.closest || !e.target.closest('#modal-press-record')) return;
      // Gõ loại đầu vào / số lượng chung / SỐ LƯỢNG TỪNG CỠ → tính lại thể tích
      const cl = e.target.classList;
      if (cl && (cl.contains('ps-nan') || cl.contains('ps-sticks') || cl.contains('ps-size-qty'))) {
        if (cl.contains('ps-size-qty')) {
          // người dùng đã sửa số riêng → bỏ ghi chú "chia đều tổng cũ"
          const note = e.target.closest('.press-line-row')?.querySelector('.ps-qty-note');
          if (note && note.remove) note.remove();
        }
        refreshPressStickHints();
      }
      refreshPressSecChecks();
    };
    document.addEventListener('input', pressSecSync);
    document.addEventListener('change', pressSecSync);

    // ── Nhập nguyên liệu (Lò hơi / Xưởng 1 / Xưởng 2) ──
    safeOn('btn-add-material', 'click', () => openMaterialModal());
    safeOn('btn-refresh-materials', 'click', () => renderMaterialView());
    // Thu gọn / mở rộng nhật ký nhập nguyên liệu
    safeOn('btn-toggle-material-table', 'click', () => toggleRateTableCollapse('material-table-card'));
    // ── Kế hoạch nguyên liệu cần nhập (bảng phụ theo tuần) ──
    safeOn('material-plan-year', 'change', (e) => {
      state.materialPlanYear = e.target.value;
      renderMaterialPlanTable();
    });
    safeOn('btn-add-material-plan-week', 'click', () => addMaterialPlanWeek());
    // Thu gọn / mở rộng bảng kế hoạch nguyên liệu
    safeOn('btn-toggle-material-plan', 'click', () => toggleRateTableCollapse('material-plan-card'));
    // ── Thông Tin Nhà Cung (bảng phụ tab Nguyên Liệu) ──
    safeOn('btn-add-supplier', 'click', () => openSupplierModal());
    safeOn('btn-sup-normalize', 'click', normalizeSupplierNames);
    safeOn('btn-close-supplier', 'click', closeSupplierModal);
    safeOn('btn-cancel-supplier', 'click', closeSupplierModal);
    safeOn('supplier-form', 'submit', handleSupplierSubmit);
    safeOn('btn-toggle-supplier', 'click', () => toggleRateTableCollapse('supplier-card'));

    // ── QC — Module thẻ (launcher) + Bảng Xuất Hàng ──
    // Bấm thẻ launcher (grid) → mở bảng chi tiết dạng pop-up modal (nổi lên)
    document.querySelectorAll('.qc-mini-card[data-qc-card]').forEach(t => {
      t.addEventListener('click', () => qcOpenCard(t.getAttribute('data-qc-card')));
    });
    // Đóng bảng chi tiết pop-up: nút Đóng / bấm nền mờ / phím Esc
    safeOn('btn-close-qc-detail', 'click', qcCloseOpenCard);
    const qcOverlay = document.getElementById('qc-detail-overlay');
    if (qcOverlay) {
      qcOverlay.addEventListener('click', (e) => { if (e.target === qcOverlay) qcCloseOpenCard(); });
      qcOverlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') qcCloseOpenCard(); });
    }
    // Esc toàn cục khi pop-up QC đang mở (dù con trỏ/focus đang ở trong bảng).
    // Ưu tiên đóng dropdown nổi "Đầu vào kiểm" (nếu đang mở) TRƯỚC khi đóng pop-up.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !document.getElementById('qc-detail-overlay')?.classList.contains('show')) return;
      const picker = document.getElementById('qcf-picker');
      if (picker && !picker.hidden) { setQcFinalPickerOpen(false); return; }
      qcCloseOpenCard();
    });
    // Đổi kích thước cửa sổ → đặt lại đỉnh pop-up đúng dưới header
    window.addEventListener('resize', () => {
      const ov = document.getElementById('qc-detail-overlay');
      if (ov && ov.classList.contains('show') && typeof qcPositionDetailOverlay === 'function') qcPositionDetailOverlay();
    });
    // ── Bộ lọc trong thẻ Xuất Hàng: chọn năm / tuần / từ khóa → bảng chỉ
    //    hiện kết quả khớp (áp dụng NGAY, không cần chuyển tab) ──
    safeOn('qc-sum-year', 'change', (e) => {
      state.qcSumYear = e.target.value;
      state.qcSumWeeks = []; // đổi năm → xem tất cả các tuần
      renderQcSummary();
      renderQcTable();
      renderQcSearch();
    });
    document.addEventListener('click', (e) => {
      const chip = e.target.closest ? e.target.closest('[data-qc-sum-week]') : null;
      if (chip) {
        const w = Number(chip.getAttribute('data-qc-sum-week'));
        const set = new Set(state.qcSumWeeks || []);
        if (set.has(w)) set.delete(w); else set.add(w);
        state.qcSumWeeks = [...set].sort((a, b) => a - b);
        renderQcSummary();
        renderQcTable();
        renderQcSearch();
        return;
      }
      if (e.target.closest && e.target.closest('[data-qc-sum-all]')) {
        state.qcSumWeeks = []; // bỏ chọn hết = tất cả các tuần
        renderQcSummary();
        renderQcTable();
        renderQcSearch();
      }
    });
    // Tìm kiếm trong bảng xuất: gõ là lọc ngay (chỉ hiện dòng khớp)
    safeOn('qc-search-input', 'input', (e) => {
      state.qcSearchQ = e.target.value;
      renderQcTable();
      renderQcSearch();
    });
    safeOn('btn-clear-qc-search', 'click', () => {
      state.qcSearchQ = '';
      const inp = document.getElementById('qc-search-input');
      if (inp) inp.value = '';
      renderQcTable();
      renderQcSearch();
    });
    // Xóa MỌI bộ lọc (năm + tuần + từ khóa) → hiện lại toàn bộ dòng
    safeOn('btn-clear-qc-filter', 'click', () => {
      state.qcSumYear = 'all';
      state.qcSumWeeks = [];
      state.qcSearchQ = '';
      const inp = document.getElementById('qc-search-input');
      if (inp) inp.value = '';
      renderQcSummary();
      renderQcTable();
      renderQcSearch();
    });
    safeOn('btn-add-qc-export', 'click', openQcExportModal);
    safeOn('btn-close-qc-export', 'click', closeQcExportModal);
    safeOn('btn-cancel-qc-export', 'click', closeQcExportModal);
    safeOn('qc-export-form', 'submit', handleQcExportSubmit);
    // ── THẺ "KIỂM SAU SẢN XUẤT" (qc-final-card — js/qc-final.js) ──
    // Form: Vị trí · Ngày · Đầu vào kiểm (picker thành phẩm Ép Ván cặp 2 tuần) ·
    // Đạt · Ngoại lệ · Loại. Đổi Vị trí → ẩn/hiện picker (X1 = "Sắp có");
    // đổi Ngày → danh sách thành phẩm của cặp 2 tuần mới.
    safeOn('qcf-form', 'submit', (e) => { handleQcFinalSubmit(e); updateQcCardGrid(); });
    safeOn('btn-qcf-reset', 'click', resetQcFinalForm);
    safeOn('qcf-kind', 'change', () => { syncQcFinalKindFields(); updateQcFinalPreview(); }); // đổi Loại kiểm → đơn vị ô số lượng + ẩn/hiện picker
    safeOn('qcf-kind', 'input', () => { syncQcFinalKindFields(); updateQcFinalPreview(); });
    safeOn('qcf-workshop', 'change', () => { syncQcFinalWorkshopFields(); updateQcFinalPreview(); });
    safeOn('qcf-workshop', 'input', () => { syncQcFinalWorkshopFields(); updateQcFinalPreview(); });
    safeOn('qcf-date', 'change', () => { qcFinalOnDateChange(); updateQcFinalPreview(); }); // đổi ngày → danh sách thành phẩm cặp 2 tuần mới
    safeOn('qcf-date', 'input', () => { qcFinalOnDateChange(); updateQcFinalPreview(); });
    ['qcf-input-qty', 'qcf-ok', 'qcf-except', 'qcf-reject'].forEach(id => {
      safeOn(id, 'input', updateQcFinalPreview);
      safeOn(id, 'change', updateQcFinalPreview);
    });
    safeOn('qcf-picker-btn', 'click', toggleQcFinalPicker);
    safeOn('qcf-search', 'input', (e) => setQcFinalSearchQ(e.target.value));
    safeOn('qcf-product-list', 'click', (e) => { if (onQcFinalListClick(e)) updateQcCardGrid(); });
    safeOn('qcf-day-cards', 'click', (e) => { if (onQcFinalTableClick(e)) updateQcCardGrid(); });
    // ── THẺ "NHẬT KÝ THEO DÕI ÉP VÁN" (qc-press-card — js/qc-press.js) ──
    // Ô tìm nhanh + phễu PASS/Fail/chưa kiểm (lọc bảng lượt ép đang xem)
    safeOn('qcp-search', 'input', (e) => setQcPressSearchQ(e.target.value));
    safeOn('qcp-filter', 'change', (e) => setQcPressFilter(e.target.value));
    // Ủy quyền nút ✅ PASS / ❌ Fail trong bảng (mỗi lượt ép 1 kết quả — ghi đè)
    safeOn('qcp-day-cards', 'click', (e) => { if (onQcPressTableClick(e)) updateQcCardGrid(); });
    // ── POPUP ĐỊNH MỨC 2 LOẠI (Kiểm Thanh thanh/h · Kiểm Ván tấm/h) ──
    safeOn('btn-qcf-rate', 'click', openQcFinalRateModal);
    safeOn('btn-close-qcf-rate', 'click', closeQcFinalRateModal);
    safeOn('btn-qcf-rate-add-month', 'click', handleQcFinalRateAddMonth);
    safeOn('qcf-rate-rows', 'click', onQcFinalRateRowClick); // Lưu / Xóa từng hàng tháng
    // Bấm RA NGOÀI ô "Đầu vào kiểm" → tự đóng danh sách thành phẩm
    document.addEventListener('click', (e) => { qcFinalMaybeClosePicker(e); });
    // Dropdown nổi "Đầu vào kiểm" (portal ra body, position:fixed): neo lại đúng
    // chỗ nút khi CUỘN bất kỳ vùng nào (capture bắt cả cuộn trong .qc-detail-content)
    // và khi THAY ĐỔI CỠ màn hình.
    window.addEventListener('scroll', rafDebounced(positionQcFinalPicker), true);
    window.addEventListener('resize', positionQcFinalPicker);

    // ── Modal tạo dòng theo tuần: đổi Năm/Tuần → nạp lại danh sách kế hoạch ──
    safeOn('qc-imp-year', 'change', () => qcImpLoadPlan(false));
    safeOn('qc-imp-week', 'change', qcImpOnWeeksChange);
    safeOn('btn-qc-imp-refresh-plan', 'click', () => qcImpLoadPlan(true)); // giữ SL đã điền
    safeOn('btn-qc-imp-add-custom', 'click', () => {
      const group = document.getElementById('qc-custom-name-group');
      if (group && group.style.display === 'none') showQcCustomName();
      else hideQcCustomName();
    });
    safeOn('btn-qc-custom-add', 'click', qcImpAddCustom);
    // Delegation trong danh sách soạn: tick / điền SL / bỏ dòng
    // (qcImpRows là trạng thái riêng của qc.js — cập nhật qua hàm xuất khẩu,
    //  không tham chiếu trực tiếp được vì ES-module import là read-only)
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (!el || !el.dataset) return;
      if (el.dataset.qcImpCheck) qcImpSetChecked(el.dataset.qcImpCheck, el.checked);
      if (el.dataset.qcImpQty) qcImpSetQty(el.dataset.qcImpQty, el.value);
    });
    document.addEventListener('click', (e) => {
      const rm = e.target && e.target.closest && e.target.closest('[data-qc-imp-remove]');
      if (rm) {
        qcImpRemoveRow(rm.getAttribute('data-qc-imp-remove'));
      }
    });
    // Ô nhập tên TP ngoài kế hoạch: Enter trong ô = thêm vào danh sách
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      if (e.key === 'Enter' && target && (target.id === 'qc-custom-name' || target.id === 'qc-custom-qty')) {
        e.preventDefault();
        qcImpAddCustom();
      }
    });
    // Thu gọn / mở rộng bảng xuất hàng (trong thẻ Xuất Hàng)
    safeOn('btn-toggle-qc-table', 'click', () => toggleRateTableCollapse('qc-export-card'));
    // Sửa trực tiếp từng dòng (tuần / số lượng / ghi chú) — sự kiện 'change'
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el && el.dataset && el.dataset.qcId && el.dataset.qcField) {
        updateQcExportRow(el.dataset.qcId, el.dataset.qcField, el.value);
      }
    });
    // Xóa dòng xuất hàng (ủy quyền click trong tbody)
    document.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-qc-delete]');
      if (delBtn) deleteQcExport(delBtn.getAttribute('data-qc-delete'));
    });

    // ── Tab Nhân Sự ──
    // Nhân viên
    safeOn('btn-add-employee', 'click', () => openEmployeeModal());
    safeOn('btn-close-employee', 'click', closeEmployeeModal);
    safeOn('btn-cancel-employee', 'click', closeEmployeeModal);
    safeOn('employee-form', 'submit', handleEmployeeSubmit);
    // Chọn trạng thái "Đã nghỉ việc" -> hiện ô Ngày Nghỉ Việc (ngày làm cuối)
    safeOn('employee-status', 'change', () => syncEmployeeQuitDateRow());
    // Nhập nhân viên từ Excel
    safeOn('btn-import-employees', 'click', openEmployeeImportModal);
    safeOn('btn-close-employee-import', 'click', closeEmployeeImportModal);
    safeOn('btn-cancel-employee-import', 'click', closeEmployeeImportModal);
    safeOn('employee-import-file', 'change', handleEmployeeImportFile);
    safeOn('btn-do-employee-import', 'click', doEmployeeImport);
    // Xin nghỉ phép
    safeOn('btn-add-leave', 'click', openLeaveModal);
    safeOn('btn-detail-add-leave', 'click', openLeaveModal);
    safeOn('btn-close-leave', 'click', closeLeaveModal);
    safeOn('btn-cancel-leave', 'click', closeLeaveModal);
    safeOn('leave-form', 'submit', handleLeaveSubmit);
    // Thời gian nghỉ: cả ngày / nửa ngày (0.5) / theo giờ — đổi chế độ hoặc
    // đổi "Từ ngày" → đồng bộ lại form (khóa "Đến ngày", hiện ô số giờ)
    safeOn('leave-duration', 'change', syncLeaveDurationUI);
    safeOn('leave-from', 'change', syncLeaveDurationUI);
    // ── Đăng ký tăng ca (mini card tương đồng "Xin Nghỉ Phép") ──
    safeOn('btn-add-overtime', 'click', openOvertimeModal);
    safeOn('btn-detail-add-overtime', 'click', openOvertimeModal);
    safeOn('btn-close-overtime', 'click', closeOvertimeModal);
    safeOn('btn-cancel-overtime', 'click', closeOvertimeModal);
    safeOn('ot-form', 'submit', handleOvertimeSubmit);
    safeOn('btn-close-overtime-amendment', 'click', closeOvertimeAmendmentModal);
    safeOn('btn-cancel-overtime-amendment', 'click', closeOvertimeAmendmentModal);
    safeOn('ot-amend-form', 'submit', handleOvertimeAmendmentSubmit);
    safeOn('ot-start', 'change', syncOvertimeDurationUI);
    safeOn('ot-end', 'change', syncOvertimeDurationUI);
    safeOn('ot-start', 'change', markOvertimeTimeManual);
    safeOn('ot-end', 'change', markOvertimeTimeManual);
    safeOn('ot-date', 'change', updateOvertimeDefaultTimes);
    safeOn('ot-department', 'change', () => {
      const otEmpInput = document.getElementById('ot-employee');
      if (otEmpInput) otEmpInput.value = '';
      const otEmpHidden = document.getElementById('ot-employee-id');
      if (otEmpHidden) otEmpHidden.value = '';
      overtimeSelectedEmployeeIds().forEach(id => removeOvertimeSelectedEmployee(id));
      updateOvertimeDepartmentButton();
      updateOvertimeDefaultTimes();
      populateOvertimePositionOptions('');
      renderOvertimeEmployeeSuggestions();
      syncOvertimeDurationUI();
    });
    safeOn('ot-select-department', 'click', selectOvertimeDepartmentEmployees);
    document.querySelectorAll('[data-ot-preset]').forEach(btn => {
      btn.addEventListener('click', () => applyOvertimeQuickTime(btn.getAttribute('data-ot-preset')));
    });
    document.querySelectorAll('[data-ot-reason]').forEach(btn => {
      btn.addEventListener('click', () => applyOvertimeReason(btn.getAttribute('data-ot-reason')));
    });
    const otSelectedBox = document.getElementById('ot-selected-employees');
    if (otSelectedBox) {
      otSelectedBox.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-ot-remove-employee]') : null;
        if (btn) removeOvertimeSelectedEmployee(btn.getAttribute('data-ot-remove-employee'));
      });
    }
    ['hr-ot-date-from', 'hr-ot-date-to', 'hr-ot-search', 'hr-ot-sort'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener(id === 'hr-ot-search' ? 'input' : 'change', () => renderHrView());
      }
    });
    document.querySelectorAll('[data-hr-ot-status]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-hr-ot-status]').forEach(tab => tab.classList.remove('active'));
        btn.classList.add('active');
        renderHrView();
      });
    });
    // Đồng bộ giờ kết thúc tăng ca sau duyệt đơn / duyệt điều chỉnh
    safeOn('ot-sync-cancel', 'click', closeOvertimeSyncModal);
    safeOn('btn-close-overtime-sync', 'click', closeOvertimeSyncModal);
    safeOn('ot-sync-apply', 'click', applyOvertimeSyncFromModal);
    const otEmpInput = document.getElementById('ot-employee');
    if (otEmpInput) {
      otEmpInput.addEventListener('input', renderOvertimeEmployeeSuggestions);
      otEmpInput.addEventListener('focus', renderOvertimeEmployeeSuggestions);
      otEmpInput.addEventListener('keydown', handleOvertimeEmployeeKeydown);
    }
    const otSuggestBox = document.getElementById('ot-employee-suggest');
    if (otSuggestBox) {
      // mousedown để chọn TRƯỚC khi input mất focus; pick giữ popup mở để cập nhật dòng đã chọn
      otSuggestBox.addEventListener('mousedown', (e) => {
        const item = e.target && e.target.closest ? e.target.closest('[data-emp-id]') : null;
        if (item) { e.preventDefault(); pickOvertimeEmployee(item.getAttribute('data-emp-id')); }
      });
    }
    // Bấm ra ngoài ô gợi ý tăng ca → đóng danh sách
    document.addEventListener('click', (e) => {
      if (!(e.target && e.target.closest && e.target.closest('.hr-combobox'))) hideOvertimeEmployeeSuggestions();
    });
    // Ô nhân viên: gõ tên → danh sách gợi ý → chọn (chuột hoặc bàn phím)
    const leaveEmpInput = document.getElementById('leave-employee');
    if (leaveEmpInput) {
      leaveEmpInput.addEventListener('input', renderLeaveEmployeeSuggestions);
      leaveEmpInput.addEventListener('focus', renderLeaveEmployeeSuggestions);
      leaveEmpInput.addEventListener('keydown', handleLeaveEmployeeKeydown);
    }
    const leaveSuggestBox = document.getElementById('leave-employee-suggest');
    if (leaveSuggestBox) {
      // mousedown để chọn TRƯỚC khi input mất focus
      leaveSuggestBox.addEventListener('mousedown', (e) => {
        const item = e.target && e.target.closest ? e.target.closest('[data-emp-id]') : null;
        if (item) { e.preventDefault(); pickLeaveEmployee(item.getAttribute('data-emp-id')); }
      });
    }
    // Bấm ra ngoài ô gợi ý → đóng danh sách
    document.addEventListener('click', (e) => {
      if (!(e.target && e.target.closest && e.target.closest('.hr-combobox'))) hideLeaveEmployeeSuggestions();
    });
    // Nhân sự cần — tuyển dụng
    safeOn('btn-add-recruitment', 'click', () => openRecruitmentModal());
    safeOn('btn-close-recruitment', 'click', closeRecruitmentModal);
    safeOn('btn-cancel-recruitment', 'click', closeRecruitmentModal);
    safeOn('recruitment-form', 'submit', handleRecruitmentSubmit);
    // Nhân sự cần tại các vị trí — bảng dữ liệu trung gian
    safeOn('btn-add-posneed', 'click', () => openPositionNeedModal());
    safeOn('btn-close-posneed', 'click', closePositionNeedModal);
    safeOn('btn-cancel-posneed', 'click', closePositionNeedModal);
    safeOn('position-need-form', 'submit', handlePositionNeedSubmit);
    safeOn('btn-sync-posneed', 'click', syncPositionNeedsFromEmployees);
    // ── SƠ ĐỒ BONG BÓNG NHÂN SỰ 3 CẤP (21/10/2026) ────────────────
    // Nội dung thẻ được vẽ lại liên tục ⇒ UỶ NHIỆM sự kiện trên thẻ (không gắn
    // trực tiếp lên từng bong bóng / pill / chip).
    const needCardEl = document.getElementById('hr-posneed-card');
    if (needCardEl) {
      needCardEl.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        const deptBtn = t.closest('[data-hnm-dept]');
        if (deptBtn) { hnmSelectDept(deptBtn.getAttribute('data-hnm-dept')); return; }
        if (t.closest('[data-hnm-back]')) { hnmBack(); return; }
        const toggle = t.closest('[data-hnm-toggle]');
        if (toggle) { hnmTogglePos(toggle.getAttribute('data-hnm-toggle')); return; }
        const modeBtn = t.closest('[data-hnm-mode]');
        if (modeBtn) { hnmToggleMode(modeBtn.getAttribute('data-hnm-mode')); return; }
        const addBtn = t.closest('[data-hnm-add]');
        if (addBtn) { hnmOpenAssign(addBtn.getAttribute('data-hnm-add'), addBtn.getAttribute('data-shift')); return; }
        const boardBtn = t.closest('[data-hnm-board]');
        if (boardBtn) { hnmOpenBoard(boardBtn.getAttribute('data-hnm-board'), boardBtn.getAttribute('data-shift')); return; }
        const addPos = t.closest('[data-hnm-addpos]');
        if (addPos) { hnmAddPosition(addPos.getAttribute('data-hnm-addpos')); return; }
        const dayBtn = t.closest('[data-hnm-day]');
        if (dayBtn) { hnmShiftDay(Number(dayBtn.getAttribute('data-hnm-day')) || 0); return; }
        if (t.closest('[data-hnm-today]')) { hnmToday(); return; }
        const person = t.closest('[data-hnm-person]');
        if (person) { hnmHotPerson(person.getAttribute('data-hnm-person')); return; }
      });
      needCardEl.addEventListener('change', (e) => {
        const t = e.target;
        if (!t) return;
        if (t.id === 'hnm-date') { hnmSetDate(t.value); return; }
        if (t.id === 'hnm-only-short') { hnmSetOnlyShort(t.checked); return; }
        if (t.id === 'hnm-skill-links') { hnmSetSkillLinks(t.checked); return; }
        const needFor = t.getAttribute && t.getAttribute('data-hnm-need');
        if (needFor) hnmSetNeed(needFor, t.value);
      });
      let hnmSearchTimer = 0;
      needCardEl.addEventListener('input', (e) => {
        const t = e.target;
        if (!t || t.id !== 'hnm-search') return;
        clearTimeout(hnmSearchTimer);
        hnmSearchTimer = setTimeout(() => hnmSetSearch(t.value), 180);
      });
    }
    // Đường nối SVG phải vẽ lại khi đổi kích thước / cuộn (toạ độ theo pixel)
    let hnmLinkRaf = 0;
    const redrawNeedLinks = () => {
      if (hnmLinkRaf) return;
      const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (cb => setTimeout(cb, 0));
      hnmLinkRaf = raf(() => { hnmLinkRaf = 0; try { hnmDrawLinks(); } catch (err) {} });
    };
    window.addEventListener('resize', redrawNeedLinks);
    window.addEventListener('scroll', redrawNeedLinks, true);
    // ── Bảng bố trí vị trí theo ngày ──
    safeOn('btn-board-prev', 'click', () => hrBoardShiftDay(-1));
    safeOn('btn-board-next', 'click', () => hrBoardShiftDay(1));
    safeOn('btn-board-today', 'click', hrBoardGoToday);
    safeOn('hr-board-date', 'change', (e) => hrBoardSetDate(e.target.value));
    safeOn('btn-board-shifts', 'click', openShiftModal);
    safeOn('btn-close-board-assign', 'click', closeBoardAssignModal);
    safeOn('btn-cancel-board-assign', 'click', closeBoardAssignModal);
    safeOn('board-assign-form', 'submit', handleBoardAssignSubmit);
    safeOn('btn-close-shift', 'click', closeShiftModal);
    safeOn('btn-cancel-shift', 'click', closeShiftModal);
    safeOn('shift-form', 'submit', handleShiftSubmit);
    // ── Cài Đặt Ca: mốc hiệu lực + ô giờ nghỉ + xem trước giờ HC/TC ──
    safeOn('shift-effective', 'change', () => { try { hrRefreshShiftEffectiveNote(); } catch (e) {} });
    // Xoá 1 bản lịch sử trong modal Cài Đặt Ca (lưu nhầm mốc hiệu lực)
    const shiftHistoryBox = document.getElementById('shift-history');
    if (shiftHistoryBox) shiftHistoryBox.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-shift-del]');
      if (btn) { try { hrDeleteShiftVersion(btn.getAttribute('data-shift-del')); } catch (err) {} }
    });
    const shiftRowsBox = document.getElementById('shift-rows');
    if (shiftRowsBox) {
      shiftRowsBox.addEventListener('input', () => { try { hrRefreshShiftPreviews(); } catch (e) {} });
      shiftRowsBox.addEventListener('change', () => {
        try { hrSyncShiftBreakCells(); hrRefreshShiftPreviews(); } catch (e) {}
      });
    }
    // Gợi ý nhân viên trong modal bố trí (gõ để tìm, ưu tiên kỹ năng)
    const boardSuggestInput = document.getElementById('board-assign-employee');
    const boardSuggestBox = document.getElementById('board-assign-suggest');
    if (boardSuggestInput && boardSuggestBox) {
      boardSuggestInput.addEventListener('input', () => renderBoardAssignSuggestions(boardSuggestInput.value));
      boardSuggestInput.addEventListener('focus', () => renderBoardAssignSuggestions(boardSuggestInput.value));
      boardSuggestBox.addEventListener('mousedown', (e) => {
        const item = e.target && e.target.closest ? e.target.closest('[data-emp-id]') : null;
        if (item) { e.preventDefault(); pickBoardAssignEmployee(item.getAttribute('data-emp-id')); }
      });
      document.addEventListener('click', (e) => {
        if (!(e.target && e.target.closest && e.target.closest('.hr-combobox')) && boardSuggestBox) boardSuggestBox.style.display = 'none';
      });
    }
    // Bấm tab bộ phận trên board (render động → delegate)
    const boardTabs = document.getElementById('hr-board-dept-tabs');
    if (boardTabs) {
      boardTabs.addEventListener('click', (e) => {
        const toggle = e.target && e.target.closest ? e.target.closest('#btn-board-shift-toggle') : null;
        if (toggle) { hrBoardCycleShiftMode(); return; }
        const tab = e.target && e.target.closest ? e.target.closest('[data-board-dept]') : null;
        if (tab) hrBoardSetDept(tab.getAttribute('data-board-dept'));
      });
    }
    // Bộ lọc nhân viên — chỉ vẽ lại BẢNG NHÂN VIÊN (nhanh, không reset bộ lọc)
    safeOn('hr-emp-filter-dept', 'change', renderHrEmployeesTable);
    safeOn('hr-emp-filter-status', 'change', renderHrEmployeesTable);
    safeOn('hr-emp-search', 'input', renderHrEmployeesTable);
    safeOn('hr-recruit-filter-dept', 'change', renderHrRecruitmentTable);
    // Thu gọn / mở rộng các thẻ bảng Nhân Sự (obok lśni thẻ nôi)
    safeOn('btn-toggle-hr-emp', 'click', () => { toggleRateTableCollapse('hr-emp-card'); syncHrMiniActive(); });
    safeOn('btn-toggle-hr-leave', 'click', () => { toggleRateTableCollapse('hr-leave-card'); syncHrMiniActive(); });
    safeOn('btn-toggle-hr-ot', 'click', () => { toggleRateTableCollapse('hr-ot-card'); syncHrMiniActive(); });
    safeOn('btn-toggle-hr-stats', 'click', () => { toggleRateTableCollapse('hr-stats-card'); syncHrMiniActive(); });
    safeOn('btn-toggle-hr-recruit', 'click', () => { toggleRateTableCollapse('hr-recruit-card'); syncHrMiniActive(); });
    safeOn('btn-toggle-hr-posneed', 'click', () => { toggleRateTableCollapse('hr-posneed-card'); syncHrMiniActive(); });
    // Bấm thẻ launcher (dock 3 cấp) → mở bảng chi tiết dạng pop-up modal (nổi lên)
    document.querySelectorAll('.hr-mini-card').forEach(t => {
      t.addEventListener('click', () => {
        // Chọn xong chức năng → dock thu lại chỉ còn nút Home (popup vẫn mở)
        hrDockClose();
        hrOpenCard(t.getAttribute('data-hr-card'));
      });
    });
    // ── DOCK 3 CẤP Nhân Sự: Home (giữa dưới) → 4 nhóm → dải thẻ ──
    safeOn('hr-dock-home', 'click', () => hrDockToggle());
    safeOn('btn-hr-dock-open', 'click', () => { if (hrDockState().level === 0) hrDockToggle(); });
    safeOn('hr-dock-back', 'click', hrDockBack);
    safeOn('hr-dock-close', 'click', hrDockClose);
    // Bấm bong bóng nhóm (ủy quyền — nút nằm trong #hr-dock-groups)
    document.addEventListener('click', (e) => {
      const g = e.target && e.target.closest ? e.target.closest('[data-hr-group]') : null;
      if (!g) return;
      hrDockOpenGroup(g.getAttribute('data-hr-group'));
    });
    // Esc đóng dock — nhưng ưu tiên đóng pop-up chi tiết trước (nếu đang mở)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (hrDockState().level === 0) return;
      const ov = document.getElementById('hr-detail-overlay');
      if (ov && ov.classList.contains('show')) return;
      e.stopPropagation();
      hrDockClose();
    }, true);
    // Đóng bảng chi tiết pop-up: nút Đóng / bấm nền mờ / phím Esc
    safeOn('btn-close-hr-detail', 'click', hrCloseOpenCard);
    const overlay = document.getElementById('hr-detail-overlay');
    if (overlay) {
      overlay.addEventListener('click', (e) => { if (e.target === overlay) hrCloseOpenCard(); });
      overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') hrCloseOpenCard(); });
    }
        // Esc toàn cục khi modal đang mở (dù con trỏ/focus đang ở trong bảng)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('hr-detail-overlay') && document.getElementById('hr-detail-overlay').classList.contains('show')) hrCloseOpenCard();
    });
    // Đổi kích thước cửa sổ → đặt lại đỉnh pop-up đúng dưới header
    window.addEventListener('resize', () => {
      const ov = document.getElementById('hr-detail-overlay');
      if (ov && ov.classList.contains('show') && typeof hrPositionDetailOverlay === 'function') hrPositionDetailOverlay();
    });
    // ── Chấm công & phân vị theo ngày ──
    safeOn('btn-att-prev', 'click', () => hrAttShiftDay(-1));
    safeOn('btn-att-next', 'click', () => hrAttShiftDay(1));
    safeOn('btn-att-today', 'click', () => hrAttGoToday());
    safeOn('hr-att-date', 'change', (e) => hrAttSetDate(e.target.value));
    safeOn('hr-att-filter-dept', 'change', renderHrAttendanceCard);
    // Tìm nhanh nhân viên (tên / mã NV) trên bảng chấm công
    safeOn('hr-att-search', 'input', renderHrAttendanceCard);
    // Đổi Bộ Phận trong modal nhân viên -> lọc lại danh sách vị trí kỹ năng
    safeOn('employee-department', 'change', () => renderEmployeeSkillsBox(collectEmployeeSkills()));
    safeOn('btn-toggle-hr-att', 'click', () => { toggleRateTableCollapse('hr-att-card'); syncHrMiniActive(); });
    // Sửa trực tiếp từng dòng chấm công (đổi trạng thái / ghi chú) — sự kiện 'change'
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el && el.dataset && el.dataset.attEmp && el.dataset.attField === 'status') {
        setAttendanceStatus(el.dataset.attEmp, state.hrAttDate, el.value);
      }
      if (el && el.dataset && el.dataset.attEmp && el.dataset.attField === 'note') {
        setAttendanceNote(el.dataset.attEmp, state.hrAttDate, el.value);
      }
    });
    // Bấm chip vị trí để phân / bỏ phân vị trong ngày (ủy quyền click trong tbody)
    document.addEventListener('click', (e) => {
      const chip = e.target && e.target.closest ? e.target.closest('[data-att-pos]') : null;
      if (chip) toggleAttendancePosition(chip.getAttribute('data-att-emp'), state.hrAttDate, chip.getAttribute('data-att-pos'));
    });
    // ── Thống kê đi làm theo tháng ──
    safeOn('hr-att-month', 'change', (e) => hrAttSetMonth(e.target.value));
    // Bộ lọc bộ phận bảng thống kê đi làm (ID RIÊNG — hr-att-filter-dept là bộ lọc của card Chấm Công) — chỉ thu hẹp bảng
    safeOn('hr-attstats-filter-dept', 'change', renderHrAttendanceStats);
    safeOn('btn-toggle-hr-att-stats', 'click', () => { toggleRateTableCollapse('hr-att-stats-card'); syncHrMiniActive(); });
    safeOn('hr-eval-month', 'change', renderWorkerEvaluation);
    safeOn('hr-eval-filter-dept', 'change', renderWorkerEvaluation);
    safeOn('hr-eval-search', 'input', renderWorkerEvaluation);
    safeOn('btn-hr-eval-reset', 'click', () => {
      const dept = document.getElementById('hr-eval-filter-dept');
      if (dept) dept.value = 'all';
      const search = document.getElementById('hr-eval-search');
      if (search) search.value = '';
      renderWorkerEvaluation();
      if (search) search.focus();
    });
    safeOn('hr-eval-view-table', 'click', () => setWorkerEvaluationView('table'));
    safeOn('hr-eval-view-cards', 'click', () => setWorkerEvaluationView('cards'));
    safeOn('btn-toggle-hr-worker-eval', 'click', () => { toggleRateTableCollapse('hr-worker-eval-card'); syncHrMiniActive(); });
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (!el || !el.dataset || !el.dataset.workerEvalGrade) return;
      setWorkerEvaluationGrade(el.dataset.evalEmployee, el.dataset.evalMonth, el.value);
    });
    document.addEventListener('click', (e) => {
      const assignmentSource = e.target && e.target.closest ? e.target.closest('[data-eval-assignment-date]') : null;
      if (assignmentSource) {
        openWorkerEvaluationAssignmentDate(
          assignmentSource.dataset.evalAssignmentDate,
          assignmentSource.dataset.evalAssignmentDepartment
        );
        return;
      }
      const source = e.target && e.target.closest ? e.target.closest('[data-eval-attendance-source]') : null;
      if (source) openWorkerEvaluationAttendance(source.dataset.evalMonth, source.dataset.evalDepartment);
    });
    // Thẻ bộ phận (TẦNG 1) trong bảng Thống Kê Đi Làm — bấm = lọc bảng cá nhân (tầng 2);
    // bấm lại đúng thẻ đang lọc = về "Tất Cả"
    const attStatsDepts = document.getElementById('hr-att-stats-depts');
    if (attStatsDepts) {
      attStatsDepts.addEventListener('click', (e) => {
        const card = e.target && e.target.closest ? e.target.closest('[data-attstats-dept]') : null;
        if (!card) return;
        const sel = document.getElementById('hr-attstats-filter-dept');
        const dept = card.getAttribute('data-attstats-dept');
        if (sel) sel.value = (sel.value === dept) ? 'all' : dept;
        renderHrAttendanceStats();
      });
    }
    // ── KÉO CHUỘT GIỮ + KÉO NGANG BẢNG BỐ TRÍ (10/10/2026) ──
    // Giữ chuột trên NỀN board rồi rê trái/phải để cuộn ngang khi nhiều vị trí.
    // KHÔNG bắt đầu kéo khi chuột nằm trên ô người (.slot — đang draggable để
    // chuyển vị trí) hay nút/input/select/link — không phá kéo-thả + bấm hiện có.
    (() => {
      const board = document.getElementById('hr-board');
      if (!board || board.dataset.dragScrollWired === '1') return;
      board.dataset.dragScrollWired = '1';
      let startX = 0, startLeft = 0, dragging = false, moved = false;
      board.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return; // cảm ứng: native scroll đã có
        if (e.button !== 0) return;            // chỉ chuột trái
        const t = e.target;
        if (t && t.closest && t.closest('.slot, button, input, select, a')) return;
        dragging = true; moved = false;
        startX = e.clientX;
        startLeft = board.scrollLeft;
        try { if (board.setPointerCapture && e.pointerId !== undefined) board.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
      });
      board.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) < 6) return; // ngưỡng 6px — không lẫn thao tác bấm
        moved = true;
        board.classList.add('is-drag-scrolling');
        board.scrollLeft = startLeft - dx;
        e.preventDefault();
      });
      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        board.classList.remove('is-drag-scrolling');
      };
      board.addEventListener('pointerup', endDrag);
      board.addEventListener('pointercancel', endDrag);
      board.addEventListener('pointerleave', endDrag);
      // Sau khi kéo, chặn click tiếp theo (đang ở pha capture) khỏi gây bấm nhầm
      board.addEventListener('click', (e) => {
        if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; }
      }, true);
    })();
    // ── Vị trí làm việc & kỹ năng ──
    safeOn('btn-add-position', 'click', () => openPositionModal());
    safeOn('btn-sync-skills', 'click', syncSkillsFromAssignments);
    safeOn('btn-close-position', 'click', closePositionModal);
    safeOn('btn-cancel-position', 'click', closePositionModal);
    safeOn('position-form', 'submit', handlePositionSubmit);
    safeOn('btn-toggle-hr-pos', 'click', () => { toggleRateTableCollapse('hr-pos-card'); syncHrMiniActive(); });
    // ── Giờ máy chấm công (nạp Excel + đối chiếu) ──
    safeOn('btn-import-checkins', 'click', openCheckinImportModal);
    safeOn('btn-close-checkin-import', 'click', closeCheckinImportModal);
    safeOn('btn-cancel-checkin-import', 'click', closeCheckinImportModal);
    safeOn('checkin-import-file', 'change', handleCheckinImportFile);
    safeOn('btn-do-checkin-import', 'click', doCheckinImport);
    safeOn('btn-apply-all-checkins', 'click', () => openCiBulkModal('apply'));
    safeOn('btn-delete-checkins-all', 'click', () => openCiBulkModal('delete'));
    safeOn('ci-bulk-form', 'submit', ciBulkSubmit);
    safeOn('btn-close-ci-bulk', 'click', closeCiBulkModal);
    safeOn('btn-cancel-ci-bulk', 'click', closeCiBulkModal);
    // ── XỬ LÝ DÒNG CÔNG (thay nút "Xác Nhận" cũ — 20/10/2026) ──
    safeOn('ci-pay-form', 'submit', ciPaySubmit);
    safeOn('ci-pay-action', 'change', syncCiPayForm);
    safeOn('btn-close-ci-pay', 'click', closeCiPayModal);
    safeOn('btn-cancel-ci-pay', 'click', closeCiPayModal);
    (() => {
      const ov = document.getElementById('modal-ci-pay');
      if (!ov) return;
      ov.addEventListener('click', (e) => { if (e.target === ov) closeCiPayModal(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCiPayModal(); });
    })();
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-ci-pay],[data-ci-pay-approve],[data-ci-pay-reject]') : null;
      if (!btn) return;
      const emp = btn.getAttribute('data-ci-emp') || '';
      const date = btn.getAttribute('data-ci-date') || '';
      if (!emp || !date) return;
      if (btn.hasAttribute('data-ci-pay')) { openCiPayModal(emp, date); return; }
      if (btn.hasAttribute('data-ci-pay-approve')) { payApproveRow(emp, date); return; }
      const why = (typeof prompt === 'function') ? (prompt('Lý do TỪ CHỐI dòng công này (không bắt buộc):', '') || '') : '';
      payRejectRow(emp, date, why);
    });
    // ── CHỐT CÔNG LƯƠNG THEO THÁNG (20/10/2026) ──
    safeOn('hr-pay-month', 'change', renderHrPayCard);
    safeOn('btn-pay-prepare', 'click', () => openPayLockModal('prepare'));
    safeOn('btn-pay-approve', 'click', () => openPayLockModal('approve'));
    safeOn('btn-pay-reopen', 'click', () => openPayLockModal('reopen'));
    safeOn('pay-lock-form', 'submit', payLockSubmit);
    safeOn('btn-close-pay-lock', 'click', closePayLockModal);
    safeOn('btn-cancel-pay-lock', 'click', closePayLockModal);
    safeOn('btn-toggle-hr-pay', 'click', () => { toggleRateTableCollapse('hr-pay-card'); syncHrMiniActive(); });
    (() => {
      const ov = document.getElementById('modal-pay-lock');
      if (!ov) return;
      ov.addEventListener('click', (e) => { if (e.target === ov) closePayLockModal(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePayLockModal(); });
    })();
    // ── IN PHIẾU CÔNG + ĐÁNH DẤU ĐÃ THU PHIẾU GIẤY ──
    safeOn('btn-pay-print', 'click', openPayPrintModal);
    safeOn('btn-close-pay-print', 'click', closePayPrintModal);
    safeOn('btn-pay-print-do', 'click', doPayPrint);
    safeOn('btn-pay-print-reload', 'click', () => {
      renderPayPrintPreview((document.getElementById('pay-print-month') || {}).value || '');
    });
    (() => {
      const ov = document.getElementById('modal-pay-print');
      if (!ov) return;
      ov.addEventListener('click', (e) => { if (e.target === ov) closePayPrintModal(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePayPrintModal(); });
    })();
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-pay-paper]') : null;
      if (!btn) return;
      const emp = btn.getAttribute('data-pay-paper') || '';
      if (!emp) return;
      const on = String(btn.textContent || '').indexOf('Đã thu') === -1;
      payMarkPaperSigned(emp, on);
    });
    (() => {
      const ov = document.getElementById('modal-ci-bulk');
      if (!ov) return;
      ov.addEventListener('click', (e) => { if (e.target === ov) closeCiBulkModal(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCiBulkModal(); });
    })();
    safeOn('btn-toggle-hr-ci', 'click', () => { toggleRateTableCollapse('hr-ci-card'); syncHrMiniActive(); });
    // ── ĐỐI CHIẾU BỐ TRÍ ↔ MÁY CHẤM CÔNG: bộ lọc kỳ / bộ phận / tìm nhanh ──
    safeOn('hr-ci-month', 'change', (e) => { ciSaveUi({ month: e.target.value, mode: 'month' }); renderHrCheckinTable(); });
    safeOn('hr-ci-day', 'change', (e) => ciOnDayInput(e.target.value));
    safeOn('btn-ci-prev', 'click', () => ciShiftPeriod(-1));
    safeOn('btn-ci-next', 'click', () => ciShiftPeriod(1));
    safeOn('btn-ci-today', 'click', ciGoToday);
    // ── KỲ NGÀY/TUẦN/THÁNG + CHÍP LỌC + ĐIỀU HƯỚNG NGƯỢC (21/10/2026) ──
    document.addEventListener('click', (e) => {
      const t = e.target;
      const closest = (sel) => (t && t.closest) ? t.closest(sel) : null;
      const modeBtn = closest('[data-ci-mode]');
      if (modeBtn) { ciSetPeriodMode(modeBtn.getAttribute('data-ci-mode')); return; }
      const chipBtn = closest('[data-ci-chip]');
      if (chipBtn) { ciOnChipClick(chipBtn.getAttribute('data-ci-chip')); return; }
      const dayBtn = closest('[data-ci-goto-day]');
      if (dayBtn) { ciGotoDay(dayBtn.getAttribute('data-ci-goto-day')); return; }
      const nameBtn = closest('[data-ci-emp].ci-cell-link:not([data-ci-open-pay])');
      if (nameBtn) { ciFilterByEmployee(nameBtn.getAttribute('data-ci-emp')); return; }
      const payBtn = closest('[data-ci-open-pay]');
      if (payBtn) { openCiPayModal(payBtn.getAttribute('data-ci-emp'), payBtn.getAttribute('data-ci-date')); }
    });
    safeOn('hr-ci-filter-dept', 'change', (e) => { ciSaveUi({ dept: e.target.value }); renderHrCheckinTable(); });
    safeOn('hr-ci-search', 'input', renderHrCheckinTable);
    safeOn('hr-ci-only-issues', 'change', () => { ciSaveUi({ chip: '' }); renderHrCheckinTable(); });
    safeOn('hr-ci-show-leave', 'change', renderHrCheckinTable);
    safeOn('hr-ci-only-anomaly', 'change', () => { ciSaveUi({ chip: '' }); renderHrCheckinTable(); });
    // ── Điền giờ kết thúc thực tế (xem trước rồi mới ghi vào Bảng bố trí) ──
    safeOn('btn-ci-endfill', 'click', openCiEndfillModal);
    safeOn('btn-close-ci-endfill', 'click', closeCiEndfillModal);
    safeOn('btn-ci-endfill-cancel', 'click', closeCiEndfillModal);
    safeOn('ci-endfill-from', 'change', renderCiEndfillList);
    safeOn('ci-endfill-to', 'change', renderCiEndfillList);
    safeOn('ci-endfill-round', 'change', renderCiEndfillList);
    safeOn('btn-ci-endfill-apply', 'click', applyCiEndfill);
    (() => {
      const ov = document.getElementById('modal-ci-endfill');
      if (!ov) return;
      ov.addEventListener('click', (e) => { if (e.target === ov) closeCiEndfillModal(); });
      ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCiEndfillModal(); });
    })();
    // Xác nhận / bỏ xác nhận dòng đối chiếu (ủy quyền click trong bảng)
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-ci-ack],[data-ci-unack]') : null;
      if (!btn) return;
      const emp = btn.getAttribute('data-ci-emp') || '';
      const date = btn.getAttribute('data-ci-date') || '';
      if (!emp || !date) return;
      if (btn.hasAttribute('data-ci-unack')) ciUnackDay(emp, date);
      else ciAckDay(emp, date);
    });

    // ── Biểu đồ Kế hoạch vs Thực tế nguyên liệu theo ngày ──
    safeOn('mpc-week-filter', 'change', (e) => {
      state.materialPlanChartWeek = e.target.value;
      state.materialPlanChartWinStart = null; // đổi tuần → về đầu tuần
      renderMaterialPlanChart();
    });
    safeOn('mpc-week-prev', 'click', () => shiftMaterialPlanChartWeek(-1));
    safeOn('mpc-week-next', 'click', () => shiftMaterialPlanChartWeek(1));
    // Thẻ Nguyên liệu Dashboard: nút TÊN THẺ đổi chế độ + bộ lọc kỳ Tổng Nhập Mua
    safeOn('mpc-mode-toggle', 'click', toggleMpView);
    safeOn('mp-totals-prev', 'click', () => shiftMpTotalsPeriod(-1));
    safeOn('mp-totals-next', 'click', () => shiftMpTotalsPeriod(1));
    safeOn('mp-totals-period', 'change', (e) => setMpTotalsPeriod(e.target.value));
    (() => {
      // Ủy quyền click cho các nút chọn kỳ [data-mp-pmode] (Tuần / Tháng / Năm)
      const bar = document.getElementById('mp-totals');
      if (!bar || !bar.addEventListener) return;
      bar.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-mp-pmode]') : null;
        if (!btn) return;
        setMpTotalsMode(btn.getAttribute('data-mp-pmode'));
      });
    })();
    safeOn('btn-close-material', 'click', closeMaterialModal);
    safeOn('btn-cancel-material', 'click', closeMaterialModal);
    safeOn('material-form', 'submit', handleMaterialSubmit);
    // Trọng lượng tự động = đầu vào − đầu ra; Thành tiền = trọng lượng × đơn giá
    safeOn('material-input', 'input', updateMaterialWeight);
    safeOn('material-output', 'input', updateMaterialWeight);
    safeOn('material-unit-price', 'input', updateMaterialWeight);
    // Hình ảnh
    safeOn('material-images', 'change', handleMaterialImageSelect);
    // Lightbox
    safeOn('btn-close-material-photo', 'click', closeMaterialPhotoModal);
    safeOn('material-photo-prev', 'click', () => materialPhotoNav(-1));
    safeOn('material-photo-next', 'click', () => materialPhotoNav(1));
    // Gợi ý loại nguyên liệu: CHỈ các loại ĐÃ NHẬP trong nhật ký (bỏ gợi ý cứng)
    refreshMaterialTypeSuggestions();
    // Gợi ý nhà cung cấp: lấy từ các lần nhập trước
    const supDl = document.getElementById('material-supplier-suggestions');
    if (supDl) {
      const sups = [...new Set((state.materialRecords || []).map(r => (r.supplier || '').trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'vi'));
      supDl.innerHTML = sups.map(s => `<option value="${escapeHTML(s)}">`).join('');
    }

    // ── LỊCH SỬ SỬA ĐỔI (modal — chỉ Admin mới xem được) ──
    safeOn('btn-history-kanban',    'click', () => openHistoryModal('kanban', x2OpenCardHistoryDomain())); // mở đúng vùng của THẺ đang mở
    // ── THẺ TRUY XUẤT ĐẦU VÀO → ĐẦU RA (Vùng Nâng Cao — js/trace.js) ──
    // Nút chế độ kỳ (Tuần/Tháng/Năm) · ‹ › nhảy kỳ · ô chọn mã ván.
    safeOn('trace-prev',    'click', () => shiftTracePeriod(-1));
    safeOn('trace-next',    'click', () => shiftTracePeriod(1));
    safeOn('trace-detail-toggle', 'click', toggleTraceDetail); // ẩn/hiện chi tiết từng công đoạn
    safeOn('trace-product', 'change', () => {
      const sel = document.getElementById('trace-product');
      if (sel) setTraceProduct(sel.value);
    });
    const traceCard = document.getElementById('trace-card');
    if (traceCard) {
      traceCard.addEventListener('click', (e) => {
        const t = e.target;
        // Ô KPI "Kg tươi / 1 thanh nan" → mở/đóng PANEL NỔI theo cỡ thanh
        if (t && t.closest && t.closest('#' + TRACE_SIZE_BTN_ID)) { toggleTraceSizePanel(); return; }
        if (t && t.closest && t.closest('#trace-size-close')) { closeTraceSizePanel(); return; }
        const btn = t && t.closest ? t.closest('[data-trace-mode]') : null;
        if (btn) setTraceMode(btn.getAttribute('data-trace-mode'));
      });
      // Ô tìm nhanh trong panel (uỷ nhiệm input — panel vẽ lại mỗi lần đổi kỳ)
      traceCard.addEventListener('input', (e) => {
        const t = e.target;
        if (t && t.id === 'trace-size-search') setTraceSizeQuery(t.value);
      });
    }
    // PANEL NỔI: bấm RA NGOÀI thì tự đóng; cuộn bất kỳ vùng nào / đổi cỡ màn
    // hình thì NEO LẠI theo nút (giống dropdown nổi của thẻ Xưởng 2).
    document.addEventListener('click', (e) => {
      if (!traceSizePanelOpen()) return;
      const t = e.target;
      if (t && t.closest && (t.closest('#' + TRACE_SIZE_PANEL_ID) || t.closest('#' + TRACE_SIZE_BTN_ID))) return;
      closeTraceSizePanel();
    });
    window.addEventListener('scroll', positionTraceSizePanel, true);
    window.addEventListener('resize', positionTraceSizePanel);
    // Esc: đóng panel nổi theo cỡ thanh trước (nhẹ nhất, đang trên cùng)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !traceSizePanelOpen()) return;
      closeTraceSizePanel();
    });
    // ── THẺ TỔNG HỢP CÔNG SUẤT & HIỆU SUẤT (đầu tab Tổng Quan — js/capacity.js) ──
    // Nút tên = đổi Xưởng 2 ⇄ Xưởng 1 · Tuần⇄Tháng + ô chọn tháng = đổi KỲ xem ·
    // ‹ › = nhảy 1 kỳ (tự xổ tầng công đoạn) · In báo cáo (thông tin chung mọi
    // bộ phận) · nút Thu gọn · click ủy quyền: dòng kỳ → xổ công đoạn, dòng
    // công đoạn → xổ từng ngày, nút "Mở thẻ" → sang tab Công Đoạn + mở thẻ.
    safeOn('cap-mode-week',        'click', () => setCapacityMode('week'));
    safeOn('cap-mode-month',       'click', () => setCapacityMode('month'));
    safeOn('cap-month',            'change', () => {
      const inp = document.getElementById('cap-month');
      if (inp) setCapacityMonth(inp.value);
    });
    safeOn('capacity-week-prev',   'click', () => shiftCapacityWeek(-1));
    safeOn('capacity-week-next',   'click', () => shiftCapacityWeek(1));
    safeOn('btn-cap-print',        'click', printCapacityReport);
    safeOn('btn-toggle-capacity',  'click', toggleCapacityCollapse);
    safeOn('btn-close-cap-eff-detail', 'click', closeCapacityEfficiencyDetail);
    safeOn('btn-cap-eff-detail-ok',    'click', closeCapacityEfficiencyDetail);
    safeOn('modal-cap-eff-detail', 'click', (e) => {
      if (e.target === e.currentTarget) closeCapacityEfficiencyDetail();
    });
    const capEffOverlay = document.getElementById('modal-cap-eff-detail');
    if (capEffOverlay) {
      capEffOverlay.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeCapacityEfficiencyDetail();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const overlay = document.getElementById('modal-cap-eff-detail');
      if (overlay && overlay.classList.contains('show')) closeCapacityEfficiencyDetail();
    });
    const capCard = document.getElementById('capacity-card');
    if (capCard) {
      capCard.addEventListener('click', (e) => {
        const t = e.target;
        const stageExplain = t && t.closest ? t.closest('[data-cap-eff-explain-stage]') : null;
        if (stageExplain) {
          openCapacityEfficiencyDetail(stageExplain.getAttribute('data-cap-eff-explain-stage') || '');
          return;
        }
        const explain = t && t.closest ? t.closest('[data-cap-eff-explain]') : null;
        if (explain) { openCapacityEfficiencyDetail(); return; }
        const workshopBtn = t && t.closest ? t.closest('[data-cap-workshop]') : null;
        if (workshopBtn) {
          setCapacityWorkshop(workshopBtn.getAttribute('data-cap-workshop'));
          return;
        }
        // Nút chuyển CHẾ ĐỘ xem: "Biểu đồ" (trực quan) ⇄ "Bảng dữ liệu" (3 tầng)
        const viewBtn = t && t.closest ? t.closest('[data-cap-view]') : null;
        if (viewBtn) { setCapacityView(viewBtn.getAttribute('data-cap-view')); return; }
        const openBtn = t && t.closest ? t.closest('[data-cap-open-card]') : null;
        if (openBtn) {
          switchView('kanban-view'); // thẻ công đoạn nằm ở tab Công Đoạn — chuyển tab rồi mở pop-up
          x2OpenCard(openBtn.getAttribute('data-cap-open-card'));
          return;
        }
        // CẢNH BÁO DỮ LIỆU QUÁ HẠN: chip trên thanh công cụ → mở rộng thẻ +
        // mở panel chi tiết; bấm tiêu đề banner → bật/tắt panel
        const staleChip = t && t.closest ? t.closest('#cap-stale-chip') : null;
        if (staleChip) { toggleCapStale(true); return; }
        const staleHead = t && t.closest ? t.closest('#cap-stale-toggle') : null;
        if (staleHead) { toggleCapStale(); return; }
        // Chế độ "Biểu đồ": bấm 1 HÀNG thang xếp hạng → chọn công đoạn và vẽ
        // biểu đồ 8 kỳ của công đoạn đó (bản đồ nhiệt đã gỡ 21/10/2026)
        const rankRow = t && t.closest ? t.closest('[data-cap-rank]') : null;
        if (rankRow) { selectCapacityStage(rankRow.getAttribute('data-cap-rank')); return; }
        const stageRow = t && t.closest ? t.closest('[data-cap-stage-row]') : null;
        if (stageRow) { toggleCapacityStageDays(stageRow.getAttribute('data-cap-stage-row')); return; }
        const weekRow = t && t.closest ? t.closest('[data-cap-week-row]') : null;
        if (weekRow) toggleCapacityWeekOpen(weekRow.getAttribute('data-cap-week-row'));
      });
      capCard.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const trigger = e.target && e.target.closest
          ? e.target.closest('[data-cap-eff-explain]')
          : null;
        if (!trigger || trigger.tagName === 'BUTTON') return;
        e.preventDefault();
        openCapacityEfficiencyDetail();
      });
    }

    safeOn('btn-history-planning',  'click', () => openHistoryModal('planning'));
    
    safeOn('btn-history-materials', 'click', () => openHistoryModal('materials'));
    safeOn('btn-history-qc',        'click', () => openHistoryModal('qc'));
    safeOn('btn-history-hr',        'click', () => openHistoryModal('hr'));
    safeOn('btn-history-dashboard', 'click', () => openHistoryModal('dashboard'));
    safeOn('btn-close-history',     'click', closeHistoryModal);
    safeOn('btn-cancel-history',    'click', closeHistoryModal);
    safeOn('history-tab-filter',    'change', (e) => setHistoryTabFilter(e.target.value));
    safeOn('history-user-filter',   'change', (e) => setHistoryUserFilter(e.target.value));
    safeOn('history-domain-filter', 'change', (e) => setHistoryDomainFilter(e.target.value));
    safeOn('btn-clear-history',     'click', clearHistory);

    // Click ủy quyền trong tab Nguyên Liệu: đổi tab vị trí, sửa/xóa bản ghi,
    // mở lightbox ảnh, xóa ảnh xem trước trong form
    document.addEventListener('click', (e) => {
      // Bộ lọc thời gian thẻ KPI: Tất Cả / Tuần này / Tháng này / Năm này
      const kpiBtn = e.target.closest('[data-mat-kpi-period]');
      if (kpiBtn) {
        state.materialKpiPeriod = kpiBtn.getAttribute('data-mat-kpi-period');
        renderMaterialView();
        return;
      }
      const locBtn = e.target.closest('[data-mat-loc]');
      if (locBtn) {
        state.materialActiveLoc = locBtn.getAttribute('data-mat-loc');
        renderMaterialView();
        return;
      }
      const editBtn = e.target.closest('[data-mat-edit]');
      if (editBtn) { openMaterialModal(editBtn.getAttribute('data-mat-edit')); return; }
      const delBtn = e.target.closest('[data-mat-delete]');
      if (delBtn) { deleteMaterial(delBtn.getAttribute('data-mat-delete')); return; }
      // Nhà cung cấp: sửa / xóa dòng trong bảng + chip "Khai báo nhanh" tên cũ
      const supEditBtn = e.target.closest('[data-sup-edit]');
      if (supEditBtn) { openSupplierModal(supEditBtn.getAttribute('data-sup-edit')); return; }
      const supDelBtn = e.target.closest('[data-sup-delete]');
      if (supDelBtn) { deleteSupplier(supDelBtn.getAttribute('data-sup-delete')); return; }
      const supQuickBtn = e.target.closest('[data-sup-quick]');
      if (supQuickBtn) { openSupplierModal(null, supQuickBtn.getAttribute('data-sup-quick')); return; }
      const photoEl = e.target.closest('[data-mat-photo]');
      if (photoEl) {
        openMaterialPhotoModal(photoEl.getAttribute('data-mat-photo'), parseInt(photoEl.getAttribute('data-mat-photo-idx'), 10) || 0);
        return;
      }
      const rmBtn = e.target.closest('[data-mat-remove-img]');
      if (rmBtn) {
        const idx = parseInt(rmBtn.getAttribute('data-mat-remove-img'), 10);
        if (!isNaN(idx) && Array.isArray(state.materialFormImages)) {
          state.materialFormImages.splice(idx, 1);
          renderMaterialImagePreviews();
        }
      }
    });

    // ── XƯỞNG 2 (tab Công Đoạn): thẻ launcher các vị trí công đoạn ──
    // Bấm thẻ mini → mở bảng chi tiết dạng pop-up nổi lên (giống thẻ Nhân Sự)
    document.querySelectorAll('.x2-mini-card').forEach(t => {
      t.addEventListener('click', () => x2OpenCard(t.getAttribute('data-x2-card')));
    });
    // Đóng pop-up: nút Đóng / bấm nền mờ / phím Esc
    const closeX2Detail = () => { x2CloseOpenCard(); };
    safeOn('btn-close-x2-detail', 'click', closeX2Detail);
    const x2Overlay = document.getElementById('x2-detail-overlay');
    // Thứ tự Esc (giống quy tắc của thẻ QC): ① popup ĐỊNH MỨC đang mở → đóng nó
    // ② dropdown nổi (Bào Tinh/Bullig) đang mở → đóng nó ③ mới đóng pop-up thẻ.
    const escX2Priority = () => {
      // ⓪ Ưu tiên POPUP CHI TIẾT NGÀY BỐC LUỒNG đang mở
      const blgDayPop = document.getElementById('modal-x2-blg-day');
      if (blgDayPop && blgDayPop.classList.contains('show')) { closeX2BoluongDayModal(); return true; }
      // ⓪ Ưu tiên POPUP CHI TIẾT NGÀY CẮT/CHỌN đang mở
      const cutDayPop = document.getElementById('modal-x2-cut-day');
      if (cutDayPop && cutDayPop.classList.contains('show')) { closeX2CutDayModal(); return true; }
      // ⓪ Ưu tiên POPUP CHI TIẾT NGÀY BỔ ỐNG đang mở
      const boOngDayPop = document.getElementById('modal-x2-bo-ong-day');
      if (boOngDayPop && boOngDayPop.classList.contains('show')) { closeX2BoOngDayModal(); return true; }
      // ⓪ Ưu tiên POPUP NHẬP LIỆU SẤY SINH (2 nút to) đang mở
      const x1SsPop = document.getElementById('modal-x1-ss-input');
      if (x1SsPop && x1SsPop.classList.contains('show')) { x1SsCloseInputModal(); return true; }
      // ⓪ Ưu tiên MODAL CHI TIẾT CẢNH BÁO TỒN KHO (mở từ chip ⚠ trên thanh tồn)
      const warnPop = document.getElementById('modal-kho-warn');
      if (warnPop && warnPop.classList.contains('show')) { closeKhoWarnModal(); return true; }
      // ① Ưu tiên popup ĐỊNH MỨC XƯỞNG 1 (modal-x1-rate) nếu đang mở
      const x1Pop = document.getElementById('modal-x1-rate');
      if (x1Pop && x1Pop.classList.contains('show')) { closeX1RatePopup(); return true; }
      const openPop = Object.values(X2_RATE_POPUPS)
        .find(id => { const m = document.getElementById(id); return m && m.classList.contains('show'); });
      if (openPop) { closeX2RatePopup(openPop); return true; }
      const openFl = [
        ['x2-btinh-picker', 'x2-btinh-picker-btn'],
        ['x2-btinh-bt-in-picker', 'x2-btinh-bt-in-btn'],
        ['x2-btinh-bt-out-picker', 'x2-btinh-bt-out-btn'],
        ['x2-bl-gc-picker', 'x2-bl-gc-btn'],
        ['x2-blg-tickets-sheet', 'x2-blg-tickets-btn'],
        ['x2-cut-tickets-sheet', 'x2-cut-tickets-btn']
      ].find(([p]) => { const el = document.getElementById(p); return el && !el.hidden; });
      if (openFl) { x2FloatHideAll(); return true; }
      return false;
    };
    if (x2Overlay) {
      x2Overlay.addEventListener('click', (e) => { if (e.target === x2Overlay) closeX2Detail(); });
      x2Overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !escX2Priority()) closeX2Detail(); });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!document.getElementById('x2-detail-overlay')?.classList.contains('show')) return;
      if (!escX2Priority()) closeX2Detail();
    });
    // Đổi kích thước cửa sổ → đặt lại đỉnh pop-up đúng dưới header
    window.addEventListener('resize', () => {
      const ov = document.getElementById('x2-detail-overlay');
      if (ov && ov.classList.contains('show')) x2PositionDetailOverlay();
    });
    // Form cắt/chọn: đổi nguyên liệu → mặc định ngày theo lô; submit → lưu.
    // (Nút "Ghi Cắt/Chọn" ở header đã BỎ — form luôn hiển thị sẵn;
    //  Người cắt + Thời gian + Số giờ cắt TỰ ĐỘNG từ Bảng bố trí Nhân Sự)
    safeOn('btn-cancel-x2-cut', 'click', () => resetXuong2CutForm());
    safeOn('x2-cut-date', 'change', () => syncX2ShiftField('x2-cut-shift', 'Xưởng 2', (document.getElementById('x2-cut-date') || {}).value || '', isCutSelectPos));
    safeOn('x2-cut-material', 'change', updateXuong2CutLinked);
    safeOn('x2-cut-form', 'submit', handleXuong2CutSubmit);
    // ── SỔ NHÓM: 2 LOẠI ĐẦU VÀO + PHIẾU CÂN + SỐ XE (18/10/2026) ──
    safeOn('x2-cut-kind-cart', 'click', () => setX2CutInputKind('cart'));
    safeOn('x2-cut-kind-ong', 'click', () => setX2CutInputKind('ong'));
    ['x2-cut-carts', 'x2-cut-kg-cart', 'x2-cut-ongluong', 'x2-cut-ongloi', 'x2-cut-matluong'].forEach(id =>
      safeOn(id, 'input', () => renderX2CutCalc()));
    safeOn('x2-cut-reject-route', 'change', () => renderX2CutCalc());
    bindX2TicketPicker('x2-cut-tickets', onX2CutTicketToggle, onX2CutTicketKg);
    // Nút mở/đóng SHEET chọn phiếu cân (dropdown desktop / bottom-sheet điện thoại)
    safeOn('x2-cut-tickets-btn', 'click', () => toggleX2TicketSheet('cut'));
    safeOn('x2-cut-tickets-close', 'click', () => closeX2TicketSheet('cut'));
    // Lịch sử cắt/chọn: chuyển tháng + popup chi tiết ngày
    safeOn('btn-x2-cut-month-prev', 'click', () => shiftX2CutMonth(-1));
    safeOn('btn-x2-cut-month-next', 'click', () => shiftX2CutMonth(1));
    safeOn('btn-close-x2-cut-day', 'click', () => closeX2CutDayModal());
    const cutDayModal = document.getElementById('modal-x2-cut-day');
    if (cutDayModal) {
      cutDayModal.addEventListener('click', (e) => { if (e.target === cutDayModal) closeX2CutDayModal(); });
      cutDayModal.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          // Chỉ đóng popup ngày — chặn sự kiện nổi lên document để không đóng luôn thẻ Xưởng 2
          e.stopPropagation();
          if (typeof e.preventDefault === 'function') e.preventDefault();
          closeX2CutDayModal();
          return;
        }
        stageDayModalTrapTab(cutDayModal, e);
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.getElementById('modal-x2-cut-day');
      if (m && m.classList.contains('show')) closeX2CutDayModal();
    });
    // ── Vị trí BỐC LUỒNG (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // SỔ NHÓM: chọn NHIỀU phiếu cân + Số xe + KL/xe (ô số tối đa 6 chữ số).
    safeOn('x2-blg-carts', 'input', () => renderX2BoluongCalc());
    safeOn('x2-blg-kg-cart', 'input', () => renderX2BoluongCalc());
    bindX2TicketPicker('x2-blg-tickets', onX2BoluongTicketToggle, onX2BoluongTicketKg);
    safeOn('x2-blg-tickets-btn', 'click', () => toggleX2TicketSheet('boluong'));
    safeOn('x2-blg-tickets-close', 'click', () => closeX2TicketSheet('boluong'));
    safeOn('btn-cancel-x2-blg', 'click', () => resetXuong2BoluongForm());
    safeOn('x2-blg-date', 'change', () => syncX2ShiftField('x2-blg-shift', 'Xưởng 2', (document.getElementById('x2-blg-date') || {}).value || '', isBocLuongPos));
    safeOn('x2-blg-material', 'change', updateXuong2BoluongLinked);
    safeOn('x2-blg-form', 'submit', handleXuong2BoluongSubmit);
    // Lịch sử bốc luồng: chuyển tháng + popup chi tiết ngày + lưu Định mức công suất
    safeOn('btn-x2-blg-month-prev', 'click', () => shiftX2BoluongMonth(-1));
    safeOn('btn-x2-blg-month-next', 'click', () => shiftX2BoluongMonth(1));
    safeOn('btn-close-x2-blg-day', 'click', () => closeX2BoluongDayModal());
    const blgDayModal = document.getElementById('modal-x2-blg-day');
    if (blgDayModal) {
      blgDayModal.addEventListener('click', (e) => { if (e.target === blgDayModal) closeX2BoluongDayModal(); });
      blgDayModal.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          // Chỉ đóng popup ngày — chặn sự kiện nổi lên document để không đóng luôn thẻ Xưởng 2
          e.stopPropagation();
          if (typeof e.preventDefault === 'function') e.preventDefault();
          closeX2BoluongDayModal();
          return;
        }
        // Giữ Tab trong phạm vi hộp thoại (focus trap đơn giản)
        if (e.key === 'Tab' && typeof blgDayModal.querySelectorAll === 'function') {
          const focusables = Array.from(blgDayModal.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )).filter(el => el && el.offsetParent !== null);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = document.activeElement;
          if (e.shiftKey && (active === first || !blgDayModal.contains(active))) {
            e.preventDefault(); last.focus();
          } else if (!e.shiftKey && (active === last || !blgDayModal.contains(active))) {
            e.preventDefault(); first.focus();
          }
        }
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.getElementById('modal-x2-blg-day');
      if (m && m.classList.contains('show')) closeX2BoluongDayModal();
    });
    safeOn('btn-x2-blg-rate-save', 'click', handleX2BoluongRateSave);
    safeOn('x2-blg-rate-month', 'change', renderX2BoluongRateBar); // đổi tháng → nạp định mức đã đặt
    // ── THẺ HỖ TRỢ + CÔNG ĐOẠN LẺ (Xưởng 2 — công việc phát sinh) ──
    // Form: Ngày → đổ danh sách NGƯỜI TỪ BỐ TRÍ THEO NGÀY (tab Nhân Sự) ·
    // chọn nhiều người · nội dung/mô tả điền tay → submit lưu
    safeOn('x2-ht-form', 'submit', handleXuong2HoTroSubmit);
    safeOn('btn-cancel-x2-ht', 'click', () => resetXuong2HoTroForm());
    safeOn('x2-ht-date', 'change', () => fillXuong2HoTroWorkers([])); // đổi ngày → đổ lại danh sách người (bỏ lựa chọn cũ)
    safeOn('x2-ht-workers', 'change', updateXuong2HoTroCalc);         // chọn/bỏ người → cập nhật ô giờ tự tính
    safeOn('btn-x2-ht-pick-all', 'click', hoTroPickAll);
    safeOn('btn-x2-ht-pick-none', 'click', hoTroPickNone);
    safeOn('btn-toggle-x2ht-table', 'click', toggleX2HoTroTable);     // thu gọn bảng lịch sử
    // Bảng lịch sử (nhóm theo ngày): thu gọn / mở rộng + lưu Định mức công suất
    safeOn('btn-toggle-x2cut-table', 'click', toggleX2CutTable);
    safeOn('btn-x2-rate-save', 'click', handleX2CapRateSave);
    // ═══ XƯỞNG 1 — CÔNG TẮC CHUYỂN XƯỞNG + 3 THẺ CÔNG ĐOẠN ═══
    // Nút XƯỞNG 1 / XƯỞNG 2 ở đầu tab Công Đoạn SX
    safeOn('stage-ws-x2', 'click', () => setStageWs('x2'));
    safeOn('stage-ws-x1', 'click', () => setStageWs('x1'));
    // ── KẾ HOẠCH XUẤT NAN XƯỞNG 1: xem 1 tuần/tháng/năm ──
    safeOn('x1-nan-plan-year', 'change', x1NanPlanSetYear);
    safeOn('x1-nan-plan-prev', 'click', () => x1NanPlanShiftPeriod(-1));
    safeOn('x1-nan-plan-next', 'click', () => x1NanPlanShiftPeriod(1));
    safeOn('x1-nan-plan-view-modes', 'click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-x1-nan-plan-view]') : null;
      if (!btn) return;
      x1NanPlanSetViewMode(btn.getAttribute('data-x1-nan-plan-view'));
    });
    safeOn('btn-x1-nan-plan-add', 'click', () => x1NanPlanStartForm());
    safeOn('btn-x1-nan-plan-cancel', 'click', x1NanPlanCloseForm);
    safeOn('btn-x1-nan-plan-save', 'click', x1NanPlanSaveForm);
    safeOn('x1-nan-plan-form', 'click', e => {
      const target = e.target && e.target.closest ? e.target.closest(
        '[data-x1-nan-plan-material], [data-x1-nan-plan-width], [data-x1-nan-plan-length], [data-x1-nan-plan-class]'
      ) : null;
      if (!target) return;
      const setPressed = (node, pressed) => {
        if (node.setAttribute) node.setAttribute('aria-pressed', pressed ? 'true' : 'false');
        if (node.classList && typeof node.classList.toggle === 'function') {
          node.classList.toggle('is-active', pressed);
        }
        if ('checked' in node) node.checked = pressed;
      };
      const attrs = [
        'data-x1-nan-plan-material',
        'data-x1-nan-plan-width',
        'data-x1-nan-plan-length',
        'data-x1-nan-plan-class'
      ];
      const attr = attrs.find(a => target.getAttribute && target.getAttribute(a) != null);
      if (!attr) return;
      const pressed = target.getAttribute ? target.getAttribute('aria-pressed') === 'true' : false;
      setPressed(target, !pressed);
    });
    let lastInlinePlanSave = { sig: '', at: 0 };
    const saveInlinePlanWeek = input => {
      if (!input) return false;
      const planId = input.getAttribute('data-x1-nan-plan-id');
      const planIds = input.getAttribute('data-x1-nan-plan-ids');
      const week = input.getAttribute('data-x1-nan-plan-week');
      const value = input.value;
      const wrap = document.querySelector('.x1-nan-plan-table-wrap');
      const scrollLeft = wrap ? (wrap.scrollLeft || 0) : 0;
      const scrollTop = wrap ? (wrap.scrollTop || 0) : 0;
      const sig = `${planIds || planId}|${week}|${value}`;
      const now = Date.now();
      if (lastInlinePlanSave.sig === sig && (now - lastInlinePlanSave.at) < 500) return false;
      lastInlinePlanSave = { sig, at: now };
      const windowScrollX = typeof window.scrollX === 'number' ? window.scrollX : 0;
      const windowScrollY = typeof window.scrollY === 'number' ? window.scrollY : 0;
      const saved = planIds
        ? x1NanPlanSetChildWeekValue(planIds.split(',').map(id => id.trim()).filter(Boolean), week, value)
        : x1NanPlanSetWeekValue(planId, week, value);
      renderX1NanPlanCard();
      if (wrap) {
        wrap.scrollLeft = scrollLeft;
        wrap.scrollTop = scrollTop;
      }
      if (typeof window.scrollTo === 'function') {
        try { window.scrollTo(windowScrollX, windowScrollY); } catch (_) {}
      }
      requestAnimationFrame(() => {
        const body = document.getElementById('x1-nan-plan-body');
        let target = null;
        if (body && typeof body.querySelectorAll === 'function') {
          const cells = body.querySelectorAll('[data-x1-nan-plan-week]');
          target = Array.prototype.find.call(cells || [], el =>
            el.getAttribute('data-x1-nan-plan-id') === planId &&
            el.getAttribute('data-x1-nan-plan-week') === String(week));
        }
        if (target) {
          if (typeof target.focus === 'function') {
            try { target.focus({ preventScroll: true }); }
            catch (_) { target.focus(); }
          }
          if (typeof target.setSelectionRange === 'function') {
            try { target.setSelectionRange(String(target.value).length, String(target.value).length); } catch (_) {}
          }
        }
        if (wrap) {
          wrap.scrollLeft = scrollLeft;
          wrap.scrollTop = scrollTop;
        }
        if (typeof window.scrollTo === 'function') {
          try { window.scrollTo(windowScrollX, windowScrollY); } catch (_) {}
        }
      });
      return saved;
    };
    safeOn('x1-nan-plan-body', 'change', e => {
      const weekPriority = e.target && e.target.closest
        ? e.target.closest('[data-x1-nan-plan-week-priority]')
        : null;
      if (weekPriority) {
        const desired = weekPriority.checked === true;
        const previous = !desired;
        weekPriority.checked = previous;
        if ('indeterminate' in weekPriority) weekPriority.indeterminate = false;
        const wrap = document.querySelector('.x1-nan-plan-table-wrap');
        const scrollLeft = wrap ? (wrap.scrollLeft || 0) : 0;
        const scrollTop = wrap ? (wrap.scrollTop || 0) : 0;
        const weekKey = weekPriority.getAttribute('data-x1-nan-plan-week-priority') || '';
        const planIds = (weekPriority.getAttribute('data-x1-nan-plan-ids') || '')
          .split(',').map(id => id.trim()).filter(Boolean);
        const saved = x1NanPlanSetWeekPriority(planIds, weekKey, desired);
        if (saved) weekPriority.checked = desired;
        else weekPriority.checked = previous;
        if (wrap) {
          wrap.scrollLeft = scrollLeft;
          wrap.scrollTop = scrollTop;
        }
        return;
      }
      const input = e.target && e.target.closest
        ? e.target.closest('[data-x1-nan-plan-week]')
        : null;
      saveInlinePlanWeek(input);
    });
    safeOn('x1-nan-plan-body', 'keydown', e => {
      if (e.key !== 'Enter') return;
      const input = e.target && e.target.closest
        ? e.target.closest('[data-x1-nan-plan-week]')
        : null;
      if (!input) return;
      e.preventDefault && e.preventDefault();
      saveInlinePlanWeek(input);
    });
    // ── THẺ 1: CẮT ỐNG ──
    safeOn('x1-cat-ong-form', 'submit', handleX1CatOngSubmit);
    safeOn('btn-cancel-x1-cat-ong', 'click', () => resetX1CatOngForm());
    safeOn('x1-cat-ong-material', 'change', () => x1CatOngSyncLinked(true));
    // ── THẺ 2: SẤY SINH ──
    safeOn('x1-say-sinh-form', 'submit', handleX1SaySinhSubmit);
    safeOn('btn-cancel-x1-say-sinh', 'click', () => resetX1SaySinhForm());
    safeOn('x1-say-sinh-source', 'change', () => x1SaySinhSyncLinked(true));
    safeOn('x1-say-sinh-repeat-lot', 'change', () => x1SaySinhSyncLinked(true));
    safeOn('x1-say-sinh-allocations', 'input', () => x1SaySinhSyncLinked(false));
    safeOn('x1-say-sinh-date', 'change', () => x1SaySinhSyncLinked(true));
    safeOn('x1-say-sinh-code', 'input', x1SsMarkCodeManualEdit);
    safeOn('x1-say-sinh-day-cards', 'change', (e) => {
      const qc = e.target.closest && e.target.closest('[data-x1-say-sinh-qc]');
      if (qc) setX1SaySinhQcStatus(qc.getAttribute('data-x1-say-sinh-qc'), qc.value);
    });
    // ── INLINE EDIT MÃ LÔ SẤY SINH (15/11/2026) ──
    // Click nút sửa mã → hiện ô nhập, ẩn chữ mã
    safeOn('x1-say-sinh-day-cards', 'click', (e) => {
      const editBtn = e.target.closest && e.target.closest('[data-x1-ss-edit-code]');
      if (editBtn) {
        if (!requireEditPermission()) return;
        const id = editBtn.getAttribute('data-x1-ss-edit-code');
        const codeSpan = document.querySelector('[data-x1-ss-code="' + escapeHTML(id) + '"]');
        const codeInput = document.querySelector('[data-x1-ss-code-input="' + escapeHTML(id) + '"]');
        if (codeSpan) codeSpan.style.display = 'none';
        if (editBtn) editBtn.style.display = 'none';
        if (codeInput) { codeInput.style.display = 'inline-block'; codeInput.focus(); codeInput.select(); }
        return;
      }
      // Click ra ngoài mọi ô input mã đang mở → hủy (ẩn input, hiện lại chữ)
      if (!e.target.closest('.x1-ss-code-inline')) {
        document.querySelectorAll('.x1-ss-code-inline').forEach(inp => {
          const id = inp.getAttribute('data-x1-ss-code-input');
          const codeSpan = document.querySelector('[data-x1-ss-code="' + escapeHTML(id) + '"]');
          const editBtn = document.querySelector('[data-x1-ss-edit-code="' + escapeHTML(id) + '"]');
          if (codeSpan) codeSpan.style.display = '';
          if (editBtn) editBtn.style.display = '';
          inp.style.display = 'none';
          inp.value = inp.getAttribute('data-orig') || inp.value;
        });
      }
    });
    // Nhập mã rồi Enter → lưu; blur → lưu
    safeOn('x1-say-sinh-day-cards', 'keydown', (e) => {
      if (e.target.classList.contains('x1-ss-code-inline') && e.key === 'Enter') {
        e.preventDefault();
        const inp = e.target;
        const id = inp.getAttribute('data-x1-ss-code-input');
        saveInlineX1SsCode(id, inp.value.trim());
      }
    });
    safeOn('x1-say-sinh-day-cards', 'blur', (e) => {
      if (e.target.classList.contains('x1-ss-code-inline')) {
        const inp = e.target;
        const id = inp.getAttribute('data-x1-ss-code-input');
        setTimeout(() => saveInlineX1SsCode(id, inp.value.trim()), 120);
      }
    }, true);

    // ── HÀM LƯU MÃ LÔ INLINE ───
    window.saveInlineX1SsCode = function saveInlineX1SsCode(id, newCode) {
      if (!requireEditPermission()) return;
      newCode = String(newCode || '').trim();
      if (!newCode) return; // hủy nếu để trống
      if (!/^[A-Z]\d{9}$/.test(newCode)) {
        showToast('Mã lô không đúng quy cách (VD: V261105001)!', 'error');
        return;
      }
      const rec = (state.xuong1SaySinhRecords || []).find(r => r.id === id);
      if (!rec) return;
      const trùng = (state.xuong1SaySinhRecords || []).some(r => r.id !== id && String(r.code || '') === newCode);
      if (trùng) { showToast('Mã lô đã tồn tại trên lô khác!', 'error'); return; }
      rec.code = newCode;
      rec.updatedAt = new Date().toISOString();
      syncX1SaySinhCodeDownstream(id, newCode, true);
      saveData();
      renderX1SsHistory();
      showToast('Đã cập nhật mã lô: ' + newCode, 'success');
    };
    // ── NHẮC SỐ LẦN SẤY + LÔ CŨ NHẤT ──
    safeOn('x1-ss-ready-btn', 'click', () => x1SsOpenOldPanel());
    safeOn('x1-ss-ready-panel', 'click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-x1-ss-ready]');
      if (!btn) return;
      const act = btn.getAttribute('data-x1-ss-ready');
      if (act === 'next') x1SsOldStep(1);
      else if (act === 'prev') x1SsOldStep(-1);
      else if (act === 'close') x1SsCloseReadyPanel();
      else if (act === 'boc') x1SsOpenBocFor(btn.getAttribute('data-id'));
    });
    // (Ô KPI "Ngày lô cũ nhất" đã gỡ — điểm nhấn chuyển sang banner cảnh báo trên cùng)
    // ── THẺ 3: BỐC ──
    safeOn('x1-boc-form', 'submit', handleX1BocSubmit);
    safeOn('btn-cancel-x1-boc', 'click', () => resetX1BocForm());
    safeOn('x1-boc-source', 'change', () => x1BocSyncLinked(true));
    // Ô tự tính (đổi số → vẽ lại, KHÔNG tự điền đè số người dùng đang gõ)
    // 4 ô KL Cắt Ống (13/10/2026: thêm KL Mắt + KL Ngọn) + checkbox "Đã cắt xong"
    ['x1-cat-ong-kl-dat', 'x1-cat-ong-kl-loai', 'x1-cat-ong-kl-mat', 'x1-cat-ong-kl-ngon']
      .forEach(id => safeOn(id, 'input', x1CatOngCalc));
    safeOn('x1-cat-ong-done', 'change', x1CatOngCalc);
    safeOn('x1-say-sinh-sulfur-qty', 'input', () => {
      x1SsMarkSulfurManualEdit();
      x1SaySinhCalc();
    });
    safeOn('x1-say-sinh-qty', 'input', x1SsUpdateSulfurHint);
    safeOn('x1-boc-qty', 'input', x1BocCalc);
    // ── 2 NÚT TO nhập liệu Sấy Sinh + POPUP dùng chung (Tạo lô lần đầu / Sấy tiếp) ──
    safeOn('btn-x1-ss-new', 'click', () => x1SsOpenInputModal('new'));
    safeOn('btn-x1-ss-repeat', 'click', () => x1SsOpenInputModal('repeat'));
    safeOn('btn-close-x1-ss-input', 'click', () => x1SsCloseInputModal());
    const x1SsOv = document.getElementById('modal-x1-ss-input');
    if (x1SsOv) x1SsOv.addEventListener('click', (e) => { if (e.target === x1SsOv) x1SsCloseInputModal(); });
    // Banner cảnh báo → mở panel danh sách lô cần xử lý
    safeOn('x1-ss-alert-banner', 'click', () => x1SsOpenOldPanel());
    // Chuyển chế độ xem lịch sử Sấy Sinh: 🗂 Thẻ Lô ↔ 📅 Báo cáo theo ngày (nút ở VÙNG ③)
    safeOn('x1-ss-view-card', 'click', () => setX1SsViewMode('card'));
    safeOn('x1-ss-view-day', 'click', () => setX1SsViewMode('day'));
    // ── POPUP ĐỊNH MỨC XƯỞNG 1 (1 popup cho 3 công đoạn) ──
    safeOn('btn-x1-cat-ong-rate', 'click', () => openX1RatePopup('catOng'));
    safeOn('btn-x1-say-sinh-rate', 'click', () => openX1RatePopup('saySinh'));
    safeOn('btn-x1-boc-rate', 'click', () => openX1RatePopup('boc'));
    safeOn('btn-close-x1-rate', 'click', closeX1RatePopup);
    safeOn('btn-x1-rate-save', 'click', handleX1RateSave);
    safeOn('btn-x1-rate-reset', 'click', handleX1RateReset);
    safeOn('x1-rate-kind', 'change', renderX1RatePopup);
    safeOn('x1-rate-month', 'change', renderX1RatePopup);

    // ── CÔNG ĐOẠN ĐUÔI XƯỞNG 1 (khung SPEC dùng chung) ──
    // Lọc Ống ← Bốc · Cắt Mắt ← Lọc Ống · Bổ ← Cắt Mắt ·
    // Phơi Sấy chỉ giữ dữ liệu cũ; Lọc Thanh nhận nhiều lô Bổ đã phơi/sấy.
    X1_CHAIN_SPECS.forEach(sp => {
      const base = 'x1-' + sp.prefix;
      safeOn(base + '-form', 'submit', e => {
        if (sp.key === 'locThanh') finalizeLocThanhExpressions();
        handleX1ChainSubmit(sp, e);
      });
      safeOn('btn-cancel-' + base, 'click', () => resetX1ChainForm(sp));
      safeOn(base + '-src', 'change', () => {
        if (sp.key === 'locThanh') x1LtOnSrcChange();
        else {
          x1ChainSyncLinked(sp, true);
          updateLocOngOk('in');
        }
      });
      const updateLocOngOk = part => {
        if (sp.key !== 'locOng' || (part !== 'in' && part !== 'loai')) return;
        const readQty = id => {
          const el = document.getElementById(id);
          if (!el || String(el.value == null ? '' : el.value).trim() === '') return 0;
          const value = Number(el.value);
          return Number.isFinite(value) ? value : 0;
        };
        const qtyIn = readQty(base + '-in');
        const qtyLoai = readQty(base + '-loai');
        const safeQtyIn = Math.max(0, qtyIn);
        const safeQtyLoai = Math.max(0, qtyLoai);
        const qtyOk = document.getElementById(base + '-ok');
        if (qtyOk) qtyOk.value = String(Math.min(safeQtyIn, Math.max(0, safeQtyIn - safeQtyLoai)));
      };
      ['in', 'ok', 'loai'].forEach(part =>
        safeOn(base + '-' + part, 'input', e => {
          updateLocOngOk(part);
          x1ChainCalc(sp);
        }));
      ['in', 'ok', 'loai'].forEach(part => {
        safeOn(base + '-' + part, 'change', e => {
          if (sp.key === 'locThanh') applyX1MatrixExpressionInput(e && e.target);
          updateLocOngOk(part);
          x1ChainCalc(sp);
        });
        safeOn(base + '-' + part, 'blur', e => {
          if (sp.key === 'locThanh') applyX1MatrixExpressionInput(e && e.target);
          updateLocOngOk(part);
          x1ChainCalc(sp);
        });
        safeOn(base + '-' + part, 'keydown', e => {
          if (sp.key === 'locThanh' && e && e.key === 'Enter') {
            e.preventDefault && e.preventDefault();
            applyX1MatrixExpressionInput(e.target);
          }
          updateLocOngOk(part);
          x1ChainCalc(sp);
        });
      });
      safeOn('btn-' + base + '-rate', 'click', () => openX1RatePopup(sp.rateKind));
    });
    // ── KHO NAN XƯỞNG 1 — chi tiết kích thước (KPI card) + xuất hàng / tiêu hủy ──
    // Các nút dùng data-* attribute (render lại mỗi lần) → dùng event delegation trên document.
    document.addEventListener('click', e => {
      const t = e.target && e.target.closest ? e.target.closest('[data-x1-kho-detail-toggle]') : null;
      if (t) { x1KhoToggleDetail(t.getAttribute('data-x1-kho-detail-toggle')); return; }
      // Bấm vào THÂN thẻ KPI (nơi trống, không phải chi tiết/nút) cũng mở/đóng chi tiết
      const card = e.target && e.target.closest ? e.target.closest('[data-x1-kho-detail]') : null;
      if (card && !e.target.closest('.x1-kho-detail-wrap') &&
          !e.target.closest('button, input, select, a, table')) {
        x1KhoToggleDetail(card.getAttribute('data-x1-kho-detail')); return;
      }
      const o = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-open]') : null;
      if (o) { x1KhoOpenExportForm(o.getAttribute('data-x1-kho-export-open')); return; }
      const c = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-close]') : null;
      if (c) { x1KhoCloseExportForm(); return; }
      const cancel = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-cancel]') : null;
      if (cancel) { x1KhoCloseExportForm(); return; }
      const save = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-save]') : null;
      if (save) { x1KhoSaveExport(); return; }
      const addLine = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-line-add]') : null;
      if (addLine) { x1KhoAddExportLine(); return; }
      const removeLine = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-line-remove]') : null;
      if (removeLine) { x1KhoRemoveExportLine(removeLine.getAttribute('data-x1-kho-export-line-remove')); return; }
      const editBatch = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-edit-batch]') : null;
      if (editBatch) { x1KhoEditExportBatch(editBatch.getAttribute('data-x1-kho-export-edit-batch')); return; }
      const edit = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-edit]') : null;
      if (edit) { x1KhoEditExport(edit.getAttribute('data-x1-kho-export-edit')); return; }
      const undoBatch = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-undo]') : null;
      if (undoBatch) { x1KhoUndoExportBatch(undoBatch.getAttribute('data-x1-kho-export-undo')); return; }
      const delBatch = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-delete-batch]') : null;
      if (delBatch) { x1KhoDeleteExportBatch(delBatch.getAttribute('data-x1-kho-export-delete-batch')); return; }
      const del = e.target && e.target.closest ? e.target.closest('[data-x1-kho-export-delete]') : null;
      if (del) { x1KhoDeleteExport(del.getAttribute('data-x1-kho-export-delete')); return; }
      const planEdit = e.target && e.target.closest ? e.target.closest('[data-x1-nan-plan-edit]') : null;
      if (planEdit) { x1NanPlanStartForm(planEdit.getAttribute('data-x1-nan-plan-edit')); return; }
      const planDelete = e.target && e.target.closest ? e.target.closest('[data-x1-nan-plan-delete]') : null;
      if (planDelete) { x1NanPlanDelete(planDelete.getAttribute('data-x1-nan-plan-delete')); return; }
    });
    // ── POPUP chi tiết tồn Kho Nan X1 (cấp trang — mobile tự thành bottom sheet) ──
    safeOn('btn-close-x1-kho-detail', 'click', x1KhoCloseDetail);
    safeOn('btn-x1-kho-detail-ok', 'click', x1KhoCloseDetail);
    const khoDetailOv = document.getElementById('modal-x1-kho-detail');
    if (khoDetailOv) khoDetailOv.addEventListener('click', e => {
      if (e.target === khoDetailOv) x1KhoCloseDetail(); // bấm nền mờ
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const ov = document.getElementById('modal-x1-kho-detail');
      if (ov && ov.classList.contains('show')) x1KhoCloseDetail();
    });
    // ── KHO NAN XƯỞNG 1 — ghi lựa chọn của 4 ô nhập form xuất kho vào STATE ngay khi đổi ──
    // (form bị renderAll dựng lại bất cứ lúc nào — không ghi state là mất lựa chọn)
    const x1KhoFieldIds = ['x1-kho-export-material', 'x1-kho-export-size', 'x1-kho-export-qty', 'x1-kho-export-note', 'x1-kho-export-date'];
    ['change', 'input'].forEach(evt => document.addEventListener(evt, e => {
      if (e.target && x1KhoFieldIds.includes(e.target.id)) x1KhoSyncFormFields();
    }));
    ['change', 'input'].forEach(evt => document.addEventListener(evt, e => {
      const target = e.target;
      if (target && (
        target.hasAttribute('data-x1-kho-matrix-material') ||
        target.hasAttribute('data-x1-kho-matrix-class') ||
        target.hasAttribute('data-x1-kho-matrix-note') ||
        target.hasAttribute('data-x1-kho-export-line-material') ||
        target.hasAttribute('data-x1-kho-export-line-size') ||
        target.hasAttribute('data-x1-kho-export-line-qty') ||
        target.hasAttribute('data-x1-kho-export-line-note')
      )) {
        if (target.hasAttribute('data-x1-kho-matrix-material')) {
          x1KhoSetMatrixMaterial(target.value);
        } else {
          x1KhoSyncFormFields();
          x1KhoUpdateExportTotals();
        }
      }
    }));
    // ── 11/2026: CHIỀU DÀI Ở THẺ BỔ X1 (nút nổi — bấm ra ngoài tự ẩn qua X2_FLOAT_PAIRS) ──
    safeOn('x1-bo-lengths-btn', 'click', () => x1BoLengthsTogglePicker());
    safeOn('btn-x1-bo-stage-next', 'click', () => x1BoNavigateStage(1));
    safeOn('btn-x1-boc-stage-next', 'click', () => x1NavigateStage('x1-boc-card', 1));
    safeOn('btn-x1-lt-stage-prev', 'click', () => x1LocThanhNavigateStage(-1));
    safeOn('btn-x1-lt-stage-next', 'click', () => x1LocThanhNavigateStage(1));
    safeOn('btn-x1-lt-template', 'click', downloadX1LtTemplate);
    safeOn('btn-x1-lt-import', 'click', () => {
      const input = document.getElementById('x1-lt-import-file');
      if (input && typeof input.click === 'function') input.click();
    });
    safeOn('x1-lt-import-file', 'change', handleX1LtImportFile);
    safeOn('btn-x1-lt-batch-paste', 'click', openX1LtBatchPanel);
    safeOn('x1-lt-batch-text', 'input', () => applyX1LtBatchText({ previewOnly: true }));
    safeOn('btn-x1-lt-batch-apply', 'click', () => applyX1LtBatchText());
    safeOn('btn-x1-lt-paper', 'click', openX1LtPaperForm);
    // ── NÚT TIẾN / LÙI CÁC THẺ X1 KHÁC (11/2026) ──
    safeOn('btn-x1-cat-ong-stage-prev', 'click', () => x1NavigateStage('x1-cat-ong-card', -1));
    safeOn('btn-x1-cat-ong-stage-next', 'click', () => x1NavigateStage('x1-cat-ong-card', 1));
    safeOn('btn-x1-say-sinh-stage-next-card', 'click', () => x1NavigateStage('x1-say-sinh-card', 1));
    safeOn('btn-x1-loc-ong-stage-prev', 'click', () => x1NavigateStage('x1-loc-ong-card', -1));
    safeOn('btn-x1-loc-ong-stage-next', 'click', () => x1NavigateStage('x1-loc-ong-card', 1));
    safeOn('btn-x1-cat-mat-stage-prev', 'click', () => x1NavigateStage('x1-cat-mat-card', -1));
    safeOn('btn-x1-cat-mat-stage-next', 'click', () => x1NavigateStage('x1-cat-mat-card', 1));
    safeOn('btn-x1-phoi-say-stage-prev', 'click', () => x1NavigateStage('x1-phoi-say-card', -1));
    safeOn('btn-x1-phoi-say-stage-next', 'click', () => x1NavigateStage('x1-phoi-say-card', 1));
    const boLenPanel = document.getElementById('x1-bo-lengths-picker');
    if (boLenPanel) {
      boLenPanel.addEventListener('change', (e) => {
        const t = e.target && e.target.closest ? e.target.closest('[data-x1-bo-len]') : null;
        if (t) x1BoLengthToggle(t.getAttribute('data-x1-bo-len'), t.checked);
      });
      boLenPanel.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('#x1-bo-len-add-btn')) x1BoLengthAdd();
      });
    }
    // ── 11/2026: THẺ LỌC THANH / BÓ XÔ — 2 hình thức + MA TRẬN chiều dài × phân loại Vầu (07/11/2026) ──
    safeOn('x1-loc-thanh-mode', 'change', () => syncX1LocThanhMode());
    safeOn('btn-x1-lt-length-catalog', 'click', () => x1LtLengthCatalogToggle());
    const ltSourceDropdown = document.getElementById('x1-lt-source-dropdown');
    const ltSourceTrigger = document.getElementById('x1-lt-source-trigger');
    const ltSourceOptions = document.getElementById('x1-loc-thanh-source-options');
    const setLtSourceOpen = open => {
      if (ltSourceDropdown) ltSourceDropdown.classList.toggle('is-open', !!open);
      if (ltSourceOptions) ltSourceOptions.hidden = !open;
      if (ltSourceTrigger) ltSourceTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    if (ltSourceTrigger) {
      ltSourceTrigger.addEventListener('click', () => {
        const open = !!ltSourceOptions && ltSourceOptions.hidden;
        setLtSourceOpen(open);
      });
    }
    if (ltSourceOptions) {
      ltSourceOptions.addEventListener('change', e => {
        const checkbox = e.target && e.target.closest
          ? e.target.closest('[data-x1-lt-select-source]') : null;
        if (!checkbox) return;
        const changed = checkbox.checked
          ? x1LtAddSource(checkbox.value)
          : x1LtRemoveSource(checkbox.value);
        if (!changed) checkbox.checked = !checkbox.checked;
        // Multi-select: giữ popover mở để tích tiếp nhiều lô.
        setLtSourceOpen(true);
      });
    }
    const ltSourceRows = document.getElementById('x1-loc-thanh-source-rows');
    if (ltSourceRows) {
      ltSourceRows.addEventListener('change', e => {
        const checkbox = e.target && e.target.closest
          ? e.target.closest('[data-x1-lt-source-done]') : null;
        if (!checkbox) return;
        const changed = x1LtSetSourceDone(checkbox.value, checkbox.checked);
        if (!changed) checkbox.checked = !checkbox.checked;
      });
      ltSourceRows.addEventListener('click', e => {
        const removeButton = e.target && e.target.closest
          ? e.target.closest('[data-x1-lt-source-remove]') : null;
        if (!removeButton) return;
        x1LtRemoveSource(removeButton.getAttribute('data-x1-lt-source-remove'));
      });
    }
    const ltExcelMenu = document.getElementById('x1-lt-excel-menu');
    const ltExcelMenuButton = document.getElementById('x1-lt-excel-menu-button');
    const ltExcelMenuList = document.getElementById('x1-lt-excel-menu-list');
    const setLtExcelMenuOpen = open => {
      if (ltExcelMenuList) ltExcelMenuList.hidden = !open;
      if (ltExcelMenuButton) ltExcelMenuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    if (ltExcelMenuButton) {
      ltExcelMenuButton.addEventListener('click', () => {
        setLtExcelMenuOpen(!!ltExcelMenuList && ltExcelMenuList.hidden);
      });
    }
    if (ltExcelMenuList) {
      ltExcelMenuList.addEventListener('click', e => {
        if (e.target && e.target.closest && e.target.closest('[role="menuitem"]')) setLtExcelMenuOpen(false);
      });
    }
    document.addEventListener('click', (e) => {
      if (ltSourceDropdown && ltSourceOptions && !ltSourceOptions.hidden &&
          !(e.target && e.target.closest && e.target.closest('#x1-lt-source-dropdown'))) setLtSourceOpen(false);
      if (ltExcelMenu && ltExcelMenuList && !ltExcelMenuList.hidden &&
          !(e.target && e.target.closest && e.target.closest('#x1-lt-excel-menu'))) setLtExcelMenuOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (ltSourceOptions && !ltSourceOptions.hidden) {
        setLtSourceOpen(false);
        if (ltSourceTrigger) ltSourceTrigger.focus();
      }
      if (ltExcelMenuList && !ltExcelMenuList.hidden) {
        setLtExcelMenuOpen(false);
        if (ltExcelMenuButton) ltExcelMenuButton.focus();
      }
    });
    const ltCatalog = document.getElementById('x1-lt-length-catalog');
    if (ltCatalog) {
      ltCatalog.addEventListener('change', e => {
        const checkbox = e.target && e.target.closest
          ? e.target.closest('[data-x1-lt-length]') : null;
        if (checkbox) x1LtLengthToggle(checkbox.getAttribute('data-x1-lt-length'), checkbox.checked);
      });
      ltCatalog.addEventListener('click', e => {
        if (e.target && e.target.closest && e.target.closest('#x1-lt-length-add-btn')) x1LtLengthAdd();
      });
    }
    safeOn('x1-lt-add-row', 'click', () => {
      renderX1LocThanhLengthRows([...x1LocThanhReadLengthRows(), { len: '', kg: '' }]);
    });
    const ltRows = document.getElementById('x1-loc-thanh-length-rows');
    if (ltRows) {
      ltRows.addEventListener('input', () => {
        const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
        if (sp) x1ChainCalc(sp);
      });
      ltRows.addEventListener('change', e => {
        const lengthSelect = e.target && e.target.closest
          ? e.target.closest('[data-x1-lt-ticket-length]') : null;
        if (lengthSelect) {
          x1LtTicketSelectLength(lengthSelect.value);
          return;
        }
        if (e && e.target) applyX1MatrixExpressionInput(e.target);
        const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
        if (sp) x1ChainCalc(sp);
      });
      ltRows.addEventListener('blur', e => {
        if (e && e.target) applyX1MatrixExpressionInput(e.target);
        const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
        if (sp) x1ChainCalc(sp);
      }, true);
      ltRows.addEventListener('focusout', e => {
        if (e && e.target) applyX1MatrixExpressionInput(e.target);
        const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
        if (sp) x1ChainCalc(sp);
      });
      ltRows.addEventListener('keydown', e => {
        if (e && e.key === 'Enter' && e.target) {
          e.preventDefault && e.preventDefault();
          applyX1MatrixExpressionInput(e.target);
          const sp = X1_CHAIN_SPECS.find(s => s.key === 'locThanh');
          if (sp) x1ChainCalc(sp);
        }
      });
      ltRows.addEventListener('click', (e) => {
        const addTicket = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket-add]') : null;
        if (addTicket) { x1LtTicketAdd(); return; }
        const deleteTicket = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket-delete]') : null;
        if (deleteTicket) { x1LtTicketDelete(); return; }
        const ticket = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket]') : null;
        if (ticket) { x1LtTicketSelect(ticket.getAttribute('data-x1-lt-ticket')); return; }
        const ticketLengthChip = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket-length-chip]') : null;
        if (ticketLengthChip) { x1LtTicketToggleLength(ticketLengthChip.getAttribute('data-x1-lt-ticket-length-chip')); return; }
        const ticketWidth = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket-width]') : null;
        if (ticketWidth) { x1LtTicketToggleWidth(ticketWidth.getAttribute('data-x1-lt-ticket-width')); return; }
        const rare = e.target && e.target.closest ? e.target.closest('[data-x1-lt-ticket-rare]') : null;
        if (rare) { x1LtTicketToggleRare(); return; }
        // BẬT/TẮT bản rộng của 1 kích thước (chip 6/11/13/15/21) — 1 kích thước được nhiều bản rộng
        const chip = e.target && e.target.closest ? e.target.closest('[data-x1-lt-chip]') : null;
        if (chip) {
          const parts = (chip.getAttribute('data-x1-lt-chip') || '').split('|');
          x1LtToggleWidth(Math.round(Number(parts[0])), Number(parts[1]));
          return;
        }
        const del = e.target && e.target.closest ? e.target.closest('[data-x1-lt-del]') : null;
        if (del && del.closest('.x1-lt-row')) del.closest('.x1-lt-row').remove();
      });
      ltRows.addEventListener('change', (e) => {
        // không cho 2 dòng trùng chiều dài — CHỈ áp dụng cho select của giao diện dòng kg (bản cũ);
        // ô số lượng của ma trận cũng mang data-x1-lt-len nên phải loại INPUT ra
        const sel = e.target && e.target.closest ? e.target.closest('select[data-x1-lt-len]') : null;
        if (!sel) return;
        const v = sel.value;
        const dup = [...ltRows.querySelectorAll('[data-x1-lt-len]')].filter(s => s !== sel && s.value === v);
        if (dup.length) {
          sel.value = '';
          showToast('Chiều dài này đã có ở một dòng khác!', 'error');
        }
      });
    }
    // Bấm nền mờ của popup định mức Xưởng 1 → đóng
    const x1RateOv = document.getElementById('modal-x1-rate');
    if (x1RateOv) x1RateOv.addEventListener('click', (e) => { if (e.target === x1RateOv) closeX1RatePopup(); });
    // ── Vị trí BỔ ỐNG (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: đổi lô ống (điền sẵn phần còn lại vào ô KL ống bổ) / gõ số lượng bổ
    // hoặc KL ống loại → tự tính lại; submit → lưu.
    // (Người bổ + Thời gian bổ TỰ ĐỘNG từ Bảng bố trí Nhân Sự — không điền tay)
    safeOn('x2-bo-ong-cut', 'change', () => updateXuong2BoOngLinked(true));
    safeOn('x2-bo-ong-bo', 'input', () => updateXuong2BoOngLinked(false));
    // ── GIAI ĐOẠN 2: đổi NGÀY → cập nhật Ô CA (gợi ý ca theo Bảng bố trí Nhân Sự) ──
    safeOn('x2-bo-ong-date', 'change', () => syncX2ShiftField('x2-bo-ong-shift', 'Xưởng 2', (document.getElementById('x2-bo-ong-date') || {}).value || '', isBoOngPos));
    safeOn('x2-bao-tho-date', 'change', () => syncX2ShiftField('x2-bao-tho-shift', 'Xưởng 2', (document.getElementById('x2-bao-tho-date') || {}).value || '', isBaoThoPos));
    safeOn('x2-cn-date', 'change', () => {
      syncX2ShiftField('x2-cn-shift', 'Xưởng 2', (document.getElementById('x2-cn-date') || {}).value || '', isChonNanPos);
      renderX2ChonNanCalc();
    });
    safeOn('x2-bo-ong-loai', 'input', () => updateXuong2BoOngLinked(false));
    safeOn('btn-x2-ong-all', 'click', () => {
      const el = document.getElementById('x2-bo-ong-bo');
      if (el) el.value = String(x2OngDatAvailable());
      updateXuong2BoOngLinked(false);
    });
    safeOn('x2-bo-ong-form', 'submit', handleXuong2BoOngSubmit);
    safeOn('btn-cancel-x2-bo-ong', 'click', () => resetXuong2BoOngForm());
    // Lịch sử bổ ống: chuyển tháng + popup chi tiết ngày + lưu Định mức công suất bổ ống
    safeOn('btn-x2-bo-ong-month-prev', 'click', () => shiftX2BoOngMonth(-1));
    safeOn('btn-x2-bo-ong-month-next', 'click', () => shiftX2BoOngMonth(1));
    safeOn('btn-close-x2-bo-ong-day', 'click', () => closeX2BoOngDayModal());
    const boOngDayModal = document.getElementById('modal-x2-bo-ong-day');
    if (boOngDayModal) {
      boOngDayModal.addEventListener('click', (e) => { if (e.target === boOngDayModal) closeX2BoOngDayModal(); });
      boOngDayModal.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          // Chỉ đóng popup ngày — chặn sự kiện nổi lên document để không đóng luôn thẻ Xưởng 2
          e.stopPropagation();
          if (typeof e.preventDefault === 'function') e.preventDefault();
          closeX2BoOngDayModal();
          return;
        }
        stageDayModalTrapTab(boOngDayModal, e);
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const m = document.getElementById('modal-x2-bo-ong-day');
      if (m && m.classList.contains('show')) closeX2BoOngDayModal();
    });
    safeOn('btn-x2-ong-rate-save', 'click', handleX2BoOngRateSave);
    safeOn('x2-ong-rate-month', 'change', renderX2BoOngRateBar); // đổi tháng → nạp định mức đã đặt
    // ── THẺ PHỤ PHẨM & BĂM + CÂN ĐỐI + KIỂM KÊ (Giai đoạn 2/3) ──
    safeOn('x2-pp-form', 'submit', handleX2PhuPhamSubmit);
    safeOn('btn-cancel-x2-pp', 'click', () => resetX2PhuPhamForm());
    ['x2-pp-scale-in', 'x2-pp-scale-out', 'x2-pp-price'].forEach(id => safeOn(id, 'input', onX2PhuPhamCalc));
    safeOn('x2-pp-month', 'change', () => setPpMonth((document.getElementById('x2-pp-month') || {}).value));
    safeOn('x2-pp-st-form', 'submit', handleX2StocktakeSubmit);
    safeOn('x2-pp-st-pool', 'change', renderPpStocktakeBook);
    safeOn('btn-toggle-x2pp-table', 'click', toggleX2PhuPhamTable);
    // Nút Lưu định mức tỷ lệ + nút xóa kiểm kê + sửa/xóa phụ phẩm được VẼ ĐỘNG
    const ppYieldBox = document.getElementById('x2-pp-yield');
    if (ppYieldBox) ppYieldBox.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('#btn-x2-pp-yield-save')) handleX2YieldRateSave();
    });
    const ppStBox = document.getElementById('x2-pp-stocktake-list');
    if (ppStBox) ppStBox.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-x2-pp-st-del]');
      if (b) deleteX2Stocktake(b.getAttribute('data-x2-pp-st-del'));
    });
    const ppDayBox = document.getElementById('x2-pp-day-cards');
    if (ppDayBox) ppDayBox.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const ed = t.closest('[data-x2-pp-edit]');
      if (ed) { editX2PhuPham(ed.getAttribute('data-x2-pp-edit')); return; }
      const del = t.closest('[data-x2-pp-del]');
      if (del) deleteX2PhuPham(del.getAttribute('data-x2-pp-del'));
    });
    // ── Vị trí CHẠY MÁY BÀO THÔ (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: chọn lô đã bổ (theo lô) / nhập Dài-Rộng-Dày (nhiều giá trị cách dấu
    // phẩy) → tự tính tổ hợp + thể tích 1 thanh; submit → lưu.
    // (Người chạy máy + thời gian TỰ ĐỘNG từ Bảng bố trí Nhân Sự — không điền tay)
    // ── POPUP ĐỊNH MỨC CỦA 6 THẺ CÔNG ĐOẠN (nút nằm TRONG form nhập) ──
    Object.entries(X2_RATE_POPUPS).forEach(([btnId, popupId]) => {
      safeOn(btnId, 'click', () => openX2RatePopup(popupId));
      safeOn(`btn-close-${popupId.replace('modal-', '')}`, 'click', () => closeX2RatePopup(popupId));
      // Bấm nền mờ / phím Esc → đóng popup
      const m = document.getElementById(popupId);
      if (m) {
        m.addEventListener('click', (e) => { if (e.target === m) closeX2RatePopup(popupId); });
        m.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeX2RatePopup(popupId); });
      }
    });
    safeOn('x2-bao-tho-lot', 'change', updateXuong2BaoThoLinked);
    safeOn('btn-bt-lot-all', 'click', baoThoLotSelectAll);    // chọn NHIỀU lô: tất cả
    safeOn('btn-bt-lot-clear', 'click', baoThoLotSelectNone);  // bỏ chọn hết
    safeOn('x2-bao-tho-form', 'submit', handleXuong2BaoThoSubmit);
    safeOn('btn-cancel-x2-bao-tho', 'click', () => resetXuong2BaoThoForm());
    safeOn('x2-bao-tho-dai', 'input', renderX2BaoThoCalc);
    safeOn('x2-bao-tho-rong', 'input', () => {
      syncX2BaoThoThicknessInputs();
      renderX2BaoThoCalc();
    });
    safeOn('x2-bao-tho-day-groups', 'input', renderX2BaoThoCalc);
    // Bảng lịch sử chạy máy: thu gọn / mở rộng + lưu Định mức công suất bào thô
    safeOn('btn-toggle-x2bt-table', 'click', toggleX2BaoThoTable);
    safeOn('btn-x2-bt-rate-save', 'click', handleX2BaoThoRateSave);
    safeOn('x2-bt-rate-month', 'change', renderX2BaoThoRateBar);
    // ── Vị trí CHỌN NAN THÔ (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: chọn lô đã bào thô (theo ngày bào thô) → nạp danh sách LOẠI NAN của lô;
    // chọn "Thêm loại mới" → hiện 3 ô Dài/Rộng/Dày (nhập ở ngoài công đoạn).
    // (Người chọn nan + thời gian TỰ ĐỘNG từ Bảng bố trí Nhân Sự — không điền tay)
    safeOn('x2-cn-baotho', 'change', updateXuong2ChonNanLinked);
    safeOn('x2-cn-size', 'change', renderX2ChonNanCalc);
    ['x2-cn-dai', 'x2-cn-rong', 'x2-cn-day', 'x2-cn-ncc',
      'x2-cn-qty-A', 'x2-cn-qty-A1', 'x2-cn-qty-B', 'x2-cn-qty-reject'].forEach(id => {
      safeOn(id, 'input', renderX2ChonNanCalc);
    });
    safeOn('x2-cn-form', 'submit', handleXuong2ChonNanSubmit);
    // SỬA NHANH 2 Ô NGAY TRONG THẺ NGÀY (Phân loại · Số lượng) — uỷ nhiệm change
    safeOn('x2-cn-day-cards', 'change', onChonNanInlineEdit);
    safeOn('btn-cancel-x2-cn', 'click', () => resetXuong2ChonNanForm());
    // Bảng lịch sử chọn nan: thu gọn / mở rộng + lưu Định mức công suất chọn nan
    safeOn('btn-toggle-x2cn-table', 'click', toggleX2ChonNanTable);
    safeOn('btn-x2-cn-rate-save', 'click', handleX2ChonNanRateSave);
    safeOn('x2-cn-rate-month', 'change', renderX2ChonNanRateBar);
    // ── Vị trí BULLIG (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: Ngày + Công đoạn nhỏ (Gia công / Chọn thanh); Gia công → nút mở danh sách
    // thẻ lô Bullig ở Kho (chọn được nhiều) + SL x/tổng + K.thước thành phẩm (gợi ý);
    // Chọn thanh → Loại thanh + SL đạt/lỗi (Tổng tự tính). Người làm/giờ TỰ ĐỘNG.
    safeOn('x2-bl-kind', 'change', () => {
      const kind = (document.getElementById('x2-bl-kind') || {}).value === 'ct' ? 'ct' : 'gc';
      syncX2ShiftField('x2-bl-shift', 'Xưởng 2', (document.getElementById('x2-bl-date') || {}).value || '', kind === 'ct' ? isBulligCtPos : isBulligGcPos);
      syncX2BulligKindRows();
      renderX2BulligCalc();
    });
    safeOn('x2-bl-gc-btn', 'click', () => {
      // Mở/đóng DANH SÁCH THẺ LÔ (cờ UI state.x2BulligLotOpen — vẽ lại thẻ không tự mở)
      state.x2BulligLotOpen = !state.x2BulligLotOpen;
      syncX2BulligKindRows();
      if (state.x2BulligLotOpen) {
        renderX2BulligLotList();
        const btn = document.getElementById('x2-bl-gc-btn');
        if (btn && btn.scrollIntoView) btn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    safeOn('x2-bl-gc-search', 'input', renderX2BulligLotList);
    safeOn('x2-bl-gc-list', 'click', onBulligListClick);
    ['x2-bl-gc-qty', 'x2-bl-ct-ok', 'x2-bl-ct-err'].forEach(id => {
      safeOn(id, 'input', renderX2BulligCalc);
    });
    safeOn('x2-bl-ct-size', 'change', renderX2BulligCalc);
    safeOn('x2-bl-out', 'input', renderX2BulligCalc);
    safeOn('x2-bl-date', 'change', () => {
      const kind = (document.getElementById('x2-bl-kind') || {}).value === 'ct' ? 'ct' : 'gc';
      syncX2ShiftField('x2-bl-shift', 'Xưởng 2', (document.getElementById('x2-bl-date') || {}).value || '', kind === 'ct' ? isBulligCtPos : isBulligGcPos);
    });
    safeOn('x2-bl-form', 'submit', handleXuong2BulligSubmit);
    safeOn('btn-cancel-x2-bl', 'click', () => resetXuong2BulligForm());
    safeOn('btn-toggle-x2bl-table', 'click', toggleX2BulligTable);
    safeOn('x2-bl-history-search', 'input', renderX2BulligCard);
    safeOn('x2-bl-history-date', 'change', renderX2BulligCard);
    safeOn('x2-bl-history-kind', 'change', renderX2BulligCard);
    safeOn('btn-x2-bl-filter-clear', 'click', () => {
      ['x2-bl-history-search', 'x2-bl-history-date', 'x2-bl-history-kind'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      renderX2BulligCard();
    });
    safeOn('btn-x2-bl-rate-save', 'click', handleX2BulligRateSave);
    safeOn('x2-bl-rate-month', 'change', renderX2BulligRateBar);
    safeOn('x2-bl-rate-kind', 'change', renderX2BulligRateBar);
    // ── Vị trí CẮT VÁN (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: Ngày + Công đoạn nhỏ (Cắt ván / Xẻ thanh) + Kỳ tồn (1/2 tuần);
    // Đầu vào = ván ở Ép Ván trong kỳ (trừ phần đã cắt/xẻ). Xẻ thanh thêm
    // 2 ô: Kích thước Đầu ra + Số thanh ra. Người làm TỰ ĐỘNG từ Nhân Sự.
    safeOn('x2-cv-kind', 'change', () => {
      const kind = (document.getElementById('x2-cv-kind') || {}).value === 'xe' ? 'xe' : 'cat';
      syncX2ShiftField('x2-cv-shift', 'Xưởng 2', (document.getElementById('x2-cv-date') || {}).value || '', kind === 'xe' ? isXeThanhPos : isCatVanPos);
      syncX2CatVanKindRows();
      renderX2CatVanSource();
      renderX2CatVanStockBar();
      renderX2CatVanCalc();
    });
    // Uỷ nhiệm cho 2 nút Kỳ "1 tuần / 2 tuần" (#x2-cv-span-btns — data-x2-cv-span)
    safeOn('x2-cv-span-btns', 'click', (e) => {
      const b = e && e.target && e.target.closest ? e.target.closest('[data-x2-cv-span]') : null;
      if (!b) return false;
      setX2CatVanSpan(Number(b.getAttribute('data-x2-cv-span')));
      return true;
    });
    // Đổi Ngày → nguồn theo kỳ mới (kỳ tính từ ngày) + cập nhật nhãn kỳ
    safeOn('x2-cv-date', 'change', () => {
      const kind = (document.getElementById('x2-cv-kind') || {}).value === 'xe' ? 'xe' : 'cat';
      syncX2ShiftField('x2-cv-shift', 'Xưởng 2', (document.getElementById('x2-cv-date') || {}).value || '', kind === 'xe' ? isXeThanhPos : isCatVanPos);
      syncX2CatVanSpanDom();
      renderX2CatVanSource();
      renderX2CatVanStockBar();
      renderX2CatVanCalc();
    });
    safeOn('x2-cv-source', 'change', renderX2CatVanCalc);
    ['x2-cv-qty', 'x2-cv-out', 'x2-cv-out-qty'].forEach(id => {
      safeOn(id, 'input', renderX2CatVanCalc);
    });
    // Nút "Thêm" cho TƯƠNG LAI (công đoạn nhỏ thứ 3 chưa triển khai)
    safeOn('btn-x2-cv-add', 'click', () => {
      showToast('Công đoạn nhỏ mới sẽ được bổ sung sau — đây là nút dành cho TƯƠNG LAI.', 'info');
    });
    safeOn('x2-cv-form', 'submit', handleXuong2CatVanSubmit);
    safeOn('btn-cancel-x2-cv', 'click', () => resetXuong2CatVanForm());
    safeOn('btn-toggle-x2cv-table', 'click', toggleX2CatVanTable);
    safeOn('btn-x2-cv-rate-save', 'click', handleX2CatVanRateSave);
    safeOn('x2-cv-rate-month', 'change', renderX2CatVanRateBar);
    safeOn('x2-cv-rate-kind', 'change', renderX2CatVanRateBar);
    // ── Vị trí BÀO VÁN (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form CHỈ có Đầu vào + Số lượng (như Cắt ván — không ô Đầu ra);
    // 2 công đoạn nhỏ: Bào / Chà thùng · kỳ 1/2 tuần · tồn sổ RIÊNG.
    safeOn('x2-bv-kind', 'change', () => {
      const kind = (document.getElementById('x2-bv-kind') || {}).value === 'cha' ? 'cha' : 'bao';
      syncX2ShiftField('x2-bv-shift', 'Xưởng 2', (document.getElementById('x2-bv-date') || {}).value || '', kind === 'cha' ? isChaThungPos : isBaoVanPos);
      renderX2BaoVanCalc();
    });
    // Uỷ nhiệm cho 2 nút Kỳ "1 tuần / 2 tuần" (#x2-bv-span-btns — data-x2-bv-span)
    safeOn('x2-bv-span-btns', 'click', (e) => {
      const b = e && e.target && e.target.closest ? e.target.closest('[data-x2-bv-span]') : null;
      if (!b) return false;
      setX2BaoVanSpan(Number(b.getAttribute('data-x2-bv-span')));
      return true;
    });
    // Đổi Ngày → nguồn theo kỳ mới (kỳ tính từ ngày) + cập nhật nhãn kỳ
    safeOn('x2-bv-date', 'change', () => {
      const kind = (document.getElementById('x2-bv-kind') || {}).value === 'cha' ? 'cha' : 'bao';
      syncX2ShiftField('x2-bv-shift', 'Xưởng 2', (document.getElementById('x2-bv-date') || {}).value || '', kind === 'cha' ? isChaThungPos : isBaoVanPos);
      syncX2BaoVanSpanDom();
      renderX2BaoVanSource();
      renderX2BaoVanStockBar();
      renderX2BaoVanCalc();
    });
    safeOn('x2-bv-source', 'change', renderX2BaoVanCalc);
    safeOn('x2-bv-qty', 'input', renderX2BaoVanCalc);
    // Nút "Thêm" cho TƯƠNG LAI (công đoạn nhỏ thứ 3 chưa triển khai)
    safeOn('btn-x2-bv-add', 'click', () => {
      showToast('Công đoạn nhỏ mới sẽ được bổ sung sau — đây là nút dành cho TƯƠNG LAI.', 'info');
    });
    safeOn('x2-bv-form', 'submit', handleXuong2BaoVanSubmit);
    safeOn('btn-cancel-x2-bv', 'click', () => resetXuong2BaoVanForm());
    safeOn('btn-toggle-x2bv-table', 'click', toggleX2BaoVanTable);
    safeOn('btn-x2-bv-rate-save', 'click', handleX2BaoVanRateSave);
    safeOn('x2-bv-rate-month', 'change', renderX2BaoVanRateBar);
    safeOn('x2-bv-rate-kind', 'change', renderX2BaoVanRateBar);
    // ── THẺ GỘP XỬ LÝ LỖI (5 chức năng) ──
    safeOn('x2-xl-kind', 'change', (e) => switchX2XuLyLoiTab(e.target.value));
    safeOn('x2-xl-top-stock', 'click', onX2TopBundleStockClick);
    safeOn('x2-xl-top-rows', 'click', onX2TopBundleStockClick);
    safeOn('x2-xl-top-add-row', 'click', () => addX2TopBundleRow());
    safeOn('x2-xl-top-form', 'submit', handleX2TopBundleSubmit);
    safeOn('x2-xl-top-date', 'change', () => syncX2ShiftField('x2-xl-top-shift', 'Xưởng 2', (document.getElementById('x2-xl-top-date') || {}).value || '', isBoThanhTopPos));
    safeOn('btn-x2-xl-top-reset', 'click', resetX2TopBundleForm);
    // ── Vị trí BÀO TINH (thẻ launcher Xưởng 2 — tab Công Đoạn) ──
    // Form: Ngày bào + Loại bào (Bào tinh / Bào tinh hạ cấp / Bào thanh) + Chọn
    // thanh (đổi theo loại bào) + Kích thước sau bào + SL thanh đạt / lỗi.
    // (Người bào + thời gian TỰ ĐỘNG từ Bảng bố trí Nhân Sự — không điền tay)
    safeOn('x2-btinh-kind', 'change', updateXuong2BaoTinhLinked);
    // Chọn thanh: nút mở DANH SÁCH THẺ — bấm 1 thẻ = CHỌN, bấm lần nữa = BỎ CHỌN
    safeOn('x2-btinh-picker-btn', 'click', x2BaoTinhTogglePicker);
    // Dropdown NỔI: neo lại khi CUỘN bất kỳ vùng nào / đổi cỡ màn hình
    window.addEventListener('scroll', rafDebounced(() => x2FloatRepositionAll()), true);
    window.addEventListener('resize', () => x2FloatRepositionAll());
    safeOn('x2-btinh-search', 'input', renderX2BaoTinhList);   // ô tìm nhanh lọc thẻ (CHỮ — bỏ dấu)
    // Ô TÌM THEO SỐ LƯỢNG (tách riêng): CHỈ khớp số lượng — lọc KẾT HỢP với ô tìm nhanh (VÀ)
    safeOn('x2-btinh-qty-search', 'input', renderX2BaoTinhList);
    safeOn('x2-btinh-list', 'click', onBaoTinhListClick);
    safeOn('x2-btinh-pick-all', 'click', baoTinhPickAll);
    safeOn('x2-btinh-pick-clear', 'click', baoTinhClearPicks);
    // Ô SL thanh ĐẠT trong bảng tổng hợp (tạo động) → cập nhật thanh lỗi tự tính + tổng kết
    safeOn('x2-btinh-groups', 'input', onBaoTinhGroupInput);
    safeOn('x2-btinh-groups', 'click', onBaoTinhGroupClick);
    // BẢNG TỔNG HỢP GIA CÔNG (nguồn = phiếu xuất): KT thành phẩm · SL gia công · SL lỗi
    safeOn('x2-bl-groups', 'input', onBulligGroupInput);
    // ── BÀO THANH: 4 trường (Chọn thanh đầu vào · Số lượng · Đầu ra · ĐẠT từ QC) ──
    // ① Danh sách nguồn (thanh BTP Ép Ván + thanh LỖI của chính Bào thanh) — không
    //    lọc theo tuần; bấm thẻ = chọn, thẻ cạn hàng thì làm mờ không chọn được
    safeOn('x2-btinh-bt-in-btn', 'click', toggleBaoThanhInputPicker);
    safeOn('x2-btinh-bt-in-list', 'click', (e) => {
      const btn = e && e.target && e.target.closest ? e.target.closest('[data-btinh-bt-in]') : null;
      if (!btn) return false;
      const id = btn.getAttribute('data-btinh-bt-in') || '';
      const item = baoTinhInputPool().find(x => String(x.id) === String(id));
      if (item && item.remaining <= 0) {   // hết hàng → làm mờ, không chọn được
        showToast(`Cỡ ${item.sizeKey} đã dùng hết — không còn thanh để bào.`, 'info');
        return true;
      }
      setBaoThanhInput(id);
      return true;
    });
    // ② Số lượng đem bào → cập nhật bảng tóm tắt + ô tổng kết
    safeOn('x2-btinh-bt-qty', 'input', () => { renderX2BaoTinhGroups(); renderX2BaoTinhCalc(); });
    // ③ Dropdown nổi CỠ ĐẦU RA + nút "Thêm kích thước"
    safeOn('x2-btinh-bt-out-btn', 'click', toggleBaoThanhOutPicker);
    safeOn('x2-btinh-bt-out-list', 'click', (e) => {
      const btn = e && e.target && e.target.closest ? e.target.closest('[data-btinh-bt-out]') : null;
      if (!btn) return false;
      setBaoThanhOut(btn.getAttribute('data-btinh-bt-out'));
      return true;
    });
    safeOn('x2-btinh-bt-out-add', 'click', addBaoThanhOutSize);
    // 2 Ô tìm CỦA THANH ĐẦU VÀO Bào thanh (ô chữ ∧ ô SỐ LƯỢNG — kết hợp VÀ) + đổi Ngày Bào
    // → nguồn đầu vào lọc lại (KHÔNG lọc theo tuần)
    safeOn('x2-btinh-bt-in-search', 'input', renderBaoThanhInputList);
    safeOn('x2-btinh-bt-in-qty-search', 'input', renderBaoThanhInputList);
    safeOn('x2-btinh-date', 'change', () => {
      syncX2ShiftField('x2-btinh-shift', 'Xưởng 2', (document.getElementById('x2-btinh-date') || {}).value || '', isBaoTinhPos);
      renderX2BaoThanhForm();
      renderX2BaoTinhList();
    });
    safeOn('x2-btinh-form', 'submit', handleXuong2BaoTinhSubmit);
    safeOn('btn-cancel-x2-btinh', 'click', () => resetXuong2BaoTinhForm());
    // Bảng lịch sử bào tinh: thu gọn / mở rộng
    safeOn('btn-toggle-x2btinh-table', 'click', toggleX2BaoTinhTable);
    // ── ĐỊNH MỨC 3 CỘT (popup — nút nằm TRONG form nhập) ──
    safeOn('btn-x2-btinh-rate', 'click', openX2BaoTinhRateModal);
    safeOn('btn-close-x2-btinh-rate', 'click', closeX2BaoTinhRateModal);
    safeOn('btn-x2-btinh-rate-add-month', 'click', handleX2BaoTinhRateAddMonth);
    safeOn('x2-btinh-rate-rows', 'click', (e) => {
      if (!e || !e.target || typeof e.target.closest !== 'function') return false;
      const save = e.target.closest('[data-x2-btinh-rate-save]');
      if (save) { handleX2BaoTinhRateRowSave(save.getAttribute('data-x2-btinh-rate-save')); return true; }
      const reset = e.target.closest('[data-x2-btinh-rate-reset]');
      if (reset) { handleX2BaoTinhRateRowReset(reset.getAttribute('data-x2-btinh-rate-reset')); return true; }
      return false;
    });
    // ── BỘ LỌC KỲ (Tuần / Tháng / Năm) — dùng chung ô thống kê + bảng lịch sử ──
    safeOn('x2-btinh-period-bar', 'click', (e) => {
      if (!e || !e.target || typeof e.target.closest !== 'function') return false;
      const dir = e.target.closest('[data-x2-btinh-period-dir]');
      if (dir) { shiftX2BaoTinhFilter(dir.getAttribute('data-x2-btinh-period-dir')); return true; }
      const mode = e.target.closest('[data-x2-btinh-period]');
      if (mode) { setX2BaoTinhFilterMode(mode.getAttribute('data-x2-btinh-period')); return true; }
      return false;
    });
    // ── THẺ KHO NAN (launcher Xưởng 2 — tab Công Đoạn) ──
    // PHIẾU KHO: gạt Phiếu Xuất ⇄ Xử Lý Lỗi; gắn lô (danh sách thẻ, chọn nhiều,
    // mỗi lô sửa được số lượng); sổ theo kỳ Ngày/Tuần/Tháng; Ban lãnh đạo duyệt.
    safeOn('x2-kho-type-xuat', 'click', () => setKhoNoteType('xuat'));
    safeOn('x2-kho-type-scr', 'click', () => setKhoNoteType('xu_ly'));
    safeOn('x2-kho-note-form', 'submit', handleKhoNoteSubmit);
    safeOn('btn-kho-note-reset', 'click', () => resetX2KhoNoteForm(false));
    safeOn('x2-kho-bulk-toggle', 'click', toggleKhoBulkEntry);
    safeOn('x2-kho-bulk-add-row', 'click', khoBulkAddRow);
    safeOn('x2-kho-bulk-rows', 'click', khoBulkOnClick);
    safeOn('x2-kho-bulk-rows', 'paste', khoBulkOnPaste);
    safeOn('x2-kho-bulk-rows', 'input', renderX2KhoCalc);
    safeOn('x2-kho-purpose', 'change', khoOnPurposeChange); // đổi mục đích → lọc lại lô nguồn + bỏ lô không khớp
    safeOn('x2-kho-purpose-note', 'input', renderX2KhoCalc);
    safeOn('x2-kho-source', 'change', () => { fillX2KhoSizeSuggestions(); renderX2KhoCalc(); });
    safeOn('x2-kho-method', 'change', () => { fillX2KhoSizeSuggestions(); renderX2KhoCalc(); });
    safeOn('x2-kho-size', 'input', () => { syncX2KhoTopSizeFields(); renderX2KhoCalc(); });
    safeOn('x2-kho-qty', 'input', renderX2KhoCalc);
    safeOn('x2-kho-top-picker', 'click', khoOnTopPickerClick);
    ['x2-kho-top-location', 'x2-kho-top-length', 'x2-kho-top-width',
     'x2-kho-top-thickness', 'x2-kho-top-type', 'x2-kho-top-use']
      .forEach(id => safeOn(id, 'input', renderX2KhoCalc));
    safeOn('x2-kho-top-type', 'change', renderX2KhoCalc);
    safeOn('x2-kho-top-use', 'change', renderX2KhoCalc);
    safeOn('x2-kho-lots-btn', 'click', () => khoToggleLotsPanel());
    safeOn('x2-kho-lots-search', 'input', (e) => khoSetLotsQuery(e.target.value));
    safeOn('x2-kho-lots-qty-search', 'input', (e) => khoSetLotsQtyQuery(e.target.value)); // tìm THEO SỐ LƯỢNG (kết hợp VÀ)
    safeOn('x2-kho-lots-list', 'click', khoOnLotsPanelClick);
    safeOn('x2-kho-lots-list', 'input', khoOnLotsQtyInput); // ô số lượng của từng lô đã chọn
    safeOn('x2-kho-pending-rows', 'click', khoOnPendingClick);
    safeOn('x2-kho-pick-all', 'click', khoPickAllPending);
    safeOn('x2-kho-approve-all', 'click', khoApprovePicked);
    safeOn('x2-kho-wip-bar', 'click', khoOnWipClick);
    safeOn('btn-toggle-x2kho-table', 'click', toggleX2KhoTable);
    safeOn('btn-toggle-x2kho-stock', 'click', toggleX2KhoStockTable);
    safeOn('x2-kho-period-day', 'click', () => setKhoPeriodMode('day'));
    safeOn('x2-kho-period-tuan', 'click', () => setKhoPeriodMode('tuan'));
    safeOn('x2-kho-period-thang', 'click', () => setKhoPeriodMode('thang'));
    safeOn('x2-kho-from', 'change', renderX2KhoLedger);
    safeOn('x2-kho-to', 'change', renderX2KhoLedger);
    safeOn('x2-kho-search', 'input', renderX2KhoLedger);
    safeOn('x2-kho-show-used', 'change', (e) => khoSetShowUsed(e.target.checked));
    safeOn('x2-kho-backfill-btn', 'click', khoBackfillFromLegacy);
    // CHI TIẾT CẢNH BÁO TỒN KHO — 2 chip ⚠ trên thanh tồn (ủy nhiệm vì innerHTML vẽ lại)
    const khoStockBarEl = document.getElementById('x2-kho-stock-bar');
    if (khoStockBarEl && !khoStockBarEl.dataset.warnWired) {
      khoStockBarEl.dataset.warnWired = '1';
      khoStockBarEl.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('[data-kho-warn]') : null;
        if (b) openKhoWarnModal(b.getAttribute('data-kho-warn'));
      });
    }
    const khoWarnBodyEl = document.getElementById('kho-warn-body');
    if (khoWarnBodyEl && !khoWarnBodyEl.dataset.wired) {
      khoWarnBodyEl.dataset.wired = '1';
      khoWarnBodyEl.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        const edit = t.closest('[data-kho-warn-edit]');
        if (edit) {
          const id = edit.getAttribute('data-kho-warn-edit');
          if (window.app && window.app.openEditModal) window.app.openEditModal(id);
          closeKhoWarnModal();
          return;
        }
        const card = t.closest('[data-kho-warn-card]');
        if (card) { closeKhoWarnModal(); x2OpenCard(card.getAttribute('data-kho-warn-card')); return; }
        const ack = t.closest('[data-kho-warn-ack]');
        if (ack) { khoAckOverAlloc(ack.getAttribute('data-kho-warn-ack')); return; }
        const un = t.closest('[data-kho-warn-unack]');
        if (un) { khoClearOverAck(un.getAttribute('data-kho-warn-unack')); return; }
      });
    }
    safeOn('btn-close-kho-warn', 'click', closeKhoWarnModal);
    safeOn('btn-kho-warn-ok', 'click', closeKhoWarnModal);
    const khoWarnOvEl = document.getElementById('modal-kho-warn');
    if (khoWarnOvEl && !khoWarnOvEl.dataset.wired) {
      khoWarnOvEl.dataset.wired = '1';
      khoWarnOvEl.addEventListener('click', (e) => { if (e.target === khoWarnOvEl) closeKhoWarnModal(); });
      khoWarnOvEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeKhoWarnModal(); });
    }
    safeOn('x2-kho-day-cards', 'click', khoOnLedgerClick); // Mở lại / Xóa dòng XUẤT đã duyệt (chỉ admin)
    safeOn('btn-kho-add-manual', 'click', () => openTransferKhoModal('new')); // Nhập Kho thủ công trên cột Kho
    // ── THÊM NHIỀU LÔ VÀO KHO (nạp Excel / dán bảng) ──
    wireKhoAddMultiEvents(); // wiring nút #btn-kho-add-multi + modal #modal-kho-add-multi (b렴 trong batch-modals.js)
    // ── Thẻ THAN HÓA + SẤY: định mức 1 lần than hóa + thu gọn bảng Kanban ──
    // (Số lần than hóa thật của nhóm + giờ sự cố cho phép của ngày: ô nhập trong
    // bảng thống kê → lưu khi rời ô)
    safeOn('x2-say-day-rows', 'change', onSayTimesChange);
    safeOn('x2-say-day-rows', 'change', onSayIncidentChange);
    // LƯU NGAY KHI ĐANG GÕ (input) — im lặng, không toast/không vẽ lại. Cần thiết vì
    // `change` không bao giờ bắn nếu bảng bị renderAll() dựng lại giữa lúc gõ.
    safeOn('x2-say-day-rows', 'input', onSayIncidentInput);
    // Giờ SỰ CỐ CHO PHÉP trên ĐẦU THẺ NGÀN của 7 thẻ Xưởng 2 (uỷ nhiệm document —
    // ô nằm trong bảng lịch sử của từng thẻ, đổi thẻ là phần tử khác)
    document.addEventListener('change', (e) => {
      const t = e && e.target;
      if (!t || typeof t.getAttribute !== 'function') return;
      if (t.getAttribute && t.getAttribute('data-x2-incident')) onStageIncidentChange(e);
    });
    document.addEventListener('input', (e) => {
      const t = e && e.target;
      if (!t || typeof t.getAttribute !== 'function') return;
      if (t.getAttribute && t.getAttribute('data-x2-incident')) onStageIncidentInput(e);
    });

    // ── BÁO CÁO SỰ CỐ (tab Công Đoạn SX — js/x2-incidents.js) ──
    // Nút mở trên thanh tiêu đề + chip "＋ Báo cáo" / "🧾 N phiếu" trong thẻ ngày
    safeOn('btn-incident-reports', 'click', () => openIncidentReports());
    safeOn('btn-open-mech-incidents', 'click', openMechanicalIncidentCenter);
    safeOn('btn-inc-mech-new', 'click', showMechanicalIncidentForm);
    safeOn('btn-open-mech-work-plan', 'click', openMechWorkPlan);
    safeOn('btn-close-mech-work-plan', 'click', closeMechWorkPlan);
    safeOn('btn-add-mech-work-plan', 'click', startMechWorkPlan);
    safeOn('btn-mech-work-date-prev', 'click', () => shiftMechWorkPlanDate(-1));
    safeOn('btn-mech-work-date-next', 'click', () => shiftMechWorkPlanDate(1));
    safeOn('btn-mech-work-date-today', 'click', setMechWorkPlanDateToday);
    safeOn('btn-mech-work-date-all', 'click', showAllMechWorkPlanDates);
    safeOn('mech-work-date-filter', 'change', renderMechWorkPlanList);
    safeOn('mech-work-status-filter', 'change', renderMechWorkPlanList);
    safeOn('btn-cancel-mech-work-edit', 'click', cancelMechWorkPlanEdit);
    safeOn('mech-work-plan-form', 'submit', handleMechWorkPlanSubmit);
    safeOn('mech-work-plan-list', 'click', onMechWorkPlanListClick);
    const mechPlanModal = document.getElementById('modal-mech-work-plan');
    if (mechPlanModal) {
      mechPlanModal.addEventListener('click', (e) => { if (e.target === mechPlanModal) closeMechWorkPlan(); });
    }
    document.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && document.getElementById('modal-mech-work-plan')?.classList.contains('show')) {
        closeMechWorkPlan();
      }
      if (e && e.key === 'Escape' && document.getElementById('modal-x2-incidents')?.classList.contains('is-mech-center')) {
        closeIncidentReports();
      }
    });
    safeOn('btn-close-x2-incidents', 'click', closeIncidentReports);
    safeOn('btn-inc-close', 'click', closeIncidentReports);
    safeOn('btn-inc-save', 'click', handleIncidentSubmit);
    safeOn('btn-inc-reset', 'click', resetIncidentForm);
    safeOn('inc-start', 'change', syncIncidentHoursFromTimes);
    safeOn('inc-end', 'change', syncIncidentHoursFromTimes);
    safeOn('inc-filter-month', 'change', onIncidentFiltersChange);
    safeOn('inc-filter-stage', 'change', onIncidentFiltersChange);
    safeOn('inc-filter-status', 'change', onIncidentFiltersChange);
    safeOn('inc-search', 'input', onIncidentFiltersChange);
    safeOn('inc-list-area', 'click', onIncidentReportsClick);
    // Chip trong thẻ ngày nằm ngoài modal → uỷ nhiệm click trên document
    document.addEventListener('click', (e) => {
      try { onIncidentChipClick(e); } catch (err) { /* không chặn thao tác khác */ }
    });
    // Bấm nền mờ đóng modal · Esc đóng modal (ưu tiên đóng trước các lớp khác)
    const incModal = document.getElementById('modal-x2-incidents');
    if (incModal) {
      incModal.addEventListener('click', (e) => { if (e.target === incModal) closeIncidentReports(); });
    }
    document.addEventListener('keydown', (e) => {
      if (!e || e.key !== 'Escape') return;
      const m = document.getElementById('modal-x2-incidents');
      if (m && m.classList.contains('show')) { closeIncidentReports(); e.stopPropagation(); }
    }, true);
    // POPUP "Định mức" — bảng theo tháng 4 cột phút/lần (Ván/Bullig) + m³/lần lô cũ
    safeOn('btn-x2-say-rate', 'click', openX2SayRateModal);
    safeOn('btn-close-x2-say-rate', 'click', closeX2SayRateModal);
    safeOn('btn-x2sr-add-month', 'click', handleX2SayRateAddMonth);
    // Uỷ nhiệm click trong bảng định mức: nút Lưu / Khôi phục của từng HÀNG tháng
    safeOn('x2-say-rate-rows', 'click', (e) => {
      const t = e.target;
      const saveBtn = t.closest ? t.closest('[data-x2sr-save]') : null;
      if (saveBtn) { handleX2SayRateRowSave(saveBtn.getAttribute('data-x2sr-save')); return; }
      const resetBtn = t.closest ? t.closest('[data-x2sr-reset]') : null;
      if (resetBtn) { handleX2SayRateRowReset(resetBtn.getAttribute('data-x2sr-reset')); return; }
    });
    safeOn('btn-toggle-kanban-board', 'click', toggleX2KanbanBoard);
    // CHẾ ĐỘ XEM KANBAN: THẺ ⇄ BẢNG (11/2026) — nút trên thanh công cụ Kanban
    safeOn('btn-kanban-density', 'click', toggleKanbanDensity);
    // ── BẢNG ĐIỀU KHIỂN LÒ SẤY (thẻ Than Hóa + Sấy — js/kiln.js) ──
    // 2 tab chuyển khung: Bảng Điều Khiển (mặc định) ↔ Bảng Dữ Liệu (Kanban cũ)
    safeOn('x2-say-tab-ctrl', 'click', () => switchX2SayFrame('ctrl'));
    safeOn('x2-say-tab-data', 'click', () => switchX2SayFrame('data'));
    // Bảng lò: chạm thẻ = menu Thêm · icon kho / nút Vào Kho = chuyển nhanh;
    // kéo thẻ lò thả vào ô KHO = chuyển nhanh (desktop). Bấm ra ngoài = đóng menu.
    safeOn('x2-kiln-board', 'click', onKilnBoardClick);
    safeOn('x2-kiln-board', 'dragstart', kilnTileDragStart);
    safeOn('x2-kiln-kho-drop', 'dragover', onKilnKhoDragOver);
    safeOn('x2-kiln-kho-drop', 'dragleave', onKilnKhoDragLeave);
    safeOn('x2-kiln-kho-drop', 'drop', onKilnKhoDrop);
    safeOn('btn-close-kiln-quick-kho', 'click', closeKilnQuickTransferModal);
    safeOn('btn-cancel-kiln-quick-kho', 'click', closeKilnQuickTransferModal);
    safeOn('kiln-quick-kho-form', 'submit', handleKilnQuickTransferSubmit);
    safeOn('modal-kiln-quick-kho', 'click', (e) => {
      if (e.target === e.currentTarget) closeKilnQuickTransferModal();
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest || !e.target.closest('.kiln-tile')) closeKilnMenus();
    });
    // ── THẺ "ĐỘ ẨM LÒ SẤY" (tab QC — ma trận ngày × lò, tối ưu điện thoại) ──
    safeOn('btn-kiln-hum-save', 'click', saveKilnHumidityForm);
    safeOn('btn-kiln-th-save', 'click', handleKilnThresholdSave);
    // Bấm ô QUÁ KHỨ trên ma trận → hộp thoại sửa nhanh (nhập số mới / xóa)
    safeOn('kiln-hum-matrix', 'click', onKilnMatrixClick);
    // Click ủy quyền trong bảng lịch sử cắt/chọn + bổ ống: sửa / xóa lượt
    document.addEventListener('click', (e) => {
      const cutDay = e.target.closest && e.target.closest('[data-x2-cut-day]');
      if (cutDay) { openX2CutDayModal(cutDay.getAttribute('data-x2-cut-day')); return; }
      const cutEdit = e.target.closest && e.target.closest('[data-x2-cut-edit]');
      if (cutEdit) { editXuong2Cut(cutEdit.getAttribute('data-x2-cut-edit')); return; }
      const cutDel = e.target.closest && e.target.closest('[data-x2-cut-delete]');
      if (cutDel) { deleteXuong2Cut(cutDel.getAttribute('data-x2-cut-delete')); return; }
      // Click ủy quyền lịch sử BỐC LUỒNG: mở popup chi tiết ngày / sửa / xóa lượt
      const blgDay = e.target.closest && e.target.closest('[data-x2-blg-day]');
      if (blgDay) { openX2BoluongDayModal(blgDay.getAttribute('data-x2-blg-day')); return; }
      const blgEdit = e.target.closest && e.target.closest('[data-x2-blg-edit]');
      if (blgEdit) { editXuong2Boluong(blgEdit.getAttribute('data-x2-blg-edit')); return; }
      const blgDel = e.target.closest && e.target.closest('[data-x2-blg-delete]');
      if (blgDel) { deleteXuong2Boluong(blgDel.getAttribute('data-x2-blg-delete')); return; }
      // Click ủy quyền bảng lịch sử HỖ TRỢ + CÔNG ĐOẠN LẺ: sửa / xóa công việc
      const htEdit = e.target.closest && e.target.closest('[data-x2-ht-edit]');
      if (htEdit) { editXuong2HoTro(htEdit.getAttribute('data-x2-ht-edit')); return; }
      const htDel = e.target.closest && e.target.closest('[data-x2-ht-delete]');
      if (htDel) { deleteXuong2HoTro(htDel.getAttribute('data-x2-ht-delete')); return; }
      // ── Click ủy quyền 3 THẺ XƯỞNG 1: sửa / xóa lượt ──
      const x1SsTg = e.target.closest && e.target.closest('[data-x1-ss-toggle]');
      if (x1SsTg) { x1SsToggleTimeline(x1SsTg.getAttribute('data-x1-ss-toggle')); return; }
      const x1COEdit = e.target.closest && e.target.closest('[data-x1-cat-ong-edit]');
      if (x1COEdit) { editX1CatOng(x1COEdit.getAttribute('data-x1-cat-ong-edit')); return; }
      const x1CODel = e.target.closest && e.target.closest('[data-x1-cat-ong-delete]');
      if (x1CODel) { deleteX1CatOng(x1CODel.getAttribute('data-x1-cat-ong-delete')); return; }
      const x1SSEdit = e.target.closest && e.target.closest('[data-x1-say-sinh-edit]');
      if (x1SSEdit) { editX1SaySinh(x1SSEdit.getAttribute('data-x1-say-sinh-edit')); return; }
      const x1SSDel = e.target.closest && e.target.closest('[data-x1-say-sinh-delete]');
      if (x1SSDel) { deleteX1SaySinh(x1SSDel.getAttribute('data-x1-say-sinh-delete')); return; }
      const x1BEEdit = e.target.closest && e.target.closest('[data-x1-boc-edit]');
      if (x1BEEdit) { editX1Boc(x1BEEdit.getAttribute('data-x1-boc-edit')); return; }
      const x1BEDel = e.target.closest && e.target.closest('[data-x1-boc-delete]');
      if (x1BEDel) { deleteX1Boc(x1BEDel.getAttribute('data-x1-boc-delete')); return; }
      // 5 công đoạn đuôi — thuộc tính DÙNG CHUNG: data-x1-edit/delete + data-x1-card
      const x1CE = e.target.closest && e.target.closest('[data-x1-edit]');
      if (x1CE) { const sp = x1ChainSpec(x1CE.getAttribute('data-x1-card')); if (sp) { editX1Chain(sp, x1CE.getAttribute('data-x1-edit')); return; } }
      const x1CD = e.target.closest && e.target.closest('[data-x1-delete]');
      if (x1CD) { const sp = x1ChainSpec(x1CD.getAttribute('data-x1-card')); if (sp) { deleteX1Chain(sp, x1CD.getAttribute('data-x1-delete')); return; } }
      // Chip tháng đã đặt định mức bốc luồng → nạp tháng + số kg/h vào ô nhập
      const blgRateChip = e.target.closest && e.target.closest('[data-x2-boluong-rate]');
      if (blgRateChip) {
        const m = blgRateChip.getAttribute('data-x2-boluong-rate');
        const selEl = document.getElementById('x2-blg-rate-month');
        if (selEl && m) { selEl.value = m; renderX2BoluongRateBar(); }
        return;
      }
      // Chip tháng đã đặt định mức → nạp tháng + số kg/h vào ô nhập để sửa lại
      const rateChip = e.target.closest && e.target.closest('[data-x2-ong-rate]');
      if (rateChip) {
        const m = rateChip.getAttribute('data-x2-ong-rate');
        const selEl = document.getElementById('x2-ong-rate-month');
        if (selEl && m) { selEl.value = m; renderX2BoOngRateBar(); }
        return;
      }
      const ongDay = e.target.closest && e.target.closest('[data-x2-bo-ong-day]');
      if (ongDay) { openX2BoOngDayModal(ongDay.getAttribute('data-x2-bo-ong-day')); return; }
      const ongEdit = e.target.closest && e.target.closest('[data-x2-ong-edit]');
      if (ongEdit) { editXuong2BoOng(ongEdit.getAttribute('data-x2-ong-edit')); return; }
      const ongDel = e.target.closest && e.target.closest('[data-x2-ong-delete]');
      if (ongDel) { deleteXuong2BoOng(ongDel.getAttribute('data-x2-ong-delete')); return; }
      // Chip tháng đã đặt định mức bào thô → nạp tháng + số thanh/h vào ô nhập
      const btRateChip = e.target.closest && e.target.closest('[data-x2-bt-rate]');
      if (btRateChip) {
        const m = btRateChip.getAttribute('data-x2-bt-rate');
        const selEl = document.getElementById('x2-bt-rate-month');
        if (selEl && m) { selEl.value = m; renderX2BaoThoRateBar(); }
        return;
      }
      const btEdit = e.target.closest && e.target.closest('[data-x2-bt-edit]');
      if (btEdit) { editXuong2BaoTho(btEdit.getAttribute('data-x2-bt-edit')); return; }
      const btDel = e.target.closest && e.target.closest('[data-x2-bt-delete]');
      if (btDel) { deleteXuong2BaoTho(btDel.getAttribute('data-x2-bt-delete')); return; }
      // Chip tháng đã đặt định mức chọn nan → nạp tháng + số thanh/h vào ô nhập
      const cnRateChip = e.target.closest && e.target.closest('[data-x2-cn-rate]');
      if (cnRateChip) {
        const m = cnRateChip.getAttribute('data-x2-cn-rate');
        const selEl = document.getElementById('x2-cn-rate-month');
        if (selEl && m) { selEl.value = m; renderX2ChonNanRateBar(); }
        return;
      }
      const cnMore = e.target.closest && e.target.closest('[data-x2-cn-more]');
      if (cnMore) { showMoreX2ChonNan(); return; }
      const cnEdit = e.target.closest && e.target.closest('[data-x2-cn-edit]');
      if (cnEdit) { editXuong2ChonNan(cnEdit.getAttribute('data-x2-cn-edit')); return; }
      const cnDel = e.target.closest && e.target.closest('[data-x2-cn-delete]');
      if (cnDel) { deleteXuong2ChonNan(cnDel.getAttribute('data-x2-cn-delete')); return; }
      // Chip tháng đã đặt định mức Bullig → nạp tháng + công đoạn + số thanh/h vào ô nhập
      const blRateChip = e.target.closest && e.target.closest('[data-x2-bl-rate]');
      if (blRateChip) {
        const m = blRateChip.getAttribute('data-x2-bl-rate');
        const kind = blRateChip.getAttribute('data-x2-bl-rate-kind') || 'gc';
        const selEl = document.getElementById('x2-bl-rate-month');
        const kindEl = document.getElementById('x2-bl-rate-kind');
        if (kindEl) kindEl.value = kind;
        if (selEl && m) { selEl.value = m; renderX2BulligRateBar(); }
        return;
      }
      const blEdit = e.target.closest && e.target.closest('[data-x2-bl-edit]');
      if (blEdit) { editXuong2Bullig(blEdit.getAttribute('data-x2-bl-edit')); return; }
      const blDel = e.target.closest && e.target.closest('[data-x2-bl-delete]');
      if (blDel) { deleteXuong2Bullig(blDel.getAttribute('data-x2-bl-delete')); return; }
      // Sửa / Xóa lượt CẮT VÁN (uỷ nhiệm trong thẻ ngày)
      const cvEdit = e.target.closest && e.target.closest('[data-x2-cv-edit]');
      if (cvEdit) { editXuong2CatVan(cvEdit.getAttribute('data-x2-cv-edit')); return; }
      const cvDel = e.target.closest && e.target.closest('[data-x2-cv-delete]');
      if (cvDel) { deleteXuong2CatVan(cvDel.getAttribute('data-x2-cv-delete')); return; }
      // Sửa / Xóa lượt BÀO VÁN (uỷ nhiệm trong thẻ ngày)
      const bvEdit = e.target.closest && e.target.closest('[data-x2-bv-edit]');
      if (bvEdit) { editXuong2BaoVan(bvEdit.getAttribute('data-x2-bv-edit')); return; }
      const bvDel = e.target.closest && e.target.closest('[data-x2-bv-delete]');
      if (bvDel) { deleteXuong2BaoVan(bvDel.getAttribute('data-x2-bv-delete')); return; }
      // Chip tháng đã đặt định mức bào tinh → nạp tháng + số thanh/h vào ô nhập
      // Chip tháng ĐÃ ĐẶT ĐỊNH MỨC ÉP VÁN (m³/h) → nạp tháng vào ô nhập
      const epvRateChip = e.target.closest && e.target.closest('[data-x2-epv-rate]');
      if (epvRateChip) {
        const m = epvRateChip.getAttribute('data-x2-epv-rate');
        const selEl = document.getElementById('x2-epv-rate-month');
        if (selEl && m) { selEl.value = m; renderX2EpVanRateBar(); }
        return;
      }
      const btinhEdit = e.target.closest && e.target.closest('[data-x2-btinh-edit]');
      if (btinhEdit) { editXuong2BaoTinh(btinhEdit.getAttribute('data-x2-btinh-edit')); return; }
      const btinhDel = e.target.closest && e.target.closest('[data-x2-btinh-delete]');
      if (btinhDel) { deleteXuong2BaoTinh(btinhDel.getAttribute('data-x2-btinh-delete')); return; }
    });
  }

export {
  pushUndo,
  setupEventListeners,
  undoLastAction,
  updateUndoButton
};
