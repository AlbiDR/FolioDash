import { describe, expect, it } from "vitest";
import { chromeLaunch } from "../../../scripts/lib/chrome.ts";

describe("Chrome launch options for Playwright", () => {
  it("uses the installed Chrome channel when CHROME_PATH is not set", () => {
    expect(chromeLaunch({})).toStrictEqual({ channel: "chrome" });
    expect(chromeLaunch({ CHROME_PATH: "" })).toStrictEqual({ channel: "chrome" });
  });

  it("launches the executable CHROME_PATH names instead of a bundled browser", () => {
    expect(chromeLaunch({ CHROME_PATH: "/opt/chrome/chrome" })).toStrictEqual({ executablePath: "/opt/chrome/chrome" });
  });
});
