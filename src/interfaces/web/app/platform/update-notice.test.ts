import { expect, it } from "vitest";
import { describeBuild, updateSeen } from "./update-notice";

const storeWith = (initial: string | null) => {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
  };
};

it("says nothing on the first start and remembers the build", () => {
  const store = storeWith(null);
  expect(updateSeen(() => store, "abc1234")).toBeNull();
  expect(store.getItem()).toBe("abc1234");
});

it("reports the previous build once after a change, then stays quiet", () => {
  const store = storeWith("abc1234");
  expect(updateSeen(() => store, "def5678")).toBe("abc1234");
  expect(updateSeen(() => store, "def5678")).toBeNull();
});

it("survives a store that cannot be used", () => {
  const broken = () => {
    throw new Error("blocked");
  };
  expect(updateSeen(broken, "abc1234")).toBeNull();
});

it("splits a build stamp into its revision and a short build time", () => {
  expect(describeBuild("b2bff6a - built 2026-12-19 01:57 UTC")).toEqual({
    revision: "b2bff6a",
    builtAt: "19 Dec, 01:57 UTC",
  });
  expect(describeBuild("b2bff6a-dirty - built 2026-01-05 23:04 UTC").builtAt).toBe("5 Jan, 23:04 UTC");
});

it("returns a stamp it does not recognise whole, so nothing is hidden", () => {
  expect(describeBuild("pinned-build")).toEqual({ revision: "pinned-build", builtAt: null });
  expect(describeBuild("abc - built 2026-13-01 10:00 UTC").builtAt).toBeNull();
});
