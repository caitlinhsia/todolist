// The real thing in a browser: the live version (from git) moving up to this one, back, and up again.
// Skipped where there's no Playwright, or no copy of the live version in git.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url), live = need('./live.json');
const find = () => { for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return need(p); } catch {} };
const pw = find(), was = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
let ready = !!pw;
try { execFileSync('tar', ['x', '-C', was], { input: execFileSync('git', ['archive', live.commit, '--', ':!.claude', ':!test'], { cwd: here, maxBuffer: 1e8 }) }); } catch { ready = false; }
process.on('exit', () => fs.rmSync(was, { recursive: true, force: true }));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
// One address that can change version, lose files or go away, as a phone would see it.
async function site() {
  const w = { root: was, lost: [], down: false };
  const srv = http.createServer((q, a) => {
    const f = new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html').slice(1), file = path.join(w.root, f);
    if (w.down || w.lost.includes(f)) return q.socket.destroy();
    if (f.startsWith('api/') || !fs.existsSync(file)) { a.writeHead(f.startsWith('api/') ? 503 : 404); return a.end(); }
    const body = fs.readFileSync(file), etag = `"${createHash('md5').update(body).digest('hex')}"`, head = { etag, 'cache-control': 'public, max-age=0, must-revalidate', 'content-type': TYPES[path.extname(f)] || 'text/plain' };
    if (q.headers['if-none-match'] === etag) { a.writeHead(304, head); return a.end(); }
    a.writeHead(200, head); a.end(body);
  });
  await new Promise(r => srv.listen(0, r));
  return Object.assign(w, { at: `http://localhost:${srv.address().port}/`, close: () => { srv.closeAllConnections(); srv.close(); } });
}
const saved = p => p.evaluate(() => JSON.parse(localStorage['just-this']));
const version = p => p.evaluate(() => typeof Notes === 'undefined' ? 'live' : 'new');
const ids = s => s.items.map(i => i.id).sort();
const settled = p => p.waitForFunction(() => navigator.serviceWorker.controller && document.querySelector('#view > *'));
// Has the browser look for another version's worker now, and waits until it has finished taking over. Opening the page in the middle of that can leave it hanging.
const still = async p => {
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await until(() => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r && !r.installing && !r.waiting && r.active?.state === 'activated'; }));
};
async function until(what, ms = 15000) { const end = Date.now() + ms; for (;;) { if (await what()) return; if (Date.now() > end) assert.fail('took too long'); await new Promise(r => setTimeout(r, 150)); } }
// Someone who has used the live version for a while, with it saved on their phone.
async function person(b, w) {
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), p = await cx.newPage(), errors = [];
  cx.on('page', x => x.on('pageerror', e => errors.push(e.message))); p.on('pageerror', e => errors.push(e.message));
  await cx.addInitScript(s => { if (location.protocol === 'http:' && !localStorage.put) { localStorage.setItem('just-this', s); localStorage.put = 1; } }, JSON.stringify(live.save));
  await p.goto(w.at); await settled(p);
  assert.equal(await version(p), 'live');
  return { cx, p, errors };
}

test('moving up from the live version, offline, back, and up again', { skip: !ready, timeout: 90000 }, async () => {
  const w = await site(), b = await pw.chromium.launch();
  try {
    const { p, errors } = await person(b, w), before = await saved(p);
    w.root = here;
    await p.goto(w.at); await settled(p);
    assert.equal(await version(p), 'new', 'the first time it’s opened');
    assert.deepEqual(ids(await saved(p)), ids(before));
    await until(() => p.evaluate(async () => (await caches.keys()).some(k => k.startsWith('just-this-set-')) && !(await caches.keys()).some(k => /^just-this-\d/.test(k))));
    w.down = true;
    await p.goto(w.at); await settled(p);
    assert.equal(await version(p), 'new', 'offline');
    w.down = false;
    await p.evaluate(() => { const s = JSON.parse(localStorage['just-this']); s.pages = [{ id: 'p1', kind: 'page', text: 'Biology', a: 'Cells', made: 1, touched: 2 }]; s.shade = 'dark'; localStorage['just-this'] = JSON.stringify(s); });
    await p.reload(); await settled(p);
    w.root = was;
    let n = 0;
    do { await p.goto(w.at); await settled(p); await still(p); } while (await version(p) !== 'live' && ++n < 5);
    assert.ok(n < 5, 'back on the live version');
    assert.deepEqual(ids(await saved(p)), ids(before)); assert.equal((await saved(p)).pages, undefined);
    w.root = here;
    await p.goto(w.at); await settled(p);
    assert.equal(await version(p), 'new'); assert.equal((await saved(p)).pages[0].text, 'Biology'); assert.equal((await saved(p)).shade, 'dark');
    assert.deepEqual(errors, []);
  } finally { await b.close(); w.close(); }
});
test('a tab left open on the live version doesn’t take notes away', { skip: !ready, timeout: 60000 }, async () => {
  const w = await site(), b = await pw.chromium.launch();
  try {
    const { cx, p, errors } = await person(b, w);
    w.root = here;
    const q = await cx.newPage();
    await q.goto(w.at); await settled(q);
    assert.deepEqual([await version(p), await version(q)], ['live', 'new']);
    const add = async (x, text) => { await x.locator('nav [data-to=todo]').click(); await x.fill('#new', text); await x.locator('#add button').click(); };
    await q.locator('nav [data-to=notes]').click(); await q.locator('#n-new').click(); await q.locator('dialog [data-kind=page]').click();
    await q.fill('#n-text', 'Biology'); await q.fill('#n-a', 'Cells have walls'); await q.waitForTimeout(500);
    assert.equal((await saved(q)).pages.length, 1);
    await add(p, 'From the live tab'); await p.waitForTimeout(500);
    await add(q, 'From the new tab'); await q.waitForTimeout(500);
    const s = await saved(q);
    assert.equal(s.pages?.[0]?.text, 'Biology'); assert.ok(['From the live tab', 'From the new tab'].every(t => s.items.some(i => i.text === t)));
    assert.deepEqual(errors, []);
  } finally { await b.close(); w.close(); }
});
test('a file that doesn’t arrive while moving up never costs the list', { skip: !ready, timeout: 60000 }, async () => {
  const w = await site(), b = await pw.chromium.launch();
  try {
    for (const lost of [['pace.js'], ['notes.js', 'app.js'], ['index.html']]) {
      w.root = was; w.lost = [];
      const { cx, p } = await person(b, w), before = ids(await saved(p));
      w.root = here; w.lost = lost;
      await p.goto(w.at); await p.waitForTimeout(500);
      assert.deepEqual(ids(await saved(p)), before, lost.join());
      w.lost = [];
      await p.goto(w.at); await settled(p);
      assert.equal(await version(p), 'new'); assert.deepEqual(ids(await saved(p)), before, `${lost.join()}, the next time`);
      await cx.close();
    }
  } finally { await b.close(); w.close(); }
});
