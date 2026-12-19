// Finance requests: waivers and fee cancellations (Fee waivers page) and payment reversals (Payment reversals page).
// The accountant or an administrator asks; only the super administrator approves or refuses. One shared screen, two pages.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const day = s => s ? new Date(String(s).slice(0, 10) + (String(s).length <= 10 ? 'T00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const METHOD = { cash: 'Cash', mobile_money: 'Mobile Money', bank_transfer: 'Bank Transfer' };
  const KIND = { waiver: 'Waiver', cancel_fee: 'Cancel a fee', reverse_payment: 'Reverse a payment' };
  const STATUS = { pending: ['Waiting', 'warn'], approved: ['Approved', 'ok'], refused: ['Refused', 'bad'] };
  const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k != null && k !== false));

  function page(root, cfg){
    const S = { status: 'pending' }; let data = null, box = null;
    const kind = cfg.kind;
    async function load(){
      if (!data) put(root, D.skeleton());
      data = await rpc('_req_list', { p_status: S.status, p_kind: kind, p_limit: 120 }); draw();
    }
    function card(r){
      const st = STATUS[r.status], what = r.kind === 'reverse_payment'
        ? el('p', { class: 'fr-what' }, icon('rotate-left'), `Reverse receipt ${r.receipt_no}: ${rwf(r.amount)} RWF by ${METHOD[r.method] || ''}, paid ${day(r.paid_on)}`)
        : r.kind === 'cancel_fee'
          ? el('p', { class: 'fr-what' }, icon('ban'), `Cancel the fee ${r.fee_name || ''}${r.term_name ? ' (' + r.term_name + ')' : ''}: ${rwf(r.amount)} RWF`)
          : el('p', { class: 'fr-what' }, icon('hand-holding-heart'), `Waive ${rwf(r.amount)} RWF of ${r.fee_name || 'a fee'}${r.term_name ? ' (' + r.term_name + ')' : ''}`, r.status === 'pending' && r.fee_due != null ? el('small', {}, `${rwf(r.fee_due)} RWF still due on it`) : null);
      return el('article', { class: 'card fr-card' }, el('div', { class: 'card__body' },
        el('div', { class: 'fr-top' }, el('div', {}, el('b', {}, r.name), el('small', {}, `${r.code}${r.class_name ? ' · ' + r.class_name : ''}`)),
          el('span', { class: 'fr-st fr-st--' + st[1] }, st[0])),
        what, el('p', { class: 'fr-reason' }, '“' + r.reason + '”'),
        el('p', { class: 'faint small' }, `Asked by ${r.requested_by || 'unknown'} on ${day(r.created_at)}`, r.status !== 'pending' ? ` · ${st[0].toLowerCase()} by ${r.decided_by || 'unknown'} on ${day(r.decided_at)}${r.decision_note ? ': ' + r.decision_note : ''}` : ''),
        r.status === 'pending' && data.can_decide ? el('div', { class: 'fr-act' },
          el('button', { class: 'btn btn--ghost', onclick: () => decide(r, false) }, icon('xmark'), 'Refuse'),
          el('button', { class: 'btn btn--primary', onclick: () => decide(r, true) }, icon('check'), 'Approve')) : null));
    }
    async function decide(r, ok){
      if (ok) {
        const sure = await ui.confirm({ title: 'Approve this request?', message: r.kind === 'reverse_payment' ? `Receipt ${r.receipt_no} (${rwf(r.amount)} RWF) will be marked reversed and the balance of ${r.name} goes up by that amount. This cannot be undone.` : r.kind === 'cancel_fee' ? `The fee will be cancelled for ${r.name}.` : `${rwf(r.amount)} RWF will be taken off what ${r.name} owes. This cannot be undone.`, confirmLabel: 'Approve' });
        if (!sure) return;
        const res = await ui.act(null, () => rpc('_req_decide', { p_id: r.id, p_approve: true, p_note: null }), 'Approved.'); if (res) load();
      } else {
        const note = ui.field({ label: 'Why is it refused?', type: 'textarea', placeholder: 'The person who asked will read this.' });
        ui.modal({ title: 'Refuse this request', body: el('div', { class: 'stack' }, note.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Refuse request', kind: 'danger', close: false, onclick: async (e, api) => {
          const res = await ui.act(e.currentTarget, () => rpc('_req_decide', { p_id: r.id, p_approve: false, p_note: note.value() }), 'Refused.'); if (res) { api.close(); load(); } return false; } }] });
      }
    }
    function ask(){
      let learner = null; const body = el('div', { class: 'stack' }); let timer = null;
      const m = ui.modal({ title: cfg.newTitle, body, wide: true, actions: [{ label: 'Close', kind: 'ghost' }] });
      const results = el('div', { class: 'rp-results' });
      const input = el('input', { type: 'search', class: 'input rp-search', placeholder: 'Learner name or code', 'aria-label': 'Find a learner' });
      input.oninput = () => { clearTimeout(timer); const q = input.value.trim(); if (q.length < 2) { put(results); return; }
        timer = setTimeout(async () => { try { const rows = await rpc('_pay_find', { p_q: q });
          put(results, ...(rows.length ? rows.map(x => el('button', { type: 'button', class: 'rp-hit', onclick: () => pick(x.id) }, el('span', { class: 'rp-hit__n' }, el('b', {}, x.name), el('small', {}, `${x.code} · ${x.class_name || ''}`)))) : [el('p', { class: 'faint' }, 'No learner found.')]));
        } catch (e) { put(results, el('p', { class: 'rp-err' }, ui.errText(e))); } }, 300); };
      put(body, el('label', { class: 'rp-lab' }, 'Learner'), input, results); setTimeout(() => input.focus(), 50);
      async function pick(id){
        put(body, D.skeleton());
        try { learner = await rpc('_pay_learner', { p_student: id }); form(); } catch (e) { put(body, D.failed(e, () => pick(id))); }
      }
      function form(){
        const L = learner;
        const head = el('div', { class: 'fr-pick' }, el('b', {}, L.student.name), el('small', {}, `${L.student.code} · ${L.student.class_name || ''}`));
        const reason = ui.field({ label: 'Reason', type: 'textarea', placeholder: 'Explain why. The super administrator reads this before deciding.' });
        let sel = null, amt = null, type = null, extra;
        if (kind === 'reverse_payment') {
          const opts = L.recent.filter(r => r.status === 'valid').map(r => ({ value: r.id, label: `${r.receipt_no} · ${day(r.paid_on)} · ${rwf(r.amount)} RWF · ${METHOD[r.method] || ''}` }));
          if (!opts.length) { put(body, head, ui.empty({ icon: 'receipt', title: 'No receipt to reverse', text: 'This learner has no valid receipts in the active year.' })); return; }
          sel = ui.field({ label: 'Which receipt?', type: 'select', value: opts[0].value, options: opts }); extra = [sel.wrap];
        } else {
          const open = L.fees.filter(f => f.outstanding > 0);
          if (!open.length) { put(body, head, ui.empty({ icon: 'circle-check', title: 'Nothing is due', text: 'This learner has no fee with an amount still due.' })); return; }
          type = ui.field({ label: 'What do you want?', type: 'select', value: 'waiver', options: [{ value: 'waiver', label: 'Waive an amount (forgive part or all of a fee)' }, { value: 'cancel_fee', label: 'Cancel a fee that has no payment on it' }] });
          sel = ui.field({ label: 'Which fee?', type: 'select', value: open[0].fee_id, options: open.map(f => ({ value: f.fee_id, label: `${f.name}${f.term ? ' (' + f.term + ')' : ''} · ${rwf(f.outstanding)} RWF due` })) });
          amt = ui.field({ label: 'Amount to waive (RWF)', type: 'text', value: String(open[0].outstanding), hint: 'Not more than what is still due on that fee.' });
          sel.input.onchange = () => { const f = open.find(x => String(x.fee_id) === String(sel.value())); if (f) amt.input.value = String(f.outstanding); };
          type.input.onchange = () => { amt.wrap.style.display = type.value() === 'waiver' ? '' : 'none'; };
          extra = [type.wrap, sel.wrap, amt.wrap];
        }
        put(body, head, ...extra, reason.wrap, el('div', { class: 'fr-act' }, el('button', { class: 'btn btn--primary', onclick: async e => {
          const args = kind === 'reverse_payment' ? { p_kind: 'reverse_payment', p_student: null, p_fee: null, p_payment: Number(sel.value()), p_amount: null, p_reason: reason.value() }
            : { p_kind: type.value(), p_student: null, p_fee: Number(sel.value()), p_payment: null, p_amount: type.value() === 'waiver' ? amt.value().replace(/[\s,]/g, '') : null, p_reason: reason.value() };
          const res = await ui.act(e.currentTarget, () => rpc('_req_create', args), 'Request sent to the super administrator.'); if (res) { m.close(); S.status = 'pending'; load(); } } }, icon('paper-plane'), 'Send request')));
      }
    }
    function draw(){
      const c = data.counts;
      const chips = el('div', { class: 'fb-chips stu-chips', role: 'group', 'aria-label': 'Show' }, [['pending', `Waiting (${c.pending})`], ['approved', `Approved (${c.approved})`], ['refused', `Refused (${c.refused})`], ['all', 'All']].map(([k, label]) =>
        el('button', { type: 'button', class: 'chip' + (S.status === k ? ' is-on' : ''), onclick: () => { S.status = k; load(); } }, label)));
      put(root, ELF.shell.pageHead({ title: cfg.title, sub: cfg.sub, actions: [el('button', { class: 'btn btn--primary', onclick: ask }, icon('plus'), cfg.newLabel)] }),
        !data.can_decide && c.pending ? ui.alert('info', 'Decisions are made by the super administrator', 'You can send requests and follow them here.') : null,
        chips, data.rows.length ? el('div', { class: 'fr-list' }, data.rows.map(card)) : ui.empty({ icon: 'inbox', title: S.status === 'pending' ? 'Nothing is waiting' : 'No requests here', text: cfg.emptyText }));
    }
    box = root;
    return load().catch(e => put(root, D.failed(e, () => page(root, cfg))));
  }
  ELF.finreq = { page };
})();
