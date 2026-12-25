// The color of fund number n, for any n and both themes. Pure: the same n always gives the same color, and a color never
// depends on how many come after it, so a fund keeps its color when another one is added.
//
// The first eight were chosen by eye and measured. Every later one comes from one rule: of all colors a fund may have, the
// one that lies farthest from every color before it, as seen with normal vision and with the three color blindnesses.
// `npm run docs:fund-colors` writes them into src/interfaces/web/shared/tokens.css, and tests/scripts/lib/fund-palette.test.ts
// fails when the two differ.

type Triple = readonly [number, number, number];
export type Theme = "light" | "dark";
export type FundPaint = Readonly<Record<Theme, string>>;
export const THEMES: readonly Theme[] = ["light", "dark"];

/** The chosen eight, in order: magenta, cyan, gold, indigo, umber, plum, teal, violet. */
export const CHOSEN: readonly FundPaint[] = [
  { light: "#cb61cf", dark: "#de7ef4" },
  { light: "#048a9c", dark: "#a6ecf4" },
  { light: "#9b7b31", dark: "#f9dc82" },
  { light: "#351f6f", dark: "#5862e1" },
  { light: "#592805", dark: "#c96726" },
  { light: "#8d0f93", dark: "#8f539d" },
  { light: "#024a5d", dark: "#5d9eac" },
  { light: "#8246d2", dark: "#c3bdef" },
];

/**
 * The hues a fund may have, in OKLCH degrees: gold to brown, cyan, and violet to magenta. What lies between them is taken:
 * olive and green mean a gain, rose, red and coral a loss, and blue is the accent. Amber, the color of a checkpoint, lies
 * inside the first stretch and is kept away by its distance (`RESERVED`).
 */
export const FREE_HUES: readonly (readonly [number, number])[] = [
  [50, 92],
  [205, 236],
  [275, 338],
];
/** Below this a color reads as the gray of a sold fund. */
export const LEAST_CHROMA = 0.07;
/** Above this it is louder than the chosen eight. */
export const MOST_CHROMA: Readonly<Record<Theme, number>> = { light: 0.215, dark: 0.205 };
/** Darker or paler than this it reads as black or white. */
export const LIGHTNESS = [0.26, 0.92] as const;
/** What a line needs against the card it is drawn on. */
export const LEAST_CONTRAST = 3;
/** The darkest card a line is drawn on in light, and the palest in dark: the ones that leave the least contrast. */
export const CARD: Readonly<Record<Theme, string>> = { light: "#f1f3f8", dark: "#1b1f28" };
/** The colors that mean something else (gain, loss, accent, checkpoint, sold funds), and how far a fund keeps from them. */
export const RESERVED: Readonly<Record<Theme, readonly string[]>> = {
  light: ["#0b6e48", "#b8213f", "#2456cf", "#ff9500", "#c47500", "#8d919a", "#a9adb6"],
  dark: ["#3ddc97", "#ff8098", "#7aa6ff", "#ff9500", "#ffb340", "#63676e", "#4d5158"],
};
export const LEAST_FROM_RESERVED = 12;
/** A distance seen with a color blindness counts this much more, since those are always the smaller ones. */
const BLINDNESS_WEIGHT = 1.4;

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
function fromOklch(lightness: number, chroma: number, hue: number): string | null {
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
function seen(hex: string): Seen {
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

function farness(one: Seen, other: Seen): number {
  const [normal = 0, ...blind] = distances(one, other);
  return Math.min(normal, BLINDNESS_WEIGHT * Math.min(...blind));
}

/** Whether a fund may have this color in this theme: every limit above, for one color on its own. */
export function allowed(hex: string, theme: Theme): boolean {
  const [lightness, chroma] = oklch(hex);
  return (
    lightness >= LIGHTNESS[0] &&
    lightness <= LIGHTNESS[1] &&
    chroma >= LEAST_CHROMA &&
    chroma <= MOST_CHROMA[theme] &&
    contrast(hex, CARD[theme]) >= LEAST_CONTRAST &&
    RESERVED[theme].every((reserved) => apart(hex, reserved).normal >= LEAST_FROM_RESERVED)
  );
}

interface Candidate {
  readonly hue: number;
  readonly hex: string;
  readonly seen: Seen;
  /** To the nearest color given out so far. */
  far: number;
}

/** Every color a later fund may have in one theme, on an even grid of hue, lightness and chroma. */
function candidates(theme: Theme): readonly Candidate[] {
  const found = new Map<string, Candidate>();
  for (const [from, to] of FREE_HUES)
    // One degree inside each stretch, so rounding to a hex never lands outside it.
    for (let hue = from + 1; hue <= to - 1; hue += 2)
      for (let lightness = 26; lightness <= 92; lightness += 2)
        for (let chroma = 70; chroma <= 220; chroma += 15) {
          const hex = fromOklch(lightness / 100, chroma / 1000, hue);
          if (hex === null || found.has(hex) || !allowed(hex, theme)) continue;
          found.set(hex, { hue, hex, seen: seen(hex), far: Infinity });
        }
  return [...found.values()];
}

const given: FundPaint[] = [...CHOSEN];
let pools: Readonly<Record<Theme, readonly Candidate[]>> | null = null;

function moveAway(pool: readonly Candidate[], hex: string): void {
  const view = seen(hex);
  for (const candidate of pool) candidate.far = Math.min(candidate.far, farness(candidate.seen, view));
}

/** The next color of the order: one hue for both themes, the one whose nearer theme is the farthest from all before it. */
function next(from: Readonly<Record<Theme, readonly Candidate[]>>): FundPaint {
  const farthest = (theme: Theme): ReadonlyMap<number, Candidate> => {
    const best = new Map<number, Candidate>();
    for (const candidate of from[theme])
      if (candidate.far > (best.get(candidate.hue)?.far ?? 0)) best.set(candidate.hue, candidate);
    return best;
  };
  const dark = farthest("dark");
  let chosen: { readonly far: number; readonly paint: FundPaint } | null = null;
  for (const [hue, light] of farthest("light")) {
    const other = dark.get(hue);
    if (other === undefined) continue;
    const far = Math.min(light.far, other.far);
    if (chosen === null || far > chosen.far) chosen = { far, paint: { light: light.hex, dark: other.hex } };
  }
  if (chosen === null) throw new Error("Every color a fund may have is taken.");
  return chosen.paint;
}

/** The color of fund number `n`, from 1. */
export function fundPaint(n: number): FundPaint {
  if (!Number.isInteger(n) || n < 1) throw new Error("Funds are counted from 1.");
  while (given.length < n) {
    if (pools === null) {
      pools = { light: candidates("light"), dark: candidates("dark") };
      for (const theme of THEMES) for (const paint of given) moveAway(pools[theme], paint[theme]);
    }
    const paint = next(pools);
    given.push(paint);
    for (const theme of THEMES) moveAway(pools[theme], paint[theme]);
  }
  const paint = given[n - 1];
  if (paint === undefined) throw new Error("No color.");
  return paint;
}
