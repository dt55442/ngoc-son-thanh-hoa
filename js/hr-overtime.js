import { isoWeekOf } from './lunar.js';
// ???????????????????????????????????????????????????????????
// js/hr-overtime.js ? ??NG K? T?NG CA (th? mini, ??ng b? ph?n c?ng, duy?t/s?a/x?a)
// ???????????????????????????????????????????????????????????
// T?ch t? js/hr.js (??t 1 ? l?t c?t 2). KH?NG import hr.js ?? tr?nh v?ng l?p:
// hr.js g?i initHrOvertime(ctx) m?t l?n ? cu?i module v? truy?n c?c ph? thu?c
// (state, saveHrData, renderHrView, escapeHTML, fmtHm, ...).
// H?nh vi / schema d? li?u / t?n export c?a hr.js gi? nguy?n.
// ???????????????????????????????????????????????????????????
export function initHrOvertime(ctx) {
  const {
    state, saveHrData, renderHrView, showToast, escapeHTML, fmtHm, fmtDateDMY, fmtHour,
    canArea, canEditAnything, canPayLock, requireEditPermission, trackDeleted,
    HR_DEPARTMENTS, hrDeptAliasOf, hrStripDiacritics, hrStripForMatch,
    hrEmpById, hrEmpName, hrEmpDept, hrPosById, hrPosName,
    hrAssignmentsOf, hrAssignmentScheduleOf, hrAssignmentStartMin, hrAssignmentInterval,
    hrReconcileAssignmentEnds, hrSyncAttPositionsFromAssignments, hrBumpIndex,
    hrSplitAssignmentHoursDate, hrSplitHoursHCDate, hrIsRestDay, hrHalfHourOptions,
    hrShiftCfg, hrShiftRange, hrScheduleIcons, ensureAttRecord,
    payRowOf, payMarkAddOt, paySyncOtApproved, paySyncOtRejected,
    renderHrAfterBoardChange, ensureOvertimeBackfill, convertSolar2Lunar
  } = ctx || {};
  // ═══ 2b) ĐĂNG KÝ TĂNG CA (mini card tương đồng "Xin Nghỉ Phép") ═══
  // Người đăng ký nhập GIỜ DỰ KIẾN (từ → đến). Giờ tăng ca THỰC TẾ KHÔNG
  // lưu cứng — tự tính từ Bảng bố trí vị trí theo ngày (hrAssignments):
  // khi giờ làm được cập nhật lại (sự cố, kéo dài ca) thì số giờ TC hiển
  // thị tự thay đổi theo (overtimeActualMin + hrSplitHoursHC).
  function toMinT(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; }

  // Giờ TC THỰC TẾ (phút) của 1 đăng ký: tổng phần NGOÀI ca chuẩn của các
  // lượt gán người đó trong ngày trên Bảng bố trí. Chưa có dữ liệu → 0.
  function overtimeActualMin(ot) {
    if (!ot || !ot.employeeId || !ot.date) return 0;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a.employeeId === ot.employeeId);
    const schedule = hrAssignmentScheduleOf(assignments);
    return assignments.reduce((sum, a) => sum + hrSplitAssignmentHoursDate(a, ot.date, schedule).tc, 0);
  }

  // Giờ tăng ca DỰ KIẾN hiệu lực:
  // - ngày thường: khoảng từ start đến end, kể qua nửa đêm
  // - ngày nghỉ/lễ: tính theo ca thực tế và loại cửa sổ nghỉ (TC+HC sau split).
  // plannedMin cũ chỉ được giữ để tương thích dữ liệu; không dùng làm nguồn hiển thị.
  function overtimeEffectivePlannedMin(ot) {
    if (!ot || !ot.date || !ot.start || !ot.end) return 0;
    const start = toMinT(ot.start);
    const end = toMinT(ot.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
    let overnightMin = end - start;
    if (overnightMin <= 0) overnightMin += 1440;
    if (!overnightMin) return 0;
    if (!hrIsRestDay(ot.date)) return overnightMin;

    const department = String(ot.department || overtimeDepartmentOf(ot) || '').trim();
    const assignments = hrAssignmentsOf(ot.date).filter(a =>
      a && (String(a.employeeId) === String(ot.employeeId) || !ot.employeeId));
    let assignment = assignments[0] || null;
    if (!assignment && department) {
      assignment = hrAssignmentsOf(ot.date).find(a =>
        a && String(a.department || '') === department);
    }
    const shiftIdx = Number(assignment && assignment.shiftIdx) || 0;
    const split = hrSplitHoursHCDate(department || '—', ot.date, ot.start, ot.end, shiftIdx);
    const hc = Number(split && split.hc) || 0;
    const tc = Number(split && split.tc) || 0;
    return Math.max(0, hc + tc);
  }

  function hrAssignmentWorktimeOf(employeeId, date) {
    if (!employeeId || !date) return { assignments: [], regularMin: 0, overtimeMin: 0 };
    const assignments = hrAssignmentsOf(date).filter(a => a && String(a.employeeId) === String(employeeId));
    const schedule = hrAssignmentScheduleOf(assignments);
    let regularMin = 0;
    let overtimeMin = 0;
    const rows = assignments.slice()
      .sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b))
      .map(a => {
        const split = hrSplitAssignmentHoursDate(a, date, schedule);
        regularMin += split.hc;
        overtimeMin += split.tc;
        return {
          position: hrPosName(a.positionId),
          start: a.start || '',
          end: schedule.endById.get(a.id) || '',
          shiftLabel: a.shiftLabel || '',
          regularMin: split.hc,
          overtimeMin: split.tc
        };
      });
    return { assignments: rows, regularMin, overtimeMin };
  }
  // Nhãn giờ DỰ KIẾN: "17:30 → 19:30 · 2h"
  function overtimePlannedText(ot) {
    const m = overtimeEffectivePlannedMin(ot);
    return `${fmtHour(ot.start)} → ${fmtHour(ot.end)} · ${fmtHm(m)}`;
  }

  function overtimeActor() {
    const user = state.currentUser || {};
    return {
      uid: String(user.uid || ''),
      email: String(user.email || user.username || ''),
      name: String(user.fullname || user.username || user.email || 'Không rõ'),
      role: String(user.role || '')
    };
  }
  function sameOvertimeActor(a, b) {
    if (!a || !b) return false;

    const uidA = String(a.uid || '').trim();
    const uidB = String(b.uid || '').trim();
    if (uidA && uidB) {
      if (uidA === uidB) return true;
    }

    const normalizeEmail = value => hrStripDiacritics(value).toLowerCase().replace(/\s+/g, '').trim();
    const emailsA = [a.email, a.username].map(normalizeEmail).filter(Boolean);
    const emailsB = [b.email, b.username].map(normalizeEmail).filter(Boolean);
    if (emailsA.some(emailA => emailsB.includes(emailA))) return true;

    if (uidA && uidB && uidA !== uidB) return false;
    if (emailsA.length && emailsB.length) return false;

    const normalizeName = value => hrStripForMatch(value);
    const namesA = [a.name, a.fullname].map(normalizeName).filter(name => name.length >= 2
      && !['khong ro', 'khong biet', 'unknown', 'n/a', 'na', '-'].includes(name));
    const namesB = [b.name, b.fullname].map(normalizeName).filter(name => name.length >= 2
      && !['khong ro', 'khong biet', 'unknown', 'n/a', 'na', '-'].includes(name));

    return namesA.some(nameA => namesB.includes(nameA));
  }
  function overtimeCanProcessOvertimeActor(owner, actor) {
    if (!actor) return false;
    const role = String(actor.role || '').trim().toLowerCase();
    if (role === 'admin') return true;
    if (!['manager', 'viewer', 'editor'].includes(role)) return false;
    if (!owner) return false;
    const overtimeIdentityOf = person => {
      const accountIdentity = ['uid', 'email', 'username'].some(key =>
        String(person[key] || '').trim().length > 0
      );
      if (accountIdentity) return true;
      return ['name', 'fullname'].some(key => {
        const name = hrStripForMatch(person[key]);
        return name.length >= 2
          && !['khong ro', 'khong biet', 'unknown', 'n/a', 'na', '-'].includes(name);
      });
    };
    const hasOwnerIdentity = overtimeIdentityOf(owner);
    const hasActorIdentity = overtimeIdentityOf(actor);
    if (!hasOwnerIdentity || !hasActorIdentity) return false;
    return !sameOvertimeActor(owner, actor);
  }
  function overtimeSnapshot(ot) {
    if (!ot) return null;
    return {
      employeeId: ot.employeeId || '',
      date: ot.date || '',
      start: ot.start || '',
      end: ot.end || '',
      overtimePositionId: ot.overtimePositionId || '',
      overtimePositionName: ot.overtimePositionName || '',
      plannedMin: Number(ot.plannedMin) || 0,
      reason: ot.reason || '',
      status: overtimeNormalizedStatus(ot)
    };
  }
  function overtimePositionLabel(o) {
    if (!o) return 'Giữ phân công hiện tại';
    const savedName = String(o.overtimePositionName || '').trim();
    if (savedName) return savedName;
    const positionId = String(o.overtimePositionId || '').trim();
    if (positionId) {
      const position = hrPosById(positionId);
      if (position?.name) return String(position.name);
    }
    return 'Giữ phân công hiện tại';
  }
  function appendOvertimeAudit(ot, action, before, after, reason) {
    if (!Array.isArray(ot.auditTrail)) ot.auditTrail = [];
    const actor = overtimeActor();
    ot.auditTrail.push({
      id: 'ot-audit-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      at: new Date().toISOString(),
      action,
      actor,
      reason: String(reason || ''),
      before: before ? JSON.parse(JSON.stringify(before)) : null,
      after: after ? JSON.parse(JSON.stringify(after)) : null
    });
  }
  function overtimeNormalizedStatus(ot) {
    const raw = String(ot && ot.status != null ? ot.status : '').trim().toLowerCase();
    if (raw === 'pending' || raw === 'approved' || raw === 'rejected') return raw;
    if (raw === 'cancelled' || raw === 'canceled') return 'cancelled';
    return 'unknown';
  }
  function overtimeIsEditableStatus(ot) {
    const status = overtimeNormalizedStatus(ot);
    return status === 'pending' || status === 'approved' || status === 'rejected';
  }
  function overtimeCanRequestAmendment(ot) {
    if (!overtimeIsEditableStatus(ot)) return false;
    const actor = overtimeActor();
    const creator = ot && ot.createdBy ? ot.createdBy : {};
    if (canArea('ap.ot', 'approve')) return true;
    if (!state.currentUser) return false;
    if (!creator.email && !creator.uid) return canEditAnything() || canPayLock();
    return (!!creator.email && creator.email.toLowerCase() === actor.email.toLowerCase())
      || (!!creator.uid && creator.uid === actor.uid);
  }
  function overtimeAuditActionLabel(action) {
    return ({
      submitted: 'Đã gửi đơn',
      approved: 'Đã duyệt',
      rejected: 'Đã từ chối',
      amendment_direct: 'Sửa trực tiếp',
      edited: 'Đã sửa',
      amendment_requested: 'Đã yêu cầu điều chỉnh',
      amendment_approved: 'Đã duyệt điều chỉnh',
      amendment_rejected: 'Đã từ chối điều chỉnh',
      cancelled: 'Đã hủy đơn'
    })[action] || 'Đã thay đổi';
  }
  function overtimeAuditHtml(ot) {
    const events = Array.isArray(ot.auditTrail) ? ot.auditTrail : [];
    if (!events.length) return '<span class="hr-overtime-audit-badge" title="Đơn cũ chưa có nhật ký chi tiết">Nhật ký 0</span>';
    return '<details class="hr-overtime-audit"><summary class="hr-overtime-audit-badge">Nhật ký ' + events.length + '</summary><ol>'
      + events.map(ev => {
        const actor = ev.actor || {};
        const beforeAfter = (ev.before || ev.after)
          ? '<details><summary>Xem nội dung trước/sau</summary><pre>' + escapeHTML(JSON.stringify({ before: ev.before, after: ev.after }, null, 2)) + '</pre></details>'
          : '';
        return '<li><strong>' + escapeHTML(overtimeAuditActionLabel(ev.action)) + '</strong>'
          + ' · ' + escapeHTML(actor.name || actor.email || 'Không rõ')
          + (actor.email ? ' (' + escapeHTML(actor.email) + ')' : '')
          + ' · ' + escapeHTML(ev.at ? new Date(ev.at).toLocaleString('vi-VN') : '')
          + (ev.reason ? '<br>Lý do: ' + escapeHTML(ev.reason) : '')
          + beforeAfter + '</li>';
      }).join('')
      + '</ol></details>';
  }

  // ═══ HELPERS: OVERTIME ASSIGNMENT SYNC ═══
  // So sánh dòng phân công mới nhất trước (updatedAt/createdAt, fallback id)
  function hrAssignmentRecencyCompare(a, b) {
    const sa = String((a && (a.updatedAt || a.createdAt)) || '');
    const sb = String((b && (b.updatedAt || b.createdAt)) || '');
    if (sa !== sb) return sb.localeCompare(sa);
    return String((b && b.id) || '').localeCompare(String((a && a.id) || ''));
  }

  // Dọn dòng phân công tăng ca trùng (cùng employeeId + date + overtimeId + positionId
  // khác rỗng). Giữ dòng mới nhất (hoặc keepId nếu truyền vào), tombstone + xóa dòng thừa.
  // Idempotent. Sau khi xóa thì cân lại giờ kết thúc và đồng bộ vị trí điểm danh.
  function hrDedupeOvertimeAssignments(keepId) {
    const list = Array.isArray(state.hrAssignments) ? state.hrAssignments : [];
    if (!list.length) return 0;
    const keepKey = String(keepId || '').trim();
    const groups = new Map();
    list.forEach(a => {
      if (!a || !a.id) return;
      const otId = String(a.overtimeId || '').trim();
      if (!otId) return;
      const key = String(a.employeeId || '') + '\u0000' + String(a.date || '')
        + '\u0000' + otId + '\u0000' + String(a.positionId || '').trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(a);
    });
    const removeIds = [];
    const affected = new Map();
    groups.forEach(items => {
      if (items.length < 2) return;
      const sorted = items.slice().sort((x, y) => {
        if (keepKey) {
          const kx = String(x.id || '') === keepKey;
          const ky = String(y.id || '') === keepKey;
          if (kx !== ky) return kx ? -1 : 1;
        }
        return hrAssignmentRecencyCompare(x, y);
      });
      for (let i = 1; i < sorted.length; i++) {
        if (!sorted[i].id) continue;
        removeIds.push(sorted[i].id);
        const akey = String(sorted[i].employeeId || '') + '\u0000' + String(sorted[i].date || '');
        if (!affected.has(akey)) {
          affected.set(akey, { employeeId: sorted[i].employeeId, date: sorted[i].date });
        }
      }
    });
    if (!removeIds.length) return 0;
    trackDeleted('hrAssignments', removeIds);
    const removeSet = new Set(removeIds);
    state.hrAssignments = list.filter(a => !(a && removeSet.has(a.id)));
    affected.forEach(({ employeeId, date }) => {
      if (!employeeId || !date) return;
      try { hrReconcileAssignmentEnds(state.hrAssignments, employeeId, date); } catch (e) {}
      try { hrSyncAttPositionsFromAssignments(employeeId, date); } catch (e) {}
    });
    try { hrBumpIndex(); } catch (e) {}
    return removeIds.length;
  }

  // Trả số phút nếu chuỗi đúng định dạng HH:MM (0<=giờ<24, 0<=phút<60); sai/thiếu → null.
  function overtimeValidClock(value) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(mi) || h < 0 || h >= 24 || mi < 0 || mi >= 60) return null;
    return h * 60 + mi;
  }

  // Không làm giảm giờ kết thúc đang lớn hơn giờ TC đề xuất (so theo khoảng cách giờ).
  // Giờ sai định dạng → trả null để không gán giờ rác vào phân công.
  function overtimeSyncTargetEnd(a, ot, proposedEnd) {
    const proposed = String(proposedEnd || (ot && ot.end) || '').trim();
    const proposedMin = overtimeValidClock(proposed);
    if (proposedMin === null) return null;
    const startRaw = String((ot && ot.start) || '').trim();
    let otStart = 0;
    if (startRaw) {
      const startMin = overtimeValidClock(startRaw);
      if (startMin === null) return null;
      otStart = startMin;
    }
    const current = String((a && a.end) || '').trim();
    if (!current) return proposed;
    let otEnd = proposedMin;
    if (otEnd <= otStart) otEnd += 1440;
    let curEnd = null;
    try { curEnd = hrAssignmentInterval(a, current).endMin; } catch (e) { curEnd = null; }
    if (curEnd !== null && Number.isFinite(curEnd) && curEnd >= otEnd) return current;
    return proposed;
  }

  // Tạo đề xuất gán giờ kết thúc từ đơn tăng ca (KHÔNG ghi ngay — chỉ trả về proposal)
  // Đề xuất TẠO MỚI phân công tại "Vị trí tăng ca" khi nhân viên chưa được bố
  // trí vị trí đó trong ngày (vị trí phải còn trong danh mục hrPositions).
  // Giờ bắt đầu = giờ bắt đầu TC, nhưng không sớm hơn giờ kết thúc của lượt bố
  // trí cuối cùng trong ngày (tránh cắt mất giờ ca chuẩn của nhân viên).
  function overtimeAssignmentCreateProposal(ot) {
    if (!ot || !ot.employeeId || !ot.date) return null;
    const positionId = String(ot.overtimePositionId || '').trim();
    const positionName = String(ot.overtimePositionName || '').trim();
    let position = positionId ? hrPosById(positionId) : null;
    if (!position && positionName) {
      const key = hrStripDiacritics(positionName).toLowerCase().replace(/\s+/g, ' ').trim();
      position = (state.hrPositions || []).find(p => p && p.id
        && hrStripDiacritics(p.name || '').toLowerCase().replace(/\s+/g, ' ').trim() === key) || null;
    }
    if (!position || !position.id) return null;
    const startClock = String(ot.start || '').trim();
    const endClock = String(ot.end || '').trim();
    if (overtimeValidClock(startClock) === null || overtimeValidClock(endClock) === null) return null;
    const otStartMin = toMinT(startClock);
    let otEndMin = toMinT(endClock);
    if (otEndMin <= otStartMin) otEndMin += 1440;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a && a.employeeId === ot.employeeId);
    const schedule = hrAssignmentScheduleOf(assignments);
    let startMin = otStartMin;
    let shiftIdx = 0;
    let lastStart = -1;
    assignments.forEach(a => {
      const aStart = hrAssignmentStartMin(a);
      if (aStart >= lastStart) { lastStart = aStart; shiftIdx = Number(a.shiftIdx) || 0; }
      const aEnd = schedule.endById.get(a.id) || '';
      if (!aEnd) return;
      const interval = hrAssignmentInterval(a, aEnd);
      if (interval.endMin > startMin) startMin = interval.endMin;
    });
    if (startMin >= otEndMin) return null;
    const department = hrDeptAliasOf(position.department || '')
      || hrDeptAliasOf(hrEmpDept(ot.employeeId) || '');
    return {
      type: 'create',
      employeeId: ot.employeeId,
      date: ot.date,
      positionId: position.id,
      positionName: position.name || '',
      department,
      shiftIdx,
      start: overtimeClockFromAbsMin(startMin),
      end: overtimeClockFromAbsMin(otEndMin),
      proposedEnd: ot.end,
      overtimeId: ot.id
    };
  }

  function overtimeAssignmentProposal(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.end) return null;
    if (overtimeValidClock(ot.end) === null) return null;
    if (String(ot.start || '').trim() && overtimeValidClock(ot.start) === null) return null;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a && a.employeeId === ot.employeeId);
    const positionId = String(ot.overtimePositionId || '').trim();
    const positionName = String(ot.overtimePositionName || '').trim();
    const hasPositionChoice = !!(positionId || positionName);
    const otOwnerId = String(ot.id || '').trim();
    const noneProposal = () => ({ type: 'none', employeeId: ot.employeeId, date: ot.date, proposedEnd: ot.end, overtimeId: ot.id });
    const proposalOf = (type, a, schedule) => ({
      type,
      employeeId: ot.employeeId,
      date: ot.date,
      assignmentId: a.id,
      positionId: a.positionId || '',
      currentEnd: schedule.endById.get(a.id) || '',
      currentEndSource: a.endSource || 'manual',
      proposedEnd: ot.end,
      overtimeId: ot.id
    });
    // Một assignment chỉ có một owner: owner khác luôn conflict,
    // không cho equalsOtEnd/equalsOtStart/manualEnd làm đổi ownership.
    const ownerConflict = a => {
      const owner = String(a.overtimeId || '').trim();
      return !!owner && owner !== otOwnerId;
    };
    if (!assignments.length) {
      if (hasPositionChoice) {
        const createProposal = overtimeAssignmentCreateProposal(ot);
        if (createProposal) return createProposal;
      }
      return noneProposal();
    }
    const schedule = hrAssignmentScheduleOf(assignments);
    // Đã có dòng phân công mang đúng overtimeId này (dù vị trí khác) → cập nhật dòng đó,
    // ưu tiên dòng mới nhất, không tạo thêm dòng mới.
    if (otOwnerId) {
      const owned = assignments
        .filter(a => String(a.overtimeId || '').trim() === otOwnerId)
        .sort(hrAssignmentRecencyCompare);
      if (owned.length) return proposalOf('update', owned[0], schedule);
    }
    const lastByStart = () => {
      const sorted = assignments.slice().sort((a, b) =>
        hrAssignmentStartMin(a) - hrAssignmentStartMin(b) || String(a.id || '').localeCompare(String(b.id || '')));
      return sorted[sorted.length - 1];
    };
    let candidates = assignments;
    if (positionId) {
      candidates = assignments.filter(a => String(a.positionId || '').trim() === positionId);
    } else if (positionName) {
      const normalizedName = hrStripDiacritics(positionName).toLowerCase().replace(/\s+/g, ' ').trim();
      candidates = assignments.filter(a => {
        const assignmentName = String(a.positionName || hrPosName(a.positionId) || '').trim();
        return hrStripDiacritics(assignmentName).toLowerCase().replace(/\s+/g, ' ').trim() === normalizedName;
      });
    }
    if (!candidates.length) {
      if (hasPositionChoice) {
        const createProposal = overtimeAssignmentCreateProposal(ot);
        if (createProposal) return createProposal;
      }
      // Không khớp vị trí / không tạo được dòng mới nhưng đã có phân công trong ngày:
      // chỉ fallback cập nhật dòng cuối khi đơn KHÔNG chọn vị trí, hoặc dòng cuối thực
      // sự được kéo dài giờ kết thúc và không thuộc owner khác; nếu không thì trả none.
      const last = lastByStart();
      if (!last) return noneProposal();
      if (ownerConflict(last)) return proposalOf('conflict', last, schedule);
      if (hasPositionChoice) {
        const currentEnd = String(schedule.endById.get(last.id) || '').trim();
        const targetEnd = overtimeSyncTargetEnd(last, ot, ot.end);
        if (targetEnd === null || targetEnd === currentEnd) return noneProposal();
      }
      return proposalOf('update', last, schedule);
    }
    const sorted = candidates.slice().sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b));
    const last = sorted[sorted.length - 1];
    // Chưa có owner hoặc cùng owner: cho phép update kể cả endSource machine/khác.
    if (ownerConflict(last)) return proposalOf('conflict', last, schedule);
    return proposalOf('update', last, schedule);
  }

  // Khôi phục các trường do overtimeId sở hữu (hủy/điều chỉnh trước khi áp dụng proposal mới)
  function overtimeRestoreAssignment(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.id) return 0;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a && a.employeeId === ot.employeeId && a.overtimeId === ot.id);
    let restored = 0;
    const now = new Date().toISOString();
    // Dòng phân công do chính đơn TC tạo mới (không phải dòng bố trí có sẵn)
    // → gỡ hẳn khi hủy/điều chỉnh đơn, kèm tombstone để đồng bộ mây không hồi sinh.
    const createdIds = assignments.filter(a => a.overtimeCreated === true).map(a => a.id).filter(Boolean);
    if (createdIds.length) {
      trackDeleted('hrAssignments', createdIds);
      state.hrAssignments = (state.hrAssignments || []).filter(a => !(a && createdIds.includes(a.id)));
      restored += createdIds.length;
    }
    assignments.forEach(a => {
      if (a.overtimeCreated === true) return;
      let changed = false;
      const hasOvertimeEndOriginal = a.overtimeEndOriginal !== undefined
        && a.overtimeEndOriginal !== null;
      const hasOvertimeEndSourceOriginal = a.overtimeEndSourceOriginal !== undefined
        && a.overtimeEndSourceOriginal !== null
        && String(a.overtimeEndSourceOriginal).trim();

      // Metadata đầy đủ thì khôi phục exact.
      if (hasOvertimeEndOriginal) {
        if (a.end !== a.overtimeEndOriginal) {
          a.end = a.overtimeEndOriginal;
          changed = true;
        }
      }

      if (hasOvertimeEndOriginal && hasOvertimeEndSourceOriginal) {
        const originalSource = String(a.overtimeEndSourceOriginal).trim().toLowerCase();
        const restoredSource = originalSource === 'manual' || originalSource === 'machine'
          ? originalSource
          : 'manual';
        if (a.endSource !== restoredSource) {
          a.endSource = restoredSource;
          changed = true;
        }
      } else if (!hasOvertimeEndSourceOriginal) {
        // Legacy thiếu metadata nguồn: không giữ endSource='overtime'.
        if (String(a.endSource || '').trim().toLowerCase() !== 'manual') {
          a.endSource = 'manual';
          changed = true;
        }
      } else if (!hasOvertimeEndOriginal) {
        // Có nguồn gốc nhưng thiếu giờ gốc: giữ end hiện tại, không đoán giờ.
        if (String(a.endSource || '').trim().toLowerCase() !== 'manual') {
          a.endSource = 'manual';
          changed = true;
        }
      }

      // Guard migration: không để assignment mất owner còn lại endSource='overtime'.
      if (String(a.endSource || '').trim().toLowerCase() === 'overtime') {
        a.endSource = 'manual';
        changed = true;
      }

      // Ngừng quyền sở hữu overtimeId sau khi hủy/điều chỉnh.
      // Xóa metadata gốc để lần áp dụng mới lưu đúng giá trị trước khi ghi đè.
      if (a.overtimeId === ot.id) {
        delete a.overtimeId;
        changed = true;
      }
      if (a.overtimeEndOriginal !== undefined) delete a.overtimeEndOriginal;
      if (a.overtimeEndSourceOriginal !== undefined) delete a.overtimeEndSourceOriginal;
      if (changed) {
        a.updatedAt = now;
        restored++;
      }
    });
    return restored;
  }

  // Hard-delete chỉ gỡ quyền sở hữu của đúng đơn tăng ca.
  // Legacy/đơn không còn overtimeId không được hồi giờ theo record khác.
  function overtimeResetAssignmentsToShiftEnd(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.id) return 0;
    const employeeId = String(ot.employeeId || '').trim();
    const date = String(ot.date || '').trim();
    const overtimeId = String(ot.id || '').trim();
    if (!employeeId || !date || !overtimeId) return 0;
    const assignments = hrAssignmentsOf(date).filter(a =>
      a && String(a.employeeId || '') === employeeId
      && String(a.overtimeId || '') === overtimeId);
    let reset = 0;
    const now = new Date().toISOString();
    const createdIds = assignments.filter(a => a.overtimeCreated === true).map(a => a.id).filter(Boolean);
    if (createdIds.length) {
      trackDeleted('hrAssignments', createdIds);
      state.hrAssignments = (state.hrAssignments || []).filter(a => !(a && createdIds.includes(a.id)));
      reset += createdIds.length;
    }
    assignments.forEach(a => {
      if (a.overtimeCreated === true) return;
      let changed = false;
      const hasOriginalEnd = a.overtimeEndOriginal !== undefined && a.overtimeEndOriginal !== null;
      if (hasOriginalEnd) {
        // Khôi phục đúng giờ kết thúc gốc trước khi đơn TC ghi đè.
        const originalEnd = String(a.overtimeEndOriginal);
        if (a.end !== originalEnd) {
          a.end = originalEnd;
          changed = true;
        }
        const originalSourceRaw = String(a.overtimeEndSourceOriginal || '').trim().toLowerCase();
        const originalSource = originalSourceRaw === 'manual' || originalSourceRaw === 'machine'
          ? originalSourceRaw : 'manual';
        if (a.endSource !== originalSource) {
          a.endSource = originalSource;
          changed = true;
        }
      } else {
        // Thiếu metadata gốc → fallback về giờ kết thúc ca.
        const department = String(a.department || hrEmpDept(employeeId) || '').trim();
        const shiftIdx = Number(a.shiftIdx) || 0;
        let range = null;
        try {
          range = hrShiftRange(hrShiftCfg(department, date), shiftIdx);
        } catch (_) {
          range = null;
        }
        if (range && String(range.end || '').trim()) {
          const shiftEnd = String(range.end).trim();
          if (a.end !== shiftEnd) {
            a.end = shiftEnd;
            changed = true;
          }
        }
        if (String(a.endSource || '').trim().toLowerCase() !== 'manual') {
          a.endSource = 'manual';
          changed = true;
        }
      }
      if (a.overtimeId !== undefined) { delete a.overtimeId; changed = true; }
      if (a.overtimeEndOriginal !== undefined) { delete a.overtimeEndOriginal; changed = true; }
      if (a.overtimeEndSourceOriginal !== undefined) { delete a.overtimeEndSourceOriginal; changed = true; }
      if (a._hrEndBase !== undefined) { delete a._hrEndBase; changed = true; }
      if (changed) {
        a.updatedAt = now;
        reset++;
      }
    });
    return reset;
  }

  // Áp dụng proposal: cập nhật assignment cuối cùng khi proposal cho phép.
  // Lưu endSource='overtime', overtimeId, overtimeEndOriginal/endSourceOriginal.
  // proposal.type === 'create' → tạo dòng phân công mới tại vị trí tăng ca.
  function applyOvertimeAssignmentSync(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.end || !ot.id) return { ok: false, reason: 'invalid_ot' };
    const proposal = overtimeAssignmentProposal(ot);
    if (!proposal) return { ok: false, reason: 'no_proposal' };
    if (proposal.type === 'conflict') return { ok: false, reason: 'conflict', proposal };
    if (proposal.type === 'none') {
      // Không có assignment nào — không tự tạo mới, trả về để UI quyết định
      return { ok: false, reason: 'no_assignment', proposal };
    }
    const now = new Date().toISOString();
    if (proposal.type === 'create') {
      const otId = String(ot.id || '').trim();
      // Đã có dòng cùng employeeId + date + overtimeId → cập nhật thay vì tạo mới,
      // dọn các dòng trùng cũ (giữ dòng mới nhất, tombstone dòng thừa).
      const existing = (state.hrAssignments || []).filter(a => a && a.id
        && a.employeeId === proposal.employeeId && a.date === proposal.date
        && String(a.overtimeId || '').trim() === otId);
      if (existing.length) {
        const sorted = existing.slice().sort(hrAssignmentRecencyCompare);
        const keep = sorted[0];
        const extraIds = sorted.slice(1).map(a => a.id).filter(Boolean);
        if (extraIds.length) {
          trackDeleted('hrAssignments', extraIds);
          const extraSet = new Set(extraIds);
          state.hrAssignments = (state.hrAssignments || []).filter(a => !(a && extraSet.has(a.id)));
        }
        const targetEnd = overtimeSyncTargetEnd(keep, ot, proposal.end);
        if (targetEnd === null) return { ok: false, reason: 'invalid_time' };
        if (keep.overtimeEndOriginal === undefined) keep.overtimeEndOriginal = keep.end || '';
        if (keep.overtimeEndSourceOriginal === undefined) keep.overtimeEndSourceOriginal = keep.endSource || 'manual';
        keep.end = targetEnd;
        keep.endSource = 'overtime';
        keep.overtimeId = ot.id;
        // Dòng đã mang cùng overtimeId → cập nhật luôn vị trí/giờ bắt đầu theo proposal create.
        if (overtimeValidClock(proposal.start) !== null) keep.start = proposal.start;
        if (proposal.positionId) keep.positionId = proposal.positionId;
        keep.updatedAt = now;
        try { hrBumpIndex(); } catch (e) {}
        hrReconcileAssignmentEnds(state.hrAssignments, proposal.employeeId, proposal.date);
        const rec = ensureAttRecord(proposal.employeeId, proposal.date);
        if (rec.status !== 'leave') rec.status = 'work';
        rec.updatedAt = now;
        hrSyncAttPositionsFromAssignments(proposal.employeeId, proposal.date);
        return { ok: true, assignmentId: keep.id, deduped: extraIds.length };
      }
      const cfg = hrShiftCfg(proposal.department, proposal.date);
      const shiftIdx = Number(proposal.shiftIdx) || 0;
      const created = {
        id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: proposal.date,
        department: proposal.department,
        positionId: proposal.positionId,
        shiftIdx,
        employeeId: proposal.employeeId,
        start: proposal.start,
        end: proposal.end,
        shiftLabel: cfg.type === 'lamca' ? (cfg.shifts[shiftIdx]?.name || '') : 'Hành chính',
        endSource: 'overtime',
        overtimeId: ot.id,
        overtimeCreated: true,
        createdAt: now,
        updatedAt: now
      };
      state.hrAssignments = [...(state.hrAssignments || []), created];
      hrReconcileAssignmentEnds(state.hrAssignments, proposal.employeeId, proposal.date);
      const rec = ensureAttRecord(proposal.employeeId, proposal.date);
      if (rec.status !== 'leave') rec.status = 'work';
      rec.updatedAt = now;
      hrSyncAttPositionsFromAssignments(proposal.employeeId, proposal.date);
      return { ok: true, assignmentId: created.id, created: true };
    }
    // type === 'update'
    const a = (state.hrAssignments || []).find(x => x.id === proposal.assignmentId);
    if (!a) return { ok: false, reason: 'assignment_not_found' };
    const targetEnd = overtimeSyncTargetEnd(a, ot, proposal.proposedEnd);
    if (targetEnd === null) return { ok: false, reason: 'invalid_time' };
    const otId = String(ot.id || '').trim();
    const wasOwned = !!otId && String(a.overtimeId || '').trim() === otId;
    const endChanged = targetEnd !== String(a.end || '').trim();
    if (!endChanged && !wasOwned) {
      // Giờ kết thúc không đổi và dòng chưa thuộc đơn này → không chiếm owner.
      return { ok: true, assignmentId: a.id, unchanged: true };
    }
    // Lưu giá trị gốc trước khi ghi đè (chỉ lần đầu overtimeId này chạm vào assignment này)
    if (a.overtimeEndOriginal === undefined) a.overtimeEndOriginal = a.end || '';
    if (a.overtimeEndSourceOriginal === undefined) a.overtimeEndSourceOriginal = a.endSource || 'manual';
    a.end = targetEnd;
    a.endSource = 'overtime';
    a.overtimeId = ot.id;
    a.updatedAt = now;
    try { hrBumpIndex(); } catch (e) {}
    hrDedupeOvertimeAssignments(a.id);
    if (!(state.hrAssignments || []).some(x => x && x.id === a.id)) {
      return { ok: false, reason: 'assignment_not_found' };
    }
    try { hrReconcileAssignmentEnds(state.hrAssignments, a.employeeId, a.date); } catch (e) {}
    try { hrSyncAttPositionsFromAssignments(a.employeeId, a.date); } catch (e) {}
    return { ok: true, assignmentId: a.id };
  }

  // Nhãn tiếng Việt cho nguồn giờ kết thúc (không in mã nguồn nội bộ ra UI).
  function overtimeEndSourceLabel(source) {
    const s = String(source || '').trim().toLowerCase();
    if (s === 'overtime') return 'theo đơn tăng ca';
    if (s === 'manual') return 'chỉnh tay';
    if (s === 'machine') return 'máy chấm công';
    return 'khác';
  }

  // Modal đồng bộ giờ kết thúc tăng ca
  function openOvertimeSyncModal(ot, proposal) {
    const assignment = proposal && proposal.assignmentId
      ? (state.hrAssignments || []).find(x => x && x.id === proposal.assignmentId)
      : null;
    const positionId = String((proposal && proposal.positionId) || (assignment && assignment.positionId) || '').trim();
    const positionLabel = positionId ? hrPosName(positionId) : '';
    const positionPhrase = positionLabel ? ' tại vị trí "' + positionLabel + '"' : '';
    const syncInfo = {
      ot,
      proposal,
      title: proposal.type === 'conflict' ? 'Xung đột giờ kết thúc'
        : (proposal.type === 'none' ? 'Chưa có phân công'
          : (proposal.type === 'create' ? 'Xếp vị trí tăng ca' : 'Xác nhận áp dụng giờ kết thúc')),
      message: proposal.type === 'conflict'
        ? 'Nhân viên ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' đã có phân công' + positionPhrase
          + ' kết thúc lúc ' + fmtHour(proposal.currentEnd) + ' (' + overtimeEndSourceLabel(proposal.currentEndSource) + '). Đơn TC ' + ot.id
          + ' muốn đặt ' + fmtHour(proposal.proposedEnd) + '. Sửa đơn TC hoặc sửa phân công trên Bảng bố trí rồi duyệt lại.'
        : proposal.type === 'none'
          ? 'Nhân viên ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' chưa có phân công nào. Đơn TC ' + ot.id + ' muốn đặt giờ kết thúc ' + fmtHour(proposal.proposedEnd) + '.'
          : proposal.type === 'create'
            ? 'Xếp ' + hrEmpName(ot.employeeId) + ' vào vị trí "' + (proposal.positionName || hrPosName(proposal.positionId)) + '" ngày ' + fmtDateDMY(ot.date) + ' từ ' + fmtHour(proposal.start) + ' đến ' + fmtHour(proposal.end) + ' (theo đơn TC ' + ot.id + ').'
            : 'Áp dụng giờ kết thúc ' + fmtHour(proposal.proposedEnd) + ' cho phân công' + positionPhrase + ' của ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' (hiện tại: ' + (proposal.currentEnd || 'chưa có') + ').'
    };

    const title = document.getElementById('ot-sync-title');
    const id = document.getElementById('ot-sync-id');
    const summary = document.getElementById('ot-sync-summary');
    const body = document.getElementById('ot-sync-body');
    if (title) {
      // Giữ icon trong tiêu đề; chỉ thay phần chữ.
      title.innerHTML = '<i data-lucide="clock-3"></i> ' + escapeHTML(syncInfo.title);
      try {
        if (typeof lucide !== 'undefined' && lucide && typeof lucide.createIcons === 'function') lucide.createIcons();
      } catch (e) {}
    }
    if (id) id.value = ot.id;
    if (summary) summary.textContent = ot.id + ' · ' + hrEmpName(ot.employeeId) + ' · ' + fmtDateDMY(ot.date);
    if (body) body.textContent = syncInfo.message;
    const applyButton = document.getElementById('ot-sync-apply');
    if (applyButton) {
      const isBlocked = proposal.type === 'conflict' || proposal.type === 'none';
      applyButton.disabled = isBlocked;
      applyButton.setAttribute('aria-disabled', isBlocked ? 'true' : 'false');
    }
    window.__pendingOtSync = { ot, proposal, syncInfo };

    // Lưu phần tử đang focus để trả lại khi đóng modal.
    try {
      const active = document.activeElement;
      window.__otSyncReturnFocus = active && active !== document.body ? active : null;
    } catch (e) { window.__otSyncReturnFocus = null; }

    const modal = document.getElementById('modal-overtime-sync');
    if (modal) {
      modal.setAttribute('aria-describedby', 'ot-sync-body');
      modal.classList.add('show');
    }
    try {
      const closeButton = document.getElementById('btn-close-overtime-sync');
      const focusTarget = (applyButton && !applyButton.disabled) ? applyButton : closeButton;
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    } catch (e) {}
    return syncInfo;
  }

  function closeOvertimeSyncModal() {
    const modal = document.getElementById('modal-overtime-sync');
    if (modal) modal.classList.remove('show');
    window.__pendingOtSync = null;
    const returnFocus = window.__otSyncReturnFocus;
    window.__otSyncReturnFocus = null;
    try {
      if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
    } catch (e) {}
  }

  function applyOvertimeSyncFromModal() {
    const pending = window.__pendingOtSync;
    if (!pending || !pending.ot) {
      closeOvertimeSyncModal();
      showToast('Không có dữ liệu đồng bộ tăng ca đang chờ.', 'error');
      return { ok: false, reason: 'missing_pending' };
    }

    const proposal = pending.proposal;
    if (proposal && (proposal.type === 'conflict' || proposal.type === 'none')) {
      closeOvertimeSyncModal();
      if (proposal.type === 'none') {
        showToast('Không có phân công phù hợp; chưa tạo dòng phân công mới.', 'info');
        return { ok: false, reason: 'no_assignment' };
      }
      showToast('Không thể đồng bộ: phân công đã có giờ kết thúc thuộc đơn hoặc nguồn khác.', 'error');
      return { ok: false, reason: 'conflict' };
    }
    const applyButton = document.getElementById('ot-sync-apply');
    if (applyButton && applyButton.disabled) {
      showToast('Không thể đồng bộ giờ kết thúc cho phân công hiện tại.', 'error');
      return { ok: false, reason: proposal && proposal.type ? proposal.type : 'blocked' };
    }

    const result = applyOvertimeAssignmentSync(pending.ot);
    if (result.ok) {
      saveHrData(['hrAssignments', 'hrAttendance']);
      closeOvertimeSyncModal();
      if (typeof renderHrAfterBoardChange === 'function') renderHrAfterBoardChange();
      else renderHrView();
      showToast(result.created
        ? 'Đã xếp vị trí tăng ca vào Bảng bố trí vị trí.'
        : 'Đã đồng bộ giờ kết thúc tăng ca cho phân công.', 'success');
      return result;
    }

    closeOvertimeSyncModal();
    if (typeof renderHrAfterBoardChange === 'function') renderHrAfterBoardChange();
    else renderHrView();
    if (result.reason === 'no_assignment') {
      showToast('Không có phân công phù hợp; chưa tạo dòng phân công mới.', 'info');
    } else if (result.reason === 'conflict') {
      showToast('Không thể đồng bộ: phân công cuối đã có giờ kết thúc thuộc đơn hoặc nguồn khác.', 'error');
    } else {
      showToast('Đồng bộ tăng ca bị chặn; chưa thay đổi phân công.', 'error');
    }
    return result;
  }

  const hrOvertimeExpandedDepartments = new Set();

  function overtimeDepartmentOf(o) {
    return String(hrEmpDept(o?.employeeId) || '—').trim() || '—';
  }
  function overtimeTopReasons(list, limit) {
    const counts = new Map();
    (list || []).forEach(o => {
      const reason = String(o?.reason || '').trim();
      if (!reason) return;
      counts.set(reason, (counts.get(reason) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
      .slice(0, Math.max(0, Number(limit) || 0));
  }
  function overtimeReasonHtml(list) {
    const top = overtimeTopReasons(list, 3);
    return top.length
      ? top.map(([reason, count]) => `<span class="hr-overtime-reason-chip">${escapeHTML(reason)} <b>${count}</b></span>`).join('')
      : '<span class="hr-overtime-empty-reason">Chưa có lý do</span>';
  }
  function overtimeEncodedValue(value) {
    return encodeURIComponent(String(value || ''));
  }
  function overtimeDecodedValue(value) {
    try { return decodeURIComponent(String(value || '')); }
    catch (_) { return String(value || ''); }
  }
  function overtimeCardStatusCounts(list) {
    const counts = { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
    (list || []).forEach(o => {
      const st = overtimeNormalizedStatus(o);
      if (Object.prototype.hasOwnProperty.call(counts, st)) counts[st]++;
    });
    return counts;
  }
  function overtimeCompactDetailRow(o, approver) {
    const st = overtimeNormalizedStatus(o);
    const editable = overtimeIsEditableStatus(o);
    const isAdmin = !!(state.currentUser && String(state.currentUser.role || '').trim().toLowerCase() === 'admin');
    const stCls = st === 'approved' ? 'ok' : (st === 'rejected' || st === 'cancelled' ? 'off' : 'warn');
    const stLabel = ({ pending: 'Chờ duyệt', approved: 'Đồng ý', rejected: 'Không đồng ý', cancelled: 'Đã hủy' })[st] || 'Không rõ';
    const actMin = overtimeActualMin(o);
    const actions = [];
    if (st === 'pending' && approver) {
      actions.push(`<button type="button" class="btn btn-success btn-sm" onclick="app.hrApproveOvertime('${escapeHTML(o.id)}')">Đồng Ý</button>`);
      actions.push(`<button type="button" class="btn btn-outline btn-sm" onclick="app.hrRejectOvertime('${escapeHTML(o.id)}')" style="color:var(--danger);">Không Đồng Ý</button>`);
    }
    if (editable && overtimeCanRequestAmendment(o)) {
      actions.push(`<button type="button" class="btn btn-outline btn-sm" onclick="app.hrRequestOvertimeAmendment('${escapeHTML(o.id)}')">${approver ? 'Sửa đơn' : 'Yêu cầu sửa'}</button>`);
    }
    if (approver && editable) {
      actions.push(`<button type="button" class="btn btn-outline btn-sm danger" onclick="app.hrCancelOvertime('${escapeHTML(o.id)}')">Xóa / hủy đơn</button>`);
    }
    if (isAdmin && (st === 'rejected' || st === 'cancelled')) {
      actions.push(`<button type="button" class="btn btn-outline btn-sm danger" onclick="app.hrDeleteOvertimeRecord('${escapeHTML(o.id)}')">Xóa khỏi lịch sử</button>`);
    }
    return `<tr>
      <td><strong>${escapeHTML(hrEmpName(o.employeeId))}</strong><br><span>${escapeHTML(fmtDateDMY(o.date))}</span></td>
      <td>${escapeHTML(overtimePlannedText(o))}</td>
      <td>${actMin > 0 ? `<strong>${escapeHTML(fmtHm(actMin))}</strong>` : '<span class="hr-overtime-empty-reason">Chưa có</span>'}</td>
      <td>${escapeHTML(overtimePositionLabel(o))}</td>
      <td><span class="hr-chip ${stCls}">${stLabel}</span></td>
      <td title="${escapeHTML(o.reason || '')}">${escapeHTML(o.reason || '—')}</td>
      <td class="text-right"><div class="hr-overtime-detail-actions">${actions.join('')}</div></td>
    </tr>`;
  }
  function toggleHrOvertimeDepartmentDetails(date, department) {
    const key = `${overtimeDecodedValue(date)}\u0000${overtimeDecodedValue(department)}`;
    if (hrOvertimeExpandedDepartments.has(key)) hrOvertimeExpandedDepartments.delete(key);
    else hrOvertimeExpandedDepartments.add(key);
    renderHrOvertimesTable();
  }
  function renderHrOvertimeGroupCards(sorted, filtered, approver) {
    const host = document.getElementById('hr-ot-group-view');
    if (!host) return;
    if (!filtered.length) {
      host.innerHTML = '';
      return;
    }
    const dateMap = new Map();
    sorted.forEach(o => {
      const date = String(o?.date || '');
      if (!dateMap.has(date)) dateMap.set(date, []);
      dateMap.get(date).push(o);
    });
    const sortMode = document.getElementById('hr-ot-sort')?.value || 'date-desc';
    const dateKeys = [...dateMap.keys()].sort((a, b) => sortMode === 'date-asc'
      ? a.localeCompare(b)
      : b.localeCompare(a));
    host.innerHTML = dateKeys.map(date => {
      const dateRows = dateMap.get(date) || [];
      const statusCounts = overtimeCardStatusCounts(dateRows);
      const plannedMin = dateRows.reduce((sum, o) => sum + overtimeEffectivePlannedMin(o), 0);
      const actualMin = dateRows.reduce((sum, o) => sum + (overtimeActualMin(o) || 0), 0);
      const deptMap = new Map();
      dateRows.forEach(o => {
        const department = overtimeDepartmentOf(o);
        if (!deptMap.has(department)) deptMap.set(department, []);
        deptMap.get(department).push(o);
      });
      const departmentCards = [...deptMap.entries()].map(([department, rows]) => {
        const pendingCount = rows.filter(o => overtimeNormalizedStatus(o) === 'pending').length;
        const historyCount = rows.filter(o => {
          const st = overtimeNormalizedStatus(o);
          return st === 'rejected' || st === 'cancelled';
        }).length;
        const isAdmin = !!(state.currentUser && String(state.currentUser.role || '').trim().toLowerCase() === 'admin');
        const eligiblePendingCount = rows.filter(o => overtimeNormalizedStatus(o) === 'pending'
          && overtimeCanProcessOvertimeActor(o.createdBy, overtimeActor())).length;
        const departmentPlannedMin = rows.reduce((sum, o) => sum + overtimeEffectivePlannedMin(o), 0);
        const departmentActualMin = rows.reduce((sum, o) => sum + (overtimeActualMin(o) || 0), 0);
        const encDate = overtimeEncodedValue(date);
        const encDepartment = overtimeEncodedValue(department);
          const encIds = encodeURIComponent(rows.map(o => String(o?.id || '')).filter(Boolean).join(','));
        const key = `${date}\u0000${department}`;
        const expanded = hrOvertimeExpandedDepartments.has(key);
        const safeId = `${String(date || '').replace(/[^A-Za-z0-9_-]/g, '-')}-${String(department || '').replace(/[^A-Za-z0-9_-]/g, '-')}`;
        let bulkButtons = approver && pendingCount > 0 && eligiblePendingCount > 0
            ? `<button type="button" class="btn btn-success btn-sm" onclick="app.hrBulkApproveOvertimes('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}','${escapeHTML(encIds)}')">Duyệt hàng loạt</button>
               <button type="button" class="btn btn-outline btn-sm hr-overtime-reject-bulk" onclick="app.hrBulkRejectOvertimes('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}','${escapeHTML(encIds)}')">Từ chối hàng loạt</button>`
          : '';
        if (isAdmin && historyCount > 0) {
          bulkButtons += `<button type="button" class="btn btn-outline btn-sm danger" onclick="app.hrBulkDeleteOvertimes('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}','${escapeHTML(encIds)}')">Xóa lịch sử hàng loạt</button>`;
        }
        return `<section class="hr-overtime-department-card ${expanded ? 'expanded' : ''}">
          <div class="hr-overtime-department-head">
            <div>
              <strong>${escapeHTML(department)}</strong>
              <span>${rows.length} đơn · ${pendingCount} chờ duyệt</span>
            </div>
            <div class="hr-overtime-department-actions">
              ${bulkButtons}
              <button type="button" class="btn btn-outline btn-sm hr-overtime-view-button" onclick="app.hrToggleOvertimeDepartmentDetails('${escapeHTML(encDate)}','${escapeHTML(encDepartment)}')" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="hr-overtime-detail-${escapeHTML(safeId)}">
                <i data-lucide="${expanded ? 'chevron-up' : 'chevron-down'}"></i> ${expanded ? 'Ẩn' : 'Xem'}
              </button>
            </div>
          </div>
          <div class="hr-overtime-department-metrics">
            <span>Dự kiến <strong>${escapeHTML(fmtHm(departmentPlannedMin))}</strong></span>
            <span>Thực tế <strong>${departmentActualMin > 0 ? escapeHTML(fmtHm(departmentActualMin)) : '—'}</strong></span>
            ${eligiblePendingCount !== pendingCount ? `<span class="hr-overtime-skip-note">${eligiblePendingCount} đủ điều kiện duyệt</span>` : ''}
          </div>
          <div class="hr-overtime-reasons">${overtimeReasonHtml(rows)}</div>
          ${expanded ? `<div class="hr-overtime-detail-wrap" id="hr-overtime-detail-${escapeHTML(safeId)}">
            <table class="hr-overtime-detail-table">
              <thead><tr><th>Nhân viên</th><th>Dự kiến</th><th>Thực tế</th><th>Vị trí tăng ca</th><th>Trạng thái</th><th>Lý do</th><th class="text-right">Thao tác</th></tr></thead>
              <tbody>${rows.map(o => overtimeCompactDetailRow(o, approver)).join('')}</tbody>
            </table>
          </div>` : ''}
        </section>`;
      }).join('');
      return `<section class="hr-overtime-date-card">
        <header class="hr-overtime-date-head">
          <div class="hr-overtime-date-title"><i data-lucide="calendar-days"></i><strong>${escapeHTML(fmtDateDMY(date))}</strong></div>
          <div class="hr-overtime-status-counts">
            <span class="warn">Chờ duyệt <strong>${statusCounts.pending}</strong></span>
            <span class="ok">Đồng ý <strong>${statusCounts.approved}</strong></span>
            <span class="off">Không đồng ý <strong>${statusCounts.rejected}</strong></span>
            <span class="off">Đã hủy <strong>${statusCounts.cancelled}</strong></span>
          </div>
        </header>
        <div class="hr-overtime-date-metrics">
          <span>Dự kiến <strong>${escapeHTML(fmtHm(plannedMin))}</strong></span>
          <span>Thực tế <strong>${actualMin > 0 ? escapeHTML(fmtHm(actualMin)) : '—'}</strong></span>
          <div><b>Lý do chính:</b> ${overtimeReasonHtml(dateRows)}</div>
        </div>
        <div class="hr-overtime-department-list">${departmentCards}</div>
      </section>`;
    }).join('');
    hrScheduleIcons();
  }

  // ─── LỊCH THÁNG TĂNG CA (18/12/2026) — lịch tháng là chế độ duy nhất ───
  // Đồng bộ bố cục với lịch nghỉ phép (hr-lcal-*): lịch bên trái ~60%,
  // KPI + thanh tỷ lệ duyệt + thẻ tháng bên phải ~40%, nền kính mờ dùng chung.
  let hrOvertimeView = 'calendar';
  let hrOvertimeCalMonth = '';
  let hrOvertimeCalOpenDate = '';
  function overtimeCalPad2(n) { return String(n).padStart(2, '0'); }
  function overtimeCalTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${overtimeCalPad2(d.getMonth() + 1)}-${overtimeCalPad2(d.getDate())}`;
  }
  function overtimeCalEnsureMonth(filtered) {
    if (/^\d{4}-\d{2}$/.test(String(hrOvertimeCalMonth || ''))) return hrOvertimeCalMonth;
    const todayYm = overtimeCalTodayISO().slice(0, 7);
    const hasIn = (filtered || []).some(o => String(o && o.date || '').slice(0, 7) === todayYm);
    if (hasIn || !(filtered || []).length) { hrOvertimeCalMonth = todayYm; return hrOvertimeCalMonth; }
    const months = filtered.map(o => String(o && o.date || '').slice(0, 7)).filter(Boolean).sort();
    hrOvertimeCalMonth = months[months.length - 1] || todayYm;
    return hrOvertimeCalMonth;
  }
  function hrOvertimeCalState() {
    return { view: hrOvertimeView, month: hrOvertimeCalMonth, openDate: hrOvertimeCalOpenDate };
  }
  function hrOvertimeSetView() {
    // Giữ hàm để tương thích; UI mới chỉ còn lịch tháng.
    hrOvertimeView = 'calendar';
    renderHrOvertimesTable();
    return hrOvertimeView;
  }
  function hrOvertimeCalSetMonth(ym) {
    if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return false;
    hrOvertimeCalMonth = String(ym);
    renderHrOvertimesTable();
    return true;
  }
  function hrOvertimeCalShiftMonth(delta) {
    const ym = hrOvertimeCalMonth || overtimeCalTodayISO().slice(0, 7);
    const p = ym.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1 + (Number(delta) || 0), 1);
    hrOvertimeCalMonth = `${d.getFullYear()}-${overtimeCalPad2(d.getMonth() + 1)}`;
    renderHrOvertimesTable();
    return hrOvertimeCalMonth;
  }
  function hrOvertimeCalGoToday() {
    hrOvertimeCalMonth = overtimeCalTodayISO().slice(0, 7);
    renderHrOvertimesTable();
    return hrOvertimeCalMonth;
  }
  function overtimeCalCells(y, m) {
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const prevDays = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = offset; i > 0; i--) {
      const d = prevDays - i + 1;
      const pd = new Date(y, m - 1, d);
      cells.push({ y: pd.getFullYear(), m: pd.getMonth(), d, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) cells.push({ y, m, d, inMonth: true });
    let nd = 1;
    while (cells.length % 7 !== 0) {
      const nx = new Date(y, m + 1, nd);
      cells.push({ y: nx.getFullYear(), m: nx.getMonth(), d: nd, inMonth: false });
      nd++;
    }
    return cells;
  }
  function overtimeCalDayHtml(dateISO, dayNum, inMonth, y, m, list) {
    const rows = (list || []).filter(o => String(o && o.date || '') === dateISO);
    const dow = new Date(y, m, dayNum).getDay();
    const isToday = dateISO === overtimeCalTodayISO();
    const cls = ['hr-lcal-day'];
    if (!inMonth) cls.push('is-out');
    if (dow === 0) cls.push('is-sun');
    else if (dow === 6) cls.push('is-sat');
    if (isToday) cls.push('is-today');
    if (rows.length) cls.push('has-leave');
    const planned = rows.reduce((s, o) => s + overtimeEffectivePlannedMin(o), 0);
    const actual = rows.reduce((s, o) => s + (overtimeActualMin(o) || 0), 0);
    const counts = { pending: 0, approved: 0, rejected: 0 };
    rows.forEach(o => {
      const st = overtimeNormalizedStatus(o);
      if (st === 'pending') counts.pending++;
      else if (st === 'approved') counts.approved++;
      else if (st === 'rejected' || st === 'cancelled') counts.rejected++;
    });
    const dots = [
      counts.pending ? `<span class="hr-lcal-dot is-pending" title="Chờ duyệt: ${counts.pending}"></span>` : '',
      counts.approved ? `<span class="hr-lcal-dot is-approved" title="Đã duyệt: ${counts.approved}"></span>` : '',
      counts.rejected ? `<span class="hr-lcal-dot is-rejected" title="Không đồng ý / đã hủy: ${counts.rejected}"></span>` : ''
    ].join('');
    const summary = rows.length
      ? `<span class="hr-lcal-sum">${rows.length} đơn - ${escapeHTML(fmtHm(planned))} TC</span>
         ${actual > 0 ? `<span class="hr-lcal-sum hr-lcal-sum-actual">TT ${escapeHTML(fmtHm(actual))}</span>` : ''}`
      : '';
    const pendingBadge = counts.pending > 0
      ? `<span class="hr-lcal-pbadge" title="Chờ duyệt: ${counts.pending}" aria-label="Chờ duyệt: ${counts.pending}">${counts.pending}</span>`
      : '';
    let lun = null;
    try { lun = convertSolar2Lunar ? convertSolar2Lunar(dayNum, m + 1, y) : null; } catch (e) { lun = null; }
    const lunHtml = lun
      ? `<span class="hr-lcal-lunar" title="Âm lịch ${lun.day}/${lun.month}${lun.leap ? ' nhuận' : ''}">${lun.day}${lun.day === 1 ? '/' + lun.month : ''}</span>`
      : '';
    const todayTag = isToday ? '<span class="hr-lcal-today-tag">Hôm nay</span>' : '';
    const title = `${fmtDateDMY(dateISO)}${lun ? ` · ÂL ${lun.day}/${lun.month}${lun.leap ? ' nhuận' : ''}` : ''}${rows.length ? ` — ${rows.length} đơn tăng ca` : ''}${isToday ? ' · Hôm nay' : ''}`;
    return `<button type="button" class="${cls.join(' ')}" data-hr-ot-cal-day="${dateISO}" title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}">
      <span class="hr-lcal-drow"><span class="hr-lcal-d">${dayNum}</span>${pendingBadge}</span>
      ${lunHtml}
      ${todayTag}
      ${summary}
      ${dots ? `<span class="hr-lcal-dots">${dots}</span>` : ''}
    </button>`;
  }
  function overtimeCalMonthCardsHtml(list, currentYm) {
    const stats = new Map(); // ym -> { count, planned }
    (list || []).forEach(o => {
      const ym = String(o && o.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const cur = stats.get(ym) || { count: 0, planned: 0 };
      cur.count++;
      cur.planned += overtimeEffectivePlannedMin(o);
      stats.set(ym, cur);
    });
    if (!stats.has(currentYm)) stats.set(currentYm, { count: 0, planned: 0 });
    const keys = [...stats.keys()].sort((a, b) => b.localeCompare(a)).slice(0, 12);
    if (!keys.includes(currentYm)) keys.unshift(currentYm);
    return keys.map(ym => {
      const parts = ym.split('-').map(Number);
      const on = ym === currentYm;
      const st = stats.get(ym) || { count: 0, planned: 0 };
      return `<button type="button" class="hr-lcal-mchip${on ? ' is-active' : ''}" data-hr-ot-cal-month="${ym}" aria-pressed="${on ? 'true' : 'false'}">
        <span class="hr-lcal-mchip-t">Tháng ${parts[1]}/${parts[0]}</span>
        <span class="hr-lcal-mchip-v">${escapeHTML(fmtHm(st.planned))} TC</span>
        <span class="hr-lcal-mchip-c">${st.count} đơn</span>
      </button>`;
    }).join('');
  }
  function renderHrOvertimeCalendar(list, approver) {
    const host = document.getElementById('hr-ot-group-view');
    if (!host) return;
    const ym = overtimeCalEnsureMonth(list);
    const parts = ym.split('-').map(Number);
    const y = parts[0];
    const mIdx = parts[1] - 1;
    const cells = overtimeCalCells(y, mIdx);
    let weeksHtml = '';
    for (let i = 0; i < cells.length; i += 7) {
      const week = cells.slice(i, i + 7);
      const ref = week.find(c => c.inMonth) || week[0];
      const wk = isoWeekOf(new Date(ref.y, ref.m, ref.d));
      weeksHtml += `<div class="hr-lcal-week">
        <div class="hr-lcal-wk" title="Tuần ISO ${wk}">${wk}</div>
        ${week.map(c => {
          const iso = `${c.y}-${overtimeCalPad2(c.m + 1)}-${overtimeCalPad2(c.d)}`;
          return overtimeCalDayHtml(iso, c.d, c.inMonth, c.y, c.m, list);
        }).join('')}
      </div>`;
    }
    const monthRows = (list || []).filter(o => String(o && o.date || '').slice(0, 7) === ym);
    const monthPlanned = monthRows.reduce((s, o) => s + overtimeEffectivePlannedMin(o), 0);
    const monthActual = monthRows.reduce((s, o) => s + (overtimeActualMin(o) || 0), 0);
    const total = monthRows.length;
    const pending = monthRows.filter(o => overtimeNormalizedStatus(o) === 'pending').length;
    const approved = monthRows.filter(o => overtimeNormalizedStatus(o) === 'approved').length;
    const rejected = monthRows.filter(o => {
      const st = overtimeNormalizedStatus(o);
      return st === 'rejected' || st === 'cancelled';
    }).length;
    const approvePct = total ? Math.round((approved / total) * 100) : 0;
    host.innerHTML = `<div class="hr-lcal hr-ot-cal" data-month="${ym}">
      <div class="hr-lcal-main">
        <div class="hr-lcal-toolbar">
          <button type="button" class="btn btn-outline btn-sm hr-lcal-nav" data-hr-ot-cal-shift="-1" title="Tháng trước" aria-label="Tháng trước"><i data-lucide="chevron-left"></i></button>
          <strong class="hr-lcal-title">Tháng ${parts[1]}/${y}</strong>
          <button type="button" class="btn btn-outline btn-sm hr-lcal-nav" data-hr-ot-cal-shift="1" title="Tháng sau" aria-label="Tháng sau"><i data-lucide="chevron-right"></i></button>
          <button type="button" class="btn btn-outline btn-sm hr-lcal-today" data-hr-ot-cal-today="1">Hôm nay</button>
          <input type="month" class="hr-lcal-month-input" id="hr-ot-cal-month-input" value="${ym}" aria-label="Chọn tháng">
        </div>
        <div class="hr-lcal-grid" role="grid" aria-label="Lịch tăng ca tháng ${parts[1]}/${y}">
          <div class="hr-lcal-head hr-lcal-wk">Tuần</div>
          ${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d, idx) => `<div class="hr-lcal-head${idx === 6 ? ' is-sun' : ''}">${d}</div>`).join('')}
          ${weeksHtml}
        </div>
        <div class="hr-lcal-legend">
          <span><i class="hr-lcal-dot is-approved"></i> Đã duyệt</span>
          <span><i class="hr-lcal-dot is-pending"></i> Chờ duyệt</span>
          <span><i class="hr-lcal-dot is-rejected"></i> Không đồng ý / đã hủy</span>
          <span class="hr-lcal-legend-hint">Bấm vào ngày để xem chi tiết đơn</span>
        </div>
      </div>
      <aside class="hr-lcal-side">
        <div class="hr-lcal-kpis">
          <div class="hr-lcal-kpi"><span>Tổng đơn</span><strong>${total}</strong></div>
          <div class="hr-lcal-kpi is-warn"><span>Chờ duyệt</span><strong>${pending}</strong></div>
          <div class="hr-lcal-kpi is-ok"><span>Đã duyệt</span><strong>${approved}</strong></div>
          <div class="hr-lcal-kpi is-total"><span>TC dự kiến tháng</span><strong>${escapeHTML(fmtHm(monthPlanned))}</strong></div>
          <div class="hr-lcal-kpi is-total"><span>TC thực tế tháng</span><strong>${monthActual > 0 ? escapeHTML(fmtHm(monthActual)) : '—'}</strong></div>
        </div>
        <div class="hr-lcal-progress">
          <div class="hr-lcal-progress-head">
            <span>Tỷ lệ duyệt</span>
            <strong>${approvePct}%</strong>
          </div>
          <div class="hr-lcal-progress-track" role="progressbar" aria-valuenow="${approvePct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tỷ lệ duyệt đơn tăng ca">
            <span class="hr-lcal-progress-fill" style="width:${approvePct}%"></span>
          </div>
          <div class="hr-lcal-progress-meta">
            <span class="is-ok">${approved} đã duyệt</span>
            <span class="is-warn">${pending} chờ duyệt</span>
            <span class="is-off">${rejected} không đồng ý / đã hủy</span>
          </div>
        </div>
        <div class="hr-lcal-mchips" role="tablist" aria-label="Tháng có đơn tăng ca">${overtimeCalMonthCardsHtml(list, ym)}</div>
      </aside>
    </div>`;
    hrScheduleIcons();
  }
  function overtimeCalEnsureModal() {
    if (typeof document === 'undefined' || !document.body) return null;
    let ov = document.getElementById('hr-ot-day-modal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'hr-ot-day-modal';
      ov.className = 'hr-lcal-modal-overlay';
      ov.setAttribute('aria-hidden', 'true');
      ov.innerHTML = `<div class="hr-lcal-modal glass-modal" role="dialog" aria-modal="true" aria-labelledby="hr-ot-day-modal-title">
        <div class="hr-lcal-modal-head">
          <h4 id="hr-ot-day-modal-title"></h4>
          <button type="button" class="modal-close-btn" data-hr-ot-day-close="1" title="Đóng (Esc)" aria-label="Đóng"><i data-lucide="x"></i></button>
        </div>
        <div class="hr-lcal-modal-body" id="hr-ot-day-modal-body"></div>
      </div>`;
    }
    // Portal ra document.body: tránh bị kẹt trong container có overflow/transform.
    if (ov.parentNode !== document.body) document.body.appendChild(ov);
    return ov;
  }
  function overtimeCalRenderModal() {
    if (!hrOvertimeCalOpenDate || typeof document === 'undefined') return;
    const ov = document.getElementById('hr-ot-day-modal');
    if (!ov) return;
    const dateISO = hrOvertimeCalOpenDate;
    const p = dateISO.split('-').map(Number);
    const dowNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const dow = new Date(p[0], p[1] - 1, p[2]).getDay();
    const titleEl = document.getElementById('hr-ot-day-modal-title');
    if (titleEl) titleEl.textContent = `${dowNames[dow]}, ${fmtDateDMY(dateISO)}`;
    const bodyEl = document.getElementById('hr-ot-day-modal-body');
    if (!bodyEl) return;
    const rows = (state.hrOvertimes || []).filter(o => o && String(o.date || '') === dateISO);
    if (!rows.length) {
      bodyEl.innerHTML = '<p class="hr-lcal-modal-empty">Không có đơn tăng ca trong ngày này.</p>';
      return;
    }
    const approver = canArea('ap.ot', 'approve');
    bodyEl.innerHTML = `<div class="table-responsive"><table class="hr-overtime-detail-table">
      <thead><tr><th>Nhân viên</th><th>Dự kiến</th><th>Thực tế</th><th>Vị trí tăng ca</th><th>Trạng thái</th><th>Lý do</th><th class="text-right">Thao tác</th></tr></thead>
      <tbody>${rows.map(o => overtimeCompactDetailRow(o, approver)).join('')}</tbody>
    </table></div>`;
  }
  function hrOvertimeCalOpenDay(dateISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return false;
    hrOvertimeCalOpenDate = String(dateISO);
    const ov = overtimeCalEnsureModal();
    if (!ov) return false;
    overtimeCalRenderModal();
    if (ov.classList) ov.classList.add('show');
    try { ov.setAttribute('aria-hidden', 'false'); } catch (e) {}
    hrScheduleIcons();
    return true;
  }
  function hrOvertimeCalCloseDay() {
    hrOvertimeCalOpenDate = '';
    const ov = typeof document !== 'undefined' ? document.getElementById('hr-ot-day-modal') : null;
    if (ov) {
      if (ov.classList) ov.classList.remove('show');
      try { ov.setAttribute('aria-hidden', 'true'); } catch (e) {}
    }
    return true;
  }
  function overtimeCalRefreshModal() {
    if (hrOvertimeCalOpenDate) overtimeCalRenderModal();
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      const t = e && e.target;
      if (!t || typeof t.closest !== 'function') return;
      const viewBtn = t.closest('[data-hr-ot-view]');
      if (viewBtn) { hrOvertimeSetView(viewBtn.getAttribute('data-hr-ot-view')); return; }
      if (t.closest('[data-hr-ot-day-close]')) { hrOvertimeCalCloseDay(); return; }
      const dayBtn = t.closest('[data-hr-ot-cal-day]');
      if (dayBtn) { hrOvertimeCalOpenDay(dayBtn.getAttribute('data-hr-ot-cal-day')); return; }
      const monthBtn = t.closest('[data-hr-ot-cal-month]');
      if (monthBtn) { hrOvertimeCalSetMonth(monthBtn.getAttribute('data-hr-ot-cal-month')); return; }
      const shiftBtn = t.closest('[data-hr-ot-cal-shift]');
      if (shiftBtn) { hrOvertimeCalShiftMonth(Number(shiftBtn.getAttribute('data-hr-ot-cal-shift')) || 0); return; }
      if (t.closest('[data-hr-ot-cal-today]')) { hrOvertimeCalGoToday(); return; }
      if (t.id === 'hr-ot-day-modal') { hrOvertimeCalCloseDay(); }
    });
    document.addEventListener('change', (e) => {
      const t = e && e.target;
      if (!t || t.id !== 'hr-ot-cal-month-input') return;
      if (t.value) hrOvertimeCalSetMonth(t.value);
    });
    document.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && hrOvertimeCalOpenDate) hrOvertimeCalCloseDay();
    });
  }

  function renderHrOvertimesTable() {
    const tbody = document.getElementById('hr-ot-body');
    if (!tbody) return;
    try { ensureOvertimeBackfill(); } catch (e) { /* không chặn render */ }
    const list = state.hrOvertimes || [];
    const counts = {
      all: list.length,
      pending: list.filter(o => overtimeNormalizedStatus(o) === 'pending').length,
      approved: list.filter(o => overtimeNormalizedStatus(o) === 'approved').length,
      rejected: list.filter(o => overtimeNormalizedStatus(o) === 'rejected').length,
      amendment: list.filter(o => overtimeIsEditableStatus(o)
        && Array.isArray(o.amendments) && o.amendments.some(a => a && a.status === 'pending')).length,
      cancelled: list.filter(o => overtimeNormalizedStatus(o) === 'cancelled').length
    };
    document.querySelectorAll('[data-hr-ot-count-status]').forEach(el => {
      const key = el.getAttribute ? el.getAttribute('data-hr-ot-count-status') : '';
      if (key) el.textContent = String(counts[key] || 0);
    });
    const countEl = document.getElementById('hr-ot-count');
    if (countEl) {
      countEl.textContent = `${list.length} đơn (${counts.pending} chờ duyệt)`;
    }
    const approver = canArea('ap.ot', 'approve');
    const sorted = [...list].sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const otCard = document.getElementById('hr-ot-card');
    if (otCard && otCard.classList) otCard.classList.add('hr-ot-calendar');
    // Luôn vẽ lịch từ TOÀN BỘ đơn (không lọc theo tab/ngày/tìm kiếm) để đơn vừa
    // duyệt/từ chối/hủy vẫn hiện đúng chấm trạng thái + KPI ngay trên ô ngày.
    renderHrOvertimeCalendar(list, approver);
    overtimeCalRefreshModal();
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="padding:26px;color:var(--text-muted);">
        <i data-lucide="clock-plus" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>Chưa có đăng ký tăng ca nào. Bấm "+ Tạo đơn tăng ca" để gửi đơn.</p></td></tr>`;
      hrScheduleIcons();
      return;
    }
    tbody.innerHTML = sorted.map(o => {
      const st = overtimeNormalizedStatus(o);
      const editable = overtimeIsEditableStatus(o);
      const stCls = st === 'approved' ? 'ok' : (st === 'rejected' || st === 'cancelled' ? 'off' : 'warn');
      const stLabel = ({ pending: 'Chờ duyệt', approved: 'Đồng ý', rejected: 'Không đồng ý', cancelled: 'Đã hủy' })[st] || 'Không rõ';
      const actMin = overtimeActualMin(o);
      const actHtml = actMin > 0
        ? `<span class="hr-chip on" title="Giờ tăng ca THỰC TẾ — tự tính từ Bảng bố trí theo ngày (tự cập nhật khi sửa giờ/sự cố)"><i data-lucide="check"></i> TC <strong>${fmtHm(actMin)}</strong></span>`
        : '<span style="color:var(--text-muted);font-size:0.75rem;" title="Chưa có giờ làm trong Bảng bố trí theo ngày">— chưa có</span>';
      const actions = [];
      if (st === 'pending' && approver) {
        actions.push(`<button class="btn btn-success btn-sm" onclick="app.hrApproveOvertime('${o.id}')" title="Duyệt Đồng ý"><i data-lucide="check"></i> Đồng Ý</button>`);
        actions.push(`<button class="btn btn-outline btn-sm" onclick="app.hrRejectOvertime('${o.id}')" title="Không duyệt" style="color:var(--danger);"><i data-lucide="x"></i> Không Đồng Ý</button>`);
      }
      const menuActions = [];
      if (editable && overtimeCanRequestAmendment(o)) {
        menuActions.push(`<button type="button" class="hr-overtime-menu-action" onclick="app.hrRequestOvertimeAmendment('${o.id}')"><i data-lucide="file-pen-line"></i> ${approver ? 'Sửa đơn' : 'Yêu cầu sửa'}</button>`);
      }
      if (approver && editable) {
        menuActions.push(`<button type="button" class="hr-overtime-menu-action danger" onclick="app.hrCancelOvertime('${o.id}')"><i data-lucide="ban"></i> Xóa / hủy đơn</button>`);
      }
      if (state.currentUser && String(state.currentUser.role || '').trim().toLowerCase() === 'admin'
        && (st === 'rejected' || st === 'cancelled')) {
        menuActions.push(`<button type="button" class="hr-overtime-menu-action danger" onclick="app.hrDeleteOvertimeRecord('${escapeHTML(o.id)}')"><i data-lucide="trash-2"></i> Xóa khỏi lịch sử</button>`);
      }
      const creator = o.createdBy || {};
      const amendments = Array.isArray(o.amendments) ? o.amendments : [];
      const amendmentHtml = amendments.map(a => {
        const aLabel = ({ pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Không đồng ý' })[a.status] || 'Không rõ';
        const changes = a.proposed || {};
        const amendActions = editable && a.status === 'pending' && approver
          ? `<button class="btn btn-success btn-sm" onclick="app.hrApproveOvertimeAmendment('${o.id}','${a.id}')">Duyệt sửa</button> <button class="btn btn-outline btn-sm" onclick="app.hrRejectOvertimeAmendment('${o.id}','${a.id}')">Từ chối sửa</button>`
          : '';
        return `<div class="hr-overtime-amendment"><strong>Yêu cầu sửa · ${escapeHTML(aLabel)}</strong>`
          + `<div>${escapeHTML(a.requestedBy?.name || a.requestedBy?.email || 'Không rõ người gửi')} · ${escapeHTML(a.requestedAt ? new Date(a.requestedAt).toLocaleString('vi-VN') : '')}</div>`
          + `<div>Lý do: ${escapeHTML(a.reason || '—')}</div>`
          + `<div>Đề xuất: ${escapeHTML(changes.date || o.date)} · ${escapeHTML(changes.start || o.start)}–${escapeHTML(changes.end || o.end)} · ${escapeHTML(changes.reason || '—')}</div>`
          + (a.reviewedBy ? `<div>Người xử lý: ${escapeHTML(a.reviewedBy.name || a.reviewedBy.email || '')} · ${escapeHTML(a.reviewedAt || '')}</div>` : '')
          + amendActions + '</div>';
      }).join('');
      return `<tr>
        <td><strong>${escapeHTML(hrEmpName(o.employeeId))}</strong><br><span style="font-size:0.7rem;color:var(--text-muted);">${escapeHTML(hrEmpDept(o.employeeId))}</span></td>
        <td>${fmtDateDMY(o.date)}</td>
        <td>${overtimePlannedText(o)}</td>
        <td>${actHtml}</td>
        <td>${escapeHTML(overtimePositionLabel(o))}</td>
        <td><span class="hr-chip ${stCls}">${stLabel}</span>${creator.name ? `<br><span style="font-size:0.68rem;color:var(--text-muted);">Tạo bởi ${escapeHTML(creator.name)}${creator.email ? ' · ' + escapeHTML(creator.email) : ''}</span>` : '<br><span style="font-size:0.68rem;color:var(--text-muted);">Đơn cũ chưa lưu người tạo</span>'}${o.approvedBy ? `<br><span style="font-size:0.68rem;color:var(--text-muted);">Duyệt bởi ${escapeHTML(o.approvedBy)}</span>` : ''}</td>
        <td class="hr-notes" title="${escapeHTML(o.reason || '')}">${escapeHTML(o.reason || '—')}${amendmentHtml}${overtimeAuditHtml(o)}</td>
        <td class="text-right"><div class="hr-overtime-actions">${actions.join('')}${menuActions.length ? `<details class="hr-overtime-action-menu"><summary aria-label="Thêm thao tác tăng ca">⋯</summary><div>${menuActions.join('')}</div></details>` : ''}</div></td>
      </tr>`;
    }).join('');
  }

  // ─── Ô gợi ý nhân viên (combobox) trong form Đăng Ký Tăng Ca ─────
  // Tái dùng bộ lọc leaveEmployeeSuggestions; riêng phần DOM dùng id "ot-"
  let overtimeSelectedIds = [];
  let overtimeSubmitInFlight = false;
  let overtimeTimeManuallyChanged = false;
  let overtimeDirectEditId = '';

  function overtimeSelectedEmployeeIds() {
    return overtimeSelectedIds.slice();
  }

  function renderOvertimeSelectedChips() {
    const box = document.getElementById('ot-selected-employees');
    if (!box) return;
    box.innerHTML = overtimeSelectedIds.map(id => {
      const e = hrEmpById(id);
      if (!e) return '';
      if (overtimeDirectEditId) {
        return `<span class="hr-overtime-selected-chip" title="Nhân viên của đơn gốc">${escapeHTML(e.name)} <span aria-hidden="true">đơn gốc</span></span>`;
      }
      return `<button type="button" class="hr-overtime-selected-chip" data-ot-remove-employee="${escapeHTML(id)}" title="Bỏ ${escapeHTML(e.name)}">${escapeHTML(e.name)} <span aria-hidden="true">×</span></button>`;
    }).join('');
  }

  function addOvertimeSelectedEmployee(id) {
    if (!id || overtimeSelectedIds.includes(id)) return;
    overtimeSelectedIds.push(id);
    renderOvertimeSelectedChips();
    updateOvertimeDefaultTimes();
  }

  function removeOvertimeSelectedEmployee(id) {
    overtimeSelectedIds = overtimeSelectedIds.filter(value => value !== id);
    const hidden = document.getElementById('ot-employee-id');
    if (hidden) hidden.value = overtimeSelectedIds[0] || '';
    renderOvertimeSelectedChips();
    updateOvertimeDefaultTimes();
  }

  function overtimeClockFromAbsMin(min) {
    let m = Math.round(Number(min) || 0);
    m = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  function overtimeShiftEndFor(employeeIds, date, department) {
    const ids = Array.isArray(employeeIds) ? employeeIds : [];
    let latestAbs = null;
    let latestClock = '';

    // Mặc định giờ tăng ca lấy từ cấu hình ca, không lấy giờ kết thúc phân công.
    // Hành chính luôn dùng range.end của cấu hình (VD 17:00), kể cả khi dòng
    // phân công đang có end sai/stale (17:00 hoặc 06:00).
    const configuredDept = department || (ids.length ? (hrEmpById(ids[0])?.department || hrEmpDept(ids[0])) : '');
    if (configuredDept) {
      const configuredCfg = hrShiftCfg(configuredDept, date);
      if (configuredCfg && configuredCfg.type === 'hanhchinh') {
        const range = hrShiftRange(configuredCfg, 0);
        if (range && range.end) {
          return range.end;
        }
      }
    }

    ids.forEach(employeeId => {
      const employee = hrEmpById(employeeId);
      const dept = department || (employee && employee.department) || hrEmpDept(employeeId);
      const cfg = hrShiftCfg(dept, date);
      const assignments = hrAssignmentsOf(date).filter(a =>
        a && String(a.employeeId) === String(employeeId));

      if (cfg && cfg.type === 'hanhchinh') {
        const range = hrShiftRange(cfg, 0);
        const endAbs = Number(range && range.endMin);
        if (Number.isFinite(endAbs) && (latestAbs === null || endAbs > latestAbs)) {
          latestAbs = endAbs;
          latestClock = range.end;
        }
        return;
      }

      if (assignments.length) {
        assignments.forEach(a => {
          const shiftIdx = Number(a.shiftIdx) || 0;
          const range = hrShiftRange(cfg, shiftIdx);
          const endAbs = Number(range && range.endMin);
          if (Number.isFinite(endAbs) && (latestAbs === null || endAbs > latestAbs)) {
            latestAbs = endAbs;
            latestClock = range.end;
          }
        });
      } else {
        const range = hrShiftRange(cfg, 0);
        const endAbs = Number(range && range.endMin);
        if (Number.isFinite(endAbs) && (latestAbs === null || endAbs > latestAbs)) {
          latestAbs = endAbs;
          latestClock = range.end;
        }
      }
    });

    if (!latestClock) {
      const dept = department || 'Văn Phòng';
      const cfg = hrShiftCfg(dept, date);
      const range = hrShiftRange(cfg, 0);
      latestClock = range.end;
    }
    return latestClock;
  }

  function overtimeDefaultTimeFor(employeeIds, date, department) {
    const start = overtimeShiftEndFor(employeeIds, date, department);
    const startMin = toMinT(start);
    const end = overtimeClockFromAbsMin(startMin + 120);
    return { start, end };
  }

  function overtimeTimeOptions(extraValues) {
    return `<option value="">--</option>` + hrHalfHourOptions(extraValues).map(t => `<option value="${t}">${t}</option>`).join('');
  }

  function populateOvertimePositionOptions(currentId) {
    const select = document.getElementById('ot-overtime-position');
    if (!select) return;
    const deptSelect = document.getElementById('ot-department');
    const deptAliasCandidate = hrDeptAliasOf(deptSelect?.value || '');
    let departmentAlias = HR_DEPARTMENTS.includes(deptAliasCandidate) ? deptAliasCandidate : '';

    if (!departmentAlias) {
      const selectedDepartments = new Set();
      (overtimeSelectedEmployeeIds() || []).forEach(employeeId => {
        const employee = hrEmpById(employeeId);
        const employeeDepartment = hrDeptAliasOf(employee?.department || '');
        if (HR_DEPARTMENTS.includes(employeeDepartment)) selectedDepartments.add(employeeDepartment);
      });
      if (selectedDepartments.size === 1) {
        departmentAlias = selectedDepartments.values().next().value || '';
      }
    }

    let positions = departmentAlias
      ? (state.hrPositions || [])
        .filter(p => p && p.id)
        .filter(p => {
          const positionDepartment = hrDeptAliasOf(p.department || '');
          return !!positionDepartment && positionDepartment === departmentAlias;
        })
      : [];
    positions = positions
      .slice()
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
    select.innerHTML = '<option value="">Giữ theo phân công hiện tại</option>' + positions.map(p =>
      `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name || 'Vị trí chưa đặt tên')}</option>`).join('');
    const keepId = String(currentId || '');
    select.value = positions.some(p => String(p.id) === keepId) ? keepId : '';
  }

  function overtimePositionFieldsFromModal() {
    const positionId = String(document.getElementById('ot-overtime-position')?.value || '').trim();
    if (!positionId) return { overtimePositionId: '', overtimePositionName: '' };
    const position = hrPosById(positionId);
    return {
      overtimePositionId: positionId,
      overtimePositionName: position?.name ? String(position.name) : ''
    };
  }

  function populateOvertimeDepartmentOptions() {
    const select = document.getElementById('ot-department');
    if (!select) return;
    const depts = [];
    HR_DEPARTMENTS.forEach(dept => { if (dept && !depts.includes(dept)) depts.push(dept); });
    (state.hrEmployees || []).forEach(employee => {
      const dept = hrDeptAliasOf(employee && employee.department);
      if (dept && !depts.includes(dept)) depts.push(dept);
    });
    const current = select.value || '';
    select.innerHTML = '<option value="">-- Chọn bộ phận/xưởng --</option>' + depts.map(dept =>
      `<option value="${escapeHTML(dept)}">${escapeHTML(dept)}</option>`).join('');
    if (depts.includes(current)) select.value = current;
  }

  function updateOvertimeDepartmentButton() {
    const button = document.getElementById('ot-select-department');
    const dept = document.getElementById('ot-department')?.value || '';
    if (!button) return;
    if (!dept) {
      button.textContent = 'Chọn toàn bộ';
      button.disabled = true;
      return;
    }
    const deptAlias = hrDeptAliasOf(dept);
    const count = (state.hrEmployees || []).filter(employee =>
      (employee.status || 'active') === 'active'
      && hrDeptAliasOf(employee.department) === deptAlias).length;
    button.textContent = `Chọn cả ${dept}${count ? ` (${count})` : ''}`;
    button.disabled = count === 0;
  }

  function updateOvertimeDefaultTimes() {
    if (overtimeTimeManuallyChanged) return;
    const date = document.getElementById('ot-date')?.value || '';
    const dept = document.getElementById('ot-department')?.value || '';
    const defaults = overtimeDefaultTimeFor(overtimeSelectedEmployeeIds(), date, dept);
    const startEl = document.getElementById('ot-start');
    const endEl = document.getElementById('ot-end');
    if (startEl) {
      startEl.innerHTML = overtimeTimeOptions([defaults.start, defaults.end]);
      startEl.value = defaults.start;
    }
    if (endEl) {
      endEl.innerHTML = overtimeTimeOptions([defaults.start, defaults.end]);
      endEl.value = defaults.end;
    }
    syncOvertimeDurationUI();
  }

  function markOvertimeTimeManual() {
    overtimeTimeManuallyChanged = true;
  }

  function selectOvertimeDepartmentEmployees() {
    const dept = document.getElementById('ot-department')?.value || '';
    if (!dept) return;
    const deptAlias = hrDeptAliasOf(dept);
    const employees = (state.hrEmployees || []).filter(employee =>
      (employee.status || 'active') === 'active'
      && hrDeptAliasOf(employee.department) === deptAlias);
    employees.forEach(employee => addOvertimeSelectedEmployee(employee.id));
    updateOvertimeDepartmentButton();
    updateOvertimeDefaultTimes();
    if (!employees.length) showToast(`Không có nhân viên đang làm việc tại ${dept}.`, 'info');
  }

  function overtimeDepartmentEmployeeSuggestions(q) {
    const dept = document.getElementById('ot-department')?.value || '';
    const deptAlias = hrDeptAliasOf(dept);
    if (!deptAlias) return [];
    const key = hrStripDiacritics(q);
    return (state.hrEmployees || [])
      .filter(e => (e.status || 'active') !== 'quit')
      .filter(e => hrDeptAliasOf(e.department) === deptAlias)
      .filter(e => !key || hrStripDiacritics(`${e.name} ${e.code} ${e.phone} ${e.department} ${e.position}`).includes(key))
      .slice(0, 30);
  }

  function renderOvertimeEmployeeSuggestions() {
    const box = document.getElementById('ot-employee-suggest');
    if (!box) return;
    const list = overtimeDepartmentEmployeeSuggestions(document.getElementById('ot-employee')?.value || '');
    if (!list.length) {
      box.innerHTML = '<div class="hr-combobox-empty">Không tìm thấy nhân viên nào</div>';
      box.style.display = 'block';
      return;
    }
    box.innerHTML = list.map(e => {
      const picked = overtimeSelectedIds.includes(e.id);
      const meta = (e.code ? e.code + ' · ' : '') + (e.department || '') + (e.position ? ' · ' + e.position : '');
      return `
      <div class="hr-combobox-item${picked ? ' picked' : ''}" data-emp-id="${escapeHTML(e.id)}">
        <strong>${escapeHTML(e.name)}</strong>
        <span class="hr-combobox-meta">${escapeHTML(meta + (picked ? ' · ✓ Đã chọn' : ''))}</span>
      </div>`;
    }).join('');
    box.style.display = 'block';
  }

  function hideOvertimeEmployeeSuggestions() {
    const box = document.getElementById('ot-employee-suggest');
    if (box) box.style.display = 'none';
  }

  function pickOvertimeEmployee(id) {
    const e = hrEmpById(id);
    const input = document.getElementById('ot-employee');
    const hidden = document.getElementById('ot-employee-id');
    if (e && input) input.value = e.name;
    if (!e) return;
    addOvertimeSelectedEmployee(id);
    if (hidden) hidden.value = overtimeSelectedEmployeeIds()[0] || '';
    if (input) input.value = '';
    renderOvertimeEmployeeSuggestions();
  }

  function handleOvertimeEmployeeKeydown(evt) {
    const box = document.getElementById('ot-employee-suggest');
    if (!box || box.style.display === 'none') return;
    const items = box.querySelectorAll ? Array.from(box.querySelectorAll('.hr-combobox-item')) : [];
    if (!items.length) return;
    let activeIdx = items.findIndex(it => it.classList && it.classList.contains('active'));
    if (evt.key === 'ArrowDown' || evt.key === 'ArrowUp') {
      evt.preventDefault();
      const delta = evt.key === 'ArrowDown' ? 1 : -1;
      activeIdx = (activeIdx + delta + items.length) % items.length;
      items.forEach((it, i) => it.classList && it.classList.toggle('active', i === activeIdx));
      if (items[activeIdx] && items[activeIdx].scrollIntoView) items[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (evt.key === 'Enter') {
      evt.preventDefault();
      const target = items[activeIdx >= 0 ? activeIdx : 0];
      if (target) pickOvertimeEmployee(target.getAttribute('data-emp-id'));
    } else if (evt.key === 'Escape') {
      hideOvertimeEmployeeSuggestions();
    }
  }

  // pending link: đơn TC đang được tạo từ nút "Xử lý" của 1 dòng công
  let ciPayPendingOt = null;

  function overtimeDurationText() {
    const date = document.getElementById('ot-date')?.value || '';
    const start = document.getElementById('ot-start')?.value || '';
    const end = document.getElementById('ot-end')?.value || '';
    if (!start || !end) return 'Thời lượng: —';
    const department = document.getElementById('ot-department')?.value || '';
    const employeeIds = overtimeSelectedEmployeeIds();
    let plannedMin = 0;
    if (employeeIds.length) {
      employeeIds.forEach(employeeId => {
        plannedMin += overtimeEffectivePlannedMin({
          employeeId,
          date,
          start,
          end,
          department: department || hrEmpDept(employeeId)
        });
      });
    } else {
      plannedMin = overtimeEffectivePlannedMin({ date, start, end, department });
    }
    return plannedMin ? `Thời lượng: ${fmtHm(plannedMin)}` : 'Thời lượng: —';
  }

  function syncOvertimeDurationUI() {
    const el = document.getElementById('ot-duration');
    if (el) el.textContent = overtimeDurationText();
  }

  function applyOvertimeQuickTime(preset) {
    const startEl = document.getElementById('ot-start');
    const endEl = document.getElementById('ot-end');
    if (!startEl || !endEl) return;
    overtimeTimeManuallyChanged = true;
    if (preset === '17-19') {
      startEl.value = '17:00';
      endEl.value = '19:00';
    } else {
      const start = startEl.value || overtimeDefaultTimeFor(
        overtimeSelectedEmployeeIds(),
        document.getElementById('ot-date')?.value || '',
        document.getElementById('ot-department')?.value || ''
      ).start;
      const duration = ({ '1': 60, '1.5': 90, '2': 120 })[String(preset)] || 0;
      if (!duration) return;
      let endMin = toMinT(start) + duration;
      endMin %= 1440;
      endEl.value = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
    }
    syncOvertimeDurationUI();
  }

  function applyOvertimeReason(reason) {
    const textarea = document.getElementById('ot-reason');
    if (textarea) textarea.value = String(reason || '');
  }

  function openOvertimeModal(preset) {
    // Người được Admin cấp quyền CHỐT CÔNG cũng gửi được đơn bổ sung (không cần
    // quyền sửa tab Nhân sự) — quyết định 20/10/2026.
    const directEditId = preset && (preset.editId || '') ? String(preset.editId) : '';
    if (directEditId) {
      if (!canArea('ap.ot', 'approve')) {
        showToast('Chỉ Admin & Ban Quản Lý mới được sửa trực tiếp đơn tăng ca.', 'error');
        return;
      }
      const directOt = (state.hrOvertimes || []).find(x => x && x.id === directEditId);
      if (!directOt || !overtimeIsEditableStatus(directOt)) {
        overtimeDirectEditId = '';
        const editIdInput = document.getElementById('ot-edit-id');
        if (editIdInput) editIdInput.value = '';
        showToast(overtimeNormalizedStatus(directOt) === 'cancelled'
          ? 'Không thể sửa đơn đã hủy.'
          : 'Trạng thái đơn không hợp lệ; không thể sửa trực tiếp.', 'error');
        return;
      }
    } else if (!canPayLock() && !requireEditPermission()) return;
    const modal = document.getElementById('modal-overtime');
    const form = document.getElementById('ot-form');
    if (!modal || !form) return;
    form.reset();
    overtimeSelectedIds = [];
    overtimeTimeManuallyChanged = false;
    overtimeDirectEditId = directEditId;
    const editIdInput = document.getElementById('ot-edit-id');
    if (editIdInput) editIdInput.value = directEditId;
    renderOvertimeSelectedChips();
    if (!(state.hrEmployees || []).length) {
      showToast('Chưa có nhân viên nào — thêm nhân viên trước khi đăng ký tăng ca!', 'error');
      return;
    }
    ciPayPendingOt = (preset && preset.employeeId) ? { employeeId: preset.employeeId, date: preset.date } : null;
    // Danh sách mốc 30 phút cho giờ dự kiến, kèm giờ kết thúc ca chính xác
    populateOvertimeDepartmentOptions();
    populateOvertimePositionOptions('');
    const opts = overtimeTimeOptions();
    const startSel = document.getElementById('ot-start');
    const endSel = document.getElementById('ot-end');
    if (startSel) startSel.innerHTML = opts;
    if (endSel) endSel.innerHTML = opts;
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('ot-date').value = today;
    updateOvertimeDepartmentButton();
    updateOvertimeDefaultTimes();
    const empInput = document.getElementById('ot-employee');
    const empHidden = document.getElementById('ot-employee-id');
    if (empInput) empInput.value = '';
    if (empHidden) empHidden.value = '';
    const banner = document.getElementById('ot-ci-banner');
    if (banner) { banner.hidden = true; banner.textContent = ''; }
    syncOvertimeDurationUI();
    const modalTitle = document.getElementById('ot-modal-title');
    const submitLabel = document.getElementById('ot-submit-label');
    const deptSel = document.getElementById('ot-department');
    const selectDeptBtn = document.getElementById('ot-select-department');

    if (!directEditId) {
      if (empInput) empInput.disabled = false;
      if (empHidden) empHidden.disabled = false;
      if (deptSel) deptSel.disabled = false;
      if (selectDeptBtn) selectDeptBtn.disabled = false;
      if (modalTitle) modalTitle.innerHTML = '<i data-lucide="clock-plus"></i> Đăng Ký Tăng Ca';
      if (submitLabel) submitLabel.innerHTML = '<i data-lucide="send"></i> Gửi Đăng Ký';
    }

    if (directEditId) {
      const ot = (state.hrOvertimes || []).find(x => x && x.id === directEditId);
      if (!ot || !overtimeIsEditableStatus(ot)) {
        overtimeDirectEditId = '';
        if (editIdInput) editIdInput.value = '';
        showToast(overtimeNormalizedStatus(ot) === 'cancelled'
          ? 'Không thể sửa đơn đã hủy.'
          : 'Trạng thái đơn không hợp lệ; không thể sửa trực tiếp.', 'error');
        return;
      }
      overtimeSelectedIds = [ot.employeeId];
      overtimeTimeManuallyChanged = true;
      ciPayPendingOt = null;
      renderOvertimeSelectedChips();
      if (empInput) {
        empInput.value = hrEmpName(ot.employeeId);
        empInput.disabled = true;
      }
      if (empHidden) {
        empHidden.value = ot.employeeId || '';
        empHidden.disabled = true;
      }
      if (deptSel) deptSel.disabled = true;
      if (selectDeptBtn) selectDeptBtn.disabled = true;
      const dateEl = document.getElementById('ot-date');
      if (dateEl) dateEl.value = ot.date || today;
      if (startSel) {
        const presetOpts = overtimeTimeOptions([ot.start, ot.end]);
        startSel.innerHTML = presetOpts;
        endSel.innerHTML = presetOpts;
        startSel.value = ot.start || '';
        endSel.value = ot.end || '';
      }
      const rs = document.getElementById('ot-reason');
      if (rs) rs.value = ot.reason || '';
      populateOvertimePositionOptions(ot.overtimePositionId || '');
      if (banner) {
        banner.hidden = false;
        banner.textContent = `Sửa trực tiếp cho ${hrEmpName(ot.employeeId)} · ${fmtDateDMY(ot.date)} — không cần yêu cầu điều chỉnh`;
      }
      if (modalTitle) modalTitle.innerHTML = '<i data-lucide="file-pen-line"></i> Sửa Đơn Tăng Ca';
      if (submitLabel) submitLabel.innerHTML = '<i data-lucide="save"></i> Lưu Sửa Đơn';
    }
    // ĐIỀN SẴN từ dòng công đang xử lý (bổ sung đơn TC — không giới hạn ngày)
    if (!directEditId && preset && preset.employeeId) {
      pickOvertimeEmployee(preset.employeeId);
      const dateEl = document.getElementById('ot-date');
      if (dateEl) dateEl.value = preset.date || today;
      overtimeTimeManuallyChanged = false;
      updateOvertimeDefaultTimes();
      if (preset.start || preset.end) {
        const presetOpts = overtimeTimeOptions([preset.start, preset.end]);
        if (startSel) startSel.innerHTML = presetOpts;
        if (endSel) endSel.innerHTML = presetOpts;
      }
      if (startSel && preset.start) startSel.value = preset.start;
      if (endSel && preset.end) endSel.value = preset.end;
      if (preset.start || preset.end) overtimeTimeManuallyChanged = true;
      const rs = document.getElementById('ot-reason');
      if (rs) rs.value = preset.reason || '';
      if (banner) {
        banner.hidden = false;
        banner.textContent = `Bổ sung đơn tăng ca cho dòng đang xử lý: ${preset.employeeName || hrEmpName(preset.employeeId)} · ${fmtDateDMY(preset.date)}`
          + (preset.gapMin ? ` — TC thực tế vượt đơn ${fmtHm(preset.gapMin)}` : '');
      }
    }
    syncOvertimeDurationUI();
    hideOvertimeEmployeeSuggestions();
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeOvertimeModal() {
    document.getElementById('modal-overtime')?.classList.remove('show');
    overtimeDirectEditId = '';
    const editIdInput = document.getElementById('ot-edit-id');
    if (editIdInput) editIdInput.value = '';
  }

  function requestOvertimeAmendment(id) {
    const ot = (state.hrOvertimes || []).find(x => x && x.id === id);
    if (!ot || !overtimeIsEditableStatus(ot)) return;
    if (canArea('ap.ot', 'approve')) {
      openOvertimeModal({ editId: ot.id });
      return;
    }
    if (!overtimeCanRequestAmendment(ot)) {
      showToast('Chỉ người gửi đơn hoặc người có quyền duyệt mới được yêu cầu điều chỉnh.', 'error');
      return;
    }
    if ((ot.amendments || []).some(a => a && a.status === 'pending')) {
      showToast('Đơn này đang có yêu cầu điều chỉnh chờ duyệt.', 'error');
      return;
    }
    const modal = document.getElementById('modal-overtime-amendment');
    const startSel = document.getElementById('ot-amend-start');
    const endSel = document.getElementById('ot-amend-end');
    if (!modal || !startSel || !endSel) return;
    const opts = `<option value="">--</option>` + hrHalfHourOptions().map(t => `<option value="${t}">${t}</option>`).join('');
    startSel.innerHTML = opts;
    endSel.innerHTML = opts;
    document.getElementById('ot-amend-request-id').value = ot.id;
    document.getElementById('ot-amend-employee').textContent = hrEmpName(ot.employeeId);
    document.getElementById('ot-amend-date').value = ot.date || '';
    startSel.value = ot.start || '';
    endSel.value = ot.end || '';
    document.getElementById('ot-amend-reason').value = ot.reason || '';
    document.getElementById('ot-amend-why').value = '';
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeOvertimeAmendmentModal() {
    document.getElementById('modal-overtime-amendment')?.classList.remove('show');
  }

  function handleOvertimeAmendmentSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('ot-amend-request-id')?.value || '';
    const ot = (state.hrOvertimes || []).find(x => x && x.id === id);
    if (!ot || !overtimeIsEditableStatus(ot)) return;
    if (!overtimeCanRequestAmendment(ot)) {
      showToast('Chỉ người gửi đơn hoặc người có quyền duyệt mới được yêu cầu điều chỉnh.', 'error');
      return;
    }
    if ((ot.amendments || []).some(a => a && a.status === 'pending')) {
      showToast('Đơn này đang có yêu cầu điều chỉnh chờ duyệt.', 'error');
      return;
    }
    const date = document.getElementById('ot-amend-date')?.value || '';
    const start = document.getElementById('ot-amend-start')?.value || '';
    const end = document.getElementById('ot-amend-end')?.value || '';
    const businessReason = (document.getElementById('ot-amend-reason')?.value || '').trim();
    const reason = (document.getElementById('ot-amend-why')?.value || '').trim();
    if (!date || !start || !end) {
      showToast('Vui lòng nhập đủ ngày và giờ dự kiến mới.', 'error');
      return;
    }
    if (!reason) {
      showToast('Bắt buộc nêu lý do điều chỉnh để người duyệt đối chiếu.', 'error');
      return;
    }
    let plannedMin = toMinT(end) - toMinT(start);
    if (plannedMin < 0) plannedMin += 1440;
    if (!plannedMin) {
      showToast('Giờ kết thúc phải khác giờ bắt đầu.', 'error');
      return;
    }
    const employeeId = ot?.employeeId || '';
    const department = overtimeDepartmentOf(ot);
    plannedMin = overtimeEffectivePlannedMin({ employeeId, date, start, end, department });
    if (!plannedMin) {
      showToast('Cấu hình ca không tạo ra giờ tăng ca hiệu lực.', 'error');
      return;
    }
    const proposed = { date, start, end, plannedMin, reason: businessReason };
    const before = overtimeSnapshot(ot);
    const beforeEffective = Object.assign({}, before, {
      plannedMin: overtimeEffectivePlannedMin({
        employeeId: ot.employeeId,
        date: ot.date,
        start: ot.start,
        end: ot.end,
        department: overtimeDepartmentOf(ot)
      })
    });
    if (JSON.stringify(beforeEffective) === JSON.stringify(Object.assign({}, beforeEffective, proposed))) {
      showToast('Nội dung điều chỉnh không có thay đổi.', 'info');
      return;
    }
    const actor = overtimeActor();
    const requestedAt = new Date().toISOString();
    const amendment = {
      id: 'otam-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      status: 'pending',
      requestedBy: actor,
      requestedAt,
      reason,
      proposed
    };
    if (!Array.isArray(ot.amendments)) ot.amendments = [];
    ot.amendments.push(amendment);
    ot.updatedAt = requestedAt;
    appendOvertimeAudit(ot, 'amendment_requested', before, Object.assign({}, before, proposed), reason);
    saveHrData(['hrOvertimes']);
    closeOvertimeAmendmentModal();
    renderHrView();
    showToast('Đã gửi yêu cầu điều chỉnh tăng ca; dữ liệu gốc được giữ nguyên cho tới khi duyệt.', 'success');
  }

  function handleOvertimeSubmit(e) {
    e.preventDefault();
    const directEditId = overtimeDirectEditId || document.getElementById('ot-edit-id')?.value || '';
    if (directEditId) {
      if (!canArea('ap.ot', 'approve')) {
        showToast('Chỉ Admin & Ban Quản Lý mới được sửa trực tiếp đơn tăng ca.', 'error');
        return;
      }
      const ot = (state.hrOvertimes || []).find(x => x && x.id === directEditId);
      if (!ot || !overtimeIsEditableStatus(ot)) {
        overtimeDirectEditId = '';
        const editIdInput = document.getElementById('ot-edit-id');
        if (editIdInput) editIdInput.value = '';
        showToast(overtimeNormalizedStatus(ot) === 'cancelled'
          ? 'Không thể sửa đơn đã hủy.'
          : 'Trạng thái đơn không hợp lệ; không thể sửa trực tiếp.', 'error');
        return;
      }
      if (overtimeSubmitInFlight) return;

      const date = document.getElementById('ot-date')?.value || '';
      const start = document.getElementById('ot-start')?.value || '';
      const end = document.getElementById('ot-end')?.value || '';
      const reason = (document.getElementById('ot-reason')?.value || '').trim();
      if (!date) { showToast('Vui lòng chọn ngày tăng ca!', 'error'); return; }
      if (!start || !end) { showToast('Vui lòng chọn giờ tăng ca dự kiến (từ → đến)!', 'error'); return; }

      let plannedMin = toMinT(end) - toMinT(start);
      if (plannedMin < 0) plannedMin += 1440;
      if (plannedMin === 0) { showToast('Giờ kết thúc phải khác giờ bắt đầu!', 'error'); return; }
      const employeeId = ot.employeeId || '';
      plannedMin = overtimeEffectivePlannedMin({
        employeeId,
        date,
        start,
        end,
        department: overtimeDepartmentOf(ot)
      });
      if (!plannedMin) {
        showToast('Cấu hình ca không tạo ra giờ tăng ca hiệu lực.', 'error');
        return;
      }

      const before = overtimeSnapshot(ot);
      const positionFields = overtimePositionFieldsFromModal();
      const afterFields = { date, start, end, plannedMin, reason, ...positionFields };
      const after = Object.assign({}, before, afterFields);
      if (JSON.stringify(before) === JSON.stringify(after)) {
        showToast('Nội dung đơn không có thay đổi.', 'info');
        return;
      }

      overtimeSubmitInFlight = true;
      try {
        const oldEmployeeId = before.employeeId || ot.employeeId || '';
        const oldDate = before.date || ot.date || '';
        const status = overtimeNormalizedStatus(ot);
        let restored = 0;
        let assignmentChanged = false;

        Object.assign(ot, afterFields);
        const editedAt = new Date().toISOString();
        ot.updatedAt = editedAt;
        const actor = overtimeActor();
        (ot.amendments || []).filter(a => a && a.status === 'pending').forEach(a => {
          a.status = 'rejected';
          a.reviewedBy = actor;
          a.reviewedAt = editedAt;
          a.reviewReason = 'Đơn tăng ca đã được Ban lãnh đạo sửa trực tiếp.';
        });
        appendOvertimeAudit(ot, 'amendment_direct', before, overtimeSnapshot(ot),
          'Admin/Ban lãnh đạo sửa trực tiếp đơn tăng ca.');

        let payChanged = false;
        let pendingSyncProposal = null;
        if (status === 'approved') {
          restored = overtimeRestoreAssignment({
            id: ot.id,
            employeeId: oldEmployeeId,
            date: oldDate
          });
          const proposal = overtimeAssignmentProposal(ot);
          if (proposal && (proposal.type === 'update' || proposal.type === 'create')) {
            const applied = applyOvertimeAssignmentSync(ot);
            assignmentChanged = applied.ok;
            if (!applied.ok && applied.reason === 'conflict') {
              pendingSyncProposal = applied.proposal || proposal;
            }
          } else if (proposal && proposal.type === 'conflict') {
            pendingSyncProposal = proposal;
          } else if (proposal && proposal.type === 'none') {
            pendingSyncProposal = proposal;
          }
        }

        const oldPayOt = {
          id: ot.id,
          employeeId: oldEmployeeId,
          date: oldDate
        };
        if (oldDate !== date) {
          if (status === 'approved' || status === 'pending') {
            paySyncOtRejected(oldPayOt, 'Đơn tăng ca đã được sửa sang ngày khác.', true);
            payChanged = true;
          }
        }
        let payRow = payRowOf(employeeId, date);
        if (status === 'approved') {
          if (!payRow || payRow.action !== 'add_ot' || payRow.otId !== ot.id) {
            payChanged = payMarkAddOt(employeeId, date, ot.id, reason) || payChanged;
            payRow = payRowOf(employeeId, date);
          }
          paySyncOtApproved(ot, true);
          payChanged = !!payRow || payChanged;
        } else if (status === 'pending') {
          if (oldDate !== date) {
            payChanged = payMarkAddOt(employeeId, date, ot.id, reason) || payChanged;
            payRow = payRowOf(employeeId, date);
          }
          if (payRow && payRow.action === 'add_ot' && payRow.otId === ot.id) {
            payRow.reason = reason;
            payRow.note = reason;
            payRow.updatedAt = editedAt;
            payRow.version = (Number(payRow.version) || 0) + 1;
            payChanged = true;
          }
        }

        const saveDomains = ['hrOvertimes'];
        if (restored > 0 || assignmentChanged) saveDomains.push('hrAssignments');
        if (payChanged) saveDomains.push('hrPayRows');
        saveHrData(saveDomains);
        closeOvertimeModal();
        renderHrView();
        if (pendingSyncProposal) openOvertimeSyncModal(ot, pendingSyncProposal);
        showToast(`Đã lưu sửa đơn trực tiếp cho ${hrEmpName(employeeId)} (${fmtHour(start)} → ${fmtHour(end)} · ${fmtHm(plannedMin)}).`, 'success');
      } finally {
        overtimeSubmitInFlight = false;
      }
      return;
    }

    // Người có quyền CHỐT CÔNG được gửi đơn bổ sung dù không có quyền sửa tab NS
    if (!canPayLock() && !requireEditPermission()) return;
    if (overtimeSubmitInFlight) return;
    const empInput = (document.getElementById('ot-employee')?.value || '').trim();
    let fallbackEmployeeId = document.getElementById('ot-employee-id')?.value || '';
    if (!fallbackEmployeeId && empInput) {
      const exact = (state.hrEmployees || []).filter(x =>
        (x.status || 'active') !== 'quit' && x.name.toLowerCase() === empInput.toLowerCase());
      if (exact.length === 1) fallbackEmployeeId = exact[0].id;
    }
    const employeeIds = overtimeSelectedEmployeeIds();
    if (fallbackEmployeeId && !employeeIds.includes(fallbackEmployeeId)) employeeIds.unshift(fallbackEmployeeId);
    if (!employeeIds.length) { showToast('Vui lòng chọn ít nhất một nhân viên từ danh sách gợi ý!', 'error'); return; }
    const date = document.getElementById('ot-date')?.value || '';
    const start = document.getElementById('ot-start')?.value || '';
    const end = document.getElementById('ot-end')?.value || '';
    const reason = (document.getElementById('ot-reason')?.value || '').trim();
    if (!date) { showToast('Vui lòng chọn ngày tăng ca!', 'error'); return; }
    if (!start || !end) { showToast('Vui lòng chọn giờ tăng ca dự kiến (từ → đến)!', 'error'); return; }
    if (!reason) { showToast('Vui lòng nêu lý do đăng ký tăng ca!', 'error'); return; }
    let plannedMin = toMinT(end) - toMinT(start);
    if (plannedMin < 0) plannedMin += 1440; // làm qua nửa đêm
    if (plannedMin === 0) { showToast('Giờ kết thúc phải khác giờ bắt đầu!', 'error'); return; }

    overtimeSubmitInFlight = true;
    try {
      const createdAt = new Date().toISOString();
      let linkedCount = 0;
      let effectivePlannedTotal = 0;
      employeeIds.forEach((employeeId, index) => {
        const linked = !!(ciPayPendingOt && ciPayPendingOt.employeeId === employeeId && ciPayPendingOt.date === date);
        const otId = `ot-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
        const department = hrEmpDept(employeeId);
        const effectivePlannedMin = overtimeEffectivePlannedMin({ employeeId, date, start, end, department });
        effectivePlannedTotal += effectivePlannedMin;
        const positionFields = overtimePositionFieldsFromModal();
        const ot = {
          id: otId,
          employeeId, date, start, end,
          overtimePositionId: positionFields.overtimePositionId,
          overtimePositionName: positionFields.overtimePositionName,
          plannedMin: effectivePlannedMin,
          reason,
          status: 'pending',
          autoFromCi: linked,
          createdAt,
          updatedAt: createdAt,
          createdBy: overtimeActor(),
          auditTrail: []
        };
        appendOvertimeAudit(ot, 'submitted', null, overtimeSnapshot(ot), reason);
        state.hrOvertimes.push(ot);
        if (linked) {
          linkedCount++;
          payMarkAddOt(employeeId, date, otId, reason || 'Bổ sung đơn TC từ bảng đối chiếu');
        }
      });
      saveHrData(['hrOvertimes']);
      ciPayPendingOt = null;
      closeOvertimeModal();
      renderHrView();
      showToast(`Đã gửi ${employeeIds.length} đơn tăng ca ${fmtHour(start)} → ${fmtHour(end)} (${fmtHm(effectivePlannedTotal)}) — chờ duyệt${linkedCount ? ' (' + linkedCount + ' đơn đã gắn dòng công)' : ''}`, 'success');
    } finally {
      overtimeSubmitInFlight = false;
    }
  }
  // Duyệt / không duyệt / hủy đăng ký tăng ca — chỉ Admin & Ban Quản Lý.
  function approveOvertime(id) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được duyệt đăng ký tăng ca!', 'error');
      return;
    }
    const o = (state.hrOvertimes || []).find(x => x.id === id);
    if (!o || overtimeNormalizedStatus(o) !== 'pending') return;
    const actor = overtimeActor();
    if (!overtimeCanProcessOvertimeActor(o.createdBy, actor)) {
      showToast('Người tạo đơn không được tự duyệt đơn của mình.', 'error');
      return;
    }
    const before = overtimeSnapshot(o);
    o.status = 'approved';
    o.approvedBy = actor.name;
    o.approvedByEmail = actor.email;
    o.approvedAt = new Date().toISOString();
    o.updatedAt = o.approvedAt;
    appendOvertimeAudit(o, 'approved', before, overtimeSnapshot(o), '');
    saveHrData(['hrOvertimes']);
    // Dòng công đang chờ "Bổ sung đơn TC" → tự chốt nếu TC đã được phủ đủ
    paySyncOtApproved(o);
    // Tự động xếp vị trí / điền giờ kết thúc khi duyệt (không cần xác nhận thêm);
    // chỉ mở modal khi xung đột hoặc chưa xác định được phân công.
    const proposal = overtimeAssignmentProposal(o);
    let autoApplied = null;
    if (proposal && (proposal.type === 'update' || proposal.type === 'create')) {
      autoApplied = applyOvertimeAssignmentSync(o);
      if (autoApplied.ok) saveHrData(['hrAssignments', 'hrAttendance']);
    }
    renderHrView();
    if (proposal && (!autoApplied || !autoApplied.ok)) {
      openOvertimeSyncModal(o, autoApplied && autoApplied.proposal ? autoApplied.proposal : proposal);
      showToast('Đã duyệt đơn TC. Chưa đồng bộ được giờ kết thúc — xem chi tiết.', 'info');
      return;
    }
    const act = overtimeActualMin(o);
    showToast(`Đã ĐỒNG Ý tăng ca của ${hrEmpName(o.employeeId)} (${overtimePlannedText(o)}${act > 0 ? ` · thực tế TC ${fmtHm(act)}` : ''})`, 'success');
  }

  function rejectOvertime(id) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được duyệt đăng ký tăng ca!', 'error');
      return;
    }
    const o = (state.hrOvertimes || []).find(x => x.id === id);
    if (!o || overtimeNormalizedStatus(o) !== 'pending') return;
    const actor = overtimeActor();
    if (!overtimeCanProcessOvertimeActor(o.createdBy, actor)) {
      showToast('Người tạo đơn không được tự từ chối đơn của mình.', 'error');
      return;
    }
    const reviewReason = String(window.prompt('Nhập lý do từ chối đăng ký tăng ca:') || '').trim();
    if (!reviewReason) {
      showToast('Cần ghi lý do từ chối để lưu vết kiểm tra.', 'error');
      return;
    }
    const before = overtimeSnapshot(o);
    o.status = 'rejected';
    o.approvedBy = actor.name;
    o.approvedByEmail = actor.email;
    o.approvedAt = new Date().toISOString();
    o.reviewReason = reviewReason;
    o.updatedAt = o.approvedAt;
    appendOvertimeAudit(o, 'rejected', before, overtimeSnapshot(o), reviewReason);
    saveHrData(['hrOvertimes']);
    // Dòng công chờ đơn TC này → chuyển "Bị từ chối" để người xử lý biết
    paySyncOtRejected(o, 'Đơn tăng ca bị Ban lãnh đạo từ chối');
    renderHrView();
    showToast(`Đã KHÔNG duyệt đăng ký tăng ca của ${hrEmpName(o.employeeId)}`, 'info');
  }

  function overtimeBulkPendingRows(date, department, encodedIds) {
    const targetDate = overtimeDecodedValue(date);
    const targetDepartment = overtimeDecodedValue(department);
    let targetIds = null;
    if (encodedIds) {
      targetIds = new Set();
      try {
        const decodedIds = decodeURIComponent(String(encodedIds));
        const ids = decodedIds.split(',').map(id => String(id || '').trim()).filter(Boolean);
        ids.forEach(id => targetIds.add(id));
      } catch (_) {}
    }
    return {
      targetDate,
      targetDepartment,
      pendingInGroup: (state.hrOvertimes || []).filter(o => o
        && String(o.date || '') === targetDate
        && overtimeDepartmentOf(o) === targetDepartment
        && overtimeNormalizedStatus(o) === 'pending'
        && (!targetIds || targetIds.has(String(o.id || ''))))
    };
  }

  function bulkApproveOvertimes(date, department, encodedIds) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được duyệt đăng ký tăng ca!', 'error');
      return;
    }
    const { targetDate, targetDepartment, pendingInGroup } = overtimeBulkPendingRows(date, department, encodedIds);
    const actor = overtimeActor();
    const eligiblePending = pendingInGroup.filter(o => overtimeCanProcessOvertimeActor(o.createdBy, actor));
    if (!eligiblePending.length) {
      showToast('Không có đơn chờ duyệt đủ điều kiện trong nhóm.', 'info');
      return;
    }
    const skippedCount = pendingInGroup.length - eligiblePending.length;
    const confirmText = `Xác nhận duyệt Đồng ý cho đúng ${eligiblePending.length} đơn tăng ca chờ duyệt`
      + ` — ${fmtDateDMY(targetDate)}, ${targetDepartment}${skippedCount ? `; bỏ qua ${skippedCount} đơn do người tạo trùng người duyệt` : ''}?`;
    if (!window.confirm(confirmText)) return;
    const now = new Date().toISOString();
    eligiblePending.forEach(o => {
      const before = overtimeSnapshot(o);
      o.status = 'approved';
      o.approvedBy = actor.name;
      o.approvedByEmail = actor.email;
      o.approvedAt = now;
      o.updatedAt = now;
      appendOvertimeAudit(o, 'approved', before, overtimeSnapshot(o), '');
      paySyncOtApproved(o, true);
    });
    saveHrData(['hrOvertimes', 'hrPayRows']);

    // Sau khi duyệt, đồng bộ giờ kết thúc duy nhất cho từng nhân viên/ngày.
    // Chỉ chọn đơn có giờ kết thúc tuyệt đối lớn nhất trong nhóm để tránh ghi đè hai lần.
    const assignmentSyncGroups = new Map();
    eligiblePending.forEach(o => {
      if (!o || !o.employeeId || !o.date || !o.end) return;
      const key = String(o.employeeId) + '\u0000' + String(o.date);
      const parseClock = value => {
        const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
        if (!match) return null;
        const hh = Number(match[1]);
        const mm = Number(match[2]);
        if (hh >= 24 || mm >= 60) return null;
        return hh * 60 + mm;
      };
      const startMin = parseClock(o.start);
      const endMin = parseClock(o.end);
      if (endMin === null) return;
      const absoluteEndMin = startMin !== null && endMin < startMin ? endMin + 1440 : endMin;
      const current = assignmentSyncGroups.get(key);
      if (!current || absoluteEndMin > current.absoluteEndMin) {
        assignmentSyncGroups.set(key, { overtime: o, absoluteEndMin });
      }
    });

    let assignmentAppliedCount = 0;
    let conflictCount = 0;
    let noAssignmentCount = 0;
    assignmentSyncGroups.forEach(({ overtime: latestOt }) => {
      const proposal = overtimeAssignmentProposal(latestOt);
      if (!proposal) return;
      if (proposal.type === 'conflict') {
        conflictCount++;
        return;
      }
      if (proposal.type === 'none') {
        noAssignmentCount++;
        return;
      }
      if (proposal.type !== 'update' && proposal.type !== 'create') return;
      const applied = applyOvertimeAssignmentSync(latestOt);
      if (applied.ok) {
        assignmentAppliedCount++;
      } else if (applied.reason === 'conflict') {
        conflictCount++;
      } else if (applied.reason === 'no_assignment') {
        noAssignmentCount++;
      }
    });
    if (assignmentAppliedCount > 0) {
      saveHrData(['hrAssignments', 'hrAttendance']);
    }

    renderHrView();
    const syncSkippedCount = conflictCount + noAssignmentCount;
    showToast(`Đã duyệt hàng loạt ${eligiblePending.length} đơn${skippedCount ? `; bỏ qua ${skippedCount} đơn cùng người tạo/người duyệt` : ''}${syncSkippedCount ? `; bỏ qua ${syncSkippedCount} phân công do chưa có phân công/xung đột` : ''}.`, 'success');
    return {
      ok: true,
      confirmed: true,
      approvedCount: eligiblePending.length,
      skippedCount,
      assignmentAppliedCount,
      conflictCount,
      noAssignmentCount,
      syncSkippedCount
    };
  }

  function bulkRejectOvertimes(date, department, encodedIds) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được duyệt đăng ký tăng ca!', 'error');
      return;
    }
    const { targetDate, targetDepartment, pendingInGroup } = overtimeBulkPendingRows(date, department, encodedIds);
    const actor = overtimeActor();
    const eligiblePending = pendingInGroup.filter(o => overtimeCanProcessOvertimeActor(o.createdBy, actor));
    if (!eligiblePending.length) {
      showToast('Không có đơn chờ duyệt đủ điều kiện trong nhóm.', 'info');
      return;
    }
    const skippedCount = pendingInGroup.length - eligiblePending.length;
    const confirmText = `Xác nhận từ chối đúng ${eligiblePending.length} đơn tăng ca chờ duyệt`
      + ` — ${fmtDateDMY(targetDate)}, ${targetDepartment}${skippedCount ? `; bỏ qua ${skippedCount} đơn do người tạo trùng người duyệt` : ''}?`;
    if (!window.confirm(confirmText)) return;
    const reviewReason = String(window.prompt('Nhập một lý do dùng chung để từ chối các đơn trong nhóm:') || '').trim();
    if (!reviewReason) {
      showToast('Cần ghi lý do chung để từ chối hàng loạt.', 'error');
      return;
    }
    const now = new Date().toISOString();
    eligiblePending.forEach(o => {
      const before = overtimeSnapshot(o);
      o.status = 'rejected';
      o.approvedBy = actor.name;
      o.approvedByEmail = actor.email;
      o.approvedAt = now;
      o.reviewReason = reviewReason;
      o.updatedAt = now;
      appendOvertimeAudit(o, 'rejected', before, overtimeSnapshot(o), reviewReason);
      paySyncOtRejected(o, reviewReason, true);
    });
    saveHrData(['hrOvertimes', 'hrPayRows']);
    renderHrView();
    showToast(`Đã từ chối hàng loạt ${eligiblePending.length} đơn${skippedCount ? `; bỏ qua ${skippedCount} đơn cùng người tạo/người duyệt` : ''}.`, 'info');
  }

  function cancelOvertime(id) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được hủy đăng ký tăng ca!', 'error');
      return;
    }
    const o = (state.hrOvertimes || []).find(x => x.id === id);
    if (!o || !overtimeIsEditableStatus(o)) return;
    let reason;
    if (state.currentUser && state.currentUser.role === 'admin') {
      reason = 'Hủy trực tiếp bởi Quản trị viên';
    } else {
      reason = String(window.prompt('Nhập lý do hủy đơn tăng ca (bản ghi sẽ được giữ lại):') || '').trim();
      if (!reason) {
        showToast('Cần ghi lý do hủy; đơn chưa bị thay đổi.', 'error');
        return;
      }
    }
    const before = overtimeSnapshot(o);
    const actor = overtimeActor();
    const at = new Date().toISOString();
    o.status = 'cancelled';
    o.cancelledBy = actor;
    o.cancelledAt = at;
    o.updatedAt = at;
    (o.amendments || []).filter(a => a && a.status === 'pending').forEach(a => {
      a.status = 'rejected';
      a.reviewedBy = actor;
      a.reviewedAt = at;
      a.reviewReason = 'Đơn tăng ca đã được hủy.';
    });
    // Khôi phục assignment cũ do overtimeId này sở hữu khi hủy đơn
    const restored = overtimeRestoreAssignment(o);
    appendOvertimeAudit(o, 'cancelled', before, overtimeSnapshot(o), reason);
    if (restored > 0) saveHrData(['hrAssignments', 'hrOvertimes', 'hrAttendance']);
    else saveHrData(['hrOvertimes']);
    renderHrView();
    showToast('Đã hủy đơn tăng ca; bản ghi và lịch sử được giữ lại.', 'info');
  }

  function overtimePayRowsForId(id) {
    const overtimeId = String(id || '').trim();
    return (state.hrPayRows || []).filter(row =>
      row && String(row.otId || '') === overtimeId);
  }

  function deleteOvertimeRecordInternal(ot, saveAfterDelete) {
    if (!ot || !ot.id) return { ok: false, reason: 'not_found' };
    const status = overtimeNormalizedStatus(ot);
    if (status !== 'rejected' && status !== 'cancelled') {
      return { ok: false, reason: 'status', status };
    }
    const id = String(ot.id);
    const assignmentResetCount = overtimeResetAssignmentsToShiftEnd(ot);
    const payRows = overtimePayRowsForId(id);
    if (payRows.length) {
      trackDeleted('hrPayRows', payRows.map(row => row.id).filter(Boolean));
      state.hrPayRows = (state.hrPayRows || []).filter(row => !(row && String(row.otId || '') === id));
    }
    trackDeleted('hrOvertimes', id);
    state.hrOvertimes = (state.hrOvertimes || []).filter(row => String(row?.id || '') !== id);
    if (saveAfterDelete !== false) saveHrData(['hrOvertimes', 'hrAssignments', 'hrAttendance', 'hrPayRows']);
    return {
      ok: true,
      deletedId: id,
      assignmentResetCount,
      payRowDeletedCount: payRows.length
    };
  }

  function deleteOvertimeRecord(id) {
    if (!state.currentUser || String(state.currentUser.role || '').trim().toLowerCase() !== 'admin') {
      showToast('Chỉ Admin mới được xóa đơn khỏi lịch sử.', 'error');
      return { ok: false, reason: 'permission' };
    }
    const ot = (state.hrOvertimes || []).find(row => String(row?.id || '') === String(id || ''));
    if (!ot) return { ok: false, reason: 'not_found' };
    const status = overtimeNormalizedStatus(ot);
    if (status !== 'rejected' && status !== 'cancelled') {
      showToast('Chỉ được xóa đơn đã Không đồng ý hoặc Đã hủy.', 'info');
      return { ok: false, reason: 'status', status };
    }
    const confirmText = `Xác nhận xóa vĩnh viễn đơn tăng ca ${ot.id} — ${hrEmpName(ot.employeeId)} · ${fmtDateDMY(ot.date)} khỏi lịch sử?`;
    if (!window.confirm(confirmText)) return { ok: false, reason: 'cancelled_by_confirm', confirmed: false };
    const result = deleteOvertimeRecordInternal(ot, false);
    if (!result.ok) return result;
    saveHrData(['hrOvertimes', 'hrAssignments', 'hrAttendance', 'hrPayRows']);
    renderHrView();
    showToast('Đã xóa đơn khỏi lịch sử và khôi phục phân công về mốc hết ca.', 'success');
    return Object.assign({ confirmed: true }, result);
  }

  function overtimeBulkHistoryRows(date, department, encodedIds) {
    const targetDate = overtimeDecodedValue(date);
    const targetDepartment = overtimeDecodedValue(department);
    let targetIds = null;
    if (encodedIds) {
      targetIds = new Set();
      try {
        decodeURIComponent(String(encodedIds)).split(',').forEach(id => {
          const trimmed = String(id || '').trim();
          if (trimmed) targetIds.add(trimmed);
        });
      } catch (_) {}
    }
    const eligible = (state.hrOvertimes || []).filter(o =>
      o
      && String(o.date || '') === targetDate
      && overtimeDepartmentOf(o) === targetDepartment
      && (overtimeNormalizedStatus(o) === 'rejected' || overtimeNormalizedStatus(o) === 'cancelled')
      && (!targetIds || targetIds.has(String(o.id || ''))));
    const inScope = (state.hrOvertimes || []).filter(o =>
      o
      && String(o.date || '') === targetDate
      && overtimeDepartmentOf(o) === targetDepartment
      && (!targetIds || targetIds.has(String(o.id || ''))));
    const skippedCount = inScope.filter(o =>
      overtimeNormalizedStatus(o) === 'pending'
      || overtimeNormalizedStatus(o) === 'approved').length;
    return { targetDate, targetDepartment, eligible, skippedCount };
  }

  function bulkDeleteOvertimes(date, department, encodedIds) {
    if (!state.currentUser || String(state.currentUser.role || '').trim().toLowerCase() !== 'admin') {
      showToast('Chỉ Admin mới được xóa lịch sử tăng ca hàng loạt.', 'error');
      return { ok: false, reason: 'permission' };
    }
    const { targetDate, targetDepartment, eligible, skippedCount } = overtimeBulkHistoryRows(date, department, encodedIds);
    if (!eligible.length) {
      showToast('Không có đơn Không đồng ý/Đã hủy đủ điều kiện trong nhóm.', 'info');
      return { ok: true, confirmed: false, deletedCount: 0, skippedCount };
    }
    const confirmText = `Xác nhận xóa vĩnh viễn ${eligible.length} đơn Không đồng ý/Đã hủy`
      + ` — ${fmtDateDMY(targetDate)}, ${targetDepartment} khỏi lịch sử?`;
    if (!window.confirm(confirmText)) return { ok: false, reason: 'cancelled_by_confirm', confirmed: false };

    let assignmentResetCount = 0;
    let payRowDeletedCount = 0;
    const deletedIds = [];
    eligible.forEach(ot => {
      const result = deleteOvertimeRecordInternal(ot, false);
      if (result.ok) {
        deletedIds.push(result.deletedId);
        assignmentResetCount += result.assignmentResetCount || 0;
        payRowDeletedCount += result.payRowDeletedCount || 0;
      }
    });
    saveHrData(['hrOvertimes', 'hrAssignments', 'hrAttendance', 'hrPayRows']);
    renderHrView();
    showToast(`Đã xóa hàng loạt ${deletedIds.length} đơn khỏi lịch sử; đơn chờ duyệt/đã duyệt được giữ nguyên.`, 'success');
    return {
      ok: true,
      confirmed: true,
      deletedCount: deletedIds.length,
      deletedIds,
      assignmentResetCount,
      payRowDeletedCount,
      skippedCount
    };
  }

  function deleteOvertime(id) {
    return cancelOvertime(id);
  }

  function approveOvertimeAmendment(id, amendmentId) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được duyệt điều chỉnh tăng ca!', 'error');
      return;
    }
    const ot = (state.hrOvertimes || []).find(x => x && x.id === id);
    const amendment = ot && (ot.amendments || []).find(a => a && a.id === amendmentId);
    if (!ot || !overtimeIsEditableStatus(ot) || !amendment || amendment.status !== 'pending') return;
    const actor = overtimeActor();
    if (!overtimeCanProcessOvertimeActor(amendment.requestedBy, actor)) {
      showToast('Người yêu cầu điều chỉnh không được tự duyệt yêu cầu của mình.', 'error');
      return;
    }
    const before = overtimeSnapshot(ot);
    // Khôi phục trên ngày/người của đơn gốc; ot.date có thể đổi sau khi duyệt điều chỉnh.
    const restoreTarget = {
      ...ot,
      employeeId: before.employeeId,
      date: before.date
    };
    const restored = overtimeRestoreAssignment(restoreTarget);
    Object.assign(ot, amendment.proposed);
    amendment.status = 'approved';
    amendment.reviewedBy = actor;
    amendment.reviewedAt = new Date().toISOString();
    ot.updatedAt = amendment.reviewedAt;
    appendOvertimeAudit(ot, 'amendment_approved', before, overtimeSnapshot(ot), amendment.reason);
    // Tự động xếp vị trí / điền giờ kết thúc khi duyệt điều chỉnh; chỉ mở modal
    // khi xung đột hoặc chưa xác định được phân công.
    const proposal = overtimeAssignmentProposal(ot);
    let autoApplied = null;
    if (proposal && (proposal.type === 'update' || proposal.type === 'create')) {
      autoApplied = applyOvertimeAssignmentSync(ot);
    }
    if (restored > 0 || (autoApplied && autoApplied.ok)) saveHrData(['hrAssignments', 'hrAttendance']);
    saveHrData(['hrOvertimes']);
    renderHrView();
    if (proposal && (!autoApplied || !autoApplied.ok)) {
      openOvertimeSyncModal(ot, autoApplied && autoApplied.proposal ? autoApplied.proposal : proposal);
      showToast('Đã duyệt điều chỉnh TC. Chưa đồng bộ được giờ kết thúc — xem chi tiết.', 'info');
      return;
    }
    showToast('Đã duyệt yêu cầu điều chỉnh; bản gốc vẫn còn trong nhật ký.', 'success');
  }

  function rejectOvertimeAmendment(id, amendmentId) {
    if (!canArea('ap.ot', 'approve')) {
      showToast('Chỉ Admin & Ban Quản Lý mới được từ chối điều chỉnh tăng ca!', 'error');
      return;
    }
    const ot = (state.hrOvertimes || []).find(x => x && x.id === id);
    const amendment = ot && (ot.amendments || []).find(a => a && a.id === amendmentId);
    if (!ot || !overtimeIsEditableStatus(ot) || !amendment || amendment.status !== 'pending') return;
    const actor = overtimeActor();
    if (!overtimeCanProcessOvertimeActor(amendment.requestedBy, actor)) {
      showToast('Người yêu cầu điều chỉnh không được tự xử lý yêu cầu của mình.', 'error');
      return;
    }
    const reason = String(window.prompt('Nhập lý do từ chối yêu cầu điều chỉnh:') || '').trim();
    if (!reason) {
      showToast('Cần ghi lý do từ chối để lưu vết kiểm tra.', 'error');
      return;
    }
    const before = overtimeSnapshot(ot);
    amendment.status = 'rejected';
    amendment.reviewedBy = actor;
    amendment.reviewedAt = new Date().toISOString();
    amendment.reviewReason = reason;
    ot.updatedAt = amendment.reviewedAt;
    appendOvertimeAudit(ot, 'amendment_rejected', before, overtimeSnapshot(ot), reason);
    saveHrData(['hrOvertimes']);
    renderHrView();
    showToast('Đã từ chối yêu cầu điều chỉnh; dữ liệu gốc được giữ nguyên.', 'info');
  }
  function resetOvertimeSelection() {
    overtimeSelectedIds = [];
    renderOvertimeSelectedChips();
  }

  return {
    overtimeActualMin,
    overtimeEffectivePlannedMin,
    overtimePlannedText,
    overtimeNormalizedStatus,
    overtimeIsEditableStatus,
    overtimeCanRequestAmendment,
    overtimeCanProcessOvertimeActor,
    overtimeAssignmentProposal,
    overtimeAssignmentCreateProposal,
    hrDedupeOvertimeAssignments,
    overtimeRestoreAssignment,
    overtimeResetAssignmentsToShiftEnd,
    applyOvertimeAssignmentSync,
    applyOvertimeSyncFromModal,
    openOvertimeSyncModal,
    closeOvertimeSyncModal,
    hrAssignmentWorktimeOf,
    renderHrOvertimesTable,
    openOvertimeModal,
    closeOvertimeModal,
    closeOvertimeAmendmentModal,
    handleOvertimeSubmit,
    handleOvertimeAmendmentSubmit,
    approveOvertime,
    rejectOvertime,
    bulkApproveOvertimes,
    bulkRejectOvertimes,
    deleteOvertimeRecord,
    bulkDeleteOvertimes,
    toggleHrOvertimeDepartmentDetails,
    hrOvertimeCalState,
    hrOvertimeSetView,
    hrOvertimeCalSetMonth,
    hrOvertimeCalShiftMonth,
    hrOvertimeCalGoToday,
    hrOvertimeCalOpenDay,
    hrOvertimeCalCloseDay,
    deleteOvertime,
    cancelOvertime,
    requestOvertimeAmendment,
    approveOvertimeAmendment,
    rejectOvertimeAmendment,
    overtimeDepartmentEmployeeSuggestions,
    renderOvertimeEmployeeSuggestions,
    pickOvertimeEmployee,
    handleOvertimeEmployeeKeydown,
    hideOvertimeEmployeeSuggestions,
    overtimeSelectedEmployeeIds,
    removeOvertimeSelectedEmployee,
    syncOvertimeDurationUI,
    overtimeDurationText,
    applyOvertimeQuickTime,
    applyOvertimeReason,
    markOvertimeTimeManual,
    updateOvertimeDefaultTimes,
    updateOvertimeDepartmentButton,
    selectOvertimeDepartmentEmployees,
    populateOvertimeDepartmentOptions,
    populateOvertimePositionOptions,
    overtimeClockFromAbsMin,
    overtimeShiftEndFor,
    overtimeDefaultTimeFor,
    toMinT,
    resetOvertimeSelection
  };
}
