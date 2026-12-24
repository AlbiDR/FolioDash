// Reads a CSS gradient as the browser reports it in a computed style. Two tools need the same reading: the contrast
// probe, which asks which colors a gradient passes through behind a word, and the page-to-SVG converter, which draws it.
// No browser code, so both can bundle it and the tests can run it in Node.

/** Splits a CSS list at top-level commas or spaces, so `rgba(1, 2, 3)` stays whole. */
export function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (depth === 0 && char === separator) {
      if (current.trim() !== "") parts.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim() !== "") parts.push(current.trim());
  return parts;
}

export interface GradientStop {
  readonly color: string;
  /** As written, such as `40%` or `12px`; null when the browser spaces it. */
  readonly position: string | null;
}

export interface CssGradient {
  readonly kind: "linear" | "radial" | "conic";
  readonly repeating: boolean;
  /** The angle, side, shape and center before the colors, without the interpolation words. Empty when left out. */
  readonly shape: string;
  /** The color space the browser mixes in, as `color-mix()` takes it: `srgb`, `oklch`, `oklch longer hue`. */
  readonly space: string;
  readonly stops: readonly GradientStop[];
}

const POSITION = /^[-+]?[\d.]+(?:e[-+]?\d+)?(?:%|px)$/;
/** Words that can only stand before the colors. A bare length is one too: the size of a radial gradient. */
const BEFORE_COLORS =
  /^(?:in|to|from|at|circle|ellipse|closest-side|closest-corner|farthest-side|farthest-corner)\b|^[-+]?[\d.]+(?:e[-+]?\d+)?(?:deg|grad|rad|turn|px|%)/;
/** Colors written the old way mix in sRGB unless the gradient says otherwise; every other notation mixes in Oklab. */
const OLD_NOTATION = /^(?:rgba?\(|hsla?\(|hwb\(|#|[a-z]+$)/i;

/** The gradient in one background layer, or null when the layer is something else. */
export function readGradient(layer: string): CssGradient | null {
  const match = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/s.exec(layer.trim());
  if (match?.[3] === undefined) return null;
  const entries = splitTop(match[3], ",");
  let shape = "";
  let space: string | null = null;
  // A lone `20%` between two colors is a hint, so only the first entry can stand before the colors.
  if (BEFORE_COLORS.test(entries[0] ?? "")) {
    const words = splitTop(entries.shift() ?? "", " ");
    const at = words.indexOf("in");
    if (at >= 0) {
      const hue = words.indexOf("hue", at);
      space = words
        .splice(at, hue < 0 ? 2 : hue - at + 1)
        .slice(1)
        .join(" ");
    }
    shape = words.join(" ");
  }
  const stops = entries.flatMap((entry): GradientStop[] => {
    const words = splitTop(entry, " ");
    const positions: string[] = [];
    while (words.length > 0 && POSITION.test(words[words.length - 1] ?? "")) positions.unshift(words.pop() ?? "");
    // A hint only moves the middle of a mix; the colors passed through stay the same.
    if (words.length === 0) return [];
    const color = words.join(" ");
    return positions.length === 0 ? [{ color, position: null }] : positions.map((position) => ({ color, position }));
  });
  return {
    kind: match[2] as CssGradient["kind"],
    repeating: match[1] !== undefined,
    shape,
    space: space ?? (stops.every((stop) => OLD_NOTATION.test(stop.color)) ? "srgb" : "oklab"),
    stops,
  };
}

/** The color `share` of the way from one stop to the next, as a CSS color the browser mixes the way the gradient does. */
export function mixedColor(space: string, from: string, to: string, share: number): string {
  return `color-mix(in ${space}, ${from}, ${to} ${String(Math.round(share * 1000) / 10)}%)`;
}

/**
 * Where each stop sits from 0 to 1 along a gradient `length` pixels long, by the CSS rules: the first defaults to 0 and
 * the last to 1, a stop never sits before the one ahead of it, and stops without a place share the room evenly.
 */
export function placeStops(stops: readonly GradientStop[], length: number): number[] {
  const last = stops.length - 1;
  const known = stops.map(({ position }, index) => {
    if (position === null) return index === 0 ? 0 : index === last ? 1 : null;
    const value = Number.parseFloat(position);
    return position.endsWith("%") ? value / 100 : length > 0 ? value / length : 0;
  });
  let reached = known[0] ?? 0;
  const placed = known.map((value) => (value === null ? null : (reached = Math.max(reached, value))));
  return placed.map((value, index) => {
    if (value !== null) return value;
    const before = placed.findLastIndex((other, at) => at < index && other !== null);
    const after = placed.findIndex((other, at) => at > index && other !== null);
    const start = placed[before] ?? 0;
    return start + (((placed[after] ?? 1) - start) * (index - before)) / (after - before);
  });
}
