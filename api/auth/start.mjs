// Sends the person to Google. `?add=classroom,calendar` also asks for those.
import { createHash, randomBytes } from 'node:crypto';
import { FLOW, SESSION, callbackUrl, cookie, known, readCookie, ready, redirect, scopesFor, seal } from './_google.mjs';

export function GET(request) {
  if (!ready()) return redirect('/?google=setup');
  const now = readCookie(request, SESSION);
  const want = known([...(now?.services || []), ...(new URL(request.url).searchParams.get('add') || '').split(',')]);
  const state = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
  const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  to.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: callbackUrl(request), response_type: 'code', scope: scopesFor(want), state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    access_type: 'offline', prompt: now ? 'consent' : 'select_account consent', ...(now && { login_hint: now.user.email })
  });
  return redirect(to.href, [cookie(FLOW, seal({ state, verifier, want, until: Date.now() + 6e5 }), 600)]);
}
