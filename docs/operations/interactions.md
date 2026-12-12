# Microanimations and interactions

The inventory contains **92** named behaviours: the original 32, five additional microanimations (33-37), five additional functional microinteractions (38-42), and two further sets of 25 motion touchpoints (43-67 and 68-92). A touchpoint means a particular control/state receiving motion feedback, not a unique keyframe: related controls deliberately share easing and choreography. Existing chart reveals, card entry animations and mobile date sliders are outside this count.

The shared presentation layers are the role owners in `src/interfaces/web/shared/ui/motion/` (arrival, layers, four state families and easing, imported in order since 2026-11-26; before that `shared/ui/interactions/` held part of them), imported after the base styles. Motion durations, distances and easing come from `shared/tokens.css`. Functional interactions remain in their owning UI components; the financial kernel and persistence are unchanged.

> **Amended 2026-11-08 by the [UI system](../design/ui-system.md).** Cards, charts, stat blocks, facts, glossary entries and import-review totals no longer react to hover, keyboard focus within or press, because none of them can be pressed. The hover lift of the four gain cards, the card edge and elevation, and the inspection surface on facts, glossary entries and totals described below (and the matching touchpoints and evidence) are removed. Feedback stays on links, buttons, fields, rows that open something, chart marks and the allocation legend.

## Polish and consolidation, 2026-11-05

This pass refines the existing interaction system without adding another animation quota:

- Dashboard cards arrive together with a short two-pixel cue; financial figures are visible immediately. Line charts present their entire shape on first paint with a brief emphasis transition, and a period change morphs the plotted lines between axes (2026-11-19, see the last section). Sidebar movement uses the shared duration tokens. Legend spotlight cancels competing arrival animation so inspection always owns opacity.
- Buttons, field controls, navigation, status links and disclosures retain 48px target heights on desktop as well as mobile. Exclusive chart-period selection uses one Tab stop with the existing arrow/Home/End controls. Forced colours preserve visible selection boundaries. Focus is brought clear of the measured sticky header or floating navigation after keyboard/programmatic handoffs, including zoom and viewport changes.
- Fund search has an explicit Clear search action and Escape recovery, both returning focus to the field. Clipboard actions expose actual pending/success/failure states, prevent overlapping requests and keep manual-copy recovery available. Compact month browsing shows and announces the actual statement date and position.
- Line inspection separates a selected date from temporary pointer hover and restores selection on pointer exit. A shorter chart period clears dates no longer present. Chart reset is visible beside the date controls; Escape also resets inspection. Monthly bars are read the same way as the line charts, through hover, touch and the month slider. Both date sliders expose privacy-aware formatted summaries; value tables have labelled, keyboard-scrollable regions.
- Manual entry, file reviews and validation hand focus to the next useful heading or unresolved field. Retained manual/file drafts have separate save locks and instance-specific field/radio identifiers. Actual saving/checking, unknown outcomes and saved-but-not-reloaded states freeze financial inputs and prevent a replacement import; read-only checking remains available until the outcome is resolved. The optional JSON-history importer retains its interrupted-save receipt after a failed check and shares the shell lock without unmounting its recovery controls.
- Import steps identify the current phase. Account actions name their actual pending operation and retain a live status. Forget this device focuses the safe Keep it action first and restores the trigger on cancellation. Browser departure and app updates respect an active import/recovery lock.

No financial calculation, persistence protocol, confirmation requirement or Google scope is changed by this pass. Reduced motion removes the new transitions and entrances while preserving immediate state feedback. Chart resizing schedules width updates outside ResizeObserver delivery and cancels pending work on cleanup.

Verification for this pass uses the actual local production renderer and isolated headless Chrome with synthetic demo portfolios, service-worker bypass and browser focus emulation. Component recovery probes use explicit synthetic save/clipboard stand-ins and are not live Google verification. Probe scripts and screenshots remain outside the repository under `/tmp/foliodash-polish-production.mjs`, `/tmp/foliodash-workflow-polish-check.mjs`, `/tmp/foliodash-portfolio-polish-check.mjs` and `/tmp/foliodash-chart-feedback-check.mjs`. Physical devices, Firefox/WebKit, screen readers and live Google behavior remain separate acceptance gates.

Result: **PASS** for the polish patch following `ecbe70f`, checked independently of concurrent work-expenses changes. `npm run verify` passed with 637 tests, repository/contributor/punctuation rules, types, lint, production build, PWA integrity and the Apps Script bundle check. The exact isolated production artifact passed all 109 browser assertions across five routes, five synthetic portfolio variants, 320-1440px viewports, 200% text, normal/reduced motion, privacy, forced colours, keyboard inspection, geometry preservation, header/navigation focus clearance and sidebar resize. The isolated artifact can be checked with `/tmp/foliodash-polish-isolated-production.mjs`; synthetic component probes additionally cover interrupted responses, repeated read-only checks, duplicate-submission guards and retained draft isolation.

## Shared surface feedback and allocation inspection

