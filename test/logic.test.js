const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js');
const at = (d, h = 10) => new Date(2026, 5, d, h).getTime();
const setup = (...t) => { const s = L.empty(at(1)); L.add(s, t.join('\n'), at(1)); return s; };

test('a brain dump becomes one thought per line, without bullets', () => {
  const s = setup('- call mum', '', '2. rent', '[ ] bins', '3 eggs');
  assert.deepEqual(s.items.map(i => i.text), ['call mum', 'rent', 'bins', '3 eggs']);
});
test('today holds three', () => {
  const s = setup('a', 'b', 'c', 'd'), ids = s.items.map(i => i.id);
  assert.deepEqual(ids.map(id => L.move(s, id, 'today', at(1))), [true, true, true, false]);
  assert.equal(L.get(s, ids[3]).state, 'inbox');
});
test('unfinished things return to later on a new day and are offered first', () => {
  const s = setup('a', 'b'), a = s.items[0];
  L.move(s, a.id, 'today', at(1));
  assert.equal(L.rollover(s, at(2, 2)), false, '2am is still the same day');
  assert.equal(L.rollover(s, at(2)), true);
  assert.equal(a.state, 'later');
  assert.equal(L.suggest(s, at(2))[0], a);
});
test('a date coming up beats everything else', () => {
  const s = setup('a', 'b', 'c');
  s.items[0].carried = true;
  s.items[1].due = '2026-06-03';
  assert.equal(L.pickForMe(s, at(2)).text, 'b');
  s.items[1].due = '2026-06-20';
  assert.equal(L.pickForMe(s, at(2)).text, 'a');
});
test('later items rest after a month unless they have a date', () => {
  const s = setup('a', 'b');
  s.items.forEach(i => i.state = 'later');
  s.items[1].due = '2026-12-01';
  const now = at(1) + 31 * L.DAY;
  assert.deepEqual(L.suggest(s, now).map(i => i.text), ['b']);
});
test('timer pauses, and never counts more than was set', () => {
  const s = setup('a'), i = s.items[0], t = at(1), m = 6e4;
  L.move(s, i.id, 'today', t);
  L.start(s, i.id, 10, t);
  L.pause(s, t + 4 * m);
  assert.equal(L.left(s.focus, t + 90 * m), 6 * m);
  L.pause(s, t + 90 * m);
  assert.equal(L.left(s.focus, t + 92 * m), 4 * m);
  L.stop(s, t + 900 * m);
  assert.equal(i.spent, 10 * m);
});
test('finishing mid-timer keeps the time and clears the timer', () => {
  const s = setup('a'), i = s.items[0], t = at(1);
  L.move(s, i.id, 'today', t);
  L.start(s, i.id, 10, t);
  L.move(s, i.id, 'done', t + 3 * 6e4);
  assert.equal(s.focus, null);
  assert.equal(i.spent, 3 * 6e4);
});
test('damaged backups are refused or repaired', () => {
  assert.equal(L.clean({ nope: 1 }, at(1)), null);
  const s = L.clean({ items: [null, { text: 'x', state: 'odd', due: '<b>' }, { text: ' ' }], focus: { id: 'gone', total: 5 } }, at(1));
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].state, 'inbox');
  assert.equal(s.items[0].due, '');
  assert.equal(s.focus, null);
});
test('reminders become notices, and stop when the thing is done', () => {
  const s = setup('a', 'b'), [a, b] = s.items, t = at(1);
  a.remind = t + 5000; b.remind = t - 5000; s.nudge = '09:00';
  const n = L.notices(s, t, 'UTC');
  assert.deepEqual(n.jobs, [{ key: 'i-' + a.id, at: t + 5000 }, { key: 'daily', time: '09:00', tz: 'UTC', sig: 'daily 09:00 UTC' }]);
  assert.ok(n.words['i-' + b.id], 'words stay for one that is just arriving');
  assert.equal(L.suggest(s, t)[0], b, 'a missed reminder is offered first');
  L.move(s, a.id, 'done', t);
  assert.equal(L.notices(s, t, 'UTC').jobs.length, 1);
});
test('the timer notice follows pauses', () => {
  const s = setup('a'), i = s.items[0], t = at(1), m = 6e4;
  L.move(s, i.id, 'today', t); L.start(s, i.id, 10, t);
  assert.equal(L.notices(s, t).jobs[0].at, t + 10 * m);
  L.pause(s, t + 4 * m);
  assert.equal(L.notices(s, t + 5 * m).jobs.length, 0);
  L.pause(s, t + 20 * m);
  assert.equal(L.notices(s, t + 20 * m).jobs[0].at, t + 26 * m);
});
test('answering a reminder makes room when today is full', () => {
  const s = setup('a', 'b', 'c', 'd'), t = at(1);
  s.items.slice(0, 3).forEach(i => L.move(s, i.id, 'today', t));
  const d = s.items.find(i => i.text === 'd');
  L.bringUp(s, d.id, t);
  assert.equal(L.inState(s, 'today')[0], d);
  assert.equal(L.inState(s, 'today').length, 3);
});
test('one check-in follows, unless the thing is started', () => {
  const s = setup('essay'), i = s.items[0], t = at(1), m = 6e4;
  i.remind = t + 5 * m; i.follow = true; i.step = 'open the doc';
  const n = L.notices(s, t);
  assert.deepEqual(n.jobs, [{ key: 'i-' + i.id, at: t + 5 * m }, { key: 'f1-' + i.id, at: t + 20 * m }]);
  assert.match(n.words['f1-' + i.id].body, /My last reminder.*open the doc/);
  s.blunt = false;
  assert.doesNotMatch(L.notices(s, t).words['i-' + i.id].body, /Go\./);
  assert.deepEqual(L.notices(s, t + 16 * m).jobs.map(j => j.key), ['f1-' + i.id]);
  assert.equal(L.idOf('f2-' + i.id), i.id);
  L.bringUp(s, i.id, t); L.start(s, i.id, 5, t + 16 * m);
  assert.deepEqual(L.notices(s, t + 16 * m).jobs.map(j => j.key), ['timer']);
});
test('the halfway check is optional, follows pauses, and skips short timers', () => {
  const s = setup('a'), i = s.items[0], t = at(1), m = 6e4, mid = now => L.notices(s, now).jobs.find(j => j.key === 'mid')?.at;
  L.move(s, i.id, 'today', t); L.start(s, i.id, 20, t);
  assert.equal(mid(t), undefined);
  s.midway = true;
  assert.equal(mid(t), t + 10 * m);
  L.pause(s, t + 4 * m);
  assert.equal(mid(t + 5 * m), undefined);
  L.pause(s, t + 30 * m);
  assert.equal(mid(t + 30 * m), t + 36 * m);
  L.start(s, i.id, 5, t);
  assert.equal(mid(t), undefined);
});
test('old saves keep single reminders single', () => {
  const s = L.clean({ items: [{ text: 'x', remind: at(2) }] }, at(1));
  assert.equal(L.notices(s, at(1)).jobs.length, 1);
});
test('putting a thing aside stops its check-ins, but sorting a new thought keeps its time', () => {
  const s = setup('a', 'b', 'c'), [a, b, c] = s.items, t = at(1);
  L.move(s, a.id, 'today', t);
  for (const i of [a, b, c]) { i.remind = t + 5000; i.follow = true; }
  L.move(s, a.id, 'later', t); L.move(s, b.id, 'note', t); L.move(s, c.id, 'later', t);
  assert.deepEqual([a, b, c].map(i => i.remind), [0, 0, t + 5000]);
});

