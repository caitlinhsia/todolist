const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
const L = require('../logic.js'), T = require('../todoist.js'), Lists = require('../lists.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 15).getTime(); // a Wednesday
const HEAD = 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE,DURATION,DURATION_UNIT,DEADLINE,DEADLINE_LANG,IS_COLLAPSED';
const task = (text, { pri = 4, deep = 1, date = '', about = '', who = '', mins = '', unit = 'None', end = '' } = {}) => `task,"${text.replace(/"/g, '""')}","${about}",${pri},${deep},Cat (1),${who},"${date}",en,Europe/London,${mins},${unit},${end},en,`;
const file = (...lines) => '\ufeff' + [HEAD, 'meta,view_style=list,,,,,,,,,,,,,', ...lines].join('\r\n') + '\r\n';
const school = (...lines) => [T.read('School [2203306141].csv', file(...lines))];
const by = (s, text) => s.items.find(i => i.text === text);

test('the parts of a task find their places', () => {
  const s = L.empty(NOW), [mine] = L.add(s, 'already mine', NOW), was = structuredClone(mine);
  T.add(s, school(task('Essay, "draft"\nnow', { pri: 1, date: '2026-06-20T17:30:00', mins: 45, unit: 'minute', about: 'Two pages' }), 'note,Ask Sam,,,,,,,,,,,,,', 'section,Week 2,,,,,,,,,,,,,',
    task('Plain'), task('Low', { pri: 3, end: '2026-07-01' })), NOW);
  assert.deepEqual(mine, was);
  const i = by(s, 'Essay, "draft" now');
  assert.deepEqual([i.pri, i.due, i.at, i.est, i.state, i.remind, L.topicOf(s, i).text], [1, '2026-06-20', '17:30', 45, 'inbox', 0, 'School']);
  assert.deepEqual([by(s, 'Plain').pri, by(s, 'Low').pri, by(s, 'Low').due], [0, 3, '2026-07-01']);
  assert.deepEqual([i.desc, s.pages], ['Two pages\nAsk Sam', undefined]);
  assert.deepEqual(L.clean(s, NOW), s);
});
test('sub-tasks become steps, except those with a day of their own', () => {
  const s = L.empty(NOW);
  T.add(s, school(task('Move'), task('Pack', { deep: 2 }), task('Books', { deep: 3 }), task('Call van', { deep: 2, date: '2026-06-19' }), task('Big or small', { deep: 3 }), task('Next')), NOW);
  assert.deepEqual(by(s, 'Move').steps.map(x => x.text), ['Pack', 'Books']);
  assert.equal(by(s, 'Call van').parent, by(s, 'Move').id); assert.equal(by(s, 'Call van').step, 'Big or small');
  const many = L.empty(NOW); T.add(many, school(task('Lots'), ...Array.from({ length: 60 }, (x, k) => task(`part ${k}`, { deep: 2 }))), NOW);
  assert.equal(by(many, 'Lots').steps.length, 50); assert.ok(by(many, 'part 59'));
});
test('dates in Todoist’s words', () => {
  const d = (t, ...a) => { const r = T.when(t, NOW, ...a); return [r.due, r.at, r.repeat && [r.repeat.n, r.repeat.unit, r.repeat.days.join('')].join(' ').trim(), r.ok, !!r.vague]; };
  const cases = { '': ['', '', null, true, false], '2026-06-01': ['2026-06-01', '', null, true, false], '5 Jul 2026': ['2026-07-05', '', null, true, false], 'Mar 5 2026 7:30': ['2026-03-05', '07:30', null, true, false], 'tomorrow at 9': ['2026-06-18', '09:00', null, true, false],
    'every day at 7:30': ['2026-06-18', '07:30', '1 day', true, false], 'every! day': ['2026-06-17', '', '1 day', true, false], 'every mon, wed 6pm': ['2026-06-17', '18:00', '1 week 13', true, false], 'every weekday': ['2026-06-17', '', '1 week 12345', true, false], 'every workday at 08:15': ['2026-06-18', '08:15', '1 week 12345', true, false],
    'every 15th': ['2026-07-15', '', '1 month', true, false], 'every 5 jan': ['2027-01-05', '', '1 year', true, false], 'every month': ['2026-06-17', '', '1 month', true, true], 'every quarter': ['2026-06-17', '', '3 month', true, true], 'every 2 weeks': ['2026-06-17', '', '2 week', true, true],
    'every 2 weeks starting 1 jul': ['2026-07-01', '', '2 week', true, false], 'every fri starting 2026-05-01': ['2026-06-19', '', '1 week 5', true, false], 'every day until 1 jul': ['2026-06-17', '', '1 day', true, false], 'every day for 3 weeks': ['2026-06-17', '', '1 day', false, false], 'every day until whenever': ['2026-06-17', '', '1 day', false, false], 'every mon until 2026-06-22': ['2026-06-22', '', null, true, false], 'every mon until 2026-06-18': ['2026-06-22', '', '1 week 1', false, false],
    'every 3rd friday': ['2026-06-19', '', '1 month 5', true, false], 'every last mon 9:00': ['2026-06-29', '09:00', '1 month 1', true, false], 'every 3rd friday starting 2026-08-25': ['2026-09-18', '', '1 month 5', true, false], 'every 2nd friday': ['', '', null, false, false], 'every last day': ['', '', null, false, false], 'every 2 hours': ['', '', null, false, false], 'jeden Tag': ['', '', null, false, false], '2026-02-31': ['', '', null, false, false] };
  for (const [t, want] of Object.entries(cases)) assert.deepEqual(d(t), want, t);
  assert.equal(d('tomorrow', new Date(2026, 5, 10, 9).getTime())[0], '2026-06-11'); // from when the file was made
});
test('what can’t be read is said, and kept', () => {
  const s = L.empty(NOW), p = school(task('Club', { date: 'every 5 hours' }), task('Trip', { mins: 2, unit: 'day', who: 'Sam (22)', date: '2026-06-30', end: '2026-07-02' }));
  assert.deepEqual(T.plan(s, p, NOW).unread, [['Club', 'every 5 hours']]);
  T.add(s, p, NOW);
  assert.deepEqual([by(s, 'Club').desc, by(s, 'Trip').desc], ['Date in Todoist: every 5 hours', 'Deadline: 2026-07-02\nTakes 2 days\nFor Sam']);
});
test('days that have gone don’t fill Today unless asked', () => {
  const p = school(task('Old', { date: '2026-06-15T09:00:00' }), task('Now', { date: '2026-06-17' }));
  for (const keep of [false, true]) {
    const s = L.empty(NOW); T.add(s, p, NOW, { keep });
    assert.equal(T.plan(L.empty(NOW), p, NOW, { keep }).past, 1);
    assert.deepEqual(L.groups(s, NOW).find(g => g.key === 'today').items.map(i => i.text), keep ? ['Now', 'Old'] : ['Now']);
    assert.ok(s.items.every(i => !i.remind));
  }
});
test('twice adds nothing twice, even once finished or renamed', () => {
  const s = L.empty(NOW), p = school(task('Same'), task('Same'), task('Kid', { deep: 2 }), task('Other', { about: 'words' }));
  assert.equal(T.add(s, p, NOW).made.length, 3);
  by(s, 'Other').text = 'Renamed'; L.move(s, s.items.find(i => i.text === 'Same').id, 'done', NOW);
  const was = structuredClone(s), again = T.read('School (1).csv', file(task('Same'), task('Same'), task('Kid', { deep: 2 }), task('Other', { about: 'words' })));
  assert.equal(T.add(s, [again], NOW + 1).made.length, 0); assert.deepEqual(s, was);
  assert.equal(T.add(s, school(task('Same'), task('New')), NOW + 1).made.length, 1);
});
test('taking it back leaves what has been touched, and it can come again on every device', () => {
  const s = L.empty(NOW), p = school(task('A', { about: 'x' }), task('B')); L.add(s, 'mine', NOW);
  const { was } = T.add(s, p, NOW), first = Sync.note({}, s.items, NOW, false);
  const all = structuredClone(s); assert.equal(T.takeBack(all, was), 2);
  assert.deepEqual(all.items.map(i => i.text), ['mine']);
  const gone = Sync.note(first, all.items, NOW + 5, false, all.gone);
  T.add(all, p, NOW + 9); assert.ok(Sync.merge(gone, Sync.note(gone, all.items, NOW + 9, false))[by(all, 'A').id].item);
  L.move(s, by(s, 'A').id, 'done', NOW + 1); assert.equal(T.takeBack(s, was), 1);
  assert.deepEqual(s.items.map(i => i.text).sort(), ['A', 'School', 'mine']);
});
test('only some projects, and the Inbox has no topic', () => {
  const s = L.empty(NOW), all = [T.read('x/Inbox [1].csv', file(task('loose'))), ...school(task('A'))];
  T.add(s, all, NOW, { without: ['School'] });
  assert.deepEqual(s.items.map(i => [i.text, i.parent]), [['loose', '']]);
});
test('files of other kinds are turned away', () => {
  for (const t of ['', 'name,age\nx,1', '{"items":[]}']) assert.equal(T.read('a.csv', t), null);
  assert.equal(T.read('a.csv', 'TYPE;CONTENT;PRIORITY\ntask;Hi, there;2').tasks[0].text, 'Hi, there');
});
// A ZIP by hand: [name, text, squeezed?]
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text, tight] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = tight ? zlib.deflateRawSync(raw) : raw, h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(tight ? 8 : 0, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(tight ? 8 : 0, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, e])).buffer;
}
test('a backup is opened, and a broken one refused', async () => {
  const z = zip([['Café [1].csv', file(task('one')), true], ['__MACOSX/._x.csv', 'junk'], ['b.txt', 'no'], ['Home.csv', file(task('two'))]]);
  assert.deepEqual((await T.unzip(z)).map(([n, t]) => [T.read(n, t).name, T.read(n, t).tasks[0].text]), [['Café', 'one'], ['Home', 'two']]);
  await assert.rejects(T.unzip(z.slice(0, 60))); await assert.rejects(T.unzip(new ArrayBuffer(0)));
});

