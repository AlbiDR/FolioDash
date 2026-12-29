import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { afterMotion, createMotion, timingFrom } from "../motion/animate";
import { useReducedMotion } from "../motion/reduced-motion";

/**
 * Keeps a notice on screen while it leaves, then gives its space back.
 *
 * Retains only the outgoing notice until its space collapses. Dismissed actions stop immediately.
 *
 * @catalogue Messages and status
 * @instead removing a notice at once, without letting it leave
 */
export function Presence(props: {
  readonly show: boolean;
  readonly children: ComponentChildren;
  readonly class?: string;
}): JSX.Element | null {
  const reduced = useReducedMotion();
  const [present, setPresent] = useState(props.show);
  const initiallyVisible = useRef(props.show);
  const [motion] = useState(() => createMotion());
  const retained = useRef(props.children);
  const element = useRef<HTMLDivElement>(null);
  const spacing = useRef<{ node: Element; animation: Animation; from: number; to: number }[]>([]);
  useLayoutEffect(
    () => () => {
      for (const shift of spacing.current) motion.stop(shift.node);
    },
    [motion],
  );
  if (props.show) retained.current = props.children;
  else initiallyVisible.current = false;
  useLayoutEffect(() => {
    if (!props.show && (reduced || !present)) {
      retained.current = null;
      for (const shift of spacing.current) motion.stop(shift.node);
      spacing.current = [];
      setPresent(false);
      return;
    }
    const node = element.current;
    if (node === null) return;
    const parent = node.parentElement;
    // Reading the gap makes the browser take the first look of what arrives, so it is read before that is there. Otherwise
    // the way began with a pull of nothing, and all that follows moved down by one gap in the first frame.
    const arrives = props.show && !present && !reduced && !node.contains(document.activeElement);
    if (arrives) {
      node.style.display = "none";
      // Taken now, or WebKit misses that it was hidden once a child has asked for a style, and the way starts one gap too low.
      getComputedStyle(node).getPropertyValue("display");
    }
    // Cancel the parent's remaining row gap as the notice collapses, avoiding a final layout snap. A column gives the gap
    // back by a negative margin. A grid row cannot be less than nothing high, so a grid's later items are moved below.
    const laidOut = parent === null ? undefined : getComputedStyle(parent);
    const gap = laidOut === undefined || laidOut.rowGap === "normal" ? "0px" : laidOut.rowGap;
    const inGrid = laidOut?.display.includes("grid") === true;
    node.style.setProperty("--presence-gap", gap);
    node.style.setProperty("--presence-pull", inGrid ? "0px" : gap);
    // Asked of the row itself: a notice inside it has already made the browser take its first look, without the gap.
    if (arrives && getComputedStyle(node).display === "none") node.style.removeProperty("display");
    node.setAttribute("data-settled", String(reduced || initiallyVisible.current));
    if (props.show) setPresent(true);

    const timing = timingFrom(getComputedStyle(node), "--time-notice", "--ease-morph");
    // A grid keeps a gap around a zero-height row. Shift subsequent items by that last gap
    // while the row collapses, then release the shifts in the same paint that removes the row.
    // Additive translations allow adjacent notices to collapse together without overwriting each other.
    // With nothing after it in the grid, the last gap makes the grid itself higher, so the grid gives it back below. With
    // items after it the last of them gives it back, or the grid's lower edge would step by the gap that they hide.
    // Beside another part in the same row it takes no gap with it: the row stays.
    const shares =
      inGrid &&
      [...(parent?.children ?? [])].some(
        (other) =>
          other !== node &&
          other instanceof HTMLElement &&
          other.offsetTop === node.offsetTop &&
          // What is hidden, or placed out of the grid, stands in no row, and says it is at the top.
          other.getClientRects().length > 0 &&
          !/absolute|fixed/u.test(getComputedStyle(other).position),
      );
    const gapSize = inGrid && !shares ? Number.parseFloat(gap) || 0 : 0;
    const siblings =
      parent === null ? [] : Array.from(parent.children).slice(Array.from(parent.children).indexOf(node) + 1);
    // One that comes or goes itself has no height to give back, so there too the grid gives it back.
    const last = siblings.at(-1);
    const byGrid =
      last?.matches('.presence:is([data-present="false"], [data-settled="false"], :not([data-settled]))') ?? true;
    const moved = byGrid && parent !== null ? [...siblings, parent] : siblings;
    const previous = spacing.current;
    const shifts: typeof previous = [];
    for (const sibling of moved) {
      const old = previous.find((shift) => shift.node === sibling);
      // A shift still running carries on from where it is, so a change of mind does not jump.
      const progress = old?.animation.effect?.getComputedTiming().progress ?? 0;
      const from =
        old === undefined ? (props.show && !present ? -gapSize : 0) : old.from + (old.to - old.from) * progress;
      motion.stop(sibling);
      if (reduced || (props.show && present && old === undefined)) continue;
      const to = props.show ? 0 : -gapSize;
      if (from === 0 && to === 0) continue;
      const animation = motion.play(
        sibling,
        // style-allow layout-motion: the grid's own lower margin gives back a gap that no transform can take out of its height
        sibling === parent
          ? [{ marginBlockEnd: `${String(from)}px` }, { marginBlockEnd: `${String(to)}px` }]
          : [from, to].map((at) => ({
              translate: `0 ${String(at)}px`,
              ...(sibling === last && !byGrid ? { marginBlockEnd: `${String(at)}px` } : {}),
            })),
        // Turned round midway, it takes the part of the time its way back is of the whole, as the row's transition does.
        {
          ...timing,
          duration: timing.duration * Math.min(1, Math.abs(to - from) / gapSize),
          fill: "forwards",
          composite: "add",
        },
      );
      if (animation !== null) shifts.push({ node: sibling, animation, from, to });
    }
    for (const old of previous) if (!moved.includes(old.node)) motion.stop(old.node);
    spacing.current = shifts;
    // The end of the transition is told below, and this is for when nothing tells it. By the clock alone a busy page took
    // the old part away before the new one had any room: the page got shorter for a moment, and that ended a glide.
    return afterMotion(node, timing.duration + 100, () => {
      if (props.show) node.setAttribute("data-settled", "true");
      else setPresent(false);
    });
  }, [props.show, reduced, present, motion]);
  if (!props.show && (!present || reduced)) return null;
  return (
    <div
      ref={element}
      class={`presence${props.class === undefined ? "" : ` ${props.class}`}`}
      data-present={props.show}
      data-initial={initiallyVisible.current}
      inert={!props.show}
      aria-hidden={props.show ? undefined : true}
      onTransitionEnd={(event) => {
        if (event.target !== event.currentTarget || event.propertyName !== "grid-template-rows") return;
        if (props.show) event.currentTarget.setAttribute("data-settled", "true");
        else setPresent(false);
      }}
    >
      <div class="presence-content">{props.show ? props.children : retained.current}</div>
    </div>
  );
}