test('scene, stillness and name survive a reload, and nonsense falls back', () => {
  const s = L.empty(Date.now());
  Object.assign(s, { scene: 'peak', still: true, name: 'Hana', ambient: false });
  const kept = L.clean(JSON.parse(JSON.stringify(s)), Date.now());
  assert.deepEqual([kept.scene, kept.still, kept.name, kept.ambient], ['peak', true, 'Hana', false]);
  const odd = L.clean({ ...s, scene: '<b>', name: 7, still: undefined }, Date.now());
  assert.deepEqual([odd.scene, odd.still, odd.name], ['sea', false, '']);
});
test('work reminders start again after a timer, and otherwise stay as they are', () => {
  const s = setup('essay'), i = s.items[0], t = at(1), m = 6e4, job = now => L.notices(s, now, 'UTC').jobs.find(j => j.key === 'work');
  assert.equal(job(t), undefined);
  s.every = 60;
  assert.equal(job(t).sig, job(t + 90 * m).sig, 'nothing to change as time passes');
  assert.equal(L.notices(s, t, 'UTC').words.work.start, false);
  L.move(s, i.id, 'today', t); L.start(s, i.id, 25, t);
  assert.equal(job(t + 5 * m).after, t + 25 * m);
  assert.equal(job(t + 5 * m).sig, job(t + 40 * m).sig);
  assert.equal(L.notices(s, t, 'UTC').words.work.title, 'essay');
  const running = job(t).sig;
  L.stop(s, t + 10 * m);
  assert.notEqual(job(t + 10 * m).sig, running);
  const odd = L.clean({ ...s, every: 7, buzz: 1, from: '99:00', auto: false }, t);
  assert.deepEqual([odd.every, odd.buzz, odd.from, odd.auto], [0, 0, '09:00', false]);
});

