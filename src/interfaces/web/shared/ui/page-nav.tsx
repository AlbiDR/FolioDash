import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { glideTo } from "../hooks/glide-to";
import { Button } from "../controls/actions/button";
import { layoutTop } from "../motion/page/layout-top";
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
  /** False while the page has not drawn all of its sections yet (page-settled.ts). */
  readonly whole?: boolean;
}): JSX.Element {
  const [current, setCurrent] = useState(props.items[0]?.id ?? "");
  const ids = props.items.map((item) => item.id).join(" ");
  const [pinned, setPinned] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const jumping = useRef<(() => void) | null>(null);
  useEffect(() => {
    const nav = bar.current;
    if (nav === null) return undefined;
    // The bar is pinned while its upper edge rests on the line it sticks to, so its place is compared with that line. An
    // observer of the line alone only speaks when the bar crosses it: a window resized while the bar was pinned could
    // leave it with the wrong answer and no news to correct it (owner, 2026-12-26). A style query for this exists, but not
    // in Safari.
    let line = Number.NaN;
    const compare = (): void => {
      // Its place is in whole pixels, so up to two of them are rounding.
      setPinned(layoutTop(nav) - window.scrollY < line + 2);
    };
    // What stands above the bar can move it across the line with no other news. A new observer also answers once in the
    // next frame, so a place read in the middle of a change of layout is read again after it.
    let crossing: IntersectionObserver | undefined;
    const watchLine = (): void => {
      line = Number.parseFloat(getComputedStyle(nav).top) || 0;
      compare();
      crossing?.disconnect();
      crossing = new IntersectionObserver(compare, {
        rootMargin: `${String(-Math.ceil(line + 2))}px 0px 0px 0px`,
        threshold: 1,
      });
      crossing.observe(nav);
    };
    // The line lies under the floating header, whose clearance is written on the root (use-focus-visibility.ts), and
    // changes with the page's layout. What stands above the bar can also change its height and move it.
    const layout = new ResizeObserver(watchLine);
    layout.observe(nav);
    layout.observe(document.body);
    const clearance = new MutationObserver(watchLine);
    clearance.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", watchLine);
    window.addEventListener("scroll", compare, { passive: true });
    return () => {
      layout.disconnect();
      clearance.disconnect();
      crossing?.disconnect();
      window.removeEventListener("resize", watchLine);
      window.removeEventListener("scroll", compare);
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
  }, [ids, props.whole]);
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
                  glideTo(target);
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
