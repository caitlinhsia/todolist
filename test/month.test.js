const test = require('node:test'), assert = require('node:assert');
const { marks, weeks, shift, move, within, said } = require('../month.js');
test('every day of a month is there once, under the right weekday', () => {
  for (const first of [0, 1, 6]) for (let m = 0; m < 30; m++) {
    const d = new Date(2026, m, 1), day = shift('2026-01-01', m), rows = weeks(day, first), all = rows.flat().filter(Boolean);
    assert.equal(all.length, new Date(2026, m + 1, 0).getDate());
    assert.equal(new Set(all).size, all.length);
    for (const r of rows) { assert.equal(r.length, 7); r.forEach((k, n) => k && assert.equal(new Date(`${k}T12:00`).getDay(), (first + n) % 7)); }
    assert.equal(all[0].slice(0, 7), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
});
test('another month keeps the day, or takes the last one', () => {
  assert.equal(shift('2026-12-31', 2), '2027-02-28');
  assert.equal(shift('2028-01-31', 1), '2028-02-29');
  assert.equal(shift('2027-01-15', -1), '2026-12-15');
});
test('arrows cross months, and stop a year away', () => {
  const t = '2026-12-26'; // a Saturday
  assert.equal(move('2026-12-31', 'ArrowRight', t), '2027-01-01');
  assert.equal(move('2027-01-03', 'ArrowUp', t), '2026-12-27');
  assert.equal(move(t, 'Home', t, 0), '2026-12-20');
  assert.equal(move(t, 'Home', t, 1), '2026-12-21');
  assert.equal(move(t, 'End', t, 1), '2026-12-27');
  assert.equal(move(t, 'PageDown', t), '2027-01-26');
  assert.equal(move('2027-12-31', 'ArrowRight', t), '2027-12-31');
  assert.equal(move(t, 'a', t), '');
  assert.ok(within('2025-12-01', t) && !within('2025-11-30', t));
});
test('days gone by are never counted', () => {
  assert.equal(said(['a', 'b'], false), ', 2 to do: a, b');
  assert.equal(said(['a', 'b', 'c', 'd', 'e'], false), ', 5 to do: a, b, c, and 2 more');
  assert.equal(said([], false), ', nothing to do');
  assert.equal(said(['a'], true), '');
});
test('a few pictures a day, then one dot for the rest', () => {
  const draw = i => i.pic || '', it = (pic, repeat = null) => ({ pic, repeat }), inside = (has, most = 2) => marks(has, most, draw).replace(/^<span class="marksof">|<\/span>$/g, '');
  assert.equal(inside([]), '');
  assert.equal(inside([it('A'), it('B')]), 'AB');
  assert.equal(inside([it('A'), it('B'), it('C'), it('D')]), 'AB<i></i>');
  assert.equal(inside([it(''), it('B')]), 'B<i></i>', 'no picture');
  assert.equal(inside([it('A', { n: 1, unit: 'day' }), it('B', { n: 1, unit: 'week', days: [1, 2, 3, 4, 5] }), it('C', { n: 1, unit: 'week', days: [2] })]), 'C<i></i>', 'daily things are only a dot');
});
