// The colors of N held funds, for any N and both themes. Every N has its own set, the best one for that many: the smallest
// distance between any two of its colors is as large as a search can make it, as seen with normal vision and with the three
// color blindnesses. So a fund bought or sold may give every fund another color, and the set always fits the moment.
//
// Two sets are fixed: the owner chose the eight colors for eight funds, and a single fund has the first of them. Pure: the
// same N always gives the same set. The search takes a minute or two for all sets, so `npm run docs:fund-colors` writes them into
// src/interfaces/web/presentation/fund-sets.ts, and tests/scripts/lib/fund-palette.test.ts fails when the two differ.

type Triple = readonly [number, number, number];
export type Theme = "light" | "dark";
export type FundPaint = Readonly<Record<Theme, string>>;
export const THEMES: readonly Theme[] = ["light", "dark"];

/** The chosen eight: magenta, cyan, gold, indigo, umber, plum, teal, violet. */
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

/** The colors a fund may have in one theme, sorted by hue, with what each looks like in one flat list. */
interface Pool {
  readonly hexes: readonly string[];
  /** Where each hue starts in `hexes`, and one end mark after the last. */
  readonly starts: readonly number[];
  readonly views: Float64Array;
}
/** Numbers in `views` for one color: four ways of seeing it, three numbers each. */
const VIEW = 12;

const HUES: readonly number[] = FREE_HUES.flatMap(([from, to]) =>
  // One degree inside each stretch, so rounding to a hex never lands outside it.
  Array.from({ length: Math.floor((to - from - 2) / 2) + 1 }, (_, step) => from + 1 + 2 * step),
);

/** Every color a fund may have in one theme, on an even grid of hue, lightness and chroma. */
function poolOf(theme: Theme): Pool {
  const hexes: string[] = [];
  const starts = [0];
  const known = new Set<string>();
  for (const hue of HUES) {
    for (let lightness = 26; lightness <= 92; lightness += 2)
      for (let chroma = 70; chroma <= 220; chroma += 15) {
        const hex = fromOklch(lightness / 100, chroma / 1000, hue);
        if (hex === null || known.has(hex) || !allowed(hex, theme)) continue;
        known.add(hex);
        hexes.push(hex);
      }
    starts.push(hexes.length);
  }
  return { hexes, starts, views: Float64Array.from(hexes.flatMap((hex) => seen(hex).flat())) };
}

let known: Readonly<Record<Theme, Pool>> | null = null;
const pools = (): Readonly<Record<Theme, Pool>> => (known ??= { light: poolOf("light"), dark: poolOf("dark") });

/** The distance (`farness`, squared) from one color to every color of a pool. */
function farFrom(hex: string, { hexes, views }: Pool): Float64Array {
  const own = seen(hex).flat();
  const far = new Float64Array(hexes.length);
  for (let color = 0; color < far.length; color++) {
    let nearest = Infinity;
    for (let at = 0; at < VIEW; at += 3) {
      const from = color * VIEW + at;
      const a = (views[from] ?? 0) - (own[at] ?? 0);
      const b = (views[from + 1] ?? 0) - (own[at + 1] ?? 0);
      const c = (views[from + 2] ?? 0) - (own[at + 2] ?? 0);
      nearest = Math.min(nearest, (at === 0 ? 1 : BLINDNESS_WEIGHT ** 2) * (a * a + b * b + c * c));
    }
    far[color] = nearest;
  }
  return far;
}

/** A color of a set, with its distance to every color it could be exchanged for. */
interface Member {
  readonly paint: FundPaint;
  readonly far: Readonly<Record<Theme, Float64Array>>;
}
function memberOf(paint: FundPaint): Member {
  const { light, dark } = pools();
  return { paint, far: { light: farFrom(paint.light, light), dark: farFrom(paint.dark, dark) } };
}

/** The color farthest from all of `others`: one hue for both themes, the one whose nearer theme is the farthest. */
function farthest(others: readonly Member[]): FundPaint {
  const best = (theme: Theme): readonly { readonly far: number; readonly hex: string }[] => {
    const { hexes, starts } = pools()[theme];
    const nearest = new Float64Array(hexes.length).fill(Infinity);
    for (const { far } of others)
      for (let color = 0; color < nearest.length; color++) {
        const from = far[theme][color] ?? 0;
        if (from < (nearest[color] ?? 0)) nearest[color] = from;
      }
    return HUES.map((_, hue) => {
      let far = 0;
      let hex = "";
      for (let color = starts[hue] ?? 0; color < (starts[hue + 1] ?? 0); color++)
        if ((nearest[color] ?? 0) > far) {
          far = nearest[color] ?? 0;
          hex = hexes[color] ?? "";
        }
      return { far, hex };
    });
  };
  const dark = best("dark");
  let chosen: { readonly far: number; readonly paint: FundPaint } | null = null;
  for (const [hue, light] of best("light").entries()) {
    const other = dark[hue];
    const far = Math.min(light.far, other?.far ?? 0);
    if (other !== undefined && far > (chosen?.far ?? 0)) chosen = { far, paint: { light: light.hex, dark: other.hex } };
  }
  if (chosen === null) throw new Error("Every color a fund may have is taken.");
  return chosen.paint;
}

