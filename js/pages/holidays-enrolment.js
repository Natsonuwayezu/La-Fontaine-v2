// Holiday enrolment: the classes, subjects and teachers of one holiday, and who attends. Administrators and the super administrator.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  let host = null, opts = null, body = null;

  async function load(){
    try {
      put(host, D.skeleton()); opts = await rpc('_hs_options', { p_after: H.after() });
      if (!opts.can_manage) { put(host, ui.alert('bad', 'Not available', 'Only administrators manage holiday classes.')); return; }
      draw();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const p = opts.period;
    const acts = [
      el('button', { class: 'btn btn--soft', disabled: !opts.prev_after, title: opts.prev_after ? '' : 'There is no earlier holiday with classes', onclick: copyPrev }, icon('copy'), 'Copy from ' + (opts.prev_name || 'last holiday')),
      el('button', { class: 'btn btn--soft', disabled: opts.ran || !p.ended, title: !p.ended ? 'Available once the term has ended' : '', onclick: autoEnrol }, icon('wand-magic-sparkles'), opts.ran ? 'Primary 3 to 6 registered' : 'Register Primary 3 to 6'),
      el('button', { class: 'btn btn--primary', onclick: () => newClass(null) }, icon('plus'), 'New class')];
    body = el('div', { class: 'hs-body' });
    put(host, ELF.shell.pageHead({ title: 'Holiday enrolment', sub: H.sub(p), actions: acts }), H.banner(p),
      opts.pending ? el('a', { class: 'hs-pending', href: '#/holidays-approvals' }, icon('hourglass-half'), el('span', {}, `${opts.pending} learner${opts.pending > 1 ? 's' : ''} waiting for approval`), el('b', {}, 'Review')) : null, body);
    cards();
  }
  function cards(){
    if (!opts.classes.length) { put(body, ui.empty({ icon: 'sun', title: 'No classes in this holiday yet', text: 'Register Primary 3 to 6 once the term has ended, copy last holiday\'s classes, or create a class.' })); return; }
    put(body, el('div', { class: 'hs-grid' }, opts.classes.map(c => el('button', { type: 'button', class: 'card hs-card' + (c.is_active ? '' : ' is-off'), onclick: () => openClass(c.id) },
      el('div', { class: 'hs-card__top' }, el('b', {}, c.name), c.is_free ? ui.badge('Free', 'info') : null, c.is_active ? null : ui.badge('Closed', 'warn')),
      el('div', { class: 'hs-card__nums' }, el('span', {}, el('b', {}, c.learners), ' attending'), el('span', {}, el('b', {}, c.subjects), ' subjects'), c.pending ? el('span', { class: 'hs-wait' }, el('b', {}, c.pending), ' waiting') : null),
      c.no_teacher ? el('small', { class: 'hs-warn' }, icon('triangle-exclamation'), ` ${c.no_teacher} subject${c.no_teacher > 1 ? 's' : ''} without a teacher`) : null))));
  }
  async function autoEnrol(){
    const ok = await ui.confirm({ title: 'Register Primary 3 to 6?', message: 'Every active learner of Primary 3, 4, 5 and 6 is put on the waiting list for ' + opts.period.name + ', with the holiday fee waiting beside each name. Nobody is charged until you approve them.', confirmLabel: 'Register' });
    if (!ok) return;
    const r = await ui.act(null, () => rpc('_hs_auto_enrol', { p_after: opts.period.after_term_id, p_force: false }), null);
    if (r == null) return;
    if (r.skipped) ui.toast(r.skipped + '.', 'warn'); else ui.toast(r.registered === 1 ? '1 learner is waiting for approval.' : `${r.registered} learners are waiting for approval.`, 'ok');
    load();
  }
  async function copyPrev(){
    const ok = await ui.confirm({ title: 'Copy from ' + opts.prev_name + '?', message: 'Classes, subjects and teachers are copied. Learners and marks are not. Anything that already exists here is kept.', confirmLabel: 'Copy' });
    if (!ok) return;
    const r = await ui.act(null, () => rpc('_hs_copy_from', { p_from: opts.prev_after, p_to: opts.period.after_term_id }), null);
    if (r == null) return;
    ui.toast(`Copied ${r.classes} class${r.classes === 1 ? '' : 'es'}, ${r.subjects} subject${r.subjects === 1 ? '' : 's'}, ${r.teachers} teacher assignment${r.teachers === 1 ? '' : 's'}.`, 'ok'); load();
  }
  function newClass(c){
    const n = ui.field({ label: 'Class name', type: 'text', value: c ? c.name : '', placeholder: 'e.g. Holiday PRIMARY 5' });
    const f = ui.field({ label: 'Fee', type: 'select', value: c && c.is_free ? '1' : '0', options: [{ value: '0', label: 'Paying class' }, { value: '1', label: 'Free class (no holiday fee)' }] });
    ui.modal({ title: c ? 'Edit class' : 'New class', body: el('div', { class: 'stack' }, n.wrap, f.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => {
      const r = await ui.act(e.currentTarget, () => rpc('_hs_class_save', { p_id: c ? c.id : null, p_after: opts.period.after_term_id, p_name: n.value(), p_free: f.value() === '1' }), 'Saved.');
      if (r != null) { api.close(); if (c) openClass(c.id); else load(); } return false; } }] });
  }
  async function openClass(id){
    put(body, D.skeleton());
    try { detail(await rpc('_hs_class', { p_class: id })); } catch (e) { put(body, D.failed(e, () => openClass(id))); }
  }
  function detail(c){
    const refresh = () => openClass(c.id);
    const live = c.learners.filter(l => l.active).length, wait = c.learners.filter(l => l.approval === 'pending').length;
    const subj = el('div', { class: 'card hs-panel' }, el('div', { class: 'hs-panel__h' }, el('h3', {}, 'Subjects and teachers'), el('button', { class: 'btn btn--soft btn--sm', onclick: addSubject }, icon('plus'), 'Add subject')),
      c.subjects.length ? el('div', { class: 'hs-subjects' }, c.subjects.map(s => el('div', { class: 'hs-subj' }, el('div', { class: 'hs-subj__n' }, el('b', {}, s.name),
        el('button', { class: 'hs-x', 'aria-label': 'Remove subject', title: 'Remove subject', onclick: () => ui.confirm({ title: 'Remove ' + s.name + '?', message: 'If it already has assessments it is hidden and its marks are kept.', confirmLabel: 'Remove', danger: true }).then(async ok => { if (ok && await ui.act(null, () => rpc('_hs_subject_remove', { p_id: s.id }), null) != null) refresh(); }) }, icon('trash'))),
        el('div', { class: 'stu-chips' }, s.teachers.map(t => el('span', { class: 'chip is-on hs-t' }, t.name, el('button', { class: 'hs-x', 'aria-label': 'Remove teacher', onclick: async () => { if (await ui.act(null, () => rpc('_hs_teach_set', { p_subject: s.id, p_teacher: t.id, p_on: false }), null) != null) refresh(); } }, icon('xmark')))),
          teacherPick(s, refresh)))))
        : el('p', { class: 'hs-hint' }, 'No subjects yet. Add the subjects this class is coached in.'));
    const stat = l => l.approval === 'pending' ? ui.badge('Waiting', 'warn') : l.active ? ui.badge('Attending', 'ok') : ui.badge('Left', 'neutral');
    const learners = el('div', { class: 'card hs-panel' }, el('div', { class: 'hs-panel__h' }, el('h3', {}, `Learners (${live}${wait ? ' + ' + wait + ' waiting' : ''})`),
        el('button', { class: 'btn btn--soft btn--sm', onclick: () => addLearners(c, refresh) }, icon('user-plus'), 'Add learners')),
      c.learners.length ? el('div', { class: 'md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Name'), el('th', {}, 'Term class'), el('th', {}, 'Status'), el('th', {}, ''))),
        el('tbody', {}, c.learners.map(l => el('tr', { class: l.active || l.approval === 'pending' ? '' : 'hs-off' }, el('td', { class: 'md-sticky md-name' }, l.name, el('small', {}, ' ' + l.code)), el('td', {}, l.home_class || '—'), el('td', {}, stat(l)),
          el('td', {}, l.active ? el('button', { class: 'btn btn--ghost btn--sm', onclick: async () => { const r = await ui.act(null, () => rpc('_hs_unenrol', { p_class: c.id, p_student: l.id }), null); if (r) { ui.toast(r === 'inactive' ? 'Marked as left: marks are kept.' : 'Removed.', 'ok'); refresh(); } } }, 'Remove') : null))))))
        : el('p', { class: 'hs-hint' }, 'Nobody is in this class yet. Use Add learners.'));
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
  // pick learners from the normal term list: by class or by search, many at once
  function addLearners(c, refresh){
    const chosen = new Set(); let rows = [], seq = 0, t = null;
    const home = ui.field({ label: 'Class in the term', type: 'select', value: '', options: [{ value: '', label: 'All classes' }, ...opts.home_classes.map(h => ({ value: String(h.id), label: h.name }))] });
    const q = ui.field({ label: 'Search', type: 'text', value: '', placeholder: 'Name or code' });
    const fee = el('input', { type: 'checkbox' }); fee.checked = !c.is_free;
    const list = el('div', { class: 'hs-pool' }), count = el('small', { class: 'hs-hint' });
    const paint = () => { count.textContent = `${chosen.size} selected · ${rows.length} shown`;
      put(list, rows.length ? rows.map(x => { const cb = el('input', { type: 'checkbox' }); cb.checked = chosen.has(x.id); cb.onchange = () => { cb.checked ? chosen.add(x.id) : chosen.delete(x.id); count.textContent = `${chosen.size} selected · ${rows.length} shown`; };
        return el('label', { class: 'hs-pick-row' }, cb, el('span', {}, el('b', {}, x.name), el('small', {}, ` ${x.code} · ${x.home_class || 'no class'}`))); }) : el('p', { class: 'hs-hint' }, 'Nobody matches. Learners already in this class are not listed.')); };
    const fetchPool = async () => { const my = ++seq; try { const r = await rpc('_hs_pool', { p_class: c.id, p_home: home.value() ? Number(home.value()) : null, p_q: q.value().trim() || null }); if (my !== seq) return; rows = r; paint(); } catch (e) { put(list, el('p', { class: 'hs-warn' }, ui.errText(e))); } };
    home.input.onchange = fetchPool; q.input.oninput = () => { clearTimeout(t); t = setTimeout(fetchPool, 300); };
    ui.modal({ title: 'Add learners to ' + c.name, body: el('div', { class: 'stack' }, el('div', { class: 'hs-pool-top' }, home.wrap, q.wrap),
      el('div', { class: 'hs-pool-bar' }, count, el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => { rows.forEach(x => chosen.add(x.id)); paint(); } }, 'Select all shown'), el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => { chosen.clear(); paint(); } }, 'Clear')),
      list, el('label', { class: 'hs-chk' }, fee, el('span', {}, 'Charge the holiday fee (the learner is registered at once)'))),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Add selected', kind: 'primary', close: false, onclick: async (e, api) => {
        if (!chosen.size) { ui.toast('Select at least one learner.', 'warn'); return false; }
        const r = await ui.act(e.currentTarget, () => rpc('_hs_enrol', { p_class: c.id, p_students: [...chosen], p_with_fees: fee.checked }), null);
        if (r != null) { api.close(); ui.toast(`${r} learner${r === 1 ? '' : 's'} added.`, 'ok'); refresh(); } return false; } }] });
    fetchPool();
  }
  ELF.pages['holidays-enrolment'] = { render(root){ host = root; opts = null; load(); } };
})();
