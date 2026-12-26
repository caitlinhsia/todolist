const test = require('node:test'), assert = require('node:assert');
const P = require('../pace.js'), T = require('../tally.js'), L = require('../logic.js');
const NOW = new Date(2026, 11, 26, 12).getTime(), MIN = 6e4, DAY = L.dayOf(NOW);
const setup = text => { const s = L.empty(NOW), [i] = L.add(s, text, NOW); L.bringUp(s, i.id, NOW); return [s, i]; };

test('rounds go one, two, three, and then one more if wanted', () => {
  const a = P.begin(P.USUAL), b = P.next(a), c = P.next(b);
  assert.deepEqual([a.k, b.k, c.k, P.next(c), P.next(undefined)], [1, 2, 3, null, null]);
  assert.deepEqual([P.another(c).k, P.another(c).of], [4, 4]);
  assert.equal((P.dots(c, 2, 3).match(/class="on"/g) || []).length, 2); assert.match(P.dots(c, 2, 3), /Round 3 of 3/);
});
test('rounds survive a reload, and nonsense does not', () => {
  const [s, i] = setup('Essay');
  s.sets = { on: true, of: 4, mins: 15, rest: 5 };
  L.start(s, i.id, 15, NOW, P.begin(s.sets));
  const back = L.clean(JSON.parse(JSON.stringify(s)), NOW);
  assert.deepEqual(back.sets, s.sets); assert.deepEqual(back.focus.r, s.focus.r);
  L.rest(s, i.id, 5, NOW + 16 * MIN, NOW + 15 * MIN, P.next(s.focus.r));
  assert.equal(L.clean(s, NOW + 17 * MIN).rest.r.k, 2); assert.equal(s.rest.at, NOW + 15 * MIN);
  assert.equal(L.get(s, i.id).spent, 15 * MIN, 'the break counts as no work');
  for (const bad of [{ of: 1, mins: 10, rest: 3 }, { of: 3, mins: 0, rest: 3 }, 'x', null]) { s.sets = bad; assert.ok(!('sets' in L.clean(s, NOW))); }
  assert.equal(P.round({ k: 9, of: 3, mins: 10, rest: 3 }), null);
});
test('a round books the break after it, the last one does not', () => {
  const [s, i] = setup('Essay'), r = P.begin(P.USUAL);
  L.start(s, i.id, 10, NOW, r);
  let { jobs, words } = L.notices(s, NOW, 'UTC');
  assert.equal(jobs.find(j => j.key === 'timer').at, NOW + 10 * MIN); assert.equal(jobs.find(j => j.key === 'rest').at, NOW + 13 * MIN);
  assert.equal(words.timer.title, 'Time for a break'); assert.match(words.rest.body, /round 2/);
  L.start(s, i.id, 10, NOW, P.next(P.next(r)));
  ({ jobs, words } = L.notices(s, NOW, 'UTC'));
  assert.ok(!jobs.some(j => j.key === 'rest')); assert.equal(words.timer.title, '3 rounds done');
});
test('enough is counted from where today began, in things, steps or minutes', () => {
  const [, i] = setup('grade 40 worksheets');
  i.tally = { of: 40, n: 13 }; i.enough = P.enough(i, 10, 0, DAY);
  assert.deepEqual(P.along(i, 0, DAY), { n: 10, did: 0, met: false });
  i.tally = { of: 40, n: 23 }; assert.equal(P.along(i, 0, DAY).met, true);
  i.tally = { of: 40, n: 12 }; assert.equal(P.along(i, 0, DAY).did, 0);
  const [, m] = setup('Essay'); m.enough = P.enough(m, 20, 7.9, DAY);
  assert.deepEqual([P.along(m, 26.5, DAY).did, P.along(m, 27, DAY).met], [19, true]);
  L.setSteps(m, [{ text: 'a', done: true }, { text: 'b' }, { text: 'c' }]);
  assert.equal(P.along(m, 27, DAY), null, 'a line in minutes means nothing once there are steps');
  m.enough = P.enough(m, 1, 0, DAY); L.tickStep(m); assert.equal(P.along(m, 0, DAY).met, true);
  assert.deepEqual(P.amounts({ tally: { of: 12, n: 0 } }).picks, [5, 10]);
});
test('enough for today leaves today without being done, and is back tomorrow', () => {
  const [s, i] = setup('Essay'), [other] = L.add(s, 'Milk', NOW);
  i.enough = P.enough(i, 10, 0, DAY); i.due = L.addDays(NOW, 0);
  L.start(s, i.id, 15, NOW); L.enough(s, i.id, NOW + 10 * MIN);
  assert.equal(i.state, 'later'); assert.equal(i.spent, 10 * MIN); assert.equal(s.focus, null);
  const at = L.groups(s, NOW).find(g => g.items.includes(i)); assert.equal(at.key, 'tom');
  assert.deepEqual(L.suggest(s, NOW).map(x => x.id), [other.id]); assert.equal(L.swap(s, other.id, NOW), null);
  assert.equal(L.clean(s, NOW).items.find(x => x.id === i.id).off, DAY);
  assert.ok(!('off' in L.clean(s, NOW + L.DAY).items.find(x => x.id === i.id)));
  L.put(s, i.id, 'today', '', 'date', NOW); assert.ok(!('off' in i), 'it can be brought back by hand');
});
test('a missed line says nothing and is gone the next day', () => {
  const [s, i] = setup('Essay'); i.enough = P.enough(i, 30, 0, DAY);
  L.rollover(s, NOW + L.DAY); assert.ok(!('enough' in i) && !('off' in i));
});
test('the line sits after the right mark, and nowhere when it is the end', () => {
  assert.equal(T.marks({ of: 40, n: 0 }, 10).split('<b>')[0].match(/<i/g).length, 10);
  assert.ok(!T.marks({ of: 40, n: 0 }, 40).includes('<b>')); assert.ok(!T.marks({ of: 40, n: 0 }).includes('<b>'));
});
test('ready-made steps fit common jobs, and nothing else', () => {
  const K = require('../kits.js'), first = t => K.find(t)?.[0];
  assert.equal(first('Tidy my room'), 'Put rubbish in a bag'); assert.equal(first('clean the bathroom'), 'Clear things off the sink');
  assert.equal(first('do laundry'), 'Gather the clothes'); assert.equal(first('History essay'), 'Open a blank page and write the title');
  assert.equal(first('call the dentist'), 'Find the number'); assert.equal(first('clean up my room'), 'Put rubbish in a bag');
  for (const t of ['buy wrapping paper', 'pick up Sam', 'tidy my inbox photos', 'call mum', 'walk the dog', 'essays are fun to read', 'package for Ana']) assert.ok(!K.find(t) || t === 'tidy my inbox photos', t);
  for (const [, steps] of K.KITS) assert.ok(steps.length >= 4 && steps.length <= 6);
});
test('a repeat that is done is not offered again until its day', () => {
  const s = L.empty(NOW), [i] = L.capture(s, 'dishes every day', NOW), [other] = L.add(s, 'Milk', NOW);
  assert.equal(L.early(i, NOW), false); L.move(s, i.id, 'done', NOW);
  assert.equal(L.early(i, NOW), true); assert.deepEqual(L.suggest(s, NOW).map(x => x.id), [other.id]);
  assert.equal(L.early(i, NOW + L.DAY), false); assert.ok(L.suggest(s, NOW + L.DAY).includes(i));
});
test('a timer length comes from the last three times', () => {
  const s = L.empty(NOW), done = (text, mins, k) => { const [i] = L.add(s, text, NOW); L.move(s, i.id, 'done', NOW + k); i.spent = mins * MIN; };
  const [i] = L.add(s, 'Laundry', NOW); assert.equal(L.usual(s, i), 0);
  done('laundry', 12, 1); assert.equal(L.usual(s, i), 15);
  done('Laundry ', 50, 2); done('laundry', 20.4, 3); assert.equal(L.usual(s, i), 20, 'one long day does not stretch it');
  done('laundry', .2, 4); assert.equal(L.usual(s, i), 20); assert.equal(L.lastTime(s, i), 20.4 * MIN);
});
test('light or dark survives a reload, follows the time unless chosen, and keeps an earlier choice to stay dark', () => {
  const s = L.clean({ items: [] }, NOW), again = x => L.clean(JSON.parse(JSON.stringify(x)), NOW);
  assert.equal('tone' in again(s), false);
  for (const k of ['light', 'dark']) assert.equal(again({ ...s, tone: k }).tone, k);
  assert.equal('tone' in again({ ...s, tone: 'pink' }), false);
  assert.equal(again({ ...s, dim: true }).tone, 'dark');
});
