// Interface control: which pages each role may open. The super administrator is never locked out.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const ROLES = [['admin', 'Administrator'], ['teacher', 'Teacher'], ['accountant', 'Accountant']];
  let host = null, flags = null, top = null;
  const off = (key, role) => flags.some(f => f.key === key && f.role === role && f.enabled === false);

  async function load(){
    try { put(host, D.skeleton()); flags = await rpc('_flags_get', {}); draw(); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(){
    const seen = new Set();   // the holiday menu adds its own groups; a page is listed once
    const groups = ELF.registry.groups.concat(ELF.registry.menuFor('super_admin', true, false).filter(g => g.id === 'holiday-academics' || g.id === 'holiday-setup'), ELF.registry.menuFor('super_admin', false, true).filter(g => g.id === 'second-sitting'))
      .map(g => ({ g, pages: g.pages.filter(p => p.status === 'ready' && p.roles.some(r => r !== 'super_admin') && p.id !== 'dashboard' && p.id !== 'help-center' && !seen.has(p.id) && seen.add(p.id)) })).filter(x => x.pages.length);
    top = el('div', { class: 'ic-top' }); tops();
    put(host, ELF.shell.pageHead({ title: 'Interface control', sub: 'Switch pages on or off for each role. Changes apply the next time each person signs in.' }), top,
      el('div', { class: 'card md-wrap ic-wrap' }, table(groups)));
  }
  function tops(){
    const hidden = ROLES.map(([r]) => flags.filter(f => f.role === r && f.enabled === false).length);
    put(top, ROLES.map(([r, label], i) => el('div', { class: 'card ic-role' }, el('b', {}, label), el('small', {}, hidden[i] ? `${hidden[i]} page${hidden[i] === 1 ? '' : 's'} switched off` : 'Everything on'),
      hidden[i] ? el('button', { class: 'btn btn--ghost btn--sm', onclick: async () => { if (await ui.confirm({ title: `Switch everything back on for ${label.toLowerCase()}s?`, message: 'The default menu is restored.', confirmLabel: 'Restore' }) && await ui.act(null, () => rpc('_flags_reset', { p_role: r }), 'Restored.') != null) load(); } }, 'Restore all') : null)));
  }
  function table(groups){
    const body = [];
    groups.forEach(({ g, pages }) => {
      body.push(el('tr', { class: 'ic-group' }, el('td', { colspan: 4 }, g.title)));
      pages.forEach(p => {
        const cells = ROLES.map(([r]) => p.roles.includes(r) ? el('td', { class: 'md-col' }, sw(p.id, r, p.title)) : el('td', { class: 'md-col ic-na', title: 'Not part of this role menu' }, '—'));
        body.push(el('tr', { 'data-page': p.id }, el('td', { class: 'md-sticky md-name' }, p.title), ...cells));
      });
    });
    return el('table', { class: 'md-table ic-table' }, el('thead', {}, el('tr', {}, el('th', { class: 'md-sticky' }, 'Page'), ...ROLES.map(([, l]) => el('th', { class: 'md-col' }, l)))), el('tbody', {}, ...body));
  }
  function sw(key, role, title){
    const b = el('button', { type: 'button', class: 'ic-sw' + (off(key, role) ? '' : ' is-on'), role: 'switch', 'aria-checked': String(!off(key, role)), 'aria-label': `${title} for ${role}` }, el('i', {}));
    b.onclick = async () => {
      const on = !(b.getAttribute('aria-checked') === 'true'); b.disabled = true;
      const r = await ui.act(null, () => rpc('_flag_set', { p_key: key, p_role: role, p_enabled: on ? null : false }), null); b.disabled = false; if (r == null) return;
      flags = flags.filter(f => !(f.key === key && f.role === role)); if (!on) flags.push({ key, role, enabled: false });
      tops(); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); ui.toast(`${title} is ${on ? 'on' : 'off'} for ${role === 'admin' ? 'administrators' : role + 's'}.`, 'ok');
    };
    return b;
  }
  ELF.pages['interface-control'] = { render(root){ host = root; load(); } };
})();
