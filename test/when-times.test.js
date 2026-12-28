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
test('a date beside a time, mon-fri, and names with a night in them', () => {
  assert.deepEqual(read('flight 6am the 2nd'), ['flight', '2027-01-02', '06:00']); assert.deepEqual(read('essay for the 7th 5pm'), ['essay', '2027-01-07', '17:00']); assert.deepEqual(read('dentist the 7th at 2:30pm'), ['dentist', '2027-01-07', '14:30']);
  for (const t of ['watch the 2nd', 'trip mon-fri', 'study for the friday night quiz']) assert.deepEqual(read(t), [t, '', ''], t);
  for (const t of ['call bank mon-fri 9am', 'call bank monday to friday at 9', 'call bank M-F 9am']) { const r = W.parse(t, at(7)); assert.deepEqual([r.text, r.due, r.at, r.repeat?.days], ['call bank', '2026-12-28', '09:00', [1, 2, 3, 4, 5]], t); }
  assert.deepEqual(read('watch monday night football'), ['watch monday night football', '2026-12-28', '']); assert.deepEqual(read('friday night plans'), ['friday night plans', '2027-01-01', '']);
  assert.deepEqual(read('party friday night'), ['party at night', '2027-01-01', '']);
});
test('more ways to say that something repeats', () => {
  const rep = t => { const r = W.parse(t, at(7)); return [r.text, r.due, r.at, r.repeat && W.repeatText(r.repeat)]; };
  for (const t of ['rent due 1st of every month', 'rent on the first of each month', 'rent monthly on the 1st', 'rent monthly on 1']) assert.deepEqual(rep(t), ['rent', '2027-01-01', '', 'Every month'], t);
  assert.deepEqual(rep('therapy biweekly thurs 3pm'), ['therapy', '2026-12-31', '15:00', 'Every other Thursday']); assert.deepEqual(rep('soccer mon/wed/fri 4-6'), ['soccer 4-6', '2026-12-28', '16:00', 'Every Mon, Wed, Fri']);
  assert.deepEqual(rep('journal nightly'), ['journal at night', '2026-12-27', '', 'Every day']); assert.deepEqual(rep('bio quiz every fri starting jan 8'), ['bio quiz', '2027-01-08', '', 'Every Friday']);
  assert.deepEqual(rep('every monday night football'), ['monday night football', '2026-12-28', '', 'Every Monday']); assert.deepEqual(rep('every friday night dinner with sam 7pm'), ['friday night dinner with sam', '2027-01-01', '19:00', 'Every Friday']);
  assert.deepEqual(rep('swim mon 9-11'), ['swim 9-11', '2026-12-28', '09:00', null]); assert.deepEqual(rep('read ch 3-5 thursday'), ['read ch 3-5', '2026-12-31', '', null]);
  for (const t of ['check mail every weekday but friday', 'report monthly on 5 clients', 'bi-weekly meeting', 'watch nightly news', 'score was 3-5']) assert.deepEqual(rep(t), [t, '', '', null], t);
});
test('repeats that end', () => {
  const rep = t => { const r = W.parse(t, at(7)); return [r.text, r.due, r.at, r.repeat && W.repeatText(r.repeat, r.due)]; };
  assert.deepEqual(rep('bio lab every tues until may 15 at 3pm'), ['bio lab', '2026-12-29', '15:00', 'Every Tuesday until May 15']); assert.deepEqual(rep('call gran every sun until june'), ['call gran', '2026-12-27', '', 'Every Sunday until May 31']);
  assert.deepEqual(rep('piano wednesdays through june'), ['piano', '2026-12-30', '', 'Every Wednesday until Jun 30']); assert.deepEqual(rep('run every tue until wed'), ['run', '2026-12-29', '', null]);
  assert.deepEqual(rep('call bank every mon thru fri 9am'), ['call bank', '2026-12-28', '09:00', 'Every weekday']); assert.equal(rep('read every day until 5pm')[3], 'Every day'); assert.equal(rep('read every day until end of semester')[3], 'Every day');
});