test('small steps: the current one moves on, and an old first step is carried over', () => {
  const i = { text: 'essay', step: 'open the doc' };
  L.addSteps(i, '- write a title\n2. one bad sentence\n\n');
  assert.deepEqual(i.steps.map(x => x.text), ['open the doc', 'write a title', 'one bad sentence']);
  assert.equal(L.doNext(i), 'First: open the doc');
  const before = i.steps;
  assert.ok(L.tickStep(i));
  assert.equal(L.doNext(i), 'Next: write a title');
  assert.equal(before[0].done, false, 'the old list is left alone, since copies share it');
  L.addSteps(i, 'find the question', true);
  assert.equal(i.step, 'find the question');
  while (L.tickStep(i));
  assert.equal(i.step, ''); assert.equal(L.doNext(i), '');
  L.setSteps(i, []);
  assert.ok(!('steps' in i));
});
test('steps are cleaned, and absent when unused', () => {
  const t = Date.now(), s = L.clean({ items: [{ id: 'a', text: 'a', step: 'x' }, { id: 'b', text: 'b', step: 'old', steps: [{ text: ' one ', done: 1 }, null, { text: '' }, { text: 5 }, { text: 'two' }] }, { id: 'c', text: 'c', steps: 'no' }] }, t);
  assert.ok(!('steps' in s.items[0]) && !('steps' in s.items[2])); assert.equal(s.items[0].step, 'x');
  assert.deepEqual(s.items[1].steps, [{ text: 'one', done: true }, { text: 'two', done: false }]);
  assert.equal(s.items[1].step, 'two');
  assert.deepEqual(L.clean(s, t).items, s.items);
});
test('a repeating thing starts its steps afresh, and undoing it brings the ticks back', () => {
  const t = Date.now(), s = L.empty(t), [i] = L.capture(s, 'laundry', t, { due: L.addDays(t, 0), repeat: { n: 1, unit: 'day' } }, {});
  L.addSteps(i, 'gather\nwash'); L.tickStep(i);
  L.move(s, i.id, 'done', t);
  assert.deepEqual(i.steps.map(x => x.done), [false, false]); assert.equal(i.step, 'gather');
  const copy = s.items.find(x => x.state === 'done');
  assert.deepEqual(copy.steps.map(x => x.done), [true, false]);
  L.move(s, copy.id, 'later', t);
  assert.deepEqual(i.steps.map(x => x.done), [true, false]);
});
test('a timer can be any length up to three hours, and the last custom one is kept', () => {
  const now = Date.now(), mins = m => L.clean({ ...L.empty(now), mins: m, custom: m }, now);
  assert.equal(mins(180).mins, 180);
  assert.equal(mins(500).mins, 180);
  assert.equal(mins(37.4).custom, 37);
  assert.equal(L.clean({ ...L.empty(now), custom: 'x' }, now).custom, 0);
  const s = { ...L.empty(now), midway: true };
  const [i] = L.add(s, 'Essay', now);
  L.start(s, i.id, 180, now);
  assert.equal(L.left(s.focus, now + 90 * 6e4), 90 * 6e4);
  const { jobs } = L.notices(s, now, 'UTC');
  assert.equal(jobs.find(j => j.key === 'timer').at, now + 180 * 6e4);
  assert.ok(jobs.some(j => j.at === now + 90 * 6e4));
});
test('a break stops the timer, is remembered for a while, and calls back', () => {
  const now = Date.now(), s = L.empty(now), [i] = L.add(s, 'Essay', now);
  L.bringUp(s, i.id, now); L.start(s, i.id, 15, now);
  L.rest(s, i.id, 5, now + 6e4);
  assert.equal(s.focus, null); assert.deepEqual(s.rest, { id: i.id, at: now + 6e4, total: 5 * 6e4 });
  assert.deepEqual(L.clean(s, now + 2 * 6e4).rest, s.rest);
  const { jobs, words } = L.notices(s, now + 2 * 6e4, 'UTC');
  assert.equal(jobs.find(j => j.key === 'rest').at, now + 6 * 6e4); assert.match(words.rest.body, /Essay/);
  assert.ok(!('rest' in L.clean(s, now + 70 * 6e4)), 'forgotten after an hour');
  assert.ok(!('rest' in L.clean({ ...s, rest: { id: 'x', at: 'a', total: 5 } }, now)));
  L.start(s, i.id, 15, now); assert.ok(!('rest' in s));
});
test('a length typed with something is kept, and survives saving', () => {
  const now = Date.now(), s = L.empty(now), [a, b] = L.capture(s, 'read for 20 min\nmilk', now);
  assert.deepEqual([a.text, a.est, 'est' in b], ['read', 20, false]);
  const kept = L.clean(JSON.parse(JSON.stringify(s)), now); assert.deepEqual(kept.items.map(i => i.est), [20, undefined]);
  assert.ok(!('est' in L.clean({ ...s, items: [{ ...a, est: 9999 }] }, now).items[0]));
  assert.equal(L.capture(s, 'nap for 20 min', now, { est: 0 })[0].text, 'nap for 20 min');
});

