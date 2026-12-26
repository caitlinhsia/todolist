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
test('check-ins follow up until the thing is started', () => {
  const s = setup('essay'), i = s.items[0], t = at(1), m = 6e4;
  i.remind = t + 5 * m; i.follow = true; i.step = 'open the doc';
  const n = L.notices(s, t);
  assert.deepEqual(n.jobs, [{ key: 'i-' + i.id, at: t + 5 * m }, { key: 'f1-' + i.id, at: t + 15 * m }, { key: 'f2-' + i.id, at: t + 30 * m }]);
  assert.match(n.words['f1-' + i.id].body, /procrastinating.*open the doc/);
  s.blunt = false;
  assert.doesNotMatch(L.notices(s, t).words['f1-' + i.id].body, /procrastinating/);
  assert.deepEqual(L.notices(s, t + 16 * m).jobs.map(j => j.key), ['f2-' + i.id]);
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

test('a repeat on certain days starts on one of them, unless a date was picked', () => {
  const now = new Date(2026, 11, 26, 12).getTime(), s = L.empty(now), week = { n: 1, unit: 'week', days: [1, 2, 3, 4, 5] }, [a, b, c] = L.capture(s, 'a\nb\nc tue', now);
  L.plan(a, { repeat: week }, now); assert.equal(a.due, '2026-12-28');
  L.plan(b, { repeat: week, due: '2026-12-27' }, now); assert.equal(b.due, '2026-12-27');
  L.plan(c, { repeat: week }, now); assert.equal(c.due, '2026-12-29');
});
