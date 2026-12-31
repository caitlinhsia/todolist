// Counting down a pile: "grade 40 worksheets" counts down one tap at a time.
// No page code in here, so it can be tested with `node --test`.
(root => {
  const MOST = 500;
  // Numbers that say how long, how much or when, not how many things there are to do.
  const NOT = /^(?:min(?:ute)?s?|h(?:ou)?rs?|sec(?:ond)?s?|days?|weeks?|months?|years?|times|am|pm|o['’]?clock|dollars?|bucks|euros?|pounds?|cents|percent|degrees|points|marks|k|m|km|kms|mi|miles?|kilomet(?:er|re)s|met(?:er|re)s|feet|ft|steps|lbs?|kgs?|grams?|oz|ml|lit(?:er|re)s|cal(?:orie)?s|people|guests|kids|children|students|friends|players|stars|percent)$/i;
  // Words after which a number is a name: chapter 12, room 40.
  const NAMED = /(?:^|\s)(?:chapters?|ch|rooms?|units?|lessons?|sections?|weeks?|days?|years?|page|pages|pp?|no|number|question|problem|exercise|part|step|bus|gate|flight|route|highway|apt|for|at|by|in|under|over|every|until|till|before|after|[$£€#])\.?\s*$/i;

  // "problems 1-20", "#5-15 odd", "read pages 45-60", the way homework is set. Only at the end or before a comma: "pages 10-20 notes" is about them.
  const RANGE = /(?:(#)\s?|(?<![\w-])(problems?|questions?|exercises?|qs?|ex|nos?|numbers?|chapters?|ch|pages?|pgs?|pp?)\.?\s*#?)(\d{1,4})\s*(?:[-–]|to|through|thru)\s*(\d{1,4})(?:\s*,?\s*\(?(odds?|evens?)\)?(?:\s+only)?)?(?=\s*(?:$|[;.)]|,(?!\s*#?\d)))/i;
  function range(text) {
    const m = RANGE.exec(text), a = m && +m[3], b = m && +m[4];
    if (!m || a < 1 || b <= a) return null;
    const half = m[5] && (/^e/i.test(m[5]) ? 0 : 1), of = m[5] ? Math.floor((b + half) / 2) - Math.floor((a - 1 + half) / 2) : b - a + 1;
    return of < 2 || of > MOST ? null : { of, what: /^p(?!r)/i.test(m[2]) ? 'pages' : /^ch/i.test(m[2]) ? 'chapters' : /^q/i.test(m[2]) ? 'questions' : 'problems' };
  }
  // How many there are, and of what, or null. "40 math worksheets" allows a word or two in between.
  function find(text) {
    const set = range(text);
    if (set) return set;
    for (const m of text.matchAll(/(?<![\w.,:/$£€#-])(\d{1,3})\s+((?:[a-z][a-z'’-]*\s+){0,2}?)([a-z][a-z'’-]*s)(?![\w-])/gi)) {
      const of = +m[1], between = m[2].trim().split(/\s+/).filter(Boolean);
      if (of < 2 || of > MOST || NAMED.test(text.slice(0, m.index)) || [...between, m[3]].some(w => NOT.test(w)) || between.some(w => /^(?:for|of|to|at|in|on|and|or|with|from|by|the|this|is|are|x)$/i.test(w)) || /(?:ss|us|is|['’]s)$/i.test(m[3])) continue;
      return { of, what: [...between, m[3]].join(' ') };
    }
    return null;
  }
  // Whether pressing Start should start the counting too. Things to buy or bring are one job, however many there are, and a few is no pile.
  const ERRAND = /\b(?:buy|get|grab|order|bring|pack|pick up|book|pay|return|invite|find|print|collect)\b/i;
  const dull = text => { const f = ERRAND.test(text) ? null : find(text); return f && f.of >= 8 ? f : null; };
  // How many one tap counts. Stopping at the end of every page would spoil the reading, so pages go five at a time.
  const fives = i => (range(i.text)?.what || (/\bpages\b/i.test(i.text) && 'pages')) === 'pages' && i.tally.of >= 20;
  const by = i => Math.min(fives(i) ? 5 - i.tally.n % 5 : 1, i.tally.of - i.tally.n);
  // And how many Undo takes off: what the last tap put on.
  const back = i => Math.min(fives(i) ? i.tally.n % 5 || 5 : 1, i.tally.n);
  // Accepts anything, and returns { of, n } or null.
  function tidy(r) {
    return r && Number.isInteger(r.of) && r.of >= 2 && r.of <= MOST ? { of: r.of, n: Number.isInteger(r.n) ? Math.min(r.of, Math.max(0, r.n)) : 0 } : null;
  }
  // Replaced, never changed in place: copies of a to-do may share it.
  const step = (i, by) => { i.tally = tidy({ of: i.tally.of, n: i.tally.n + by }); };
  const words = c => c.n >= c.of ? `All ${c.of} done` : c.n ? `${c.n} done, ${c.of - c.n} to go` : `${c.of} to go`;

  const api = { MOST, find, dull, by, back, tidy, step, words };
  root.Tally = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