/* Reminders that must not get lost */
const ring = (s, now) => L.notices(s, now, 'UTC').jobs.filter(j => /^[in]/.test(j.key)).map(j => j.at);
test('every kind of notification the app asks for is one the server knows', () => {
  const known = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'api', 'remind.mjs'), 'utf8').match(/\/(\^\(daily.*?\$)\//)[1], t = at(1), m = 6e4;
  const s = setup('a', 'b'), [a, b] = s.items; Object.assign(s, { every: 60, nudge: '09:00', midway: true });
  L.plan(b, { due: L.addDays(t, 0), at: '23:00', repeat: { n: 1, unit: 'day' } }, t); b.remind = L.moment(b); b.follow = true;
  L.bringUp(s, a.id, t); L.start(s, a.id, 20, t);
  const keys = L.notices(s, t, 'UTC').jobs.map(j => j.key);
  L.rest(s, a.id, 5, t + m); keys.push(...L.notices(s, t + m, 'UTC').jobs.map(j => j.key));
  for (const kind of ['timer', 'mid', 'rest', 'daily', 'work', 'i-', 'f1-', 'n']) assert.ok(keys.some(k => k.startsWith(kind)), kind);
  for (const k of keys) assert.match(k, new RegExp(known));
});
test('a repeat left unticked still reminds on the days after', () => {
  const s = setup('pills'), i = s.items[0], t = new Date(2026, 5, 1, 8).getTime(), day = n => new Date(2026, 5, n, 9).getTime();
  L.plan(i, { due: '2026-06-01', at: '09:00', repeat: { n: 1, unit: 'day' } }, t); i.remind = day(1);
  assert.deepEqual(ring(s, t).sort(), [1, 2, 3, 4, 5, 6, 7, 8].map(day));
  assert.deepEqual(ring(s, day(3) - 6e4), [3, 4, 5, 6, 7, 8, 9].map(day), 'two days on, still on the first one');
  const keys = L.notices(s, t).jobs.map(j => j.key);
  assert.equal(new Set(keys).size, keys.length); assert.ok(keys.every(k => L.idOf(k) === i.id));
  L.move(s, i.id, 'done', t);
  assert.deepEqual(ring(s, t).sort(), [2, 3, 4, 5, 6, 7, 8, 9].map(day), 'done early: not today');
  i.remind = 0; delete i.again;
  assert.deepEqual(ring(s, t), [], 'switched off is off');
});
test('repeats: the day before, rare ones, check-ins, and a year without a tick', () => {
  const t = new Date(2026, 5, 1, 8).getTime(), s = setup('bins', 'rent'), [a, b] = s.items;
  L.plan(a, { due: '2026-06-02', repeat: { n: 1, unit: 'week' } }, t); a.remind = new Date(2026, 5, 1, 20).getTime(); a.follow = true;
  const later = new Date(2026, 5, 3).getTime();
  assert.deepEqual(ring(s, later), [new Date(2026, 5, 8, 20).getTime(), new Date(2026, 5, 15, 20).getTime()]);
  assert.deepEqual(L.notices(s, later).jobs.filter(j => /^f/.test(j.key)).map(j => j.at - new Date(2026, 5, 8, 20)), [9e5]);
  L.plan(b, { due: '2026-06-30', at: '10:00', repeat: { n: 1, unit: 'month' } }, t); b.remind = L.moment(b); a.remind = 0; delete a.again;
  assert.deepEqual(ring(s, t).length, 2);
  assert.equal(ring(s, new Date(2027, 5, 1).getTime())[0], new Date(2027, 5, 30, 10).getTime());
});
test('starting early leaves a reminder for another day, and one that comes up during the timer stays quiet', () => {
  const s = setup('essay'), i = s.items[0], t = at(1), m = 6e4;
  i.remind = t + 2 * L.DAY; i.follow = true;
  L.bringUp(s, i.id, t); L.start(s, i.id, 15, t); L.stop(s, t + 5 * m);
  assert.equal(i.remind, t + 2 * L.DAY);
  L.move(s, i.id, 'later', t); assert.equal(i.remind, t + 2 * L.DAY, 'not today, but still then');
  i.remind = t + 90 * m; L.bringUp(s, i.id, t); L.start(s, i.id, 45, t); s.focus.total = 100 * m;
  assert.deepEqual(L.notices(s, t).jobs.map(j => j.key), ['timer']);
  L.stop(s, t + 95 * m); assert.equal(i.remind, 0, 'it was being worked on, so no check-ins after');
});
test('putting off a repeat for today keeps its next reminders', () => {
  const s = setup('gym'), i = s.items[0], t = new Date(2026, 5, 1, 8).getTime();
  L.plan(i, { due: '2026-06-01', at: '09:00', repeat: { n: 1, unit: 'day' } }, t); i.remind = L.moment(i); i.follow = true;
  L.move(s, i.id, 'today', t); L.move(s, i.id, 'later', t);
  assert.equal(ring(s, t)[0], new Date(2026, 5, 2, 9).getTime());
});
test('two tabs: what each one changed is kept, and what either deleted stays gone', () => {
  const copy = x => JSON.parse(JSON.stringify(x)), t = at(1), base = setup('a', 'b', 'c', 'd'), one = copy(base), two = copy(base);
  L.add(one, 'from one', t); one.items[0].text = 'a!'; L.remove(one, base.items[1].id); one.scene = 'peak';
  L.add(two, 'from two', t); two.items[2].text = 'c!'; L.remove(two, base.items[3].id); two.name = 'Hana';
  const out = L.join(copy(base), one, two);
  assert.deepEqual(out.items.map(i => i.text).sort(), ['a!', 'c!', 'from one', 'from two']);
  assert.deepEqual([out.scene, out.name], ['peak', 'Hana']);
  assert.deepEqual(L.join(copy(base), one, copy(base)), one, 'a tab that did nothing takes it all');
  const note = id => ({ id, text: id, tab: 'home' }), stuck = L.join(copy(base), { ...copy(base), stickies: [note('n1')] }, { ...copy(base), stickies: [note('n2')] }).stickies;
  assert.deepEqual(stuck.map(n => n.id).sort(), ['n1', 'n2'], 'sticky notes and routines too');
  const both = copy(base); both.items[0].text = 'mine'; assert.equal(L.join(copy(base), one, both).items[0].text, 'mine');
});
test('time spent counts the timer that is going, and a repeat remembers its last time', () => {
  const now = new Date(2026, 5, 17, 12).getTime(), s = L.empty(now), [i] = L.capture(s, 'dishes every day', now), min = 6e4;
  assert.equal(L.lastTime(s, i), 0);
  L.bringUp(s, i.id, now); L.start(s, i.id, 15, now);
  assert.equal(L.spentOn(s, i, now + 12 * min), 12 * min);
  L.move(s, i.id, 'done', now + 12 * min);
  assert.equal(L.spentOn(s, i, now + 13 * min), 0); assert.equal(L.lastTime(s, i), 12 * min);
  L.move(s, i.id, 'done', now + 13 * min); // finished without the timer: the time before still stands
  assert.equal(L.lastTime(s, i), 12 * min);
  const [once] = L.capture(s, 'letter', now); assert.equal(L.lastTime(s, once), 0);
});
test('something to swap to is ready now, and chores come first', () => {
  const now = new Date(2026, 5, 17, 12).getTime(), s = L.empty(now), [a] = L.capture(s, 'tax form today', now);
  assert.equal(L.swap(s, a.id, now), null);
  L.capture(s, 'party next fri', now); assert.equal(L.swap(s, a.id, now), null, 'not something for later');
  const [b] = L.capture(s, 'read', now); assert.equal(L.swap(s, a.id, now), b);
  const [c] = L.capture(s, 'dishes every day', now); c.due = L.addDays(now, 0); assert.equal(L.swap(s, a.id, now), c);
});
test('what is stored leaves out the empty parts, and nothing is lost by it', () => {
  const t = at(1), s = setup('a', 'b', 'c'), [a, b, c] = s.items;
  L.plan(a, { due: '2026-06-02', at: '09:00', pri: 1, repeat: { n: 1, unit: 'week' } }, t); a.remind = L.moment(a); a.follow = true; b.parent = c.id;
  L.move(s, a.id, 'done', t); L.move(s, b.id, 'done', t); b.doneAt = 0; c.step = 'x';
  const full = L.clean(JSON.parse(JSON.stringify(s)), t), text = JSON.stringify(L.packed(full));
  assert.deepEqual(L.clean(JSON.parse(text), t + 5), { ...full, seen: full.seen });
  assert.ok(text.length < JSON.stringify(full).length * .8);
  for (const i of full.items) assert.equal(JSON.stringify(L.fill(L.slim(i))), JSON.stringify(i), 'in the same order too');
});

