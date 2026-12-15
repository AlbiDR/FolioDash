// Shared parts of the desktop (1440 px) mockups: the page frame with its sidebar and toolbar, and panel helpers. Unlike the
// phone pictures these are drawn at true pixel size (one picture pixel is one CSS pixel), so type uses the app's own sizes
// of 13, 14, 16, 18, 22, 28 and 44, and hairlines are 1 px. Content spans x=240 to x=1392.

import { drawIcon } from "../mockup-icons.ts";
import { BLUE, BORDER, CARD, FAINT, FG, HIGH_GREEN, LOSS, MUTED, PANEL, type Svg } from "../mockup-svg.ts";
import { endPage, startPage } from "./screen-mockup-kit.ts";

export const WIDTH = 1440;
export const X0 = 240;
export const X1 = 1392;
export const CONTENT = X1 - X0;
/** Space between two cards. */
export const GAP = 16;
/** Where the first card starts, under the toolbar. */
export const TOP = 104;

export function startDesktop(height: number): Svg {
  return startPage(height, WIDTH);
}
export const endDesktop = endPage;

/** A card: a 16 px radius and a 1 px edge. */
export function panel(svg: Svg, x: number, y: number, w: number, h: number, fill = CARD, edge = true): void {
  svg.rect(x, y, w, h, 16, {
    fill,
    ...(edge ? { stroke: BORDER, width: 1 } : {}),
  });
}

const BUTTON = { fill: "url(#btn-grad)", stroke: "#2e3035", width: 1 };

/** The sidebar: logo, the four destinations with one selected (Portfolio by default), and Your data at the foot. */
function drawSidebar(svg: Svg, height: number, selectedIndex: number): void {
  svg.open("sidebar");
  svg.rect(16, 16, 192, height - 32, 16, {
    fill: PANEL,
    stroke: BORDER,
    width: 1,
  });
  svg.rect(32, 32, 28, 28, 8, { fill: "#2f6bf0" });
  svg.text(46, 47, "FD", 12, FG, 700, "middle");
  svg.text(70, 47, "FolioDash", 18, FG, 600);
  const items = [
    ["chart", "Portfolio"],
    ["receipt", "Expenses"],
    ["list", "Activity"],
    ["tray", "Import"],
  ] as const;
  items.forEach(([icon, label], index) => {
    const y = 80 + index * 40;
    const selected = index === selectedIndex;
    if (selected) svg.rect(24, y, 176, 36, 10, { fill: "#202228" });
    drawIcon(svg, icon, 44, y + 18, selected ? FG : MUTED, 0.3);
    svg.text(64, y + 18, label, 14, selected ? FG : MUTED, selected ? 600 : 400);
  });
  svg.line(32, height - 76, 192, height - 76, { stroke: "#2a2c31", width: 1 });
  drawIcon(svg, "link", 44, height - 46, MUTED, 0.3);
  svg.text(64, height - 46, "Your data", 14, MUTED, 400);
  svg.close();
}

