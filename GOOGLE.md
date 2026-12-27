# Google sign-in, Classroom, Calendar, Gmail and sync

All optional, each connected on its own. The app works without any of it.

| Connect | What it can see | Where it goes |
| --- | --- | --- |
| Sign-in | Name and email address | An encrypted cookie |
| `classroom` | Classes, assignments, hand-in status, grades (grades aren't used) | This device |
| `calendar` | Events for the next 7 days | This device |
| `gmail` (off for now) | Sender, subject and labels, never the message | This device |
| `sync` | A hidden folder only this app can open | The person's own Google Drive |

## What someone sees

- Before connecting: nothing, except a *Google* group folded away at the end of *Settings*. Each service is connected on its own.
- After: one folded line at the end of *To do*, *From Classroom*, with a count only when something is new since it was last opened. Inside, five at a time: soonest first, late work last (`Google.choices`). Calendar events wait behind their own button. *Add* and *Hide* can both be undone, and work that's already on the list isn't offered.
- A long assignment with a number in its name can be spread over its days as soon as it's added (`offer` in `logic.js`).
- When the sign-in runs out: one plain line on *To do*. What was fetched last stays.
- When Google can't be reached: the last results stay, with a line saying so inside the fold. The reason is beside the service in *Settings*. A class that keeps its work private doesn't hide the others.

The browser reads from Google directly. The server only swaps sign-in keys and has no database.

## Set up once

`GOOGLE-SETUP.md` has this in small steps. In short:

In Google Cloud: create a project; enable the Classroom, Calendar and Drive APIs; set up the consent screen as External and add each person as a test user; create an OAuth client of type *Web application* with the redirect address `https://tw2dolist.vercel.app/api/auth/callback`.

In Vercel: add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as environment variables, then redeploy. While the consent screen's publishing status is *Testing*, Google ends each sign-in after 7 days. `Auth.expired()` turns true, and `Auth.signIn()` reconnects the same services. Moving it to *In production* lifts that limit, but Google may require its review first.

Changing the secret signs everyone out. Never commit it.

## Gmail is held back

Google's review for email is the strictest, so the public app launches without it. Show only what is in `Auth.offered`. The server refuses to ask for Gmail unless `GOOGLE_GMAIL=on`, which is meant for a private test copy with its own Google Cloud project and the Gmail API enabled.

## How it's wired in

Already done in `app.js`. `auth.js`, `google.js` and `sync.js` load in that order, after `logic.js`. Nothing about Google shows until the server has its keys.

- `Auth.start()` once on opening. `Auth.result` is `ok`, `partly`, `cancelled`, `blocked`, `setup`, `error` or null after returning from Google.
- `Auth.available()` is false until the server has its Google keys. Until then, don't show anything about Google.
- `Auth.user()` is `{ name, email, id }` or null. `Auth.has('calendar')`, `Auth.expired()`, `Auth.onChange(f)`.
- `Auth.signIn()`, `Auth.connect('classroom', 'calendar', 'sync')`, `Auth.disconnect('calendar')`, `Auth.signOut()`, `Auth.signOut({ everywhere: true })`.
- `Google.feed()` is `{ classroom: [], calendar: [] }` for whatever is connected, saved from last time. `await Google.refresh()` updates it and returns problems, such as `{ classroom: 'blocked' }`.
- Entries are `{ key, from, title, about, at, allDay, due, link }`. Escape them like any other text. To add one: `take` in `app.js`, which uses `Google.toThought(e)`.
- An added entry keeps its link as `url`, shown as *Open in Classroom* (or Calendar). `Google.place(url)` allows only Google's own pages, and is checked each time a link is shown.
- To-dos, routines, sticky notes and notes all sync. If the same note is edited on two devices, the later edit is kept whole.
- `Sync.run(() => s, next => { s = next; save(); render(); })` on opening, on return to the app, and shortly after each save. Clear the undo state when it changes something, and don't redraw while someone is typing.

If two or more synced things all vanish between syncs, that is treated as a lost save and they come back.
