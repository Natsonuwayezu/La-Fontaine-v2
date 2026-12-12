// Starts the app: apply theme, then either resume a valid session or show the sign-in card.
(function(){
  const t = ELF.store.pref.get('theme', 'light'); document.documentElement.setAttribute('data-theme', t);

  // nothing fails silently
  window.addEventListener('unhandledrejection', e => { console.error(e.reason); if (ELF.ui && ELF.state.user) ELF.ui.toast((e.reason && e.reason.message) || 'Something went wrong.', 'bad'); });
  window.addEventListener('error', e => { console.error(e.error || e.message); });

  document.addEventListener('DOMContentLoaded', async () => {
    await ELF.state.loadPublicSettings();
    if (ELF.store.token.get()) {
      try { const r = await ELF.auth.whoami(); if (r && r.ok) { ELF.state.user = r.user; ELF.login.runLoader(); return; } } catch {}
      ELF.store.token.clear();
    }
    ELF.login.show();
  });
})();
