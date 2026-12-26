(function(){
  const { el, icon, $ } = ELF.utils;
  const ui = ELF.ui = {};

  ui.toast = function(message, type = 'info', opts = {}){
    const root = $('#toasts'); if (!root) return;
    const ico = { ok: 'circle-check', bad: 'circle-exclamation', warn: 'triangle-exclamation', info: 'circle-info' }[type] || 'circle-info';
    const t = el('div', { class: `toast toast--${type}`, role: 'status' }, icon(ico),
      el('div', { class: 'toast__body' }, opts.title ? el('div', { class: 'toast__title' }, opts.title) : null, el('div', {}, message),
        opts.action ? el('button', { class: 'toast__act', onclick: () => { opts.action.run(); close(); } }, opts.action.label) : null),
      el('button', { 'aria-label': 'Dismiss', onclick: () => close() }, icon('xmark')));
    function close(){ t.classList.add('is-out'); setTimeout(() => t.remove(), 220); }
    root.appendChild(t);
    if (opts.sticky !== true) setTimeout(close, opts.ms || (type === 'bad' ? 7000 : 4000));
    return { close };
  };

  // ui.modal({title, body:Node, actions:[{label, kind, onclick, close:true}], wide})
  ui.modal = function({ title, body, actions = [], wide = false, onClose }){
    const root = $('#modal-root');
    const prevFocus = document.activeElement;
    function close(){ back.remove(); document.removeEventListener('keydown', esc); if (prevFocus && prevFocus.focus) prevFocus.focus(); if (onClose) onClose(); }
    const esc = e => { if (e.key === 'Escape') close(); };
    // An action with kit: 'send' is drawn with the paper-plane Send button from the UI kit (used for Save, Send, Submit).
    const foot = el('div', { class: 'modal__foot' }, actions.map(a => {
      const run = async e => { if (a.onclick) { const keep = await a.onclick(e, api); if (keep === false) return false; } if (a.close !== false) close(); return true; };
      if (a.kit === 'send' && ELF.uk) return ELF.uk.sendButton({ label: a.label, small: true, resetAfter: 900, onClick: () => run({ currentTarget: null, target: null, preventDefault(){} }) });
      return el('button', { class: `btn ${a.kind ? 'btn--' + a.kind : ''}`, onclick: run }, a.label);
    }));
    const box = el('div', { class: 'modal' + (wide ? ' modal--wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('div', { class: 'modal__head' }, el('h3', { class: 'modal__title' }, title), el('button', { class: 'btn btn--ghost btn--icon btn--sm', 'aria-label': 'Close', onclick: close }, icon('xmark'))),
      el('div', { class: 'modal__body' }, body), actions.length ? foot : null);
    const back = el('div', { class: 'modal-back', onmousedown: e => { if (e.target === back) close(); } }, box);
    const api = { close, box, foot };
    root.appendChild(back); document.addEventListener('keydown', esc);
    const first = box.querySelector('input,select,textarea,button.btn:not(.btn--icon)'); if (first) first.focus();
    return api;
  };

  ui.confirm = ({ title, message, confirmLabel = 'Confirm', danger = false }) => new Promise(res => {
    let done = false; const finish = v => { if (!done) { done = true; res(v); } };
    ui.modal({ title, body: el('p', {}, message), onClose: () => finish(false),
      actions: [{ label: 'Cancel', kind: 'ghost', onclick: () => finish(false) }, { label: confirmLabel, kind: danger ? 'danger' : 'primary', onclick: () => finish(true) }] });
  });

  // button busy state while a promise runs
  ui.busy = async function(btn, work){
    const html = btn.innerHTML; btn.classList.add('is-busy'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    try { return await work(); } finally { btn.classList.remove('is-busy'); btn.disabled = false; btn.innerHTML = html; }
  };

  ui.alert = (type, title, text) => el('div', { class: `alert alert--${type}` }, icon({ ok: 'circle-check', bad: 'circle-exclamation', warn: 'triangle-exclamation', info: 'circle-info' }[type]),
    el('div', { class: 'alert__body' }, title ? el('strong', {}, title) : null, text || ''));

  ui.empty = ({ icon: ic = 'inbox', title, text, action }) => el('div', { class: 'empty' }, el('div', { class: 'empty__icon' }, icon(ic)), el('h3', {}, title), text ? el('p', {}, text) : null, action || null);

  ui.skeleton = (n = 4) => el('div', { class: 'page-loading' }, el('div', { class: 'skeleton', style: { height: '34px', width: '40%' } }),
    el('div', { class: 'grid grid--4' }, Array.from({ length: n }, () => el('div', { class: 'skeleton skeleton--card' }))));


  /* ───── small building blocks used by many pages ───── */
  ui.badge = (text, kind) => el('span', { class: 'badge' + (kind ? ' badge--' + kind : '') }, text);

  // ui.field({ label, type:'text|number|date|password|textarea|select|switch', value, options:[{value,label}], hint, placeholder, min, max, step, required })
  //   -> { wrap, input, value() }
  let fid = 0;
  ui.field = function(o){
    const id = 'fld-' + (++fid); let input;
    if (o.type === 'select') {
      input = el('select', { class: 'select', id }, (o.options || []).map(x => el('option', { value: x.value ?? '' }, x.label)));
      input.value = o.value == null ? '' : String(o.value);
    } else if (o.type === 'textarea') {
      input = el('textarea', { class: 'textarea', id, rows: o.rows || 3, placeholder: o.placeholder }); input.value = o.value || '';
    } else if (o.type === 'switch') {
      input = el('input', { type: 'checkbox', id }); input.checked = !!o.value;
      const wrap = el('div', { class: 'field row' }, el('label', { class: 'switch' }, input, el('span')), el('label', { for: id, style: { fontWeight: 500, color: 'var(--text)' } }, o.label), o.hint ? el('span', { class: 'field__hint' }, o.hint) : null);
      return { wrap, input, value: () => input.checked };
    } else {
      input = el('input', { class: 'input', id, type: o.type || 'text', placeholder: o.placeholder, min: o.min, max: o.max, step: o.step, autocomplete: 'off' });
      input.value = o.value == null ? '' : o.value;
    }
    if (o.disabled) input.disabled = true;
    const wrap = el('div', { class: 'field' }, el('label', { for: id }, o.label), input, o.hint ? el('span', { class: 'field__hint' }, o.hint) : null);
    return { wrap, input, value: () => input.type === 'checkbox' ? input.checked : input.value };
  };

  // ui.tabs([{id,label,count}], activeId, onPick) -> element
  ui.tabs = function(items, active, onPick){
    const nav = el('div', { class: 'tabs', role: 'tablist' });
    items.forEach(t => nav.appendChild(el('button', { class: 'tab' + (t.id === active ? ' is-active' : ''), role: 'tab', type: 'button', 'aria-selected': t.id === active ? 'true' : 'false',
      onclick: () => onPick(t.id) }, t.label, t.count != null ? el('span', { class: 'tab__count' }, String(t.count)) : null)));
    return nav;
  };

  // readable text for a failed call (database messages are not for parents or teachers)
  ui.errText = function(e){
    if (!e) return 'Something went wrong.';
    if (e.network) return e.message;
    if (e.message && e.message.indexOf('LOCKED:') === 0) return e.message.slice(7).trim() + ' It cannot be changed directly; send a request for approval.';
    if (e.code === '23505') return 'That already exists. Use a different code or name.';
    if (e.code === '23503') return 'It is still in use, so it cannot be removed.';
    if (e.code === '23514') return 'One of the values is not allowed.';
    if (e.code === '42501' || e.status === 401 || e.status === 403) return 'You are not allowed to do this.';
    // Database messages start with a code such as BAD_INPUT: or CLASH:. The person should read only the sentence.
    const m = e.message ? String(e.message).replace(/^(BAD_INPUT|INVALID|NOT_ALLOWED|NOT_FOUND|CLASH|BLOCKED|NOTHING|NOT_READY):\s*/, '') : '';
    return m || 'Something went wrong.';
  };

  // Run a change: busy button, error toast, success toast. Resolves to the result, or null if it failed.
  ui.act = async function(btn, fn, okMsg){
    try {
      const r = await (btn ? ui.busy(btn, fn) : fn());
      if (r && r.ok === false) { ui.toast(r.error || 'That did not work.', 'bad'); return null; }
      if (okMsg) ui.toast(okMsg, 'ok');
      return r === undefined ? true : r;
    } catch (e) { ui.toast(ui.errText(e), 'bad'); return null; }
  };

  ui.logo = function(cls = 'emblem'){
    const school = (ELF.state && ELF.state.schoolName()) || ELF.config.defaults.schoolName;
    const wrap = el('div', { class: cls }, el('span', {}, school.charAt(0)));
    const tries = [ELF.config.logo, 'assets/logo.png'].filter((v, i, a) => v && a.indexOf(v) === i);
    const next = () => {
      const src = tries.shift(); if (!src) return;          // nothing found: the letter stays
      const img = new Image(); img.alt = school;
      img.onload = () => { wrap.replaceChildren(img); wrap.classList.add('has-img'); };
      img.onerror = next;
      img.src = src;
    };
    next();
    return wrap;
  };
})();
