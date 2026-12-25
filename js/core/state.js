// What the app knows after sign-in. Reference data is loaded once and kept in IndexedDB.
(function(){
  const St = ELF.state = { user: null, settings: {}, data: {}, publicSettings: {} };
  const D = () => ELF.config.defaults;

  const setting = (k, d) => (St.settings[k] ?? St.publicSettings[k] ?? d);
  St.schoolName = () => setting('school_name', D().schoolName);
  St.motto      = () => setting('school_motto', D().motto);
  St.tagline    = () => setting('school_tagline', D().tagline);
  St.location   = () => setting('school_location', D().location);
  St.idleMinutes = () => Math.max(5, Number(setting('session_idle_minutes', D().idleMinutes)) || D().idleMinutes);

  St.activeYear = () => (St.data.years || []).find(y => y.is_active) || null;
  St.activeTerm = () => {
    const y = St.activeYear(); const terms = (St.data.terms || []).filter(t => !y || t.year_id === y.id);
    return terms.find(t => t.status === 'active') || null;
  };
  St.termLabel = () => { const t = St.activeTerm(), y = St.activeYear(); return t && y ? `${y.name} · ${t.name}` : (y ? y.name : 'No active term'); };

  /* ───── the period the person is looking at (the sidebar's year and term pickers) ─────
     By default it follows the calendar: the active year, and the term whose dates include today. The choice lasts for this
     browser tab only, and signing out forgets it. The server still decides what may be changed in a year or term. */
  const ymd = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  St.today = ymd;
  St.termsOf = yearId => (St.data.terms || []).filter(t => t.year_id === yearId).sort((a, b) => a.term_number - b.term_number);
  St.termByDate = function(yearId){
    const ts = St.termsOf(yearId), td = ymd();
    return ts.find(t => t.start_date && t.end_date && t.start_date <= td && td <= t.end_date)
        || ts.find(t => t.status === 'active')
        || ts.filter(t => t.start_date && t.start_date <= td).pop()
        || ts[0] || null;
  };
  // Where the school is today, from the dates alone: inside a term, or on holiday between two terms.
  // It looks across years, so the end of Term 3 rolls into the next year's Term 1 as soon as that year has dates.
  const DAYMS = 86400000, dayNum = d => Math.floor(Date.parse(d + 'T00:00:00Z') / DAYMS);
  St.period = function(){
    const td = ymd(), t0 = dayNum(td);
    const all = (St.data.terms || []).filter(t => t.start_date && t.end_date).slice().sort((a, b) => a.start_date < b.start_date ? -1 : 1);
    const yName = t => { const y = (St.data.years || []).find(x => x.id === t.year_id); return y ? y.name : ''; };
    const inside = all.find(t => t.start_date <= td && td <= t.end_date);
    if (inside) {
      const s0 = dayNum(inside.start_date), e0 = dayNum(inside.end_date), mid = inside.midterm_date;
      return { mode: 'term', term: inside, year_id: inside.year_id, pct: Math.max(0, Math.min(100, Math.round((t0 - s0) / Math.max(1, e0 - s0) * 100))),
        daysLeft: Math.max(0, e0 - t0 + 1), phase: mid && td <= mid ? 'pre' : 'post', label: mid && td <= mid ? 'Pre-Midterm' : 'Post-Midterm',
        key: 'T' + inside.id + ':' + (mid && td <= mid ? 'pre' : 'post') };
    }
    const prev = all.filter(t => t.end_date < td).pop(), next = all.find(t => t.start_date > td);
    if (prev || next) {
      const pe = prev ? dayNum(prev.end_date) : null, ns = next ? dayNum(next.start_date) : null;
      const pct = prev && next ? Math.max(0, Math.min(100, Math.round((t0 - pe) / Math.max(1, ns - pe) * 100))) : (next ? 0 : 100);
      return { mode: 'holiday', prev, next, year_id: (prev || next).year_id, pct, daysLeft: next ? Math.max(0, ns - t0) : null, phase: 'holiday', label: 'Holiday',
        text: next ? 'Back for ' + next.name + (next.year_id !== (prev || next).year_id ? ' ' + yName(next) : '') : 'After ' + prev.name, key: 'H' + (prev ? prev.id : 0) + ':' + (next ? next.id : 0) };
    }
    return { mode: 'none', pct: 0, daysLeft: null, phase: 'upcoming', label: 'No dates yet', key: 'N' };
  };
  St.view = { year: null, term: null, mode: null, hol: null };
  St.viewYear = () => (St.data.years || []).find(y => y.id === St.view.year) || St.activeYear() || (St.data.years || []).slice(-1)[0] || null;
  St.viewTerm = function(){
    const y = St.viewYear(); if (!y) return null;
    return St.termsOf(y.id).find(t => t.id === St.view.term) || St.termByDate(y.id);
  };
  St.viewIds = () => { const y = St.viewYear(), t = St.viewTerm(); return { year: y ? y.id : null, term: t ? t.id : null }; };
  /* ───── holiday mode ─────
     A holiday period is "the holidays after Term N", named by that term. By default the calendar decides: on holiday the school is in
     holiday mode for the term that just ended. The person can step into any holiday, or back into term mode to see the finished term. */
  St.holName = t => t ? 'Term ' + t.term_number + ' Holidays' : '';
  St.holShort = t => t ? 'T' + t.term_number + ' Holidays' : '';   // closed selector: short; the dropdown shows holName
  St.holAfterCalendar = () => { const p = St.period(); return p.mode === 'holiday' && p.prev ? p.prev.id : null; };
  St.holAfter = function(){
    const v = St.view;
    if (v.mode === 'term') return null;
    if (v.mode === 'holiday' && v.hol) return v.hol;
    return St.holAfterCalendar();
  };
  St.inHoliday = () => St.holAfter() != null;
  St.holTerm = () => { const id = St.holAfter(); return id ? (St.data.terms || []).find(t => t.id === id) || null : null; };
  // from, to and today's progress of a holiday, from the term dates alone
  St.holInfo = function(afterId){
    const terms = (St.data.terms || []).filter(t => t.start_date && t.end_date).slice().sort((a, b) => a.start_date < b.start_date ? -1 : 1);
    const t = terms.find(x => x.id === afterId); if (!t) return null;
    const next = terms.find(x => x.start_date > t.end_date), td = ymd(), t0 = dayNum(td), s0 = dayNum(t.end_date) + 1, e0 = next ? dayNum(next.start_date) - 1 : null;
    const from = new Date((s0) * DAYMS).toISOString().slice(0, 10), to = e0 != null ? new Date(e0 * DAYMS).toISOString().slice(0, 10) : null;
    const phase = t0 < s0 ? 'upcoming' : (e0 != null && t0 > e0 ? 'complete' : 'holiday');
    const pct = phase === 'upcoming' ? 0 : phase === 'complete' || e0 == null ? (e0 == null ? 0 : 100) : Math.max(0, Math.min(100, Math.round((t0 - s0) / Math.max(1, e0 - s0 + 1) * 100)));
    return { after: t.id, term: t, year_id: t.year_id, name: St.holName(t), from, to, phase, pct, daysLeft: phase === 'holiday' && e0 != null ? Math.max(0, e0 - t0 + 1) : null, next };
  };
  St.viewingOther = () => {
    if (St.inHoliday()) return St.holAfter() !== St.holAfterCalendar();
    const y = St.viewYear(), t = St.viewTerm(), ay = St.activeYear(), at = ay ? St.termByDate(ay.id) : null;
    const per = St.period();   // on holiday, the finished term is the period that is "current" in term mode
    if (per.mode === 'holiday' && per.prev) return !(t && t.id === per.prev.id);
    return !!(y && ay && (y.id !== ay.id || (t && at && t.id !== at.id)));
  };
  const saveView = () => { try { sessionStorage.setItem('elf.view', JSON.stringify({ u: St.user && St.user.id, y: St.view.year, t: St.view.term, m: St.view.mode, h: St.view.hol })); } catch (e) {} };
  St.setView = function(yearId, termId){ St.view = { year: yearId, term: termId, mode: 'term', hol: null }; saveView(); };
  St.setHoliday = function(afterId){
    const t = (St.data.terms || []).find(x => x.id === afterId); if (!t) return;
    St.view = { year: t.year_id, term: t.id, mode: 'holiday', hol: afterId }; saveView();
  };
  St.setTermMode = function(){
    const t = St.holTerm(); St.view = { year: t ? t.year_id : St.view.year, term: t ? t.id : St.view.term, mode: 'term', hol: null }; saveView();
  };
  St.resetView = function(){ St.view = { year: null, term: null, mode: null, hol: null }; try { sessionStorage.removeItem('elf.view'); } catch (e) {} };
  St.restoreView = function(){
    try {
      const v = JSON.parse(sessionStorage.getItem('elf.view') || 'null');
      if (v && St.user && v.u === St.user.id && (St.data.years || []).some(y => y.id === v.y)) St.view = { year: v.y, term: v.t, mode: v.m || null, hol: v.h || null };
    } catch (e) {}
  };
  // Pages that offer their own term picker start on the term chosen in the sidebar when it is in their list.
  St.pickTerm = function(terms){
    const v = St.viewTerm(); const hit = v && (terms || []).find(t => t.id === v.id);
    return hit || (terms || []).find(t => t.status === 'active') || (terms || [])[(terms || []).length - 1];
  };

  // before sign-in: only rows marked public are readable
  St.loadPublicSettings = async function(){
    try {
      const rows = await ELF.api.select('_settings', 'select=key,value&is_public=eq.true');
      St.publicSettings = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
    } catch { /* defaults are used */ }
  };

  const toMap = rows => Object.fromEntries((rows || []).map(r => [r.key, r.value]));
  const q = (t, extra = '') => ELF.api.select(t, 'select=*' + extra);

  // Each step is named, so a failure can be reported honestly.
  St.STEPS = [
    { id: 'session',  label: 'Confirming your session',      run: async () => { const r = await ELF.auth.whoami(); if (!r.ok) throw new Error('Your session has ended. Please sign in again.'); St.user = r.user; } },
    { id: 'settings', label: 'School settings',              run: async d => { d.settings = toMap(await q('_settings')); } },
    { id: 'calendar', label: 'Years and terms',              run: async d => { d.years = await q('_years', '&order=name.asc'); d.terms = await q('_terms', '&order=year_id.asc,term_number.asc'); } },
    { id: 'classes',  label: 'Classes',                      run: async d => { d.classes = await q('_classes', '&order=id.asc'); d.class_years = await q('_class_years'); } },
    { id: 'subjects', label: 'Subjects and report profiles', run: async d => { d.subjects = await q('_subjects', '&order=id.asc'); d.subject_profiles = await q('_subject_profiles'); } },
    { id: 'grading',  label: 'Grading scale',                run: async d => { d.grading = await q('_grading_scale'); } },
    { id: 'access',   label: 'Your permissions',             run: async d => { d.flags = await q('_feature_flags'); d.users = await q('_users', '&order=name.asc'); } }
  ];

  // onStep(index, 'run'|'done'|'fail', error?)  -> resolves when everything is loaded
  St.loadAll = async function(onStep){
    const snap = await ELF.store.db.get('snapshot');
    const ageMin = snap ? (Date.now() - snap.loadedAt) / 60000 : Infinity;
    let fresh = null;
    for (let i = 0; i < St.STEPS.length; i++) {
      const s = St.STEPS[i]; onStep(i, 'run');
      try {
        if (s.id === 'session') await s.run({});
        else if (snap && snap.userId === St.user.id && ageMin < ELF.config.cacheMinutes) { /* reuse cached data */ }
        else { fresh = fresh || {}; await s.run(fresh); }
      } catch (e) { onStep(i, 'fail', e); throw Object.assign(e, { stepIndex: i }); }
      onStep(i, 'done');
    }
    if (fresh) { St.data = { ...fresh }; St.settings = fresh.settings || {}; delete St.data.settings;
      await ELF.store.db.set('snapshot', { userId: St.user.id, loadedAt: Date.now(), data: St.data, settings: St.settings }); }
    else { St.data = snap.data; St.settings = snap.settings; }
    // not cached: what the system does by itself (term-end notices, holiday and second-sitting registration), then whether the second sitting is open
    try { await ELF.api.rpc('_housekeeping', {}); } catch (e) { /* never blocks sign-in */ }
    try { St.ss = await ELF.api.rpc('_ss_status', {}); } catch (e) { St.ss = { active: false }; }
  };

  // reload some of the loaded groups after a change (ids are step ids: 'settings','calendar','classes','subjects','grading','access')
  St.refresh = async function(...ids){
    const d = {};
    for (const id of ids) { const s = St.STEPS.find(x => x.id === id); if (s) await s.run(d); }
    if (d.settings) { St.settings = d.settings; delete d.settings; }
    Object.assign(St.data, d);
    const snap = await ELF.store.db.get('snapshot');
    await ELF.store.db.set('snapshot', { userId: St.user.id, loadedAt: snap ? snap.loadedAt : Date.now(), data: St.data, settings: St.settings });
  };

  St.ss = { active: false };
  St.reset = function(){ St.user = null; St.settings = {}; St.data = {}; St.resetView(); };
})();
