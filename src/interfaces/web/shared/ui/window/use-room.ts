import type { RefObject } from "preact";
import { useLayoutEffect } from "preact/hooks";

/** The text size the widths are named at, in pixels. With larger text a part needs as much more room. */
const TEXT = 16;

/**
 * Tells everything in a long part which widths it has reached: `--reports-from-760: yes` from 760px on, in text sizes, so
 * a stylesheet asks `@container style(--reports-from-760: yes)`. It is said again only when an answer changes. The name is
 * the part's own, so a part inside another never answers for it.
 *
 * It is for a part with hundreds of elements. A size container (`container-type: inline-size`) is simpler, and right for a
 * card. But Safari's engine decides the style of everything in one anew at each pixel its width changes, which took most
 * of every frame while the sidebar moved beside Reports (docs/design/motion-layer.md, "Layout changes").
 *
 * @catalogue Behaviour
 * @instead a size container around a whole page of rows
 */
export function useRoom(part: RefObject<HTMLElement | null>, name: string, widths: readonly number[]): void {
  useLayoutEffect(() => {
    const node = part.current;
    if (node === null) return;
    const said = new Map<number, boolean>();
    const say = (width: number): void => {
      const room = (width / parseFloat(getComputedStyle(document.documentElement).fontSize)) * TEXT;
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
  }, [part, name, widths]);
}
