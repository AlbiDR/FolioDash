import type { ConnectOutcome, RestoreOutcome } from "../../../../applications/session/session-model";
import { describe, expect, it } from "vitest";
import { UNCONFIRMED, describeConnect, describeRestore } from "./account-text";

describe("describeConnect", () => {
  it("names token renewal and superseded reads accurately", () => {
    const rejected = describeConnect({ status: "call-failed", failure: "unauthorised" });
    expect(rejected.title).toBe("Reconnect with Google");
    expect(rejected.body).toContain("Reconnect with Google");
    expect(rejected.body).toContain("saved copy was not changed");
    const superseded = describeConnect({ status: "superseded" });
    expect(superseded.title).toBe("This check was superseded");
    expect(superseded.body).not.toContain("rejected");
  });

  it("says a new sheet is ready, an update, or that nothing changed", () => {
    expect(describeConnect({ status: "connected", created: true, statements: 0, changed: true }).title).toBe(
      "Your Google Sheet is ready",
    );
    expect(describeConnect({ status: "connected", created: false, statements: 3, changed: true }).body).toContain(
      "3 statements",
    );
    expect(describeConnect({ status: "connected", created: false, statements: 1, changed: false }).title).toBe(
      "Already up to date",
    );
  });

  it("never reads a failure as success, and says the saved copy was not changed", () => {
    const failures: ConnectOutcome[] = [
      { status: "sign-in-failed", reason: "denied" },
      { status: "call-failed", failure: "network" },
      { status: "needs-attention", sheet: "missing", message: "gone" },
    ];
    for (const outcome of failures) expect(describeConnect(outcome).good).toBe(false);
    expect(describeConnect({ status: "call-failed", failure: "unavailable" }).body).toContain("not changed");
  });
});

describe("describeRestore", () => {
  it("keeps an uncertain restore distinct from a failure", () => {
    expect(describeRestore({ status: "unknown", message: "Check the workbook before trying again." })).toEqual({
      good: false,
      uncertain: true,
      title: "The result is not known yet",
      body: "Check the workbook before trying again.",
    });
  });

  it("separates success, nothing to do, and failure", () => {
    const outcomes: [RestoreOutcome, boolean][] = [
      [{ status: "restored", workbook: { id: "a", url: "b" } }, true],
      [{ status: "not-needed" }, true],
      [{ status: "nothing-to-restore" }, false],
      [{ status: "failed", message: "x" }, false],
      [{ status: "sign-in-failed", reason: "closed" }, false],
    ];
    for (const [outcome, good] of outcomes) expect(describeRestore(outcome).good).toBe(good);
  });
});

describe("describeVerify", () => {
  const report = (
    overrides: Partial<{
      months: number;
      matching: number;
      withoutStatement: number;
      differing: string[];
      unreadable: string[];
    }> = {},
  ) => ({
    status: "checked" as const,
    report: { months: 17, matching: 17, withoutStatement: 0, differing: [], unreadable: [], ...overrides } as never,
  });

  it("says the whole history can be rebuilt only when every month does", async () => {
    const { describeVerify } = await import("./account-text");
    expect(describeVerify(report())).toMatchObject({ good: true, title: "Your whole history can be rebuilt" });
  });

  it("says plainly which months cannot be checked, without calling them wrong", async () => {
    const { describeVerify } = await import("./account-text");
    const message = describeVerify(report({ matching: 12, withoutStatement: 5 }));
    expect(message.good).toBe(true);
    expect(message.title).toBe("What can be checked, matches");
    expect(message.body).toContain("12 of 17 months");
    expect(message.body).toContain("5 months have no attached bank statement");
  });

  it("explains a manual-only baseline without suggesting it is damaged or rebuilt", async () => {
    const { describeVerify } = await import("./account-text");
    const message = describeVerify(report({ months: 1, matching: 0, withoutStatement: 1 }));
    expect(message).toMatchObject({ good: true, title: "Saved records are valid" });
    expect(message.body).toContain("1 month has no attached bank statement");
    expect(message.body).toContain("manual entry");
    expect(message.body).toContain("cannot be replayed");
    expect(message.body).toContain("saved records still pass validation");
    expect(message.body).not.toContain("0 of 1");
  });

  it("names the months that do not match and never reports success for them", async () => {
    const { describeVerify } = await import("./account-text");
    const message = describeVerify(report({ matching: 16, differing: ["2026-02-28"] }));
    expect(message).toMatchObject({ good: false, title: "Something does not match" });
    expect(message.body).toContain("February 2026");
  });

  it("handles an empty ledger and every failure", async () => {
    const { describeVerify } = await import("./account-text");
    expect(describeVerify(report({ months: 0, matching: 0 })).title).toBe("Nothing to check yet");
    expect(describeVerify({ status: "failed", message: "x" }).good).toBe(false);
    expect(describeVerify({ status: "needs-attention", message: "x" }).good).toBe(false);
    expect(describeVerify({ status: "sign-in-failed", reason: "denied" }).good).toBe(false);
  });
});

describe("UNCONFIRMED", () => {
  it("never invites a blind retry after an action that may have written", () => {
    expect(UNCONFIRMED.body).toContain("could not be confirmed");
    expect(UNCONFIRMED.body).toContain("before trying again");
    expect(UNCONFIRMED.body).not.toMatch(/nothing .*changed/iu);
  });
});

describe("describeTabCount", () => {
  it("states the size plainly and adds a note only for a large workbook", async () => {
    const { describeTabCount, MANY_TABS } = await import("./account-text");
    expect(describeTabCount(1)).toBe("Your workbook has 1 tab.");
    expect(describeTabCount(MANY_TABS - 1)).not.toContain("keep an eye");
    expect(describeTabCount(MANY_TABS)).toContain("keep an eye");
  });
});
