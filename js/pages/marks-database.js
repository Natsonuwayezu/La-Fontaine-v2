// Marks database: the markbook of one class, one subject and one term.
// Learners down the side, assessments across the top. Open marks are changed directly;
// a locked mark is changed by a request (teacher, administrator) or "Correct now" (super administrator).
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, opt = null, grid = null, box = null, seq = 0;
  const F = { year: null, term: null, cls: '', subject: '' };
  const KIND = { test: 'info', exam: 'ok', welcoming: 'warn' };
  const num = n => (n == null ? '' : String(Number(n)));
  const pct = (v, max) => (max > 0 ? Number(v) / Number(max) * 100 : null);
  const fmtD = d => (d ? ELF.utils.fmtDate(d) : '');
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const p1 = x => (x == null ? '—' : x.toFixed(1) + '%');

  const classes = () => { const m = new Map(); opt.pairs.forEach(p => m.set(p.class_id, p)); return [...m.values()]; };
  const subjectsOf = c => opt.pairs.filter(p => String(p.class_id) === String(c));

  async function loadOptions(){
    opt = await rpc('_assess_options', { p_year: F.year });
    F.year = opt.year.id;
    if (!opt.terms.some(t => t.id === F.term)) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; F.term = t ? t.id : null; }
    if (!classes().some(c => String(c.class_id) === String(F.cls))) { F.cls = classes()[0] ? String(classes()[0].class_id) : ''; F.subject = ''; }
    const subs = F.cls ? subjectsOf(F.cls) : [];
    if (!subs.some(s => String(s.subject_id) === String(F.subject))) F.subject = subs[0] ? String(subs[0].subject_id) : '';
  }

  async function loadGrid(){
    const my = ++seq;
    if (!F.term || !F.cls || !F.subject) { grid = null; drawGrid(); return; }
    box.replaceChildren(ui.skeleton(6));
    try {
      const g = await rpc('_marks_grid', { p_year: F.year, p_term: F.term, p_class: Number(F.cls), p_subject: Number(F.subject) });
      if (my !== seq) return;
      grid = g; drawGrid();
    } catch (e) {
      if (my !== seq) return;
      box.replaceChildren(ui.alert('bad', 'The marks could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: loadGrid }, 'Try again'));
    }
  }

  function drawPage(){
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { F.year = Number(e.target.value); F.term = null; F.cls = F.subject = ''; await loadOptions(); drawPage(); loadGrid(); } },
      opt.years.map(y => el('option', { value: y.id, selected: y.id === F.year }, y.name + (y.active ? ' · now' : ''))));
    const head = ELF.shell.pageHead({ title: 'Marks database', sub: 'Every mark of a class and subject in one table. Open a mark to correct it.', actions: el('div', { class: 'row' }, years, el('button', { class: 'btn btn--soft', id: 'md-export', onclick: exportCsv }, icon('file-arrow-down'), 'Export')) });
    const terms = el('div', { class: 'stu-chips' }, opt.terms.map(t => el('button', { type: 'button', class: 'chip' + (F.term === t.id ? ' is-on' : ''), title: t.reason || '', onclick: () => { F.term = t.id; drawPage(); loadGrid(); } },
      t.name, t.status === 'active' ? el('span', { class: 'chip__n' }, 'now') : t.locked ? icon('lock') : null)));
    const cls = el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = e.target.value; F.subject = ''; const s = subjectsOf(F.cls)[0]; F.subject = s ? String(s.subject_id) : ''; drawPage(); loadGrid(); } },
      classes().map(c => el('option', { value: c.class_id, selected: String(c.class_id) === F.cls }, c.class_name)));
    const sub = el('select', { class: 'select', 'aria-label': 'Subject', onchange: e => { F.subject = e.target.value; loadGrid(); } },
      subjectsOf(F.cls).map(s => el('option', { value: s.subject_id, selected: String(s.subject_id) === F.subject }, s.subject_name)));
    box = el('div', { class: 'md-box' }, ui.skeleton(5));
    host.replaceChildren(head, el('div', { class: 'card' }, el('div', { class: 'card__body stu-top' }, terms, el('div', { class: 'md-filters' }, cls, sub))), box);
  }

  /* ─────────── the numbers (only saved marks; absent and missing never count as zero) ─────────── */
  const counted = a => a.kind !== 'welcoming';   // Welcoming Tests have their own report
  function learnerAvg(l){
    const v = grid.assessments.filter(counted).map(a => { const c = l.cells[a.id]; return c && c.s === 'present' && c.v != null ? pct(c.v, a.max) : null; }).filter(x => x != null);
    return mean(v);
  }
  function columnAvg(a){
    const v = grid.learners.map(l => { const c = l.cells[a.id]; return c && c.s === 'present' && c.v != null ? pct(c.v, a.max) : null; }).filter(x => x != null);
    return { avg: mean(v), n: v.length };
  }

  function cellEl(l, a){
    const c = l.cells[a.id], key = a.id + ':' + l.student_id, wait = grid.pending.includes(key);
    let txt, cls = 'md-cell';
    if (!c && !l.in_class) return el('span', { class: 'md-cell is-none', title: 'Not in this class' }, '–');
    if (!c) { txt = '–'; cls += ' is-none'; }
    else if (c.s === 'absent') { txt = 'Abs'; cls += ' is-off'; }
    else if (c.s === 'excused') { txt = 'Exc'; cls += ' is-off'; }
    else { txt = num(c.v); if (pct(c.v, a.max) < 50) cls += ' is-low'; }
    if (wait) cls += ' is-wait';
    return el('button', { type: 'button', class: cls, 'aria-label': `${l.name}, ${a.title}: ${txt}`, onclick: () => editCell(l, a) }, txt, wait ? icon('clock') : null);
  }

  function drawGrid(){
    if (!grid) { box.replaceChildren(ui.empty({ icon: 'table', title: 'Nothing to show yet', text: classes().length ? 'Choose a class and a subject.' : 'You have no class or subject assigned for this year.' })); return; }
    const A = grid.assessments, L = grid.learners;
    if (!A.length) { box.replaceChildren(ui.empty({ icon: 'clipboard-list', title: 'No assessment yet', text: `${grid.subject_name} has no test or exam in ${grid.term_name} for ${grid.class_name}.`, action: grid.role === 'admin' ? null : el('a', { class: 'btn', href: '#/assessments' }, 'Go to Assessments') })); return; }
    const avgs = L.map(learnerAvg), classAvg = mean(avgs.filter(x => x != null));
    const lockedN = A.filter(a => a.lock_reason).length;
    const stats = el('div', { class: 'md-stats' },
      el('div', {}, el('b', {}, String(L.length)), el('span', {}, 'learners')), el('div', {}, el('b', {}, String(A.length)), el('span', {}, 'assessments')),
      el('div', {}, el('b', {}, p1(classAvg)), el('span', {}, 'class average')), el('div', {}, el('b', {}, String(lockedN)), el('span', {}, 'locked')));
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'),
      ...A.map(a => el('th', { class: 'md-col' }, el('div', { class: 'md-h' }, ui.badge(a.type_name, KIND[a.kind]), el('b', {}, a.title), el('span', { class: 'faint small' }, [fmtD(a.held_on), '/' + num(a.max)].filter(Boolean).join(' · ')), a.lock_reason ? el('span', { class: 'md-lock', title: a.lock_reason }, icon('lock')) : null))),
      el('th', { class: 'md-col' }, 'Average'));
    const body = L.map((l, i) => el('tr', { class: l.student_status && l.student_status !== 'Active' ? 'is-off' : '' },
      el('td', { class: 'md-sticky' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code + (l.student_status && l.student_status !== 'Active' ? ' · ' + l.student_status : '')))),
      ...A.map(a => el('td', { 'data-label': a.title + ' (/' + num(a.max) + ')' }, cellEl(l, a))),
      el('td', { class: 'md-avg' + (avgs[i] != null && avgs[i] < 50 ? ' is-low' : ''), 'data-label': 'Average' }, p1(avgs[i]))));
    const foot = el('tr', { class: 'md-foot' }, el('td', { class: 'md-sticky' }, 'Class average'),
      ...A.map(a => { const c = columnAvg(a); return el('td', { 'data-label': a.title }, el('b', {}, p1(c.avg)), el('span', { class: 'faint small' }, `${c.n} of ${L.length}`)); }), el('td', {}, el('b', {}, p1(classAvg))));
    const wel = A.some(a => !counted(a));
    box.replaceChildren(stats,
      el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, head), el('tbody', {}, ...body), el('tfoot', {}, foot))),
      el('p', { class: 'faint small md-note' }, 'Averages use only saved marks. Absent and missing marks are not counted as zero. Red means under 50% of that test’s maximum.' + (wel ? ' Welcoming Tests are left out of the average.' : '')));
  }

  /* ─────────── one mark ─────────── */
  function editCell(l, a){
    const c = l.cells[a.id], key = a.id + ':' + l.student_id, wait = grid.pending.includes(key);
    const role = grid.role, locked = !!a.lock_reason;
    const direct = !locked && a.can_enter;                  // open and mine: change it now
    const status = el('select', { class: 'select', 'aria-label': 'Status' }, [['present', 'Present'], ['absent', 'Absent'], ['excused', 'Excused']].map(([v, t]) => el('option', { value: v, selected: (c ? c.s : 'present') === v }, t)));
    const score = ui.field({ label: 'Mark (out of ' + num(a.max) + ')', type: 'text', value: c && c.v != null ? num(c.v) : '', placeholder: 'Type the mark' });
    score.input.setAttribute('inputmode', 'decimal');
    const reason = ui.field({ label: role === 'super_admin' ? 'Why is this correction needed? (kept in the audit log)' : 'Why is this correction needed?', type: 'textarea', placeholder: 'For example: the teacher added the marks up wrongly' });
    const syncScore = () => { score.wrap.style.display = status.value === 'present' ? '' : 'none'; };
    status.addEventListener('change', syncScore); syncScore();
    const read = () => {
      const st = status.value; let v = null;
      if (st === 'present') {
        const t = score.input.value.trim().replace(',', '.');
        if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return { err: 'Type a number for the mark.' };
        v = Number(t); if (v > Number(a.max)) return { err: 'The mark cannot be more than ' + num(a.max) + '.' };
      }
      return { st, v };
    };
    const notes = [];
    if (wait) notes.push(ui.alert('info', 'A correction is waiting', 'A change for this mark was already sent and waits for the super administrator.'));
    else if (locked && role === 'admin') notes.push(ui.alert('warn', 'This mark is locked', a.lock_reason + ' Your request goes to the super administrator.'));
    else if (locked && role === 'teacher') notes.push(ui.alert('warn', 'This mark is locked', a.lock_reason + ' Your request goes to the super administrator.'));
    else if (locked) notes.push(ui.alert('warn', 'This mark is locked', a.lock_reason + ' You can still correct it now. Your reason is written to the audit log.'));
    else if (!a.can_enter) notes.push(ui.alert('info', 'Open assessment', 'Only the subject teacher changes marks while the assessment is open. Ask the teacher.'));
    const body = el('div', { class: 'stack' },
      el('div', { class: 'md-who' }, el('b', {}, l.name), el('span', { class: 'faint small' }, `${a.title} · ${a.type_name} · out of ${num(a.max)}`)),
      ...notes,
      !wait && (a.can_enter || locked) ? el('div', { class: 'stack' }, el('label', { class: 'field' }, el('span', { class: 'field__label' }, 'Status'), status), score.wrap, locked ? reason.wrap : null) : null);
    const go = async (e) => {
      const r = read(); if (r.err) { ui.toast(r.err, 'warn'); return false; }
      let res;
      if (direct) res = await ui.act(e.currentTarget, () => rpc('_marks_save', { p_assessment: a.id, p_rows: [{ student_id: l.student_id, status: r.st, score: r.v == null ? null : String(r.v) }] }), 'Mark saved.');
      else if (role === 'super_admin') res = await ui.act(e.currentTarget, () => rpc('_marks_correct', { p_assessment: a.id, p_student: l.student_id, p_status: r.st, p_score: r.v, p_reason: reason.value() }), 'Mark corrected and recorded.');
      else res = await ui.act(e.currentTarget, () => rpc('_marks_ask_change', { p_assessment: a.id, p_student: l.student_id, p_status: r.st, p_score: r.v, p_reason: reason.value() }), 'Sent. The super administrator will review it.');
      if (!res) return false;
      loadGrid();
    };
    const label = direct ? 'Save' : role === 'super_admin' ? 'Correct now' : 'Send for approval';
    const canAct = !wait && (direct || locked);
    ui.modal({ title: 'Mark', body, actions: canAct ? [{ label: 'Cancel', kind: 'ghost' }, { label, onclick: go }] : [{ label: 'Close', kind: 'ghost' }] });
  }

  /* ─────────── export ─────────── */
  function exportCsv(){
    if (!grid || !grid.assessments.length) { ui.toast('There is nothing to export yet.', 'warn'); return; }
    const safe = v => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const A = grid.assessments;
    const rows = [['Code', 'Learner', ...A.map(a => `${a.title} (${a.type_name}, /${num(a.max)})`), 'Average %']];
    grid.learners.forEach(l => { const av = learnerAvg(l); rows.push([l.code, l.name, ...A.map(a => { const c = l.cells[a.id]; return !c ? '' : c.s === 'present' ? num(c.v) : c.s === 'absent' ? 'ABS' : 'EXC'; }), av == null ? '' : av.toFixed(1)]); });
    const blob = new Blob(['﻿' + rows.map(r => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `marks-${grid.class_name}-${grid.subject_name}-${grid.term_name}.csv`.replace(/\s+/g, '-') });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  ELF.pages['marks-database'] = {
    async render(root){
      host = root; host.replaceChildren(ui.skeleton(6));
      try { await loadOptions(); } catch (e) { host.replaceChildren(ui.alert('bad', 'This page could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['marks-database'].render(root) }, 'Try again')); return; }
      drawPage(); loadGrid();
    }
  };
})();
