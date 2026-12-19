// Notifications: everything that landed in the bell.
(function(){
  const { el, icon } = ELF.utils, D = ELF.dash, ui = ELF.ui;
  const rpc = (fn, a) => ELF.api.rpc(fn, a);
  const put = (node, ...k) => node.replaceChildren(...k.flat().filter(x => x != null && x !== false));
  const ICON = { announcement: 'bullhorn', approval: 'circle-check', info: 'circle-info' };
  const ago = s => { const m = Math.round((Date.now() - new Date(s)) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; return new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  let host = null, only = false;

  async function load(){
    try { put(host, D.skeleton()); const list = await rpc('_notif_list', { p_limit: 100, p_unread: only }); draw(list); } catch (e) { put(host, D.failed(e, load)); }
  }
  function draw(list){
    const unread = list.filter(n => !n.read).length;
    put(host, ELF.shell.pageHead({ title: 'Notifications', sub: unread ? `${unread} unread` : 'You are up to date.', actions: [
      el('button', { class: 'btn btn--soft', onclick: async () => { if (await ui.act(null, () => rpc('_notif_read', { p_id: null }), null) != null) { ELF.bell && ELF.bell.refresh(); load(); } } }, icon('check-double'), 'Mark all read'),
      el('button', { class: 'btn btn--ghost', onclick: async () => { if (await ui.act(null, () => rpc('_notif_clear', {}), 'Cleared.') != null) load(); } }, icon('broom'), 'Clear read')] }),
      el('div', { class: 'stu-chips nf-tabs' }, el('button', { type: 'button', class: 'chip' + (!only ? ' is-on' : ''), onclick: () => { only = false; load(); } }, 'All'), el('button', { type: 'button', class: 'chip' + (only ? ' is-on' : ''), onclick: () => { only = true; load(); } }, 'Unread')),
      list.length ? el('div', { class: 'nf-list' }, list.map(n => el('button', { type: 'button', class: 'nf-item' + (n.read ? '' : ' is-new'), onclick: async () => { if (!n.read) { await rpc('_notif_read', { p_id: n.id }).catch(() => {}); ELF.bell && ELF.bell.refresh(); } if (n.link) location.hash = n.link; else load(); } },
        el('span', { class: 'nf-ic' }, icon(ICON[n.kind] || 'bell')), el('span', { class: 'nf-tx' }, el('b', {}, n.title), n.body ? el('small', {}, n.body) : null), el('small', { class: 'nf-at' }, ago(n.at)))))
        : ui.empty({ icon: 'bell', title: only ? 'No unread notifications' : 'No notifications', text: 'New announcements and updates appear here.' }));
  }
  ELF.pages['notifications'] = { render(root){ host = root; only = false; load(); } };
})();
