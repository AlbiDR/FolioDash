import type { JSX } from "preact";
import type { ShareSegment } from "./model/share-segments";

/**
 * The Holdings share bar (portfolio-mobile-redesign.md, Holdings): one segment per held fund, as wide as the fund's
 * share and in the fund's own colour, directly under the card's header. It replaces the Allocation ring. It is a
 * picture of what each fund's Share figure already says, so it is hidden from assistive technology; the exact shares
 * are in every fund's own row.
 */
export function HoldingsShareBar(props: { readonly segments: readonly ShareSegment[] }): JSX.Element | null {
  if (props.segments.length === 0) return null;
  return (
    <div class="holdings-share" aria-hidden="true">
      {props.segments.map((segment) => (
        <span key={segment.isin} class={`fund-${String(segment.slot)}`} style={{ flexGrow: segment.share }} />
      ))}
    </div>
  );
}
