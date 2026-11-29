import type { IsoDate } from "../../../../../core/values/iso-date";

/** Cues on a month column: a rule where the reported year changes, and a tint on the month chosen below. */
export function columnClass(periods: readonly IsoDate[], position: number, selected: number): string {
  const previous = periods[position - 1];
  const yearStart = previous !== undefined && previous.slice(0, 4) !== periods[position]?.slice(0, 4);
  return [yearStart ? "matrix-year-start" : "", position === selected ? "matrix-selected" : ""]
    .filter((name) => name !== "")
    .join(" ");
}
