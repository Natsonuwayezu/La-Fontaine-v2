// The frame around every page: sidebar, top bar, user menu, idle timer.
(function(){
  const { el, icon, $, $$, initials, roleLabel } = ELF.utils;
  const Sh = ELF.shell = {};

  Sh.setTheme = function(t){ document.documentElement.setAttribute('data-theme', t); ELF.store.pref.set('theme', t); const b = $('#btn-theme i'); if (b) b.className = 'fa-solid fa-' + (t === 'dark' ? 'sun' : 'moon'); };
  Sh.theme = () => document.documentElement.getAttribute('data-theme') || 'light';

  const openSet = () => { try { return new Set(JSON.parse(ELF.store.pref.get('navopen', '[]'))); } catch { return new Set(); } };
  const saveOpen = s => ELF.store.pref.set('navopen', JSON.stringify([...s]));

  // The super administrator can look at any role's menu ("View menu as"), to design pages for that person. Only the sidebar changes, never what the database allows.
  const PREVIEW = ['admin', 'teacher', 'accountant'];
  Sh.menuRole = () => {
    const role = ELF.state.user && ELF.state.user.role;
    if (role !== 'super_admin') return role;
    let v = null; try { v = sessionStorage.getItem('elf.menuas'); } catch {}
    return PREVIEW.includes(v) ? v : 'super_admin';
  };
  Sh.previewing = () => Sh.menuRole() !== (ELF.state.user && ELF.state.user.role);
  Sh.setMenuAs = role => { try { role && role !== 'super_admin' ? sessionStorage.setItem('elf.menuas', role) : sessionStorage.removeItem('elf.menuas'); } catch {} Sh.refreshNav(); };

  function visiblePages(g){
    const sup = ELF.perm.isSuper();
    return g.pages.filter(pg => pg.status === 'ready' ? ELF.perm.canSee(pg) : sup);
  }

  function buildNav(){
    const open = openSet(); const nav = el('nav', { class: 'side__nav', 'aria-label': 'Main menu' });
    for (const g of ELF.registry.menuFor(Sh.menuRole())) {
      const pages = visiblePages(g); if (!pages.length) continue;
      const single = g.id === 'overview';
      const grp = el('div', { class: 'nav-group' + (open.has(g.id) || single ? ' is-open' : ''), 'data-group': g.id });
      if (!single) grp.appendChild(el('button', { class: 'nav-group__btn', 'aria-expanded': open.has(g.id) ? 'true' : 'false', onclick: () => {
        grp.classList.toggle('is-open'); const o = openSet(); grp.classList.contains('is-open') ? o.add(g.id) : o.delete(g.id); saveOpen(o); } },
        icon(g.icon), g.title.toUpperCase(), icon('chevron-right', 'chev')));
      const items = el('div', { class: 'nav-group__items' });
      for (const pg of pages) {
        const soon = pg.status !== 'ready';
        items.appendChild(el('a', { class: 'nav-item' + (soon ? ' is-soon' : ''), href: '#/' + pg.id, 'data-page': pg.id, onclick: () => closeDrawer() },
          icon(pg.icon), pg.title, soon ? el('span', { class: 'tag' }, pg.status === 'draft' ? 'draft' : 'soon') : null));
      }
      grp.appendChild(items); nav.appendChild(grp);
    }
    return nav;
  }

  Sh.refreshNav = function(){
    const old = $('.side__nav'); if (!old) return;
    old.replaceWith(buildNav());
    const chip = $('.side__preview'); if (chip) chip.remove();
    if (Sh.previewing()) $('.side__brand').insertAdjacentElement('afterend', el('div', { class: 'side__preview' }, icon('eye'),
      el('span', {}, 'Viewing the ', el('b', {}, roleLabel(Sh.menuRole())), ' menu'), el('button', { type: 'button', onclick: () => Sh.setMenuAs('super_admin') }, 'Exit')));
    const cur = (location.hash || '').replace(/^#\//, '').split(/[/?]/)[0]; if (cur) Sh.setActive(cur);
  };

  function closeDrawer(){ $('.app') && $('.app').classList.remove('app--nav-open'); }

  Sh.mount = function(){
    const u = ELF.state.user, S = ELF.state;
    const side = el('aside', { class: 'app__side' }, el('div', { class: 'side' },
      el('div', { class: 'side__brand' }, ELF.ui.logo('side__logo'), el('div', { class: 'side__name' }, S.schoolName(), el('small', {}, S.location()))),
      buildNav(),
      el('div', { class: 'side__foot' },
        el('span', { class: 'avatar avatar--sm' }, initials(u.name)),
        el('div', { class: 'side__who' }, el('b', {}, u.name), el('small', {}, roleLabel(u.role) + (ELF.config.env === 'test' ? ' · TEST' : ''))),
        el('button', { class: 'side__out', title: 'Sign out', 'aria-label': 'Sign out', onclick: () => ELF.auth.logout() }, icon('right-from-bracket')))));

    const term = el('div', { class: 'top__term', title: 'Active term' }, icon('calendar-check'), el('span', {}, S.termLabel()));
    const menu = () => {
      closeMenu();
      const m = el('div', { class: 'menu', id: 'user-menu' },
        el('div', { class: 'menu__head' }, el('b', {}, u.name), el('small', {}, roleLabel(u.role) + (u.username ? ' · ' + u.username : ''))),
        el('button', { onclick: () => { closeMenu(); Sh.changePassword(); } }, icon('key'), 'Change password'),
        u.role === 'super_admin' ? el('button', { onclick: () => { closeMenu(); ELF.devices.open(u.id, u.name, true); } }, icon('fingerprint'), 'My devices') : null,
        u.role === 'super_admin' ? el('div', { class: 'menu__sect' }, el('small', {}, 'View menu as'),
          ...[['admin', 'user-tie'], ['teacher', 'chalkboard-user'], ['accountant', 'coins']].map(([r, ic]) => el('button', { class: Sh.menuRole() === r ? 'is-on' : '', onclick: () => { closeMenu(); Sh.setMenuAs(r); } }, icon(ic), roleLabel(r))),
          Sh.previewing() ? el('button', { onclick: () => { closeMenu(); Sh.setMenuAs('super_admin'); } }, icon('rotate-left'), 'My own menu') : null) : null,
        el('button', { onclick: () => { Sh.setTheme(Sh.theme() === 'dark' ? 'light' : 'dark'); closeMenu(); } }, icon('circle-half-stroke'), 'Switch theme'),
        el('button', { class: 'danger', onclick: () => { closeMenu(); ELF.auth.logout(); } }, icon('right-from-bracket'), 'Sign out'));
      document.body.appendChild(m);
      setTimeout(() => document.addEventListener('click', outside), 0);
    };
    const outside = e => { if (!e.target.closest('#user-menu') && !e.target.closest('.top__user')) closeMenu(); };
    function closeMenu(){ const m = $('#user-menu'); if (m) m.remove(); document.removeEventListener('click', outside); }

    const top = el('header', { class: 'app__top' }, el('div', { class: 'top' },
      el('button', { class: 'top__btn top__burger', 'aria-label': 'Open menu', onclick: () => $('.app').classList.toggle('app--nav-open') }, icon('bars')),
      el('div', { class: 'top__brand' }, ELF.ui.logo('side__logo'), el('span', {}, S.schoolName())),
      term, ELF.config.env === 'test' ? el('span', { class: 'top__env' }, 'TEST DATABASE') : null,
      el('span', { class: 'spacer' }),
      el('button', { class: 'top__btn', id: 'btn-theme', 'aria-label': 'Switch theme', onclick: () => Sh.setTheme(Sh.theme() === 'dark' ? 'light' : 'dark') }, icon(Sh.theme() === 'dark' ? 'sun' : 'moon')),
      el('button', { class: 'top__btn top__bell', id: 'btn-bell', 'aria-label': 'Notifications', title: 'Notifications', onclick: () => { location.hash = '#/notifications'; } }, icon('bell'), el('span', { class: 'top__badge', id: 'bell-badge', hidden: true })),
      el('button', { class: 'top__user', 'aria-haspopup': 'menu', onclick: menu }, el('span', { class: 'avatar' }, initials(u.name)),
        el('span', { class: 'top__who' }, el('b', {}, u.name), el('small', {}, roleLabel(u.role))), icon('chevron-down'))));

    const app = el('div', { class: 'app' }, side, top, el('main', { class: 'app__main', id: 'page-root' }), el('div', { class: 'app__scrim', onclick: closeDrawer }));
    $('#app').replaceChildren(app);
    if (Sh.previewing()) Sh.refreshNav();
    Sh.startIdle();
    try { if (ELF.bell && ELF.bell.start) ELF.bell.start(); } catch (e) { console.warn('[bell]', e); }
  };

  Sh.refreshTerm = function(){ const n = $('.top__term span'); if (n) n.textContent = ELF.state.termLabel(); };

  Sh.setActive = function(id){
    $$('.nav-item.is-active').forEach(n => n.classList.remove('is-active'));
    const a = $(`.nav-item[data-page="${id}"]`);
    if (a) { a.classList.add('is-active'); const g = a.closest('.nav-group'); if (g) g.classList.add('is-open'); }
  };

  Sh.pageHead = ({ title, sub, actions }) => el('div', { class: 'page__head' },
    el('div', {}, el('h1', { class: 'page__title' }, title), sub ? el('p', { class: 'page__sub' }, sub) : null),
    actions ? el('div', { class: 'page__actions' }, actions) : null);

  Sh.changePassword = function(){
    const cur = el('input', { class: 'input', type: 'password', autocomplete: 'current-password', id: 'pw-cur' });
    const n1 = el('input', { class: 'input', type: 'password', autocomplete: 'new-password', id: 'pw-new' });
    const n2 = el('input', { class: 'input', type: 'password', autocomplete: 'new-password', id: 'pw-new2' });
    const msg = el('div', { class: 'field__error', id: 'pw-msg' });
    const body = el('div', {}, el('div', { class: 'field' }, el('label', { for: 'pw-cur' }, 'Current password'), cur),
      el('div', { class: 'field' }, el('label', { for: 'pw-new' }, 'New password'), n1, el('span', { class: 'field__hint' }, 'At least 8 characters.')),
      el('div', { class: 'field' }, el('label', { for: 'pw-new2' }, 'Repeat new password'), n2), msg);
    ELF.ui.modal({ title: 'Change password', body, actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Save password', close: false, onclick: async (e, m) => {
      msg.textContent = '';
      if (n1.value.length < 8) { msg.textContent = 'The new password needs at least 8 characters.'; return false; }
      if (n1.value !== n2.value) { msg.textContent = 'The two new passwords do not match.'; return false; }
      try { const r = await ELF.ui.busy(e.currentTarget, () => ELF.auth.changePassword(cur.value, n1.value));
        if (!r.ok) { msg.textContent = r.error || 'That did not work.'; return false; }
        m.close(); ELF.ui.toast('Your password was changed.', 'ok'); } catch (x) { msg.textContent = x.message; return false; }
      return false; } }] });
  };

  /* ───── idle sign-out (client side) ───── */
  let idleTimer = null, pingTimer = null, last = Date.now(), warned = null, acts = [];
  Sh.startIdle = function(){
    Sh.stopIdle(); last = Date.now();
    const bump = () => { last = Date.now(); if (warned) { warned.close(); warned = null; } };
    ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(ev => { const f = ELF.utils.debounce(bump, 400); window.addEventListener(ev, f, { passive: true }); acts.push([ev, f]); });
    const limit = () => ELF.state.idleMinutes() * 60000;
    idleTimer = setInterval(() => {
      const left = limit() - (Date.now() - last);
      if (left <= 0) { const m = ELF.state.idleMinutes(); ELF.auth.logout(`You were signed out after ${m} minutes without activity.`); }
      else if (left <= 60000 && !warned) warned = ELF.ui.toast('You will be signed out in a minute because nothing happened.', 'warn', { sticky: true, title: 'Still there?', action: { label: 'Stay signed in', run: bump } });
    }, 10000);
    pingTimer = setInterval(async () => { try { const r = await ELF.auth.whoami(); if (!r.ok) ELF.auth.logout('Your session ended. Please sign in again.'); } catch {} }, 5 * 60000);
  };
  Sh.stopIdle = function(){ clearInterval(idleTimer); clearInterval(pingTimer); acts.forEach(([ev, f]) => window.removeEventListener(ev, f)); acts = []; warned = null; };
})();
