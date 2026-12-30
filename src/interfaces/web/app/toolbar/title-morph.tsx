/*
 * Ported from Transitions' text morph (https://transitions.dev, skills/transitions-dev/33-text-morph.md).
 * Transitions.dev License: free use and modification in any project. Copyright (c) 2026 Jakub Antalik / Transitions.dev.
 *
 * Kept: the letters both titles share at the start and the end stay where they are; only the part that differs
 * cross-blurs in one grid cell while its width eases to the new text; the plain text is put back once it settles; the
 * text being morphed to is the source of truth, so a quick second change starts from the right words.
 * Departures, recorded in docs/design/ui-history.md: a Preact component that owns its text node; FolioDash motion tokens
 * (shared/ui/motion/arrival.css) instead of the source's own variables; a change of mind midway turns the morph round; a
 * title that takes two lines crosses whole; reduced motion swaps the words at once.
 */
import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { prefersReducedMotion } from "../../shared/motion/reduced-motion";
import { motionMilliseconds } from "../../shared/ui/motion-timing";
import { type StagedWords, fullWords } from "../../shared/ui/words/length-stages";
import "./title-morph.css";

/** The letters two titles share at the start and at the end, and the middle part of each that differs. */
export function morphParts(
  previous: string,
  next: string,
): { readonly start: string; readonly from: string; readonly to: string; readonly end: string } {
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start += 1;
  let end = 0;
  while (
    end < previous.length - start &&
    end < next.length - start &&
    previous[previous.length - 1 - end] === next[next.length - 1 - end]
  )
    end += 1;
  return {
    start: next.slice(0, start),
    from: previous.slice(start, previous.length - end),
    to: next.slice(start, next.length - end),
    end: next.slice(next.length - end),
  };
}

/** How wide the two titles are on their lines, in pixels, when they cross whole. */
interface Widths {
  readonly old: number;
  readonly fresh: number;
}

/**
 * The width of the title's line as it stands now, and once the back button beside it has made its room or given it back
 * (app-chrome.tsx). Each title keeps the lines it has at rest while the room beside them moves.
 */
function widthsBeside(heading: HTMLElement): Widths {
  const old = heading.getBoundingClientRect().width;
  const room = heading.closest(".topbar")?.querySelector<HTMLElement>(".back-room");
  if (room == null) return { old, fresh: old };
  const rest =
    room.dataset["present"] === "true" ? (room.querySelector<HTMLElement>(".presence-content")?.offsetWidth ?? 0) : 0;
  return { old, fresh: old - (rest - room.getBoundingClientRect().width) };
}

/** The words that stand at rest on a line `width` pixels long: the full ones, or their shorter stage (LengthStages). */
function wordsThatFit(title: StagedWords, natural: number, width: number): string {
  if (typeof title === "string" || natural <= width) return fullWords(title);
  return title[1] ?? title[0];
}

/** How wide the full words of a title with a shorter stage are on one line. A title of one length is never asked. */
function naturalWidth(heading: HTMLElement): number {
  const words = heading.querySelector(".length-stages-words");
  if (words === null) return 0;
  const range = document.createRange();
  range.selectNodeContents(words);
  return range.getBoundingClientRect().width;
}

/** A title's change under way. */
interface Morph {
  /** Ends it at once on the new words. */
  readonly stop: () => void;
  /** Sends it back to the words it came from, from where it is drawn. */
  readonly turn: () => void;
}

/**
 * Plays the morph on `node` from `previous` to `next`, then puts the plain text back and calls `settled`. With `whole`
 * the two titles cross in one place, each at the width given and on the lines it has at rest: words that break over two
 * lines cannot share letters with words that do not.
 */
