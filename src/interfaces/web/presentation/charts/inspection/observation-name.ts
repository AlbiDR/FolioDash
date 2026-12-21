import { formatDateDigits, type IsoDate } from "../../../../../core/values/iso-date";

/**
 * How a chart names one observation wherever it is read (the date pill, the readout, the slider and
 * the values table): the calendar day first, then what the observation is, for example `01 November 2026` and
 * `October 2026 close`, or `14 March 2026` and `Estimated`. Every kind takes this one shape, so moving between kinds
 * never changes the popups' size or layout. `kind` is null only on a chart whose observations have no kinds at all.
 */
export interface ObservationName {
  readonly date: string;
  /** The calendar day `date` names, shown in fixed slots (chart-day.tsx); absent where the name is not a day. */
  readonly day?: IsoDate;
  readonly kind: string | null;
}

/** Names an observation that is a calendar day, in the two-digit form every chart reads. */
export function dayName(day: IsoDate, kind: string | null): ObservationName {
  return { date: formatDateDigits(day), day, kind };
}

/** The name as one phrase, for the slider's spoken value. */
export function spokenName(name: ObservationName): string {
  return name.kind === null ? name.date : `${name.date}, ${name.kind}`;
}

/** What a chart says where a figure has no value to show: a fund not held yet, a day between statements, a month with no comparison. */
export const NOT_KNOWN = "Not known";

/** What a chart names a day on which its subject is not held at all, in place of the kind of observation. */
export const NO_HOLDING = "No holding";
