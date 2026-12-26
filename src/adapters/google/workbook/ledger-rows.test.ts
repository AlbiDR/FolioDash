import { expect, it } from "vitest";
import type { RestClient } from "../rest";
import { LEDGER_HEADER, LEDGER_TAB } from "../sheets-layout";
import { appendLedgerRows, findLedgerSheet, readLedgerRows } from "./ledger-rows";
import { newTab } from "../../../../tests/fixtures/fake-google-model";
import { readyWorkbook, setup } from "../../../../tests/fixtures/google-adapters/direct-ledger-support";

const answering =
  (status: number): RestClient =>
  () =>
    Promise.resolve({ status, json: () => Promise.resolve({}) });

it("reports a missing tab (Google's 400) as not a ledger", async () => {
  expect(await readLedgerRows(answering(400), "token", "sheet")).toEqual({ ok: true, value: { notALedger: true } });
});

it("keeps a timeout, a conflict or a redirect a failure to read, never a verdict on the tab", async () => {
  for (const status of [302, 408, 409]) {
    const result = await readLedgerRows(answering(status), "token", "sheet");
    expect(result.ok).toBe(false);
  }
});

const rows = [{ revision: "synthetic", type: "META", payload: "{}", checksum: "synthetic" }] as const;

it("adds nothing anywhere when the spreadsheet no longer has a tab of that number", async () => {
  const { google, token } = setup();
  const { id } = await readyWorkbook(google);
  const found = await findLedgerSheet(google.client, token, id);
  if (!found.ok) throw new Error("Expected a ledger tab.");
  // The same name under another number: the tab is found by its number, never by its name.
  const replacement = newTab(found.value + 1000, true, undefined);
  replacement.rows = [[...LEDGER_HEADER]];
  google.workbooks.get(id)?.set(LEDGER_TAB, replacement);
  for (const ordered of [true, false]) {
    expect(await appendLedgerRows(google.client, token, id, found.value, rows, [], ordered)).toEqual({
      ok: false,
      failure: "unexpected",
      status: 400,
    });
  }
  expect(replacement.rows).toEqual([[...LEDGER_HEADER]]);
  expect(google.namedRanges.get(id)?.size ?? 0).toBe(0);
});

it("writes to a ledger tab whose number is zero, which Google leaves out of its answers", async () => {
  const requests: string[] = [];
  const rest: RestClient = (request) => {
    requests.push(request.body ?? "");
    return Promise.resolve({
      status: 200,
      json: () => Promise.resolve({ sheets: [{ properties: { title: LEDGER_TAB } }] }),
    });
  };
  expect(await findLedgerSheet(rest, "token", "sheet")).toEqual({ ok: true, value: 0 });
  expect(await appendLedgerRows(rest, "token", "sheet", 0, rows, [], true)).toEqual({ ok: true, value: 1 });
  expect(requests[1]).toContain('"appendCells":{"sheetId":0,');
});

it("reports a spreadsheet without a ledger tab as not found, and a failed tab list as its own failure", async () => {
  expect(await findLedgerSheet(answering(200), "token", "sheet")).toEqual({ ok: false, failure: "not-found" });
  expect(await findLedgerSheet(answering(401), "token", "sheet")).toEqual({ ok: false, failure: "unauthorised" });
});
