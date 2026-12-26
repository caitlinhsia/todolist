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
test('routines bring their own names', () => {
  assert.ok(routines.length > 5);
  assert.deepEqual(routines.filter(n => names.includes(n)), []);
});
test('every button does something', () => {
  const all = ['app.js', 'index.html', 'dayplan.js', 'lookback.js', 'welcome.js', 'float.js', 'routines.js', 'month.js'].map(read).join('\n');
  const used = new Set([...all.matchAll(/data-a="([\w-]+)"/g), ...all.matchAll(/\b(?:act|btn)\('([\w-]+)', ?(?:i|')/g)].map(m => m[1]));
  assert.deepEqual([...used].filter(n => ![...names, ...routines].includes(n)), []);
});
