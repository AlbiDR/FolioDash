import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checksFor } from "../../../scripts/verify/project/touched-policy.ts";

const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
const names = (...changed: string[]): string[] => checksFor(changed, scripts).checks.map((check) => check.join(" "));

describe("the checks a change needs while it is made", () => {
  it("are the journeys of the part that changed, each once", () => {
    const both = names(
      "src/interfaces/web/features/import/money/money-page.tsx",
      "src/interfaces/web/features/expenses/day.tsx",
    );
    expect(both).toContain("audit:unfinished-import");
    expect(both).toContain("audit:expense-recovery");
    expect(both.filter((name) => name === "audit:interactions records")).toHaveLength(1);
    expect(both).not.toContain("audit:account-outcomes");
  });

  it("include an audit whose own script changed", () => {
    expect(names("scripts/audit/checkpoints.ts")).toEqual(["audit:checkpoints"]);
    expect(names("scripts/audit/interactions.ts", "src/interfaces/web/features/import/a.tsx")).toContain(
      "audit:interactions",
    );
  });

  it("need no browser journey or build for a test or a document", () => {
    const plan = checksFor(["src/interfaces/web/features/import/a.test.tsx", "docs/README.md"], scripts);
    expect(plan).toEqual({ checks: [], build: false, notes: [] });
  });

  it("say what is left to the full set when shared code or the design changed", () => {
    expect(checksFor(["src/core/values/decimal.ts", "design/build.mjs"], scripts).notes).toHaveLength(2);
    expect(checksFor(["src/interfaces/web/shared/ui/button.tsx"], scripts).notes).toHaveLength(1);
  });

  it("name only scripts that exist", () => {
    const parts = ["import", "expenses", "account", "checkpoints", "history", "activity", "overview"];
    const { checks } = checksFor(
      parts.map((part) => `src/interfaces/web/features/${part}/a.tsx`),
      scripts,
    );
    expect(checks.map(([script]) => script).filter((script) => scripts[script] === undefined)).toEqual([]);
  });
});
