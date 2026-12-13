// Years & terms (super administrator). Every change goes through a checked database function.
(function(){
  const { el, icon, fmtDate } = ELF.utils;
  const ui = ELF.ui;
  let host = null, selected = null;

  const D = () => ELF.state.data;
  const years = () => [...(D().years || [])].sort((a, b) => b.name.localeCompare(a.name));
  const termsOf = id => (D().terms || []).filter(t => t.year_id === id).sort((a, b) => a.term_number - b.term_number);
  const status = y => y.is_locked ? 'closed' : y.is_active ? 'active' : 'draft';
  const nullIf = v => (v === '' || v == null ? null : v);
  const dateCell = d => d ? fmtDate(d) : el('span', { class: 'faint' }, '—');

  let pending = Promise.resolve();   // the background reload after a save; the dialog closes without waiting for it
  async function reload(){ await ELF.state.refresh('calendar', 'classes'); ELF.shell.refreshTerm(); draw(); }
  // call a database function; on success reload the page. Returns true/false (false keeps a modal open).
  async function call(btn, fn, args, okMsg){
    const r = await ui.act(btn, () => ELF.api.rpc(fn, args), okMsg);
    if (!r) return false; pending = reload().catch(e => ui.toast(ui.errText(e), 'bad')); return true;
  }

  function reasonModal({ title, text, label, danger, run }){
    const f = ui.field({ label: 'Reason (kept in the audit trail)', type: 'textarea', placeholder: 'For example: marks checked and signed off' });
    ui.modal({ title, body: el('div', {}, el('p', { class: 'muted' }, text), f.wrap, el('div', { class: 'field__error', id: 'rs-err' })),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label, kind: danger ? 'danger' : '', onclick: async e => {
        const v = f.value().trim(); if (v.length < 5) { document.getElementById('rs-err').textContent = 'Write at least 5 characters.'; return false; }
        return await run(e.currentTarget, v); } }] });
  }

  function yearModal(y){
    const all = years(); const latest = all[0];
    const nextName = latest ? `${+latest.name.slice(0, 4) + 1}-${+latest.name.slice(5) + 1}` : '';
    const name = ui.field({ label: 'Year', value: y ? y.name : nextName, placeholder: '2027-2028', hint: 'Two consecutive years.' });
    const start = ui.field({ label: 'Starts', type: 'date', value: y ? y.start_date : '' });
    const end = ui.field({ label: 'Ends', type: 'date', value: y ? y.end_date : '' });
    const copy = y ? null : ui.field({ label: 'Copy classes from', type: 'select', value: latest ? latest.id : '', options: [{ value: '', label: 'Nothing (start empty)' }, ...all.map(x => ({ value: x.id, label: x.name }))],
      hint: 'Copies each class name and report group. Teachers are left empty for the new year.' });
    const prof = y ? null : ui.field({ type: 'switch', label: 'Also copy report profiles (subject names and maxima)', value: true });
    ui.modal({ title: y ? 'Edit year ' + y.name : 'New year', body: el('div', {}, name.wrap, el('div', { class: 'grid grid--2' }, start.wrap, end.wrap), copy && copy.wrap, prof && prof.wrap,
      y ? null : el('p', { class: 'muted small' }, 'Three terms (Term 1, 2, 3) are created. Fill in their dates before making the year active.')),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: y ? 'Save' : 'Create year', onclick: async e => {
        const b = e.currentTarget;
        if (y) return await call(b, '_save_year', { p_id: y.id, p_name: name.value().trim(), p_start: nullIf(start.value()), p_end: nullIf(end.value()) }, 'Year saved.');
        const ok = await call(b, '_create_year', { p_name: name.value().trim(), p_start: nullIf(start.value()), p_end: nullIf(end.value()), p_copy_from: nullIf(copy.value()) && Number(copy.value()), p_copy_profiles: prof.value() }, 'Year created. Now fill in its term dates.');
        if (ok) { await pending; const ny = years().find(x => x.name === name.value().trim()); if (ny) { selected = ny.id; draw(); } }
        return ok; } }] });
  }

  function termModal(t, y){
    const s = ui.field({ label: 'Term starts', type: 'date', value: t.start_date });
    const m = ui.field({ label: 'Mid-term', type: 'date', value: t.midterm_date, hint: 'The mid-term assessments fall around this date.' });
    const e = ui.field({ label: 'Term ends', type: 'date', value: t.end_date });
    const range = y.start_date || y.end_date ? el('p', { class: 'muted small' }, `The year runs ${y.start_date ? fmtDate(y.start_date) : '…'} to ${y.end_date ? fmtDate(y.end_date) : '…'}.`) : null;
    ui.modal({ title: `${t.name} · ${y.name}`, body: el('div', {}, range, s.wrap, m.wrap, e.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save dates', onclick: ev =>
        call(ev.currentTarget, '_save_term', { p_id: t.id, p_start: nullIf(s.value()), p_mid: nullIf(m.value()), p_end: nullIf(e.value()) }, 'Dates saved.') }] });
  }

  async function makeActive(y, btn){
    const cur = (D().years || []).find(x => x.is_active); const ct = ELF.state.activeTerm();
    const msg = cur && cur.id !== y.id ? `${y.name} becomes the active year.${ct ? ` The active term (${ct.name}, ${cur.name}) is marked completed.` : ''} You then choose its active term.` : `${y.name} becomes the active year.`;
    if (await ui.confirm({ title: 'Make ' + y.name + ' the active year?', message: msg, confirmLabel: 'Make active' })) await call(btn, '_set_active_year', { p_id: y.id }, y.name + ' is now the active year.');
  }

  /* ───── drawing ───── */
  function yearsCard(){
    const rows = years().map(y => {
      const ts = termsOf(y.id), st = status(y);
      const summary = ['active', 'upcoming', 'completed'].map(k => [k, ts.filter(t => t.status === k).length]).filter(x => x[1]).map(x => `${x[1]} ${x[0]}`).join(' · ') || '—';
      const act = (label, kind, fn, ic) => el('button', { class: `btn btn--sm btn--${kind}`, onclick: e => { e.stopPropagation(); fn(e.currentTarget); } }, ic ? icon(ic) : null, label);
      return el('tr', { class: 'is-clickable' + (y.id === selected ? ' is-selected' : ''), style: { cursor: 'pointer' }, onclick: () => { selected = y.id; draw(); } },
        el('td', {}, el('b', {}, y.name)), el('td', {}, y.start_date ? `${fmtDate(y.start_date)} – ${fmtDate(y.end_date)}` : el('span', { class: 'faint' }, 'No dates')),
        el('td', {}, st === 'active' ? ui.badge('Active', 'ok') : st === 'closed' ? ui.badge('Closed', 'warn') : ui.badge('Draft')), el('td', { class: 'muted' }, summary),
        el('td', {}, el('div', { class: 'actions-cell' },
          !y.is_locked ? act('Edit', 'ghost', () => yearModal(y), 'pen') : null,
          !y.is_locked && !y.is_active ? act('Make active', 'soft', b => makeActive(y, b), 'bolt') : null,
          !y.is_locked && !y.is_active ? act('Close', 'ghost', () => reasonModal({ title: 'Close ' + y.name, text: 'A closed year is read-only: its terms, classes and report profiles cannot change until it is reopened.', label: 'Close year', danger: true,
            run: (b, r) => call(b, '_set_year_locked', { p_id: y.id, p_locked: true, p_reason: r }, y.name + ' is closed.') }), 'lock') : null,
          y.is_locked ? act('Reopen', 'ghost', () => reasonModal({ title: 'Reopen ' + y.name, text: 'Reopening lets the year and its terms be changed again. The reason is recorded.', label: 'Reopen year',
            run: (b, r) => call(b, '_set_year_locked', { p_id: y.id, p_locked: false, p_reason: r }, y.name + ' is open again.') }), 'lock-open') : null)));
    });
    return el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, 'Years')),
      el('div', { class: 'card__body' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ['Year', 'Dates', 'State', 'Terms', ''].map(h => el('th', {}, h)))), el('tbody', {}, rows)))));
  }

  function termsCard(y){
    const ts = termsOf(y.id);
    const rows = ts.map(t => {
      const missing = !t.start_date || !t.midterm_date || !t.end_date;
      const b = (label, kind, fn, ic) => el('button', { class: `btn btn--sm btn--${kind}`, onclick: e => fn(e.currentTarget) }, ic ? icon(ic) : null, label);
      const open = !t.is_locked && !y.is_locked;
      return el('tr', {}, el('td', {}, el('b', {}, t.name)), el('td', {}, dateCell(t.start_date)), el('td', {}, dateCell(t.midterm_date)), el('td', {}, dateCell(t.end_date)),
        el('td', {}, el('div', { class: 'pill-list' }, t.status === 'active' ? ui.badge('Active', 'ok') : t.status === 'completed' ? ui.badge('Completed', 'info') : ui.badge('Upcoming'),
          missing ? ui.badge('Dates needed', 'warn') : null, t.is_locked ? ui.badge('Locked', 'warn') : null)),
        el('td', {}, el('div', { class: 'actions-cell' },
          open ? b('Dates', 'ghost', () => termModal(t, y), 'calendar-days') : null,
          open && y.is_active && t.status !== 'active' && !missing ? b('Make active', 'soft', btn => call(btn, '_set_term_status', { p_id: t.id, p_status: 'active' }, t.name + ' is now the active term.'), 'bolt') : null,
          open && t.status === 'active' ? b('Mark completed', 'ghost', btn => call(btn, '_set_term_status', { p_id: t.id, p_status: 'completed' }, t.name + ' marked completed.'), 'flag-checkered') : null,
          open && t.status !== 'upcoming' ? b('Lock', 'ghost', () => reasonModal({ title: `Lock ${t.name}`, text: 'Locking freezes the term. Write why it is ready to be locked.', label: 'Lock term', danger: true,
            run: (bt, r) => call(bt, '_set_term_locked', { p_id: t.id, p_locked: true, p_reason: r }, t.name + ' is locked.') }), 'lock') : null,
          t.is_locked && !y.is_locked ? b('Unlock', 'ghost', () => reasonModal({ title: `Unlock ${t.name}`, text: 'Write why this term has to be opened again.', label: 'Unlock term',
            run: (bt, r) => call(bt, '_set_term_locked', { p_id: t.id, p_locked: false, p_reason: r }, t.name + ' is unlocked.') }), 'lock-open') : null)));
    });
    return el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, `Terms of ${y.name}`), y.is_locked ? ui.badge('Closed · read-only', 'warn') : null),
      el('div', { class: 'card__body' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ['Term', 'Starts', 'Mid-term', 'Ends', 'State', ''].map(h => el('th', {}, h)))), el('tbody', {}, rows)))));
  }

  function infoCard(){
    const items = ['All assessments locked', 'Marks complete for every class', 'Report cards printed', 'Fees reconciled for the term', 'Attendance complete'];
    return el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, 'Before you lock a term')),
      el('div', { class: 'card__body' }, el('p', { class: 'muted' }, 'Locking a term freezes it. When the marks, report card, fee and attendance pages exist, the database will check these for you:'),
        el('ul', { class: 'checklist' }, items.map(i => el('li', {}, icon('hourglass-half'), i))),
        el('p', { class: 'muted small', style: { marginTop: '10px' } }, 'Until then, locking needs a written reason. It is saved in the audit trail with your name and the time.')));
  }

  function draw(){
    const all = years();
    if (!all.some(y => y.id === selected)) selected = (all.find(y => y.is_active) || all[0] || {}).id;
    const sy = all.find(y => y.id === selected);
    const active = all.find(y => y.is_active), at = ELF.state.activeTerm();
    const notes = [];
    if (!active) notes.push(ui.alert('warn', 'No year is active', 'Make one year active. Registers and report cards need it.'));
    else if (!at) notes.push(ui.alert('warn', 'No term is active', `Choose the active term of ${active.name} in the table below.`));
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Years & terms', sub: 'The academic calendar. Exactly one year and one term are active at a time.',
        actions: el('button', { class: 'btn', onclick: () => yearModal(null) }, icon('plus'), 'New year') }),
      el('div', { class: 'stack' }, ...notes, all.length ? yearsCard() : ui.empty({ icon: 'calendar-plus', title: 'No years yet', text: 'Create the first academic year.', action: el('button', { class: 'btn', onclick: () => yearModal(null) }, 'New year') }),
        sy ? termsCard(sy) : null, infoCard()));
  }

  ELF.pages['years-terms'] = { render(root){ host = root; draw(); } };
})();
