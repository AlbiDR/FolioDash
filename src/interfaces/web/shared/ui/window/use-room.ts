import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

/** The text size the widths are named at, in pixels. With larger text a part needs as much more room. */
const TEXT = 16;

/**
 * Tells everything in a long part which widths it has reached: `--reports-from-760: yes` from 760px on, in text sizes, so
 * a stylesheet asks `@container style(--reports-from-760: yes)`. It is said again only when an answer changes. The name is
 * the part's own, so a part inside another never answers for it.
 *
 * This is the way for every long list and a page of them. Safari's engine decides the style of everything in a size
 * container (`container-type: inline-size`) anew at each pixel its width changes, which took most of every frame while the
 * sidebar moved beside Reports. A size container stays right for a part with few elements, and for a page with charts: a
 * chart measures itself in the moment of the new layout, and this answers just after it, so its height bounced
 * (docs/design/motion-layer.md, "Layout changes").
 * `npm run verify:style` refuses a new size container, and a width only one of the two sides knows.
 *
 * @catalogue Behaviour
 * @instead a size container around a whole page of rows
 */
export function useRoom(part: RefObject<HTMLElement | null>, name: string, widths: readonly number[]): void {
  const watched = useRef<{ readonly node: HTMLElement | null; readonly stop: () => void }>({
    node: null,
    stop: nothing,
  });
  // After every render: a page may draw this part only later, such as once it has something to show.
  useLayoutEffect(() => {
    const node = part.current;
    if (watched.current.node === node) return;
    watched.current.stop();
    watched.current = { node, stop: node === null ? nothing : sayRoom(node, name, widths) };
  });
  useLayoutEffect(
    () => () => {
      watched.current.stop();
    },
    [],
  );
}

const nothing = (): void => undefined;

function sayRoom(node: HTMLElement, name: string, widths: readonly number[]): () => void {
  const said = new Map<number, boolean>();
  const say = (width: number): void => {
    const room = Math.round((width / parseFloat(getComputedStyle(document.documentElement).fontSize)) * TEXT);
    for (const from of widths) {
      const reached = room >= from;
      if (said.get(from) === reached) continue;
      said.set(from, reached);
      node.style.setProperty(`--${name}-from-${String(from)}`, reached ? "yes" : "no");
    }
  };
  const { paddingLeft, paddingRight } = getComputedStyle(node);
  say(node.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight));
  // It answers after the layout and before the picture, so no frame shows the layout of another width.
  const observer = new ResizeObserver(([entry]) => {
    if (entry !== undefined && entry.contentRect.width > 0) say(entry.contentRect.width);
  });
  observer.observe(node);
  return () => {
    observer.disconnect();
  };
}