/** How far apart two funds' colors are in the theme that shows them closest, with every way of seeing them. */
export function distance(one: FundPaint, other: FundPaint): number {
  return Math.min(...THEMES.map((theme) => farness(seen(one[theme]), seen(other[theme]))));
}
const nearestOf = (paint: FundPaint, others: readonly Member[]): number =>
  Math.min(...others.map((other) => distance(paint, other.paint)));

/** The smallest distance between any two colors of a set. */
export function smallest(paints: readonly FundPaint[]): number {
  return Math.min(...paints.flatMap((one, index) => paints.slice(0, index).map((other) => distance(one, other))));
}

/** Exchanges one color at a time for the one farthest from all others, the closest first, until none gets farther. */
export function improved(paints: readonly FundPaint[]): readonly FundPaint[] {
  const members = paints.map(memberOf);
  for (;;) {
    const others = (index: number): readonly Member[] => members.filter((_, at) => at !== index);
    const closest = members
      .map(({ paint }, index) => ({ index, far: nearestOf(paint, others(index)) }))
      .sort((a, b) => a.far - b.far || a.index - b.index);
    let change: { readonly index: number; readonly paint: FundPaint } | null = null;
    for (const { index, far } of closest) {
      const paint = farthest(others(index));
      if (nearestOf(paint, others(index)) <= far + 1e-6) continue;
      change = { index, paint };
      break;
    }
    if (change === null) return members.map(({ paint }) => paint);
    members[change.index] = memberOf(change.paint);
  }
}

/** Even random numbers from 0 to 1, the same ones every time (mulberry32). */
function numbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * How many starting points the search for a set of `count` has: fewer for a large set, where each takes longer and they end
 * closer together. Three times as many gained 2% at most.
 */
const startsFor = (count: number): number => Math.ceil(480 / count);

/** `count` colors with the smallest distance between any two as large as the search can make it. */
export function searched(count: number, starts = startsFor(count)): readonly FundPaint[] {
  const random = numbers(count);
  const { light, dark } = pools();
  let best: { readonly far: number; readonly paints: readonly FundPaint[] } | null = null;
  for (let start = 0; start < starts; start++) {
    const pick = ({ hexes, starts: from }: Pool, hue: number): string => {
      const first = from[hue] ?? 0;
      return hexes[first + Math.floor(random() * ((from[hue + 1] ?? 0) - first))] ?? "";
    };
    const paints = improved(
      Array.from({ length: count }, () => {
        const hue = Math.floor(random() * HUES.length);
        return { light: pick(light, hue), dark: pick(dark, hue) };
      }),
    );
    const far = smallest(paints);
    if (best === null || far > best.far + 1e-6) best = { far, paints };
  }
  return best?.paints ?? [];
}

/** The smallest distance between two colors that lie side by side. */
export function smallestStep(paints: readonly FundPaint[]): number {
  return Math.min(...paints.slice(1).map((paint, index) => distance(paint, paints[index] ?? paint)));
}

/**
 * The same colors in the order that keeps neighbors apart: the smallest distance between two side by side as large as
 * exchanging two of them, or turning a stretch around, can make it, and then the sum of those distances.
 */
export function arranged(paints: readonly FundPaint[]): readonly FundPaint[] {
  const table = paints.map((one) => paints.map((other) => distance(one, other)));
  const score = (order: readonly number[]): number => {
    const steps = order.slice(1).map((color, index) => table[color]?.[order[index] ?? 0] ?? 0);
    return 1000 * Math.min(...steps, 1000) + steps.reduce((sum, step) => sum + step, 0);
  };
  const random = numbers(paints.length);
  let best = paints.map((_, index) => index);
  for (let start = 0; start < 30; start++) {
    let order = best
      .map((color) => ({ color, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ color }) => color);
    for (let better = true; better;) {
      better = false;
      for (let from = 0; from < order.length; from++)
        for (let to = from + 1; to < order.length; to++) {
          const turned = [...order.slice(0, from), ...order.slice(from, to + 1).reverse(), ...order.slice(to + 1)];
          const exchanged = order.map((color, at) => order[at === from ? to : at === to ? from : at] ?? color);
          for (const other of [turned, exchanged])
            if (score(other) > score(order) + 1e-6) {
              order = other;
              better = true;
            }
        }
    }
    if (score(order) > score(best) + 1e-6) best = order;
  }
  return best.flatMap((index) => paints[index] ?? []);
}

/** The set as it is given out: `count` colors, neighbors far apart. */
export function fundSet(count: number): readonly FundPaint[] {
  if (!Number.isInteger(count) || count < 1) throw new Error("Funds are counted from 1.");
  if (count === 1) return CHOSEN.slice(0, 1);
  return arranged(count === CHOSEN.length ? CHOSEN : searched(count));
}

/** A set made larger one color at a time, each the farthest from all before it: for more funds than have a set of their own. */
export function continued(paints: readonly FundPaint[], count: number): readonly FundPaint[] {
  const members = paints.map(memberOf);
  while (members.length < count) members.push(memberOf(farthest(members)));
  return members.map(({ paint }) => paint);
}
