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

  // Hero band: greeting that fits the day, today's date, one sentence about what is going on, and the headline figures.
  // refresh: a function that reloads the dashboard (shown top right). message: the sentence (falls back to the school line).
  D.hero = ({ eyebrow, ic, message, sub, stats = [], actions = [], refresh }) => {
    const u = ELF.state.user, G = ELF.greet, h = G.hello(u), line = message || sub || G.fallback();
    const top = el('div', { class: 'dhero__top' },
      eyebrow ? el('span', { class: 'dhero__eyebrow' }, icon(ic || 'shield-halved'), eyebrow) : el('span', {}),
      refresh && ELF.uk ? ELF.uk.refreshButton({ label: 'Refresh', small: true, onClick: refresh }) : null);
    return el('section', { class: 'dhero' + (h.occasion ? ' is-' + h.occasion : '') },
      top,
      el('div', { class: 'dhero__main' },
        el('h1', { class: 'dhero__title' }, h.text + ', ', el('em', {}, h.name), '.'),
        el('p', { class: 'dhero__date' }, icon('calendar-day'), 'Today is ' + G.date()),
        el('p', { class: 'dhero__sub' }, line),
        actions.length ? el('div', { class: 'dhero__actions' }, ...actions) : null),
      stats.length ? el('div', { class: 'dhero__stats' }, ...stats.map(s => el('div', { class: 'dstat' },
        el('b', { class: 'dstat__v' }, s.value == null ? '—' : s.value), el('span', { class: 'dstat__l' }, s.label)))) : null);
  };

  // KPI card: compact at rest (icon, label, figure) with its own coloured border. Tap it and it opens to show the note, a graph and extra detail.
  // detail: nodes shown when open. graph: an svg. The old `spark` is used as the graph.
  const KC = ['#3b6fe0', '#14a37f', '#d98a1f', '#c2457a', '#7a54d6', '#0f9aa8'];
  let kn = 0;
  // Trend between this figure and the one before it: { dir: 'up'|'down'|'flat', good: true|false|null, text }. good = which direction is good news ('up' or 'down').
  D.trend = (cur, prev, { good = 'up', unit = '%', digits = 0 } = {}) => {
    if (cur == null || prev == null || isNaN(cur) || isNaN(prev)) return null;
    const diff = unit === 'pts' ? cur - prev : (prev === 0 ? (cur === 0 ? 0 : null) : ((cur - prev) / Math.abs(prev)) * 100);
    if (diff == null) return { dir: 'up', good: good === 'up', text: 'new' };
    const dir = Math.abs(diff) < 0.05 ? 'flat' : diff > 0 ? 'up' : 'down';
    return { dir, good: dir === 'flat' ? null : dir === good, text: dir === 'flat' ? 'steady' : Math.abs(diff).toFixed(digits) + (unit === 'pts' ? ' pts' : '%') };
  };
  D.kpi = ({ label, value, count, fmt, note, noteTone, ic, spark, graph, detail, href, tone, accent, trend }) => {
    const v = el('span', { class: 'dkpi__value' }, value != null ? value : '—');
    if (count != null) { v.textContent = '0'; requestAnimationFrame(() => V.countUp(v, count, { fmt })); }
    const g = graph || spark;
    if (g && g.setAttribute && g.tagName && g.tagName.toLowerCase() === 'svg') { g.setAttribute('preserveAspectRatio', 'none'); g.removeAttribute('width'); g.removeAttribute('height'); }
    const kc = accent || KC[kn++ % KC.length];
    const more = (g || detail) ? el('div', { class: 'dkpi__more' }, el('div', { class: 'dkpi__moreinner' },   // only a card with a graph or detail opens; a lone note is shown as a tooltip
      note ? el('p', { class: 'dkpi__note' + (noteTone ? ' is-' + noteTone : '') }, note) : null,
      g ? el('div', { class: 'dkpi__graph' }, g) : null,
      detail ? el('div', { class: 'dkpi__detail' }, ...[].concat(detail).filter(Boolean)) : null)) : null;
    const card = el(href && !more ? 'a' : 'div', { class: 'dkpi' + (tone ? ' tone-' + tone : '') + (more ? ' is-expandable' : ''), href: href && !more ? href : null, title: !more && note ? note : null, style: `--kc:${kc}`,
      role: more ? 'button' : null, tabindex: more ? 0 : null, 'aria-expanded': more ? 'false' : null },
      el('span', { class: 'dkpi__icon' }, icon(ic || 'circle')),
      el('span', { class: 'dkpi__label' }, label),
      el('span', { class: 'dkpi__vt' }, v, trend ? el('span', { class: 'dkpi__trend is-' + trend.dir + (trend.good === true ? ' is-good' : trend.good === false ? ' is-bad' : ''), title: trend.title || null }, icon(trend.dir === 'up' ? 'arrow-up' : trend.dir === 'down' ? 'arrow-down' : 'minus'), trend.text) : null),
      more ? el('span', { class: 'dkpi__chev', 'aria-hidden': 'true' }, icon('chevron-down')) : null, more);
    if (more) {
      // The detail opens as a glass panel over the page. The card keeps its size and place, so nothing else moves.
      const flip = () => { if (D._pop && D._pop.card === card) { D.closePop(); return; } D.openPop(card, label, v.textContent, ic, more.firstChild); };
      card.addEventListener('click', e => { if (e.target.closest('a,button')) return; flip(); });
      card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    }
    return card;
  };

  // ── glass detail panel for a KPI card ──
  D.closePop = () => {
    const o = D._pop; if (!o) return; D._pop = null;
    o.pop.classList.remove('is-in'); o.card.classList.remove('is-open'); o.card.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', o.esc); window.removeEventListener('resize', D.closePop);
    setTimeout(() => { o.mount.appendChild(o.inner); o.pop.remove(); o.scrim.remove(); }, 230);
  };
  D.openPop = (card, label, value, ic, inner) => {
    if (D._pop) D.closePop();
    const mount = inner.parentNode;
    const scrim = el('div', { class: 'dkpop-scrim', onclick: () => D.closePop() });
    const pop = el('div', { class: 'dkpop', role: 'dialog', 'aria-label': label, style: card.getAttribute('style') || '' },
      el('div', { class: 'dkpop__head' }, el('span', { class: 'dkpop__ic' }, icon(ic || 'circle')), el('div', { class: 'dkpop__ht' }, el('span', { class: 'dkpop__lb' }, label), el('b', { class: 'dkpop__val' }, value)),
        el('button', { type: 'button', class: 'dkpop__x', 'aria-label': 'Close', onclick: () => D.closePop() }, icon('xmark'))),
      el('div', { class: 'dkpop__body' }, inner));
    document.body.append(scrim, pop);
    const phone = window.innerWidth <= 640;
    if (!phone) {
      const r = card.getBoundingClientRect(), w = Math.min(390, window.innerWidth - 16), h = pop.offsetHeight;
      pop.style.width = w + 'px'; pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
      const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
      if (h <= below || below >= above) { pop.style.top = (r.bottom + 8) + 'px'; pop.style.maxHeight = Math.max(160, below) + 'px'; pop.classList.add('is-down'); }
      else { pop.style.bottom = (window.innerHeight - r.top + 8) + 'px'; pop.style.maxHeight = Math.max(160, above) + 'px'; pop.classList.add('is-up'); }
    } else pop.classList.add('is-sheet');
    const esc = e => { if (e.key === 'Escape') D.closePop(); };
    document.addEventListener('keydown', esc); window.addEventListener('resize', D.closePop);
    card.classList.add('is-open'); card.setAttribute('aria-expanded', 'true');
    D._pop = { card, pop, scrim, inner, mount, esc };
    pop.querySelectorAll('.spark').forEach(n => n.classList.remove('in'));
    requestAnimationFrame(() => requestAnimationFrame(() => { pop.classList.add('is-in'); pop.querySelectorAll('.spark').forEach(n => n.classList.add('in')); }));
  };
  // a page that is left must not leave a panel behind
  window.addEventListener('hashchange', () => D.closePop && D.closePop());

  // Grade key: a single wrapping row of coloured chips, sized to the card.
  D.gradeKey = parts => el('ul', { class: 'dgkey' }, ...parts.map(p => el('li', { style: `--c:${p.color}` }, el('i', {}), el('b', {}, p.label), el('span', {}, String(p.value)))));

  // Birthdays: today first, then the coming days. rows: [{ name, class, age, days, girl }]
  D.birthdays = (rows, { days = 14 } = {}) => {
    if (!rows || !rows.length) return D.empty(`No birthdays in the next ${days} days.`, 'cake-candles');
    const when = d => d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : 'In ' + d + ' days';
    return el('ul', { class: 'dbday' }, ...rows.slice(0, 8).map(r => el('li', { class: r.days === 0 ? 'is-today' : '' },
      el('span', { class: 'dbday__ic' }, icon(r.days === 0 ? 'cake-candles' : 'gift')),
      el('span', { class: 'dbday__who' }, el('b', {}, r.name), el('small', {}, (r.class || 'No class') + ' · turns ' + r.age)),
      el('span', { class: 'dbday__when' }, when(r.days)))));
  };

  // Search: one box for the whole school, with a funnel to choose what to search in. Results are grouped; picking one opens its page.
  const KINDS = [['learner', 'Learners', 'user-graduate'], ['guardian', 'Parents and phones', 'phone'], ['family', 'Families', 'people-roof'], ['class', 'Classes', 'school'], ['teacher', 'Teachers', 'chalkboard-user'],
    ['subject', 'Subjects', 'book'], ['assessment', 'Assessments', 'clipboard-list'], ['fee', 'Fees', 'coins'], ['receipt', 'Payments and receipts', 'receipt']];
  D.search = ({ kinds } = {}) => {
    const list = KINDS.filter(k => !kinds || kinds.includes(k[0]));
    let on = new Set(list.map(k => k[0])), seq = 0, timer = null;
    const panel = el('div', { class: 'dsearch__panel', hidden: true }), filt = el('div', { class: 'dsearch__filter', hidden: true });
    const WORD = { learner: 'learner', guardian: 'parent or phone number', family: 'family', class: 'class', teacher: 'teacher', subject: 'subject', assessment: 'assessment', fee: 'fee', receipt: 'payment or receipt' };
    const words = list.map(k => WORD[k[0]]);
    const hint = el('p', { class: 'dsearch__hint' }, 'Or search for anything: a ' + (words.length > 1 ? words.slice(0, -1).join(', ') + ' or ' + words[words.length - 1] : words[0]) + '.');
    const close = () => { panel.hidden = true; };
    const go = it => { ELF.handoff = it.q ? { q: it.q, kind: it.kind } : null; close(); location.hash = it.link; };
    const draw = (rows, q) => {
      if (!rows.length) { panel.replaceChildren(el('div', { class: 'dsearch__none' }, icon('magnifying-glass'), el('b', {}, 'Nothing found for "' + q + '"'), el('span', {}, 'Check the spelling, or use fewer letters.'))); panel.hidden = false; return; }
      const by = {}; rows.forEach(r => (by[r.kind] = by[r.kind] || []).push(r));
      const sec = k => { const m = KINDS.find(x => x[0] === k) || [k, k, 'circle']; return el('section', {}, el('h4', {}, icon(m[2]), m[1]),
        ...by[k].map(it => el('a', { class: 'dsearch__item', href: it.link, onclick: e => { e.preventDefault(); go(it); } }, el('span', { class: 'dsearch__t' }, el('b', {}, it.title), el('small', {}, it.sub || '')), it.badge ? el('em', {}, it.badge) : null, icon('arrow-right')))); };
      panel.replaceChildren(...KINDS.map(k => k[0]).filter(k => by[k]).map(sec)); if (by.receipt && !by.payment) { /* receipts and payments share one group */ } panel.hidden = false;
    };
    const run = async q => {
      const my = ++seq; if (q.trim().length < 2) { close(); return; }
      panel.replaceChildren(el('div', { class: 'dsearch__load' }, icon('circle-notch'), 'Searching…')); panel.hidden = false;
      try { const rows = await ELF.api.rpc('_search_all', { p_q: q.trim(), p_kinds: on.size === list.length ? null : [...on] }); if (my === seq) draw(rows || [], q.trim()); }
      catch (e) { if (my === seq) { panel.replaceChildren(el('div', { class: 'dsearch__none' }, icon('triangle-exclamation'), el('b', {}, 'The search did not work'), el('span', {}, ELF.ui.errText ? ELF.ui.errText(e) : 'Try again.'))); } }
    };
    const bar = ELF.uk.searchBar({ placeholder: 'What are you looking for?', onFilter: () => { filt.hidden = !filt.hidden; }, onInput: v => { clearTimeout(timer); timer = setTimeout(() => run(v), 260); }, onEnter: v => { clearTimeout(timer); run(v); } });
    filt.append(el('div', { class: 'dsearch__ft' }, 'Search in'), el('div', { class: 'dsearch__fl' }, ...list.map(k => ELF.uk.neonCheckbox({ checked: true, label: k[1], onChange: c => { c ? on.add(k[0]) : on.delete(k[0]); if (!on.size) { on = new Set(list.map(x => x[0])); } run(bar.input.value); } }))));
    const root = el('section', { class: 'dsearch' }, bar, filt, panel, hint);
    document.addEventListener('click', e => { if (!root.isConnected) return; if (!root.contains(e.target)) { close(); filt.hidden = true; } });
    root.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); filt.hidden = true; } });
    return root;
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