/** The toolbar: sidebar toggle, back (on sub-screens only), the title, refresh, the theme switch and the amounts button. */
function drawToolbar(svg: Svg, title: string, back: boolean): void {
  svg.open("toolbar");
  panel(svg, X0, 16, CONTENT, 64, PANEL);
  svg.rect(X0 + 16, 28, 40, 40, 12, BUTTON);
  svg.rect(X0 + 27, 40, 18, 16, 4, { stroke: MUTED, width: 1.6 });
  svg.line(X0 + 34, 40, X0 + 34, 56, { stroke: MUTED, width: 1.6 });
  if (back) {
    svg.rect(X0 + 64, 28, 40, 40, 12, BUTTON);
    svg.add(
      `<path d="M${String(X0 + 88)},41 L${String(X0 + 80)},48 L${String(X0 + 88)},55" fill="none" stroke="${FG}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
  svg.text(X0 + (back ? 124 : 76), 48, title, 18, FG, 600);
  svg.rect(1062, 28, 40, 40, 12, BUTTON);
  drawIcon(svg, "refresh", 1082, 48, FG, 0.3);
  svg.rect(1112, 28, 100, 40, 12, BUTTON);
  drawIcon(svg, "moon", 1134, 48, MUTED, 0.3);
  svg.rect(1156, 33, 50, 30, 9, {
    fill: "url(#btn-hi-grad)",
    stroke: "#3d3f45",
    width: 1,
  });
  svg.text(1181, 48, "Auto", 14, FG, 500, "middle");
  svg.rect(1222, 28, 154, 40, 12, BUTTON);
  drawIcon(svg, "eye", 1246, 48, FG, 0.3);
  svg.text(1264, 48, "Amounts shown", 14, FG, 500);
  svg.close();
}

/**
 * Draws the page frame; `height` is the full page height. Sub-screens keep the defaults (Portfolio selected, a back button);
 * a top-level tab passes its sidebar index and `back: false`.
 */
export function frame(
  svg: Svg,
  height: number,
  title: string,
  { selected = 0, back = true }: { selected?: number; back?: boolean } = {},
): void {
  drawSidebar(svg, height, selected);
  drawToolbar(svg, title, back);
}

/** A hairline row divider across a card's inner width. */
export function rule(svg: Svg, x: number, y: number, w: number, stroke = "#2a2c31"): void {
  svg.line(x, y, x + w, y, { stroke, width: 1 });
}

/** A collapsed row at the foot of a card (hairline, label, optional detail, chevron). Returns the y after it. */
export function foldRow(
  svg: Svg,
  x: number,
  y: number,
  w: number,
  label: string,
  direction: "right" | "down" = "down",
  detail?: string,
): number {
  rule(svg, x, y, w);
  svg.text(x, y + 22, label, 14, FG, 400);
  if (detail !== undefined) svg.text(x + w - 28, y + 22, detail, 14, MUTED, 400, "end");
  svg.chevron(x + w - 8, y + 22, FAINT, 0.32, direction);
  return y + 44;
}

// ---- Parts shared with the Portfolio screen, at desktop size: the Portfolio value card, a Holdings fund box and the buttons. ----

/** The standard action button (Add statement): a 12 px squircle on the lighter surface. */
export function drawButtonD(svg: Svg, x: number, y: number, w: number, h: number, label: string): void {
  svg.rect(x, y, w, h, 12, {
    fill: "url(#btn-hi-grad)",
    stroke: "#3d3f45",
    width: 1,
  });
  svg.text(x + w / 2, y + h / 2 + 1, label, 14, FG, 500, "middle");
}

/** The secondary button: the app's neutral tonal container, with no accent. */
export function drawTonalButtonD(
  svg: Svg,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  enabled = true,
): void {
  if (enabled) svg.rect(x, y, w, h, 12, { fill: "#26282d" });
  else svg.rect(x, y, w, h, 12, { fill: "#1c1d21", stroke: "#2c2e34", width: 1 });
  svg.text(x + w / 2, y + h / 2 + 1, label, 14, enabled ? FG : "#5d6068", 500, "middle");
}

/** A row action that must not look like the main action (Withdraw): secondary text only, aligned to the row's right edge. */
/** The point step of a line chart at desktop size: D W M over three dots on a thin line, right-aligned to `right`. */
export function drawStepSliderD(svg: Svg, right: number, lineY: number, letterY: number): void {
  const gap = 36;
  svg.line(right - 2 * gap, lineY, right, lineY, { stroke: "#32343a", width: 2, cap: "round" });
  ["D", "W", "M"].forEach((label, index) => {
    const cx = right - (2 - index) * gap;
    const selected = index === 2;
    if (selected) {
      svg.circle(cx, lineY, 8, { fill: "#222c42", stroke: "#3d5a92", width: 1 });
      svg.circle(cx, lineY, 4, { fill: BLUE });
    } else {
      svg.circle(cx, lineY, 3.5, { fill: "#1a1b1f", stroke: "#585b63", width: 1.5 });
    }
    svg.text(cx, letterY, label, 12, selected ? BLUE : FAINT, selected ? 600 : 500, "middle");
  });
}

export function drawQuietButtonD(svg: Svg, right: number, y: number, h: number, label: string): void {
  svg.text(right, y + h / 2 + 1, label, 14, MUTED, 500, "end");
}

export interface LedgerRowD {
  readonly label: string;
  readonly amount?: string;
  readonly pct?: string;
  readonly colour?: string;
  readonly swatch?: string;
  readonly text?: string;
}

export interface HeroSpecD {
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
  readonly rows: readonly LedgerRowD[];
  readonly button?: string;
  readonly disclosure?: string;
}

/**
 * The Portfolio value card at desktop size, in a box of the given height. Beside Performance the card is the row's height: the
 * ledger rows keep their step, the button follows them and the one collapsible row pins to the card's foot.
 */
export function drawHeroCardD(svg: Svg, x: number, y: number, w: number, h: number, spec: HeroSpecD): void {
  svg.open("hero");
  svg.rect(x, y, w, h, 16, { fill: "#2b2c31" });
  const left = x + 24;
  const amountX = left + 124;
  const pctX = left + 226;
  svg.text(left, y + 40, spec.title, 18, FG, 600);
  svg.text(left + spec.title.length * 10 + 14, y + 40, spec.context, 14, FAINT, 400);
  svg.text(left, y + 100, spec.value, 44, FG, 600);
  svg.text(left, y + 136, "Net invested", 14, MUTED, 400);
  svg.text(amountX, y + 136, spec.invested, 16, FG, 500);
  svg.text(left, y + 180, spec.gainLabel, 16, FG, 500);
  svg.text(amountX, y + 180, spec.gain.amount, 18, spec.gain.colour, 600);
  svg.text(pctX + 20, y + 180, spec.gain.pct, 18, spec.gain.colour, 600);
  svg.line(left, y + 204, x + w - 24, y + 204, { stroke: "#6d6f76", width: 1.5 });
  // The foot is the one collapsible row, then the button above it; the ledger rows share all the height left between
  // the strong divider and the foot, each centred between its rules (portfolio-mobile-redesign.md, wide screens).
  const foot = spec.disclosure !== undefined ? y + h - 48 : y + h - 24;
  const buttonTop = foot - 16 - 48;
  const zoneTop = y + 204;
  const zoneBottom = (spec.button !== undefined ? buttonTop : foot) - 16;
  const band = (zoneBottom - zoneTop) / spec.rows.length;
  spec.rows.forEach((row, i) => {
    const ry = Math.round(zoneTop + band * i + band / 2);
    svg.text(left, ry, row.label, 14, MUTED, 400);
    if (row.swatch !== undefined) svg.rect(amountX, ry - 6, 12, 12, 3, { fill: row.swatch });
    if (row.text !== undefined) svg.text(amountX + (row.swatch !== undefined ? 18 : 0), ry, row.text, 16, FG, 500);
    if (row.amount !== undefined) svg.text(amountX, ry, row.amount, 16, row.colour ?? FG, 500);
    if (row.pct !== undefined) svg.text(pctX + 20, ry, row.pct, 16, row.colour ?? FG, 500);
    if (i < spec.rows.length - 1) rule(svg, left, Math.round(zoneTop + band * (i + 1)), w - 48, "#45474d");
  });
  if (spec.button !== undefined) drawButtonD(svg, left, buttonTop, w - 48, 48, spec.button);
  if (spec.disclosure !== undefined) foldRow(svg, left, foot, w - 48, spec.disclosure);
  svg.close();
}

export interface FundBoxSpecD {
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

export const FUND_BOX_H = 124;

/** A Holdings fund box at desktop size: a tinted top and a lower row of Gain, Net invested and Share. */
export function drawFundBoxD(svg: Svg, x: number, y: number, w: number, row: FundBoxSpecD): void {
  const loss = (t: string): boolean => t.startsWith("-");
  svg.rect(x, y, w, FUND_BOX_H, 12, { stroke: "#2c2d33", width: 1 });
  svg.path(
    `M${String(x + 0.5)},${String(y + 72)} V${String(y + 12)} Q${String(x + 0.5)},${String(y + 0.5)} ${String(x + 12)},${String(y + 0.5)} H${String(x + w - 12)} Q${String(x + w - 0.5)},${String(y + 0.5)} ${String(x + w - 0.5)},${String(y + 12)} V${String(y + 72)} Z`,
    { fill: "#212226" },
  );
  svg.text(x + 16, y + 24, row.nickname, 16, FG, 600);
  svg.text(x + 16, y + 44, row.name, 12, FAINT, 400);
  svg.text(x + 16, y + 60, row.code, 12, FAINT, 400);
  svg.text(x + w - 16, y + 24, row.value, 16, FG, 600, "end");
  svg.text(x + w - 16, y + 46, row.change, 14, loss(row.change) ? LOSS : HIGH_GREEN, 500, "end");
  const col = (w - 32 - 24) / 3;
  const cols: readonly (readonly [string, string, string])[] = [
    ["Gain", row.gain, loss(row.gain) ? LOSS : HIGH_GREEN],
    ["Net invested", row.invested, FG],
    ["Share", row.share, FG],
  ];
  cols.forEach(([label, text, colour], i) => {
    const cx = x + 16 + i * col;
    svg.text(cx, y + 92, label, 12, FAINT, 400);
    if (label === "Share") svg.rect(cx, y + 104, 8, 8, 2, { fill: row.colour });
    svg.text(cx + (label === "Share" ? 14 : 0), y + 108, text, 14, colour, 400);
  });
  svg.chevron(x + w - 18, y + 100, FAINT, 0.3, "right");
}
