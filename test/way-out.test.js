const test = require('node:test'), assert = require('node:assert/strict'), { readFileSync } = require('node:fs');

// A phone has no Escape key, and these fill its whole screen.
test('every screen that opens over the page has a way out', () => {
  let seen = 0;
  for (const f of ['app.js', 'dayplan.js', 'lists.js', 'notes.js', 'routines.js', 'stickies.js']) {
    const code = readFileSync(`${__dirname}/../${f}`, 'utf8');
    for (const m of code.matchAll(/\bopen\(`/g)) {
      const html = code.slice(m.index, code.indexOf('`);', m.index)), name = html.match(/<h1[^>]*>(.{0,40})/)?.[1];
      seen++;
      // These two are answered with one button that is happy with nothing typed.
      if (/id="leftoff"|id="sticky-form"/.test(html)) continue;
      assert.match(html, /\$\{out\(|data-a="close"|>(Back|Close|Cancel)</, `${f}: “${name}” can't be left`);
    }
  }
  assert.ok(seen > 25, 'still finds them');
});
