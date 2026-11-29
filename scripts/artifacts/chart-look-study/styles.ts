// Source for the isolated, generated chart look study. Uses the authoritative FolioDash tokens.
export const STUDY_CSS = String.raw`* { box-sizing: border-box; }
body { margin: 0; background: var(--color-background); color: var(--color-text); font-family: var(--font-body, system-ui, sans-serif); line-height: 1.5; }
main { max-width: 74rem; margin: 0 auto; padding: var(--space-5, 2rem) var(--space-4, 1.25rem) 6rem; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: 2rem; letter-spacing: -0.03em; }
h2 { margin-top: 3.5rem; font-size: 1.35rem; letter-spacing: -0.02em; }
h3 { font-size: 0.95rem; }
.eyebrow { color: var(--color-muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; }
.intro { display: grid; gap: var(--space-3, 0.75rem); max-width: 46rem; }
.intro p { color: var(--color-muted); }
.lead { margin: 0.5rem 0 1.25rem; max-width: 46rem; color: var(--color-muted); }
.motion-note { font-size: 0.85rem; }
button { font: inherit; color: inherit; background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: var(--shape-sm, 8px); padding: 0.45rem 0.9rem; cursor: pointer; }
button:hover { background: color-mix(in srgb, var(--color-accent) 14%, var(--color-surface-2)); }
button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
#replay-all { justify-self: start; }
.grid { display: grid; gap: var(--space-4, 1rem); }
.grid.three { grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr)); }
.grid.two { grid-template-columns: repeat(auto-fit, minmax(24rem, 1fr)); }
.card { position: relative; display: grid; align-content: start; gap: 0.6rem; margin: 0; padding: 1rem; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--shape-md, 12px); }
.card figcaption p { color: var(--color-muted); font-size: 0.85rem; }
.card strong { color: var(--color-text); }
.replay { position: absolute; top: 0.75rem; right: 0.75rem; padding: 0.25rem 0.65rem; font-size: 0.8rem; }
.look-chart, .look-rank { width: 100%; height: auto; overflow: visible; }
.tick { fill: var(--color-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.bd-line { stroke: var(--color-border); stroke-width: 1; }
.bd-hatch { stroke: var(--color-muted); stroke-width: 1; opacity: 0.45; }
.bd-dot { fill: var(--color-muted); opacity: 0.55; }
.s0 { stop-color: var(--series-0); }
.value { stroke: var(--series-0); stroke-width: 2.4; stroke-linejoin: round; stroke-linecap: round; }
.invested { stroke: var(--color-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
.end { fill: var(--series-0); stroke: var(--color-surface); stroke-width: 2; }
.mk-dot { fill: var(--color-surface); stroke: var(--series-0); stroke-width: 1.4; }
.mk-ring { fill: var(--color-surface); stroke: var(--series-0); stroke-width: 1.6; }
.clip-rect { transform-box: fill-box; transform-origin: left center; }
.axis { opacity: 1; }

/* Entrances. Each card carries data-play and replays when the page script toggles .playing. */
@keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes sweep { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes axis-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes fade-up { from { opacity: 0; } to { opacity: 1; } }
.playing .look-chart[data-reveal="rise"] .series { animation: rise 600ms cubic-bezier(0.22, 0.7, 0.32, 1) both; }
.playing .look-chart[data-reveal="sweep"] .axis { animation: axis-in 400ms ease-out both; }
.playing .look-chart[data-reveal="sweep"] .clip-rect { animation: sweep 1100ms cubic-bezier(0.85, 0, 0.15, 1) 300ms both; }
.playing .look-chart[data-reveal="sweep"] .end { animation: fade-up 300ms ease-out 1300ms both; }
.playing .look-chart[data-reveal="draw"] .axis { animation: axis-in 400ms ease-out both; }
.playing .look-chart[data-reveal="draw"] .value { stroke-dasharray: 1; animation: draw 1400ms cubic-bezier(0.85, 0, 0.15, 1) 250ms both; }
.playing .look-chart[data-reveal="draw"] .invested { animation: fade-up 500ms ease-out 900ms both; }
.playing .look-chart[data-reveal="draw"] .end { animation: fade-up 300ms ease-out 1500ms both; }
.playing .look-rank .rank-row { animation: rise 520ms cubic-bezier(0.22, 0.7, 0.32, 1) calc(var(--i) * 40ms) both; }

/* Rankings */
.rank-name { fill: var(--color-text); font-size: 12px; }
.rank-value { fill: var(--color-text); font-size: 12px; font-variant-numeric: tabular-nums; }
.rank-zero { stroke: var(--color-muted); stroke-width: 1; opacity: 0.6; }
.rank-bar.pos, .rank-dot.pos { fill: var(--color-gain); }
.rank-bar.neg, .rank-dot.neg { fill: var(--color-loss); }
.rank-stem { stroke: var(--color-muted); stroke-width: 1; stroke-dasharray: 3 3; }

/* Sparklines */
.spark-list { list-style: none; margin: 0; padding: 0; display: grid; }
.spark-list li { display: grid; grid-template-columns: 8.5rem 10rem 4.5rem; align-items: center; gap: 0.75rem; padding: 0.35rem 0; border-top: 1px solid var(--color-border); font-size: 0.85rem; }
.spark-list li:first-child { border-top: 0; }
.spark { width: 10rem; height: 2.5rem; overflow: visible; touch-action: none; }
.spark-line { stroke: var(--series-0); stroke-linecap: round; stroke-linejoin: round; }
.spark.plain .spark-line { stroke-width: 2.4; }
.spark.quiet .spark-line { stroke-width: 1.4; }
.spark-area { fill: color-mix(in srgb, var(--series-0) 18%, transparent); }
.spark-dot { fill: var(--series-0); }
.spark-cross { stroke: var(--color-muted); stroke-width: 1; opacity: 0; }
.spark.live .spark-cross { opacity: 1; }
.spark-read { color: var(--color-muted); font-variant-numeric: tabular-nums; text-align: right; }
.foot { margin-top: 4rem; color: var(--color-muted); font-size: 0.85rem; }

@media (prefers-reduced-motion: reduce) {
  .playing .look-chart .series, .playing .look-chart .axis, .playing .look-chart .clip-rect, .playing .look-chart .value, .playing .look-chart .invested, .playing .look-chart .end, .playing .look-rank .rank-row { animation: none; }
}
`;
