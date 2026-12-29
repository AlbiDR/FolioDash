import type { ComponentProps, JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { connectPinnedShare } from "./pinned-share";
import { ShareBar } from "./share-bar";

/**
 * The share bar at the head of the list it sums up. While a long list scrolls by, the bar stays in sight: it takes the
 * width of the section tabs and is pinned under them, on their surface, until the list ends. Over a short list, or on a
 * screen without section tabs, it stays where it is. Put it beside its list, in the element that holds both.
 *
 * @catalogue Charts
 * @instead a `ShareBar` over a list, or a bar that is made to stick by its own screen
 */
export function PinnedShareBar(props: ComponentProps<typeof ShareBar>): JSX.Element | null {
  const mark = useRef<HTMLSpanElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const hasSegments = props.segments.length > 0;
  useLayoutEffect(() => {
    if (mark.current === null || stick.current === null) return undefined;
    return connectPinnedShare(mark.current, stick.current);
  }, [hasSegments]);
  if (!hasSegments) return null;
  return (
    <>
      <span ref={mark} class="pinned-share-mark" aria-hidden="true" />
      <div ref={stick} class="pinned-share">
        <div class="pinned-share-width">
          <ShareBar {...props} />
        </div>
      </div>
    </>
  );
}
