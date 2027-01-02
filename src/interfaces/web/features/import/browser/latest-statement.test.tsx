// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { StatementChange, RecordResult, RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import { date } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS, WORKBOOK, answeringSave, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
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
        overviewOf={(ledger) => overviewFromLedger(ledger, "recorded", undefined)}
      />
    </PrivacyProvider>,
    host,
  );
  return changes;
}

function button(words: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find((each) => each.textContent.trim() === words);
  if (found === undefined) throw new Error(`No button: ${words}`);
  return found;
}

/** Presses Edit, picks the newest statement, and waits for its panel. */
async function openNewest(): Promise<void> {
  button("Edit statement").click();
  await settle();
  host.querySelector<HTMLButtonElement>(".fix-pick")?.click();
  await expect.poll(() => host.querySelector("#fix-statement .statement-whole")).not.toBeNull();
}

async function ask(): Promise<void> {
  await openNewest();
  button("Delete statement").click();
  await settle();
}

async function replace(): Promise<void> {
  await openNewest();
  const input = host.querySelector<HTMLInputElement>("#fix-new-file");
  if (input === null) throw new Error("No file control");
  const chosen = new DataTransfer();
  chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
  input.files = chosen.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  button("Check it").click();
  await expect.poll(() => host.querySelector(".import-replacing")).not.toBeNull();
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
  expect(button("Delete statement").disabled).toBe(true);
  expect(host.querySelector<HTMLInputElement>("#fix-new-file")?.disabled).toBe(true);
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

it("takes only a file in place of a saved statement: typing one again is editing it", async () => {
  show(RECORD_RESULTS.recorded);
  await replace();
  await settle();
  expect([...host.querySelectorAll("button")].map((each) => each.textContent.trim())).not.toContain("Enter values");
});
