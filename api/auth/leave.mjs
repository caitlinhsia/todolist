// { service } switches one thing off here. {} signs this device out. { everywhere: true } removes the app's access to the Google account.
import { SESSION, YEAR, cookie, google, readCookie, ready, reply, sameSite, seal } from './_google.mjs';

export async function POST(request) {
  if (!ready()) return reply({ error: 'setup' }, 503);
  if (!sameSite(request)) return reply({ error: 'origin' }, 403);
  const b = await request.json().catch(() => ({})) || {}, s = readCookie(request, SESSION);
  if (!s) return reply({ services: [] }, 200, [cookie(SESSION, '', 0)]);
  if (b.service) {
    const services = s.services.filter(n => n !== b.service);
    return reply({ services }, 200, [cookie(SESSION, seal({ ...s, services }), YEAR)]);
  }
  if (b.everywhere) {
    const r = await google('revoke', { token: s.refresh }).catch(() => null);
    // An already dead key counts as removed.
    if (!r || (!r.ok && r.body.error !== 'invalid_token')) return reply({ error: 'google' }, 502);
  }
  return reply({ services: [] }, 200, [cookie(SESSION, '', 0)]);
}
