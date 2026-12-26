// Classes, subjects and report profiles (super administrator).
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  let host = null, yearId = null, tab = 'classes', group = 'upper', showArchived = false;

  const D = () => ELF.state.data;
  const years = () => [...(D().years || [])].sort((a, b) => b.name.localeCompare(a.name));
  const year = () => (D().years || []).find(y => y.id === yearId);
  const locked = () => !!(year() && year().is_locked);
  const GROUPS = [{ id: 'nursery', label: 'Nursery' }, { id: 'lower', label: 'Lower primary (P1–P3)' }, { id: 'upper', label: 'Upper primary (P4–P6)' }];
  const groupLabel = g => (GROUPS.find(x => x.id === g) || {}).label || '—';
  const subj = id => (D().subjects || []).find(s => s.id === id);
  const num = v => (v === '' || v == null ? null : Number(v));
  const fmt = n => n == null ? '—' : String(Number(n));
  const teachers = () => (D().users || []).filter(u => u.is_active && ['teacher', 'super_admin'].includes(u.role));
  const userName = id => { const u = (D().users || []).find(x => x.id === id); return u ? u.name : null; };
  const sortBy = (a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.id - b.id;

  async function reload(){ await ELF.state.refresh('classes', 'subjects'); draw(); }
  const saved = rows => ({ ok: Array.isArray(rows) && rows.length > 0, error: 'Nothing was saved. Check that you are signed in as the super administrator.' });
  async function direct(btn, fn, okMsg){ const r = await ui.act(btn, async () => saved(await fn()), okMsg); if (!r) return false; reload().catch(e => ui.toast(ui.errText(e), 'bad')); return true; }
  async function rpc(btn, fn, args, okMsg){ const r = await ui.act(btn, () => ELF.api.rpc(fn, args), okMsg); if (!r) return false; reload().catch(e => ui.toast(ui.errText(e), 'bad')); return true; }
  const btn = (label, kind, fn, ic, extra = {}) => el('button', { class: `btn btn--sm btn--${kind}`, ...extra, onclick: e => fn(e.currentTarget) }, ic ? icon(ic) : null, label);

  /* ───── classes ───── */
  function classModal(c){
    const cy = c && (D().class_years || []).find(x => x.class_id === c.id && x.year_id === yearId);
    const y = year(), yearLocked = locked();
    const code = ui.field({ label: 'Code', value: c ? c.code : '', placeholder: 'P5', hint: 'Short and unique.' });
    const name = ui.field({ label: 'Name', value: c ? c.name : '', placeholder: 'PRIMARY 5' });
    const level = ui.field({ label: 'Level', type: 'select', value: c ? c.level : 'Primary', options: [{ value: 'Nursery', label: 'Nursery' }, { value: 'Primary', label: 'Primary' }] });
    const sort = ui.field({ label: 'Order in lists', type: 'number', value: c ? c.sort_order : (Math.max(0, ...(D().classes || []).map(x => x.sort_order || 0)) + 1), min: 0 });
    const cap = ui.field({ label: 'Capacity', type: 'number', value: c ? c.capacity : '', min: 0, hint: 'Over capacity is a warning, never a block.' });
    const disp = ui.field({ label: 'Name printed on reports', value: cy ? cy.display_name : '', placeholder: 'Same as the name', hint: 'For example MATERNELLE 1 for NURSERY 1.' });
    const grp = ui.field({ label: 'Report group', type: 'select', value: cy ? cy.report_group : (c && c.level === 'Nursery' ? 'nursery' : 'lower'), options: GROUPS.map(g => ({ value: g.id, label: g.label })) });
    const tch = ui.field({ label: 'Class teacher', type: 'select', value: cy ? cy.teacher_id : '', options: [{ value: '', label: '(not set)' }, ...teachers().map(u => ({ value: u.id, label: u.name }))] });
    level.input.addEventListener('change', () => { if (!cy) grp.input.value = level.value() === 'Nursery' ? 'nursery' : 'lower'; });
    const yearPart = yearLocked
      ? ui.alert('warn', y.name + ' is closed', 'The class itself can be edited, but its details for this year cannot.')
      : el('div', {}, el('h4', { style: { margin: '6px 0 10px' } }, 'In ' + (y ? y.name : '—')), disp.wrap, grp.wrap, tch.wrap);
    ui.modal({ title: c ? 'Edit ' + c.name : 'Add class', wide: true, body: el('div', {}, el('div', { class: 'grid grid--2' }, code.wrap, name.wrap, level.wrap, sort.wrap), cap.wrap, yearPart),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save class', onclick: e => rpc(e.currentTarget, '_save_class', {
        p_id: c ? c.id : null, p_code: code.value(), p_name: name.value(), p_level: level.value(), p_sort: num(sort.value()), p_capacity: num(cap.value()),
        p_year: yearLocked ? null : yearId, p_display: yearLocked ? null : disp.value(), p_group: yearLocked ? null : grp.value(), p_teacher: yearLocked ? null : num(tch.value()) }, 'Class saved.') }] });
  }

  function classesTab(){
    const all = [...(D().classes || [])].sort(sortBy); const shown = all.filter(c => showArchived || c.is_active);
    const cys = (D().class_years || []).filter(x => x.year_id === yearId);
    const parts = [];
    if (!cys.length && all.length && !locked()) {
      const src = years().find(y => y.id !== yearId && (D().class_years || []).some(x => x.year_id === y.id));
      parts.push(el('div', { class: 'alert alert--info' }, icon('circle-info'), el('div', { class: 'alert__body' }, el('strong', {}, `No classes are set up for ${year().name} yet.`),
        src ? el('div', {}, `Copy the class names and report groups from ${src.name}. Teachers stay empty. `, btn('Copy from ' + src.name, 'soft', b => rpc(b, '_copy_class_years', { p_from: src.id, p_to: yearId }, 'Classes copied.'), 'copy')) : 'Use "Edit" on a class to add it to this year.')));
    }
    const rows = shown.map(c => {
      const cy = cys.find(x => x.class_id === c.id);
      return el('tr', { class: c.is_active ? '' : 'row-muted' },
        el('td', {}, el('b', {}, cy ? cy.display_name : c.name), el('div', { class: 'faint small' }, c.code + (cy && cy.display_name !== c.name ? ' · ' + c.name : ''))),
        el('td', {}, c.level), el('td', {}, cy ? groupLabel(cy.report_group) : el('span', { class: 'faint' }, 'Not in ' + year().name)),
        el('td', { class: 'num' }, c.capacity ?? '—'), el('td', { class: 'num faint', title: 'Shown once the students page exists' }, '—'),
        el('td', {}, cy ? (userName(cy.teacher_id) || el('span', { class: 'faint' }, '(not set)')) : el('span', { class: 'faint' }, '—')),
        el('td', {}, c.is_active ? ui.badge('Active', 'ok') : ui.badge('Archived')),
        el('td', {}, el('div', { class: 'actions-cell' }, btn(cy ? 'Edit' : 'Add to year', 'ghost', () => classModal(c), cy ? 'pen' : 'plus'),
          c.is_active ? btn('Archive', 'ghost', async b => { if (await ui.confirm({ title: 'Archive ' + c.name + '?', message: 'It stops appearing in new lists. Its history and marks stay. You can restore it later.', confirmLabel: 'Archive', danger: true }))
            await direct(b, () => ELF.api.update('_classes', 'id=eq.' + c.id, { is_active: false }), c.name + ' archived.'); }, 'box-archive')
          : btn('Restore', 'ghost', b => direct(b, () => ELF.api.update('_classes', 'id=eq.' + c.id, { is_active: true }), c.name + ' restored.'), 'rotate-left'))));
    });
    parts.push(el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, `Classes · ${year().name}`),
      el('label', { class: 'row small muted' }, el('span', { class: 'switch' }, (() => { const i = el('input', { type: 'checkbox', onchange: e => { showArchived = e.target.checked; draw(); } }); i.checked = showArchived; return i; })(), el('span')), 'Show archived')),
      el('div', { class: 'card__body' }, shown.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ['Class', 'Level', 'Report group', 'Capacity', 'Learners', 'Class teacher', 'State', ''].map(h => el('th', {}, h)))), el('tbody', {}, rows)))
        : ui.empty({ icon: 'school', title: 'No classes yet', text: 'Add the first class.' }))));
    return el('div', { class: 'stack' }, parts);
  }

  /* ───── subjects ───── */
  function subjectModal(s){
    const code = ui.field({ label: 'Code', value: s ? s.code : '', placeholder: 'MATH' });
    const name = ui.field({ label: 'Name', value: s ? s.name : '', placeholder: 'Mathematics' });
    const level = ui.field({ label: 'Level', type: 'select', value: s ? s.level : 'Primary', options: [{ value: 'Nursery', label: 'Nursery' }, { value: 'Primary', label: 'Primary' }, { value: '', label: 'Both' }] });
    const sort = ui.field({ label: 'Order in lists', type: 'number', value: s ? s.sort_order : (Math.max(0, ...(D().subjects || []).map(x => x.sort_order || 0)) + 1), min: 0 });
    ui.modal({ title: s ? 'Edit ' + s.name : 'Add subject', body: el('div', {}, el('div', { class: 'grid grid--2' }, code.wrap, name.wrap, level.wrap, sort.wrap)),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save subject', onclick: e => {
        const row = { code: code.value().trim().toUpperCase(), name: name.value().trim(), level: level.value() || null, sort_order: num(sort.value()) };
        if (!row.code || !row.name) { ui.toast('Give the subject a code and a name.', 'warn'); return false; }
        return direct(e.currentTarget, () => s ? ELF.api.update('_subjects', 'id=eq.' + s.id, row) : ELF.api.insert('_subjects', [row]), 'Subject saved.'); } }] });
  }

  function subjectsTab(){
    const profs = (D().subject_profiles || []).filter(p => p.year_id === yearId);
    const rows = [...(D().subjects || [])].sort(sortBy).filter(s => showArchived || s.is_active).map(s => {
      const used = profs.filter(p => (p.source_subject_ids || []).includes(s.id)).length;
      return el('tr', { class: s.is_active ? '' : 'row-muted' }, el('td', {}, el('b', {}, s.code)), el('td', {}, s.name), el('td', {}, s.level || 'Both'), el('td', { class: 'num' }, s.sort_order ?? '—'),
        el('td', { class: 'num' }, used || el('span', { class: 'faint' }, '0')), el('td', {}, s.is_active ? ui.badge('Active', 'ok') : ui.badge('Archived')),
        el('td', {}, el('div', { class: 'actions-cell' }, btn('Edit', 'ghost', () => subjectModal(s), 'pen'),
          s.is_active ? btn('Archive', 'ghost', async b => { if (await ui.confirm({ title: 'Archive ' + s.name + '?', message: used ? `It is used in ${used} report profile row(s) of ${year().name}. Those rows keep it.` : 'It stops appearing in lists.', confirmLabel: 'Archive', danger: true }))
            await direct(b, () => ELF.api.update('_subjects', 'id=eq.' + s.id, { is_active: false }), s.name + ' archived.'); }, 'box-archive')
          : btn('Restore', 'ghost', b => direct(b, () => ELF.api.update('_subjects', 'id=eq.' + s.id, { is_active: true }), s.name + ' restored.'), 'rotate-left'))));
    });
    return el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('h3', { class: 'card__title' }, 'Subjects'), el('span', { class: 'muted small' }, 'The base list. How each one is printed and marked is set in Report profiles.')),
      el('div', { class: 'card__body' }, rows.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, ['Code', 'Name', 'Level', 'Order', 'In profiles ' + year().name, 'State', ''].map(h => el('th', {}, h)))), el('tbody', {}, rows)))
        : ui.empty({ icon: 'book', title: 'No subjects yet', text: 'Add the first subject.' })));
  }

  /* ───── report profiles ───── */
  function profileModal(p, ask){
    const name = ui.field({ label: 'Printed name', value: p ? p.display_name : '', placeholder: 'Mathematics', hint: 'How the subject is named on report cards for this year.' });
    const chosen = new Set(p ? p.source_subject_ids || [] : []);
    const boxes = (D().subjects || []).filter(s => s.is_active || chosen.has(s.id)).sort(sortBy).map(s => {
      const cb = el('input', { type: 'checkbox', value: s.id }); cb.checked = chosen.has(s.id);
      return el('label', { class: 'row', style: { gap: '8px', padding: '4px 0' } }, cb, `${s.name}`, el('span', { class: 'faint small' }, s.level || 'Both'));
    });
    const test = ui.field({ label: 'Test maximum', type: 'number', value: p ? p.test_max : '', min: 0, step: 'any' });
    const exam = ui.field({ label: 'Exam maximum', type: 'number', value: p ? p.exam_max : '', min: 0, step: 'any' });
    const mid = ui.field({ label: 'Midterm maximum', type: 'number', value: p ? p.midterm_max : '', min: 0, step: 'any', hint: 'Leave empty if there is no midterm mark.' });
    const core = ui.field({ type: 'switch', label: 'Core subject (appears on the midterm report)', value: p ? p.is_core : true });
    const why = ask ? ui.field({ label: 'Why is this change needed?', type: 'textarea', placeholder: 'For example: the maximum on the signed report card was different' }) : null;
    if (ask) boxes.forEach(b => b.querySelector('input').disabled = true);
    ui.modal({ title: ask ? 'Ask for a change · ' + p.display_name : p ? 'Edit ' + p.display_name : `Add row · ${groupLabel(group)}`, wide: true, body: el('div', {}, ask ? ui.alert('warn', year().name + ' is closed', 'Nothing is changed now. Your request goes to the super administrator, who sees the old and new values and decides.') : null, name.wrap,
      el('div', { class: 'field' }, el('label', {}, 'Subjects whose marks feed this row'), el('div', { style: { maxHeight: '170px', overflow: 'auto', border: '1px solid var(--border)', borderRadius: '8px', padding: '6px 12px' } }, boxes),
        el('span', { class: 'field__hint' }, 'Tick more than one to merge subjects into one printed row.')),
      el('div', { class: 'grid grid--3' }, test.wrap, exam.wrap, mid.wrap), core.wrap, why && why.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: ask ? 'Send for approval' : 'Save row', kit: 'send', onclick: async e => {
        const ids = boxes.map(b => b.querySelector('input')).filter(i => i.checked).map(i => Number(i.value));
        const row = { display_name: name.value().trim(), source_subject_ids: ids, test_max: num(test.value()), exam_max: num(exam.value()), midterm_max: num(mid.value()), is_core: core.value() };
        if (!row.display_name) { ui.toast('Give the row a printed name.', 'warn'); return false; }
        if (row.test_max == null || row.exam_max == null || row.test_max < 0 || row.exam_max < 0) { ui.toast('Test and exam maxima are required and cannot be negative.', 'warn'); return false; }
        if (ask) {
          const changes = {}; ['display_name', 'test_max', 'exam_max', 'midterm_max', 'is_core'].forEach(k => { if (row[k] !== p[k] && !(row[k] == null && p[k] == null) && Number(row[k]) !== Number(p[k]) || (k === 'display_name' && row[k] !== p[k]) || (k === 'is_core' && row[k] !== p[k])) changes[k] = row[k]; });
          if (!Object.keys(changes).length) { ui.toast('Nothing is different from the current row.', 'warn'); return false; }
          const sent = await ui.act(e.currentTarget, () => ELF.edits.send('_subject_profiles', p.id, changes, why.value()), 'Sent. The super administrator will review it.');
          return sent ? true : false;   // on an error the dialog stays open so nothing typed is lost
        }
        const rowsInGroup = (D().subject_profiles || []).filter(x => x.year_id === yearId && x.report_group === group);
        return direct(e.currentTarget, () => p ? ELF.api.update('_subject_profiles', 'id=eq.' + p.id, row)
          : ELF.api.insert('_subject_profiles', [{ ...row, year_id: yearId, report_group: group, sort_order: Math.max(0, ...rowsInGroup.map(x => x.sort_order)) + 1 }]), 'Row saved.'); } }] });
  }

  function copyProfilesModal(){
    const others = years().filter(y => y.id !== yearId);
    const count = id => (D().subject_profiles || []).filter(p => p.year_id === id).length;
    const src = ui.field({ label: 'Copy from', type: 'select', value: (others.find(y => count(y.id)) || others[0] || {}).id, options: others.map(y => ({ value: y.id, label: `${y.name} (${count(y.id)} rows)` })) });
    const rep = ui.field({ type: 'switch', label: `Replace the ${count(yearId)} existing row(s) of ${year().name}`, value: false, hint: count(yearId) ? '' : 'Nothing to replace.' });
    ui.modal({ title: 'Copy report profiles', body: el('div', {}, el('p', { class: 'muted' }, `Copies names, subjects and maxima into ${year().name}, for all three groups.`), src.wrap, rep.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Copy', onclick: e => rpc(e.currentTarget, '_copy_profiles', { p_from: Number(src.value()), p_to: yearId, p_replace: rep.value() }, 'Profiles copied.') }] });
  }

  function profilesTab(){
    const all = (D().subject_profiles || []).filter(p => p.year_id === yearId);
    const rowsG = all.filter(p => p.report_group === group).sort((a, b) => a.sort_order - b.sort_order);
    const classes = (D().class_years || []).filter(x => x.year_id === yearId && x.report_group === group).map(x => x.display_name);
    const L = locked();
    const termMax = rowsG.reduce((s, p) => s + Number(p.test_max) + Number(p.exam_max), 0);
    const midMax = rowsG.filter(p => p.is_core && p.midterm_max != null).reduce((s, p) => s + Number(p.midterm_max), 0);
    const body = rowsG.map((p, i) => el('tr', {},
      el('td', { class: 'num faint' }, i + 1), el('td', {}, el('b', {}, p.display_name)),
      el('td', { class: 'muted small' }, (p.source_subject_ids || []).map(id => (subj(id) || { name: '#' + id }).name).join(' + ') || '—'),
      el('td', { class: 'num' }, fmt(p.test_max)), el('td', { class: 'num' }, fmt(p.exam_max)), el('td', { class: 'num' }, fmt(Number(p.test_max) + Number(p.exam_max))), el('td', { class: 'num' }, fmt(p.midterm_max)),
      el('td', {}, p.is_core ? ui.badge('Core', 'ok') : ui.badge('Not on midterm')),
      el('td', {}, el('div', { class: 'actions-cell' },
        btn('', 'ghost', b => rpc(b, '_move_profile', { p_id: p.id, p_dir: -1 }), 'arrow-up', { disabled: L || i === 0, 'aria-label': 'Move up' }),
        btn('', 'ghost', b => rpc(b, '_move_profile', { p_id: p.id, p_dir: 1 }), 'arrow-down', { disabled: L || i === rowsG.length - 1, 'aria-label': 'Move down' }),
        L ? btn('Ask change', 'ghost', () => profileModal(p, true), 'paper-plane') : btn('Edit', 'ghost', () => profileModal(p), 'pen'),
        btn('', 'ghost', async b => { if (await ui.confirm({ title: `Remove “${p.display_name}”?`, message: `This row is removed from ${year().name}'s ${groupLabel(group)} report profile. The subject itself stays.`, confirmLabel: 'Remove', danger: true }))
          await direct(b, () => ELF.api.remove('_subject_profiles', 'id=eq.' + p.id), 'Row removed.'); }, 'trash', { disabled: L, 'aria-label': 'Remove' })))));
    const empty = ui.empty({ icon: 'table-list', title: `No ${groupLabel(group)} rows in ${year().name}`, text: 'Add rows one by one, or copy the whole profile from another year.',
      action: el('div', { class: 'row' }, btn('Add row', '', () => profileModal(null), 'plus', { disabled: L }), btn('Copy from another year', 'ghost', copyProfilesModal, 'copy', { disabled: L })) });
    return el('div', { class: 'stack' },
      ui.tabs(GROUPS.map(g => ({ id: g.id, label: g.label, count: all.filter(p => p.report_group === g.id).length })), group, id => { group = id; draw(); }),
      el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('div', {}, el('h3', { class: 'card__title' }, `${groupLabel(group)} · ${year().name}`),
        el('div', { class: 'muted small' }, classes.length ? 'Used by: ' + classes.join(', ') : 'No class uses this group yet.')),
        el('div', { class: 'row' }, btn('Copy from another year', 'ghost', copyProfilesModal, 'copy', { disabled: L }), btn('Add row', '', () => profileModal(null), 'plus', { disabled: L }))),
        el('div', { class: 'card__body' }, rowsG.length ? el('div', { class: 'stack' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
          el('thead', {}, el('tr', {}, ['#', 'Printed name', 'Subjects', 'Test', 'Exam', 'Term total', 'Midterm', 'On midterm', ''].map((h, k) => el('th', { class: k >= 3 && k <= 6 ? 'num' : '' }, h)))),
          el('tbody', {}, body), el('tfoot', {}, el('tr', {}, el('td', { colspan: 5, class: 'muted' }, 'Totals'), el('td', { class: 'num' }, el('b', {}, fmt(termMax))), el('td', { class: 'num' }, el('b', {}, fmt(midMax))), el('td', { colspan: 2 }))))),
          el('p', { class: 'muted small' }, 'Term total = test + exam of every row. Midterm total = the midterm maximum of the core rows.')) : empty)));
  }

  /* ───── page ───── */
  function draw(){
    const ys = years(); if (!ys.some(y => y.id === yearId)) yearId = (ys.find(y => y.is_active) || ys[0] || {}).id;
    if (!yearId) return host.replaceChildren(ELF.shell.pageHead({ title: 'Classes & subjects' }), ui.empty({ icon: 'calendar-plus', title: 'Create a year first', text: 'Classes and report profiles belong to an academic year.', action: el('a', { class: 'btn', href: '#/years-terms' }, 'Open Years & terms') }));
    const sel = ui.field({ label: 'Year', type: 'select', value: yearId, options: ys.map(y => ({ value: y.id, label: y.name + (y.is_active ? ' (active)' : y.is_locked ? ' (closed)' : '') })) });
    sel.input.addEventListener('change', () => { yearId = Number(sel.value()); draw(); });
    sel.wrap.style.margin = '0';
    const action = tab === 'classes' ? el('button', { class: 'btn', onclick: () => classModal(null) }, icon('plus'), 'Add class')
      : tab === 'subjects' ? el('button', { class: 'btn', onclick: () => subjectModal(null) }, icon('plus'), 'Add subject') : null;
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Classes & subjects', sub: 'Classes, the subject list, and how each report card is built. Per year, so an old report never changes.', actions: el('div', { class: 'toolbar' }, sel.wrap, action) }),
      el('div', { class: 'stack' }, locked() ? ui.alert('warn', year().name + ' is closed', 'Its classes and report profiles are read-only. Reopen the year in Years & terms to change them.') : null,
        ui.tabs([{ id: 'classes', label: 'Classes' }, { id: 'subjects', label: 'Subjects' }, { id: 'profiles', label: 'Report profiles' }], tab, id => { tab = id; draw(); }),
        tab === 'classes' ? classesTab() : tab === 'subjects' ? subjectsTab() : profilesTab()));
  }

  ELF.pages['classes-subjects'] = { render(root){ host = root; draw(); } };
})();
