// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { command, euros } from "../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  ISIN,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { chooseFile, notices, offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { HistoryView } from "../history-view";

// Every word, title, level, look and button of the notices the history file import shows for each outcome. Pinned on
// the screen's own notices before the shared SaveOutcome took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const FILE = JSON.stringify({
  kind: "foliodash-history",
  version: 1,
  statements: [
    {
      commandId: "synthetic-history-1",
      date: "2026-01-31",
      statement: statementOf(1000),
      commands: [command(ISIN, "Start", { openingNetInvested: euros(900) })],
      source: { sheetName: "Synthetic sheet", sheet: { rows: [], date1904: false } },
    },
  ],
});

/** A save goes into an empty ledger, an attachment into one that already holds the month. */
async function runWith(
  kind: "save" | "attach",
  result: () => RecordResult | Promise<RecordResult>,
  check?: () => CheckResult | Promise<CheckResult>,
) {
  const { save } = answeringSave(result, check);
  const ledger = kind === "save" ? EMPTY_LEDGER : oneMonth();
  const connect = (connected: boolean): void => {
    render(
      <HistoryView
        ledger={ledger}
        {...(connected ? { save } : {})}
        workbookId={connected ? WORKBOOK : undefined}
        onLedger={() => undefined}
      />,
      host,
    );
  };
  connect(true);
  await settle();
  await chooseFile(host, "#history-file", FILE);
  await expect.poll(() => offers(host)).toHaveLength(1);
  await press(
    host,
    kind === "save" ? "Save 1 new month and attach bank statements" : "Check and attach bank statements",
  );
  return { connect };
}
const now = (): string[][] => notices(host);

const ERROR = "review-problem (alert)";
/** A result nobody can answer for yet is a quiet card, never an error. */
const UNKNOWN = "notice notice-unknown (alert)";
const CHECK = "button: Check what happened";
const CHECKING = "button: Checking the save… (disabled)";
const DO_NOT_REPEAT = "p: Do not try again yet. Checking only reads your spreadsheet and changes nothing.";
const CONNECT_FIRST = "p: Do not try again yet. Connect your spreadsheet first, then look in your history for this.";
const DISCONNECTED = [
  "notice notice-warning (status)",
  "p: Connect to your spreadsheet on the Your data screen first. Nothing can be saved until then.",
];

const stopped = (look: string, words: string, ...rest: string[]): string[][] => [
  [
    look,
    "h3: Paused at the first statement",
    `p: Statement dated 31 January 2026: ${words} Nothing after it was attempted.`,
    ...rest,
  ],
];
const RESUME = "p: Choose the file again to resume from what your spreadsheet holds.";
const attachment = (look: string, title: string, words: string, ...rest: string[]): string[][] => [
  [look, `h3: ${title}`, `p: ${words}`, ...rest],
];
const NOT_ATTACHED = "The bank statements were not attached";
const NOT_KNOWN = "The result is not known yet";
const NOT_RELOADED = "Saved, but not reloaded";
const AGAIN = "p: Choose the file again to try again.";

const WORDS = {
  unknown: "Synthetic lost answer.",
  "saved-not-reloaded":
    "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
  "not-saved": "Synthetic refusal. Nothing from this statement was saved.",
  stale: "Your history changed after this review, so this was not saved. Review it again with the latest data.",
  rejected: "Your spreadsheet did not accept this, so nothing from this statement was saved. Synthetic rule.",
  damaged:
    "Synthetic damage. Nothing from this statement was saved. Do not save anything else until your history is restored.",
} as const;
/** Nothing is sent before an attachment, so it can say that nothing at all was saved. */
const ATTACH_WORDS = {
  ...WORDS,
  "not-saved": "Synthetic refusal. Nothing was saved.",
  rejected: "Your spreadsheet did not accept this, so nothing was saved. Synthetic rule.",
  damaged: "Synthetic damage. Nothing was saved. Do not save anything else until your history is restored.",
} as const;

/** Only a confirmed save is a success. The status around it speaks it once. */
const done = (what: string): string[][] => [
  [
    "notice notice-success (static)",
    `p: Done: ${what} saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.`,
  ],
];

