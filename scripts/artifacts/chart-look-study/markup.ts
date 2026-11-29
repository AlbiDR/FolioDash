// Source for the isolated, generated chart look study. Not imported by the application.
import { type LookOptions, curveOvershoot, lineChart } from "./charts.ts";
import { barRanking, lollipopRanking, sparkline } from "./lists.ts";

const TODAY: Omit<LookOptions, "id"> = {
  curve: "linear",
  backdrop: "grid",
  fadeEnds: false,
  reveal: "rise",
  markers: "none",
  area: true,
};

function card(title: string, note: string, body: string, replay = false): string {
  return `<figure class="card" data-play><figcaption><h3>${title}</h3><p>${note}</p></figcaption>${body}${replay ? '<button class="replay" type="button">Replay</button>' : ""}</figure>`;
}

function chartCard(id: string, title: string, note: string, change: Partial<LookOptions>, replay = true): string {
  return card(title, note, lineChart({ ...TODAY, ...change, id }), replay);
}

function euros(value: number): string {
  return `${value.toLocaleString("en-GB")} €`;
}

function overshootNote(curve: "linear" | "monotone" | "natural"): string {
  const { above, below } = curveOvershoot(curve);
  if (above === 0 && below === 0) return "Never draws a value above the highest or below the lowest one recorded.";
  return `Draws up to <strong>${euros(above)}</strong> above the highest and <strong>${euros(below)}</strong> below the lowest value ever recorded.`;
}

function sparkRows(quiet: boolean): string {
  const names = ["Global equity", "Technology", "Emerging markets", "Corporate bonds", "Real estate", "Gold"];
  return names
    .map(
      (name, index) =>
        `<li><span>${name}</span>${sparkline(index + 2, quiet)}<output class="spark-read" aria-hidden="true"></output></li>`,
    )
    .join("");
}

