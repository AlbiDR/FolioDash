import type { ComponentChildren, ComponentProps, JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { announce, prepareAnnouncer, spokenKey, spokenText, type Urgency } from "../hooks/announce";

/**
 * Speaks `element`'s words through the shared regions each time they change, and when it appears with words unless it
 * is `quiet` at first; a null urgency speaks nothing. The element itself is not a live region, so arriving with its
 * words never loses them.
 */
export function useSpoken(element: RefObject<Element | null>, urgency: Urgency | null, quietAtFirst = false): void {
  const last = useRef<string | null>(null);
  useLayoutEffect(() => {
    prepareAnnouncer();
  }, []);
  useLayoutEffect(() => {
    const node = element.current;
    if (node === null || urgency === null) return;
    const words = spokenKey(node);
    const first = last.current === null;
    if (words === last.current) return;
    last.current = words;
    if (first && quietAtFirst) return;
    announce(spokenText(node), urgency);
  });
}

type Tag = "p" | "div" | "span" | "section" | "h2" | "h3";

/**
 * A line or box whose words a screen reader hears when they change: a status, a count, a result or an error. It is
 * spoken through two regions kept on the page (see `announce`), because a live region that arrives with its words is
 * often not heard. Spoken words are what is shown: a hidden amount is "Amount hidden", and a button inside is not read.
 *
 * `urgent` interrupts and is kept for errors. `quietAtFirst` is for words already there when the screen opens, such as
 * a count or a position, which are spoken only once they change. `hidden` words are for a screen reader only. Any other
 * attribute goes on the element.
 *
 * @catalogue Messages and status
 * @instead `role="status"`, `role="alert"` or `aria-live` written on an element
 */
export function LiveStatus({
  as: Root = "p",
  urgent,
  quietAtFirst,
  hidden,
  busy,
  elementRef,
  class: className,
  children,
  ...attributes
}: Omit<ComponentProps<"div">, "role" | "aria-live" | "aria-atomic" | "hidden" | "ref" | "class"> & {
  readonly as?: Tag;
  readonly urgent?: boolean;
  readonly quietAtFirst?: boolean;
  /** For a screen reader only: the words are not shown. */
  readonly hidden?: boolean;
  /** Work is in progress: the box shows its busy mark (`data-busy`). */
  readonly busy?: boolean;
  readonly elementRef?: RefObject<HTMLElement | null>;
  readonly class?: string;
  readonly children?: ComponentChildren;
}): JSX.Element {
  const own = useRef<HTMLElement>(null);
  const element = elementRef ?? own;
  useSpoken(element, urgent === true ? "urgent" : "polite", quietAtFirst === true);
  // Drawn as one element type for the types' sake; the tag is still the one asked for.
  const Element = Root as "div";
  const classes = [className, hidden === true ? "visually-hidden" : undefined].filter(Boolean).join(" ");
  return (
    <Element
      {...attributes}
      ref={element as RefObject<never>}
      class={classes === "" ? undefined : classes}
      data-busy={busy}
      data-spoken={urgent === true ? "urgent" : "polite"}
    >
      {children}
    </Element>
  );
}
