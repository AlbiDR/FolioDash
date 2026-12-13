// A fund's page at 1440 px (Global Equity), drawn at true pixel size from a capture of the real desktop screen. The hero keeps
// its one row of five figures; Performance and Statement history now share a row, history as a narrow column, so a date and
// its figures are no longer a thousand pixels apart. The figures come from the invented history.

import { monotonePath } from "../mockup-curves.ts";
import { BLUE, FAINT, FG, FUND_COLOURS, HIGH_GREEN, LOSS, MAGENTA, MUTED, type Svg } from "../mockup-svg.ts";
import { eur, FUND_SERIES, LAST_MONTH, percent, PORTFOLIO_VALUE, round1 } from "../portfolio-mockup-data.ts";
import {
  CONTENT,
  drawHeroCardD,
  drawStepSliderD,
  endDesktop,
  foldRow,
  frame,
  GAP,
  panel,
  rule,
  startDesktop,
  TOP,
  X0,
} from "./desktop-mockup-kit.ts";
import { shortMonth, statementDate } from "./screen-mockup-kit.ts";

const FUND = FUND_SERIES[0];
const COLOUR = FUND_COLOURS[0] ?? MAGENTA;
/** The Fund page chart keeps the accent line, as on Portfolio. */
const LINE = BLUE;
const GRID = "#2c2e34";
const NET_LINE = "#a0a1a5";

const valueAt = (month: number): number => FUND?.value[month] ?? 0;
const investedAt = (month: number): number => FUND?.invested[month] ?? 0;
const tone = (n: number): string => (n >= 0 ? HIGH_GREEN : LOSS);

