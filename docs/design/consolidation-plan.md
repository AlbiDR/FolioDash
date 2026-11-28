# Consolidation plan

Status: **Direction accepted 2026-11-28: the owner delegated the choice of amendments to the assistant ('you choose what's best'). The choices are in the next section. No code is changed yet; each amendment is made in its authoritative document in the phase that needs it, and the owner can reverse any of them.** Owner direction: move from feature building to consolidation, so that the product reads as one composition with a deliberate hierarchy, not a patchwork of features that took the space they found. This record proposes; it changes none of the contracts it names until the owner decides each amendment.

Authority: [UI system](ui-system.md), [Depth and hierarchy](depth-and-hierarchy.md), [Motion layer](motion-layer.md), [Interaction coverage](interaction-coverage.md), the [web quality contract](../operations/web-quality.md) and the [Astryx reference](astryx-reference.md). FolioDash's privacy, financial geometry and reduced-motion rules stay in force.

## How this was produced

Nine read-only research passes on 2026-11-28, one per source: Astryx, Modern Web Guidance, UnSlop, BoardUI, Bklit, BeautifulUI, Transitions, Bencho and KokonutUI. Each looked at its source and compared it with FolioDash, using the published synthetic-data demo or the CSS. No source code, asset, font or dependency was copied or installed, and no real data was used. Standard set by the owner: a source is useless only when we gain nothing from it, contracts may be amended when a real gain needs it, and polish is rebuilt natively in Preact, Vite and our tokens, so a source's framework is no reason to drop an idea.

Limits of the evidence: dark mode and Chrome only, mostly 1440px; light mode, hover and press states and phone widths were largely not measured; motion numbers come from computed styles, not watched playback; four passes compared against our CSS rather than the rendered demo.

## What the passes agree on

| Finding                                                                                                                                                        | Sources                                           | Evidence                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| Controls and rows are large for desktop: 48px controls, 74px list rows, 54 by 48px segmented pills. References use 32 to 36px visual controls.                 | Astryx, BoardUI, BeautifulUI, KokonutUI           | Measured                                                                   |
| The spacing scale has no 12px step, so authors write 0.6 to 0.9rem literals, and there is one `--section-gap` where Astryx has local, group and section tiers. | UnSlop, Astryx, Modern Web Guidance               | 66 literal spacing uses against 405 token uses; 28 distinct literal values |
| Too many radii, heading sizes and hover durations: five radii, headings from 14 to 24px, hover durations of 100, 180, 220 and 380ms.                           | Astryx, UnSlop, KokonutUI                         | Measured                                                                   |
| Cards combine a shadow and an inset ring, and nested panels sit inside cards.                                                                                  | Astryx, KokonutUI                                 | Matches open question 2 in Depth and hierarchy                             |
| Exit motion equals enter motion; references run exits at about 60 to 70 percent.                                                                               | Transitions, Astryx                               | Computed styles                                                            |
| Charts need one inspection language: tooltip anatomy, one linked readout, neighbours dimmed on selection.                                                      | Bklit, KokonutUI, Bencho                          | Rendered, partly                                                           |
| No shared anatomy for status, rows, tables and validation errors.                                                                                              | BeautifulUI, BoardUI, Astryx, Modern Web Guidance | Rendered and read                                                          |

## Corrections from reading our own records

Two proposals from the passes conflict with decisions already taken, and are dropped or reshaped here:

- **Delta chips and status pills.** The 2026-11-28 polish pass deliberately turned gain and loss into signed coloured text and Activity's Complete and Partial pills into a status dot and word. The BoardUI delta chip and the BeautifulUI status pill would reverse that. Not proposed. A glyph beside the sign is a separate small question for the owner.
- **Weights.** The bold weight token already equals the semibold value, so nothing renders heavier than 600. The remaining work is to delete the duplicate token and unify heading recipes, not to cap weights.

## Proposed contract amendments

Each is for the owner to accept, change or refuse. The 48px target rule is stated in both the UI system and the web quality contract, so amendment 1 changes both.

1. **Control size.** A 32 to 36px visual size with a 48px hit area, on fine pointers at 1024px or wider only. Touch and phones keep 48px (measured at 375px: 53 controls at 48px, neighbours already 0 to 2px apart). A 48px hit area on a 32px visual reaches 8px past each edge, and on desktop 37 of 75 main-area targets have a neighbour within 12px, so the extension must be capped at half the gap and stacked rows and segmented groups need 16px spacing or a 40px minimum. This is a medium change, not a small one.
2. **Spacing.** Add the 12px step and three tiers (local, group, section) over the single `--section-gap`.
3. **Type roles.** One heading recipe per level, `--leading-tight` near 1.3 for titles that wrap, one card title size, duplicate weight token removed.
4. **Elevation.** Three depth tiers (flat, card, hero) and one edge language per surface, answering open question 2 in Depth and hierarchy. The glass material stays as chosen by the owner.
5. **Motion.** Exit at about 60 to 70 percent of enter, a real layer entrance, a direction-aware page change, one hover duration, and figure swaps limited to transform and opacity. Blur never touches figures.
6. **Interaction.** Validation shows after the first blur or submit, the focus ring does not move the control, and a compact desktop tier is named.

## Choices made on the owner's delegation

| Amendment | Choice | Reason |
|---|---|---|
| 1. Control size | Accept, desktop fine pointers only, made in phase 3 | Four sources agree; touch keeps 48px; the hit-area overlap needs the phase 3 spacing work first |
| 2. Spacing | Accept, made in phase 1 | Measured literals fill the missing 12px step |
| 3. Type roles | Accept, made in phase 1 | Heading sizes and leading differ per card; the weight cap already holds |
| 4. Elevation | Accept, made in phase 2 | Answers open question 2 in Depth and hierarchy; glass material kept |
| 5. Motion | Accept exit asymmetry, one hover duration, a real layer entrance, figure swaps limited to transform and opacity. Defer the direction-aware page change: the page transition shipped in the Polished by default phase 5 and has no measured fault | Smallest change that closes the measured gaps |
| 6. Interaction | Accept validation after first blur or submit, and a focus ring that does not move the control. Defer a shared hover indicator | Both accepted items are measured gaps; the indicator is cosmetic |

Refused: count-up or rolling digits on financial figures (cosmetic, against immediate updates), and the hold-to-confirm button (needs a bounded-fill exception for a cosmetic gain).

## Phases, in layer order

Each phase ends with a green `npm run verify`, a rendered audit, a local `npm run capture:readme`, and its own record here. Phases 1 and 2 change little that is visible; phase 3 is the largest.

1. **Tokens.** One radius set (controls, with pills staying 999px by an explicit rule for which controls are pills; 16 cards; the shell lowered from 20px to 16px; nested panels with a documented 8px floor, since outer 16 minus padding 16 would be 0), the spacing ladder and tiers, type roles and leading, one hover token, exit tokens, a density axis, a chart token set. Replace the off-grid literals in `app/styles/controls-and-charts.css`, `shell.css`, `review-and-your-data.css`, `tables.css` and `page-chrome.css` first.
2. **Elevation and containment.** Three tiers, one edge language, de-box the nested chart panel and the Portfolio support stack.
3. **Control rhythm and shell.** The compact desktop controls, sidebar groups with Your data pinned at the foot, segmented and tab sizing, one table header and row recipe, hairlines between rows, a soft edge shadow on a pinned column only while scrolled.
4. **Shared anatomies.** One row anatomy, one stat tile, one validation error rule across the five forms, and a native dialog and popover tier when the first overlay is needed.
5. **Charts.** A refined tooltip anatomy (it exists as `.chart-inspection-tooltip`: 224px, 4px 8px padding, 8px radius, solid fill, no total, no swatches; the proposal is a date header, series dots beside labels, roomier padding about 8px 12px and muted labels over brighter values; blur only if the reduced-transparency path is kept), a solid crosshair fading at its ends as a weak option (point halos already exist), one linked inspection readout across the Performance card, dimming of unselected marks, one first-draw reveal capped near 600ms. Geometry stays exact and canonical. Smoothed lines, dashed grids, swell under the cursor and data marks that move are rejected.
6. **Motion.** Apply amendment 5, then one audit for stray durations and curves.
7. **Import review.** A before and after treatment with a change count in the review, keeping the consent and recovery path and never showing an estimate as a fact.

## Rejected on evidence

Curved lines (would invent values between statements), dashed grid (dashes already mean Net invested), blur on figures, a keypad for expense entry, wake and ASCII effects, gauge, heatmap and meter (no matching data), a quota meter (no limits in the product).

## Phase 1 record, 2026-11-28

**Done.** Tokens: the 12px step (`--space-2-5`), the tiers (`--space-local`, `--space-group`, `--space-section`) with `--section-gap` kept, `--time-hover` and `--time-exit` (both unused, no value changed), `--leading-title` (unused), `--weight-bold` removed (a pure alias of 600; ten stylesheets and the portfolio study moved to `--weight-semibold`), and `--shape-xl` 20px to 16px for the shell. Replaced in `shell.css`: the nav padding, brand padding, nav link padding, a 4px gap and a 0.75rem gap; in `controls-and-charts.css`: the donut margin, the legend padding, the perf row gap; in `review-and-your-data.css`: the account section gap, the plain list indent, the steps margin and the build stamp margin; in `tables.css`: three 0.5rem values and the matrix cell padding; in `page-chrome.css`: the status chip and the privacy toggle.

**Not replaced, because a box would move by more than 2px (each is a decision for you).** Measured as a same-state before and after on the local build, so these are the edits that were tried and reverted: the holdings table cell padding `0.7rem` (to 12px: +1.6px a row, and the rows add up to a drift of up to 45px lower on the Portfolio page at 375px together with the next item); the `.perf` gap `0.15rem` and `.perf-row` padding `0.45rem` (seven rows each +1.6px, about 21px over the card); the list gaps `0.6rem` in `.plain-list` and `.steps` (to 8px: 3.2px over three items); the `.legend a` gap `0.6rem` (name shifts 1.6px and widens 3.2px at 1440px); the segmented button padding `0.8rem` and link padding `0.9rem` (the Activity status control narrows by 4.8px). Left because they are not on the ladder and are not whole-pixel rhythm: 2px and 3px nudges in the segmented control and nav list, `-1px` visually hidden margins, `0.1rem` nav link gap (a 2.4px shift), the 1.25rem values (a 4px shift either way), `2.25rem` and the `6.5rem` bottom navigation clearance.

**Evidence.** Computed before and after on the local production build with synthetic data and no service worker, same state for both, all five screens. At 1440px and at 375px no page height changed and no box moved by more than 1.6px (the largest was 1.6px). Portfolio padding and gap values off the 4px grid: 412 of 2,582 down to 404 at 1440px; 562 of 2,381 down to 558 at 375px; distinct padding values 15 to 14 at 1440px and 13 to 12 at 375px. The first comparison against an earlier snapshot was invalid because the update notice and a changed Expenses state shifted pages by up to 62px, and is not used.

### Phase 1b record, 2026-11-28

**Tidy.** `--shape-xl` is now an alias of `--shape-lg`, with the shell comment kept above it. `--space-2-5` keeps its name: the naming contract has no rule for fractional steps, and the other spellings considered (`--space-12`, `--space-3-`) read worse than the gap it fills.

**Decisions on the nine reverted replacements**, by the owner's delegated rule: apply when no audited target falls below 48px or changes a 48px target, no page height moves by more than 8px at 1440 or 375px, and the rendered, accessibility and interaction audits stay green. Measured as a same-state before and after on the local build (synthetic data, service worker unregistered, update notice dismissed).

| Replacement | Decision | Measured shift |
|---|---|---|
| `.plain-list` gap `0.6rem` to 8px | Applied | Your data 3.2px shorter, no target affected |
| `.steps` gap `0.6rem` to 8px | Applied, unmeasured: the Import review is not rendered by the demo | Not measured |
| `.legend a` gap `0.6rem` to 8px | Applied | Name moves 1.6px and widens 3.2px; no height change |
| `.segmented button` padding `0.8rem` to 12px | Applied | Each button 1.6px narrower; the six-button period selector is 9.6px narrower at 1440px and the Activity status control 4.8px; every button stays wider than 48px |
| `.segmented a` padding `0.9rem` to 16px | Applied | No audited screen renders one |
| `.holdings-table td` padding `0.7rem` | Kept: sub-grid exception | Rows +1.6px each; with the recent-history tables the Portfolio page was 38 to 86px taller at 375px |
| `.perf` gap `0.15rem` and `.perf-row` padding `0.45rem` | Kept: sub-grid exception | Seven rows, about +21px over the card at 375px |

Also applied: the `.pill` horizontal padding, the details marker margin, the review adjustments indent, the field select padding, the phone matrix cell padding, the statement table inline padding and the nav list gap. Tried and kept as sub-grid exceptions: the `.pill` vertical padding `0.1rem` (+4.8px on pills in table rows), the nav link gap `0.1rem` (grew the mobile nav links by 2.4px, which touches the 48px targets), and the `0.1rem` gaps in the chart readout and chart values table (+2.4px each; chart text is left alone). Left as they are: the segmented control's 2px and 3px nudges, the `-1px` visually hidden margins, the `1.25rem` values (4px either way), `2.25rem`, the `6.5rem` bottom navigation clearance and the `0.65rem` details marker margin in a motion stylesheet.

**Ratchet.** `verify:style` has no spacing-literal ratchet: it holds zero-tolerance rules for motion and colour literals, with no record of exceptions. A spacing rule would be a new rule with its own record under STD-6, which is the new check family the work order excluded, so none was added. Literal spacing declarations now: 31 before this pass, 20 after, counting the exceptions above.

**Numbers, 1440px then 375px, off-grid padding and gap values over all padding and gap values.** Portfolio 404 of 2,582 to 372; 558 of 2,381 to 550. Expenses 4 of 319 to 4; 12 of 317 to 12. Activity 16 of 227 to 10; 18 of 228 to 18. Import 16 of 116 to 8; 16 of 117 to 16. Your data 8 of 98 to 4; 16 of 99 to 12. What stays off the grid is mostly the kept table cell padding and the fluid tokens (`--card-padding`, `--page-inset`, `--gap` are clamps by design). Page heights are unchanged on every screen at both widths except Your data, which is 3px shorter. No audited target changed its 48px size.

**Evidence.** `npm run verify`, the interaction, rendered, accessibility, portfolio polish, reduced-motion and choreography audits, and `npm run capture:readme` passed. Not verified: the Import review and the steps list, other engines, light mode, physical devices and screen readers.

## Phase 2a record, 2026-11-28 (elevation and containment, Portfolio only)

**Done.** Three depth tokens (`--depth-flat`, `--depth-card`, `--depth-hero`) with `--edge-card`, set per theme in `shared/tokens.css`. The `.card` and `.chart` base rules read `--card-depth` with their earlier ring plus shadow as the fallback, so only the Portfolio, which sets it on `.portfolio-dashboard`, changes. The hero takes the hero tier (one soft shadow, no ring). De-boxed: the Performance readout (a bordered panel inside the chart card) is a row with one hairline; the chart card gradient is removed; the chart tools and values panels are hairline sections with the scroll region keeping its edge; the Allocation card tint is removed; the phone sparkline box is removed. Not changed: the glass shell and jump bar, the sample notice strip (already one hairline and a fill, a single edge language), control heights, motion values, chart geometry, TSX. At 1440px the support stack already had no card-in-card (it separates its rows by hairlines), so nothing there needed removing.

**Numbers, 1440px and 375px, dark and light (same in all four unless noted), Portfolio only, service worker unregistered and update notice dismissed.** Distinct box-shadow values 3 to 4 (the hero gained a shadow and the combined ring plus shadow became a ring, so the count rose by one while no surface mixes two edge languages now); surfaces combining a ring and a shadow 10 to 0; distinct large fills 7 to 5; surfaces nested inside another surface at 1440px 8 to 2 (the remaining two are the period selector's control background and one data fill), at 375px 101 to 97. The card edge contrast before and after is in [Depth and hierarchy](depth-and-hierarchy.md#amendment-4-accepted-2026-11-28-phase-2a-portfolio-only). Screenshots before and after sit in the working session's scratchpad, not in the repository.

**Evidence.** `npm run verify`, the interaction, accessibility, portfolio polish, reduced-motion and choreography audits and `npm run capture:readme` passed. `npm run audit:rendered` failed on one Firefox browser test, `donut-inspection.test.tsx` (the inspected slice's measured geometry, by 0.8 to 1.5px); the same test failed identically on the previous commit with these changes stashed, so it was not caused by this phase, and the test-only fix `a6ea6b3` settles it. Not verified: the hover lift edge by eye in light mode, other engines, physical devices and screen readers. The inventory and screenshots were taken with the light card edge at 24 percent; the final value is 25 percent (1.51:1 against the page).

## Phase 2b record, 2026-11-28 (the depth tiers on the other screens)

**Done.** The tier selection moved from the Portfolio to the shared rule: `--card-depth` is the card tier at the root, `.card` and `.chart` read it with no ring-plus-shadow fallback, and the lifted card edge is tinted from the card edge everywhere. The hero rule (Portfolio and Fund) takes the hero tier, and so does Expenses' yearly ink card (`.expense-annual`, the one inverted summary there). The chart tools and values panels are hairline sections on every screen that has them (Portfolio and Fund), moved from the Portfolio-only rule to the shared chart stylesheet; the scroll region keeps its edge. Not changed: control heights, motion, TSX, chart geometry, copy, figures, privacy.

**Numbers (1440px and 375px, dark and light, identical except where two are given), Portfolio untouched since 2a.** Surfaces combining a ring and a shadow: Expenses 5 to 0, Activity 3 to 0, Your data 1 to 0, Month by month 3 to 0, Fund 2 to 0; Import and Import history render no surface in the demo (0 before and after). Distinct box-shadow values: Expenses 3 to 4 and Fund 1 to 2 (each gained one hero shadow); all others unchanged. Distinct large fills: unchanged on every screen. Nested surfaces: Fund 4 to 1 at 1440px and 49 to 47 at 375px; all others unchanged (Expenses 1, Activity 1, Month by month 12 at 1440px and 123 at 375px).

**Exceptions kept, and why.** The sample notice strips (Portfolio, Expenses, Activity, Fund) keep their one 10 percent hairline on an inset fill: a notice strip is a status row, not a card, and a card-strength edge would make a quiet note the loudest line. The Expenses entry note is a status notice with its own tone and edge, so it stays boxed. The period and range selectors keep their control background. Month by month's sticky label cells keep their fill, which covers the cells that scroll beneath. The Expenses save dock (a floating panel with a border and a shadow) is rendered only while editing and was not rendered here, so it is untouched. The Import review, the steps list and Import history's results are not rendered by the demo and were not touched.

**What a person sees.** On every screen cards have a crisp thin edge and no soft shadow beneath them; in dark mode the change is slight (the edge goes from 10 to 14 percent white), in light mode it is clearer (10 to 25 percent). The Fund figures strip and Expenses' yearly card gain the same soft shadow as the Portfolio's summary card, and the Fund chart's tools and values (inside its closed disclosure) are hairline sections instead of boxes.

**Evidence.** Surface counts come from computed styles on a local production build with the service worker unregistered and the update notice dismissed; screenshots before and after (Expenses, Activity and Fund at 1440px, dark) are in the working session's scratchpad, not the repository.

## Phase 3a record, 2026-11-28 (shell navigation and one table recipe)

**Item A, the sidebar (done).** The desktop rail is two groups in one list: Portfolio, Expenses, Activity and Import, and Your data pinned to the foot, set apart by space (`--space-group`) and one hairline, not a box. State is by weight: rest 400, a pointer 500 (new token `--weight-medium`, used only for this), the current page 600. Item height (48px), the 4px gap, labels, order, `aria-current`, the accessible names, the one `nav` landmark and the sliding selection pill are unchanged, and no stripe was added. The phone dock keeps its five items in a row at 69 by 50px, as before.

**Measured, 1440px (rail 192 by 868px, local build, service worker unregistered).** Items 48px tall before and after; the gap between the four working items 4px before and after; first item top 76px before and after; Your data from 284px to 796px, so its distance to the rail's bottom edge went from 536px to 24px. Hovering a row at weight 500 moved nothing but the row's own icon by the existing 2px nudge: every other row's position and width were identical, and the hovered row's width stayed 160px. The selection pill's clip still frames the current row. Phone dock: 375 by 58px, five links 69 by 50px, all 600, unchanged.

**Interaction inventory.** `npm run docs:interactions` was regenerated: 225 source control templates across 55 files, no change, because only presentation changed. No control was added or removed, so no new state is claimed closed.

**What a person sees.** On a wide screen Your data sits at the bottom of the sidebar above a thin line, instead of directly under Import; the other four items are where they were. Labels are lighter (regular) until pointed at (a touch heavier) or current (bold). Phones look the same.

**Period selector at 320px (done, owner-approved option A).** Below 23rem (368px, not the 22rem first proposed: six 48px pills need 304px, so 22rem would still overflow between 352 and 367px) the six pills of the Performance period selector take the card's whole inner width with no gap or padding, 40px each at 320px even with a 15px scrollbar, and the control drops onto its own row below the title. The selection pill needed no script and no motion change: its gap and padding became `--segment-gap` and `--segment-pad` (same defaults), so it stays exactly on the chosen pill. The page overflow audit now covers 320px and asserts, at 320, 340, 352, 360 and 375px in Chrome, Firefox and WebKit, that the pill sits within 0.5px of the chosen button for the first and last option, that no pill is under 40px below 368px or under 48px from it, and that the control never passes its card (1,263 checks, green). Before: the selector reached 336px in a 320px window in all three engines, a predates-the-consolidation bug (it is the same at commit `6f817f0`). There was no general target-size assertion in the interaction audit to scope, so the exception is recorded in `web-quality.md` and `ui-system.md` and enforced by the new check.

**Item B, one table recipe (done).** One header and one row recipe, defined once in `app/styles/tables.css` and used by Holdings, Recent fund history (and the Fund statement list), Month by month and the recorded values. The header is 12px, semibold, muted, sentence case with no letter spacing and no fill: before, Holdings and the statement lists carried a tinted header fill and 0.24px tracking, Month by month used 14px, and the recorded values were upper case with 0.36px tracking. The row is a hairline under it and nothing between cells; the whole-row hover now applies only to a row that holds a link (before it also lit statement rows that do nothing). The column widths, the row heights, `aria-sort`, the sorting logic and privacy masking were not touched, and the holdings cell padding `0.7rem` stays as the Phase 1b exception. The pinned label column of Month by month gets a soft edge only while the table is scrolled sideways, with `container-type: scroll-state` and `@container scroll-state(stuck: left)` inside `@supports`, so it is CSS only, nothing animates, and where it is unsupported there is simply no edge.

**Measured, local build, service worker unregistered, same state before and after.** At 1440px and 375px every table's body rows keep their heights (Holdings 33.8, 71, 79.4px; statement list 43, 43, 42.5px; Month by month 29.6, 29.1, 29.1px at 1440px and 57.2, 37.1, 37.1px at 375px; recorded values 28.6px at 1440px and 87.4px at 375px) and widths (714, 1105, 5,952 and 600px at 1440px). The header now computes to 12px, 600 weight, muted colour, normal letter spacing and no transform on all five; the Holdings and statement-list header fills went from rgb(20, 20, 22) to transparent. The sticky cells keep the card colour they need to cover what scrolls beneath, which is not a tint. On Month by month at 1440px the edge's opacity was 0 with the table at its left end and 1 once scrolled 400px.

**What a person sees.** Table headers look the same across the app, quieter and in ordinary case; Holdings and the statement lists lose the darker header band; the recorded values lose their capitals; Month by month's header is a little smaller; and a soft shadow appears beside the pinned label column when that table is scrolled sideways. Hovering a statement row no longer highlights it.

## Phase 3b record, 2026-11-28 (compact desktop controls)

**Item a, buttons (done, owner approved the scope, 36px visual, the 64rem breakpoint and an `::after` hit box).** `app/styles/controls-compact.css` opts a named set of controls into the tier: 36px where there is 12px or more of clear space (primary buttons and links, the hero action, the expense card-heading buttons, the expense review link, the client ID save button) and 40px where there is 8px or more (the page and jump pills, the Portfolio history links, the month steps, the expense date, note and week buttons, notice buttons, the fund search clear action). Each carries a 48 by 48 hit box, an `::after` over the control (all are `position: relative`, so an overflow ancestor clips them and they cannot widen the page); beside a 48px field the control is centred in its row so the row does not change. Opt-in by name, so unmeasured states (the Import review) are untouched. Kept at 48px because they have less than 8px beside them or are rows: the chart legend (4px), the chart reset action (0px beside the date control), Holdings group toggle and sort buttons (table rhythm), segmented controls (item b), the topbar and sidebar controls, inputs and selects, list rows. No existing `::before` or `::after` is touched: none of the listed controls had one.

**Measured on a local build, same state before and after (1440px).** Page heights: Portfolio 4,400 to 4,376, Expenses 1,698 to 1,664, Your data 1,130 to 1,118, Fund 1,942 to 1,930; Activity 1,690, Import 900, Month by month 3,056 and Import history 900 unchanged. At 1024px: Portfolio 6,708 to 6,680, Expenses 2,278 to 2,238, Your data 1,096 to 1,084, Fund 2,022 to 2,010, the rest unchanged. At 1023px every page is identical before and after (Portfolio 6,130, Expenses 2,337, Activity 2,142, Import 832, Your data 1,153, Month by month 3,017, Fund 2,102), so the tier ends exactly at the breakpoint. Hit boxes measured at 1440px: 36px controls 223 by 48, 167 by 48 and 112 by 48; 40px controls 102 to 208 by 48; no overlap with any other control's box on any of the eight screens; none cut off by its container or the window. Expected, not regressions: the cards that hold these buttons are shorter by 12 to 40px.

**Proof.** `npm run audit:page-overflow` now also checks the tier at 1023, 1024 and 1440px on all eight screens (1,528 checks, green in Chrome, Firefox and WebKit): every hit box at least 48 by 48 and centred, no compact control taller than 40px, no hit box overlapping another control's or cut off, and none at all below 1024px. A closed disclosure's content is skipped, because Firefox and WebKit still give it a box. `npm run verify` is green. New states stay OPEN in the interaction inventory until their own evidence exists. Screenshots before and after at 1440, 1024 and 1023px are in the working session's scratchpad.

## Open before phase 1 starts

Settled by the third pass on 2026-11-28:

- The chart tooltip exists and is small; the chart phase is a modest refinement, and the earlier claim that halos were missing was wrong.
- The compact controls and radius set hold in light mode. Muted text measures 5.89:1 on the card and about 5.3:1 on the page background, so muted text at 400 weight needs 500 on the page background.
- Astryx `shell-nav` renders as an IDE-style frame with no dashboard relevance.

Still open:

- Astryx `theme-showcase` was not rendered.
- Hover contrast in light mode, phone-width tooltip taps and live keyboard focus on charts were not checked.
- The Astryx reference register needs a new row for this work, with the upstream revision reviewed (`f4df1d9`).
- The owner may reverse any choice above before the phase that uses it.
