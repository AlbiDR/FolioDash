// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { CheckResult, RecordResult } from "../../../../../applications/import/import-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import {
  CHECK_RESULTS,
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle, saveNothingMoved } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";

// Which command the single-statement screen sends when the person saves again. The same id lets the spreadsheet see
// that a save already arrived; a save that was refused, or found missing, is over, and the next one is a new save.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const LEDGER = oneMonth();
const CHECK = "Check what happened";
const AGAIN = "Yes, save it";

async function saveWith(result: RecordResult, check?: CheckResult): Promise<readonly string[]> {
  const { save, asked } = answeringSave(
    () => result,
    () => check ?? CHECK_RESULTS["cannot-tell"],
  );
  render(
    <PrivacyProvider hidden={false}>
      <CashQuestions
        statement={{ ...statementOf(1100), total: null, categories: [], adjustments: [] }}
        date={date("2026-02-28")}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={save}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  await saveNothingMoved(host);
  return asked.writes;
}

it("sends the same command again after a save that failed", async () => {
  const writes = await saveWith(RECORD_RESULTS["not-saved"]);
  await expect.poll(() => offers(host)).toEqual([AGAIN, "No, go back"]);
  await press(host, AGAIN);
  expect(writes).toEqual(["synthetic-command-1", "synthetic-command-1"]);
});

it.each(["rejected", "damaged"] as const)("sends a new command after one that was refused: %s", async (status) => {
  const writes = await saveWith(RECORD_RESULTS[status]);
  await expect.poll(() => offers(host)).toEqual([AGAIN, "No, go back"]);
  await press(host, AGAIN);
  expect(writes).toEqual(["synthetic-command-1", "synthetic-command-2"]);
});

it("sends a new command after a check that found nothing", async () => {
  const writes = await saveWith(RECORD_RESULTS.unknown, CHECK_RESULTS["not-recorded"]);
  await press(host, CHECK);
  await expect.poll(() => offers(host)).toEqual([AGAIN, "No, go back"]);
  await press(host, AGAIN);
  expect(writes).toEqual(["synthetic-command-1", "synthetic-command-2"]);
});