const sec = (name, shut = '') => `section,${name},,,,,,,,,,,,,${shut}`;
test('sections, order and details come along', () => {
  const s = L.empty(NOW), p = school(task('Loose'), sec('Week 1'), task('B', { about: 'why' }), task('A'), task('Part', { deep: 2, about: 'small' }), sec('Week 2', 'true'), task('* Only words'), sec('Empty'));
  T.add(s, p, NOW);
  const l = Lists.one(s, by(s, 'School').id);
  assert.deepEqual(l.secs.map(x => [x.text, !!x.shut, x.items.map(n => n.item.text)]), [['', false, ['Loose']], ['Week 1', false, ['B', 'A']], ['Week 2', true, ['Only words']], ['Empty', false, []]]);
  assert.deepEqual([by(s, 'B').desc, by(s, 'A').desc, by(s, 'Only words').state], ['why', 'Part: small', 'note']);
  assert.deepEqual(L.clean(s, NOW), s);
});
test('a project of notes stays out of Today, and can be made to-dos with its days', () => {
  const s = L.empty(NOW); T.add(s, school(sec('Mom'), task('Apron', { date: '2026-06-17' })), NOW, { notes: ['School'] });
  assert.deepEqual([L.groups(s, NOW), L.notices(s, NOW, '', true).jobs, Lists.all(s).lists[0].keep], [[], [], true]);
  Lists.show(s, by(s, 'School').id, false, NOW); assert.equal(L.groups(s, NOW)[0].items[0].text, 'Apron');
});
test('someone who brought it in before gets the sections, and no copies', () => {
  const s = L.empty(NOW), p = () => school(sec('Week 1'), task('A', { about: 'why' }), task('B'), sec('Week 2'), task('C'));
  T.add(s, p(), NOW);
  // As it was left by the version before sections.
  for (const i of s.items) for (const k of ['sec', 'ord', 'desc', 'list', 'secs']) delete i[k];
  by(s, 'B').text = 'Mine now'; L.move(s, by(s, 'C').id, 'done', NOW + 1); const n = s.items.length;
  assert.equal(T.plan(s, p(), NOW + 2).items.length, 0);
  const { made, filled } = T.add(s, p(), NOW + 2);
  assert.deepEqual([made.length, filled, s.items.length], [0, 2, n]);
  assert.deepEqual(Lists.one(s, by(s, 'School').id).secs.map(x => [x.text, x.items.map(n => n.item.text)]), [['', []], ['Week 1', ['A', 'Mine now']], ['Week 2', []]]);
  assert.equal(by(s, 'A').desc, 'why'); assert.equal(T.plan(s, p(), NOW + 3).fills.length, 0);
  // Moved since to another section or list: left where it is.
  Lists.place(s, by(s, 'A').id, by(s, 'School').id, '', '', NOW + 4); assert.equal(T.plan(s, p(), NOW + 5).fills.length, 0);
});
test('what was deleted here can be left out', () => {
  const s = L.empty(NOW), p = school(task('A'), task('B')); T.add(s, p, NOW); L.remove(s, by(s, 'A').id);
  assert.deepEqual([T.plan(s, p, NOW, { skip: true }).items.length, T.plan(s, p, NOW, { skip: true }).gone, T.plan(s, p, NOW).items.length], [0, 1, 1]);
});
test('what was checked off can come back, in its section, once asked', () => {
  const s = L.empty(NOW), p = () => school(sec('Week 1'), task('A', { about: 'why', date: '2026-06-15' }), task('Part', { deep: 2 }), task('B', { date: '2026-06-20' }), sec('Week 2'), task('C'));
  T.add(s, p(), NOW, { keep: true });
  for (const i of s.items) for (const k of ['sec', 'ord', 'desc', 'list', 'secs']) delete i[k]; // from before sections
  for (const t of ['A', 'B', 'C']) { L.setSteps(by(s, t), L.stepsOf(by(s, t)).map(x => ({ ...x, done: true }))); L.move(s, by(s, t).id, 'done', NOW + 1); }
  const n = s.items.length, off = T.plan(s, p(), NOW + 2); assert.deepEqual([off.items.length, off.backs.length, off.done], [0, 0, 3]);
  const { made, back } = T.add(s, p(), NOW + 2, { back: true });
  assert.deepEqual([made.length, back.length, s.items.length], [0, 3, n]);
  assert.deepEqual(Lists.one(s, by(s, 'School').id).secs.map(x => [x.text, x.items.map(n => n.item.text)]), [['', []], ['Week 1', ['B', 'A']], ['Week 2', ['C']]]);
  assert.deepEqual([by(s, 'A').due, by(s, 'B').due, by(s, 'A').steps[0].done, by(s, 'A').desc, by(s, 'A').doneAt], ['', '2026-06-20', false, 'why', 0]);
  assert.deepEqual(L.clean(s, NOW + 2), s);
  // The list deleted once everything in it was done: it's made again. Notes come back as notes.
  for (const t of ['A', 'B', 'C']) L.move(s, by(s, t).id, 'done', NOW + 3); Lists.drop(s, by(s, 'School').id);
  T.add(s, p(), NOW + 4, { back: true, notes: ['School'] }); const l = Lists.one(s, by(s, 'School').id);
  assert.deepEqual([l.keep, l.secs.map(x => x.items.length), by(s, 'A').state], [true, [0, 2, 1], 'note']);
});
test('says where what is already here is, and brings back a note that is in no list', () => {
  const s = L.empty(NOW), p = () => school(task('A'), task('B'), task('C'), task('D')), at = () => T.plan(s, p(), NOW + 1);
  T.add(s, p(), NOW);
  Object.assign(by(s, 'B'), { parent: '' }); Object.assign(by(s, 'C'), { state: 'note', apart: true, parent: '' }); L.move(s, by(s, 'D').id, 'done', NOW);
  assert.deepEqual([at().where, at().done, at().lost], [[['A', 'School'], ['B', 'Not in a list'], ['C', 'Notes']], 1, 0]);
  Object.assign(by(s, 'B'), { state: 'note', kept: true });
  assert.deepEqual([at().where.length, at().lost, at().backs.length], [2, 1, 1]);
  T.add(s, p(), NOW + 1); assert.deepEqual([by(s, 'B').state, by(s, 'B').kept, L.topicOf(s, by(s, 'B')).text, s.items.filter(i => i.text === 'B').length], ['inbox', undefined, 'School', 1]);
});
test('marks like **this** go, now and from an earlier import, and the same file still matches', () => {
  const words = { '**The vital role of joy**': 'The vital role of joy', '*soft* and __loud__': 'soft and loud', '2*3*4': '2*3*4', 'a * b * c': 'a * b * c', snake_case_name: 'snake_case_name', 'https://a.co/_x_/y': 'https://a.co/_x_/y', '~~old~~ `code`': 'old code' };
  for (const [a, b] of Object.entries(words)) assert.equal(L.unmark(a), b);
  const s = L.empty(NOW), p = () => school(task('**Joy** book'), task('[The form](https://x.co/a_b)', { about: 'Sign it' })); T.add(s, p(), NOW);
  assert.equal(by(s, 'Joy book').state, 'inbox'); assert.equal(by(s, 'The form').desc, 'https://x.co/a_b\nSign it');
  assert.deepEqual(L.clean(s, NOW), s); assert.equal(T.plan(s, p(), NOW).items.length, 0);
  by(s, 'Joy book').text = '**Joy** book'; assert.ok(by(L.clean(s, NOW), 'Joy book')); // brought in before this
  const [mine] = L.add(s, '**mine**', NOW); assert.equal(L.clean(s, NOW).items.find(i => i.id === mine.id).text, '**mine**');
});
test('an end date comes along too', () => {
  const end = t => { const r = T.when(t, NOW); return [r.due, r.repeat?.end, r.ok]; };
  assert.deepEqual(end('every day until 1 jul'), ['2026-06-17', '2026-07-01', true]);
  assert.deepEqual(end('every day at 7:30 ending 5 aug'), ['2026-06-18', '2026-08-05', true]);
  assert.deepEqual(end('every 2 weeks starting 1 jul until 2026-09-01'), ['2026-07-01', '2026-09-01', true]);
  assert.deepEqual(end('every 2 weeks until 2026-09-01 starting 1 jul'), ['2026-07-01', '2026-09-01', true]);
  assert.deepEqual(end('every last fri until dec 1'), ['2026-06-26', '2026-12-01', true]);
  assert.deepEqual(end('every day'), ['2026-06-17', undefined, true]);
});
