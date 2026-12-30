# Demo mode

Demo mode runs the whole app on a made-up Google account, so every screen can be tried or shown to someone without a real account and without showing real figures. It is part of every build, the live site included.

## Using it

- **Start:** Your data, What can I do here, Demo mode, choose what to start with, Start demo mode.
- **Leave:** the Leave demo mode button (Leave demo where it has no room) in the header of every screen.
- **Start again:** the same section, while demo mode is on. The account goes back to how it started.

| Start with                          | What it shows                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| Everything in order                 | A connected account with five years of statements, expenses and checkpoints, its sheet, archive and backups in a folder |
| An older sheet, no folder | A sheet from before the FolioDash folder existed, with a tab for every statement. Organize your data moves, archives and backs it up, and can remove the old tabs |
| Two FolioDash folders               | The choice between two folders                                                                     |
| A new, empty account                | The first sign-in and an empty history                                                             |
| Google cannot be reached            | The saved copy, while every request fails                                                          |

**Market prices** starts off, as it does for everybody, except in [FolioDash Dev](local-apps.md). Any key of eight or more letters or digits turns it on: the made-up prices (`app/demo/demo-prices.ts`) pass through the demo's own statements. The Portfolio offers them until the offer is answered; a no in demo mode is kept for that demo only.

Importing, organizing, correcting, deleting and forgetting the device all work, on the made-up account only. Its history is lost when demo mode ends, starts again or the page is reloaded. A reload stays in demo mode; a new window opens on the person's own data.

## What keeps it apart

The demo is another `Session`, built by `app/demo/demo-account.ts` on an account held in memory (`src/adapters/google/synthetic/`). It is handed:

- a Google that is an object in the page, never the network;
- a device that is a map in memory, never the browser's storage;
- no way to revoke access or to speak to other windows.

The person's own session waits unseen. While demo mode is on it is not checked or renewed, but another window that forgets the device still clears it. A check or renewal that had already begun when demo mode started finishes as usual, on the person's own data.

Shared on purpose: the theme, the sidebar, the hidden amounts and the chart choices. The window remembers one word in session storage, `foliodash.demo-mode.v1`, for a reload.

`app/demo/demo-account.test.ts` fails if any start reaches the network or storage, and `app/browser/demo-mode.test.tsx` runs the app on a device with data of its own and compares everything stored before, during and after.

## What it does not prove

The made-up Google answers the way the app expects Google to. It is the same stand-in the automated tests use, so it shows the app's own behavior and nothing about real Google: quotas, sign-in windows, two devices at once and Drive's delays need a real account.
