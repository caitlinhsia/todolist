const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../logic.js'), B = require('../binned.js'), Sync = require('../sync.js');
const now = new Date(2026, 5, 3, 10).getTime(), DAY = 864e5, copy = x => structuredClone(x);

test('what a change takes away is kept, and comes back whole under the same one', () => {
  const s = L.empty(now); L.capture(s, 'essay friday 3pm p1 #school\ntea', now); const was = copy(s), [school] = s.items.filter(i => i.state === 'note'), essay = s.items.find(i => i.text === 'essay');
  essay.remind = now - DAY; Object.assign(was, copy(s)); L.remove(s, essay.id);
  const e = B.taken(was, s, now); assert.deepEqual(B.label(e), { text: 'essay', kind: 'To-do', more: 0 });
  B.back(s, e, now + DAY); const i = s.items.find(x => x.text === 'essay');
  assert.equal(i.id, essay.id); assert.ok(!s.gone); assert.deepEqual([i.due, i.at, i.pri, i.parent, i.remind], ['2026-06-05', '15:00', 1, school.id, 0]);
  assert.ok(L.clean(JSON.parse(JSON.stringify(s)), now).items.some(x => x.text === 'essay'));
  assert.equal(B.taken(was, was, now), null);
});
test('a list with everything in it comes back together, still joined up', () => {
  const s = L.empty(now); L.capture(s, 'a #trip\nb #trip', now); const trip = s.items.find(i => i.text === 'trip'); trip.list = 'do'; const [a, b] = s.items.filter(i => i.parent); a.links = [{ to: b.id }, { to: 'elsewhere' }];
  const was = copy(s); s.items = []; const e = B.taken(was, s, now); assert.deepEqual(B.label(e), { text: 'trip', kind: 'List', more: 2 });
  { const old = copy(e); delete old.items.find(i => i.text === 'trip').list; old.items.reverse(); assert.deepEqual(B.label(old), { text: 'trip', kind: 'List', more: 2 }); }
  B.back(s, e, now); const t = s.items.find(i => i.text === 'trip'), x = s.items.find(i => i.text === 'a'), y = s.items.find(i => i.text === 'b');
  assert.equal(x.parent, t.id); assert.deepEqual(x.links, [{ to: y.id }]);
  const alone = L.empty(now); B.back(alone, { at: now, items: [{ ...a }] }, now); assert.equal(alone.items[0].parent, '', 'its list has gone');
});
test('gone after 30 days, after Undo, and when there are too many', () => {
  const s = { items: [{ id: 'back' }] }, e = (k, days) => ({ at: now - days * DAY, items: [{ id: k, text: k }] });
  assert.deepEqual(B.tidy([e('old', 31), e('a', 2), e('back', 1), e('b', 1), null, { at: now }], s, now).map(x => x.items[0].id), ['b', 'a']);
  assert.equal(B.tidy(Array.from({ length: 150 }, (_, k) => e('x' + k, k / 100)), s, now).length, 100);
  assert.equal(B.fit(Array.from({ length: 10 }, () => ({ at: now, items: [{ id: 'q', text: 'z'.repeat(1e5) }] }))).length, 4); { const big = { at: now, items: [{ id: 'q', text: 'z'.repeat(6e5) }] }, small = e('c', 1); assert.deepEqual(B.fit([big, small]), [small], 'too big to keep, but the rest stay'); } assert.deepEqual(B.tidy('junk', s, now), []);
});
test('notes, sticky notes and routines are kept too, and nothing empty', () => {
  const was = { items: [], pages: [{ id: 'p', text: '', a: 'Cells\nmore' }, { id: 'e', text: '', a: '' }], stickies: [{ id: 's', text: 'hi' }], routines: [{ id: 'r', text: 'Morning' }] }, e = B.taken(was, { items: [] }, now);
  assert.deepEqual([e.pages.length, e.stickies.length, e.routines.length], [1, 1, 1]); assert.equal(B.label(e).text, 'Cells');
  const s = { items: [] }; B.back(s, e, now); assert.equal(s.pages[0].a, 'Cells\nmore'); assert.equal(s.stickies.length, 1);
});
test('a finished repeat put back on the list is not a deletion', () => {
  const s = L.empty(now); L.capture(s, 'water plants every day', now); const [i] = s.items; L.move(s, i.id, 'done', now); const copy1 = s.items.find(x => x.state === 'done'), was = copy(s);
  assert.ok(copy1.of); L.move(s, copy1.id, 'later', now); assert.equal(s.items.length, 1); assert.equal(B.taken(was, s, now), null);
  const mine = copy(was); L.remove(mine, copy1.id); assert.equal(B.taken(was, mine, now).items.length, 1, 'deleting it by hand is');
});
test('put back, it stays back on every device, and the same Todoist file does not add it twice', () => {
  const T = require('../todoist.js'), projects = [{ name: 'School', secs: [], about: [], tasks: [{ text: 'Essay', date: '', deadline: '', pri: 0, kids: [], notes: [], about: '' }] }], s = L.empty(now);
  T.add(s, projects, now, {}); const book = Sync.note({}, s.items, now), was = copy(s), essay = s.items.find(i => i.text === 'Essay'); L.remove(s, essay.id);
  const after = Sync.note(book, s.items, now + 1, false, s.gone); assert.equal(after[essay.id].item, null);
  B.back(s, B.taken(was, s, now + 1), now + 2); assert.equal(Sync.merge(after, Sync.note(after, s.items, now + 2))[essay.id].item.text, 'Essay');
  T.add(s, projects, now + 3, {}); assert.equal(s.items.filter(i => i.text === 'Essay').length, 1);
});
