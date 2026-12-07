import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { type IsoDate, toSpreadsheetSerial } from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import { ChartInspectionDetails } from "../../presentation/charts/inspection/inspection-details";
import { dayName } from "../../presentation/charts/inspection/observation-name";
import type { ChartSeries } from "../../presentation/charts/line-chart-geometry";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { amountText } from "../../presentation/privacy/privacy-choice";
import type { OverviewKpi } from "./model/overview-model";
import { StatCard } from "./overview-cards";

/** One row of the Changes card: the change, its words, and the change it repeats, if any. */
export interface ChangeRow {
  readonly kpi: OverviewKpi;
  readonly caption: string;
  readonly unavailable: string;
  readonly sameAs?: string | undefined;
}

/**
 * The Changes card: each change with the trail of how it built up, and one "Chart tools and values" for the card. The
 * trails share it, instead of one each, so the card stays the height of its three rows: a reset that clears every
 * trail's reading and one table with a column per change, an empty cell where a change has no statement on that date.
 */
export function ChangesCard(props: { readonly rows: readonly ChangeRow[]; readonly estimated: boolean }): JSX.Element {
  const hidden = usePrivacy();
  const card = useRef<HTMLElement>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [reading, setReading] = useState<ReadonlySet<string>>(new Set());
  // One stable callback per change, so a trail tells the card only when its own reading starts or ends. Each is kept
  // by its change's label across renders: a new rows array with the same changes keeps the same callbacks.
  const callbacks = useRef(new Map<string, (now: boolean) => void>());
  const onReading = new Map(
    props.rows.map((row) => {
      const label = row.kpi.label;
      let callback = callbacks.current.get(label);
      if (callback === undefined) {
        callback = (now: boolean) => {
          setReading((current) => {
            if (current.has(label) === now) return current;
            const next = new Set(current);
            if (now) next.add(label);
            else next.delete(label);
            return next;
          });
        };
        callbacks.current.set(label, callback);
      }
      return [label, callback];
    }),
  );
  // Only rows that draw a trail have values to list: a change that repeats another shows none.
  const trails = props.rows.flatMap((row) =>
    row.sameAs === undefined && row.kpi.trail !== undefined && row.kpi.amount !== null
      ? [{ label: row.kpi.label, points: row.kpi.trail }]
      : [],
  );
  const dates = new Map<number, IsoDate>();
  const series: ChartSeries[] = trails.map((trail) => ({
    id: trail.label,
    label: trail.label,
    points: trail.points.map((point) => {
      const time = toSpreadsheetSerial(point.date);
      dates.set(time, point.date);
      return { time, value: point.change };
    }),
  }));
  const times = [...dates.keys()].sort((a, b) => a - b);
  return (
    <section ref={card} class="card period-results cell-4" aria-labelledby="changes-heading">
      <h3 id="changes-heading" class="card-title">
        Changes
      </h3>
      {props.rows.map((row) => (
        <StatCard
          key={row.kpi.label}
          kpi={row.kpi}
          caption={row.caption}
          unavailable={row.unavailable}
          sameAs={row.sameAs}
          resetSignal={resetSignal}
          onReading={onReading.get(row.kpi.label)}
        />
      ))}
      {/* Under the rows whose percentages it qualifies, so opening the tools below never strands it. */}
      {props.estimated && <p class="footnote">Cash timing affects percentage estimates</p>}
      {trails.length > 0 && (
        <ChartInspectionDetails
          id="changes"
          title="Changes"
          hint="Explore each change with its slider, from the statement it is compared with to the latest statement. Escape resets inspection."
          resetDisabled={reading.size === 0}
          onReset={() => {
            setResetSignal((count) => count + 1);
            // The reset button turns disabled, so focus moves to the first trail's slider, as on the other charts.
            card.current?.querySelector<HTMLInputElement>(".change-trail input")?.focus({ preventScroll: true });
          }}
          series={series}
          times={times}
          nameObservation={(time) => {
            const date = dates.get(time);
            return date === undefined ? { date: "", kind: null } : dayName(date, null);
          }}
          show={(value) => amountText(value as EuroCents, hidden, true)}
        />
      )}
    </section>
  );
}
