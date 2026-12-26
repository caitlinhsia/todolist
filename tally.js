// Counting down a pile: "grade 40 worksheets" is 40 small marks, filled in one tap at a time.
// No page code in here, so it can be tested with `node --test`.
(root => {
  const MOST = 500, ROW = 10;
  // Numbers that say how long, how much or when, not how many things there are to do.
  const NOT = /^(?:min(?:ute)?s?|h(?:ou)?rs?|sec(?:ond)?s?|days?|weeks?|months?|years?|times|am|pm|o['’]?clock|dollars?|bucks|euros?|pounds?|cents|percent|degrees|points|marks|k|m|km|kms|mi|miles?|kilomet(?:er|re)s|met(?:er|re)s|feet|ft|steps|lbs?|kgs?|grams?|oz|ml|lit(?:er|re)s|cal(?:orie)?s|people|guests|kids|children|students|friends|players|stars|percent)$/i;
  // Words after which a number is a name: chapter 12, room 40.
  const NAMED = /(?:^|\s)(?:chapters?|ch|rooms?|units?|lessons?|sections?|weeks?|days?|years?|page|pages|pp?|no|number|question|problem|exercise|part|step|bus|gate|flight|route|highway|apt|for|at|by|in|under|over|every|until|till|before|after|[$£€#])\.?\s*$/i;

  // How many there are, and of what, or null. "40 math worksheets" allows a word or two in between.
  function find(text) {
    for (const m of text.matchAll(/(?<![\w.,:/$£€#-])(\d{1,3})\s+((?:[a-z][a-z'’-]*\s+){0,2}?)([a-z][a-z'’-]*s)(?![\w-])/gi)) {
      const of = +m[1], between = m[2].trim().split(/\s+/).filter(Boolean);
      if (of < 2 || of > MOST || NAMED.test(text.slice(0, m.index)) || [...between, m[3]].some(w => NOT.test(w)) || between.some(w => /^(?:for|of|to|at|in|on|and|or|with|from|by|the|this|is|are|x)$/i.test(w)) || /(?:ss|us|is|['’]s)$/i.test(m[3])) continue;
      return { of, what: [...between, m[3]].join(' ') };
    }
    return null;
  }
  // Accepts anything, and returns { of, n } or null.
  function tidy(r) {
    return r && Number.isInteger(r.of) && r.of >= 2 && r.of <= MOST ? { of: r.of, n: Number.isInteger(r.n) ? Math.min(r.of, Math.max(0, r.n)) : 0 } : null;
  }
  // Replaced, never changed in place: copies of a to-do may share it.
  const step = (i, by) => { i.tally = tidy({ of: i.tally.of, n: i.tally.n + by }); };
  const words = c => c.n >= c.of ? `All ${c.of} done` : c.n ? `${c.n} done, ${c.of - c.n} to go` : `${c.of} to go`;

  // Big numbers share: 100 worksheets are 50 marks, one for every two. The last mark waits for the very last one.
  const per = of => Math.max(1, Math.ceil(of / 60));
  const size = (done, of) => done >= of ? Math.ceil(of / per(of)) : Math.floor(done / per(of));
  const offer = f => { const p = per(f.of); return `A mark for ${p === 1 ? 'each' : `every ${p}`} of the ${f.of} ${f.what}`; };

  // stop: a small line after this many, for enough today.
  // The marks, in tens so they can be taken in at a glance. Bigger piles share marks.
  function marks(c, stop = 0) {
    const p = per(c.of), all = Math.ceil(c.of / p), on = size(c.n, c.of), line = stop > 0 && stop < c.of ? Math.ceil(stop / p) : 0;
    const tens = Array.from({ length: Math.ceil(all / ROW) }, (_, t) => `<span>${Array.from({ length: Math.min(ROW, all - t * ROW) }, (_, k) => `<i${t * ROW + k < on ? ' class="on"' : ''}></i>${t * ROW + k + 1 === line ? '<b></b>' : ''}`).join('')}</span>`).join('');
    return `<div class="tally" aria-hidden="true">${tens}</div>`;
  }

  const api = { MOST, find, tidy, step, words, per, size, offer, marks };
  root.Tally = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
