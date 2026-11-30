import { describe, expect, it } from "vitest";
import { PILL_FADE_BUFFER, PILL_HALF_WIDTH, labelOpacity } from "./pill-fade";

const label = (x: number, text = "Mar") => ({ text, x });

describe("labelOpacity", () => {
  it("shows every label fully when no pill is shown", () => {
    expect(labelOpacity(label(10), null)).toBe(1);
  });
  it("hides a label under the pill and one that names the same date", () => {
    expect(labelOpacity(label(100), { x: 120, text: "Jun" })).toBe(0);
    expect(labelOpacity(label(400, "Jun"), { x: 120, text: "Jun" })).toBe(0);
  });
  it("brings a label back evenly over the buffer, then fully", () => {
    const pill = { x: 0, text: "Jun" };
    expect(labelOpacity(label(PILL_HALF_WIDTH), pill)).toBe(0);
    expect(labelOpacity(label(PILL_HALF_WIDTH + PILL_FADE_BUFFER / 2), pill)).toBeCloseTo(0.5);
    expect(labelOpacity(label(PILL_HALF_WIDTH + PILL_FADE_BUFFER), pill)).toBe(1);
  });
});
