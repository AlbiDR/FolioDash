// Work expenses at 1440 px, drawn at true pixel size from a capture of the real desktop screen (05 Expenses/1-before). It keeps
// the screen the maintainer knows (Record a day beside Your week, then the year, then the record) and fixes what the capture
// shows: one slim sample notice, a save dock with the day total and both actions on one row, week rows on one grid with a
// footer that reads on the same columns, the year chips beside the heading, the averages card without its empty band and
// with the category split inside it, both year cards ending on one shared foot row, and record tiles that show their amount.
// Wording is the app's unless the redesign notes say otherwise; every figure comes from expenses-mockup-data.ts.

import { BLUE, BORDER, FAINT, FG, GREEN, MUTED, ORANGE, PANEL, CYAN, MAGENTA, type Svg } from "../mockup-svg.ts";
import {
  DAYS,
  DRAFT,
  dayTotal,
  FIELDS,
  isComplete,
  isZeroCost,
  missingText,
  money,
  PREVIOUS_YEAR_TOTAL,
  PROJECTION,
  SHORT_FIELDS,
  WEEK,
  WEEK_TOTAL,
  YEAR,
} from "./expenses-mockup-data.ts";
import { endDesktop, foldRow, frame, GAP, panel, rule, startDesktop, X0, X1 } from "./desktop-mockup-kit.ts";

const FIELD_FILL = { fill: "#202127", stroke: "#33363c", width: 1 } as const;
const ACCENT_SOFT = "#1d2a42";
const HERO = "#2b2c31";
/** One colour per cost field: the accent family is kept for the daily essentials, the optional costs are set apart. */
const FIELD_COLOURS = [BLUE, "#8fb3f0", "#4f78c4", MAGENTA, CYAN] as const;

const LEFT_W = 720;
const RIGHT_X = X0 + LEFT_W + GAP;
const RIGHT_W = X1 - RIGHT_X;
const CARD_PAD = 24;

/** The primary action: the accent fill with dark text, as Save is in the app. */
function primaryButton(svg: Svg, x: number, y: number, w: number, h: number, label: string): void {
  svg.rect(x, y, w, h, h / 2, { fill: BLUE });
  svg.text(x + w / 2, y + h / 2 + 1, label, 14, "#0b1220", 600, "middle");
}
function pillButton(svg: Svg, x: number, y: number, w: number, h: number, label: string, selected = false): void {
  svg.rect(
    x,
    y,
    w,
    h,
    h / 2,
    selected ? { fill: ACCENT_SOFT, stroke: BLUE, width: 1 } : { stroke: "#3a3c42", width: 1 },
  );
  svg.text(x + w / 2, y + h / 2 + 1, label, 14, selected ? FG : MUTED, 500, "middle");
}
function dot(svg: Svg, cx: number, cy: number, colour: string, hollow = false): void {
  if (hollow) svg.circle(cx, cy, 3.5, { stroke: colour, width: 1.5 });
  else svg.circle(cx, cy, 4, { fill: colour });
}
function moneyField(
  svg: Svg,
  x: number,
  y: number,
  w: number,
  label: string,
  cents: number | null,
  optional = false,
): void {
  svg.rect(x, y, w, 64, 12, FIELD_FILL);
  svg.runs(x + 14, y + 20, 13, "start", [
    [label, MUTED, 400, 0],
    ...(optional ? ([[" optional", FAINT, 400, 0]] as const) : []),
  ]);
  svg.text(
    x + 14,
    y + 44,
    cents === null ? "0,00" : money(cents).replace("€", ""),
    16,
    cents === null ? "#5d6068" : FG,
    500,
  );
  svg.text(x + w - 14, y + 44, "€", 14, FAINT, 400, "end");
}

