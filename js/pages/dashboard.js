// Stage 0 dashboard: real figures from the data loaded at sign-in. Fuller blocks arrive with their pages.
(function(){
  const { el, icon, greeting, firstName, todayLong, roleLabel, fmtNum, fmtDate } = ELF.utils;
  const kpi = (label, value, note, ic) => el('div', { class: 'card kpi' }, el('span', { class: 'kpi__icon' }, icon(ic)), el('span', { class: 'kpi__label' }, label), el('span', { class: 'kpi__value' }, value), el('span', { class: 'kpi__note' }, note || ''));

  ELF.pages.dashboard = { render(root){
    const S = ELF.state, u = S.user, d = S.data, y = S.activeYear(), t = S.activeTerm();
    const cy = (d.class_years || []).filter(x => y && x.year_id === y.id);
    const mine = cy.filter(x => x.teacher_id === u.id);
    const staff = (d.users || []).filter(x => x.is_active);
    const hero = el('div', { class: 'card hero' }, el('div', {},
      el('h1', {}, greeting() + ', ', el('em', {}, firstName(u.name)), '.'),
      el('p', {}, `${todayLong()} · ${roleLabel(u.role)}`)));

    const tiles = u.role === 'teacher'
      ? [kpi('Active term', t ? t.name : '—', y ? y.name : 'No active year', 'calendar-check'), kpi('My classes', fmtNum(mine.length), mine.map(c => c.display_name).join(', ') || 'None assigned yet', 'chalkboard-user'),
         kpi('Subjects', fmtNum((d.subjects || []).filter(s => s.is_active).length), 'In the school', 'book'), kpi('Classes in school', fmtNum(cy.length), y ? y.name : '', 'school')]
      : [kpi('Active term', t ? t.name : '—', y ? y.name + (t && t.end_date ? ' · ends ' + fmtDate(t.end_date) : '') : 'No active year', 'calendar-check'),
         kpi('Classes', fmtNum(cy.length), y ? 'In ' + y.name : '', 'school'), kpi('Subjects', fmtNum((d.subjects || []).filter(s => s.is_active).length), 'Active subjects', 'book'),
         kpi('Staff', fmtNum(staff.length), 'Active accounts', 'users')];

    const all = ELF.registry.all();
    const count = s => all.filter(p => p.status === s).length;
    const session = el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, 'Your session')),
      el('div', { class: 'card__body' }, el('dl', { class: 'kv' },
        el('dt', {}, 'Name'), el('dd', {}, u.name), el('dt', {}, 'Role'), el('dd', {}, roleLabel(u.role)), el('dt', {}, 'Username'), el('dd', {}, u.username || '—'),
        el('dt', {}, 'Term'), el('dd', {}, S.termLabel()), el('dt', {}, 'Auto sign-out'), el('dd', {}, S.idleMinutes() + ' minutes without activity'),
        el('dt', {}, 'Version'), el('dd', {}, 'v' + ELF.version.number))));
    const status = el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, 'Build status')),
      el('div', { class: 'card__body' }, el('ul', { class: 'list' },
        ...[['ready', 'Ready to use'], ['draft', 'Being tested'], ['planned', 'Planned']].map(([k, label]) => el('li', {}, el('span', { class: 'state-dot ' + k }), label, el('span', { class: 'spacer' }), el('b', {}, count(k)))),
        el('li', {}, icon('circle-info'), el('span', { class: 'muted small' }, 'Planned pages appear dimmed in the menu for the super administrator only.')))));

    const note = !y ? ELF.ui.alert('warn', 'No active year', 'Set one active year in Years & terms before marks and registers can work.') : null;
    root.append(...[hero, note, el('div', { class: 'grid grid--4' }, tiles), el('div', { class: 'grid grid--2' }, session, status)].filter(Boolean));
    root.style.display = 'grid'; root.style.gap = 'var(--gap)';
    if (u.role === 'super_admin' || u.role === 'admin') ELF.edits.pendingCount().then(n => { if (n > 0 && root.isConnected) root.insertBefore(ELF.ui.alert('warn', n + (n === 1 ? ' change is' : ' changes are') + ' waiting for approval', el('a', { href: '#/approvals' }, 'Open Approvals')), hero.nextSibling); });
  } };
})();
