import { describe, expect, it } from "vitest";
import { asRecord, isRecord } from "./record";

describe("plain records", () => {
  it("accepts plain objects and refuses arrays, null and scalars", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord(Object.create(null))).toBe(true);
    for (const value of [null, undefined, [], [1], "text", 0, true]) expect(isRecord(value)).toBe(false);
  });
  it("returns the same object, or null", () => {
    const value = { a: 1 };
    expect(asRecord(value)).toBe(value);
    expect(asRecord([value])).toBeNull();
    expect(asRecord(null)).toBeNull();
  });
});
