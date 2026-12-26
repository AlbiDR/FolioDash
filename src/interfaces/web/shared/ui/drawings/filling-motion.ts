import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../motion/animate";

/** What leaning needs of a link. */
type Link = Pick<HTMLElement, "addEventListener" | "removeEventListener" | "getBoundingClientRect"> & {
  matches(selector: string): boolean;
};

/**
 * Says whether a link's icon leans: while a mouse or pen is on the link or the keyboard's focus is. A pointer counts as gone
 * only once it is outside the link, because the picture of a page change that covers the page takes the pointer from
 * everything under it. Returns the way to stop.
 */
export function watchLean(
  link: Link,
  page: Pick<Document, "addEventListener" | "removeEventListener">,
  lean: (leans: boolean) => void,
): () => void {
  let over = false;
  let focused = false;
  const say = (): void => {
    lean(over || focused);
  };
  const follow = ({ clientX, clientY }: PointerEvent): void => {
    const box = link.getBoundingClientRect();
    if (clientX >= box.left && clientX < box.right && clientY >= box.top && clientY < box.bottom) return;
    page.removeEventListener("pointermove", follow);
    over = false;
    say();
  };
  const enter = ({ pointerType }: PointerEvent): void => {
    if (pointerType === "touch") return;
    page.removeEventListener("pointermove", follow);
    over = true;
    say();
  };
  const leave = (event: PointerEvent): void => {
    if (!over) return;
    page.addEventListener("pointermove", follow);
    follow(event);
  };
  const focus = (): void => {
    focused = link.matches(":focus-visible");
    say();
  };
  const blur = (): void => {
    focused = false;
    say();
  };
  link.addEventListener("pointerenter", enter);
  link.addEventListener("pointerleave", leave);
  link.addEventListener("focus", focus);
  link.addEventListener("blur", blur);
  return () => {
    link.removeEventListener("pointerenter", enter);
    link.removeEventListener("pointerleave", leave);
    link.removeEventListener("focus", focus);
    link.removeEventListener("blur", blur);
    page.removeEventListener("pointermove", follow);
  };
}

/** One of the two numbers that place every part of a filling icon. Each moves by itself, so one never restarts the other. */
function createNumber(name: "--lean" | "--filled", start: 0 | 1) {
  const motion = createMotion();
  let rest = start;
  let moving: Animation | null = null;
  return {
    /** Goes to its new rest from where it is drawn: the movement still running, or else the old rest. */
    to(icon: SVGElement, next: 0 | 1): void {
      if (next === rest) return;
      const style = getComputedStyle(icon);
      const from = moving?.playState === "running" ? style.getPropertyValue(name) : String(rest);
      rest = next;
      moving = motion.play(
        icon,
        [{ [name]: from }, { [name]: String(next) }],
        timingFrom(style, "--time-page", "--ease-body"),
      );
    },
    stop(icon: SVGElement): void {
      motion.stop(icon);
    },
  };
}

/**
 * Takes a filling icon from where it is drawn to where its link's state puts it, whenever that state changes: a pointer or
 * keyboard focus that comes or goes, and `current`, the screen it stands for being chosen or left. Where it rests is a
 * matter of style (motion/state-icons.css).
 *
 * It is played from here for two reasons. Safari's engine drops a style transition of such a number when the page restyles
 * in between, which every change of screen does. And the picture of a page change lies over the whole page, so for as long
 * as it is there nothing is under the pointer: the icon that was just pressed lost its lean and took it back. A pointer
 * counts as gone only once it is outside the link.
 */
export function useFillingMotion(current: boolean): RefObject<SVGSVGElement | null> {
  const icon = useRef<SVGSVGElement>(null);
  const [state] = useState(() => ({
    lean: createNumber("--lean", 0),
    filled: createNumber("--filled", current ? 1 : 0),
  }));
  useLayoutEffect(() => {
    if (icon.current !== null) state.filled.to(icon.current, current ? 1 : 0);
  }, [current]);
  useLayoutEffect(() => {
    const svg = icon.current;
    const link = svg?.closest("a");
    if (!svg || !link) return undefined;
    const stopWatching = watchLean(link, document, (leans) => {
      svg.toggleAttribute("data-lean", leans);
      state.lean.to(svg, leans ? 1 : 0);
    });
    return () => {
      stopWatching();
      state.lean.stop(svg);
      state.filled.stop(svg);
    };
  }, []);
  return icon;
}
