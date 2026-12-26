const test = require('node:test'), assert = require('node:assert'), { first } = require('../first.js');
test('the app opens in the colours it was left in', () => {
  assert.deepEqual(first('{"scene":"peak","shade":"dark"}', 12), { scene: 'peak', shade: 'dark', light: false });
  assert.deepEqual(first('{"scene":"pond","shade":"light"}', 23), { scene: 'pond', shade: 'light', light: true });
});
test('with nothing chosen, it goes by the hour', () => {
  for (const [h, light] of [[3, false], [5.7, false], [6, true], [12, true], [18.2, true], [18.3, false], [23, false]]) assert.equal(first('{"scene":"sea"}', h).light, light, h);
});
test('nothing saved, or something broken, opens on the sea', () => {
  for (const raw of [null, '', '{', 'null', '[]', '{"scene":"<x>"}']) assert.equal(first(raw, 12).scene, 'sea', raw);
});
