// Second sitting class register: the annual percentage, every core subject, the average, the position and the result.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const num = v => v == null ? '–' : String(v).replace(/\.0+$/, '');
  const low = v => v != null && Number(v) < 50;
  const S = { year: null, cls: null }; let host = null, opts = null, body = null;

  async function load(){
    try {
      put(host, D.skeleton()); opts = await rpc('_ss_options', { p_year: S.year }); S.year = opts.year.id;
      if (!opts.classes.some(c => c.id === S.cls)) S.cls = (opts.classes.find(c => c.count > 0) || opts.classes[0] || {}).id || null;
      const ys = ui.field({ label: 'Year', type: 'select', value: String(S.year), options: opts.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
      ys.input.onchange = () => { S.year = Number(ys.input.value); S.cls = null; load(); };
      body = el('div', { class: 'ssr-body' });
      put(host, ELF.shell.pageHead({ title: 'Second sitting class register', sub: 'Results of the second sitting. Positions are among the learners who have marks.' }), el('div', { class: 'ss-top' }, ys.wrap),
        opts.classes.length ? el('div', { class: 'ss-chips stu-chips', role: 'group', 'aria-label': 'Class' }, opts.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; load(); } }, c.name,
          el('span', { class: 'ss-n' }, c.count ? ` ${c.count}` : '')))) : ui.empty({ icon: 'rotate', title: 'No class to show', text: 'Classes you are allowed to see appear here.' }), body);
      if (S.cls) sheet();
    } catch (e) { put(host, D.failed(e, load)); }
  }

  function ranks(ls){
    const have = ls.filter(l => l.avg != null).sort((a, b) => Number(b.avg) - Number(a.avg)), pos = new Map();
    have.forEach((l, i) => pos.set(l.sitting_id, i > 0 && Number(have[i - 1].avg) === Number(l.avg) ? pos.get(have[i - 1].sitting_id) : i + 1));
    return { pos, n: have.length };
  }
  const result = r => r === 'pass' ? ui.badge('Moves up', 'ok') : r === 'fail' ? ui.badge('Repeats', 'bad') : ui.badge('Waiting', 'info');

  async function sheet(){
    put(body, D.skeleton());
    try {
      const sh = await rpc('_ss_sheet', { p_year: S.year, p_class: S.cls }), P = sh.profiles;
      if (!sh.learners.length) { put(body, ui.empty({ icon: 'face-smile', title: 'Nobody sits in this class', text: 'Every learner reached the promotion mark, or the report cards are not confirmed yet.' })); return; }
      const R = ranks(sh.learners), rows = sh.learners.slice().sort((a, b) => (R.pos.get(a.sitting_id) || 999) - (R.pos.get(b.sitting_id) || 999) || a.name.localeCompare(b.name));
      const pass = sh.learners.filter(l => l.result === 'pass').length, fail = sh.learners.filter(l => l.result === 'fail').length;
      put(body, el('div', { class: 'hm-sum' }, el('span', {}, 'Sit ', el('b', {}, sh.learners.length)), el('span', {}, 'Move up ', el('b', {}, pass)), el('span', {}, 'Repeat ', el('b', {}, fail)), el('span', {}, 'Pass mark ', el('b', {}, num(sh.resit_pass_pct) + '%'))),
        el('div', { class: 'card md-wrap ssr-wrap' }, el('table', { class: 'md-table ssr-table' },
          el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Annual'), P.map(p => el('th', { class: 'md-col' }, p.name)), el('th', {}, 'Average'), el('th', {}, 'Position'), el('th', {}, 'Result'))),
          el('tbody', {}, rows.map(l => el('tr', {}, el('td', { class: 'md-sticky' }, el('div', { class: 'md-name' }, el('b', {}, l.name), el('span', { class: 'faint small' }, l.code))),
            el('td', { class: 'pm-low' }, num(l.annual_pct) + '%'),
            P.map(p => { const v = l.marks[String(p.id)]; return el('td', { class: 'md-col' + (low(v) ? ' is-low' : '') }, v == null ? '–' : num(v)); }),
            el('td', { class: 'md-col md-avg' + (low(l.avg) ? ' is-low' : '') }, l.avg == null ? '–' : num(l.avg) + '%'),
            el('td', { class: 'md-col' }, R.pos.has(l.sitting_id) ? H.pos(R.pos.get(l.sitting_id), R.n) : '–'), el('td', {}, result(l.result))))))),
        el('p', { class: 'hs-hint' }, 'Marks are percentages. Red = under 50. A learner who fails the second sitting repeats the class; only a force promotion can change that.'));
    } catch (e) { put(body, D.failed(e, sheet)); }
  }
  ELF.pages['second-sitting-register'] = { render(root){ host = root; load(); } };
})();
