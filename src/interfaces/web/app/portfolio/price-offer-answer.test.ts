import { describe, expect, it } from "vitest";
import type { DeviceStorage } from "../../shared/ui/storage/device-storage";
import { declineOffer, offerDeclined } from "./price-offer-answer";

function memory(): () => DeviceStorage {
  const held = new Map<string, string>();
  const store: DeviceStorage = {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => {
      held.set(key, value);
    },
  };
  return () => store;
}
const blocked = (): DeviceStorage => {
  throw new Error("Storage is blocked.");
};

describe("the answer to the offer of market prices", () => {
  it("is open until the person says no, and then stays a no", () => {
    const store = memory();
    expect(offerDeclined(store, "own")).toBe(false);
    declineOffer(store, "own");
    expect(offerDeclined(store, "own")).toBe(true);
  });

  it("said in demo mode is not said for the person's own data", () => {
    const store = memory();
    declineOffer(store, "demo-1");
    expect(offerDeclined(store, "own")).toBe(false);
  });

  it("survives a blocked store", () => {
    expect(() => {
      declineOffer(blocked, "own");
    }).not.toThrow();
    expect(offerDeclined(blocked, "own")).toBe(false);
  });
});
