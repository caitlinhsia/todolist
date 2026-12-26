# Just This

A to-do list for people with inattentive ADHD. It shows you one thing at a time.

## How it works

There are five tabs.

- **To do.** Type one thing at a time. Dates, times, priorities and repeats can go in the same line (*math homework tmr*, *gym every tue*, *essay fri 3pm p1*) or be picked from the menus that appear. The list is grouped by date, priority or topic. Tap something to change it, the circle to finish it, or the arrow to work on it.
  *Routines* are short lists done the same way each time (*Morning*, *Before bed*). They show one step at a time, with a countdown if the step has one. Stop halfway and it waits until the end of the day.
- **Timer.** Pick something from your list or write a new one, press Start and watch the countdown. The bars disappear until you pause or finish. When time's up you can finish, carry on, or take a short break that calls you back.
- **Home.** The next thing with a Start button, the rest of today, your week (tap a day to see it or add to it), and your map.
- **Map.** Mind maps, as many as you like, side by side or overlapping. Tap a bubble to add, rename or delete, and drag it to move it.
- **Done.** What you've finished, with a small picture of the last seven days: a dot for each thing, a bar for the minutes focused. No streaks, and an empty day is just quiet. Anything can be put back.

## Choices worth keeping

| Problem | What the app does |
| --- | --- |
| Long lists are overwhelming | The *Timer* shows one task large, with one main button. The rest is behind *More*. In the list, long groups show their first few, and the edit sheet shows only the basics until you open *More*. |
| Starting is the hard part | *Break it down* turns a task into small steps, and the timer shows only the current one. *I'm stuck* offers a way in for each other reason. |
| Time is hard to feel | A round dial with the time in the middle: sixty fine marks around it fade one by one, with the time it ends underneath, for any length from 1 to 180. Behind it the sun sets, rain falls on a koi pond, or the clouds thin over the mountains. *Settings* switches between them or holds them still. Each has a quiet sound (waves, raindrops, a breeze) that plays with the timer and can be muted. |
| One reminder is easy to swipe away | It checks in again 10 and 25 minutes later, until the thing is started. Then it stops. |
| Out of sight, out of mind | The *Mini player* stays on top of other apps with the scene, the time and the task. It opens when you press Start (Chrome and Edge on a computer). |
| Distracting thoughts mid-task | Park them in the box without leaving the timer. |
| Forgetting where you were | Stopping asks where you got to and shows it next time. |
| Dropping the app after a bad week | No streaks and no overdue pile. Each day starts clean, with leftovers offered first. Things untouched for a month fold away. |

## Reminders

A reminder reaches you when the app is closed. Repeating ones (daily, and *Remind me to work*) are a chain of single QStash messages, each booking the next, because the free plan allows only 10 schedules.

There are five kinds: work reminders every so often between chosen hours, on a single thought (with follow-ups if it isn't started), when a timer ends, an optional check halfway through a timer, and an optional daily one. The last two are in *Settings*, along with how blunt the check-ins are. On iPhone and iPad the app has to be on the Home Screen first.

**Set up once:** in Vercel, add **Upstash QStash** from the Marketplace, connect it to this project, and redeploy. That provides `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY`. Nothing else is needed.

*Plan my day* (`dayplan.js`) picks up to three things with a rough length each. `planDay()` in `logic.js` makes them today's, without touching their dates, and the plan is gone the next day.

To-dos can be put in any order: `arrange.js` works out where something was dropped, and `put()` in `logic.js` decides what that means. Only what was moved gets a `pos`; everything else keeps sorting itself. Dropping one of a repeat on another day moves just that one (`base` remembers the day it was due).

`remind.js` asks `api/remind` to schedule a push, QStash calls `api/send` at that time, and `sw.js` shows the notification. The server gets a time, a random key and the browser's push address. The words stay on the device.

`sw.js` keeps one complete copy of the app and opens the newest version if it arrives within 2.5 seconds, or the saved copy if not. A new file only needs to be named in `index.html`. Fonts, pictures and icons also need to be in its `FILES` list to work offline.

## Run it

Open `index.html` in a browser. There is nothing to build. Reminders need the hosted version. To install it on a phone or use it offline, host the folder on any static host over https.

Data is saved in the browser on that device. *Settings* can copy a backup and restore it.

Tests: `node --test`

The rules are in `logic.js`, the screens in `app.js`, the small window in `float.js`, the little sounds in `sounds.js`. The Impeccable design skill is in `.claude/skills` (Apache 2.0). The scenes are drawn in `scene.js`. The fonts (Shippori Mincho, Klee One, Kaisei Opti) are under the SIL Open Font License (`fonts/LICENSE`). Google sign-in is optional; `GOOGLE.md` has its set-up.
