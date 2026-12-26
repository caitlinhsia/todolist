// Google sends the person back here. The result is passed to the page as `?google=`.
import { FLOW, SESSION, YEAR, callbackUrl, client, cookie, google, granted, readCookie, ready, redirect, seal } from './_google.mjs';

export async function GET(request) {
  const back = (result, session) => redirect(`/?google=${result}`, [cookie(FLOW, '', 0), ...(session ? [cookie(SESSION, seal(session), YEAR)] : [])]);
  if (!ready()) return back('setup');
  const q = new URL(request.url).searchParams, flow = readCookie(request, FLOW);
  if (!flow || flow.until < Date.now() || q.get('state') !== flow.state) return back('error');
  if (q.get('error')) return back({ access_denied: 'cancelled', admin_policy_enforced: 'blocked' }[q.get('error')] || 'error');
  try {
    const { ok, status, body } = await google('token', { ...client(), grant_type: 'authorization_code', code: q.get('code') || '', code_verifier: flow.verifier, redirect_uri: callbackUrl(request) });
    if (!ok || !body.refresh_token || !body.id_token) { console.error('sign-in failed', status, body.error); return back('error'); }
    // The token came straight from Google over https, so its contents can be trusted without checking the signature.
    const who = JSON.parse(Buffer.from(body.id_token.split('.')[1], 'base64url').toString('utf8'));
    const user = { id: who.sub, email: who.email || '', name: who.given_name || who.name || '' };
    const services = granted(flow.want, body.scope); // people can untick boxes on Google's page
    return back(services.length < flow.want.length ? 'partly' : 'ok', { refresh: body.refresh_token, user, services });
  } catch (e) { console.error('sign-in failed', e?.name); return back('error'); }
}
