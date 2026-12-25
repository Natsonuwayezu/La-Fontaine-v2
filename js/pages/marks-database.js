// Marks database: the markbook of one class, one subject and one term, to READ.
// Learners down the side (name on one line, fixed while you scroll), assessments across the top, then Total, Average and Rank.
// A mark is never changed here. To change one, open its assessment (the pen on the column) in Marks entry:
// an open assessment is edited by its teacher, a locked one by a correction request.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const G = () => ELF.gradekit;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, opt = null, grid = null, scale = null, box = null, seq = 0;
  const F = { year: null, term: null, cls: '', subject: '', sort: 'name' };
  const KIND = { test: 'info', exam: 'ok', welcoming: 'warn' };
  const num = n => (n == null ? '' : String(Number(n)));
  const pct = (v, max) => (max > 0 ? Number(v) / Number(max) * 100 : null);
  const fmtD = d => (d ? ELF.utils.fmtDate(d) : '');
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const p1 = x => (x == null ? '—' : x.toFixed(1) + '%');
  const counted = a => a.kind !== 'welcoming';   // Welcoming Tests have their own report

  const classes = () => { const m = new Map(); opt.pairs.forEach(p => m.set(p.class_id, p)); return [...m.values()]; };
  const subjectsOf = c => opt.pairs.filter(p => String(p.class_id) === String(c));

  async function loadOptions(){
    opt = await rpc('_assess_options', { p_year: null });
    if (!opt.terms.some(t => t.id === F.term)) { const t = ELF.state.pickTerm(opt.terms); F.term = t ? t.id : null; }
    if (!classes().some(c => String(c.class_id) === String(F.cls))) { F.cls = classes()[0] ? String(classes()[0].class_id) : ''; F.subject = ''; }
    const subs = F.cls ? subjectsOf(F.cls) : [];
    if (!subs.some(s => String(s.subject_id) === String(F.subject))) F.subject = subs[0] ? String(subs[0].subject_id) : '';
  }

  async function loadGrid(){
    const my = ++seq;
    if (!F.term || !F.cls || !F.subject) { grid = null; drawGrid(); return; }
    box.replaceChildren(ui.skeleton(6));
    try {
      const a = { p_year: null, p_term: F.term, p_class: Number(F.cls), p_subject: Number(F.subject) };
      const [g, prep] = await Promise.all([rpc('_marks_grid', a), rpc('_marks_prepare', a)]);
      if (my !== seq) return;
      grid = g; scale = G().prepare(prep.scale); drawGrid();
    } catch (e) {
      if (my !== seq) return;
      box.replaceChildren(ui.alert('bad', 'The marks could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: loadGrid }, 'Try again'));
    }
  }

  function drawPage(){
    const head = ELF.shell.pageHead({ title: 'Marks database', sub: 'Every mark of a class and subject in one table. To change a mark, open its assessment in Marks entry.', refresh: () => loadGrid() });
    const tb = ELF.tb;
    const bar = tb.bar(
      tb.field({ label: 'Term', value: F.term, options: opt.terms.map(t => [t.id, t.name + (t.status === 'active' ? ' · now' : t.locked ? ' · locked' : ''), false, t.reason || '']), onChange: v => { F.term = Number(v); drawPage(); loadGrid(); } }),
      tb.field({ label: 'Class', value: F.cls, wide: true, options: classes().map(c => [c.class_id, c.class_name]), onChange: v => { F.cls = v; const s = subjectsOf(F.cls)[0]; F.subject = s ? String(s.subject_id) : ''; drawPage(); loadGrid(); } }),
      tb.field({ label: 'Subject', value: F.subject, wide: true, options: subjectsOf(F.cls).map(s => [s.subject_id, s.subject_name]), onChange: v => { F.subject = v; loadGrid(); } }));
    box = el('div', { class: 'md-box' }, ui.skeleton(5));
    host.replaceChildren(head, bar, box);
  }

  /* ─────────── the numbers (only saved marks; absent and missing never count as zero) ─────────── */
  // sum / total possible / average, per learner, from the assessments that count; then the rank among learners who have at least one mark.
  function measure(){
    const A = grid.assessments.filter(counted);
    grid.learners.forEach(l => {
      let sum = 0, mx = 0; const ps = [];
      A.forEach(a => { const c = l.cells[a.id]; if (c && c.s === 'present' && c.v != null) { sum += Number(c.v); mx += Number(a.max); ps.push(pct(c.v, a.max)); } });
      l.m = { sum, mx, avg: mean(ps), n: ps.length, rank: null };
    });
    const ranked = grid.learners.filter(l => l.m.avg != null && (!l.student_status || l.student_status === 'Active')).sort((a, b) => b.m.avg - a.m.avg);
    ranked.forEach((l, i) => { l.m.rank = i > 0 && Math.abs(ranked[i - 1].m.avg - l.m.avg) < 1e-6 ? ranked[i - 1].m.rank : i + 1; });   // equal averages share a position
    grid.ranked = ranked.length;
  }
  function columnAvg(a){
    const v = grid.learners.map(l => { const c = l.cells[a.id]; return c && c.s === 'present' && c.v != null ? pct(c.v, a.max) : null; }).filter(x => x != null);
    return { avg: mean(v), n: v.length };
  }

  function cellEl(l, a){
    const c = l.cells[a.id], key = a.id + ':' + l.student_id, wait = grid.pending.includes(key);
    if (!c && !l.in_class) return el('span', { class: 'md-cell is-none', title: 'Not in this class' }, '–');
    let txt, cls = 'md-cell', g = null;
    if (!c) { txt = '–'; cls += ' is-none'; }
    else if (c.s === 'absent') { txt = 'Abs'; cls += ' is-off'; }
    else if (c.s === 'excused') { txt = 'Exc'; cls += ' is-off'; }
    else { txt = num(c.v); const p = pct(c.v, a.max); g = G().of(p, scale); if (p < G().PASS) cls += ' is-low'; }
    if (wait) cls += ' is-wait';
    const n = el('span', { class: cls, title: g ? `${l.name} · ${a.title}: ${txt}/${num(a.max)} · ${g.grade}${wait ? ' · a correction is waiting' : ''}` : (wait ? 'A correction is waiting' : '') }, txt, wait ? icon('clock') : null);
    G().tint(n, g); if (g) n.title = `${l.name} · ${a.title}: ${txt}/${num(a.max)} · ${g.grade}${wait ? ' · a correction is waiting' : ''}`;
    return n;
  }

  function drawGrid(){
    if (!grid) { box.replaceChildren(ui.empty({ icon: 'table', title: 'Nothing to show yet', text: classes().length ? 'Choose a class and a subject.' : 'You have no class or subject assigned for this year.' })); return; }
    const A = grid.assessments;
    if (!A.length) { box.replaceChildren(ui.empty({ icon: 'clipboard-list', title: 'No assessment yet', text: `${grid.subject_name} has no test or exam in ${grid.term_name} for ${grid.class_name}.`, action: grid.role === 'teacher' || grid.role === 'super_admin' ? el('a', { class: 'btn btn--primary', href: '#/marks-entry' }, 'Go to Marks entry') : null })); return; }
    measure();
    const L = grid.learners.slice();
    if (F.sort === 'rank') L.sort((a, b) => (a.m.rank == null) - (b.m.rank == null) || (a.m.rank - b.m.rank) || 0);
    const classAvg = mean(grid.learners.map(l => l.m.avg).filter(x => x != null));
    const lockedN = A.filter(a => a.lock_reason).length;
    const stats = el('div', { class: 'md-stats' },
      el('div', {}, el('b', {}, String(grid.learners.length)), el('span', {}, 'learners')), el('div', {}, el('b', {}, String(A.length)), el('span', {}, 'assessments')),
      el('div', {}, el('b', {}, p1(classAvg)), el('span', {}, 'class average')), el('div', {}, el('b', {}, String(lockedN)), el('span', {}, 'locked')));
    const open = a => { location.hash = '#/marks-entry?a=' + a.id; };
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'),
      ...A.map(a => el('th', { class: 'md-col' }, el('button', { type: 'button', class: 'md-h md-open', title: a.lock_reason ? 'Locked. Open it to view or request a correction.' : 'Open in Marks entry', onclick: () => open(a) },
        ui.badge(a.type_name, KIND[a.kind]), el('b', {}, a.title, a.lock_reason ? icon('lock') : null), el('span', { class: 'faint small' }, [fmtD(a.held_on), '/' + num(a.max)].filter(Boolean).join(' · ')), el('span', { class: 'md-open__go' }, icon('pen'))))),
      el('th', { class: 'md-col md-tot' }, el('div', { class: 'md-h' }, el('b', {}, 'Total'), el('span', { class: 'faint small' }, 'marks'))),
      el('th', { class: 'md-col md-tot' }, el('div', { class: 'md-h' }, el('b', {}, 'Average'), el('span', { class: 'faint small' }, '%'))),
      el('th', { class: 'md-col md-tot' }, el('button', { type: 'button', class: 'md-h md-sort' + (F.sort === 'rank' ? ' is-on' : ''), title: 'Sort by rank', onclick: () => { F.sort = F.sort === 'rank' ? 'name' : 'rank'; drawGrid(); } },
        el('b', {}, 'Rank', icon(F.sort === 'rank' ? 'arrow-down-1-9' : 'sort')), el('span', { class: 'faint small' }, 'of ' + grid.ranked))));
    const medal = r => r === 1 ? 'is-gold' : r === 2 ? 'is-silver' : r === 3 ? 'is-bronze' : '';
    const body = L.map(l => {
      const off = l.student_status && l.student_status !== 'Active', m = l.m, g = G().of(m.avg, scale);
      const avg = el('td', { class: 'md-avg' + (m.avg != null && m.avg < G().PASS ? ' is-low' : ''), 'data-label': 'Average' }, p1(m.avg)); if (g) { G().tint(avg, g); avg.removeAttribute('title'); }
      return el('tr', { class: off ? 'is-off' : '' },
        el('td', { class: 'md-sticky', title: l.name + ' · ' + l.code + (off ? ' · ' + l.student_status : '') }, el('span', { class: 'md-nm' }, l.name)),
        ...A.map(a => el('td', { 'data-label': a.title + ' (/' + num(a.max) + ')' }, cellEl(l, a))),
        el('td', { class: 'md-sum', 'data-label': 'Total' }, m.n ? el('span', {}, el('b', {}, num(Math.round(m.sum * 100) / 100)), el('small', {}, ' / ' + num(m.mx))) : '—'),
        avg,
        el('td', { class: 'md-rank ' + medal(m.rank), 'data-label': 'Rank' }, m.rank == null ? '—' : el('span', {}, m.rank <= 3 ? icon('medal') : null, String(m.rank))));
    });
    const foot = el('tr', { class: 'md-foot' }, el('td', { class: 'md-sticky' }, 'Class average'),
      ...A.map(a => { const c = columnAvg(a); return el('td', { 'data-label': a.title }, el('b', {}, p1(c.avg)), el('span', { class: 'faint small' }, `${c.n} of ${L.length}`)); }),
      el('td', {}, ''), el('td', {}, el('b', {}, p1(classAvg))), el('td', {}, ''));
    const wel = A.some(a => !counted(a));
    const legend = el('div', { class: 'md-legend' }, ...scale.map(g => { const s = el('span', { class: 'md-lg' }, g.grade + ' ' + Math.round(g.min) + '%+'); G().tint(s, g); s.removeAttribute('title'); return s; }),
      el('span', { class: 'md-lg is-low' }, 'red figure: under ' + G().PASS + '%'));
    box.replaceChildren(stats,
      el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, head), el('tbody', {}, ...body), el('tfoot', {}, foot))),
      legend,
      el('p', { class: 'faint small md-note' }, 'Total, Average and Rank use only saved marks. Absent and missing marks are not counted as zero. Learners with the same average share a position.' + (wel ? ' Welcoming Tests are left out of Total, Average and Rank because they have their own report.' : '')));
  }

  /* ─────────── export ─────────── */
  function exportCsv(){
    if (!grid || !grid.assessments.length) { ui.toast('There is nothing to export yet.', 'warn'); return; }
    const safe = v => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const A = grid.assessments;
    const rows = [['Code', 'Learner', ...A.map(a => `${a.title} (${a.type_name}, /${num(a.max)})`), 'Total', 'Out of', 'Average %', 'Rank']];
    grid.learners.forEach(l => { const m = l.m || {}; rows.push([l.code, l.name, ...A.map(a => { const c = l.cells[a.id]; return !c ? '' : c.s === 'present' ? num(c.v) : c.s === 'absent' ? 'ABS' : 'EXC'; }),
      m.n ? num(Math.round(m.sum * 100) / 100) : '', m.n ? num(m.mx) : '', m.avg == null ? '' : m.avg.toFixed(1), m.rank == null ? '' : m.rank]); });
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
