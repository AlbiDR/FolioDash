// What a set of fund colors is made of: the families a color can belong to, how many of each a set may hold, and how light
// and how lively its colors are. fund-palette.ts then chooses the colors of these families that are farthest apart.

export type Theme = "light" | "dark";
export type Range = readonly [number, number];
export type Look = "lively" | "calm" | "deep";

/** The look the app has. Change it and run `npm run docs:fund-colors` for another. */
export const LOOK: Look = "lively";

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
/** So a smaller set than this has green or reddish funds, never both. In a larger one they are never side by side. */
const BOTH_FROM = 11;

const CHROMA: Readonly<Record<Look, Readonly<Record<FamilyName, Range>>>> = {
  lively: {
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
  },
  calm: {
    yellow: [0.065, 0.1],
    orange: [0.065, 0.1],
    clay: [0.055, 0.09],
    wine: [0.05, 0.08],
    green: [0.055, 0.1],
    teal: [0.045, 0.08],
    sky: [0.055, 0.09],
    indigo: [0.07, 0.11],
    violet: [0.07, 0.11],
    magenta: [0.07, 0.11],
    neutral: [0.022, 0.035],
  },
  deep: {
    yellow: [0.09, 0.14],
    orange: [0.09, 0.16],
    clay: [0.07, 0.13],
    wine: [0.07, 0.12],
    green: [0.08, 0.13],
    teal: [0.06, 0.12],
    sky: [0.08, 0.14],
    indigo: [0.12, 0.2],
    violet: [0.12, 0.2],
    magenta: [0.12, 0.2],
    neutral: [0.03, 0.05],
  },
};

const TONES: Readonly<Record<Look, Readonly<Record<Theme, Range>>>> = {
  lively: { light: [0.44, 0.66], dark: [0.62, 0.86] },
  calm: { light: [0.46, 0.66], dark: [0.64, 0.86] },
  deep: { light: [0.36, 0.56], dark: [0.58, 0.77] },
};
/** How light the colors of a set are: middle tones for few funds, and more room where many need it. */
function tones(count: number, look: Look): Readonly<Record<Theme, Range>> {
  const room = count <= 8 ? 0 : count <= 12 ? 0.03 : 0.06;
  const { light, dark } = TONES[look];
  return { light: [light[0] - room, light[1]], dark: [dark[0] - room, dark[1] + room / 2] };
}
/** Below this much chroma a color is one of the neutrals. */
export const quietBelow = (look: Look): number => (look === "calm" ? 0.04 : 0.055);

/** The families a set of `count` colors can be made of. */
export function familiesOf(count: number, look: Look): readonly Family[] {
  const { light, dark } = tones(count, look);
  // In light a dark yellow or green reads as khaki and a pale teal is lost on the card; in dark a yellow is only one when it is pale.
  const own: Partial<Readonly<Record<FamilyName, Readonly<Record<Theme, Range>>>>> = {
    yellow: { light: [look === "deep" ? 0.5 : 0.56, 0.66], dark: [look === "deep" ? 0.74 : 0.8, 0.9] },
    green: { light: [Math.max(look === "deep" ? 0.4 : 0.46, light[0]), light[1]], dark },
    neutral: { light: [Math.max(0.4, light[0]), 0.56], dark: [0.62, look === "deep" ? 0.76 : 0.84] },
  };
  return (Object.keys(HUES) as FamilyName[]).map((name) => ({
    name,
    hues: HUES[name],
    chroma: CHROMA[look][name],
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

/** The browns and reds: more than two of them make a small set look muddy. */
const WARM: readonly string[] = ["orange", "clay", "wine"];
const mostWarm = (count: number): number => (count <= 8 ? Math.max(1, Math.round(count / 4)) : count);

/** A smaller set than this is lively: it has no neutral. */
const NEUTRAL_FROM = 7;

/**
 * Whether a set of colors of these families keeps every rule above. The lively look also takes its seventh and eighth color
 * from the greens, not from the reds, which with a neutral looked brown.
 */
export function balanced(names: readonly string[], look: Look): boolean {
  const count = names.length;
  const of = (name: string): number => names.filter((other) => other === name).length;
  const used = new Set(names);
  return (
    FAMILY_NAMES.every((name) => of(name) <= mostOfOne(count)) &&
    names.filter(isPurple).length <= mostPurple(count) &&
    names.filter((name) => WARM.includes(name)).length <= mostWarm(count) &&
    (count < FAMILY_NAMES.length || used.size === FAMILY_NAMES.length) &&
    (count >= NEUTRAL_FROM || !used.has("neutral")) &&
    (look !== "lively" || count < 7 || count > 8 || !REDDISH.some((name) => used.has(name))) &&
    (count >= BOTH_FROM || !used.has("green") || !REDDISH.some((name) => used.has(name)))
  );
}
