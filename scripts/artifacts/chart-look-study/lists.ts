// Source for the isolated, generated chart look study. Synthetic funds only; not imported by the application.
import { scaleLinear } from "d3-scale";
import { curveMonotoneX, line } from "d3-shape";
import { svg } from "./charts.ts";

/** Gain as a share of what was put in, for twelve invented funds, best first. */
export const GAINS: readonly { readonly name: string; readonly gain: number }[] = [
  { name: "Global equity", gain: 42.1 },
  { name: "Technology", gain: 36.4 },
  { name: "Emerging markets", gain: 24.8 },
  { name: "Developed ex-US", gain: 19.2 },
  { name: "Small companies", gain: 12.7 },
  { name: "Real estate", gain: 7.9 },
  { name: "Corporate bonds", gain: 3.1 },
  { name: "Government bonds", gain: -1.8 },
  { name: "Commodities", gain: -6.4 },
  { name: "Gold", gain: -9.9 },
  { name: "Energy", gain: -14.2 },
  { name: "Clean power", gain: -18.5 },
];

const LIST_WIDTH = 560;
const ROW = 26;
const LABEL = 124;
const VALUE = 56;
const gainScale = scaleLinear()
  .domain([-20, 45])
  .range([LABEL + 8, LIST_WIDTH - VALUE]);
const zero = gainScale(0);

function formatGain(gain: number): string {
  return svg`${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain).toFixed(1)} %`;
}

/** The ranking as it reads today: a solid bar from zero. */
export function barRanking(): string {
  const rows = GAINS.map((fund, index) => {
    const y = index * ROW;
    const x = Math.min(zero, gainScale(fund.gain));
    const width = Math.abs(gainScale(fund.gain) - zero);
    return svg`<g class="rank-row" style="--i:${index}"><text class="rank-name" x="0" y="${y + 17}">${fund.name}</text><rect class="rank-bar ${fund.gain < 0 ? "neg" : "pos"}" x="${x}" y="${y + 6}" width="${width}" height="14" rx="3"/><text class="rank-value" x="${LIST_WIDTH}" y="${y + 17}" text-anchor="end">${formatGain(fund.gain)}</text></g>`;
  }).join("");
  return svg`<svg class="look-rank" viewBox="0 0 ${LIST_WIDTH} ${GAINS.length * ROW}" role="img" aria-label="Gain by fund, as bars">${rows}<line class="rank-zero" x1="${zero}" x2="${zero}" y1="0" y2="${GAINS.length * ROW}"/></svg>`;
}

/** The same ranking as a dashed hairline to a dot, the shape a diverging ranking is easiest to read in. */
export function lollipopRanking(): string {
  const rows = GAINS.map((fund, index) => {
    const y = index * ROW;
    const x = gainScale(fund.gain);
    return svg`<g class="rank-row" style="--i:${index}"><text class="rank-name" x="0" y="${y + 17}">${fund.name}</text><line class="rank-stem" x1="${zero}" x2="${x}" y1="${y + 13}" y2="${y + 13}"/><circle class="rank-dot ${fund.gain < 0 ? "neg" : "pos"}" cx="${x}" cy="${y + 13}" r="6"/><text class="rank-value" x="${LIST_WIDTH}" y="${y + 17}" text-anchor="end">${formatGain(fund.gain)}</text></g>`;
  }).join("");
  return svg`<svg class="look-rank" viewBox="0 0 ${LIST_WIDTH} ${GAINS.length * ROW}" role="img" aria-label="Gain by fund, as lollipops">${rows}<line class="rank-zero" x1="${zero}" x2="${zero}" y1="0" y2="${GAINS.length * ROW}"/></svg>`;
}

const SPARK_WIDTH = 160;
const SPARK_HEIGHT = 40;

function sparkValues(seed: number): readonly number[] {
  return Array.from(
    { length: 12 },
    (_, index) => 100 + index * (seed % 5) + 9 * Math.sin(index * (0.7 + seed / 9) + seed),
  );
}

/** A row sparkline. svg`quiet` is one hairline with an end dot; otherwise it carries a fill and a thicker stroke. */
export function sparkline(seed: number, quiet: boolean): string {
  const values = sparkValues(seed);
  const x = scaleLinear()
    .domain([0, values.length - 1])
    .range([4, SPARK_WIDTH - 4]);
  const y = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .range([SPARK_HEIGHT - 5, 5]);
  const path =
    line<number>()
      .x((_, index) => x(index))
      .y((value) => y(value))
      .curve(curveMonotoneX)(values) ?? "";
  const last = values.length - 1;
  const points = values.map((value, index) => svg`${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(";");
  const fill = quiet
    ? ""
    : svg`<path class="spark-area" d="${path} L ${x(last)} ${SPARK_HEIGHT} L ${x(0)} ${SPARK_HEIGHT} Z"/>`;
  return svg`<svg class="spark ${quiet ? "quiet" : "plain"}" viewBox="0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}" data-points="${points}" data-values="${values.map((value) => value.toFixed(1)).join(";")}" role="img" aria-label="Twelve-month trend">${fill}<path class="spark-line" d="${path}" fill="none" pathLength="1"/><line class="spark-cross" y1="2" y2="${SPARK_HEIGHT - 2}" x1="0" x2="0"/><circle class="spark-dot" cx="${x(last)}" cy="${y(values[last] ?? 0)}" r="3"/></svg>`;
}
