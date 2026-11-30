# Chart look study

Status: **Hatched applied to the line charts, 2026-11-30.** The study itself stays an isolated design artifact.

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

## Decision and application

The owner chose the Hatched look on 2026-11-30. It is applied to every line chart (Portfolio, each fund and the value-of-each-fund chart) and nowhere else.

| Part of the look | In the application |
| --- | --- |
| Hatch backdrop | A diagonal hatch in the muted colour replaces the solid grid rules, fading out over the top and bottom third of the plot. The value labels are unchanged and carry the scale |
| Faded line ends | A plain value line fades out over the first and last tenth of the plot. The net-invested line, a fund's quiet companion line and the checkpoint diamonds keep their own look, and the newest observation keeps its solid end dot |
| Ring on each statement | A ring marks each statement of a value line when the history has at most 24 statements. A longer history shows none, and the hover dot still marks the observation being read. The rule counts statements and not width, because a width rule switched the rings on after the first measurement and that switch animated |
| Entrance | Approved by the owner on 2026-11-30 and applied to the Portfolio line: it is uncovered from left to right in one arrival step (`--duration-arrival`, `--ease-arrival`) in place of the vertical rise. This is a `clip-path` reveal, a paint-only property named here as UXC-12 asks, and it adds one animation kind, so the Portfolio ceilings rose by one each (see [polished by default](polished-by-default.md)). The sparkline and the bars keep their rise |
| Curve | Approved on 2026-11-30: a monotone curve on plain value lines, which never draws above the highest or below the lowest recorded value and passes through every recorded point. The net-invested line, a fund's quiet companion line and the checkpoint diamonds stay straight, a missing month still breaks the line, and the chart tools say that lines between statements are drawn smoothly and only the marked points are recorded values |

The reveal uncovers the same marks and never resizes them, so every mark is at its exact position on the first frame and the settled chart is the unanimated chart. Reduced motion removes it through the existing global rule. Privacy hiding, the readout, the values table and every figure are unaffected, and a period change still morphs the lines between axes. The hatch is a little stronger than the study's so it reads under the area fill.
