import type { JSX } from "preact";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { CHECKPOINT_MARK } from "../../shared/ui/drawings/icon-drawings";
import type { PlottedSeries } from "./line-chart-geometry";
import { seriesClass } from "./line-chart-layout";
import { fundStyle } from "../fund-color";
import { Button } from "../../shared/controls/actions/button";
import "./chart-legend.css";

/**
 * The key to a series: a length of its line, or a diamond for a checkpoint series. Longer over a chart than on a button.
 * Drawn at its own size, so the line is as thick and its dashes as long as they say.
 */
export function SeriesSwatch(props: { readonly markers?: boolean; readonly short?: boolean }): JSX.Element {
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
    >
      <line x1="0" x2={length} y1="4" y2="4" />
    </svg>
  );
}

export function ChartLegend(props: {
  readonly series: readonly PlottedSeries[];
  readonly highlight: string | null;
  readonly onHighlight: (id: string) => void;
}): JSX.Element {
  return (
    <ul class="chart-legend">
      {props.series.map((entry, index) =>
        entry.muted ? null : (
          <li
            key={entry.id}
            class={`chart-legend-item ${seriesClass(index, entry)}`}
            style={fundStyle(entry.fundColor)}
          >
            <Button
              level="bare"
              class="chart-legend-button"
              aria-pressed={props.highlight === entry.id}
              aria-label={`Highlight ${entry.label}`}
              onClick={() => {
                props.onHighlight(entry.id);
              }}
            >
              <SeriesSwatch markers={entry.markers} short />
              <span class="chart-legend-name" data-name={entry.label}>
                {entry.label}
              </span>
            </Button>
          </li>
        ),
      )}
    </ul>
  );
}

/**
 * The highlight buttons in a panel of their own, for a chart that offers no tools; the chart's own note follows. A panel
 * above the page, so the long fund list never makes the card, or the card beside it, taller.
 */
export function ChartHighlightDetails(props: {
  readonly legend: JSX.Element;
  readonly note: string | undefined;
}): JSX.Element {
  return (
    <CardDialog class="chart-table chart-highlight" summary="Chart lines">
      {props.legend}
      {props.note !== undefined && <p class="chart-note">{props.note}</p>}
    </CardDialog>
  );
}
