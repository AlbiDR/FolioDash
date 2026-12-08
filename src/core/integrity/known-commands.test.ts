import { describe, expect, it } from "vitest";
import { holdsEveryCommand, sameCommand } from "./known-commands";

const a = { id: "a", amount: 1 };
const b = { id: "b", amount: 2 };

describe("holdsEveryCommand", () => {
  it("allows later additions and any order", () => {
    expect(holdsEveryCommand([b, a], [a])).toBe(true);
    expect(holdsEveryCommand([a], [])).toBe(true);
  });
  it("refuses a missing or altered command", () => {
    expect(holdsEveryCommand([b], [a])).toBe(false);
    expect(holdsEveryCommand([{ id: "a", amount: 9 }], [a])).toBe(false);
  });
  it("compares by canonical content, not key order", () => {
    expect(holdsEveryCommand([{ amount: 1, id: "a" }], [a])).toBe(true);
  });
});

describe("sameCommand", () => {
  it("matches the same content in any key order and refuses different content under one id", () => {
    expect(sameCommand(a, { amount: 1, id: "a" })).toBe(true);
    expect(sameCommand(a, { id: "a", amount: 9 })).toBe(false);
  });
});
