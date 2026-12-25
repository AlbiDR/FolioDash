// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { notices, offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";

// Every word, title, level, look and button of the notice the single-statement screen shows for each outcome. Pinned on
// the screen's own notice before the shared SaveOutcome took over, and unchanged after it.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const CHECK = "button: Check what happened";
const ERROR = "review-problem (alert)";
/** A result nobody can answer for yet is a quiet card, never an error. */
const UNSURE = "notice notice-unknown (alert)";
const DO_NOT_REPEAT = "p: Do not try again yet. Checking only reads your spreadsheet and changes nothing.";
const CONNECT_FIRST = "p: Do not try again yet. Connect your spreadsheet first, then look in your history for this.";
const NOT_RELOADED = [
  UNSURE,
  "h4: Saved, but not reloaded",
  "p: This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
  CHECK,
];
const LEDGER = oneMonth();

async function saveWith(result: () => RecordResult | Promise<RecordResult>, check?: () => CheckResult) {
  const { save } = answeringSave(result, check);
  const connect = (connected: boolean): void => {
    render(
      <PrivacyProvider hidden={false}>
        <CashQuestions
          statement={{ ...statementOf(1100), total: null, categories: [], adjustments: [] }}
          date={date("2026-02-28")}
          ledger={LEDGER}
          createRevision={() => "synthetic-preview"}
          onRecord={() => undefined}
          {...(connected ? { save } : {})}
          workbookId={connected ? WORKBOOK : undefined}
        />
      </PrivacyProvider>,
      host,
    );
  };
  connect(true);
  await settle();
  await press(host, "No money moved, save");
  return { connect };
}
const now = (): string[][] => notices(host);

const AFTER_SAVE: Readonly<Record<RecordResult["status"], string[][]>> = {
  recorded: [],
  "saved-not-reloaded": [NOT_RELOADED],
  unknown: [[UNSURE, "h4: The result is not known yet", "p: Synthetic lost answer.", DO_NOT_REPEAT, CHECK]],
  "not-saved": [[ERROR, "h4: Not saved", "p: Synthetic refusal."]],
  stale: [
    [
      ERROR,
      "h4: Review is out of date",
      "p: Your history changed after this review, so this was not saved. Review it again with the latest data. Your answers are still here.",
    ],
  ],
  rejected: [
    [ERROR, "h4: Not saved", "p: Your spreadsheet did not accept this, so nothing was saved.", "li: Synthetic rule."],
  ],
  damaged: [
    [
      ERROR,
      "h4: Not saved",
      "p: Synthetic damage. Nothing was saved. Do not save anything else until your history is restored.",
    ],
  ],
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
          UNSURE,
          "h4: The result is not known yet",
          "p: This may or may not have been saved. Check what happened before trying again.",
          DO_NOT_REPEAT,
          CHECK,
        ],
      ]);
  });
  it("saved-not-reloaded, with no spreadsheet connected any more", async () => {
    const { connect } = await saveWith(() => RECORD_RESULTS["saved-not-reloaded"]);
    connect(false);
    await expect.poll(now).toEqual([[...NOT_RELOADED.slice(0, -1), CONNECT_FIRST]]);
  });
});

const AFTER_CHECK: Readonly<Record<CheckResult["status"], string[][]>> = {
  recorded: [],
  "saved-not-reloaded": [NOT_RELOADED],
  "cannot-tell": [[UNSURE, "h4: The result is not known yet", "p: Synthetic unreadable answer.", DO_NOT_REPEAT, CHECK]],
  "not-recorded": [[ERROR, "h4: Not saved", "p: Your spreadsheet shows this was not saved. You can safely try again."]],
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
});

// The one deliberate difference from the notice this screen used to draw: an unknown save showed nothing at all once no
// spreadsheet was connected, while every control stayed locked.
describe("an unknown save, with no spreadsheet connected any more", () => {
  const WORDS = [UNSURE, "h4: The result is not known yet", "p: Synthetic lost answer."];
  it("still says so, stays locked, offers nothing, and can be checked once the spreadsheet is back", async () => {
    const { connect } = await saveWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS["not-recorded"],
    );
    connect(false);
    await expect.poll(now).toEqual([[...WORDS, CONNECT_FIRST]]);
    expect(offers(host)).toEqual([]);
    expect([...host.querySelectorAll("fieldset")].every((group) => group.disabled)).toBe(true);
    connect(true);
    await expect.poll(now).toEqual([[...WORDS, DO_NOT_REPEAT, CHECK]]);
    await press(host, "Check what happened");
    await expect.poll(now).toEqual(AFTER_CHECK["not-recorded"]);
    expect(offers(host)).toEqual(["Confirm and record"]);
  });
});
