// ===========================================================
// js/hr-shell.js - tach tu js/hr.js (dot 1 - lat cat 5). KHONG import nguoc hr.js.
// hr.js goi initHrShell(ctx) va truyen phu thuoc; hanh vi/schema/API giu nguyen.
// ===========================================================
export function initHrShell(ctx) {
  const { ciDefaultMonth, ciMonthShort, ciReadUi, computeAttendanceStats, fmtDateDMY, hrDeptAliasOf, hrNeedAllRows, hrNeedDateISO, hrNeedTotalsOf, hrTodayISO, leaveDaysCount, payLockOf, payRowsOfMonth, state } = ctx || {};

// ─── 8) THẺ NÔI — LAUNCHER BẂG NHÂN SỰ ─────────────────────────
  // Każda bảng Nhân Sự ma skróconą, pływającą kartę (hr-mini-card) w siatce
  // 5 thẻ na wiersz (desktop) / 3 (tablet) / 2 (telefon w pionie).
  // Bấm thẻ → otwórz szczegółowy bảng (xem / edycja), ponowne bấm → schowaj.
  // ─── 8) THẺ NÔI — LAUNCHER BẰNG DOCK 3 CẤP (19/10/2026) ────────
  // Cấp 1: nút HOME nổi giữa dưới → Cấp 2: 4 icon nhóm → Cấp 3: dải thẻ của
  // nhóm (các .hr-mini-card cũ, giữ nguyên id + listener). Trạng thái THUẦN UI
  // theo phiên (không lưu mây/backup); rời tab Nhân Sự thì tự đóng (main.js).
  const HR_DOCK_GROUPS = [
    { id: 'hoso',       label: 'Hồ sơ & Vị trí', icon: 'users',              color: '#0284c7' },
    { id: 'chamcong',   label: 'Chấm công',      icon: 'clock',              color: '#d97706' },
    { id: 'nghitangca', label: 'Nghỉ & Tăng ca', icon: 'calendar-x',         color: '#ea580c' },
    { id: 'luong',      label: 'Lương',          icon: 'lock',               color: '#0d9488' }
  ];
  let hrDockLevel = 0;   // 0 = đóng · 1 = chọn nhóm · 2 = chọn thẻ
  let hrDockGroup = '';

  function hrDockState() { return { level: hrDockLevel, group: hrDockGroup }; }
  function hrDockSetHidden(el, hidden) {
    if (!el) return;
    el.hidden = !!hidden;
    try { el.setAttribute('aria-hidden', hidden ? 'true' : 'false'); } catch (e) {}
  }
  function hrDockRender() {
    const dock = document.getElementById('hr-dock');
    if (!dock) return;
    try { dock.setAttribute('data-level', String(hrDockLevel)); } catch (e) {}
    if (dock.classList) {
      dock.classList.toggle('is-open', hrDockLevel > 0);
      dock.classList.toggle('is-group', hrDockLevel === 2);
    }
    const home = document.getElementById('hr-dock-home');
    if (home) {
      try {
        home.setAttribute('aria-expanded', hrDockLevel > 0 ? 'true' : 'false');
        home.setAttribute('title', hrDockLevel > 0 ? 'Đóng bảng Nhân Sự' : 'Mở bảng Nhân Sự');
      } catch (e) {}
    }
    hrDockSetHidden(document.getElementById('hr-dock-groups'), hrDockLevel !== 1);
    hrDockSetHidden(document.getElementById('hr-dock-panel'), hrDockLevel !== 2);
    const g = HR_DOCK_GROUPS.find(x => x.id === hrDockGroup) || null;
    const title = document.getElementById('hr-dock-title');
    if (title) title.textContent = g ? g.label : 'Bảng Nhân Sự';
    const countEl = document.getElementById('hr-dock-count');
    if (countEl) {
      let n = 0;
      if (hrDockGroup && typeof document.querySelector === 'function') {
        const panelEl = document.querySelector(`[data-hr-group-panel="${hrDockGroup}"]`);
        if (panelEl && typeof panelEl.querySelectorAll === 'function') {
          n = panelEl.querySelectorAll('.hr-mini-card').length;
        }
      }
      countEl.textContent = n ? `${n} bảng` : '';
    }
    const panel = document.getElementById('hr-dock-panel');
    if (panel && panel.style && typeof panel.style.setProperty === 'function') {
      panel.style.setProperty('--dock-g', g ? g.color : 'var(--primary)');
    }
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-hr-group-panel]').forEach(p => {
        if (p && p.classList) p.classList.toggle('is-active', p.getAttribute('data-hr-group-panel') === hrDockGroup);
      });
      document.querySelectorAll('[data-hr-group]').forEach(b => {
        const on = b && b.getAttribute('data-hr-group') === hrDockGroup;
        if (b && b.classList) b.classList.toggle('is-active', !!on);
        if (b) { try { b.setAttribute('aria-expanded', on ? 'true' : 'false'); } catch (e) {} }
      });
    }
  }
  function hrDockToggle() {
    hrDockLevel = hrDockLevel > 0 ? 0 : 1;
    hrDockGroup = '';
    hrDockRender();
    return hrDockLevel;
  }
  function hrDockOpenGroup(id) {
    if (!HR_DOCK_GROUPS.some(g => g.id === id)) return false;
    hrDockGroup = id;
    hrDockLevel = 2;
    hrDockRender();
    return true;
  }
  function hrDockBack() {
    if (hrDockLevel !== 2) return;
    hrDockLevel = 1;
    hrDockGroup = '';
    hrDockRender();
  }
  function hrDockClose() {
    if (hrDockLevel === 0 && !hrDockGroup) return;
    hrDockLevel = 0;
    hrDockGroup = '';
    hrDockRender();
  }
  // Điều hướng nhanh trong panel dock: cuộn tới bảng Bố trí (data-hr-goto).
  // Ủy quyền ở document để không cần sửa events.js.
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      const t = e && e.target;
      if (!t || typeof t.closest !== 'function') return;
      const gotoBtn = t.closest('[data-hr-goto]');
      if (gotoBtn) {
        const id = gotoBtn.getAttribute('data-hr-goto');
        hrDockClose();
        const el = id ? document.getElementById(id) : null;
        if (el && typeof el.scrollIntoView === 'function') {
          try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
          catch (err) { try { el.scrollIntoView(); } catch (e2) {} }
        }
      }
    });
  }
  // Badge trên bong bóng nhóm + trạng thái chờ duyệt/chốt công trong panel
  function hrDockBadges() {
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text || '';
      if (el.classList) el.classList.toggle('is-on', !!text);
    };
    const emps = state.hrEmployees || [];
    const act = emps.filter(e => (e.status || 'active') === 'active').length;
    set('hr-dock-badge-hoso', emps.length ? `${act} NV` : '');
    const pendLv = (state.hrLeaves || []).filter(l => (l.status || 'pending') === 'pending').length;
    const pendOt = (state.hrOvertimes || []).filter(o => (o.status || 'pending') === 'pending').length;
    const pendTotal = pendLv + pendOt;
    set('hr-dock-badge-nghitangca', pendTotal ? `${pendTotal} chờ` : '');
    set('hr-dock-badge-chamcong', '');
    let payText = '';
    try {
      const month = ciReadUi().month || ciDefaultMonth();
      const lock = payLockOf(month);
      if (lock && lock.status === 'da_chot') payText = `Đã chốt ${ciMonthShort(month)}`;
      else if (lock && lock.status === 'cho_duyet') payText = `Chờ duyệt ${ciMonthShort(month)}`;
      else {
        const pendPay = payRowsOfMonth(month).filter(r => r && r.status === 'cho_duyet').length;
        if (pendPay) payText = `${pendPay} chờ duyệt`;
      }
    } catch (e) { payText = ''; }
    set('hr-dock-badge-luong', payText);
    const parts = [];
    if (pendTotal) parts.push(`${pendTotal} chờ duyệt`);
    if (payText) parts.push(payText);
    set('hr-dock-pending', parts.join(' · '));
  }

  const HR_CARD_DEFS = {
    'hr-emp-card': { el: 'hr-mini-count-emp', count: () => {
      const all = state.hrEmployees || [];
      const act = all.filter(e => (e.status || 'active') === 'active').length;
      return all.length ? `${act}/${all.length} NV` : '0 NV';
    } },
    'hr-att-card': { el: 'hr-mini-count-att', count: () => {
      const d = state.hrAttDate || hrTodayISO();
      const work = (state.hrAttendance || []).filter(a => a.date === d && a.status === 'work').length;
      const pend = (state.hrLeaves || []).filter(l => (l.status || 'pending') === 'pending').length;
      return `${fmtDateDMY(d)} · ${work} đi làm${pend ? ` · ${pend} chờ` : ''}`;
    } },
    'hr-pos-card': { el: 'hr-mini-count-pos', count: () => `${(state.hrPositions || []).length} vị trí` },
    'hr-ci-card': { el: 'hr-mini-count-ci', count: () => `${(state.hrCheckins || []).length} giờ máy` },
    'hr-pay-card': { el: 'hr-mini-count-pay', count: () => {
      const month = ciReadUi().month || ciDefaultMonth();
      const lock = payLockOf(month);
      if (lock && lock.status === 'da_chot') return `Đã chốt ${ciMonthShort(month)}`;
      if (lock && lock.status === 'cho_duyet') return `Chờ duyệt ${ciMonthShort(month)}`;
      const pend = payRowsOfMonth(month).filter(r => r && r.status === 'cho_duyet').length;
      return pend ? `${pend} chờ duyệt` : `Chưa chốt ${ciMonthShort(month)}`;
    } },
    'hr-leave-card': { el: 'hr-mini-count-leave', count: () => {
      const pend = (state.hrLeaves || []).filter(l => (l.status || 'pending') === 'pending').length;
      return pend ? `${pend} chờ duyệt` : `${(state.hrLeaves || []).length} đơn`;
    } },
    'hr-ot-card': { el: 'hr-mini-count-ot', count: () => {
      const list = state.hrOvertimes || [];
      const pend = list.filter(o => (o.status || 'pending') === 'pending').length;
      return pend ? `${pend} chờ duyệt` : `${list.length} đơn`;
    } },
    'hr-stats-card': { el: 'hr-mini-count-stats', count: () => {
      const days = (state.hrLeaves || []).filter(l => (l.status || 'pending') === 'approved')
        .reduce((s, l) => s + (l.days || leaveDaysCount(l.from, l.to)), 0);
      return `${days} ngày nghỉ`;
    } },
    'hr-att-stats-card': { el: 'hr-mini-count-att-stats', count: () => {
      if (!/^\d{4}-\d{2}$/.test(state.hrAttMonth || '')) state.hrAttMonth = hrTodayISO().slice(0, 7);
      const stats = computeAttendanceStats(state.hrAttMonth);
      let work = 0, leave = 0, absent = 0;
      stats.forEach(s => { work += s.work; leave += s.leave; absent += s.absent; });
      const c = work + leave + absent;
      const rate = c ? Math.round(work * 1000 / c) / 10 : null;
      return rate === null ? `${state.hrAttMonth}` : `${rate}% đi làm`;
    } },
    'hr-worker-eval-card': { el: 'hr-mini-count-worker-eval', count: () => {
      const count = (state.hrEmployees || []).filter(e =>
        (e.status || 'active') === 'active' && hrDeptAliasOf(e.department) !== 'Văn Phòng').length;
      return `${count} NV`;
    } },
    'hr-recruit-card': { el: 'hr-mini-count-recruit', count: () => {
      const open = (state.hrRecruitment || []).filter(r => (r.status || 'open') === 'open');
      const missing = open.reduce((s, r) => s + Math.max(0, (r.needQty || 0) - (r.hiredQty || 0)), 0);
      return `${open.length} tuyển${missing ? ` · ${missing} thiếu` : ''}`;
    } },
    'hr-posneed-card': { el: 'hr-mini-count-posneed', count: () => {
      // LIVE theo Bảng bố trí của NGÀY đang xem (không còn dùng haveQty = kỹ năng)
      const { ctx, rows } = hrNeedAllRows(hrNeedDateISO());
      const t = hrNeedTotalsOf(rows);
      if (!ctx.hasData) return `${rows.length} vị trí · chưa có bố trí`;
      return `${rows.length} vị trí${t.shortage ? ` · thiếu ${t.shortage} suất` : ' · đủ người'}`;
    } }
  };

  // Odśwież liczniki na thẻ — wywoływane z renderHrView po wlożeniu danych.
  function updateHrCardGrid() {
    Object.keys(HR_CARD_DEFS).forEach(cardId => {
      try {
        const el = document.getElementById(HR_CARD_DEFS[cardId].el);
        if (el) el.textContent = String(HR_CARD_DEFS[cardId].count());
      } catch (e) { /* nie blokuj rendera tab Nhân Sự */ }
    });
    try { hrDockBadges(); } catch (e) {}
  }

  // Zsynchronizuj podświetlenie thẻ ze stanem bảng — otwarta = widoczna
  // (bez hr-card-hidden) i rozwinięta (bez rate-table-collapsed).
  function syncHrMiniActive() {
    let openId = null;
    Object.keys(HR_CARD_DEFS).forEach(cardId => {
      const c = document.getElementById(cardId);
      if (c && !c.classList.contains('hr-card-hidden') && !c.classList.contains('rate-table-collapsed')) openId = cardId;
    });
    document.querySelectorAll('.hr-mini-card').forEach(t => {
      const act = t.getAttribute('data-hr-card') === openId;
      t.classList.toggle('hr-mini-active', act);
      t.setAttribute('aria-expanded', act ? 'true' : 'false');
    });
  }

  return { hrDockState, hrDockSetHidden, hrDockRender, hrDockToggle, hrDockOpenGroup, hrDockBack, hrDockClose, hrDockBadges, updateHrCardGrid, syncHrMiniActive, HR_DOCK_GROUPS, hrDockLevel, hrDockGroup, HR_CARD_DEFS };
}
