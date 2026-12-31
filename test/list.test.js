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
    ['Today', ['high', 'low']],
    ['Tomorrow', ['b']], ['Next 7 days', ['c']], ['Later', ['d']], ['Any time', ['old', 'e']]]);
  assert.deepEqual(L.groups(s, at(3), 'pri').map(g => g.title), ['High', 'Low', 'No priority']);
});
test('what slipped waits under today for three days, then at the top of Any time, unless it matters most', () => {
  const s = make('older', 'yesterday', 'today today', 'big p1');
  by(s, 'older').due = '2026-05-20'; by(s, 'yesterday').due = L.addDays(at(3), -1); by(s, 'big').due = '2026-05-20';
  assert.deepEqual(L.groups(s, at(3)).map(g => [g.key, g.items.map(i => i.text)]), [['today', ['big', 'today', 'yesterday']], ['some', ['older']]]);
  const old = by(s, 'older'); old.due = L.addDays(at(3), -3); assert.equal(L.lapsed(s, old, at(3)), false); old.due = '2026-05-20';
  L.bringUp(s, old.id, at(3)); assert.equal(L.lapsed(s, old, at(3)), false, 'taken up again, it is today’s'); old.state = 'later';
  assert.deepEqual(L.suggest(s, at(3)).map(i => i.text), ['today', 'yesterday', 'big', 'older']);
});
test('topics come from the words and are reused', () => {
  const s = make('essay #School', 'maths #school', 'milk');
  assert.deepEqual(L.topics(s).map(i => i.text), ['School']);
  assert.deepEqual(L.groups(s, at(3), 'topic').map(g => [g.title, g.items.length]), [['School', 2], ['No list', 1]]);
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

test('starting a repeating thing does not lose its reminder for next time', () => {
  const s = make('gym every day 6pm'), i = s.items[0];
  i.remind = L.moment(i);
  L.bringUp(s, i.id, at(3, 18)); L.start(s, i.id, 5, at(3, 18));
  assert.equal(i.remind, 0);
  L.move(s, i.id, 'done', at(3, 19));
  assert.deepEqual([i.due, i.remind, i.again], ['2026-06-04', at(4, 18), undefined]);
  assert.equal(L.notices(s, at(3, 19), 'UTC').jobs.filter(j => j.key === 'i-' + i.id).length, 1);
});
test('a reminder on a repeat without a time keeps its hour and its days before', () => {
  const s = make('rent every month'), i = s.items[0];
  L.plan(i, { due: '2026-06-10' }, at(3)); i.remind = at(8, 9);
  L.move(s, i.id, 'done', at(9));
  assert.deepEqual([i.due, i.remind], ['2026-07-10', new Date(2026, 6, 8, 9).getTime()]);
});
test('finished late or after midnight, the next reminder is still ahead', () => {
  const s = make('pills every day 1am'), i = s.items[0];
  assert.equal(i.due, '2026-06-04');
  i.remind = L.moment(i);
  L.move(s, i.id, 'done', at(9, 2));
  assert.ok(i.remind > at(9, 2));
  assert.equal(i.remind, L.moment(i));
});
test('"not done" puts a repeating thing back instead of making a second one', () => {
  const s = make('gym every day 6pm'), i = s.items[0];
  i.remind = L.moment(i);
  L.move(s, i.id, 'done', at(3, 12));
  const c = L.clean(JSON.parse(JSON.stringify(s)), at(3, 12));
  L.move(c, L.inState(c, 'done')[0].id, 'later', at(3, 13));
  assert.deepEqual(c.items.map(x => [x.id, x.state, x.due, x.remind]), [[i.id, 'later', '2026-06-03', at(3, 18)]]);
});
test('a reminder comes back when its date is moved on, and not when it was removed', () => {
  const s = make('call 11am', 'post 11am');
  for (const i of s.items) i.remind = L.moment(i);
  L.start(s, s.items[0].id, 5, at(3, 11));
  const i = s.items[0];
  L.plan(i, { due: '2026-06-05' }, at(3, 12));
  assert.equal(i.remind, at(5, 11));
  const j = s.items[1]; j.remind = 0;
  L.plan(j, { due: '2026-06-05' }, at(3, 12));
  assert.equal(j.remind, 0);
});
test('a date that does not exist is dropped, and far reminders wait to be booked', () => {
  const s = L.clean({ items: [{ text: 'a', due: '2026-13-45', at: '10:00', repeat: { unit: 'day' } }, { id: 'far', text: 'b', remind: at(3) + 364 * L.DAY }] }, at(3));
  assert.deepEqual([s.items[0].due, s.items[0].at, s.items[0].repeat], ['', '', null]);
  assert.equal(L.notices(s, at(3), 'UTC').jobs.length, 0);
});
test('making room in a full day never pushes out the thing being timed', () => {
  const s = make('a', 'b', 'c', 'd');
  for (const t of 'abc') L.move(s, by(s, t).id, 'today', at(3));
  s.focus = { id: by(s, 'c').id, total: 6e5, used: 0, since: at(3) };
  L.bringUp(s, by(s, 'd').id, at(3), true);
  assert.equal(by(s, 'c').state, 'today');
  assert.equal(L.inState(s, 'today').length, 3);
});
test('a date wins over having once been started', () => {
  const s = make('meet thur', 'gym every fri', 'plain'), t = at(3), g = x => L.groups(s, t).find(k => k.items.includes(by(s, x))).key;
  for (const x of ['meet', 'gym', 'plain']) L.bringUp(s, by(s, x).id, t);
  assert.deepEqual(['meet', 'gym', 'plain'].map(g), ['tom', 'week', 'today']);
  L.start(s, by(s, 'gym').id, 5, t); assert.equal(g('gym'), 'today', 'while the timer is on it');
  L.stop(s, t); assert.equal(g('gym'), 'week');
});

test('a missed repeat is about now: today’s if it falls today, or the next one, and never a trail of missed days', () => {
  // 1 June 2026 is a Monday. Away until Thursday the 18th.
  const s = make('dishes every day', 'gym every mon', 'laundry every wed', 'vocab every mon wed fri', 'rent every month', 'plants every fri p1', 'dentist'), back = at(18), due = t => by(s, t).due;
  Object.entries({ dishes: '01', gym: '01', laundry: '03', vocab: '01', rent: '02', plants: '05' }).forEach(([t, d]) => { by(s, t).due = `2026-06-${d}`; });
  const d = by(s, 'dishes'); s.day = L.dayOf(at(1)); const touched = d.touched; L.rollover(s, back);
  assert.equal(due('dishes'), '2026-06-18'); assert.equal(due('gym'), '2026-06-22'); assert.equal(due('laundry'), '2026-06-17', 'yesterday’s still waits');
  assert.equal(due('vocab'), '2026-06-17'); assert.ok(due('rent') === '2026-06-02', 'the rent is never skipped'); assert.equal(due('plants'), '2026-06-12', 'nor what matters most');
  assert.equal(d.touched, touched);
  assert.equal(L.groups(s, back).find(g => g.key === 'today').items.some(i => i.text === 'gym'), false);
});
test('moving a missed repeat on doesn’t win over what was done on another device', () => {
  const S = require('../sync.js'), eve = at(1, 20), morn = at(4), s = make('dishes every day'), i = s.items[0]; i.due = L.dayOf(eve);
  const book = S.note({}, s.items, eve), other = JSON.parse(JSON.stringify(book)), there = other[i.id]; there.at = eve + 36e5; there.item.text = 'dishes and pans'; there.item.touched = eve + 36e5;
  s.day = L.dayOf(eve); L.rollover(s, morn); assert.equal(i.due, '2026-06-04');
  assert.deepEqual(S.combine(s, book, [other], morn).state.items.map(x => x.text), ['dishes and pans']);
});

test('a late to-do says where it went once, and again only for a new date', () => {
  const s = make('essay', 'form', 'milk', 'big p1'), now = at(20); by(s, 'essay').due = '2026-06-12'; by(s, 'form').due = '2026-06-15'; by(s, 'big').due = '2026-06-01';
  const said = t => L.slipped(s, t).map(i => i.text);
  assert.deepEqual(said(now), ['form', 'essay']); assert.deepEqual(said(now + 36e5), ['form', 'essay'], 'all that day'); assert.deepEqual(said(at(21)), []);
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), at(21)).slid, s.slid); assert.ok(!('slid' in L.clean({ ...s, slid: [1, ['a'], null] }, now)));
  by(s, 'essay').due = '2026-06-16'; assert.deepEqual(said(at(21)), ['essay']);
  for (const i of s.items) i.state = 'done'; assert.deepEqual(said(at(22)), []); assert.ok(!('slid' in s));
});

