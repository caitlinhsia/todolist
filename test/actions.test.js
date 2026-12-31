const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), app = read('app.js');
const body = app.slice(app.indexOf('  const actions = {'), app.indexOf('\n  };', app.indexOf('  const actions = {')));
const names = [...body.matchAll(/^    '?([\w-]+)'?(?:: |\()/gm)].map(m => m[1])
  .concat([...body.matchAll(/^    ([a-z]+(?:, [a-z]+)*),$/gm)].flatMap(m => m[1].split(', ')));
test('no two buttons share a name: the second would quietly replace the first', () => {
  assert.ok(names.length > 30);
  assert.deepEqual(names.filter((n, k) => names.indexOf(n) !== k), []);
});
const routines = [...read('routines.js').matchAll(/^    '?(routine[\w-]*)'?: /gm)].map(m => m[1]);
const lent = f => { const t = read(f), at = t.indexOf('  const actions = {'); return [...t.slice(at, t.indexOf('\n  };', at)).matchAll(/(?:^    |, )'?(tidy[\w-]*|sticky[\w-]*|note-[\w-]+|moving[\w-]*|binned[\w-]*)'?: /gm)].map(m => m[1]); };
const extra = [...routines, ...lent('tidy.js'), ...lent('stickies.js'), ...lent('notes.js'), ...lent('todoist.js'), ...lent('binned.js')];
test('routines, tidy up and sticky notes bring their own names', () => {
  assert.ok(routines.length > 5); assert.equal(lent('tidy.js').length, 5); assert.equal(lent('todoist.js').length, 4); assert.equal(lent('binned.js').length, 3); assert.equal(lent('stickies.js').length, 6);
  assert.deepEqual(extra.filter((n, k) => names.includes(n) || extra.indexOf(n) !== k), []);
});
test('every button does something', () => {
  const all = ['app.js', 'index.html', 'dayplan.js', 'lookback.js', 'welcome.js', 'float.js', 'routines.js', 'month.js', 'tidy.js', 'stickies.js', 'notes.js', 'todoist.js', 'binned.js'].map(read).join('\n');
  const used = new Set([...all.matchAll(/data-a="([\w-]+)"/g), ...all.matchAll(/\b(?:act|btn)\('([\w-]+)', ?(?:i|')/g)].map(m => m[1]));
  assert.deepEqual([...used].filter(n => ![...names, ...extra].includes(n)), []);
});
test('every script can be read', () => {
  const vm = require('node:vm'), root = path.join(__dirname, '..');
  for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
});
// What's always on the page can't share a name with something drawn later, or the wrong one is found.
test('the names on the page itself are its own', () => {
  const page = [...read('index.html').matchAll(/id="([\w-]+)"/g)].map(m => m[1]), drawn = fs.readdirSync(path.join(__dirname, '..')).filter(f => f.endsWith('.js')).map(read).join('\n');
  assert.ok(page.length > 5); assert.deepEqual(page.filter((n, k) => page.indexOf(n) !== k || drawn.includes(`id="${n}"`)), []);
});
