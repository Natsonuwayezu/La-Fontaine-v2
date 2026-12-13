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

  St.reset = function(){ St.user = null; St.settings = {}; St.data = {}; };
})();
