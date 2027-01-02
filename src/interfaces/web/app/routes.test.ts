import { describe, expect, it } from "vitest";
import { behind, hrefOf, navEntryOf, type Route, routeFrom, trailTo } from "./routes";

describe("routeFrom", () => {
  it("reads the main screens", () => {
    expect(routeFrom("#expenses")).toEqual({ name: "expenses" });
    expect(routeFrom("#import")).toEqual({ name: "import" });
    expect(routeFrom("#history")).toEqual({ name: "history" });
    expect(routeFrom("#connection")).toEqual({ name: "connection" });
    expect(routeFrom("#reports")).toEqual({ name: "reports" });
  });

  it("reads the row of Your data that a link leads to", () => {
    const route = routeFrom("#connection/prices");
    expect(route).toEqual({ name: "connection", row: "prices" });
    expect(hrefOf(route)).toBe("#connection/prices");
    expect(navEntryOf(route)).toBe("connection");
    expect(routeFrom("#connection/nonsense")).toEqual({ name: "overview" });
  });

  it("still opens Reports from the address Month by month had", () => {
    expect(routeFrom("#reports")).toEqual({ name: "reports" });
    expect(hrefOf(routeFrom("#reports"))).toBe("#reports");
  });

  it("reads a month's report, the months of one fund and a month of Activity, and back to the same address", () => {
    for (const [hash, route] of [
      ["#reports/2026-12", { name: "report", month: "2026-12" }],
      ["#reports/fund/US0378331005", { name: "reports", fund: "US0378331005" }],
      ["#activity/2026-12", { name: "activity", month: "2026-12" }],
    ] as const) {
      expect(routeFrom(hash)).toEqual(route);
      expect(hrefOf(route)).toBe(hash);
    }
  });

  it("falls back to the list for a month or a fund that cannot be", () => {
    for (const part of ["2026-13", "2026-1", "nonsense", "fund/US0378331006", ""])
      expect(routeFrom(`#reports/${part}`)).toEqual({ name: "reports" });
    expect(routeFrom("#activity/2026-00")).toEqual({ name: "activity" });
  });

  it("reads a fund by a valid identifier only", () => {
    expect(routeFrom("#fund/US0378331005")).toEqual({ name: "fund", isin: "US0378331005" });
    expect(routeFrom("#fund/US0378331006")).toEqual({ name: "overview" });
    expect(routeFrom("#fund/")).toEqual({ name: "overview" });
    expect(routeFrom("#fund/<script>")).toEqual({ name: "overview" });
  });

  it("falls back to the overview for anything unknown or empty", () => {
    for (const hash of ["", "#", "#overview", "#nonsense"]) expect(routeFrom(hash)).toEqual({ name: "overview" });
  });
});

describe("activity route", () => {
  it("reads the activity screen and gives it its own navigation entry", () => {
    expect(routeFrom("#activity")).toEqual({ name: "activity" });
    expect(navEntryOf({ name: "activity" })).toBe("activity");
  });
});

describe("navEntryOf", () => {
  it("files the detail screens under the portfolio", () => {
    expect(navEntryOf({ name: "expenses" })).toBe("expenses");
    expect(navEntryOf({ name: "reports" })).toBe("reports");
    expect(navEntryOf({ name: "report", month: "2026-12" })).toBe("reports");
    expect(navEntryOf({ name: "fund", isin: "US0378331005" })).toBe("overview");
    expect(navEntryOf({ name: "import" })).toBe("import");
    expect(navEntryOf({ name: "history" })).toBe("import");
    expect(navEntryOf({ name: "connection" })).toBe("connection");
  });
});

describe("checkpoints route", () => {
  it("reads the checkpoints screen and files it under the portfolio", () => {
    expect(routeFrom("#checkpoints")).toEqual({ name: "checkpoints" });
    expect(navEntryOf({ name: "checkpoints" })).toBe("overview");
  });
});

describe("the way back", () => {
  const FUND = "#fund/US0378331005";
  const walk = (...hashes: string[]): string | null => {
    const trail = hashes.map(routeFrom).reduce<readonly Route[]>(trailTo, []);
    const back = behind(trail);
    return back === null ? null : hrefOf(back);
  };

  it("goes one screen back, to where this one was opened from", () => {
    expect(walk("#overview", FUND)).toBe("#overview");
    expect(walk("#overview", "#reports", FUND)).toBe("#reports");
    expect(walk("#overview", FUND, "#reports")).toBe(FUND);
    expect(walk("#import", "#reports")).toBe("#import");
    expect(walk("#connection", "#checkpoints")).toBe("#connection");
  });

  it("never goes in circles between two screens that open each other", () => {
    expect(walk("#overview", FUND, "#reports", FUND)).toBe("#overview");
  });

  it("is one press from a report, however many months were stepped through", () => {
    expect(walk("#overview", "#reports", "#reports/2026-12", "#reports/2026-11", "#reports/2026-10")).toBe("#reports");
    expect(walk("#overview", "#reports/2026-12", "#reports/2026-11")).toBe("#overview");
    expect(walk("#overview", "#reports", "#reports/fund/US0378331005")).toBe("#overview");
    expect(walk("#reports/2026-12", "#activity/2026-12")).toBe("#reports/2026-12");
  });

  it("goes to the list from a report opened by its address", () => {
    expect(walk("#reports/2026-12")).toBe("#reports");
  });

  it("has nowhere to go on a main screen, and goes to Portfolio from one opened by its address", () => {
    expect(walk("#overview", FUND, "#activity")).toBeNull();
    expect(walk(FUND)).toBe("#overview");
  });
});
