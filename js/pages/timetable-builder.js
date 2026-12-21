// Timetable builder (super administrator builds, administrator looks).
// It reads the teacher assignments you already keep, takes the number of lessons per week for each class and subject,
// and lets you place lessons one by one. Every option that breaks a rule is greyed out with the reason, and softer
// problems carry a warning. The rules (periods, limits, who is free when) are editable on the Rules tab.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const clone = o => JSON.parse(JSON.stringify(o));
  const DAYN = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], DAY3 = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const PAL = ['#e2efda', '#ddebf7', '#fff2cc', '#fce4d6', '#e2d9f3', '#d9e1f2', '#f4dbe6', '#d9eac9', '#d6eef0', '#ece6d3', '#e3e3f5', '#fbe5d6'];
  const TABS = [['build', 'Build', 'table-cells'], ['overview', 'By day', 'calendar-day'], ['teachers', 'Teachers', 'person-chalkboard'], ['quotas', 'Lessons per week', 'list-ol'], ['rules', 'Rules', 'sliders'], ['check', 'Check', 'clipboard-check']];
  const S = { year: null, tab: 'build', cls: null, teacher: null, day: null, dirty: new Set(), rd: null, qd: null };
  let host = null, body = null, data = null, cfg = null, X = null, G = {}, EXTRA = {}, HW = {};

  // ───────────────────────── small helpers ─────────────────────────
  const m = t => { const p = String(t || '0:0').split(':'); return Number(p[0]) * 60 + Number(p[1] || 0); };
  const pById = id => cfg.periods.find(p => p.id === id);
  const span = id => { const p = pById(id); if (!p) return [0, 0]; const a = p.time.split('-'); return [m(a[0]), m(a[1])]; };
  const sname = id => (X.sub.get(id) || {}).name || ('Subject ' + id);
  const cname = id => { const c = X.cls.get(id); return c ? c.name.replace(/PRIMARY\s*/i, 'P').replace(/NURSERY\s*/i, 'N') : ('Class ' + id); };
  const cfull = id => (X.cls.get(id) || {}).name || ('Class ' + id);
  const tfull = id => (X.tea.get(id) || {}).name || '—';
  const tshort = id => { const n = tfull(id); const w = n.split(/\s+/).filter(Boolean); if (w.length < 2) return n;
    const given = w.filter(x => /[a-z]/.test(x)); const g = given.length ? given[given.length - 1] : w[w.length - 1]; const s = w.find(x => x !== g) || '';
    return g.charAt(0).toUpperCase() + g.slice(1).toLowerCase() + (s ? ' ' + s.charAt(0) + '.' : ''); };
  const colorOf = id => X.color.get(id) || '#eeeeee';
  const hwSlots = d => { const s = (cfg.homework && cfg.homework.slots) || {}; return Number(s[d] != null ? s[d] : (s.default != null ? s.default : 1)); };
  const workP = d => cfg.periods.filter(p => p.kind === 'period' && !(cfg.day_skip[d] || []).includes(p.id));
  const isLower = c => (cfg.lower_class_ids || []).includes(c);
  const capsOf = c => cfg.consecutive[isLower(c) ? 'lower' : 'upper'] || { subject: 99, teacher: 99 };
  const blockOf = (d, pid) => { const w = workP(d).map(p => p.id); for (const b of cfg.blocks || []) { const bb = b.filter(x => w.includes(x)); if (bb.includes(pid)) return bb; } return [pid]; };
  const nextDay = d => { const ds = cfg.days.slice().sort((a, b) => a - b); return ds[(ds.indexOf(d) + 1) % ds.length]; };
  const canEdit = () => data.can_edit && !data.year.locked;
  const classSubjects = c => { const ids = new Set(); X.quota.forEach((n, k) => { if (n > 0 && k.startsWith(c + '|')) ids.add(Number(k.split('|')[1])); }); X.assign.forEach((v, k) => { if (k.startsWith(c + '|')) ids.add(Number(k.split('|')[1])); });
    return [...ids].filter(id => X.sub.has(id)).sort((a, b) => sname(a).localeCompare(sname(b))); };
  const classHasData = c => classSubjects(c).length > 0 || Object.keys(G[c] || {}).length > 0;

  // ───────────────────────── loading ─────────────────────────
  async function load(){
    try {
      put(host, D.skeleton());
      data = await rpc('_tt_builder_load', { p_year: S.year }); S.year = data.year.id;
      prepare(); draw();
    } catch (e) { put(host, D.failed(e, load)); }
  }
  function prepare(){
    cfg = clone(data.config); cfg.day_skip = cfg.day_skip || {}; cfg.blocks = cfg.blocks || []; cfg.subject_rules = cfg.subject_rules || {}; cfg.teacher_rules = cfg.teacher_rules || [];
    cfg.consecutive = cfg.consecutive || { lower: { subject: 2, teacher: 2 }, upper: { subject: 3, teacher: 4 } }; cfg.lower_class_ids = cfg.lower_class_ids || [];
    cfg.homework = cfg.homework || { enabled: false }; cfg.homework.slots = cfg.homework.slots || { default: 1 }; cfg.homework.subject_ids = cfg.homework.subject_ids || [];
    X = { cls: new Map(data.classes.map(c => [c.id, c])), sub: new Map(data.subjects.map(s => [s.id, s])), tea: new Map(data.teachers.map(t => [t.id, t])), assign: new Map(), quota: new Map(), color: new Map() };
    data.subjects.slice().sort((a, b) => a.id - b.id).forEach((s, i) => X.color.set(s.id, PAL[i % PAL.length]));
    data.assignments.forEach(a => { const k = a.class_id + '|' + a.subject_id; if (!X.assign.has(k)) X.assign.set(k, []); X.assign.get(k).push(a.teacher_id); });
    data.quotas.forEach(q => X.quota.set(q.class_id + '|' + q.subject_id, q.periods));
    G = {}; EXTRA = {}; HW = {};
    data.classes.forEach(c => { G[c.id] = {}; EXTRA[c.id] = []; HW[c.id] = {}; });
    data.cells.forEach(cell => {
      if (!G[cell.class_id]) return;
      const p = cfg.periods.find(x => x.kind === 'period' && x.time === cell.slot && !(cfg.day_skip[cell.day] || []).includes(x.id));
      if (p && cfg.days.includes(cell.day) && cell.subject_id) G[cell.class_id][cell.day + '|' + p.id] = { s: cell.subject_id, t: cell.teacher_id };
      else EXTRA[cell.class_id].push(cell);
    });
    data.homework.forEach(h => { if (HW[h.class_id]) HW[h.class_id][h.day + '|' + h.idx] = { s: h.subject_id, t: h.teacher_id }; });
    S.dirty = new Set(); S.rd = clone(cfg); S.qd = new Map(X.quota);
    if (!X.cls.has(S.cls)) { const first = data.classes.find(c => Object.keys(G[c.id]).length) || data.classes.find(c => classSubjects(c.id).some(sid => (X.quota.get(c.id + '|' + sid) || 0) > 0)) || data.classes.find(c => classHasData(c.id)) || data.classes[0]; S.cls = first ? first.id : null; }
    if (!S.day || !cfg.days.includes(S.day)) S.day = cfg.days[0];
    if (!X.tea.has(S.teacher)) S.teacher = null;
  }

  // ───────────────────────── the rules engine ─────────────────────────
  function placed(c, sid, excl){ let n = 0; for (const k in G[c]) if (k !== excl && G[c][k].s === sid) n++; return n; }
  function dayCount(c, d, sid, excl){ let n = 0; for (const k in G[c]) if (k !== excl && Number(k.split('|')[0]) === d && G[c][k].s === sid) n++; return n; }
  function busyElsewhere(c, d, pid, tid){
    const [a, b] = span(pid);
    for (const oc in G) { if (Number(oc) === c) continue;
      for (const k in G[oc]) { const x = G[oc][k]; if (x.t !== tid) continue; const q = k.split('|'); if (Number(q[0]) !== d) continue; const [s, e] = span(q[1]);
        if (s < b && e > a) return { c: Number(oc), time: (pById(q[1]) || {}).time || '' }; } }
    return null;
  }
  // hard = the option cannot be chosen; soft = allowed but flagged
  function evaluate(c, d, pid, sid, tid){
    const key = d + '|' + pid, out = { hard: null, short: null, soft: [] };
    const fail = (full, short) => { if (!out.hard) { out.hard = full; out.short = short; } };
    const qn = X.quota.get(c + '|' + sid) || 0;
    if (!tid) fail('No teacher is assigned to ' + sname(sid) + ' in ' + cfull(c) + '. Assign one under Teaching → Assignments.', 'no teacher');
    if (!qn) fail('No weekly lessons are set for ' + sname(sid) + ' in ' + cfull(c) + ' (see the Lessons per week tab).', 'none set');
    else if (placed(c, sid, key) >= qn) fail('All ' + qn + ' weekly lessons of ' + sname(sid) + ' are already placed.', 'all placed');
    if (dayCount(c, d, sid, key) >= (cfg.daily_max || 99)) fail('At most ' + cfg.daily_max + ' lessons of ' + sname(sid) + ' on one day.', 'daily limit');
    const [st, en] = span(pid), aft = m(cfg.afternoon_from || '13:00'), pl = (cfg.subject_rules[sid] || {}).placement;
    if (pl === 'afternoon_only' && st < aft) fail(sname(sid) + ' is only taught in the afternoon (from ' + cfg.afternoon_from + ').', 'afternoon only');
    if (pl === 'morning_only' && st >= aft) fail(sname(sid) + ' is only taught in the morning.', 'morning only');
    if (pl === 'morning_pref' && st >= aft) out.soft.push(sname(sid) + ' is better placed in the morning.');
    (cfg.teacher_rules || []).forEach(r => {
      if (r.teacher_id !== tid || (r.subject_id && r.subject_id !== sid)) return;
      if (r.from && st < m(r.from)) fail(tfull(tid) + ' is only free from ' + r.from + (r.subject_id ? ' for ' + sname(sid) : '') + '.', 'free from ' + r.from);
      if (r.until && en > m(r.until)) fail(tfull(tid) + ' is only free until ' + r.until + (r.subject_id ? ' for ' + sname(sid) : '') + '.', 'free until ' + r.until);
    });
    if (tid) { const b = busyElsewhere(c, d, pid, tid); if (b) fail(tfull(tid) + ' already teaches ' + cfull(b.c) + ' at ' + b.time + '.', 'busy ' + cname(b.c)); }
    const blk = blockOf(d, pid), i = blk.indexOf(pid), cp = capsOf(c); let rs = 1, rt = 1;
    for (let j = i - 1; j >= 0; j--) { const x = G[c][d + '|' + blk[j]]; if (x && x.s === sid) rs++; else break; }
    for (let j = i + 1; j < blk.length; j++) { const x = G[c][d + '|' + blk[j]]; if (x && x.s === sid) rs++; else break; }
    if (tid) { for (let j = i - 1; j >= 0; j--) { const x = G[c][d + '|' + blk[j]]; if (x && x.t === tid) rt++; else break; }
      for (let j = i + 1; j < blk.length; j++) { const x = G[c][d + '|' + blk[j]]; if (x && x.t === tid) rt++; else break; } }
    if (rs > cp.subject) out.soft.push(rs + ' lessons of ' + sname(sid) + ' in a row (limit ' + cp.subject + ').');
    if (tid && rt > cp.teacher) out.soft.push(tfull(tid) + ' teaches ' + rt + ' lessons in a row (limit ' + cp.teacher + ').');
    return out;
  }
  function pairsFor(c){
    const out = [];
    classSubjects(c).forEach(sid => { const ts = X.assign.get(c + '|' + sid) || []; if (!ts.length) out.push({ sid, tid: null, multi: false }); else ts.forEach(t => out.push({ sid, tid: t, multi: ts.length > 1 })); });
    return out;
  }
  const hwTeacher = (c, sid) => (X.assign.get(c + '|' + sid) || [])[0] || null;
  function hwEval(c, d, idx, sid){
    const key = d + '|' + idx, t = hwTeacher(c, sid);
    if (!t) return { hard: 'No teacher is assigned to ' + sname(sid) + ' in ' + cfull(c) + '.', short: 'no teacher' };
    if (cfg.homework.next_day_lesson) { const nd = nextDay(d); if (!Object.keys(G[c]).some(k => Number(k.split('|')[0]) === nd && G[c][k].s === sid)) return { hard: 'There is no ' + sname(sid) + ' lesson on ' + DAYN[nd] + ', so homework cannot be set for it.', short: 'no lesson ' + DAY3[nd] }; }
    if (cfg.homework.once_per_week && Object.keys(HW[c]).some(k => k !== key && HW[c][k].s === sid)) return { hard: sname(sid) + ' homework is already set once this week.', short: 'already this week' };
    let n = 0; for (const oc in HW) for (const k in HW[oc]) { if (Number(oc) === c && k === key) continue; const q = k.split('|'); if (Number(q[0]) === d && HW[oc][k].t === t) n++; }
    if (n >= hwSlots(d)) return { hard: tfull(t) + ' already supervises ' + n + ' homework session' + (n > 1 ? 's' : '') + ' on ' + DAYN[d] + '.', short: 'teacher full' };
    return { hard: null, short: null };
  }

  // ───────────────────────── page frame ─────────────────────────
  function draw(){
    const ys = ui.field({ label: 'Year', type: 'select', value: String(data.year.id), options: data.years.map(y => ({ value: String(y.id), label: y.name + (y.active ? ' (current)' : '') })) });
    ys.input.onchange = async () => {
      if (S.dirty.size && !await ui.confirm({ title: 'Leave unsaved changes?', message: S.dirty.size + ' class(es) have changes that are not saved. Changing the year discards them.', confirmLabel: 'Discard and change', danger: true })) { ys.input.value = String(data.year.id); return; }
      S.dirty = new Set(); S.year = Number(ys.input.value); S.cls = null; load(); };
    const acts = [el('button', { class: 'btn btn--soft', onclick: printMenu }, icon('print'), 'Print / PDF'), el('button', { class: 'btn btn--ghost', onclick: csvMenu }, icon('file-csv'), 'CSV')];
    if (canEdit() && S.dirty.size) acts.unshift(el('button', { class: 'btn btn--primary', onclick: e => saveAll(e.currentTarget) }, icon('floppy-disk'), 'Save all (' + S.dirty.size + ')'));
    const tabs = el('div', { class: 'stu-chips tb-tabs', role: 'tablist' }, TABS.map(t => el('button', { type: 'button', class: 'chip' + (S.tab === t[0] ? ' is-on' : ''), onclick: () => { S.tab = t[0]; draw(); } }, icon(t[2]), t[1])));
    const note = !data.can_edit ? el('div', { class: 'tb-note' }, icon('eye'), 'You can look at the timetable and the check report. Only the super administrator can change it.')
      : data.year.locked ? el('div', { class: 'tb-note is-warn' }, icon('lock'), 'This year is closed. The timetable is read-only.')
      : !data.rules_saved ? el('div', { class: 'tb-note' }, icon('circle-info'), 'The school\'s usual rules are in use. Open the Rules tab to review and save them.') : null;
    body = el('div', { class: 'tb-body' });
    put(host, ELF.shell.pageHead({ title: 'Timetable builder', sub: data.year.name + ' · lessons come from Teaching → Assignments', actions: acts }), el('div', { class: 'tb-top' }, ys.wrap), tabs, note, body);
    window.onbeforeunload = () => S.dirty.size ? 'You have timetable changes that are not saved.' : undefined;
    ({ build: tabBuild, overview: tabOverview, teachers: tabTeachers, quotas: tabQuotas, rules: tabRules, check: tabCheck })[S.tab]();
  }
  function keepScroll(fn){
    const w = document.querySelector('.tb-body .md-wrap'); const st = w ? [w.scrollLeft, w.scrollTop] : null, pg = window.scrollY;
    fn(); const w2 = document.querySelector('.tb-body .md-wrap'); if (st && w2) { w2.scrollLeft = st[0]; w2.scrollTop = st[1]; } window.scrollTo(0, pg);
  }
  const breakRow = (label, n) => el('tr', { class: 'tb-break' }, el('td', { class: 'md-sticky' }, label), el('td', { colspan: n }));
  const classChips = () => el('div', { class: 'stu-chips tb-pick' }, data.classes.map(c => el('button', { type: 'button', class: 'chip' + (c.id === S.cls ? ' is-on' : '') + (classHasData(c.id) ? '' : ' is-dim') + (S.dirty.has(c.id) ? ' is-dirty' : ''), onclick: () => { S.cls = c.id; draw(); } },
    c.name, S.dirty.has(c.id) ? el('i', { class: 'tb-dot', title: 'Not saved' }) : null)));

  // ───────────────────────── Build ─────────────────────────
  function tabBuild(){
    if (!data.classes.length) { put(body, ui.empty({ icon: 'chalkboard', title: 'No classes in this year', text: 'Add the classes of this year first.' })); return; }
    const c = S.cls, edit = canEdit();
    const bar = el('div', { class: 'tb-bar' },
      el('div', {}, el('b', {}, cfull(c)), el('span', { class: 'tb-sub' }, S.dirty.has(c) ? ' · not saved' : ' · saved')),
      edit ? el('div', { class: 'tb-bar__btns' },
        el('button', { class: 'btn btn--ghost btn--sm', onclick: () => clearClass(c) }, icon('eraser'), 'Clear class'),
        el('button', { class: 'btn btn--primary btn--sm', disabled: S.dirty.has(c) ? null : true, onclick: e => saveClass(c, e.currentTarget) }, icon('floppy-disk'), 'Save this class')) : null);
    put(body, classChips(), bar, panel(c), gridTable(c, edit), homeworkNote(c));
  }
  function cellNode(c, d, p, edit){
    const key = d + '|' + p.id, cur = G[c][key];
    if (!edit) return cur ? el('div', { class: 'tb-ro', style: 'background:' + colorOf(cur.s) }, el('b', {}, sname(cur.s)), el('small', {}, cur.t ? tshort(cur.t) : '')) : el('div', { class: 'tb-ro is-empty' }, '—');
    const sel = el('select', { 'aria-label': DAYN[d] + ' ' + p.label }, el('option', { value: '' }, '—'));
    const curEv = cur ? evaluate(c, d, p.id, cur.s, cur.t) : null, prs = pairsFor(c);
    prs.forEach(o => {
      const isCur = cur && cur.s === o.sid && (cur.t || null) === (o.tid || null), ev = evaluate(c, d, p.id, o.sid, o.tid);
      const label = sname(o.sid) + (o.multi ? ' (' + tshort(o.tid) + ')' : '') + (ev.hard && !isCur ? ' — ' + ev.short : (ev.soft.length ? ' ⚠' : ''));
      const op = el('option', { value: o.sid + '|' + (o.tid || 0), title: ev.hard || ev.soft.join(' ') || '' }, label);
      if (ev.hard && !isCur) op.disabled = true; sel.appendChild(op);
    });
    if (cur && !prs.some(o => o.sid === cur.s && (o.tid || null) === (cur.t || null))) sel.appendChild(el('option', { value: cur.s + '|' + (cur.t || 0) }, sname(cur.s) + ' (not in quota)'));
    sel.value = cur ? cur.s + '|' + (cur.t || 0) : '';
    sel.onchange = () => { if (!sel.value) delete G[c][key]; else { const q = sel.value.split('|').map(Number); G[c][key] = { s: q[0], t: q[1] || null }; } S.dirty.add(c); keepScroll(draw); };
    const bad = curEv && curEv.hard, warn = curEv && curEv.soft.length;
    return el('div', { class: 'tb-sel' + (bad ? ' is-bad' : warn ? ' is-warn' : ''), style: cur ? 'background:' + colorOf(cur.s) : null, title: bad ? curEv.hard : warn ? curEv.soft.join(' ') : '' }, sel, el('small', {}, cur && cur.t ? tshort(cur.t) : ''));
  }
  function gridTable(c, edit){
    const days = cfg.days.slice().sort((a, b) => a - b);
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Period'), days.map(d => el('th', {}, DAYN[d])));
    const rows = cfg.periods.map(p => {
      if (p.kind !== 'period') return breakRow(p.label + ' · ' + p.time.replace('-', '–'), days.length);
      return el('tr', {}, el('td', { class: 'md-sticky tb-pt' }, el('b', {}, p.label), el('small', {}, p.time.replace('-', '–'))),
        days.map(d => (cfg.day_skip[d] || []).includes(p.id) ? el('td', { class: 'tb-off' }, 'no lesson') : el('td', { class: 'tb-cell' }, cellNode(c, d, p, edit))));
    });
    if (cfg.homework.enabled) {
      rows.push(breakRow('Homework · ' + (cfg.homework.time || '').replace('-', '–'), days.length));
      const maxN = Math.max(...days.map(hwSlots));
      for (let i = 1; i <= maxN; i++) rows.push(el('tr', {}, el('td', { class: 'md-sticky tb-pt' }, el('b', {}, 'Homework' + (maxN > 1 ? ' ' + i : ''))),
        days.map(d => i > hwSlots(d) ? el('td', { class: 'tb-off' }, '') : el('td', { class: 'tb-cell' }, hwCell(c, d, i, edit)))));
    }
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table tb-table' }, el('thead', {}, head), el('tbody', {}, rows)));
  }
  function hwCell(c, d, idx, edit){
    const key = d + '|' + idx, cur = HW[c][key];
    if (!edit) return cur ? el('div', { class: 'tb-ro', style: 'background:' + colorOf(cur.s) }, el('b', {}, sname(cur.s)), el('small', {}, cur.t ? tshort(cur.t) : '')) : el('div', { class: 'tb-ro is-empty' }, '—');
    const sel = el('select', { 'aria-label': 'Homework ' + DAYN[d] }, el('option', { value: '' }, '—'));
    cfg.homework.subject_ids.filter(sid => X.sub.has(sid) && (X.quota.get(c + '|' + sid) || 0) > 0).sort((a, b) => sname(a).localeCompare(sname(b))).forEach(sid => {
      const ev = hwEval(c, d, idx, sid), isCur = cur && cur.s === sid;
      const op = el('option', { value: String(sid), title: ev.hard || '' }, sname(sid) + (ev.hard && !isCur ? ' — ' + ev.short : '')); if (ev.hard && !isCur) op.disabled = true; sel.appendChild(op);
    });
    sel.value = cur ? String(cur.s) : '';
    sel.onchange = () => { if (!sel.value) delete HW[c][key]; else HW[c][key] = { s: Number(sel.value), t: hwTeacher(c, Number(sel.value)) }; S.dirty.add(c); keepScroll(draw); };
    return el('div', { class: 'tb-sel', style: cur ? 'background:' + colorOf(cur.s) : null }, sel, el('small', {}, cur && cur.t ? tshort(cur.t) : ''));
  }
  const homeworkNote = c => cfg.homework.enabled ? el('p', { class: 'tb-hint' }, icon('book-open'), 'Homework: each subject once a week, only when the class has that subject the next school day, and no teacher supervises more sessions than the day allows.') : null;
  function panel(c){
    const subs = classSubjects(c); let need = 0, got = 0;
    const rows = subs.map(sid => { const n = X.quota.get(c + '|' + sid) || 0, p = placed(c, sid), ts = X.assign.get(c + '|' + sid) || []; need += n; got += Math.min(p, n);
      return el('li', { class: 'tb-cnt ' + (!n ? 'is-none' : p === n ? 'is-ok' : p > n ? 'is-over' : 'is-short') }, el('i', { class: 'tb-sw', style: 'background:' + colorOf(sid) }),
        el('div', {}, el('b', {}, sname(sid)), el('small', {}, ts.length ? ts.map(tfull).join(', ') : 'no teacher assigned')), el('span', { class: 'tb-n' }, p + '/' + n)); });
    return el('section', { class: 'tb-panel card' },
      el('div', { class: 'tb-ph' }, el('div', { class: 'tb-total' }, el('b', {}, got + ' of ' + need), el('span', {}, 'weekly lessons placed')), el('div', { class: 'tb-bar2' }, el('i', { style: 'width:' + (need ? Math.round(got / need * 100) : 0) + '%' }))),
      subs.length ? el('ul', { class: 'tb-list' }, rows) : el('p', { class: 'tb-hint' }, 'This class has no subjects yet. Assign teachers under Teaching → Assignments and set the weekly lessons on the Lessons per week tab.'),
      el('details', { class: 'tb-rules' }, el('summary', {}, 'Rules in force'), el('ul', {}, rulesText().map(t => el('li', {}, t)))));
  }
  function rulesText(){
    const t = ['A teacher is never in two classes at the same time.', 'No more than the weekly lessons set for each subject.', 'At most ' + cfg.daily_max + ' lessons of one subject per day.'];
    Object.keys(cfg.subject_rules).forEach(id => { const r = cfg.subject_rules[id].placement; if (r && r !== 'any' && X.sub.has(Number(id))) t.push(sname(Number(id)) + ': ' + ({ afternoon_only: 'afternoon only', morning_only: 'morning only', morning_pref: 'morning preferred (warning only)' })[r] + '.'); });
    cfg.teacher_rules.forEach(r => t.push(tfull(r.teacher_id) + (r.subject_id ? ' for ' + sname(r.subject_id) : '') + ': ' + (r.from ? 'from ' + r.from : '') + (r.until ? ' until ' + r.until : '') + '.'));
    t.push('Warning when a subject runs more than ' + capsOf(S.cls).subject + ' in a row, or a teacher more than ' + capsOf(S.cls).teacher + ' in a row (this class).');
    return t;
  }
  async function saveClass(c, btn){
    const cells = [];
    for (const k in G[c]) { const q = k.split('|'), p = pById(q[1]); if (!p) continue; cells.push({ day: Number(q[0]), slot: p.time, subject_id: G[c][k].s, teacher_id: G[c][k].t }); }
    EXTRA[c].forEach(x => cells.push({ day: x.day, slot: x.slot, subject_id: x.subject_id, teacher_id: x.teacher_id }));
    const hw = Object.keys(HW[c]).map(k => { const q = k.split('|'); return { day: Number(q[0]), idx: Number(q[1]), subject_id: HW[c][k].s, teacher_id: HW[c][k].t }; });
    const r = await ui.act(btn, () => rpc('_tt_bulk_save', { p_year: S.year, p_class: c, p_cells: cells, p_homework: hw }), cfull(c) + ' saved.');
    if (r) { S.dirty.delete(c); keepScroll(draw); } return !!r;
  }
  async function saveAll(btn){ const list = [...S.dirty]; for (const c of list) { if (!await saveClass(c, null)) break; } draw(); }
  async function clearClass(c){
    if (!await ui.confirm({ title: 'Clear ' + cfull(c) + '?', message: 'This removes every lesson and homework entry of this class from the screen. Nothing changes until you save.', confirmLabel: 'Clear', danger: true })) return;
    G[c] = {}; HW[c] = {}; S.dirty.add(c); draw();
  }

  // ───────────────────────── By day ─────────────────────────
  function tabOverview(){
    const days = cfg.days.slice().sort((a, b) => a - b), cs = data.classes.filter(c => classHasData(c.id));
    const chips = el('div', { class: 'stu-chips tb-pick' }, days.map(d => el('button', { type: 'button', class: 'chip' + (d === S.day ? ' is-on' : ''), onclick: () => { S.day = d; draw(); } }, DAYN[d])));
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Period'), cs.map(c => el('th', {}, cname(c.id))));
    const rows = cfg.periods.map(p => p.kind !== 'period' ? breakRow(p.label + ' · ' + p.time.replace('-', '–'), cs.length)
      : el('tr', {}, el('td', { class: 'md-sticky tb-pt' }, el('b', {}, p.label), el('small', {}, p.time.replace('-', '–'))), cs.map(c => { const x = G[c.id][S.day + '|' + p.id];
          return (cfg.day_skip[S.day] || []).includes(p.id) ? el('td', { class: 'tb-off' }, '') : el('td', { class: 'tb-cell' }, x ? el('div', { class: 'tb-ro', style: 'background:' + colorOf(x.s) }, el('b', {}, sname(x.s)), el('small', {}, x.t ? tshort(x.t) : '')) : el('div', { class: 'tb-ro is-empty' }, '—')); })));
    put(body, chips, cs.length ? el('div', { class: 'md-wrap' }, el('table', { class: 'md-table tb-table' }, el('thead', {}, head), el('tbody', {}, rows))) : ui.empty({ icon: 'calendar-day', title: 'Nothing to show yet', text: 'Set the weekly lessons and place lessons on the Build tab.' }));
  }

  // ───────────────────────── Teachers ─────────────────────────
  function teacherStats(){
    const slots = cfg.days.reduce((n, d) => n + workP(d).length, 0), out = new Map();
    data.teachers.forEach(t => out.set(t.id, { id: t.id, need: 0, got: 0, classes: new Set() }));
    X.assign.forEach((ts, k) => { const q = k.split('|').map(Number), n = X.quota.get(k) || 0; ts.forEach(t => { const o = out.get(t); if (o) { o.need += n; o.classes.add(q[0]); } }); });
    for (const c in G) for (const k in G[c]) { const o = out.get(G[c][k].t); if (o) o.got++; }
    return { slots, list: [...out.values()].filter(o => o.need || o.got).sort((a, b) => tfull(a.id).localeCompare(tfull(b.id))) };
  }
  function tabTeachers(){
    const st = teacherStats();
    if (!st.list.length) { put(body, ui.empty({ icon: 'person-chalkboard', title: 'No teachers with lessons yet', text: 'Assign teachers under Teaching → Assignments and set the weekly lessons.' })); return; }
    if (!S.teacher || !st.list.some(o => o.id === S.teacher)) S.teacher = st.list[0].id;
    const tbl = el('div', { class: 'md-wrap tb-short' }, el('table', { class: 'md-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Teacher'), el('th', {}, 'Classes'), el('th', {}, 'Lessons to place'), el('th', {}, 'Placed'), el('th', {}, 'Free periods'))),
      el('tbody', {}, st.list.map(o => el('tr', { class: o.id === S.teacher ? 'is-sel' : '', onclick: () => { S.teacher = o.id; draw(); }, style: 'cursor:pointer' },
        el('td', { class: 'md-sticky md-name' }, tfull(o.id)), el('td', { class: 'md-col' }, [...o.classes].map(cname).join(', ')), el('td', { class: 'md-col' }, o.need),
        el('td', { class: 'md-col ' + (o.got < o.need ? 'is-low' : '') }, o.got), el('td', { class: 'md-col' }, Math.max(0, st.slots - o.got)))))));
    put(body, el('p', { class: 'tb-hint' }, icon('circle-info'), 'Where two teachers share a subject, the full weekly lessons count for each of them. Click a teacher to see the week.'), tbl, el('h3', { class: 'tb-h' }, tfull(S.teacher)), teacherGrid(S.teacher));
  }
  function teacherGrid(tid){
    const days = cfg.days.slice().sort((a, b) => a - b);
    const rows = cfg.periods.map(p => p.kind !== 'period' ? breakRow(p.label + ' · ' + p.time.replace('-', '–'), days.length)
      : el('tr', {}, el('td', { class: 'md-sticky tb-pt' }, el('b', {}, p.label), el('small', {}, p.time.replace('-', '–'))), days.map(d => {
          if ((cfg.day_skip[d] || []).includes(p.id)) return el('td', { class: 'tb-off' }, '');
          for (const c in G) { const x = G[c][d + '|' + p.id]; if (x && x.t === tid) return el('td', { class: 'tb-cell' }, el('div', { class: 'tb-ro', style: 'background:' + colorOf(x.s) }, el('b', {}, cname(Number(c)) + ' · ' + sname(x.s)))); }
          return el('td', { class: 'tb-cell' }, el('div', { class: 'tb-ro is-empty' }, 'free')); })));
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table tb-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Period'), days.map(d => el('th', {}, DAYN[d])))), el('tbody', {}, rows)));
  }

  // ───────────────────────── Lessons per week ─────────────────────────
  function tabQuotas(){
    const edit = canEdit(), slots = cfg.days.reduce((n, d) => n + workP(d).length, 0);
    const subs = data.subjects.filter(s => data.classes.some(c => X.quota.has(c.id + '|' + s.id) || X.assign.has(c.id + '|' + s.id) || s.level === c.level));
    const val = (c, s) => S.qd.get(c + '|' + s) || 0;
    const dirtyN = () => { let n = 0; const keys = new Set([...S.qd.keys(), ...X.quota.keys()]); keys.forEach(k => { if ((S.qd.get(k) || 0) !== (X.quota.get(k) || 0)) n++; }); return n; };
    const saveBtn = el('button', { class: 'btn btn--primary', disabled: true, onclick: async e => {
      const rows = []; new Set([...S.qd.keys(), ...X.quota.keys()]).forEach(k => { const a = S.qd.get(k) || 0; if (a !== (X.quota.get(k) || 0)) { const q = k.split('|').map(Number); rows.push({ class_id: q[0], subject_id: q[1], periods: a }); } });
      const r = await ui.act(e.currentTarget, () => rpc('_tt_quota_save', { p_year: S.year, p_rows: rows }), 'Weekly lessons saved.'); if (r) { rows.forEach(x => { const k = x.class_id + '|' + x.subject_id; if (x.periods) X.quota.set(k, x.periods); else X.quota.delete(k); }); refresh(); } } }, icon('floppy-disk'), 'Save');
    const totals = {};
    const refresh = () => { saveBtn.disabled = !edit || dirtyN() === 0; data.classes.forEach(c => { const t = subs.reduce((n, s) => n + val(c.id, s.id), 0), td = totals[c.id]; if (td) { td.textContent = t + ' / ' + slots; td.className = 'md-col ' + (t > slots ? 'is-low' : ''); } }); };
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Class'), subs.map(s => el('th', {}, el('span', { class: 'tb-sw', style: 'background:' + colorOf(s.id) }), s.name)), el('th', {}, 'Total / room'));
    const rows = data.classes.map(c => el('tr', {}, el('td', { class: 'md-sticky md-name' }, c.name), subs.map(s => {
      const k = c.id + '|' + s.id, applies = X.quota.has(k) || X.assign.has(k) || s.level === c.level; if (!applies) return el('td', { class: 'md-col tb-off' }, '');
      const ts = X.assign.get(k) || [], inp = el('input', { type: 'number', min: 0, max: 20, class: 'tb-q', value: val(c.id, s.id) || '', placeholder: '0', disabled: edit ? null : true, 'aria-label': c.name + ' ' + s.name });
      inp.oninput = () => { const n = Math.max(0, Math.min(20, Math.floor(Number(inp.value) || 0))); if (n) S.qd.set(k, n); else S.qd.delete(k); refresh(); };
      return el('td', { class: 'md-col tb-qc' }, inp, el('small', { class: ts.length ? '' : (val(c.id, s.id) ? 'is-low' : 'is-faint') }, ts.length ? ts.map(tshort).join(', ') : (val(c.id, s.id) ? 'no teacher' : '')));
    }), (totals[c.id] = el('td', { class: 'md-col' }, '')) && totals[c.id]));
    const acts = edit ? el('div', { class: 'tb-bar__btns' },
      el('button', { class: 'btn btn--soft', onclick: seed }, icon('wand-magic-sparkles'), 'Load the school\'s usual lessons'),
      el('button', { class: 'btn btn--ghost', onclick: copyQuota }, icon('copy'), 'Copy from another year'), saveBtn) : null;
    put(body, el('p', { class: 'tb-hint' }, icon('circle-info'), 'How many lessons of each subject a class has every week. Teachers come from Teaching → Assignments. The last column compares the total with the ' + slots + ' lesson periods available in a week.'), acts, el('div', { class: 'md-wrap' }, el('table', { class: 'md-table tb-qt' }, el('thead', {}, head), el('tbody', {}, rows))));
    refresh();
  }
  async function guardClean(){ if (S.dirty.size) { ui.toast('Save or clear your class changes first.', 'warn'); return false; } return true; }
  async function seed(){
    if (!await guardClean()) return;
    const r = await ui.act(null, () => rpc('_tt_quota_seed', { p_year: S.year }), null);
    if (r) { ui.toast(r.added ? r.added + ' weekly lesson lines added.' + (r.skipped ? ' ' + r.skipped + ' did not match a class or subject here.' : '') : 'Nothing new to add. Existing lines are never overwritten.', 'ok'); load(); }
  }
  function copyQuota(){
    const others = data.years.filter(y => y.id !== S.year); if (!others.length) { ui.toast('There is no other year to copy from.', 'warn'); return; }
    const f = ui.field({ label: 'Copy from', type: 'select', value: String(others[0].id), options: others.map(y => ({ value: String(y.id), label: y.name })) });
    ui.modal({ title: 'Copy weekly lessons', body: el('div', { class: 'stack' }, f.wrap, el('p', { class: 'tb-hint' }, 'Only lines that do not exist yet are added. Nothing is overwritten.')),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Copy', kind: 'primary', close: false, onclick: async (e, api) => {
        if (!await guardClean()) return; const r = await ui.act(e.currentTarget, () => rpc('_tt_quota_copy', { p_from: Number(f.input.value), p_to: S.year }), null);
        if (r) { api.close(); ui.toast(r.copied + ' lines copied.', 'ok'); load(); } } }] });
  }

  // ───────────────────────── Rules ─────────────────────────
  function tabRules(){
    const edit = canEdit(), R = S.rd, dis = edit ? null : true;
    const num = (v, f, min, max) => { const i = el('input', { type: 'number', class: 'input tb-num', min, max, value: v, disabled: dis }); i.oninput = () => f(Number(i.value)); return i; };
    const txt = (v, f, ph, w) => { const i = el('input', { type: 'text', class: 'input', value: v == null ? '' : v, placeholder: ph || '', disabled: dis, style: w ? 'width:' + w : null }); i.oninput = () => f(i.value.trim()); return i; };
    const sect = (title, hint, ...k) => el('section', { class: 'tb-sec card' }, el('h3', {}, title), hint ? el('p', { class: 'tb-hint' }, hint) : null, ...k);
    const chk = (label, on, f) => { const i = el('input', { type: 'checkbox', checked: on ? true : null, disabled: dis }); i.onchange = () => f(i.checked); return el('label', { class: 'tb-chk' }, i, label); };
    const sel = (opts, v, f) => { const s = el('select', { class: 'select', disabled: dis }, opts.map(o => el('option', { value: o[0] }, o[1]))); s.value = v == null ? '' : String(v); s.onchange = () => f(s.value); return s; };

    // periods
    const pr = el('div', { class: 'tb-prow' });
    const drawPeriods = () => put(pr, R.periods.map((p, i) => el('div', { class: 'tb-pline' }, txt(p.id, v => p.id = v, 'p1', '70px'), txt(p.label, v => p.label = v, 'Name', '140px'), txt(p.time, v => p.time = v, '08:20-09:00', '130px'),
      sel([['period', 'Lesson'], ['break', 'Break']], p.kind, v => p.kind = v),
      edit ? el('button', { type: 'button', class: 'btn btn--ghost btn--sm btn--icon', title: 'Remove', onclick: () => { R.periods.splice(i, 1); drawPeriods(); } }, icon('xmark')) : null)),
      edit ? el('button', { type: 'button', class: 'btn btn--soft btn--sm', onclick: () => { R.periods.push({ id: 'p' + (R.periods.length + 1), label: 'Period ' + (R.periods.length + 1), time: '', kind: 'period' }); drawPeriods(); } }, icon('plus'), 'Add a period') : null);
    drawPeriods();
    const days = el('div', { class: 'stu-chips' }, [1, 2, 3, 4, 5, 6].map(d => chk(DAYN[d], R.days.includes(d), on => { R.days = on ? [...new Set([...R.days, d])].sort() : R.days.filter(x => x !== d); })));
    const skip = el('div', { class: 'tb-skip' }, [1, 2, 3, 4, 5, 6].map(d => el('div', {}, el('b', {}, DAY3[d]), el('input', { type: 'text', class: 'input', placeholder: 'e.g. p9', disabled: dis, value: (R.day_skip[d] || []).join(', '),
      oninput: e => { const v = e.target.value.split(/[,\s]+/).filter(Boolean); if (v.length) R.day_skip[d] = v; else delete R.day_skip[d]; } }))));
    const blocks = el('textarea', { class: 'input', rows: 3, disabled: dis, placeholder: 'p1, p2, p3' }, (R.blocks || []).map(b => b.join(', ')).join('\n'));
    blocks.oninput = () => { R.blocks = blocks.value.split('\n').map(l => l.split(/[,\s]+/).filter(Boolean)).filter(b => b.length); };

    // subject placement
    const subIds = [...new Set(data.quotas.map(q => q.subject_id))].filter(id => X.sub.has(id)).sort((a, b) => sname(a).localeCompare(sname(b)));
    const srules = el('div', { class: 'tb-grid2' }, subIds.map(id => el('label', { class: 'tb-fl' }, el('span', {}, el('i', { class: 'tb-sw', style: 'background:' + colorOf(id) }), sname(id)),
      sel([['any', 'Any time'], ['morning_pref', 'Morning preferred (warning)'], ['morning_only', 'Morning only'], ['afternoon_only', 'Afternoon only']], (R.subject_rules[id] || {}).placement || 'any', v => { if (v === 'any') delete R.subject_rules[id]; else R.subject_rules[id] = { placement: v }; }))));
    // teacher rules
    const trBox = el('div', { class: 'tb-trules' });
    const drawTr = () => put(trBox, R.teacher_rules.map((r, i) => el('div', { class: 'tb-pline' },
      sel([['', 'Choose a teacher'], ...data.teachers.map(t => [t.id, t.name])], r.teacher_id, v => r.teacher_id = v ? Number(v) : null),
      sel([['', 'Every subject'], ...data.subjects.map(s => [s.id, s.name])], r.subject_id, v => r.subject_id = v ? Number(v) : null),
      el('label', { class: 'tb-fl' }, el('span', {}, 'From'), txt(r.from, v => r.from = v || null, '14:20', '80px')), el('label', { class: 'tb-fl' }, el('span', {}, 'Until'), txt(r.until, v => r.until = v || null, '', '80px')),
      edit ? el('button', { type: 'button', class: 'btn btn--ghost btn--sm btn--icon', title: 'Remove', onclick: () => { R.teacher_rules.splice(i, 1); drawTr(); } }, icon('xmark')) : null)),
      edit ? el('button', { type: 'button', class: 'btn btn--soft btn--sm', onclick: () => { R.teacher_rules.push({ teacher_id: null, subject_id: null, from: '', until: null }); drawTr(); } }, icon('plus'), 'Add a rule') : null);
    drawTr();
    const lowers = el('div', { class: 'stu-chips' }, data.classes.map(c => chk(c.name, R.lower_class_ids.includes(c.id), on => { R.lower_class_ids = on ? [...new Set([...R.lower_class_ids, c.id])] : R.lower_class_ids.filter(x => x !== c.id); })));
    // homework
    const H = R.homework;
    const hwSlotsRow = el('div', { class: 'tb-skip' }, [1, 2, 3, 4, 5, 6].filter(d => R.days.includes(d)).map(d => el('div', {}, el('b', {}, DAY3[d]), num(H.slots[d] != null ? H.slots[d] : (H.slots.default != null ? H.slots.default : 1), v => H.slots[d] = v, 0, 4))));
    const hwSubs = el('div', { class: 'stu-chips' }, subIds.map(id => chk(sname(id), H.subject_ids.includes(id), on => { H.subject_ids = on ? [...new Set([...H.subject_ids, id])] : H.subject_ids.filter(x => x !== id); })));

    const acts = edit ? el('div', { class: 'tb-bar__btns' }, el('button', { class: 'btn btn--ghost', onclick: resetRules }, icon('rotate-left'), 'Restore the school\'s usual rules'),
      el('button', { class: 'btn btn--primary', onclick: e => saveRules(e.currentTarget) }, icon('floppy-disk'), 'Save the rules')) : null;
    put(body, acts,
      sect('Days and periods', 'Write each time as 08:20-09:00. Short names (p1, p2, …) are used below. Breaks are shown but never hold lessons.', el('b', {}, 'School days'), days, el('b', { class: 'tb-gap' }, 'Periods'), pr,
        el('b', { class: 'tb-gap' }, 'Periods with no lesson on a day (for example a short Friday)'), skip, el('b', { class: 'tb-gap' }, 'Runs of consecutive lessons (one run per line)'), blocks),
      sect('Limits', 'Used to grey out options and to show warnings.', el('div', { class: 'tb-grid2' },
        el('label', { class: 'tb-fl' }, el('span', {}, 'Most lessons of one subject on a day'), num(R.daily_max, v => R.daily_max = v, 1, 12)),
        el('label', { class: 'tb-fl' }, el('span', {}, 'The afternoon starts at'), txt(R.afternoon_from, v => R.afternoon_from = v, '13:40', '90px'))),
        el('b', { class: 'tb-gap' }, 'Lower classes (they have smaller limits)'), lowers,
        el('div', { class: 'tb-grid2' }, el('label', { class: 'tb-fl' }, el('span', {}, 'Lower: same subject in a row (warning above)'), num(R.consecutive.lower.subject, v => R.consecutive.lower.subject = v, 1, 12)),
          el('label', { class: 'tb-fl' }, el('span', {}, 'Lower: same teacher in a row'), num(R.consecutive.lower.teacher, v => R.consecutive.lower.teacher = v, 1, 12)),
          el('label', { class: 'tb-fl' }, el('span', {}, 'Upper: same subject in a row'), num(R.consecutive.upper.subject, v => R.consecutive.upper.subject = v, 1, 12)),
          el('label', { class: 'tb-fl' }, el('span', {}, 'Upper: same teacher in a row'), num(R.consecutive.upper.teacher, v => R.consecutive.upper.teacher = v, 1, 12)))),
      sect('When a subject is taught', 'Only subjects that have weekly lessons are listed.', subIds.length ? srules : el('p', { class: 'tb-hint' }, 'Set the weekly lessons first.')),
      sect('Teacher availability', 'A teacher who can only teach at certain times, for one subject or for all.', trBox),
      sect('Homework row', 'A short period after the lessons.', chk('Show the homework row', H.enabled, on => H.enabled = on),
        el('label', { class: 'tb-fl' }, el('span', {}, 'Time'), txt(H.time, v => H.time = v, '16:20-16:40', '130px')), el('b', { class: 'tb-gap' }, 'Homework sessions per class on each day'), hwSlotsRow,
        el('b', { class: 'tb-gap' }, 'Subjects that can have homework'), hwSubs, chk('Each subject at most once a week', H.once_per_week, on => H.once_per_week = on),
        chk('Only when the class has that subject the next school day', H.next_day_lesson, on => H.next_day_lesson = on)));
  }
  function checkRules(R){
    const ids = new Set(R.periods.map(p => p.id));
    if (!R.days.length) return 'Choose at least one school day.';
    for (const p of R.periods) { if (!p.id) return 'Every period needs a short name.'; if (!/^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$/.test(p.time || '')) return 'Write the time of "' + (p.label || p.id) + '" as 08:20-09:00.'; }
    if (ids.size !== R.periods.length) return 'Two periods have the same short name.';
    for (const b of R.blocks || []) for (const x of b) if (!ids.has(x)) return 'A run of lessons mentions "' + x + '", which is not a period.';
    for (const d in R.day_skip) for (const x of R.day_skip[d]) if (!ids.has(x)) return DAY3[d] + ': "' + x + '" is not a period.';
    if (!/^[0-2][0-9]:[0-5][0-9]$/.test(R.afternoon_from || '')) return 'Write when the afternoon starts as 13:40.';
    for (const r of R.teacher_rules) { if (!r.teacher_id) return 'A teacher rule has no teacher.'; if ((r.from && !/^[0-2][0-9]:[0-5][0-9]$/.test(r.from)) || (r.until && !/^[0-2][0-9]:[0-5][0-9]$/.test(r.until))) return 'Write teacher times as 14:20.'; }
    return null;
  }
  async function saveRules(btn){
    const bad = checkRules(S.rd); if (bad) { ui.toast(bad, 'bad'); return; }
    S.rd.teacher_rules.forEach(r => { r.from = r.from || null; r.until = r.until || null; });
    const r = await ui.act(btn, () => rpc('_tt_rules_save', { p_year: S.year, p_config: S.rd }), 'Rules saved.');
    if (!r) return;
    if (!S.dirty.size) { load(); return; }
    cfg = clone(S.rd); data.rules_saved = true; ui.toast('Rules applied. Your unsaved class changes were kept.', 'ok'); draw();
  }
  async function resetRules(){
    if (!await guardClean()) return;
    if (!await ui.confirm({ title: 'Restore the usual rules?', message: 'Your saved rules for this year are removed and the school\'s usual rules apply again. Saved lessons are not touched.', confirmLabel: 'Restore', danger: true })) return;
    const r = await ui.act(null, () => rpc('_tt_rules_reset', { p_year: S.year }), 'The usual rules are back.'); if (r) load();
  }

  // ───────────────────────── Check ─────────────────────────
  function report(){
    const out = { problems: [], warnings: [], info: [], ok: 0 };
    data.classes.forEach(c => {
      if (!classHasData(c.id)) return;
      classSubjects(c.id).forEach(sid => { const n = X.quota.get(c.id + '|' + sid) || 0, p = placed(c.id, sid), ts = X.assign.get(c.id + '|' + sid) || [];
        if (n > 0 && !ts.length) out.problems.push({ c: c.id, t: cfull(c.id) + ' · ' + sname(sid) + ': ' + n + ' lessons a week but no teacher is assigned.' });
        else if (p < n) out.problems.push({ c: c.id, t: cfull(c.id) + ' · ' + sname(sid) + ': ' + p + ' of ' + n + ' lessons placed (' + (n - p) + ' missing).' });
        else if (p > n) out.problems.push({ c: c.id, t: cfull(c.id) + ' · ' + sname(sid) + ': ' + p + ' lessons placed but only ' + n + ' are set.' });
        else if (n > 0) out.ok++;
        if (!n && p) out.problems.push({ c: c.id, t: cfull(c.id) + ' · ' + sname(sid) + ': placed ' + p + ' times but no weekly lessons are set.' }); });
      for (const k in G[c.id]) { const q = k.split('|'), d = Number(q[0]), x = G[c.id][k], ev = evaluate(c.id, d, q[1], x.s, x.t), p = pById(q[1]); if (!p) continue;
        const where = cfull(c.id) + ' · ' + DAYN[d] + ' ' + p.label + ' · ' + sname(x.s);
        if (ev.hard && !/All \d+ weekly|already placed/.test(ev.hard)) out.problems.push({ c: c.id, t: where + ': ' + ev.hard }); ev.soft.forEach(s => out.warnings.push({ c: c.id, t: where + ': ' + s })); }
      if (cfg.homework.enabled) for (const k in HW[c.id]) { const q = k.split('|').map(Number), h = HW[c.id][k], ev = hwEval(c.id, q[0], q[1], h.s); if (ev.hard) out.problems.push({ c: c.id, t: cfull(c.id) + ' · homework ' + DAYN[q[0]] + ' · ' + sname(h.s) + ': ' + ev.hard }); }
      if (EXTRA[c.id].length) out.info.push({ c: c.id, t: cfull(c.id) + ': ' + EXTRA[c.id].length + ' existing lesson(s) use times that are not in the periods above. They are kept as they are.' });
    });
    S.dirty.forEach(c => out.info.push({ c, t: cfull(c) + ' has changes that are not saved.' }));
    return out;
  }
  function tabCheck(){
    const r = report(), sec = (title, list, cls) => list.length ? el('section', { class: 'tb-sec card ' + cls }, el('h3', {}, title + ' (' + list.length + ')'),
      el('ul', { class: 'tb-issues' }, list.map(x => el('li', {}, el('span', {}, x.t), el('button', { class: 'btn btn--ghost btn--sm', onclick: () => { S.cls = x.c; S.tab = 'build'; draw(); } }, 'Open'))))) : null;
    put(body, el('div', { class: 'tb-sum' },
      el('div', { class: 'tb-s ' + (r.problems.length ? 'is-bad' : 'is-ok') }, el('b', {}, r.problems.length), el('span', {}, 'to fix')),
      el('div', { class: 'tb-s ' + (r.warnings.length ? 'is-warn' : 'is-ok') }, el('b', {}, r.warnings.length), el('span', {}, 'warnings')),
      el('div', { class: 'tb-s is-ok' }, el('b', {}, r.ok), el('span', {}, 'subjects complete'))),
      sec('To fix', r.problems, 'is-bad'), sec('Warnings', r.warnings, 'is-warn'), sec('For your information', r.info, ''),
      !r.problems.length && !r.warnings.length && !r.info.length ? ui.empty({ icon: 'circle-check', title: 'Everything is in order', text: 'Every subject has all its weekly lessons and no rule is broken.' }) : null);
  }

  // ───────────────────────── Print and CSV ─────────────────────────
  const CSS = `.tp{page-break-after:always}.tp:last-child{page-break-after:auto}.tp table{table-layout:fixed}.tp th{text-align:center;font-size:10px}.tp td{height:38px;text-align:center;vertical-align:middle;border:1px solid #999;font-size:10px;padding:2px}
.tp .brk td{height:15px;background:#eee;font-weight:700;font-size:9px;color:#555}.tp .pt{font-weight:700;background:#f4f4f4;width:90px;font-size:9.5px}.tp small{display:block;color:#333;font-size:8.5px;font-weight:400}.tp .off{background:#f7f7f7;color:#aaa}.tp .leg{margin-top:8px;font-size:9px;color:#555}`;
  function printPage(title, line, cellFn, hwFn){
    const days = cfg.days.slice().sort((a, b) => a - b), P = ELF.printkit, e = P.esc;
    const rows = cfg.periods.map(p => p.kind !== 'period' ? `<tr class="brk"><td colspan="${days.length + 1}">${e(p.label)} · ${e(p.time.replace('-', '–'))}</td></tr>`
      : `<tr><td class="pt">${e(p.label)}<small>${e(p.time.replace('-', '–'))}</small></td>` + days.map(d => (cfg.day_skip[d] || []).includes(p.id) ? '<td class="off"></td>' : cellFn(d, p)).join('') + '</tr>').join('');
    let hw = ''; if (hwFn && cfg.homework.enabled) { const maxN = Math.max(...days.map(hwSlots)); hw = `<tr class="brk"><td colspan="${days.length + 1}">Homework · ${e((cfg.homework.time || '').replace('-', '–'))}</td></tr>`;
      for (let i = 1; i <= maxN; i++) hw += `<tr><td class="pt">Homework${maxN > 1 ? ' ' + i : ''}</td>` + days.map(d => i > hwSlots(d) ? '<td class="off"></td>' : hwFn(d, i)).join('') + '</tr>'; }
    return `<div class="tp">${P.header(title, line)}<table><thead><tr><th class="pt"></th>${days.map(d => `<th>${DAYN[d]}</th>`).join('')}</tr></thead><tbody>${rows}${hw}</tbody></table><div class="leg">Printed ${new Date().toLocaleDateString('en-GB')}${S.dirty.size ? ' · includes changes not yet saved' : ''}</div></div>`;
  }
  const cellHtml = (x, label) => x ? `<td style="background:${colorOf(x.s)}"><b>${ELF.printkit.esc(label || sname(x.s))}</b>${x.t ? `<small>${ELF.printkit.esc(label ? sname(x.s) : tshort(x.t))}</small>` : ''}</td>` : '<td></td>';
  const classPage = c => printPage(cfull(c) + ' — Timetable', data.year.name, (d, p) => cellHtml(G[c][d + '|' + p.id]), (d, i) => cellHtml(HW[c][d + '|' + i]));
  function teacherPage(t){
    return printPage(tfull(t) + ' — Timetable', data.year.name, (d, p) => { for (const c in G) { const x = G[c][d + '|' + p.id]; if (x && x.t === t) return `<td style="background:${colorOf(x.s)}"><b>${ELF.printkit.esc(cname(Number(c)))}</b><small>${ELF.printkit.esc(sname(x.s))}</small></td>`; } return '<td></td>'; });
  }
  function printMenu(){
    const choices = [['class', 'This class: ' + (X.cls.get(S.cls) ? cfull(S.cls) : '')], ['classes', 'All classes (one page each)'], ['teacher', 'One teacher'], ['teachers', 'All teachers (one page each)']];
    const f = ui.field({ label: 'What to print', type: 'select', value: 'class', options: choices.map(o => ({ value: o[0], label: o[1] })) });
    const tf = ui.field({ label: 'Teacher', type: 'select', value: String(S.teacher || (data.teachers[0] || {}).id || ''), options: data.teachers.map(t => ({ value: String(t.id), label: t.name })) }); tf.wrap.style.display = 'none';
    f.input.onchange = () => { tf.wrap.style.display = f.input.value === 'teacher' ? '' : 'none'; };
    ui.modal({ title: 'Print or save as PDF', body: el('div', { class: 'stack' }, f.wrap, tf.wrap, el('p', { class: 'tb-hint' }, 'The print window opens on landscape A4. Choose "Save as PDF" as the printer to get a file.')),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Print', kind: 'primary', onclick: () => {
        const w = f.input.value; let html = '';
        if (w === 'class') html = classPage(S.cls); else if (w === 'classes') html = data.classes.filter(c => classHasData(c.id)).map(c => classPage(c.id)).join('');
        else if (w === 'teacher') html = teacherPage(Number(tf.input.value)); else html = teacherStats().list.map(o => teacherPage(o.id)).join('');
        if (!html) { ui.toast('Nothing to print yet.', 'warn'); return; } ELF.printkit.print(html, CSS, true); } }] });
  }
  function csvMenu(){
    const lessons = () => { const rows = [['Year', 'Class', 'Day', 'Period', 'Time', 'Subject', 'Teacher']];
      data.classes.forEach(c => { Object.keys(G[c.id]).map(k => k.split('|')).sort((a, b) => Number(a[0]) - Number(b[0]) || span(a[1])[0] - span(b[1])[0]).forEach(q => { const x = G[c.id][q.join('|')], p = pById(q[1]); if (p) rows.push([data.year.name, cfull(c.id), DAYN[Number(q[0])], p.label, p.time, sname(x.s), x.t ? tfull(x.t) : '']); }); });
      return rows; };
    const grids = () => { const rows = [], days = cfg.days.slice().sort((a, b) => a - b);
      data.classes.filter(c => classHasData(c.id)).forEach(c => { rows.push([cfull(c.id) + ' — ' + data.year.name]); rows.push(['Period', 'Time', ...days.map(d => DAYN[d])]);
        cfg.periods.forEach(p => rows.push(p.kind !== 'period' ? [p.label, p.time, ...days.map(() => '')] : [p.label, p.time, ...days.map(d => { const x = G[c.id][d + '|' + p.id]; return x ? sname(x.s) + (x.t ? ' (' + tfull(x.t) + ')' : '') : ''; })]));
        rows.push([]); }); return rows; };
    ui.modal({ title: 'Download as CSV', body: el('div', { class: 'stack' }, el('p', { class: 'tb-hint' }, 'Opens in Excel or Google Sheets.'),
      el('button', { class: 'btn btn--soft btn--block', onclick: () => ELF.printkit.csv('timetable-lessons-' + data.year.name + '.csv', lessons()) }, icon('list'), 'One row per lesson'),
      el('button', { class: 'btn btn--soft btn--block', onclick: () => ELF.printkit.csv('timetable-grids-' + data.year.name + '.csv', grids()) }, icon('table-cells'), 'Weekly grid of every class')),
      actions: [{ label: 'Close', kind: 'ghost' }] });
  }

  ELF.pages['timetable-builder'] = { render(root){ host = root; load(); } };
  ELF.ttb = { evaluate: (...a) => evaluate(...a), state: () => ({ G, cfg, X, S }) };
})();
