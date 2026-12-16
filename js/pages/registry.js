// The menu. status: 'ready' (built), 'draft' (built, being tested: super admin only), 'planned' (not built: super admin sees it dimmed).
// roles = who may open it by default. The super admin always can, and can switch others on or off in Interface control.
(function(){
  const S = 'super_admin', A = 'admin', T = 'teacher', C = 'accountant', ALL = [S, A, T, C];
  const p = (id, title, icon, roles, status = 'planned') => ({ id, title, icon, roles, status });

  const groups = [
    { id: 'overview', title: 'Overview', icon: 'gauge-high', pages: [
      p('dashboard', 'Dashboard', 'house', ALL, 'ready'),
      p('approvals', 'Approvals', 'circle-check', [A], 'draft') ] },
    { id: 'people', title: 'People', icon: 'users', pages: [
      p('students', 'Students', 'user-graduate', ALL), p('families', 'Families', 'people-roof', [A, C]),
      p('enrolment', 'Enrolment', 'user-plus', [A]), p('student-archive', 'Archive', 'box-archive', [A]), p('promotion', 'Promotion', 'arrow-up-right-dots', [A]) ] },
    { id: 'academics', title: 'Academics', icon: 'book-open', pages: [
      p('assessments', 'Assessments', 'clipboard-list', [T]), p('marks-entry', 'Marks entry', 'pen-to-square', [T]),
      p('marks-database', 'Marks database', 'database', [A, T]), p('class-register', 'Class register', 'table-list', [A, T]),
      p('annual-register', 'Annual register', 'calendar-days', [A, T]), p('report-cards', 'Report cards', 'file-lines', [A, T]),
      p('rankings', 'Rankings', 'ranking-star', [A]), p('statistics', 'Statistics', 'chart-column', [A]),
      p('transcripts', 'Transcripts', 'scroll', [A]), p('second-sitting', 'Second sitting', 'rotate-right', [A, T]) ] },
    { id: 'attendance', title: 'Attendance', icon: 'clipboard-user', pages: [
      p('attendance-entry', 'Record attendance', 'user-check', [T]), p('attendance-reports', 'Attendance reports', 'chart-line', [A, T]) ] },
    { id: 'teaching', title: 'Teaching', icon: 'chalkboard-user', pages: [
      p('teachers', 'Teachers', 'person-chalkboard', [A]), p('teacher-assignments', 'Assignments', 'diagram-project', [A]), p('timetable', 'Timetable', 'clock', [A, T]) ] },
    { id: 'finance', title: 'Finance', icon: 'coins', pages: [
      p('finance-dashboard', 'Finance dashboard', 'chart-pie', [A, C], 'ready'), p('record-payment', 'Record payment', 'hand-holding-dollar', [C]), p('receipts', 'Receipts', 'receipt', [A, C]),
      p('fee-structure', 'Fees', 'tags', [A, C]), p('fee-waivers', 'Waivers', 'ban', [A, C]), p('payment-reversals', 'Reversals', 'rotate-left', [A, C]),
      p('balances', 'Balances', 'scale-balanced', [A, C]), p('statements', 'Statements', 'file-invoice', [A, C]), p('finance-audit', 'Finance audit', 'magnifying-glass-dollar', [A]) ] },
    { id: 'holidays', title: 'Holidays', icon: 'umbrella-beach', pages: [
      p('holidays-enrolment', 'Enrolment', 'user-plus', [A]), p('holidays-marks', 'Marks', 'pen-to-square', [A, T]), p('holidays-reports', 'Reports', 'file-lines', [A, T]) ] },
    { id: 'communication', title: 'Communication', icon: 'bullhorn', pages: [
      p('announcements', 'Announcements', 'bullhorn', ALL), p('reminders', 'Reminders', 'bell-concierge', [A, C]), p('notifications', 'Notifications', 'bell', ALL) ] },
    { id: 'data', title: 'Data', icon: 'server', pages: [
      p('bulk-import', 'Import', 'file-import', []), p('bulk-export', 'Export', 'file-export', []), p('backup', 'Backup & restore', 'cloud-arrow-up', []) ] },
    { id: 'settings', title: 'Settings', icon: 'gear', pages: [
      p('years-terms', 'Years & terms', 'calendar-check', [], 'draft'), p('classes-subjects', 'Classes & subjects', 'layer-group', [], 'draft'),
      p('users-roles', 'Users & roles', 'user-shield', [], 'draft'), p('interface-control', 'Interface control', 'sliders', []), p('system-logs', 'System logs', 'heart-pulse', []) ] },
    { id: 'help', title: 'Help', icon: 'circle-question', pages: [ p('help-center', 'Help centre', 'life-ring', ALL) ] }
  ];

  ELF.registry = {
    groups,
    all: () => groups.flatMap(g => g.pages.map(pg => ({ ...pg, group: g }))),
    find: id => { for (const g of groups) { const pg = g.pages.find(x => x.id === id); if (pg) return { ...pg, group: g }; } return null; }
  };
})();
