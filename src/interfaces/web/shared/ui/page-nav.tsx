import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { glideTo } from "../hooks/glide-to";
import { Button } from "../controls/actions/button";
import { layoutTop } from "../motion/page/layout-top";
import { ChoiceThumb } from "../motion/flow/choice-thumb";
import { readingLine, sectionAt, sectionZones, type SectionZone } from "../motion/page/section-zones";

/**
 * The section bar: the sections of a screen as options in one track, on every screen that has them. Each option scrolls to its section's heading and moves focus there without changing the route, so the address
 * bar and bookmarks stay as they are. The option of the section on screen is the current one: the first until a later
 * section reaches the middle of the window (its foot at the end of the page), and again on the way back; sections side by side take turns
 * (motion/page/section-zones.ts). A tapped option stays current while the page glides to its section, so the
 * sections passed on the way do not flicker through the bar, and until the page is scrolled into another section.
 *
 * The options are buttons, not fragment links, because the app routes on the address's fragment; so the platform's own
 * scroll-spy (`:target-current`) has nothing to follow, and the section on screen is found from where the sections lie and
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
  const jumping = useRef<(() => void) | null>(null);
  /** The option last pressed and the section the page then came to rest in: it stays current until the page leaves that. */
  const chosen = useRef<{ readonly id: string; at: string | undefined } | null>(null);
  /** Reads the section the page is in now. */
  const place = useRef<() => string | undefined>(() => undefined);
  useEffect(() => {
    const targets = props.items.flatMap((item) => document.getElementById(item.id) ?? []);
    // A section is the card or section around its heading, or the disclosure itself when the target is one. What is around
    // another section's heading as well is the page, not the section.
    const sections = targets.map((target) => {
      const around = target instanceof HTMLDetailsElement ? target : target.closest<HTMLElement>(".card, section");
      const own = around !== null && !targets.some((other) => other !== target && around.contains(other));
      return { id: target.id, element: own ? around : target };
    });
    let zones: SectionZone[] = [];
    let height = 0;
    let held: string | undefined;
    place.current = () => {
      // The two ends of the page are their own section's, however near its border lies.
      const { scrollY, innerHeight } = window;
      const atEnd = scrollY <= 0 || scrollY >= height - innerHeight - 1;
      held = sectionAt(zones, readingLine(scrollY, innerHeight, height), atEnd ? undefined : held);
      return held;
    };
    const follow = (): void => {
      if (jumping.current !== null) return;
      const now = place.current();
      if (now === undefined || chosen.current?.at === now) return;
      chosen.current = null;
      setCurrent(now);
    };
    // Where the sections lie is read when the layout changes, never on a scroll.
    const measure = (): void => {
      height = document.documentElement.scrollHeight;
      zones = sectionZones(
        sections.map(({ id, element }) => {
          // A card out of sight that waits for a window resize to end keeps its place, and what is in it has none
          // (window/hold-unseen.ts): read from inside it, a section far below took the mark for a moment.
          const box = element.closest<HTMLElement>("[data-waiting]") ?? element;
          const top = layoutTop(box);
          return { id, top, bottom: top + box.offsetHeight };
        }),
      );
      follow();
    };
    const layout = new ResizeObserver(measure);
    layout.observe(document.body);
    for (const { element } of sections) layout.observe(element);
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      layout.disconnect();
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", measure);
      jumping.current?.();
    };
    // The items are compared by their ids: a new array with the same sections observes the same elements.
  }, [ids, props.whole]);
  return (
    <SectionBar
      label="Sections"
      chosen={props.items.findIndex((item) => item.id === current)}
      words={props.items.map((item) => item.label)}
    >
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
              chosen.current = { id: item.id, at: undefined };
              holdUntilScrollEnds(jumping, () => {
                if (chosen.current?.id === item.id) chosen.current.at = place.current();
              });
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
    </SectionBar>
  );
}

/**
 * The bar under the header on its own: one track of options that stays in sight while its page scrolls, and what docks
 * under it (`PinnedShareBar`). `PageNav` fills it with the sections of a page, and a month's report with its steps.
 *
 * @catalogue Layout and navigation
 * @instead a bar that is made to stick by its own screen
 */
export function SectionBar(props: {
  readonly label: string;
  /** Which option is the current one, counted from 0. */
  readonly chosen: number;
  /** The words of the options, where the thumb draws them (`ChoiceThumb`). */
  readonly words?: readonly string[];
  readonly class?: string;
  /** The options: list items, each with its button of the class `page-nav-item`. */
  readonly children: ComponentChildren;
}): JSX.Element {
  const [pinned, setPinned] = useState(false);
  const bar = useRef<HTMLElement>(null);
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
    clearance.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style"],
    });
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
  return (
    <nav class="page-nav" aria-label={props.label} ref={bar} data-pinned={pinned}>
      <div class="page-nav-track choice-track">
        <ul class={props.class === undefined ? "choice-options" : `choice-options ${props.class}`}>{props.children}</ul>
        <ChoiceThumb chosen={props.chosen} {...(props.words === undefined ? {} : { words: props.words })} />
      </div>
    </nav>
  );
}

/**
 * Keeps the chosen option while a jump scrolls. Where the browser reports `scrollend`, the hold lasts until that event; a
 * jump that does not move the page releases at once after a short wait. Elsewhere it lasts until the page has been still
 * for that same wait.
 */
function holdUntilScrollEnds(jumping: { current: (() => void) | null }, ended: () => void): void {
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
    ended();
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