export function morphTitle(
  node: HTMLElement,
  previous: string,
  next: string,
  settled: () => void,
  whole: Widths | null = null,
): Morph {
  const { start, from, to, end } =
    whole !== null ? { start: "", from: previous, to: next, end: "" } : morphParts(previous, next);
  const swap = document.createElement("span");
  swap.className = whole !== null ? "title-swap is-whole" : "title-swap";
  const old = document.createElement("span");
  old.className = "title-swap-old";
  old.setAttribute("aria-hidden", "true");
  old.textContent = from;
  const fresh = document.createElement("span");
  fresh.className = "title-swap-new";
  fresh.textContent = to;
  swap.append(old, fresh);
  if (whole !== null) {
    old.style.width = `${String(whole.old)}px`;
    fresh.style.width = `${String(whole.fresh)}px`;
  }
  node.replaceChildren(start, swap, end);
  const widthOf = (part: HTMLElement): string => `${String(part.getBoundingClientRect().width)}px`;
  const [narrow, wide] = whole !== null ? ["", ""] : [widthOf(old), widthOf(fresh)];
  swap.style.width = narrow;
  swap.getBoundingClientRect(); // laid out at the old part's width first, so the width eases to the new one
  swap.classList.add("is-morphing");
  swap.style.width = wide;
  const length = motionMilliseconds(getComputedStyle(document.documentElement).getPropertyValue("--time-notice"));
  let words = next;
  const settle = (): void => {
    if (!node.contains(swap)) return;
    node.textContent = words;
    settled();
  };
  let timer = window.setTimeout(settle, length + 40);
  return {
    stop: () => {
      window.clearTimeout(timer);
      settle();
    },
    turn: () => {
      window.clearTimeout(timer);
      const back = words === next;
      words = back ? previous : next;
      swap.classList.toggle("is-morphing", !back);
      swap.style.width = back ? narrow : wide;
      timer = window.setTimeout(settle, length + 40);
    },
  };
}

/**
 * Draws the page title's change over the heading. The heading itself always holds the current title, for assistive
 * technology and everything that reads it; while a change is drawn its own words are transparent and this copy, hidden
 * from assistive technology and laid exactly over it, morphs the old words into the new ones. With `immediate` (the fund
 * page, whose title arrives from the row that opened it) the heading shows its new words at once and the old ones fade
 * under them. Reduced motion or a hidden page simply shows the new title.
 */
export function TitleMorph(props: {
  readonly words: StagedWords;
  readonly immediate: boolean;
  readonly heading: RefObject<HTMLElement | null>;
}): JSX.Element {
  const copy = useRef<HTMLSpanElement>(null);
  const text = fullWords(props.words);
  const state = useRef<{
    shown: StagedWords | null;
    natural: number;
    from: string | null;
    wraps: boolean;
    morph: Morph | null;
  }>({
    shown: null,
    natural: 0,
    from: null,
    wraps: false,
    morph: null,
  });
  useLayoutEffect(() => {
    const node = copy.current;
    const heading = props.heading.current;
    const current = state.current;
    if (node === null || heading === null) return;
    const previous = current.shown;
    if (previous !== null && fullWords(previous) === text) return;
    const before = current.natural;
    current.shown = props.words;
    current.natural = naturalWidth(heading);
    // A phone gives a long title two lines (app/styles/phone.css).
    const wrapped = current.wraps;
    current.wraps = getComputedStyle(heading).whiteSpace === "normal";
    const back = current.morph !== null && current.from === text && !props.immediate && !prefersReducedMotion();
    current.from = previous === null ? null : fullWords(previous);
    if (back) {
      heading.setAttribute("data-title-morphing", "");
      current.morph?.turn();
      return;
    }
    current.morph?.stop();
    const done = (): void => {
      current.morph = null;
      node.hidden = true;
      node.textContent = "";
      heading.style.removeProperty("width");
      heading.removeAttribute("data-title-morphing");
    };
    if (previous === null || prefersReducedMotion() || document.hidden) {
      done();
      return;
    }
    node.hidden = false;
    // A fund's name is its own, and only what it replaces is drawn here.
    if (!props.immediate) heading.setAttribute("data-title-morphing", "");
    const widths = widthsBeside(heading);
    const whole = props.immediate || wrapped || current.wraps ? widths : null;
    // The name that flies in is the heading itself. It has its lines at rest from the first frame, or it breaks in two in
    // one frame on its way, once the back button has taken its room.
    if (props.immediate && current.wraps && whole !== null) heading.style.width = `${String(whole.fresh)}px`;
    current.morph = morphTitle(
      node,
      wordsThatFit(previous, before, widths.old),
      props.immediate ? "" : wordsThatFit(props.words, current.natural, widths.fresh),
      done,
      whole,
    );
  }, [text, props.immediate, props.heading]);
  return <span ref={copy} class="title-morph" aria-hidden="true" hidden />;
}
