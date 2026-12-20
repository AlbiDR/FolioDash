import { describe, expect, it } from "vitest";
import { parseShard, pick, shardFrom, WHOLE } from "../../../scripts/lib/shard";

describe("shares of a task list", () => {
  it("reads one-based shares and refuses anything else", () => {
    expect(parseShard("2/3")).toEqual({ index: 1, count: 3 });
    for (const bad of ["0/2", "3/2", "1/0", "a/b", "1", "1/2/3", ""]) expect(() => parseShard(bad)).toThrow();
  });

  it("finds the option among other arguments, or runs the whole list", () => {
    expect(shardFrom(["Safari engine", "--shard", "2/2"])).toEqual({ index: 1, count: 2 });
    expect(shardFrom(["Safari engine"])).toBe(WHOLE);
    expect(() => shardFrom(["--shard"])).toThrow();
  });

  it("deals every item to exactly one share", () => {
    const items = ["a", "b", "c", "d", "e"];
    const first = pick(items, { index: 0, count: 2 });
    const second = pick(items, { index: 1, count: 2 });
    expect(first).toEqual(["a", "c", "e"]);
    expect(second).toEqual(["b", "d"]);
    expect([...first, ...second].sort()).toEqual(items);
    expect(pick(items, WHOLE)).toEqual(items);
  });
});
