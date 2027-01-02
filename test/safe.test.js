// The list moves some things by itself. None of that may lose, double or misplace anything.
const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), S = require('../sync.js'), K = require('../keep.js');
const at = (d, h = 10, m = 5) => new Date(2026, m, d, h).getTime(), copy = x => JSON.parse(JSON.stringify(x)), dues = s => s.items.map(i => i.due);
const daily = () => { const s = L.empty(at(1)); L.capture(s, 'dishes every day\ngym every tue', at(1)); L.rollover(s, at(2)); return s; };

test('a clock that was wrong doesn’t send repeats months away', () => {
  const s = daily(), was = dues(s);
  L.rollover(s, at(5, 10, 11)); assert.notDeepEqual(dues(s), was);
  const back = L.clean(copy(L.packed(s)), at(2, 12)); // the app was closed in between
  L.rollover(back, at(2, 12)); assert.deepEqual(dues(back), was);
});
test('one moved by hand in between stays where it was put', () => {
  const s = daily(); L.rollover(s, at(5, 10, 11));
  const i = s.items[0]; L.plan(i, { due: '2026-06-20' }, at(2, 12)); const put = i.due; assert.equal(put, '2026-06-20');
  L.rollover(s, at(2, 13)); assert.equal(s.items[0].due, put);
});
test('a phone that was offline for a week brings what was finished there, and no old dates', () => {
  const s = daily(), id = s.items[0].id, phone = { s: copy(s) }, here = { s: copy(s) };
  phone.book = S.note({}, phone.s.items, at(2)); here.book = S.note({}, here.s.items, at(2));
  L.move(phone.s, id, 'done', at(3)); phone.book = S.note(phone.book, phone.s.items, at(3));
  for (let d = 3; d < 10; d++) { L.rollover(here.s, at(d)); here.book = S.note(here.book, here.s.items, at(d)); }
  const { state } = S.combine(here.s, here.book, [phone.book], at(9, 12));
  assert.equal(L.get(state, id).due, '2026-06-09');
  assert.equal(state.items.filter(i => i.state === 'done').length, 1);
  assert.equal(new Set(state.items.map(i => i.id)).size, state.items.length);
});
test('moving on twice in a day changes nothing more', () => {
  const s = daily(); L.rollover(s, at(9)); const once = copy(s.items); L.moveOn(s, at(9, 20)); assert.deepEqual(copy(s.items), once);
});
test('“keep it in one piece” and the last moves survive going back a version', () => {
  const spare = { v: 2, hops: [['a', '2026-06-01', '2026-06-02']], items: [{ id: 'a', text: 'clean my room', whole: true }] };
  const out = K.refill({ v: 1, items: [{ id: 'a', text: 'clean my room' }] }, spare);
  assert.equal(out.items[0].whole, true); assert.deepEqual(out.hops, spare.hops);
});
test('two devices, random days, some offline: they end the same, with nothing lost', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let z = seed * 7919; const R = n => (z = (z * 1103515245 + 12345) & 0x7fffffff, (z >> 8) % n);
    const A = { s: L.empty(at(1)), book: {} }, B = { s: L.empty(at(1)), book: {} }, off = R(8), all = new Set();
    for (const i of L.capture(A.s, 'dishes every day 9am\ngym every tue thu\nlaundry every sun\nessay fri\nmilk', at(1)) || A.s.items) all.add(i.id);
    const sync = t => { for (let k = 0; k < 2; k++) for (const [p, q] of [[A, B], [B, A]]) { const r = S.combine(p.s, p.book, [q.book], t); p.s = r.state; p.book = r.book; } };
    sync(at(1, 11));
    for (let d = 2; d < 22; d++) {
      for (const [k, X] of [A, B].entries()) {
        const t = at(d, 12 + k); if (!R(3)) continue;
        L.rollover(X.s, t); X.book = S.note(X.book, X.s.items, t);
        const open = X.s.items.filter(i => ['inbox', 'later', 'today'].includes(i.state)), i = open[R(open.length)];
        if (i && R(2)) L.move(X.s, i.id, 'done', t + 6e4); else all.add(L.add(X.s, `new ${d} ${k}`, t + 6e4)[0].id);
        X.book = S.note(X.book, X.s.items, t + 12e4);
      }
      if (d < off || d > off + 7) sync(at(d, 15));
    }
    for (const X of [A, B]) L.rollover(X.s, at(22)); sync(at(22, 15));
    const flat = X => X.s.items.map(i => JSON.stringify(Object.entries(copy(i)).sort())).sort();
    assert.deepEqual(flat(A), flat(B), `seed ${seed}`);
    for (const id of all) assert.ok(L.get(A.s, id), `seed ${seed} lost ${id}`);
  }
});
test('what’s next today: a to-do with a time or an event, whichever is sooner', () => {
  const now = at(2, 14), s = L.empty(now); L.capture(s, 'essay\ncall the bank today 3pm\ndentist tomorrow 9am', now);
  const bank = s.items.find(i => i.at === '15:00');
  assert.equal(L.nextUp(s, s.items[0].id, now, null).title, bank.text); assert.equal(L.nextUp(s, bank.id, now, null), null);
  assert.equal(L.nextUp(s, '', now, { title: 'Class', at: at(2, 14) + 20 * 6e4 }).title, 'Class');
  assert.equal(L.nextUp(s, '', at(2, 16), null), null);
});
test('a timer is shortened to end five minutes before what’s next', () => {
  const now = at(2), next = m => ({ at: now + m * 6e4 });
  assert.equal(L.fits(45, next(30), now), 25); assert.equal(L.fits(25, next(33), now), 25); assert.equal(L.fits(15, next(60), now), 15);
  assert.equal(L.fits(15, next(8), now), 15, 'too close to be worth it'); assert.equal(L.fits(45, null, now), 45);
});

