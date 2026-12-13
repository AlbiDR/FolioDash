// A fund's page (Global Equity, which has 18 statements) in the Portfolio card language, drawn from a capture of the real
// screen: ISIN with Copy ISIN, then Value, Gain, Net invested, Share of portfolio and Month on month in one hero card, the
// Performance chart, and Statement history. The labels are the app's. Every figure comes from the invented history in
// portfolio-mockup-data.ts.

import { monotonePath, statementRing } from "../mockup-curves.ts";
import { BLUE, FAINT, FG, FUND_COLOURS, HIGH_GREEN, LOSS, MAGENTA, MUTED, type Svg } from "../mockup-svg.ts";
import { eur, FUND_SERIES, LAST_MONTH, percent, PORTFOLIO_VALUE, round1 } from "../portfolio-mockup-data.ts";
import {
  CARD_W,
  CARD_X,
  drawBackHeader,
  drawDisclosure,
  drawTabs,
  endPage,
  GAP,
  LEFT,
  RIGHT,
  shortMonth,
  startPage,
  statementDate,
  drawHeroCard,
  drawStepSlider,
} from "./screen-mockup-kit.ts";

const FUND = FUND_SERIES[0];
const COLOUR = FUND_COLOURS[0] ?? MAGENTA;
/** The Fund page chart keeps the accent line, since it shows one fund (portfolio-mobile-redesign.md, Section bar). */
const LINE = BLUE;
const GRID = "#2c2e34";
const NET_LINE = "#a0a1a5";
const FIRST = 0;

const valueAt = (month: number): number => FUND?.value[month] ?? 0;
const investedAt = (month: number): number => FUND?.invested[month] ?? 0;
const gain = (month: number): number => valueAt(month) - investedAt(month);
const tone = (n: number): string => (n >= 0 ? HIGH_GREEN : LOSS);

/** The Portfolio value card of the Portfolio screen, for one fund (titled Fund value) (decision: one card, one look, on every screen). */
function drawHero(svg: Svg, top: number): number {
  const total = gain(LAST_MONTH);
  const change = valueAt(LAST_MONTH) - valueAt(LAST_MONTH - 1) - (FUND?.flow[LAST_MONTH] ?? 0);
  return drawHeroCard(svg, top, {
    title: "Fund value",
    context: `·  ${statementDate(LAST_MONTH)}`,
    value: eur(valueAt(LAST_MONTH)),
    invested: eur(investedAt(LAST_MONTH)),
    gainLabel: "Gain",
    gain: {
      amount: eur(total, true),
      pct: percent((100 * total) / investedAt(LAST_MONTH)),
      colour: tone(total),
    },
    rows: [
      {
        label: "Month on month",
        amount: eur(change, true),
        pct: percent((100 * change) / valueAt(LAST_MONTH - 1)),
        colour: tone(change),
      },
      {
        label: "Share of portfolio",
        swatch: COLOUR,
        text: percent((100 * valueAt(LAST_MONTH)) / (PORTFOLIO_VALUE[LAST_MONTH] ?? 1), false),
      },
      { label: "ISIN", text: FUND?.code ?? "" },
    ],
    button: "Copy ISIN",
    disclosure: "How it's measured",
  });
}

/** Axis labels in the app's style: 5,5k. */
const kLabel = (thousands: number): string => `${String(thousands).replace(".", ",")}k`;

function drawChart(svg: Svg, top: number): void {
  svg.open("fund-chart");
  const x0 = 105;
  const x1 = 890;
  const plotTop = top + 20;
  const plotBottom = top + 505;
  const months = Array.from({ length: LAST_MONTH - FIRST + 1 }, (_, i) => FIRST + i);
  const all = months.flatMap((month) => [valueAt(month), investedAt(month)]);
  const step = 5000;
  const low = Math.floor(Math.min(...all) / step) * step;
  const high = Math.ceil(Math.max(...all) / step) * step;
  const y = (euros: number): number => round1(plotBottom - ((euros - low) / (high - low)) * (plotBottom - plotTop));
  const x = (month: number): number => round1(x0 + ((month - FIRST) / (LAST_MONTH - FIRST)) * (x1 - x0));
  const ticks: number[] = [];
  for (let tick = low; tick <= high; tick += step) ticks.push(tick);
  for (const tick of ticks)
    svg.line(x0, y(tick), x1 + 4, y(tick), {
      stroke: GRID,
      width: 1.5,
      dash: "3 9",
    });
  svg.line(x0, plotBottom + 11, x1 + 4, plotBottom + 11, {
    stroke: "#3a3c42",
    width: 2,
  });
  svg.rect(x0, plotTop - 15, x1 - x0, plotBottom - plotTop + 26, 0, {
    fill: "url(#hatch)",
  });
  const points = months.map((month) => [x(month), y(valueAt(month))] as const);
  const first = points[0] ?? [0, 0];
  const last = points[points.length - 1] ?? [0, 0];
  const curve = monotonePath(points);
  svg.path(
    `${curve} L${String(last[0])},${String(plotBottom + 11)} L${String(first[0])},${String(plotBottom + 11)} Z`,
    {
      fill: LINE,
      extra: 'fill-opacity="0.14"',
    },
  );
  // Net invested is a step line: it only moves in the month money was paid in.
  const steps: (readonly [number, number])[] = [[x(FIRST), y(investedAt(FIRST))]];
  for (const month of months.slice(1)) {
    if (investedAt(month) !== investedAt(month - 1)) steps.push([x(month), y(investedAt(month - 1))]);
    steps.push([x(month), y(investedAt(month))]);
  }
  svg.path(`M${steps.map(([sx, sy]) => `${String(sx)},${String(sy)}`).join(" L")}`, {
    stroke: NET_LINE,
    width: 5,
    extra: 'stroke-dasharray="14 10"',
  });
  svg.path(curve, { stroke: LINE, width: 5.5 });
  for (const [px, py] of points.slice(0, -1)) statementRing(svg, px, py, LINE);
  svg.circle(last[0], last[1], 13, { fill: LINE });
  svg.circle(x(LAST_MONTH), y(investedAt(LAST_MONTH)), 13, { fill: MUTED });
  for (const tick of ticks) svg.text(RIGHT, y(tick), kLabel(tick / 1000), 28, FAINT, 400, "end");
  for (const month of [3, 6, 9, 12, 15]) {
    svg.line(x(month), plotBottom + 11, x(month), plotBottom + 23, {
      stroke: "#4a4c53",
      width: 2,
    });
    svg.text(x(month), plotBottom + 53, shortMonth(month), 28, FAINT, 400, "middle");
  }
  svg.close();
}

