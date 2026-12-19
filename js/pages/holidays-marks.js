// Holiday session: assessments and marks. A teacher marks only the subjects she is assigned.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { year: null }; let host = null, years = null;

  async function load(){
    try { put(host, D.skeleton()); const o = await rpc('_hs_options', { p_year: S.year }); S.year = o.year.id; years = o.years;
      const mine = await rpc('_hs_mine', { p_year: S.year }); list(o, mine); } catch (e) { put(host, D.failed(e, load)); }
  }
  function list(o, mine){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(S.year), options: years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); load(); };
    put(host, ELF.shell.pageHead({ title: 'Holiday session · Marks', sub: o.year.name }), el('div', { class: 'hs-top' }, ys.wrap),
      mine.length ? el('div', { class: 'hm-list' }, mine.map(m => block(m))) : ui.empty({ icon: 'sun', title: 'Nothing to mark', text: o.role === 'teacher' ? 'You are not assigned to a holiday-session subject this year.' : 'Create classes and subjects in Holiday session · Enrolment first.' }));
  }
  function block(m){
    return el('div', { class: 'card hm-block' }, el('div', { class: 'hm-block__h' }, el('div', {}, el('b', {}, m.subject), el('small', {}, ` · ${m.class} · ${m.learners} learners`)),
      ELF.state.user.role === 'admin' ? null : el('button', { class: 'btn btn--soft btn--sm', onclick: () => edit(m, null) }, icon('plus'), 'New assessment')),
      m.assessments.length ? el('div', { class: 'hm-as' }, m.assessments.map(a => el('div', { class: 'hm-a' }, el('div', {}, el('b', {}, a.name), el('small', {}, ` ${a.kind} · out of ${a.max}${a.date ? ' · ' + new Date(a.date + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}`)),
        el('div', { class: 'hm-a__r' }, el('small', {}, `${a.entered}/${m.learners} entered`), a.locked ? ui.badge('Locked', 'warn') : null,
          el('button', { class: 'btn btn--primary btn--sm', onclick: () => sheet(a.id, m) }, a.locked || ELF.state.user.role === 'admin' ? 'View' : 'Enter marks'),
          a.locked || ELF.state.user.role === 'admin' ? null : el('button', { class: 'btn btn--ghost btn--sm', 'aria-label': 'Edit assessment', onclick: () => edit(m, a) }, icon('pen'))))))
        : el('p', { class: 'hs-hint' }, 'No assessments yet.'));
  }
  function edit(m, a){
    const n = ui.field({ label: 'Name', type: 'text', value: a ? a.name : '', placeholder: 'e.g. Week 1 test' });
    const k = ui.field({ label: 'Type', type: 'select', value: a ? a.kind : 'Test', options: ['Test', 'Quiz', 'Exam', 'Homework'].map(x => ({ value: x, label: x })) });
    const mx = ui.field({ label: 'Out of', type: 'number', value: a ? String(a.max) : '20' });
    const d = ui.field({ label: 'Date', type: 'date', value: a && a.date ? a.date : new Date().toISOString().slice(0, 10) });
    ui.modal({ title: a ? 'Edit assessment' : 'New assessment · ' + m.subject, body: el('div', { class: 'stack' }, n.wrap, k.wrap, mx.wrap, d.wrap), actions: [
      a ? { label: 'Delete', kind: 'ghost', close: false, onclick: async (e, api) => { const ok = await ui.confirm({ title: 'Delete ' + a.name + '?', message: 'Only possible while it has no marks.', confirmLabel: 'Delete', danger: true }); if (ok && await ui.act(null, () => rpc('_hs_assessment_delete', { p_id: a.id }), 'Deleted.') != null) { api.close(); load(); } return false; } } : { label: 'Cancel', kind: 'ghost' },
      { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => {
        const r = await ui.act(e.currentTarget, () => rpc('_hs_assessment_save', { p_id: a ? a.id : null, p_subject: m.subject_id, p_name: n.value(), p_kind: k.value(), p_max: Number(String(mx.value()).replace(',', '.')), p_date: d.value() || null }), 'Saved.');
        if (r != null) { api.close(); if (a) load(); else sheet(r, m); } return false; } }] });
  }
  async function sheet(id, m){
    put(host, D.skeleton());
    try {
      const s = await rpc('_hs_sheet', { p_assessment: id }); const rows = s.rows; const state = { avg: el('b', {}, '–'), done: el('b', {}, '0') };
      const calc = () => { const sc = rows.filter(r => r.status === 'present' && r.score != null).map(r => Number(r.score)); state.done.textContent = rows.filter(r => r.status).length + '/' + rows.length; state.avg.textContent = sc.length ? (100 * sc.reduce((a, b) => a + b, 0) / (sc.length * s.max)).toFixed(1) + '%' : '–'; };
      const inputs = [];
      const body = rows.map((r, i) => {
        const inp = el('input', { class: 'input hm-in', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Mark for ' + r.name, value: r.status === 'absent' ? '' : (r.score == null ? '' : String(Number(r.score))), disabled: !s.can_edit });
        const abs = el('button', { type: 'button', class: 'hm-abs' + (r.status === 'absent' ? ' is-on' : ''), title: 'Absent', 'aria-label': 'Absent', disabled: !s.can_edit }, 'A');
        const note = el('small', { class: 'hm-note' }); let timer = null;
        const save = async absent => {
          const raw = inp.value.trim().replace(',', '.'); const v = absent ? null : raw === '' ? null : Number(raw);
          if (!absent && raw !== '' && (!isFinite(v) || v < 0 || v > s.max)) { inp.classList.add('is-bad'); note.textContent = `0 to ${s.max}`; return; }
          inp.classList.remove('is-bad'); note.textContent = '…';
          try { await rpc('_hs_mark_save', { p_assessment: id, p_student: r.id, p_score: v, p_absent: !!absent }); r.score = v; r.status = absent ? 'absent' : v == null ? null : 'present'; note.textContent = '✓'; abs.classList.toggle('is-on', !!absent); if (absent) inp.value = ''; calc(); }
          catch (e) { note.textContent = ''; inp.classList.add('is-bad'); ui.toast(ui.errText(e), 'bad'); }
        };
        inp.oninput = () => { clearTimeout(timer); timer = setTimeout(() => save(false), 700); };
        inp.onblur = () => { clearTimeout(timer); if (inp.value.trim().replace(',', '.') !== (r.score == null ? '' : String(Number(r.score))) && r.status !== 'absent') save(false); };
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); save(false); (inputs[i + 1] || inp).focus(); } };
        abs.onclick = () => save(r.status !== 'absent');
        inputs.push(inp);
        return el('tr', {}, el('td', { class: 'md-sticky md-name' }, r.name), el('td', { class: 'hm-cell' }, inp, abs, note));
      });
      calc();
      put(host, el('div', { class: 'hs-bar' }, el('button', { class: 'btn btn--ghost', onclick: load }, icon('arrow-left'), 'Back'), el('h2', {}, `${s.subject} · ${s.name}`), el('small', {}, ` ${s.class} · out of ${s.max}`), el('span', { class: 'spacer' }),
        s.can_edit ? el('button', { class: 'btn btn--soft btn--sm', onclick: async () => { const ok = await ui.confirm({ title: 'Lock this assessment?', message: 'Marks cannot be changed after locking. Only the super administrator can unlock.', confirmLabel: 'Lock' }); if (ok && await ui.act(null, () => rpc('_hs_lock', { p_id: id, p_locked: true }), 'Locked.') != null) load(); } }, icon('lock'), 'Lock') : (ELF.state.user.role === 'super_admin' ? el('button', { class: 'btn btn--soft btn--sm', onclick: async () => { if (await ui.act(null, () => rpc('_hs_lock', { p_id: id, p_locked: false }), 'Unlocked.') != null) sheet(id, m); } }, 'Unlock') : ui.badge('Locked', 'warn'))),
        el('div', { class: 'hm-sum' }, el('span', {}, 'Entered ', state.done), el('span', {}, 'Average ', state.avg)),
        el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Mark'))), el('tbody', {}, body))));
      if (s.can_edit && inputs[0]) inputs[0].focus();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  ELF.pages['holidays-marks'] = { render(root){ host = root; load(); } };
})();
