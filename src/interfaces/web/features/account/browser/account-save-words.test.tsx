// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import type { SessionState } from "../../../../../applications/session/session-model";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { notices, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";

// What Your data says after each outcome of restoring the previous history and of checking it. This screen draws its
// own result, not the shared SaveOutcome; pinned so that it keeps saying the same.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const STATE: SessionState = {
  mode: "online",
  connection: "connected",
  ledger: oneMonth(),
  workbook: { id: WORKBOOK, url: "https://example.test/synthetic" },
  syncedAt: 1_700_000_000_000,
  sheet: "ok",
  trailingRows: 0,
  recoveryTarget: "synthetic-0",
};
const unused = () => Promise.reject(new Error("The test did not expect this action."));

async function undoWith(result: () => RecordResult | Promise<RecordResult>, check?: () => CheckResult): Promise<void> {
  render(
    <AccountView
      state={STATE}
      now={1_700_000_000_000}
      clientConfigured
      revisionSave={answeringSave(result, check).save}
      actions={{
        connect: unused,
        refresh: unused,
        reconnect: unused,
        restore: unused,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkPrices: () => Promise.resolve(),
        addPriceKey: unused,
        removePriceKey: unused,
        checkBackups: () => Promise.resolve(),
        chooseBackups: () => Promise.resolve(true),
        backUp: () => Promise.resolve({ status: "superseded" }),
        restoreBackup: () => Promise.resolve({ status: "superseded" }),
        useSheet: () => Promise.resolve({ status: "superseded" }),
        checkFolder: () => Promise.resolve(),
        placeInFolder: () => Promise.resolve({ status: "superseded" as const }),
        setClientId: () => false,
      }}
    />,
    host,
  );
  await settle();
  await press(host, "Restore previous history");
  await press(host, "Yes, replace it");
}
/** The result in the section that restores the previous history. */
const now = (): string[][] =>
  notices(host.querySelector('[aria-labelledby="account-recover-history-heading"]') ?? document.createElement("div"));

const error = (title: string, words: string): string[][] => [["review-problem (alert)", `h3: ${title}`, `p: ${words}`]];
/** A result nobody can answer for yet is a quiet card, never an error. */
const unknown = (title: string, words: string): string[][] => [
  ["notice notice-unknown (alert)", `h3: ${title}`, `p: ${words}`],
];
const success = (title: string, words: string): string[][] => [
  ["notice notice-success (status)", `h3: ${title}`, `p: ${words}`],
];
const NOT_CONFIRMED = unknown(
  "The result is not known yet",
  "This may or may not have been restored. Check what happened before trying again.",
);
const NOT_RELOADED = unknown(
  "Restored, but not reloaded",
  "This was restored in your spreadsheet, but could not be read back. Do not restore it again. Check again before continuing.",
);

const AFTER_UNDO: Readonly<Record<RecordResult["status"], string[][]>> = {
  recorded: success(
    "Previous history restored",
    "Your history and its attached bank statements were restored in your spreadsheet and checked.",
  ),
  "saved-not-reloaded": NOT_RELOADED,
  unknown: NOT_CONFIRMED,
  "not-saved": error("History not restored", "Synthetic refusal."),
  stale: error(
    "History not restored",
    "Your history changed after this review, so this was not restored. Review it again with the latest data.",
  ),
  rejected: error(
    "History not restored",
    "Your spreadsheet did not accept this, so nothing was restored. Synthetic rule.",
  ),
  damaged: error("History not restored", "Synthetic damage. Nothing was restored."),
};
const AFTER_CHECK: Readonly<Record<CheckResult["status"], string[][]>> = {
  recorded: success("History change confirmed", "Saved to your spreadsheet and checked."),
  "saved-not-reloaded": NOT_RELOADED,
  "cannot-tell": unknown("The result is not known yet", "Synthetic unreadable answer."),
  "not-recorded": error(
    "History not restored",
    "Your spreadsheet shows this was not restored. You can safely try again.",
  ),
};

describe("restoring the previous history", () => {
  it.each(statusesOf(AFTER_UNDO))("%s", async (status) => {
    await undoWith(() => RECORD_RESULTS[status]);
    await expect.poll(now).toEqual(AFTER_UNDO[status]);
  });
  it("a restore that throws", async () => {
    await undoWith(() => Promise.reject(new Error("synthetic")));
    await expect.poll(now).toEqual(NOT_CONFIRMED);
  });
  it.each(statusesOf(AFTER_CHECK))("then a check: %s", async (status) => {
    await undoWith(
      () => RECORD_RESULTS.unknown,
      () => CHECK_RESULTS[status],
    );
    await press(host, "Check what happened");
    await expect.poll(now).toEqual(AFTER_CHECK[status]);
  });
});
