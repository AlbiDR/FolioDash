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
const CHECK = "button: Check what happened";
const CHECKING = "button: Checking the save… (disabled)";
const DO_NOT_REPEAT = "p: Do not start again yet. Checking reads your spreadsheet and writes nothing.";
const DISCONNECTED = [
  "notice notice-warning (status)",
  "p: Connect to your spreadsheet on the Your data screen first. Nothing can be saved until then.",
];

const stopped = (words: string, ...rest: string[]): string[][] => [
  [
    ERROR,
    "h3: Stopped after 0 saved",
    `p: Statement dated 31 January 2026: ${words} Nothing after it was attempted.`,
    ...rest,
  ],
];
const RESUME = "p: Choose the file again to resume from what the spreadsheet holds.";
const attachment = (title: string, words: string, ...rest: string[]): string[][] => [
  [ERROR, `h3: ${title}`, `p: ${words}`, ...rest],
];
const NOT_ATTACHED = "The bank statements were not attached";
const TO_CHECK = "Check the bank-statement attachment";
const AGAIN = "p: Choose the file again to try again.";

const WORDS = {
  unknown: "Synthetic lost answer.",
  "saved-not-reloaded": "This statement was recorded, but the ledger could not be read back.",
  "not-saved": "Synthetic refusal. Nothing from this statement was recorded.",
  stale: "The ledger in the spreadsheet changed while this ran. Nothing from this statement was recorded.",
  rejected: "The service did not accept this statement: Synthetic rule. Nothing from it was recorded.",
  damaged: "Synthetic damage. Do not record anything until the ledger is restored.",
} as const;

type Pinned<T extends { readonly status: string }> = Readonly<Record<T["status"], string[][]>>;
const AFTER_WRITE: Readonly<Record<"save" | "attach", Pinned<RecordResult>>> = {
  save: {
    recorded: [],
    unknown: stopped(WORDS.unknown, DO_NOT_REPEAT, CHECK),
    "saved-not-reloaded": stopped(WORDS["saved-not-reloaded"], DO_NOT_REPEAT, CHECK),
    "not-saved": stopped(WORDS["not-saved"], RESUME),
    stale: stopped(WORDS.stale, RESUME),
    rejected: stopped(WORDS.rejected, RESUME),
    damaged: stopped(WORDS.damaged, RESUME),
  },
  attach: {
    recorded: [],
    unknown: attachment(TO_CHECK, WORDS.unknown, DO_NOT_REPEAT, CHECK),
    "saved-not-reloaded": attachment(TO_CHECK, WORDS["saved-not-reloaded"], DO_NOT_REPEAT, CHECK),
    "not-saved": attachment(NOT_ATTACHED, WORDS["not-saved"], AGAIN),
    stale: attachment(NOT_ATTACHED, WORDS.stale, AGAIN),
    rejected: attachment(NOT_ATTACHED, WORDS.rejected, AGAIN),
    damaged: attachment(NOT_ATTACHED, WORDS.damaged, AGAIN),
  },
};
const LOST = {
  save: stopped("The save response was lost. Check what happened before continuing.", DO_NOT_REPEAT, CHECK),
  attach: attachment(
    TO_CHECK,
    "The attachment response was lost. Check what happened before continuing.",
    DO_NOT_REPEAT,
    CHECK,
  ),
};
/** With no spreadsheet to ask. The attachment's second sentence is today's, although its file field stays locked. */
const CUT_OFF = {
  save: (words: string) => [DISCONNECTED, ...stopped(words)],
  attach: (words: string) => [DISCONNECTED, ...attachment(TO_CHECK, words, AGAIN)],
};
const NOT_RECORDED = {
  save: "p: The spreadsheet shows that statement was not recorded. Choose the file again to resume from there.",
  attach: "p: The spreadsheet shows the bank statements were not attached. Choose the file again to try again.",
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
    await expect.poll(now).toEqual(CUT_OFF[kind](WORDS[status]));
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
