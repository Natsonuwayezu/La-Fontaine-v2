// Balances: what each learner owes. Balance = fees (after waivers) minus valid receipts. A negative balance means the family has paid ahead (credit).
// The accountant, the administrator and the super administrator can look; money is recorded on the payment pages.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, V = ELF.viz, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const F = { term: '', cls: '', only: 'owing', sort: 'balance', q: '' };
  const PAGE = 60;
  let host = null, token = 0, data = null, rows = [], listHost = null, busy = false, timer = null;
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const day = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const ONLY = [['owing', 'Owing'], ['credit', 'Paid ahead'], ['paid', 'Fully paid'], ['all', 'Everyone']];
  const SORT = [['balance', 'Largest balance'], ['name', 'Name'], ['class', 'Class'], ['recent', 'Latest payment']];

  async function fetchPage(offset){
    return rpc('_fin_balances', { p_year: null, p_term: F.term ? Number(F.term) : null, p_class: F.cls ? Number(F.cls) : null, p_search: F.q || null, p_only: F.only, p_sort: F.sort, p_limit: PAGE, p_offset: offset });
  }

  async function load(){
    const my = ++token;
    if (!data) host.replaceChildren(D.skeleton());
    const d = await fetchPage(0);
    if (my !== token) return;
    data = d; rows = d.rows.slice();
    draw();
  }

  function phoneCell(r){
    if (!r.guardian && !r.phone) return el('span', { class: 'faint' }, '—');
    const nums = [r.phone, r.phone2].filter(Boolean);
    return el('div', { class: 'fb-parent' }, r.guardian ? el('span', {}, r.guardian) : null,
      ...nums.map(n => el('a', { href: 'tel:' + String(n).replace(/[^\d+]/g, ''), class: 'fb-tel' }, icon('phone'), n)));
  }

  function table(){
    if (!rows.length) return ui.empty({ icon: 'circle-check', title: F.only === 'owing' ? 'Nobody owes anything here' : 'No learners match', text: F.q ? 'Try another name or code.' : 'Change the filters above to see more.' });
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table fb-table' },
      el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), ...['Class', 'Billed', 'Paid', 'Balance', 'Last payment', 'Parent'].map((h, i) => el('th', { class: 'md-col' + (i >= 1 && i <= 3 ? ' fb-num' : '') }, h)))),
      el('tbody', {}, rows.map(r => el('tr', { class: r.status === 'left' ? 'is-left' : '' },
        el('td', { class: 'md-sticky md-name' }, r.name, el('small', {}, r.code + (r.status === 'left' ? ' · left the school' : '')), r.review ? el('span', { class: 'fb-flag', title: `${r.review} fee line(s) marked "not approved" in the old system` }, icon('flag')) : null),
        el('td', {}, r.class_name),
        el('td', { class: 'fb-num' }, rwf(r.due)), el('td', { class: 'fb-num' }, rwf(r.paid)),
        el('td', { class: 'fb-num fb-bal ' + (r.balance > 0 ? 'fb-owe' : r.balance < 0 ? 'fb-credit' : 'fb-zero') }, r.balance < 0 ? `${rwf(-r.balance)} ahead` : rwf(r.balance)),
        el('td', {}, day(r.last_payment)), el('td', {}, phoneCell(r)))))));
  }

  async function more(btn){
    if (busy) return; busy = true; btn.disabled = true;
    try { const d = await fetchPage(rows.length); rows = rows.concat(d.rows); drawList(); }
    catch (e) { ui.toast(ui.errText(e), 'bad'); }
    busy = false;
  }

  function drawList(){
    const total = data.total_rows;
    listHost.replaceChildren(table(), el('div', { class: 'fb-foot' }, el('span', { class: 'faint small' }, rows.length ? `Showing ${rows.length} of ${total}` : ''),
      rows.length < total ? el('button', { class: 'btn btn--soft', onclick: e => more(e.currentTarget) }, 'Show more') : null));
  }

  function draw(){
    const t = data.totals, rate = t.due ? t.paid * 100 / t.due : null;
    const termSel = D.select({ label: 'Term', value: F.term, options: [{ value: '', label: 'Whole year' }, ...data.terms.filter(x => x.status !== 'upcoming').map(x => ({ value: x.id, label: x.name }))], onChange: v => { F.term = v; load(); } });
    const clsSel = D.select({ label: 'Class', value: F.cls, options: [{ value: '', label: 'All classes' }, ...data.classes.map(c => ({ value: c.id, label: c.name }))], onChange: v => { F.cls = v; load(); } });
    const sortSel = D.select({ label: 'Sort', value: F.sort, options: SORT.map(([value, label]) => ({ value, label })), onChange: v => { F.sort = v; load(); } });
    const search = el('input', { type: 'search', class: 'input fb-search', placeholder: 'Search name or code', 'aria-label': 'Search a learner' });
    search.value = F.q;
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { F.q = search.value.trim(); load(); }, 350); };
    const chips = el('div', { class: 'fb-chips stu-chips', role: 'group', 'aria-label': 'Show' }, ONLY.map(([k, label]) => el('button', { type: 'button', class: 'chip' + (F.only === k ? ' is-on' : ''), onclick: () => { F.only = k; load(); } }, label)));

    const kpis = el('div', { class: 'dgrid dgrid--4' },
      D.kpi({ label: 'Billed', value: rwf(t.due), ic: 'file-invoice', note: `RWF · ${t.learners} learners` }),
      D.kpi({ label: 'Collected', value: rwf(t.paid), ic: 'hand-holding-dollar', tone: rate == null ? null : rate >= 85 ? 'good' : rate >= 60 ? 'warn' : 'bad', note: rate == null ? null : `${V.fmt(rate, 1)}% of billed` }),
      D.kpi({ label: 'Still owed', value: rwf(t.owed), ic: 'triangle-exclamation', tone: t.owed ? 'bad' : 'good', note: `${t.owing} learner${t.owing === 1 ? '' : 's'} owing` }),
      D.kpi({ label: 'Paid ahead', value: rwf(t.credit), ic: 'piggy-bank', note: `${t.in_credit} learner${t.in_credit === 1 ? '' : 's'} in credit` }));

    const byClass = D.panel({ title: 'By class', sub: 'Paid and still owed, RWF', span: 3,
      body: data.by_class.length ? V.stack(data.by_class.map(c => ({ label: c.name, sub: `${c.learners} learners`, a: Number(c.paid), b: Math.max(0, Number(c.due) - Number(c.paid)), display: rwf(c.owed) + ' owed' })), { aTone: 'ok', fmt: v => rwf(v) }) : D.empty('Nothing billed yet for this selection.', 'coins') });

    const notes = [];
    if (t.review > 0) notes.push(ui.alert('info', `${t.review} fee line${t.review === 1 ? '' : 's'} marked "not approved"`, 'They come from the old system and are counted in these balances. They are flagged on the learner. Please review them.'));
    if (F.term) notes.push(el('p', { class: 'faint small' }, 'With a term chosen, "Paid" counts only the money that went to that term\'s fees.'));

    listHost = el('div', { class: 'fb-list' });
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Balances', sub: `${data.year.name}${F.term ? ' · ' + (data.terms.find(x => String(x.id) === String(F.term)) || {}).name : ''}` }),
      el('div', { class: 'fb-filters' }, termSel, clsSel, sortSel), kpis, ...notes, byClass,
      el('div', { class: 'card fb-card' }, el('div', { class: 'card__body' }, el('div', { class: 'fb-bar' }, chips, search), listHost)));
    drawList();
  }

  ELF.pages['balances'] = { async render(root){
    host = root; data = null; rows = []; F.q = F.q || '';
    try { await load(); }
    catch (e) { host.replaceChildren(D.failed(e, () => ELF.pages['balances'].render(root))); }
  } };
})();
