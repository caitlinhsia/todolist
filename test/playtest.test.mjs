// What a fresh try-out found: words that vanished, no way back, and things that didn't say what was going on.
// Real presses, in a real page. Skipped where there's no Playwright.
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
const now = Date.now(), it = (id, text, more = {}) => ({ id, text, state: 'today', at: '', made: now, touched: now, ...more });
const some = n => Array.from({ length: n }, (_, k) => it(`i${k}`, `Thing ${k + 1}`));
const opts = { skip: !pw, timeout: 90000 };

async function app(save, fn) {
  const srv = http.createServer((q, a) => {
    const f = path.join(here, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const b = await pw.chromium.launch(), wrong = [];
  try {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await cx.newPage(), home = `http://localhost:${srv.address().port}/`;
    p.setDefaultTimeout(5000);
    p.on('pageerror', e => wrong.push(e.message));
    await p.addInitScript(x => { if (location.protocol === 'about:') return; if (!localStorage['just-this']) localStorage['just-this'] = x; }, JSON.stringify({ v: 1, seen: now, scene: 'sea', mins: 15, sound: false, still: true, items: [], ...save }));
    const ready = () => p.waitForFunction(() => document.querySelector('#view > *') && globalThis.Tidy && [...document.querySelectorAll('link[data-later]')].every(l => l.sheet));
    const t = { p, ready, to: k => p.click(`nav [data-to=${k}]`), saved: () => p.evaluate(() => JSON.parse(localStorage['just-this'])), typing: () => p.evaluate(() => localStorage['just-this-typing'] || ''), again: async () => { await p.waitForTimeout(400); await p.reload(); await ready(); await p.waitForFunction(() => !/"(sticky|routine [^"]*)":\{[^}]*"(text|steps)":"[^"]/.test(localStorage['just-this-typing'] || '')); }, tab: () => p.evaluate(() => document.querySelector('nav [aria-current]')?.dataset.to), open: () => p.evaluate(() => document.getElementById('sheet').open), back: async () => { await p.goBack(); await p.waitForTimeout(150); } };
    await p.goto(home); await ready(); await fn(t);
    assert.deepEqual(wrong, []);
  } finally { await b.close(); srv.close(); }
}

test('a half-typed sticky note, thought or routine is still there after a reload', opts, () => app({ items: some(2) }, async t => {
  const { p } = t;
  await p.click('[data-a=sticky-new]'); await p.fill('#sticky-text', 'Ask about the lab'); await t.again();
  assert.deepEqual((await t.saved()).stickies.map(n => n.text), ['Ask about the lab']); assert.equal(await t.typing(), '');
  await t.again(); assert.equal((await t.saved()).stickies.length, 1, 'only once');

  await t.to('todo'); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'routine-edit'; document.body.append(b); b.click(); b.remove(); });
  await p.fill('#r-name', 'After school'); await p.keyboard.press('Escape'); assert.equal(await t.open(), false);
  await t.again(); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'routine-edit'; document.body.append(b); b.click(); b.remove(); });
  assert.equal(await p.inputValue('#r-name'), 'After school', 'a name with no steps yet');
  await p.fill('#r-steps', 'Bag down\nEat 10 min'); await t.again();
  assert.deepEqual((await t.saved()).routines.map(r => [r.text, r.steps.length]), [['After school', 2]]); assert.equal(await t.typing(), '');

  await p.click('.upnext .main'); await p.fill('#thought', 'Text Sam'); await t.again();
  assert.equal(await p.inputValue('#thought'), 'Text Sam'); await p.press('#thought', 'Enter');
  assert.ok((await t.saved()).items.some(i => i.text === 'Text Sam')); assert.equal(await t.typing(), '');
}));

test('what’s cancelled or deleted doesn’t come back', opts, () => app({ items: some(2), stickies: [{ id: 's1', text: 'Old', tab: 'home', c: 0, x: 0, y: 0 }], routines: [{ id: 'r1', text: 'Morning', steps: [{ text: 'Drink water' }] }] }, async t => {
  const { p } = t, press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await press({ a: 'sticky', sid: 's1' }); await p.fill('#sticky-text', 'Changed'); await p.click('[data-a=sticky-drop]'); assert.equal(await t.typing(), '');
  await press({ a: 'routine-edit', rid: 'r1' }); await p.fill('#r-steps', 'Something else'); await p.click('#r-form [data-a=routines]'); assert.equal(await t.typing(), '');
  await t.again(); const s = await t.saved(); assert.equal((s.stickies || []).length, 0); assert.equal(s.routines[0].steps[0].text, 'Drink water');
}));

test('Back closes what’s open, then goes Home, then leaves', opts, () => app({ items: some(2), pages: [{ id: 'p1', kind: 'page', text: 'Biology', a: 'Cells', made: now, touched: now }, { id: 'c1', kind: 'cards', text: 'French', rows: [{ q: 'chat', a: 'cat' }, { q: 'chien', a: 'dog' }], made: now, touched: now }] }, async t => {
  const { p } = t;
  await t.to('todo'); await p.click('.todo .item'); assert.equal(await t.open(), true);
  await t.back(); assert.deepEqual([await t.open(), await t.tab()], [false, 'todo']);
  await t.back(); assert.equal(await t.tab(), 'home');
  await t.to('notes'); await p.click('[data-a=note-open][data-nid=p1]'); await t.back(); assert.deepEqual([await t.tab(), await p.locator('#n-back').count()], ['notes', 0]);
  await t.back(); assert.equal(await t.tab(), 'home');
  // A sheet inside a sheet goes back one at a time.
  await p.click('header [data-a=settings]'); await p.click('#sheet [data-a=scenes]'); await t.back(); assert.equal(await p.textContent('#sheet h1'), 'Settings');
  await t.back(); assert.equal(await t.open(), false);
  // Closed by hand, and from tab to tab: Back still takes one press each.
  await t.to('todo'); await p.click('.todo .item'); await p.click('#sheet .row button:has-text("Close")'); await t.to('done'); await t.to('timer'); await t.back(); assert.equal(await t.tab(), 'home');
  // Forward opens nothing, and breaks nothing.
  await p.goForward(); await p.waitForTimeout(150); assert.equal(await t.tab(), 'home');
  await t.to('done'); await t.again(); assert.equal(await t.tab(), 'home'); await t.to('todo'); await t.back(); assert.equal(await t.tab(), 'home');
  // The look around, and practising cards.
  const press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await press({ a: 'tour' }); assert.equal(await p.locator('#welcome').count(), 1); await t.back(); assert.deepEqual([await p.locator('#welcome').count(), await t.tab()], [0, 'home']);
  await press({ a: 'note-open', nid: 'c1', kind: 'cards' }); await p.click('[data-a=note-deal]'); await t.back(); assert.equal(await p.getAttribute('#n-back', 'data-a'), 'note-list');
  await t.back(); assert.equal(await p.locator('#n-back').count(), 0); await t.back(); assert.equal(await t.tab(), 'home');
  // From Home, with places left behind, it leaves.
  await t.to('todo'); await t.to('home'); await p.goBack().catch(() => {}); await p.waitForTimeout(400); assert.match(p.url(), /^about:blank/);
}));

test('words for one day don’t turn up on another, and the offer to carry on outlasts a reload', opts, () => app({ items: some(3) }, async t => {
  const { p } = t, day = n => new Date(now + n * 864e5).toLocaleDateString('sv'), press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await press({ a: 'day', day: day(2) }); await p.fill('#daybox', 'day half'); await t.back();
  await press({ a: 'day', day: day(3) }); assert.equal(await p.inputValue('#daybox'), ''); await t.back();
  await press({ a: 'day', day: day(2) }); assert.equal(await p.inputValue('#daybox'), 'day half'); await p.press('#daybox', 'Enter'); assert.equal((await t.saved()).items.find(i => i.text === 'day half').due, day(2)); await t.back();
  await press({ a: 'routine-edit' }); await p.fill('#r-name', 'After school'); await t.back(); await press({ a: 'routine-edit' }); assert.equal(await p.inputValue('#r-name'), 'After school'); await t.back();
  await p.evaluate(() => localStorage['just-this-offer'] = JSON.stringify({ id: 'i2', at: Date.now() - 36e5 }));
  await t.again(); assert.match(await p.textContent('.upnext'), /You were doing.*Thing 3/s); await t.to('done'); await t.again(); assert.match(await p.textContent('.upnext'), /You were doing.*Thing 3/s);
  await p.click('.upnext .tick'); await t.again(); assert.doesNotMatch(await p.textContent('.upnext'), /You were doing/);
}));

test('To do says a timer is on, and Home keeps the offer to carry on', opts, () => app({ items: some(3) }, async t => {
  const { p } = t;
  await p.click('.upnext .main'); await t.to('todo');
  assert.match(await p.textContent('.running'), /Thing 1Ends .*Back to it/); assert.match(await p.textContent('.todo[data-id=i0] small'), /^Timer on/);
  await p.evaluate(() => { const s = JSON.parse(localStorage['just-this']); s.focus.since = null; s.focus.used = 6e4; localStorage['just-this'] = JSON.stringify(s); });
  await p.addInitScript(() => { if (!sessionStorage.went) { sessionStorage.went = 1; localStorage['just-this-left'] = Date.now() - 36e5; } });
  await p.reload(); await t.ready();
  assert.match(await p.textContent('.upnext'), /You were doing/); await t.to('done'); await t.to('home'); assert.match(await p.textContent('.upnext'), /You were doing.*Thing 1.*Carry on/s);
  await p.click('[data-a=carry]'); await t.to('home'); assert.match(await p.textContent('.upnext'), /Back to it/);
}));

test('the main to-do can be ticked off on Home, and Plan my day shows there are more', opts, () => app({ items: some(12) }, async t => {
  const { p } = t;
  await p.click('.upnext .tick'); assert.equal((await t.saved()).items.find(i => i.id === 'i0').state, 'done'); assert.match(await p.textContent('.upnext h2'), /Thing 2/);
  await t.to('todo'); await p.click('[data-a=planday]'); const all = p.locator('#dp-all');
  assert.equal(await all.textContent(), 'Show all 11'); const box = await all.boundingBox(); assert.ok(box.y + box.height < 844);
  assert.equal(await p.evaluate(() => { const u = document.getElementById('dp-list'); return u.scrollHeight - u.clientHeight; }), 0, 'none are hidden inside');
  await all.click(); assert.equal(await p.locator('#dp-list [data-pick]').count(), 11);
  assert.equal(await p.evaluate(() => { const u = document.getElementById('dp-list'); return u.scrollHeight - u.clientHeight; }), 0);
  const go = await p.locator('#dp-go').boundingBox(); assert.ok(go.y + go.height <= 844, 'the button stays in reach');
}));

test('the small things: pausing, late to-dos, reminders and Escape', opts, () => app({ items: [it('a', 'Read chapter four'), it('late', 'Call the dentist', { due: new Date(now - 4 * 36e5).toLocaleDateString('sv'), at: '00:01' }), it('ahead', 'Snacks', { due: new Date(now + 3 * 864e5).toLocaleDateString('sv'), mins: 15 })], sets: { on: false, of: 3, mins: 15, rest: 3 } }, async t => {
  const { p } = t, press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await t.to('todo'); assert.match(await p.textContent('.todo[data-id=late] small'), /^Was /); assert.match(await p.textContent('.todo[data-id=ahead] small'), /^Due /);
  // Remind me goes back to the to-do it was opened from, with Back or Escape. Opened by itself, it closes.
  await press({ a: 'edit', id: 'a' }); await p.click('#sheet [data-a=remind]'); await p.click('#remindform .back'); assert.equal(await p.inputValue('#e-text'), 'Read chapter four');
  await p.click('#sheet [data-a=remind]'); await p.keyboard.press('Escape'); assert.equal(await p.inputValue('#e-text'), 'Read chapter four'); await p.keyboard.press('Escape'); assert.equal(await t.open(), false);
  await press({ a: 'remind', id: 'a' }); assert.equal(await p.locator('#remindform .back').count(), 0); await p.keyboard.press('Escape'); assert.equal(await t.open(), false);
  await press({ a: 'settings' }); await p.click('#sheet [data-a=scenes]'); await p.keyboard.press('Escape'); assert.equal(await p.textContent('#sheet h1'), 'Settings'); await p.keyboard.press('Escape');
  // Too many minutes is said in the app's own words.
  await press({ a: 'lengths' }); await p.fill('#custommins', '500'); await p.click('#customform .join button'); assert.equal(await p.textContent('#said'), 'Any number from 1 to 180.'); await p.keyboard.press('Escape');
  await press({ a: 'start', id: 'a' }); const top = () => p.evaluate(() => Math.round(document.getElementById('dial').getBoundingClientRect().top)), was = await top();
  assert.equal(await p.textContent('.going .main'), 'Finish'); await p.click('[data-a=pause]'); assert.equal(await p.textContent('.going .main'), 'Carry on');
  await press({ a: 'rest' }); assert.equal(await top(), was, 'the ring stays where it was');
}));

test('a sticky note emptied in one tab goes, even if another tab had kept it', opts, () => app({ items: some(1) }, async t => {
  const { p } = t;
  await p.click('[data-a=sticky-new]'); await p.fill('#sticky-text', 'Lab');
  const q = await p.context().newPage(); await q.goto(p.url()); await q.waitForFunction(() => JSON.parse(localStorage['just-this']).stickies?.length); await q.close();
  await p.fill('#sticky-text', ''); await p.click('#sticky-form .main'); await p.waitForTimeout(100); assert.equal((await t.saved()).stickies?.length || 0, 0);
}));

test('a double tap on a circle finishes one thing, and quick taps on two circles finish both', opts, () => app({ items: some(5) }, async t => {
  const { p } = t, done = async () => (await t.saved()).items.filter(i => i.state === 'done').length;
  await t.to('todo');
  const at = async n => { const r = await p.locator('.todo .tick').nth(n).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await p.mouse.dblclick(...await at(0)); await p.waitForTimeout(500);
  assert.equal(await done(), 1);
  const second = await at(2);
  await p.mouse.click(...await at(0)); await p.mouse.click(...second); await p.waitForTimeout(300);
  assert.equal(await done(), 3);
  await t.to('home'); await p.waitForTimeout(500);
  const r = await p.locator('.named .tick').boundingBox();
  await p.mouse.dblclick(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(300);
  assert.equal(await done(), 4);
}));

test('after a bookmark is used with the app open, Back goes Home, then leaves', opts, async () => {
  for (const from of ['home', 'todo', 'sheet']) await app({ items: some(2) }, async t => {
    const { p } = t;
    if (from !== 'home') await t.to('todo');
    if (from === 'sheet') await p.click('.todo .item');
    await p.evaluate(() => { const a = document.createElement('a'); a.id = 'link'; a.href = '#add=Milk'; a.textContent = 'x'; a.style = 'position:fixed;inset:0 auto auto 0;z-index:9'; (document.querySelector('dialog[open]') || document.body).append(a); });
    await p.click('#link'); await p.waitForTimeout(200);
    assert.deepEqual([await t.tab(), await t.open(), await p.inputValue('#new')], ['todo', false, 'Milk'], from);
    await t.back(); assert.equal(await t.tab(), 'home', from);
    await p.goBack().catch(() => {}); await p.waitForTimeout(500); assert.match(p.url(), /^about:blank/, from);
  });
});

test('quick ticks down the list all count, even where the next one slides into place', opts, () => app({ items: some(4) }, async t => {
  const { p } = t; await t.to('todo');
  for (let k = 0; k < 3; k++) { await p.locator('.todo .tick').first().click(); await p.waitForTimeout(330); }
  assert.equal((await t.saved()).items.filter(i => i.state === 'done').length, 3);
}));

test('a map from before isn’t listed twice, and a short note stays off the map', opts, () => app({ v: 1, items: [it('s', 'School', { state: 'note' }), it('c', 'chem', { state: 'note' }), it('x', 'Locker code')] }, async t => {
  const { p } = t; await t.to('notes');
  assert.equal(await p.locator('.n-card').count(), 1); assert.doesNotMatch(await p.textContent('#n-all'), /Short notes/);
  await t.to('todo'); await p.click('.todo .item'); await p.evaluate(() => { const b = document.createElement('button'); Object.assign(b.dataset, { a: 'note', id: 'x' }); document.body.append(b); b.click(); b.remove(); });
  await t.to('notes'); assert.match(await p.textContent('#n-all'), /Short notes[^]*Locker code/);
  await t.again(); await t.to('notes'); assert.match(await p.textContent('#n-all'), /Short notes[^]*Locker code/);
  await p.click('.n-open'); assert.deepEqual((await p.locator('.map-node.top').allTextContents()).sort(), ['School', 'chem']);
}));

test('a finished routine is in Done, Upcoming goes to the seventh day, and a plan isn’t shown twice', opts, () => {
  const on = n => { const d = new Date(); d.setHours(12); if (new Date().getHours() < 4) d.setDate(d.getDate() - 1); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
  return app({ items: [it('a', 'First', { pri: 1 }), it('w', 'Far thing', { state: 'later', due: on(7) }), it('m', 'Tomorrow thing', { mins: 20, due: on(1) }), it('n', 'Other', { state: 'later', due: on(1) })], routines: [{ id: 'r1', text: 'Homework', steps: [{ text: 'Open the book' }, { text: 'Read' }] }] }, async t => {
    const { p } = t; await p.click('#due-soon');
    const soon = await p.textContent('#due-list'); assert.match(soon, /Far thing/); assert.match(soon, /Other/); assert.doesNotMatch(soon, /Tomorrow thing/);
    await t.to('todo'); await p.evaluate(() => { const b = document.createElement('button'); Object.assign(b.dataset, { a: 'routine-start', rid: 'r1' }); document.body.append(b); b.click(); b.remove(); });
    await p.click('[data-a=routine-next]'); await p.waitForTimeout(330); await p.click('[data-a=routine-next]'); await p.click('[data-a=routine-leave]');
    await t.to('done'); assert.match(await p.textContent('#found'), /Homework/);
  });
});

test('with rounds on, a plan counts a whole set for each to-do', opts, () => app({ items: some(2), sets: { on: true, of: 4, mins: 25, rest: 5 } }, async t => {
  const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'planday'; document.body.append(b); b.click(); b.remove(); });
  const long = async () => { await p.click('#dp-long'); return p.locator('#sheet select[data-long]').evaluateAll(e => e.map(x => x.value)); }, plan = () => p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'planday'; document.body.append(b); b.click(); b.remove(); });
  assert.deepEqual(await long(), ['115', '115']); await p.click('#dp-go');
  assert.deepEqual((await t.saved()).items.map(i => i.mins), [15, 15], 'the usual length, for when rounds are off'); await plan(); assert.deepEqual(await long(), ['115', '115']);
}));

