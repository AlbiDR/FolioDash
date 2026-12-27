import { describe, expect, it } from "vitest";
import type { TidyOutcome } from "../../../../../applications/session/session-model";
import { describeTidy } from "../account-text";
import { askRemoval, describeBankTabs, describeOldTabs } from "./bank-tabs-text";

const tidied: Extract<TidyOutcome, { status: "tidied" }> = { status: "tidied", months: 0, withoutStatement: 0 };

describe("the words about the old bank tabs", () => {
  it("asks for exactly the tabs there are, and says that a changed one stays", () => {
    expect(askRemoval(248)).toBe("Also remove the 248 old bank tabs");
    expect(askRemoval(1)).toBe("Also remove the old bank tab");
    expect(describeOldTabs(248, true)).toBe(
      "Your sheet still has 248 tabs of bank statements. Your statement archive holds the same pages, so they can go. Any tab you changed stays.",
    );
    expect(describeOldTabs(1, false)).toBe(
      "Your sheet still has a tab for one bank statement. Once your statement archive holds the same page, it can go. If you changed it, it stays.",
    );
  });

  it("names the tabs that stayed, and not an endless list of them", () => {
    const message = describeBankTabs({ status: "removed", removed: 3, kept: ["Bank 2026-01-31"] });
    expect(message).toMatchObject({ good: true });
    expect(message?.body).toContain("3 old bank tabs were removed.");
    expect(message?.body).toContain("1 bank tab stayed: Bank 2026-01-31.");
    const many = Array.from({ length: 10 }, (_, index) => `Bank 2026-01-${String(index + 10)}`);
    expect(describeBankTabs({ status: "removed", removed: 0, kept: many })?.body).toContain(
      "Bank 2026-01-17 and 2 more.",
    );
    expect(describeBankTabs({ status: "removed", removed: 0, kept: [] })).toBeNull();
  });

  it("tells a removal that waits, failed or is not known apart, inside the answer of Organize", () => {
    expect(describeTidy(tidied)).toMatchObject({ good: true, title: "Your data is organized" });
    expect(describeTidy(tidied).body).not.toContain("bank tab");
    expect(describeTidy({ ...tidied, bankTabs: { status: "waiting", for: "backup" } })).toMatchObject({
      good: false,
      title: "Organized. The old bank tabs are still there",
    });
    expect(describeTidy({ ...tidied, bankTabs: { status: "unknown", removed: 40 } })).toMatchObject({
      uncertain: true,
    });
    const failed = describeTidy({ ...tidied, bankTabs: { status: "failed", failure: "network", removed: 40 } });
    expect(failed).toMatchObject({ good: false });
    expect(failed.body).toContain("40 old bank tabs were removed.");
    expect(failed.body).toContain("Your records are not affected.");
  });
});