function drawNotice(svg: Svg, y: number): number {
  svg.open("sample-notice");
  panel(svg, X0, y, X1 - X0, 48, PANEL);
  svg.circle(X0 + 26, y + 24, 8, { stroke: MUTED, width: 1.5 });
  svg.text(X0 + 26, y + 24, "i", 11, MUTED, 600, "middle");
  svg.runs(X0 + 44, y + 24, 14, "start", [
    ["This is a sample expense tracker. Set up Google on ", MUTED, 400, 0],
    ["Your data", FG, 500, 0],
    [" to start your own.", MUTED, 400, 0],
  ]);
  pillButton(svg, X1 - 16 - 176, y + 8, 176, 32, "Continue with Google");
  svg.close();
  return y + 48 + GAP;
}

function drawEntry(svg: Svg, y: number, h: number): void {
  svg.open("record-a-day");
  panel(svg, X0, y, LEFT_W, h);
  const x = X0 + CARD_PAD;
  const right = X0 + LEFT_W - CARD_PAD;
  const w = right - x;
  svg.text(x, y + 30, "Record a day", 13, FAINT, 400);
  dot(svg, right - 112, y + 30, BLUE);
  svg.text(right, y + 30, "Unsaved changes", 13, MUTED, 400, "end");
  svg.text(x, y + 58, "Tue 15 December 2026", 22, FG, 600);
  // Day controls: three pills and the date field, one 40 px row.
  let bx = x;
  for (const [label, bw] of [
    ["Previous", 100],
    ["Today", 84],
    ["Next", 80],
  ] as const) {
    pillButton(svg, bx, y + 84, bw, 40, label);
    bx += bw + 8;
  }
  svg.rect(bx, y + 84, right - bx, 40, 12, FIELD_FILL);
  svg.text(bx + 14, y + 105, "15/12/2026", 14, FG, 400);
  svg.rect(right - 32, y + 97, 16, 15, 3, { stroke: MUTED, width: 1.4 });
  svg.line(right - 32, y + 102, right - 16, y + 102, { stroke: MUTED, width: 1.4 });
  // Daily essentials: three equal fields on the card's grid.
  svg.text(x, y + 156, "Daily essentials", 13, MUTED, 500);
  const third = (w - 2 * 24) / 3;
  [0, 1, 2].forEach((index) => {
    moneyField(svg, x + index * (third + 24), y + 172, third, FIELDS[index] ?? "", DRAFT[index] ?? null);
  });
  svg.text(x, y + 268, "Optional work costs", 13, MUTED, 500);
  svg.text(right, y + 268, "Either one completes a day, including 0.", 13, FAINT, 400, "end");
  const half = (w - 24) / 2;
  [3, 4].forEach((index, i) => {
    moneyField(svg, x + i * (half + 24), y + 284, half, FIELDS[index] ?? "", DRAFT[index] ?? null, true);
  });
  // The save dock: the day total on the left, both actions on the right, one row.
  const dockY = y + 372;
  svg.rect(x, dockY, w, 80, 14, { fill: "#1f2024", stroke: BORDER, width: 1 });
  svg.text(x + 18, dockY + 26, "Day total · 3 of 3 daily costs", 13, MUTED, 400);
  svg.text(x + 18, dockY + 54, money(DRAFT.reduce<number>((t, v) => t + (v ?? 0), 0)), 22, FG, 600);
  primaryButton(svg, right - 18 - 128, dockY + 18, 128, 44, "Save day");
  pillButton(svg, right - 18 - 128 - 12 - 148, dockY + 18, 148, 44, "No costs today");
  svg.text(x, dockY + 104, "Amounts are in euros. Enter 0 when nothing was paid; blanks stay blank.", 13, FAINT, 400);
  svg.close();
}

