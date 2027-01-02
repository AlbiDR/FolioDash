# Checking motion on browsers and real devices

A guide for checking FolioDash's motion beyond the automated audits: in Safari and Firefox, on phones, with screen readers and in the installed app. Anyone with a device can follow it, and it needs no technical knowledge. Nothing here uses real data.

Status: **Reference guide. No real-device results are recorded yet.** Until a row in [Recording results](#recording-results) is PASS with its evidence, motion counts as verified only in the automated engines listed below, and the project says so (STD-11).

## What is already checked

| Checked on synthetic data                                                                                                                                                                           | Where                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Every screen's arrival, in-app entry, data changes, layers and reduced motion, in headless Google Chrome                                                                                            | the rendered audits, locally and on CI's macOS runners ([testing](testing.md))                                               |
| The same audited screens and motion in Playwright's WebKit (Safari's engine), Firefox and Chrome, at desktop size and emulated as an iPhone 15 and a Pixel 7, with motion on and with Reduce Motion | `npm run audit:cross-engine`                                                                                                 |
| Motion components mounted in real Chrome, WebKit and Firefox (change cue, Presence, Veil, page motion, busy indicators, disclosure)                                                             | `npm run test:browser`                                                                                                       |
| Slow-frame behaviour of the navigation pill, reproduced by CPU throttling                                                                                                                           | `AUDIT_CPU_THROTTLE`, see [the sidebar journey flake](../design/polished-by-default.md#the-sidebar-journey-flake-2026-11-27) |

## What only a person can check

| Not covered by the automated runs                     | Why it matters                                                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Safari and Firefox as whole products, and real phones | Emulation is not hardware. Engines run view transitions, entry styles, individual transform properties and animated disclosures differently, or not at all |
| Physical devices                                      | Frame pacing, touch, safe areas, edge-swipe back                                                                                                           |
| Screen readers                                        | Notices enter and leave through a wrapper, so announcements, focus and the pressed state of the selectors need assistive technology                        |
| The installed app (PWA)                               | Standalone window, update flow, launch animation                                                                                                           |
| The deployed origin                                   | The published demo is built by CI but has not been walked on a device                                                                                      |

Real data and real Google are out of scope here; the connected flows have their own [onboarding acceptance](onboarding-acceptance.md).

## Before you start

- **Devices.** Any of: a Mac with Safari, an iPhone, an Android phone, a Mac or Windows computer with Firefox. Do the ones you have and record the rest as NOT RUN, which is a valid result. Allow about 30 minutes per device.
- **Address.** The published demo, `https://albidr.github.io/FolioDash/`, or a local preview. Never sign in to Google, import a real statement or record a real account. Import files for the journeys are the generated synthetic ones (`npm run build:fixtures`, see [onboarding acceptance](onboarding-acceptance.md)).
- **Name the build.** Scroll to the end of the Your data page, the last item in the menu, and read the line "FolioDash build: ...". Every result records it, with the browser and OS version, the device, the OS settings and the date.
- **Record the screen.** A recording is the evidence. Keep each under a few minutes.
  - iPhone: add Screen Recording in Settings, Control Center, then use the round record button.
  - Android: swipe down twice and tap Screen record.
  - Mac: Shift, Command and 5, then Record Selected Portion.
  - Windows: Windows key, Alt and R (Xbox Game Bar).
- **Three outcomes only:** PASS, FAIL and NOT RUN. A result is never inferred from another device, and a simulator or a resized desktop window is not a physical device ([web quality](web-quality.md)).
- **Reproduce before fixing.** Record what was seen, where, and the check id. The sidebar flake took a trace to find; guessing produced two wrong fixes.

## Settings to cover

Run motion on and Reduce Motion on as separate runs, and where the device offers them also cover Reduce transparency, Increase contrast, forced colours, the largest text size and dark mode.

| Platform     | Reduce Motion                                                  |
| ------------ | -------------------------------------------------------------- |
| iPhone, iPad | Settings, Accessibility, Motion, Reduce Motion                 |
| Mac          | System Settings, Accessibility, Display, Reduce motion         |
| Android      | Settings, Accessibility, Remove animations (wording varies)    |
| Windows      | Settings, Accessibility, Visual effects, Animation effects off |

## Matrix

| Tier | Engine         | Device                                                                                        |
| ---- | -------------- | --------------------------------------------------------------------------------------------- |
| A    | Safari         | Mac, current macOS                                                                            |
| A    | Safari         | iPhone, current iOS                                                                           |
| A    | Chrome         | A physical Android phone, ideally mid or low range                                            |
| B    | Firefox        | Desktop                                                                                       |
| B    | Screen readers | VoiceOver on Safari (Mac and iPhone), TalkBack on Chrome (Android), NVDA on Firefox (Windows) |

Tier A is the minimum for saying motion is verified on a device. Tier B is optional; VoiceOver on a Mac is the first reader to try.

## Checks

Run each on every device in the matrix, once with motion and once with Reduce Motion, unless a check says otherwise. Answer each "Expect" with yes or no, and note the check id and what you saw for any no.

**M1, cold open.** Open the demo in a new tab or after closing the app. Expect the Portfolio sections to arrive in reading order and settle within about 1.2 seconds, every figure to be exact from the start, the Portfolio value card to open downward once, charts to draw, and no flash of unstyled content or layout jump. Evidence: a recording.

**M2, in-app navigation.** Portfolio to Reports, into a month and back twice; Portfolio to a fund (tap a holding) and back; Portfolio to Expenses to Your data. Expect the sidebar or bottom dock and the toolbar to stay still, the old page to fade, the new page to arrive faster than a cold open, figures to show at once, and a holding's name to move into the fund page's title. On iPhone also swipe back from the left edge: expect no double animation, no stuck overlay and no frozen page. Evidence: a recording, noting whether the engine used a view transition.

**M3, changes in place.** Change the chart period; sort and search Holdings (rows that leave fade, rows that return fade in, rows that stay do not re-fade); filter Activity (rows glide); step through months in a report (figures step together, and nothing changes height); toggle privacy (no digit can be read from the press on; each amount becomes a line and then four dots, and stands up again the same way; a second press midway turns it round). Evidence: a recording.

**M4, layers.** On Expenses open a weekend day (the form leaves); on Your data open and dismiss "Forget this device"; add a checkpoint; trigger a validation message; open and close a details panel. Expect each to enter and leave instead of appearing or vanishing, with the content below shifting smoothly. Evidence: a recording.

**M5, busy indicators.** On Import choose a synthetic statement file. The reading line shows a spinner that turns about five times and then holds still while its message stays. Evidence: an eight-second recording; note anything that keeps moving.

**M6, Reduce Motion.** With the OS setting on, repeat M1 to M5. Expect no transition or animation anywhere, every state change still visible, amounts to hide at once, page changes to be instant with no view transition, and no page left inert or half-faded.

**M7, touch and focus.** On touch: every control gives a small press reaction, nothing stays highlighted after the finger lifts, and targets are at least 48 pixels. With a keyboard: tab through a page after navigating, focus rings are visible and never hidden behind the sticky toolbar, and arrow keys, Home and End move within Activity's view switch and Import's entry-method switch.

**M8, reflow and text size.** At the narrowest width, in landscape, and at the largest text size, run M2 and M4. Expect no sideways scrolling, no clipped text or notice while it leaves, and no overflow during a transition. Evidence: screenshots at rest and mid-transition.

**M9, frame pacing (an older or cheaper phone).** Record a page change and a period change. Expect no freeze over about a tenth of a second and the navigation pill's stretch to be visible. Where Chrome remote debugging is available, record a performance trace of one page change. A result from a new flagship says so in its notes.

**M10, screen readers.** For each reader in the matrix: after navigating, focus is on the page and its title is read; a notice that enters is announced once, and one that is leaving is neither announced again nor reachable; a figure that changes is not announced twice; masked amounts read as "Amount hidden"; Activity's view switch and Import's entry-method switch read as toggle buttons with their pressed state; the busy line announces its message once. On a Mac, start VoiceOver with Command and F5.

**M11, installed app.** Install on Android and iPhone, then repeat M1, M2 and M6 from the installed icon. Expect the same behaviour in the standalone window and no update interrupting an unsaved entry ([installable app](pwa.md)).

## What differs by engine

Each feature below is guarded or has a fallback. A run records which of the two behaviours the engine shows; either is acceptable if the rest of the check passes.

| Feature                                                                        | Where                                                                                                | With support                                                                                       | Without                                                                |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Same-document view transitions                                                 | `src/interfaces/web/shared/ui/use-page-motion.ts`, `src/interfaces/web/shared/ui/motion/arrival.css` | Sidebar and toolbar hold still, the page fades out, a holding row's name moves into the fund title | The page fades out and the next arrives; focus still lands on the page |
| Entry styles (`@starting-style`)                                               | `src/interfaces/web/shared/ui/motion/state-controls.css`, used by Presence                           | A notice or layer grows in                                                                         | It appears without growing; leaving is unaffected                      |
| Unfolding row (the Web Animations API on the row's own height)                 | `src/interfaces/web/shared/ui/use-unfold.ts`                                                         | A row grows to hold what it opens, goes back as it came, and turns round when pressed on the way   | It opens and closes at once                                            |
| Registered `--section-arrival-delay`                                           | `src/interfaces/web/app/styles/page-chrome.css`                                                      | Sections arrive in reading order                                                                   | Delays fall back to zero; sections still arrive                        |
| Glass (`backdrop-filter`, with reduced-transparency and unsupported fallbacks) | `src/interfaces/web/shared/tokens.css`, `src/interfaces/web/app/styles/shell.css`                    | Translucent navigation                                                                             | Opaque surfaces, no blur                                               |
| Individual `scale`, `translate`, `rotate`                                      | the state files in `src/interfaces/web/shared/ui/motion/`                                            | Press, hover and focus movement                                                                    | Colour and outline feedback remain; the small movements do not         |
| Hover only on a fine pointer                                                   | all stylesheets                                                                                      | Hover feedback with a mouse                                                                        | On touch nothing sticks; press feedback only                           |

## Recording results

Copy a row per run. Leave a row out rather than writing a result that was not observed. Send the recordings, or the part showing a problem, with the rows.

| Check | Engine and version | Device and OS | OS settings | Build | Date | Result | Evidence | Notes |
| ----- | ------------------ | ------------- | ----------- | ----- | ---- | ------ | -------- | ----- |
|       |                    |               |             |       |      |        |          |       |

## What a result allows

- Until a row is PASS with its evidence, the documents keep saying the case is not verified.
- When the Tier A rows for a device pass, the records may say motion is verified on that engine and device for the named build. They may not say "all browsers" or "all devices".
- A FAIL becomes a defect named by its check id. Its fix follows the usual path: reproduce, trace, fix at the source, and add a guard that fails without the fix.
