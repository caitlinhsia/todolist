// Everything the person makes is a list on the saved state. Code that treats lists one by one has to know them all, or one kind gets lost.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const L = require('../logic.js'), LISTS = ['items', 'routines', 'stickies', 'pages'];
const source = fs.readFileSync(path.join(__dirname, '..', 'sync.js'), 'utf8');

test('two open tabs keep what each one added, in every list', { skip: !L.join && 'tabs aren’t joined yet' }, () => {
  for (const k of LISTS) {
    const base = { [k]: [{ id: 'a', text: 'Both' }] }, add = id => ({ [k]: [...base[k], { id, text: id }] });
    assert.deepEqual(L.join(base, add('theirs'), add('mine'))[k].map(i => i.id).sort(), ['a', 'mine', 'theirs'], `join() in logic.js loses “${k}” made in the other tab`);
  }
});
test('changes made offline are dated when made, in every list', { skip: !source.includes('function mark(') && 'not dated yet' }, () => {
  const at = source.indexOf('function mark('), body = source.slice(at, source.indexOf('\n  }', at));
  for (const k of LISTS) assert.ok(body.includes(k === 'items' ? 's.items' : `'${k}'`), `mark() in sync.js leaves out “${k}”`);
});
