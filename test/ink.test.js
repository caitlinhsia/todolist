const test = require('node:test'), assert = require('node:assert/strict'), W = require('../when.js'), L = require('../logic.js');
const now = new Date(2026, 5, 3, 10).getTime(); // Wednesday 3 June 2026
const seen = (t, o) => W.spans(t, now, o).map(([a, b]) => t.slice(a, b));

test('the words that were understood are the ones shown', () => {
  for (const [t, ...want] of [
    ['math hw tod', 'tod'], ['math hw tod p1', 'tod', 'p1'], ['math hw p1 tod', 'p1', 'tod'], ['tmr call mum', 'tmr'], ['tod call mum', 'tod'], ['essay fri 3pm p1', 'fri 3pm', 'p1'],
    ['gym every tue', 'every tue'], ['brush teeth every morning', 'every morning'], ['essay, fri.', 'fri'], ['lab report by friday #biology', 'by friday', '#biology'], ['read for 20 min', 'for 20 min'],
    ['remind me to call mum tmr', 'tmr'], ['call at half past four', 'at half past four'], ['plan may trip may 5', 'may 5'],
    ['math hw'], ['tod'], ['call Tod back'], ['Tod homework help'], ['read ch 3'], ['']
  ]) assert.deepEqual(seen(t), want, t);
});
test('a word turned back into plain text stays in the words', () => {
  const o = { keep: ['tmr'] }, r = W.parse('watch tmr trailer fri', now, o);
  assert.deepEqual([r.text, r.due], ['watch tmr trailer', '2026-06-05']); assert.deepEqual(seen('watch tmr trailer fri', o), ['fri']);
  assert.deepEqual(W.parse('essay fri 3pm', now, { keep: ['fri 3pm'] }), { text: 'essay fri 3pm', due: '', at: '', pri: 0, repeat: null, topic: '', long: 0 });
  const s = L.empty(now), [i] = L.capture(s, 'size p1 screws tmr', now, {}, { keep: ['p1'] });
  assert.deepEqual([i.text, i.pri, i.due], ['size p1 screws', 0, '2026-06-04']);
});
test('what was cleared in a menu isn’t shown as understood', () => { assert.deepEqual(seen('essay fri p1', { not: L.cleared({ due: '' }) }), ['p1']); });
