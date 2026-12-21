// Assignments: which teacher teaches which subject in which class, and who is the class teacher.
// Administrators change it; every change is saved at once and written to the audit log.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, data = null, yearId = null, only = '', gapsOnly = false, body = null;

  const canEdit = () => !!(data && !data.year.locked);
  async function load(){ data = await rpc('_teaching_overview', { p_year: yearId }); yearId = data.year.id; }
  async function refresh(){ const sc = document.getElementById('page-root'); const y = sc ? sc.scrollTop : 0; await load(); draw(); if (sc) sc.scrollTop = y; }
  const staff = () => (data.teachers || []).filter(t => t.is_active);

  async function change(btn, fn, args, okMsg){
    const r = await ui.act(btn, () => rpc(fn, args), okMsg);
    if (r) { try { await refresh(); } catch (e) { ui.toast(ui.errText(e), 'bad'); } }
    return r;
  }

  function subjectRow(c, s){
    const have = new Set(s.teachers.map(t => t.teacher_id));
    const add = el('select', { class: 'select select--sm', 'aria-label': 'Add a teacher for ' + s.name, disabled: !canEdit(),
      onchange: e => { const v = Number(e.target.value); e.target.value = ''; if (v) change(e.target, '_teaching_assign', { p_year: yearId, p_class: c.id, p_subject: s.id, p_teacher: v }, 'Teacher added.'); } },
      el('option', { value: '' }, s.teachers.length ? '+ Another teacher' : '+ Choose teacher'), staff().filter(t => !have.has(t.id)).map(t => el('option', { value: t.id }, t.name)));
    return el('div', { class: 'ta-row' + (s.teachers.length ? '' : ' is-gap') },
      el('div', { class: 'ta-subject' }, s.name),
      el('div', { class: 'ta-chips' }, s.teachers.length ? s.teachers.map(t => el('span', { class: 'ta-chip' + (t.active ? '' : ' is-off') }, t.name,
        canEdit() ? el('button', { type: 'button', 'aria-label': 'Remove ' + t.name, onclick: e => change(e.currentTarget, '_teaching_unassign', { p_id: t.assignment_id }, t.name + ' removed from ' + s.name + '.') }, icon('xmark')) : null))
        : el('span', { class: 'faint small' }, 'No teacher yet')),
      canEdit() ? add : null);
  }

  function classCard(c){
    const ct = el('select', { class: 'select select--sm', 'aria-label': 'Class teacher of ' + c.name, disabled: !canEdit(),
      onchange: e => change(e.target, '_teaching_set_class_teacher', { p_year: yearId, p_class: c.id, p_teacher: e.target.value ? Number(e.target.value) : null }, 'Class teacher saved.') },
      el('option', { value: '' }, '(not set)'), staff().map(t => el('option', { value: t.id, selected: t.id === c.class_teacher_id }, t.name)));
    // a class teacher who has since left still shows
    if (c.class_teacher_id && !staff().some(t => t.id === c.class_teacher_id)) ct.insertBefore(el('option', { value: c.class_teacher_id, selected: true }, c.class_teacher + ' (inactive)'), ct.children[1]);
    const subs = gapsOnly ? c.subjects.filter(s => !s.teachers.length) : c.subjects;
    const missing = c.subjects.filter(s => !s.teachers.length).length;
    return el('section', { class: 'card ta-card' },
      el('div', { class: 'card__head ta-head' }, el('div', {}, el('h3', { class: 'card__title' }, c.name), el('div', { class: 'faint small' }, c.level)),
        missing ? ui.badge(missing + ' without a teacher', 'warn') : ui.badge('Complete', 'ok')),
      el('div', { class: 'card__body' },
        el('div', { class: 'ta-row ta-row--ct' }, el('div', { class: 'ta-subject' }, icon('user-tie'), 'Class teacher'), el('div', { class: 'ta-chips' }, c.class_teacher_id ? null : el('span', { class: 'faint small' }, 'Not set')), ct),
        subs.length ? subs.map(s => subjectRow(c, s)) : el('div', { class: 'faint small', style: { padding: '8px 0' } }, gapsOnly ? 'Every subject has a teacher.' : 'No subjects for this level.')));
  }

  function draw(){
    const g = data.gaps || {};
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { yearId = Number(e.target.value); only = ''; try { await load(); draw(); } catch (x) { ui.toast(ui.errText(x), 'bad'); } } },
      (data.years || []).map(y => el('option', { value: y.id, selected: y.id === yearId }, y.name + (y.active ? ' · now' : ''))));
    const prev = (data.years || []).find(y => y.id !== yearId && y.id < yearId);
    const copy = canEdit() && prev ? el('button', { class: 'btn btn--soft btn--sm', onclick: async e => {
      const ok = await ui.confirm({ title: 'Copy from ' + prev.name + '?', message: `Teachers who taught a subject in ${prev.name} are added to the same subject and class in ${data.year.name}. Nothing is removed. Class teachers are not copied.`, confirmLabel: 'Copy' });
      if (!ok) return; const r = await change(e.currentTarget, '_teaching_copy', { p_from: prev.id, p_to: yearId }); if (r) ui.toast(r.copied ? r.copied + ' assignments copied.' : 'Nothing new to copy.', r.copied ? 'ok' : 'info'); } }, icon('copy'), 'Copy from ' + prev.name) : null;
    const head = ELF.shell.pageHead({ title: 'Assignments', sub: 'Who teaches what. Teachers enter marks and see learners only for the classes and subjects given here.', actions: el('div', { class: 'row' }, years, copy) });
    const summary = el('div', { class: 'ta-summary' },
      el('span', { class: 'ta-stat' }, el('b', {}, String(g.assignments || 0)), ' assignments'),
      el('span', { class: 'ta-stat' + (g.classes_without_class_teacher ? ' is-warn' : '') }, el('b', {}, String(g.classes_without_class_teacher || 0)), ' classes without a class teacher'),
      el('span', { class: 'ta-stat' + (g.subjects_without_teacher ? ' is-warn' : '') }, el('b', {}, String(g.subjects_without_teacher || 0)), ' subjects without a teacher'));
    const filt = el('div', { class: 'ta-filter' },
      el('div', { class: 'stu-chips' }, [['', 'All classes'], ...data.classes.map(c => [String(c.id), c.name])].map(([v, l]) => el('button', { type: 'button', class: 'chip' + (only === v ? ' is-on' : ''), onclick: () => { only = v; draw(); } }, l))),
      ui.field({ label: 'Only subjects without a teacher', type: 'switch', value: gapsOnly }).wrap);
    filt.querySelector('input').addEventListener('change', e => { gapsOnly = e.target.checked; draw(); });
    const closed = data.year.locked ? ui.alert('warn', data.year.name + ' is closed', 'Assignments are shown for reference and cannot be changed.') : null;
    const list = data.classes.filter(c => !only || String(c.id) === only);
    body = el('div', { class: 'stack' }, closed, summary, filt, ...(list.length ? list.map(classCard) : [ui.empty({ icon: 'chalkboard', title: 'No classes in this year', text: 'Set the classes up for this year in Classes & subjects first.' })]));
    host.replaceChildren(head, body);
  }

  ELF.pages['teacher-assignments'] = { async render(root){
    host = root; host.replaceChildren(ui.skeleton(5));
    try { yearId = null; await load(); draw(); }
    catch (e) { host.replaceChildren(ui.alert('bad', 'Assignments could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['teacher-assignments'].render(root) }, 'Try again')); }
  } };
})();
