import { MONTH_GAIN } from "../../presentation/figures/gain-names";
import { fullWords } from "../../shared/ui/words/length-stages";
import type { JSX } from "preact";
import { useMemo, useRef } from "preact/hooks";
import type { IsoDate } from "../../../../core/values/iso-date";
import { MonthlyBars } from "../../presentation/charts/monthly-bars";
import { euroAxisLabel, euroLabel } from "./model/chart/chart-data";
import type { ChartRange } from "./model/chart/chart-range";
import type { dashboardFor } from "./model/dashboard-data";
import { monthChange } from "./model/month-change/month-change";
import type { OverviewModel } from "./model/overview-model";
import { MonthByFund, MonthChangeHeader } from "./month-change-rows";
import { useFirstArrival } from "../../presentation/charts/motion/use-first-arrival";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { useKept } from "../../shared/hooks/use-kept";
import { Card } from "../../shared/controls/cards/card";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useStepCamera } from "../../shared/motion/step/step-camera";

/** What another month changes. "By fund" and the bars are the same in every month, so they stand still. */
const MONTH_PARTS = [".month-change-label", ".month-change-amount", ".month-change-percent", ".month-fund-list > li"];

/** A short axis label with its sign, for example `+2k`; zero is left bare by the chart. */
const signedAxisLabel = (value: number): string => `${value > 0 ? "+" : ""}${euroAxisLabel(value)}`;

/**
 * The Month on month gain card (portfolio-mobile-redesign.md): the chosen month's change, the funds it came from,
 * and the bars of every month in the period, the chosen one bright. The latest month is chosen until a bar is tapped,
 * and a bar that leaves the period lets go. It replaces the old What moved card, whose rows are the By fund rows here.
 */
export function MonthlyChangeCard(props: {
  readonly model: OverviewModel;
  readonly range: ChartRange;
  readonly bars: ReturnType<typeof dashboardFor>["bars"];
}): JSX.Element {
  const [chosen, setChosen] = useKept<string | null>("monthly-change", null);
  const change = useMemo(() => monthChange(props.model, chosen as IsoDate | null), [props.model, chosen]);
  const month = change?.key ?? "";
  const card = useRef<HTMLElement>(null);
  const funds = useRef<HTMLDivElement>(null);
  const arriving = useFirstArrival(month);
  // The rows' room takes the clock of the words in it, and the plot below takes its share of it (use-chart-size.ts).
  useHeightGlide(funds, month, Infinity, ["--time-notice", "--ease-morph"]);
  useStepCamera(card, month, MONTH_PARTS, usePrivacy());
  // The month in progress is the last row, until its last day is known; its bar sits after a divider.
  const { now } = props.model;
  const lastMonth = now?.months.at(-1)?.date ?? null;
  const pending =
    now?.headline.inProgress === true && props.bars.some((bar) => bar.key === lastMonth) ? lastMonth : null;
  return (
    <Card
      ref={card}
      class="cell-6 monthly-card"
      title={fullWords(MONTH_GAIN)}
      titleId="monthly-change-title"
      level={3}
      focusable
    >
      <MonthlyBars
        id="monthly-bars"
        title={MONTH_GAIN}
        valueLabel="Gain"
        description="Bars for the month on month gain: above the line is a gain, below is a loss."
        bars={props.bars}
        updateKey={props.range}
        formatValue={euroLabel}
        formatAxisValue={signedAxisLabel}
        note="Tap a bar to see that month, by fund. Each month runs from the last day of the month before to its own last day. The value on that day is your statement's, otherwise the market's, otherwise an estimate. The first month has no bar."
        pendingKey={pending}
        chosen={chosen}
        onChoose={setChosen}
        figures={
          change === null ? (
            <></>
          ) : (
            <>
              <MonthChangeHeader change={change} />
              <MonthByFund change={change} box={funds} arriving={arriving} />
            </>
          )
        }
        figuresKey={month}
        fillHeight
      />
    </Card>
  );
}
