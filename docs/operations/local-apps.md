# FolioDash Beta and Dev

Two apps can be installed from this machine beside the live one. Each has its own name, also in the title of its window, and its own colors.

| App            | Address                   | Started with      | Color      | What it is                                                 |
| -------------- | ------------------------- | ----------------- | ---------- | ---------------------------------------------------------- |
| FolioDash      | the live site             |                   | Blue       | The released version                                       |
| FolioDash Beta | `http://localhost:1234/`  | `npm run preview` | Muted blue | The finished build, shown to the owner before it is pushed |
| FolioDash Dev  | `http://localhost:12345/` | `npm run dev:app` | Gray       | The source as it is being edited                           |

Each command runs until it is stopped, and the installed app needs it running to show anything new. On a Mac, open the address in Safari and choose File, Add to Dock. Safari takes the name and the icon at that moment.

Every new window of both opens in [demo mode](demo-mode.md). Leaving it holds for that window, reloads included. On Dev the demo opens with market prices on, with the made-up key `123456789` (`config/vite.dev-app.config.ts`); turned off there, they are on again after a reload. A new account and one Google cannot reach start without them.

`config/local-apps.ts` holds the names and colors and draws the icons from the app's own mark. The live site is built from `config/vite.config.ts`, which knows nothing of them.

## The way of a change

1. **Work on Dev.** The change is made and looked at on port 12345, live, on made-up data.
2. **Finish it.** The quick checks of [testing](testing.md) run and are fixed.
3. **Show it on Beta.** `npm run build:beta` puts the finished change on port 1234, so nobody waits for GitHub to see it. The push does not wait for it. A server already running there shows it after a reload.
4. **Push it** to `beta`. The full checks run here and on GitHub at the same time ([testing](testing.md), "Push early, check alongside"). The live site changes only with a release.

No other server is started to look at a change. A port that is already served is used as it is, and never stopped or moved to another number. Both ports show the main folder of the project; work in another worktree is shown once it is there. The audits choose free ports for themselves, and that stays so.

## FolioDash Beta

It is the production build, service worker and Content Security Policy included. It differs from the live site only in its name, its icons and its start in demo mode. Outside demo mode a connected Google account uses the ordinary spreadsheet, so an agent stays in demo mode there. It is built into `dist/beta/web`, so the checks and the published site never read it.

## FolioDash Dev

A change to the source shows by itself. A change of style keeps the screen as it is; most others reload the page, which starts the made-up account again from the beginning.

- **The device:** another port is another origin, so it shares no storage with FolioDash Beta or with the live site.
- **Google:** it is served with the synthetic identity of the [acceptance build](onboarding-acceptance.md), banner included. A connected account uses the spreadsheet `FolioDash SYNTHETIC ACCEPTANCE`, never the ordinary one. The acceptance build uses that same spreadsheet. The origin has to be authorized for the Google client before anyone can sign in there.
- **What it does not prove:** it has no service worker and no Content Security Policy, and its files are not bundled. Offline use, updates, the policy and speed are checked on FolioDash Beta.
