// Dashboard for the super administrator and the administrator: the whole school at a glance.
(function(){
  const { el, icon, fmtDate } = ELF.utils, V = ELF.viz, D = ELF.dash;
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const GRADE_TONE = g => /^A/i.test(g) ? 'var(--viz-3)' : /^B/i.test(g) ? 'var(--viz-1)' : /^C/i.test(g) ? 'var(--viz-2)' : /^D/i.test(g) ? 'var(--viz-5)' : 'var(--viz-4)';
  const VERB = { login: ['Signed in', 0], logout: ['Signed out', 0], password_changed: ['Changed a password', 0], password_reset: ['Reset a password', 0], device_code_created: ['Created a device code', 0],
    edit_approved: ['Approved a change request', 0], edit_rejected: ['Refused a change request', 0], edit_requested: ['Requested a change to', 1], insert: ['Added', 1], update: ['Changed', 1], delete: ['Removed', 1] };
  const ENTITY = { years: 'academic year', terms: 'term', classes: 'class', subjects: 'subject', users: 'user', 'user roles': 'user role', 'class years': 'class setup', 'report profiles': 'subject profile', 'grading scale': 'grading scale' };
  const entityOf = e => { const w = String(e || '').replace(/^_/, '').replace(/[._]/g, ' ').trim(); return ENTITY[w] || w; };
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const auditTitle = x => {
    const act = String(x.action || '').replace(/\./g, '_'), ent = entityOf(x.entity), v = VERB[act];
    if (v) return v[1] ? `${v[0]} ${ent}`.trim() : v[0];
    const words = act.replace(/_/g, ' '); const stem = ent.split(' ')[0].replace(/s$/, '');
    return cap(words) + (ent && !words.includes(stem) ? ' · ' + ent : '');
  };

  ELF.pages._dashSchool = function(root, isSuper){
    D.mount(root, {
      dash: isSuper ? 'super' : 'admin', accent: isSuper ? 'var(--blue-500)' : null,
      load: async () => { const [s, sys, pend] = await Promise.all([ELF.api.rpc('_dash_school', {}), isSuper ? ELF.api.rpc('_dash_system', {}).catch(() => null) : null, ELF.edits.pendingCount().catch(() => 0)]); return { s, sys, pend }; },
      build: ({ s, sys, pend }, again) => {
        const st = s.students || {}, g = s.grades || {}, a = s.assessments || {}, at = s.attendance || {}, f = s.finance || {}, q = s.quality || {}, term = s.term;
        const series = (at.series || []);
        const rate = at.present + at.absent > 0 ? (100 * at.present) / (at.present + at.absent) : null;
        const coll = f.expected > 0 ? (100 * f.collected) / f.expected : null;
        const marking = a.assessments ? Math.round(100 * (a.locked || 0) / a.assessments) : null;
        const classes = s.classes || [];

        const hero = D.hero({
          eyebrow: isSuper ? 'Super administrator' : 'Administrator',
          sub: (s.year ? s.year.name : 'No active year') + (term ? ` · ${term.name} · ${term.days_left > 0 ? term.days_left + ' days left' : 'ended ' + fmtDate(term.end)}` : ''),
          stats: [{ label: 'Learners', value: V.fmt(st.active) }, { label: 'Classes', value: V.fmt(classes.length) }, { label: 'Teachers', value: V.fmt(s.staff) }],
          actions: [D.refreshBtn(again)]
        });

        const alerts = [];
        if (isSuper && pend > 0) alerts.push(el('div', { class: 'dcall' }, icon('circle-exclamation'), el('span', {}, el('b', {}, pend + (pend === 1 ? ' change request is' : ' change requests are')), ' waiting for your decision.'), el('a', { href: '#/approvals' }, 'Review now →')));

        const kpis = el('div', { class: 'dgrid dgrid--4' },
          D.kpi({ label: 'Active learners', count: st.active, fmt: V.fmt, ic: 'user-graduate', note: `${V.fmt(st.girls)} girls · ${V.fmt(st.boys)} boys` + (st.joined_term ? ` · ${st.joined_term} joined this term` : '') }),
          D.kpi({ label: 'Average mark', count: g.average, fmt: v => V.fmt(v, 1) + '%', value: g.average == null ? '—' : null, ic: 'chart-line', note: g.learners ? `${V.pct(g.pass_rate)} at or above 50% · ${V.fmt(g.learners)} learners marked` : 'No marks entered yet', tone: g.average == null ? null : V.tone(g.average) === 'bad' ? 'bad' : null,
            spark: V.spark(classes.map(c => c.avg), { color: 'var(--d-accent)' }) }),
          D.kpi({ label: 'Attendance', count: rate, fmt: v => V.fmt(v, 1) + '%', value: rate == null ? '—' : null, ic: 'user-check', note: at.day ? `${V.fmt(at.present)} present · ${V.fmt(at.absent)} absent on ${fmtDate(at.day)}` : 'No register taken yet',
            spark: V.spark(series.map(x => x.rate), { color: 'var(--viz-3)' }) }),
          D.kpi({ label: 'Fees collected', count: coll, fmt: v => V.fmt(v, 1) + '%', value: coll == null ? '—' : null, ic: 'coins', note: f.expected ? `${V.rwf(f.collected, true)} of ${V.rwf(f.expected, true)}` + (f.today ? ` · ${V.rwf(f.today, true)} today` : '') : 'No fees set for this year' }));

        // class performance
        const perf = D.panel({ title: 'Class performance', sub: 'Average mark across this term\'s assessments', span: 2,
          body: classes.some(c => c.avg != null) ? V.hbars(classes.map(c => ({ label: c.name, sub: `${c.learners} learners`, value: c.avg })), { thresholds: [70, 50], max: 100 }) : D.empty('Marks will appear here once teachers enter them.', 'chart-column') });

        const bands = (g.bands || []).filter(b => b.n > 0 || true);
        const gradePanel = D.panel({ title: 'Grade distribution', sub: g.learners ? `${V.fmt(g.learners)} learners with marks` : 'No marks yet',
          body: g.learners ? el('div', { class: 'dpanel__split' }, V.donut(bands.map(b => ({ label: 'Grade ' + b.grade, value: b.n, color: GRADE_TONE(b.grade) })), { size: 150, thick: 18, center: { big: V.fmt(g.average, 0) + '%', small: 'average' } }),
            V.legend(bands.map(b => ({ label: b.grade, value: b.n, color: GRADE_TONE(b.grade), display: `${b.n}` })))) : D.empty('Grades appear once marks are in.', 'chart-pie') });

        const attPanel = D.panel({ title: 'Attendance, last 14 school days', sub: 'Share of learners present each day', span: 2,
          body: series.length > 1 ? V.area(series.map(x => ({ label: new Date(x.d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: x.rate, tip: `${fmtDate(x.d)}\n${x.present} present · ${x.absent} absent` })), { min: Math.max(0, Math.floor(Math.min(...series.map(x => x.rate ?? 100)) / 10) * 10 - 10), max: 100, unit: '%', fmt: v => V.fmt(v, 0), goal: 95, color: 'var(--viz-3)' }) : D.empty('Attendance appears once registers are taken.', 'user-check') });

        const wk = at.weekday || [];
        const weekPanel = D.panel({ title: 'Best and worst weekdays', sub: 'Attendance rate this term',
          body: wk.length ? el('div', { class: 'dheat' }, ...DAYS.map((d, i) => { const w = wk.find(x => x.dow === i + 1); return el('div', { style: `--v:${w && w.rate != null ? Math.max(w.rate - 60, 0) * 1.1 : 0}`, 'data-tip': w ? `${d}\n${w.rate}% present` : null }, el('b', {}, w && w.rate != null ? V.fmt(w.rate, 0) + '%' : '—'), el('span', {}, d)); })) : D.empty('No data yet.', 'calendar-week'),
          foot: (at.by_class || []).length ? (() => { const c = [...at.by_class].filter(x => x.rate != null).sort((x, y) => x.rate - y.rate)[0]; return c ? `Lowest class: ${c.name} at ${V.fmt(c.rate, 1)}%` : ''; })() : null });

        const fin = D.panel({ title: 'Fees by class', sub: 'Collected against expected this year', span: 2,
          body: classes.some(c => c.fee_expected > 0) ? V.stack(classes.filter(c => c.fee_expected > 0).map(c => ({ label: c.name, a: c.fee_paid, b: Math.max(c.fee_expected - c.fee_paid, 0), aLabel: 'Paid', bLabel: 'Outstanding', sub: `${V.rwf(c.fee_paid, true)} of ${V.rwf(c.fee_expected, true)}` })), { aTone: 'ok' }) : D.empty('No fees have been set for this year.', 'coins'),
          foot: f.waived ? `Waived: ${V.rwf(f.waived)} (not counted above)` : null });

        const marksPanel = D.panel({ title: 'Marks and assessments', sub: 'Share of this term\'s assessments that are locked',
          body: el('div', { class: 'dpanel__split' }, V.ring(marking, { size: 108, thick: 11, color: 'var(--d-accent)', sub: 'locked' }),
            el('div', { class: 'dchips', style: 'flex-direction:column;align-items:flex-start' },
              el('span', { class: 'dchip' }, icon('clipboard-list'), `${V.fmt(a.assessments)} assessments`),
              el('span', { class: 'dchip' }, icon('pen'), `${V.fmt(a.marks)} marks entered`),
              el('span', { class: 'dchip is-ok' }, icon('plus'), `${V.fmt(a.marks_today)} today`),
              el('span', { class: 'dchip' }, icon('calendar-plus'), `${V.fmt(a.this_week)} this week`))),
          foot: (a.by_type || []).map(t => `${t.type} ${t.n}`).join(' · ') });

        const top = D.panel({ title: 'Top learners', sub: 'Highest average this term', body: D.ranks((s.top || []).slice(0, 6).map(x => ({ name: x.name, sub: x.class, value: V.fmt(x.avg, 1) + '%', tone: 'good' })), { empty: 'No marks yet.' }) });
        const risk = D.panel({ title: 'Needs attention', sub: 'Lowest averages this term', body: D.ranks((s.risk || []).slice(0, 6).map(x => ({ name: x.name, sub: x.class + (x.phone ? ' · ' + x.phone : ''), value: V.fmt(x.avg, 1) + '%', tone: V.tone(x.avg) })), { empty: 'No marks yet.' }) });

        const issues = [['no_birth_date', 'without a date of birth', 'cake-candles'], ['no_guardian_phone', 'without a guardian phone', 'phone-slash'], ['no_class', 'not in a class', 'school-circle-xmark']].filter(([k]) => q[k] > 0);
        const quality = D.panel({ title: 'Records to complete', sub: q.active ? `Checked across ${V.fmt(q.active)} active learners` : '',
          body: issues.length ? el('div', { class: 'dchips' }, ...issues.map(([k, t, ic]) => el('span', { class: 'dchip is-warn' }, icon(ic), `${q[k]} ${t}`))) : el('div', { class: 'dchips' }, el('span', { class: 'dchip is-ok' }, icon('check'), 'Every learner record is complete')) });

        const feed = D.panel({ title: 'Recent activity', sub: 'Latest changes made in the system', span: 2,
          body: D.feed((s.feed || []).map(x => ({ ic: /approve|create|add/.test(x.action) ? 'plus' : /reject|delete/.test(x.action) ? 'xmark' : /lock/.test(x.action) ? 'lock' : /login/.test(x.action) ? 'right-to-bracket' : 'pen', tone: /reject|delete/.test(x.action) ? 'bad' : /approve|create/.test(x.action) ? 'ok' : 'info',
            title: auditTitle(x), sub: x.who + (x.detail && typeof x.detail === 'string' ? ' · ' + x.detail : ''), at: x.at }))) });

        let sysPanel = null;
        if (sys) {
          const ok = (sys.sync || []).every(r => r.status === 'ok');
          sysPanel = D.panel({ title: 'System health', sub: 'Visible to you only',
            body: el('div', { class: 'dchips' },
              el('span', { class: 'dchip' }, icon('users'), `${sys.users.active} accounts (${sys.users.teachers} teachers, ${sys.users.accountants} accountants, ${sys.users.admins} admins)`),
              el('span', { class: 'dchip' }, icon('right-to-bracket'), `${sys.signins_today} sign-ins today · ${sys.sessions} open`),
              el('span', { class: 'dchip' }, icon('fingerprint'), `${sys.devices} registered ${sys.devices === 1 ? 'device' : 'devices'}`),
              el('span', { class: 'dchip ' + (ok ? 'is-ok' : 'is-bad') }, icon(ok ? 'cloud-arrow-up' : 'cloud-bolt'), sys.sync && sys.sync.length ? `Parent portal: ${ok ? 'last runs fine' : 'a run failed'}` : 'Parent portal: no runs yet'),
              sys.last_full ? el('span', { class: 'dchip' }, icon('clock'), 'Full sync ' + D.ago(sys.last_full)) : null,
              el('span', { class: 'dchip' }, icon('toggle-on'), `${sys.flags_on} switches on`)),
            foot: pend > 0 ? `Oldest waiting request: ${D.ago(sys.oldest_edit)}` : null });
        }

        const quick = D.panel({ title: 'Quick actions', span: 3, body: D.quick(isSuper
          ? [{ page: 'approvals', label: 'Approvals', ic: 'circle-check' }, { page: 'students', label: 'Students', ic: 'user-graduate' }, { page: 'users-roles', label: 'Users & roles', ic: 'user-shield' }, { page: 'years-terms', label: 'Years & terms', ic: 'calendar-check' }, { page: 'classes-subjects', label: 'Classes & subjects', ic: 'layer-group' }, { page: 'finance-dashboard', label: 'Finance', ic: 'coins' }]
          : [{ page: 'students', label: 'Students', ic: 'user-graduate' }, { page: 'finance-dashboard', label: 'Finance', ic: 'coins' }, { page: 'timetable', label: 'Timetable', ic: 'clock' }, { page: 'report-cards', label: 'Report cards', ic: 'file-lines' }, { page: 'announcements', label: 'Announcements', ic: 'bullhorn' }]) });

        return [hero, ...alerts, kpis,
          el('div', { class: 'dgrid dgrid--3' }, perf, gradePanel, attPanel, weekPanel, fin, marksPanel, top, risk, quality, feed, sysPanel, quick)];
      }
    });
  };
})();
