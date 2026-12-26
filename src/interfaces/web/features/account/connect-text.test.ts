import type { ConnectOutcome } from "../../../../applications/session/session-model";
import { describe, expect, it } from "vitest";
import { describeConnect } from "./connect-text";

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
