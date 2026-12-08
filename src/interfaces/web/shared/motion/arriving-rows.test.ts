import { describe, expect, it } from "vitest";
import { arrivingKeys } from "./arriving-rows";

describe("arrivingKeys", () => {
  it("counts nothing as arriving before anything was listed", () => {
    expect([...arrivingKeys(["a", "b"], null)]).toEqual([]);
  });

  it("returns only the keys that were not listed before, in their current order", () => {
    expect([...arrivingKeys(["c", "a", "d"], new Set(["a", "b"]))]).toEqual(["c", "d"]);
  });

  it("returns nothing when rows only stay or leave", () => {
    expect(arrivingKeys(["a"], new Set(["a", "b"])).size).toBe(0);
    expect(arrivingKeys([], new Set(["a"])).size).toBe(0);
  });
});
