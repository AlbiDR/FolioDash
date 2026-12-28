import { describe, expect, it } from "vitest";
import { parseCommitRequest } from "./commit-request-parser";
import { syntheticIsin } from "../../../tests/fixtures/ledger-builders";

const A = syntheticIsin("FUNDA");

function valid(): Record<string, unknown> {
  return {
    commandId: "command-0001",
    expectedRevision: "",
    date: "2026-01-15",
    statement: { funds: [{ isin: A, name: "Fund A", marketValue: 100000 }], fundsSubtotal: 100000 },
    commands: [{ isin: A, action: "Start", moneyIn: 0, moneyOut: 0, comment: "", openingNetInvested: 90000 }],
  };
}

describe("parseCommitRequest", () => {
  it("accepts a well-formed request and keeps only known fields", () => {
    const parsed = parseCommitRequest({ ...valid(), extra: "ignored" });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.request.commands[0]).toEqual({
        isin: A,
        action: "Start",
        moneyIn: 0,
        moneyOut: 0,
        comment: "",
        openingNetInvested: 90000,
      });
      expect(Object.keys(parsed.request).sort()).toEqual([
        "commandId",
        "commands",
        "date",
        "expectedRevision",
        "statement",
      ]);
    }
  });

  it("keeps the ISIN a fund known by name is listed under, and refuses one that is not valid", () => {
    const listed = (listedAs: unknown) =>
      parseCommitRequest({
        ...valid(),
        commands: [{ isin: "NAME-0123456789ABCDEF", action: "Keep", moneyIn: 0, moneyOut: 0, comment: "", listedAs }],
      });
    const parsed = listed(A.toLowerCase());
    expect(parsed.ok && parsed.request.commands[0]?.listedAs).toBe(A);
    for (const wrong of ["XS1", 5, null]) expect(listed(wrong).ok).toBe(false);
  });

  it("normalises an ISIN written in lower case", () => {
    const body = valid();
    body["statement"] = { funds: [{ isin: A.toLowerCase(), name: "Fund A", marketValue: 1 }], fundsSubtotal: 1 };
    const parsed = parseCommitRequest(body);
    expect(parsed.ok && parsed.request.statement.funds[0]?.isin).toBe(A);
  });

  it.each([
    ["not an object", "text"],
    ["a null body", null],
    ["an array", []],
  ])("refuses %s", (_label, body) => {
    expect(parseCommitRequest(body).ok).toBe(false);
  });

  it.each<[string, (body: Record<string, unknown>) => void]>([
    [
      "a missing command id",
      (body) => {
        delete body["commandId"];
      },
    ],
    [
      "a short command id",
      (body) => {
        body["commandId"] = "x";
      },
    ],
    [
      "a missing expected revision",
      (body) => {
        delete body["expectedRevision"];
      },
    ],
    [
      "an impossible date",
      (body) => {
        body["date"] = "2026-02-30";
      },
    ],
    [
      "a date with a time",
      (body) => {
        body["date"] = "2026-01-15T10:00:00Z";
      },
    ],
    [
      "a bad ISIN",
      (body) => {
        body["statement"] = { funds: [{ isin: "US0378331006", name: "x", marketValue: 1 }], fundsSubtotal: 1 };
      },
    ],
    [
      "fractional cents",
      (body) => {
        body["statement"] = { funds: [{ isin: A, name: "x", marketValue: 1.5 }], fundsSubtotal: 1 };
      },
    ],
    [
      "a negative value",
      (body) => {
        body["statement"] = { funds: [{ isin: A, name: "x", marketValue: -1 }], fundsSubtotal: 1 };
      },
    ],
    [
      "a text amount",
      (body) => {
        body["statement"] = { funds: [{ isin: A, name: "x", marketValue: "100" }], fundsSubtotal: 1 };
      },
    ],
    [
      "an unknown action",
      (body) => {
        body["commands"] = [{ isin: A, action: "Delete", moneyIn: 0, moneyOut: 0, comment: "" }];
      },
    ],
    [
      "a missing comment",
      (body) => {
        body["commands"] = [{ isin: A, action: "Keep", moneyIn: 0, moneyOut: 0 }];
      },
    ],
    [
      "a bad opening amount",
      (body) => {
        body["commands"] = [
          { isin: A, action: "Start", moneyIn: 0, moneyOut: 0, comment: "", openingNetInvested: "9" },
        ];
      },
    ],
    [
      "decisions that are not a list",
      (body) => {
        body["commands"] = "none";
      },
    ],
  ])("refuses %s", (_label, mutate) => {
    const body = valid();
    mutate(body);
    expect(parseCommitRequest(body).ok).toBe(false);
  });
});

describe("parseCommitRequest: the bank statement", () => {
  const base = (): Record<string, unknown> => ({
    commandId: "command-0001",
    expectedRevision: "",
    date: "2026-01-31",
    statement: { funds: [], fundsSubtotal: 0 },
    commands: [],
  });

  it("accepts a request with no statement, as older callers send", () => {
    const parsed = parseCommitRequest(base());
    expect(parsed.ok && parsed.request.source).toBeUndefined();
  });

  it("reads a stored statement, treating an empty cell sent as null as an empty cell", () => {
    const parsed = parseCommitRequest({
      ...base(),
      source: {
        sheetName: "Il Mio Patrimonio",
        sheet: { date1904: false, rows: [[null, { kind: "text", text: "Fondi" }]] },
      },
    });
    expect(parsed.ok && parsed.request.source?.sheetName).toBe("Il Mio Patrimonio");
    expect(parsed.ok && parsed.request.source?.sheet.rows[0]).toEqual([undefined, { kind: "text", text: "Fondi" }]);
  });

  it.each([
    ["no sheet name", { sheet: { date1904: false, rows: [] } }],
    ["a sheet name that is too long", { sheetName: "x".repeat(201), sheet: { date1904: false, rows: [] } }],
    ["an unreadable sheet", { sheetName: "S", sheet: { date1904: false, rows: [[{ kind: "image" }]] } }],
    ["a source that is not an object", "nope"],
  ])("refuses a statement with %s, never repairing it", (_name, source) => {
    expect(parseCommitRequest({ ...base(), source }).ok).toBe(false);
  });
});
