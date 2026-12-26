// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { StatementChange, RecordResult, RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS, WORKBOOK, answeringSave, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { field, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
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

const LEDGER = oneMonth();

function show(result: RecordResult, takenBack: TakenBackStatement | null = null) {
  const { save } = answeringSave(() => result);
  const changes: (readonly [StatementChange["kind"], string])[] = [];
  const port: RemoteSave = {
    ...save,
    cadence: "valuation-date",
    revise: (change, _id, revision) => {
      changes.push([change.kind, revision]);
      return Promise.resolve(result);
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
        takenBack={takenBack}
      />
    </PrivacyProvider>,
    host,
  );
  return changes;
}

function button(name: string): HTMLButtonElement {
  const found = host.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`);
  if (found === null) throw new Error(`No button: ${name}`);
  return found;
}

async function ask(): Promise<void> {
  button("Delete the statement of").click();
  await settle();
}

async function replace(): Promise<void> {
  button("Replace the statement of").click();
  await settle();
}

it("asks before deleting a statement, then deletes it against the history on screen", async () => {
  const changes = show(RECORD_RESULTS.recorded);
  await ask();
  expect(changes).toEqual([]);
  // The second press of a double click is ignored, so the answer comes a moment later.
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, delete it");
  expect(changes).toEqual([["remove", LEDGER.revision]]);
});

it("offers only the check while a removal's outcome is unknown", async () => {
  show(RECORD_RESULTS.unknown);
  await ask();
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, delete it");
  await expect.poll(() => offers(host)).toContain("Check what happened");
  expect(button("Delete the statement of").disabled).toBe(true);
  expect(button("Replace the statement of").disabled).toBe(true);
});

it("shows what is being replaced, and lets it be kept", async () => {
  show(RECORD_RESULTS.recorded);
  await replace();
  expect(host.querySelector(".import-replacing")?.textContent).toContain("Replacing the statement of 31 January 2026");
  const saved = (): Element | null => host.querySelector(".saved-statements");
  expect(saved()?.closest("[inert]")).not.toBeNull();
  await expect.poll(() => saved()?.getClientRects().length ?? 0).toBe(0);
  expect(host.querySelector(".import-context")?.textContent ?? "").not.toContain("31 January");
  await press(host, "Keep it as it is");
  await settle();
  expect(saved()?.closest("[inert]")).toBeNull();
  expect(saved()?.getClientRects().length).toBe(1);
});

it("offers to put back a deleted statement", async () => {
  const changes = show(RECORD_RESULTS.recorded, { date: date("2026-02-28"), replaced: false });
  expect(host.textContent).toContain("The statement of 28 February 2026 was deleted.");
  await press(host, "Put it back");
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, put it back");
  expect(changes).toEqual([["undo", LEDGER.revision]]);
});

it("saves values typed by hand as a replacement, never as one more statement", async () => {
  const changes = show(RECORD_RESULTS.recorded);
  await replace();
  await press(host, "Enter values");
  // The month being replaced was the first, so the entry starts again with no funds and no earlier value.
  const id = field(host, ".manual-entry input[id$='-value']").id;
  await type(host, `#${id.replace("-value", "-name")}`, "Synthetic");
  await type(host, `#${id.replace("-value", "-isin")}`, "US0378331005");
  await type(host, `#${id}`, "1.020,50");
  host.querySelector<HTMLFormElement>(".manual-entry form")?.requestSubmit();
  await settle();
  await type(host, ".review input[inputmode='decimal']", "900");
  await press(host, "Confirm and record");
  expect(changes).toEqual([["replace", LEDGER.revision]]);
});
