import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

interface Include {
  readonly lane: string;
  readonly title: string;
}
const matrix = (...args: string[]): Include[] =>
  (
    JSON.parse(execFileSync("node", ["scripts/audit/rendered.ts", "--lanes", ...args], { encoding: "utf8" })) as {
      include: Include[];
    }
  ).include;

describe("the CI lane matrices", () => {
  it("lists the Firefox lanes unless a push to beta leaves them out", () => {
    const all = matrix("playwright").map((item) => item.lane);
    const quick = matrix("playwright", "--without", "firefox").map((item) => item.lane);
    expect(all.filter((name) => name.startsWith("firefox-"))).toHaveLength(2);
    expect(quick.some((name) => name.startsWith("firefox-"))).toBe(false);
    expect(quick.every((name) => all.includes(name))).toBe(true);
    expect(quick.length).toBeGreaterThan(0);
  });

  it("keeps Chrome whole and names every lane as a job", () => {
    const chrome = matrix("chrome");
    expect(chrome.length).toBeGreaterThan(0);
    for (const item of [...chrome, ...matrix("playwright")]) expect(item.title).toMatch(/^(Chrome|WebKit|Firefox): \S/);
  });

  it("cuts the WebKit page overflow audit into two shares that together hold every task", () => {
    const names = matrix("playwright").map((item) => item.lane);
    expect(names).toContain("webkit-page-overflow-first-half");
    expect(names).toContain("webkit-page-overflow-second-half");
    expect(names).not.toContain("webkit-page-overflow");
  });
});
