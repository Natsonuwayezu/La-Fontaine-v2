// The bell in the top bar: shows how many notifications are unread plus reminders that are due, refreshed every minute.
(function(){
  let timer = null;
  async function refresh(){
    const b = document.getElementById('bell-badge'); if (!b || !ELF.state || !ELF.state.user) return;
    try {
      const c = await ELF.api.rpc('_notif_count', {}); const n = Number(c.unread || 0) + Number(c.reminders || 0);
      b.textContent = n > 99 ? '99+' : String(n); b.hidden = n === 0;
      const btn = document.getElementById('btn-bell'); if (btn) btn.title = n ? `${c.unread} unread, ${c.reminders} reminders due` : 'Notifications';
    } catch (e) { /* keep the last number; the bell must never break the page */ }
  }
  function start(){ stop(); refresh(); timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000); document.addEventListener('visibilitychange', onVis); }
  function onVis(){ if (!document.hidden) refresh(); }
  function stop(){ if (timer) clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', onVis); }
  // The overlay: the latest notifications open on top of whatever page the person is on.
  const ICON = { announcement: 'bullhorn', approval: 'circle-check', info: 'circle-info', warning: 'triangle-exclamation' };
  const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d === 1 ? 'yesterday' : d + ' days ago'; };
  let panel = null;
  function open(){
    if (panel) return;
    const { el, icon } = ELF.utils, ui = ELF.ui, rpc = (f, a) => ELF.api.rpc(f, a);
    const list = el('div', { class: 'bl-list' }, ui.skeleton ? ui.skeleton() : el('div', { class: 'bl-load' }, 'Loading…'));
    let only = false;
    const tabs = el('div', { class: 'bl-tabs' });
    async function load(){
      try {
        const rows = await rpc('_notif_list', { p_limit: 30, p_unread: only });
        const unread = rows.filter(n => !n.read).length;
        tabs.replaceChildren(
          el('button', { type: 'button', class: 'bl-tab' + (!only ? ' is-on' : ''), onclick: () => { only = false; load(); } }, 'All'),
          el('button', { type: 'button', class: 'bl-tab' + (only ? ' is-on' : ''), onclick: () => { only = true; load(); } }, 'Unread' + (only || !unread ? '' : ' (' + unread + ')')));
        list.replaceChildren(...(rows.length ? rows.map(n => el('button', { type: 'button', class: 'bl-item' + (n.read ? '' : ' is-new'), onclick: async () => {
            if (!n.read) { try { await rpc('_notif_read', { p_id: n.id }); } catch (e) {} refresh(); }
            m.close(); if (n.link) location.hash = n.link.startsWith('#') ? n.link : '#/' + n.link.replace(/^\/+/, '');
          } },
          el('span', { class: 'bl-ic' }, icon(ICON[n.kind] || 'bell')),
          el('span', { class: 'bl-tx' }, el('b', {}, n.title), n.body ? el('small', {}, n.body) : null),
          el('small', { class: 'bl-at' }, ago(n.at)))) : [el('div', { class: 'bl-none' }, icon('bell-slash'), el('b', {}, only ? 'Nothing unread' : 'No notifications yet'), el('small', {}, 'New announcements and updates will appear here.'))]));
      } catch (e) { list.replaceChildren(el('div', { class: 'bl-none' }, icon('triangle-exclamation'), el('b', {}, 'Could not load notifications'), el('small', {}, ELF.ui.errText ? ELF.ui.errText(e) : 'Please try again.'))); }
    }
    const m = ui.modal({ title: 'Notifications', body: el('div', { class: 'bl' }, tabs, list), onClose: () => { panel = null; refresh(); }, actions: [
      { label: 'Mark all read', kind: 'ghost', close: false, onclick: async () => { try { await rpc('_notif_read', { p_id: null }); } catch (e) {} refresh(); load(); return false; } },
      { label: 'Open all', kind: 'soft', onclick: () => { location.hash = '#/notifications'; } }] });
    panel = m; m.box.classList.add('modal--bell'); load();
  }
  ELF.bell = { start, stop, refresh, open };
})();
