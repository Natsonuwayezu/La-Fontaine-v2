// Statistics (administrators): grades, class and subject comparison, pass and fail, term trend, boys and girls, marks completion by teacher.
// The same filters and figures as Rankings; nothing is estimated.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, V = ELF.viz;
  const run = async root => {
    root.replaceChildren(D.skeleton());
    try { await D.use('js/core/rankkit.js'); } catch (e) { root.replaceChildren(D.failed(e, () => run(root))); return; }
    const K = ELF.rk;
    K.mount(root, {
      title: 'Statistics', sub: 'How the school, each class and each subject is doing, and who still has marks to enter.', extra: true,
      build: (d, compRaw) => {
        if (!d.classes.length) return D.empty('No marks for this selection yet. Try another period, term or level.', 'chart-column');
        const pass = d.pass_mark || 50;
        const cs = d.classes.map(c => ({ c, s: K.classStats(c, pass) })).filter(x => x.s.n);
        const all = K.learners({ classes: d.classes }).filter(l => l.pct != null);
        const avg = K.mean(all.map(l => l.pct)), passed = all.filter(l => Number(l.pct) >= pass).length;
        const under = all.length - passed;

        const kpis = el('div', { class: 'dgrid dgrid--4' },
          D.kpi({ label: 'School average', value: K.p1(avg), ic: 'chart-line', tone: V.tone(avg) }),
          D.kpi({ label: `Reached ${pass}%`, value: all.length ? (passed / all.length * 100).toFixed(1) + '%' : '—', ic: 'circle-check', tone: V.tone(all.length ? passed / all.length * 100 : null, 90, 75), note: `${passed} of ${all.length} learners` }),
          D.kpi({ label: 'Learners with marks', count: all.length, fmt: n => V.fmt(n), ic: 'users' }),
          D.kpi({ label: `Under ${pass}%`, count: under, fmt: n => V.fmt(n), ic: 'triangle-exclamation', tone: under ? 'warn' : 'good' }));

        // grades, in the order of the school's grading scale
        const order = (d.scale || []).map(g => g.grade);
        const counts = {}; all.forEach(l => { const g = l.grade || '—'; counts[g] = (counts[g] || 0) + 1; });
        const grades = [...new Set([...order, ...Object.keys(counts)])].filter(g => counts[g] || order.includes(g)).map(g => ({ label: g, value: counts[g] || 0 }));
        const gradePanel = D.panel({ title: 'Grade distribution', sub: 'Learners per grade.', body: V.columns(grades, { h: 200, fmt: n => V.fmt(n), colorFor: it => (['F', 'E'].includes(it.label) ? 'var(--bad, #c0392b)' : ['A+', 'A'].includes(it.label) ? 'var(--ok, #1f9d55)' : 'var(--d-accent, #2f6fed)') }) });

        const classPanel = D.panel({ title: 'Class comparison', sub: 'Average percentage per class.', body: V.hbars([...cs].sort((a, b) => b.s.avg - a.s.avg).map(x => ({ label: x.c.name, value: x.s.avg, tip: `${x.s.n} learners` })), { max: 100, thresholds: [70, 50] }) });

        // pass / fail
        const pf = el('div', { class: 'dscroll' }, el('table', { class: 'dtable' },
          el('thead', {}, el('tr', {}, ...['Class', 'Reached', 'Under', '%'].map((h, i) => el('th', { class: i ? 'num' : '' }, h)))),
          el('tbody', {}, cs.map(({ c, s }) => el('tr', {}, el('td', { class: 'name' }, c.name), el('td', { class: 'num' }, String(s.passed)),
            el('td', { class: 'num ' + (s.failed ? 'rk-bad' : '') }, String(s.failed)), el('td', { class: 'num' }, K.p1(s.passRate)))))));
        const pfPanel = D.panel({ title: `Reached ${pass}% and under`, body: pf });

        // heatmap: class x subject
        const subjNames = []; cs.forEach(({ c }) => c.subjects.forEach(s => { if (!subjNames.includes(s.name)) subjNames.push(s.name); }));
        const cell = v => el('td', { class: 'rk-heat tone-' + V.tone(v) }, v == null ? '' : Number(v).toFixed(0));
        const heat = el('div', { class: 'dscroll' }, el('table', { class: 'dtable rk-heatmap' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Class'), ...subjNames.map(n => el('th', { class: 'num' }, n)), el('th', { class: 'num' }, 'Avg'))),
          el('tbody', {}, cs.map(({ c, s }) => el('tr', {}, el('td', { class: 'name' }, c.name),
            ...subjNames.map(n => { const x = c.subjects.find(z => z.name === n); return cell(x ? x.avg : null); }), cell(s.avg))))));
        const heatPanel = D.panel({ title: 'Subjects by class', sub: 'Average percentage. Green is 70% or more, amber 50-69%, red under 50%.', span: 3, body: heat });

        // trend
        const tn = [...new Set(d.trend.flatMap(t => Object.keys(t.terms)))].sort();
        const trendRows = d.trend.filter(t => Object.keys(t.terms).length && d.classes.some(c => c.class_id === t.class_id));
        const arrow = (a, b) => a == null || b == null ? null : el('span', { class: Number(b) >= Number(a) ? 'rk-up' : 'rk-down' }, (Number(b) >= Number(a) ? '▲ ' : '▼ ') + Math.abs(Number(b) - Number(a)).toFixed(1));
        const trend = tn.length < 2 ? D.empty('A trend needs marks in at least two terms.', 'chart-line') : el('div', { class: 'dscroll' }, el('table', { class: 'dtable' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Class'), ...tn.map(n => el('th', { class: 'num' }, 'Term ' + n)))),
          el('tbody', {}, trendRows.map(t => el('tr', {}, el('td', { class: 'name' }, (d.classes.find(c => c.class_id === t.class_id) || {}).name),
            ...tn.map((n, i) => el('td', { class: 'num' }, K.p1(t.terms[n]), i && t.terms[tn[i - 1]] != null ? el('small', {}, arrow(t.terms[tn[i - 1]], t.terms[n])) : null)))))));
        const trendPanel = D.panel({ title: 'Term trend', sub: 'Class average in each term of the year.', span: 2, body: trend });

        // boys and girls
        const b = all.filter(l => K.isMale(l.gender)), g = all.filter(l => K.isFemale(l.gender));
        const gender = D.panel({ title: 'Boys and girls', body: V.hbars([
          { label: `Girls (${g.length})`, value: K.mean(g.map(l => l.pct)), tip: 'Average percentage' },
          { label: `Boys (${b.length})`, value: K.mean(b.map(l => l.pct)), tip: 'Average percentage' }], { max: 100, thresholds: [70, 50] }) });

        // learners to watch: everyone under the pass mark, lowest first
        const risk = all.filter(l => Number(l.pct) < pass).sort((a, b) => Number(a.pct) - Number(b.pct));
        const level = v => v < 30 ? ['Critical', 'bad'] : v < 40 ? ['High', 'warn'] : ['Watch', 'info'];
        const riskRow = l => { const [t, k] = level(Number(l.pct)); return el('tr', {}, el('td', { class: 'name' }, l.name), el('td', {}, l.class_name), el('td', { class: 'num rk-bad' }, K.p1(l.pct)),
          el('td', { class: 'num' }, K.pos(l.rank, l.size, l.lang)), el('td', {}, el('span', { class: 'rk-chip rk-chip--' + k }, t))); };
        const riskBody = el('tbody', {}, risk.slice(0, 12).map(riskRow));
        const riskMore = risk.length > 12 ? el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: e => { riskBody.replaceChildren(...risk.map(riskRow)); e.currentTarget.remove(); } }, `Show all ${risk.length}`) : null;
        const riskPanel = D.panel({ title: 'Learners to watch', sub: risk.length ? `${risk.length} under ${pass}%, lowest first.` : null, span: 3,
          body: !risk.length ? D.empty(`Everyone with marks reached ${pass}%.`, 'circle-check') : el('div', {}, el('div', { class: 'dscroll' }, el('table', { class: 'dtable' },
            el('thead', {}, el('tr', {}, ...['Learner', 'Class', 'Score', 'Position', 'Level'].map((h, i) => el('th', { class: i === 2 || i === 3 ? 'num' : '' }, h)))), riskBody)), riskMore) });

        // marks completion by teacher
        const comp = compRaw || [];
        const withWork = comp.filter(t => t.assessments > 0);
        const compPanel = D.panel({ title: 'Marks entered by teacher', sub: 'Marks filled in against learners × assessments created, for this term.', span: 2,
          body: !comp.length ? D.empty('No teaching assignments this year.', 'chalkboard-user') : V.hbars(comp.map(t => ({ label: t.name, value: t.pct, tip: t.assessments ? `${t.assessments} assessments · ${t.classes} class${t.classes === 1 ? '' : 'es'}` : 'No assessments created yet' })), { max: 100, thresholds: [90, 60], fmt: v => (v == null ? 'none yet' : V.fmt(v, 0) + '%') }) });

        // alerts, all computed from the figures above
        const al = [];
        cs.filter(x => x.s.avg != null && x.s.avg < pass).forEach(x => al.push(['bad', `${x.c.name} averages ${K.p1(x.s.avg)}, below ${pass}%.`]));
        cs.forEach(({ c }) => c.subjects.filter(s => s.avg != null && s.avg < pass && s.n >= 3).forEach(s => al.push(['warn', `${s.name} in ${c.name} averages ${K.p1(s.avg)}.`])));
        comp.filter(t => t.pct != null && t.pct < 60).forEach(t => al.push(['warn', `${t.name} has entered ${t.pct}% of the marks expected.`]));
        comp.filter(t => !t.assessments).forEach(t => al.push(['info', `${t.name} has no assessments this term.`]));
        const alerts = D.panel({ title: 'Worth a look', sub: al.length ? `${al.length} item${al.length === 1 ? '' : 's'}` : null, span: 3,
          body: al.length ? el('ul', { class: 'rk-alerts' }, al.slice(0, 40).map(([t, m]) => el('li', { class: 'rk-alert rk-alert--' + t }, icon(t === 'bad' ? 'circle-exclamation' : t === 'warn' ? 'triangle-exclamation' : 'circle-info'), el('span', {}, m)))) : D.empty('Nothing stands out for this selection.', 'circle-check') });

        return [kpis, el('div', { class: 'dgrid dgrid--2' }, gradePanel, classPanel), heatPanel,
          el('div', { class: 'dgrid dgrid--3' }, trendPanel, pfPanel), el('div', { class: 'dgrid dgrid--3' }, compPanel, gender), riskPanel, alerts];
      }
    });
  };
  ELF.pages['statistics'] = { render(root){ run(root); } };
})();
