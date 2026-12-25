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

  const num = v => Number(v || 0);
  const ago = d => d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'in ' + d + ' days';

  ELF.pages._dashSchool = function(root, isSuper){
    const G = ELF.greet;
    D.mount(root, {
      dash: isSuper ? 'super' : 'admin', accent: isSuper ? 'var(--blue-500)' : null,
      load: async () => {
        const [s, sys, pend, bd, adm] = await Promise.all([ELF.api.rpc('_dash_school', {}), isSuper ? ELF.api.rpc('_dash_system', {}).catch(() => null) : null, isSuper ? ELF.edits.pendingCount().catch(() => 0) : 0,
          ELF.api.rpc('_dash_birthdays', { p_days: 14 }).catch(() => []), isSuper ? null : ELF.api.rpc('_dash_admin', {}).catch(() => null)]);
        return { s, sys, pend, bd: bd || [], adm };
      },
      build: ({ s, sys, pend, bd, adm }, again) => {
        const st = s.students || {}, g = s.grades || {}, a = s.assessments || {}, at = s.attendance || {}, f = s.finance || {}, q = s.quality || {}, term = s.term;
        const series = (at.series || []), classes = s.classes || [], now = G.now(), schoolDay = now.wd >= 1 && now.wd <= 5;
        const rate = at.present + at.absent > 0 ? (100 * at.present) / (at.present + at.absent) : null;
        const coll = f.expected > 0 ? (100 * f.collected) / f.expected : null;
        const marking = a.assessments ? Math.round(100 * (a.locked || 0) / a.assessments) : null;
        const todayBd = bd.filter(x => x.days === 0);
        // the administrator's own numbers
        const ac = (adm && adm.classes) || [], missing = ac.filter(c => !c.att_taken && c.learners > 0), taken = ac.filter(c => c.att_taken).length;
        const expected = ac.reduce((n, c) => n + num(c.expected), 0), entered = ac.reduce((n, c) => n + num(c.entered), 0), markPct = expected ? Math.round(100 * entered / expected) : null;
        const confirmed = ac.filter(c => c.endterm_confirmed).length;

        // one sentence about what is going on: the most urgent first
        const msg = G.pick(isSuper
          ? [pend > 0 && `${pend} change request${pend === 1 ? ' is' : 's are'} waiting for your decision.`, sys && (sys.sync || []).some(r => r.status !== 'ok') && 'The last run to the parent portal failed. Open System health below.',
             ...G.termLines(term), todayBd.length && `${todayBd.length === 1 ? todayBd[0].name : todayBd.length + ' learners'} celebrate${todayBd.length === 1 ? 's' : ''} a birthday today.`]
          : [schoolDay && now.h >= 9 && missing.length > 0 && !(ELF.state.inHoliday && ELF.state.inHoliday()) && `${missing.length} register${missing.length === 1 ? ' has' : 's have'} not been taken yet today.`,
             ...G.termLines(term), term && term.days_left != null && term.days_left <= 14 && expected > entered && `${expected - entered} marks are still missing before the term ends.`,
             todayBd.length && `${todayBd.length === 1 ? todayBd[0].name : todayBd.length + ' learners'} celebrate${todayBd.length === 1 ? 's' : ''} a birthday today.`]);

        const hero = D.hero({
          eyebrow: isSuper ? 'Super administrator' : 'Administrator', ic: isSuper ? 'crown' : 'user-shield', message: msg,
          stats: isSuper ? [{ label: 'Learners', value: V.fmt(st.active) }, { label: 'Classes', value: V.fmt(classes.length) }, { label: 'Teachers', value: V.fmt(s.staff) }]
            : [{ label: 'Learners', value: V.fmt(st.active) }, { label: 'Registers today', value: ac.length ? `${taken}/${ac.length}` : '—' }, { label: 'Marks entered', value: markPct == null ? '—' : markPct + '%' }],
          refresh: again
        });
        const search = D.search();

        const alerts = [];
        if (isSuper && pend > 0) alerts.push(el('div', { class: 'dcall' }, icon('circle-exclamation'), el('span', {}, el('b', {}, pend + (pend === 1 ? ' change request is' : ' change requests are')), ' waiting for your decision.'), el('a', { href: '#/approvals' }, 'Review now →')));

        // cards: small at rest, each opens to show its detail and graph
        const wk = at.weekday || [], DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
        const weekdays = wk.length ? el('div', { class: 'dheat' }, ...DAYS.map((d, i) => { const w = wk.find(x => x.dow === i + 1); return el('div', { style: `--v:${w && w.rate != null ? Math.max(w.rate - 60, 0) * 1.1 : 0}`, 'data-tip': w ? `${d}\n${w.rate}% present` : null }, el('b', {}, w && w.rate != null ? V.fmt(w.rate, 0) + '%' : '—'), el('span', {}, d)); })) : null;
        const lowest = (at.by_class || []).filter(x => x.rate != null).sort((x, y) => x.rate - y.rate)[0];
        const kLearners = D.kpi({ label: 'Active learners', count: st.active, fmt: V.fmt, ic: 'user-graduate', accent: '#3b6fe0', note: `${V.fmt(st.girls)} girls · ${V.fmt(st.boys)} boys` + (st.joined_term ? ` · ${st.joined_term} joined this term` : ''),
          graph: V.spark(classes.map(c => c.learners), { color: '#3b6fe0' }), detail: el('span', { class: 'dchip' }, icon('school'), `${classes.length} classes`) });
        const kMark = D.kpi({ label: 'Average mark', count: g.average, fmt: v => V.fmt(v, 1) + '%', value: g.average == null ? '—' : null, ic: 'chart-line', accent: '#7a54d6', tone: g.average != null && V.tone(g.average) === 'bad' ? 'bad' : null,
          note: g.learners ? `${V.pct(g.pass_rate)} at or above 50% · ${V.fmt(g.learners)} learners marked` : 'No marks entered yet', graph: V.spark(classes.map(c => c.avg), { color: '#7a54d6' }) });
        const kAtt = D.kpi({ label: 'Attendance', count: rate, fmt: v => V.fmt(v, 1) + '%', value: rate == null ? '—' : null, ic: 'user-check', accent: '#14a37f',
          trend: series.length > 1 && series[series.length - 1].rate != null && series[series.length - 2].rate != null ? D.trend(series[series.length - 1].rate, series[series.length - 2].rate, { unit: 'pts', digits: 1 }) : null,
          note: at.day ? `${V.fmt(at.present)} present · ${V.fmt(at.absent)} absent on ${fmtDate(at.day)}` : 'No register taken yet', graph: V.spark(series.map(x => x.rate), { color: '#14a37f' }),
          detail: [weekdays ? el('p', { class: 'dkpi__cap' }, 'Attendance by weekday this term') : null, weekdays, lowest ? el('p', { class: 'dkpi__cap' }, `Lowest class: ${lowest.name} at ${V.fmt(lowest.rate, 1)}%`) : null] });
        const kFees = D.kpi({ label: 'Fees collected', count: coll, fmt: v => V.fmt(v, 1) + '%', value: coll == null ? '—' : null, ic: 'coins', accent: '#d98a1f',
          note: f.expected ? `${V.rwf(f.collected, true)} of ${V.rwf(f.expected, true)}` + (f.today ? ` · ${V.rwf(f.today, true)} today` : '') : 'No fees set for this year',
          graph: V.spark(classes.filter(c => c.fee_expected > 0).map(c => 100 * c.fee_paid / c.fee_expected), { color: '#d98a1f' }), detail: f.waived ? el('span', { class: 'dchip' }, icon('hand-holding-heart'), `Waived: ${V.rwf(f.waived, true)}`) : null });
        const kRegs = D.kpi({ label: 'Registers today', value: ac.length ? `${taken} of ${ac.length}` : '—', ic: 'clipboard-user', accent: '#14a37f', tone: missing.length && schoolDay && now.h >= 9 ? 'bad' : null,
          note: !schoolDay ? 'No school today.' : missing.length ? `${missing.length} not taken yet` : ac.length ? 'Every register is in' : 'No classes found', graph: V.spark(ac.map(c => c.att_taken ? 100 : 0), { color: '#14a37f' }),
          detail: missing.length ? el('div', { class: 'dchips' }, ...missing.slice(0, 8).map(c => el('span', { class: 'dchip is-warn' }, icon('triangle-exclamation'), c.name))) : null });
        const kMarking = D.kpi({ label: 'Marks entered', count: markPct, fmt: v => V.fmt(v, 0) + '%', value: markPct == null ? '—' : null, ic: 'pen-to-square', accent: '#7a54d6',
          note: expected ? `${V.fmt(entered)} of ${V.fmt(expected)} marks are in · ${V.fmt(a.locked || 0)} of ${V.fmt(a.assessments || 0)} assessments locked` : 'No assessments yet this term', graph: V.spark(ac.map(c => c.expected ? 100 * c.entered / c.expected : 0), { color: '#7a54d6' }) });
        const kConfirm = D.kpi({ label: 'Reports confirmed', value: ac.length ? `${confirmed} of ${ac.length}` : '—', ic: 'stamp', accent: '#c2457a', note: 'Classes whose End of term report cards are confirmed and locked', graph: V.spark(ac.map(c => c.endterm_confirmed ? 100 : 0), { color: '#c2457a' }) });
        const kpis = el('div', { class: 'dgrid dgrid--4 dkpis' }, ...(isSuper ? [kLearners, kMark, kAtt, kFees] : [kLearners, kRegs, kMarking, kFees]));

        // panels
        const perf = D.panel({ title: 'Class performance', sub: 'Average mark across this term\'s assessments', span: 2,
          body: classes.some(c => c.avg != null) ? V.hbars(classes.map(c => ({ label: c.name, sub: `${c.learners} learners`, value: c.avg })), { thresholds: [70, 50], max: 100 }) : D.empty('Marks will appear here once teachers enter them.', 'chart-column') });

        const bands = g.bands || [];
        const gradePanel = D.panel({ title: 'Grade distribution', sub: g.learners ? `${V.fmt(g.learners)} learners with marks` : 'No marks yet', cls: 'dgrade',
          body: g.learners ? el('div', { class: 'dgrade__body' }, V.donut(bands.map(b => ({ label: 'Grade ' + b.grade, value: b.n, color: GRADE_TONE(b.grade) })), { size: 176, thick: 20, center: { big: V.fmt(g.average, 0) + '%', small: 'average' } }),
            D.gradeKey(bands.map(b => ({ label: b.grade, value: b.n, color: GRADE_TONE(b.grade) })))) : D.empty('Grades appear once marks are in.', 'chart-pie') });

        const attPanel = D.panel({ title: 'Attendance, last 14 school days', sub: 'Share of learners present each day', span: 2,
          body: series.length > 1 ? V.area(series.map(x => ({ label: new Date(x.d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: x.rate, tip: `${fmtDate(x.d)}\n${x.present} present · ${x.absent} absent` })), { min: Math.max(0, Math.floor(Math.min(...series.map(x => x.rate ?? 100)) / 10) * 10 - 10), max: 100, unit: '%', fmt: v => V.fmt(v, 0), goal: 95, color: 'var(--viz-3)' }) : D.empty('Not enough registers yet.', 'chart-line') });

        const fin = D.panel({ title: 'Fees by class', sub: 'Collected against expected this year', span: 2,
          body: classes.some(c => c.fee_expected > 0) ? V.stack(classes.filter(c => c.fee_expected > 0).map(c => ({ label: c.name, a: c.fee_paid, b: Math.max(c.fee_expected - c.fee_paid, 0), aLabel: 'Paid', bLabel: 'Outstanding', sub: `${V.rwf(c.fee_paid, true)} of ${V.rwf(c.fee_expected, true)}` })), { aTone: 'ok' }) : D.empty('No fees have been set for this year.', 'coins'),
          foot: f.waived ? `Waived: ${V.rwf(f.waived)} (not counted above)` : null });

        const risk = D.panel({ title: 'Needs attention', sub: 'Lowest averages this term', body: D.ranks((s.risk || []).slice(0, 6).map(x => ({ name: x.name, sub: x.class + (x.phone ? ' · ' + x.phone : ''), value: V.fmt(x.avg, 1) + '%', tone: V.tone(x.avg) })), { empty: 'No marks yet.' }) });
        const bdays = D.panel({ title: 'Birthdays', sub: todayBd.length ? `${todayBd.length} today` : 'Today and the next 14 days', body: D.birthdays(bd), foot: bd.length > 8 ? `${bd.length - 8} more in the next 14 days` : null });

        const issues = [['no_birth_date', 'without a date of birth', 'cake-candles'], ['no_guardian_phone', 'without a guardian phone', 'phone-slash'], ['no_class', 'not in a class', 'school-circle-xmark']].filter(([k]) => q[k] > 0);
        const quality = D.panel({ title: 'Records to complete', sub: q.active ? `Checked across ${V.fmt(q.active)} active learners` : '',
          body: issues.length ? el('div', { class: 'dchips' }, ...issues.map(([k, t, ic]) => el('span', { class: 'dchip is-warn' }, icon(ic), `${q[k]} ${t}`))) : el('div', { class: 'dchips' }, el('span', { class: 'dchip is-ok' }, icon('check'), 'Every learner record is complete')) });

        // administrator only: who has done what today, and how far marking has got
        const regPanel = D.panel({ title: 'Registers today', sub: schoolDay ? G.date() : 'No school today', span: 2,
          body: !ac.length ? D.empty('No classes found for this year.', 'school') : el('ul', { class: 'dreg' }, ...ac.map(c => el('li', { class: c.att_taken ? 'is-ok' : (schoolDay ? 'is-miss' : '') },
            el('span', { class: 'dreg__ic' }, icon(c.att_taken ? 'circle-check' : schoolDay ? 'clock' : 'minus')),
            el('span', { class: 'dreg__who' }, el('b', {}, c.name), el('small', {}, c.teacher || 'No class teacher')),
            el('span', { class: 'dreg__v' }, c.att_taken ? `${c.att_present} present · ${c.att_absent} absent` : schoolDay ? 'Not taken yet' : '—')))) });
        const markPanel = D.panel({ title: 'Marking progress', sub: 'Marks entered against marks expected, this term', span: 2,
          body: ac.some(c => c.expected > 0) ? V.hbars(ac.filter(c => c.expected > 0).map(c => ({ label: c.name, sub: `${V.fmt(c.entered)} of ${V.fmt(c.expected)} marks · ${c.locked}/${c.assessments} locked`, value: Math.round(100 * c.entered / c.expected) })), { thresholds: [90, 60], max: 100 }) : D.empty('No assessments have been created this term.', 'pen-to-square'),
          foot: ac.length ? `End of term report cards confirmed: ${confirmed} of ${ac.length} classes` : null });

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
          ? [{ page: 'approvals', label: 'Approvals', ic: 'circle-check' }, { page: 'users-roles', label: 'Users & roles', ic: 'user-shield' }, { page: 'years-terms', label: 'Years & terms', ic: 'calendar-check' }, { page: 'classes-subjects', label: 'Classes & subjects', ic: 'layer-group' }, { page: 'interface-control', label: 'Interface control', ic: 'sliders' }, { page: 'backup', label: 'Backup', ic: 'database' }]
          : [{ page: 'students', label: 'Students', ic: 'user-graduate' }, { page: 'record-payment', label: 'Record payment', ic: 'hand-holding-dollar' }, { page: 'report-confirmation', label: 'Confirm reports', ic: 'stamp' }, { page: 'report-cards', label: 'Report cards', ic: 'file-lines' }, { page: 'announcements', label: 'Announcements', ic: 'bullhorn' }, { page: 'timetable', label: 'Timetable', ic: 'clock' }]) });

        return isSuper
          ? [hero, search, ...alerts, kpis, el('div', { class: 'dgrid dgrid--3' }, perf, gradePanel, attPanel, risk, fin, bdays, quality, feed, sysPanel, quick)]
          : [hero, search, kpis, el('div', { class: 'dgrid dgrid--3' }, regPanel, bdays, markPanel, gradePanel, perf, risk, fin, quality, quick)];
      }
    });
  };
})();
