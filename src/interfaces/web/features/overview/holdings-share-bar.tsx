import type { JSX } from "preact";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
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
  if (props.segments.length === 0) return null;
  return (
    <div class="holdings-share" aria-hidden="true" data-pointing={props.pointed === null ? undefined : ""}>
      {props.segments.map((segment, index) => (
        <span
          key={segment.isin}
          class={`fund-${String(segment.slot)} ${chartArrivalClass("segment")}`}
          data-active={props.pointed === segment.isin ? "" : undefined}
          style={{ flexGrow: segment.share, ...chartArrivalOrder(index) }}
        />
      ))}
    </div>
  );
}
