// The sign-in card (3 steps) and the loader that follows it.
(function(){
  const { el, icon, $, greeting, firstName, roleLabel, sleep } = ELF.utils;
  const L = ELF.login = {};

  const ROLES = [
    { id: 'administrator', name: 'Administrator', desc: 'School oversight and management', icon: 'user-shield' },
    { id: 'teacher',       name: 'Teacher',       desc: 'Marks, registers and attendance',  icon: 'chalkboard-user' },
    { id: 'accountant',    name: 'Accountant',    desc: 'Fees, payments and receipts',      icon: 'coins' }
  ];
  let notice = null, picked = null;

  const S = () => ELF.state;
  const footer = () => el('div', { class: 'card-e__foot' }, el('span', { class: 'motto' }, S().motto()), el('small', {}, S().location()));
  const shell = (...kids) => {
    const page = el('div', { class: 'entry' }, ELF.config.env === 'test' ? el('span', { class: 'entry__env' }, 'TEST DATABASE') : null, ...kids);
    document.documentElement.classList.add('is-entry'); $('#app').replaceChildren(page); return page;
  };
  const dots = n => el('span', { class: 'dots' }, [1, 2, 3].map(i => el('i', { class: i <= n ? 'on' : '' })));
  const stepLab = n => el('div', { class: 'step-lab' }, el('span', {}, 'Step ' + n), dots(n));
  const msgBox = (text, ok) => el('div', { class: 'form-msg' + (ok ? ' ok' : ''), role: 'alert' }, icon(ok ? 'circle-check' : 'circle-exclamation'), el('span', {}, text));
  function card(...kids){
    return el('div', { class: 'card-e' }, ELF.ui.logo('emblem'),
      el('div', { class: 'brand' }, el('h1', { class: 'brand__name' }, S().schoolName()), el('p', { class: 'brand__tag' }, S().tagline())),
      el('div', { class: 'rule' }), ...kids, footer());
  }
  const swap = (step) => { const c = $('.card-e .stepbox'); if (c) c.replaceWith(step); };

  /* ── step 1: who are you ── */
  function step1(){
    const box = el('div', { class: 'stepbox' }, stepLab(1), el('h2', {}, greeting() + '.'), el('p', { class: 'lead' }, 'Choose how you sign in.'));
    if (notice) { box.appendChild(msgBox(notice, false)); notice = null; }
    box.appendChild(el('div', { class: 'roles' }, ROLES.map(r => el('button', { class: 'role', type: 'button', onclick: () => { picked = r; swap(step2()); setTimeout(() => { const f = $('.card-e input'); f && f.focus(); }, 30); } },
      el('span', { class: 'role__ico' }, icon(r.icon)), el('span', {}, el('b', {}, r.name), el('small', {}, r.desc)), icon('chevron-right')))));
    return box;
  }

  /* ── step 2: details ── */
  function step2(){
    const needUser = picked.id !== 'administrator';
    const user = needUser ? el('input', { class: 'input', id: 'f-user', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true }) : null;
    const pw = el('input', { class: 'input', id: 'f-pw', type: 'password', autocomplete: 'current-password', required: true });
    const eye = el('button', { class: 'eye', type: 'button', 'aria-label': 'Show password', onclick: () => { const s = pw.type === 'password'; pw.type = s ? 'text' : 'password'; eye.firstChild.className = 'fa-solid fa-' + (s ? 'eye-slash' : 'eye'); } }, icon('eye'));
    const holder = el('div', {});
    const btn = el('button', { class: 'btn btn--gold btn--block', type: 'submit' }, 'Sign in');
    const form = el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); holder.replaceChildren();
      if ((needUser && !user.value.trim()) || !pw.value) return holder.appendChild(msgBox(needUser ? 'Enter your username and password.' : 'Enter the administrator password.'));
      try {
        const r = await ELF.ui.busy(btn, () => ELF.auth.login(picked.id, needUser ? user.value.trim() : '', pw.value));
        pw.value = '';
        if (!r.ok) {
          const m = { locked: 'Too many wrong attempts. Wait 15 minutes and try again.', ambiguous: 'This password belongs to more than one administrator account. Ask the super administrator to change one of them.' };
          return holder.appendChild(msgBox(r.error || m[r.code] || 'That did not work. Try again.'));
        }
        r.needs_mfa ? (swap(step3()), runStep3()) : L.runLoader();
      } catch (x) { holder.appendChild(msgBox(x.message)); }
    } },
      needUser ? el('div', { class: 'field' }, el('label', { for: 'f-user' }, 'Username'), user) : null,
      el('div', { class: 'field' }, el('label', { for: 'f-pw' }, needUser ? 'Password' : 'Administrator password'), el('div', { class: 'input-wrap' }, pw, eye)), holder, btn);
    return el('div', { class: 'stepbox' }, stepLab(2),
      el('button', { class: 'linkbtn', type: 'button', onclick: () => swap(step1()) }, icon('chevron-left'), 'Back'),
      el('div', {}, el('span', { class: 'chip' }, icon(picked.icon), picked.name)),
      el('h2', {}, needUser ? 'Your details' : 'Your password'),
      el('p', { class: 'lead' }, needUser ? 'Enter the username and password you were given.' : 'The system recognises your role from the password.'), form);
  }

  /* ── step 3: fingerprint or face (super administrator only) ── */
  function step3(){
    return el('div', { class: 'stepbox center', id: 'step3' }, stepLab(3),
      el('h2', {}, 'Confirm it is you'), el('p', { class: 'lead', id: 's3-lead' }, 'Checking this device…'),
      el('div', { class: 'bio', id: 's3-bio' }, el('div', { class: 'bio__ring' }, icon('fingerprint'))),
      el('div', { id: 's3-msg' }), el('div', { id: 's3-act' }));
  }
  async function runStep3(auto = true){
    const lead = $('#s3-lead'), msg = $('#s3-msg'), act = $('#s3-act'), bio = $('#s3-bio');
    const back = () => el('button', { class: 'linkbtn', type: 'button', onclick: () => { ELF.store.token.clear(); swap(step1()); } }, icon('chevron-left'), 'Start again');
    const fail = e => { msg.replaceChildren(msgBox(ELF.auth.passkey.explain(e))); };
    if (!ELF.auth.passkey.supported()) { lead.textContent = ''; msg.replaceChildren(msgBox('This browser cannot do the fingerprint or face check. Use Chrome or Safari on a device with a screen lock.')); act.replaceChildren(back()); return; }
    let mode;
    try { mode = (await ELF.auth.passkey.status()).mode; } catch (e) { lead.textContent = ''; fail(e); act.replaceChildren(back()); return; }
    const reg = mode === 'register';
    lead.textContent = reg ? 'First time on this address. Register this device now: it takes a few seconds.' : 'Use the fingerprint or face check on this device. It may ask for the screen lock instead.';
    const go = el('button', { class: 'btn btn--gold btn--block', type: 'button' }, icon('fingerprint'), reg ? 'Set up this device' : 'Try again');
    const run = async () => { msg.replaceChildren(); go.hidden = true;
      if (!reg) lead.textContent = 'Waiting for your fingerprint, face or screen lock…';
      try { await ELF.ui.busy(go, () => reg ? ELF.auth.passkey.register() : ELF.auth.passkey.verify());
        bio.classList.add('is-ok'); lead.textContent = 'Confirmed.'; await sleep(450); L.runLoader();
      } catch (e) { go.hidden = false; if (!reg) lead.textContent = 'The check did not finish.'; fail(e); } };
    go.onclick = run;
    const parts = [go];
    if (!reg) parts.push(el('div', {}, el('button', { class: 'linkbtn', type: 'button', onclick: () => newDevice() }, icon('mobile-screen'), 'New device? Use a code from another device')));
    parts.push(el('div', {}, back())); act.replaceChildren(...parts);
    // a device that is already registered goes straight to the fingerprint or screen-lock prompt, with no extra click
    if (!reg && auto) { go.hidden = true; await sleep(350); run(); } else go.focus();

    // a device that is not registered yet: type the code that a confirmed device showed under "My devices"
    function newDevice(){
      const code = el('input', { class: 'input', id: 's3-code', placeholder: 'XXXX-XXXX', autocomplete: 'off', maxlength: 9, style: { textAlign: 'center', letterSpacing: '.18em', textTransform: 'uppercase' } });
      const reg2 = el('button', { class: 'btn btn--gold btn--block', type: 'button' }, icon('fingerprint'), 'Register this device');
      reg2.onclick = async () => { msg.replaceChildren();
        try { await ELF.ui.busy(reg2, () => ELF.auth.passkey.register(code.value));
          bio.classList.add('is-ok'); lead.textContent = 'This device is registered.'; await sleep(450); L.runLoader();
        } catch (e) { fail(e); } };
      lead.textContent = 'On a device that is already confirmed, open your name menu, then My devices, then Add another device. Type the code it shows. It works once, for 10 minutes.';
      act.replaceChildren(el('div', { class: 'field' }, code), reg2, el('div', {}, el('button', { class: 'linkbtn', type: 'button', onclick: () => runStep3(false) }, icon('chevron-left'), 'Back')));
      code.focus();
    }
  }

  L.show = function(opts = {}){
    notice = opts.notice || null; picked = null;
    document.documentElement.setAttribute('data-theme', 'light'); // entry screens are always dark by design; app theme restores after sign-in
    shell(card(step1()));
  };

  /* ── loader ── */
  L.runLoader = async function(){
    const u = ELF.state.user || {}; const steps = ELF.state.STEPS;
    const orb = ELF.uk.loader3d({ scale: window.innerWidth < 480 ? .5 : .62 });
    const logo = el('div', { class: 'ld-logo' }, ELF.ui.logo('emblem'));
    const hello = el('h2', { class: 'hello' }); hello.append(greeting() + ', ', el('em', {}, firstName(u.name) || ''), '.');
    const sub = el('p', { class: 'hello-sub' }, roleLabel(u.role));
    const tick = el('div', { class: 'ld-tick', 'aria-live': 'polite' });
    const bar = el('div', { class: 'bar' }, el('i', {}));
    const err = el('div', {}); const actions = el('div', { class: 'actions' });
    shell(el('div', { class: 'loader' }, logo, el('div', { class: 'ld-orb' }, orb), hello, sub, tick, bar, err, actions, el('span', { class: 'motto' }, S().motto())));
    const setP = p => { const i = $('.bar i'); if (i) i.style.width = (p * 100) + '%'; };

    // one line at a time: a new line rises from the bottom, older lines slide up and fade out behind the loader
    const lines = {}; let q = Promise.resolve();
    const ico = st => st === 'done' ? '<i class="fa-solid fa-check"></i>' : st === 'fail' ? '<i class="fa-solid fa-xmark"></i>' : '';
    const addLine = (id, text) => { const li = el('div', { class: 'ld-line run' }, el('span', { class: 'ld-ic' }), el('span', {}, text));
      [...tick.children].forEach((n, k, all) => { const age = all.length - k; n.style.setProperty('--age', age); if (age > 3) n.remove(); });
      tick.appendChild(li); li.style.setProperty('--age', 0); lines[id] = li; return li; };
    const queue = (ms, fn) => { q = q.then(async () => { fn(); await sleep(ms); }); return q; };
    const mark = (i, state, e) => { const s2 = steps[i]; if (!s2) return;
      if (state === 'run') queue(240, () => addLine(s2.id, s2.label + '…'));
      else queue(170, () => { const li = lines[s2.id] || addLine(s2.id, s2.label); li.className = 'ld-line ' + state; li.firstChild.innerHTML = ico(state); li.lastChild.textContent = s2.label; if (state === 'done') setP((i + 1) / steps.length); }); };

    async function attempt(){
      err.replaceChildren(); actions.replaceChildren(); tick.replaceChildren(); Object.keys(lines).forEach(k => delete lines[k]); q = Promise.resolve(); setP(0);
      try { await S().loadAll(mark); await q; }
      catch (e) {
        await q;
        err.replaceChildren(msgBox(e.message || 'Something went wrong.'));
        actions.replaceChildren(el('button', { class: 'btn btn--gold', onclick: attempt }, 'Try again'), el('button', { class: 'btn btn--ghost', style: { color: '#eaf0ff', borderColor: 'rgba(255,255,255,.2)' }, onclick: () => { orb.stop(); ELF.auth.logout(); } }, 'Sign out'));
        return;
      }
      sub.textContent = roleLabel(u.role) + ' · ' + S().termLabel();
      await queue(200, () => { const li = addLine('ready', 'Everything is ready'); li.className = 'ld-line done'; li.firstChild.innerHTML = ico('done'); setP(1); });
      await sleep(650);
      const L1 = $('.loader'); if (L1) L1.classList.add('is-out'); await sleep(420);
      orb.stop();
      document.documentElement.classList.remove('is-entry');
      document.documentElement.setAttribute('data-theme', ELF.store.pref.get('theme', S().settings.default_theme || 'light'));
      ELF.shell.mount(); ELF.router.start();
    }
    attempt();
  };
})();
