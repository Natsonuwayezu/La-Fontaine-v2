// sms-passkey: fingerprint / face confirmation for the super admin of the school system.
// Flow: _login (SQL) creates a session with mfa_ok = false for a super admin. This function checks a
// device passkey (WebAuthn) and then sets mfa_ok = true. Until then the session can read nothing.
// Secrets to set in the Supabase dashboard (Edge Functions > Secrets):
//   SMS_ALLOWED_ORIGINS  comma list of exact site addresses, e.g.
//                        https://portal.ecoleslafontaine.com,https://rebuild.la-fontaine-v2.pages.dev
// Passkeys are tied to the site address, so a device must be registered once on each address.
// Deploy with JWT verification off (the browser sends the public key and the session header).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from 'npm:@simplewebauthn/server@10.0.1';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const ALLOWED = (Deno.env.get('SMS_ALLOWED_ORIGINS') ?? 'https://portal.ecoleslafontaine.com').split(',').map((s) => s.trim()).filter(Boolean);
const enc = new TextEncoder();

const b64u = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).split('+').join('-').split('/').join('_').split('=').join(''); };
const unb64u = (s: string) => { const t = s.split('-').join('+').split('_').join('/'); const p = atob(t + '='.repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(p, (c) => c.charCodeAt(0)); };
const asB64u = (x: any) => (typeof x === 'string' ? x : b64u(x));
// same hash as the SQL side: encode(digest(token, 'sha256'), 'hex')
async function sha256hex(s: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join(''); }

function cors(origin: string | null) {
  return { 'Access-Control-Allow-Origin': origin ?? ALLOWED[0], 'Access-Control-Allow-Headers': 'content-type, x-sms-token, apikey, authorization, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const okOrigin = origin && ALLOWED.includes(origin) ? origin : null;
  const H = cors(okOrigin);
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...H, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!okOrigin) return json({ error: 'origin_not_allowed' }, 403);
  const rpID = new URL(okOrigin).hostname;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }

  try {
    const token = req.headers.get('x-sms-token') ?? '';
    if (!token) return json({ error: 'unauthorized' }, 401);
    const hash = await sha256hex(token);
    const { data: s } = await db.from('_sessions').select('*').eq('token_hash', hash).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!s) return json({ error: 'unauthorized' }, 401);
    if (s.role !== 'super_admin') return json({ error: 'forbidden' }, 403);
    const { data: user } = await db.from('_users').select('id,name,username').eq('id', s.user_id).maybeSingle();
    if (!user) return json({ error: 'unauthorized' }, 401);

    const { data: keys } = await db.from('_passkeys').select('credential_id, transports').eq('user_id', user.id).eq('rp_id', rpID);
    const has = (keys ?? []).length > 0;

    const setChallenge = (challenge: string, purpose: string) => db.from('_challenges').upsert({ token_hash: hash, challenge, purpose, created_at: new Date().toISOString() });
    const takeChallenge = async (match: (p: string) => boolean): Promise<{ challenge: string; purpose: string } | null> => {
      const { data } = await db.from('_challenges').select('*').eq('token_hash', hash).maybeSingle();
      await db.from('_challenges').delete().eq('token_hash', hash);
      if (!data || !match(data.purpose) || Date.now() - new Date(data.created_at).getTime() > 5 * 60 * 1000) return null;
      return { challenge: data.challenge, purpose: data.purpose };
    };
    const MAX_DEVICES = 3;
    const nowIso = () => new Date().toISOString();

    switch (body.action) {
      case 'status':
        { const { count } = await db.from('_passkeys').select('credential_id', { count: 'exact', head: true }).eq('user_id', user.id);
          return json({ ok: true, mode: has ? 'verify' : 'register', confirmed: s.mfa_ok, devices: count ?? 0, limit: MAX_DEVICES }); }

      case 'register_begin': {
        // the first device on this address needs only the password. A device added later needs either a confirmed
        // session (already signed in) or the one-time code that was made on a device that is already confirmed.
        const { count: total } = await db.from('_passkeys').select('credential_id', { count: 'exact', head: true }).eq('user_id', user.id);
        if ((total ?? 0) >= MAX_DEVICES) return json({ error: 'device_limit' }, 400);
        let codeId: number | null = null;
        if (has && !s.mfa_ok) {
          const code = String(body.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (!code) return json({ error: 'verify_first' }, 403);
          const who = 'devcode:' + user.id;
          const { count: tries } = await db.from('_login_attempts').select('who', { count: 'exact', head: true }).eq('who', who).gt('at', new Date(Date.now() - 15 * 60 * 1000).toISOString());
          if ((tries ?? 0) >= 5) return json({ error: 'locked' }, 429);
          const { data: c } = await db.from('_device_codes').select('id').eq('user_id', user.id).is('used_at', null).gt('expires_at', nowIso()).eq('code_hash', await sha256hex(code)).maybeSingle();
          if (!c) { await db.from('_login_attempts').insert({ who }); return json({ error: 'code_invalid' }, 400); }
          codeId = c.id;
        }
        const opts = await generateRegistrationOptions({
          rpName: 'Ecole La Fontaine', rpID, userID: enc.encode(String(user.id)), userName: user.username, userDisplayName: user.name,
          attestationType: 'none', excludeCredentials: (keys ?? []).map((c: any) => ({ id: c.credential_id })),
          authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
        });
        await setChallenge(opts.challenge, codeId ? 'register:' + codeId : 'register');
        return json({ ok: true, options: opts });
      }

      case 'register_finish': {
        const taken = await takeChallenge((p) => p === 'register' || p.startsWith('register:'));
        if (!taken) return json({ error: 'challenge_expired' }, 400);
        const codeId = taken.purpose.startsWith('register:') ? Number(taken.purpose.slice(9)) : null;
        if (has && !s.mfa_ok && !codeId) return json({ error: 'verify_first' }, 403);
        const v = await verifyRegistrationResponse({ response: body.response, expectedChallenge: taken.challenge, expectedOrigin: okOrigin, expectedRPID: rpID, requireUserVerification: true });
        if (!v.verified || !v.registrationInfo) return json({ error: 'verification_failed' }, 400);
        const info: any = v.registrationInfo;
        if (codeId) {   // the code works once: claim it before the device is saved
          const { data: claimed } = await db.from('_device_codes').update({ used_at: nowIso() }).eq('id', codeId).eq('user_id', user.id).is('used_at', null).gt('expires_at', nowIso()).select('id');
          if (!claimed || !claimed.length) return json({ error: 'code_invalid' }, 400);
        }
        await db.from('_passkeys').insert({ credential_id: asB64u(info.credentialID), user_id: user.id, rp_id: rpID, public_key: asB64u(info.credentialPublicKey), counter: info.counter, transports: body.response?.response?.transports ?? null });
        await db.from('_sessions').update({ mfa_ok: true }).eq('token_hash', hash);
        await db.from('_audit_log').insert({ user_id: user.id, role: s.role, action: 'passkey_registered', detail: { rp_id: rpID, via_code: !!codeId } });
        return json({ ok: true });
      }

      case 'auth_begin': {
        if (!has) return json({ error: 'no_passkey' }, 400);
        const opts = await generateAuthenticationOptions({ rpID, userVerification: 'required', allowCredentials: (keys ?? []).map((k: any) => ({ id: k.credential_id, transports: k.transports ?? undefined })) });
        await setChallenge(opts.challenge, 'auth');
        return json({ ok: true, options: opts });
      }

      case 'auth_finish': {
        const taken = await takeChallenge((p) => p === 'auth');
        if (!taken) return json({ error: 'challenge_expired' }, 400);
        const id = String(body.response?.id ?? '');
        const { data: k } = await db.from('_passkeys').select('*').eq('credential_id', id).eq('user_id', user.id).eq('rp_id', rpID).maybeSingle();
        if (!k) return json({ error: 'unknown_passkey' }, 400);
        const v = await verifyAuthenticationResponse({
          response: body.response, expectedChallenge: taken.challenge, expectedOrigin: okOrigin, expectedRPID: rpID, requireUserVerification: true,
          authenticator: { credentialID: unb64u(k.credential_id), credentialPublicKey: unb64u(k.public_key), counter: Number(k.counter), transports: k.transports ?? undefined },
        });
        if (!v.verified) return json({ error: 'verification_failed' }, 400);
        await db.from('_passkeys').update({ counter: v.authenticationInfo.newCounter, last_used: new Date().toISOString() }).eq('credential_id', id);
        await db.from('_sessions').update({ mfa_ok: true }).eq('token_hash', hash);
        await db.from('_audit_log').insert({ user_id: user.id, role: s.role, action: 'passkey_confirmed', detail: { rp_id: rpID } });
        return json({ ok: true });
      }

      default:
        return json({ error: 'unknown_action' }, 400);
    }
  } catch (e) {
    console.error('sms-passkey error', e);
    return json({ error: 'server_error' }, 500);
  }
});
