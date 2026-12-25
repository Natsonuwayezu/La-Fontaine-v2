// Holiday report cards: one card per learner for a holiday class, printed one per page. The results table is on Holiday class register.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit, H = ELF.hol;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const S = { cls: null }; let host = null, lst = null, body = null, data = null, lk = null;
  const pos = r => r.pos == null ? '–' : H.pos(r.pos, data.ranked);

  async function load(){
    try {
      put(host, D.skeleton()); lst = await rpc('_hs_class_list', { p_after: H.after() });
      if (!lst.classes.some(c => c.id === S.cls)) S.cls = lst.classes.length ? lst.classes[0].id : null;
      put(host, ELF.shell.pageHead({ title: 'Holiday report cards', sub: H.sub(lst.period), actions: [el('button', { class: 'btn btn--soft', id: 'hr-csv', onclick: csv }, icon('file-csv'), 'CSV'), el('button', { class: 'btn btn--primary', id: 'hr-all', onclick: () => printCards(null) }, icon('print'), 'Print all cards')] }), H.banner(lst.period),
        lst.classes.length ? el('div', { class: 'stu-chips tt-pick' }, lst.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : ''), onclick: () => { S.cls = c.id; load(); } }, `${c.name} (${c.learners})`))) : null,
        body = el('div', {}));
      fetch1();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  async function fetch1(){
    if (!S.cls) { put(body, ui.empty({ icon: 'sun', title: 'No class to show', text: 'Holiday classes appear here once they exist and you are allowed to see them.' })); return; }
    put(body, D.skeleton());
    try { data = await rpc('_hs_report', { p_class: S.cls }); lk = null; try { lk = await rpc('_hs_lock_state', { p_class: S.cls }); } catch (e) { lk = null; } list(); } catch (e) { put(body, D.failed(e, fetch1)); }
  }
  // Confirming the holiday report cards locks their marks; reopening is for the super administrator.
  function lockBar(){
    if (!lk || !lk.total) return null;
    const done = lk.locked === lk.total;
    return el('div', { class: 'card hr-lock' }, el('div', { class: 'card__body hr-lock__in' },
      el('span', {}, icon(done ? 'lock' : 'lock-open'), done ? ' These report cards are confirmed. The marks are locked.' : ` Marks are open (${lk.total - lk.locked} of ${lk.total} assessments).`),
      done ? (lk.can_reopen ? el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: reopenHol }, 'Reopen') : null)
           : (lk.can_confirm ? el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: confirmHol }, 'Confirm and lock') : null)));
  }
  function confirmHol(){
    ui.modal({ title: 'Confirm holiday report cards', body: el('p', {}, `This locks every mark of ${lk.class}. A later change needs a request that the super administrator approves. The holiday teachers and administrators are told.`),
      actions: [{ label: 'Cancel', kind: 'ghost', close: true }, { label: 'Confirm and lock', kind: 'primary', onclick: async e => {
        const r = await ui.act(e.currentTarget, () => rpc('_hs_confirm', { p_class: S.cls }), 'Holiday report cards confirmed'); if (!r) return false; fetch1(); } }] });
  }
  function reopenHol(){
    const why = ui.field({ label: 'Why is it being reopened?', type: 'text', value: '' });
    ui.modal({ title: 'Reopen holiday marks', body: why.wrap, actions: [{ label: 'Cancel', kind: 'ghost', close: true }, { label: 'Reopen', kind: 'danger', onclick: async e => {
      const r = await ui.act(e.currentTarget, () => rpc('_hs_reopen', { p_class: S.cls, p_reason: why.value() }), 'Marks reopened'); if (!r) return false; fetch1(); } }] });
  }
  function list(){
    const d = data;
    if (!d.rows.length) { put(body, ui.empty({ icon: 'users', title: 'No learners', text: 'Nobody attends this class yet.' })); return; }
    put(body, lockBar(), el('div', { class: 'hm-sum' }, el('span', {}, 'Learners ', el('b', {}, d.size)), el('span', {}, 'With marks ', el('b', {}, d.ranked)), el('span', {}, 'Class average ', el('b', {}, d.average == null ? '–' : d.average + '%'))),
      el('div', { class: 'hr-list' }, d.rows.map(r => el('div', { class: 'card hr-row' }, el('div', { class: 'hr-who' }, el('b', {}, r.name), el('small', {}, r.code)),
        el('div', { class: 'hr-n' + (H.low(r.pct) ? ' is-low' : '') }, r.pct == null ? 'No marks' : r.pct + '%'), el('div', { class: 'hr-p' }, pos(r)),
        el('button', { class: 'btn btn--soft btn--sm', disabled: r.pct == null, onclick: () => printCards(r.id) }, icon('print'), 'Card')))),
      el('p', { class: 'hs-hint' }, 'A learner with no marks has no card. Absent is never counted as zero.'));
  }
  const cardHtml = r => {
    const d = data, p = d.period, subj = d.subjects.filter(s => r.detail[String(s.id)]);
    return `<section class="hc">${K.header('Holiday report card', `${p.name} · ${p.year}`)}
      <div class="hc-id"><div><small>Learner</small><b>${K.esc(r.name)}</b></div><div><small>Code</small><b>${K.esc(r.code)}</b></div><div><small>Class</small><b>${K.esc(d.class)}</b></div></div>
      <table><thead><tr><th>Subject</th><th class="n">Marks</th><th class="n">Out of</th><th class="n">%</th></tr></thead><tbody>${subj.map(s => { const x = r.detail[String(s.id)], v = r.subjects[String(s.id)];
        return `<tr><td>${K.esc(s.name)}</td><td class="n">${Number(x.got)}</td><td class="n">${Number(x.possible)}</td><td class="n${H.low(v) ? ' bad' : ''}">${v}%</td></tr>`; }).join('')}
        <tr class="hc-tot"><td>Overall</td><td class="n">${Number(r.got)}</td><td class="n">${Number(r.possible)}</td><td class="n${H.low(r.pct) ? ' bad' : ''}">${r.pct}%</td></tr></tbody></table>
      <div class="hc-pos"><span>Position in class</span><b>${K.esc(pos(r))}</b></div>
      <div class="hc-note"><small>Teacher's comment</small></div>
      <div class="pk-sig"><div>Class teacher</div><div>Head teacher</div></div></section>`;
  };
  function printCards(id){
    if (!data) return; const rows = data.rows.filter(r => r.pct != null && (id == null || r.id === id));
    if (!rows.length) { ui.toast('Nobody has marks to print yet.', 'warn'); return; }
    K.print(rows.map(cardHtml).join(''), '.hc{page-break-after:always}.hc:last-child{page-break-after:auto}.hc-id{display:flex;gap:18px;margin:6px 0 12px}.hc-id div{flex:1;border:1px solid #ccd;border-radius:6px;padding:6px 8px}.hc-id small{display:block;color:#666;font-size:9.5px}.hc-id b{font-size:12.5px}.hc-tot td{font-weight:800;border-top:2px solid #1a3a5c}.hc-pos{display:flex;justify-content:space-between;margin:14px 0;padding:8px 10px;background:#eef3f8;border-radius:6px;font-size:13px}.hc-note{height:80px;border:1px solid #ccd;border-radius:6px;padding:6px 8px;margin-top:10px}.hc-note small{color:#666}');
  }
  function csv(){
    if (!data) return; const d = data;
    K.csv(`Holiday results - ${d.class}.csv`.replace(/[\\/:*?"<>|]/g, ''), [['Learner', 'Code', ...d.subjects.map(s => s.name), 'Overall %', 'Position'], ...d.rows.map(r => [r.name, r.code, ...d.subjects.map(s => r.subjects[String(s.id)] ?? ''), r.pct ?? '', r.pos ?? ''])]);
  }
  ELF.pages['holidays-reports'] = { render(root){ host = root; load(); } };
})();
