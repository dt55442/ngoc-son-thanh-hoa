// ═══════════════════════════════════════════════════════════
// js/hr-payroll.js — CHỐT CÔNG THEO THÁNG / BẢNG CÔNG THÁNG
// ───────────────────────────────────────────────────────────
// Tách từ js/hr.js (đợt 1 — tách module). KHÔNG import hr.js để tránh
// vòng lặp: hr.js gọi initHrPayroll(ctx) một lần ở cuối module và truyền
// các phụ thuộc (state, saveHrData, renderHrView, escapeHTML, fmtHm, ...).
// Hành vi / schema dữ liệu / tên export của hr.js giữ nguyên.
// ═══════════════════════════════════════════════════════════
export function initHrPayroll(ctx) {
  const {
    state, saveHrData, renderHrView, showToast, escapeHTML, fmtHm, fmtDateDMY,
    ciReadUi, ciDefaultMonth, ciMonthShort, hrScheduleIcons, requirePayLock,
    canApproveLeave, APP_VERSION, CI_EARLY_ALLOW_MIN, CI_OT_BLOCK_MIN,
    CI_LATE_TOL_MIN, CI_WORK_DAY_MAX_MIN, HR_DEPARTMENTS, hrShiftCfg, hrShiftBrkH,
    ciMonthRange, ciRowsForRange, hrEmpById, hrEmpName, HR_DOW_SHORT, payWho
  } = ctx || {};
  // ═══════════════════════════════════════════════════════════════
  // 8d) CHỐT CÔNG THEO THÁNG (20/10/2026)
  // ───────────────────────────────────────────────────────────────
  // 1 bản chốt / THÁNG (phạm vi chốt với người dùng). Quy trình:
  //   Trình chốt (payLock) → DUYỆT (Admin/Ban Quản Lý) → ĐÃ CHỐT (bất biến)
  //   → Mở khóa (chỉ Admin, có lý do, version + 1) → phải trình lại.
  // Bản chốt lưu ẢNH CHỤP từng dòng + LUẬT TÍNH + CẤU HÌNH CA lúc chốt + băm
  // ⇒ in lại/đối chiếu sau nhiều tháng vẫn ra đúng số cũ.
  const PAY_LOCK_STATUS = {
    cho_duyet:  { label: 'Chờ duyệt',  cls: 'wait' },
    da_chot:    { label: 'Đã chốt',    cls: 'ok' },
    da_mo_khoa: { label: 'Đã mở khóa', cls: 'mien' }
  };
  function payLockOf(month) {
    const m = String(month || '');
    const list = (state.hrPayLocks || []).filter(l => l && l.month === m);
    if (!list.length) return null;
    list.sort((a, b) => (Number(a.version) || 0) - (Number(b.version) || 0));
    return list[list.length - 1];
  }
  function payRuleSetOf() {
    return {
      earlyAllowMin: CI_EARLY_ALLOW_MIN,
      otBlockMin: CI_OT_BLOCK_MIN,
      lateTolMin: CI_LATE_TOL_MIN,
      workDayMaxMin: CI_WORK_DAY_MAX_MIN,
      breakMode: 'mid',              // nghỉ của ca đặt GIỮA CA (quy tắc 85)
      roundIn: 'up30', roundOut: 'down30',
      nightPair: true,               // ghép ca đêm qua ngày
      restDayAllTc: true             // ngày nghỉ/lễ: toàn bộ giờ = TC
    };
  }
  function payShiftSnapOf() {
    const out = {};
    (HR_DEPARTMENTS || []).forEach(dept => {
      try {
        const cfg = hrShiftCfg(dept);
        out[dept] = {
          type: cfg.type,
          shifts: (cfg.shifts || []).map((sh, i) => ({ name: sh.name, start: sh.start, end: sh.end, brk: hrShiftBrkH(cfg, i) }))
        };
      } catch (e) { /* bỏ qua bộ phận lỗi cấu hình */ }
    });
    return out;
  }
  function payHashStr(str) {
    const s = String(str || '');
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c; h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c * (i + 1)) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0') + s.length.toString(16);
  }
  // Quét 1 lượt: dòng công + chặn + cảnh báo
  function payLockScan(month) {
    const m = String(month || '');
    const range = ciMonthRange(m);
    const list = (range.from && range.to)
      ? ciRowsForRange(range.from, range.to, { onlyIssues: false, onlyAnomaly: false, includeLeave: false })
      : [];
    const rows = [], blockers = [], warns = [];
    // Chỉ mục theo (NV|ngày) — tránh quét tuyến tính hrPayRows cho từng dòng công
    const prMap = new Map();
    (state.hrPayRows || []).forEach(pr => {
      if (pr && pr.employeeId && pr.date) prMap.set(`${pr.employeeId}|${pr.date}`, pr);
    });
    list.forEach(r => {
      const a = r.actual || {};
      const plan = r.plan || {};
      const pr = prMap.get(`${r.employeeId}|${r.date}`) || null;
      // NGUỒN GIỜ: ưu tiên giờ máy hợp lệ; nếu chưa có máy thì lấy giờ bố trí
      // sản xuất tự điền (plan.hc/plan.tc); không có cả hai thì để 0, không bịa số.
      let hc = 0, tc = 0, hoursSource = 'none', nightMin = 0;
      if (a.hasPunch && a.hc != null) {
        hc = Number(a.hc) || 0;
        tc = Number(a.tc) || 0;
        nightMin = Number(a.nightMin) || 0;
        hoursSource = 'machine';
      } else if (plan.hasPlan) {
        hc = Number(plan.hc) || 0;
        tc = Number(plan.tc) || 0;
        nightMin = Number(plan.nightMin) || 0;
        hoursSource = 'plan';
      }
      const approved = Number(r.ot ? r.ot.approvedMin : 0) || 0;
      const done = pr && (pr.status === 'da_chot' || pr.status === 'mien');
      // SỐ HiỆU LỰC = số SỐNG hiện tại + QUYẾT ĐỊNH của dòng xử lý:
      //  • accept (tính TC theo máy) / waive  → ghi nhận TOÀN BỘ TC thực tế
      //  • accept (chỉ theo đơn) / reject_ot / add_ot → tối đa bằng TC đơn đã duyệt
      // Nhờ vậy sửa giờ máy SAU khi chốt vẫn phát hiện được LỆCH (payDriftOfLock).
      let otAccepted = Math.min(tc, approved);
      if (hoursSource !== 'plan' && done) {
        if (pr.action === 'accept') otAccepted = (pr.otMode === 'orderOnly') ? Math.min(tc, approved) : tc;
        else if (pr.action === 'waive') otAccepted = tc;
        else otAccepted = Math.min(tc, approved);
      }
      // Nguồn 'plan' (chưa có giờ máy) KHÔNG tính TC vượt đơn là "TC Hủy" —
      // chỉ ghi nhận phần đơn đã duyệt, tránh báo cáo hiện TC Hủy oan.
      const eff = {
        hc, tc,
        otAcceptedMin: Math.max(0, otAccepted),
        otRejectedMin: hoursSource === 'plan' ? 0 : Math.max(0, tc - otAccepted)
      };
      const em = hrEmpById(r.employeeId);
      const has = eff.hc > 0 || eff.tc > 0 || approved > 0 || !!r.leave || a.hasPunch || plan.hasPlan;
      if (!has) return;
      const row = {
        employeeId: r.employeeId, employeeName: hrEmpName(r.employeeId), empCode: (em && em.code) || '',
        dept: r.dept || '', date: r.date,
        hc: eff.hc, tc: eff.tc, hoursSource, nightMin, night: nightMin > 0,
        otApprovedMin: approved, otAcceptedMin: eff.otAcceptedMin, otRejectedMin: eff.otRejectedMin,
        attStatus: r.att || '', verdict: r.verdict || '', note: pr ? (pr.reason || '') : '',
        payStatus: pr ? pr.status : '', payRowId: pr ? pr.id : '', anomalies: (r.anomalies || []).slice()
      };
      rows.push(row);
      // ── CHẶN CHỐT (đúng ma trận đã chốt với người dùng) ──
      const why = [];
      if (pr && pr.status === 'cho_duyet') why.push('Đề nghị xử lý đang CHỜ DUYỆT');
      if (pr && pr.status === 'tu_choi') why.push('Đề nghị xử lý BỊ TỪ CHỐI');
      if (!done && hoursSource === 'machine' && tc > approved) why.push(`TC vượt đơn ${fmtHm(tc - approved)} chưa có đơn`);
      if (!done && row.anomalies.some(k => ['zero_span', 'too_long', 'out_before_in'].indexOf(k) !== -1)) why.push('Bất thường nặng (vào = ra / >16h / ra trước vào)');
      if (!done && (r.verdict === 'no_out' || r.verdict === 'no_in')) why.push('Thiếu giờ vào/ra');
      if (!done && r.verdict === 'no_punch') why.push('Không quẹt máy (có bố trí)');
      if (why.length) blockers.push({ employeeId: r.employeeId, employeeName: row.employeeName, date: r.date, reasons: why });
      // ── CẢNH BÁO (cho phép chốt kèm lý do) ──
      if (!done && ['late', 'early', 'no_plan', 'unmarked', 'leave_punch'].indexOf(r.verdict) !== -1) {
        warns.push({ employeeId: r.employeeId, employeeName: row.employeeName, date: r.date, verdict: r.verdict });
      }
    });
    const totalsMap = new Map();
    rows.forEach(r => {
      const t = totalsMap.get(r.employeeId) || { employeeId: r.employeeId, employeeName: r.employeeName, empCode: r.empCode, dept: r.dept, days: 0, hcMin: 0, tcMin: 0, nightMin: 0, otMin: 0, otRejectedMin: 0, missingDays: 0, hoursSource: 'none', _srcSet: new Set() };
      const countedDay = r.hc > 0 || r.tc > 0 || r.attStatus === 'work' || r.attStatus === 'leave';
      if (countedDay) t.days += 1;
      if (r.hoursSource === 'none' && countedDay) { t.missingDays += 1; t._srcSet.add('none'); }
      if (r.hoursSource && r.hoursSource !== 'none') t._srcSet.add(r.hoursSource);
      t.hcMin += r.hc; t.tcMin += r.tc; t.nightMin += r.nightMin || 0; t.otMin += r.otAcceptedMin; t.otRejectedMin += r.otRejectedMin;
      totalsMap.set(r.employeeId, t);
    });
    totalsMap.forEach(t => {
      const src = t._srcSet;
      t.hoursSource = src.size === 0 ? 'none' : (src.size === 1 ? [...src][0] : 'mixed');
      delete t._srcSet;
    });
    const totals = [...totalsMap.values()].sort((x, y) => String(x.dept).localeCompare(String(y.dept), 'vi') || String(x.employeeName).localeCompare(String(y.employeeName), 'vi'));
    return { month: m, rows, totals, blockers, warns };
  }
  // ── TRÌNH CHỐT → DUYỆT → MỞ KHÓA ────────────────────────────────
  function payPrepareLock(month, opts) {
    if (!requirePayLock()) return { ok: false };
    const m = String(month || '');
    if (!/^\d{4}-\d{2}$/.test(m)) { showToast('Kỳ chốt công không hợp lệ.', 'error'); return { ok: false }; }
    const o = opts || {};
    const active = payLockOf(m);
    if (active && active.status === 'da_chot') {
      showToast(`Kỳ ${ciMonthShort(m)} đã CHỐT CÔNG — phải Mở Khóa Kỳ trước khi trình lại.`, 'error');
      return { ok: false, locked: true };
    }
    const scan = payLockScan(m);
    if (scan.blockers.length) {
      showToast(`Còn ${scan.blockers.length} dòng PHẢI xử lý trước khi chốt công (TC vượt đơn / thiếu giờ / bất thường). Mở bảng đối chiếu để xử lý.`, 'error');
      return { ok: false, blockers: scan.blockers };
    }
    const now = new Date().toISOString();
    const who = payWho();
    const days = (o.disputeDays != null && Number.isFinite(Number(o.disputeDays))) ? Math.max(0, Number(o.disputeDays)) : 3;
    let disputeUntil = '';
    try { const d = new Date(); d.setDate(d.getDate() + days); disputeUntil = d.toISOString().slice(0, 10); } catch (e) {}
    const ruleSet = payRuleSetOf();
    const shiftSnap = payShiftSnapOf();
    const rows = scan.rows;
    const lock = {
      id: `paylock-${m}`, month: m,
      status: 'cho_duyet',
      version: active ? (Number(active.version) || 0) + 1 : 1,
      ruleSet, shiftSnap, rows, totals: scan.totals,
      hash: payHashStr(JSON.stringify({ month: m, rows, ruleSet, shiftSnap })),
      preparedBy: who, preparedByName: who, preparedAt: now,
      note: String(o.note || '').trim(),
      disputeDays: days, disputeUntil,
      warnings: scan.warns.length,
      paperSigned: [],
      reopenHistory: (active && Array.isArray(active.reopenHistory)) ? active.reopenHistory.slice() : [],
      appVersion: (typeof APP_VERSION === 'string') ? APP_VERSION : '',
      createdAt: (active && active.createdAt) ? active.createdAt : now,
      updatedAt: now
    };
    const list = state.hrPayLocks || (state.hrPayLocks = []);
    const i = list.findIndex(l => l && l.month === m);
    if (i >= 0) list[i] = lock; else list.push(lock);
    saveHrData(['hrPayLocks']);
    renderHrView();
    showToast(`Đã TRÌNH CHỐT CÔNG kỳ ${ciMonthShort(m)}: ${rows.length} dòng · ${scan.totals.length} nhân viên — chờ Admin/Ban Quản Lý duyệt.`, 'success');
    return { ok: true, lock };
  }
  function payDriftOfLock(lock) {
    if (!lock || !lock.month) return { changedCount: 0, changed: [], same: true };
    const scan = payLockScan(lock.month);
    const keyOf = r => `${r.employeeId}|${r.date}`;
    const nowMap = new Map(scan.rows.map(r => [keyOf(r), r]));
    const lockMap = new Map((lock.rows || []).map(r => [keyOf(r), r]));
    // Bản chốt cũ trước v584 chưa có fallback giờ bố trí: dòng hc=0/tc=0 nay
    // thành nguồn 'plan' → bỏ qua khác biệt này để không chặn oan bản chốt cũ.
    const verNum = v => { const mm = /^v?(\d+)/.exec(String(v || '')); return mm ? Number(mm[1]) : 0; };
    const legacyLock = verNum(lock.appVersion) < 584;
    const changed = [];
    lockMap.forEach((lr, k) => {
      const nr = nowMap.get(k);
      if (!nr) { changed.push({ key: k, employeeName: lr.employeeName, date: lr.date, type: 'missing' }); return; }
      if (lr.hc !== nr.hc || lr.tc !== nr.tc || lr.otAcceptedMin !== nr.otAcceptedMin) {
        const planFallback = legacyLock && nr.hoursSource === 'plan' &&
          (Number(lr.hc) || 0) === 0 && (Number(lr.tc) || 0) === 0;
        if (planFallback) return;
        changed.push({ key: k, employeeName: nr.employeeName, date: nr.date, type: 'value',
          before: { hc: lr.hc, tc: lr.tc, ot: lr.otAcceptedMin }, after: { hc: nr.hc, tc: nr.tc, ot: nr.otAcceptedMin } });
      }
    });
    nowMap.forEach((nr, k) => { if (!lockMap.has(k)) changed.push({ key: k, employeeName: nr.employeeName, date: nr.date, type: 'new' }); });
    return {
      changedCount: changed.length, changed: changed.slice(0, 100),
      hashNow: payHashStr(JSON.stringify({ month: lock.month, rows: scan.rows, ruleSet: lock.ruleSet, shiftSnap: lock.shiftSnap })),
      hashLocked: lock.hash || '',
      same: changed.length === 0
    };
  }
  function payApproveLock(month, opts) {
    if (!canApproveLeave()) { showToast('Chỉ Admin & Ban Quản Lý mới được DUYỆT chốt công.', 'error'); return false; }
    const m = String(month || '');
    const lock = payLockOf(m);
    if (!lock) { showToast('Chưa có bản trình chốt công cho kỳ này.', 'info'); return false; }
    if (lock.status !== 'cho_duyet') { showToast('Bản chốt công không ở trạng thái chờ duyệt.', 'info'); return false; }
    const drift = payDriftOfLock(lock);
    if (drift.changedCount > 0) {
      showToast(`Số liệu đã ĐỔI sau khi trình (${drift.changedCount} dòng) — cần TRÌNH LẠI bản chốt trước khi duyệt.`, 'error');
      return false;
    }
    const now = new Date().toISOString();
    const who = payWho();
    lock.status = 'da_chot';
    lock.approvedBy = who; lock.approvedByName = who; lock.approvedAt = now;
    lock.selfApproved = (lock.preparedBy === who);
    lock.approveNote = String((opts && opts.note) || '').trim();
    lock.updatedAt = now;
    saveHrData(['hrPayLocks']);
    renderHrView();
    showToast(`Đã DUYỆT CHỐT CÔNG kỳ ${ciMonthShort(m)} (${lock.rows.length} dòng)${lock.selfApproved ? ' — người trình cũng là người duyệt' : ''}.`, 'success');
    return true;
  }
  function payReopenLock(month, reason) {
    if (!state.currentUser || state.currentUser.role !== 'admin') {
      showToast('Chỉ Quản Trị mới được MỞ KHÓA kỳ công.', 'error');
      return false;
    }
    const why = String(reason || '').trim();
    if (!why) { showToast('Vui lòng nhập lý do mở khóa kỳ công.', 'error'); return false; }
    const m = String(month || '');
    const lock = payLockOf(m);
    if (!lock) return false;
    const now = new Date().toISOString();
    lock.reopenHistory = Array.isArray(lock.reopenHistory) ? lock.reopenHistory : [];
    lock.reopenHistory.push({ by: payWho(), at: now, reason: why, version: Number(lock.version) || 0 });
    lock.status = 'da_mo_khoa';
    lock.version = (Number(lock.version) || 0) + 1;
    lock.updatedAt = now;
    saveHrData(['hrPayLocks']);
    renderHrView();
    showToast(`Đã MỞ KHÓA kỳ ${ciMonthShort(m)} (version ${lock.version}) — cần trình chốt lại. Lý do: ${why}`, 'info');
    return true;
  }
  // ── GIAO DIỆN THẺ "CHỐT CÔNG LƯƠNG" ────────────────────────────
  function payLockMonthOf() {
    const el = document.getElementById('hr-pay-month');
    const v = el ? String(el.value || '') : '';
    if (/^\d{4}-\d{2}$/.test(v)) return v;
    return ciReadUi().month || ciDefaultMonth();
  }
  function payLockBtnStateHtml(lock) {
    const st = lock ? (PAY_LOCK_STATUS[lock.status] || PAY_LOCK_STATUS.cho_duyet) : { label: 'Chưa chốt', cls: 'none' };
    let html = `<span class="pay-lock-state is-${st.cls}">${escapeHTML(st.label)}</span>`;
    if (lock) {
      html += `<span class="pay-lock-meta">v${Number(lock.version) || 1} · băm ${escapeHTML(String(lock.hash || '').slice(0, 10))}…</span>`;
      if (lock.preparedByName) html += `<span class="pay-lock-meta">Trình: ${escapeHTML(lock.preparedByName)}${lock.preparedAt ? ' · ' + escapeHTML(String(lock.preparedAt).slice(0, 16).replace('T', ' ')) : ''}</span>`;
      if (lock.approvedByName) html += `<span class="pay-lock-meta">Duyệt: ${escapeHTML(lock.approvedByName)}${lock.approvedAt ? ' · ' + escapeHTML(String(lock.approvedAt).slice(0, 16).replace('T', ' ')) : ''}</span>`;
      if (lock.selfApproved) html += `<span class="pay-lock-meta is-warn">⚠ Người trình cũng là người duyệt</span>`;
      if (lock.disputeUntil) html += `<span class="pay-lock-meta">Hạn khiếu nại: ${escapeHTML(fmtDateDMY(lock.disputeUntil))}</span>`;
    }
    return html;
  }
  function hrPayCardIsOpen() {
    const el = document.getElementById('hr-pay-card');
    return !!(el && el.classList && !el.classList.contains('hr-card-hidden'));
  }
  function renderHrPayCard() {
    const body = document.getElementById('hr-pay-body');
    if (!body) return;
    const month = payLockMonthOf();
    const mEl = document.getElementById('hr-pay-month');
    if (mEl && mEl.value !== month) mEl.value = month;
    const lock = payLockOf(month);
    const scan = payLockScan(month);
    const locked = !!(lock && lock.status === 'da_chot');
    const drift = lock ? payDriftOfLock(lock) : { changedCount: 0 };
    const totalHc = scan.totals.reduce((s, t) => s + t.hcMin, 0);
    const totalTc = scan.totals.reduce((s, t) => s + t.tcMin, 0);
    const totalOt = scan.totals.reduce((s, t) => s + t.otMin, 0);
    const chips = `<div class="hr-stat-chips">
        <span class="hr-stat-chip">Kỳ: <strong>${escapeHTML(ciMonthShort(month))}</strong></span>
        <span class="hr-stat-chip">Dòng: <strong>${scan.rows.length}</strong></span>
        <span class="hr-stat-chip">Nhân viên: <strong>${scan.totals.length}</strong></span>
        <span class="hr-stat-chip">Giờ HC: <strong>${escapeHTML(fmtHm(totalHc))}</strong></span>
        <span class="hr-stat-chip">TC ghi nhận: <strong>${escapeHTML(fmtHm(totalOt))}</strong> / ${escapeHTML(fmtHm(totalTc))}</span>
        ${scan.blockers.length ? `<span class="hr-stat-chip is-danger">Phải xử lý: <strong>${scan.blockers.length}</strong></span>` : '<span class="hr-stat-chip">Đủ điều kiện chốt ✓</span>'}
        ${scan.warns.length ? `<span class="hr-stat-chip is-warn">Ngoại lệ: <strong>${scan.warns.length}</strong></span>` : ''}
      </div>`;
    const driftHtml = (drift.changedCount > 0)
      ? `<div class="pay-lock-drift">⚠ Số liệu đã ĐỔI sau khi chốt/trình: <strong>${drift.changedCount}</strong> dòng
          — bản đã chốt KHÔNG tự đổi (dùng để đối chiếu). Xem chi tiết ở bảng đối chiếu hoặc trình lại bản chốt.</div>` : '';
    const blockerHtml = scan.blockers.length
      ? `<div class="pay-lock-blockers"><div class="pay-lock-blockers-head">Phải xử lý trước khi chốt (${scan.blockers.length})</div>
          <ul>${scan.blockers.slice(0, 40).map(b => `<li><strong>${escapeHTML(b.employeeName)}</strong> · ${escapeHTML(fmtDateDMY(b.date))} — ${escapeHTML(b.reasons.join(' · '))}</li>`).join('')}
          ${scan.blockers.length > 40 ? `<li>… và ${scan.blockers.length - 40} dòng khác</li>` : ''}</ul></div>` : '';
    const signSet = new Set(((lock && lock.paperSigned) || []).map(x => x && x.employeeId));
    const rowsHtml = scan.totals.map(t => `<tr>
        <td><strong>${escapeHTML(t.employeeName)}</strong><div class="ci-sub">${escapeHTML(t.dept || '—')}${t.empCode ? ' · ' + escapeHTML(t.empCode) : ''}</div></td>
        <td class="text-right">${t.days}</td>
        <td class="text-right">${escapeHTML(fmtHm(t.hcMin))}</td>
        <td class="text-right"><strong>${escapeHTML(fmtHm(t.tcMin))}</strong></td>
        <td class="text-right">${escapeHTML(fmtHm(t.otMin))}</td>
        <td class="text-right">${t.otRejectedMin ? escapeHTML(fmtHm(t.otRejectedMin)) : '—'}</td>
        <td class="text-right">${lock
          ? `<button type="button" class="btn btn-outline btn-sm" data-pay="lock" data-pay-paper="${escapeHTML(t.employeeId)}" title="Đánh dấu đã thu phiếu giấy đã ký">${signSet.has(t.employeeId) ? '✓ Đã thu' : 'Chưa thu'}</button>`
          : '—'}</td>
      </tr>`).join('');
    body.innerHTML = `${chips}
      <div class="pay-lock-statebar">${payLockBtnStateHtml(lock)}</div>
      ${driftHtml}${blockerHtml}
      <div class="table-responsive table-scroll" style="max-height:46vh;">
        <table class="data-table tbl-pin1">
          <thead><tr>
            <th>Nhân Viên</th><th class="text-right">Ngày công</th><th class="text-right">Giờ HC</th>
            <th class="text-right">Giờ TC</th><th class="text-right">TC ghi nhận</th><th class="text-right">TC hủy</th>
            <th class="text-right">Phiếu giấy</th>
          </tr></thead>
          <tbody>${rowsHtml || '<tr><td colspan="7" class="text-center" style="padding:18px;color:var(--text-muted);">Chưa có dữ liệu công trong kỳ này.</td></tr>'}</tbody>
        </table>
      </div>
      <p class="ci-pay-hint" style="margin-top:8px;">
        ${locked ? 'Kỳ đã CHỐT CÔNG: số liệu trên là BẢN ĐÃ CHỐT (bất biến). Muốn sửa phải Mở Khóa Kỳ (chỉ Quản Trị).'
          : 'Chốt công yêu cầu: mọi dòng TC vượt đơn / thiếu giờ / bất thường phải được Xử lý trước. Bản chốt lưu ảnh chụp + luật tính + cấu hình ca + mã băm.'}
      </p>`;
    hrScheduleIcons();
  }
  // ── MODAL TRÌNH / DUYỆT / MỞ KHÓA CHỐT CÔNG ─────────────────────
  function payLockModalInfoHtml(act, month) {
    const lock = payLockOf(month);
    const scan = payLockScan(month);
    const totalHc = scan.totals.reduce((s, t) => s + t.hcMin, 0);
    const totalTc = scan.totals.reduce((s, t) => s + t.tcMin, 0);
    const totalOt = scan.totals.reduce((s, t) => s + t.otMin, 0);
    let html = `<div class="ci-pay-grid">
        <div><span>Kỳ</span><strong>${escapeHTML(ciMonthShort(month))}</strong></div>
        <div><span>Dòng công</span><strong>${scan.rows.length} · ${scan.totals.length} nhân viên</strong></div>
        <div><span>Giờ HC</span><strong>${escapeHTML(fmtHm(totalHc))}</strong></div>
        <div><span>TC ghi nhận / TC máy</span><strong>${escapeHTML(fmtHm(totalOt))} / ${escapeHTML(fmtHm(totalTc))}</strong></div>
      </div>`;
    if (act === 'prepare') {
      html += `<div class="ci-pay-tags">
        ${scan.blockers.length ? `<span class="ci-pay-gap">Còn ${scan.blockers.length} dòng phải xử lý</span>` : '<span class="ci-pay-ok">Đủ điều kiện chốt ✓</span>'}
        ${scan.warns.length ? `<span class="ci-pay-gap">${scan.warns.length} dòng ngoại lệ (đi muộn/về sớm/chưa bố trí…)</span>` : ''}
      </div>`;
      if (scan.blockers.length) {
        html += `<ul class="pay-lock-modal-list">${scan.blockers.slice(0, 8).map(b => `<li><strong>${escapeHTML(b.employeeName)}</strong> · ${escapeHTML(fmtDateDMY(b.date))} — ${escapeHTML(b.reasons.join(' · '))}</li>`).join('')}
          ${scan.blockers.length > 8 ? `<li>… và ${scan.blockers.length - 8} dòng khác</li>` : ''}</ul>`;
      }
    } else if (act === 'approve') {
      const drift = lock ? payDriftOfLock(lock) : { changedCount: 0 };
      html += `<div class="ci-pay-tags">
        ${lock ? `<span class="ci-pay-ok">Bản trình v${Number(lock.version) || 1}</span>
          <span class="ci-pay-ok">Người trình: ${escapeHTML(lock.preparedByName || '—')}</span>
          <span class="ci-pay-ok">Băm ${escapeHTML(String(lock.hash || '').slice(0, 12))}…</span>` : '<span class="ci-pay-gap">Chưa có bản trình</span>'}
        ${drift.changedCount ? `<span class="ci-pay-gap">⚠ Số liệu đã đổi ${drift.changedCount} dòng — phải trình lại</span>` : ''}
      </div>`;
    } else {
      html += `<div class="ci-pay-tags">
        ${lock ? `<span class="ci-pay-ok">Trạng thái: ${escapeHTML((PAY_LOCK_STATUS[lock.status] || {}).label || lock.status)}</span>
          <span class="ci-pay-ok">v${Number(lock.version) || 1}</span>
          ${lock.approvedByName ? `<span class="ci-pay-ok">Duyệt: ${escapeHTML(lock.approvedByName)}</span>` : ''}` : ''}
      </div>`;
      const hist = (lock && Array.isArray(lock.reopenHistory)) ? lock.reopenHistory.slice(-3) : [];
      if (hist.length) html += `<ul class="pay-lock-modal-list">${hist.map(h => `<li>${escapeHTML(String(h.at || '').slice(0, 16).replace('T', ' '))} · ${escapeHTML(h.by || '')} — ${escapeHTML(h.reason || '')}</li>`).join('')}</ul>`;
    }
    return html;
  }
  function openPayLockModal(action) {
    const act = action === 'approve' ? 'approve' : (action === 'reopen' ? 'reopen' : 'prepare');
    if (act === 'prepare' && !requirePayLock()) return;
    if (act === 'approve' && !canApproveLeave()) { showToast('Chỉ Admin & Ban Quản Lý mới được duyệt chốt công.', 'error'); return; }
    if (act === 'reopen' && !(state.currentUser && state.currentUser.role === 'admin')) { showToast('Chỉ Quản Trị mới được mở khóa kỳ công.', 'error'); return; }
    const modal = document.getElementById('modal-pay-lock');
    if (!modal) return;
    const month = payLockMonthOf();
    const actEl = document.getElementById('pay-lock-action');
    if (actEl) actEl.value = act;
    const mEl = document.getElementById('pay-lock-month');
    if (mEl) mEl.value = month;
    const info = document.getElementById('pay-lock-info');
    if (info) info.innerHTML = payLockModalInfoHtml(act, month);
    const title = document.getElementById('pay-lock-title');
    if (title) title.innerHTML = act === 'approve' ? '<i data-lucide="badge-check"></i> Duyệt Chốt Công'
      : (act === 'reopen' ? '<i data-lucide="lock-open"></i> Mở Khóa Kỳ Công' : '<i data-lucide="send"></i> Trình Chốt Công');
    const disputeG = document.getElementById('pay-lock-dispute-group');
    if (disputeG) disputeG.hidden = act !== 'prepare';
    const reqEl = document.getElementById('pay-lock-req');
    if (reqEl) reqEl.style.display = act === 'reopen' ? '' : 'none';
    const note = document.getElementById('pay-lock-note');
    if (note) note.value = '';
    const ok = document.getElementById('btn-pay-lock-ok');
    if (ok) {
      ok.className = act === 'reopen' ? 'btn btn-danger' : (act === 'approve' ? 'btn btn-success' : 'btn btn-primary');
      ok.innerHTML = act === 'reopen' ? '<i data-lucide="lock-open"></i> Mở Khóa'
        : (act === 'approve' ? '<i data-lucide="badge-check"></i> Duyệt Chốt' : '<i data-lucide="send"></i> Trình Chốt');
    }
    modal.classList.add('show');
    hrScheduleIcons();
  }
  function closePayLockModal() {
    document.getElementById('modal-pay-lock')?.classList.remove('show');
  }
  function payLockSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    const act = (document.getElementById('pay-lock-action') || {}).value || 'prepare';
    const month = String((document.getElementById('pay-lock-month') || {}).value || '').trim();
    const note = String((document.getElementById('pay-lock-note') || {}).value || '').trim();
    const days = Number((document.getElementById('pay-lock-dispute') || {}).value || 0);
    if (!/^\d{4}-\d{2}$/.test(month)) { showToast('Chọn kỳ (tháng) hợp lệ.', 'error'); return; }
    if (act === 'prepare') { if (payPrepareLock(month, { note, disputeDays: days }).ok) closePayLockModal(); return; }
    if (act === 'approve') { if (payApproveLock(month, { note })) closePayLockModal(); return; }
    if (act === 'reopen') {
      if (!note) { showToast('Bắt buộc nhập LÝ DO mở khóa.', 'error'); return; }
      if (payReopenLock(month, note)) closePayLockModal();
    }
  }
  // ── IN PHIẾU CÔNG CÁ NHÂN (ký giấy) — 20/10/2026 ────────────────
  function paySlipRowsOf(month) {
    const lock = payLockOf(month);
    const useLock = !!(lock && Array.isArray(lock.rows) && lock.rows.length && (lock.status === 'da_chot' || lock.status === 'cho_duyet'));
    const scan = useLock ? null : payLockScan(month);
    const rows = useLock ? lock.rows.slice() : scan.rows.slice();
    return { lock, rows, fromLock: useLock };
  }
  function paySlipPagesHtml(month) {
    const { lock, rows, fromLock } = paySlipRowsOf(month);
    const byEmp = new Map();
    rows.forEach(r => {
      if (!byEmp.has(r.employeeId)) byEmp.set(r.employeeId, []);
      byEmp.get(r.employeeId).push(r);
    });
    const signedSet = new Set(((lock && lock.paperSigned) || []).map(x => x && x.employeeId));
    const statusTxt = fromLock
      ? (lock.status === 'da_chot' ? `ĐÃ CHỐT · ${lock.approvedByName || ''}` : `BẢN TRÌNH CHỜ DUYỆT · ${lock.preparedByName || ''}`)
      : 'BẢN NHÁP — CHƯA CHỐT';
    const hashTxt = fromLock ? String(lock.hash || '') : payHashStr(JSON.stringify(rows));
    const dispute = (fromLock && lock.disputeUntil) ? fmtDateDMY(lock.disputeUntil) : '';
    const pages = [...byEmp.entries()].map(([empId, list]) => {
      list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const name = list[0].employeeName || hrEmpName(empId);
      const code = list[0].empCode || '';
      const dept = list[0].dept || '';
      let hc = 0, tc = 0, ot = 0, days = 0;
      const body = list.map(r => {
        hc += Number(r.hc) || 0; tc += Number(r.tc) || 0; ot += Number(r.otAcceptedMin) || 0;
        if ((Number(r.hc) || 0) > 0 || (Number(r.tc) || 0) > 0) days += 1;
        const dow = (() => { try { return HR_DOW_SHORT[new Date(r.date + 'T00:00:00').getDay()] || ''; } catch (e) { return ''; } })();
        return `<tr>
          <td class="ps-c">${escapeHTML(fmtDateDMY(r.date))}</td>
          <td class="ps-c">${escapeHTML(dow)}</td>
          <td class="ps-c">${escapeHTML(fmtHm(r.hc))}</td>
          <td class="ps-c">${escapeHTML(fmtHm(r.tc))}</td>
          <td class="ps-c"><strong>${escapeHTML(fmtHm(r.otAcceptedMin))}</strong></td>
          <td>${escapeHTML((r.verdict === 'ok' ? '' : (r.note || '')) + (r.otRejectedMin ? ` (hủy TC ${fmtHm(r.otRejectedMin)})` : ''))}</td>
        </tr>`;
      }).join('');
      return `<div class="payslip-page" data-pay-slip="${escapeHTML(empId)}">
        <div class="ps-head">
          <div class="ps-brand">NHÀ MÁY NGỌC SƠN THANH HÓA</div>
          <div class="ps-title">PHIẾU XÁC NHẬN CÔNG THÁNG ${escapeHTML(ciMonthShort(month))}</div>
          <div class="ps-status">${escapeHTML(statusTxt)}</div>
        </div>
        <div class="ps-info">
          <span><strong>Họ tên:</strong> ${escapeHTML(name)}</span>
          <span><strong>Mã NV:</strong> ${escapeHTML(code || '—')}</span>
          <span><strong>Bộ phận:</strong> ${escapeHTML(dept || '—')}</span>
        </div>
        <table class="ps-table">
          <thead><tr>
            <th>Ngày</th><th>Thứ</th><th>Giờ HC</th><th>Giờ TC</th><th>TC ghi nhận</th><th>Ghi chú</th>
          </tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr>
            <td colspan="2" class="ps-c"><strong>TỔNG (${days} ngày)</strong></td>
            <td class="ps-c"><strong>${escapeHTML(fmtHm(hc))}</strong></td>
            <td class="ps-c"><strong>${escapeHTML(fmtHm(tc))}</strong></td>
            <td class="ps-c"><strong>${escapeHTML(fmtHm(ot))}</strong></td>
            <td></td>
          </tr></tfoot>
        </table>
        <div class="ps-rules">
          Quy tắc tính: giờ vào làm tròn LÊN mốc 30 phút, giờ ra làm tròn XUỐNG mốc 30 phút ·
          nghỉ của ca đặt giữa ca · ngày nghỉ/lễ đi làm tính toàn bộ là TC ·
          tăng ca chỉ tính phần sau giờ hết ca theo khối 30 phút (làm tròn xuống) và phải đăng ký trước.
          ${dispute ? `<br><strong>Hạn khiếu nại: ${escapeHTML(dispute)}.</strong>` : ''}
        </div>
        <div class="ps-sign">
          <div><span>Người lao động</span><em>(Ký, ghi rõ họ tên)</em></div>
          <div><span>Trưởng bộ phận</span><em>(Ký, ghi rõ họ tên)</em></div>
          <div><span>Kế toán / Quản trị</span><em>(Ký, ghi rõ họ tên)</em></div>
        </div>
        <div class="ps-foot">
          Mã đối chiếu: <strong>${escapeHTML(hashTxt)}</strong> · In lúc ${escapeHTML(new Date().toLocaleString('vi-VN'))}
          · Trạng thái phiếu giấy: <strong>${signedSet.has(empId) ? 'ĐÃ THU' : 'CHƯA THU'}</strong>
        </div>
      </div>`;
    }).join('');
    return pages || '<div class="payslip-page"><p style="padding:24px;text-align:center;">Chưa có dữ liệu công trong kỳ này.</p></div>';
  }
  function renderPayPrintPreview(month) {
    const m = /^\d{4}-\d{2}$/.test(String(month || '')) ? String(month) : payLockMonthOf();
    const prev = document.getElementById('pay-print-preview');
    if (prev) prev.innerHTML = paySlipPagesHtml(m);
    const title = document.getElementById('pay-print-title');
    if (title) title.textContent = `Phiếu Công Tháng ${ciMonthShort(m)}`;
    return m;
  }
  function openPayPrintModal() {
    if (!requirePayLock()) return;
    const modal = document.getElementById('modal-pay-print');
    if (!modal) return;
    const month = payLockMonthOf();
    renderPayPrintPreview(month);
    const mEl = document.getElementById('pay-print-month');
    if (mEl) mEl.value = month;
    modal.classList.add('show');
    hrScheduleIcons();
  }
  function closePayPrintModal() {
    document.getElementById('modal-pay-print')?.classList.remove('show');
  }
  function doPayPrint() {
    const area = document.getElementById('pay-print-area');
    const prev = document.getElementById('pay-print-preview');
    if (!area || !prev) return;
    area.innerHTML = prev.innerHTML;
    document.body.classList.add('pay-printing');
    try {
      if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
    } finally {
      setTimeout(() => document.body.classList.remove('pay-printing'), 900);
    }
  }
  // Đánh dấu ĐÃ THU phiếu giấy (ký xong) — lưu vào bản chốt để đối chiếu
  function payMarkPaperSigned(employeeId, on) {
    if (!requirePayLock()) return false;
    if (!employeeId) return false;
    const month = payLockMonthOf();
    const lock = payLockOf(month);
    if (!lock) { showToast('Chưa có bản chốt công cho kỳ này — không đánh dấu được phiếu giấy.', 'error'); return false; }
    lock.paperSigned = Array.isArray(lock.paperSigned) ? lock.paperSigned : [];
    const i = lock.paperSigned.findIndex(x => x && x.employeeId === employeeId);
    if (on) {
      const rec = { employeeId, at: new Date().toISOString(), by: payWho() };
      if (i >= 0) lock.paperSigned[i] = rec; else lock.paperSigned.push(rec);
    } else if (i >= 0) {
      lock.paperSigned.splice(i, 1);
    }
    lock.updatedAt = new Date().toISOString();
    saveHrData(['hrPayLocks']);
    renderHrPayCard();
    return true;
  }
  function paySlipCount(month) {
    const { rows } = paySlipRowsOf(month || payLockMonthOf());
    return new Set(rows.map(r => r.employeeId)).size;
  }
  return {
    PAY_LOCK_STATUS,
    payLockOf,
    payRuleSetOf,
    payShiftSnapOf,
    payHashStr,
    payLockScan,
    payPrepareLock,
    payDriftOfLock,
    payApproveLock,
    payReopenLock,
    payLockMonthOf,
    payLockBtnStateHtml,
    hrPayCardIsOpen,
    renderHrPayCard,
    payLockModalInfoHtml,
    openPayLockModal,
    closePayLockModal,
    payLockSubmit,
    paySlipRowsOf,
    paySlipPagesHtml,
    renderPayPrintPreview,
    openPayPrintModal,
    closePayPrintModal,
    doPayPrint,
    payMarkPaperSigned,
    paySlipCount
  };
}