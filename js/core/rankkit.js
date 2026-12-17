// Shared by the Rankings and Statistics pages: the filter bar (period, term, level), loading from the database, and small helpers.
// All figures come from the database functions _rank_data and _stats_completion, which use the same rules as the class registers.
(function(){
  const { el, icon } = ELF.utils, ui = ELF.ui, D = ELF.dash, V = ELF.viz;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const K = ELF.rk = {};
  K.KINDS = [['welcoming', 'Welcoming tests'], ['midterm', 'Midterm'], ['term', 'End of term'], ['annual', 'Annual']];
  K.F = { year: null, kind: 'term', term: null, level: 'all' };

  K.ordinal = (r, lang) => {
    if (r == null) return '—';
    if (lang === 'fr') return r === 1 ? '1er' : r + 'e';
    const a = r % 100, b = r % 10;
    return r + (a >= 11 && a <= 13 ? 'th' : b === 1 ? 'st' : b === 2 ? 'nd' : b === 3 ? 'rd' : 'th');
  };
  K.pos = (r, n, lang) => (r == null ? '—' : `${K.ordinal(r, lang)} ${lang === 'fr' ? 'sur' : 'of'} ${n}`);
  K.p1 = n => (n == null ? '—' : Number(n).toFixed(1) + '%');
  K.mean = a => { const v = a.filter(x => x != null && !isNaN(x)).map(Number); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  K.isMale = g => /^m/i.test(String(g || '')); K.isFemale = g => /^f/i.test(String(g || ''));

  // Learners of the shown classes, each carrying its class and the size of that class.
  K.learners = d => d.classes.flatMap(c => c.learners.map(l => ({ ...l, class_id: c.class_id, class_name: c.name, level: c.level, lang: c.lang, size: c.learners.length })));
  K.classStats = (c, pass) => {
    const ls = c.learners.filter(l => l.pct != null), n = ls.length;
    const passed = ls.filter(l => Number(l.pct) >= pass).length;
    const top = ls.length ? ls.reduce((m, l) => (Number(l.pct) > Number(m.pct) ? l : m), ls[0]) : null;
    const tops = top ? ls.filter(l => Number(l.pct) === Number(top.pct)) : [];
    const low = ls.length ? ls.reduce((m, l) => (Number(l.pct) < Number(m.pct) ? l : m), ls[0]) : null;
    const lows = low ? ls.filter(l => Number(l.pct) === Number(low.pct)) : [];
    return { n, passed, failed: n - passed, avg: K.mean(ls.map(l => l.pct)), passRate: n ? passed / n * 100 : null, tops, lows,
             boys: ls.filter(l => K.isMale(l.gender)), girls: ls.filter(l => K.isFemale(l.gender)) };
  };

  // mount(root, { title, sub, extra, build(data, extraData) -> Node | Node[] })
  K.mount = async function(root, cfg){
    let opt = null, seq = 0, body = null, bar = null;
    const draw = async () => {
      const my = ++seq;
      if (!opt) return;
      body.replaceChildren(D.skeleton());
      if (K.F.kind !== 'annual' && !K.F.term) { body.replaceChildren(D.empty('This year has no terms yet.', 'calendar')); return; }
      try {
        const args = { p_year: K.F.year, p_kind: K.F.kind, p_term: K.F.kind === 'annual' ? null : K.F.term };
        const [data, extra] = await Promise.all([rpc('_rank_data', args), cfg.extra ? rpc('_stats_completion', { p_year: K.F.year, p_term: K.F.kind === 'annual' ? null : K.F.term }) : Promise.resolve(null)]);
        if (my !== seq) return;
        const shown = { ...data, classes: data.classes.filter(c => K.F.level === 'all' || String(c.level).toLowerCase() === K.F.level) };
        const out = cfg.build(shown, extra, data);
        body.replaceChildren(...[].concat(out));
      } catch (e) { if (my === seq) body.replaceChildren(D.failed(e, draw)); }
    };
    const drawBar = () => {
      const chips = (items, cur, set, disabled) => el('div', { class: 'stu-chips' }, items.map(([k, t, extra]) => el('button', { type: 'button', class: 'chip' + (cur === k ? ' is-on' : ''), disabled: disabled && disabled(k), onclick: () => { set(k); drawBar(); draw(); } }, t, extra || null)));
      const years = opt.years.length > 1 ? D.select({ label: 'Year', value: K.F.year, options: opt.years.map(y => ({ value: y.id, label: y.name + (y.active ? ' (current)' : '') })), onChange: async v => { K.F.year = Number(v); await load(); } }) : null;
      bar.replaceChildren(el('div', { class: 'card__body rk-bar' },
        years,
        chips(K.KINDS.map(([k, t]) => [k, t]), K.F.kind, k => { K.F.kind = k; }),
        K.F.kind === 'annual' ? null : chips(opt.terms.map(t => [t.id, t.name, t.status === 'active' ? el('span', { class: 'chip__n' }, 'now') : null]), K.F.term, k => { K.F.term = k; }),
        chips([['all', 'All'], ['nursery', 'Nursery'], ['primary', 'Primary']], K.F.level, k => { K.F.level = k; })));
    };
    const load = async () => {
      try {
        opt = await rpc('_register_options', { p_year: K.F.year });
        K.F.year = opt.year.id;
        if (!opt.terms.some(t => t.id === K.F.term)) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; K.F.term = t ? t.id : null; }
        drawBar(); await draw();
      } catch (e) { body.replaceChildren(D.failed(e, load)); }
    };
    bar = el('div', { class: 'card rk-barwrap' });
    body = el('div', { class: 'rk-body' });
    root.replaceChildren(ELF.shell.pageHead({ title: cfg.title, sub: cfg.sub }), bar, body);
    await load();
  };
})();
