import { describe, expect, it } from "vitest";
import { twoSavedMonths } from "../../../../tests/fixtures/saved-months";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { prepareDenseAppend } from "../../ledger/dense-ledger-rows";
import type { LedgerRow } from "../../ledger/row-ledger-record";
import { BufferedRowSheet } from "./buffered-row-sheet";
import { DenseStore } from "./dense-store";

/** A made-up history of two statements, as the rows a sheet holds. */
function savedRows(): readonly LedgerRow[] {
  const { ledger, sources } = twoSavedMonths();
  const rows: LedgerRow[] = [];
  let head: ReturnType<typeof prepareDenseAppend>["head"] | null = null;
  for (const [index, source] of sources.entries()) {
    const revision = `dense-${String(index)}`;
    const snapshots = ledger.snapshots.slice(0, index + 1);
    const receipt = { revision, commandId: source.commandId, requestHash: sha256Hex(canonicalJson(source)) };
    const append = prepareDenseAppend(head, { ...ledger, revision, snapshots }, receipt, source);
    rows.push(...append.rows);
    head = append.head;
  }
  return rows;
}

/** As another read of the sheet gives them: equal text, other objects. */
const readAgain = (rows: readonly LedgerRow[]): LedgerRow[] => rows.map((row) => ({ ...row }));
const load = (rows: readonly LedgerRow[]) => new DenseStore(new BufferedRowSheet(rows)).load();

describe("a history that is read several times in one visit", () => {
  const rows = savedRows();

  it("is checked once while its rows are the same to the letter", () => {
    const first = load(readAgain(rows));
    const second = load(readAgain(rows));
    if (first.status !== "ok" || second.status !== "ok") throw new Error("Expected a sound history.");
    expect(second.state).toBe(first.state);
    expect(first.state.snapshots).toHaveLength(2);
  });

  it("is refused as soon as one character of any row differs, also right after it passed", () => {
    for (const [index, row] of rows.entries())
      for (const part of ["payload", "checksum"] as const) {
        expect(load(readAgain(rows)).status).toBe("ok");
        const changed = readAgain(rows);
        const last = row[part].at(-1) === "0" ? "1" : "0";
        changed[index] = { ...row, [part]: row[part].slice(0, -1) + last };
        expect(load(changed).status, `row ${String(index)}, ${part}`).toBe("damaged");
      }
  });

  it("gives a shorter history its own answer", () => {
    expect(load(readAgain(rows)).status).toBe("ok");
    const earlier = rows.slice(0, rows.findIndex(({ type }) => type === "COMMIT") + 1);
    const loaded = load(earlier);
    expect(loaded.status === "ok" ? loaded.state.snapshots.length : loaded.status).toBe(1);
  });
});
