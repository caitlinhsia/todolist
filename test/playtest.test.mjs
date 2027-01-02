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

test('the small things: pausing, late to-dos, reminders and Escape', opts, () => app({ items: [it('a', 'Read chapter four'), it('late', 'Call the dentist', { due: new Date(now).toLocaleDateString('sv'), at: '00:01' }), it('ahead', 'Snacks', { due: new Date(now + 3 * 864e5).toLocaleDateString('sv'), mins: 15 })], sets: { on: false, of: 3, mins: 15, rest: 3 } }, async t => {
  const { p } = t, press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await t.to('todo'); assert.match(await p.textContent('.todo[data-id=late] small'), /, was /); assert.match(await p.textContent('.todo[data-id=ahead] small'), /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day/);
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
  const on = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
  return app({ items: [it('a', 'First', { pri: 1 }), it('w', 'Far thing', { state: 'later', due: on(7) }), it('m', 'Tomorrow thing', { mins: 20, due: on(1) }), it('n', 'Other', { state: 'later', due: on(1) })], routines: [{ id: 'r1', text: 'Homework', steps: [{ text: 'Open the book' }, { text: 'Read' }] }] }, async t => {
    const { p } = t; await p.click('#due-soon');
    const soon = (await p.locator('.bday').allTextContents()).slice(1).join(' '); assert.match(soon, /Far thing/); assert.match(soon, /Other/); assert.doesNotMatch(soon, /Tomorrow thing/);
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
    assert.equal(await t.p.locator('#found .list:not(.week) h2').first().textContent(), 'Sunday');
  });
});

test('Your week can always be closed without scrolling', opts, () => {
  const at = new Date(2026, 11, 27, 15).getTime();
  return app({ seen: at, items: Array.from({ length: 14 }, (_, k) => it(`n${k}`, `Finished ${k}`, { state: 'done', doneAt: at - (k % 7) * 864e5 - k * 6e4 })) }, async t => {
    await t.p.clock.setFixedTime(at); await t.p.reload(); await t.ready();
    for (const [width, height] of [[1366, 768], [1280, 650], [390, 664]]) { await t.p.setViewportSize({ width, height }); await t.p.evaluate(() => { document.getElementById('sheet').close(); const b = document.createElement('button'); b.dataset.a = 'recap'; document.body.append(b); b.click(); b.remove(); }); const r = await t.p.locator('.recap > button').boundingBox(); assert.ok(r.y > 0 && r.y + r.height <= height, `${width}x${height}: ${r.y}`); }
  });
});

/* Notes and the map */
const idea = (id, text, more) => it(id, text, { state: 'note', ...more });
const two = () => [idea('bio', 'Biology', { hub: true }), idea('cell', 'Cell parts', { parent: 'bio' }), it('lab', 'Label the diagram', { parent: 'cell', state: 'inbox' }), idea('chem', 'Chemistry', { hub: true }), idea('atom', 'Atoms', { parent: 'chem', links: [{ to: 'cell' }] })];
const openMap = async (t, name) => { await t.to('notes'); if (await t.p.locator('#n-back').count()) await t.p.click('#n-back'); await t.p.click(`.n-open:has-text("${name}")`); await t.p.waitForSelector('button.map-node'); }, press = (p, name) => p.click(`.map-menu button:text-is("${name}")`);

test('what’s added under a topic is an idea, and only becomes a to-do when asked', opts, () => app({ items: two() }, async t => {
  const { p } = t, was = (await t.saved()).items.find(i => i.id === 'lab'), of = async text => (await t.saved()).items.find(i => i.text === text);
  await openMap(t, 'Biology'); await p.click('#map-n-cell'); await press(p, 'Add'); await p.fill('#map-type', 'membrane'); await p.press('#map-type', 'Tab'); await p.fill('#map-type', 'lipids'); await p.press('#map-type', 'Enter'); await p.press('#map-type', 'Escape'); await p.waitForTimeout(400);
  const m = await of('membrane'); assert.deepEqual([m.state, m.parent, (await of('lipids')).state, (await of('lipids')).parent], ['note', 'cell', 'note', m.id]);
  await p.click('#map-n-lab'); await press(p, 'Add'); await p.fill('#map-type', 'Find a pencil'); await p.press('#map-type', 'Enter'); await p.press('#map-type', 'Escape'); await p.waitForTimeout(400);
  assert.equal((await of('Find a pencil')).state, 'inbox', 'part of a to-do is a to-do');
  await t.to('todo'); await p.click('#as-lists'); await p.click('#l-all'); assert.doesNotMatch(await p.textContent('#view'), /membrane|lipids/); assert.match(await p.textContent('#view'), /Label the diagram/);
  await openMap(t, 'Biology'); await p.click(`#map-n-${m.id}`); await press(p, 'More'); await press(p, 'Make it a to-do'); await p.waitForTimeout(400);
  const now = await of('membrane'); assert.notEqual(now.state, 'note'); assert.equal(now.parent, 'cell'); assert.equal(await p.locator('.m-task').count(), 3);
  await t.again(); assert.equal((await of('lipids')).parent, m.id); assert.deepEqual({ ...(await of('Label the diagram')), touched: 0 }, { ...was, touched: 0 }, 'one from before is as it was');
}));

test('each map is its own page, and a connection to another map can be followed and removed', opts, () => app({ items: two() }, async t => {
  const { p } = t, names = async () => (await p.locator('.map-node').allTextContents()).map(x => x.replace(/,.*/, '')).sort();
  await openMap(t, 'Biology'); assert.deepEqual(await names(), ['Biology', 'Cell parts', 'Label the diagram']); assert.equal(await p.locator('.map-tabs').count(), 0);
  await openMap(t, 'Chemistry'); assert.deepEqual(await names(), ['Atoms', 'Chemistry']);
  await p.click('#map-n-atom'); await press(p, 'More'); await press(p, 'Connected to Cell parts'); await press(p, 'Go to Cell parts');
  assert.equal(await p.getAttribute('#map-n-cell', 'aria-pressed'), 'true');
  await press(p, 'More'); await press(p, 'Connected to Atoms'); await press(p, 'Disconnect'); await p.waitForTimeout(400); assert.ok(!(await t.saved()).items.some(i => i.links));
  // Moving to another map goes along with it.
  await p.click('#map-n-cell'); await press(p, 'More'); await press(p, 'Move'); await p.click('.map-tabs button:text-is("Chemistry")'); await p.click('#map-n-atom'); await p.waitForTimeout(400);
  assert.equal((await t.saved()).items.find(i => i.id === 'cell').parent, 'atom'); assert.ok((await names()).includes('Cell parts'));
  // A new one starts from the same place as a note, and one that's never named isn't kept.
  await t.to('notes'); await p.click('[data-a=note-make][data-kind=map]'); assert.equal(await p.locator('.map-node').count(), 1); await p.press('#map-type', 'Escape'); assert.equal(await p.locator('#n-new').count(), 1);
  await p.click('[data-a=note-make][data-kind=map]'); await p.fill('#map-type', 'French'); await p.press('#map-type', 'Enter'); await p.press('#map-type', 'Escape'); await p.waitForTimeout(400);
  assert.deepEqual(await names(), ['French']); assert.equal((await t.saved()).items.length, 6);
  // Deleting it goes back to the list, and leaves the others alone.
  await press(p, 'Delete this map'); await p.waitForTimeout(400); assert.equal(await p.locator('#n-new').count(), 1); assert.equal((await t.saved()).items.length, 5);
}));

test('a topic can have its own colour and a small detail, and what’s under it follows the colour', opts, () => app({ items: two() }, async t => {
  const { p } = t, cell = async () => (await t.saved()).items.find(i => i.id === 'cell'), cls = id => p.evaluate(id => document.getElementById(`map-n-${id}`).closest('li').className, id);
  await openMap(t, 'Biology'); assert.deepEqual([await cls('cell'), await cls('lab')], ['map-cp', 'map-cp'], 'all one colour to start with');
  await p.click('#map-n-cell'); await press(p, 'More'); await press(p, 'Color'); await p.click('#map-hue-3'); await p.waitForTimeout(400); assert.equal((await cell()).hue, 3); assert.deepEqual([await cls('cell'), await cls('lab')], ['map-c2', 'map-c2']);
  await p.click('#map-hue-0'); await p.waitForTimeout(400); assert.ok(!('hue' in await cell())); await press(p, 'Done');
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.click('#map-n-cell'); await press(p, 'Detail'); await p.fill('#map-type', `The working parts inside a cell, at ${width}`); await p.press('#map-type', 'Enter'); await p.waitForTimeout(400);
    assert.match((await cell()).about, new RegExp(`at ${width}$`));
    const hit = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), a = r(document.querySelector('.map-about')); return [...document.querySelectorAll('.map-node')].filter(e => { const b = r(e); return b.left < a.right - 1 && b.right > a.left + 1 && b.top < a.bottom - 1 && b.bottom > a.top + 1; }).map(e => e.textContent); });
    assert.deepEqual(hit, [], `clear of the topics at ${width}`);
  }
  await t.again(); await t.to('notes'); await openMap(t, 'Biology'); assert.match(await p.textContent('.map-about'), /at 1280/);
  await p.click('#map-n-cell'); await press(p, 'More'); await press(p, 'Remove the detail'); await p.waitForTimeout(400); assert.ok(!('about' in await cell()));
}));

test('a topic half typed when the page goes away is kept', opts, () => app({ items: two() }, async t => {
  const { p } = t; await openMap(t, 'Biology'); await p.click('.map-foot .main'); await p.fill('#map-type', 'Half a thou'); await p.reload(); await t.ready();
  assert.ok((await t.saved()).items.some(i => i.text === 'Half a thou' && i.parent === 'bio' && i.state === 'note'));
}));

test('notes are listed by name, by when they last changed, and a new one is only a title and the writing', opts, () => {
  const page = (id, text, days) => ({ id, kind: 'page', text, a: `Inside ${text}`, made: now - days * 864e5, touched: now - days * 864e5 });
  return app({ items: two(), pages: [page('n1', 'Today note', 0), page('n2', 'Week note', 4), page('n3', 'Old note', 30)] }, async t => {
    const { p } = t; await t.to('notes');
    assert.deepEqual(await p.locator('#n-all h2').allTextContents(), ['Today', 'Previous 7 days', 'Older']); assert.equal(await p.locator('.n-open').count(), 5); assert.doesNotMatch(await p.textContent('#n-all'), /Inside/);
    await p.fill('#n-find', 'inside old'); assert.match(await p.textContent('#n-all'), /Old note/); await p.fill('#n-find', '');
    await p.click('#n-new'); assert.equal(await p.locator('.n-note textarea').count(), 2); assert.doesNotMatch(await p.innerText('.n-note'), /layout|Mind map|Delete/i);
    await p.fill('#n-a', 'Written and left'); await t.again(); assert.ok((await t.saved()).pages.some(x => x.a === 'Written and left'));
  });
});

test('words on the map stay whole, one button is called More, and the hint about dragging goes once it’s done', opts, () => app({ items: [idea('b', 'Bio', { hub: true }), idea('p', 'Photosynthesis and light reactions', { parent: 'b' })] }, async t => {
  const { p } = t; await openMap(t, 'Bio');
  assert.ok(await p.evaluate(() => { const n = document.querySelector('#map-n-p span').firstChild, r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 14); return r.getClientRects().length === 1; }));
  assert.match(await p.textContent('.map-foot'), /to move/i);
  const b = await p.locator('#map-n-p').boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 10, b.y + 80, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
  assert.ok((await t.saved()).items.find(i => i.id === 'p').spot); assert.doesNotMatch(await p.textContent('.map-foot'), /to move/i);
  await t.again(); await openMap(t, 'Bio'); assert.doesNotMatch(await p.textContent('.map-foot'), /to move/i);
  await p.click('#map-n-p'); assert.equal(await p.locator('button:text-is("More"),summary:text-is("More")').count(), 1); assert.equal(await p.locator('.map-menu button:text-is("Rename")').count(), 1);
}));

test('a sticky note on another tab is counted on a laptop, and can be found', opts, () => app({ items: some(1), stickies: [{ id: 's1', text: 'Locker', tab: 'notes' }] }, async t => {
  const { p } = t; await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(200);
  assert.match(await p.innerText('#sticky-new'), /Sticky notes 1/); await p.click('#sticky-new'); assert.match(await p.innerText('#sheet'), /On Notes\s+[^]*Locker/); await p.click('#sheet [data-a=close]');
  await t.to('notes'); assert.match(await p.innerText('#sticky-new'), /^\s*Sticky note\s*$/); await p.click('#sticky-new'); assert.equal(await p.locator('#sticky-text').count(), 1);
}));
test('the name at the top goes Home from every page, and what’s half typed and the timer carry on', opts, () => app({ items: some(2), pages: [{ id: 'p1', kind: 'page', text: 'Biology', a: 'Cells', made: now, touched: now }] }, async t => {
  const { p } = t, home = async () => { await p.click('.logo'); assert.equal(await p.getAttribute('nav [aria-current]', 'data-to'), 'home'); };
  await t.to('todo'); await p.fill('#new', 'Buy glue tmr'); await home(); assert.equal(await p.inputValue('#new'), 'Buy glue tmr');
  await t.to('done'); await home();
  await t.to('notes'); await p.click('.n-open:has-text("Biology")'); await home();
  await t.to('timer'); await p.click('#view button.main:has-text("Start")'); await home();
  assert.ok(await p.evaluate(() => JSON.parse(localStorage['just-this']).focus?.since), 'still running');
}));