function drawWeek(svg: Svg, y: number, h: number): void {
  svg.open("your-week");
  panel(svg, RIGHT_X, y, RIGHT_W, h);
  const x = RIGHT_X + CARD_PAD;
  const right = X1 - CARD_PAD;
  svg.text(x, y + 34, "Your week", 18, FG, 600);
  svg.text(x, y + 58, "14 to 18 December 2026", 13, MUTED, 400);
  // Previous and next week: two round buttons, the left one with a mirrored chevron.
  svg.rect(right - 80, y + 22, 36, 36, 18, { stroke: "#3a3c42", width: 1 });
  svg.path(
    `M${String(right - 59)},${String(y + 34)} L${String(right - 65)},${String(y + 40)} L${String(right - 59)},${String(y + 46)}`,
    {
      stroke: FG,
      width: 1.6,
    },
  );
  svg.rect(right - 36, y + 22, 36, 36, 18, { stroke: "#3a3c42", width: 1 });
  svg.chevron(right - 17, y + 40, FG, 0.3, "right");
  // Five rows on one grid: date, state, amount, chevron.
  const rowsTop = y + 80;
  const rowH = 56;
  const amountX = right - 28;
  WEEK.forEach((day, index) => {
    const top = rowsTop + index * rowH;
    if (index > 0) rule(svg, x, top, right - x);
    if (index === 1) svg.rect(x - 8, top + 4, right - x + 16, rowH - 8, 10, { fill: ACCENT_SOFT });
    const cy = top + rowH / 2;
    svg.text(x, cy, day.label, 14, FG, 600);
    const colour = day.state === "Recorded" ? GREEN : FAINT;
    dot(svg, x + 76, cy, colour, day.state !== "Recorded");
    svg.text(x + 88, cy, day.state, 13, MUTED, 400);
    svg.text(amountX, cy, day.cents === null ? "-" : money(day.cents), 14, day.cents === null ? FAINT : FG, 500, "end");
    svg.chevron(right - 6, cy, FAINT, 0.28, "right");
  });
  // Footer on the same columns: label under the dates, total under the amounts.
  const foot = rowsTop + WEEK.length * rowH;
  rule(svg, x, foot, right - x, "#3a3c42");
  svg.text(x, foot + 28, "Week total", 14, MUTED, 400);
  svg.text(amountX, foot + 28, money(WEEK_TOTAL), 22, FG, 600, "end");
  svg.text(x, foot + 52, "Known amounts only. Zero-cost days count.", 13, FAINT, 400);
  const attention = foot + 72;
  svg.rect(x - 8, attention, right - x + 16, 40, 10, { fill: "#2a2416" });
  dot(svg, x + 6, attention + 20, ORANGE);
  svg.text(x + 18, attention + 20, `Needs attention: ${String(YEAR.incompleteDays)} day`, 14, ORANGE, 500);
  svg.chevron(right - 6, attention + 20, ORANGE, 0.28, "right");
  svg.close();
  if (attention + 40 + 16 > y + h) throw new Error("Your week overflows its card");
}

function drawYearHeading(svg: Svg, y: number): number {
  svg.open("year-heading");
  // The in-page navigation the app already has, centred over the content.
  const navW = 3 * 96 + 2 * 8 + 16;
  const navX = X0 + (X1 - X0 - navW) / 2;
  svg.rect(navX, y, navW, 44, 22, { fill: PANEL, stroke: BORDER, width: 1 });
  ["Year", "Categories", "Record"].forEach((label, index) => {
    pillButton(svg, navX + 8 + index * 104, y + 6, 96, 32, label, index === 0);
  });
  const head = y + 44 + 28;
  svg.text(X0, head + 20, "Year 2026", 22, FG, 600);
  // The year strip: one chip per year with its total, beside the heading instead of a select.
  const chips: readonly (readonly [string, number, boolean])[] = [
    ["2026", YEAR.total, true],
    ["2025", PREVIOUS_YEAR_TOTAL, false],
  ];
  let cx = X1;
  [...chips].reverse().forEach(([label, cents, selected]) => {
    const cw = 168;
    cx -= cw;
    svg.rect(
      cx,
      head,
      cw,
      40,
      20,
      selected ? { fill: ACCENT_SOFT, stroke: BLUE, width: 1 } : { stroke: "#3a3c42", width: 1 },
    );
    svg.runs(cx + cw / 2, head + 21, 14, "middle", [
      [label, FG, 600, 0],
      [`  ${money(cents)}`, MUTED, 400, 0],
    ]);
    cx -= 8;
  });
  svg.close();
  return head + 40 + 20;
}

