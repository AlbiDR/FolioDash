import { describe, expect, it } from "vitest";
import { date } from "../../../../../tests/fixtures/ledger-builders";
import { takenOffText } from "./taken-off-text";

const fixedDate = date("2026-02-28");
const stays = { name: "Global Equity", gone: false };
const leaves = { name: "Euro Bonds", gone: true };

describe("what a saved change says of the funds it took off", () => {
  it.each([
    [[], null],
    [[stays], "Global Equity is taken off the statement of 28 February 2026."],
    [[leaves], "Euro Bonds is taken off the statement of 28 February 2026. No other statement listed it."],
    [
      [stays, leaves],
      "Global Equity and Euro Bonds are taken off the statement of 28 February 2026. No other statement listed Euro Bonds.",
    ],
    [
      [leaves, { name: "Gold", gone: true }],
      "Euro Bonds and Gold are taken off the statement of 28 February 2026. No other statement listed them.",
    ],
  ])("names each fund, and never passes over one that left the history: %#", (takenOff, words) => {
    expect(takenOffText({ takenOff, fixedDate })).toBe(words);
  });

  it("calls a fund This fund on its own page, and says nothing before anything is saved", () => {
    expect(takenOffText({ takenOff: [stays], fixedDate }, "This fund")).toBe(
      "This fund is taken off the statement of 28 February 2026.",
    );
    expect(takenOffText({ takenOff: [stays], fixedDate: null })).toBeNull();
  });
});
