// What a set of fund colors is made of: the families a color can belong to, how many of each a set may hold, and how light
// and how lively its colors are. fund-palette.ts then chooses the colors of these families that are farthest apart.

export type Theme = "light" | "dark";
export type Range = readonly [number, number];
type FamilyName =
  "yellow" | "orange" | "clay" | "wine" | "green" | "teal" | "sky" | "indigo" | "violet" | "magenta" | "neutral";

/** One stretch of hues, in OKLCH degrees, with how much chroma its colors have. */
export interface Family {
  readonly name: FamilyName;
  readonly hues: readonly Range[];
  readonly chroma: Range;
  /** How light its colors are, in each theme. */
  readonly tones: Readonly<Record<Theme, Range>>;
}

const HUES: Readonly<Record<FamilyName, readonly Range[]>> = {
  yellow: [[78, 96]],
  orange: [[54, 70]],
  clay: [[32, 46]],
  wine: [[0, 16]],
  green: [[108, 134]],
  teal: [[190, 218]],
  sky: [[228, 248]],
  indigo: [[274, 286]],
  violet: [[294, 308]],
  magenta: [[318, 338]],
  // Slate, taupe and sand: quiet, but never as gray as a sold fund.
  neutral: [
    [236, 256],
    [44, 80],
  ],
};
/** From this hue on a color reads as purple or pink. */
const PURPLE_FROM = 270;
export const isPurple = (name: string): boolean =>
  Object.entries(HUES).some(([family, hues]) => family === name && hues.every(([from]) => from >= PURPLE_FROM));

/** The families that could be read as a loss beside a green one, however far each is from the colors of the figures. */
const REDDISH: readonly string[] = ["clay", "wine"];
export const readAsGainAndLoss = (one: string, other: string): boolean =>
  (one === "green" && REDDISH.includes(other)) || (other === "green" && REDDISH.includes(one));

const CHROMA: Readonly<Record<FamilyName, Range>> = {
  yellow: [0.09, 0.16],
  orange: [0.11, 0.17],
  clay: [0.08, 0.13],
  wine: [0.07, 0.12],
  green: [0.08, 0.15],
  teal: [0.07, 0.13],
  sky: [0.09, 0.15],
  indigo: [0.13, 0.2],
  violet: [0.13, 0.2],
  magenta: [0.12, 0.2],
  neutral: [0.03, 0.05],
};
/** Below this much chroma a color is one of the neutrals. */
export const QUIET_BELOW = 0.055;

/**
 * How far the colors of a set may go beyond the lively middle tones, by its number of funds. The families of a small
 * set are fixed, so this is all that can move them apart: each is about the least that keeps its closest pair clear.
 */
const ROOM: Readonly<Record<number, number>> = { 2: 0, 3: 0.07, 4: 0.04, 5: 0.04, 6: 0.05 };
/** How light the colors of a set are, in OKLCH. */
function tones(count: number): Readonly<Record<Theme, Range>> {
  const room = ROOM[count] ?? (count <= 12 ? 0.03 : 0.06);
  return { light: [0.44 - room, 0.66], dark: [0.62 - room, 0.86 + room / 2] };
}

/** The families a set of `count` colors can be made of. */
export function familiesOf(count: number): readonly Family[] {
  const { light, dark } = tones(count);
  // In light a dark yellow or green reads as khaki; in dark a yellow is only one when it is pale.
  const own: Partial<Readonly<Record<FamilyName, Readonly<Record<Theme, Range>>>>> = {
    yellow: { light: [0.56, 0.66], dark: [0.8, 0.9] },
    green: { light: [Math.max(0.46, light[0]), light[1]], dark },
    neutral: { light: [Math.max(0.4, light[0]), 0.56], dark: [0.62, 0.84] },
  };
  return (Object.keys(HUES) as FamilyName[]).map((name) => ({
    name,
    hues: HUES[name],
    chroma: CHROMA[name],
    tones: own[name] ?? { light, dark },
  }));
}
export const FAMILY_NAMES: readonly string[] = Object.keys(HUES);

/** At most this many of `count` colors are purple or pink: a third of a small set, a quarter of a larger one. */
export const mostPurple = (count: number): number => Math.max(1, Math.round(count / (count < 8 ? 3 : 4)));

/** At most this many of `count` colors are of one family: one, until every family is in the set. */
export function mostOfOne(count: number): number {
  const others = FAMILY_NAMES.filter((name) => !isPurple(name)).length;
  return Math.max(Math.ceil(count / FAMILY_NAMES.length), Math.ceil((count - mostPurple(count)) / others));
}

/**
 * The families of each small set, by its number of funds. They are those of the look the
 * owner liked for its variation (2026-12-26). None has a green beside its reds, and a neutral comes only from eight on. A larger set has
 * every family.
 */
const SELECTION: Readonly<Record<number, readonly FamilyName[]>> = {
  2: ["yellow", "indigo"],
  3: ["yellow", "clay", "violet"],
  4: ["yellow", "clay", "teal", "indigo"],
  5: ["yellow", "clay", "teal", "violet", "magenta"],
  6: ["yellow", "orange", "wine", "teal", "indigo", "violet"],
  7: ["yellow", "orange", "clay", "teal", "sky", "violet", "magenta"],
  8: ["yellow", "orange", "clay", "teal", "sky", "violet", "magenta", "neutral"],
  9: ["yellow", "orange", "clay", "wine", "teal", "sky", "indigo", "violet", "neutral"],
  10: ["yellow", "orange", "clay", "wine", "teal", "sky", "indigo", "violet", "magenta", "neutral"],
};
/** The families every set of `count` colors has. */
export const familiesIn = (count: number): readonly string[] => SELECTION[count] ?? FAMILY_NAMES;

/** Whether a set of colors of these families keeps every rule above. */
export function balanced(names: readonly string[]): boolean {
  const count = names.length;
  return (
    familiesIn(count).every((name) => names.includes(name)) &&
    names.filter(isPurple).length <= mostPurple(count) &&
    FAMILY_NAMES.every((name) => names.filter((other) => other === name).length <= mostOfOne(count))
  );
}
