// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import {
  type ExcelHistoryEntry,
  type ExcelHistoryReview,
  prepareExcelHistory,
} from "../../../../../applications/import/excel-history";
import type { ImportPreparer, RecordRequest, RemoteSave } from "../../../../../applications/import/import-model";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { nameFundId } from "../../../../../core/values/isin";
import { command, date, euros, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { between, everyFrame } from "../../../../../../tests/fixtures/saves/frames";
import {
  RECORD_RESULTS,
  WORKBOOK,
  answeringSave,
  oneMonth,
  statementOf,
} from "../../../../../../tests/fixtures/saves/outcomes";
import { answerTo, offers, press, settle, saveNothingMoved } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { CashQuestions } from "../cash-questions";
import { ExcelHistoryView } from "../excel-history-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const good = { ok: true as const, statement: { ...statementOf(1100), total: null, categories: [], adjustments: [] } };
const wrong = {
  ok: false as const,
  issues: [
    {
      code: "does-not-reconcile",
      cell: "M5",
      message: "The shares and price of Global Equity do not make its value.",
      figures: { made: euros(1450), says: euros(1540) },
    },
  ],
};
const entry = (id: string, day: string, extra: Partial<ExcelHistoryEntry> = {}): ExcelHistoryEntry => ({
  id,
  fileName: `${id}.xlsx`,
  date: day,
  selected: true,
  sheet: { name: "Sheet", raw: { rows: [], date1904: false }, outcome: good },
  ...extra,
});
const review = (
  entries: readonly ExcelHistoryEntry[],
  extra: Partial<ExcelHistoryReview> = {},
): ExcelHistoryReview => ({
  entries,
  setAside: [],
  problems: [],
  ...extra,
});
const show = (list: ExcelHistoryReview, prepare?: ImportPreparer, ledger = oneMonth()): void => {
  render(
    <PrivacyProvider hidden={false}>
      <ExcelHistoryView
        review={list}
        ledger={ledger}
        workbookId={WORKBOOK}
        onRecord={() => undefined}
        onLock={() => undefined}
        {...(prepare === undefined ? {} : { prepare })}
      />
    </PrivacyProvider>,
    host,
  );
};
const lines = (): string[] =>
  [...host.querySelectorAll(".history-list > li:not([inert]) .history-line")].map((line) => line.textContent);
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((item) => item.textContent.trim() === label);

it("sets a bad file aside, names it, and goes on with the good ones", async () => {
  show(
    review([entry("february", "2026-02-28")], {
      setAside: [{ id: "x", fileName: "notes.xlsx", message: "This is not a Fideuram list of holdings." }],
    }),
  );
  await settle();
  expect(lines()[1]).toBe("notes.xlsxThis is not a Fideuram list of holdings.Left out");
  await press(host, "Continue");
  expect(host.textContent).toContain("1 statement, nothing saved yet");
});

it("opens what waits, says both figures, and goes on once it is left out", async () => {
  show(
    review([
      entry("february", "2026-02-28"),
      entry("march", "2026-03-31", {
        sheet: { name: "Sheet", raw: { rows: [], date1904: false }, outcome: wrong },
      }),
    ]),
  );
  await settle();
  expect(host.textContent).toContain("1 of 2 statements ready. 1 needs you.");
  const open = host.querySelector("details[open]");
  // It goes to the statement that waits, and not on.
  await press(host, "Continue");
  await expect.poll(() => document.activeElement).toBe(open?.querySelector("summary"));
  expect(open?.textContent).toMatch(/Global Equity do not make its value.*1˙450,00.*1˙540,00/u);
  await press(open as HTMLElement, "Leave it out");
  expect(button("Continue")?.disabled).toBe(false);
  expect(lines()[1]).toContain("Left out");
  await expect.poll(() => document.activeElement?.tagName).toBe("SUMMARY");
});

it("takes a doubtful day only when the person presses the button", async () => {
  const doubt = { reason: "other-month" as const, suggested: date("2026-03-31") };
  show(review([entry("march again", "2026-04-27", { doubt })]));
  await settle();
  expect(lines()[0]).toContain("Date to confirm");
  expect(host.textContent).toContain("Its name points to March 2026, but the file was made on 27 April 2026.");
  await press(host, "Continue");
  await expect.poll(() => document.activeElement?.textContent).toContain("Date to confirm");
  await press(host, "Use this date");
  // February has no statement, and the list says so between the two it stands between.
  expect(lines()[0]).toContain("February 2026Between two statements");
  expect(lines()[1]).toContain("31 March 2026");
  expect(button("Continue")?.disabled).toBe(false);
});

it("says the year once for the missing months of one year", async () => {
  show(review([entry("march", "2026-03-31"), entry("june", "2026-06-30")]));
  await settle();
  expect(lines().join("|")).toContain("April to May 2026Between two statements");
});

it("shuts the answered statement and makes room for the month it brings, without a hop", async () => {
  const doubt = { reason: "other-month" as const, suggested: date("2026-03-31") };
  show(review([entry("march again", "2026-04-27", { doubt })]));
  await new Promise((done) => setTimeout(done, 700));
  const list = host.querySelector(".history-list") as HTMLElement;
  // What is under the list tells its height as the page has it.
  const under = (): number =>
    (button("Continue") as HTMLButtonElement).getBoundingClientRect().top - list.getBoundingClientRect().top;
  const seen = await everyFrame(1000, under, () => press(host, "Use this date"));
  expect(host.querySelectorAll(".history-list > li")).toHaveLength(2);
  const [from, to] = [seen[0] ?? 0, seen.at(-1) ?? 0];
  expect(to).toBeLessThan(from);
  expect(Math.max(...seen)).toBeLessThan(from + 4);
  expect(between(seen)).toBeGreaterThan(0);
});

it("takes another file in the place of a bad one, by date", async () => {
  const prepare: ImportPreparer = () =>
    Promise.resolve({
      status: "reviewed",
      sheets: [{ name: "Sheet", raw: { rows: [[{ kind: "text", text: "new" }]], date1904: false }, outcome: good }],
      dateCandidate: { date: date("2026-02-28"), source: "file-created" },
    });
  const first = await prepareExcelHistory([], prepare);
  expect(first.entries).toEqual([]);
  show(
    review([entry("march", "2026-03-31")], { setAside: [{ id: "x", fileName: "bad.xlsx", message: "Not readable." }] }),
    prepare,
  );
  await settle();
  const input = host.querySelector<HTMLInputElement>("input[type=file]#history-file-x");
  if (input === null) throw new Error("No way to choose another file");
  const files = new DataTransfer();
  files.items.add(new File(["synthetic"], "february.xlsx"));
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.poll(() => lines().map((line) => line.slice(0, 16))).toEqual(["28 February 2026", "31 March 2026mar"]);
});

it("keeps its buttons as they look while a file is read in a moment, and lets none of them answer", async () => {
  let read: (review: Awaited<ReturnType<ImportPreparer>>) => void = () => undefined;
  show(review([entry("march", "2026-03-31")]), () => new Promise((done) => (read = done)));
  await settle();
  const input = host.querySelector<HTMLInputElement>("#history-more") as HTMLInputElement;
  const files = new DataTransfer();
  files.items.add(new File(["synthetic"], "february.xlsx"));
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
  expect(button("Continue")?.disabled).toBe(false);
  await press(host, "Continue");
  expect(host.textContent).not.toContain("nothing saved yet");
  // One that takes long is told.
  await expect.poll(() => button("Continue")?.disabled).toBe(true);
  read({ status: "unreadable-file", message: "Synthetic." });
  await expect.poll(() => button("Continue")?.disabled).toBe(false);
});

const NAMED = nameFundId("Global Equity");
const LISTED = syntheticIsin("FUNDZ");
function typedMonth(): LedgerState {
  const result = applyImport(
    EMPTY_LEDGER,
    { funds: [{ isin: NAMED, name: "Global Equity", marketValue: euros(1000) }], fundsSubtotal: euros(1000) },
    date("2026-01-31"),
    [command(NAMED, "Start", { openingNetInvested: euros(900) })],
    "typed",
  );
  if (!result.ok) throw new Error("Invalid synthetic ledger");
  return result.state;
}

function askSame(listed: Readonly<Record<string, string>>): RecordRequest[] {
  const { save } = answeringSave(() => RECORD_RESULTS.recorded);
  const sent: RecordRequest[] = [];
  const port: RemoteSave = {
    ...save,
    record: (request, id, revision) => {
      sent.push(request);
      return save.record(request, id, revision);
    },
  };
  render(
    <PrivacyProvider hidden={false}>
      <CashQuestions
        statement={{
          funds: [{ isin: LISTED, name: "GLOBAL EQUITY A", marketValue: euros(1100) }],
          fundsSubtotal: euros(1100),
          categories: [],
          total: null,
          adjustments: [],
        }}
        date={date("2026-02-28")}
        ledger={typedMonth()}
        listed={listed}
        createRevision={() => "synthetic"}
        onRecord={() => undefined}
        save={port}
        workbookId={WORKBOOK}
      />
    </PrivacyProvider>,
    host,
  );
  return sent;
}

it("asks whether a typed fund is the file's before anything about money, and saves one fund", async () => {
  const sent = askSame({});
  await settle();
  expect(host.textContent).toContain("Is this the same fund?");
  expect(host.textContent).not.toContain("Did you sell all of it?");
  await press(host, "Continue");
  expect(sent).toEqual([]);
  expect(host.textContent).toContain("Choose an answer to continue.");
  await answerTo(host, "Is this the same fund?", "Yes");
  expect(host.textContent).toContain("Did you buy or sell since");
  await saveNothingMoved(host);
  expect(sent[0]?.commands).toEqual([expect.objectContaining({ isin: NAMED, action: "Keep", listedAs: LISTED })]);
  // What the bank wrote is sent as the bank wrote it.
  expect(sent[0]?.statement.funds[0]?.isin).toBe(LISTED);
});

it("asks about both funds when the person says they are two", async () => {
  askSame({});
  await settle();
  await answerTo(host, "Is this the same fund?", "No");
  expect(host.textContent).toContain("Did you sell all of it?");
  expect(host.textContent).toContain("You paid");
});

it("does not ask again once it was said", async () => {
  askSame({ [LISTED]: NAMED });
  await settle();
  expect(host.textContent).not.toContain("Is this the same fund?");
  expect(offers(host)).toContain("Yes, I bought or sold");
});
