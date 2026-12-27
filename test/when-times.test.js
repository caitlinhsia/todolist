// Two times in one line, and a short year.
const test = require('node:test'), assert = require('node:assert'), W = require('../when.js');
const at = h => new Date(2026, 11, 27, h).getTime(), read = (t, h = 7) => { const r = W.parse(t, at(h)); return [r.text, r.due, r.at]; };
test('two times: the words keep both, and it’s set for the first still to come', () => {
  assert.deepEqual(read('take pill 8am and 8pm'), ['take pill 8am and 8pm', '2026-12-27', '08:00']);
  assert.deepEqual(read('take pill 8am and 8pm', 14), ['take pill 8am and 8pm', '2026-12-27', '20:00']);
  assert.deepEqual(read('take pill 8am and 8pm', 21), ['take pill 8am and 8pm', '2026-12-28', '08:00']);
  assert.deepEqual(read('take pill tomorrow 8am & 8:30pm', 14), ['take pill 8am & 8:30pm', '2026-12-28', '08:00']);
  assert.deepEqual(read('essay 3pm'), ['essay', '2026-12-27', '15:00']); assert.deepEqual(read('gym 5pm-6pm'), ['gym 5pm-6pm', '2026-12-27', '17:00']);
});
test('a year can be two figures', () => assert.deepEqual(read('pay sam on 1/2/27'), ['pay sam', '2027-01-02', '']));
test('short times, a day gone by, and today beside “in an hour”', () => {
  assert.deepEqual(read('gym 6p tmr'), ['gym', '2026-12-28', '18:00']); assert.deepEqual(read('tmr gym 7:30a'), ['gym', '2026-12-28', '07:30']);
  assert.deepEqual(read('buy a 6p stamp'), ['buy a 6p stamp', '', '']); assert.deepEqual(read('essay due yesterday'), ['essay', '2026-12-26', '']);
  assert.deepEqual(read('call today in 1 hour'), ['call', '2026-12-27', '08:00']); assert.deepEqual(read('watch yesterday'), ['watch yesterday', '', '']);
});
test('two days: every week where that’s clear, and otherwise the first of them, with the words kept', () => {
  const r = W.parse('run mon and wed', at(7)); assert.deepEqual([r.text, r.due, W.repeatText(r.repeat)], ['run', '2026-12-28', 'Every Mon, Wed']);
  const f = W.parse('party fri and sat', at(7)); assert.deepEqual([f.text, f.due, f.repeat], ['party fri and sat', '2027-01-01', null]);
  assert.deepEqual(read('gym mon and tue 5pm'), ['gym mon and tue', '2026-12-28', '17:00']);
});
test('a time at the end, a date at the front, and named days', () => {
  assert.deepEqual(read('call mom 7:30'), ['call mom', '2026-12-27', '19:30']); assert.deepEqual(read('lunch 12'), ['lunch', '2026-12-27', '12:00']);
  assert.deepEqual(read('12/28 thank you notes'), ['thank you notes', '2026-12-28', '']); assert.deepEqual(read('party new year’s eve'), ['party new year’s eve', '2026-12-31', '']);
  assert.deepEqual(read('project due in 3 weeks'), ['project', '2027-01-17', '']);
  for (const t of ['run a mile in 7:30', 'read John 3:15', '1/2 cup flour', '24/7 access', '9/11 essay', 'buy eggs 12', 'watch the sunday game', 'email re: friday meeting', 'christmas shopping']) assert.deepEqual(read(t), [t, '', ''], t);
  assert.deepEqual(read('finish friday report'), ['finish report', '2027-01-01', '']);
});
