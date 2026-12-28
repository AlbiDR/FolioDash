import { describe, expect, it } from "vitest";
import { choiceForKey } from "./choice-keys";

const press = (key: string, held: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>> = {}) => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...held,
});

describe("choiceForKey", () => {
  it("goes to the neighbor, and round at both ends", () => {
    expect(choiceForKey(press("ArrowRight"), 1, 4, false)).toBe(2);
    expect(choiceForKey(press("ArrowLeft"), 1, 4, false)).toBe(0);
    expect(choiceForKey(press("ArrowRight"), 3, 4, false)).toBe(0);
    expect(choiceForKey(press("ArrowLeft"), 0, 4, false)).toBe(3);
  });

  it("follows the direction of the page", () => {
    expect(choiceForKey(press("ArrowRight"), 1, 4, true)).toBe(0);
    expect(choiceForKey(press("ArrowLeft"), 1, 4, true)).toBe(2);
  });

  it("goes to the first and the last", () => {
    expect(choiceForKey(press("Home"), 2, 4, false)).toBe(0);
    expect(choiceForKey(press("End"), 0, 4, false)).toBe(3);
  });

  it("sets out from the first option while nothing is chosen", () => {
    expect(choiceForKey(press("ArrowRight"), -1, 4, false)).toBe(1);
    expect(choiceForKey(press("ArrowLeft"), -1, 4, false)).toBe(3);
  });

  it("leaves every other key and the browser's shortcuts alone", () => {
    expect(choiceForKey(press("Enter"), 1, 4, false)).toBeNull();
    for (const held of ["altKey", "ctrlKey", "metaKey", "shiftKey"])
      expect(choiceForKey(press("ArrowLeft", { [held]: true }), 1, 4, false)).toBeNull();
    expect(choiceForKey(press("Home"), -1, 0, false)).toBeNull();
  });
});
