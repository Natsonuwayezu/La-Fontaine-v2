// Assessments: the tests, quizzes and exams of a term, one card each, with how many marks are in.
// Teachers create them for the classes and subjects assigned to them; administrators review.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, opt = null, rows = [], listBox = null;
  const F = { year: null, term: null, cls: '', subject: '', type: '' };
  const KIND = { test: 'info', exam: 'ok', welcoming: 'warn' };
  const fmtD = d => d ? (ELF.utils.fmtDate ? ELF.utils.fmtDate(d) : d) : 'No date';
  const num = n => (n == null ? '' : String(Number(n)));

  async function loadOptions(){
    opt = await rpc('_assess_options', { p_year: F.year });
    F.year = opt.year.id;
    if (!opt.terms.some(t => t.id === F.term)) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; F.term = t ? t.id : null; }
  }
  async function loadList(){
    rows = await rpc('_assess_list', { p_year: F.year, p_term: F.term, p_class: F.cls ? Number(F.cls) : null, p_subject: F.subject ? Number(F.subject) : null, p_type: F.type ? Number(F.type) : null });
    drawList();
  }
  const reload = () => loadList().catch(e => listBox.replaceChildren(ui.alert('bad', 'The list could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: reload }, 'Try again')));
  const classes = () => { const m = new Map(); opt.pairs.forEach(p => m.set(p.class_id, p)); return [...m.values()]; };
  const subjectsOf = c => opt.pairs.filter(p => String(p.class_id) === String(c));
  const open = id => { location.hash = '#/marks-entry?a=' + id; };

  function drawPage(){
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { F.year = Number(e.target.value); F.term = null; F.cls = F.subject = F.type = ''; await loadOptions(); drawPage(); reload(); } },
      opt.years.map(y => el('option', { value: y.id, selected: y.id === F.year }, y.name + (y.active ? ' · now' : ''))));
    const head = ELF.shell.pageHead({ title: 'Assessments', sub: opt.can_enter ? 'Create a test, then enter the marks.' : 'Every test of the school. Administrators review; teachers enter the marks.',
      actions: el('div', { class: 'row' }, years, opt.can_enter ? el('button', { class: 'btn', onclick: () => editModal(null) }, icon('plus'), 'New assessment') : null) });
    const terms = el('div', { class: 'stu-chips' }, opt.terms.map(t => el('button', { type: 'button', class: 'chip' + (F.term === t.id ? ' is-on' : ''), title: t.reason || '', onclick: () => { F.term = t.id; reload(); drawPage(); } },
      t.name, t.status === 'active' ? el('span', { class: 'chip__n' }, 'now') : t.locked ? icon('lock') : null)));
    const cls = el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = e.target.value; F.subject = ''; drawPage(); reload(); } }, el('option', { value: '' }, 'All classes'), classes().map(c => el('option', { value: c.class_id, selected: String(c.class_id) === F.cls }, c.class_name)));
    const subs = F.cls ? subjectsOf(F.cls) : [...new Map(opt.pairs.map(p => [p.subject_id, p])).values()];
    const sub = el('select', { class: 'select', 'aria-label': 'Subject', onchange: e => { F.subject = e.target.value; reload(); } }, el('option', { value: '' }, 'All subjects'), subs.map(s => el('option', { value: s.subject_id, selected: String(s.subject_id) === F.subject }, s.subject_name)));
    const typ = el('select', { class: 'select', 'aria-label': 'Type', onchange: e => { F.type = e.target.value; reload(); } }, el('option', { value: '' }, 'All types'), opt.types.map(t => el('option', { value: t.id, selected: String(t.id) === F.type }, t.name)));
    listBox = el('div', { class: 'as-list' }, ui.skeleton(4));
    const term = opt.terms.find(t => t.id === F.term);
    host.replaceChildren(head, el('div', { class: 'card' }, el('div', { class: 'card__body stu-top' }, terms, el('div', { class: 'as-filters' }, cls, sub, typ),
      term && term.reason ? ui.alert('info', term.name + ' is not open for changes', term.reason + ' You can still look at the marks.') : null)), listBox);
  }

  function card(a){
    const pct = a.total ? Math.min(100, Math.round(a.entered / a.total * 100)) : 0, done = a.total && a.entered >= a.total;
    return el('article', { class: 'card as-card' + (a.is_locked ? ' is-locked' : '') },
      el('div', { class: 'as-card__top' }, el('div', {}, el('h3', {}, a.title), el('div', { class: 'faint small' }, `${a.class_name} · ${a.subject_name}`)),
        el('div', { class: 'as-card__badges' }, ui.badge(a.type_name, KIND[a.kind]), a.is_locked ? ui.badge('Locked', 'warn') : null)),
      el('div', { class: 'as-meta' }, el('span', {}, icon('calendar'), fmtD(a.held_on)), el('span', {}, icon('bullseye'), 'out of ' + num(a.max_score)), a.average != null ? el('span', {}, icon('chart-simple'), 'average ' + a.average + '%') : null),
      el('div', { class: 'as-prog', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('span', { style: { width: pct + '%' }, class: done ? 'is-done' : '' })),
      el('div', { class: 'as-card__foot' }, el('span', { class: 'small ' + (done ? 'ok' : 'faint') }, done ? 'All marks entered' : `${a.entered} of ${a.total} marks entered`),
        el('div', { class: 'row' },
          a.can_enter && !a.is_locked ? el('button', { class: 'btn btn--ghost btn--sm', 'aria-label': 'More', onclick: () => more(a) }, icon('ellipsis')) : null,
          opt.role === 'admin' ? null : el('button', { class: 'btn btn--sm' + (a.can_enter && !a.lock_reason ? '' : ' btn--soft'), onclick: () => open(a.id) }, a.can_enter && !a.lock_reason ? 'Enter marks' : 'View marks'))));
  }
  function drawList(){
    if (!rows.length) {
      const any = F.cls || F.subject || F.type;
      listBox.replaceChildren(ui.empty({ icon: 'clipboard-list', title: any ? 'No assessment matches' : 'No assessment yet', text: any ? 'Clear a filter to see more.' : (opt.can_enter ? 'Create the first test of this term.' : 'Teachers have not created any for this term.'),
        action: any ? el('button', { class: 'btn btn--soft', onclick: () => { F.cls = F.subject = F.type = ''; drawPage(); reload(); } }, 'Clear filters') : (opt.can_enter ? el('button', { class: 'btn', onclick: () => editModal(null) }, 'New assessment') : null) }));
      return;
    }
    listBox.replaceChildren(el('div', { class: 'as-grid' }, rows.map(card)));
  }

  function more(a){
    const api = ui.modal({ title: a.title, body: el('div', { class: 'stack' },
      el('button', { class: 'btn btn--soft', onclick: () => { api.close(); editModal(a); } }, icon('pen'), 'Edit details'),
      el('button', { class: 'btn btn--soft', onclick: async () => { api.close(); if (await ui.confirm({ title: 'Lock "' + a.title + '"?', message: 'Lock it when the marks are final. Nobody can change a locked assessment; only the super administrator can unlock it.', confirmLabel: 'Lock' })) { if (await ui.act(null, () => rpc('_assess_set_lock', { p_id: a.id, p_lock: true }), 'Assessment locked.')) reload(); } } }, icon('lock'), 'Lock when final'),
      el('button', { class: 'btn btn--danger', onclick: async () => { api.close(); if (await ui.confirm({ title: 'Delete "' + a.title + '"?', message: a.entered ? 'Marks are already entered, so it cannot be deleted.' : 'It has no marks yet. This cannot be undone.', confirmLabel: 'Delete', danger: true })) { if (await ui.act(null, () => rpc('_assess_delete', { p_id: a.id }), 'Assessment deleted.')) reload(); } } }, icon('trash'), 'Delete')),
      actions: [{ label: 'Close', kind: 'ghost' }] });
  }

  function editModal(a){
    const pairsC = classes();
    const cls = ui.field({ label: 'Class', type: 'select', value: a ? a.class_id : (F.cls || ''), options: [{ value: '', label: 'Choose…' }, ...pairsC.map(c => ({ value: c.class_id, label: c.class_name }))] });
    const sub = ui.field({ label: 'Subject', type: 'select', value: a ? a.subject_id : '', options: [{ value: '', label: 'Choose a class first' }] });
    const trm = ui.field({ label: 'Term', type: 'select', value: a ? a.term_id : F.term, options: opt.terms.map(t => ({ value: t.id, label: t.name + (t.reason ? ' (closed)' : '') })) });
    const typ = ui.field({ label: 'Type', type: 'select', value: a ? a.type_id : '', options: [{ value: '', label: 'Choose…' }, ...opt.types.map(t => ({ value: t.id, label: t.name }))] });
    const title = ui.field({ label: 'Title', value: a ? a.title : '', placeholder: 'Leave empty to use the type, e.g. Quiz' });
    const max = ui.field({ label: 'Out of (maximum mark)', type: 'number', value: a ? num(a.max_score) : '', min: 1, step: '0.5', placeholder: 'e.g. 20' });
    const day = ui.field({ label: 'Date', type: 'date', value: a ? (a.held_on || '') : new Date().toISOString().slice(0, 10) });
    const fillSubjects = () => {
      const cur = sub.value(); const list = subjectsOf(cls.value()).filter(p => p.can_enter);
      sub.input.replaceChildren(...(cls.value() ? [{ value: '', label: list.length ? 'Choose…' : 'No subject assigned to you here' }, ...list.map(p => ({ value: p.subject_id, label: p.subject_name }))] : [{ value: '', label: 'Choose a class first' }]).map(o => el('option', { value: o.value }, o.label)));
      sub.input.value = list.some(p => String(p.subject_id) === String(cur)) ? cur : (list.length === 1 ? String(list[0].subject_id) : '');
    };
    const fillTypes = () => { const lvl = (pairsC.find(c => String(c.class_id) === String(cls.value())) || {}).level; [...typ.input.options].forEach(o => { const t = opt.types.find(x => String(x.id) === o.value); o.hidden = !!(t && t.primary_only && lvl && lvl !== 'Primary'); o.disabled = o.hidden; }); if (typ.input.selectedOptions[0] && typ.input.selectedOptions[0].disabled) typ.input.value = ''; };
    cls.input.addEventListener('change', () => { fillSubjects(); fillTypes(); }); fillSubjects(); fillTypes();
    if (a) { cls.input.disabled = sub.input.disabled = trm.input.disabled = a.entered > 0; }
    ui.modal({ title: a ? 'Edit assessment' : 'New assessment', wide: true,
      body: el('div', { class: 'stack' }, a && a.entered ? ui.alert('info', 'Marks are already entered', 'The class, subject and term can no longer change. You can still change the title, date and maximum.') : null,
        el('div', { class: 'grid grid--2' }, cls.wrap, sub.wrap, trm.wrap, typ.wrap, title.wrap, max.wrap, day.wrap)),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: a ? 'Save changes' : 'Create', close: false, onclick: async (e, api) => {
        const p = { term_id: trm.value(), class_id: cls.value(), subject_id: sub.value(), type_id: typ.value(), title: title.value(), max_score: max.value(), held_on: day.value() || null };
        const r = await ui.act(e.currentTarget, () => rpc('_assess_save', { p_id: a ? a.id : null, p }), a ? 'Changes saved.' : 'Assessment created.');
        if (r) { api.close(); if (!a) { F.term = Number(p.term_id); if (F.cls && F.cls !== String(p.class_id)) F.cls = ''; } drawPage(); await reload(); if (!a && r.id && await ui.confirm({ title: 'Enter the marks now?', message: 'The assessment is ready.', confirmLabel: 'Enter marks' })) open(r.id); }
        return false; } }] });
  }

  ELF.pages.assessments = { async render(root){
    host = root; host.replaceChildren(ui.skeleton(5));
    try { await loadOptions(); drawPage(); await loadList(); }
    catch (e) { host.replaceChildren(ui.alert('bad', 'Assessments could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages.assessments.render(root) }, 'Try again')); }
  } };
})();
