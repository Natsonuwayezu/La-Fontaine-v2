// Statements: one learner's account for a year (fees, receipts, balance). Print it for the parent.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const day = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const METHOD = { cash: 'Cash', mobile_money: 'Mobile Money', bank_transfer: 'Bank Transfer' };
  const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k != null && k !== false));
  const CSS = `.stm{background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.45;padding:18px 22px;border:1px solid #ddd;border-radius:8px;max-width:820px;margin:0 auto}
.stm *{box-sizing:border-box}.stm-h{display:flex;align-items:center;gap:14px;border-bottom:2px solid #1a3a5c;padding-bottom:10px;margin-bottom:12px}
.stm-logo{height:58px;max-width:120px;object-fit:contain}.stm-n{font-size:18px;font-weight:800;color:#1a3a5c;text-transform:uppercase}.stm-s{color:#555;font-size:11px}
.stm-t{font-size:15px;font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:center}
.stm-i{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-bottom:12px}.stm-i div{display:flex;gap:8px}.stm-i b{color:#555;min-width:78px}
.stm table{width:100%;border-collapse:collapse;margin:6px 0 14px}.stm th{background:#1a3a5c;color:#fff;text-align:left;padding:5px 7px;font-size:11px}
.stm td{padding:5px 7px;border-bottom:1px solid #e3e3e3;vertical-align:top}.stm .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.stm h3{font-size:12px;margin:10px 0 2px;color:#1a3a5c;text-transform:uppercase;letter-spacing:.5px}.stm .bad{color:#b91c1c}.stm .ok{color:#047857}.stm .rev td{color:#999;text-decoration:line-through}
.stm-tot{margin-left:auto;width:300px}.stm-tot div{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dotted #bbb}.stm-tot .big{font-size:14px;font-weight:800;border-bottom:2px solid #111}
.stm-sig{display:flex;justify-content:space-between;gap:30px;margin-top:34px}.stm-sig div{width:46%;border-top:1px solid #000;padding-top:4px;text-align:center;font-size:11px;color:#555}
.stm-f{text-align:center;color:#888;font-size:10px;margin-top:14px}`;

  function body(r){
    const s = r.school, t = r.totals, bal = t.balance;
    const fees = r.fees.map(f => `<tr><td>${esc(f.name)}${f.term ? ' <small>(' + esc(f.term) + ')</small>' : ''}</td><td>${esc(day(f.due_date))}</td><td class="n">${rwf(f.amount)}</td><td class="n">${f.waived ? rwf(f.waived) : '—'}</td><td class="n">${rwf(f.paid)}</td><td class="n ${f.due > 0 ? 'bad' : 'ok'}">${rwf(f.due)}</td></tr>`).join('') || '<tr><td colspan="6">No fees for this year.</td></tr>';
    const pays = r.payments.map(p => `<tr class="${p.status === 'reversed' ? 'rev' : ''}"><td>${esc(day(p.paid_on))}</td><td>${esc(p.kind === 'carried_over' ? 'Carried over' : p.receipt_no)}</td><td>${esc(METHOD[p.method] || (p.kind === 'carried_over' ? 'Previous records' : ''))}${p.reference ? ' · ' + esc(p.reference) : ''}</td><td class="n">${rwf(p.amount)}${p.status === 'reversed' ? ' (reversed)' : ''}</td></tr>`).join('') || '<tr><td colspan="4">No payments yet.</td></tr>';
    return `<div class="stm"><div class="stm-h"><img class="stm-logo" src="assets/logo.png" alt="" onerror="this.style.display='none'"><div><div class="stm-n">${esc(s.name)}</div><div class="stm-s">${esc([s.motto && '“' + s.motto + '”', s.location, s.phone && 'Tel: ' + s.phone].filter(Boolean).join('  ·  '))}</div></div></div>
      <div class="stm-t">STATEMENT OF ACCOUNT · ${esc(r.year.name)}</div>
      <div class="stm-i"><div><b>Learner</b><span>${esc((r.student.name || '').toUpperCase())}</span></div><div><b>Code</b><span>${esc(r.student.code)}</span></div><div><b>Class</b><span>${esc(r.student.class_name || '')}</span></div><div><b>Guardian</b><span>${esc(r.guardian ? [r.guardian.name, r.guardian.phone].filter(Boolean).join(' · ') : '')}</span></div></div>
      <h3>Fees</h3><table><thead><tr><th>Fee</th><th>Due date</th><th class="n">Amount</th><th class="n">Waived</th><th class="n">Paid</th><th class="n">Still due</th></tr></thead><tbody>${fees}</tbody></table>
      <h3>Payments</h3><table><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th class="n">Amount</th></tr></thead><tbody>${pays}</tbody></table>
      <div class="stm-tot"><div><span>Billed</span><b>${rwf(t.billed)} RWF</b></div>${t.waived ? `<div><span>Waived</span><b>${rwf(t.waived)} RWF</b></div>` : ''}<div><span>Paid</span><b>${rwf(t.paid)} RWF</b></div>
        <div class="big"><span>${bal < 0 ? 'Paid ahead' : 'Balance due'}</span><b class="${bal > 0 ? 'bad' : 'ok'}">${rwf(Math.abs(bal))} RWF</b></div></div>
      <div class="stm-sig"><div>Accountant</div><div>Parent / Guardian</div></div><div class="stm-f">Printed ${esc(new Date().toLocaleString('en-GB'))} · ${esc(s.name)}</div></div>`;
  }
  function printDoc(r){
    const html = '<!doctype html><html><head><meta charset="utf-8"><base href="' + esc(document.baseURI) + '"><title>Statement ' + esc(r.student.name) + '</title><style>' + CSS + '@page{size:A4 portrait;margin:12mm}html,body{margin:0;background:#fff}.stm{border:0;border-radius:0;max-width:none;padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>' + body(r) + '</body></html>';
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    fr.onload = async () => { const d = fr.contentDocument; await Promise.all(Array.from(d.images).map(im => im.complete ? 1 : new Promise(x => { im.onload = im.onerror = x; }))); fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); };
    fr.srcdoc = html; document.body.appendChild(fr);
  }

  let host = null, timer = null, seq = 0;
  function search(){
    const out = el('div', { class: 'rp-results' });
    const input = el('input', { type: 'search', class: 'input rp-search', placeholder: 'Learner name or code', 'aria-label': 'Find a learner' });
    input.oninput = () => { clearTimeout(timer); const my = ++seq, q = input.value.trim(); if (q.length < 2) { put(out, el('p', { class: 'faint' }, 'Type at least 2 letters.')); return; }
      timer = setTimeout(async () => { try { const rows = await rpc('_pay_find', { p_q: q }); if (my !== seq) return;
        put(out, ...(rows.length ? rows.map(x => el('button', { type: 'button', class: 'rp-hit', onclick: () => open(x.id, null) }, el('span', { class: 'rp-hit__n' }, el('b', {}, x.name), el('small', {}, `${x.code} · ${x.class_name || ''}`)), el('span', { class: 'rp-hit__b ' + (x.balance > 0 ? 'is-owe' : x.balance < 0 ? 'is-credit' : '') }, x.balance > 0 ? rwf(x.balance) + ' owed' : x.balance < 0 ? rwf(-x.balance) + ' ahead' : 'Paid up'))) : [el('p', { class: 'faint' }, 'No learner found.')]));
      } catch (e) { put(out, el('p', { class: 'rp-err' }, ui.errText(e))); } }, 300); };
    put(host, ELF.shell.pageHead({ title: 'Statements', sub: 'A learner’s account for a year, ready to print for the parent.' }), el('div', { class: 'card' }, el('div', { class: 'card__body' }, el('label', { class: 'rp-lab' }, 'Which learner?'), input, out)));
    put(out, el('p', { class: 'faint' }, 'Type at least 2 letters.')); setTimeout(() => input.focus(), 50);
  }
  async function open(id, year){
    put(host, ELF.shell.pageHead({ title: 'Statements' }), D.skeleton());
    try {
      const r = await rpc('_statement', { p_student: id, p_year: year });
      if (!document.getElementById('stm-css')) document.head.appendChild(el('style', { id: 'stm-css' }, CSS));
      const sel = r.years.length > 1 ? D.select({ label: 'Year', value: r.year.id, options: r.years.map(y => ({ value: y.id, label: y.name })), onChange: v => open(id, Number(v)) }) : null;
      const holder = el('div', { class: 'stm-holder' }); holder.innerHTML = body(r);
      put(host, ELF.shell.pageHead({ title: 'Statement', sub: r.student.name, actions: [el('button', { class: 'btn btn--ghost', onclick: search }, icon('arrow-left'), 'Another learner'), el('button', { class: 'btn btn--primary', onclick: () => printDoc(r) }, icon('print'), 'Print statement')] }), sel, el('div', { class: 'stm-scroll' }, holder));
    } catch (e) { put(host, ELF.shell.pageHead({ title: 'Statements' }), D.failed(e, () => open(id, year))); }
  }
  ELF.pages['statements'] = { render(root){ host = root; search(); } };
})();
