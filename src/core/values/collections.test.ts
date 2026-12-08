import { describe, expect, it } from "vitest";
import { groupBy, optionOf } from "./collections";

describe("groupBy", () => {
  it("keeps keys in first-seen order and items in the order given", () => {
    const groups = groupBy(["b1", "a1", "b2", "a2", "c1"], (item) => item.slice(0, 1));
    expect([...groups]).toEqual([
      ["b", ["b1", "b2"]],
      ["a", ["a1", "a2"]],
      ["c", ["c1"]],
    ]);
  });

  it("gives no groups for no items and accepts any iterable", () => {
    expect(groupBy([], (item: string) => item).size).toBe(0);
    expect([...groupBy(new Set([1, 2, 3]), (item) => item % 2)]).toEqual([
      [1, [1, 3]],
      [0, [2]],
    ]);
  });
});

describe("optionOf", () => {
  it("returns the allowed option that matches", () => {
    expect(optionOf(["all", "complete"] as const, "complete")).toBe("complete");
  });

  it("returns null for anything that is not an allowed option", () => {
    expect(optionOf(["all", "complete"] as const, "refunds")).toBeNull();
    expect(optionOf(["all"] as const, undefined)).toBeNull();
    expect(optionOf(["all"] as const, 3)).toBeNull();
  });
});