test('one press deletes a to-do from its row, several go together, and Undo brings them all back', opts, () => app({ items: [...some(4), it('rep', 'Water the plants', { due: new Date(now).toLocaleDateString('sv'), repeat: { n: 1, unit: 'week', days: [] } })] }, async t => {
  const { p } = t, ids = async () => (await t.saved()).items.map(i => i.id).sort(), all = await ids(), undo = () => p.click('#toast [data-a=undo]');
  const bin = id => p.evaluate(id => document.getElementById('b-' + id).click(), id); // a phone has no bin to see
  await p.click('.upnext h2 button'); assert.equal(await t.open(), true, 'the name on Home opens it'); await t.back();
  await t.to('todo');
  await bin('i0'); await bin('i1'); assert.equal((await ids()).length, 3); await undo(); assert.deepEqual(await ids(), all, 'one after another comes back together');
  // A finger sweeps it away. A short sweep doesn't.
  const c = await p.context().newCDPSession(p), sweep = async far => { const r = await p.locator('.todo[data-id=i2]').boundingBox(), y = r.y + r.height / 2, go = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] }); await go('touchStart', 330); for (let k = 1; k <= 8; k++) await go('touchMove', 330 - k * far / 8); await go('touchEnd'); await p.waitForTimeout(100); };
  await sweep(60); assert.deepEqual(await ids(), all); assert.equal(await t.open(), false);
  await sweep(150); assert.ok(!(await ids()).includes('i2')); await undo(); assert.deepEqual(await ids(), all);
  // A repeat goes altogether, or just this once.
  await bin('rep'); assert.ok(!(await ids()).includes('rep')); await p.click('[data-a=justone]'); const rep = (await t.saved()).items.find(i => i.id === 'rep'); assert.ok(rep.repeat && rep.due > new Date(now).toLocaleDateString('sv')); await undo();
  await p.focus('#o-i3'); await p.keyboard.press('Delete'); assert.ok(!(await ids()).includes('i3')); await undo();
  await p.click('#select'); await p.click('#p-i0'); await p.click('#p-i3'); await p.keyboard.press('d'); assert.deepEqual(await ids(), all, 'other keys do nothing here');
  await t.back(); assert.deepEqual([await t.tab(), await p.locator('.pickbar').count()], ['todo', 0]);
  await p.click('#select'); await p.click('#pick-all'); await p.click('#pick-drop'); assert.deepEqual(await ids(), []); await undo(); assert.deepEqual(await ids(), all);
}));

test('a list opens whole, with sections that can be filled, folded, moved and undone', opts, () => app({ items: [...some(2), it('l', 'School', { state: 'note', list: 'do', secs: [{ id: 'a', text: 'History' }, { id: 'b', text: 'Biology' }] }), it('x', 'Essay', { state: 'inbox', parent: 'l', sec: 'a', desc: 'Two pages', steps: [{ text: 'Open it', done: false }] }), it('k', 'Gifts', { state: 'note', list: 'keep' }), it('g', 'Scarf', { state: 'note', kept: true, parent: 'k' })] }, async t => {
  const { p } = t, get = async id => (await t.saved()).items.find(i => i.id === id), text = () => p.innerText('#view');
  await t.to('todo'); assert.doesNotMatch(await text(), /Scarf/); await p.click('#as-lists'); await p.click('#l-l');
  assert.match(await text(), /History[\s\S]*Essay[\s\S]*Two pages[\s\S]*Open it[\s\S]*Biology/);
  await p.click('#ls-x-0'); assert.equal((await get('x')).steps[0].done, true);
  await p.fill('#la-b', 'Lab p1'); await p.press('#la-b', 'Enter'); await p.keyboard.type('Quiz'); await p.keyboard.press('Enter');
  assert.deepEqual((await t.saved()).items.filter(i => i.sec === 'b').map(i => [i.text, i.pri || 0, i.parent]), [['Lab', 1, 'l'], ['Quiz', 0, 'l']]);
  await p.click('#f-a'); await p.waitForTimeout(100); await t.again(); await t.to('todo'); await p.click('#as-lists'); await p.click('#l-l'); assert.equal(await p.locator('details[data-sec=a]').getAttribute('open'), null, 'still folded');
  await p.focus('#o-' + (await t.saved()).items.find(i => i.text === 'Lab').id); await p.keyboard.press('Alt+ArrowUp'); assert.equal((await t.saved()).items.find(i => i.text === 'Lab').sec, 'a');
  await p.click('#sm-b'); await p.fill('#sec-name', 'Science'); await p.click('#secform .main'); assert.match(await text(), /Science/);
  await p.click('#sec-new'); await p.fill('#sec-name', 'Later'); await p.press('#sec-name', 'Enter'); assert.equal((await get('l')).secs.length, 3);
  await p.click('#l-more'); await p.click('[data-a=listdrop]'); assert.equal(await get('x'), undefined); await p.click('#toast [data-a=undo]'); assert.ok(await get('x'));
  await p.click('#l-l'); await t.back(); assert.equal(await p.locator('#l-new').count(), 1); // Back goes to the names of the lists
  await p.click('#l-k'); await p.fill('#la-', 'Call Mom tmr'); await p.press('#la-', 'Enter'); const n = (await t.saved()).items.at(-1); assert.deepEqual([n.text, n.state, n.due || ''], ['Call Mom tmr', 'note', '']);
  await p.focus('#o-g'); await p.keyboard.press('d'); assert.equal((await get('g')).state, 'note', 'a note can’t be finished by a key');
  await t.to('home'); assert.doesNotMatch(await text(), /Scarf|Call Mom/);
}));

test('a Todoist file brings back what was checked off or deleted, in its sections', opts, () => app({ items: [] }, async t => {
  const { p } = t, H = 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\n', files = [{ name: 'School.csv', mimeType: 'text/csv', buffer: Buffer.from(H + 'section,Week 1,,,,,,,,\ntask,Essay,,4,1,,,,en,\ntask,Quiz,,4,1,,,,en,\nsection,Week 2,,,,,,,,\ntask,Lab,,4,1,,,,en,\n') }];
  const pick = async () => { await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'moving'; document.body.append(b); b.click(); b.remove(); }); await p.setInputFiles('#moving-files', files); await p.waitForSelector('#moving-go'); return p.innerText('#moving-go'); };
  const see = () => p.evaluate(() => { const s = JSON.parse(localStorage['just-this']), l = Lists.all(s).lists[0]; return l ? Lists.one(s, l.id).secs.slice(1).map(x => x.items.map(n => n.item.text).join()) : []; });
  assert.equal(await pick(), 'Add 3'); await p.click('#moving-go'); assert.deepEqual(await see(), ['Essay,Quiz', 'Lab']);
  await p.click('.lrow'); for (let k = 0; k < 3; k++) { await p.locator('.todo .tick').first().click(); await p.waitForTimeout(350); }
  assert.deepEqual(await see(), ['', '']); await t.again();
  assert.equal(await pick(), 'Bring back 3'); await p.click('#moving-go'); assert.deepEqual(await see(), ['Essay,Quiz', 'Lab']);
  await p.click('#toast [data-a=undo]'); assert.deepEqual(await see(), ['', '']);
  assert.equal(await pick(), 'Bring back 3'); await p.click('#moving-go');
  // All checked off, and one new in the file: they still come back by themselves.
  await p.click('.lrow'); for (let k = 0; k < 3; k++) { await p.locator('.todo .tick').first().click(); await p.waitForTimeout(350); } await t.again();
  const first = files[0].buffer; files[0].buffer = Buffer.concat([first, Buffer.from('task,Reading,,4,1,,,,en,\n')]);
  assert.equal(await pick(), 'Add 4'); await p.click('#moving-go'); assert.deepEqual(await see(), ['Essay,Quiz', 'Lab,Reading']); await p.click('#toast [data-a=undo]');
  files[0].buffer = first; assert.equal(await pick(), 'Bring back 3'); await p.click('#moving-go');
  // One checked off and one deleted.
  await p.click('.lrow'); await p.locator('.todo .tick').first().click(); await p.waitForTimeout(350); await p.locator('.todo .bin').first().evaluate(b => b.click()); await t.again();
  assert.deepEqual(await see(), ['', 'Lab']); assert.equal(await pick(), 'Add 2'); await p.click('#moving-go'); assert.deepEqual(await see(), ['Essay,Quiz', 'Lab']);
}));

test('in a list with sections, a phone shows the whole date', opts, () => app({ items: [it('l', 'School', { state: 'note', list: 'do', secs: [{ id: 'm', text: 'Math' }] }), it('e', 'Essay', { state: 'later', parent: 'l', sec: 'm', pri: 2, est: 90, due: new Date(now + 9 * 864e5).toLocaleDateString('sv') })] }, async t => {
  const { p } = t; await t.to('todo'); await p.getByRole('button', { name: 'Lists', exact: true }).click(); await p.click('.lrow');
  const small = p.locator('.lsec .item small').first(); await small.waitFor();
  assert.ok(await small.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'none of it is cut off');
}));

test('Upcoming has the days side by side: add to one, move between them, and go to another week', opts, () => {
  const on = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
  return app({ items: [it('l', 'Inbox', { state: 'note', list: 'do', secs: [{ id: 'ev', text: 'Events' }] }), it('a', 'Essay', { state: 'later', due: on(2), parent: 'l', sec: 'ev' }), it('u', 'https://example.com/a?b=1.', { state: 'later', due: on(1) }), it('r', 'Cello', { state: 'later', due: on(1), repeat: { n: 1, unit: 'week', days: [] } }), it('k', 'Scarf', { state: 'note', kept: true, parent: 'l', due: on(1) })] }, async t => {
    const { p } = t, day = n => p.locator('.bday').nth(n), get = async id => (await t.saved()).items.find(i => i.id === id);
    await t.to('todo'); await p.click('#as-soon');
    assert.match(await day(0).innerText(), /^Today/); assert.match(await day(2).innerText(), /Essay\s+Inbox \/ Events/); assert.match(await day(8).innerText(), /Cello/); assert.equal(await day(8).locator('.tick').count(), 0); assert.doesNotMatch(await p.innerText('#found'), /Scarf/);
    await day(3).locator('.badd').click(); await p.keyboard.type('Pack'); await p.keyboard.press('Enter'); await p.keyboard.type('Sweep'); await p.keyboard.press('Enter');
    assert.deepEqual((await t.saved()).items.slice(-2).map(i => [i.text, i.due]), [['Pack', on(3)], ['Sweep', on(3)]]);
    await p.setViewportSize({ width: 1280, height: 800 }); await p.evaluate(() => { document.getElementById('found').scrollLeft = 0; scrollTo(0, 0); }); await p.waitForTimeout(200); // the page is drawn again for its new size
    const a = await p.locator('.todo[data-id=a]').boundingBox(), b = await day(1).boundingBox();
    await p.mouse.move(a.x + 100, a.y + 15); await p.mouse.down(); await p.mouse.move(a.x + 80, a.y + 25, { steps: 3 }); await p.mouse.move(b.x + 100, b.y + 150, { steps: 5 }); await p.mouse.up();
    assert.equal((await get('a')).due, on(1)); await p.click('#toast [data-a=undo]'); assert.equal((await get('a')).due, on(2));
    await p.focus('#o-r'); await p.keyboard.press('Alt+ArrowRight'); const r = await get('r'); assert.deepEqual([r.due, r.base, !!r.repeat], [on(2), on(1), true]);
    await p.context().route('https://example.com/**', r => r.fulfill({ contentType: 'text/html', body: 'hello' })); const [far] = await Promise.all([p.context().waitForEvent('page'), p.click('#o-u .url')]); await far.waitForLoadState(); assert.deepEqual([far.url(), await t.open()], ['https://example.com/a?b=1', false]); await far.close();
    await p.click('#b-next'); assert.equal(await day(0).getAttribute('data-group'), on(7)); await p.click('#b-today'); assert.equal(await day(0).getAttribute('data-group'), on(0));
    await p.click('#as-today'); await p.fill('#new', 'Call Sam'); await p.keyboard.press('Enter'); assert.equal((await t.saved()).items.at(-1).due, on(0)); assert.match(await p.innerText('.todo .d-now'), /^Today/);
  });
});

test('a phone shows a bin on every to-do, that deletes it with one press', opts, () => app({ items: some(3) }, async t => {
  const touch = await t.p.context().newCDPSession(t.p); await touch.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }] });
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true }); await touch.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await t.p.reload(); await t.ready(); await t.to('todo');
  assert.ok(await t.p.evaluate(() => matchMedia('(hover:none)').matches), 'this is a phone');
  for (const k of ['soon', 'today']) { await t.p.click(`#as-${k}`); const bin = t.p.locator('.todo .bin').first(); assert.ok(await bin.isVisible(), k); assert.equal(await bin.evaluate(e => getComputedStyle(e).opacity), '1', k); }
  const n = (await t.saved()).items.length; await t.p.locator('.todo .bin').first().click(); await t.p.waitForTimeout(400); assert.equal((await t.saved()).items.length, n - 1);
  await t.p.click('#toast [data-a=undo]'); assert.equal((await t.saved()).items.length, n);
}));

test('days go by time, then by what matters, and an order made by hand stays until it’s sorted again', opts, () => {
  const on = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); }, x = (id, set) => it(id, id.toUpperCase(), { state: 'later', due: on(1), parent: 'l', ...set });
  return app({ items: [it('l', 'School', { state: 'note', list: 'do' }), x('a'), x('b', { pri: 1 }), x('c', { at: '15:00' }), x('d', { due: '' }), it('e', 'E', { state: 'later', due: on(0) }), it('f', 'F', { state: 'later', due: on(0), at: '23:59' }), it('g', 'G', { state: 'later', due: on(0), pri: 1 })] }, async t => {
    const { p } = t, ids = sel => p.locator(`${sel} .todo[data-id]`).evaluateAll(e => e.map(x => x.dataset.id).join('')), day = `.bday[data-group="${on(1)}"]`;
    assert.match(await p.innerText('.upnext h2'), /^G$/); // the next thing is what matters most
    await p.setViewportSize({ width: 1280, height: 900 }); await t.to('todo'); assert.equal(await ids('#found'), 'fge');
    await p.click('#as-soon'); assert.equal(await ids(day), 'cba'); assert.equal(await p.locator('#bydate').count(), 0);
    await p.focus('#o-a'); await p.keyboard.press('Alt+ArrowUp'); assert.equal(await ids(day), 'cab'); await t.again(); await t.to('todo'); await p.click('#as-soon'); assert.equal(await ids(day), 'cab');
    const a = await p.locator('.todo[data-id=b]').boundingBox(), c = await p.locator('.todo[data-id=c]').boundingBox();
    await p.mouse.move(a.x + 150, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 150, a.y + 5, { steps: 3 }); await p.mouse.move(c.x + 150, c.y + 3, { steps: 5 }); await p.mouse.up(); assert.equal(await ids(day), 'bca');
    await p.click('#bydate'); assert.equal(await ids(day), 'cba'); await p.click('#toast [data-a=undo]'); assert.equal(await ids(day), 'bca');
    await p.click('#as-lists'); await p.click('#l-l'); assert.equal(await ids('#found'), 'cbad'); await p.focus('#o-d'); await p.keyboard.press('Alt+ArrowUp'); assert.equal(await ids('#found'), 'cbda');
    await p.click('#l-more'); await p.click('#listform [data-a=bydate]'); assert.equal(await ids('#found'), 'cbad'); await p.click('#l-more'); assert.equal(await p.locator('[data-a=bydate]').count(), 0);
  });
});

