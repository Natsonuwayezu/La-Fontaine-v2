// Teachers: who they are, how to reach them and what each one teaches this year. Accounts are made in Users & roles.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, data = null, yearId = null, q = '', open = null, list = null;
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const roleName = r => ({ super_admin: 'Super administrator', admin: 'Administrator', teacher: 'Teacher', accountant: 'Accountant' }[r] || r);

  async function load(){ data = await rpc('_teaching_overview', { p_year: yearId }); yearId = data.year.id; }

  function card(t){
    const bySubject = {};
    (t.teaching || []).forEach(x => { (bySubject[x.class_name] = bySubject[x.class_name] || []).push(x.subject_name); });
    const classes = Object.keys(bySubject);
    const isOpen = open === t.id;
    return el('article', { class: 'card tch' + (t.is_active ? '' : ' is-off') },
      el('button', { type: 'button', class: 'tch__top', 'aria-expanded': String(isOpen), onclick: () => { open = isOpen ? null : t.id; drawList(); } },
        el('span', { class: 'avatar' }, initials(t.name)),
        el('span', { class: 'tch__who' }, el('b', {}, t.name), el('span', { class: 'faint small' }, '@' + t.username)),
        el('span', { class: 'tch__badges' }, !t.is_active ? ui.badge('Inactive', 'warn') : null, t.class_teacher_of.length ? ui.badge('Class teacher · ' + t.class_teacher_of.join(', '), 'info') : null,
          ui.badge(classes.length ? `${classes.length} class${classes.length > 1 ? 'es' : ''} · ${t.teaching.length} subject${t.teaching.length > 1 ? 's' : ''}` : 'Nothing assigned', classes.length ? 'ok' : null)),
        icon(isOpen ? 'chevron-up' : 'chevron-down')),
      isOpen ? el('div', { class: 'tch__more' },
        el('div', { class: 'kvgrid' },
          el('div', { class: 'kv' }, el('div', { class: 'kv__k' }, 'Phone'), el('div', { class: 'kv__v' }, t.phone ? el('a', { href: 'tel:' + t.phone.replace(/[^\d+]/g, '') }, t.phone) : '—')),
          el('div', { class: 'kv' }, el('div', { class: 'kv__k' }, 'Email'), el('div', { class: 'kv__v' }, t.email ? el('a', { href: 'mailto:' + t.email }, t.email) : '—')),
          el('div', { class: 'kv' }, el('div', { class: 'kv__k' }, 'Roles'), el('div', { class: 'kv__v' }, (t.roles.length ? t.roles : [t.role]).map(roleName).join(', '))),
          el('div', { class: 'kv' }, el('div', { class: 'kv__k' }, 'Last sign-in'), el('div', { class: 'kv__v' }, t.last_login ? ELF.utils.fmtDateTime(t.last_login) : 'Never'))),
        classes.length ? el('div', { class: 'tch__classes' }, classes.map(c => el('div', { class: 'tch__class' }, el('b', {}, c), el('span', { class: 'faint' }, ' · ' + bySubject[c].join(', '))))) : el('div', { class: 'faint small' }, 'Not teaching any subject in ' + data.year.name + '.'),
        el('div', { class: 'row' }, el('a', { class: 'btn btn--soft btn--sm', href: '#/teacher-assignments' }, icon('diagram-project'), 'Change assignments'))) : null);
  }

  function drawList(){
    const n = q.toLowerCase();
    const rows = (data.teachers || []).filter(t => !n || (t.name + ' ' + t.username + ' ' + (t.phone || '')).toLowerCase().includes(n));
    list.replaceChildren(...(rows.length ? rows.map(card) : [ui.empty({ icon: 'person-chalkboard', title: n ? 'No teacher matches' : 'No teachers yet', text: n ? 'Try another spelling.' : 'Add teacher accounts in Users & roles.' })]));
  }

  function draw(){
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { yearId = Number(e.target.value); open = null; try { await load(); draw(); } catch (x) { ui.toast(ui.errText(x), 'bad'); } } },
      (data.years || []).map(y => el('option', { value: y.id, selected: y.id === yearId }, y.name + (y.active ? ' · now' : ''))));
    const search = el('input', { class: 'input', type: 'search', placeholder: 'Search name, username or phone', value: q, 'aria-label': 'Search', oninput: e => { q = e.target.value; drawList(); } });
    const active = (data.teachers || []).filter(t => t.is_active).length, teaching = (data.teachers || []).filter(t => t.teaching.length).length;
    list = el('div', { class: 'stack' });
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Teachers', sub: `${active} active · ${teaching} teaching in ${data.year.name}`, actions: years }),
      el('div', { class: 'stu-search tch__search' }, icon('magnifying-glass'), search), list);
    drawList();
  }

  ELF.pages.teachers = { async render(root){
    host = root; host.replaceChildren(ui.skeleton(5));
    try { yearId = null; open = null; await load(); draw(); }
    catch (e) { host.replaceChildren(ui.alert('bad', 'Teachers could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages.teachers.render(root) }, 'Try again')); }
  } };
})();
