// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import {
  CHECK_RESULTS,
  ISIN,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statusesOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, field, partsOf, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { BackfillEntry } from "../backfill-entry";

// What adding an earlier statement, and undoing it, say after each outcome. This screen draws its own words and check,
// not the shared SaveOutcome; pinned so that it keeps saying the same.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const CHECK = "Check what happened";

/** Walks the review up to a saved earlier month, answering each write with the next result. */
async function saveWith(results: readonly RecordResult[], check?: () => CheckResult): Promise<void> {
  const left = [...results];
  const { save } = answeringSave(() => {
    const next = left.shift();
    if (next === undefined) throw new Error("A write was sent that the test did not expect.");
    return next;
  }, check);
  render(
    <PrivacyProvider hidden={false}>
      <BackfillEntry
        ledger={LEDGER}
        workbookId={WORKBOOK}
        save={save}
        prepare={() => Promise.resolve({ status: "unreadable-file", message: "Synthetic" })}
        onRecord={() => undefined}
        onLock={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  await type(host, "#backfill-date", "2025-12-31");
  await type(host, "#backfill-name-1", "Synthetic earlier fund");
  await type(host, "#backfill-isin-1", ISIN);
  await type(host, "#backfill-value-1", "950,00");
  await press(host, "Review this month");
  await type(host, ".fund-question input[type=text]", "900,00");
  await press(host, "Keep these answers and continue");
  await press(host, "Review movements to first saved month");
  await choose(host, "No money moved");
  await press(host, "Keep these answers and continue");
  await press(host, "Confirm and save earlier statement");
}
async function undoWith(result: RecordResult, check?: () => CheckResult): Promise<void> {
  await saveWith([RECORD_RESULTS.recorded, result], check);
  await choose(host, "I understand this restores the previous history");
  await press(host, "Restore the history from before this change");
}

const problem = (): string | undefined => host.querySelector("#backfill-problem")?.textContent;
/** The last words of the screen: while a save is uncertain, they are everything the stage shows. */
const stage = (): string[] => partsOf(field(host, ".backfill-phase"));
const held = (words: string): string[] => [
  `p (alert): ${words}`,
  "p: Do not try again yet. Checking only reads your spreadsheet and changes nothing.",
  `button: ${CHECK}`,
];

const UNCERTAIN = ["unknown", "saved-not-reloaded"] as const;
const NOT_RELOADED =
  "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.";
const UNDO = {
  unknown: "This may or may not have been restored. Check what happened before trying again.",
  "saved-not-reloaded":
    "This was restored in your spreadsheet, but could not be read back. Do not restore it again. Check again before continuing.",
} as const;
const REFUSED = {
  "not-saved": "Synthetic refusal.",
  rejected: "Your spreadsheet did not accept this, so nothing was saved. Synthetic rule.",
  damaged: "Synthetic damage. Nothing was saved. Do not save anything else until your history is restored.",
} as const;
const UNDO_REFUSED = {
  "not-saved": "Synthetic refusal.",
  rejected: "Your spreadsheet did not accept this, so nothing was restored. Synthetic rule.",
  damaged: "Synthetic damage. Nothing was restored.",
  stale: "Your history changed after this review, so this was not restored. Review it again with the latest data.",
} as const;

describe("adding an earlier statement", () => {
  it.each(UNCERTAIN)("%s", async (status) => {
    await saveWith([RECORD_RESULTS[status]]);
    await expect.poll(stage).toEqual(held(status === "unknown" ? "Synthetic lost answer." : NOT_RELOADED));
  });
  it.each(statusesOf(REFUSED))("%s", async (status) => {
    await saveWith([RECORD_RESULTS[status]]);
    await expect.poll(problem).toBe(REFUSED[status]);
  });
  it("stale", async () => {
    await saveWith([RECORD_RESULTS.stale]);
    await expect
      .poll(stage)
      .toEqual([
        "button: Start a new review",
        "p (alert): Your history changed after this review, so this was not saved. Review it again with the latest data.",
      ]);
  });
  it.each(["saved-not-reloaded", "cannot-tell"] as const)("then a check: %s", async (status) => {
    await saveWith([RECORD_RESULTS.unknown], () => CHECK_RESULTS[status]);
    await press(host, CHECK);
    await expect.poll(stage).toEqual(held(status === "cannot-tell" ? "Synthetic unreadable answer." : NOT_RELOADED));
  });
  it("then a check: not-recorded", async () => {
    await saveWith([RECORD_RESULTS.unknown], () => CHECK_RESULTS["not-recorded"]);
    await press(host, CHECK);
    await expect
      .poll(stage)
      .toEqual([
        "button: Start a new review",
        "p (alert): Your spreadsheet shows this was not saved. You can safely try again. Start the review again.",
      ]);
  });
});

describe("restoring the history from before it", () => {
  it.each(UNCERTAIN)("%s", async (status) => {
    await undoWith(RECORD_RESULTS[status]);
    await expect.poll(stage).toEqual(held(UNDO[status]));
  });
  it.each(statusesOf(UNDO_REFUSED))("%s", async (status) => {
    await undoWith(RECORD_RESULTS[status]);
    await expect.poll(problem).toBe(UNDO_REFUSED[status]);
  });
});
