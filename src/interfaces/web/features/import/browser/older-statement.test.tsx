// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { RemoteSave, StatementChange } from "../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { command, date, fundStatement } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS, WORKBOOK, answeringSave, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ImportView } from "../import-view";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function threeMonths(): LedgerState {
  let ledger = oneMonth();
  const isin = ledger.funds[0]?.isin ?? "";
  for (const day of ["2026-02-28", "2026-03-31"]) {
    const next = applyImport(
      ledger,
      fundStatement([[isin, 1100]]),
      date(day),
      [command(isin, "Keep")],
      `revision-${day}`,
    );
    if (!next.ok) throw new Error("The synthetic month was refused.");
    ledger = next.state;
  }
  return ledger;
}

const LEDGER = threeMonths();

function show() {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const changes: StatementChange[] = [];
  const port: RemoteSave = {
    ...save,
    cadence: "valuation-date",
    revise: (change) => {
      changes.push(change);
      return Promise.resolve(RECORD_RESULTS.recorded);
    },
  };
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={() => Promise.resolve({ status: "unreadable-file", message: "Synthetic." })}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={port}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  return changes;
}

async function click(name: string): Promise<void> {
  const found = host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
  if (found === null) throw new Error(`No button: ${name}`);
  found.click();
  await settle();
}

it("says what deleting an older statement recalculates, then deletes that one", async () => {
  const changes = show();
  await click("Delete the statement of 28 February 2026");
  expect(host.textContent).toContain("1 later statement is recalculated.");
  expect(host.querySelector(".change-outlook")?.textContent).toContain("Net invested on 31 March 2026 stays");
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, delete it");
  expect(changes).toEqual([{ kind: "remove", of: "2026-02-28" }]);
});

it("replaces an older statement against what came before it, and says later ones are recalculated", async () => {
  show();
  await click("Replace the statement of 28 February 2026");
  const notice = host.querySelector(".import-replacing")?.textContent;
  expect(notice).toContain("Replacing the statement of 28 February 2026");
  expect(notice).toContain("The statements after it are recalculated.");
});
