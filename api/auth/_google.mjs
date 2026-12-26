// Shared by the sign-in endpoints. There is no database: Google's long-lived key is sealed inside a cookie
// that only this server can open and that page scripts can't read.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const { env } = process;
export const ready = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const at = s => `https://www.googleapis.com/auth/${s}`;
export const BASE = ['openid', 'email', 'profile'];
// Each is optional and asked for on its own. Everything is read-only, apart from the app's own hidden Drive folder.
export const SERVICES = {
  classroom: [at('classroom.courses.readonly'), at('classroom.coursework.me.readonly')],
  calendar: [at('calendar.calendarlist.readonly'), at('calendar.events.readonly')],
  gmail: [at('gmail.metadata')], // who and what about, never the message itself
  sync: [at('drive.appdata')]
};
// Gmail waits until after the public launch, because Google's review for it is the strictest. A private test copy can set GOOGLE_GMAIL=on.
export const known = names => Object.keys(SERVICES).filter(n => names.includes(n) && (n !== 'gmail' || env.GOOGLE_GMAIL === 'on'));
export const scopesFor = names => [...BASE, ...known(names).flatMap(n => SERVICES[n])].join(' ');
export const granted = (names, scope) => { const got = new Set(String(scope).split(' ')); return known(names).filter(n => SERVICES[n].every(s => got.has(s))); };

const secret = () => createHmac('sha256', env.GOOGLE_CLIENT_SECRET).update('just-this session v1').digest();
export function seal(data) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', secret(), iv);
  return Buffer.concat([iv, c.update(JSON.stringify(data), 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
export function unseal(text) {
  try {
    const b = Buffer.from(text, 'base64url'), d = createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'));
  } catch { return null; }
}

export const SESSION = '__Host-jt-session', FLOW = '__Host-jt-flow', YEAR = 365 * 86400;
export const cookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export function readCookie(request, name) {
  const c = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return c ? unseal(c.slice(name.length + 1)) : null;
}

export function reply(body, status = 200, cookies = []) {
  const headers = new Headers({ 'cache-control': 'no-store' });
  for (const c of cookies) headers.append('set-cookie', c);
  return Response.json(body, { status, headers });
}
export function redirect(to, cookies = []) {
  const headers = new Headers({ location: to, 'cache-control': 'no-store' });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
}
export function origin(request) {
  const u = new URL(request.url);
  return `${/^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? 'http' : 'https'}://${u.host}`;
}
export const callbackUrl = request => `${origin(request)}/api/auth/callback`;
// Other sites must not be able to use someone's sign-in.
export const sameSite = request => request.headers.get('origin') === origin(request);

export async function google(path, params) {
  const r = await fetch(`https://oauth2.googleapis.com/${path}`, { method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(8000) });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
}
export const client = () => ({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET });
