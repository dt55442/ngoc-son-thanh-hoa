// ===========================================================
// js/hr-attendance.js - tach tu js/hr.js (dot 1 - lat cat 5). KHONG import nguoc hr.js.
// hr.js goi initHrAttendance(ctx) va truyen phu thuoc; hanh vi/schema/API giu nguyen.
// ===========================================================
export function initHrAttendance(ctx) {
  const { ATT_STATUS, HR_DEPARTMENTS, RECRUIT_STATUS, approvedLeaveOn, attRecordOfMap, canApproveLeave, checkinRecordOf, escapeHTML, fmtDateDMY, fmtHm, fmtHour, hrAssignmentScheduleOf, hrAssignmentStartMin, hrAssignmentsOf, hrBoardOpenAssign, hrCloseOpenCard, hrCountEmployeesAtPosition, hrDeptAliasOf, hrDeptMergeCheckedGet, hrDeptMergeCheckedSet, hrDeptOptions, hrDockClose, hrEmpById, hrEmpName, hrIsRestDay, hrMoreRowHtml, hrOpenCard, hrPosById, hrPosName, hrRowsLimit, hrScheduleIcons, hrShiftCfg, hrShiftDateISO, hrShortName, hrSplitAssignmentHoursDate, hrStripDiacritics, hrTodayISO, migrateHrDeptMerge, openPositionModal, pendingLeaveOn, renderHrBoard, renderHrView, requireEditPermission, saveHrData, showToast, state, trackDeleted, updateHrCardGrid } = ctx || {};

  const HR_EVAL_VIEW_KEY = 'bamboo_tracker_hr_eval_view_v1';
  var workerEvaluationEfficiencyProvider;
  function attRecordOf(employeeId, date) {
    return attRecordOfMap().get(`${employeeId}|${date}`) || null;
  }
  // Trạng thái chấm công hiển thị: 'work' | 'absent' | 'leave' (phép đã duyệt) | '' (chưa chấm)
  function attStatusOf(employeeId, date) {
    const rec = attRecordOf(employeeId, date);
    if (rec && (rec.status === 'work' || rec.status === 'absent')) return rec.status;
    if (approvedLeaveOn(employeeId, date)) return 'leave';
    return '';
  }

  function ensureAttRecord(employeeId, date) {
    let rec = attRecordOf(employeeId, date);
    if (!rec) {
      rec = { id: `att-${date}-${employeeId}`, date, employeeId, status: 'work', positions: [], note: '', createdAt: new Date().toISOString() };
      state.hrAttendance.push(rec);
    }
    return rec;
  }

  function setAttendanceStatus(employeeId, date, status) {
    if (!requireEditPermission()) return;
    const idx = (state.hrAttendance || []).findIndex(a => a.employeeId === employeeId && a.date === date);
    const rec = idx !== -1 ? state.hrAttendance[idx] : null;
    if (status === '') {
      // Bỏ chấm: xóa hẳn bản ghi (hỏi lại nếu đã có phân vị / ghi chú)
      if (rec && (((rec.positions || []).length) || (rec.note || '').trim())) {
        if (!confirm('Bỏ chấm sẽ xóa cả phân vị & ghi chú của ngày này. Tiếp tục?')) { renderHrAttendanceCard(); return; }
      }
      if (rec) { trackDeleted('hrAttendance', rec.id); state.hrAttendance.splice(idx, 1); }
      saveHrData();
      renderHrAttendanceCard();
      showToast(`Đã bỏ chấm công ${hrEmpName(employeeId)} ngày ${fmtDateDMY(date)}`, 'info');
      return;
    }
    if (status !== 'work' && status !== 'absent') return;
    const r = ensureAttRecord(employeeId, date);
    r.status = status;
    r.updatedAt = new Date().toISOString();
    saveHrData();
    renderHrAttendanceCard();
    showToast(status === 'work'
      ? `Đã chấm ĐI LÀM: ${hrEmpName(employeeId)} (${fmtDateDMY(date)})`
      : `Đã ghi VẮNG (không phép): ${hrEmpName(employeeId)} (${fmtDateDMY(date)})`, status === 'work' ? 'success' : 'info');
  }

  // Bật/tắt 1 vị trí trong ngày. Nếu ngày chưa chấm → tự chấm "Đi làm".
  function toggleAttendancePosition(employeeId, date, positionId) {
    if (!requireEditPermission()) return;
    if (attStatusOf(employeeId, date) === 'leave') {
      showToast(`${hrEmpName(employeeId)} đang nghỉ CÓ PHÉP (đơn đã duyệt) — không phân vị trí.`, 'info');
      return;
    }
    const autoWork = !attRecordOf(employeeId, date);
    const r = ensureAttRecord(employeeId, date);
    r.positions = Array.isArray(r.positions) ? r.positions : [];
    const i = r.positions.indexOf(positionId);
    if (i === -1) {
      r.positions.push(positionId);
      const emp = hrEmpById(employeeId);
      if (emp && !(emp.skills || []).includes(positionId)) {
        showToast(`Lưu ý: ${hrEmpName(employeeId)} chưa có kỹ năng "${hrPosName(positionId)}" — vẫn cho phân nếu thực tế làm được.`, 'info');
      }
    } else {
      r.positions.splice(i, 1);
    }
    r.updatedAt = new Date().toISOString();
    saveHrData();
    renderHrAttendanceCard();
    if (autoWork) showToast(`Đã chấm ĐI LÀM: ${hrEmpName(employeeId)} (${fmtDateDMY(date)})`, 'success');
  }

  function setAttendanceNote(employeeId, date, note) {
    if (!requireEditPermission()) return;
    const rec = attRecordOf(employeeId, date);
    if (!rec) {
      if (!(note || '').trim()) return; // chưa chấm + ghi chú rỗng → bỏ qua
      const r = ensureAttRecord(employeeId, date);
      r.note = (note || '').trim();
      r.updatedAt = new Date().toISOString();
      saveHrData();
      return;
    }
    rec.note = (note || '').trim();
    rec.updatedAt = new Date().toISOString();
    saveHrData(); // cố ý KHÔNG render lại — tránh mất focus khi đang gõ
  }
  // Điều hướng ngày trên bảng chấm công
  function hrAttSetDate(iso) {
    state.hrAttDate = /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? iso : hrTodayISO();
    renderHrAttendanceCard();
  }
  function hrAttShiftDay(delta) { hrAttSetDate(hrShiftDateISO(state.hrAttDate || hrTodayISO(), delta)); }
  function hrAttGoToday() { hrAttSetDate(hrTodayISO()); }
  function hrAttSetMonth(v) {
    state.hrAttMonth = /^\d{4}-\d{2}$/.test(String(v || '')) ? v : hrTodayISO().slice(0, 7);
    renderHrAttendanceStats();
  }

  // Vị trí hiển thị theo BỘ PHẬN của nhân viên: chọn bộ phận nào thì chỉ hiện
  // vị trí của bộ phận đó + vị trí chưa phân bộ phận (dùng chung) + những vị trí
  // người đó đã có kỹ năng (★) để vẫn phân được khi kỹ năng chéo bộ phận.
  // Sắp xếp: kỹ năng có sẵn (★) lên đầu, còn lại theo thứ tự danh mục.
  function attPositionsFor(emp) {
    const skills = (emp && emp.skills) || [];
    const dept = (emp && emp.department) || '';
    const all = state.hrPositions || [];
    const visible = all.filter(p => !p.department || p.department === dept || skills.includes(p.id));
    return [...visible.filter(p => skills.includes(p.id)), ...visible.filter(p => !skills.includes(p.id))];
  }

  function renderHrAttendanceCard() {
    if (!state.hrAttDate) state.hrAttDate = hrTodayISO();
    const dateInput = document.getElementById('hr-att-date');
    if (dateInput && dateInput.value !== state.hrAttDate) dateInput.value = state.hrAttDate;
    const dept = document.getElementById('hr-att-filter-dept')?.value || 'all';
    const q = hrStripDiacritics(document.getElementById('hr-att-search')?.value || '');

    // Lọc đang làm việc (+ người ĐÃ NGHỈ VIỆC nhưng CHƯA qua ngày nghỉ — vẫn
    // hiện trên chấm công để chấm đủ ngày làm cuối) + bộ phận + tìm nhanh,
    // rồi sắp xếp theo NHÓM BỘ PHẬN (Văn Phòng -> Cơ Điện -> QC -> Xưởng 1 -> Xưởng 2 -> Lò Hơi),
    // trong cùng bộ phận xếp theo tên.
    const deptOrder = d => { const i = HR_DEPARTMENTS.indexOf(d); return i === -1 ? HR_DEPARTMENTS.length : i; };
    const list = (state.hrEmployees || []).filter(e => {
      const st = e.status || 'active';
      if (st === 'quit') {
        const qd = String(e.quitDate || '');
        return /^\d{4}-\d{2}-\d{2}$/.test(qd) && qd >= state.hrAttDate; // hiện tới ngày nghỉ việc
      }
      return st === 'active';
    })
      .filter(e => dept === 'all' || e.department === dept)
      .filter(e => !q || hrStripDiacritics(`${e.name || ''} ${e.code || ''}`).includes(q))
      .sort((a, b) => deptOrder(a.department) - deptOrder(b.department) ||
        String(a.name || '').localeCompare(String(b.name || ''), 'vi'));

    // Đếm tổng hợp theo ngày + số người mỗi vị trí (để tổ trưởng nhìn bao quát)
    let work = 0, leave = 0, absent = 0, unmarked = 0;
    const posCount = {};
    list.forEach(e => {
      const st = attStatusOf(e.id, state.hrAttDate);
      if (st === 'work') {
        work++;
        (attRecordOf(e.id, state.hrAttDate)?.positions || []).forEach(pid => { posCount[pid] = (posCount[pid] || 0) + 1; });
      }
      else if (st === 'leave') leave++;
      else if (st === 'absent') absent++;
      else unmarked++;
    });

    const chipsEl = document.getElementById('hr-att-chips');
    if (chipsEl) {
      const posPart = Object.keys(posCount).map(pid => `${escapeHTML(hrPosName(pid))}: <strong>${posCount[pid]}</strong>`).join(' · ');
      chipsEl.innerHTML =
        `<span class="hr-stat-chip"><i data-lucide="users"></i> Tổng: <strong>${list.length}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="check-circle-2"></i> Đi làm: <strong>${work}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="calendar-check"></i> Nghỉ có phép: <strong>${leave}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="user-x"></i> Vắng: <strong>${absent}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="circle-dashed"></i> Chưa chấm: <strong>${unmarked}</strong></span>` +
        (posPart ? `<span class="hr-stat-chip"><i data-lucide="git-branch"></i> Phân vị: ${posPart}</span>` : '');
    }

    const countEl = document.getElementById('hr-att-count');
    if (countEl) countEl.textContent = `Ngày ${fmtDateDMY(state.hrAttDate)}`;

    const tbody = document.getElementById('hr-att-body');
    if (!tbody) return;
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding:26px;color:var(--text-muted);">
        <i data-lucide="clipboard-list" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>Chưa có nhân viên đang làm việc. Thêm nhân viên ở bảng trên.</p></td></tr>`;
      hrScheduleIcons();
      return;
    }

    const shownList = list.slice(0, hrRowsLimit.attendance);
    tbody.innerHTML = shownList.map(e => {
      const st = attStatusOf(e.id, state.hrAttDate);
      const rec = attRecordOf(e.id, state.hrAttDate);
      const leaveL = approvedLeaveOn(e.id, state.hrAttDate);
      const pendL = pendingLeaveOn(e.id, state.hrAttDate);
      const skills = e.skills || [];
      const ci = checkinRecordOf(e.id, state.hrAttDate);
      const ciBadge = ci ? `<br><span class="hr-emp-code" style="font-size:0.68rem;color:var(--text-muted);" title="Giờ máy chấm công đã nạp">⏱ ${escapeHTML(ci.in || '?')}${ci.out ? '–' + escapeHTML(ci.out) : ''}</span>` : '';

      // Ngày có đơn nghỉ ĐÃ DUYỆT → hiển thị chip, khóa select (trừ khi đã
      // chấm tay "Đi làm" — trường hợp hủy nghỉ, đơn vẫn quản lý ở tab nghỉ phép)
      let statusCell;
      if (st === 'leave') {
        statusCell = `<span class="hr-chip warn" title="Có đơn nghỉ đã được ban lãnh đạo duyệt">Nghỉ Có Phép ✓</span>`;
      } else {
        statusCell = `<select data-att-emp="${escapeHTML(e.id)}" data-att-field="status" title="Chọn trạng thái đi làm ngày này">
          <option value="" ${st === '' ? 'selected' : ''}>— Chưa chấm —</option>
          <option value="work" ${st === 'work' ? 'selected' : ''}>${ATT_STATUS.work}</option>
          <option value="absent" ${st === 'absent' ? 'selected' : ''}>${ATT_STATUS.absent}</option>
        </select>`;
      }

      let leaveCell = '<span style="color:var(--text-muted);">—</span>';
      if (leaveL) {
        leaveCell = `<span class="hr-chip ok" title="${escapeHTML((leaveL.type || '') + (leaveL.reason ? ' — ' + leaveL.reason : ''))}">${escapeHTML(leaveL.type || 'Nghỉ phép')}</span>` +
          `<br><span style="font-size:0.68rem;color:var(--text-muted);">duyệt bởi ${escapeHTML(leaveL.approvedBy || 'ban lãnh đạo')}</span>`;
      } else if (pendL) {
        leaveCell = `<span class="hr-chip warn" title="Có đơn nghỉ đang chờ ban lãnh đạo duyệt">Đơn chờ duyệt</span>`;
      }

      const posChips = attPositionsFor(e).map(p => {
        const on = (rec?.positions || []).includes(p.id);
        const skilled = skills.includes(p.id);
        return `<button type="button" class="att-pos-chip${on ? ' on' : ''}${skilled ? ' skilled' : ''}"` +
          ` data-att-emp="${escapeHTML(e.id)}" data-att-pos="${escapeHTML(p.id)}"` +
          `${st === 'leave' ? ' disabled' : ''}` +
          ` title="${escapeHTML(p.name)}${p.department ? ' · ' + escapeHTML(p.department) : ''}${skilled ? ' (kỹ năng có sẵn)' : ''}">${skilled ? '★ ' : ''}${escapeHTML(p.name)}</button>`;
      }).join('') || '<span style="font-size:0.72rem;color:var(--text-muted);">Chưa có vị trí nào</span>';

      // CỘT VỊ TRÍ TRONG NGÀY — gọn theo dữ liệu Board:
      //  • Có bố trí qua Board -> chỉ hiện ĐÚNG các vị trí đã gán hôm đó (kèm
      //    giờ làm) + badge tổng HC (giờ hành chính) / TC (tăng ca) trong ngày.
      //  • Chưa có dữ liệu Board -> giữ chip phân vị thủ công như cũ (fallback).
      const dayAs = hrAssignmentsOf(state.hrAttDate).filter(a => a.employeeId === e.id)
        .sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b));
      let posCell;
      if (dayAs.length) {
        const schedule = hrAssignmentScheduleOf(dayAs);
        const chips = dayAs.map(a =>
          `<span class="att-pos-chip on" title="${escapeHTML(hrPosName(a.positionId))} · ${fmtHour(a.start)}${schedule.endById.get(a.id) ? '–' + fmtHour(schedule.endById.get(a.id)) : ' → hết ca'}">` +
          `${escapeHTML(hrPosName(a.positionId))} <b style="font-weight:600;">${fmtHour(a.start)}${schedule.endById.get(a.id) ? '–' + fmtHour(schedule.endById.get(a.id)) : ''}</b></span>`).join('');
        const tot = dayAs.reduce((acc, a) => {
          const r = hrSplitAssignmentHoursDate(a, state.hrAttDate, schedule);
          acc.hc += r.hc; acc.tc += r.tc; return acc;
        }, { hc: 0, tc: 0 });
        const badge = `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">
          <span class="hr-chip" title="Giờ làm trong giờ hành chính/ca chuẩn của bộ phận">HC <strong>${fmtHm(tot.hc)}</strong></span>` +
          (tot.tc > 0 ? `<span class="hr-chip warn" title="Giờ tăng ca — ngoài giờ ca chuẩn">TC <strong>${fmtHm(tot.tc)}</strong></span>` : '') +
          `</div>`;
        posCell = `<div class="att-pos-chips">${chips}</div>${badge}`;
      } else {
        posCell = `<div class="att-pos-chips">${posChips}</div>`;
      }

      return `<tr${st === 'leave' ? ' style="opacity:0.75;"' : ''}>
        <td><strong>${escapeHTML(e.name || '')}</strong>${e.code ? `<br><span style="font-size:0.7rem;color:var(--text-muted);">${escapeHTML(e.code)}</span>` : ''}</td>
        <td>${escapeHTML(e.department || '—')}</td>
        <td>${statusCell}${ciBadge}</td>
        <td>${leaveCell}</td>
        <td>${posCell}</td>
        <td><input type="text" data-att-emp="${escapeHTML(e.id)}" data-att-field="note" value="${escapeHTML(rec?.note || '')}" placeholder="Ghi chú..." style="min-width:110px;"></td>
      </tr>`;
    }).join('') + hrMoreRowHtml('attendance', shownList.length, list.length, 6);
    hrScheduleIcons();
  }

  // ??? 8) N?P GI? T? M?Y CH?M C?NG (EXCEL) + ??I CHI?U ? ?? t?ch sang js/hr-ci.js ???



  // ─── 6) THỐNG KÊ ĐI LÀM THEO THÁNG ───────────────────────────────
  // Tính theo ngày dương lịch trong tháng: đi làm / nghỉ có phép (đơn duyệt) /
  // vắng / chưa chấm. Tỷ lệ đi làm = đi làm / (đi làm + nghỉ phép + vắng).
  // Tháng hiện tại chỉ tính tới hôm nay; bỏ ngày trước ngày vào làm. Người ĐÃ
  // NGHỈ VIỆC vẫn tính đến hết tháng nghỉ (ngày sau ngày nghỉ không tính gì).
  function computeAttendanceStats(month) {
    const [y, m] = String(month || '').split('-').map(Number);
    if (!y || !m) return [];
    const today = hrTodayISO();
    const monthStart = `${month}-01`;
    const daysInMonth = new Date(y, m, 0).getDate();
    const monthEnd = `${month}-${String(daysInMonth).padStart(2, '0')}`;
    const lastDay = monthEnd > today ? today : monthEnd;
    const dates = [];
    for (let d = monthStart; d <= lastDay; d = hrShiftDateISO(d, 1)) dates.push(d);

    return (state.hrEmployees || [])
      .filter(e => {
        const st = e.status || 'active';
        if (st === 'active') return true;
        if (st === 'quit') {
          const qd = String(e.quitDate || '');
          return /^\d{4}-\d{2}-\d{2}$/.test(qd) && qd >= monthStart; // còn trong tháng nghỉ
        }
        return false;
      })
      .map(e => {
        const join = e.joinDate || '';
        const quit = (e.status || 'active') === 'quit' ? String(e.quitDate || '') : '';
        let work = 0, leave = 0, absent = 0, unmarked = 0;
        let scheduled = 0, hasSchedule = false;
        let fallbackMarked = 0, fallbackWork = 0, fallbackLeave = 0, fallbackAbsent = 0, fallbackUnmarked = 0;
        dates.forEach(d => {
          if (join && d < join) return; // ngày trước khi vào làm
          if (quit && d > quit) return; // ngày sau khi nghỉ việc — không tính
          const scheduledToday = hrAssignmentsOf(d).some(a => a && String(a.employeeId) === String(e.id));
          if (scheduledToday) hasSchedule = true;
          const st = attStatusOf(e.id, d);
          if (scheduledToday) {
            scheduled++;
            if (st === 'work') work++;
            else if (st === 'leave') leave++;
            else if (st === 'absent') absent++;
            else unmarked++;
          } else if (st === 'work' || st === 'leave' || st === 'absent') {
            fallbackMarked++;
            if (st === 'work') fallbackWork++;
            else if (st === 'leave') fallbackLeave++;
            else if (st === 'absent') fallbackAbsent++;
          } else {
            fallbackUnmarked++;
          }
        });
        if (hasSchedule) {
          const counted = scheduled;
          return {
            emp: e, work, leave, absent, unmarked, scheduled,
            denominator: counted,
            counted,
            rate: counted ? Math.round(work * 1000 / counted) / 10 : null,
            fallback: false
          };
        }
        // Không có lịch: dùng các bản ghi đã đánh dấu làm mẫu số fallback,
        // không suy ra 100% và vẫn trả các số liệu chưa chấm để đối chiếu.
        const fallback = fallbackMarked > 0;
        return {
          emp: e,
          work: fallbackWork,
          leave: fallbackLeave,
          absent: fallbackAbsent,
          unmarked: fallbackUnmarked,
          scheduled: 0,
          denominator: fallbackMarked,
          counted: fallbackMarked,
          rate: fallback ? Math.round(fallbackWork * 1000 / fallbackMarked) / 10 : null,
          fallback: true
        };
      })
      .filter(s => s.counted > 0 || s.unmarked > 0)
      .sort((a, b) => (b.absent - a.absent) || ((a.rate ?? 101) - (b.rate ?? 101)) ||
        String(a.emp.name || '').localeCompare(String(b.emp.name || ''), 'vi'));
  }

  // Tỷ lệ đi làm GỘP THEO BỘ PHẬN (không phụ thuộc bộ lọc): gộp ngày công /
  // nghỉ phép / vắng của tất cả NV cùng bộ phận rồi tính % — mỗi NV trong
  // bảng hiển thị tỷ lệ của bộ phận mình đang thuộc.
  function computeDeptAttendanceRates(month) {
    const stats = computeAttendanceStats(month);
    const map = new Map(); // dept -> { work, leave, absent }
    stats.forEach(s => {
      const d = s.emp.department || '—';
      if (!map.has(d)) map.set(d, { work: 0, leave: 0, absent: 0 });
      const t = map.get(d);
      t.work += s.work; t.leave += s.leave; t.absent += s.absent;
    });
    const rates = new Map();
    map.forEach((t, d) => {
      const counted = t.work + t.leave + t.absent;
      rates.set(d, counted ? Math.round(t.work * 1000 / counted) / 10 : null);
    });
    return rates;
  }

  function isHrMechanicalDepartment(department) {
    const dept = hrDeptAliasOf(department);
    return dept === 'Cơ Điện';
  }

  function setWorkerEvaluationEfficiencyProvider(provider) {
    if (provider !== null && typeof provider !== 'function') {
      throw new TypeError('Nguồn hiệu suất đánh giá phải là hàm hoặc null.');
    }
    workerEvaluationEfficiencyProvider = provider;
  }

  function workerEvaluationAttendance(month, employee) {
    const [year, monthNumber] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const join = String(employee.joinDate || '');
    const quit = (employee.status || 'active') === 'quit' ? String(employee.quitDate || '') : '';
    const today = hrTodayISO();
    let standardDays = 0, workedStandardDays = 0, workedRestDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${month}-${String(day).padStart(2, '0')}`;
      if ((join && date < join) || (quit && date > quit)) continue;
      const isRest = hrIsRestDay(date);
      if (!isRest) standardDays++;
      if (date <= today && attStatusOf(employee.id, date) === 'work') {
        if (isRest) workedRestDays++;
        else workedStandardDays++;
      }
    }
    return { standardDays, workedStandardDays, workedRestDays };
  }

  function computeWorkerEvaluation(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ''))) {
      return { rows: [], summary: { employees: 0, attendanceCount: 0, averageAttendance: null, verifiedTasks: 0, employeesWithStageEfficiency: 0 } };
    }

    const attendanceRows = computeAttendanceStats(month).filter(s =>
      hrDeptAliasOf(s.emp.department) !== 'Văn Phòng');
    const stageEfficiencyByEmployee = workerEvaluationEfficiencyProvider
      ? workerEvaluationEfficiencyProvider(month)
      : new Map();
    if (!(stageEfficiencyByEmployee instanceof Map)) {
      throw new TypeError('Nguồn hiệu suất đánh giá phải trả về Map theo employeeId.');
    }
    const tasksByEmployee = new Map();
    const taskStatusLabels = {
      not_started: 'Chưa bắt đầu',
      in_progress: 'Đang xử lý',
      completed: 'Đã hoàn thành',
      verified: 'Đã nghiệm thu'
    };

    (state.x2IncidentReports || []).forEach(report => {
      if (!report || !Array.isArray(report.repairAssigneeIds)) return;
      const taskDate = String(report.repairCompletedAt || report.repairAssignedAt ||
        report.repairStartedAt || report.date || '').slice(0, 10);
      if (taskDate.slice(0, 7) !== month) return;
      const status = Object.prototype.hasOwnProperty.call(taskStatusLabels, report.repairStatus)
        ? report.repairStatus : 'not_started';
      const task = {
        id: String(report.id || ''),
        date: taskDate,
        stage: String(report.stage || ''),
        description: String(report.description || report.fixAction || report.cause || ''),
        status,
        statusLabel: taskStatusLabels[status],
        priority: String(report.repairPriority || ''),
        dueAt: String(report.repairDueAt || ''),
        completedAt: String(report.repairCompletedAt || ''),
        recurrence: typeof report.repairRecurrence === 'boolean' ? report.repairRecurrence : null,
        outcome: String(report.repairOutcome || '')
      };
      [...new Set(report.repairAssigneeIds.map(id => String(id || '').trim()).filter(Boolean))]
        .forEach(employeeId => {
          if (!tasksByEmployee.has(employeeId)) tasksByEmployee.set(employeeId, []);
          tasksByEmployee.get(employeeId).push(task);
        });
    });

    const evaluationByEmployee = new Map((state.hrWorkerEvaluations || [])
      .filter(record => record && record.month === month)
      .map(record => [
        String(record.employeeId || ''),
        ['A', 'B', 'C'].includes(record.grade) ? record.grade : ''
      ]));
    const rows = attendanceRows.map(s => {
      const department = hrDeptAliasOf(s.emp.department) || '—';
      const attendance = workerEvaluationAttendance(month, s.emp);
      const stageEfficiency = stageEfficiencyByEmployee.get(String(s.emp.id)) || null;
      const employeeTasks = isHrMechanicalDepartment(department)
        ? (tasksByEmployee.get(String(s.emp.id)) || []) : [];
      const verified = employeeTasks.filter(t => t.status === 'verified');
      const dueTasks = verified.filter(t => t.dueAt && t.completedAt);
      const recurrenceTasks = verified.filter(t => t.recurrence !== null);
      const onTime = dueTasks.filter(t => Date.parse(t.completedAt) <= Date.parse(t.dueAt)).length;
      const noRecurrence = recurrenceTasks.filter(t => !t.recurrence).length;
      return {
        emp: s.emp,
        department,
        work: s.work,
        leave: s.leave,
        absent: s.absent,
        unmarked: s.unmarked,
        standardDays: attendance.standardDays,
        workedStandardDays: attendance.workedStandardDays,
        workedRestDays: attendance.workedRestDays,
        attendanceRate: attendance.standardDays && s.counted
          ? Math.round(attendance.workedStandardDays * 1000 / attendance.standardDays) / 10
          : null,
        individualEfficiency: null,
        stageEfficiency: stageEfficiency && Number.isFinite(stageEfficiency.efficiency)
          ? stageEfficiency.efficiency : null,
        stageEfficiencyValidHours: stageEfficiency && Number.isFinite(stageEfficiency.validHours) ? stageEfficiency.validHours : null,
        stageEfficiencyAssignedHours: stageEfficiency && Number.isFinite(stageEfficiency.assignedHours) ? stageEfficiency.assignedHours : null,
        stageEfficiencyCoverageRate: stageEfficiency && Number.isFinite(stageEfficiency.coverageRate)
          ? stageEfficiency.coverageRate : null,
        stageEfficiencyEstimatedHours: stageEfficiency && Number.isFinite(stageEfficiency.estimatedHours) ? stageEfficiency.estimatedHours : null,
        stageEfficiencyOverlapCount: stageEfficiency ? Number(stageEfficiency.overlapCount) || 0 : 0,
        stageEfficiencyUnmatchedCount: stageEfficiency ? Number(stageEfficiency.unmatchedCount) || 0 : 0,
        stageEfficiencyOverlapAssignments: stageEfficiency && Array.isArray(stageEfficiency.overlapAssignments)
          ? stageEfficiency.overlapAssignments : [],
        stageEfficiencyUnmatchedAssignments: stageEfficiency && Array.isArray(stageEfficiency.unmatchedAssignments)
          ? stageEfficiency.unmatchedAssignments : [],
        stageEfficiencyTieMissing: !!(stageEfficiency && stageEfficiency.tieMissing),
        stageEfficiencyDetails: stageEfficiency && Array.isArray(stageEfficiency.stageDetails) ? stageEfficiency.stageDetails : [],
        stageEfficiencyStages: stageEfficiency ? Number(stageEfficiency.stages) || 0 : 0,
        evaluationGrade: evaluationByEmployee.get(String(s.emp.id)) || '',
        tasks: employeeTasks,
        assignedTasks: employeeTasks.length,
        inProgressTasks: employeeTasks.filter(t => t.status === 'in_progress').length,
        completedTasks: employeeTasks.filter(t => t.status === 'completed' || t.status === 'verified').length,
        verifiedTasks: verified.length,
        onTimeEligibleTasks: dueTasks.length,
        onTimeTasks: onTime,
        noRecurrenceEligibleTasks: recurrenceTasks.length,
        noRecurrenceTasks: noRecurrence
      };
    });
    const departmentOrder = new Map(HR_DEPARTMENTS.filter(d => d !== 'Văn Phòng').map((d, i) => [d, i]));
    rows.sort((a, b) =>
      (departmentOrder.has(a.department) ? departmentOrder.get(a.department) : 99) -
        (departmentOrder.has(b.department) ? departmentOrder.get(b.department) : 99) ||
      String(a.department).localeCompare(String(b.department), 'vi') ||
      String(a.emp.name || '').localeCompare(String(b.emp.name || ''), 'vi'));
    const rates = rows.map(r => r.attendanceRate).filter(v => v !== null);
    return {
      rows,
      summary: {
        employees: rows.length,
        attendanceCount: rates.length,
        averageAttendance: rates.length
          ? Math.round(rates.reduce((a, b) => a + b, 0) * 10 / rates.length) / 10
          : null,
        verifiedTasks: rows.reduce((sum, r) => sum + r.verifiedTasks, 0),
        employeesWithStageEfficiency: rows.filter(r => r.stageEfficiency !== null).length
      }
    };
  }

  function readWorkerEvaluationView() {
    try { return localStorage.getItem(HR_EVAL_VIEW_KEY) === 'cards' ? 'cards' : 'table'; }
    catch (e) { return 'table'; }
  }
  let workerEvaluationView = readWorkerEvaluationView();

  function setWorkerEvaluationView(view) {
    if (view !== 'table' && view !== 'cards') return false;
    workerEvaluationView = view;
    try { localStorage.setItem(HR_EVAL_VIEW_KEY, view); }
    catch (e) { console.warn('[NHÂN SỰ] Không lưu được tùy chọn kiểu hiển thị đánh giá:', e); }
    renderWorkerEvaluation();
    return true;
  }

  function setWorkerEvaluationGrade(employeeId, month, grade) {
    if (!canApproveLeave()) {
      showToast('Chỉ Quản Trị / Ban Quản Lý được đánh giá nhân viên.', 'error');
      renderWorkerEvaluation();
      return false;
    }
    const employeeKey = String(employeeId || '').trim();
    const monthKey = String(month || '');
    const gradeKey = String(grade || '').trim().toUpperCase();
    if (!employeeKey || !/^\d{4}-\d{2}$/.test(monthKey) || !['', 'A', 'B', 'C'].includes(gradeKey)) {
      showToast('Thông tin đánh giá không hợp lệ. Hãy chọn kỳ và mức A, B hoặc C.', 'error');
      renderWorkerEvaluation();
      return false;
    }
    const eligible = computeWorkerEvaluation(monthKey).rows.some(row => String(row.emp.id) === employeeKey);
    if (!eligible) {
      showToast('Không tìm thấy nhân viên ngoài Văn Phòng trong kỳ đánh giá này.', 'error');
      renderWorkerEvaluation();
      return false;
    }

    const id = `worker-evaluation:${monthKey}:${employeeKey}`;
    const records = Array.isArray(state.hrWorkerEvaluations) ? state.hrWorkerEvaluations : [];
    const existing = records.find(record => record && record.id === id);
    const now = new Date().toISOString();
    const user = state.currentUser || {};
    const by = String(user.displayName || user.fullName || user.username || 'Quản lý');
    const record = {
      id,
      employeeId: employeeKey,
      month: monthKey,
      grade: gradeKey,
      createdBy: existing && existing.createdBy ? existing.createdBy : by,
      createdAt: existing && existing.createdAt ? existing.createdAt : now,
      updatedBy: by,
      updatedAt: now
    };
    state.hrWorkerEvaluations = records.filter(item => !item || item.id !== id).concat(record);
    saveHrData(['hrWorkerEvaluations']);
    renderWorkerEvaluation();
    showToast(gradeKey ? `Đã lưu đánh giá ${gradeKey} cho nhân viên.` : 'Đã xóa mức đánh giá của nhân viên.', 'success');
    return true;
  }

  function workerEvaluationGradeControl(row, month) {
    const selected = row.evaluationGrade;
    const options = [
      ['', 'Chưa đánh giá'],
      ['A', 'A'],
      ['B', 'B'],
      ['C', 'C']
    ];
    const optionsHtml = options.map(([value, label]) =>
      `<option value="${value}"${selected === value ? ' selected' : ''}>${label}</option>`
    ).join('');
    return `<select class="hr-eval-grade-select" data-worker-eval-grade="1" data-eval-employee="${escapeHTML(row.emp.id)}" data-eval-month="${escapeHTML(month)}" aria-label="Đánh giá ${escapeHTML(row.emp.name || row.emp.code || '')}">${optionsHtml}</select>`;
  }

  function openWorkerEvaluationAttendance(month, department) {
    if (!canApproveLeave() || !/^\d{4}-\d{2}$/.test(String(month || ''))) {
      showToast('Không thể mở thống kê chấm công cho kỳ này.', 'error');
      return false;
    }
    state.hrAttMonth = month;
    const filter = document.getElementById('hr-attstats-filter-dept');
    if (filter) {
      const option = Array.from(filter.options || []).find(item => item.value === department);
      filter.value = option ? department : 'all';
    }
    if (!hrOpenCard('hr-att-stats-card')) {
      showToast('Không thể mở bảng thống kê chấm công.', 'error');
      return false;
    }
    return true;
  }

  function openWorkerEvaluationAssignmentDate(date, department) {
    const dateKey = String(date || '');
    const dept = hrDeptAliasOf(department);
    if (!canApproveLeave() || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
        (dept !== 'Xưởng 1' && dept !== 'Xưởng 2')) {
      showToast('Không thể mở bảng bố trí cho phân công này.', 'error');
      return false;
    }
    state.hrBoardDate = dateKey;
    state.hrBoardDept = dept;
    return revealHrBoardInline();
  }

  function revealHrBoardInline() {
    const boardCard = document.getElementById('hr-board-card');
    const hrView = document.getElementById('hr-view');
    if (!boardCard || !hrView) {
      showToast('Không tìm thấy bảng bố trí vị trí trong tab Nhân Sự.', 'error');
      return false;
    }

    hrCloseOpenCard();
    hrDockClose();
    const stack = document.getElementById('hr-details-stack');
    if (boardCard.parentElement !== hrView) {
      if (stack && stack.parentElement === hrView && typeof hrView.insertBefore === 'function') {
        hrView.insertBefore(boardCard, stack);
      } else if (typeof hrView.appendChild === 'function') {
        hrView.appendChild(boardCard);
      }
    }
    boardCard.classList.remove('hr-card-hidden');
    boardCard.classList.remove('rate-table-collapsed');
    renderHrBoard();
    if (typeof boardCard.scrollIntoView === 'function') {
      boardCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return true;
  }

  function renderWorkerEvaluation() {
    const monthEl = document.getElementById('hr-eval-month');
    if (!monthEl) return;
    if (!/^\d{4}-\d{2}$/.test(monthEl.value || '')) monthEl.value = hrTodayISO().slice(0, 7);
    const monthLabel = document.getElementById('hr-eval-month-label');
    if (monthLabel) monthLabel.textContent = `Tháng ${monthEl.value.slice(5, 7)}/${monthEl.value.slice(0, 4)}`;
    const result = computeWorkerEvaluation(monthEl.value);
    const deptSelect = document.getElementById('hr-eval-filter-dept');
    const deptFilter = deptSelect && deptSelect.value ? deptSelect.value : 'all';
    const search = hrStripDiacritics(document.getElementById('hr-eval-search')?.value || '').toLowerCase().trim();
    const summaryEl = document.getElementById('hr-eval-summary');
    const tbody = document.getElementById('hr-eval-body');
    const tableWrap = document.getElementById('hr-eval-table-wrap');
    const cardsEl = document.getElementById('hr-eval-cards');
    const tableViewBtn = document.getElementById('hr-eval-view-table');
    const cardsViewBtn = document.getElementById('hr-eval-view-cards');
    if (!summaryEl || !tbody || !tableWrap || !cardsEl) return;
    const isCardsView = workerEvaluationView === 'cards';
    tableWrap.hidden = isCardsView;
    cardsEl.hidden = !isCardsView;
    if (tableViewBtn) {
      tableViewBtn.classList.toggle('active', !isCardsView);
      tableViewBtn.setAttribute('aria-pressed', String(!isCardsView));
    }
    if (cardsViewBtn) {
      cardsViewBtn.classList.toggle('active', isCardsView);
      cardsViewBtn.setAttribute('aria-pressed', String(isCardsView));
    }
    if (!canApproveLeave()) {
      summaryEl.innerHTML = '';
      tbody.innerHTML = '<tr><td colspan="5" class="text-center" style="padding:22px;color:var(--text-muted);">Chỉ Quản Trị / Ban Quản Lý được xem đánh giá nhân sự.</td></tr>';
      cardsEl.innerHTML = '<div class="hr-eval-empty">Chỉ Quản Trị / Ban Quản Lý được xem đánh giá nhân sự.</div>';
      return;
    }

    const rows = result.rows.filter(r =>
      (deptFilter === 'all' || r.department === deptFilter) &&
      (!search || hrStripDiacritics(`${r.emp.name || ''} ${r.emp.code || ''}`).toLowerCase().includes(search)));
    summaryEl.innerHTML = `<strong>${rows.length}</strong> nhân viên · <strong>${rows.filter(r => r.evaluationGrade).length}</strong> đã đánh giá` +
      ' <span class="hr-eval-summary-note">· Hạng do quản lý chọn</span>';
    if (!rows.length) {
      const emptyMessage = result.rows.length
        ? 'Không có nhân viên khớp bộ lọc hoặc từ khóa.'
        : 'Chưa có nhân viên ngoài Văn Phòng trong kỳ này.';
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="padding:22px;color:var(--text-muted);">${emptyMessage}</td></tr>`;
      cardsEl.innerHTML = `<div class="hr-eval-empty">${emptyMessage}</div>`;
      return;
    }
    const renderRow = row => {
      const isMechanical = isHrMechanicalDepartment(row.department);
      const formatEfficiencyNumber = value => Number(value || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
      const attendance = `<details class="hr-eval-disclosure"><summary title="Xem chi tiết chuyên cần"><span class="hr-eval-metric-wrap">` +
        (row.attendanceRate === null
          ? `<span class="hr-eval-badge needs-data">${row.standardDays === 0 ? 'Không có công chuẩn' : 'Chưa có dữ liệu'}</span>`
          : `<strong class="hr-eval-rate">${row.attendanceRate}%</strong>`) +
        (row.unmarked ? ` <span class="hr-eval-badge needs-data">${row.unmarked} chưa chấm</span>` : '') +
        `</span></summary><div class="hr-eval-detail-panel"><strong>Chuyên cần</strong>` +
        `<p>${row.workedStandardDays} ngày đi làm trong lịch chuẩn / ${row.standardDays} công chuẩn · ${row.workedRestDays} ngày làm vào ngày nghỉ</p>` +
        `<p>${row.leave} nghỉ có phép · ${row.absent} vắng (chưa xác định phép) · ${row.unmarked} chưa chấm</p>` +
        `<p>Công chuẩn tính theo lịch cả tháng, trong thời gian làm việc của nhân viên; ngày làm vào ngày nghỉ không tính vào chuyên cần. Ngày chưa chấm được đếm đến hôm nay, kể cả ngày nghỉ. Kết quả tháng hiện tại là tạm thời.</p>` +
        `<p>Bảng thống kê chấm công dùng mẫu số khác nên tỷ lệ có thể khác.</p>` +
        `<button type="button" class="hr-eval-source" data-eval-attendance-source="1" data-eval-month="${escapeHTML(monthEl.value)}" data-eval-department="${escapeHTML(row.department)}">Mở thống kê chấm công theo tháng →</button></div></details>`;
      const verifiedMetrics = row.onTimeEligibleTasks
        ? `<span class="hr-eval-meta">${row.onTimeTasks}/${row.onTimeEligibleTasks} việc nghiệm thu đúng hạn (có đủ mốc hạn/hoàn thành)</span>` : '';
      const recurrenceMetrics = row.noRecurrenceEligibleTasks
        ? `<span class="hr-eval-meta">${row.noRecurrenceTasks}/${row.noRecurrenceEligibleTasks} việc không ghi nhận tái phát</span>` : '';
      const hasAssignmentIssues = row.stageEfficiencyOverlapCount > 0 || row.stageEfficiencyUnmatchedCount > 0;
      const assignmentIssueList = (items, fallback, showConflicts) => {
        if (!items.length) return fallback;
        return `<ul class="hr-eval-task-list">${items.map(issue => {
          const date = fmtDateDMY(issue.date);
          const position = escapeHTML(issue.positionName || 'Vị trí chưa rõ');
          const hours = `${escapeHTML(issue.start || '—')}–${escapeHTML(issue.end || 'hết ca')}`;
          const conflicts = showConflicts && issue.conflicts && issue.conflicts.length
            ? ` · Trùng với ${issue.conflicts.map(other => `${escapeHTML(other.positionName || 'Vị trí chưa rõ')} ${escapeHTML(other.start || '—')}–${escapeHTML(other.end || 'hết ca')}`).join(', ')}`
            : '';
          return `<li>${escapeHTML(date)} · ${position} · ${hours} — ${escapeHTML(issue.reason || '')}${conflicts}` +
            ` <button type="button" class="hr-eval-source" data-eval-assignment-date="${escapeHTML(issue.date)}" data-eval-assignment-department="${escapeHTML(issue.department)}">Mở bảng bố trí ngày →</button></li>`;
        }).join('')}</ul>`;
      };
      const taskDetails = row.tasks.length
        ? `<ul class="hr-eval-task-list">${row.tasks.map(t =>
            `<li>${escapeHTML(t.date)} · ${escapeHTML(t.stage || 'Sự cố')} · ${escapeHTML(t.statusLabel)}${t.priority ? ` · ${escapeHTML(t.priority)}` : ''}${t.description ? ` — ${escapeHTML(t.description)}` : ''}${t.outcome ? `<span class="hr-eval-meta">Kết quả: ${escapeHTML(t.outcome)}</span>` : ''}</li>`
          ).join('')}</ul>`
        : '';
      const efficiency = isMechanical
        ? `<details class="hr-eval-disclosure"><summary title="Xem công việc Cơ Điện"><span class="hr-eval-metric-wrap"><strong>${row.assignedTasks} việc</strong> · ${row.verifiedTasks} nghiệm thu</span></summary>` +
          `<div class="hr-eval-detail-panel"><strong>Công việc Cơ Điện</strong><p>${row.inProgressTasks} đang xử lý · ${row.completedTasks} hoàn thành/đã nghiệm thu</p>${verifiedMetrics}${recurrenceMetrics}${taskDetails}</div></details>`
        : `<details class="hr-eval-disclosure"><summary title="Xem chi tiết hiệu suất tham chiếu và cảnh báo phân công"><span class="hr-eval-metric-wrap">` +
          (row.stageEfficiency === null
            ? `<span class="hr-eval-badge needs-data">Chưa đủ dữ liệu hiệu suất</span>`
            : `<span class="hr-eval-badge has-data">${formatEfficiencyNumber(row.stageEfficiency)}% công đoạn</span>` +
              `<span class="hr-eval-coverage">${escapeHTML(row.stageEfficiencyDetails.filter(stage => stage.selected).map(stage => stage.label).join(' · '))}</span>`) +
          (row.stageEfficiencyDetails.some(stage => stage.estimatedHours > 0) ? '<span class="hr-eval-badge needs-data">Có ước tính</span>' : '') +
          (row.stageEfficiencyOverlapCount > 0 ? `<span class="hr-eval-badge needs-data" title="Mở chi tiết để xem ngày và phân công bị trùng">Có lịch trùng (${row.stageEfficiencyOverlapCount})</span>` : '') +
          (row.stageEfficiencyUnmatchedCount ? `<span class="hr-eval-badge needs-data" title="Mở chi tiết để xem vị trí/giờ chưa nhận diện">Có phân công chưa xác định (${row.stageEfficiencyUnmatchedCount})</span>` : '') +
          (row.stageEfficiencyTieMissing ? '<span class="hr-eval-badge needs-data">Chưa đủ dữ liệu so sánh</span>' : '') +
          `</span></summary><div class="hr-eval-detail-panel"><strong>Hiệu suất tham chiếu</strong>` +
          (row.stageEfficiencyDetails.length
            ? row.stageEfficiencyDetails.map(stage => `<p><strong>${escapeHTML(stage.label)}</strong>${stage.selected ? (hasAssignmentIssues ? ' · nhiều giờ nhất trong dữ liệu nhận diện' : ' · công đoạn chính') : row.stageEfficiencyDetails.length > 1 ? ' · đồng giờ' : ' · nhiều giờ nhất trong dữ liệu nhận diện'}: ${stage.efficiency === null ? 'chưa đủ dữ liệu hiệu suất' : formatEfficiencyNumber(stage.efficiency) + '%'}; ${formatEfficiencyNumber(stage.validHours)} / ${formatEfficiencyNumber(stage.assignedHours)} giờ phân công có hiệu suất · độ phủ ${stage.coverageRate === null ? '—' : formatEfficiencyNumber(stage.coverageRate) + '%'}.${stage.estimatedHours > 0 ? ` ${formatEfficiencyNumber(stage.estimatedHours)} giờ dùng sản lượng quy đổi/ước tính.` : ''}${stage.rawEfficiency !== null && row.stageEfficiencyDetails.length > 1 ? ` Tỷ lệ trước làm tròn: ${stage.rawEfficiency.toLocaleString('vi-VN', { maximumFractionDigits: 12 })}%.` : ''}</p>`).join('')
            : '<p>Không đủ phân công có công đoạn và giờ được nhận diện để xác định công đoạn chính.</p>') +
          (hasAssignmentIssues
            ? '<p>Tỷ lệ hiển thị được tính trên phần phân công nhận diện được và không trùng. Công đoạn nêu trên có nhiều giờ nhất trong dữ liệu này; chưa thể xác nhận là công đoạn chính của toàn bộ lịch.</p>'
            : '<p>Chọn công đoạn theo giờ phân công nhiều nhất; chỉ tính hiệu suất nhóm trong ngày/ca đã tham gia, không phải sản lượng riêng. Công đoạn hỗ trợ không được tính.</p>') +
          (row.stageEfficiencyTieMissing ? '<p>Các công đoạn bằng giờ nhưng có công đoạn thiếu dữ liệu; không thể khẳng định công đoạn được chọn có hiệu suất cao hơn.</p>' : '') +
          (row.stageEfficiencyUnmatchedCount
            ? `<p>Có ${row.stageEfficiencyUnmatchedCount} phân công chưa nhận diện được công đoạn hoặc giờ; không đưa vào tỷ lệ.</p>${assignmentIssueList(row.stageEfficiencyUnmatchedAssignments, '<p>Không có chi tiết phân công để truy vết.</p>', false)}`
            : '') +
          (row.stageEfficiencyOverlapCount > 0
            ? `<p>Đã loại ${row.stageEfficiencyOverlapCount} phân công bị trùng giờ; mở bảng bố trí để kiểm tra các khoảng giờ giao nhau.</p>${assignmentIssueList(row.stageEfficiencyOverlapAssignments, '<p>Không có chi tiết lịch trùng để truy vết.</p>', true)}`
            : '') +
          `</div></details>`;
      const gradeControl = workerEvaluationGradeControl(row, monthEl.value);
      return {
        table: `<tr>
        <td class="hr-eval-employee"><strong>${escapeHTML(row.emp.name || '')}</strong>${row.emp.code ? `<span class="hr-eval-meta">${escapeHTML(row.emp.code)}</span>` : ''}</td>
        <td>${escapeHTML(row.department)}</td>
        <td>${attendance}</td>
        <td>${efficiency}</td>
        <td>${gradeControl}</td>
      </tr>`,
        card: `<article class="hr-eval-worker-card">
          <div class="hr-eval-card-head">
            <div><h5>${escapeHTML(row.emp.name || 'Chưa có tên')}</h5><span class="hr-eval-card-identity">${escapeHTML(row.emp.code || 'Chưa có mã')} · ${escapeHTML(row.department)}</span></div>
            <span class="hr-eval-card-grade grade-${row.evaluationGrade || 'none'}">${row.evaluationGrade || '—'}</span>
          </div>
          <div class="hr-eval-card-metrics">
            <div class="hr-eval-card-metric"><span>Chuyên cần</span>${attendance}</div>
            <div class="hr-eval-card-metric"><span>${isMechanical ? 'Công việc Cơ Điện' : 'Hiệu suất công đoạn chính'}</span>${efficiency}</div>
          </div>
          <div class="hr-eval-card-assessment"><span>Đánh giá của quản lý</span>${gradeControl}</div>
        </article>`
      };
    };
    const renderedRows = rows.map(renderRow);
    tbody.innerHTML = renderedRows.map(row => row.table).join('');
    cardsEl.innerHTML = renderedRows.map(row => row.card).join('');
    hrScheduleIcons();
  }

  function renderHrAttendanceStats() {
    if (!/^\d{4}-\d{2}$/.test(state.hrAttMonth || '')) state.hrAttMonth = hrTodayISO().slice(0, 7);
    const monthInput = document.getElementById('hr-att-month');
    if (monthInput && monthInput.value !== state.hrAttMonth) monthInput.value = state.hrAttMonth;

    const allStats = computeAttendanceStats(state.hrAttMonth);
    // Bộ lọc bộ phận chỉ THU HẸP bảng hiển thị; chips + tỷ lệ bộ phận vẫn tính từ toàn bộ nhân viên
    const deptFilter = document.getElementById('hr-attstats-filter-dept')?.value || 'all';
    const stats = deptFilter === 'all' ? allStats : allStats.filter(s => (s.emp.department || '—') === deptFilter);
    const t = { work: 0, leave: 0, absent: 0, unmarked: 0 };
    allStats.forEach(s => { t.work += s.work; t.leave += s.leave; t.absent += s.absent; t.unmarked += s.unmarked; });
    const countedAll = t.work + t.leave + t.absent;
    const deptRates = computeDeptAttendanceRates(state.hrAttMonth);

    const chipsEl = document.getElementById('hr-att-stats-chips');
    if (chipsEl) {
      chipsEl.innerHTML =
        `<span class="hr-stat-chip"><i data-lucide="check-circle-2"></i> Ngày công: <strong>${t.work}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="calendar-check"></i> Nghỉ phép: <strong>${t.leave}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="user-x"></i> Vắng: <strong>${t.absent}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="circle-dashed"></i> Chưa chấm: <strong>${t.unmarked}</strong></span>` +
        `<span class="hr-stat-chip"><i data-lucide="percent"></i> Tỷ lệ đi làm: <strong>${countedAll ? (Math.round(t.work * 1000 / countedAll) / 10) + '%' : '—'}</strong></span>`;
    }

    const tbody = document.getElementById('hr-att-stats-body');

    // ── TẦNG 1: THẺ TÓM TẮT TỪNG BỘ PHẬN (bấm thẻ = lọc bảng cá nhân tầng 2;
    //    bấm lại đúng thẻ đang lọc = về "Tất Cả") ──
    // Số liệu gộp TOÀN BỘ NV từng bộ phận (không phụ thuộc bộ lọc dưới).
    const deptsBox = document.getElementById('hr-att-stats-depts');
    if (deptsBox) {
      const totals = new Map(); // dept -> { work, leave, absent }
      allStats.forEach(s => {
        const d = s.emp.department || '—';
        if (!totals.has(d)) totals.set(d, { work: 0, leave: 0, absent: 0 });
        const g = totals.get(d);
        g.work += s.work; g.leave += s.leave; g.absent += s.absent;
      });
      // Thứ tự chuẩn theo HR_DEPARTMENTS, bộ phận ngoài danh mục (nếu có) xếp sau
      const order = HR_DEPARTMENTS.concat([...totals.keys()].filter(d => !HR_DEPARTMENTS.includes(d)));
      deptsBox.innerHTML = order.filter(d => totals.has(d)).map(d => {
        const g = totals.get(d);
        const counted = g.work + g.leave + g.absent;
        const rate = counted ? Math.round(g.work * 1000 / counted) / 10 : null;
        const tone = rate === null ? 'na' : (rate >= 90 ? 'good' : (rate >= 70 ? 'mid' : 'low'));
        const active = deptFilter === d;
        return `<button type="button" class="hr-att-dept tone-${tone}${active ? ' active' : ''}" data-attstats-dept="${escapeHTML(d)}"` +
          ` title="Bấm để lọc bảng cá nhân theo bộ phận ${escapeHTML(d)}${active ? ' (bấm lại = Tất Cả)' : ''}">` +
          `<span class="hr-att-dept-name">${escapeHTML(d)}</span>` +
          `<span class="hr-att-dept-rate">${rate === null ? '—' : rate + '%'}</span>` +
          `<span class="hr-att-dept-bar"><span style="width:${rate === null ? 0 : Math.min(100, rate)}%"></span></span>` +
          `<span class="hr-att-dept-meta">${g.work} công · ${g.leave} nghỉ · ${g.absent} vắng</span>` +
        `</button>`;
      }).join('');
    }
    if (!tbody) return;
    if (!stats.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding:22px;color:var(--text-muted);">${allStats.length ? 'Không có nhân viên nào khớp bộ lọc bộ phận trong tháng này.' : 'Chưa có dữ liệu chấm công trong tháng này.'}</td></tr>`;
      return;
    }
    tbody.innerHTML = stats.map(s => {
      const deptRate = deptRates.get(s.emp.department || '—');
      return `<tr>
        <td><strong>${escapeHTML(s.emp.name || '')}</strong>${s.emp.code ? ` <span style="font-size:0.7rem;color:var(--text-muted);">${escapeHTML(s.emp.code)}</span>` : ''}</td>
        <td>${escapeHTML(s.emp.department || '—')}</td>
        <td><strong>${s.work}</strong></td>
        <td>${s.leave}</td>
        <td>${s.absent ? `<strong style="color:var(--danger);">${s.absent}</strong>` : '0'}</td>
        <td>${s.unmarked}</td>
        <td>${s.rate === null ? '—' : `<strong>${s.rate}%</strong>`}</td>
        <td>${deptRate === null || deptRate === undefined ? '—' : `<strong>${deptRate}%</strong>`}</td>
      </tr>`;
    }).join('');
  }

  // ─── 4) NHÂN SỰ CẦN — TUYỂN DỤNG ────────────────────────────────
  // Dữ liệu cho biểu đồ kiểm soát mảng nhân sự (tích hợp sau).
  function renderHrRecruitmentTable() {
    const tbody = document.getElementById('hr-recruit-body');
    if (!tbody) return;
    const dept = document.getElementById('hr-recruit-filter-dept')?.value || 'all';
    const list = (state.hrRecruitment || []).filter(r => dept === 'all' || r.department === dept);

    const countEl = document.getElementById('hr-recruit-count');
    if (countEl) {
      const can = (state.hrRecruitment || []).reduce((s, r) => s + (r.needQty || 0), 0);
      const hired = (state.hrRecruitment || []).reduce((s, r) => s + (r.hiredQty || 0), 0);
      countEl.textContent = `Cần ${can} — đã tuyển ${hired} — còn thiếu ${Math.max(0, can - hired)} (đang tuyển ${list.filter(r => (r.status || 'open') === 'open').length} vị trí)`;
    }

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:22px;color:var(--text-muted);">
        <i data-lucide="user-search" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>Chưa có nhu cầu tuyển dụng nào. Bấm "Nhân Sự Cần" để thêm.</p></td></tr>`;
      hrScheduleIcons();
      return;
    }

    tbody.innerHTML = [...list].sort((a, b) =>
      String(a.department || '').localeCompare(String(b.department || ''), 'vi')).map(r => {
      const missing = Math.max(0, (r.needQty || 0) - (r.hiredQty || 0));
      const st = r.status || 'open';
      return `<tr>
        <td>${escapeHTML(r.department || '—')}</td>
        <td><strong>${escapeHTML(r.position || '—')}</strong></td>
        <td>${r.needQty || 0}</td>
        <td>${r.hiredQty || 0}</td>
        <td><strong style="color:${missing > 0 ? 'var(--danger)' : '#16a34a'};">${missing}</strong></td>
        <td>${fmtDateDMY(r.needDate)}</td>
        <td><span class="hr-chip ${st === 'open' ? 'warn' : 'ok'}">${RECRUIT_STATUS[st]}</span></td>
        <td class="hr-notes" title="${escapeHTML(r.notes || '')}">${escapeHTML(r.notes || '—')}</td>
        <td class="text-right">
          <div style="display:flex;justify-content:flex-end;gap:4px;">
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrEditRecruitment('${r.id}')" title="Sửa"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrDeleteRecruitment('${r.id}')" title="Xóa" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function openRecruitmentModal(id) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-recruitment');
    const form = document.getElementById('recruitment-form');
    if (!modal || !form) return;
    form.reset();
    const deptSel = document.getElementById('recruit-department');
    if (deptSel) deptSel.innerHTML = HR_DEPARTMENTS.map(d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join('');
    const titleEl = document.getElementById('recruitment-modal-title');

    if (id) {
      const r = (state.hrRecruitment || []).find(x => x.id === id);
      if (!r) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Sửa Nhu Cầu: ${escapeHTML(r.position || '')}`;
      document.getElementById('recruit-id').value = r.id;
      document.getElementById('recruit-department').value = r.department || HR_DEPARTMENTS[0];
      document.getElementById('recruit-position').value = r.position || '';
      document.getElementById('recruit-need').value = r.needQty || 1;
      document.getElementById('recruit-hired').value = r.hiredQty || 0;
      document.getElementById('recruit-needdate').value = r.needDate || '';
      document.getElementById('recruit-status').value = r.status || 'open';
      document.getElementById('recruit-notes').value = r.notes || '';
    } else {
      if (titleEl) titleEl.innerHTML = `<i data-lucide="user-search"></i> Thêm Nhu Cầu Nhân Sự`;
      document.getElementById('recruit-id').value = '';
      document.getElementById('recruit-need').value = 1;
      document.getElementById('recruit-hired').value = 0;
      document.getElementById('recruit-status').value = 'open';
    }
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeRecruitmentModal() {
    document.getElementById('modal-recruitment')?.classList.remove('show');
  }

  function handleRecruitmentSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const id = document.getElementById('recruit-id').value;
    const position = document.getElementById('recruit-position').value.trim();
    const needQty = parseInt(document.getElementById('recruit-need').value) || 0;
    if (!position) { showToast('Vị trí tuyển không được để trống!', 'error'); return; }
    if (needQty <= 0) { showToast('Số người cần phải lớn hơn 0!', 'error'); return; }

    const data = {
      id: id || `rec-${Date.now()}`,
      department: document.getElementById('recruit-department').value,
      position,
      needQty,
      hiredQty: parseInt(document.getElementById('recruit-hired').value) || 0,
      needDate: document.getElementById('recruit-needdate').value,
      status: document.getElementById('recruit-status').value,
      notes: document.getElementById('recruit-notes').value.trim(),
      updatedAt: new Date().toISOString()
    };
    if (id) {
      const idx = state.hrRecruitment.findIndex(x => x.id === id);
      if (idx !== -1) state.hrRecruitment[idx] = { ...state.hrRecruitment[idx], ...data };
      showToast(`Đã cập nhật nhu cầu tuyển "${position}"!`, 'success');
    } else {
      data.createdAt = new Date().toISOString();
      state.hrRecruitment.push(data);
      showToast(`Đã thêm nhu cầu tuyển "${position}"!`, 'success');
    }
    saveHrData();
    closeRecruitmentModal();
    renderHrView();
  }

  function deleteRecruitment(id) {
    if (!requireEditPermission()) return;
    trackDeleted('hrRecruitment', id);
    state.hrRecruitment = (state.hrRecruitment || []).filter(r => r.id !== id);
    saveHrData();
    renderHrView();
    showToast('Đã xóa nhu cầu tuyển dụng', 'info');
  }

  // ─── 4b) NHÂN SỰ CẦN TẠI CÁC VỊ TRÍ — SƠ ĐỒ BONG BÓNG 3 CẤP ──────
  // Bảng cũ (Cần / Hiện có / Còn thiếu) đã được thay bằng sơ đồ 3 cấp:
  //   cấp 1 bong bóng bộ phận → cấp 2 thẻ vị trí (sửa "Cần" tại chỗ) →
  //   cấp 3 người (đang bố trí · dự bị · dùng chung · trùng giờ).
  // Số liệu LIVE 100% từ Bảng bố trí của NGÀY đang xem — xem khối 4c.
  function renderPositionNeedsTable() {
    // Lưới an toàn: dữ liệu vừa về từ MÂY/backup có thể còn nhãn cũ "Lò Hơi"
    // (migrate chỉ chạy 1 lần/phiên ở đây; loadHrData đã chạy sẵn lúc boot).
    if (!hrDeptMergeCheckedGet()) {
      hrDeptMergeCheckedSet(true);
      try { migrateHrDeptMerge(); } catch (e) { /* không chặn render */ }
    }
    // TỰ ĐỘNG NẠP: mỗi vị trí trong danh mục (hrPositions) có 1 dòng trong bảng
    // (chỉ thêm lần đầu / khi có vị trí mới — dòng đã xóa tay không hồi sinh).
    ensurePositionNeedsFromPositions();
    renderHrNeedCard();
  }

  // ════════════════════════════════════════════════════════════════
  // 4c) NHU CẦU NHÂN SỰ THEO CA + SƠ ĐỒ BONG BÓNG 3 CẤP (21/10/2026)
  // ────────────────────────────────────────────────────────────────
  // Người dùng phản ánh 3 điểm sai của bảng cũ:
  //   (1) "Số người hiện có" thực chất là ĐẾM NGƯỜI CÓ KỸ NĂNG ⇒ 1 người
  //       3 kỹ năng bị đếm 3 lần, không phải số người đang làm thật;
  //   (2) bộ phận để "Làm ca" thì Bảng bố trí dùng nguyên needQty cho TỪNG ca
  //       ("cần 1" × 2 ca = 2 suất) nhưng bảng vẫn ghi "cần 1" ⇒ lệch sổ;
  //   (3) không thấy ai làm nhiều vị trí / ai bị xếp trùng giờ / ai bố trí
  //       ngoài kỹ năng.
  // CHUẨN MỚI:
  //   • needQty = NHU CẦU CẢ NGÀY; chia ca bằng hrNeedSplitOf():
  //       'even' (mặc định): 4 → 2+2 · 3 → 2+1 · 1 → 1+1 · 0 → 0+0
  //       (need > 0 thì MỖI CA tối thiểu 1 suất — đúng yêu cầu người dùng)
  //       'each': mỗi ca đủ N (vị trí trực 24/24)
  //   • TÁCH 3 CON SỐ: Có kỹ năng (hồ sơ, distinct) · Đang bố trí (Bảng bố trí
  //     của NGÀY đang xem, theo ca) · Dùng chung (≥2 vị trí/ngày)
  //   • Còn thiếu = Σ theo ca max(0, cần_ca − có_ca) — KHÔNG dùng số unique
  //   • Ngày chưa có lượt bố trí nào → trạng thái 'no-data' (xám), KHÔNG báo thiếu
  //   • haveQty GIỮ trong dữ liệu (mây/file/Excel tương thích) nhưng KHÔNG dùng
  //     để kết luận thiếu/đủ nữa.
  // ════════════════════════════════════════════════════════════════
  const HR_NEED_UI_KEY = 'bamboo_tracker_hr_need_ui_v1'; // thuần UI theo MÁY
  const HR_NEED_MIN_PER_SHIFT = 1;                       // need > 0 ⇒ mỗi ca ≥ 1

  function hrNeedReadUi() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(HR_NEED_UI_KEY) || 'null'); } catch (e) { raw = null; }
    const ui = Object.assign({ dept: '', date: '', onlyShort: false, showSkillLinks: false, q: '', openPos: null }, (raw && typeof raw === 'object') ? raw : {});
    if (!Array.isArray(ui.openPos)) ui.openPos = null;
    return ui;
  }
  function hrNeedWriteUi(patch) {
    const ui = Object.assign(hrNeedReadUi(), patch || {});
    try { localStorage.setItem(HR_NEED_UI_KEY, JSON.stringify(ui)); } catch (e) { /* bỏ qua */ }
    return ui;
  }
  function hrNeedDateISO() {
    const ui = hrNeedReadUi();
    if (/^\d{4}-\d{2}-\d{2}$/.test(ui.date || '')) return ui.date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(state.hrBoardDate || '')) return state.hrBoardDate;
    return hrTodayISO();
  }

  // CHIA NHU CẦU NGÀY → TỪNG CA (nguồn chân lý duy nhất cho sơ đồ + Bảng bố trí)
  function hrNeedSplitOf(need, colCount, mode) {
    const n = Math.max(0, parseInt(need, 10) || 0);
    const cols = Math.max(1, parseInt(colCount, 10) || 1);
    if (cols <= 1) return [n];
    if (mode === 'each') return Array.from({ length: cols }, () => n);
    if (n <= 0) return Array.from({ length: cols }, () => 0);
    const base = Math.floor(n / cols);
    const rem = n % cols;
    return Array.from({ length: cols }, (_, i) => base + (i < rem ? 1 : 0));
  }
  function hrNeedModeOf(row) { return (row && row.needMode === 'each') ? 'each' : 'even'; }
  function hrNeedColCount(dept) {
    const cfg = hrShiftCfg(dept || '');
    return cfg.type === 'lamca' ? Math.max(1, (cfg.shifts || []).length) : 1;
  }

  // Nhân viên có kỹ năng / đang giữ vị trí này?
  function hrEmployeeHasPos(e, positionId, positionName) {
    if (!e) return false;
    const skills = Array.isArray(e.skills) ? e.skills : [];
    if (positionId && skills.includes(positionId)) return true;
    return !!(positionName && (e.position || '').trim() === String(positionName).trim());
  }

  // Bối cảnh 1 NGÀY: bố trí theo vị trí / theo người / người dùng chung / trùng giờ
  function hrNeedCtx(dateISO) {
    const assigns = hrAssignmentsOf(dateISO).filter(a => a && a.positionId && a.employeeId);
    const schedule = hrAssignmentScheduleOf(assigns);
    const byPos = new Map();
    const byEmp = new Map();
    assigns.forEach(a => {
      if (!byPos.has(a.positionId)) byPos.set(a.positionId, []);
      byPos.get(a.positionId).push(a);
      if (!byEmp.has(a.employeeId)) byEmp.set(a.employeeId, []);
      byEmp.get(a.employeeId).push(a);
    });
    // DÙNG CHUNG = 1 người ở ≥ 2 VỊ TRÍ KHÁC NHAU (khác ca cùng vị trí không tính)
    const shared = new Map();
    byEmp.forEach((list, empId) => {
      const posIds = [...new Set(list.map(a => a.positionId))];
      if (posIds.length >= 2) shared.set(empId, posIds);
    });
    // TRÙNG GIỜ = 2 lượt KHÁC VỊ TRÍ có khoảng giờ chồng nhau
    const conflict = schedule.conflictIds;
    return { dateISO, assigns, byPos, byEmp, shared, conflict, schedule, hasData: assigns.length > 0 };
  }

  // Số liệu 1 dòng (vị trí) — LIVE, không lưu vào state
  function hrNeedRowMetrics(r, ctx) {
    const pos = r.positionId ? hrPosById(r.positionId) : null;
    const dept = hrDeptAliasOf(r.department || (pos && pos.department) || '');
    const cols = hrNeedColCount(dept || '');
    const needDay = Math.max(0, parseInt(r.needQty, 10) || 0);
    const mode = hrNeedModeOf(r);
    const needPerShift = hrNeedSplitOf(needDay, cols, mode);
    const positionName = String(r.position || (pos && pos.name) || '').trim();
    const positionId = r.positionId || '';
    const mine = positionId ? (ctx.byPos.get(positionId) || []) : [];
    const perShift = Array.from({ length: cols }, (_, si) => mine.filter(a => (a.shiftIdx || 0) === si));
    const extraShift = mine.filter(a => (a.shiftIdx || 0) >= cols);
    const counts = perShift.map(l => l.length);
    let needTotal = 0, covered = 0, shortage = 0, over = 0;
    needPerShift.forEach((n, si) => {
      needTotal += n;
      covered += Math.min(n, counts[si]);
      shortage += Math.max(0, n - counts[si]);
      if (n > 0) over += Math.max(0, counts[si] - n);
    });
    over += extraShift.length;
    // CÓ KỸ NĂNG (distinct, KHÔNG lọc bộ phận — 1 người có thể làm nhiều nơi)
    const emps = state.hrEmployees || [];
    const skilledList = emps.filter(e => (e.status || 'active') === 'active' && hrEmployeeHasPos(e, positionId, positionName));
    const skilledIds = skilledList.map(e => e.id);
    const skilledSame = skilledList.filter(e => hrDeptAliasOf(e.department) === dept).length;
    const assignedIds = [...new Set(mine.map(a => a.employeeId))];
    const assignedSet = new Set(assignedIds);
    const reserveIds = skilledIds.filter(id => !assignedSet.has(id));
    const reserveIdleIds = reserveIds.filter(id => !ctx.byEmp.has(id)); // rảnh hẳn trong ngày
    const sharedEmpIds = assignedIds.filter(id => ctx.shared.has(id));
    const conflictIds = [...new Set(mine.filter(a => ctx.conflict.has(a.id)).map(a => a.employeeId))];
    const unskilledIds = assignedIds.filter(id => {
      const e = hrEmpById(id);
      if (!e) return false;
      const skills = Array.isArray(e.skills) ? e.skills : [];
      if (!skills.length) return false;           // chưa khai kỹ năng → không kết luận
      return !hrEmployeeHasPos(e, positionId, positionName);
    });
    let status = 'ok';
    if (!ctx.hasData) status = 'no-data';
    else if (needDay <= 0) status = 'none';
    else if (shortage > 0) status = 'short';
    else if (over > 0) status = 'over';
    // NGÀY CHƯA CÓ LƯỢT BỐ TRÍ NÀO → KHÔNG kết luận thiếu (tránh báo đỏ oan)
    if (status === 'no-data') { shortage = 0; over = 0; }
    return {
      key: positionId || r.id,
      row: r, dept, cols, mode,
      positionId, positionName,
      needDay, needPerShift, needTotal,
      assigned: mine, perShift, counts, assignedIds, assignedTotal: mine.length,
      covered, shortage, over,
      rate: needTotal ? covered / needTotal : null,
      skilled: skilledList.length, skilledSame,
      skilledIds, reserveIds, reserveIdleIds,
      sharedEmpIds, conflictIds,
      unskilledIds,
      status
    };
  }

  function hrNeedAllRows(dateISO) {
    const ctx = hrNeedCtx(dateISO);
    const rows = (state.hrPositionNeeds || []).map(r => hrNeedRowMetrics(r, ctx));
    return { ctx, rows };
  }

  // Tổng hợp (1 bộ phận hoặc toàn bộ) — cộng theo CA, không cộng unique
  function hrNeedTotalsOf(rows, dept) {
    const list = dept ? rows.filter(rm => rm.dept === dept) : rows;
    const t = { need: 0, assigned: 0, covered: 0, shortage: 0, over: 0, positions: list.length, shared: 0, unskilled: 0, reserveIdle: 0, rows: list };
    const shared = new Set(), unskilled = new Set(), reserve = new Set();
    list.forEach(rm => {
      t.need += rm.needTotal;
      t.assigned += rm.assignedTotal;
      t.covered += rm.covered;
      t.shortage += rm.shortage;
      t.over += rm.over;
      rm.sharedEmpIds.forEach(id => shared.add(id));
      rm.unskilledIds.forEach(id => unskilled.add(id));
      rm.reserveIdleIds.forEach(id => reserve.add(id));
    });
    t.shared = shared.size;
    t.unskilled = unskilled.size;
    t.reserveIdle = reserve.size;
    return t;
  }

  // Tổng hợp theo TỪNG bộ phận (cho bong bóng cấp 1)
  function hrNeedDeptSummaries(rows, ctx) {
    return HR_DEPARTMENTS.map(dept => {
      const list = rows.filter(rm => rm.dept === dept);
      const t = hrNeedTotalsOf(list);
      let status = 'empty';
      if (!ctx.hasData) status = 'no-data';
      else if (!list.length) status = 'empty';
      else if (t.shortage > 0) status = 'short';
      else if (t.over > 0) status = 'over';
      else status = 'ok';
      return Object.assign({ dept, status }, t);
    });
  }

  // Nhãn + màu trạng thái dùng chung
  function hrNeedStatusMeta(status) {
    const map = {
      ok:      { label: 'Đủ người', cls: 'is-ok' },
      short:   { label: 'Còn thiếu', cls: 'is-short' },
      over:    { label: 'Dư người', cls: 'is-over' },
      none:    { label: 'Không cần', cls: 'is-none' },
      'no-data': { label: 'Chưa có bố trí', cls: 'is-nodata' },
      empty:   { label: 'Chưa có vị trí', cls: 'is-empty' }
    };
    return map[status] || map.ok;
  }

  // ── RENDER: SƠ ĐỒ 3 CẤP ─────────────────────────────────────────
  // Cấp 1 = bong bóng bộ phận (nước dâng = % độ phủ) → bấm 1 bộ phận thì
  // thu 4 bộ phận còn lại về chùm chấm nhỏ, bong bóng đang chọn co lại bên
  // trái và xòe cấp 2 (thẻ vị trí) + cấp 3 (người + đường nối SVG).
  function hnmToolbarHtml(ui, dateISO) {
    const hasData = hrNeedCtx(dateISO).hasData;
    return `
      <div class="hnm-toolbar">
        <div class="hnm-period">
          <button type="button" class="hnm-btn" data-hnm-day="-1" title="Ngày trước"><i data-lucide="chevron-left"></i></button>
          <input type="date" id="hnm-date" class="hnm-date" value="${escapeHTML(dateISO)}" title="Ngày xem bố trí">
          <button type="button" class="hnm-btn" data-hnm-day="1" title="Ngày sau"><i data-lucide="chevron-right"></i></button>
          <button type="button" class="hnm-btn hnm-today" data-hnm-today title="Về hôm nay">Hôm nay</button>
        </div>
        <label class="hnm-check" title="Chỉ hiện vị trí còn thiếu người">
          <input type="checkbox" id="hnm-only-short" ${ui.onlyShort ? 'checked' : ''}> Chỉ chỗ thiếu
        </label>
        <label class="hnm-check" title="Vẽ đường nét đứt tới các vị trí người dự bị có thể làm">
          <input type="checkbox" id="hnm-skill-links" ${ui.showSkillLinks ? 'checked' : ''}> Đường kỹ năng
        </label>
        <input type="search" id="hnm-search" class="hnm-search" value="${escapeHTML(ui.q || '')}" placeholder="Tìm người / vị trí…">
        <span class="hnm-live ${hasData ? 'is-live' : 'is-nodata'}">
          <i data-lucide="${hasData ? 'radio' : 'cloud-off'}"></i>${hasData ? 'Số liệu sống từ Bảng bố trí' : 'Chưa có bố trí ngày này'}
        </span>
      </div>`;
  }

  function hnmKpiHtml(t, dept) {
    return `
      <span class="hnm-kpi is-need"><i data-lucide="target"></i><b>${t.need}</b><em>suất cần${dept ? '' : ' (toàn bộ)'}</em></span>
      <span class="hnm-kpi is-have"><i data-lucide="user-check"></i><b>${t.assigned}</b><em>đang bố trí</em></span>
      <span class="hnm-kpi ${t.shortage ? 'is-bad' : 'is-ok'}"><i data-lucide="alert-triangle"></i><b>${t.shortage}</b><em>còn thiếu</em></span>
      <span class="hnm-kpi is-shared"><i data-lucide="link-2"></i><b>${t.shared}</b><em>người làm nhiều vị trí</em></span>
      <span class="hnm-kpi is-unskilled"><i data-lucide="user-x"></i><b>${t.unskilled}</b><em>bố trí ngoài kỹ năng</em></span>
      <span class="hnm-kpi is-reserve"><i data-lucide="sprout"></i><b>${t.reserveIdle}</b><em>dự bị rảnh</em></span>`;
  }

  // Bong bóng bộ phận — nước dâng = tỷ lệ phủ (đã bố trí / cần), màu theo trạng thái
  function hnmBubblesHtml(rows, ctx, activeDept) {
    const list = hrNeedDeptSummaries(rows, ctx);
    return list.map(d => {
      const meta = hrNeedStatusMeta(d.status);
      const pct = d.need ? Math.round(d.covered * 100 / d.need) : (d.status === 'empty' ? 0 : 100);
      const size = 76 + Math.min(28, (d.positions || 0) * 4);
      const sub = d.positions ? `${d.positions} vị trí` : 'chưa có vị trí';
      const title = `${d.dept} — cần ${d.need} suất · đang bố trí ${d.assigned} · thiếu ${d.shortage}`
        + (ctx.hasData ? '' : ' · chưa có dữ liệu bố trí ngày này');
      return `<button type="button" class="hnm-bubble ${meta.cls}${d.dept === activeDept ? ' is-on' : ''}"
          data-hnm-dept="${escapeHTML(d.dept)}" style="--fill:${pct}%;--hs:${size}px" title="${escapeHTML(title)}"
          aria-pressed="${d.dept === activeDept ? 'true' : 'false'}">
        <span class="hnm-bubble-fill" aria-hidden="true"></span>
        <span class="hnm-bubble-in">
          <b>${ctx.hasData ? `${d.assigned}/${d.need}` : '—'}</b>
          <i>${escapeHTML(d.dept)}</i>
          <u>${escapeHTML(sub)}${d.shortage ? ` · thiếu ${d.shortage}` : ''}</u>
        </span>
        ${d.shortage ? '<span class="hnm-bubble-dot" aria-hidden="true"></span>' : ''}
      </button>`;
    }).join('');
  }

  // Bong bóng đang chọn (thu nhỏ) + chùm chấm 4 bộ phận còn lại để đổi nhanh
  function hnmFocusHtml(rows, ctx, dept) {
    const sums = hrNeedDeptSummaries(rows, ctx);       // tính 1 lần
    const sum = sums.find(d => d.dept === dept) || { dept, need: 0, assigned: 0, covered: 0, shortage: 0, status: 'empty', positions: 0 };
    const meta = hrNeedStatusMeta(sum.status);
    const pct = sum.need ? Math.round((sum.covered || 0) * 100 / sum.need) : 0;
    const others = sums.filter(d => d.dept !== dept).map(d => {
      const m = hrNeedStatusMeta(d.status);
      return `<button type="button" class="hnm-dot ${m.cls}" data-hnm-dept="${escapeHTML(d.dept)}" title="${escapeHTML(d.dept)} — ${escapeHTML(m.label)}">${escapeHTML(d.dept.slice(0, 2))}</button>`;
    }).join('');
    return `
      <button type="button" class="hnm-back" data-hnm-back title="Quay lại chùm bong bóng bộ phận">
        <i data-lucide="chevron-left"></i> Bộ phận
      </button>
      <div class="hnm-bubble hnm-bubble-sm ${meta.cls} is-on" style="--fill:${pct}%">
        <span class="hnm-bubble-fill" aria-hidden="true"></span>
        <span class="hnm-bubble-in"><b>${sum.assigned}/${sum.need}</b><i>${escapeHTML(dept)}</i><u>${escapeHTML(meta.label)}</u></span>
      </div>
      <div class="hnm-dots">${others}</div>`;
  }

  // Cấp 2 — 1 THẺ VỊ TRÍ (pill) + cấp 3 (chip người) nằm ngay bên phải
  function hnmPosRowHtml(rm, ctx, ui) {
    const meta = hrNeedStatusMeta(rm.status);
    const open = hnmIsPosOpen(ui, rm.key);
    const q = hnmNormQ(ui.q);
    const hitPos = q && hnmNormQ(rm.positionName).includes(q);
    const split = rm.needPerShift.join('+');
    const badge = `${rm.assignedTotal}/${rm.needTotal}`;
    const modeTip = rm.mode === 'each'
      ? 'Đang chia: MỖI CA ĐỦ N (bấm để chuyển sang chia đều)'
      : 'Đang chia: CHIA ĐỀU theo ca (bấm để chuyển sang mỗi ca đủ N)';
    const gauges = rm.needPerShift.map((n, si) => {
      const have = rm.counts[si];
      const w = n > 0 ? Math.min(100, Math.round(have * 100 / n)) : 0;
      const gcls = n <= 0 ? 'is-off' : (have >= n ? 'is-full' : (have ? 'is-part' : 'is-empty'));
      const label = rm.cols > 1 ? `Ca ${si + 1}` : 'Suất';
      return `<span class="hnm-gauge ${gcls}" title="${label}: ${have}/${n} người">
        <span class="hnm-gauge-bar"><i style="width:${w}%"></i></span><em>${label}</em><b>${have}/${n}</b>
      </span>`;
    }).join('');
    const chips = [];
    rm.assigned.forEach(a => chips.push(hnmPersonChipHtml(a, rm, ctx, q)));
    // Ô thiếu: bấm để mở hộp bố trí đúng ca
    rm.needPerShift.forEach((n, si) => {
      for (let k = rm.counts[si]; k < n; k++) {
        chips.push(`<button type="button" class="hnm-slot" data-hnm-add="${escapeHTML(rm.positionId)}" data-shift="${si}"
          title="Thiếu người — bấm để bố trí cho ${rm.cols > 1 ? 'ca ' + (si + 1) : 'vị trí này'}">
          <span>?</span><em>${rm.cols > 1 ? 'Ca ' + (si + 1) : 'Thiếu'}</em></button>`);
      }
    });
    if (!chips.length) {
      chips.push(`<span class="hnm-empty-chip">${ctx.hasData ? 'Chưa bố trí ai' : 'Chưa có dữ liệu bố trí ngày này'}</span>`);
    }
    return `<div class="hnm-pos ${meta.cls}${open ? ' is-open' : ''}${hitPos ? ' is-hit' : ''}" data-hnm-row="${escapeHTML(rm.key)}">
      <div class="hnm-pos-line">
        <button type="button" class="hnm-pos-pill" data-hnm-toggle="${escapeHTML(rm.key)}" aria-expanded="${open ? 'true' : 'false'}"
          title="${escapeHTML(rm.positionName)} — ${escapeHTML(meta.label)}">
          <span class="hnm-pos-ic"><i data-lucide="git-branch"></i></span>
          <span class="hnm-pos-name">${escapeHTML(rm.positionName || '—')}</span>
          <span class="hnm-pos-badge">${badge}</span>
        </button>
        <span class="hnm-pos-tools">
          <label class="hnm-need hnm-edit-only" title="Số suất cần cho CẢ NGÀY (tự chia theo ca)">Cần
            <input type="number" min="0" max="999" step="1" value="${rm.needDay}" data-hnm-need="${escapeHTML(rm.row.id)}">
          </label>
          <span class="hnm-split${rm.cols > 1 ? '' : ' is-off'}" title="Chia theo ca">${rm.cols > 1 ? split : '1 ca'}</span>
          <button type="button" class="hnm-mini hnm-edit-only${rm.mode === 'each' ? ' is-each' : ''}" data-hnm-mode="${escapeHTML(rm.row.id)}" title="${modeTip}">
            <i data-lucide="${rm.mode === 'each' ? 'copy' : 'columns'}"></i>
          </button>
          ${rm.positionId ? `<button type="button" class="hnm-mini hnm-edit-only" data-hnm-add="${escapeHTML(rm.positionId)}" data-shift="0" title="Bố trí người cho vị trí này">
            <i data-lucide="user-plus"></i>
          </button>
          <button type="button" class="hnm-mini" data-hnm-board="${escapeHTML(rm.positionId)}" title="Mở Bảng bố trí đúng ngày/bộ phận">
            <i data-lucide="external-link"></i>
          </button>` : ''}
        </span>
      </div>
      <div class="hnm-pos-detail"${open ? '' : ' hidden'}>
        <div class="hnm-gauges">${gauges}</div>
        <div class="hnm-chips">${chips.join('')}</div>
        <div class="hnm-pos-foot">
          <span class="hnm-foot-item" title="Số người ĐANG LÀM VIỆC có kỹ năng vị trí này (đếm 1 người 1 lần, không phụ thuộc bộ phận)">
            <i data-lucide="award"></i>${rm.skilled} có kỹ năng${rm.skilledSame !== rm.skilled ? ` (${rm.skilledSame} cùng BP)` : ''}
          </span>
          ${rm.sharedEmpIds.length ? `<span class="hnm-foot-item is-shared"><i data-lucide="link-2"></i>${rm.sharedEmpIds.length} làm nhiều vị trí</span>` : ''}
          ${rm.unskilledIds.length ? `<span class="hnm-foot-item is-warn"><i data-lucide="user-x"></i>${rm.unskilledIds.length} ngoài kỹ năng</span>` : ''}
          ${rm.conflictIds.length ? `<span class="hnm-foot-item is-bad"><i data-lucide="alarm-clock"></i>${rm.conflictIds.length} trùng giờ</span>` : ''}
          ${rm.status === 'no-data' ? '<span class="hnm-foot-item is-muted"><i data-lucide="cloud-off"></i>chưa có bố trí</span>' : ''}
        </div>
      </div>
    </div>`;
  }

  // Chip 1 NGƯỜI trong thẻ vị trí (cấp 3) — dùng chung/ngoài kỹ năng/trùng giờ có dấu riêng
  function hnmPersonChipHtml(a, rm, ctx, q) {
    const emp = hrEmpById(a.employeeId);
    const name = emp ? (emp.name || '') : 'Đã xóa';
    const shared = ctx.shared.has(a.employeeId);
    const conflict = ctx.conflict.has(a.id);
    const unskilled = rm.unskilledIds.includes(a.employeeId);
    const hit = q && (hnmNormQ(name).includes(q) || hnmNormQ(emp ? emp.code : '').includes(q));
    const end = ctx.schedule.endById.get(a.id) || '';
    const timeTxt = `${fmtHour(a.start)}${end ? '–' + fmtHour(end) : ' → hết ca'}`;
    const cls = ['hnm-person'];
    if (shared) cls.push('is-shared');
    if (conflict) cls.push('is-conflict');
    if (unskilled) cls.push('is-unskilled');
    if (hit) cls.push('is-hit');
    const tip = `${name}${emp && emp.code ? ' · ' + emp.code : ''} · ${timeTxt}`
      + (shared ? ' · làm nhiều vị trí' : '') + (conflict ? ' · TRÙNG GIỜ với vị trí khác' : '')
      + (unskilled ? ' · bố trí ngoài kỹ năng' : '');
    return `<button type="button" class="${cls.join(' ')}" data-hnm-person="${escapeHTML(a.employeeId)}"
        data-hnm-pos="${escapeHTML(rm.positionId)}" data-hnm-assign="${escapeHTML(a.id)}" title="${escapeHTML(tip)}">
      <b>${escapeHTML(hrShortName(name))}</b><i>${escapeHTML(timeTxt)}</i>
      ${shared ? '<u title="Làm nhiều vị trí">↔</u>' : ''}${conflict ? '<s title="Trùng giờ">!</s>' : ''}
    </button>`;
  }

  function hnmNormQ(s) { return hrStripDiacritics(String(s || '')).toLowerCase().replace(/\s+/g, ' ').trim(); }

  function hnmIsPosOpen(ui, key) {
    if (!Array.isArray(ui.openPos)) return true;         // mặc định mở tất cả
    return ui.openPos.includes(key);
  }

  // Cột phải: NGƯỜI LÀM NHIỀU VỊ TRÍ (+ DỰ BỊ khi bật "Đường kỹ năng")
  function hnmSharedColHtml(rows, ctx, dept, ui) {
    const sharedNodes = [];
    ctx.shared.forEach((posIds, empId) => {
      const mine = rows.filter(rm => rm.assignedIds.includes(empId));
      const inDept = mine.filter(rm => rm.dept === dept);
      if (!inDept.length) return;
      const emp = hrEmpById(empId);
      const list = mine.map(rm => {
        const a = rm.assigned.find(x => x.employeeId === empId);
        const conflict = a && ctx.conflict.has(a.id);
        return `<span class="hnm-node-pos${conflict ? ' is-bad' : ''}" data-hnm-node-pos="${escapeHTML(rm.positionId)}">${escapeHTML(rm.positionName)}${conflict ? ' ⚠' : ''}</span>`;
      }).join('');
      sharedNodes.push(`<div class="hnm-node is-shared" data-hnm-person="${escapeHTML(empId)}" title="${escapeHTML(emp ? emp.name : 'Đã xóa')} — làm ${mine.length} vị trí">
        <b>${escapeHTML(hrShortName(emp ? emp.name : 'Đã xóa'))}</b>
        <span class="hnm-node-pos-list">${list}</span>
      </div>`);
    });
    const reserveNodes = [];
    if (ui.showSkillLinks) {
      const byEmp = new Map();
      rows.filter(rm => rm.dept === dept).forEach(rm => {
        rm.reserveIds.forEach(id => {
          if (!byEmp.has(id)) byEmp.set(id, []);
          byEmp.get(id).push(rm.positionId);
        });
      });
      byEmp.forEach((posIds, empId) => {
        const emp = hrEmpById(empId);
        if (!emp) return;
        reserveNodes.push(`<div class="hnm-node is-reserve" data-hnm-person="${escapeHTML(empId)}" data-hnm-reserve-pos="${escapeHTML(posIds.join(','))}"
          title="${escapeHTML(emp.name)} — có kỹ năng, chưa bố trí ở vị trí này">
          <b>${escapeHTML(hrShortName(emp.name))}</b><em>${posIds.length} kỹ năng</em>
        </div>`);
      });
    }
    if (!sharedNodes.length && !reserveNodes.length) {
      return `<div class="hnm-node-empty">${ctx.hasData ? 'Không có ai làm nhiều vị trí trong ngày này.' : 'Chưa có dữ liệu bố trí.'}</div>`;
    }
    return `
      ${sharedNodes.length ? `<div class="hnm-node-head"><i data-lucide="link-2"></i> Người làm nhiều vị trí <b>${sharedNodes.length}</b></div>${sharedNodes.join('')}` : ''}
      ${reserveNodes.length ? `<div class="hnm-node-head"><i data-lucide="sprout"></i> Dự bị (có kỹ năng) <b>${reserveNodes.length}</b></div>${reserveNodes.join('')}` : ''}`;
  }

  // Danh sách thẻ vị trí (cấp 2) của bộ phận đang chọn
  function hnmPosListHtml(rows, ctx, dept, ui) {
    const q = hnmNormQ(ui.q);
    let list = rows.filter(rm => rm.dept === dept);
    if (ui.onlyShort) list = list.filter(rm => rm.status === 'short');
    if (q) {
      list = list.filter(rm => {
        if (hnmNormQ(rm.positionName).includes(q)) return true;
        if (rm.assigned.some(a => { const e = hrEmpById(a.employeeId); return e && (hnmNormQ(e.name).includes(q) || hnmNormQ(e.code).includes(q)); })) return true;
        return rm.skilledIds.some(id => { const e = hrEmpById(id); return e && hnmNormQ(e.name).includes(q); });
      });
    }
    list = list.slice().sort((a, b) => {
      const w = x => (x.status === 'short' ? 0 : x.status === 'no-data' ? 1 : x.status === 'over' ? 2 : 3);
      return w(a) - w(b) || String(a.positionName).localeCompare(String(b.positionName), 'vi');
    });
    if (!list.length) {
      const deptRows = rows.filter(rm => rm.dept === dept);
      const msg = !deptRows.length
        ? `Bộ phận <b>${escapeHTML(dept)}</b> chưa có vị trí nào.`
        : (ui.onlyShort ? 'Không có vị trí nào đang thiếu người 🎉' : 'Không tìm thấy vị trí / người khớp từ khóa.');
      return `<div class="hnm-empty">
        <i data-lucide="git-branch"></i><p>${msg}</p>
        ${!deptRows.length ? `<button type="button" class="btn btn-outline btn-sm" data-hnm-addpos="${escapeHTML(dept)}" data-perm="hr"><i data-lucide="plus"></i> Thêm vị trí</button>` : ''}
      </div>`;
    }
    return list.map(rm => hnmPosRowHtml(rm, ctx, ui)).join('');
  }

  // BẢNG CHI TIẾT (thu gọn) — vẫn cho sửa "Cần", xem ghi chú, sửa/xóa dòng
  function renderHrNeedTable(rows, dept) {
    const tbody = document.getElementById('hr-posneed-body');
    if (!tbody) return;
    const list = (dept ? rows.filter(rm => rm.dept === dept) : rows).slice().sort((a, b) =>
      HR_DEPARTMENTS.indexOf(a.dept) - HR_DEPARTMENTS.indexOf(b.dept) ||
      String(a.positionName).localeCompare(String(b.positionName), 'vi'));
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="padding:22px;color:var(--text-muted);">
        <i data-lucide="target" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>Chưa có vị trí nào — thêm Vị Trí Làm Việc ở thẻ <b>"Vị Trí &amp; Kỹ Năng"</b>, dòng sẽ tự động xuất hiện. Có thể bấm "Thêm Vị Trí Cần" để tạo dòng thủ công.</p></td></tr>`;
      return;
    }
    tbody.innerHTML = list.map(rm => {
      const meta = hrNeedStatusMeta(rm.status);
      const sharedNames = rm.sharedEmpIds.map(id => (hrEmpById(id) || {}).name || '').filter(Boolean).join(', ');
      const shiftTxt = rm.cols > 1
        ? rm.counts.map((c, i) => `Ca ${i + 1}: ${c}/${rm.needPerShift[i]}`).join(' · ')
        : `${rm.counts[0]}/${rm.needPerShift[0]}`;
      return `<tr class="${rm.status === 'short' ? 'is-short-row' : ''}">
        <td>${escapeHTML(rm.dept || '—')}</td>
        <td><strong>${escapeHTML(rm.positionName || '—')}</strong>
          <span class="hnm-status ${meta.cls}">${escapeHTML(meta.label)}</span></td>
        <td><input type="number" min="0" max="999" class="form-input" style="width:74px;padding:3px 6px;" value="${rm.needDay}"
          onchange="app.hrSetPositionNeedQty('${rm.row.id}','needQty',this.value)" title="Số suất cần cho CẢ NGÀY (tự chia theo ca)"></td>
        <td><span class="hnm-split${rm.cols > 1 ? '' : ' is-off'}">${rm.cols > 1 ? rm.needPerShift.join('+') : '1 ca'}</span></td>
        <td>${rm.skilled}${rm.skilledSame !== rm.skilled ? ` <small class="hnm-muted">(${rm.skilledSame} cùng BP)</small>` : ''}</td>
        <td>${rm.assignedTotal} <small class="hnm-muted">${escapeHTML(shiftTxt)}</small></td>
        <td>${rm.sharedEmpIds.length ? `<span class="hnm-shared-tag" title="${escapeHTML(sharedNames)}">↔ ${rm.sharedEmpIds.length}</span>` : '<span class="hnm-muted">—</span>'}</td>
        <td><strong style="color:${rm.shortage > 0 ? 'var(--danger)' : (rm.status === 'no-data' ? 'var(--text-muted)' : '#16a34a')};">${rm.status === 'no-data' ? '—' : rm.shortage}</strong></td>
        <td class="hr-notes" title="${escapeHTML(rm.row.notes || '')}">${escapeHTML(rm.row.notes || '—')}</td>
        <td class="text-right">
          <div style="display:flex;justify-content:flex-end;gap:4px;">
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrEditPositionNeed('${rm.row.id}')" title="Sửa"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrDeletePositionNeed('${rm.row.id}')" title="Xóa" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  // ĐIỂM RENDER DUY NHẤT của thẻ (gọi trong renderPositionNeedsTable)
  function renderHrNeedCard() {
    const ui = hrNeedReadUi();
    const dateISO = hrNeedDateISO();
    const { ctx, rows } = hrNeedAllRows(dateISO);
    const dept = HR_DEPARTMENTS.includes(ui.dept) ? ui.dept : '';
    const totals = hrNeedTotalsOf(rows, dept);
    const countEl = document.getElementById('hr-posneed-count');
    if (countEl) {
      if (!ctx.hasData) {
        countEl.textContent = `${dept || 'Tất cả bộ phận'} · ${fmtDateDMY(dateISO)} — chưa có dữ liệu bố trí ngày này`;
      } else {
        countEl.textContent = `${dept || 'Tất cả bộ phận'} · ${fmtDateDMY(dateISO)} — cần ${totals.need} suất · đang bố trí ${totals.assigned} · còn thiếu ${totals.shortage}`
          + ` · ${totals.shared} người làm nhiều vị trí (${totals.positions} vị trí)`;
      }
    }
    const tb = document.getElementById('hnm-toolbar');
    if (tb) tb.innerHTML = hnmToolbarHtml(ui, dateISO);
    const wrap = document.getElementById('hr-need-map');
    if (wrap) {
      wrap.dataset.dept = dept;
      const kpi = document.getElementById('hnm-kpi');
      if (kpi) kpi.innerHTML = hnmKpiHtml(totals, dept);
      const bub = document.getElementById('hnm-dept-bubbles');
      if (bub) bub.innerHTML = hnmBubblesHtml(rows, ctx, dept);
      const focus = document.getElementById('hnm-focus');
      if (focus) focus.innerHTML = dept ? hnmFocusHtml(rows, ctx, dept) : '';
      const posCol = document.getElementById('hnm-pos-col');
      if (posCol) posCol.innerHTML = dept ? hnmPosListHtml(rows, ctx, dept, ui) : '';
      const sharedCol = document.getElementById('hnm-shared-col');
      if (sharedCol) sharedCol.innerHTML = dept ? hnmSharedColHtml(rows, ctx, dept, ui) : '';
      const legend = document.getElementById('hnm-legend');
      if (legend) {
        legend.innerHTML = dept ? `
          <span class="hnm-lg is-ok">Đủ người</span>
          <span class="hnm-lg is-short">Thiếu</span>
          <span class="hnm-lg is-over">Dư</span>
          <span class="hnm-lg is-nodata">Chưa có bố trí</span>
          <span class="hnm-lg-note">Thanh = suất theo ca · chip ↔ = người làm nhiều vị trí · nét đứt = đường kỹ năng · bấm chip để tô sáng người đó</span>` : '';
      }
      // Đường nối vẽ SAU khi trình duyệt bố cục xong
      const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (cb => setTimeout(cb, 0));
      raf(() => hnmDrawLinks());
    }
    renderHrNeedTable(rows, dept);
    hrScheduleIcons();
  }

  // ── TƯƠNG TÁC SƠ ĐỒ 3 CẤP ──────────────────────────────────────
  function hnmSelectDept(dept) {
    if (!HR_DEPARTMENTS.includes(dept)) return;
    hrNeedWriteUi({ dept, q: '' });
    renderHrNeedCard();
    updateHrCardGrid();
  }
  function hnmBack() {
    hrNeedWriteUi({ dept: '' });
    renderHrNeedCard();
    updateHrCardGrid();
  }
  function hnmSetDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return;
    hrNeedWriteUi({ date: d });
    renderHrNeedCard();
  }
  function hnmShiftDay(days) { hnmSetDate(hrShiftDateISO(hrNeedDateISO(), Number(days) || 0)); }
  function hnmToday() { hnmSetDate(hrTodayISO()); }
  function hnmSetSearch(val) { hrNeedWriteUi({ q: String(val || '') }); renderHrNeedCard(); }
  function hnmSetOnlyShort(on) { hrNeedWriteUi({ onlyShort: !!on }); renderHrNeedCard(); }
  function hnmSetSkillLinks(on) { hrNeedWriteUi({ showSkillLinks: !!on }); renderHrNeedCard(); }
  function hnmTogglePos(key) {
    const ui = hrNeedReadUi();
    const all = (state.hrPositionNeeds || []).map(r => r.positionId || r.id);
    let open = Array.isArray(ui.openPos) ? ui.openPos.slice() : all;
    if (open.includes(key)) open = open.filter(x => x !== key);
    else open.push(key);
    hrNeedWriteUi({ openPos: open });
    renderHrNeedCard();
  }
  function hnmNeedRow(rowId) { return (state.hrPositionNeeds || []).find(r => r.id === rowId) || null; }
  function hnmSetNeed(rowId, val) {
    if (!requireEditPermission()) return;
    const r = hnmNeedRow(rowId);
    if (!r) return;
    const v = Math.max(0, Math.min(999, parseInt(val, 10) || 0));
    if (v === (parseInt(r.needQty, 10) || 0)) return;
    r.needQty = v;
    r.updatedAt = new Date().toISOString();
    saveHrData(['hrPositionNeeds']);
    renderHrNeedCard();
    updateHrCardGrid();
    try { renderHrBoard(); } catch (e) { /* bảng bố trí đang đóng */ }
  }
  function hnmToggleMode(rowId) {
    if (!requireEditPermission()) return;
    const r = hnmNeedRow(rowId);
    if (!r) return;
    r.needMode = hrNeedModeOf(r) === 'each' ? 'even' : 'each';
    r.updatedAt = new Date().toISOString();
    saveHrData(['hrPositionNeeds']);
    renderHrNeedCard();
    updateHrCardGrid();
    try { renderHrBoard(); } catch (e) { /* bảng bố trí đang đóng */ }
  }
  // Mở Bảng bố trí đúng NGÀY + BỘ PHẬN của vị trí (bấm từ pill)
  function hnmOpenBoard(posId, shiftIdx) {
    const pos = posId ? hrPosById(posId) : null;
    state.hrBoardDate = hrNeedDateISO();
    if (pos && pos.department) state.hrBoardDept = hrDeptAliasOf(pos.department);
    else if (HR_DEPARTMENTS.includes(hrNeedReadUi().dept)) state.hrBoardDept = hrNeedReadUi().dept;
    if (shiftIdx != null && Number.isFinite(Number(shiftIdx))) {
      state.hrBoardShiftMode = Number(shiftIdx) === 1 ? 'night' : 'day';
    }
    revealHrBoardInline();
  }
  function hnmOpenAssign(posId, shiftIdx) {
    if (!requireEditPermission()) return;
    const pos = posId ? hrPosById(posId) : null;
    state.hrBoardDate = hrNeedDateISO();
    if (pos && pos.department) state.hrBoardDept = hrDeptAliasOf(pos.department);
    else if (HR_DEPARTMENTS.includes(hrNeedReadUi().dept)) state.hrBoardDept = hrNeedReadUi().dept;
    state.hrBoardShiftMode = Number(shiftIdx) === 1 ? 'night' : 'day';
    try { renderHrBoard(); } catch (e) {}
    try { hrBoardOpenAssign(posId, Number(shiftIdx) || 0, ''); } catch (e) {}
  }
  function hnmAddPosition(dept) {
    if (!requireEditPermission()) return;
    try { openPositionModal(); } catch (e) { return; }
    const sel = document.getElementById('position-department');
    if (sel && dept) sel.value = dept;
  }

  // Bấm 1 người → tô sáng MỌI chip/node của người đó (thấy ngay ai làm nhiều vị trí)
  function hnmHotPerson(empId) {
    if (!empId || !document.querySelectorAll) return;
    const nodes = Array.from(document.querySelectorAll('[data-hnm-person]'));
    const anyHot = nodes.some(el => el.classList && el.classList.contains('is-hot'));
    const same = nodes.some(el => el.classList && el.classList.contains('is-hot') && el.getAttribute('data-hnm-person') === empId);
    const on = !(anyHot && same);            // bấm lại đúng người đang tô = bỏ tô
    nodes.forEach(el => {
      if (!el.classList) return;
      el.classList.toggle('is-hot', on && el.getAttribute('data-hnm-person') === empId);
    });
    if (document.querySelectorAll) {
      Array.from(document.querySelectorAll('.hnm-pos')).forEach(el => { if (el.classList) el.classList.remove('is-hot-pos'); });
    }
    if (on) {
      nodes.forEach(el => {
        if (!el.classList || el.getAttribute('data-hnm-person') !== empId) return;
        const rowEl = el.closest ? el.closest('.hnm-pos') : null;
        if (rowEl && rowEl.classList) rowEl.classList.add('is-hot-pos');
      });
    }
    hnmDrawLinks();
  }

  // NỐI ĐƯỜNG (SVG): pill ↔ node "người làm nhiều vị trí" + nét đứt tới "dự bị"
  function hnmDrawLinks() {
    const svg = document.getElementById('hnm-links');
    if (!svg || !document.querySelector) return;
    const stage = document.querySelector('.hnm-stage');
    if (!stage || typeof stage.getBoundingClientRect !== 'function') return;
    let base = null;
    try { base = stage.getBoundingClientRect(); } catch (e) { base = null; }
    if (!base || !base.width) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('viewBox', `0 0 ${Math.round(base.width)} ${Math.round(base.height)}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const rectOf = el => { try { return el.getBoundingClientRect(); } catch (e) { return null; } };
    const pillOf = pid => document.querySelector(`.hnm-pos[data-hnm-row="${pid}"] .hnm-pos-pill`);
    const draw = (from, to, cls) => {
      if (!from || !to) return;
      const a = rectOf(from), b = rectOf(to);
      if (!a || !b) return;
      if (typeof document.createElementNS !== 'function') return;
      const x1 = a.right - base.left, y1 = a.top - base.top + a.height / 2;
      const x2 = b.left - base.left, y2 = b.top - base.top + b.height / 2;
      const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
      p.setAttribute('class', 'hnm-link ' + (cls || ''));
      svg.appendChild(p);
    };
    // 1) người làm nhiều vị trí: nối tới TỪNG thẻ vị trí của họ
    Array.from(document.querySelectorAll('.hnm-node.is-shared')).forEach(node => {
      Array.from(node.querySelectorAll('[data-hnm-node-pos]')).forEach(tag => {
        draw(pillOf(tag.getAttribute('data-hnm-node-pos')), node, 'is-shared');
      });
    });
    // 2) dự bị: nét đứt tới các vị trí họ có kỹ năng
    Array.from(document.querySelectorAll('.hnm-node.is-reserve')).forEach(node => {
      String(node.getAttribute('data-hnm-reserve-pos') || '').split(',').filter(Boolean).forEach(pid => {
        draw(pillOf(pid), node, 'is-skill');
      });
    });
  }

  function openPositionNeedModal(id) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-position-need');
    const form = document.getElementById('position-need-form');
    if (!modal || !form) return;
    form.reset();
    const deptSel = document.getElementById('posneed-department');
    if (deptSel) deptSel.innerHTML = hrDeptOptions();
    const titleEl = document.getElementById('posneed-modal-title');

    if (id) {
      const r = (state.hrPositionNeeds || []).find(x => x.id === id);
      if (!r) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Sửa Vị Trí Cần: ${escapeHTML(r.position || '')}`;
      document.getElementById('posneed-id').value = r.id;
      document.getElementById('posneed-department').value = hrDeptAliasOf(r.department) || HR_DEPARTMENTS[0];
      fillPosNeedPositionSelect(r.positionId, r.position);
      document.getElementById('posneed-need').value = r.needQty || 1;
      const modeEl = document.getElementById('posneed-mode');
      if (modeEl) modeEl.value = hrNeedModeOf(r);
      document.getElementById('posneed-have').value = r.haveQty || 0;
      document.getElementById('posneed-notes').value = r.notes || '';
    } else {
      if (titleEl) titleEl.innerHTML = `<i data-lucide="target"></i> Thêm Vị Trí Cần Nhân Sự`;
      document.getElementById('posneed-id').value = '';
      fillPosNeedPositionSelect();
      document.getElementById('posneed-need').value = 1;
      const modeEl = document.getElementById('posneed-mode');
      if (modeEl) modeEl.value = 'even';
      document.getElementById('posneed-have').value = 0;
    }
    modal.classList.add('show');
    hrScheduleIcons();
  }

  // Điền select Vị Trí trong modal (lọc theo bộ phận đang chọn; vị trí
  // "chung" không gán bộ phận luôn hiển thị). Giữ lại tên vị trí cũ nếu
  // không còn trong danh mục (dòng dữ liệu cũ vẫn sửa được).
  function fillPosNeedPositionSelect(positionId, keepName) {
    const sel = document.getElementById('posneed-position');
    if (!sel) return;
    const dept = document.getElementById('posneed-department')?.value || '';
    const opts = (state.hrPositions || [])
      .filter(p => !dept || !p.department || hrDeptAliasOf(p.department) === dept)
      .map(p => `<option value="${escapeHTML(p.name)}" data-pos-id="${escapeHTML(p.id)}">${escapeHTML(p.name)}${p.department ? ' — ' + escapeHTML(p.department) : ''}</option>`).join('');
    sel.innerHTML = '<option value="">— Chọn vị trí —</option>' + opts +
      (keepName && !(state.hrPositions || []).some(p => p.name === keepName)
        ? `<option value="${escapeHTML(keepName)}">${escapeHTML(keepName)} (không còn trong danh mục)</option>` : '');
    if (keepName) sel.value = keepName; else if (positionId) {
      const p = (state.hrPositions || []).find(x => x.id === positionId);
      if (p) sel.value = p.name;
    }
  }

  function closePositionNeedModal() {
    document.getElementById('modal-position-need')?.classList.remove('show');
  }

  function handlePositionNeedSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const id = document.getElementById('posneed-id').value;
    const position = document.getElementById('posneed-position').value.trim();
    const department = hrDeptAliasOf(document.getElementById('posneed-department').value);
    const needQty = parseInt(document.getElementById('posneed-need').value) || 0;
    const needModeEl = document.getElementById('posneed-mode');
    const needMode = needModeEl && needModeEl.value === 'each' ? 'each' : 'even';
    if (!position) { showToast('Vị trí không được để trống!', 'error'); return; }
    // Trùng (bộ phận + vị trí): yêu cầu sửa dòng có sẵn thay vì tạo dòng trùng lặp
    const dup = (state.hrPositionNeeds || []).find(r =>
      r.id !== id && hrDeptAliasOf(r.department) === department && (r.position || '').trim() === position);
    if (dup) { showToast(`Vị trí "${position}" của bộ phận ${department} đã có trong bảng — sửa dòng đã có nhé!`, 'error'); return; }
    if (needQty <= 0) { showToast('Số người cần phải lớn hơn 0!', 'error'); return; }
    const posDef = (state.hrPositions || []).find(p => p.name === position);
    const data = {
      id: id || `posneed-${Date.now()}`,
      department,
      position,
      positionId: posDef ? posDef.id : '',
      needQty,
      needMode,
      haveQty: parseInt(document.getElementById('posneed-have').value) || 0,
      notes: document.getElementById('posneed-notes').value.trim(),
      updatedAt: new Date().toISOString()
    };
    if (id) {
      const idx = state.hrPositionNeeds.findIndex(x => x.id === id);
      if (idx !== -1) state.hrPositionNeeds[idx] = { ...state.hrPositionNeeds[idx], ...data };
      showToast(`Đã cập nhật "${position}" (${department})!`, 'success');
    } else {
      data.createdAt = new Date().toISOString();
      state.hrPositionNeeds.push(data);
      showToast(`Đã thêm "${position}" (${department})!`, 'success');
    }
    saveHrData();
    closePositionNeedModal();
    renderHrView();
  }

  function deletePositionNeed(id) {
    if (!requireEditPermission()) return;
    trackDeleted('hrPositionNeeds', id);
    state.hrPositionNeeds = (state.hrPositionNeeds || []).filter(r => r.id !== id);
    saveHrData();
    renderHrView();
    showToast('Đã xóa dòng "Nhân sự cần tại vị trí" (vị trí sẽ không tự nạp lại)', 'info');
  }

  // ── TỰ ĐỘNG NẠP VỊ TRÍ VÀO BẢNG TRUNG GIAN ──────────────────────
  // Mỗi vị trí trong danh mục (hrPositions) được bảo đảm có 1 dòng trong
  // bảng "Nhân sự cần tại các vị trí": gọi khi mở tab (nạp lần đầu / vị trí
  // mới) và khi thêm vị trí mới trong thẻ "Vị Trí & Kỹ Năng". Dòng dùng id
  // ổn định `posneed-pos-<vị trí id>` — nếu người dùng XÓA dòng đó, dấu vết
  // xóa (tombstone) giữ cho vị trí không được nạp lại. Số người hiện có
  // mặc định được đếm tự động từ hồ sơ; số người cần = 1 (chỉnh sửa tay).
  function posNeedIdForPosition(posId) { return `posneed-pos-${posId}`; }

  function ensurePositionNeedsFromPositions() {
    const positions = state.hrPositions || [];
    if (!positions.length) return false;
    const have = new Set((state.hrPositionNeeds || []).map(r => r.id));
    // Đã có dòng (nhập tay hoặc tự nạp) cho vị trí này ⇒ KHÔNG nạp thêm dòng trùng
    const havePos = new Set((state.hrPositionNeeds || []).map(r => r.positionId).filter(Boolean));
    const dead = (state.deletedIds && state.deletedIds.hrPositionNeeds) || {};
    let added = false;
    positions.forEach(p => {
      const id = posNeedIdForPosition(p.id);
      if (have.has(id) || havePos.has(p.id) || dead[id]) return;
      state.hrPositionNeeds = state.hrPositionNeeds || [];
      state.hrPositionNeeds.push({
        id,
        department: hrDeptAliasOf(p.department) || 'Chung',
        position: p.name,
        positionId: p.id,
        needQty: 1,
        haveQty: hrCountEmployeesAtPosition(p.department || '', p.id, p.name),
        notes: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        autoFrom: 'hrPositions' // nguồn dữ liệu (bảng khác) — dùng cho chức năng sắp bổ sung
      });
      added = true;
    });
    if (added) {
      saveHrData(['hrPositionNeeds']);
      updateHrCardGrid();
    }
    return added;
  }

  // CHỈNH SỬA TAY từng ô "Số người cần" / "Số người hiện có" ngay trên bảng
  function hrSetPositionNeedQty(id, field, rawVal) {
    if (!requireEditPermission()) return;
    const r = (state.hrPositionNeeds || []).find(x => x.id === id);
    if (!r || (field !== 'needQty' && field !== 'haveQty')) return;
    const v = Math.max(0, parseInt(rawVal, 10) || 0);
    r[field] = v;
    r.updatedAt = new Date().toISOString();
    saveHrData();
    renderHrView();
  }

  // LẤY DỮ LIỆU TỪ BẢNG KHÁC: cập nhật "Số người hiện có" của mọi dòng
  // bằng cách đếm từ danh sách nhân viên (trạng thái "Đang làm việc").
  function syncPositionNeedsFromEmployees() {
    if (!requireEditPermission()) return;
    const list = state.hrPositionNeeds || [];
    if (!list.length) { showToast('Chưa có dòng nào để đồng bộ.', 'info'); return; }
    list.forEach(r => { r.haveQty = hrCountEmployeesAtPosition(r.department, r.positionId, r.position); r.updatedAt = new Date().toISOString(); });
    saveHrData();
    renderHrView();
    showToast(`Đã đồng bộ số người hiện có cho ${list.length} dòng từ hồ sơ nhân viên.`, 'success');
  }


  return { attRecordOf, attStatusOf, ensureAttRecord, setAttendanceStatus, toggleAttendancePosition, setAttendanceNote, hrAttSetDate, hrAttShiftDay, hrAttGoToday, hrAttSetMonth, attPositionsFor, renderHrAttendanceCard, computeAttendanceStats, computeDeptAttendanceRates, isHrMechanicalDepartment, setWorkerEvaluationEfficiencyProvider, workerEvaluationAttendance, computeWorkerEvaluation, readWorkerEvaluationView, setWorkerEvaluationView, setWorkerEvaluationGrade, workerEvaluationGradeControl, openWorkerEvaluationAttendance, openWorkerEvaluationAssignmentDate, revealHrBoardInline, renderWorkerEvaluation, renderHrAttendanceStats, renderHrRecruitmentTable, openRecruitmentModal, closeRecruitmentModal, handleRecruitmentSubmit, deleteRecruitment, renderPositionNeedsTable, hrNeedReadUi, hrNeedWriteUi, hrNeedDateISO, hrNeedSplitOf, hrNeedModeOf, hrNeedColCount, hrEmployeeHasPos, hrNeedCtx, hrNeedRowMetrics, hrNeedAllRows, hrNeedTotalsOf, hrNeedDeptSummaries, hrNeedStatusMeta, hnmToolbarHtml, hnmKpiHtml, hnmBubblesHtml, hnmFocusHtml, hnmPosRowHtml, hnmPersonChipHtml, hnmNormQ, hnmIsPosOpen, hnmSharedColHtml, hnmPosListHtml, renderHrNeedTable, renderHrNeedCard, hnmSelectDept, hnmBack, hnmSetDate, hnmShiftDay, hnmToday, hnmSetSearch, hnmSetOnlyShort, hnmSetSkillLinks, hnmTogglePos, hnmNeedRow, hnmSetNeed, hnmToggleMode, hnmOpenBoard, hnmOpenAssign, hnmAddPosition, hnmHotPerson, hnmDrawLinks, openPositionNeedModal, fillPosNeedPositionSelect, closePositionNeedModal, handlePositionNeedSubmit, deletePositionNeed, posNeedIdForPosition, ensurePositionNeedsFromPositions, hrSetPositionNeedQty, syncPositionNeedsFromEmployees, HR_EVAL_VIEW_KEY, workerEvaluationEfficiencyProvider, workerEvaluationView, HR_NEED_UI_KEY, HR_NEED_MIN_PER_SHIFT };
}
