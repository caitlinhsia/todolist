# Turning on Google, one small step at a time

Do this once. After that, anyone you add can connect Classroom, Calendar and syncing in *Settings*. The app works fine until then, so there's no rush.

You can stop after any part and come back. Each one ends with how to tell it worked.

**You need:** a computer, your own Google account (a school one may not be allowed to do this), and your Vercel login.

**Two things to know**
- Google may rename a button. If you can't find something, send a screenshot to Claude and ask.
- In part 4 you get a *client secret*. It's a password. Put it in Vercel and nowhere else: not in a chat, a screenshot or GitHub.

## Part 1. Make a project

1. Open <https://console.cloud.google.com/projectcreate>.
2. Sign in. If it asks you to agree to terms, read them and agree.
3. For the name, type `Just This`.
4. Press **Create**.
5. When it's ready, choose **Just This** in the project menu at the top of the page.

*It worked if* the top of the page says Just This. Check that each time you come back.

You shouldn't need to pay or enter a card. If it asks for one, stop and ask.

## Part 2. Switch on three services

Open each link and press **Enable**.

1. Classroom: <https://console.cloud.google.com/apis/library/classroom.googleapis.com>
2. Calendar: <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com>
3. Drive: <https://console.cloud.google.com/apis/library/drive.googleapis.com>

*It worked if* each page now says **Manage** where it said Enable.

## Part 3. Say who can use it

1. Open <https://console.cloud.google.com/auth/overview> and press **Get started**.
2. App name: `Just This`. Support email: choose yours.
3. Audience: choose **External**.
4. Contact email: yours again.
5. Agree to the policy, then press **Create**.
6. Open **Audience** in the menu on the left.
7. Under **Test users**, press **Add users**. Type your own Google address, and anyone else's who will try it. Save.

*It worked if* your address is in the Test users list. Leave the status as **Testing**.

## Part 4. Get the two keys

Before you start, open Vercel in a second tab (part 5, steps 1 to 3). The secret is only shown once, so it helps to have somewhere to put it.

1. Open <https://console.cloud.google.com/auth/clients> and press **Create client**.
2. Application type: **Web application**. Name: `Just This`.
3. Under **Authorized redirect URIs**, press **Add URI** and paste this exactly:

   ```
   https://tw2dolist.vercel.app/api/auth/callback
   ```

   Leave **Authorized JavaScript origins** empty.
4. Press **Create**.

*It worked if* you see a **Client ID** and a **Client secret**. Leave that window open.

## Part 5. Give the keys to the app

1. Open <https://vercel.com/dashboard> and choose the project behind tw2dolist.vercel.app.
2. Open **Settings**, then **Environment Variables**.
3. Add one with the name `GOOGLE_CLIENT_ID`. Paste the Client ID as its value. Choose **Production** only, then save.
4. Add another with the name `GOOGLE_CLIENT_SECRET`. Paste the Client secret. Choose **Production** only, mark it **Sensitive** or **Secret** if it offers that, then save.
5. Open **Deployments**. On the newest one marked Production, open the **⋯** menu and press **Redeploy**.
6. Wait until it says **Ready**, then close the Google window with the secret in it.

## Part 6. Try it

1. Open <https://tw2dolist.vercel.app>, then *Settings*, the last line there (*Your name, timer, Google…*), then *Google*.
2. Press **Connect** beside Calendar, the easiest one to check, and choose the account you added in part 3.
3. Google may say it hasn't checked this app. That's expected while it's in Testing. This is your own app, so press **Continue**.
4. You land back in the app. Connect Classroom and Sync the same way when you're ready.

*It worked if* the app says **Connected**, and events from the next seven days show under *From Calendar* (or *Calendar events* in *From Classroom*) at the end of *To do*.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| No Google part in Settings | The keys aren't live yet. Check both names in Vercel for typos, then redeploy. |
| `redirect_uri_mismatch` | The address in part 4, step 3 isn't an exact match. Fix it, then wait: Google says changes can take from 5 minutes to a few hours. |
| Access blocked, or `access_denied` | That account isn't in the Test users list (part 3, step 7). |
| Classroom won't connect | A school account may need the school's admin to allow it. Try the others. |
| You lost the secret | Open the client in Google, make a new secret, and replace the one in Vercel. Everyone signs in again. |
| Signed out after a week | Expected in Testing: Google ends each sign-in after 7 days. Press *Sign in again*. |

## Later, not now

Opening it to everyone means moving from Testing to In production, and Google may want to review the app first. That needs a privacy policy page. Leave it until you've used it for a while.
