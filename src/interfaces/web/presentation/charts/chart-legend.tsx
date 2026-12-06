import type { JSX } from "preact";
import type { PlottedSeries } from "./line-chart-geometry";
import { styleClass } from "./line-chart-layout";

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
            class={`chart-legend-item ${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}`}
          >
            <button
              type="button"
              class="chart-legend-button"
              aria-pressed={props.highlight === entry.id}
              aria-label={`Highlight ${entry.label}`}
              onClick={() => {
                props.onHighlight(entry.id);
              }}
            >
              <svg class="chart-swatch" viewBox="0 0 32 8" aria-hidden="true">
                {entry.markers ? (
                  <rect class="checkpoint-swatch" x="12" y="0" width="8" height="8" transform="rotate(45 16 4)" />
                ) : (
                  <line x1="0" x2="32" y1="4" y2="4" />
                )}
              </svg>
              {entry.label}
            </button>
          </li>
        ),
      )}
    </ul>
  );
}
