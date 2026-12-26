// The colors of N held funds, for any N and both themes. Every N has its own set. It is varied first: its colors come from as
// many families as it has colors, before any family gives a second (fund-families.ts). Within that, the smallest distance
// between any two is as large as a search can make it, as seen with normal vision and with the three color blindnesses. So a
// fund bought or sold may give every fund another color, and the set always fits the moment.
//
// The set for eight keeps those of the owner's eight that fit. Pure: the same N always gives the same set. The search takes a
// few minutes for all sets, so `npm run docs:fund-colors` writes them into src/interfaces/web/presentation/fund-sets.ts, and
// tests/scripts/lib/fund-palette.test.ts fails when the two differ.

import { apart, BLINDNESS_WEIGHT, contrast, farness, fromOklch, likeness, oklch, seen } from "./color-vision.ts";
import {
  balanced,
  FAMILY_NAMES,
  familiesOf,
  type Family,
  isPurple,
  LOOK,
  type Look,
  mostOfOne,
  quietBelow,
  readAsGainAndLoss,
  type Theme,
} from "./fund-families.ts";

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

/** What a line needs against the card it is drawn on. */
export const LEAST_CONTRAST = 3;
/** The darkest card a line is drawn on in light, and the palest in dark: the ones that leave the least contrast. */
export const CARD: Readonly<Record<Theme, string>> = { light: "#f1f3f8", dark: "#1b1f28" };
/** The two grays of sold funds, and how far a fund keeps from them. */
export const SOLD: Readonly<Record<Theme, readonly string[]>> = {
  light: ["#8d919a", "#a9adb6"],
  dark: ["#63676e", "#4d5158"],
};
export const LEAST_FROM_SOLD = 11.9;
/**
 * The colors of the figures and the accent, and how unlike them a fund's color is (`likeness`). Only what looks like one of them is
 * out, not a whole hue: olive, sage, wine and terracotta are fund colors. The numbers were chosen by eye, from bars and dots of
 * every hue beside a real gain and loss in both themes. Under 9 a moss reads as a gain in light and a mint does in dark; under 10
 * a brick or a coral reads as a loss, whose color is louder. At 9 a sky blue is no longer the accent.
 */
export const MEANING: Readonly<
  Record<Theme, readonly { readonly name: string; readonly hex: string; readonly least: number }[]>
> = {
  light: [
    { name: "--color-gain", hex: "#0b6e48", least: 9 },
    { name: "--color-loss", hex: "#b8213f", least: 10 },
    { name: "--color-accent", hex: "#2456cf", least: 9 },
  ],
  dark: [
    { name: "--color-gain", hex: "#3ddc97", least: 9 },
    { name: "--color-loss", hex: "#ff8098", least: 10 },
    { name: "--color-accent", hex: "#7aa6ff", least: 9 },
  ],
};
/** Whether a fund may have this color in this theme: it stands out from the card, and does not look like one that means something. */
export function allowed(hex: string, theme: Theme): boolean {
  return (
    contrast(hex, CARD[theme]) >= LEAST_CONTRAST &&
    MEANING[theme].every((meaning) => likeness(hex, meaning.hex) >= meaning.least) &&
    SOLD[theme].every((gray) => apart(hex, gray).normal >= LEAST_FROM_SOLD)
  );
}

/** The colors a set may have in one theme, sorted by tone, with what each looks like in one flat list. */
interface Pool {
  readonly hexes: readonly string[];
  /** Where each tone starts in `hexes`, and one end mark after the last. */
  readonly starts: readonly number[];
  readonly views: Float64Array;
}
/** Numbers in `views` for one color: four ways of seeing it, three numbers each. */
const VIEW = 12;

/** One hue of one family. Both themes share it. */
interface Tone {
  readonly family: Family;
  readonly hue: number;
}
/** Everything a set of one size can be chosen from. */
interface Choice {
  readonly look: Look;
  readonly tones: readonly Tone[];
  readonly pools: Readonly<Record<Theme, Pool>>;
}

/** Every color of these tones that a set may have in one theme, on an even grid of lightness and chroma. */
function poolOf(tones: readonly Tone[], theme: Theme): Pool {
  const hexes: string[] = [];
  const starts = [0];
  const known = new Set<string>();
  for (const { family, hue } of tones) {
    const [least, most] = family.tones[theme];
    for (let lightness = least; lightness <= most + 1e-9; lightness += 0.02)
      for (let chroma = family.chroma[0]; chroma <= family.chroma[1] + 1e-9; chroma += 0.01) {
        const hex = fromOklch(lightness, chroma, hue);
        if (hex === null || known.has(hex) || !allowed(hex, theme)) continue;
        known.add(hex);
        hexes.push(hex);
      }
    starts.push(hexes.length);
  }
  return { hexes, starts, views: Float64Array.from(hexes.flatMap((hex) => seen(hex).flat())) };
}

