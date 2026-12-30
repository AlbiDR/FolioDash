import { describe, expect, it } from "vitest";
import { describeTidy } from "../account-text";
import { describeArchive, describeArchiveOutcome, describeArchivePlan } from "./archive-text";

const ready = { status: "ready", url: "https://example.test/a" } as const;

describe("what is said about the statement archive", () => {
  it("announces the new file, and only while there is one to make", () => {
    expect(describeArchivePlan({ status: "none", statements: 1 })).toContain("your bank statement.");
    expect(describeArchivePlan({ status: "none", statements: 30 })).toContain("each of your 30 bank statements");
    expect(describeArchivePlan({ status: "none", statements: 0 })).toBeNull();
    expect(describeArchivePlan({ ...ready, statements: 2, waiting: 1 })).toBeNull();
    expect(describeArchivePlan(undefined)).toBeNull();
  });
  it("says whether every statement is in it", () => {
    expect(describeArchive({ ...ready, statements: 30, waiting: 0 })).toContain("complete: 30 statements");
    expect(describeArchive({ ...ready, statements: 30, waiting: 1 })).toBe(
      "1 of 30 statements still to archive. FolioDash adds it by itself.",
    );
    expect(describeArchive({ ...ready, statements: 30, waiting: 2 })).toContain("adds them by itself");
    expect(describeArchive({ ...ready, statements: 0, waiting: 0 })).toBeNull();
    expect(describeArchive({ status: "none", statements: 3 })).toBeNull();
  });
  it("speaks only when something was added or went wrong", () => {
    expect(describeArchiveOutcome({ status: "kept", statements: 3, added: 0 })).toBeNull();
    expect(describeArchiveOutcome({ status: "nothing" })).toBeNull();
    expect(describeArchiveOutcome({ status: "superseded" })).toBeNull();
    expect(describeArchiveOutcome({ status: "unknown" })).toMatchObject({ good: false, uncertain: true });
    expect(describeArchiveOutcome({ status: "failed", failure: "forbidden" })?.body).toContain("works as usual");
  });
  it("comes after the organization and the move, and a failure never hides either", () => {
    const tidied = {
      status: "tidied",
      months: 2,
      withoutStatement: 0,
      folder: { status: "placed", moved: true },
    } as const;
    const added = describeTidy({ ...tidied, archive: { status: "kept", statements: 2, added: 2 } });
    expect(added).toMatchObject({ good: true, title: "Your data is organized" });
    expect(added.body).toMatch(/were made again.*in your FolioDash folder.*2 bank statements were added/u);
    const failed = describeTidy({ ...tidied, archive: { status: "failed", failure: "forbidden" } });
    expect(failed).toMatchObject({ good: false, title: "Organized. The statement archive is not complete" });
    expect(failed.body).toContain("in your FolioDash folder");
  });
});