test('Done and Later from a notification', () => {
  const nine = new Date(2026, 5, 15, 9).getTime(), min = 6e4, day = n => new Date(2026, 5, 15 + n, 9).getTime();
  const made = more => { const s = L.empty(nine - 36e5), [i] = L.add(s, 'Pills', nine - 36e5); Object.assign(i, { remind: nine, ...more }); return [s, i]; };
  const press = (i, act, more) => ({ key: 'i-' + i.id, act, at: nine, on: nine + min, to: nine + 11 * min, ...more });
  const [s, i] = made({ due: '2026-06-15', repeat: { n: 1, unit: 'day' } });
  assert.ok(L.pressed(s, press(i, 'later'))); assert.equal(i.remind, nine + 11 * min);
  const kept = L.clean(JSON.parse(JSON.stringify(s)), nine); assert.deepEqual(kept.items[0].late, i.late);
  assert.ok(L.notices(s, nine + 2 * min).jobs.some(j => j.at === day(1)), 'the next dates keep the usual time');
  assert.ok(L.pressed(s, press(i, 'done', { at: i.remind, on: i.remind + min })));
  assert.deepEqual([i.due, i.remind, s.items.filter(x => x.state === 'done').length], ['2026-06-16', day(1), 1]);
  // Pressed for one that has already moved on: tomorrow's is left alone.
  assert.equal(L.pressed(s, press(i, 'done')), false); assert.equal(L.pressed(s, press(i, 'later')), false); assert.equal(i.remind, day(1));
  const [o, k] = made(); assert.ok(L.pressed(o, press(k, 'done'))); assert.deepEqual([k.state, k.doneAt], ['done', nine + min]); assert.equal(L.pressed(o, press(k, 'done')), false);
});
test('a repeat on certain days starts on one of them, unless a date was picked', () => {
  const now = new Date(2026, 11, 26, 12).getTime(), s = L.empty(now), week = { n: 1, unit: 'week', days: [1, 2, 3, 4, 5] }, [a, b, c] = L.capture(s, 'a\nb\nc tue', now);
  L.plan(a, { repeat: week }, now); assert.equal(a.due, '2026-12-28');
  L.plan(b, { repeat: week, due: '2026-12-27' }, now); assert.equal(b.due, '2026-12-27');
  L.plan(c, { repeat: week }, now); assert.equal(c.due, '2026-12-29');
});
test('time on a timer counts for the day it was spent on, even if the app is next opened the day after', () => {
  const night = new Date(2026, 5, 17, 22).getTime(), morning = night + 11 * 36e5, day = L.dayOf(night);
  for (const paused of [false, true]) {
    const s = L.empty(night), [i] = L.add(s, 'essay', night); L.move(s, i.id, 'today', night); L.start(s, i.id, 25, night);
    if (paused) L.pause(s, night + 25 * 6e4);
    assert.ok(L.rollover(s, morning));
    assert.deepEqual(L.get(s, i.id).days, { [day]: 25 * 6e4 }); assert.equal(s.focus, null);
  }
});
test('a break nobody came back from is over by the next day', () => {
  const night = new Date(2026, 5, 17, 22).getTime(), s = L.empty(night); s.rest = { id: '', at: night, total: 3e5 };
  L.rollover(s, night + 11 * 36e5); assert.equal(s.rest, undefined);
});

