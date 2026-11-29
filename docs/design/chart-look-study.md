# Chart look study

Status: **Review proposal, 2026-11-30. Isolated design study; not applied to the application.**

Owner request: the charts are plainer and less animated than the Bklit UI chart recipes, so compare a set of treatments against today's look before changing anything.

Run `node scripts/artifacts/chart-look-study.ts`, then open `dist/chart-look-study/index.html` in a browser. It is one self-contained file, works without a server or account, and holds only invented figures. The drawings are illustrative SVG built with the same `d3-scale` and `d3-shape` modules as the production chart. They are not the production renderer, and no financial calculation is involved.

## What it compares

Each card changes one thing from today's chart, so its effect can be judged alone.

| Section | Variants | What the owner decides |
| --- | --- | --- |
| 1. Curve | Straight (today), smooth without overshoot, natural spline | Whether a line may draw values between statements. The study measures how far each curve draws beyond the highest and lowest recorded value from its own path |
| 2. Behind the line | Solid rules (today), rules that fade at the sides, hatch, dot matrix, nothing | How much of the grid the card keeps |
| 3. Line ends and entrance | Rise and fade (today), left-to-right reveal, line draws itself; hard and faded line ends | Whether the entrance and the ends change, with replay on each card |
| 4. Combined | Quiet, Hatched, Dot matrix, each on the straight line | Which whole treatment, if any |
| 5. Gain by fund | Bars (today's shape), lollipop | Whether the ranking changes shape |
| 6. Row sparklines | With fill, quiet, with a snapping hover hairline | Whether row sparklines lose their fill and gain hover |

## Boundaries

- The curve is an owner decision. A straight line draws only recorded values. The study does not choose a curve, and the combined looks keep the straight line.
- Glow, sky gradients and the WebGL particle reveal in the reference are not proposed: they are decoration that conflicts with exact financial geometry and the reduced-motion contract.
- Entrances only draw the line. Figures, readouts, privacy hiding and the values table are unaffected, and with reduced motion on nothing animates.
- The net-invested line stays a step in every variant, because it only changes when money is added.

## Reference and adaptation

[Bklit UI chart recipes](https://bklit.com/recipes), read 2026-11-30 (page 1 of 3, 15 of 45 recipes, plus the line chart and component documentation): hatched backdrop, dot matrix, faded edges, left-to-right reveal, lollipop profit/loss and quiet sparkline. Considered for the visual idea only; the study's markup, styling and motion are original. No upstream code, assets, fonts or dependencies were copied, and no dependency was added.

Nothing here changes the application, so the [interaction coverage](interaction-coverage.md) inventory and the rendered audits are unaffected. If a treatment is chosen, applying it to the real charts is a separate change with its own evidence.