The follow-up on 2026-11-04 covers gaps between the original numbered touchpoints. This is a shared presentation rule rather than another fixed animation quota:

- Every card and chart panel acknowledges hover with an accent edge and soft elevation. Keyboard focus within a panel has the same boundary, and touch press has an immediate edge. Chart and form panels stay in place while being used.
- Current gain, Month on month, Year to date and Year on year additionally lift by two pixels on a fine-pointer hover. Their labels gain accent and available sparklines gain emphasis. An unavailable metric keeps its reason and still receives surface feedback. These information cards keep normal text semantics and are not extra keyboard stops.
- The portfolio and fund hero cards share panel feedback. The portfolio hero also emphasizes its sparkline and gently shifts its existing decorative gradients.
- Allocation segments are fund links with names and shares in their accessible labels. Hovering a segment or legend link, or focusing either by keyboard, highlights that segment and legend row and shows the exact share in the centre. Leaving inspection restores the fund count. Pressing a segment or legend link opens the fund, including on touch. Legend links have full 48px targets and wrap long fund names. Keyboard focus clears stale pointer inspection; pointer exit restores any remaining focused fund.
- Facts, glossary entries, import-review KPIs and monthly matrix rows gain a subtle inspection surface. Ranking rows, linked action rows, phone holdings and link-style buttons share hover/press feedback.

Allocation inspection stays inside its own component, so pointer movement does not rerender the rest of the dashboard. Segment angles, plotted paths, values, axis bounds and financial calculations do not animate or change. Reduced motion removes the stat lift and gradient movement in addition to all transitions and animations; the selected fund remains readable immediately.

