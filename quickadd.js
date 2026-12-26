// Getting in from outside the app: something shared from another app, the shortcuts on the icon, and links to bookmark.
//   ./?add            the add box, ready to type        ./#add=buy milk   the same, with words in it
//   ./?timer          the Timer                         ./?today          the list
// What's shared from another app comes through sw.js as ./#share-title=…&share-text=…&share-url=…
// Words go after the #, because browsers never send that part to the server.
// Nothing is ever added or started by a link: it only puts words in the box, for the person to keep or change.
(root => {
  const MOST = 500, KEYS = ['share-title', 'share-text', 'share-url', 'add'];
  // Whatever arrives becomes one plain line. The control and direction marks taken out could hide what it really says.
  const line = x => String(x || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  // What an address asks for: { to, text }, or null. A link from a notification or from Google always comes first.
  function read(search, hash = '') {
    const q = new URLSearchParams(search), h = new URLSearchParams(hash.replace(/^#/, ''));
    if (q.has('r') || q.has('google')) return null;
    const parts = [];
    // Apps differ: the link may come by itself or inside the text, and the title is often said twice.
    for (const x of KEYS.map(k => line(h.get(k)))) if (x && !parts.some(p => p.includes(x))) { for (let k = parts.length; k--;) if (x.includes(parts[k])) parts.splice(k, 1); parts.push(x); }
    const text = [...parts.join(' ')].slice(0, MOST).join('').trim();
    if (q.has('add') || KEYS.some(k => h.has(k))) return { to: 'add', text };
    return q.has('timer') ? { to: 'timer', text: '' } : q.has('today') ? { to: 'today', text: '' } : null;
  }
  // Something half typed is kept, with the new words after it.
  const join = (draft, text) => !text || draft.includes(text) ? draft : draft.trim() ? `${draft.trim()} ${text}` : text;
  const api = { read, join };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuickAdd = api;
})(globalThis);
