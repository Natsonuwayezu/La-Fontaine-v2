// Timetable: one lesson per class, day and period. The super administrator edits; everyone else looks.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const S = { year: null, mode: null, cls: null, teacher: null }; let host = null, opts = null, view = null, body = null, extra = [];

  async function load(){
    try { put(host, D.skeleton()); opts = await rpc('_tt_options', { p_year: S.year }); S.year = opts.year.id;
      if (!S.mode) S.mode = opts.role === 'teacher' ? 'mine' : 'class';
      if (!opts.classes.some(c => c.id === S.cls)) S.cls = opts.classes.length ? opts.classes[0].id : null;
      draw(); fetchView(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(opts.year.id), options: opts.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); S.cls = null; extra = []; load(); };
    const tabs = el('div', { class: 'stu-chips tt-tabs', role: 'group' },
      opts.role === 'teacher' ? el('button', { type: 'button', class: 'chip' + (S.mode === 'mine' ? ' is-on' : ''), onclick: () => { S.mode = 'mine'; draw(); fetchView(); } }, 'My week') : null,
      el('button', { type: 'button', class: 'chip' + (S.mode === 'class' ? ' is-on' : ''), onclick: () => { S.mode = 'class'; draw(); fetchView(); } }, 'By class'),
      opts.role !== 'teacher' ? el('button', { type: 'button', class: 'chip' + (S.mode === 'teacher' ? ' is-on' : ''), onclick: () => { S.mode = 'teacher'; draw(); fetchView(); } }, 'By teacher') : null);
    let pick = null;
    if (S.mode === 'class') pick = el('div', { class: 'stu-chips tt-pick' }, opts.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; extra = []; draw(); fetchView(); } }, c.name)));
    if (S.mode === 'teacher') { const t = ui.field({ label: 'Teacher', type: 'select', value: String(S.teacher || ''), options: [{ value: '', label: 'Choose a teacher' }, ...opts.teachers.map(x => ({ value: String(x.id), label: x.name }))] }); t.input.onchange = () => { S.teacher = Number(t.input.value) || null; fetchView(); }; pick = t.wrap; }
    const acts = opts.can_edit && S.mode === 'class' ? [el('button', { class: 'btn btn--soft', onclick: addPeriod }, icon('plus'), 'Add period'), el('button', { class: 'btn btn--ghost', onclick: copyYear }, icon('copy'), 'Copy from another year')] : null;
    body = el('div', { class: 'tt-body' });
    put(host, ELF.shell.pageHead({ title: 'Timetable', sub: opts.year.name, actions: acts }), el('div', { class: 'tt-top' }, ys.wrap), tabs, pick, body);
  }
  async function fetchView(){
    put(body, D.skeleton());
    try {
      if (S.mode === 'class') { if (!S.cls) { put(body, ui.empty({ icon: 'calendar-days', title: 'No class to show', text: 'Classes assigned to you appear here.' })); return; } view = await rpc('_tt_class', { p_year: S.year, p_class: S.cls }); }
      else { if (S.mode === 'teacher' && !S.teacher) { put(body, ui.empty({ icon: 'person-chalkboard', title: 'Choose a teacher', text: 'Pick a teacher to see the week.' })); return; } view = await rpc('_tt_teacher', { p_year: S.year, p_teacher: S.teacher }); }
      grid();
    } catch (e) { put(body, D.failed(e, fetchView)); }
  }
  const mins = s => { const m = String(s).match(/^(\d+):(\d+)/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  function grid(){
    const edit = opts.can_edit && S.mode === 'class';
    let slots = view.slots.map(r => ({ slot: r.slot, cells: r.cells }));
    if (S.mode === 'class') extra.forEach(x => { if (!slots.some(r => r.slot === x)) slots.push({ slot: x, cells: {} }); });
    slots.sort((a, b) => mins(a.slot) - mins(b.slot));
    const six = slots.some(r => r.cells['6']); const nd = six ? 6 : 5;
    if (!slots.length) { put(body, ui.empty({ icon: 'calendar-days', title: 'Nothing scheduled', text: edit ? 'Use Add period, then click a cell to add a lesson.' : 'No lessons have been set yet.' })); return; }
    const rows = slots.map(r => el('tr', {}, el('td', { class: 'md-sticky tt-slot' }, r.slot),
      ...Array.from({ length: nd }, (_, i) => cell(r, i + 1, edit))));
    put(body, el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table tt-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Period'), ...DAYS.slice(0, nd).map(d => el('th', {}, d)))), el('tbody', {}, ...rows))));
  }
  function cell(r, day, edit){
    const c = r.cells[String(day)];
    const inner = c ? [el('b', {}, c.subject || c.class || '—'), S.mode === 'class' ? el('small', {}, c.teacher || 'no teacher') : el('small', {}, c.class), c.room ? el('small', { class: 'tt-room' }, c.room) : null, c.clash ? el('span', { class: 'tt-clash', title: c.clash }, icon('triangle-exclamation')) : null] : [edit ? el('span', { class: 'tt-add' }, icon('plus')) : null];
    return el('td', { class: 'tt-cell' + (c ? '' : ' is-empty') + (c && c.mine ? ' is-mine' : ''), tabindex: edit ? 0 : null, onclick: edit ? () => editCell(r.slot, day, c) : null, onkeydown: edit ? e => { if (e.key === 'Enter') editCell(r.slot, day, c); } : null }, ...inner);
  }
  function editCell(slot, day, c){
    const sub = ui.field({ label: 'Subject', type: 'select', value: String(c && c.subject_id || ''), options: [{ value: '', label: 'Choose a subject' }, ...opts.subjects.map(s => ({ value: String(s.id), label: s.name }))] });
    const tea = ui.field({ label: 'Teacher', type: 'select', value: String(c && c.teacher_id || ''), options: [{ value: '', label: 'No teacher yet' }, ...opts.teachers.map(t => ({ value: String(t.id), label: t.name }))] });
    const room = ui.field({ label: 'Room (optional)', type: 'text', value: c && c.room || '' });
    ui.modal({ title: `${DAYS[day - 1]} · ${slot}`, body: el('div', { class: 'stack' }, sub.wrap, tea.wrap, room.wrap), actions: [
      c ? { label: 'Remove lesson', kind: 'ghost', close: false, onclick: async (e, api) => { const r = await ui.act(e.currentTarget, () => rpc('_tt_delete', { p_id: c.id }), 'Removed.'); if (r) { api.close(); fetchView(); } return false; } } : { label: 'Cancel', kind: 'ghost' },
      { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => { const r = await ui.act(e.currentTarget, () => rpc('_tt_save', { p_year: S.year, p_class: S.cls, p_day: day, p_slot: slot, p_subject: Number(sub.value()) || null, p_teacher: Number(tea.value()) || null, p_room: room.value() }), 'Saved.'); if (r) { api.close(); fetchView(); } return false; } }] });
  }
  function addPeriod(){
    const f = ui.field({ label: 'Period (start-end)', type: 'text', value: '', placeholder: '08:20-09:00', hint: 'Use 24-hour time, like 13:40-14:20.' });
    ui.modal({ title: 'Add a period', body: f.wrap, actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Add', kind: 'primary', close: false, onclick: (e, api) => { const v = f.value().trim(); if (!/^[0-2]\d:[0-5]\d-[0-2]\d:[0-5]\d$/.test(v)) { ui.toast('Write the period like 08:20-09:00.', 'bad'); return false; } extra.push(v); api.close(); grid(); return false; } }] });
  }
  function copyYear(){
    const f = ui.field({ label: 'Copy the timetable of', type: 'select', value: '', options: [{ value: '', label: 'Choose a year' }, ...opts.years.filter(y => y.id !== S.year).map(y => ({ value: String(y.id), label: y.name }))] });
    ui.modal({ title: 'Copy from another year', body: el('div', { class: 'stack' }, el('p', {}, `All classes that also run in ${opts.year.name} are copied. Lessons that already exist are kept.`), f.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Copy', kind: 'primary', close: false, onclick: async (e, api) => {
      if (!f.value()) { ui.toast('Choose a year.', 'bad'); return false; } const r = await ui.act(e.currentTarget, () => rpc('_tt_copy', { p_from: Number(f.value()), p_to: S.year }), null); if (r) { api.close(); ui.toast(`${r.copied} lessons copied.`, 'ok'); fetchView(); } return false; } }] });
  }
  ELF.pages['timetable'] = { render(root){ host = root; opts = null; view = null; extra = []; load(); } };
})();
