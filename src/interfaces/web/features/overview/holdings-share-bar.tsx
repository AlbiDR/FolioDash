import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { ShareBar } from "../../presentation/charts/share-bar";
import { connectHoldingsShareMotion } from "./holdings-share-motion";
import { fundClass, fundStyle } from "../../presentation/fund-color";
import type { ShareSegment } from "./model/share-segments";

/**
 * The Holdings share bar (portfolio-mobile-redesign.md, Holdings): one segment per held fund, as wide as the fund's
 * share and in the fund's own colour, directly under the card's header. It replaces the Allocation ring. It is a
 * picture of what each fund's Share figure already says, so it is hidden from assistive technology; the exact shares
 * are in every fund's own row. The segments fill in from the left on arrival, and the one whose fund is being pointed at
 * or focused stands out while the others step back, so the bar and the list read as one thing. While Holdings scrolls by,
 * the bar stays pinned under the section tabs, on their surface.
 */
export function HoldingsShareBar(props: {
  readonly segments: readonly ShareSegment[];
  /** The fund pointed at or focused in the list below, if any. */
  readonly pointed: string | null;
}): JSX.Element | null {
  const mark = useRef<HTMLSpanElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const hasSegments = props.segments.length > 0;

  useLayoutEffect(() => {
    const tabs = stick.current?.closest(".portfolio-dashboard")?.querySelector<HTMLElement>(".page-nav") ?? null;
    if (mark.current === null || stick.current === null || tabs === null) return undefined;
    return connectHoldingsShareMotion(mark.current, stick.current, tabs);
  }, [hasSegments]);

  if (!hasSegments) return null;
  return (
    <>
      <span ref={mark} class="holdings-share-mark" aria-hidden="true" />
      <div ref={stick} class="holdings-share-stick">
        <ShareBar
          class="holdings-share"
          // A sold fund has no piece, so pointing at it dims none.
          pointing={props.segments.some((segment) => segment.isin === props.pointed)}
          segments={props.segments.map((segment) => ({
            key: segment.isin,
            share: segment.share,
            class: fundClass(segment.color),
            style: fundStyle(segment.color),
            active: props.pointed === segment.isin,
          }))}
        />
      </div>
    </>
  );
}