| # | Addition | How to exercise it |
| --- | --- | --- |
| 01 | Consistent enabled-button press feedback | Hold a button; disabled buttons do not compress |
| 02 | Primary-action hover lift | Hover a primary action with a fine pointer; touch does not get a sticky hover |
| 03 | Keyboard button focus halo | Tab to a button; its existing focus outline remains |
| 04 | Navigation icon eases into an engaged pose (the line climbs, the arrow settles into the tray, the link turns level) and holds it while its page is current | Point at or focus a main destination, then select it: one movement, not two |
| 05 | Navigation icon press feedback | Press a main navigation destination |
| 06 | Sliding time-range selection pill | Switch between 3M, 6M, 1Y and All |
| 07 | Arrow-key range selection | Focus a range button and press Left/Right; focus and selection move together and wrap |
| 08 | Home/End range shortcuts | Focus a range button; Home selects the first, End the last |
| 09 | Privacy icon swap: the eye opens, or a slash strikes it through | Toggle privacy; only the icon animates, amounts change immediately |
| 10 | Privacy-state halo | Hidden amounts keep a visible boundary on the privacy control |
| 11 | Mobile holding-row press surface | Press a fund in the phone holdings list |
| 12 | Action chevron nudge | Hover or keyboard-focus a linked fund/action row |
| 13 | Ranking-row keyboard emphasis | Retired 2026-12-06 with the Gain by fund card: Holdings' Gain % column carries the same comparison |
| 14 | Allocation-legend row emphasis | Hover or keyboard-focus an allocation fund link |
| 15 | Input hover border | Hover an enabled field with a fine pointer; invalid fields keep their error border |
| 16 | Input focus halo | Focus a text/date/select field |
| 17 | Fund/question group focus boundary | Move focus into and out of a fund fieldset |
| 18 | Checked-answer surface | Select a radio answer or the restore confirmation checkbox |
| 19 | Chart date-pill focus halo | Focus a chart's invisible date control; the date pill gains a halo |
| 20 | New fund card entry | Add a fund; its card enters without animating existing cards |
| 21 | Add-fund focus handoff | Add a fund; its name field receives focus and is brought into view |
| 22 | Remove-fund focus handoff | Remove a fund; focus moves to Undo removal |
| 23 | Undo focus restoration | Undo removal; focus returns to the restored name/value field |
| 24 | Entry-method panel transition | Switch Excel/manual; the newly visible panel enters and the draft remains mounted |
| 25 | Values/review transition | Continue to review, then return to values; existing answers remain under the existing retention rules |
| 26 | Disclosure-content entrance | Expand a definitions, values table or comparison disclosure |
| 27 | Disclosure indicator rotation | Open/close a disclosure; the chevron follows its native open state |
| 28 | Real-work spinner | Read a file or save a statement; the spinner follows that actual state and stops afterwards |
| 29 | Notice/error entrance | Trigger a new notice or validation message; it fades in once and stays available |
| 30 | Chart legend spotlight | Select a legend name; other lines soften. Select it again to clear. Every observation and axis bound stays unchanged |
| 31 | Active chart-point emphasis | Explore chart dates; active markers grow subtly without animating financial coordinates |
| 32 | Monthly bar selection | Retired 2026-12-06: the bars are read like the line charts. A mouse hovers; a touch scrubs and the month it lands on stays selected; the month slider selects from the keyboard; Escape or the reset clears it |
| 33 | Animation: inspection crosshair entrance | Explore a chart date; the guide fades in, and moving to another date glides the guide, dots and tooltip across while the values change at once. Each is laid out on the exact observation, and reduced motion draws them there directly |
| 34 | Animation: selected legend swatch | Highlight a chart line; its legend swatch briefly extends to its full width |
| 35 | Animation: back-control directional cue | Hover or keyboard-focus the back control in the bar on a fund or month screen; its arrow briefly nudges left |
| 36 | Animation: changed-month boundary | Choose a statement month; the summary border briefly confirms the change |
| 37 | Animation: restored-fund tone | Undo a fund removal; the restored card briefly changes tone |
| 38 | Interaction: adjacent statement navigation | Use Previous/Next on the phone month view. They follow recorded dates, skip absent months, and disable at the ends |
| 39 | Interaction: latest-statement shortcut | Use Latest to return directly to the newest recorded month |
| 40 | Interaction: reset chart inspection | Reset the inspected date and highlighted line together; the time range and axes stay unchanged |
| 41 | Interaction: copy a fund's ISIN | Copy ISIN on a fund page; a persistent live status reports success or an actionable clipboard failure |
| 42 | Interaction: fund-list search | Search holdings by name or ISIN on phone/desktop. A result count and empty state explain the filter; portfolio totals and charts remain unchanged |
| 43 | Main-navigation selection glide | Switch destinations; the shared selected surface moves horizontally on phones and vertically in the sidebar |
| 44 | Sidebar-toggle direction | Collapse/expand the desktop sidebar; the icon's divider slides to the frame and its chevron turns to point the way back |
| 45 | Source-chip hover boundary | Hover the source link with a fine pointer |
| 46 | Source-dot state settlement | An actual source tone change remounts only the dot for a short scale settlement |
| 47 | Toolbar-icon hover boundary | Hover the sidebar control with a fine pointer |
| 48 | Page-title arrival | Navigate between pages; only the new heading gets a short two-pixel arrival |
| 49 | Import-mode destination marker | Switch One statement/Whole history; the destination marker extends |
| 50 | Filter-result count cue | Change the search result count; only the count text receives a short fade |
| 51 | Active field label | Focus a labelled field; the label transitions to accent |
| 52 | Active field instructions | Focus a field with instructions; the instructions gain text contrast |
| 53 | Focused placeholder recession | Focus a field with a placeholder; its example becomes quieter while its label stays visible |
| 54 | Native file-picker hover | Hover the file input; its native picker button changes tone |
| 55 | Valid manual subtotal boundary | Complete valid values; the total gains a boundary without tweening the amount |
| 56 | Validation-label colour | Enter/resolve an invalid field state; its label transitions to/from error colour |
| 57 | Checkbox selection settlement | Check a checkbox; only the small native glyph settles |
| 58 | Radio selection settlement | Select a radio answer; its glyph settles within the unchanged label target |
| 59 | Action availability fade | An action enables/disables; opacity follows its actual state |
| 60 | Workbook-link underline | Hover or focus Open in Google Sheets; its secondary underline extends |
| 61 | Disclosure hover surface | Hover a disclosure summary with a fine pointer |
| 62 | Disclosure focus boundary | Keyboard-focus a disclosure summary; its boundary transitions in |
| 63 | Clipboard-result arrival | A real clipboard result updates text inside the retained live region |
| 64 | Search-empty explanation | A search with no matches reveals its explanation gently |
| 65 | Returning search rows | Newly matching rows appear; existing matching rows are not remounted |
| 66 | Review-ready edge | A ready/review panel appears with a short edge confirmation |
| 67 | Local-record summary settlement | The existing browser-only recorded summary settles after an actual local record |
| 68 | Chart-legend hover surface | Hover a legend action; its surface blends in |
| 69 | Chart-legend keyboard swatch | Keyboard-focus a legend action; its swatch nudges slightly |
| 70 | Highlighted readout label | Spotlight a line; its readout label changes tone, with amounts untouched |
| 71 | Date-pill roll | Explore chart dates; the pill glides to each observation and every changed character rolls in from the side the date came from |
| 72 | Axis labels around the pill | Axis labels under or beside the date pill fade out and back as it moves |
| 73 | Inspected date cue | Inspect another chart date; the date text receives a short fade |
| 74 | Pinned-bar outline | Retired 2026-12-06 with the bar pin (32): a selected month is shown by the shared card, pill and active bar |
| 75 | Bar keyboard hit surface | Retired 2026-12-06: the bars have no keyboard stop of their own; the month slider is the keyboard path |
| 76 | Inspected bar-month cue | Change the inspected bar month; only the month label fades |
| 77 | Allocation-dot hover/focus | Hover or focus an allocation link; its dot grows slightly |
| 78 | Allocation-dot press | Press an allocation link; its dot compresses |
| 79 | Ranking-bar hover contrast | Retired 2026-12-06 with the Gain by fund card |
| 80 | Ranking-track keyboard boundary | Retired 2026-12-06 with the Gain by fund card |
| 81 | Holdings-share inspection | Hover/focus a holdings row; its share fill gains contrast, retaining width |
| 82 | Holdings keyboard row surface | Focus a table fund link; the row surface follows the existing transition |
| 83 | Wide-table focus boundary | Focus a scrollable table region; its boundary appears |
| 84 | Phone holding-name focus/hover | Hover/focus a phone holding link; its name gains accent |
| 85 | Month-step arrow cue | Hover/focus Previous/Next; the arrow moves in the matching direction |
| 86 | Monthly fund-row focus boundary | Focus a fund link in the monthly phone view; its row gains a boundary |
| 87 | Source-status text change | Actual source/status wording updates with a short fade |
| 88 | Chart-reset availability cue | Begin chart inspection; the newly available reset action gets one edge cue |
| 89 | Account-result heading | A successful account result reveals its heading gently |
| 90 | Confirmed history progress | The fill transitions only to the actual number of confirmed saved statements; accessible counts update immediately |
| 91 | Google-consent waiting edge | A real waiting state produces a single boundary cue, without repeating pulses |
| 92 | Available-update arrival | An actual update notice enters from above; reload still requires the person's action |

