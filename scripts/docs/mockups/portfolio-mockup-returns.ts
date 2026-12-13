// The Monthly returns card of the Portfolio mockup: year blocks, newest first, one self-labelled cell per month.

import { FAINT, FG, GREEN, LOSS, MUTED, type Svg } from "./mockup-svg.ts";
import { compoundedReturn, LAST_MONTH, monthReturn, percent, round1 } from "./portfolio-mockup-data.ts";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GAINS = ["#252a28", "#25382f", "#29503e", "#2f6a51"];
const LOSSES = ["#2b2629", "#36292f", "#4a2f38", "#5e3541"];

/** The colour step of a cell: four steps either side of zero, the same as the key. */
function heat(value: number): string {
  const size = Math.abs(value);
  const step = size < 0.5 ? 0 : size < 1.5 ? 1 : size < 3 ? 2 : 3;
  return (value >= 0 ? GAINS : LOSSES)[step] ?? "#252a28";
}

interface YearBlock {
  readonly year: number;
  /** January to December; `null` before the first statement. */
  readonly returns: readonly (number | null)[];
  readonly totalLabel: string;
  readonly total: string;
  readonly labelWidth: number;
}

/** Month 6 is Jan 2026 and month 0 is Jul 2025, which has no return: there is no statement before it. */
function yearBlocks(): YearBlock[] {
  const fromMonths = (months: readonly number[]): number[] => months.filter((month) => month > 0);
  const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const thisYear = range(6, LAST_MONTH);
  const lastYear = range(0, 5);
  return [
    {
      year: 2026,
      returns: thisYear.map((month) => monthReturn(month)),
      totalLabel: "Year to date",
      total: percent(compoundedReturn(fromMonths(thisYear))),
      labelWidth: 128,
    },
    {
      year: 2025,
      returns: [
        ...Array.from<null>({ length: 6 }).fill(null),
        ...lastYear.map((month) => (month === 0 ? null : monthReturn(month))),
      ],
      totalLabel: "Aug to Dec",
      total: percent(compoundedReturn(fromMonths(lastYear))),
      labelWidth: 128,
    },
  ];
}

function drawYear(svg: Svg, block: YearBlock, index: number): void {
  const cellWidth = (911 - 5 * 10) / 6;
  const cellHeight = 96;
  const gap = 10;
  const top = 12730 + 320 * index;
  svg.text(185, top, String(block.year), 32, FG, 600);
  svg.text(1096, top, block.total, 32, block.total.startsWith("+") ? GREEN : LOSS, 600, "end");
  svg.text(1096 - block.labelWidth - 16, top + 1, block.totalLabel, 26, MUTED, 400, "end");
  // A half-year before the first statement is left out.
  const skipFirstHalf = block.returns.slice(0, 6).every((value) => value === null);
  for (let month = skipFirstHalf ? 6 : 0; month < 12; month++) {
    const x = 185 + (month % 6) * (cellWidth + gap);
    const y = top + 40 + (skipFirstHalf ? 0 : Math.floor(month / 6)) * (cellHeight + gap);
    const value = block.returns[month] ?? null;
    const partial = block.year === 2026 && month === 11;
    const centre = x + cellWidth / 2;
    if (value === null) {
      svg.rect(round1(x), y, round1(cellWidth), cellHeight, 16, { fill: "#1f2024" });
      svg.text(centre, y + 30, MONTH_NAMES[month] ?? "", 24, "#5d6068", 400, "middle");
      svg.text(centre, y + 66, "-", 30, "#5d6068", 400, "middle");
      continue;
    }
    svg.rect(round1(x), y, round1(cellWidth), cellHeight, 16, {
      fill: heat(value),
      ...(partial ? { stroke: "#6a6d75", width: 1.5, extra: 'stroke-dasharray="5 5"' } : {}),
    });
    svg.text(centre, y + 30, partial ? "Dec so far" : (MONTH_NAMES[month] ?? ""), 24, MUTED, 400, "middle");
    svg.text(centre, y + 66, percent(value), 30, value >= 0 ? "#e3f7ee" : "#f4dede", 500, "middle");
  }
}

/** The colour key: the same four steps as the cells, losses left of zero and gains right, like the by-fund bars. */
function drawKey(svg: Svg): void {
  const steps = [-4, -2, -1, -0.1, 0.1, 1, 2, 4];
  const width = (911 - 6 * 4 - 14) / 8;
  let x = 185;
  steps.forEach((value, index) => {
    svg.rect(round1(x), 13232, round1(width), 18, 5, { fill: heat(value) });
    x += width + (index === 3 ? 14 : 4);
  });
  ["-3%", "-1,5%", "-0,5%", "0", "+0,5%", "+1,5%", "+3%"].forEach((label, j) => {
    const nudge = j < 3 ? 2 : j === 3 ? 7 : 12;
    svg.text(round1(185 + (j + 1) * width + j * 4 + nudge), 13282, label, 24, FAINT, 400, "middle");
  });
}

export function drawReturnsCard(svg: Svg): void {
  svg.open("monthly-returns");
  svg.card(142, 12579, 996, 885, "returns");
  svg.text(185, 12647, "Monthly returns", 46, FG, 600);
  yearBlocks().forEach((block, index) => {
    drawYear(svg, block, index);
  });
  drawKey(svg);
  svg.line(185, 13342, 1096, 13342, { stroke: "#2a2c31" });
  svg.text(185, 13405, "How it's measured", 33, FG, 400);
  svg.chevron(1064, 13405, FAINT, 0.8, "down");
  svg.close();
}
