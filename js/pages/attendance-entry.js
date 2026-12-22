// Record attendance (class teacher, super administrator). Everybody starts as present: tap only the exceptions, then Save once.
// Built for a phone: big buttons, the counts and the Save button stay in view at the bottom.
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const STATES = [['present', 'P', 'Present'], ['absent', 'A', 'Absent'], ['late', 'L', 'Late'], ['excused', 'E', 'Excused']];
  let host = null, token = 0, opt = null;
  const F = { cls: null, date: null };

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const longDate = s => parse(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDay = s => parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
  const clock = t => t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const step = (s, dir) => { const d = parse(s); do { d.setDate(d.getDate() + dir); } while (d.getDay() === 0 || d.getDay() === 6); return iso(d); };   // previous / next school day

  function fromHash(){
    const m = /[?&]c=(\d+)/.exec(location.hash), d = /[?&]d=(\d{4}-\d{2}-\d{2})/.exec(location.hash);
    if (m) F.cls = Number(m[1]);
    if (d) F.date = d[1];
  }

  async function load(){
    const my = ++token;
    host.replaceChildren(ui.skeleton(6));
    if (!opt) opt = await rpc('_att_options', { p_year: null });
    if (my !== token) return;
    const classes = opt.classes;
    if (!classes.length) {
      host.replaceChildren(ELF.shell.pageHead({ title: 'Record attendance', sub: opt.year.name }),
        ui.empty({ icon: 'user-check', title: 'No class to take', text: opt.role === 'teacher' ? 'The daily register is taken by the class teacher. If you are a class teacher, ask the super administrator to name you in Assignments.' : 'No class is set up for this year.',
          action: el('a', { class: 'btn', href: '#/dashboard' }, 'Back to the dashboard') }));
      return;
    }
    const takeable = classes.filter(c => c.can_take);
    if (!F.cls || !classes.some(c => c.id === F.cls)) F.cls = (takeable[0] || classes[0]).id;
    if (!F.date) F.date = opt.today;
    const d = await rpc('_att_sheet', { p_class: F.cls, p_date: F.date });
    if (my !== token) return;
    draw(d);
  }

  function draw(d){
    const S = new Map();           // student_id -> { status, reason, saved }
    d.learners.forEach(l => S.set(l.student_id, { status: l.status || 'present', reason: l.reason || '', saved: !!l.status }));
    const editable = !!d.can_take;
    let dirty = !d.taken;          // an untaken register is "unsaved" until the teacher presses Save
    const counts = () => { const c = { present: 0, absent: 0, late: 0, excused: 0 }; S.forEach(v => c[v.status]++); return c; };

    /* controls */
    const classSel = opt.classes.length > 1 ? el('select', { class: 'select', 'aria-label': 'Class', onchange: e => { F.cls = Number(e.target.value); load(); } },
      opt.classes.map(c => { const o = el('option', { value: c.id }, c.name + (c.can_take ? '' : ' (view only)')); if (c.id === F.cls) o.selected = true; return o; })) : null;
    const dateIn = el('input', { type: 'date', class: 'input at-date', 'aria-label': 'Date' });
    dateIn.value = F.date; dateIn.max = opt.today;
    dateIn.onchange = () => { if (dateIn.value) { F.date = dateIn.value; load(); } };
    const prev = el('button', { type: 'button', class: 'btn btn--soft at-nav', title: 'Previous school day', onclick: () => { F.date = step(F.date, -1); load(); } }, icon('chevron-left'));
    const next = el('button', { type: 'button', class: 'btn btn--soft at-nav', title: 'Next school day', onclick: () => { F.date = step(F.date, 1); load(); } }, icon('chevron-right'));
    next.disabled = F.date >= opt.today;
    const recent = el('div', { class: 'at-recent' }, d.recent.slice(0, 10).map(r => el('button', { type: 'button', class: 'at-day' + (r.date === F.date ? ' is-on' : '') + (r.taken ? ' is-taken' : ' is-missing'), title: r.taken ? 'Register taken' : 'Register not taken',
      onclick: () => { F.date = r.date; load(); } }, el('span', {}, shortDay(r.date)), icon(r.taken ? 'circle-check' : 'circle'))));
    const controls = el('div', { class: 'card' }, el('div', { class: 'card__body at-controls' },
      classSel, el('div', { class: 'at-datebox' }, prev, dateIn, next), el('div', { class: 'at-recent-wrap' }, el('span', { class: 'faint small' }, 'Recent school days'), recent)));

    /* banners */
    const notes = [];
    if (d.why) notes.push(ui.alert('warn', 'The register cannot be changed', d.why + (d.taken ? ' To correct a record, send a request from Approvals.' : '')));
    else if (d.view_only) notes.push(ui.alert('info', 'View only', 'Only the class teacher can take this register.'));
    if (d.weekend) notes.push(ui.alert('info', 'This is a weekend', 'Only record a register if the class really met.'));
    if (d.taken) notes.push(el('div', { class: 'at-taken' }, icon('circle-check'), el('span', {}, `Register taken${d.taken_at ? ' at ' + clock(d.taken_at) : ''}${d.taken_by ? ' by ' + d.taken_by : ''}. You can still change it.`)));
    else if (editable) notes.push(el('div', { class: 'at-taken at-taken--new' }, icon('hand-pointer'), el('span', {}, 'Everyone is set to present. Tap A, L or E for the exceptions, then press Save.')));

    /* rows */
    const bar = el('div', { class: 'at-bar' });
    const rowEls = new Map();
    const paintRow = id => {
      const r = rowEls.get(id), v = S.get(id); if (!r) return;
      r.btns.forEach((b, k) => { const on = STATES[k][0] === v.status; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      r.row.dataset.status = v.status;
      r.why.style.display = editable && v.status !== 'present' ? '' : 'none';
    };
    const paintBar = () => {
      const c = counts(), total = S.size;
      bar.replaceChildren(...[
        el('div', { class: 'at-bar__nums' },
          el('b', {}, `${c.present} of ${total} present`),
          el('span', { class: 'faint small' }, [c.absent && `${c.absent} absent`, c.late && `${c.late} late`, c.excused && `${c.excused} excused`].filter(Boolean).join(' · ') || (dirty ? 'Not saved yet' : 'Saved'))),
        editable ? el('button', { type: 'button', class: 'btn btn--primary at-save', onclick: e => save(e.currentTarget) }, icon('floppy-disk'), dirty ? 'Save register' : 'Save again') : null].filter(Boolean));
    };
    const setStatus = (id, st) => { const v = S.get(id); if (v.status === st) return; v.status = st; if (st === 'present') v.reason = ''; dirty = true; paintRow(id); paintBar(); };

    const list = el('div', { class: 'at-list' }, d.learners.map(l => {
      const v = S.get(l.student_id);
      const btns = STATES.map(([key, letter, label]) => { const b = el('button', { type: 'button', class: 'at-st at-st--' + key, title: label, 'aria-label': `${label}: ${l.name}`, onclick: () => setStatus(l.student_id, key) }, letter); if (!editable) b.disabled = true; return b; });
      const why = el('input', { type: 'text', class: 'input at-why', placeholder: 'Reason (optional)', maxlength: '200', 'aria-label': 'Reason for ' + l.name });
      why.value = v.reason; why.oninput = () => { v.reason = why.value; dirty = true; paintBar(); };
      const tags = [];
      if (l.absent_before) tags.push(el('span', { class: 'at-tag at-tag--bad' }, 'Absent last time'));
      if (l.absent_term > 0) tags.push(el('span', { class: 'at-tag' }, `${l.absent_term} absent this term`));
      const row = el('div', { class: 'at-row' }, el('div', { class: 'at-row__main' },
        el('span', { class: 'at-av' }, initials(l.name)), el('div', { class: 'at-who' }, el('b', {}, l.name), tags.length ? el('div', { class: 'at-tags' }, tags) : null), el('div', { class: 'at-seg', role: 'group', 'aria-label': 'Status of ' + l.name }, btns)), why);
      rowEls.set(l.student_id, { row, btns, why });
      return row;
    }));
    if (!d.learners.length) list.replaceChildren(ui.empty({ icon: 'users', title: 'No learners', text: 'Nobody is enrolled in this class for this year.' }));

    const tools = editable && d.learners.length ? el('div', { class: 'at-tools' },
      el('button', { type: 'button', class: 'btn btn--soft btn--sm', onclick: () => { S.forEach((v, id) => { v.status = 'present'; v.reason = ''; paintRow(id); rowEls.get(id).why.value = ''; }); dirty = true; paintBar(); } }, icon('check-double'), 'Everyone present'),
      el('span', { class: 'at-legend faint small' }, 'P present · A absent · L late · E excused')) : el('span', { class: 'at-legend faint small' }, 'P present · A absent · L late · E excused');

    async function save(btn){
      const rows = [...S.entries()].map(([student_id, v]) => ({ student_id, status: v.status, reason: v.reason || null }));
      const c = counts();
      const ok = await ui.act(btn, () => rpc('_att_save', { p_class: F.cls, p_date: F.date, p_rows: rows }), `Register saved: ${c.present} present, ${c.absent} absent${c.late ? ', ' + c.late + ' late' : ''}.`);
      if (ok) load();
    }

    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Record attendance', sub: `${d.class_name} · ${longDate(F.date)}${d.term ? ' · ' + d.term.name : ''}`,
        actions: el('a', { class: 'btn btn--soft', href: '#/attendance-reports' }, icon('chart-line'), 'Reports') }),
      controls, ...notes, el('div', { class: 'card at-card' }, el('div', { class: 'card__body' }, tools, list)), bar);
    S.forEach((v, id) => paintRow(id));
    paintBar();
  }

  ELF.pages['attendance-entry'] = { async render(root){
    host = root; token++; fromHash();
    try { await load(); }
    catch (e) { host.replaceChildren(ui.alert('bad', 'Attendance could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => { opt = null; ELF.pages['attendance-entry'].render(root); } }, 'Try again')); }
  } };
})();
