// Attendance reports. Administrators see the whole school and open any class; a class teacher sees her own class.
// Attendance rate = (present + late) / (present + late + absent). Excused days are left out. Green from 90%, amber from 80%, red below.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, V = ELF.viz, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const F = { term: null, cls: null, sort: 'name' };
  let host = null, opt = null, token = 0;
  const GOOD = 90, OK = 80;
  const pad = n => String(n).padStart(2, '0');
  const day = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';
  const dayLong = s => new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const rateOf = (p, a, l) => (p + a + l) ? (p + l) * 100 / (p + a + l) : null;
  const pct = n => n == null ? '—' : V.fmt(n, 1) + '%';
  const rateCls = r => r == null ? '' : r >= GOOD ? '' : r >= OK ? 'ar-ok' : 'ar-bad';
  const isSchoolDay = (today, term) => term && term.status === 'active' && ![0, 6].includes(new Date(today + 'T00:00').getDay());

  function fromHash(){ const m = /[?&]c=(\d+)/.exec(location.hash); if (m) F.cls = Number(m[1]); else if (/attendance-reports(\?|$)/.test(location.hash) && !/[?&]c=/.test(location.hash)) F.cls = opt && opt.role === 'teacher' ? F.cls : null; }

  async function load(){
    const my = ++token;
    host.replaceChildren(D.skeleton());
    if (!opt) opt = await rpc('_att_options', { p_year: null });
    if (my !== token) return;
    if (!opt.classes.length) {
      host.replaceChildren(ELF.shell.pageHead({ title: 'Attendance reports', sub: opt.year.name }),
        ui.empty({ icon: 'chart-line', title: 'No class to report on', text: opt.role === 'teacher' ? 'Reports are for the class teacher. Ask the super administrator to name you in Assignments.' : 'No class is set up for this year.' }));
      return;
    }
    const wide = opt.role !== 'teacher';
    if (!wide && !opt.classes.some(c => c.id === F.cls)) F.cls = opt.classes[0].id;
    if (wide && F.cls && !opt.classes.some(c => c.id === F.cls)) F.cls = null;
    if (!F.term) { const t = opt.terms.find(x => x.status === 'active') || opt.terms[opt.terms.length - 1]; F.term = t ? t.id : null; }
    const d = await rpc('_att_report', { p_year: opt.year.id, p_term: F.term, p_class: F.cls });
    if (my !== token) return;
    draw(d);
  }

  function filters(){
    const parts = [D.select({ label: 'Term', value: F.term, options: opt.terms.filter(t => t.status !== 'upcoming').map(t => ({ value: t.id, label: t.name + (t.status === 'active' ? ' · now' : '') })), onChange: v => { F.term = Number(v); load(); } })];
    if (opt.role !== 'teacher' || opt.classes.length > 1) {
      parts.push(D.select({ label: 'Class', value: F.cls, options: [...(opt.role !== 'teacher' ? [{ value: '', label: 'All classes' }] : []), ...opt.classes.map(c => ({ value: c.id, label: c.name }))], onChange: v => { F.cls = v ? Number(v) : null; load(); } }));
    }
    return el('div', { class: 'ar-filters' }, parts);
  }

  function head(sub){
    const canTake = opt.classes.some(c => c.can_take);
    return ELF.shell.pageHead({ title: 'Attendance reports', sub, actions: canTake ? el('a', { class: 'btn btn--soft', href: '#/attendance-entry' }, icon('user-check'), 'Record attendance') : null });
  }

  /* ─────────── the whole school ─────────── */
  function overview(d){
    const C = d.classes, taken = C.filter(c => c.days > 0);
    const sum = k => C.reduce((a, c) => a + (c[k] || 0), 0);
    const rate = rateOf(sum('present'), sum('absent'), sum('late'));
    const live = isSchoolDay(d.today, d.term);
    const missing = live ? C.filter(c => !c.taken_today) : [];
    const kpis = el('div', { class: 'dgrid dgrid--4' },
      D.kpi({ label: 'School attendance', value: pct(rate), ic: 'user-check', tone: rate == null ? null : rate >= GOOD ? 'good' : rate >= OK ? 'warn' : 'bad', note: d.term.name }),
      D.kpi({ label: 'Absences', count: sum('absent'), fmt: n => V.fmt(n), ic: 'user-xmark', note: `${V.fmt(sum('late'))} late · ${V.fmt(sum('excused'))} excused` }),
      D.kpi({ label: live ? 'Registers today' : 'Classes with a register', value: live ? `${C.length - missing.length} of ${C.length}` : `${taken.length} of ${C.length}`, ic: 'clipboard-check', tone: live ? (missing.length ? 'warn' : 'good') : null, note: live && missing.length ? `${missing.length} not taken yet` : null }),
      D.kpi({ label: 'Need attention', count: d.at_risk.length, fmt: n => V.fmt(n), ic: 'triangle-exclamation', tone: d.at_risk.length ? 'bad' : 'good', note: 'absent the last 3 days taken' }));

    const rates = d.daily.map(x => x.rate).filter(x => x != null);
    const lo = rates.length ? Math.max(0, Math.floor((Math.min(...rates) - 5) / 10) * 10) : 0;
    const trend = D.panel({ title: 'Attendance by day', sub: 'Present or late, all classes', span: 2,
      body: d.daily.length > 1 ? V.area(d.daily.map(x => ({ label: day(x.date), value: x.rate, tip: `${dayLong(x.date)}\n${x.present} present · ${x.absent} absent${x.late ? ' · ' + x.late + ' late' : ''}` })), { min: lo, max: 100, fmt: v => V.fmt(v, 1) + '%', yTicks: Math.max(2, Math.round((100 - lo) / 20)) })
        : D.empty('Registers appear here after the first few days.', 'chart-line') });

    const watch = D.panel({ title: 'Need attention', sub: 'Absent on each of the last 3 days their class took a register',
      body: D.ranks(d.at_risk.map(x => ({ name: x.name, sub: x.class_name, value: '3 days', tone: 'bad' })), { empty: 'Nobody has missed 3 days in a row.' }) });

    const rows = el('tbody', {}, C.map(c => el('tr', {},
      el('td', { class: 'name' }, el('a', { href: `#/attendance-reports?c=${c.id}`, onclick: () => { F.cls = c.id; } }, c.name), el('small', {}, `${c.learners} learner${c.learners === 1 ? '' : 's'}`)),
      el('td', { class: 'num' }, String(c.days)),
      el('td', { class: 'ar-rate' }, c.rate == null ? el('span', { class: 'faint' }, 'No register') : V.hbars([{ label: '', value: c.rate, tip: `${pct(c.rate)} attended` }], { max: 100, thresholds: [GOOD, OK] })),
      el('td', { class: 'num' }, String(c.absent)),
      el('td', {}, c.last_taken ? day(c.last_taken) : '—', live && !c.taken_today ? el('small', { class: 'ar-bad' }, 'Not taken today') : null),
      el('td', { class: 'num' }, c.at_risk ? el('span', { class: 'ar-bad' }, String(c.at_risk)) : '0'))));
    const table = el('div', { class: 'dscroll' }, el('table', { class: 'dtable ar-table' },
      el('thead', {}, el('tr', {}, ['Class', 'Days', 'Attendance', 'Absent', 'Last register', 'Attention'].map((h, i) => el('th', { class: i === 1 || i === 3 || i === 5 ? 'num' : '' }, h)))), rows));

    const alerts = missing.length ? el('div', { class: 'at-taken at-taken--warn' }, icon('clock'), el('span', {}, `Register not taken yet today: ${missing.map(c => c.name).join(', ')}.`)) : null;
    return [head(`${d.term.name} · ${opt.year.name}`), filters(), alerts, kpis, el('div', { class: 'dgrid dgrid--3 ar-grid' }, trend, watch), D.panel({ title: 'Classes', sub: 'Open a class to see every learner', body: table, span: 3 })];
  }

  /* ─────────── one class ─────────── */
  function detail(d){
    const L = d.learners.slice();
    if (F.sort === 'absent') L.sort((a, b) => b.absent - a.absent || a.name.localeCompare(b.name));
    else if (F.sort === 'rate') L.sort((a, b) => (a.rate == null) - (b.rate == null) || a.rate - b.rate || a.name.localeCompare(b.name));
    const sum = k => L.reduce((a, l) => a + (l[k] || 0), 0);
    const rate = rateOf(sum('present'), sum('absent'), sum('late'));
    const risk = L.filter(l => l.streak);
    const kpis = el('div', { class: 'dgrid dgrid--4' },
      D.kpi({ label: 'Class attendance', value: pct(rate), ic: 'user-check', tone: rate == null ? null : rate >= GOOD ? 'good' : rate >= OK ? 'warn' : 'bad', note: d.term.name }),
      D.kpi({ label: 'Registers taken', count: d.days_taken, fmt: n => V.fmt(n), ic: 'clipboard-check', note: 'school days with a register' }),
      D.kpi({ label: 'Absences', count: sum('absent'), fmt: n => V.fmt(n), ic: 'user-xmark', note: `${V.fmt(sum('late'))} late · ${V.fmt(sum('excused'))} excused` }),
      D.kpi({ label: 'Need attention', count: risk.length, fmt: n => V.fmt(n), ic: 'triangle-exclamation', tone: risk.length ? 'bad' : 'good', note: 'absent the last 3 days' }));

    const sort = el('select', { class: 'select', 'aria-label': 'Sort learners', onchange: e => { F.sort = e.target.value; draw(d); } },
      [['name', 'Sort: name'], ['absent', 'Sort: most absences'], ['rate', 'Sort: lowest attendance']].map(([v, t]) => { const o = el('option', { value: v }, t); if (v === F.sort) o.selected = true; return o; }));
    const tbl = el('div', { class: 'md-wrap' }, el('table', { class: 'md-table ar-learners' },
      el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Learner'), ...['Present', 'Absent', 'Late', 'Excused', 'Attendance', 'Last absent'].map(h => el('th', { class: 'md-col' }, h)))),
      el('tbody', {}, L.map(l => el('tr', {},
        el('td', { class: 'md-sticky md-name' }, l.name, l.streak ? el('span', { class: 'ar-flag', title: 'Absent the last 3 days' }, icon('triangle-exclamation')) : null),
        el('td', { class: 'num' }, String(l.present)),
        el('td', { class: 'num' + (l.absent ? ' ar-abs' : '') }, String(l.absent)),
        el('td', { class: 'num' }, String(l.late)), el('td', { class: 'num' }, String(l.excused)),
        el('td', { class: 'num ' + rateCls(l.rate) }, pct(l.rate)),
        el('td', {}, l.last_absent ? day(l.last_absent) : '—'))))));
    const days = d.days.length ? el('details', { class: 'ar-days' }, el('summary', {}, `Day by day (${d.days.length})`),
      el('div', { class: 'dscroll' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ['Day', 'Present', 'Absent', 'Late', 'Excused', 'Attendance'].map((h, i) => el('th', { class: i ? 'num' : '' }, h)))),
        el('tbody', {}, d.days.map(x => { const r = rateOf(x.present, x.absent, x.late); return el('tr', {}, el('td', {}, dayLong(x.date)), el('td', { class: 'num' }, String(x.present)), el('td', { class: 'num' }, String(x.absent)), el('td', { class: 'num' }, String(x.late)), el('td', { class: 'num' }, String(x.excused)), el('td', { class: 'num ' + rateCls(r) }, pct(r))); }))))) : null;
    const back = opt.role !== 'teacher' ? el('a', { class: 'btn btn--ghost btn--sm', href: '#/attendance-reports', onclick: () => { F.cls = null; } }, icon('arrow-left'), 'All classes') : null;
    return [head(`${d.class_name} · ${d.term.name} · ${opt.year.name}`), filters(), back, kpis,
      L.length ? el('div', { class: 'card ar-card' }, el('div', { class: 'card__body' }, el('div', { class: 'ar-toolbar' }, el('b', {}, 'Learners'), sort), tbl, days))
               : ui.empty({ icon: 'users', title: 'No learners', text: 'Nobody is enrolled in this class for this year.' })];
  }

  function draw(d){ host.replaceChildren(...(d.classes ? overview(d) : detail(d)).filter(Boolean)); }

  ELF.pages['attendance-reports'] = { async render(root){
    host = root; token++; fromHash();
    try { await load(); }
    catch (e) { host.replaceChildren(D.failed(e, () => { opt = null; ELF.pages['attendance-reports'].render(root); })); }
  } };
})();
