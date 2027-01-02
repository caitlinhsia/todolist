// Reads dates, times, repeats, priorities and topics out of ordinary typing: "math hw next tue 5pm p1 #school".
// No page code in here, so it can be tested with `node --test`.
(root => {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const date = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  // With the ways the harder ones are often misspelled.
  const WED = 'wednesday|wensday|wendsday|wednsday|wedensday|wendesday|wednesay', THU = 'thursday|thurday|thrusday|thursay', TUE = 'tuesday|tusday|teusday|tuseday', SAT = 'saturday|saterday|satuday|saturay';
  const DAY = `(?:sun(?:day)?|mon(?:day)?|${TUE}|tues?|${WED}|weds?|${THU}|thu(?:rs?)?|fri(?:day)?|${SAT}|sat)s?`;
  const TOMORROW = '(?:tomm?orr?ow|tomoro|tmrw?|tmmrw?|tmw|2morr?ow|2moro)';
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const LEAD = '(?:(?:due|by|before|b4|on|this|for)\\s+){0,2}', NTH = '(\\d{1,2})(?:st|nd|rd|th)?';
  const RANGE = new RegExp(`^\\s*(?:to|until|till|-|–)\\s*(?:\\d|(?:${DAY}|${MONTH})(?:\\s|$))`, 'i');
  // Where "everyday" and "daily" mean how often, not what kind: at the end, or just before a time.
  const OFTEN = '(?=[\\s,.;!?]*(?:$|(?:at|by|@)\\s*\\d|(?:for\\s+)?(?:half\\s+an|an?|\\d{1,3})\\s*(?:hours?|hrs?|h|minutes?|mins?|m)(?:\\s|$)|\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m|\\d{1,2}(?::\\d\\d)?\\s*[-–]\\s*\\d{1,2}(?::\\d\\d)?\\s*$))';
  // Days it can't settle on, so they stay in the words: "sat or sun", "the first monday of the month".
  const ANY = `(?:${DAY}|today|tonight|tomorrow|tmrw?)`, UNSURE = new RegExp(`\\s${ANY}\\s+or\\s+${ANY}(?=[\\s,.;!?]|$)|\\s(?:first|second|third|fourth|last|(?:day|night|morning)\\s+before|after)\\s+${DAY}(?=[\\s,.;!?]|$)`, 'i');
  // The ways of saying "every first monday" that are sure. "every second monday" isn't: it may be every other one.
  const MONTHLY = new RegExp(`\\s(?:(?:every|each)\\s+(?:first|third|fourth|last)\\s+${DAY}|(?:every|each)\\s+second\\s+${DAY}(?=\\s+(?:of|in)\\s+(?:the|every|each)\\s+month)|(?:first|second|third|fourth|last)\\s+${DAY}\\s+(?:of|in)\\s+(?:every|each)\\s+month|monthly\\s+on\\s+(?:the\\s+)?(?:first|second|third|fourth|last)\\s+${DAY})(?=[\\s,.;!?]|$)`, 'gi');
  const dayNo = w => ['su', 'm', 't', 'w', 'th', 'f', 'sa'].reduce((n, x, k) => w.toLowerCase().startsWith(x) ? k : n, -1), monthNo = w => MONTHS.indexOf(w.slice(0, 3).toLowerCase());
  // The next such weekday after today.
  const coming = (today, n) => plus(today, ((n - today.getDay() + 6) % 7) + 1);
  const monday = today => coming(today, 1);
  const lastOf = (y, m) => new Date(y, m + 1, 0).getDate();
  // The next time this day of this month comes round, or null if there's no such day.
  function onDay(today, m, d, y) {
    for (let k = 0; k < 9; k++) {
      const x = new Date(y ?? today.getFullYear() + k, m, d);
      if (x.getMonth() === m && x.getDate() === d && (y !== undefined || x >= today)) return x;
      if (y !== undefined) return null;
    }
    return null;
  }
  // The first (1) to fourth, or last (-1), of a weekday in a month.
  function whichDay(y, m, which, day) {
    if (which < 0) { const x = new Date(y, m + 1, 0); return plus(x, -((x.getDay() - day + 7) % 7)); }
    const x = new Date(y, m, 1); return plus(x, (day - x.getDay() + 7) % 7 + 7 * (which - 1));
  }
  // Holidays by name, the next time each comes round. The ones that differ from country to country are the American ones, so they're left out where dates are written day first.
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
  }
  const FEASTS = [
    ['new\\s+year[’\']?s(?:\\s+day)?', y => new Date(y, 0, 1)], ['new\\s+year[’\']?s\\s+eve', y => new Date(y, 11, 31)], ['(?:christmas|xmas)(?:\\s+day)?', y => new Date(y, 11, 25)], ['(?:christmas|xmas)\\s+eve', y => new Date(y, 11, 24)],
    ['halloween', y => new Date(y, 9, 31)], ['valentine[’\']?s?(?:\\s+day)?', y => new Date(y, 1, 14)], ['easter(?:\\s+sunday)?', easter], ['(?:st\\.?|saint)\\s+patrick[’\']?s\\s+day', y => new Date(y, 2, 17)],
    ['thanksgiving(?:\\s+day)?', y => whichDay(y, 10, 4, 4), 1], ['mother[’\']?s\\s+day', y => whichDay(y, 4, 2, 0), 1], ['father[’\']?s\\s+day', y => whichDay(y, 5, 3, 0), 1], ['memorial\\s+day', y => whichDay(y, 4, -1, 1), 1], ['labor\\s+day', y => whichDay(y, 8, 1, 1), 1], ['(?:mlk|martin\\s+luther\\s+king(?:\\s+jr\\.?)?)\\s+day', y => whichDay(y, 0, 3, 1), 1]
  ], FEAST = FEASTS.map(f => f[0]).sort((a, b) => b.length - a.length).join('|');
  function feast(today, w, dmy, off = 0) {
    const f = FEASTS.find(([like]) => new RegExp(`^(?:${like})$`, 'i').test(w));
    if (!f || (f[2] && dmy)) return null;
    for (let k = 0; k < 2; k++) { const d = plus(f[1](today.getFullYear() + k), off); if (d >= today) return d; }
    return null;
  }
  function dayOfMonth(today, d) {
    for (let k = 0; k < 13; k++) { const x = new Date(today.getFullYear(), today.getMonth() + k, d); if (x.getDate() === d && x >= today) return x; }
    return null;
  }

  // Talking to the phone writes some times out as words: "at half past four", "in two days", "January fifth". Only those are turned into numbers.
  const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const NTHS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
  const COUNT = `(?:(?:${TENS.join('|')})(?:[ -](?:${ONES.slice(0, 9).join('|')}))?|${[...ONES].reverse().join('|')})`, HOUR = `(?:${ONES.slice(0, 12).reverse().join('|')})`, ORDINAL = `(?:(?:twenty|thirty)[ -](?:${NTHS.slice(0, 9).join('|')})|twentieth|thirtieth|${[...NTHS].reverse().join('|')})`;
  const count = w => w.toLowerCase().split(/[ -]/).reduce((n, x) => n + (ONES.indexOf(x) + 1 || (TENS.indexOf(x) + 2) * 10), 0);
  const nth = w => { const [a, b] = w.toLowerCase().split(/[ -]/); return b ? (TENS.indexOf(a) + 2) * 10 + NTHS.indexOf(b) + 1 : { twentieth: 20, thirtieth: 30 }[a] || NTHS.indexOf(a) + 1; };
  const swap = (t, src, fn) => t.replace(new RegExp(`(?<![\\w'’-])${src}(?![\\w'’-])`, 'gi'), fn);
  // Other ways to say how often, put the usual way.
  function often(t, now, not) {
    const NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], TIMED = '(?=[\\s,]+(?:(?:at|by|@)\\s*\\d|\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m))';
    t = t.replace(/^\s*every\s+(morning|afternoon|evening|night)((?:\s+(?:at|@)\s*\d{1,2}(?::\d\d)?(?:\s*[ap]\.?m)?)?)\s+(?!(?:at|@|until|till|from|starting|except|but|for|and|or)\b)(\S.*?)\s*$/i, ' $3 every $1$2 ') // "every morning stretch"
      .replace(/(?<=\S\s+)in\s+the\s+(morning|afternoon|evening)s(?=[\s,.;!?]*$)/i, 'every $1')
      .replace(new RegExp(`(?<=\\s|^)every\\s+(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=[\\s,.;!?]|$)`, 'i'), 'every year on $1 $2') // "birthday every march 3"
      .replace(/(?<=\s|^)(?:every|each|on)\s+school\s*days(?=[\s,.;!?]*$)|(?<=\s|^)(?:every|each)\s+school\s*day(?=[\s,.;!?]|$)/i, 'every weekday')
      .replace(/(?<=\s|^)every\s+wk(?=[\s,.;!?]|$)/i, 'every week')
      .replace(/(?<=\s|^)every\s+m[\s,/]+w[\s,/]+f(?=[\s,.;!?]|$)/i, 'every mon, wed, fri')
      .replace(new RegExp(`(?<=\\s|^)(?:(every\\s+)|on\\s+)?mon(?:day)?\\s*(?:-|–|to|thru|through)\\s*(${WED}|weds?|${THU}|thu(?:rs?)?)(?=[\\s,.;!?]|$)`, 'i'), (m, every, end, at, all) => every || new RegExp(`^${TIMED}`, 'i').test(all.slice(at + m.length)) ? `every mon, tue, wed${/^t/i.test(end) ? ', thu' : ''}` : m)
      .replace(new RegExp(`(?<=\\s|^)(?:every\\s*day|daily)\\s+(?:except|but\\s+not|but)\\s+(?:for\\s+|on\\s+)?(?:the\\s+)?(weekends?|${DAY}(?:(?:\\s*[,/&+]\\s*|\\s+(?:and|or)\\s+)${DAY})*)(?=[\\s,.;!?]|$)`, 'i'), (m, out) => {
        const off = /^w\w*end/i.test(out) ? [0, 6] : out.match(new RegExp(DAY, 'gi')).map(dayNo);
        return `every ${NAMES.filter((_, k) => !off.includes(k)).join(', ')}`;
      });
    t = t.replace(/(?<=\s)(1[0-2]|[1-9])(?:\s*([ap])\.?m)?\s+or\s+(?=(?:1[0-2]|[1-9])(?::[0-5]\d)?\s*[ap]\.?m\b)/i, (m, h, half) => `${h}${half ? `${half}m` : ''}-`); // "call mom 3 or 4pm"
    t = t.replace(/(?<=\s)(?<!\b(?:stop|come|drop|swing|drive|pass|go|stand)\s+)by\s+(?=(?:tonight|this\s+(?:morning|afternoon|evening))(?:[\s,.;!?]|$))/i, '') // "done by tonight", but not "stop by tonight"
      .replace(/(?:\s*[,(–-]\s*|\s+)(?<!\b(?:is|are|was|be|this|that|not|so|very|really|a)\s+)(high|medium|low)\s+priority\)?(?=[\s.;!]*$)/i, (m, p) => not.includes('pri') ? m : ` p${{ h: 1, m: 2, l: 3 }[p[0].toLowerCase()]}`)
      .replace(/(?<=\s)(\d)\s*h(?:(?:ou)?rs?)?\s*(?:and\s+)?([1-5]\d|5)\s*m(?:in(?:ute)?s?)?(?=[\s,.;!?]|$)/i, (m, h, n) => `${h * 60 + +n} min`) // "1h30m"
      .replace(/(?<=\s)(?:(an)\s+hour\s+and\s+a\s+half|half\s+an\s+hour|(?:a\s+)?half\s+hour)(?=[\s,.;!?]*$)/i, (m, an) => an ? '90 min' : '30 min');
    // "trip mon to thurs" happens once, and starts on the Monday. "Mon-fri" could be every week, so it's left alone.
    if (!/^\s*(?:move|change|switch|swap|reschedule|push|shift)\b/i.test(t)) t = t.replace(new RegExp(`(?<=\\S\\s+)(?<!\\bevery\\s+)(?:(?:from|on)\\s+)?(${DAY})\\s*(?:-|–|to|thru|through)\\s*(${DAY})(?=[\\s,.;!?]*$)`, 'i'), (m, a, b) => dayNo(a) === dayNo(b) || (dayNo(a) === 1 && dayNo(b) === 5 && /[-–]/.test(m)) ? m : `${a}-${b} on ${a}`);
    // "every day for 10 days": the last one, from today.
    if (now && /\b(?:every|daily)\b/i.test(t) && !/\b(?:until|till|starting|beginning|from)\b/i.test(t)) t = t.replace(/^\s*(every\s*day|daily)\s+(for\s+(?:the\s+next\s+)?(?:a|\d{1,2})\s+(?:day|week)s?)\s+(\S.*?)\s*$/i, '$3 $1 $2').replace(/(?<=\s)for\s+(?:the\s+next\s+)?(a|\d{1,2})\s+(day|week)s?(?=[\s,.;!?]*$)/i, (m, n, u) => {
      const d = plus(new Date(now), (+n || 1) * (/^w/i.test(u) ? 7 : 1) - 1);
      return `until ${['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][d.getMonth()]} ${d.getDate()}`;
    });
    return t;
  }
  function heard(raw, now, not = []) {
    const to12 = h => (h + 11) % 12 + 1, hour = w => /\d/.test(w) ? +w : count(w), THEN = `(?=[\\s,.;!?]*(?:$|(?:on|every|next|this|in the|today|tonight|tomorrow|${DAY}|${MONTH})(?:\\s|$)))`;
    let t = often(raw, now, not);
    t = t.replace(/(?<=[\s–-])(1[0-2]|[1-9])([0-5]\d)(?=[ap]\.?m\b|\s+pm\b|\s+am[\s,.;!?]*$)/gi, '$1:$2'); // "330pm"
    if (new RegExp(`(?<=\\s)(?:${DAY}|today|${TOMORROW})(?=[\\s,.;!?@]|$)`, 'i').test(t)) t = t.replace(/(?<=\s)@\s*(?=\d{1,2}(?::\d\d)?(?:\s|[,.;!?]*$))/, 'at '); // "lab thurs @ 3", but not "eggs @ 3"
    t = t.replace(/(?<=\s)(?<!\b(?:every|each)\s+)((?:due|by|on)\s+)?(?:the\s+)?last\s+day\s+of\s+(?:the|this)\s+month(?=[\s,.;!?]*$)/i, 'end of the month');
    t = t.replace(/(?<=\s)on\s+(?:the\s+)?weekends(?=[\s,.;!?]*(?:$|(?:at|@)\s*\d|\d{1,2}(?::\d\d)?\s*[ap]\.?m))/i, 'every weekend');
    t = t.replace(/(?<=\s)\(\s*((?:due|by)\s[^()]+?)\s*\)/i, '$1'); // "essay (due fri)"
    t = t.replace(new RegExp(`^\\s*\\(\\s*(${DAY}|today|tonight|${TOMORROW})\\s*\\)\\s*(\\S.*?)\\s*$`, 'i'), ' $2 $1 ').replace(new RegExp(`(?<=\\S\\s+)\\(\\s*((?:${DAY}|today|tonight|${TOMORROW})(?:\\s+(?:at\\s+)?\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m)?)\\s*\\)\\s*$`, 'i'), '$1 '); // "(tues) return book", "quiz (wed)"
    // "dentist jan 14 @ 3". "eggs @ 3" is more likely a price.
    t = t.replace(/(?<=[a-z\d]\s+)@\s*((?:1[0-2]|[1-9])(:[0-5]\d)?)(?=[\s,.;!?]*$)/i, (m, n, min, at) => min || new RegExp(`(?:^|\\s)(?:${DAY}|today|tonight|${TOMORROW}|(?:${MONTH})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}/\\d{1,2})\\s+$`, 'i').test(t.slice(0, at)) || EVENT.test(t.slice(0, at)) ? `at ${n}` : m);
    t = t.replace(/(?<=\bin\s+the\s+(morning|afternoon|evening)\s+(?:at\s+)?)((?:1[0-2]|[1-9])(?::[0-5]\d)?)(?=[\s,.;!?]*$)/i, (m, part) => `${m}${/^m/i.test(part) ? 'a' : 'p'}m`); // "run in the morning at 7"
    // "trip wednesday the 20th": the number is the day, and the name only says it again.
    t = t.replace(new RegExp(`(?<=\\s)(?:on\\s+)?${DAY},?\\s+(?:the\\s+)?(\\d{1,2}(?:st|nd|rd|th))(?=[\\s,.;!?]*(?:$|(?:at|@|by|from)\\s*\\d|\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m))`, 'i'), (m, n) => +n.slice(0, -2) > 0 && +n.slice(0, -2) < 32 ? `on the ${n}` : m);
    // "dinner 6"
    t = t.replace(/(?<=\b(?:dinner|supper)\s+)([5-9](?::[0-5]\d)?)(?=[\s,.;!?]*$)/i, '$1pm');
    // The school bus is in the morning, unless it's the one home.
    if (!/\b(?:late|home|back|from|night|tonight|evening|afternoon)\b/i.test(t)) t = t.replace(/(?<=\b(?:bus|breakfast|homeroom)\s+(?:at\s+)?)([6-8](?::[0-5]\d)?)(?=[\s,.;!?]*$)/i, '$1am');
    t = t.replace(new RegExp(`^\\s*((?:due\\s+(?:(?:${DAY}),?\\s+)?\\d{1,2}/\\d{1,2}|(?:due\\s+)?(?:(?:${DAY}),?\\s+)?(?:${MONTH})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?))\\s*:\\s+(\\S.*?)\\s*$`, 'i'), '$2 $1'); // "due mon 1/4: essay"
    t = t.replace(new RegExp(`^\\s*due\\s+(?=(?:${DAY})\\s*:)`, 'i'), '').replace(new RegExp(`^(\\s*)(?:due\\s+)?(today|tonight|${TOMORROW})\\s*:\\s+(?=\\S)`, 'i'), '$1$2 ');
    if (new RegExp(`(?<=\\s)(?:due|${DAY}|today|tonight|${TOMORROW})(?=\\s)`, 'i').test(t)) t = t.replace(/(?<=\s)11:59(?=[\s,.;!?]*$)/, '11:59pm'); // when homework is due
    t = t.replace(/(?<=\sin\s+\d{1,2}\s+)wks?(?=[\s,.;!?]|$)/i, 'weeks');
    t = t.replace(/(?<=\s)in\s+a\s+(few|couple(?:\s+of)?)\s+(days|weeks|months)(?=[\s,.;!?]*$)/i, (_, n, u) => `in ${/few/i.test(n) ? 3 : 2} ${u}`);
    // "clean room this week" has until Friday, or Sunday once that's gone. "Meals for this week" and "plan this week" are about the week itself.
    t = t.replace(/(?<=\S\s+\S+\s+)(?<!\b(?:for|of|about|from|in|during|all|is|was|has|hours|money)\s+)(?:sometime\s+|(?:due|by)\s+)?this\s+(week|month)(?=[\s,.;!?]*$)/i, (m, u) => /^\s*(?:what|who|how|why|when|where|which)\b/i.test(t) ? m : /w/i.test(u) && new Date(now).getDay() === 6 ? 'tomorrow' : `end of the ${u}`);
    if (new RegExp(`(?<=\\s)(?:${DAY}|today|tonight|${TOMORROW})(?=[\\s,.;!?]|$)`, 'i').test(t)) t = t.replace(new RegExp(`(?<=\\s)by\\s+(?=(?:1[0-2]|[1-9])(?:[\\s,.;!?]*$|\\s+(?:on\\s+)?(?:${DAY}|today|tonight|${TOMORROW})[\\s,.;!?]*$))`, 'i'), 'at '); // "slides tonight by 10"
    // Or 9 in the morning by "movie at 9".
    if (/\b(?:dinner|movies?|concert)\b/i.test(t) && !/\b(?:morning|breakfast|brunch|tickets?|buy|book)\b/i.test(t)) t = t.replace(/(?<=\sat\s+)((?:8|9|10)(?::[0-5]\d)?)(?=[\s,.;!?]|$)(?!\s*[ap]\.?m\b|\s+(?:in\s+the\s+morning|min|hour|people|kids))/i, '$1pm');
    // Nobody means 6 in the evening by "wake up at 6".
    if (/^\s*(?:wake|get)\s+up\b|\balarm\b/i.test(t) && !/\b(?:nap|tonight|afternoon|evening|night)\b/i.test(t)) t = t.replace(/(?<=\s(?:at|up|by)\s+)([4-7](?::[0-5]\d)?)(?=[\s,.;!?]|$)(?!\s*[ap]\.?m\b|\s+(?:min|hour|time|people|kids))/i, '$1am');
    t = swap(t, `(?:at\\s+|by\\s+)?(half|(?:a\\s+)?quarter)\\s+(past|to)\\s+(${HOUR}|1[0-2]|[1-9])`, (m, a, way, h) => { const half = /half/i.test(a); return half && /to/i.test(way) ? m : `at ${/to/i.test(way) ? `${to12(hour(h) - 1)}:45` : `${hour(h)}:${half ? 30 : 15}`}`; });
    t = swap(t, `(?:at|by)\\s+(five|ten|twenty(?:[ -]five)?)\\s+(past|to)\\s+(${HOUR}|1[0-2]|[1-9])`, (m, a, way, h) => `at ${/to/i.test(way) ? `${to12(hour(h) - 1)}:${60 - count(a)}` : `${hour(h)}:${pad(count(a))}`}`);
    const MINS = '(?:[ -](fifteen|thirty|forty[ -]five|ten|twenty|fifty))?', time = (h, m) => `${count(h)}${m ? `:${pad(count(m))}` : ''}`;
    t = swap(t, `(${HOUR})${MINS}\\s+([ap])\\.?\\s?m(?!\\s+(?:i|not|the)\\b)`, (_, h, m, x) => `${time(h, m)} ${x}m`);
    t = swap(t, `(?:at\\s+|by\\s+)?(${HOUR}|1[0-2]|[1-9])\\s+o[’']?clock`, (_, h) => `at ${hour(h)}`);
    t = swap(t, `(?<!\\blook\\s|\\blooking\\s|\\bgood\\s)at\\s+(${HOUR})${MINS}${THEN}`, (_, h, m) => `at ${time(h, m)}`);
    t = swap(t, `(${COUNT})\\s+(minutes?|mins?|hours?)`, (_, n, u) => `${count(n)} ${u}`);
    t = swap(t, `in\\s+(${COUNT})\\s+(days|weeks|months)`, (_, n, u) => `in ${count(n)} ${u}`);
    t = swap(t, `(${MONTH})\\s+(?:the\\s+)?(${ORDINAL})`, (w, m, n) => m === 'may' ? w : `${m} ${nth(n)}`);
    t = swap(t, `(?:the\\s+)?(${ORDINAL})\\s+of\\s+(${MONTH})`, (_, n, m) => `${nth(n)} ${m}`);
    return swap(t, `(on|by|due)\\s+the\\s+(${ORDINAL})(?=[\\s,.;!?]*$)`, (_, a, n) => `${a} the ${nth(n)}th`);
  }
  // "Remind me to" and "add … to my list" are said to the phone. They aren't part of the thing itself.
  // What a search asks for besides words: "friday", "dentist tue", "overdue", "high priority", "2pm". Null if it's only words.
  // { words, from, to, at, pri, none, now }: due from and to, both days counted. now: on Today's list too.
  function sought(q, now, { dmy = false } = {}) {
    const out = { words: '', from: '', to: '', at: '', pri: 0, none: false, now: false }, step = (d, n) => ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)), day = n => step(new Date(now), n), week = day((8 - new Date(now).getDay()) % 7 || 7);
    let t = ` ${String(q).toLowerCase().trim().replace(/\s+/g, ' ')} `;
    const take = (like, fn) => { t = t.replace(like, (...m) => { fn(m); return ' '; }); };
    take(/ (?:(high|medium|low) priority|priority (high|medium|low)|priority ([123])|p([123]))(?= )/, m => { out.pri = { high: 1, medium: 2, low: 3 }[m[1] || m[2]] || +(m[3] || m[4]); });
    take(/ (?:overdue|late|past due)(?= )/, () => { out.from = '0000-01-01'; out.to = day(-1); });
    take(/ (?:no|without a?) ?(?:due )?date(?= )/, () => { out.none = true; });
    if (!out.to && !out.none) {
      take(/ (?:due )?this week(?= )/, () => { out.from = day(0); out.to = step(date(week), -1); });
      take(/ (?:due )?next week(?= )/, () => { out.from = week; out.to = step(date(week), 6); });
      take(/ (?:due )?(?:this |the )?weekend(?= )/, () => { out.to = step(date(week), -1); out.from = step(date(week), -2); });
      if (!out.to) take(new RegExp(` (?:due )?(?:in )?(${MONTH})(?= $)`), m => {
        const d = new Date(now), k = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].slice(0, 3)), y = d.getFullYear() + (k < d.getMonth());
        out.from = ymd(new Date(y, k, 1)); out.to = ymd(new Date(y, k + 1, 0));
      });
    }
    if (!out.to && !out.none && t.trim()) {
      const w = t.trim().replace(/^due /, '').split(' '), read = x => { const r = parse(`x ${x}`, now, { dmy, not: ['pri', 'topic', 'long'] }); return !r.repeat && /^x(?: |$)/.test(r.text) && (r.due || r.at) ? r : null; };
      let r = read(w.join(' '));
      // "fri essay": the day comes first.
      for (let n = Math.min(3, w.length - 1); !r && n; n--) { const f = read(w.slice(0, n).join(' ')); if (f?.text === 'x') r = { ...f, text: `x ${w.slice(n).join(' ')}` }; }
      if (r) {
        // A time by itself is that time on any day.
        const anyDay = r.at && !new RegExp(` (?:${DAY}|today|tonight|${TOMORROW}|${MONTH}|next|in|\\d+[/-]\\d+)(?= )`).test(t);
        out.at = r.at; if (!anyDay) out.from = out.to = r.due;
        out.now = !anyDay && r.due === day(0);
        if (r.due === day(7) && !/ next /.test(t) && new RegExp(` ${DAY} `).test(t)) out.or = day(0); // "monday", on a Monday
        t = r.text.slice(1);
      }
    }
    out.words = t.trim();
    return out.to || out.at || out.pri || out.none ? out : null;
  }
  const fits = (i, a) => (!a.pri || i.pri === a.pri) && (!a.at || i.at === a.at) && (!a.none || !i.due) && (!a.to || (!!i.due && (i.due === a.or || (i.due >= a.from && i.due <= a.to))) || (a.now && i.state === 'today' && (!i.due || i.due < a.to)));
  const LEAD_IN = /^\s*(?:(?:please|can you|could you|hey)\s+){0,2}(?:remind me to|(?:set|make) a reminder to|(?:don[’']?t|do not) forget to|remember to|i(?:[’']ve got| have| need| want|[’']d like| should| must| gotta) to|i (?:gotta|must|should))\s+(\S.*?)[\s.]*$/i;
  // "Remind me tomorrow at 5 to call mom": when it is comes first.
  const FIRST = /^\s*(?:(?:please|can you|could you)\s+){0,2}remind me\s+((?:on|at|by|in|every|each|next|this|tomorrow|tmrw?|today|tonight|sun|mon|tue|wed|thu|fri|sat)(?:day|s?day|r?s?day|nesday|urday)?\b.*?)\s+to\s+(\S.*?)[\s.]*$/i;
  const told = raw => {
    const m = LEAD_IN.exec(raw) || /^\s*(?:please\s+)?add\s+(\S.*?)\s+to (?:my|the) (?:to[- ]?do )?list[\s.]*$/i.exec(raw), f = !m && FIRST.exec(raw), y = f && plainly(`x ${f[1]}`, Date.now());
    let t = m ? m[1] : f && y.text === 'x' && (y.due || y.repeat) ? `${f[2]} ${f[1]}` : '';
    t = t ? raw.trim()[0] === raw.trim()[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t : raw;
    return t.replace(new RegExp(`(?<=\\S)\\s+(?:is|are)\\s+due(?=\\s+(?:(?:on|by|at|in|this)\\s+)?(?:${DAY}|today|tonight|${TOMORROW}|the \\d|${MONTH}|\\d|next (?:${DAY}|week)))`, 'i'), ' due').replace(new RegExp(`(?<=\\s)(?:no|not) later than(?=\\s+(?:${DAY}|today|${TOMORROW}|the|${MONTH}|\\d))`, 'i'), 'by');
  };
  // Words someone has asked to be left as they are (`keep`) go through as one mark each, which means nothing here, and come back at the end.
  const asWord = w => new RegExp(`(?<!\\S)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s,.;!?]*(?:\\s|$))`, 'g');
  function parse(raw, now, opts = {}) {
    const keep = [...new Set(opts.keep || [])].filter(Boolean).sort((a, b) => b.length - a.length);
    if (!keep.length) return understand(raw, now, opts);
    const mark = k => `\ue000${'\ue001'.repeat(k + 1)}\ue000`, r = understand(keep.reduce((t, w, k) => t.replace(asWord(w), () => mark(k)), raw), now, opts);
    return { ...r, text: keep.reduce((t, w, k) => t.replaceAll(mark(k), () => w), r.text) };
  }
  // Where the words that were understood are, as [from, to] pairs, for showing them while they're typed. These are the ones parse() takes out.
  function spans(raw, now, opts) {
    const r = parse(raw, now, opts);
    if (!r.due && !r.pri && !r.topic && !r.long && !r.repeat) return [];
    const own = told(raw), at = raw.toLowerCase().indexOf(own.trim().toLowerCase()), first = at < 0 && FIRST.exec(raw), start = first ? raw.indexOf(first[1]) : Math.max(0, at), end = first ? start + first[1].length : at < 0 ? raw.length : start + own.trim().length;
    const cut = t => [...t.matchAll(/\S+/g)].map(m => { const w = m[0].replace(/[,.;!?]+$/, ''); return { from: m.index, to: m.index + w.length, w: w.toLowerCase(), stop: w !== m[0] }; });
    // "every morning" puts "in the morning" on the end, which wasn't typed.
    const added = / (?:in the (?:morning|afternoon|evening)|at night)(?=[.!?]*$)/i.exec(r.text)?.[0], text = added && !raw.toLowerCase().includes(added.trim().toLowerCase()) ? r.text.replace(added, '') : r.text;
    const a = cut(raw).filter(x => x.from >= start && x.from < end), b = cut(text), most = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length; i--;) for (let j = b.length; j--;) most[i][j] = a[i].w === b[j].w ? 1 + most[i + 1][j + 1] : Math.max(most[i + 1][j], most[i][j + 1]);
    const out = [];
    let last = null;
    for (let i = 0, j = 0; i < a.length; i++) {
      while (j < b.length && a[i].w !== b[j].w && most[i][j + 1] === most[i][j]) j++;
      if (j < b.length && a[i].w === b[j].w) { j++; last = null; continue; }
      const { from, to, w, stop } = a[i];
      if (!/[\p{L}\p{N}]/u.test(w)) { last = null; continue; }
      const alone = /^(?:[p!][1-4]|#.+)$/.test(w); // a priority or a topic is its own thing
      if (last && !alone) last[1] = to; else out.push(last = [from, to]);
      if (alone || stop) last = null;
    }
    return out;
  }
  function understand(raw, now, opts) {
    const own = told(raw), as = heard(own, now, opts?.not), plain = read(own, now, opts), found = r => JSON.stringify([r.due, r.at, r.repeat, r.long, r.pri]);
    let r = plain;
    // The words are only changed where that found something.
    if (as !== own) { const x = read(as, now, opts); if (found(x) !== found(plain) || (x.due && /\sby[\s.!]*$/i.test(plain.text) && !/\sby[\s.!]*$/i.test(x.text)) || (x.due && /^\s*due\s[^:]*\d:\s/i.test(own))) r = x; }
    // "history test is tues"
    if (r.due && / (?:is|are)$/i.test(r.text) && !/ (?:is|are)[\s.!]*$/i.test(own) && !/^(?:who|what|where|when|why|how|if|see|ask|check)\b/i.test(r.text)) r = { ...r, text: r.text.replace(/ (?:is|are)$/i, '') };
    // A full stop left behind by what was taken out.
    return r.text !== own.trim() && /[^.]\.\s*$/.test(own) ? { ...r, text: r.text.replace(/([^.])\.$/, '$1') } : r;
  }

  // "every tues until may 15": the day it stops. "until june" stops before June, and "through june" at its end.
  function ending(raw, now, opts) {
    const m = /^(.*\S)\s+(until|till?|thru|through|ending)\s+(\S.*)$/i.exec(raw);
    if (!m || /^(?:\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m)?|noon|midnight)[\s.!]*$/i.test(m[3]) || (/^th/i.test(m[2]) && new RegExp(`^${DAY}(?:\\s|$)`, 'i').test(m[3]))) return null; // "every mon thru fri"
    let r = read(m[1], now, opts), last = null;
    if (!r.repeat) return null;
    const today = date(ymd(new Date(now))), mo = new RegExp(`^(?:(?:the\\s+)?end\\s+of\\s+)?(${MONTH})[\\s.!]*$`, 'i').exec(m[3]);
    if (mo) { const d = onDay(today, monthNo(mo[1]), 1) || today; last = { due: ymd(/^th/i.test(m[2]) || /end/i.test(mo[0]) ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : plus(d, -1)), at: '', pri: 0, topic: '' }; }
    else for (const x of [`x ${m[3]}`, `x on ${m[3]}`]) { const y = read(x, now, opts); if (y.text === 'x' && y.due && !y.repeat && !y.long) { last = y; break; } }
    if (!last) return null;
    if (last.at && !r.at) r = read(`${m[1]} at ${last.at}`, now, opts);
    if (last.due < r.due) return null;
    return { ...r, pri: r.pri || last.pri, topic: r.topic || last.topic, repeat: repeat({ ...r.repeat, end: last.due }, r.due) };
  }
  // `not` lists kinds to leave in the words: date, repeat, pri, topic.
  function read(raw, now, opts) {
    const { not = [] } = opts || {};
    return (!not.includes('repeat') && !not.includes('date') && ending(raw, now, opts)) || plainly(raw, now, opts);
  }
  const SHIFT = /^\s*(?:work|shift|babysit(?:ting)?|volunteer(?:ing)?|camp|class|party|tutoring|practice|rehearsal)\s|\b(?:shift|practice|rehearsal|class|party)\s+\d/i; // hours, not pages
  const EVENT = /\b(?:party|birthday|bday|test|quiz|exam|final|midterm|essay|paper|project|homework|hw|report|presentation|lab|game|match|meeting|practice|rehearsal|recital|concert|show|dance|prom|trip|flight|dentist|doctor|appt|appointment|interview|rent|bill|sleepover|wedding|deadline|form|payment|shift)\s*$/i;
  const SOON = /^(?:first\s+thing\s+)?in\s+the\s+morning[\s,]+\S|\S\s+(?:first\s+thing\s+)?in\s+the\s+morning[\s.!]*$/i;
  function plainly(raw, now, { not = [], dmy = false } = {}) {
    if (UNSURE.test(` ${raw}`.replace(MONTHLY, ' '))) not = [...not, 'date', 'repeat'];
    const today = date(ymd(new Date(now))), out = { text: raw, due: '', at: '', pri: 0, repeat: null, topic: '', long: 0 };
    let t = ` ${raw} `, d = null, sameDay = null;
    // Tries a pattern as a whole word; fn returns false when it isn't what it looked like.
    const take = (src, fn, last) => {
      const m = new RegExp(`(?<=\\s)(?:${src})(?=[\\s,.;!?]*${last ? '$' : '(?:\\s|$)'})`, 'i').exec(t);
      if (!m || fn(m) === false) return false;
      // The start of a range ("5pm to 6pm", "june 5 to june 7"): use it, but keep the words, or half of it would be left behind.
      if (RANGE.test(t.slice(m.index + m[0].length))) return true;
      t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length);
      return true;
    };
    if (!not.includes('pri')) take('(?:p|!)([1-4])', m => { out.pri = +m[1] % 4; });
    // "#1-20" and "#3a" are problem numbers, not topics: one that starts with a number needs a word in it.
    if (!not.includes('topic')) take('#(?!\\d(?![A-Za-z0-9_-]*[A-Za-z\\u00c0-\\uffff]{2}))([A-Za-z0-9\\u00c0-\\uffff][A-Za-z0-9\\u00c0-\\uffff_-]{0,39})', m => { out.topic = m[1].replace(/_/g, ' '); });
    // "every morning", "sat morning", "every sunday night": which day comes from the rest, and the part of the day goes back in the words at the end, unless there's a time.
    // Other ways to say it, put the usual way: "1st of every month", "monthly on the 1st", "biweekly thurs", "nightly".
    if (!not.includes('repeat') && !not.includes('date')) {
      if (/\s(?:every|each)\s+\S+\s+(?:but|except)\s/i.test(t)) not = [...not, 'date', 'repeat']; // it can't leave days out, so the words stay
      else {
        t = t.replace(/(?<=\s)(?:(?:due|on|by)\s+)*(?:the\s+)?(?:(\d{1,2})(?:st|nd|rd|th)|(first))\s+(?:(?:day\s+)?of\s+)?(?:every|each)\s+month(?=[\s,.;!?])/i, (m, n) => `every ${n || 1}th`)
          .replace(new RegExp(`(?<=\\s)monthly\\s+on\\s+(?:the\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th|(?=\\s*$))|first)(?!\\s+${DAY}(?:[\\s,.;!?]|$))(?=[\\s,.;!?])`, 'i'), (m, n) => `every ${n || 1}th`)
          .replace(/(?<=\s)yearly\s+on(?=\s)/i, 'every year on')
          .replace(new RegExp(`(?<=\\s)(?:bi-?weekly|fortnightly)\\s+(?:on\\s+)?(?=${DAY}[\\s,.;!?])`, 'i'), 'every other ')
          .replace(/(?<=\s)every\s+fortnight(?=[\s,.;!?])/i, 'every 2 weeks')
          .replace(new RegExp(`(?<=\\s)nightly${OFTEN}`, 'i'), 'every night');
      }
    }
    let part = '', tail = ''; // a part of the day, which also settles a time with no am or pm
    if (!not.includes('repeat') && !not.includes('date')) {
      const PART = '(morning|afternoon|evening|night)s?', END = `(?=[\\s,.;!?]*(?:$|(?:at|by|@)\\s*\\d|\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m))`, LIST = `${DAY}(?:(?:\\s*(?:,|&|\\+|/|and)\\s*|\\s+)${DAY})*`;
      const keep = (w, days) => { part = w.toLowerCase(); tail = part === 'night' ? 'at night' : `in the ${part}`; return days; };
      const every = new RegExp(`(?<=\\s)(?:every|each)\\s+(other\\s+)?(?:(${LIST}|weekday|weekend)\\s+|(week)(?=night))?${PART}${END}`, 'i'), one = new RegExp(`(?<=\\s)(${DAY})\\s+(?:in\\s+the\\s+)?${PART}${END}`, 'i');
      const was = t;
      t = t.replace(every, (m, other, days, week, w) => keep(w, `every ${other || ''}${days || (week ? 'weekday' : 'day')}`));
      if (t === was) t = t.replace(one, (m, day, w, at) => (day === 'SAT' && raw !== raw.toUpperCase()) || /(?:[,&+/]|\b(?:and|or|the|an?|in|my|our|your|about|last|dr|mrs?|ms))\s*$/i.test(t.slice(0, at)) ? m : keep(w, day));
    }
    if (!not.includes('repeat')) {
      const set = (n, unit, days = []) => { out.repeat = { n, unit, days }; };
      const list = `${DAY}(?:(?:\\s*(?:,|&|\\+|/|and)\\s*|\\s+)${DAY})*`;
      const onDays = m => set(1, 'week', [...new Set(m[1].match(new RegExp(DAY, 'gi')).map(dayNo))].sort());
      // "each", "evry" and "repeat every" all mean "every".
      const unit = `(?:(?:other|2nd|\\d{1,2})\\s+)?(?:${DAY}|days?|weeks?|months?|years?|weekdays?|weekends?)|\\d{1,2}(?:st|nd|rd|th)`;
      t = t.replace(new RegExp(`(?<=\\s)(?:(?:repeat(?:s|ing)?|recurring)\\s+)?(?:every|each|evry|evrey|eveyr|evey)(?:\\s+(?=(?:${unit})(?:[\\s,.;!?&+/]|$))|(?=${DAY}(?:[\\s,.;!?&+/]|$)))`, 'gi'), 'every ');
      // "every monday night football" keeps its name.
      t = t.replace(new RegExp(`(?<=\\s)every\\s+(${DAY})(?=\\s+(?:morning|afternoon|evening|night)\\s+[a-z])`, 'i'), (m, w) => { set(1, 'week', [dayNo(w)]); return `\ue010${w}`; }); // the mark keeps the day from being read again
      // "every first monday", "last friday of every month", "last day of every month". "every 2nd monday" on its own is every other one.
      const WHICH = '(first|1st|second|2nd|third|3rd|fourth|4th|last)', EACH = '\\s+(?:of|in)\\s+(?:the|every|each)\\s+month';
      const nthDay = (w, day) => {
        const which = /^l/i.test(w) ? -1 : { f: /^fi/i.test(w) ? 1 : 4, s: 2, t: 3 }[w[0].toLowerCase()] || +w[0];
        const at = k => whichDay(today.getFullYear(), today.getMonth() + k, which, dayNo(day));
        d = at(0) >= today ? at(0) : at(1); out.repeat = { n: 1, unit: 'month', days: [dayNo(day)], which };
      };
      const lastDay = () => { d = new Date(today.getFullYear(), today.getMonth() + 1, 0); out.repeat = { n: 1, unit: 'month', days: [], on: 31 }; };
      out.repeat || take(`(?:every|each)\\s+${WHICH}\\s+(${DAY})${EACH}`, m => nthDay(m[1], m[2]))
        || take(`(?:every|each)\\s+(first|1st|third|3rd|fourth|4th|last)\\s+(${DAY})`, m => nthDay(m[1], m[2]))
        || take(`(?:(?:on|by|due)\\s+)*(?:the\\s+)?${WHICH}\\s+(${DAY})\\s+(?:of|in)\\s+(?:every|each)\\s+month`, m => nthDay(m[1], m[2]))
        || take(`monthly\\s+on\\s+(?:the\\s+)?${WHICH}\\s+(${DAY})`, m => nthDay(m[1], m[2]))
        || take('(?:(?:on|by|due)\\s+)*(?:(?:every|each)\\s+last\\s+day\\s+of\\s+(?:the|every|each)\\s+month|(?:the\\s+)?(?:last\\s+day|end)\\s+of\\s+(?:every|each)\\s+month)', lastDay);
      out.repeat || take(`every\\s+day|everyday${OFTEN}`, () => set(1, 'day'))
        // Only with a time: "trip mon-fri" is more likely one week.
        || take(`(?:every\\s+|on\\s+)?(?:mon(?:day)?\\s*(?:-|–|to|thru|through)\\s*fri(?:day)?|m\\s?[-–]\\s?f)(?=[\\s,]+(?:(?:at|by|@)\\s*\\d|\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m))`, () => set(1, 'week', [1, 2, 3, 4, 5]))
        || take('(?:every\\s+weekdays?|weekdays)', () => set(1, 'week', [1, 2, 3, 4, 5]))
        || take('every\\s+weekend', () => set(1, 'week', [0, 6]))
        || take(`every\\s+(other\\s+|2nd\\s+)?(${list})`, m => set(m[1] ? 2 : 1, 'week', [...new Set(m[2].match(new RegExp(DAY, 'gi')).map(dayNo))].sort()))
        || take(`(?:repeat(?:s|ing)?|recurring|weekly)\\s+(?:on\\s+)?(${list})`, onDays, true)
        || take(`(?:on\\s+)?((?:sun|mon|tues|wednes|thurs|fri|satur)days(?:\\s*(?:,|&|\\+|/|and)\\s*(?:sun|mon|tues|wednes|thurs|fri|satur)days)*)${OFTEN}`, onDays)
        // "gym mon wed fri" with no "every". Two days side by side ("fri sat") could be just one weekend, so they don't count.
        || take(`(?:on\\s+)?(${DAY}(?:(?:\\s*[,/&+]\\s*|\\s+(?:and\\s+)?)${DAY})+|${DAY}(?:\\s*,\\s*${DAY})+,?\\s+and\\s+${DAY})${OFTEN}`, m => { const k = [...new Set(m[1].match(new RegExp(DAY, 'gi')).map(dayNo))]; return k.length < 2 || (k.length === 2 && [1, 6].includes(Math.abs(k[0] - k[1]))) || /\b(?:the|an?|in|my|dr|mrs?|ms)\s*$/i.test(t.slice(0, m.index)) ? false : onDays(m); })
        || take('every\\s+(other|\\d{1,2})\\s+(day|week|month|year)s?', m => { const n = m[1].toLowerCase() === 'other' ? 2 : +m[1]; if (!n) return false; set(n, m[2].toLowerCase()); })
        // How a school timetable puts it.
        || take(`(?:every\\s+|on\\s+)?(m/w/f|mwf|t/th|tu/th|tth|tuth)${OFTEN}`, m => m[1].includes('/') || /^(?:MWF|TTH|TTh|TuTh|TUTH)$/.test(m[1]) || /every/i.test(m[0]) ? set(1, 'week', /^m/i.test(m[1]) ? [1, 3, 5] : [2, 4]) : false)
        || take(`once\\s+(?:a|every)\\s+(day|week|month|year)${OFTEN}`, m => set(1, m[1].toLowerCase()))
        || take('every\\s+(week|month|year)', m => set(1, m[1].toLowerCase()))
        || take('every\\s+(\\d{1,2})(?:st|nd|rd|th)', m => { d = dayOfMonth(today, +m[1]); if (!d) return false; set(1, 'month'); })
        || take(`(daily|weekly|monthly|yearly)${OFTEN}`, m => set(1, { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[m[1].toLowerCase()]));
    }
    // "party fri and sat" isn't sure to be every week: it's for the first of them, and the words keep both.
    if (!out.repeat && !not.includes('date')) {
      const m = new RegExp(`(?<=\\s)${DAY}(?:(?:\\s*[,/&+]\\s*|\\s+(?:and\\s+)?)${DAY})+${OFTEN}`, 'i').exec(t);
      if (m && !/\b(?:the|an?|in|my|dr|mrs?|ms|next|last)\s*$/i.test(t.slice(0, m.index))) d = m[0].match(new RegExp(DAY, 'gi')).map(w => coming(today, dayNo(w))).sort((a, b) => a - b)[0];
    }
    // How long it takes: "read for 20 min", "essay 1.5 hours". Up to three hours, like the timer.
    const HOURS = '(hours?|hrs?|h|minutes?|mins?|m)', length = (n, u) => {
      const v = Math.round((/half/i.test(n) ? .5 : /^an?$/i.test(n) ? 1 : +n) * (/^h/i.test(u) ? 60 : 1));
      if (!(v > 0 && v <= 180)) return false;
      out.long = v;
    };
    const lasts = !not.includes('long');
    if (lasts) take(`for\\s+(half\\s+an|an?|\\d{1,3}(?:\\.5)?)\\s*${HOURS}`, m => length(m[1], m[2]));
    if (!not.includes('date')) {
      // "dinner fri at 7 with mia": what comes after says the number is a time.
      const ALONG = '(?=\\s+(?:with|w/|for|vs\\.?|at|in|and)\\s+(?!(?:an?|one)\\s+(?:dollar|buck)|under\\b|over\\b|older|younger|up\\b|above|below)[a-z])';
      // Right beside a time, a short name is a day wherever it is: "essay fri 3pm about bees".
      const TIME = '(?:(?:(?:at|from)\\s+|@\\s*)?(?:\\d{1,2}(?::\\d\\d)?\\s*(?:[ap]\\.?m\\.?)?\\s*(?:[-–]|to)\\s*)?\\d{1,2}(?::\\d\\d)?\\s*[ap]\\.?m\\b|(?:(?:at|by)\\s+)?(?:noon|midnight)\\b|\\d(?:st|nd|rd|th)\\s+(?:period|hour|block)\\b|(?:period|block)\\s+\\d|at\\s+\\d{1,2}(?::\\d\\d)?' + ALONG + ')', whole = { sun: 'sunday', mon: 'monday', wed: 'wednesday', fri: 'friday', sat: 'saturday' };
      if (!out.repeat) t = t.replace(new RegExp(`(?<=\\s)(?<!\\b(?:the|an?|in|my|dr|mrs?|ms|i|he|she|we|they|you|who)\\s+)(?:(sun|mon|weds?|fri|sat)(?=\\s+${TIME})|(?<=\\d\\s*[ap]m\\s+)(sun|mon|weds?|fri|sat)(?=[\\s,.;!?]))`, 'gi'), m => m === 'SAT' && raw !== raw.toUpperCase() ? m : whole[m.slice(0, 3).toLowerCase()]);
      let bare = false, later = ''; // a time with no am or pm
      const clock = (h, m, half) => {
        h = +h; m = +(m || 0);
        bare = !half && h > 0 && h < 12;
        if (half) { if (h < 1 || h > 12) return false; h = h % 12 + (/p/i.test(half) ? 12 : 0); }
        else if (h >= 1 && h <= 7) h += 12; // "at 5" is hardly ever 5 in the morning
        if (h > 23 || m > 59) return false;
        out.at = `${pad(h)}:${pad(m)}`;
      };
      // "in 2 hours". Not "run 5k in 30 min", where it's how long and not when.
      const soon = last => take('in\\s+(half\\s+an|an?|\\d{1,3})\\s*(hours?|hrs?|h|minutes?|mins?|m)', m => {
        if (!last && m.index > 1) return false; // "in an hour call mom"
        if (/\d/.test(t.slice(0, m.index))) return false;
        const n = /half/i.test(m[1]) ? .5 : +m[1] || 1, w = new Date(now + n * (/^h/i.test(m[2]) ? 36e5 : 6e4));
        out.at = `${pad(w.getHours())}:${pad(w.getMinutes())}`; d = date(ymd(w));
      }, last);
      const bareAt = () => take('at\\s+(\\d{1,2})', m => clock(m[1]), true);
      // "5pm-6pm" and "5-6pm": the start, with the words left as they are.
      const span = /(?<=\s)(\d{1,2})(?::(\d\d))?\s*(?:([ap])\.?m\.?)?\s*(?:[-–]|(?:to|until|till)\s)\s*(\d{1,2})(?::\d\d)?\s*([ap])\.?m\b/i.exec(t);
      // "8am and 8pm": one to-do has one time. The words keep both, so neither is lost, and it's set for the first that's still to come.
      const two = span ? null : /(?<=\s)(\d{1,2})(?::(\d\d))?\s*([ap])\.?m?\.?\s*(?:,|&|\+|\/|and|or|then)\s*(?:and\s+)?(?:at\s+)?(?:(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b)/i.exec(t);
      // "mon/wed 4-6", right after a day: hours. "read ch 3-5" isn't.
      const hours = !span && !two && new RegExp(`[\\s,/&+](?:${DAY}|today|${TOMORROW})\\s+(\\d{1,2})(?::(\\d\\d))?\\s*[-–]\\s*\\d{1,2}(?::\\d\\d)?\\s*$`, 'i').exec(` ${raw}`);
      // "class from 9 to 10:15 mon", "practice 3:30-5 tue": the start, where a day or a "from" says it's a time and not a verse or a score.
      const dayish = new RegExp(`(?<=\\s)(?:${DAY}|today|tonight|${TOMORROW}|${MONTH}\\.?\\s+\\d{1,2}|\\d{1,2}/\\d{1,2}(?=\\s+(?:from\\s|\\d{1,2}(?::\\d\\d)?\\s*[-–]\\s*\\d)))(?=[\\s,.;!?])`, 'i').test(t) || !!out.repeat;
      const loose = !span && !two && !hours && /(?<=\s)(from\s+)?(\d{1,2})(?::([0-5]\d))?\s*(?:[-–]|(?:to|until|till)\s)\s*(\d{1,2})(?::([0-5]\d))?(?=[\s,.;!?])/i.exec(t);
      const slot = loose && +loose[2] > 0 && +loose[2] < 13 && +loose[4] > 0 && +loose[4] < 13 && (loose[3] || loose[5] ? loose[1] || dayish : (loose[1] || SHIFT.test(t)) && dayish) ? loose : null;
      if (slot) { clock(slot[2], slot[3]); if (!out.repeat) t = t.replace(/(?<=\s)(sun|mon|weds?|fri|sat)(?=\s+(?:from\s+)?\d{1,2}(?::\d\d)?\s*(?:[-–]|(?:to|until|till)\s))/i, m => whole[m.slice(0, 3).toLowerCase()]); }
      else if (hours) { clock(hours[1], hours[2]); if (!out.repeat) t = t.replace(/(?<=\s)(sun|mon|weds?|fri|sat)(?=\s+\d{1,2}(?::\d\d)?\s*[-–])/i, m => whole[m.slice(0, 3).toLowerCase()]); }
      else if (two) { clock(two[4], two[5], two[6]); later = out.at; clock(two[1], two[2], two[3]); }
      else if (span) clock(span[1], span[2], span[3] || (+span[1] % 12 > +span[4] % 12 && /p/i.test(span[5]) ? 'a' : span[5]));
      else soon(true) || soon(false) || take('(?:(?:due|at|by)\\s+){0,2}(?:@\\s*)?(\\d{1,2})(?::(\\d\\d))?\\s*([ap])\\.?m\\.?', m => clock(m[1], m[2], m[3]))
        || take('(?:at|by)\\s+([01]\\d|2[0-3]):(\\d\\d)', m => { out.at = `${m[1]}:${m[2]}`; })
        || take('(?:due\\s+)?(?:at|by)\\s+(\\d{1,2}):(\\d\\d)', m => clock(m[1], m[2]))
        || bareAt()
        || take('at\\s+noon', () => { out.at = '12:00'; })
        || take('(?:(?:due|by|before|at)\\s+){1,2}midnight', () => { out.at = '23:59'; }); // the end of that day, the way homework is due
      const is = x => { if (!x) return false; d = x; };
      let named = false; // a plain weekday
      const day = n => { named = true; return is(coming(today, n)); };
      // Short names that are more likely something else: "in the sun", "dr sun", "SAT prep".
      const short = m => (m[1] === 'SAT' && raw !== raw.toUpperCase()) || /\b(?:the|an?|in|my|dr|mrs?|ms|i|he|she|we|they|you|who)\s*$/i.test(t.slice(0, m.index)) ? false : day(dayNo(m[1]));
      // The name of something, not when it is: "the sunday game", "re: friday meeting".
      const partOf = m => new RegExp(`^${DAY}`, 'i').test(m[0]) && /(?:\bre:|\b(?:the|an?|my|our|your|about))\s*$/i.test(t.slice(0, m.index)) && /^\s+[a-z]/i.test(t.slice(m.index + m[0].length));
      const dayPart = (src, days) => {
        const fn = m => { part = m[1].toLowerCase(); return is(plus(today, days)); }, words = `${src}\\s+(?:in\\s+the\\s+)?(morning|afternoon|evening|night)`;
        return take(words, fn, true) || take(words, m => m.index > 1 ? false : fn(m));
      };
      const holiday = () => { const m = /\b(?:new year['’]?s (eve|day)|christmas (eve|day))[\s,.;!?]*$/i.exec(t); return !!m && is(m[1] ? /eve/i.test(m[1]) ? onDay(today, 11, 31) : onDay(today, 0, 1) : onDay(today, 11, /eve/i.test(m[2]) ? 24 : 25)); };
      if (!d) t = t.replace(new RegExp(`^\\s+(${DAY})\\s*(?::|\\s[-–])\\s+(?!${DAY}(?:\\s|$))(?=\\S)`, 'i'), (m, w) => { day(dayNo(w)); return ' '; }); // "tuesday: essay", "fri - quiz"
      if (d && ymd(d) === ymd(today)) take('today', () => {}); // "call today in 1 hour"
      const lead = d ? null : LEAD, by = '(?:(?:due|by|for)\\s+){0,2}'; // not "this" or "on": "finish this today"
      const slashed = m => { const [mo, da] = (dmy && m[2] <= 12) || m[1] > 12 ? [m[2], m[1]] : [m[1], m[2]]; return is(onDay(today, mo - 1, +da, m[3] && +m[3].padStart(4, '20'))); };
      // "a week from friday" counts from there, so it goes before the day on its own.
      const weeks = `${by}(an?|one|two|three|four|\\d{1,2})\\s+(day|week)s?\\s+from\\s+(today|now|${TOMORROW}|${DAY})`;
      // "exam jan 5-7", "break dec 20 - jan 3": its first day, or today once it's going on. The words stay, as they say how long it is.
      const trip = lead && !out.repeat && new RegExp(`(?<=\\s)(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:[-–]|(?:to|through|thru|until|till)\\s)\\s*(?:(${MONTH})\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?=[\\s,.;!?])(?!\\s*[ap]\\.?m\\b)`, 'i').exec(t);
      // "camp 1/11-1/15" too, but not "sugar 1/2 - 3/4": it's at the end, and dates that small are more likely fractions.
      const cut = lead && !out.repeat && !trip && /(?<=\s)(\d{1,2})\/(\d{1,2})\s*(?:[-–]|(?:to|through|thru|until|till)\s)\s*(\d{1,2})\/(\d{1,2})[\s,.;!?]*$/i.exec(t), flip = cut && ((dmy && cut[2] < 13 && cut[4] < 13) || cut[1] > 12 || cut[3] > 12);
      const from = cut && (/[a-z]/i.test(cut[0]) || cut.slice(1).some(n => n > 4)) && onDay(today, cut[flip ? 2 : 1] - 1, +cut[flip ? 1 : 2]), to = from && onDay(today, cut[flip ? 4 : 3] - 1, +cut[flip ? 3 : 4]);
      const starts = trip ? onDay(today, monthNo(trip[1]), +trip[2]) : to ? from : null, ends = trip ? onDay(today, monthNo(trip[3] || trip[1]), +trip[4]) : to || null;
      // "due mon 1/4", "monday, jan 4": the day only says the date again, so it goes too. One that doesn't match stays, so it can be seen.
      if (lead && !out.repeat && !starts) {
        const DATE = `(?:(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})/(\\d{1,2})(?=(?:/(?:20)?\\d\\d)?[\\s,.;!?]*(?:$|\\s\\d)))(?!\\d)`, says = (w, mo, da, a, b) => (mo ? onDay(today, monthNo(mo), +da) : onDay(today, ...((dmy && b <= 12) || a > 12 ? [b - 1, +a] : [a - 1, +b])))?.getDay() === dayNo(w);
        t = t.replace(new RegExp(`(?<=\\s)(?<!\\b(?:the|an?|dr|mrs?|ms)\\.?\\s+)(${DAY}),?\\s+(${DATE})`, 'i'), (m, w, all, ...n) => says(w, ...n) ? all : m).replace(new RegExp(`(?<=\\s)(${DATE}),?\\s+(${DAY})(?=[\\s,.;!?])`, 'i'), (m, all, mo, da, a, b, w) => says(w, mo, da, a, b) ? all : m);
      }
      // "midterms week of jan 11": from that day, with the words kept, as it's the whole week.
      const weekOf = lead && !out.repeat && new RegExp(`\\bweek\\s+of\\s+(?:(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})/(\\d{1,2}))[\\s,.;!?]*$`, 'i').exec(t);
      if (weekOf) { if (weekOf[1]) is(onDay(today, monthNo(weekOf[1]), +weekOf[2])); else slashed([0, weekOf[3], weekOf[4]]); }
      else if (starts && ends && (!trip || trip[3] || +trip[4] > +trip[2])) is(ends < starts ? today : starts);
      else if (lead) take(weeks, m => {
        const n = +m[1] || { two: 2, three: 3, four: 4 }[m[1].toLowerCase()] || 1, w = m[3].toLowerCase(), k = dayNo(w);
        return is(plus(/^(?:today|now)$/.test(w) ? today : new RegExp(`^${TOMORROW}$`).test(w) ? plus(today, 1) : coming(today, k), n * (/^w/i.test(m[2]) ? 7 : 1)));
      }) || take(`${lead}(\\d{4})-(\\d\\d)-(\\d\\d)`, m => is(onDay(today, m[2] - 1, +m[3], +m[1])))
        || take(`${by}(?:today|tdy|2day)(?!\\s+(?:in\\s+the\\s+)?(?:morning|afternoon|evening|night)[\\s,.;!?]*$)`, m => /\bthe\s*$/i.test(t.slice(0, m.index)) && /^\s*today/i.test(m[0]) && /^\s+[a-z]/i.test(t.slice(m.index + m[0].length)) ? false : is(today)) // "watch the today show"
        || take('(?:due|from)\\s+yesterday', () => is(plus(today, -1)))
        || take(`${by}tod`, () => is(today), true)
        || take('tod', m => m.index > 1 || /^T/.test(m[0]) ? false : is(today)) // "tod call mum", but not a person called Tod
        || take('(?:tonight|tonite|2nite)', () => { part = 'night'; return is(today); })
        // The part of the day goes too, but not from the middle: in "book tomorrow evening class" it may belong to the class.
        || dayPart(`${by}${TOMORROW}`, 1)
        || dayPart('(?:this|today)', 0)
        || take('(?:(?:due|by)\\s+){0,2}(?:the\\s+)?day\\s+after\\s+tomorrow', () => is(plus(today, 2)))
        || take(`${by}${TOMORROW}`, () => is(plus(today, 1)))
        || take(`${lead}next\\s+(${DAY})`, m => is(plus(monday(today), (dayNo(m[1]) + 6) % 7)))
        || take(`${lead}next\\s+week(?!end)`, () => is(monday(today)))
        || take(`${lead}next\\s+weekend`, () => is(plus(monday(today), 5)))
        || take(`${lead}next\\s+month`, () => is(new Date(today.getFullYear(), today.getMonth() + 1, 1)))
        || take('(?:(?:on|by|over)\\s+)?this\\s+weekend|(?:on|by|over|at)\\s+the\\s+weekend', () => is(today.getDay() % 6 ? coming(today, 6) : today))
        || take('(?:(?:due|by|at|before)\\s+){0,2}(?:(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?(day|week|month)|(eod|eow|eom))', m => {
          const u = (m[1] || { d: 'day', w: 'week', m: 'month' }[m[2][2].toLowerCase()]).toLowerCase();
          return is(u === 'day' ? today : u === 'month' ? new Date(today.getFullYear(), today.getMonth() + 1, 0) : today.getDay() === 5 ? today : coming(today, 5));
        }, true)
        || take(`(?:(?:due|by|at|before)\\s+){0,2}(?:the\\s+)?end\\s+of\\s+(${MONTH})\\.?`, m => { if (/\b(?:on|about|of|from|since|until|till|to)\s*$/i.test(t.slice(0, m.index))) return false; const first = onDay(today, monthNo(m[1]), today.getMonth() === monthNo(m[1]) ? today.getDate() : 1); return is(first && new Date(first.getFullYear(), first.getMonth() + 1, 0)); }, true)
        || take('(?:due\\s+)?in\\s+(an?|\\d{1,3})\\s+(day|week|month)s?', m => {
          const n = +m[1] || 1, u = m[2].toLowerCase();
          is(u === 'month' ? new Date(today.getFullYear(), today.getMonth() + n, Math.min(today.getDate(), lastOf(today.getFullYear(), today.getMonth() + n))) : plus(today, n * (u === 'week' ? 7 : 1)));
        })
        || take(`${lead}(${MONTH})\\.?\\s+${NTH}(?:,?\\s+(20\\d\\d))?`, m => is(onDay(today, monthNo(m[1]), +m[2], m[3] && +m[3])))
        || take(`${lead}(?:the\\s+)?${NTH}\\s+(?:of\\s+)?(${MONTH})(?:,?\\s+(20\\d\\d))?`, m => is(onDay(today, monthNo(m[2]), +m[1], m[3] && +m[3])))
        || take('(?:(?:due|by|on)\\s+){1,2}(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)', m => is(dayOfMonth(today, +m[1])), true)
        // Beside a time, or after something that has a day, it needs no "on": "flight 6am the 2nd", "bday party the 16th".
        || take('(?:(?:for|from)\\s+)?the\\s+(\\d{1,2})(?:st|nd|rd|th)', m => out.at || EVENT.test(t.slice(0, m.index)) ? is(dayOfMonth(today, +m[1])) : false, true)
        || take(`${lead}(\\d{1,2})/(\\d{1,2})(?:/(20\\d\\d|\\d\\d))?`, m => /\d\/\d{1,2}\s*(?:[-–]|to|through|thru|until|till)\s*$/i.test(t.slice(0, m.index)) ? false : slashed(m), true) // not the end of a range
        // Before a time, or after "due", it's a date wherever it is: "dentist 1/5 2:30", "due 12/31 taxes".
        || take('(?:on\\s+)?(\\d{1,2})/(\\d{1,2})(?=\\s+(?:(?:at\\s+)?\\d{1,2}:[0-5]\\d[\\s,.;!?]*$|from\\s+\\d|\\d{1,2}(?::\\d\\d)?\\s*(?:[ap]\\.?m\\.?)?\\s*(?:[-–]|to\\s)\\s*\\d{1,2}(?::\\d\\d|\\s*[ap]\\.?m\\b)|\\d{1,2}:\\d\\d\\s*(?:[-–]|to\\s)\\s*\\d))', slashed)
        || take('(?:due|by)\\s+(?:on\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(20\\d\\d|\\d\\d))?', slashed)
        // At the front only where it can't be a fraction: "12/25 thank you notes", not "1/2 cup flour".
        || take('(\\d{1,2})/(\\d{1,2})', m => { const [mo, da] = dmy ? [m[2], m[1]] : [m[1], m[2]]; return m.index > 1 || da < 13 || +da <= +mo || mo > 12 ? false : is(onDay(today, mo - 1, +da)); })
        // Holidays. "by halloween" is only when; in "costume for halloween" the words say what it's for, so they stay.
        || take(`(?:(?:due|by|on|before)\\s+){0,2}(?:the\\s+)?(day|week)\\s+(before|after)\\s+(${FEAST})`, m => is(feast(today, m[3], dmy, (/^w/i.test(m[1]) ? 7 : 1) * (/^b/i.test(m[2]) ? -1 : 1))), true)
        || take(`(?:(?:due|by|before|b4|on)\\s+){1,2}(${FEAST})`, m => /\b(?:nights?|days?|weeks?|eve)\s*$/i.test(t.slice(0, m.index)) ? false : is(feast(today, m[1], dmy)), true)
        || take(`for\\s+(${FEAST})`, m => { is(feast(today, m[1], dmy)); return false; }, true)
        // Named days. The words stay, since they say what it's for.
        || holiday()
        // Whole names anywhere. Short ones that are also words ("sat", "sun") only at the end, or after "on" or "by".
        || take(`${lead}(sunday|monday|${TUE}|${WED}|${THU}|friday|${SAT}|tues?|thu(?:rs?)?)`, m => {
          if (partOf(m)) return false;
          // "saturday is mum's birthday" keeps its words and is for that day. "ask if saturday is still on" only talks about one.
          const rest = t.slice(m.index + m[0].length), about = /^\s+(?:is|isn['’]?t|was|works)\b/i.test(rest);
          if (!about || m.index <= 1) day(dayNo(m[1]));
          // "monday night football" is for Monday, and would make no sense as "night football".
          return !about && !/^\s+(?:morning|afternoon|evening|night)s?\s+[a-z]/i.test(rest);
        })
        || take('(?:due|by|on|this)\\s+(mon|weds?|fri|sat)', short)
        || take('(?:due|by|on|this)\\s+(sun)', m => m.index > 1 ? false : short(m))
        || take(`${lead}(sun|mon|weds?|fri|sat)`, short, true);
      // "gym 6p tmr": only beside a day, or it could be a price.
      if (!out.at && d) take('(?:at\\s+)?(\\d{1,2})(?::(\\d\\d))?([ap])', m => clock(m[1], m[2], m[3]));
      if (!out.at) take(`at\\s+(\\d{1,2})(?::(\\d\\d))?${ALONG}`, m => /\b(?:look(?:ing|s)?|star(?:e|ing)|aim|point|laugh|good|bad|is|are|was|were|stay|set|cap|buy|sell|kids|page|chapter|and|or|score[ds]?|temp(?:erature)?|oven|heat|bake)\s*$/i.test(t.slice(0, m.index)) || +m[1] > 12 ? false : clock(m[1], m[2]));
      // "every weekday 7:30 bus". A bus or a breakfast is in the morning.
      if (!out.at && (d || out.repeat)) take('(\\d{1,2}):([0-5][05])(?=\\s+[a-z])', m => t.slice(0, m.index).trim() ? false : clock(m[1], m[2], m[1] < 12 && /^\s+(?:(?:school\s+)?bus|breakfast|homeroom|alarm)\b/i.test(t.slice(m.index + m[0].length)) ? 'a' : undefined));
      if (!out.at) bareAt(); // "at 5 tomorrow": the 5 is at the end now the day has gone
      if (!out.at && (d || out.repeat)) take('(\\d{1,2}):([0-5][05])', m => clock(m[1], m[2]), true); // "dentist 5 jan 14:30"
      // "call mom 7:30", but not "a mile in 7:30" or "John 3:16".
      if (!out.at) take('(\\d{1,2}):([0-5][05])', m => /(?:\b(?:in|under|of|than|over|to|from|chapter|page|ch|verses?|john|matthew|mark|luke|psalms?|genesis|exodus|romans|proverbs|corinthians)|\d)\s*$/i.test(t.slice(0, m.index)) ? false : clock(m[1], m[2]), true);
      if (!out.at && d) take('(?:by\\s+)?noon', () => { out.at = '12:00'; }, true) || take('midnight', () => { out.at = '23:59'; }, true); // "meet sam noon tomorrow"
      if (!out.at) take('(?<=\\b(?:lunch|noon)\\s+)12', () => { out.at = '12:00'; }, true);
      if (later && !d && !out.repeat) { const passed = x => { const [h, m] = x.split(':'); return new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m) <= now; }; if (passed(out.at) && !passed(later)) out.at = later; }
      if (named) sameDay = x => { const [h, m] = out.at.split(':'), w = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m); return w > now && ymd(x) === ymd(plus(today, 7)) ? today : x; };
      // "study at 8", typed at four, is tonight: eight this morning has gone. Ten could still be tomorrow's until the evening.
      if (bare && !part && !out.repeat && /^(?:08|09|1[01])/.test(out.at) && (!d || ymd(d) === ymd(today))) { const [h, m] = out.at.split(':'), at = k => new Date(today.getFullYear(), today.getMonth(), today.getDate(), +h + k, m).getTime(), hour = new Date(now).getHours(); if (at(0) <= now && at(12) > now && (d || hour >= (h < 10 ? 12 : 18)) && !/\b(?:bus|breakfast|school|class|quiz|test|exam|dentist|doctor|bank|office|appt|appointment|homeroom|alarm|wake)\b/i.test(t)) out.at = `${+h + 12}:${m}`; }
      if (bare && part && out.at) { const [h, m] = out.at.split(':'); out.at = `${pad(h % 12 + (part === 'morning' ? 0 : 12))}:${m}`; } // "at 8 tonight"
    }
    // With no "for", only at the end, and not where it's part of something else ("every 20 min", "run 5k in 30 min").
    if (lasts && !out.long) take(`~?(\\d{1,3}(?:\\.5)?)\\s*${HOURS}`, m => /\b(?:in|every|each|after|before|last|next|first|than|within|under|over|to|by|at|of|the)\s*$/i.test(t.slice(0, m.index)) ? false : length(m[1], m[2]), true);
    // "party sat 7:30pm", typed on a Saturday afternoon, is tonight.
    if (d && out.at && !out.repeat && sameDay) d = sameDay(d);
    if (d) t = t.replace(/\s(?:starting|beginning)(?:\s+on)?\s*$/i, ' ');
    if (out.repeat && d) t = t.replace(/\s(?:starting|beginning|from)(?:\s+on)?\s*$/i, ' '); // "every fri starting jan 8"
    if (out.at) t = t.replace(/\s@\s*$/, ' '); // "meet sam @ 4:30"
    const text = t.replace(/\ue010/g, '').replace(/\s+([,.;!?])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;]+|(?:[\s,;]|\s[-–])+$/g, '');
    // Only a date and nothing else: it was the thing itself.
    if (!/[^\s,.;!?-]/.test(text)) return { text: raw.trim(), due: '', at: '', pri: 0, repeat: null, topic: '', long: 0 };
    out.text = tail && !out.at && (d || out.repeat) ? text.replace(/([.!?]*)$/, ` ${tail}$1`) : text;
    if (out.repeat) out.repeat = repeat(out.repeat, d ? ymd(d) : '');
    if (out.repeat && !d) {
      d = firstOf(out.repeat, today);
      // Today's time has gone, so it starts with the next one.
      const [h, m] = out.at.split(':');
      if (out.at && ymd(d) === ymd(today) && new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m) <= now) d = out.repeat.unit === 'week' && out.repeat.days.length ? firstOf(out.repeat, plus(d, 1)) : plus(d, 1);
    }
    // "pack bag in the morning": the next one. The words stay.
    if (!d && !out.at && !out.repeat && !not.includes('date') && SOON.test(text) && !/\b(?:every|each|always|usually|why|how|what|when|if|best|better|early|routine)\b/i.test(text)) d = new Date(now).getHours() < 6 ? today : plus(today, 1);
    if (out.at && !d) { const [h, m] = out.at.split(':'); d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m) > now ? today : plus(today, 1); }
    if (d) out.due = ymd(d);
    return out;
  }

  const firstOf = (r, today) => { let d = today; if (r.unit === 'week' && r.days.length) while (!r.days.includes(d.getDay())) d = plus(d, 1); return d; };
  // A safe repeat, or null. `on` remembers the 31st through shorter months.
  function repeat(r, due) {
    if (!r || !['day', 'week', 'month', 'year'].includes(r.unit)) return null;
    const n = Number.isInteger(r.n) && r.n > 0 && r.n < 100 ? r.n : 1;
    const days = r.unit === 'week' && Array.isArray(r.days) ? [...new Set(r.days.filter(d => Number.isInteger(d) && d >= 0 && d < 7))].sort() : [];
    const on = ['month', 'year'].includes(r.unit) ? (Number.isInteger(r.on) && r.on > 0 && r.on < 32 ? r.on : due ? date(due).getDate() : 0) : 0;
    const out = { n, unit: r.unit, days, on };
    // `which` is for "every first monday": a month, one weekday, and which of them.
    if (r.unit === 'month' && [1, 2, 3, 4, -1].includes(r.which) && Array.isArray(r.days) && r.days.length === 1 && [0, 1, 2, 3, 4, 5, 6].includes(r.days[0])) Object.assign(out, { days: [r.days[0]], on: 0, which: r.which });
    // Single days it won't come round on. They're dropped once they've gone by.
    const off = Array.isArray(r.off) ? [...new Set(r.off.filter(d => valid(d) && (!due || d > due)))].sort().slice(0, 60) : [];
    if (off.length) out.off = off;
    if (!valid(r.end)) return out;
    // With no more to come before its end, what's left is one ordinary thing.
    return due && next(out, due, date(due).getTime() + 432e5) > r.end ? null : { ...out, end: r.end };
  }
  // The next date after both the last one and today, so missed ones never pile up.
  // Today lasts until 4am, as it does in logic.js: finishing just after midnight mustn't skip a day.
  function next(r, due, now) {
    const today = ymd(new Date(now - 4 * 36e5)), start = date(due || today);
    let d = start;
    for (let k = 1; k < 20000; k++) {
      if (r.unit === 'day') d = plus(start, k * r.n);
      else if (r.unit === 'week' && !r.days.length) d = plus(start, 7 * k * r.n);
      else if (r.unit === 'week') {
        d = plus(start, k);
        const weeks = Math.round((plus(d, -((d.getDay() + 6) % 7)) - plus(start, -((start.getDay() + 6) % 7))) / 6048e5);
        if (!r.days.includes(d.getDay()) || weeks % r.n) continue;
      } else {
        const m = start.getMonth() + k * r.n * (r.unit === 'year' ? 12 : 1), y = start.getFullYear();
        d = r.which ? whichDay(y, m, r.which, r.days[0]) : new Date(y, m, Math.min(r.on || start.getDate(), lastOf(y, m)));
      }
      if (ymd(d) > today && !r.off?.includes(ymd(d))) return ymd(d);
    }
    return ymd(plus(date(today), 1));
  }
  const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // With its date, a plain weekly repeat can say which day it means.
  function repeatText(r, due) {
    if (r?.end) { const { end, ...x } = r, d = date(end), y = due && end.slice(0, 4) !== due.slice(0, 4) && d - date(due) > 31e9; return `${repeatText(x, due)} until ${d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(y && { year: 'numeric' }) })}`; }
    if (r && r.unit === 'week' && r.n < 3 && !r.days.length && due) r = { ...r, days: [date(due).getDay()] };
    if (!r) return '';
    const k = r.days.join('');
    if (r.which) return `${{ 1: 'First', 2: 'Second', 3: 'Third', 4: 'Fourth', [-1]: 'Last' }[r.which]} ${NAMES[r.days[0]]} of ${r.n === 1 ? 'every month' : `every ${r.n} months`}`;
    if (r.unit === 'month' && r.n === 1 && r.on === 31) return 'Last day of every month';
    if (r.unit === 'week' && r.n === 1 && k === '12345') return 'Every weekday';
    if (r.unit === 'week' && r.n === 1 && k === '06') return 'Every weekend';
    if (r.unit === 'week' && r.days.length) return `Every ${r.n === 2 ? 'other ' : r.n > 2 ? `${r.n} weeks on ` : ''}${r.days.length === 1 ? NAMES[r.days[0]] : r.days.map(d => NAMES[d].slice(0, 3)).join(', ')}`;
    return r.n === 1 ? `Every ${r.unit}` : r.n === 2 ? `Every other ${r.unit}` : `Every ${r.n} ${r.unit}s`;
  }

  // A real date, not just something shaped like one.
  const valid = s => /^\d{4}-\d\d-\d\d$/.test(s) && ymd(date(s)) === s;

  const api = { valid, date, parse, spans, asWord, sought, fits, repeat, next, repeatText, ymd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.When = api;
})(globalThis);
