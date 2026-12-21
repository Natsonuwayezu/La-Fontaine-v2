// Bottom navigation bar for phones: the person's four most-used pages plus a Menu button.
// It learns from the pages this person opens on this phone, and only re-picks at sign-in so the buttons never jump while working.
(function(){
  const { el, icon, $ } = ELF.utils;
  const B = (ELF.bnav = {});
  const DEFAULTS = {
    super_admin: ['dashboard', 'approvals', 'students', 'report-cards'],
    admin: ['dashboard', 'class-register', 'balances', 'attendance-reports'],
    teacher: ['marks-entry', 'attendance-entry', 'class-register', 'assessments'],
    accountant: ['record-payment', 'balances', 'receipts', 'statements']
  };
  const SHORT = { 'dashboard': 'Home', 'marks-entry': 'Marks', 'attendance-entry': 'Attendance', 'class-register': 'Register', 'assessments': 'Tests', 'record-payment': 'Payment', 'balances': 'Balances',
    'receipts': 'Receipts', 'statements': 'Statements', 'approvals': 'Approvals', 'students': 'Learners', 'report-cards': 'Reports', 'attendance-reports': 'Absences', 'marks-database': 'Marks DB',
    'finance-dashboard': 'Finance', 'timetable': 'Timetable', 'rankings': 'Rankings', 'statistics': 'Stats', 'notifications': 'Alerts', 'help-center': 'Help', 'fee-structure': 'Fees', 'fee-waivers': 'Waivers' };
  const label = pg => SHORT[pg.id] || String(pg.title || pg.id).split(/[ &,/]/)[0];

  let state = null, slots = [], keyName = '', hideTimer = null, lastTop = 0;
  const load = () => { try { const v = JSON.parse(localStorage.getItem(keyName) || 'null'); return v && typeof v === 'object' ? v : { counts: {}, pinned: [] }; } catch { return { counts: {}, pinned: [] }; } };
  const save = () => { try { localStorage.setItem(keyName, JSON.stringify(state)); } catch {} };

  // pages this person may open, in menu order
  function visible(){
    const sup = ELF.perm.isSuper(), role = ELF.shell.menuRole(), out = [];
    for (const g of ELF.registry.menuFor(role)) for (const pg of g.pages) if (pg.status === 'ready' ? ELF.perm.canSee(pg) : sup && false) out.push(Object.assign({ group: g }, pg));
    return out;
  }

  function pick(){
    const vis = visible(), byId = Object.fromEntries(vis.map(p => [p.id, p])), role = ELF.shell.menuRole(), chosen = [];
    const add = id => { if (byId[id] && !chosen.includes(id) && chosen.length < 4) chosen.push(id); };
    (state.pinned || []).forEach(add);
    Object.entries(state.counts || {}).filter(([id, n]) => n >= 3 && id !== 'help-center' && id !== 'notifications').sort((a, b) => b[1] - a[1]).forEach(([id]) => add(id));
    (DEFAULTS[role] || DEFAULTS.teacher).forEach(add);
    vis.forEach(p => add(p.id));
    return chosen.map(id => byId[id]);
  }

  function draw(){
    const old = $('#bnav'); if (old) old.remove();
    if (!ELF.state.user) return;
    const bar = el('nav', { class: 'bnav', id: 'bnav', 'aria-label': 'Quick navigation' });
    for (const pg of slots) bar.appendChild(el('a', { class: 'bnav-item', href: '#/' + pg.id, 'data-bn': pg.id, 'aria-label': pg.title },
      el('span', { class: 'bnav-ic' }, icon(pg.icon || pg.group.icon)), el('span', { class: 'bnav-lb' }, label(pg))));
    bar.appendChild(el('button', { class: 'bnav-item bnav-menu', type: 'button', 'aria-label': 'Open the menu', onclick: () => ELF.shell.openSide() },
      el('span', { class: 'bnav-ic' }, icon('bars')), el('span', { class: 'bnav-lb' }, 'Menu')));
    document.body.appendChild(bar);
    document.body.classList.add('has-bnav');
    mark(((location.hash || '').replace(/^#\//, '').split(/[/?]/)[0]) || '');
  }

  function mark(id){
    document.querySelectorAll('#bnav .bnav-item').forEach(a => a.classList.toggle('on', a.getAttribute('data-bn') === id));
  }

  // called on every page opened
  B.track = function(id){
    if (!state || !id) return;
    state.counts[id] = (state.counts[id] || 0) + 1;
    const total = Object.values(state.counts).reduce((a, b) => a + b, 0);
    if (total > 240) for (const k in state.counts) state.counts[k] = Math.floor(state.counts[k] / 2);   // old habits fade
    save(); mark(id);
  };
  B.isPinned = id => !!(state && state.pinned.includes(id));
  B.togglePin = function(id){
    if (!state) return false;
    const i = state.pinned.indexOf(id);
    if (i >= 0) state.pinned.splice(i, 1);
    else { if (state.pinned.length >= 4) { ELF.ui.toast('Four pages are already pinned. Unpin one first.', 'warn'); return false; } state.pinned.push(id); }
    save(); slots = pick(); draw(); return true;
  };

  // hide while scrolling down and while the keyboard is open
  function hide(on){ const b = $('#bnav'); if (b) b.classList.toggle('bnav--hide', on); }
  function bind(){
    if (B._bound) return; B._bound = true;
    document.addEventListener('scroll', e => {
      const t = e.target; if (!t || t.id !== 'page-root') return;
      const y = t.scrollTop, d = y - lastTop; lastTop = y;
      if (Math.abs(d) < 8) return;
      hide(d > 0 && y > 80);
    }, true);
    const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && !/^(checkbox|radio|button|submit)$/.test(e.target.type || '');
    document.addEventListener('focusin', e => { if (typing(e)) { clearTimeout(hideTimer); hide(true); } });
    document.addEventListener('focusout', e => { if (typing(e)) { clearTimeout(hideTimer); hideTimer = setTimeout(() => hide(false), 200); } });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { hide(window.visualViewport.height < window.innerHeight * 0.78); });
  }

  B.mount = function(){
    const u = ELF.state.user; if (!u) return;
    keyName = 'elf.bnav.' + u.id + '.' + ELF.shell.menuRole();
    state = load(); if (!Array.isArray(state.pinned)) state.pinned = []; if (!state.counts) state.counts = {};
    slots = pick(); draw(); bind();
  };
  B.refresh = B.mount;   // when the person switches "View menu as"
  B.setActive = mark;
  B.unmount = function(){ const b = $('#bnav'); if (b) b.remove(); document.body.classList.remove('has-bnav'); state = null; };
})();
