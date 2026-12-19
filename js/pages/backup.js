// Backup: download a snapshot of the school data as one file, and check an older file against today's data.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const PAGE = 2000; let host = null, info = null;
  const when = s => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const total = c => Object.values(c).reduce((a, b) => a + Number(b), 0);

  async function load(){
    try { put(host, D.skeleton()); info = await rpc('_backup_counts', {}); draw(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const prog = el('div', { class: 'bk-prog', hidden: true }, el('div', { class: 'bk-bar' }, el('i', { id: 'bk-fill' })), el('small', { id: 'bk-txt' }, ''));
    const go = el('button', { class: 'btn btn--primary', id: 'bk-go', onclick: () => run(go, prog) }, icon('cloud-arrow-down'), 'Download a backup now');
    const file = el('input', { type: 'file', accept: '.json,application/json', id: 'bk-file', class: 'im-file', 'aria-label': 'Choose a backup file' }); const res = el('div', { id: 'bk-res' });
    file.onchange = () => compare(file.files[0], res);
    put(host, ELF.shell.pageHead({ title: 'Backup', sub: `${Object.keys(info.counts).length} tables · ${total(info.counts).toLocaleString('en-GB')} rows right now` }),
      el('div', { class: 'card bk-box' }, el('h3', {}, 'Take a backup'), el('p', {}, 'Saves every school table (learners, marks, fees, payments, settings and the log) in one file. Passwords, sign-in sessions and registered devices are never included. Keep the file somewhere safe, off this computer.'), go, prog),
      el('div', { class: 'card bk-box' }, el('h3', {}, 'Check an older backup'), el('p', {}, 'Compares a backup file with today\'s data table by table, so you can see what changed since. It only reads the file; nothing is changed.'),
        el('label', { class: 'btn btn--soft', for: 'bk-file' }, icon('file-circle-check'), 'Choose backup file'), file, res),
      el('div', { class: 'card bk-box' }, el('h3', {}, 'Restoring'), el('p', {}, 'There is no restore button here on purpose, so nobody can overwrite live data by accident. To restore, send the backup file to the person who maintains the database.')),
      el('div', { class: 'card bk-box' }, el('h3', {}, 'Recent backups'), info.runs.length ? el('div', { class: 'md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'When'), el('th', {}, 'By'), el('th', {}, 'Tables'), el('th', {}, 'Rows'))),
        el('tbody', {}, info.runs.map(r => el('tr', {}, el('td', {}, when(r.at)), el('td', {}, r.by || '—'), el('td', {}, r.tables), el('td', {}, Number(r.rows).toLocaleString('en-GB'))))))) : el('p', { class: 'hs-hint' }, 'No backup has been taken yet.')));
  }
  async function run(btn, prog){
    btn.disabled = true; prog.hidden = false; const fill = document.getElementById('bk-fill'), txt = document.getElementById('bk-txt');
    try {
      const names = Object.keys(info.counts), grand = total(info.counts) || 1; const data = {}; let done = 0;
      for (const t of names) { data[t] = []; const n = Number(info.counts[t]);
        for (let off = 0; off < n; off += PAGE) { const part = await rpc('_backup_page', { p_table: t, p_offset: off, p_limit: PAGE }); data[t].push(...part); done += part.length; fill.style.width = Math.min(100, Math.round(100 * done / grand)) + '%'; txt.textContent = `${t} · ${done.toLocaleString('en-GB')} of ${grand.toLocaleString('en-GB')} rows`; } }
      const taken = new Date().toISOString(); const counts = {}; names.forEach(t => { counts[t] = data[t].length; });
      K.save(`school-backup-${taken.slice(0, 16).replace(/[:T]/g, '-')}.json`, JSON.stringify({ format: 'elf-backup-1', taken_at: taken, school: ELF.state.schoolName ? ELF.state.schoolName() : '', counts, tables: data }));
      await rpc('_backup_log', { p_tables: names.length, p_rows: done, p_note: null }); ui.toast('Backup saved.', 'ok'); load();
    } catch (e) { ui.toast(ui.errText(e), 'bad'); btn.disabled = false; prog.hidden = true; }
  }
  async function compare(f, res){
    if (!f) return; put(res, D.skeleton());
    try {
      const j = JSON.parse(await f.text()); if (j.format !== 'elf-backup-1' || !j.counts) throw new Error('This is not a school backup file.');
      const now = (await rpc('_backup_counts', {})).counts; const names = [...new Set([...Object.keys(j.counts), ...Object.keys(now)])].sort(); const diff = names.filter(t => Number(j.counts[t] || 0) !== Number(now[t] || 0));
      put(res, el('p', { class: 'bk-when' }, `Backup taken ${when(j.taken_at)} · ${total(j.counts).toLocaleString('en-GB')} rows then, ${total(now).toLocaleString('en-GB')} now.`),
        diff.length ? el('div', { class: 'md-wrap' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Table'), el('th', {}, 'In backup'), el('th', {}, 'Now'), el('th', {}, 'Change'))),
          el('tbody', {}, diff.map(t => { const d = Number(now[t] || 0) - Number(j.counts[t] || 0); return el('tr', {}, el('td', {}, t.replace(/^_/, '')), el('td', {}, j.counts[t] == null ? '—' : j.counts[t]), el('td', {}, now[t] == null ? '—' : now[t]), el('td', { class: d < 0 ? 'is-low' : '' }, (d > 0 ? '+' : '') + d)); })))) : ui.alert('ok', 'Same row counts', 'Every table has the same number of rows as in the backup.'));
    } catch (e) { put(res, ui.alert('bad', 'Could not read the file', e.message || ui.errText(e))); }
  }
  ELF.pages['backup'] = { render(root){ host = root; load(); } };
})();
