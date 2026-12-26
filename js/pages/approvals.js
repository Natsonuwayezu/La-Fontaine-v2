// Approvals: requests to change locked or inactive data. The super administrator decides; others can read.
(function(){
  const { el, icon, fmtDate, roleLabel } = ELF.utils; const ui = ELF.ui; const E = ELF.edits;
  let host = null, tab = 'waiting', rows = [], names = {};

  const when = s => { const d = new Date(s); return isNaN(d) ? '' : fmtDate(s) + ' ' + d.toTimeString().slice(0, 5); };
  const who = id => { const u = names[id]; return u ? u.name : 'Unknown user'; };
  const isSuper = () => ELF.state.user.role === 'super_admin';

  async function load(){
    const [r, u] = await Promise.all([ELF.api.select('_edit_requests', 'select=*&order=created_at.desc&limit=300'), ELF.api.select('_users', 'select=id,name,role')]);
    rows = r || []; names = {}; (u || []).forEach(x => names[x.id] = x);
  }

  function changesTable(r){
    return el('div', { class: 'table-wrap' }, el('table', { class: 'table' }, el('thead', {}, el('tr', {}, el('th', {}, 'Field'), el('th', {}, 'Now'), el('th', {}, 'Requested'))),
      el('tbody', {}, ...Object.keys(r.changes).map(k => el('tr', {}, el('td', {}, E.fieldLabel(k)), el('td', { class: 'faint' }, E.show(r.changes[k].from)), el('td', {}, el('b', {}, E.show(r.changes[k].to))))))));
  }

  async function decide(btn, r, approve){
    if (approve) {
      if (!(await ui.confirm({ title: 'Approve this change?', message: 'It will be written into the real data now. Who asked, the old and new values and your decision are kept in the audit trail.', confirmLabel: 'Approve and apply' }))) return;
      const res = await ui.act(btn, () => ELF.api.rpc('_decide_edit', { p_id: r.id, p_approve: true, p_note: null }), 'Approved and applied.');
      if (res) ELF.state.refresh('calendar', 'classes', 'subjects').catch(() => {});   // the saved copy of the data in this browser must not keep the old value
      await refresh();
      return;
    }
    const note = ui.field({ label: 'Reason for refusing', type: 'textarea', placeholder: 'The requester will see this' });
    ui.modal({ title: 'Refuse this change', body: el('div', {}, el('p', { class: 'muted' }, r.target_label), note.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Refuse', kind: 'danger', onclick: async e => {
        const res = await ui.act(e.currentTarget, () => ELF.api.rpc('_decide_edit', { p_id: r.id, p_approve: false, p_note: note.value() }), 'Refused.');
        if (!res) return false; refresh(); } }] });
  }
  async function withdraw(btn, r){ const res = await ui.act(btn, () => ELF.api.rpc('_withdraw_edit', { p_id: r.id }), 'Request withdrawn.'); if (res) refresh(); }
  async function refresh(){ try { await load(); } catch (e) { ui.toast(ui.errText(e), 'bad'); } draw(); }

  function waitingCard(r){
    const mine = r.requested_by === ELF.state.user.id;
    return el('div', { class: 'card' },
      el('div', { class: 'card__head' }, el('div', {}, el('h3', { class: 'card__title' }, r.target_label), el('div', { class: 'muted small' }, `Asked by ${who(r.requested_by)} (${roleLabel(r.requester_role)}) · ${when(r.created_at)}`)), ui.badge('Waiting', 'warn')),
      el('div', { class: 'card__body stack' },
        el('div', { class: 'muted small' }, icon('lock'), ' Locked because: ' + r.locked_reason),
        changesTable(r),
        el('blockquote', { class: 'quote' }, r.reason),
        el('div', { class: 'row' },
          isSuper() ? el('button', { class: 'btn', onclick: e => decide(e.currentTarget, r, true) }, icon('check'), 'Approve') : null,
          isSuper() ? el('button', { class: 'btn btn--ghost', onclick: e => decide(e.currentTarget, r, false) }, icon('xmark'), 'Refuse') : null,
          mine ? el('button', { class: 'btn btn--ghost', onclick: e => withdraw(e.currentTarget, r) }, 'Withdraw') : null,
          !isSuper() && !mine ? el('span', { class: 'muted small' }, 'Only the super administrator can decide.') : null)));
  }

  // Put an approved change back. The server checks the value is still the one that was written.
  function reverse(r){
    const note = ui.field({ label: 'Why are you reversing this?', type: 'textarea', placeholder: 'For example: entered by mistake' });
    ui.modal({ title: 'Reverse this change?', body: el('div', { class: 'stack' }, el('p', { class: 'muted' }, r.target_label),
        el('p', { class: 'small' }, Object.keys(r.changes).map(k => `${E.fieldLabel(k)}: ${E.show(r.changes[k].to)} → ${E.show(r.changes[k].from)}`).join('; ')), note.wrap),
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Reverse', kind: 'danger', close: false, onclick: async (e, api) => {
        const res = await ui.act(e.currentTarget, () => ELF.api.rpc('_edit_reverse', { p_id: r.id, p_note: note.value() }), 'Reversed. The old value is back.');
        if (res) { api.close(); refresh(); } return false; } }] });
  }

  function historyTable(list){
    if (!list.length) return ui.empty({ icon: 'clock-rotate-left', title: 'Nothing decided yet', text: 'Approved, refused and withdrawn requests, and changes made directly by the super administrator, appear here.' });
    const tone = { approved: 'ok', rejected: 'bad', withdrawn: '', stale: 'warn', reversed: 'warn' }; const label = { approved: 'Approved', rejected: 'Refused', withdrawn: 'Withdrawn', stale: 'Out of date', reversed: 'Reversed' };
    return el('div', { class: 'card' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ...['When', 'What', 'Change', 'Asked by', 'Decision', 'Decided by', 'Note', ''].map(h => el('th', {}, h)))),
      el('tbody', {}, ...list.map(r => el('tr', {},
        el('td', { class: 'nowrap' }, when(r.decided_at || r.created_at)), el('td', {}, r.target_label),
        el('td', { class: 'small' }, Object.keys(r.changes).map(k => `${E.fieldLabel(k)}: ${E.show(r.changes[k].from)} → ${E.show(r.changes[k].to)}`).join('; ')),
        el('td', {}, who(r.requested_by)),
        el('td', {}, ui.badge(r.auto && r.status === 'approved' ? 'Done directly' : (label[r.status] || r.status), tone[r.status])),
        el('td', {}, r.decided_by ? who(r.decided_by) : '—'),
        el('td', { class: 'small muted' }, r.status === 'reversed' ? `Reversed by ${who(r.reversed_by)}: ${r.reverse_note || ''}` : (r.reason && r.auto ? r.reason : r.decision_note) || '—'),
        el('td', {}, isSuper() && r.status === 'approved' ? el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => reverse(r) }, icon('rotate-left'), ' Reverse') : null)))))));
  }

  function draw(){
    const waiting = rows.filter(r => r.status === 'pending'), done = rows.filter(r => r.status !== 'pending');
    const body = tab === 'waiting'
      ? (waiting.length ? el('div', { class: 'stack' }, ...waiting.map(waitingCard)) : ui.empty({ icon: 'circle-check', title: 'Nothing is waiting', text: 'When someone asks to change locked or inactive data, it appears here for approval.' }))
      : historyTable(done);
    host.replaceChildren(ELF.shell.pageHead({ title: 'Approvals', sub: 'Changes to closed years, locked terms and locked marks are never written directly. They wait here until the super administrator approves.' }),
      el('div', { class: 'stack' }, ui.tabs([{ id: 'waiting', label: 'Waiting', count: waiting.length }, { id: 'done', label: 'Decided' }], tab, id => { tab = id; draw(); }), body));
  }

  ELF.pages.approvals = { async render(root){ host = root; tab = 'waiting'; host.replaceChildren(el('p', { class: 'muted' }, 'Loading requests…')); await refresh(); } };
})();
