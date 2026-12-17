import { describe, expect, it } from "vitest";
import { SIGN_IN_REASON, signInFailed } from "./google-text";

describe("a failed Google sign-in", () => {
  it("gives one reason everywhere, then what it means on that screen", () => {
    expect(signInFailed("blocked", "Nothing was saved.")).toBe(
      "The Google window was blocked. Allow pop-ups for this site and try again. Nothing was saved.",
    );
    expect(signInFailed("closed", "Nothing was created or changed.")).toBe(
      "The sign-in window was closed. Nothing was created or changed.",
    );
  });
  it("has a sentence for every reason, each a whole sentence", () => {
    for (const sentence of Object.values(SIGN_IN_REASON)) expect(sentence).toMatch(/^[A-Z].*\.$/u);
  });
});
