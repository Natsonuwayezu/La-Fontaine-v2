// The frame around every page: sidebar, top bar, user menu, idle timer.
(function(){
  const { el, icon, $, $$, initials, roleLabel } = ELF.utils;
  const Sh = ELF.shell = {};

  Sh.setTheme = function(t){ document.documentElement.setAttribute('data-theme', t); ELF.store.pref.set('theme', t); if (Sh.fillMenu) Sh.fillMenu(); };
  Sh.theme = () => document.documentElement.getAttribute('data-theme') || 'light';

  // ───────────── menu ─────────────
  const PREVIEW = ['admin', 'teacher', 'accountant'];
  // The super administrator can look at any role's menu ("View menu as"), to design pages for that person. Only the sidebar changes, never what the database allows.
  Sh.menuRole = () => {
    const role = ELF.state.user && ELF.state.user.role;
    if (role !== 'super_admin') return role;
    let v = null; try { v = sessionStorage.getItem('elf.menuas'); } catch {}
    return PREVIEW.includes(v) ? v : 'super_admin';
  };
  Sh.previewing = () => Sh.menuRole() !== (ELF.state.user && ELF.state.user.role);
  Sh.setMenuAs = role => { try { role && role !== 'super_admin' ? sessionStorage.setItem('elf.menuas', role) : sessionStorage.removeItem('elf.menuas'); } catch {} Sh.refreshNav(); Sh.fillMenu(); if (ELF.bnav) ELF.bnav.refresh(); };

  function visiblePages(g){
    const sup = ELF.perm.isSuper();
    return g.pages.filter(pg => pg.status === 'ready' ? ELF.perm.canSee(pg) : sup);
  }
  const SECTION = { overview: 'Overview', 'holiday-academics': 'Holiday session', 'holiday-setup': 'Holiday session', data: 'System & Configurations', settings: 'System & Configurations', help: 'System & Configurations' };
  const GROUP_DESC = {
    people: 'Learners, families and guardians.', academics: 'Assessments, marks, registers, report cards and promotion.', attendance: 'Daily registers and attendance reports.',
    teaching: 'Teachers, assignments and timetables.', finance: 'Fees, payments, receipts, balances and approvals.', fees: 'Fees, balances and statements.', holidays: 'The holiday coaching programme.', 'holiday-academics': 'Marks, registers and report cards of the holiday programme.', 'holiday-setup': 'Holiday classes, teachers, learners and approvals.',
    communication: 'Notifications, announcements and reminders.', data: 'Export, import and backups.', settings: 'The school, years, classes, accounts and access.', records: 'Transcripts and the audit trail.'
  };
  let openGroup = null, navMode = null;

  function buildNav(){
    navMode = ELF.state.inHoliday();
    const nav = el('nav', { class: 'sidebar-nav', id: 'sidebarNav', 'aria-label': 'Main menu' });
    let lastSection = null;
    for (const g of ELF.registry.menuFor(Sh.menuRole(), ELF.state.inHoliday())) {
      const pages = visiblePages(g); if (!pages.length) continue;
      const sec = SECTION[g.id] || 'Management & Reports';
      if (sec !== lastSection) { nav.appendChild(el('div', { class: 'nav-section-label' }, sec)); lastSection = sec; }
      if (pages.length === 1) {   // one page: a plain link, no folder
        const pg = pages[0];
        nav.appendChild(el('a', { class: 'nav-item', href: '#/' + pg.id, 'data-module': pg.id, onclick: closeSide }, icon(pg.icon || g.icon), el('span', {}, pg.title)));
        continue;
      }
      const grp = el('div', { class: 'nav-group', id: 'grp-' + g.id, 'data-group': g.id });
      const head = el('div', { class: 'nav-group-header', role: 'button', tabindex: '0', 'aria-expanded': 'false', onclick: () => toggleGroup(g.id), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleGroup(g.id); } } },
        icon(g.icon), el('span', { class: 'label', title: 'Open all of ' + g.title, onclick: e => { e.stopPropagation(); openHub(g, pages); } }, g.title), el('i', { class: 'fa-solid fa-chevron-right nav-chevron' }));
      const inner = el('div', { class: 'nav-children-inner' });
      for (const pg of pages) {
        const soon = pg.status === 'soon';
        inner.appendChild(el('a', { class: 'nav-child', href: '#/' + pg.id, 'data-module': pg.id, onclick: closeSide },
          el('span', { class: 'child-dot' }), el('span', { class: 'child-label' }, pg.title), pg.status === 'soon' ? el('span', { class: 'child-badge amber' }, 'soon') : null,
          !soon && ELF.bnav ? el('button', { class: 'child-pin' + (ELF.bnav.isPinned(pg.id) ? ' on' : ''), type: 'button', title: 'Pin to the bottom bar', 'aria-label': 'Pin ' + pg.title + ' to the bottom bar',
            onclick: e => { e.preventDefault(); e.stopPropagation(); if (ELF.bnav.togglePin(pg.id)) e.currentTarget.classList.toggle('on', ELF.bnav.isPinned(pg.id)); } }, icon('thumbtack')) : null));
      }
      grp.append(head, el('div', { class: 'nav-children', id: 'ch-' + g.id }, inner));
      nav.appendChild(grp);
    }
    return nav;
  }
  function toggleGroup(id, force){
    const header = $(`#grp-${id} .nav-group-header`), kids = $('#ch-' + id); if (!header || !kids) return;
    const open = force == null ? !kids.classList.contains('open') : force;
    if (open && openGroup && openGroup !== id) { const ph = $(`#grp-${openGroup} .nav-group-header`), pc = $('#ch-' + openGroup); if (ph) { ph.classList.remove('open'); ph.setAttribute('aria-expanded', 'false'); } if (pc) pc.classList.remove('open'); }
    header.classList.toggle('open', open); header.setAttribute('aria-expanded', open ? 'true' : 'false'); kids.classList.toggle('open', open);
    openGroup = open ? id : (openGroup === id ? null : openGroup);
  }

  Sh.refreshNav = function(){
    const old = $('#sidebarNav'); if (!old) return;
    openGroup = null; navMode = ELF.state.inHoliday(); old.replaceWith(buildNav());
    const chip = $('.side__preview'); if (chip) chip.remove();
    if (Sh.previewing()) $('.sidebar-header').insertAdjacentElement('afterend', el('div', { class: 'side__preview' }, icon('eye'),
      el('span', {}, 'Viewing the ', el('b', {}, roleLabel(Sh.menuRole())), ' menu'), el('button', { type: 'button', onclick: () => Sh.setMenuAs('super_admin') }, 'Exit')));
    const cur = (location.hash || '').replace(/^#\//, '').split(/[/?]/)[0]; if (cur) Sh.setActive(cur, true);
  };

  // ───────────── a group's pages as cards (click the group name) ─────────────
  function openHub(g, pages){
    closeHub();
    const cards = pages.map(pg => el('a', { class: 'hub-card', href: '#/' + pg.id, onclick: () => { closeHub(); closeSide(); } },
      el('div', { class: 'hub-card-icon' }, icon(pg.icon)), el('div', { class: 'hub-card-text' }, el('div', { class: 'hub-card-title' }, pg.title), el('div', { class: 'hub-card-desc' }, pg.status === 'soon' ? 'Coming soon' : ((ELF.pageDesc && ELF.pageDesc[pg.id]) || '')))));
    const ov = el('div', { class: 'hub-overlay show', id: 'hubOverlay', onclick: e => { if (e.target === ov) closeHub(); } },
      el('div', { class: 'hub-panel', role: 'dialog', 'aria-label': g.title },
        el('div', { class: 'hub-header' }, el('div', { class: 'hub-header-icon' }, icon(g.icon)), el('div', { style: 'flex:1;min-width:0' }, el('h2', {}, g.title), el('div', { class: 'hub-header-sub' }, GROUP_DESC[g.id] || 'Pick a page.')),
          el('button', { class: 'hub-close', type: 'button', 'aria-label': 'Close', onclick: closeHub }, icon('xmark'))),
        el('div', { class: 'hub-body' }, el('div', { class: 'hub-grid' }, ...cards))));
    document.body.appendChild(ov); document.body.classList.add('no-scroll');
  }
  function closeHub(){ const o = $('#hubOverlay'); if (o) o.remove(); if (!$('.sidebar.mobile-open')) document.body.classList.remove('no-scroll'); }

  // ───────────── the sidebar on a phone ─────────────
  const isMobile = () => window.innerWidth <= 820;
  function openSide(){ if (!isMobile()) return; $('#sidebar').classList.add('mobile-open'); $('#sidebarOverlay').classList.add('show'); $('.app').classList.add('nav-open'); document.body.classList.add('no-scroll'); }
  function closeSide(){ const sb = $('#sidebar'); if (!sb) return; sb.classList.remove('mobile-open'); $('#sidebarOverlay').classList.remove('show'); $('.app').classList.remove('nav-open'); if (!$('#hubOverlay')) document.body.classList.remove('no-scroll'); }
  Sh.closeSide = closeSide; Sh.openSide = openSide;

  // ───────────── the year and term pickers ─────────────
  const yLabel = n => String(n || '').replace('-', ' – ');
  const DAY = 86400000, at = d => d ? new Date(d + 'T00:00:00') : null;
  function termInfo(t){
    if (!t) return { pct: 0, phase: 'upcoming', label: 'Upcoming', days: null };
    const now = new Date(), s = at(t.start_date), e = at(t.end_date);
    if (t.status === 'completed' || (e && now > new Date(e.getTime() + DAY))) return { pct: 100, phase: 'complete', label: 'Completed', days: null };
    if (t.status === 'upcoming' || (s && now < s)) return { pct: 0, phase: 'upcoming', label: 'Upcoming', days: s ? Math.max(0, Math.ceil((s - now) / DAY)) : null, until: true };
    const pct = s && e ? Math.max(0, Math.min(100, Math.round((now - s) / (e - s) * 100))) : 0;
    const mid = at(t.midterm_date); const pre = mid ? now < new Date(mid.getTime() + DAY) : ELF.state.settings.term_phase === 'pre_midterm';
    return { pct, phase: pre ? 'pre' : 'post', label: pre ? 'Pre-Midterm' : 'Post-Midterm', days: e ? Math.max(0, Math.ceil((new Date(e.getTime() + DAY) - now) / DAY)) : null };
  }
  function closeDrops(){ $$('.badge-dropdown.open, .badge-pill.open').forEach(x => x.classList.remove('open')); const u = $('#userDropdown'); if (u) u.classList.remove('open'); const m = $('#userMenu'); if (m) m.classList.remove('open'); }
  function toggleDrop(id, pillId){
    const d = $('#' + id), p = $('#' + pillId), was = d.classList.contains('open'); closeDrops();
    if (!was) { d.classList.add('open'); p.classList.add('open'); }
  }
  function afterChange(msg){ closeDrops(); Sh.updateView(); ELF.ui.toast(msg, 'info'); if (ensurePageInMenu()) return; if (ELF.router && ELF.router.reload) ELF.router.reload(true); }
  function chooseYear(y){
    const S = ELF.state, cur = S.viewYear(); if (cur && cur.id === y.id) return closeDrops();
    const t = S.termByDate(y.id); S.setView(y.id, t ? t.id : null); afterChange('Now showing ' + yLabel(y.name) + (t ? ' · ' + t.name : ''));
  }
  function chooseTerm(t){
    const S = ELF.state, cur = S.viewTerm(); if (cur && cur.id === t.id) return closeDrops();
    S.setView(S.viewYear().id, t.id); afterChange('Now showing ' + yLabel(S.viewYear().name) + ' · ' + t.name);
  }
  function chooseHoliday(tt){
    const S = ELF.state; if (S.holAfter() === tt.id) return closeDrops();
    S.setHoliday(tt.id); afterChange('Now showing ' + S.holName(tt) + ' · ' + yLabel((S.data.years || []).find(x => x.id === tt.year_id).name));
  }
  const curPage = () => (location.hash || '').replace(/^#\//, '').split(/[/?]/)[0];
  // after the menu changes (term mode <-> holiday mode), a page that is not in the new menu is left for the dashboard
  function ensurePageInMenu(){
    const cur = curPage(); if (!cur || cur === 'dashboard') return false;
    const ids = ELF.registry.menuFor(Sh.menuRole(), ELF.state.inHoliday()).flatMap(g => g.pages.map(p => p.id));
    if (ids.includes(cur)) return false;
    location.hash = '#/dashboard'; return true;
  }
  // step into the holiday of the term that just ended (or the latest one), or back into term mode
  Sh.switchMode = function(){
    const S = ELF.state; closeDrops();
    if (S.inHoliday()) { S.setTermMode(); afterChange('Term mode'); return; }
    let a = S.holAfterCalendar();
    if (!a) { const td = S.today(), ended = (S.data.terms || []).filter(x => x.end_date && x.end_date < td).sort((p, q) => p.end_date < q.end_date ? 1 : -1)[0]; a = ended && ended.id; }
    if (!a) { ELF.ui.toast('No term has ended yet, so there is no holiday to show.', 'info'); return; }
    S.setHoliday(a); afterChange('Holiday mode · ' + S.holName((S.data.terms || []).find(x => x.id === a)));
  };
  Sh.backToNow = function(){ ELF.state.resetView(); afterChange('Back to the current period'); };

  Sh.updateView = function(){
    const S = ELF.state, t = S.viewTerm(); if (!$('#yearBadge')) return;
    const per = S.period(), other = S.viewingOther(), hAfter = S.holAfter(), hol = hAfter ? S.holInfo(hAfter) : null, holiday = !!hol;
    const hy = hol ? (S.data.years || []).find(x => x.id === hol.year_id) : null, y = hy || S.viewYear();
    document.body.classList.toggle('mode-holiday', holiday);
    const msb = $('#modeSwitch'); if (msb) { msb.classList.toggle('is-holiday', holiday); $('#msIc').replaceChildren(icon(holiday ? 'umbrella-beach' : 'school'));
      $('#msMain').textContent = holiday ? 'Holiday mode' : 'Term mode'; $('#msSub').textContent = holiday ? 'Switch to term mode' : 'Go to holiday mode'; }
    if (navMode !== null && navMode !== holiday) { Sh.refreshNav(); ensurePageInMenu(); if (ELF.bnav && ELF.bnav.refresh) ELF.bnav.refresh(); }
    const info = hol ? { pct: hol.pct, phase: hol.phase === 'holiday' ? 'holiday' : hol.phase === 'complete' ? 'complete' : 'upcoming', label: hol.phase === 'holiday' ? 'Holiday' : hol.phase === 'complete' ? 'Completed' : 'Upcoming', days: hol.daysLeft, dayText: 'days to reopen' }
      : (!other && per.mode === 'term') ? { pct: per.pct, phase: per.phase, label: per.label, days: per.daysLeft }
      : termInfo(t);
    $('#currentYearLabel').textContent = y ? yLabel(y.name) : 'No year';
    const ctl = $('#currentTermLabel'); ctl.textContent = holiday ? S.holShort(hol.term) : (t ? t.name : 'No term'); ctl.title = holiday ? S.holName(hol.term) : '';
    const dot = $('#yearDot'); dot.className = 'dot ' + (!y ? 'amber' : y.is_active ? 'green' : y.is_locked ? 'locked' : 'blue'); dot.replaceChildren(y && !y.is_active && y.is_locked ? icon('lock') : '');
    const td = $('#termDot'); td.className = 'dot ' + (info.phase === 'complete' ? 'green' : (info.phase === 'upcoming' || info.phase === 'holiday') ? 'amber' : 'blue');
    const yd = $('#yearDropdown'), tdn = $('#termDropdown');
    yd.replaceChildren(...(S.data.years || []).slice().sort((a, b) => b.name.localeCompare(a.name)).map(yy => el('div', { class: 'badge-dropdown-item' + (y && yy.id === y.id ? ' active' : ''), role: 'option', tabindex: '0', onclick: () => chooseYear(yy), onkeydown: e => { if (e.key === 'Enter') chooseYear(yy); } },
      el('span', { class: 'check' }, icon('check')), yLabel(yy.name), yy.is_active ? el('span', { class: 'bd-tag now' }, 'current') : yy.is_locked ? el('span', { class: 'bd-tag' }, icon('lock')) : null)));
    const calAfter = S.holAfterCalendar();
    const termItem = tt => { const ti = termInfo(tt); return el('div', { class: 'badge-dropdown-item' + (!holiday && t && tt.id === t.id ? ' active' : ''), role: 'option', tabindex: '0', onclick: () => chooseTerm(tt), onkeydown: e => { if (e.key === 'Enter') chooseTerm(tt); } },
      el('span', { class: 'check' }, icon('check')), tt.name, ti.phase === 'pre' || ti.phase === 'post' ? el('span', { class: 'bd-tag now' }, 'now') : ti.phase === 'upcoming' ? el('span', { class: 'bd-tag' }, 'upcoming') : tt.is_locked ? el('span', { class: 'bd-tag' }, icon('lock')) : null); };
    const holItem = tt => el('div', { class: 'badge-dropdown-item is-holiday' + (holiday && hol.after === tt.id ? ' active' : ''), role: 'option', tabindex: '0', onclick: () => chooseHoliday(tt), onkeydown: e => { if (e.key === 'Enter') chooseHoliday(tt); } },
      el('span', { class: 'check' }, icon('check')), icon('umbrella-beach'), S.holName(tt), calAfter === tt.id ? el('span', { class: 'bd-tag now' }, 'now') : null);
    tdn.replaceChildren(...(y ? S.termsOf(y.id) : []).flatMap(tt => tt.end_date ? [termItem(tt), holItem(tt)] : [termItem(tt)]));
    // second row of the top bar
    const ys = $('#yearStatus'); ys.className = 'status-dot ' + (!y ? 'inactive' : y.is_active ? 'active' : y.is_locked ? 'locked' : 'inactive'); ys.replaceChildren(y && !y.is_active && y.is_locked ? icon('lock') : '');
    $('#academicYear').textContent = y ? yLabel(y.name) : '—';
    $('#termDisplay').textContent = holiday ? S.holShort(hol.term) : (t ? t.name : '—'); $('#termDisplay').title = holiday ? S.holName(hol.term) : ''; $('#termBadge').title = holiday ? 'Choose the term or a holiday' : 'Choose the term or a holiday';
    $('#progressFill').style.width = info.pct + '%'; $('#progressText').textContent = info.pct + '%';
    const pb = $('#phaseBadge'); pb.className = 'phase-badge ' + info.phase; pb.textContent = info.label;
    const dl = $('#daysLeftWrap'); if (info.days == null) dl.hidden = true; else { dl.hidden = false; $('#daysLeft').textContent = info.days; $('#daysLeftText').textContent = info.dayText || (info.until ? 'days to start' : 'days left'); }
    // a strip while the person is looking at a period that is not the current one
    const note = $('#viewNote'); if (note) {
      const other = S.viewingOther(); note.hidden = !other;
      if (other) { const sp = note.querySelector('span'); sp.replaceChildren('Viewing ', el('b', {}, yLabel(y.name) + ' · ' + (holiday ? S.holName(hol.term) : (t ? t.name : '')))); sp.title = 'This is not the current period, so entering data only works in the active year.'; }
    }
  };
  Sh.refreshTerm = Sh.updateView;

  // The calendar decides: when a term ends the bars switch to holiday mode, and when the next term's date arrives they switch back,
  // with no one pressing anything. Checked every minute and whenever the tab comes back to the front.
  let periodKey = null;
  function watchPeriod(first){
    const S = ELF.state; if (!$('#yearBadge')) return;
    const p = S.period(), key = p.key + '|' + S.today();
    if (first) { periodKey = key; return; }
    if (key === periodKey) return;
    const was = periodKey; periodKey = key;
    Sh.updateView(); Sh.refreshNav();
    if (was && p.mode === 'holiday') ELF.ui.toast('The term has ended. The school is now on holiday' + (p.daysLeft != null ? ' (' + p.daysLeft + ' days to reopen).' : '.'), 'info');
    else if (was && p.mode === 'term') ELF.ui.toast(p.term.name + ' is now running.', 'info');
  }

  function tick(){
    const n = new Date(), m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const set = (id, v) => { const x = $('#' + id); if (x) x.textContent = v; };
    set('currentDay', n.getDate()); set('currentMonth', m[n.getMonth()]); set('currentYear', n.getFullYear());
    set('currentTime', String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'));
  }

  const ROLE_NOTE = { super_admin: 'Full control of the school system', admin: 'Supervises academics, people and fees', teacher: 'Marks and registers for your classes', accountant: 'Fees, payments and receipts' };
  // ───────────── the person's menu (top right) ─────────────
  Sh.fillMenu = function(){
    const dd = $('#userDropdown'); if (!dd) return; const u = ELF.state.user, dark = Sh.theme() === 'dark';
    const item = (ic, label, fn, cls) => el('button', { class: 'dropdown-item' + (cls ? ' ' + cls : ''), type: 'button', onclick: e => { e.stopPropagation(); closeDrops(); fn(); } }, el('span', { class: 'icon' }, icon(ic)), el('span', { class: 'label' }, label));
    const kids = [
      el('div', { class: 'dropdown-header' }, el('div', { class: 'user-avatar' }, initials(u.name)), el('div', { class: 'user-info' }, el('span', { class: 'name' }, u.name), el('span', { class: 'role' }, roleLabel(u.role) + (u.username ? ' · ' + u.username : '')), el('span', { class: 'role-note' }, ROLE_NOTE[u.role] || ''))),
      el('div', { class: 'dropdown-divider' }),
      item('key', 'Change password', () => Sh.changePassword()),
      item(dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode', () => Sh.setTheme(dark ? 'light' : 'dark')),
      u.role === 'super_admin' ? item('fingerprint', 'My devices', () => ELF.devices.open(u.id, u.name, true)) : null,
      u.role === 'super_admin' ? el('div', { class: 'dropdown-divider' }) : null,
      u.role === 'super_admin' ? el('div', { class: 'dropdown-sect' }, 'View menu as') : null,
      ...(u.role === 'super_admin' ? [['admin', 'user-tie'], ['teacher', 'chalkboard-user'], ['accountant', 'coins']].map(([r, ic]) => item(ic, roleLabel(r), () => Sh.setMenuAs(r), Sh.menuRole() === r ? 'is-on' : '')) : []),
      u.role === 'super_admin' && Sh.previewing() ? item('rotate-left', 'My own menu', () => Sh.setMenuAs('super_admin')) : null,
      el('div', { class: 'dropdown-divider' }),
      u.role === 'super_admin' ? item('gear', 'School settings', () => { location.hash = '#/school-settings'; }) : null,
      item('circle-question', 'Help center', () => { location.hash = '#/help-center'; }),
      el('div', { class: 'dropdown-divider' }),
      item('right-from-bracket', 'Sign out', () => ELF.auth.logout(), 'danger')
    ];
    dd.replaceChildren(...kids.filter(Boolean));
  };

  Sh.mount = function(){
    const u = ELF.state.user, S = ELF.state;
    if (S.restoreView) S.restoreView();
    const sidebar = el('aside', { class: 'sidebar', id: 'sidebar' },
      el('div', { class: 'sidebar-header' },
        el('div', { class: 'school-brand' }, ELF.ui.logo('logo-box'), el('div', { class: 'brand-text' }, el('div', { class: 'brand-name' }, S.schoolName()), el('div', { class: 'brand-sub' }, 'School Management System'))),
        el('div', { class: 'badge-row' },
          el('span', { class: 'badge-pill', id: 'yearBadge', role: 'button', tabindex: '0', 'aria-haspopup': 'listbox', title: 'Choose the school year', onclick: e => { e.stopPropagation(); toggleDrop('yearDropdown', 'yearBadge'); }, onkeydown: e => { if (e.key === 'Enter') toggleDrop('yearDropdown', 'yearBadge'); } },
            el('span', { class: 'dot green', id: 'yearDot' }), el('strong', { id: 'currentYearLabel' }, '…'), el('i', { class: 'fa-solid fa-chevron-down badge-chevron' })),
          el('div', { class: 'badge-dropdown', id: 'yearDropdown', role: 'listbox' }),
          el('span', { class: 'badge-pill', id: 'termBadge', role: 'button', tabindex: '0', 'aria-haspopup': 'listbox', title: 'Choose the term', onclick: e => { e.stopPropagation(); toggleDrop('termDropdown', 'termBadge'); }, onkeydown: e => { if (e.key === 'Enter') toggleDrop('termDropdown', 'termBadge'); } },
            el('span', { class: 'dot blue', id: 'termDot' }), el('strong', { id: 'currentTermLabel' }, '…'), el('i', { class: 'fa-solid fa-chevron-down badge-chevron' })),
          el('div', { class: 'badge-dropdown', id: 'termDropdown', role: 'listbox' }),
          el('a', { class: 'faq-button', href: '#/help-center', 'aria-label': 'Help', onclick: closeSide }, el('i', { class: 'fa-solid fa-question' }), el('span', { class: 'tooltip' }, 'HELP'))),
        el('button', { class: 'mode-switch', id: 'modeSwitch', type: 'button', onclick: Sh.switchMode, hidden: u.role === 'accountant' },
          el('span', { class: 'ms-ic', id: 'msIc' }), el('span', { class: 'ms-text' }, el('b', { id: 'msMain' }, 'Term mode'), el('small', { id: 'msSub' }, 'Go to holiday mode')), el('span', { class: 'ms-go' }, icon('right-left')))),
      buildNav(),
      el('div', { class: 'user-profile' },
        el('div', { class: 'user-avatar' }, initials(u.name)),
        el('div', { class: 'user-info' }, el('div', { class: 'user-name' }, u.name), el('div', { class: 'user-role' }, roleLabel(u.role))),
        el('button', { class: 'logout-btn', type: 'button', title: 'Sign out', 'aria-label': 'Sign out', onclick: () => ELF.auth.logout() }, icon('right-from-bracket'))));

    const topbar = el('header', { class: 'topbar', id: 'topbar' },
      el('div', { class: 'topbar-row1' },
        el('div', { class: 'topbar-left' },
          el('button', { class: 'hamburger-btn', id: 'hamburgerBtn', type: 'button', 'aria-label': 'Open the menu', onclick: openSide }, icon('bars')),
          el('button', { class: 'jump-btn', id: 'jumpBtn', type: 'button', 'aria-label': 'Jump to a page', title: 'Jump to a page (Ctrl+K)', onclick: () => Sh.jump() },
            icon('magnifying-glass'), el('span', { class: 'jump-btn__tx' }, 'Jump to a page…'), el('kbd', { class: 'jump-btn__k' }, 'Ctrl K'))),
        el('div', { class: 'topbar-center' },
          null,
          el('div', { class: 'date-display' }, el('span', { class: 'date-icon' }, el('i', { class: 'fa-regular fa-calendar' })),
            el('span', { class: 'date-text' }, el('span', { class: 'day', id: 'currentDay' }), ' ', el('span', { id: 'currentMonth' }), ' ', el('span', { class: 'year', id: 'currentYear' })),
            el('span', { class: 'divider' }), el('span', { class: 'time-text', id: 'currentTime' }))),
        el('div', { class: 'topbar-right' },
          el('button', { class: 'install-btn', id: 'installBtn', type: 'button', onclick: installApp }, icon('download'), 'Install'),
          el('button', { class: 'icon-btn', id: 'btn-bell', type: 'button', 'aria-label': 'Notifications', title: 'Notifications', onclick: () => ELF.bell.open() }, icon('bell'), el('span', { class: 'notif-count', id: 'bell-badge', hidden: true }, '0')),
          el('div', { class: 'user-menu', id: 'userMenu', role: 'button', tabindex: '0', 'aria-haspopup': 'menu', onclick: e => { if (e.target.closest('#userDropdown')) return; const d = $('#userDropdown'), was = d.classList.contains('open'); closeDrops(); if (!was) { Sh.fillMenu(); d.classList.add('open'); $('#userMenu').classList.add('open'); } }, onkeydown: e => { if (e.key === 'Enter') e.currentTarget.click(); } },
            el('div', { class: 'user-avatar' }, initials(u.name)),
            el('div', { class: 'user-info' }, el('span', { class: 'name' }, u.name.split(' ').slice(0, 2).join(' ')), el('span', { class: 'role' }, roleLabel(u.role))),
            el('span', { class: 'chevron' }, el('i', { class: 'fa-solid fa-chevron-down' })),
            el('div', { class: 'dropdown', id: 'userDropdown' })))),
      el('div', { class: 'topbar-row2' },
        el('div', { class: 'year-badge' }, el('span', { class: 'status-dot active', id: 'yearStatus' }), el('span', {}, 'Year:'), el('strong', { id: 'academicYear' }, '…')),
        el('div', { class: 'term-badge' }, el('strong', { id: 'termDisplay' }, '…')),
        el('div', { class: 'progress-container' }, el('div', { class: 'progress-bar' }, el('div', { class: 'progress-fill', id: 'progressFill' })), el('span', { class: 'progress-text', id: 'progressText' }, '0%')),
        el('span', { class: 'phase-badge', id: 'phaseBadge' }, ''),
        el('span', { class: 'days-remaining', id: 'daysLeftWrap', hidden: true }, el('i', { class: 'fa-regular fa-clock', style: 'opacity:.5' }), el('strong', { id: 'daysLeft' }, '0'), el('span', { id: 'daysLeftText' }, 'days left'))));

    const note = el('div', { class: 'view-note', id: 'viewNote', hidden: true }, icon('eye'), el('span', {}), el('button', { type: 'button', onclick: Sh.backToNow }, 'Current'));
    const app = el('div', { class: 'app' }, el('div', { class: 'sidebar-overlay', id: 'sidebarOverlay', onclick: closeSide }), sidebar,
      el('div', { class: 'main-content' }, topbar, note, el('main', { class: 'app__main', id: 'page-root' })));
    $('#app').replaceChildren(app);
    Sh.fillMenu(); Sh.updateView(); watchPeriod(true); tick(); clearInterval(Sh._clock); Sh._clock = setInterval(() => { tick(); watchPeriod(); }, 20000);
    if (Sh.previewing()) Sh.refreshNav();
    bindOnce();
    Sh.startIdle();
    try { if (ELF.bnav) ELF.bnav.mount(); } catch (e) { console.warn('[bnav]', e); }
    try { if (ELF.bell && ELF.bell.start) ELF.bell.start(); } catch (e) { console.warn('[bell]', e); }
  };

  // listeners that live as long as the page: click outside, Escape, resize, swipe, install
  let bound = false, deferredInstall = null;
  function installApp(){ if (!deferredInstall) return; deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; const b = $('#installBtn'); if (b) b.classList.remove('show'); }); }
  function bindOnce(){
    if (bound) return; bound = true;
    document.addEventListener('click', e => {
      if (!e.target.closest('.badge-pill') && !e.target.closest('.badge-dropdown') && !e.target.closest('.user-menu')) closeDrops();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrops(); closeHub(); closeSide(); } });
    window.addEventListener('resize', () => { if (!isMobile()) closeSide(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); watchPeriod(); } });
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; const b = $('#installBtn'); if (b) b.classList.add('show'); });
    window.addEventListener('appinstalled', () => { deferredInstall = null; const b = $('#installBtn'); if (b) b.classList.remove('show'); });
    // swipe: from the left edge (or the top bar) to the right opens the menu; a swipe to the left closes it
    let sx = 0, sy = 0, st = 0, from = '';
    document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); const el0 = e.target && e.target.closest ? e.target : document.body; from = el0.closest('.sidebar') ? 'side' : (sx <= 26 || el0.closest('.topbar')) ? 'edge' : ''; }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!isMobile() || !$('#sidebar')) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy, open = $('#sidebar').classList.contains('mobile-open');
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - st > 900) return;
      if (!open && from === 'edge' && dx > 0) openSide();
      else if (open && dx < 0) closeSide();
    }, { passive: true });
  }

  Sh.setActive = function(id, quiet){
    if (!quiet && ELF.bnav) ELF.bnav.track(id);
    $$('.nav-child.active, .nav-item.active').forEach(n => n.classList.remove('active'));
    const a = $(`[data-module="${id}"]`);
    const entry = ELF.registry.find(id);
    if (a) { a.classList.add('active'); const g = a.closest('.nav-group'); if (g) toggleGroup(g.id.replace('grp-', ''), true); }
    if (entry) { const t = $('#pageTitle'); if (t) t.replaceChildren(el('span', { class: 'highlight' }, entry.title)); const s = $('#pageSubtitle'); if (s) s.textContent = entry.group ? entry.group.title : ELF.state.schoolName(); }
    closeSide();
  };

  Sh.pageHead = ({ title, sub, actions, refresh }) => {
    const ex = ELF.exporter ? ELF.exporter.buttons() : null;   // one Export button on the table pages
    const id = (location.hash || '').replace(/^#\//, '').split(/[?\/]/)[0];
    const auto = !!(ELF.exporter && ELF.exporter.PAGES.indexOf(id) >= 0);
    const rf = refresh === false ? null : (refresh || auto) ? ELF.tb.refreshButton(typeof refresh === 'function' ? refresh : null) : null;
    const all = [actions, ex, rf].filter(Boolean);
    return el('div', { class: 'page__head' },
      el('div', {}, el('h1', { class: 'page__title' }, title), sub ? el('p', { class: 'page__sub' }, sub) : null),
      all.length ? el('div', { class: 'page__actions' }, ...all) : null);
  };

  // Jump to a page: type a few letters, press Enter. Lists only the pages this person can open.
  Sh.jump = function(){
    const pages = [];
    for (const g of ELF.registry.menuFor(Sh.menuRole(), ELF.state.inHoliday())) for (const pg of visiblePages(g)) if (pg.status !== 'soon') pages.push({ id: pg.id, title: pg.title, group: g.title, icon: pg.icon || g.icon });
    const list = el('div', { class: 'jump-list', role: 'listbox' });
    const input = el('input', { class: 'input', type: 'search', placeholder: 'Type a page name…', autocomplete: 'off', 'aria-label': 'Page name' });
    let shown = [], at = 0, api = null;
    const go = pg => { if (!pg) return; api.close(); location.hash = '#/' + pg.id; };
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      shown = pages.filter(p => !q || (p.title + ' ' + p.group).toLowerCase().includes(q)).slice(0, 30); at = Math.min(at, Math.max(0, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((p, i) => el('button', { type: 'button', class: 'jump-item' + (i === at ? ' is-on' : ''), role: 'option', onclick: () => go(p), onmouseenter: () => { at = i; list.querySelectorAll('.jump-item').forEach((n, j) => n.classList.toggle('is-on', j === i)); } },
        icon(p.icon), el('b', {}, p.title), el('small', {}, p.group))) : [el('p', { class: 'jump-none' }, 'No page matches "' + input.value + '".')]));
    };
    input.addEventListener('input', () => { at = 0; paint(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(shown.length - 1, at + 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(shown[at]); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = list.querySelector('.is-on'); if (n) n.scrollIntoView({ block: 'nearest' }); }
    });
    api = ELF.ui.modal({ title: 'Jump to a page', body: el('div', { class: 'jump' }, input, list) });
    paint(); input.focus();
  };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && document.getElementById('jumpBtn')) { e.preventDefault(); if (!document.querySelector('.jump')) Sh.jump(); } });

  // A password box with an eye to show what was typed.
  function pwField(id, label, auto){
    const input = el('input', { class: 'input', type: 'password', autocomplete: auto, id });
    const eye = el('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Show password', title: 'Show or hide', onclick: () => {
      const show = input.type === 'password'; input.type = show ? 'text' : 'password';
      eye.replaceChildren(icon(show ? 'eye-slash' : 'eye')); eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); input.focus(); } }, icon('eye'));
    return { input, wrap: el('div', { class: 'field' }, el('label', { for: id }, label), el('div', { class: 'pw-box' }, input, eye)) };
  }
  const PW_RULES = [['len', 'At least 8 characters', v => v.length >= 8], ['up', 'A capital letter', v => /[A-Z]/.test(v)], ['lo', 'A small letter', v => /[a-z]/.test(v)],
    ['no', 'A number', v => /[0-9]/.test(v)], ['sy', 'A sign such as ! @ # $', v => /[^A-Za-z0-9]/.test(v)]];

  Sh.changePassword = function(){
    const f1 = pwField('pw-cur', 'Current password', 'current-password'), f2 = pwField('pw-new', 'New password', 'new-password'), f3 = pwField('pw-new2', 'Repeat new password', 'new-password');
    const cur = f1.input, n1 = f2.input, n2 = f3.input;
    const msg = el('div', { class: 'field__error', id: 'pw-msg' });
    const bars = el('div', { class: 'pw-bars' }, [0, 1, 2, 3, 4].map(() => el('i')));
    const word = el('b', { class: 'pw-word' }, '');
    const items = PW_RULES.map(([k, t]) => el('li', { 'data-k': k }, icon('circle'), t));
    const meter = el('div', { class: 'pw-meter' }, el('div', { class: 'pw-top' }, bars, word), el('ul', { class: 'pw-rules' }, items));
    const same = el('small', { class: 'pw-same' }, '');
    function check(){
      const v = n1.value; let ok = 0;
      PW_RULES.forEach(([k, , test], i) => { const pass = test(v); if (pass) ok++; const li = items[i]; li.classList.toggle('is-ok', pass); li.firstChild.replaceWith(icon(pass ? 'circle-check' : 'circle')); });
      bars.dataset.level = v ? String(ok) : '0';
      [...bars.children].forEach((b, i) => b.classList.toggle('on', i < ok));
      word.textContent = !v ? '' : ok <= 2 ? 'Weak' : ok <= 4 ? 'Fair' : 'Strong';
      word.dataset.l = !v ? '' : ok <= 2 ? 'weak' : ok <= 4 ? 'fair' : 'strong';
      const w = n2.value;
      n2.classList.toggle('is-bad', !!w && w !== v); n2.classList.toggle('is-good', !!w && w === v && v.length > 0);
      same.textContent = !w ? '' : w === v ? 'The two passwords match.' : 'The two passwords do not match yet.'; same.dataset.s = !w ? '' : w === v ? 'ok' : 'bad';
      return ok === PW_RULES.length;
    }
    n1.addEventListener('input', check); n2.addEventListener('input', check);
    const body = el('div', { class: 'pw-form' }, f1.wrap, f2.wrap, meter, f3.wrap, same, msg);
    ELF.ui.modal({ title: 'Change password', body, actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save password', close: false, onclick: async (e, m) => {
      msg.textContent = '';
      if (!cur.value) { msg.textContent = 'Type your current password first.'; cur.focus(); return false; }
      if (!check()) { msg.textContent = 'Please meet every point in the list below the new password.'; n1.focus(); return false; }
      if (n1.value !== n2.value) { msg.textContent = 'The two new passwords do not match.'; n2.focus(); return false; }
      try { const r = await ELF.ui.busy(e.currentTarget, () => ELF.auth.changePassword(cur.value, n1.value));
        if (!r.ok) { msg.textContent = r.error || 'That did not work.'; return false; }
        m.close(); ELF.ui.toast('Your password was changed.', 'ok'); } catch (x) { msg.textContent = x.message; return false; }
      return false; } }] });
  };

  /* ───── idle sign-out (client side) ───── */
  let idleTimer = null, pingTimer = null, last = Date.now(), warned = null, acts = [];
  Sh.startIdle = function(){
    Sh.stopIdle(); last = Date.now();
    const bump = () => { last = Date.now(); if (warned) { warned.close(); warned = null; } };
    ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(ev => { const f = ELF.utils.debounce(bump, 400); window.addEventListener(ev, f, { passive: true }); acts.push([ev, f]); });
    const limit = () => ELF.state.idleMinutes() * 60000;
    idleTimer = setInterval(() => {
      const left = limit() - (Date.now() - last);
      if (left <= 0) { const m = ELF.state.idleMinutes(); ELF.auth.logout(`You were signed out after ${m} minutes without activity.`); }
      else if (left <= 60000 && !warned) warned = ELF.ui.toast('You will be signed out in a minute because nothing happened.', 'warn', { sticky: true, title: 'Still there?', action: { label: 'Stay signed in', run: bump } });
    }, 10000);
    pingTimer = setInterval(async () => { try { const r = await ELF.auth.whoami(); if (!r.ok) ELF.auth.logout('Your session ended. Please sign in again.'); } catch {} }, 5 * 60000);
  };
  Sh.stopIdle = function(){ clearInterval(idleTimer); clearInterval(pingTimer); acts.forEach(([ev, f]) => window.removeEventListener(ev, f)); acts = []; warned = null; };
})();
