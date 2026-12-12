# Motion layer

Status: **Revised 2026-11-22 after the external motion adaptation review.** The Animate and Settle primitives exist in `shared/motion/`, and the row glide, bar morph and presence use them. The data-reveal recipes below now give charts named, token-owned adoption points. Owner request: make UI and UX animation easy to create, review and prove, now and as the app grows. This record decides the shape and the order. It does not change financial calculation or privacy timing. The first draft was committed in `0f63c5a`; this revision supersedes it.

Authority: [CleanStack](../architecture/cleanstack.md) UXC-1, UXC-4, UXC-5, UXC-12, UXC-13 and ARC-13, the [interaction coverage](interaction-coverage.md) contract and the [rendered interaction audit](../operations/interactions.md). Architecture, not a redesign, so the [Astryx reference](astryx-reference.md) is not the governing reference for the mechanics. Any visual change still follows its own design record.

## Context

- **Tokens already exist.** Durations, easings and motion amounts are in `src/interfaces/web/shared/tokens.css`. `verify:style` rejects motion and colour literals and rejects animating layout-forcing properties such as size, position and spacing.
- **Feedback for controls exists.** Every semantic control inherits `src/interfaces/web/shared/ui/control-feedback.css`. Motion CSS is wider than that file: 17 stylesheets carry transitions or animations, including `shared/ui/motion/`, `shared/ui/interactions/`, `app/styles/` and the feature styles. Container hover (cards) lives in `shared/ui/motion/refinement.css`.
- **Element animation is written six times.** `row-glide.ts`, `bar-morph.ts`, `use-geometry-morph.ts`, `use-update-fade.ts`, `presence.tsx` and `use-page-motion.ts` each call `element.animate`, keep their own animation record, cancel on interruption, read the duration and easing tokens and check reduced motion.
- **"Settle after render" is written four times.** Row glide, bar morph and the two chart hooks compare what this render draws with the last one, and then move what changed.
- **Reduced motion has no single reader.** Six modules call `window.matchMedia` directly. `presence.tsx` uses the reactive `use-media-query.ts` hook. Both readings must become one.
- **Proof was brittle in one specific way.** On 2026-11-19 a hover check failed in CI for two runs. It assumed a fine pointer that CI's headless renderer does not report, and it waited on fixed delays. The lesson is to assert the preconditions the check depends on, and to wait for the state rather than for time. Pure functions in `motion-timing.ts`, `row-glide.ts`, `bar-morph.ts` and the chart geometry already have millisecond tests, so the timing logic is the part that can be proven cheaply.

### The line chart's period change is a camera (2026-12-12)

A change of period or line choice no longer squeezes the old picture onto the new one along a straight path. `geometry-morph.ts` treats each chart as a view (its two axes and where its plot sits) and `use-geometry-morph.ts` moves a camera between the two: every view on the way draws the data exactly, each axis zooms at a steady rate on a log scale about the day both periods share, and the plot moves in a straight line. A month that opens onto ten years therefore moves as steadily as ten years closing onto a month. A zoom is sampled at up to 24 keyframes and a pan at its two ends. A period chosen while a morph is still running starts from the view on screen at that moment (`viewAlong`), not from where the last morph began, so an interrupted morph never jumps. Only the series layer's transform moves and the settled geometry is still the exact one computed for the new period.

**The zoom, second pass (2026-12-12).** The first camera moved only the new drawing, so All to 1M drew a month of data squeezed into a sliver and the long history never appeared to zoom in, and the marks, scaled with the layer, turned into wide ellipses on the way out to All. Now `camera-flight.ts` keeps a copy of the old drawing (taken in the render that changes the period, while it is still on screen) as a ghost beneath the new one. Both ride the same views; the new one fades in first and the ghost fades out over the middle of the move, so every mark zooms and nothing is empty. Both are clipped to the plot while they move (`PlotClip`), so a long history zoomed in never crosses the axes. While a drawing flies (`[data-morphing]`, `chart-arrival.css`), each dot and checkpoint diamond cancels the layer's scale through two registered number properties animated with it (`--camera-x`, `--camera-y`), so it keeps its shape and size while its place follows the zoom, and the lines use `vector-effect: non-scaling-stroke`, so their width holds. Everything is transform, opacity and two custom properties: the ghost is removed and every attribute undone when the flight ends or a newer one starts. A reader who interrupts starts from the view on screen.

