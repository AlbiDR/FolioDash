import { describe, expect, it } from "vitest";
import { describeTidy } from "../account-text";
import { describeFolder, describeFolderChoice, describeFolderPlan } from "./folder-text";

describe("what is said about the folder", () => {
  it("claims a move only when Google confirmed it", () => {
    expect(describeFolder({ status: "placed", moved: true })).toMatchObject({ good: true });
    expect(describeFolder({ status: "unknown" })).toMatchObject({ good: false, uncertain: true });
    expect(describeFolder({ status: "failed", failure: "forbidden" })?.title).toBe(
      "Your sheet was not moved into its folder",
    );
    expect(describeFolder({ status: "sign-in-failed", reason: "closed" })?.good).toBe(false);
  });
  it("says nothing when the screen already shows the answer or it is no longer about this sheet", () => {
    expect(describeFolder({ status: "placed", moved: false })).toBeNull();
    expect(describeFolder({ status: "several" })).toBeNull();
    expect(describeFolder({ status: "superseded" })).toBeNull();
  });
  it("warns before the move, and only while there is one to make", () => {
    const folder = { id: "a", url: "https://example.test/a", createdTime: "2026-12-21T12:05:00.000Z" };
    expect(describeFolderPlan({ status: "none" })).toContain("creates a FolioDash folder");
    expect(describeFolderPlan({ status: "outside", folder })).toContain("moves your sheet into");
    expect(describeFolderPlan({ status: "inside", folder })).toBeNull();
    expect(describeFolderPlan(undefined)).toBeNull();
  });
  it("tells the move after the organization, and keeps both when the move did not succeed", () => {
    const tidied = { status: "tidied", months: 2, withoutStatement: 0 } as const;
    expect(describeTidy({ ...tidied, folder: { status: "placed", moved: true } })).toMatchObject({
      good: true,
      title: "Your data is organized",
      body: expect.stringContaining("now in your FolioDash folder") as unknown,
    });
    expect(describeTidy({ ...tidied, folder: { status: "unknown" } })).toMatchObject({
      good: false,
      uncertain: true,
      body: expect.stringContaining("were rebuilt") as unknown,
    });
  });
  it("names each folder by when it was made", () => {
    expect(describeFolderChoice("2026-12-21T12:05:00.000Z")).toMatch(/^Use the one from 21 December 2026, \d\d:05$/u);
    expect(describeFolderChoice("nonsense")).toBe("Use this folder");
  });
});
