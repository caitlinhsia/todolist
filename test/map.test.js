const test = require('node:test'), assert = require('node:assert');
const M = require('../map.js');
let made = 0;
const it = (id, parent = '', state = 'inbox') => ({ id, text: id, parent, state, made: made++ });
const names = ns => ns.map(n => n.kids.length ? { [n.item.id]: names(n.kids) } : n.item.id);

test('topics hold things; to-dos without a place wait in the tray', () => {
  const t = M.tree([it('school', '', 'note'), it('essay', 'school'), it('sources', 'essay'), it('milk')]);
  assert.deepEqual(names(t.topics), [{ school: [{ essay: ['sources'] }] }]);
  assert.deepEqual(t.loose.map(i => i.id), ['milk']);
});
test('loops and missing parents lose nothing and never hang', () => {
  const t = M.tree([it('a', 'b', 'note'), it('b', 'a', 'note'), it('self', 'self'), it('orphan', 'gone'), it('under', 'a')]);
  const all = [...JSON.stringify(names(t.topics)).matchAll(/\w+/g)].map(m => m[0]).concat(t.loose.map(i => i.id)).sort();
  assert.deepEqual(all, ['a', 'b', 'orphan', 'self', 'under']);
});
test('done things are hidden unless something unfinished hangs from them', () => {
  const items = [it('t', '', 'note'), it('old', 't', 'done'), it('half', 't', 'done'), it('rest', 'half'), it('gone', '', 'done')];
  assert.deepEqual(names(M.tree(items).topics), [{ t: [{ half: ['rest'] }] }]);
  assert.deepEqual(names(M.tree(items, { done: true }).topics), [{ t: ['old', { half: ['rest'] }] }]);
});
test('the map keeps its order when the list is reordered', () => {
  const items = [it('a', '', 'note'), it('b', '', 'note'), it('c', '', 'note')];
  assert.deepEqual(names(M.tree([...items].reverse()).topics), names(M.tree(items).topics));
});
test('everything under a thing is found, however deep, and a loop ends', () => {
  assert.deepEqual(M.under([it('a'), it('b', 'a'), it('c', 'b', 'done'), it('d')], 'a'), ['b', 'c']);
  assert.deepEqual(M.under([it('a', 'b'), it('b', 'a')], 'a'), ['b']);
});
test('topics keep their side when others come and go', () => {
  const [a, b, c] = [it('a', '', 'note'), it('b', '', 'note'), it('c', '', 'note')], slots = {}, look = items => Object.fromEntries(M.tree(items, { slots }).topics.map(n => [n.item.id, n.slot]));
  assert.deepEqual(look([a, b, c]), { a: 0, b: 1, c: 2 });
  assert.deepEqual(look([b, c]), { b: 1, c: 2 });
  assert.deepEqual(look([it('d', '', 'note'), b, c]), { d: 0, b: 1, c: 2 });
});
test('a to-do can be put on the map by itself', () => {
  const t = M.tree([{ ...it('milk'), onmap: true }, it('eggs')]);
  assert.deepEqual([names(t.topics), t.loose.map(i => i.id)], [['milk'], ['eggs']]);
});
test('a dragged thing stays where it was put, takes its own things along, and only on that kind of screen', () => {
  const items = [{ ...it('t', '', 'note'), spot: { w: [-300, 80] } }, it('k', 't'), it('u', '', 'note')], size = () => ({ w: 80, h: 44 });
  const { at } = M.layout(M.tree(items).topics, size, { wide: true });
  assert.deepEqual([at.t.x + 40, at.t.y + 22], [-300, 80]);
  assert.ok(at.k.x + 80 <= at.t.x, 'its things are on the far side of it');
  assert.notEqual(M.layout(M.tree(items).topics, size, { wide: false }).at.t.x + 40, -300);
});
test('where things were put survives a save, and nonsense does not', () => {
  const L = require('../logic.js'), s = L.clean({ hub: 'Life', items: [{ id: 'a', text: 'a', onmap: true, spot: { w: [1, 2], n: ['x', 2] } }, { id: 'b', text: 'b', onmap: 1, spot: { w: [NaN, 1] } }] }, 1e12);
  assert.deepEqual([s.hub, s.items[0].onmap, s.items[0].spot], ['Life', true, { w: [1, 2] }]);
  assert.ok(!('spot' in s.items[1]) && !('onmap' in s.items[1]));
});
test('no two things overlap, wide or narrow, and folding hides a branch', () => {
  const items = [];
  for (let t = 0; t < 7; t++) { items.push(it('t' + t, '', 'note')); for (let k = 0; k < t; k++) { items.push(it(`t${t}k${k}`, 't' + t)); if (k % 2) items.push(it(`t${t}k${k}s`, `t${t}k${k}`)); } }
  const { topics } = M.tree(items), size = id => ({ w: 60 + id.length * 17, h: 44 + id.length % 3 * 18 });
  for (const wide of [true, false]) {
    const { at, lines } = M.layout(topics, size, { wide }), b = Object.values(at);
    assert.equal(b.length, items.length + 1); assert.equal(lines.length, items.length);
    b.forEach((p, i) => b.slice(i + 1).forEach(q => assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y)));
    assert.ok(!('t6k0' in M.layout(topics, size, { wide, closed: new Set(['t6']) }).at));
  }
});
test('several maps sit side by side without touching, and can be dragged to overlap', () => {
  const hub = (id, more) => ({ ...it(id, '', 'note'), hub: true, ...more }), items = [it('a', '', 'note'), hub('m'), it('b', 'm', 'note'), it('c', 'b'), hub('n')], size = () => ({ w: 90, h: 44 });
  const maps = xs => { const t = M.tree(xs); return [{ id: '', kids: t.topics }, ...t.hubs.map(m => ({ ...m, id: m.item.id }))]; };
  assert.deepEqual(maps(items).map(m => [m.id, names(m.kids)]), [['', ['a']], ['m', [{ b: ['c'] }]], ['n', []]]);
  for (const wide of [true, false]) {
    const b = Object.values(M.sheet(maps(items), size, { wide }).at);
    b.forEach((p, i) => b.slice(i + 1).forEach(q => assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y)));
  }
  const at = M.sheet(maps([it('a', '', 'note'), hub('m', { spot: { w: [10, 20] } })]), size).at;
  assert.deepEqual([at.m.x + 45, at.m.y + 22], [10, 20]);
});
test('the picture on the home page never carries any typed words', () => {
  assert.ok(!M.sketch([{ ...it('x', '', 'note'), text: '<script>secret' }]).includes('secret'));
});

