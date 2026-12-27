// What Classroom, Calendar and Gmail have for today, fetched by this device straight from Google.
// Nothing goes on the to-do list by itself: the person picks.
(root => {
  const KEY = 'just-this-feed', DAY = 864e5, KINDS = ['classroom', 'calendar', 'gmail'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const list = x => Array.isArray(x) ? x : [];
  const web = u => /^https:\/\//.test(u) ? u : '';

  // Each entry: { key, from, title, about, at, allDay, due, link }. `at` is a time in ms, or 0. An event also has `end`: 0 if it doesn't take up the time.
  function assignments(course, work, mine, now) {
    const open = new Set(list(mine).filter(m => ['NEW', 'CREATED', 'RECLAIMED_BY_STUDENT'].includes(m.state)).map(m => m.courseWorkId));
    return list(work).filter(w => open.has(w.id)).map(w => {
      let at = 0;
      if (w.dueDate) {
        const { year, month, day } = w.dueDate, t = w.dueTime;
        at = t ? Date.UTC(year, month - 1, day, t.hours || 0, t.minutes || 0) : new Date(year, month - 1, day, 23, 59).getTime();
      }
      return { key: `classroom-${w.courseId || course.id}-${w.id}`, from: 'classroom', title: w.title || 'Assignment', about: course.name || '', at, allDay: false, due: at ? ymd(new Date(at)) : '', link: web(w.alternateLink), made: Date.parse(w.creationTime) || 0 };
    }).filter(e => (e.at || e.made) > now - 14 * DAY).map(({ made, ...e }) => e);
  }
  function events(items, calendar, now) {
    return list(items).filter(e => e.status !== 'cancelled' && e.start && !list(e.attendees).some(a => a.self && a.responseStatus === 'declined')).map(e => {
      const allDay = !!e.start.date, at = allDay ? new Date(`${e.start.date}T00:00`).getTime() : Date.parse(e.start.dateTime);
      return { key: `calendar-${e.id}`, from: 'calendar', title: e.summary || 'Busy', about: e.location || calendar || '', at, end: (!allDay && e.transparency !== 'transparent' && Date.parse(e.end?.dateTime)) || 0, allDay, due: ymd(new Date(at)), link: web(e.htmlLink) };
    }).filter(e => Number.isFinite(e.at));
  }
  function emails(messages, address) {
    const noise = ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_FORUMS', 'SPAM', 'TRASH'];
    return list(messages).filter(m => !list(m.labelIds).some(l => noise.includes(l))).map(m => {
      const head = n => list(m.payload?.headers).find(h => h.name.toLowerCase() === n)?.value || '';
      return { key: `gmail-${m.id}`, from: 'gmail', title: head('subject') || '(no subject)', about: head('from').replace(/\s*<[^>]*>\s*$/, '').replace(/^"(.*)"$/, '$1') || head('from').replace(/[<>]/g, ''), at: +m.internalDate || 0, allDay: false, due: '', link: `https://mail.google.com/mail/?authuser=${encodeURIComponent(address)}#all/${m.threadId || m.id}` };
    }).slice(0, 10);
  }
  // Soonest first, things without a date last. Emails are newest first.
  const order = (kind, es) => es.sort((a, b) => kind === 'gmail' ? b.at - a.at : (a.at || Infinity) - (b.at || Infinity) || 0);
  // The next thing today with a start time, or null.
  function nextUp(es, now) {
    const end = new Date(now).setHours(24, 0, 0, 0);
    return list(es).filter(e => !e.allDay && e.at > now && e.at < end).sort((a, b) => a.at - b.at)[0] || null;
  }
  // Everything together, soonest first, so one busy service can't crowd out another.
  const blend = feed => Object.values(feed).flat().sort((a, b) => (a.at || Infinity) - (b.at || Infinity) || 0);
  // What there is to pick from, without what's on the list already. `have` holds the addresses of those.
  // Work comes first by when it's due, then what has no date. What's late is last, so it isn't the first thing seen.
  function choices(feed, have, now) {
    const today = new Date(now).setHours(0, 0, 0, 0), late = e => e.at && e.at < today ? 1 : 0;
    const all = blend(feed).filter(e => !(e.link && have.has(e.link)));
    return { work: all.filter(e => e.from !== 'calendar').sort((a, b) => late(a) - late(b) || (late(a) ? b.at - a.at : 0)), events: all.filter(e => e.from === 'calendar') };
  }
  // Where a thing came from, if it's a page of Google's: 'Classroom', 'Calendar' or 'Gmail', or '' for anything else.
  const PLACES = { 'classroom.google.com': 'Classroom', 'calendar.google.com': 'Calendar', 'mail.google.com': 'Gmail' };
  function place(link) {
    if (typeof link !== 'string' || link.length > 600) return '';
    try { const u = new URL(link); return u.protocol !== 'https:' || u.username || u.password || u.port ? '' : u.hostname === 'www.google.com' && u.pathname.startsWith('/calendar/') ? 'Calendar' : Object.hasOwn(PLACES, u.hostname) ? PLACES[u.hostname] : ''; } catch { return ''; }
  }
  // Ready for L.add: one line, with the date and the way back kept separately.
  const toThought = e => ({ text: (e.from === 'gmail' ? `Reply to ${e.about}: ${e.title}` : e.from === 'classroom' && e.about ? `${e.title} (${e.about})` : e.title).replace(/\s+/g, ' ').trim(), due: e.due, ...(place(e.link) && { url: e.link }) });

  const pure = { assignments, events, emails, order, nextUp, blend, choices, place, toThought };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const { Auth } = root;
  const fail = why => Object.assign(new Error(why), { why });
  const blank = () => ({ who: Auth.user()?.id || '', feed: {}, hidden: [], seen: null });
  // Kept on this device so it shows straight away. Another account never sees it.
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && p.who === (Auth.user()?.id || '')) return { ...blank(), ...p }; } catch {} return blank(); };
  const write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };

  async function request(url, params = {}, opts = {}) {
    const u = new URL(url);
    for (const [k, v] of Object.entries(params)) for (const x of [v].flat()) u.searchParams.append(k, x);
    for (let renew = false; ; renew = true) {
      const headers = { ...opts.headers, authorization: `Bearer ${await Auth.token(renew)}` };
      let r;
      try { r = await fetch(u, { ...opts, headers }); } catch { throw fail('offline'); }
      if (r.ok) return r;
      if (r.status === 401 && !renew) continue;
      throw Object.assign(fail(r.status === 403 ? 'blocked' : r.status === 429 ? 'busy' : 'server'), { status: r.status });
    }
  }
  const get = async (url, params) => (await request(url, params)).json();
  async function pages(url, params, field) {
    const all = [];
    let pageToken;
    for (let n = 0; n < 5; n++) {
      const b = await get(url, { ...params, ...(pageToken && { pageToken }) });
      all.push(...list(b[field]));
      if (!(pageToken = b.nextPageToken)) break;
    }
    return all;
  }

  const load = {
    async classroom(now) {
      const api = 'https://classroom.googleapis.com/v1/courses';
      const courses = await pages(api, { studentId: 'me', courseStates: 'ACTIVE' }, 'courses');
      let shut = 0, why;
      const all = (await Promise.all(courses.map(async c => {
        const at = `${api}/${encodeURIComponent(c.id)}/courseWork`;
        const [work, mine] = await Promise.all([pages(at, { pageSize: 100 }, 'courseWork'), pages(`${at}/-/studentSubmissions`, { userId: 'me', pageSize: 100, states: ['NEW', 'CREATED', 'RECLAIMED_BY_STUDENT'] }, 'studentSubmissions')]).catch(e => { if (e.why !== 'blocked') throw e; shut++; why = e; return [[], []]; });
        return assignments(c, work, mine, now);
      }))).flat();
      // One class that keeps its work to itself doesn't hide the others.
      if (shut && shut === courses.length) throw why;
      return all;
    },
    async calendar(now) {
      const api = 'https://www.googleapis.com/calendar/v3', end = new Date(now);
      end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 7);
      // Classroom makes its own calendars, which would show every assignment twice.
      const cals = (await pages(`${api}/users/me/calendarList`, {}, 'items')).filter(c => c.primary || (c.selected && !(Auth.has('classroom') && /classroom\d+@group\.calendar\.google\.com$/.test(c.id))));
      const all = await Promise.all(cals.map(async c => events(await pages(`${api}/calendars/${encodeURIComponent(c.id)}/events`, { timeMin: new Date(now).toISOString(), timeMax: end.toISOString(), singleEvents: true, orderBy: 'startTime', maxResults: 50 }, 'items'), c.primary ? '' : c.summaryOverride || c.summary, now)));
      return [...new Map(all.flat().map(e => [e.key, e])).values()];
    },
    async gmail() {
      const api = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
      const { messages } = await get(api, { labelIds: ['INBOX', 'UNREAD'], maxResults: 25 });
      return emails(await Promise.all(list(messages).map(m => get(`${api}/${m.id}`, { format: 'metadata', metadataHeaders: ['From', 'Subject'] }))), Auth.user()?.email || '');
    }
  };

  // What is known now: { classroom: [...], calendar: [...], gmail: [...] }, only for what is connected.
  function feed() {
    const p = read(), hidden = new Set(p.hidden), now = Date.now(), today = new Date(now).setHours(0, 0, 0, 0);
    return Object.fromEntries(KINDS.filter(Auth.has).map(k => [k, list(p.feed[k]).filter(e => !hidden.has(e.key) && (k !== 'calendar' || e.at >= (e.allDay ? today : now - 36e5) || e.end > now))]));
  }
  // Fetches again. One service failing leaves the others alone and keeps its last results. Returns { classroom: 'blocked' } and so on.
  let busy = null;
  const refresh = () => busy ||= (async () => {
    const problems = {}, fresh = {}, now = Date.now(), who = Auth.user()?.id;
    await Promise.all(KINDS.filter(Auth.has).map(async k => { try { fresh[k] = order(k, await load[k](now)); } catch (e) { problems[k] = e.why || 'server'; } }));
    if (who && who === Auth.user()?.id) { const p = read(); write({ ...p, feed: { ...p.feed, ...fresh }, seen: p.seen || (fresh.classroom ? fresh.classroom.map(e => e.key) : null) }); }
    return problems;
  })().finally(() => { busy = null; });
  // Stops showing an entry, once it has been added or waved away.
  const hide = key => { const p = read(); write({ ...p, hidden: [...p.hidden.filter(k => k !== key), key].slice(-1000) }); };
  const unhide = key => { const p = read(); write({ ...p, hidden: p.hidden.filter(k => k !== key) }); };
  // Which of these haven't been looked at yet. What was there on the day of connecting isn't news.
  const unseen = es => { const { seen } = read(); return seen ? es.filter(e => !seen.includes(e.key)) : []; };
  const see = es => { const p = read(), more = unseen(es).map(e => e.key); if (more.length) write({ ...p, seen: [...p.seen, ...more].slice(-1000) }); };
  // Forgets anything from a service that is no longer connected.
  Auth.onChange(() => {
    if (!Auth.user()) { try { localStorage.removeItem(KEY); } catch {} return; }
    const p = read();
    write({ ...p, feed: Object.fromEntries(Object.entries(p.feed).filter(([k]) => Auth.has(k))) });
  });
  root.Google = { nextUp, choices, place, feed, refresh, hide, unhide, unseen, see, toThought, request };
})(globalThis);