## Behaviour limits

- No delay before navigation, saving, privacy changes or error display. No count-up amounts, invented progress, vibration, sound or automatic dismissal.
- Hover effects require a hover-capable fine pointer. Focus handoffs preserve the entered values; real Android keyboard appearance remains a device check.
- Reduced motion disables animations and transitions, including pseudo-elements such as the spinner and selection pill. All selections, focus changes, disclosures and chart controls remain functional.
- Chart spotlight changes opacity only. It does not filter series, refit axes, rewrite history or change any metric. Monthly pinning changes only the inspected observation.
- Save-state feedback uses `data-busy` rather than suppressing the live status region with `aria-busy`, so work announcements remain available.
- The additional 50 touchpoints share a small motion vocabulary. Most are hover/focus/state transitions, not entrance animations. There are no staggered animation queues, added timers, animation dependencies or repeating decorative pulses. The existing actual-work spinner remains the only repeating motion.
- Most added cues take 150-220ms and move at most 2px. Interactive transforms never change the dimensions of a financial bar, series, axis, amount or hit target. Native choice/slider glyphs can scale inside their existing hit regions.
- History progress animates a presentation width towards the actual confirmed count. It never advances while waiting for an acknowledgement; its accessible count and accompanying status update immediately. It is not a financial value animation.

## Shape and touch rules, 2026-11-08

A control keeps one shape through rest, press, selection and animation. These rules are in the shared layers, not per control:

- **Pressed state.** `interactions/controls.css` draws one translucent layer, in the control's own text colour, as that control's background image. A background is clipped by the element's border radius, so the pressed shape is the control's shape. It has zero specificity, so a control with its own pressed style replaces it. Fields take focus instead of a pressed layer.
- **No browser tap highlight.** It is a rectangle that ignores shapes, so `-webkit-tap-highlight-color` is transparent at the root and inherited. Before this, only `<button>` turned it off; links, summaries and labels (the dock among them) showed a rectangle before the rounded animation.
- **Hover only where a pointer can hover.** Every `:hover` style sits inside `@media (hover: hover) and (pointer: fine)`. An unconditional hover style sticks after a tap on a touch screen and looks like a selection.
- **An indicator takes its host's radius.** The sliding dock selection and the dock items share `--nav-radius`; the period selector's indicator inherits its container's radius.

Check, with forced `:active` over the Chrome DevTools Protocol at a phone width, on every distinct control of Portfolio, Fund, Month by month, Expenses, Import and Your data (28 distinct controls): the shape of each control against any pseudo-element that paints its selection, its tap-highlight colour, and whether a press changes anything. Before the fix: one indicator with a different shape (dock items were pills, their sliding selection an 8px rectangle, caused by a rule deleted during the 2026-11-08 redesign), 22 of 28 controls with the browser's tap highlight, 15 of 28 with no visible pressed state, and 11 hover rules not limited to hover devices. After: 0, 0, 0 (the remaining three are disabled controls), 0. This is a computed-style check in an emulated browser; it does not replace looking at a press on a physical phone.

## Verification

Run `npm run verify` for the full source and build gates. Browser acceptance additionally checks the numbered behaviours, range focus/shortcuts, add/remove/undo focus, chart spotlight with unchanged paths/ticks, monthly pinning, draft retention, narrow-layout overflow, and reduced-motion computed styles. Record actual results separately from physical Android/WebAPK, screen-reader and live Google testing.

Local browser evidence (headless desktop Chrome, synthetic portfolio, 2026-11-03):

| Check | Result |
| --- | --- |
| Inventory has 32 sequential unique entries | PASS |
| Range End, Home and wrapping Left selection, focus and pill transform | PASS |
| Legend highlight/reset, with identical line paths and axis tick text before/after | PASS |
| Monthly bar Enter to pin, pointer leave retention, Space to release | PASS |
| Add focus, remove-to-undo focus, restore-to-field focus | PASS |
| Reduced-motion computed animation/transition styles, including spinner pseudo-element | PASS |
| Manual draft, removal undo, review/back and movement-answer retention | PASS |
| Five main screens at 320/390/430/844/1440px, narrow touch-target checks, short viewport and doubled root text | PASS: the prior mobile layout checks remain green |