Measured: Chromium draws every frame of All to 1M, 1M to All and an interrupted zoom at 16.7 ms; WebKit does the same apart from one 34 ms frame at the start of each morph (the copy and the first style pass). No ghost, attribute, clip or duplicate id is left behind.

Proof, in Chromium and WebKit with real clicks: a zoom from All to 1M runs 24 frames from scale 0.077 to 1 with no frame jump beyond the easing's own peak; an interruption 110 ms into a zoom keeps the latest point within 3px across the switch.

## Decision

Add one shared motion layer, a small set of primitives, not an animation library.

1. **Animate.** Starts keyframes on one element, replacing any motion that element already has, and stops it. Takes keyframes, not a single number, because the chart morphs are affine transforms. Duration and easing come from the motion tokens, read with `timingFrom`. Returns nothing to animate when reduced motion is on or the Web Animations API is missing. Lives in `shared/motion/animate.ts`.
2. **Settle.** Remembers what the previous render drew and which choice it belonged to, and reports whether that choice changed. Lives in `shared/motion/settle.ts`. Each controller decides what to move; Settle decides only whether anything changed.
3. **Reduced motion.** One reader, `prefersReducedMotion()`, in `shared/motion/reduced-motion.ts`. Controllers take a `Motion` by parameter, so their tests can supply a fixed answer. Components that need a live value may still use `use-media-query.ts`.
4. **Presence.** Enter and exit for elements that appear or leave, with the exit finished before removal. Moves onto Animate in step 2. Keeps its interface.
5. **Reorder.** The first, last and invert technique for keyed elements, generalised from `row-glide.ts` when a second consumer needs it.
6. **Tween.** A scalar interpolation. Not built now: no consumer exists, since the figure tween was dropped when no headline figure turned out to depend on the period. It is added only when a consumer needs it.

Placement: the primitives live in `shared/motion/`, beside the other shared UI, in the web interface. `shared` stays domain-blind (ARC-13), so no primitive knows what a fund, a value or a privacy setting is. Chart morph arithmetic stays in `presentation/charts/motion/` and calls Animate.

The feedback CSS keeps its present owners for now. A later step inventories the 17 stylesheets against one list of owners.

## Rules for every motion

- Durations and easings come from tokens. A primitive takes a token name, never a number. Colours come from colour tokens.
- Only properties that do not force layout may animate, as UXC-12 now states: transform, opacity and paint-only properties such as colour, shadow and border colour. Layout-forcing properties never animate, except the sidebar slide's one registered column width (Layout changes below). Any paint-only transition is named in its design record.
- Reduced motion removes all transition and movement, and visible state still changes (UXC-13).
- An element whose `::before` or `::after` is anchor-positioned takes no transition of its own: WebKit can restart it from the pseudo-element's style when it places the pseudo-element again (the sample notice, `ui-system.md`, 2026-12-08).
- Privacy hiding, validation and every financial value update immediately (UXC-5). A chart morph animates presentation only. Its settled state must equal the exact projection that the unanimated chart draws.
- Pure timing and geometry live in `.ts` files with their own tests. React hooks stay thin and only connect a controller to a render.
- The shared primitives add no DOM attributes. Browser audits find motion through `element.getAnimations()` and wait for it to empty, rather than waiting a fixed time. The audits already do this for the chart morphs, the holdings glide and the bar morph.
- Presence keeps its `data-present` and `data-settled` attributes. `refinement.css` reads them to clip a notice while it collapses, so they are styling state that the page depends on, not test signals. Removing them would change the page, so step 2 does not.

