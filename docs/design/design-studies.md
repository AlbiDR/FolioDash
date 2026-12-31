# Design studies

Status: **Reference, consolidated 2026-12-07.** It replaces the chart look study and the Portfolio composition study notes and retires their generators and study audit.

What each isolated design study compared, what the owner chose or rejected, and the concrete values behind each choice, written so an agent can apply them without rerunning the study. The [UI system](ui-system.md), [interaction coverage](interaction-coverage.md), [polished by default](polished-by-default.md) and [component sources](component-sources.md) stay authoritative; where this page and one of them disagree, they win.

## Using this page

- Before proposing a chart or Portfolio change, check the decided and rejected rows here. A rejected treatment needs a new owner decision, not a new study of the same idea.
- Each study changed one thing per card, from invented figures, drawn as illustrative SVG with the same `d3-scale` and `d3-shape` modules as the production chart then used. None was the production renderer and none involved a financial calculation. A new study should keep those rules.
- The generators, the Portfolio study's audit and the two original study notes were removed in the commit that added this page. To see them again, find that commit with `git log --diff-filter=A -- docs/design/design-studies.md`, list what it removed with `git show --stat` on it, and restore the files from its parent.

## Chart look (decided 2026-11-30)

The owner asked to compare chart treatments against the Bklit UI chart recipes ([bklit.com/recipes](https://bklit.com/recipes), read 2026-11-30) before changing anything, then chose the Hatched look for every line chart: Portfolio, each fund and the value-of-each-fund chart.

| Part            | Decided                                                                                                                                                                                                                                                                                                                                                                          | Values                                                                                                                                                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backdrop        | A diagonal hatch in the muted colour replaces the solid grid rules and fades out over the top and bottom thirds of the plot. Value labels still carry the scale                                                                                                                                                                                                                  | Pattern 6 by 6 user units, rotated 45 degrees, one line per tile. The applied hatch is a little stronger than the study's so it reads under the area fill                                                                                                                  |
| Line ends       | Until 2026-12-25 a plain value line faded over the first and last tenth of the plot; it now runs to its ends ([UI history](ui-history.md#charts-of-the-approved-design-2026-12-25)). The net-invested line, a fund's quiet companion line and the checkpoint diamonds keep their own look; the newest observation keeps its solid end dot                                                                                                                                                         | Horizontal gradient stops at 0, 0.1, 0.9 and 1 with opacity 0, 1, 1, 0                                                                                                                                                                                                     |
| Statement marks | A ring on each statement of a value line when the history has at most 24 statements, none above that. Superseded on 2026-12-31 by a dot on every point (UI-57). The hover dot still marks the observation being read                                                                                                                                                                                                                       | The rule counts statements, not width: a width rule switched the rings on after the first measurement and that switch animated                                                                                                                                             |
| Curve           | A monotone curve on plain value lines: it passes through every recorded point and never draws above the highest or below the lowest recorded value. The net-invested line, the companion line and the diamonds stay straight, a missing month still breaks the line, and the chart tools say lines between statements are drawn smoothly and only the marked points are recorded | `curveMonotoneX`. The net-invested line is `curveStepAfter`, because it changes only when money is added                                                                                                                                                                   |
| Entrance        | The Portfolio line is uncovered from left to right in one arrival step instead of rising. The sparkline and the bars keep their rise                                                                                                                                                                                                                                             | A `clip-path` reveal (paint-only, UXC-12) on `--time-arrival` and `--ease-arrive`; it added one animation kind, so the Portfolio ceilings rose by one each. Every mark is at its exact position on the first frame; reduced motion removes it through the global rule |
| Area fill       | Kept                                                                                                                                                                                                                                                                                                                                                                             | Vertical gradient from 0.3 to 0 opacity                                                                                                                                                                                                                                    |

Not adopted, so each needs its own owner decision before use:

| Treatment                                                   | Why it stayed out                                                                                                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Natural spline                                              | It draws values beyond the recorded highest and lowest. The study measured each curve's overshoot from its own path; only the monotone curve drew none |
| Rules that fade at the sides, dot matrix, no backdrop       | Compared and not chosen. The dot matrix was a 10-unit grid of 0.9-radius dots under a radial fade                                                      |
| Line that draws itself                                      | Compared with the reveal; the reveal was chosen                                                                                                        |
| Lollipop ranking for gain by fund                           | The bars keep today's shape                                                                                                                            |
| Quiet sparklines, sparklines with a snapping hover hairline | Row sparklines keep their fill and gain no hover                                                                                                       |
| Glow, sky gradients, WebGL particle reveal                  | Never proposed: decoration that conflicts with exact financial geometry and the reduced-motion contract                                                |

Throughout, figures, readouts, privacy hiding and the values table are unaffected, and a period change still morphs the lines between axes. On 2026-12-06 the owner reported that earlier work copied component code from the approved libraries, so the study's statement that no upstream code was copied is withdrawn (see [component sources](component-sources.md)).

## Portfolio composition (revision 02 proposal, 2026-11-21)

An isolated responsive desktop and phone Portfolio, made in a separate worktree. It was never applied as such: the chosen direction was implemented in the production interface (the Portfolio refinement of 2026-11-21).

The owner rejected revision 01 as too plain and named the running many-fund demo (`?demo=many#overview`) as the visual baseline: floating glass navigation, a saturated blue summary, dark tonal surfaces and a chart-led layout. Revision 02 restored those and was reviewed dark-first. It did not show that the owner preferred it, and it changed no application navigation or chart.

The opening screen answers, in order: what is the portfolio worth, how has it changed, and which funds make it up?

| Area        | Desktop                                                                | Phone                                                            |
| ----------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Frame       | Floating translucent section navigation and a compact floating top bar | Compact top bar, fixed section navigation with safe-area padding |
| Summary     | Strongest blue emphasis, above Changes, beside Performance             | First panel: total value, monthly change, net invested and gain  |
| Performance | The larger share of the opening row, spanning the summary and Changes  | Full width after the summary                                     |
| Changes     | Stacked label and value rows below the summary                         | One group of rows                                                |
| Holdings    | A broad list with aligned value and gain columns                       | Identity above paired value and gain                             |
| Allocation  | A tinted supporting panel with a labelled list and a proportional ring | Full width after Holdings                                        |

Values the study used: a two-column grid of `0.95fr` and `1.7fr` with a 1480-pixel maximum width, a Performance plot at least 340 pixels tall, one page heading, existing tokens only (no other font or template), and the larger shape token for main panels. Missing longer-period comparisons stay dashes with explicit reasons. Its motion was one short settling transition on FolioDash's motion tokens; figures appeared at once and plotted paths and allocation lengths never animated. Hide figures replaced every number and removed the chart and ring at once, including an open values table.

Reference: the Astryx Portfolio Dashboard description at revision `dc58f19` (see the [Astryx reference](astryx-reference.md)) for the balance and change, chart and ranked-holdings progression. FolioDash kept its value and net-invested history instead of a composition-through-time chart.

## Lessons for the next study

- Change one thing per card and keep today's look as a card, so each effect is judged alone.
- Measure what a treatment draws, not only how it looks: the curve choice came from measuring overshoot.
- Review screenshots as well as assertions. At 320 pixels with 200% text the composition passed every overflow check while squeezing figures into narrow columns; the fix stacked those fields and thinned the chart dates to the endpoints, with every date still in the values table.
- Check 1440, 768, 390 and 320 pixel widths, light and dark, and 320 pixels at 200% text.
- A study's controls are not production controls: state their coverage separately and never count matching selectors as complete coverage (UXC-4).
