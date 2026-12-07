/**
 * A layout morph's parts drawn bare (layout-morph.ts): while each part's clip draws its surface, the part itself draws
 * only its content, and gets its surface back the moment the morph ends.
 */

/** The parts whose surface is drawn by their clip, and what holds it away from them. */
const stripped = new Map<HTMLElement, Animation>();

/** Nothing of a surface: its background, edge, shadow and glass. Held on the part for the whole morph. */
const BARE: Keyframe = {
  backgroundColor: "transparent",
  backgroundImage: "none",
  borderColor: "transparent",
  boxShadow: "none",
  backdropFilter: "none",
};

/**
 * Takes each part's surface away while its clip draws it, so the part itself, live and in its picture, draws only its
 * content. It is held by a paused animation rather than a style: a value an animation sets never starts the part's own
 * colour transitions, going or coming back, so the surface is never seen fading out under the clip's copy or fading
 * back in after the morph. WebKit, given a style instead, faded it back in from nothing.
 */
export function strip(parts: readonly HTMLElement[]): void {
  for (const part of parts) {
    if (stripped.has(part) || typeof part.animate !== "function") continue;
    const hold = part.animate([BARE, BARE], { duration: 1, fill: "both" });
    hold.pause();
    stripped.set(part, hold);
  }
}

/** Gives every stripped part its surface back as it was, at once. */
export function restore(): void {
  for (const hold of stripped.values()) hold.cancel();
  stripped.clear();
}

/**
 * Ends `transition` the moment its last animation ends, and gives each part its surface back in the same step. Left to
 * end by itself, the transition ends in the next frame's rendering and only then settles its promise: WebKit paints
 * that frame first, the parts bare with no picture over them, and the whole page flashed as the morph ended. Its last
 * frame is already drawn, so ending it here changes nothing seen. `current` says whether the transition is still the
 * one being drawn.
 */
export function restoreAtEnd(transition: ViewTransition, current: () => boolean): void {
  const drawn = document
    .getAnimations()
    .filter((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition"));
  void Promise.all(drawn.map(async (animation) => animation.finished)).then(
    () => {
      if (!current()) return;
      restore();
      transition.skipTransition();
    },
    () => undefined,
  );
}
