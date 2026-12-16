// Dashboard router: every role gets its own view, each built from the same chart kit and cards.
(function(){
  const VIEW = { super_admin: ['js/pages/dash-school.js', r => ELF.pages._dashSchool(r, true)], admin: ['js/pages/dash-school.js', r => ELF.pages._dashSchool(r, false)],
    teacher: ['js/pages/dash-teacher.js', r => ELF.pages._dashTeacher(r)], accountant: ['js/pages/dash-accountant.js', r => ELF.pages._dashAccountant(r)] };

  ELF.pages.dashboard = { async render(root){
    const role = ELF.state.user.role, v = VIEW[role];
    if (!v) { root.append(ELF.ui.alert('warn', 'No dashboard for this role', 'Ask the administrator to check your account.')); return; }
    root.replaceChildren(ELF.dash.skeleton());
    try { await ELF.dash.use(v[0]); v[1](root); }
    catch (e) { root.replaceChildren(ELF.dash.failed(e, () => ELF.pages.dashboard.render(root))); }
    if (ELF.version) root.appendChild(ELF.utils.el('p', { class: 'muted small', style: 'text-align:center;margin:22px 0 4px' }, 'La Fontaine v' + ELF.version.number));
  } };
})();