export function studyHtml(styles: string, script: string): string {
  return String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>Chart look study · FolioDash</title>
    <style>${styles}</style>
  </head>
  <body>
    <main>
      <header class="intro">
        <p class="eyebrow">Design study · synthetic data only</p>
        <h1>How the charts could look</h1>
        <p>
          Each card changes one thing from today's chart so the effect can be judged alone. These are illustrative SVG
          drawings built from invented numbers, not the production renderer, and the application is unchanged. Nothing
          here is applied until you choose.
        </p>
        <button id="replay-all" type="button">Replay every animation</button>
        <p class="motion-note">With reduced motion on, the animations below do not run and the charts draw at once.</p>
      </header>

      <section aria-labelledby="curve">
        <h2 id="curve">1. Curve: your decision</h2>
        <p class="lead">
          Statements record one value a month. A straight line draws only what was recorded. A smooth curve draws
          values between the statements that nobody observed. The dots are the real observations; a sudden drop at one
          of them shows what each curve does around it.
        </p>
        <div class="grid three">
          ${chartCard("curve-linear", "Straight (today)", overshootNote("linear"), { markers: "dots", reveal: "none" }, false)}
          ${chartCard("curve-monotone", "Smooth, no overshoot", overshootNote("monotone") + " Still implies a path between statements.", { curve: "monotone", markers: "dots", reveal: "none" }, false)}
          ${chartCard("curve-natural", "Smooth, natural spline", overshootNote("natural"), { curve: "natural", markers: "dots", reveal: "none" }, false)}
        </div>
      </section>

      <section aria-labelledby="backdrop">
        <h2 id="backdrop">2. Behind the line</h2>
        <p class="lead">Today the chart sits on a full set of solid rules. These replace them with something that fades into the card.</p>
        <div class="grid three">
          ${chartCard("bd-grid", "Solid rules (today)", "Full-width lines at every tick.", { backdrop: "grid", reveal: "none" }, false)}
          ${chartCard("bd-fade", "Rules that fade at the sides", "Same ticks, but the lines dissolve toward both edges.", { backdrop: "fade-grid", reveal: "none" }, false)}
          ${chartCard("bd-hatch", "Hatched backdrop", "A diagonal hatch that fades over the top and bottom thirds. The axis labels carry the scale.", { backdrop: "hatch", reveal: "none" }, false)}
          ${chartCard("bd-dots", "Dot matrix", "A soft dot grid, strongest in the middle.", { backdrop: "dots", reveal: "none" }, false)}
          ${chartCard("bd-none", "Nothing", "No rules. Only the axis labels give scale.", { backdrop: "none", reveal: "none" }, false)}
        </div>
      </section>

      <section aria-labelledby="motion">
        <h2 id="motion">3. Line ends and entrance</h2>
        <p class="lead">Press Replay on a card, or replay all. The entrance never delays a figure; it only draws the line.</p>
        <div class="grid three">
          ${chartCard("mo-rise", "Rise and fade (today)", "The whole plot fades up.", { reveal: "rise" })}
          ${chartCard("mo-sweep", "Left-to-right reveal", "Axis settles first, then the line is revealed across the plot over about a second.", { reveal: "sweep" })}
          ${chartCard("mo-draw", "Line draws itself", "The stroke is drawn from the first month to the last.", { reveal: "draw", area: false })}
          ${chartCard("mo-hard", "Hard line ends (today)", "The line stops abruptly at the first and last month.", { fadeEnds: false, reveal: "none" }, false)}
          ${chartCard("mo-fade", "Faded line ends", "The line dissolves at both ends. The newest value stays exact: the end dot is solid.", { fadeEnds: true, reveal: "none" }, false)}
        </div>
      </section>

      <section aria-labelledby="candidates">
        <h2 id="candidates">4. Candidate looks, combined</h2>
        <p class="lead">Three whole treatments. Each keeps the straight line, so none of them draws a value that was not recorded.</p>
        <div class="grid three">
          ${chartCard("cand-quiet", "Quiet", "Rules fade at the sides, faded line ends, left-to-right reveal.", { backdrop: "fade-grid", fadeEnds: true, reveal: "sweep" })}
          ${chartCard("cand-hatch", "Hatched", "Hatch backdrop, faded ends, ring markers on each statement, left-to-right reveal.", { backdrop: "hatch", fadeEnds: true, markers: "rings", reveal: "sweep" })}
          ${chartCard("cand-dots", "Dot matrix", "Dot backdrop, a line that draws itself, no fill.", { backdrop: "dots", fadeEnds: true, reveal: "draw", area: false })}
        </div>
      </section>

      <section aria-labelledby="ranking">
        <h2 id="ranking">5. Gain by fund</h2>
        <p class="lead">The same twelve invented funds. The lollipop reads the zero line and the order at a glance; the bars carry more ink.</p>
        <div class="grid two">
          ${card("Bars (today's shape)", "A solid bar from zero.", barRanking())}
          ${card("Lollipop", "A dashed hairline to a dot, coloured by gain or loss. The exact figure stays printed at the right.", lollipopRanking(), true)}
        </div>
      </section>

      <section aria-labelledby="sparks">
        <h2 id="sparks">6. Row sparklines</h2>
        <p class="lead">Hover or touch a sparkline: the hairline and dot snap to the nearest month, and the value shows beside it. Several sparklines on the page stay independent.</p>
        <div class="grid two">
          <figure class="card"><figcaption><h3>With fill (today's weight)</h3><p>Fill under the line and a thicker stroke.</p></figcaption><ul class="spark-list">${sparkRows(false)}</ul></figure>
          <figure class="card"><figcaption><h3>Quiet</h3><p>One hairline, an end dot, nothing else.</p></figcaption><ul class="spark-list">${sparkRows(true)}</ul></figure>
        </div>
      </section>

      <footer class="foot">
        <p>
          Reference: Bklit UI chart recipes (backdrops, faded edges, entrance, lollipop and quiet sparkline), considered
          for the visual idea only. No code, assets or dependencies were copied.
        </p>
      </footer>
    </main>
    <script>${script}</script>
  </body>
</html>
`;
}
