import type { JSX } from "preact";
import type { PlottedSeries } from "../line-chart-geometry";
import { AreaShading } from "./area-shading";

/** The value line drawn through the points of the chosen step with the days between them filled. */
export interface FilledLine {
  readonly paths: readonly string[];
  readonly areas: readonly string[];
}

/**
 * A series' line and the area under the first one. Where a filled line is offered, it is the line drawn, keyed by
 * position, not by its drawing, so it keeps its elements when the axes change.
 */
export function SeriesShapes(props: {
  readonly id: string;
  readonly entry: PlottedSeries;
  readonly index: number;
  readonly fillFirst: boolean;
  readonly filled: FilledLine | null;
  /** The foot of the plot, which the fill reaches down to. */
  readonly foot: number;
}): JSX.Element {
  const { entry, filled } = props;
  const first = props.fillFirst && props.index === 0;
  return (
    <>
      {first && (
        <AreaShading id={props.id} areas={(filled ?? entry).areas} foot={props.foot} filled={filled !== null} />
      )}
      {(filled === null ? entry.paths : []).map((d) => (
        <path key={d} class="line" d={d} fill="none" />
      ))}
      {(filled === null ? [] : filled.paths).map((d, at) => (
        <path key={`filled-line-${String(at)}`} class="line filled-shape" d={d} fill="none" />
      ))}
    </>
  );
}
