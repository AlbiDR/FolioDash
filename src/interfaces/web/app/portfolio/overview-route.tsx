import type { JSX } from "preact";
import type { SessionState } from "../../../../applications/session/session-model";
import type { CheckpointMarker } from "../../../../core/portfolio/checkpoints";
import type { IsoDate } from "../../../../core/values/iso-date";
import { type ChartRange, pricedTo, resolveRange } from "../../features/overview/model/chart/chart-range";
import { fundColors } from "../../features/overview/model/fund-colors";
import type { OverviewModel } from "../../features/overview/model/overview-model";
import { OverviewView } from "../../features/overview/overview-view";
import { PriceOffer } from "./price-offer";
import type { Session } from "../session/session";

/** The Portfolio, with the offer of market prices for the days its chart estimates. */
export function OverviewRoute(props: {
  readonly data: SessionState;
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly setRange: (range: ChartRange) => void;
  readonly checkpoints: readonly CheckpointMarker[];
  readonly today: IsoDate;
  readonly session: Session;
  readonly demoId: string | null;
}): JSX.Element {
  const { data, model, setRange } = props;
  return (
    <OverviewView
      model={model}
      range={resolveRange(props.range, model.dates, pricedTo(model))}
      onRangeChange={setRange}
      checkpoints={props.checkpoints}
      today={props.today}
      pendingChange={data.pendingRevision != null}
      // One statement has no days between statements to fill.
      offer={
        model.dates.length > 1 && (
          <PriceOffer
            data={data}
            session={props.session}
            demoId={props.demoId}
            fundColors={fundColors(model.funds)}
            onSee={() => {
              // Close enough to read every day.
              setRange("3M");
            }}
          />
        )
      }
    />
  );
}
