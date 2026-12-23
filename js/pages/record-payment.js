// Record payment: find the learner, enter the amount, choose how it is shared across fees (or leave it automatic), save, print the receipt.
// Accountant, administrator and super administrator. Cash, Mobile Money or Bank Transfer; mobile money and bank need a reference.
(function(){
  const { el, icon } = ELF.utils, ui = ELF.ui, D = ELF.dash;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const R = () => ELF.receipt;
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const day = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const today = () => new Date().toLocaleDateString('en-CA');
  const METHODS = [['cash', 'Cash', 'money-bill'], ['mobile_money', 'Mobile Money', 'mobile-screen-button'], ['bank_transfer', 'Bank Transfer', 'building-columns']];
  const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k != null && k !== false));
  let host = null, L = null, state = null, timer = null, seq = 0;

  function fresh(){ state = { amount: '', method: 'cash', reference: '', paid_on: today(), notes: '', choose: false, alloc: {} }; }

  function head(){ return ELF.shell.pageHead({ title: 'Record payment', sub: 'Find the learner, enter what was received, then print the receipt.' }); }

  // ───────── step 1: find the learner ─────────
  function search(){
    L = null; fresh();
    const out = el('div', { class: 'rp-results' });
    const input = el('input', { type: 'search', class: 'input rp-search', placeholder: 'Learner name or code', autofocus: true, 'aria-label': 'Find a learner' });
    input.oninput = () => { clearTimeout(timer); const my = ++seq; const q = input.value.trim();
      if (q.length < 2) { out.replaceChildren(el('p', { class: 'faint' }, 'Type at least 2 letters.')); return; }
      timer = setTimeout(async () => {
        try { const rows = await rpc('_pay_find', { p_q: q }); if (my !== seq) return;
          out.replaceChildren(...(rows.length ? rows.map(r => el('button', { type: 'button', class: 'rp-hit', onclick: () => open(r.id) },
            el('span', { class: 'rp-hit__n' }, el('b', {}, r.name), el('small', {}, `${r.code} · ${r.class_name || 'not in a class'}`)),
            el('span', { class: 'rp-hit__b ' + (r.balance > 0 ? 'is-owe' : r.balance < 0 ? 'is-credit' : '') }, r.balance > 0 ? rwf(r.balance) + ' owed' : r.balance < 0 ? rwf(-r.balance) + ' ahead' : 'Paid up'))) : [el('p', { class: 'faint' }, 'No learner found.')]));
        } catch (e) { out.replaceChildren(el('p', { class: 'rp-err' }, ui.errText(e))); }
      }, 300); };
    host.replaceChildren(head(), el('div', { class: 'card' }, el('div', { class: 'card__body' }, el('label', { class: 'rp-lab' }, 'Who is paying?'), input, out)));
    out.replaceChildren(el('p', { class: 'faint' }, 'Type at least 2 letters.')); setTimeout(() => input.focus(), 50);
  }

  async function open(id){
    host.replaceChildren(head(), D.skeleton());
    try { L = await rpc('_pay_learner', { p_student: id }); fresh(); form(); }
    catch (e) { host.replaceChildren(head(), D.failed(e, () => open(id))); }
  }

  // ───────── step 2: the form ─────────
  function chosenTotal(){ return Object.values(state.alloc).reduce((a, v) => a + (Number(v) || 0), 0); }
  const amountNum = () => Number(String(state.amount).replace(/[\s,]/g, '')) || 0;

  function form(){
    const s = L.student, g = L.guardian;
    const learner = el('div', { class: 'card rp-learner' }, el('div', { class: 'card__body' },
      el('div', { class: 'rp-lh' }, el('div', {}, el('h2', {}, s.name), el('p', { class: 'faint' }, `${s.code} · ${s.class_name || 'not in a class'}`),
        g && (g.name || g.phone) ? el('p', { class: 'faint' }, 'Parent: ', g.name || '', g.phone ? el('a', { href: 'tel:' + String(g.phone).replace(/[^\d+]/g, ''), class: 'fb-tel' }, icon('phone'), g.phone) : null) : null),
        el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: search }, icon('arrow-left'), 'Change learner')),
      el('div', { class: 'rp-kpis' },
        kp('Billed', rwf(L.due)), kp('Paid', rwf(L.paid)),
        kp(L.balance < 0 ? 'Paid ahead' : 'Still owed', rwf(Math.abs(L.balance)), L.balance > 0 ? 'is-owe' : L.balance < 0 ? 'is-credit' : ''),
        L.credit > 0 ? kp('Credit not yet used', rwf(L.credit), 'is-credit') : null)));

    const amount = el('input', { class: 'input rp-amount', inputmode: 'numeric', placeholder: '0', 'aria-label': 'Amount received in francs', value: state.amount });
    amount.oninput = () => { state.amount = amount.value.replace(/[^\d]/g, ''); amount.value = state.amount ? rwf(state.amount) : ''; summary(); };
    const chips = el('div', { class: 'rp-quick' }, L.balance > 0 ? el('button', { type: 'button', class: 'chip', onclick: () => { state.amount = String(L.balance); amount.value = rwf(L.balance); summary(); } }, 'Full balance ' + rwf(L.balance)) : null);

    const method = el('div', { class: 'rp-methods', role: 'group', 'aria-label': 'How was it paid?' }, METHODS.map(([k, label, ic]) =>
      el('button', { type: 'button', class: 'rp-method' + (state.method === k ? ' is-on' : ''), onclick: () => { state.method = k; paintMethod(); } }, icon(ic), label)));
    const refWrap = el('div', { class: 'rp-ref' });
    const paintMethod = () => {
      method.querySelectorAll('.rp-method').forEach((b, i) => b.classList.toggle('is-on', METHODS[i][0] === state.method));
      put(refWrap, state.method === 'cash' ? null : (() => { const f = ui.field({ label: state.method === 'mobile_money' ? 'Mobile Money transaction ID' : 'Bank reference or slip number', type: 'text', value: state.reference, placeholder: 'Required', hint: 'Needed so the payment can be checked later.' });
        f.input.oninput = () => { state.reference = f.input.value; }; return f.wrap; })());
    };
    paintMethod();

    const date = el('input', { type: 'date', class: 'input', value: state.paid_on, max: today(), 'aria-label': 'Date paid' }); date.onchange = () => { state.paid_on = date.value; };
    const notes = el('input', { type: 'text', class: 'input', placeholder: 'Optional note (prints on the receipt)', value: state.notes, maxlength: 200 }); notes.oninput = () => { state.notes = notes.value; };

    const fees = L.fees.filter(f => f.outstanding > 0);
    const pend = (L.pending_fees || []).map(f => ({ ...f, pending: true }));   // holiday fees waiting for approval: paying one approves it
    const share = el('div', { class: 'rp-share' });
    const paintShare = () => {
      const sw = el('label', { class: 'rp-switch' }, el('input', { type: 'checkbox', checked: state.choose, onchange: e => { state.choose = e.target.checked; if (!state.choose) state.alloc = {}; paintShare(); summary(); } }), el('span', {}, 'Choose which fees this pays'));
      put(share, el('h3', {}, 'What it pays'),
        fees.length ? el('p', { class: 'faint small' }, state.choose ? 'Enter an amount against the fees you want. Whatever is left is shared automatically, oldest first.' : 'It is shared automatically, oldest fee first. Anything extra stays as credit for the next fees.') : el('p', { class: 'faint small' }, 'Nothing is due right now. The money is kept as credit and used when new fees are added.'),
        pend.length && !state.choose ? el('p', { class: 'faint small rp-pend' }, icon('hourglass-half'), ' This learner has holiday fees waiting for approval. Turn on "Choose which fees this pays" to pay one. Paying it approves the holiday place.') : null,
        fees.length || pend.length ? sw : null,
        fees.length || pend.length ? el('div', { class: 'rp-fees' }, (state.choose ? fees.concat(pend) : fees).map(f => {
          const inp = el('input', { class: 'input rp-fee-in', inputmode: 'numeric', placeholder: '0', 'aria-label': 'Amount for ' + f.name, value: state.alloc[f.fee_id] ? rwf(state.alloc[f.fee_id]) : '' });
          inp.oninput = () => { const v = inp.value.replace(/[^\d]/g, ''); state.alloc[f.fee_id] = v ? Math.min(Number(v), f.outstanding) : 0; inp.value = v ? rwf(state.alloc[f.fee_id]) : ''; summary(); };
          return el('div', { class: 'rp-fee' }, el('div', { class: 'rp-fee__n' }, el('b', {}, f.name), el('small', {}, [f.pending ? 'Holiday fee · waiting for approval' : null, f.term, f.due_date ? 'due ' + day(f.due_date) : null].filter(Boolean).join(' · '))),
            el('div', { class: 'rp-fee__d' }, el('span', { class: 'rp-fee__o' }, rwf(f.outstanding)), state.choose ? el('div', { class: 'rp-fee__i' }, inp, el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => { state.alloc[f.fee_id] = Math.min(f.outstanding, Math.max(0, amountNum() - chosenTotal() + (Number(state.alloc[f.fee_id]) || 0))); inp.value = state.alloc[f.fee_id] ? rwf(state.alloc[f.fee_id]) : ''; summary(); } }, 'Fill')) : null));
        })) : null);
    };
    paintShare();

    const bar = el('div', { class: 'rp-bar' }); const msg = el('div', { class: 'rp-msg' });
    const save = el('button', { type: 'button', class: 'btn btn--primary btn--lg', onclick: submit }, icon('check'), 'Record payment');
    bar.append(msg, save);
    function summary(){
      const a = amountNum(), c = chosenTotal();
      let t = a ? `${rwf(a)} RWF` : 'Enter the amount';
      if (a && L.balance - a < 0) t += ` · ${rwf(a - Math.max(L.balance, 0))} will stay as credit`; else if (a) t += ` · ${rwf(L.balance - a)} left to pay`;
      if (state.choose && c > a) t = 'The chosen fees add up to more than the payment.';
      msg.textContent = t; msg.classList.toggle('is-bad', state.choose && c > a); save.disabled = !a || (state.choose && c > a);
    }

    const recent = L.recent.length ? el('div', { class: 'card' }, el('div', { class: 'card__body' }, el('h3', {}, 'Recent receipts'),
      el('div', { class: 'rp-recent' }, L.recent.map(r => el('button', { type: 'button', class: 'rp-rec', onclick: () => openReceipt(r.id) },
        el('span', {}, r.receipt_no, el('small', {}, `${day(r.paid_on)} · ${R().METHOD[r.method] || ''}${r.status === 'reversed' ? ' · reversed' : ''}`)), el('b', {}, rwf(r.amount))))))) : null;

    put(host, head(), learner,
      el('div', { class: 'card' }, el('div', { class: 'card__body rp-form' },
        el('label', { class: 'rp-lab' }, 'Amount received (RWF)'), amount, chips,
        el('label', { class: 'rp-lab' }, 'How was it paid?'), method, refWrap,
        el('div', { class: 'rp-two' }, el('div', {}, el('label', { class: 'rp-lab' }, 'Date paid'), date), el('div', {}, el('label', { class: 'rp-lab' }, 'Note'), notes)),
        share)), recent, bar);
    summary();
  }
  const kp = (label, value, tone) => el('div', { class: 'rp-kpi ' + (tone || '') }, el('span', {}, label), el('b', {}, value + ' RWF'));

  async function openReceipt(id){ try { R().show(await rpc('_receipt_get', { p_payment: id })); } catch (e) { ui.toast(ui.errText(e), 'bad'); } }

  async function submit(e){
    const btn = e.currentTarget, a = amountNum();
    if (state.method !== 'cash' && !state.reference.trim()) { ui.toast('Enter the reference for this ' + (state.method === 'mobile_money' ? 'Mobile Money' : 'bank') + ' payment.', 'bad'); return; }
    const sure = await ui.confirm({ title: 'Record this payment?', message: `${rwf(a)} RWF by ${R().METHOD[state.method]}${state.reference ? ' (' + state.reference + ')' : ''} from ${L.student.name} (${L.student.code}), dated ${day(state.paid_on)}. It cannot be edited afterwards; a mistake is corrected with a reversal.`, confirmLabel: 'Record payment' });
    if (!sure) return;
    const alloc = state.choose ? Object.entries(state.alloc).filter(([, v]) => Number(v) > 0).map(([k, v]) => ({ fee_id: Number(k), amount: Number(v) })) : null;
    const res = await ui.act(btn, () => rpc('_pay_record', { p_student: L.student.id, p_amount: String(a), p_method: state.method, p_reference: state.reference.trim() || null, p_paid_on: state.paid_on || null, p_notes: state.notes.trim() || null, p_alloc: alloc && alloc.length ? alloc : null }), null);
    if (!res) return;
    const rc = await rpc('_receipt_get', { p_payment: res.payment_id });
    const again = () => open(L.student.id);
    R().show(rc, { banner: ui.alert('ok', 'Payment recorded', `Receipt ${res.receipt_no}. Print it for the parent now.`), doneLabel: 'Done' });
    again();
  }

  ELF.pages['record-payment'] = { render(root){ host = root; search(); } };
})();
