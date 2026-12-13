// The Monthly change in gain card of the Portfolio mockup: the selected month by fund, and one bar per month.

import { monthX } from "./mockup-curves.ts";
import { BAR_GREEN, BAR_GREEN_HIGH, BAR_RED, FAINT, FG, GREEN, LOSS, MUTED, type Svg } from "./mockup-svg.ts";
import {
  eur,
  fundChanges,
  LAST_MONTH,
  MONTH_COUNT,
  monthGain,
  monthReturn,
  percent,
  round1,
} from "./portfolio-mockup-data.ts";

const BASE = 10485;
const BAR_WIDTH = 22;
/** The current month is set apart from the shared month scale. */
const barX = (month: number): number => monthX(month) + (month === LAST_MONTH ? 14 : 0);

/** Rough width of a figure at the 56 size, so the percentage can sit after it. */
function figureWidth(text: string): number {
  const widths: Readonly<Record<string, number>> = { ",": 0.27, ".": 0.27, "€": 0.62, "+": 0.6, "-": 0.38 };
  return Array.from(text).reduce((sum, char) => sum + (widths[char] ?? 0.62), 0) * 56;
}

function drawByFund(svg: Svg, month: number): void {
  svg.text(185, 10045, "By fund", 26, FAINT, 400);
  const rows = fundChanges(month);
  const largest = Math.max(...rows.map((row) => Math.abs(row.change)));
  rows.forEach((row, index) => {
    const y = 10100 + 100 * index;
    const colour = row.change >= 0 ? GREEN : LOSS;
    svg.text(185, y, row.nickname, 30, FG, 400);
    svg.runs(1096, y, 31, "end", [
      [eur(row.change, true), colour, 600, 0],
      [percent(row.percent), colour, 400, 18],
    ]);
    // A split track with a small gap either side of a centre pill: gains grow right, losses left.
    svg.rect(185, y + 34, 449.5, 8, 4, { fill: "#232429" });
    svg.rect(646.5, y + 34, 449.5, 8, 4, { fill: "#232429" });
    const length = Math.max(8, round1((449.5 * Math.abs(row.change)) / largest));
    svg.rect(row.change >= 0 ? 646.5 : 634.5 - length, y + 34, length, 8, 4, {
      fill: row.change >= 0 ? GREEN : BAR_RED,
    });
    svg.rect(638.5, y + 27, 4, 22, 2, { fill: "#5a5d65" });
  });
}

function drawBars(svg: Svg, selected: number): void {
  svg.open("gain-chart", "translate(0,259)");
  for (const k of [2, 1, -1]) {
    svg.line(188, BASE - 105 * k, 1022, BASE - 105 * k, { stroke: "#2c2e34", width: 1.5, dash: "3 9" });
  }
  for (const [k, label] of [
    [2, "+2k"],
    [1, "+1k"],
    [0, "0"],
    [-1, "-1k"],
  ] as const) {
    svg.text(1096, BASE - 105 * k, label, 29, MUTED, 400, "end");
  }
  svg.line(188, BASE, 1022, BASE, { stroke: "#33353b", width: 2 });
  svg.line(974, 10262, 974, 10638, { stroke: "#50535b", width: 2, dash: "5 7" });
  // The first month has no bar: there is no statement before it.
  for (let month = 1; month < MONTH_COUNT; month++) {
    const gain = monthGain(month);
    const height = Math.max(6, Math.abs(gain) * 0.105);
    const bright = month === selected;
    const extra = bright ? "" : 'fill-opacity="0.55"';
    if (gain >= 0) {
      svg.rect(barX(month) - BAR_WIDTH / 2, BASE - height, BAR_WIDTH, height, 6, {
        fill: bright ? BAR_GREEN_HIGH : BAR_GREEN,
        extra,
      });
    } else {
      svg.rect(barX(month) - BAR_WIDTH / 2, BASE, BAR_WIDTH, height, 6, { fill: bright ? LOSS : BAR_RED, extra });
    }
  }
  svg.line(188, 10638, 1022, 10638, { stroke: "#3a3c42", width: 2 });
  for (const [label, month] of [
    ["Oct 25", 3],
    ["Jan 26", 6],
    ["Apr 26", 9],
    ["Jul 26", 12],
    ["Oct 26", 15],
  ] as const) {
    svg.line(barX(month), 10638, barX(month), 10650, { stroke: "#4a4c53", width: 2 });
    svg.text(barX(month), 10688, label, 29, MUTED, 400, "middle");
  }
  svg.close();
}

/** `november` draws the state with November selected, a month with losing funds. */
export function drawGainCard(svg: Svg, november: boolean): void {
  const month = november ? LAST_MONTH - 1 : LAST_MONTH;
  const total = eur(monthGain(month), true);
  const colour = monthGain(month) >= 0 ? GREEN : LOSS;
  svg.open("monthly-change-in-gain");
  svg.card(142, 9749, 996, 1380, "gain");
  svg.text(185, 9817, "Monthly change in gain", 46, FG, 600);
  svg.text(185, 9885, november ? "November 2026" : "Month so far", 30, MUTED, 400);
  svg.text(185, 9951, total, 60, colour, 600);
  svg.text(Math.round(185 + figureWidth(total) + 22), 9957, percent(monthReturn(month)), 38, colour, 500);
  drawByFund(svg, month);
  drawBars(svg, month);
  svg.line(185, 11007, 1096, 11007, { stroke: "#2a2c31" });
  svg.text(185, 11070, "Chart tools and values", 33, FG, 400);
  svg.chevron(1064, 11070, FAINT, 0.8, "down");
  svg.close();
}
