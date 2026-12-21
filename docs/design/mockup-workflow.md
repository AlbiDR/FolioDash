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

The drawn mockups above show a design, so they go stale by design. For a picture of what the app looks like now, run `npm run capture:screens`. It builds the app first, opens it on the synthetic demo (`/?demo=typical`) in a fresh local-only Chrome and writes every screen as a whole page, at phone (390 wide, 2x) and desktop (1440 wide, 1x), in light and dark, to `dist/screens/` (or the folder in `SCREENS_OUT`). `dist/screens/receipt.json` records the git revision, whether the working tree was clean and the digest of the build, so a picture can be traced to the code it shows. The folder is not committed: it is regenerated on demand, so it cannot go out of date. `capture:readme` is the separate command for the cropped README images.

## Notes

- The sources are TypeScript because `scripts/` accepts only `.ts`; drawing both pictures takes about a tenth of a second, so speed was never the question.
- `portfolio-fund-palette.png` was drawn separately and is not produced by this generator.
- The cards sit in nested groups that record how they were moved into page order; they stay so that coordinates inside a card still match the original screenshot.
