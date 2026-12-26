// Everything the person makes is a list on the saved state. Code that treats lists one by one has to know them all, or one kind gets lost.
const test = require('node:test'), assert = require('node:assert');
const L = require('../logic.js'), LISTS = ['items', 'routines', 'stickies', 'pages'];

test('two open tabs keep what each one added, in every list', { skip: !L.join && 'tabs aren’t joined yet' }, () => {
  for (const k of LISTS) {
    const base = { [k]: [{ id: 'a', text: 'Both' }] }, add = id => ({ [k]: [...base[k], { id, text: id }] });
    assert.deepEqual(L.join(base, add('theirs'), add('mine'))[k].map(i => i.id).sort(), ['a', 'mine', 'theirs'], `join() in logic.js loses “${k}” made in the other tab`);
  }
});
// The other half, for changes made offline and for syncing, is in devices.test.js, with the real sync.js.
