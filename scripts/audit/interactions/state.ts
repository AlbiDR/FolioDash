// Shared state of one audit run: the report rows, the problems and the counters.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { RecordedRing, Ring } from "./ring-policy.ts";

export interface RenderedControl {
  readonly id: string;
  readonly tag: string;
  readonly label: string;
  readonly family: string;
  readonly disabled: boolean;
  readonly signature: string;
  readonly duration: boolean;
  readonly animated: readonly string[];
  /** The box or the row that answers for the control inside it, when it has one. */
  readonly host: { readonly signature: string; readonly animated: readonly string[] } | null;
}
export const report: { state: string; controls: readonly RenderedControl[]; rings: readonly Ring[] }[] = [];
export const counters = { assertions: 0, controlSamples: 0, ringSamples: 0 };
export const problems: string[] = [];
/** Focus rings that were too faint when the check arrived (ring-policy.ts), and those of them this run met. */
export const recordedRings = JSON.parse(
  readFileSync(resolve("config/focus-ring-record.json"), "utf8"),
) as readonly RecordedRing[];
export const metRings = new Set<RecordedRing>();