test('several move to a day at once, and what can’t stays', () => {
  const now = at(9), s = L.empty(now), day = n => L.addDays(now, n), add = (text, more = {}) => { const [i] = L.capture(s, text, now, {}); return Object.assign(i, more).id; };
  const a = add('essay today 5pm'), b = add('laundry', { state: 'today' }), c = add('gym every day'), d = add('dentist tomorrow'), e = add('read'), all = [a, b, c, d, e], of = id => L.get(s, id);
  assert.deepEqual(L.moveAll(s, all, day(1), now), { moved: 4, stayed: 0 }, 'the dentist was already there');
  for (const id of all) assert.equal(of(id).due, day(1)); assert.equal(of(a).at, '17:00'); assert.ok(of(c).repeat, 'still repeats'); assert.deepEqual(all.filter(id => of(id).state === 'today'), []);
  assert.equal(L.groups(s, now).find(g => g.key === 'tom').items.length, 5);
  assert.deepEqual(L.moveAll(s, all, '', now), { moved: 4, stayed: 1 }, 'what repeats needs a day'); assert.equal(of(c).due, day(1)); assert.equal(of(a).due, '');
  L.moveAll(s, [a, b], day(0), now); assert.deepEqual(L.groups(s, now).find(g => g.key === 'today').items.map(i => i.id).sort(), [a, b].sort());
  s.focus = { id: a, since: null, left: 1e5, total: 1e5 }; assert.deepEqual(L.moveAll(s, [a, b], day(7), now), { moved: 1, stayed: 1 }, 'the timer is on it');
});
test('typed under a day it is for that day, unless the words name another', () => {
  const now = at(3), add = (text, day) => { const s = L.empty(now), [i] = L.capture(s, text, now, {}, { day }); return [i.text, i.due, i.at, i.repeat?.unit || '']; };
  // Wednesday the 3rd, typed under Thursday the 4th unless it says otherwise.
  for (const [text, ...want] of [['eggs', 'eggs', '2026-06-04', '', ''], ['eggs by friday', 'eggs', '2026-06-05', '', ''], ['gym 5pm', 'gym', '2026-06-04', '17:00', ''], ['run 7am', 'run', '2026-06-04', '07:00', ''], ['call today', 'call', '2026-06-03', '', ''], ['call today at 5', 'call', '2026-06-03', '17:00', ''], ['call in 2 hours', 'call', '2026-06-03', '12:00', ''], ['watch the today show', 'watch the today show', '2026-06-04', '', ''], ['dentist jun 20 at 2', 'dentist', '2026-06-20', '14:00', ''], ['stretch every day', 'stretch', '2026-06-04', '', 'day'], ['trash every monday', 'trash', '2026-06-08', '', 'week'], ['essay p1', 'essay', '2026-06-04', '', '']])
    assert.deepEqual(add(text, '2026-06-04'), want, text);
});
test('a time added to something with a day keeps that day', () => {
  const now = at(3) + 5 * 36e5, W = require('../when.js'), say = (text, due) => L.timed({ due }, text, W.parse(text, now, {}), now, {}); // Wednesday the 3rd, 3 in the afternoon
  assert.deepEqual(say('dentist 4pm', '2026-06-04'), { due: '2026-06-04', at: '16:00' });
  assert.deepEqual(say('dentist 9am', '2026-06-08'), { due: '2026-06-08', at: '09:00' });
  assert.deepEqual(say('call at 8', '2026-06-03'), { due: '2026-06-03', at: '20:00' }, 'eight this morning has gone');
  for (const [text, due] of [['essay 9am', '2026-06-03'], ['essay friday 5pm', '2026-06-04'], ['essay today 5pm', '2026-06-04'], ['gym every mon 5pm', '2026-06-04'], ['essay', '2026-06-04'], ['essay 5pm', '']]) assert.equal(say(text, due), null, text);
});
test('a reminder before something’s time is offered, and stays that far before it', () => {
  const now = at(3), H = 36e5, M = 6e4, make = (text, set = {}) => { const s = L.empty(now), [i] = L.capture(s, text, now); Object.assign(i, set); return [s, i]; };
  const names = i => L.times(i, now).map(x => x[0]);
  const [s, gym] = make('gym 5pm');
  assert.deepEqual(names(gym), ['At its time', '10 minutes before', 'An hour before', 'In 10 minutes']);
  assert.deepEqual(names(make('gym')[1]), ['In 10 minutes', 'In an hour', 'This evening', 'Tomorrow morning']);
  assert.deepEqual(names(make('essay jun 9')[1]).slice(-2), ['The evening before', 'The morning it’s due']);
  const m = L.moment(gym); gym.remind = m - H; gym.follow = true;
  const { words } = L.notices(s, now), w = words['i-' + gym.id], f = words['f1-' + gym.id];
  assert.match(w.body, /^In an hour, at 5:00\sPM\.$/); assert.equal(f.at, m, 'checked on at its time'); assert.match(f.body, /^Time to start/);
  { const off = { ...gym, remind: m - 40 * M, late: { at: m - 40 * M, of: m - H } }, w = L.notices({ ...s, items: [off] }, now).words; assert.match(w['i-' + gym.id].body, /^Time to start/, 'put off with Later'); assert.equal(w['f1-' + gym.id].at, m - 25 * M); }
  L.plan(gym, { at: '18:30' }, now); assert.equal(gym.remind, L.moment(gym) - H, 'moved with the time');
  L.plan(gym, { at: '10:30' }, now); assert.equal(gym.remind, L.moment(gym), 'too late for an hour before, so at its time');
  const [r, run] = make('run every day 5pm'); run.remind = L.moment(run) - 10 * M;
  L.move(r, run.id, 'done', now); assert.equal(run.due, '2026-06-04'); assert.equal(run.remind, L.moment(run) - 10 * M, 'the next one too');
  const [q, tea] = make('tea every day 5pm'); tea.remind = now + 25 * M;
  L.move(q, tea.id, 'done', now); assert.equal(tea.remind, L.moment(tea), 'a one-off time isn’t kept');
});
test('one later day of a repeat can be left out, and the rest still come', () => {
  const now = at(3), W = require('../when.js'), s = L.empty(now), [i] = L.capture(s, 'piano every thursday 4pm', now), days = n => { const out = [i.due]; while (out.length < n) out.push(W.next(i.repeat, out.at(-1), new Date(`${out.at(-1)}T12:00`).getTime())); return out.map(d => d.slice(5)); };
  assert.deepEqual(days(4), ['06-04', '06-11', '06-18', '06-25']); i.remind = L.moment(i);
  L.skipDay(s, i.id, '2026-06-18', now); assert.deepEqual(days(4), ['06-04', '06-11', '06-25', '07-02']);
  assert.ok(!L.notices(s, now).jobs.some(j => new Date(j.at).getDate() === 18), 'and no reminder that day');
  const kept = L.clean(JSON.parse(JSON.stringify(s)), now).items[0]; assert.deepEqual(kept.repeat.off, ['2026-06-18']);
  L.move(s, i.id, 'done', now); L.move(s, i.id, 'done', at(11)); assert.equal(i.due, '2026-06-25', 'stepped over');
  assert.equal(L.clean(s, at(11)).items.find(x => x.id === i.id).repeat.off, undefined, 'forgotten once it has gone by');
  L.skipDay(s, i.id, i.due, at(12)); assert.equal(i.due, '2026-07-02', 'the next one moves on');
  const [e] = L.capture(s, 'swim every other day', now); L.skipDay(s, e.id, '2026-06-05', now); assert.equal(W.next(e.repeat, e.due, now), '2026-06-07', 'keeps its rhythm');
});
