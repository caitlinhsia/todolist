const test = require('node:test'), assert = require('node:assert');
const N = require('../notes.js'), L = require('../logic.js'), Sync = require('../sync.js');
const NOW = new Date(2026, 5, 17, 15).getTime(), p = { id: 'a', kind: 'cards', text: 'Spanish', made: NOW, touched: NOW, rows: [{ q: 'dog', a: 'perro' }, {}, { q: 'cat' }] };

test('kept by saves and backups, and absent when never used', () => {
  assert.ok(!('pages' in L.clean(L.empty(NOW), NOW)));
  const s = L.empty(NOW); N.put(s, p);
  assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s)), NOW).pages, [p]); // the empty card in the middle keeps the others in place
  N.remove(s, 'a'); assert.deepEqual(L.clean(s, NOW).pages, []);
});
test('anything can be handed in', () => {
  for (const x of [undefined, null, 'x', 5, {}]) assert.equal(N.tidy(x), null);
  assert.deepEqual(N.tidy([null, 3, {}, { id: 'b' }, { id: '__proto__', text: 'x' }, { id: '"><b>', text: 'x' }, { id: 'c', text: ' ' }, p, p], NOW), [p]);
  assert.deepEqual(N.tidy([{ id: 'b', kind: 'constructor', text: 'x', a: 5, rows: [{ q: 'x' }], sum: '', junk: 1 }], NOW), [{ id: 'b', kind: 'page', text: 'x', made: NOW, touched: NOW }]);
  assert.equal(N.tidy([{ id: 'b', kind: 'map', text: 'x' }], NOW)[0].kind, 'page');
  assert.deepEqual(N.tidy([{ id: 'b', kind: 'compare', text: 'x', cols: ['a', 3, 'c'], rows: [{ q: 'size', c: 'big' }, {}] }], NOW)[0], { id: 'b', kind: 'compare', text: 'x', made: NOW, touched: NOW, rows: [{ q: 'size', c: 'big' }], cols: ['a', '', 'c'] });
  const long = N.tidy([{ id: 'b', text: 'x'.repeat(119) + '😀', a: 'y'.repeat(50000) }], NOW)[0]; assert.equal(long.text, 'x'.repeat(119)); assert.equal(long.a.length, 40000);
  const once = N.tidy([p, { id: 'z', a: 'hello' }], NOW); assert.deepEqual(N.tidy(once, NOW + 5), once);
});
test('finding: every word, in any order, whatever the accents and capitals', () => {
  assert.ok(N.match('Café notes for Maya’s trip', 'CAFE maya\'s')); assert.ok(!N.match('cats', 'cats dogs')); assert.ok(!N.match('cats', '  '));
  const long = { text: 'T', a: `first\n${'word '.repeat(30)}osmosis ${'end '.repeat(30)}` };
  assert.match(N.excerpt(long, 'osmosis'), /^….*osmosis.*…$/); assert.ok(N.excerpt(long, 'osmosis').length <= 92);
  assert.equal(N.excerpt({ text: 'Osmosis', a: 'water' }, 'osmosis'), 'water'); assert.equal(N.excerpt({ text: 'Osmosis' }, 'osmosis'), '');
});
test('a note without a title is known by its first line', () => {
  assert.equal(N.title({ text: ' ', a: '\n- Photosynthesis\nmore' }), 'Photosynthesis'); assert.equal(N.title({ text: '' }), 'Untitled'); assert.equal(N.title({ text: '', cols: ['Cats', ''], a: 'x' }), 'Cats');
  assert.deepEqual(N.lines({ a: '1. one\n\n• two', rows: [{ q: 'three', a: 'four\nfive' }], sum: 'six' }), ['one', 'two', 'three', 'four', 'five', 'six']);
});
test('only cards with both sides are practised', () => assert.deepEqual(N.ready({ rows: [{ q: 'a', a: 'b' }, { q: 'x' }, {}, { q: 'c', a: 'd' }] }), [0, 3]));
test('notes reach the other device, with edits and deletes, and leave the rest alone', () => {
  const s = L.empty(NOW); N.put(s, p); L.add(s, 'essay', NOW);
  const one = Sync.pages(s, {}, [], NOW), b = Sync.pages(L.empty(NOW), {}, [one.book], NOW + 1);
  assert.deepEqual(b.state.pages, [p]); assert.equal(b.state.items.length, 0);
  N.put(b.state, { ...p, text: 'Spanish 2' });
  const two = Sync.pages(b.state, b.book, [one.book], NOW + 2), back = Sync.pages(one.state, one.book, [two.book], NOW + 3);
  assert.equal(back.state.pages[0].text, 'Spanish 2'); N.remove(back.state, 'a');
  const gone = Sync.pages(back.state, back.book, [two.book], NOW + 4); assert.deepEqual(Sync.pages(two.state, two.book, [gone.book], NOW + 5).state.pages, []);
  assert.ok(!('pages' in Sync.pages(L.empty(NOW), {}, [undefined, {}], NOW).state));
});
test('a mind map starts from the main points of a note', () => {
  assert.deepEqual(N.points({ kind: 'steps', text: 'Law', rows: [{ a: 'Write it', q: 'May' }, {}, { a: 'Vote' }, { a: 'Vote' }] }), ['Write it', 'May', 'Vote', 'Vote']);
  assert.deepEqual(N.points(p), ['dog', 'perro', 'cat']);
  assert.deepEqual(N.points({ kind: 'page', text: '', a: '- Osmosis\n- Water moves' }), ['Water moves'], 'the first line is already the middle');
  const many = N.points({ kind: 'page', text: 'T', a: Array.from({ length: 40 }, (_, k) => `${k} ${'word '.repeat(30)}`).join('\n') });
  assert.equal(many.length, 40, 'nothing is left behind');
});
test('a messy thought is taken apart where it pauses, and what belongs together stays together', () => {
  const run = { kind: 'page', text: '', a: 'trip to grandma’s, need to book the train, and maybe bring the book. call Dr. Lee at 3.30! what about the cat?' };
  assert.equal(N.title(run), 'trip to grandma’s'); assert.deepEqual(N.points(run), ['need to book the train', 'maybe bring the book', 'call Dr. Lee at 3.30!', 'what about the cat?']);
  const b = a => N.branches({ kind: 'page', text: 'T', a }).map(x => [x.text, ...x.kids.map(k => k.text)]);
  assert.deepEqual(b('Food: milk, eggs and bread, tea\nPack\n  socks\n  charger\nThings for Maya:\n- card\n- book\n\n- alone'), [['Food', 'milk', 'eggs and bread', 'tea'], ['Pack', 'socks', 'charger'], ['Things for Maya', 'card', 'book'], ['alone']]);
  assert.deepEqual(b('Milk, eggs\nTea'), [['Milk, eggs'], ['Tea']], 'short lines are left as they are');
  assert.deepEqual(N.branches({ kind: 'page', text: '', a: 'Trip:\n- train\n- cat' }).map(x => x.text), ['train', 'cat']);
  assert.deepEqual(N.branches({ kind: 'page', text: '', a: 'Food: milk, eggs\nring the vet' }).map(x => x.text), ['milk', 'eggs', 'ring the vet']);
  assert.deepEqual(N.branches({ kind: 'page', text: '', a: '' }), []);
});
test('dates stay whole, repeated steps stay, and what is set in twice hangs twice as deep', () => {
  assert.deepEqual(N.branches({ kind: 'steps', text: 'Soup', rows: ['Stir', 'Wait', 'Stir', 'Serve'].map(a => ({ a })) }).map(b => b.text), ['Stir', 'Wait', 'Stir', 'Serve']);
  const of = a => N.points({ kind: 'page', text: 'T', a });
  assert.deepEqual(of('Rent goes up on March 3, 2027 and I need to tell Sam and the bank'), ['Rent goes up on March 3, 2027 and I need to tell Sam and the bank']);
  assert.deepEqual(of('see the dentist on Friday, March 5, then call the bank about the card, Friday, 3pm'), ['see the dentist on Friday, March 5', 'call the bank about the card', 'Friday, 3pm']);
  assert.deepEqual(of('牛乳を買う。母に電話、猫の餌'), ['牛乳を買う', '母に電話', '猫の餌']);
  const deep = N.branches({ kind: 'page', text: 'T', a: 'Trip\n  Pack\n    socks\n    charger\n  Tickets\nHome' });
  assert.deepEqual(deep, [{ text: 'Trip', kids: [{ text: 'Pack', kids: [{ text: 'socks', kids: [] }, { text: 'charger', kids: [] }] }, { text: 'Tickets', kids: [] }] }, { text: 'Home', kids: [] }]);
});
test('no word of a note is lost on the way to a map', () => {
  const long = 'and '.repeat(40) + 'so on', said = b => b.flatMap(x => [x.text, ...x.kids.map(k => k.text)]).join(' ');
  for (const p of [
    { kind: 'page', text: 'T', a: `${long}. ${'word '.repeat(90)}last\n${Array.from({ length: 150 }, (_, k) => `line${k}`).join('\n')}` },
    { kind: 'cards', text: 'T', rows: [{ q: 'Is it?', a: 'Yes' }, { q: 'Is that?', a: 'Yes' }, { a: 'Only an answer' }] },
    { kind: 'cornell', text: 'T', rows: [{ q: 'Why', a: 'One\nTwo' }], sum: 'In short' },
    { kind: 'compare', text: 'T', cols: ['Cat', ''], rows: [{ q: 'Size', a: 'Small', b: 'Big' }], sum: 'Cats win' },
    { kind: 'steps', text: 'T', rows: [{ a: 'Mix', q: 'At noon' }] },
    { kind: 'explain', text: 'T', a: 'It pulls.', sum: 'Why, though?' }
  ]) {
    const got = said(N.branches(p)), want = [p.a, p.sum, ...(p.cols || []), ...(p.rows || []).flatMap(r => [r.q, r.a, r.b])].join(' ').match(/[\w?]+/g).filter(w => w !== 'undefined');
    for (const w of new Set(want)) assert.ok(got.includes(w), `${p.kind}: ${w}`);
  }
  assert.deepEqual(N.branches({ kind: 'cards', text: 'T', rows: [{ q: 'Is it?', a: 'Yes' }, { q: 'Is that?', a: 'Yes' }] }).map(b => b.kids.length), [1, 1], 'the same answer twice is still two answers');
});
test('a map made from a note reaches the other device whole, in order, and so does taking it back', () => {
  const s = L.empty(NOW), note = { id: 'n', kind: 'page', text: 'Trip', a: `Food: milk, eggs\n${'long '.repeat(100)}end`, made: NOW, touched: NOW }; N.put(s, note); L.add(s, 'Call mum', NOW - 1);
  let at = NOW; const add = (text, parent) => { const [i] = L.add(s, text, at++); i.state = 'note'; i.parent = parent; return i; };
  const hub = add('Trip', ''); hub.hub = true; for (const b of N.branches(note)) { const i = add(b.text, hub.id); b.kids.forEach(k => add(k.text, i.id)); }
  const one = Sync.combine(s, {}, [], at), there = Sync.combine(L.empty(NOW), {}, [one.book], at + 1), of = x => x.items.map(i => [i.id, i.text, i.parent, !!i.hub, i.state, i.made]).sort((a, b) => a[5] - b[5]);
  assert.deepEqual(of(there.state), of(s)); assert.deepEqual(of(there.state).map(i => i[1]).slice(1, 5), ['Trip', 'Food', 'milk', 'eggs']);
  assert.deepEqual(of(L.clean(JSON.parse(JSON.stringify(s)), at)), of(s));
  const back = { ...one.state, items: one.state.items.filter(i => i.text === 'Call mum') }, two = Sync.combine(back, one.book, [there.book], at + 2), gone = Sync.combine(there.state, there.book, [two.book], at + 3);
  assert.deepEqual(gone.state.items.map(i => i.text), ['Call mum']); assert.equal(s.pages[0].a, note.a);
});
test('a note is read out whole, in pieces the voice can take', () => {
  const V = require('../voice.js'), long = Array.from({ length: 60 }, (_, k) => `word${k}`).join(' ');
  const said = N.aloud({ kind: 'explain', text: 'Gravity', a: `It pulls. ${long}`, sum: 'Why?' });
  assert.ok(said.every(x => x.length <= 150)); assert.equal(said[0], 'Gravity'); assert.equal(said.at(-1), 'Why?');
  const whole = V.words(said); for (const w of long.split(' ')) assert.ok(new RegExp(`\\b${w}\\b`).test(whole), w);
  assert.deepEqual(N.aloud({ kind: 'steps', text: '', rows: [{ a: 'Mix' }, {}, { a: 'Bake', q: 'At noon' }] }), ['Step 1', 'Mix', 'Step 2', 'Bake', 'At noon']);
  assert.deepEqual(N.aloud({ kind: 'compare', text: '', cols: ['Cat', ''], rows: [{ q: 'Size', a: 'Small', b: 'Big' }] }), ['Size', 'Cat: Small', 'Second thing: Big']);
});

