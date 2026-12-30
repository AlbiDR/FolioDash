# Installable app (PWA and WebAPK)

How FolioDash installs as an app and works offline: the manifest, icons, service worker and update flow, the phone layout, and what has and has not been checked on real devices.

Status: **Built and checked in desktop Chrome (2026-11-02) and by synthetic local mobile checks. Not yet checked on an Android phone or on iOS.**

## What exists

| Piece                          | Where                                                                   | Purpose                                                                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web app manifest               | `src/interfaces/web/public/manifest.webmanifest`                        | Name, `standalone` display, theme colours, icons and two shortcuts (Import, Your data). `start_url`, `scope` and `id` are `./`, so it works under the GitHub Pages sub-folder                                                   |
| Icons                          | `src/interfaces/web/public/icons/`                                      | 192 and 512 pixel icons with separate opaque maskable versions (Android shapes them), a 180 pixel Apple touch icon, a 48 pixel PNG fallback and an SVG for the tab. Regenerate the PNGs with `node scripts/artifacts/icons.ts`  |
| Service worker                 | `src/interfaces/web/service-worker/`                                    | Keeps the app's own files so it opens instantly and works offline. Rules in `cache-policy.ts`, worker in `sw.ts`                                                                                                                |
| Build step                     | `config/pwa.ts`                                                         | After the build, bundles the worker with the files to save, the digest of each and a fingerprint of the whole site. An unchanged site keeps the saved copy. See [What is saved for offline use](#what-is-saved-for-offline-use) |
| Registration and update notice | `src/interfaces/web/app/platform/service-worker.ts`, `use-app-update.ts` | Registers the worker and shows "A new version of FolioDash is ready. Reload to update"                                                                                                                                          |
| Check                          | `scripts/verify/output/pwa.ts`, run by `npm run verify` after the build | Manifest fields, icon files and sizes, a maskable icon, every built file in one of the two offline lists, a worker that holds the digest of every file it saves, and the page's manifest and icon links                         |

## What is saved for offline use

`config/pwa.ts` has two lists, and every built file is in exactly one of them:

- **`OFFLINE_FILES`**: the page, its scripts and stylesheets, the font, the icons the page and the installed app show (192 pixels and smaller), the manifest and the privacy page. The worker saves these.
- **`ONLINE_ONLY_FILES`**: the banner of link previews, both 512 pixel icons, the font's license, `sitemap.xml`, `llms.txt` and Google's verification page. They are published and never saved: a link preview, a search engine or the installation asks for them, each with a connection. The 512 pixel icons are read while the app is being installed, and the system then keeps its own copy.

`verify:pwa` fails for a file in neither list or in both, for an entry that names nothing, and for an online-only file that the page, the privacy page, a script or a stylesheet names. The social tags of the page and the icons of the manifest are the exceptions.

The worker saves files while it installs. A file it did not save is fetched and shown, and not kept, so nothing unproven enters the saved copy. The fingerprint still covers every built file, so a new banner also makes a new version.

### How a version is collected

The build gives the worker the first 96 bits of the SHA-256 of every saved file. For each file except the page, the worker takes the first of these whose bytes match:

1. the copy the version in control saved;
2. the browser's ordinary answer, which on a first visit is what the page has just downloaded;
3. the network, with `cache: "reload"`.

The build's label (commit and minute) is a tag in the page, not part of a script. A release that changes no script therefore downloads none, and always a new page. An app opened from a page without the tag calls its build "unknown" and reports no update.

The page is always asked of the network, must name only files of its own version (`shellFilesMissing`) and must match its digest too. A page that names the same files can still carry another version's label.

When the network's own answer does not match, the new version is not saved: the version in control stays and the next check tries again, as for a file that is missing. This happens while a deployment has reached only part of the host, or when something in between answers for it, such as the sign-in page of a public network. Accepting the answer, as before 2026-12-26, could save a mixture of two versions. The cost: on a network that alters every file, the app stays on its last good version.

A version that takes over deletes all but the five versions replaced last, and a later version may be downloading at that moment. That one opens its saved copy only once every file is collected, and counts its files by the copy's name after saving them: if they are gone, it does not install and the next check tries again. If the takeover falls between that count and the end of the installation, the version in control finds one of its files missing the next time the app asks for it, and saves all of them again, each proven by its digest. It tries once each time the worker starts, and keeps nothing if the host already has a newer release.

`npm run audit:app-update` checks this in Chrome and Playwright WebKit, against a local server that lets answers be kept for ten minutes like GitHub Pages: opening offline after the first visit and after each update, only changed files downloaded, a half deployed version refused, an ordinary reload after a release opening the new version, a window left open keeping its own files, a stale answer of the browser not saved, the new version named once after the update and in Your data, and a broken saved version replaced by itself.

The audit asks for the new version while its page is at rest, and reloads only once the new worker itself is in control. Until 2026-12-30 it did neither, and the reload sometimes hung for 30 seconds on GitHub. The app was not at fault. Chrome stops a replaced worker in the middle of an answer only while a debugger is attached, as Playwright always is and as DevTools are when open. The app loads its other screens 1.5 seconds after it opens, and on a slow machine those requests met that moment. Reproduced in Chrome 159 with the audit's old steps on slowed cores. With requests aimed at that moment, 3 of 9 reloads hung with Playwright attached and 0 of 170 without.

## Privacy and safety rules

- The worker handles only the app's own files, fetched with GET, from inside its own folder. Google's APIs and sign-in are never intercepted or stored, so no statement, ledger or token reaches a cache (tested in `cache-policy.test.ts`).
- An open page keeps the version it started with until it reloads, so it is never swapped during an import or a save. The new version answers only page loads that come after it.
- The saved copy of the ledger on the device is unchanged: it is still the separate, validated device copy (FD-018), not part of this cache.

README screenshots are generated separately in `dist/readme/` and added only to the Pages staging tree under `readme/`, after application/PWA verification. They are not inputs to `dist/web/`, its build fingerprint or its precache list. Viewing the README on GitHub does not use the FolioDash worker. When a FolioDash window asks for one, the worker passes it on and does not keep it. [GitHub Actions](github-actions.md#automatic-readme-screenshots) owns capture and release assembly.

## What Chrome needs for an installable app and a WebAPK

HTTPS (GitHub Pages gives it), a manifest with a name, a `start_url`, a `standalone` display and 192 and 512 pixel icons, and a service worker. When all hold, Chrome on Android offers "Install app" and builds a WebAPK, which shows as a real app with its own icon. No Play Store listing or Digital Asset Links file is needed for that; those are only for a Trusted Web Activity published to the store.

## Caveats

- The OAuth origin is unchanged: an installed app runs on the same `https://albidr.github.io` origin, so no new authorised origin is needed.
- Because the app shell is cached, a visitor sees a new deployment only after the new worker has installed and they reload. The notice makes that visible.

## How a new version takes over

A new version takes over as soon as it is saved whole, and never waits for a reload. Open windows are not changed: each keeps running the version it opened with, and the worker keeps the files of the five versions replaced last for them, since the host drops them at each release. The next reload, or the next window, opens the new version.

Until 2026-12-29 the new version waited. A reload then ended the old window, which let the waiting version take over between the page and its scripts: it deleted the old files, the host no longer had them, and the page stayed empty until it was loaded again. It happened on every reload after a release in Playwright WebKit. In Chrome it happened too, once the browser's own ten-minute copies had expired.

Two guards cover a page caught in the short moment of the takeover:

- The worker answers a request for the script a replaced version starts with by loading the page again. Only a page that is just opening asks for that script, so nothing is lost. Parts a replaced version loads later are given as they were.
- The page loads itself again when its own script does not arrive, at most once in ten seconds (the inline script in `index.html`). This also covers a page that the browser has left without a worker.

## Update recovery

A blank installed app after an update was fixed on 2026-11-28. The failure, reported on a Safari web app on macOS ("Add to Dock"), left the installed copy blank after an update, and only wiping the site's data recovered it. Cause: the worker saved the new version's files with the browser's default fetch, which may answer from the browser's own HTTP cache, and GitHub Pages lets pages be cached for ten minutes (`cache-control: max-age=600`). The new version could therefore be saved with the previous deployment's `index.html`, which names script files that the new deployment no longer has. The worker answers saved files first, so every reload showed the same blank page; the page's code never ran, so it could not ask for a fix.

Reproduced in Playwright WebKit with a persistent profile, a local server that mimics Pages (ten-minute caching, old files removed on deploy), and two real builds: without the fix the app is blank on every reload; with it, the app shows the new version at once.

- The worker fetches the page with `cache: "reload"`, accepts any other file only by its digest (since 2026-12-26, before that every file was fetched with `reload`), and refuses to install (the working version stays in control and the next check retries) when the page it fetched names a file that is not in its list (`shellFilesMissing`).
- For copies already stuck: when a new worker installs and the version in control saved a page it cannot load, it takes over by itself and reloads the blank windows. Nothing is lost because nothing is showing. The windows of a healthy version are never reloaded by the worker. Until 2026-12-26 the worker waited for those reloads while it took over, and a reload is answered only once the takeover has ended, so in Chrome and Playwright WebKit such a window stayed blank; it no longer waits. If a blank window is open when the fixed version first reaches a device, it recovers on its own within a few seconds; if it does not, quitting the app (Cmd+Q) and reopening it opens the fixed version, with no site-data wipe.
- Not checked: a real Safari web app install (Playwright WebKit shares the engine, not the web-app shell and its storage partition), and the fixed version on the live site.

## Mobile interface

The phone layout uses a bottom navigation bar with reserved content space and safe-area padding. The viewport opts into edge-to-edge rendering and asks supporting Android browsers to resize content for the keyboard. Actual keyboard and system gesture behaviour still needs a physical-device check.

- Header titles wrap, privacy remains a labelled 48px control, and chart ranges occupy their own full-width row.
- Dashboard period results use two columns where space permits and one on narrow phones. Holdings become named summaries with value and gain, linking to each fund; the desktop table is retained at larger widths.
- Month by month opens with a statement selector and per-month portfolio/fund summaries on phones. Complete matrices remain available in an expandable, independently scrollable comparison section, expanded initially on larger screens.
- Line charts measure their containers with a cleaned-up ResizeObserver, draw at the actual width, reduce date tick density and keep a 240px drawing height on narrow screens. A labelled date slider provides an alternative to scrubbing the plot and works with keyboard controls. Resizing changes presentation, never observations or financial bounds.
- Forms use full-width inputs, 16px input text, larger action/choice targets and scroll clearance above navigation. Wide review tables scroll within their own boundaries.
- Route changes update the page title, return to the top and move focus to the main landmark. A skip link is available for keyboard navigation. Reduced motion follows the existing global preference.

Local verification uses synthetic demo portfolios in headless desktop Chrome with touch emulation and several viewport sizes. This verifies layout and browser interactions; it does not establish physical Android/WebAPK, iOS, Google OAuth, or live-save behaviour. Before accepting an Android release, check an installed copy with the on-screen keyboard open, gesture navigation, larger system text, file selection and Google sign-in.

Local mobile checks (synthetic demo portfolios, headless desktop Chrome with touch emulation, first run 2026-11-03):

| Check                                                                                                                                              | Result                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Portfolio, months, single import, history import and Your data at 320, 390, 430, 844 and 1440 CSS pixels, with the twelve-fund synthetic portfolio | PASS: no page-level horizontal overflow; wide tables retain their own scroll area                               |
| Visible buttons, navigation, segmented links, selects and non-choice inputs at phone widths                                                        | PASS: measured heights at least 48 CSS pixels                                                                   |
| Line chart after resize                                                                                                                            | PASS: drawing width follows container, height at least 240px on phones; observations remain rendered            |
| Month selection and chart date slider                                                                                                              | PASS: selection updates the displayed month/date; individual fund navigation renders its chart                  |
| Import at 390 by 450 CSS pixels                                                                                                                    | PASS: no page overflow and navigation remains within the viewport; a short viewport is not a real-keyboard test |
| Portfolio, months, import and Your data with root text doubled at 390px                                                                            | PASS: no page-level horizontal overflow; actual Android font scaling remains NOT RUN                            |

The prior manual-entry interaction checks (draft preservation, remove/undo, review/backtracking and cash-answer retention) are rerun after the mobile styles. Financial and chart geometry coverage is part of `npm run verify`; viewport checks are local browser evidence, not part of that CI command.

## Icons, theme and launch colours

The icon generator owns both SVG and PNG artwork. `node scripts/artifacts/icons.ts --check`, included in `verify:pwa`, checks committed SVG bytes, PNG content (including chunk checksums and decompressed pixel rows) and the mark embedded in the social banner's SVG, and rejects letters outside the maskable safe circle (radius 40% of the canvas; the letters reach 199.5 of 204.8 pixels, and the full-bleed tile, grid, shadow and halo are meant to be cropped). Maskable icons fill the whole square with an opaque background; ordinary icons retain rounded transparent edges. Separate purposes prevent Android from treating the rounded tile as adaptive artwork. Both 192 and 512 pixel maskable sizes are available; the PNG favicon supplies a raster fallback for browser surfaces. The artwork is the FD monogram on a bento ground of FD-024. One scene in `scripts/artifacts/icon-mark.ts` is drawn as SVG text and, by the small rasteriser in `scripts/artifacts/icon-raster.ts`, into every PNG (drawn once at 1024 pixels per tile shape and reduced by area averaging, in plain arithmetic so Node versions agree); `tests/scripts/artifacts/icon-raster.test.ts`, run by `verify:pwa`, covers the rasteriser and the mark. Generation takes about a second. The social banner embeds the same mark between the `mark:start` and `mark:end` comments of `preview.svg` (the generator rewrites that block, so do not edit it by hand), and its PNG is rendered from its SVG in headless Chrome (`--window-size=1200,630`); that PNG is not byte-checked.

The document has one unqualified `theme-color` tag. Before rendering the app, `system-theme.ts` reads the current CSS background token and updates that tag; it repeats on system colour-scheme changes and when the document resumes. The listener is removed during development hot replacement. CSS tokens remain the authority for light/dark runtime colours. The static HTML fallback is the light color at the top of the page (`--page-top`). Android/browser support determines which system bars follow the tag; the site cannot guarantee native navigation-bar or launcher styling.

The manifest deliberately keeps a stable dark launch background and theme (`#0a0d13`). Android generates its launch screen from the installed manifest before application CSS or JavaScript runs, so a light-mode launch can transition from this dark splash to the light app. Runtime theme updates do not promise a dynamically themed native splash. Android themed/monochrome launcher icons are not claimed by these full-colour maskable assets.

References: [maskable safe circle](https://web.dev/articles/maskable-icon), [manifest launch-screen colours](https://web.dev/learn/pwa/web-app-manifest), [Chrome manifest update lifecycle](https://web.dev/articles/manifest-updates).

### Device acceptance (NOT RUN)

On a physical Android device, record the Android, Chrome and launcher versions and check:

1. Fresh installation from the intended HTTPS origin and sub-folder: standalone launch, app-drawer identity, circle and rounded-square launcher masks, and launch artwork without cropping or an extra inset tile.
2. Cold launch in light and dark modes: stable dark splash, then the matching app surface and browser-controlled bars. Toggle the system theme while open and while backgrounded, then resume.
3. Update an existing installation: allow the service-worker update and reload, then allow Chrome's separate WebAPK update lifecycle. A refreshed page alone does not prove that the installed launcher icon or splash has updated. Chrome can delay package updates; a separate clean installation can distinguish new artwork from cached installed metadata without removing the user's existing device copy.
4. Offline relaunch and update with an unsaved import: shell still opens and updating requires the existing explicit reload action. Google sign-in and real financial saves remain separate acceptance checks.

PNG verification compares all non-image chunks and decompressed image rows while validating every chunk checksum, because compressed bytes differ across platforms (a Pages failure on 2026-11-04 exposed a platform-dependent byte comparison). Different compression is accepted; changed pixels, damaged checksums and truncated files are regression-tested by `verify:pwa`. CI on Linux remains the confirmation of the platform diagnosis.

## Evidence and open items

| Area            | Checked                                                                                                                                                                              | Not checked                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Files and build | The files and the build (`npm run verify`); in a clean desktop Chrome the worker installs, takes control, saves the app, and with the server stopped the app still opens and renders | The update notice on a live deployment                                                                                                                                                                 |
| Install         | Manifest sizes and purposes, asset reproducibility, safe-circle geometry, theme event handling and the production build (automated)                                                  | The install prompt and WebAPK on a real Android phone; physical-device appearance or a successful WebAPK refresh; how the app looks on an iPhone home screen (Safari only offers "Add to Home Screen") |
| Sign-in         | None from inside an installed app window                                                                                                                                             | Google sign-in from inside an installed app window (the pop-up flow may behave differently there)                                                                                                      |
| Update recovery | Playwright WebKit with a real-build and Pages-mimicking server; since 2026-12-26 `npm run audit:app-update`, in Chrome and Playwright WebKit                                         | A real Safari web app install; the fixed version on the live site                                                                                                                                      |
| Phone layout    | Synthetic mobile checks above                                                                                                                                                        | Physical Android/WebAPK, iOS, Google OAuth and live-save behaviour; on-screen keyboard, gesture navigation, larger system text and file selection on a device                                          |
