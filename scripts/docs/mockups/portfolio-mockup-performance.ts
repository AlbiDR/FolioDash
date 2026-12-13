// The Performance card of the Portfolio mockup: Portfolio value against Net invested, the range tabs and the step slider.

import { monotonePath, monthX, statementRing } from "./mockup-curves.ts";
import { BLUE, FAINT, FG, MUTED, type Svg } from "./mockup-svg.ts";
import { eur, LAST_MONTH, MONTH_COUNT, PORTFOLIO_INVESTED, PORTFOLIO_VALUE, round1 } from "./portfolio-mockup-data.ts";

const GRID = "#2c2e34";
const NET_LINE = "#a0a1a5";
const AXIS_STEP = 4;

function drawControls(svg: Svg): void {
  const tabs = ["1M", "3M", "6M", "YTD", "1Y", "All"];
  tabs.forEach((label, index) => {
    const selected = index === tabs.length - 1;
    svg.text(185 + 113 * (index + 0.5), 1896, label, 34, selected ? BLUE : MUTED, selected ? 600 : 500, "middle");
  });
  svg.line(185, 1938, 863, 1938, { stroke: GRID, width: 2 });
  svg.line(778, 1938, 834, 1938, { stroke: BLUE, width: 5, cap: "round" });
  svg.line(921, 1938, 1061, 1938, { stroke: "#32343a", width: 3, cap: "round" });
  [
    ["D", 921],
    ["W", 991],
    ["M", 1061],
  ].forEach(([label, cx], index) => {
    const x = Number(cx);
    const selected = index === 2;
    if (selected) {
      svg.circle(x, 1938, 17, { fill: "#222c42", stroke: "#3d5a92", width: 1.5 });
      svg.circle(x, 1938, 8, { fill: BLUE });
    } else {
      svg.circle(x, 1938, 6, { fill: "#1a1b1f", stroke: "#585b63", width: 2.5 });
    }
    svg.text(x, 1896, String(label), 28, selected ? BLUE : FAINT, selected ? 600 : 500, "middle");
  });
}

function drawChart(svg: Svg): void {
  svg.open("performance-chart");
  const all = [...PORTFOLIO_INVESTED, ...PORTFOLIO_VALUE];
  const low = Math.floor(Math.floor(Math.min(...all) / 1000) / AXIS_STEP) * AXIS_STEP;
  const high = -Math.floor(Math.floor(-Math.max(...all) / 1000) / AXIS_STEP) * AXIS_STEP;
  const y = (euros: number): number => round1(3019 - ((euros / 1000 - low) / (high - low)) * (3019 - 2534));
  const ticks: number[] = [];
  for (let tick = low; tick <= high; tick += AXIS_STEP) ticks.push(tick);
  for (const tick of ticks)
    svg.line(205, y(tick * 1000), 990, y(tick * 1000), { stroke: GRID, width: 1.5, dash: "3 9" });
  svg.line(205, 3030, 990, 3030, { stroke: "#3a3c42", width: 2 });
  svg.rect(205, 2515, 785, 515, 0, { fill: "url(#hatch)" });
  const value = PORTFOLIO_VALUE.map((amount, month) => [monthX(month), y(amount)] as const);
  const curve = monotonePath(value);
  const first = value[0] ?? [0, 0];
  const last = value[value.length - 1] ?? [0, 0];
  svg.path(`${curve} L${String(last[0])},3030 L${String(first[0])},3030 Z`, { fill: "url(#perf-fill)" });
  // Net invested is a step line: it jumps at the month money was paid in.
  const steps: (readonly [number, number])[] = [[monthX(0), y(PORTFOLIO_INVESTED[0] ?? 0)]];
  for (let month = 1; month < MONTH_COUNT; month++) {
    const before = PORTFOLIO_INVESTED[month - 1] ?? 0;
    const now = PORTFOLIO_INVESTED[month] ?? 0;
    if (now !== before) steps.push([monthX(month), y(before)]);
    steps.push([monthX(month), y(now)]);
  }
  svg.path(`M${steps.map(([sx, sy]) => `${String(sx)},${String(sy)}`).join(" L")}`, {
    stroke: NET_LINE,
    width: 5,
    extra: 'stroke-dasharray="14 10"',
  });
  svg.path(curve, { stroke: BLUE, width: 5.5 });
  for (const [px, py] of value.slice(0, -1)) statementRing(svg, px, py, BLUE);
  svg.circle(last[0], last[1], 13, { fill: BLUE });
  svg.circle(monthX(LAST_MONTH), y(PORTFOLIO_INVESTED[LAST_MONTH] ?? 0), 13, { fill: MUTED });
  for (const tick of ticks) svg.text(1096, y(tick * 1000), `${String(tick)}k`, 28, FAINT, 400, "end");
  for (const [label, x] of [
    ["Oct 25", 344],
    ["Jan 26", 482],
    ["Apr 26", 621],
    ["Jul 26", 759],
    ["Oct 26", 898],
  ] as const) {
    svg.line(x, 3030, x, 3042, { stroke: "#4a4c53", width: 2 });
    svg.text(x, 3082, label, 28, FAINT, 400, "middle");
  }
  svg.close();
}

export function drawPerformanceCard(svg: Svg): void {
  svg.open("performance");
  svg.card(142, 1561, 996, 1187, "performance");
  svg.text(185, 1629, "Performance", 46, FG, 600);
  svg.line(185, 1714, 247, 1714, { stroke: BLUE, width: 5, cap: "round" });
  svg.text(262, 1714, "Portfolio value", 31, MUTED, 400);
  svg.text(185, 1782, eur(PORTFOLIO_VALUE[LAST_MONTH] ?? 0), 60, FG, 600);
  svg.line(660, 1714, 717, 1714, { stroke: NET_LINE, width: 5, dash: "14 10" });
  svg.text(732, 1714, "Net invested", 31, MUTED, 400);
  svg.text(660, 1786, eur(PORTFOLIO_INVESTED[LAST_MONTH] ?? 0), 46, FG, 500);
  drawControls(svg);
  svg.open("performance-body", "translate(0,-521)");
  drawChart(svg);
  svg.line(185, 3152, 1096, 3152, { stroke: "#2a2c31" });
  svg.text(185, 3210, "Chart tools and values", 33, FG, 400);
  svg.chevron(1064, 3210, FAINT, 0.8, "down");
  svg.close();
  svg.close();
}
