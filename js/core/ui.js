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
    const foot = el('div', { class: 'modal__foot' }, actions.map(a => el('button', { class: `btn ${a.kind ? 'btn--' + a.kind : ''}`, onclick: async e => {
      if (a.onclick) { const keep = await a.onclick(e, api); if (keep === false) return; }
      if (a.close !== false) close();
    } }, a.label)));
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
      actions: [{ label: 'Cancel', kind: 'ghost', onclick: () => finish(false) }, { label: confirmLabel, kind: danger ? 'danger' : '', onclick: () => finish(true) }] });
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

  ui.logo = function(cls = 'emblem'){
    const school = (ELF.state && ELF.state.schoolName()) || ELF.config.defaults.schoolName;
    const wrap = el('div', { class: cls }, el('span', {}, school.charAt(0)));
    const img = new Image(); img.alt = '';
    img.onload = () => { wrap.innerHTML = ''; wrap.appendChild(img); };
    img.src = 'assets/logo.png';
    return wrap;
  };
})();