Physical touch feel, Android software-keyboard behaviour, screen-reader announcements and live Google saving are NOT RUN here. The feedback layer also needs a visual judgement on the actual phone; a computed-style or synthetic interaction check cannot establish that it feels right there.

Follow-up for additions 33-42 (same local synthetic environment): the inventory check passes with 42 unique sequential entries, exactly five new animations and five new interactions. Browser checks pass for Previous/Next end boundaries, Latest, search/no-result/clear, chart reset with unchanged geometry, and clipboard success/failure feedback using a stubbed Clipboard API. Computed animation names confirm crosshair, swatch, month summary and undo feedback; actual Tab/Shift-Tab focus confirms the back-arrow cue. Reduced motion disables restored-card animation. The prior motion/focus and five-width mobile checks also pass. Native clipboard permissions and physical Android clipboard use remain NOT RUN.

## Evidence for the further two sets of 25

The inventory/source-marker check confirms exactly 50 additional touchpoints, numbered 43-92, and 92 total entries. The implementation adds no dependencies, timers or financial calculations. The new motion module is separate from the original interaction layer and uses the same semantic tokens.

Local headless Chrome with synthetic portfolios checks:

- The moving main-navigation surface finishes within 2 CSS pixels of the selected link's centre on phone and desktop, in the appropriate direction. Its count comes from the actual navigation entries, not a fixed number of destinations. Links share their row height so enlarged labels do not detach the indicator.
- Manual totals gain readiness only when valid, with 180ms boundary, label and instruction transitions. Amount text changes immediately.
- Reduced motion leaves zero running document animations and zero transition duration on the navigation indicator, native file button and native slider thumb. Native-control pseudo-elements have explicit overrides.
- A presentation-only progress fixture finishes at exactly the supplied confirmed fraction. This checks the fill, not a live history import; the production fraction is supplied by the existing confirmed-save callback, with no simulated increments.
- Earlier keyboard, chart highlight/reset and unchanged geometry, pinning, copy-feedback stub, add/remove/undo focus, draft retention and five-width mobile checks are rerun. Visual inspection uses the actual production renderer with synthetic data.

This evidence does not measure frame rate on the person's phone or prove physical Android smoothness, screen-reader use, native clipboard consent, actual Google sign-in/waiting, history saving or service-worker update arrival. Conditional feedback for those journeys is implemented but its live-provider/device acceptance remains pending. No new support claim follows from the number of motion touchpoints.

## Evidence for shared surface feedback

Local production build, headless desktop Chrome and touch emulation, synthetic portfolios, 2026-11-04:

- All four gain cards finish their hover at a two-pixel lift with the shared edge/elevation. Available sparkline fills gain emphasis, including when the portfolio has an unavailable year-on-year metric.
- Allocation legend hover and keyboard focus highlight the matching segment and show the same formatted share as the legend. Keyboard focus replaces an earlier pointer selection; pointer exit retains any focused fund; leaving both restores the count. Segment focus has a visible stroke and Enter opens its fund. Touching a segment also opens its fund.
- Amount text, allocation path data, line path data and axis tick text are identical before and after inspection. No browser page errors occur.
- Portfolio, month, import, history and account screens have no page-level horizontal overflow at 320, 390, 430, 844 and 1440 CSS pixels. Touch emulation covers typical, single-fund, many-fund, different-fund and empty portfolios; all allocation legend targets measure at least 48 by 48 pixels.
- The 100-percent centre label fits inside the ring in dark mode and at doubled root text size on a 320px viewport. Allocation typography follows its actual container width.
- Reduced motion has zero running document animations, zero panel/segment transition durations and no stat-card translation, while focus/selection remain functional.

These checks exercise the actual local production renderer, with service workers blocked to ensure the tested build is current. They do not establish physical Android feel, other browser-engine support, screen-reader announcements or live Google integration.

## Motion refinement, 2026-11-10

The owner's request adds 42 touchpoints to the existing system in `src/interfaces/web/shared/ui/motion/`. These use the existing duration, distance and easing tokens. State transitions reverse from their current rendered position when interrupted. There are no delayed controls, staggered financial rows or interpolated amounts. Privacy values still disappear immediately. Hover feedback is restricted to fine pointers; focus outlines remain immediate.