## Recipe catalogue

This is the product's reusable vocabulary, not a count of incidental CSS declarations. A new interface uses a named recipe, its token and its proof rather than introducing an unnamed keyframe. Recipes group into the requested 10 structural animations, 15 micro-animations and 5 micro-interactions.

| Family                    | Recipes                                                                                                                                                                                                                                                                            | Shared owner and first applied consumer                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Structural animation (9)  | panel arrival; ordered content arrival; text arrival; figure transition; line geometry morph; bar rise; share-segment reveal; fund rise; checkpoint reveal; keyed-row reorder                                                                                                                  | `shared/motion/`, `presentation/charts/chart-arrival.css`; Portfolio cards, bars, the Holdings share bar, fund rows and legend, checkpoints and holdings                  |
| Micro-animation (15)      | navigation surface; current-nav emphasis; navigation-toggle cue; search-field boundary; icon-button surface; primary, secondary and quiet action states; inline-link underline; chip hover; chip selected state; tab label; sort-header state; row inspection; date-step direction | `shared/ui/control-feedback.css` and `shared/ui/motion/`; shared controls and Portfolio                                                 |
| Micro-interaction (5)     | inspect observation; pin/reset observation; choose reporting range; adjust a bounded value; undo or reverse a transient action                                                                                                                                                     | `presentation/charts/`, `shared/ui/range-selector.tsx`, `shared/ui/presence.tsx`; chart inspection, range controls and recovery notices |

The first five newly named chart recipes use only `--motion-index`, supplied by the mark's semantic order. `motion-bar-rise`, `motion-share-segment`, `motion-fund-rise` and `motion-marker-arrive` live in `chart-arrival.css` (the ranking-bar rise, `motion-ranking-rise`, went with the Gain by fund card on 2026-12-06); the selected chart-bar rebound remains in its owning `bars.css`. Chart components use `presentation/charts/motion/recipe.ts` to choose only these named recipes and normalize their semantic order; they do not reproduce CSS names, timing or delays. `motion-range-select` names the reporting-window confirmation in the shared RangeSelector rather than relying on a generic segmented-control declaration. They never delay text, accessibility state, private masking or the exact settled financial geometry. The remaining recipes will be migrated from their existing isolated owners only with a component consumer and rendered proof; they are not counted as completed merely because a matching transition already exists.

## Migration order

Each step is behaviour-neutral, so the built output and the audits must not change. A step that changes timing or appearance is a separate commit and is recorded as a design change.

1. **Animate and Settle, then row glide and bar morph.** Add the primitives with their own tests, and move `row-glide.ts` and `bar-morph.ts` onto them. Their existing stub tests and the holdings and range journeys are the proof.
2. **Presence.** Move `presence.tsx` onto Animate. Check the rendered audits for every screen that opens or closes a panel. Done: the sibling shifts run on Animate, with the same carry-over. The import journey asserts the shift on removal and on undo, because no audit covered it before.
3. **Chart hooks and page motion.** Move `use-geometry-morph.ts`, `use-update-fade.ts` and `use-page-motion.ts` onto Animate and Settle. Check the chart geometry tests and the reduced-motion audit. Done: the update fade and the geometry morph run on Animate and Settle, and a new geometry still replaces a morph in progress. The page controller keeps its handler order and its timeouts, so the page motion tests are unchanged. A route check in the range journey proves the exit and arrival in the browser, since no audit covered them before.
4. **Reorder, and Tween when a consumer exists.** Generalise the reorder technique only when a second keyed consumer needs it. Closed 2026-11-19 without code. The only user-driven reorder is the holdings sort, which the row glide already serves on both the table and the phone list. The bar morph is keyed by month, but a period change triggers it and it applies an affine map, so it is a different motion and not a second reorder. No animation-frame caller tweens a value, so no tween is built. Revisit when a second user-driven reorder appears, or when a value needs to count up.
5. **Remove duplicated timing and inventory the CSS.** Delete constants the migrated code no longer uses, regenerate the interaction inventory (UXC-4), and list every motion stylesheet with its owner.