test('reminders at the same minute arrive as one, and the rest speak up if the first is finished', () => {
  const s = setup('worksheet', 'call the bank', 'form', 'milk', 'bread'), [w, b, f, m, x] = s.items, t = at(1), nine = t + 36e5;
  for (const i of s.items) { i.remind = nine; i.follow = i !== b; } b.due = L.ymd(new Date(nine)); b.at = '10:00'; x.remind = nine + 12e4; w.remind = nine + 5000;
  const n = L.notices(s, t); assert.deepEqual(n.jobs.filter(j => j.at < nine + 6e4).map(j => j.key), ['i-' + b.id]);
  assert.equal(n.words['i-' + b.id].title, 'call the bank, and 3 more'); assert.match(n.words['i-' + b.id].body, /Then: worksheet, form, milk\.$/);
  assert.ok(n.jobs.some(j => j.key === 'i-' + x.id), 'another minute is another reminder');
  f.pri = 1; assert.equal(L.notices(s, t).words['i-' + f.id].title, 'form, and 3 more'); f.pri = 0;
  L.move(s, b.id, 'done', t); assert.equal(L.notices(s, t).words['i-' + w.id].title, 'worksheet, and 2 more');
  assert.equal(L.notices(s, t, '', true).jobs.filter(j => /^i/.test(j.key)).length, 4);
});
test('nudges through the day stop when nothing is left to do', () => {
  const s = setup('essay'), t = at(1), has = () => L.notices(s, t, 'UTC').jobs.some(j => j.key === 'work'); s.every = 60;
  assert.ok(has()); L.move(s, s.items[0].id, 'done', t); assert.ok(!has());
});

