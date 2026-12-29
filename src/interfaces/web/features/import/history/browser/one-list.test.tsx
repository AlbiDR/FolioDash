// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createImportDraftStore } from "../../../../../../adapters/browser/storage/import-draft-store";
import { buildManualSheet } from "../../../../../../adapters/fideuram/fideuram-manual-sheet";
import type { ImportReview, RecordResult, RemoteSave } from "../../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../../core/statements/import-plan";
import { insertStatement } from "../../../../../../core/statements/insertion";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  reviewedFile,
  statementOf,
} from "../../../../../../../tests/fixtures/saves/outcomes";
import {
  answerTo,
  chooseFile,
  field,
  offers,
  press,
  settle,
  type,
} from "../../../../../../../tests/fixtures/saves/screen";
import "../../../../shared/tokens.css";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { ImportView } from "../../import-view";

// One list for everything: typed months and files, older and newer than what is saved. It is left and found again.
const host = document.createElement("div");
document.body.append(host);
const KEY = "synthetic-draft";
const drafts = createImportDraftStore(() => localStorage, KEY);
let ledger: LedgerState;
beforeEach(() => {
  ledger = oneMonth();
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  localStorage.removeItem(KEY);
});

/** Saves as the spreadsheet does: by the rules of the history, after the saved statements or before one of them. */
function realSave(answer: (saved: RecordResult) => RecordResult = (saved) => saved) {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const sent: string[] = [];
  const port: RemoteSave = {
    ...save,
    cadence: "valuation-date",
    record: ({ statement, date, commands }, id) => {
      sent.push(`record ${date}`);
      const next = applyImport(ledger, statement, date, commands, id, "valuation-date");
      if (!next.ok)
        return Promise.resolve({
          status: "rejected",
          messages: next.issues.map(({ message }) => message),
        });
      ledger = next.state;
      return Promise.resolve(answer({ status: "recorded", ledger }));
    },
    revise: (change, id) => {
      if (change.kind !== "insert") throw new Error("Only an insertion is expected.");
      sent.push(`insert ${change.date}`);
      const next = insertStatement(ledger, change, id);
      if (!next.ok) return Promise.resolve({ status: "rejected", messages: next.messages });
      ledger = next.state;
      return Promise.resolve(answer({ status: "recorded", ledger }));
    },
  };
  return { port, sent };
}

