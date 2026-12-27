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
