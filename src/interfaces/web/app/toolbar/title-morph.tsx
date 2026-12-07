/*
 * Ported from Transitions' text morph (https://transitions.dev, skills/transitions-dev/33-text-morph.md).
 * Transitions.dev License: free use and modification in any project. Copyright (c) 2026 Jakub Antalik / Transitions.dev.
 *
 * Kept: the letters both titles share at the start and the end stay where they are; only the part that differs
 * cross-blurs in one grid cell while its width eases to the new text; the plain text is put back once it settles; the
 * text being morphed to is the source of truth, so a quick second change starts from the right words.
 * Departures, recorded in docs/design/ui-system.md: a Preact component that owns its text node; FolioDash motion tokens
 * (shared/ui/motion/arrival.css) instead of the source's own variables; the morph waits for a page's view transition to
 * end, because the toolbar is drawn from its old picture until then (WebKit draws no new one), so the title changes
 * together with the page's arrival in every engine; reduced motion swaps the words at once.
 */
import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { prefersReducedMotion } from "../../shared/motion/reduced-motion";
import { motionMilliseconds } from "../../shared/ui/motion-timing";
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

/** Resolves when no view transition is drawn any more: at once when none is. */
export async function viewTransitionsSettled(): Promise<void> {
  const running = document
    .getAnimations()
    .filter((animation) =>
      ((animation.effect as KeyframeEffect | null)?.pseudoElement ?? "").startsWith("::view-transition"),
    );
  await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
}

const frame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

/**
 * Plays the morph on `node` from `previous` to `next`, then puts the plain text back and calls `settled`. Returns the
 * way to end it early, which does the same at once.
 */
export function morphTitle(node: HTMLElement, previous: string, next: string, settled: () => void): () => void {
  const { start, from, to, end } = morphParts(previous, next);
  const swap = document.createElement("span");
  swap.className = "title-swap";
  const old = document.createElement("span");
  old.className = "title-swap-old";
  old.setAttribute("aria-hidden", "true");
  old.textContent = from;
  const fresh = document.createElement("span");
  fresh.className = "title-swap-new";
  fresh.textContent = to;
  swap.append(old, fresh);
  node.replaceChildren(start, swap, end);
  swap.style.width = `${String(old.getBoundingClientRect().width)}px`;
  swap.getBoundingClientRect(); // laid out at the old part's width first, so the width eases to the new one
  swap.classList.add("is-morphing");
  swap.style.width = `${String(fresh.getBoundingClientRect().width)}px`;
  const style = getComputedStyle(document.documentElement);
  const longest = Math.max(
    motionMilliseconds(style.getPropertyValue("--time-state")),
    motionMilliseconds(style.getPropertyValue("--time-emphasis")),
  );
  const settle = (): void => {
    if (!node.contains(swap)) return;
    node.textContent = next;
    settled();
  };
  const timer = window.setTimeout(settle, longest + 40);
  return () => {
    window.clearTimeout(timer);
    settle();
  };
}

/**
 * Draws the page title's change over the heading. The heading itself always holds the current title, for assistive
 * technology and everything that reads it; while a change is drawn its own words are transparent and this copy, hidden
 * from assistive technology and laid exactly over it, shows the old words through a page's view transition and then
 * morphs them into the new ones. With `immediate` (the fund page, whose title arrives from the row that opened it),
 * reduced motion or a hidden page the heading shows its new words at once.
 */
export function TitleMorph(props: {
  readonly text: string;
  readonly immediate: boolean;
  readonly heading: RefObject<HTMLElement | null>;
}): JSX.Element {
  const copy = useRef<HTMLSpanElement>(null);
  const state = useRef<{ shown: string | null; stop: () => void; request: number }>({
    shown: null,
    stop: () => undefined,
    request: 0,
  });
  useLayoutEffect(() => {
    const node = copy.current;
    const heading = props.heading.current;
    const current = state.current;
    if (node === null || heading === null) return;
    const previous = current.shown;
    current.shown = props.text;
    current.request += 1;
    const request = current.request;
    // A morph under way ends on its own words; one still waiting keeps the old words, and the next starts from them.
    current.stop();
    current.stop = () => undefined;
    const showing = node.hidden ? previous : node.textContent;
    const done = (): void => {
      node.hidden = true;
      node.textContent = "";
      heading.removeAttribute("data-title-morphing");
    };
    if (showing === null || showing === props.text || props.immediate || prefersReducedMotion() || document.hidden) {
      done();
      return;
    }
    node.textContent = showing;
    node.hidden = false;
    heading.setAttribute("data-title-morphing", "");
    // The old words stay while a page's view transition is drawn; two frames let it start, if one is coming.
    void (async () => {
      await frame();
      await frame();
      await viewTransitionsSettled();
      if (request !== current.request || !node.isConnected) return;
      current.stop = morphTitle(node, showing, props.text, done);
    })();
  }, [props.text, props.immediate, props.heading]);
  return <span ref={copy} class="title-morph" aria-hidden="true" hidden />;
}
