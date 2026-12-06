/**
 * How a chart names one observation wherever it is read (the date pill, the values card, the readout and the slider):
 * the calendar day first, then what the observation is, for example `1 November 2026` and `October 2026 close`, or
 * `14 March 2026` and `Estimated`. Every kind takes this one shape, so moving between kinds never changes the popups'
 * size or layout. `kind` is null only on a chart whose observations have no kinds at all.
 */
export interface ObservationName {
  readonly date: string;
  readonly kind: string | null;
}

/** The name as one phrase, for the slider's spoken value. */
export function spokenName(name: ObservationName): string {
  return name.kind === null ? name.date : `${name.date}, ${name.kind}`;
}
