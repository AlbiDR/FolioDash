import { describe, expect, it } from "vitest";
import { MEANWHILE, type Steps, WRITES, runWrite } from "../../../../tests/fixtures/google-adapters/ledger-writes";

/** An outcome in one line, with the sentence a person would read. */
function told(outcome: string | { readonly status: string; readonly failure?: string; readonly message?: string }) {
  if (typeof outcome === "string") return outcome;
  const detail = outcome.failure ?? outcome.message;
  return detail === undefined ? outcome.status : `${outcome.status}: ${detail}`;
}

const UNREACHABLE =
  "not-committed: Google could not be reached, so nothing was saved. You can safely try again." as const;
const NOTHING = "not-committed: Nothing was saved. You can safely try again." as const;
const LOST = "unknown: This may or may not have been saved. Check what happened before trying again." as const;

interface Expected {
  /** What a statement save, an attach, a recovery, a backfill and a change report. */
  readonly told: string;
  /** What the writers of the dated format report where they read back after a lost answer. */
  readonly dated?: string;
  readonly restore?: string;
  readonly fence?: string;
  /** Whether the write was sent. */
  readonly sent: boolean;
  /** Whether the safety receipt was stored on the device. */
  readonly receipt: boolean;
}
const kept = (outcome: string, receipt = false): Expected => ({ told: outcome, sent: false, receipt });
const sent = (outcome: string, more: Partial<Expected> = {}): Expected => ({
  told: outcome,
  sent: true,
  receipt: true,
  ...more,
});

/** A restore and a fence put the same outcome in their own words. */
function inTheWordsOf(name: string, expected: Expected): string {
  const { told: outcome, dated, restore, fence } = expected;
  const success = outcome === "committed" || outcome.startsWith("already-committed");
  if (name === "fence") return fence ?? (success ? "fenced" : "unknown");
  if (name.endsWith("restore")) {
    if (restore !== undefined) return restore;
    if (success) return "restored";
    if (outcome.startsWith("not-sent")) return outcome.replace("not-sent", "failed");
    if (outcome.startsWith("not-committed")) return "failed: unexpected";
    return outcome.startsWith("unknown") ? "unknown" : outcome;
  }
  return name === "dated record" || name === "revise" ? (dated ?? outcome) : outcome;
}

const { rowAdded, rowDamaged, tabDeleted, tabRenamed, tabReplaced, tabSwapped, otherDevice } = MEANWHILE;
const applied = { told: LOST, dated: "already-committed", restore: "restored" };