test('joining never mixes a check-in with another reminder, or one to come with one that has rung', () => {
  const s = setup('a', 'b', 'c'), [a, b, c] = s.items, t = at(1), nine = t + 36e5, keys = now => L.notices(s, now).jobs.map(j => j.key).sort();
  a.remind = c.remind = nine; a.follow = c.follow = true; b.remind = nine + 15 * 6e4;
  assert.deepEqual(keys(t), ['f1-' + a.id, 'i-' + a.id, 'i-' + b.id].sort());
  const w = L.notices(s, t).words['f1-' + a.id]; assert.equal(w.next.key, 'f1-' + c.id); assert.equal(w.next.title, 'c'); assert.equal(w.alone.title, 'a');
  a.follow = c.follow = false; a.remind = nine + 5000; c.remind = nine + 4e4; assert.ok(keys(nine + 2e4).includes('i-' + c.id));
});
test('nudges through the day stay booked while what is left only rests until tomorrow', () => {
  const s = setup('essay'), t = at(1); s.every = 60; s.items[0].off = L.dayOf(t); assert.ok(L.notices(s, t, 'UTC').jobs.some(j => j.key === 'work'));
});

test('a repeat that ends: its last one is an ordinary to-do, and nothing comes after', () => {
  const day = (n, h = 12) => new Date(2027, 0, n, h).getTime(), start = () => { const s = L.empty(day(5)), [i] = L.capture(s, 'lab every tues 3pm until jan 20', day(5)); return { s, i }; };
  let { s, i } = start(); assert.deepEqual([i.due, i.repeat.end], ['2027-01-05', '2027-01-20']);
  assert.equal(L.clean(JSON.parse(JSON.stringify(s)), day(5)).items[0].repeat.end, '2027-01-20');
  i.remind = L.moment(i); assert.deepEqual(L.notices(s, day(5), 'x').jobs.map(j => new Date(j.at).getDate()).sort((a, b) => a - b), [5, 12, 19]);
  L.move(s, i.id, 'done', day(5, 16)); assert.deepEqual([i.due, !!i.repeat], ['2027-01-12', true]);
  L.move(s, i.id, 'done', day(12, 16)); assert.deepEqual([i.due, i.repeat, i.state], ['2027-01-19', null, 'later']);
  L.move(s, i.id, 'done', day(19, 16)); assert.equal(i.state, 'done'); assert.equal(s.items.filter(x => x.state !== 'done').length, 0); assert.equal(s.items.length, 3);
  ({ s, i } = start()); L.move(s, i.id, 'done', day(25)); assert.deepEqual([i.state, s.items.length], ['done', 1], 'finished late, after its end');
  ({ s, i } = start()); L.skip(s, i.id, day(5)); L.skip(s, i.id, day(12)); assert.deepEqual([i.due, i.repeat], ['2027-01-19', null]);
  ({ s, i } = start()); L.toDay(s, i.id, '2027-01-22', day(5)); assert.equal(L.clean(JSON.parse(JSON.stringify(s)), day(5)).items[0].repeat.end, '2027-01-20', 'one moved past the end leaves the rest');
  ({ s, i } = start()); L.rollover(s, day(28)); assert.ok(i.due <= '2027-01-20', i.due);
});