async function open(save: RemoteSave, review: ImportReview = reviewedFile(), hidden = false): Promise<void> {
  render(null, host);
  render(
    <PrivacyProvider hidden={hidden}>
      <ImportView
        prepare={() => Promise.resolve(review)}
        buildSheet={buildManualSheet}
        ledger={ledger}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={save}
        drafts={drafts}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
}
const lines = (): string[] =>
  [...host.querySelectorAll(".history-list > li:not([inert]) .history-line")].map((line) => line.textContent);
const kept = (): boolean => localStorage.getItem(KEY) !== null;

/** Types the one saved fund's value on a day, into the form that is open. */
async function month(day: string, value: string): Promise<void> {
  await type(host, ".type-month input[type=date]", day);
  await type(host, ".type-month input[id*='-value-']", value);
  await press(host, "Add to your history");
  await expect.poll(() => host.querySelector(".type-month")).toBeNull();
}
async function typedMonth(day: string, value: string): Promise<void> {
  await press(host, "Type a month");
  await month(day, value);
}
async function toList(): Promise<void> {
  await press(host, "Add several or older statements");
  await expect.poll(() => offers(host)).toContain("Type a month");
}

it("takes a month typed by hand and a file, older and newer than what is saved, and saves each where it belongs", async () => {
  const { port, sent } = realSave();
  await open(port);
  await toList();
  expect(host.textContent).toContain("Start with what you have, in any order.");
  await typedMonth("2025-11-30", "950,00");
  expect(lines()).toEqual([
    "30 November 2025Typed by you · 1 fundReady",
    "December 2025Between two statementsNo statement",
  ]);
  await chooseFile(host, "#history-more", "synthetic", "february.xlsx");
  await expect.poll(lines).toHaveLength(3);
  expect(lines()[2]).toContain("28 February 2026");
  await press(host, "Continue");
  expect(host.textContent).toContain("Bought and sold");
  await press(host, "Continue");
  expect(host.querySelector(".money-page h4")).not.toBeNull();
  await expect.poll(() => document.activeElement).toBe(host.querySelector(".money-page input[type=text]"));
  await type(host, ".money-page input[type=text]", "880,00");
  if (host.querySelector(".money-stretch") !== null) await answerTo(host, "Did you buy or sell any funds", "No");
  // What was put in by January stays what it was, so what is left of it moved in January.
  expect(
    [...host.querySelectorAll<HTMLInputElement>(".money-page input[type=text]")].map((input) => input.value),
  ).toContain("880,00");
  await press(host, "Continue");
  await press(host, "Yes, save 2 statements");
  await expect.poll(() => host.textContent).toContain("Both statements are saved");
  expect(sent).toEqual(["insert 2025-11-30", "record 2026-02-28"]);
  expect(ledger.snapshots.map(({ date }) => date)).toEqual(["2025-11-30", "2026-01-31", "2026-02-28"]);
  expect(Object.values(ledger.snapshots[1]?.holdings ?? {})[0]?.value).toBe(100_000);
  await expect.poll(kept).toBe(false);
});

it("goes on where it was left, with the answers given, and is gone once discarded", async () => {
  const { port } = realSave();
  await open(port);
  await toList();
  await typedMonth("2025-12-31", "950,00");
  await press(host, "Continue");
  await type(host, ".money-page input[type=text]", "880,00");
  // The page goes away in the middle, before typing came to rest.
  await open(port);
  expect(host.textContent).toContain("You have an unfinished import");
  expect(host.textContent).toContain("1 statement, not saved yet.");
  expect(host.textContent).not.toContain("Add several or older statements");
  await press(host, "Go on");
  await expect.poll(() => host.textContent).toContain("Bought and sold");
  expect(field(host, ".money-page input[type=text]").value).toBe("880,00");
  // One way back at a time: from the money to the list, and only from the list out of it.
  expect(offers(host)).not.toContain("Back to adding one statement");
  await press(host, "Back to the list");
  expect(offers(host)).toContain("Back to adding one statement");
  expect(lines()[0]).toContain("31 December 2025");
  await press(host, "Continue");
  expect(field(host, ".money-page input[type=text]").value).toBe("880,00");
  await open(port);
  await press(host, "Discard it");
  expect(kept()).toBe(true);
  await new Promise((done) => setTimeout(done, 550));
  await press(host, "Yes, discard it");
  await expect.poll(() => host.querySelector("[role=region] .notice-title, .notice-info:not([inert] *)")).toBeNull();
  expect(kept()).toBe(false);
  await expect.poll(() => host.textContent).toContain("Add several or older statements");
});

it("offers what an import still holds only where it belongs, and not what was saved meanwhile", async () => {
  const { port } = realSave();
  await open(port);
  await toList();
  await typedMonth("2026-02-28", "1˙100,00");
  await expect.poll(kept).toBe(true);
  const [fund] = ledger.funds;
  if (fund === undefined) throw new Error("No synthetic fund.");
  const next = applyImport(
    ledger,
    statementOf(1100),
    "2026-02-28" as never,
    [
      {
        isin: fund.isin,
        action: "Keep",
        moneyIn: 0 as never,
        moneyOut: 0 as never,
        comment: "",
      },
    ],
    "elsewhere",
    "valuation-date",
  );
  if (!next.ok) throw new Error("The synthetic month was refused.");
  ledger = next.state;
  await open(port);
  expect(host.textContent).not.toContain("You have an unfinished import");
});

it("types a missing month from its own place in the list", async () => {
  const { port } = realSave();
  await open(port);
  await toList();
  await typedMonth("2026-03-31", "1˙200,00");
  const gap = [...host.querySelectorAll("details")].find((item) => item.textContent.includes("February 2026"));
  if (gap === undefined) throw new Error("The gap is not named.");
  gap.open = true;
  await press(host, "Type this month");
  expect(field(host, ".type-month input[type=date]").value).toBe("2026-02-28");
  await month("2026-02-28", "1˙100,00");
  await expect.poll(() => lines().map((line) => line.slice(0, 16))).toEqual(["28 February 2026", "31 March 2026Typ"]);
});

it("asks which of two versions of a day to use, and takes the bank's", async () => {
  const { port } = realSave();
  await open(port);
  await toList();
  await typedMonth("2026-02-28", "1˙200,00");
  await chooseFile(host, "#history-more", "synthetic", "february.xlsx");
  await expect.poll(() => host.textContent).toContain("Two versions of this day");
  expect(host.textContent).toMatch(/1˙100,00.*in february\.xlsx and.*1˙200,00.*in what you typed/u);
  await press(host, "Continue");
  await expect.poll(() => document.activeElement?.textContent).toContain("Needs you");
  await press(host, "Use the bank's file");
  await press(host, "Continue");
  expect(host.textContent).toContain("1 statement, nothing saved yet");
});

it("says that a day is saved already in the form, before any value is asked for in vain", async () => {
  const { port } = realSave();
  await open(port);
  await toList();
  await press(host, "Type a month");
  await type(host, ".type-month input[type=date]", "2026-01-31");
  expect(host.querySelector(".type-month .field-error")?.textContent).toContain(
    'You already have a statement for this day. To correct it, press "Edit" under Saved statements.',
  );
  await press(host, "Add to your history");
  expect(host.querySelector(".type-month")).not.toBeNull();
  await press(host, "Back to the list");
  expect(lines()).toEqual([]);
});

it("takes one older file from its review into the list", async () => {
  const { port } = realSave();
  await open(port, reviewedFile(true, statementOf(950), "2025-12-31"));
  await chooseFile(host, "#statement-file", "synthetic", "december.xlsx");
  await expect.poll(() => offers(host)).toContain("Add it to your history");
  await press(host, "Add it to your history");
  await expect.poll(lines).toHaveLength(1);
  expect(lines()[0]).toContain("31 December 2025december.xlsx");
});

it("hides every amount of the list with the rest of the money", async () => {
  const { port } = realSave();
  await open(port, reviewedFile(), true);
  await toList();
  await press(host, "Type a month");
  await type(host, ".type-month input[type=date]", "2026-02-28");
  expect(host.textContent).not.toContain("1˙000,00");
  await month("2026-02-28", "1˙200,00");
  await chooseFile(host, "#history-more", "synthetic", "february.xlsx");
  await expect.poll(() => host.textContent).toContain("Two versions of this day");
  expect(host.textContent).not.toMatch(/1\.[12]00,00/u);
});

it("stops at a save nobody can answer for, and never offers it again as new", async () => {
  const { port, sent } = realSave(() => RECORD_RESULTS.unknown);
  await open(port);
  await toList();
  await typedMonth("2026-02-28", "1˙100,00");
  await press(host, "Continue");
  await answerTo(host, "Did you buy or sell any funds", "No");
  await press(host, "Continue");
  await press(host, "Yes, save 1 statement");
  await expect.poll(() => offers(host)).toContain("Check what happened");
  expect(offers(host)).not.toContain("Back to the list");
  expect(sent).toHaveLength(1);
  // The answer was lost, the statement was not: read again, it is saved, so nothing of it is left to add.
  await open(port);
  expect(host.textContent).not.toContain("You have an unfinished import");
});
