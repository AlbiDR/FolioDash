import { typedAmount } from "../figures/italian-decimal";
import { describe, expect, it } from "vitest";
import type { Holding } from "../../../../core/portfolio/ledger";
import type { EuroCents } from "../../../../core/values/money";
import { answeredMoney, answeredOpening, answeredValue, needsWords, savedAnswer, traded } from "./fix-answer";

const holding = (moneyIn: number, moneyOut: number, action: Holding["action"] = "Keep"): Holding => ({
  value: 100 as EuroCents,
  netInvested: 100 as EuroCents,
  moneyIn: moneyIn as EuroCents,
  moneyOut: moneyOut as EuroCents,
  status: action === "Closed" ? "closed" : "active",
  action,
  cashVerified: true,
  comment: "",
});

describe("the answer in the fix panel", () => {
  it("starts from what is saved", () => {
    expect(savedAnswer(holding(0, 0))).toMatchObject({
      value: typedAmount(100 as EuroCents),
      way: "none",
      added: "",
      received: "",
    });
    expect(savedAnswer(holding(5000, 0)).way).toBe("in");
    expect(savedAnswer(holding(0, 5000)).way).toBe("out");
    expect(savedAnswer(holding(100, 200)).way).toBe("both");
    expect(answeredMoney(savedAnswer(holding(100_000, 200)))).toEqual({
      moneyIn: 100_000,
      moneyOut: 200,
    });
  });

  it("counts only the amounts it asks for, and gives none while one is missing or unreadable", () => {
    const typed = {
      value: "1",
      opening: "",
      way: "in",
      added: "12,50",
      received: "99",
      comment: "",
    } as const;
    expect(answeredMoney(typed)).toEqual({ moneyIn: 1250, moneyOut: 0 });
    expect(answeredMoney({ ...typed, way: "none" })).toEqual({
      moneyIn: 0,
      moneyOut: 0,
    });
    expect(answeredMoney({ ...typed, added: "" })).toBeNull();
    expect(answeredMoney({ ...typed, added: "-5" })).toBeNull();
  });

  it("reads the value it was given, and keeps a sold fund at nothing", () => {
    expect(answeredValue(holding(0, 0), savedAnswer(holding(0, 0)))).toBe(100);
    expect(answeredValue(holding(0, 0), { ...savedAnswer(holding(0, 0)), value: "" })).toBeNull();
    const sold = { ...holding(0, 0, "Closed"), value: 0 as EuroCents };
    expect(answeredValue(sold, { ...savedAnswer(sold), value: "9" })).toBe(0);
  });

  it("reads what had been put in by the first statement, and keeps a saved amount below zero while it is left alone", () => {
    const saved = holding(0, 0, "Start");
    expect(answeredOpening(saved, savedAnswer(saved))).toBe(100);
    expect(answeredOpening(saved, { ...savedAnswer(saved), opening: "12,50" })).toBe(1250);
    expect(answeredOpening(saved, { ...savedAnswer(saved), opening: "" })).toBeNull();
    const below = { ...saved, netInvested: -500 as EuroCents };
    expect(answeredOpening(below, savedAnswer(below))).toBe(-500);
    expect(answeredOpening(below, { ...savedAnswer(below), opening: "-4" })).toBeNull();
  });

  it("asks for words only when money comes from a fund already sold", () => {
    expect(
      needsWords(holding(0, 0, "Closed"), {
        value: "1",
        opening: "",
        way: "out",
        added: "",
        received: "5",
        comment: "",
      }),
    ).toBe(true);
    expect(
      needsWords(holding(0, 0), {
        value: "1",
        opening: "",
        way: "out",
        added: "",
        received: "5",
        comment: "",
      }),
    ).toBe(false);
  });
});

describe("answering whether a fund was bought or sold", () => {
  const held = holding(0, 0);
  const bought = { ...traded(held, savedAnswer(held), "in"), value: "123", added: "45" };

  it("keeps an amount typed under the wrong direction, and asks for both when both happened", () => {
    expect(traded(held, bought, "out")).toMatchObject({ way: "out", received: "45" });
    expect(answeredMoney({ ...traded(held, bought, "both"), received: "10" })).toEqual({
      moneyIn: 4500,
      moneyOut: 1000,
    });
  });

  it("brings back what was typed when all of it was not sold after all", () => {
    const sold = traded(held, bought, "soldAll");
    expect(sold).toMatchObject({ fate: "sold", way: "in", added: "45", received: "" });
    expect(traded(held, sold, "soldAll")).toBe(sold);
    expect(traded(held, { ...sold, received: "500" }, "in")).toEqual(bought);
    expect(traded(held, sold, "none").fate).toBeUndefined();
  });
});
