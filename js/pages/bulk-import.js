// Import learners from a CSV file: check every row first, then save only the rows that are correct.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const ALIAS = {
    first_name: ['first name', 'firstname', 'given name', 'prenom', 'prénom'], last_name: ['last name', 'lastname', 'surname', 'family name', 'nom'], gender: ['sex', 'sexe'],
    date_of_birth: ['date of birth', 'dob', 'birth date', 'birthdate', 'born', 'date de naissance'], class: ['classe', 'grade', 'class name'],
    guardian_first_name: ['guardian first name', 'parent first name', 'guardian name'], guardian_last_name: ['guardian last name', 'parent last name'],
    guardian_phone: ['guardian phone', 'parent phone', 'phone', 'telephone', 'tel'], guardian_relation: ['guardian relation', 'relation'], address: ['address', 'adresse']};
  const TEMPLATE = [['first_name', 'last_name', 'gender', 'date_of_birth', 'class', 'guardian_first_name', 'guardian_last_name', 'guardian_phone', 'guardian_relation', 'address'],
    ['Alice', 'Uwase', 'F', '2016-03-04', 'PRIMARY 1A', 'Marie', 'Mukamana', '0788123456', 'Mother', 'Gisenyi']];
  const S = { year: null }; let host = null, rows = null, years = null, report = null;
  const norm = h => String(h || '').toLowerCase().replace(/^\ufeff/, '').replace(/[_\-]+/g, ' ').trim();

  function parseCsv(text){
    const first = text.split(/\r?\n/, 1)[0] || ''; const d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
    const out = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === d) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
    if (cell !== '' || row.length) { row.push(cell); out.push(row); }
    return out.filter(r => r.some(x => String(x).trim() !== ''));
  }
  function toObjects(table){
    const head = table[0].map(norm); const map = {};
    Object.keys(ALIAS).forEach(k => { const i = head.findIndex(h => h === norm(k) || ALIAS[k].includes(h)); if (i >= 0) map[k] = i; });
    const missing = ['first_name', 'last_name', 'gender', 'date_of_birth', 'class'].filter(k => map[k] == null);
    if (missing.length) throw new Error('The file has no column for: ' + missing.map(m => m.replace(/_/g, ' ')).join(', ') + '. Download the template to see the columns.');
    return table.slice(1).map(r => { const o = {}; Object.keys(map).forEach(k => { o[k] = String(r[map[k]] == null ? '' : r[map[k]]).trim(); }); return o; });
  }

  async function load(){
    try { put(host, D.skeleton()); const r = await rpc('_years_list', {}); years = r.years; if (!S.year) S.year = r.current; start(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function start(){
    rows = null; report = null;
    const ys = ui.field({ label: 'Enrol into year', type: 'select', value: String(S.year), options: years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = () => { S.year = Number(ys.input.value); };
    const file = el('input', { type: 'file', accept: '.csv,.txt,text/csv', class: 'im-file', id: 'im-file', 'aria-label': 'Choose a CSV file' });
    file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const t = await f.text(); const table = parseCsv(t); if (table.length < 2) throw new Error('The file has no learners under the header row.'); rows = toObjects(table); await check(); } catch (e) { ui.toast(e.message || ui.errText(e), 'bad'); } };
    put(host, ELF.shell.pageHead({ title: 'Import learners', sub: 'Add many learners at once from a spreadsheet saved as CSV.', actions: [el('button', { class: 'btn btn--soft', onclick: () => K.csv('learners-import-template.csv', TEMPLATE) }, icon('file-arrow-down'), 'Download template')] }),
      el('div', { class: 'card im-box' }, el('ol', { class: 'im-steps' }, el('li', {}, 'Download the template and fill one learner per row. Gender is M or F, the date looks like 2016-03-04, and the class must exist in the year.'),
        el('li', {}, 'Choose the year, then pick your file. Every row is checked before anything is saved.'), el('li', {}, 'Rows with a problem are listed and skipped. A learner who already exists is never added twice.')),
        el('div', { class: 'im-pick' }, ys.wrap, el('label', { class: 'btn btn--primary', for: 'im-file' }, icon('file-import'), 'Choose CSV file'), file)),
      el('div', { id: 'im-out' }));
  }
  async function check(){
    const out = document.getElementById('im-out'); put(out, D.skeleton());
    try {
      if (rows.length > 500) throw new Error('The file has ' + rows.length + ' rows. Import at most 500 at a time.');
      report = await rpc('_import_check', { p_rows: rows, p_year: S.year });
      const bad = report.total - report.ok;
      put(out, el('div', { class: 'card im-sum' }, el('div', {}, el('b', {}, `${report.ok} of ${report.total} rows are ready`), el('small', {}, ` for ${report.year}${bad ? ` · ${bad} will be skipped` : ''}`)),
        el('div', { class: 'im-act' }, el('button', { class: 'btn btn--ghost', onclick: start }, 'Start again'), el('button', { class: 'btn btn--primary', id: 'im-go', disabled: report.ok === 0, onclick: commit }, icon('check'), `Import ${report.ok} learner${report.ok === 1 ? '' : 's'}`))),
        el('div', { class: 'card md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Line'), el('th', { class: 'md-sticky' }, 'Learner'), el('th', {}, 'Result'))),
          el('tbody', {}, report.rows.map(r => el('tr', {}, el('td', {}, r.line + 1), el('td', { class: 'md-sticky md-name' }, r.name), el('td', {}, r.ok ? ui.badge('Ready', 'ok') : ui.badge(r.dup ? 'Exists' : 'Problem', r.dup ? 'warn' : 'bad'), r.ok ? null : el('small', { class: 'im-msg' }, ' ' + r.message))))))));
    } catch (e) { put(out, D.failed(e, check)); }
  }
  async function commit(){
    if (!await ui.confirm({ title: `Import ${report.ok} learners?`, message: 'They are saved as new learners in ' + report.year + '. You can undo nothing in bulk, so check the list first.', confirmLabel: 'Import' })) return;
    const r = await ui.act(document.getElementById('im-go'), () => rpc('_import_commit', { p_rows: rows, p_year: S.year }), null); if (!r) return;
    const out = document.getElementById('im-out');
    put(out, el('div', { class: 'card im-sum' }, el('div', {}, el('b', {}, `${r.created} learner${r.created === 1 ? '' : 's'} added`), el('small', {}, r.skipped ? ` · ${r.skipped} skipped` : '')),
      el('div', { class: 'im-act' }, el('a', { class: 'btn btn--soft', href: '#/students' }, 'Open learners'), el('button', { class: 'btn btn--ghost', onclick: start }, 'Import another file'))),
      r.errors.length ? el('div', { class: 'card im-box' }, el('b', {}, 'Skipped rows'), el('ul', {}, r.errors.map(x => el('li', {}, `Line ${x.line + 1}: ${x.message}`)))) : null);
    ui.toast(`${r.created} learners added.`, 'ok');
  }
  ELF.pages['bulk-import'] = { render(root){ host = root; load(); } };
})();
