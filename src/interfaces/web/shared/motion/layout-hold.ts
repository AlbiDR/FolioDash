/**
 * A short, announced stretch in which the page's width is glided by CSS (the sidebar opening or closing). Anything that
 * measures its own width, such as a chart, holds its drawing while the hold lasts and measures once when it ends,
 * instead of redrawing at a different width on every frame. Reduced motion never holds: the width changes at once.
 */
type Listener = (holding: boolean) => void;

const listeners = new Set<Listener>();
let holding = false;
let release: ReturnType<typeof setTimeout> | null = null;

/** Starts, or extends, a hold of `milliseconds`. The length is a safety limit; the movement ending ends it sooner. A zero length is no hold. */
export function holdLayout(milliseconds: number): void {
  if (milliseconds <= 0) return;
  if (release !== null) clearTimeout(release);
  if (!holding) {
    holding = true;
    listeners.forEach((listener) => {
      listener(true);
    });
  }
  release = setTimeout(endLayoutHold, milliseconds);
}

/** Ends a hold now, for when the movement reports it has arrived before the safety timer runs out. */
export function endLayoutHold(): void {
  if (release !== null) clearTimeout(release);
  release = null;
  if (!holding) return;
  holding = false;
  listeners.forEach((listener) => {
    listener(false);
  });
}

export function isLayoutHeld(): boolean {
  return holding;
}

/** Calls `listener` when a hold starts (true) and ends (false). Returns the way to stop listening. */
export function onLayoutHold(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
