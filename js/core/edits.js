// Edit requests: how a change to locked or inactive data is asked for, instead of being written.
// The database refuses the direct change (error starting "LOCKED:"). A request records who, what, old and new value;
// only the super administrator can approve it. Pages use ELF.edits.send(...) or ELF.edits.askModal(...).
(function(){
  const { el } = ELF.utils; const ui = ELF.ui;
  const E = ELF.edits = {};

  E.labels = { display_name: 'Printed name', test_max: 'Test maximum', exam_max: 'Exam maximum', midterm_max: 'Midterm maximum', is_core: 'Core subject', sort_order: 'Order',
    score: 'Mark', max_score: 'Out of', name: 'Name', amount: 'Amount' };
  E.fieldLabel = k => E.labels[k] || (k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()));
  E.show = v => v === null || v === undefined || v === '' ? '—' : v === true ? 'Yes' : v === false ? 'No' : String(v);
  E.isLocked = err => !!(err && err.message && err.message.indexOf('LOCKED:') === 0);

  // send one request. changes = { column: newValue }. Returns the server answer ({ok:true,id} or {ok:false,error}).
  E.send = (table, id, changes, reason) => ELF.api.rpc('_request_edit', { p_table: table, p_id: String(id), p_changes: changes, p_reason: reason });

  // dialog: shows what is locked, current vs wanted, asks for a reason, then sends the request.
  // opts = { table, id, title, lockedWhy, current:{col:val}, changes:{col:val}, onSent }
  E.askModal = function(opts){
    const reason = ui.field({ label: 'Why is this change needed?', type: 'textarea', placeholder: 'For example: the maximum on the signed report card was different' });
    const rows = Object.keys(opts.changes).map(k => el('tr', {}, el('td', {}, E.fieldLabel(k)), el('td', { class: 'faint' }, E.show(opts.current[k])), el('td', {}, el('b', {}, E.show(opts.changes[k])))));
    ui.modal({ title: opts.title || 'Send change for approval',
      body: el('div', { class: 'stack' },
        ui.alert('warn', 'This record is locked', (opts.lockedWhy ? opts.lockedWhy + ' ' : '') + 'Nothing is changed now. The super administrator will see your request and decide.'),
        el('div', { class: 'table-wrap' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Field'), el('th', {}, 'Now'), el('th', {}, 'You want'))), el('tbody', {}, ...rows))),
        reason.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Send for approval', kit: 'send', onclick: async e => {
        const r = await ui.act(e.currentTarget, () => E.send(opts.table, opts.id, opts.changes, reason.value()), 'Sent. The super administrator will review it.');
        if (!r) return false; if (opts.onSent) opts.onSent(r); } }] });
  };

  // number of requests waiting (admins and super administrators only)
  E.pendingCount = async function(){
    const u = ELF.state.user; if (!u || (u.role !== 'super_admin' && u.role !== 'admin')) return 0;
    try { const r = await ELF.api.select('_edit_requests', 'select=id&status=eq.pending'); return Array.isArray(r) ? r.length : 0; } catch (e) { return 0; }
  };
})();
