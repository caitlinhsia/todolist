// The live version's own code and data (live.json) against the code here: moving up, going back, and up again.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const L = require('../logic.js'), S = require('../sync.js'), K = require('../keep.js'), live = require('./live.json');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), J = JSON.stringify, plain = x => JSON.parse(J(x)), DAY = 864e5;
// The save has dates in local time, so the clock is set to the same day wherever this runs.
const NOW = new Date(2026, 11, 26, 15).getTime();
const old = {}, need = f => old[f] ||= (() => { const m = { exports: {} }; vm.runInThisContext(`(function(module,exports,require){${live.files[f]}\n})`, { filename: `live/${f}` })(m, m.exports, x => need(x.replace('./', ''))); return m.exports; })();
const OL = need('logic.js'), OS = need('sync.js');
const byId = s => Object.fromEntries(s.items.map(i => [i.id, i])), up = raw => L.clean(plain(raw), NOW), stored = s => J(L.packed(s));
// Everything a newer save can have that the live one has never heard of.
const rich = () => {
  const s = up(live.save), i = byId(s);
  Object.assign(s, { pages: [{ id: 'p1', kind: 'page', text: 'Biology', made: 1, touched: 2, a: 'Cells have walls' }], stickies: [{ id: 'n1', text: 'Locker 4417', tab: 'home' }], shade: 'dark', hum: 'rain', loud: 8, voice: true, keys: false, sets: { on: true, of: 3, mins: 20, rest: 5 } });
  i.forty.tally = { of: 40, n: 7 }; i.milk.est = 20; i['t-bio'].links = [{ to: 't-his', text: 'both' }];
  return L.clean(s, NOW);
};

