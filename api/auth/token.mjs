// Gives the page a key that works for about an hour. The page then reads from Google directly,
// so emails, events and assignments never pass through this server.
import { SESSION, YEAR, client, cookie, google, known, readCookie, ready, reply, sameSite, scopesFor, seal } from './_google.mjs';

// Lets the page hide its Google buttons until sign-in has been set up.
export const GET = () => reply({ ready: ready() });

export async function POST(request) {
  if (!ready()) return reply({ error: 'setup' }, 503);
  if (!sameSite(request)) return reply({ error: 'origin' }, 403);
  const s = readCookie(request, SESSION);
  if (!s) return reply({ error: 'signed-out' }, 401);
  try {
    // Asking only for what is switched on means a disconnected service really is out of reach.
    const { ok, status, body } = await google('token', { ...client(), grant_type: 'refresh_token', refresh_token: s.refresh, scope: scopesFor(s.services) });
    if (!ok) {
      if (body.error === 'invalid_grant') return reply({ error: 'expired' }, 401, [cookie(SESSION, '', 0)]);
      console.error('token failed', status, body.error);
      return reply({ error: 'google' }, 502);
    }
    return reply({ token: body.access_token, seconds: body.expires_in, user: s.user, services: known(s.services) }, 200, [cookie(SESSION, seal(s), YEAR)]);
  } catch (e) { console.error('token failed', e?.name); return reply({ error: 'google' }, 502); }
}
