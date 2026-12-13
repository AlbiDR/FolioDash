// Shared parts of the sub-screen mockups (a fund's page, Month by month, Checkpoints): the page frame, the header with a back
// button, the section pills, the tab bar and small helpers. Unlike the Portfolio pictures these use plain picture
// coordinates: the picture is 1080 wide, cards start at x=42 and are 996 wide, and card content spans x=85 to x=995.

import { drawIcon, type IconName } from "../mockup-icons.ts";
import { BLUE, BORDER, FAINT, FG, FONT, HIGH_GREEN, LOSS, MUTED, PAGE, PANEL, Svg } from "../mockup-svg.ts";
import { MONTH_COUNT } from "../portfolio-mockup-data.ts";

export const CARD_X = 42;
export const CARD_W = 996;
export const LEFT = 85;
export const RIGHT = 995;
/** Space between two cards. */
export const GAP = 40;

const DEFS = [
  '<pattern id="hatch" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="28" stroke="#ffffff" stroke-opacity="0.2" stroke-width="2"/></pattern>',
  '<linearGradient id="btn-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f3137"/><stop offset="1" stop-color="#24262b"/></linearGradient>',
  '<linearGradient id="btn-hi-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c4d54"/><stop offset="1" stop-color="#3d3e44"/></linearGradient>',
  '<linearGradient id="hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="fade-left" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0e0e10" stop-opacity="1"/><stop offset="1" stop-color="#0e0e10" stop-opacity="0"/></linearGradient>',
  '<linearGradient id="fade-left-card" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a1b1f" stop-opacity="1"/><stop offset="1" stop-color="#1a1b1f" stop-opacity="0"/></linearGradient>',
];

export function startPage(height: number, width = 1080): Svg {
  const svg = new Svg();
  svg.add(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}" font-family="${FONT}">`,
  );
  svg.add(`<defs>${DEFS.join("")}</defs>`);
  svg.rect(0, 0, width, height, 0, { fill: PAGE, extra: 'id="background"' });
  return svg;
}

export function endPage(svg: Svg): string {
  svg.add("</svg>");
  return svg.toString();
}

