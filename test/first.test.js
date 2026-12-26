const test = require('node:test'), assert = require('node:assert'), F = require('../first.js'), L = require('../logic.js');
test('the page opens in the colours that were chosen, or the ones for the hour', () => {
  const s = L.empty(0), save = x => JSON.stringify(L.packed({ ...s, ...x }));
  assert.deepEqual(F.opening('', 12), { scene: 'sea', light: true });
  assert.deepEqual(F.opening('', 22), { scene: 'sea', light: false });
  assert.deepEqual(F.opening(save({ scene: 'pond', shade: 'dark' }), 12), { scene: 'pond', light: false });
  assert.deepEqual(F.opening(save({ scene: 'peak', shade: 'light' }), 2), { scene: 'peak', light: true });
  assert.deepEqual(F.opening(save({ draft: '"shade":"dark","scene":"pond"' }), 12), { scene: 'sea', light: true });
});
test('the files are asked for all at once, in their own order', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const tags = [...html.matchAll(/<script ([^>]*)src="([^"]+)"/g)].map(m => m[2] + (m[1].includes('defer') ? '' : ' waits'));
  // One that waits holds up every one after it, so there is only one, and it comes last.
  assert.deepEqual(tags.filter(t => t.endsWith('waits')), ['first.js waits']);
  assert.deepEqual([tags.at(-1), tags.at(-2), tags[0]], ['first.js waits', 'app.js', 'keep.js']);
});