| Group | Count | Implemented touchpoints, in source order |
|---|---|---|
| Animations A1-A5 | 5 | Main screen arrival; toolbar arrival; expense review/conflict arrival; expense state settling; jump navigation arrival |
| Transitions T1-T17 | 17 | Shell theme; toolbar surface; main navigation surface; card surface; chart surface; hero surface; segmented surface; jump buttons; expense inputs/selects; expense state; week buttons; record buttons; recovery buttons; notice tone; error tone; review tone; native disclosure opening and closing |
| Microtransitions M1-M15 | 15 | Navigation label; navigation icon; collapsed sidebar icon opacity; allocation name; allocation dot; chart swatch; chart legend control; expense field label; expense input suffix; optional expense label; jump button lift; date control press translation; recovery icon press; workbook link underline offset; skip link reveal/release |
| Microinteractions I1-I5 | 5 | Expense field focus coordinates label/suffix; jump control hover/focus lift; date control press/release nudge; recovery icon press/release compression; week/record row hover and keyboard inspection |

The five animations run once per mount, for 220-380ms, starting at 85% opacity or 98% scale with at most 2px travel. Containers receive arrival/theme treatment; on fine pointers, cards also lift two pixels and brighten their edge (2026-11-19, see the last section). Existing controls retain their 48px hit areas.

Disclosure height and opacity animate together through `::details-content` with `interpolate-size` and discrete `content-visibility` transitions. The feature is guarded by `@supports`; unsupported browsers retain native disclosure behavior. The existing child arrival is suppressed in supporting engines to avoid competing reveals. Closed content retains native focus/accessibility semantics. Reduced motion disables the new animations and transitions, including the native disclosure pseudo-element, and removes the added press/lift translations.

Validation: `npm run verify` passed locally on 2026-11-10 (repository, contributors, punctuation, TypeScript, ESLint, tests, Pages composition, production build, PWA and Apps Script bundle checks). Production synthetic-demo browser capture uses `npm run capture:readme` with a fresh headless Chrome profile and local-only requests. This checks light/dark portfolio and expense screens plus a phone-size portfolio, overflow, runtime errors and settled animations; it does not prove motion quality or physical-device behavior. Physical Android/iOS, screen-reader, deployed-origin and other-engine motion checks remain NOT RUN.

Targeted local Chrome CDP check on the same production artifact: with `prefers-reduced-motion: no-preference`, opening the setup disclosure, waiting 450ms, closing it and sampling after 80ms retained a 165.25px content box at opacity 0.308, confirming an intermediate exit state. Reopening during the exit completed successfully. Switching to reduced motion produced a 0s disclosure transition and no running document animations. The five standard captures use reduced motion for stable screenshots; they are layout evidence, not animated recordings. The phone capture was visually inspected. This one disclosure sample does not establish smoothness for every workflow or browser.

## Page and notice exits, 2026-11-10

The owner's follow-up requests smooth exits as well as entrances. This supersedes the earlier no-navigation-delay rule only for a short presentation exit: a normal page change waits for the existing 180ms short-duration token before replacing the screen, then gives the incoming landmark a matching 180ms fade and two-pixel settlement. Saving, privacy changes, validation messages, financial confirmation and recovery rules remain immediate and unchanged.

`shared/ui/use-page-motion.ts` keeps one live page mounted. The outgoing main landmark becomes inert during its fade; navigation remains available. Repeated navigation replaces the pending destination, so intermediate screens and their effects do not mount. Returning to the current route cancels the pending exit. Browser back/forward use the same path. Focus moves to the incoming main landmark after replacement. Starting a new exit during an arrival samples the current opacity and transform before cancelling that arrival. Reduced motion, backgrounding or the privacy control settles pending navigation immediately; a bounded fallback prevents a lost animation event leaving the page inert. Unmounting cancels motion without committing a queued destination. Browsers without the animation API navigate immediately.

`shared/ui/presence.tsx` retains an outgoing notice only until its height and opacity have transitioned out. It immediately makes dismissed content inert and hidden from assistive technology. It retains the last content when its owning state clears, so an undo or success message does not turn blank midway through its exit. Returning notices reverse from the current height/opacity. The wrapper and small additive translations of subsequent grid items remove the remaining row gap smoothly, then release the translations in the same paint that removes the row. Removed content and timers are cleared, and reduced motion removes the notice immediately. No automatic dismissal or new financial action is introduced.

Applied to shell update/demo/connection/draft warnings, account connection/check/organization results, import recorded notices, batch-import messages, manual-entry recorded/undo notices, and expense connection/pending/conflict/weekend/future notices. Existing owner-managed focus handoffs remain intact. Financial review forms, confirmations and uncertain-write recovery controls retain their existing lifecycle and consent requirements. The page-level arrival replaces the redundant per-screen container arrival; individual control and chart feedback remains.

`shared/ui/motion-timing.ts` converts CSS token durations from either milliseconds or seconds for the animation API and timer cleanup. Production CSS optimization serializes `180ms` as `.18s`; parsing only the numeric part would make an exit effectively instantaneous and remove notices prematurely. Regression tests cover both forms.

Verification uses `npm run verify`, the new controller/timing unit tests, and an isolated headless Chrome run against the production synthetic demo. Browser checks cover actual intermediate page/notice exit states, incoming focus, rapid navigation, cancellation, browser history, privacy interruption, notice entry, undo restoration, notice reversal, final spacing, cleanup, reduced motion including a mid-exit preference change, draft-lock preservation, and desktop/phone layout. Evidence and exact results are recorded below after the final run. Screen readers, physical devices, Firefox/WebKit and deployed-origin motion remain NOT RUN; synthetic rendering is not live Google verification.

