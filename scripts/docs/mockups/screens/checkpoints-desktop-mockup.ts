// Checkpoints at 1440 px, drawn at true pixel size from a capture of the real desktop screen. Today the form runs as one row
// across the whole width and each checkpoint is a two-line row with the date far from its amount. Here the form is a column
// on the left and the list is a table on the right (Date, Note, Value, Withdraw), so a checkpoint reads along one line.
// Wording and placeholders are the app's; dates and amounts are invented.

import { FAINT, FG, MUTED, type Svg } from "../mockup-svg.ts";
import { eur } from "../portfolio-mockup-data.ts";
import { CHECKPOINTS } from "./checkpoints-page-mockup.ts";
import {
  drawQuietButtonD,
  drawTonalButtonD,
  endDesktop,
  foldRow,
  frame,
  GAP,
  panel,
  rule,
  startDesktop,
  TOP,
  X0,
  X1,
} from "./desktop-mockup-kit.ts";

const FORM_W = 440;
const LIST_X = X0 + FORM_W + GAP;
const LIST_W = X1 - LIST_X;

function field(svg: Svg, x: number, y: number, w: number, label: string, placeholder: string): void {
  svg.text(x, y, label, 14, MUTED, 400);
  svg.rect(x, y + 10, w, 44, 12, {
    fill: "#202127",
    stroke: "#33363c",
    width: 1,
  });
  if (placeholder !== "") svg.text(x + 14, y + 32, placeholder, 14, "#6b6e76", 400);
}

function drawForm(svg: Svg, y: number, h: number): void {
  svg.open("record-checkpoint");
  panel(svg, X0, y, FORM_W, h);
  const x = X0 + 24;
  const w = FORM_W - 48;
  svg.text(x, y + 40, "Record a checkpoint", 18, FG, 600);
  [
    "The total value of your funds on a day between two",
    "statements. It is value only: it includes any money",
    "you paid in or took out, and it never changes a",
    "statement or a gain.",
  ].forEach((line, i) => {
    svg.text(x, y + 68 + i * 20, line, 14, MUTED, 400);
  });
  const half = (w - 16) / 2;
  field(svg, x, y + 192, half, "Date", "13/12/2026");
  field(svg, x + half + 16, y + 192, half, "Total value (EUR)", "12.345,67");
  field(svg, x, y + 280, w, "Note (optional)", "");
  drawTonalButtonD(svg, x, y + 372, w, 48, "Save checkpoint", false);
  svg.close();
}

function drawList(svg: Svg, y: number, h: number): void {
  svg.open("your-checkpoints");
  panel(svg, LIST_X, y, LIST_W, h);
  const x = LIST_X + 24;
  const w = LIST_W - 48;
  svg.text(x, y + 40, "Your checkpoints", 18, FG, 600);
  svg.text(
    x,
    y + 68,
    "Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here.",
    14,
    MUTED,
    400,
  );
  const head = y + 116;
  svg.text(x, head, "Date", 14, FAINT, 400);
  svg.text(x + 220, head, "Note", 14, FAINT, 400);
  svg.text(x + w - 130, head, "Value", 14, FAINT, 400, "end");
  CHECKPOINTS.forEach((entry, i) => {
    const top = head + 16 + i * 56;
    rule(svg, x, top, w);
    svg.text(x, top + 33, entry.date, 14, FG, 600);
    svg.text(x + 220, top + 33, "Sample", 14, MUTED, 400);
    svg.text(x + w - 130, top + 33, eur(entry.amount), 14, FG, 500, "end");
    drawQuietButtonD(svg, x + w, top + 12, 40, "Withdraw");
  });
  // The device note is the card's one collapsible row, not an open caption under the list.
  foldRow(svg, x, head + 16 + CHECKPOINTS.length * 56, w, "About checkpoints");
  svg.close();
}

function render(pageHeight: number): { markup: string; height: number } {
  const svg = startDesktop(pageHeight);
  const h = 432;
  drawForm(svg, TOP, h);
  drawList(svg, TOP, h);
  const height = TOP + h + 32;
  frame(svg, height, "Checkpoints");
  return { markup: endDesktop(svg), height };
}

export function buildCheckpointsDesktop(): { markup: string; height: number } {
  return render(render(2000).height);
}
