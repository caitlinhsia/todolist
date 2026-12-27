const test = require('node:test'), assert = require('node:assert'), K = require('../keep.js'), L = require('../logic.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), J = JSON.stringify;
const full = () => L.clean({ items: [{ id: 'a', text: 'Essay', state: 'later', made: 1, est: 25, url: 'https://classroom.google.com/c/1', tally: { of: 40, n: 7 }, spread: { on: true, day: '2026-06-17', n: 5 } }, { id: 'b', text: 'Milk', state: 'later', made: 2 }],
  pages: [{ id: 'p', kind: 'page', text: 'Biology', body: 'Cells' }], stickies: [{ id: 'n', text: 'Locker 4417', tab: 'home' }], shade: 'dark', keys: false }, NOW);
// What the version from before all these does to a save.
const older = s => { const o = JSON.parse(J(s)); for (const k of ['pages', 'stickies', 'shade', 'hum', 'loud', 'keys', 'voice', 'sets', 'shown']) delete o[k]; for (const i of o.items) for (const k of ['url', 'est', 'links', 'tally', 'spread']) delete i[k]; o.v = 1; return o; };

test('going back a version and forward again loses nothing', () => {
  const s = full(), back = older(s);
  assert.deepEqual(L.clean(JSON.parse(K.mend(J(back), J(s))), NOW), s);
});
test('what was done in the older version stays done', () => {
  const s = full(), back = older(s);
  back.items = [{ ...back.items[0], text: 'Essay, page 2', state: 'done' }, { id: 'c', text: 'New', state: 'later' }];
  const out = JSON.parse(K.mend(J(back), J(s)));
  assert.deepEqual(out.items.map(i => [i.id, i.text, i.est]), [['a', 'Essay, page 2', 25], ['c', 'New', undefined]]); // Milk was deleted there
  assert.equal(out.pages[0].text, 'Biology');
});
test('nothing is touched when nothing went back, or there is no spare', () => {
  const s = full();
  assert.equal(K.mend(J(s), J({ ...s, pages: [{ id: 'old' }] })), '');
  for (const x of [null, '', 'x', '{}', '[]', J(older(s))]) assert.equal(K.mend(J(older(s)), x), '');
  for (const x of [null, 'x', '{}', 'null']) assert.equal(K.mend(x, J(s)), '');
});
test('notes deleted on purpose don’t come back', () => {
  const s = full(); s.pages = [];
  assert.deepEqual(JSON.parse(K.mend(J(older(s)), J(s))).pages, []);
});
test('every new thing on a save is known to keep.js', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'logic.js'), 'utf8');
  const optional = [...new Set([...src.matchAll(/^    if \(.*?\) s\.([a-z]+) = /gm)].map(m => m[1]))], before = ['moved', 'by', 'routines', 'run', 'gone', 'focus', 'rest', 'buzz', 'every'];
  const keep = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'keep.js'), 'utf8');
  assert.deepEqual(optional.filter(k => !before.includes(k) && !keep.includes(`'${k}'`)), []);
});
test('nothing starts, or saves, unless every file arrived', () => {
  const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const app = read('app.js'), makes = fs => fs.flatMap(f => [...read(f).matchAll(/\broot\.([A-Z]\w+) = /g)].map(m => m[1])).sort(), asks = [...app.matchAll(/^ *if \(missing\(\[(.*?)\]/gm)].map(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]));
  const files = [...read('index.html').matchAll(/<script [^>]*src="([^"]+)"/g)].map(m => m[1]), late = /\.\.\.\[([^\]]*)\]\.map\(f => \{ const e = document\.createElement\('script'\)/.exec(app)[1].match(/\w+\.js/g);
  assert.ok(files.length > 25);
  assert.deepEqual(asks, [makes(files), makes(late)]);
  // The last few are asked for by app.js, so the page doesn't name them. They still have to be there offline.
  const kept = /FILES = \[(.*?)\]/s.exec(read('sw.js'))[1], styles = [...read('index.html').matchAll(/data-later="([^"]+)"/g)].map(m => m[1]);
  assert.ok(styles.length); assert.deepEqual([...late, ...styles].filter(x => !kept.includes(`'${x}'`)), []);
  // Without one of its parts, logic.js would find every save unreadable.
  const run = root => require('node:vm').runInNewContext(read('logic.js'), { ...root });
  const all = { When: {}, Routines: {}, Stickies: {}, Notes: {}, Tally: {}, Pace: {} };
  run(all);
  for (const k of Object.keys(all)) assert.throws(() => run({ ...all, [k]: undefined }), /missing/, k);
});
