  // ═══ HELPERS: OVERTIME ASSIGNMENT SYNC ═══
  // Tạo đề xuất gán giờ kết thúc từ đơn tăng ca (KHÔNG ghi ngay — chỉ trả về proposal)
  function overtimeAssignmentProposal(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.end) return null;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a && a.employeeId === ot.employeeId);
    if (!assignments.length) return { type: 'none', employeeId: ot.employeeId, date: ot.date, proposedEnd: ot.end, overtimeId: ot.id };
    const schedule = hrAssignmentScheduleOf(assignments);
    const sorted = assignments.slice().sort((a, b) => hrAssignmentStartMin(a) - hrAssignmentStartMin(b));
    const last = sorted[sorted.length - 1];
    const lastEnd = schedule.endById.get(last.id) || '';
    const ownedBySameOt = last.overtimeId === ot.id;
    const canOverwrite = !lastEnd || ownedBySameOt;
    if (!canOverwrite) {
      return { type: 'conflict', employeeId: ot.employeeId, date: ot.date, assignmentId: last.id, currentEnd: lastEnd, currentEndSource: last.endSource || 'manual', proposedEnd: ot.end, overtimeId: ot.id };
    }
    return { type: 'update', employeeId: ot.employeeId, date: ot.date, assignmentId: last.id, currentEnd: lastEnd, currentEndSource: last.endSource || 'manual', proposedEnd: ot.end, overtimeId: ot.id };
  }

  // Khôi phục các trường do overtimeId sở hữu (hủy/điều chỉnh trước khi áp dụng proposal mới)
  function overtimeRestoreAssignment(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.id) return 0;
    const assignments = hrAssignmentsOf(ot.date).filter(a => a && a.employeeId === ot.employeeId && a.overtimeId === ot.id);
    let restored = 0;
    const now = new Date().toISOString();
    assignments.forEach(a => {
      let changed = false;
      if (a.overtimeEndOriginal !== undefined && a.end !== a.overtimeEndOriginal) {
        a.end = a.overtimeEndOriginal;
        changed = true;
      }
      if (a.overtimeEndSourceOriginal !== undefined && a.endSource !== a.overtimeEndSourceOriginal) {
        a.endSource = a.overtimeEndSourceOriginal;
        changed = true;
      }
      if (changed) {
        a.updatedAt = now;
        restored++;
      }
    });
    return restored;
  }

  // Áp dụng proposal: chỉ cập nhật assignment cuối cùng của employee/date nếu end trống hoặc đã thuộc overtimeId này
  // Không bao giờ ghi đè endSource machine/manual. Lưu endSource='overtime', overtimeId, overtimeEndOriginal/endSourceOriginal.
  function applyOvertimeAssignmentSync(ot) {
    if (!ot || !ot.employeeId || !ot.date || !ot.end || !ot.id) return { ok: false, reason: 'invalid_ot' };
    const proposal = overtimeAssignmentProposal(ot);
    if (!proposal) return { ok: false, reason: 'no_proposal' };
    if (proposal.type === 'conflict') return { ok: false, reason: 'conflict', proposal };
    if (proposal.type === 'none') {
      // Không có assignment nào — không tự tạo mới, trả về để UI quyết định
      return { ok: false, reason: 'no_assignment', proposal };
    }
    // type === 'update'
    const a = (state.hrAssignments || []).find(x => x.id === proposal.assignmentId);
    if (!a) return { ok: false, reason: 'assignment_not_found' };
    const now = new Date().toISOString();
    // Lưu giá trị gốc trước khi ghi đè (chỉ lần đầu overtimeId này chạm vào assignment này)
    if (a.overtimeEndOriginal === undefined) a.overtimeEndOriginal = a.end || '';
    if (a.overtimeEndSourceOriginal === undefined) a.overtimeEndSourceOriginal = a.endSource || 'manual';
    a.end = proposal.proposedEnd;
    a.endSource = 'overtime';
    a.overtimeId = ot.id;
    a.updatedAt = now;
    return { ok: true, assignmentId: a.id };
  }

  // Modal đồng bộ (chỉ khung — HTML/ sự kiện tách riêng)
  function openOvertimeSyncModal(ot, proposal) {
    // Trả về object chứa thông tin để UI render modal
    return {
      ot,
      proposal,
      title: proposal.type === 'conflict' ? 'Xung đột giờ kết thúc' : (proposal.type === 'none' ? 'Chưa có phân công' : 'Xác nhận áp dụng giờ kết thúc'),
      message: proposal.type === 'conflict'
        ? 'Nhân viên ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' đã có phân công kết thúc lúc ' + fmtHour(proposal.currentEnd) + ' (nguồn: ' + proposal.currentEndSource + '). Đơn TC ' + ot.id + ' muốn đặt ' + fmtHour(proposal.proposedEnd) + '.'
        : proposal.type === 'none'
          ? 'Nhân viên ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' chưa có phân công nào. Đơn TC ' + ot.id + ' muốn đặt giờ kết thúc ' + fmtHour(proposal.proposedEnd) + '.'
          : 'Áp dụng giờ kết thúc ' + fmtHour(proposal.proposedEnd) + ' cho phân công cuối cùng của ' + hrEmpName(ot.employeeId) + ' ngày ' + fmtDateDMY(ot.date) + ' (hiện tại: ' + (proposal.currentEnd || 'chưa có') + ').'
    };
  }

  function closeOvertimeSyncModal() {
    // Chỉ đóng modal — logic tách riêng
    const modal = document.getElementById('modal-overtime-sync');
    if (modal) modal.classList.remove('show');
  }