// Report cards (administrators): the same card the parent portal shows, made from the register engine.
// One card on screen at a time, scaled to the screen. Print one card or the whole class, one A4 page per learner.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui, RC = () => ELF.reportCard;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  let host = null, opt = null, reg = null, extras = null, stage = null, seq = 0, refit = null, qrWarned = false;
  const F = { year: null, kind: 'term', term: null, cls: '', idx: 0 };
  const KINDS = [['welcoming', 'Welcoming tests'], ['midterm', 'Midterm'], ['term', 'End of term'], ['annual', 'Annual']];
  const KIND_TITLE = { welcoming: 'Welcoming test report', midterm: 'Midterm report', term: 'End of term report', annual: 'Annual report' };
  const classOf = () => (opt && opt.classes.find(c => String(c.id) === String(F.cls))) || null;
  const isNursery = () => { const c = classOf(); return !!c && String(c.level).toLowerCase() === 'nursery'; };
  const termOf = () => (opt.terms.find(t => t.id === F.term) || null);

  async function loadOptions(){
    opt = await rpc('_register_options', { p_year: F.year });
    F.year = opt.year.id;
    if (!opt.terms.some(t => t.id === F.term)) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; F.term = t ? t.id : null; }
    if (!opt.classes.some(c => String(c.id) === String(F.cls))) F.cls = opt.classes[0] ? String(opt.classes[0].id) : '';
    if (F.kind === 'welcoming' && isNursery()) F.kind = 'midterm';
  }

  const ctx = () => ({
    school: extras.school, headmaster: extras.headmaster, portalUrl: extras.portal_url, tokens: extras.tokens || {},
    termNumber: F.kind === 'annual' ? null : (termOf() && termOf().number)
  });

  async function load(){
    const my = ++seq;
    if (!F.cls || (F.kind !== 'annual' && !F.term)) { reg = null; drawBody(); return; }
    stage && stage.replaceChildren(ui.skeleton(6));
    try {
      const [r, x] = await Promise.all([
        rpc('_register', { p_year: F.year, p_class: Number(F.cls), p_kind: F.kind, p_term: F.kind === 'annual' ? null : F.term }),
        rpc('_report_card_extras', { p_year: F.year, p_class: Number(F.cls) })
      ]);
      if (my !== seq) return;
      reg = r; extras = x; F.idx = Math.min(F.idx, Math.max(0, reg.learners.length - 1));
      drawBody();
    } catch (e) {
      if (my !== seq) return;
      body.replaceChildren(ui.alert('bad', 'The report cards could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: load }, 'Try again'));
    }
  }

  let body = null;
  function drawPage(){
    const years = el('select', { class: 'select', 'aria-label': 'Year', onchange: async e => { F.year = Number(e.target.value); F.term = null; F.cls = ''; await loadOptions(); drawPage(); load(); } },
      opt.years.map(y => el('option', { value: y.id, selected: y.id === F.year }, y.name + (y.active ? ' · now' : ''))));
    const head = ELF.shell.pageHead({ title: 'Report cards', sub: 'The same card parents see on the portal. Print one learner or the whole class.', actions: years });
    const kinds = el('div', { class: 'stu-chips' }, KINDS.map(([k, t]) => el('button', { type: 'button', class: 'chip' + (F.kind === k ? ' is-on' : ''), disabled: k === 'welcoming' && isNursery(),
      title: k === 'welcoming' && isNursery() ? 'Welcoming tests exist for primary classes only' : null, onclick: () => { F.kind = k; F.idx = 0; drawPage(); load(); } }, t)));
    const terms = F.kind === 'annual' ? null : el('div', { class: 'stu-chips' }, opt.terms.map(t => el('button', { type: 'button', class: 'chip' + (F.term === t.id ? ' is-on' : ''), onclick: () => { F.term = t.id; F.idx = 0; drawPage(); load(); } },
      t.name, t.status === 'active' ? el('span', { class: 'chip__n' }, 'now') : null)));
    const cls = el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = e.target.value; F.idx = 0; if (F.kind === 'welcoming' && isNursery()) F.kind = 'midterm'; drawPage(); load(); } },
      opt.classes.map(x => el('option', { value: x.id, selected: String(x.id) === F.cls }, x.name)));
    body = el('div', { class: 'rcp-body' }, ui.skeleton(5));
    host.replaceChildren(head, el('div', { class: 'card' }, el('div', { class: 'card__body stu-top' }, kinds, terms, el('div', { class: 'cr-filters' }, cls))), body);
  }

  const items = async list => {
    const c = ctx(), out = [];
    for (const L of list) out.push({ data: RC().dataFor(F.kind, reg, L, c), qr: await RC().qrFor(c, L.code), L });
    return out;
  };

  async function printList(list, scope, btn){
    await ui.act(btn, async () => {
      const its = await items(list);
      const wantQr = its.some(i => (extras.tokens || {})[i.L.code]);
      if (wantQr && its.some(i => (extras.tokens || {})[i.L.code] && !i.qr)) ui.toast('The QR code could not be drawn, so those cards print with an empty QR box.', 'warn');
      await RC().print(F.kind, its, `${KIND_TITLE[F.kind]} - ${reg.meta.class_name}`);
      try { await rpc('_report_cards_log', { p_year: F.year, p_class: Number(F.cls), p_kind: F.kind, p_term: F.kind === 'annual' ? null : F.term, p_count: its.length, p_scope: scope }); } catch (e) { /* the print already happened */ }
    });
  }

  async function downloadList(list, scope, btn){
    const label = btn.querySelector('.dl-label'), keep = label ? label.textContent : '';
    await ui.act(btn, async () => {
      const its = await items(list);
      if (its.some(i => (extras.tokens || {})[i.L.code] && !i.qr)) ui.toast('The QR code could not be drawn, so those cards have an empty QR box.', 'warn');
      const m = reg.meta, title = `${KIND_TITLE[F.kind]} - ${m.class_name}`;
      const name = scope === 'one' ? `${title} - ${list[0].name}` : title;
      try {
        const r = await RC().download(F.kind, its, title, name, (i, n, st) => { if (label) label.textContent = st === 'saving' ? ' Saving…' : ` Page ${i} of ${n}…`; });
        ui.toast(`Downloaded ${r.name} (${r.pages} page${r.pages === 1 ? '' : 's'}, ${(r.bytes / 1048576).toFixed(1)} MB).`, 'success');
        try { await rpc('_report_cards_log', { p_year: F.year, p_class: Number(F.cls), p_kind: F.kind, p_term: F.kind === 'annual' ? null : F.term, p_count: its.length, p_scope: 'download-' + scope }); } catch (e) { /* the file is already saved */ }
      } finally { if (label) label.textContent = keep; }
    });
  }

  async function drawCard(){
    const my = ++seq, L = reg.learners[F.idx];
    if (!L) return;
    const c = ctx();
    const qr = await RC().qrFor(c, L.code);
    if (my !== seq) return;
    if ((extras.tokens || {})[L.code] && !qr && !qrWarned) { qrWarned = true; ui.toast('The QR code could not be drawn (the QR library did not load). The card shows an empty QR box.', 'warn'); }
    const sheet = RC().build(F.kind, RC().dataFor(F.kind, reg, L, c), { qr });
    if (refit) refit = null;
    refit = RC().mount(stage, sheet);
    qrNote.textContent = (extras.tokens || {})[L.code] ? '' : 'This learner has no QR link yet, so the QR box stays empty.';
  }

  let qrNote = null;
  function drawBody(){
    if (!opt.classes.length) { body.replaceChildren(ui.empty({ icon: 'file-lines', title: 'No class to show', text: 'No class runs in this year.' })); return; }
    if (!reg) { body.replaceChildren(ui.empty({ icon: 'file-lines', title: 'Choose a period', text: 'Pick a term and a class.' })); return; }
    const L = reg.learners, m = reg.meta;
    if (!L.length || !reg.subjects.length) { body.replaceChildren(ui.empty({ icon: 'clipboard-list', title: 'No marks in this period yet', text: `${m.class_name} has no marks for this report${m.term_name ? ' in ' + m.term_name : ''}, so there are no cards to print.` })); return; }
    const tok = extras.tokens || {}, withQr = L.filter(l => tok[l.code]).length;
    const pick = el('select', { class: 'select rcp-pick', 'aria-label': 'Learner', onchange: e => { F.idx = Number(e.target.value); drawBody(); } },
      L.map((l, i) => el('option', { value: i, selected: i === F.idx }, `${l.name}${l.rank != null ? ' · ' + RC().ordinal(l.rank, m.lang) : ''}`)));
    const prev = el('button', { type: 'button', class: 'btn btn--soft btn--icon', 'aria-label': 'Previous learner', disabled: F.idx === 0, onclick: () => { F.idx--; drawBody(); } }, icon('chevron-left'));
    const next = el('button', { type: 'button', class: 'btn btn--soft btn--icon', 'aria-label': 'Next learner', disabled: F.idx >= L.length - 1, onclick: () => { F.idx++; drawBody(); } }, icon('chevron-right'));
    const one = el('button', { type: 'button', class: 'btn btn--soft', onclick: e => printList([L[F.idx]], 'one', e.currentTarget) }, icon('print'), ' Print this card');
    const all = el('button', { type: 'button', class: 'btn btn--primary', onclick: e => printList(L, 'class', e.currentTarget) }, icon('print'), ` Print all ${L.length} cards`);
    const dl1 = el('button', { type: 'button', class: 'btn btn--soft', onclick: e => downloadList([L[F.idx]], 'one', e.currentTarget) }, icon('download'), el('span', { class: 'dl-label' }, ' Download PDF'));
    const dlAll = el('button', { type: 'button', class: 'btn btn--soft', onclick: e => downloadList(L, 'class', e.currentTarget) }, icon('file-arrow-down'), el('span', { class: 'dl-label' }, ` Download all ${L.length} (PDF)`));
    qrNote = el('div', { class: 'rcp-note' });
    stage = el('div', { class: 'rcp-stage' });
    const notes = [];
    if (!withQr) notes.push(ui.alert('warn', 'No QR links for this class yet', 'The cards will print with an empty QR box. The QR links are created when the learners are copied to the portal.'));
    else if (withQr < L.length) notes.push(ui.alert('info', `${L.length - withQr} learner${L.length - withQr === 1 ? '' : 's'} without a QR link`, 'Their cards print with an empty QR box.'));
    body.replaceChildren(
      el('div', { class: 'card' }, el('div', { class: 'card__body rcp-bar' }, el('div', { class: 'rcp-nav' }, prev, pick, next), el('div', { class: 'rcp-actions' }, one, all, dl1, dlAll))),
      ...notes, qrNote, stage);
    drawCard();
  }

  // The card code is large, so it loads only when this page is opened.
  const loadCore = () => ELF.reportCard ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'js/core/reportcard.js?v=' + ((ELF.version && ELF.version.number) || '');
    s.onload = res; s.onerror = () => rej(new Error('The report card code could not be loaded.')); document.head.appendChild(s);
  });

  ELF.pages['report-cards'] = {
    async render(root){
      host = root; host.replaceChildren(ui.skeleton(6));
      try { await loadCore(); } catch (e) { host.replaceChildren(ui.alert('bad', 'This page could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['report-cards'].render(root) }, 'Try again')); return; }
      try { await loadOptions(); } catch (e) { host.replaceChildren(ui.alert('bad', 'This page could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['report-cards'].render(root) }, 'Try again')); return; }
      drawPage(); load();
    }
  };
})();
