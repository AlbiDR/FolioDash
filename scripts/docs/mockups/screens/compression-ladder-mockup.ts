// The compression ladder (docs/design/portfolio-mobile-redesign.md, "Motion"): how a card gives up space as its own width
// falls, one step at a time. Each step is a layout, not a scaled picture: type keeps its roles, money is never clipped,
// and the last resort is a scroll inside the card. Drawn at true pixel size for review; the figures are the invented demo.

import { FAINT, FG, HIGH_GREEN, MAGENTA, MUTED, type Svg } from "../mockup-svg.ts";
import { drawButtonD, drawFundBoxD, endDesktop, foldRow, rule, startDesktop } from "./desktop-mockup-kit.ts";

const MARGIN = 40;
const GUTTER = 24;
const CARD_HEIGHT = 560;

interface Ledger {
  readonly label: string;
  readonly amount?: string;
  readonly pct?: string;
  readonly swatch?: string;
  readonly text?: string;
}

const ROWS: readonly Ledger[] = [
  { label: "Month on month", amount: "+336,40€", pct: "+1,40%" },
  { label: "Share of portfolio", swatch: MAGENTA, text: "54,44%" },
  { label: "ISIN", text: "XSDEMOEQ0008" },
];

/** One step of the Fund value card at a width. 0 roomy, 1 tight, 2 compact (labels over figures), 3 extreme. */
function drawHeroStep(svg: Svg, x: number, y: number, w: number, step: 0 | 1 | 2 | 3): void {
  svg.rect(x, y, w, CARD_HEIGHT, 16, { fill: "#2b2c31" });
  const left = x + 24;
  const right = x + w - 24;
  const stacked = step >= 2;
  svg.text(left, y + 40, "Fund value", 18, FG, 600);
  svg.text(left + 110, y + 40, "·  4 Dec 2026", 14, FAINT, 400);
  const valueY = step === 3 ? y + 84 : y + 100;
  svg.text(left, valueY, "24.364,87€", step === 3 ? 28 : 44, FG, 600);
  const netY = valueY + 36;
  svg.text(left, netY, "Net invested", 14, MUTED, 400);
  svg.text(stacked ? right : left + 124, netY, "22.000,00€", 16, FG, 500, stacked ? "end" : "start");
  const gainY = netY + 44;
  let dividerY: number;
  if (stacked) {
    svg.text(left, gainY, "Gain", 16, FG, 500);
    svg.text(left, gainY + 28, "+2.364,87€", 18, HIGH_GREEN, 600);
    svg.text(right, gainY + 28, "+10,75%", 18, HIGH_GREEN, 600, "end");
    dividerY = gainY + 52;
  } else {
    svg.text(left, gainY, "Gain", 16, FG, 500);
    svg.text(left + 124, gainY, "+2.364,87€", 18, HIGH_GREEN, 600);
    svg.text(step === 0 ? left + 246 : right, gainY, "+10,75%", 18, HIGH_GREEN, 600, step === 0 ? "start" : "end");
    dividerY = gainY + 24;
  }
  svg.line(left, dividerY, right, dividerY, { stroke: "#6d6f76", width: 1.5 });
  const foot = y + CARD_HEIGHT - 48;
  const buttonTop = foot - 16 - 48;
  const zoneBottom = buttonTop - 16;
  const band = (zoneBottom - dividerY) / ROWS.length;
  ROWS.forEach((row, i) => {
    const centre = Math.round(dividerY + band * i + band / 2);
    if (stacked) {
      svg.text(left, centre - 12, row.label, 14, MUTED, 400);
      let figureX = left;
      if (row.swatch !== undefined) {
        svg.rect(left, centre + 4, 12, 12, 3, { fill: row.swatch });
        figureX = left + 18;
      }
      if (row.text !== undefined) svg.text(figureX, centre + 10, row.text, 16, FG, 500);
      if (row.amount !== undefined) svg.text(left, centre + 10, row.amount, 16, HIGH_GREEN, 500);
      if (row.pct !== undefined) svg.text(right, centre + 10, row.pct, 16, HIGH_GREEN, 500, "end");
    } else {
      svg.text(left, centre, row.label, 14, MUTED, 400);
      let figureX = left + 124;
      if (row.swatch !== undefined) {
        svg.rect(figureX, centre - 6, 12, 12, 3, { fill: row.swatch });
        figureX += 18;
      }
      if (row.text !== undefined) svg.text(figureX, centre, row.text, 16, FG, 500);
      if (row.amount !== undefined) svg.text(left + 124, centre, row.amount, 16, HIGH_GREEN, 500);
      if (row.pct !== undefined)
        svg.text(step === 0 ? left + 246 : right, centre, row.pct, 16, HIGH_GREEN, 500, step === 0 ? "start" : "end");
    }
    if (i < ROWS.length - 1) rule(svg, left, Math.round(dividerY + band * (i + 1)), w - 48, "#45474d");
  });
  drawButtonD(svg, left, buttonTop, w - 48, 48, "Copy ISIN");
  foldRow(svg, left, foot, w - 48, "How it's measured");
}

const BOX = {
  nickname: "Global Equity",
  name: "Demo Global Equity Fund A Acc EUR",
  code: "XSDEMOEQ0008",
  value: "24.364,87€",
  change: "+10,75%",
  gain: "+2.364,87€",
  invested: "22.000,00€",
  share: "54,44%",
  colour: MAGENTA,
} as const;

