import type { JSX } from "preact";
import type { ChartGeometry, PlottedSeries } from "../line-chart-geometry";
import { AreaFade, LineFade } from "./chart-fades";

/** The value line drawn through every statement with the days between them filled, beside the recorded one. */
export interface FilledLine {
  readonly paths: readonly string[];
  readonly areas: readonly string[];
}

/**
 * A series' line and the area under the first one. Where a filled line is offered, both lines are drawn and the
 * series group's `data-line` shows one, so switching crossfades. Their shapes are keyed by position, not by their
 * drawing, so they keep their elements when the axes change and the crossfade is not cut short.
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
  const shape = filled === null ? "" : " recorded-shape";
  const keyed = (d: string, at: number, kind: string): string =>
    filled === null ? d : `recorded-${kind}-${String(at)}`;
  const first = props.fillFirst && props.index === 0;
  return (
    <>
      {plain && <LineFade id={fade} plot={props.plot} />}
      {first && <AreaFade id={`${props.id}-area-fade`} />}
      {(first ? entry.areas : []).map((d, at) => (
        <path key={keyed(d, at, "area")} class={`area${shape}`} d={d} style={area} />
      ))}
      {(first && filled !== null ? filled.areas : []).map((d, at) => (
        <path key={`filled-area-${String(at)}`} class="area filled-shape" d={d} style={area} />
      ))}
      {entry.paths.map((d, at) => (
        <path key={keyed(d, at, "line")} class={`line${shape}`} d={d} fill="none" {...stroke} />
      ))}
      {(filled === null ? [] : filled.paths).map((d, at) => (
        <path key={`filled-line-${String(at)}`} class="line filled-shape" d={d} fill="none" {...stroke} />
      ))}
    </>
  );
}
