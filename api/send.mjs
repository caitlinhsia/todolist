// Called by QStash when a reminder is due. Passes it on to the person's browser.
import { Receiver } from '@upstash/qstash';
import { HOP, LIFE, book, cleanSub, endChain, json, nextTime, push, qstash, ready } from './_push.mjs';

export async function POST(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
  const body = await request.text();
  try {
    await new Receiver({ currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || process.env.QSTASH_CURRENT_SIGNING_KEY, devMode: false })
      .verify({ signature: request.headers.get('upstash-signature') || '', body });
  } catch { return json({ error: 'signature' }, 401); }

  const { sub: raw, key, schedule, once, chain, plan, at, until, born = Date.now() } = JSON.parse(body), sub = cleanSub(raw);
  if (!sub) return json({ skipped: true });
  if (until && at < until) { // not its time yet: pass it along
    let next = at;
    do next = Math.min(until, next + HOP); while (next < until && next <= Date.now());
    try { await book(request, { sub, key, chain, until }, next); return json({ waiting: true }); }
    catch (e) { console.error('passing along failed', e?.status, e?.message); return json({ error: 'scheduler' }, 502); }
  }
  if (plan) {
    // Book the next one first. If that fails, QStash tries this again, and the matching id stops it being booked twice.
    let next = at;
    do next = nextTime(plan, next); while (next <= Date.now());
    try { if (next - born < LIFE) await book(request, { sub, key, chain, plan, born }, next); }
    catch (e) { console.error('next reminder failed', e?.status, e?.message); return json({ error: 'scheduler' }, 502); }
    // From here always answer 200: a later retry would start a second chain.
    let code;
    for (let n = 0; n < 2; n++) {
      try { await push(sub, key, request, { chain, at }); return json({ ok: true }); }
      catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await endChain(chain).catch(e => console.error('cleanup failed', e?.status)); return json({ gone: true }); }
        console.error('push failed', code = e?.statusCode, e?.message);
      }
    }
    // The once-a-day one is worth another go: on its own, with the scheduler's usual retries.
    if (key === 'daily' && (!code || code === 429 || code >= 500)) await book(request, { sub, key, chain }, Date.now() + 6e4).catch(e => console.error('second go failed', e?.status));
    return json({ missed: true });
  }
  const drop = () => schedule && qstash().schedules.delete(schedule).catch(e => console.error('cleanup failed', e?.status));
  // A once-only schedule that outlived its cleanup must not come back a year later.
  if (once && Date.now() > once + 2 * 864e5) { await drop(); return json({ skipped: true }); }
  try {
    await push(sub, key, request, { at });
  } catch (e) {
    // Gone means the person turned notifications off or removed the app.
    if (e?.statusCode === 404 || e?.statusCode === 410) { await drop(); return json({ gone: true }); }
    console.error('push failed', e?.statusCode, e?.message);
    return json({ error: 'push' }, 502);
  }
  if (once) await drop();
  return json({ ok: true });
}
