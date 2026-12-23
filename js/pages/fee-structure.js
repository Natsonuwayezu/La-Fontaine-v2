// Fee structure: what each fee costs for each class. The super administrator edits; the accountant and administrator read.
// Changing a price never changes fee lines that already exist for learners.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, args) => ELF.api.rpc(fn, args);
  const F = { year: null };
  let host = null, data = null;
  const rwf = n => n == null ? '' : Math.round(Number(n)).toLocaleString('en-US');
  const FREQ = { termly: 'Every term', yearly: 'Once a year', once: 'One time' };

  let HF = {};
  async function load(){
    host.replaceChildren(D.skeleton());
    data = await rpc('_fee_structure', { p_year: F.year });
    try { HF = await rpc('_fee_holiday_flags', {}); } catch (e) { HF = {}; }   // which fee types are charged for holiday coaching
    F.year = data.year.id;
    draw();
  }

  /* one price box: type the whole amount, press Enter or leave the box, it saves by itself */
  function priceCell(t, c){
    const cur = t.prices[c.id];
    if (!data.can_edit) return el('td', { class: 'num' }, cur == null ? el('span', { class: 'faint' }, '—') : rwf(cur));
    const inp = el('input', { type: 'text', inputmode: 'numeric', class: 'input fs-in', placeholder: '—', 'aria-label': `${t.name}, ${c.name}` });
    const td = el('td', { class: 'fs-cell' }, inp);
    let saved = cur == null ? '' : String(cur);
    inp.value = saved === '' ? '' : rwf(saved);
    inp.onfocus = () => { inp.value = saved; inp.select(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = saved; inp.blur(); } };
    inp.onblur = async () => {
      const raw = inp.value.replace(/[\s,]/g, '');
      if (raw === saved) { inp.value = saved === '' ? '' : rwf(saved); return; }
      inp.disabled = true;
      try {
        await rpc('_fee_price_save', { p_type: t.id, p_class: c.id, p_year: data.year.id, p_amount: raw });
        saved = raw; if (raw === '') delete t.prices[c.id]; else t.prices[c.id] = Number(raw);
        td.classList.add('is-saved'); setTimeout(() => td.classList.remove('is-saved'), 1200);
      } catch (e) { ui.toast(ui.errText(e), 'bad'); }
      inp.disabled = false; inp.value = saved === '' ? '' : rwf(saved);
    };
    return td;
  }

  function matrix(types){
    const head = el('tr', {}, el('th', { class: 'md-sticky' }, 'Fee'), ...data.classes.map(c => el('th', { class: 'md-col' }, c.name)), data.can_edit ? el('th', { class: 'md-col' }, '') : null);
    const rows = types.map(t => el('tr', { class: t.is_retired ? 'is-retired' : '' },
      el('td', { class: 'md-sticky md-name fs-name' }, el('b', {}, t.name),
        el('small', {}, [t.kind, FREQ[t.frequency], HF[String(t.id)] ? 'Holiday fee' : t.is_mandatory ? 'Compulsory' : 'Optional'].filter(Boolean).join(' · ')),
        t.lines ? el('small', { class: 'fs-used' }, `${t.lines} learner lines · ${rwf(t.billed)} RWF billed`) : null),
      ...data.classes.map(c => priceCell(t, c)),
      data.can_edit ? el('td', { class: 'fs-actions' },
        el('button', { type: 'button', class: 'btn btn--ghost btn--sm', title: 'Same price for every class', onclick: () => fill(t) }, icon('equals')),
        el('button', { type: 'button', class: 'btn btn--ghost btn--sm', title: 'Edit this fee type', onclick: () => editType(t) }, icon('pen'))) : null));
    return el('div', { class: 'md-wrap' }, el('table', { class: 'md-table fs-table' }, el('thead', {}, head), el('tbody', {}, rows)));
  }

  function fill(t){
    const amount = ui.field({ label: 'Price for every class (RWF)', type: 'text', placeholder: 'e.g. 45000', hint: 'This replaces the price of every class for this year. Leave empty to remove all prices.' });
    ui.modal({ title: `Same price: ${t.name}`, body: el('div', { class: 'stack' }, amount.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Set for all classes', kind: 'primary', close: false, onclick: async (e, api) => {
        const r = await ui.act(e.currentTarget, () => rpc('_fee_price_fill', { p_type: t.id, p_year: data.year.id, p_amount: amount.value().replace(/[\s,]/g, '') }), 'Prices saved.');
        if (r) { api.close(); load(); } return false; } }] });
  }

  function editType(t){
    const name = ui.field({ label: 'Name', type: 'text', value: t ? t.name : '' });
    const kind = ui.field({ label: 'Kind', type: 'text', value: t ? (t.kind || '') : '', placeholder: 'e.g. Tuition, Meals, Uniform' });
    const freq = ui.field({ label: 'How often', type: 'select', value: t ? t.frequency : 'termly', options: Object.entries(FREQ).map(([value, label]) => ({ value, label })) });
    const must = ui.field({ label: 'Compulsory for every learner', type: 'switch', value: t ? t.is_mandatory : true });
    const hol = ui.field({ label: 'Charged for holiday coaching (never created for the whole school; added when a learner\'s holiday place is approved)', type: 'switch', value: t ? !!HF[String(t.id)] : false });
    const old = t ? ui.field({ label: 'Retired (no longer charged; old figures stay)', type: 'switch', value: t.is_retired }) : null;
    const order = ui.field({ label: 'Order in the list', type: 'number', value: t ? t.sort_order : 100, hint: 'Smaller numbers come first.' });
    ui.modal({ title: t ? 'Edit fee type' : 'New fee type', body: el('div', { class: 'stack' }, name.wrap, kind.wrap, freq.wrap, must.wrap, hol.wrap, old ? old.wrap : null, order.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: t ? 'Save changes' : 'Create', kind: 'primary', close: false, onclick: async (e, api) => {
        const p = { id: t ? t.id : null, name: name.value(), kind: kind.value(), frequency: freq.value(), is_mandatory: !!must.value(), is_retired: old ? !!old.value() : false, sort_order: order.value() };
        const r = await ui.act(e.currentTarget, () => rpc('_fee_type_save', { p }), t ? 'Changes saved.' : 'Fee type created. Now set its prices.');
        if (r) {
          const id = (r && r.id) || (t && t.id), want = !!hol.value();
          if (id && want !== !!HF[String(id)]) { try { await rpc('_fee_holiday_set', { p_type: id, p_on: want }); } catch (e) { ui.toast(ui.errText(e), 'bad'); } }
          api.close(); load();
        } return false; } }] });
  }

  async function generate(){
    let r; try { r = await rpc('_fees_generate', { p_year: data.year.id, p_apply: false }); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; }
    const miss = r.missing_prices.length ? el('div', { class: 'stack' }, ui.alert('warn', 'Some classes have no price', 'No fee line is created for these until a price is set:'),
      el('ul', {}, r.missing_prices.slice(0, 12).map(m => el('li', {}, `${m.class}: ${m.fee} (${m.learners} learners)`)))) : null;
    const body = r.lines ? el('div', { class: 'stack' }, el('p', {}, `${rwf(r.lines)} fee lines for ${rwf(r.learners)} learners in ${r.year}, ${rwf(r.amount)} RWF in all. Lines that already exist are never repeated.`),
      el('ul', {}, r.by_type.map(t => el('li', {}, `${t.name}: ${rwf(t.lines)} lines, ${rwf(t.amount)} RWF`))), miss)
      : el('div', { class: 'stack' }, el('p', {}, `Nothing to create: every learner enrolled in ${r.year} already has the fee lines their class prices call for.`), miss);
    ui.modal({ title: 'Create fee lines for ' + r.year, body, actions: [{ label: 'Close', kind: 'ghost' }, r.lines ? { label: 'Create ' + rwf(r.lines) + ' lines', kind: 'primary', close: false, onclick: async (e, api) => {
      const res = await ui.act(e.currentTarget, () => rpc('_fees_generate', { p_year: data.year.id, p_apply: true }), null); if (res) { api.close(); ui.toast(`${rwf(res.created)} fee lines created.`, 'ok'); load(); } return false; } } : null].filter(Boolean) });
  }
  function draw(){
    const y = data.year, active = data.types.filter(t => !t.is_retired), retired = data.types.filter(t => t.is_retired);
    const lines = active.reduce((a, t) => a + t.lines, 0), billed = data.types.reduce((a, t) => a + Number(t.billed || 0), 0);
    const yearSel = D.select({ label: 'Year', value: y.id, options: data.years.map(v => ({ value: v.id, label: v.name + (v.is_active ? ' · now' : v.is_locked ? ' · closed' : '') })), onChange: v => { F.year = Number(v); load(); } });
    const note = data.can_edit
      ? ui.alert('info', 'Type a price and press Enter', 'It saves by itself. A price you change here does not change the fee lines learners already have; it applies to fee lines created afterwards.')
      : ui.alert('info', 'View only', y.is_locked ? `${y.name} is closed, so its prices cannot change.` : 'Only the super administrator can change fee types and prices.');
    host.replaceChildren(
      ELF.shell.pageHead({ title: 'Fee structure', sub: `${y.name} · prices in RWF`, actions: data.can_edit ? [el('button', { class: 'btn btn--soft', onclick: generate }, icon('wand-magic-sparkles'), 'Create fee lines'), el('button', { class: 'btn btn--primary', onclick: () => editType(null) }, icon('plus'), 'New fee type')] : null }),
      el('div', { class: 'fs-filters' }, yearSel), note,
      el('div', { class: 'dgrid dgrid--3' },
        D.kpi({ label: 'Fee types in use', value: String(active.length), ic: 'tags', note: retired.length ? `${retired.length} retired` : null }),
        D.kpi({ label: 'Fee lines this year', value: rwf(lines), ic: 'list-check', note: 'one per learner per fee' }),
        D.kpi({ label: 'Billed this year', value: rwf(billed), ic: 'coins', note: 'RWF, after waivers' })),
      data.classes.length ? el('div', { class: 'card fs-card' }, el('div', { class: 'card__body' }, active.length ? matrix(active) : ui.empty({ icon: 'tags', title: 'No fee types yet', text: 'Create the first one to start setting prices.' })))
                          : ui.empty({ icon: 'school', title: 'No classes in this year', text: 'Set up the classes first in Classes & subjects.' }),
      retired.length ? el('details', { class: 'card fs-card fs-retired' }, el('summary', {}, `Retired fee types (${retired.length}). They keep last year's figures.`), el('div', { class: 'card__body' }, matrix(retired))) : null);
  }

  ELF.pages['fee-structure'] = { async render(root){
    host = root;
    try { await load(); }
    catch (e) { host.replaceChildren(D.failed(e, () => ELF.pages['fee-structure'].render(root))); }
  } };
})();
