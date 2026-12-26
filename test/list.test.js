const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js');
const at = (d, h = 10) => new Date(2026, 5, d, h).getTime(); // 3 June 2026 is a Wednesday
const make = (...t) => { const s = L.empty(at(3)); L.capture(s, t.join('\n'), at(3)); return s; };
const by = (s, t) => s.items.find(i => i.text === t);

test('typing a line sets its date, time, priority and repeat', () => {
  const s = make('math hw tmr 5pm p1', '- gym every tue', 'plain'), [a, b, c] = s.items;
  assert.deepEqual([a.text, a.due, a.at, a.pri], ['math hw', '2026-06-04', '17:00', 1]);
  assert.deepEqual([b.text, b.due, b.repeat.days], ['gym', '2026-06-09', [2]]);
  assert.deepEqual([c.text, c.due, c.pri, c.repeat], ['plain', '', 0, null]);
  assert.equal(new Date(L.moment(a)).getHours(), 17);
});
test('what is chosen by hand wins, and "no date" leaves the words alone', () => {
  const s = L.empty(at(3));
  L.capture(s, 'essay tmr', at(3), { due: '2026-06-20', pri: 2 });
  L.capture(s, 'read tomorrow never dies', at(3), { due: '' });
  assert.deepEqual(s.items.map(i => [i.text, i.due, i.pri]), [['essay', '2026-06-20', 2], ['read tomorrow never dies', '', 0]]);
});
test('a repeat without a date starts today, and losing the date ends it', () => {
  const s = make('bins'), i = s.items[0];
  L.plan(i, { repeat: { n: 1, unit: 'week', days: [] } }, at(3));
  assert.equal(i.due, '2026-06-03');
  L.plan(i, { due: '' }, at(3));
  assert.equal(i.repeat, null);
});
test('finishing a repeating thing records it and moves it on', () => {
  const s = make('gym every day 6pm'), i = s.items[0];
  i.remind = L.moment(i); i.spent = 5;
  L.move(s, i.id, 'done', at(3, 19));
  assert.deepEqual([i.state, i.due, i.spent, i.remind], ['later', '2026-06-04', 0, L.moment(i)]);
  const [copy] = L.inState(s, 'done');
  assert.deepEqual([copy.text, copy.repeat, copy.spent, copy.doneAt], ['gym', null, 5, at(3, 19)]);
  assert.notEqual(copy.id, i.id);
});
test('finishing a repeating thing mid-timer stops the timer', () => {
  const s = make('gym every day'), i = s.items[0];
  L.bringUp(s, i.id, at(3)); L.start(s, i.id, 10, at(3));
  L.move(s, i.id, 'done', at(3) + 6e4);
  assert.equal(s.focus, null);
  assert.equal(L.inState(s, 'done')[0].spent, 6e4);
});
test('the list groups by date, with nothing called overdue', () => {
  const s = make('old', 'low today p3', 'high today p1', 'b tmr', 'c mon', 'd june 30', 'e');
  by(s, 'old').due = '2026-05-30';
  assert.deepEqual(L.groups(s, at(3)).map(g => [g.title, g.items.map(i => i.text)]), [
    ['Today', ['high', 'low', 'old']],
    ['Tomorrow', ['b']], ['This week', ['c']], ['Coming up', ['d']], ['Any time', ['e']]]);
  assert.deepEqual(L.groups(s, at(3), 'pri').map(g => g.title), ['High', 'Low', 'No priority']);
});
test('topics come from the words and are reused', () => {
  const s = make('essay #School', 'maths #school', 'milk');
  assert.deepEqual(L.topics(s).map(i => i.text), ['School']);
  assert.deepEqual(L.groups(s, at(3), 'topic').map(g => [g.title, g.items.length]), [['School', 2], ['No topic', 1]]);
});
test('letting a topic go keeps what was under it', () => {
  const s = make('essay #school'), t = L.topics(s)[0];
  L.remove(s, t.id);
  assert.deepEqual(s.items.map(i => [i.text, i.parent]), [['essay', '']]);
});
test('damaged links and new fields are repaired', () => {
  const s = L.clean({ items: [{ id: 'a', text: 'a', parent: 'b' }, { id: 'b', text: 'b', parent: 'a' }, { id: 'c', text: 'c', parent: 'gone', pri: 9, at: '25:00', repeat: { unit: 'week' } }, { id: 'd', text: 'd', parent: 'a' }] }, at(3));
  assert.deepEqual(s.items.map(i => i.parent), ['', 'a', '', 'a']);
  assert.deepEqual([s.items[2].pri, s.items[2].at, s.items[2].repeat], [0, '', null]);
  const again = L.clean(JSON.parse(JSON.stringify(s)), at(3));
  assert.deepEqual(again, s);
});
