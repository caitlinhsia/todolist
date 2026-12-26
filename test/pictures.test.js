const test = require('node:test'), assert = require('node:assert');
const { pictureOf, draw, WORDS, DRAW } = require('../pictures.js');

test('finds a picture in the words', () => {
  for (const [t, k] of [['Pay phone bill', 'coin'], ['Reply to Sam about the trip', 'mail'], ['Finish biology lab write-up', 'flask'], ['Read chapter 4 for English', 'book'], ['Pack gym bag', 'bag'], ['Book dentist appointment', 'tooth'], ['Birthday present for mum', 'gift'], ['Return library books', 'book'], ['Dog’s vet visit', 'paw'], ['MATHS worksheet', 'sums'], ['Fix bike tyre', 'tool'], ['Get water', 'glass'], ['Water the plants', 'plant'], ['Drink some water', 'glass'], ['Lights out', 'lamp'], ['Get dressed', 'shirt']]) assert.equal(pictureOf(t), k, t);
});
test('no picture is better than a wrong one', () => {
  for (const t of ['', 'Something', 'Caller ID', 'Book a haircut', 'Carpet', '12345', 'constructor']) assert.equal(pictureOf(t), '', t);
  assert.equal(draw('<img src=x>'), '');
});
test('every kind has a drawing, and no word is claimed twice', () => {
  assert.deepEqual(Object.keys(WORDS).sort(), Object.keys(DRAW).sort());
  const all = Object.values(WORDS).join(' ').split(' ');
  assert.deepEqual(all.filter((w, k) => all.indexOf(w) !== k), []);
});
test('a topic lends its picture, or its first letter, and its colour', () => {
  assert.equal(draw('Finish the handout', 'Science', 2), draw('biology').replace('"pic"', '"pic map-c2"'));
  assert.match(draw('Pay rent', 'Science', 0), /^<svg class="pic map-c0".*M4 7h16/, 'its own picture comes first');
  assert.match(draw('Finish the handout', '<émile>', 1), /map-c1".*>É<\/text>/);
  assert.equal(draw('Finish the handout', '!?', 1), '');
  assert.equal(draw('Pay rent', '', 3), draw('Pay rent'), 'no topic, no colour');
});
