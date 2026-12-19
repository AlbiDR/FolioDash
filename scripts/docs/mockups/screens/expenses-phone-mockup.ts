// Work expenses on a 390 px phone, drawn in CSS pixels and rendered at twice that size, from a capture of the real phone
// screen (05 Expenses/1-before-phone). It keeps the phone order (Record a day, Your week as a five-chip strip, the year, the
// record) and fixes what the capture shows: a one-line sample notice, the daily essentials as three short fields on one row
// instead of three label-and-field rows, a save dock whose two actions share one row and never clip their labels, year
// chips under the heading, averages as aligned value rows with the category split inside the card, and one-column record
// tiles that show their amount. Every figure comes from expenses-mockup-data.ts.

import { drawIcon, type IconName } from "../mockup-icons.ts";
import { BLUE, BORDER, CYAN, FAINT, FG, GREEN, MAGENTA, MUTED, ORANGE, PANEL, type Svg } from "../mockup-svg.ts";
import {
  DAYS,
  DRAFT,
  dayTotal,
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
import { endPage, startPage } from "./screen-mockup-kit.ts";

const W = 390;
const SCALE = 2;
const M = 16;
const CX = M + 16;
const CR = W - M - 16;
const CW = CR - CX;
const GAP = 12;
const FIELD_FILL = { fill: "#202127", stroke: "#33363c", width: 1 } as const;
const ACCENT_SOFT = "#1d2a42";
const HERO = "#2b2c31";
const FIELD_COLOURS = [BLUE, "#8fb3f0", "#4f78c4", MAGENTA, CYAN] as const;

const card = (svg: Svg, y: number, h: number, fill = "#1a1b1f", edge = true): void => {
  svg.rect(M, y, W - 2 * M, h, 16, { fill, ...(edge ? { stroke: BORDER, width: 1 } : {}) });
};
function pill(svg: Svg, x: number, y: number, w: number, h: number, label: string, selected = false): void {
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
function rule(svg: Svg, y: number, stroke = "#2a2c31"): void {
  svg.line(CX, y, CR, y, { stroke, width: 1 });
}
function foldRow(svg: Svg, y: number, label: string, detail?: string, direction: "right" | "down" = "down"): number {
  rule(svg, y);
  svg.text(CX, y + 22, label, 14, FG, 400);
  if (detail !== undefined) svg.text(CR - 22, y + 22, detail, 13, MUTED, 400, "end");
  svg.chevron(CR - 6, y + 22, FAINT, 0.28, direction);
  return y + 44;
}
function field(svg: Svg, x: number, y: number, w: number, label: string, cents: number | null): void {
  svg.rect(x, y, w, 60, 12, FIELD_FILL);
  svg.text(x + 12, y + 18, label, 12, MUTED, 400);
  svg.text(
    x + 12,
    y + 41,
    cents === null ? "0,00" : money(cents).replace("€", ""),
    16,
    cents === null ? "#5d6068" : FG,
    500,
  );
  svg.text(x + w - 12, y + 41, "€", 13, FAINT, 400, "end");
}

function drawHeader(svg: Svg): number {
  svg.rect(0, 0, W, 60, 0, { fill: PANEL });
  svg.line(0, 60, W, 60, { stroke: BORDER, width: 1 });
  svg.text(M, 30, "Work expenses", 18, FG, 600);
  const button = { fill: "url(#btn-grad)", stroke: "#2e3035", width: 1 };
  svg.rect(202, 12, 36, 36, 12, button);
  drawIcon(svg, "refresh", 220, 30, FG, 0.27);
  svg.rect(246, 12, 84, 36, 12, button);
  drawIcon(svg, "moon", 264, 30, MUTED, 0.27);
  svg.rect(280, 16, 44, 28, 9, { fill: "url(#btn-hi-grad)", stroke: "#3d3f45", width: 1 });
  svg.text(302, 30, "Auto", 13, FG, 500, "middle");
  svg.rect(338, 12, 36, 36, 12, button);
  drawIcon(svg, "eye", 356, 30, FG, 0.27);
  return 72;
}

function drawNotice(svg: Svg, y: number): number {
  card(svg, y, 44, PANEL);
  svg.circle(M + 20, y + 22, 7, { stroke: MUTED, width: 1.4 });
  svg.text(M + 20, y + 22, "i", 10, MUTED, 600, "middle");
  svg.runs(M + 36, y + 22, 13, "start", [
    ["Sample tracker. Start your own on ", MUTED, 400, 0],
    ["Your data", FG, 500, 0],
  ]);
  svg.chevron(W - M - 16, y + 22, FAINT, 0.26, "right");
  return y + 44 + GAP;
}

function drawEntry(svg: Svg, y: number): number {
  const h = 548;
  card(svg, y, h);
  svg.text(CX, y + 26, "Record a day", 13, FAINT, 400);
  dot(svg, CR - 112, y + 26, BLUE);
  svg.text(CR, y + 26, "Unsaved changes", 13, MUTED, 400, "end");
  svg.text(CX, y + 52, "Tue 15 December 2026", 20, FG, 600);
  const third = (CW - 16) / 3;
  ["Previous", "Today", "Next"].forEach((label, index) => {
    pill(svg, CX + index * (third + 8), y + 74, third, 40, label);
  });
  svg.rect(CX, y + 122, CW, 40, 12, FIELD_FILL);
  svg.text(CX + 14, y + 143, "15/12/2026", 14, FG, 400);
  svg.rect(CR - 30, y + 135, 16, 15, 3, { stroke: MUTED, width: 1.4 });
  svg.line(CR - 30, y + 140, CR - 14, y + 140, { stroke: MUTED, width: 1.4 });
  svg.text(CX, y + 186, "Daily essentials", 13, MUTED, 500);
  svg.text(CR, y + 186, "commute, lunch, commute", 12, FAINT, 400, "end");
  [0, 1, 2].forEach((index) => {
    field(svg, CX + index * (third + 8), y + 200, third, SHORT_FIELDS[index] ?? "", DRAFT[index] ?? null);
  });
  svg.text(CX, y + 284, "Optional work costs", 13, MUTED, 500);
  svg.text(CR, y + 284, "either one completes a day", 12, FAINT, 400, "end");
  const half = (CW - 8) / 2;
  [3, 4].forEach((index, i) => {
    field(svg, CX + i * (half + 8), y + 298, half, SHORT_FIELDS[index] ?? "", DRAFT[index] ?? null);
  });
  // The dock: total on top, the two actions sharing one full-width row so neither label clips.
  const dockY = y + 374;
  svg.rect(CX, dockY, CW, 120, 14, { fill: "#1f2024", stroke: BORDER, width: 1 });
  svg.text(CX + 14, dockY + 22, "Day total · 3 of 3 daily costs", 13, MUTED, 400);
  svg.text(CX + 14, dockY + 48, money(DRAFT.reduce<number>((t, v) => t + (v ?? 0), 0)), 22, FG, 600);
  const bw = (CW - 28 - 8) / 2;
  pill(svg, CX + 14, dockY + 66, bw, 44, "No costs today");
  svg.rect(CX + 14 + bw + 8, dockY + 66, bw, 44, 22, { fill: BLUE });
  svg.text(CX + 14 + bw + 8 + bw / 2, dockY + 89, "Save day", 14, "#0b1220", 600, "middle");
  svg.text(CX, y + 520, "Amounts in euros. Enter 0 when nothing was paid.", 12, FAINT, 400);
  return y + h + GAP;
}

function drawWeek(svg: Svg, y: number): number {
  const h = 282;
  card(svg, y, h);
  svg.text(CX, y + 30, "Your week", 18, FG, 600);
  svg.text(CX, y + 52, "14 to 18 December 2026", 13, MUTED, 400);
  svg.rect(CR - 80, y + 18, 36, 36, 18, { stroke: "#3a3c42", width: 1 });
  svg.path(
    `M${String(CR - 59)},${String(y + 30)} L${String(CR - 65)},${String(y + 36)} L${String(CR - 59)},${String(y + 42)}`,
    {
      stroke: FG,
      width: 1.6,
    },
  );
  svg.rect(CR - 36, y + 18, 36, 36, 18, { stroke: "#3a3c42", width: 1 });
  svg.chevron(CR - 17, y + 36, FG, 0.3, "right");
  // Five chips: weekday and date, the state dot, the amount.
  const chipW = (CW - 4 * 6) / 5;
  WEEK.forEach((day, index) => {
    const x = CX + index * (chipW + 6);
    const selected = index === 1;
    svg.rect(
      x,
      y + 72,
      chipW,
      76,
      12,
      selected ? { fill: ACCENT_SOFT, stroke: BLUE, width: 1 } : { stroke: "#2e3036", width: 1 },
    );
    svg.text(x + chipW / 2, y + 94, day.label, 13, FG, 600, "middle");
    dot(svg, x + chipW / 2, y + 112, day.state === "Recorded" ? GREEN : FAINT, day.state !== "Recorded");
    svg.text(
      x + chipW / 2,
      y + 132,
      day.cents === null ? "-" : money(day.cents),
      12,
      day.cents === null ? FAINT : FG,
      500,
      "middle",
    );
  });
  rule(svg, y + 164, "#3a3c42");
  svg.text(CX, y + 188, "Week total", 14, MUTED, 400);
  svg.text(CR, y + 188, money(WEEK_TOTAL), 20, FG, 600, "end");
  svg.text(CX, y + 210, "Known amounts only. Zero-cost days count.", 12, FAINT, 400);
  svg.rect(CX - 8, y + 226, CW + 16, 40, 10, { fill: "#2a2416" });
  dot(svg, CX + 6, y + 246, ORANGE);
  svg.text(CX + 18, y + 246, `Needs attention: ${String(YEAR.incompleteDays)} day`, 14, ORANGE, 500);
  svg.chevron(CR - 6, y + 246, ORANGE, 0.28, "right");
  return y + h + 20;
}

function drawYear(svg: Svg, y: number): number {
  const navW = 3 * 96 + 2 * 6 + 12;
  const navX = (W - navW) / 2;
  svg.rect(navX, y, navW, 44, 22, { fill: PANEL, stroke: BORDER, width: 1 });
  ["Year", "Categories", "Record"].forEach((label, index) => {
    pill(svg, navX + 6 + index * 102, y + 6, 96, 32, label, index === 0);
  });
  let top = y + 44 + 24;
  svg.text(M, top + 12, "Year 2026", 20, FG, 600);
  top += 32;
  const chipW = (W - 2 * M - 8) / 2;
  (
    [
      ["2026", YEAR.total, true],
      ["2025", PREVIOUS_YEAR_TOTAL, false],
    ] as const
  ).forEach(([label, cents, selected], index) => {
    const x = M + index * (chipW + 8);
    svg.rect(
      x,
      top,
      chipW,
      36,
      18,
      selected ? { fill: ACCENT_SOFT, stroke: BLUE, width: 1 } : { stroke: "#3a3c42", width: 1 },
    );
    svg.runs(x + chipW / 2, top + 19, 13, "middle", [
      [label, FG, 600, 0],
      [`  ${money(cents)}`, MUTED, 400, 0],
    ]);
  });
  top += 36 + GAP;

  // Total yearly, on the hero surface.
  const totalH = 320;
  card(svg, top, totalH, HERO, false);
  svg.text(CX, top + 28, "Total yearly", 14, MUTED, 400);
  svg.text(CX, top + 64, money(YEAR.total), 38, FG, 600);
  svg.text(CX, top + 98, "All recorded amounts in this year. Includes", 13, MUTED, 400);
  svg.text(CX, top + 116, `known amounts from ${String(YEAR.incompleteDays)} incomplete day.`, 13, MUTED, 400);
  rule(svg, top + 138, "#45474e");
  svg.text(CX, top + 164, "Yearly projection", 14, MUTED, 400);
  dot(svg, CX + 134, top + 164, FAINT);
  svg.text(CX + 144, top + 164, "Estimate", 12, FAINT, 400);
  svg.text(CX, top + 196, money(PROJECTION), 22, FG, 600);
  svg.text(CX, top + 224, "Daily average × 261 weekdays. Holidays and", 13, MUTED, 400);
  svg.text(CX, top + 242, "leave are not deducted.", 13, MUTED, 400);
  foldRow(
    svg,
    top + totalH - 16 - 44,
    "Recorded days",
    `${String(YEAR.recordedDays)} · ${String(YEAR.incompleteDays)} incomplete`,
    "right",
  );
  top += totalH + GAP;

  // Your averages: value rows on one right edge, then the category split.
  const avgH = 476;
  card(svg, top, avgH);
  svg.text(CX, top + 30, "Your averages", 18, FG, 600);
  svg.text(CX, top + 52, "Saved entries only. Your draft is not included.", 13, MUTED, 400);
  const rows: readonly (readonly [string, string, string])[] = [
    ["Average daily", money(Math.round(YEAR.daily)), `${String(YEAR.completeDays)} complete days, zero-cost included.`],
    ["Average weekly", money(YEAR.weekly), "1 completed eligible week."],
    ["Average monthly", "-", "No eligible completed month yet."],
  ];
  rows.forEach(([label, value, detail], index) => {
    const ry = top + 72 + index * 56;
    if (index > 0) rule(svg, ry);
    svg.text(CX, ry + 22, label, 14, FG, 400);
    svg.text(CR, ry + 22, value, 18, FG, 600, "end");
    svg.text(CX, ry + 42, detail, 12, FAINT, 400);
  });
  const catY = top + 72 + 3 * 56;
  rule(svg, catY, "#3a3c42");
  svg.text(CX, catY + 24, "Categories", 14, FG, 500);
  svg.text(CR, catY + 24, money(YEAR.total), 13, MUTED, 400, "end");
  let bx = CX;
  YEAR.categories.forEach((cents, index) => {
    const share = cents / YEAR.total;
    const bw = Math.max(0, share * CW - 2);
    if (bw > 0) svg.rect(bx, catY + 40, bw, 10, 3, { fill: FIELD_COLOURS[index] ?? FAINT });
    bx += share * CW;
  });
  YEAR.categories.forEach((cents, index) => {
    const ly = catY + 70 + index * 22;
    dot(svg, CX + 4, ly, FIELD_COLOURS[index] ?? FAINT);
    svg.text(CX + 16, ly, SHORT_FIELDS[index] ?? "", 13, MUTED, 400);
    svg.text(CR - 44, ly, money(cents), 13, FG, 500, "end");
    svg.text(CR, ly, `${String(Math.round((cents / YEAR.total) * 100))}%`, 13, FAINT, 400, "end");
  });
  foldRow(svg, top + avgH - 16 - 44, "How these summaries work", undefined, "right");
  return top + avgH + GAP;
}

function drawRecord(svg: Svg, y: number): number {
  const shown = 6;
  const tileH = 52;
  const tilesTop = y + 146;
  const footY = tilesTop + shown * (tileH + 8) - 8 + 14;
  const h = footY - y + 58 + 8;
  card(svg, y, h);
  svg.text(CX, y + 32, "Your record", 18, FG, 600);
  svg.rect(CX, y + 64, CW, 40, 12, FIELD_FILL);
  svg.text(CX + 14, y + 85, "All months in 2026", 14, FG, 400);
  svg.chevron(CR - 18, y + 84, MUTED, 0.26, "down");
  svg.rect(CX, y + 117, 18, 18, 5, { stroke: "#5d6068", width: 1.5 });
  svg.text(CX + 28, y + 127, "Needs attention only", 14, FG, 400);
  DAYS.slice(0, shown).forEach((day, index) => {
    const ty = tilesTop + index * (tileH + 8);
    const partial = !isComplete(day);
    svg.rect(CX, ty, CW, tileH, 12, { fill: "#1e1f24", stroke: partial ? "#5a4a26" : "#2e3036", width: 1 });
    svg.text(CX + 14, ty + 19, day.date, 14, FG, 600);
    const state = partial ? missingText(day) : isZeroCost(day) ? "Recorded · zero-cost day" : "Recorded";
    svg.text(CX + 14, ty + 37, state, 12, partial ? ORANGE : MUTED, 400);
    svg.text(CR - 30, ty + 26, money(dayTotal(day)), 14, FG, 500, "end");
    svg.chevron(CR - 14, ty + 26, FAINT, 0.26, "right");
  });
  // The newest days stay in the card; the rest open in a sheet from the row at its foot, so the card never grows.
  rule(svg, footY);
  svg.text(CX, footY + 23, "View all days", 14, FG, 400);
  svg.text(
    CX,
    footY + 42,
    `Showing ${String(shown)} of ${String(DAYS.length)} recorded days in this view.`,
    12,
    MUTED,
    400,
  );
  svg.chevron(CR - 6, footY + 32, FAINT, 0.28, "right");
  return y + h;
}

function drawTabBar(svg: Svg, top: number): void {
  svg.rect(0, top, W, 72, 0, { fill: PANEL });
  svg.line(0, top, W, top, { stroke: BORDER, width: 1 });
  const tabs: readonly (readonly [IconName, string])[] = [
    ["chart", "Portfolio"],
    ["receipt", "Expenses"],
    ["list", "Activity"],
    ["tray", "Import"],
    ["link", "Your data"],
  ];
  const step = W / tabs.length;
  tabs.forEach(([icon, label], index) => {
    const cx = step * index + step / 2;
    const selected = index === 1;
    if (selected) svg.rect(cx - 36, top + 8, 72, 50, 14, { fill: "#202228" });
    drawIcon(svg, icon, cx, top + 24, selected ? FG : MUTED, 0.3);
    svg.text(cx, top + 46, label, 11, selected ? FG : MUTED, selected ? 600 : 400, "middle");
  });
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startPage(pageHeight, W);
  let y = drawHeader(svg);
  y = drawNotice(svg, y);
  y = drawEntry(svg, y);
  y = drawWeek(svg, y);
  y = drawYear(svg, y);
  y = drawRecord(svg, y);
  const height = y + 16 + 72;
  drawTabBar(svg, height - 72);
  // Drawn in CSS pixels, shown at twice the size so the picture is as sharp as a phone screenshot.
  const markup = endPage(svg).replace(
    `width="${String(W)}" height="${String(pageHeight)}"`,
    `width="${String(W * SCALE)}" height="${String(pageHeight * SCALE)}"`,
  );
  return { markup, height };
}

export function buildExpensesPhone(): { markup: string; height: number; width: number } {
  const { height } = render(4000);
  const { markup } = render(height);
  return { markup, height: height * SCALE, width: W * SCALE };
}
