import type { JSX } from "preact";
import { useMemo, useState } from "preact/hooks";
import type { IsoDate } from "../../../../core/values/iso-date";
import { MonthlyBars } from "../../presentation/charts/monthly-bars";
import { euroAxisLabel, euroLabel } from "./model/chart/chart-data";
import type { ChartRange } from "./model/chart/chart-range";
import type { dashboardFor } from "./model/dashboard-data";
import { monthChange } from "./model/month-change/month-change";
import type { OverviewModel } from "./model/overview-model";
import { MonthByFund, MonthChangeHeader } from "./month-change-rows";
import { Card } from "../../shared/controls/cards/card";

/** A short axis label with its sign, for example `+2k`; zero is left bare by the chart. */
const signedAxisLabel = (value: number): string => `${value > 0 ? "+" : ""}${euroAxisLabel(value)}`;

/**
 * The Monthly change in gain card (portfolio-mobile-redesign.md): the chosen month's change, the funds it came from,
 * and the bars of every month in the period, the chosen one bright. The latest month is chosen until a bar is tapped,
 * and a bar that leaves the period lets go. It replaces the old What moved card, whose rows are the By fund rows here.
 */
export function MonthlyChangeCard(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly bars: ReturnType<typeof dashboardFor>["bars"];
}): JSX.Element {
  const [chosen, setChosen] = useState<string | null>(null);
  const change = useMemo(() => monthChange(props.model, chosen as IsoDate | null), [props.model, chosen]);
  // The month in progress is the last row, until a statement closes it; its bar sits after a divider.
  const lastMonth = props.model.months.at(-1)?.date ?? null;
  const pending = props.model.headline.inProgress && props.bars.some((bar) => bar.key === lastMonth) ? lastMonth : null;
  return (
    <Card class="cell-6 monthly-card" title="Monthly change in gain" titleId="monthly-change-title" level={3} focusable>
      <MonthlyBars
        id="monthly-bars"
        title="Change in gain"
        valueLabel="Change"
        description="Bars for the change in gain each month: above the line is a gain, below is a loss."
        bars={props.bars}
        updateKey={props.range}
        formatValue={euroLabel}
        formatAxisValue={signedAxisLabel}
        note="Tap a bar to see that month, by fund. A month has no bar when there is no statement from the month before it."
        pendingKey={pending}
        onChoose={setChosen}
        figures={
          change === null ? (
            <></>
          ) : (
            <>
              <MonthChangeHeader change={change} />
              <MonthByFund change={change} />
            </>
          )
        }
        fillHeight
      />
    </Card>
  );
}
