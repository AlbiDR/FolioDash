import type { JSX } from "preact";
import { createPortal } from "preact/compat";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { connectHoldingsShareMotion } from "./holdings-share-motion";
import type { ShareSegment } from "./model/share-segments";

/**
 * The Holdings share bar (portfolio-mobile-redesign.md, Holdings): one segment per held fund, as wide as the fund's
 * share and in the fund's own colour, directly under the card's header. It replaces the Allocation ring. It is a
 * picture of what each fund's Share figure already says, so it is hidden from assistive technology; the exact shares
 * are in every fund's own row. The segments fill in from the left on arrival, and the one whose fund is being pointed at
 * or focused stands out while the others step back, so the bar and the list read as one thing.
 */
export function HoldingsShareBar(props: {
  readonly segments: readonly ShareSegment[];
  /** The fund pointed at or focused in the list below, if any. */
  readonly pointed: string | null;
}): JSX.Element | null {
  const bar = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const hasSegments = props.segments.length > 0;

  useLayoutEffect(() => {
    setHost(bar.current?.closest(".portfolio-dashboard")?.querySelector<HTMLElement>(".page-nav") ?? null);
  }, [hasSegments]);

  useLayoutEffect(() => {
    if (host === null || bar.current === null || dock.current === null) return;
    return connectHoldingsShareMotion(bar.current, dock.current, host);
  }, [host, hasSegments]);

  if (!hasSegments) return null;
  return (
    <>
      <div
        ref={bar}
        class="holdings-share holdings-share-source"
        aria-hidden="true"
        data-pointing={props.pointed === null ? undefined : ""}
      >
        {props.segments.map((segment, index) => (
          <span
            key={segment.isin}
            class={`fund-${String(segment.slot)} ${chartArrivalClass("segment")}`}
            data-active={props.pointed === segment.isin ? "" : undefined}
            style={{ flexGrow: segment.share, ...chartArrivalOrder(index) }}
          />
        ))}
      </div>
      {host !== null &&
        createPortal(
          <div ref={dock} class="holdings-nav-share-wrap" aria-hidden="true">
            <div class="holdings-share holdings-nav-share" data-pointing={props.pointed === null ? undefined : ""}>
              {props.segments.map((segment) => (
                <span
                  key={segment.isin}
                  class={`fund-${String(segment.slot)}`}
                  data-active={props.pointed === segment.isin ? "" : undefined}
                  style={{ flexGrow: segment.share }}
                />
              ))}
            </div>
          </div>,
          host,
        )}
    </>
  );
}
