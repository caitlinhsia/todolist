import { createECDH, createHmac } from 'node:crypto';
import { Client } from '@upstash/qstash';
import { sendNotification } from 'web-push';

export const ready = () => !!(process.env.QSTASH_TOKEN && process.env.QSTASH_CURRENT_SIGNING_KEY);
export const qstash = () => new Client({ token: process.env.QSTASH_TOKEN });
// Pages on other sites have no business here. A browser always says where a request comes from.
export const foreign = request => { const from = request.headers.get('origin'); return !!from && from !== site(request).origin && from !== new URL(request.url).origin; };
// So that one place can't use up everyone's share of the scheduler. Counted only in this copy of the function, so it slows abuse down rather than ruling it out.
const SPELL = 6e5, MOST = 600, seen = new Map();
export function busy(request, now = Date.now()) {
  const who = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  if (!who) return false;
  if (seen.size > 5000) for (const [k, x] of seen) if (now - x.at > SPELL) seen.delete(k);
  if (seen.size > 20000) seen.clear();
  const x = seen.get(who);
  if (!x || now - x.at > SPELL) { seen.set(who, { at: now, n: 1 }); return false; }
  return ++x.n > MOST;
}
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

// Repeating reminders are a chain: each message books the next one, all under one label so they can be cancelled together.
// (QStash's free plan allows only 10 schedules in total, which would run out after a few people.)
const MIN = 6e4, clock = t => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t); return m ? m[1] * 60 + +m[2] : -1; };
const validZone = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return /^[\w+\-/]{1,50}$/.test(tz); } catch { return false; } };
export const cleanPlan = b => !validZone(b.tz) ? null
  : b.key === 'daily' ? clock(b.time) >= 0 ? { time: b.time, tz: b.tz } : null
  : [30, 60, 120].includes(b.every) && clock(b.from) >= 0 && clock(b.to) >= 0 ? { every: b.every, from: b.from, to: b.to, tz: b.tz } : null;
// When a repeating reminder is next due after t: at its time of day, or `every` minutes on, moved to the start of the day if that falls outside their hours.
export function nextTime(p, t) {
  const minute = at => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: p.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at).split(':'); return h * 60 + +m; };
  const ahead = (at, m) => Math.floor(at / MIN) * MIN + ((m - minute(at) + 1440) % 1440) * MIN;
  const until = (t, m) => { const at = ahead(t, m); return minute(at) === m ? at : ahead(at - 120 * MIN, m); }; // the clocks changed in between
  if (p.time) return until(t + MIN, clock(p.time));
  const at = t + p.every * MIN, m = minute(at), a = clock(p.from), b = clock(p.to);
  return (a <= b ? m >= a && m <= b : m >= a || m <= b) ? at : until(at, a);
}
// A repeating reminder ends by itself after this long without the app being opened. Opening it books them afresh (remind.js).
export const LIFE = 90 * 864e5;
// The longest a single message waits.
export const HOP = 6 * 864e5;
export const book = (request, msg, at) => qstash().publishJSON({
  url: new URL('/api/send', site(request)).href, body: { ...msg, at }, notBefore: Math.ceil(at / 1000), retries: 3, label: msg.chain, deduplicationId: `${msg.chain}-${at}`
});
export const endChain = chain => qstash().messages.cancel({ filter: { label: chain } });

const TTL = { timer: 600, rest: 600, test: 600, testnow: 60, daily: 6 * 3600, mid: 300, work: 900 };
// A follow-up that arrives late is just noise.
const ttl = key => TTL[key] || (/^f[12]-/.test(key) ? 900 : 86400);
// `at` is when it was meant for: the device can then tell a second copy, or one that has been changed since.
export const push = (sub, key, request, { chain, at } = {}) => sendNotification(sub, JSON.stringify({ key, chain, at }), {
  TTL: ttl(key), urgency: 'high', timeout: 8000, vapidDetails: { subject: site(request).href, ...vapid() }
});
