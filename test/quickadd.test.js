const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Q = require('../quickadd.js');
const at = o => Q.read('', '#' + new URLSearchParams(o));

test('each link opens its own place, and anything else is left alone', () => {
  assert.deepEqual(Q.read('?add'), { to: 'add', text: '' });
  assert.deepEqual(Q.read('', '#add=buy%20milk'), { to: 'add', text: 'buy milk' });
  assert.equal(Q.read('?add=secret').text, ''); assert.equal(Q.read('?share-text=secret'), null); // words in that part would reach the server
  assert.equal(Q.read('', '#top'), null);
  assert.equal(Q.read('?timer').to, 'timer'); assert.equal(Q.read('?today').to, 'today');
  for (const x of ['', '?', '?utm_source=a', '?act=start']) assert.equal(Q.read(x), null);
});
test('notifications and Google sign-in come first', () => {
  assert.equal(Q.read('?r=i-abc&act=start&add=x'), null); assert.equal(Q.read('?google=ok&add'), null);
});
test('what apps share becomes one line, said once', () => {
  assert.equal(at({ 'share-title': 'Cake', 'share-text': 'Cake https://a.b/c', 'share-url': '' }).text, 'Cake https://a.b/c');
  assert.equal(at({ 'share-title': 'Cake', 'share-url': 'https://a.b/c' }).text, 'Cake https://a.b/c');
  assert.equal(at({ 'share-text': 'one\ntwo\r\n\tthree' }).text, 'one two three');
  assert.deepEqual(at({ 'share-text': '' }), { to: 'add', text: '' });
});
test('hidden marks go, and length has a limit that doesn’t break a character', () => {
  assert.equal(at({ 'share-text': 'a\u202eb\u200bc\u0000d' }).text, 'abc d');
  const long = at({ 'share-text': '😀'.repeat(900) }).text; assert.equal([...long].length, 500); assert.ok(long.isWellFormed?.() ?? true);
});
test('words already in the box are kept', () => {
  assert.equal(Q.join('', 'milk'), 'milk'); assert.equal(Q.join('call ', 'milk'), 'call milk'); assert.equal(Q.join('buy milk', 'milk'), 'buy milk'); assert.equal(Q.join('call', ''), 'call');
});
test('the shortcuts on the icon lead somewhere', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '../manifest.webmanifest'), 'utf8'));
  assert.deepEqual(m.shortcuts.map(x => Q.read(x.url.slice(2)).to), ['add', 'timer', 'today']);
  for (const x of m.shortcuts) assert.ok(x.name.length <= 20 && fs.existsSync(path.join(__dirname, '..', x.icons[0].src)));
  for (const k of Object.values(m.share_target.params)) assert.equal(at({ [k]: 'x' }).text, 'x');
  assert.deepEqual([m.share_target.action, m.share_target.method, m.share_target.enctype], ['./share', 'POST', 'multipart/form-data']);
});
