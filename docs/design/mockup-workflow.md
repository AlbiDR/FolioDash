# Mockup workflow

How a screen is designed on pictures before it is built. It was used for the [Portfolio mobile redesign](portfolio-mobile-redesign.md), where a picture was changed in minutes and the decisions were taken on it, and the code was written afterwards from the decided pictures and rules.

## When to use it

For a redesign of a whole screen, where layout and wording change together and the owner decides by looking. A small change to one control does not need a picture.

## Steps

1. **Baseline.** Open the app on the synthetic demo (`/?demo=typical`, the address the README capture uses) and screenshot the current screen. A picture of the owner's own figures never enters the repository, so start from the demo and no second, safe copy has to be drawn later.
2. **Draw the target as one SVG.** Use [portfolio-mockup.ts](../../scripts/docs/mockups/portfolio-mockup.ts) as the model: one file per card, over a small kit. `mockup-svg.ts` holds the palette, the text size scale and the drawing primitives; `mockup-icons.ts` and `mockup-curves.ts` hold the icons and the line charts. Coordinates are in screenshot pixels, 1080 wide, so a picture overlays the screenshot one to one.
3. **Derive every figure from one invented history.** In `portfolio-mockup-data.ts` the funds, value, net invested, month gains and returns come from one table, so the picture cannot disagree with itself; `tests/scripts/docs/portfolio-mockup.test.ts` checks that they add up. A screen with other data gets its own data module and marks its figures as invented.
4. **Draw the states the owner will ask about** as options of the same generator (the Portfolio one has `november`, a month with losing funds). The Portfolio pictures showed only the phone screen, so wide layouts and the empty, loading and failed states were decided after the build; draw them early next time.
5. **Render.** `npm run docs:mockups` writes the PNGs to `docs/design/images/` with headless Chrome (set `CHROME_PATH` if Chrome is not in its usual place). Only PNG may be committed there, with a lowercase hyphenated name, and the PNGs are not byte-checked because a machine's fallback font changes pixels and not layout.
6. **Decide on the pictures, then write the decisions down once.** One design document holds each decision, each rejected treatment and each open question, and stays short. Then write the implementation brief and build in steps.

## After the build

The app is the truth. The pictures stay as the record of the design and are not kept in step with later changes. The README images are real captures of the demo (`npm run capture:readme`), not these.

## Pictures of the current UI

The drawn mockups above show a design, so they go stale by design. Two commands show what the app looks like now. Both build the app first, open it on the synthetic demo (`/?demo=typical`) in a fresh local-only Chrome, and write to `dist/screens/` (or the folder in `SCREENS_OUT`), which is not committed: the pictures are regenerated on demand, so they cannot go out of date.

- `npm run capture:screens` writes every screen as a whole-page PNG, at phone (390 wide, 2x) and desktop (1440 wide, 1x), in light and dark, with `receipt.json` recording the git revision, whether the working tree was clean and the digest of the build.
- Both commands open every collapsed section (`<details>`) before they photograph or export a screen, and repeat until none is left closed, so a redesign cannot forget a section nobody expanded. `capture:svg` prints how many it opened.
- `npm run capture:popups [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark; `-- all all all` writes all 60) writes every popup of a screen, one SVG each, to `dist/screens/popups/` (uncommitted) as `<screen>-<device>-<theme>--<panel heading>.svg`, with its screenshot and report. It finds each row that opens a panel (`CardDialog`), scrolls it into view at the device height, opens it and exports what a person sees: the page behind, the dimmed backdrop and the panel, which is a bottom sheet on a phone and a centred panel on desktop. Each is proved against its screenshot like `capture:svg`, with a 1% limit instead of 0.5%, because the page behind a panel shows through the top bar's blurred glass, which an SVG cannot reproduce. A new popup is picked up with no list to keep, so none can be forgotten.
- `npm run capture:svg [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark; `npm run capture:svg -- all all all` writes all 36) writes screens as editable SVG. `scripts/docs/svg/` walks the rendered page and writes each box, border, shadow, line of text, chart and image as plain SVG shapes at the page's own pixel coordinates, grouped under the element's class name (`data-el`) and given a readable, unique `id` (the class plus what the element is about, such as `card_Holdings` or `holding-name_Global-Equity`, built in `layer-names.ts`), which is the layer name Photoshop and Illustrator show. It then draws the SVG again and compares it pixel by pixel with a screenshot, writes a map of the differences, and fails when more than 0.5% of the picture differs (every screen differs by less than that, most by 0.1% to 0.4%, at glyph edges and in the blurred top bar). It carries on past a screen that differs too much and names each one at the end. It draws shadows (also inset ones), linear and radial gradients, `::before` and `::after` boxes that paint something, mask-cut icons and `clip-path: inset()`. What it cannot draw (backdrop blur, repeating gradients, generated text) is counted in the `notDrawn` part of its report instead of being dropped silently. The font is embedded, so the file looks the same on any machine.

An SVG made this way is a starting point for a clean-up or a redesign: change the file, decide on the picture, then build the change in the app, which stays the truth. `capture:readme` is the separate command for the cropped README images. While working on these scripts, `SCREENS_SKIP_BUILD=1` reuses the build in `dist/web`.

## Notes

- The sources are TypeScript because `scripts/` accepts only `.ts`; drawing both pictures takes about a tenth of a second, so speed was never the question.
- `portfolio-fund-palette.png` was drawn separately and is not produced by this generator.
- The cards sit in nested groups that record how they were moved into page order; they stay so that coordinates inside a card still match the original screenshot.
