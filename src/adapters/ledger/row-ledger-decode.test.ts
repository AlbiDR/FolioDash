import { describe, expect, it } from "vitest";
import { twoSavedMonths } from "../../../tests/fixtures/saved-months";
import { sha256Hex } from "../../core/integrity/sha256";
import { type LedgerRow, REVISION_SOURCES_SCHEMA, SCHEMA } from "./row-ledger-record";
import { DamagedLedger, LedgerUpdateRequired, decodeRows, decodeSources, recordsChecksum } from "./row-ledger-decode";

const REVISION = "revision-1";

// A row with a correct checksum for its own payload, unless the test overrides it.
function row(type: string, payload: string, checksum = sha256Hex(payload)): LedgerRow {
  return { type, payload, revision: REVISION, checksum } as LedgerRow;
}

const header = (extra: Record<string, unknown> = {}): string => JSON.stringify({ schema: SCHEMA, funds: [], ...extra });
const timeline = (): string => JSON.stringify([]);

// Closes the given records with a commit row whose count and checksum are correct, so that a test reaches the check it names.
function closed(records: readonly LedgerRow[], count = records.length): LedgerRow[] {
  const commit = row(
    "COMMIT",
    JSON.stringify({ count, commandId: "command-1", requestHash: "hash" }),
    recordsChecksum(records),
  );
  return [...records, commit];
}

function damage(rows: readonly LedgerRow[]): string {
  try {
    decodeRows(rows);
  } catch (error) {
    if (error instanceof DamagedLedger) return error.message;
    throw error;
  }
  throw new Error("expected the ledger to be reported as damaged");
}

describe("decoding a committed revision", () => {
  it("reads an empty ledger when there is no commit record", () => {
    expect(decodeRows([row("META", header())]).references).toEqual([]);
  });

  it("reports a commit record that is not in the expected form", () => {
    expect(damage([row("COMMIT", "5")])).toBe("A commit record is not in the expected form.");
  });

  it("reports a commit record that is not valid JSON", () => {
    expect(damage([row("COMMIT", "not json")])).toBe("A stored record is not valid JSON.");
  });

  it("reports a committed record whose checksum does not match its payload", () => {
    const records = [row("META", header(), "wrong"), row("TIMELINE", timeline())];
    expect(damage(closed(records))).toBe("A committed record failed its checksum.");
  });

  it("reports a committed revision with no header record first", () => {
    const records = [row("TIMELINE", timeline())];
    expect(damage(closed(records))).toBe("The committed revision has no header record.");
  });

  it("reports a committed revision holding a record type it should not", () => {
    const records = [row("META", header()), row("TIMELINE", timeline()), row("BOGUS", "{}")];
    expect(damage(closed(records))).toBe("The committed revision has an invalid structure.");
  });

  it("reports a committed revision with no timeline", () => {
    const records = [row("META", header()), row("SNAPSHOT", "{}")];
    expect(damage(closed(records))).toBe("The committed revision has an invalid structure.");
  });

  it("reports a commit whose count does not match the revision it closes", () => {
    const records = [row("META", header()), row("TIMELINE", timeline())];
    expect(damage(closed(records, 5))).toBe("The commit record does not match the revision it closes.");
  });

  it("reports a commit whose checksum does not match the revision it closes", () => {
    const records = [row("META", header()), row("TIMELINE", timeline())];
    const commit = row("COMMIT", JSON.stringify({ count: 2, commandId: "c", requestHash: "h" }), "not-the-checksum");
    expect(damage([...records, commit])).toBe("The commit record does not match the revision it closes.");
  });

  it("reports an invalid format version as damage", () => {
    const records = [row("META", header({ schema: 2.5 })), row("TIMELINE", timeline())];
    expect(damage(closed(records))).toBe("The ledger uses an unsupported format version.");
  });

  it("distinguishes a newer committed format from a damaged commit", () => {
    const records = [row("META", header({ schema: 3 })), row("TIMELINE", timeline())];
    expect(() => decodeRows(closed(records))).toThrow(LedgerUpdateRequired);
    expect(damage(closed(records, 3))).toBe("The commit record does not match the revision it closes.");
  });

  it("refuses a legacy commit after a newer format", () => {
    const newer = closed([row("META", header({ schema: 3 })), row("TIMELINE", timeline())]);
    const legacy = closed([row("META", header({ schema: REVISION_SOURCES_SCHEMA })), row("TIMELINE", timeline())]).map(
      (record) => ({ ...record, revision: "legacy-after-upgrade" }),
    );
    expect(damage([...newer, ...legacy])).toContain("after its format was upgraded");
  });

  it("reports a header that is not in the expected form", () => {
    const records = [row("META", JSON.stringify({ schema: SCHEMA })), row("TIMELINE", timeline())];
    expect(damage(closed(records))).toBe("The ledger header is not in the expected form.");
  });

  it("reports a recovery reference that is not a non-empty string", () => {
    const records = [row("META", header({ recoveryTarget: 5 })), row("TIMELINE", timeline())];
    expect(damage(closed(records))).toBe("The recovery reference is invalid.");
  });

  it("reports a timeline that is not a list of index and checksum pairs", () => {
    const records = [row("META", header()), row("TIMELINE", JSON.stringify({ not: "a list" }))];
    expect(damage(closed(records))).toBe("The ledger timeline is not in the expected form.");
  });

  it("reads a revision that uses the current format version", () => {
    const records = [
      row("META", JSON.stringify({ schema: REVISION_SOURCES_SCHEMA, funds: [] })),
      row("TIMELINE", timeline()),
    ];
    expect(() => decodeRows(closed(records))).not.toThrow();
  });
});

