import { afterEach, describe, expect, it, vi } from "vitest";
import { LEAVE_MESSAGE, activeLock, guardLockedLinks } from "./navigation-lock";
import type { Route } from "./routes";

afterEach(() => vi.unstubAllGlobals());

describe("which lock names the notice", () => {
  it("is none when nothing is held, and the expense draft when both are", () => {
    expect(activeLock(false, false)).toBeNull();
    expect(activeLock(true, false)).toBe("import");
    expect(activeLock(false, true)).toBe("expense");
    expect(activeLock(true, true)).toBe("expense");
    expect(activeLock(false, false, true)).toBe("draft");
    expect(activeLock(true, false, true)).toBe("import");
    expect(activeLock(false, true, true)).toBe("expense");
  });
});

describe("a click on a link while a review or draft is held", () => {
  class FakeElement {
    constructor(private readonly link: { href: string; target: string } | null) {}
    closest(): { href: string; target: string } | null {
      return this.link;
    }
  }
  function click(href: string, lock: "import" | "expense" | "draft" | null, route: Route = { name: "overview" }) {
    vi.stubGlobal("Element", FakeElement);
    vi.stubGlobal("window", { location: { origin: "https://example.test", pathname: "/FolioDash/" } });
    const event = {
      target: new FakeElement({ href, target: "" }),
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    };
    const notice = vi.fn();
    guardLockedLinks(event as unknown as MouseEvent, lock, route, notice);
    return { event, notice };
  }

  it("is stopped, with the lock's own notice, when it would leave the screen", () => {
    for (const lock of ["import", "expense", "draft"] as const) {
      const { event, notice } = click("https://example.test/FolioDash/#reports", lock);
      expect(event.preventDefault).toHaveBeenCalledTimes(1);
      expect(notice).toHaveBeenCalledWith(LEAVE_MESSAGE[lock], "#reports");
    }
  });

  it("goes through when nothing is held, or when it stays on the same screen", () => {
    expect(click("https://example.test/FolioDash/#reports", null).event.preventDefault).not.toHaveBeenCalled();
    expect(click("https://example.test/FolioDash/#overview", "expense").event.preventDefault).not.toHaveBeenCalled();
  });

  it("is stopped when it would leave one fund for another, or one month's report for another", () => {
    const fund = click("https://example.test/FolioDash/#fund/US5949181045", "draft", {
      name: "fund",
      isin: "US0378331005",
    });
    expect(fund.event.preventDefault).toHaveBeenCalledTimes(1);
    const month: Route = { name: "report", month: "2026-12" };
    const other = click("https://example.test/FolioDash/#reports/2026-11", "draft", month);
    expect(other.event.preventDefault).toHaveBeenCalledTimes(1);
    const same = click("https://example.test/FolioDash/#reports/2026-12", "draft", month);
    expect(same.event.preventDefault).not.toHaveBeenCalled();
  });

  it("does not block leaving for another site", () => {
    expect(click("https://elsewhere.test/", "expense").event.preventDefault).not.toHaveBeenCalled();
  });
});