/** The Portfolio value card of the Portfolio screen, for one fund (titled Fund value); beside Performance, as it sits beside it on Portfolio. */
function drawHero(svg: Svg, x: number, y: number, w: number, h: number): void {
  const total = valueAt(LAST_MONTH) - investedAt(LAST_MONTH);
  const change = valueAt(LAST_MONTH) - valueAt(LAST_MONTH - 1) - (FUND?.flow[LAST_MONTH] ?? 0);
  drawHeroCardD(svg, x, y, w, h, {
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

function drawChart(svg: Svg, x0: number, x1: number, top: number, bottom: number): void {
  svg.open("fund-chart");
  const months = Array.from({ length: LAST_MONTH + 1 }, (_, i) => i);
  const all = months.flatMap((m) => [valueAt(m), investedAt(m)]);
  const step = 5000;
  const low = Math.floor(Math.min(...all) / step) * step;
  const high = Math.ceil(Math.max(...all) / step) * step;
  const y = (euros: number): number => round1(bottom - ((euros - low) / (high - low)) * (bottom - top));
  const x = (m: number): number => round1(x0 + (m / LAST_MONTH) * (x1 - x0));
  const ticks: number[] = [];
  for (let t = low; t <= high; t += step) ticks.push(t);
  for (const t of ticks) svg.line(x0, y(t), x1 + 6, y(t), { stroke: GRID, width: 1, dash: "2 5" });
  svg.line(x0, bottom + 6, x1 + 6, bottom + 6, { stroke: "#3a3c42", width: 1 });
  svg.rect(x0, top - 8, x1 - x0, bottom - top + 14, 0, {
    fill: "url(#hatch)",
    extra: 'opacity="0.35"',
  });
  const points = months.map((m) => [x(m), y(valueAt(m))] as const);
  const first = points[0] ?? [0, 0];
  const last = points[points.length - 1] ?? [0, 0];
  const curve = monotonePath(points);
  svg.path(`${curve} L${String(last[0])},${String(bottom + 6)} L${String(first[0])},${String(bottom + 6)} Z`, {
    fill: LINE,
    extra: 'fill-opacity="0.14"',
  });
  const steps: (readonly [number, number])[] = [[x(0), y(investedAt(0))]];
  for (const m of months.slice(1)) {
    if (investedAt(m) !== investedAt(m - 1)) steps.push([x(m), y(investedAt(m - 1))]);
    steps.push([x(m), y(investedAt(m))]);
  }
  svg.path(`M${steps.map(([sx, sy]) => `${String(sx)},${String(sy)}`).join(" L")}`, {
    stroke: NET_LINE,
    width: 2,
    extra: 'stroke-dasharray="6 5"',
  });
  svg.path(curve, { stroke: LINE, width: 2.5 });
  for (const [px, py] of points.slice(0, -1)) svg.circle(px, py, 3.6, { fill: "#1a1b1f", stroke: LINE, width: 1.8 });
  svg.circle(last[0], last[1], 6, { fill: LINE });
  svg.circle(x(LAST_MONTH), y(investedAt(LAST_MONTH)), 6, { fill: MUTED });
  for (const t of ticks) svg.text(x1 + 44, y(t), `${String(t / 1000)}k`, 12, FAINT, 400, "end");
  for (const m of [3, 6, 9, 12, 15]) {
    svg.line(x(m), bottom + 6, x(m), bottom + 11, {
      stroke: "#4a4c53",
      width: 1,
    });
    svg.text(x(m), bottom + 28, shortMonth(m), 12, FAINT, 400, "middle");
  }
  svg.close();
}

function drawPerformance(svg: Svg, x: number, y: number, w: number, h: number): void {
  svg.open("fund-performance");
  panel(svg, x, y, w, h);
  svg.text(x + 24, y + 40, "Performance", 18, FG, 600);
  svg.line(x + 24, y + 80, x + 46, y + 80, {
    stroke: LINE,
    width: 2.5,
    cap: "round",
  });
  svg.text(x + 54, y + 80, "Fund value", 14, MUTED, 400);
  svg.text(x + 24, y + 108, eur(valueAt(LAST_MONTH)), 22, FG, 600);
  svg.line(x + 264, y + 80, x + 286, y + 80, {
    stroke: NET_LINE,
    width: 2,
    dash: "6 5",
  });
  svg.text(x + 294, y + 80, "Net invested", 14, MUTED, 400);
  svg.text(x + 264, y + 108, eur(investedAt(LAST_MONTH)), 18, FG, 500);
  const tabs = ["1M", "3M", "6M", "YTD", "1Y", "3Y", "All"];
  tabs.forEach((label, i) => {
    const selected = i === tabs.length - 1;
    svg.text(x + 40 + i * 52, y + 152, label, 14, selected ? BLUE : MUTED, selected ? 600 : 500, "middle");
  });
  svg.line(x + 24, y + 164, x + 24 + 7 * 52, y + 164, {
    stroke: GRID,
    width: 1,
  });
  svg.line(x + 40 + 6 * 52 - 12, y + 164, x + 40 + 6 * 52 + 12, y + 164, {
    stroke: BLUE,
    width: 2,
    cap: "round",
  });
  drawStepSliderD(svg, x + w - 36, y + 164, y + 152);
  drawChart(svg, x + 24, x + w - 72, y + 196, y + h - 112);
  foldRow(svg, x + 24, y + h - 60, w - 48, "Chart tools and values");
  svg.close();
}

function drawHistory(svg: Svg, x: number, y: number, w: number, h: number): number {
  svg.open("statement-history");
  panel(svg, x, y, w, h);
  const left = x + 24;
  const colW = (w - 48 - 48) / 2;
  svg.text(left, y + 40, "Statement history", 18, FG, 600);
  svg.text(left, y + 68, `12 of ${String(LAST_MONTH + 1)} statements  ·  newest first`, 14, MUTED, 400);
  const head = y + 112;
  const recent = Array.from({ length: 12 }, (_, i) => LAST_MONTH - i);
  [0, 1].forEach((column) => {
    const cx = left + column * (colW + 48);
    svg.text(cx, head, "Statement", 12, FAINT, 400);
    svg.text(cx + colW - 130, head, "Value", 12, FAINT, 400, "end");
    svg.text(cx + colW, head, "Net invested", 12, FAINT, 400, "end");
    recent.slice(column * 6, column * 6 + 6).forEach((month, i) => {
      const cy = head + 36 + i * 40;
      rule(svg, cx, cy - 20, colW);
      svg.text(cx, cy, statementDate(month), 14, FG, 400);
      svg.text(cx + colW - 130, cy, eur(valueAt(month)), 14, FG, 500, "end");
      svg.text(cx + colW, cy, eur(investedAt(month)), 14, MUTED, 400, "end");
    });
  });
  const rowsEnd = head + 36 + 6 * 40 - 20;
  const ry = foldRow(svg, left, rowsEnd, w - 48, "Earlier statements", "right", "6 more, back to 15 Jul 2025");
  foldRow(svg, left, ry, w - 48, "Compare all statements month by month", "right");
  svg.close();
  return y + h;
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startDesktop(pageHeight);
  const rowTop = TOP;
  const rowHeight = 560;
  const heroWidth = 400;
  drawHero(svg, X0, rowTop, heroWidth, rowHeight);
  drawPerformance(svg, X0 + heroWidth + GAP, rowTop, CONTENT - heroWidth - GAP, rowHeight);
  const historyTop = rowTop + rowHeight + GAP;
  const historyHeight = 480;
  const bottom = drawHistory(svg, X0, historyTop, CONTENT, historyHeight);
  const height = bottom + 32;
  frame(svg, height, FUND?.nickname ?? "");
  return { markup: endDesktop(svg), height };
}

/** Builds the desktop Fund page picture: drawn once to find its height, then again at that height. */
export function buildFundDesktop(): { markup: string; height: number } {
  return render(render(2000).height);
}