test('picking for you stays with today until it’s done, and never picks what’s up already', () => {
  const now = new Date(2026, 11, 28, 15).getTime(), s = L.empty(now);
  for (const x of ['quiz today', 'essay today', 'dentist tomorrow 2pm', 'pay rent fri']) L.capture(s, x, now);
  let up = '', seen = new Set();
  for (let k = 0; k < 20; k++) { const i = L.pickForMe(s, now + k, Math.random, up); assert.ok(['quiz', 'essay'].includes(i.text), i.text); assert.notEqual(i.id, up); L.bringUp(s, i.id, now + k, true); up = i.id; seen.add(i.text); }
  assert.equal(seen.size, 2);
  for (const i of s.items.filter(i => i.state === 'today')) L.move(s, i.id, 'done', now);
  for (let k = 0; k < 20; k++) assert.equal(L.pickForMe(s, now).text, 'pay rent', 'then what’s next, but not an appointment that can’t be started yet');
  L.move(s, s.items.find(i => i.text === 'pay rent').id, 'done', now); assert.equal(L.pickForMe(s, now).text, 'dentist', 'unless that is all there is');
});

const W = require('../when.js');
test('a to-do for every first Monday comes round, and one can be moved on its own', () => {
  const at = (y, m, d) => new Date(y, m, d, 12).getTime(), s = L.empty(at(2026, 11, 28)); L.add(s, 'Club', at(2026, 11, 28)); const i = s.items.find(x => x.text === 'Club'); L.plan(i, { due: '2027-01-04' }, at(2026, 11, 28));
  i.repeat = W.repeat({ n: 1, unit: 'month', days: [1], which: 1 }, i.due); const open = () => s.items.filter(x => x.text === 'Club' && x.state !== 'done');
  L.move(s, i.id, 'done', at(2027, 0, 4)); assert.equal(open().length, 1); assert.equal(open()[0].due, '2027-02-01'); assert.equal(open()[0].repeat.which, 1);
  const back = L.clean(JSON.parse(JSON.stringify(s)), at(2027, 0, 5)); assert.equal(back.items.find(x => x.due === '2027-02-01').repeat.which, 1);
  L.plan(open()[0], { due: '2027-02-02' }, at(2027, 0, 5)); L.move(s, open()[0].id, 'done', at(2027, 1, 2)); assert.equal(open()[0].due, '2027-03-01');
});
