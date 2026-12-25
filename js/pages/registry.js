// The menu, one design per role.
// PAGES lists every page once (title, icon, status). LAYOUT says which pages each role sees and how they are grouped,
// so the sidebar of an administrator, a teacher and an accountant can differ in grouping, names and order.
// A page's `roles` (who may open it) is worked out from the layouts, so the menu and the permission never disagree.
// status: 'ready' (built), 'draft' (built, being tested: super admin only), 'planned' (not built: super admin sees it dimmed).
// The super administrator can switch pages on or off per role later in Interface control (flags).
(function(){
  const S = 'super_admin', A = 'admin', T = 'teacher', C = 'accountant';

  const PAGES = {
    // overview
    'dashboard': ['Dashboard', 'house', 'ready'], 'approvals': ['Approvals', 'circle-check', 'ready'], 'finance-dashboard': ['Finance dashboard', 'chart-pie', 'ready'],
    // learners
    'students': ['Students', 'user-graduate', 'ready'], 'families': ['Families', 'people-roof', 'ready'], 'enrolment': ['Enrolment', 'user-plus'],
    'student-archive': ['Archive', 'box-archive'], 'promotion': ['Promotion', 'arrow-up-right-dots', 'ready'],
    // marks and reports
    'assessments': ['Assessments', 'clipboard-list', 'ready'], 'marks-entry': ['Marks entry', 'pen-to-square', 'ready'], 'marks-database': ['Marks database', 'database', 'ready'],
    'class-register': ['Class register', 'table-list', 'ready'], 'report-cards': ['Report cards', 'file-lines', 'ready'],
    'rankings': ['Rankings', 'ranking-star', 'ready'], 'statistics': ['Statistics', 'chart-column', 'ready'], 'transcripts': ['Transcripts', 'scroll', 'ready'], 'second-sitting': ['Second sitting marks', 'pen-to-square', 'ready'], 'second-sitting-enrolments': ['Second sitting enrolments', 'user-check', 'ready'], 'second-sitting-database': ['Second sitting database', 'table-cells', 'ready'], 'second-sitting-register': ['Second sitting register', 'list-check', 'ready'], 'report-confirmation': ['Confirm reports', 'clipboard-check', 'ready'],
    // attendance
    'attendance-entry': ['Record attendance', 'user-check', 'ready'], 'attendance-reports': ['Attendance reports', 'chart-line', 'ready'],
    // teaching
    'teachers': ['Teachers', 'person-chalkboard', 'ready'], 'teacher-assignments': ['Assignments', 'diagram-project', 'ready'], 'timetable': ['Timetable', 'clock', 'ready'], 'timetable-builder': ['Timetable builder', 'table-cells', 'ready'],
    // finance
    'record-payment': ['Record payment', 'hand-holding-dollar', 'ready'], 'receipts': ['Receipts', 'receipt', 'ready'], 'fee-structure': ['Fees', 'tags', 'ready'], 'fee-waivers': ['Waivers', 'ban', 'ready'],
    'payment-reversals': ['Reversals', 'rotate-left', 'ready'], 'balances': ['Balances', 'scale-balanced', 'ready'], 'statements': ['Statements', 'file-invoice', 'ready'], 'finance-audit': ['Finance audit', 'magnifying-glass-dollar', 'ready'],
    // holidays
    'holidays-enrolment': ['Holiday enrolment', 'user-plus', 'ready'], 'holidays-approvals': ['Holiday approvals', 'circle-check', 'ready'], 'holidays-marks': ['Holiday marks entry', 'pen-to-square', 'ready'],
    'holidays-database': ['Holiday marks database', 'table-list', 'ready'], 'holidays-register': ['Holiday class register', 'clipboard-list', 'ready'], 'holidays-reports': ['Holiday report cards', 'file-lines', 'ready'],
    // communication
    'announcements': ['Announcements', 'bullhorn', 'ready'], 'reminders': ['Reminders', 'bell-concierge', 'ready'], 'notifications': ['Notifications', 'bell', 'ready'],
    // records and system
    'audit-log': ['Audit log', 'clock-rotate-left', 'ready'], 'bulk-import': ['Import', 'file-import', 'ready'], 'bulk-export': ['Export', 'file-export', 'ready'], 'backup': ['Backup & restore', 'cloud-arrow-up', 'ready'],
    'years-terms': ['Years & terms', 'calendar-check', 'ready'], 'classes-subjects': ['Classes & subjects', 'layer-group', 'ready'], 'school-settings': ['School settings', 'building-columns', 'ready'], 'users-roles': ['Users & roles', 'user-shield', 'ready'],
    'interface-control': ['Interface control', 'sliders', 'ready'], 'system-logs': ['System logs', 'heart-pulse', 'ready'], 'help-center': ['Help centre', 'life-ring', 'ready'], 'ui-kit': ['UI kit', 'swatchbook', 'ready']
  };

  // g(id, title, icon, [page ids]). The group id is shared between roles so the sidebar remembers which groups were open.
  const g = (id, title, icon, pages) => ({ id, title, icon, pages });

  const LAYOUT = {
    // Everything, including settings and data tools.
    [S]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard', 'approvals']),
      g('people', 'People', 'users', ['students', 'families', 'promotion']),
      g('academics', 'Academics', 'book-open', ['assessments', 'marks-entry', 'marks-database', 'class-register', 'report-cards', 'report-confirmation', 'rankings', 'statistics', 'transcripts']),
      g('attendance', 'Attendance', 'clipboard-user', ['attendance-entry', 'attendance-reports']),
      g('teaching', 'Teaching', 'chalkboard-user', ['teachers', 'teacher-assignments', 'timetable', 'timetable-builder']),
      g('finance', 'Finance', 'coins', ['finance-dashboard', 'record-payment', 'receipts', 'fee-structure', 'fee-waivers', 'payment-reversals', 'balances', 'statements', 'finance-audit']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('data', 'Data', 'server', ['bulk-import', 'bulk-export', 'backup']),
      g('settings', 'Settings', 'gear', ['years-terms', 'classes-subjects', 'users-roles', 'school-settings', 'interface-control', 'system-logs', 'ui-kit']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ],
    // The supervisor: reviews and oversees, never enters marks or takes registers.
    [A]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard']),
      g('people', 'Learners', 'users', ['students', 'families', 'promotion']),
      g('academics', 'Academics', 'book-open', ['marks-database', 'class-register', 'report-cards', 'report-confirmation', 'rankings', 'statistics', 'transcripts']),
      g('attendance', 'Attendance', 'clipboard-user', ['attendance-reports']),
      g('teaching', 'Teaching', 'chalkboard-user', ['teachers', 'teacher-assignments', 'timetable', 'timetable-builder']),
      g('finance', 'Finance', 'coins', ['finance-dashboard', 'record-payment', 'receipts', 'fee-structure', 'fee-waivers', 'payment-reversals', 'balances', 'statements', 'finance-audit']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('records', 'Records', 'folder-open', ['audit-log', 'bulk-export']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ],
    // Her own classes and subjects only.
    [T]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard']),
      g('people', 'My classes', 'chalkboard', ['students', 'timetable']),
      g('academics', 'Marks & reports', 'pen-to-square', ['assessments', 'marks-entry', 'marks-database', 'class-register']),
      g('attendance', 'Attendance', 'clipboard-user', ['attendance-entry', 'attendance-reports']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ],
    // The finance office: money, fees and the guardians to contact.
    [C]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard', 'finance-dashboard']),
      g('finance', 'Payments', 'hand-holding-dollar', ['record-payment', 'receipts', 'payment-reversals']),
      g('fees', 'Fees & balances', 'scale-balanced', ['fee-structure', 'fee-waivers', 'balances', 'statements', 'bulk-export']),
      g('people', 'Learners', 'users', ['students', 'families']),
      g('communication', 'Communication', 'bullhorn', ['reminders', 'announcements', 'notifications']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ]
  };

  // While the school is on holiday the sidebar changes: the term's academics are replaced by the holiday programme.
  const hg = pages => g('holiday-academics', 'Holiday academics', 'umbrella-beach', pages);
  const HOLIDAY = {
    [S]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard', 'approvals']),
      g('people', 'People', 'users', ['students', 'families', 'promotion']),
      hg(['holidays-marks', 'holidays-database', 'holidays-register', 'holidays-reports']),
      g('holiday-setup', 'Holiday programme', 'sun', ['holidays-enrolment', 'holidays-approvals']),
      g('teaching', 'Teaching', 'chalkboard-user', ['teachers', 'teacher-assignments']),
      g('finance', 'Finance', 'coins', ['finance-dashboard', 'record-payment', 'receipts', 'fee-structure', 'fee-waivers', 'payment-reversals', 'balances', 'statements', 'finance-audit']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('data', 'Data', 'server', ['bulk-import', 'bulk-export', 'backup']),
      g('settings', 'Settings', 'gear', ['years-terms', 'classes-subjects', 'users-roles', 'school-settings', 'interface-control', 'system-logs', 'ui-kit']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ],
    [A]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard']),
      g('people', 'Learners', 'users', ['students', 'families', 'promotion']),
      hg(['holidays-database', 'holidays-register', 'holidays-reports']),
      g('holiday-setup', 'Holiday programme', 'sun', ['holidays-enrolment', 'holidays-approvals']),
      g('teaching', 'Teaching', 'chalkboard-user', ['teachers', 'teacher-assignments']),
      g('finance', 'Finance', 'coins', ['finance-dashboard', 'record-payment', 'receipts', 'fee-structure', 'fee-waivers', 'payment-reversals', 'balances', 'statements', 'finance-audit']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('records', 'Records', 'folder-open', ['audit-log', 'bulk-export']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ],
    [T]: [
      g('overview', 'Overview', 'gauge-high', ['dashboard']),
      hg(['holidays-marks', 'holidays-database', 'holidays-register']),
      g('communication', 'Communication', 'bullhorn', ['announcements', 'reminders', 'notifications']),
      g('help', 'Help', 'circle-question', ['help-center'])
    ]
  };
  HOLIDAY[C] = LAYOUT[C];
  // Second sitting: the group appears (for these roles) only while learners are registered for it
  const SITTING = {
    [S]: g('second-sitting', 'Second sitting', 'rotate-right', ['second-sitting-enrolments', 'second-sitting', 'second-sitting-database', 'second-sitting-register']),
    [A]: g('second-sitting', 'Second sitting', 'rotate-right', ['second-sitting-enrolments', 'second-sitting-database', 'second-sitting-register']),
    [T]: g('second-sitting', 'Second sitting', 'rotate-right', ['second-sitting', 'second-sitting-database', 'second-sitting-register'])
  };

  // who may open each page = every role whose layout contains it
  const roleOf = {};
  for (const role of [A, T, C]) for (const grp of LAYOUT[role].concat(HOLIDAY[role], SITTING[role] ? [SITTING[role]] : [])) for (const id of grp.pages) { roleOf[id] = roleOf[id] || []; if (!roleOf[id].includes(role)) roleOf[id].push(role); }
  // Pages a teacher sees only when she is the class teacher of a class this year (her own class only).
  const CLASS_TEACHER_ONLY = ['class-register', 'attendance-entry', 'attendance-reports'];
  const page = id => { const d = PAGES[id]; if (!d) throw new Error('registry: unknown page ' + id); return { id, title: d[0], icon: d[1], status: d[2] || 'planned', roles: roleOf[id] || [], classTeacherOnly: CLASS_TEACHER_ONLY.includes(id) }; };

  // Layout for a role as groups of page objects.
  const menuFor = (role, holiday, withSitting) => {
    const base = ((holiday ? HOLIDAY : LAYOUT)[role] || (holiday ? HOLIDAY : LAYOUT)[S]).slice();
    const on = withSitting === undefined ? !!(ELF.state && ELF.state.ss && ELF.state.ss.active) : withSitting;
    const sit = SITTING[role];
    if (on && sit) { const i = base.findIndex(x => x.id === 'academics' || x.id === 'holiday-academics'); base.splice(i >= 0 ? i + 1 : base.length - 1, 0, sit); }
    return base.map(grp => ({ ...grp, pages: grp.pages.map(id => ({ ...page(id), group: grp })) }));
  };
  const groups = menuFor(S, false, false);

  ELF.registry = {
    groups,
    menuFor,
    all: () => { const seen = new Set(); return groups.concat(menuFor(S, true, false), menuFor(S, false, true).filter(x => x.id === 'second-sitting')).flatMap(grp => grp.pages).filter(p => !seen.has(p.id) && seen.add(p.id)); },
    // finds a page inside the menu this person is looking at, so the breadcrumb matches the sidebar
    find: id => {
      const now = (ELF.shell && ELF.shell.menuRole && ELF.shell.menuRole()) || (ELF.state && ELF.state.user && ELF.state.user.role) || S;
      for (const list of [menuFor(now, ELF.state && ELF.state.inHoliday && ELF.state.inHoliday()), menuFor(now, true, true), menuFor(now, false, true), groups]) for (const grp of list) { const pg = grp.pages.find(x => x.id === id); if (pg) return pg; }
      return PAGES[id] ? { ...page(id), group: null } : null;
    }
  };
})();
