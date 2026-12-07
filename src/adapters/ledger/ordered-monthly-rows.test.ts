import { describe, expect, it } from "vitest";
import { twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { prepareMonthlyProposal, projectMonthlyRows } from "./ordered-monthly-rows";
import { checkedSources, commitOf, decodeRows, LedgerUpdateRequired } from "./row-ledger-decode";
import type { LedgerRow } from "./row-ledger-record";

function fixture() {
  const { sheet, ledger, sources } = twoSavedMonths();
  const end = sheet.rows.findIndex((row) => row.type === "COMMIT") + 1;
  const prefix = sheet.rows.slice(0, end);
  const pending = sheet.rows.slice(end);
  const winner = prepareMonthlyProposal(prefix, pending);
  const competing = pending.map((row): LedgerRow => ({
    ...row,
    revision: "late-revision",
    payload:
      row.type === "COMMIT" ? JSON.stringify({ ...commitOf(row.payload), commandId: "late-command" }) : row.payload,
  }));
  return { prefix, winner, competing, ledger, sources, original: sheet.rows };
}

describe("ordered monthly workbook rows", () => {
  it.each([false, true])("preserves legacy references and ignores a competing append (ordered: %s)", (ordered) => {
    const { prefix, winner, competing, ledger, sources, original } = fixture();
    const loser = ordered ? prepareMonthlyProposal(prefix, competing) : competing;
    const rows = [...prefix, ...winner, ...loser];
    expect(() => decodeRows(rows)).toThrow(ordered ? LedgerUpdateRequired : /older version/u);
    const projected = projectMonthlyRows(rows);
    expect(projected).toEqual(original);
    const checked = decodeRows(projected);
    expect(checked.state).toEqual(ledger);
    expect(checkedSources(projected, checked)).toEqual(sources);
  });

  it("rejects an altered losing receipt instead of omitting a damaged proposal", () => {
    const { prefix, winner, competing } = fixture();
    const loser = prepareMonthlyProposal(prefix, competing);
    const receipt = loser.at(-1);
    if (receipt === undefined) throw new Error("The synthetic proposal has no receipt.");
    const changed = { ...receipt, payload: receipt.payload.replace("late-command", "other-command") };
    expect(() => projectMonthlyRows([...prefix, ...winner, ...loser.slice(0, -1), changed])).toThrow(/receipt/u);
  });

  it("rejects a changed revision identifier even when it is changed on every row", () => {
    const { prefix, winner } = fixture();
    const renamed = winner.map((row) => ({ ...row, revision: "renamed" }));
    expect(() => projectMonthlyRows([...prefix, ...renamed])).toThrow(/receipt/u);
  });

  it("rejects an unrecognized predecessor even when the proposal is sealed", () => {
    const { prefix, winner, competing } = fixture();
    const foreign = prefix.map((row) => ({ ...row, revision: "different-predecessor" }));
    const unknown = prepareMonthlyProposal(foreign, competing);
    expect(() => projectMonthlyRows([...prefix, ...winner, ...unknown])).toThrow(/predecessor/u);
  });

  it("refuses a proposal header longer than the safe cell length every row store keeps", () => {
    const { prefix, competing } = fixture();
    const padded = (length: number): LedgerRow[] =>
      competing.map((row) =>
        row.type === "META"
          ? { ...row, payload: JSON.stringify({ ...JSON.parse(row.payload), padding: "x".repeat(length) }) }
          : row,
      );
    expect(() => prepareMonthlyProposal(prefix, padded(40_000))).not.toThrow();
    expect(() => prepareMonthlyProposal(prefix, padded(45_500))).toThrow(/safe cell size/u);
  });
});