function choiceFor(count: number, look: Look): Choice {
  const tones = familiesOf(count, look).flatMap((family) =>
    family.hues.flatMap(([from, to]) =>
      Array.from({ length: Math.floor((to - from) / 2) + 1 }, (_, step) => ({ family, hue: from + 2 * step })),
    ),
  );
  return { look, tones, pools: { light: poolOf(tones, "light"), dark: poolOf(tones, "dark") } };
}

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
  readonly family: string;
  readonly far: Readonly<Record<Theme, Float64Array>>;
}
function memberOf(paint: FundPaint, { look, pools }: Choice): Member {
  return {
    paint,
    family: familyOf(paint, look),
    far: { light: farFrom(paint.light, pools.light), dark: farFrom(paint.dark, pools.dark) },
  };
}

/** The color farthest from all of `others`, of a family there is room for: the tone whose nearer theme is the farthest. */
function farthest(others: readonly Member[], { look, tones, pools }: Choice): FundPaint {
  const best = (theme: Theme): readonly { readonly far: number; readonly hex: string }[] => {
    const { hexes, starts } = pools[theme];
    const nearest = new Float64Array(hexes.length).fill(Infinity);
    for (const { far } of others)
      for (let color = 0; color < nearest.length; color++) {
        const from = far[theme][color] ?? 0;
        if (from < (nearest[color] ?? 0)) nearest[color] = from;
      }
    return tones.map((_, tone) => {
      let far = 0;
      let hex = "";
      for (let color = starts[tone] ?? 0; color < (starts[tone + 1] ?? 0); color++)
        if ((nearest[color] ?? 0) > far) {
          far = nearest[color] ?? 0;
          hex = hexes[color] ?? "";
        }
      return { far, hex };
    });
  };
  const names = others.map(({ family }) => family);
  const room = new Set(FAMILY_NAMES.filter((name) => balanced([...names, name], look)));
  const dark = best("dark");
  let chosen: { readonly far: number; readonly paint: FundPaint } | null = null;
  for (const [tone, light] of best("light").entries()) {
    const other = dark[tone];
    const far = Math.min(light.far, other?.far ?? 0);
    if (other === undefined || !room.has(tones[tone]?.family.name ?? "") || far <= (chosen?.far ?? 0)) continue;
    chosen = { far, paint: { light: light.hex, dark: other.hex } };
  }
  if (chosen === null) throw new Error("Every color a fund may have is taken.");
  return chosen.paint;
}

