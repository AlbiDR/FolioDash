import type { MarketLine } from "../../../../../../core/prices/market-days";
import type { EuroCents } from "../../../../../../core/values/money";
import { utcMidnight } from "../../../../../../core/values/iso-date";
import type { EstimatedGapPath } from "../../../../presentation/charts/estimate/estimated-gap";
import type { ChartSeries } from "../../../../presentation/charts/line-chart-geometry";
import type { OverviewModel } from "../overview-model";

/** What a line chart draws: its stretches between recorded points, its lines, and every recorded observation. */
export interface LineSource {
  readonly paths: readonly EstimatedGapPath[];
  readonly series: readonly ChartSeries[];
  readonly observations: readonly ChartSeries[];
}

/**
 * The estimated stretches of a line with the days of its published prices in them, and the days since the last statement
 * after them. `paths` has the link between two days running too.
 */
function withMarketDays(
  model: Pick<OverviewModel, "dates">,
  paths: readonly EstimatedGapPath[],
  line: MarketLine | undefined,
  /** Net invested after the last statement, which stays as it was. Null where the line has none, such as a price. */
  invested: EuroCents | null,
): readonly EstimatedGapPath[] {
  if (line === undefined) return paths;
  const byStart = new Map(line.stretches.map((stretch) => [stretch.start, stretch]));
  const filled = paths.map((path): EstimatedGapPath => {
    const days = byStart.get(path.start)?.days ?? [];
    return { ...path, days, known: days };
  });
  const lastDate = model.dates.at(-1);
  const last = lastDate === undefined ? undefined : byStart.get(utcMidnight(lastDate));
  const end = last?.days.at(-1);
  if (last !== undefined && end !== undefined && filled.at(-1)?.end === last.start) {
    const cents = end.cents;
    filled.push({
      start: last.start,
      middle: last.start,
      end: end.time,
      startCents: filled.at(-1)?.endCents ?? cents,
      middleCents: cents,
      beforeCashCents: cents,
      endCents: cents,
      heldNetInvestedCents: invested,
      days: last.days,
      known: last.days,
      tail: true,
    });
  }
  return filled;
}

/** A chart's value line, day by day, with its published prices. `stepPoints` makes the chosen step of it. */
export function marketChart(
  model: Pick<OverviewModel, "dates">,
  chart: LineSource,
  line: MarketLine | undefined,
  invested: EuroCents | null,
): LineSource {
  return { ...chart, paths: withMarketDays(model, chart.paths, line, invested) };
}
