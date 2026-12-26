// Schedules and cancels pushes. Holds no task text: only a time, a random key and a push address.
import { randomUUID } from 'node:crypto';
import { book, cleanPlan, cleanSub, endChain, json, nextTime, push, qstash, ready, site } from './_push.mjs';

const DAY = 864e5;

async function read(request) {
  try { const t = await request.text(); return t.length < 4000 ? JSON.parse(t) : null; } catch { return null; }
}

export async function POST(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
  const b = await read(request), sub = cleanSub(b?.sub), now = Date.now();
  if (!sub || !/^(daily|work|timer|mid|test|testnow|(i|f[12])-[\w-]{1,60})$/.test(b.key)) return json({ error: 'bad request' }, 400);
  // The test in Settings: straight to the device, without the scheduler, saying what the push service answered.
  if (b.key === 'testnow') {
    try { return json({ sent: (await push(sub, b.key, request)).statusCode }); }
    catch (e) { console.error('test push failed', e?.statusCode, e?.message); return json({ failed: e?.statusCode || 0 }); }
  }
  const to = new URL('/api/send', site(request)).href;
  const schedule = async (cron, extra) => {
    const scheduleId = `jt-${randomUUID()}`;
    await qstash().schedules.create({ destination: to, scheduleId, cron, retries: 3, body: JSON.stringify({ sub, key: b.key, schedule: scheduleId, ...extra }), headers: { 'content-type': 'application/json' } });
    return json({ id: `s:${scheduleId}` });
  };
  try {
    if (b.key === 'daily' || b.key === 'work') {
      const plan = cleanPlan(b), chain = `jt-${randomUUID()}`;
      if (!plan) return json({ error: 'bad request' }, 400);
      // `after` is when a running timer ends: nobody needs telling to work while they are working.
      const after = Number.isFinite(b.after) && b.after < now + DAY ? Math.max(now, b.after) : now;
      await book(request, { sub, key: b.key, chain, plan }, nextTime(plan, after));
      return json({ id: `c:${chain}` });
    }
    if (!Number.isFinite(b.at) || b.at < now - 6e4 || b.at > now + 360 * DAY) return json({ error: 'bad request' }, 400);
    // Single messages can only wait about a week, so later ones use a schedule that removes itself.
    if (b.at > now + 6 * DAY) {
      const d = new Date(b.at);
      return await schedule(`${d.getUTCMinutes()} ${d.getUTCHours()} ${d.getUTCDate()} ${d.getUTCMonth() + 1} *`, { once: b.at });
    }
    const { messageId } = await qstash().publishJSON({ url: to, body: { sub, key: b.key }, notBefore: Math.ceil(b.at / 1000), retries: 3 });
    return json({ id: `m:${messageId}` });
  } catch (e) {
    console.error('schedule failed', e?.status, e?.message);
    return json({ error: 'scheduler' }, 502);
  }
}

export async function DELETE(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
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
