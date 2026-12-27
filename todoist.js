// Brings to-dos over from Todoist, out of the files it exports: a CSV for each project, or a ZIP backup of them all.
// The files are read here and sent nowhere. Everything is added to what's already there, and nothing is replaced.
(root => {
  const node = typeof module !== 'undefined' && module.exports, L = node ? require('./logic.js') : root.Logic, W = node ? require('./when.js') : root.When;
  const MOST = 30e6, STEPS = 50, STEP = 300, PAGE = 38000;

  /* Reading the files */
  // Rows of cells. Cells in quotes may hold commas, quotes and new lines.
  function rows(text) {
    text = text.replace(/^\ufeff/, '');
    const head = text.split(/\r?\n/, 1)[0], by = head.split(';').length > head.split(',').length ? ';' : ',', out = [];
    let row = [], cell = '', quoted = false;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (quoted) { if (c !== '"') cell += c; else if (text[k + 1] === '"') { cell += c; k++; } else quoted = false; }
      else if (c === '"' && !cell) quoted = true;
      else if (c === by) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); out.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); out.push(row); }
    return out;
  }
  // "School [2203306141].csv" and "School (1).csv" are both School. The Inbox isn't a topic.
  const project = file => { const t = file.split('/').pop().replace(/\.csv$/i, '').replace(/\s*\(\d+\)$/, '').replace(/\s*\[\w+\]$/, '').replace(/\s+/g, ' ').trim().slice(0, 60); return /^inbox$/i.test(t) ? '' : t; };
  // An attached file is written as [[file {…}]]. Its name and address are worth keeping.
  const plain = t => t.replace(/\[\[file (\{.*?\})\]\]/gs, (all, json) => { try { const f = JSON.parse(json); return [f.file_name, f.file_url].filter(Boolean).join(' '); } catch { return all; } }).trim();
  // One project: { name, about, tasks: [{ text, about, notes, pri, date, deadline, mins, long, who, kids }], sections }, or null if it isn't Todoist's.
  function read(file, text) {
    const [head = [], ...rest] = rows(text), at = Object.fromEntries(head.map((h, k) => [h.trim().toUpperCase(), k]));
    if (!('TYPE' in at && 'CONTENT' in at)) return null;
    const out = { name: project(file), about: [], tasks: [], sections: 0 }, up = [];
    let last = null;
    for (const r of rest) {
      const v = k => (r[at[k]] || '').trim(), type = v('TYPE').toLowerCase(), content = v('CONTENT');
      if (type === 'section') { out.sections++; up.length = 0; last = null; }
      else if (type === 'note') { if (content) (last ? last.notes : out.about).push(plain(content)); }
      else if (type === 'task' && content) {
        const n = Number(v('DURATION')) || 0, mins = /^day/i.test(v('DURATION_UNIT')) ? 0 : Math.round(n), pri = Number(v('PRIORITY'));
        // Here 1 is the highest, as in p1. (Todoist's API counts the other way.) A star in front marks one that can't be ticked.
        last = { text: content.replace(/^\* /, '').replace(/\s+/g, ' ').trim(), about: v('DESCRIPTION'), notes: [], pri: [1, 2, 3].includes(pri) ? pri : 0, date: v('DATE'), deadline: v('DEADLINE'),
          mins: mins > 0 && mins <= L.LONGEST ? mins : 0, long: n && !(mins > 0 && mins <= L.LONGEST) ? `${n} ${v('DURATION_UNIT') || 'minute'}${n === 1 ? '' : 's'}` : '', who: v('RESPONSIBLE').replace(/\s*\(\d+\)$/, ''), kids: [] };
        const deep = Math.min(Math.max(1, Math.round(Number(v('INDENT'))) || 1), up.length + 1);
        up.length = deep - 1;
        (up.at(-1)?.kids || out.tasks).push(last);
        up.push(last);
      }
    }
    return out;
  }
  // The CSV files in a ZIP: [[name, text]].
  async function unzip(buffer) {
    const b = new DataView(buffer), bytes = new Uint8Array(buffer), out = [], bad = () => Error('zip');
    let end = b.byteLength - 22, sum = 0;
    while (end >= 0 && b.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw bad();
    for (let n = b.getUint16(end + 10, true), p = b.getUint32(end + 16, true); n--;) {
      if (b.getUint32(p, true) !== 0x02014b50) throw bad();
      const how = b.getUint16(p + 10, true), size = b.getUint32(p + 20, true), named = b.getUint16(p + 28, true), at = b.getUint32(p + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + named));
      p += 46 + named + b.getUint16(p + 30, true) + b.getUint16(p + 32, true);
      if (!/\.csv$/i.test(name) || /(^|\/)(__MACOSX\/|\._)/.test(name)) continue;
      const from = at + 30 + b.getUint16(at + 26, true) + b.getUint16(at + 28, true), packed = bytes.subarray(from, from + size);
      if (how !== 0 && how !== 8) throw bad();
      const parts = [], reader = (how ? new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([packed]).stream()).getReader();
      for (let r; !(r = await reader.read()).done;) { sum += r.value.length; if (sum > MOST) { reader.cancel().catch(() => {}); throw bad(); } parts.push(r.value); }
      out.push([name, await new Blob(parts).text()]);
    }
    return out;
  }

  /* Reading its dates */
  const NONE = { due: '', at: '', repeat: null };
  // A date in Todoist's words. `ok` is false when some of it couldn't be read, and `vague` when a repeat doesn't say which day it starts.
  // then: when the file was made, for words like "tomorrow".
  function when(raw, now, then = now, dmy = false) {
    let t = raw.replace(/\s+/g, ' ').trim();
    if (!t) return { ...NONE, ok: true };
    const iso = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z)?)?$/.exec(t);
    if (iso) {
      if (iso[3]) { const d = new Date(t); return isNaN(d) ? { ...NONE, ok: false } : { due: W.ymd(d), at: d.toTimeString().slice(0, 5), repeat: null, ok: true }; }
      return W.valid(iso[1]) && (iso[2] || '00:00') < '24:00' ? { due: iso[1], at: iso[2] || '', repeat: null, ok: true } : { ...NONE, ok: false };
    }
    t = t.toLowerCase().replace(/^(?:ev|every)\s*!?\s+/, 'every ').replace(/\bquarter\b/, '3 months').replace(/\bwork ?day\b/, 'weekday');
    let ok = true, start = '', at = '';
    t = t.replace(/\s+(?:until|till|ending|end|for) .*$/, () => { ok = false; return ''; }); // the app's repeats don't end
    const repeats = /^every /.test(t) || /^(?:daily|weekly|monthly|yearly)\b/.test(t);
    // The time comes out first. Todoist's 7:30 is in the morning, where someone typing it here might mean the evening.
    t = t.replace(/(?:^|\s)(?:(?:at|@)\s*)?(\d{1,2}):(\d\d)(?:\s*([ap])\.?m\.?)?(?=\s|$)|(?:^|\s)(?:(?:at|@)\s*)?(\d{1,2})\s*([ap])\.?m\.?(?=\s|$)|\s(?:at|@)\s*(\d{1,2})(?=\s|$)/, (all, h, m, half, h2, half2, h3) => {
      const p = half || half2, n = +(h || h2 || h3);
      if (n > 23 || +(m || 0) > 59 || (p && (n < 1 || n > 12))) return all;
      at = `${String(p ? n % 12 + (p === 'p' ? 12 : 0) : n).padStart(2, '0')}:${m || '00'}`;
      return ' ';
    }).trim();
    const look = (words, base) => { const r = W.parse(`x ${words}`, base, { dmy, not: ['pri', 'topic', 'long'] }); return r.text === 'x' && r.due ? r : null; };
    if (repeats) t = t.replace(/\s+(?:starting|start|from)\s+(?:on\s+)?(.+)$/, (all, d) => { start = look(d, then)?.due || ''; if (!start) ok = false; return ''; }).trim();
    // "every 3rd friday" is one Friday a month, which the app can't do.
    if (/^every (?:\d+(?:st|nd|rd|th)|first|second|third|fourth|last) [a-z]/.test(t) && !look(t.slice(6), now)) return { ...NONE, ok: false };
    const time = at ? ` at ${at}` : '';
    let r = look(t + time, repeats ? now : then);
    if (repeats && !r?.repeat) {
      // "every 5 jan" is once a year.
      const d = /^every .*[a-z]{3}/.test(t) && look(t.slice(6) + time, now);
      r = d && !d.repeat && /\d/.test(t) ? { ...d, repeat: W.repeat({ n: 1, unit: 'year' }, d.due) } : null;
    }
    if (!r) return { ...NONE, ok: false };
    let { due, repeat } = r;
    if (start && repeat) {
      // Its first turn on or after that day, and still to come.
      const day = W.date(start), days = repeat.days;
      if (days.length) while (!days.includes(day.getDay())) day.setDate(day.getDate() + 1);
      due = W.ymd(day);
      repeat = W.repeat({ ...repeat, on: 0 }, due);
      if (due < L.addDays(now, 0)) due = W.next(repeat, due, now - L.DAY);
    }
    const vague = !!repeat && !start && (repeat.n > 1 || (repeat.unit === 'week' && !repeat.days.length) || (['month', 'year'].includes(repeat.unit) && !/\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/.test(t)));
    return { due, at, repeat, ok, vague };
  }

  /* Working out what to add */
  // The same task always gets the same name here, so bringing a file in twice adds nothing twice.
  function hash(t) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let k = 0; k < t.length; k++) { const c = t.charCodeAt(k); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  // What would be added to s, changing nothing. keep: give the ones whose day has gone their old dates. without: projects to leave out.
  function plan(s, projects, now, { keep = false, without = [], then = now, dmy = false } = {}) {
    const today = L.addDays(now, 0), have = new Set(s.items.map(i => i.id)), items = [], pages = [], known = { here: 0, past: 0, steps: 0, notes: 0, timed: 0, sections: 0 }, unread = [], vague = [];
    for (const p of projects) {
      if (without.includes(p.name)) continue;
      const times = new Map(), notes = [], fresh = items.length;
      const extra = (name, t, d) => {
        const said = [t.about, ...t.notes, ...(t.deadline && !(d.last && d.due) && t.deadline !== t.date ? [`Deadline: ${t.deadline}`] : []), ...(d.ok ? [] : [`Date in Todoist: ${t.date}`]), ...(t.long ? [`Takes ${t.long}`] : []), ...(t.who ? [`For ${t.who}`] : [])].filter(Boolean);
        if (said.length) { known.notes++; notes.push(`${name}\n${said.join('\n')}`); }
      };
      const dated = t => { const d = when(t.date, now, then, dmy); return d.due || !t.deadline ? d : { ...when(t.deadline, now, then, dmy), ok: d.ok, last: true }; };
      const own = (t, path, parent) => {
        const key = [p.name.toLowerCase(), ...path, t.text].join('\n'), n = (times.get(key) || 0) + 1, id = 'td-' + hash(`${key}\n${n}`), here = have.has(id), d = dated(t);
        times.set(key, n);
        have.add(id);
        const i = { id, text: t.text, due: d.due, at: d.at, pri: t.pri, repeat: d.repeat, est: t.mins, steps: [], parent, topic: parent ? '' : p.name };
        if (here) known.here++;
        else {
          if (!d.ok) unread.push([t.text, t.date]);
          if (d.vague) vague.push([t.text, t.date]);
          if (d.due && d.due < today && !d.repeat) { known.past++; if (!keep) i.due = i.at = ''; }
          if (i.due && i.at && L.moment(i) > now) known.timed++;
          items.push(i);
          extra(t.text, t, d);
        }
        // Smaller parts become its steps. One with a day of its own has to be a to-do, or that day would be lost.
        const under = (kids, where) => {
          for (const k of kids) {
            const kd = dated(k);
            if (kd.due || i.steps.length >= STEPS || k.text.length > STEP) own(k, where, id);
            else {
              i.steps.push(k.text);
              if (!here) { known.steps++; if (!kd.ok) unread.push([k.text, k.date]); extra(`${t.text}: ${k.text}`, k, kd); }
              under(k.kids, [...where, k.text]);
            }
          }
        };
        under(t.kids, [...path, t.text]);
      };
      for (const t of p.tasks) own(t, [], '');
      if (items.length === fresh) continue;
      known.sections += p.sections;
      if (p.about.length) notes.unshift(p.about.join('\n'));
      // Words that a to-do has no place for go on a page in Notes, or on a few if there's a lot.
      const texts = [];
      for (const n of notes.map(n => n.slice(0, PAGE))) if (texts.length && texts.at(-1).length + n.length < PAGE) texts[texts.length - 1] += `\n\n${n}`; else texts.push(n);
      texts.forEach((a, k) => pages.push({ text: `${p.name || 'Inbox'}, from Todoist${k ? ` (${k + 1})` : ''}`, a }));
    }
    return { items, pages, unread, vague, ...known };
  }
  // Adds it. Returns what takeBack() needs, and the new to-dos.
  function add(s, projects, now, opts) {
    const p = plan(s, projects, now, opts), before = new Set(s.items.map(i => i.id)), made = [];
    for (const { steps, topic, est, ...x } of p.items) {
      // Its topic goes first: it may be a note that's already there.
      const parent = topic ? L.topic(s, topic, now).id : x.parent, [i] = L.add(s, 'x', now);
      Object.assign(i, x, { parent }, est ? { est } : {});
      if (steps.length) L.setSteps(i, steps.map(text => ({ text })));
      made.push(i);
    }
    const pages = p.pages.map(x => ({ id: L.newId(now), kind: 'page', ...x, made: now, touched: now }));
    if (pages.length) s.pages = [...(s.pages || []), ...pages];
    if (s.gone) { s.gone = s.gone.filter(id => !p.items.some(i => i.id === id)); if (!s.gone.length) delete s.gone; }
    return { made, was: { at: now, ids: s.items.filter(i => !before.has(i.id)).map(i => i.id), pages: pages.map(x => x.id) } };
  }
  // The ones it added that nobody has touched since. Anything worked on, changed or finished is theirs now, and stays.
  const loose = (s, was) => was ? s.items.filter(i => was.ids.includes(i.id) && i.state === 'inbox' && i.touched === was.at) : [];
  function takeBack(s, was) {
    const out = loose(s, was);
    for (const i of out) L.remove(s, i.id);
    // The topics it made go too, once they're empty.
    for (const i of s.items.filter(i => was.ids.includes(i.id) && i.state === 'note' && i.touched === was.at)) if (!s.items.some(x => x.parent === i.id)) L.remove(s, i.id);
    if (s.pages) s.pages = s.pages.filter(p => !(was.pages.includes(p.id) && p.touched === was.at));
    return out.length;
  }

  const pure = { rows, read, unzip, when, plan, add, loose, takeBack };
  if (node) { module.exports = pure; return; }

  /* The sheet. A is what app.js lends. */
  const sheet = document.getElementById('sheet'), $ = id => document.getElementById(id), KEY = 'just-this-todoist', HELP = 'https://www.todoist.com/help/articles/download-or-restore-backups-in-todoist-ywaJeQbN';
  let A, found = null, opts = {};
  const last = () => { try { const w = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(w?.ids) && Array.isArray(w.pages) ? w : null; } catch { return null; } };
  const many = (n, one = 'to-do') => `${n} ${one}${n === 1 ? '' : 's'}`;
  const show = html => { A.open(`<div class="stackup" id="moving">${html}</div>`); sheet.scrollTop = 0; sheet.querySelector('h1').focus(); };
  function start(said = '') {
    found = null;
    const n = loose(A.s(), last()).length;
    show(`<h1 tabindex="-1">Bring in your Todoist tasks</h1>
      <p>In Todoist on a computer, open a project, tap the three dots at the top right and export it as a CSV. On a paid plan, a backup in Todoist’s settings has every project in one file.</p>
      <p><a href="${HELP}" target="_blank" rel="noopener noreferrer">How to do it, from Todoist</a></p>
      <p>You’ll see what’s in it before anything is added. What you have now stays.</p>
      <input type="file" id="moving-files" accept=".csv,.zip,text/csv,application/zip" multiple hidden>
      <div class="row"><button class="main" data-a="moving-pick">Choose files</button><button class="quiet" data-a="close">Not now</button></div>
      <p id="moving-said" role="status">${A.esc(said)}</p>
      ${n ? `<div class="row between"><span>Last time<small>${many(n)} you haven’t touched since</small></span><button class="line" data-a="moving-back">Take back</button></div>` : ''}`);
  }
  async function take(files) {
    const good = [], bad = [];
    $('moving-said').textContent = 'Reading…';
    for (const f of files) {
      try {
        if (f.size > MOST) throw Error('big');
        const texts = /\.zip$/i.test(f.name) ? await unzip(await f.arrayBuffer()) : [[f.name, await f.text()]], got = texts.map(([name, t]) => read(name, t)).filter(Boolean);
        if (!got.length) throw Error('none');
        good.push(...got);
      } catch { bad.push(f.name); }
    }
    if (!$('moving-files')) return; // closed in the meantime
    if (!good.length) return start(`${bad.length === 1 ? `${bad[0]} doesn’t` : 'Those don’t'} look like a Todoist export. Nothing was added.`);
    found = { projects: good, bad };
    opts = { keep: false, without: [], then: Math.min(Date.now(), ...[...files].map(f => f.lastModified || Infinity)), dmy: A.dmy };
    preview();
  }
  const listed = all => `<ul>${all.slice(0, 30).map(([t, d]) => `<li><span>${A.esc(t)}<small>${A.esc(d)}</small></span></li>`).join('')}</ul>${all.length > 30 ? `<p>And ${all.length - 30} more.</p>` : ''}`;
  const names = () => [...new Set(found.projects.map(p => p.name))];
  function preview() {
    const s = A.s(), now = Date.now(), p = plan(s, found.projects, now, opts), all = names();
    if (!plan(s, found.projects, now, { ...opts, without: [] }).items.length) return start(p.here ? 'Everything in there is already on your list. Nothing was added.' : 'There are no unfinished tasks in there. Nothing was added.');
    show(`<h1 tabindex="-1" id="moving-n">${title(p)}</h1>
      ${found.bad.length ? `<p>Couldn’t read ${A.esc(found.bad.join(', '))}.</p>` : ''}
      <div role="group" aria-label="Projects">${all.map((name, k) => { const n = plan(s, found.projects.filter(x => x.name === name), now, opts).items.length; return `<label class="check"><input type="checkbox" data-moving="${k}" ${n && !opts.without.includes(name) ? 'checked' : ''} ${n ? '' : 'disabled'}><span>${A.esc(name || 'Inbox')}<small>${n ? many(n) : 'Nothing new'}</small></span></label>`; }).join('')}</div>
      <div class="stackup" id="moving-about">${about(p)}</div>
      <div class="row"><button class="main" id="moving-go" data-a="moving-go" ${p.items.length ? '' : 'disabled'}>${go(p)}</button><button class="quiet" data-a="close">Cancel</button></div>`);
  }
  const title = p => p.items.length ? `Found ${many(p.items.length)}` : 'Nothing chosen', go = p => p.items.length ? `Add ${p.items.length}` : 'Add';
  function about(p) {
    const lines = [
      names().some(Boolean) && 'Each project becomes a topic. Names, dates, priorities and repeats come along.',
      p.steps && `${many(p.steps, 'sub-task')} became small steps. Their own priorities aren’t kept.`,
      p.notes && 'Descriptions, comments and other details go on a page in Notes for each project.',
      p.timed && 'If notifications are on, you’ll be reminded of the ones with a time still to come.',
      p.sections && 'Sections aren’t kept. Their tasks are.',
      'Labels stay in the name, like @home. Finished tasks aren’t in Todoist’s files.'
    ].filter(Boolean);
    return `${p.here ? `<p>${p.here} already on your list, so ${p.here === 1 ? 'it’s' : 'they’re'} left alone.</p>` : ''}
      ${p.past ? `<label class="check"><input type="checkbox" id="moving-keep" ${opts.keep ? 'checked' : ''}><span>Keep dates that have passed<small>${p.past === 1 ? '1 has one. Off, it waits under Any time' : `${p.past} have one. Off, they wait under Any time`}. On, ${p.past === 1 ? 'it goes' : 'they go'} under Today.</small></span></label>` : ''}
      ${p.unread.length ? `<details><summary><span>${p.unread.length === 1 ? '1 date' : `${p.unread.length} dates`} to set yourself<small>Couldn’t be read fully</small></span></summary><div class="stackup">${listed(p.unread)}</div></details>` : ''}
      ${p.vague.length ? `<details><summary><span>${many(p.vague.length, 'repeat')} to check<small>Todoist’s file doesn’t say which day is next</small></span></summary><div class="stackup">${listed(p.vague)}</div></details>` : ''}
      <details><summary><span>What comes along<small>And what doesn’t</small></span></summary><div class="stackup">${lines.map(l => `<p>${l}</p>`).join('')}</div></details>`;
  }
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'moving-files') { if (el.files.length) take([...el.files]); return; }
    if (!found || !(el.id === 'moving-keep' || el.dataset.moving)) return;
    if (el.id === 'moving-keep') { opts.keep = el.checked; return; }
    const name = names()[el.dataset.moving], p = (opts.without = el.checked ? opts.without.filter(n => n !== name) : [...opts.without, name], plan(A.s(), found.projects, Date.now(), opts));
    $('moving-n').textContent = title(p); $('moving-go').textContent = go(p); $('moving-go').disabled = !p.items.length; $('moving-about').innerHTML = about(p);
  });
  const actions = {
    moving: () => start(),
    'moving-pick': () => $('moving-files').click(),
    'moving-go': () => {
      if (!found) return;
      const { projects } = found;
      let n = 0;
      found = null; // a double tap is one tap
      sheet.close();
      A.show();
      A.change(s => {
        const { made, was } = add(s, projects, Date.now(), opts);
        n = made.length;
        A.alarm(made);
        try { localStorage.setItem(KEY, JSON.stringify(was)); } catch {}
      }, () => `Added ${many(n)} from Todoist`);
      A.play('add');
    },
    'moving-back': () => {
      const was = last();
      let n = 0;
      if (!was) return start();
      sheet.close();
      A.change(s => { n = takeBack(s, was); }, () => `Took back ${many(n)}`);
    }
  };
  root.Todoist = { ...pure, actions, use: tools => { A = tools; } };
})(globalThis);
