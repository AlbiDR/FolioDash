// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { ExcelHistoryReview } from "../../../../../applications/import/excel-history";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, notices, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ExcelHistoryView } from "../excel-history-view";

// Every word, title, level, look and button of the notices the several-statements import shows for each outcome. Pinned
// on the screen's own notice before the shared SaveOutcome took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const ERROR = "review-problem (alert)";
const CHECK = "button: Check what happened";
const RESUME = "button: Resume remaining statements";
const PAUSED = [ERROR, "h4: Import paused after 0 confirmed saves"];
const NOT_RELOADED = [
  ...PAUSED,
  "p: This statement was saved, but its history could not be read back. Check again before continuing.",
  CHECK,
];
const UNKNOWN = [...PAUSED, "p: Synthetic lost answer. Do not retry this save until its outcome is checked.", CHECK];
const told = (words: string): string[] => ["notice (status)", `p: ${words}`];

const LEDGER = oneMonth();
const REVIEW: ExcelHistoryReview = {
  entries: ["2026-02-28", "2026-03-31"].map((day) => ({
    id: `synthetic-entry-${day}`,
    fileName: "synthetic.xlsx",
    date: day,
    selected: true,
    sheet: {
      name: "Synthetic sheet",
      raw: { rows: [], date1904: false },
      outcome: { ok: true, statement: { ...statementOf(1100), total: null, categories: [], adjustments: [] } },
    },
  })),
  problems: [],
  notices: [],
};

/** Both statements reviewed and sent; the first one is answered with `result`. */
async function saveWith(
  result: () => RecordResult | Promise<RecordResult>,
  check?: () => CheckResult | Promise<CheckResult>,
) {
  const { save } = answeringSave(result, check);
  const connect = (connected: boolean): void => {
    render(
      <PrivacyProvider hidden={false}>
        <ExcelHistoryView
          review={REVIEW}
          ledger={LEDGER}
          {...(connected ? { save } : {})}
          workbookId={connected ? WORKBOOK : undefined}
          onRecord={() => undefined}
          onLock={() => undefined}
        />
      </PrivacyProvider>,
      host,
    );
  };
  connect(true);
  await settle();
  await press(host, "Review selected statements in date order");
  for (let reviewed = 0; reviewed < REVIEW.entries.length; reviewed += 1) {
    await choose(host, "No money moved");
    await press(host, "Keep these answers and continue");
  }
  await press(host, "Confirm and save 2 statements");
  return { connect };
}
const now = (): string[][] => notices(host);

const AFTER_SAVE: Readonly<Record<RecordResult["status"], string[][]>> = {
  recorded: [],
  "saved-not-reloaded": [NOT_RELOADED],
  unknown: [UNKNOWN],
  "not-saved": [[...PAUSED, "p: Synthetic refusal.", RESUME]],
  stale: [
    [
      ...PAUSED,
      "p: Another device changed your history. Nothing from the stopped statement was saved. Return to selection and review the remaining statements against the updated history; reconnect in Your data if Google could not be checked.",
    ],
  ],
  rejected: [[...PAUSED, "li: Synthetic rule."]],
  damaged: [[...PAUSED, "p: Synthetic damage. Do not save more until your history is recovered."]],
};

describe("after a save", () => {
  it.each(statusesOf(AFTER_SAVE))("%s", async (status) => {
    await saveWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_SAVE[status]);
  });
  it("a save that throws", async () => {
    await saveWith(() => Promise.reject(new Error("synthetic")));
    await expect
      .poll(now)
      .toEqual([
        [
          ...PAUSED,
          "p: The save response was lost. Check what happened before continuing. Do not retry this save until its outcome is checked.",
          CHECK,
        ],
      ]);
  });
  it.each(["unknown", "saved-not-reloaded", "not-saved"] as const)(
    "%s, with no spreadsheet connected any more",
    async (status) => {
      const { connect } = await saveWith(() => RECORD_RESULTS[status]);
      connect(false);
      await expect.poll(now).toEqual(AFTER_SAVE[status].map((notice) => notice.slice(0, -1)));
    },
  );
});

const AFTER_CHECK: Readonly<Record<CheckResult["status"], string[][]>> = {
  recorded: [
    told("The statement was saved and read back. You can continue with the remaining statements."),
    [ERROR, "h4: Import paused after 1 confirmed saves", RESUME],
  ],
  "saved-not-reloaded": [NOT_RELOADED],
  "cannot-tell": [told("Synthetic unreadable answer."), UNKNOWN],
  "not-recorded": [
    [...PAUSED, "p: The spreadsheet confirms that this statement was not recorded. You can resume safely.", RESUME],
  ],
};

describe("after checking an unknown save", () => {
  it.each(statusesOf(AFTER_CHECK))("%s", async (status) => {
    await saveWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, "Check what happened");
    await expect.poll(now).toEqual(AFTER_CHECK[status]);
  });
  it("while the check runs the notice stays and its button says so", async () => {
    await saveWith(
      () => RECORD_RESULTS.unknown,
      () => new Promise(() => undefined),
    );
    await press(host, "Check what happened");
    await expect
      .poll(now)
      .toEqual([
        told("Checking your spreadsheet without writing…"),
        [...UNKNOWN.slice(0, -1), "button: Checking the save… (disabled)"],
      ]);
  });
});
