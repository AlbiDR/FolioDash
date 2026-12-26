// How colors look: hex and OKLCH, contrast, and how far apart two colors are, with normal vision and with a color blindness.
// Distances are in OKLab, times 100.

type Triple = readonly [number, number, number];

/** A distance seen with a color blindness counts this much more, since those are always the smaller ones. */
export const BLINDNESS_WEIGHT = 1.4;

/** Machado, Oliveira and Fernandes 2009, full strength, in linear light. */
const BLINDNESS: readonly (readonly Triple[])[] = [
  // No red cones, no green cones, no blue cones.
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
];

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

function linear(hex: string): Triple {
  const part = (at: number): number => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [part(1), part(3), part(5)];
}

function hexOf(light: Triple): string {
  const part = (value: number): string => {
    const shown = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
    return Math.round(clamp(shown) * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${light.map(part).join("")}`;
}

function oklab([r, g, b]: Triple): Triple {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The hex of an OKLCH color, or null where a screen cannot show it. */
export function fromOklch(lightness: number, chroma: number, hue: number): string | null {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const light: Triple = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return light.some((value) => value < 0 || value > 1) ? null : hexOf(light);
}

/** Lightness, chroma and hue in degrees. */
export function oklch(hex: string): Triple {
  const [lightness, a, b] = oklab(linear(hex));
  return [lightness, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}

export function contrast(one: string, other: string): number {
  const luminance = (hex: string): number => {
    const [r, g, b] = linear(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

/** A color as normal vision and each color blindness see it, in OKLab. */
type Seen = readonly Triple[];
export function seen(hex: string): Seen {
  const light = linear(hex);
  const through = (matrix: readonly Triple[]): Triple => {
    const row = ([r, g, b]: Triple): number => clamp(r * light[0] + g * light[1] + b * light[2]);
    const [red, green, blue] = matrix;
    if (red === undefined || green === undefined || blue === undefined) throw new Error("A matrix has three rows.");
    return [row(red), row(green), row(blue)];
  };
  return [oklab(light), ...BLINDNESS.map((matrix) => oklab(through(matrix)))];
}

const between = (one: Triple, other: Triple): number =>
  100 * Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);
const distances = (one: Seen, other: Seen): readonly number[] =>
  one.map((view, index) => between(view, other[index] ?? view));

/** How far apart two colors are, in OKLab times 100: with normal vision, and with the color blindness that sees them closest. */
export function apart(one: string, other: string): { readonly normal: number; readonly blind: number } {
  const [normal = 0, ...blind] = distances(seen(one), seen(other));
  return { normal, blind: Math.min(...blind) };
}

export function farness(one: Seen, other: Seen): number {
  const [normal = 0, ...blind] = distances(one, other);
  return Math.min(normal, BLINDNESS_WEIGHT * Math.min(...blind));
}

/** How unlike two colors are when a lighter or darker shade of one still counts as that color: lightness counts half. */
export function likeness(one: string, other: string): number {
  const [from, to] = [oklab(linear(one)), oklab(linear(other))];
  return 100 * Math.hypot((from[0] - to[0]) / 2, from[1] - to[1], from[2] - to[2]);
}
