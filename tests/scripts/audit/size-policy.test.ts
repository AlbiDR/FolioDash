import { describe, expect, it } from "vitest";
import { sizeReport, startupScripts } from "../../../scripts/audit/startup/size-policy";

const accepted = { kilobytes: 166, since: "2026-12-26", reason: "synthetic" };

describe("the startup size report", () => {
  it("counts the page's script and its preloads once, and no other link", () => {
    const page = `<link rel="stylesheet" href="./assets/a.css"><link rel="modulepreload" crossorigin href="./assets/b.js">
      <script type="module" src="./assets/c.js"></script><script>inline()</script><link rel="modulepreload" href="./assets/b.js">`;
    expect(startupScripts(page)).toEqual(["./assets/b.js", "./assets/c.js"]);
  });

  it("stays quiet about a small change", () => {
    expect(sizeReport(175.9, accepted)).toEqual({
      text: "Startup scripts: 175.9 KB compressed, about the 166.0 KB of 2026-12-26.",
      grown: false,
    });
  });

  it("speaks up about growth, and says that nothing is blocked", () => {
    const report = sizeReport(180, accepted);
    expect(report.grown).toBe(true);
    expect(report.text).toContain("14.0 KB more than on 2026-12-26. Nothing is blocked.");
  });

  it("names a drop without calling it growth", () => {
    const report = sizeReport(120, accepted);
    expect(report.grown).toBe(false);
    expect(report.text).toContain("46.0 KB less");
  });
});
