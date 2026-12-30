/** How far a press moves along the track before it is a slide and no longer a tap. */
const SLIDE_AFTER = 6;
/** How long the finger rests on an option before it is chosen without letting go. */
const REST_MILLISECONDS = 220;

/** Where an option lies along the track. */
export interface OptionEdges {
  readonly left: number;
  readonly right: number;
}

/** The option under `x`, or the closest one where it is beside them all. */
export function nearestOption(options: readonly OptionEdges[], x: number): number {
  const away = options.map(({ left, right }) => Math.max(left - x, x - right, 0));
  return away.indexOf(Math.min(...away));
}

export interface TrackSlide {
  readonly press: (x: number) => void;
  /** Follows the press. True on the move that turns it into a slide, which then holds the pointer. */
  readonly move: (x: number, options: () => readonly OptionEdges[]) => boolean;
  /** Ends the press; `chosen` is false where the browser took it over, which chooses nothing more. */
  readonly end: (chosen: boolean) => void;
}

/**
 * One press on a track of options, from a tap to a slide. `aim` hears each option the finger comes to, and null once the
 * slide is over; `choose` hears the one it rests on or lets go over, never one it only passes.
 */
export function createTrackSlide(on: {
  readonly aim: (option: number | null) => void;
  readonly choose: (option: number) => void;
}): TrackSlide {
  let from: number | null = null;
  let at: number | null = null;
  let rest: ReturnType<typeof setTimeout> | undefined;
  return {
    press: (x) => {
      from = x;
      at = null;
    },
    move: (x, options) => {
      if (from === null || (at === null && Math.abs(x - from) < SLIDE_AFTER)) return false;
      const starts = at === null;
      const option = nearestOption(options(), x);
      if (option === at) return false;
      at = option;
      on.aim(option);
      clearTimeout(rest);
      rest = setTimeout(() => {
        on.choose(option);
      }, REST_MILLISECONDS);
      return starts;
    },
    end: (chosen) => {
      clearTimeout(rest);
      const option = at;
      from = null;
      at = null;
      if (option === null) return;
      if (chosen) on.choose(option);
      on.aim(null);
    },
  };
}