test('nothing in the live version’s save is lost or changed by moving up', () => {
  const s = plain(up(live.save)), was = plain(live.save);
  assert.ok(was.items.length > 25 && was.routines.length === 2 && was.focus);
  assert.deepEqual(byId(s), byId(was)); assert.deepEqual(s.items.map(i => i.id), was.items.map(i => i.id));
  for (const k of Object.keys(was)) if (!['v', 'items'].includes(k)) assert.deepEqual(s[k], was[k], k);
  // And again, through what is really stored.
  assert.deepEqual(plain(up(JSON.parse(stored(up(live.save))))), s);
});
test('going back, and up again, brings everything with it', () => {
  const s = rich(), kept = stored(s), back = OL.clean(JSON.parse(kept), NOW);
  assert.deepEqual(byId(plain(back)), byId(plain(OL.clean(plain(live.save), NOW))), 'the live version reads its own things as before');
  OL.add(back, 'Added there', NOW); back.items.find(i => i.id === 'milk').text = 'Buy oat milk';
  const again = up(JSON.parse(K.mend(J(back), kept)));
  assert.deepEqual(plain({ ...again, items: 0 }), plain({ ...s, items: 0 }));
  const a = byId(plain(again)), b = byId(plain(s));
  assert.equal(a.milk.text, 'Buy oat milk'); assert.equal(a.milk.est, 20);
  assert.equal(again.items.length, s.items.length + 1);
  for (const id of Object.keys(b)) if (id !== 'milk') assert.deepEqual(a[id], b[id], id);
});
test('a repeat finished in the live version starts counting afresh', () => {
  const s = rich(); s.items.find(i => i.id === 'gym').tally = { of: 10, n: 6 };
  const kept = stored(s), back = OL.clean(JSON.parse(kept), NOW);
  OL.move(back, 'gym', 'done', NOW);
  assert.deepEqual(up(JSON.parse(K.mend(J(back), kept))).items.find(i => i.id === 'gym').tally, { of: 10, n: 0 });
});
test('a tab still on the live version doesn’t take notes away from one on the new version', () => {
  // The same steps as catchUp() in app.js.
  const mine = rich(), base = stored(mine), theirs = OL.clean(JSON.parse(base), NOW);
  OL.add(theirs, 'Added in the other tab', NOW);
  const joined = L.clean(L.join(JSON.parse(base), L.packed(up(JSON.parse(K.mend(J(theirs), base) || J(theirs)))), L.packed(mine)), NOW);
  assert.equal(joined.pages[0].text, 'Biology'); assert.equal(joined.stickies.length, 1); assert.equal(joined.items.find(i => i.id === 'forty').tally.n, 7);
  assert.ok(joined.items.some(i => i.text === 'Added in the other tab'));
  assert.match(read('app.js'), /parse\(Keep\.mend\(raw, base\) \|\| raw\)/);
});
test('syncing: after going back, an old copy doesn’t beat a newer change from another device', () => {
  const s = up(live.save), book = JSON.parse(S.keepable({ book: S.note({}, s.items, NOW - 1e6) })).book, laptop = plain(book);
  laptop.milk = { at: NOW - 5000, item: { ...laptop.milk.item, state: 'done', doneAt: NOW - 5000 } };
  const r = OS.combine(OL.clean(JSON.parse(stored(s)), NOW), book, [laptop], NOW);
  assert.equal(r.state.items.find(i => i.id === 'milk').state, 'done');
  assert.deepEqual(Object.keys(r.book).filter(id => r.book[id].at === NOW), []);
});
test('syncing: a phone on the live version and a laptop on the new one agree', () => {
  const phone = OL.clean(plain(live.save), NOW), laptop = up(live.save), a = OS.combine(phone, {}, [], NOW - 9000);
  laptop.items.find(i => i.id === 'rent').text = 'Pay the rent';
  const b = S.combine(laptop, S.note({}, up(live.save).items, NOW - 9000), [plain(a.book)], NOW), c = OS.combine(a.state, a.book, [plain(b.book)], NOW + 1000);
  assert.equal(c.state.items.find(i => i.id === 'rent').text, 'Pay the rent');
  assert.deepEqual(byId(plain(c.state)), byId(plain(b.state)));
});
test('on a poor connection, app.js stops before it touches the list, whichever file is missing', () => {
  const app = read('app.js'), names = [.../^if \(missing\(\[(.*?)\]/m.exec(app)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
  assert.ok(names.length > 25);
  for (const lost of names) {
    let reloads = 0; const wrote = [], page = {}, store = new Map();
    const root = { ...Object.fromEntries(names.filter(n => n !== lost).map(n => [n, { stop() {} }])), Date, location: { reload: () => reloads++ }, setTimeout: f => f(), document: { getElementById: id => page[id] ||= {} },
      sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, localStorage: { getItem: () => J(live.save), setItem: k => wrote.push(k), removeItem: k => wrote.push(k) } };
    assert.throws(() => vm.runInNewContext(app, root), /missing/, lost);
    assert.equal(reloads, 1); assert.throws(() => vm.runInNewContext(app, root), /missing/);
    assert.equal(reloads, 1, 'only once by itself'); assert.match(page.view.innerHTML, /Try again/); assert.deepEqual(wrote, []);
  }
});

test('ideas under a topic stay ideas in the live version, and come back as they were', () => {
  const s = up(live.save), [a] = L.add(s, 'membrane', NOW), [b] = L.add(s, 'lipids', NOW + 1);
  Object.assign(a, { state: 'note', parent: 't-bio', hue: 3, about: 'What goes in and out' }); Object.assign(b, { state: 'note', parent: a.id });
  const kept = stored(L.clean(s, NOW)), back = OL.clean(JSON.parse(kept), NOW), again = up(JSON.parse(K.mend(J(back), kept)));
  for (const x of [back, again]) for (const [i, p] of [[a, 't-bio'], [b, a.id]]) assert.deepEqual([byId(x)[i.id].state, byId(x)[i.id].parent], ['note', p]);
  assert.deepEqual([byId(again)[a.id].hue, byId(again)[a.id].about], [3, 'What goes in and out'], 'its colour and detail too');
  assert.equal(again.items.length, live.save.items.length + 2);
  for (const i of live.save.items) assert.deepEqual(plain(byId(again)[i.id]), plain(byId(up(live.save))[i.id]), i.id);
});