/** The family a color belongs to, by its color in light. */
export function familyOf({ light }: FundPaint, look: Look = LOOK): string {
  const [, chroma, hue] = oklch(light);
  if (chroma < quietBelow(look)) return "neutral";
  const outside = ([from, to]: readonly [number, number]): number =>
    hue >= from && hue <= to ? 0 : Math.min(...[from, to].map((end) => Math.abs(((hue - end + 540) % 360) - 180)));
  const [nearest] = familiesOf(1, look)
    .filter(({ name }) => name !== "neutral")
    .map(({ name, hues }) => ({ name, far: Math.min(...hues.map(outside)) }))
    .sort((a, b) => a.far - b.far);
  return nearest?.name ?? "";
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

/**
 * Exchanges one color at a time for the one farthest from all others, the closest first, until none gets farther. The set
 * stays balanced, and the first `kept` colors stay.
 */
export function improved(paints: readonly FundPaint[], look: Look = LOOK, kept = 0): readonly FundPaint[] {
  return exchanged(paints, choiceFor(paints.length, look), kept);
}
function exchanged(paints: readonly FundPaint[], choice: Choice, kept: number): readonly FundPaint[] {
  const members = paints.map((paint) => memberOf(paint, choice));
  for (;;) {
    const others = (index: number): readonly Member[] => members.filter((_, at) => at !== index);
    const closest = members
      .map(({ paint }, index) => ({ index, far: nearestOf(paint, others(index)) }))
      .slice(kept)
      .sort((a, b) => a.far - b.far || a.index - b.index);
    let change: { readonly index: number; readonly paint: FundPaint } | null = null;
    for (const { index, far } of closest) {
      const paint = farthest(others(index), choice);
      if (nearestOf(paint, others(index)) <= far + 1e-6) continue;
      change = { index, paint };
      break;
    }
    if (change === null) return members.map(({ paint }) => paint);
    members[change.index] = memberOf(change.paint, choice);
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

/**
 * The owner's eight that a set of eight can keep: the first of each family, unless it is too dark, too pale or too loud
 * for the look. The others are chosen again.
 */
export function keptOf(count: number, look: Look = LOOK): readonly FundPaint[] {
  if (count !== CHOSEN.length) return [];
  const taken = new Set<string>();
  return CHOSEN.filter((paint) => {
    const name = familyOf(paint, look);
    const family = familiesOf(count, look).find((other) => other.name === name);
    const [lightness, chroma] = oklch(paint.light);
    if (family === undefined || taken.has(name) || !THEMES.every((theme) => allowed(paint[theme], theme))) return false;
    const [least, most] = family.tones.light;
    if (lightness < least || lightness > most + 0.005 || chroma > family.chroma[1] + 0.005) return false;
    taken.add(name);
    return true;
  });
}

/** A balanced set of `count` colors with the smallest distance between any two as large as the search can make it. */
export function searched(count: number, look: Look = LOOK, starts = startsFor(count)): readonly FundPaint[] {
  const random = numbers(count);
  const choice = choiceFor(count, look);
  const kept = keptOf(count, look);
  const names = kept.map((paint) => familyOf(paint, look));
  const pick = <T>(from: readonly T[]): T | undefined => from[Math.floor(random() * from.length)];
  /** Families for the other colors, drawn until the set is balanced. */
  const drawn = (): readonly string[] => {
    for (;;) {
      const families = [...names];
      if (count >= FAMILY_NAMES.length) families.push(...FAMILY_NAMES.filter((name) => !names.includes(name)));
      const bag = FAMILY_NAMES.flatMap((name) =>
        Array.from({ length: mostOfOne(count) - families.filter((other) => other === name).length }, () => name),
      );
      while (families.length < count) families.push(...bag.splice(Math.floor(random() * bag.length), 1));
      if (balanced(families, look)) return families.slice(kept.length);
    }
  };
  const colorOf = (name: string): FundPaint => {
    const of = (tone: number, { hexes, starts: from }: Pool): readonly string[] =>
      hexes.slice(from[tone], from[tone + 1]);
    const pairs = choice.tones.flatMap(({ family }, tone) => {
      const [light, dark] = [of(tone, choice.pools.light), of(tone, choice.pools.dark)];
      return family.name === name && light.length > 0 && dark.length > 0 ? [{ light, dark }] : [];
    });
    const pair = pick(pairs);
    if (pair === undefined) throw new Error(`No color of the family ${name} is left.`);
    return { light: pick(pair.light) ?? "", dark: pick(pair.dark) ?? "" };
  };
  let best: { readonly far: number; readonly paints: readonly FundPaint[] } | null = null;
  for (let start = 0; start < starts; start++) {
    const paints = exchanged([...kept, ...drawn().map(colorOf)], choice, kept.length);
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
 * exchanging two of them, or turning a stretch around, can make it, and then the sum of those distances. Two of one family,
 * or a green and a reddish one, count as no distance at all, and two purples of different families as half of it.
 */
export function arranged(paints: readonly FundPaint[], look: Look = LOOK): readonly FundPaint[] {
  const names = paints.map((paint) => familyOf(paint, look));
  const worth = (one: string, other: string): number =>
    one === other || readAsGainAndLoss(one, other) ? 0 : isPurple(one) && isPurple(other) ? 0.5 : 1;
  const table = paints.map((one, row) =>
    paints.map((other, at) => worth(names[row] ?? "", names[at] ?? "") * distance(one, other)),
  );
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

/** The set as it is given out: `count` colors, neighbors far apart and of different families. */
export function fundSet(count: number, look: Look = LOOK): readonly FundPaint[] {
  if (!Number.isInteger(count) || count < 1) throw new Error("Funds are counted from 1.");
  // One fund alone has the first color of the set for three, a lively one of a small set.
  if (count === 1) return fundSet(3, look).slice(0, 1);
  return arranged(searched(count, look), look);
}

/** A set made larger one color at a time, each the farthest from all before it: for more funds than have a set of their own. */
export function continued(paints: readonly FundPaint[], count: number, look: Look = LOOK): readonly FundPaint[] {
  const choice = choiceFor(count, look);
  const members = paints.map((paint) => memberOf(paint, choice));
  while (members.length < count) members.push(memberOf(farthest(members, choice), choice));
  return members.map(({ paint }) => paint);
}
