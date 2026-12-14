// Devices for the fingerprint / face check (super administrator).
// ELF.devices.open(userId, name, mine): lists the registered devices with Remove. When it is your own list
// it also offers "Add another device": a one-time code, valid 10 minutes, typed on the new device after its password.
(function(){
  const { el, icon, fmtDate, fmtDateTime } = ELF.utils; const ui = ELF.ui;
  const D = ELF.devices = {};
  const MAX = 3;

  D.list = userId => ELF.api.rpc('_list_devices', { p_user: userId });

  D.open = async function(userId, name, mine){
    const body = el('div', { class: 'stack' }); let timer = null;
    const m = ui.modal({ title: mine ? 'My devices' : 'Devices · ' + name, wide: true, body, onClose: () => { if (timer) clearInterval(timer); },
      actions: [{ label: 'Close', kind: 'ghost' }] });

    async function draw(codeBox){
      let rows = [];
      try { rows = (await D.list(userId)) || []; } catch (e) { body.replaceChildren(ui.alert('bad', 'Could not load the devices', ui.errText(e))); return; }
      const here = location.hostname;
      const table = rows.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Web address'), el('th', {}, 'Added'), el('th', {}, 'Last used'), el('th', {}))),
        el('tbody', {}, ...rows.map(d => el('tr', {},
          el('td', {}, d.site, d.site === here ? ui.badge('This address', 'ok') : null), el('td', {}, fmtDate(d.added)), el('td', {}, d.last_used ? fmtDateTime(d.last_used) : 'Not used yet'),
          el('td', { class: 'actions-cell' }, el('button', { class: 'btn btn--ghost btn--sm', onclick: e => remove(e.currentTarget, d) }, icon('trash'), 'Remove')))))))
        : ui.empty({ icon: 'fingerprint', title: 'No device registered', text: 'The next sign-in with the super administrator password will ask to set one up.' });
      const parts = [el('p', { class: 'muted' }, `${rows.length} of ${MAX} devices. Each device is tied to the web address it was registered on.`), table];
      if (mine) {
        parts.push(el('div', { class: 'card' }, el('div', { class: 'card__body stack' },
          el('b', {}, 'Add another device'),
          el('p', { class: 'muted small' }, 'Make a code here, then on the new device sign in with your password and choose "New device? Use a code from another device". The code works once.'),
          codeBox || el('div', {}, el('button', { class: 'btn', disabled: rows.length >= MAX, onclick: e => makeCode(e.currentTarget) }, icon('mobile-screen'), 'Make a code'),
            rows.length >= MAX ? el('span', { class: 'muted small', style: { marginLeft: '10px' } }, 'Remove a device first.') : null))));
      }
      body.replaceChildren(...parts);
    }

    async function remove(btn, d){
      if (!(await ui.confirm({ title: 'Remove this device?', message: `It stops working for the fingerprint check on ${d.site}. You can add it again with a code.`, confirmLabel: 'Remove device', danger: true }))) return;
      const r = await ui.act(btn, () => ELF.api.rpc('_remove_device', { p_credential: d.id }), 'Device removed.');
      if (r) draw();
    }

    async function makeCode(btn){
      const r = await ui.act(btn, () => ELF.api.rpc('_create_device_code', {}));
      if (!r) return;
      const left = el('span', { class: 'muted small' }); const end = new Date(r.expires_at).getTime();
      const box = el('div', { class: 'codebox' }, el('div', { class: 'codebox__code' }, r.code), left, el('div', {}, el('button', { class: 'btn btn--ghost btn--sm', onclick: () => draw() }, 'Done')));
      const tick = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); left.textContent = s ? `Valid for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'This code has expired. Make a new one.'; if (!s && timer) { clearInterval(timer); timer = null; } };
      tick(); if (timer) clearInterval(timer); timer = setInterval(tick, 1000);
      draw(box);
    }
    draw();
  };
})();
