// Checkpoints on a phone, drawn from a capture of the real screen: a Record a checkpoint card (Date, Total value, Note, a
// Save that stays disabled until the form is filled) and Your checkpoints with a Withdraw on each. The wording and the field
// placeholders are the app's. Dates and amounts are invented: each checkpoint sits between two statements of the invented
// history, at a value between theirs.

import { FG, MUTED, type Svg } from "../mockup-svg.ts";
import { eur, PORTFOLIO_VALUE } from "../portfolio-mockup-data.ts";
import {
  CARD_W,
  CARD_X,
  drawBackHeader,
  drawDisclosure,
  drawLines,
  drawTabs,
  endPage,
  GAP,
  LEFT,
  monthParts,
  RIGHT,
  startPage,
  drawQuietButton,
  drawTonalButton,
} from "./screen-mockup-kit.ts";

/** A checkpoint on the 28th of the month after statement `month`, valued part of the way to the next statement. */
function checkpoint(month: number, share: number): { date: string; amount: number } {
  const now = PORTFOLIO_VALUE[month] ?? 0;
  const next = PORTFOLIO_VALUE[month + 1] ?? now;
  return {
    date: `28 ${monthParts(month).name} ${String(monthParts(month).year)}`,
    amount: Math.round((now + (next - now) * share) * 100) / 100,
  };
}
export const CHECKPOINTS = [checkpoint(15, 0.6), checkpoint(11, 0.4), checkpoint(7, 0.7), checkpoint(3, 0.5)];

/** An empty text field: a label above and a quiet well holding its placeholder. */
function drawField(svg: Svg, x: number, y: number, w: number, label: string, placeholder: string): void {
  svg.text(x, y, label, 28, MUTED, 400);
  svg.rect(x, y + 28, w, 108, 26, {
    fill: "#202127",
    stroke: "#33363c",
    width: 2,
  });
  if (placeholder !== "") svg.text(x + 28, y + 82, placeholder, 33, "#6b6e76", 400);
}

function drawRecord(svg: Svg, top: number): number {
  svg.open("record-checkpoint");
  const height = 870;
  svg.card(CARD_X, top, CARD_W, height, "record");
  svg.text(LEFT, top + 68, "Record a checkpoint", 46, FG, 600);
  drawLines(svg, LEFT, top + 131, [
    "The total value of your funds on a day between",
    "two statements. It is value only: it includes any",
    "money you paid in or took out, and it never",
    "changes a statement or a gain.",
  ]);
  const half = (RIGHT - LEFT - 24) / 2;
  drawField(svg, LEFT, top + 372, half, "Date", "13/12/2026");
  drawField(svg, LEFT + half + 24, top + 372, half, "Total value (EUR)", "12.345,67");
  drawField(svg, LEFT, top + 552, RIGHT - LEFT, "Note (optional)", "");
  // Save is disabled until the date and the value are filled, as it is today.
  drawTonalButton(svg, LEFT, top + 722, RIGHT - LEFT, 112, "Save checkpoint", false, 36);
  svg.close();
  return top + height;
}

function drawList(svg: Svg, top: number): number {
  svg.open("your-checkpoints");
  const rowHeight = 170;
  const listTop = top + 250;
  const height = 250 + CHECKPOINTS.length * rowHeight - 8 + 122;
  svg.card(CARD_X, top, CARD_W, height, "list");
  svg.text(LEFT, top + 68, "Your checkpoints", 46, FG, 600);
  drawLines(svg, LEFT, top + 131, [
    "Newest first. On the Performance chart a day",
    "shows its latest checkpoint; every one is listed here.",
  ]);
  CHECKPOINTS.forEach((entry, index) => {
    const y = listTop + index * rowHeight;
    svg.line(LEFT, y - 8, RIGHT, y - 8, { stroke: "#2a2c31" });
    svg.text(LEFT, y + 38, entry.date, 33, FG, 600);
    svg.text(RIGHT, y + 38, eur(entry.amount), 36, FG, 500, "end");
    svg.text(LEFT, y + 112, "Sample", 29, MUTED, 400);
    // Withdraw keeps its quiet filled look and moves up beside the note, so a row is two lines and not three.
    drawQuietButton(svg, RIGHT, y + 74, 72, "Withdraw");
  });
  // The device note is the card's one collapsible row, not an open caption under the list.
  drawDisclosure(svg, listTop + CHECKPOINTS.length * rowHeight - 8, "About checkpoints");
  svg.close();
  return top + height;
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startPage(pageHeight);
  drawBackHeader(svg, "Checkpoints", { refresh: true });
  let y = drawRecord(svg, 245);
  y = drawList(svg, y + GAP);
  const height = drawTabs(svg, y + GAP);
  return { markup: endPage(svg), height };
}

export function buildCheckpointsPage(): { markup: string; height: number } {
  return render(render(5000).height);
}
