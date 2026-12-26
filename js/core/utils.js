(function(){
  const U = ELF.utils = {};

  U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // el('div', {class:'x', onclick:fn, 'data-id':1}, 'text', childNode, ...)
  U.el = function(tag, props, ...kids){
    const n = document.createElement(tag);
    for (const [k,v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;            // only for trusted, static markup
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      n.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
    }
    return n;
  };
  U.icon = (name, extra) => U.el('i', { class: `fa-solid fa-${name}${extra ? ' ' + extra : ''}`, 'aria-hidden': 'true' });
  U.$  = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.sleep = ms => new Promise(r => setTimeout(r, ms));
  U.debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  U.hourInKigali = () => Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: ELF.config.tz }).format(new Date())) % 24;
  U.greeting = () => { const h = U.hourInKigali(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
  U.todayLong = () => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: ELF.config.tz }).format(new Date());

  // "Natson UWAYEZU" -> Natson, "UWAYO GANZA Eugene" -> Eugene, "NATSON" -> Natson
  U.firstName = function(full){
    const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    const mixed = parts.find(p => /[a-z]/.test(p));
    const pick = mixed || parts[parts.length - 1];
    return pick.charAt(0).toUpperCase() + pick.slice(1).toLowerCase();
  };
  U.initials = function(full){
    const p = String(full || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  };
  U.ROLES = { super_admin: 'Super administrator', admin: 'Administrator', teacher: 'Teacher', accountant: 'Accountant' };
  U.roleLabel = r => U.ROLES[r] || r || '';

  U.fmtDate = d => d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ELF.config.tz }).format(new Date(d)) : '';
  U.fmtDateTime = d => d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: ELF.config.tz }).format(new Date(d)) : '';
  U.fmtNum = n => new Intl.NumberFormat('en-GB').format(n ?? 0);

  // base64url <-> bytes (used by the fingerprint step)
  U.b64uToBytes = s => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'); const p = atob(t + '='.repeat((4 - t.length % 4) % 4)); return Uint8Array.from(p, c => c.charCodeAt(0)); };
  U.bytesToB64u = b => { let s = ''; new Uint8Array(b).forEach(x => s += String.fromCharCode(x)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
})();

// A page that passes null or false to append / replaceChildren would show the word "null" or "false" on screen.
// These two methods now skip empty values, so a conditional piece of a page can simply be null.
(function(){
  ['append', 'prepend', 'replaceChildren'].forEach(fn => {
    [Element.prototype, DocumentFragment.prototype].forEach(proto => {
      const orig = proto[fn]; if (!orig || orig.__safe) return;
      const safe = function(...nodes){ return orig.apply(this, nodes.filter(n => n !== null && n !== undefined && n !== false)); };
      safe.__safe = true; proto[fn] = safe;
    });
  });
})();
