// Class register: the marks of a whole class for one period (Welcoming tests, Midterm, End of term or Annual).
// Every number comes from the database function _register, so the report cards and the parent portal use the same rules.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, opt = null, reg = null, box = null, seq = 0;
  const F = { year: null, kind: 'term', term: null, cls: '', sort: 'rank' };
  const KINDS = [['welcoming', 'Welcoming tests'], ['midterm', 'Midterm'], ['term', 'End of term'], ['annual', 'Annual']];
  const num = n => (n == null ? '' : String(Number(n)));
  const pctTxt = n => (n == null ? '—' : Number(n).toFixed(1) + '%');
  const low = (v, max) => v != null && max > 0 && Number(v) / Number(max) < 0.5;

  // 1st / 2nd / 3rd / 11th in English, 1er / 2e in French (nursery)
  function ordinal(r, lang){
    if (r == null) return '—';
    if (lang === 'fr') return r === 1 ? '1er' : r + 'e';
    const m100 = r % 100, m10 = r % 10;
    return r + (m100 >= 11 && m100 <= 13 ? 'th' : m10 === 1 ? 'st' : m10 === 2 ? 'nd' : m10 === 3 ? 'rd' : 'th');
  }
  const position = (r, n, lang) => (r == null ? '—' : `${ordinal(r, lang)} ${lang === 'fr' ? 'sur' : 'of'} ${n}`);
  const classOf = () => (opt && opt.classes.find(c => String(c.id) === String(F.cls))) || null;

  async function loadOptions(){
    opt = await rpc('_register_options', { p_year: F.year });
    F.year = opt.year.id;
    if (!opt.terms.some(t => t.id === F.term)) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; F.term = t ? t.id : null; }
    if (!opt.classes.some(c => String(c.id) === String(F.cls))) F.cls = opt.classes[0] ? String(opt.classes[0].id) : '';
    fixKind();
  }
  function fixKind(){ const c = classOf(); if (c && String(c.level).toLowerCase() === 'nursery' && F.kind === 'welcoming') F.kind = 'midterm'; }

  async function load(){
    const my = ++seq;
    if (!F.cls || (F.kind !== 'annual' && !F.term)) { reg = null; drawTable(); return; }
    box.replaceChildren(ui.skeleton(6));
    try {
      const r = await rpc('_register', { p_year: F.year, p_class: Number(F.cls), p_kind: F.kind, p_term: F.kind === 'annual' ? null : F.term });
      if (my !== seq) return;
      reg = r; drawTable();
    } catch (e) {
      if (my !== seq) return;
      box.replaceChildren(ui.alert('bad', 'The register could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: load }, 'Try again'));
    }
  }

  function drawPage(){
    const c = classOf(), nursery = c && String(c.level).toLowerCase() === 'nursery';
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { F.year = Number(e.target.value); F.term = null; F.cls = ''; await loadOptions(); drawPage(); load(); } },
      opt.years.map(y => el('option', { value: y.id, selected: y.id === F.year }, y.name + (y.active ? ' · now' : ''))));
    const head = ELF.shell.pageHead({ title: 'Class register', sub: 'The marks of a whole class, with totals and positions.', actions: years });
    const kinds = el('div', { class: 'stu-chips' }, KINDS.map(([k, t]) => el('button', { type: 'button', class: 'chip' + (F.kind === k ? ' is-on' : ''), disabled: k === 'welcoming' && nursery, title: k === 'welcoming' && nursery ? 'Welcoming tests are for primary classes only' : '',
      onclick: () => { F.kind = k; drawPage(); load(); } }, t)));
    const terms = F.kind === 'annual' ? null : el('div', { class: 'stu-chips' }, opt.terms.map(t => el('button', { type: 'button', class: 'chip' + (F.term === t.id ? ' is-on' : ''), onclick: () => { F.term = t.id; drawPage(); load(); } },
      t.name, t.status === 'active' ? el('span', { class: 'chip__n' }, 'now') : null)));
    const cls = el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = e.target.value; fixKind(); drawPage(); load(); } },
      opt.classes.map(x => el('option', { value: x.id, selected: String(x.id) === F.cls }, x.name)));
    const sort = el('select', { class: 'select', 'aria-label': 'Order', onchange: e => { F.sort = e.target.value; drawTable(); } },
      [['rank', 'Order: position'], ['name', 'Order: name']].map(([v, t]) => el('option', { value: v, selected: F.sort === v }, t)));
    box = el('div', { class: 'cr-box' }, ui.skeleton(5));
    host.replaceChildren(head, el('div', { class: 'card' }, el('div', { class: 'card__body stu-top' }, kinds, terms, el('div', { class: 'cr-filters' }, cls, sort))), box);
  }

  /* ─────────── the table ─────────── */
  function drawTable(){
    if (!opt.classes.length) { box.replaceChildren(ui.empty({ icon: 'table-list', title: 'No class to show', text: opt.role === 'teacher' ? 'The register is for the class teacher. You are not the class teacher of any class this year.' : 'No class runs in this year.' })); return; }
    if (!reg) { box.replaceChildren(ui.empty({ icon: 'table-list', title: 'Choose a period', text: 'Pick a term and a class.' })); return; }
    const lang = reg.meta.lang, S = reg.subjects, L = reg.learners.slice();
    if (!S.length || !L.length) { box.replaceChildren(ui.empty({ icon: 'clipboard-list', title: 'No marks in this period yet', text: `${reg.meta.class_name} has no ${KINDS.find(k => k[0] === reg.meta.kind)[1].toLowerCase()} marks${reg.meta.term_name ? ' in ' + reg.meta.term_name : ''} for ${reg.meta.year_name}.` })); return; }
    if (F.sort === 'name') L.sort((a, b) => a.name.localeCompare(b.name));
    const ranked = L.filter(l => l.pct != null), avg = ranked.length ? ranked.reduce((a, l) => a + Number(l.pct), 0) / ranked.length : null;
    const top = ranked.reduce((m, l) => Math.max(m, Number(l.pct)), 0), pass = ranked.filter(l => Number(l.pct) >= 50).length;
    const stats = el('div', { class: 'md-stats' },
      el('div', {}, el('b', {}, String(reg.class_size)), el('span', {}, lang === 'fr' ? 'classés' : 'ranked')), el('div', {}, el('b', {}, pctTxt(avg)), el('span', {}, 'class average')),
      el('div', {}, el('b', {}, ranked.length ? pctTxt(top) : '—'), el('span', {}, 'highest')), el('div', {}, el('b', {}, ranked.length ? `${pass} of ${ranked.length}` : '—'), el('span', {}, 'at 50% or more')));
    const kind = reg.meta.kind, T = kind === 'annual' ? reg.terms.map(t => t.number) : [];
    const sub = [];   // second header row
    const top1 = el('tr', {}, el('th', { class: 'md-sticky cr-name', rowspan: kind === 'midterm' || kind === 'welcoming' ? 1 : 2 }, lang === 'fr' ? 'Élève' : 'Learner'));
    if (kind === 'midterm' || kind === 'welcoming') {
      S.forEach(s => top1.append(el('th', { class: 'md-col' }, el('b', {}, s.name), el('span', { class: 'faint small' }, '/' + num(s.max)))));
    } else if (kind === 'term') {
      S.forEach(s => { top1.append(el('th', { class: 'cr-group', colspan: 3 }, s.name, s.is_core ? '' : el('span', { class: 'faint small' }, ' · non-core')));
        sub.push(el('th', {}, 'Test', el('span', { class: 'faint small' }, '/' + num(s.test_max))), el('th', {}, 'Exam', el('span', { class: 'faint small' }, '/' + num(s.exam_max))), el('th', {}, 'Total', el('span', { class: 'faint small' }, '/' + num(Number(s.test_max) + Number(s.exam_max))))); });
    } else {
      S.forEach(s => { top1.append(el('th', { class: 'cr-group', colspan: T.length + 1 }, s.name, el('span', { class: 'faint small' }, ' /' + num(Number(s.test_max) + Number(s.exam_max)) + ' per term')));
        T.forEach(n => sub.push(el('th', {}, 'T' + n))); sub.push(el('th', {}, 'Year')); });
    }
    if (kind === 'annual') {
      T.forEach(n => top1.append(el('th', { class: 'cr-sum', rowspan: 2 }, `Term ${n}`, el('span', { class: 'faint small' }, '% · position'))));
      top1.append(el('th', { class: 'cr-sum', rowspan: 2 }, 'Year total'), el('th', { class: 'cr-sum', rowspan: 2 }, '%'), el('th', { class: 'cr-sum', rowspan: 2 }, 'Grade'), el('th', { class: 'cr-sum', rowspan: 2 }, lang === 'fr' ? 'Rang' : 'Position'));
    } else {
      const rs = kind === 'term' ? 2 : 1;
      top1.append(el('th', { class: 'cr-sum', rowspan: rs }, 'Total'), el('th', { class: 'cr-sum', rowspan: rs }, '%'), el('th', { class: 'cr-sum', rowspan: rs }, 'Grade'), el('th', { class: 'cr-sum', rowspan: rs }, lang === 'fr' ? 'Rang' : 'Position'));
    }
    const thead = el('thead', {}, top1, sub.length ? el('tr', { class: 'cr-sub' }, ...sub) : null);

    const cellTd = (txt, bad, extra) => el('td', { class: 'cr-c' + (bad ? ' is-low' : '') + (extra ? ' ' + extra : '') }, txt);
    const rows = L.map(l => {
      const tr = el('tr', { class: l.status && l.status !== 'Active' ? 'is-off' : '' },
        el('td', { class: 'md-sticky cr-name' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code + (l.status && l.status !== 'Active' ? ' · ' + l.status : '')))));
      S.forEach(s => {
        const c = l.cells[s.id];
        if (kind === 'midterm' || kind === 'welcoming') tr.append(cellTd(c ? num(c.mark) : '–', c && low(c.mark, c.max), c ? '' : 'is-none'));
        else if (kind === 'term') {
          if (!c) { tr.append(cellTd('–', false, 'is-none'), cellTd('–', false, 'is-none'), cellTd('–', false, 'is-none')); return; }
          tr.append(cellTd(c.test == null ? '–' : num(c.test) + (c.star ? '★' : ''), low(c.test, s.test_max), c.test == null ? 'is-none' : ''), cellTd(c.exam == null ? '–' : num(c.exam), low(c.exam, s.exam_max), c.exam == null ? 'is-none' : ''), cellTd(num(c.total), low(c.total, c.max), 'cr-tot'));
        } else {
          const c2 = c || { t: {}, annual: null };
          T.forEach(n => { const t = c2.t[String(n)]; tr.append(cellTd(t ? num(t.total) + (t.star ? '★' : '') : '–', t && low(t.total, t.max), t ? '' : 'is-none')); });
          tr.append(cellTd(c2.annual ? num(c2.annual.total) : '–', c2.annual && low(c2.annual.total, c2.annual.max), 'cr-tot'));
        }
      });
      if (kind === 'annual') {
        T.forEach(n => { const t = l.terms[String(n)]; tr.append(el('td', { class: 'cr-c' + (t && Number(t.pct) < 50 ? ' is-low' : '') }, t ? [el('b', {}, pctTxt(t.pct)), el('span', { class: 'faint small' }, position(t.rank, t.size, lang))] : '–')); });
        tr.append(cellTd(num(l.total) + ' / ' + num(l.max), false, 'cr-sumc'), cellTd(pctTxt(l.pct), l.pct != null && Number(l.pct) < 50, 'cr-sumc'), cellTd(l.grade, false, 'cr-sumc'), el('td', { class: 'cr-c cr-pos' + (l.rank && l.rank <= 3 ? ' is-top' : '') }, position(l.rank, l.class_size, lang)));
      } else {
        tr.append(cellTd(num(l.total) + ' / ' + num(l.max), false, 'cr-sumc'), cellTd(pctTxt(l.pct), l.pct != null && Number(l.pct) < 50, 'cr-sumc'), cellTd(l.grade, false, 'cr-sumc'), el('td', { class: 'cr-c cr-pos' + (l.rank && l.rank <= 3 ? ' is-top' : '') }, position(l.rank, reg.class_size, lang)));
      }
      return tr;
    });
    const notes = ['Averages and totals use only saved marks. A missing mark is never counted as zero.', 'Red means under 50% of that cell’s own maximum.'];
    if (kind === 'term' || kind === 'annual') notes.push('★ = a non-core subject with an exam mark and no test mark: the exam mark is copied into the test column.');
    if (kind === 'midterm' || kind === 'welcoming') notes.push('Only core subjects are shown, each out of the midterm maximum of the year’s report profile.');
    if (kind === 'annual') notes.push('A term counts for a learner only if he has marks in it. The annual position is among the learners who sat the last term.');
    box.replaceChildren(stats, el('div', { class: 'card md-wrap cr-wrap' }, el('table', { class: 'md-table cr-table' }, thead, el('tbody', {}, ...rows))), el('p', { class: 'faint small md-note' }, notes.join(' ')));
  }

  ELF.pages['class-register'] = {
    async render(root){
      host = root; host.replaceChildren(ui.skeleton(6));
      try { await loadOptions(); } catch (e) { host.replaceChildren(ui.alert('bad', 'This page could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['class-register'].render(root) }, 'Try again')); return; }
      drawPage(); load();
    }
  };
})();
