// Keeps the list the same on every device, through a hidden folder in the person's own Google Drive that only this app can open.
// Each device writes only its own file and reads everyone's, so two devices can't overwrite each other.
// A book is { id: { at, item } }: when each thing last changed, and what it is now (null once deleted).
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  // The same thing always reads the same, whatever order its parts were saved in, however deep.
  const same = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  const validId = id => /^[\w-]{1,60}$/.test(id) && id !== '__proto__';

  // The app itself put a thing back after its day was over. That's no reason to win over something a person did on another device.
  const eased = (a, b) => {
    const rest = ({ state, carried, mins, pos, ...x }) => same(x);
    return !!a && a.state === 'today' && b.state === 'later' && b.carried === true && rest(a) === rest(b);
  };
  // Writes down what changed on this device since the last look.
  function note(book, items, now, sure, gone = []) {
    const out = { ...book }, here = new Set();
    for (const i of items) {
      here.add(i.id);
      const old = book[i.id];
      if (!old || same(old.item) !== same(i)) out[i.id] = { at: eased(old?.item, i) ? old.at + 1 : Math.max(now, (old?.at || 0) + 1), item: { ...i } };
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
      if (!old || e.at > old.at || (e.at === old.at && same(e.item) > same(old.item))) out[id] = { at: e.at, item: e.item };
    }
    return out;
  }
  // Brings the list up to date with the book. Settings and the running timer stay as they are on this device.
  function apply(s, book, now) {
    const seen = new Set(), items = [];
    const adopt = (id, mine) => {
      const { at, item } = book[id];
      if (!item) return;
      if (mine && same(mine) === same(item)) return void items.push(mine);
      // Picked for a day that is over: offered again, like any leftover.
      items.push(item.state === 'today' && L.dayOf(at) !== L.dayOf(now) ? { ...item, state: 'later', carried: true } : { ...item });
    };
    for (const i of s.items) { seen.add(i.id); if (book[i.id]) adopt(i.id, i); else items.push(i); }
    for (const id in book) if (!seen.has(id)) adopt(id);
    const next = L.clean({ ...s, items }, now);
    for (const i of L.inState(next, 'today').slice(L.MAX_TODAY)) { i.state = 'later'; i.carried = true; }
    return next;
  }
  // One round: mine, plus everyone else's.
  function combine(s, book, others, now) {
    const all = others.reduce(merge, note(book, s.items, now, false, s.gone)), state = apply(s, all, now);
    return { state, book: note(all, state.items, now) };
  }

  // Routines have a book of their own, so a version of the app from before they existed can't mistake them for to-dos.
  // No list at all means this device has never had any, or lost them: nothing was deleted. An empty list means they were.
  function routines(s, book, others, now) {
    const mine = s.routines, all = others.reduce(merge, mine ? note(book, mine, now, true) : book);
    const ids = new Set([...(mine || []).map(r => r.id), ...Object.keys(all)]), list = [...ids].filter(id => all[id]?.item).map(id => all[id].item);
    if (!mine && !list.length) return { state: s, book: all };
    const state = L.clean({ ...s, routines: list }, now);
    return { state, book: note(all, state.routines, now, true) };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { note, merge, apply, combine, routines }; return; }

  const { Auth, Google } = root;
  const KEY = 'just-this-sync', FILES = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && p.who === Auth.user()?.id) return p; } catch {} return { who: Auth.user()?.id, device: crypto.randomUUID(), book: {} }; };

  // getState returns the list as it is now; setState is called only if another device changed something.
  async function round(getState, setState) {
    if (!Auth.has('sync')) return false;
    const who = Auth.user().id;
    let p = read();
    localStorage.setItem(KEY, JSON.stringify(p)); // fixes this device's name before anything is sent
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
    const s = getState(), saw = x => JSON.stringify([x.items, x.routines]), before = saw(s), old = read(), now = Date.now();
    const mid = combine(s, old.book, books.map(b => b.book), now), out = routines(mid.state, old.routines || {}, books.map(b => b.routines), now);
    p = { ...p, book: mid.book, ...(Object.keys(out.book).length && { routines: out.book }) };
    localStorage.setItem(KEY, JSON.stringify(p));
    const changed = saw(out.state) !== before;
    if (changed) setState(out.state);
    const mine = files.findIndex(f => f.name === mineName), pack = b => JSON.stringify({ v: 1, book: b.book, ...(b.routines && { routines: b.routines }) }), body = pack(p);
    if (mine >= 0) {
      if (pack(books[mine]) !== body) await Google.request(`${UP}/${files[mine].id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    } else {
      const { id } = await (await Google.request(FILES, { fields: 'id' }, { method: 'POST', body: JSON.stringify({ name: mineName, parents: ['appDataFolder'], mimeType: 'application/json' }), headers: { 'content-type': 'application/json' } })).json();
      await Google.request(`${UP}/${id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    }
    return changed;
  }
  // Dates each change when it's made, not when there's next a connection. Otherwise an old change made offline would beat a newer one from elsewhere.
  function mark(s) {
    if (!Auth.has('sync') || !localStorage.getItem(KEY)) return;
    const p = read(), now = Date.now(), before = JSON.stringify(p);
    p.book = note(p.book, s.items, now, false, s.gone);
    if (s.routines) p.routines = note(p.routines || {}, s.routines, now, true);
    const after = JSON.stringify(p);
    if (after !== before) try { localStorage.setItem(KEY, after); } catch {} // the next round tries again
  }
  let queue = Promise.resolve();
  const run = (getState, setState) => queue = queue.catch(() => {}).then(() => navigator.locks ? navigator.locks.request(KEY, () => round(getState, setState)) : round(getState, setState));
  root.Sync = { run, mark };
})(globalThis);