## Motion stylesheets and their owners (step 5, 2026-11-19)

The original seventeen stylesheets carry transitions, animations or keyframes. Two additional owners are recorded below for the selected surfaces prototype and the actual Portfolio refinement of 2026-11-21, and four more on 2026-11-26: the chart arrivals, which had been missing, `workflow-feedback.css` (added 2026-11-22), and the two polish layers added that day, which [Polished by default](polished-by-default.md) folds into role owners in its phase 3. Each stylesheet has one owner: the design record that governs its area. Step 5 itself moved no value and changed no motion; subsequent visual changes are recorded in their own design documents.

| Stylesheet                              | Motion it holds                                                                                                                                                                                                                                                                                                                              | Owner                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `shared/ui/motion/screens.css`          | the screens role: motion particular to one screen (the Portfolio polish and the expense screens), loaded after control feedback because it deliberately refines it                                                                                                                                                                           | [Polished by default](polished-by-default.md)       |
| `shared/ui/control-feedback.css`        | press, hover and focus feedback for every semantic control                                                                                                                                                                                                                                                                                   | [Interaction coverage](interaction-coverage.md)     |
| `shared/ui/motion/arrival.css`          | how pages, sections, text and the shell arrive.                                                                                                                                                                                                                                                                                              | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/layers.css`           | anything that appears or leaves, such as notices, disclosures, presence, busy and confirmation cues.                                                                                                                                                                                                                                         | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-navigation.css` | sidebar, toolbar, page navigation, status and privacy controls.                                                                                                                                                                                                                                                                              | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-icons.css`      | the brand mark, the navigation icons and the sidebar toggle: icon parts that move on their own on hover, focus, selection and the sidebar opening or closing.                                                                                                                                                                                | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-charts.css`     | legends, readouts, marks and inspection.                                                                                                                                                                                                                                                                                                     | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-content.css`    | tables, rows, cards, figures and the screens' records.                                                                                                                                                                                                                                                                                       | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-fields.css`     | fields, choices, segmented controls and file drop                                                                                                                                                                                                                                                                                            | [Polished by default](polished-by-default.md)       |
| `shared/ui/motion/state-controls.css`   | buttons, links and the remaining controls                                                                                                                                                                                                                                                                                                    | [Polished by default](polished-by-default.md)       |
| `presentation/charts/chart-arrival.css` | all chart motion: series reveal and emphasis, bar emphasis and the pinned bar's rebound (moved from `charts.css` and `bars.css` on 2026-11-26), and chart arrivals: the line plot, performance bars, holdings share bars and the Holdings share bar, and the named recipes bar rise, ranking rise, share segment, fund rise, marker arrival and selection rebound | This record ([recipe catalogue](#recipe-catalogue)) |
| `public/privacy/index.html`             | link underline, shadow and press feedback on the standalone privacy page, in its own `<style>` block                                                                                                                                                                                                                                         | [Privacy policy](../operations/privacy-policy.md)   |

Since 2026-11-26 `npm run verify:style` keeps this table complete (`scripts/verify/code/motion-owners.ts`). A stylesheet under the web interface, or a page's own `<style>` block, that declares a transition or an animation (vendor-prefixed or not), defines keyframes or entry styles, or redefines a motion token fails the check until it has exactly one row here with an owner. A row whose stylesheet is gone or no longer moves fails too. The token file needs a row only if motion other than its token definitions is written into it.

## Layout changes (2026-12-08)

A change of layout, such as the sidebar opening, is the one place a layout property is animated, and only as the owner-approved exception in the sidebar slide (`ui-system.md`). The rules, learned from three failed designs and one that held:

