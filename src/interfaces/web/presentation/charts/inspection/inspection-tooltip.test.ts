import { describe, expect, it } from "vitest";
import { cardSide } from "./inspection-tooltip";

describe("cardSide", () => {
  it("sits after a point in the first part of the plot and before it in the last", () => {
    expect(cardSide("left", 0.2)).toBe("right");
    expect(cardSide("right", 0.9)).toBe("left");
  });

  it("keeps its side near the middle, so a wavering pointer does not hop it across the point", () => {
    expect(cardSide("right", 0.5)).toBe("right");
    expect(cardSide("left", 0.5)).toBe("left");
    expect(cardSide("right", 0.55)).toBe("right");
    expect(cardSide("left", 0.45)).toBe("left");
  });

  it("changes side once the point is well past the middle", () => {
    expect(cardSide("right", 0.6)).toBe("left");
    expect(cardSide("left", 0.4)).toBe("right");
  });
});
