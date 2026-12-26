// Families: guardians, children and the money of one family together. Administrators change; the accountant looks.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const rwf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
  const put = (node, ...kids) => node.replaceChildren(...kids.filter(k => k != null && k !== false));
  const tel = n => n ? el('a', { href: 'tel:' + String(n).replace(/[^\d+]/g, ''), class: 'fb-tel' }, icon('phone'), n) : null;
  const gname = g => [g.first_name || g.name, g.last_name].filter(Boolean).join(' ');
  const ONLY = [['all', 'All'], ['owing', 'Owing'], ['many', '2 or more children'], ['no_phone', 'No phone number']];
  const PAGE = 40;
  const F = { q: '', only: 'all' };
  let host = null, data = null, rows = [], listHost = null, timer = null, token = 0;

  // ───────── list ─────────
  const call = off => rpc('_families_list', { p_q: F.q || null, p_only: F.only, p_limit: PAGE, p_offset: off });
  async function loadList(){ const my = ++token; if (!data) put(host, D.skeleton()); const d = await call(0); if (my !== token) return; data = d; rows = d.rows.slice(); drawList(); }
  const bal = b => el('span', { class: 'fm-bal ' + (b > 0 ? 'is-owe' : b < 0 ? 'is-credit' : '') }, b > 0 ? rwf(b) + ' owed' : b < 0 ? rwf(-b) + ' ahead' : 'Paid up');
  function card(r){
    return el('article', { class: 'card fm-card', tabindex: 0, onclick: e => { if (!e.target.closest('a')) openFamily(r.id); }, onkeydown: e => { if (e.key === 'Enter') openFamily(r.id); } }, el('div', { class: 'card__body' },
      el('div', { class: 'fm-top' }, el('div', {}, el('b', {}, r.name), el('small', {}, [r.family_code, r.place].filter(Boolean).join(' · '))), bal(r.balance)),
      el('div', { class: 'fm-meta' }, el('span', {}, icon('child'), `${r.children} child${r.children === 1 ? '' : 'ren'}`), r.no_phone ? el('span', { class: 'fm-warn' }, icon('phone-slash'), 'no phone number') : null),
      el('div', { class: 'fm-guards' }, r.guardians.map(g => el('div', {}, el('span', {}, g.name || '—'), tel(g.phone))))));
  }
  function more(){ return rows.length < data.rows.length + 0 || false; }
  function drawRows(){
    const total = data.totals.families;
    put(listHost, rows.length ? el('div', { class: 'fm-grid' }, rows.map(card)) : ui.empty({ icon: 'people-roof', title: 'No family found', text: 'Change the search or the filter above.' }),
      el('div', { class: 'fb-foot' }, el('span', { class: 'faint small' }, rows.length ? `Showing ${rows.length} of ${total}` : ''),
        rows.length < total ? ELF.uk.nextButton({ small: true, label: 'Show more', onClick: async e => { e.currentTarget.disabled = true; try { const d = await call(rows.length); rows = rows.concat(d.rows); drawRows(); } catch (x) { ui.toast(ui.errText(x), 'bad'); } } }) : null));
  }
  function drawList(){
    const t = data.totals;
    const chips = el('div', { class: 'fb-chips stu-chips', role: 'group', 'aria-label': 'Show' }, ONLY.map(([k, l]) => el('button', { type: 'button', class: 'chip' + (F.only === k ? ' is-on' : ''), onclick: () => { F.only = k; loadList(); } }, l)));
    const search = el('input', { type: 'search', class: 'input fb-search', placeholder: 'Family, parent, phone, child or code', 'aria-label': 'Search families', value: F.q });
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { F.q = search.value.trim(); loadList(); }, 350); };
    listHost = el('div', { class: 'fb-list' });
    put(host, ELF.shell.pageHead({ title: 'Families', sub: 'Parents and guardians, with their children and what they owe together.' }),
      el('div', { class: 'dgrid dgrid--4' }, D.kpi({ label: 'Families', value: rwf(t.families), ic: 'people-roof', note: 'with at least one child' }), D.kpi({ label: 'Children', value: rwf(t.children), ic: 'child', note: 'active' }),
        D.kpi({ label: 'Owing', value: rwf(t.owing), ic: 'triangle-exclamation', tone: t.owing ? 'bad' : 'good', note: `${rwf(t.owed)} RWF` }), D.kpi({ label: 'No phone number', value: rwf(t.no_phone), ic: 'phone-slash', tone: t.no_phone ? 'warn' : 'good', note: 'cannot be called' })),
      el('div', { class: 'card fb-card' }, el('div', { class: 'card__body' }, el('div', { class: 'fb-bar' }, chips, search), listHost)));
    drawRows();
  }

  // ───────── one family ─────────
  async function openFamily(id){
    put(host, D.skeleton());
    try { const d = await rpc('_family_get', { p_id: id }); drawFamily(d); }
    catch (e) { put(host, D.failed(e, () => openFamily(id))); }
  }
  function drawFamily(d){
    const f = d.family, t = d.totals, b = t.due - t.paid, edit = d.can_edit;
    const place = [f.village, f.cell, f.sector, f.district, f.province].filter(Boolean).join(', ');
    const kids = d.children.map(c => el('div', { class: 'fm-row' }, el('div', {}, el('b', {}, c.name), el('small', {}, `${c.code} · ${c.class_name || 'not in a class'}${c.status !== 'Active' ? ' · ' + c.status.toLowerCase() : ''}`)), bal(c.balance)));
    const guards = d.guardians.map(g => {
      const rel = g.children.map(c => { const k = d.children.find(x => x.id === c.student_id); return k ? `${c.relation}${c.is_primary ? ' (main contact)' : ''} of ${k.name.split(' ').slice(-1)[0]}` : null; }).filter(Boolean);
      return el('div', { class: 'card fm-g' + (g.is_active ? '' : ' is-off') }, el('div', { class: 'card__body' },
        el('div', { class: 'fm-top' }, el('div', {}, el('b', {}, gname(g)), el('small', {}, rel.join(' · ') || 'Not linked to a child')), edit ? el('button', { class: 'btn btn--ghost btn--sm', onclick: () => guardianForm(d, g) }, icon('pen'), 'Edit') : null),
        el('div', { class: 'fm-contact' }, tel(g.phone), tel(g.phone2), g.email ? el('a', { href: 'mailto:' + g.email, class: 'fb-tel' }, icon('envelope'), g.email) : null),
        g.occupation || g.national_id ? el('p', { class: 'faint small' }, [g.occupation, g.national_id && 'ID ' + g.national_id].filter(Boolean).join(' · ')) : null,
        g.is_active ? null : el('p', { class: 'faint small' }, 'Not active')));
    });
    put(host, ELF.shell.pageHead({ title: f.name || 'Family', sub: f.code || '', actions: [el('button', { class: 'btn btn--ghost', onclick: () => { loadList().catch(() => {}); } }, icon('arrow-left'), 'All families')] }),
      el('div', { class: 'dgrid dgrid--3' }, D.kpi({ label: 'Billed', value: rwf(t.due), ic: 'file-invoice', note: `RWF · ${d.year.name}` }), D.kpi({ label: 'Paid', value: rwf(t.paid), ic: 'hand-holding-dollar', note: 'RWF' }),
        D.kpi({ label: b < 0 ? 'Paid ahead' : 'Still owed', value: rwf(Math.abs(b)), ic: 'scale-balanced', tone: b > 0 ? 'bad' : 'good', note: 'RWF, all children together' })),
      el('div', { class: 'fm-cols' },
        el('section', {}, el('h3', { class: 'fm-h' }, 'Children'), el('div', { class: 'card' }, el('div', { class: 'card__body fm-list' }, kids.length ? kids : el('p', { class: 'faint' }, 'No children linked.')))),
        el('section', {}, el('div', { class: 'fm-hh' }, el('h3', { class: 'fm-h' }, 'Parents and guardians'), edit ? el('button', { class: 'btn btn--soft btn--sm', onclick: () => guardianForm(d, null) }, icon('plus'), 'Add guardian') : null), el('div', { class: 'fm-gs' }, guards.length ? guards : el('p', { class: 'faint' }, 'No guardian recorded.')),
          el('div', { class: 'fm-hh' }, el('h3', { class: 'fm-h' }, 'Where they live'), edit ? el('button', { class: 'btn btn--ghost btn--sm', onclick: () => familyForm(d) }, icon('pen'), 'Edit') : null),
          el('div', { class: 'card' }, el('div', { class: 'card__body' }, el('p', {}, place || 'No address recorded.'), f.address ? el('p', { class: 'faint small' }, f.address) : null, f.notes ? el('p', { class: 'faint small' }, 'Note: ' + f.notes) : null)))));
  }
  function familyForm(d){
    const f = d.family; const F2 = {};
    const mk = (k, label, type) => (F2[k] = ui.field({ label, type: type || 'text', value: f[k] || '' }));
    const body = el('div', { class: 'stack' }, mk('name', 'Family name').wrap, el('div', { class: 'fm-two' }, mk('province', 'Province').wrap, mk('district', 'District').wrap), el('div', { class: 'fm-two' }, mk('sector', 'Sector').wrap, mk('cell', 'Cell').wrap), mk('village', 'Village').wrap, mk('address', 'Address or landmark').wrap, mk('notes', 'Note for the office', 'textarea').wrap);
    ui.modal({ title: 'Family details', body, wide: true, actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => {
      const p = {}; Object.keys(F2).forEach(k => { p[k] = F2[k].value(); });
      const r = await ui.act(e.currentTarget, () => rpc('_family_save', { p_id: f.id, p }), 'Saved.'); if (r) { api.close(); openFamily(f.id); } return false; } }] });
  }
  function guardianForm(d, g){
    const isNew = !g; const G = g || {}; const F2 = {};
    const mk = (k, label, type, hint) => (F2[k] = ui.field({ label, type: type || 'text', value: G[k] || '', hint }));
    const kids = isNew ? d.children.map(c => { const cb = el('input', { type: 'checkbox', checked: true }); const rel = el('input', { type: 'text', class: 'input', value: 'Guardian', 'aria-label': 'Relation to ' + c.name }); return { c, cb, rel, node: el('div', { class: 'fm-link' }, el('label', {}, cb, ' ', c.name), rel) }; }) : [];
    const body = el('div', { class: 'stack' }, el('div', { class: 'fm-two' }, mk('first_name', 'First name').wrap, mk('last_name', 'Last name').wrap), el('div', { class: 'fm-two' }, mk('phone', 'Phone').wrap, mk('phone2', 'Second phone').wrap),
      mk('email', 'Email').wrap, el('div', { class: 'fm-two' }, mk('occupation', 'Occupation').wrap, mk('national_id', 'National ID').wrap),
      isNew ? el('div', {}, el('b', {}, 'Which children is this guardian for?'), ...kids.map(k => k.node)) : el('div', { class: 'fm-links' }, el('b', {}, 'Main contact and relation'), ...g.children.map(c => { const k = d.children.find(x => x.id === c.student_id); if (!k) return null; const rel = el('input', { type: 'text', class: 'input', value: c.relation || 'Guardian' }); const main = el('input', { type: 'checkbox', checked: !!c.is_primary });
        const save = el('button', { type: 'button', class: 'btn btn--soft btn--sm', onclick: e => ui.act(e.currentTarget, () => rpc('_guardian_link', { p_guardian: g.id, p_student: c.student_id, p_relation: rel.value, p_primary: main.checked, p_remove: false }), 'Saved.') }, 'Save link');
        const del = el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: async e => { if (await ui.confirm({ title: 'Remove this link?', message: `${gname(g)} will no longer be a guardian of ${k.name}.`, confirmLabel: 'Remove', danger: true })) { const r = await ui.act(e.currentTarget, () => rpc('_guardian_link', { p_guardian: g.id, p_student: c.student_id, p_relation: null, p_primary: false, p_remove: true }), 'Removed.'); if (r) { openFamily(d.family.id); } } } }, 'Remove');
        return el('div', { class: 'fm-link' }, el('span', {}, k.name), rel, el('label', {}, main, ' main contact'), save, del); })),
      !isNew ? el('label', { class: 'rp-switch' }, (F2.active = { input: el('input', { type: 'checkbox', checked: g.is_active }) }).input, el('span', {}, 'Still active')) : null);
    ui.modal({ title: isNew ? 'Add a guardian' : 'Edit ' + gname(g), body, wide: true, actions: [{ label: 'Close', kind: 'ghost', onclick: () => { if (!isNew) openFamily(d.family.id); } }, { label: isNew ? 'Add guardian' : 'Save details', kind: 'primary', close: false, onclick: async (e, api) => {
      const p = { first_name: F2.first_name.value(), last_name: F2.last_name.value(), phone: F2.phone.value(), phone2: F2.phone2.value(), email: F2.email.value(), occupation: F2.occupation.value(), national_id: F2.national_id.value() };
      if (isNew) { p.family_id = d.family.id; p.children = kids.filter(k => k.cb.checked).map(k => ({ student_id: k.c.id, relation: k.rel.value })); } else { p.is_active = F2.active.input.checked; }
      const r = await ui.act(e.currentTarget, () => rpc('_guardian_save', { p_id: isNew ? null : g.id, p }), isNew ? 'Guardian added.' : 'Saved.'); if (r) { api.close(); openFamily(d.family.id); } return false; } }] });
  }

  ELF.pages['families'] = { async render(root){ host = root; data = null; rows = []; if (ELF.handoff && ELF.handoff.q) { F.q = ELF.handoff.q; F.only = 'all'; ELF.handoff = null; } try { await loadList(); } catch (e) { put(host, D.failed(e, () => ELF.pages['families'].render(root))); } } };
})();