test('dashes under a plain line hang from it on the map', () => {
  const N = require('../notes.js'), of = a => N.branches({ kind: 'page', text: 'T', a }).map(b => [b.text, ...b.kids.map(k => k.text)]);
  assert.deepEqual(of('Atoms\n- protons\n- electrons\nBonds\n- ionic'), [['Atoms', 'protons', 'electrons'], ['Bonds', 'ionic']]);
  assert.deepEqual(of('- one\n- two\nthree'), [['one'], ['two'], ['three']]);
  assert.deepEqual(of('Atoms\n\n- apart'), [['Atoms'], ['apart']]);
});

test('a search with a slip in it finds the nearest word, and leaves strangers alone', () => {
  const near = q => require('../notes.js').mend(q, ['Essay on café culture', 'Take out the trash', 'mitochondria powerhouse', 'gym', 'don’t forget']);
  for (const [q, want] of [['essya', 'essay'], ['trsh', 'trash'], ['trash essai', 'trash essay'], ['mitocondira', 'mitochondria'], ['powerhuose', 'powerhouse'], ['cultrue', 'culture'], ['mitochonx', 'mitochondria']]) assert.equal(near(q), want, q);
  for (const q of ['zzz', 'gum', 'essay', 'xylophone', '', '"', 'trash zebra']) assert.equal(near(q), '', q);
});

