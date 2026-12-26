/** Where a part is drawn while it moves: how far beside its place, in pixels, and how solid. */
export interface Drawn {
  readonly x: number;
  readonly opacity: number;
}

/** What a part on the page says after the step, and what decides how it may move. */
export interface PartNow {
  readonly says: string;
  /** A date picker, whose words the browser draws. */
  readonly picker: boolean;
  readonly typing: boolean;
  /** It stands in a block that is arriving by itself. */
  readonly inArrival: boolean;
}

export interface StepPlan<Copy> {
  /** `back` is the picture that was leaving with the same words: the part goes on from where that is drawn. */
  readonly arrivals: readonly { readonly key: string; readonly back: Copy | null }[];
  readonly pickers: readonly string[];
  readonly departures: readonly string[];
}

/** How far along its way the old part is gone, and from where the new one is seen: two figures are never read at once. */
const GONE = 0.55;
const SEEN = 0.3;

/** The way of the step: later comes from the right, earlier from the left. */
export function stepDirection(from: string, to: string): 1 | -1 {
  return to > from ? 1 : -1;
}

/** What a step moves. Only what says something else moves, and a part that is being typed in never does. */
export function planStep<Copy>(
  before: ReadonlyMap<string, { readonly says: string }>,
  now: ReadonlyMap<string, PartNow>,
  leaving: readonly { readonly key: string; readonly says: string; readonly copy: Copy }[],
): StepPlan<Copy> {
  const arrivals: { key: string; back: Copy | null }[] = [];
  const pickers: string[] = [];
  const departures: string[] = [];
  for (const [key, part] of now) {
    const old = before.get(key);
    if (old?.says === part.says) continue;
    // What came with a whole block arrives with that block (presence.tsx).
    if (old === undefined && part.inArrival) continue;
    if (part.picker) {
      if (!part.typing) pickers.push(key);
      continue;
    }
    // Turned round midway, what was leaving comes back.
    const back = leaving.find((copy) => copy.key === key && copy.says === part.says);
    arrivals.push({ key, back: back?.copy ?? null });
  }
  for (const [key, old] of before) {
    const part = now.get(key);
    if (part?.picker !== true && part?.says !== old.says) departures.push(key);
  }
  return { arrivals, pickers, departures };
}

/** The way in, from where the part is drawn. A part that starts unseen stays so until the old one can no longer be read. */
export function arrivalFrames(from: Drawn): Keyframe[] {
  const unseen = from.opacity === 0 ? [{ opacity: 0, offset: SEEN }] : [];
  return [{ translate: `${String(from.x)}px 0`, opacity: from.opacity }, ...unseen, { translate: "0 0", opacity: 1 }];
}

/** A date picker's box stands still, so its words only fade, on the same clock: the new ones in, a picture of the old out. */
export const PICKER_IN: Keyframe[] = [{ color: "transparent" }, { color: "transparent", offset: SEEN }, {}];
export const PICKER_OUT: Keyframe[] = [{ opacity: 1 }, { opacity: 0, offset: GONE }, { opacity: 0 }];

/** The way out, to the side the new part does not come from. */
export function departureFrames(from: Drawn, way: number): Keyframe[] {
  return [
    { translate: `${String(from.x)}px 0`, opacity: from.opacity },
    { opacity: 0, offset: GONE },
    { translate: `${String(-way)}px 0`, opacity: 0 },
  ];
}
