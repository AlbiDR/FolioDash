import { beforeAll, describe, expect, it } from "vitest";
import { date, interpret, twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { verifyRebuild } from "../../applications/import/rebuild";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { sha256Hex } from "../../core/integrity/sha256";
import { fromSpreadsheetSerial, toSpreadsheetSerial } from "../../core/values/iso-date";
import { prepareDenseAppend, readDenseHistory } from "./dense-ledger-rows";
import { type LedgerRow, RowLedgerStore } from "./row-ledger-store";
import { readyWorkbook, setup } from "../../../tests/fixtures/google-adapters/direct-ledger-support";
import { appendLedgerRows, findLedgerSheet, readLedgerRows } from "../google/workbook/ledger-rows";
import { publishDenseWorkbookArchive } from "../../../tests/fixtures/history/dense-workbook";

function denseFixture(count: number) {
  const seed = twoSavedMonths();
  const [opening, held] = seed.sources;
  const [firstSnapshot, laterSnapshot] = seed.ledger.snapshots;
  if (opening === undefined || held === undefined || firstSnapshot === undefined || laterSnapshot === undefined)
    throw new Error("Expected synthetic source statements and checked snapshots.");
  const start = toSpreadsheetSerial(date("2024-01-01"));
  const sources = Array.from({ length: count }, (_, index) => {
    const when = fromSpreadsheetSerial(start + index, false);
    if (when === null) throw new Error("Expected a calendar date.");
    return { ...(index === 0 ? opening : held), date: when, commandId: `synthetic-${String(index)}` };
  });
  // Each later source holds the same positions and zero cash movements. Reuse the two checked
  // bank-derived snapshots. Full daily source replay is independently exercised in rebuild.test.ts.
  const built = {
    revision: "synthetic-rebuild",
    funds: seed.ledger.funds.map((fund) => ({ ...fund, firstDate: date("2024-01-01") })),
    snapshots: sources.map((source, index) => ({
      ...(index === 0 ? firstSnapshot : laterSnapshot),
      date: source.date,
    })),
  };
  const rows: LedgerRow[] = [];
  const ends: number[] = [];
  let head: ReturnType<typeof prepareDenseAppend>["head"] | null = null;
  sources.forEach((source, index) => {
    const revision = `dense-${String(index)}`;
    const next = { ...built, revision, snapshots: built.snapshots.slice(0, index + 1) };
    const receipt = { revision, commandId: source.commandId, requestHash: sha256Hex(canonicalJson(source)) };
    const append = prepareDenseAppend(head, next, receipt, source);
    rows.push(...append.rows);
    ends.push(rows.length);
    head = append.head;
  });
  return { rows, ends, sources, built };
}

describe("three years of compact dense ledger rows", () => {
  let fixture: ReturnType<typeof denseFixture>;
  beforeAll(() => {
    fixture = denseFixture(1096);
  });

  it("writes each daily valuation and synthetic bank source once", () => {
    const { rows } = fixture;
    expect(rows.filter((row) => row.type === "META")).toHaveLength(1096);
    expect(rows.filter((row) => row.type === "TIMELINE")).toHaveLength(1096);
    expect(rows.filter((row) => row.type === "SNAPSHOT")).toHaveLength(1096);
    expect(rows.filter((row) => row.type === "SOURCE")).toHaveLength(1096);
  });

  it("reopens all three years and preserves every record and receipt", () => {
    const { rows, sources, built } = fixture;
    const actual = readDenseHistory(rows);
    expect(canonicalJson(actual.state.snapshots) === canonicalJson(built.snapshots)).toBe(true);
    expect(actual.state.snapshots[59]?.date).toBe("2024-02-29");
    expect(actual.state.snapshots.at(-1)?.date).toBe("2026-12-31");
    expect(canonicalJson(actual.sources) === canonicalJson(sources)).toBe(true);
    expect(actual.receipts.size).toBe(1096);
  });

  it("reopens an exact earlier revision and keeps the production reader on legacy formats", () => {
    const { rows, ends } = fixture;
    const history = readDenseHistory(rows.slice(0, ends[59]));
    expect(history.state.snapshots.at(-1)?.date).toBe("2024-02-29");
    expect(history.receipts.size).toBe(60);
    const legacy = new RowLedgerStore({ readRows: () => rows, appendRows: () => {}, flush: () => {} });
    expect(legacy.load().status).toBe("update-required");
  });
});

async function ledgerSheet(google: ReturnType<typeof setup>["google"], workbookId: string): Promise<number> {
  const found = await findLedgerSheet(google.client, google.token, workbookId);
  if (!found.ok) throw new Error("Expected a ledger tab.");
  return found.value;
}

describe("gated compact dense ledger rows", () => {
  it("resumes a matching archive prefix and refuses a different destination history", async () => {
    const { rows, ends } = denseFixture(3);
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    const prefix = rows.slice(0, ends[0]);
    const ledger = await ledgerSheet(google, workbook.id);
    expect(await appendLedgerRows(google.client, google.token, workbook.id, ledger, prefix, [])).toMatchObject({
      ok: true,
    });
    expect(await publishDenseWorkbookArchive(google.client, google.token, workbook.id, rows)).toMatchObject({
      status: "verified",
    });
    expect(await publishDenseWorkbookArchive(google.client, google.token, workbook.id, prefix)).toEqual({
      status: "refused",
      confirmedRows: 0,
    });
  });
  it("refuses edited evidence, a lost middle revision, and a modified commit receipt", () => {
    const { rows, ends } = denseFixture(3);
    const middle = rows.findIndex((row) => row.revision === "dense-1" && row.type === "SOURCE");
    const damaged = rows.map((row, index) => (index === middle ? { ...row, payload: "{}" } : row));
    expect(() => readDenseHistory(damaged)).toThrow("failed record verification");
    expect(() => readDenseHistory([...rows.slice(0, ends[0]), ...rows.slice(ends[1])])).toThrow();
    const last = rows.at(-1);
    if (last === undefined) throw new Error("Expected a commit.");
    const altered = [...rows.slice(0, -1), { ...last, payload: last.payload.replace("synthetic-2", "other-command") }];
    expect(() => readDenseHistory(altered)).toThrow("invalid parent or receipt");
  });

  it("appends after an interrupted tail without adopting it and refuses rewrites", () => {
    const { rows, built, sources, ends } = denseFixture(2);
    const staged = rows.slice(0, -1);
    const before = readDenseHistory(staged);
    expect(before.state.snapshots).toHaveLength(1);
    expect(before.ignoredTrailingRows).toBeGreaterThan(0);
    const source = sources[1];
    if (source === undefined) throw new Error("Expected a source.");
    const receipt = { revision: "retry", commandId: source.commandId, requestHash: "synthetic" };
    const append = prepareDenseAppend(before, { ...built, revision: "retry" }, receipt, source);
    const recovered = readDenseHistory([...staged, ...append.rows]);
    expect(recovered.state.snapshots).toEqual(built.snapshots);
    expect(recovered.sources).toEqual(sources);
    expect(recovered.ignoredTrailingRows).toBe(0);
    expect(readDenseHistory(rows.slice(0, ends[0])).sources).toEqual(sources.slice(0, 1));
    expect(() =>
      prepareDenseAppend(
        recovered,
        { ...built, revision: "rewrite" },
        {
          ...receipt,
          revision: "rewrite",
          commandId: "rewrite",
        },
      ),
    ).toThrow("may append only one observation");
  });

  it("uses one predecessor claim for competing append batches and can reconcile a lost acknowledgement", async () => {
    const { rows, ends, built, sources } = denseFixture(3);
    const { google } = setup();
    const workbook = await readyWorkbook(google);
    const ledger = await ledgerSheet(google, workbook.id);
    const first = rows.slice(0, ends[0]);
    expect(await appendLedgerRows(google.client, google.token, workbook.id, ledger, first, [])).toMatchObject({
      ok: true,
    });
    const source = sources[1];
    if (source === undefined) throw new Error("Expected a source.");
    const alternate = prepareDenseAppend(
      readDenseHistory(first),
      {
        ...built,
        revision: "alternate",
        snapshots: built.snapshots.slice(0, 2),
      },
      { revision: "alternate", commandId: "alternate-command", requestHash: "synthetic" },
      {
        ...source,
        commandId: "alternate-command",
      },
    );
    const second = rows.slice(ends[0], ends[1]);
    const contenders = await Promise.all(
      [second, alternate.rows].map((pending) =>
        appendLedgerRows(google.client, google.token, workbook.id, ledger, pending, first),
      ),
    );
    expect(contenders.filter((result) => result.ok)).toHaveLength(1);
    const winner = await readLedgerRows(google.client, google.token, workbook.id);
    if (!winner.ok || "notALedger" in winner.value) throw new Error("Expected a checked ledger tab.");
    const head = readDenseHistory(winner.value.rows);
    expect(head.state.snapshots).toHaveLength(2);
    expect(head.receipts.size).toBe(2);
    const lastSource = sources[2];
    if (lastSource === undefined) throw new Error("Expected a source.");
    const last = prepareDenseAppend(
      head,
      { ...built, revision: "last" },
      { revision: "last", commandId: lastSource.commandId, requestHash: "synthetic" },
      lastSource,
    );
    google.faults.push({ match: /:batchUpdate$/u, append: true, network: true, applyFirst: true });
    expect(
      await appendLedgerRows(google.client, google.token, workbook.id, ledger, last.rows, winner.value.rows),
    ).toMatchObject({ ok: false, failure: "network" });
    const result = await readLedgerRows(google.client, google.token, workbook.id);
    if (!result.ok || "notALedger" in result.value) throw new Error("Expected a checked ledger tab.");
    const reconciled = readDenseHistory(result.value.rows);
    expect(reconciled.receipts.get(lastSource.commandId)?.revision).toBe("last");
    expect(reconciled.state.snapshots).toEqual(built.snapshots);
    expect(reconciled.sources).toHaveLength(3);
    expect(verifyRebuild(reconciled.state, reconciled.sources, interpret, "valuation-date")).toMatchObject({
      matching: 3,
      unreadable: [],
      differing: [],
    });
  });
});