const BEGIN = { spent: i => { i.spent = 20 * 6e4; i.days = { '2026-06-04': 20 * 6e4 }; }, left: i => { i.left = 'page 4'; }, tally: i => { i.tally = { of: 60, n: 45 }; }, steps: i => L.setSteps(i, [{ text: 'a', done: true }, { text: 'b', done: false }]) };
const started = (text, due, d, begin) => { const s = L.empty(at(1)); L.capture(s, text, at(1)); const i = s.items[0]; i.due = `2026-06-0${due}`; i.touched = at(d); begin(i); s.day = L.dayOf(at(d)); return s; };
test('a weekly one that has been begun keeps its progress until its next turn, then starts afresh', () => {
  for (const [k, begin] of Object.entries(BEGIN)) {
    const s = started('weekly report every mon', 1, 4, begin), i = s.items[0], was = copy(i);
    for (const d of [5, 6, 7]) { L.rollover(s, at(d)); assert.deepEqual([i.due, copy(i)[k]], ['2026-06-01', was[k]], `${k}, day ${d}`); }
    L.rollover(s, at(8)); assert.equal(i.due, '2026-06-08'); assert.ok(!i.spent && !i.tally?.n && !i.steps?.some(x => x.done));
    assert.equal(i.left, was.left, 'a note is theirs');
  }
});
test('a daily one with steps, a count or a note waits a day, then is today’s, however long they were away', () => {
  for (const [k, begin] of Object.entries(BEGIN)) if (k !== 'spent') {
    const s = started('practice piano every day', 4, 4, begin), i = s.items[0];
    L.rollover(s, at(5)); assert.equal(i.due, '2026-06-04');
    const away = L.clean(copy(L.packed(s)), at(15)); L.rollover(away, at(15)); assert.equal(away.items[0].due, '2026-06-15');
    L.rollover(s, at(6)); assert.equal(i.due, '2026-06-06'); L.rollover(s, at(7)); assert.equal(i.due, '2026-06-07');
  }
});
test('worked on again, it waits again, and a clock that was wrong doesn’t hold it for months', () => {
  const s = started('practice piano every day', 4, 4, BEGIN.steps), i = s.items[0]; L.rollover(s, at(5)); i.days = { '2026-06-05': 6e5 };
  L.rollover(s, at(6)); assert.equal(i.due, '2026-06-04'); i.touched = at(5, 10, 11); L.rollover(s, at(7)); assert.equal(i.due, '2026-06-07');
});
test('progress comes back with the date when the clock is put right', () => {
  for (const [k, begin] of Object.entries(BEGIN)) {
    const s = started('practice piano every day', 4, 4, begin), was = copy(s.items[0]); L.rollover(s, at(5, 10, 11)); assert.notEqual(s.items[0].due, was.due);
    const back = L.clean(copy(L.packed(s)), at(4, 12)); L.rollover(back, at(4, 12)); assert.equal(back.items[0].due, was.due); assert.deepEqual(copy(back.items[0])[k], was[k], k);
  }
});
test('time spent doesn’t keep a daily one in the past, and its minutes are kept', () => {
  for (const text of ['piano every day', 'meds every weekday']) {
    const s = L.empty(at(1)); L.capture(s, text, at(1)); L.rollover(s, at(1)); const i = s.items[0];
    i.spent = 15 * 6e4; i.days = { '2026-06-01': 15 * 6e4 };
    L.rollover(s, at(2)); assert.equal(s.items[0].due, '2026-06-02', text); assert.deepEqual(copy(s.items[0]).days, { '2026-06-01': 15 * 6e4 });
  }
});
test('just after midnight is still the evening before, when repeats are moved on', () => {
  const s = L.empty(at(1)); L.capture(s, 'bins every mon', at(1)); s.items[0].due = '2026-06-01'; const night = new Date(2026, 5, 4, 0, 10).getTime();
  L.moveOn(s, night); assert.equal(s.items[0].due, '2026-06-01');
});
test('finishing the first of several on one device leaves the others’ reminder on another', () => {
  const s = L.empty(at(1)), [a, b] = L.add(s, 'a\nb', at(1)); a.remind = b.remind = at(2); L.move(s, a.id, 'done', at(1));
  const book = S.note({}, s.items, at(1)), r = { ['i-' + a.id]: { id: 'c:jt-a', at: at(2) } }, now = at(1, 12);
  assert.deepEqual(S.needless(s, book, [{ rings: r }], [], now).cut, []);
  assert.deepEqual(S.needless(s, book, [{ rings: { ...r, ['i-' + b.id]: { id: 'c:jt-b', at: at(2) } } }], [], now).cut, ['c:jt-a']);
});

