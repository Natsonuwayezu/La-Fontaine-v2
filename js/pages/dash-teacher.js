// Dashboard for teachers: today's lessons, my marking, my registers. A teacher only ever sees her own classes, and never parents or money.
(function(){
  const { el, icon, fmtDate } = ELF.utils, V = ELF.viz, D = ELF.dash, G = ELF.greet;
  const GRADE_TONE = g => /^A/i.test(g) ? 'var(--viz-3)' : /^B/i.test(g) ? 'var(--viz-1)' : /^C/i.test(g) ? 'var(--viz-2)' : /^D/i.test(g) ? 'var(--viz-5)' : 'var(--viz-4)';
  const NICE = { announcement: 'bullhorn', approval: 'circle-check', info: 'circle-info', warning: 'triangle-exclamation' };

  // minutes since midnight, in Kigali
  const nowMin = () => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kigali', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; }); return (+p.hour % 24) * 60 + +p.minute; };
  const mins = t => { const [h, m] = String(t || '0:0').split(':'); return (+h) * 60 + (+m); };
  const hhmm = t => String(t || '').slice(0, 5).replace(/^0/, '');
  const daysAgo = d => d ? Math.floor((Date.now() - new Date(d + 'T12:00:00').getTime()) / 86400000) : null;

  // Where the teacher stands in her day: teaching now, free, before the first lesson or finished.
  function dayState(lessons){
    const n = nowMin(), L = lessons.map(l => ({ ...l, a: mins(l.start), b: mins(l.end) })).sort((x, y) => x.a - y.a);
    const cur = L.find(l => l.a <= n && n < l.b), next = L.find(l => l.a > n);
    const gaps = []; for (let i = 0; i < L.length - 1; i++) if (L[i + 1].a - L[i].b >= 20) gaps.push({ from: L[i].end, to: L[i + 1].start, a: L[i].b, b: L[i + 1].a });
    return { L, n, cur, next, free: !cur && next && L.some(l => l.b <= n) ? { until: next.start } : (!cur && next && gaps.find(g => g.a <= n && n < g.b) ? { until: next.start } : null),
             first: !cur && next && !L.some(l => l.b <= n) ? next : null, over: L.length && !cur && !next, later: gaps.find(g => g.a > n) };
  }

  ELF.pages._dashTeacher = function(root){
    D.mount(root, { dash: 'teacher',
      load: async () => { const [t, day, nc, nl] = await Promise.all([ELF.api.rpc('_dash_teacher', {}), ELF.api.rpc('_dash_teacher_day', {}).catch(() => ({ lessons: [] })), ELF.api.rpc('_notif_count', {}).catch(() => ({ unread: 0 })), ELF.api.rpc('_notif_list', { p_limit: 5, p_unread: false }).catch(() => [])]); return { t, day, nc, nl }; },
      build: ({ t, day, nc, nl }, again) => {
        const k = t.kpi || {}, term = t.term, lessons = (day && day.lessons) || [], st = dayState(lessons), schoolDay = G.now().wd >= 1 && G.now().wd <= 5;
        const classes = t.classes || [], atts = t.attendance || [], all = t.assessments || [];
        const open = all.filter(a => !a.locked && a.entered < a.total);
        const overdue = open.map(a => ({ ...a, ago: daysAgo(a.date) })).filter(a => a.ago != null && a.ago >= 3).sort((x, y) => y.ago - x.ago);
        const dueReg = classes.filter(c => c.class_teacher && (atts.find(x => x.class_id === c.class_id) || {}).taken === false);
        const pendingFor = l => all.filter(a => !a.locked && a.class === l.class && (!l.subject || a.subject === l.subject)).reduce((s, a) => s + Math.max(a.total - a.entered, 0), 0);
        const unread = nc && nc.unread ? +nc.unread : 0;

        const msg = G.pick([
          st.cur && `You are teaching ${st.cur.subject || 'a lesson'} with ${st.cur.class} until ${hhmm(st.cur.end)}.`,
          st.free && `You are free until ${hhmm(st.free.until)}. A good moment to enter marks or take a register.`,
          st.first && `Your first lesson today is ${st.first.subject || 'a lesson'} with ${st.first.class} at ${hhmm(st.first.start)}.`,
          schoolDay && st.later && `You have free time from ${hhmm(st.later.from)} to ${hhmm(st.later.to)}. Enjoy your free period.`,
          st.over && 'Your lessons are done for today. Thank you for your work.',
          schoolDay && dueReg.length && `Remember to take the register for ${dueReg[0].name}.`,
          overdue.length && `Remember to insert ${overdue[0].subject || ''} ${overdue[0].name || overdue[0].type} marks for ${overdue[0].class}.`,
          unread && `You have ${unread} unread notification${unread === 1 ? '' : 's'}. Check them when you can.`,
          ...G.termLines(term)]);

        const hero = D.hero({ eyebrow: 'Teacher', ic: 'chalkboard-user', message: msg, refresh: again,
          stats: [{ label: 'My classes', value: V.fmt(k.classes) }, { label: 'Learners', value: V.fmt(k.learners) }, { label: 'Lessons today', value: V.fmt(lessons.length) }] });
        if (!t.found) return [hero, el('div', { class: 'dcall' }, icon('circle-info'), el('span', {}, 'Your account is not linked to a teaching profile yet, so no classes are shown. Ask the administrator to assign your subjects and classes.'))];

        const search = D.search({ kinds: ['learner', 'class', 'subject', 'assessment'] });
        const complete = k.slots ? Math.round((100 * k.entered) / k.slots) : null;
        const todayN = +k.marks_today || 0;
        const bands = (t.grades && t.grades.bands) || [];

        const kpis = el('div', { class: 'dgrid dgrid--4' },
          D.kpi({ label: 'My learners', count: k.learners, fmt: V.fmt, ic: 'user-graduate', note: `${V.fmt(k.classes)} ${k.classes === 1 ? 'class' : 'classes'}: ${classes.map(c => c.name).join(', ')}` }),
          D.kpi({ label: 'Marks entered', count: complete, fmt: v => V.fmt(v, 0) + '%', value: complete == null ? '—' : null, ic: 'pen-to-square',
            trend: todayN ? { dir: 'up', good: true, text: '+' + todayN + ' today', title: 'Marks entered today' } : null,
            note: k.slots ? `${V.fmt(k.entered)} of ${V.fmt(k.slots)} expected marks are in.` : 'No assessments yet this term.', noteTone: complete >= 90 ? 'good' : complete >= 50 ? 'warn' : 'bad',
            graph: complete != null ? V.ring(complete, { size: 96, thick: 10, color: 'var(--d-accent)', sub: 'entered' }) : null }),
          D.kpi({ label: 'Average mark', count: k.average, fmt: v => V.fmt(v, 1) + '%', value: k.average == null ? '—' : null, ic: 'chart-line', note: 'Across all my assessments this term.',
            graph: bands.length ? V.columns(bands.map(b => ({ label: b.grade, value: b.n, color: GRADE_TONE(b.grade), tip: `Grade ${b.grade}\n${b.n} learners` })), { h: 80, w: 260 }) : null }),
          D.kpi({ label: 'Still to complete', count: open.length, fmt: V.fmt, ic: 'hourglass-half', tone: open.length ? null : 'good',
            trend: overdue.length ? { dir: 'up', good: false, text: overdue.length + ' late' } : null, note: `${V.fmt(k.complete)} complete · ${V.fmt(k.locked)} locked`,
            detail: overdue.length ? [el('p', { class: 'dkpi__cap' }, `${overdue.length} assessment${overdue.length === 1 ? ' is' : 's are'} more than 3 days old and still missing marks.`)] : null }));

        // today's lessons as a timeline
        const stateOf = l => { const a = mins(l.start), b = mins(l.end); return st.n >= b ? 'done' : st.n >= a ? 'now' : (st.next && st.next.start === l.start && st.next.class === l.class ? 'next' : 'later'); };
        const lessonsPanel = D.panel({ title: 'Today\'s lessons', sub: lessons.length ? `${day.weekday || ''} · ${lessons.length} lesson${lessons.length === 1 ? '' : 's'}` : (day.weekday || ''), span: 2,
          body: lessons.length ? el('ol', { class: 'tday' }, ...lessons.map(l => { const s = stateOf(l), pend = pendingFor(l);
            return el('li', { class: 'tday__row is-' + s },
              el('span', { class: 'tday__time' }, el('b', {}, hhmm(l.start)), el('small', {}, hhmm(l.end))),
              el('span', { class: 'tday__dot' }),
              el('span', { class: 'tday__body' }, el('b', {}, `${l.subject || 'Lesson'} · ${l.class}`), el('small', {}, (l.room ? 'Room ' + l.room + ' · ' : '') + (pend > 0 ? `${pend} marks still to enter` : 'Marks up to date')),
                el('span', { class: 'tday__chips' }, s === 'now' ? el('span', { class: 'dchip is-ok' }, icon('circle-play'), 'Now') : s === 'next' ? el('span', { class: 'dchip' }, icon('forward'), 'Next') : s === 'done' ? el('span', { class: 'dchip' }, icon('check'), 'Done') : null,
                  el('span', { class: 'dchip ' + (l.attendance_taken ? 'is-ok' : 'is-warn') }, icon(l.attendance_taken ? 'check' : 'user-clock'), l.attendance_taken ? 'Register taken' : 'Register due'))),
              el('span', { class: 'tday__go' }, el('a', { class: 'btn btn--soft btn--sm', href: '#/marks-entry' }, icon('pen-to-square'), 'Marks'), el('a', { class: 'btn btn--ghost btn--sm', href: '#/attendance-entry' }, icon('user-check'), 'Register')));
          })) : D.empty(schoolDay ? 'No lessons in your timetable today. Enjoy the quiet.' : 'No school today. Enjoy your rest.', 'mug-hot') });

        // marking by class: one chip per assessment, coloured by how far it is
        const byClass = {}; all.forEach(a => (byClass[a.class] = byClass[a.class] || []).push(a));
        const prog = D.panel({ title: 'Marking progress', sub: 'Marks entered for each assessment', span: 2,
          body: Object.keys(byClass).length ? el('div', { class: 'tprog' }, ...Object.keys(byClass).sort().map(cn => el('section', {}, el('h4', {}, cn, el('small', {}, `${classes.find(c => c.name === cn)?.learners ?? ''} learners`)),
            el('div', { class: 'tprog__chips' }, ...byClass[cn].map(a => { const st2 = a.locked ? 'locked' : a.entered >= a.total ? 'done' : a.entered > 0 ? 'part' : 'none';
              return el('a', { class: 'tchip is-' + st2, href: '#/marks-entry', title: `${a.subject || ''} · ${a.type}${a.date ? ' · ' + fmtDate(a.date) : ''}` }, icon(a.locked ? 'lock' : st2 === 'done' ? 'circle-check' : st2 === 'part' ? 'circle-half-stroke' : 'circle'), el('span', {}, a.name || a.type), el('b', {}, `${a.entered}/${a.total}`)); }))))
            , el('div', { class: 'tkey' }, el('span', { class: 'is-done' }, 'Complete'), el('span', { class: 'is-part' }, 'Partly'), el('span', { class: 'is-none' }, 'Not started'), el('span', { class: 'is-locked' }, 'Locked'))) : D.empty('Assessments appear here once they are created.', 'clipboard-list') });

        const prog2 = D.panel({ title: 'Marking by subject', sub: 'Entered against expected',
          body: (t.subjects || []).length ? V.stack(t.subjects.map(s => ({ label: s.subject, a: s.entered, b: Math.max(s.total - s.entered, 0), aLabel: 'Entered', bLabel: 'Missing', fmt: V.fmt, display: s.total ? V.pct((100 * s.entered) / s.total) : '—' })), { aTone: 'ok' }) : D.empty('Marks by subject appear once assessments exist.', 'book') });

        const g = t.grades || {};
        const grades = D.panel({ title: 'My grade spread', sub: g.learners ? `${V.fmt(g.learners)} learners` : '',
          body: g.learners ? V.columns((g.bands || []).map(b => ({ label: b.grade, value: b.n, color: GRADE_TONE(b.grade), tip: `Grade ${b.grade}\n${b.n} learners` })), { h: 190, w: 320 }) : D.empty('Grades appear once marks are entered.', 'chart-column') });

        const remind = D.panel({ title: 'Marks to enter', sub: open.length ? `${open.length} open assessment${open.length === 1 ? '' : 's'}` : 'Nothing waiting', span: 2,
          body: open.length ? el('ul', { class: 'trem' }, ...open.slice().sort((x, y) => (y.ago ?? daysAgo(y.date) ?? -1) - (x.ago ?? daysAgo(x.date) ?? -1)).slice(0, 7).map(a => { const ago = daysAgo(a.date), late = ago != null && ago >= 3;
            return el('li', { class: late ? 'is-late' : '' }, el('span', { class: 'trem__t' }, el('b', {}, `${a.name || a.type} · ${a.class}`), el('small', {}, `${a.subject || ''}${a.date ? ' · held ' + (ago === 0 ? 'today' : ago === 1 ? 'yesterday' : ago > 1 ? ago + ' days ago' : fmtDate(a.date)) : ''} · ${a.entered}/${a.total} entered`)),
              el('span', { class: 'dchip ' + (late ? 'is-bad' : 'is-warn') }, `${a.total - a.entered} missing`), el('a', { class: 'btn btn--soft btn--sm', href: '#/marks-entry' }, icon('pen-to-square'), 'Enter')); }))
            : D.empty('Every assessment has all its marks. Well done.', 'circle-check'),
          foot: open.length ? `Total still missing: ${V.fmt(open.reduce((s, a) => s + (a.total - a.entered), 0))} marks.` : null });

        const noteRows = (nl || []).map(n => ({ ic: NICE[n.kind] || 'bell', tone: n.read ? 'info' : 'warn', title: n.title, sub: n.body || '', at: n.at }));
        const notes = D.panel({ title: 'Notifications', sub: unread ? `${unread} unread` : 'All read', right: el('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => ELF.bell && ELF.bell.open() }, 'Open'),
          body: D.feed(noteRows, { empty: 'No notifications yet.' }) });

        const att = D.panel({ title: 'My classes', sub: 'Class register today',
          body: classes.length ? el('ul', { class: 'dfeed' }, ...classes.map(c => { const a = atts.find(x => x.class_id === c.class_id);
            return el('li', {}, el('span', { class: 'dfeed__dot' }, icon('chalkboard')), el('span', { class: 'dfeed__txt' }, el('b', {}, c.name), el('small', {}, `${c.learners} learners` + (c.subjects.length ? ' · ' + c.subjects.join(', ') : ''))),
              a ? el('span', { class: 'dchip ' + (a.taken ? 'is-ok' : 'is-warn') }, a.taken ? `${a.present} present` : 'Not taken') : null); })) : D.empty('No classes assigned yet.', 'school'),
          foot: classes.some(c => c.class_teacher) ? 'You take the register for the classes you look after.' : null });

        const replies = D.panel({ title: 'Replies to your requests', sub: 'Last 30 days', body: D.feed((t.notices || []).map(n => ({ ic: n.status === 'approved' ? 'check' : 'xmark', tone: n.status === 'approved' ? 'ok' : 'bad', title: `${n.status === 'approved' ? 'Approved' : 'Declined'}: ${(n.text || n.label) || 'your request'}`, sub: n.note || '', at: n.at })), { empty: 'No replies yet.' }) });

        const quick = D.panel({ title: 'Quick actions', span: 3, body: D.quick([{ page: 'marks-entry', label: 'Enter marks', ic: 'pen-to-square' }, { page: 'attendance-entry', label: 'Take attendance', ic: 'user-check' }, { page: 'class-register', label: 'Class register', ic: 'table-list' }, { page: 'marks-database', label: 'Marks database', ic: 'database' }, { page: 'assessments', label: 'Assessments', ic: 'clipboard-list' }, { page: 'timetable', label: 'My timetable', ic: 'calendar-days' }]) });

        return [hero, search, kpis, el('div', { class: 'dgrid dgrid--3' }, lessonsPanel, att, prog, grades, remind, prog2, notes, replies, quick)];
      } });
  };
})();
