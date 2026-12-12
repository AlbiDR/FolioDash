import { describe, expect, it } from "vitest";
import { refersTo } from "./camera-paint";

describe("refersTo", () => {
  it("reads a paint however the browser wrote its url", () => {
    expect(refersTo("fill: url(#fade);", "#fade")).toBe(true);
    expect(refersTo('fill: url("#fade");', "#fade")).toBe(true);
    expect(refersTo("fill: url('#fade')", "#fade")).toBe(true);
  });

  it("does not take a longer id for the same one", () => {
    expect(refersTo('fill: url("#fade-copy");', "#fade")).toBe(false);
    expect(refersTo("fill: red", "#fade")).toBe(false);
  });
});
