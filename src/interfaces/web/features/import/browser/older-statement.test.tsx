// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import type { ImportPreparer, RemoteSave, StatementChange } from "../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { command, date, fundStatement } from "../../../../../../tests/fixtures/ledger-builders";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  reviewedFile,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle, saveNothingMoved } from "../../../../../../tests/fixtures/saves/screen";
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

function show(
  prepare: ImportPreparer = () => Promise.resolve({ status: "unreadable-file", message: "Synthetic." }),
  handed?: Parameters<typeof ImportView>[0]["handed"],
) {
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
        prepare={prepare}
        handed={handed}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={port}
        workbookId={WORKBOOK}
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

/** Presses Edit, picks the statement of `date`, and waits for its panel. */
async function edit(date: string): Promise<void> {
  button("Edit statement").click();
  await settle();
  host.querySelector<HTMLButtonElement>(`button[aria-label="Edit ${date}"]`)?.click();
  await expect.poll(() => host.querySelector("#fix-statement .statement-whole")).not.toBeNull();
}

it("says what deleting an older statement recalculates, then deletes that one", async () => {
  const changes = show();
  await edit("28 February 2026");
  button("Delete statement").click();
  await settle();
  expect(host.textContent).toContain("1 later statement is recalculated");
  expect(host.querySelector(".change-outlook")?.textContent).toContain("Net invested on 31 March 2026 stays");
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, delete it");
  expect(changes).toEqual([{ kind: "remove", of: "2026-02-28" }]);
});

it("replaces an older statement with a new file, against what came before it, and says later ones change", async () => {
  show();
  await edit("28 February 2026");
  const input = host.querySelector<HTMLInputElement>("#fix-new-file") as HTMLInputElement;
  const chosen = new DataTransfer();
  chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
  input.files = chosen.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  expect(host.querySelector(".statement-whole-file")?.textContent).toContain("synthetic.xlsx takes the place");
  button("Check it").click();
  await expect.poll(() => host.querySelector(".import-replacing")).not.toBeNull();
  const notice = host.querySelector(".import-replacing")?.textContent;
  expect(notice).toContain("Replacing the statement of 28 February 2026");
  expect(notice).toContain("The statements after it are recalculated.");
  // The chosen file was read: this synthetic reader refuses it, and says so where the file is reviewed.
  await expect.poll(() => host.textContent).toContain("This file cannot be read");
});

it("takes up a file chosen on another page, as the replacement of that statement", async () => {
  show(undefined, { of: date("2026-02-28"), files: [new File(["synthetic"], "synthetic.xlsx")] });
  await expect
    .poll(() => host.querySelector(".import-replacing")?.textContent)
    .toContain("Replacing the statement of 28 February 2026");
  await expect.poll(() => host.textContent).toContain("This file cannot be read");
});

async function saveFile(): Promise<void> {
  const input = host.querySelector<HTMLInputElement>("#statement-file") as HTMLInputElement;
  const chosen = new DataTransfer();
  chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
  input.files = chosen.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.poll(() => offers(host)).toContain("Yes, I bought or sold");
  await saveNothingMoved(host);
  await expect.poll(() => offers(host)).toContain("Edit this statement");
}

/** The second press of a double click is ignored, so a confirming press comes a moment later. */
const moment = () => new Promise((done) => setTimeout(done, 550));

it("holds Edit this statement while a put back has no answer yet", async () => {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  render(
    <PrivacyProvider hidden={false}>
      <ImportView
        prepare={() => Promise.resolve(reviewedFile(true, statementOf(1100), "2026-04-30"))}
        buildSheet={buildManualSheet}
        ledger={LEDGER}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={{ ...save, cadence: "valuation-date", revise: () => Promise.resolve(RECORD_RESULTS.unknown) }}
        workbookId={WORKBOOK}
        takenBack={{ date: date("2026-03-31"), replaced: false }}
        overviewOf={(ledger) => overviewFromLedger(ledger, "recorded", undefined)}
      />
    </PrivacyProvider>,
    host,
  );
  await saveFile();
  await press(host, "Put it back");
  await moment();
  await press(host, "Yes, put it back");
  await expect.poll(() => offers(host)).toContain("Check what happened");
  await expect.poll(() => button("Edit this statement").disabled).toBe(true);
});

it("leaves the answer in view and in focus after deleting the statement just saved", async () => {
  const added = applyImport(
    LEDGER,
    statementOf(1100),
    date("2026-04-30"),
    [command(LEDGER.funds[0]?.isin ?? "", "Keep")],
    "revision-april",
  );
  if (!added.ok) throw new Error("The synthetic month was refused.");
  function Pretend() {
    const [{ ledger, takenBack }, setState] = useState<{
      readonly ledger: LedgerState;
      readonly takenBack: { readonly date: IsoDate; readonly replaced: boolean } | null;
    }>({ ledger: LEDGER, takenBack: null });
    const { save } = answeringSave(() => {
      setState({ ledger: (added as { readonly state: LedgerState }).state, takenBack: null });
      return { status: "recorded", ledger: (added as { readonly state: LedgerState }).state };
    });
    return (
      <ImportView
        prepare={() => Promise.resolve(reviewedFile(true, statementOf(1100), "2026-04-30"))}
        buildSheet={buildManualSheet}
        ledger={ledger}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={{
          ...save,
          cadence: "valuation-date",
          revise: () => {
            setState({ ledger: LEDGER, takenBack: { date: date("2026-04-30"), replaced: false } });
            return Promise.resolve({ status: "recorded", ledger: LEDGER });
          },
        }}
        workbookId={WORKBOOK}
        takenBack={takenBack}
        overviewOf={(of) => overviewFromLedger(of, "recorded", undefined)}
      />
    );
  }
  render(
    <PrivacyProvider hidden={false}>
      <Pretend />
    </PrivacyProvider>,
    host,
  );
  await saveFile();
  await press(host, "Edit this statement");
  await expect.poll(() => host.querySelector("#fix-statement .statement-whole")).not.toBeNull();
  // The panel is not part of the block whose spacing would move it from the middle of the screen.
  expect(host.querySelector(".saved-statements-latest #fix-statement")).toBeNull();
  button("Delete statement").click();
  await settle();
  await moment();
  await press(host, "Yes, delete it");
  await expect.poll(() => document.activeElement?.textContent.trim()).toBe("Edit statement");
  expect(host.textContent).not.toContain("Your portfolio is up to date");
  const { top, bottom } = (document.activeElement as HTMLElement).getBoundingClientRect();
  expect(top).toBeGreaterThanOrEqual(0);
  expect(bottom).toBeLessThanOrEqual(window.innerHeight);
});

it("asks to check the new file once it is read, with the saved values folded away", async () => {
  show(() => Promise.resolve(reviewedFile(true, statementOf(1100), "2026-02-28")), {
    of: date("2026-02-28"),
    files: [new File(["synthetic"], "synthetic.xlsx")],
  });
  await expect.poll(() => host.querySelector(".import-replacing")?.textContent).toContain("Check the new one below.");
  expect(host.querySelector<HTMLDetailsElement>(".import-replacing details")?.open).toBe(false);
});

it("opens the statement's panel from the word that it was saved", async () => {
  show(() => Promise.resolve(reviewedFile(true, statementOf(1100), "2026-04-30")));
  const input = host.querySelector<HTMLInputElement>("#statement-file") as HTMLInputElement;
  const chosen = new DataTransfer();
  chosen.items.add(new File(["synthetic"], "synthetic.xlsx"));
  input.files = chosen.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.poll(() => offers(host)).toContain("Yes, I bought or sold");
  await saveNothingMoved(host);
  await expect.poll(() => offers(host)).toContain("Edit this statement");
  await press(host, "Edit this statement");
  // The pretend save answers with its own history, so the statement just saved is not in the list to open.
  await expect.poll(() => host.querySelector("#fix-statement")?.hasAttribute("open")).toBe(true);
});
