import { createECDH, createHmac } from 'node:crypto';
import { Client } from '@upstash/qstash';
import { sendNotification } from 'web-push';

export const ready = () => !!(process.env.QSTASH_TOKEN && process.env.QSTASH_CURRENT_SIGNING_KEY);
export const qstash = () => new Client({ token: process.env.QSTASH_TOKEN });
export const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// This site's own address. Always https: push services refuse a plain http contact address, and http here only redirects.
export const site = request => { const u = new URL('/', request.url); u.protocol = 'https:'; return u; };

// The push key pair is derived from the QStash token, so there is only one secret to set up.
// If the token changes, the key changes, and each device signs up again when the app is next opened.
export function vapid() {
  const secret = createHmac('sha256', process.env.QSTASH_TOKEN).update('just-this web push key v1').digest();
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(secret);
  return { publicKey: pair.getPublicKey('base64url'), privateKey: secret.toString('base64url') };
}

// Only real browser push services, so this can't be used to send requests anywhere else.
const SERVICES = [/^fcm\.googleapis\.com$/, /^(.+\.)?push\.services\.mozilla\.com$/, /^(.+\.)?push\.apple\.com$/, /^(.+\.)?notify\.windows\.com$/];
export function cleanSub(sub) {
  try {
    const url = new URL(sub.endpoint), { p256dh, auth } = sub.keys;
    const b64 = /^[\w-]+=*$/;
    if (url.protocol !== 'https:' || url.port || sub.endpoint.length > 1000 || !SERVICES.some(r => r.test(url.hostname))) return null;
    if (!b64.test(p256dh) || !b64.test(auth) || p256dh.length > 100 || auth.length > 40) return null;
    return { endpoint: url.href, keys: { p256dh, auth } };
  } catch { return null; }
}

const TTL = { timer: 600, test: 600, testnow: 60, daily: 6 * 3600, mid: 300 };
// A follow-up that arrives late is just noise.
const ttl = key => TTL[key] || (/^f[12]-/.test(key) ? 900 : 86400);
export const push = (sub, key, request) => sendNotification(sub, JSON.stringify({ key }), {
  TTL: ttl(key), urgency: 'high', timeout: 8000, vapidDetails: { subject: site(request).href, ...vapid() }
});
