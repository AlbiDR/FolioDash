import type { JSX } from "preact";
import type { ChartGeometry, PlottedSeries } from "../line-chart-geometry";
import { AreaFade, LineFade } from "./chart-fades";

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
  readonly plot: ChartGeometry["plot"];
  readonly entry: PlottedSeries;
  readonly index: number;
  readonly plain: boolean;
  readonly fillFirst: boolean;
  readonly filled: FilledLine | null;
}): JSX.Element {
  const { entry, filled, plain } = props;
  const fade = `${props.id}-line-fade-${String(props.index)}`;
  const area = { fill: `url(#${props.id}-area-fade)` };
  const stroke = plain ? { style: { stroke: `url(#${fade})` } } : {};
  const first = props.fillFirst && props.index === 0;
  return (
    <>
      {plain && <LineFade id={fade} plot={props.plot} />}
      {first && <AreaFade id={`${props.id}-area-fade`} />}
      {(first && filled === null ? entry.areas : []).map((d) => (
        <path key={d} class="area" d={d} style={area} />
      ))}
      {(first && filled !== null ? filled.areas : []).map((d, at) => (
        <path key={`filled-area-${String(at)}`} class="area filled-shape" d={d} style={area} />
      ))}
      {(filled === null ? entry.paths : []).map((d) => (
        <path key={d} class="line" d={d} fill="none" {...stroke} />
      ))}
      {(filled === null ? [] : filled.paths).map((d, at) => (
        <path key={`filled-line-${String(at)}`} class="line filled-shape" d={d} fill="none" {...stroke} />
      ))}
    </>
  );
}
