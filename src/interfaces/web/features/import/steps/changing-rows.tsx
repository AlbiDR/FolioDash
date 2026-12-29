import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { useHeightGlide } from "../../../shared/motion/height-glide";
import { type LeavingRow, useLeavingRows } from "../../../shared/motion/leaving-rows";
import { prefersReducedMotion } from "../../../shared/motion/reduced-motion";
import { departureFrames } from "../../../shared/motion/step/step-plan";
import "../styles/changing-list.css";

/** Where a row is drawn in its list, and how solid. */
interface Place {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly opacity: number;
}

/** The tallest list, in windows, that still moves. */
const FARTHEST = 1.5;
/** From where along its way what comes is seen. */
const SEEN = 0.3;
/** What moves along a line of rows makes way in this part of the time, and what leaves the line fades in it. */
const HALF = 0.55;
const CLOCK = ["--time-notice", "--ease-morph"] as const;

function placesOf(list: HTMLElement, keys: readonly string[]): Map<string, Place> {
  const from = list.getBoundingClientRect();
  return new Map(
    keys.flatMap((key, index) => {
      const row = list.children[index];
      if (row === undefined || row.getClientRects().length === 0) return [];
      const { left, top, width, height } = row.getBoundingClientRect();
      const opacity = Number.parseFloat(getComputedStyle(row).opacity);
      return [[key, { left: left - from.left, top: top - from.top, width, height, opacity }]];
    }),
  );
}

/**
 * The rows to draw, one element each and nothing else in the list, when rows come and go under a person's hand. What
 * leaves fades at its place, out of the way; what stays goes to its new place, and what comes fades in after, while the list
 * takes its new height: all on one clock, so what is below it moves with them. A change of mind goes on from where
 * everything is drawn. The list is the box its rows are placed in (`position: relative`) and packs them at its start.
 */
export function useChangingRows<T>(
  list: RefObject<HTMLElement | null>,
  items: readonly T[],
  keyOf: (item: T) => string,
): readonly LeavingRow<T>[] {
  const { rows } = useLeavingRows(items, keyOf);
  const key = items.map(keyOf).join("\u0000");
  const [state] = useState(() => ({
    motion: createMotion(),
    key,
    drawn: [] as readonly string[],
    before: null as Map<string, Place> | null,
  }));
  // Read while rendering: the page still shows the rows where they were. A list that is hidden shows them nowhere, and
  // then they are simply there.
  if (state.key !== key && list.current !== null && list.current.getClientRects().length > 0 && !prefersReducedMotion())
    state.before = placesOf(list.current, state.drawn);
  useLayoutEffect(() => {
    const { before, motion } = state;
    const node = list.current;
    state.key = key;
    state.drawn = rows.map((row) => keyOf(row.item));
    state.before = null;
    if (node === null) return;
    if (before === null) {
      // Nothing was seen of a row that left meanwhile, so nothing of it is shown.
      for (const [index, row] of rows.entries()) {
        const element = node.children[index];
        if (element instanceof HTMLElement && row.leaving && element.style.position === "")
          element.style.display = "none";
      }
      return;
    }
    const tallest = FARTHEST * window.innerHeight;
    const parts = rows.flatMap((row, index) => {
      const element = node.children[index];
      return element instanceof HTMLElement
        ? [{ element, leaving: row.leaving, was: before.get(keyOf(row.item)) }]
        : [];
    });
    const timing = timingFrom(getComputedStyle(node), ...CLOCK);
    const far = node.scrollHeight > tallest;
    // Written for all of them, then read for all of them, so the page is laid out once.
    for (const { element, leaving, was } of parts) {
      // One that is leaving already goes on.
      if (leaving && element.style.position !== "") continue;
      motion.stop(element);
      element.removeAttribute("style");
      if (!leaving || was === undefined) continue;
      element.style.position = "absolute";
      element.style.left = `${String(was.left)}px`;
      element.style.top = `${String(was.top)}px`;
      element.style.width = `${String(was.width)}px`;
      element.style.height = `${String(was.height)}px`;
      if (far) element.style.visibility = "hidden";
      else motion.play(element, departureFrames({ x: 0, opacity: was.opacity }, 0), { ...timing, fill: "forwards" });
    }
    if (far) return;
    const now = placesOf(node, state.drawn);
    const stays = parts.flatMap(({ element, leaving, was }, index) => {
      const place = now.get(state.drawn[index] ?? "");
      if (leaving || place === undefined || was === undefined) return [];
      const [x, y] = [was.left - place.left, was.top - place.top];
      const same = Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(was.width - place.width) < 0.5;
      return same && was.opacity === 1 ? [] : [{ element, was, place, x, y }];
    });
    // Along one line a row would pass over what leaves or comes beside it. It waits for the one and makes way for the other.
    const inLine = stays.some(({ x }) => Math.abs(x) >= 0.5) && stays.every(({ y }) => Math.abs(y) < 0.5);
    const leaves = parts.some((part) => part.leaving);
    const comes = parts.some((part) => !part.leaving && part.was === undefined);
    for (const { element, was, place, x, y } of stays) {
      const resized = Math.abs(was.width - place.width) >= 0.5;
      const from = { translate: `${String(x)}px ${String(y)}px`, opacity: was.opacity };
      const to = { translate: "0 0", opacity: 1 };
      // style-allow layout-motion: a card beside fewer or more others is wider or narrower, and scaling it would distort its words
      const [start, end] = [
        { ...from, ...(resized && { width: `${String(was.width)}px` }) },
        { ...to, ...(resized && { width: `${String(place.width)}px` }) },
      ];
      motion.play(
        element,
        [
          start,
          ...(inLine && leaves && !comes ? [{ ...start, offset: HALF }] : []),
          ...(inLine && comes && !leaves ? [{ ...end, offset: HALF }] : []),
          end,
        ],
        timing,
      );
    }
    for (const { element, leaving, was } of parts)
      if (!leaving && was === undefined)
        motion.play(element, [{ opacity: 0 }, { opacity: 0, offset: inLine ? HALF : SEEN }, { opacity: 1 }], timing);
  });
  useHeightGlide(list, key, FARTHEST, CLOCK);
  return rows;
}

/** Parts that come and go under a person's hand, each in a box of its own (`useChangingRows`). `class` lays them out. */
export function ChangingList<T>(props: {
  readonly items: readonly T[];
  readonly keyOf: (item: T) => string;
  readonly class: string;
  readonly children: (item: T) => JSX.Element;
}): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const rows = useChangingRows(list, props.items, props.keyOf);
  return (
    <div class={`changing-list ${props.class}`} ref={list}>
      {rows.map(({ item, leaving }) => (
        <div key={props.keyOf(item)} inert={leaving}>
          {props.children(item)}
        </div>
      ))}
    </div>
  );
}
