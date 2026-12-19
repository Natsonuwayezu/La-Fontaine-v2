// Transcripts: the yearly results of one learner across all years. Print it for a transfer or a file.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui, K = ELF.printkit;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const low = v => v != null && Number(v) < 50;
  let host = null, out = null, cur = null;

  function draw(){
    const q = el('input', { class: 'input', type: 'search', placeholder: 'Search a learner by name or code', 'aria-label': 'Search a learner' }); const hits = el('div', { class: 'hs-found' }); let t = null, seq = 0;
    q.oninput = () => { clearTimeout(t); const my = ++seq; t = setTimeout(async () => { if (q.value.trim().length < 2) { put(hits); return; }
      try { const r = await rpc('_students_list', { p_year: null, p_class: null, p_status: 'all', p_q: q.value, p_gender: null, p_sort: 'name', p_limit: 8, p_offset: 0 }); if (my !== seq) return;
        put(hits, r.rows.length ? r.rows.map(s => el('button', { type: 'button', class: 'hs-hit tr-hit', onclick: () => { put(hits); q.value = ''; open(s.id); } }, el('span', {}, el('b', {}, (s.last_name || '').toUpperCase() + ' ' + s.first_name), el('small', {}, ` ${s.code} · ${s.class_name || s.status}`)), icon('chevron-right'))) : el('p', { class: 'hs-hint' }, 'No learner found.')); }
      catch (e) { put(hits, el('p', { class: 'hs-hint' }, ui.errText(e))); } }, 250); };
    out = el('div', { class: 'tr-out' });
    put(host, ELF.shell.pageHead({ title: 'Transcripts', sub: 'Results of one learner across every year at the school.', actions: [el('button', { class: 'btn btn--primary', id: 'tr-print', onclick: printIt }, icon('print'), 'Print')] }), el('div', { class: 'card tr-find' }, q, hits), out);
    put(out, ui.empty({ icon: 'scroll', title: 'Choose a learner', text: 'Search by name or code to see the transcript.' }));
  }
  async function open(id){
    put(out, D.skeleton());
    try { cur = await rpc('_transcript', { p_student: id }); show(); } catch (e) { put(out, D.failed(e, () => open(id))); }
  }
  function show(){
    const s = cur.student;
    put(out, el('div', { class: 'card tr-head' }, el('div', {}, el('h2', {}, s.name), el('small', {}, `${s.code} · ${s.gender === 'F' ? 'Girl' : 'Boy'}${s.dob ? ' · born ' + new Date(s.dob + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}`)), ui.badge(s.status, s.status === 'Active' ? 'ok' : 'warn')),
      cur.years.length ? cur.years.map(y => el('div', { class: 'card tr-year' }, el('div', { class: 'tr-year__h' }, el('b', {}, y.year), el('span', {}, y.class), el('span', { class: 'spacer' }),
          el('span', { class: 'tr-pct' + (low(y.pct) ? ' is-low' : '') }, Number(y.pct).toFixed(1) + '%'), y.grade ? ui.badge(y.grade, low(y.pct) ? 'bad' : 'ok') : null, el('small', {}, y.rank ? `${ELF.reportCard.position(y.rank, y.size, 'en')}` : '')),
        el('div', { class: 'tr-sub' }, y.subjects.map(x => el('span', { class: 'tr-chip' + (low(x.pct) ? ' is-low' : '') }, x.name, el('b', {}, x.pct == null ? '–' : Number(x.pct).toFixed(0) + '%')))),
        y.terms && Object.keys(y.terms).length ? el('small', { class: 'tr-terms' }, Object.keys(y.terms).sort().map(n => `Term ${n}: ${Number(y.terms[n].pct).toFixed(1)}%`).join('  ·  ')) : null))
        : ui.empty({ icon: 'scroll', title: 'No results yet', text: 'This learner has no marks in any year.' }));
  }
  function printIt(){
    if (!cur) { ui.toast('Choose a learner first.', 'info'); return; }
    const s = cur.student, E = K.esc;
    const html = K.header('Academic transcript', `${s.name} · ${s.code}`) + `<p style="margin:0 0 8px"><b>Learner:</b> ${E(s.name)} &nbsp; <b>Code:</b> ${E(s.code)} &nbsp; <b>Gender:</b> ${s.gender === 'F' ? 'F' : 'M'}${s.dob ? ' &nbsp; <b>Born:</b> ' + E(s.dob) : ''}</p>` +
      cur.years.map(y => `<table style="margin-bottom:10px"><thead><tr><th colspan="2">${E(y.year)} · ${E(y.class)}</th><th class="n">Result ${Number(y.pct).toFixed(1)}%${y.grade ? ' · ' + E(y.grade) : ''}${y.rank ? ' · ' + E(ELF.reportCard.position(y.rank, y.size, 'en')) : ''}</th></tr></thead><tbody>` +
        y.subjects.map(x => `<tr><td colspan="2">${E(x.name)}</td><td class="n${low(x.pct) ? ' bad' : ''}">${x.pct == null ? '–' : Number(x.pct).toFixed(1) + '%'}</td></tr>`).join('') + `</tbody></table>`).join('') +
      `<div class="pk-sig"><div>Registrar</div><div>Headteacher</div></div><div class="pk-f">Printed ${new Date().toLocaleDateString('en-GB')} · figures are the yearly averages from the class registers</div>`;
    K.print(html, '', false);
  }
  ELF.pages['transcripts'] = { render(root){ host = root; cur = null; draw(); } };
})();
