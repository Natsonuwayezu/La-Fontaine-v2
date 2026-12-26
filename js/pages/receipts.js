// Receipts: every payment received, with the day's totals by method. Open one to see it and print it (reprints say DUPLICATE).
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const iso = d => d.toLocaleDateString('en-CA');
  const day = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const METHOD = { cash: 'Cash', mobile_money: 'Mobile Money', bank_transfer: 'Bank Transfer' };
  const PAGE = 50;
  const F = { q: '', method: '', from: iso(new Date()), to: iso(new Date()), status: 'valid', range: 'today' };
  let host = null, data = null, rows = [], listHost = null, timer = null, token = 0;

  function setRange(k){
    const t = new Date(); F.range = k;
    if (k === 'today') { F.from = F.to = iso(t); }
    else if (k === 'week') { const d = new Date(t); d.setDate(t.getDate() - ((t.getDay() + 6) % 7)); F.from = iso(d); F.to = iso(t); }
    else if (k === 'month') { F.from = iso(new Date(t.getFullYear(), t.getMonth(), 1)); F.to = iso(t); }
    else if (k === 'all') { F.from = F.to = ''; }
  }
  const call = offset => rpc('_receipts_list', { p_year: null, p_q: F.q || null, p_method: F.method || null, p_from: F.from || null, p_to: F.to || null, p_status: F.status, p_limit: PAGE, p_offset: offset });

  async function load(){
    const my = ++token; if (!data) host.replaceChildren(D.skeleton());
    const d = await call(0); if (my !== token) return; data = d; rows = d.rows.slice(); draw();
  }

  async function openOne(id){
    try { ELF.receipt.show(await rpc('_receipt_get', { p_payment: id })); } catch (e) { ui.toast(ui.errText(e), 'bad'); }
  }

  function table(){
    if (!rows.length) return ui.empty({ icon: 'receipt', title: 'No receipts for this selection', text: F.range === 'today' ? 'Nothing has been recorded today yet. Choose "This month" or "All" to look further back.' : 'Change the dates or the filters above.' });
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table rc-table' },
      el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Receipt'), ...['Date', 'Learner', 'Amount', 'Method', 'Reference', 'Received by'].map((h, i) => el('th', { class: 'md-col' + (i === 3 ? ' rc-num' : '') }, h)))),
      el('tbody', {}, rows.map(r => el('tr', { class: 'rc-row' + (r.status === 'reversed' ? ' is-rev' : ''), tabindex: 0, onclick: () => openOne(r.id), onkeydown: e => { if (e.key === 'Enter') openOne(r.id); } },
        el('td', { class: 'md-sticky md-name' }, r.receipt_no, r.status === 'reversed' ? el('small', { class: 'rc-tag' }, 'reversed') : (r.prints ? el('small', {}, `printed ${r.prints}×`) : el('small', { class: 'rc-new' }, 'not printed'))),
        el('td', {}, day(r.paid_on)), el('td', {}, r.name, el('small', {}, `${r.code} · ${r.class_name || ''}`)),
        el('td', { class: 'rc-num' }, rwf(r.amount)), el('td', {}, METHOD[r.method] || ''), el('td', {}, r.reference || '—'), el('td', {}, r.received_by || '—'))))));
  }

  function drawList(){
    const total = data.total_rows;
    listHost.replaceChildren(table(), el('div', { class: 'fb-foot' }, el('span', { class: 'faint small' }, rows.length ? `Showing ${rows.length} of ${total}` : ''),
      rows.length < total ? ELF.uk.nextButton({ small: true, label: 'Show more', onClick: async e => { e.currentTarget.disabled = true; try { const d = await call(rows.length); rows = rows.concat(d.rows); drawList(); } catch (x) { ui.toast(ui.errText(x), 'bad'); } } }) : null));
  }

  function draw(){
    const t = data.totals;
    const ranges = el('div', { class: 'fb-chips stu-chips', role: 'group', 'aria-label': 'Period' }, [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All year']].map(([k, label]) =>
      el('button', { type: 'button', class: 'chip' + (F.range === k ? ' is-on' : ''), onclick: () => { setRange(k); load(); } }, label)));
    const from = el('input', { type: 'date', class: 'input', value: F.from, 'aria-label': 'From' }), to = el('input', { type: 'date', class: 'input', value: F.to, 'aria-label': 'To' });
    from.onchange = () => { F.from = from.value; F.range = 'custom'; load(); }; to.onchange = () => { F.to = to.value; F.range = 'custom'; load(); };
    const method = D.select({ label: 'Method', value: F.method, options: [{ value: '', label: 'All methods' }, ...Object.entries(METHOD).map(([value, label]) => ({ value, label }))], onChange: v => { F.method = v; load(); } });
    const status = D.select({ label: 'Show', value: F.status, options: [{ value: 'valid', label: 'Valid receipts' }, { value: 'reversed', label: 'Reversed' }, { value: 'all', label: 'All' }], onChange: v => { F.status = v; load(); } });
    const search = el('input', { type: 'search', class: 'input fb-search', placeholder: 'Receipt no, name, code or reference', 'aria-label': 'Search receipts', value: F.q });
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { F.q = search.value.trim(); load(); }, 350); };
    listHost = el('div', { class: 'fb-list' });
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Receipts', sub: `${data.year.name} · payments received`, actions: ELF.auth && ['accountant', 'admin', 'super_admin'].includes(ELF.state.user && ELF.state.user.role) ? [el('a', { class: 'btn btn--primary', href: '#/record-payment' }, icon('plus'), 'Record payment')] : [] }),
      el('div', { class: 'dgrid dgrid--4' },
        D.kpi({ label: 'Received', value: rwf(t.amount), ic: 'hand-holding-dollar', tone: 'good', note: `RWF · ${t.count} receipt${t.count === 1 ? '' : 's'}` }),
        D.kpi({ label: 'Cash', value: rwf(t.cash), ic: 'money-bill', note: 'RWF in the drawer' }),
        D.kpi({ label: 'Mobile Money', value: rwf(t.mobile_money), ic: 'mobile-screen-button', note: 'RWF' }),
        D.kpi({ label: 'Bank Transfer', value: rwf(t.bank_transfer), ic: 'building-columns', note: 'RWF' })),
      el('div', { class: 'card fb-card' }, el('div', { class: 'card__body' },
        el('div', { class: 'fb-bar' }, ranges, search),
        el('div', { class: 'fb-filters' }, from, to, method, status), listHost)));
    drawList();
  }

  ELF.pages['receipts'] = { async render(root){ host = root; data = null; rows = []; if (ELF.handoff && ELF.handoff.q) { F.q = ELF.handoff.q; F.range = 'all'; F.from = ''; F.to = ''; ELF.handoff = null; } try { await load(); } catch (e) { host.replaceChildren(D.failed(e, () => ELF.pages['receipts'].render(root))); } } };
})();
