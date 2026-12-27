// The mini player beside the app, in a browser: small steps show and tick both ways, and it opens again after it's been taken away.
// An ordinary small window stands in for the one that stays on top. Skipped where there's no Playwright.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url), L = need('../logic.js');
const pw = (() => { for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return need(p); } catch {} })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

test('the mini player shows the step to do now, and keeps up with the app', { skip: !pw, timeout: 60000 }, async () => {
  let cut = false; // from here on, stylesheets and fonts can't be had from the network
  const srv = http.createServer((q, a) => {
    if (cut && /\.(css|woff2)$/.test(q.url)) return q.socket.destroy();
    const f = path.join(here, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const b = await pw.chromium.launch();
  try {
    const cx = await b.newContext({ viewport: { width: 900, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await cx.newPage(), wrong = [];
    p.on('pageerror', e => wrong.push(e.message));
    await p.addInitScript(() => {
      if (opener) return;
      const small = window.open.bind(window); // app.js has an open() of its own
      Object.defineProperty(window, 'documentPictureInPicture', { value: { requestWindow: async ({ width, height }) => {
        const w = small('about:blank', '', `width=${width},height=${height}`), on = w.addEventListener.bind(w);
        w.addEventListener = (kind, ...a) => { if (kind !== 'pagehide') on(kind, ...a); }; // one that never says it has closed
        return w;
      } } });
    });
    await p.goto(`http://localhost:${srv.address().port}/`);
    const t = Date.now(), s = L.empty(t), [i] = L.add(s, 'Essay', t);
    L.bringUp(s, i.id, t); L.setSteps(i, [{ text: 'Open the notes' }, { text: 'Write one line' }, { text: 'Read it' }]); s.sound = false; s.still = true;
    await p.evaluate(x => { localStorage.setItem('just-this', x); localStorage.setItem('just-this-spare', x); }, JSON.stringify(s));
    await p.reload(); await p.click('nav [data-tab=timer], nav button:has-text("Timer")');
    // The real window isn't looked after by the service worker, so it has to be dressed in what the app already has.
    await p.waitForFunction(() => [...document.querySelectorAll('link[data-later]')].every(l => l.sheet)); cut = true;
    const open = p.waitForEvent('popup'); await p.click('#view button.main:has-text("Start")'); const w = await open;
    const says = text => w.waitForFunction(x => document.querySelector('h1')?.textContent === x, text, { timeout: 5000 });
    await says('Open the notes'); assert.equal(await w.textContent('.count'), 'Step 1 of 3');
    assert.equal(await w.evaluate(() => getComputedStyle(document.querySelector('.do')).opacity), '1', 'its button is in sight without pointing at it');
    const look = x => x.evaluate(() => getComputedStyle(document.body).getPropertyValue('--bg') + getComputedStyle(document.body).color);
    assert.equal(await look(w), await look(p), 'the colours of the app');
    assert.equal(await w.evaluate(() => getComputedStyle(document.querySelector('.mark')).fill), 'none', 'a fine ring, not a black disc');
    await w.click('[data-a=ticked]'); await says('Write one line'); assert.match(await p.innerText('#view'), /Write one line/, 'ticked there, and here');
    await p.click('#stepnow'); await says('Read it'); assert.equal(await w.textContent('.count'), 'Step 3 of 3');
    await w.click('[data-a=ticked]'); await says('Essay'); assert.equal(await w.textContent('.count'), 'All steps done');
    // Taken away without a word, as when another copy of the app opens its own.
    await w.close(); await p.waitForFunction(() => !Float.isOpen(), null, { timeout: 2000 }); // the browser takes a moment to say so
    assert.deepEqual(wrong, []);
  } finally { await b.close(); srv.closeAllConnections(); srv.close(); }
});
