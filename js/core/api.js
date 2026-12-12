// One door to the database. Every call sends the public key plus the session key header.
(function(){
  const A = ELF.api = {};
  class ApiError extends Error { constructor(msg, o = {}){ super(msg); this.name = 'ApiError'; Object.assign(this, o); } }
  A.ApiError = ApiError;

  function headers(extra){
    const c = ELF.config, t = ELF.store.token.get();
    const h = { apikey: c.anonKey, Authorization: 'Bearer ' + c.anonKey, 'Content-Type': 'application/json', ...extra };
    if (t) h[c.tokenHeader] = t;
    return h;
  }
  async function call(url, opts){
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ELF.config.requestTimeoutMs);
    let res;
    try { res = await fetch(url, { ...opts, signal: ctl.signal }); }
    catch (e) { throw new ApiError(e.name === 'AbortError' ? 'The server took too long to answer.' : 'No connection to the server.', { network: true }); }
    finally { clearTimeout(timer); }
    const text = await res.text(); let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) throw new ApiError((body && (body.message || body.error)) || ('Server error ' + res.status), { status: res.status, code: body && body.code, body });
    return body;
  }
  A.rest = (path, { method = 'GET', body, prefer } = {}) =>
    call(ELF.config.supabaseUrl + '/rest/v1/' + path, { method, headers: headers(prefer ? { Prefer: prefer } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  A.rpc = (fn, args) => A.rest('rpc/' + fn, { method: 'POST', body: args || {} });
  A.select = (table, query = 'select=*') => A.rest(table + '?' + query);
  A.insert = (table, rows) => A.rest(table, { method: 'POST', body: rows, prefer: 'return=representation' });
  A.update = (table, match, patch) => A.rest(table + '?' + match, { method: 'PATCH', body: patch, prefer: 'return=representation' });
  A.remove = (table, match) => A.rest(table + '?' + match, { method: 'DELETE', prefer: 'return=representation' });

  A.passkey = (action, extra) => call(ELF.config.passkeyUrl, { method: 'POST', headers: headers(), body: JSON.stringify({ action, ...(extra || {}) }) });
})();
