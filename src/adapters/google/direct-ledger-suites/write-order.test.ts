import { describe, expect, it } from "vitest";
import {
  type Kind,
  MEANWHILE,
  type Steps,
  WRITES,
  kindOf,
  runWrite,
} from "../../../../tests/fixtures/google-adapters/ledger-writes";
import type { RestClient } from "../rest";
import { LEDGER_TAB } from "../sheets-layout";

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
  /** Whether the write was sent. The safety receipt is stored on the device exactly then. */
  readonly sent: boolean;
}
const kept = (outcome: string): Expected => ({ told: outcome, sent: false });
const sent = (outcome: string, more: Partial<Expected> = {}): Expected => ({
  told: outcome,
  sent: true,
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

  // Only the tab list failed: nothing was sent, so no receipt is stored and nothing is left in doubt.
  ["the tab list is refused", { tabs1: { reply: 401 } }, kept("not-sent: unauthorised")],
  ["the tab list is forbidden", { tabs1: { reply: 403 } }, kept("not-sent: forbidden")],
  ["the spreadsheet is gone at the tab list", { tabs1: { reply: 404 } }, kept("not-sent: not-found")],
  ["the ledger is missing from the tab list", { tabs1: { before: tabDeleted } }, kept("not-sent: not-found")],
  ["the tab list is lost", { tabs1: { reply: "lost" } }, kept(UNREACHABLE)],
  ["the tab list is busy", { tabs1: { reply: 503 } }, kept(UNREACHABLE)],
  ["the tab list is over quota", { tabs1: { reply: 429 } }, kept(UNREACHABLE)],
  ["the tab list is odd", { tabs1: { reply: 418 } }, kept(NOTHING)],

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
    expect(run.receipts).toHaveLength(expected.sent && name !== "fence" ? 1 : 0);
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

/** Holds every request of one write until the test lets Google handle it, so the test decides the order. */
async function held(name: string) {
  const prepare = WRITES[name];
  if (prepare === undefined) throw new Error(`Unknown write: ${name}`);
  const world = await prepare();
  const waiting: { readonly kind: Kind; readonly answer: (status?: number | "lost") => void }[] = [];
  const events: string[] = [];
  const rest: RestClient = (request) =>
    new Promise((resolve, reject) => {
      const kind = kindOf(request);
      events.push(`${kind} asked`);
      const answer = (status?: number | "lost"): void => {
        if (status === "lost") reject(new Error("connection lost"));
        else if (status === undefined) resolve(world.google.client(request));
        else resolve({ status, json: () => Promise.resolve({}) });
      };
      waiting.push({ kind, answer });
    });
  const outcome = world.send({
    ...world.deps,
    rest,
    beforeRevisionWrite: () => {
      events.push("receipt stored");
      return true;
    },
  });
  /** Far more turns than an answer needs to have its full effect. */
  const settle = async (): Promise<void> => {
    for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
  };
  const answer = async (kind: Kind, status?: number | "lost"): Promise<void> => {
    const index = waiting.findIndex((request) => request.kind === kind);
    const [request] = index < 0 ? [] : waiting.splice(index, 1);
    if (request === undefined) throw new Error(`No ${kind} request is waiting.`);
    request.answer(status);
    await settle();
  };
  await answer("rows");
  return { world, events, outcome, answer };
}
const PREFLIGHT = ["rows asked", "rows asked", "tabs asked"];

describe("the last look before a write", () => {
  const writes = Object.keys(WRITES).filter((name) => name !== "fence");
  it.each(writes.flatMap((name) => [[name, "rows", "tabs"] as const, [name, "tabs", "rows"] as const]))(
    "%s: is one wait, and neither the receipt nor the write goes before both answers (%s first)",
    async (name, one, other) => {
      const { events, outcome, answer } = await held(name);
      expect(events).toEqual(PREFLIGHT);
      await answer(one);
      expect(events).toEqual(PREFLIGHT);
      await answer(other);
      expect(events).toEqual([...PREFLIGHT, "receipt stored", "append asked"]);
      await answer("append");
      await answer("rows");
      if (name.endsWith("restore")) await answer("rows");
      expect((await outcome) as unknown).toMatchObject({ status: name.endsWith("restore") ? "restored" : "committed" });
    },
  );

  it("takes four waits for a save and five for a restore or a fence, which read back once more", async () => {
    const waits = async (name: string): Promise<number> => (await runWrite(name, {})).waits;
    expect(await Promise.all(["record", "dated record", "attach", "recover", "backfill", "revise"].map(waits))).toEqual(
      [4, 4, 4, 4, 4, 4],
    );
    expect(await Promise.all(["fence", "restore", "dated restore"].map(waits))).toEqual([5, 5, 5]);
  });

  it.each([
    ["the rows changed", undefined, { status: "stale" }],
    ["the sign-in expired", 401, { status: "not-sent", failure: "unauthorised" }],
  ] as const)(
    "reports at once that %s, and a later failure of the tab list goes unheard",
    async (_, status, expected) => {
      const { world, events, outcome, answer } = await held("dated record");
      if (status === undefined) MEANWHILE.rowAdded(world);
      await answer("rows", status);
      // The tab list is still unanswered here.
      expect(await outcome).toEqual(expected);
      await answer("tabs", "lost");
      expect(events).toEqual(PREFLIGHT);
    },
  );

  it.each([
    // The listed tab is gone: Google refuses its number, and the new tab of that name takes no rows.
    ["deleted", MEANWHILE.tabReplaced, 0],
    // The listed tab is still there under another name: the rows land in it, where nothing reads them as history.
    ["renamed", MEANWHILE.tabSwapped, 1],
  ] as const)(
    "leaves a tab it never listed alone when the listed one was %s before the rows were read again",
    async (_, swap, landed) => {
      const { world, outcome, answer } = await held("revise");
      const { google, workbookId } = world;
      const before = JSON.stringify(google.tab(workbookId, LEDGER_TAB)?.rows);
      const commits = () =>
        [...(google.workbooks.get(workbookId)?.values() ?? [])]
          .flatMap((tab) => tab.rows)
          .filter((row) => row[1] === "COMMIT");
      await answer("tabs");
      swap(world);
      const saved = commits().length;
      await answer("rows");
      await answer("append");
      await answer("rows");
      // Never "saved" and never "not saved": the person is asked to check.
      expect(await outcome).toMatchObject({ status: "unknown" });
      expect(JSON.stringify(google.tab(workbookId, LEDGER_TAB)?.rows)).toBe(before);
      expect(commits()).toHaveLength(saved + landed);
    },
  );
});