function drawYearCards(svg: Svg, y: number, h: number): void {
  const totalW = 432;
  const avgX = X0 + totalW + GAP;
  const footY = y + h - 16 - 44;
  // Total yearly: the hero surface Portfolio value uses.
  svg.open("total-yearly");
  svg.rect(X0, y, totalW, h, 16, { fill: HERO });
  let x = X0 + CARD_PAD;
  let right = X0 + totalW - CARD_PAD;
  svg.text(x, y + 34, "Total yearly", 14, MUTED, 400);
  svg.text(x, y + 80, money(YEAR.total), 44, FG, 600);
  svg.text(x, y + 118, "All recorded amounts in this year. Includes known", 13, MUTED, 400);
  svg.text(x, y + 136, `amounts from ${String(YEAR.incompleteDays)} incomplete day.`, 13, MUTED, 400);
  rule(svg, x, y + 176, right - x, "#45474e");
  svg.text(x, y + 206, "Yearly projection", 14, MUTED, 400);
  dot(svg, x + 136, y + 206, FAINT);
  svg.text(x + 146, y + 206, "Estimate", 13, FAINT, 400);
  svg.text(x, y + 242, money(PROJECTION), 28, FG, 600);
  svg.text(x, y + 276, "Daily average × 261 weekdays. Holidays and leave", 13, MUTED, 400);
  svg.text(x, y + 294, "are not deducted.", 13, MUTED, 400);
  foldRow(
    svg,
    x,
    footY,
    right - x,
    "Recorded days",
    "right",
    `${String(YEAR.recordedDays)} · ${String(YEAR.incompleteDays)} incomplete`,
  );
  svg.close();

  // Your averages, with the category split filling what used to be an empty band.
  svg.open("your-averages");
  panel(svg, avgX, y, X1 - avgX, h);
  x = avgX + CARD_PAD;
  right = X1 - CARD_PAD;
  const w = right - x;
  svg.text(x, y + 34, "Your averages", 18, FG, 600);
  dot(svg, right - 118, y + 34, FAINT);
  svg.text(right, y + 34, "Completed periods", 13, MUTED, 400, "end");
  svg.text(x, y + 58, "Saved entries only. Figures for 2026. Your current draft is not included.", 13, MUTED, 400);
  const col = w / 3;
  const averages: readonly (readonly [string, string, readonly string[]])[] = [
    [
      "Average daily",
      money(Math.round(YEAR.daily)),
      [`${String(YEAR.completeDays)} complete days,`, "zero-cost days included."],
    ],
    ["Average weekly", money(YEAR.weekly), ["1 completed eligible week."]],
    ["Average monthly", "-", ["No eligible completed", "month yet."]],
  ];
  averages.forEach(([label, value, lines], index) => {
    const cx = x + index * col + (index === 0 ? 0 : 20);
    if (index > 0) svg.line(x + index * col, y + 86, x + index * col, y + 176, { stroke: "#2a2c31", width: 1 });
    svg.text(cx, y + 98, label, 13, MUTED, 400);
    svg.text(cx, y + 128, value, 22, FG, 600);
    lines.forEach((line, i) => {
      svg.text(cx, y + 154 + i * 18, line, 13, FAINT, 400);
    });
  });
  rule(svg, x, y + 196, w);
  svg.text(x, y + 222, "Categories", 14, FG, 500);
  svg.text(right, y + 222, `${money(YEAR.total)} in 2026`, 13, MUTED, 400, "end");
  // One stacked bar, each field its share of the year, then a legend on five equal columns.
  let bx = x;
  const barY = y + 240;
  YEAR.categories.forEach((cents, index) => {
    const share = cents / YEAR.total;
    const bw = Math.max(0, share * w - 2);
    if (bw > 0) svg.rect(bx, barY, bw, 10, 3, { fill: FIELD_COLOURS[index] ?? FAINT });
    bx += share * w;
  });
  const legendW = w / 5;
  YEAR.categories.forEach((cents, index) => {
    const lx = x + index * legendW;
    dot(svg, lx + 4, y + 274, FIELD_COLOURS[index] ?? FAINT);
    svg.text(lx + 14, y + 274, SHORT_FIELDS[index] ?? "", 13, MUTED, 400);
    svg.runs(lx, y + 296, 14, "start", [
      [money(cents), FG, 500, 0],
      [`  ${String(Math.round((cents / YEAR.total) * 100))}%`, FAINT, 400, 0],
    ]);
  });
  foldRow(svg, x, footY, w, "How these summaries work", "right");
  svg.close();
}

