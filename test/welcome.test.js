const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { way, STEPS } = require('../welcome.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  oldmac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Safari/605.1.15',
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'
};
test('each browser gets the way that works there', () => {
  assert.equal(way({ ua: UA.iphone, touch: 5 }), 'ios');
  assert.equal(way({ ua: UA.mac, touch: 5 }), 'ios', 'an iPad says it is a Mac');
  assert.equal(way({ ua: UA.mac }), 'mac');
  assert.equal(way({ ua: UA.oldmac }), '');
  assert.equal(way({ ua: UA.chrome }), '');
  assert.equal(way({ ua: UA.chrome, asks: true }), 'ask');
  assert.equal(way({ ua: UA.android }), 'android');
});
test('nothing is offered once it is installed', () => {
  assert.equal(way({ ua: UA.iphone, standalone: true }), '');
  assert.equal(way({ ua: UA.chrome, asks: true, installed: true }), '');
});
test('the first look stays short', () => {
  assert.ok(STEPS.length <= 2);
  for (const [a, b] of STEPS) assert.ok(`${a} ${b}`.split(' ').length <= 10, a);
});
test('everything the page needs is kept for opening offline, and exists', () => {
  const files = eval(/const FILES = (\[.*?\]);/s.exec(read('sw.js'))[1]);
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f);
  for (const [, f] of read('index.html').matchAll(/(?:src|href)="([^":#]+)"/g)) assert.ok(files.includes(f), f);
});
test('the manifest has what installing needs', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.id && m.start_url && m.display === 'standalone');
  for (const purpose of ['any', 'maskable']) for (const px of [192, 512]) {
    const i = m.icons.find(i => i.purpose === purpose && i.sizes === `${px}x${px}`);
    const b = fs.readFileSync(path.join(root, i.src.split('?')[0]));
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [px, px]);
  }
});
