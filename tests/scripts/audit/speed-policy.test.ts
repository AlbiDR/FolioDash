import { describe, expect, it } from "vitest";
import {
  compareSpeed,
  differentMachine,
  passName,
  savedForRun,
  summarize,
  unmatched,
} from "../../../scripts/audit/motion/speed-policy.ts";

const row = (work: number) => ({ work, spread: 0, late: 0 });

describe("phone speed numbers", () => {
  it("takes the middle round, so one disturbed round does not decide", () => {
    const rounds = [
      { work: 100, late: 0 },
      { work: 900, late: 9 },
      { work: 110, late: 1 },
    ];
    expect(summarize(rounds)).toStrictEqual({ work: 110, spread: 800, late: 1 });
    expect(summarize(rounds.slice(0, 2)).work).toBe(500);
    expect(() => summarize([])).toThrow(/at least one round/u);
  });

  it("calls a fifth more work slower, and small differences not", () => {
    const [slow, same, short, unknown] = compareSpeed(
      { slow: row(1200), same: row(1050), short: row(30), unknown: row(500) },
      { slow: row(1000), same: row(1000), short: row(10) },
    );
    expect(slow).toMatchObject({ slower: true });
    expect(slow?.change).toBeCloseTo(0.2, 5);
    expect(same?.slower).toBe(false);
    expect(short?.slower).toBe(false);
    expect(unknown).toMatchObject({ slower: false, saved: null });
  });

  it("refuses numbers of another chip or browser version", () => {
    const machine = { chip: "Chip A", system: "darwin 27", engines: { Chrome: "150" } };
    expect(differentMachine(machine, machine)).toStrictEqual([]);
    expect(differentMachine({ ...machine, chip: "Chip B" }, machine)).toHaveLength(1);
    expect(differentMachine({ ...machine, engines: { Chrome: "151" } }, machine)).toHaveLength(1);
    expect(differentMachine({ ...machine, engines: { "Safari engine": "27" } }, machine)).toStrictEqual([]);
  });

  it("names every action that has no saved number, and every saved one that was not measured", () => {
    const [one, two, three] = [row(1), row(2), row(3)];
    expect(unmatched({ one, two }, { one, two })).toStrictEqual([]);
    expect(unmatched({ one, two }, { one, three })).toStrictEqual([
      "two has no saved number",
      "three is saved and was not measured",
    ]);
    expect(unmatched({ one }, {})).toHaveLength(1);
  });

  it("does not ask a part of the run for the engines and themes it left out, and for nothing less", () => {
    const saved = {
      "Chrome, dark, overview, scroll": row(1),
      "Chrome, light, overview, scroll": row(2),
      "Chrome, light, overview, renamed": row(3),
      "Old engine, light, overview, scroll": row(4),
    };
    expect(savedForRun(saved, [])).toStrictEqual(saved);
    expect(Object.keys(savedForRun(saved, [passName("Chrome", "dark")]))).toStrictEqual(Object.keys(saved).slice(1));
  });
});
