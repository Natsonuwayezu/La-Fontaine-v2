// Export: save learners, marks, attendance or finance figures as a CSV file that opens in Excel.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const KINDS = [
    { id: 'students', title: 'Learners', text: 'Names, class, status, guardian and phone.', ic: 'users', fin: false, period: false },
    { id: 'guardians', title: 'Guardians', text: 'Phones, emails and the learners of each guardian.', ic: 'people-roof', fin: false, period: false },
    { id: 'marks', title: 'Marks', text: 'Every mark with its assessment and subject.', ic: 'pen-to-square', fin: false, period: true },
    { id: 'attendance', title: 'Attendance', text: 'Every register entry with reasons.', ic: 'clipboard-user', fin: false, period: true },
    { id: 'fees', title: 'Fees', text: 'Fee lines with waivers, paid and still due.', ic: 'file-invoice-dollar', fin: true, period: true },
    { id: 'payments', title: 'Payments', text: 'Receipts with method, reference and status.', ic: 'receipt', fin: true, period: false },
    { id: 'balances', title: 'Balances', text: 'What each learner owes, with the guardian phone.', ic: 'scale-balanced', fin: true, period: true }];
  const S = { year: null, term: null }; let host = null;

  async function load(){
    try { put(host, D.skeleton()); const r = await rpc('_years_list', {}); if (!S.year) S.year = r.current; draw(r); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(o){
    const role = ELF.state.user.role; const kinds = KINDS.filter(k => role !== 'accountant' || k.fin);
    const ys = ui.field({ label: 'Year', type: 'select', value: String(S.year), options: o.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    const ts = ui.field({ label: 'Term (optional)', type: 'select', value: '', options: [{ value: '', label: 'Whole year' }] });
    const fill = () => { const y = o.years.find(x => x.id === S.year); ts.input.replaceChildren(el('option', { value: '' }, 'Whole year'), ...((y && y.terms) || []).map(x => el('option', { value: String(x.id) }, x.name))); };
    ys.input.onchange = () => { S.year = Number(ys.input.value); fill(); }; fill();
    put(host, ELF.shell.pageHead({ title: 'Export', sub: 'Saves a CSV file with every row, ready for Excel.' }), el('div', { class: 'ex-top' }, ys.wrap, ts.wrap),
      el('div', { class: 'ex-grid' }, kinds.map(k => el('button', { type: 'button', class: 'card ex-card', 'data-kind': k.id, onclick: async e => {
        const btn = e.currentTarget; btn.disabled = true;
        const r = await ui.act(null, () => rpc('_export_data', { p_kind: k.id, p_year: S.year, p_term: k.period && ts.value() ? Number(ts.value()) : null }), null); btn.disabled = false; if (!r) return;
        if (!r.rows.length) { ui.toast('There is nothing to export for this choice.', 'info'); return; }
        const stamp = new Date().toISOString().slice(0, 10); K.csv(`${r.title} - ${r.year} - ${stamp}.csv`, [r.columns, ...r.rows]); ui.toast(`${r.rows.length} rows saved.`, 'ok'); } },
        el('span', { class: 'ex-ic' }, icon(k.ic)), el('b', {}, k.title), el('small', {}, k.text), k.period ? el('small', { class: 'ex-tag' }, 'Follows the year and term above') : null))));
  }
  ELF.pages['bulk-export'] = { render(root){ host = root; load(); } };
})();
