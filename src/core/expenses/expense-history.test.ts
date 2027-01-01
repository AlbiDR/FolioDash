import { describe, expect, it } from "vitest";
import { cents, date } from "../../../tests/fixtures/expenses/work-expenses-builders";
import {
  decodeExpenseBackup,
  encodeExpenseBackup,
  exactExpenseCommand,
  expenseBackup,
  headToken,
  parseExpenseHistory,
} from "./expense-history";
import type { ExpenseAmounts, ExpenseCommand } from "./work-expenses";

const amounts = (total: number): ExpenseAmounts => [cents(total), cents(0), cents(0), cents(0), cents(0)];

const command = (
  id: string,
  expectedRevision: string | null = null,
  total = 1_000,
  on = "2026-11-05",
): ExpenseCommand => ({ id, date: date(on), amounts: amounts(total), expectedRevision });

/** Two devices that each corrected the same first entry without seeing the other. */
const BRANCHES = [command("first"), command("phone", "first", 1_200), command("laptop", "first", 1_500)];

function tokenOf(...ids: string[]): string {
  const token = headToken(new Set(ids));
  if (token === null) throw new Error("No head was given.");
  return token;
}

describe("a stored expense command", () => {
  it("is read when it has exactly its four fields", () => {
    expect(exactExpenseCommand(command("first"))).toEqual(command("first"));
  });

  it("is refused with a field too many, a field too few, or a value that is no command", () => {
    const { expectedRevision, ...without } = command("first");
    expect(expectedRevision).toBeNull();
    expect(exactExpenseCommand(without)).toBeNull();
    expect(exactExpenseCommand({ ...command("first"), note: "" })).toBeNull();
    expect(exactExpenseCommand({ ...command("first"), date: "2026-02-30" })).toBeNull();
    expect(exactExpenseCommand(null)).toBeNull();
    expect(exactExpenseCommand("first")).toBeNull();
  });
});

describe("the revision a day answers to", () => {
  it("is nothing without an entry, and the entry itself when there is one", () => {
    expect(headToken(new Set())).toBeNull();
    expect(headToken(new Set(["first"]))).toBe("first");
  });

  it("names every conflicting entry, in any order", () => {
    expect(tokenOf("phone", "laptop")).toMatch(/^conflict:[0-9a-f]{64}$/);
    expect(tokenOf("phone", "laptop")).toBe(tokenOf("laptop", "phone"));
    expect(tokenOf("phone", "laptop")).not.toBe(tokenOf("phone", "tablet"));
  });
});

describe("the history of expense corrections", () => {
  it("is empty without a command, and refuses what is no list", () => {
    expect(parseExpenseHistory([])).toEqual({ days: [], commands: [], conflicts: [] });
    expect(parseExpenseHistory({ length: 0 })).toBeNull();
    expect(parseExpenseHistory(null)).toBeNull();
  });

  it("keeps the last correction of each day, with the days in order", () => {
    const commands = [
      command("later", null, 700, "2026-11-06"),
      command("first"),
      command("second", "first", 1_200),
      command("third", "second", 1_300),
    ];
    expect(parseExpenseHistory(commands)).toEqual({
      days: [
        { date: "2026-11-05", revision: "third", amounts: amounts(1_300) },
        { date: "2026-11-06", revision: "later", amounts: amounts(700) },
      ],
      commands,
      conflicts: [],
    });
  });

  it("shows both versions when two devices corrected the same entry, and counts neither", () => {
    expect(parseExpenseHistory(BRANCHES)).toEqual({
      days: [],
      commands: BRANCHES,
      conflicts: [
        {
          date: "2026-11-05",
          revision: tokenOf("laptop", "phone"),
          versions: [
            { revision: "laptop", amounts: amounts(1_500) },
            { revision: "phone", amounts: amounts(1_200) },
          ],
        },
      ],
    });
  });

  it("settles a conflict only when the choice names every version", () => {
    const choice = command("choice", tokenOf("laptop", "phone"), 1_400);
    expect(parseExpenseHistory([...BRANCHES, choice])).toMatchObject({
      days: [{ revision: "choice", amounts: amounts(1_400) }],
      conflicts: [],
    });
    expect(parseExpenseHistory([...BRANCHES, command("choice", tokenOf("laptop", "tablet"))])).toBeNull();
    // Answering one version leaves the other standing, so the day is still a conflict.
    expect(parseExpenseHistory([...BRANCHES, command("partial", "laptop")])?.conflicts[0]?.versions).toEqual([
      { revision: "partial", amounts: amounts(1_000) },
      { revision: "phone", amounts: amounts(1_200) },
    ]);
  });

  it("counts a command saved twice once, and refuses one identifier with two contents", () => {
    expect(parseExpenseHistory([command("first"), command("first")])?.commands).toEqual([command("first")]);
    expect(parseExpenseHistory([command("first"), command("first", null, 2_000)])).toBeNull();
  });

  it("refuses a broken command, and a correction of an entry it does not hold or of another day", () => {
    expect(parseExpenseHistory([command("first"), { id: "second" }])).toBeNull();
    expect(parseExpenseHistory([command("second", "first")])).toBeNull();
    expect(parseExpenseHistory([command("first"), command("second", "first", 1_000, "2026-11-06")])).toBeNull();
  });
});

describe("the expense backup", () => {
  const backup = expenseBackup(BRANCHES);

  it("names its format and version, and gives back the same history", () => {
    expect(backup).toMatchObject({ format: "foliodash-work-expenses", version: 1, commands: BRANCHES });
    expect(JSON.parse(encodeExpenseBackup(BRANCHES))).toEqual(backup);
    expect(decodeExpenseBackup(JSON.parse(encodeExpenseBackup(BRANCHES)))).toEqual(parseExpenseHistory(BRANCHES));
  });

  it("is refused when its format, version, checksum or an amount was changed", () => {
    expect(decodeExpenseBackup(null)).toBeNull();
    expect(decodeExpenseBackup({ ...backup, format: "another" })).toBeNull();
    expect(decodeExpenseBackup({ ...backup, version: 2 })).toBeNull();
    expect(decodeExpenseBackup({ ...backup, checksum: "0".repeat(64) })).toBeNull();
    expect(decodeExpenseBackup({ ...backup, commands: [command("first", null, 9_999)] })).toBeNull();
  });

  it("is refused when its history does not hold together, even with a right checksum", () => {
    expect(decodeExpenseBackup(expenseBackup([command("second", "first")]))).toBeNull();
  });
});
