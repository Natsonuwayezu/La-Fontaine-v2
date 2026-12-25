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
  TB.exportButton = (items, title) => el('button', { class: 'btn btn--soft btn--sm tb-export', type: 'button', title: 'Print, save as PDF or CSV', onclick: e => TB.exportModal(title || 'Export', items, e.currentTarget) },
    icon('download'), el('span', { class: 'dl-label' }, ' Export'));

  TB.refreshButton = fn => el('button', { class: 'btn btn--ghost btn--icon btn--sm tb-refresh', type: 'button', title: 'Refresh this page', 'aria-label': 'Refresh this page',
    onclick: e => { const b = e.currentTarget; b.classList.add('is-spin'); setTimeout(() => b.classList.remove('is-spin'), 700); if (fn) fn(); else ELF.router.reload(true); } }, icon('rotate'));
})();
