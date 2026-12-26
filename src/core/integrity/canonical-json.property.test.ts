import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalJson } from "./canonical-json";

/** The same value with every object's keys inserted in the opposite order. */
function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([key, child]) => [key, reverseKeys(child)]),
    );
  }
  return value;
}

/** The definition written plainly: every part in a list, keys sorted by UTF-16 unit, joined with commas. */
function byDefinition(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(byDefinition).join()}]`;
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const entries = Object.entries(value).sort(([left], [right]) => (left < right ? -1 : 1));
  return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${byDefinition(child)}`).join()}}`;
}

describe("canonical JSON", () => {
  it("is exactly the text its definition gives, broken characters included", async () => {
    await fc.assert(
      fc.property(fc.jsonValue({ stringUnit: "binary" }), (value) => {
        expect(canonicalJson(value)).toBe(byDefinition(value));
      }),
    );
  });

  it("does not depend on the order in which an object's keys were inserted", async () => {
    await fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(canonicalJson(reverseKeys(value))).toBe(canonicalJson(value));
      }),
    );
  });

  it("is a fixed point: canonicalising its own output changes nothing", async () => {
    await fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const once = canonicalJson(value);
        expect(canonicalJson(JSON.parse(once))).toBe(once);
      }),
    );
  });

  it("gives equal text only to values that are equal once their keys are sorted", async () => {
    const sorted = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(sorted);
      if (typeof value === "object" && value !== null) {
        return Object.fromEntries(
          Object.entries(value)
            .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
            .map(([key, child]) => [key, sorted(child)]),
        );
      }
      return value;
    };
    await fc.assert(
      fc.property(fc.jsonValue(), fc.jsonValue(), (left, right) => {
        if (canonicalJson(left) === canonicalJson(right)) {
          expect(JSON.stringify(sorted(left))).toBe(JSON.stringify(sorted(right)));
        }
      }),
    );
  });
});