Final local result: **PASS**, Node 26.13.0, 2026-11-10. `npm run verify` passed all 67 Vitest files / 856 tests, plus repository/contributor/punctuation checks, types, lint, Pages composition tests, production build, icon/PWA checks and Apps Script bundle verification. Eight added unit cases cover the timing conversion and page-motion lifecycle. The production-browser probe at `/tmp/foliodash-exit-browser.ts` passed **22 assertions** in fresh headless Chrome with all page requests restricted to the local preview and service workers bypassed. It also completed the five standard light/dark desktop and phone captures; the desktop expense capture was visually inspected. The final notice spacing check measured less than 0.04px movement between the near-complete collapse and removal in the diagnostic run, after correcting a reproducible 16px gap jump. The final probe also confirms a notice dismissed under reduced motion stays removed when motion is re-enabled. Browser probe scripts/logs/captures remain local and are not public source or live-provider proof.

## Coverage replaces animation quotas, 2026-11-10

The owner requested perceptible feedback on every interactive element. [Interaction coverage](../design/interaction-coverage.md) now owns the live source inventory, shared control contract, state review and missing opportunities. The numbered additions above remain historical implementation notes and do not establish current coverage. `shared/ui/control-feedback.css` supplies a final semantic baseline for actions, fields, native choices/sliders, chart marks/inspection and scroll regions. Existing transform-based press rules use the shared individual scale to avoid double compression. Reduced-motion tokens neutralize movement even under specialized selectors.

Period charts on Portfolio and Fund remain mounted when the range changes, preserving the selector's sliding indicator and keyboard focus. Only the updated plot receives a short opacity cue. Its readout, tick labels and table update immediately, and its plotted coordinates are exact at rest; since 2026-11-19 the drawn lines also morph between the old and new axes during the change (see the last section). Repeated changes continue from the current opacity. Active-period reselect does not restart the chart. Explicit RTL positioning keeps the pill aligned with its option. The production browser audit and source-inventory check are committed tooling and CI gates, rather than temporary probe scripts.

## Dynamic charts and card feedback, 2026-11-19

The owner chose three options for the motion questions: morph charts on a period change, keep first paint immediate, and give cards a subtle fine-pointer hover. The owner's standing request of 2026-11-04 for purposeful microanimations under the interaction and web-quality contracts still applies.

