import type { JSX } from "preact";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { CHECKPOINT_MARK } from "../../shared/ui/drawings/icon-drawings";
import type { PlottedSeries } from "./line-chart-geometry";
import { seriesClass } from "./line-chart-layout";
import { fundStyle } from "../fund-color";
import { PickMany } from "../../shared/controls/choices/pick-many";
import type { PickedLines } from "./inspection/use-picked-lines";
import "./chart-legend.css";

/**
 * The key to a series: a length of its line, or a diamond for a checkpoint series. Longer over a chart than on a button.
 * Drawn at its own size, so the line is as thick and its dashes as long as they say.
 */
export function SeriesSwatch(props: {
  readonly markers?: boolean;
  readonly short?: boolean;
  /** The line is not drawn now, so its key folds away and the name takes its place. */
  readonly away?: boolean;
}): JSX.Element {
  if (props.markers === true) {
    return (
      <svg class="chart-swatch chart-swatch-mark" viewBox="0 0 8 8" aria-hidden="true">
        <path class="checkpoint-swatch" d={CHECKPOINT_MARK} />
      </svg>
    );
  }
  const length = props.short === true ? 14 : 24;
  return (
    <svg
      class={props.short === true ? "chart-swatch chart-swatch-short" : "chart-swatch"}
      viewBox={`0 0 ${String(length)} 8`}
      aria-hidden="true"
      data-away={props.away === true ? "" : undefined}
    >
      <line x1="0" x2={length} y1="4" y2="4" />
    </svg>
  );
}

/** The names of a chart's lines, any number of which can be picked to stand out together. */
export function ChartLegend(props: {
  readonly series: readonly PlottedSeries[];
  readonly picked: PickedLines;
  readonly onPick: (id: string, on: boolean) => void;
}): JSX.Element {
  return (
    <div class="chart-legend">
      <PickMany
        picks={props.series.flatMap((entry, index) =>
          entry.muted
            ? []
            : [
                {
                  key: entry.id,
                  picked: props.picked.has(entry.id),
                  onPick: (on: boolean) => {
                    props.onPick(entry.id, on);
                  },
                  mark: (
                    <span class={`chart-legend-item ${seriesClass(index, entry)}`} style={fundStyle(entry.fundColor)}>
                      <SeriesSwatch markers={entry.markers} short />
                    </span>
                  ),
                  words: entry.label,
                },
              ],
        )}
      />
    </div>
  );
}

/**
 * The lines to pick from in a panel of their own, for a chart that offers no tools; the chart's own note follows. A panel
 * above the page, so the long fund list never makes the card, or the card beside it, taller.
 */
export function ChartLinesDetails(props: {
  readonly legend: JSX.Element;
  readonly note: string | undefined;
}): JSX.Element {
  return (
    <CardDialog class="chart-table chart-highlight" summary="Compare funds">
      {props.legend}
      {props.note !== undefined && <p class="chart-note">{props.note}</p>}
    </CardDialog>
  );
}
