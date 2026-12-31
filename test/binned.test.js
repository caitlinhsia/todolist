const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../logic.js'), B = require('../binned.js'), Sync = require('../sync.js');
const now = new Date(2026, 5, 3, 10).getTime(), DAY = 864e5, copy = x => structuredClone(x);
let n = 0; const id = () => `new${n++}`;

test('what a change takes away is kept, and comes back whole under a new name', () => {
  const s = L.empty(now); L.capture(s, 'essay friday 3pm p1 #school\ntea', now); const was = copy(s), [school] = s.items.filter(i => i.state === 'note'), essay = s.items.find(i => i.text === 'essay');
  essay.remind = now - DAY; Object.assign(was, copy(s)); L.remove(s, essay.id);
  const e = B.taken(was, s, now); assert.deepEqual(B.label(e), { text: 'essay', kind: 'To-do', more: 0 });
  B.back(s, e, id, now + DAY); const i = s.items.find(x => x.text === 'essay');
  assert.notEqual(i.id, essay.id); assert.deepEqual([i.due, i.at, i.pri, i.parent, i.remind], ['2026-06-05', '15:00', 1, school.id, 0]);
  assert.ok(L.clean(JSON.parse(JSON.stringify(s)), now).items.some(x => x.text === 'essay'));
  assert.equal(B.taken(was, was, now), null);
});
test('a list with everything in it comes back together, still joined up', () => {
  const s = L.empty(now); L.capture(s, 'a #trip\nb #trip', now); const trip = s.items.find(i => i.text === 'trip'); trip.list = 'do'; const [a, b] = s.items.filter(i => i.parent); a.links = [{ to: b.id }, { to: 'elsewhere' }];
  const was = copy(s); s.items = []; const e = B.taken(was, s, now); assert.deepEqual(B.label(e), { text: 'trip', kind: 'List', more: 2 });
  B.back(s, e, id, now); const t = s.items.find(i => i.text === 'trip'), x = s.items.find(i => i.text === 'a'), y = s.items.find(i => i.text === 'b');
  assert.equal(x.parent, t.id); assert.deepEqual(x.links, [{ to: y.id }]);
  const alone = L.empty(now); B.back(alone, { at: now, items: [{ ...a }] }, id, now); assert.equal(alone.items[0].parent, '', 'its list has gone');
});
test('gone after 30 days, after Undo, and when there are too many', () => {
  const s = { items: [{ id: 'back' }] }, e = (k, days) => ({ at: now - days * DAY, items: [{ id: k, text: k }] });
  assert.deepEqual(B.tidy([e('old', 31), e('a', 2), e('back', 1), e('b', 1), null, { at: now }], s, now).map(x => x.items[0].id), ['b', 'a']);
  assert.equal(B.tidy(Array.from({ length: 150 }, (_, k) => e('x' + k, k / 100)), s, now).length, 100);
  assert.equal(B.fit(Array.from({ length: 10 }, () => ({ at: now, items: [{ id: 'q', text: 'z'.repeat(5e4) }] }))).length, 3); assert.deepEqual(B.tidy('junk', s, now), []);
});
test('notes, sticky notes and routines are kept too, and nothing empty', () => {
  const was = { items: [], pages: [{ id: 'p', text: '', a: 'Cells\nmore' }, { id: 'e', text: '', a: '' }], stickies: [{ id: 's', text: 'hi' }], routines: [{ id: 'r', text: 'Morning' }] }, e = B.taken(was, { items: [] }, now);
  assert.deepEqual([e.pages.length, e.stickies.length, e.routines.length], [1, 1, 1]); assert.equal(B.label(e).text, 'Cells');
  const s = { items: [] }; B.back(s, e, id, now); assert.equal(s.pages[0].a, 'Cells\nmore'); assert.equal(s.stickies.length, 1);
});
