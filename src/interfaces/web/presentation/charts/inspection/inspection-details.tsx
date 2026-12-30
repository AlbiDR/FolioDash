import { memo } from "preact/compat";
import { useContext, useState } from "preact/hooks";
import type { ComponentChildren, JSX } from "preact";
import { CardDialog } from "../../../shared/controls/dialog/card-dialog";
import { LengthStages, fullWords, stagesOf, type StagedWords } from "../../../shared/ui/words/length-stages";
import type { ChartSeries } from "../line-chart-geometry";
import { ChartDay } from "./chart-day";
import { ChartOffer } from "./chart-offer";
import type { ObservationName } from "./observation-name";

/** What one observation of a chart is: a recorded date (the default) or a month. Words in the tools and table follow it. */
export type InspectionStep = "date" | "month";

export const ChartValuesTable = memo(function ChartValuesTable(props: {
  readonly id: string;
  readonly title: string;
  readonly step?: InspectionStep;
  readonly series: readonly ChartSeries[];
  readonly times: readonly number[];
  /** Names each row as the popups name it: the exact day, then what the observation is. */
  readonly nameObservation: (time: number) => ObservationName;
  readonly show: (value: number) => string;
}): JSX.Element {
  const { times, show } = props;
  const months = props.step === "month";
  const headingId = `${props.id}-values-heading`;
  const valueSeries = props.series.filter((entry) => !entry.markers);
  const checkpointSeries = props.series.find((entry) => entry.markers);
  // A checkpoint is a portfolio valuation, not an additional measure. Its value
  // therefore belongs in the existing portfolio-value column.
  const checkpointTargetId = valueSeries.find((entry) => entry.id === "value")?.id ?? valueSeries[0]?.id;
  return (
    <section class="chart-values" aria-labelledby={headingId}>
      <div class="chart-values-heading">
        <h3 id={headingId}>Recorded values</h3>
        <p>
          {months
            ? "Every plotted month in the selected range. An empty cell means the value is unavailable."
            : "Every plotted date in the selected range. An empty cell means no observation for that series on that date."}
        </p>
      </div>
      <div class="chart-values-scroll" role="region" aria-label={`${props.title}: values table`} tabIndex={0}>
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              {valueSeries.map((entry) => (
                <th key={entry.id} scope="col">
                  {entry.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {times.map((time) => (
              <ChartValuesRow
                key={time}
                time={time}
                series={valueSeries}
                checkpointSeries={checkpointSeries}
                checkpointTargetId={checkpointTargetId}
                name={props.nameObservation(time)}
                show={show}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});

function ChartValuesRow(props: {
  readonly time: number;
  readonly series: readonly ChartSeries[];
  readonly checkpointSeries: ChartSeries | undefined;
  readonly checkpointTargetId: string | undefined;
  readonly name: ObservationName;
  readonly show: (value: number) => string;
}): JSX.Element {
  const checkpoint = props.checkpointSeries?.points.find((point) => point.time === props.time);
  return (
    <tr>
      <th scope="row">
        {props.name.day === undefined ? (
          <ChartDate label={props.name.date} />
        ) : (
          <ChartDay day={props.name.day} month="long" class="chart-date-primary" />
        )}
        {props.name.kind !== null && <span class="table-note">{props.name.kind}</span>}
      </th>
      {props.series.map((entry) => {
        const point =
          entry.points.find((candidate) => candidate.time === props.time) ??
          (entry.id === props.checkpointTargetId ? checkpoint : undefined);
        return (
          <td key={entry.id} data-label={entry.label}>
            {point?.value === undefined || point.value === null ? (
              // Empty to the eye, so a gap never reads as a minus sign, and named for a screen reader.
              <span class="visually-hidden">No statement on this date</span>
            ) : (
              props.show(point.value)
            )}
          </td>
        );
      })}
    </tr>
  );
}

/** Keeps an abbreviated month and year in fixed visual columns while retaining their natural spoken order. */
export function ChartDate(props: { readonly label: string }): JSX.Element {
  const date = /^(.*) (\d{2})$/.exec(props.label);
  if (date === null) return <span class="chart-date-primary">{props.label}</span>;
  return (
    <span class="chart-date-primary chart-date-columns">
      <span>{date[1]}</span>
      <span class="chart-date-year">{date[2]}</span>
    </span>
  );
}

/** The panel's heading: the chart's name in each of its lengths, and at last the words of the row that opened it. */
function detailsTitle(title: StagedWords): StagedWords {
  const [longest, ...shorter] = stagesOf(title).map((name) => `${name}: chart details`);
  return [longest ?? "Chart details", ...shorter, "Chart details"];
}

/**
 * The chart tools and the complete, accessible data view, behind one disclosure. Every chart read by pointing uses it,
 * so the help and the values table read and behave the same in every card. Its reset is not here: a ResetView beside the
 * chart appears while the chart is off its default view.
 */
export function ChartInspectionDetails(props: {
  readonly id: string;
  readonly title: StagedWords;
  readonly step?: InspectionStep;
  readonly note?: string;
  readonly legend?: ComponentChildren;
  /** How this chart is explored by keyboard and pointer; the slider and Escape by default. */
  readonly hint?: string;
  /** A closing note on the tools, for example how the legend highlights a line. */
  readonly toolNote?: string;
  readonly series: readonly ChartSeries[];
  readonly times: readonly number[];
  readonly nameObservation: (time: number) => ObservationName;
  readonly show: (value: number) => string;
}): JSX.Element {
  // The values table is the largest part of a chart card (a row for every plotted date) and sits behind a closed row, so
  // it is built when the row is first opened and kept afterwards. This halves what the Portfolio mounts when it opens.
  const [opened, setOpened] = useState(false);
  const offer = useContext(ChartOffer);
  return (
    <>
      {offer}
      <CardDialog
        class="chart-table"
        summary="Chart details"
        title={<LengthStages words={detailsTitle(props.title)} />}
        onOpening={() => {
          setOpened(true);
        }}
      >
        <div class="chart-tools">
          <div class="chart-tools-heading">
            <h3>Chart tools</h3>
            {props.note !== undefined && <p class="chart-note">{props.note}</p>}
          </div>
          {props.legend}
          <p class="hint chart-inspection-hint">
            {props.hint ??
              `Explore ${props.step === "month" ? "months" : "dates"} with the slider. Escape, or the reset icon beside the chart, returns it to its default view.`}
          </p>
          {props.toolNote !== undefined && <p class="chart-tool-note">{props.toolNote}</p>}
        </div>
        {opened && (
          <ChartValuesTable
            id={props.id}
            title={fullWords(props.title)}
            {...(props.step === undefined ? {} : { step: props.step })}
            series={props.series}
            times={props.times}
            nameObservation={props.nameObservation}
            show={props.show}
          />
        )}
      </CardDialog>
    </>
  );
}
