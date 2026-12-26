// Keeps the list the same on every device, through a hidden folder in the person's own Google Drive that only this app can open.
// Each device writes only its own file and reads everyone's, so two devices can't overwrite each other.
// A book is { id: { at, item } }: when each thing last changed, and what it is now (null once deleted).
(root => {
  const L = typeof module !== 'undefined' && module.exports ? require('./logic.js') : root.Logic;
  // The same thing always reads the same, whatever order its parts were saved in, however deep.
  const same = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  const validId = id => /^[\w-]{1,60}$/.test(id) && id !== '__proto__';

  // Writes down what changed on this device since the last look.
  function note(book, items, now) {
    const out = { ...book }, here = new Set();
    for (const i of items) {
      here.add(i.id);
      const old = book[i.id];
      if (!old || same(old.item) !== same(i)) out[i.id] = { at: Math.max(now, (old?.at || 0) + 1), item: { ...i } };
    }
    // If everything known has vanished at once, the save was lost, not cleared by hand. Bringing things back is the safer mistake.
    const known = Object.keys(book).filter(id => book[id].item);
    if (known.length > 1 && !known.some(id => here.has(id))) return out;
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
    const all = others.reduce(merge, note(book, s.items, now)), state = apply(s, all, now);
    return { state, book: note(all, state.items, now) };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { note, merge, apply, combine }; return; }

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
    const books = await Promise.all(files.map(async f => { const b = await (await Google.request(`${FILES}/${f.id}`, { alt: 'media' })).json().catch(() => null); return b?.v === 1 ? b.book : {}; }));
    if (Auth.user()?.id !== who || !Auth.has('sync')) return false;
    // From here to setState nothing waits, so anything typed in the meantime is included.
    const s = getState(), before = JSON.stringify(s.items), out = combine(s, read().book, books, Date.now());
    p = { ...p, book: out.book };
    localStorage.setItem(KEY, JSON.stringify(p));
    const changed = JSON.stringify(out.state.items) !== before;
    if (changed) setState(out.state);
    const mine = files.findIndex(f => f.name === mineName), body = JSON.stringify({ v: 1, book: p.book });
    if (mine >= 0) {
      if (JSON.stringify({ v: 1, book: books[mine] }) !== body) await Google.request(`${UP}/${files[mine].id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    } else {
      const { id } = await (await Google.request(FILES, { fields: 'id' }, { method: 'POST', body: JSON.stringify({ name: mineName, parents: ['appDataFolder'], mimeType: 'application/json' }), headers: { 'content-type': 'application/json' } })).json();
      await Google.request(`${UP}/${id}`, { uploadType: 'media' }, { method: 'PATCH', body, headers: { 'content-type': 'application/json' } });
    }
    return changed;
  }
  let queue = Promise.resolve();
  const run = (getState, setState) => queue = queue.catch(() => {}).then(() => navigator.locks ? navigator.locks.request(KEY, () => round(getState, setState)) : round(getState, setState));
  root.Sync = { run };
})(globalThis);
