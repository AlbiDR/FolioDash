/** The corner's handle over its size: a rounder shoulder than a circle's 0.552, the app's squircle. */
const SHOULDER = 0.72;
/** From the middle of the zero line to the bar on either side of it. The line is 1 thick, so 1.5 of it is clear. */
export const ZERO_GAP = 2;
/** The least of a bar that is drawn past the gap, so a month that hardly moved is still there. */
export const LEAST_BAR = 1.5;
/** The corners at the zero line: flat to the eye, but not sharper than anything else in the app. */
const FOOT_CORNER = 1;

/** A month's bar over its band, and the widest a bar gets on a short history. */
const BAR_SHARE = 0.62;
const WIDEST_BAR = 22;

/** How wide a bar is on a band this wide. */
export function barWidthIn(band: number): number {
  return Math.min(WIDEST_BAR, band * BAR_SHARE);
}

/** How far from the zero line a bar of this size is drawn: past the gap at least. */
export function barReach(size: number): number {
  return Math.max(size, ZERO_GAP + LEAST_BAR);
}

const exact = (value: number): string => String(Number(value.toFixed(3)));

/**
 * One column of the monthly chart. It starts `ZERO_GAP` away from the zero line, the same on both sides, with a flat end
 * whose corners are just eased, and is rounded at the value end over half its width, or over half its height where it is
 * shorter than that. The middle of the tip is exactly the value, `size` away from `zero`, up for a gain and down for a
 * loss: the gap is taken from the bar's foot, never added to its tip. Only a value too small to clear the gap is drawn
 * longer than it is, as a sliver of `LEAST_BAR`.
 */
export function barShape(box: {
  readonly x: number;
  readonly width: number;
  readonly zero: number;
  readonly size: number;
  readonly up: boolean;
}): string {
  const { x, width, zero, up } = box;
  const size = barReach(box.size);
  const half = width / 2;
  const reach = Math.min(half, (size - ZERO_GAP) / 2);
  const corner = Math.min(FOOT_CORNER, reach);
  const side = up ? 1 : -1;
  const tip = zero - side * size;
  const foot = exact(zero - side * ZERO_GAP);
  const ankle = exact(zero - side * (ZERO_GAP + corner));
  const shoulder = exact(tip + side * reach);
  const bend = exact(tip + side * reach * (1 - SHOULDER));
  const [left, middle, right] = [exact(x), exact(x + half), exact(x + width)];
  const top = exact(tip);
  return [
    `M${exact(x + corner)} ${foot}Q${left} ${foot} ${left} ${ankle}L${left} ${shoulder}`,
    `C${left} ${bend} ${exact(x + half * (1 - SHOULDER))} ${top} ${middle} ${top}`,
    `C${exact(x + half * (1 + SHOULDER))} ${top} ${right} ${bend} ${right} ${shoulder}`,
    `L${right} ${ankle}Q${right} ${foot} ${exact(x + width - corner)} ${foot}Z`,
  ].join("");
}
