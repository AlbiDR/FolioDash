import { describe, expect, it } from "vitest";
import type { FundCoverage, PricePlace } from "../../../../../applications/prices/price-model";
import type { IsoDate } from "../../../../../core/values/iso-date";
import {
  describeAddKey,
  describeLeftOut,
  describeNext,
  describeReach,
  describeRow,
  describeTrouble,
  describeUsed,
  describeWaiting,
  needsPerson,
} from "./prices-text";

const fund = (name: string, last: string | null, state: FundCoverage["state"] = "used"): FundCoverage => ({
  id: name,
  name,
  first: last === null ? null : ("2025-12-24" as IsoDate),
  last: last as IsoDate | null,
  state,
});
type On = Extract<PricePlace, { status: "on" }>;
const on = (rest: Partial<On> = {}): On => ({
  status: "on",
  funds: [fund("Gold", "2026-12-23"), fund("Bonds", "2026-12-24")],
  ...rest,
});

describe("the words of market prices", () => {
  it("say in the closed row how far the prices reach", () => {
    expect(describeRow(undefined)).toBe("Fill the days between your statements");
    expect(describeRow({ status: "off", kept: true })).toBe("Fill the days between your statements");
    expect(describeRow(on())).toBe("On · prices up to 24 Dec");
    expect(describeRow(on({ filling: { done: 1, total: 2 } }))).toBe("Collecting prices");
    expect(describeRow(on({ funds: [fund("Gold", null, "waiting")] }))).toBe("On, no prices yet");
  });

  it("have one large line: the day they reach, or how many funds are in", () => {
    expect(describeReach(on())).toEqual({ small: "Prices up to", large: "24 December 2026" });
    expect(describeReach(on({ filling: { done: 5, total: 8 } }))?.large).toBe("5 of 8 funds");
    expect(describeReach(on({ funds: [] }))).toBeNull();
    expect(describeUsed([fund("A", "2026-12-24"), fund("B", "2026-12-24", "differs")])).toBe("1 of 2 funds");
  });

  it("name each fund that is left out with its own reason", () => {
    expect(describeLeftOut(on().funds)).toBeNull();
    expect(describeLeftOut([fund("Gold", "2026-12-24", "differs")])).toEqual({
      title: "Gold is left out",
      lines: ["Its published prices are not the ones on your statements."],
      ending: "Its days stay estimated.",
    });
    expect(describeLeftOut([fund("Gold", null, "missing"), fund("Yen", null, "currency")])).toMatchObject({
      title: "2 funds are left out",
      lines: [
        "Gold: no published prices were found for it.",
        "Yen: its price is in a currency FolioDash cannot turn into euros.",
      ],
    });
  });

  it("say what a fund waits for, only once it has prices", () => {
    expect(describeWaiting([fund("Gold", null, "waiting")])).toBeNull();
    expect(describeWaiting([fund("Gold", "2026-12-24", "waiting")])).toContain("Gold joins once");
    expect(describeWaiting([fund("A", "2026-12-24", "waiting"), fund("B", "2026-12-24", "waiting")])).toContain(
      "2 funds join",
    );
  });

  it("ask something of the person only where they can do something", () => {
    expect(needsPerson(undefined)).toBe(false);
    expect(needsPerson(on({ problem: "silent" }))).toBe(false);
    expect(needsPerson(on({ problem: "limit" }))).toBe(false);
    expect(needsPerson(on({ problem: "changed" }))).toBe(true);
    expect(needsPerson(on({ problem: "silent", funds: [fund("Gold", null, "waiting")] }))).toBe(true);
  });

  it("name both the key and the service when nothing came, and never call a full day a problem", () => {
    expect(describeTrouble("silent", false)?.body).toBe(
      "The key may be wrong, or EODHD may not be answering right now.",
    );
    expect(describeTrouble("silent", true)?.body).toContain("The prices you have are kept.");
    expect(describeTrouble("unreachable", false)?.key).toBe(false);
    expect(describeTrouble("changed", true)?.title).toBe("The prices file was changed");
    expect(describeTrouble("limit", true)).toBeNull();
    expect(describeNext(on({ problem: "limit" }))).toContain("tomorrow");
    expect(describeNext(on())).toContain("each day");
    expect(describeNext(on({ filling: { done: 0, total: 1 } }))).toContain("keep using");
  });

  it("answer an added key only where the row does not already", () => {
    expect(describeAddKey({ status: "on" })).toBeNull();
    expect(describeAddKey({ status: "failed", problem: "silent" })).toBeNull();
    expect(describeAddKey({ status: "failed", problem: "unreachable" })?.title).toBe("Google could not be reached");
    expect(describeAddKey({ status: "sign-in-failed", reason: "closed" })?.good).toBe(false);
  });
});
