// Holiday approvals: who attends this holiday, and who is charged the holiday fee. Administrators and the super administrator.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const money = n => ELF.utils.fmtNum(Math.round(Number(n) || 0)) + ' RWF';
  const S = { cls: 'all', q: '' }; let host = null, data = null, sel = new Set(), list = null, bar = null;

  async function load(){
    try { put(host, D.skeleton()); data = await rpc('_hs_queue', { p_after: H.after() }); sel = new Set(); draw(); } catch (e) { put(host, D.failed(e, load)); }
  }
  const shown = () => data.rows.filter(r => (S.cls === 'all' || r.class === S.cls) && (!S.q || (r.name + ' ' + r.code).toLowerCase().includes(S.q.toLowerCase())));
  function draw(){
    const p = data.period, c = data.counts, classes = [...new Set(data.rows.map(r => r.class))].sort();
    const q = el('input', { class: 'input', type: 'search', placeholder: 'Search a learner', 'aria-label': 'Search', value: S.q }); q.oninput = () => { S.q = q.value; paint(); };
    list = el('div', { class: 'ha-list' }); bar = el('div', { class: 'ha-bar card' });
    put(host, ELF.shell.pageHead({ title: 'Holiday approvals', sub: H.sub(p) }), H.banner(p),
      el('div', { class: 'ha-counts' }, stat('Waiting', c.pending, 'warn'), stat('Attending', c.approved, 'ok'), stat('Rejected', c.rejected, 'neutral')),
      data.rows.length ? el('div', {}, el('div', { class: 'ha-tools' }, q, el('div', { class: 'stu-chips' }, ['all', ...classes].map(k => el('button', { type: 'button', class: 'chip' + (S.cls === k ? ' is-on' : ''), onclick: () => { S.cls = k; sel = new Set(); draw(); } }, k === 'all' ? 'All classes' : k)))), bar, list)
        : ui.empty({ icon: 'circle-check', title: 'Nobody is waiting', text: 'When the term ends, Primary 3 to 6 are placed here for you to approve. You can also add learners yourself on Holiday enrolment.' }));
    if (data.rows.length) paint();
  }
  const stat = (t, n, k) => el('div', { class: 'ha-stat ha-stat--' + k }, el('b', {}, n), el('small', {}, t));
  function paint(){
    const rows = shown(), ids = rows.map(r => r.id), on = ids.filter(i => sel.has(i)).length;
    const target = sel.size ? data.rows.filter(r => sel.has(r.id)) : rows, scope = sel.size ? 'selected' : 'all';
    const total = target.reduce((s, r) => s + Number(r.total || 0), 0);
    const all = el('input', { type: 'checkbox', 'aria-label': 'Select all shown' }); all.checked = rows.length > 0 && on === rows.length; all.indeterminate = on > 0 && on < rows.length;
    all.onchange = () => { ids.forEach(i => all.checked ? sel.add(i) : sel.delete(i)); paint(); };
    const btn = (kind, label, ic, act) => el('button', { class: 'btn ' + kind, disabled: !target.length, onclick: () => decide(act, target, label) }, icon(ic), `${label} (${target.length})`);
    put(bar, el('label', { class: 'ha-all' }, all, el('span', {}, sel.size ? `${sel.size} selected` : `Select all (${rows.length})`)),
      el('div', { class: 'ha-acts' }, btn('btn--primary', scope === 'all' ? 'Register all with fees' : 'Register with fees', 'circle-check', 'with_fees'), btn('btn--soft', 'Register only', 'user-check', 'register_only'), btn('btn--ghost ha-rej', scope === 'all' ? 'Reject all' : 'Reject', 'circle-xmark', 'reject')),
      el('small', { class: 'ha-tot' }, `Fees waiting on ${scope === 'all' ? 'these learners' : 'the selection'}: `, el('b', {}, money(total))));
    put(list, rows.length ? rows.map(r => row(r, () => paint())) : el('p', { class: 'hs-hint' }, 'No one matches.'));
  }
  function row(r){
    const cb = el('input', { type: 'checkbox', 'aria-label': 'Select ' + r.name }); cb.checked = sel.has(r.id); cb.onchange = () => { cb.checked ? sel.add(r.id) : sel.delete(r.id); paint(); };
    return el('label', { class: 'ha-row card' + (cb.checked ? ' is-on' : '') }, cb,
      el('div', { class: 'ha-who' }, el('b', {}, r.name), el('small', {}, `${r.code} · ${r.home_class || 'no class'} → ${r.class}`), r.source === 'auto' ? el('span', { class: 'ha-src' }, 'Registered automatically') : null),
      el('div', { class: 'ha-fees' }, r.is_free ? ui.badge('Free class', 'info') : r.fees.length ? [...r.fees.map(f => el('span', { class: 'ha-fee' }, `${f.name} ${money(f.amount)}`)), el('b', { class: 'ha-sum' }, money(r.total))] : el('small', { class: 'hs-hint' }, 'No holiday fee set')));
  }
  async function decide(act, target, label){
    const ids = target.map(r => r.id), fees = target.reduce((s, r) => s + Number(r.total || 0), 0);
    const msg = act === 'with_fees' ? `${ids.length} learner${ids.length > 1 ? 's' : ''} will attend and ${money(fees)} of holiday fees will be added to their balances.`
      : act === 'register_only' ? `${ids.length} learner${ids.length > 1 ? 's' : ''} will attend and the waiting fees will be cancelled.`
      : `${ids.length} learner${ids.length > 1 ? 's' : ''} will not attend and the waiting fees will be cancelled.`;
    const ok = await ui.confirm({ title: label + '?', message: msg + ' A learner who has already paid is approved automatically.', confirmLabel: label, danger: act === 'reject' });
    if (!ok) return;
    const r = await ui.act(null, () => rpc('_hs_decide', { p_ids: ids, p_action: act }), null);
    if (r == null) return;
    ui.toast(`${r.decided} learner${r.decided === 1 ? '' : 's'} ${act === 'reject' ? 'rejected' : 'registered'}.`, 'ok'); load();
  }
  ELF.pages['holidays-approvals'] = { render(root){ host = root; data = null; S.cls = 'all'; S.q = ''; load(); } };
})();
