// Marks entry: pick an assessment, then type the marks. Built for a phone: big number boxes, Enter moves to the next learner,
// every change saves by itself a moment after you stop typing. "A" marks a learner absent.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, token = 0;
  const num = n => (n == null ? '' : String(Number(n)));
  const val = x => Number(String(x).replace(',', '.'));   // a mark may be typed with a comma
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const queryId = () => { const m = /[?&]a=(\d+)/.exec(location.hash); return m ? Number(m[1]) : null; };
  const goList = () => { location.hash = '#/marks-entry'; };

  /* ─────────── 1. choose an assessment ─────────── */
  async function chooser(){
    const my = ++token;
    host.replaceChildren(ui.skeleton(4));
    const opt = await rpc('_assess_options', { p_year: null });
    const term = opt.terms.find(t => t.status === 'active') || opt.terms[opt.terms.length - 1];
    const rows = await rpc('_assess_list', { p_year: opt.year.id, p_term: term ? term.id : null, p_class: null, p_subject: null, p_type: null });
    if (my !== token) return;
    let only = '';
    const mine = rows.filter(a => a.can_enter);
    const classesIn = [...new Map(mine.map(a => [a.class_id, a.class_name])).entries()];
    const box = el('div', { class: 'stack' });
    const draw = () => {
      const list = mine.filter(a => !only || String(a.class_id) === only).sort((a, b) => (a.is_locked - b.is_locked) || ((a.entered / (a.total || 1)) - (b.entered / (b.total || 1))));
      box.replaceChildren(...(list.length ? list.map(a => {
        const pct = a.total ? Math.round(a.entered / a.total * 100) : 0;
        return el('button', { type: 'button', class: 'card as-pick', onclick: () => { location.hash = '#/marks-entry?a=' + a.id; } },
          el('div', { class: 'as-pick__main' }, el('b', {}, a.title), el('span', { class: 'faint small' }, `${a.class_name} · ${a.subject_name} · out of ${num(a.max_score)}`)),
          el('div', { class: 'as-pick__side' }, a.is_locked ? ui.badge('Locked', 'warn') : ui.badge(a.entered + ' / ' + a.total, pct >= 100 ? 'ok' : null), icon('chevron-right')));
      }) : [ui.empty({ icon: 'pen-to-square', title: 'Nothing to enter', text: mine.length ? 'No assessment in this class.' : 'Create an assessment first. It then appears here.',
        action: el('a', { class: 'btn', href: '#/assessments' }, 'Go to Assessments') })]));
    };
    host.replaceChildren(ELF.shell.pageHead({ title: 'Marks entry', sub: term ? `${term.name} · ${opt.year.name}. Choose the test to enter.` : opt.year.name, actions: el('a', { class: 'btn btn--soft', href: '#/assessments' }, icon('plus'), 'New assessment') }),
      classesIn.length > 1 ? el('div', { class: 'stu-chips' }, [['', 'All classes'], ...classesIn.map(([id, n]) => [String(id), n])].map(([v, l]) => el('button', { type: 'button', class: 'chip' + (only === v ? ' is-on' : ''), onclick: () => { only = v; document.querySelectorAll('.stu-chips .chip').forEach(c => c.classList.toggle('is-on', c.textContent === l)); draw(); } }, l))) : null, box);
    draw();
  }

  /* ─────────── 2. the sheet ─────────── */
  async function sheet(id){
    const my = ++token;
    host.replaceChildren(ui.skeleton(6));
    let d = await rpc('_marks_sheet', { p_assessment: id });
    if (my !== token) return;
    const A = d.assessment, max = Number(A.max_score);
    let editable = !!d.can_enter;
    const S = new Map();       // student_id -> { status, score(string), dirty, err, saving }
    d.learners.forEach(l => S.set(l.student_id, { status: l.mark_status || 'present', score: l.score == null ? '' : num(l.score), dirty: false, err: '', saving: false, base: l.score == null && !l.mark_status ? 'none' : 'saved' }));
    let timer = null, inflight = false, status = el('span', { class: 'mk-state' });
    const rowEls = new Map(), inputs = [];

    const stats = () => { const v = [...S.values()].filter(s => s.status === 'present' && s.score !== '' && !s.err).map(s => val(s.score)); const entered = [...S.values()].filter(s => (s.status === 'present' && s.score !== '') || s.status !== 'present').length;
      return { entered, total: S.size, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, hi: v.length ? Math.max(...v) : null, lo: v.length ? Math.min(...v) : null }; };
    const bar = el('div', { class: 'mk-bar' }), prog = el('div', { class: 'as-prog' }, el('span', {}));
    function paintBar(){
      const s = stats(); const pct = s.total ? Math.round(s.entered / s.total * 100) : 0;
      prog.firstChild.style.width = pct + '%'; prog.firstChild.className = pct >= 100 ? 'is-done' : '';
      bar.replaceChildren(el('div', { class: 'mk-bar__nums' }, el('b', {}, `${s.entered} of ${s.total}`), el('span', { class: 'faint small' }, s.avg == null ? 'entered' : `entered · average ${(s.avg / max * 100).toFixed(1)}% · high ${num(s.hi)} · low ${num(s.lo)}`)), status);
    }
    function setState(kind, text){ status.className = 'mk-state is-' + kind; status.replaceChildren(kind === 'saving' ? icon('spinner') : kind === 'ok' ? icon('circle-check') : kind === 'bad' ? icon('circle-exclamation') : '', text || ''); }
    function paintRow(sid){
      const s = S.get(sid), r = rowEls.get(sid); if (!r) return;
      r.row.classList.toggle('is-absent', s.status !== 'present'); r.row.classList.toggle('is-bad', !!s.err); r.row.classList.toggle('is-dirty', s.dirty);
      r.pct.textContent = s.status !== 'present' ? (s.status === 'absent' ? 'Absent' : 'Excused') : (s.score !== '' && !s.err ? (val(s.score) / max * 100).toFixed(0) + '%' : '');
      r.note.textContent = s.err || ''; r.abs.classList.toggle('is-on', s.status !== 'present'); r.abs.setAttribute('aria-pressed', String(s.status !== 'present'));
      r.input.disabled = !editable || s.status !== 'present';
    }
    function check(s){
      s.err = '';
      if (s.status !== 'present' || s.score === '') return;
      if (!/^\d{1,4}([.,]\d{1,2})?$/.test(s.score)) { s.err = 'Type a number'; return; }
      if (Number(s.score.replace(',', '.')) > max) s.err = 'More than ' + num(max);
    }
    async function flush(){
      clearTimeout(timer); if (inflight) { timer = setTimeout(flush, 400); return; }
      const todo = [...S.entries()].filter(([, s]) => s.dirty && !s.err);
      if (!todo.length) { if (![...S.values()].some(s => s.err)) setState('ok', 'All saved'); return; }
      inflight = true; setState('saving', 'Saving…'); todo.forEach(([, s]) => { s.saving = true; });
      const sent = todo.map(([sid, s]) => ({ sid, status: s.status, score: s.score, snap: s.status + '|' + s.score }));
      try {
        await rpc('_marks_save', { p_assessment: id, p_rows: sent.map(x => ({ student_id: x.sid, status: x.status, score: x.status === 'present' ? x.score.replace(',', '.') : null })) });
        sent.forEach(x => { const s = S.get(x.sid); s.saving = false; if (s.status + '|' + s.score === x.snap) { s.dirty = false; s.base = 'saved'; } paintRow(x.sid); });
        setState('ok', S.size && [...S.values()].some(s => s.dirty) ? 'Saving…' : 'All saved ✓'); paintBar();
        if ([...S.values()].some(s => s.dirty && !s.err)) timer = setTimeout(flush, 300);
      } catch (e) {
        sent.forEach(x => { S.get(x.sid).saving = false; });
        const locked = e && e.message && /^LOCKED/.test(e.message);
        if (locked) { editable = false; S.forEach((_, sid) => paintRow(sid)); }
        setState('bad', locked ? 'Locked' : (e && e.network ? 'No connection. Will retry.' : 'Not saved'));
        ui.toast(ui.errText(e), 'bad');
        if (e && e.network && !locked) timer = setTimeout(flush, 4000);
      } finally { inflight = false; }
    }
    const later = () => { clearTimeout(timer); setState('saving', 'Typing…'); timer = setTimeout(flush, 700); };

    d.learners.forEach(l => {
      const s = S.get(l.student_id);
      const input = el('input', { class: 'mk-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', 'aria-label': 'Mark for ' + l.name, value: s.score, placeholder: '—' });
      input.addEventListener('input', () => { s.score = input.value.trim(); s.dirty = true; check(s); paintRow(l.student_id); paintBar(); if (!s.err) later(); else setState('bad', 'Check the highlighted mark'); });
      input.addEventListener('focus', () => input.select());
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const i = inputs.indexOf(input); for (let k = i + 1; k < inputs.length; k++) if (!inputs[k].disabled) { inputs[k].focus(); return; } input.blur(); flush(); } });
      input.addEventListener('blur', () => { if (s.dirty && !s.err) flush(); });
      inputs.push(input);
      const abs = el('button', { type: 'button', class: 'mk-abs', 'aria-label': 'Absent: ' + l.name, 'aria-pressed': 'false', title: 'Absent', onclick: () => {
        if (!editable) return; s.status = s.status === 'present' ? 'absent' : 'present'; if (s.status !== 'present') s.score = ''; input.value = s.score; s.dirty = true; check(s); paintRow(l.student_id); paintBar(); later(); if (s.status === 'present') input.focus(); } }, 'A');
      const pct = el('span', { class: 'mk-pct' }), note = el('span', { class: 'mk-note' });
      const away = l.student_status !== 'Active' ? ui.badge(l.student_status, 'warn') : !l.in_class ? ui.badge('Other class', 'info') : null;
      const row = el('div', { class: 'mk-row' }, el('span', { class: 'avatar avatar--sm' }, initials(l.name)),
        el('div', { class: 'mk-who' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code, away ? ' ' : '', away), note), pct, input, abs);
      rowEls.set(l.student_id, { row, input, abs, pct, note });
    });
    const back = el('a', { class: 'btn btn--ghost btn--sm', href: '#/marks-entry', onclick: e => { e.preventDefault(); flush().finally(goList); } }, icon('arrow-left'), 'All assessments');
    const lockBtn = editable && !A.is_locked ? el('button', { class: 'btn btn--soft btn--sm', onclick: async e => {
      if ([...S.values()].some(s => s.err)) { ui.toast('Fix the highlighted marks first.', 'warn'); return; }
      await flush(); const miss = S.size - stats().entered;
      if (!(await ui.confirm({ title: 'Lock this assessment?', message: (miss ? `${miss} learner${miss > 1 ? 's have' : ' has'} no mark yet. ` : '') + 'A locked assessment cannot be changed. Only the super administrator can unlock it.', confirmLabel: 'Lock' }))) return;
      if (await ui.act(e.currentTarget, () => rpc('_assess_set_lock', { p_id: id, p_lock: true }), 'Assessment locked.')) sheet(id); } }, icon('lock'), 'Lock when final') : null;
    host.replaceChildren(
      el('div', { class: 'row mk-nav' }, back, lockBtn),
      el('div', { class: 'card' }, el('div', { class: 'card__body mk-head' },
        el('div', {}, el('h2', {}, A.title), el('div', { class: 'faint' }, `${A.class_name} · ${A.subject_name} · ${A.term_name}`)), el('div', { class: 'mk-max' }, el('span', { class: 'faint small' }, 'Out of'), el('b', {}, num(max))), prog)),
      !editable ? ui.alert(A.is_locked ? 'warn' : 'info', d.lock_reason ? 'You cannot change these marks' : 'View only', d.lock_reason ? d.lock_reason + ' To correct a mark, send a request for approval.' : 'Only the teacher of this class and subject enters the marks.') : null,
      d.learners.length ? el('div', { class: 'card mk-sheet' }, el('div', { class: 'mk-legend faint small' }, editable ? 'Type the mark. Press Enter for the next learner. Tap A if the learner was absent.' : 'Marks as entered.'), ...[...rowEls.values()].map(r => r.row))
        : ui.empty({ icon: 'user-graduate', title: 'No learners in this class', text: 'Add learners to the class on the Students page first.' }),
      bar);
    S.forEach((_, sid) => paintRow(sid)); paintBar(); setState(editable ? 'ok' : 'idle', editable ? 'All saved ✓' : '');
    const first = inputs.find(i => !i.disabled && !i.value); if (editable && first && !matchMedia('(pointer:coarse)').matches) first.focus();
  }

  ELF.pages['marks-entry'] = { async render(root){
    host = root;
    try { const id = queryId(); if (id) await sheet(id); else await chooser(); }
    catch (e) { host.replaceChildren(ui.alert('bad', 'Marks entry could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['marks-entry'].render(root) }, 'Try again')); }
  } };
})();
