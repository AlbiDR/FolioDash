import type { JSX, Ref } from "preact";
import { chartArrivalClass, chartArrivalOrder } from "../motion/recipe";

/** One part of a share bar: its key, its share (any positive weight), and the class and style that give it its color. */
export interface ShareBarSegment {
  readonly key: string;
  readonly share: number;
  readonly class: string;
  readonly style?: Readonly<Record<string, string>>;
  /** The segment whose row is pointed at or focused stands out while the others step back. */
  readonly active?: boolean;
}

/**
 * The one share bar: a single row of segments, each as wide as its share, in its own colour, separated by a hairline gap
 * with the same small corner on every piece. Portfolio's Holdings draws each fund with it and Expenses draws each expense label. It is a
 * picture of figures the rows beside it already state, so it is hidden from assistive technology.
 *
 * On arrival the segments either grow one after another from their own left edge (`segments`, the chart arrival recipe)
 * or the whole bar wipes in from the left as one element (`whole`), for a screen whose arrival budget leaves room for
 * one more animated element and not five. Both stop under reduced motion.
 *
 * @catalogue Charts
 * @instead a stacked bar made by hand
 */
export function ShareBar(props: {
  readonly segments: readonly ShareBarSegment[];
  readonly class?: string;
  readonly arrival?: "segments" | "whole" | "none";
  /** Set while one segment is pointed at, so the others can step back. */
  readonly pointing?: boolean;
  readonly barRef?: Ref<HTMLDivElement>;
}): JSX.Element | null {
  if (props.segments.length === 0) return null;
  const arrival = props.arrival ?? "segments";
  return (
    <div
      {...(props.barRef === undefined ? {} : { ref: props.barRef })}
      class={`share-bar${arrival === "whole" ? " share-bar-wipe" : ""}${props.class === undefined ? "" : ` ${props.class}`}`}
      aria-hidden="true"
      data-pointing={props.pointing === true ? "" : undefined}
    >
      {props.segments.map((segment, index) => (
        <span
          key={segment.key}
          class={arrival === "segments" ? `${segment.class} ${chartArrivalClass("segment")}` : segment.class}
          data-empty={segment.share > 0 ? undefined : ""}
          data-active={segment.active === true ? "" : undefined}
          style={{
            ...segment.style,
            flexGrow: segment.share,
            ...(arrival === "segments" ? chartArrivalOrder(index) : {}),
          }}
        />
      ))}
    </div>
  );
}
