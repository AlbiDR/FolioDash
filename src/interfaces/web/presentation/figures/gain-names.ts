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

/**
 * The value and the total gain where they head the same rows as the period gains, under a "Portfolio" heading that says
 * whose value it is. They have no middle length, so they keep the whole name there and turn short with MoM, YtD and YoY.
 */
export const ROW_VALUE = ["Portfolio value", "Portfolio value", "Value"] as const satisfies StagedWords;
export const ROW_TOTAL_GAIN = [TOTAL_GAIN[0], TOTAL_GAIN[0], TOTAL_GAIN[1]] as const satisfies StagedWords;
/** Every row of that table, which change length together. */
export const ROW_NAMES: readonly StagedWords[] = [ROW_VALUE, ROW_TOTAL_GAIN, ...PERIOD_GAINS];
