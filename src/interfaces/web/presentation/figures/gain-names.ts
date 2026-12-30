import type { StagedWords } from "../../shared/ui/words/length-stages";

/**
 * What each gain is called, in its Length Stages: one figure has one name on every screen (naming-contract.md, "Names of
 * the figures"). Draw them with `LengthStages`; a sentence or a chart takes the whole name with `fullWords`.
 */
export const TOTAL_GAIN = ["Total gain", "Gain"] as const satisfies StagedWords;
export const MONTH_GAIN = ["Month on month gain", "Month on month", "MoM"] as const satisfies StagedWords;
/** The month on month gain while the month is still running. */
export const MONTH_SO_FAR = "Month so far";
export const YEAR_TO_DATE_GAIN = ["Year to date gain", "Year to date", "YtD"] as const satisfies StagedWords;
export const YEAR_GAIN = ["Year on year gain", "Year on year", "YoY"] as const satisfies StagedWords;

/** The gains over a period, which stand under each other and so change length together (`beside`). */
export const PERIOD_GAINS: readonly StagedWords[] = [MONTH_GAIN, YEAR_TO_DATE_GAIN, YEAR_GAIN];