function drawRecord(svg: Svg, y: number): number {
  svg.open("your-record");
  const x = X0 + CARD_PAD;
  const right = X1 - CARD_PAD;
  const w = right - x;
  const tilesTop = y + 128;
  const tileH = 56;
  const rows = 3;
  const footY = tilesTop + rows * tileH + (rows - 1) * 8 + 16;
  const h = footY - y + 60 + 12;
  panel(svg, X0, y, X1 - X0, h);
  svg.text(x, y + 36, "Your record", 18, FG, 600);
  // Filters on one row: the month select and the attention filter.
  svg.text(x, y + 74, "Month", 13, MUTED, 400);
  svg.rect(x, y + 84, 280, 36, 12, FIELD_FILL);
  svg.text(x + 14, y + 103, "All months in 2026", 14, FG, 400);
  svg.chevron(x + 280 - 18, y + 102, MUTED, 0.26, "down");
  svg.rect(x + 304, y + 93, 18, 18, 5, { stroke: "#5d6068", width: 1.5 });
  svg.text(x + 332, y + 103, "Needs attention only", 14, FG, 400);
  const tileW = (w - 16) / 2;
  DAYS.slice(0, rows * 2).forEach((day, index) => {
    const tx = x + (index % 2) * (tileW + 16);
    const ty = tilesTop + Math.floor(index / 2) * (tileH + 8);
    const partial = !isComplete(day);
    svg.rect(tx, ty, tileW, tileH, 12, { fill: "#1e1f24", stroke: partial ? "#5a4a26" : "#2e3036", width: 1 });
    svg.text(tx + 16, ty + 20, day.date, 14, FG, 600);
    const state = partial ? missingText(day) : isZeroCost(day) ? "Recorded · zero-cost day" : "Recorded";
    svg.text(tx + 16, ty + 39, state, 13, partial ? ORANGE : MUTED, 400);
    svg.text(tx + tileW - 36, ty + 28, money(dayTotal(day)), 14, FG, 500, "end");
    svg.chevron(tx + tileW - 18, ty + 28, FAINT, 0.28, "right");
  });
  // The newest days stay in the card; the rest open in a panel from the row at its foot, so the card never grows.
  rule(svg, x, footY, w);
  svg.text(x, footY + 24, "View all days", 14, FG, 400);
  svg.text(
    x,
    footY + 44,
    `Showing ${String(rows * 2)} of ${String(DAYS.length)} recorded days in this view.`,
    13,
    MUTED,
    400,
  );
  svg.chevron(x + w - 8, footY + 34, FAINT, 0.32, "right");
  svg.close();
  return y + h;
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startDesktop(pageHeight);
  let y = drawNotice(svg, 104);
  const rowH = 496;
  drawEntry(svg, y, rowH);
  drawWeek(svg, y, rowH);
  y = drawYearHeading(svg, y + rowH + 24);
  const yearH = 392;
  drawYearCards(svg, y, yearH);
  y = drawRecord(svg, y + yearH + GAP);
  const height = y + 32;
  frame(svg, height, "Work expenses", { selected: 1, back: false });
  return { markup: endDesktop(svg), height };
}

export function buildExpensesDesktop(): { markup: string; height: number } {
  return render(render(3000).height);
}
