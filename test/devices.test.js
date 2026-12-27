// Two devices, each running the real sync.js, sharing a pretend Google Drive.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const L = require('../logic.js'), code = fs.readFileSync(path.join(__dirname, '..', 'sync.js'), 'utf8');
const drive = () => {
  const files = new Map();
  return { files, request: async (url, q = {}, o = {}) => {
    const id = url.split('/files/')[1];
    if (o.method === 'POST') { const { name } = JSON.parse(o.body); files.set(name, { name, text: '' }); return Response.json({ id: name }); }
    if (o.method === 'PATCH') { files.get(id).text = o.body; return Response.json({}); }
    return id ? new Response(files.get(id).text) : Response.json({ files: [...files.values()].map(f => ({ id: f.name, name: f.name })) });
  } };
};
function device(cloud, clock) {
  const kept = {}, d = { s: L.empty(clock.now), booked: {}, cut: [], lost: [] };
  class Clock extends Date { static now() { return clock.now; } }
  const g = { Logic: L, Auth: { user: () => ({ id: 'me' }), has: () => true }, Google: cloud, navigator: {}, crypto, Response, Date: Clock, localStorage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } },
    Remind: { rings: () => d.booked, cut: async ids => { d.cut.push(...ids); return ids; }, lost: ids => d.lost.push(...ids) } };
  vm.runInNewContext(code, g);
  d.mark = () => g.Sync.mark(d.s);
  d.sync = () => g.Sync.run(() => d.s, x => { d.s = x; });
  return d;
}
test('finishing something on one device cancels its reminder on the other, once it can’t be undone any more', async () => {
  const clock = { now: Date.now() }, cloud = drive(), phone = device(cloud, clock), laptop = device(cloud, clock);
  const [a, b] = L.add(phone.s, 'essay\nmilk', clock.now); a.remind = b.remind = clock.now + 36e5;
  phone.booked = { ['i-' + a.id]: { id: 'c:jt-a', at: a.remind }, ['i-' + b.id]: { id: 'c:jt-b', at: b.remind } };
  await phone.sync(); clock.now += 6e4; await laptop.sync();
  assert.equal(laptop.s.items.length, 2); assert.deepEqual(laptop.cut, [], 'nothing to cancel while it is still to do');
  L.move(laptop.s, a.id, 'done', clock.now);
  assert.equal(await laptop.sync(), 'soon'); assert.deepEqual(laptop.cut, []);
  clock.now += 16e3; await laptop.sync(); assert.deepEqual(laptop.cut, ['c:jt-a']);
  await laptop.sync(); assert.equal(laptop.cut.length, 1, 'only once');
  await phone.sync(); assert.ok(phone.lost.includes('c:jt-a'), 'the phone hears of it'); assert.equal(L.get(phone.s, a.id).state, 'done');
  assert.ok(![...cloud.files.values()].some(f => f.text.includes('undefined')));
});
test('a repeat done on one device keeps its next reminders on the other', async () => {
  const clock = { now: new Date(2026, 5, 1, 8).getTime() }, cloud = drive(), phone = device(cloud, clock), laptop = device(cloud, clock);
  const [i] = L.add(phone.s, 'pills', clock.now); L.plan(i, { due: '2026-06-01', at: '09:00', repeat: { n: 1, unit: 'day' } }, clock.now); i.remind = L.moment(i);
  phone.booked = Object.fromEntries(L.notices(phone.s, clock.now).jobs.map(j => [j.key, { id: 'c:' + j.at, at: j.at }])); const first = 'c:' + i.remind;
  await phone.sync(); await laptop.sync(); L.move(laptop.s, i.id, 'done', clock.now); await laptop.sync(); clock.now += 16e3; await laptop.sync();
  assert.deepEqual(laptop.cut, [first]);
});
test('once both are up to date, nothing more is sent', async () => {
  const clock = { now: Date.now() }, cloud = drive(), a = device(cloud, clock), b = device(cloud, clock); let sent = 0;
  const [x] = L.add(a.s, 'one\ntwo', clock.now); L.plan(x, { due: '2026-06-01', pri: 2 }, clock.now); await a.sync(); await b.sync(); await a.sync();
  const ask = cloud.request; cloud.request = (u, q, o) => { if (o?.method) sent++; return ask(u, q, o); };
  for (const d of [a, b, a, b]) { clock.now += 1e5; await d.sync(); }
  assert.equal(sent, 0); assert.equal(b.s.items.length, 2);
});
test('changes made offline are dated when made, in every list, so an old one doesn’t beat a newer one', async () => {
  const thing = { routines: { steps: [{ text: 'x' }] }, stickies: { tab: 'home' }, pages: {}, items: {} };
  for (const [k, more] of Object.entries(thing)) {
    const clock = { now: Date.now() }, cloud = drive(), phone = device(cloud, clock), laptop = device(cloud, clock);
    const say = (d, text) => { d.s = L.clean({ ...d.s, [k]: [{ id: 'a', ...more, text, title: text }] }, clock.now); }, got = d => JSON.stringify(d.s[k]);
    say(phone, 'first'); assert.ok(got(phone)?.includes('first'), k); await phone.sync(); await laptop.sync(); assert.ok(got(laptop)?.includes('first'), `${k} reach the other device`);
    clock.now += 6e4; say(phone, 'old, offline'); phone.mark();
    clock.now += 6e4; say(laptop, 'newer'); laptop.mark(); await laptop.sync();
    clock.now += 6e4; await phone.sync(); await laptop.sync();
    for (const d of [phone, laptop]) assert.ok(got(d).includes('newer') && (k === 'pages' || !got(d).includes('offline')), `mark() in sync.js leaves out “${k}”`);
  }
});
test('a note changed on two devices apart keeps both sets of words, once', async () => {
  for (const first of ['phone', 'laptop']) {
    const clock = { now: Date.now() }, cloud = drive(), phone = device(cloud, clock), laptop = device(cloud, clock);
    const say = (d, a) => { clock.now += 6e4; d.s = L.clean({ ...d.s, pages: a === null ? [] : [{ id: 'a', kind: 'page', text: 'Bio', a, touched: clock.now }] }, clock.now); d.mark(); };
    const said = d => d.s.pages.map(p => [p.text, p.a]).sort(), both = async (...ds) => { for (const d of ds) { clock.now += 6e4; await d.sync(); } };
    say(phone, 'start'); await both(phone, laptop, phone);
    say(phone, 'from the phone'); say(laptop, 'from the laptop');
    const order = first === 'phone' ? [phone, laptop] : [laptop, phone];
    await both(...order, ...order);
    const want = [['Bio (other copy)', 'from the phone'], ['Bio', 'from the laptop']];
    assert.deepEqual([said(phone), said(laptop)], [want, want], `${first} first`);
    // Changed on one device only: no copy. Nor when the later one has every word of the earlier.
    say(phone, 'start'); await both(phone, laptop, phone); assert.equal(phone.s.pages.filter(p => p.id === 'a').length, 1); const n = phone.s.pages.length;
    say(phone, 'start\nmore'); say(laptop, 'start\nmore\nand more'); await both(...order, ...order);
    assert.deepEqual([phone.s.pages.length, laptop.s.pages.length], [n, n]);
  }
});
test('what is stored about each to-do is spelled out, so an older version doesn’t take it for a change of its own', () => {
  const S = require('../sync.js'), [i] = L.add(L.empty(1), 'milk', 1), p = { who: 'x', device: 'd', book: S.note({}, [i], 1) };
  assert.deepEqual(JSON.parse(S.keepable(p)).book[i.id].item, JSON.parse(JSON.stringify(i)));
  // A very long list is stored short: it has to fit.
  const big = { ...p, book: S.note({}, Array.from({ length: 5000 }, (_, k) => ({ ...i, id: `k${k}` })), 1) };
  assert.ok(S.keepable(big).length < 1e6);
});
test('“enough for today” running out overnight doesn’t undo what was finished on another device', () => {
  const S = require('../sync.js'), eve = new Date(2026, 5, 17, 20).getTime(), morn = eve + 12 * 36e5;
  const s = L.empty(eve), [x, y] = L.add(s, 'essay\nmilk', eve); L.enough(s, x.id, eve); y.enough = { day: L.dayOf(eve), kind: 'mins', n: 20, from: 0 };
  const book = S.note({}, s.items, eve), other = JSON.parse(JSON.stringify(book));
  for (const id of [x.id, y.id]) { const { off, enough, ...item } = other[id].item; other[id] = { at: eve + 36e5, item: { ...item, state: 'done', doneAt: eve + 36e5 } }; }
  L.rollover(s, morn);
  assert.deepEqual(S.combine(s, book, [other], morn).state.items.map(i => i.state), ['done', 'done']);
});