const CASES: readonly (readonly [string, Steps, Expected])[] = [
  ["nothing goes wrong", {}, sent("committed")],

  // The sheet changed after the first read: stale, whatever else goes wrong.
  ["a row was added", { rows2: { before: rowAdded } }, kept("stale")],
  ["a row was damaged", { rows2: { before: rowDamaged } }, kept("stale")],
  ["the tab was deleted", { rows2: { before: tabDeleted } }, kept("stale")],
  ["the tab was renamed", { rows2: { before: tabRenamed } }, kept("stale")],
  ["another device saved", { rows2: { before: otherDevice } }, kept("stale")],
  [
    "a row was added and the tab list was refused",
    { rows2: { before: rowAdded }, tabs1: { reply: 401 } },
    kept("stale"),
  ],
  [
    "a row was added and the tab list was lost",
    { rows2: { before: rowAdded }, tabs1: { reply: "lost" } },
    kept("stale"),
  ],
  [
    "another device saved and the tab list was busy",
    { rows2: { before: otherDevice }, tabs1: { reply: 503 } },
    kept("stale"),
  ],
  [
    "the tab was deleted and the tab list was lost",
    { rows2: { before: tabDeleted }, tabs1: { reply: "lost" } },
    kept("stale"),
  ],
  ["the same rows stand in a new tab of that name", { rows2: { before: tabReplaced } }, sent("committed")],
  ["the same rows stand in a new tab beside the old one", { rows2: { before: tabSwapped } }, sent("committed")],

  // The second read failed: nothing was sent, and the read's own failure is reported.
  ["the second read is refused", { rows2: { reply: 401 } }, kept("not-sent: unauthorised")],
  ["the second read is forbidden", { rows2: { reply: 403 } }, kept("not-sent: forbidden")],
  ["the spreadsheet is gone at the second read", { rows2: { reply: 404 } }, kept("not-sent: not-found")],
  ["the second read is lost", { rows2: { reply: "lost" } }, kept(UNREACHABLE)],
  ["the second read is over quota", { rows2: { reply: 429 } }, kept(UNREACHABLE)],
  ["the second read is odd", { rows2: { reply: 418 } }, kept(NOTHING)],
  ["the sign-in expired for both", { rows2: { reply: 401 }, tabs1: { reply: 401 } }, kept("not-sent: unauthorised")],
  ["both answers are lost", { rows2: { reply: "lost" }, tabs1: { reply: "lost" } }, kept(UNREACHABLE)],
  ["the read is lost and the list refused", { rows2: { reply: "lost" }, tabs1: { reply: 401 } }, kept(UNREACHABLE)],
  [
    "the read is refused and the list lost",
    { rows2: { reply: 401 }, tabs1: { reply: "lost" } },
    kept("not-sent: unauthorised"),
  ],

  // Only the tab list failed.
  ["the tab list is refused", { tabs1: { reply: 401 } }, kept("not-sent: unauthorised", true)],
  ["the tab list is forbidden", { tabs1: { reply: 403 } }, kept("not-sent: forbidden", true)],
  ["the spreadsheet is gone at the tab list", { tabs1: { reply: 404 } }, kept("not-sent: not-found", true)],
  ["the ledger is missing from the tab list", { tabs1: { before: tabDeleted } }, kept("not-sent: not-found", true)],
  ["the tab list is lost", { tabs1: { reply: "lost" } }, kept(LOST, true)],
  ["the tab list is busy", { tabs1: { reply: 503 } }, kept(LOST, true)],
  ["the tab list is over quota", { tabs1: { reply: 429 } }, kept(LOST, true)],
  ["the tab list is odd", { tabs1: { reply: 418 } }, kept(LOST, true)],

  // The write itself: only a clear refusal means nothing was saved.
  ["the write is refused", { append1: { reply: 401 } }, sent("not-sent: unauthorised")],
  ["the write is forbidden", { append1: { reply: 403 } }, sent("not-sent: forbidden")],
  ["the write never arrives", { append1: { reply: "lost" } }, sent(LOST)],
  ["the write is over quota", { append1: { reply: 429 } }, sent(LOST)],
  ["the write is odd and not applied", { append1: { reply: 400 } }, sent(LOST)],
  ["the write is odd but applied", { append1: { reply: 418, applied: true } }, sent("already-committed")],
  ["the answer to an applied write is lost", { append1: { reply: "lost", applied: true } }, sent(LOST, applied)],
  ["the answer to an applied write is a busy one", { append1: { reply: 503, applied: true } }, sent(LOST, applied)],
  ["the write lands but cannot be read back", { rows3: { reply: "lost" } }, sent(LOST, { restore: "restored" })],
  ["the tab is deleted just before the write", { append1: { before: tabDeleted } }, sent(LOST)],
  ["the tab is renamed just before the write", { append1: { before: tabRenamed } }, sent(LOST)],
  ["the tab is replaced just before the write", { append1: { before: tabReplaced } }, sent(LOST)],
  ["the tab is swapped just before the write", { append1: { before: tabSwapped } }, sent(LOST)],
  [
    "another device saves just before the write",
    { append1: { before: otherDevice } },
    sent("stale", { restore: "not-empty" }),
  ],
];

const everyWrite = CASES.flatMap(([what, steps, expected]) =>
  Object.keys(WRITES).map((name) => ({ name, what, steps, expected })),
);

describe("one guarded write, whoever asks for it", () => {
  it.each(everyWrite)("$name: $what", async ({ name, steps, expected }) => {
    const run = await runWrite(name, steps);
    expect(told(run.outcome)).toBe(inTheWordsOf(name, expected));
    expect(run.sent).toBe(expected.sent ? 1 : 0);
    // A fence has no receipt of its own: it settles the receipt of the change before it.
    expect(run.receipts).toHaveLength(expected.receipt && name !== "fence" ? 1 : 0);
  });

  it.each(Object.keys(WRITES).filter((name) => name !== "fence"))(
    "%s: sends nothing when the safety receipt cannot be stored",
    async (name) => {
      const run = await runWrite(name, {}, false);
      expect(told(run.outcome)).toBe(
        name.endsWith("restore")
          ? "failed: unexpected"
          : "not-committed: The safety receipt could not be stored. Nothing was sent.",
      );
      expect(run.sent).toBe(0);
      expect(run.after).toEqual(run.before);
    },
  );
});