test('Empty your head offers to split one long run, and shows it before adding', opts, () => app({ items: some(1) }, async t => {
  const { p } = t; await t.to('todo'); await p.click('#head-open'); await p.fill('#head', 'call mom, dad and grandma'); assert.equal(await p.isVisible('#head-split'), false);
  await p.fill('#head', 'math hw and call mom oh and i need to email mr lee tmr'); assert.equal(await p.innerText('#head-split'), 'Split into 3 lines');
  await p.click('#head-split'); assert.equal(await p.inputValue('#head'), 'math hw\ncall mom\nemail mr lee tmr'); assert.equal(await p.isVisible('#head-split'), false);
  await p.keyboard.press('Control+z'); assert.match(await p.inputValue('#head'), /^math hw and call/); await p.click('#head-split');
  await p.screenshot({ path: process.env.SHOT || '/dev/null', type: 'png' }).catch(() => {});
  const n = (await t.saved()).items.length; await p.click('#headform .main'); const now = (await t.saved()).items; assert.equal(now.length, n + 3); assert.ok(now.at(-1).due);
}));

test('pressing a topic on a map shows Delete straight away, and Undo brings it back', opts, () => app({ items: [idea('b', 'Bio', { hub: true }), idea('p', 'Plants', { parent: 'b' })] }, async t => {
  const { p } = t; await openMap(t, 'Bio'); await p.click('#map-n-p'); await press(p, 'Delete'); await p.waitForTimeout(400); assert.ok(!(await t.saved()).items.some(i => i.id === 'p'));
  await p.click('#toast [data-a=undo]'); assert.ok((await t.saved()).items.some(i => i.id === 'p'));
}));

test('a short message and its Undo share one line on the smallest phone', opts, () => app({ items: some(2) }, async t => {
  const { p } = t; await p.setViewportSize({ width: 320, height: 568 }); await t.to('todo'); await p.locator('.todo .bin').first().evaluate(b => b.click()); await p.waitForSelector('#toast button');
  const b = await p.locator('#toast').boundingBox(); assert.ok(b.height < 60, `${b.height} tall`); assert.ok(b.x >= 0 && b.x + b.width <= 320);
}));

test('a button that is still fading can be pressed, and one that has gone only comes back', opts, () => app({ items: some(1), still: false }, async t => {
  const { p } = t; await p.emulateMedia({ reducedMotion: 'no-preference' }); await t.again(); await t.to('timer'); await p.click('#fresh .main');
  const going = async () => (await t.saved()).focus.since !== null, at = await p.locator('main button:text-is("Pause")').boundingBox(), press = () => p.mouse.down().then(() => p.mouse.up()).then(() => p.waitForTimeout(300)), fade = () => p.evaluate(() => document.body.setAttribute('data-quiet', ''));
  await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await fade(); await p.waitForTimeout(1700); await press(); assert.ok(await going(), 'it had gone, so it only came back');
  await p.waitForTimeout(400); await fade(); await p.waitForTimeout(150); await press(); assert.ok(!await going(), 'it could still be seen, so it paused');
}));

test('when time’s up on something with steps, it can be finished there and then', opts, () => app({ items: [it('a', 'Essay', { steps: [{ text: 'One', done: false }, { text: 'Two', done: false }] })], focus: { id: 'a', total: 6e4, used: 0, since: now - 12e4 } }, async t => {
  const { p } = t; await t.to('timer'); assert.match(await p.innerText('#view'), /Time’s up/);
  await p.locator('main button:text-is("Finish")').click(); await p.waitForTimeout(500); assert.equal((await t.saved()).items.find(i => i.id === 'a').state, 'done');
}));

test('the browser is asked once to keep what’s saved, and only when there’s something to keep', opts, () => app({}, async t => {
  const { p } = t; await p.evaluate(() => { window.asks = 0; navigator.storage.persist = async () => { window.asks++; return true; }; });
  await t.to('todo'); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => window.asks), 0);
  for (const x of ['gym', 'read']) { await p.locator('main input:visible').first().fill(x); await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
  assert.equal((await t.saved()).items.length, 2); assert.equal(await p.evaluate(() => window.asks), 1);
}));

test('a routine with no steps says what’s missing', opts, () => app({ items: [it('a', 'Essay')] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('#r-open'); await p.click('button:text-is("Make my own")'); await p.fill('#r-name', 'After school'); await p.click('#r-form .line');
  assert.match(await p.innerText('#r-how'), /at least one step/); await p.fill('#r-steps', '10 min shower'); await p.click('#r-form .line'); assert.deepEqual((await t.saved()).routines[0].steps, [{ text: 'Shower', mins: 10 }]);
}));

test('on a phone held sideways, the first to-do and Start are in sight, and the tabs keep apart', opts, () => app({ items: [it('a', 'Essay'), it('b', 'Laundry')] }, async t => {
  const { p } = t, foot = l => l.evaluate(e => e.getBoundingClientRect().bottom), bar = () => p.evaluate(() => { const n = document.querySelector('nav').getBoundingClientRect(); return n.top > 100 ? n.top : innerHeight; });
  for (const width of [667, 740, 844]) {
    await p.setViewportSize({ width, height: 375 }); await t.to('home'); await p.waitForTimeout(200); assert.ok(await foot(p.locator('.hero .main').first()) <= await bar(), `Start at ${width}`);
    await t.to('todo'); await p.waitForTimeout(200); assert.ok(await foot(p.locator('.todo').first()) <= await bar() + 8, `a to-do at ${width}`);
    const gaps = await p.evaluate(() => { const r = [...document.querySelectorAll('nav [data-to]')].map(e => { const q = document.createRange(); q.selectNodeContents(e); return [...q.getClientRects()].filter(x => x.width > 1); }); return r.slice(1).map((x, k) => Math.min(...x.map(z => z.left)) - Math.max(...r[k].map(z => z.right))); });
    assert.ok(Math.min(...gaps) >= 8, `tabs at ${width}: ${gaps}`);
  }
}));

test('an opened group shows when each thing is due, and an opened day how long it took', opts, () => { const d = k => new Date(now + k * 864e5).toLocaleDateString('sv'), did = (id, k, ms) => it(id, 'Did ' + id, { state: 'done', doneAt: now - k * 864e5, spent: ms }); return app({ items: [it('a', 'Essay', { state: 'later', due: d(1), at: '15:00', pri: 1 }), it('b', 'Rent', { state: 'later', due: d(-20) }), ...['p', 'q', 'r', 's', 't', 'u'].map((x, k) => did(x, k % 3, 0)), did('v', 1, 14 * 6e4)] }, async t => {
  const { p } = t, open = () => p.evaluate(() => document.querySelectorAll('main details').forEach(d => d.open = true)), line = x => p.locator('main li', { hasText: x }).locator('small').first();
  await t.to('todo'); await open(); assert.ok(await line('Rent').isVisible()); await p.click('main button:text-is("Lists")'); await p.click('main button:text-is("Everything")'); await open();
  assert.match(await line('Essay').innerText(), /3:00.*High priority/); assert.ok(await line('Essay').evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'cut off');
  await t.to('done'); await open(); assert.ok(await line('Did v').isVisible()); assert.match(await line('Did v').innerText(), /14 min/);
}); });

test('Find forgives a typo, and knows list names and sticky notes', opts, () => app({ items: [it('L', 'School', { state: 'note', list: 'do', secs: [{ id: 'm', text: 'Math unit' }] }), it('w', 'Worksheet', { state: 'later', parent: 'L', sec: 'm' }), it('e', 'Essay')], pages: [{ id: 'p', kind: 'page', text: 'Trip', a: 'sunscreen', made: 1, touched: 1 }], stickies: [{ id: 'st', text: 'locker 42-17', tab: 'home' }] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('main button:text-is("Lists")'); await p.click('main button:text-is("Everything")'); await p.keyboard.press('f');
  const look = async q => { await p.fill('#find', q); await p.waitForTimeout(250); return p.innerText('#found'); };
  assert.match(await look('school'), /Worksheet/); assert.match(await look('math unit'), /Worksheet/); assert.match(await look('locker'), /42-17/);
  assert.match(await look('essya'), /Nothing for “essya”\. Showing “essay”\.[^]*Essay/); assert.match(await look('sunscren'), /Trip/); assert.match(await look('loker'), /42-17/);
  assert.equal((await look('zzz')).trim(), 'Nothing found.'); assert.doesNotMatch(await look('essay'), /Showing/);
  await look('locker'); await p.click('#found .sticky'); assert.equal(await p.inputValue('#sticky-text'), 'locker 42-17');
}));

test('turning notifications on sets the reminders of to-dos that already have a time', opts, () => { const d = k => new Date(now + k * 864e5).toLocaleDateString('sv'), timed = (id, o) => it(id, 'To-do ' + id, { state: 'later', at: '15:00', due: d(2), ...o }); return app({ items: [timed('a'), timed('b', { at: '16:00', repeat: { n: 1, unit: 'day', days: [], on: 0 } }), timed('past', { due: d(-3) }), timed('done', { state: 'done', doneAt: now }), it('none', 'No time')] }, async t => {
  const { p } = t; await p.evaluate(() => { let on = false; window.booked = []; Object.assign(Remind, { isOn: () => on, enable: async () => { on = true; }, sync: async jobs => { window.booked = jobs.map(j => j.key); } }); });
  await p.click('header button:text-is("Settings")'); await p.click('[data-a=notify]'); await p.click('[data-a=noticeson]'); await p.waitForTimeout(900);
  assert.match(await p.innerText('#said'), /The 2 to-dos with a time will remind you/); const s = await t.saved(), of = id => s.items.find(i => i.id === id).remind || 0;
  assert.equal(of('a'), new Date(d(2) + 'T15:00').getTime()); assert.ok(of('b')); for (const id of ['past', 'done', 'none']) assert.equal(of(id), 0, id);
  const keys = await p.evaluate(() => window.booked); assert.ok(keys.includes('i-a') && keys.includes('i-b'), String(keys));
}); });

test('steps are seen whole: long ones wrap, all of them fit, and Enter saves a change', opts, () => app({ items: [it('a', 'Essay', { steps: ['Open a blank page and write the title of it', 'Read the question', 'List points', 'Write it', 'Read it', 'Hand it in'].map(text => ({ text, done: false })) })] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('main .todo .item'); await p.click('dialog [data-a=split]'); await p.waitForTimeout(300);
  const box = () => p.evaluate(() => { const l = document.querySelector('.steps'), c = l.getBoundingClientRect(); return { all: l.scrollHeight <= l.clientHeight + 1, cut: [...l.querySelectorAll('textarea')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).length, ticks: [...l.querySelectorAll('.tick')].every(e => e.getBoundingClientRect().left >= c.left), high: l.querySelector('textarea').clientHeight }; });
  const b = await box(); assert.ok(b.all && !b.cut && b.high > 60, JSON.stringify(b));
  const one = p.locator('.steps textarea').nth(1); await one.click(); await p.keyboard.press('End'); await p.keyboard.type(' twice'); await p.keyboard.press('Enter'); assert.equal((await t.saved()).items[0].steps[1].text, 'Read the question twice');
}));

test('lists: a new section name survives moving it, and something sent to another list says so', opts, () => app({ items: [it('l', 'Apartment', { state: 'note', list: 'do', secs: [{ id: 'k', text: 'Kitchen' }, { id: 'b', text: 'Bedroom' }] }), it('w', 'Windows', { parent: 'l' }), it('o', 'Shopping', { state: 'note', list: 'do' })] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('#as-lists'); await p.click('#l-l');
  const add = async text => { await p.fill('.ladd[data-sec=""] input', text); await p.keyboard.press('Enter'); await p.waitForTimeout(150); };
  await add('Buy lamp #shopping'); assert.match(await p.innerText('#toast'), /Added to Shopping/); assert.equal((await t.saved()).items.find(i => i.text === 'Buy lamp').parent, 'o');
  await add('Sweep'); assert.doesNotMatch(await p.innerText('#toast'), /Added to/);
  await p.click('#sm-b'); await p.fill('#sec-name', 'Big bedroom'); await p.click('[data-a=secmove][data-k="-1"]'); assert.equal(await p.inputValue('#sec-name'), 'Big bedroom'); await p.click('#secform .main');
  assert.deepEqual((await t.saved()).items.find(i => i.id === 'l').secs.map(x => x.text), ['Big bedroom', 'Kitchen']);
}));

test('typing a topic on a phone’s map doesn’t push the others off the side', opts, () => app({ items: [idea('b', 'Biology', { hub: true }), idea('c', 'Cells', { parent: 'b' }), idea('p', 'Plants and photosynthesis', { parent: 'b' }), idea('e', 'Exam', { parent: 'b' })] }, async t => {
  const { p } = t; await p.setViewportSize({ width: 390, height: 844 }); await openMap(t, 'Biology'); await p.click('main button:text-is("New topic")'); await p.waitForTimeout(300);
  const off = await p.evaluate(() => [...document.querySelectorAll('.map-node'), document.getElementById('map-type')].filter(e => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth; }).map(e => e.textContent || 'the box'));
  assert.deepEqual(off, []);
}));

test('the day a repeat ends can be picked, changed and cleared', opts, () => { const d = k => new Date(now + k * 864e5).toLocaleDateString('sv'); return app({ items: [it('a', 'Lab', { state: 'later', due: d(1), repeat: { n: 1, unit: 'week', days: [], on: 0 } }), it('b', 'Essay')] }, async t => {
  const { p } = t, end = async () => (await t.saved()).items.find(i => i.id === 'a').repeat.end, set = v => p.locator('#e-end').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await t.to('todo'); await p.click('#as-soon'); await p.locator('main .item', { hasText: 'Lab' }).first().click(); await p.evaluate(() => document.querySelectorAll('dialog details').forEach(x => x.open = true));
  await set(d(3)); assert.match(await p.innerText('#e-no-end'), /or later/); assert.equal(await end(), undefined);
  await set(d(30)); assert.equal(await end(), d(30)); assert.match(await p.locator('select[data-p=repeat]').evaluate(e => e.selectedOptions[0].text), / until /); assert.ok(!await p.isVisible('#e-no-end'));
  await set(''); assert.equal(await end(), undefined); assert.ok(await p.isVisible('#e-no-end'));
  await p.selectOption('select[data-p=repeat]', ''); assert.equal(await p.locator('#e-end').count(), 0);
}); });

