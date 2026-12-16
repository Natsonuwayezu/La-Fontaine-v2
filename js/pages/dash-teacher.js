// Dashboard for teachers: my classes, my marking, today's lessons and attendance.
(function(){
  const { el, icon, fmtDate } = ELF.utils, V = ELF.viz, D = ELF.dash;
  const GRADE_TONE = g => /^A/i.test(g) ? 'var(--viz-3)' : /^B/i.test(g) ? 'var(--viz-1)' : /^C/i.test(g) ? 'var(--viz-2)' : /^D/i.test(g) ? 'var(--viz-5)' : 'var(--viz-4)';

  ELF.pages._dashTeacher = function(root){
    D.mount(root, { dash: 'teacher',
      load: () => ELF.api.rpc('_dash_teacher', {}),
      build: (t, again) => {
        const k = t.kpi || {}, term = t.term;
        const hero = D.hero({ eyebrow: 'Teacher', sub: `${ELF.utils.todayLong()}${term ? ' · ' + term.name : ''}`,
          stats: [{ label: 'My classes', value: V.fmt(k.classes) }, { label: 'Learners', value: V.fmt(k.learners) }, { label: 'Today\'s lessons', value: V.fmt((t.today || []).length) }], actions: [D.refreshBtn(again)] });
        if (!t.found) return [hero, el('div', { class: 'dcall' }, icon('circle-info'), el('span', {}, 'Your account is not linked to a teaching profile yet, so no classes are shown. Ask the administrator to assign your subjects and classes.'))];

        const complete = k.slots ? Math.round((100 * k.entered) / k.slots) : null;
        const open = (t.assessments || []).filter(a => !a.locked && a.entered < a.total);
        const kpis = el('div', { class: 'dgrid dgrid--4' },
          D.kpi({ label: 'My learners', count: k.learners, fmt: V.fmt, ic: 'user-graduate', note: `${V.fmt(k.classes)} ${k.classes === 1 ? 'class' : 'classes'}` }),
          D.kpi({ label: 'Marks entered', count: complete, fmt: v => V.fmt(v, 0) + '%', value: complete == null ? '—' : null, ic: 'pen-to-square', note: k.slots ? `${V.fmt(k.entered)} of ${V.fmt(k.slots)} expected` + (k.marks_today ? ` · ${k.marks_today} today` : '') : 'No assessments yet' }),
          D.kpi({ label: 'Average mark', count: k.average, fmt: v => V.fmt(v, 1) + '%', value: k.average == null ? '—' : null, ic: 'chart-line', note: 'All my assessments this term' }),
          D.kpi({ label: 'Still to complete', count: open.length, fmt: V.fmt, ic: 'hourglass-half', note: `${V.fmt(k.complete)} complete · ${V.fmt(k.locked)} locked`, tone: open.length ? null : 'good' }));

        const today = D.panel({ title: 'Today\'s lessons', sub: t.weekday || '', span: 2,
          body: (t.today || []).length ? el('ul', { class: 'dfeed' }, ...t.today.map(l => el('li', {},
            el('span', { class: 'dfeed__dot', style: 'font:700 11px var(--font-ui)' }, String(l.time || '').slice(0, 5)),
            el('span', { class: 'dfeed__txt' }, el('b', {}, `${l.subject || 'Lesson'} · ${l.class}`), el('small', {}, (l.room ? 'Room ' + l.room + ' · ' : '') + (l.pending > 0 ? `${l.pending} marks still to enter` : 'Marks up to date'))),
            el('span', { class: 'dchip ' + (l.attendance_taken ? 'is-ok' : 'is-warn') }, icon(l.attendance_taken ? 'check' : 'user-clock'), l.attendance_taken ? 'Register taken' : 'Register due')))) : D.empty('No lessons in your timetable today.', 'mug-hot') });

        const prog = D.panel({ title: 'Marking by subject', sub: 'Entered against expected',
          body: (t.subjects || []).length ? V.stack(t.subjects.map(s => ({ label: s.subject, a: s.entered, b: Math.max(s.total - s.entered, 0), aLabel: 'Entered', bLabel: 'Missing', fmt: V.fmt, display: s.total ? V.pct((100 * s.entered) / s.total) : '—' })), { aTone: 'good', fmt: V.fmt }) : D.empty('No subjects assigned yet.', 'book') });

        const g = t.grades || {};
        const grades = D.panel({ title: 'My grade spread', sub: g.learners ? `${V.fmt(g.learners)} learners` : '',
          body: g.learners ? V.columns((g.bands || []).map(b => ({ label: b.grade, value: b.n, color: GRADE_TONE(b.grade), tip: `Grade ${b.grade}\n${b.n} learners` })), { h: 190, w: 320 }) : D.empty('Grades appear once marks are entered.', 'chart-column') });

        const todo = D.panel({ title: 'Marks to finish', sub: 'Open assessments with missing marks', span: 2,
          body: open.length ? el('div', { class: 'dscroll' }, el('table', { class: 'dtable' }, el('thead', {}, el('tr', {}, ...['Assessment', 'Class', 'Entered', ''].map((h, i) => el('th', { class: i === 2 ? 'num' : '' }, h)))),
            el('tbody', {}, ...open.slice(0, 8).map(a => el('tr', {}, el('td', {}, el('span', { class: 'name' }, a.name || a.type), el('small', {}, `${a.subject || ''} · ${a.type}${a.date ? ' · ' + fmtDate(a.date) : ''}`)), el('td', {}, a.class),
              el('td', { class: 'num' }, `${a.entered}/${a.total}`), el('td', { class: 'num' }, el('span', { class: 'dchip is-warn' }, `${a.total - a.entered} missing`))))))) : D.empty('Every assessment has all its marks. Well done.', 'circle-check') });

        const att = D.panel({ title: 'My classes', sub: 'Class register today',
          body: (t.classes || []).length ? el('ul', { class: 'dfeed' }, ...t.classes.map(c => { const a = (t.attendance || []).find(x => x.class_id === c.class_id);
            return el('li', {}, el('span', { class: 'dfeed__dot' }, icon('chalkboard')), el('span', { class: 'dfeed__txt' }, el('b', {}, c.name), el('small', {}, `${c.learners} learners` + (c.subjects.length ? ' · ' + c.subjects.join(', ') : ''))),
              a ? el('span', { class: 'dchip ' + (a.taken ? 'is-ok' : 'is-warn') }, a.taken ? `${a.present} present` : 'Not taken') : (c.class_teacher ? null : null)); })) : D.empty('No classes assigned yet.', 'school'),
          foot: (t.classes || []).some(c => c.class_teacher) ? 'You take the register for the classes marked above.' : null });

        const notes = D.panel({ title: 'Replies to your requests', sub: 'Last 30 days', body: D.feed((t.notices || []).map(n => ({ ic: n.status === 'approved' ? 'check' : 'xmark', tone: n.status === 'approved' ? 'ok' : 'bad', title: `${n.status === 'approved' ? 'Approved' : 'Refused'}: ${n.text || 'your change'}`, sub: n.note || '', at: n.at })), { empty: 'No replies yet.' }) });

        const quick = D.panel({ title: 'Quick actions', span: 3, body: D.quick([{ page: 'marks-entry', label: 'Enter marks', ic: 'pen-to-square' }, { page: 'attendance-entry', label: 'Take attendance', ic: 'user-check' }, { page: 'class-register', label: 'Class register', ic: 'table-list' }, { page: 'timetable', label: 'Timetable', ic: 'clock' }, { page: 'students', label: 'My learners', ic: 'user-graduate' }]) });

        return [hero, kpis, el('div', { class: 'dgrid dgrid--3' }, today, prog, todo, grades, att, notes, quick)];
      } });
  };
})();
