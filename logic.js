// The rules of the app, with no page code in here, so they can be tested with `node --test`.
(root => {
  const W = typeof module !== 'undefined' && module.exports ? require('./when.js') : root.When;
  const R = typeof module !== 'undefined' && module.exports ? require('./routines.js') : root.Routines;
  const N = typeof module !== 'undefined' && module.exports ? require('./stickies.js') : root.Stickies;
  const Pages = typeof module !== 'undefined' && module.exports ? require('./notes.js') : root.Notes;
  const T = typeof module !== 'undefined' && module.exports ? require('./tally.js') : root.Tally;
  const P = typeof module !== 'undefined' && module.exports ? require('./pace.js') : root.Pace;
  // One of these files didn't arrive. Without it a good save would look broken and be replaced by an empty list, so nothing starts (app.js tries again).
  if (!W || !R || !N || !Pages || !T || !P) throw Error('Part of the app is missing');
  const DAY = 864e5, MAX_TODAY = 3, REST_DAYS = 30, MIN = 6e4;
  // Minutes after a reminder to check in again, if the thing hasn't been started.
  const FOLLOW = [15]; // once: any more, and people stop noticing them
  const SCENES = ['sea', 'pond', 'peak'];
  const STATES = ['inbox', 'today', 'later', 'note', 'done'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // The day turns over at 4am, so a late night doesn't wipe the plan at midnight.
  const dayOf = now => ymd(new Date(now - 4 * 36e5));
  const tonight = now => new Date(now - 4 * 36e5).setHours(28, 0, 0, 0);
  const addDays = (now, n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };
  let n = 0;
  const newId = now => now.toString(36) + '-' + (n++).toString(36) + Math.random().toString(36).slice(2, 6);

  const LONGEST = 180; // minutes, for one timer
  const empty = now => ({ v: 2, day: dayOf(now), seen: now, items: [], focus: null, mins: 15, custom: 0, sound: true, nudge: '', draft: '', follow: true, blunt: true, midway: false, auto: true, buzz: 0, every: 0, from: '09:00', to: '21:00', scene: 'sea', still: false, ambient: true, name: '', hub: '', by: 'date' });

  const spots = r => { const out = {}; for (const k of ['w', 'n']) if (Array.isArray(r?.[k]) && r[k].length === 2 && r[k].every(x => Number.isFinite(x) && Math.abs(x) < 2e4)) out[k] = [r[k][0], r[k][1]]; return out.w || out.n ? out : null; };

  // The sections of a list, each once.
  const parts = list => { const ids = new Set(); return (Array.isArray(list) ? list : []).filter(x => x && typeof x.id === 'string' && /^[\w-]{1,60}$/.test(x.id) && typeof x.text === 'string' && x.text.trim() && !ids.has(x.id) && ids.add(x.id)).slice(0, 200).map(x => ({ id: x.id, text: x.text.trim().slice(0, 60), ...(x.shut === true && { shut: true }) })); };

  // Small steps: [{ text, done }]. `step` always says the current one, so everything that shows a first step shows the right one.
  // The list is replaced, never changed in place: copies of a to-do may share it.
  const MAX_STEPS = 50;
  // Todoist's files keep its formatting as marks, like **this**. The words are kept and the marks aren't. The address behind [a name](https://…) goes to links, or stays beside the name.
  const unmark = (t, links) => String(t).replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, name, url) => { links?.push(url); return links || name === url ? name : `${name} ${url}`; })
    .replace(/(\*\*\*|\*\*|~~)(?=\S)([^\n]*?\S)\1/g, '$2').replace(/(^|[^\w_/])(__|_)(?=[^\s_])([^\n]*?[^\s_])\2(?![\w_])/g, (m, a, k, x) => /https?:/.test(m) ? m : a + x).replace(/(^|[\s("'])\*(?=[^\s*])([^*\n]*[^\s*])\*(?=$|[\s.,;:!?)"'])/g, '$1$2').replace(/`([^`\n]+)`/g, '$1');
  // The same for one to-do that came from there, whenever it came.
  function plainly(i) {
    const links = [], text = unmark(i.text, links).trim(), had = unmark(i.desc || '').trim(), more = links.filter(u => !had.includes(u));
    if (text) i.text = text;
    if (more.length || had) i.desc = [...more, ...(had ? [had] : [])].join('\n').slice(0, 16000);
    if (i.steps) i.steps = i.steps.map(x => ({ ...x, text: unmark(x.text).trim() || x.text }));
    return i;
  }
  const tidy = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x.text === 'string' && x.text.trim()).slice(0, MAX_STEPS).map(x => ({ text: x.text.trim().slice(0, 300), done: !!x.done }));
  const stepsOf = i => i.steps || (i.step ? [{ text: i.step, done: false }] : []);
  function setSteps(i, list) {
    const steps = tidy(list);
    if (steps.length) i.steps = steps; else delete i.steps;
    i.step = steps.find(x => !x.done)?.text || '';
  }
  // Adds one per line at the end, or in front of the current one.
  function addSteps(i, text, next) {
    const made = tidy(text.split('\n').map(t => ({ text: t.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, '') }))), old = stepsOf(i), at = old.findIndex(x => !x.done);
    setSteps(i, next && at >= 0 ? [...old.slice(0, at), ...made, ...old.slice(at)] : [...old, ...made]);
  }
  // Ticks off the current one. Returns false if there isn't one.
  function tickStep(i) {
    const list = stepsOf(i), at = list.findIndex(x => !x.done);
    if (at < 0) return false;
    setSteps(i, list.map((x, k) => k === at ? { ...x, done: true } : x));
    return true;
  }
  const doNext = i => !i.step ? '' : `${i.steps?.some(x => x.done) ? 'Next' : 'First'}: ${i.step}`;

  // Minutes spent on each day, for the look back: { day: ms }, the latest 60 days. Replaced, never changed in place.
  function daily(...all) {
    const sum = {};
    for (const days of all) if (days && typeof days === 'object' && !Array.isArray(days)) for (const [k, ms] of Object.entries(days)) if (W.valid(k) && Number.isFinite(ms) && ms > 0) sum[k] = Math.min(DAY, (sum[k] || 0) + ms);
    const keys = Object.keys(sum).sort().slice(-60);
    return keys.length ? Object.fromEntries(keys.map(k => [k, sum[k]])) : null;
  }

  // Accepts anything (old saves, pasted backups) and returns a state that is safe to use, or null.
  // A backup as it was pasted. One sent through email or a message can have been broken into lines, had its quotes curled or words put around it.
  function rescue(text) {
    const t = String(text || ''), own = t.slice(Math.max(0, t.indexOf('{')), t.lastIndexOf('}') + 1), lined = own.replace(/[ \t]*\r?\n(?:>[ \t]?)*/g, ' ').replace(/[\u200b\ufeff]/g, '');
    const tries = [() => t, () => own, () => lined, () => lined.replace(/\u00a0/g, ' '), () => lined.includes('"') ? '' : lined.replace(/[“”]/g, '"')];
    for (const f of tries) try { const r = JSON.parse(f()); if (r && Array.isArray(r.items)) return r; } catch {}
    return null;
  }
  function clean(raw, now) {
    if (!raw || !Array.isArray(raw.items)) return null;
    const num = (x, d) => Number.isFinite(x) ? x : d, str = x => typeof x === 'string' ? x : '';
    const s = empty(now), ids = new Set();
    for (const r of raw.items) {
      if (!r || !str(r.text).trim()) continue;
      let id = /^[\w-]{1,60}$/.test(r.id) ? r.id : newId(now);
      if (ids.has(id)) id = newId(now);
      ids.add(id);
      s.items.push({
        id, text: r.text, step: str(r.step), left: str(r.left),
        state: STATES.includes(r.state) ? r.state : 'inbox',
        due: W.valid(r.due) ? r.due : '',
        remind: Math.max(0, num(r.remind, 0)), follow: !!r.follow,
        made: num(r.made, now), touched: num(r.touched, now),
        doneAt: r.state === 'done' ? num(r.doneAt, now) : 0,
        spent: Math.max(0, num(r.spent, 0)), carried: !!r.carried,
        at: /^([01]\d|2[0-3]):[0-5]\d$/.test(r.at) && W.valid(r.due) ? r.at : '',
        pri: [1, 2, 3].includes(r.pri) ? r.pri : 0,
        repeat: W.valid(r.due) && r.state !== 'done' ? W.repeat(r.repeat, W.valid(r.base) ? r.base : r.due) : null,
        parent: str(r.parent),
        // Only there when used, so that a save from before they existed doesn't look changed to sync.js.
        ...(num(r.again, 0) > 0 && { again: r.again }), ...(num(r.late?.at, 0) > 0 && num(r.late.of, 0) > 0 && { late: { at: r.late.at, of: r.late.of } }), ...(r.state === 'done' && str(r.of) && { of: r.of }),
        // The page it came from, in Classroom or Calendar. Checked again before it's shown (google.js).
        ...(/^https:\/\/[\w.-]+\.google\.com\/\S*$/.test(r.url) && r.url.length <= 600 && { url: r.url }),
        // How long it usually takes, if that was said.
        ...(Number.isInteger(r.est) && r.est > 0 && r.est <= LONGEST && { est: r.est }),
        // How long it was given in today's plan.
        ...(r.state === 'today' && Number.isInteger(r.mins) && r.mins > 0 && r.mins <= LONGEST && { mins: r.mins }),
        // Moved by hand: below 0 sits above everything sorted automatically, over 0 below it.
        ...(num(r.pos, 0) !== 0 && { pos: r.pos }),
        // The date a repeat was due on, when just this one was moved to another day.
        ...(W.valid(r.base) && W.valid(r.due) && (r.of || r.repeat) && { base: r.base }),
        // The map: put there by hand, and dragged this far from its parent (wide and narrow screens apart).
        ...(daily(r.days) && { days: daily(r.days) }),
        ...(tidy(r.steps).length && { steps: tidy(r.steps) }),
        // Kept in one piece: not counted or split up by itself.
        ...(r.whole === true && { whole: true }),
        // How many of it there are, and how many are done.
        ...(T.tidy(r.tally) && { tally: T.tidy(r.tally) }),
        // How much is enough today, and whether that was reached. Gone the next day.
        // Spread over the days until it's due, or offered to be.
        ...(P.spreads(r.spread) && { spread: P.spreads(r.spread) }),
        ...(P.tidy(r.enough, dayOf(now)) && { enough: P.tidy(r.enough, dayOf(now)) }), ...(r.off === dayOf(now) && r.state === 'later' && { off: r.off }),
        // Its colour on the map, 1 to 6, and a few words explaining it. Neither is there until it's chosen or written.
        ...([1, 2, 3, 4, 5, 6].includes(r.hue) && { hue: r.hue }), ...(str(r.about).trim() && { about: r.about.trim().slice(0, 200) }),
        ...(r.hub === true && r.state === 'note' && { hub: true }), ...(r.onmap === true && { onmap: true }), ...(r.apart === true && r.state === 'note' && { apart: true }), ...(spots(r.spot) && { spot: spots(r.spot) }),
        ...(Array.isArray(r.links) && r.links.length && { links: r.links }),
        // Lists (lists.js): what a list is for and its sections, then which section something is in, its place there, and its details.
        ...(r.state === 'note' && ['do', 'keep'].includes(r.list) && { list: r.list }), ...(r.state === 'note' && parts(r.secs).length && { secs: parts(r.secs) }),
        ...(/^[\w-]{1,60}$/.test(str(r.sec)) && { sec: r.sec }), ...(r.kept === true && r.state === 'note' && { kept: true }), ...(Number.isFinite(r.ord) && { ord: r.ord }), ...(handed(r.hand) && { hand: r.hand }), ...(handed(r.pin) && { pin: r.pin }), ...(str(r.desc).trim() && { desc: r.desc.slice(0, 16000) })
      });
    }
    for (const i of s.items) { if (/^td-/.test(i.id)) plainly(i); if (i.secs) i.secs = i.secs.map(x => /^sc-/.test(x.id) ? { ...x, text: unmark(x.text) } : x); if (i.steps) setSteps(i, i.steps); }
    untangle(s);
    // Connections go to something that exists, never to the thing itself, and never twice between the same two.
    const pairs = new Set();
    for (const i of s.items) if (i.links) setLinks(i, i.links.filter(l => {
      const pair = l && [i.id, l.to].sort().join(' ');
      return l && typeof l.to === 'string' && l.to !== i.id && (!l.to || ids.has(l.to)) && !pairs.has(pair) && pairs.add(pair);
    }).map(l => { const text = str(l.text).replace(/\s+/g, ' ').trim().slice(0, 40); return { to: l.to, ...(text && { text }) }; }));
    s.day = str(raw.day) || s.day;
    s.seen = num(raw.seen, now);
    s.mins = Math.min(LONGEST, Math.max(1, Math.round(num(raw.mins, 15))));
    s.custom = Math.min(LONGEST, Math.max(0, Math.round(num(raw.custom, 0))));
    s.sound = raw.sound !== false;
    s.nudge = /^\d\d:\d\d$/.test(raw.nudge) ? raw.nudge : '';
    s.draft = str(raw.draft);
    s.follow = raw.follow !== false;
    s.blunt = raw.blunt !== false;
    s.midway = !!raw.midway;
    s.auto = raw.auto !== false;
    if ([5, 10, 15].includes(raw.buzz)) s.buzz = raw.buzz;
    if ([30, 60, 120].includes(raw.every)) s.every = raw.every;
    for (const k of ['from', 'to']) if (/^([01]\d|2[0-3]):[0-5]\d$/.test(raw[k])) s[k] = raw[k];
    s.scene = SCENES.includes(raw.scene) ? raw.scene : 'sea';
    s.still = !!raw.still;
    if (['light', 'dark'].includes(raw.shade)) s.shade = raw.shade; // the look, whatever the hour
    s.ambient = raw.ambient !== false;
    // The background sound, if not the scene's own, and how loud.
    if (['rain', 'hum', 'fire'].includes(raw.hum)) s.hum = raw.hum;
    if (Number.isInteger(raw.loud) && raw.loud >= 1 && raw.loud <= 10 && raw.loud !== 5) s.loud = raw.loud;
    if (raw.voice === 'on') s.voice = 'on'; // the timer speaks. It was once just true, with a poorer voice, so that no longer counts
    if (raw.shown === true) s.shown = true; // the buttons stay while a timer runs
    s.name = str(raw.name).slice(0, 40);
    if (raw.keys === false) s.keys = false; // keyboard shortcuts switched off
    const threes = (r, more) => Array.isArray(r) ? r.filter(x => Array.isArray(x) && (x.length === 3 || (more && x.length === 4 && num(x[3]?.spent, -1) >= 0)) && typeof x[0] === 'string' && W.valid(x[1]) && W.valid(x[2])).slice(0, 1000) : [], slid = threes(raw.slid), hops = threes(raw.hops, true);
    if (W.valid(raw.recap)) s.recap = raw.recap; // the last Sunday whose week was looked at, on this device only
    if (slid.length) s.slid = slid;
    if (hops.length) s.hops = hops; // the repeats that last moved on by themselves: [id, from, to, any progress it had]
    if (raw.moved === true) s.moved = true; // has found out that things can be moved
    if (raw.swiped === true) s.swiped = true; // has found out that swiping deletes
    s.hub = str(raw.hub).slice(0, 40);
    if (Array.isArray(raw.gone) && raw.gone.length) s.gone = raw.gone.filter(x => typeof x === 'string').slice(-1000);
    if (['date', 'pri', 'topic'].includes(raw.by)) s.by = raw.by;
    // Routines, and the one under way today. Only there when used.
    const routines = R.tidy(raw.routines), run = routines && R.under(raw.run, routines, dayOf(now));
    if (routines) s.routines = routines;
    if (run) s.run = run;
    const ran = routines && R.times(raw.ran, routines);
    if (ran) s.ran = ran;
    const stickies = N.tidy(raw.stickies);
    if (stickies) s.stickies = stickies;
    const pages = Pages.tidy(raw.pages, now);
    if (pages) s.pages = pages;
    const f = raw.focus;
    // A newer plan from another device can move what the timer is on out of today. The timer carries on. Only a person moving it stops that.
    if (f && s.items.some(i => i.id === f.id && (i.state === 'today' || (i.state === 'later' && i.carried))) && num(f.total, 0) > 0)
      s.focus = { id: f.id, total: f.total, used: Math.max(0, num(f.used, 0)), since: Number.isFinite(f.since) ? f.since : null, ...(P.round(f.r) && { r: P.round(f.r) }), ...(P.mark(f.was) && { was: P.mark(f.was) }) };
    if (P.sets(raw.sets)) s.sets = P.sets(raw.sets);
    // A break that ended over an hour ago is forgotten.
    const b = raw.rest;
    if (!s.focus && b && num(b.at, 0) > 0 && b.at <= now + MIN && num(b.total, 0) > 0 && b.total <= 60 * MIN && b.at + b.total > now - 60 * MIN) s.rest = { id: s.items.some(i => i.id === b.id && i.state !== 'done') ? b.id : '', at: b.at, total: b.total, ...(P.round(b.r) && { r: P.round(b.r) }), ...(P.mark(b.was) && { was: P.mark(b.was) }) };
    return s;
  }

  // Everything hangs from something that exists, and never from itself.
  function untangle(s) {
    const by = new Map(s.items.map(i => [i.id, i]));
    for (const i of s.items) {
      if (!by.has(i.parent)) i.parent = '';
      for (let p = i, seen = new Set(); p.parent; p = by.get(p.parent) || { parent: '' }) {
        if (seen.has(p.id)) { i.parent = ''; break; }
        seen.add(p.id);
      }
    }
  }

  const get = (s, id) => s.items.find(i => i.id === id);
  const inState = (s, st) => s.items.filter(i => i.state === st);

  // One line, one thought. Bullets and numbering from pasted lists are dropped.
  function add(s, text, now) {
    const made = text.split('\n')
      .map(l => l.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim())
      .filter(Boolean)
      .map(t => ({ id: newId(now), text: t, step: '', left: '', state: 'inbox', due: '', remind: 0, follow: false, made: now, touched: now, doneAt: 0, spent: 0, carried: false, at: '', pri: 0, repeat: null, parent: '' }));
    s.items.push(...made);
    return made;
  }

  // Typed fast, thoughts come out as one long run: "math hw and call mom oh and i need to email mr lee". This finds where each one starts.
  // It's only ever offered, and shown before it's added, so it may guess, but names and lists ("mom, dad and grandma", "wash and fold") are left whole.
  const DO = 'add|answer|apply|ask|bake|book|borrow|bring|brush|build|buy|call|cancel|change|charge|check|clean|collect|cook|copy|do|download|draft|drop|edit|email|empty|feed|figure|fill|find|finish|fix|fold|get|give|go|grab|hand|help|hoover|make|mail|meet|message|move|order|organi[sz]e|pack|pay|phone|pick|plan|practi[cs]e|prep|prepare|print|put|read|register|renew|reply|research|return|review|revise|ring|schedule|scan|sell|send|set|shower|sign|sort|start|study|submit|sweep|take|talk|tell|text|throw|tidy|train|turn|update|upload|vacuum|visit|walk|wash|watch|water|wipe|work|wrap|write';
  const WANT = "(?:i\\s+(?:(?:really|also|still|just|probably)\\s+)*(?:need|have|want|got|gotta|should|must)|i['’]?ve\\s+got|gotta|need|have|(?:don['’]?t|do\\s+not)\\s+forget|remember)(?:\\s+(?:probably|really|also))*(?:\\s+to)?";
  const STARTS = new RegExp(`^(?:(?:${DO})\\s|i\\s|i['’]|gotta\\s|need\\s|(?:don['’]?t|do\\s+not)\\s+forget\\s|remember\\s|maybe\\s)`, 'i');
  const FILLER = /^(?:(?:um+|uh+|ok(?:ay)?|so|well|oh|hmm+|and|also|then|plus|idk|like|maybe)(?:\s+|,\s*))+(?=\S)/i, wanted = new RegExp(`^${WANT}\\s+(?=(?:${DO})\\s)`, 'i');
  function apart(line) {
    const ends = x => x.replace(/^[\s,;]+|[\s,;.]+$/g, ''), whole = line.trim();
    const numbers = [...whole.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+(?=\S)/g)];
    if (numbers.length > 1 && !numbers[0].index && numbers.every((m, k) => +m[1] === k + 1)) return whole.split(/(?:^|\s)\d{1,2}[.)]\s+(?=\S)/).map(ends).filter(Boolean);
    let parts = whole.split(/(?<=[.!?;])(?<!\b(?:e\.g|i\.e|etc|dr|mr|mrs|ms|st|vs|ch|pg?)\.)\s+/i);
    // "oh and", "also", "then": hardly ever inside one thing, except after "should also" or "until then".
    parts = parts.flatMap(x => x.split(/,?\s+(?:and\s+)?(?:oh(?:\s+and)?(?:\s+also)?|(?<!\b(?:i|should|can|could|will|would|must|need|to|is|are|it|not|but)\s+(?:and\s+)?)also|(?<!\b(?:since|until|till|by|before|if|even|now|and|back)\s+)then|and\s+then)\s+(?=\S)/i));
    if (whole.length > 40) parts = parts.flatMap(x => x.split(/,?\s+(?<!\d\s+)plus\s+(?!\d)/i));
    // "math hw due tmr english essay due fri"
    parts = parts.flatMap(x => x.split(/(?<=\bdue\s+(?:on\s+|by\s+)?(?:today|tonight|tomorrow|tmrw?|(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?))\s+(?!(?:and|or|but|at|by|in|on|with|for|from|to|before|after|noon|morning|night)\b)(?=[a-z]\S*(?:\s+\S+){0,4}\s+due\s)/i));
    // "history test is tues and math test is wed": each has a day of its own.
    const own = x => { const r = W.parse(x, Date.now(), {}), name = r.due || r.at ? r.text : ''; return name && x.trim().toLowerCase().startsWith(name.split(' ')[0].toLowerCase()) ? name : ''; };
    const both = (a, b) => { const x = own(a.replace(FILLER, '')), y = own(b.replace(FILLER, '')); return !!x && !!y && (!STARTS.test(`${x} `) || /^i\b/i.test(x) || /\s(?:is|are|due)\s/i.test(b)); };
    const out = [];
    for (const part of parts) {
      // A comma or "and" starts a new one when something to do comes next. A plain list of things splits at its commas, unless it's what to buy or who to call.
      const bits = part.split(/(,\s+(?!(?:19|20)\d\d\b|(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d|\d{1,2}(?::\d\d)?\s*[ap]\.?m\b)(?:and\s+)?|\s+and\s+)/i);
      const bare = x => x.replace(FILLER, '').replace(new RegExp(`^${WANT}\\s+`, 'i'), ''), listed = !STARTS.test(`${bare(bits[0])} `) && bits.length > 3 && !/^(?:call|buy)/i.test(bare(bits[0]));
      let cur = bits[0];
      for (let k = 1; k < bits.length; k += 2) {
        const next = bits[k + 1], starts = STARTS.test(`${next.replace(FILLER, '')} `) && next.trim().includes(' ');
        if ((/^,/.test(bits[k]) && (starts || listed)) || (starts && cur.trim().includes(' ')) || (/and/i.test(bits[k]) && both(cur, next))) { out.push(cur); cur = next; } else cur += bits[k] + next;
      }
      out.push(cur);
    }
    const all = out.map(ends).filter(Boolean);
    return all.length < 2 ? [whole].filter(Boolean) : all.map(x => { const y = x.replace(FILLER, ''); return y.replace(wanted, '') || y || x; });
  }
  // Adds typed lines, reading the dates and so on in them. `set` holds what was chosen by hand, which wins.
  // What was cleared by hand, which is left in the words.
  const cleared = set => [['due', 'date'], ['repeat', 'repeat'], ['pri', 'pri'], ['est', 'long']].filter(([k]) => k in set && !set[k]).map(x => x[1]);
  // Words that mean today, wherever they're typed.
  const NOWISH = /\b(?:today|tonight|tonite|tdy|2day|2nite|in\s+(?:half\s+an|an?|\d+)\s*(?:hours?|hrs?|h|minutes?|mins?|m))\b/i;
  // Whether words with no day of their own, or only a time, can be for this day. r is how they were read.
  function suits(text, r, day, opts) {
    const there = W.parse(text, W.date(day).getTime(), opts).due;
    return !(r.due && NOWISH.test(text) && !NOWISH.test(r.text)) && (!there || there === day);
  }
  // A time added to something that has a day already: that day, if the time is still to come. "at 8" can be the evening. Null if the words say more than a time.
  function timed(i, text, r, now, opts) {
    if (!i.due || !r.at || r.repeat || !suits(text, r, i.due, opts)) return null;
    const [h, m] = r.at.split(':'), bare = +h < 12 && !/\d\s*[ap](?:\.?m\.?)?(?=[\s,.;!?]|$)|morning|noon|\b0\d:/i.test(text);
    const at = [r.at, ...(bare ? [`${+h + 12}:${m}`] : [])].find(at => moment({ due: i.due, at }) > now);
    return at ? { due: i.due, at } : null;
  }
  // opts.day: the day it's typed under. That's when it's for, unless the words name another ("eggs by friday"). A time by itself is on that day.
  // "pills 8am and 8pm daily" is two to-dos, so each one gets its own reminder and its own tick.
  function doses(line) {
    const two = /^(.*?\S)\s+(?:every\s+morning\s+(?:and|&)\s+(?:every\s+)?(night|evening)|(?:every\s+day|daily|each\s+day)\s+(?:in\s+the\s+)?morning\s+(?:and|&)\s+(?:at\s+)?(night|evening)|(?:in\s+the\s+)?morning\s+(?:and|&)\s+(?:at\s+)?(night|evening)\s+(?:every\s*day|daily))\s*$/i.exec(line);
    if (two) return [`${two[1]} every morning`, `${two[1]} every ${(two[2] || two[3] || two[4]).toLowerCase()}`];
    const both = /^(.*?\S)\s+(?:(?:twice|2\s?x|2\s+times|two\s+times)\s+(?:a|per|each|every)\s+day|twice\s+daily)(\s+(?:for|until|till)\s.+?)?\s*$/i.exec(line);
    if (both) return ['morning', 'night'].map(x => `${both[1]} every ${x}${both[2] || ''}`);
    const T = '(?:(?:1[0-2]|[1-9])(?::[0-5]\\d)?(?:\\s*[ap]\\.?m\\b\\.?)?|noon)', m = new RegExp(`^(.*?\\S)\\s+((?:at|@)\\s*)?(${T}(?:(?:\\s*[,/&+]\\s*(?:and\\s+)?|\\s+and\\s+)(?:at\\s+)?${T})+)(?=\\s*$|\\s+(?:on|every|each|daily|today|tonight|tomorrow|tmrw?|until|for|this|next|mon|tue|wed|thu|fri|sat|sun))(.*)$`, 'i').exec(line.replace(new RegExp(`^\\s*(${T}(?:\\s*(?:[,/&+]|and)\\s*${T})+)\\s+(?!(?:on|every|each|daily|today|tomorrow)\\b)(\\S.*)$`, 'i'), '$2 $1')); // "8am and 8pm pills"
    if (!m) return [line];
    const all = m[3].match(new RegExp(T, 'gi')), half = t => /noon|[ap]\.?m/i.test(t);
    if (!half(all.at(-1)) || (!m[2] && !all.every(half))) return [line];
    // "at 8 and 10pm" are both in the evening. "At 9 and 1pm" aren't.
    const hour = t => /noon/i.test(t) ? 12 : parseInt(t) % 12 + (/p/i.test(t) ? 12 : 0), end = all.at(-1), same = /p/i.test(end) ? 'pm' : 'am';
    const at = [...new Set(all.map(t => (half(t) ? t : hour(t + same) < hour(end) ? t + same : `${t}am`).toLowerCase()))];
    return at.length > 1 && at.length < 7 ? at.map(t => `${m[1]}${/noon/.test(t) ? ' at' : ''} ${t}${m[4]}`) : [line];
  }
  function capture(s, text, now, set = {}, { day, each, ...opts } = {}) {
    const not = cleared(set);
    return text.split('\n').flatMap(l => each && !('at' in set) && !not.includes('date') ? doses(l) : [l]).flatMap(line => {
      const made = add(s, line, now);
      for (const i of made) {
        const r = W.parse(i.text, now, { ...opts, not }), on = day && suits(i.text, r, day, { ...opts, not }) ? { due: day } : {};
        Object.assign(i, { text: r.text, due: r.due, at: r.at, pri: r.pri, repeat: r.repeat });
        if (r.long) i.est = r.long;
        if (set.est) i.est = set.est;
        plan(i, { ...on, ...set }, now);
        if (r.topic) i.parent = topic(s, r.topic, now).id;
      }
      return made;
    });
  }
  // Changes the date, time, priority or repeat, keeping them in step: a repeat needs a date, and a time needs one too.
  function plan(i, set, now) {
    const was = moment(i), day = i.due, before = lead(i);
    for (const k of ['due', 'at', 'pri', 'repeat']) if (k in set) i[k] = set[k];
    if ('repeat' in set && i.repeat && !i.due) i.due = addDays(now, 0);
    // "Every weekday", picked on a Saturday, starts on Monday. A date picked with it is left alone.
    const on = 'repeat' in set && !set.due && i.repeat?.unit === 'week' && i.repeat.days || [];
    if (on.length) for (let k = 0; k < 7 && !on.includes(W.date(i.due).getDay()); k++) { const d = W.date(i.due); i.due = W.ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)); }
    if (!i.due) { i.at = ''; i.repeat = null; delete i.spread; }
    if (i.due !== day) reshare(i);
    if (i.repeat) i.repeat = W.repeat({ ...i.repeat, on: 'due' in set ? 0 : i.repeat.on }, i.due);
    if ('due' in set || 'repeat' in set || !i.repeat) delete i.base;
    if (i.due !== day) { delete i.pos; delete i.mins; delete i.pin; } // a place among one day's things means nothing on another
    // A reminder for that time moves with it, even one already dealt with.
    const then = moment(i);
    if (was && rung(i) === was) ring(i, then, now);
    else if (before && then && then !== was) ring(i, then - before > now ? then - before : then, now);
  }
  /* Something big, spread over the days it has left. The sums are in pace.js. */
  const open = i => ['inbox', 'today', 'later'].includes(i.state);
  const spreading = i => !!i.spread?.on && !!i.due && !i.repeat && open(i) && P.kind(i) !== 'mins';
  const reached = (i, now) => spreading(i) && !!P.along(i, 0, dayOf(now))?.met;
  // Done with for today, though not finished.
  const rested = (i, now) => i.off === dayOf(now) || reached(i, now);
  // Its share is worked out again at the next save.
  const reshare = i => { if (i.spread?.on) i.spread = { ...i.spread, day: '' }; };
  // Gives each its share, once a day. A share that was cleared stays cleared until tomorrow.
  function shareOut(s, now) {
    const day = dayOf(now);
    for (const i of s.items) if (spreading(i) && i.spread.day !== day) {
      const e = P.share(i, day);
      if (e) i.enough = e; else delete i.enough;
      i.spread = { ...i.spread, day };
    }
  }
  // With the number in its words, if it isn't being counted yet: "grade 28 worksheets".
  // A long job starts in small pieces: a pile is counted, and a big clean or an essay begins with its first step. `steps`: ready-made ones, if there are any.
  // Only on the first go, and never again once someone would rather have it whole. Returns 'tally', 'steps' or ''.
  function portioned(i, steps) {
    if (i.whole || i.tally || i.steps || i.step) return '';
    const f = T.dull(i.text);
    if (f) { i.tally = { of: f.of, n: 0 }; return 'tally'; }
    if (!steps || i.spent || i.left || i.repeat) return '';
    setSteps(i, steps.map(text => ({ text, done: false })));
    return 'steps';
  }
  const pile = i => { const f = !i.tally && !i.steps && !i.step && T.find(i.text); return f ? { ...i, tally: { of: f.of, n: 0 } } : i; };
  // Where the sums start from: this morning, or tomorrow for one that's put down for today.
  const since = (i, now) => { const day = dayOf(now), e = P.tidy(i.enough, day); return i.off === day ? [ymd(new Date(W.date(day).getTime() + 1.5 * DAY)), undefined] : [day, e?.kind === P.kind(i) ? e.from : undefined]; };
  const perDay = (i, now) => P.rate(pile(i), ...since(i, now));
  const spreadable = (i, now) => open(i) && P.big(pile(i), dayOf(now));
  // The one to offer it for: the soonest due. Offered on one day only, and not to someone who has just written it down. Work picked from Classroom wasn't written down, so that needn't wait.
  const offer = (s, now) => s.items.filter(i => (i.spread ? !i.spread.on && i.spread.day === dayOf(now) : i.url || now - i.made > 60 * MIN) && spreadable(i, now)).sort((a, b) => !!b.spread - !!a.spread || a.due.localeCompare(b.due))[0] || null;
  // n: more a day than it needs, to be done sooner.
  function spreadOut(i, n, now) {
    const { tally } = pile(i), least = perDay({ ...i, spread: null }, now)?.n;
    if (tally) i.tally = tally;
    i.spread = { on: true, day: '', ...(n > least && { n }) }; i.touched = now;
  }
  function unspread(i, now) { if (i.spread?.on) delete i.enough; i.spread = { on: false, day: '' }; i.touched = now; }

  // Sets a reminder, or just remembers it if the time has gone, so that a repeat or a new date can bring it back.
  function ring(i, at, now) { i.remind = at > now ? at : 0; delete i.again; if (at && at <= now) i.again = at; }
  // When its reminder was really for. `late` is there when "Later" on a notification put it off for a few minutes, and counts only until the reminder is changed.
  const rung = i => (i.remind && i.late?.at === i.remind ? i.late.of : i.remind || i.again) || 0;
  // How long before its time it rings, when "10 minutes before" or "An hour before" was picked. That's kept when the time changes, and for every repeat. 0 for any other.
  const LEADS = [10 * MIN, 60 * MIN], lead = i => { const m = moment(i), r = rung(i); return m && r && LEADS.find(l => m - r === l) || 0; };
  // The same for the ring that's coming, which "Later" may have put off to any time.
  const near = i => (i.late?.at === i.remind ? 0 : lead(i));
  // Silences a reminder that is due by then. One that's further off still has its job to do.
  const hush = (i, by = Infinity) => { if (i.remind && i.remind <= by) { i.again = rung(i); i.remind = 0; } };
  // When a repeating thing's reminder rings for a given date: at its time, or as many days before as it was.
  function ringOn(i, due) {
    if (i.at) return moment({ due, at: i.at }) - lead(i);
    const r = new Date(rung(i)), early = Math.min(0, Math.round((W.date(ymd(r)) - W.date(i.base || i.due)) / DAY)), d = W.date(due);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + early, r.getHours(), r.getMinutes()).getTime();
  }
  // The times it rings after the one it's on now, so that leaving one unticked doesn't silence the rest: always the next, and up to a week of them.
  function coming(i, now) {
    const out = [];
    let d = i.base || i.due;
    if (W.date(d).getTime() < now - 3 * DAY) d = W.next(i.repeat, d, now - 3 * DAY);
    else d = W.next(i.repeat, d, W.date(d).getTime() + DAY / 2);
    for (let k = 0; k < 400 && out.length < 7; k++, d = W.next(i.repeat, d, W.date(d).getTime() + DAY / 2)) {
      if (over(i, d)) break;
      const at = ringOn(i, d);
      if (at <= now) continue;
      if (out.length && at > now + 15 * DAY) break;
      out.push(at);
    }
    return out;
  }
  // Moves a repeating thing to its next date, and its reminder with it: to its time, or as many days before as it was.
  // Whether a repeat has an end, and this day is past it.
  const over = (i, day) => !!i.repeat?.end && day > i.repeat.end;
  // Whether nothing comes after the one it's on now.
  const final = (i, now) => { if (!i.repeat?.end) return false; const x = { ...i }; onward(x, now); return x.due > i.repeat.end; };
  function onward(i, now) {
    const had = rung(i), was = { ...i };
    if (i.base) { i.due = i.base; delete i.base; }
    do i.due = W.next(i.repeat, i.due, now); while (i.at && moment(i) <= now);
    if (had) { const at = ringOn(was, i.due); ring(i, at <= now && moment(i) > now ? moment(i) : at, now); }
    if (i.repeat.end && !over(i, i.due)) i.repeat = W.repeat(i.repeat, i.due); // the last one is an ordinary thing
  }
  function moment(i) { if (!i.due || !i.at) return 0; const [y, m, d] = i.due.split('-').map(Number), [h, n] = i.at.split(':').map(Number); return new Date(y, m - 1, d, h, n).getTime(); }

  // Topics are notes that other things hang from. They come from "#school" or the map.
  const topics = s => { const up = new Set(s.items.filter(i => i.state !== 'done').map(i => i.parent)); return s.items.filter(i => i.state === 'note' && !i.kept && up.has(i.id)); };
  function topic(s, name, now) {
    const same = s.items.find(i => i.state === 'note' && !i.kept && i.text.toLowerCase() === name.toLowerCase());
    if (same) return same;
    const [i] = add(s, name, now);
    i.state = 'note';
    return i;
  }
  // The topic a thing belongs to, however deep it is.
  function topicOf(s, i) { let p = i; for (let k = 0; k < 50 && p?.parent; k++) { p = get(s, p.parent); if (p?.state === 'note' && !p.kept) return p; } return null; }
  function remove(s, id) {
    const i = get(s, id);
    if (!i) return;
    if (s.focus?.id === id) s.focus = null;
    for (const c of s.items) if (c.parent === id) c.parent = i.parent;
    s.items = s.items.filter(x => x !== i);
    unlink(s, id);
    // Remembered, so that sync.js can tell deleting everything from losing the save.
    s.gone = [...(s.gone || []), id].slice(-1000);
  }
  // Extra lines on the map, on top of the tree: i.links = [{ to, text? }]. to is another thing, or '' for the first map's middle.
  // Kept on one end only. Each pair has one at most, whichever way round it was made.
  const linkOf = (s, a, b) => { for (const [x, y] of [[a, b], [b, a]]) { const k = x && get(s, x)?.links?.find(l => l.to === y); if (k) return { from: x, link: k }; } return null; };
  function link(s, a, b) {
    if (a === b || linkOf(s, a, b)) return false;
    const [from, to] = a ? [a, b] : [b, a], i = get(s, from);
    if (!i || (to && !get(s, to))) return false;
    i.links = [...(i.links || []), { to }];
    return true;
  }
  const setLinks = (i, links) => { if (links.length) i.links = links; else delete i.links; };
  function relabel(s, a, b, text) { const k = linkOf(s, a, b), t = String(text).replace(/\s+/g, ' ').trim().slice(0, 40); if (k) setLinks(get(s, k.from), get(s, k.from).links.map(l => l.to === k.link.to ? { to: l.to, ...(t && { text: t }) } : l)); }
  // One connection, or every one a thing has.
  function unlink(s, a, b) { for (const i of s.items) if (i.links) setLinks(i, i.links.filter(l => b === undefined ? i.id !== a && l.to !== a : !((i.id === a && l.to === b) || (i.id === b && l.to === a)))); }
  // What's on a map, without its middle. The first map's middle is ''; the others are notes marked `hub`.
  function onMap(s, id) {
    const kids = new Map(), out = new Set();
    for (const i of s.items) kids.set(i.parent, [...(kids.get(i.parent) || []), i]);
    const walk = i => { if (out.has(i) || i.kept || i.list === 'keep') return; // lists of notes aren't on it
      out.add(i); (kids.get(i.id) || []).forEach(walk); };
    for (const i of kids.get(id) || []) if (id || (!(i.hub && i.state === 'note') && ((i.state === 'note' && !i.apart) || i.onmap || kids.has(i.id)))) walk(i);
    return [...out];
  }
  // Off the map, but not deleted.
  const offMap = i => { i.parent = ''; delete i.spot; delete i.onmap; };
  // Deletes these. Finished ones only leave the map, so Done keeps them, and to-dos do the same unless they're to go too.
  function clear(s, list, todos = true) { for (const i of list) if (i.state === 'done' || (i.state !== 'note' && !todos)) offMap(i); else remove(s, i.id); }
  // A whole map, its middle and its name included.
  function wipe(s, id, todos = true) { clear(s, onMap(s, id), todos); if (id) remove(s, id); else { s.hub = ''; unlink(s, ''); } }

  // The list, in the order to read it. Anything from before today is simply still for today.
  const rankPri = i => i.pri || 4;
  // A date always wins: having once started something doesn't make it today's. Only what the timer is on now does.
  // Its day went by more than three days ago, so it isn't today's any more. It waits in Any time, at the top, unless it matters most or has been taken up again.
  const lapsed = (s, i, now) => !!i.due && i.due < addDays(now, -3) && !i.repeat && i.pri !== 1 && i.state !== 'today' && s.focus?.id !== i.id;
  // Said once, on the day it's first seen to have left Today. s.slid = [[id, the date that went by, the day it was said]], on this device only.
  function slipped(s, now) {
    const day = dayOf(now), old = s.items.filter(i => open(i) && lapsed(s, i, now)), said = new Map((s.slid || []).map(x => [x[0], x])), fresh = i => said.get(i.id)?.[1] !== i.due;
    const show = old.filter(i => fresh(i) || said.get(i.id)[2] === day), next = old.map(i => fresh(i) ? [i.id, i.due, day] : said.get(i.id));
    if (next.length) s.slid = next; else delete s.slid;
    return show.sort((a, b) => b.due.localeCompare(a.due));
  }
  function groups(s, now, by = 'date', empty = false) {
    const today = addDays(now, 0), tom = addDays(now, 1), week = addDays(now, 7);
    const all = s.items.filter(i => ['inbox', 'today', 'later'].includes(i.state));
    const key = by === 'pri' ? i => 'p' + i.pri : by === 'topic' ? i => topicOf(s, i)?.id || '' : i => i.off === dayOf(now) || (s.focus?.id !== i.id && reached(i, now)) ? 'tom' : lapsed(s, i, now) ? 'some' : s.focus?.id === i.id || spreading(i) || (i.state === 'today' && i.mins) || (i.due ? i.due <= today : i.state === 'today') ? 'today' : !i.due ? 'some' : i.due === tom ? 'tom' : i.due <= week ? 'week' : 'after';
    const order = by === 'pri' ? [['p1', 'High'], ['p2', 'Medium'], ['p3', 'Low'], ['p0', 'No priority']]
      : by === 'topic' ? [...new Set(all.map(i => topicOf(s, i)))].filter(Boolean).map(t => [t.id, t.text]).sort((a, b) => a[1].localeCompare(b[1])).concat([['', 'No list']])
      : [['today', 'Today'], ['tom', 'Tomorrow'], ['week', 'Next 7 days'], ['after', 'Later'], ['some', 'Any time']];
    const when = i => (i.due && i.due > today ? i.due : i.due || (i.state === 'today' ? today : '9')) + (i.at || '99');
    const zone = i => Math.sign(i.pos || 0);
    // What slipped from an earlier day waits under what's for today, the latest first, unless it matters most.
    const slip = i => by === 'date' && i.due && i.due < today && i.pri !== 1 && s.focus?.id !== i.id && !(i.state === 'today' && i.mins) ? lapsed(s, i, now) ? -1 : 1 : 0;
    const sort = (a, b) => zone(a) - zone(b) || (a.pos || 0) - (b.pos || 0) || slip(a) - slip(b) || (slip(a) && slip(b) ? b.due.localeCompare(a.due) || rankPri(a) - rankPri(b) : 0) || (by === 'date' ? when(a).localeCompare(when(b)) || rankPri(a) - rankPri(b) : rankPri(a) - rankPri(b) || when(a).localeCompare(when(b))) || b.made - a.made;
    return order.map(([k, title]) => ({ key: k, title, items: all.filter(i => key(i) === k).sort(sort) })).filter(g => g.items.length || (empty && !['week', 'after', ''].includes(g.key)));
  }

  /* Moving things around by hand */
  // The order in a list, or on a day: its date, its time, how much it matters, then as written. One that was moved by hand keeps the place it was given:
  // i[f] is a copy of what the one above it is sorted by, so nothing else has to be changed, and all the others go on sorting themselves. f is 'hand' in a list and 'pin' on a day.
  const sorts = (i, f) => i[f] || [f === 'pin' ? '' : i.due || '', i.at || '', i.pri || 4, i.ord ?? null, i.made, i.id, 0];
  const sorted = (all, f) => all.map(i => [i, sorts(i, f)]).sort(([, a], [, b]) => (a[0] || '9').localeCompare(b[0] || '9') || (a[1] || '99').localeCompare(b[1] || '99') || a[2] - b[2] || (a[3] === b[3] ? 0 : (a[3] ?? Infinity) - (b[3] ?? Infinity)) || a[4] - b[4] || a[5].localeCompare(b[5]) || a[6] - b[6]).map(x => x[0]);
  // Puts i between two others, either of which may be missing.
  function between(i, f, above, below) {
    const a = above && sorts(above, f), b = below && sorts(below, f);
    if (a) i[f] = [...a.slice(0, 6), b && a[5] === b[5] ? (a[6] + b[6]) / 2 : a[6] + 1];
    else if (b) i[f] = [...b.slice(0, 6), b[6] - 1];
    else delete i[f];
  }
  const handed = x => Array.isArray(x) && x.length === 7 && W.valid(x[0] || '2000-01-01') && /^(\d\d:\d\d)?$/.test(x[1]) && [1, 2, 3, 4].includes(x[2]) && (x[3] === null || Number.isFinite(x[3])) && Number.isFinite(x[4]) && typeof x[5] === 'string' && Number.isFinite(x[6]);
  // Why something can't go in a group, or '' if it can.
  function refuses(s, id, key, by, now) {
    const i = get(s, id), at = i && groups(s, now, by).find(g => g.items.includes(i));
    if (!at) return 'That’s gone';
    if (at.key === key) return '';
    if (by === 'date') {
      if (key === 'week' || key === 'after') return 'Open it to pick a date';
      if (key === 'some' && i.repeat) return 'It repeats, so it needs a date';
      if (key !== 'today' && s.focus?.id === id) return 'The timer is on this';
    }
    if (by === 'topic' && key) for (let p = get(s, key), k = 0; p && k < 99; p = get(s, p.parent), k++) if (p === i) return 'That topic is inside this';
    return '';
  }
  // Puts something in a group, just before another thing there, or last if there's none. Returns false if it can't go there.
  function put(s, id, key, before, by, now) {
    if (refuses(s, id, key, by, now)) return false;
    const i = get(s, id);
    if (groups(s, now, by).find(g => g.items.includes(i)).key !== key) {
      if (by === 'pri') plan(i, { pri: +key.slice(1) }, now);
      else if (by === 'topic') { i.parent = key; delete i.spot; }
      else {
        delete i.off;
        const { repeat, base = i.due } = i, due = key === 'some' ? '' : addDays(now, key === 'tom' ? 1 : 0);
        // One that's spread out keeps the day it's due. Only today's share is taken up or left.
        if (!spreading(i) || !due) plan(i, { due }, now);
        else if (key === 'today') again(i, now);
        else i.off = dayOf(now);
        // Only this one moves. The rest of a repeat stays on its own days.
        if (repeat) { i.repeat = repeat; if (base !== due) i.base = base; }
        if (key !== 'today') { if (i.state === 'today') i.state = 'later'; delete i.mins; }
        i.carried = false;
      }
      i.touched = now;
    }
    const list = groups(s, now, by).find(g => g.key === key).items.filter(x => x !== i), at = list.findIndex(x => x.id === before);
    seat(list, at < 0 ? list.length : at, i);
    return true;
  }
  // Several at once, to a day, or to no day at all (''). They sort themselves there. Returns how many moved, and how many had to stay:
  // what the timer is on, and what repeats, which needs a day.
  function moveAll(s, ids, day, now) {
    const today = addDays(now, 0), out = { moved: 0, stayed: 0 };
    for (const id of ids) {
      const i = get(s, id);
      if (!i || (day ? i.due === day && !i.off : !i.due && i.state !== 'today')) continue;
      if ((s.focus?.id === id && day !== today) || (!day && i.repeat)) { out.stayed++; continue; }
      // One that's spread out keeps the day it's due. Only today's share is taken up or left.
      if (spreading(i) && day === today) again(i, now);
      else if (spreading(i) && day === addDays(now, 1)) i.off = dayOf(now);
      else {
        const { repeat, base = i.due } = i;
        delete i.off; plan(i, { due: day }, now);
        if (repeat) { i.repeat = repeat; if (base !== day) i.base = base; }
      }
      if (day !== today) { if (i.state === 'today') i.state = 'later'; delete i.mins; }
      i.carried = false; i.touched = now; out.moved++;
    }
    return out;
  }
  // Puts something on a day. Only this one moves: the rest of a repeat stays on its own days.
  // before: the one it goes above, '' for last, or nothing to let it sort itself.
  function toDay(s, id, day, now, before) {
    const i = get(s, id);
    if (!i) return false;
    if (day === addDays(now, 0)) return put(s, id, 'today', before, 'date', now);
    const { repeat, base = i.due } = i;
    delete i.off;
    plan(i, { due: day }, now);
    if (repeat) { i.repeat = repeat; if (base !== day) i.base = base; }
    if (i.state === 'today') i.state = 'later';
    delete i.mins; i.carried = false; i.touched = now;
    return true;
  }
  // Gives i a place at k. Numbers as few others as it can, so two devices rarely change the same things.
  function seat(list, k, i) {
    const top = x => x.pos < 0, low = x => x.pos > 0, head = list.slice(0, k), tail = list.slice(k);
    const up = head.filter(x => !top(x)), down = tail.filter(x => !low(x));
    if (up.length <= down.length || !list.length) spread(head.filter(top), [...up, i], tail.filter(top), -1);
    else spread(head.filter(low), [i, ...down], tail.filter(low), 1);
  }
  function spread(a, mid, b, side) {
    const n = mid.length + 1, lo = a.length ? a.at(-1).pos : side > 0 ? 0 : (b.length ? b[0].pos : 0) - n, hi = b.length ? b[0].pos : side < 0 ? 0 : lo + n;
    mid.forEach((x, k) => x.pos = lo + (hi - lo) * (k + 1) / n);
    // No numbers left in between: count them all again.
    const all = [...a, ...mid, ...b];
    if (all.some((x, k) => !x.pos || (k && x.pos <= all[k - 1].pos))) all.forEach((x, k) => x.pos = side > 0 ? k + 1 : k - all.length);
  }
  // One step up (-1) or down (1) within its group. Returns false at the end.
  function step(s, id, by, dir, now) {
    const g = groups(s, now, by).find(g => g.items.some(i => i.id === id)), k = g ? g.items.findIndex(i => i.id === id) : -1;
    if (k < 0 || !g.items[k + dir]) return false;
    return put(s, id, g.key, g.items[k + (dir > 0 ? 2 : -1)]?.id || '', by, now);
  }

  // Returns false when today is already full.
  function move(s, id, state, now) {
    const i = get(s, id);
    if (!i) return false;
    if (state === 'today' && i.state !== 'today' && inState(s, 'today').length >= MAX_TODAY) return false;
    if (s.focus?.id === id && state !== 'today') stop(s, now);
    delete i.off;
    if (state === 'done') delete i.enough;
    if (state === 'done' && final(i, now)) i.repeat = null;
    // A repeating thing leaves a finished copy behind and moves on to its next date.
    if (state === 'done' && i.repeat && i.due) {
      const { again, late, pos, mins, links, ...copy } = i;
      delete i.mins;
      s.items.push({ ...copy, id: newId(now), state: 'done', repeat: null, remind: 0, of: i.id, follow: false, carried: false, doneAt: now, touched: now });
      delete i.days; // they stay with the finished copy
      onward(i, now);
      if (i.steps) setSteps(i, i.steps.map(x => ({ ...x, done: false })));
      if (i.tally) i.tally = { of: i.tally.of, n: 0 };
      Object.assign(i, { state: 'later', carried: false, touched: now, spent: 0, left: '' });
      return true;
    }
    // Not done after all: the repeating thing goes back to that date, instead of there being two of it.
    const from = i.state === 'done' && state !== 'done' && i.of && get(s, i.of);
    if (from && from.repeat && i.due && from.due > (i.base || i.due)) {
      delete from.base;
      if (i.base) from.base = i.base;
      if (from.remind) hush(from);
      Object.assign(from, { due: i.due, spent: from.spent + i.spent, left: from.left || i.left, touched: now });
      if (daily(from.days, i.days)) from.days = daily(from.days, i.days);
      if (from.at && from.again) ring(from, moment(from), now);
      // Its ticks come back too, unless the steps have been changed since.
      if (i.steps && from.steps && i.steps.map(x => x.text).join('\n') === from.steps.map(x => x.text).join('\n')) setSteps(from, i.steps);
      if (i.tally && from.tally?.of === i.tally.of) from.tally = i.tally;
      remove(s, id);
      return state === 'later' || move(s, from.id, state, now);
    }
    // Put aside: stop checking whether it was started. A time set on something not yet in today is kept.
    // One for another day is kept too, and so are the next ones of a repeat.
    if (i.follow && state === 'note') i.remind = 0;
    else if (i.follow && state === 'later' && i.state === 'today') { if (i.repeat) hush(i, tonight(now)); else if (i.remind <= tonight(now)) i.remind = 0; }
    i.state = state;
    i.touched = now;
    i.doneAt = state === 'done' ? now : 0;
    i.carried = false;
    if (state === 'done' || state === 'note') delete i.pos;
    if (state !== 'today') delete i.mins;
    if (state === 'done') { i.remind = 0; delete i.again; }
    else delete i.of;
    if (state === 'today') { s.items.splice(s.items.indexOf(i), 1); s.items.push(i); }
    return true;
  }
  // Done or Later, pressed on a notification: { key, act, at, on, to } is which one, what, when it rang, when it was pressed and the new time. False if it no longer applies.
  function pressed(s, { key, act, at, on, to }) {
    const i = get(s, idOf(key));
    if (!i || i.state === 'done' || i.state === 'note') return false;
    // Already moved on since, perhaps on another device. Doing it again would use up the next one.
    if (rung(i) > at && (i.repeat || act === 'later')) return false;
    if (act === 'done') return move(s, i.id, 'done', on);
    if (act !== 'later' || !(to > on)) return false;
    Object.assign(i, { late: { at: to, of: rung(i) || at }, remind: to, touched: on });
    return true;
  }
  // Leaves out one of a repeat, without counting it as done.
  function skip(s, id, now) {
    const i = get(s, id);
    if (!i?.repeat || !i.due) return false;
    if (final(i, now)) { remove(s, id); return true; }
    onward(i, now);
    if (i.steps) setSteps(i, i.steps.map(x => ({ ...x, done: false })));
    if (i.tally) i.tally = { of: i.tally.of, n: 0 };
    delete i.pos; delete i.mins; delete i.pin;
    Object.assign(i, { state: 'later', carried: false, touched: now, left: '' });
    return true;
  }
  // Leaves out one that's further off. The rest still come round.
  function skipDay(s, id, day, now) {
    const i = get(s, id), from = i && (i.base || i.due);
    if (!i?.repeat || !from) return false;
    if (day <= from || day === i.due) return skip(s, id, now);
    i.repeat = W.repeat({ ...i.repeat, off: [...i.repeat.off || [], day] }, from); i.touched = now;
    return true;
  }
  // Puts one of today's things at the front.
  function first(s, id) {
    const i = get(s, id);
    s.items.splice(s.items.indexOf(i), 1);
    s.items.unshift(i);
  }

  // Makes something the one thing now, even when today is full.
  function bringUp(s, id, now, keep = false) {
    const today = inState(s, 'today');
    if (get(s, id).state !== 'today' && today.length >= MAX_TODAY) { const out = today.filter(i => i.id !== s.focus?.id).at(-1); out.state = 'later'; out.carried = true; delete out.mins; }
    move(s, id, 'today', now);
    first(s, id);
    if (!keep) hush(get(s, id), now + 60 * MIN);
  }

  // Today becomes these things, in this order: [{ id, mins }]. Dates and reminders are left as they are. Not while a timer is going.
  function planDay(s, picks, now) {
    const all = [...new Map(picks.map(p => [p.id, p])).values()].filter(p => ['inbox', 'today', 'later'].includes(get(s, p.id)?.state)).slice(0, MAX_TODAY);
    if (s.focus || !all.length) return false;
    for (const i of inState(s, 'today')) if (!all.some(p => p.id === i.id)) { i.state = 'later'; if (i.mins) { delete i.mins; delete i.pos; } }
    for (const p of all) { const i = get(s, p.id); Object.assign(i, { state: 'today', carried: false, mins: p.mins, touched: now }); delete i.pos; }
    for (const p of [...all].reverse()) {
      first(s, p.id);
      const i = get(s, p.id);
      seat(groups(s, now).find(g => g.key === 'today').items.filter(x => x !== i), 0, i);
    }
    return true;
  }

  // A new day starts clean. Unfinished things go back to Later and are offered first.
  // A repeat that was missed is only ever about now: today's, if it falls today, or else the next one. No trail of days it didn't happen.
  // One from the last two days still waits, and so does anything that comes round less than once a week, like the rent.
  // Begun: it has steps, a count, time or a note that moving on would start afresh.
  // Time alone doesn't hold back one that comes round again in a day or so: its minutes are kept by day, and today's is what matters.
  const often = r => r.unit === 'day' ? r.n <= 2 : r.days?.length > 1;
  const begun = i => (i.spent >= MIN && !often(i.repeat)) || !!i.left || i.tally?.n > 0 || !!i.steps?.some(x => x.done);
  // The last day something was done with it. A day still to come is from a clock that was wrong.
  const lastOn = (i, today) => [dayOf(i.touched), ...Object.keys(i.days || {})].filter(d => d <= today).sort().at(-1) || '';
  function moveOn(s, now) {
    const today = dayOf(now), noon = d => W.date(d).getTime() + DAY / 2;
    for (const i of s.items) {
      const r = i.repeat;
      if (!r || !open(i) || !i.due || i.due >= today || i.remind > now || s.focus?.id === i.id || !(r.unit === 'day' ? r.n <= 7 : r.unit === 'week' && r.n === 1)) continue;
      let last = i.base || i.due, next = W.next(r, last, noon(last));
      while (next <= today && !over(i, next)) { last = next; next = W.next(r, last, noon(last)); }
      // What's begun stays until its next turn has come, and through the day after it was last worked on.
      if (begun(i) && (last === (i.base || i.due) || lastOn(i, today) >= addDays(noon(today), -1))) continue;
      const recent = [last, i.due].sort().at(-1) >= addDays(noon(today), -2) || i.pri === 1, due = last === today || (recent && last > i.due) ? last : recent ? i.due : over(i, next) ? [last, i.due].sort().at(-1) : next;
      if (due === i.due) continue;
      const was = { ...i }, had = rung(i);
      (s.hops ||= []).push([i.id, i.base || i.due, due, ...(i.spent || i.tally?.n || i.steps?.some(x => x.done) ? [{ spent: i.spent, ...(i.steps && { steps: i.steps }), ...(i.tally && { tally: i.tally }) }] : [])]);
      delete i.base; delete i.pos; delete i.mins; delete i.pin;
      Object.assign(i, { due, state: 'later', carried: false, spent: 0 }); // a note stays: it's their own words
      if (had) ring(i, ringOn(was, due), now);
      if (r.end) i.repeat = W.repeat(r, due);
      if (i.steps) setSteps(i, i.steps.map(x => ({ ...x, done: false })));
      if (i.tally) i.tally = { of: i.tally.of, n: 0 };
    }
  }
  // It's an earlier day than it was: the clock was wrong, or someone flew west. What moved on by itself goes back, or it would be away until that day came round.
  function moveBack(s, now) {
    for (const [id, from, to, kept] of s.hops || []) {
      const i = get(s, id);
      if (!i?.repeat || !open(i) || i.due !== to || to <= dayOf(now)) continue;
      const was = { ...i }, had = rung(i), { steps, ...rest } = kept || {};
      i.due = from;
      if (kept && !(i.spent >= MIN || i.tally?.n > 0 || i.steps?.some(x => x.done))) { Object.assign(i, rest); if (steps) setSteps(i, steps); }
      if (had) ring(i, ringOn(was, from), now);
    }
  }
  function rollover(s, now) {
    if (s.focus && left(s.focus, now) > 0 && s.focus.since !== null) return false;
    if (s.day === dayOf(now)) return false;
    if (s.focus) stop(s, now);
    if (s.rest && s.rest.at + s.rest.total < now - 60 * MIN) delete s.rest;
    for (const i of s.items) { delete i.enough; delete i.off; }
    // A plan is only for its own day.
    for (const i of inState(s, 'today')) { i.state = 'later'; i.carried = true; if (i.mins) { delete i.mins; delete i.pos; } }
    if (s.day > dayOf(now)) moveBack(s, now);
    delete s.hops;
    moveOn(s, now);
    s.day = dayOf(now);
    return true;
  }
  // Taken up again after its share was done: the line goes, for today.
  function again(i, now) { if (reached(i, now)) delete i.enough; }
  // Enough for today: put down without being done, and out of the way until tomorrow.
  function enough(s, id, now) {
    move(s, id, 'later', now);
    const i = get(s, id);
    delete i.enough; delete i.pos;
    i.off = dayOf(now);
  }

  const dueSoon = (i, now, days = 2) => !!i.due && i.due <= addDays(now, days);
  const pressing = (i, now) => dueSoon(i, now) || (i.remind > 0 && i.remind <= now);
  const resting = (i, now) => i.state === 'later' && !i.due && !i.remind && !i.carried && now - i.touched > REST_DAYS * DAY;

  // What to offer when choosing: dates and reminders first, then what was left over, then the newest.
  function suggest(s, now) {
    const today = addDays(now, 0), rank = i => waits(i, now) && !(i.remind > 0 && i.remind <= now) ? 3 : pressing(i, now) || spreading(i) ? 0 : i.carried ? 1 : 2;
    // What's due now comes before what slipped, and the latest slip before older ones.
    const near = (a, b) => (a.due < today) - (b.due < today) || (a.due < today ? b.due.localeCompare(a.due) : a.due.localeCompare(b.due));
    return s.items.filter(i => (i.state === 'inbox' || i.state === 'later') && !rested(i, now) && !early(i, now) && !resting(i, now))
      .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? !a.due || !b.due ? !a.due - !b.due : near(a, b) : 0) || rankPri(a) - rankPri(b) || b.touched - a.touched);
  }
  // `not` is the one that's up already. What's left of today comes before anything that's for another day, even if it was up before.
  function pickForMe(s, now, rnd = Math.random, not = '') {
    const some = suggest(s, now).filter(i => i.id !== not), free = some.filter(i => !waits(i, now) || (i.remind > 0 && i.remind <= now)), all = free.length ? free : some, today = addDays(now, 0), ahead = i => !i || (i.due > today && !(i.remind > 0 && i.remind <= now));
    const left = ahead(all[0]) ? s.items.filter(i => i.state === 'today' && i.id !== not && !rested(i, now)) : [];
    if (left.length) return left[Math.floor(rnd() * left.length)];
    if (!all.length) return null;
    return pressing(all[0], now) || all[0].carried ? all[0] : all[Math.floor(rnd() * all.length)];
  }

  // How long a thing has had so far, the timer that's going included.
  const spentOn = (s, i, now) => i.spent + (s.focus?.id === i.id ? used(s.focus, now) : 0);
  // The times a thing was finished with the timer before, latest first: earlier ones of a repeat, or the same words.
  const past = (s, i) => { const same = i.text.trim().toLowerCase(); return s.items.filter(x => x.state === 'done' && x.id !== i.id && x.spent >= MIN && (x.of === i.id || x.text.trim().toLowerCase() === same)).sort((a, b) => b.doneAt - a.doneAt); };
  // How long it took last time. 0 if that isn't known.
  const lastTime = (s, i) => past(s, i)[0]?.spent || 0;
  // A timer length from the last three times: the middle one, rounded up to five minutes. 0 if there haven't been any.
  function usual(s, i) {
    const all = past(s, i).slice(0, 3).map(x => x.spent).sort((a, b) => a - b);
    return all.length ? Math.min(LONGEST, Math.ceil(all[Math.floor((all.length - 1) / 2)] / MIN / 5 - .1) * 5 || 5) : 0;
  }
  // The next thing today that has a time: a to-do of one's own, or the event given. Not the one being done.
  function nextUp(s, id, now, event) {
    const day = addDays(now, 0), mine = s.items.filter(i => i.id !== id && open(i) && i.at && i.due === day && !rested(i, now)).map(i => ({ title: i.text, at: moment(i) }));
    return [event, ...mine].filter(e => e && e.at > now).sort((a, b) => a.at - b.at)[0] || null;
  }
  // A call or an appointment that has just begun: still worth saying for ten minutes, when it's easiest to miss.
  function justBegun(s, id, now) {
    const i = s.items.filter(i => i.id !== id && open(i) && meets(i) && !rested(i, now) && moment(i) <= now && now - moment(i) < 10 * MIN).sort((a, b) => moment(b) - moment(a))[0];
    return i ? { title: i.text, at: moment(i) } : null;
  }
  // A length that ends five minutes before what's next, in fives. With under ten minutes to go there's no point in shortening it.
  function fits(mins, next, now) {
    const room = next ? Math.floor((Math.ceil((next.at - now) / MIN) - 5) / 5) * 5 : mins;
    return room >= 5 && room < mins ? room : mins;
  }
  // A repeat that's done for now: its next turn is another day, so it isn't offered yet.
  const early = (i, now) => !!i.repeat && i.due > addDays(now, 0) && i.state !== 'today' && !(i.remind > 0 && i.remind <= now);
  // Something else to do in place of a boring thing: due by today if there is any, chores first, then whatever's shortest.
  function swap(s, id, now) {
    const today = addDays(now, 0), due = i => i.state === 'today' || (!!i.due && i.due <= today), size = i => i.est || LONGEST;
    return s.items.filter(i => i.id !== id && ['inbox', 'today', 'later'].includes(i.state) && !rested(i, now) && !resting(i, now) && !(i.due > today))
      .sort((a, b) => due(b) - due(a) || !!b.repeat - !!a.repeat || size(a) - size(b) || a.made - b.made)[0] || null;
  }
  const used = (f, now) => Math.min(f.total, f.used + (f.since === null ? 0 : Math.max(0, now - f.since)));
  const left = (f, now) => f.total - used(f, now);
  // A break: the timer stops, and something calls you back when it's over.
  // at: when it began, if that was a while ago. r: the round it comes before.
  function rest(s, id, mins, now, at = now, r) {
    const was = s.focus?.id === id && s.focus.was;
    if (s.focus) stop(s, now);
    s.rest = { id, at, total: mins * MIN, ...(r && { r }), ...(was && { was }) };
  }
  // was: how far along it was to begin with. Carrying on, or coming back from a break, is still the same go at it.
  function start(s, id, mins, now, r, was) {
    was ||= [s.focus, s.rest].find(x => x?.id === id)?.was || P.mark(P.here(get(s, id)));
    delete s.rest;
    if (s.focus) stop(s, now);
    first(s, id);
    again(get(s, id), now);
    get(s, id).touched = now;
    hush(get(s, id), now + Math.max(60, mins) * MIN);
    s.focus = { id, total: mins * 6e4, used: 0, since: now, ...(r && { r }), ...(was && { was }) };
  }
  function pause(s, now) {
    const f = s.focus;
    if (f.since === null) f.since = now;
    else { f.used = used(f, now); f.since = null; }
  }
  // The time counts for the day it was spent on, even if the app wasn't opened again until the next.
  function stop(s, now) {
    if (!s.focus) return;
    const f = s.focus, i = get(s, f.id), day = f.since !== null ? dayOf(Math.min(now, f.since + f.total - f.used)) : s.day < dayOf(now) ? s.day : dayOf(now);
    if (i) { const ms = used(f, now); i.spent += ms; if (ms) i.days = daily(i.days, { [day]: ms }); hush(i, now); }
    s.focus = null;
  }

  // Drifted off partway: the timer ends as of when they left, so the time away is never counted as work.
  function drift(s, left, now) { if (s.focus) stop(s, Math.min(now, Math.max(left, s.focus.since ?? 0))); }

  // Ready-made times, so nobody has to work one out.
  function times(i, now) {
    const at = (days, h) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.getTime(); };
    // Something with a time to come is reminded of around it. The rest are left out once they'd be too late.
    const m = moment(i), set = m > now, out = [];
    if (set) { out.push(['At its time', m]); for (const [name, l] of [['10 minutes before', LEADS[0]], ['An hour before', LEADS[1]]]) if (m - l > now + MIN) out.push([name, m - l]); }
    const add = (name, t) => { if (!set || t < m) out.push([name, t]); };
    if (!set || dayOf(m) === dayOf(now)) add('In 10 minutes', now + 6e5);
    if (!set) add('In an hour', now + 36e5);
    if (new Date(now).getHours() < 17) add('This evening', at(0, 18));
    add('Tomorrow morning', at(1, 9));
    if (i.due) { const [y, m, d] = i.due.split('-').map(Number), t = new Date(y, m - 1, d, 9).getTime(); if (t > at(1, 9)) { const eve = new Date(y, m - 1, d - 1, 18).getTime(); if (eve > at(1, 9)) out.push(['The evening before', eve]); add('The morning it’s due', t); } }
    return out;
  }
  // What a check-in says. n is 0 at the chosen time, then 1 for the follow-up.
  function checkIn(i, n, blunt) {
    const lines = blunt
      ? ['Time to start. Go.', 'My last reminder. Start 5 minutes, or pick a new time.']
      : ['Time to start, if you’re ready.', 'My last reminder. 5 minutes now, or a new time?'];
    return i.step ? `${lines[n]} ${doNext(i)}` : lines[n];
  }
  // An early one says when, not to start. If it's to be checked on, that's at its time.
  const ahead = l => `In ${l === LEADS[0] ? '10 minutes' : 'an hour'}`, clockOf = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const followUp = (i, at, n, blunt, l) => (l ? { at: at + l, body: checkIn(i, 0, blunt) } : { at: at + FOLLOW[n] * MIN, body: checkIn(i, n + 1, blunt) });
  const idOf = key => /^(?:i|f[12]|n\d{1,2})-(.+)$/.exec(key)?.[1] || '';

  // What most things have nothing in. Left out of what's stored, which halves it, and put back by clean() and fill().
  const PLAIN = { step: '', left: '', due: '', remind: 0, follow: false, doneAt: 0, spent: 0, carried: false, at: '', pri: 0, repeat: null, parent: '' };
  const slim = i => { const out = {}; for (const k in i) if (!(k in PLAIN) || i[k] !== PLAIN[k] || (k === 'doneAt' && i.state === 'done')) out[k] = i[k]; return out; };
  // In the order clean() puts them, so that sync.js can compare them quickly.
  const fill = i => ({ id: i.id, text: i.text, step: '', left: '', state: i.state, due: '', remind: 0, follow: false, made: i.made, touched: i.touched, doneAt: 0, spent: 0, carried: false, at: '', pri: 0, repeat: null, parent: '', ...i });
  const packed = s => ({ ...s, items: s.items.map(slim) });

  // Two tabs were open and the other one saved first. base is what both began from.
  // Whatever only one of them changed is kept from that one. Where both did, mine is the later.
  function join(base, theirs, mine) {
    const text = x => JSON.stringify(x), out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = text(mine[k]) === text(base[k]) ? theirs[k] : mine[k];
      if (v !== undefined) out[k] = v;
    }
    // Lists of things (to-dos, notes and so on) are taken thing by thing.
    const list = a => Array.isArray(a) && a.every(i => i?.id);
    for (const k of Object.keys(mine)) {
      if (!list(mine[k]) || !list(theirs[k]) || text(mine[k]) === text(base[k])) continue;
      const was = new Map((base[k] || []).map(i => [i.id, text(i)])), now = new Map(theirs[k].map(i => [i.id, i])), have = new Set(mine[k].map(i => i.id));
      out[k] = mine[k].flatMap(i => !was.has(i.id) || was.get(i.id) !== text(i) ? [i] : now.has(i.id) ? [now.get(i.id)] : []);
      out[k].push(...theirs[k].filter(i => !have.has(i.id) && !was.has(i.id)));
    }
    return out;
  }

  // Several at the same minute arrive as one, about the first of them: high priority, then what has a time of its own. The rest are named in it.
  // Check-ins only join check-ins, and one still to come never joins one that has rung.
  // `alone` is what the first says by itself, and `next` is what the rest become without it, for sw.js to book when the first is answered.
  function together(s, jobs, words, now) {
    const at = new Map(), i = key => get(s, idOf(key)), short = t => t.length > 40 ? `${t.slice(0, 39).trim()}…` : t;
    for (const key in words) if (idOf(key)) { const m = `${Math.floor(words[key].at / MIN)} ${key[0] === 'f'} ${words[key].at > now}`; at.set(m, [...(at.get(m) || []), key]); }
    const gone = new Set();
    for (const keys of at.values()) {
      if (keys.length < 2) continue;
      keys.sort((a, b) => (i(a).pri || 9) - (i(b).pri || 9) || !!i(b).at - !!i(a).at || i(a).made - i(b).made);
      let next = null;
      for (let k = keys.length - 1; k >= 0; k--) {
        const own = words[keys[k]], names = keys.slice(k + 1).map(x => short(i(x).text));
        const then = `Then: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}.`;
        next = { key: keys[k], ...own, ...(next && { title: `${own.title}, and ${names.length} more`, body: `${own.body} ${then}`, then, alone: { title: own.title, body: own.body }, next }) };
      }
      const { key, ...first } = next;
      for (const k of keys) { gone.add(k); delete words[k]; }
      gone.delete(key); words[key] = first;
    }
    return jobs.filter(j => !gone.has(j.key));
  }
  // The notifications that should exist right now, and the words for each. `at` in the words lets sw.js spot one that's out of date.
  function notices(s, now, tz, apart) {
    const jobs = [], words = {}, busy = s.focus && s.focus.since !== null ? s.focus.since + s.focus.total - s.focus.used : 0;
    for (const i of s.items) if (i.repeat && i.due && (i.remind || i.again) && ['inbox', 'today', 'later'].includes(i.state)) coming(i, now).forEach((at, k) => {
      const key = `n${Date.parse(ymd(new Date(at))) / DAY % 16}-${i.id}`, l = lead(i), body = l ? `${ahead(l)}, at ${clockOf(at + l)}.` : i.follow ? checkIn(i, 0, s.blunt) : i.step ? doNext(i) : i.at ? 'It’s time.' : 'You asked for a reminder.';
      if (at > now + 350 * DAY) return;
      jobs.push({ key, at }); words[key] = { title: i.text, body, stay: i.follow, at };
      // The check-ins of the one before have to be over first: they share a name.
      if (!k && i.follow && !(i.remind && followUp(i, i.remind, FOLLOW.length - 1, s.blunt, near(i)).at >= now)) FOLLOW.forEach((mins, n) => {
        const key = `f${n + 1}-${i.id}`, then = followUp(i, at, n, s.blunt, l);
        jobs.push({ key, at: then.at }); words[key] = { title: i.text, stay: i.follow, ...then };
      });
    });
    // Nobody needs telling to start what the timer is already on.
    for (const i of s.items) if (i.remind && i.state !== 'done' && !(busy && s.focus.id === i.id && i.remind <= busy)) {
      const key = 'i-' + i.id;
      const l = near(i);
      words[key] = { title: i.text, body: l ? `${ahead(l)}, at ${clockOf(i.remind + l)}.` : i.follow ? checkIn(i, 0, s.blunt) : i.step ? doNext(i) : i.remind === moment(i) ? 'It’s time.' : 'You asked for a reminder.', stay: i.follow, at: i.remind };
      // Ones nearly a year away are booked nearer the time: the server only looks 360 days ahead.
      if (i.remind > now + 350 * DAY) continue;
      if (i.remind > now) jobs.push({ key, at: i.remind });
      // Starting it, finishing it or picking a new time changes i.remind, which cancels these.
      if (i.follow) FOLLOW.forEach((mins, k) => {
        const key = `f${k + 1}-${i.id}`, { at, body } = followUp(i, i.remind, k, s.blunt, l);
        words[key] = { title: i.text, body, stay: true, at };
        if (at > now) jobs.push({ key, at });
      });
    }
    if (s.focus && s.focus.since !== null) {
      const r = s.focus.r, up = P.next(r), end = busy;
      words.timer = up ? { title: 'Time for a break', body: `Round ${r.k} of ${r.of} done.`, at: end } : { title: r ? `${r.of} rounds done` : 'Time’s up', body: get(s, s.focus.id).text, at: end };
      if (left(s.focus, now) > 0) jobs.push({ key: 'timer', at: end });
      // The break starts by itself, so its end is booked too, in case the app is closed by then.
      if (up && end + r.rest * MIN > now) { words.rest = { title: 'Break’s over', body: `Round ${up.k}: ${get(s, s.focus.id).text}`, at: end + r.rest * MIN }; jobs.push({ key: 'rest', at: end + r.rest * MIN }); }
      if (s.midway && s.focus.total >= 10 * MIN) {
        const at = s.focus.since + s.focus.total / 2 - s.focus.used;
        words.mid = { title: 'Still on it?', body: `${get(s, s.focus.id).text}. If you drifted off, just come back.`, at };
        if (at > now) jobs.push({ key: 'mid', at });
      }
    }
    const over = s.rest ? s.rest.at + s.rest.total : 0;
    if (over) {
      const i = get(s, s.rest.id);
      words.rest = { title: 'Break’s over', body: i && i.state !== 'done' ? s.rest.r ? `Round ${s.rest.r.k}: ${i.text}` : `Ready when you are: ${i.text}` : 'Pick one thing. One is plenty.', at: over };
      if (over > now) jobs.push({ key: 'rest', at: over });
    }
    if (s.nudge) { jobs.push({ key: 'daily', time: s.nudge, tz, sig: `daily ${s.nudge} ${tz}` }); words.daily = { title: 'What would help today?', body: 'Pick one thing. One is plenty.' }; }
    // Nothing left to do is no reason to be told to do something. What's only resting until tomorrow counts: nothing would book these again with the app closed.
    if (s.every && s.items.some(open)) {
      // Starts counting again from when the timer ends, so it stays quiet during one and just after.
      const f = s.focus, after = f && f.since !== null ? f.since + f.total - f.used : over, top = inState(s, 'today').find(i => !rested(i, now));
      jobs.push({ key: 'work', every: s.every, from: s.from, to: s.to, tz, after, sig: `work ${s.every} ${s.from} ${s.to} ${tz} ${after}` });
      words.work = { title: top ? top.text : 'Time to get something done', body: s.blunt ? 'Hey! Just begin. Start 5 minutes.' : 'Got 5 minutes for this?', start: !!top };
    }
    return { jobs: apart ? jobs : together(s, jobs, words, now), words };
  }

  // Its time is when it happens, like a call or the dentist, and not when it has to be finished by. Only where the words make that clear.
  const WORK = /^\s*(?:finish|write|study|prep(?:are)?|read|buy|get|make|cook|do|plan|email|text|send|submit|turn\s+in|hand\s+in|return|clean|pack|print|review|practice\s+for|book|schedule|cancel|sign|register|research|revise|edit|work|rsvp|pay|order|wrap|bring|ask|find|choose|pick\s+(?!up))\b|\b(?:essay|homework|hw|project|report|assignment|paper|worksheet|slides|draft|application|form|notes|due|by)\b/i;
  const MEET = /^\s*(?:call|phone|facetime|zoom|meet|pick\s+up|drop\s+off|visit)\b|\b(?:dentist|doctor|orthodontist|therapy|therapist|haircut|appointment|appt|interview|meeting|party|dinner|lunch|brunch|movies?|concert|game|match|practice|rehearsal|recital|class|lesson|tutoring|gym|yoga|church|flight)\b/i;
  const meets = i => !!i?.at && !!i.text && MEET.test(i.text) && !WORK.test(i.text);

  // It has its own time, and this isn't it: nothing to start early, or to catch up on.
  // A call that was missed can still be made.
  const bygone = (i, now) => meets(i) && !/^\s*(?:call|phone|facetime)\b/i.test(i.text) && now - moment(i) >= 60 * MIN, waits = (i, now) => bygone(i, now) || (meets(i) && moment(i) > now);

  const api = { rescue, waits, bygone, justBegun, meets, skipDay, lead, timed, apart, moveOn, nextUp, fits, slipped, lapsed, portioned, spreading, rested, reshare, shareOut, pile, spreadable, offer, spreadOut, unspread, perDay, since, usual, early, enough, rest, skip, LONGEST, newId, stepsOf, setSteps, addSteps, tickStep, doNext, untangle, capture, cleared, plan, moment, topics, topic, topicOf, remove, onMap, clear, wipe, link, linkOf, relabel, unlink, groups, refuses, put, sorted, between, moveAll, toDay, unmark, plainly, step, planDay, DAY, MAX_TODAY, ymd, dayOf, addDays, empty, clean, get, inState, add, move, first, rollover, dueSoon, pressing, resting, bringUp, times, checkIn, idOf, notices, suggest, pickForMe, spentOn, lastTime, swap, used, left, start, pause, stop, drift };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
  Object.assign(api, { slim, fill, packed, join, hush, tonight, rung, pressed }); // for saving and reminders
})(globalThis);
