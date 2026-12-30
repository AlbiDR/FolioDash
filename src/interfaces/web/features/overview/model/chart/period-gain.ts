import type { IsoDate } from "../../../../../../core/values/iso-date";
import { type EuroCents, subtractCents } from "../../../../../../core/values/money";
import type { RangeWindow } from "./chart-range";
import type { RangeLead } from "./range-lead";

export interface PeriodGain {
  /** The day the gain is counted from, or null when it is the whole gain. */
  readonly since: IsoDate | null;
  /** Null where it cannot be known. */
  readonly cents: EuroCents | null;
}

const gainOf = (value: EuroCents | null | undefined, invested: EuroCents | null | undefined): EuroCents | null =>
  value == null || invested == null ? null : subtractCents(value, invested);

/**
 * What was gained in a chart's range: the gain now less the gain on the day the range starts. Money paid in or taken out
 * is no gain. Where that day's net invested is not known, because money moved around it, the gain is counted from the
 * first statement inside the range, and the day it names says so.
 */
export function periodGain(
  range: RangeWindow & { readonly lead: RangeLead | null },
  history: {
    readonly dates: readonly IsoDate[];
    readonly values: readonly (EuroCents | null)[];
    readonly invested: readonly (EuroCents | null)[];
  },
  now: { readonly date: IsoDate; readonly gain: EuroCents },
): PeriodGain {
  const { from, lead } = range;
  const gainAt = (index: number): EuroCents | null => gainOf(history.values[index], history.invested[index]);
  const first = history.dates.findIndex((_, index) => gainAt(index) !== null);
  if (from === null || first < 0 || (history.dates[first] ?? from) >= from) return { since: null, cents: now.gain };
  const measured = (since: IsoDate, gain: EuroCents): PeriodGain => ({
    since,
    cents: subtractCents(now.gain, gain),
  });
  const atLead = gainOf(lead?.value, lead?.invested);
  if (lead !== null && atLead !== null) return measured(lead.date, atLead);
  const inside = history.dates.findIndex((date, index) => date >= from && date < now.date && gainAt(index) !== null);
  const since = history.dates[inside];
  const gain = gainAt(inside);
  return since === undefined || gain === null ? { since: lead?.date ?? from, cents: null } : measured(since, gain);
}
