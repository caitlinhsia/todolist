const test = require('node:test'), assert = require('node:assert');
const R = require('../routines.js'), L = require('../logic.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 8).getTime(), MIN = 6e4, DAY = 864e5;
const with1 = () => { const s = L.empty(NOW); R.save(s, { id: 'r1', text: 'Morning', steps: R.read('Water\nTeeth 3 min\nBag') }); return s; };

test('steps are read one per line, with a time at the end if there is one', () => {
  assert.deepEqual(R.read('- Get up\n\n2. Brush teeth 3 min\nRead for 10 minutes\n  Shower (5 mins)\nRun 5k\nWait 500 min'),
    [{ text: 'Get up' }, { text: 'Brush teeth', mins: 3 }, { text: 'Read', mins: 10 }, { text: 'Shower', mins: 5 }, { text: 'Run 5k' }, { text: 'Wait 500 min' }]);
  const steps = R.read('a 5 min\nb\n10 min');
  assert.deepEqual(R.read(R.write(steps)), steps);
});
test('a save without routines stays as it was, and a bad one is cleaned', () => {
  const s = L.clean(L.empty(NOW), NOW);
  assert.ok(!('routines' in s) && !('run' in s));
  const bad = L.clean({ items: [], routines: [null, { id: 'a b', text: 'x', steps: [{ text: 'y' }] }, { id: 'ok', text: ' Bed ', steps: [{ text: 'Lights', mins: 9999 }, 4, { text: ' ' }] }, { id: 'none', text: 'z', steps: [] }], run: { id: 'gone', day: L.dayOf(NOW), n: 0 } }, NOW);
  assert.deepEqual(bad.routines, [{ id: 'ok', text: 'Bed', steps: [{ text: 'Lights' }] }]); assert.ok(!('run' in bad));
  assert.deepEqual(L.clean(bad, NOW), bad);
  assert.deepEqual(L.clean({ items: [], routines: [] }, NOW).routines, []);
});
test('one step after another, back again, and the end', () => {
  const s = with1();
  R.start(s, 'r1', L.dayOf(NOW), NOW);
  assert.equal(R.left(s, NOW), null);
  assert.ok(R.go(s, 1, NOW)); assert.equal(R.left(s, NOW + MIN), 2 * MIN); assert.equal(R.left(s, NOW + 9 * MIN), 0);
  R.go(s, -1, NOW); R.go(s, -1, NOW); assert.equal(s.run.n, 0);
  R.go(s, 1, NOW); R.go(s, 1, NOW); assert.equal(R.go(s, 1, NOW), false); assert.ok(!('run' in s));
});
test('left halfway it keeps its place and time today, and forgets by tomorrow', () => {
  let s = with1();
  R.start(s, 'r1', L.dayOf(NOW), NOW); R.go(s, 1, NOW); R.pause(s, NOW + MIN);
  s = L.clean(JSON.parse(JSON.stringify(s)), NOW + 60 * MIN);
  R.resume(s, NOW + 60 * MIN); assert.equal(R.left(s, NOW + 61 * MIN), MIN);
  assert.ok(L.clean(s, new Date(2026, 5, 18, 2).getTime()).run); // the night still counts as today
  assert.ok(!L.clean(s, NOW + DAY).run);
});
test('routines reach the other device, with edits and deletes, and leave the to-dos alone', () => {
  const a = with1(); L.add(a, 'essay', NOW);
  const one = Sync.routines(a, {}, [], NOW), b = Sync.routines(L.empty(NOW), {}, [one.book], NOW + 1);
  assert.deepEqual(b.state.routines, a.routines); assert.equal(b.state.items.length, 0);
  R.save(b.state, { id: 'r1', text: 'Mornings', steps: [{ text: 'Up' }] });
  const two = Sync.routines(b.state, b.book, [one.book], NOW + 2), a2 = Sync.routines(one.state, one.book, [two.book], NOW + 3);
  assert.equal(a2.state.routines[0].text, 'Mornings'); assert.equal(a2.state.items.length, 1);
  R.remove(a2.state, 'r1');
  const gone = Sync.routines(a2.state, a2.book, [two.book], NOW + 4), b2 = Sync.routines(two.state, two.book, [gone.book], NOW + 5);
  assert.deepEqual([gone.state.routines, b2.state.routines], [[], []]);
});
test('deleting two at once counts, but a save that lost them brings them back', () => {
  const s = with1(); R.save(s, { id: 'r2', text: 'Bed', steps: [{ text: 'x' }] });
  const { book } = Sync.routines(s, {}, [], NOW), lost = L.empty(NOW);
  assert.equal(Sync.routines(lost, book, [], NOW + 1).state.routines.length, 2);
  assert.deepEqual(Sync.routines({ ...lost, routines: [] }, book, [], NOW + 1).state.routines, []);
});
test('without routines, syncing adds nothing', () => {
  const s = L.empty(NOW), out = Sync.routines(s, {}, [{}], NOW);
  assert.ok(!('routines' in out.state)); assert.deepEqual(out.book, {});
});
test('a deleted routine under way is forgotten too', () => {
  const s = with1(); R.start(s, 'r1', L.dayOf(NOW), NOW); R.remove(s, 'r1');
  assert.ok(!('run' in s)); assert.deepEqual(s.routines, []);
});
test('every step of the ready-made routines has a picture', () => {
  const { pictureOf } = require('../pictures.js');
  for (const [name, steps] of R.EXAMPLES) { assert.ok(R.read(steps).length > 2, name); for (const x of R.read(steps)) assert.ok(pictureOf(x.text), x.text); }
});
test('offered again around the hour it was last started, once a day, and never as something missed', () => {
  const s = with1(), day = n => L.dayOf(NOW + n * DAY), due = (n, min = 0) => R.due(s, day(n), NOW + n * DAY + min * MIN)?.id;
  assert.equal(due(0), undefined, 'not before it has ever been started');
  R.start(s, 'r1', day(0), NOW); assert.equal(due(0, 30), undefined);
  assert.equal(due(1, 20), 'r1'); assert.equal(due(1, -120), 'r1'); assert.equal(due(1, 121), undefined); assert.equal(due(5), 'r1'); assert.equal(due(14), 'r1'); assert.equal(due(15), undefined);
  const c = L.clean(JSON.parse(JSON.stringify(s)), NOW + DAY); assert.deepEqual(c.ran, s.ran);
  assert.ok(!('ran' in L.clean({ ...s, ran: { r1: { day: 5, at: 'x' }, gone: { day: day(0), at: 5 } } }, NOW)));
  R.remove(s, 'r1'); assert.deepEqual(s.ran, {});
});

test('step times are understood however they are said, and saving again changes nothing', () => {
  const says = { 'Stretch 1 hour': ['Stretch', 60], 'Stretch 1h': ['Stretch', 60], 'Essay 1.5 hours': ['Essay', 90], 'Study 1 hr 30 min': ['Study', 90], 'Study 1h30m': ['Study', 90], 'Read for half an hour': ['Read', 30], 'Nap (an hour)': ['Nap', 60], 'Boil 2-3 min': ['Boil', 3],
    '10 min shower': ['Shower', 10], '15-minute walk': ['Walk', 15], 'half an hour of reading': ['Reading', 30], '5 min: math': ['Math', 5], 'Read for about 20 min': ['Read', 20],
    'Leave 10 min before the bus': ['Leave 10 min before the bus'], '10 min before bed, lights off': ['10 min before bed, lights off'], 'Look up every 20 min': ['Look up every 20 min'], 'Run 4 hours': ['Run 4 hours'], 'Swim 100m': ['Swim 100m'], 'Bus 7:45': ['Bus 7:45'], 'Take 2 pills': ['Take 2 pills'], 'Pages 10-12': ['Pages 10-12'], '0 min thing': ['0 min thing'], '10 min': ['10 min'], 'Lunch': ['Lunch'] };
  for (const [t, [text, mins]] of Object.entries(says)) { const got = R.read(t); assert.deepEqual(got, [{ text, ...(mins && { mins }) }], t); assert.deepEqual(R.read(R.write(got)), got, t); }
  for (const [, steps] of R.EXAMPLES) assert.deepEqual(R.read(R.write(R.read(steps))), R.read(steps));
});
