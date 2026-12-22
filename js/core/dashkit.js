// Building blocks shared by every dashboard: hero, KPI cards, panels, ranked lists, feeds, quick actions, filters and the loader.
(function(){
  const { el, icon, esc, greeting, firstName, todayLong } = ELF.utils;
  const V = ELF.viz;
  const D = ELF.dash = {};

  D.ago = iso => {
    if (!iso) return ''; const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago'; return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  // Hero band: greeting, one line of context, and up to four headline figures.
  D.hero = ({ eyebrow, sub, stats = [], actions = [] }) => {
    const u = ELF.state.user;
    return el('section', { class: 'dhero' },
      el('div', { class: 'dhero__main' },
        eyebrow && el('span', { class: 'dhero__eyebrow' }, eyebrow),
        el('h1', { class: 'dhero__title' }, greeting() + ', ', el('em', {}, firstName(u.name)), '.'),
        el('p', { class: 'dhero__sub' }, sub || todayLong()),
        actions.length ? el('div', { class: 'dhero__actions' }, ...actions) : null),
      stats.length ? el('div', { class: 'dhero__stats' }, ...stats.map(s => el('div', { class: 'dstat' },
        el('b', { class: 'dstat__v' }, s.value == null ? '—' : s.value), el('span', { class: 'dstat__l' }, s.label)))) : null);
  };

  // KPI card. value is shown as text; pass `count` (a number) and `fmt` to animate it.
  D.kpi = ({ label, value, count, fmt, note, noteTone, ic, spark, href, tone, accent }) => {
    const v = el('span', { class: 'dkpi__value' }, value != null ? value : '—');
    if (count != null) { v.textContent = '0'; requestAnimationFrame(() => V.countUp(v, count, { fmt })); }
    // The trend is drawn as a faint graph behind the text, stretched to fill the card.
    if (spark && spark.setAttribute && spark.tagName && spark.tagName.toLowerCase() === 'svg') {
      spark.setAttribute('preserveAspectRatio', 'none');
      spark.removeAttribute('width'); spark.removeAttribute('height');
    }
    const card = el(href ? 'a' : 'div', { class: 'dkpi' + (spark && spark.tagName && spark.tagName.toLowerCase() === 'svg' ? ' has-bg-spark' : '') + (tone ? ' tone-' + tone : ''), href: href || null, style: accent ? `--d-accent:${accent}` : null },
      el('span', { class: 'dkpi__icon' }, icon(ic || 'circle')),
      el('span', { class: 'dkpi__label' }, label), v,
      note ? el('span', { class: 'dkpi__note' + (noteTone ? ' is-' + noteTone : '') }, note) : null,
      spark ? el('span', { class: 'dkpi__spark' }, spark) : null);
    return card;
  };

  // Panel with a heading, optional right-hand control and a body. span: 1..3 columns on wide screens.
  D.panel = ({ title, sub, right, body, span = 1, foot, cls = '' }) => el('section', { class: `card dpanel dpanel--${span} ${cls}` },
    el('header', { class: 'dpanel__head' }, el('div', {}, el('h3', { class: 'dpanel__title' }, title), sub ? el('p', { class: 'dpanel__sub' }, sub) : null), right || null),
    el('div', { class: 'dpanel__body' }, body), foot ? el('footer', { class: 'dpanel__foot' }, foot) : null);

  D.empty = (text, ic = 'inbox') => el('div', { class: 'dempty' }, icon(ic), el('span', {}, text));

  // Ranked list: [{ name, sub, value, tone, href }]
  D.ranks = (rows, { empty = 'Nothing to show yet.' } = {}) => !rows || !rows.length ? D.empty(empty) : el('ol', { class: 'dranks' }, ...rows.map((r, i) => el('li', {},
    el('span', { class: 'dranks__n' }, String(i + 1)),
    el('span', { class: 'dranks__who' }, el('b', {}, r.name), r.sub ? el('small', {}, r.sub) : null),
    el('span', { class: 'dranks__v tone-' + (r.tone || 'none') }, r.value))));

  // Activity or notice feed: [{ ic, title, sub, at, tone }]
  D.feed = (rows, { empty = 'Nothing has happened yet.' } = {}) => !rows || !rows.length ? D.empty(empty, 'clock-rotate-left') : el('ul', { class: 'dfeed' }, ...rows.map(r => el('li', {},
    el('span', { class: 'dfeed__dot tone-' + (r.tone || 'info') }, icon(r.ic || 'circle')),
    el('span', { class: 'dfeed__txt' }, el('b', {}, r.title), r.sub ? el('small', {}, r.sub) : null),
    r.at ? el('time', { class: 'dfeed__at' }, D.ago(r.at)) : null)));

  // Quick actions: only pages that exist and that this person may open are links; the rest read "soon".
  D.quick = items => {
    const role = ELF.state.user.role;
    return el('div', { class: 'dquick' }, ...items.map(it => {
      const pg = ELF.registry.find(it.page);
      const live = pg && (pg.status === 'ready' || (pg.status === 'draft' && role === 'super_admin')) && ELF.perm.canSee(pg);
      return el(live ? 'a' : 'span', { class: 'dquick__item' + (live ? '' : ' is-off'), href: live ? '#/' + it.page : null, title: live ? '' : 'Coming soon' },
        el('span', { class: 'dquick__ic' }, icon(it.ic)), el('span', { class: 'dquick__t' }, it.label), live ? icon('arrow-right') : el('em', {}, 'soon'));
    }));
  };

  // A labelled <select> for the filter bar.
  D.select = ({ label, value, options, onChange }) => {
    const s = el('select', { class: 'dfilter__sel', 'aria-label': label }, ...options.map(o => el('option', { value: o.value == null ? '' : String(o.value) }, o.label)));
    s.value = value == null ? '' : String(value);
    s.addEventListener('change', () => onChange(s.value === '' ? null : s.value));
    return el('label', { class: 'dfilter' }, el('span', {}, label), s);
  };

  // Placeholder shapes shown while a dashboard loads.
  D.skeleton = () => el('div', { class: 'dskel' }, el('div', { class: 'dskel__hero' }),
    el('div', { class: 'dgrid dgrid--4' }, ...[0, 1, 2, 3].map(() => el('div', { class: 'dskel__kpi' }))),
    el('div', { class: 'dgrid dgrid--3' }, el('div', { class: 'dskel__panel dskel__panel--2' }), el('div', { class: 'dskel__panel' })));

  D.failed = (e, retry) => el('div', { class: 'card dfail' }, icon('triangle-exclamation'),
    el('h3', {}, 'This dashboard could not load'), el('p', {}, ELF.ui.errText ? ELF.ui.errText(e) : String(e && e.message || e)),
    el('button', { class: 'btn', onclick: retry }, icon('rotate'), ' Try again'));

  // Mount a dashboard: shows the skeleton, loads, draws, and offers a refresh. build(data, rerender) returns an array of nodes.
  D.mount = (root, { dash, accent, load, build, auto = 0 }) => {
    root.classList.add('dash'); root.dataset.dash = dash; if (accent) root.style.setProperty('--d-accent', accent);
    root.style.display = 'block';
    let alive = true, timer;
    const run = async (quiet) => {
      if (!quiet) { root.replaceChildren(D.skeleton()); }
      try {
        const data = await load();
        if (!alive || !root.isConnected) return;
        const nodes = build(data, () => run(true));
        root.replaceChildren(...nodes.filter(Boolean));
      } catch (e) {
        console.error('[dashboard]', e && e.stack || e);
        if (!alive || !root.isConnected) return;
        root.replaceChildren(D.failed(e, () => run(false)));
      }
    };
    run(false);
    if (auto) timer = setInterval(() => { if (!root.isConnected) { clearInterval(timer); alive = false; } else if (!document.hidden) run(true); }, auto);
    return { refresh: () => run(true) };
  };

  // Load a dashboard view file once.
  const loaded = {};
  D.use = src => loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + '?v=' + (ELF.version ? ELF.version.number : ''); s.onload = ok; s.onerror = () => { delete loaded[src]; no(new Error('Could not load ' + src)); }; document.head.appendChild(s); }));

  D.refreshBtn = onClick => el('button', { class: 'btn btn--ghost btn--sm', type: 'button', title: 'Refresh', onclick: onClick }, icon('rotate'), ' Refresh');
})();
