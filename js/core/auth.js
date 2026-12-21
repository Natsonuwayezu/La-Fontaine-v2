(function(){
  const { b64uToBytes, bytesToB64u } = ELF.utils;
  const Au = ELF.auth = {};

  Au.login = async function(role, username, password){
    const r = await ELF.api.rpc('_login', { p_role: role, p_username: username || '', p_password: password });
    if (r && r.ok) { ELF.store.token.set(r.token); ELF.state.user = r.user; }
    return r;
  };
  Au.whoami = () => ELF.api.rpc('_whoami');
  Au.changePassword = (cur, next) => ELF.api.rpc('_change_password', { p_current: cur, p_new: next });

  Au.logout = async function(reason){
    try { if (ELF.store.token.get()) await ELF.api.rpc('_logout'); } catch {}
    ELF.store.token.clear(); await ELF.store.db.clear(); ELF.state.reset();
    if (ELF.shell && ELF.shell.stopIdle) ELF.shell.stopIdle(); if (ELF.bnav) ELF.bnav.unmount();
    location.hash = ''; ELF.login.show(reason ? { notice: reason } : {});
  };

  /* ───── fingerprint / face (passkey) ───── */
  const pk = Au.passkey = {};
  pk.status = () => ELF.api.passkey('status');
  pk.supported = () => !!(window.PublicKeyCredential && navigator.credentials);

  const ser = c => ({
    id: c.id, rawId: bytesToB64u(c.rawId), type: c.type,
    authenticatorAttachment: c.authenticatorAttachment || undefined,
    clientExtensionResults: c.getClientExtensionResults ? c.getClientExtensionResults() : {}
  });

  // code = the one-time code made on an already confirmed device (only needed when adding another device)
  pk.register = async function(code){
    const { options } = await ELF.api.passkey('register_begin', code ? { code } : undefined);
    const pub = { ...options, challenge: b64uToBytes(options.challenge),
      user: { ...options.user, id: b64uToBytes(options.user.id) },
      excludeCredentials: (options.excludeCredentials || []).map(c => ({ ...c, id: b64uToBytes(c.id) })) };
    const c = await navigator.credentials.create({ publicKey: pub });
    const response = { ...ser(c), response: { clientDataJSON: bytesToB64u(c.response.clientDataJSON), attestationObject: bytesToB64u(c.response.attestationObject),
      transports: c.response.getTransports ? c.response.getTransports() : undefined } };
    return ELF.api.passkey('register_finish', { response });
  };

  pk.verify = async function(){
    const { options } = await ELF.api.passkey('auth_begin');
    const pub = { ...options, challenge: b64uToBytes(options.challenge), allowCredentials: (options.allowCredentials || []).map(c => ({ ...c, id: b64uToBytes(c.id) })) };
    const c = await navigator.credentials.get({ publicKey: pub });
    const response = { ...ser(c), response: { clientDataJSON: bytesToB64u(c.response.clientDataJSON), authenticatorData: bytesToB64u(c.response.authenticatorData),
      signature: bytesToB64u(c.response.signature), userHandle: c.response.userHandle ? bytesToB64u(c.response.userHandle) : undefined } };
    return ELF.api.passkey('auth_finish', { response });
  };

  // friendly text for what the browser can throw
  pk.explain = function(e){
    if (e && e.name === 'NotAllowedError') return 'The check was cancelled or timed out. Try again.';
    if (e && e.name === 'InvalidStateError') return 'This device is already registered.';
    if (e && e.name === 'NotSupportedError') return 'This browser cannot use the fingerprint or face check. Try Chrome or Safari.';
    if (e && e.network) return e.message;
    const m = { origin_not_allowed: 'This web address is not allowed for the fingerprint check yet.', unauthorized: 'Your session ended. Please sign in again.', verify_first: 'Confirm with your registered device first, or use a code made on it.', code_invalid: 'That code is wrong, already used or out of time. Make a new one on your confirmed device.', device_limit: 'This account already has 3 devices. Remove one first.', locked: 'Too many wrong codes. Wait 15 minutes and try again.',
      challenge_expired: 'That took too long. Try again.', verification_failed: 'The check did not match. Try again.', no_passkey: 'No device is registered on this address yet.', server_error: 'The server had a problem. Try again.' };
    return m[e && e.message] || (e && e.message) || 'The check did not work. Try again.';
  };
})();