test('an appointment that has just begun is still said, for ten minutes, and homework is not', () => {
  const now = new Date(2026, 5, 2, 16, 4).getTime(), s = L.empty(now); L.capture(s, 'dentist today 4pm\nessay today 4:02pm', new Date(2026, 5, 2, 12).getTime()); const d = s.items.find(i => i.text === 'dentist');
  assert.equal(L.justBegun(s, '', now).title, 'dentist'); assert.equal(L.justBegun(s, d.id, now), null, 'not the one being done'); assert.equal(L.justBegun(s, '', now + 7 * 6e4), null); assert.equal(L.justBegun(s, '', now - 5 * 6e4), null);
  L.move(s, d.id, 'done', now); assert.equal(L.justBegun(s, '', now), null);
});

test('what is next is still said between midnight and four', () => {
  const now = new Date(2026, 5, 3, 1).getTime(), s = L.empty(now); L.capture(s, 'Bus\nMovie', now); const [a, b] = s.items;
  Object.assign(a, { due: '2026-06-03', at: '01:30' }); Object.assign(b, { text: 'Movie with Sam', due: '2026-06-02', at: '23:58' });
  assert.equal(L.nextUp(s, '', now, null)?.title, a.text); assert.equal(L.justBegun(s, '', new Date(2026, 5, 3, 0, 3).getTime())?.title, 'Movie with Sam');
});

