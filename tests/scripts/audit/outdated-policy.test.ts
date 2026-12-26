import { describe, expect, it } from "vitest";
import {
  choose,
  daysBetween,
  parsePending,
  pendingSummary,
  pinnedActions,
  renderPending,
  renderReport,
  repinAction,
  splitSpec,
  updatePending,
  type PinnedAction,
} from "../../../scripts/audit/dependencies/outdated-policy";

describe("which version a package may move to on its own", () => {
  it("applies the newest release of the same major and holds the next major", () => {
    expect(choose("5.1.2", ["5.1.2", "5.1.3", "5.2.0", "6.0.0", "6.0.1"])).toEqual({ apply: "5.2.0", major: "6.0.1" });
  });

  it("ignores prereleases and anything not newer", () => {
    expect(choose("5.1.2", ["5.1.1", "5.2.0-beta.1", "6.0.0-alpha.3"])).toEqual({ apply: null, major: null });
  });

  it("treats a minor step below 1.0 as the breaking one", () => {
    expect(choose("0.163.0", ["0.163.1", "0.164.0"])).toEqual({ apply: "0.163.1", major: "0.164.0" });
  });

  it("applies nothing for a version it cannot read", () => {
    expect(choose("workspace:*", ["1.0.0"])).toEqual({ apply: null, major: null });
  });
});

describe("declared versions", () => {
  it("splits a prefix from the number and refuses other shapes", () => {
    expect(splitSpec("^8.4.4")).toEqual({ prefix: "^", version: "8.4.4" });
    expect(splitSpec("5.1.2")).toEqual({ prefix: "", version: "5.1.2" });
    expect(splitSpec("npm:typescript@7.1.2")).toBeNull();
    expect(splitSpec(">=26.0.0")).toBeNull();
  });
});

describe("pinned actions", () => {
  const sha = "a".repeat(40);
  const next = "b".repeat(40);
  const text = `- uses: actions/checkout@${sha} # v7.0.1\n- uses: github/codeql-action/analyze@${sha} # v4.39.7\n- uses: ./.github/actions/setup-project\n`;

  it("finds each pin with its release", () => {
    expect(pinnedActions(text)).toEqual([
      { repo: "actions/checkout", sha, version: "v7.0.1" },
      { repo: "github/codeql-action", sha, version: "v4.39.7" },
    ]);
  });

  it("moves only the named action", () => {
    const [checkout] = pinnedActions(text);
    expect(checkout).toBeDefined();
    const moved = repinAction(text, checkout as PinnedAction, next, "v7.0.2");
    expect(moved).toContain(`actions/checkout@${next} # v7.0.2`);
    expect(moved).toContain(`codeql-action/analyze@${sha} # v4.39.7`);
  });
});

describe("the record of held majors", () => {
  const typescript = { name: "typescript", kind: "npm" as const, current: "7.1.2", latest: "8.0.0" };
  const seen = [typescript];

  it("dates a new major today and keeps the date while the same major waits", () => {
    const first = updatePending([], seen, "2027-01-06");
    expect(first).toEqual([{ ...typescript, since: "2027-01-06" }]);
    expect(updatePending(first, [{ ...typescript, latest: "8.0.1" }], "2027-02-03")[0]?.since).toBe("2027-01-06");
  });

  it("restarts the date for a later major and drops one that was taken", () => {
    const first = updatePending([], seen, "2027-01-06");
    expect(updatePending(first, [{ ...typescript, latest: "9.0.0" }], "2027-03-03")[0]?.since).toBe("2027-03-03");
    expect(updatePending(first, [], "2027-03-03")).toEqual([]);
  });

  it("round-trips through its file and refuses a malformed one", () => {
    const pending = updatePending([], seen, "2027-01-06");
    expect(parsePending(renderPending(pending))).toEqual(pending);
    expect(() => parsePending("{}")).toThrow();
    expect(() => parsePending('[{"name":"x"}]')).toThrow();
  });

  it("counts whole days", () => {
    expect(daysBetween("2027-01-06", "2027-01-20")).toBe(14);
  });
});

describe("the report", () => {
  it("lists what moved, what waits and what could not be checked", () => {
    const pending = updatePending([], [{ name: "vite", kind: "npm", current: "8.4.4", latest: "9.0.0" }], "2027-01-06");
    const report = renderReport(
      [{ name: "axe-core", from: "4.14.1", to: "4.14.2" }],
      pending,
      ["some/action: no release"],
      "2027-01-20",
    );
    expect(report).toContain("- axe-core 4.14.1 to 4.14.2");
    expect(report).toContain("vite (npm) 8.4.4 to 9.0.0, waiting 14 days since 2027-01-06");
    expect(report).toContain("- some/action: no release");
  });

  it("names what waits because a workflow file would change, apart from what could not be checked", () => {
    const report = renderReport([], [], [], "2027-01-20", ["some/action v1.0.0 to 1.1.0"]);
    expect(report).toContain("may not change a workflow file:\n- some/action v1.0.0 to 1.1.0");
    expect(report).not.toContain("Could not be checked");
  });

  it("says plainly when nothing moved", () => {
    expect(renderReport([], [], [], "2027-01-20")).toContain("Nothing to update");
  });
});

describe("the doctor line", () => {
  it("is silent when nothing waits and lists the oldest first when something does", () => {
    expect(pendingSummary([], "2027-01-20")).toBeNull();
    const pending = [
      { name: "vite", kind: "npm" as const, current: "8.4.4", latest: "9.0.0", since: "2027-01-13" },
      { name: "typescript", kind: "npm" as const, current: "7.1.2", latest: "8.0.0", since: "2027-01-06" },
    ];
    expect(pendingSummary(pending, "2027-01-20")).toBe(
      "2 major update(s) held for a person: typescript 7.1.2 to 8.0.0 (14 days); vite 8.4.4 to 9.0.0 (7 days)",
    );
  });
});