type Pinned<T extends { readonly status: string }> = Readonly<Record<T["status"], string[][]>>;
const AFTER_WRITE: Readonly<Record<"save" | "attach", Pinned<RecordResult>>> = {
  save: {
    recorded: done("1 month"),
    unknown: stopped(UNKNOWN, WORDS.unknown, DO_NOT_REPEAT, CHECK),
    "saved-not-reloaded": stopped(UNKNOWN, WORDS["saved-not-reloaded"], CHECK),
    "not-saved": stopped(ERROR, WORDS["not-saved"], RESUME),
    stale: stopped(ERROR, WORDS.stale, RESUME),
    rejected: stopped(ERROR, WORDS.rejected, RESUME),
    damaged: stopped(ERROR, WORDS.damaged, RESUME),
  },
  attach: {
    recorded: done("1 bank statement attached, 0 months"),
    unknown: attachment(UNKNOWN, NOT_KNOWN, ATTACH_WORDS.unknown, DO_NOT_REPEAT, CHECK),
    "saved-not-reloaded": attachment(UNKNOWN, NOT_RELOADED, ATTACH_WORDS["saved-not-reloaded"], CHECK),
    "not-saved": attachment(ERROR, NOT_ATTACHED, ATTACH_WORDS["not-saved"], AGAIN),
    stale: attachment(ERROR, NOT_ATTACHED, ATTACH_WORDS.stale, AGAIN),
    rejected: attachment(ERROR, NOT_ATTACHED, ATTACH_WORDS.rejected, AGAIN),
    damaged: attachment(ERROR, NOT_ATTACHED, ATTACH_WORDS.damaged, AGAIN),
  },
};
const LOST = {
  save: stopped(
    UNKNOWN,
    "This may or may not have been saved. Check what happened before trying again.",
    DO_NOT_REPEAT,
    CHECK,
  ),
  attach: attachment(
    UNKNOWN,
    NOT_KNOWN,
    "This may or may not have been saved. Check what happened before trying again.",
    DO_NOT_REPEAT,
    CHECK,
  ),
};
/** With no spreadsheet to ask, neither invites another try: the save may have arrived, and the file field stays locked. */
const CUT_OFF = {
  save: (status: "unknown" | "saved-not-reloaded") => [DISCONNECTED, ...stopped(UNKNOWN, WORDS[status], CONNECT_FIRST)],
  attach: (status: "unknown" | "saved-not-reloaded") => [
    DISCONNECTED,
    ...attachment(UNKNOWN, status === "unknown" ? NOT_KNOWN : NOT_RELOADED, ATTACH_WORDS[status], CONNECT_FIRST),
  ],
};
const NOT_RECORDED = {
  save: "p: Your spreadsheet shows this was not saved. You can safely try again. Choose the file again to resume from there.",
  attach: "p: Your spreadsheet shows this was not saved. You can safely try again. Choose the file again.",
};

describe.each(["save", "attach"] as const)("%s", (kind) => {
  it.each(statusesOf(AFTER_WRITE.save))("%s", async (status) => {
    await runWith(kind, () => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_WRITE[kind][status]);
  });
  it("a write that throws", async () => {
    await runWith(kind, () => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(LOST[kind]);
  });
  it.each(["unknown", "saved-not-reloaded"] as const)("%s, with no spreadsheet connected any more", async (status) => {
    const { connect } = await runWith(kind, () => RECORD_RESULTS[status]);
    connect(false);
    await expect.poll(now).toEqual(CUT_OFF[kind](status));
  });
  it("while a check runs the notice stays and its button says so", async () => {
    await runWith(
      kind,
      () => RECORD_RESULTS.unknown,
      () => new Promise(() => undefined),
    );
    await press(host, "Check what happened");
    await expect.poll(now).toEqual(AFTER_WRITE[kind].unknown.map((notice) => [...notice.slice(0, -1), CHECKING]));
  });
  // After "recorded" the file is planned again, which says nothing about a save.
  it.each(["saved-not-reloaded", "cannot-tell", "not-recorded"] as const)("then a check: %s", async (status) => {
    await runWith(
      kind,
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, "Check what happened");
    await expect.poll(now).toEqual(
      {
        "saved-not-reloaded": AFTER_WRITE[kind].unknown,
        "cannot-tell": AFTER_WRITE[kind].unknown,
        "not-recorded": [["review-adjustments (status)", NOT_RECORDED[kind]]],
      }[status],
    );
  });
});

it("keeps the box of the last file in place while the next one is read", async () => {
  const { save } = answeringSave(() => {
    throw new Error("Nothing is saved here.");
  });
  render(<HistoryView ledger={EMPTY_LEDGER} save={save} workbookId={WORKBOOK} onLedger={() => undefined} />, host);
  await settle();
  await chooseFile(host, "#history-file", FILE);
  await expect.poll(() => offers(host)).toHaveLength(1);
  const gone: Node[] = [];
  const watch = new MutationObserver((changes) => {
    for (const change of changes) gone.push(...change.removedNodes);
  });
  watch.observe(host, { childList: true, subtree: true });
  await chooseFile(host, "#history-file", FILE);
  await settle();
  await settle();
  watch.disconnect();
  expect(offers(host)).toHaveLength(1);
  expect(gone.filter((node) => (node.textContent ?? "").includes("holds 1 statements"))).toEqual([]);
});
