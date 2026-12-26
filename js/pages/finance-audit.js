// Finance audit: who did what to money (payments, prints, fee changes, requests). Administrators and the super administrator.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const iso = d => d.toLocaleDateString('en-CA');
  const METHOD = { cash: 'Cash', mobile_money: 'Mobile Money', bank_transfer: 'Bank Transfer' };
  const KIND = { waiver: 'a waiver', cancel_fee: 'a fee cancellation', reverse_payment: 'a payment reversal' };
  const ENT = [['', 'Everything'], ['_payments', 'Payments and receipts'], ['_fees', 'Fees'], ['_fee_requests', 'Requests'], ['_payment_reversals', 'Reversals'], ['_fee_prices', 'Prices'], ['_fee_types', 'Fee types']];
  const PAGE = 100;
  const F = { range: '7', from: '', to: '', entity: '', q: '' };
  let host = null, data = null, rows = [], listHost = null, timer = null, token = 0;
  const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k != null && k !== false));
  function setRange(k){ F.range = k; const t = new Date(); F.to = iso(t);
    if (k === 'today') F.from = iso(t); else if (k === '7') { const d = new Date(t); d.setDate(t.getDate() - 6); F.from = iso(d); } else if (k === '30') { const d = new Date(t); d.setDate(t.getDate() - 29); F.from = iso(d); } else { F.from = F.to = ''; } }
  const call = off => rpc('_fin_audit', { p_from: F.from || null, p_to: F.to || null, p_entity: F.entity || null, p_q: F.q || null, p_limit: PAGE, p_offset: off });

  // A sentence a person can read, instead of a table name and an action word.
  function says(r){
    const d = r.detail || {}, ch = d.changed || d.new_values || {}, nw = d.new || d.after || {}, who = r.learner ? ` for ${r.learner}` : '';
    if (r.action === 'print') return `Printed receipt ${r.receipt_no || ''}${d.copy > 1 ? ' as a duplicate (copy ' + d.copy + ')' : ''}${who}`;
    if (r.entity === '_payments') {
      if (r.action === 'insert') return `Recorded payment ${r.receipt_no || ''}: ${rwf(r.pay_amount)} RWF by ${METHOD[r.method] || r.method || ''}${who}`;
      return `Changed receipt ${r.receipt_no || ''}${who}${d.status === 'reversed' || ch.status === 'reversed' ? ' (marked reversed)' : ''}`;
    }
    if (r.entity === '_payment_reversals') return `Reversal recorded${who}`;
    if (r.entity === '_fee_requests') {
      if (r.action === 'insert') return `Asked for ${KIND[r.req_kind] || 'a change'}${who}`;
      return `${r.req_status === 'approved' ? 'Approved' : r.req_status === 'refused' ? 'Refused' : 'Updated'} ${KIND[r.req_kind] || 'a request'}${who}`;
    }
    if (r.entity === '_fees') return `${r.action === 'insert' ? 'Added' : 'Changed'} the fee ${r.fee_name || ''}${who}`;
    if (r.entity === '_fee_prices') return `${r.action === 'insert' ? 'Set' : r.action === 'delete' ? 'Removed' : 'Changed'} a fee price`;
    if (r.entity === '_fee_types') return `${r.action === 'insert' ? 'Created' : 'Changed'} a fee type`;
    return `${r.action} ${r.entity}`;
  }
  const when = s => { const d = new Date(s); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

  async function load(){ const my = ++token; if (!data) put(host, D.skeleton()); const d = await call(0); if (my !== token) return; data = d; rows = d.rows.slice(); draw(); }
  function table(){
    if (!rows.length) return ui.empty({ icon: 'clipboard-list', title: 'Nothing recorded for this selection', text: 'Choose a longer period or another filter.' });
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table fa-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'When'), el('th', { class: 'md-col' }, 'Who'), el('th', { class: 'md-col' }, 'What happened'))),
      el('tbody', {}, rows.map(r => el('tr', {}, el('td', { class: 'md-sticky md-name' }, when(r.at)), el('td', {}, r.who || 'System', el('small', {}, r.role || '')), el('td', { class: 'fa-say' }, says(r)))))));
  }
  function drawList(){ put(listHost, table(), el('div', { class: 'fb-foot' }, el('span', { class: 'faint small' }, rows.length ? `Showing ${rows.length} of ${data.total}` : ''),
    rows.length < data.total ? ELF.uk.nextButton({ small: true, label: 'Show more', onClick: async e => { e.currentTarget.disabled = true; try { const d = await call(rows.length); rows = rows.concat(d.rows); drawList(); } catch (x) { ui.toast(ui.errText(x), 'bad'); } } }) : null)); }
  function draw(){
    const ranges = el('div', { class: 'fb-chips stu-chips', role: 'group', 'aria-label': 'Period' }, [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All']].map(([k, l]) => el('button', { type: 'button', class: 'chip' + (F.range === k ? ' is-on' : ''), onclick: () => { setRange(k); load(); } }, l)));
    const ent = D.select({ label: 'Show', value: F.entity, options: ENT.map(([value, label]) => ({ value, label })), onChange: v => { F.entity = v; load(); } });
    const search = el('input', { type: 'search', class: 'input fb-search', placeholder: 'Person, learner or receipt', 'aria-label': 'Search the audit', value: F.q });
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { F.q = search.value.trim(); load(); }, 350); };
    listHost = el('div', { class: 'fb-list' });
    put(host, ELF.shell.pageHead({ title: 'Finance audit', sub: 'Every payment, print, fee change and request, with who did it.' }), el('div', { class: 'card fb-card' }, el('div', { class: 'card__body' }, el('div', { class: 'fb-bar' }, ranges, search), el('div', { class: 'fb-filters' }, ent), listHost)));
    drawList();
  }
  ELF.pages['finance-audit'] = { async render(root){ host = root; data = null; rows = []; setRange(F.range); try { await load(); } catch (e) { put(host, D.failed(e, () => ELF.pages['finance-audit'].render(root))); } } };
})();
