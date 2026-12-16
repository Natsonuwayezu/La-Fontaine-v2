// Finance dashboards. One builder draws two views:
//  - 'accountant': the accountant's home (today's desk, who to chase, quick actions)
//  - 'finance': the full finance dashboard with filters (term, class, fee type)
(function(){
  const { el, icon, fmtDate } = ELF.utils, V = ELF.viz, D = ELF.dash;
  const SEV = { critical: ['Critical', '45+ days'], high: ['High', '30–44 days'], medium: ['Medium', '14–29 days'], recent: ['Recent', 'under 14 days'] };
  const METHOD_ICON = m => /cash/i.test(m) ? 'money-bill-wave' : /mobile|momo/i.test(m) ? 'mobile-screen' : /bank/i.test(m) ? 'building-columns' : 'credit-card';

  function build(mode, d, again, ctx){
    const k = d.kpi || {}, full = mode === 'finance';
    const collPct = k.expected > 0 ? (100 * k.collected) / k.expected : null;
    const vsYesterday = k.yesterday > 0 ? ((k.today - k.yesterday) / k.yesterday) * 100 : null;
    const monthDelta = k.last_month > 0 ? ((k.month - k.last_month) / k.last_month) * 100 : null;

    const hero = D.hero({ eyebrow: full ? 'Finance' : 'Accountant', sub: `${d.year ? d.year.name : 'No active year'}${d.term ? ' · ' + d.term.name : ''} · ${ELF.utils.todayLong()}`,
      stats: [{ label: 'Collected today', value: V.rwf(k.today, true) }, { label: 'Payments today', value: V.fmt(k.today_n) }, { label: 'Learners owing', value: V.fmt(k.with_balance) }], actions: [D.refreshBtn(again)] });

    const filters = full ? el('div', { class: 'dfilters' },
      D.select({ label: 'Term', value: ctx.term, options: [{ value: '', label: 'Whole year' }, ...(d.options.terms || []).map(t => ({ value: t.id, label: t.name }))], onChange: v => ctx.set({ term: v }) }),
      D.select({ label: 'Class', value: ctx.cls, options: [{ value: '', label: 'All classes' }, ...(d.options.classes || []).map(c => ({ value: c.id, label: c.name }))], onChange: v => ctx.set({ cls: v }) }),
      D.select({ label: 'Fee type', value: ctx.cat, options: [{ value: '', label: 'All fees' }, ...(d.options.categories || []).map(c => ({ value: c.id, label: c.name }))], onChange: v => ctx.set({ cat: v }) }),
      el('span', { class: 'spacer' }), el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => ctx.set({ term: null, cls: null, cat: null }) }, icon('filter-circle-xmark'), ' Clear')) : null;

    const trendVals = (d.trend || []).map(x => x.amount);
    const kpis = el('div', { class: 'dgrid dgrid--4' },
      D.kpi({ label: 'Expected', count: k.expected, fmt: v => V.rwf(v, true), ic: 'file-invoice-dollar', note: `${V.fmt(k.learners)} learners billed` + (k.waived_n ? ` · ${V.rwf(k.waived, true)} waived` : '') }),
      D.kpi({ label: 'Collected', count: k.collected, fmt: v => V.rwf(v, true), ic: 'sack-dollar', note: collPct == null ? '' : V.pct(collPct, 1) + ' of expected', noteTone: collPct >= 75 ? 'good' : collPct >= 40 ? 'warn' : 'bad', spark: V.spark(trendVals, { color: 'var(--d-accent)' }) }),
      D.kpi({ label: 'Outstanding', count: k.pending, fmt: v => V.rwf(v, true), ic: 'hourglass-half', note: `${V.fmt(k.with_balance)} learners with a balance`, tone: k.pending > 0 ? null : 'good' }),
      D.kpi({ label: 'Overdue', count: k.overdue, fmt: v => V.rwf(v, true), ic: 'triangle-exclamation', note: `${V.fmt(k.overdue_n)} learners past their due date`, tone: k.overdue_n > 0 ? 'bad' : 'good' }));

    const trend = D.panel({ title: 'Collection trend', sub: 'Money received each month, last 6 months', span: 2,
      body: (d.trend || []).some(x => x.amount > 0) ? V.area((d.trend || []).map(x => ({ label: x.label, value: x.amount, tip: `${x.label}\n${V.rwf(x.amount)}\n${x.n} payments` })), { fmt: v => V.rwf(v, true), color: 'var(--d-accent)' }) : D.empty('No payments in the last six months.', 'chart-line'),
      foot: k.month || k.last_month ? `This month ${V.rwf(k.month, true)}` + (monthDelta == null ? '' : ` · ${monthDelta >= 0 ? '▲' : '▼'} ${V.fmt(Math.abs(monthDelta), 0)}% against last month (${V.rwf(k.last_month, true)})`) : null });

    const ring = D.panel({ title: 'Collection rate', sub: 'Collected against expected',
      body: el('div', { class: 'dpanel__split' }, V.ring(collPct, { size: 116, thick: 12, color: 'var(--d-accent)', sub: 'collected' }),
        el('div', {}, V.legend([{ label: 'Collected', value: k.collected, display: V.rwf(k.collected, true), color: 'var(--d-accent)' }, { label: 'Outstanding', value: k.pending, display: V.rwf(k.pending, true), color: 'var(--viz-2)' }, { label: 'Paid in full', display: V.fmt(k.paid_up) + ' learners', color: 'var(--viz-3)' }]))) });

    const today = D.panel({ title: 'Received today', sub: k.today_n ? `${V.fmt(k.today_n)} payments · ${V.rwf(k.today)}` + (vsYesterday == null ? '' : ` · ${vsYesterday >= 0 ? '▲' : '▼'} ${V.fmt(Math.abs(vsYesterday), 0)}% against yesterday`) : 'No payments yet today', span: full ? 1 : 2,
      body: (d.today || []).length ? el('ul', { class: 'dfeed' }, ...d.today.map(p => el('li', {}, el('span', { class: 'dfeed__dot tone-ok' }, icon(METHOD_ICON(p.method))), el('span', { class: 'dfeed__txt' }, el('b', {}, p.student || 'Unknown learner'), el('small', {}, `${p.class || ''} · ${p.method || ''}${p.by ? ' · ' + p.by : ''}`)), el('b', { class: 'dstat__v', style: 'font-size:.9rem;white-space:nowrap' }, V.rwf(p.amount, true))))) : D.empty('The desk is quiet so far today.', 'mug-hot') });

    const sevKeys = ['critical', 'high', 'medium', 'recent'];
    const overdue = D.panel({ title: 'Who to chase', sub: 'Learners past their due date, longest first', span: 2,
      body: el('div', {}, el('div', { class: 'dsev' }, ...sevKeys.map(key => { const s = (d.severity || {})[key] || { n: 0, amount: 0 }; return el('div', { class: 'dsev__t' + (key === 'critical' ? ' is-crit' : key === 'high' ? ' is-high' : ''), 'data-tip': `${SEV[key][0]}: ${SEV[key][1]} overdue\n${V.rwf(s.amount)}` }, el('b', {}, V.fmt(s.n)), el('span', {}, SEV[key][0]), el('small', {}, V.rwf(s.amount, true))); })),
        (d.overdue || []).length ? el('div', { class: 'dscroll', style: 'margin-top:14px' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ...['Learner', 'Overdue', 'Balance', 'Contact'].map((h, i) => el('th', { class: i === 2 ? 'num' : '' }, h)))),
          el('tbody', {}, ...d.overdue.map(o => el('tr', {}, el('td', {}, el('span', { class: 'name' }, o.name), el('small', {}, o.class)), el('td', {}, el('span', { class: 'dchip ' + (o.severity === 'critical' ? 'is-bad' : o.severity === 'high' ? 'is-warn' : '') }, o.days + ' days')),
            el('td', { class: 'num' }, V.rwf(o.balance, true)), el('td', {}, o.phone ? el('a', { href: 'tel:' + o.phone, style: 'color:var(--accent-text);font-weight:600' }, icon('phone'), ' ', o.phone) : el('small', {}, 'No phone')))))) ) : D.empty('Nobody is past their due date.', 'face-smile')) });

    const classes = (d.classes || []).filter(c => c.expected > 0);
    const byClass = D.panel({ title: 'Collection by class', sub: 'Paid against outstanding', span: 2,
      body: classes.length ? V.stack(classes.map(c => ({ label: c.name, a: c.collected, b: Math.max(c.balance, 0), aLabel: 'Collected', bLabel: 'Outstanding', sub: `${c.with_balance} of ${c.learners} learners owe` })), { aTone: 'ok' }) : D.empty('No fees for this selection.', 'school') });

    const meths = d.methods || [];
    const methods = D.panel({ title: 'How people pay', sub: 'Share of money received',
      body: meths.length ? el('div', { class: 'dpanel__split' }, V.donut(meths.map(m => ({ label: m.method, value: m.amount })), { size: 140, thick: 18, center: { big: V.fmt(meths.length), small: meths.length === 1 ? 'method' : 'methods' } }),
        V.legend(meths.map(m => ({ label: m.method, display: V.rwf(m.amount, true), value: m.amount })))) : D.empty('No payments yet.', 'credit-card') });

    const cats = d.categories || [];
    const catPanel = D.panel({ title: 'By fee type', sub: 'What the money is for',
      body: cats.length ? V.stack(cats.map(c => ({ label: c.name, a: c.collected || 0, b: Math.max((c.expected || 0) - (c.collected || 0), 0), aLabel: 'Collected', bLabel: 'Outstanding', sub: V.rwf(c.collected, true) + ' of ' + V.rwf(c.expected, true) })), { aTone: 'ok' }) : D.empty('No fee types in this selection.', 'tags') });

    const recent = D.panel({ title: 'Latest payments', sub: 'The ten most recent', span: full ? 2 : 3,
      body: (d.recent || []).length ? el('div', { class: 'dscroll' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ...['Date', 'Learner', 'Method', 'Receipt', 'Amount'].map((h, i) => el('th', { class: i === 4 ? 'num' : '' }, h)))),
        el('tbody', {}, ...d.recent.map(p => el('tr', {}, el('td', {}, fmtDate(p.date)), el('td', {}, el('span', { class: 'name' }, p.student || '—'), el('small', {}, p.class || '')), el('td', {}, icon(METHOD_ICON(p.method)), ' ', p.method || ''), el('td', {}, p.receipt || '—'), el('td', { class: 'num' }, V.rwf(p.amount))))))) : D.empty('No payments recorded.', 'receipt') });

    const quick = D.panel({ title: 'Quick actions', span: 3, body: D.quick([{ page: 'record-payment', label: 'Record payment', ic: 'hand-holding-dollar' }, { page: 'receipts', label: 'Receipts', ic: 'receipt' }, { page: 'balances', label: 'Balances', ic: 'scale-balanced' }, { page: 'statements', label: 'Statements', ic: 'file-invoice' }, { page: 'fee-waivers', label: 'Waivers', ic: 'ban' }, { page: 'payment-reversals', label: 'Reversals', ic: 'rotate-left' }]) });

    const rows = full
      ? [trend, ring, byClass, methods, overdue, catPanel, today, recent, quick]
      : [today, ring, overdue, methods, trend, byClass, recent, quick];
    return [hero, filters, kpis, el('div', { class: 'dgrid dgrid--3' }, ...rows)].filter(Boolean);
  }

  function mount(root, mode){
    const ctx = { term: null, cls: null, cat: null, set(p){ Object.assign(ctx, p); h.refresh(); } };
    let last = null;
    const h = D.mount(root, { dash: mode === 'finance' ? 'finance' : 'accountant',
      load: async () => { const args = { p_year: null, p_term: ctx.term ? +ctx.term : null, p_class: ctx.cls ? +ctx.cls : null, p_category: ctx.cat ? +ctx.cat : null }; last = await ELF.api.rpc('_dash_finance', args); return last; },
      build: (d, again) => build(mode, d, again, ctx), auto: 120000 });
  }

  ELF.pages._dashAccountant = root => mount(root, 'accountant');
  ELF.pages._dashFinance = root => mount(root, 'finance');
})();