- Animate real layout, not a picture. A same-document view transition, a snapshot crossfade or a clip reveal draws every card as a bitmap of one layout, so reflowed content jumps, labels are drawn twice or the picture blinks. Two repairs inside that design failed review; the design was replaced.
- Animate one registered custom property (`@property`, a real `<length>` with an initial value in `px`, never `rem`) through the Web Animations API on the page time and morph curve, and let the grid follow it. Everything inside lays out for real on each frame, and charts redraw at their true width through their resize observer.
- Move the element that leaves (the sidebar) with `transform` and `opacity` on the compositor, on the same timing, never with a CSS transition that can drift from the layout.
- Start the animation from a layout effect that reads the column before and after, so the first frame is already the first step. Narrow layouts and width changes are not slides; reduced motion changes at once.
- Fill the slide backwards. The new state is committed before the slide starts, so its first keyframe is all that holds the old layout, and Chromium can resolve the start a fraction of a millisecond after the frame's own time. Without a fill that frame lays the page out once at its new width (2026-12-10, the sidebar slide in `ui-system.md`).
- Values that follow the layout (a chart's filled height, a card's size) are never rounded to whole units, and are eased while a slide runs, or they step by pixels.
- Anything re-created during a transition (a notice, a figure) must not replay its arrival on top of it, and a counting figure must not change its line count.
- Prove continuity by time, not by frame count. A slide is a function of the page's time, so a runner that draws a frame in 100 ms moves a third of the way in it with nothing wrong (the CI flake of 2026-12-11, "the column jumps 72px of 208px in one frame", reproduced locally by throttling the CPU four times: frames of 117 ms jumped 39%). The sidebar audit therefore allows each frame the share of the slide its own elapsed time explains, at the morph curve's steepest, and still fails a snap at any frame rate.
- View transitions are for page changes. Name only what holds still (sidebar, toolbar), and never name an element that a layout slide moves.

## How to diagnose a motion defect

An owner recording is the evidence; read it before guessing.

1. Extract the frames of the recording (AVFoundation decodes it natively on macOS) and tile or diff them around the moment: this shows what moved, in which frame, and for how many frames.
2. Reproduce in two engines: Chromium with `Page.startScreencast` or per-frame `requestAnimationFrame` sampling of bounding boxes, and Playwright WebKit for the Safari engine. A defect that shows only in Safari is common; a headless run that is clean does not clear it.
3. Slow the motion by scrubbing `document.getAnimations()` with `currentTime`. Changing `playbackRate` does not slow a layout animation.
4. Measure per-frame steps (a plot's height, a card's width) and the worst frame time. A fix is a number, for example a worst frame of 33 ms against 50 to 67 ms, never "looks smooth".
5. Run local browser audits one at a time: they bind the same port.
6. Say what stayed unverified (real Safari, 120 Hz, a physical device) until the owner has tested it.

## Proof

- Every primitive has pure tests covering start, replacement of an earlier motion, completion, stop, reduced motion and a missing Web Animations API. These run in the normal test suite.
- The reduced-motion audit must still pass unchanged (UXC-13). The rendered interaction audit must still show each migrated control's feedback.
- Any control that a step adds or changes is regenerated in the interaction inventory and reviewed. A matching CSS selector is not coverage on its own.
- A green build is not proof of motion. The rendered audits and the pure tests are the evidence. A step that cannot show them stays open.
- Browser checks assert the preconditions they depend on. A check that needs a fine pointer says so, and where the renderer has none it asserts the fallback instead.

## Out of scope

- No animation library or new dependency.
- No motion gallery or preview route, which would be a speculative layer.
- No change to token values or to the visual design.
- No spring physics beyond the existing `--ease-spring` token. Since 2026-11-26 that curve is `--ease-rebound`, kept only for a selected chart mark's rebound ([Polished by default](polished-by-default.md#phase-2-record-2026-11-26)).
- No scalar tween until a consumer exists.

## Decisions and open questions

