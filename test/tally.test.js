const test = require('node:test'), assert = require('node:assert');
const T = require('../tally.js'), L = require('../logic.js');
const NOW = new Date(2026, 11, 26, 12).getTime();

test('finds how many there are to do', () => {
  for (const [text, of, what] of [['grade 40 worksheets', 40, 'worksheets'], ['Read 20 pages', 20, 'pages'], ['40 math worksheets', 40, 'math worksheets'], ['write 12 thank you cards', 12, 'thank you cards'], ['fold 30 shirts, then rest', 30, 'shirts'], ['grade 5 essays', 5, 'essays']])
    assert.deepEqual(T.find(text), { of, what }, text);
});
test('leaves other numbers alone', () => {
  for (const text of ['read for 20 minutes', 'gym at 5', 'chapter 12 questions', 'run 5 miles', 'pay $40 fees', 'dinner for 8 friends', '1 essay', 'essay 3 class', 'buy milk', 'pages 10-20 notes', 'call 2 is less', 'walk 10000 steps', 'room 40 keys', 'week 3 readings', '2 weeks'])
    assert.equal(T.find(text), null, text);
});
test('counting stays between none and all, and never changes a shared copy', () => {
  const i = { tally: { of: 2, n: 0 } }, was = i.tally;
  T.step(i, -1); assert.equal(i.tally.n, 0);
  T.step(i, 1); T.step(i, 1); T.step(i, 1);
  assert.deepEqual(i.tally, { of: 2, n: 2 }); assert.equal(was.n, 0);
  assert.equal(T.words(i.tally), 'All 2 done');
  assert.equal(T.words({ of: 40, n: 13 }), '13 done, 27 to go');
});
test('a count is kept, checked, and starts again with a repeat', () => {
  const s = L.empty(NOW), [i] = L.add(s, 'grade 40 worksheets', NOW);
  i.tally = { of: 40, n: 13 };
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW).items[0].tally, { of: 40, n: 13 });
  for (const bad of [{ of: 1 }, { of: 1e9 }, 'x', { of: 2.5 }]) { i.tally = bad; assert.equal('tally' in L.clean(s, NOW).items[0], false); }
  i.tally = { of: 40, n: 99 }; assert.equal(L.clean(s, NOW).items[0].tally.n, 40);
  Object.assign(i, { tally: { of: 40, n: 40 }, due: '2026-12-26', repeat: { n: 1, unit: 'week', days: [] } });
  L.move(s, i.id, 'done', NOW);
  assert.deepEqual(L.get(s, i.id).tally, { of: 40, n: 0 });
  const copy = s.items.find(x => x.state === 'done');
  assert.equal(copy.tally.n, 40);
  L.move(s, copy.id, 'later', NOW);
  assert.equal(L.get(s, i.id).tally.n, 40);
});
test('a long job starts in pieces by itself, and only when it is one', () => {
  const L = require('../logic.js'), T = require('../tally.js'), K = require('../kits.js'), now = new Date(2026, 5, 1, 10).getTime();
  const go = (text, more) => { const s = L.empty(now), [i] = L.add(s, text, now); Object.assign(i, more); return [L.portioned(i, K.long(i.text)), i, s]; };
  assert.equal(go('grade 40 worksheets')[0], 'tally'); assert.equal(go('read 60 pages')[0], 'tally');
  for (const t of ['buy 12 eggs', 'answer 3 questions', 'do the dishes', 'call the dentist', 'Reply to Sam', 'clean my desk']) assert.equal(go(t)[0], '', t);
  const [how, room, s] = go('clean my whole room'); assert.equal(how, 'steps'); assert.equal(room.step, room.steps[0].text);
  // Not one that's under way, comes round again, or is wanted whole. That's remembered.
  for (const more of [{ spent: 6e4 }, { left: 'the desk' }, { repeat: { n: 1, unit: 'week' } }, { whole: true }]) assert.equal(go('clean my whole room', more)[0], '');
  assert.equal(go('grade 40 worksheets', { whole: true })[0], '');
  room.whole = true; assert.equal(L.clean(s, now).items[0].whole, true); room.whole = 'x'; assert.ok(!('whole' in L.clean(s, now).items[0]));
  // Pages go five at a time, and never past the end.
  assert.deepEqual([['read 60 pages', 60, 0], ['read 62 pages', 62, 60], ['read 12 pages', 12, 0], ['grade 40 worksheets', 40, 0]].map(([text, of, n]) => T.by({ text, tally: { of, n } })), [5, 2, 1, 1]);
});

test('Undo takes off just what the last tap put on, the last few pages included', () => {
  const T = require('../tally.js'), i = { text: 'read 62 pages', tally: { of: 62, n: 55 } }, tap = () => T.step(i, T.by(i)), undo = () => T.step(i, -T.back(i));
  tap(); tap(); assert.equal(i.tally.n, 62); undo(); assert.equal(i.tally.n, 60); undo(); assert.equal(i.tally.n, 55);
});
test('only writing one brings up the steps for writing, and only a room those for a room', () => {
  const K = require('../kits.js');
  for (const t of ['Report lost card to bank', 'Report the broken heater', 'Sign report card', 'Tidy up the budget', 'Submit essay', 'print the lab report']) assert.equal(K.long(t), null, t);
  for (const t of ['history essay', 'write the essay', 'book report', 'finish lab report', 'write my paper', 'tidy up', 'clean my room', 'clean up the house', 'weekly report']) assert.ok(K.long(t), t);
});
test('counts homework that is set as a range', () => {
  for (const [text, of, what] of [['math p. 45 #1-20', 20, 'problems'], ['Math problems 1-12', 12, 'problems'], ['algebra #1-19 odd', 10, 'problems'], ['#2-20 evens', 10, 'problems'], ['questions 5 to 15, show work', 11, 'questions'], ['read pages 45–60', 16, 'pages'], ['apush pg 200-215', 16, 'pages'], ['read ch 3-5', 3, 'chapters']]) assert.deepEqual(T.find(text), { of, what }, text);
  for (const text of ['pages 10-20 notes', '#1-20, 25', 'problems 20-1', 'work 4-9', 'shop 1-20', 'exercises 2.1-2.5', 'grade 9-12 dance', 'step 1-3', 'photosynthesis p 5']) assert.equal(T.find(text), null, text);
  assert.equal(T.by({ text: 'read pages 1-60', tally: { of: 60, n: 0 } }), 5); assert.equal(T.by({ text: 'math pages 40-44 #1-30', tally: { of: 30, n: 0 } }), 1);
});