/** The sub-screen header: a back button, the title, an optional refresh, the theme switch and the amounts eye. */
export function drawBackHeader(
  svg: Svg,
  title: string,
  { refresh = false, size = 52 }: { refresh?: boolean; size?: number } = {},
): void {
  svg.open("header");
  svg.add(
    `<path d="M0,0 H1080 V165 Q1080,205 1040,205 H40 Q0,205 0,165 Z" fill="${PANEL}" stroke="${BORDER}" stroke-width="2.2"/>`,
  );
  const button = { fill: "url(#btn-grad)", stroke: "#2e3035", width: 1.5 };
  svg.rect(40, 47, 112, 112, 28, button);
  svg.highlight(40, 47, 112, 28);
  svg.add(
    `<g transform="translate(96,103)"><path d="M10,-19 L-9,0 L10,19" fill="none" stroke="${FG}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  );
  // One title size on every sub-screen (the body size beside a back button). A title that does not fit beside the
  // buttons takes a second line, as the redesign doc allows, rather than shrinking.
  const room = (refresh ? 550 : 678) - 16 - 176;
  const lines: string[] = [];
  for (const word of title.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last.length + 1 + word.length) * size * 0.52 <= room)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const step = Math.round(size * 1.1);
  lines.forEach((line, index) => {
    svg.text(176, 103 + (index - (lines.length - 1) / 2) * step, line, size, FG, 600);
  });
  if (refresh) {
    svg.rect(550, 47, 112, 112, 28, button);
    svg.highlight(550, 47, 112, 28);
    drawIcon(svg, "refresh", 606, 103, FG, 0.95);
  }
  svg.rect(678, 47, 232, 112, 28, button);
  svg.highlight(678, 47, 232, 28);
  drawIcon(svg, "moon", 734, 103, MUTED, 0.95);
  svg.rect(792, 57, 108, 92, 18, {
    fill: "url(#btn-hi-grad)",
    stroke: "#3d3f45",
    width: 1.2,
  });
  svg.highlight(792, 57, 108, 18);
  svg.text(846, 104, "Auto", 34, FG, 500, "middle");
  svg.rect(926, 47, 112, 112, 28, button);
  svg.highlight(926, 47, 112, 28);
  drawIcon(svg, "eye", 982, 103, FG, 0.95);
  svg.close();
}

/** A row of rounded pills centred on the page, the selected one filled. Widths are the label widths before padding. */
export function drawPills(
  svg: Svg,
  y: number,
  pills: readonly (readonly [label: string, width: number])[],
  selected: number,
  { height = 88, size = 31 }: { height?: number; size?: number } = {},
): void {
  svg.open("pills");
  const total = pills.reduce((sum, [, width]) => sum + width + 56, 0) + 16 * (pills.length - 1);
  let x = 540 - total / 2;
  pills.forEach(([label, width], index) => {
    const w = width + 56;
    if (index === selected) {
      svg.rect(x, y, w, height, 28, {
        fill: "#2a2c31",
        stroke: "#3a3c42",
        width: 1.5,
      });
      svg.text(x + 28, y + height / 2 + 2, label, size, FG, 500);
    } else {
      svg.rect(x, y, w, height, 28, { stroke: "#33363c", width: 1.5 });
      svg.text(x + 28, y + height / 2 + 2, label, size, MUTED, 400);
    }
    x += w + 16;
  });
  svg.close();
}

/** The tab bar, with its top edge at `top`; returns the page height that ends under it. */
export function drawTabs(svg: Svg, top: number): number {
  svg.open("tab-bar");
  svg.rect(0, top + 150, 1080, 64, 0, { fill: "#090a0e" });
  svg.add(
    `<path d="M0,${String(top + 150)} V${String(top + 40)} Q0,${String(top)} 40,${String(top)} H1040 Q1080,${String(top)} 1080,${String(top + 40)} V${String(top + 150)} Z" fill="${PANEL}" stroke="${BORDER}" stroke-width="2.2"/>`,
  );
  svg.rect(21, top + 9, 200, 133, 28, { fill: "#1f2126" });
  const tabs: readonly (readonly [IconName, string, number])[] = [
    ["chart", "Portfolio", 121],
    ["receipt", "Expenses", 330],
    ["list", "Activity", 540],
    ["tray", "Import", 749],
    ["link", "Your data", 959],
  ];
  for (const [icon, label, x] of tabs) {
    const selected = label === "Portfolio";
    drawIcon(svg, icon, x, top + 50, selected ? FG : MUTED, 1);
    svg.text(x, top + 108, label, 32, selected ? FG : MUTED, selected ? 500 : 400, "middle");
  }
  svg.rect(398, top + 178, 284, 11, 5.5, { fill: "#ececee" });
  svg.close();
  return top + 214;
}

/** A collapsed row at the foot of a card: a hairline above, a label, an optional detail and a chevron. */
export function drawDisclosure(
  svg: Svg,
  y: number,
  label: string,
  direction: "right" | "down" = "down",
  detail?: string,
): number {
  svg.line(LEFT, y, RIGHT, y, { stroke: "#2a2c31" });
  svg.text(LEFT, y + 63, label, 33, FG, 400);
  if (detail !== undefined) svg.text(direction === "down" ? 915 : 920, y + 63, detail, 28, MUTED, 400, "end");
  svg.chevron(direction === "down" ? 964 : 968, y + 63, FAINT, 0.8, direction);
  return y + 122;
}

/** Lines of one paragraph, set one under the other. Returns the y of the line after the last. */
export function drawLines(
  svg: Svg,
  x: number,
  y: number,
  lines: readonly string[],
  size = 30,
  fill = MUTED,
  step = 44,
): number {
  lines.forEach((line, index) => {
    svg.text(x, y + index * step, line, size, fill, 400);
  });
  return y + lines.length * step;
}

const LONG_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Month 0 of the invented history is Jul 2025. */
export function monthParts(month: number): { name: string; year: number } {
  const index = 6 + month;
  return {
    name: MONTH_NAMES[index % 12] ?? "",
    year: 2025 + Math.floor(index / 12),
  };
}
export const shortMonth = (month: number): string => {
  const { name, year } = monthParts(month);
  return `${name} ${String(year).slice(2)}`;
};
export const longMonth = (month: number): string => {
  const { name, year } = monthParts(month);
  return `${name} ${String(year)}`;
};
/** Statements are the 15th of a month; the month in progress has one from 4 Dec 2026. */
export function statementDate(month: number): string {
  const { name, year } = monthParts(month);
  return `${month === MONTH_COUNT - 1 ? "4" : "15"} ${name} ${String(year)}`;
}
/** The same date with the month spelled out, as the Month by month statement picker writes it. */
export function statementDateLong(month: number): string {
  const { year } = monthParts(month);
  const name = LONG_NAMES[(6 + month) % 12] ?? "";
  return `${month === MONTH_COUNT - 1 ? "4" : "15"} ${name} ${String(year)}`;
}
/** The spelled-out name of the month of statement `month`, for dates that fall between statements. */
export const longMonthName = (month: number): string => LONG_NAMES[(6 + month) % 12] ?? "";

// ---- Parts shared with the Portfolio screen: the Portfolio value card, a Holdings fund box and the standard button. ----
// Coordinates are the Portfolio mockup's, moved 100 px left, so the same element sits in the same place on every screen.

/** One row of a card's ledger: a label, an amount and a percentage in two aligned columns, or a swatch and text. */
export interface LedgerRow {
  readonly label: string;
  readonly amount?: string;
  readonly pct?: string;
  /** The colour of the amount and the percentage: green for a gain, red for a loss. */
  readonly colour?: string;
  readonly swatch?: string;
  readonly text?: string;
}

export interface HeroSpec {
  readonly title: string;
  readonly context: string;
  readonly value: string;
  readonly invested: string;
  readonly gainLabel: string;
  readonly gain: {
    readonly amount: string;
    readonly pct: string;
    readonly colour: string;
  };
  readonly rows: readonly LedgerRow[];
  /** A full-width button at the foot of the card, like "Add statement". */
  readonly button?: string;
  /** The card's one collapsible row; the card edge follows it. */
  readonly disclosure?: string;
}

const LEDGER_AMOUNT_X = 435;
const LEDGER_PCT_X = 765;

/** The standard action button of the Portfolio screen (Add statement): a squircle with the lighter surface and a sheen. */
export function drawButton(svg: Svg, x: number, y: number, w: number, h: number, label: string, size = 40): void {
  svg.rect(x, y, w, h, 28, {
    fill: "url(#btn-hi-grad)",
    stroke: "#3d3f45",
    width: 1.5,
  });
  svg.highlight(x, y, w, 28);
  svg.text(x + w / 2, y + h / 2 + 1, label, size, FG, 500, "middle");
}

/** The secondary button (Previous, Next, Latest, Save): the app's neutral tonal container, with no accent. */
export function drawTonalButton(
  svg: Svg,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  enabled = true,
  size = 32,
): void {
  if (enabled) svg.rect(x, y, w, h, 28, { fill: "#26282d" });
  else svg.rect(x, y, w, h, 28, { fill: "#1c1d21", stroke: "#2c2e34", width: 1.5 });
  svg.text(x + w / 2, y + h / 2 + 1, label, size, enabled ? FG : "#5d6068", 500, "middle");
}

/** A row action that must not look like the main action (Withdraw): secondary text only, aligned to the row's right edge. */
/**
 * The point step of a line chart: the letters D W M over three dots on a thin line, right-aligned to `right` (the
 * Portfolio Performance control, portfolio-mobile-redesign.md). The last step, Monthly, is the one chosen.
 */
export function drawStepSlider(svg: Svg, right: number, lineY: number, letterY: number): void {
  const gap = 70;
  svg.line(right - 2 * gap, lineY, right, lineY, { stroke: "#32343a", width: 3, cap: "round" });
  ["D", "W", "M"].forEach((label, index) => {
    const cx = right - (2 - index) * gap;
    const selected = index === 2;
    if (selected) {
      svg.circle(cx, lineY, 17, { fill: "#222c42", stroke: "#3d5a92", width: 1.5 });
      svg.circle(cx, lineY, 8, { fill: BLUE });
    } else {
      svg.circle(cx, lineY, 6, { fill: "#1a1b1f", stroke: "#585b63", width: 2.5 });
    }
    svg.text(cx, letterY, label, 28, selected ? BLUE : FAINT, selected ? 600 : 500, "middle");
  });
}

export function drawQuietButton(svg: Svg, right: number, y: number, h: number, label: string, size = 29): void {
  svg.text(right, y + h / 2 + 1, label, size, MUTED, 500, "end");
}

/**
 * The Portfolio value card of the Portfolio screen, for any screen's own figure: a title with a muted context, the hero value,
 * Net invested under it, the gain row, a strong divider, then ledger rows, an optional button and one collapsible row.
 * Returns the y where the card ends.
 */
export function drawHeroCard(svg: Svg, top: number, spec: HeroSpec): number {
  svg.open("hero");
  const rowBase = top + 502;
  const lastRow = spec.rows.length > 0 ? rowBase + (spec.rows.length - 1) * 104 : top + 381;
  const buttonTop = lastRow + 80;
  const buttonEnd = buttonTop + 124;
  const disclosureTop = spec.button !== undefined ? buttonEnd + 40 : lastRow + 52;
  const bottom =
    spec.disclosure !== undefined ? disclosureTop + 122 : spec.button !== undefined ? buttonEnd + 59 : lastRow + 59;
  svg.rect(CARD_X, top, CARD_W, bottom - top, 44, { fill: "#2b2c31" });
  svg.text(LEFT, top + 81, spec.title, 46, FG, 600);
  svg.text(LEFT + Math.round(spec.title.length * 25.7) + 16, top + 84, spec.context, 32, FAINT, 400);
  svg.text(LEFT, top + 181, spec.value, 100, FG, 600);
  svg.text(LEFT, top + 274, "Net invested", 32, MUTED, 400);
  svg.text(LEDGER_AMOUNT_X, top + 274, spec.invested, 36, FG, 500);
  svg.text(LEFT, top + 381, spec.gainLabel, 40, FG, 500);
  svg.text(LEDGER_AMOUNT_X, top + 381, spec.gain.amount, 52, spec.gain.colour, 600);
  svg.text(LEDGER_PCT_X, top + 381, spec.gain.pct, 52, spec.gain.colour, 600);
  svg.line(LEFT, top + 446, RIGHT, top + 446, { stroke: "#6d6f76", width: 2 });
  spec.rows.forEach((row, index) => {
    const y = rowBase + index * 104;
    svg.text(LEFT, y, row.label, 32, MUTED, 400);
    if (row.swatch !== undefined) svg.rect(LEDGER_AMOUNT_X, y - 14, 24, 24, 7, { fill: row.swatch });
    if (row.text !== undefined)
      svg.text(LEDGER_AMOUNT_X + (row.swatch !== undefined ? 37 : 0), y, row.text, 36, FG, 500);
    if (row.amount !== undefined) svg.text(LEDGER_AMOUNT_X, y, row.amount, 36, row.colour ?? FG, 500);
    if (row.pct !== undefined) svg.text(LEDGER_PCT_X, y, row.pct, 36, row.colour ?? FG, 500);
    if (index < spec.rows.length - 1) svg.line(LEFT, y + 52, RIGHT, y + 52, { stroke: "#45474d", width: 1.5 });
  });
  if (spec.button !== undefined) drawButton(svg, LEFT, buttonTop, RIGHT - LEFT + 1, 124, spec.button);
  if (spec.disclosure !== undefined) drawDisclosure(svg, disclosureTop, spec.disclosure);
  svg.close();
  return bottom;
}

export interface FundBoxSpec {
  readonly nickname: string;
  readonly name: string;
  readonly code: string;
  readonly value: string;
  readonly change: string;
  readonly gain: string;
  readonly invested: string;
  readonly share: string;
  readonly colour: string;
}

export const FUND_BOX_HEIGHT = 268;

/** A Holdings fund box: a tinted top (nickname, full name, identifier; value over gain percentage) and a lower row. */
export function drawFundBox(svg: Svg, top: number, row: FundBoxSpec): void {
  const loss = (text: string): boolean => text.startsWith("-");
  svg.rect(LEFT, top, 911, FUND_BOX_HEIGHT, 20, {
    stroke: "#2c2d33",
    width: 1.5,
  });
  svg.path(
    `M${String(LEFT + 0.75)},${String(top + 150)} V${String(top + 20)} Q${String(LEFT + 0.75)},${String(top + 0.75)} ${String(LEFT + 20)},${String(top + 0.75)} H${String(LEFT + 891)} Q${String(LEFT + 910.25)},${String(top + 0.75)} ${String(LEFT + 910.25)},${String(top + 20)} V${String(top + 150)} Z`,
    { fill: "#212226" },
  );
  svg.text(LEFT + 28, top + 40, row.nickname, 36, FG, 600);
  svg.text(LEFT + 28, top + 82, row.name, 25, FAINT, 400);
  svg.text(LEFT + 28, top + 116, row.code, 25, FAINT, 400);
  svg.text(LEFT + 883, top + 40, row.value, 38, FG, 600, "end");
  svg.text(LEFT + 883, top + 86, row.change, 31, loss(row.change) ? LOSS : HIGH_GREEN, 500, "end");
  svg.chevron(LEFT + 877, top + 209, FAINT, 0.8);
  svg.text(LEFT + 28, top + 188, "Gain", 26, FAINT, 400);
  svg.text(LEFT + 28, top + 230, row.gain, 31, loss(row.gain) ? LOSS : HIGH_GREEN, 400);
  svg.text(LEFT + 324, top + 188, "Net invested", 26, FAINT, 400);
  svg.text(LEFT + 324, top + 230, row.invested, 31, FG, 400);
  svg.text(LEFT + 620, top + 188, "Share", 26, FAINT, 400);
  svg.rect(LEFT + 620, top + 222, 16, 16, 4, { fill: row.colour });
  svg.text(LEFT + 648, top + 230, row.share, 31, FG, 400);
}
