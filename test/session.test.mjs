// A timer from the quiet screen to its end, in a browser: minutes and seconds even while it's quiet, and one soft chime on time, even in a hidden tab.
// Skipped where there's no Playwright.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url), L = need('../logic.js'), P = need('../pace.js');
const pw = (() => { for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return need(p); } catch {} })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }, MIN = 6e4;

// The app with a timer that has `left` to go. rounds: it's the first of three.
async function going(b, url, left, rounds) {
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await cx.newPage(), wrong = [];
  p.on('pageerror', e => wrong.push(e.message));
  await p.addInitScript(() => {
    let hidden = false, ahead = 0; const D = Date, now = D.now.bind(D), every = setInterval.bind(window), start = OscillatorNode.prototype.start;
    window.rung = []; // when each chime began
    OscillatorNode.prototype.start = function (t) { const last = rung.at(-1); if (!last || now() - last > 500) rung.push(now()); return start.call(this, t); };
    window.setInterval = (f, ms) => every(() => { if (!hidden) f(); }, ms); // a hidden tab's own clock may as well have stopped
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.hide = to => { hidden = to; document.dispatchEvent(new Event('visibilitychange')); };
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(now() + ahead); } static now() { return now() + ahead; } };
    window.sleep = ms => { ahead += ms; };
  });
  await p.goto(url);
  const t = Date.now(), s = L.empty(t), [i] = L.add(s, 'Essay', t);
  L.bringUp(s, i.id, t); L.start(s, i.id, 15, t, rounds ? P.begin(P.USUAL) : undefined); s.focus.since = t - s.focus.total + left; s.sound = true; s.ambient = false;
  await p.evaluate(x => { localStorage.setItem('just-this', x); localStorage.setItem('just-this-spare', x); }, JSON.stringify(s));
  await p.reload(); await p.waitForSelector('#time');
  await p.mouse.click(5, 700); // sound is only allowed after a tap, and any tap will do
  return { p, wrong, end: t + left, over: () => p.evaluate(() => document.title), rung: () => p.evaluate(() => rung) };
}

test('a timer is quiet while it runs, and ends on time', { skip: !pw, timeout: 60000 }, async () => {
  const srv = http.createServer((q, a) => {
    const f = path.join(here, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const b = await pw.chromium.launch(), url = `http://localhost:${srv.address().port}/`;
  try {
    await Promise.all([
      (async () => { // the quiet screen
        const { p, wrong } = await going(b, url, 10.5 * MIN), reads = async () => (await p.innerText('#time')).replace(/\s/g, ''), width = () => p.evaluate(() => document.querySelector('#time > *').getBoundingClientRect().width);
        assert.match(await reads(), /^10:[23]\d$/);
        await p.waitForSelector('[data-quiet]', { timeout: 15000 }); assert.match(await reads(), /^10:[12]\d$/, 'minutes and seconds while it’s quiet too');
        await p.keyboard.press('Shift'); await p.evaluate(() => sleep(6e4)); await p.waitForFunction(() => /^\s*9\s*:/.test(document.getElementById('time').innerText)); // one figure for the minutes, still with its seconds
        const wide = await width(), was = await reads(); await p.waitForFunction(x => document.getElementById('time').innerText.replace(/\s/g, '') !== x, was); assert.equal(await width(), wide, 'the figures stay put as it counts');
        await p.evaluate(() => sleep(8.8 * 6e4)); await p.waitForFunction(() => /^\s*0\s*:/.test(document.getElementById('time').innerText)); assert.deepEqual(wrong, []);
      })(),
      ...[false, true].map(async rounds => { // hidden when it ends
        const { p, end, rung, over, wrong } = await going(b, url, 7000, rounds);
        await p.evaluate(() => hide(true)); await p.waitForFunction(() => rung.length, null, { timeout: 20000, polling: 100 });
        const [at] = await rung(); assert.ok(at >= end - 50 && at < end + 1500, `rang ${at - end} ms after the end`);
        assert.match(await over(), rounds ? /^Break/ : /^Time’s up/); assert.deepEqual(wrong, []);
      }),
      (async () => { // asleep long past the end: shown, not rung
        const { p, rung, over, wrong } = await going(b, url, 5 * MIN);
        await p.evaluate(() => sleep(90 * 6e4)); await p.waitForFunction(() => /^Time’s up/.test(document.title)); await p.waitForTimeout(300);
        assert.deepEqual(await rung(), []); assert.match(await over(), /^Time’s up/); assert.deepEqual(wrong, []);
      })(),
      (async () => { // nobody stirs: one more chime a minute later, and no third
        const { p, rung, wrong } = await going(b, url, 2500);
        await p.waitForFunction(() => rung.length === 1); await p.waitForTimeout(700);
        await p.evaluate(() => sleep(6e4)); await p.waitForFunction(() => rung.length === 2);
        await p.evaluate(() => sleep(6e4)); await p.waitForTimeout(1500); assert.equal((await rung()).length, 2); assert.deepEqual(wrong, []);
      })()
    ]);
  } finally { await b.close(); srv.closeAllConnections(); srv.close(); }
});
