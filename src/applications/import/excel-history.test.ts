import { describe, expect, it, vi } from "vitest";
import { EXCEL_HISTORY_LIMITS, historyRows, planExcelHistory, prepareExcelHistory } from "./excel-history";
import type { ImportFile, ImportPreparer, ImportReview } from "./import-model";
import { EMPTY_LEDGER, type LedgerState, type StatementCadence } from "../../core/portfolio/ledger";
import { date, twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { syntheticSheet } from "../../../tests/fixtures/synthetic-fideuram-sheet";
import { interpretFideuramSheet } from "../../adapters/fideuram/fideuram-layout";

const interpreted = interpretFideuramSheet(syntheticSheet());
if (!interpreted.ok) throw new Error("Invalid synthetic fixture");
const sheet = { name: "Bank", raw: syntheticSheet(), outcome: { ok: true as const, statement: interpreted.statement } };
const file = (name: string): ImportFile => ({
  name,
  size: 1,
  lastModified: null,
  read: () => Promise.resolve(new Uint8Array()),
});
const review: ImportReview = {
  status: "reviewed",
  sheets: [sheet],
  dateCandidate: { date: date("2026-03-31"), source: "file-created" },
};
const prepare: ImportPreparer = () => Promise.resolve(review);

/** The list as the screen reads it, and what it can go on with. */
const plan = (
  entries: Parameters<typeof historyRows>[0],
  ledger: LedgerState,
  cadence?: StatementCadence,
  today?: ReturnType<typeof date>,
) => planExcelHistory(historyRows(entries, ledger, cadence, today));

describe("Excel history preparation", () => {
  it("keeps the original sheet and independent file dates for multiple bank exports", async () => {
    const result = await prepareExcelHistory([file("january.xlsx"), file("march.xlsx")], (input) =>
      Promise.resolve({
        ...review,
        dateCandidate: {
          date: date(input.name === "january.xlsx" ? "2026-01-31" : "2026-03-31"),
          source: "file-created",
        },
      }),
    );
    expect(result.problems).toEqual([]);
    expect(result.entries.map((entry) => entry.date)).toEqual(["2026-01-31", "2026-03-31"]);
    expect(result.entries[0]?.sheet.raw).toBe(sheet.raw);
    expect(new Set(result.entries.map((entry) => entry.id)).size).toBe(2);
  });

  it("never dates combined sheets from the container metadata", async () => {
    const result = await prepareExcelHistory([file("history.xlsx")], () =>
      Promise.resolve({
        ...review,
        sheets: [
          { ...sheet, name: "March", dateCandidate: date("2026-03-31") },
          { ...sheet, name: "April" },
        ],
      }),
    );
    expect(result.entries.map((entry) => entry.date)).toEqual(["2026-03-31", ""]);
  });

  it("does not substitute the container date when other sheets are unrecognized", async () => {
    const result = await prepareExcelHistory([file("combined.xlsx")], () =>
      Promise.resolve({ ...review, workbookSheetCount: 2, ignoredSheets: ["Unrecognized"] }),
    );
    expect(result.entries[0]?.date).toBe("");
    expect(result.setAside[0]?.message).toContain("Unrecognized");
  });

  it("reports unreadable, unsupported and thrown file failures without hiding valid files", async () => {
    const result = await prepareExcelHistory(
      [file("bad.xlsx"), file("notes.xlsx"), file("throws.xlsx"), file("good.xlsx")],
      (input) => {
        if (input.name === "bad.xlsx") return Promise.resolve({ status: "unreadable-file", message: "Invalid ZIP" });
        if (input.name === "notes.xlsx") return Promise.resolve({ ...review, sheets: [] });
        if (input.name === "throws.xlsx") throw new Error("private implementation detail");
        return Promise.resolve(review);
      },
    );
    expect(result.entries).toHaveLength(1);
    expect(result.problems).toEqual([]);
    expect(result.setAside.map((item) => item.fileName)).toEqual(["bad.xlsx", "notes.xlsx", "throws.xlsx"]);
    expect(JSON.stringify(result.setAside)).not.toContain("private implementation detail");
  });

  it("bounds files and total compressed bytes before parsing", async () => {
    const spy = vi.fn(prepare);
    expect(
      (
        await prepareExcelHistory(
          Array.from({ length: 241 }, () => file("x.xlsx")),
          spy,
        )
      ).entries,
    ).toEqual([]);
    expect(
      (await prepareExcelHistory([{ ...file("big.xlsx"), size: EXCEL_HISTORY_LIMITS.bytes + 1 }], spy)).problems,
    ).toHaveLength(1);
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects an oversized sheet selection as a whole", async () => {
    const result = await prepareExcelHistory([file("many.xlsx")], () =>
      Promise.resolve({ ...review, sheets: Array.from({ length: 241 }, () => sheet) }),
    );
    expect(result.entries).toEqual([]);
    expect(result.problems).toHaveLength(1);
  });

  it("bounds the total retained cells across multiple files", async () => {
    const huge = {
      ...sheet,
      raw: { ...sheet.raw, rows: Array.from({ length: 5001 }, () => Array.from({ length: 60 }, () => undefined)) },
    };
    const result = await prepareExcelHistory([file("large.xlsx")], () =>
      Promise.resolve({ ...review, sheets: [huge] }),
    );
    expect(result.entries).toEqual([]);
    expect(result.problems[0]).toContain("300,000 cells");
  });
});

describe("Excel history preflight", () => {
  it("orders statements by confirmed date, preserving gaps and source sheets", async () => {
    const result = await prepareExcelHistory([file("x.xlsx"), file("y.xlsx")], prepare);
    const entries = result.entries.map((entry, index) => ({
      ...entry,
      date: index === 0 ? "2026-06-30" : "2026-03-31",
    }));
    const ready = plan(entries, EMPTY_LEDGER);
    expect(ready.ok && ready.entries.map((entry) => entry.date)).toEqual(["2026-03-31", "2026-06-30"]);
  });

  it("blocks duplicates, missing dates, invalid sheets and dates already in the ledger", async () => {
    const { entries } = await prepareExcelHistory([file("x.xlsx"), file("y.xlsx")], prepare);
    expect(
      plan(
        entries.map((entry) => ({ ...entry, content: entry.id })),
        EMPTY_LEDGER,
      ).ok,
    ).toBe(false);
    expect(
      plan(
        entries.map((entry) => ({ ...entry, date: "" })),
        EMPTY_LEDGER,
      ).ok,
    ).toBe(false);
    const invalid = entries.map((entry) => ({
      ...entry,
      sheet: {
        ...entry.sheet,
        outcome: { ok: false as const, issues: [{ code: "does-not-reconcile", cell: "M5", message: "Mismatch" }] },
      },
    }));
    expect(plan(invalid.slice(0, 1), EMPTY_LEDGER).ok).toBe(false);
    expect(
      plan(
        entries.slice(0, 1).map((entry) => ({ ...entry, date: "2026-02-28" })),
        twoSavedMonths().ledger,
      ).ok,
    ).toBe(false);
  });

  it("requires explicit exclusion and at least one selected statement", async () => {
    const { entries } = await prepareExcelHistory([file("x.xlsx"), file("duplicate.xlsx")], prepare);
    expect(
      plan(
        entries.map((entry, index) => ({ ...entry, selected: index === 0 })),
        EMPTY_LEDGER,
      ).ok,
    ).toBe(true);
    expect(
      plan(
        entries.map((entry) => ({ ...entry, selected: false })),
        EMPTY_LEDGER,
      ).ok,
    ).toBe(false);
  });

  it("applies the kernel's existing monthly rule before asking any cash questions", async () => {
    const { entries } = await prepareExcelHistory([file("x.xlsx"), file("y.xlsx")], prepare);
    const sameMonth = entries.map((entry, index) => ({ ...entry, date: index === 0 ? "2026-03-01" : "2026-03-31" }));
    expect(plan(sameMonth, EMPTY_LEDGER).ok).toBe(false);
    const alreadyRecordedMonth = entries.slice(0, 1).map((entry) => ({ ...entry, date: "2026-02-28" }));
    expect(plan(alreadyRecordedMonth, twoSavedMonths().ledger).ok).toBe(false);
  });
  it("refuses a statement dated after today, and accepts one dated today", async () => {
    const [entry] = (await prepareExcelHistory([file("x.xlsx")], prepare)).entries;
    if (entry === undefined) throw new Error("The synthetic file gave no statement.");
    const [late] = historyRows([{ ...entry, date: "2026-06-02" }], EMPTY_LEDGER, "monthly", date("2026-06-01"));
    expect(late).toMatchObject({ state: "needs", why: "date", message: "2 June 2026 is after today." });
    expect(plan([{ ...entry, date: "2026-06-01" }], EMPTY_LEDGER, "monthly", date("2026-06-01")).ok).toBe(true);
  });
});

describe("where each statement of the list stands", () => {
  const read = (...files: readonly (readonly [name: string, day: string, raw?: typeof sheet.raw])[]) =>
    prepareExcelHistory(
      files.map(([name]) => file(name)),
      (input) => {
        const [, day = "", raw = sheet.raw] = files.find(([name]) => name === input.name) ?? [];
        return Promise.resolve({
          ...review,
          sheets: [{ ...sheet, raw }],
          dateCandidate: { date: date(day), source: "file-created" as const },
        });
      },
    );
  const other = { ...sheet.raw, rows: [...sheet.raw.rows, []] };
  const states = (rows: ReturnType<typeof historyRows>) => rows.map((row) => [row.entry.fileName, row.state]);

  it("leaves out an identical copy of the same day by itself, and goes on", async () => {
    const { entries } = await read(["a.xlsx", "2026-03-31"], ["a (1).xlsx", "2026-03-31"]);
    const rows = historyRows(entries, EMPTY_LEDGER);
    expect(states(rows)).toEqual([
      ["a.xlsx", "ready"],
      ["a (1).xlsx", "out"],
    ]);
    expect(rows[1]).toMatchObject({ why: "copy", message: "The same statement as a.xlsx." });
    expect(planExcelHistory(rows)).toMatchObject({ ok: true, entries: [{ fileName: "a.xlsx" }] });
  });

  it("asks about two different statements of one day, never choosing between them", async () => {
    const { entries } = await read(["a.xlsx", "2026-03-31"], ["b.xlsx", "2026-03-31", other]);
    const rows = historyRows(entries, EMPTY_LEDGER, "valuation-date");
    expect(rows.map((row) => row.state === "needs" && row.why)).toEqual(["clash", "clash"]);
    expect(planExcelHistory(rows)).toEqual({ ok: false, waiting: 2 });
  });

  it("asks about the same figures on two days only when the person gave a day, until they say both are right", async () => {
    const { entries } = await read(["a.xlsx", "2026-03-30"], ["b.xlsx", "2026-03-31"]);
    // A weekend: the files give both days, and nothing moved between them.
    expect(plan(entries, EMPTY_LEDGER, "valuation-date").ok).toBe(true);
    for (const given of [0, 1])
      expect(
        historyRows(
          entries.map((entry, index) => (index === given ? { ...entry, dayGiven: true } : entry)),
          EMPTY_LEDGER,
          "valuation-date",
        )[1],
      ).toMatchObject({ state: "needs", why: "copy" });
    const kept = entries.map((entry, index) => (index === 1 ? { ...entry, dayGiven: true, keptBoth: true } : entry));
    expect(plan(kept, EMPTY_LEDGER, "valuation-date").ok).toBe(true);
  });

  it("asks for the day when the name and the file disagree, and places the statement by its name", async () => {
    const { entries } = await read(["april.xlsx", "2026-04-30", other], ["march again.xlsx", "2026-12-27"]);
    expect(entries.map((entry) => entry.fileName)).toEqual(["march again.xlsx", "april.xlsx"]);
    expect(historyRows(entries, EMPTY_LEDGER)[0]).toMatchObject({ state: "needs", why: "date" });
    const answered = entries.map((entry) =>
      entry.doubt == null ? entry : { ...entry, date: entry.doubt.suggested, doubt: null },
    );
    const ready = plan(answered, EMPTY_LEDGER);
    expect(ready.ok && ready.entries.map((entry) => entry.date)).toEqual(["2026-03-31", "2026-04-30"]);
  });

  it("leaves out a saved day, takes an older one, and without a spreadsheet only later ones", async () => {
    const { ledger } = twoSavedMonths();
    const { entries } = await read(
      ["feb.xlsx", "2026-02-28"],
      ["old.xlsx", "2025-12-31"],
      ["new.xlsx", "2026-03-31", other],
    );
    const rows = historyRows(entries, ledger, "valuation-date");
    expect(rows.map((row) => row.state)).toEqual(["ready", "out", "ready"]);
    const alone = historyRows(entries, ledger, "monthly");
    expect(alone.map((row) => row.state)).toEqual(["out", "out", "ready"]);
    expect(alone[0]).toMatchObject({
      message: expect.stringMatching(/connect/iu) as string,
    });
    expect(rows[1]).toMatchObject({
      message: expect.stringContaining('press "Edit statement"') as string,
    });
    expect(planExcelHistory(rows).ok).toBe(true);
  });

  it("lets the good statements go on once a bad one is left out", async () => {
    const { entries } = await read(["a.xlsx", "2026-03-31"], ["b.xlsx", "2026-04-30", other]);
    const bad = { ok: false as const, issues: [{ code: "does-not-reconcile", cell: "M5", message: "Mismatch" }] };
    const mixed = entries.map((entry, index) =>
      index === 1 ? { ...entry, sheet: { ...entry.sheet, outcome: bad } } : entry,
    );
    expect(plan(mixed, EMPTY_LEDGER)).toEqual({ ok: false, waiting: 1 });
    const left = mixed.map((entry, index) => (index === 1 ? { ...entry, selected: false } : entry));
    expect(plan(left, EMPTY_LEDGER).ok).toBe(true);
  });
});
