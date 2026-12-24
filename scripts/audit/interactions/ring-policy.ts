// What the control survey (survey.ts) makes of the focus rings it measured: which are too faint, and which of those the
// record in config/focus-ring-record.json already holds (STD-6: a new rule arrives with what was wrong before it, a new
// fault fails, and a repaired one leaves the record). Pure, so the tests run it in Node.

export type Theme = "light" | "dark";

/** One ring, as the page probe (ring-probe.ts) measured it. */
export interface Ring {
  readonly theme: Theme;
  /** The number the survey gave the control the ring belongs to; empty when none is near. */
  readonly control: string;
  /** The element that draws it: the control, or what it stands in. */
  readonly element: string;
  /** The selectors of the record that fit this element. */
  readonly matches: readonly string[];
  readonly contrast: number;
  /** The ring's color and the one under it. */
  readonly note: string;
}
export interface RingReport {
  readonly rings: readonly Ring[];
  readonly without: readonly { readonly theme: Theme; readonly control: string }[];
}

/** A kind of ring that was too faint when the check arrived, and is until the app is repaired. */
export interface RecordedRing {
  readonly what: string;
  readonly selector: string;
  readonly theme: Theme;
  /** The lowest contrast it had. Fainter than this is a new fault. */
  readonly contrast: number;
  /** The parts of the audit (interactions.ts) that show it. */
  readonly parts: readonly string[];
}

/** Room for a color that rounds the other way on another machine. */
const ROUNDING = 0.02;

/** The record's entry that covers a ring below `needed`, null when none does, and undefined when it is not too faint. */
export function faintRing(
  ring: Ring,
  record: readonly RecordedRing[],
  needed: number,
): RecordedRing | null | undefined {
  if (ring.contrast >= needed) return undefined;
  const covers = (entry: RecordedRing): boolean =>
    entry.theme === ring.theme && ring.matches.includes(entry.selector) && ring.contrast >= entry.contrast - ROUNDING;
  return record.find(covers) ?? null;
}

/** Entries that the parts that ran should have met and did not: the fault is repaired, or the selector fits nothing. */
export function repairedRings(
  record: readonly RecordedRing[],
  met: ReadonlySet<RecordedRing>,
  ran: readonly string[],
): RecordedRing[] {
  return record.filter((entry) => !met.has(entry) && entry.parts.some((part) => ran.includes(part)));
}
