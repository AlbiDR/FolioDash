import { useEffect } from "preact/hooks";
import { endBy, timingFrom } from "../motion/animate";
import { prefersReducedMotion } from "../motion/reduced-motion";

/** Marks a disclosure that is still open while it goes shut (rows.css, control-feedback.css). */
const CLOSING = "data-closing";
/** Content of a summary that acts by itself, so a click on it does not toggle the disclosure. */
const OWN_ACTION = "a, button, input, select, textarea, label";

/** The parts of what a row holds come in one after another: when the first starts and is there, as parts of the whole way,
 * and how much later the next one is. The last ones share the end of the way. */
const FIRST_PART = { from: 0.1, to: 0.55 };
const NEXT_PART = { from: 0.12, to: 0.15 };
const LAST_STEP = 3;

interface Unfolding {
  readonly motions: readonly Animation[];
  /** Whether the row is on its way open. A press turns it round. */
  opening: boolean;
  callOff: () => void;
}
const running = new WeakMap<HTMLDetailsElement, Unfolding>();

/** Whether a row inside `box` is on its way, so that the height of the box is not at rest. */
export function unfoldsIn(box: Element): boolean {
  return [...box.querySelectorAll("details")].some((details) => running.has(details));
}

/** The height the row is laid out at. The box as drawn is no use: a pressed row is drawn smaller. */
const heightOf = (details: HTMLDetailsElement): number => parseFloat(getComputedStyle(details).height);

/** One part of the content: it waits, then comes down into its place as it appears. */
function arrivalOf(index: number, rise: string, easing: string): Keyframe[] {
  const step = Math.min(index, LAST_STEP);
  const away = { opacity: 0, translate: `0px ${rise}` };
  const there = { opacity: 1, translate: "0px 0px" };
  return [
    { ...away, offset: 0 },
    { ...away, offset: FIRST_PART.from + step * NEXT_PART.from, easing },
    { ...there, offset: Math.min(1, FIRST_PART.to + step * NEXT_PART.to) },
    { ...there, offset: 1 },
  ];
}

function settle(details: HTMLDetailsElement, unfolding: Unfolding): void {
  running.delete(details);
  unfolding.callOff();
  // Closed first and the motions taken off after, so the open height never shows for a frame.
  if (!unfolding.opening) details.open = false;
  details.removeAttribute(CLOSING);
  for (const motion of unfolding.motions) motion.cancel();
}

/** Sends the row to its other state from the place it is drawn at. The way back is the same way, in less time. */
function head(details: HTMLDetailsElement, unfolding: Unfolding, opening: boolean): void {
  const style = getComputedStyle(details);
  const time = timingFrom(style, "--time-page").duration;
  const back = timingFrom(style, "--time-unfold-back").duration;
  unfolding.opening = opening;
  details.toggleAttribute(CLOSING, !opening);
  for (const motion of unfolding.motions) motion.playbackRate = opening ? 1 : -time / Math.max(1, back);
  unfolding.callOff();
  const [height] = unfolding.motions;
  if (height !== undefined) unfolding.callOff = endBy(height, time);
}

/**
 * Starts a row that is at rest. One timeline runs from closed to open: the row's own height, so what is below it moves by
 * real layout, and each part of its content. Going shut plays the same timeline back, so a press at any moment only turns
 * it round. The row is open for as long as it moves, because a closed disclosure's content is given no room.
 */
function start(details: HTMLDetailsElement, summary: Element, drawn?: number): void {
  const opening = !details.open;
  details.open = false;
  const closed = heightOf(details);
  details.open = true;
  const open = opening || drawn === undefined ? heightOf(details) : drawn;
  const style = getComputedStyle(details);
  const timing = { ...timingFrom(style, "--time-page", "--ease-morph"), fill: "both" } as const;
  const rise = style.getPropertyValue("--motion-unfold-rise").trim();
  const arrive = style.getPropertyValue("--ease-arrive").trim();
  const height = details.animate(
    // style-allow layout-motion: one row's own height, so that what stands below it moves by real layout
    [
      { height: `${String(closed)}px`, overflow: "clip" },
      { height: `${String(open)}px`, overflow: "clip" },
    ],
    timing,
  );
  const parts = [...details.children]
    .filter((child) => child !== summary)
    .map((child, index) => child.animate(arrivalOf(index, rise, arrive), timing));
  const unfolding: Unfolding = { motions: [height, ...parts], opening, callOff: () => undefined };
  if (!opening) for (const motion of unfolding.motions) motion.currentTime = timing.duration;
  running.set(details, unfolding);
  head(details, unfolding, opening);
  height.finished.then(
    () => {
      settle(details, unfolding);
    },
    () => undefined, // taken off by a row that has settled
  );
}

/**
 * Opens or shuts a row without a press, as when an answer closes its row and the next one opens, by the same motion. `drawn` is
 * the height it was drawn at before what it holds changed, so a row that shuts starts from there.
 */
export function unfoldTo(details: HTMLDetailsElement, opening: boolean, drawn?: number): void {
  const unfolding = running.get(details);
  if (unfolding === undefined ? details.open === opening : unfolding.opening === opening) return;
  const summary = details.querySelector(":scope > summary");
  if (summary === null || prefersReducedMotion() || details.getClientRects().length === 0) {
    if (unfolding !== undefined) settle(details, unfolding);
    details.open = opening;
  } else if (unfolding === undefined) start(details, summary, drawn);
  else head(details, unfolding, opening);
}

/**
 * Unfold: a row grows to hold what it opens and goes back as it came, in every engine by the same motion of its own height
 * (the approved motion language, 450 ms open and 340 ms back). A second press on the way turns it round from where it is
 * drawn. Reduced motion opens and closes at once, and so does a disclosure that opens without a press (a search in the
 * page, a link to what it holds).
 */
export function useUnfold(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const summary = event.target.closest("summary");
      if (summary === null || event.target.closest(OWN_ACTION)?.closest("summary") === summary) return;
      const details = summary.parentElement;
      if (!(details instanceof HTMLDetailsElement) || details.querySelector(":scope > summary") !== summary) return;
      const unfolding = running.get(details);
      if (prefersReducedMotion()) {
        // Native and at once. A motion from before reduced motion was turned on ends where it was going first.
        if (unfolding !== undefined) settle(details, unfolding);
        return;
      }
      event.preventDefault();
      if (unfolding === undefined) start(details, summary);
      else head(details, unfolding, !unfolding.opening);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
    };
  }, []);
}
