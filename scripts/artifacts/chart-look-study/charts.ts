// Source for the isolated, generated chart look study. Not imported by the application.
// Paths are computed here with the same d3 modules the production chart uses, from synthetic data only.
import { scaleLinear } from "d3-scale";
import { type CurveFactory, area, curveLinear, curveMonotoneX, curveNatural, curveStepAfter, line } from "d3-shape";

/** Tagged template for SVG strings: numbers print as they are, without a per-value conversion. */
export function svg(strings: TemplateStringsArray, ...values: readonly (string | number)[]): string {
  return strings.reduce((text, part, index) => text + part + String(values[index] ?? ""), "");
}

export type CurveName = "linear" | "monotone" | "natural";
export type BackdropName = "grid" | "fade-grid" | "hatch" | "dots" | "none";
export type RevealName = "none" | "rise" | "sweep" | "draw";
export type MarkerName = "none" | "dots" | "rings";

export interface LookOptions {
  readonly id: string;
  readonly curve: CurveName;
  readonly backdrop: BackdropName;
  /** Fade the line out at both ends. */
  readonly fadeEnds: boolean;
  readonly reveal: RevealName;
  readonly markers: MarkerName;
  /** Fill under the value line. */
  readonly area: boolean;
}

const WIDTH = 640;
const HEIGHT = 240;
const MARGIN = { top: 16, right: 56, bottom: 28, left: 12 } as const;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const FACTORIES: Record<CurveName, CurveFactory> = {
  linear: curveLinear,
  monotone: curveMonotoneX,
  natural: curveNatural,
};

/** Synthetic month-end values with one sudden drop, which is where a smoothing curve shows what it invents. */
export const VALUES: readonly number[] = Array.from({ length: 25 }, (_, index) =>
  Math.round(
    30000 +
      index * 900 +
      2600 * Math.sin(index * 0.9) +
      1800 * Math.sin(index * 2.3) -
      (index === 17 ? 8200 : 0) -
      (index === 18 ? 3000 : 0),
  ),
);
/** Net invested only changes when money is added, so it is a step in every variant. */
export const INVESTED: readonly number[] = VALUES.map((_, index) => 26000 + Math.floor(index / 4) * 2400);

const xScale = scaleLinear()
  .domain([0, VALUES.length - 1])
  .range([MARGIN.left, WIDTH - MARGIN.right]);
const low = Math.min(...VALUES, ...INVESTED);
const high = Math.max(...VALUES, ...INVESTED);
const pad = (high - low) * 0.08;
const yScale = scaleLinear()
  .domain([low - pad, high + pad])
  .range([HEIGHT - MARGIN.bottom, MARGIN.top]);

const plot = { x0: MARGIN.left, x1: WIDTH - MARGIN.right, y0: MARGIN.top, y1: HEIGHT - MARGIN.bottom };

function monthLabel(index: number): string {
  const month = index % 12;
  return svg`${MONTH_NAMES[month] ?? ""} ${String(25 + Math.floor(index / 12))}`;
}

function pathFor(values: readonly number[], factory: CurveFactory): string {
  return (
    line<number>()
      .x((_, index) => xScale(index))
      .y((value) => yScale(value))
      .curve(factory)(values) ?? ""
  );
}

/**
 * How far above the highest and below the lowest recorded value a curve draws, in euros. Samples every cubic segment
 * of the path, so it measures the drawing itself and not a formula.
 */
