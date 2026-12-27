// Keeps the list the same on every device, through a hidden folder in the person's own Google Drive that only this app can open.
// Each device writes only its own file and reads everyone's, so two devices can't overwrite each other.
// A book is { id: { at, item } }: when each thing last changed, and what it is now (null once deleted).
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  // The same thing always reads the same, whatever order its parts were saved in, however deep.
  const same = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  // Nearly always they're in the same order too, and then the quick look is enough.
  const alike = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b) || same(a) === same(b);
  const validId = id => /^[\w-]{1,60}$/.test(id) && id !== '__proto__';

  // The app itself put a thing back after its day was over. That's no reason to win over something a person did on another device.
  const eased = (a, b) => {
    const over = a?.state === 'today' && b.state === 'later' && b.carried === true;
    // A day's share, and whether spreading was offered, are its own doing too. What a person chooses changes `touched`.
    // So is moving a missed repeat on to its next day.
    const on = !!a?.repeat && !!b.repeat && a.touched === b.touched && b.due > a.due;
    const rest = ({ enough, off, spread, ...x }) => { if (on) for (const k of ['due', 'base', 'remind', 'again', 'late', 'state', 'carried', 'spent', 'left', 'steps', 'step', 'tally', 'pos', 'mins']) delete x[k]; if (over) for (const k of ['state', 'carried', 'mins', 'pos']) delete x[k]; return same([x, !!spread?.on, spread?.n || 0]); };
    return !!a && rest(a) === rest(b);
  };
  // Writes down what changed on this device since the last look.
  function note(book, items, now, sure, gone = []) {
    const out = { ...book }, here = new Set();
    for (const i of items) {
      here.add(i.id);
      const old = book[i.id];
      if (!old || !alike(old.item, i)) out[i.id] = { at: eased(old?.item, i) ? old.at + 1 : Math.max(now, (old?.at || 0) + 1), item: { ...i } };
    }
    // If everything known has vanished at once, and wasn't all deleted by hand, the save was lost. Bringing things back is the safer mistake.
    const known = Object.keys(book).filter(id => book[id].item);
    if (!sure && known.length > 1 && !known.some(id => here.has(id)) && !known.every(id => gone.includes(id))) return out;
    for (const id of known) if (!here.has(id)) out[id] = { at: Math.max(now, book[id].at + 1), item: null };
    return out;
  }
  // The latest change to each thing wins. The order of merging makes no difference.
  function merge(a, b) {
    const out = { ...a };
    for (const [id, e] of Object.entries(b || {})) {
      if (!validId(id) || !Number.isFinite(e?.at) || (e.item !== null && (typeof e.item !== 'object' || e.item.id !== id || typeof e.item.text !== 'string'))) continue;
      const old = out[id];
      if (!old || e.at > old.at || (e.at === old.at && !alike(e.item, old.item) && same(e.item) > same(old.item))) out[id] = { at: e.at, item: e.item };
    }
    return out;
  }
  // Today planned on two devices apart: the later plan stays whole. One plan's things were all touched at the same moment.
  function chosen(today) {
    const plan = today.filter(i => i.mins), many = plan.filter(i => plan.some(x => x !== i && x.touched === i.touched));
    const last = Math.max(...(many.length ? many : plan).map(i => i.touched)), rank = i => !i.mins ? 3 : i.touched === last ? 0 : i.touched > last ? 1 : 2;
    return [...today].sort((a, b) => rank(a) - rank(b) || (a.mins && b.mins ? b.touched - a.touched || (a.id < b.id ? -1 : 1) : 0));
  }
  // Brings the list up to date with the book. Settings and the running timer stay as they are on this device.
  function apply(s, book, now) {
    const seen = new Set(), items = [];
    const adopt = (id, mine) => {
      const { at, item } = book[id];
      if (!item) return;
      if (mine && alike(mine, item)) return void items.push(mine);
      // Picked for a day that is over: offered again, like any leftover.
      items.push(item.state === 'today' && L.dayOf(at) !== L.dayOf(now) ? { ...item, state: 'later', carried: true } : { ...item });
    };
    for (const i of s.items) { seen.add(i.id); if (book[i.id]) adopt(i.id, i); else items.push(i); }
    for (const id in book) if (!seen.has(id)) adopt(id);
    const next = L.clean({ ...s, items }, now);
    L.moveOn(next, now); // a device that has been offline may know only an old date
    for (const i of chosen(L.inState(next, 'today')).slice(L.MAX_TODAY)) { i.state = 'later'; i.carried = true; delete i.mins; delete i.pos; }
    return next;
  }
  // One round: mine, plus everyone else's.
  function combine(s, book, others, now) {
    const all = others.reduce(merge, note(book, s.items, now, false, s.gone)), state = apply(s, all, now);
    return { state, book: note(all, state.items, now) };
  }

  // Routines, sticky notes and pages each have a book of their own, so a version of the app from before they existed can't mistake them for to-dos.
  // No list at all means this device has never had any, or lost them: nothing was deleted. An empty list means they were.
  function aside(kind, s, book, others, now) {
    const mine = s[kind], all = others.reduce(merge, mine ? note(book, mine, now, true) : book);
    const ids = new Set([...(mine || []).map(r => r.id), ...Object.keys(all)]), list = [...ids].filter(id => all[id]?.item).map(id => all[id].item);
    if (!mine && !list.length) return { state: s, book: all };
    const state = L.clean({ ...s, [kind]: list }, now);
    return { state, book: note(all, state[kind], now, true) };
  }
  const routines = (...a) => aside('routines', ...a), stickies = (...a) => aside('stickies', ...a), pages = (...a) => aside('pages', ...a);

  // A note changed on two devices since they last matched: the later one stays, and what the other said is kept as a note of its own.
  // `sent` is what this device last sent, so whatever differs from it is new here. Named after the note and its time, so it's made only once.
  function spare(mine, sent, others) {
    const out = { ...mine }, said = i => i ? same({ ...i, touched: 0, made: 0 }) : '';
    const lines = x => typeof x === 'string' ? x.split('\n').map(l => l.trim()).filter(Boolean) : x && typeof x === 'object' ? Object.entries(x).filter(([k]) => k !== 'id' && k !== 'kind').flatMap(([, v]) => lines(v)) : [];
    for (const [id, was] of Object.entries(sent || {})) {
      const here = mine[id];
      if (!here || !validId(id) || said(here.item) === said(was?.item)) continue;
      for (const b of others) {
        const there = b?.[id];
        if (!there || !Number.isFinite(there.at) || !(there.at > was.at) || said(there.item) === said(was.item) || said(there.item) === said(here.item)) continue;
        const [lost, won] = there.at > here.at ? [here, there] : [there, here], name = `${id}-${lost.at.toString(36)}`, has = new Set(won.item ? lines(won.item) : []);
        if (typeof lost.item?.text !== 'string' || !validId(name) || out[name] || others.some(o => o?.[name]) || lines(lost.item).every(x => has.has(x))) continue;
        out[name] = { at: lost.at, item: { ...lost.item, id: name, text: `${lost.item.text.slice(0, 100).trim() || 'Note'} (other copy)` } };
      }
    }
    return out;
  }

  // Reminders booked by other devices that nobody needs any more: { cut: [ids], soon }. `soon` when a change is so new that it may still be undone.
  function needless(s, book, others, done, now) {
    // The time says which one is meant: finishing one of a repeat changes the names of the next ones.
    const all = L.notices({ ...s, focus: null }, now, '', true).jobs, wanted = new Set(all.map(j => `${L.idOf(j.key)}@${j.at}`)), cut = [];
    // One that also speaks for others at the same minute stays, unless that device has those booked too.
    const min = at => Math.floor(at / 6e4), alone = (b, at) => all.every(j => min(j.at) !== min(at) || [j.key, `+${j.key}`].some(k => b.rings[k]?.at === j.at));
    let soon = false;
    for (const b of others) for (const [key, r] of Object.entries(b?.rings || {})) {
      const id = L.idOf(key.replace(/^\+/, ''));
      if (!id || typeof r?.id !== 'string' || !(r.at > now) || !book[id] || done.includes(r.id) || wanted.has(`${id}@${r.at}`) || !alone(b, r.at)) continue;
      if (book[id].at > now - SETTLE) soon = true; else cut.push(r.id);
    }
    return { cut, soon };
  }
  const SETTLE = 15e3;
  const each = (book, f) => { const out = {}; for (const id in book) { const e = book[id]; out[id] = e.item ? { at: e.at, item: f(e.item) } : e; } return out; };
  const slimmer = p => JSON.stringify({ ...p, book: each(p.book, L.slim) });
  const keepable = p => { const text = JSON.stringify(p); return text.length > 1e6 ? slimmer(p) : text; };
  // Everything besides to-dos that is shared. A new kind only has to be added here.
  const KINDS = ['routines', 'stickies', 'pages'];

  if (typeof module !== 'undefined' && module.exports) { module.exports = { spare, keepable, needless, note, merge, apply, combine, routines, stickies, pages }; return; }

  const { Auth, Google } = root;
  const KEY = 'just-this-sync', FILES = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  // Spelled out, here and in the Drive file: an older version would take anything shorter for a change of its own, and put old things over newer ones from other devices.
  // Only a very long list is stored without its empty parts, as the list itself is.
  const full = i => L.fill(L.slim(i));
  function write(p) {
    const text = keepable(p);
    try { localStorage.setItem(KEY, text); }
    catch { localStorage.removeItem('just-this-dayold'); localStorage.removeItem('just-this-spare'); localStorage.setItem(KEY, slimmer(p)); } // the spare copies go first
  }
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && p.who === Auth.user()?.id) return { ...p, book: each(p.book, L.fill) }; } catch {} return { who: Auth.user()?.id, device: crypto.randomUUID(), book: {} }; };

  // getState returns the list as it is now; setState is called only if another device changed something.
  // Returns 'soon' if it's worth another round in a moment.
  async function round(getState, setState) {
    if (!Auth.has('sync')) return false;
    const who = Auth.user().id;
    let p = read();
    write(p); // fixes this device's name before anything is sent
    const mineName = `list-${p.device}.json`;
    const files = [];
    let pageToken;
    do {
      const b = await (await Google.request(FILES, { spaces: 'appDataFolder', fields: 'nextPageToken,files(id,name)', pageSize: 100, ...(pageToken && { pageToken }) })).json();
      files.push(...(b.files || []).filter(f => /^list-.+\.json$/.test(f.name)));
      pageToken = b.nextPageToken;
    } while (pageToken);
    const books = await Promise.all(files.map(async f => { const b = await (await Google.request(`${FILES}/${f.id}`, { alt: 'media' })).json().catch(() => null); return b?.v === 1 ? b : {}; }));
    if (Auth.user()?.id !== who || !Auth.has('sync')) return false;
    // From here to setState nothing waits, so anything typed in the meantime is included.
    const s = getState(), saw = x => JSON.stringify([x.items, ...KINDS.map(k => x[k])]), before = saw(s), old = read(), now = Date.now();
    let out = combine(s, old.book, books.map(b => b.book), now);
    p = { ...p, book: out.book };
    const mine = files.findIndex(f => f.name === mineName), rest = books.filter((b, k) => k !== mine);
    for (const k of KINDS) {
      const theirs = books.map(b => b[k]);
      if (k === 'pages' && mine >= 0 && out.state.pages) theirs.push(spare(note(old.pages || {}, out.state.pages, now, true), books[mine].pages, rest.map(b => b.pages)));
      out = aside(k, out.state, old[k] || {}, theirs, now); if (Object.keys(out.book).length) p[k] = out.book;
    }
    write(p);
    const changed = saw(out.state) !== before;
    if (changed) setState(out.state);
    const others = rest, { Remind } = root;
    // Each device's file also names the reminders it has booked, and those of others that it cancelled.
    const old14 = now - 14 * L.DAY, { cut, soon } = needless(out.state, p.book, others, (p.cut || []).map(c => c[0]), now);
    const did = cut.length ? await Remind.cut(cut) : [], cuts = [...(p.cut || []).filter(c => c[1] > old14), ...did.map(id => [id, now])];
    if (cuts.length || p.cut) { p = { ...read(), cut: cuts }; write(p); }
    Remind.lost(others.flatMap(b => Array.isArray(b.cut) ? b.cut.map(c => c?.[0]) : []));
    const pack = b => JSON.stringify({ v: 1, book: each(b.book || {}, full), ...Object.fromEntries(KINDS.filter(k => b[k]).map(k => [k, b[k]])), ...(b.rings && Object.keys(b.rings).length && { rings: b.rings }), ...(b.cut?.length && { cut: b.cut }) }), body = pack({ ...p, rings: Remind.rings() });
    if (mine >= 0) {
      if (pack(books[mine]) !== body) await Google.request(`${UP}/${files[mine].id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    } else {
      const { id } = await (await Google.request(FILES, { fields: 'id' }, { method: 'POST', body: JSON.stringify({ name: mineName, parents: ['appDataFolder'], mimeType: 'application/json' }), headers: { 'content-type': 'application/json' } })).json();
      await Google.request(`${UP}/${id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    }
    return soon ? 'soon' : changed;
  }
  // Dates each change when it's made, not when there's next a connection. Otherwise an old change made offline would beat a newer one from elsewhere.
  let looked = '';
  function mark(s, now = Date.now()) {
    if (!Auth.has('sync') || !localStorage.getItem(KEY)) return;
    const look = JSON.stringify([s.items, ...KINDS.map(k => s[k])]);
    if (look === looked) return;
    const p = read(), was = p.book, before = JSON.stringify(KINDS.map(k => p[k]));
    p.book = note(p.book, s.items, now, false, s.gone);
    for (const k of KINDS) if (s[k]) p[k] = note(p[k] || {}, s[k], now, true);
    const ids = Object.keys(p.book), changed = ids.length !== Object.keys(was).length || ids.some(id => p.book[id] !== was[id]);
    try { if (changed || JSON.stringify(KINDS.map(k => p[k])) !== before) write(p); looked = look; } catch {} // the next round tries again
  }
  let queue = Promise.resolve();
  const run = (getState, setState) => queue = queue.catch(() => {}).then(() => navigator.locks ? navigator.locks.request(KEY, () => round(getState, setState)) : round(getState, setState));
  root.Sync = { run, mark };
})(globalThis);
