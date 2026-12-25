import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { Button } from "../controls/actions/button";
import { ChoiceThumb } from "../motion/flow/choice-thumb";

/**
 * The section bar: the sections of a screen as options in one track, on every screen that has them. Each option scrolls to its section's heading and moves focus there without changing the route, so the address
 * bar and bookmarks stay as they are. The option of the section on screen is the current one: the first until a later
 * section reaches the middle of the viewport. A tapped option stays current while the page glides to its section, so the
 * sections passed on the way do not flicker through the bar, and a section the page cannot bring to the middle (the
 * last one, near the end of the page) still reads as the one chosen.
 *
 * The options are buttons, not fragment links, because the app routes on the address's fragment; so the section on screen
 * is found with an IntersectionObserver, the fallback the platform's own scroll-spy (`:target-current`) documents, and
 * mirrored in `aria-current`.
 *
 * @catalogue Layout and navigation
 * @instead section links or a section menu made by hand
 */
export function PageNav(props: {
  readonly items: readonly { readonly id: string; readonly label: string }[];
}): JSX.Element {
  const [current, setCurrent] = useState(props.items[0]?.id ?? "");
  const ids = props.items.map((item) => item.id).join(" ");
  const [pinned, setPinned] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const jumping = useRef<(() => void) | null>(null);
  useEffect(() => {
    const nav = bar.current;
    if (nav === null) return undefined;
    // The bar is pinned while its upper edge rests on the line it sticks to: with the window's edge taken to be one pixel
    // below that line, a pinned bar is always cut by it. The lower edge is taken away, so a bar further down counts as
    // whole: one cut by the bottom of a phone when the page opens would otherwise jump to being cut by the line, which is
    // no news to an observer. A style query for this exists, but not in Safari.
    let line = Number.NaN;
    let observer: IntersectionObserver | null = null;
    const watchLine = (): void => {
      const next = (Number.parseFloat(getComputedStyle(nav).top) || 0) + 1;
      if (next === line) return;
      line = next;
      observer?.disconnect();
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry !== undefined) setPinned(entry.boundingClientRect.top < next);
        },
        // The document is named as the root, or a page shown in a frame would be measured against the window around it.
        { root: document, rootMargin: `${String(-next)}px 0px 1000000px 0px`, threshold: [0, 1] },
      );
      observer.observe(nav);
    };
    // The line lies under the floating header, whose clearance is written on the root (use-focus-visibility.ts), and
    // changes with the page's layout.
    const layout = new ResizeObserver(watchLine);
    layout.observe(nav);
    const clearance = new MutationObserver(watchLine);
    clearance.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    watchLine();
    return () => {
      layout.disconnect();
      clearance.disconnect();
      observer?.disconnect();
    };
  }, []);
  useEffect(() => {
    // A section is the card or section around its heading, or the disclosure itself when the target is one; the one
    // crossing the middle of the viewport is on screen.
    const sections = new Map<Element, string>();
    for (const item of props.items) {
      const target = document.getElementById(item.id);
      if (target === null) continue;
      const section = target instanceof HTMLDetailsElement ? target : target.closest(".card, section");
      sections.set(section ?? target, item.id);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = sections.get(entry.target);
          if (entry.isIntersecting && id !== undefined && jumping.current === null) setCurrent(id);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const section of sections.keys()) observer.observe(section);
    return () => {
      observer.disconnect();
      jumping.current?.();
    };
    // The items are compared by their ids: a new array with the same sections observes the same elements.
  }, [ids]);
  return (
    <nav class="page-nav" aria-label="Sections" ref={bar} data-pinned={pinned}>
      <div class="page-nav-track choice-track">
        <ul class="choice-options">
          {props.items.map((item) => (
            <li key={item.id}>
              <Button
                level="bare"
                class="page-nav-item"
                aria-current={item.id === current ? "location" : undefined}
                onClick={() => {
                  const target = document.getElementById(item.id);
                  if (target === null) return;
                  setCurrent(item.id);
                  holdUntilScrollEnds(jumping);
                  // A disclosure is opened first and its summary focused, so the jump lands on readable content.
                  if (target instanceof HTMLDetailsElement) target.open = true;
                  // The page glides to the section; reduced motion jumps at once. The pinned bar's height is kept clear
                  // by the page's scroll padding.
                  target.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
                  if (target instanceof HTMLDetailsElement) {
                    target.querySelector("summary")?.focus({ preventScroll: true });
                    return;
                  }
                  // A chart's caption is not focusable by itself; it takes focus only from here.
                  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
                  target.focus({ preventScroll: true });
                }}
              >
                <span class="choice-word" data-word={item.label}>
                  {item.label}
                </span>
              </Button>
            </li>
          ))}
        </ul>
        <ChoiceThumb
          chosen={props.items.findIndex((item) => item.id === current)}
          words={props.items.map((item) => item.label)}
        />
      </div>
    </nav>
  );
}

/**
 * Keeps the chosen option while a jump scrolls. Where the browser reports `scrollend`, the hold lasts until that event; a
 * jump that does not move the page releases at once after a short wait. Elsewhere it lasts until the page has been still
 * for that same wait.
 */
function holdUntilScrollEnds(jumping: { current: (() => void) | null }): void {
  const STILL_MS = 250;
  const reportsEnd = "onscrollend" in window;
  // A second tap during a jump replaces the first one's hold.
  jumping.current?.();
  let timer = 0;
  const release = (): void => {
    jumping.current = null;
    window.clearTimeout(timer);
    window.removeEventListener("scroll", moved);
    window.removeEventListener("scrollend", release);
  };
  const moved = (): void => {
    window.clearTimeout(timer);
    if (!reportsEnd) timer = window.setTimeout(release, STILL_MS);
  };
  jumping.current = release;
  timer = window.setTimeout(release, STILL_MS);
  window.addEventListener("scroll", moved, { passive: true });
  if (reportsEnd) window.addEventListener("scrollend", release);
}
