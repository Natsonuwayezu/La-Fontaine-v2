// Small, shared page controls: compact selectors, ONE Export button that opens a list of formats, a small refresh icon.
// The year is never chosen inside a page: it comes from the sidebar (a page that sends p_year: null gets that year).
(function(){
  const { el, icon } = ELF.utils;
  const TB = ELF.tb = {};

  // <label><span>Report</span><select/></label>; options are [value, text, disabled?, title?]
  TB.field = ({ label, value, options, onChange, wide }) => {
    const sel = el('select', { class: 'select', 'aria-label': label, onchange: e => onChange && onChange(e.target.value) },
      options.map(o => el('option', { value: o[0], selected: String(o[0]) === String(value), disabled: !!o[2], title: o[3] || '' }, o[1])));
    return el('label', { class: 'tb-f' + (wide ? ' tb-f--wide' : '') }, el('span', {}, label), sel);
  };
  TB.bar = (...nodes) => el('div', { class: 'tb' }, ...nodes.flat().filter(Boolean));

  // Report (Welcoming tests / Midterm / End of term / Annual) and, unless annual, the term.
  TB.KINDS = [['welcoming', 'Welcoming tests'], ['midterm', 'Midterm'], ['term', 'End of term'], ['annual', 'Annual']];
  TB.period = ({ F, terms, noWelcoming, onChange }) => [
    TB.field({ label: 'Report', value: F.kind, options: TB.KINDS.map(([k, t]) => [k, t, k === 'welcoming' && noWelcoming, k === 'welcoming' && noWelcoming ? 'Welcoming tests exist for primary classes only' : '']), onChange: v => { F.kind = v; onChange(); } }),
    F.kind === 'annual' ? null : TB.field({ label: 'Term', value: F.term, options: terms.map(t => [t.id, t.name + (t.status === 'active' ? ' · now' : '')]), onChange: v => { F.term = Number(v); onChange(); } })
  ];

  // One button, one list: [{ icon, label, sub, run(button) }]
  TB.exportModal = (title, items, btn) => {
    const body = el('div', { class: 'tb-opts' }, items.map(o => el('button', { type: 'button', class: 'tb-opt', onclick: () => { api.close(); setTimeout(() => o.run(btn), 140); } },
      el('span', { class: 'tb-opt__ic' }, icon(o.icon)), el('span', { class: 'tb-opt__tx' }, el('b', {}, o.label), o.sub ? el('small', {}, o.sub) : null))));
    const api = ELF.ui.modal({ title, body });
    return api;
  };
  // The kit's Download button. It opens the list of what can be done (print, PDF file, CSV).
  TB.exportButton = (items, title) => {
    let b;
    const open = () => { TB.exportModal(title || 'Download', items, b); };
    b = ELF.uk ? ELF.uk.downloadButton({ small: true, label: 'Download', onClick: open })
      : el('button', { class: 'btn btn--soft btn--sm', type: 'button', onclick: open }, icon('download'), ' Download');
    b.classList.add('tb-export'); b.title = 'Print, download a PDF or CSV'; return b;
  };

  // The kit's Refresh button, small and without a word, for the top right corner of a page.
  TB.refreshButton = fn => {
    const run = () => { if (fn) return fn(); return ELF.router.reload(true); };
    if (!ELF.uk) return el('button', { class: 'btn btn--ghost btn--icon btn--sm tb-refresh', type: 'button', 'aria-label': 'Refresh this page', onclick: run }, icon('rotate'));
    const b = ELF.uk.refreshButton({ small: true, onClick: run });
    const t = Array.from(b.childNodes).filter(n => n.nodeType === 3); t.forEach(n => n.textContent = '');
    b.classList.add('tb-refresh', 'uk-rf--ic'); b.title = 'Refresh this page'; b.setAttribute('aria-label', 'Refresh this page'); return b;
  };
})();