test('Escape leaves the add box, keeping what’s typed, and then the keys work', opts, () => app({ items: [it('a', 'Essay')] }, async t => {
  const { p } = t; await p.click('#new'); await p.keyboard.type('half a tho'); await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.id), ''); assert.equal(await p.inputValue('#new'), 'half a tho');
  await p.keyboard.press('2'); await p.waitForTimeout(200); assert.match(await p.innerText('#view h1'), /To do/); assert.equal(await p.inputValue('#new'), 'half a tho');
  await p.keyboard.press('f'); await p.keyboard.type('ess'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press('Shift+?'); await p.waitForTimeout(200); assert.match(await p.innerText('dialog h1'), /Keyboard/);
}));

test('after emptying your head, what was added is in sight', opts, () => app({ items: [it('a', 'Old one')] }, async t => {
  const { p } = t, pour = async x => { await p.click('#head-open'); await p.fill('#head', x); await p.click('dialog .main'); await p.waitForTimeout(250); };
  await t.to('todo'); await pour('call mom tomorrow\nmath hw fri\nbuy milk');
  for (const x of ['call mom', 'math hw', 'buy milk']) assert.ok(await p.locator('main .todo', { hasText: x }).first().isVisible(), x);
  await p.click('#as-today'); await pour('laundry today\ndishes today'); assert.equal(await p.getAttribute('#as-today', 'aria-current') ?? await p.getAttribute('#as-today', 'aria-pressed') ?? await p.getAttribute('#as-today', 'aria-selected'), 'true', 'all for today, so it stays');
  assert.ok(await p.locator('main .todo', { hasText: 'dishes' }).first().isVisible());
}));

test('a pasted list is one to-do for each line, in every box, just as if it was typed there', opts, () => app({ items: [it('l', 'Groceries', { state: 'note', list: 'do' }), it('x', 'Bread', { parent: 'l' })] }, async t => {
  const { p } = t, paste = (sel, text) => p.locator(sel).first().evaluate((e, text) => { e.focus(); const d = new DataTransfer(); d.setData('text', text); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
  const of = async x => { await p.waitForTimeout(300); return (await t.saved()).items.find(i => i.text === x); }, day = new Date(now).toLocaleDateString('sv');
  await t.to('todo'); await p.click('#new'); await p.keyboard.type('zero '); await paste('#new', 'one\r\n- two\n\nthree');
  for (const x of ['zero one', 'two', 'three']) { assert.equal((await of(x))?.due, day, x); assert.ok(await p.locator('main .todo', { hasText: x }).first().isVisible()); }
  await p.click('#as-lists'); await p.locator('main button', { hasText: 'Groceries' }).first().click(); await paste('.ladd input', 'eggs\nmilk'); assert.equal((await of('eggs')).parent, 'l'); assert.equal((await of('milk')).parent, 'l');
  await t.to('todo'); await p.click('#as-soon'); await p.locator('[data-a=dayadd]').nth(1).click(); await paste('.ladd input', 'call sam\ncall jo'); assert.equal((await of('call jo')).due, new Date(now + 864e5).toLocaleDateString('sv')); assert.ok(await of('call sam'));
}));

test('Undo is still there after going to another page', opts, () => app({ items: [it('a', 'Essay', { state: 'today' }), it('b', 'Quiz', { state: 'today' })] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('#b-a'); await t.to('home'); await t.to('notes'); assert.ok(!(await t.saved()).items.some(i => i.id === 'a'));
  await p.locator('[data-a=undo]').click(); assert.ok((await t.saved()).items.some(i => i.id === 'a')); assert.equal(await p.getAttribute('nav [data-to=notes]', 'aria-current'), 'page');
}));

test('Undo keeps what’s been typed since', opts, () => app({ items: [it('a', 'Essay', { state: 'today' }), it('b', 'Quiz', { state: 'today' })] }, async t => {
  const { p } = t; await t.to('todo'); await p.click('#b-a'); await t.to('home'); await p.click('#new'); await p.keyboard.type('buy milk to');
  await p.locator('[data-a=undo]').click(); assert.ok((await t.saved()).items.some(i => i.id === 'a')); assert.equal(await p.inputValue('#new'), 'buy milk to');
  await p.fill('#new', ''); await p.click('#new'); await p.keyboard.type('read'); await p.keyboard.press('Enter'); await p.locator('[data-a=undo]').click(); assert.ok(!(await t.saved()).items.some(i => i.text === 'read'));
  // a sticky note, and a timer's own page, after a delete
  await p.click('#b-b'); await t.to('notes'); await p.getByRole('button', { name: 'New note' }).first().click(); await p.keyboard.type('Physics'); await p.waitForTimeout(900);
  if (await p.locator('[data-a=undo]').count()) await p.locator('[data-a=undo]').click(); await p.waitForTimeout(900);
  assert.match(JSON.stringify((await t.saved())), /Physics/);
}));

test('Pick for me always answers, even with nothing else to pick', opts, () => { const d = k => new Date(now + k * 864e5).toLocaleDateString('sv'); return app({ items: [it('a', 'Quiz', { due: d(0), state: 'today' }), it('b', 'Gym', { state: 'later', due: d(6), repeat: { n: 1, unit: 'week', days: [], on: 0 } })] }, async t => {
  const { p } = t; await t.to('timer'); await p.click('#doing'); await p.locator('[data-a=pick]').click(); await p.waitForTimeout(300); assert.ok(!await p.locator('dialog[open]').count()); assert.match(await p.innerText('#view'), /Quiz/);
  await p.locator('#view .main', { hasText: 'Start' }).first().click(); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'pick'; b.id = 'tryit'; document.querySelector('#view').append(b); b.click(); }); await p.waitForTimeout(300); assert.match(await p.innerText('body'), /Nothing else for now/);
}); });

test('on a small phone, Today, Upcoming and Lists stay on one line, whatever else is there', opts, () => app({ items: ['a', 'b', 'c', 'd'].map(k => it(k, `To-do ${k}`, { due: new Date(now).toLocaleDateString('sv') })) }, async t => {
  const { p } = t; await p.setViewportSize({ width: 360, height: 740 });
  const flat = async () => assert.equal(new Set(await p.evaluate(() => ['as-today', 'as-soon', 'as-lists'].map(id => Math.round(document.getElementById(id).getBoundingClientRect().top)))).size, 1);
  await t.to('todo'); await flat(); await p.click('[data-a=planday]'); await p.locator('dialog .main').click(); await t.to('todo'); await flat(); assert.equal(await p.locator('#bydate').count(), 0, 'a plan has its own order');
  await p.click('#as-soon'); await flat(); assert.equal(await p.locator('#bydate').count(), 0);
}));

test('a very long to-do doesn’t take over Home', opts, () => app({ items: [it('a', 'Email the financial aid office about the scholarship form and ask whether the deadline moved because of the holiday break, then tell mom what they said'), it('b', 'Quiz')] }, async t => {
  const { p } = t; await p.setViewportSize({ width: 360, height: 740 });
  const at = await p.locator('.upnext h2').boundingBox(), tick = await p.locator('.named .tick').boundingBox(); assert.ok(at.height < 110, at.height); assert.ok(Math.abs(tick.y + tick.height / 2 - (at.y + 14)) < 8, 'the tick is beside its first line');
  assert.ok(await p.locator('#new').evaluate(e => e.getBoundingClientRect().bottom < innerHeight - 60)); await p.click('.upnext h2 button'); assert.match(await p.inputValue('#e-text'), /what they said$/);
}));

test('a note or a map can be deleted from the list of them, and put back', opts, () => app({ items: [it('m', 'School', { state: 'note', hub: true }), it('c', 'chem', { state: 'note', parent: 'm' })], pages: [{ id: 'p1', kind: 'page', text: 'Biology', a: 'plants', made: now, touched: now }] }, async t => {
  const { p } = t; await t.to('notes'); const names = async () => (await p.locator('.n-open b').allTextContents()).sort(), had = await names(); assert.equal(had.length, 2);
  await p.locator('.n-card', { hasText: 'Biology' }).hover(); await p.click('.n-card .bin[aria-label="Delete: Biology"]'); assert.deepEqual(await names(), ['School']); await p.click('[data-a=undo]'); assert.deepEqual(await names(), had);
  await p.locator('.n-card', { hasText: 'School' }).hover(); await p.click('.n-card .bin[aria-label="Delete: School"]'); assert.deepEqual(await names(), ['Biology']); await p.click('[data-a=undo]'); assert.deepEqual(await names(), had);
}));

test('a long step in a routine can be read to the end', opts, () => app({ items: [] }, async t => {
  const { p } = t; await p.setViewportSize({ width: 360, height: 740 }); await t.to('todo'); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'routines'; document.querySelector('#view').append(b); b.click(); });
  await p.locator('dialog button', { hasText: 'Morning' }).first().click(); await p.fill('dialog textarea', 'Drink a whole glass of water before you look at your phone, even if you want to check it'); await p.locator('dialog .main').first().click();
  const h = p.locator('.run h1'); assert.match(await h.innerText(), /check it$/); assert.ok(await h.evaluate(e => e.scrollHeight <= e.clientHeight + 2), 'nothing is cut off');
}));

test('what’s tapped doesn’t flash bright blue', opts, () => app({ items: [it('a', 'Essay')] }, async t => {
  const c = await t.p.evaluate(() => getComputedStyle(document.querySelector('nav button')).webkitTapHighlightColor); assert.match(c, /0\.09\)|\/ 0\.09/, c);
}));

test('the menu can repeat something on its weekday of the month, or the last day', opts, () => app({ items: [it('a', 'Club', { due: '2027-01-04', state: 'later' }), it('b', 'Rent', { due: '2027-02-28', state: 'later' }), it('c', 'Bins', { due: '2027-01-31', state: 'later' })] }, async t => {
  const { p } = t; const edit = async id => { await p.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'edit'; b.dataset.id = id; document.querySelector('#view').append(b); b.click(); }, id); return p.locator('#e-repeat'); };
  const saved = id => p.evaluate(id => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /"items"/.test(localStorage[k])))).items.find(i => i.id === id), id);
  let m = await edit('a'); await m.selectOption({ label: 'First Monday of every month' }); let i = await saved('a'); assert.deepEqual([i.due, i.repeat.which, i.repeat.days], ['2027-01-04', 1, [1]]); assert.equal(await m.locator('option:checked').innerText(), 'First Monday of every month'); await p.keyboard.press('Escape');
  m = await edit('b'); assert.equal(await m.locator('option', { hasText: 'Last Sunday of every month' }).count(), 1); await m.selectOption({ label: 'Last day of every month' }); i = await saved('b'); assert.deepEqual([i.due, i.repeat.on], ['2027-02-28', 31]); assert.equal(await m.locator('option:checked').innerText(), 'Last day of every month'); await p.keyboard.press('Escape');
  m = await edit('c'); assert.equal(await m.locator('option', { hasText: 'Last day of every month' }).count(), 1); await m.selectOption({ label: 'Last day of every month' }); assert.equal(await m.locator('option:checked').innerText(), 'Last day of every month');
}));

test('on a small phone held sideways, the tabs stay in sight', opts, () => app({ items: Array.from({ length: 14 }, (_, k) => it('a' + k, 'Thing ' + k)) }, async t => {
  const { p } = t;
  for (const [width, height] of [[667, 331], [740, 340], [740, 400]]) {
    await p.setViewportSize({ width, height });
    for (const to of ['home', 'todo', 'timer', 'notes', 'done']) {
      await t.to(to); await p.evaluate(() => scrollTo(0, 0));
      const out = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), all = [...document.querySelectorAll('header .logo, nav button, .acts button')].filter(e => e.checkVisibility()).map(r).sort((a, b) => a.left - b.left); return { low: all.some(b => b.bottom > innerHeight || b.top < 0), over: all.some((b, k) => k && b.left < all[k - 1].right - 1), n: all.length }; });
      assert.ok(!out.low && !out.over && out.n >= 7, `${to} at ${width}x${height}: ${JSON.stringify(out)}`);
    }
  }
}));