export function curveOvershoot(curve: CurveName): { readonly above: number; readonly below: number } {
  const tokens = pathFor(VALUES, FACTORIES[curve]).match(/[MCL]|-?[\d.]+(?:e-?\d+)?/g) ?? [];
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let previous: readonly [number, number] = [0, 0];
  for (let at = 0; at < tokens.length;) {
    const command = tokens[at++];
    const count = command === "C" ? 6 : 2;
    const numbers = tokens.slice(at, at + count).map(Number);
    at += count;
    if (command === "C") {
      const y1 = numbers[1] ?? 0;
      const y2 = numbers[3] ?? 0;
      const y3 = numbers[5] ?? 0;
      for (let step = 0; step <= 50; step++) {
        const t = step / 50;
        const u = 1 - t;
        const y = u ** 3 * previous[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      previous = [numbers[4] ?? 0, y3];
    } else {
      previous = [numbers[0] ?? 0, numbers[1] ?? 0];
      top = Math.min(top, previous[1]);
      bottom = Math.max(bottom, previous[1]);
    }
  }
  return {
    above: Math.max(0, Math.round(yScale.invert(top) - Math.max(...VALUES))),
    below: Math.max(0, Math.round(Math.min(...VALUES) - yScale.invert(bottom))),
  };
}

function backdrop(kind: BackdropName, id: string): string {
  const ticks = yScale.ticks(4);
  const rows = ticks
    .map(
      (tick) => svg`<line class="bd-line" x1="${plot.x0}" x2="${plot.x1}" y1="${yScale(tick)}" y2="${yScale(tick)}"/>`,
    )
    .join("");
  const width = plot.x1 - plot.x0;
  const height = plot.y1 - plot.y0;
  const fade = (name: string, stops: string, direction: "x" | "y"): string =>
    svg`<linearGradient id="${id}-${name}-g" gradientUnits="userSpaceOnUse" x1="${plot.x0}" y1="${plot.y0}" x2="${direction === "x" ? plot.x1 : plot.x0}" y2="${direction === "y" ? plot.y1 : plot.y0}">${stops}</linearGradient><mask id="${id}-${name}"><rect class="mask-fill" x="${plot.x0}" y="${plot.y0}" width="${width}" height="${height}" fill="url(#${id}-${name}-g)"/></mask>`;
  const stops = (list: readonly (readonly [number, number])[]): string =>
    list
      .map(([offset, opacity]) => svg`<stop offset="${offset}" stop-color="#fff" stop-opacity="${opacity}"/>`)
      .join("");
  if (kind === "none") return "";
  if (kind === "grid") return rows;
  if (kind === "fade-grid") {
    const mask = fade(
      "fx",
      stops([
        [0, 0],
        [0.16, 1],
        [0.84, 1],
        [1, 0],
      ]),
      "x",
    );
    return svg`<defs>${mask}</defs><g mask="url(#${id}-fx)">${rows}</g>`;
  }
  if (kind === "hatch") {
    const mask = fade(
      "fy",
      stops([
        [0, 0],
        [0.33, 1],
        [0.67, 1],
        [1, 0],
      ]),
      "y",
    );
    return svg`<defs><pattern id="${id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="bd-hatch" x1="0" y1="0" x2="0" y2="6"/></pattern>${mask}</defs><rect x="${plot.x0}" y="${plot.y0}" width="${width}" height="${height}" fill="url(#${id}-hatch)" mask="url(#${id}-fy)"/>`;
  }
  const radial = svg`<radialGradient id="${id}-dg" gradientUnits="userSpaceOnUse" cx="${plot.x0 + width / 2}" cy="${plot.y0 + height / 2}" r="${width * 0.55}" gradientTransform="translate(${plot.x0 + width / 2} ${plot.y0 + height / 2}) scale(1 ${(height / width) * 1.1}) translate(${-(plot.x0 + width / 2)} ${-(plot.y0 + height / 2)})">${stops(
    [
      [0, 1],
      [0.55, 0.9],
      [1, 0],
    ],
  )}</radialGradient><mask id="${id}-dm"><rect class="mask-fill" x="${plot.x0}" y="${plot.y0}" width="${width}" height="${height}" fill="url(#${id}-dg)"/></mask>`;
  return svg`<defs><pattern id="${id}-dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle class="bd-dot" cx="5" cy="5" r="0.9"/></pattern>${radial}</defs><rect x="${plot.x0}" y="${plot.y0}" width="${width}" height="${height}" fill="url(#${id}-dots)" mask="url(#${id}-dm)"/>`;
}

/** One illustrative value/net-invested chart. Illustrative SVG, not the production renderer. */
export function lineChart(options: LookOptions): string {
  const id = options.id;
  const factory = FACTORIES[options.curve];
  const valuePath = pathFor(VALUES, factory);
  const investedPath = pathFor(INVESTED, curveStepAfter);
  const areaPath =
    area<number>()
      .x((_, index) => xScale(index))
      .y0(plot.y1)
      .y1((value) => yScale(value))
      .curve(factory)(VALUES) ?? "";
  const lineFade = svg`<linearGradient id="${id}-lf" gradientUnits="userSpaceOnUse" x1="${plot.x0}" y1="0" x2="${plot.x1}" y2="0"><stop class="s0" offset="0" stop-opacity="0"/><stop class="s0" offset="0.1" stop-opacity="1"/><stop class="s0" offset="0.9" stop-opacity="1"/><stop class="s0" offset="1" stop-opacity="0"/></linearGradient>`;
  const areaFill = svg`<linearGradient id="${id}-af" x1="0" y1="0" x2="0" y2="1"><stop class="s0" offset="0" stop-opacity="0.3"/><stop class="s0" offset="1" stop-opacity="0"/></linearGradient>`;
  const clip = svg`<clipPath id="${id}-clip"><rect class="clip-rect" x="0" y="0" width="${WIDTH}" height="${HEIGHT}"/></clipPath>`;
  const stroke = options.fadeEnds ? svg`url(#${id}-lf)` : "";
  const points =
    options.markers === "none"
      ? ""
      : VALUES.map(
          (value, index) =>
            svg`<circle class="${options.markers === "rings" ? "mk-ring" : "mk-dot"}" cx="${xScale(index)}" cy="${yScale(value)}" r="${options.markers === "rings" ? 3.4 : 2.2}"/>`,
        ).join("");
  const labels = [0, 6, 12, 18, 24]
    .map(
      (index) =>
        svg`<text class="tick" x="${xScale(index)}" y="${HEIGHT - 8}" text-anchor="${index === 0 ? "start" : index === 24 ? "end" : "middle"}">${monthLabel(index)}</text>`,
    )
    .join("");
  const yLabels = yScale
    .ticks(4)
    .map(
      (tick) =>
        svg`<text class="tick" x="${plot.x1 + 8}" y="${yScale(tick)}" dominant-baseline="middle">${String(tick / 1000)}k</text>`,
    )
    .join("");
  const last = VALUES.length - 1;
  const series = svg`<g class="series" clip-path="url(#${id}-clip)">${options.area ? svg`<path class="area" d="${areaPath}" fill="url(#${id}-af)"/>` : ""}<path class="invested" d="${investedPath}" fill="none"/><path class="value" d="${valuePath}" fill="none" pathLength="1"${stroke === "" ? "" : svg` style="stroke:${stroke}"`}/>${points}<circle class="end" cx="${xScale(last)}" cy="${yScale(VALUES[last] ?? 0)}" r="4.5"/></g>`;
  return svg`<svg class="look-chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" data-reveal="${options.reveal}" role="img" aria-label="Synthetic portfolio value and net invested over 25 months"><defs>${lineFade}${areaFill}${clip}</defs>${backdrop(options.backdrop, id)}<g class="axis">${labels}${yLabels}</g>${series}</svg>`;
}
