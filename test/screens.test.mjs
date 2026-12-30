// Opens every page and menu that opens over a screen, and every tab, with a few things saved. Any error fails it.
// When a new one is added, add it here. Skipped where there's no Playwright.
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

const DAY = 864e5, now = Date.now(), on = n => new Date(now + n * DAY).toLocaleDateString('sv');
const it = (id, text, more = {}) => ({ id, text, state: 'today', at: '', made: now, touched: now, ...more });
const save = {
  v: 1, seen: now, scene: 'sea', mins: 15, sound: false, still: true,
  items: [
    it('a', 'Math homework', { step: 'Open the book', pri: 1 }), it('t', 'Grade 40 worksheets', { tally: { of: 40, n: 7 } }), it('big', 'Read 60 pages', { state: 'later', due: on(5), tally: { of: 60, n: 0 } }),
    it('r', 'Read chapter 4', { parent: 'n' }), // under a topic, and on Home
    it('b', 'History essay', { state: 'later', due: on(4), at: '15:00' }), it('old', 'Clean my room', { state: 'inbox', made: now - 40 * DAY, touched: now - 40 * DAY }),
    it('n', 'Biology', { state: 'note' }), it('n1', 'Cells', { state: 'note', parent: 'n' }), it('d', 'Email the coach', { state: 'done', doneAt: now - 36e5 })
  ],
  pages: [
    { id: 'p1', kind: 'page', text: 'Biology notes', a: 'Cells have walls\nPlants make sugar', made: now, touched: now },
    { id: 'p2', kind: 'steps', text: 'How it works', rows: [{ a: 'Light comes in', q: '' }, { a: 'Sugar comes out', q: '' }], made: now, touched: now }
  ],
  stickies: [{ id: 's1', text: 'Ask about the lab', tab: 'home', c: 0, x: 0, y: 0 }],
  routines: [{ id: 'r1', text: 'Morning', steps: [{ text: 'Drink water' }, { text: 'Pack bag', mins: 5 }] }]
};
// [what it is, the presses that open it]. A press is a button's name, and what it carries.
const SHEETS = [
  ['Settings', ['settings']], ['Look', ['scenes']], ['Sound', ['hear']], ['Notifications', ['notify']], ['Keyboard shortcuts', ['keys']],
  ['Length', ['lengths']], ['Rounds', ['roundsedit']], ['What are you doing', ['choose']], ['A day', ['day', { day: on(4) }]], ['Month', ['month']],
  ['A to-do', ['edit', { id: 'a' }]], ['A to-do with a date', ['edit', { id: 'b' }]], ['A note to-do', ['edit', { id: 'n1' }]], ['Something done', ['edit', { id: 'd' }]],
  ['Break it down', ['split', { id: 'a' }]], ['A little each day', ['spread', { id: 'big' }]], ['Enough for today', ['enough', { id: 't' }]], ['Count it down', ['tallyask', { id: 'b' }]],
  ['More', ['more', { id: 'a' }]], ['More, counted', ['more', { id: 't' }]], ['Remind me', ['remind', { id: 'a' }]],
  ['Stuck', ['stuck', { id: 'a' }]], ['Boring', ['way', { id: 'a', k: 'dull' }]], ['Not sure what to do', ['way', { id: 'a', k: 'unclear' }]],
  ['Empty your head', ['head']], ['Plan my day', ['planday']], ['Tidy', ['tidy']], ['From Todoist', ['moving']],
  ['Routines', ['routines']], ['New routine', ['routine-edit']], ['A routine', ['routine-edit', { rid: 'r1' }]],
  ['Sticky notes', ['sticky-new']], ['A new sticky note', ['sticky-add']], ['A sticky note', ['sticky', { sid: 's1' }]],
  ['Note menu', ['note-open', { nid: 'p2', kind: 'steps' }], ['note-menu']], ['A line into a to-do', ['note-open', { nid: 'p1', kind: 'page' }], ['note-lines']], ['A step', ['note-open', { nid: 'p2', kind: 'steps' }], ['note-row', { k: 0 }]],
  ['More, while a timer runs', ['start', { id: 'a' }], ['more', { id: 'a' }]], ['Switching', ['start', { id: 'a' }], ['choose']], ['Every to-do to pick from', ['start', { id: 'a' }], ['choose'], ['choose-all']], ['A note after stopping', ['start', { id: 'a' }], ['stop'], ['leftoff', { id: 'a' }]]
];
const KINDS = ['page', 'map', 'cornell', 'cards', 'compare', 'steps', 'explain'];

