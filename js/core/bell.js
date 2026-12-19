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
  ELF.bell = { start, stop, refresh };
})();