const Lg = require('../logic.js'), S = require('../sync.js');
const thing = (id, parent = '', state = 'note', x = {}) => ({ id, text: id, parent, state, made: 1, ...x });
const saved = items => Lg.clean({ ...Lg.empty(1e12), items }, 1e12);
test('deleting a map takes everything on it, and nothing else', () => {
  const s = saved([thing('a'), thing('b', 'a', 'later'), thing('h', '', 'note', { hub: true }), thing('p', 'h'), thing('q', 'p', 'later'), thing('l', '', 'later')]);
  s.hub = 'Mine';
  Lg.wipe(s, 'h'); assert.deepEqual(s.items.map(i => i.id), ['a', 'b', 'l']);
  Lg.wipe(s, ''); assert.deepEqual(s.items.map(i => i.id), ['l']);
  assert.deepEqual(M.maps(s.items, s.hub), []);
  assert.deepEqual(M.maps(Lg.clean(JSON.parse(JSON.stringify(s)), 1e12).items, s.hub), []);
});
test('to-dos can be kept when their map is deleted, and finished things always are', () => {
  const s = saved([thing('a'), thing('b', 'a', 'later', { spot: { w: [1, 2] } }), thing('d', 'b', 'done', { doneAt: 1e12 }), thing('o', '', 'later', { onmap: true })]);
  Lg.wipe(s, '', false);
  assert.deepEqual(s.items.map(i => [i.id, i.parent, i.spot, i.onmap]), [['b', '', undefined, undefined], ['d', '', undefined, undefined], ['o', '', undefined, undefined]]);
  assert.deepEqual(M.maps(s.items, s.hub), []);
  const t = saved([thing('a'), thing('b', 'a', 'later'), thing('d', 'b', 'done', { doneAt: 1e12 })]);
  Lg.wipe(t, ''); assert.deepEqual(t.items.map(i => i.id), ['d']);
});
test('deleting everything by hand is not undone by sync, but a lost save still is', () => {
  const s = saved([thing('h', '', 'note', { hub: true }), thing('p', 'h')]), r = S.combine(s, {}, [], 1e12);
  Lg.wipe(r.state, 'h');
  const after = Lg.clean(JSON.parse(JSON.stringify(r.state)), 1e12);
  assert.equal(S.combine(after, r.book, [], 1e12 + 9).state.items.length, 0);
  assert.equal(S.combine(Lg.empty(1e12), r.book, [], 1e12 + 9).state.items.length, 2);
});

