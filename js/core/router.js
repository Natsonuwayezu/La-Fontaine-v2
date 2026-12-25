// Hash router: #/dashboard. Page files and their CSS load only when the page is opened.
(function(){
  const { el, icon, $ } = ELF.utils;
  const R = ELF.router = {};
  ELF.pages = ELF.pages || {};
  const loaded = new Set(); let current = null, token = 0;

  const loadScript = src => new Promise((res, rej) => { if (loaded.has(src)) return res(); const s = el('script', { src }); s.onload = () => { loaded.add(src); res(); }; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
  const loadCss = href => new Promise(res => { if (loaded.has(href)) return res(); const l = el('link', { rel: 'stylesheet', href }); l.onload = l.onerror = () => { loaded.add(href); res(); }; document.head.appendChild(l); });

  R.go = id => { location.hash = '#/' + id; };
  R.current = () => current;
  // Open the current page again. fresh=true loads the page file again too, so its remembered filters start over (used when the year or term changes).
  R.reload = fresh => { if (fresh && current) loaded.delete(`js/pages/${current}.js`); return render(); };
  R.start = function(){ window.removeEventListener('hashchange', render); window.addEventListener('hashchange', render); render(); };

  const note = (ic, title, text, action) => ELF.ui.empty({ icon: ic, title, text, action });
  const crumbs = e => el('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, e.group.title, icon('chevron-right'), el('b', {}, e.title));

  // the last pages this person opened, for the help centre's "Recently opened"
  function remember(id){ if (id === 'help-center' || id === 'dashboard') return; try { const k = 'elf.recent.' + ((ELF.state.user || {}).id || 'x'); const l = JSON.parse(localStorage.getItem(k) || '[]').filter(x => x !== id); l.unshift(id); localStorage.setItem(k, JSON.stringify(l.slice(0, 6))); } catch (e) {} }
  async function render(){
    const root = $('#page-root'); if (!root) return;
    const id = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
    const entry = ELF.registry.find(id); const my = ++token; current = id;
    if (!entry) return root.replaceChildren(el('div', { class: 'page' }, note('map-location-dot', 'Page not found', 'This address does not match any page.', el('a', { class: 'btn', href: '#/dashboard' }, 'Go to the dashboard'))));
    if (!ELF.perm.canSee(entry)) return root.replaceChildren(el('div', { class: 'page' }, note('lock', 'You do not have access to this page', 'Ask the super administrator if you think you should.', el('a', { class: 'btn', href: '#/dashboard' }, 'Go to the dashboard'))));
    ELF.shell.setActive(id); document.title = entry.title + ' · ' + ELF.state.schoolName();
    const page = el('div', { class: 'page' }, crumbs(entry)); root.replaceChildren(page);

    if (entry.status === 'planned') {
      page.appendChild(note('person-digging', entry.title + ' is planned', 'This page has not been built yet. It is in the menu so you can judge the structure.')); return;
    }
    const body = el('div', {}, ELF.uk ? ELF.uk.pageLoader(id) : ELF.ui.skeleton()); page.appendChild(body);
    try {
      await Promise.all([loadScript(`js/pages/${id}.js`), loadCss(`css/pages/${id}.css`)]);
      if (my !== token) return;
      const mod = ELF.pages[id]; if (!mod) throw new Error('The page file did not register itself.');
      const out = el('div', {}); await mod.render(out, { entry }); if (my !== token) return; body.replaceWith(out); remember(id);
    } catch (e) {
      if (my !== token) return;
      body.replaceWith(note('triangle-exclamation', 'This page could not open', e.message || 'Something went wrong.', el('button', { class: 'btn', onclick: render }, 'Try again')));
      console.error('page ' + id, e);
    }
  }
})();