test('every page and menu opens without an error', { skip: !pw, timeout: 120000 }, async () => {
  const srv = http.createServer((q, a) => {
    const f = path.join(here, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  // Home shows first, and the last few files come after it.
  const whole = p => p.waitForFunction(() => document.querySelector('#view > *') && globalThis.Tidy && [...document.querySelectorAll('link[data-later]')].every(l => l.sheet));
  const b = await pw.chromium.launch(), wrong = [];
  try {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await cx.newPage();
    let at = 'Starting';
    p.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    await p.addInitScript(s => { localStorage.setItem('just-this', s); }, JSON.stringify(save));
    const url = `http://localhost:${srv.address().port}/`, fresh = async () => { await p.goto(url); await whole(p); };
    const press = (a, d = {}) => p.evaluate(([a, d]) => { const e = document.createElement('button'); Object.assign(e.dataset, { ...d, a }); document.getElementById('view').append(e); e.click(); e.remove(); }, [a, d]);
    for (const [name, ...presses] of SHEETS) {
      at = name;
      await fresh();
      for (const x of presses) await press(...x);
      const words = await p.evaluate(() => { const d = document.querySelector('#sheet[open]'); d?.querySelectorAll('details').forEach(x => { x.open = true; }); return d?.textContent.trim() || ''; });
      if (!words) wrong.push(`${name}: nothing opened`);
      if (/\bundefined\b|\bNaN\b|\[object/.test(words)) wrong.push(`${name}: says ${words.match(/.{0,20}(undefined|NaN|\[object).{0,10}/)[0]}`);
    }
    at = 'Plan my day, the times'; await fresh(); await press('planday'); await p.click('#dp-long'); await p.click('#dayplan .main');
    at = 'Tidy, another day'; await fresh(); await press('tidy'); await p.waitForTimeout(450); await press('tidy-days'); if (!/day/i.test(await p.textContent('#tidying h1'))) wrong.push(`${at}: didn't open`);
    at = 'A reminder that was tapped'; await p.goto(`${url}?r=i-a`); await p.waitForSelector('#sheet[open]').catch(() => {}); if (!await p.locator('#sheet[open] [data-a=setremind]').count()) wrong.push(`${at}: nothing opened`);
    at = 'Someone new'; const cx2 = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), q = await cx2.newPage(); q.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    await q.goto(url); await q.waitForSelector('#view > *');
    if (await q.evaluate(() => !!document.querySelector('dialog[open]') || document.activeElement.id !== 'new')) wrong.push(`${at}: can't type straight away`);
    await q.keyboard.type('math homework'); await q.keyboard.press('Enter'); await q.click('.upnext .main'); if (!await q.locator('.going').count()) wrong.push(`${at}: couldn't start`);
    at = 'Before the last files are here'; const cx3 = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), h = await cx3.newPage(); h.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    let come; const wait = new Promise(r => { come = r; });
    await h.route(/\/(tidy\.js|notes\.css)$/, async r => { await wait; await r.continue(); });
    await h.addInitScript(s => { localStorage.setItem('just-this', s); }, JSON.stringify(save));
    await h.goto(url, { waitUntil: 'commit' }); await h.waitForSelector('#view > *'); await h.click('.upnext .main'); for (const x of ['Call Sam', 'Buy eggs']) { await h.focus('#new'); await h.keyboard.type(x); await h.keyboard.press('Enter'); } await h.click('nav [data-to=todo]');
    if (await h.evaluate(() => document.body.dataset.tab) !== 'home') wrong.push(`${at}: a press didn't wait`);
    come(); await h.waitForFunction(() => document.body.dataset.tab === 'todo', null, { timeout: 5000 }).catch(() => wrong.push(`${at}: a press was lost`));
    { const all = await h.evaluate(() => JSON.parse(localStorage['just-this']).items.map(i => i.text)); if (!all.includes('Call Sam') || !all.includes('Buy eggs')) wrong.push(`${at}: what was typed was lost`); }
    if (!await h.evaluate(() => JSON.parse(localStorage['just-this']).focus)) wrong.push(`${at}: Start was lost when the page was drawn again`);
    at = 'When one never comes'; const l = await cx3.newPage(); let gone = true; await l.route(/\/tidy\.js$/, r => gone ? r.abort() : r.continue());
    await l.goto(url); await l.waitForSelector('#again', { timeout: 15000 }); gone = false; await l.click('#again'); await l.waitForFunction(() => globalThis.Tidy, null, { timeout: 5000 }).catch(() => wrong.push(`${at}: Try again did nothing`));
    at = 'Before the app is here'; const e1 = await cx3.newPage(); let app; const later = new Promise(r => { app = r; }); await e1.route(/\/app\.js$/, async r => { await later; await r.continue(); });
    await e1.goto(url, { waitUntil: 'commit' }); await e1.click('nav [data-to=notes]'); app(); await e1.waitForFunction(() => document.body.dataset.tab === 'notes', null, { timeout: 5000 }).catch(() => wrong.push(`${at}: a press was lost`));
    at = 'Undo'; const cx4 = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), u = await cx4.newPage(); u.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    await u.addInitScript(s => { localStorage.setItem('just-this', s); }, JSON.stringify({ ...save, still: false }));
    await u.goto(url); await whole(u); await u.click('nav [data-to=todo]'); await u.click('#t-a'); await u.focus('#toast [data-a=undo]'); await u.keyboard.press('Enter'); await u.waitForTimeout(300);
    if (!await u.evaluate(() => document.querySelector('#view').contains(document.activeElement))) wrong.push(`${at}: the keyboard lost its place`);
    at = 'Light for how long'; const cx9 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), g = await cx9.newPage(); g.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    await g.addInitScript(s => { localStorage.setItem('just-this', s); }, JSON.stringify({ ...save, focus: undefined, items: [it('g0', 'First', { pri: 1, est: 15 }), it('g1', 'Short', { est: 5 }), it('g2', 'Long', { est: 45 }), it('g3', 'No length')] }));
    await g.goto(url); await whole(g);
    { const wide = id => g.evaluate(id => document.querySelector(`#o-${id}`).closest('li').querySelector('.glint i').offsetWidth, id), [a, b2, c2] = [await wide('g1'), await wide('g2'), await wide('g3')]; if (!(c2 < a && a < b2)) wrong.push(`${at}: ${[c2, a, b2]} wide`); }
    if (await g.evaluate(() => document.querySelector('#o-g1 .est').offsetWidth) > 1) wrong.push(`${at}: said in words too`);
    await g.evaluate(() => { document.documentElement.dataset.scene = 'pond'; }); if (await g.evaluate(() => document.querySelector('.glint').offsetWidth || document.querySelector('#o-g1 .est').offsetWidth < 5)) wrong.push(`${at}: the pond should use words`);
    at = 'Large text'; await g.evaluate(() => { document.documentElement.dataset.scene = 'sea'; document.documentElement.style.fontSize = '24px'; }); { const out = await g.evaluate(() => [...document.querySelectorAll('.hero button, .home button')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent)); if (out.length) wrong.push(`${at}: off the page: ${out}`); }
    at = 'The look around'; await fresh(); await press('tour'); if (!await p.waitForSelector('dialog[open]', { timeout: 3000 }).catch(() => null)) wrong.push(`${at}: nothing opened`);
    for (const k of KINDS) { at = `A new note, ${k}`; await fresh(); await p.click('nav [data-to=notes]'); await press('note-make', { kind: k }); await p.waitForTimeout(50); if (await p.evaluate(() => document.body.dataset.tab) !== 'map') wrong.push(`${at}: didn't open`); }
    for (const t of ['home', 'todo', 'timer', 'notes', 'done']) { at = `The ${t} tab`; await fresh(); await p.click(`nav [data-to=${t}]`); if (!await p.locator('#view h1').count()) wrong.push(`${at}: empty`); }
    at = 'A thought, with N'; await fresh(); await p.click('nav [data-to=done]'); await p.keyboard.press('n'); if (!await p.locator('#jotbox').count()) wrong.push(`${at}: nothing opened`);
    at = 'A map from a note'; await fresh(); await press('note-open', { nid: 'p1', kind: 'page' }); await p.click('[data-a=note-map]'); if (await p.locator('.map-node').count() < 3) wrong.push(`${at}: not made`);
    at = 'Find, with something half typed'; await fresh(); await p.click('nav [data-to=todo]'); await p.fill('#new', 'call mum fri'); await press('seek'); if (!await p.locator('#find').count() || await p.inputValue('#new') !== 'call mum fri') wrong.push(`${at}: didn't open`);
    at = 'Count it down, with a number'; await fresh(); await press('tallyask', { id: 'b' }); await p.fill('#tallybox', '12'); await p.click('#tallyform .main'); if (JSON.stringify(await p.evaluate(() => JSON.parse(localStorage['just-this']).items.find(i => i.id === 'b').tally)) !== '{"of":12,"n":0}') wrong.push(`${at}: isn't counted`);
    at = 'Upcoming'; const cx5 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), c = await cx5.newPage(); c.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    const busy = [it('u1', 'Essay', { state: 'later', due: on(2) }), it('u2', 'Pills', { due: on(0), repeat: { n: 1, unit: 'day', days: [] } }), it('u3', 'Next month', { state: 'later', due: on(30) }), it('u4', 'Put off', { due: on(0) }), it('u5', 'Gym', { due: on(0), repeat: { n: 1, unit: 'week', days: [] } }), it('u6', 'First', { due: on(0), pri: 1 })];
    await c.addInitScript(s => { localStorage.setItem('just-this', s); }, JSON.stringify({ ...save, items: busy })); await c.goto(url); await whole(c);
    if (await c.getAttribute('#due-now', 'aria-pressed') !== 'true') wrong.push(`${at}: Today isn't first`);
    await c.focus('#o-u4'); await c.keyboard.press('l'); await c.click('#due-soon');
    { const got = await c.locator('.bday').evaluateAll(e => e.slice(0, 8).map(x => [...x.querySelectorAll('.item')].map(y => y.firstChild.textContent).join())); if (got.join('|') !== 'First,Pills,Gym|Put off|Essay|||||Gym') wrong.push(`${at}: shows ${JSON.stringify(got)}`); }
    if (await c.evaluate(() => document.activeElement.tagName) === 'BODY') wrong.push(`${at}: the keyboard lost its place`);
    await c.click('.bday .day'); if (!await c.locator('#dayform').count()) wrong.push(`${at}: a day didn't open`);
    at = 'Your week'; const cx6 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' }), y = await cx6.newPage(); y.on('pageerror', e => wrong.push(`${at}: ${e.message}`));
    const sun = new Date(); sun.setDate(sun.getDate() - sun.getDay()); sun.setHours(18, 0, 0, 0); await y.clock.setFixedTime(sun);
    await y.addInitScript(s => { if (!localStorage['just-this']) localStorage.setItem('just-this', s); }, JSON.stringify({ ...save, routines: [], items: [1, 2, 3].map(n => it(`w${n}`, `Thing ${n}`, { state: 'done', doneAt: sun - n * DAY })) })); await y.goto(url); await whole(y);
    await y.click('#recap button'); if (await y.locator('dialog .donetick').count() !== 3) wrong.push(`${at}: not all there`);
    await y.click('.recap [data-a=close]'); await y.reload(); await whole(y); if (await y.locator('#recap').count()) wrong.push(`${at}: offered again`);
    await y.click('nav [data-to=done]'); await y.click('#recap button'); if (!await y.locator('.recap').count()) wrong.push(`${at}: can't be opened again from Done`);
    await y.clock.setFixedTime(+sun + 3 * DAY); await y.reload(); await whole(y); await y.click('nav [data-to=done]'); if (await y.locator('.week-days .donetick').count() !== await y.locator('.finished').count()) wrong.push(`${at}: Done should have a tick for each thing`);
    { const lines = () => y.evaluate(() => [...document.querySelectorAll('.finished .glint i')].map(e => e.offsetWidth)); await y.evaluate(t => { const s = JSON.parse(localStorage['just-this']); s.items.forEach((i, k) => { i.doneAt = t; i.spent = (k + 1) * 9e5; }); localStorage['just-this'] = JSON.stringify(s); }, +sun + 3 * DAY); await y.reload(); await whole(y); await y.click('nav [data-to=done]'); const sea = await lines(); if (sea.length !== 3 || !sea.every(Boolean)) wrong.push(`${at}: Done should have a line for each length`); for (const k of ['pond', 'peak']) { await y.evaluate(k => { document.documentElement.dataset.scene = k; }, k); if (String(await lines()) !== String(sea)) wrong.push(`${at}: the lines should be the same on ${k}`); } }
    await y.click('#recap button'); if (!await y.locator('.recap li').count()) wrong.push(`${at}: can't be opened midweek from Done`);
    at = 'A timer'; await fresh(); for (const x of [['start', { id: 'a' }], ['pause'], ['pause'], ['rest'], ['unrest'], ['finish', { id: 'a' }], ['undo']]) await press(...x);
    at = 'Where late things went'; await fresh(); await press('anytime'); if (await p.evaluate(() => document.body.dataset.tab) !== 'todo' || !await p.locator('#view h1').count()) wrong.push(`${at}: didn't open`);
    at = 'Doing a late one today'; await fresh(); await press('totoday', { id: 'big' }); if (!/In Today/.test(await p.textContent('#toast'))) wrong.push(`${at}: not moved`);
    at = 'A routine under way'; await fresh(); for (const x of [['routine-start', { rid: 'r1' }], ['routine-next'], ['routine-back']]) await press(...x);
    at = 'A timer with the phone on its side'; await fresh(); await press('start', { id: 'a' });
    for (const width of [568, 667, 740, 844]) {
      await p.setViewportSize({ width, height: 370 });
      const under = await p.evaluate(() => { const t = document.getElementById('thought').getBoundingClientRect(); return [...document.querySelectorAll('#view button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && Math.min(r.right, t.right) - Math.max(r.left, t.left) > 2 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 2; }).map(e => e.innerText.trim()); });
      if (under.length) wrong.push(`${at}, ${width} wide: the box for a thought is on top of ${under.join(', ')}`);
    }
    assert.deepEqual(wrong, []);
  } finally { await b.close(); srv.closeAllConnections(); srv.close(); }
});

test('no code calls an action that was taken out', () => {
  const code = fs.readFileSync(path.join(here, 'app.js'), 'utf8'), called = [...code.matchAll(/\bactions\.(\w+)\(/g)].map(m => m[1]);
  assert.deepEqual(called.filter(n => !new RegExp(`^    (?:[\\w, ]+, )?${n}(?::|,)`, 'm').test(code)), []);
});