function drawPerformance(svg: Svg, top: number): number {
  svg.open("fund-performance");
  const height = 1187;
  svg.card(CARD_X, top, CARD_W, height, "fund-performance");
  svg.text(LEFT, top + 68, "Performance", 46, FG, 600);
  svg.line(LEFT, top + 153, LEFT + 62, top + 153, {
    stroke: LINE,
    width: 5,
    cap: "round",
  });
  svg.text(LEFT + 77, top + 153, "Fund value", 31, MUTED, 400);
  svg.text(LEFT, top + 221, eur(valueAt(LAST_MONTH)), 60, FG, 600);
  svg.line(560, top + 153, 617, top + 153, {
    stroke: NET_LINE,
    width: 5,
    dash: "14 10",
  });
  svg.text(632, top + 153, "Net invested", 31, MUTED, 400);
  svg.text(560, top + 225, eur(investedAt(LAST_MONTH)), 46, FG, 500);
  // The range tabs are the app's seven; the chart is the shared line chart, so the D W M step sits at the right of the row.
  const tabs = ["1M", "3M", "6M", "YTD", "1Y", "3Y", "All"];
  const step = 100;
  tabs.forEach((label, index) => {
    const selected = index === tabs.length - 1;
    svg.text(
      LEFT + step * (index + 0.5),
      top + 335,
      label,
      34,
      selected ? BLUE : MUTED,
      selected ? 600 : 500,
      "middle",
    );
  });
  svg.line(LEFT, top + 377, LEFT + step * tabs.length, top + 377, { stroke: GRID, width: 2 });
  drawStepSlider(svg, RIGHT, top + 377, top + 335);
  const centre = LEFT + step * (tabs.length - 0.5);
  svg.line(centre - 28, top + 377, centre + 28, top + 377, {
    stroke: BLUE,
    width: 5,
    cap: "round",
  });
  drawChart(svg, top + 433);
  drawDisclosure(svg, top + 1065, "Chart tools and values");
  svg.close();
  return top + height;
}

function drawHistory(svg: Svg, top: number): number {
  svg.open("statement-history");
  const recent = Array.from({ length: 12 }, (_, i) => LAST_MONTH - i);
  const rowHeight = 96;
  const tableTop = top + 215;
  const height = 215 + 40 + recent.length * rowHeight + 122 + 122 + 14;
  svg.card(CARD_X, top, CARD_W, height, "history");
  svg.text(LEFT, top + 68, "Statement history", 46, FG, 600);
  svg.text(LEFT, top + 131, `12 of ${String(LAST_MONTH + 1)} statements  ·  newest first`, 30, MUTED, 400);
  svg.text(LEFT, tableTop, "Statement", 26, FAINT, 400);
  svg.text(650, tableTop, "Value", 26, FAINT, 400, "end");
  svg.text(RIGHT, tableTop, "Net invested", 26, FAINT, 400, "end");
  recent.forEach((month, index) => {
    const y = tableTop + 70 + index * rowHeight;
    svg.line(LEFT, y - rowHeight / 2, RIGHT, y - rowHeight / 2, {
      stroke: "#2a2c31",
    });
    svg.text(LEFT, y, statementDate(month), 30, FG, 400);
    svg.text(650, y, eur(valueAt(month)), 30, FG, 500, "end");
    svg.text(RIGHT, y, eur(investedAt(month)), 30, MUTED, 400, "end");
  });
  let y = tableTop + 70 + recent.length * rowHeight - rowHeight / 2;
  y = drawDisclosure(svg, y, "Earlier statements", "right", "6 more, back to 15 Jul 2025");
  drawDisclosure(svg, y, "Compare all statements month by month", "right");
  svg.close();
  return top + height;
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startPage(pageHeight);
  drawBackHeader(svg, FUND?.nickname ?? "", { refresh: true });
  let y = drawHero(svg, 245);
  y = drawPerformance(svg, y + GAP);
  y = drawHistory(svg, y + GAP);
  const height = drawTabs(svg, y + GAP);
  return { markup: endPage(svg), height };
}

/** Builds the Fund page picture: drawn once to measure the layout, then again at that height. */
export function buildFundPage(): { markup: string; height: number } {
  return render(render(7000).height);
}
