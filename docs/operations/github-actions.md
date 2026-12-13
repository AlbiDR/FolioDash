# GitHub Actions system

This document describes the project's one GitHub Actions workflow: its jobs, audit lanes, checked artifacts, trigger and permission contract, cancellation, release and maintenance, with the limits of what has been observed. [Repository configuration](repository-configuration.md) owns variables, secrets, environment settings and the historical release gate. [CleanStack](../architecture/cleanstack.md) and the [web quality contract](web-quality.md) retain architecture and acceptance authority.

Status: **Implemented and in use as one workflow, `check-and-release.yml`; the evidence is configuration validity and recorded runs, and pull-request and fork runs, scheduled runs and cancellation races are not yet recorded as observed ([Evidence and remaining limits](#evidence-and-remaining-limits)).**

## Purpose

One workflow, `check-and-release.yml` (display name `Check and release`), does the three jobs of the Actions system. It has existed since 2026-12-09; it was named `CI` (`ci.yml`) for its first three runs that day and was then renamed. It does three things:

1. **Judge every change.** Every push to `stable` or `beta`, every pull request and every manual run builds the site once, verifies the source, runs every rendered audit lane and CodeQL. A pull request also gets dependency review.
2. **Release the verified site.** A push to `stable`, or a manual run on `stable` or `beta` with `release` ticked, publishes the site that those same checks audited. Nothing else publishes.
3. **Find drift.** The weekly run (Wednesday 05:11 UTC) catches a dependency, browser or runner change between pushes, and runs the two dense history audits, which replay a 1,096-statement archive and are too slow for every push (maintainer decision, 2026-12-07). A manual run without `release` runs them too.

It replaced `check.yml`, `release-site.yml` and the reusable `verify.yml`; the reasons and measurements are in [Why one workflow](#why-one-workflow).

## Structure

| Job                                      | Runs on                                 | What it does                                                                                                                                                                                                         |
| ---------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build` (Build the site)                 | plain runner                            | Decides whether the run releases, lists the audit lanes, builds the site once and keeps it as the `web-build` artifact                                                                                               |
| `verify` (Verify the source)             | plain runner                            | `npm run verify:workflows`, `npm run verify` with complete history, and the dependency audit                                                                                                                         |
| `chrome` (Chrome: ...)                   | plain runner, which ships Google Chrome | One job per Chrome lane, on the `web-build` artifact                                                                                                                                                                 |
| `playwright` (WebKit: ..., Firefox: ...) | the pinned Playwright image             | One job per WebKit or Firefox lane, on the `web-build` artifact                                                                                                                                                      |
| `screenshots` (README screenshots)       | plain runner                            | Captures and checks the README views on pushes, pull requests and manual runs                                                                                                                                        |
| `site` (Assemble the Pages site)         | plain runner                            | Releases only: assembles the checked app and the README images into the Pages artifact                                                                                                                               |
| `publish` (Publish the site)             | plain runner                            | Releases only: the only job with `pages: write`. It checks that the revision is still the head of its branch, deploys and refreshes GitHub's cached README images. It never checks out source, installs packages or rebuilds |
| `codeql` (CodeQL)                        | plain runner                            | Security analysis, independent of every other job                                                                                                                                                                    |
| `dense-history` (Dense history audits)   | plain runner                            | Weekly and on a manual run without `release`, on the `web-build` artifact                                                                                                                                            |
| `dependency-review` (Dependency review)  | plain runner                            | Pull requests only                                                                                                                                                                                                   |

`.github/actions/setup-project/` is the one shared setup (Node 22 and the locked packages). A local action needs the checkout to exist first, so each job checks out before it calls it.

The site is built once and every consumer reads that build: what the lanes audit is what is published. No job installs a browser or a system package. The plain runner already has Google Chrome, and the WebKit and Firefox lanes run in `mcr.microsoft.com/playwright`, the image Playwright publishes for each release, which carries WebKit, Firefox, ffmpeg and every system library they need. The image is pinned by digest, and `npm run verify:workflows` fails if a container image is not pinned to a digest or if the Playwright image's version differs from the installed `playwright` package. Updating Playwright therefore means updating the image tag and digest in the same change (see [dependencies](dependencies.md)). The image is pulled as the runner's own user (`--user 1001`), as Playwright's own GitHub Actions recipe does, so the workspace keeps its owner. A Chrome lane that records video fetches Playwright's ffmpeg with `npx playwright install ffmpeg`, a small download from Playwright's servers that needs no system package.

```mermaid
flowchart LR
    push[Push to stable] --> ci[check-and-release.yml]
    pr[Pull request] --> ci
    weekly[Weekly] --> ci
    manual[Manual] --> ci
    ci --> build[build: web-build artifact]
    ci --> verify[verify: npm run verify]
    ci --> codeql[CodeQL]
    build --> chrome[Chrome lanes: plain runner]
    build --> playwright[WebKit and Firefox lanes: Playwright image]
    build --> screenshots[README screenshots]
    build --> dense[dense history: weekly and manual]
    screenshots -. fresh images, or the live set if capture failed .-> site[site: Pages assembly, releases]
    verify --> publish[publish: Pages deploy, if still current branch head]
    chrome --> publish
    playwright --> publish
    site --> publish
```

## Lanes

[The rendered audit runner](../../scripts/audit/rendered.ts) owns lane membership. A lane is one CI job: a list of audits for one engine. `npm run audit:rendered` runs every lane locally, one after another, and `npm run audit:rendered -- chrome-page-overflow` runs one. CI reads its two matrices from the same file (`node scripts/audit/rendered.ts --lanes chrome` and `--lanes playwright`), so a lane added there appears in CI without a workflow change. A lane runs all its audits and reports every failure at the end, so one failed audit never hides another.

The runner refuses more than twelve lanes: with the six other jobs of a release that is eighteen jobs, and a free account runs twenty at once. When an audit grows or a new one arrives, put it in a lane of the engine it needs and rebalance by measured time instead of adding lanes.

Measured on the first release run (CI #2, `952a309`, 2026-12-09). The time is the lane's audits alone. Each job adds about 15 seconds of checkout and setup, and the image pull adds about 21 seconds to a WebKit or Firefox job:

| Lane                                     | Audits                                                                            | Measured |
| ---------------------------------------- | --------------------------------------------------------------------------------- | -------- |
| `chrome-interactions-portfolio`          | interaction part `portfolio`                                                      | 54 s     |
| `chrome-interactions-records-and-reload` | interaction part `records`, reload stability                                      | 84 s     |
| `chrome-interactions-phone`              | interaction part `phone`                                                          | 46 s     |
| `chrome-accessibility-and-polish`        | accessibility, portfolio polish                                                   | 61 s     |
| `chrome-motion-and-recovery`             | reduced motion, choreography, the other seven recovery audits                     | 106 s    |
| `chrome-page-overflow`                   | page overflow in Chrome                                                           | 96 s     |
| `chrome-cross-engine`                    | cross-engine audit (Chrome on Pixel), component tests in Chromium                 | 51 s     |
| `webkit-page-overflow`                   | page overflow in the Safari engine                                                | 94 s     |
| `webkit-cross-engine`                    | cross-engine audit (Safari engine, desktop and iPhone), component tests in WebKit | 47 s     |
| `firefox-page-overflow`                  | page overflow in Firefox                                                          | 91 s     |
| `firefox-cross-engine`                   | cross-engine audit (Firefox), component tests in Firefox                          | 46 s     |

The WebKit page overflow job is the longest, 141 seconds with the image pull, and sets the release time with the build before it and the deployment after it. The audits use the Chrome that `scripts/lib/local-browser.ts` finds (the `CHROME_PATH` override, or the platform default). The app ships its body font (FD-032, [ui-system.md](../design/ui-system.md)), so the text geometry they assert does not depend on the runner's fonts. On Linux the headless Chrome reports no fine pointer, so the range selector's hover lift is asserted only as absent there (`scripts/audit/interactions/range-selector-journey.ts`).

Every build receives the public repository variable `VITE_GOOGLE_CLIENT_ID`. A release fails with a redacted configuration error if it is empty. A pull request or weekly run can verify without it. No Google token, credential or private workbook data enters this path.

## Automatic README screenshots

Every pull request and eligible release regenerates and validates every README screenshot. `npm run capture:readme` serves the already-verified production build locally and drives headless Chrome through each view listed in `scripts/docs/readme-views.ts` (portfolio, expenses, month by month, checkpoints, a fund, import and Your data) in light and dark, plus a phone-sized portfolio. Every image is captured without the page background, sidebar or top bar, so its cards float on GitHub's own light or dark canvas. The crop follows what is painted (text, backgrounds, borders, inputs, graphics) inside the elements a view names, with a margin for shadows, and everything outside them is made invisible without moving anything, so a neighbouring element cannot leak into the picture. A new view needs no crop at all: it gets the page content and its banner. A view's optional `crop` in the manifest narrows that when the default is wrong. The phone portfolio keeps its own top bar and bottom navigation. The Pages assembly decodes every PNG and rejects it when it is mostly opaque, when content touches an edge (cut off), when a margin exceeds 12% (cropped too loosely) or when the left and right sides are very unevenly filled; the error names the file and the rule. These checks cannot judge empty space inside a card, so a new screen's first screenshot is worth one look. That manifest is keyed by every app route, so adding a route fails the TypeScript check until it is captured or skipped with a written reason. The README's "Every screen" gallery is generated from the same manifest by `npm run docs:readme`; `npm run verify` fails if it is out of date or if the README links an image that is not captured. It does not rebuild the app. The runner must expose `google-chrome`; the workflow resolves its executable into `CHROME_PATH` and fails clearly if it is unavailable. Local capture uses the installed browser or an explicit `CHROME_PATH` override.

Capture closes Chrome through the browser protocol and waits for shutdown before removing its temporary profile; a failed browser connection retains the bounded process-termination fallback. This avoids profile-writer races observed on the Linux runner during the link-preview release.

Capture fingerprints the checked application before starting the browser, then uses a fresh temporary profile, bypasses service workers and restricts page requests to the local preview. It checks for the signed-out demo, visible synthetic amounts, complete rendering and absence of unexpected requests or browser exceptions. No Google sign-in, financial write, personal browser profile or secret participates. These images establish presentation, not provider connectivity or physical-device support.

The artifact boundary is explicit:

| Path           | Responsibility                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/web/`    | Verified application, including its existing PWA manifest, asset fingerprint and precache list; unchanged by capture or assembly                                                                        |
| `dist/readme/` | Generated light and dark PNGs for each view in `scripts/docs/readme-views.ts` and `portfolio-mobile.png`, plus `screenshots.json` with the revision, pre-capture app digest and image hashes/dimensions |
| `dist/pages/`  | Pages staging tree: byte-identical checked app at its root, the screenshots and their receipt in `readme/`                                                                                              |

`npm run build:pages` validates the screenshot set, PNG integrity and dimensions, rejects unexpected files and symlinks, and checks the app and image bytes against the capture receipt. It then verifies the staged app bytes and final file tree. Capture and assembly each reject changes to the original application after its pre-capture fingerprint. The added delivery images are outside the verified application build and its generated precache list; they do not alter its fingerprint or require changing the PWA integrity check. This does not change the worker's existing same-origin runtime cache behavior. See [PWA boundaries](pwa.md).

The README references the stable Pages URLs under `https://albidr.github.io/FolioDash/readme/`. Images refresh with each release whose capture succeeds. A failed capture does not prevent publication (maintainer decision, 2026-11-26): the screenshots are documentation, and capture failures (browser start-up, timeouts, profile races) had blocked releases of an app that passed every check. On a release the `screenshots` job may fail; the `site` job then runs `npm run build:pages -- --carry-over <live site>`, which downloads the `readme/` images and receipt the live site already serves (only the names in `scripts/docs/readme-views.ts`) and publishes them unchanged beside the new app. Every image, framing and receipt check still applies, and the images must match the receipt they were published with; only the two checks that tie the receipt to this revision and this app are skipped, because the images belong to an earlier release. The run shows the failed `README screenshots` job, a warning, and a summary line naming the revision. That failure also marks the run failed, so it is seen (since 2026-12-09; before, the job was allowed to fail on a release and the run stayed green). If the live set cannot be fetched or no longer matches the manifest (a view was added since the last release), the release still fails rather than publish a README with a broken image. Pull requests keep failing on screenshot problems, and a failed assembly of fresh images still prevents publication. No workflow edits the README, commits generated PNGs or receives `contents: write`. Pull-request runs validate screenshot framing and integrity using the release assembly command. Weekly runs skip screenshot capture. Publication stays in the `publish` job. GitHub's image proxy keeps each image for ten minutes at every location, so after a deployment the README could keep showing the previous screenshots. The last step of the `publish` job therefore reads the README's rendered image links through the API and sends GitHub's cache-purge request for each one that points at this release's `readme/` folder. It needs only the workflow's read-only token, never fails the release, and reports how many images it refreshed in the run summary. A browser's own copy can still last up to ten minutes. The hosted screenshot URL is the release output.

## Trigger and permission contract

| Entry point                                | Checks                                                                      | Site publication                                  |
| ------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------- |
| Push to `stable`                           | Build, verify, every lane, README screenshots, CodeQL                       | After every check passes, if still current `stable` |
| Push to `beta`                             | Build, verify, every lane, README screenshots, CodeQL                       | Never                                             |
| Pull request, including forks              | Build, verify, every lane, README screenshots, CodeQL, dependency review    | Never                                             |
| Weekly schedule                            | Build, verify, every lane, CodeQL, dense history audits                     | Never                                             |
| Manual run on any branch                   | Build, verify, every lane, README screenshots, CodeQL, dense history audits | Never                                             |
| Manual run on `stable` or `beta` with `release` ticked | Build, verify, every lane, README screenshots, CodeQL                       | After every check passes, if still current branch head |

To release a changed public OAuth client ID or publish the site by hand, update any needed repository variable, then open **Actions > Check and release > Run workflow**, select `stable` (or `beta`), tick **release** and confirm **Run workflow**. A rerun of an older revision cannot roll back the current branch head: the publish job checks the live branch SHA first. Rerunning failed jobs within a day can reuse the run's artifacts; after they expire, start a fresh run on the current branch head.

Normal work uses two long-lived branches, `stable` and `beta`, by the maintainer's direction: `stable` releases on every push, `beta` only by a hand-started run. Local checks run before a direct push; CI still verifies the pushed revision and blocks publication on failure. GitHub does not require a status check for `stable`.

The default token is read-only. Only the publish job receives `pages: write` and `id-token: write`; its GitHub API revision check also needs `contents: read`. The Node jobs execute repository code without deployment permissions or secrets. CodeQL separately receives `security-events: write` to upload analysis. Actions are pinned to full commit SHAs and the container image to a digest, checkout credentials are not persisted, and no privileged pull-request deployment is used.

CodeQL runs independently so an application-check failure does not suppress security analysis. Its completion is not a Pages dependency, and scan upload success does not mean every security finding is resolved. Dependency review and npm audit both use moderate-or-greater severity; dependency review explains newly introduced pull-request risks while the audit examines the installed production dependency tree (development tooling is excluded while picomatch has no patched release; see dependencies.md). Neither substitutes for review of action/tool updates.

## Cancellation and current revisions

A push to `stable` or `beta` is never cancelled: each run has a concurrency group of its own, so every commit gets its own verdict. A pull request's newer push still replaces its older run.

Pages serializes only the publish job (group `pages`, `cancel-in-progress: false`). After acquiring that slot it reads the run's branch head through the GitHub API and publishes only if the run SHA still matches. A superseded run records an explicit skip in the summary; an API failure blocks publication. A successful deployment records its SHA and URL in the summary. A branch can still advance after the final check; an already-started deployment completes and the next verified revision follows. This is not an atomic lock on Git pushes.

GitHub concurrency permits one running and one pending job per group; a newer pending job replaces the previous pending one, and dispatch order is not a guarantee of deployment order. The current-revision check therefore remains necessary. See [GitHub concurrency behavior](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency).

Two pushes close together both run in full. A release run is seventeen jobs and the account runs twenty at once, so the second run's jobs wait for runners to free up; that costs minutes, not a verdict.

## Why one workflow

The consolidation was driven by 300 runs read job by job (2026-11-28 to 2026-12-08), which showed a slow, often red pipeline. The measurements and the rules they produced:

| Finding                                                                                                                                                                                                                                                                                                                           | Rule now in force                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Push to published site took a median of 256 seconds, 90th percentile 582, longest 1,071, over 98 successful release runs; 25 release runs failed and 17 were cancelled                                                                                                                                                            | One workflow names every job, condition and permission. The first release run (CI #2, `952a309`) went from push to published site in 3 minutes 22 seconds with every job green and none queued; one run is not a distribution, and the gain to expect is mostly in the tail |
| Eight jobs per run installed WebKit and Firefox with `npx playwright install --with-deps`, about 180 packages (138 MB) from the Ubuntu mirror: 44 seconds at the median, 92 at the 90th percentile, and twice the mirror slowed so far that the five-minute step limit killed the job                                             | No job installs a browser or a system package: Chrome lanes use the plain runner and WebKit and Firefox lanes use the pinned Playwright image                                                                                                                               |
| The account runs five macOS jobs at once, shared by every run, and queued jobs timed out in six runs before 2026-12-07                                                                                                                                                                                                            | The lanes run on Linux since 2026-12-07; no macOS job remains                                                                                                                                                                                                               |
| Of 18 failed runs classified in detail (some had more than one cause), 7 held a real regression, 7 an audit that a change had broken, 4 a timing flake and 2 the mirror. The real regressions were caught only after the push, because `npm run verify` does not run the rendered audits ([GAT-4](../architecture/cleanstack.md)) | Running a lane locally before pushing (`npm run audit:rendered -- <lane>`) catches them earlier; GAT-4 already asks for that on interface changes                                                                                                                           |
| A newer push cancelled the older run, so a regression first showed red on a later, innocent commit                                                                                                                                                                                                                                | Pushes to `main` are never cancelled; see [Cancellation](#cancellation-and-current-revisions)                                                                                                                                                                               |
| The README capture was allowed to fail on a release without marking the run, and stayed broken for eight releases                                                                                                                                                                                                                 | A failed capture marks the run failed and still never holds back the release                                                                                                                                                                                                |
| Verify took about 190 seconds because the tooling tests ran under V8 coverage (the Pages assembly test went from 8 seconds to 78), and coverage measures only `src/`                                                                                                                                                              | `npm test` runs the tooling tests in a second pass without coverage: 15 seconds locally instead of 86, and the verify job took 103 seconds on CI                                                                                                                            |

Further guards from the consolidation: `npm run verify:workflows` fails on a container image without a digest and on a Playwright image whose version differs from the installed package, and the weekly dense history job reads the `web-build` artifact (the browser replay serves the built site since `19ca496`, and the job had never built it).

The first run, CI #1 on `b37425a`, passed every lane, the screenshots, verify and CodeQL, and its WebKit and Firefox jobs pulled the image in 23 to 40 seconds. Its lanes queued for up to two minutes behind the previous workflow's run, so its times measure the jobs, not a release.

## Interaction audit parts

`scripts/audit/interactions.ts` lists the interaction audit's eight journeys in three named parts, and the rendered audit runner runs each part as its own audit. `npm run audit:interactions` with no part runs the whole audit in one browser and writes `report.json`; a part writes `report.<part>.json`. Each part pays its own browser start-up, about 35 seconds, in exchange for running in parallel.

| Part        | Journeys                               | Rendered states | Assertions | Control samples |
| ----------- | -------------------------------------- | --------------- | ---------- | --------------- |
| `portfolio` | portfolio, range selector, disclosures | 4               | 75         | 300             |
| `records`   | holdings, expenses and import, history | 12              | 50         | 490             |
| `phone`     | phone, earlier history                 | 11              | 35         | 341             |

Every journey belongs to exactly one part, because the parts are the only list of journeys, and the order within a part is the order the full audit used. The disclosures journey depends on the Portfolio that the range selector journey leaves open, so the two share a part. The other parts start with their own navigation, and each passed alone. Each part checks every control it renders against the same rules and fails on the same problems. Measured locally on 2026-11-26, the three parts made 160 journey assertions and 1,131 control samples across 27 states, exactly what the full audit made in one browser, and took 46, 37 and 49 seconds against 86 for the whole audit.

## Cross-engine and page overflow audits

- **Cross-engine.** The audit makes eight independent runs (four engine profiles, each with motion on and with Reduce Motion). `scripts/audit/browsers/cross-engine.ts` runs up to four at once (`CROSS_ENGINE_CONCURRENCY`, default 4; `1` restores sequential order); locally that took the audit from 3 minutes 44 seconds to 59 seconds with the same 280 checks. It runs in its own jobs on Linux, one per engine profile (Safari engine desktop, Safari engine iPhone, Firefox, Chrome on Pixel 7), and is blocking like every other audit (maintainer decision, 2026-11-28, after one clean Linux release run). Two audit fixes were needed on Linux: the older Linux WebKit's `interactive-widget` notice is tolerated only from that engine and the page must still ask for the hint, and the disclosure is read through one locator. After the move, push to published site took 203, 245 and 272 seconds over three release runs, against 432 seconds before.
- **Page overflow.** It runs as its own jobs on Linux, one per engine (Chrome, Firefox, Safari engine). `npm run audit:page-overflow -- <engine>` runs one engine; with no argument it runs all three, and `npm run audit:rendered` still includes it. Each engine makes 672 checks plus the stylesheet scan, which every job repeats (2,056 checks in one process before the split). Four independent browser contexts per engine took it from 210 s to 67 s on a Mac, but only to about 150 s on a three-core macOS runner, where a selection pill still sliding was measured early and failed one release; the audit now waits for the motion to settle. If Linux fonts move a measurement, the audit is adjusted for that engine.
- **Leaving-rows test.** `src/interfaces/web/shared/ui/browser/leaving-rows.test.tsx` failed on 4 of 7 runs in a macOS suite (a row still on screen after its deadline) and once locally under load, and could not be reproduced afterwards. The suspected cause, not proven, is that Preact flushes effects after paint on a real timer, so a flush left pending by the previous test could run the next test's effects after its fake clock had moved on. The test waits 80 ms after each case, and three clean releases followed. If it fails again, the theory is wrong: log the hook's effect and timeout times on CI before adding a retry.

## Verification speed

`npm run verify` took 136 seconds on the release run for `04b3212`, 83 of them in the script tests; one file, `tests/scripts/artifacts/pages.test.ts`, took 82 seconds because each of its 17 cases builds fifteen synthetic screenshots and the assembly decodes all of them at 2480 by 3600 pixels. The desktop fixtures are now 1600 by 800, the smallest desktop picture the assembly accepts. Every framing and integrity check measures shares of the picture, so the cases and assertions are unchanged; locally the file went from 60 seconds to 9. Setup is about 10 seconds per job with the npm cache, the site is built once, the jobs run in parallel, and no job repeats another's work beyond the one-second build inside `npm run verify`.

## Browser start-up and harness

- The synthetic-browser harness retains a bounded 8 KB tail of Chrome startup stderr, reports an exited process and allows 30 seconds for browser discovery. The ordinary UI-state wait is 10 seconds. Rendered assertions, local-only request interception, fresh-profile isolation, the audit and deployment gates and the Chrome sandbox flags are unchanged by this.
- `scripts/lib/startup-retry.ts` repeats a browser start-up that fails for a fixed reason, never a permanent failure such as a missing executable, and `scripts/lib/local-browser.ts` uses it with a fresh profile per attempt. Assertion failures are never retried.
- The harness error names a blocked origin, and an evaluation error shows the first line of the page exception.
- Each Chrome lane checks that `google-chrome` exists and prints its version and the font that `system-ui` resolves to, so a missing browser fails before the audit starts.
- The RTL period-selection probe waits for the selector's actual running animations to settle rather than sleeping 240 ms; its alignment tolerance is unchanged.
- Chrome is closed through the browser protocol and its profile removed after shutdown (README capture), which fixed an `ENOTEMPTY` profile-cleanup race.

## Failure classes

From 2026-11-05 to 2026-11-19, GitHub recorded 36 failed Verify or Release site runs out of about 120 Verify runs (34 Verify and 2 Release site) of the earlier workflows. Every failed run stopped before publication, so no failed revision reached the Pages site, and every revision published had passed the same gate. The classes and their standing responses:

| Class                                  | Runs | Cause                                                                                                                                                                                                                                          | Response                                                                                                            |
| -------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Rendered assertions and runtime errors | 25   | 19 "Interaction regression" failures, one hover timeout, one "Interaction audit failed", three "Browser evaluation failed" and one blocked nonlocal request. Seventeen of the 19 regressions were on 2026-11-16, while layout was tuned for CI | Errors name the failing check, a blocked request names its origin, and an evaluation error shows its exception line |
| Browser start-up and capture timeouts  | 6    | Chrome did not expose its debugging port within 30 seconds, or a README capture waited past its budget                                                                                                                                         | Start-up is retried three times with a fresh profile                                                                |
| Profile cleanup race                   | 2    | `ENOTEMPTY` while removing Chrome's profile during README capture                                                                                                                                                                              | Closing through the protocol and retrying the removal; no later failure of this kind                                |
| Dependency advisory                    | 2    | `npm audit` reported high-severity advisories in the installed tree (picomatch) without a code change                                                                                                                                          | The audit covers production dependencies; overrides pin qs and minimatch ([dependencies](dependencies.md))          |
| Contributor identity                   | 1    | A commit authored as `ADR` was not in the allowed list when the policy checked it                                                                                                                                                              | The allowed list includes that name                                                                                 |

## Open items

- **Geometry no longer depends on the runner's fonts.** FD-032 ships Inter, scaled to 97%, with the app, and the audits moved from `macos-15` back to Linux on 2026-12-07 after Check run 311 passed every suite there. The README capture draws the same font as every visitor's browser. Real Safari, Firefox, Windows and Android devices have not been checked with the shipped font.
- **A new advisory can turn stable red without a code change.** The audit stays on production dependencies at moderate or greater severity. The response is an override or a dated decision, never a weaker audit.
- **Required status checks are off by the maintainer's choice** (see [repository configuration](repository-configuration.md)), so a failing commit can land on `stable`. The release gate is what keeps it off the Pages site.
- **Node versions.** The workflow runs Node 22 only (since 2026-11-17, `c567086`), while [AGENTS.md](../../AGENTS.md) says Node 22 and 24. Which statement is right is the maintainer's call.
- **The hover assertion branches on the runner.** Headless Linux reports no fine pointer, so CI asserts that a hovered card does not lift and never checks the lift itself. The claim that no CDP emulation can change the pointer media has not been tested.
- **Two timing flakes are still live** in the interaction audit's portfolio part: the sidebar slide's height sampling in `scripts/audit/interactions/resize-journey.ts` and the notice sampling in `route-change-journey.ts`. A fix needs frame measurements, never a looser assertion.
- **Real browsers.** Real Safari, Firefox and phones are not tested; the lanes test the engines.

## Maintaining and checking workflows

Run `npm run verify:workflows` when changing any workflow. It uses actionlint 1.7.12 with archive SHA-256 values pinned in `scripts/verify/project/workflows.ts` for Linux/macOS on x64/arm64. The command needs Node 22.18 or newer, `tar` and GitHub release download access on its first run. It installs no npm dependencies. Downloads stay in the OS temporary cache; cached archives are checksum-verified on every invocation, and each binary extraction is temporary. Optional ShellCheck and Pyflakes integrations are disabled consistently; shell behavior needs its own syntax or synthetic checks.

Update the checker version and platform checksums together from its [official release](https://github.com/rhysd/actionlint/releases/tag/v1.7.12). Action updates require reviewing the upstream release, changing the complete SHA and its version comment together, and running workflow validation. Keep the shared action references consistent across workflows. Automated dependency commits remain incompatible with the approved human-attribution policy; alerts, scheduled audits and reviewed manual updates remain the maintenance path.

For an Actions change, also run `npm run verify` and `npm run audit:dependencies`. Workflow validation is a separate command because it concerns the CI definitions and needs a platform binary; it runs once in CI, without repeating in both application matrix jobs. A meaningful checker smoke test must reject a malformed workflow and an invalid expression, as well as accept the actual workflow set.

## Evidence and remaining limits

Read-only inspection on 2026-11-05 confirmed successful existing Pages runs, a main-only `github-pages` environment, no Apps Script environment protection, read-only default workflow permissions, full-SHA action pinning required, and no required status checks or pull requests. No settings or visibility were changed by the refactor. These observed facts supersede older statements that no site or environment rules exist; they do not establish completion of the historical release gate.

Synthetic preflight checks cover missing configuration, malformed JSON, stale revisions and API failures without creating real credentials or making external writes. Actionlint validates workflow definitions and expressions; it does not simulate GitHub scheduling, environment protection, remote deployment or browser authentication. PR/fork, scheduled and cancellation-race behaviour and Apps Script execution need their own observed runs before being described as exercised. Manual dispatch was recorded as NOT RUN on 2026-11-06 (validation then established configuration validity, not a completed manual GitHub run), and this document records no later observed manual release run. Financial behavior, real Google acceptance, physical-device acceptance, licence and release privacy gates are unchanged. Remote startup and deployment of a change are observed on its own pushed run, which is the release gate.

Recorded local verification, 2026-11-05 (an isolated full-history clone of the committed application plus only the Actions change, macOS, Node 26.13.0, synthetic fixtures): clean `npm ci --ignore-scripts`, `npm run verify:workflows`, `npm run verify` and `npm run audit:dependencies` passed. The application suite passed 637 tests in 49 files, plus three PNG integrity checks. Both deliberately malformed YAML and an undefined expression were rejected by actionlint. Synthetic preflight checks exercised seven Apps Script configuration cases, four Apps Script revision/API cases and four Pages revision/API cases without external writes. The declared Node 22/24 matrix and actual Pages artifact publication were verified separately by the pushed run; the local record does not stand in for those results.

Recorded local verification, 2026-11-06: `npm run verify:workflows` passed with actionlint 1.7.12 across six workflows; `npm run verify` passed, including 762 tests across 58 files; `npm run audit:dependencies` reported zero vulnerabilities. A byte comparison confirmed that `publish-verified-site.yml` (then `publish-pages.yml`, renamed on 2026-11-19 to match its display name) preserved the prior publication workflow except its display name.

## Removed

These existed and are gone, so none of them is part of the current system:

- The `check.yml`, `release-site.yml` and reusable `verify.yml` workflows (replaced by `check-and-release.yml`), the earlier `deploy-site.yml` and `publish-verified-site.yml` entry points, the Node 22 and 24 matrix and the manual macOS option.
- The Apps Script deployment (2026-11-19): the `deploy-apps-script.yml` workflow, its `apps-script-deploy` environment, the `CLASPRC_JSON` secret, the `APPS_SCRIPT_*` and `VITE_GOOGLE_SCRIPT_ID` variables, and the server bundle and its check. It was manual and maintainer-only, and no runtime path used it. The direct browser route under FD-017 is unaffected, and its live proof is still open.
- The `Auto merge` workflow and the pull-request merge policy ([repository configuration](repository-configuration.md#5-workflow-architecture)).
