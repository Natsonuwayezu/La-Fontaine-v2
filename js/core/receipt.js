// Payment receipt: the same slip the old system printed (A6, monospace), built from one database call.
// ELF.receipt.show(r) opens a preview with a Print button. Printing is recorded; every print after the first says DUPLICATE.
(function(){
  const { el, icon } = ELF.utils, ui = ELF.ui;
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US') + ' RWF';
  const day = s => { try { return new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return s || '—'; } };
  const METHOD = { cash: 'Cash', mobile_money: 'Mobile Money', bank_transfer: 'Bank Transfer' };
  const CSS = `
.rcp{width:100%;max-width:340px;margin:0 auto;background:#fff;color:#111;border:1px solid #ccc;border-radius:4px;padding:12px 12px 10px;font-family:'Courier New',Monaco,Menlo,monospace;font-size:11px;line-height:1.4;position:relative;box-sizing:border-box}
.rcp *{box-sizing:border-box}
.rcp-head{text-align:center;margin-bottom:8px}
.rcp-top{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:4px}
.rcp-logo{height:38px;max-width:90px;object-fit:contain}
.rcp-name{font-size:14px;font-weight:800;letter-spacing:.5px;text-transform:uppercase}
.rcp-sub{font-size:9.5px;color:#555;margin-top:1px}
.rcp-title{font-size:10px;font-weight:700;letter-spacing:1.2px;color:#333;margin-top:4px}
.rcp-no{display:inline-block;margin-top:3px;padding:1px 9px;font-size:10px;font-weight:700;color:#1a3a5c;background:#f0f4f8;border:1px solid #ddd;border-radius:3px}
.rcp-dash{border-top:1px dashed #999;margin:6px 0}.rcp-solid{border-top:1px solid #000;margin:6px 0}.rcp-dot{border-top:1px dotted #bbb;margin:5px 0}
.rcp-r{display:flex;justify-content:space-between;gap:10px;margin:3px 0;font-size:10.5px}
.rcp-l{font-weight:700;color:#555;flex:0 0 auto}.rcp-v{text-align:right;font-weight:500;word-break:break-word}
.rcp-t{width:100%;border-collapse:collapse;font-size:9.5px;margin:6px 0}
.rcp-t th{border-bottom:1px solid #bbb;padding:2px 0;font-size:8.5px;text-transform:uppercase;text-align:left}
.rcp-t td{padding:2px 0;border-bottom:1px dotted #ddd;vertical-align:top}
.rcp-t .n{text-align:right;white-space:nowrap;padding-left:6px}
.rcp-sum{display:flex;justify-content:space-between;margin:3px 0;font-weight:700;font-size:11px}
.rcp-big{font-size:14px;font-weight:800;color:#065f46}
.rcp-bad{color:#dc2626}.rcp-ok{color:#10a37f}
.rcp-badge{display:inline-block;padding:1px 8px;border-radius:10px;font-size:9px;font-weight:700}
.rcp-sig{display:flex;justify-content:space-between;gap:12px;margin:12px 0 4px}
.rcp-sig>div{width:48%;text-align:center}.rcp-sig b{display:block;font-size:8.5px;color:#555}
.rcp-sig span{display:block;border-top:1px solid #000;margin-top:20px;padding-top:3px;font-size:8.5px;color:#555;min-height:14px}
.rcp-foot{text-align:center;font-size:8.5px;color:#888;margin-top:8px}
.rcp-stamp{position:absolute;right:10px;top:46%;transform:rotate(-18deg);border:2px solid #b91c1c;color:#b91c1c;padding:2px 10px;font-weight:800;font-size:15px;letter-spacing:2px;opacity:.55;border-radius:4px;pointer-events:none}
.rcp-stamp--dup{border-color:#92400e;color:#92400e}`;

  function body(r, copy){
    const t = r.totals || {}, s = r.school || {}, rev = r.status === 'reversed';
    const status = t.fees > 0 && t.remaining === 0 ? ['PAID IN FULL', '#d1fae5', '#065f46'] : t.paid_to_date > 0 && t.remaining > 0 ? ['PARTIALLY PAID', '#fef3c7', '#92400e'] : ['OUTSTANDING', '#fee2e2', '#991b1b'];
    const fees = (r.fees || []).map(f => { const due = Math.max(0, f.amount - f.paid);
      return `<tr><td>${esc(f.name)}${f.term ? ' <small>(' + esc(f.term) + ')</small>' : ''}</td><td class="n">${rwf(f.amount)}</td><td class="n">${rwf(f.paid)}</td><td class="n ${due > 0 ? 'rcp-bad' : 'rcp-ok'}">${rwf(due)}</td></tr>`; }).join('')
      || '<tr><td colspan="4" style="text-align:center;color:#999;padding:6px 0">No fee breakdown</td></tr>';
    const row = (l, v) => v ? `<div class="rcp-r"><span class="rcp-l">${l}</span><span class="rcp-v">${esc(v)}</span></div>` : '';
    return `<div class="rcp">
      ${rev ? '<div class="rcp-stamp">REVERSED</div>' : copy > 1 ? `<div class="rcp-stamp rcp-stamp--dup">DUPLICATE ${copy - 1 > 1 ? '(copy ' + copy + ')' : ''}</div>` : ''}
      <div class="rcp-head">
        <div class="rcp-top"><img class="rcp-logo" src="assets/logo.png" alt="" onerror="this.style.display='none'"><div><div class="rcp-name">${esc(s.name)}</div>${s.motto ? `<div class="rcp-sub">"${esc(s.motto)}"</div>` : ''}</div></div>
        ${s.location ? `<div class="rcp-sub">${esc(s.location)}</div>` : ''}${s.phone ? `<div class="rcp-sub">Tel: ${esc(s.phone)}</div>` : ''}
        <div class="rcp-title">PAYMENT RECEIPT</div><div class="rcp-no">${esc(r.receipt_no)}</div>
      </div>
      <div class="rcp-dash"></div>
      ${row('Student:', (r.student.name || '').toUpperCase())}${row('Code:', r.student.code)}${row('Class:', r.student.class_name)}${row('Guardian:', r.guardian)}
      <div class="rcp-dot"></div>
      ${row('Date:', day(r.paid_on))}${row('Method:', (METHOD[r.method] || r.method || '').toUpperCase())}${row('Reference:', r.reference)}${row('Received by:', r.received_by)}${row('Year:', r.year)}
      <div class="rcp-dash"></div>
      <table class="rcp-t"><thead><tr><th>Fee</th><th class="n">Amount</th><th class="n">Paid</th><th class="n">Due</th></tr></thead><tbody>${fees}</tbody></table>
      <div class="rcp-dash"></div>
      <div class="rcp-sum"><span>TOTAL FEES:</span><span>${rwf(t.fees)}</span></div>
      <div class="rcp-sum"><span>THIS PAYMENT:</span><span class="rcp-big">${rwf(r.amount)}</span></div>
      <div class="rcp-sum"><span>REMAINING:</span><span class="${t.remaining > 0 ? 'rcp-bad' : 'rcp-ok'}">${rwf(t.remaining)}</span></div>
      ${t.credit > 0 ? `<div class="rcp-sum"><span>CREDIT KEPT:</span><span class="rcp-ok">${rwf(t.credit)}</span></div>` : ''}
      <div class="rcp-dot"></div>
      <div class="rcp-r"><span class="rcp-l">Status:</span><span class="rcp-badge" style="background:${status[1]};color:${status[2]}">${status[0]}</span></div>
      ${r.notes ? row('Notes:', r.notes) : ''}
      <div class="rcp-solid"></div>
      <div class="rcp-sig"><div><b>PARENT / GUARDIAN</b><span>${esc(r.guardian || '')}</span></div><div><b>CASHIER</b><span>${esc(r.received_by || '')}</span></div></div>
      <div class="rcp-foot">${esc(s.name)}<br>Printed ${esc(new Date().toLocaleString('en-GB'))}</div>
    </div>`;
  }

  function printHtml(r, copy){
    return '<!doctype html><html><head><meta charset="utf-8"><base href="' + esc(document.baseURI) + '"><title>Receipt ' + esc(r.receipt_no) + '</title><style>' + CSS +
      '@page{size:A6 portrait;margin:6mm}html,body{margin:0;background:#fff}.rcp{max-width:none;border:0;border-radius:0;padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>' + body(r, copy) + '</body></html>';
  }

  function frame(html){
    return new Promise((resolve, reject) => {
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      fr.onload = async () => {
        try {
          const doc = fr.contentDocument;
          await Promise.all(Array.from(doc.images).map(im => (im.complete ? Promise.resolve() : new Promise(r => { im.onload = im.onerror = r; }))));
          fr.contentWindow.focus(); fr.contentWindow.print(); resolve();
        } catch (e) { reject(e); }
        setTimeout(() => fr.remove(), 60000);
      };
      fr.srcdoc = html; document.body.appendChild(fr);
    });
  }

  // Records the print (so the next one is marked DUPLICATE) and opens the print dialog.
  async function print(r){
    const c = await ELF.api.rpc('_receipt_print', { p_payment: r.id });
    await frame(printHtml(r, c.copy_no));
    return c;
  }

  function show(r, opts = {}){
    if (!document.getElementById('rcp-css')) document.head.appendChild(el('style', { id: 'rcp-css' }, CSS));
    const holder = el('div', { class: 'rcp-holder' }); holder.innerHTML = body(r, (r.prints || 0) >= 1 ? (r.prints || 0) + 1 : 1);
    const note = r.prints ? el('p', { class: 'faint small', style: 'text-align:center;margin:0 0 8px' }, `Printed ${r.prints} time${r.prints === 1 ? '' : 's'} before. The next print says DUPLICATE.`) : null;
    ui.modal({ title: r.status === 'reversed' ? 'Receipt (reversed)' : 'Receipt', body: el('div', {}, opts.banner || null, note, holder),
      actions: [{ label: opts.doneLabel || 'Close', kind: 'ghost' },
        { label: 'Print receipt', kind: 'primary', close: false, onclick: async e => { const c = await ui.act(e.currentTarget, () => print(r), null); if (c) { r.prints = c.copy_no; ui.toast(c.is_duplicate ? 'Printed as a duplicate.' : 'Sent to the printer.', 'ok'); } return false; } }] });
  }

  ELF.receipt = { show, print, build: body, css: CSS, rwf, day, METHOD };
})();
