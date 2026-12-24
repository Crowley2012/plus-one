# Plus One

Do 1 pushup on day 1, 2 on day 2, and so on up to 365 on day 365. That adds up to 66,795.

Plus One is a static site (plain HTML, CSS and JavaScript, no build step) that runs on GitHub Pages. Firebase provides Google and email sign-in and stores each account's progress. Without an account, progress is saved in the browser.

## Turn on sign-in

This is a one-time setup that fits in Firebase's free Spark plan.

1. Go to <https://console.firebase.google.com> and create a project. Analytics isn't needed.
2. **Authentication > Get started > Sign-in method**: enable **Google** and **Email/Password** (leave **Email link** off), and save.
3. **Authentication > Settings > Authorized domains**: add `crowley2012.github.io`.
4. **Firestore Database > Create database**: choose production mode and a nearby location.
5. **Firestore Database > Rules**: replace the contents with [`firestore.rules`](firestore.rules) and publish.
6. **Project settings > Your apps > Web (`</>`)**: register an app, then copy its `firebaseConfig` object into [`js/config.js`](js/config.js) in place of `null`.

The config values, including `apiKey`, are public identifiers and are safe to commit. The security rules and authorized domains protect the data.

## Late days, badges and prestige

- A day finished after it's over counts as done, but it's marked **logged late**.
- **Badges** are worked out from the logs. The streak badges only count days logged on the day. **Achievements** in the header lists them all, with locked ones grayed out.
- Finishing all 365 days unlocks **prestige**: back to day 1 with a new color and a star on the leaderboard.

## The climb, insights and sharing

- **Total pushups** and **Required by day N** sit above the controls and follow the selected day.
- **The climb** counts 40 cm per pushup, all time, against landmarks from a double-decker bus to the edge of space.
- **How it's going** shows the last two weeks, how often each weekday is finished (on time or late), and records.
- The year can be shown as a climb or a calendar. That choice and floor mode's sound setting are remembered per browser.
- **Share your progress** draws an image in the browser. It carries the name you choose and a link to the site. It opens the phone's or computer's own share menu with the image, message and link, or just the message and link if the browser can't share images. Browsers with no share menu get **Copy link** and **Save image** instead. Nothing is uploaded unless you send it.

## Publish

Push to `main`, then in the GitHub repo open **Settings > Pages** and choose **Deploy from a branch**, `main`, `/ (root)`. The site will be at <https://crowley2012.github.io/plus-one/>.

## Develop

```sh
npm start      # http://localhost:8093
npm run stamp  # after changing any js or css, so browsers fetch the new files
npm test       # challenge maths, and that the stamp is current
```

To test sign-in without a real project, run `npx firebase-tools emulators:start --project demo-pushcount` (needs a recent Java) and open `http://localhost:8093/?emulator`.

## Data

Each account has one private document, `users/{uid}`: `{ startDate: "2027-01-01", logs: { "2027-01-01": 1 }, late: { "2027-01-01": true }, years: ["2026-01-01"] }`. `late` lists days filled in after they were over, and `years` holds the start dates of finished years. Both are optional.

Each account also has a `leaderboard/{uid}` summary (name, start date, total, days done, streak, prestige, badges) that any signed-in user can read. Totals are self-reported. After changing `firestore.rules`, publish it again in the Firebase console **before** pushing the site, or saves that use new fields will be rejected.
