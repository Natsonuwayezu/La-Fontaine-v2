// Holiday session: classes, subjects, teachers and who is enrolled. Administrators and the super administrator.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { year: null, cls: null }; let host = null, opts = null, body = null;

  async function load(){
    try { put(host, D.skeleton()); opts = await rpc('_hs_options', { p_year: S.year }); S.year = opts.year.id;
      if (!opts.can_manage) { put(host, ui.alert('bad', 'Not available', 'Only administrators manage holiday-session classes.')); return; }
      draw(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(opts.year.id), options: opts.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); S.cls = null; load(); };
    body = el('div', { class: 'hs-body' });
    put(host, ELF.shell.pageHead({ title: 'Holiday session · Enrolment', sub: opts.year.name, actions: [el('button', { class: 'btn btn--primary', onclick: () => newClass(null) }, icon('plus'), 'New class')] }), el('div', { class: 'hs-top' }, ys.wrap), body);
    cards();
  }
  function cards(){
    if (!opts.classes.length) { put(body, ui.empty({ icon: 'sun', title: 'No holiday-session classes', text: 'Create a class, add its subjects, then enrol the learners.' })); return; }
    put(body, el('div', { class: 'hs-grid' }, opts.classes.map(c => el('button', { type: 'button', class: 'card hs-card' + (c.is_active ? '' : ' is-off'), onclick: () => openClass(c.id) },
      el('div', { class: 'hs-card__top' }, el('b', {}, c.name), c.is_free ? ui.badge('Free', 'info') : null, c.is_active ? null : ui.badge('Closed', 'warn')),
      el('div', { class: 'hs-card__nums' }, el('span', {}, el('b', {}, c.learners), ' learners'), el('span', {}, el('b', {}, c.subjects), ' subjects')),
      c.no_teacher ? el('small', { class: 'hs-warn' }, icon('triangle-exclamation'), ` ${c.no_teacher} subject${c.no_teacher > 1 ? 's' : ''} without a teacher`) : null))));
  }
  function newClass(c){
    const n = ui.field({ label: 'Class name', type: 'text', value: c ? c.name : '', placeholder: 'e.g. Primary 5 coaching' });
    const f = ui.field({ label: 'Fee', type: 'select', value: c && c.is_free ? '1' : '0', options: [{ value: '0', label: 'Paying class' }, { value: '1', label: 'Free class' }] });
    ui.modal({ title: c ? 'Edit class' : 'New class', body: el('div', { class: 'stack' }, n.wrap, f.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => {
      const r = await ui.act(e.currentTarget, () => rpc('_hs_class_save', { p_id: c ? c.id : null, p_year: S.year, p_name: n.value(), p_free: f.value() === '1' }), 'Saved.');
      if (r != null) { api.close(); if (c) openClass(c.id); else load(); } return false; } }] });
  }
  async function openClass(id){
    S.cls = id; put(body, D.skeleton());
    try { const c = await rpc('_hs_class', { p_class: id }); detail(c); } catch (e) { put(body, D.failed(e, () => openClass(id))); }
  }
  function detail(c){
    const refresh = () => openClass(c.id);
    const subj = el('div', { class: 'card hs-panel' }, el('div', { class: 'hs-panel__h' }, el('h3', {}, 'Subjects and teachers'), el('button', { class: 'btn btn--soft btn--sm', onclick: addSubject }, icon('plus'), 'Add subject')),
      c.subjects.length ? el('div', { class: 'hs-subjects' }, c.subjects.map(s => el('div', { class: 'hs-subj' }, el('div', { class: 'hs-subj__n' }, el('b', {}, s.name),
        el('button', { class: 'hs-x', 'aria-label': 'Remove subject', title: 'Remove subject', onclick: () => ui.confirm({ title: 'Remove ' + s.name + '?', message: 'If it already has assessments it is hidden and its marks are kept.', confirmLabel: 'Remove', danger: true }).then(async ok => { if (ok && await ui.act(null, () => rpc('_hs_subject_remove', { p_id: s.id }), 'Removed.') != null) refresh(); }) }, icon('xmark'))),
        el('div', { class: 'stu-chips' }, s.teachers.map(t => el('span', { class: 'chip is-on hs-t' }, t.name, el('button', { class: 'hs-x', 'aria-label': 'Remove teacher', onclick: async () => { if (await ui.act(null, () => rpc('_hs_teach_set', { p_subject: s.id, p_teacher: t.id, p_on: false }), null) != null) refresh(); } }, icon('xmark')))),
          teacherPick(s, refresh)))))
        : el('p', { class: 'hs-hint' }, 'No subjects yet. Add the subjects this class is coached in.'));
    const learners = el('div', { class: 'card hs-panel' }, el('div', { class: 'hs-panel__h' }, el('h3', {}, `Learners (${c.learners.filter(l => l.active).length})`)), finder(c, refresh),
      c.learners.length ? el('div', { class: 'md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Name'), el('th', {}, 'Code'), el('th', {}, 'Own class'), el('th', {}, ''))),
        el('tbody', {}, c.learners.map(l => el('tr', { class: l.active ? '' : 'hs-off' }, el('td', { class: 'md-sticky md-name' }, l.name, l.active ? null : el('small', {}, ' (inactive)')), el('td', {}, l.code), el('td', {}, l.home_class || '—'),
          el('td', {}, l.active ? el('button', { class: 'btn btn--ghost btn--sm', onclick: async () => { const r = await ui.act(null, () => rpc('_hs_unenrol', { p_class: c.id, p_student: l.id }), null); if (r) { ui.toast(r === 'inactive' ? 'Marked inactive: marks are kept.' : 'Removed.', 'ok'); refresh(); } } }, 'Remove') : null))))))
        : el('p', { class: 'hs-hint' }, 'Nobody is enrolled yet. Search a learner above.'));
    put(body, el('div', { class: 'hs-bar' }, el('button', { class: 'btn btn--ghost', onclick: load }, icon('arrow-left'), 'All classes'), el('h2', {}, c.name), c.is_free ? ui.badge('Free', 'info') : null,
      el('span', { class: 'spacer' }), el('button', { class: 'btn btn--soft btn--sm', onclick: () => newClass({ id: c.id, name: c.name, is_free: c.is_free }) }, icon('pen'), 'Edit'),
      el('button', { class: 'btn btn--ghost btn--sm', onclick: async () => { if (await ui.act(null, () => rpc('_hs_class_active', { p_id: c.id, p_active: !c.is_active }), c.is_active ? 'Class closed.' : 'Class reopened.') != null) refresh(); } }, c.is_active ? 'Close class' : 'Reopen')),
      el('div', { class: 'hs-two' }, subj, learners));
    function addSubject(){
      const f = ui.field({ label: 'Subject name', type: 'text', value: '', placeholder: 'e.g. Mathematics' });
      ui.modal({ title: 'Add a subject', body: f.wrap, actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Add', kind: 'primary', close: false, onclick: async (e, api) => { const r = await ui.act(e.currentTarget, () => rpc('_hs_subject_save', { p_class: c.id, p_name: f.value() }), 'Added.'); if (r != null) { api.close(); refresh(); } return false; } }] });
    }
  }
  function teacherPick(s, refresh){
    const have = new Set(s.teachers.map(t => t.id));
    const sel = el('select', { class: 'hs-pick', 'aria-label': 'Add a teacher' }, el('option', { value: '' }, '+ teacher'), opts.teachers.filter(t => !have.has(t.id)).map(t => el('option', { value: t.id }, t.name)));
    sel.onchange = async () => { if (!sel.value) return; if (await ui.act(null, () => rpc('_hs_teach_set', { p_subject: s.id, p_teacher: Number(sel.value), p_on: true }), null) != null) refresh(); };
    return sel;
  }
  function finder(c, refresh){
    const q = el('input', { class: 'input', type: 'search', placeholder: 'Search a learner by name or code to enrol', 'aria-label': 'Search learners' }); const out = el('div', { class: 'hs-found' }); let t = null, seq = 0;
    q.oninput = () => { clearTimeout(t); const my = ++seq; t = setTimeout(async () => { if (q.value.trim().length < 2) { put(out); return; } try { const r = await rpc('_hs_find', { p_class: c.id, p_q: q.value }); if (my !== seq) return;
      put(out, r.length ? r.map(x => el('div', { class: 'hs-hit' }, el('span', {}, el('b', {}, x.name), el('small', {}, ` ${x.code} · ${x.home_class || 'no class'}`)), el('button', { class: 'btn btn--soft btn--sm', onclick: async () => { if (await ui.act(null, () => rpc('_hs_enrol', { p_class: c.id, p_students: [x.id] }), 'Enrolled.') != null) refresh(); } }, 'Enrol'))) : el('p', { class: 'hs-hint' }, 'No matching active learner.')); } catch (e) { put(out, el('p', { class: 'hs-hint' }, ui.errText(e))); } }, 250); };
    return el('div', { class: 'hs-find' }, q, out);
  }
  ELF.pages['holidays-enrolment'] = { render(root){ host = root; opts = null; load(); } };
})();
