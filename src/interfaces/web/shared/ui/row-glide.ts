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

/**
 * Whether a glide is past its end by the clock, though no frame has said so yet. Safari then reads it as if it had just
 * begun, and the row would start its next way where the last one started.
 */
function arrived(glide: Animation | undefined, duration: number): boolean {
  return typeof glide?.startTime === "number" && performance.now() >= glide.startTime + duration;
}

export interface RowGlideOptions {
  /** A state that changes what the rows say and never where they stand, such as hidden amounts. A render that changes only
   * this reads no row: reading one that is out of sight makes the browser lay it out. */
  readonly saysOnly?: boolean;
  /** The duration and the easing, for rows that change together with parts on another clock. */
  readonly clock?: readonly [duration: string, easing: string];
  /** What the rows that are leaving match. They are taken out of the layout and stay where they stood while they fade, so
   * the place every other row goes to is known at once, and a change of mind turns round there. */
  readonly leaving?: string;
  /** How many columns the rows stand in. While it stays the same, only the change itself moves them, so with `leaving`
   * they start from where they stand on the page then, also when the page was resized since it was last drawn. When it
   * changes they start from where they stood once the last resize was over. */
  readonly columns?: number;
}

/** What takes a row that leaves out of the layout. */
const LIFTED = ["position", "top", "left", "width", "height"] as const;

/** Where a row stands in its list when nothing moves it, and its size there. */
interface Place {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

export interface RowGlide {
  /** Reads where the rows stand now, before a change that lets some of them leave. `atRest` when nothing has moved them
   * for this change yet: where they stand is then also where the ones that stay start from. */
  look(atRest?: boolean): void;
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
  { clock, leaving }: RowGlideOptions = {},
): RowGlide {
  const resting = new WeakMap<Element, Place>();
  /** Where the rows stood just before a change: only a row that leaves needs it, and a width that has changed the columns
   * has moved the others already. */
  let stood = new WeakMap<Element, Place>();
  const lifted = new WeakSet<Element>();
  const glides = new WeakMap<Element, Animation>();
  const settle = createSettle<null>();
  // What moves a row off its place now, a glide or its arrival, is not part of the place. It is read after the box: in
  // Chromium a row just drawn has no arrival in its style until the page is laid out, and the box had it already.
  const measure = (row: HTMLElement, rootBox: DOMRect, scale: number): { box: DOMRect; place: Place | null } => {
    const box = row.getBoundingClientRect();
    if (box.height === 0) return { box, place: null };
    const drawn = getComputedStyle(row);
    const own = matrixValue(drawn.transform, 0, 1);
    const arriving = arrivalShift(drawn.translate);
    const place = {
      top:
        restingPlace({ start: box.top, size: box.height, scale: own }, { start: rootBox.top, scale }) -
        translationY(drawn.transform) -
        arriving.y,
      left:
        restingPlace({ start: box.left, size: box.width, scale: own }, { start: rootBox.left, scale }) -
        translationX(drawn.transform) -
        arriving.x,
      width: box.width / own / scale,
      height: box.height / own / scale,
    };
    return { box, place };
  };
  /** Takes the rows that leave out of the layout, each at the place it had, and puts back one that stays after all. */
  const lift = (rows: readonly HTMLElement[], selector: string, node: HTMLElement): void => {
    const leavers: { readonly row: HTMLElement; readonly at: Place }[] = [];
    for (const row of rows) {
      const goes = row.matches(selector);
      const at = stood.get(row);
      if (goes && at !== undefined) {
        leavers.push({ row, at });
        lifted.add(row);
        resting.set(row, at);
        row.style.position = "absolute";
        row.style.top = "0";
        row.style.left = "0";
        row.style.width = `${String(at.width)}px`;
        row.style.height = `${String(at.height)}px`;
      } else if (!goes && lifted.delete(row)) for (const property of LIFTED) row.style.removeProperty(property);
    }
    if (leavers.length === 0) return;
    // Written, read, then written again, each for all of them, so the page is laid out twice and not once per row.
    const rootBox = node.getBoundingClientRect();
    const scale = drawnScale(rootBox.width, node.offsetWidth);
    const starts = leavers.map(({ row }) => measure(row, rootBox, scale).place);
    leavers.forEach(({ row, at }, index) => {
      const start = starts[index];
      if (start == null) return;
      row.style.top = `${String(at.top - start.top)}px`;
      row.style.left = `${String(at.left - start.left)}px`;
    });
  };
  return {
    look(atRest = false) {
      const node = root();
      if (node === null) return;
      const rootBox = node.getBoundingClientRect();
      const scale = drawnScale(rootBox.width, node.offsetWidth);
      stood = new WeakMap();
      for (const row of node.querySelectorAll<HTMLElement>(rowSelector)) {
        const { place } = measure(row, rootBox, scale);
        if (place === null) continue;
        stood.set(row, place);
        if (atRest) resting.set(row, place);
      }
    },
    settle(orderKey) {
      const { changed } = settle(null, orderKey);
      const node = root();
      if (node === null) return;
      const timing = timingFrom(getComputedStyle(node), ...(clock ?? []));
      // Measure within the card: its arrival motion, page scroll or a notice above it must not become a row glide.
      const rootBox = node.getBoundingClientRect();
      const scale = drawnScale(rootBox.width, node.offsetWidth);
      // Everything is read before anything moves: one write between two reads makes the browser lay the page out again, once
      // for every row of the list. A glide still running is part of what a row shows now, so that is read first and the
      // glides are retired together.
      const rows = [...node.querySelectorAll<HTMLElement>(rowSelector)];
      const carried = rows.map((row) => {
        if (!changed || arrived(glides.get(row), timing.duration)) return [0, 0] as const;
        const { transform } = getComputedStyle(row);
        return [translationX(transform), translationY(transform)] as const;
      });
      if (changed) for (const row of rows) motion.stop(row);
      if (changed && leaving !== undefined) lift(rows, leaving, node);
      const moves: { readonly row: HTMLElement; readonly x: number; readonly y: number }[] = [];
      rows.forEach((row, index) => {
        const { box, place } = measure(row, rootBox, scale);
        const previous = resting.get(row);
        if (place === null) {
          resting.delete(row);
          return;
        }
        resting.set(row, place);
        if (!changed || previous === undefined) return;
        const [carriedX, carriedY] = carried[index] ?? [0, 0];
        const y = glideDistance(previous.top, carriedY, place.top);
        const x = glideDistance(previous.left, carriedX, place.left);
        if (y === 0 && x === 0) return;
        if (upTo !== Infinity && Math.abs(y) > upTo * window.innerHeight) return;
        // A row that is out of sight at both ends of its way is simply there.
        const [from, to] = [Math.min(box.top, box.top + y), Math.max(box.bottom, box.bottom + y)];
        if (to < 0 || from > window.innerHeight) return;
        moves.push({ row, x, y });
      });
      for (const { row, x, y } of moves) {
        const glide = motion.play(
          row,
          [{ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` }, { transform: "translate(0px, 0px)" }],
          timing,
        );
        if (glide !== null) glides.set(row, glide);
      }
    },
  };
}
