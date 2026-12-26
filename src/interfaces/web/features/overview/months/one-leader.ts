/** How long a region may stand still before a move of the other one makes that one lead. */
const QUIET_MS = 200;

/** Decides which of the regions that scroll as one leads, so that at any moment one moves the others and none moves it back. */
export interface OneLeader {
  /** A hand is on this region: it leads from now on. */
  readonly take: (region: HTMLElement) => void;
  /** Whether a scroll of this region is a move of its own that the others follow. */
  readonly leads: (region: HTMLElement, now: number) => boolean;
  /** Moves a region that follows, and remembers where it was put. */
  readonly put: (region: HTMLElement, left: number) => void;
}

/**
 * A region moved by script tells about that move a frame later. By then the region under the hand has gone on, and
 * following the late report would push it back: the table shakes and does not get anywhere. So a region found where it was
 * put is never followed. A move that no hand announces, such as a drag of the scrollbar in Safari or a jump to found text,
 * leads once the other region is quiet.
 */
export function oneLeader(): OneLeader {
  const places = new Map<HTMLElement, number>();
  let leader: HTMLElement | null = null;
  let moved = Number.NEGATIVE_INFINITY;
  return {
    take: (region) => {
      leader = region;
      places.delete(region);
    },
    leads: (region, now) => {
      const place = places.get(region);
      if (place !== undefined && Math.abs(region.scrollLeft - place) < 1) return false;
      if (region !== leader && now - moved < QUIET_MS) return false;
      leader = region;
      moved = now;
      places.delete(region);
      return true;
    },
    put: (region, left) => {
      if (Math.abs(region.scrollLeft - left) >= 1) region.scrollLeft = left;
      places.set(region, region.scrollLeft);
    },
  };
}