- **Decided:** no motion attribute in the production DOM. Audits use `element.getAnimations()`.
- **Decided:** step 1 is the Animate and Settle primitives with row glide and bar morph. Presence follows as step 2. The scalar tween is not built now.
- **Decided 2026-11-19 by the owner:** UXC-12 matches the gate. Layout-forcing properties never animate, and transform, opacity and paint-only properties may. The gate is unchanged. The card hover's shadow and colour transitions therefore sit inside the rule. The gate's header comments now describe the same list.

## Reference motion pass, 2026-12-05

The owner requested six animations from the listed libraries. This pass adapts the observable treatments to the existing Preact and CSS stack; it does not copy library source or add a dependency. The references considered were Transitions.dev's panel reveal, icon swap, notification badge, text states swap and success check, and Bklit UI's area-chart loading sweep. Bencho's FAQ accordion was also considered for the disclosure. The existing Astryx side-nav and checkout wizard patterns remain the structure; these treatments do not change their layout. FolioDash retains immediate privacy masking and exact chart geometry (UXC-5), reduced-motion behavior (UXC-13), and the existing motion owners (STD-5 and STD-6).

- Native disclosures animate their content box where supported; elsewhere their content fades and settles into place.
- The privacy icon scales and turns into its new state; financial values are masked immediately.
- A changed source status dot expands into place once, and its label settles from below as a separate text-state transition.
- Success notices enter as a single bounded gesture; their live-region message is present immediately.
- The chart's existing left-to-right reveal now fades in as it uncovers the original data geometry.

These are independent adaptations, not copied components. The locally rendered and automated results are recorded with the change; physical-device and screen-reader verification remain open (STD-11).

## Holdings and Value of each fund motion, 2026-12-10

The Allocation ring had an arrival; its replacements get motion of the same family, from the same tokens.

- **Share bar:** the segments grow in from the left, one after another in the fund order (`motion-share-segment`, the `bar-grow` keyframes, half a stagger step apart and capped at twelve). Pointing at or focusing a fund, on the phone list or a table row, grows its segment a little taller and steps the others back to 35% opacity, so the bar and the list read as one thing. Only opacity and scale move, so the widths stay exactly the shares.
- **Share bar navigation prototype:** the source bar's CSS view timeline moves the coloured segments and reveals the rounded surface. A single scroll check uses cached layout offsets to choose which drawing is visible, to park the compact bar one spacing token below the navigation, and to fade it at the end of Holdings. This check reads no layout while scrolling and writes only when visibility, the docked state or the departure fade changes. The parked bar stays visible even if the animation stalls. The layout pass measures the header clearance before its first frame. Both drawings use the same fund shares and emphasis state. Reduced motion and engines without timeline support switch directly. The cross-engine audit checks the first inset, the two drawings, the moving container, a stalled timeline, the gap, the departure and the reverse path. Safari with physical trackpad input remains open.
- **Earlier fast scroll evidence:** six paired runs with the many-funds demo at 1440px used the same wheel input in each build. In Playwright WebKit the longest sampled frame interval during scrolling went from 30ms to 24ms, and neither build exceeded 18ms during the handoff. The change replaced geometry measurements on every scroll event with native movement. Chromium's handoff stayed within 16.8ms, with one 33ms interval outside the handoff. This measures the test engines with wheel input.
- **Fund containers (phone):** they rise into place in order on arrival (`motion-fund-rise`, opacity and a small translate). Hover with a mouse takes the fund's colour into the border and a faint tint into the top, and nudges the chevron by `--motion-nudge`; a press sinks the whole container to `--motion-press`; keyboard focus rings the container, because the clipped corners would cut a ring drawn on the link inside.
- **Sort control:** the words ease to full strength on hover, dip on press, and the chevron turns over while the system's list is open.
- **Value of each fund legend:** the entries rise in order, the figures count as every amount does, and highlighting one line in Highlight a line steps the other funds back in the legend to 40% opacity.
- Reduced motion removes the arrivals and the movement (the tokens set the nudge and press to nothing); the visible states still change. Privacy hiding and every figure stay immediate.
