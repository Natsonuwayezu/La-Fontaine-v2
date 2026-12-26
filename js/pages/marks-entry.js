// Marks entry. Choose the term, class, subject and the assessment (pick one that exists, or type a new name),
// load the WHOLE class on one page, type the marks, press Save, read the summary, confirm. One save, then the page is clean again.
//   - A mark box refuses anything that is not a valid mark: it turns red and a message explains why.
//   - The three dots inside the box mark a learner absent or excused.
//   - A locked assessment cannot be typed into. Its owner presses "Request a correction", and the changes go to the super administrator.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const G = () => ELF.gradekit;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const num = n => (n == null || n === '' ? '' : String(Number(n)));
  const val = x => Number(String(x).replace(',', '.'));              // a mark may be typed with a comma
  const today = () => new Date().toLocaleDateString('en-CA');         // yyyy-mm-dd in the school's own time
  const fmtD = d => (d ? ELF.utils.fmtDate(d) : '');
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const queryId = () => { const m = /[?&]a=(\d+)/.exec(location.hash); return m ? Number(m[1]) : null; };
  const TYPED = /^\d{0,4}([.,]\d{0,2})?$/;                            // up to 4 digits and 2 decimals

  let host = null, opt = null, prep = null, cur = null, token = 0, dirty = false, errOpen = false, popEl = null, wired = false;
  const F = { term: null, cls: '', subject: '', typeId: '', title: '', max: '', touched: false, date: today() };

  /* ─────────── small menu (existing assessments, absent / excused) ─────────── */
  function closePop(){
    if (!popEl) return;
    popEl.remove(); popEl = null;
    document.removeEventListener('mousedown', onDoc, true); window.removeEventListener('scroll', closePop, true); window.removeEventListener('resize', closePop);
  }
  function onDoc(e){ if (popEl && !popEl.contains(e.target)) closePop(); }
  function pop(anchor, items, cls){
    closePop();
    const m = el('div', { class: 'mkx-pop ' + (cls || ''), role: 'menu' }, items.map(it => it.head ? el('div', { class: 'mkx-pop__head' }, it.head)
      : el('button', { type: 'button', class: 'mkx-pop__it' + (it.tone ? ' is-' + it.tone : ''), role: 'menuitem', onclick: () => { closePop(); it.run(); } },
          it.icon ? icon(it.icon) : null, el('span', {}, it.label), it.sub ? el('small', {}, it.sub) : null)));
    document.body.appendChild(m); popEl = m;
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const x = Math.min(Math.max(8, r.right - w), innerWidth - w - 8);
    let y = r.bottom + 6; if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    setTimeout(() => { document.addEventListener('mousedown', onDoc, true); window.addEventListener('scroll', closePop, true); window.addEventListener('resize', closePop); }, 0);
  }

  function setDirty(v){ dirty = v; window.onbeforeunload = v ? (e => { e.preventDefault(); e.returnValue = ''; }) : null; }
  function wire(){
    if (wired) return; wired = true;
    window.addEventListener('hashchange', () => { if (!/^#\/marks-entry/.test(location.hash)) { setDirty(false); closePop(); } });
  }

  /* ─────────── 1. choose what to enter ─────────── */
  const classes = () => { const m = new Map(); opt.pairs.filter(p => p.can_enter).forEach(p => { if (!m.has(p.class_id)) m.set(p.class_id, p); }); return [...m.values()]; };
  const subjectsOf = c => opt.pairs.filter(p => p.can_enter && String(p.class_id) === String(c));
  const typesFor = () => { const lvl = (opt.pairs.find(p => String(p.class_id) === String(F.cls)) || {}).level; return opt.types.filter(t => !t.primary_only || lvl === 'Primary'); };
  const typeOf = id => opt.types.find(t => String(t.id) === String(id));
  const match = () => (prep && F.title.trim() ? prep.assessments.find(a => a.title.trim().toLowerCase() === F.title.trim().toLowerCase()) : null);

  // The default maximum comes from the subject's report profile and the date: before the mid-term it is the mid-term maximum,
  // after it the test maximum, and an exam always takes the exam maximum. It can always be changed by hand.
  function maxDefault(){
    const p = prep && prep.profile, ty = typeOf(F.typeId);
    if (!p || !ty) return { v: null, why: '' };
    const mid = prep.term.midterm_date, midMax = p.midterm_max != null ? p.midterm_max : p.test_max;
    if (ty.kind === 'exam') return { v: p.exam_max, why: 'exam maximum for ' + p.name };
    if (ty.kind === 'welcoming') return { v: midMax, why: 'welcoming test maximum for ' + p.name };
    if (mid && F.date && F.date <= mid) return { v: midMax, why: 'before the mid-term (' + fmtD(mid) + ') for ' + p.name };
    return { v: p.test_max, why: (mid ? 'after the mid-term (' + fmtD(mid) + ')' : 'test maximum') + ' for ' + p.name };
  }

  function nextName(){
    const ty = typeOf(F.typeId); if (!ty) return '';
    const esc = ty.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('^' + esc + '\\s*(\\d+)$', 'i');
    let top = 0; ((prep && prep.assessments) || []).forEach(a => { const m = re.exec(a.title.trim()); if (m) top = Math.max(top, Number(m[1])); });
    return ty.name + ' ' + (top + 1);
  }

  async function drawPick(){
    const my = ++token; closePop(); setDirty(false); cur = null;
    if (!F.term) { const t = ELF.state.pickTerm(opt.terms); F.term = t ? t.id : (opt.terms[0] || {}).id || null; }
    const cl = classes();
    if (!cl.some(c => String(c.class_id) === String(F.cls))) { F.cls = cl[0] ? String(cl[0].class_id) : ''; F.subject = ''; }
    const subs = subjectsOf(F.cls);
    if (!subs.some(s => String(s.subject_id) === String(F.subject))) F.subject = subs[0] ? String(subs[0].subject_id) : '';
    const ts = typesFor(); if (!ts.some(t => String(t.id) === String(F.typeId))) F.typeId = ts[0] ? String(ts[0].id) : '';

    const head = ELF.shell.pageHead({ title: 'Marks entry', sub: opt.year.name + '. Choose the assessment, load the class, type the marks.',
      actions: el('a', { class: 'btn btn--soft', href: '#/marks-database' }, icon('table'), 'Marks database') });
    if (!cl.length) { host.replaceChildren(head, ui.empty({ icon: 'chalkboard-user', title: 'No class to enter marks for', text: 'You are not assigned to a class and subject this year. Ask the administration.' })); return; }

    const mkField = (label, node, cls) => el('label', { class: 'field ' + (cls || '') }, el('span', { class: 'field__label' }, label), node);
    const selT = el('select', { class: 'select', 'aria-label': 'Term', onchange: e => { F.term = Number(e.target.value); newTarget(); refresh(); } },
      opt.terms.map(t => el('option', { value: t.id, selected: t.id === F.term }, t.name + (t.status === 'active' ? ' · now' : '') + (t.locked ? ' · locked' : ''))));
    const selC = el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = e.target.value; newTarget(); F.subject = ''; const s = subjectsOf(F.cls)[0]; F.subject = s ? String(s.subject_id) : ''; fillSubjects(); fillTypes(); refresh(); } },
      cl.map(c => el('option', { value: c.class_id, selected: String(c.class_id) === F.cls }, c.class_name)));
    const selS = el('select', { class: 'select', 'aria-label': 'Subject', onchange: e => { F.subject = e.target.value; newTarget(); refresh(); } });
    const selY = el('select', { class: 'select', 'aria-label': 'Type of assessment', onchange: e => { F.typeId = e.target.value; applyDefault(); paintMeta(); } });
    const inT = el('input', { class: 'input mkx-title', type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Pick one that exists, or type a new name', 'aria-label': 'Assessment name', value: F.title });
    const bList = el('button', { type: 'button', class: 'mkx-tool', title: 'Assessments already made for this class and subject', 'aria-label': 'Existing assessments', onclick: e => showExisting(e.currentTarget) }, icon('list'));
    const bAuto = el('button', { type: 'button', class: 'mkx-tool', title: 'Next name for this type of assessment', 'aria-label': 'Suggest the next name', onclick: () => { F.title = nextName(); inT.value = F.title; onTitle(); inT.focus(); } }, icon('wand-magic-sparkles'));
    const inM = el('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Maximum mark', value: F.max, placeholder: 'e.g. 50',
      oninput: e => { F.max = e.target.value.replace(',', '.'); F.touched = true; paintMeta(); } });
    const inD = el('input', { class: 'input', type: 'date', 'aria-label': 'Date', value: F.date, onchange: e => { F.date = e.target.value; applyDefault(); paintMeta(); } });
    const hint = el('div', { class: 'mkx-hint' }), maxHint = el('div', { class: 'mkx-sub faint small' }), termNote = el('div', {});
    const bLoad = el('button', { type: 'button', class: 'btn btn--primary btn--lg mkx-load', onclick: e => loadSheet(e.currentTarget) }, icon('users'), el('span', {}, 'Load students'));

    function newTarget(){ F.title = ''; inT.value = ''; F.touched = false; }
    function fillSubjects(){ selS.replaceChildren(...subjectsOf(F.cls).map(s => el('option', { value: s.subject_id, selected: String(s.subject_id) === F.subject }, s.subject_name))); }
    function fillTypes(){ const t = typesFor(); if (!t.some(x => String(x.id) === String(F.typeId))) F.typeId = t[0] ? String(t[0].id) : ''; selY.replaceChildren(...t.map(x => el('option', { value: x.id, selected: String(x.id) === String(F.typeId) }, x.name))); }
    function showExisting(btn){
      const list = (prep && prep.assessments) || [];
      pop(btn, list.length ? [{ head: 'Already made for this class and subject' }, ...list.map(a => ({ label: a.title, sub: `${a.entered} of ${a.total}` + (a.lock_reason ? ' · locked' : ''), icon: a.lock_reason ? 'lock' : 'file-pen', run: () => { F.title = a.title; inT.value = a.title; onTitle(); } }))]
        : [{ head: 'Nothing yet. Type a name for the first one.' }], 'mkx-pop--list');
    }
    function onTitle(){
      F.title = inT.value;
      const m = match();
      if (m) { F.typeId = String(m.type_id); selY.value = F.typeId; F.max = num(m.max); inM.value = F.max; F.touched = true; if (m.held_on) { F.date = m.held_on; inD.value = F.date; } }
      paintMeta();
    }
    function applyDefault(){
      if (match()) return;
      if (!F.touched) { const d = maxDefault(); F.max = d.v == null ? '' : num(d.v); inM.value = F.max; }
    }
    function paintMeta(){
      const m = match(), d = maxDefault();
      selY.disabled = !!m; inD.disabled = !!(m && m.lock_reason);
      hint.replaceChildren(...(F.title.trim() ? [m ? ui.badge('Existing', 'info') : ui.badge('New assessment', 'ok'),
        el('span', { class: 'faint small' }, m ? ` ${m.entered} of ${m.total} learners have a mark` + (m.lock_reason ? '. Locked: you can view it and request a correction.' : '. Loading it lets you complete or change the marks.') : ' It is created when you save the marks.')] : []));
      maxHint.replaceChildren(...(m ? [] : d.v != null ? [el('span', {}, 'Default ' + num(d.v) + ': ' + d.why + '. '),
        (F.touched && String(F.max) !== num(d.v)) ? el('button', { type: 'button', class: 'linklike', onclick: () => { F.touched = false; applyDefault(); paintMeta(); } }, 'Use ' + num(d.v)) : null]
        : [el('span', {}, prep ? 'No default maximum is set for this subject. Type it.' : '')]));
      const why = prep && prep.term && prep.term.reason;
      termNote.replaceChildren(...(why ? [ui.alert('warn', prep.term.name + ' is locked', why + (prep.can_enter ? ' New assessments cannot be added. You can open an existing one to request a correction.' : ''))] : []));
      bLoad.querySelector('span').textContent = m && m.lock_reason ? 'Open to view' : 'Load students';
    }
    async function refresh(){
      const k = ++token; prep = null; paintMeta();
      if (!F.term || !F.cls || !F.subject) return;
      try {
        const p = await rpc('_marks_prepare', { p_year: opt.year.id, p_term: F.term, p_class: Number(F.cls), p_subject: Number(F.subject) });
        if (k !== token) return; prep = p;
      } catch (e) { if (k === token) ui.toast(ui.errText(e), 'bad'); }
      if (!match()) applyDefault(); paintMeta();
    }
    inT.addEventListener('input', onTitle);
    inT.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); loadSheet(bLoad); } });
    fillSubjects(); fillTypes();
    const form = el('div', { class: 'card' }, el('div', { class: 'card__body mkx-form' },
      el('div', { class: 'mkx-grid3' }, mkField('Term', selT), mkField('Class', selC), mkField('Subject', selS)),
      el('div', { class: 'mkx-grid2' }, mkField('Type', selY), mkField('Assessment name', el('div', { class: 'mkx-combo' }, inT, bList, bAuto))),
      hint,
      el('div', { class: 'mkx-grid2' }, mkField('Out of (maximum)', inM), mkField('Date', inD)),
      maxHint, termNote, el('div', { class: 'mkx-actions' }, bLoad)));
    host.replaceChildren(head, form);
    await refresh();
  }

  /* ─────────── 2. the sheet ─────────── */
  async function loadSheet(btn){
    if (!F.term || !F.cls || !F.subject) { ui.toast('Choose the term, class and subject.', 'warn'); return; }
    const title = F.title.trim(), m = match(), max = val(F.max);
    if (!title) { ui.toast('Pick an assessment from the list, or type a name. The wand suggests the next one.', 'warn'); return; }
    if (!(max > 0) || max > 1000 || isNaN(max)) { ui.toast('Type the maximum mark, for example 50.', 'warn'); return; }
    if (!m && prep && prep.term && prep.term.reason) { ui.toast(prep.term.name + ' is locked. A new assessment cannot be added.', 'bad'); return; }
    if (!m && !(prep && prep.can_enter)) { ui.toast('You are not assigned to this class and subject.', 'bad'); return; }
    await ui.act(btn, async () => {
      if (m) { const d = await rpc('_marks_sheet', { p_assessment: m.id }); startSheet(d, { id: m.id, title: m.title, max: max, date: F.date }); }
      else { const rows = await rpc('_marks_roster', { p_year: opt.year.id, p_class: Number(F.cls) }); startSheet({ learners: rows, can_enter: true, can_view_only: false, lock_reason: null }, null); }
      return true;
    });
  }

  function startSheet(d, ex){
    const cls = classes().concat(opt.pairs).find(c => String(c.class_id) === String(F.cls)), sub = opt.pairs.find(p => String(p.class_id) === String(F.cls) && String(p.subject_id) === String(F.subject));
    const A = d.assessment || {};
    const term = opt.terms.find(t => t.id === F.term) || {};
    cur = {
      aid: ex ? ex.id : null, isNew: !ex, title: ex ? A.title || ex.title : F.title.trim(), max: ex ? Number(F.max) || Number(A.max_score) : val(F.max), date: F.date, typeId: F.typeId,
      className: cls ? cls.class_name : A.class_name, subjectName: sub ? sub.subject_name : A.subject_name, termName: term.name || A.term_name, scale: G().prepare(prep && prep.scale),
      locked: !!d.lock_reason, lockReason: d.lock_reason || '', editable: !!d.can_enter, viewOnly: !!d.can_view_only, corr: false, role: opt.role,
      rows: d.learners.map(l => { const sc = l.score == null ? '' : num(l.score), st = l.mark_status || 'present'; return { sid: l.student_id, code: l.code, name: l.name, status: st, score: sc, o: { status: st, score: sc }, err: '', away: l.student_status && l.student_status !== 'Active' ? l.student_status : '' }; })
    };
    cur.canAsk = cur.locked && (opt.role === 'admin' || opt.role === 'super_admin' || !cur.viewOnly);
    drawSheet();
  }

  const canEdit = () => cur.editable || cur.corr;
  const changed = r => r.status !== r.o.status || r.score !== r.o.score;
  const anyChange = () => cur.rows.some(changed) || (!cur.isNew && cur.editable && (cur.title !== cur.o.title || cur.max !== cur.o.max || cur.date !== cur.o.date));

  function stats(){
    const pcts = []; let abs = 0, exc = 0, miss = 0;
    cur.rows.forEach(r => { if (r.status === 'absent') abs++; else if (r.status === 'excused') exc++; else if (r.score === '') miss++; else pcts.push(val(r.score) / cur.max * 100); });
    const buckets = cur.scale.map(g => ({ ...g, n: 0 })); pcts.forEach(p => { const g = G().of(p, cur.scale); const b = buckets.find(x => x.grade === g.grade); if (b) b.n++; });
    return { n: pcts.length, abs, exc, miss, total: cur.rows.length, avg: mean(pcts), hi: pcts.length ? Math.max(...pcts) : null, lo: pcts.length ? Math.min(...pcts) : null,
             pass: pcts.length ? pcts.filter(p => p >= G().PASS).length / pcts.length * 100 : null, buckets };
  }

  function paintRow(r){
    const u = r.ui, off = r.status !== 'present';
    u.row.classList.toggle('is-off', off); u.row.classList.toggle('is-dirty', changed(r)); u.row.classList.toggle('is-bad', !!r.err);
    u.input.disabled = off || !canEdit(); u.dots.disabled = !canEdit();
    u.input.placeholder = off ? (r.status === 'absent' ? 'Absent' : 'Excused') : '—'; if (off) u.input.value = '';
    let t = ''; let g = null;
    if (!off && r.score !== '' && !r.err) { const pc = val(r.score) / cur.max * 100; g = G().of(pc, cur.scale); t = (Math.round(pc * 10) / 10) + '%'; }
    u.pct.textContent = t; G().tint(u.pct, g); if (g) u.pct.title = g.grade + ' · ' + t;
    u.box.classList.toggle('is-low', !!(g && val(r.score) / cur.max * 100 < G().PASS));
  }

  function paintBar(){
    const s = stats(), done = s.n + s.abs + s.exc, pct = s.total ? Math.round(done / s.total * 100) : 0;
    cur.ui.fill.style.width = pct + '%'; cur.ui.fill.className = pct >= 100 ? 'is-done' : '';
    cur.ui.sum.replaceChildren(el('b', {}, `${done} of ${s.total} entered`), el('span', { class: 'faint' }, [s.abs ? ` · ${s.abs} absent` : '', s.exc ? ` · ${s.exc} excused` : '', s.miss ? ` · ${s.miss} without a mark` : '', s.avg != null ? ` · average ${s.avg.toFixed(1)}%` : ''].join('')));
    setDirty(canEdit() && anyChange());
    cur.ui.saves.forEach(b => b.classList.toggle('is-ready', canEdit() && anyChange()));
  }

  // The box refuses what is not a valid mark: it goes back to the last good value, turns red and says why.
  function refuse(r, msg){
    const box = r.ui.box; box.classList.add('is-refused'); setTimeout(() => box.classList.remove('is-refused'), 900);
    if (errOpen) return; errOpen = true;
    ui.modal({ title: 'Check this mark', body: ui.alert('bad', r.name, msg), actions: [{ label: 'OK', kind: 'primary' }], onClose: () => { errOpen = false; r.ui.input.focus(); } });
  }
  function onType(r){
    const inp = r.ui.input, v = inp.value.trim();
    let why = '';
    if (v !== '') {
      if (/-/.test(v)) why = 'A mark cannot be negative.';
      else if (/[^\d.,]/.test(v)) why = 'A mark is a number. Letters and signs are not allowed. To mark a learner absent, tap the three dots inside the box.';
      else if (!TYPED.test(v)) why = 'Use one decimal point and at most two decimals, for example 17.5.';
      else if (val(v) > cur.max) why = `${v} is more than the maximum of ${num(cur.max)}.`;
    }
    if (why) { inp.value = r.score; try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* not all inputs allow it */ } refuse(r, why); return; }
    r.score = v; r.err = ''; paintRow(r); paintBar();
  }
  function menu(r, btn){
    if (!canEdit()) return;
    const set = (st) => { r.status = st; if (st !== 'present') r.score = ''; r.ui.input.value = r.score; paintRow(r); paintBar(); if (st === 'present') r.ui.input.focus(); };
    pop(btn, [{ head: r.name },
      ...(r.status === 'present' ? [{ label: 'Absent', icon: 'user-slash', run: () => set('absent') }, { label: 'Excused', icon: 'user-clock', run: () => set('excused') },
            ...(r.score !== '' ? [{ label: 'Clear this mark', icon: 'eraser', tone: 'bad', run: () => { r.score = ''; r.ui.input.value = ''; paintRow(r); paintBar(); } }] : [])]
        : [{ label: 'Present: type a mark', icon: 'user-check', run: () => set('present') }, ...(r.status === 'absent' ? [{ label: 'Excused instead', icon: 'user-clock', run: () => set('excused') }] : [{ label: 'Absent instead', icon: 'user-slash', run: () => set('absent') }])])]);
  }
  function focusNext(r){
    const i = cur.rows.indexOf(r);
    for (let k = i + 1; k < cur.rows.length; k++) { const n = cur.rows[k].ui.input; if (!n.disabled) { n.focus(); return; } }
    cur.ui.saves[1].focus();
  }
  function buildRow(r, i){
    const input = el('input', { class: 'mkx-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', 'aria-label': 'Mark for ' + r.name, placeholder: '—', value: r.score });
    const dots = el('button', { type: 'button', class: 'mkx-dots', 'aria-label': 'Absent or excused: ' + r.name, title: 'Absent, excused or clear', onclick: e => menu(r, e.currentTarget) }, icon('ellipsis-vertical'));
    const box = el('div', { class: 'mkx-box' }, input, dots), pct = el('span', { class: 'mkx-pct' });
    const row = el('div', { class: 'mkx-row' }, el('span', { class: 'mkx-n' }, String(i + 1)),
      el('div', { class: 'mkx-name', title: r.name + ' · ' + r.code }, el('b', {}, r.name), r.away ? ui.badge(r.away, 'warn') : null, el('span', { class: 'mkx-code' }, r.code)), box, pct);
    r.ui = { row, input, box, pct, dots };
    input.addEventListener('input', () => onType(r));
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); focusNext(r); } });
    return row;
  }

  function drawSheet(){
    closePop(); cur.o = { title: cur.title, max: cur.max, date: cur.date };
    const saveLabel = cur.corr ? (cur.role === 'super_admin' ? 'Correct marks' : 'Send for approval') : 'Save marks';
    const mkSave = () => { const b = ELF.uk.sendButton({ label: saveLabel, small: true, resetAfter: 700, onClick: () => onSave() }); b.classList.add('mkx-save'); return b; };
    const saves = [mkSave(), mkSave()];
    const fill = el('span', {}), sum = el('div', { class: 'mkx-sum' });
    cur.ui = { fill, sum, saves };
    const back = el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: async () => {
      if (dirty && !(await ui.confirm({ title: 'Leave without saving?', message: 'The marks you typed are not saved yet.', confirmLabel: 'Leave', danger: true }))) return;
      reset(); } }, icon('arrow-left'), 'Change');
    const askBtn = cur.canAsk && !cur.corr ? el('button', { type: 'button', class: 'btn btn--soft', onclick: () => { cur.corr = true; drawSheet(); } }, icon('pen'), cur.role === 'super_admin' ? 'Correct marks' : 'Request a correction') : null;
    const notes = [];
    if (cur.locked && !cur.corr) notes.push(ui.alert('warn', 'Locked: view only', cur.lockReason + (cur.canAsk ? ' To change a mark, press "' + (cur.role === 'super_admin' ? 'Correct marks' : 'Request a correction') + '". Your changes go to the super administrator for approval.' : '')));
    else if (cur.corr) notes.push(ui.alert('info', cur.role === 'super_admin' ? 'Correction mode' : 'Correction request', cur.role === 'super_admin' ? 'Change the marks that are wrong. You will be asked for the reason, and it is written to the audit log.' : 'Change only the marks that are wrong. You will be asked for the reason, and each change waits for the super administrator.'));
    else if (!cur.editable) notes.push(ui.alert('info', 'View only', 'Only the teacher of this subject enters or changes these marks.'));
    const maxTxt = num(cur.max);
    host.replaceChildren(
      el('div', { class: 'card mkx-top' }, el('div', { class: 'card__body mkx-tophead' },
        el('div', { class: 'mkx-titles' }, back, el('h2', {}, cur.title, cur.locked ? icon('lock') : null),
          el('div', { class: 'faint' }, [cur.className, cur.subjectName, cur.termName, 'out of ' + maxTxt, cur.date ? fmtD(cur.date) : ''].filter(Boolean).join(' · '))),
        el('div', { class: 'mkx-topact' }, askBtn, canEdit() ? saves[0] : null))),
      ...notes,
      cur.rows.length ? el('div', { class: 'card mkx-sheet' },
        el('div', { class: 'mkx-legend faint small' }, canEdit() ? 'Type the mark and press Enter for the next learner. The three dots mark a learner absent or excused.' : 'Marks as entered.'),
        el('div', { class: 'mkx-list' }, cur.rows.map(buildRow)),
        el('div', { class: 'mkx-foot' }, el('div', { class: 'as-prog mkx-prog' }, fill), sum, canEdit() ? saves[1] : null))
        : ui.empty({ icon: 'user-graduate', title: 'No learners in this class', text: 'Add learners to the class on the Students page first.' }));
    cur.rows.forEach(paintRow); paintBar();
    if (canEdit() && !matchMedia('(pointer:coarse)').matches) { const f = cur.rows.find(r => !r.ui.input.disabled && r.score === ''); if (f) f.ui.input.focus(); }
  }

  function reset(){
    setDirty(false); cur = null; F.title = ''; F.touched = false; F.date = today();
    if (opt.role === 'admin') { location.hash = '#/marks-database'; return; }
    if (queryId()) history.replaceState(null, '', '#/marks-entry');      // leave the shortcut so a refresh shows the chooser
    drawPick();
  }

  /* ─────────── 3. save: summary, confirm, one call ─────────── */
  function summaryBody(){
    const s = stats(), tile = (v, l) => el('div', { class: 'mkx-tile' }, el('b', {}, v), el('span', {}, l));
    const maxBar = Math.max(1, ...s.buckets.map(b => b.n), s.abs + s.exc, s.miss);
    const bar = (label, n, hue, tone) => el('div', { class: 'mkx-bar' }, el('span', { class: 'mkx-bar__l' }, label),
      el('div', { class: 'mkx-bar__t' }, el('i', { class: tone || 'gk', style: `width:${n / maxBar * 100}%;--h:${hue == null ? 220 : hue}` })), el('span', { class: 'mkx-bar__n' }, String(n)));
    return el('div', { class: 'stack' },
      el('div', { class: 'faint' }, `${cur.title} · ${cur.className} · ${cur.subjectName} · out of ${num(cur.max)}`),
      el('div', { class: 'mkx-tiles' }, tile(`${s.n + s.abs + s.exc}/${s.total}`, 'entered'), tile(s.avg == null ? '—' : s.avg.toFixed(1) + '%', 'average'), tile(s.hi == null ? '—' : s.hi.toFixed(0) + '%', 'highest'),
        tile(s.lo == null ? '—' : s.lo.toFixed(0) + '%', 'lowest'), tile(s.pass == null ? '—' : s.pass.toFixed(0) + '%', 'passed (50%+)'), tile(String(s.abs + s.exc), 'absent or excused')),
      el('div', { class: 'mkx-bars' }, ...s.buckets.map(b => bar(`${b.grade}  ${Math.round(b.min)}–${Math.round(Math.min(100, b.max))}%`, b.n, b.hue)), bar('Absent / excused', s.abs + s.exc, null, 'is-grey'), bar('No mark yet', s.miss, null, 'is-grey')),
      s.miss ? ui.alert('warn', `${s.miss} learner${s.miss > 1 ? 's have' : ' has'} no mark`, 'You can save now and complete the rest later by choosing this assessment again.') : null);
  }

  function onSave(){
    if (!canEdit()) return;
    if (cur.corr) return saveCorrection();
    if (!cur.rows.some(r => r.status !== 'present' || r.score !== '') && cur.isNew) { ui.toast('Type at least one mark first.', 'warn'); return; }
    if (!anyChange()) { ui.toast('Nothing has changed since the last save.', 'info'); return; }
    ui.modal({ title: 'Check before saving', body: summaryBody(), wide: true, actions: [{ label: 'Back to the marks', kind: 'ghost' }, { label: 'Save marks', kind: 'primary', kit: 'send', onclick: async e => {
      const rows = cur.rows.filter(r => cur.isNew ? (r.status !== 'present' || r.score !== '') : changed(r))
        .map(r => ({ student_id: r.sid, status: r.status, score: r.status === 'present' && r.score !== '' ? r.score.replace(',', '.') : null }));
      const p = { term_id: F.term, class_id: Number(F.cls), subject_id: Number(F.subject), type_id: Number(cur.typeId), title: cur.title, max_score: cur.max, held_on: cur.date || null };
      const r = await ui.act(e.currentTarget, () => rpc('_marks_submit', { p_assessment: cur.aid, p: p, p_rows: rows }));
      if (!r) return false;
      ui.toast(`${cur.title}: ${r.entered} of ${r.total} marks saved.`, 'ok');
      reset();
    } }] });
  }

  // A locked assessment: each changed mark becomes a request (or, for the super administrator, a recorded correction).
  function saveCorrection(){
    const list = cur.rows.filter(changed);
    if (!list.length) { ui.toast('Change at least one mark first.', 'warn'); return; }
    const why = ui.field({ label: cur.role === 'super_admin' ? 'Why is this correction needed? (kept in the audit log)' : 'Why is this correction needed?', type: 'textarea', placeholder: 'For example: the total was added up wrongly on the paper.' });
    const show = r => r.status === 'present' ? (r.score === '' ? 'no mark' : r.score) : (r.status === 'absent' ? 'absent' : 'excused');
    const body = el('div', { class: 'stack' }, el('div', { class: 'faint' }, `${cur.title} · ${cur.className} · ${cur.subjectName}`),
      el('div', { class: 'mkx-changes' }, list.map(r => el('div', {}, el('b', {}, r.name), el('span', {}, show(r.o), ' → ', el('b', {}, show(r)))))), why.wrap);
    ui.modal({ title: cur.role === 'super_admin' ? 'Correct these marks' : 'Send for approval', body, actions: [{ label: 'Back', kind: 'ghost' }, { label: cur.role === 'super_admin' ? 'Correct now' : 'Send ' + list.length + ' request' + (list.length > 1 ? 's' : ''), kind: 'primary', kit: 'send', onclick: async e => {
      const reason = why.value().trim(); if (reason.length < 5) { ui.toast('Write the reason (at least 5 characters).', 'warn'); return false; }
      const fn = cur.role === 'super_admin' ? '_marks_correct' : '_marks_ask_change'; let ok = 0; const bad = [];
      const res = await ui.act(e.currentTarget, async () => {
        for (const r of list) {
          const out = await rpc(fn, { p_assessment: cur.aid, p_student: r.sid, p_status: r.status, p_score: r.status === 'present' && r.score !== '' ? val(r.score) : null, p_reason: reason });
          if (out && out.ok === false) bad.push(r.name + ': ' + out.error); else ok++;
        }
        return true;
      });
      if (!res) return false;
      if (ok) ui.toast(cur.role === 'super_admin' ? `${ok} mark${ok > 1 ? 's' : ''} corrected.` : `${ok} request${ok > 1 ? 's' : ''} sent to the super administrator.`, 'ok');
      if (bad.length) ui.modal({ title: 'Some changes were not accepted', body: el('div', { class: 'stack' }, bad.map(t => ui.alert('warn', '', t))), actions: [{ label: 'OK', kind: 'primary' }] });
      reset();
    } }] });
  }

  /* ─────────── start ─────────── */
  ELF.pages['marks-entry'] = { async render(root){
    host = root; wire(); setDirty(false); closePop(); host.replaceChildren(ui.skeleton(5));
    try {
      opt = await rpc('_assess_options', { p_year: null });
      const id = queryId();
      if (id) {                                    // opened from the Marks database
        const d = await rpc('_marks_sheet', { p_assessment: id }), A = d.assessment;
        F.term = A.term_id; F.cls = String(A.class_id); F.subject = String(A.subject_id);
        prep = await rpc('_marks_prepare', { p_year: A.year_id, p_term: A.term_id, p_class: A.class_id, p_subject: A.subject_id });
        const m = prep.assessments.find(a => a.id === id) || {};
        F.title = A.title; F.typeId = String(m.type_id || ''); F.max = num(A.max_score); F.touched = true; F.date = A.held_on || today();
        startSheet(d, { id, title: A.title, max: A.max_score, date: F.date }); return;
      }
      if (opt.role === 'admin') { host.replaceChildren(ELF.shell.pageHead({ title: 'Marks entry', sub: 'Administrators review marks; the subject teacher enters them.' }),
        ui.empty({ icon: 'table', title: 'Open the Marks database', text: 'Choose a class and subject there, then open an assessment to see its marks or request a correction.', action: el('a', { class: 'btn btn--primary', href: '#/marks-database' }, 'Marks database') })); return; }
      await drawPick();
    } catch (e) {
      host.replaceChildren(ui.alert('bad', 'Marks entry could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages['marks-entry'].render(root) }, 'Try again'));
    }
  } };
})();
