// Holiday mode helpers shared by the holiday pages: which holiday is on screen, and a banner that names it.
(function(){
  const { el, icon } = ELF.utils;
  const H = ELF.hol = {};
  const fd = s => s ? new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  // the holiday the person is looking at (the id of the term it follows); null lets the server choose the latest one that started
  H.after = () => ELF.state.holAfter() || null;
  H.span = p => p ? fd(p.from) + (p.to ? ' to ' + fd(p.to) : '') : '';
  H.banner = (p, extra) => el('div', { class: 'hol-banner' }, el('span', { class: 'hol-banner__ic' }, icon('umbrella-beach')),
    el('div', { class: 'hol-banner__t' }, el('b', {}, p.name), el('small', {}, `${p.year} · ${H.span(p)}`)), extra || null);
  H.sub = p => `${p.name} · ${p.year}`;
  // "3rd of 12": positions on holiday cards and registers (reportcard.js is loaded only with the report-card pages)
  const ord = n => { const k = n % 100; if (k >= 11 && k <= 13) return n + 'th'; return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); };
  H.pos = (r, n) => r == null ? '–' : ord(Number(r)) + ' of ' + n;
  // red when under half
  H.low = v => v != null && v < 50;
})();
