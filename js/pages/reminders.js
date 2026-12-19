// Reminders: a private to-do list for each person, with due dates.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const PR = { high: ['High', 'bad'], normal: ['Normal', 'info'], low: ['Low', 'warn'] };
  const day = s => new Date(s + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  let host = null, showDone = false;

  async function load(){
    try { put(host, D.skeleton()); const list = await rpc('_rem_list', { p_show_done: showDone }); draw(list); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(list){
    const late = list.filter(r => r.overdue).length;
    put(host, ELF.shell.pageHead({ title: 'Reminders', sub: late ? `${late} overdue` : 'Only you can see these.', actions: [el('button', { class: 'btn btn--primary', onclick: () => edit(null) }, icon('plus'), 'New reminder')] }),
      el('div', { class: 'stu-chips nf-tabs' }, el('button', { type: 'button', class: 'chip' + (!showDone ? ' is-on' : ''), onclick: () => { showDone = false; load(); } }, 'To do'), el('button', { type: 'button', class: 'chip' + (showDone ? ' is-on' : ''), onclick: () => { showDone = true; load(); } }, 'Including done')),
      list.length ? el('div', { class: 'rm-list' }, list.map(r => el('div', { class: 'rm-item' + (r.done ? ' is-done' : '') + (r.overdue ? ' is-late' : '') },
        el('button', { class: 'rm-check', 'aria-label': r.done ? 'Mark as not done' : 'Mark as done', onclick: async () => { if (await ui.act(null, () => rpc('_rem_done', { p_id: r.id, p_done: !r.done }), null) != null) { ELF.bell && ELF.bell.refresh(); load(); } } }, r.done ? icon('circle-check') : icon('circle')),
        el('div', { class: 'rm-tx' }, el('b', {}, r.title), r.note ? el('small', {}, r.note) : null),
        el('div', { class: 'rm-r' }, r.due ? el('small', { class: r.overdue ? 'rm-late' : '' }, (r.overdue ? 'Overdue · ' : '') + day(r.due)) : null, ui.badge(PR[r.priority][0], PR[r.priority][1]),
          el('button', { class: 'btn btn--ghost btn--sm', 'aria-label': 'Edit reminder', onclick: () => edit(r) }, icon('pen'))))))
        : ui.empty({ icon: 'list-check', title: 'Nothing to remember', text: 'Add a reminder with a due date and it will show on the bell when it is due.' }));
  }
  function edit(r){
    const t = ui.field({ label: 'What to remember', type: 'text', value: r ? r.title : '' });
    const n = ui.field({ label: 'Note (optional)', type: 'textarea', value: r && r.note || '' });
    const d = ui.field({ label: 'Due date (optional)', type: 'date', value: r && r.due || '' });
    const p = ui.field({ label: 'Priority', type: 'select', value: r ? r.priority : 'normal', options: [{ value: 'high', label: 'High' }, { value: 'normal', label: 'Normal' }, { value: 'low', label: 'Low' }] });
    ui.modal({ title: r ? 'Edit reminder' : 'New reminder', body: el('div', { class: 'stack' }, t.wrap, n.wrap, d.wrap, p.wrap), actions: [
      r ? { label: 'Delete', kind: 'ghost', close: false, onclick: async (e, api) => { if (await ui.act(null, () => rpc('_rem_delete', { p_id: r.id }), 'Deleted.') != null) { api.close(); ELF.bell && ELF.bell.refresh(); load(); } return false; } } : { label: 'Cancel', kind: 'ghost' },
      { label: 'Save', kind: 'primary', close: false, onclick: async (e, api) => { const v = await ui.act(e.currentTarget, () => rpc('_rem_save', { p_id: r ? r.id : null, p_title: t.value(), p_note: n.value(), p_due: d.value() || null, p_priority: p.value() }), 'Saved.'); if (v != null) { api.close(); ELF.bell && ELF.bell.refresh(); load(); } return false; } }] });
  }
  ELF.pages['reminders'] = { render(root){ host = root; showDone = false; load(); } };
})();