test('two things can be connected once, whichever way round, and never a thing to itself', () => {
  const s = saved([thing('a'), thing('b', 'a'), thing('h', '', 'note', { hub: true })]), had = s.items.map(i => i.parent);
  assert.ok(Lg.link(s, 'a', 'h')); assert.ok(!Lg.link(s, 'h', 'a')); assert.ok(!Lg.link(s, 'a', 'a')); assert.ok(!Lg.link(s, 'a', 'gone'));
  assert.ok(Lg.link(s, '', 'b'), 'the first middle'); assert.ok(!Lg.link(s, 'b', ''));
  assert.deepEqual(s.items.map(i => i.parent), had);
  Lg.relabel(s, 'h', 'a', '  because   of '); assert.equal(Lg.linkOf(s, 'h', 'a').link.text, 'because of');
  const back = Lg.clean(JSON.parse(JSON.stringify(s)), 1e12); assert.deepEqual(back.items, s.items);
  Lg.unlink(s, 'h', 'a'); Lg.unlink(s, '', 'b'); assert.ok(s.items.every(i => !('links' in i)));
});
test('connections go with what they were joined to', () => {
  const s = saved([thing('a'), thing('b', 'a'), thing('h', '', 'note', { hub: true }), thing('p', 'h')]);
  Lg.link(s, 'a', 'p'); Lg.link(s, 'h', 'b'); Lg.link(s, 'p', '');
  Lg.remove(s, 'p'); assert.equal(Lg.linkOf(s, 'a', 'p'), null);
  Lg.link(s, 'h', ''); Lg.wipe(s, ''); assert.deepEqual(s.items.map(i => [i.id, i.links]), [['h', undefined]]);
});
test('nonsense connections are cleaned away', () => {
  const s = saved([thing('a', '', 'note', { links: [{ to: 'b', text: 5 }, { to: 'b' }, { to: 'a' }, { to: 'gone' }, null, { to: 7 }, 'b'] }), thing('b', '', 'note', { links: [{ to: 'a', text: 'twice' }] }), thing('c', '', 'note', { links: 'no' })]);
  assert.deepEqual(s.items.map(i => i.links), [[{ to: 'b' }], undefined, undefined]);
});
test('connections reach other devices', () => {
  const s = saved([thing('a'), thing('b')]), one = S.combine(s, {}, [], 1e12), two = S.combine(Lg.empty(1e12), {}, [one.book], 1e12);
  Lg.link(two.state, 'a', 'b'); Lg.relabel(two.state, 'a', 'b', 'why');
  const sent = S.combine(two.state, two.book, [], 1e12 + 5), got = S.combine(one.state, one.book, [sent.book], 1e12 + 9);
  assert.equal(Lg.linkOf(got.state, 'a', 'b').link.text, 'why');
});
test('a connection bends round what is in its way', () => {
  const box = (x, y) => ({ x, y, w: 80, h: 40 }), boxes = { a: box(0, 0), b: box(400, 0), c: box(200, 0) }, t = M.tie(boxes, 'a', 'b');
  const pts = [...t.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
  assert.ok(pts.length > 5 && pts.every(([x, y]) => !(x > 200 && x < 280 && y > 0 && y < 40)));
  assert.ok(!/NaN/.test(M.tie({ a: box(0, 0), b: box(0, 0) }, 'a', 'b').d));
});
test('a thing in the list has the colour its topic was given, and none until then', () => {
  const n = (id, parent = '', o = {}) => ({ id, parent, text: id, state: 'note', made: 1, ...o }), items = [n('a'), n('b', '', { hue: 3 }), n('x', 'b', { state: 'later' }), n('y', 'x', { state: 'today' }), n('alone', '', { state: 'later' })];
  const slots = {}, c = M.colours(items, slots);
  assert.deepEqual([c.get('b'), c.get('x'), c.get('y'), c.has('a')], [2, 2, 2, false]);
  assert.equal(c.has('alone'), false);
  assert.equal(M.colours(items.filter(i => i.id !== 'a'), slots).get('x'), c.get('x'), 'and keeps it when another goes');
});

test('a detail keeps clear of the lines', () => {
  const n = (id, parent, o = {}) => ({ id, parent, text: id, state: 'note', made: made++, ...o }), items = [n('a', ''), n('b', ''), n('c', ''), n('d', ''), ...['a', 'b', 'c', 'd'].flatMap(p => [n(`${p}1`, p), n(`${p}2`, p)])];
  // A topic 80 wide with a detail 150 wide, 40 tall, under it or over it.
  const size = id => id === '' ? { w: 104, h: 84 } : id.length > 1 ? { w: 60, h: 40 } : { w: 178, h: 85, mw: 80, mh: 40, dy: 0, inset: 28 };
  for (const wide of [true, false]) {
    const { at, lines } = M.layout(M.tree(items).topics, size, { wide });
    for (const k of ['a', 'b', 'c', 'd']) {
      const p = at[k], x = p.dir > 0 ? p.x + p.inset : p.x + p.w - p.inset - 150, y = p.over ? p.y : p.y + 45;
      for (const l of lines.filter(l => !l.fill)) {
        const v = l.d.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), [x0, y0, x1, y1, x2, y2, x3, y3] = v.slice(-8);
        for (let t = 0; t <= 1; t += .02) { const u = 1 - t, px = u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, py = u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3; assert.ok(!(px > x + 1 && px < x + 149 && py > y + 1 && py < y + 39), `${wide} ${k} ${l.id}`); }
      }
    }
  }
});
