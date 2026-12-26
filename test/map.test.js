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
test('nothing can be moved into itself or its own branch', () => {
  const { topics } = M.tree([it('a', '', 'note'), it('b', 'a'), it('c', 'b'), it('d', '', 'note')]);
  assert.deepEqual(M.places(topics, 'b').map(p => [p.id, p.depth]), [['a', 0], ['d', 0]]);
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
