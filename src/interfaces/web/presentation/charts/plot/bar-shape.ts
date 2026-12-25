/** The corner's handle over its size: a rounder shoulder than a circle's 0.552, the app's squircle. */
const SHOULDER = 0.72;

const exact = (value: number): string => String(Number(value.toFixed(3)));

/**
 * One column of the monthly chart: flat on the zero line, so gains and losses share one crisp origin, and rounded at the
 * value end over half its width, or over half its height where it is shorter than that. Only the corners are eased: the
 * middle of the tip is exactly the value, `size` away from `zero`, up for a gain and down for a loss.
 */
export function barShape(box: {
  readonly x: number;
  readonly width: number;
  readonly zero: number;
  readonly size: number;
  readonly up: boolean;
}): string {
  const { x, width, zero, size, up } = box;
  const half = width / 2;
  const reach = Math.min(half, size / 2);
  const side = up ? 1 : -1;
  const tip = zero - side * size;
  const shoulder = exact(tip + side * reach);
  const bend = exact(tip + side * reach * (1 - SHOULDER));
  const [left, middle, right] = [exact(x), exact(x + half), exact(x + width)];
  const top = exact(tip);
  return [
    `M${left} ${exact(zero)}L${left} ${shoulder}`,
    `C${left} ${bend} ${exact(x + half * (1 - SHOULDER))} ${top} ${middle} ${top}`,
    `C${exact(x + half * (1 + SHOULDER))} ${top} ${right} ${bend} ${right} ${shoulder}`,
    `L${right} ${exact(zero)}Z`,
  ].join("");
}
