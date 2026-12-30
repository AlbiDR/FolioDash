export type Tone = "gain" | "loss";

/**
 * Whether a figure reads as a gain or a loss. Zero and a missing figure are neither, so they take no colour anywhere:
 * an amount, a percentage, a returns cell, a trail point or a monthly bar. The sign carries the same meaning in text, so
 * colour is never the only cue.
 *
 * @catalogue Amounts and privacy
 * @instead choosing the gain or loss colour by comparing with zero
 */
export function toneOf(value: number | null | undefined): Tone | null {
  if (value === null || value === undefined || value === 0) return null;
  return value > 0 ? "gain" : "loss";
}

/** The class for `toneOf`: "gain", "loss", or an empty string where there is no tone. */
export function toneClass(value: number | null | undefined): string {
  return toneOf(value) ?? "";
}
