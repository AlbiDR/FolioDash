import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chromeLaunch } from "./chrome.ts";

void describe("Chrome launch options for Playwright", () => {
  void it("uses the installed Chrome channel when CHROME_PATH is not set", () => {
    assert.deepEqual(chromeLaunch({}), { channel: "chrome" });
    assert.deepEqual(chromeLaunch({ CHROME_PATH: "" }), { channel: "chrome" });
  });

  void it("launches the executable CHROME_PATH names instead of a bundled browser", () => {
    assert.deepEqual(chromeLaunch({ CHROME_PATH: "/opt/chrome/chrome" }), { executablePath: "/opt/chrome/chrome" });
  });
});
