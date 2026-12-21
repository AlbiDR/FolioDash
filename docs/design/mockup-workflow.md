# Mockup workflow

How a screen is designed on pictures before it is built. It was used for the [Portfolio mobile redesign](portfolio-mobile-redesign.md), where a picture was changed in minutes and the decisions were taken on it, and the code was written afterwards from the decided pictures and rules.

The pictures are no longer drawn by hand. Earlier ones were TypeScript generators that drew an imagined screen from an invented history; they were retired on 2026-12-21 because they drew a design, not the app, and drifted from it. The pictures are now made from the running app, so they always show the current UI.

## When to use it

For a redesign of a whole screen, where layout and wording change together and the owner decides by looking. A small change to one control does not need a picture.

## Steps

1. **Capture the current screen as editable SVG** with `npm run capture:svg` (`capture:popups` for its panels, `capture:states` for its other states), described below. They run on the synthetic demo, so a picture of the owner's own figures never enters the repository.
2. **Change the SVG.** Clean up what is there or redraw it: it is plain shapes and text, grouped under readable layer names, so it can be edited by hand, in a vector editor or by an agent. Draw the states the owner will ask about too (wide layouts, empty, loading and failed states), because the Portfolio pictures showed only the phone screen and those were decided after the build.
3. **Decide on the pictures, then write the decisions down once.** One design document holds each decision, each rejected treatment and each open question, and stays short. Then write the implementation brief and build in steps.

## After the build

The app is the truth. A picture kept as the record of a design is not kept in step with later changes. A PNG cited by a design document may be committed to `docs/design/images/`, PNG only with a lowercase hyphenated name and drawn from the synthetic demo; the existing ones stay as the record of the Portfolio redesign. The README images are real captures of the demo (`npm run capture:readme`).

## Pictures of the current UI

These commands show what the app looks like now. They build the app first, open it on the synthetic demo (`/?demo=typical`) in a fresh local-only Chrome, and write to `dist/screens/` (or the folder in `SCREENS_OUT`), which is not committed: the pictures are regenerated on demand, so they cannot go out of date.

- `npm run capture:screens` writes every screen as a whole-page PNG, at phone (390 wide, 2x) and desktop (1440 wide, 1x), in light and dark, with `receipt.json` recording the git revision, whether the working tree was clean and the digest of the build.
- Every capture command opens every collapsed section (`<details>`) before they photograph or export a screen, and repeat until none is left closed, so a redesign cannot forget a section nobody expanded. `capture:svg` prints how many it opened.
- `npm run capture:popups [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark; `-- all all all` writes all 60) writes every popup of a screen, one SVG each, to `dist/screens/popups/` (uncommitted) as `<screen>-<device>-<theme>--<panel heading>.svg`, with its screenshot and report. It finds each row that opens a panel (`CardDialog`), scrolls it into view at the device height, opens it and exports what a person sees: the page behind, the dimmed backdrop and the panel, which is a bottom sheet on a phone and a centred panel on desktop. Each is proved against its screenshot like `capture:svg`, with a 1% limit instead of 0.5%, because the page behind a panel shows through the top bar's blurred glass, which an SVG cannot reproduce. A new popup is picked up with no list to keep, so none can be forgotten.
- `npm run capture:states [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark) writes the states the plain capture does not show, one SVG each, to `dist/screens/states/` as `<screen>-<device>-<theme>--<state>`: every demo portfolio (one fund, twelve funds, no statements yet and so on, left out for a screen that reads the same on all of them), amounts hidden, and each option of a selector pressed on its own (chart ranges, a day of the week, a filter). The states are found on the page, not listed, so a new selector is picked up. Each is checked against its screenshot like `capture:svg`. States that need a failed or busy request are not covered.
- `npm run capture:svg [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark; `npm run capture:svg -- all all all` writes all 36) writes screens as editable SVG. `scripts/docs/svg/` walks the rendered page and writes each box, border, shadow, line of text, chart and image as plain SVG shapes at the page's own pixel coordinates, grouped under the element's class name (`data-el`) and given a readable, unique `id` (the class plus what the element is about, such as `card_Holdings` or `holding-name_Global-Equity`, built in `layer-names.ts`), which is the layer name Photoshop and Illustrator show. It then draws the SVG again and compares it pixel by pixel with a screenshot, writes a map of the differences, and fails when more than 0.5% of the picture differs (every screen differs by less than that, most by 0.1% to 0.4%, at glyph edges and in the blurred top bar). It carries on past a screen that differs too much and names each one at the end. It draws shadows (also inset ones), linear and radial gradients, `::before` and `::after` boxes that paint something, mask-cut icons and `clip-path: inset()`. What it cannot draw (backdrop blur, repeating gradients, generated text) is counted in the `notDrawn` part of its report instead of being dropped silently. The font is embedded, so the file looks the same on any machine.

An SVG made this way is a starting point for a clean-up or a redesign: change the file, decide on the picture, then build the change in the app, which stays the truth. `capture:readme` is the separate command for the cropped README images. While working on these scripts, `SCREENS_SKIP_BUILD=1` reuses the build in `dist/web`.
