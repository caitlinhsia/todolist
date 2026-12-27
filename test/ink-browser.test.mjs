// The squares behind understood words, in a browser: right behind the words, moving with them, and gone when pressed. Skipped where there's no Playwright.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url);
const pw = (() => { for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return need(p); } catch {} })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

test('understood words have a square right behind them, and pressing it makes them plain', { skip: !pw, timeout: 60000 }, async () => {
  const srv = http.createServer((q, a) => {
    const f = path.join(here, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const b = await pw.chromium.launch();
  try {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await cx.newPage(), wrong = [];
    p.on('pageerror', e => wrong.push(e.message));
    await p.goto(`http://localhost:${srv.address().port}/`);
    await p.click('nav button:has-text("To do")');
    const squares = () => p.evaluate(() => [...document.querySelectorAll('.ink mark')].map(m => m.textContent));
    // How far each square is from where the words before it end.
    const off = box => p.evaluate(id => {
      const e = document.getElementById(id), css = getComputedStyle(e), c = e.parentNode.appendChild(document.createElement('span'));
      c.style.cssText = 'position:absolute;white-space:pre'; c.style.font = css.font;
      const wide = t => { c.textContent = t; return c.getBoundingClientRect().width; };
      const far = Math.max(...[...e.previousElementSibling.querySelectorAll('mark')].map(m => Math.abs(m.getBoundingClientRect().left - (e.getBoundingClientRect().left + parseFloat(css.paddingLeft) - e.scrollLeft + wide(e.value.slice(0, e.value.indexOf(m.textContent)))))));
      c.remove();
      return far;
    }, box);
    await p.click('#new'); await p.keyboard.type('Math homework tmr 3pm p1');
    assert.deepEqual(await squares(), ['tmr 3pm', 'p1']); assert.ok(await off('new') < 1);
    const m = await p.locator('.ink mark').last().boundingBox();
    await p.mouse.click(m.x + m.width / 2, m.y + m.height / 2);
    assert.deepEqual(await squares(), ['tmr 3pm']);
    await p.keyboard.press('End'); await p.keyboard.type(' in the drawer with the other screws and nails #shed');
    assert.deepEqual(await squares(), ['tmr 3pm', '#shed']); assert.ok(await p.evaluate(() => document.getElementById('new').scrollLeft) > 50); await p.waitForTimeout(100); assert.ok(await off('new') < 1, 'they move with the words');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => { const i = JSON.parse(localStorage['just-this']).items.find(x => /^Math/.test(x.text)); return `${i.text}|${i.pri || 0}|${i.at}`; }), 'Math homework p1 in the drawer with the other screws and nails|0|15:00');
    assert.deepEqual(await squares(), []);
    // The small box over the Timer has them too.
    await p.click('nav button:has-text("Timer")'); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('n');
    if (await p.locator('#jotbox').count()) { await p.keyboard.type('Essay fri 3pm'); assert.deepEqual(await squares(), ['fri 3pm']); assert.ok(await off('jotbox') < 1); }
    assert.deepEqual(wrong, []);
  } finally { await b.close(); srv.closeAllConnections(); srv.close(); }
});