describe("a record with a valid checksum but the wrong shape", () => {
  // The checksum is a plain SHA-256 anyone can recompute, so it proves integrity, not that the content is a ledger.
  const good = '{"date":"2026-01-01","fundsSubtotal":0,"holdings":{}}';
  function ledger(funds: unknown[], snapshot: string): LedgerRow[] {
    const records = [
      row("META", header({ funds })),
      row("SNAPSHOT", snapshot),
      row("TIMELINE", JSON.stringify([[1, sha256Hex(snapshot)]])),
    ];
    return closed(records);
  }
  for (const [name, funds, snapshot] of [
    ["an empty snapshot", [], "{}"],
    ["a null snapshot", [], "null"],
    ["null holdings", [], '{"date":"2026-01-01","fundsSubtotal":0,"holdings":null}'],
    ["a null fund", [null], good],
  ] as const) {
    it(`is damaged, not a crash: ${name}`, () => {
      expect(() => decodeRows(ledger([...funds], snapshot))).toThrow(DamagedLedger);
    });
  }
});

describe("a stored statement whose commands have the wrong shape", () => {
  const command = { isin: "US0378331005", action: "Keep", moneyIn: 0, moneyOut: 0, comment: "" };
  function withCommands(commands: unknown[]): LedgerRow[] {
    const source = {
      date: "2026-01-31",
      commandId: "command-1",
      sheetName: "Statement",
      commands,
      sheet: { date1904: false, rows: [] },
    };
    const piece = JSON.stringify({ k: 0, n: 1, d: JSON.stringify(source) });
    return closed([row("META", header()), row("SOURCE", piece)]);
  }

  it("reads well-formed commands", () => {
    expect(decodeSources(withCommands([command]))[0]?.commands).toEqual([command]);
  });

  for (const [name, broken] of [
    ["a null command", null],
    ["a command without a comment", { ...command, comment: undefined }],
    ["an unknown action", { ...command, action: "Hold" }],
    ["an amount that is not whole cents", { ...command, moneyIn: 1.5 }],
    ["an invalid ISIN", { ...command, isin: "US0378331006" }],
    ["a name that is not text", { ...command, name: 7 }],
  ] as const) {
    it(`is damaged, not a crash later in replay: ${name}`, () => {
      expect(() => decodeSources(withCommands([broken]))).toThrow(DamagedLedger);
    });
  }
});

describe("the checksum over a revision's records", () => {
  it("is the SHA-256 of the list of type and payload pairs, escapes and broken characters included", () => {
    const records = [
      { type: "META", payload: '{"a":"\u00e9\n"}' },
      { type: "SOURCE", payload: "cut \ud83d" },
    ];
    // Written by hand: a quote, a line break and a lone half of a character are escaped, an accent is not.
    const text = String.raw`[["META","{\"a\":\"é\n\"}"],["SOURCE","cut \ud83d"]]`;
    expect(recordsChecksum(records)).toBe(sha256Hex(text));
    // The same text from an independent SHA-256.
    expect(recordsChecksum(records)).toBe("409f309115c7b21573f3a0c7ba6a71c0cf7da1080be24b1500ce78f379cacc05");
    expect(recordsChecksum([])).toBe(sha256Hex("[]"));
  });
});

describe("a damaged row in a history with stored statements", () => {
  const { sheet } = twoSavedMonths();
  const message = (read: () => unknown): string | null => {
    try {
      read();
      return null;
    } catch (error) {
      if (error instanceof DamagedLedger) return error.message;
      throw error;
    }
  };
  const records = sheet.rows.flatMap((stored, index) => (stored.type === "COMMIT" ? [] : [{ stored, index }]));

  it("is refused by the statement read whichever record of whichever revision it is", () => {
    expect(records.filter(({ stored }) => stored.type === "SOURCE").length).toBeGreaterThanOrEqual(2);
    expect(message(() => decodeSources(sheet.rows))).toBeNull();
    for (const { stored, index } of records) {
      // One space more: still the same JSON, so only the checksum can tell.
      const altered = sheet.rows.with(index, { ...stored, payload: `${stored.payload} ` });
      expect(message(() => decodeSources(altered))).toBe("A stored statement failed its checksum.");
      // Its own checksum made right again: the commit record's checksum still tells.
      const covered = altered.with(index, {
        ...stored,
        payload: `${stored.payload} `,
        checksum: sha256Hex(`${stored.payload} `),
      });
      expect(message(() => decodeSources(covered))).toBe(
        "A stored statement belongs to a revision that does not match its commit record.",
      );
    }
  });
});
