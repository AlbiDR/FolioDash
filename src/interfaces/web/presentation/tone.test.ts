import { describe, expect, it } from "vitest";
import { toneOf } from "./tone";

describe("toneOf", () => {
  it("names gains and losses by sign", () => {
    expect(toneOf(1)).toBe("gain");
    expect(toneOf(-0.01)).toBe("loss");
  });
  it("gives zero and missing figures no tone", () => {
    for (const value of [0, -0, null, undefined]) expect(toneOf(value)).toBeNull();
  });
});