test('an appointment is not something to start early or catch up on, but a missed call can still be made', () => {
  const at = (d, h) => new Date(2027, 0, d, h).getTime(), s = L.empty(at(4, 9)); L.capture(s, 'dentist today 4pm p1\nlab report today\ncall grandma today 10am', at(4, 9)); const names = t => L.suggest(s, t).map(i => i.text), d = s.items.find(i => i.text === 'dentist');
  assert.equal(names(at(4, 9)).at(-1) !== 'lab report' && names(at(4, 9))[0], 'lab report'); assert.equal(names(at(4, 16))[0], 'dentist', 'while it is on'); assert.equal(names(at(5, 9)).at(-1), 'dentist');
  assert.equal(L.bygone(d, at(5, 9)), true); assert.equal(L.bygone(s.items.find(i => /grandma/.test(i.text)), at(5, 9)), false); assert.equal(L.waits(s.items.find(i => /lab/.test(i.text)), at(5, 9)), false);
});

test('two times a day makes a to-do for each, so neither reminder is lost', () => {
  const now = new Date(2027, 0, 4, 16, 10).getTime(), add = (x, set = {}, each = true) => L.capture(L.empty(now), x, now, set, { each }).map(i => [i.text, i.due.slice(5), i.at, !!i.repeat].join(' '));
  assert.deepEqual(add('pills 8am and 8pm daily'), ['pills 01-05 08:00 true', 'pills 01-04 20:00 true']);
  assert.deepEqual(add('meds 9am, 1pm and 6pm every day'), ['meds 01-05 09:00 true', 'meds 01-05 13:00 true', 'meds 01-04 18:00 true']);
  assert.deepEqual(add('meds at 8 and 10pm'), ['meds 01-04 20:00 false', 'meds 01-04 22:00 false']); assert.deepEqual(add('meds at 9 and 1pm'), ['meds 01-05 09:00 false', 'meds 01-05 13:00 false']);
  assert.deepEqual(add('8am and 8pm pills'), ['pills 01-05 08:00 false', 'pills 01-04 20:00 false']);
  for (const x of ['class 8am and lab 10am fri', 'sam 5pm and mia 6pm', 'read chapters 3 and 4', 'meet 9am-10am', 'vote 11/3 8pm', 'call mom 3 or 4pm']) assert.equal(add(x).length, 1, x);
  assert.deepEqual(add('call mom 3 or 4pm'), ['call mom 3-4pm 01-05 15:00 false']);
  assert.equal(add('pills 8am and 8pm daily', { at: '09:00' }).length, 1, 'a time picked by hand wins'); assert.equal(add('pills 8am and 8pm daily', {}, false).length, 1);
});

test('"every morning and night" is two to-dos', () => {
  const now = new Date(2027, 0, 4, 8).getTime(), add = x => L.capture(L.empty(now), x, now, {}, { each: true }).map(i => `${i.text}${i.repeat ? ' R' : ''}`);
  for (const x of ['meds every morning and night', 'meds morning and night every day', 'meds in the morning and at night every day', 'meds daily morning and night']) assert.deepEqual(add(x), ['meds in the morning R', 'meds at night R'], x);
  assert.equal(add('meds morning and night').length, 1); assert.equal(add('run every morning and fri').length, 1);
});
test('a backup still opens after a trip through email', () => {
  const now = Date.now(), s = L.empty(now); L.capture(s, 'call “mom” about the dentist\nbuy milk', now); s.pages = [{ id: 'n1', text: 'Bio', a: 'one\ntwo' }];
  const t = JSON.stringify(s), wrapped = t.replace(/(.{40,60}) /g, '$1\n'), same = x => { const r = L.rescue(x); assert.deepEqual([r.items.map(i => i.text), r.pages[0].a], [['call “mom” about the dentist', 'buy milk'], 'one\ntwo']); };
  assert.ok(wrapped.includes('\n')); for (const x of [t, `Here:\n${t}\n\nSent from my iPhone`, wrapped, wrapped.replace(/\n/g, '\r\n'), wrapped.replace(/\n/g, '\n> ')]) same(x);
  assert.equal(L.rescue(t.replace(/[“”]/g, '').replace(/"/g, '”')).items.length, 2);
  for (const x of ['', 'hello', '{}', '[]', t.slice(0, -30), undefined]) assert.equal(L.rescue(x), null);
});
