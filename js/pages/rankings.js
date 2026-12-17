// Rankings (administrators): classes ranked by average, the best learner in each class, the school top 10 and who needs attention.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, V = ELF.viz;
  const run = async root => {
    root.replaceChildren(D.skeleton());
    try { await D.use('js/core/rankkit.js'); } catch (e) { root.replaceChildren(D.failed(e, () => run(root))); return; }
    const K = ELF.rk;
    const names = ls => ls.map(l => l.name).join(', ');
    K.mount(root, {
      title: 'Rankings', sub: 'Classes and learners in order, from the same figures as the registers and the report cards.',
      build: d => {
        if (!d.classes.length) return D.empty('No marks for this selection yet. Try another period, term or level.', 'ranking-star');
        const pass = d.pass_mark || 50;
        const cs = d.classes.map(c => ({ c, s: K.classStats(c, pass) })).filter(x => x.s.n);
        const all = K.learners({ classes: d.classes }).filter(l => l.pct != null);
        const avg = K.mean(all.map(l => l.pct)), passed = all.filter(l => Number(l.pct) >= pass).length;
        const under = all.filter(l => Number(l.pct) < pass);
        const byAvg = [...cs].sort((a, b) => (b.s.avg || 0) - (a.s.avg || 0));

        const kpis = el('div', { class: 'dgrid dgrid--4' },
          D.kpi({ label: 'Classes', value: String(cs.length), ic: 'school', note: K.F.level === 'all' ? 'Nursery and primary' : K.F.level === 'nursery' ? 'Nursery' : 'Primary' }),
          D.kpi({ label: 'Learners ranked', count: all.length, fmt: n => V.fmt(n), ic: 'users' }),
          D.kpi({ label: 'School average', value: K.p1(avg), ic: 'chart-line', tone: V.tone(avg) }),
          D.kpi({ label: `Under ${pass}%`, count: under.length, fmt: n => V.fmt(n), ic: 'triangle-exclamation', tone: under.length ? 'warn' : 'good', note: all.length ? `${(passed / all.length * 100).toFixed(0)}% reached ${pass}%` : null }));

        const rows = el('tbody', {}, byAvg.map(({ c, s }, i) => el('tr', {},
          el('td', { class: 'num' }, String(i + 1)),
          el('td', { class: 'name' }, c.name, el('small', {}, `${s.n} learners`)),
          el('td', { class: 'rk-avg' }, V.hbars([{ label: '', value: s.avg, tip: `Average ${K.p1(s.avg)}` }], { max: 100, thresholds: [70, 50] })),
          el('td', { class: 'num' }, K.p1(s.passRate)),
          el('td', {}, names(s.tops), el('small', {}, `${K.p1(s.tops[0].pct)} · ${s.tops[0].grade || ''}`)),
          el('td', {}, names(s.lows), el('small', { class: tone(s.lows[0].pct) }, `${K.p1(s.lows[0].pct)} · ${s.lows[0].grade || ''}`))))); 
        function tone(p){ return p < pass ? 'rk-bad' : ''; }
        const classTable = el('div', { class: 'dscroll' }, el('table', { class: 'dtable rk-table' },
          el('thead', {}, el('tr', {}, ...['#', 'Class', 'Average', `Reached ${pass}%`, 'First', 'Last'].map((h, i) => el('th', { class: i === 0 || i === 3 ? 'num' : '' }, h)))), rows));

        const best = el('div', { class: 'rk-best' }, cs.map(({ c, s }) => el('div', { class: 'rk-bestcard' },
          el('span', { class: 'rk-bestcard__cls' }, c.name),
          el('b', { class: 'rk-bestcard__who' }, names(s.tops)),
          el('span', { class: 'rk-bestcard__val tone-good' }, K.p1(s.tops[0].pct)),
          el('small', {}, s.tops.length > 1 ? `${s.tops.length} learners share first place` : `${K.pos(1, s.n, c.lang)} · ${s.tops[0].grade || ''}`))));

        const top10 = [...all].sort((a, b) => Number(b.pct) - Number(a.pct) || a.name.localeCompare(b.name)).slice(0, 10)
          .map(l => ({ name: l.name, sub: `${l.class_name} · ${K.pos(l.rank, l.size, l.lang)}`, value: K.p1(l.pct), tone: V.tone(l.pct) }));

        const needs = [...under].sort((a, b) => Number(a.pct) - Number(b.pct)).slice(0, 25)
          .map(l => ({ name: l.name, sub: `${l.class_name} · ${K.pos(l.rank, l.size, l.lang)}`, value: K.p1(l.pct), tone: 'bad' }));
        const perClassUnder = cs.filter(x => x.s.failed).sort((a, b) => b.s.failed - a.s.failed)
          .map(x => el('span', { class: 'dchip' }, `${x.c.name}: ${x.s.failed}`));

        return [kpis,
          D.panel({ title: 'Class ranking', sub: 'By the average of the learners\' percentages.', span: 3, body: classTable }),
          el('div', { class: 'dgrid dgrid--2' },
            D.panel({ title: 'School top 10', sub: 'Highest percentages across the shown classes.', body: D.ranks(top10, { empty: 'No marks yet.' }) }),
            D.panel({ title: 'Needs attention', sub: `Learners under ${pass}%, lowest first${under.length > 25 ? ` (25 of ${under.length})` : ''}.`, body: D.ranks(needs, { empty: `Nobody is under ${pass}%.` }),
              foot: perClassUnder.length ? el('div', { class: 'dchips' }, ...perClassUnder) : null })),
          D.panel({ title: 'Best in each class', span: 3, body: best })];
      }
    });
  };
  ELF.pages['rankings'] = { render(root){ run(root); } };
})();
