// Announcements: administrators write to staff; everyone reads what was sent to them.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const AUD = { all: 'Everyone', teachers: 'All teachers', accountants: 'Accountants', admins: 'Administrators', user: 'One person' };
  const when = s => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  let host = null;

  async function load(){
    try { put(host, D.skeleton()); const list = await rpc('_ann_list', { p_limit: 100 }); const can = ['super_admin', 'admin'].includes(ELF.state.user.role); draw(list, can); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(list, can){
    put(host, ELF.shell.pageHead({ title: 'Announcements', sub: can ? 'Messages to staff appear in their bell and here.' : 'Messages sent to you by the school.', actions: can ? [el('button', { class: 'btn btn--primary', onclick: compose }, icon('bullhorn'), 'New announcement')] : null }),
      list.length ? el('div', { class: 'an-list' }, list.map(a => el('article', { class: 'card an-item' },
        el('div', { class: 'an-item__h' }, el('b', {}, a.title), el('small', {}, `${when(a.at)} · ${a.from || 'School'}`)),
        el('p', { class: 'an-body' }, a.body),
        el('div', { class: 'an-item__f' }, can ? [ui.badge(a.audience === 'user' ? 'To ' + (a.to || 'one person') : AUD[a.audience], 'info'), el('small', {}, `${a.read} of ${a.sent} read`)] : null,
          can && (ELF.state.user.role === 'super_admin' || a.mine) ? el('button', { class: 'btn btn--ghost btn--sm', onclick: () => remove(a) }, icon('trash'), 'Delete') : null))))
        : ui.empty({ icon: 'bullhorn', title: 'No announcements', text: can ? 'Write one to reach your staff.' : 'Nothing has been sent to you yet.' }));
  }
  async function remove(a){
    if (await ui.confirm({ title: 'Delete this announcement?', message: 'It disappears from every inbox too.', confirmLabel: 'Delete', danger: true }) && await ui.act(null, () => rpc('_ann_delete', { p_id: a.id }), 'Deleted.') != null) load();
  }
  async function compose(){
    let people = []; try { people = await rpc('_ann_recipients', {}); } catch (e) { ui.toast(ui.errText(e), 'bad'); return; }
    const t = ui.field({ label: 'Title', type: 'text', value: '', placeholder: 'e.g. Staff meeting on Friday' });
    const au = ui.field({ label: 'Send to', type: 'select', value: 'teachers', options: Object.keys(AUD).map(k => ({ value: k, label: AUD[k] })) });
    const pe = ui.field({ label: 'Person', type: 'select', value: '', options: [{ value: '', label: 'Choose a person' }, ...people.map(p => ({ value: String(p.id), label: p.name }))] });
    const b = ui.field({ label: 'Message', type: 'textarea', value: '', placeholder: 'Write the message' });
    const sync = () => { pe.wrap.style.display = au.value() === 'user' ? '' : 'none'; }; au.input.onchange = sync; sync();
    ui.modal({ title: 'New announcement', body: el('div', { class: 'stack' }, t.wrap, au.wrap, pe.wrap, b.wrap), actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Send', kind: 'primary', kit: 'send', close: false, onclick: async (e, api) => {
      const r = await ui.act(e.currentTarget, () => rpc('_ann_send', { p_title: t.value(), p_body: b.value(), p_audience: au.value(), p_user: au.value() === 'user' ? Number(pe.value()) || null : null }), null);
      if (r != null) { api.close(); ui.toast(`Sent to ${r} ${r === 1 ? 'person' : 'people'}.`, 'ok'); ELF.bell && ELF.bell.refresh(); load(); } return false; } }] });
  }
  ELF.pages['announcements'] = { render(root){ host = root; load(); } };
})();
