// Called by QStash when a reminder is due. Passes it on to the person's browser.
import { Receiver } from '@upstash/qstash';
import { cleanSub, json, push, qstash, ready } from './_push.mjs';

export async function POST(request) {
  if (!ready()) return json({ error: 'setup' }, 503);
  const body = await request.text();
  try {
    await new Receiver({ currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY || process.env.QSTASH_CURRENT_SIGNING_KEY, devMode: false })
      .verify({ signature: request.headers.get('upstash-signature') || '', body });
  } catch { return json({ error: 'signature' }, 401); }

  const { sub: raw, key, schedule, once } = JSON.parse(body), sub = cleanSub(raw);
  if (!sub) return json({ skipped: true });
  const drop = () => schedule && qstash().schedules.delete(schedule).catch(e => console.error('cleanup failed', e?.status));
  // A once-only schedule that outlived its cleanup must not come back a year later.
  if (once && Date.now() > once + 2 * 864e5) { await drop(); return json({ skipped: true }); }
  try {
    await push(sub, key, request);
  } catch (e) {
    // Gone means the person turned notifications off or removed the app.
    if (e?.statusCode === 404 || e?.statusCode === 410) { await drop(); return json({ gone: true }); }
    console.error('push failed', e?.statusCode, e?.message);
    return json({ error: 'push' }, 502);
  }
  if (once) await drop();
  return json({ ok: true });
}