- **Chart morph.** When the chart period changes, the drawn series layer of each period chart (Portfolio performance, the analysis chart, and the Fund chart) animates from the previous axes to the new ones over `--duration-medium` with `--ease-standard`. The motion is one affine transform, derived from the two charts' exact axis bounds (`geometry-morph.ts`), so it reaches the new geometry exactly. The settled chart is the geometry computed for the new period, with no transform. Readouts, tick labels, the table and inspection use the exact values at all times.
- **Sparkline morph.** The three trends under Changes reshape the same way when the period changes, and (Holdings carries no per-fund trend; Value of each fund is where each fund's line is read.)
- **Monthly change in gain.** When the period changes, the bars for months that stay glide to their new places, months that appear fade in, and the zero line moves with the axis. Each bar is moved by one affine map from the old value axis to the new one (`bar-morph.ts`), so it settles exactly where the new period draws it. A second change during a glide cancels that glide and draws from rest.
- **Figures do not move.** No headline figure depends on the period: the period changes the charts and the trends beneath the figures. The planned figure tween therefore had no target and was not built, rather than adding an unused animation. Figures on a fund change or a sync are not covered by this decision.
- **Card hover.** On `(hover: hover) and (pointer: fine)`, a card lifts by `--motion-lift` and takes a brighter edge (`--color-card-edge-lift`) and a lifted shadow (`--shadow-card-lift`). Its content does not move inside the card, and keyboard focus is unaffected. Reduced motion keeps the edge and removes the lift.
- **Holdings re-sort.** Re-sorting the holdings glides every row to its new place over the standard duration, all rows together and with no stagger. The phone list does the same. Each row keeps its own text and figures, which move as a whole; a glide still running is carried into the next one, so a second sort does not jump. Reduced motion re-sorts at once. The search and the closed-fund fold change which rows exist and do not glide.
- **Unchanged.** First paint still presents the whole shape. Privacy values still hide immediately. Reduced motion (CSS and the morph's own `matchMedia` check) starts no morph. Browsers without the Web Animations API draw the new period at once. Expense inspection keeps its no-tween rule (see Entry and review rules in `work-expenses.md`).

Evidence, 2026-11-19: `npm run verify` passed (125 test files and 1,272 tests, the build, PWA and content checks). `npm run audit:interactions` passed 141 journey assertions and 915 control samples across 27 states, up from 128 before this decision. Two of the new checks cover the holdings trends and the monthly bars on a period change. The morph and hover checks: a period change starts a running morph on the drawn series layer; the morph settles to no transform; the path data stays exact; reduced motion starts no morph and leaves a hovered card unlifted. Hover feedback is restricted to fine pointers, so the audit asserts the lift only where the renderer reports a fine pointer (a hovered card lifts by `-2px` with an inset edge), and asserts that a hovered card stays unlifted where it reports none. The Linux headless Chrome that CI uses reports no fine pointer, and CDP emulation cannot change that, so the lift itself is verified locally, not in CI. CI failed twice on the hover check before this change: first on a fixed 260ms delay, then on a wait for the lift that never came, because the runner had no fine pointer. `npm run audit:reduced-motion` (14 screens, 42 checks), `npm run audit:accessibility` (28 screens), `npm run audit:checkpoints` (18 assertions) and `npm run audit:overview-signals` (7 assertions) also passed. Chrome in this pane does not advance animation time while a script runs, so the mid-morph frame was checked by pausing and seeking the real animations. The holdings checks cover a desktop re-sort: every gliding row shares one duration with no delay, keeps its text, the Value header reports the order it now follows, and the rows settle with no transform. Reduced motion re-sorts at once, and the phone list glides to its new order. `npm run audit:reduced-motion`, `npm run audit:accessibility`, `npm run audit:checkpoints` and `npm run audit:overview-signals` passed again after the holdings change. Physical devices, other engines, screen readers and the owner's judgement of timing remain unverified.


## Staggered page sections, 2026-11-21

An external public dashboard demo was observed in desktop Chrome on first load and when navigating to Home. Its sections rise individually with staggered fades and a slight scale change. FolioDash adopts the sequence and upward motion within its own page structure. Sections start 18px lower and settle over the shared navigation duration of 450ms, with a 45ms interval capped after the sixth section. This applies on a direct open and when a new route mounts. Sections stay fully opaque and charts retain their exact plotted geometry (UXC-5, UXC-12). The Astryx Portfolio Dashboard reference already recorded in [Astryx reference](../design/astryx-reference.md) informed the existing hierarchy, which the arrival follows in DOM order.

This supersedes the incoming landmark fade described in the 2026-11-10 entry. The outgoing page keeps its short inert exit and latest-destination handling. CSS owns the section arrival, so a deferred screen's sections animate when they appear. The shell and navigation stay mounted, and figures remain readable as soon as a screen renders.

The production synthetic audit `npm run audit:portfolio-polish` inspects the actual first frames on a cold Portfolio open and on Portfolio → Activity → Portfolio, including delay order, section movement and visibility. `npm run audit:interactions` checks exit and navigation behaviour, and `npm run audit:reduced-motion` checks the static preference at desktop and phone widths (UXC-13). Physical devices, screen readers, other browser engines and deployed-origin motion remain open (STD-11).

## Text, figures and chart arrivals, 2026-11-21

The owner extended the external dashboard reference to staggered text, count-up figures and graphs growing from zero on open and route entry. This supersedes the immediate visual figure/chart first-paint choice in FD-028. Section headings and supporting text settle separately. The canonical figure text keeps its layout and accessible value throughout. Only the visible count changes, starting from zero and ending on the exact formatted figure. Offscreen figures, missing values and reduced-motion settings show their exact presentation immediately. Privacy masking removes transient amount text immediately.

Vertical marks grow from the zero line when the axis includes zero and from the closest visible edge on auto-scaled charts. Horizontal bars grow out from their origin and the allocation ring expands from its centre. The underlying series, gaps, axes and final geometry still use the canonical renderer (UXC-5, UXC-7, UXC-12). Period changes retain their existing morphs. The [Astryx Portfolio Dashboard reference](../design/astryx-reference.md) supplies the existing grouping. The timing and sequence adapt the observed external-dashboard behaviour to those groups.

> Amended 2026-11-26 by FD-029 ([Polished by default](../design/polished-by-default.md#phase-4-record-2026-11-26)): figures count and charts grow in full on a cold open only; a page entered from inside the app arrives as one quicker gesture, and text fades without a second rise. A figure that changes while it is shown is cued, never counted ([phase 7](../design/polished-by-default.md#phase-7-record-2026-11-26)).

## Stable reload and coordinated arrival, 2026-11-21

The external-dashboard comparison and the existing Astryx Portfolio Dashboard hierarchy informed the entrance sequence. Cards, text, counters and chart marks share a gentler 560ms easing curve and a 55ms stagger. Each count keeps a fixed numeric footprint throughout the animation. The existing privacy and reduced-motion rules apply (UXC-5, UXC-11, UXC-12, UXC-13).

The initial render now measures chart dimensions before paint and gives already-visible notices their full space immediately. A notice that opens later still uses the existing entry and exit feedback. The production Chrome regression checks cold opens and hard reloads for Portfolio, Activity, Work expenses and Month by month at desktop, tablet and phone widths. It checks both layout-shift events and panel geometry so movement below the viewport is also detected. Work expenses opens on a synthetic Saturday to exercise the initial weekend notice. Run `npm run audit:reload-stability`.
