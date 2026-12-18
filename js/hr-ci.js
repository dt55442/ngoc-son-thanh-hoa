// ??????????????????????????????????????????????????????????????????
// js/hr-ci.js ? N?P GI? T? M?Y CH?M C?NG (EXCEL) + ??I CHI?U B? TR? ? M?Y
// ??????????????????????????????????????????????????????????????????
// T?ch t? js/hr.js (??t 1 ? l?t c?t 3). KH?NG import hr.js ?? tr?nh v?ng l?p:
// hr.js g?i initHrCi(ctx) m?t l?n v? truy?n c?c ph? thu?c (state, saveHrData,
// renderHrView, escapeHTML, ...). H?nh vi / schema d? li?u / t?n export c?a
// hr.js gi? nguy?n.
// ??????????????????????????????????????????????????????????????????
export function initHrCi(ctx) {
  const {
    HR_IMPORT_MAX_COLS, HR_IMPORT_MAX_ROWS, HR_ROWS_PAGE, LEAVE_WORK_HOURS_PER_DAY, attRecordOf, attStatusOf, canApproveLeave, canPayLock, checkinRecordOfMap, ensureAttRecord,
    ensureXlsx, escapeHTML, fmtDateDMY, fmtHm, fmtHour, hideTreLoading, hrAssignmentInterval, hrAssignmentScheduleOf, hrAssignmentStartMin, hrEmpById,
    hrEmpDept, hrEmpName, hrIsRestDay, hrMoreRowHtml, hrNormCode, hrNormNameKey, hrPosName, hrRowsLimit, hrScheduleIcons, hrSheetUsedRange,
    hrShiftCfg, hrShiftDateISO, hrShiftRange, hrSplitHoursHCDate, hrSplitHoursHCMin, hrStripDiacritics, hrTodayISO, leaveDurationText, openOvertimeModal, overtimeEffectivePlannedMin,
    renderHrView, requireEditPermission, requirePayApply, requirePayLock, saveHrData, showToast, showTreLoading, state, trackDeleted
  } = ctx || {};
  // ─── 8) NẠP GIỜ TỪ MÁY CHẤM CÔNG (EXCEL) + ĐỐI CHIẾU ─────────────
  // Máy xuất file mỗi hãng một kiểu — TỰ NHẬN CỘT (Mã NV/Tên, Ngày, Giờ vào,
  // Giờ ra). Máy xuất từng LẦN QUÉT (cột "Thời gian"): gộp theo NV+ngày,
  // lần quét ĐẦU = giờ vào, lần CUỐI = giờ ra. Giờ máy chỉ dùng ĐỐI CHIẾU +
  // ÁP DỤNG (tự chấm Đi làm cho ngày thiếu/lech), không ghi đè đơn nghỉ đã duyệt.
  function ciNormTime(v) {
    if (v instanceof Date) return `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}`;
    if (typeof v === 'number' && isFinite(v)) return ciTimeFromNum(v);
    const s = String(v || '').trim();
    let m = s.match(/(\d{1,2})[:h](\d{2})/);
    if (m) return `${String(+m[1]).padStart(2, '0')}:${m[2]}`;
    if (/^\d{3,4}$/.test(s)) { const t = s.padStart(4, '0'); return `${t.slice(0, 2)}:${t.slice(2)}`; }
    // Ô GIỜ lưu dạng SỐ của Excel: 0.295 = 07:05 · 45000.295 = serial + giờ
    if (/^\d+(?:[.,]\d+)?$/.test(s)) return ciTimeFromNum(Number(s.replace(',', '.')));
    return '';
  }
  // Số Excel (phân số ngày 0..1 HOẶC serial datetime) -> 'HH:mm'
  function ciTimeFromNum(n) {
    if (!isFinite(n)) return '';
    let frac = -1;
    if (n >= 0 && n < 1) frac = n;
    else if (n >= 1 && n < 60000) frac = n - Math.floor(n);
    if (frac < 0) return '';
    const mins = Math.round(frac * 1440) % 1440;
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  // Serial ngày của Excel (1899-12-30 = 0) -> { date, time } — KHÔNG lệch múi giờ
  function ciSerialToDateTime(n) {
    const days = Math.floor(n);
    const mins = Math.round((n - days) * 1440) % 1440;
    const dt = new Date(Date.UTC(1899, 11, 30) + days * 86400000);
    return {
      date: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`,
      time: `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
    };
  }
  // Giải mã 1 ô Ngày / Ngày-giờ -> { date 'yyyy-mm-dd', time 'HH:mm' | '' }
  function ciNormDateTime(v) {
    if (v instanceof Date) {
      return { date: `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`,
               time: `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}` };
    }
    if (typeof v === 'number' && isFinite(v)) {
      // 20000..80000 = serial ngày của Excel (1954..2119); < 1 = chỉ có giờ
      if (v >= 20000 && v < 80000) return ciSerialToDateTime(v);
      return { date: '', time: ciTimeFromNum(v) };
    }
    const s = String(v || '').trim();
    // Ô NGÀY lưu dạng SỐ của Excel (file máy xuất không định dạng ngày)
    if (/^\d{5}(?:[.,]\d+)?$/.test(s)) {
      const n = Number(s.replace(',', '.'));
      if (n >= 20000 && n < 80000) return ciSerialToDateTime(n);
    }
    // Thử định dạng ISO (yyyy-MM-dd [HH:mm]) TRƯỚC để regex dd/MM không khớp nhầm "2024-06-05"
    let m = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{1,2})[:h.](\d{2}))?/);
    if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? ciNormTime(`${m[4]}:${m[5]}`) : '' };
    m = s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[ T]+(\d{1,2})[:h.](\d{2}))?/); // dd/MM/yyyy [HH:mm]
    if (m) {
      let y = +m[3]; if (y < 100) y += 2000;
      return { date: `${y}-${String(+m[2]).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`,
               time: m[4] ? ciNormTime(`${m[4]}:${m[5]}`) : '' };
    }
    return { date: '', time: '' };
  }

  // Tìm dòng tiêu đề: quét ~20 dòng đầu (file máy chấm công có các dòng đầu trang
  // "Công ty TNHH..." / "BÁO CÁO DỮ LIỆU CHẤM CÔNG" / "Từ ngày... Đến ngày...")
  function ciFindHeaderRow(aoa) {
    const limit = Math.min(aoa.length, 20);
    for (let r = 0; r < limit; r++) {
      const cells = (aoa[r] || []).map(h => hrStripDiacritics(String(h ?? '')));
      if (!cells.length) continue;
      const hasCode = cells.some(h => /ma ?nv|ma nhan vien|user ?id|userid/.test(h));
      const hasName = cells.some(h => /ho ?ten|ten nhan vien|^ten$|name/.test(h));
      const hasDate = cells.some(h => /ngay|date/.test(h));
      if ((hasCode || hasName) && hasDate) return r;
    }
    return -1;
  }
  // Tự nhận cột theo tiêu đề (bỏ dấu, không phân biệt hoa/thường)
  function ciAutoMapCols(headers) {
    const norm = headers.map(h => hrStripDiacritics(h));
    const find = (pred) => norm.findIndex(pred);
    const col = {
      code:     find(h => /ma ?nv|ma nhan vien|ma ?the|user ?id|userid|enroll|ma ?so/.test(h)),
      name:     find(h => /ho ?ten|ten nhan vien|^ten$|name/.test(h)),
      dept:     find(h => /phong ?ban|bo ?phan|department|dept/.test(h)),
      date:     find(h => /ngay|date/.test(h) && !/ngay ?gio|thoi ?gian/.test(h)),
      timeIn:   find(h => /gio ?vao|check ?in|^in$|vao ?lam/.test(h)),
      timeOut:  find(h => /gio ?ra|check ?out|^out$/.test(h)),
      dateTime: find(h => /thoi ?gian|ngay ?gio|time|checkpoint/.test(h)),
      // Các cột "Lần 1".."Lần N" — máy chấm công xuất mỗi lần quét một cột (ngang)
      punchCols: norm
        .map((h, i) => ({ h, i }))
        .filter(x => /^lan\s*\d+$/.test(x.h))
        .sort((a, b) => (parseInt(a.h.replace(/\D/g, ''), 10) || 0) - (parseInt(b.h.replace(/\D/g, ''), 10) || 0))
        .map(x => x.i)
    };
    // Không có cột Ngày riêng -> cột "Thời gian/Ngày giờ" chính là datetime từng lần quét
    if (col.date === -1 && col.dateTime !== -1) { col.date = col.dateTime; col.dateTime = -1; }
    return col;
  }
  function ciResolveEmployee(code, name) {
    const list = state.hrEmployees || [];
    const codeK = hrNormCode(code);
    const nameK = hrNormNameKey(name);
    // 1) Mã NV đã CHUẨN HOÁ: "NV 001" ≡ "nv001" ≡ số 1 (máy hay xuất mã khác kiểu)
    if (codeK) {
      const byCode = list.filter(e => hrNormCode(e.code) === codeK);
      if (byCode.length === 1) return byCode[0];
    }
    // 2) Họ tên CHUẨN HOÁ (bỏ dấu, gộp khoảng trắng) — chỉ nhận khi DUY NHẤT
    if (nameK) {
      const byName = list.filter(e => hrNormNameKey(e.name) === nameK);
      if (byName.length === 1) return byName[0];
    }
    // 3) Dự phòng: so khớp tuyệt đối như trước (tên có ký tự đặc biệt)
    const byCode2 = code ? list.find(e => String(e.code || '').trim().toLowerCase() === String(code).trim().toLowerCase()) : null;
    if (byCode2) return byCode2;
    const byName2 = name ? list.find(e => String(e.name || '').trim().toLowerCase() === String(name).trim().toLowerCase()) : null;
    return byName2 || null;
  }


  // Đọc lại ánh xạ + nhập sheet vào state.hrCheckins.
  // Hỗ trợ 3 kiểu file máy chấm công:
  //   (a) từng dòng 1 NGÀY có cột Giờ vào / Giờ ra riêng;
  //   (b) từng dòng 1 LẦN QUÉT (cột "Thời gian" datetime) -> gộp theo NV+ngày;
  //   (c) lưới cột "Lần 1".."Lần N" (mỗi dòng 1 ngày, các lần quét nằm ngang,
  //       giờ HH:MM:SS) -> lần đầu = vào, lần cuối = ra.
  function importCheckinsFromSheet(aoa, col, fileName) {
    const res = { punches: 0, added: 0, updated: 0, unmatched: [], matched: 0 };
    const hasInOut = col.timeIn !== -1;                 // kiểu (a): dòng theo NGÀY
    const punchCols = (col.timeIn === -1 && Array.isArray(col.punchCols)) ? col.punchCols : []; // kiểu (c)
    const punches = []; // [{empId, date, time}] — cho kiểu (b) và (c)
    for (let r = 1; r < aoa.length; r++) {
      const row = aoa[r];
      if (!row || !row.length) continue;
      const get = i => (i === undefined || i === null || i < 0) ? '' : row[i];
      const emp = ciResolveEmployee(get(col.code), get(col.name));
      if (!emp) {
        const key = String(get(col.code) || get(col.name) || '').trim();
        if (key && !res.unmatched.some(u => u.key === key && u.row === r + 1)) {
          res.unmatched.push({ key, row: r + 1, name: String(get(col.name) || '').trim(), dept: String(get(col.dept) || '').trim() });
        }
        continue;
      }
      if (hasInOut) {
        // Kiểu (a): dòng theo ngày, giờ vào/ra riêng
        const dt = ciNormDateTime(get(col.date));
        if (!dt.date) continue;
        const inT = ciNormTime(get(col.timeIn));
        const outT = ciNormTime(get(col.timeOut));
        if (!inT && !outT) continue;
        res.punches++;
        if (upsertCheckin(emp.id, dt.date, inT, outT, 1, fileName, [inT, outT].filter(Boolean))) res.added++; else res.updated++;
      } else if (punchCols.length) {
        // Kiểu (c): lưới cột "Lần 1..N" — mỗi dòng 1 ngày, thời gian HH:MM(:SS)
        const dt = ciNormDateTime(get(col.date));
        if (!dt.date) continue;
        const times = punchCols.map(i => ciNormTime(get(i))).filter(Boolean).sort();
        if (!times.length) continue; // ngày không quét (nghỉ) -> bỏ qua
        times.forEach(t => punches.push({ empId: emp.id, date: dt.date, time: t }));
        res.punches += times.length;
      } else {
        // Kiểu (b): từng lần quét — cột Ngày (datetime) chứa cả ngày & giờ
        const dt = ciNormDateTime(get(col.date));
        if (!dt.date || !dt.time) continue;
        punches.push({ empId: emp.id, date: dt.date, time: dt.time });
        res.punches++;
      }
    }
    if (!hasInOut && punches.length) {
      // Gộp lần quét theo NV + ngày (chung cho kiểu b & c)
      const groups = {};
      punches.forEach(p => { (groups[`${p.empId}|${p.date}`] = groups[`${p.empId}|${p.date}`] || []).push(p.time); });
      Object.keys(groups).forEach(k => {
        const [empId, date] = k.split('|');
        const times = [...groups[k]].sort();
        if (upsertCheckin(empId, date, times[0], times.length > 1 ? times[times.length - 1] : '', times.length, fileName, times)) res.added++; else res.updated++;
      });
    }
    res.matched = res.added + res.updated;
    saveHrData();
    return res;
  }
  // Upsert 1 bản ghi giờ máy. Trả về true nếu thêm mới, false nếu cập nhật.
  // punchTimes = ĐỦ danh sách lần quét trong ngày (phục vụ đối chiếu/audit)
  function upsertCheckin(employeeId, date, inT, outT, punchCount, fileName, punchTimes) {
    const rec = (state.hrCheckins || []).find(c => c.employeeId === employeeId && c.date === date);
    const now = new Date().toISOString();
    const times = Array.isArray(punchTimes) ? punchTimes.filter(Boolean) : null;
    if (rec) {
      // Giữ lần quẹt SỚM NHẤT làm giờ vào, MUỘN NHẤT làm giờ ra (file có thể
      // nhiều dòng / nhiều lần quét cho cùng 1 ngày) — nạp lại vẫn idempotent.
      if (inT) rec.in = (rec.in && rec.in < inT) ? rec.in : inT;
      if (outT) rec.out = (rec.out && rec.out > outT) ? rec.out : outT;
      rec.punches = Math.max(Number(rec.punches) || 0, Number(punchCount) || 0, 1);
      rec.fileName = fileName || rec.fileName;
      if (times && times.length) rec.punchTimes = times.slice();
      rec.updatedAt = now;
      return false;
    }
    state.hrCheckins.push({ id: `ci-${date}-${employeeId}`, employeeId, date, in: inT, out: outT,
      punches: punchCount || 1, punchTimes: times || [], fileName: fileName || '', createdAt: now, updatedAt: now });
    return true;
  }
  function checkinRecordOf(employeeId, date) {
    return checkinRecordOfMap().get(`${employeeId}|${date}`) || null;
  }

  // Áp dụng 1 ngày theo máy chấm công: tự chấm "Đi làm" (không đụng đơn nghỉ đã duyệt)
  // QUYỀN (20/10/2026): phải được Admin cấp quyền "Áp dụng chấm công theo máy"
  // (quyền tab Nhân sự KHÔNG đủ) — tránh người nhập liệu tự sửa công để tính lương.
  function applyCheckinRecord(employeeId, date) {
    if (!requirePayApply()) return;
    const rec = checkinRecordOf(employeeId, date);
    if (!rec) return;
    if (!ciRequireMonthUnlocked(String(date).slice(0, 7), 'áp dụng chấm công')) return;
    // Chỉ còn lần quẹt sáng của ca đêm HÔM TRƯỚC → không phải ngày đi làm
    const consumed = ciNightConsumedOf(employeeId, date);
    if (consumed) {
      showToast(`Lần quẹt ${consumed.times.map(m => ciFromMin(m)).join(', ')} ngày ${fmtDateDMY(date)} là GIỜ RA của ca đêm ${fmtDateDMY(consumed.fromDate)} — không chấm "Đi làm" cho ngày này.`, 'info');
      return;
    }
    if (attStatusOf(employeeId, date) === 'leave') {
      showToast(`${hrEmpName(employeeId)} ngày ${fmtDateDMY(date)} đang nghỉ CÓ PHÉP (đơn đã duyệt) — không áp dụng theo máy.`, 'info');
      return;
    }
    const hadOld = !!attRecordOf(employeeId, date);
    const att = ensureAttRecord(employeeId, date);
    att.status = 'work';
    att.appliedBy = (state.currentUser && (state.currentUser.fullname || state.currentUser.email || state.currentUser.username)) || '';
    att.appliedAt = new Date().toISOString();
    saveHrData();
    renderHrView();
    showToast(`Đã chấm ĐI LÀM theo máy chấm công: ${hrEmpName(employeeId)} ${fmtDateDMY(date)} (${rec.in || '?'}${rec.out ? '–' + rec.out : ''})${hadOld ? ' (đã đổi từ trạng thái cũ)' : ''}`, 'success');
  }
  // KỲ ĐÃ CHỐT CÔNG chưa? (thao tác ghi dữ liệu giờ công của tháng đó bị khóa)
  function ciMonthShort(month) {
    const s = String(month || '');
    return /^\d{4}-\d{2}$/.test(s) ? `${s.slice(5, 7)}/${s.slice(0, 4)}` : s;
  }
  function ciPayLockOfMonth(month) {
    const list = Array.isArray(state.hrPayLocks) ? state.hrPayLocks : [];
    return list.find(l => l && l.month === month && l.status === 'da_chot') || null;
  }
  function ciRequireMonthUnlocked(month, actionLabel) {
    const lk = ciPayLockOfMonth(month);
    if (!lk) return true;
    showToast(`Kỳ ${ciMonthShort(month)} đã CHỐT CÔNG (${lk.approvedByName || lk.preparedByName || '—'}) — không thể ${actionLabel}. Hãy Mở Khóa Kỳ trước.`, 'error');
    return false;
  }
  // Kỳ đang xem có thể VẮT 2 tháng (tuần cuối/đầu tháng) → kiểm MỌI tháng trong khoảng
  function ciMonthsOfRange(range) {
    const out = new Set();
    if (!range || !range.from) return out;
    let d = range.from;
    for (let i = 0; i < 400 && d && d <= range.to; i++) { out.add(String(d).slice(0, 7)); d = ciShiftDays(d, 1); }
    return out;
  }
  function ciRequireRangeUnlocked(range, actionLabel) {
    const months = ciMonthsOfRange(range);
    for (const m of months) {
      if (!ciRequireMonthUnlocked(m, actionLabel)) return false;
    }
    return true;
  }
  // Áp dụng TẤT CẢ ngày máy xác nhận mà chấm tay còn thiếu / lệch — CHỈ TRONG KỲ
  // (20/10/2026: trước đây áp cho MỌI tháng đã nạp ⇒ dễ sửa oan dữ liệu tháng cũ).
  // (21/10/2026: kỳ = NGÀY / TUẦN / THÁNG theo thanh lọc đang xem)
  function applyAllCheckins(reason) {
    if (!requirePayApply()) return false;
    const range = ciRangeOf(ciReadUi());
    if (!ciRequireRangeUnlocked(range, 'áp dụng chấm công')) return false;
    const targets = (state.hrCheckins || []).filter(c => {
      if (!c || !c.date || c.date < range.from || c.date > range.to) return false;
      // Bỏ qua ngày chỉ có lần quẹt SÁNG của ca đêm hôm trước
      if (ciNightConsumedOf(c.employeeId, c.date)) return false;
      const st = attStatusOf(c.employeeId, c.date);
      return st === '' || st === 'absent';
    });
    if (!targets.length) { showToast(`Không có ngày nào cần áp dụng trong kỳ ${range.label} — chấm tay đã khớp máy chấm công.`, 'info'); return false; }
    const note = String(reason || '').trim();
    const who = (state.currentUser && (state.currentUser.fullname || state.currentUser.email || state.currentUser.username)) || '';
    const now = new Date().toISOString();
    targets.forEach(c => {
      const r = ensureAttRecord(c.employeeId, c.date);
      r.status = 'work';
      r.appliedBy = who;
      r.appliedAt = now;
      if (note) r.applyNote = note;
      r.updatedAt = now;
    });
    saveHrData();
    renderHrView();
    showToast(`Đã áp dụng "Đi làm" cho ${targets.length} ngày trong kỳ ${range.label}${note ? ` — lý do: ${note}` : ''}`, 'success');
    return targets.length;
  }
  function deleteCheckin(id) {
    if (!requirePayApply()) return;
    const rec = (state.hrCheckins || []).find(c => c.id === id);
    if (rec && !ciRequireMonthUnlocked(String(rec.date).slice(0, 7), 'xóa giờ máy')) return;
    trackDeleted('hrCheckins', id);
    state.hrCheckins = (state.hrCheckins || []).filter(c => c.id !== id);
    saveHrData();
    renderHrView();
    showToast('Đã xóa 1 bản ghi giờ máy chấm công', 'info');
  }
  // Xóa giờ máy THEO KỲ đang xem (trước đây xóa toàn bộ mọi tháng)
  function deleteCheckinsAll(reason) {
    if (!requirePayApply()) return false;
    const range = ciRangeOf(ciReadUi());
    if (!ciRequireRangeUnlocked(range, 'xóa giờ máy')) return false;
    const inRange = (state.hrCheckins || []).filter(c => c && c.date >= range.from && c.date <= range.to);
    if (!inRange.length) { showToast(`Không có giờ máy nào trong kỳ ${range.label}.`, 'info'); return false; }
    const note = String(reason || '').trim();
    trackDeleted('hrCheckins', inRange.map(c => c.id));
    const ids = new Set(inRange.map(c => c.id));
    state.hrCheckins = (state.hrCheckins || []).filter(c => !ids.has(c.id));
    saveHrData();
    renderHrView();
    showToast(`Đã xóa ${inRange.length} bản ghi giờ máy của kỳ ${range.label}${note ? ` — lý do: ${note}` : ''} (không ảnh hưởng chấm tay)`, 'info');
    return inRange.length;
  }
  // ── MODAL "ÁP DỤNG / XÓA THEO KỲ" (bắt buộc nhập lý do) ─────────
  function ciBulkPlanOf(kind) {
    const range = ciRangeOf(ciReadUi());
    const inRange = (state.hrCheckins || []).filter(c => c && c.date >= range.from && c.date <= range.to);
    if (kind === 'delete') return { kind, month: range.from.slice(0, 7), range, count: inRange.length, unit: 'bản ghi giờ máy' };
    const need = inRange.filter(c => {
      if (ciNightConsumedOf(c.employeeId, c.date)) return false;
      const st = attStatusOf(c.employeeId, c.date);
      return st === '' || st === 'absent';
    });
    const emps = new Set(need.map(c => c.employeeId));
    return { kind, month: range.from.slice(0, 7), range, count: need.length, unit: `ngày của ${emps.size} nhân viên` };
  }
  function openCiBulkModal(kind) {
    if (!requirePayApply()) return;
    const k = kind === 'delete' ? 'delete' : 'apply';
    const modal = document.getElementById('modal-ci-bulk');
    if (!modal) return;
    const plan = ciBulkPlanOf(k);
    const kindEl = document.getElementById('ci-bulk-kind');
    if (kindEl) kindEl.value = k;
    const title = document.getElementById('ci-bulk-title');
    if (title) title.innerHTML = k === 'delete'
      ? '<i data-lucide="trash-2"></i> Xóa Giờ Máy Theo Kỳ'
      : '<i data-lucide="check-check"></i> Áp Dụng Chấm Công Theo Kỳ';
    const scope = document.getElementById('ci-bulk-scope-info');
    if (scope) scope.textContent = `${(plan.range && plan.range.label) || ciMonthShort(plan.month)} · ${plan.count} ${plan.unit}`;
    const reason = document.getElementById('ci-bulk-reason');
    if (reason) reason.value = '';
    const warn = document.getElementById('ci-bulk-warn');
    if (warn) {
      // Kỳ có thể VẮT 2 tháng (tuần) → tìm tháng nào đã chốt công
      let lockedMonth = '';
      const months = (plan.range && plan.range.from) ? ciMonthsOfRange(plan.range) : new Set([plan.month]);
      for (const m of months) { if (ciPayLockOfMonth(m)) { lockedMonth = m; break; } }
      const lk = lockedMonth ? ciPayLockOfMonth(lockedMonth) : null;
      warn.hidden = !lk;
      warn.textContent = lk ? `⚠ Kỳ ${ciMonthShort(lockedMonth)} đã CHỐT CÔNG (${lk.approvedByName || lk.preparedByName || '—'}) — phải Mở Khóa Kỳ trước khi thay đổi.` : '';
    }
    const ok = document.getElementById('btn-ci-bulk-ok');
    if (ok) {
      ok.className = k === 'delete' ? 'btn btn-danger' : 'btn btn-primary';
      ok.innerHTML = k === 'delete'
        ? '<i data-lucide="trash-2"></i> Xóa Trong Kỳ'
        : '<i data-lucide="check"></i> Áp Dụng Trong Kỳ';
    }
    modal.classList.add('show');
    hrScheduleIcons();
    const inp = document.getElementById('ci-bulk-reason');
    if (inp && typeof inp.focus === 'function') inp.focus();
  }
  function closeCiBulkModal() {
    document.getElementById('modal-ci-bulk')?.classList.remove('show');
  }
  function ciBulkSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    const kind = (document.getElementById('ci-bulk-kind') || {}).value || 'apply';
    const reason = String((document.getElementById('ci-bulk-reason') || {}).value || '').trim();
    if (!reason) { showToast('Vui lòng nhập LÝ DO (bắt buộc) để lưu vào nhật ký.', 'error'); return; }
    const n = kind === 'delete' ? deleteCheckinsAll(reason) : applyAllCheckins(reason);
    if (n !== false) closeCiBulkModal();
  }
  // Bảng đối chiếu Bố trí ↔ Máy chấm công — engine + giao diện ở khối 8b bên dưới.
  // Giữ tên cũ để renderHrView / test cũ gọi được.
  function renderHrCheckinTable() { ciRenderCheckinTable(); }

  // ═══════════════════════════════════════════════════════════════
  // 8b) ĐỐI CHIẾU BẢNG BỐ TRÍ ↔ MÁY CHẤM CÔNG
  // ───────────────────────────────────────────────────────────────
  // Quy tắc (chốt 19/10/2026):
  //  • Chấm sớm tối đa < 30 phút: máy cho phép quẹt trước — giờ làm tính TỪ
  //    GIỜ BẮT ĐẦU CA, KHÔNG sinh TC cho phần sớm.
  //  • Tăng ca sau hết ca: mỗi 30 phút mới tính → LÀM TRÒN XUỐNG
  //    (17:59 → 0'; 18:10 → 30'; 18:35 → 60'; 19:30 → 120').
  //  • Ngày nghỉ/lễ (Lịch làm việc tháng): toàn bộ giờ đi làm = TC, KHÔNG tròn.
  //  • Đi muộn / về sớm: hiện số phút THẬT, chỉ gắn cờ khi vượt CI_LATE_TOL_MIN.
  //  • Nghỉ phép cả ngày + có quẹt máy → cờ đỏ; nghỉ theo GIỜ → so phần còn
  //    phải làm (giờ bố trí − số giờ nghỉ).
  //  • Tăng ca: TC máy (đã tròn) ⟷ Σ đơn TC ĐÃ DUYỆT (thiếu / vượt / chưa ĐK).
  //  • Bố trí mà KHÔNG quẹt: chỉ báo khi NGÀY ĐÓ máy có dữ liệu (tránh báo oan
  //    ngày chưa nạp file) và không phải ngày nghỉ theo lịch.
  //  • Ca đêm (khung ca VẮT QUA nửa đêm): mỗi người thường có 2 lần quẹt nằm ở
  //    2 NGÀY khác nhau (vào ~19:4x hôm nay, ra ~06:0x HÔM SAU) nên KHÔNG được
  //    lấy "sớm nhất = vào, muộn nhất = ra" của từng ngày dương lịch (sẽ hiểu
  //    thành 06:00→19:46 = 13h45 nghỉ ở nhà). Engine GHÉP CẶP:
  //      · GIỜ VÀO = lần quẹt buổi CHIỀU/TỐI gần giờ bắt đầu ca
  //      · GIỜ RA  = lần quẹt BUỔI SÁNG ngày kế tiếp (quanh giờ hết ca)
  //    Lần quẹt sáng đã bị ca đêm HÔM TRƯỚC lấy làm giờ ra thì KHÔNG tính là
  //    ngày làm riêng (kết luận "Giờ ra ca đêm hôm trước", không cần xác nhận).
  //  • Engine CHỈ ĐỌC dữ liệu; chỉ 3 hàm ghi: ciApplyEndFills (điền giờ kết
  //    thúc vào Bảng bố trí), ciAckDay / ciUnackDay (đánh dấu đã xác nhận).
  // ═══════════════════════════════════════════════════════════════
  const CI_EARLY_ALLOW_MIN  = 30; // chấm sớm tối đa (< 30') — tính từ giờ bắt đầu ca
  const CI_OT_BLOCK_MIN     = 30; // mỗi 30 phút mới tính tăng ca (làm tròn XUỐNG)
  const CI_LATE_TOL_MIN     = 5;  // ngưỡng báo đi muộn / về sớm (phút)
  const CI_WORK_DAY_MAX_MIN = 16 * 60;
  const CI_MAX_ROWS         = 400;
  // Cửa sổ nhận lần quẹt của CA ĐÊM (phút, tính quanh mốc giờ của ca)
  const CI_NIGHT_IN_EARLY_MIN  = 180; // quẹt vào sớm nhất = giờ bắt đầu − 3h
  const CI_NIGHT_IN_LATE_MIN   = 240; // chấp nhận vào muộn tới +4h
  const CI_NIGHT_OUT_EARLY_MIN = 180; // quẹt ra sớm nhất = hết ca − 3h
  const CI_NIGHT_OUT_LATE_MIN  = 240; // chấp nhận ra muộn tới +4h
  const HR_CI_UI_KEY        = 'bamboo_tracker_hr_ci_ui_v1'; // THUẦN UI THEO MÁY (không mây/backup)
  const CI_VERDICT = {
    ok:           { label: 'Khớp ✓',                         cls: 'ok' },
    late:         { label: 'Đi muộn',                        cls: 'warn' },
    early:        { label: 'Về sớm',                         cls: 'warn' },
    no_out:       { label: 'Thiếu giờ ra',                   cls: 'warn' },
    no_in:        { label: 'Thiếu giờ vào',                  cls: 'warn' },
    night_out:    { label: 'Giờ ra ca đêm hôm trước',        cls: 'off' },
    no_punch:     { label: 'Không quẹt máy',                 cls: 'off' },
    no_plan:      { label: 'Máy có quẹt, chưa bố trí',       cls: 'warn' },
    leave_ok:     { label: 'Nghỉ có phép',                   cls: 'ok' },
    leave_punch:  { label: 'Nghỉ có phép nhưng có quẹt máy', cls: 'off' },
    leave_hours:  { label: 'Nghỉ theo giờ — lệch giờ làm',   cls: 'warn' },
    absent_punch: { label: 'Chấm tay "Vắng"',                cls: 'off' },
    unmarked:     { label: 'Chưa chấm tay',                  cls: 'warn' }
  };
  const CI_OT_LABEL = {
    none: '', ok: 'TC khớp đơn', short: 'TC thiếu so đơn', over: 'TC vượt đơn',
    unregistered: 'TC chưa đăng ký', pending: 'Đơn TC chờ duyệt',
    waiting: 'Chờ giờ ra để đối chiếu TC'
  };

  let ciMachineDaysCache = null;
  let ciEndfillRows = [];
  // ── CHỈ MỤC TẠM theo (NV|ngày) cho 1 lượt vẽ bảng ────────────────
  // Với ~6.000 dòng/tháng, quét tuyến tính từng dòng sẽ là O(n²). Khi
  // ciRowsForRange / ciSuggestEndFills chạy, dựng Map 1 lần rồi tra O(1);
  // gọi lẻ (test, export) thì tự quay về quét tuyến tính như cũ.
  let ciCtx = null;
  function ciBuildCtx(range) {
    // range (tùy chọn) = { from, to } — CHỈ dựng chỉ mục cho các ngày trong kỳ
    // (±1 ngày vì ghép ca đêm cần ngày trước/kế). Trước đây quét TOÀN BỘ
    // hrCheckins/hrAssignments mỗi lần vẽ bảng đối chiếu (13.500 bản ghi ×
    // nhiều mảng) — khi dữ liệu 12 tháng sẽ rất chậm.
    const from = range && range.from ? hrShiftDateISO(range.from, -1) : '';
    const to = range && range.to ? hrShiftDateISO(range.to, 1) : '';
    const inRange = d => (!from || d >= from) && (!to || d <= to);
    const asgByKey = new Map(), ciByKey = new Map(), attByKey = new Map(), otByKey = new Map(), lvByEmp = new Map();
    (state.hrAssignments || []).forEach(a => {
      if (!a || !a.employeeId || !a.date) return;
      if (!inRange(a.date)) return;
      const k = `${a.employeeId}|${a.date}`;
      if (!asgByKey.has(k)) asgByKey.set(k, []);
      asgByKey.get(k).push(a);
    });
    asgByKey.forEach(list => list.sort((x, y) => ciToMin(x.start) - ciToMin(y.start)));
    (state.hrCheckins || []).forEach(c => { if (c && c.employeeId && inRange(c.date)) ciByKey.set(`${c.employeeId}|${c.date}`, c); });
    (state.hrAttendance || []).forEach(a => { if (a && a.employeeId && inRange(a.date)) attByKey.set(`${a.employeeId}|${a.date}`, a); });
    (state.hrOvertimes || []).forEach(o => {
      if (!o || !o.employeeId) return;
      if (!inRange(o.date)) return;
      const k = `${o.employeeId}|${o.date}`;
      if (!otByKey.has(k)) otByKey.set(k, []);
      otByKey.get(k).push(o);
    });
    (state.hrLeaves || []).forEach(l => {
      if (!l || !l.employeeId) return;
      if (!lvByEmp.has(l.employeeId)) lvByEmp.set(l.employeeId, []);
      lvByEmp.get(l.employeeId).push(l);
    });
    return { asgByKey, ciByKey, attByKey, otByKey, lvByEmp };
  }
  function ciWithCtx(fn, range) {
    const prev = ciCtx;
    ciCtx = ciBuildCtx(range);
    try { return fn(); } finally { ciCtx = prev; }
  }
  // Chỉ mục (NV|ngày) cho lần gọi LẺ (không có ciCtx) — tránh quét tuyến tính
  // hàng nghìn bản ghi mỗi lần (Bảng chấm công tháng gọi theo từng ngày).
  // Chỉ mục giữ THAM CHIẾU bản ghi nên sửa `in/out` tại chỗ vẫn thấy ngay;
  // danh sách đổi (nạp/xóa/khôi phục = mảng mới hoặc đổi độ dài) → dựng lại.
  let ciFindCache = null;
  function ciCheckinOf(employeeId, date) {
    if (ciCtx) return ciCtx.ciByKey.get(`${employeeId}|${date}`) || null;
    const list = state.hrCheckins || [];
    if (!ciFindCache || ciFindCache.src !== list || ciFindCache.len !== list.length) {
      const map = new Map();
      list.forEach(c => { if (c && c.employeeId) map.set(`${c.employeeId}|${c.date}`, c); });
      ciFindCache = { src: list, len: list.length, map };
    }
    return ciFindCache.map.get(`${employeeId}|${date}`) || null;
  }

  // ─── CA ĐÊM: GHÉP CẶP QUA NGÀY ───────────────────────────────────
  // Danh sách phút quẹt THẬT của 1 ngày (punchTimes ∪ in/out) — đã bỏ trùng.
  function ciPunchListOf(employeeId, date) {
    const rec = ciCheckinOf(employeeId, date);
    if (!rec) return [];
    const set = new Set();
    const add = t => {
      const s = ciNormTime(t);
      if (!s) return;
      set.add(ciToMin(s));
    };
    (Array.isArray(rec.punchTimes) ? rec.punchTimes : []).forEach(add);
    add(rec.in);
    add(rec.out);
    return [...set].sort((a, b) => a - b);
  }
  // 1 lượt BỐ TRÍ có phải CA ĐÊM không: khung ca vắt qua nửa đêm + mọi lượt
  // bố trí của ngày đều bắt đầu từ 12:00 trở đi (tránh trộn ca ngày + ca đêm).
  function ciPlanNightOf(plan) {
    if (!plan || !plan.hasPlan || plan.startMin == null || plan.endMin == null) return null;
    if (plan.endMin <= 1440) return null;
    const list = plan.assignments || [];
    if (!list.length) return null;
    if (!list.every(a => ciToMin(a.start) >= 12 * 60)) return null;
    return { startMin: plan.startMin % 1440, endMin: plan.endMin };
  }
  // Ghép (vào, ra) của CA ĐÊM ngày `date`:
  //  · VÀO = lần quẹt CHIỀU/TỐI sớm nhất trong [bắt đầu − 3h, bắt đầu + 4h]
  //  · RA  = lần quẹt SÁNG muộn nhất NGÀY KẾ trong [hết ca − 3h, hết ca + 4h]
  //  · Dự phòng: file kiểu "Giờ vào | Giờ ra" ghi CÙNG dòng (ra < vào).
  function ciNightPairOf(employeeId, date, plan) {
    const night = ciPlanNightOf(plan);
    if (!night) return null;
    const startD = night.startMin;
    const endD = night.endMin - 1440;          // giờ ra tính trong ngày kế (VD 06:00 = 360)
    const inMin = ciPunchListOf(employeeId, date)
      .filter(m => m >= 12 * 60)               // chỉ quẹt buổi chiều/tối
      .find(m => m >= startD - CI_NIGHT_IN_EARLY_MIN && m <= startD + CI_NIGHT_IN_LATE_MIN) || 0;
    const morning = ciPunchListOf(employeeId, hrShiftDateISO(date, 1))
      .filter(m => m < 12 * 60
        && m >= endD - CI_NIGHT_OUT_EARLY_MIN
        && m <= endD + CI_NIGHT_OUT_LATE_MIN);
    let outMin = morning.length ? morning[morning.length - 1] + 1440 : 0;
    let outNextDay = !!outMin;
    if (!outMin) {
      // Dự phòng: cột "Giờ ra" cùng dòng ghi 06:0x (nhỏ hơn giờ vào) → +1 ngày
      const rec = ciCheckinOf(employeeId, date);
      const o = rec ? (ciNormTime(rec.out) ? ciToMin(ciNormTime(rec.out)) : 0) : 0;
      if (o && o <= endD + CI_NIGHT_OUT_LATE_MIN) { outMin = o + 1440; outNextDay = false; }
    }
    return { startMin: startD, endMin: night.endMin, inMin, outMin, outNextDay, morningUsed: outNextDay ? morning : [] };
  }
  // Các lần quẹt SÁNG của ngày `date` đã bị CA ĐÊM HÔM TRƯỚC lấy làm giờ ra
  function ciNightUsedByPrevOf(employeeId, date) {
    const prevDate = hrShiftDateISO(date, -1);
    const pair = ciNightPairOf(employeeId, prevDate, ciPlannedOf(employeeId, prevDate));
    return (pair && pair.morningUsed && pair.morningUsed.length) ? new Set(pair.morningUsed) : new Set();
  }
  // Danh sách quẹt CÒN dùng được cho ngày này (bỏ phần đã bị ca đêm hôm trước lấy)
  function ciUsablePunchesOf(employeeId, date) {
    const list = ciPunchListOf(employeeId, date);
    if (!list.length) return [];
    const used = ciNightUsedByPrevOf(employeeId, date);
    return used.size ? list.filter(m => !used.has(m)) : list;
  }
  // Ngày này CHỈ còn lần quẹt sáng của ca đêm HÔM TRƯỚC (không phải ngày làm riêng)
  function ciNightConsumedOf(employeeId, date) {
    const all = ciPunchListOf(employeeId, date);
    if (!all.length) return null;
    const prevDate = hrShiftDateISO(date, -1);
    const pair = ciNightPairOf(employeeId, prevDate, ciPlannedOf(employeeId, prevDate));
    const used = (pair && pair.morningUsed && pair.morningUsed.length) ? new Set(pair.morningUsed) : null;
    if (!used) return null;
    if (!all.every(m => used.has(m))) return null;
    return { fromDate: prevDate, times: all.slice(), outMin: pair.outMin };
  }

  function ciAttRecordOf(employeeId, date) {
    if (ciCtx) return ciCtx.attByKey.get(`${employeeId}|${date}`) || null;
    return (state.hrAttendance || []).find(a => a.employeeId === employeeId && a.date === date) || null;
  }
  function ciApprovedLeaveOf(employeeId, date) {
    const list = ciCtx ? (ciCtx.lvByEmp.get(employeeId) || [])
      : (state.hrLeaves || []).filter(l => l && l.employeeId === employeeId);
    return list.find(l => (l.status || 'pending') === 'approved' && String(l.from) <= date && date <= String(l.to)) || null;
  }
  function ciAttStatusOf(employeeId, date) {
    const rec = ciAttRecordOf(employeeId, date);
    if (rec && (rec.status === 'work' || rec.status === 'absent')) return rec.status;
    if (ciApprovedLeaveOf(employeeId, date)) return 'leave';
    return '';
  }
  function ciOtListOf(employeeId, date) {
    if (ciCtx) return ciCtx.otByKey.get(`${employeeId}|${date}`) || [];
    return (state.hrOvertimes || []).filter(o => o && o.employeeId === employeeId && o.date === date);
  }


  function ciPad2(n) { return String(n).padStart(2, '0'); }
  function ciToMin(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : 0; }
  function ciFromMin(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${ciPad2(Math.floor(m / 60))}:${ciPad2(m % 60)}`; }
  // Tách HC/TC theo PHÚT + xét ngày nghỉ/lễ (ngày nghỉ → toàn bộ giờ = TC)
  function ciSplitForDate(dept, date, startMin, endMin, shiftIdx) {
    const r = hrSplitHoursHCMin(dept, startMin, endMin, shiftIdx, date);
    if (date && hrIsRestDay(date) && r.hc > 0) return { hc: 0, tc: r.hc + r.tc, nightMin: r.nightMin || 0 };
    return r;
  }
  // Tập NGÀY máy có dữ liệu (để biết ngày nào đã nạp file) — cache theo số bản ghi
  function ciMachineDays() {
    const list = state.hrCheckins || [];
    const sig = `${list.length}|${list[0] ? list[0].date : ''}|${list[list.length - 1] ? list[list.length - 1].date : ''}`;
    if (ciMachineDaysCache && ciMachineDaysCache.sig === sig) return ciMachineDaysCache.set;
    const set = new Set(list.map(c => String(c.date || '')));
    ciMachineDaysCache = { sig, set };
    return set;
  }
  function ciAckOf(employeeId, date) {
    return (state.hrCiAcks || []).find(a => a && a.employeeId === employeeId && a.date === date) || null;
  }
  function ciAssignmentsOn(employeeId, date) {
    if (ciCtx) return ciCtx.asgByKey.get(`${employeeId}|${date}`) || [];
    return (state.hrAssignments || [])
      .filter(a => a && a.employeeId === employeeId && a.date === date)
      .slice().sort((x, y) => hrAssignmentStartMin(x) - hrAssignmentStartMin(y));
  }
  // Giờ BỐ TRÍ của 1 NV trong ngày: khung sớm nhất → muộn nhất + HC/TC + ca
  // ⚠ GỘP KHOẢNG THỜI GIAN TRÙNG (union) — 20/10/2026: trước đây CỘNG dồn mọi
  // lượt bố trí nên 2 vị trí chồng giờ (07:00–hết ca + 07:00–11:30) bị tính
  // 13h30 cho một người chỉ làm 10h30/ngày. Nay hợp các khoảng giờ trong CÙNG
  // (bộ phận + cột ca) rồi mới chia HC/TC ⇒ 07:00–09:30 + 09:30–17:30 = 9h.
  function ciPlannedOf(employeeId, date) {
    const em = hrEmpById(employeeId);
    const dept0 = em && em.department ? em.department : '';
    const list = ciAssignmentsOn(employeeId, date);
    const schedule = hrAssignmentScheduleOf(list);
    let startMin = null, endMin = null;
    const shifts = new Set();
    const groups = new Map();   // 'bộphận|cộtCa' → [[s,e], ...]
    list.forEach(a => {
      const ad = a.department || dept0;
      const idx = a.shiftIdx || 0;
      const interval = schedule.intervals.get(a.id) || hrAssignmentInterval(a, schedule.endById.get(a.id));
      const s = interval.startMin;
      const e = interval.endMin;
      const key = `${ad}|${idx}`;
      if (!groups.has(key)) groups.set(key, { ad, idx, ivs: [] });
      groups.get(key).ivs.push([s, e]);
      startMin = startMin === null ? s : Math.min(startMin, s);
      endMin = endMin === null ? e : Math.max(endMin, e);
      shifts.add(`${idx}|${ad}`);
    });
    let hc = 0, tc = 0, nightMin = 0;
    groups.forEach(g => {
      const ivs = g.ivs.slice().sort((x, y) => x[0] - y[0]);
      const merged = [];
      ivs.forEach(iv => {
        const last = merged[merged.length - 1];
        if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
        else merged.push([iv[0], iv[1]]);
      });
      merged.forEach(([ms, me]) => {
        const r = hrSplitHoursHCDate(g.ad, date, ciFromMin(ms % 1440), ciFromMin(me % 1440), g.idx);
        hc += r.hc; tc += r.tc; nightMin += r.nightMin || 0;
      });
    });
    return {
      assignments: list, hasPlan: list.length > 0, dept: dept0,
      startMin, endMin, hc, tc, nightMin,
      shiftIdx: list.length ? (list[0].shiftIdx || 0) : 0,
      multiShift: shifts.size > 1
    };
  }
  // Đoán CA khi ngày đó KHÔNG có bố trí (bảng chấm công tháng dùng): chọn ca có
  // giờ bắt đầu gần giờ quẹt nhất (Hành chính luôn ca 0)
  function ciShiftGuess(dept, inMin, date) {
    const cfg = hrShiftCfg(dept, date);
    if (cfg.type !== 'lamca') return 0;
    let best = 0, bestDiff = Infinity;
    (cfg.shifts || []).forEach((s, i) => {
      const r = hrShiftRange(cfg, i);
      const startRel = r.startMin % 1440;
      const diff = Math.min(Math.abs(inMin - startRel), 1440 - Math.abs(inMin - startRel));
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    });
    return best;
  }
  function ciOtOf(employeeId, date) {
    const list = ciOtListOf(employeeId, date);
    const approved = list.filter(o => (o.status || 'pending') === 'approved');
    const pending = list.filter(o => (o.status || 'pending') === 'pending');
    const approvedMin = approved.reduce((s, o) => s + overtimeEffectivePlannedMin(o), 0);
    let earlyStartMin = null;
    approved.forEach(o => {
      const st = ciToMin(o.start);
      if (st && (earlyStartMin === null || st < earlyStartMin)) earlyStartMin = st;
    });
    return { list, approved, pending, approvedMin, earlyStartMin };
  }

  // Giờ THỰC TẾ của 1 NV trong ngày (từ máy): HC/TC đã áp quy tắc 30' + ca đêm
  // GHÉP CA ĐÊM QUA NGÀY (xem ciNightPairOf): với ca đêm, "vào" là lần quẹt
  // buổi tối hôm nay và "ra" là lần quẹt buổi sáng NGÀY KẾ — KHÔNG lấy
  // sớm nhất/muộn nhất của riêng ngày dương lịch (sẽ thành 06:00→19:46 sai).
  function ciActualSplit(employeeId, date, planIn) {
    const plan = planIn || ciPlannedOf(employeeId, date);
    const dept = plan.dept || hrEmpDept(employeeId);
    const nightPair = ciNightPairOf(employeeId, date, plan);
    const consumed = ciNightConsumedOf(employeeId, date);
    let inMin0 = 0, outMin0 = 0, crossNight = false;
    if (nightPair) {
      inMin0 = nightPair.inMin || 0;
      outMin0 = nightPair.outMin || 0;
      crossNight = !!(nightPair.outNextDay && outMin0);
    } else {
      // Ngày thường: chỉ dùng các lần quẹt CHƯA bị ca đêm hôm trước lấy làm giờ ra
      const punches = ciUsablePunchesOf(employeeId, date);
      if (punches.length) {
        inMin0 = punches[0];
        outMin0 = punches.length > 1 ? punches[punches.length - 1] : 0;
      }
    }
    // Ca đêm (không có bố trí) còn thiếu giờ ra → ghép lần quẹt sáng ngày kế
    if (!outMin0 && inMin0) {
      const cfg0 = hrShiftCfg(dept, date);
      const idx0 = plan.hasPlan ? plan.shiftIdx : ciShiftGuess(dept, inMin0 % 1440, date);
      const range0 = hrShiftRange(cfg0, idx0);
      if (cfg0.type === 'lamca' && range0.endMin > 1440) {
        const endD0 = range0.endMin - 1440;
        const next = ciPunchListOf(employeeId, hrShiftDateISO(date, 1))
          .filter(m => m < 12 * 60 && m >= endD0 - CI_NIGHT_OUT_EARLY_MIN && m <= endD0 + CI_NIGHT_OUT_LATE_MIN);
        if (next.length) { outMin0 = next[next.length - 1] + 1440; crossNight = true; }
      }
    }
    if (!inMin0 && !outMin0) {
      return { hasPunch: false, incomplete: true, inMin: 0, outMin: 0, hc: null, tc: null,
        tcRaw: null, workedMin: null, dept, shiftIdx: 0, crossNight: false,
        flags: [], lateMin: 0, earlyOutMin: 0, planStart: 0, nightPair: null, nightOutOfPrev: consumed,
        inRaw: 0, outRaw: 0, nightMin: 0, night: false };
    }
    // ── GIỜ QUẸT THÔ (để đối chiếu / xuất Excel) — trước khi làm tròn mốc 30'
    const inRaw = inMin0, outRaw = outMin0;
    // ── LÀM TRÒN MỐC 30 PHÚT (20/10/2026, chốt với người dùng):
    //    • GIỜ VÀO → mốc 30' KẾ TIẾP (12:31…12:59 = 13:00; 06:47 = 07:00)
    //    • GIỜ RA  → mốc 30' TRƯỚC ĐÓ  (17:34 = 17:30; 11:31 = 11:30)
    //    Áp SAU khi ghép ca đêm (19:46 → 20:00 · 06:02 → 06:00).
    if (inMin0) inMin0 = Math.ceil(inMin0 / CI_OT_BLOCK_MIN) * CI_OT_BLOCK_MIN;
    if (outMin0) outMin0 = Math.max(CI_OT_BLOCK_MIN, Math.floor(outMin0 / CI_OT_BLOCK_MIN) * CI_OT_BLOCK_MIN);
    const shiftIdx = plan.hasPlan ? plan.shiftIdx : ciShiftGuess(dept, (inMin0 || outMin0) % 1440, date);
    const range = hrShiftRange(hrShiftCfg(dept, date), shiftIdx);
    const planStart = plan.hasPlan ? plan.startMin : range.startMin;
    const ot = ciOtOf(employeeId, date);
    const flags = [];
    // ── CHẤM SỚM: máy cho phép quẹt trước < 30' → tính từ giờ bắt đầu ca.
    // Nếu có ĐƠN TĂNG CA đã duyệt bắt đầu TRƯỚC ca thì giữ phần trong đơn.
    let inMin = inMin0;
    if (inMin && planStart && inMin < planStart) {
      const early = planStart - inMin;
      if (ot.earlyStartMin != null && ot.earlyStartMin < planStart) {
        inMin = Math.max(inMin, ot.earlyStartMin);
      } else {
        inMin = planStart;
      }
      if (early >= CI_EARLY_ALLOW_MIN) flags.push('early_punch');
    }
    const incomplete = !outMin0 || !inMin0;
    let hc = null, tc = null, tcRaw = null, workedMin = null, nightMin = 0;
    if (inMin && outMin0) {
      let outMin = outMin0;
      // +1 ngày CHỈ khi giờ ra THÔ nhỏ hơn giờ vào THÔ (ca đêm vắt qua nửa đêm
      // thật). KHÔNG cộng bừa khi quy tắc chấm sớm đã kéo giờ vào vượt giờ ra
      // (từng sinh "đoạn làm việc 24 giờ" → HC 9h · TC 13h30 cho 0 phút làm).
      if (outMin <= inMin && outRaw && inRaw && outRaw <= inRaw) outMin += 1440;
      if (outMin > inMin) {
        workedMin = outMin - inMin;
        const r = ciSplitForDate(dept, date, inMin, outMin, shiftIdx);
        hc = r.hc; tcRaw = r.tc;
        const restDay = hrIsRestDay(date);
        // TC tính theo khối 30' — ngày nghỉ/lễ giữ nguyên (đó là ngày công)
        tc = restDay ? r.tc : Math.floor(r.tc / CI_OT_BLOCK_MIN) * CI_OT_BLOCK_MIN;
        // Phút đêm không được vượt quá TC đã làm tròn (ngày thường); ngày nghỉ giữ nguyên
        nightMin = restDay ? (r.nightMin || 0) : Math.min(r.nightMin || 0, tc);
      } else {
        // ĐOẠN LÀM VIỆC 0 PHÚT (VD quẹt 06:48–17:30 nhưng bố trí 17:30–19:30):
        // không tính giờ nào cả — KHÔNG để hàm chia giờ phình thành "cả ca".
        workedMin = 0; hc = 0; tc = 0; tcRaw = 0; nightMin = 0;
        flags.push('zero_span');
      }
    }
    return {
      hasPunch: true, incomplete, inMin, outMin: outMin0,
      inRaw, outRaw,
      hc, tc, tcRaw, workedMin, dept, shiftIdx, crossNight, flags, planStart,
      nightMin, night: nightMin > 0,
      nightPair: nightPair ? { inMin: nightPair.inMin, outMin: nightPair.outMin, outNextDay: nightPair.outNextDay } : null,
      nightOutOfPrev: consumed,
      lateMin: (plan.hasPlan && inMin0 && plan.startMin) ? Math.max(0, inMin0 - plan.startMin) : 0,
      earlyOutMin: (plan.hasPlan && outMin0 && plan.endMin) ? Math.max(0, plan.endMin - outMin0) : 0
    };
  }

  // Đơn nghỉ ĐÃ DUYỆT phủ ngày — tách cả ngày / theo giờ
  function ciLeaveInfoOf(employeeId, date) {
    const lv = ciApprovedLeaveOf(employeeId, date);
    if (!lv) return null;
    const mode = lv.durationMode || 'full';
    let hours = 0;
    if (mode === 'hours') hours = Number(lv.hours) || 0;
    else if (mode === 'half') hours = Number(lv.hours) || LEAVE_WORK_HOURS_PER_DAY / 2;
    return {
      leave: lv, mode, hours,
      fullDay: mode === 'full' || !hours,
      label: leaveDurationText(lv)
    };
  }

  // ĐỐI CHIẾU 1 NGÀY: bố trí ⟷ máy ⟷ chấm tay ⟷ nghỉ phép ⟷ tăng ca
  function ciCompareDay(employeeId, date) {
    const plan = ciPlannedOf(employeeId, date);
    const rec = ciCheckinOf(employeeId, date);
    const act = ciActualSplit(employeeId, date, plan);
    const leave = ciLeaveInfoOf(employeeId, date);
    const att = ciAttStatusOf(employeeId, date);
    const ot = ciOtOf(employeeId, date);
    const ack = ciAckOf(employeeId, date);
    const machineHas = ciMachineDays().has(String(date));
    // Đã tính trong ciActualSplit (dùng lại, không quét lại toàn bộ bảng)
    const consumed = act.nightOutOfPrev || null;   // chỉ có giờ ra của ca đêm HÔM TRƯỚC
    const night = !!ciPlanNightOf(plan);
    const flags = [];
    let verdict = 'ok';
    if (leave && leave.fullDay && rec) { verdict = 'leave_punch'; flags.push('leave_punch'); }
    else if (leave && leave.fullDay) { verdict = 'leave_ok'; }
    // Chỉ còn lần quẹt SÁNG của ca đêm hôm trước → KHÔNG phải ngày làm riêng
    else if (consumed && !act.hasPunch && !plan.hasPlan) { verdict = 'night_out'; flags.push('night_out'); }
    else if (plan.hasPlan && !rec && machineHas && !hrIsRestDay(date)) { verdict = 'no_punch'; flags.push('no_punch'); }
    else if (consumed && !act.hasPunch && plan.hasPlan) {
      // Có bố trí hôm nay nhưng chỉ quẹt giờ ra của ca đêm hôm trước
      verdict = 'no_punch'; flags.push('night_out_only');
    }
    // Ca đêm: không có lần quẹt buổi tối → thiếu GIỜ VÀO
    else if (night && rec && !act.hasPunch) { verdict = 'no_in'; flags.push('no_in'); }
    else if (night && act.hasPunch && !act.inMin) { verdict = 'no_in'; flags.push('no_in'); }
    else if (act.hasPunch && act.incomplete) { verdict = 'no_out'; flags.push('no_out'); }
    else if (att === 'absent' && rec) { verdict = 'absent_punch'; flags.push('absent_punch'); }
    else {
      // Ngày KHÔNG có bố trí nhưng đã chấm tay "Đi làm" → coi là khớp (chỉ nhắc
      // nhẹ "chưa bố trí"), tránh báo động cả tháng khi Bảng bố trí chưa nhập.
      if (!plan.hasPlan && rec) flags.push('no_plan_info');
      if (!plan.hasPlan && rec && att !== 'work') { verdict = 'no_plan'; flags.push('no_plan'); }
      // Nghỉ THEO GIỜ: không so "về sớm" theo giờ hết ca (nghỉ buổi chiều là đúng)
      const partialLeave = !!(leave && !leave.fullDay);
      if (!partialLeave && act.lateMin > CI_LATE_TOL_MIN) { verdict = 'late'; flags.push('late'); }
      if (!partialLeave && act.earlyOutMin > CI_LATE_TOL_MIN) { if (verdict === 'ok') verdict = 'early'; flags.push('early'); }
      if (rec && att === '' && !leave) { if (verdict === 'ok') verdict = 'unmarked'; flags.push('unmarked'); }
      if (act.flags && act.flags.indexOf('early_punch') !== -1) flags.push('early_punch');
    }
    // Nghỉ theo GIỜ — so phần còn phải làm
    let leaveDeltaMin = 0;
    if (leave && !leave.fullDay && act.workedMin != null && plan.hasPlan) {
      const expected = plan.hc + plan.tc - Math.round(leave.hours * 60);
      leaveDeltaMin = act.workedMin - expected;
      if (Math.abs(leaveDeltaMin) > CI_LATE_TOL_MIN) {
        flags.push('leave_mismatch');
        if (verdict === 'ok' || verdict === 'unmarked') verdict = 'leave_hours';
      }
    }
    // Tăng ca: TC máy ⟷ Σ đơn đã duyệt
    let otStatus = 'none';
    if (ot.pending.length) otStatus = 'pending';
    if (ot.approvedMin > 0) {
      if (act.incomplete) otStatus = 'waiting';
      else {
        const d = (act.tc || 0) - ot.approvedMin;
        otStatus = d < -(CI_OT_BLOCK_MIN / 2) ? 'short' : (d > (CI_OT_BLOCK_MIN / 2) ? 'over' : 'ok');
      }
    } else if ((act.tc || 0) > 0 && !ot.pending.length) {
      otStatus = 'unregistered';
    }
    const otDelta = (act.tc || 0) - ot.approvedMin;
    const needsReview = !ack && (
      ['late', 'early', 'no_out', 'no_in', 'no_punch', 'no_plan', 'leave_punch', 'absent_punch',
        'unmarked', 'leave_hours'].indexOf(verdict) !== -1
      || ['short', 'over', 'unregistered', 'pending'].indexOf(otStatus) !== -1
      || flags.indexOf('early_punch') !== -1
    );
    const em = hrEmpById(employeeId);
    const row = {
      employeeId, employeeName: hrEmpName(employeeId), dept: hrEmpDept(employeeId),
      empCode: em ? (em.code || '') : '', date, rec, plan, actual: act, leave, att, ot,
      otStatus, otDelta, ack, verdict, flags, needsReview, machineHas, leaveDeltaMin,
      timeText: ciMachineTimeTextOf(rec, act, consumed)
    };
    row.anomalies = ciAnomalyOf(row);
    return row;
  }
  // Chuỗi giờ máy hiển thị trên bảng: ưu tiên cặp ĐÃ GHÉP của ca đêm
  function ciMachineTimeTextOf(rec, act, consumed) {
    if (act && act.nightPair && (act.nightPair.inMin || act.nightPair.outMin)) {
      const a = act.nightPair.inMin ? ciFromMin(act.nightPair.inMin % 1440) : '?';
      const b = act.nightPair.outMin ? ciFromMin(act.nightPair.outMin % 1440) : '';
      return `${a}${b ? '–' + b + (act.nightPair.outNextDay ? ' (+1)' : '') : ''}`;
    }
    if (consumed && act && !act.hasPunch) {
      return `${consumed.times.map(m => ciFromMin(m)).join(', ')} (ra ca đêm hôm trước)`;
    }
    if (!rec) return '';
    return `${rec.in || '?'}${rec.out ? '–' + rec.out : ''}`;
  }

  // ── RÀ SOÁT BẤT THƯỜNG (20/10/2026) ──────────────────────────────
  // Liệt kê các dòng số VÔ LÝ để người dùng tìm nhanh phần còn sai
  // (thay vì soi tay cả tháng). CHỈ ĐỌC — không đổi số liệu.
  const CI_ANOMALY_LABEL = {
    zero_span: 'Vào = ra (0 phút làm)',
    hc_no_work: 'Có HC nhưng 0 phút làm',
    too_long: 'HC+TC > 16 giờ',
    punch_over_plan: 'Quẹt dài hơn bố trí > 2h (thiếu vị trí?)',
    out_before_in: 'Giờ ra ≤ giờ vào',
    ot_far_over: 'TC vượt đơn > 4h'
  };
  function ciAnomalyOf(r) {
    const out = [];
    if (!r) return out;
    const a = r.actual || {};
    const plan = r.plan || {};
    const worked = a.workedMin;
    if (a.hasPunch && worked === 0) out.push('zero_span');
    if (a.hc > 0 && worked != null && worked <= 0) out.push('hc_no_work');
    if ((Number(a.hc) || 0) + (Number(a.tc) || 0) > CI_WORK_DAY_MAX_MIN) out.push('too_long');
    // Quẹt THÔ dài hơn bố trí > 4h → nghi THIẾU vị trí bố trí (VD ai đó xoá
    // mất lượt bố trí 9h, chỉ còn lượt TC 2h — đúng ca của Lương Thị Mùng).
    // Lưu ý: `outRaw` của ca đêm ĐÃ là giờ ngày kế (>1440) → chỉ +1440 khi ra ≤ vào.
    const rawSpan = (a.inRaw && a.outRaw)
      ? Math.max(0, (a.outRaw > a.inRaw) ? (a.outRaw - a.inRaw) : (a.outRaw + 1440 - a.inRaw))
      : 0;
    if (plan.hasPlan && rawSpan > (plan.hc + plan.tc) + 240) out.push('punch_over_plan');
    if (a.hasPunch && a.inMin && a.outMin && a.outMin <= a.inMin) out.push('out_before_in');
    if ((Number(a.tc) || 0) - (r.ot ? (r.ot.approvedMin || 0) : 0) > 240) out.push('ot_far_over');
    return out;
  }

  // ── DANH SÁCH DÒNG ĐỐI CHIẾU (hợp của Bố trí ∪ Giờ máy ∪ Đơn tăng ca) ──
  function ciRowsForRange(from, to, opts) {
    return ciWithCtx(() => ciRowsForRangeInner(from, to, opts), { from, to });
  }
  function ciRowsForRangeInner(from, to, opts) {
    const o = opts || {};
    const inRange = d => (!from || d >= from) && (!to || d <= to);
    const keys = new Map();
    const add = (empId, date) => {
      if (!empId || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return;
      if (!inRange(date)) return;
      keys.set(`${empId}|${date}`, { employeeId: empId, date });
    };
    (state.hrAssignments || []).forEach(a => add(a.employeeId, a.date));
    (state.hrCheckins || []).forEach(c => add(c.employeeId, c.date));
    (state.hrOvertimes || []).forEach(ov => add(ov.employeeId, ov.date));
    // Ngày nghỉ có phép (chỉ khi bật "Hiện ngày nghỉ có phép")
    if (o.includeLeave) {
      (state.hrLeaves || []).forEach(l => {
        if (!l || (l.status || 'pending') !== 'approved') return;
        const d0 = String(l.from || '');
        const d1 = String(l.to || l.from || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d0) || !/^\d{4}-\d{2}-\d{2}$/.test(d1)) return;
        if (from && d1 < from) return;
        if (to && d0 > to) return;
        let d = d0, guard = 0;
        for (; d <= d1 && guard < 400; d = hrShiftDateISO(d, 1), guard++) {
          if (inRange(d)) add(l.employeeId, d);
        }
      });
    }
    const dept = o.dept || 'all';
    const q = hrStripDiacritics(o.q || '');
    let rows = [];
    keys.forEach(k => {
      const em = hrEmpById(k.employeeId);
      if (dept !== 'all' && (!em || (em.department || '—') !== dept)) return;
      if (q) {
        const hay = hrStripDiacritics(`${em ? em.name : ''} ${em ? em.code : ''} ${k.date} ${(em && em.department) || ''}`);
        if (hay.indexOf(q) === -1) return;
      }
      rows.push(ciCompareDay(k.employeeId, k.date));
    });
    if (!o.includeLeave) rows = rows.filter(r => r.verdict !== 'leave_ok');
    if (o.onlyIssues) rows = rows.filter(r => r.needsReview);
    if (o.onlyAnomaly) rows = rows.filter(r => r.anomalies && r.anomalies.length);
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)) ||
      String(a.employeeName).localeCompare(String(b.employeeName), 'vi'));
    return rows;
  }

  function ciSummaryOf(rows) {
    const s = { total: rows.length, ok: 0, review: 0, late: 0, early: 0, noOut: 0, noIn: 0,
      nightOut: 0, noPunch: 0, noPlan: 0, leavePunch: 0, absent: 0, otDiff: 0, ack: 0, bad: 0 };
    rows.forEach(r => {
      if (r.ack) s.ack++;
      if (r.needsReview) s.review++;
      if (r.anomalies && r.anomalies.length) s.bad++;
      if (!r.ack && r.verdict === 'ok') s.ok++;
      if (r.flags.indexOf('late') !== -1) s.late++;
      if (r.flags.indexOf('early') !== -1) s.early++;
      if (r.verdict === 'no_out') s.noOut++;
      if (r.verdict === 'no_in') s.noIn++;
      if (r.verdict === 'night_out') s.nightOut++;
      if (r.verdict === 'no_punch') s.noPunch++;
      if (r.verdict === 'no_plan') s.noPlan++;
      if (r.verdict === 'leave_punch') s.leavePunch++;
      if (r.verdict === 'absent_punch') s.absent++;
      if (['short', 'over', 'unregistered', 'pending'].indexOf(r.otStatus) !== -1) s.otDiff++;
    });
    return s;
  }

  // ── TRẠNG THÁI BỘ LỌC (nhớ theo MÁY — thuần UI, không mây/backup) ──
  function ciUiSaved() {
    try { return JSON.parse(localStorage.getItem(HR_CI_UI_KEY)) || {}; } catch (e) { return {}; }
  }
  function ciSaveUi(patch) {
    try { localStorage.setItem(HR_CI_UI_KEY, JSON.stringify(Object.assign({}, ciUiSaved(), patch || {}))); } catch (e) {}
  }
  function ciMonthRange(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return { from: '', to: '' };
    const [y, m] = month.split('-').map(Number);
    const n = new Date(y, m, 0).getDate();
    return { from: `${month}-01`, to: `${month}-${ciPad2(n)}` };
  }
  // Tháng mặc định = tháng có dữ liệu (máy hoặc bố trí) MỚI NHẤT — mở thẻ là thấy ngay
  function ciDefaultMonth() {
    const ds = (state.hrCheckins || []).map(c => String(c.date || '').slice(0, 7))
      .concat((state.hrAssignments || []).map(a => String(a.date || '').slice(0, 7)))
      .filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
    return ds.length ? ds[ds.length - 1] : hrTodayISO().slice(0, 7);
  }
  // ─── KỲ ĐỐI CHIẾU: NGÀY / TUẦN / THÁNG (21/10/2026) ─────────────
  // Mặc định 'month' để KHÔNG đổi hành vi cũ. Tuần theo ISO 8601
  // (Thứ 2 → Chủ nhật, tuần chứa Thứ 5). Tự tính tại đây — KHÔNG import
  // planning/report-center (tránh vòng import).
  function ciShiftDays(iso, days) {
    const s = String(iso || '').slice(0, 10);
    const d = new Date(s + 'T00:00:00');
    if (isNaN(d.getTime())) return s;
    d.setDate(d.getDate() + Number(days || 0));
    return `${d.getFullYear()}-${ciPad2(d.getMonth() + 1)}-${ciPad2(d.getDate())}`;
  }
  function ciDefaultDay() {
    const ds = (state.hrCheckins || []).map(c => String(c.date || ''))
      .concat((state.hrAssignments || []).map(a => String(a.date || '')))
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    return ds.length ? ds[ds.length - 1] : hrTodayISO();
  }
  function ciIsoWeekOf(iso) {
    const s = String(iso || '').slice(0, 10);
    const d = new Date(s + 'T00:00:00');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(d.getTime())) return { year: 0, week: 0 };
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dow = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dow);
    const year = t.getUTCFullYear();
    const y0 = new Date(Date.UTC(year, 0, 1));
    return { year, week: Math.ceil((((t - y0) / 86400000) + 1) / 7) };
  }
  function ciIsoWeekKey(iso) {
    const w = ciIsoWeekOf(iso);
    return (w.year && w.week) ? `${w.year}-W${ciPad2(w.week)}` : '';
  }
  function ciIsoWeekRange(weekKey) {
    const m = /^(\d{4})-W(\d{1,2})$/.exec(String(weekKey || ''));
    if (!m) return { from: '', to: '' };
    const y = Number(m[1]), w = Math.min(53, Math.max(1, Number(m[2])));
    const mon = new Date(Date.UTC(y, 0, 4));
    const dow = mon.getUTCDay() || 7;
    mon.setUTCDate(mon.getUTCDate() - dow + 1 + (w - 1) * 7);
    const from = mon.toISOString().slice(0, 10);
    const sun = new Date(mon); sun.setUTCDate(sun.getUTCDate() + 6);
    return { from, to: sun.toISOString().slice(0, 10) };
  }
  function ciPeriodLabelOf(mode, from, to) {
    if (!from) return 'Tất cả thời gian';
    if (mode === 'day') return fmtDateDMY(from);
    if (mode === 'week') {
      const w = ciIsoWeekOf(from);
      return `Tuần ${w.week} · ${fmtDateDMY(from)} – ${fmtDateDMY(to)}`;
    }
    return `Tháng ${from.slice(5, 7)}/${from.slice(0, 4)}`;
  }
  // Khoảng ngày đang xem — nguồn CHÂN LÝ cho bảng + thao tác hàng loạt
  function ciRangeOf(uiIn) {
    const u = uiIn || ciReadUi();
    if (u.mode === 'day') {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(u.day || '') ? u.day : ciDefaultDay();
      return { mode: 'day', from: day, to: day, label: ciPeriodLabelOf('day', day, day) };
    }
    if (u.mode === 'week') {
      const key = /^\d{4}-W\d{1,2}$/.test(u.week || '') ? u.week : ciIsoWeekKey(u.day || ciDefaultDay());
      const r = ciIsoWeekRange(key);
      return { mode: 'week', key, from: r.from, to: r.to, label: ciPeriodLabelOf('week', r.from, r.to) };
    }
    const mr = ciMonthRange(u.month);
    return { mode: 'month', from: mr.from, to: mr.to, label: ciPeriodLabelOf('month', mr.from, mr.to) };
  }

  function ciReadUi() {
    const gv = id => { const el = document.getElementById(id); return el ? String(el.value || '') : ''; };
    const saved = ciUiSaved();
    // KỲ = đã lưu (đổi qua ô nhập/nút ‹ › đều ghi vào đây); chưa có → tháng có dữ
    // liệu máy MỚI NHẤT. KHÔNG đọc thẳng value ô nhập (ô chỉ là hiển thị — nếu
    // đọc, dữ liệu của tháng khác vừa nạp sẽ bị lọc mất).
    const mode = ['day', 'week', 'month'].indexOf(saved.mode) !== -1 ? saved.mode : 'month';
    const month = /^\d{4}-\d{2}$/.test(saved.month || '') ? saved.month : ciDefaultMonth();
    const day = /^\d{4}-\d{2}-\d{2}$/.test(saved.day || '') ? saved.day : ciDefaultDay();
    const week = /^\d{4}-W\d{1,2}$/.test(saved.week || '') ? saved.week : ciIsoWeekKey(day);
    // Bộ phận: ưu tiên lựa chọn đã lưu (mọi thay đổi đều được ghi lại) — ô select
    // trên giao diện chỉ là hiển thị, tránh bị snap về "Tất Cả" khi render lại.
    let dept = saved.dept || gv('hr-ci-filter-dept') || 'all';
    // Bộ phận đã lưu không còn nhân viên nào → về "Tất Cả" (tránh bảng trống khó hiểu)
    if (dept !== 'all' && !(state.hrEmployees || []).some(e => (e.department || '—') === dept)) dept = 'all';
    const onlyEl = document.getElementById('hr-ci-only-issues');
    const leaveEl = document.getElementById('hr-ci-show-leave');
    const badEl = document.getElementById('hr-ci-only-anomaly');
    return {
      mode, day, week, month, dept, q: gv('hr-ci-search'),
      chip: typeof saved.chip === 'string' ? saved.chip : '',
      onlyIssues: onlyEl ? !!onlyEl.checked : true,
      includeLeave: leaveEl ? !!leaveEl.checked : false,
      onlyAnomaly: badEl ? !!badEl.checked : false
    };
  }
  // Ngày "neo" khi đổi chế độ: tuần → Thứ 2 của tuần; tháng → hôm nay nếu cùng tháng
  function ciBaseDayOf(ui) {
    if (ui.mode === 'week' && ui.week) return ciIsoWeekRange(ui.week).from || ui.day;
    if (ui.mode === 'day') return ui.day;
    const today = hrTodayISO();
    return (today.slice(0, 7) === ui.month) ? today : `${ui.month}-01`;
  }
  function applyCiPeriodUi(ui) {
    const mode = ui.mode || 'month';
    const dayEl = document.getElementById('hr-ci-day');
    const monEl = document.getElementById('hr-ci-month');
    if (dayEl) dayEl.hidden = (mode === 'month');
    if (monEl) monEl.hidden = (mode !== 'month');
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-ci-mode]').forEach(b => {
        if (!b || !b.classList) return;
        const on = b.getAttribute('data-ci-mode') === mode;
        b.classList.toggle('is-active', on);
        try { b.setAttribute('aria-pressed', on ? 'true' : 'false'); } catch (e) {}
      });
    }
  }
  function ciSyncToolbar(ui) {
    const mEl = document.getElementById('hr-ci-month');
    if (mEl && mEl.value !== ui.month) mEl.value = ui.month;
    const dayEl = document.getElementById('hr-ci-day');
    if (dayEl) {
      const dayVal = (ui.mode === 'week') ? (ciIsoWeekRange(ui.week).from || ui.day) : ui.day;
      if (dayEl.value !== dayVal) dayEl.value = dayVal;
    }
    const dEl = document.getElementById('hr-ci-filter-dept');
    if (dEl && ui.dept && dEl.value !== ui.dept) dEl.value = ui.dept;
    const qEl = document.getElementById('hr-ci-search');
    if (qEl && !qEl.value && ui.q) qEl.value = ui.q;
    // Ô tick phải phản ánh đúng trạng thái đã lưu (bấm chip sẽ tự bỏ tick)
    const oi = document.getElementById('hr-ci-only-issues');
    if (oi && oi.checked !== ui.onlyIssues) oi.checked = ui.onlyIssues;
    const ol = document.getElementById('hr-ci-show-leave');
    if (ol && ol.checked !== ui.includeLeave) ol.checked = ui.includeLeave;
    const oa = document.getElementById('hr-ci-only-anomaly');
    if (oa && oa.checked !== ui.onlyAnomaly) oa.checked = ui.onlyAnomaly;
    const lbl = document.getElementById('hr-ci-period-label');
    if (lbl) lbl.textContent = ciRangeOf(ui).label;
    applyCiPeriodUi(ui);
  }
  // Đổi chế độ kỳ (Ngày/Tuần/Tháng) — giữ ngày đang xem làm mốc
  function ciSetPeriodMode(mode) {
    if (['day', 'week', 'month'].indexOf(mode) === -1) return false;
    const ui = ciReadUi();
    const base = ciBaseDayOf(ui);
    const patch = { mode };
    if (mode === 'week') { patch.week = ciIsoWeekKey(base); patch.day = base; }
    else if (mode === 'day') { patch.day = base; }
    else { patch.month = String(base).slice(0, 7); }
    ciSaveUi(patch);
    ciRenderCheckinTable();
    return true;
  }
  // ‹ › nhảy theo ĐÚNG chế độ đang xem
  function ciShiftPeriod(delta) {
    const d = Number(delta) || 0;
    if (!d) return;
    const ui = ciReadUi();
    if (ui.mode === 'day') {
      const day = ciShiftDays(ui.day, d);
      ciSaveUi({ day, month: day.slice(0, 7), week: ciIsoWeekKey(day) });
    } else if (ui.mode === 'week') {
      const day = ciShiftDays(ciBaseDayOf(ui), d * 7);
      ciSaveUi({ day, week: ciIsoWeekKey(day), month: day.slice(0, 7) });
    } else {
      const [y, m] = ui.month.split('-').map(Number);
      const nd = new Date(y, m - 1 + d, 1);
      const month = `${nd.getFullYear()}-${ciPad2(nd.getMonth() + 1)}`;
      const el = document.getElementById('hr-ci-month');
      if (el) el.value = month;
      ciSaveUi({ month });
    }
    ciRenderCheckinTable();
  }
  // Giữ tên cũ (test/legacy) — nay mode-aware
  function ciShiftMonth(delta) { ciShiftPeriod(delta); }
  function ciGoToday() {
    const today = hrTodayISO();
    ciSaveUi({ mode: 'day', day: today, month: today.slice(0, 7), week: ciIsoWeekKey(today) });
    ciRenderCheckinTable();
  }
  // Đổi ô NGÀY: chế độ Ngày → đúng ngày đó; chế độ Tuần → tuần chứa ngày đó
  function ciOnDayInput(val) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(val || '')) ? String(val) : ciDefaultDay();
    const ui = ciReadUi();
    const patch = { day, month: day.slice(0, 7) };
    if (ui.mode === 'week') patch.week = ciIsoWeekKey(day);
    ciSaveUi(patch);
    ciRenderCheckinTable();
  }
  // Điều hướng ngược: bấm Ô NGÀY → xem riêng ngày đó (bỏ lọc chip)
  function ciGotoDay(date) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : hrTodayISO();
    ciSaveUi({ mode: 'day', day, month: day.slice(0, 7), week: ciIsoWeekKey(day), chip: '' });
    ciRenderCheckinTable();
  }
  // Điều hướng ngược: bấm TÊN NV → lọc nhanh theo người đó
  function ciFilterByEmployee(employeeId) {
    const name = hrEmpName(employeeId);
    const el = document.getElementById('hr-ci-search');
    if (el) el.value = name || '';
    ciRenderCheckinTable();
  }

  // ── Ô HIỂN THỊ ─────────────────────────────────────────────────
  function ciChip(label, cls, title) {
    return `<span class="hr-chip ${escapeHTML(cls || '')}"${title ? ` title="${escapeHTML(title)}"` : ''}>${escapeHTML(label)}</span>`;
  }
  function ciPlanCell(r) {
    if (!r.plan.hasPlan) return '<span class="ci-none">— chưa bố trí —</span>';
    const schedule = hrAssignmentScheduleOf(r.plan.assignments);
    const items = r.plan.assignments.map(a => {
      const range = hrShiftRange(hrShiftCfg(a.department || r.dept, r.date), a.shiftIdx || 0);
      const end = schedule.endById.get(a.id) || '';
      const time = `${fmtHour(a.start)}${end ? '–' + fmtHour(end) : ' → hết ca (' + fmtHour(range.end) + ')'}`;
      return `<span class="ci-plan-item" title="${escapeHTML(hrPosName(a.positionId) + ' · ' + time)}">
        <strong>${escapeHTML(hrPosName(a.positionId))}</strong> ${escapeHTML(time)}</span>`;
    }).join('');
    const total = r.plan.hc + r.plan.tc;
    return `<div class="ci-plan-list">${items}</div>
      <div class="ci-sub">Bố trí <strong>${escapeHTML(fmtHm(total))}</strong>${r.plan.tc ? ` · HC ${escapeHTML(fmtHm(r.plan.hc))} + TC ${escapeHTML(fmtHm(r.plan.tc))}` : ''}</div>`;
  }
  function ciMachineCell(r) {
    if (!r.rec) return '<span class="ci-none ci-none-off">Không quẹt máy</span>';
    const extras = [];
    if (r.rec.punches > 2) extras.push(`${r.rec.punches} lần quét`);
    if (r.actual.crossNight) extras.push('ghép qua đêm');
    if (r.verdict === 'night_out') extras.push('của ca đêm hôm trước');
    if (r.actual.incomplete && r.verdict !== 'night_out') extras.push(r.actual.inMin ? 'thiếu giờ ra' : 'thiếu giờ vào');
    // Bấm giờ máy = mở luôn "Xử lý dòng công" (chỉ khi có quyền chốt công)
    const timeHtml = canPayLock()
      ? `<button type="button" class="ci-cell-link hr-emp-code" data-ci-open-pay="1" data-ci-emp="${escapeHTML(r.employeeId)}" data-ci-date="${escapeHTML(r.date)}" title="Bấm để mở Xử lý dòng công">${escapeHTML(r.timeText)}</button>`
      : `<span class="hr-emp-code">${escapeHTML(r.timeText)}</span>`;
    return timeHtml +
      (extras.length ? `<div class="ci-sub">${escapeHTML(extras.join(' · '))}</div>` : '');
  }
  function ciActualCell(r) {
    const a = r.actual;
    if (!a.hasPunch) return '<span class="ci-none">—</span>';
    if (a.hc == null) return '<span class="ci-none">— chờ giờ ra —</span>';
    const rounded = (a.tcRaw != null && a.tc != null && a.tc !== a.tcRaw)
      ? `<div class="ci-sub">TC gốc ${escapeHTML(fmtHm(a.tcRaw))} → tròn 30' = ${escapeHTML(fmtHm(a.tc))}</div>` : '';
    return `<strong>HC ${escapeHTML(fmtHm(a.hc))}</strong> · <strong>TC ${escapeHTML(fmtHm(a.tc))}</strong>${rounded}`;
  }
  function ciDiffCell(r) {
    const v = CI_VERDICT[r.verdict] || CI_VERDICT.ok;
    let html = ciChip(v.label, v.cls, r.needsReview ? 'Cần xác nhận' : (r.ack ? 'Đã xác nhận' : 'Khớp'));
    if (r.verdict === 'late' && r.actual.lateMin) html += ` <span class="ci-min">+${r.actual.lateMin}'</span>`;
    if (r.flags.indexOf('early') !== -1 && r.actual.earlyOutMin) html += ` <span class="ci-min">−${r.actual.earlyOutMin}'</span>`;
    if (r.flags.indexOf('early_punch') !== -1) html += ` <span class="ci-min ci-min-hint" title="Quẹt sớm hơn giờ bắt đầu ca từ 30 phút trở lên">quẹt sớm</span>`;
    if (r.flags.indexOf('no_plan_info') !== -1) html += ` <span class="ci-min ci-min-hint" title="Ngày này chưa có bố trí trong Bảng bố trí — chỉ để tham khảo, không tính là lỗi khi chấm tay đã Đi làm">chưa bố trí</span>`;
    if (r.flags.indexOf('night_out_only') !== -1) html += ` <span class="ci-min ci-min-hint" title="Lần quẹt buổi sáng này là GIỜ RA của ca đêm HÔM TRƯỚC — hôm nay chưa có giờ vào. Hãy kiểm tra lại hoặc đánh dấu đã xác nhận.">chỉ có giờ ra ca đêm hôm trước</span>`;
    if (r.anomalies && r.anomalies.length) {
      const t = r.anomalies.map(k => CI_ANOMALY_LABEL[k] || k).join(' · ');
      html += ` <span class="ci-min ci-bad-hint" title="⚠ Dòng bất thường — ${escapeHTML(t)}">⚠ bất thường</span>`;
    }
    if (r.flags.indexOf('leave_mismatch') !== -1) {
      html += ` <span class="ci-min ci-min-hint" title="Giờ làm thực tế lệch với phần còn phải làm sau khi trừ giờ nghỉ">lệch ${escapeHTML(fmtHm(Math.abs(r.leaveDeltaMin || 0)))}</span>`;
    }
    if (r.ack) html += ` <span class="ci-ack-chip" title="${escapeHTML('Xác nhận bởi ' + (r.ack.by || '') + (r.ack.at ? ' lúc ' + String(r.ack.at).slice(0, 16).replace('T', ' ') : '') + (r.ack.note ? ' — ' + r.ack.note : ''))}">✓ đã xác nhận</span>`;
    // Trạng thái XỬ LÝ DÒNG CÔNG (20/10/2026): Chờ duyệt / Đã chốt / Bị từ chối / Miễn trừ
    const payChip = payRowChipHtml(r.employeeId, r.date);
    if (payChip) html += ' ' + payChip;
    return html;
  }
  function ciLeaveOtCell(r) {
    const parts = [];
    if (r.leave) {
      const title = `${r.leave.label}${r.leave.fullDay ? '' : ' — còn phải làm ' + fmtHm(Math.max(0, r.plan.hc + r.plan.tc - Math.round(r.leave.hours * 60)))}`
        + (r.leave.leave.approvedBy ? ' · duyệt bởi ' + r.leave.leave.approvedBy : '');
      parts.push(ciChip(r.leave.label, r.leave.fullDay ? 'ok' : 'warn', title));
    }
    if (r.ot.approvedMin > 0) parts.push(ciChip(`TC đơn ${fmtHm(r.ot.approvedMin)}`, 'warn', 'Tổng giờ tăng ca đã được duyệt trong ngày'));
    if (r.ot.pending.length) {
      const pendMin = r.ot.pending.reduce((s, o) => s + overtimeEffectivePlannedMin(o), 0);
      parts.push(ciChip(`TC chờ duyệt ${fmtHm(pendMin)}`, 'warn', 'Đơn tăng ca chưa được duyệt'));
    }
    if (r.otStatus === 'short' || r.otStatus === 'over') {
      const sign = r.otDelta > 0 ? '+' : '−';
      parts.push(ciChip(`${CI_OT_LABEL[r.otStatus]} ${sign}${fmtHm(Math.abs(r.otDelta))}`, r.otDelta > 0 ? 'warn' : 'off',
        `Máy ${fmtHm(r.actual.tc || 0)} · đơn ${fmtHm(r.ot.approvedMin)}`));
    } else if (r.otStatus === 'unregistered') {
      parts.push(ciChip(CI_OT_LABEL.unregistered, 'off', `Máy ${fmtHm(r.actual.tc || 0)} nhưng chưa có đơn tăng ca được duyệt`));
    } else if (r.otStatus === 'pending') {
      if (!r.ot.pending.length) parts.push(ciChip(CI_OT_LABEL.pending, 'warn'));
    }
    return parts.length ? parts.join(' ') : '<span class="ci-none">—</span>';
  }
  function ciActionCell(r) {
    const btns = [];
    const canApply = r.rec && !r.leave && r.verdict !== 'night_out' && (r.att === '' || r.att === 'absent');
    if (canApply) {
      btns.push(`<button class="btn btn-success btn-sm" data-pay="apply" onclick="app.hrApplyCheckin('${escapeHTML(r.employeeId)}','${escapeHTML(r.date)}')" title="Chấm tay thành Đi làm theo máy"><i data-lucide="check"></i> Áp Dụng</button>`);
    }
    // XỬ LÝ DÒNG CÔNG — thay nút "Xác Nhận" cũ (20/10/2026): ghi nhận giờ để
    // tính lương / bổ sung đơn TC / sửa giờ máy / hủy TC vượt / miễn trừ.
    const pr = payRowOf(r.employeeId, r.date);
    const empA = escapeHTML(r.employeeId);
    const dateA = escapeHTML(r.date);
    btns.push(`<button class="btn btn-outline btn-sm" data-pay="lock" data-ci-pay="1" data-ci-emp="${empA}" data-ci-date="${dateA}" title="Xử lý dòng công: chấp nhận giờ làm · bổ sung đơn TC · sửa giờ máy · hủy TC vượt · miễn trừ"><i data-lucide="clipboard-check"></i> Xử lý</button>`);
    if (pr && pr.status === 'cho_duyet') {
      btns.push(`<button class="btn btn-success btn-sm" data-manager-only data-ci-pay-approve="1" data-ci-emp="${empA}" data-ci-date="${dateA}" title="Duyệt đề nghị của dòng này (Admin / Ban Quản Lý)"><i data-lucide="badge-check"></i> Duyệt</button>`);
      btns.push(`<button class="btn btn-outline btn-sm" data-manager-only data-ci-pay-reject="1" data-ci-emp="${empA}" data-ci-date="${dateA}" title="Từ chối đề nghị của dòng này" style="color:var(--danger);"><i data-lucide="x"></i></button>`);
    }
    if (r.rec) {
      btns.push(`<button class="btn btn-outline btn-icon btn-sm" data-pay="apply" onclick="app.hrDeleteCheckin('${escapeHTML(r.rec.id)}')" title="Xóa bản ghi giờ này" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>`);
    }
    return `<div class="ci-actions">${btns.join('')}</div>`;
  }

  // ── RENDER BẢNG ĐỐI CHIẾU ──────────────────────────────────────
  // ── CHÍP LỌC NHANH (21/10/2026) ─────────────────────────────────
  // Bấm chíp = LỌC theo nhóm + tự bỏ tick "Chỉ dòng cần xác nhận/bất thường"
  // + nhảy tới dòng đầu tiên (tô sáng). Bấm lại / chíp Tổng = bỏ lọc.
  const CI_CHIP_DEFS = [
    { key: 'ok', label: 'Khớp' },
    { key: 'review', label: 'Cần xác nhận', cls: 'is-warn' },
    { key: 'bad', label: '⚠ Bất thường', cls: 'is-danger' },
    { key: 'late', label: 'Đi muộn' },
    { key: 'early', label: 'Về sớm' },
    { key: 'noOut', label: 'Thiếu giờ ra' },
    { key: 'noIn', label: 'Thiếu giờ vào' },
    { key: 'nightOut', label: 'Ca đêm (ra hôm trước)', cls: 'is-off' },
    { key: 'noPunch', label: 'Không quẹt máy' },
    { key: 'noPlan', label: 'Chưa bố trí' },
    { key: 'leavePunch', label: 'Nghỉ có quẹt' },
    { key: 'absent', label: 'Chấm tay Vắng' },
    { key: 'otDiff', label: 'TC lệch' }
  ];
  const CI_CHIP_MATCH = {
    ok: r => !r.ack && r.verdict === 'ok',
    review: r => !!r.needsReview,
    bad: r => !!(r.anomalies && r.anomalies.length),
    late: r => (r.flags || []).indexOf('late') !== -1,
    early: r => (r.flags || []).indexOf('early') !== -1,
    noOut: r => r.verdict === 'no_out',
    noIn: r => r.verdict === 'no_in',
    nightOut: r => r.verdict === 'night_out',
    noPunch: r => r.verdict === 'no_punch',
    noPlan: r => r.verdict === 'no_plan',
    leavePunch: r => r.verdict === 'leave_punch',
    absent: r => r.verdict === 'absent_punch',
    otDiff: r => ['short', 'over', 'unregistered', 'pending'].indexOf(r.otStatus) !== -1
  };
  let ciPendingFlash = false;   // đặt = true khi bấm chíp → render sau tô sáng dòng đầu
  function ciChipCountOf(key, sum) {
    const map = {
      ok: sum.ok, review: sum.review, bad: sum.bad, late: sum.late, early: sum.early,
      noOut: sum.noOut, noIn: sum.noIn, nightOut: sum.nightOut, noPunch: sum.noPunch,
      noPlan: sum.noPlan, leavePunch: sum.leavePunch, absent: sum.absent, otDiff: sum.otDiff
    };
    return map[key] || 0;
  }
  function ciChipLabelOf(key) {
    const d = CI_CHIP_DEFS.find(x => x.key === key);
    return d ? d.label : key;
  }
  function ciChipsHtml(sum, total, ui) {
    const active = ui.chip || '';
    const totalOn = !active || active === 'all';
    let html = `<button type="button" class="hr-stat-chip ci-chip${totalOn ? ' is-active' : ''}"`
      + ` data-ci-chip="all" aria-pressed="${totalOn ? 'true' : 'false'}" title="Bấm để bỏ lọc chip — xem tất cả">`
      + `<i data-lucide="rows-3"></i> Tổng: <strong>${total}</strong></button>`;
    html += CI_CHIP_DEFS.map(d => {
      const n = ciChipCountOf(d.key, sum);
      if (!n && active !== d.key) return '';
      const on = active === d.key;
      return `<button type="button" class="hr-stat-chip ci-chip${d.cls ? ' ' + d.cls : ''}${on ? ' is-active' : ''}"`
        + ` data-ci-chip="${d.key}" aria-pressed="${on ? 'true' : 'false'}"`
        + ` title="Bấm để lọc ${escapeHTML(d.label)} + nhảy tới dòng đầu tiên">`
        + `${escapeHTML(d.label)}: <strong>${n}</strong></button>`;
    }).join('');
    if (active && active !== 'all') {
      html += `<button type="button" class="hr-stat-chip ci-chip ci-chip-clear" data-ci-chip="all" title="Bỏ lọc chip">✕ Bỏ lọc</button>`;
    }
    return html;
  }
  function ciOnChipClick(key) {
    const ui = ciReadUi();
    const k = String(key || '');
    const cur = ui.chip || '';
    const patch = { onlyIssues: false, onlyAnomaly: false };
    if (!k || k === 'all' || k === cur) {
      patch.chip = '';
      patch.onlyIssues = true;      // về mặc định: chỉ dòng cần xác nhận
    } else {
      patch.chip = k;
    }
    ciSaveUi(patch);
    // PHẢI cập nhật ô tick NGAY: ciReadUi() đọc trạng thái checkbox từ DOM, nếu
    // không render kế tiếp sẽ đọc lại giá trị CŨ và ghi đè quyết định vừa lưu.
    const oiEl = document.getElementById('hr-ci-only-issues');
    if (oiEl) oiEl.checked = !!patch.onlyIssues;
    const oaEl = document.getElementById('hr-ci-only-anomaly');
    if (oaEl) oaEl.checked = false;
    ciPendingFlash = !!patch.chip;
    ciRenderCheckinTable();
    ciScrollToFirstRow();
  }
  function ciScrollToFirstRow() {
    try {
      const tbody = document.getElementById('hr-ci-body');
      const tr = (tbody && typeof tbody.querySelector === 'function') ? tbody.querySelector('tr[data-ci-row]') : null;
      if (!tr || typeof tr.scrollIntoView !== 'function') return false;
      tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return true;
    } catch (e) { return false; }
  }
  function ciRenderCheckinTable() {
    const tbody = document.getElementById('hr-ci-body');
    if (!tbody) return;
    const ui = ciReadUi();
    ciSyncToolbar(ui);
    // KỲ = Ngày / Tuần / Tháng (nguồn chân lý chung cho cả thao tác hàng loạt)
    const range = ciRangeOf(ui);
    const allRows = ciRowsForRange(range.from, range.to, Object.assign({}, ui, { onlyIssues: false, onlyAnomaly: false }));
    const sum = ciSummaryOf(allRows);
    let rows = ui.onlyIssues ? allRows.filter(r => r.needsReview) : allRows;
    if (ui.onlyAnomaly) rows = rows.filter(r => r.anomalies && r.anomalies.length);
    // CHÍP đang chọn là bộ lọc CUỐI (đã tự bỏ 2 ô tick khi bấm chíp)
    if (ui.chip && ui.chip !== 'all' && CI_CHIP_MATCH[ui.chip]) rows = rows.filter(CI_CHIP_MATCH[ui.chip]);
    if (hrRowsLimit.ci < 1) hrRowsLimit.ci = HR_ROWS_PAGE;
    // Tô sáng dòng ĐẦU TIÊN sau khi bấm chíp (dòng đầu luôn nằm trong trang 1)
    const flashKey = ciPendingFlash && rows.length ? `${rows[0].employeeId}|${rows[0].date}` : '';
    ciPendingFlash = false;
    const countEl = document.getElementById('hr-ci-count');
    if (countEl) {
      countEl.textContent = `${range.label} · ${allRows.length} dòng · ${sum.review} cần xác nhận`
        + (sum.ack ? ` · ${sum.ack} đã xác nhận` : '')
        + (sum.bad ? ` · ⚠ ${sum.bad} bất thường` : '')
        + (ui.chip && ui.chip !== 'all' ? ` · đang lọc: ${ciChipLabelOf(ui.chip)}` : '');
    }
    const chipsEl = document.getElementById('hr-ci-chips');
    if (chipsEl) chipsEl.innerHTML = ciChipsHtml(sum, allRows.length, ui);
    if (!rows.length) {
      const msg = !allRows.length
        ? 'Chưa có dữ liệu trong kỳ. Bấm “Nạp Giờ Máy” để chọn file Excel máy chấm công xuất ra.'
        : (ui.chip && ui.chip !== 'all'
          ? `Không có dòng nào thuộc nhóm “${escapeHTML(ciChipLabelOf(ui.chip))}” trong kỳ này — bấm chíp “Tổng” để bỏ lọc.`
          : (ui.onlyAnomaly
            ? 'Không có dòng nào BẤT THƯỜNG trong kỳ này — bỏ tích “Chỉ dòng bất thường” (hoặc bấm chíp “Tổng”).'
            : 'Không có dòng nào cần xác nhận trong kỳ này — bỏ tích “Chỉ dòng cần xác nhận” (hoặc bấm chíp “Tổng”).'));
      tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding:26px;color:var(--text-muted);">
        <i data-lucide="clock" style="width:26px;height:26px;margin-bottom:6px;"></i>
        <p>${msg}</p></td></tr>`;
      hrScheduleIcons();
      return;
    }
    const shown = rows.slice(0, hrRowsLimit.ci);
    tbody.innerHTML = shown.map(r => {
      const key = `${r.employeeId}|${r.date}`;
      const cls = [r.needsReview ? 'ci-row-review' : '', (r.anomalies && r.anomalies.length) ? 'ci-row-bad' : '',
        (flashKey && key === flashKey) ? 'ci-row-flash' : ''].filter(Boolean).join(' ');
      return `<tr class="${cls}" data-ci-row="${escapeHTML(key)}">
        <td><button type="button" class="ci-cell-link" data-ci-emp="${escapeHTML(r.employeeId)}" title="Bấm để lọc theo nhân viên này"><strong>${escapeHTML(r.employeeName)}</strong></button><br><span class="ci-sub">${escapeHTML(r.dept || '—')}${r.empCode ? ' · ' + escapeHTML(r.empCode) : ''}</span></td>
        <td><button type="button" class="ci-cell-link" data-ci-goto-day="${escapeHTML(r.date)}" title="Bấm để xem riêng ngày ${escapeHTML(fmtDateDMY(r.date))}">${escapeHTML(fmtDateDMY(r.date))}</button></td>
        <td>${ciPlanCell(r)}</td>
        <td>${ciMachineCell(r)}</td>
        <td>${ciActualCell(r)}</td>
        <td>${ciDiffCell(r)}</td>
        <td>${ciLeaveOtCell(r)}</td>
        <td class="text-right">${ciActionCell(r)}</td>
      </tr>`;
    }).join('') +
      hrMoreRowHtml('ci', shown.length, rows.length, 8);
    hrScheduleIcons();
  }

  // ── TỰ ĐIỀN GIỜ KẾT THÚC THỰC TẾ VÀO BẢNG BỐ TRÍ ───────────────
  // Chỉ: ngày TRƯỚC hôm nay · lô đang để trống `end` · là LƯỢT BỐ TRÍ CUỐI
  // của ngày · có giờ ra từ máy · thời lượng hợp lý. KHÔNG ghi đè ô đã nhập.
  function ciSuggestEndFills(opts) {
    const o = opts || {};
    return ciWithCtx(() => ciSuggestEndFillsInner(opts), { from: o.from, to: o.to });
  }
  function ciSuggestEndFillsInner(opts) {
    const o = opts || {};
    const today = hrTodayISO();
    const from = o.from || '', to = o.to || '';
    const deptFilter = o.dept || 'all';
    const round = !!o.round;
    const out = [];
    (state.hrAssignments || []).forEach(a => {
      if (!a || a.end) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.date || ''))) return;
      if (a.date >= today) return;                       // chỉ ngày đã qua
      if (from && a.date < from) return;
      if (to && a.date > to) return;
      const em = hrEmpById(a.employeeId);
      if (deptFilter !== 'all' && (!em || (em.department || '—') !== deptFilter)) return;
      const act = ciActualSplit(a.employeeId, a.date);
      if (!act.hasPunch || !act.outMin) return;          // chưa có giờ ra → chờ file sau
      const list = ciAssignmentsOn(a.employeeId, a.date);
      if (!list.length || list[list.length - 1].id !== a.id) return; // chỉ lượt cuối
      const dept = a.department || (em && em.department) || '';
      const range = hrShiftRange(hrShiftCfg(dept, a.date), a.shiftIdx || 0);
      const startM = ciToMin(a.start) || range.startMin;
      // Giờ ra ĐÃ GHÉP cho ca đêm (VD 19:40 → 06:01 hôm sau = 1801)
      let outM = act.outMin;
      if (!outM) return;
      if (outM <= startM) outM += 1440;
      const dur = outM - startM;
      if (dur < CI_OT_BLOCK_MIN || dur > CI_WORK_DAY_MAX_MIN) return;
      // Làm tròn: TỔNG thời lượng làm việc xuống khối 30' (khớp quy tắc TC)
      const newEndM = round ? startM + Math.floor(dur / CI_OT_BLOCK_MIN) * CI_OT_BLOCK_MIN : outM;
      let oldEndM = ciToMin(a.end);
      if (!oldEndM || oldEndM <= startM) oldEndM = range.endMin;
      if (oldEndM <= startM) oldEndM += 1440;
      const before = ciSplitForDate(dept, a.date, startM, oldEndM, a.shiftIdx || 0);
      const after = ciSplitForDate(dept, a.date, startM, newEndM, a.shiftIdx || 0);
      out.push({
        assignId: a.id, employeeId: a.employeeId, employeeName: hrEmpName(a.employeeId),
        dept: em ? (em.department || '') : '', date: a.date,
        positionName: hrPosName(a.positionId),
        startText: fmtHour(a.start), oldEndText: `hết ca (${fmtHour(range.end)})`,
        newEnd: ciFromMin(newEndM % 1440), punchOut: ciFromMin(act.outMin % 1440),
        deltaMin: newEndM - oldEndM, before, after
      });
    });
    out.sort((x, y) => String(y.date).localeCompare(String(x.date)) ||
      String(x.employeeName).localeCompare(String(y.employeeName), 'vi'));
    return out;
  }

  // Ghi giờ kết thúc vào Bảng bố trí — KHÔNG đụng ô đã có `end`
  function ciApplyEndFills(list) {
    if (!requireEditPermission()) return 0;
    const rows = Array.isArray(list) ? list : [];
    if (!rows.length) return 0;
    const now = new Date().toISOString();
    let n = 0;
    rows.forEach(it => {
      const a = (state.hrAssignments || []).find(x => x.id === it.assignId);
      if (!a || a.end) return;
      a.end = it.newEnd;
      a.endSource = 'machine';   // đánh dấu: giờ kết thúc lấy từ máy chấm công
      a.updatedAt = now;
      n++;
    });
    if (n) { saveHrData(); renderHrView(); }
    return n;
  }

  // Modal xem trước "Điền Giờ Kết Thúc" (bắt buộc xem trước — đổi giờ công đoạn)
  function openCiEndfillModal() {
    // Ghi giờ kết thúc vào BẢNG BỐ TRÍ ⇒ đổi giờ công đoạn ⇒ phải có quyền
    // "Áp dụng chấm công theo máy" (20/10/2026), không chỉ quyền tab Nhân sự.
    if (!requirePayApply()) return;
    const modal = document.getElementById('modal-ci-endfill');
    if (!modal) return;
    const f = document.getElementById('ci-endfill-from');
    if (f && !f.value) f.value = '';
    const t = document.getElementById('ci-endfill-to');
    if (t && !t.value) t.value = hrShiftDateISO(hrTodayISO(), -1);
    renderCiEndfillList();
    modal.classList.add('show');
    hrScheduleIcons();
  }
  function closeCiEndfillModal() {
    document.getElementById('modal-ci-endfill')?.classList.remove('show');
  }
  function renderCiEndfillList() {
    const body = document.getElementById('ci-endfill-body');
    if (!body) return;
    const round = (document.getElementById('ci-endfill-round')?.value || 'exact') === 'round30';
    const from = document.getElementById('ci-endfill-from')?.value || '';
    const to = document.getElementById('ci-endfill-to')?.value || '';
    const dept = document.getElementById('hr-ci-filter-dept')?.value || 'all';
    ciEndfillRows = ciSuggestEndFills({ from, to, dept, round });
    const sumEl = document.getElementById('ci-endfill-summary');
    if (sumEl) {
      sumEl.innerHTML = ciEndfillRows.length
        ? `<span class="hr-stat-chip"><i data-lucide="list-checks"></i> <strong>${ciEndfillRows.length}</strong> lượt bố trí đang để trống giờ kết thúc &amp; đã có giờ ra từ máy</span>
           <span class="hr-stat-chip"><i data-lucide="info"></i> Chỉ áp dụng cho <strong>ngày trước hôm nay</strong> · lượt bố trí <strong>cuối</strong> của ngày · không đè ô đã nhập tay</span>`
        : `<div style="padding:10px 12px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:var(--radius-md);font-size:0.78rem;color:var(--text-muted);">
             Không có lượt bố trí nào cần điền. (Cần: ngày đã qua + ô “Giờ kết thúc” đang để trống + máy đã có giờ ra.)</div>`;
    }
    body.innerHTML = ciEndfillRows.length ? ciEndfillRows.map(r => `<tr>
        <td class="text-center"><input type="checkbox" data-ci-fill="${escapeHTML(r.assignId)}" checked></td>
        <td><strong>${escapeHTML(r.employeeName)}</strong><br><span class="ci-sub">${escapeHTML(r.dept || '—')}</span></td>
        <td>${escapeHTML(fmtDateDMY(r.date))}</td>
        <td>${escapeHTML(r.positionName)}</td>
        <td>${escapeHTML(r.startText)} → ${escapeHTML(r.oldEndText)}</td>
        <td class="hr-emp-code">…${escapeHTML(r.punchOut)}</td>
        <td><strong>${escapeHTML(r.startText)}–${escapeHTML(r.newEnd)}</strong><div class="ci-sub">HC ${escapeHTML(fmtHm(r.before.hc))}/${escapeHTML(fmtHm(r.after.hc))} · TC ${escapeHTML(fmtHm(r.before.tc))}/${escapeHTML(fmtHm(r.after.tc))}</div></td>
      </tr>`).join('') : `<tr><td colspan="7" class="text-center" style="padding:20px;color:var(--text-muted);">— không có dòng nào —</td></tr>`;
    hrScheduleIcons();
  }
  function applyCiEndfill() {
    if (!requirePayApply()) return;
    const picks = [];
    const nodes = document.querySelectorAll ? Array.from(document.querySelectorAll('[data-ci-fill]')) : [];
    nodes.forEach(el => {
      if (!el || !el.checked) return;
      const id = el.getAttribute('data-ci-fill');
      const r = ciEndfillRows.find(x => x.assignId === id);
      if (r) picks.push(r);
    });
    if (!picks.length) { showToast('Chưa chọn dòng nào để điền giờ kết thúc.', 'error'); return; }
    if (!confirm(`Điền giờ kết thúc thực tế cho ${picks.length} lượt bố trí theo máy chấm công?\n\nLƯU Ý: giờ công đoạn của các ngày này sẽ thay đổi theo (công suất / hiệu suất).`)) return;
    const n = ciApplyEndFills(picks);
    closeCiEndfillModal();
    showToast(`Đã điền giờ kết thúc cho ${n} lượt bố trí theo máy chấm công`, 'success');
  }

  // ── ĐÁNH DẤU "ĐÃ XÁC NHẬN" DÒNG ĐỐI CHIẾU (Admin / Ban Quản Lý) ──
  function ciAckDay(employeeId, date, note) {
    if (!canApproveLeave()) {
      showToast('Chỉ Admin & Ban Quản Lý (ban lãnh đạo) mới được xác nhận dòng đối chiếu!', 'error');
      return null;
    }
    if (!employeeId || !date) return null;
    if (!Array.isArray(state.hrCiAcks)) state.hrCiAcks = [];
    const id = `ciack-${date}-${employeeId}`;
    const now = new Date().toISOString();
    const who = (state.currentUser && (state.currentUser.fullname || state.currentUser.email)) || 'Ban lãnh đạo';
    let rec = state.hrCiAcks.find(a => a && a.id === id);
    if (rec) {
      rec.note = note || rec.note || '';
      rec.by = who; rec.at = now; rec.updatedAt = now;
    } else {
      rec = { id, employeeId, date, note: note || '', by: who, at: now, createdAt: now, updatedAt: now };
      state.hrCiAcks.push(rec);
    }
    saveHrData();
    renderHrView();
    showToast(`Đã xác nhận đối chiếu ${hrEmpName(employeeId)} ngày ${fmtDateDMY(date)}`, 'success');
    return rec;
  }
  function ciUnackDay(employeeId, date) {
    if (!canApproveLeave()) {
      showToast('Chỉ Admin & Ban Quản Lý mới được bỏ xác nhận!', 'error');
      return;
    }
    const id = `ciack-${date}-${employeeId}`;
    const rec = (state.hrCiAcks || []).find(a => a && a.id === id);
    if (!rec) return;
    trackDeleted('hrCiAcks', rec.id);
    state.hrCiAcks = (state.hrCiAcks || []).filter(a => a.id !== id);
    saveHrData();
    renderHrView();
    showToast(`Đã bỏ xác nhận ${hrEmpName(employeeId)} ngày ${fmtDateDMY(date)}`, 'info');
  }
  // ═══════════════════════════════════════════════════════════════
  // 8c) XỬ LÝ DÒNG CÔNG — CƠ SỞ CHỐT CÔNG ĐỂ TÍNH LƯƠNG (20/10/2026)
  // ───────────────────────────────────────────────────────────────
  // Mỗi dòng (NV, ngày) có lệch/TC chưa có đơn PHẢI được "Xử lý" trước khi
  // chốt công tháng. 5 hình thức (chốt với người dùng 20/10/2026):
  //   accept    : Chấp nhận giờ làm (ghi nhận HC/TC để tính lương) — hiệu lực ngay
  //   add_ot    : Bổ sung đơn TC (mở form đơn, KHÔNG giới hạn ngày) — chờ duyệt đơn
  //   edit      : Sửa giờ máy (đề xuất in/out) — chờ Admin/BQL duyệt
  //   reject_ot : Hủy phần TC vượt đơn — chờ Admin/BQL duyệt
  //   waive     : Miễn trừ (chỉ Admin) — vẫn ghi số hiện tại + lý do
  // TẤT CẢ đều lưu before/after + người/lúc/lý do ⇒ hồ sơ đối chiếu khi tính lương.
  const PAY_ROW_STATUS = {
    cho_duyet: { label: 'Chờ duyệt', cls: 'wait' },
    da_chot:   { label: 'Đã chốt',  cls: 'ok' },
    tu_choi:   { label: 'Bị từ chối', cls: 'bad' },
    mien:      { label: 'Miễn trừ', cls: 'mien' }
  };
  const PAY_ACTION_LABEL = {
    accept:    'Chấp nhận giờ làm',
    add_ot:    'Bổ sung đơn TC',
    edit:      'Sửa thông tin giờ máy',
    reject_ot: 'Hủy phần TC vượt đơn',
    waive:     'Miễn trừ'
  };
  function payWho() {
    return (state.currentUser && (state.currentUser.fullname || state.currentUser.email || state.currentUser.username)) || '';
  }
  function payRowId(employeeId, date) { return `payrow-${date}-${employeeId}`; }
  function payRowOf(employeeId, date) {
    return (state.hrPayRows || []).find(pr => pr && pr.employeeId === employeeId && pr.date === date) || null;
  }
  function payRowsOfMonth(month) {
    const m = String(month || '');
    return (state.hrPayRows || []).filter(pr => pr && String(pr.month || String(pr.date || '').slice(0, 7)) === m);
  }
  function paySaveRow(rec) {
    const list = state.hrPayRows || (state.hrPayRows = []);
    const i = list.findIndex(pr => pr && pr.id === rec.id);
    if (i >= 0) list[i] = Object.assign({}, list[i], rec); else list.push(rec);
    saveHrData(['hrPayRows']);
  }
  // Ảnh chụp "trước khi xử lý" — lấy từ engine đối chiếu (1 dòng, không quét bảng)
  function paySnapshotOf(employeeId, date) {
    const r = ciCompareDay(employeeId, date);
    const a = (r && r.actual) || {};
    return {
      row: r,
      before: {
        hc: Number(a.hc) || 0,
        tc: Number(a.tc) || 0,
        otApprovedMin: Number(r && r.ot ? r.ot.approvedMin : 0) || 0,
        attStatus: (r && r.att) || '',
        verdict: (r && r.verdict) || '',
        anomalies: (r && r.anomalies) ? r.anomalies.slice() : []
      }
    };
  }
  // Số giờ ĐƯỢC GHI NHẬN của 1 dòng (dùng cho bản chốt công + xuất Excel)
  function payEffectiveOf(row) {
    const a = (row && row.after) || {};
    return {
      hc: Math.max(0, Number(a.hc) || 0),
      tc: Math.max(0, Number(a.tc) || 0),
      otAcceptedMin: Math.max(0, Number(a.otAcceptedMin) || 0),
      otRejectedMin: Math.max(0, Number(a.otRejectedMin) || 0)
    };
  }
  // ① CHẤP NHẬN GIỜ LÀM
  function payAcceptRow(employeeId, date, opts) {
    if (!requirePayLock()) return false;
    const o = opts || {};
    const snap = paySnapshotOf(employeeId, date);
    const r = snap.row;
    if (!r) return false;
    if (!r.actual || (!r.actual.hasPunch && !(r.leave && r.leave.fullDay))) {
      showToast('Dòng này không có giờ máy để chấp nhận. Hãy dùng "Sửa thông tin" hoặc "Miễn trừ".', 'error');
      return false;
    }
    const tc = Number(r.actual.tc) || 0;
    const approved = Number(r.ot.approvedMin) || 0;
    const otMode = o.otMode === 'orderOnly' ? 'orderOnly' : 'asIs';
    const otAccepted = otMode === 'orderOnly' ? Math.min(tc, approved) : tc;
    const old = payRowOf(employeeId, date);
    const now = new Date().toISOString();
    const who = payWho();
    paySaveRow({
      id: payRowId(employeeId, date), employeeId, date, month: String(date).slice(0, 7),
      action: 'accept', status: 'da_chot',
      before: snap.before,
      after: { hc: Number(r.actual.hc) || 0, tc, otAcceptedMin: otAccepted, otRejectedMin: Math.max(0, tc - otAccepted) },
      otMode, reason: String(o.reason || '').trim(), note: String(o.reason || '').trim(),
      requestedBy: who, requestedAt: now, approvedBy: who, approvedAt: now,
      version: (old && old.version ? old.version : 0) + 1, updatedAt: now
    });
    renderHrView();
    showToast(`Đã CHẤP NHẬN giờ làm ${hrEmpName(employeeId)} · ${fmtDateDMY(date)}: HC ${fmtHm(Number(r.actual.hc) || 0)} · TC ghi nhận ${fmtHm(otAccepted)}${tc > otAccepted ? ` (hủy ${fmtHm(tc - otAccepted)})` : ''}`, 'success');
    return true;
  }
  // ④ HỦY PHẦN TC VƯỢT ĐƠN — cần Admin/BQL duyệt
  function payRejectOtRow(employeeId, date, reason) {
    if (!requirePayLock()) return false;
    const why = String(reason || '').trim();
    if (!why) { showToast('Vui lòng nhập lý do hủy giờ tăng ca.', 'error'); return false; }
    const snap = paySnapshotOf(employeeId, date);
    const r = snap.row;
    if (!r) return false;
    const tc = Number(r.actual.tc) || 0;
    const approved = Number(r.ot.approvedMin) || 0;
    const otAccepted = Math.min(tc, approved);
    const old = payRowOf(employeeId, date);
    const now = new Date().toISOString();
    paySaveRow({
      id: payRowId(employeeId, date), employeeId, date, month: String(date).slice(0, 7),
      action: 'reject_ot', status: 'cho_duyet',
      before: snap.before,
      after: { hc: Number(r.actual.hc) || 0, tc, otAcceptedMin: otAccepted, otRejectedMin: Math.max(0, tc - otAccepted) },
      reason: why, note: why,
      requestedBy: payWho(), requestedAt: now,
      version: (old && old.version ? old.version : 0) + 1, updatedAt: now
    });
    renderHrView();
    showToast(`Đã gửi đề nghị HỦY ${fmtHm(Math.max(0, tc - otAccepted))} TC vượt đơn — chờ Admin/Ban Quản Lý duyệt.`, 'success');
    return true;
  }
  // ⑤ MIỄN TRỪ — chỉ Admin
  function payWaiveRow(employeeId, date, reason) {
    if (!state.currentUser || state.currentUser.role !== 'admin') {
      showToast('Chỉ Quản Trị mới được MIỄN TRỪ dòng công.', 'error');
      return false;
    }
    const why = String(reason || '').trim();
    if (!why) { showToast('Vui lòng nhập lý do miễn trừ.', 'error'); return false; }
    const snap = paySnapshotOf(employeeId, date);
    if (!snap.row) return false;
    const tc = Number(snap.row.actual.tc) || 0;
    const approved = Number(snap.row.ot.approvedMin) || 0;
    const old = payRowOf(employeeId, date);
    const now = new Date().toISOString();
    paySaveRow({
      id: payRowId(employeeId, date), employeeId, date, month: String(date).slice(0, 7),
      action: 'waive', status: 'mien',
      before: snap.before,
      after: { hc: Number(snap.row.actual.hc) || 0, tc, otAcceptedMin: Math.min(tc, approved), otRejectedMin: Math.max(0, tc - approved) },
      reason: why, note: why,
      requestedBy: payWho(), requestedAt: now, approvedBy: payWho(), approvedAt: now,
      version: (old && old.version ? old.version : 0) + 1, updatedAt: now
    });
    renderHrView();
    showToast(`Đã MIỄN TRỪ dòng ${hrEmpName(employeeId)} · ${fmtDateDMY(date)} (lý do: ${why})`, 'success');
    return true;
  }
  // ③ SỬA GIỜ MÁY — đề xuất giá trị mới, chờ Admin/BQL duyệt rồi mới ghi
  function payEditRequest(employeeId, date, proposed, reason) {
    if (!requirePayLock()) return false;
    const why = String(reason || '').trim();
    if (!why) { showToast('Vui lòng nhập lý do sửa giờ máy.', 'error'); return false; }
    const inT = String((proposed && proposed.in) || '').trim();
    const outT = String((proposed && proposed.out) || '').trim();
    if (!inT && !outT) { showToast('Nhập ít nhất Giờ vào hoặc Giờ ra mới.', 'error'); return false; }
    const snap = paySnapshotOf(employeeId, date);
    const old = payRowOf(employeeId, date);
    const now = new Date().toISOString();
    paySaveRow({
      id: payRowId(employeeId, date), employeeId, date, month: String(date).slice(0, 7),
      action: 'edit', status: 'cho_duyet',
      before: snap.before,
      after: { hc: 0, tc: 0, otAcceptedMin: 0, otRejectedMin: 0 },   // tính lại khi duyệt
      proposed: { in: inT, out: outT },
      reason: why, note: why,
      requestedBy: payWho(), requestedAt: now,
      version: (old && old.version ? old.version : 0) + 1, updatedAt: now
    });
    renderHrView();
    showToast(`Đã gửi đề nghị SỬA GIỜ MÁY (${inT || '?'}–${outT || '?'}) — chờ Admin/Ban Quản Lý duyệt.`, 'success');
    return true;
  }
  // ② BỔ SUNG ĐƠN TC: ghi nhận "đang chờ duyệt đơn" + mã đơn
  function payMarkAddOt(employeeId, date, otId, reason) {
    const snap = paySnapshotOf(employeeId, date);
    if (!snap.row) return false;
    const tc = Number(snap.row.actual.tc) || 0;
    const approved = Number(snap.row.ot.approvedMin) || 0;
    const old = payRowOf(employeeId, date);
    const now = new Date().toISOString();
    paySaveRow({
      id: payRowId(employeeId, date), employeeId, date, month: String(date).slice(0, 7),
      action: 'add_ot', status: 'cho_duyet',
      before: snap.before,
      after: { hc: Number(snap.row.actual.hc) || 0, tc, otAcceptedMin: Math.min(tc, approved), otRejectedMin: Math.max(0, tc - approved) },
      otId: otId || '',
      reason: String(reason || '').trim(), note: String(reason || '').trim(),
      requestedBy: payWho(), requestedAt: now,
      version: (old && old.version ? old.version : 0) + 1, updatedAt: now
    });
    return true;
  }
  // DUYỆT / TỪ CHỐI dòng công (Admin + Ban Quản Lý)
  function payApproveRow(employeeId, date) {
    if (!canApproveLeave()) { showToast('Chỉ Admin & Ban Quản Lý mới được duyệt dòng công.', 'error'); return false; }
    const row = payRowOf(employeeId, date);
    if (!row) return false;
    if (row.status !== 'cho_duyet') { showToast('Dòng này không ở trạng thái chờ duyệt.', 'info'); return false; }
    if (row.action === 'add_ot') { showToast('Dòng này chờ duyệt ĐƠN TĂNG CA — hãy duyệt đơn TC, hệ thống tự chốt dòng.', 'info'); return false; }
    const now = new Date().toISOString();
    if (row.action === 'edit') {
      // Ghi giờ máy đã duyệt rồi tính lại số
      const rec = (state.hrCheckins || []).find(c => c.employeeId === employeeId && c.date === date);
      if (!rec) { showToast('Không còn bản ghi giờ máy cho ngày này.', 'error'); return false; }
      // ⚠ punchTimes ĐƯỢC ƯU TIÊN hơn in/out khi tính giờ (xem ciPunchListOf)
      // ⇒ phải cập nhật CẢ danh sách lần quẹt, nếu không sửa giờ sẽ KHÔNG có tác dụng.
      const prevIn = rec.in, prevOut = rec.out;
      const newIn = (row.proposed && row.proposed.in) ? row.proposed.in : prevIn;
      const newOut = (row.proposed && row.proposed.out) ? row.proposed.out : prevOut;
      rec.in = newIn; rec.out = newOut;
      if (Array.isArray(rec.punchTimes) && rec.punchTimes.length) {
        const times = rec.punchTimes.map(t => (t === prevIn ? newIn : (t === prevOut ? newOut : t)));
        if (newIn && times.indexOf(newIn) === -1) times.push(newIn);
        if (newOut && times.indexOf(newOut) === -1) times.push(newOut);
        rec.punchTimes = [...new Set(times)].filter(Boolean).sort();
      }
      rec.editedBy = payWho(); rec.editedAt = now;
      const snap = paySnapshotOf(employeeId, date);
      const tc = Number(snap.row.actual.tc) || 0;
      const approved = Number(snap.row.ot.approvedMin) || 0;
      row.after = { hc: Number(snap.row.actual.hc) || 0, tc, otAcceptedMin: tc, otRejectedMin: Math.max(0, tc - approved) };
      row.status = 'da_chot';
      saveHrData(['hrCheckins']);
    } else {
      row.status = row.action === 'waive' ? 'mien' : 'da_chot';
    }
    row.approvedBy = payWho(); row.approvedAt = now; row.updatedAt = now;
    row.version = (Number(row.version) || 0) + 1;
    paySaveRow(row);
    renderHrView();
    showToast(`Đã DUYỆT ${PAY_ACTION_LABEL[row.action] || row.action}: ${hrEmpName(employeeId)} · ${fmtDateDMY(date)}`, 'success');
    return true;
  }
  function payRejectRow(employeeId, date, reason) {
    if (!canApproveLeave()) { showToast('Chỉ Admin & Ban Quản Lý mới được từ chối dòng công.', 'error'); return false; }
    const row = payRowOf(employeeId, date);
    if (!row || row.status !== 'cho_duyet') return false;
    const why = String(reason || '').trim();
    const now = new Date().toISOString();
    row.status = 'tu_choi';
    row.rejectReason = why;
    row.approvedBy = payWho(); row.approvedAt = now; row.updatedAt = now;
    row.version = (Number(row.version) || 0) + 1;
    paySaveRow(row);
    renderHrView();
    showToast(`Đã TỪ CHỐI ${PAY_ACTION_LABEL[row.action] || row.action}: ${hrEmpName(employeeId)} · ${fmtDateDMY(date)}${why ? ` — ${why}` : ''}`, 'info');
    return true;
  }
  // Đơn TC được DUYỆT → tự chốt dòng "add_ot" nếu TC thực tế đã được phủ đủ
  function paySyncOtApproved(ot, silentSave) {
    if (!ot || !ot.employeeId || !ot.date) return;
    const row = payRowOf(ot.employeeId, ot.date);
    if (!row || row.action !== 'add_ot' || row.otId !== ot.id) return;
    const snap = paySnapshotOf(ot.employeeId, ot.date);
    const tc = Number(snap.row && snap.row.actual ? snap.row.actual.tc : 0) || 0;
    const approved = Number(snap.row && snap.row.ot ? snap.row.ot.approvedMin : 0) || 0;
    const now = new Date().toISOString();
    row.after = { hc: Number(snap.row && snap.row.actual ? snap.row.actual.hc : 0) || 0, tc,
      otAcceptedMin: Math.min(tc, approved), otRejectedMin: Math.max(0, tc - approved) };
    row.updatedAt = now;
    row.version = (Number(row.version) || 0) + 1;
    if (approved >= tc) {
      row.status = 'da_chot';
      row.approvedBy = payWho(); row.approvedAt = now;
    } else {
      row.status = 'cho_duyet';
      row.note = `Đơn TC đã duyệt ${fmtHm(approved)} nhưng TC thực tế ${fmtHm(tc)} — còn vượt ${fmtHm(tc - approved)}`;
    }
    if (!silentSave) paySaveRow(row);
  }
  function paySyncOtRejected(ot, reason, silentSave) {
    if (!ot || !ot.employeeId || !ot.date) return;
    const row = payRowOf(ot.employeeId, ot.date);
    if (!row || row.action !== 'add_ot' || row.otId !== ot.id) return;
    const now = new Date().toISOString();
    row.status = 'tu_choi';
    row.rejectReason = reason || 'Đơn tăng ca bị từ chối';
    row.updatedAt = now;
    row.version = (Number(row.version) || 0) + 1;
    if (!silentSave) paySaveRow(row);
  }
  // Nhãn/chip trạng thái dòng công cho bảng đối chiếu
  function payRowChipHtml(employeeId, date) {
    const row = payRowOf(employeeId, date);
    if (!row) return '';
    const st = PAY_ROW_STATUS[row.status] || PAY_ROW_STATUS.cho_duyet;
    const title = `${PAY_ACTION_LABEL[row.action] || row.action} · ${st.label}`
      + (row.reason ? ` · lý do: ${row.reason}` : '')
      + (row.requestedBy ? ` · gửi bởi ${row.requestedBy}` : '')
      + (row.approvedBy ? ` · duyệt bởi ${row.approvedBy}` : '');
    return `<span class="ci-pay-chip is-${st.cls}" title="${escapeHTML(title)}">${escapeHTML(st.label)}</span>`;
  }
  // ── MODAL "XỬ LÝ DÒNG CÔNG" ─────────────────────────────────────
  function ciPayInfoHtml(r) {
    const a = r.actual || {};
    const planTxt = r.plan.hasPlan
      ? `${r.plan.assignments.map(x => hrPosName(x.positionId)).join(' + ')} · ${fmtHm(r.plan.hc + r.plan.tc)}`
      : '— chưa bố trí —';
    const approved = Number(r.ot ? r.ot.approvedMin : 0) || 0;
    const tc = Number(a.tc) || 0;
    const gap = Math.max(0, tc - approved);
    const v = CI_VERDICT[r.verdict] || CI_VERDICT.ok;
    const bad = (r.anomalies && r.anomalies.length)
      ? `<div class="ci-pay-bad">⚠ ${escapeHTML(r.anomalies.map(k => CI_ANOMALY_LABEL[k] || k).join(' · '))}</div>` : '';
    return `<div class="ci-pay-grid">
        <div><span>Nhân viên</span><strong>${escapeHTML(hrEmpName(r.employeeId))}</strong></div>
        <div><span>Ngày</span><strong>${escapeHTML(fmtDateDMY(r.date))}</strong></div>
        <div><span>Bố trí</span><strong>${escapeHTML(planTxt)}</strong></div>
        <div><span>Giờ máy</span><strong>${escapeHTML(r.timeText || '—')}</strong></div>
        <div><span>Thực tế</span><strong>HC ${escapeHTML(fmtHm(a.hc || 0))} · TC ${escapeHTML(fmtHm(tc))}</strong></div>
        <div><span>Đơn TC đã duyệt</span><strong>${escapeHTML(fmtHm(approved))}</strong></div>
      </div>
      <div class="ci-pay-tags">${ciChip(v.label, v.cls)}
        ${gap > 0 ? `<span class="ci-pay-gap">TC vượt đơn ${escapeHTML(fmtHm(gap))}</span>` : '<span class="ci-pay-ok">TC nằm trong đơn</span>'}
        ${r.leave ? ciChip(r.leave.label, 'warn') : ''}
      </div>${bad}`;
  }
  function openCiPayModal(employeeId, date) {
    if (!requirePayLock()) return;
    const modal = document.getElementById('modal-ci-pay');
    if (!modal) return;
    const r = ciCompareDay(employeeId, date);
    if (!r) return;
    const empEl = document.getElementById('ci-pay-emp');
    const dateEl = document.getElementById('ci-pay-date');
    if (empEl) empEl.value = employeeId;
    if (dateEl) dateEl.value = date;
    const info = document.getElementById('ci-pay-info');
    if (info) info.innerHTML = ciPayInfoHtml(r);
    const tc = Number(r.actual ? r.actual.tc : 0) || 0;
    const approved = Number(r.ot ? r.ot.approvedMin : 0) || 0;
    const act = document.getElementById('ci-pay-action');
    if (act) act.value = (!r.actual || !r.actual.hasPunch) ? 'waive' : (tc > approved ? 'add_ot' : 'accept');
    const waiveOpt = document.getElementById('ci-pay-waive-opt');
    if (waiveOpt) waiveOpt.hidden = !(state.currentUser && state.currentUser.role === 'admin');
    const inEl = document.getElementById('ci-pay-in');
    const outEl = document.getElementById('ci-pay-out');
    if (inEl) inEl.value = (r.rec && r.rec.in) ? r.rec.in : '';
    if (outEl) outEl.value = (r.rec && r.rec.out) ? r.rec.out : '';
    const reasonEl = document.getElementById('ci-pay-reason');
    if (reasonEl) reasonEl.value = '';
    syncCiPayForm();
    modal.classList.add('show');
    hrScheduleIcons();
  }
  function closeCiPayModal() {
    document.getElementById('modal-ci-pay')?.classList.remove('show');
  }
  function syncCiPayForm() {
    const act = (document.getElementById('ci-pay-action') || {}).value || 'accept';
    const reqEl = document.getElementById('ci-pay-req');
    if (reqEl) reqEl.style.display = act === 'accept' ? 'none' : '';
    const otMode = document.getElementById('ci-pay-otmode-group');
    if (otMode) otMode.hidden = act !== 'accept';
    const editG = document.getElementById('ci-pay-edit-group');
    if (editG) editG.hidden = act !== 'edit';
    const hint = document.getElementById('ci-pay-hint');
    const HINT = {
      accept: 'Ghi nhận HC/TC của dòng này làm CƠ SỞ TÍNH LƯƠNG. Nếu TC máy > đơn đã duyệt, chọn phần TC được tính.',
      add_ot: 'Mở form đơn tăng ca (điền sẵn từ giờ hết ca → giờ ra thực tế). Đơn được duyệt thì dòng TỰ CHỐT; KHÔNG giới hạn ngày bổ sung.',
      edit: 'Đề xuất giờ vào/ra đúng thực tế. Chỉ ghi vào dữ liệu máy SAU KHI Admin/Ban Quản Lý duyệt.',
      reject_ot: 'Không tính phần TC vượt đơn (quy định: tăng ca phải đăng ký trước). Cần Admin/Ban Quản Lý duyệt.',
      waive: 'Chỉ Quản Trị: chấp nhận ngoại lệ, VẪN ghi số hiện tại + lý do vào biên bản chốt công.'
    };
    if (hint) hint.textContent = HINT[act] || '';
  }
  function ciPaySubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    const emp = (document.getElementById('ci-pay-emp') || {}).value || '';
    const date = (document.getElementById('ci-pay-date') || {}).value || '';
    const act = (document.getElementById('ci-pay-action') || {}).value || 'accept';
    const reason = String((document.getElementById('ci-pay-reason') || {}).value || '').trim();
    if (!emp || !date) return;
    const otRadio = (typeof document.querySelector === 'function')
      ? document.querySelector('input[name="ci-pay-otmode"]:checked') : null;
    const otMode = (otRadio && otRadio.value) || 'asIs';
    if (act !== 'accept' && !reason) { showToast('Vui lòng nhập LÝ DO (bắt buộc với hình thức này).', 'error'); return; }
    if (act === 'accept') {
      if (payAcceptRow(emp, date, { otMode, reason })) closeCiPayModal();
      return;
    }
    if (act === 'reject_ot') {
      if (payRejectOtRow(emp, date, reason)) closeCiPayModal();
      return;
    }
    if (act === 'waive') {
      if (payWaiveRow(emp, date, reason)) closeCiPayModal();
      return;
    }
    if (act === 'edit') {
      const inT = String((document.getElementById('ci-pay-in') || {}).value || '').trim();
      const outT = String((document.getElementById('ci-pay-out') || {}).value || '').trim();
      if (payEditRequest(emp, date, { in: inT, out: outT }, reason)) closeCiPayModal();
      return;
    }
    if (act === 'add_ot') {
      const r = ciCompareDay(emp, date);
      const dept = (r && r.dept) || hrEmpDept(emp);
      const range = hrShiftRange(hrShiftCfg(dept, date), (r && r.actual ? r.actual.shiftIdx : 0) || 0);
      const planEnd = (r && r.plan && r.plan.hasPlan && r.plan.endMin) ? r.plan.endMin : range.endMin;
      const outMin = (r && r.actual && r.actual.outMin) ? r.actual.outMin : 0;
      const startT = ciFromMin(planEnd % 1440);
      const endT = outMin ? ciFromMin(outMin % 1440) : '';
      const tc = Number(r && r.actual ? r.actual.tc : 0) || 0;
      const approved = Number(r && r.ot ? r.ot.approvedMin : 0) || 0;
      closeCiPayModal();
      openOvertimeModal({
        employeeId: emp, employeeName: hrEmpName(emp), date,
        start: startT, end: endT,
        reason: reason || 'Bổ sung đơn TC từ bảng đối chiếu',
        gapMin: Math.max(0, tc - approved)
      });
      return;
    }
  }

  // Giờ chấm công máy dùng cho BẢNG CHẤM CÔNG THÁNG (khi ngày đó KHÔNG có bố trí)
  function ciTimesheetHours(e, dept, date) {
    // Dùng ENGINE ghép ca đêm: ngày chỉ có lần quẹt sáng của ca đêm hôm trước
    // KHÔNG phải ngày làm riêng; ca đêm lấy giờ ra từ lần quẹt sáng NGÀY KẾ.
    const act = ciActualSplit(e.id, date);
    if (!act || !act.hasPunch || act.hc == null) return { hc: 0, tc: 0, worked: false, nightMin: 0 };
    return { hc: act.hc, tc: act.tc || 0, worked: (act.hc + (act.tc || 0)) > 0, nightMin: act.nightMin || 0 };
  }












  // Modal nạp file Excel máy chấm công
  let checkinImportSheet = null;
  let ciImporting = false;      // đang ghi dữ liệu máy → chặn bấm lặp (nút Nạp Dữ Liệu)
  function openCheckinImportModal() {
    if (!requireEditPermission()) return;
    const modal = document.getElementById('modal-checkin-import');
    if (!modal) return;
    if (!(state.hrEmployees || []).length) {
      showToast('Chưa có nhân viên nào — máy chấm công cần MÃ NV trùng "Mã Nhân Viên" trong danh sách!', 'error');
      return;
    }
    checkinImportSheet = null;
    const fileEl = document.getElementById('checkin-import-file');
    if (fileEl) fileEl.value = '';
    document.getElementById('checkin-import-summary').innerHTML = '';
    document.getElementById('btn-do-checkin-import').disabled = true;
    modal.classList.add('show');
    hrScheduleIcons();
  }
  function closeCheckinImportModal() {
    document.getElementById('modal-checkin-import')?.classList.remove('show');
  }
  function handleCheckinImportFile(e) {
    const file = e.target && e.target.files && e.target.files[0];
    const box = document.getElementById('checkin-import-summary');
    const doBtn = document.getElementById('btn-do-checkin-import');
    if (!file || !box || !doBtn) return;
    // THƯ VIỆN NẠP TRỄ: XLSX chưa có (nạp Excel ngay sau boot) → chờ nạp xong rồi tự chạy lại
    if (!window.XLSX) {
      showToast('Đang nạp thư viện đọc Excel…', 'info');
      ensureXlsx().then(() => handleCheckinImportFile(e))
        .catch(() => { showToast('Không tải được thư viện đọc Excel. Kiểm tra kết nối mạng rồi thử lại!', 'error'); box.innerHTML = ''; });
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      checkinImportSheet = null;
      doBtn.disabled = true;
      box.innerHTML = `<div style="font-size:0.75rem;color:var(--danger);padding:8px 10px;background:#fee2e2;border-radius:var(--radius-md);">File quá lớn (${Math.round(file.size / 1024 / 1024)} MB). Hãy xuất Excel theo từng tháng (tối đa 30 MB).</div>`;
      return;
    }
    // LOADING "nông dân chặt tre" + câu vui xoay vòng: hiện NGAY khi chọn file
    // (FileReader + XLSX.read là đồng bộ/nặng — nếu chỉ hiện trong onload thì
    // người dùng thấy màn hình "đứng" mà không biết máy đang làm gì).
    const funLabels = [
      'Chờ xíu nha… đang bê file Excel của máy chấm công về 🎋',
      'Suýt xong rồi… nông dân đang chẻ từng dòng dữ liệu 🌿',
      'Ráng chờ chút nha… tre sắp đổ rồi! 💪'
    ];
    checkinImportSheet = null;
    doBtn.disabled = true;
    box.innerHTML = `<div style="font-size:0.75rem; padding:8px 10px; background:var(--bg-subtle); border:1px dashed var(--border-color); border-radius:var(--radius-md); color:var(--text-muted);">⏳ Chờ xíu nha… đang đọc file “${escapeHTML(file.name)}” (file càng lớn càng lâu).</div>`;
    showTreLoading(funLabels[0], { dur: 800, phrases: funLabels });
    const reader = new FileReader();
    reader.onload = (ev) => {
      const buf = ev.target.result;
      setTimeout(() => {
        let treOk = false;
        try {
          const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          // VÙNG DÙNG THẬT của sheet (chống treo khi file có !ref phình) + trần dòng/cột
          const used = hrSheetUsedRange(ws);
          if (!used.rows) throw new Error('File rỗng');
          const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false, range: used.range });
          if (!aoa.length) throw new Error('File rỗng');
          // File máy chấm công thường có các dòng đầu trang (tên công ty, "Từ ngày... Đến ngày...")
          const headerRow = ciFindHeaderRow(aoa);
          if (headerRow === -1) throw new Error('Không tìm thấy dòng tiêu đề (cần cột Mã NV / Họ Tên và Ngày)');
          const headers = (aoa[headerRow] || []).map(h => String(h ?? ''));
          const col = ciAutoMapCols(headers);
          if (col.code === -1 && col.name === -1) throw new Error('Không nhận ra cột Mã NV / Họ tên');
          if (col.date === -1) throw new Error('Không nhận ra cột Ngày');
          const dataAoa = aoa.slice(headerRow); // nạp từ dòng tiêu đề trở xuống
          // Đếm nhanh số dòng hợp lệ + khớp NV để hiển thị trước khi nạp
          let valid = 0, empOk = 0;
          const missing = [];
          for (let r = 1; r < dataAoa.length; r++) {
            const row = dataAoa[r];
            if (!row || !row.length) continue;
            const dt = ciNormDateTime(col.date >= 0 ? row[col.date] : '');
            if (!dt.date) continue;
            valid++;
            const emp = ciResolveEmployee(col.code >= 0 ? row[col.code] : '', col.name >= 0 ? row[col.name] : '');
            if (emp) empOk++;
            else if (missing.length < 8) {
              missing.push({
                code: String(col.code >= 0 ? (row[col.code] ?? '') : '').trim(),
                name: String(col.name >= 0 ? (row[col.name] ?? '') : '').trim(),
                dept: String(col.dept >= 0 ? (row[col.dept] ?? '') : '').trim()
              });
            }
          }
          checkinImportSheet = { aoa: dataAoa, col, fileName: file.name };
          doBtn.disabled = false;
          const colDesc = [
            col.code !== -1 ? `Mã NV "${headers[col.code]}"` : null,
            col.name !== -1 ? `Họ tên "${headers[col.name]}"` : null,
            `Ngày "${headers[col.date]}"`,
            col.timeIn !== -1
              ? `Giờ vào "${headers[col.timeIn]}"` + (col.timeOut !== -1 ? ` / Giờ ra "${headers[col.timeOut]}"` : '')
              : (col.punchCols && col.punchCols.length
                ? `${col.punchCols.length} cột lần quét ("Lần 1" → "Lần ${col.punchCols.length}") → đầu = vào, cuối = ra`
                : `Từng lần quét "${col.dateTime !== -1 ? headers[col.dateTime] : headers[col.date]}" → đầu = vào, cuối = ra`)
          ].filter(Boolean).join(' · ');
          const missHtml = missing.length
            ? `<div class="ci-miss-list" style="margin-top:6px;padding:6px 8px;background:#fff7ed;border:1px solid #fed7aa;border-radius:var(--radius-sm);">
                 <strong>Không khớp hồ sơ (${valid - empOk} dòng):</strong>
                 ${missing.map(m => `<div>• ${escapeHTML(m.code || '(không mã)')} — ${escapeHTML(m.name || '(không tên)')}${m.dept ? ' · ' + escapeHTML(m.dept) : ''}</div>`).join('')}
                 ${valid - empOk > missing.length ? `<div>… và ${valid - empOk - missing.length} dòng khác</div>` : ''}
                 <div style="margin-top:4px;color:var(--text-muted);">Sửa “Mã Nhân Viên” trong hồ sơ cho khớp, hoặc kiểm tra lại Họ tên (khớp theo mã đã chuẩn hoá, sau đó theo họ tên bỏ dấu).</div>
               </div>` : '';
          box.innerHTML = `<div style="font-size:0.75rem; line-height:1.7; padding:8px 10px; background:var(--bg-subtle); border:1px solid var(--border-color); border-radius:var(--radius-md);">
            <strong>${escapeHTML(file.name)}</strong> — tiêu đề tại dòng ${headerRow + 1}, nhận cột: ${escapeHTML(colDesc)}<br>
            ${valid} dòng có ngày hợp lệ · <strong>${empOk} khớp nhân viên</strong>${valid - empOk > 0 ? ` · <span style="color:var(--danger);">${valid - empOk} dòng không khớp Mã NV/Tên (bỏ qua)</span>` : ''}
            ${used.rowsCapped || used.colsCapped ? `<br><span style="color:var(--danger);">File có ${used.rows} dòng / ${used.cols} cột — chỉ đọc tối đa ${HR_IMPORT_MAX_ROWS} dòng × ${HR_IMPORT_MAX_COLS} cột. Hãy xuất theo từng tháng.</span>` : ''}
          </div>${missHtml}`;
          treOk = true;
        } catch (err) {
          checkinImportSheet = null;
          doBtn.disabled = true;
          box.innerHTML = `<div style="font-size:0.75rem; color:var(--danger); padding:8px 10px; background:#fee2e2; border-radius:var(--radius-md);">Không đọc được file: ${escapeHTML(err.message || String(err))}. Hãy xuất file Excel (.xlsx/.xls/.csv) từ máy chấm công.</div>`;
        } finally {
          hideTreLoading(treOk, { minShow: 800 });
          hrScheduleIcons();
        }
      }, 0);
    };
    reader.onerror = () => {
      checkinImportSheet = null;
      doBtn.disabled = true;
      box.innerHTML = `<div style="font-size:0.75rem; color:var(--danger); padding:8px 10px; background:#fee2e2; border-radius:var(--radius-md);">Không đọc được file (lỗi đọc ổ đĩa / file đang mở ở chương trình khác). Hãy đóng file rồi chọn lại.</div>`;
      hideTreLoading(false);
    };
    reader.readAsArrayBuffer(file);
  }

  function doCheckinImport() {
    if (!requireEditPermission()) return;
    if (!checkinImportSheet || ciImporting) return;   // chống bấm 2 lần
    const sheet = checkinImportSheet;
    const col = sheet.col;
    const doBtn = document.getElementById('btn-do-checkin-import');
    const mode = col.timeIn !== -1 ? 'theo ngày (giờ vào/ra riêng)'
      : (col.punchCols && col.punchCols.length ? `lưới "Lần 1..N" (${col.punchCols.length} cột lần quét, đầu = vào, cuối = ra)`
      : 'gộp từng lần quét (đầu = vào, cuối = ra)');
    const nRows = Math.max(0, (sheet.aoa || []).length - 1);
    // LOADING "nông dân chặt tre" — ghi hàng nghìn dòng + saveHrData (12 key
    // localStorage) + renderHrView (11 bảng) chạy ĐỒNG BỘ nên nếu không che,
    // người dùng tưởng máy bị treo.
    const funLabels = [
      `Chờ xíu nha… đang ghi ${nRows.toLocaleString('vi-VN')} dòng chấm công vào máy 🧾`,
      'Nông dân đang xếp từng ngày công vào sổ… sắp xong! 🌿',
      'Đừng tắt trang nha… tre sắp đổ rồi! 🎋'
    ];
    ciImporting = true;
    if (doBtn) doBtn.disabled = true;
    showTreLoading(funLabels[0], { dur: 800, phrases: funLabels });
    setTimeout(() => {
      let treOk = false;
      try {
        const res = importCheckinsFromSheet(sheet.aoa, col, sheet.fileName);
        // Tùy chọn ngay trong modal: tự điền giờ kết thúc thực tế cho NGÀY ĐÃ QUA
        const autoEl = document.getElementById('checkin-import-autofill');
        const roundEl = document.getElementById('checkin-import-round');
        const autoFill = !!(autoEl && autoEl.checked);
        const round = !!(roundEl && roundEl.value === 'round30');
        closeCheckinImportModal();
        // Nhảy kỳ sang THÁNG MỚI NHẤT có dữ liệu máy (file vừa nạp thường là tháng mới)
        const latestMonth = (state.hrCheckins || [])
          .map(c => String(c.date || '').slice(0, 7))
          .filter(m => /^\d{4}-\d{2}$/.test(m)).sort().pop();
        if (latestMonth) ciSaveUi({ month: latestMonth, mode: 'month', chip: '', dept: 'all' });
        renderHrView();
        showToast(`Nạp xong từ "${sheet.fileName}" (${mode}): ${res.matched} ngày khớp nhân viên` +
          (res.unmatched.length ? ` · ${res.unmatched.length} dòng KHÔNG khớp Mã NV/Tên đã bỏ qua` : ''), 'success');
        treOk = true;
        if (autoFill) {
          // Mở XEM TRƯỚC (không tự ghi) — người dùng xác nhận từng dòng
          const rows = ciSuggestEndFills({ from: '', to: '', dept: 'all', round });
          if (!rows.length) {
            showToast('Không có lượt bố trí nào cần điền giờ kết thúc (chưa có giờ ra hoặc đã điền).', 'info');
          } else {
            const fEl = document.getElementById('ci-endfill-from'); if (fEl) fEl.value = '';
            const tEl = document.getElementById('ci-endfill-to'); if (tEl) tEl.value = hrShiftDateISO(hrTodayISO(), -1);
            const rEl = document.getElementById('ci-endfill-round'); if (rEl) rEl.value = round ? 'round30' : 'exact';
            renderCiEndfillList();
            const modal = document.getElementById('modal-ci-endfill');
            if (modal) { modal.classList.add('show'); hrScheduleIcons(); }
          }
        }
      } catch (err) {
        showToast('Nạp dữ liệu lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
      } finally {
        ciImporting = false;
        if (doBtn) doBtn.disabled = false;
        hideTreLoading(treOk, { minShow: 800 });
        hrScheduleIcons();
      }
    }, 0);
  }
  return {
    ciNormTime, ciTimeFromNum, ciSerialToDateTime, ciNormDateTime, ciFindHeaderRow, ciAutoMapCols, ciResolveEmployee, importCheckinsFromSheet, upsertCheckin, checkinRecordOf, applyCheckinRecord, ciMonthShort, ciPayLockOfMonth, ciRequireMonthUnlocked, ciMonthsOfRange, ciRequireRangeUnlocked, applyAllCheckins, deleteCheckin, deleteCheckinsAll, ciBulkPlanOf, openCiBulkModal, closeCiBulkModal, ciBulkSubmit, renderHrCheckinTable, CI_EARLY_ALLOW_MIN, CI_OT_BLOCK_MIN, CI_LATE_TOL_MIN, CI_WORK_DAY_MAX_MIN, CI_MAX_ROWS, CI_NIGHT_IN_EARLY_MIN, CI_NIGHT_IN_LATE_MIN, CI_NIGHT_OUT_EARLY_MIN, CI_NIGHT_OUT_LATE_MIN, HR_CI_UI_KEY, CI_VERDICT, CI_OT_LABEL, ciMachineDaysCache, ciEndfillRows, ciCtx, ciBuildCtx, ciWithCtx, ciFindCache, ciCheckinOf, ciPunchListOf, ciPlanNightOf, ciNightPairOf, ciNightUsedByPrevOf, ciUsablePunchesOf, ciNightConsumedOf, ciAttRecordOf, ciApprovedLeaveOf, ciAttStatusOf, ciOtListOf, ciPad2, ciToMin, ciFromMin, ciSplitForDate, ciMachineDays, ciAckOf, ciAssignmentsOn, ciPlannedOf, ciShiftGuess, ciOtOf, ciActualSplit, ciLeaveInfoOf, ciCompareDay, ciMachineTimeTextOf, CI_ANOMALY_LABEL, ciAnomalyOf, ciRowsForRange, ciRowsForRangeInner, ciSummaryOf, ciUiSaved, ciSaveUi, ciMonthRange, ciDefaultMonth, ciShiftDays, ciDefaultDay, ciIsoWeekOf, ciIsoWeekKey, ciIsoWeekRange, ciPeriodLabelOf, ciRangeOf, ciReadUi, ciBaseDayOf, applyCiPeriodUi, ciSyncToolbar, ciSetPeriodMode, ciShiftPeriod, ciShiftMonth, ciGoToday, ciOnDayInput, ciGotoDay, ciFilterByEmployee, ciChip, ciPlanCell, ciMachineCell, ciActualCell, ciDiffCell, ciLeaveOtCell, ciActionCell, CI_CHIP_DEFS, CI_CHIP_MATCH, ciPendingFlash, ciChipCountOf, ciChipLabelOf, ciChipsHtml, ciOnChipClick, ciScrollToFirstRow, ciRenderCheckinTable, ciSuggestEndFills, ciSuggestEndFillsInner, ciApplyEndFills, openCiEndfillModal, closeCiEndfillModal, renderCiEndfillList, applyCiEndfill, ciAckDay, ciUnackDay, PAY_ROW_STATUS, PAY_ACTION_LABEL, payWho, payRowId, payRowOf, payRowsOfMonth, paySaveRow, paySnapshotOf, payEffectiveOf, payAcceptRow, payRejectOtRow, payWaiveRow, payEditRequest, payMarkAddOt, payApproveRow, payRejectRow, paySyncOtApproved, paySyncOtRejected, payRowChipHtml, ciPayInfoHtml, openCiPayModal, closeCiPayModal, syncCiPayForm, ciPaySubmit, ciTimesheetHours, checkinImportSheet, ciImporting, openCheckinImportModal, closeCheckinImportModal, handleCheckinImportFile, doCheckinImport
  };
}
