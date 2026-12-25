// Money dashboards. One builder draws two views:
//  - 'accountant': the accountant's home: greeting, search, today's desk, who to chase
//  - 'finance': the Finance page: no greeting and no search, just the figures, with a Filters button that opens year, term, class and fee type
(function(){
  const { el, icon, fmtDate } = ELF.utils, V = ELF.viz, D = ELF.dash, G = ELF.greet;
  const SEV = { critical: ['Critical', '45+ days'], high: ['High', '30–44 days'], medium: ['Medium', '14–29 days'], recent: ['Recent', 'under 14 days'] };
  const METHOD_ICON = m => /cash/i.test(m) ? 'money-bill-wave' : /mobile|momo/i.test(m) ? 'mobile-screen' : /bank/i.test(m) ? 'building-columns' : 'credit-card';
  const rate = c => c.expected > 0 ? (100 * c.collected) / c.expected : null;
  const status = r => r == null ? ['No fees', ''] : r >= 75 ? ['On track', 'is-ok'] : r >= 40 ? ['Behind', 'is-warn'] : ['At risk', 'is-bad'];

  // ───────────────────────── pieces shared by both views ─────────────────────────
  function panels(d, full){
    const k = d.kpi || {}, collPct = rate({ expected: k.expected, collected: k.collected });
    const vsYesterday = k.yesterday > 0 ? ((k.today - k.yesterday) / k.yesterday) * 100 : null, monthDelta = k.last_month > 0 ? ((k.month - k.last_month) / k.last_month) * 100 : null;
    const P = {};
    const hasTrend = (d.trend || []).some(x => x.amount > 0);
    P.trend = D.panel({ title: 'Collection trend', sub: 'Money received each month, last 6 months', span: 2,
      body: hasTrend ? V.area((d.trend || []).map(x => ({ label: x.label, value: x.amount, tip: `${x.label}\n${V.rwf(x.amount)}\n${x.n} payments` })), { fmt: v => V.rwf(v, true), color: 'var(--d-accent)' }) : D.empty('No payments in the last six months.', 'chart-line'),
      foot: k.month || k.last_month ? `This month ${V.rwf(k.month, true)}` + (monthDelta == null ? '' : ` · ${monthDelta >= 0 ? 'up' : 'down'} ${V.fmt(Math.abs(monthDelta), 0)}% on last month (${V.rwf(k.last_month, true)})`) : null });

    P.ring = D.panel({ title: 'Collection rate', sub: 'Collected against expected',
      body: el('div', { class: 'dpanel__split' }, V.ring(collPct, { size: 116, thick: 12, color: 'var(--d-accent)', sub: 'collected' }),
        el('div', {}, V.legend([{ label: 'Collected', value: k.collected, display: V.rwf(k.collected, true), color: 'var(--d-accent)' }, { label: 'Outstanding', value: k.pending, display: V.rwf(k.pending, true), color: 'var(--viz-2)' }, { label: 'Paid in full', display: V.fmt(k.paid_up) + ' learners', color: 'var(--viz-3)' }]))) });

    P.today = D.panel({ title: 'Received today', sub: k.today_n ? `${V.fmt(k.today_n)} payments · ${V.rwf(k.today)}` + (vsYesterday == null ? '' : ` · ${vsYesterday >= 0 ? 'up' : 'down'} ${V.fmt(Math.abs(vsYesterday), 0)}% on yesterday`) : 'No payments yet today', span: full ? 1 : 2,
      body: (d.today || []).length ? el('ul', { class: 'dfeed' }, ...d.today.map(p => el('li', {}, el('span', { class: 'dfeed__dot tone-ok' }, icon(METHOD_ICON(p.method))),
        el('span', { class: 'dfeed__txt' }, el('b', {}, p.student || 'Unknown learner'), el('small', {}, `${p.class || ''} · ${p.method || ''}${p.by ? ' · ' + p.by : ''}`)), el('span', { class: 'dfeed__at' }, el('b', {}, V.rwf(p.amount, true)), ' ', p.time)))) : D.empty('Payments recorded today will appear here.', 'cash-register') });

    const sevKeys = ['critical', 'high', 'medium', 'recent'];
    P.chase = D.panel({ title: 'Who to chase', sub: 'Learners past their due date, longest first', span: 2,
      body: el('div', {}, el('div', { class: 'dsev' }, ...sevKeys.map(key => { const s = (d.severity || {})[key] || { n: 0, amount: 0 };
          return el('div', { class: 'dsev__t' + (key === 'critical' ? ' is-crit' : key === 'high' ? ' is-high' : ''), 'data-tip': `${SEV[key][0]}: ${SEV[key][1]} overdue\n${V.rwf(s.amount)}` }, el('b', {}, V.fmt(s.n)), el('span', {}, SEV[key][0]), el('small', {}, V.rwf(s.amount, true))); })),
        (d.overdue || []).length ? el('div', { class: 'dscroll', style: 'margin-top:14px' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ...['Learner', 'Overdue', 'Balance', 'Contact'].map((h, i) => el('th', { class: i === 2 ? 'num' : '' }, h)))),
          el('tbody', {}, ...d.overdue.map(o => el('tr', {}, el('td', {}, el('span', { class: 'name' }, o.name), el('small', {}, o.class)), el('td', {}, el('span', { class: 'dchip ' + (o.severity === 'critical' ? 'is-bad' : o.severity === 'high' ? 'is-warn' : '') }, o.days + ' days')),
            el('td', { class: 'num' }, V.rwf(o.balance, true)), el('td', {}, o.phone ? el('a', { href: 'tel:' + o.phone, style: 'color:var(--accent-text);font-weight:600' }, icon('phone'), ' ', o.phone) : el('small', {}, 'No phone'))))))) : D.empty('Nobody is past their due date.', 'face-smile')) });

    const classes = (d.classes || []).filter(c => c.expected > 0);
    P.byClass = D.panel({ title: 'Collection by class', sub: 'Paid against outstanding', span: 2,
      body: classes.length ? V.stack(classes.map(c => ({ label: c.name, a: c.collected, b: Math.max(c.balance, 0), aLabel: 'Collected', bLabel: 'Outstanding', sub: `${c.with_balance} of ${c.learners} learners owe` })), { aTone: 'ok' }) : D.empty('No fees for this selection.', 'school') });

    // classes in order of how much of their fees came in
    const ranked = classes.map(c => ({ ...c, r: rate(c) })).sort((a, b) => b.r - a.r);
    const MEDAL = ['#d9a21b', '#9aa3b2', '#b87333'];
    P.rank = full
      ? D.panel({ title: 'Class ranking', sub: 'Best collection rate first', span: 2,
          body: ranked.length ? el('div', { class: 'dscroll' }, el('table', { class: 'dtable dtable--rank' }, el('thead', {}, el('tr', {}, ...['#', 'Class', 'Expected', 'Collected', 'Balance', 'Rate', 'Status'].map((h, i) => el('th', { class: i >= 2 && i <= 4 ? 'num' : '' }, h)))),
            el('tbody', {}, ...ranked.map((c, i) => { const st = status(c.r); return el('tr', {}, el('td', {}, i < 3 ? el('span', { class: 'drank', style: `--m:${MEDAL[i]}` }, icon('medal')) : el('span', { class: 'drank drank--n' }, String(i + 1))),
              el('td', {}, el('span', { class: 'name' }, c.name), el('small', {}, `${c.with_balance} of ${c.learners} owe`)), el('td', { class: 'num' }, V.rwf(c.expected, true)), el('td', { class: 'num' }, V.rwf(c.collected, true)), el('td', { class: 'num' }, V.rwf(c.balance, true)),
              el('td', {}, el('span', { class: 'dbar' }, el('i', { style: `width:${Math.min(c.r || 0, 100)}%` })), el('small', { class: 'dbar__t' }, V.pct(c.r, 0))), el('td', {}, el('span', { class: 'dchip ' + st[1] }, st[0]))); })))) : D.empty('No fees for this selection.', 'ranking-star') })
      : D.panel({ title: 'Class ranking', sub: 'Best collection rate first', body: D.ranks(ranked.slice(0, 7).map(c => ({ name: c.name, sub: `${V.rwf(c.collected, true)} of ${V.rwf(c.expected, true)}`, value: V.pct(c.r, 0), tone: c.r >= 75 ? 'good' : c.r >= 40 ? 'warn' : 'bad' })), { empty: 'No fees yet.' }) });

    const meths = d.methods || [];
    P.methods = D.panel({ title: 'How people pay', sub: 'Share of money received',
      body: meths.length ? el('div', { class: 'dpanel__split' }, V.donut(meths.map(m => ({ label: m.method, value: m.amount })), { size: 140, thick: 18, center: { big: V.fmt(meths.length), small: meths.length === 1 ? 'method' : 'methods' } }), V.legend(meths.map(m => ({ label: m.method, display: V.rwf(m.amount, true), value: m.amount })))) : D.empty('No payments yet.', 'credit-card') });

    const cats = d.categories || [];
    P.cats = D.panel({ title: 'By fee type', sub: 'What the money is for',
      body: cats.length ? V.stack(cats.map(c => ({ label: c.name, a: c.collected || 0, b: Math.max((c.expected || 0) - (c.collected || 0), 0), aLabel: 'Collected', bLabel: 'Outstanding', sub: V.rwf(c.collected, true) + ' of ' + V.rwf(c.expected, true) })), { aTone: 'ok' }) : D.empty('No fee types in this selection.', 'tags') });

    P.recent = D.panel({ title: 'Latest payments', sub: 'The ten most recent', span: full ? 3 : 2,
      body: (d.recent || []).length ? el('div', { class: 'dscroll' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ...['Date', 'Learner', 'Method', 'Receipt', 'Amount'].map((h, i) => el('th', { class: i === 4 ? 'num' : '' }, h)))),
        el('tbody', {}, ...d.recent.map(p => el('tr', {}, el('td', {}, fmtDate(p.date)), el('td', {}, el('span', { class: 'name' }, p.student || '—'), el('small', {}, p.class || '')), el('td', {}, icon(METHOD_ICON(p.method)), ' ', p.method || ''), el('td', {}, p.receipt || '—'), el('td', { class: 'num' }, V.rwf(p.amount))))))) : D.empty('No payments recorded yet.', 'receipt') });

    P.quick = D.panel({ title: 'Quick actions', span: 3, body: D.quick([{ page: 'record-payment', label: 'Record payment', ic: 'hand-holding-dollar' }, { page: 'receipts', label: 'Receipts', ic: 'receipt' }, { page: 'balances', label: 'Balances', ic: 'scale-balanced' }, { page: 'statements', label: 'Statements', ic: 'file-invoice' }, { page: 'fee-waivers', label: 'Fee waivers', ic: 'hand-holding-heart' }, { page: 'payment-reversals', label: 'Reversals', ic: 'rotate-left' }]) });
    return P;
  }

  // ───────────────────────── the accountant's home ─────────────────────────
  function accountantView(d, again){
    const k = d.kpi || {}, P = panels(d, false), wd = G.now().wd;
    const crit = ((d.severity || {}).critical || { n: 0 }).n, monthDelta = k.last_month > 0 ? ((k.month - k.last_month) / k.last_month) * 100 : null;
    const msg = G.pick([
      k.today_n > 0 && `You have received ${V.rwf(k.today)} from ${k.today_n} payment${k.today_n === 1 ? '' : 's'} today.`,
      crit > 0 && `${V.fmt(crit)} learner${crit === 1 ? ' is' : 's are'} more than 45 days late. A good day to follow up.`,
      wd >= 1 && wd <= 5 && !k.today_n && 'No payments recorded yet today. Open the desk when the first family arrives.',
      monthDelta != null && monthDelta > 0 && `This month you have collected ${V.rwf(k.month, true)}, up ${V.fmt(monthDelta, 0)}% on last month.`,
      k.overdue_n > 0 && `${V.fmt(k.overdue_n)} learners are past their due date, owing ${V.rwf(k.overdue, true)} together.`,
      ...G.termLines(null)]);
    const hero = D.hero({ eyebrow: 'Accountant', ic: 'cash-register', message: msg, refresh: again,
      stats: [{ label: 'Collected today', value: V.rwf(k.today, true) }, { label: 'Payments today', value: V.fmt(k.today_n) }, { label: 'Learners owing', value: V.fmt(k.with_balance) }] });
    const search = D.search({ kinds: ['learner', 'guardian', 'family', 'fee', 'receipt'] });
    const collPct = rate({ expected: k.expected, collected: k.collected }), trendVals = (d.trend || []).map(x => x.amount);
    const kpis = el('div', { class: 'dgrid dgrid--4' },
      D.kpi({ label: 'Collected today', count: k.today, fmt: v => V.rwf(v, true), ic: 'cash-register', trend: k.yesterday > 0 ? D.trend(k.today, k.yesterday) : null, note: `${V.fmt(k.today_n)} payment${k.today_n === 1 ? '' : 's'} today · ${V.rwf(k.yesterday, true)} yesterday` }),
      D.kpi({ label: 'This month', count: k.month, fmt: v => V.rwf(v, true), ic: 'calendar-days', trend: k.last_month > 0 ? D.trend(k.month, k.last_month) : null, note: `Last month: ${V.rwf(k.last_month, true)}`, graph: trendVals.some(v => v > 0) ? V.spark(trendVals, { color: 'var(--d-accent)' }) : null }),
      D.kpi({ label: 'Outstanding', count: k.pending, fmt: v => V.rwf(v, true), ic: 'hourglass-half', tone: k.pending > 0 ? null : 'good', note: `${V.fmt(k.with_balance)} learners with a balance` + (collPct == null ? '' : ` · ${V.pct(collPct, 0)} collected`) }),
      D.kpi({ label: 'Overdue', count: k.overdue, fmt: v => V.rwf(v, true), ic: 'triangle-exclamation', tone: k.overdue_n > 0 ? 'bad' : 'good', note: `${V.fmt(k.overdue_n)} learners past their due date` }));
    return [hero, search, kpis, el('div', { class: 'dgrid dgrid--3' }, P.today, P.ring, P.chase, P.methods, P.rank, P.recent, P.quick)];
  }

  // ───────────────────────── the Finance page ─────────────────────────
  function financeView(d, again, ctx){
    const k = d.kpi || {}, P = panels(d, true), opts = d.options || {}, years = d.years || [];
    const nameOf = (list, id) => { const f = (list || []).find(x => String(x.id) === String(id)); return f ? f.name : null; };
    const active = [];
    if (ctx.year) active.push(['year', 'Year ' + (nameOf(years, ctx.year) || '')]);
    if (ctx.term) active.push(['term', nameOf(opts.terms, ctx.term) || 'Term']);
    if (ctx.cls) active.push(['cls', nameOf(opts.classes, ctx.cls) || 'Class']);
    if (ctx.cat) active.push(['cat', nameOf(opts.categories, ctx.cat) || 'Fee type']);

    const openFilters = () => {
      const draft = { year: ctx.year, term: ctx.term, cls: ctx.cls, cat: ctx.cat };
      const sel = (key, label, list, all) => { const s = el('select', { class: 'input', id: 'ff-' + key }, el('option', { value: '' }, all), ...list.map(o => el('option', { value: o.id }, o.name)));
        s.value = draft[key] == null ? '' : String(draft[key]); s.addEventListener('change', () => { draft[key] = s.value === '' ? null : s.value; if (key === 'year') { draft.term = null; draft.cls = null; ['term', 'cls'].forEach(x => { const e2 = document.getElementById('ff-' + x); if (e2) { e2.value = ''; e2.disabled = true; } }); note.hidden = false; } });
        return el('div', { class: 'field' }, el('label', { for: 'ff-' + key }, label), s); };
      const note = el('p', { class: 'ffnote', hidden: true }, icon('circle-info'), 'The term and class lists belong to the year, so they are cleared. Choose them again after applying.');
      const body = el('div', { class: 'ffbody' }, sel('year', 'Academic year', years.map(y => ({ id: y.id, name: y.name + (y.active ? ' (current)' : '') })), 'Current year'), sel('term', 'Term', opts.terms || [], 'Whole year'), sel('cls', 'Class', opts.classes || [], 'All classes'), sel('cat', 'Fee type', opts.categories || [], 'All fee types'), note);
      ELF.ui.modal({ title: 'Filters', body, actions: [
        { label: 'Clear all', kind: 'ghost', onclick: () => ctx.set({ year: null, term: null, cls: null, cat: null }) },
        { label: 'Apply filters', onclick: () => ctx.set(draft) }] });
    };

    const chips = active.map(([key, text]) => el('span', { class: 'dfin__chip' }, text, el('button', { type: 'button', 'aria-label': 'Remove ' + text, onclick: () => ctx.set({ [key]: null, ...(key === 'year' ? { term: null, cls: null } : {}) }) }, icon('xmark'))));
    const bar = el('div', { class: 'dfin' },
      el('div', { class: 'dfin__id' }, el('h2', {}, 'Finance'), el('p', {}, `${d.year ? d.year.name : 'No active year'}${d.term ? ' · ' + d.term.name : ' · whole year'}`)),
      el('div', { class: 'dfin__acts' }, D.refreshBtn(again), el('button', { class: 'btn btn--soft', type: 'button', onclick: openFilters }, icon('sliders'), ' Filters', active.length ? el('span', { class: 'dfin__n' }, String(active.length)) : null)),
      chips.length ? el('div', { class: 'dfin__chips' }, ...chips, el('button', { class: 'dfin__clear', type: 'button', onclick: () => ctx.set({ year: null, term: null, cls: null, cat: null }) }, 'Clear all')) : null);

    const collPct = rate({ expected: k.expected, collected: k.collected }), trendVals = (d.trend || []).map(x => x.amount);
    const kpis = el('div', { class: 'dgrid dgrid--3 dgrid--six' },
      D.kpi({ label: 'Expected', count: k.expected, fmt: v => V.rwf(v, true), ic: 'file-invoice-dollar', note: `${V.fmt(k.learners)} learners billed` }),
      D.kpi({ label: 'Collected', count: k.collected, fmt: v => V.rwf(v, true), ic: 'sack-dollar', trend: k.last_month > 0 ? D.trend(k.month, k.last_month) : null, note: collPct == null ? '' : V.pct(collPct, 1) + ' of expected', noteTone: collPct >= 75 ? 'good' : collPct >= 40 ? 'warn' : 'bad', graph: trendVals.some(v => v > 0) ? V.spark(trendVals, { color: 'var(--d-accent)' }) : null }),
      D.kpi({ label: 'Outstanding', count: k.pending, fmt: v => V.rwf(v, true), ic: 'hourglass-half', tone: k.pending > 0 ? null : 'good', note: `${V.fmt(k.with_balance)} learners with a balance` }),
      D.kpi({ label: 'Overdue', count: k.overdue, fmt: v => V.rwf(v, true), ic: 'triangle-exclamation', tone: k.overdue_n > 0 ? 'bad' : 'good', note: `${V.fmt(k.overdue_n)} learners past their due date` }),
      D.kpi({ label: 'Waived', count: k.waived, fmt: v => V.rwf(v, true), ic: 'hand-holding-heart', note: k.waived_n ? `${V.fmt(k.waived_n)} learners benefit` : 'No waivers in this view' }),
      D.kpi({ label: 'Paid in full', count: k.paid_up, fmt: V.fmt, ic: 'circle-check', tone: 'good', note: k.learners ? `${V.pct((100 * k.paid_up) / k.learners, 0)} of billed learners` : '' }));

    return [bar, kpis, el('div', { class: 'dgrid dgrid--3' }, P.trend, P.ring, P.rank, P.methods, P.chase, P.cats, P.recent, P.quick)];
  }

  function mount(root, mode){
    const ctx = { year: null, term: null, cls: null, cat: null, set(p){ Object.assign(ctx, p); h.refresh(); } };
    const h = D.mount(root, { dash: mode === 'finance' ? 'finance' : 'accountant',
      load: async () => {
        const args = { p_year: ctx.year ? +ctx.year : null, p_term: ctx.term ? +ctx.term : null, p_class: ctx.cls ? +ctx.cls : null, p_category: ctx.cat ? +ctx.cat : null };
        const [d, years] = await Promise.all([ELF.api.rpc('_dash_finance', args), mode === 'finance' ? ELF.api.rpc('_dash_finance_years', {}).catch(() => []) : Promise.resolve([])]);
        d.years = years || []; return d; },
      build: (d, again) => mode === 'finance' ? financeView(d, again, ctx) : accountantView(d, again), auto: 120000 });
  }

  ELF.pages._dashAccountant = root => mount(root, 'accountant');
  ELF.pages._dashFinance = root => mount(root, 'finance');
})();
