const test = require('node:test'), assert = require('node:assert');
const G = require('../google.js'), S = require('../sync.js'), L = require('../logic.js');
const at = (d, h = 10) => new Date(2026, 5, d, h).getTime();

test('assignments: only what is still to hand in, with the due time in local time', () => {
  const due = new Date(at(5, 20)), w = (id, o) => ({ id, courseId: 'c', title: id, creationTime: new Date(at(1)).toISOString(), ...o });
  const dueDate = { year: due.getUTCFullYear(), month: due.getUTCMonth() + 1, day: due.getUTCDate() }, dueTime = { hours: due.getUTCHours(), minutes: due.getUTCMinutes() };
  const out = G.assignments({ id: 'c', name: 'Biology' }, [w('essay', { dueDate, dueTime }), w('handed in'), w('no date'), w('ancient', { dueDate: { year: 2026, month: 1, day: 1 } })],
    [{ courseWorkId: 'essay', state: 'CREATED' }, { courseWorkId: 'handed in', state: 'TURNED_IN' }, { courseWorkId: 'no date', state: 'NEW' }, { courseWorkId: 'ancient', state: 'NEW' }], at(2));
  assert.deepEqual(out.map(e => [e.title, e.at, e.due]), [['essay', at(5, 20), '2026-06-05'], ['no date', 0, '']]);
  assert.deepEqual(G.toThought(out[0]), { text: 'essay (Biology)', due: '2026-06-05' });
});
test('a way back is kept, but only to Google’s own pages', () => {
  const link = 'https://classroom.google.com/c/NzE/a/ODI/details', t = G.toThought({ from: 'classroom', title: 'essay', due: '', link }), s = L.empty(at(1)), [i] = L.add(s, 'essay', at(1));
  assert.equal(t.url, link); assert.deepEqual([link, 'https://www.google.com/calendar/event?eid=x', 'https://mail.google.com/mail/#all/1'].map(G.place), ['Classroom', 'Calendar', 'Gmail']);
  for (const bad of ['', null, 5, 'javascript:alert(1)', 'http://classroom.google.com/', 'https://classroom.google.com.evil.test/', 'https://evil.test/classroom.google.com', 'https://a:b@classroom.google.com/', 'https://www.google.com/url?q=x', 'https://sites.google.com/x']) assert.equal(G.place(bad), '');
  i.url = link; assert.equal(L.clean(s, at(1)).items[0].url, link);
  for (const bad of ['javascript:alert(1)', 'https://evil.test/', 7, link + ' x']) { i.url = bad; assert.ok(!('url' in L.clean(s, at(1)).items[0])); }
});
test('events: all-day ones land on the right day, declined ones are left out', () => {
  const out = G.events([{ id: 'a', summary: 'Trip', start: { date: '2026-06-03' } }, { id: 'b', start: { dateTime: new Date(at(3)).toISOString() } }, { id: 'c', start: { date: '2026-06-03' }, attendees: [{ self: true, responseStatus: 'declined' }] }], '', at(1));
  assert.deepEqual(out.map(e => [e.title, e.due, e.allDay]), [['Trip', '2026-06-03', true], ['Busy', '2026-06-03', false]]);
});
test('events: when they end, unless they don’t take up the time', () => {
  const when = h => ({ dateTime: new Date(at(3, h)).toISOString() }), e = (id, o) => ({ id, start: when(10), end: when(11), ...o });
  const out = G.events([e('a'), e('b', { transparency: 'transparent' }), e('c', { end: undefined }), e('d', { start: { date: '2026-06-03' }, end: { date: '2026-06-04' } })], '', at(1));
  assert.deepEqual(out.map(x => x.end), [at(3, 11), 0, 0, 0]);
});
test('emails: newsletters are left out and senders are readable', () => {
  const m = (id, from, labels = []) => ({ id, internalDate: '5', labelIds: ['INBOX', ...labels], payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: 'Hi' }] } });
  const out = G.emails([m('1', '"Ms Lee" <lee@s.edu>'), m('2', 'Shop <x@y.z>', ['CATEGORY_PROMOTIONS']), m('3', '<a@b.c>')], 'me@x.y');
  assert.deepEqual(out.map(e => e.about), ['Ms Lee', 'a@b.c']);
  assert.equal(G.toThought(out[0]).text, 'Reply to Ms Lee: Hi');
});

test('next up is the soonest timed event left today, and a busy service can’t crowd out another', () => {
  const e = (title, at, allDay = false) => ({ title, at, allDay });
  const day = [e('trip', at(1, 0), true), e('past', at(1, 9)), e('late', at(1, 15)), e('soon', at(1, 11)), e('tomorrow', at(2, 9))];
  assert.equal(G.nextUp(day, at(1)).title, 'soon');
  assert.equal(G.nextUp(day, at(1, 16)), null);
  assert.deepEqual(G.blend({ classroom: [e('essay', at(4)), e('no date', 0)], calendar: [e('dentist', at(2))] }).map(x => x.title), ['dentist', 'essay', 'no date']);
});

