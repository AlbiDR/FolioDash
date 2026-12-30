import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SUITE,
  SharedBudget,
  budgetOf,
  overloadNote,
  share,
  shareBeside,
  takeCores,
} from "../../../../scripts/lib/machine/cpu-budget.ts";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "foliodash-budget-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("the share of the machine a run gets", () => {
  it("leaves two cores free, shrinks beside other runs and is nothing when too little is left", () => {
    expect(budgetOf(11)).toBe(9);
    expect(share(9, 0, SUITE)).toBe(6);
    expect(share(9, 6, SUITE)).toBe(3);
    expect(share(9, 8, SUITE)).toBe(0);
  });

  it("is never nothing on a small machine that is idle", () => {
    expect(share(budgetOf(2), 0, SUITE)).toBe(1);
  });
});

it("a run takes no more than other programs leave idle", () => {
  expect(shareBeside(10.6, SUITE)).toEqual(SUITE);
  expect(shareBeside(3.4, SUITE)).toEqual({ most: 3, least: 2 });
  expect(shareBeside(1.9, SUITE)).toBeNull();
});

describe("the budget all sessions share", () => {
  it("never gives out more than there is, and gives a killed run's cores to the next", async () => {
    const other = spawn("sleep", ["30"]);
    const [first, second] = [new SharedBudget(folder, 9), new SharedBudget(folder, 9)];
    try {
      expect(first.take(other.pid ?? 0, "another session", { most: 8, least: 2 })).toBe(8);
      expect(second.take(process.pid, "this one", SUITE)).toBe(0);
      expect(second.holders()).toMatchObject([{ name: "another session", cores: 8 }]);
      other.kill("SIGKILL");
      await once(other, "exit");
      expect(second.take(process.pid, "this one", SUITE)).toBe(6);
    } finally {
      other.kill("SIGKILL");
      first.close();
      second.close();
    }
  });

  it("is asked once for a run and everything it starts", async () => {
    // This test runs inside a run that has its share already, except in CI, where there is no budget.
    const before = process.env["FOLIODASH_CORES"];
    expect(await takeCores({ most: 99, least: 99 })).toBe(
      process.env["CI"] === undefined && before !== undefined ? Number(before) : undefined,
    );
  });
});

it("a failure on an overloaded machine says so, and one on a calm machine does not", () => {
  expect(overloadNote(30, 11)).toContain("30 tasks for 11 cores");
  expect(overloadNote(12, 11)).toBeNull();
});
