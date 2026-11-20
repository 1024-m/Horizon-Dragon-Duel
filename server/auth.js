// "Sign in with Hugging Face" for a Docker Space (README: hf_oauth: true).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
const { OAUTH_CLIENT_ID: ID, OAUTH_CLIENT_SECRET: SECRET, SPACE_HOST, SPACE_ID } = process.env;
const ISSUER = (process.env.OPENID_PROVIDER_URL || 'https://huggingface.co').replace(/\/$/, '');
// Local testing only: never available on a Space.
const DEV = process.env.DEV_LOGIN === '1' && !SPACE_ID && !SPACE_HOST;
const KEY = createHmac('sha256', SECRET || randomBytes(32)).update('horizon-session').digest();
const HOURS = 12;
const mac = s => createHmac('sha256', KEY).update(s).digest('base64url');
const seal = o => { const b = Buffer.from(JSON.stringify(o)).toString('base64url'); return b + '.' + mac(b); };
function unseal(v, kind) {
  const [b, m] = String(v || '').split('.'); if (!b || !m) return null;
  const x = Buffer.from(m), y = Buffer.from(mac(b));
  if (x.length !== y.length || !timingSafeEqual(x, y)) return null;
  try { const o = JSON.parse(Buffer.from(b, 'base64url')); return o.k === kind && o.x > Date.now() ? o : null; } catch { return null; }
}
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split(/=(.*)/s).slice(0, 2)).filter(p => p[0]));
const cookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; Max-Age=${age}; ${DEV ? 'SameSite=Lax' : 'SameSite=None; Secure'}`; // None: the Space page embeds us in an iframe; /ws and /logout check Origin;
const go = (res, to, set = []) => { res.writeHead(302, { location: to, 'set-cookie': set, 'cache-control': 'no-store' }); res.end(); };
const fail = (res, code, msg) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(msg); };

export const user = req => { const s = unseal(cookies(req).hz, 'session'); return s ? { id: s.id, name: s.name, pic: s.pic || null } : null; };
export function sameOrigin(req) {
  let h; try { h = new URL(req.headers.origin).host; } catch { return DEV && !req.headers.origin; }
  return h === SPACE_HOST || (!SPACE_HOST && h === req.headers.host);
}
const session = (id, name, pic) => cookie('hz', seal({ k: 'session', id, name, pic, x: Date.now() + HOURS * 36e5 }), HOURS * 3600);

// Returns true when it handled the request.
export async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/me') {
    const u = user(req);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ name: u?.name || null, pic: u?.pic || null })); return true;
  }
  // Test sign-in with a Hugging Face access token (POST, body = token). The token is checked with HF and never stored.
  if (url.pathname === '/login/token') {
    if (req.method !== 'POST') { fail(res, 405, 'POST a token'); return true; }
    if (!sameOrigin(req)) { fail(res, 403, 'Send an Origin header for this Space'); return true; } // stops other sites signing visitors in as someone else
    let body = ''; for await (const ch of req) { body += ch; if (body.length > 400) break; }
    const tok = body.trim();
    if (!/^hf_[A-Za-z0-9]{20,}$/.test(tok)) { fail(res, 400, 'Not a token'); return true; }
    try {
      const r = await fetch('https://huggingface.co/api/whoami-v2', { headers: { authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(10000) });
      const u = r.ok ? await r.json() : null;
      if (!u?.name || u.type !== 'user') { fail(res, 401, 'Token rejected'); return true; }
      res.writeHead(204, { 'set-cookie': [session('hf:' + u.id, u.name)], 'cache-control': 'no-store' }); res.end();
    } catch { fail(res, 502, 'Could not reach Hugging Face'); }
    return true;
  }
  if (url.pathname === '/logout') { if (req.method !== 'POST' || !sameOrigin(req)) fail(res, 403, 'Forbidden'); else go(res, '/', [cookie('hz', '', 0)]); return true; }
  if (url.pathname === '/login') {
    if (DEV) { const n = (url.searchParams.get('as') || 'rider').replace(/[^\w-]/g, '').slice(0, 40) || 'rider'; go(res, '/', [session('dev:' + n, n)]); return true; }
    if (!ID || !SECRET || !SPACE_HOST) { fail(res, 503, 'Hugging Face sign-in is not configured.'); return true; }
    const n = randomBytes(18).toString('base64url');
    const q = new URLSearchParams({ client_id: ID, redirect_uri: `https://${SPACE_HOST}/login/callback`, response_type: 'code', scope: 'openid profile', state: n });
    go(res, `${ISSUER}/oauth/authorize?${q}`, [cookie('hzs', seal({ k: 'state', n, x: Date.now() + 6e5 }), 600)]); return true;
  }
  if (url.pathname === '/login/callback') {
    const st = unseal(cookies(req).hzs, 'state'), code = url.searchParams.get('code');
    if (!ID || !st || !code || st.n !== url.searchParams.get('state')) { fail(res, 400, 'Sign-in failed. Go back and try again.'); return true; }
    try {
      const signal = AbortSignal.timeout(10000);
      const t = await fetch(`${ISSUER}/oauth/token`, { method: 'POST', signal,
        headers: { authorization: 'Basic ' + Buffer.from(`${ID}:${SECRET}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: ID, redirect_uri: `https://${SPACE_HOST}/login/callback` }) });
      if (!t.ok) throw new Error('token ' + t.status);
      const i = await fetch(`${ISSUER}/oauth/userinfo`, { signal, headers: { authorization: 'Bearer ' + (await t.json()).access_token } });
      if (!i.ok) throw new Error('userinfo ' + i.status);
      const u = await i.json(); if (!u.sub || !u.preferred_username) throw new Error('no username');
      let pic = null; try { const p = new URL(u.picture, 'https://huggingface.co'); if (u.picture && p.protocol === 'https:' && p.href.length < 600) pic = p.href; } catch {}
      go(res, '/', [session(u.sub, u.preferred_username, pic), cookie('hzs', '', 0)]);
    } catch (e) { console.error('sign-in failed:', e.message); fail(res, 502, 'Hugging Face sign-in failed. Go back and try again.'); }
    return true;
  }
  return false;
}