test('what’s on offer: soonest work first, late work last, and nothing that’s on the list already', () => {
  const e = (title, at, from = 'classroom') => ({ title, at, from, link: `https://classroom.google.com/${title}` });
  const { work, events } = G.choices({ classroom: [e('older', at(1)), e('late', at(3)), e('today', at(5, 8)), e('essay', at(9)), e('no date', 0), e('added', at(6))], calendar: [e('dentist', at(6), 'calendar')] }, new Set(['https://classroom.google.com/added']), at(5, 12));
  assert.deepEqual(work.map(x => x.title), ['today', 'essay', 'no date', 'late', 'older']);
  assert.deepEqual(events.map(x => x.title), ['dentist']);
});
test('a long assignment can be spread as soon as it’s picked, but not something just typed', () => {
  const s = L.empty(at(1)), t = G.toThought({ from: 'classroom', title: 'Answer 24 questions', about: 'Biology', due: '2026-06-06', link: 'https://classroom.google.com/c/1' }), [i] = L.add(s, t.text, at(1));
  i.due = t.due; assert.equal(L.offer(s, at(1)), null);
  i.url = t.url; assert.equal(L.offer(s, at(1)), i); assert.equal(L.perDay(i, at(1)).n, 5);
});

const device = () => ({ s: L.empty(at(1)), book: {} });
const go = (d, now, ...others) => { const r = S.combine(d.s, d.book, others.map(o => o.book), now); d.s = r.state; d.book = r.book; };
const texts = d => d.s.items.map(i => i.text).sort();
test('sync: both devices end up the same, including edits, additions and deletions', () => {
  const a = device(), b = device();
  L.add(a.s, 'one\ntwo\nthree', at(1)); go(a, at(1)); go(b, at(1), a);
  assert.deepEqual(texts(b), ['one', 'three', 'two']);
  b.s.items = b.s.items.filter(i => i.text !== 'two'); b.s.items[0].text = 'one!'; L.add(a.s, 'four', at(1, 11));
  go(b, at(1, 11)); go(a, at(1, 12), b); go(b, at(1, 12), a);
  assert.deepEqual(texts(a), ['four', 'one!', 'three']); assert.deepEqual(texts(b), texts(a));
  const settled = JSON.stringify(a.book); go(a, at(1, 13), b); assert.equal(JSON.stringify(a.book), settled);
});
test('sync: edits on both sides, the later one wins whichever way round', () => {
  const a = device(), b = device(); L.add(a.s, 'x', at(1)); go(a, at(1)); go(b, at(1), a);
  a.s.items[0].text = 'early'; go(a, at(1, 11)); b.s.items[0].text = 'late'; go(b, at(1, 12));
  go(a, at(1, 13), b); go(b, at(1, 13), a);
  assert.deepEqual([texts(a), texts(b)], [['late'], ['late']]);
});
test('sync: today still holds three, and yesterday’s picks come back as leftovers', () => {
  const a = device(), b = device();
  for (const d of [a, b]) for (const i of L.add(d.s, '1\n2\n3', at(1))) L.move(d.s, i.id, 'today', at(1));
  go(b, at(1)); go(a, at(1, 11), b);
  assert.equal(L.inState(a.s, 'today').length, 3); assert.equal(a.s.items.length, 6);
  const c = device(); go(c, at(2), b);
  assert.deepEqual(c.s.items.map(i => [i.state, i.carried]), Array(3).fill(['later', true]));
});
test('sync: junk from a damaged file is ignored', () => {
  const a = device(); L.add(a.s, 'x', at(1)); go(a, at(1));
  go(a, at(1), { book: { bad: { at: 'soon', item: {} }, 'a b': { at: 1, item: null }, z: { at: 9, item: { id: 'other', text: 't' } } } }, { book: null });
  assert.deepEqual(texts(a), ['x']);
});
test('sync: a lost save brings the list back instead of deleting it everywhere', () => {
  for (const typed of ['', 'typed since']) {
    const a = device(), b = device(); L.add(a.s, 'one\ntwo', at(1)); go(a, at(1)); go(b, at(1), a);
    a.s = L.empty(at(1)); if (typed) L.add(a.s, typed, at(1)); // the list is gone, the sync record is not
    go(a, at(1, 11)); go(b, at(1, 12), a);
    assert.deepEqual(texts(a), ['one', 'two', typed].filter(Boolean).sort()); assert.deepEqual(texts(b), texts(a));
  }
});
test('sync: letting go of the only thing still counts', () => {
  const a = device(), b = device(); L.add(a.s, 'one', at(1)); go(a, at(1)); go(b, at(1), a);
  a.s.items = []; go(a, at(1, 11)); go(b, at(1, 12), a);
  assert.deepEqual(texts(b), []);
});
test('sync: a new day tidying up on one device doesn’t undo what was done on another', () => {
  const a = device(), b = device(); L.add(a.s, 'x\ny', at(1)); L.move(a.s, a.s.items[0].id, 'today', at(1)); go(a, at(1)); go(b, at(1), a);
  const id = L.inState(a.s, 'today')[0].id;
  L.move(a.s, id, 'done', at(1, 21)); a.book = S.note(a.book, a.s.items, at(1, 21)); // finished in the evening, with no signal
  L.rollover(b.s, at(2)); go(b, at(2)); assert.equal(L.get(b.s, id).carried, true); // the other one opens first next morning
  go(a, at(2, 11), b); go(b, at(2, 12), a);
  assert.deepEqual([L.get(a.s, id).state, L.get(b.s, id).state], ['done', 'done']);
});