test('Undo, taken along to the timer, covers nothing you can press', opts, () => app({ items: [it('a', 'Essay'), it('b', 'Quiz'), it('c', 'Finish the long history essay about the causes of the war')] }, async t => {
  const { p } = t;
  for (const [width, height] of [[360, 664], [360, 740], [390, 844]]) {
    await p.setViewportSize({ width, height }); await t.to('todo'); await p.locator('.todo .bin').first().click(); await t.to('timer'); await p.waitForTimeout(200);
    const hit = await p.evaluate(() => { const b = document.querySelector('#toast').getBoundingClientRect(); return [b.height > 20, ...[...document.querySelectorAll('header button, nav button, #view button, #view input, #view select')].filter(e => e.checkVisibility()).filter(e => { const r = e.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map(e => e.innerText || e.id)]; });
    assert.deepEqual(hit, [true], `${width}x${height}`); await p.click('[data-a=undo]');
  }
}));

test('Today, Upcoming and Lists stay on one line, with large text too', opts, () => app({ items: [it('a', 'Essay'), it('b', 'Quiz')] }, async t => {
  const { p } = t;
  for (const [width, size] of [[320, ''], [360, ''], [360, '120%'], [390, '150%'], [740, '']]) {
    await p.setViewportSize({ width, height: 740 }); await p.evaluate(z => { document.documentElement.style.fontSize = z; }, size); await t.to('todo');
    const o = await p.evaluate(() => { const bs = ['Today', 'Upcoming', 'Lists'].map(n => [...document.querySelectorAll('.ltabs button')].find(b => b.innerText.trim() === n).getBoundingClientRect()); return { rows: new Set(bs.map(b => Math.round(b.top))).size, over: document.documentElement.scrollWidth > innerWidth }; });
    assert.deepEqual(o, { rows: 1, over: false }, `${width} ${size}`);
  }
}));

test('typing on a map adds to the map, not to the to-do list', opts, () => app({ items: [it('m', 'School', { state: 'note', hub: true }), it('c', 'cells', { state: 'note', parent: 'm' })] }, async t => {
  const { p } = t; const kids = () => p.evaluate(() => { const all = JSON.parse(localStorage['just-this']).items, name = id => all.find(i => i.id === id)?.text || ''; return all.map(i => `${i.text}<${name(i.parent)}:${i.state}`).sort(); });
  await t.to('notes'); await p.click('.n-open:has-text("School")'); await p.locator('.map-node', { hasText: 'cells' }).focus();
  await p.keyboard.type('mitochondria and so on'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  assert.deepEqual(await kids(), ['School<:note', 'cells<School:note', 'mitochondria and so on<cells:note']); assert.equal(await p.locator('dialog[open]').count(), 0);
  await p.locator('.map-node.hub, .map-node', { hasText: 'School' }).first().focus(); await p.keyboard.type('new one'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.waitForTimeout(600); assert.ok((await kids()).some(k => /^new one<(School)?:note$/.test(k)), String(await kids()));
}));

test('a sticky note has its own bin, on a laptop and on a phone', opts, () => app({ items: some(2), stickies: [{ id: 's1', text: 'Locker 12', tab: 'home', c: 0, x: 100, y: 200 }, { id: 's2', text: 'Bring "pens"', tab: 'home', c: 1 }] }, async t => {
  const { p } = t, left = async () => ((await t.saved()).stickies || []).map(n => n.id), undo = () => p.getByRole('button', { name: 'Undo' }).click();
  await p.click('#sticky-new'); assert.equal(await p.locator('.stack .st-bin').count(), 2);
  await p.click('.stack .st-bin[data-sid=s2]'); assert.deepEqual(await left(), ['s1']); assert.equal(await p.locator('dialog[open]').count(), 0);
  await undo(); assert.deepEqual(await left(), ['s1', 's2']);
  await p.setViewportSize({ width: 1280, height: 720 }); await p.hover('#st-s1'); await p.click('#stickies .st-bin[data-sid=s1]'); assert.deepEqual(await left(), ['s2']);
  await undo(); const n = (await t.saved()).stickies.find(n => n.id === 's1'); assert.deepEqual([n.x, n.y], [100, 200], 'back where it was');
  await p.focus('#st-s1'); await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Delete sticky note: Locker 12');
}));

test('Find knows days and priority, after the words themselves', opts, () => { const d = n => { const x = new Date(now + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  return app({ items: [it('a', 'Essay', { state: 'later', due: d(1), pri: 1, parent: 'l' }), it('b', 'Plan tomorrow', { state: 'later' }), it('c', 'Laundry'), it('l', 'School', { state: 'note' }), ...some(5)] }, async t => {
    const { p } = t; await t.to('todo'); await p.click('[data-v=lists], button:has-text("Lists")'); await p.getByRole('button', { name: /^Everything/ }).first().click(); await p.getByRole('button', { name: 'Find or sort' }).click();
    const said = async q => { await p.fill('#find', q); await p.waitForTimeout(350); return p.locator('#view li .item, #view .todo').evaluateAll(l => [...new Set(l.map(e => e.innerText.trim().split('\n')[0]))].filter(x => /^(Essay|Plan|Laundry)/.test(x))); };
    assert.deepEqual(await said('tomorrow'), ['Plan tomorrow', 'Essay']); assert.deepEqual(await said('high priority'), ['Essay']); assert.deepEqual(await said('school'), ['Essay']);
  }); });

test('a running timer shows its minutes beside Timer on the other tabs', opts, () => app({ items: some(3), focus: { id: 'i0', since: Date.now() - 90000, left: 15 * 60000, total: 15 * 60000 } }, async t => {
  const { p } = t, left = () => p.locator('#minsleft').innerText().then(x => x.replace(/\s+/g, ' ').trim());
  await t.to('notes'); assert.match(await left(), /^14 ?, 14 min left$/); assert.ok(await p.locator('#count').isHidden());
  await t.to('timer'); assert.equal(await left(), ''); assert.ok(await p.locator('#count').isVisible());
}));

test('choosing another day, or none, moves a to-do and says where', opts, async () => {
  const x = new Date(), today = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`, items = [it('a', 'Lab report', { due: today }), it('b', 'Quiz', { due: today })];
  const go = (more, fn) => app({ items, ...more }, t => { const { p } = t; return fn({ ...t, one: async id => { const i = (await t.saved()).items.find(i => i.id === id); return [i.state, i.due || '']; }, said: () => p.locator('#toast').innerText(),
    pick: async (id, day) => { await p.evaluate(id => { const b = document.createElement('button'); Object.assign(b.dataset, { a: 'edit', id }); document.body.append(b); b.click(); b.remove(); }, id); await p.locator('dialog select').first().selectOption({ label: day }); await p.keyboard.press('Escape'); await p.waitForTimeout(400); } }); });
  await go({}, async ({ p, to, one, said, pick }) => {
    await to('todo'); await pick('a', 'Tomorrow'); assert.match(await said(), /^Moved to tomorrow: Lab report/);
    await p.reload(); await to('todo'); await pick('b', 'No date'); assert.match(await said(), /^Moved to Any time: Quiz/); assert.deepEqual(await one('b'), ['later', '']); assert.equal(await p.locator('#o-b').count(), 0, 'not on Today');
    await pick('b', 'Today'); assert.equal((await one('b'))[1], today); assert.equal(await p.locator('#o-b').count(), 1);
  });
  await go({ focus: { id: 'b', since: null, left: 6e5, total: 9e5 } }, async ({ to, one, pick }) => { await to('todo'); await pick('b', 'No date'); assert.deepEqual(await one('b'), ['today', ''], 'its timer is on'); });
});

test('a note left on stopping is kept', opts, () => app({ items: some(2), focus: { id: 'i0', since: null, left: 6e5, total: 9e5 } }, async t => {
  const { p } = t; await t.to('timer');
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'stop'; document.body.append(b); b.click(); b.remove(); });
  await p.getByRole('button', { name: 'Leave a note' }).click(); await p.fill('#leftoff textarea, #leftoff input', 'Start on page two'); await p.click('#leftoff .main'); await p.waitForTimeout(300);
  assert.equal((await t.saved()).items.find(i => i.id === 'i0').left, 'Start on page two');
}));

test('Plan my day says when each thing is due', opts, () => { const x = new Date(now - 864e5), day = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return app({ items: [it('a', 'Lab <b>report</b>', { due: day }), ...some(3)] }, async t => {
    const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'planday'; document.body.append(b); b.click(); b.remove(); });
    assert.match((await p.locator('#dp-a').innerText()).replace(/\s+/g, ' '), /Lab <b>report<\/b> From yesterday/); assert.equal(await p.locator('#dp-i0 small').count(), 0);
    await p.click('#dp-a'); await p.click('#dp-a'); await p.click('#dp-go'); await p.waitForTimeout(300); assert.ok((await t.saved()).items.filter(i => i.mins).length);
  }); });

test('several chosen at once can be moved, with a way back', opts, () => app({ items: some(4) }, async t => {
  const { p } = t, dues = async () => (await t.saved()).items.map(i => i.due || '').filter(Boolean).length; await t.to('todo'); await p.click('#select');
  assert.equal(await p.locator('#pick-move').count(), 0, 'nothing chosen yet'); await p.click('#p-i0'); await p.click('#p-i2');
  await p.selectOption('#pick-move', { label: 'Tomorrow' }); await p.waitForTimeout(300); assert.equal(await dues(), 2); assert.match(await p.locator('#toast').innerText(), /^Moved 2 to tomorrow/); assert.equal(await p.locator('.todo').count(), 2);
  await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); assert.equal(await dues(), 0); assert.equal(await p.locator('.todo').count(), 4);
}));

test('several chosen at once can go into a list, and out of it', opts, () => app({ items: [...some(3), { id: 'ls', text: 'School', state: 'note', list: 'do' }, { id: 'kp', text: 'Ideas', state: 'note', list: 'keep' }, { id: 'k1', text: 'An idea', state: 'note', kept: 1, parent: 'kp' }] }, async t => {
  const { p } = t, inList = async () => (await t.saved()).items.filter(i => i.parent === 'ls').map(i => i.id).sort(); await t.to('todo'); await p.click('#select'); await p.click('#p-i0'); await p.click('#p-i2');
  assert.equal(await p.locator('#pick-move option', { hasText: 'Ideas' }).count(), 0, 'to-dos don’t go into notes');
  await p.selectOption('#pick-move', { label: 'School' }); await p.waitForTimeout(300); assert.deepEqual(await inList(), ['i0', 'i2']); assert.match(await p.locator('#toast').innerText(), /^Moved 2 to School/);
  await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); assert.deepEqual(await inList(), []);
  await p.click('#select'); await p.click('#p-i1'); await p.selectOption('#pick-move', { label: 'School' }); await p.waitForTimeout(300); assert.deepEqual(await inList(), ['i1']);
  await p.click('#select'); await p.click('#p-i1'); await p.selectOption('#pick-move', { label: 'Not in a list' }); await p.waitForTimeout(300); assert.deepEqual(await inList(), []); assert.match(await p.locator('#toast').innerText(), /^Took 1 out of its list/);
}));

test('the sky stays while choosing on a short page', opts, () => app({ items: some(3) }, async t => {
  const { p } = t; await t.to('todo'); await p.click('[data-a=select]'); await p.waitForTimeout(500);
  // Chrome cuts the top off the scene if something fully solid covers its bottom edge.
  const solid = await p.evaluate(() => [...document.querySelectorAll('.pickbar, footer')].filter(e => { for (let x = e; x; x = x.parentElement) if (+getComputedStyle(x).opacity < 1) return false; return true; }).map(e => e.className || e.tagName));
  assert.deepEqual(solid, []);
}));

test('a list in a note goes on by itself', opts, () => app({ items: some(1) }, async t => {
  const { p } = t, kb = p.keyboard; await t.to('notes'); await p.click('#n-new'); await kb.type('Cells'); await kb.press('Enter'); await kb.type('- one'); await kb.press('Enter'); await kb.type('two'); await kb.press('Enter'); await kb.press('Enter'); await kb.type('after');
  assert.equal(await p.inputValue('#n-a'), 'Cells\n- one\n- two\nafter'); await p.waitForTimeout(900); assert.equal((await t.saved()).pages[0].a, 'Cells\n- one\n- two\nafter');
  await kb.press('Enter'); await kb.type('- a'); await kb.press('Enter'); await kb.type('- b'); await kb.press('Enter'); await kb.type('[] c'); await kb.press('Enter'); await kb.type('5'); assert.equal(await p.inputValue('#n-a'), 'Cells\n- one\n- two\nafter\n- a\n- b\n[] c\n[] 5', 'a dash typed by hand isn’t doubled');
  await t.to('todo'); await p.click('.todo .item'); if (!await p.locator('#e-desc').isVisible()) await p.locator('dialog button', { hasText: /Details|More/ }).first().click();
  await p.click('#e-desc'); await kb.type('1. a'); await kb.press('Enter'); await kb.type('b'); assert.equal(await p.inputValue('#e-desc'), '1. a\n2. b');
}));

test('the end of a routine says when it comes back, and it does', opts, () => app({ items: some(1), routines: [{ id: 'r1', text: 'Morning', steps: [{ text: 'Water' }] }] }, async t => {
  const { p } = t, press = d => p.evaluate(d => { const b = document.createElement('button'); Object.assign(b.dataset, d); document.body.append(b); b.click(); b.remove(); }, d);
  await t.to('todo'); await press({ a: 'routine-start', rid: 'r1' }); await p.locator('main .main').first().click(); await p.getByText('It’ll be on Home around this time tomorrow.').waitFor();
  await p.evaluate(() => { const s = JSON.parse(localStorage['just-this']); s.ran.r1.day = Logic.dayOf(Date.now() - 864e5); /* a day turns over at 4am */ localStorage['just-this'] = JSON.stringify(s); });
  await t.again(); await t.to('home'); await p.getByRole('button', { name: 'Start Morning' }).waitFor();
}));

test('“See it all” is there only when some of a map is out of sight', opts, () => app({ items: some(1) }, async t => {
  const { p } = t, kb = p.keyboard, add = async (from, to) => { for (let k = from; k < to; k++) { await kb.type(`A longer topic ${k}`); await kb.press('Enter'); await p.waitForTimeout(60); } for (let k = 0; k < 2; k++) { await kb.press('Escape'); await p.waitForTimeout(100); } };
  await p.setViewportSize({ width: 390, height: 700 }); await t.to('notes'); await p.getByRole('button', { name: 'New map' }).click(); await kb.type('Biology'); await kb.press('Enter'); await add(0, 2);
  const all = p.locator('.map-whole'); await all.waitFor({ state: 'attached' }); assert.equal(await all.isVisible(), false);
  await p.getByRole('button', { name: 'New topic' }).click(); await add(2, 16); await all.waitFor(); await all.click(); await all.waitFor({ state: 'hidden' });
  assert.equal(await p.evaluate(() => document.activeElement.classList.contains('map-node')), true, 'the keyboard keeps its place');
}));

test('when notifications are blocked, it says where to allow them on this device', opts, () => app({ items: some(1) }, async t => {
  const { p } = t, at = (ua, own, apple) => p.evaluate(x => Remind.unblock(...x), [ua, own, apple]), droid = 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36';
  assert.match(await at('Mozilla/5.0 (iPhone) Safari/604.1', true, true), /Settings, tap Notifications, then Just This/); assert.match(await at(droid, true, false), /Apps, then Just This/); assert.match(await at(droid, false, false), /left of the web address, then Permissions/);
  assert.match(await at('Mozilla/5.0 (Macintosh) Version/18.0 Safari/605.1.15', false, false), /Safari menu/); assert.match(await at('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36', false, false), /^Click the icon/);
  for (const [answer, words] of [['denied', /^Notifications are blocked\. Click the icon/], ['default', /^Notifications are still off/]]) {
    await p.evaluate(a => { Notification.requestPermission = async () => a; }, answer);
    await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'notify'; document.body.append(b); b.click(); b.remove(); });
    await p.locator('dialog button', { hasText: 'Turn on' }).first().click(); await p.locator('#said', { hasText: words }).waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  }
}));

test('a backup is saved as a file, and brings everything back', opts, () => app({ items: some(3), pages: [{ id: 'n1', kind: 'page', text: 'Bio', a: '- one', made: 5, touched: 5 }] }, async t => {
  const { p } = t, press = a => p.evaluate(a => { const b = document.createElement('button'); b.dataset.a = a; document.body.append(b); b.click(); b.remove(); }, a);
  const shown = async () => { await press('settings'); await p.waitForTimeout(200); await p.evaluate(() => { for (let e = document.getElementById('copied'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; }); };
  await p.setViewportSize({ width: 390, height: 700 }); await shown(); const was = await t.saved(), [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=savefile]')]), path = await d.path();
  assert.match(d.suggestedFilename(), /^just-this-backup-\d{4}-\d\d-\d\d\.txt$/); const said = await p.locator('#copied', { hasText: 'Saved to your downloads.' }).boundingBox(); assert.ok(said.y + said.height <= 700, 'the answer is on the screen');
  await p.evaluate(() => { const s = JSON.parse(localStorage['just-this']); s.items = []; s.pages = []; localStorage['just-this'] = JSON.stringify(s); }); await t.again(); await shown();
  await p.setInputFiles('#backupfile', path); await p.locator('#restored', { hasText: 'Ready' }).waitFor(); await p.click('[data-a=restore]'); await p.waitForTimeout(500);
  const now = await t.saved(); assert.deepEqual([now.items.map(i => i.id), now.pages[0].a], [was.items.map(i => i.id), '- one']);
  await shown(); await p.setInputFiles('#backupfile', { name: 'photo.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await p.locator('#restored', { hasText: 'Ready' }).waitFor(); await p.click('[data-a=restore]'); await p.locator('#restored', { hasText: 'Nothing changed' }).waitFor(); assert.equal((await t.saved()).items.length, 3);
}));

test('a link in a to-do opens that page, and nothing opens over the app', opts, () => app({ items: some(1).map(i => ({ ...i, text: 'read https://example.com/page now' })) }, async t => {
  const { p } = t; await p.context().route('https://example.com/**', r => r.fulfill({ contentType: 'text/html', body: 'hello' }));
  await p.locator('nav [data-to=todo]').click(); const [q] = await Promise.all([p.context().waitForEvent('page'), p.locator('.url').first().click()]);
  await q.waitForLoadState(); assert.equal(q.url(), 'https://example.com/page'); assert.equal(await p.locator('dialog[open]').count(), 0); await q.close();
}));

test('links in a note are listed under it as it’s written, and open', opts, () => app({ items: some(1) }, async t => {
  const { p } = t; await p.context().route('https://example.com/**', r => r.fulfill({ contentType: 'text/html', body: 'hello' }));
  await p.locator('nav [data-to=notes]').click(); await p.click('#n-new'); await p.fill('#n-text', 'Bio'); await p.fill('#n-a', 'read https://example.com/one, it <b>helps</b>');
  const a = p.locator('#n-links a'); assert.equal(await a.count(), 1); const [q] = await Promise.all([p.context().waitForEvent('page'), a.click()]); await q.waitForLoadState(); assert.equal(q.url(), 'https://example.com/one'); await q.close();
  await p.fill('#n-a', 'no link now'); assert.equal(await a.count(), 0); assert.equal(await p.locator('#n-links').isVisible(), false);
}));

test('a link on a sticky note opens', opts, () => app({ items: some(1), stickies: [{ id: 's1', text: 'Class https://example.com/zoom?a=1&b=2', tab: 'home', c: 0 }] }, async t => {
  const { p } = t; await p.context().route('https://example.com/**', r => r.fulfill({ contentType: 'text/html', body: 'hello' })); await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole('button', { name: /^Sticky note/ }).first().click(); await p.locator('dialog button', { hasText: 'Class' }).first().click(); const a = p.locator('#sticky-link a');
  const [q] = await Promise.all([p.context().waitForEvent('page'), a.click()]); await q.waitForLoadState(); assert.equal(q.url(), 'https://example.com/zoom?a=1&b=2'); await q.close();
  await p.fill('#sticky-text', 'Class'); assert.equal(await a.count(), 0); await p.fill('#sticky-text', 'now https://example.com/two'); assert.equal(await a.getAttribute('href'), 'https://example.com/two');
}));

test('Plan my day says when something would be late, and puts it first', opts, () => app({ items: some(3).map((i, k) => ({ ...i, due: '', at: '' })) }, async t => {
  const { p } = t; await p.evaluate(() => { const o = DayPlan.open; DayPlan.open = x => o({ ...x, due: id => id === x.items[2].id ? Date.now() + 20 * 6e4 : 0, picked: x.items.slice(0, 3) }); });
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'planday'; document.body.append(b); b.click(); b.remove(); });
  const third = await p.locator('#dp-list [data-pick]').nth(2).getAttribute('data-pick'), b = p.locator('#dp-said [data-first]'); assert.equal(await b.getAttribute('data-first'), third);
  await b.click(); assert.match(await p.locator(`[id="dp-${third}"]`).innerText(), /^1/); assert.equal(await b.count(), 0); assert.doesNotMatch(await p.locator('#dp-said').innerText(), /too late/);
}));

test('lines in a note with a day in them come before the rest, when making to-dos', opts, () => app({ items: some(1), pages: [{ id: 'nx', kind: 'page', text: 'Bio unit 4', a: 'mitosis makes 2\nquiz on friday\n[] study guide\ncells divide\nask ms ray tomorrow at 3', made: 1, touched: 1 }] }, async t => {
  const { p } = t; await p.locator('nav [data-to=notes]').first().click(); await p.getByText('Bio unit 4').first().click(); await p.getByRole('button', { name: 'Make a to-do' }).first().click();
  assert.deepEqual(await p.locator('.n-lines span').allInnerTexts(), ['study guide', 'quiz on friday', 'ask ms ray tomorrow at 3', 'mitosis makes 2', 'cells divide']);
  await p.locator('.n-lines button').nth(1).click(); assert.ok(await p.evaluate(() => JSON.parse(localStorage['just-this']).items.some(i => i.text === 'quiz' && i.due)));
}));

test('Upcoming says how many are overdue, and takes you to them', opts, () => {
  const back = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  return app({ items: some(6).map((i, k) => ({ ...i, state: 'later', due: k < 4 ? back(9) : '', at: '' })) }, async t => {
    const { p } = t; await p.locator('nav [data-to=todo]').first().click(); await p.getByRole('button', { name: 'Upcoming', exact: true }).first().click();
    const n = +/\d+/.exec(await p.locator('#late').innerText())[0]; assert.ok(n > 0 && n <= 4);
    await p.locator('#late').click(); assert.equal(await p.evaluate(() => document.activeElement.id), 'f-former'); assert.match(await p.locator('#f-former').innerText(), new RegExp(`Overdue\\s*${n}`)); assert.equal(await p.locator('.todo:visible').filter({ hasText: 'From' }).count() >= n, true);
  });
});

test('a day typed under another one on Upcoming wins, and it says where it went', opts, () => app({ items: some(1) }, async t => {
  const { p } = t; await p.locator('nav [data-to=todo]').first().click(); await p.getByRole('button', { name: 'Upcoming', exact: true }).first().click();
  const last = () => p.evaluate(() => { const i = JSON.parse(localStorage['just-this']).items.at(-1), d = new Date(); return [i.text, Math.round((new Date(`${i.due}T12:00`) - new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)) / 864e5)]; });
  await p.locator('.badd').nth(1).click(); await p.locator('.ladd input').fill('eggs'); await p.keyboard.press('Enter'); assert.deepEqual(await last(), ['eggs', 1]);
  await p.locator('.ladd input').fill('milk in 5 days'); await p.keyboard.press('Enter'); assert.deepEqual(await last(), ['milk', 5]); assert.match(await p.locator('#toast').innerText(), /Added for/);
  await p.locator('.bday .day').nth(2).click(); await p.locator('#daybox').fill('band in 6 days'); await p.keyboard.press('Enter'); assert.deepEqual(await last(), ['band', 6]); assert.match(await p.locator('#said').innerText(), /^Added for/);
  await p.locator('#daybox').fill('tea'); await p.keyboard.press('Enter'); assert.deepEqual(await last(), ['tea', 2]); assert.equal(await p.locator('#said').innerText(), '');
}));

test('a time, a priority or a list typed into the words of a to-do is understood, and it stays on its day', opts, () => {
  const d = new Date(Date.now() + 3 * 864e5), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return app({ items: some(1).map(i => ({ ...i, text: 'Dentist', state: 'later', due: day, at: '', pri: 0 })) }, async t => {
    const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'edit'; b.dataset.id = JSON.parse(localStorage['just-this']).items[0].id; document.querySelector('main').append(b); b.click(); b.remove(); });
    await p.locator('#e-text').fill('Dentist 4pm p1 #health'); await p.locator('#e-text').blur();
    const s = await p.evaluate(() => JSON.parse(localStorage['just-this']).items), i = s[0];
    assert.deepEqual([i.text, i.due, i.at, i.pri, s.find(x => x.id === i.parent)?.text], ['Dentist', day, '16:00', 1, 'health']); assert.equal(await p.locator('#e-text').inputValue(), 'Dentist');
  });
});

test('naming something that is on the list already times that, and doesn’t add it twice', opts, () => app({ items: some(3).map((i, k) => ({ ...i, text: ['Essay', 'Lab report', 'Tea'][k], state: 'later', due: '', at: '' })) }, async t => {
  const { p } = t, got = () => p.evaluate(() => JSON.parse(localStorage['just-this']).items.map(i => [i.text, i.est || 0, i.pri || 0].join()));
  await p.locator('nav [data-to=timer]').first().click();
  const name = async x => { if (await p.locator('#doing').count()) { await p.locator('#doing').click(); await p.locator('#chosen').fill(x); } else await p.locator('#freshbox').fill(x); await p.keyboard.press('Enter'); await p.waitForTimeout(150); if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape'); };
  await name('lab  report for 45 min p1'); assert.deepEqual((await got()).sort(), ['Essay,0,0', 'Lab report,45,1', 'Tea,0,0']);
  assert.match(await p.locator('main').innerText(), /45/);
  await name('ESSAY'); assert.equal((await got()).length, 3);
  await name('essay tomorrow'); assert.equal((await got()).length, 4, 'another day is another thing');
}));

test('a to-do deleted in another tab closes its edit screen here, and says so', opts, () => app({ items: some(2) }, async t => {
  const { p } = t; await t.to('todo'); const wrong = []; p.on('pageerror', e => wrong.push(e.message));
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'edit'; b.dataset.id = document.querySelector('main [data-id]').dataset.id; document.querySelector('main').append(b); b.click(); b.remove(); });
  await p.locator('#e-text').waitFor();
  const q = await p.context().newPage(); await q.goto(p.url()); await q.locator('nav [data-to=todo]').first().click();
  await q.locator('main').getByRole('button', { name: /^Delete: / }).first().click(); await q.waitForTimeout(700);
  assert.equal(await q.evaluate(() => JSON.parse(localStorage['just-this']).items.length), 1, 'deleted there');
  await p.waitForTimeout(300); assert.equal(await p.locator('dialog[open]').count(), 0); assert.match(await p.locator('#toast').innerText(), /deleted/); assert.deepEqual(wrong, []);
  await q.close();
}));

test('several can be finished together, repeats move on, and Undo brings all of them back', opts, () => app({ items: some(3).map((i, k) => ({ ...i, text: ['Tea', 'Bins', 'Read'][k], state: 'later', due: new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 - 4 * 36e5).toISOString().slice(0, 10), at: '', ...(k === 1 && { repeat: { every: 1, unit: 'day' } }) })) }, async t => {
  const { p } = t, left = () => p.evaluate(() => JSON.parse(localStorage['just-this']).items.filter(i => i.state !== 'done').map(i => i.text).sort());
  await t.to('todo'); await p.click('#select'); assert.equal(await p.locator('#pick-done').count(), 0); await p.click('#pick-all'); await p.click('#pick-done');
  assert.deepEqual(await left(), ['Bins']); assert.match(await p.locator('#toast').innerText(), /3 done\. One repeats, and comes back/); assert.equal(await p.locator('.pickbar').count(), 0);
  await p.click('#toast [data-a=undo]'); assert.deepEqual(await left(), ['Bins', 'Read', 'Tea']); assert.equal((await t.saved()).items.length, 3);
}));

test('Remind me offers the to-do’s own time and before it', opts, () => { const d = new Date(Date.now() + 2 * 864e5); return app({ items: some(1).map(i => ({ ...i, text: 'Dentist', state: 'later', due: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, at: '14:00' })) }, async t => {
  const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'remind'; b.dataset.id = JSON.parse(localStorage['just-this']).items[0].id; document.querySelector('main').append(b); b.click(); b.remove(); });
  assert.match((await p.locator('#remindform .ways').innerText()).replace(/\s+/g, ' '), /^At its time .*2:00 PM 10 minutes before .*1:50 PM An hour before .*1:00 PM/); assert.equal(await p.getByRole('button', { name: /^In 10 minutes/ }).count(), 0);
}); });

test('reopened during the break between rounds, or just after, it shows the break', opts, async () => {
  for (const [away, tab, words] of [[12, 'timer', /Taking a break/], [15, 'timer', /Ready for round 2/], [90, 'home', /Carry on/]]) await app({ items: some(2) }, async t => {
    const { p } = t;
    await p.addInitScript(m => { if (location.protocol === 'about:') return; const s = JSON.parse(localStorage['just-this']), t0 = Date.now() - m * 6e4; s.focus = { id: s.items[0].id, since: t0, used: 0, total: 6e5, r: { k: 1, of: 3, mins: 10, rest: 3 } }; localStorage['just-this'] = JSON.stringify(s); localStorage['just-this-left'] = t0 + 1000; }, away);
    await p.reload(); await t.ready(); await p.waitForTimeout(1300);
    assert.equal(await p.locator('nav [aria-current]').getAttribute('data-to'), tab, `${away} minutes on`); assert.match(await p.locator('main').innerText(), words); assert.equal(await p.getByText('Time for a break').count(), 0);
  });
});

test('a later day of a repeat, opened from Upcoming, can be skipped by itself, put back, or deleted by itself', opts, () => app({ items: [] }, async t => {
  const { p } = t, day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await p.addInitScript(d => { if (location.protocol === 'about:' || localStorage.put) return; localStorage.put = 1; const s = JSON.parse(localStorage['just-this']); s.items.push({ id: 'pia', text: 'Piano', state: 'later', made: Date.now(), touched: Date.now(), due: d, repeat: { unit: 'week', n: 1, days: [], on: 0 } }); localStorage['just-this'] = JSON.stringify(s); }, day(1)); await p.reload(); await t.ready();
  const off = async () => { const i = (await t.saved()).items.find(x => x.id === 'pia'); return i && [i.due, (i.repeat.off || []).join()]; }, later = `#u-${day(8)}-pia`;
  await t.to('todo'); await p.getByRole('button', { name: 'Upcoming', exact: true }).first().click();
  await p.click(later); await p.click('[data-a=skipday]'); assert.deepEqual(await off(), [day(1), day(8)]); assert.equal(await p.locator(later).count(), 0);
  await p.click('#o-pia'); assert.equal(await p.locator('[data-a=skipday]').count(), 0, 'not offered for the next one'); await p.click('dialog summary'); await p.click('[data-a=unskip]'); assert.deepEqual(await off(), [day(1), '']); await p.keyboard.press('Escape');
  await p.click(later); await p.click('dialog [data-a=drop]'); assert.equal(await off(), undefined); await p.click('[data-a=justone]'); assert.deepEqual(await off(), [day(1), day(8)]);
  await p.click('#toast [data-a=undo]'); assert.deepEqual(await off(), [day(1), '']);
}));

test('Undo takes back only the last edit, not the ones before or after it', opts, () => app({ items: some(3) }, async t => {
  const { p } = t, day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const ids = (await t.saved()).items.map(i => i.id), of = async (k, f) => (await t.saved()).items.find(i => i.id === ids[k])?.[f] || '';
  const edit = async (k, fn) => { await p.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'edit'; b.dataset.id = id; document.querySelector('main').append(b); b.click(); b.remove(); }, ids[k]); await fn(); await p.keyboard.press('Escape'); await p.locator('dialog[open]').waitFor({ state: 'detached' }).catch(() => {}); };
  const was = await of(1, 'due');
  await edit(0, () => p.locator('#e-plan select').first().selectOption(day(1))); assert.match(await p.locator('#toast').innerText(), /tomorrow/);
  await edit(1, () => p.locator('#e-plan select').first().selectOption(day(1))); await p.waitForFunction(w => document.getElementById('toast').innerText.includes(w), await of(1, 'text'), { timeout: 3000 }); // it names the last one, once the sheet has closed
  await p.click('#toast [data-a=undo]'); assert.equal(await of(0, 'due'), day(1), 'the first is kept'); assert.equal(await of(1, 'due'), was);
  await edit(1, () => p.locator('#e-plan select').first().selectOption(day(1)));
  await edit(2, async () => { await p.click('dialog summary'); await p.locator('#e-est').selectOption({ index: 2 }); }); const est = await of(2, 'est'); assert.ok(est);
  if (await p.locator('#toast [data-a=undo]').count()) { await p.click('#toast [data-a=undo]'); assert.equal(await of(2, 'est'), ''); } assert.equal(await of(1, 'due'), day(1), 'and how long it takes counts as an edit');
}));

test('something deleted can be put back after the Undo message has gone', opts, () => app({ items: some(2).map(i => ({ ...i, due: new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 - 4 * 36e5).toISOString().slice(0, 10) })) }, async t => {
  const { p } = t; await t.to('todo'); const [first] = (await t.saved()).items, texts = async () => (await t.saved()).items.map(i => i.text).sort(), had = await texts();
  await p.locator('main').getByRole('button', { name: `Delete: ${first.text}` }).click(); assert.equal((await texts()).length, 1); await t.again();
  await t.to('done'); await p.getByRole('button', { name: 'Recently deleted' }).click(); await p.getByRole('button', { name: `Put back: ${first.text}` }).click();
  assert.deepEqual(await texts(), had); assert.match(await p.locator('#said').innerText(), /Put back/); assert.equal(await p.getByRole('button', { name: /^Put back:/ }).count(), 0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal(await p.getByRole('button', { name: 'Recently deleted' }).count(), 0);
  await t.to('todo'); await p.locator('main').getByRole('button', { name: `Delete: ${first.text}` }).click(); await p.click('#toast [data-a=undo]'); await t.to('done'); assert.equal(await p.getByRole('button', { name: 'Recently deleted' }).count(), 0, 'not after Undo');
  await t.to('todo'); await p.waitForTimeout(350); /* or it counts as a double tap */ await p.locator('main').getByRole('button', { name: `Delete: ${first.text}` }).click(); await t.to('done'); await p.getByRole('button', { name: 'Recently deleted' }).click(); assert.equal(await p.getByRole('button', { name: /^Put back:/ }).count(), 1, 'there once');
  await p.getByRole('button', { name: 'Clear these for good' }).click(); assert.equal(await p.getByRole('button', { name: /^Put back:/ }).count(), 1, 'one press only asks'); await p.waitForTimeout(350);
  await p.getByRole('button', { name: 'Yes, clear it' }).click(); assert.equal(await p.getByRole('button', { name: /^Put back:/ }).count(), 0); assert.equal(await p.locator('#said').innerText(), 'Cleared');
}));
test('a deleted note can be put back from Notes', opts, () => app({ items: some(1), pages: [{ id: 'pg', kind: 'page', text: 'Cells', a: 'walls', made: Date.now(), touched: Date.now() }] }, async t => {
  const { p } = t, link = p.getByRole('button', { name: 'Recently deleted' }); await t.to('notes'); assert.equal(await link.count(), 0);
  await p.getByRole('button', { name: 'Delete: Cells' }).click(); await t.again(); await t.to('notes'); await link.click(); await p.getByRole('button', { name: 'Put back: Cells' }).click(); await p.keyboard.press('Escape');
  assert.equal(await p.getByRole('button', { name: 'Delete: Cells' }).count(), 1); assert.equal((await t.saved()).pages[0].a, 'walls'); assert.equal(await link.count(), 0);
}));

test('Plan my day keeps a call for its time, and Home does not call it due', opts, async () => {
  const d = new Date(); d.setHours(10, 0, 0, 0); const due = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, [a, b] = some(2);
  await app({ seen: d.getTime(), items: [{ ...b, text: 'Call grandma', due, at: '19:30', pri: 1 }, { ...a, text: 'Lab report', due }] }, async t => {
    const { p } = t; await p.clock.setFixedTime(d); await t.again(); const home = await p.locator('main').innerText(); assert.match(home, /Call grandma\s+Today, 7:30/); assert.doesNotMatch(home, /Due today, 7:30/);
    await t.to('todo'); await p.getByRole('button', { name: 'Plan my day' }).first().click(); assert.match(await p.locator('#dp-said').innerText(), /^Done by 10:15.* if you start now\. After that: Call grandma at 7:30/);
  });
});
test('left open, Home keeps up with the time: what is nearly here, how long there is, and what has gone by', opts, async () => {
  const d = h => { const x = new Date(); x.setHours(Math.floor(h), Math.round(h % 1 * 60), 0, 0); return x; }, n = d(12), due = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, [a, b] = some(2);
  await app({ seen: n.getTime(), day: due, items: [{ ...a, text: 'Essay', due, at: '17:00', pri: 1 }, { ...b, text: 'Dentist', due, at: '16:00' }] }, async t => {
    const { p } = t, says = async (h, x) => { await p.clock.setFixedTime(d(h)); await p.waitForFunction(x => new RegExp(x).test(document.querySelector('.hero').innerText.replace(/\s+/g, ' ')), x, { timeout: 4000 }); };
    await p.clock.setFixedTime(d(12)); await t.again(); assert.equal(await p.locator('.hero .ahead').count(), 0, 'not hours before');
    await says(15 + 50 / 60, 'Due today, 5:00 PM Start 5 min .*Dentist 4:00 PM, in 10 min');
    await p.locator('#new').fill('half a thou'); await p.clock.setFixedTime(d(17.5)); await p.waitForTimeout(1300);
    assert.match(await p.locator('.hero').innerText(), /Due today/, 'not under someone’s hands'); assert.equal(await p.locator('#new').inputValue(), 'half a thou');
    await p.locator('h1').first().click(); await p.locator('#new').evaluate(e => e.blur()); await says(17 + 32 / 60, 'Was 5:00 PM'); assert.equal(await p.locator('.hero .ahead').count(), 0); assert.equal(await p.locator('#new').inputValue(), 'half a thou');
  });
});
test('when a timer ends with something about to begin, stopping comes first', opts, async () => {
  const d = h => { const x = new Date(); x.setHours(Math.floor(h), Math.round(h % 1 * 60), 0, 0); return x; }, n = d(15), due = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, [a, b] = some(2);
  await app({ seen: n.getTime(), day: due, items: [{ ...a, text: 'Essay', due, pri: 1 }, { ...b, text: 'Dentist', due, at: '16:00' }] }, async t => {
    const { p } = t, main = () => p.locator('.now .row .main').first().innerText(), until = (h, x) => p.clock.setFixedTime(d(h)).then(() => p.waitForFunction(x => document.querySelector('.now .row .main')?.innerText === x, x, { timeout: 4000 }));
    await p.clock.setFixedTime(n); await t.again(); await t.to('home'); await p.getByRole('button', { name: /^Start 15/ }).first().click();
    await until(15.5, '5 more minutes'); await until(15 + 56 / 60, 'Stop for now'); assert.match(await p.locator('#ahead').innerText(), /in 4 min/);
    await p.clock.setFixedTime(d(16 + 3 / 60)); await p.waitForFunction(() => /Dentist\s+4:00\s?PM, now/.test(document.getElementById('ahead')?.innerText)); assert.equal(await main(), 'Stop for now');
    await until(16.25, '5 more minutes');
  });
});
test('after midnight, before the day turns over, Upcoming still says what is overdue', opts, () => app({ items: some(2).map(i => ({ ...i, state: 'later', due: '2026-12-20' })) }, async t => {
  const { p } = t; await p.clock.setFixedTime(new Date(2027, 0, 2, 1)); await t.again(); await t.to('todo'); await p.getByRole('button', { name: 'Upcoming', exact: true }).first().click();
  assert.match(await p.locator('#late').innerText(), /2/); assert.equal(await p.locator('.bday').first().locator('#late').count(), 1);
}));
test('typed after midnight, "tomorrow" says which day that is, and the one already begun is a press away', opts, () => app({ items: some(1) }, async t => {
  const { p } = t, last = async () => { const i = (await t.saved()).items.at(-1); return [i.text, i.due, i.at || '']; }, add = async x => { await p.fill('#new', x); await p.press('#new', 'Enter'); await p.waitForTimeout(350); return (await p.locator('#toast').innerText()).replace(/\s+/g, ' '); };
  await p.clock.setFixedTime(new Date(2027, 5, 1, 1)); await t.again(); await t.to('todo'); // a Tuesday
  assert.match(await add('bio lab tomorrow 2pm'), /^Added for Wednesday, 2:00.PM Make it Tuesday Undo$/); assert.deepEqual(await last(), ['bio lab', '2027-06-02', '14:00']);
  await p.click('#toast [data-a=daybefore]'); assert.deepEqual(await last(), ['bio lab', '2027-06-01', '14:00']); assert.match(await p.locator('#toast').innerText(), /^Moved to today, Tuesday/);
  await p.click('#toast [data-a=undo]'); assert.deepEqual(await last(), ['bio lab', '2027-06-02', '14:00']);
  for (const x of ['quiz wed', 'bus tomorrow 12:30am', 'stretch every day from tomorrow', 'read today']) { await add(x); assert.equal(await p.locator('#toast [data-a=daybefore]').count(), 0, x); }
  await p.clock.setFixedTime(new Date(2027, 5, 1, 9)); await t.again(); await t.to('todo'); await add('gym tomorrow'); assert.equal(await p.locator('#toast [data-a=daybefore]').count(), 0);
}));
test('Find is right on Lists, and says when what you want was deleted', opts, () => app({ items: [...some(6), it('q', 'Learn the ukulele')] }, async t => {
  const { p } = t, says = async x => { await p.fill('#find', x); await p.waitForTimeout(400); return (await p.locator('#found').innerText()).replace(/\s+/g, ' ').trim(); };
  await t.to('todo'); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'drop'; b.dataset.id = 'q'; document.querySelector('main').append(b); b.click(); b.remove(); });
  await p.click('#as-lists'); await p.click('#l-find'); assert.equal(await p.evaluate(() => document.activeElement.id), 'find');
  assert.equal(await says('ukulele'), 'One match was deleted. Recently deleted'); assert.equal(await says('zzzz'), 'Nothing found.'); assert.doesNotMatch(await says('Thing 1'), /deleted/);
  await says('ukulele'); await p.click('#found [data-a=binned]'); assert.match(await p.locator('dialog[open]').innerText(), /ukulele/);
}));
test('Home suggests what can be started, not an appointment hours away or gone by', opts, async () => {
  const items = [it('a', 'Dentist', { due: '2027-06-01', at: '16:00', state: 'later', pri: 1 }), it('b', 'Lab report', { due: '2027-06-01', state: 'later' })];
  await app({ day: '2027-06-01', items }, async t => {
    const { p } = t, hero = async () => (await p.locator('.hero .upnext').innerText()).replace(/\s+/g, ' ');
    await p.clock.setFixedTime(new Date(2027, 5, 1, 10)); await t.again(); await t.to('home'); assert.match(await hero(), /^Lab report .*Start 15 min/);
    await p.locator('.hero .tick').first().click(); await p.waitForFunction(() => /Dentist/.test(document.querySelector('.hero').innerText)); assert.doesNotMatch(await hero(), /Start/);
    await p.clock.setFixedTime(new Date(2027, 5, 2, 10)); await t.again(); await t.to('todo'); assert.match((await p.locator('.todo').filter({ hasText: 'Dentist' }).first().innerText()).replace(/\s+/g, ' '), /Was yesterday, 4:00/);
  });
});
test('a break says what is about to start, and the Timer tab doesn’t count down to 0', opts, async () => {
  const d = (h, m, s = 0) => new Date(2027, 5, 1, h, m, s), items = [it('a', 'Essay', { due: '2027-06-01' }), it('b', 'Dentist', { due: '2027-06-01', at: '16:00', state: 'later' })];
  await app({ day: '2027-06-01', items }, async t => {
    const { p } = t, says = x => p.waitForFunction(x => new RegExp(x).test(document.body.innerText), x, { timeout: 4000 });
    await p.clock.setFixedTime(d(15, 53)); await t.again(); for (const [a, id] of [['start', 'a'], ['rest', '']]) await p.evaluate(([a, id]) => { const b = document.createElement('button'); b.dataset.a = a; b.dataset.id = id; document.querySelector('main').append(b); b.click(); b.remove(); }, [a, id]);
    await t.to('timer'); await says('Taking a break'); assert.match(await p.locator('#ahead').innerText(), /Dentist\s+4:00.PM, in 7 min/);
    await p.clock.setFixedTime(d(15, 55, 30)); await p.waitForFunction(() => /Dentist in 5 min/.test(document.getElementById('toast').innerText));
    await t.to('home'); assert.match(await p.locator('#minsleft').innerText(), /3/); await p.clock.setFixedTime(d(15, 59)); await p.waitForFunction(() => !document.getElementById('minsleft').textContent);
  });
});
test('"pills 8am and 8pm daily", typed into Add, makes both', opts, async () => {
  await app({ day: '2027-06-01', items: [] }, async t => {
    const { p } = t; await t.to('todo'); await p.locator('#new').fill('pills 8am and 8pm daily'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => /8:00.AM and 8:00.PM/.test(document.getElementById('toast').innerText), null, { timeout: 4000 });
  });
});
test('a routine says what is about to start, even when that is the next to-do', opts, async () => {
  const d = (h, m, s = 0) => new Date(2027, 5, 1, h, m, s), items = [it('b', 'Bus', { due: '2027-06-01', at: '07:15' })];
  await app({ day: '2027-06-01', items, routines: [{ id: 'r', text: 'Morning', steps: [{ text: 'Get dressed' }, { text: 'Eat', mins: 15 }] }] }, async t => {
    const { p } = t; await p.clock.setFixedTime(d(6, 30)); await t.again(); await t.to('todo');
    await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'routine-start'; b.dataset.rid = 'r'; document.querySelector('main').append(b); b.click(); b.remove(); });
    await p.waitForFunction(() => /step 1 of 2/.test(document.body.innerText)); assert.equal(await p.locator('#ahead').count(), 0, 'too far off to say');
    await p.clock.setFixedTime(d(6, 50)); await p.waitForFunction(() => /Bus\s+7:15.AM, in 25 min$/.test(document.getElementById('ahead')?.innerText), null, { timeout: 4000 });
    await p.clock.setFixedTime(d(7, 10, 30)); await p.waitForFunction(() => /Bus in 5 min/.test(document.getElementById('toast').innerText), null, { timeout: 4000 }); assert.match(await p.locator('#view').innerText(), /step 1 of 2/);
  });
});
test('a run-on added in one go can still be split, from the message', opts, async () => {
  await app({ day: '2027-06-01', items: [] }, async t => {
    const { p } = t, says = x => p.waitForFunction(x => new RegExp(x).test(document.getElementById('toast').innerText), x, { timeout: 4000 }), names = () => p.evaluate(() => JSON.parse(localStorage.getItem('just-this-v1') || Object.values(localStorage).find(x => x.includes('"items"'))).items.map(i => i.text).join('|'));
    await t.to('todo'); await p.locator('#new').fill('email mr lee and buy milk and wash my gym clothes'); await p.keyboard.press('Enter');
    await says('Added 1 thing'); await p.locator('[data-a=unlump]').click(); await says('Added 3 things'); assert.equal(await names(), 'email mr lee|buy milk|wash my gym clothes');
    await p.locator('#toast [data-a=undo]').click(); await p.waitForFunction(() => !document.getElementById('toast').innerText.includes('3 things')); assert.equal(await names(), '');
  });
});
test('several chosen at once can go to any date', opts, () => app({ items: some(4) }, async t => {
  const { p } = t, dues = async () => (await t.saved()).items.map(i => i.due || '-').join(); await t.to('todo'); await p.click('#select'); await p.click('#p-i0'); await p.click('#p-i2');
  await p.selectOption('#pick-move', { label: 'Pick a date…' }); await p.locator('#pick-date').fill('2030-05-17'); await p.waitForTimeout(200); assert.equal(await dues(), '-,-,-,-', 'nothing moves before Move');
  await p.click('[data-a=movedate]'); await p.waitForTimeout(300); assert.equal(await dues(), '2030-05-17,-,2030-05-17,-'); assert.match(await p.locator('#toast').innerText(), /^Moved 2 to /);
  await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); assert.equal(await dues(), '-,-,-,-');
}));
test('one Remind me covers every time that was typed', opts, () => app({ day: '2027-06-01', items: [] }, async t => {
  const { p } = t; await p.clock.setFixedTime(new Date(2027, 5, 1, 12, 0)); await p.evaluate(() => { let on = false; Object.assign(Remind, { isOn: () => on, enable: async () => { on = true; }, sync: async () => {} }); });
  await t.to('todo'); await p.locator('#new').fill('pills 8am and 8pm daily'); await p.keyboard.press('Enter'); await p.locator('#toast [data-a=remind]').click();
  await p.waitForFunction(() => /Reminders set for 8:00.AM and 8:00.PM/.test(document.getElementById('toast').innerText), null, { timeout: 4000 });
  const at = (await t.saved()).items.map(i => i.remind); assert.deepEqual(at, [new Date(2027, 5, 2, 8).getTime(), new Date(2027, 5, 1, 20).getTime()]);
}));
test('what a plan leaves out is still said on Home, even on its last thing', opts, () => app({ items: 'abcde'.split('').map(x => it(x, 'Task ' + x, { due: new Date(now).toLocaleDateString('sv'), state: 'later' })) }, async t => {
  const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'planday'; document.body.append(b); b.click(); b.remove(); }); await p.click('#dp-go'); await p.waitForTimeout(300);
  assert.match(await p.locator('#toast').innerText(), /^Planned\. 2 more for today, if there’s time\./); assert.equal(await p.locator('#due-spare').innerText(), '2 more if there’s time');
  for (let k = 0; k < 2; k++) { await p.locator('.upnext .tick').first().click(); await p.waitForTimeout(1500); }
  const said = await p.locator('#due-list').innerText(); assert.match(said, /Nothing else in your plan\.\s+2 more if there’s time/); assert.doesNotMatch(said, /for today\./);
  await p.click('#due-spare'); await p.waitForTimeout(300); assert.ok(await p.locator('main .todo').filter({ hasText: 'Task e' }).isVisible());
}));
test('time running out is said on an open menu too', opts, () => app({ items: [it('a', 'Essay')] }, async t => {
  const { p } = t, press = a => p.evaluate(a => { const b = document.createElement('button'); b.dataset.a = a; b.dataset.id = 'a'; document.querySelector('main').append(b); b.click(); b.remove(); }, a);
  await press('start'); await p.waitForTimeout(300); await press('stuck'); assert.ok(await t.open()); const f = (await t.saved()).focus;
  await p.clock.setFixedTime(f.since + f.total + 1000); await p.waitForFunction(() => document.getElementById('sheetnote')?.innerText === 'Time’s up', null, { timeout: 4000 });
  assert.ok(await p.evaluate(() => { const r = document.getElementById('sheetnote').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('#sheetnote'); }).then(Boolean) || await p.locator('#sheetnote').isVisible()); assert.ok(await t.open(), 'the menu stays');
}));
test('Done shows what was worked on today, even with nothing finished', opts, () => app({ items: [it('a', 'Essay', { spent: 18e5, days: { [new Date(now).toLocaleDateString('sv')]: 9e5 } })] }, async t => {
  const { p } = t; await p.click('nav [data-to=done]'); await p.waitForTimeout(300);
  const said = await p.locator('main').innerText(); assert.match(said, /Worked on today\s+Essay\s+15 min/); assert.doesNotMatch(said, /shows up here/);
}));
test('picking something else finds it by any of its words, and past a typo', opts, () => app({ items: [it('a', 'Finish the history essay'), it('b', 'Lab report', { steps: [{ text: 'draw the graph', done: false }] }), it('c', 'Laundry')] }, async t => {
  const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'choose'; document.querySelector('main').append(b); b.click(); b.remove(); });
  const finds = async q => { await p.fill('#chosen', q); return p.locator('#options .option[data-id]').evaluateAll(l => l.map(e => e.dataset.id).sort().join('')); };
  assert.equal(await finds('essay history'), 'a'); assert.equal(await finds('histroy'), 'a'); assert.equal(await finds('graph'), 'b'); assert.equal(await finds('zebra'), '');
  assert.match(await p.locator('#options .new').innerText(), /^Add “zebra”/); await finds('laundry'); assert.equal(await p.locator('#options .new').count(), 0);
}));
test('twice a day is added as a morning one and a night one, and says so', opts, () => app({}, async t => {
  const { p } = t; await p.fill('#new', 'brush teeth twice a day'); await p.press('#new', 'Enter'); await p.waitForTimeout(300);
  assert.match(await p.locator('#toast').innerText(), /^Added for every morning and night/); assert.equal((await t.saved()).items.length, 2);
}));
test('picking a reminder\u2019s time starts somewhere sensible', opts, () => app({ items: [it('a', 'Loose'), it('b', 'Later', { due: '2027-06-20' }), it('c', 'Timed', { due: '2027-06-20', at: '14:30' })] }, async t => {
  const { p } = t, starts = async (id, at) => { await p.clock.setFixedTime(new Date(...at)); await p.evaluate(id => { const b = document.createElement('button'); b.dataset.a = 'remind'; b.dataset.id = id; document.querySelector('main').append(b); b.click(); b.remove(); }, id); const v = await p.inputValue('#remindat'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); return v; };
  assert.equal(await starts('a', [2027, 5, 10, 15, 10]), '2027-06-10T16:00'); assert.equal(await starts('a', [2027, 5, 10, 15, 40]), '2027-06-10T17:00');
  assert.equal(await starts('a', [2027, 5, 10, 22, 30]), '2027-06-11T09:00'); assert.equal(await starts('b', [2027, 5, 10, 15, 10]), '2027-06-20T09:00'); assert.equal(await starts('c', [2027, 5, 10, 15, 10]), '2027-06-20T14:30');
}));
test('making to-dos from a note says the day, knows what’s on the list, and can add the rest at once', opts, () => app({ items: [it('a', 'Study guide')], pages: [{ id: 'nx', kind: 'page', text: 'Bio', a: 'study guide\nquiz in 2 days\nbuy index cards\nask ms ray\nclean binder', made: 1, touched: 1 }] }, async t => {
  const { p } = t, n = async () => (await t.saved()).items.length, go = () => p.getByRole('button', { name: 'Make a to-do' }).first().click();
  await p.click('nav [data-to=notes]'); await p.getByText('Bio').first().click(); await go();
  const row = x => p.locator('.n-lines li').filter({ hasText: x }); assert.match(await row('study guide').innerText(), /On your list/);
  await row('quiz').locator('button').click(); assert.match(await row('quiz').innerText(), /Added for /); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await go(); assert.match(await row('quiz').innerText(), /On your list/); await p.getByRole('button', { name: 'Add all' }).click(); await p.waitForTimeout(500);
  assert.equal(await n(), 5); assert.match(await p.locator('#toast').innerText(), /^Added 3 things/); await p.locator('#toast [data-a=undo]').click(); await p.waitForTimeout(300); assert.equal(await n(), 2);
}));
test('Safari users are told once that their list could be cleared, and how to keep it', opts, () => app({ items: some(4) }, async t => {
  const { p } = t; assert.equal(await p.locator('#keepsafe').count(), 0, 'not in other browsers');
  await p.addInitScript(() => { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' }); navigator.storage.persisted = () => Promise.resolve(!!sessionStorage.agreed); });
  await t.again(); await p.locator('#keepsafe [data-a=keep-how]').click(); assert.match(await p.locator('dialog[open]').innerText(), /Add to Home Screen/);
  await p.locator('dialog[open] [data-a=copy]').click(); await p.waitForFunction(() => /cop/i.test(document.getElementById('copied').innerText));
  await t.again(); assert.equal(await p.locator('#keepsafe').count(), 0, 'only once');
  await p.evaluate(() => { localStorage.removeItem('just-this-keep'); sessionStorage.agreed = 1; }); await t.again(); await p.waitForTimeout(200); await t.to('todo'); await t.to('home'); assert.equal(await p.locator('#keepsafe').count(), 0, 'not once the browser has agreed to keep it');
}));
test('after a break it says what this was, and what comes next', opts, () => app({ items: [it('a', 'Essay', { steps: [{ text: 'Open a page', done: true }, { text: 'Write the title', done: false }], step: 'Write the title' })], sets: { on: true, of: 3, mins: 10, rest: 3 } }, async t => {
  const { p } = t; await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'start'; b.dataset.id = 'a'; document.querySelector('main').append(b); b.click(); b.remove(); }); await p.waitForTimeout(300); await t.to('timer');
  const f = (await t.saved()).focus; await p.clock.setFixedTime(f.since + 14 * 6e4); await p.getByText('Ready for round 2?').waitFor();
  assert.match(await p.locator('.backto').innerText(), /^Essay\s+Next: Write the title$/);
}));
test('what’s coming up is in sight on the Timer, running or paused, on a small phone too', opts, () => app({ items: [it('a', 'Finish the history essay', { steps: ['Open a blank page and write the title', 'Write'].map(text => ({ text, done: false })), step: 'Open a blank page and write the title' }), it('b', 'Call grandma', { state: 'later', due: '2027-06-10', at: '19:30' })] }, async t => {
  const { p } = t; await p.clock.setFixedTime(new Date(2027, 5, 10, 15)); await t.again();
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'start'; b.dataset.id = 'a'; document.querySelector('main').append(b); b.click(); b.remove(); }); await t.to('timer');
  const clear = () => p.evaluate(() => { scrollTo(0, 0); return document.getElementById('thought').closest('form').getBoundingClientRect().top - document.getElementById('ahead').getBoundingClientRect().bottom; });
  for (const held of [false, true]) { if (held) await p.click('main button:text-is("Pause")'); for (const [width, height] of [[390, 844], [375, 667], [360, 740], [1280, 800]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(250); const gap = await clear(); assert.ok(gap >= 0, `${width} by ${height}, ${held ? 'paused' : 'running'}: ${gap}`); } }
}));
test('with larger text set in the browser, the tabs and the top line never run into each other', opts, () => app({ items: some(12) }, async t => {
  const { p } = t, cdp = await p.context().newCDPSession(p);
  for (const standard of [16, 20, 24, 32]) { await cdp.send('Page.setFontSizes', { fontSizes: { standard } }); for (const width of [320, 375, 412]) {
    await p.setViewportSize({ width, height: 740 }); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)), standard);
    const hit = await p.evaluate(() => ['nav button', 'header button'].flatMap(q => { const a = [...document.querySelectorAll(q)].filter(e => e.checkVisibility()).map(e => { const w = document.createTreeWalker(e, 4), b = []; while (w.nextNode()) { const on = w.currentNode.parentElement; if (!on.checkVisibility() || getComputedStyle(on).clipPath !== 'none') continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); const x = r.getBoundingClientRect(); if (x.width) b.push(x); } const g = e.getBoundingClientRect(); return [e.innerText.trim(), ...b.length ? [Math.min(...b.map(x => x.left)), Math.max(...b.map(x => x.right))] : [g.left, g.right], Math.round(g.top)]; }); return a.slice(1).filter((x, k) => x[3] === a[k][3] && x[1] < a[k][2] + 1 || x[2] > innerWidth).map(x => x[0]); }));
    assert.deepEqual(hit, [], `${width} wide, text at ${standard}`);
    for (const tab of ['todo', 'timer', 'home']) { await p.evaluate(k => { document.querySelector(`nav [data-to=${k}]`).click(); }, tab); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => { scrollTo(0, 0); return [...document.querySelectorAll('nav button')].every(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }); }), `the tabs are in reach on ${tab}: ${width} wide, text at ${standard}`); }
  } }
}));
