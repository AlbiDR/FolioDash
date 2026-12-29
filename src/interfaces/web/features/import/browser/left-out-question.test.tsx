// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { RemoteSave, ReviewCategory } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import {
  answerTo,
  field,
  offers,
  press,
  settle,
  type,
  sayNothingMoved,
  saveNothingMoved,
} from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";
import { ExcelHistoryView } from "../excel-history-view";

// Money the bank lists under a category FolioDash has no rule for is left out only once the person says so (FD-037).
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const TITLE = "Some money in this file is not counted";
const QUESTION = "Leave it out of your portfolio?";
const ERROR = "Choose an answer to continue.";
/** The option of the question that Tab reaches, and the group that is marked when an answer is missing. */
const option = () => field(host, `[aria-label="${QUESTION}"] > button[tabindex="0"]`);
const marked = () => option().closest("fieldset");
const UNKNOWN: ReviewCategory = { label: "Synthetic plans", subtotal: euros(500), tracked: false, known: false };
const ACCOUNT: ReviewCategory = { label: "Conti correnti", subtotal: euros(100), tracked: false, known: true };

const reviewed = (categories: readonly ReviewCategory[]) => ({
  ...statementOf(1100),
  total: null,
  categories,
  adjustments: [],
});

function show(categories: readonly ReviewCategory[], ledger: LedgerState = oneMonth()) {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const sent: string[] = [];
  const port: RemoteSave = {
    ...save,
    record: (request, id, revision) => {
      sent.push(request.date);
      return save.record(request, id, revision);
    },
  };
  render(
    <PrivacyProvider hidden={false}>
      <CashQuestions
        statement={reviewed(categories)}
        date={date("2026-02-28")}
        ledger={ledger}
        createRevision={() => "synthetic-preview"}
        onRecord={() => undefined}
        save={port}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  return sent;
}

it("shows the amount and holds the way on until the money may be left out", async () => {
  const sent = show([ACCOUNT, UNKNOWN]);
  expect(host.textContent).toContain(TITLE);
  expect(host.textContent).toContain("Synthetic plans");
  expect(host.textContent).toContain("500,00");
  expect(host.textContent).not.toContain("Conti correnti");
  expect(host.textContent).not.toContain("nothing else to answer");
  expect(host.textContent).not.toContain(ERROR);

  await sayNothingMoved(host);
  expect(sent).toEqual([]);
  await expect.poll(() => document.activeElement).toBe(option());
  expect(marked()?.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(marked()?.getAttribute("aria-describedby") ?? "")?.textContent).toContain(ERROR);

  // "No" is an answer, and it says what to do instead. It never lets the file be saved.
  await answerTo(host, QUESTION, "No");
  expect(host.textContent).toContain("Enter the values by hand and add this money as a fund.");
  await sayNothingMoved(host);
  expect(sent).toEqual([]);
  expect(host.textContent).toContain("This file can only be saved without this money.");

  await answerTo(host, QUESTION, "Yes");
  expect(marked()?.getAttribute("aria-invalid")).toBeNull();
  expect(host.textContent).toContain("Your portfolio value will not include this money.");
  await saveNothingMoved(host);
  expect(sent).toEqual(["2026-02-28"]);
});

it("holds the full review of a first statement too", async () => {
  const sent = show([UNKNOWN], EMPTY_LEDGER);
  await type(host, ".fund-question input[type=text]", "900,00");
  await press(host, "Continue");
  expect(sent).toEqual([]);
  await answerTo(host, QUESTION, "Yes");
  await press(host, "Continue");
  await press(host, "Yes, save it");
  expect(sent).toEqual(["2026-02-28"]);
});

it("does not record a first statement until its starting amount is given, and points at the field", async () => {
  const sent = show([ACCOUNT], EMPTY_LEDGER);
  await press(host, "Continue");
  expect(sent).toEqual([]);
  const amount = field(host, ".fund-question input[type=text]");
  await expect.poll(() => document.activeElement).toBe(amount);
  expect(amount.getAttribute("aria-invalid")).toBe("true");
  expect(host.querySelector(".fund-question .field-error")?.textContent).toContain(
    "Enter how much you have put in so far",
  );
  await type(host, ".fund-question input[type=text]", "1˙000,00");
  expect(host.querySelector(".fund-question .facts")?.textContent).toMatch(/Your gain so far.*100,00/);
  expect(host.querySelector(".questions-rail")?.textContent).toContain("You have put in");
  await type(host, ".fund-question input[type=text]", "0");
  await press(host, "Continue");
  await press(host, "Yes, save it");
  expect(sent).toEqual(["2026-02-28"]);
});

it("sends a correction of an earlier amount to Edit, once money is said to have moved", async () => {
  show([ACCOUNT]);
  expect(host.textContent).not.toContain("under Saved statements");
  await press(host, "Yes, I bought or sold");
  expect(host.textContent).toContain('Press "Edit" under Saved statements.');
});

it("asks also when the amount cannot be read, and says so", () => {
  show([{ ...UNKNOWN, subtotal: null }]);
  expect(host.textContent).toContain("Amount not readable");
});

it("asks nothing for categories it knows, or for one worth exactly zero", async () => {
  const sent = show([ACCOUNT, { ...UNKNOWN, subtotal: euros(0) }]);
  expect(host.textContent).not.toContain(TITLE);
  await saveNothingMoved(host);
  expect(sent).toEqual(["2026-02-28"]);
});

it("asks once for several statements, names each one, and keeps the answer when going back", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ExcelHistoryView
        review={{
          entries: ["2026-02-28", "2026-03-31"].map((day) => ({
            id: day,
            fileName: "synthetic.xlsx",
            date: day,
            selected: true,
            sheet: {
              name: day,
              raw: { rows: [], date1904: false },
              outcome: { ok: true, statement: reviewed([UNKNOWN]) },
            },
          })),
          problems: [],
          setAside: [],
        }}
        ledger={oneMonth()}
        workbookId={WORKBOOK}
        onRecord={() => undefined}
        onLock={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await press(host, "Continue");
  expect(host.textContent).toContain("Synthetic plans, 28 February 2026");
  await answerTo(host, "Did you buy or sell any funds", "No");
  expect(host.textContent).toContain("1 answer is still missing.");
  await press(host, "Continue");
  expect(host.textContent).toContain(ERROR);
  expect(offers(host)).not.toContain("No, go back");
  await answerTo(host, QUESTION, "Yes");
  await press(host, "Continue");
  await expect.poll(() => offers(host)).toContain("No, go back");
  await press(host, "No, go back");
  await settle();
  expect(option().textContent).toBe("Yes");
  expect(option().getAttribute("aria-pressed")).toBe("true");
});

it("never takes a fund without any amount as nothing moved, once money moved", async () => {
  const sent = show([ACCOUNT]);
  await press(host, "Yes, I bought or sold");
  expect(host.textContent).not.toContain("Left empty counts as");
  await press(host, "Continue");
  expect(sent).toEqual([]);
  expect(host.querySelector(".fund-question .field-error")?.textContent).toContain("I did not buy or sell this fund");
  await type(host, ".cash-movement-fields input", "50");
  expect(host.textContent).toContain("Left empty counts as 0,00.");
  await press(host, "Continue");
  await press(host, "Yes, save it");
  expect(sent).toEqual(["2026-02-28"]);
});
