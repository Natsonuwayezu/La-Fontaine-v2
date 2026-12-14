// Users & roles (super administrator). One person, one account, any number of roles.
// Accounts change only through checked database functions; passwords are shown once and never stored in readable form.
(function(){
  const { el, icon, fmtDateTime, roleLabel, initials } = ELF.utils; const ui = ELF.ui;
  const ROLES = [
    { id: 'super_admin', name: 'Super administrator', text: 'Full control: accounts, settings, approvals. Confirms sign-in with fingerprint or face.' },
    { id: 'admin', name: 'Administrator', text: 'Reviews all data, approves requests, manages students and staff. Does not enter marks.' },
    { id: 'teacher', name: 'Teacher', text: 'Marks and attendance for the classes and subjects assigned each year.' },
    { id: 'accountant', name: 'Accountant', text: 'Fees, payments and receipts. Sees no marks.' }
  ];
  let host = null, users = [], roles = {}, q = '', roleFilter = '', showInactive = false;

  async function load(){
    const [u, r] = await Promise.all([ELF.api.select('_users', 'select=*&order=name.asc'), ELF.api.select('_user_roles', 'select=*')]);
    users = u || []; roles = {}; (r || []).forEach(x => (roles[x.user_id] = roles[x.user_id] || []).push(x.role));
  }
  const rolesOf = u => (roles[u.id] && roles[u.id].length ? roles[u.id] : [u.role]);
  const me = () => ELF.state.user;

  function showPassword(title, person, pw){
    const box = el('div', { class: 'codebox' }, el('div', { class: 'muted small' }, 'Temporary password (shown only now)'), el('div', { class: 'codebox__code', style: { letterSpacing: '.08em', fontSize: '1.6rem' } }, pw),
      el('button', { class: 'btn btn--ghost btn--sm', onclick: async e => { try { await navigator.clipboard.writeText(pw); ui.toast('Copied.', 'ok'); } catch { ui.toast('Select the password and copy it by hand.', 'warn'); } } }, icon('copy'), 'Copy'));
    ui.modal({ title, body: el('div', { class: 'stack' }, el('p', {}, person.username ? el('span', {}, 'Username: ', el('b', {}, person.username)) : null), box,
      ui.alert('info', 'Give it to the person privately', 'They should change it from their name menu, then Change password. It cannot be shown again; use Reset password if it is lost.')),
      actions: [{ label: 'Done' }] });
  }

  function editModal(u){
    const isNew = !u; const cur = u ? rolesOf(u) : ['teacher']; const self = u && u.id === me().id;
    const name = ui.field({ label: 'Full name', value: u ? u.name : '' });
    const user = ui.field({ label: 'Username', value: u ? u.username : '', hint: 'Letters, numbers, dot, dash or underscore. Used to sign in as teacher or accountant.' });
    const email = ui.field({ label: 'Email (optional)', value: u ? u.email : '' });
    const phone = ui.field({ label: 'Phone (optional)', value: u ? u.phone : '' });
    const dept = ui.field({ label: 'Department (optional)', value: u ? u.department : '' });
    const active = ui.field({ type: 'switch', label: 'Account is active', value: u ? u.is_active : true });
    const primary = ui.field({ label: 'Main role', type: 'select', options: [], hint: 'The role shown first. How the person signs in picks the role for that session.' });
    const checks = ROLES.map(r => {
      const cb = el('input', { type: 'checkbox', value: r.id }); cb.checked = cur.includes(r.id);
      if (self && r.id === 'super_admin') cb.disabled = true;
      cb.onchange = syncPrimary;
      return { r, cb, row: el('label', { class: 'rolepick' }, cb, el('div', {}, el('b', {}, r.name), el('div', { class: 'muted small' }, r.text))) };
    });
    function syncPrimary(){
      const on = checks.filter(c => c.cb.checked).map(c => c.r); const keep = primary.input.value || (u && u.role);
      primary.input.replaceChildren(...on.map(r => el('option', { value: r.id }, r.name)));
      primary.input.value = on.some(r => r.id === keep) ? keep : (on[0] ? on[0].id : '');
    }
    syncPrimary(); if (u) primary.input.value = on(u);
    function on(x){ return checks.some(c => c.cb.checked && c.r.id === x.role) ? x.role : primary.input.value; }
    ui.modal({ title: isNew ? 'Add a user' : 'Edit ' + u.name, wide: true,
      body: el('div', { class: 'stack' }, el('div', { class: 'grid grid--2' }, name.wrap, user.wrap), el('div', { class: 'grid grid--3' }, email.wrap, phone.wrap, dept.wrap),
        el('div', { class: 'field' }, el('label', {}, 'Roles'), el('div', { class: 'rolepicks' }, ...checks.map(c => c.row)), self ? el('span', { class: 'field__hint' }, 'You cannot remove your own super administrator role.') : null),
        primary.wrap, self ? null : active.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: isNew ? 'Create account' : 'Save', onclick: async e => {
        const picked = checks.filter(c => c.cb.checked).map(c => c.r.id);
        const res = await ui.act(e.currentTarget, () => ELF.api.rpc('_save_user', { p_id: u ? u.id : null, p_name: name.value(), p_username: user.value(), p_email: email.value(), p_phone: phone.value(), p_department: dept.value(),
          p_roles: picked, p_primary: primary.value(), p_active: self ? true : active.value() }), isNew ? null : 'Saved.');
        if (!res) return false;
        await refresh();
        if (isNew && res.temp_password) setTimeout(() => showPassword('Account created', { username: user.value().trim().toLowerCase() }, res.temp_password), 50);
      } }] });
  }

  async function reset(btn, u){
    if (!(await ui.confirm({ title: 'Reset the password?', message: `${u.name} will be signed out everywhere and given a new temporary password.`, confirmLabel: 'Reset password' }))) return;
    const r = await ui.act(btn, () => ELF.api.rpc('_reset_password', { p_user: u.id }));
    if (r) showPassword('New password for ' + u.name, u, r.temp_password);
  }

  async function setActive(btn, u, makeActive){
    if (!makeActive && !(await ui.confirm({ title: 'Deactivate ' + u.name + '?', message: 'They are signed out now and cannot sign in until you reactivate the account. Their records stay.', confirmLabel: 'Deactivate', danger: true }))) return;
    const r = await ui.act(btn, () => ELF.api.rpc('_save_user', { p_id: u.id, p_name: u.name, p_username: u.username, p_email: u.email || '', p_phone: u.phone || '', p_department: u.department || '',
      p_roles: rolesOf(u), p_primary: u.role, p_active: makeActive }), makeActive ? 'Account reactivated.' : 'Account deactivated.');
    if (r) refresh();
  }

  async function refresh(){ try { await load(); } catch (e) { ui.toast(ui.errText(e), 'bad'); } draw(); }

  function draw(){
    const list = users.filter(u => (showInactive || u.is_active) && (!roleFilter || rolesOf(u).includes(roleFilter))
      && (!q || (u.name + ' ' + u.username + ' ' + (u.email || '')).toLowerCase().includes(q.toLowerCase())));
    const search = el('input', { class: 'input', placeholder: 'Search name, username or email', value: q, oninput: e => { q = e.target.value; clearTimeout(search._t); search._t = setTimeout(() => { draw(); const s = $('#ur-search'); if (s) { s.focus(); s.setSelectionRange(q.length, q.length); } }, 250); }, id: 'ur-search' });
    const filter = el('select', { class: 'select', onchange: e => { roleFilter = e.target.value; draw(); } }, el('option', { value: '' }, 'All roles'), ...ROLES.map(r => el('option', { value: r.id }, r.name))); filter.value = roleFilter;
    const sw = el('label', { class: 'row small muted' }, el('input', { type: 'checkbox', onchange: e => { showInactive = e.target.checked; draw(); } }), 'Show inactive'); sw.firstChild.checked = showInactive;
    const rows = list.map(u => el('tr', { class: u.is_active ? '' : 'row-muted' },
      el('td', {}, el('div', { class: 'row' }, el('span', { class: 'avatar avatar--sm' }, initials(u.name)), el('div', {}, el('b', {}, u.name), el('div', { class: 'muted small' }, u.username)))),
      el('td', {}, el('div', { class: 'pill-list' }, ...rolesOf(u).map(r => ui.badge(roleLabel(r), r === u.role ? 'ok' : ''))) ),
      el('td', { class: 'small' }, [u.email, u.phone].filter(Boolean).join(' · ') || '—'),
      el('td', { class: 'small nowrap' }, u.last_login ? fmtDateTime(u.last_login) : 'Never'),
      el('td', {}, u.is_active ? ui.badge('Active', 'ok') : ui.badge('Inactive', 'warn')),
      el('td', { class: 'actions-cell' }, el('div', { class: 'row' },
        el('button', { class: 'btn btn--ghost btn--sm', onclick: () => editModal(u) }, icon('pen'), 'Edit'),
        el('button', { class: 'btn btn--ghost btn--sm', onclick: e => reset(e.currentTarget, u) }, icon('key'), 'Reset password'),
        rolesOf(u).includes('super_admin') ? el('button', { class: 'btn btn--ghost btn--sm', onclick: () => ELF.devices.open(u.id, u.name, u.id === me().id) }, icon('fingerprint'), 'Devices') : null,
        u.id !== me().id ? el('button', { class: 'btn btn--ghost btn--sm', onclick: e => setActive(e.currentTarget, u, !u.is_active) }, u.is_active ? 'Deactivate' : 'Reactivate') : null))));
    const table = list.length ? el('div', { class: 'card' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ...['Person', 'Roles', 'Contact', 'Last sign-in', 'Status', ''].map(h => el('th', {}, h)))), el('tbody', {}, ...rows))))
      : ui.empty({ icon: 'users', title: 'No one matches', text: 'Change the search or the filters.' });
    host.replaceChildren(ELF.shell.pageHead({ title: 'Users & roles', sub: 'One account per person. A person can hold several roles; the button they sign in with decides which role they use that time.',
        actions: el('button', { class: 'btn', onclick: () => editModal(null) }, icon('plus'), 'Add user') }),
      el('div', { class: 'stack' }, el('div', { class: 'toolbar' }, search, filter, sw, el('span', { class: 'muted small' }, `${list.length} of ${users.length}`)), table));
  }
  const $ = s => document.querySelector(s);

  ELF.pages['users-roles'] = { async render(root){ host = root; host.replaceChildren(el('p', { class: 'muted' }, 'Loading accounts…')); await refresh(); } };
})();