test('Enter carries a list on, and stops it on an empty line', () => {
  const at = (v, k = v.length) => N.carry(v, k);
  assert.deepEqual([at('- milk'), at('intro\n* a'), at('  • deep'), at('1. one'), at('9) nine'), at('[] call'), at('- [x] done')], [{ add: '\n- ' }, { add: '\n* ' }, { add: '\n  • ' }, { add: '\n2. ' }, { add: '\n10) ' }, { add: '\n[] ' }, { add: '\n- [ ] ' }]);
  assert.deepEqual([at('- milk\n- '), at('1. one\n2. ')], [{ cut: 2 }, { cut: 3 }]);
  assert.deepEqual(at('- milk and eggs', 6), { add: '\n- ' }, 'splitting a line keeps both halves in the list');
  for (const [v, k] of [['just words'], ['-5 degrees'], ['2024. A year'], ['- milk\nwords'], ['- milk', 2], ['- milk', 0], ['']]) assert.equal(at(v, k), null, v);
});

test('lines with a box are picked first for to-dos, without it, and ticked ones are left out', () => {
  const p = { id: 'x', kind: 'page', text: '', a: 'Bio ch 4\n- glycolysis\n[] review friday\n- [ ] email Ms. Ray\n[x] read it\n[1] a source\n[] ' };
  assert.deepEqual(N.chosen(p), ['review friday', 'email Ms. Ray', 'Bio ch 4', 'glycolysis', '[1] a source']);
  assert.deepEqual(N.lines(p), ['Bio ch 4', 'glycolysis', 'review friday', 'email Ms. Ray', 'read it', '[1] a source']);
  assert.equal(N.aloud(p).join(' ').includes('[ ]'), false); assert.equal(N.title({ ...p, a: '[] call mom' }), 'call mom');
});
test('the links in a note, each once, without the full stop after', () => {
  const at = (a, more) => N.urls({ id: 'l', kind: 'page', text: 'Bio', a, ...more });
  assert.deepEqual(at('see https://a.com/x?b=1. And (http://b.org/y), then https://a.com/x?b=1'), ['https://a.com/x?b=1', 'http://b.org/y']);
  assert.deepEqual(at('nothing here, javascript:alert(1), a.com'), []);
  assert.deepEqual(N.urls({ id: 'c', kind: 'cards', text: '', rows: [{ q: 'where', a: 'https://c.net' }] }), ['https://c.net']);
});
