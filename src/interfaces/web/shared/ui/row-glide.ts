import { createMotion, type Motion, timingFrom } from "../motion/animate";
import { createSettle } from "../motion/settle";

/** Movements under half a pixel are not drawn, so rounding never starts a glide. */
const MIN_DISTANCE = 0.5;

/**
 * The vertical distance a row must travel to appear where it was drawn. Its
 * visual start is its last resting position plus any glide still running; the
 * glide begins there and ends at its new position. Zero means nothing moves.
 */
export function glideDistance(previousTop: number, carriedOffset: number, nowTop: number): number {
  const distance = previousTop + carriedOffset - nowTop;
  return Math.abs(distance) < MIN_DISTANCE ? 0 : distance;
}

/** One value of the matrix a computed CSS transform is given as, or `none` when it has no such value. */
function matrixValue(transform: string, index: 0 | 4 | 5, none: number): number {
  const match = /^matrix\(([^)]*)\)$/u.exec(transform.trim());
  if (match === null) return none;
  const value = Number.parseFloat((match[1] ?? "").split(",")[index] ?? "");
  return Number.isFinite(value) ? value : none;
}

/**
 * Where a side of a row rests inside its list, when the list, the row or both are drawn smaller for a moment (a screen
 * arriving grows from 97%). A row shrinks around its own middle, so half of what it lacks is taken off.
 */
export function restingPlace(
  row: { readonly start: number; readonly size: number; readonly scale: number },
  list: { readonly start: number; readonly scale: number },
): number {
  const lacking = row.scale > 0 ? row.size / row.scale - row.size : 0;
  return (row.start - list.start - lacking / 2) / list.scale;
}

/** How much smaller an element is drawn than it is laid out. A layout width is in whole pixels, so less than 0.5% is none. */
function drawnScale(drawn: number, laidOut: number): number {
  const scale = laidOut > 0 && drawn > 0 ? drawn / laidOut : 1;
  return Math.abs(scale - 1) < 0.005 ? 1 : scale;
}

/** The vertical translation a computed CSS transform carries, or zero when it carries none. */
export function translationY(transform: string): number {
  return matrixValue(transform, 5, 0);
}

/** The horizontal translation a computed CSS transform carries, or zero when it carries none. */
export function translationX(transform: string): number {
  return matrixValue(transform, 4, 0);
}

/**
 * How far a computed `translate` moves an element, along both axes. An arrival moves a row with it, beside the
 * `transform` of a glide: it is on its way to its place then, and the place is what counts.
 */
export function arrivalShift(translate: string): { readonly x: number; readonly y: number } {
  const [x = Number.NaN, y = 0] = translate.split(" ").map((part) => Number.parseFloat(part));
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : { x: 0, y: 0 };
}

export interface RowGlide {
  /** Call after every render with the order the rows are shown in. A change in that order glides the rows that moved. */
  settle(orderKey: string): void;
}

/**
 * Glides rows to their new places when the order they are shown in changes, or when the width puts them in another
 * column. A row moves along both axes by the distance it was drawn from; a list in one column never moves sideways.
 * Each row keeps its element, so it leaves from where it is drawn (including a
 * glide still running) and arrives where it now sits. Every row shares one
 * duration and none waits for another. Only position moves: a row's text and
 * figures stay as they are. Reduced motion, rows without the Web Animations API
 * and rows that are not drawn take their place at once.
 *
 * The resting position is recorded on every settle, not only when the order
 * changes, so an unrelated render cannot make a later re-sort glide a distance
 * the rows never moved.
 */
export function createRowGlide(
  root: () => HTMLElement | null,
  rowSelector: string,
  motion: Motion = createMotion(),
  upTo = Infinity,
): RowGlide {
  const restingTops = new WeakMap<Element, number>();
  const restingLefts = new WeakMap<Element, number>();
  const settle = createSettle<null>();
  return {
    settle(orderKey) {
      const { changed } = settle(null, orderKey);
      const node = root();
      if (node === null) return;
      const timing = timingFrom(getComputedStyle(node));
      // Measure within the card: its arrival motion, page scroll or a notice above it must not become a row glide.
      const rootBox = node.getBoundingClientRect();
      const scale = drawnScale(rootBox.width, node.offsetWidth);
      for (const row of node.querySelectorAll<HTMLElement>(rowSelector)) {
        // A glide still running is part of what the row shows now: read it first, then retire it when the order changed.
        const { transform } = getComputedStyle(row);
        const carried = translationY(transform);
        const carriedX = translationX(transform);
        if (changed) motion.stop(row);
        const box = row.getBoundingClientRect();
        if (box.height === 0) {
          restingTops.delete(row);
          restingLefts.delete(row);
          continue;
        }
        // What moves the row off its place now, a glide or its arrival, is not part of the place. It is read after the box:
        // in Chromium a row just drawn has no arrival in its style until the page is laid out, and the box had it already.
        const drawn = getComputedStyle(row);
        const own = matrixValue(drawn.transform, 0, 1);
        const arriving = arrivalShift(drawn.translate);
        const top =
          restingPlace({ start: box.top, size: box.height, scale: own }, { start: rootBox.top, scale }) -
          translationY(drawn.transform) -
          arriving.y;
        const left =
          restingPlace({ start: box.left, size: box.width, scale: own }, { start: rootBox.left, scale }) -
          translationX(drawn.transform) -
          arriving.x;
        const previous = restingTops.get(row);
        const previousLeft = restingLefts.get(row);
        restingTops.set(row, top);
        restingLefts.set(row, left);
        if (!changed || previous === undefined) continue;
        const distance = glideDistance(previous, carried, top);
        const sideways = previousLeft === undefined ? 0 : glideDistance(previousLeft, carriedX, left);
        if (distance === 0 && sideways === 0) continue;
        if (upTo !== Infinity && Math.abs(distance) > upTo * window.innerHeight) continue;
        motion.play(
          row,
          [
            { transform: `translate(${sideways.toFixed(2)}px, ${distance.toFixed(2)}px)` },
            { transform: "translate(0px, 0px)" },
          ],
          timing,
        );
      }
    },
  };
}