test('Start with nothing typed says what to do, and at midnight Done names the day that’s ending', opts, async () => {
  await app({ items: [] }, async t => { await t.to('timer'); await t.p.click('#fresh .main'); assert.match(await t.p.textContent('#toast'), /Type what you’re doing first/); assert.equal(await t.p.evaluate(() => document.activeElement.id), 'freshbox'); });
  const at = new Date(2026, 11, 28, 0, 5).getTime();
  await app({ seen: at, items: [it('d', 'Essay', { state: 'done', doneAt: at - 36e5 })] }, async t => {
    await t.p.clock.setFixedTime(at); await t.p.reload(); await t.ready(); await t.to('done');
    assert.equal(await t.p.locator('#found h2').first().textContent(), 'Sunday');
  });
});

test('Your week can always be closed without scrolling', opts, () => {
  const at = new Date(2026, 11, 27, 15).getTime();
  return app({ seen: at, items: Array.from({ length: 14 }, (_, k) => it(`n${k}`, `Finished ${k}`, { state: 'done', doneAt: at - (k % 7) * 864e5 - k * 6e4 })) }, async t => {
    await t.p.clock.setFixedTime(at); await t.p.reload(); await t.ready();
    for (const [width, height] of [[1366, 768], [1280, 650], [390, 664]]) { await t.p.setViewportSize({ width, height }); await t.p.evaluate(() => { document.getElementById('sheet').close(); const b = document.createElement('button'); b.dataset.a = 'recap'; document.body.append(b); b.click(); b.remove(); }); const r = await t.p.locator('.recap > button').boundingBox(); assert.ok(r.y > 0 && r.y + r.height <= height, `${width}x${height}: ${r.y}`); }
  });
});
