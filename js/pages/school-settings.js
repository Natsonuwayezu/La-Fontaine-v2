// School settings (super administrator edits; administrator can read). One save button, checked by the database.
(function(){
  const { el, icon } = ELF.utils; const ui = ELF.ui;
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const SECTIONS = [
    { title: 'School', icon: 'school', text: 'Shown on the sign-in page, printed headers and receipts.', fields: [
      { key: 'school_name', label: 'School name', type: 'text' },
      { key: 'school_tagline', label: 'Tagline', type: 'text', hint: 'For example: Trilingual Nursery & Primary School' },
      { key: 'school_motto', label: 'Motto', type: 'text' },
      { key: 'school_location', label: 'Location', type: 'text' } ] },
    { title: 'Contacts', icon: 'phone', text: 'Printed on report cards, receipts and statements.', fields: [
      { key: 'school_phone', label: 'Phone', type: 'text', hint: 'Like +250788534320' },
      { key: 'school_email', label: 'Email', type: 'text' },
      { key: 'school_website', label: 'Website', type: 'text' } ] },
    { title: 'Report cards', icon: 'file-lines', text: 'The footer of every printed report card and the parent portal link behind the QR box.', fields: [
      { key: 'report_footer_line1', label: 'Footer line 1', type: 'text', hint: 'Write {date} where the printing date should appear.' },
      { key: 'report_footer_line2', label: 'Footer line 2 (headmaster name)', type: 'text' },
      { key: 'report_headmaster', label: 'Headmaster name on cards', type: 'text', hint: 'Leave empty to use footer line 2.' },
      { key: 'portal_url', label: 'Parent portal address', type: 'text', hint: 'Starts with https://. The QR box on a card opens this address with the learner code.' } ] },
    { title: 'Security and rules', icon: 'shield-halved', text: 'Applies to everyone from their next sign-in.', fields: [
      { key: 'session_idle_minutes', label: 'Sign out after minutes of no activity', type: 'number', hint: 'From 5 to 480.' },
      { key: 'auto_lock_marks', label: 'Lock marks automatically when a term is locked', type: 'switch' },
      { key: 'allow_edit_completed_terms', label: 'Allow direct edits in completed terms', type: 'switch', hint: 'Keep this off. Changes to locked data go through Approvals.' } ] },
    { title: 'Sibling discount', icon: 'children', text: 'Used when fees are created for a family with several children.', fields: [
      { key: 'sibling_discount_enabled', label: 'Give a sibling discount', type: 'switch' },
      { key: 'sibling_discount_type', label: 'Discount type', type: 'select', options: [{ value: 'fixed', label: 'Fixed amount (RWF)' }, { value: 'percent', label: 'Percentage' }] },
      { key: 'sibling_discount_amount', label: 'Discount amount', type: 'number', hint: 'RWF or percent, depending on the type.' } ] }
  ];
  let host = null, data = null, inputs = {}, dirty = false;

  function build(){
    inputs = {};
    const can = data.can_edit, v = data.values;
    const cards = SECTIONS.map(sec => {
      const body = sec.fields.map(f => {
        const raw = v[f.key] == null ? '' : v[f.key];
        const o = { label: f.label, type: f.type, hint: f.hint, value: f.type === 'switch' ? raw === 'true' : raw, options: f.options };
        if (f.type === 'number') { o.min = 0; }
        const field = ui.field(o); inputs[f.key] = { field, type: f.type, raw };
        if (!can) field.input.disabled = true;
        field.input.addEventListener('input', markDirty); field.input.addEventListener('change', markDirty);
        return field.wrap;
      });
      return el('div', { class: 'card' }, el('div', { class: 'card__head' }, el('div', {}, el('h3', { class: 'card__title' }, icon(sec.icon), ' ', sec.title), el('div', { class: 'muted small' }, sec.text))), el('div', { class: 'card__body stack' }, ...body));
    });
    return el('div', { class: 'stack sset' }, can ? null : ui.alert('info', 'View only', 'Only the super administrator can change school settings.'), ...cards);
  }
  function current(key){ const i = inputs[key]; const x = i.field.value(); return i.type === 'switch' ? (x ? 'true' : 'false') : String(x == null ? '' : x).trim(); }
  function changed(){ const out = {}; Object.keys(inputs).forEach(k => { const now = current(k); const was = inputs[k].type === 'switch' ? (inputs[k].raw === 'true' ? 'true' : 'false') : String(inputs[k].raw).trim(); if (now !== was) out[k] = now; }); return out; }
  function markDirty(){ dirty = Object.keys(changed()).length > 0; const b = host.querySelector('#sset-save'); if (b) { b.disabled = !dirty; b.lastChild.textContent = dirty ? 'Save changes' : 'Nothing to save'; } }
  async function save(btn){
    const ch = changed(); if (!Object.keys(ch).length) return;
    const r = await ui.act(btn, () => ELF.api.rpc('_settings_save', { p_values: ch }), 'Settings saved.');
    if (r) { try { await ELF.state.refresh('calendar'); } catch (e) {} await load(); }
  }
  async function load(){
    try { data = await ELF.api.rpc('_settings_load', {}); } catch (e) { put(host, ELF.dash.failed(e, load)); return; }
    dirty = false; draw();
  }
  function draw(){
    const can = data.can_edit;
    put(host, ELF.shell.pageHead({ title: 'School settings', sub: 'The school name, contacts and report-card footer.', actions: can ? el('button', { class: 'btn', id: 'sset-save', disabled: true, onclick: e => save(e.currentTarget) }, icon('floppy-disk'), 'Nothing to save') : null }), build());
  }
  window.addEventListener('beforeunload', e => { if (dirty && host && host.isConnected) { e.preventDefault(); e.returnValue = ''; } });
  ELF.pages['school-settings'] = { render(root){ host = root; put(host, ELF.dash.skeleton ? ELF.dash.skeleton() : el('p', { class: 'muted' }, 'Loading…')); return load(); } };
})();
