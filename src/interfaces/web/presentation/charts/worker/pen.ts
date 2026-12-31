import type { Glide, Pace, Rgb } from "./messages";

export const paint = ([red, green, blue]: Rgb, opacity = 1): string =>
  `rgb(${String(red)} ${String(green)} ${String(blue)} / ${opacity.toFixed(3)})`;

/** How far something is at a moment, from 0 to 1, on the easing the page runs it on. */
export function shareAt({ start, duration, eased }: Pace, now: number): number {
  const last = eased.length - 1;
  const at = Math.min(1, Math.max(0, duration === 0 ? 1 : (now - start) / duration)) * last;
  const step = Math.min(last - 1, Math.floor(at));
  const [from, to] = [eased[step] ?? 1, eased[step + 1] ?? 1];
  return from + (to - from) * (at - step);
}

/** A look at a moment, on its way or not. */
export function glideAt(glide: Glide, now: number): number {
  return glide.from === glide.to ? glide.to : glide.from + (glide.to - glide.from) * shareAt(glide, now);
}

/** Strokes a path in a color. */
export function stroke(
  context: OffscreenCanvasRenderingContext2D,
  path: Path2D | string,
  color: string | CanvasGradient,
  width: number,
): void {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke(typeof path === "string" ? new Path2D(path) : path);
}
