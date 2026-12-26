// Students: list, profile, add / edit, transfer, remove.
// Every role opens this page, but the database decides what each role may see (full / own classes / contact only).
(function(){
  const { el, icon } = ELF.utils;
  const ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);

  let host = null, opt = null, res = null, listBox = null, busy = false, timer = null, token = 0;
  const F = { year: null, cls: '', status: 'Active', q: '', gender: '', sort: 'name', page: 0 };
  const SIZE = 25;
  const STATUS = [['Active', 'Active'], ['Transferred', 'Transferred'], ['Inactive', 'Inactive'], ['All', 'All']];
  const KIND = { Active: 'ok', Transferred: 'info', Inactive: 'warn' };
  const RELATIONS = ['Father', 'Mother', 'Guardian', 'Uncle', 'Aunt', 'Grandparent', 'Sibling', 'Other'];

  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const gLabel = g => g === 'F' ? 'Girl' : g === 'M' ? 'Boy' : '—';
  const dash = v => (v == null || v === '' ? '—' : v);
  const fmtDate = d => d ? ELF.utils.fmtDate ? ELF.utils.fmtDate(d) : d : '—';
  const phoneLink = p => p ? el('a', { href: 'tel:' + String(p).replace(/[^\d+]/g, ''), class: 'nowrap' }, p) : el('span', { class: 'faint' }, '—');
  const canEdit = () => !!(opt && opt.can_edit);
  const isSuper = () => ELF.perm && ELF.perm.isSuper && ELF.perm.isSuper();
  const yearLocked = () => !!(opt && opt.year && opt.year.locked);

  /* ───── loading ───── */
  async function loadOptions(){
    opt = await rpc('_students_options', { p_year: F.year });
  }
  async function loadList(){
    const my = ++token;
    const r = await rpc('_students_list', { p_year: F.year, p_class: F.cls ? Number(F.cls) : null, p_status: F.status, p_q: F.q || null, p_gender: F.gender || null,
      p_sort: F.sort, p_limit: SIZE, p_offset: F.page * SIZE });
    if (my !== token) return;
    res = r; drawList();
  }
  function reload(){ return loadList().catch(e => fail(e)); }
  function fail(e){ if (listBox) listBox.replaceChildren(ui.alert('bad', 'The list could not be loaded', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => reload() }, 'Try again')); }

  /* ───── page ───── */
  function drawPage(){
    const head = ELF.shell.pageHead({
      title: 'Students',
      sub: opt.view === 'teacher' ? 'The learners in your classes.' : opt.view === 'finance' ? 'Learners with their contact person, for fees.' : 'Everyone enrolled at the school.',
      actions: canEdit() ? el('button', { class: 'btn', onclick: () => editModal(null) }, icon('user-plus'), 'Add student') : null });
    // One search bar with a funnel; class, gender and sort live behind the funnel (the year is the one chosen in the sidebar).
    const openFilters = () => {
      const cls = ui.field({ label: 'Class', type: 'select', value: F.cls, options: [{ value: '', label: 'All classes' }, ...(opt.classes || []).map(c => ({ value: String(c.id), label: c.name }))] });
      const gen = ui.field({ label: 'Girls or boys', type: 'select', value: F.gender, options: [{ value: '', label: 'Girls and boys' }, { value: 'F', label: 'Girls' }, { value: 'M', label: 'Boys' }] });
      const sort = ui.field({ label: 'Sort by', type: 'select', value: F.sort, options: [{ value: 'name', label: 'Name' }, { value: 'class', label: 'Class' }, { value: 'code', label: 'Code' }, { value: 'newest', label: 'Newest first' }] });
      ui.modal({ title: 'Filters', body: el('div', { class: 'stack' }, cls.wrap, opt.view === 'finance' ? null : gen.wrap, sort.wrap),
        actions: [{ label: 'Clear', kind: 'ghost', onclick: () => { F.cls = ''; F.gender = ''; F.sort = 'name'; F.page = 0; drawPage(); reload(); } },
          { label: 'Show learners', kind: 'primary', onclick: () => { F.cls = cls.value(); F.gender = opt.view === 'finance' ? '' : gen.value(); F.sort = sort.value(); F.page = 0; drawPage(); reload(); } }] });
    };
    const search = ELF.uk.searchBar({ placeholder: opt.view === 'teacher' ? 'Search name or code' : 'Search name, code or phone', value: F.q, onFilter: openFilters,
      onInput: v => { clearTimeout(timer); timer = setTimeout(() => { F.q = v.trim(); F.page = 0; reload(); }, 300); } });
    const filters = el('div', { class: 'stu-filters' }, el('div', { class: 'stu-search' }, search));
    const chips = el('div', { class: 'stu-chips', id: 'stu-chips' });
    listBox = el('div', { class: 'stu-list' }, ui.skeleton(5));
    host.replaceChildren(head, el('div', { class: 'card' }, el('div', { class: 'card__body stu-top' }, filters, chips), listBox));
  }

  function drawList(){
    const chips = host.querySelector('#stu-chips'); if (!chips) return;
    const c = res.counts || {};
    const active = [];
    if (F.cls) { const k = (opt.classes || []).find(x => String(x.id) === String(F.cls)); if (k) active.push(k.name); }
    if (F.gender) active.push(F.gender === 'F' ? 'Girls' : 'Boys');
    chips.replaceChildren(...[...STATUS.map(([id, label]) => el('button', { type: 'button', class: 'chip' + (F.status === id ? ' is-on' : ''), onclick: () => { F.status = id; F.page = 0; reload(); } },
      label, el('span', { class: 'chip__n' }, String(c[id] ?? 0)))),
      opt.view !== 'finance' && F.status === 'Active' ? el('span', { class: 'stu-split faint small' }, `${c.girls || 0} ${c.girls === 1 ? 'girl' : 'girls'} · ${c.boys || 0} ${c.boys === 1 ? 'boy' : 'boys'}`) : null,
      active.length ? el('span', { class: 'stu-split small' }, icon('filter'), ' ' + active.join(' · ')) : null].filter(Boolean));

    const rows = res.rows || [];
    if (!rows.length) {
      listBox.replaceChildren(ui.empty({ icon: 'user-graduate', title: F.q || F.cls || F.gender ? 'No learner matches these filters' : 'No learners to show',
        text: F.q || F.cls || F.gender ? 'Try a different spelling, or clear a filter.' : (opt.view === 'teacher' ? 'No class is assigned to you for this year yet. Ask the school office.' : 'Nothing here for this year and status.'),
        action: (F.q || F.cls || F.gender) ? el('button', { class: 'btn btn--soft', onclick: () => { F.q = ''; F.cls = ''; F.gender = ''; F.page = 0; drawPage(); reload(); } }, 'Clear filters') : null }));
      return;
    }
    const full = opt.view === 'full', fin = opt.view === 'finance';
    const th = (t, cls) => el('th', { class: cls || '' }, t);
    const table = el('table', { class: 'table table--click table--cards' },
      el('thead', {}, el('tr', {}, th('Learner'), th('Class'), fin ? null : th('Gender'), fin ? null : th('Age', 'num'), th('Parent / guardian'), th('Status'))),
      el('tbody', {}, rows.map(r => el('tr', { tabindex: 0, onclick: () => profile(r.id), onkeydown: e => { if (e.key === 'Enter') profile(r.id); } },
        el('td', { 'data-k': 'who' }, el('div', { class: 'stu-id' }, el('span', { class: 'avatar avatar--sm' }, initials(r.name)), el('div', {}, el('b', {}, r.name), el('div', { class: 'faint small' }, r.code)))),
        el('td', { 'data-k': 'class', 'data-label': 'Class' }, dash(r.class_name)),
        fin ? null : el('td', { 'data-k': 'gender', 'data-label': 'Gender' }, gLabel(r.gender)),
        fin ? null : el('td', { class: 'num', 'data-k': 'age', 'data-label': 'Age' }, r.age == null ? '—' : String(r.age)),
        el('td', { 'data-k': 'guardian', 'data-label': 'Parent' }, el('div', {}, dash(r.guardian_name)), el('div', { class: 'small' }, phoneLink(r.guardian_phone))),
        el('td', { 'data-k': 'status' }, ui.badge(r.status, KIND[r.status]))))));
    const total = res.total || 0, from = F.page * SIZE + 1, to = Math.min(total, (F.page + 1) * SIZE);
    const pager = el('div', { class: 'stu-pager' }, el('span', { class: 'faint small' }, total ? `Showing ${from}–${to} of ${total}` : ''),
      el('div', { class: 'row' },
        ELF.uk.nextButton({ back: true, small: true, label: 'Back', disabled: F.page === 0, onClick: () => { F.page--; reload(); } }),
        ELF.uk.nextButton({ small: true, label: 'Next', disabled: to >= total, onClick: () => { F.page++; reload(); } })));
    listBox.replaceChildren(el('div', { class: 'table-wrap' }, table), pager);
    void full;
  }

  /* ───── profile ───── */
  async function profile(id){
    let d;
    try { d = await rpc('_student_get', { p_id: id, p_year: F.year }); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; }
    const s = d.student, full = d.view === 'full';
    const body = el('div', { class: 'stu-prof' });
    let tab = 'profile';
    const kv = (k, v) => el('div', { class: 'kv' }, el('div', { class: 'kv__k' }, k), el('div', { class: 'kv__v' }, v == null || v === '' ? '—' : v));
    function addr(){ return [s.address, s.village, s.cell, s.sector, s.district, s.province].filter(Boolean).join(', '); }
    function draw(){
      const tabs = [{ id: 'profile', label: 'Profile' }, { id: 'family', label: 'Parents' + (d.guardians.length ? '' : ''), count: d.guardians.length }];
      if (d.siblings && d.view !== 'teacher') tabs.push({ id: 'sib', label: 'Brothers & sisters', count: d.siblings.length });
      if (full) tabs.push({ id: 'hist', label: 'Class history' });
      const head = el('div', { class: 'stu-head' }, el('span', { class: 'avatar' }, initials(s.name)),
        el('div', {}, el('h3', {}, s.name), el('div', { class: 'faint' }, s.code + ' · ' + dash(s.class_name))), ui.badge(s.status, KIND[s.status]));
      let content;
      if (tab === 'profile') {
        content = el('div', { class: 'kvgrid' }, d.view !== 'finance' ? kv('Gender', gLabel(s.gender)) : null, d.view !== 'finance' ? kv('Age', s.age == null ? null : s.age + ' years') : null,
          full ? kv('Date of birth', fmtDate(s.date_of_birth)) : null, full ? kv('Birthplace', s.birthplace) : null, full ? kv('Nationality', s.nationality) : null, full ? kv('SDMS code', s.sdms_code) : null,
          full ? kv('Medical insurance', s.medical_insurance) : null, full ? kv('Previous school', s.previous_school) : null, full ? kv('Address', addr()) : null,
          full ? kv('Enrolled', fmtDate(s.enrollment_date)) : null,
          s.status === 'Transferred' && full ? kv('Transferred to', [s.transfer_destination, s.transfer_notes].filter(Boolean).join(' · ')) : null, full ? kv('Notes', s.notes) : null);
      } else if (tab === 'family') {
        content = d.guardians.length ? el('div', { class: 'stack' }, d.guardians.map(g => el('div', { class: 'guard' },
          el('div', { class: 'guard__top' }, el('b', {}, [g.first_name, g.last_name].filter(Boolean).join(' ')), ui.badge(g.relation, 'info'), g.is_primary ? ui.badge('Main contact', 'ok') : null,
            g.shared_with > 0 ? el('span', { class: 'faint small' }, `also parent of ${g.shared_with} other learner${g.shared_with > 1 ? 's' : ''}`) : null),
          el('div', { class: 'kvgrid' }, kv('Phone', phoneLink(g.phone)), full ? kv('Email', g.email) : null, full ? kv('National ID', g.national_id) : null, full ? kv('Occupation', g.occupation) : null))))
          : ui.empty({ icon: 'people-roof', title: 'No parent recorded', text: canEdit() ? 'Edit the learner to add a parent or guardian.' : 'The school office can add one.' });
      } else if (tab === 'sib') {
        content = d.siblings.length ? el('div', { class: 'stack' }, d.siblings.map(x => el('div', { class: 'guard guard--click', onclick: () => { api.close(); profile(x.id); } },
          el('div', { class: 'stu-id' }, el('span', { class: 'avatar avatar--sm' }, initials(x.name)), el('div', {}, el('b', {}, x.name), el('div', { class: 'faint small' }, x.code + ' · ' + dash(x.class_name))), ui.badge(x.status, KIND[x.status])))))
          : ui.empty({ icon: 'children', title: 'No brothers or sisters at the school', text: 'They appear when two learners share a parent or a family.' });
      } else {
        content = d.history.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Year'), el('th', {}, 'Class'), el('th', {}, 'Status'), el('th', {}, 'Since'))),
          el('tbody', {}, d.history.map(h => el('tr', {}, el('td', {}, h.year), el('td', {}, dash(h.class_name)), el('td', {}, h.status), el('td', {}, fmtDate(h.enrolled_on)))))))
          : ui.empty({ icon: 'clock-rotate-left', title: 'No class history yet' });
      }
      body.replaceChildren(head, ui.tabs(tabs, tab, t => { tab = t; draw(); }), el('div', { class: 'stu-tab' }, content));
    }
    draw();
    const actions = [{ label: 'Close', kind: 'ghost' }];
    if (d.can_edit) {
      if (isSuper()) actions.unshift({ label: 'Remove', kind: 'danger', close: false, onclick: () => removeStudent(s, api) });
      if (s.status === 'Active') actions.unshift({ label: 'Transfer or deactivate', kind: 'soft', close: false, onclick: () => statusModal(s, api) });
      else actions.unshift({ label: 'Make active again', kind: 'soft', close: false, onclick: e => setStatus(s, 'Active', null, null, api, e.currentTarget) });
      actions.unshift({ label: 'Edit', onclick: () => { api.close(); editModal(id); }, close: false });
    }
    const api = ui.modal({ title: 'Student', body, actions, wide: true });
  }

  /* ───── status and removal ───── */
  async function setStatus(s, status, dest, note, api, btn){
    const r = await ui.act(btn, () => rpc('_student_set_status', { p_id: s.id, p_status: status, p_destination: dest, p_note: note }), status === 'Active' ? s.name + ' is active again.' : s.name + ' is now ' + status + '.');
    if (r) { if (api) api.close(); await loadOptions(); drawPage(); reload(); }
    return !!r;
  }
  function statusModal(s, parent){
    const kind = ui.field({ label: 'What happened?', type: 'select', value: 'Transferred', options: [{ value: 'Transferred', label: 'Transferred to another school' }, { value: 'Inactive', label: 'Left, or not coming back' }] });
    const dest = ui.field({ label: 'New school', placeholder: 'Name of the school', hint: 'Only for a transfer.' });
    const note = ui.field({ label: 'Note', type: 'textarea', rows: 2, placeholder: 'Optional' });
    const toggle = () => { dest.wrap.style.display = kind.value() === 'Transferred' ? '' : 'none'; }; kind.input.addEventListener('change', toggle); toggle();
    ui.modal({ title: 'Transfer or deactivate ' + s.name, body: el('div', { class: 'stack' }, ui.alert('info', 'Nothing is deleted', 'Marks, fees and history stay. You can make the learner active again at any time.'), kind.wrap, dest.wrap, note.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Confirm', close: false, onclick: async (e, api) => {
        const ok = await setStatus(s, kind.value(), kind.value() === 'Transferred' ? dest.value() : null, note.value(), api, e.currentTarget); if (ok && parent) parent.close(); return false; } }] });
  }
  async function removeStudent(s, parent){
    const why = ui.field({ label: 'Reason', type: 'textarea', rows: 2, placeholder: 'For example: entered twice by mistake' });
    ui.modal({ title: 'Remove ' + s.name + '?', body: el('div', { class: 'stack' }, ui.alert('warn', 'This hides the learner everywhere', 'Use it only for a record made by mistake. For a learner who left, use Transfer or deactivate. The removal is written to the audit log.'), why.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Remove learner', kind: 'danger', close: false, onclick: async (e, api) => {
        if (!why.value().trim()) { ui.toast('Write a reason first.', 'warn'); return false; }
        const r = await ui.act(e.currentTarget, () => rpc('_student_remove', { p_id: s.id, p_reason: why.value().trim() }), s.name + ' was removed.');
        if (r) { api.close(); if (parent) parent.close(); reload(); } return false; } }] });
  }

  /* ───── add / edit ───── */
  async function editModal(id){
    let d = null;
    if (id) { try { d = await rpc('_student_get', { p_id: id, p_year: F.year }); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; } }
    const s = d ? d.student : {};
    const fld = (key, label, o = {}) => ({ key, ...ui.field({ label, value: s[key] == null ? '' : s[key], ...o }) });
    const first = fld('first_name', 'First name'), last = fld('last_name', 'Last name');
    const gender = fld('gender', 'Gender', { type: 'select', options: [{ value: '', label: 'Choose…' }, { value: 'F', label: 'Girl' }, { value: 'M', label: 'Boy' }] });
    const dob = fld('date_of_birth', 'Date of birth', { type: 'date' });
    const birthplace = fld('birthplace', 'Birthplace'), nat = fld('nationality', 'Nationality', { placeholder: 'Rwandan' });
    const sdms = fld('sdms_code', 'SDMS code', { hint: 'Government learner number (12 digits).' }), ins = fld('medical_insurance', 'Medical insurance', { placeholder: 'e.g. Mutuelle' });
    const prev = fld('previous_school', 'Previous school');
    const cls = ui.field({ label: 'Class in ' + (opt.year ? opt.year.name : 'this year'), type: 'select', value: s.class_id || '', options: [{ value: '', label: yearLocked() ? 'Year is closed' : 'Choose…' }, ...(opt.classes || []).map(c => ({ value: c.id, label: c.name }))], disabled: yearLocked() });
    const enr = fld('enrollment_date', 'Joined the school', { type: 'date' });
    const prov = fld('province', 'Province'), dist = fld('district', 'District'), sect = fld('sector', 'Sector'), cell = fld('cell', 'Cell'), vill = fld('village', 'Village'), addr = fld('address', 'Street or house');
    const notes = fld('notes', 'Notes', { type: 'textarea', rows: 2 });

    // parents
    let guards = (d ? d.guardians : []).map(g => ({ ...g }));
    let linkTo = null;
    const gBox = el('div', { class: 'stack' }), linkBox = el('div', { class: 'stack' });
    function guardCard(g, i){
      const rel = ui.field({ label: 'Relation', type: 'select', value: g.relation || 'Guardian', options: RELATIONS.map(x => ({ value: x, label: x })) });
      const fn = ui.field({ label: 'First name', value: g.first_name || '' }), ln = ui.field({ label: 'Last name', value: g.last_name || '' });
      const ph = ui.field({ label: 'Phone', value: g.phone || '', placeholder: '07…' }), em = ui.field({ label: 'Email', type: 'email', value: g.email || '' });
      const nid = ui.field({ label: 'National ID', value: g.national_id || '' }), oc = ui.field({ label: 'Occupation', value: g.occupation || '' });
      const main = ui.field({ label: 'Main contact', type: 'switch', value: !!g.is_primary });
      const sync = () => { Object.assign(g, { relation: rel.value(), first_name: fn.value(), last_name: ln.value(), phone: ph.value(), email: em.value(), national_id: nid.value(), occupation: oc.value(), is_primary: main.value() }); };
      [rel, fn, ln, ph, em, nid, oc].forEach(f => f.input.addEventListener('input', sync)); main.input.addEventListener('change', () => { guards.forEach(x => { if (x !== g) x.is_primary = false; }); sync(); drawGuards(); });
      g._sync = sync;
      return el('div', { class: 'guard' },
        el('div', { class: 'guard__top' }, el('b', {}, 'Parent or guardian ' + (i + 1)), g.shared_with > 0 ? ui.badge('Shared with ' + g.shared_with + ' other learner' + (g.shared_with > 1 ? 's' : ''), 'info') : null,
          el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { guards.splice(i, 1); drawGuards(); } }, icon('trash'), 'Remove')),
        g.shared_with > 0 ? el('div', { class: 'faint small' }, 'Correcting this person here corrects every brother and sister who shares them.') : null,
        el('div', { class: 'grid grid--2' }, rel.wrap, main.wrap, fn.wrap, ln.wrap, ph.wrap, em.wrap, nid.wrap, oc.wrap));
    }
    function drawGuards(){
      guards.forEach(g => g._sync && g._sync());
      gBox.replaceChildren(...guards.map(guardCard), el('button', { class: 'btn btn--soft btn--sm', type: 'button', onclick: () => { guards.push({ relation: guards.some(g => g.relation === 'Father') ? 'Mother' : 'Father', is_primary: !guards.length }); drawGuards(); } }, icon('plus'), 'Add parent or guardian'));
    }
    drawGuards();
    // share a brother's or sister's family
    if (!id) {
      const q = el('input', { class: 'input', type: 'search', placeholder: 'Search a brother or sister by name, code or parent phone', autocomplete: 'off' });
      const out = el('div', { class: 'stack' }); let t = null;
      q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => {
        if (q.value.trim().length < 2) { out.replaceChildren(); return; }
        try { const found = await rpc('_student_find_family', { p_q: q.value.trim() });
          out.replaceChildren(...(found.length ? found.map(f => el('button', { type: 'button', class: 'guard guard--click', onclick: () => takeFamily(f) },
            el('b', {}, f.name), el('span', { class: 'faint small' }, ' ' + f.code + ' · ' + dash(f.class_name)), el('div', { class: 'faint small' }, (f.guardians || []).map(g => g.relation + ': ' + [g.first_name, g.last_name].filter(Boolean).join(' ')).join('  ·  ')))) : [el('div', { class: 'faint small' }, 'Nobody found.')]));
        } catch (e) { out.replaceChildren(el('div', { class: 'field__error' }, ui.errText(e))); } }, 300); });
      function takeFamily(f){
        linkTo = f; guards = (f.guardians || []).map(g => ({ ...g })); ['address', 'province', 'district', 'sector', 'cell', 'village'].forEach(k => { const x = { address: addr, province: prov, district: dist, sector: sect, cell, village: vill }[k]; if (x && !x.value()) x.input.value = f[k] || ''; });
        if (!last.value()) last.input.value = String(f.name || '').split(' ')[0];
        drawGuards(); linkBox.replaceChildren(ui.alert('ok', 'Same family as ' + f.name, 'The parents below are shared with them. Correcting a parent later corrects both learners.'),
          el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { linkTo = null; guards = []; drawGuards(); linkBox.replaceChildren(searchPart); } }, 'Not the same family'));
      }
      var searchPart = el('div', { class: 'stack' }, el('div', { class: 'faint small' }, 'Is a brother or sister already at the school? Pick them to share the same parents.'), q, out);
      linkBox.replaceChildren(searchPart);
    }

    const sec = (t, ...c) => el('section', { class: 'stu-sec' }, el('h4', {}, t), ...c);
    const body = el('div', { class: 'stack' },
      d ? null : linkBox,
      sec('Learner', el('div', { class: 'grid grid--2' }, first.wrap, last.wrap, gender.wrap, dob.wrap, birthplace.wrap, nat.wrap, sdms.wrap, ins.wrap, cls.wrap, enr.wrap)),
      sec('Parents and guardians', gBox),
      sec('Address', el('div', { class: 'grid grid--2' }, prov.wrap, dist.wrap, sect.wrap, cell.wrap, vill.wrap, addr.wrap)),
      sec('School records', el('div', { class: 'grid grid--2' }, prev.wrap), notes.wrap));

    async function save(btn, force){
      guards.forEach(g => g._sync && g._sync());
      const p = { year_id: (opt.year && opt.year.id) || null, class_id: yearLocked() ? null : (cls.value() ? Number(cls.value()) : null), link_student_id: linkTo ? linkTo.id : null, force_duplicate: !!force,
        guardians: guards.map(g => ({ id: g.id || null, relation: g.relation, first_name: g.first_name, last_name: g.last_name, national_id: g.national_id, phone: g.phone, email: g.email, occupation: g.occupation, is_primary: !!g.is_primary })) };
      [first, last, gender, dob, birthplace, nat, sdms, ins, prev, enr, prov, dist, sect, cell, vill, addr, notes].forEach(f => { p[f.key] = f.value(); });
      try {
        const r = await ui.busy(btn, () => rpc('_student_save', { p_id: id, p }));
        ui.toast(id ? 'Changes saved.' : `${p.first_name} ${p.last_name} was added as ${r.code}.`, 'ok'); return r;
      } catch (e) {
        if (/^DUPLICATE/.test(e.message || '')) {
          const again = await ui.confirm({ title: 'Possible duplicate', message: 'A learner with this name and date of birth already exists. Is this a different child (for example twins)?', confirmLabel: 'Yes, add anyway' });
          return again ? save(btn, true) : null;
        }
        ui.toast((e.message || '').replace(/^[A-Z_]+:\s*/, '') || ui.errText(e), 'bad'); return null;
      }
    }
    ui.modal({ title: id ? 'Edit ' + s.name : 'Add student', body, wide: true,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: id ? 'Save changes' : 'Add student', close: false, onclick: async (e, api) => { const r = await save(e.currentTarget, false); if (r) { api.close(); await loadOptions(); drawPage(); reload(); } return false; } }] });
  }

  ELF.pages.students = {
    async render(root){
      host = root; clearTimeout(timer);
      if (ELF.handoff && ELF.handoff.q) { F.q = ELF.handoff.q; F.cls = ''; F.gender = ''; F.page = 0; F.status = 'All'; ELF.handoff = null; }   // opened from the dashboard search
      host.replaceChildren(ui.skeleton(6));
      try {
        await loadOptions(); drawPage(); await loadList();
      } catch (e) { host.replaceChildren(ui.alert('bad', 'Students could not be opened', ui.errText(e)), el('button', { class: 'btn btn--soft', onclick: () => ELF.pages.students.render(root) }, 'Try again')); }
    }
  };
})();
