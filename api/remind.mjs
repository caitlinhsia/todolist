// Schedules and cancels pushes. Holds no task text: only a time, a random key and a push address.
import { randomUUID } from 'node:crypto';
import { HOP, book, busy, cleanPlan, cleanSub, endChain, foreign, json, nextTime, push, qstash, ready } from './_push.mjs';

const DAY = 864e5;

async function read(request) {
  try { const t = await request.text(); return t.length < 4000 ? JSON.parse(t) : null; } catch { return null; }
}

const refuse = request => foreign(request) ? json({ error: 'origin' }, 403) : busy(request) ? json({ error: 'busy' }, 429) : null;

export async function POST(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
  const no = refuse(request);
  if (no) return no;
  const b = await read(request), sub = cleanSub(b?.sub), now = Date.now();
  if (!sub || !/^(daily|work|timer|mid|rest|test|testnow|(i|f[12]|n\d{1,2})-[\w-]{1,60})$/.test(b.key)) return json({ error: 'bad request' }, 400);
  // The test in Settings: straight to the device, without the scheduler, saying what the push service answered.
  if (b.key === 'testnow') {
    try { return json({ sent: (await push(sub, b.key, request)).statusCode }); }
    catch (e) { console.error('test push failed', e?.statusCode, e?.message); return json({ failed: e?.statusCode || 0 }); }
  }
  // The device picks the name, so it can still cancel something when our answer gets lost on the way back.
  const chain = `jt-${/^[\w-]{16,60}$/.test(b.id) ? b.id : randomUUID()}`, id = `c:${chain}`;
  try {
    if (b.key === 'daily' || b.key === 'work') {
      const plan = cleanPlan(b);
      if (!plan) return json({ error: 'bad request' }, 400);
      // `after` is when a running timer ends: nobody needs telling to work while they are working.
      const after = Number.isFinite(b.after) && b.after < now + DAY ? Math.max(now, b.after) : now;
      await book(request, { sub, key: b.key, chain, plan, born: now }, nextTime(plan, after));
      return json({ id });
    }
    if (!Number.isFinite(b.at) || b.at < now - 6e4 || b.at > now + 360 * DAY) return json({ error: 'bad request' }, 400);
    // Single messages can only wait about a week, so later ones are passed along every few days until their time.
    if (b.at > now + HOP) await book(request, { sub, key: b.key, chain, until: b.at }, now + HOP);
    else await book(request, { sub, key: b.key, chain }, b.at);
    return json({ id });
  } catch (e) {
    console.error('schedule failed', e?.status, e?.message);
    return json({ error: 'scheduler' }, 502);
  }
}

export async function DELETE(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
  const no = refuse(request);
  if (no) return no;
  const m = /^([msc]):([\w-]{8,200})$/.exec((await read(request))?.id);
  if (!m) return json({ error: 'bad request' }, 400);
  try {
    if (m[1] === 's') await qstash().schedules.delete(m[2]);
    else if (m[1] === 'c') await endChain(m[2]);
    else await qstash().messages.cancel(m[2]);
  } catch (e) {
    if (e?.status !== 404) { console.error('cancel failed', e?.status, e?.message); return json({ error: 'scheduler' }, 502); }
  }
  return json({ ok: true });
}
