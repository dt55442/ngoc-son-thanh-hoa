// ===========================================================
// js/hr-employees.js - tach tu js/hr.js (dot 1 - lat cat 5). KHONG import nguoc hr.js.
// hr.js goi initHrEmployees(ctx) va truyen phu thuoc; hanh vi/schema/API giu nguyen.
// ===========================================================
export function initHrEmployees(ctx) {
  const { EMP_STATUS, HR_DEPARTMENTS, attRecordOf, attStatusOf, ensureXlsx, escapeHTML, fmtDateDMY, hideTreLoading, hrDeptAliasOf, hrIdx, hrIdxGenGet, hrIdxValid, hrMoreRowHtml, hrRowsLimit, hrScheduleIcons, renderHrAfterBoardChange, renderHrView, requireEditPermission, resetOvertimeSelection, saveHrData, showToast, showTreLoading, state, trackDeleted } = ctx || {};

  function hrEmpById(id) {
    const list = state.hrEmployees || [];
    if (!hrIdxValid(hrIdx.emp, list)) {
      const map = new Map();
      list.forEach(e => { if (e && e.id) map.set(e.id, e); });
      hrIdx.emp = { src: list, len: list.length, gen: hrIdxGenGet, map };
    }
    return hrIdx.emp.map.get(id) || null;
  }
  function hrEmpName(id) { const e = hrEmpById(id); return e ? e.name : 'Nhân viên đã xóa'; }
  function hrEmpDept(id) { const e = hrEmpById(id); return e ? e.department : '—'; }
  function hrPosById(id) {
    const list = state.hrPositions || [];
    if (!hrIdxValid(hrIdx.pos, list)) {
      const map = new Map();
      list.forEach(p => { if (p && p.id) map.set(p.id, p); });
      hrIdx.pos = { src: list, len: list.length, gen: hrIdxGenGet, map };
    }
    return hrIdx.pos.map.get(id) || null;
  }
  function hrPosName(id) { const p = hrPosById(id); return p ? p.name : 'Vị trí đã xóa'; }
  // ─── 1) DANH SÁCH NHÂN VIÊN ──────────────────────────────────────
  function renderHrEmployeesTable() {
    const tbody = document.getElementById('hr-employees-body');
    if (!tbody) return;
    const dept   = document.getElementById('hr-emp-filter-dept')?.value || 'all';
    const status = document.getElementById('hr-emp-filter-status')?.value || 'all';
    const q      = (document.getElementById('hr-emp-search')?.value || '').trim().toLowerCase();

    const list = (state.hrEmployees || []).filter(e => {
      if (dept !== 'all' && e.department !== dept) return false;
      if (status !== 'all' && (e.status || 'active') !== status) return false;
      if (q) {
        const hay = `${e.name || ''} ${e.code || ''} ${e.phone || ''} ${e.position || ''} ${e.title || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const countEl = document.getElementById('hr-employees-count');
    if (countEl) countEl.textContent = `${list.length} / ${(state.hrEmployees || []).length} nhân viên`;

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="12" class="text-center" style="padding:26px;color:var(--text-muted);">
        <i data-lucide="users" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>${(state.hrEmployees || []).length ? 'Không có nhân viên nào khớp bộ lọc.' : 'Chưa có nhân viên nào. Bấm "Thêm Nhân Viên" để bắt đầu.'}</p></td></tr>`;
      hrScheduleIcons();
      return;
    }

    const shownList = list.slice(0, hrRowsLimit.employees);
    tbody.innerHTML = shownList.map(e => {
      const st = e.status || 'active';
      const stCls = st === 'active' ? 'ok' : (st === 'pause' ? 'warn' : 'off');
      // Người đã nghỉ việc: chip trạng thái kèm NGÀY NGHỈ VIỆC (ngày làm cuối)
      const stCell = `<span class="hr-chip ${stCls}">${EMP_STATUS[st]}</span>` +
        (st === 'quit' && e.quitDate ? ` <span style="font-size:0.68rem; color:var(--text-muted); white-space:nowrap;">nghỉ ${fmtDateDMY(e.quitDate)}</span>` : '');
      return `<tr>
        <td class="hr-emp-code">${escapeHTML(e.code || '—')}</td>
        <td><strong>${escapeHTML(e.name || '')}</strong></td>
        <td>${escapeHTML(e.gender || '—')}</td>
        <td>${fmtDateDMY(e.birthDate)}</td>
        <td>${escapeHTML(e.phone || '—')}</td>
        <td>${escapeHTML(e.department || '—')}</td>
        <td>${escapeHTML(e.position || '—')}</td>
        <td>${escapeHTML(e.title || '—')}</td>
        <td>${fmtDateDMY(e.joinDate)}</td>
        <td>${stCell}</td>
        <td class="hr-notes" title="${escapeHTML(e.notes || '')}">${escapeHTML(e.notes || '—')}</td>
        <td class="text-right">
          <div style="display:flex;justify-content:flex-end;gap:4px;" data-perm="hr">
            <button class="btn btn-outline btn-icon btn-sm" onclick="app.hrEditEmployee('${e.id}')" title="Sửa"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" onclick="app.hrDeleteEmployee('${e.id}')" title="Xóa" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </td>
      </tr>`;
    }).join('') + hrMoreRowHtml('employees', shownList.length, list.length, 12);
  }

  // Ẩn/hiện ô "Ngày Nghỉ Việc" theo Trạng Thái (chỉ hiện khi "Đã nghỉ việc")
  function syncEmployeeQuitDateRow() {
    const row = document.getElementById('employee-quitdate-row');
    if (row) row.style.display = document.getElementById('employee-status')?.value === 'quit' ? '' : 'none';
  }

  function openEmployeeModal(id) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-employee');
    const form = document.getElementById('employee-form');
    if (!modal || !form) return;
    form.reset();
    resetOvertimeSelection();
    const deptSel = document.getElementById('employee-department');
    if (deptSel) deptSel.innerHTML = hrDeptOptions();
    const titleEl = document.getElementById('employee-modal-title');

    if (id) {
      const e = hrEmpById(id);
      if (!e) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Sửa Nhân Viên: ${escapeHTML(e.name)}`;
      document.getElementById('employee-id').value = e.id;
      document.getElementById('employee-code').value = e.code || '';
      document.getElementById('employee-name').value = e.name || '';
      document.getElementById('employee-gender').value = e.gender || 'Nam';
      document.getElementById('employee-birth').value = e.birthDate || '';
      document.getElementById('employee-phone').value = e.phone || '';
      document.getElementById('employee-idcard').value = e.idCard || '';
      document.getElementById('employee-address').value = e.address || '';
      document.getElementById('employee-department').value = e.department || HR_DEPARTMENTS[0];
      document.getElementById('employee-position').value = e.position || '';
      document.getElementById('employee-title').value = e.title || '';
      document.getElementById('employee-joindate').value = e.joinDate || '';
      document.getElementById('employee-status').value = e.status || 'active';
      document.getElementById('employee-quitdate').value = e.quitDate || '';
      document.getElementById('employee-notes').value = e.notes || '';
    } else {
      if (titleEl) titleEl.innerHTML = `<i data-lucide="user-plus"></i> Thêm Nhân Viên Mới`;
      document.getElementById('employee-id').value = '';
      document.getElementById('employee-status').value = 'active';
      document.getElementById('employee-gender').value = 'Nam';
      document.getElementById('employee-code').value = `NV${String((state.hrEmployees || []).length + 1).padStart(3, '0')}`;
    }
    // Kỹ năng — các vị trí nhân viên có thể làm (tick nhiều vị trí)
    renderEmployeeSkillsBox(id ? (hrEmpById(id)?.skills || []) : []);
    syncEmployeeQuitDateRow();
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeEmployeeModal() {
    document.getElementById('modal-employee')?.classList.remove('show');
  }

  function handleEmployeeSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const id = document.getElementById('employee-id').value;
    const name = document.getElementById('employee-name').value.trim();
    if (!name) { showToast('Họ và tên không được để trống!', 'error'); return; }

    const status = document.getElementById('employee-status').value;
    const quitDate = status === 'quit' ? (document.getElementById('employee-quitdate')?.value || '') : '';
    const data = {
      id: id || `emp-${Date.now()}`,
      code: document.getElementById('employee-code').value.trim(),
      name,
      gender: document.getElementById('employee-gender').value,
      birthDate: document.getElementById('employee-birth').value,
      phone: document.getElementById('employee-phone').value.trim(),
      idCard: document.getElementById('employee-idcard').value.trim(),
      address: document.getElementById('employee-address').value.trim(),
      department: document.getElementById('employee-department').value,
      position: document.getElementById('employee-position').value.trim(),
      title: document.getElementById('employee-title').value.trim(),
      joinDate: document.getElementById('employee-joindate').value,
      status,
      // Ngày nghỉ việc (ngày làm cuối) — chỉ có ý nghĩa khi "Đã nghỉ việc";
      // bảng chấm công vẫn xuất người này đến hết tháng nghỉ, tháng sau tự ẩn.
      quitDate,
      skills: collectEmployeeSkills(),
      notes: document.getElementById('employee-notes').value.trim(),
      updatedAt: new Date().toISOString()
    };

    if (id) {
      const idx = state.hrEmployees.findIndex(x => x.id === id);
      if (idx !== -1) state.hrEmployees[idx] = { ...state.hrEmployees[idx], ...data };
      showToast(`Đã cập nhật nhân viên ${name}!`, 'success');
    } else {
      data.createdAt = new Date().toISOString();
      state.hrEmployees.push(data);
      showToast(`Đã thêm nhân viên ${name}!`, 'success');
    }
    saveHrData();
    closeEmployeeModal();
    renderHrView();
  }

  function deleteEmployee(id) {
    if (!requireEditPermission()) return;
    const e = hrEmpById(id);
    if (!e) return;
    if (!confirm(`Xóa nhân viên "${e.name}"? Các đơn nghỉ phép & dữ liệu chấm công/phân vị của người này cũng bị xóa.`)) return;
    trackDeleted('hrEmployees', id);
    // Cascade xóa: đơn nghỉ + chấm công + giờ máy chấm công của người này cũng bị xóa
    trackDeleted('hrLeaves', (state.hrLeaves || []).filter(l => l.employeeId === id).map(l => l.id));
    trackDeleted('hrAttendance', (state.hrAttendance || []).filter(a => a.employeeId === id).map(a => a.id));
    trackDeleted('hrCheckins', (state.hrCheckins || []).filter(c => c.employeeId === id).map(c => c.id));
    state.hrEmployees = state.hrEmployees.filter(x => x.id !== id);
    state.hrLeaves = (state.hrLeaves || []).filter(l => l.employeeId !== id);
    state.hrAttendance = (state.hrAttendance || []).filter(a => a.employeeId !== id);
    state.hrCheckins = (state.hrCheckins || []).filter(c => c.employeeId !== id);
    saveHrData();
    renderHrView();
    showToast(`Đã xóa nhân viên ${e.name}`, 'info');
  }

  // ─── KỸ NĂNG NHÂN VIÊN (vị trí có thể làm) TRONG MODAL NHÂN VIÊN ──
  // Nhóm chip tick: bấm chọn nhiều vị trí; chip "on" = đã chọn.
  // Vị trí hiển thị THEO BỘ PHẬN đang chọn của nhân viên (+ vị trí chưa phân
  // bộ phận + những kỹ năng đã chọn trước đó để vẫn bỏ tick được).
  function renderEmployeeSkillsBox(selected) {
    const box = document.getElementById('employee-skills-box');
    if (!box) return;
    const list = state.hrPositions || [];
    if (!list.length) {
      box.innerHTML = '<span style="font-size:0.72rem;color:var(--text-muted);">Chưa có vị trí nào — thêm ở bảng "Vị Trí Làm Việc" bên dưới để đánh dấu kỹ năng.</span>';
      return;
    }
    const dept = document.getElementById('employee-department')?.value || '';
    const sel = selected || [];
    const visible = list.filter(p => !p.department || p.department === dept || sel.includes(p.id));
    if (!visible.length) {
      box.innerHTML = '<span style="font-size:0.72rem;color:var(--text-muted);">Bộ phận này chưa có vị trí làm việc — thêm ở bảng "Vị Trí Làm Việc" (chọn cùng bộ phận).</span>';
      return;
    }
    box.innerHTML = visible.map(p => `
      <label class="att-pos-chip${sel.includes(p.id) ? ' on' : ''}" title="Bấm chọn nếu nhân viên làm được vị trí này">
        <input type="checkbox" value="${escapeHTML(p.id)}" ${sel.includes(p.id) ? 'checked' : ''} style="display:none;">
        ${escapeHTML(p.name)}${p.department ? ` <span style="font-weight:400;opacity:0.75;">· ${escapeHTML(p.department)}</span>` : ''}
      </label>`).join('');
    box.querySelectorAll('input[type="checkbox"]').forEach(inp => {
      inp.addEventListener('change', () => {
        inp.closest('.att-pos-chip')?.classList.toggle('on', inp.checked);
      });
    });
  }

  function collectEmployeeSkills() {
    return [...document.querySelectorAll('#employee-skills-box input[type="checkbox"]:checked')].map(i => i.value);
  }
  function hrEmpByName(name) {
    const key = hrStripForMatch(name);
    if (!key) return null;
    return (state.hrEmployees || []).find(e => hrStripForMatch(e.name || '') === key) || null;
  }
  // Tên các vị trí được phân trong ngày của 1 nhân viên (từ bảng chấm công)
  function hrPositionsNamesOf(employeeId, date) {
    const rec = attRecordOf(employeeId, date);
    return ((rec && rec.positions) || []).map(pid => hrPosName(pid));
  }
  // Danh sách công nhân được phân VỊ ÉP (tên vị trí chứa "ép") trong ngày date —
  // nguồn dữ liệu: bảng Chấm Công & Phân Vị Theo Ngày (tab Nhân Sự). Chỉ nhận
  // người đang ĐI LÀM (status work — người nghỉ có phép/vắng không tính).
  // Dùng cho: cột "Công nhân ép" tự động của lượt ép ván + bảng đối chiếu.
  function hrWorkersForPosition(date, positionPattern) {
    return (state.hrEmployees || [])
      .filter(e => (e.status || 'active') === 'active')
      .filter(e => attStatusOf(e.id, date) === 'work')
      .map(e => {
        const positions = hrPositionsNamesOf(e.id, date);
        return { id: e.id, name: e.name || '', code: e.code || '', department: e.department || '', positions, isPress: positions.some(n => positionPattern.test(n)) };
      })
      .filter(w => w.isPress)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
  }
  // Vị trí ÉP VÁN thực sự — dùng cho giờ/công nhân của công đoạn ÉP VÁN:
  //   • Tên vị trí PHẢI chứa "ép" (giữ dấu — nên "Xếp nan" KHÔNG bị nhận nhầm)
  //   • KHÔNG được là vị trí của các công đoạn Xưởng 2 đã có thẻ + giờ riêng
  //     (Bullig / Chọn thanh / Gia công) — Ép Ván KHÔNG cộng giờ của chúng.
  function isPressEpPos(name) {
    const s = String(name || '');
    if (!/ép/i.test(s)) return false;
    const n = hrStripDiacritics(s);
    return !/bullig|chon thanh|gia cong/.test(n);
  }
  function hrWorkersForPress(date) {
    return hrWorkersForPosition(date, { test: isPressEpPos });
  }
  // Vị trí phân theo LOẠI THÀNH PHẨM của lượt ép:
  //  - Thành phẩm "Bullig..." → vị trí "Chọn thanh Bullig" (CHỈ khớp tên vị trí
  //    đầy đủ "Chọn thanh Bullig" — KHÔNG khớp các vị trí "Bullig" khác)
  //  - Thành phẩm thường (Ván...) → vị trí Ép (tên vị trí chứa "ép")
  // Matcher so khớp BỎ DẤU + không phân biệt hoa/thường (ổ/ó/ỏ... đều nhận)
  const BULLIG_POS_MATCHER = {
    test(name) {
      return /chon\s+thanh\s+bullig/i.test(hrStripDiacritics(String(name || '')));
    }
  };
  // Vị trí ÉP VÁN thật (dùng chung isPressEpPos: loại vị trí công đoạn Xưởng 2 —
  // Bullig / Chọn thanh / Gia công để Ép Ván KHÔNG cộng giờ của các công đoạn đó)
  const PRESS_EP_PATTERN = { test: isPressEpPos, source: 'ép' };
  function pressPositionPatternFor(productName, isBullig) {
    const bull = isBullig === true || /bullig/i.test(String(productName || ''));
    return bull ? BULLIG_POS_MATCHER : PRESS_EP_PATTERN;
  }
  // Danh sách công nhân theo THÀNH PHẨM của lượt ép (tên TP quyết định vị trí;
  // isBullig = true khi định mức có "Sử Dụng Nan = Bullig" — tên nay chỉ kích thước)
  function hrWorkersForProduct(date, productName, isBullig) {
    return hrWorkersForPosition(date, pressPositionPatternFor(productName, isBullig));
  }
  // Chỉ danh sách TÊN công nhân ép trong ngày (dùng cho Dashboard/Xuất Excel)
  function hrPressWorkersNamesOf(date) {
    return hrWorkersForPress(date).map(w => w.name);
  }
  // ─── 7) VỊ TRÍ LÀM VIỆC & KỸ NĂNG ────────────────────────────────
  // Danh mục vị trí của xưởng (Ép ván, Bào tinh, Sấy, Lò hơi...). Nhân viên
  // đánh dấu kỹ năng theo vị trí này (1-nhiều) và được phân vị theo ngày.
  function renderHrPositionsTable() {
    const tbody = document.getElementById('hr-positions-body');
    if (!tbody) return;
    const list = state.hrPositions || [];
    const countEl = document.getElementById('hr-positions-count');
    if (countEl) countEl.textContent = `${list.length} vị trí`;
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="padding:26px;color:var(--text-muted);">
        <i data-lucide="git-branch" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>Chưa có vị trí làm việc nào. Bấm "Thêm Vị Trí" (VD: Ép ván, Bào tinh, Sấy, Lò hơi, Đóng gói...).</p></td></tr>`;
      hrScheduleIcons();
      return;
    }
    tbody.innerHTML = list.map(p => {
      const skilled = (state.hrEmployees || []).filter(e => (e.status || 'active') === 'active' && (e.skills || []).includes(p.id));
      // Số NV "từng được phân" vị trí này theo ngày (lịch sử chấm công) — gợi ý để đồng bộ
      const everSet = new Set((state.hrAttendance || [])
        .filter(a => Array.isArray(a.positions) && a.positions.includes(p.id))
        .map(a => a.employeeId)
        .filter(id => { const e = hrEmpById(id); return e && (e.status || 'active') === 'active'; }));
      const cellTitle = skilled.length
        ? skilled.map(x => x.name).join(', ')
        : (everSet.size
          ? `Chưa ai được TICK kỹ năng này trong hồ sơ. Nhưng ${everSet.size} NV từng được phân vị theo ngày — bấm "Đồng Bộ Kỹ Năng" để tự cập nhật.`
          : 'Chưa có ai được tick kỹ năng — mở Sửa Nhân Viên để tick, hoặc phân vị theo ngày rồi bấm "Đồng Bộ Kỹ Năng".');
      return `<tr>
        <td><strong>${escapeHTML(p.name)}</strong></td>
        <td>${escapeHTML(p.department || '—')}</td>
        <td title="${escapeHTML(cellTitle)}"><span class="hr-chip ${skilled.length ? 'ok' : 'off'}">${skilled.length} NV</span>
          <span style="font-size:0.72rem;color:var(--text-muted);">${escapeHTML(skilled.slice(0, 3).map(x => x.name).join(', '))}${skilled.length > 3 ? ` +${skilled.length - 3}` : ''}</span>${(!skilled.length && everSet.size) ? `<br><span style="font-size:0.68rem;color:#a16207;" title="Bấm Đồng Bộ Kỹ Năng để tự thêm từ lịch sử phân vị">từng phân: ${everSet.size} NV</span>` : ''}</td>
        <td class="hr-notes" title="${escapeHTML(p.note || '')}">${escapeHTML(p.note || '—')}</td>
        <td class="text-right">
          <div style="display:flex;justify-content:flex-end;gap:4px;">
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrEditPosition('${p.id}')" title="Sửa"><i data-lucide="edit-3"></i></button>
            <button class="btn btn-outline btn-icon btn-sm" data-perm="hr" onclick="app.hrDeletePosition('${p.id}')" title="Xóa" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </td>
      </tr>`;
    }).join('');
    hrScheduleIcons();
  }

  // Đồng bộ kỹ năng từ lịch sử phân vị: quét toàn bộ bản ghi chấm công
  // (hrAttendance.positions), gộp cặp (NV, vị trí) đã từng phân vào
  // hrEmployees.skills. Tường minh (bấm nút) — không tự ghi khi bấm chip
  // để tránh kỹ năng "ảo" từ phân ca tạm thời 1 ngày.
  function syncSkillsFromAssignments() {
    if (!requireEditPermission()) return;
    // Lập kế hoạch trước (chưa đụng dữ liệu) để confirm đúng số liệu
    const plan = new Map(); // empId -> Set(posId cần thêm)
    (state.hrAttendance || []).forEach(a => {
      if (!a.employeeId || !Array.isArray(a.positions)) return;
      if (!hrEmpById(a.employeeId)) return;
      const skills = Array.isArray(hrEmpById(a.employeeId).skills) ? hrEmpById(a.employeeId).skills : [];
      a.positions.forEach(pid => {
        if (!pid || !hrPosById(pid)) return;
        if (!skills.includes(pid)) {
          if (!plan.has(a.employeeId)) plan.set(a.employeeId, new Set());
          plan.get(a.employeeId).add(pid);
        }
      });
    });
    const empCount = plan.size;
    const posCount = [...plan.values()].reduce((s, set) => s + set.size, 0);
    if (!empCount) {
      showToast('Không có kỹ năng mới nào để đồng bộ — lịch sử phân vị đã khớp với kỹ năng hiện có.', 'info');
      return;
    }
    if (!confirm(`Đồng bộ kỹ năng từ lịch sử phân vị theo ngày?\n\nSẽ thêm ${posCount} kỹ năng cho ${empCount} nhân viên (kỹ năng đã có giữ nguyên, không tự xóa kỹ năng nào).`)) return;
    plan.forEach((set, empId) => {
      const emp = hrEmpById(empId);
      emp.skills = Array.isArray(emp.skills) ? emp.skills : [];
      set.forEach(pid => emp.skills.push(pid));
      emp.updatedAt = new Date().toISOString();
    });
    saveHrData();
    renderHrView();
    showToast(`Đã đồng bộ: thêm ${posCount} kỹ năng cho ${empCount} nhân viên (theo lịch sử phân vị)`, 'success');
  }

  function openPositionModal(id) {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-position');
    const form = document.getElementById('position-form');
    if (!modal || !form) return;
    form.reset();
    const deptSel = document.getElementById('position-department');
    if (deptSel) deptSel.innerHTML = '<option value="">— Không phân bộ phận —</option>' +
      HR_DEPARTMENTS.map(d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join('');
    const titleEl = document.getElementById('position-modal-title');
    if (id) {
      const p = hrPosById(id);
      if (!p) return;
      if (titleEl) titleEl.innerHTML = `<i data-lucide="edit-3"></i> Sửa Vị Trí: ${escapeHTML(p.name)}`;
      document.getElementById('position-id').value = p.id;
      document.getElementById('position-name').value = p.name || '';
      document.getElementById('position-department').value = p.department || '';
      document.getElementById('position-note').value = p.note || '';
    } else {
      if (titleEl) titleEl.innerHTML = `<i data-lucide="git-branch-plus"></i> Thêm Vị Trí Làm Việc`;
      document.getElementById('position-id').value = '';
      // Mặc định Bộ Phận theo bộ phận ĐANG XEM trên Board (nếu có) — tránh
      // thêm nhầm vào "Không phân bộ phận" rồi không thấy vị trí trên Board
      const defDept = state.hrBoardDept || '';
      if (deptSel && defDept && HR_DEPARTMENTS.includes(defDept)) deptSel.value = defDept;
    }
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closePositionModal() {
    document.getElementById('modal-position')?.classList.remove('show');
  }

  function handlePositionSubmit(e) {
    e.preventDefault();
    if (!requireEditPermission()) return;
    const id = document.getElementById('position-id').value;
    const name = document.getElementById('position-name').value.trim();
    const department = document.getElementById('position-department').value;
    if (!name) { showToast('Tên vị trí không được để trống!', 'error'); return; }
    // Trùng = cùng TÊN + cùng BỘ PHẬN (khác bộ phận vẫn thêm được — VD
    // "Ép ván" có ở cả Xưởng 1 và Xưởng 2 là 2 vị trí riêng biệt)
    const dup = (state.hrPositions || []).find(p =>
      hrStripDiacritics(p.name) === hrStripDiacritics(name) &&
      (p.department || '') === (department || '') && p.id !== id);
    if (dup) { showToast(`Đã có vị trí "${dup.name}" tại bộ phận ${department || 'chưa phân bộ phận'}!`, 'error'); return; }
    const data = {
      name,
      department,
      note: document.getElementById('position-note').value.trim(),
      updatedAt: new Date().toISOString()
    };
    if (id) {
      const p = hrPosById(id);
      if (!p) return;
      Object.assign(p, data);
      showToast(`Đã cập nhật vị trí ${name}!`, 'success');
    } else {
      data.id = `pos-${Date.now()}`;
      data.createdAt = new Date().toISOString();
      state.hrPositions.push(data);
      showToast(`Đã thêm vị trí ${name}!`, 'success');
    }
    // Chỉ ghi key THAY ĐỔI (không ghi lại 12 key) + chỉ vẽ bảng bố trí
    saveHrData(['hrPositions']);
    closePositionModal();
    renderHrAfterBoardChange();
  }

  function deletePosition(id) {
    if (!requireEditPermission()) return;
    const p = hrPosById(id);
    if (!p) return;
    const users = (state.hrEmployees || []).filter(e => (e.skills || []).includes(id)).length;
    if (!confirm(`Xóa vị trí "${p.name}"? Kỹ năng này sẽ gỡ khỏi ${users} nhân viên và khỏi phân vị đã lưu.`)) return;
    trackDeleted('hrPositions', id);
    state.hrPositions = (state.hrPositions || []).filter(x => x.id !== id);
    (state.hrEmployees || []).forEach(e => { if (Array.isArray(e.skills)) e.skills = e.skills.filter(s => s !== id); });
    (state.hrAttendance || []).forEach(a => { if (Array.isArray(a.positions)) a.positions = a.positions.filter(s => s !== id); });
    saveHrData(['hrPositions', 'hrEmployees', 'hrAttendance']);
    renderHrAfterBoardChange();
    showToast(`Đã xóa vị trí ${p.name}`, 'info');
  }
  // Đếm số nhân viên ĐANG LÀM VIỆC tại 1 vị trí của 1 bộ phận:
  //   - ưu tiên khớp kỹ năng (skills chứa positionId), nếu không có
  //     positionId thì khớp theo tên vị trí trong hồ sơ nhân viên.
  function hrCountEmployeesAtPosition(department, positionId, positionName) {
    const dept = hrDeptAliasOf(department);
    return (state.hrEmployees || []).filter(e => {
      if ((e.status || 'active') !== 'active') return false;
      if (dept && hrDeptAliasOf(e.department) !== dept) return false;
      if (positionId && Array.isArray(e.skills) && e.skills.includes(positionId)) return true;
      return positionName && (e.position || '').trim() === positionName.trim();
    }).length;
  }



  // ─── NHẬP NHÂN VIÊN TỪ FILE EXCEL ──────────────────────────────
  // Đọc file .xlsx/.xls/.csv → tự nhận cột theo tiêu đề → xem trước &
  // đổi ánh xạ cột → nhập: thêm mới tất cả HOẬC cập nhật theo Mã NV.
  const EMPLOYEE_IMPORT_FIELDS = [
    { key: 'code',       label: 'Mã NV',        hints: ['ma nv', 'ma nhan vien', 'manv', 'code', 'staff code', 'ma so', 'msnv'] },
    { key: 'name',       label: 'Họ và Tên',    hints: ['ho va ten', 'ho ten', 'ten nhan vien', 'full name', 'ho ten nv'] },
    { key: 'gender',     label: 'Giới Tính',    hints: ['gioi tinh', 'gender', 'gt'] },
    { key: 'birthDate',  label: 'Ngày Sinh',    hints: ['ngay sinh', 'nam sinh', 'birthday'] },
    { key: 'phone',      label: 'SĐT',          hints: ['sdt', 'so dien thoai', 'dien thoai', 'phone', 'mobile'] },
    { key: 'idCard',     label: 'CCCD / CMND',  hints: ['cccd', 'cmnd', 'so cccd', 'cmt', 'can cuoc'] },
    { key: 'address',    label: 'Địa Chỉ',       hints: ['dia chi', 'address', 'noi o', 'que quan'] },
    { key: 'department', label: 'Bộ Phận',       hints: ['bo phan', 'phong ban', 'department', 'xuong'] },
    { key: 'position',   label: 'Vị Trí',       hints: ['vi tri', 'chuc danh', 'position', 'cong viec'] },
    { key: 'title',      label: 'Chức Vụ',       hints: ['chuc vu', 'title', 'cap bac'] },
    { key: 'joinDate',   label: 'Ngày Vào Làm',  hints: ['ngay vao lam', 'ngay vao', 'ngay tuyen', 'ngay bat dau', 'join date', 'ngay vao cty'] },
    { key: 'quitDate',   label: 'Ngày Nghỉ Việc', hints: ['ngay nghi viec', 'ngay nghi', 'nghi viec', 'quit date', 'ngay ket thuc'] },
    { key: 'status',     label: 'Trạng Thái',    hints: ['trang thai', 'status', 'tinh trang'] },
    { key: 'notes',      label: 'Ghi Chú',       hints: ['ghi chu', 'note', 'notes', 'remark', 'dien giai'] }
  ];

  // Bỏ dấu tiếng Việt + lowercase để so khớp tiêu đề cột
  function hrStripDiacritics(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
  }
  // Chuẩn hóa tên để SO KHỚP (gộp khoảng trắng thừa — nhập tay hay bị
  // "Nguyễn Văn  A" 2 dấu cách). Dùng chung cho HR + Xuất Excel + Biểu đồ.
  function hrStripForMatch(s) {
    return hrStripDiacritics(s).replace(/\s+/g, ' ');
  }

  // Tự ánh xạ 1 tiêu đề cột → trường nhân viên (tránh trùng trường đã dùng)
  function autoMapEmployeeField(headerText, usedKeys) {
    const t = hrStripDiacritics(headerText);
    if (!t) return null;
    for (const f of EMPLOYEE_IMPORT_FIELDS) {
      if (usedKeys.has(f.key)) continue;
      if (f.hints.some(h => t === h || t.includes(h))) return f.key;
    }
    return null;
  }

  function hrPad2(n) { return String(n).padStart(2, '0'); }

  // Chuẩn hóa ngày về yyyy-MM-dd: nhận Date, số serial Excel, dd/MM/yyyy, yyyy-MM-dd...
  function hrNormDate(v) {
    if (v === undefined || v === null || v === '') return '';
    if (v instanceof Date && !isNaN(v.getTime())) {
      return `${v.getFullYear()}-${hrPad2(v.getMonth() + 1)}-${hrPad2(v.getDate())}`;
    }
    if (typeof v === 'number' && isFinite(v)) {
      // Excel serial date (mốc 1899-12-30, theo UTC để không lệch ngày theo múi giờ)
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
      return `${d.getUTCFullYear()}-${hrPad2(d.getUTCMonth() + 1)}-${hrPad2(d.getUTCDate())}`;
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);   // yyyy-MM-dd
    if (m) return `${m[1]}-${hrPad2(m[2])}-${hrPad2(m[3])}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);        // dd/MM/yyyy
    if (m) return `${m[3]}-${hrPad2(m[2])}-${hrPad2(m[1])}`;
    return '';
  }

  function hrNormGender(v) {
    const t = hrStripDiacritics(v);
    if (!t) return 'Nam';
    if (t.startsWith('nu') || t.includes('female') || t === 'f') return 'Nữ';
    return 'Nam';
  }

  function hrNormStatus(v) {
    const t = hrStripDiacritics(v);
    if (!t) return 'active';
    if (t.includes('tam nghi')) return 'pause';
    if (t.includes('nghi viec') || t.includes('da nghi')) return 'quit';
    return 'active';
  }

  // Chuẩn hóa bộ phận về 1 trong 6 bộ phận chuẩn; không khớp thì giữ nguyên tên gốc
  function hrNormDept(v) {
    const raw = String(v || '').trim();
    const t = hrStripDiacritics(raw);
    if (!t) return HR_DEPARTMENTS[0];
    if (t.includes('van phong')) return 'Văn Phòng';
    if (t.includes('qc') || t.includes('chat luong')) return 'QC';
    if (t.includes('co dien')) return 'Cơ Điện';
    // "Lò Hơi" đã gộp vào "Cơ Điện" (21/10/2026)
    if (t.includes('lo hoi')) return 'Cơ Điện';
    if (t.includes('xuong 1') || t === 'x1') return 'Xưởng 1';
    if (t.includes('xuong 2') || t === 'x2') return 'Xưởng 2';
    return hrDeptAliasOf(raw);
  }

  // Danh sách tùy chọn Bộ Phận: 5 bộ phận chuẩn + các bộ phận KHÁC có sẵn trong
  // dữ liệu (đã gom nhãn cũ "Lò Hơi" về "Cơ Điện" để không sinh lựa chọn trùng).
  function hrDeptOptions() {
    const extra = [...new Set((state.hrEmployees || []).map(e => hrDeptAliasOf(e.department)).filter(Boolean))]
      .filter(d => !HR_DEPARTMENTS.includes(d));
    return [...HR_DEPARTMENTS, ...extra].map(d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join('');
  }

  // ── Luồng nhập: chọn file → đọc sheet → tự ánh xạ cột → xem trước → nhập
  // CHỐNG TREO (19/10/2026): `sheet_to_json` đọc theo `ws['!ref']` (vùng Excel tự
  // khai báo), KHÔNG theo ô có dữ liệu. File có kẻ khung/format ở cột xa hoặc
  // hàng trống rất nhiều ⇒ `!ref` phình (VD A1:ZZ20000 dù chỉ có 200 dòng thật)
  // ⇒ materialize hàng trăm nghìn ô, đo thật 10,3 giây / 283 MB → "Page
  // Unresponsive". Vì vậy: (1) tự tính VÙNG DÙNG THẬT rồi truyền `range`;
  // (2) cắt cột/dòng trống cuối + chặn trần; (3) hiện overlay chờ.
  const HR_IMPORT_MAX_COLS = 80;    // trần số cột đưa vào bảng ánh xạ
  const HR_IMPORT_MAX_ROWS = 5000;  // trần số dòng dữ liệu
  const HR_IMPORT_WARN_MB  = 12;    // cảnh báo file lớn
  const HR_IMPORT_MAX_MB   = 30;    // từ chối file quá lớn

  let employeeImportSheet = null; // { aoa, headers, rows, mapping, fileName, sheetName }

  // Đổi địa chỉ ô ("AB12") → { r, c } (0-based) — parse tay để không phụ thuộc XLSX
  function hrCellAddrToRC(addr) {
    const m = String(addr || '').match(/^([A-Za-z]+)(\d+)$/);
    if (!m) return null;
    const letters = m[1].toUpperCase();
    let c = 0;
    for (let i = 0; i < letters.length; i++) c = c * 26 + (letters.charCodeAt(i) - 64);
    return { r: parseInt(m[2], 10) - 1, c: c - 1 };
  }

  // VÙNG DÙNG THẬT của sheet (chỉ tính ô có giá trị) + cờ vượt trần cột/dòng.
  // Tuyệt đối không tin `!ref`: file thật hay khai báo tới cột XFD hàng chục
  // nghìn dòng trống ⇒ đọc hết sẽ treo trình duyệt.
  function hrSheetUsedRange(ws) {
    const empty = { range: { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }, cols: 0, rows: 0, colsCapped: false, rowsCapped: false };
    if (!ws || typeof ws !== 'object') return empty;
    let maxR = -1, maxC = -1;
    Object.keys(ws).forEach(addr => {
      if (!addr || addr.charCodeAt(0) === 33) return; // bỏ !ref / !merges / !cols / !margins…
      const cell = ws[addr];
      if (!cell || typeof cell !== 'object') return;
      const v = cell.v;
      if (v === undefined || v === null || String(v).trim() === '') return; // ô format suông / ô rỗng
      const pos = hrCellAddrToRC(addr);
      if (!pos) return;
      if (pos.r > maxR) maxR = pos.r;
      if (pos.c > maxC) maxC = pos.c;
    });
    if (maxR < 0 || maxC < 0) return empty;
    return {
      range: {
        s: { r: 0, c: 0 },
        e: { r: Math.min(maxR, HR_IMPORT_MAX_ROWS - 1), c: Math.min(maxC, HR_IMPORT_MAX_COLS - 1) }
      },
      cols: maxC + 1,
      rows: maxR + 1,
      colsCapped: (maxC + 1) > HR_IMPORT_MAX_COLS,
      rowsCapped: (maxR + 1) > HR_IMPORT_MAX_ROWS
    };
  }

  // ─── CHUẨN HÓA KHÓA SO KHỚP (chống tạo dòng trùng khi nạp) ────────
  // Mã NV: bỏ khoảng trắng/ký tự lạ, IN HOA, bỏ số 0 vô nghĩa:
  // "NV 001" · "nv001" · số 1 (Excel lưu dạng số) → cùng khóa "NV1".
  function hrNormCode(v) {
    if (v === undefined || v === null) return '';
    let s = String(v).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!s) return '';
    s = s.replace(/^([A-Z]*)0+(\d)/, '$1$2');
    return s;
  }

  // Tên để so khớp: bỏ dấu + bỏ ký tự lạ + gộp khoảng trắng + lowercase
  // ("Nguyễn  Văn A." ≡ "nguyen van a").
  function hrNormNameKey(v) {
    return hrStripForMatch(v).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  }

  // Chỉ giữ chữ số, lấy 9 số cuối (SĐT/CCCD hay ghi +84 / 0… lệch đầu số)
  function hrDigits9(v) {
    const d = String(v === undefined || v === null ? '' : v).replace(/\D/g, '');
    return d.length >= 9 ? d.slice(-9) : '';
  }

  // Giới tính / Trạng thái dạng CHẶT: không nhận ra thì trả '' (KHÔNG mặc định)
  // — dùng khi CẬP NHẬT để ô ghi chữ lạ không tự đổi dữ liệu đang đúng.
  function hrNormGenderStrict(v) {
    const t = hrStripDiacritics(v);
    if (!t) return '';
    if (t.startsWith('nu') || t.includes('female') || t === 'f') return 'Nữ';
    if (t.startsWith('nam') || t.includes('male') || t === 'm') return 'Nam';
    return '';
  }
  function hrNormStatusStrict(v) {
    const t = hrStripDiacritics(v);
    if (!t) return '';
    if (t.includes('tam nghi')) return 'pause';
    if (t.includes('nghi viec') || t.includes('da nghi') || t.includes('nghi huu')) return 'quit';
    if (t.includes('dang lam') || t.includes('lam viec') || t.includes('di lam') || t === 'active' || t.includes('hoat dong')) return 'active';
    return '';
  }

  // Mã NV kế tiếp chưa dùng (NV001, NV002…) — cùng quy ước với form Thêm nhân viên.
  // `usedSet` (tùy chọn) để nạp hàng loạt không phải quét lại nhiều lần.
  function hrNextEmployeeCode(usedSet) {
    const used = usedSet || new Set((state.hrEmployees || []).map(e => hrNormCode(e.code)).filter(Boolean));
    for (let i = 1; i <= 99999; i++) {
      const code = 'NV' + String(i).padStart(3, '0');
      const key = hrNormCode(code);
      if (!used.has(key)) { used.add(key); return code; }
    }
    return 'NV' + Date.now();
  }

  // Lập chỉ mục nhân viên đã có (Mã NV · Họ tên · SĐT) — O(N) một lần cho cả file
  function hrEmpIndexBuild(list) {
    const byCode = new Map(), byName = new Map(), byPhone = new Map();
    (list || []).forEach(e => {
      const ck = hrNormCode(e.code);
      if (ck && !byCode.has(ck)) byCode.set(ck, e);
      const nk = hrNormNameKey(e.name);
      if (nk) {
        if (!byName.has(nk)) byName.set(nk, []);
        byName.get(nk).push(e);
      }
      const p9 = hrDigits9(e.phone);
      if (p9 && !byPhone.has(p9)) byPhone.set(p9, e);
    });
    return { byCode, byName, byPhone };
  }

  function hrEmpIndexAdd(index, emp) {
    const ck = hrNormCode(emp.code);
    if (ck && !index.byCode.has(ck)) index.byCode.set(ck, emp);
    const nk = hrNormNameKey(emp.name);
    if (nk) {
      if (!index.byName.has(nk)) index.byName.set(nk, []);
      index.byName.get(nk).push(emp);
    }
    const p9 = hrDigits9(emp.phone);
    if (p9 && !index.byPhone.has(p9)) index.byPhone.set(p9, emp);
  }

  // Tìm nhân viên đã có ứng với 1 dòng file.
  // Trả { emp, how:'code'|'name'|'phone' } · { emp:null, ambiguous:[...] } ·
  //      { emp:null, conflict:'trùng tên nhưng khác Mã NV' } · { emp:null }
  function hrFindEmployeeMatch(row, index) {
    const codeK = hrNormCode(row.code);
    const nameK = hrNormNameKey(row.name);
    const p9 = hrDigits9(row.phone);
    const idc = hrDigits9(row.idCard);
    if (codeK && index.byCode.has(codeK)) return { emp: index.byCode.get(codeK), how: 'code' };

    const sameName = nameK ? (index.byName.get(nameK) || []) : [];
    if (sameName.length === 1) {
      const found = sameName[0];
      // Người cũ ĐÃ CÓ mã, dòng mới có mã KHÁC ⇒ coi là người khác (trùng tên),
      // KHÔNG ghi đè lên hồ sơ người cũ.
      if (codeK && hrNormCode(found.code) && hrNormCode(found.code) !== codeK) {
        return { emp: null, conflict: 'trùng tên nhưng khác Mã NV' };
      }
      return { emp: found, how: 'name' };
    }
    if (sameName.length > 1) {
      // Nhiều người cùng tên → thu hẹp bằng SĐT / CCCD / ngày sinh; vẫn mơ hồ
      // thì KHÔNG tự sửa (tránh sửa nhầm người).
      let pool = sameName;
      if (p9) { const p = pool.filter(e => hrDigits9(e.phone) === p9); if (p.length) pool = p; }
      if (pool.length > 1 && idc) { const p = pool.filter(e => hrDigits9(e.idCard) === idc); if (p.length) pool = p; }
      if (pool.length > 1 && row.birthDate) { const p = pool.filter(e => String(e.birthDate || '') === row.birthDate); if (p.length) pool = p; }
      if (pool.length === 1) return { emp: pool[0], how: 'name' };
      return { emp: null, ambiguous: sameName.map(e => e.name) };
    }
    if (p9 && index.byPhone.has(p9)) return { emp: index.byPhone.get(p9), how: 'phone' };
    return { emp: null };
  }

  // mapping UI dạng { colIndex: fieldKey } → { fieldKey: colIndex }
  function hrImportColMap(mapping) {
    const colByField = {};
    Object.keys(mapping || {}).forEach(col => {
      const f = mapping[col];
      if (f) colByField[f] = parseInt(col, 10);
    });
    return colByField;
  }

  // Đọc 1 dòng file → giá trị ĐÃ CHUẨN HÓA; ô trống trả '' (để luật "ô trống
  // KHÔNG ghi đè dữ liệu đang có" hoạt động đúng).
  function hrImportRowValues(row, colByField) {
    if (!row || !row.length) return null;
    const get = field => {
      const col = colByField[field];
      return (col === undefined || col === null) ? '' : row[col];
    };
    const text = v => String(v === undefined || v === null ? '' : v).trim();
    const has = v => text(v) !== '';
    const name = text(get('name'));
    const incoming = {
      code: hrNormCode(get('code')) ? text(get('code')) : '',
      name,
      gender: has(get('gender')) ? hrNormGenderStrict(get('gender')) : '',
      birthDate: hrNormDate(get('birthDate')),
      phone: text(get('phone')),
      idCard: text(get('idCard')),
      address: text(get('address')),
      department: has(get('department')) ? hrNormDept(get('department')) : '',
      position: text(get('position')),
      title: text(get('title')),
      joinDate: hrNormDate(get('joinDate')),
      status: has(get('status')) ? hrNormStatusStrict(get('status')) : '',
      notes: text(get('notes'))
    };
    return { name, incoming, get };
  }

  // Đếm số dòng trong file TRÙNG nhân viên đã có (cảnh báo trước khi chọn
  // "Thêm mới tất cả" — tránh nhân đôi danh sách khi nạp lại cùng 1 file).
  function hrCountImportMatches(aoa, mapping) {
    const colByField = hrImportColMap(mapping);
    const index = hrEmpIndexBuild(state.hrEmployees || []);
    let n = 0;
    for (let r = 1; r < (aoa || []).length; r++) {
      const vals = hrImportRowValues(aoa[r], colByField);
      if (!vals || !vals.name) continue;
      if (hrFindEmployeeMatch(vals.incoming, index).emp) n++;
    }
    return n;
  }

  function openEmployeeImportModal() {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-employee-import');
    if (!modal) return;
    employeeImportSheet = null;
    const fileInput = document.getElementById('employee-import-file');
    if (fileInput) fileInput.value = '';
    const box = document.getElementById('emp-import-mapping-box');
    if (box) box.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;margin:0;">Chưa chọn file — bấm chọn file Excel để hệ thống đọc tiêu đề cột và tự ánh xạ.</p>';
    const doBtn = document.getElementById('btn-do-employee-import');
    if (doBtn) doBtn.disabled = true;
    // Xóa kết quả của lần nạp trước (nếu có)
    const resBox = document.getElementById('emp-import-result');
    if (resBox) { resBox.hidden = true; resBox.innerHTML = ''; }
    modal.classList.add('show');
    hrScheduleIcons();
  }

  function closeEmployeeImportModal() {
    document.getElementById('modal-employee-import')?.classList.remove('show');
  }

  function handleEmployeeImportFile(e) {
    const file = e && e.target && e.target.files && e.target.files[0];
    if (!file) return;
    // THƯ VIỆN NẠP TRỄ: XLSX chưa có (nạp Excel ngay sau boot) → chờ nạp xong rồi tự chạy lại
    if (!window.XLSX) {
      showToast('Đang nạp thư viện đọc Excel…', 'info');
      ensureXlsx().then(() => handleEmployeeImportFile(e))
        .catch(() => showToast('Không tải được thư viện đọc Excel. Kiểm tra kết nối mạng rồi thử lại!', 'error'));
      return;
    }
    const sizeMb = (file.size || 0) / 1048576;
    if (sizeMb > HR_IMPORT_MAX_MB) {
      showToast(`File "${file.name}" quá lớn (${sizeMb.toFixed(1)} MB > ${HR_IMPORT_MAX_MB} MB). Hãy tách bớt dữ liệu rồi nạp lại!`, 'error');
      return;
    }
    // Reset trạng thái cũ — tránh nạp nhầm file trước khi đọc file mới
    employeeImportSheet = null;
    const doBtn0 = document.getElementById('btn-do-employee-import');
    if (doBtn0) doBtn0.disabled = true;
    const box0 = document.getElementById('emp-import-mapping-box');
    if (box0) box0.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;margin:0;">Đang đọc file… (file lớn có thể mất vài giây)</p>';
    const resBox0 = document.getElementById('emp-import-result');
    if (resBox0) { resBox0.hidden = true; resBox0.innerHTML = ''; }

    const reader = new FileReader();
    showTreLoading('Đang đọc file Excel…');
    reader.onload = (evt) => {
      // Nhường 1 nhịp để overlay chờ kịp vẽ (XLSX.read + sheet_to_json là ĐỒNG BỘ)
      setTimeout(() => {
        let treOk = true;
        try {
          const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: true });
          const sheetName = (wb.SheetNames && wb.SheetNames[0]) || '';
          const ws = sheetName ? wb.Sheets[sheetName] : null;
          if (!ws) throw new Error('File không có sheet dữ liệu!');

          // ─── ĐỌC THEO VÙNG DÙNG THẬT (chống treo "Page Unresponsive") ───
          const used = hrSheetUsedRange(ws);
          const aoa = XLSX.utils.sheet_to_json(ws, {
            header: 1, raw: true, defval: '', blankrows: false, range: used.range
          });
          // Dòng tiêu đề = dòng đầu tiên có ≥2 ô không trống (tránh dòng trang trí)
          let headerIdx = 0;
          for (let i = 0; i < Math.min(aoa.length, 10); i++) {
            const filled = (aoa[i] || []).filter(c => String(c === undefined || c === null ? '' : c).trim() !== '').length;
            if (filled >= 2) { headerIdx = i; break; }
          }
          const rawHeaders = (aoa[headerIdx] || []).map(c => String(c === undefined || c === null ? '' : c).trim());
          if (!rawHeaders.filter(Boolean).length) throw new Error('Không tìm thấy dòng tiêu đề cột (cần ≥2 ô có chữ ở dòng đầu).');
          // Cắt cột trống ở CUỐI (Excel hay khai báo thừa cột)
          let lastCol = rawHeaders.length - 1;
          while (lastCol >= 0 && rawHeaders[lastCol] === '') lastCol--;
          const headers = rawHeaders.slice(0, lastCol + 1);
          let rows = aoa.slice(headerIdx + 1)
            .map(r => (Array.isArray(r) ? r.slice(0, lastCol + 1) : []))
            .filter(r => r.some(c => String(c === undefined || c === null ? '' : c).trim() !== ''));
          if (!rows.length) throw new Error('File không có dòng dữ liệu nào!');
          const trimmedRows = rows.length > HR_IMPORT_MAX_ROWS;
          if (trimmedRows) rows = rows.slice(0, HR_IMPORT_MAX_ROWS);

          // Tự ánh xạ cột theo tiêu đề
          const mapping = {};
          const usedKeys = new Set();
          headers.forEach((h, col) => {
            const key = h ? autoMapEmployeeField(h, usedKeys) : null;
            mapping[col] = key;
            if (key) usedKeys.add(key);
          });

          employeeImportSheet = { aoa: [headers, ...rows], headers, rows, mapping, fileName: file.name, sheetName };
          renderEmployeeImportMapping(headers, rows, mapping);
          const doBtn = document.getElementById('btn-do-employee-import');
          if (doBtn) doBtn.disabled = false;

          const warns = [];
          if (used.colsCapped) warns.push(`chỉ đọc ${HR_IMPORT_MAX_COLS}/${used.cols} cột`);
          if (trimmedRows) warns.push(`chỉ đọc ${HR_IMPORT_MAX_ROWS}/${used.rows} dòng`);
          if (sizeMb > HR_IMPORT_WARN_MB) warns.push(`file ${sizeMb.toFixed(1)} MB`);
          showToast(`Đã đọc ${rows.length} dòng từ "${file.name}"` +
            (warns.length ? ` (${warns.join(' · ')})` : '') +
            ' — kiểm tra ánh xạ cột rồi bấm Nhập', warns.length ? 'info' : 'success');
        } catch (err) {
          treOk = false;
          const box = document.getElementById('emp-import-mapping-box');
          if (box) box.innerHTML = `<p style="color:#dc2626;font-size:0.8rem;margin:0;">⚠ ${escapeHTML(String((err && err.message) || err))}</p>`;
          showToast('Không đọc được file Excel: ' + String((err && err.message) || err), 'error');
        } finally {
          hideTreLoading(treOk);
        }
      }, 0);
    };
    reader.onerror = () => {
      hideTreLoading(false);
      showToast('Không đọc được file (lỗi FileReader)!', 'error');
    };
    reader.readAsArrayBuffer(file);
  }

  function renderEmployeeImportMapping(headers, rows, mapping) {
    const box = document.getElementById('emp-import-mapping-box');
    if (!box) return;
    const fieldOptions = '<option value="">-- Bỏ qua --</option>' +
      EMPLOYEE_IMPORT_FIELDS.map(f => `<option value="${f.key}">${escapeHTML(f.label)}</option>`).join('');
    // Chỉ vẽ tối đa HR_IMPORT_MAX_COLS cột — mỗi cột là 1 <select> + 14 <option>,
    // vẽ hàng nghìn cột sẽ treo trình duyệt.
    const cols = headers.slice(0, HR_IMPORT_MAX_COLS);
    const mapRows = cols.map((h, col) => {
      const sample = String(((rows[0] || [])[col]) === undefined || ((rows[0] || [])[col]) === null ? '' : (rows[0] || [])[col]);
      return `
      <tr>
        <td><strong>${escapeHTML(h || ('Cột ' + (col + 1)))}</strong></td>
        <td><select data-import-col="${col}">${fieldOptions}</select></td>
        <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHTML(sample)}">${escapeHTML(sample)}</td>
      </tr>`;
    }).join('');
    const droppedCols = Math.max(0, headers.length - cols.length);
    box.innerHTML = `
      <p style="font-size:0.78rem; margin:0 0 8px; font-weight:700;">Ánh xạ cột file Excel → trường nhân viên</p>
      <div class="table-responsive" style="max-height:260px; border:1px solid var(--border-color); border-radius:var(--radius-md);">
        <table class="data-table">
          <thead><tr><th>Cột trong file</th><th>Trường nhân viên</th><th>Ví dụ (dòng đầu)</th></tr></thead>
          <tbody>${mapRows}</tbody>
        </table>
      </div>
      ${droppedCols ? `<p style="font-size:0.72rem;color:var(--text-muted);margin:6px 0 0;">Đã bỏ ${droppedCols} cột vượt trần ${HR_IMPORT_MAX_COLS} cột (chỉ đọc ${HR_IMPORT_MAX_COLS} cột đầu).</p>` : ''}`;
    // Gán giá trị tự ánh xạ vào từng select
    Object.keys(mapping).forEach(col => {
      const sel = box.querySelector(`select[data-import-col="${col}"]`);
      if (sel) sel.value = mapping[col] || '';
    });
  }

  // Nhập toàn bộ sheet vào state theo ánh xạ + chế độ.
  //   mode 'upsert' : khớp Mã NV → Họ tên (→ SĐT) thì CẬP NHẬT, chưa có thì thêm mới.
  //   mode 'add'    : thêm mới tất cả (vẫn đếm dòng "nghi trùng" để báo).
  // LUẬT GỘP "chỉ điền, không xóa": ô TRỐNG trong file KHÔNG ghi đè dữ liệu đang
  // có; ô CÓ dữ liệu thì cập nhật ⇒ nạp file thiếu cột = BỔ SUNG thông tin còn thiếu.
  // Trả về { added, updated, filled, unchanged, skipped, duplicates, ambiguous,
  //          nameConflicts, addedNames, updatedNames, duplicateNames,
  //          ambiguousNames, conflictNames }.
  function importEmployeesFromSheet(aoa, mapping, mode) {
    const result = {
      added: 0, updated: 0, filled: 0, unchanged: 0, skipped: 0,
      duplicates: 0, ambiguous: 0, nameConflicts: 0,
      addedNames: [], updatedNames: [], duplicateNames: [],
      ambiguousNames: [], conflictNames: []
    };
    const colByField = hrImportColMap(mapping);
    const list = state.hrEmployees || (state.hrEmployees = []);
    const index = hrEmpIndexBuild(list);
    const usedIds = new Set(list.map(e => e.id));
    const usedCodes = new Set(list.map(e => hrNormCode(e.code)).filter(Boolean));
    const pushName = (arr, n) => { if (arr.length < 10) arr.push(n); };
    let seq = 0;
    let codeSeq = 1;
    const takeCode = () => {
      for (let i = codeSeq; i <= 99999; i++) {
        const code = 'NV' + String(i).padStart(3, '0');
        const key = hrNormCode(code);
        if (!usedCodes.has(key)) { usedCodes.add(key); codeSeq = i + 1; return code; }
      }
      return 'NV' + Date.now();
    };

    for (let r = 1; r < aoa.length; r++) {
      const vals = hrImportRowValues(aoa[r], colByField);
      if (!vals) continue;
      const { name, incoming, get } = vals;
      if (!name) { result.skipped++; continue; }

      const match = hrFindEmployeeMatch(incoming, index);

      // ── CẬP NHẬT (chỉ ở chế độ upsert) ──────────────────────────────
      if (mode === 'upsert' && match.emp) {
        const cur = match.emp;
        const patch = {};
        let filled = 0;
        ['code', 'gender', 'birthDate', 'phone', 'idCard', 'address',
          'department', 'position', 'title', 'joinDate', 'status', 'notes'].forEach(f => {
          const val = incoming[f];
          // Ô TRỐNG trong file ⇒ GIỮ NGUYÊN dữ liệu đang có (không xóa oan)
          if (val === undefined || val === null || String(val).trim() === '') return;
          const oldVal = String(cur[f] === undefined || cur[f] === null ? '' : cur[f]).trim();
          if (oldVal === String(val).trim()) return;
          patch[f] = val;
          if (!oldVal) filled++;   // đang trống → nay được BỔ SUNG
        });
        if (String(cur.name || '').trim() !== name) patch.name = name;
        // Trạng thái nghỉ việc phải khớp quitDate (giống form Thêm/Sửa nhân viên)
        const nextStatus = patch.status || (cur.status || 'active');
        if (nextStatus === 'quit') {
          const qd = hrNormDate(get('quitDate')) || String(cur.quitDate || '');
          if (qd && qd !== String(cur.quitDate || '')) patch.quitDate = qd;
        } else if (cur.quitDate) {
          patch.quitDate = '';
        }
        if (Object.keys(patch).length) {
          patch.updatedAt = new Date().toISOString();
          Object.assign(cur, patch); // giữ id / createdAt / skills / dữ liệu khác
          result.updated++;
          result.filled += filled;
          pushName(result.updatedNames, name);
        } else {
          result.unchanged++;
        }
        continue;
      }

      // ── Không rõ là ai (nhiều người trùng tên) ⇒ KHÔNG tự sửa, KHÔNG thêm ──
      if (mode === 'upsert' && match.ambiguous) {
        result.ambiguous++;
        pushName(result.ambiguousNames, name);
        continue;
      }
      if (match.emp) {
        // "Thêm mới tất cả": dòng trùng người đã có → vẫn thêm nhưng ĐẾM để báo
        result.duplicates++;
        pushName(result.duplicateNames, name);
      } else if (match.conflict) {
        result.nameConflicts++;
        pushName(result.conflictNames, name);
      }

      // ── THÊM MỚI ───────────────────────────────────────────────────
      let newId;
      do {
        newId = `emp-${Date.now().toString(36)}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      } while (usedIds.has(newId));
      usedIds.add(newId);

      const emp = {
        id: newId,
        code: incoming.code || takeCode(),
        name,
        gender: incoming.gender || hrNormGender(''),         // trống → 'Nam'
        birthDate: incoming.birthDate,
        phone: incoming.phone,
        idCard: incoming.idCard,
        address: incoming.address,
        department: incoming.department || hrNormDept(''),  // trống → bộ phận đầu
        position: incoming.position,
        title: incoming.title,
        joinDate: incoming.joinDate,
        status: incoming.status || hrNormStatus(''),        // trống → 'active'
        notes: incoming.notes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      if (emp.status === 'quit') {
        const qd = hrNormDate(get('quitDate'));
        if (qd) emp.quitDate = qd;
      }
      list.push(emp);
      hrEmpIndexAdd(index, emp);
      result.added++;
      pushName(result.addedNames, name);
    }
    return result;
  }

  // Bấm "Nhập Dữ Liệu": đọc lại ánh xạ + chế độ rồi nhập vào state
  function doEmployeeImport() {
    if (!requireEditPermission()) return;
    if (!employeeImportSheet) { showToast('Chưa chọn file Excel!', 'error'); return; }
    // Ánh xạ: bắt đầu từ bản TỰ NHẬN, chỉ đè các cột người dùng đã đổi trong bảng
    const mapping = Object.assign({}, employeeImportSheet.mapping || {});
    document.querySelectorAll('#emp-import-mapping-box select[data-import-col]').forEach(sel => {
      mapping[parseInt(sel.getAttribute('data-import-col'), 10)] = sel.value || null;
    });
    const upsertEl = document.getElementById('emp-import-mode-upsert');
    const mode = (upsertEl && upsertEl.checked) ? 'upsert' : 'add';
    const fileName = employeeImportSheet.fileName;

    // CẢNH BÁO TRÙNG trước khi "Thêm mới tất cả" — tránh nhân đôi danh sách
    // khi bấm nạp 2 lần cùng một file.
    if (mode === 'add') {
      const dup = hrCountImportMatches(employeeImportSheet.aoa, mapping);
      if (dup > 0 && !confirm(`Có ${dup} dòng trong file trùng nhân viên đã có (Mã NV / Họ tên / SĐT).\n\nOK = vẫn THÊM MỚI ${dup} dòng (danh sách sẽ có 2 dòng cùng người).\nCancel = quay lại đổi sang chế độ "Cập nhật".`)) return;
    }

    const res = importEmployeesFromSheet(employeeImportSheet.aoa, mapping, mode);
    saveHrData();
    renderHrView();
    renderEmployeeImportResult(res, fileName);
    const parts = [`thêm mới ${res.added}`, `cập nhật ${res.updated}`];
    if (res.filled) parts.push(`bổ sung ${res.filled} ô trống`);
    if (res.skipped) parts.push(`bỏ qua ${res.skipped} dòng thiếu tên`);
    if (res.duplicates) parts.push(`nghi trùng ${res.duplicates}`);
    if (res.ambiguous) parts.push(`trùng tên chưa rõ ${res.ambiguous}`);
    showToast(`Nạp xong từ "${fileName}": ${parts.join(' · ')}`,
      (res.added + res.updated) > 0 ? 'success' : 'info');
  }

  // Khối KẾT QUẢ NẠP — giữ modal mở để người dùng đối chiếu (không tự đóng),
  // nhờ vậy thấy ngay có bị tạo thêm dòng mới hay không.
  function renderEmployeeImportResult(res, fileName) {
    const box = document.getElementById('emp-import-result');
    if (!box) return;
    const row = (label, val, cls) => `<div class="emp-ires-row"><span class="emp-ires-k ${cls || ''}">${label}</span><span class="emp-ires-v">${val}</span></div>`;
    const names = arr => (arr && arr.length)
      ? escapeHTML(arr.slice(0, 6).join(', ')) + (arr.length > 6 ? ` … (+${arr.length - 6})` : '')
      : '—';
    box.innerHTML = `
      <p class="emp-ires-title">Kết quả nạp từ "${escapeHTML(fileName || '')}"</p>
      ${row('Thêm mới', res.added, 'is-add')}
      ${row('Cập nhật', res.updated, 'is-upd')}
      ${row('Bổ sung ô đang trống', res.filled || 0, 'is-fill')}
      ${row('Không đổi', res.unchanged || 0)}
      ${row('Bỏ qua (thiếu tên)', res.skipped || 0)}
      ${res.duplicates ? row('Nghi trùng — đã thêm mới', `${res.duplicates}: ${names(res.duplicateNames)}`, 'is-warn') : ''}
      ${res.nameConflicts ? row('Trùng tên khác Mã NV — đã thêm mới', `${res.nameConflicts}: ${names(res.conflictNames)}`, 'is-warn') : ''}
      ${res.ambiguous ? row('Trùng tên — KHÔNG tự sửa', `${res.ambiguous}: ${names(res.ambiguousNames)}`, 'is-warn') : ''}
      <p class="emp-ires-hint">Ô trống trong file KHÔNG ghi đè dữ liệu đang có. Hãy kiểm tra danh sách nhân viên trước khi đóng.</p>`;
    box.hidden = false;
  }


  return { hrEmpById, hrEmpName, hrEmpDept, hrPosById, hrPosName, renderHrEmployeesTable, syncEmployeeQuitDateRow, openEmployeeModal, closeEmployeeModal, handleEmployeeSubmit, deleteEmployee, renderEmployeeSkillsBox, collectEmployeeSkills, hrEmpByName, hrPositionsNamesOf, hrWorkersForPosition, isPressEpPos, hrWorkersForPress, pressPositionPatternFor, hrWorkersForProduct, hrPressWorkersNamesOf, renderHrPositionsTable, syncSkillsFromAssignments, openPositionModal, closePositionModal, handlePositionSubmit, deletePosition, hrCountEmployeesAtPosition, hrStripDiacritics, hrStripForMatch, autoMapEmployeeField, hrPad2, hrNormDate, hrNormGender, hrNormStatus, hrNormDept, hrDeptOptions, hrCellAddrToRC, hrSheetUsedRange, hrNormCode, hrNormNameKey, hrDigits9, hrNormGenderStrict, hrNormStatusStrict, hrNextEmployeeCode, hrEmpIndexBuild, hrEmpIndexAdd, hrFindEmployeeMatch, hrImportColMap, hrImportRowValues, hrCountImportMatches, openEmployeeImportModal, closeEmployeeImportModal, handleEmployeeImportFile, renderEmployeeImportMapping, importEmployeesFromSheet, doEmployeeImport, renderEmployeeImportResult, BULLIG_POS_MATCHER, PRESS_EP_PATTERN, EMPLOYEE_IMPORT_FIELDS, HR_IMPORT_MAX_COLS, HR_IMPORT_MAX_ROWS, HR_IMPORT_WARN_MB, HR_IMPORT_MAX_MB, employeeImportSheet };
}