/** A Holdings fund box at a width: step 0 three facts in a row, 1 two and one, 2 a list of facts. */
function drawBoxStep(svg: Svg, x: number, y: number, w: number, step: 0 | 1 | 2): number {
  if (step === 0) {
    drawFundBoxD(svg, x, y, w, BOX);
    return 124;
  }
  const height = step === 1 ? 176 : 180;
  const top = 84;
  svg.rect(x, y, w, height, 12, { stroke: "#2c2d33", width: 1 });
  svg.path(
    `M${String(x + 0.5)},${String(y + top)} V${String(y + 12)} Q${String(x + 0.5)},${String(y + 0.5)} ${String(x + 12)},${String(y + 0.5)} H${String(x + w - 12)} Q${String(x + w - 0.5)},${String(y + 0.5)} ${String(x + w - 0.5)},${String(y + 12)} V${String(y + top)} Z`,
    { fill: "#212226" },
  );
  svg.text(x + 16, y + 24, BOX.nickname, 16, FG, 600);
  // The long name wraps inside the room beside the change figure instead of running under it.
  const name = step === 1 ? ["Demo Global Equity Fund A", "Acc EUR"] : ["Demo Global Equity", "Fund A Acc EUR"];
  name.forEach((line, i) => {
    svg.text(x + 16, y + 44 + i * 14, line, 12, FAINT, 400);
  });
  svg.text(x + 16, y + 72, BOX.code, 12, FAINT, 400);
  svg.text(x + w - 16, y + 24, BOX.value, 16, FG, 600, "end");
  svg.text(x + w - 16, y + 46, BOX.change, 14, HIGH_GREEN, 500, "end");
  if (step === 1) {
    const col = (w - 32) / 2;
    svg.text(x + 16, y + 106, "Gain", 12, FAINT, 400);
    svg.text(x + 16, y + 122, BOX.gain, 14, HIGH_GREEN, 400);
    svg.text(x + 16 + col, y + 106, "Net invested", 12, FAINT, 400);
    svg.text(x + 16 + col, y + 122, BOX.invested, 14, FG, 400);
    svg.text(x + 16, y + 144, "Share", 12, FAINT, 400);
    svg.rect(x + 16, y + 156, 8, 8, 2, { fill: BOX.colour });
    svg.text(x + 30, y + 162, BOX.share, 14, FG, 400);
    svg.chevron(x + w - 18, y + 140, FAINT, 0.3, "right");
  } else {
    const facts: readonly (readonly [string, string, string])[] = [
      ["Gain", BOX.gain, HIGH_GREEN],
      ["Net invested", BOX.invested, FG],
      ["Share", BOX.share, FG],
    ];
    facts.forEach(([label, text, colour], i) => {
      const ry = y + 108 + i * 24;
      svg.text(x + 16, ry, label, 12, FAINT, 400);
      svg.text(x + w - 36, ry, text, 14, colour, 400, "end");
    });
    svg.chevron(x + w - 18, y + 132, FAINT, 0.3, "right");
  }
  return height;
}

function caption(svg: Svg, x: number, y: number, title: string, lines: readonly string[]): void {
  svg.text(x, y, title, 16, FG, 600);
  lines.forEach((line, i) => {
    svg.text(x, y + 24 + i * 20, line, 14, MUTED, 400);
  });
}

/** Builds the compression ladder picture. */
export function buildCompressionLadder(): { markup: string; height: number } {
  const height = 1320;
  const svg = startDesktop(height);
  svg.text(MARGIN, 64, "Compression ladder", 28, FG, 600);
  svg.text(
    MARGIN,
    92,
    "Each step is a real layout at the card's own width. Type keeps its roles, money is never clipped or scaled.",
    14,
    MUTED,
    400,
  );
  svg.text(MARGIN, 140, "Fund value card", 18, FG, 600);
  const widths = [400, 360, 300, 240] as const;
  const steps = [0, 1, 2, 3] as const;
  const titles = ["1. Roomy", "2. Tight", "3. Compact", "4. Extreme"] as const;
  const notes: readonly (readonly string[])[] = [
    ["Label, amount and percent", "in three columns."],
    ["The percent moves to the", "card's edge; rows keep 48 px."],
    ["A label moves above its", "figures; rows take two lines."],
    ["The display value steps down", "to the 28 role; nothing else."],
  ];
  let x = MARGIN;
  steps.forEach((step, i) => {
    const w = widths[i] ?? 400;
    drawHeroStep(svg, x, 164, w, step);
    caption(svg, x, 164 + CARD_HEIGHT + 32, titles[i] ?? "", notes[i] ?? []);
    x += w + GUTTER;
  });
  svg.text(MARGIN, 900, "Holdings fund box", 18, FG, 600);
  const boxWidths = [360, 290, 240] as const;
  const boxTitles = ["1. Roomy", "2. Compact", "3. Extreme"] as const;
  const boxNotes: readonly (readonly string[])[] = [
    ["Gain, Net invested and Share", "in one row."],
    ["Two facts, then Share under them."],
    ["A list: label left, figure right."],
  ];
  x = MARGIN;
  ([0, 1, 2] as const).forEach((step, i) => {
    const w = boxWidths[i] ?? 360;
    drawBoxStep(svg, x, 924, w, step);
    caption(svg, x, 924 + 180 + 32, boxTitles[i] ?? "", boxNotes[i] ?? []);
    x += w + GUTTER;
  });
  svg.text(MARGIN, 1240, "Last resort", 18, FG, 600);
  svg.text(
    MARGIN,
    1268,
    "Below the extreme step a table (Compare all months, Statement history) scrolls inside its card, as the Compare tables do now.",
    14,
    MUTED,
    400,
  );
  svg.text(
    MARGIN,
    1288,
    "Figures keep their full width at every step; nothing is truncated with an ellipsis.",
    14,
    MUTED,
    400,
  );
  return { markup: endDesktop(svg), height };
}
